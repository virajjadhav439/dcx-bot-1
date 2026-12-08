const { getSettings } = require("../settings/settings.service");
const { getCandles, getInstrumentDetails, getOrderBook } = require("../exchange/coindcx/market.service");
const { analyzeCandles, orderBookImbalance, correlationMatrix } = require("./indicators.service");
const { fetchCalendar, getNewsBlackout } = require("../news/forexFactory.service");
const { analyzeMarket } = require("../ai/deepseek.service");
const { writeApiLog } = require("../logging/apiLog.service");
const { getSessionContext } = require("../../utils/sessions");

const TIMEFRAMES = ["1m", "3m", "5m", "15m", "1h", "4h", "1d"];

async function buildSnapshot({ pair, includeChartImage = null } = {}) {
  const settings = await getSettings();
  const selectedPair = pair || settings.primaryPair;
  const candleResults = await Promise.all(TIMEFRAMES.map(async timeframe => {
    const candles = await getCandles(selectedPair, timeframe, timeframe === "1m" ? 300 : 200);
    return [timeframe, candles];
  }));
  const candlesByTimeframe = Object.fromEntries(candleResults);
  const indicatorsByTimeframe = Object.fromEntries(
    Object.entries(candlesByTimeframe).map(([tf, candles]) => [tf, analyzeCandles(candles)])
  );

  const referencePairs = [...new Set(settings.referencePairs || [])].filter(p => p !== selectedPair).slice(0, 5);
  const referenceCandles = await Promise.all(referencePairs.map(async referencePair => {
    try { return [referencePair, await getCandles(referencePair, "15m", 100)]; }
    catch (error) { return [referencePair, [], error.message]; }
  }));
  const referenceMap = Object.fromEntries(referenceCandles.map(([p, candles]) => [p, candles]));
  const priceSeries = {
    [selectedPair]: candlesByTimeframe["15m"].map(c => c.close),
    ...Object.fromEntries(referenceCandles.map(([p, candles]) => [p, candles.map(c => c.close)]))
  };

  let orderBook = null;
  let bookImbalance = null;
  try {
    orderBook = await getOrderBook(selectedPair, 50);
    bookImbalance = orderBookImbalance(orderBook);
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_ORDERBOOK", success: false, message: error.message });
  }

  const news = await fetchCalendar();
  const newsWindow = getNewsBlackout(news.events, settings, selectedPair);
  let instrument = null;
  try { instrument = await getInstrumentDetails(selectedPair, settings.marginCurrency); } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_INSTRUMENT", success: false, message: error.message });
  }

  return {
    pair: selectedPair,
    marginCurrency: settings.marginCurrency,
    generatedAt: new Date().toISOString(),
    analysisFrequency: settings.analysisFrequency,
    analysisTimeframe: settings.analysisTimeframe,
    timezone: settings.timezone,
    sessions: getSessionContext(settings),
    candlesByTimeframe,
    indicatorsByTimeframe,
    orderBookImbalance: bookImbalance,
    orderBook,
    correlations: correlationMatrix(priceSeries),
    relatedAssetStatus: Object.fromEntries(referenceCandles.map(([p, c, e]) => [p, { candleCount: c.length, error: e || null }])),
    news: {
      source: news.source,
      stale: !news.fetchedAt || (Date.now() - news.fetchedAt > 10 * 60_000),
      feedError: news.error,
      blackout: newsWindow,
      upcoming: (news.events || []).filter(e => new Date(e.eventTime).getTime() > Date.now()).slice(0, 20)
    },
    instrument: instrument ? {
      pair: instrument.pair,
      status: instrument.status,
      priceIncrement: instrument.price_increment,
      quantityIncrement: instrument.quantity_increment,
      minQuantity: instrument.min_quantity,
      maxQuantity: instrument.max_quantity,
      maxLeverageLong: instrument.max_leverage_long,
      maxLeverageShort: instrument.max_leverage_short,
      leverageTiers: instrument.dynamic_position_leverage_details || null,
      marginCurrency: instrument.margin_currency_short_name
    } : null,
    chartImageDataUrl: includeChartImage
  };
}

async function runAnalysis(options = {}) {
  const settings = await getSettings();
  if (!settings.deepseekEnabled) {
    await writeApiLog({ provider: "DeepSeek", action: "SCHEDULED_ANALYSIS", success: false, outcome: "SKIPPED", message: "DeepSeek analysis switch is OFF" });
    return { skipped: true, reason: "DeepSeek analysis switch is OFF" };
  }
  const snapshot = await buildSnapshot(options);
  const current = snapshot.indicatorsByTimeframe["1m"];
  if (!current?.ready) throw new Error("Insufficient 1m candle data to analyze");
  const output = await analyzeMarket(snapshot);
  const newsBlocked = snapshot.news.blackout.blocked;
  const newsStale = settings.newsBlackoutEnabled && snapshot.news.stale;
  const decision = (newsBlocked || newsStale) && output.decision.action !== "HOLD"
    ? { ...output.decision, action: "HOLD", direction: "NONE", orderType: "none", reason: `${output.decision.reason} | Overridden to HOLD: ${newsBlocked ? snapshot.news.blackout.reason : "News calendar is stale; news-protected entries fail closed."}` }
    : output.decision;
  if (decision.action !== output.decision.action) {
    const AiAnalysis = require("../../models/AiAnalysis");
    await AiAnalysis.findByIdAndUpdate(output.analysisId, { $set: { decision } });
  }

  return {
    ...output,
    decision,
    snapshot: {
      pair: snapshot.pair,
      generatedAt: snapshot.generatedAt,
      indicators: snapshot.indicatorsByTimeframe,
      correlations: snapshot.correlations,
      sessions: snapshot.sessions,
      news: snapshot.news,
      orderBookImbalance: snapshot.orderBookImbalance
    }
  };
}

module.exports = { buildSnapshot, runAnalysis, TIMEFRAMES };
