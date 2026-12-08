const { getPublic, getExchangePublic } = require("./client");
const { writeApiLog } = require("../../logging/apiLog.service");
const { normalizeCandle, aggregateCandles } = require("../../../utils/candles");

const TF_CONFIG = {
  "1m": { resolution: "1", baseMinutes: 1, bucketMinutes: 1 },
  "3m": { resolution: "1", baseMinutes: 1, bucketMinutes: 3 },
  "5m": { resolution: "5", baseMinutes: 5, bucketMinutes: 5 },
  "15m": { resolution: "5", baseMinutes: 5, bucketMinutes: 15 },
  "1h": { resolution: "60", baseMinutes: 60, bucketMinutes: 60 },
  "4h": { resolution: "60", baseMinutes: 60, bucketMinutes: 240 },
  "1d": { resolution: "1D", baseMinutes: 1440, bucketMinutes: 1440 }
};


async function getActiveInstruments(marginCurrency = "INR") {
  const started = Date.now();
  const url = `/exchange/v1/derivatives/futures/data/active_instruments?margin_currency_short_name[]=${encodeURIComponent(marginCurrency)}`;
  try {
    const result = await getExchangePublic(url);
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_ACTIVE_INSTRUMENTS", success: true, httpStatus: result.status, durationMs: result.durationMs, message: `Fetched active ${marginCurrency} instruments` });
    return result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_ACTIVE_INSTRUMENTS", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

async function getInstrumentDetails(pair, marginCurrency = "INR") {
  const started = Date.now();
  try {
    const result = await getExchangePublic("/exchange/v1/derivatives/futures/data/instrument", {
      pair,
      margin_currency_short_name: marginCurrency
    });
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_INSTRUMENT", success: true, httpStatus: result.status, durationMs: result.durationMs, message: `Fetched instrument metadata for ${pair}` });
    return result.data?.instrument || result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_INSTRUMENT", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

async function getCandles(pair, timeframe = "1m", limit = 300) {
  const cfg = TF_CONFIG[timeframe];
  if (!cfg) throw new Error(`Unsupported timeframe: ${timeframe}`);
  const boundedLimit = Math.min(1000, Math.max(20, Number(limit) || 300));
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - Math.ceil(boundedLimit * cfg.bucketMinutes / cfg.baseMinutes) * cfg.baseMinutes * 60;

  const started = Date.now();
  let result;
  try {
    result = await getPublic("/market_data/candlesticks", {
      pair,
      from: fromSec,
      to: nowSec,
      resolution: cfg.resolution,
      pcode: "f"
    });
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_CANDLES", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: `${pair} ${timeframe}: ${error.message}` });
    throw error;
  }

  const raw = Array.isArray(result.data?.data) ? result.data.data : (Array.isArray(result.data) ? result.data : []);
  const normalized = raw.map(normalizeCandle).filter(c =>
    Number.isFinite(c.time) && [c.open, c.high, c.low, c.close].every(Number.isFinite) &&
    c.time + cfg.baseMinutes * 60 <= nowSec
  );
  const output = cfg.bucketMinutes === cfg.baseMinutes
    ? normalized
    : aggregateCandles(normalized, cfg.bucketMinutes).filter(candle =>
      candle.time + cfg.bucketMinutes * 60 <= nowSec
    );
  const candles = output.slice(-boundedLimit);
  await writeApiLog({ provider: "CoinDCX", action: "FETCH_CANDLES", success: true, httpStatus: result.status, durationMs: Date.now() - started, message: `Fetched ${candles.length} ${timeframe} candles for ${pair}`, metadata: { pair, timeframe, count: candles.length, aggregated: cfg.bucketMinutes !== cfg.baseMinutes } });
  return candles;
}

async function getOrderBook(pair, depth = 50) {
  const allowed = [10, 20, 50].includes(Number(depth)) ? Number(depth) : 50;
  const path = `/market_data/v3/orderbook/${encodeURIComponent(pair)}-futures/${allowed}`;
  const started = Date.now();
  try {
    const result = await getPublic(path);
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_ORDERBOOK", success: true, httpStatus: result.status, durationMs: result.durationMs, message: `Fetched order book for ${pair}`, metadata: { pair, depth: allowed } });
    return result.data;
  } catch (error) {
    await writeApiLog({ provider: "CoinDCX", action: "FETCH_ORDERBOOK", success: false, httpStatus: error.status, durationMs: Date.now() - started, message: error.message });
    throw error;
  }
}

module.exports = {
  TF_CONFIG,
  normalizeCandle,
  aggregateCandles,
  getActiveInstruments,
  getInstrumentDetails,
  getCandles,
  getOrderBook
};
