const Trade = require("../../models/Trade");
const { getSettings } = require("../settings/settings.service");
const { getPositions, getOrders } = require("../exchange/coindcx/account.service");
const { getInstrumentDetails, getCandles } = require("../exchange/coindcx/market.service");
const { createFuturesOrder, createPositionTpsl } = require("../exchange/coindcx/orders.service");
const { validateTradeIntent, validateAgainstInstrument, buildOrderPriceTargets } = require("../risk/riskManager.service");
const { writeApiLog } = require("../logging/apiLog.service");
const env = require("../../config/env");
const { fetchCalendar, getNewsBlackout } = require("../news/forexFactory.service");

const OPEN_LOCAL_STATUSES = ["initial", "submitted", "open", "partially_filled", "pending_fill", "pending_reconciliation"];

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function findActivePosition(positions, pair) {
  return asArray(positions).find(position =>
    String(position.pair || position.market || "") === pair && Number(position.active_pos || position.active_position || 0) !== 0
  );
}

function positionEntryPrice(position, exchangeOrder, intent) {
  return Number(
    position?.avg_price || position?.average_price || position?.entry_price ||
    exchangeOrder?.avg_price || intent.entryPrice || intent.limitPrice || 0
  ) || null;
}

async function attachProtectionForPosition(trade, position, instrument) {
  const entryPrice = positionEntryPrice(position, trade.apiResponse, {
    entryPrice: trade.entryPrice,
    limitPrice: trade.orderType === "limit_order" ? trade.entryPrice : null
  });
  if (!entryPrice || !(trade.stopLossRoePct < 0) || !(trade.takeProfitRoePct > 0)) {
    trade.tpslStatus = "needs_manual_reconciliation";
    trade.warnings.push("Position is active, but a valid entry price or both %ROE protection values were unavailable. Verify protection in CoinDCX immediately.");
    await trade.save();
    return { attached: false, reason: "Missing entry price or ROE targets" };
  }

  const targets = buildOrderPriceTargets({
    entryPrice,
    direction: trade.direction,
    leverage: trade.leverage,
    slRoePct: trade.stopLossRoePct,
    tpRoePct: trade.takeProfitRoePct,
    instrument: instrument || {}
  });

  const positionId = position.id || position.position_id || position.positionId;
  if (!positionId) {
    trade.tpslStatus = "needs_manual_reconciliation";
    trade.warnings.push("Active position did not include a recognizable position ID; TP/SL was not submitted.");
    await trade.save();
    return { attached: false, reason: "Position ID unavailable" };
  }

  const response = await createPositionTpsl({
    positionId,
    stopLossPrice: targets.stopLossPrice,
    takeProfitPrice: targets.takeProfitPrice
  });
  trade.exchangePositionId = String(positionId);
  trade.entryPrice = entryPrice;
  trade.stopLossPrice = targets.stopLossPrice;
  trade.takeProfitPrice = targets.takeProfitPrice;
  trade.tpslStatus = Array.isArray(response) && response.some(item => item?.success === false) ? "failed" : "attached";
  trade.warnings.push(targets.explanation);
  await trade.save();
  return { attached: trade.tpslStatus === "attached", response, targets, explanation: targets.explanation };
}

async function executeLiveOrder(intent) {
  const settings = await getSettings();
  const openCount = await Trade.countDocuments({ status: { $in: OPEN_LOCAL_STATUSES } });
  const gate = validateTradeIntent(intent, settings, env, openCount);
  if (!gate.allowed) {
    const message = gate.errors.join("; ");
    await writeApiLog({ provider: "CoinDCX", action: "LIVE_ORDER", success: false, outcome: "SKIPPED", message });
    const error = new Error(message);
    error.statusCode = 409;
    throw error;
  }

  // News guard fails closed: if the feed is stale while protection is ON, new entries are blocked.
  const news = await fetchCalendar();
  const newsStale = !news.fetchedAt || Date.now() - news.fetchedAt > 10 * 60_000;
  if (settings.newsBlackoutEnabled && newsStale) {
    const message = "News calendar is stale or unavailable. Entries are blocked while the news blackout protection is enabled.";
    await writeApiLog({ provider: "ForexFactory", action: "NEWS_ENTRY_GUARD", success: false, outcome: "SKIPPED", message });
    const error = new Error(message);
    error.statusCode = 409;
    throw error;
  }
  const blackout = getNewsBlackout(news.events, settings, intent.pair);
  if (blackout.blocked) {
    await writeApiLog({ provider: "CoinDCX", action: "LIVE_ORDER", success: false, outcome: "SKIPPED", message: blackout.reason });
    const error = new Error(blackout.reason);
    error.statusCode = 409;
    throw error;
  }

  const [instrument, positions, openOrders, referenceCandles] = await Promise.all([
    getInstrumentDetails(intent.pair, settings.marginCurrency),
    getPositions({ page: 1, size: 100, marginCurrency: settings.marginCurrency }),
    getOrders({ page: 1, size: 100, marginCurrency: settings.marginCurrency, status: "open" }),
    intent.orderType === "market_order" ? getCandles(intent.pair, "1m", 3) : Promise.resolve([])
  ]);
  const positionsArray = asArray(positions);
  const openPositionCount = positionsArray.filter(p => Number(p.active_pos || p.active_position || 0) !== 0).length;
  const openOrderArray = asArray(openOrders);
  if (settings.singlePositionOnly && (openPositionCount > 0 || openOrderArray.length > 0)) {
    const message = "An active Futures position or open order already exists. The one-trade-at-a-time policy blocks a new entry.";
    await writeApiLog({ provider: "CoinDCX", action: "LIVE_ORDER", success: false, outcome: "SKIPPED", message });
    const error = new Error(message);
    error.statusCode = 409;
    throw error;
  }

  const referencePrice = intent.orderType === "limit_order"
    ? Number(intent.limitPrice)
    : Number(referenceCandles.at(-1)?.close || 0);
  const instrumentCheck = validateAgainstInstrument({
    quantity: intent.quantity,
    referencePrice,
    leverage: intent.leverage,
    instrument: instrument || {}
  });
  if (!instrumentCheck.allowed) {
    const error = new Error(instrumentCheck.errors.join("; "));
    error.statusCode = 400;
    throw error;
  }

  const direction = intent.direction;
  const side = direction === "LONG" ? "buy" : "sell";
  const response = await createFuturesOrder({
    side,
    pair: intent.pair,
    orderType: intent.orderType,
    price: intent.limitPrice,
    totalQuantity: intent.quantity,
    leverage: intent.leverage,
    marginCurrency: settings.marginCurrency,
    positionMarginType: "isolated"
  });

  const exchangeOrder = Array.isArray(response) ? response[0] : response;
  const trade = await Trade.create({
    exchangeOrderId: exchangeOrder?.id ? String(exchangeOrder.id) : undefined,
    pair: intent.pair,
    marginCurrency: settings.marginCurrency,
    side,
    direction,
    orderType: intent.orderType,
    status: exchangeOrder?.status || (intent.orderType === "limit_order" ? "pending_fill" : "submitted"),
    outcome: `${intent.orderType === "market_order" ? "MARKET" : "LIMIT"}_${side.toUpperCase()}`,
    marginAmount: Number(intent.marginAmount),
    leverage: Number(intent.leverage),
    quantity: Number(intent.quantity),
    entryPrice: Number(exchangeOrder?.avg_price || intent.entryPrice || intent.limitPrice) || undefined,
    stopLossRoePct: Number(intent.stopLossRoePct),
    takeProfitRoePct: Number(intent.takeProfitRoePct),
    targetPips: intent.targetPips,
    pipSize: intent.pipSize,
    confidencePct: intent.confidencePct == null ? undefined : Number(intent.confidencePct),
    reason: intent.reason || "Manual dashboard order",
    apiResponse: exchangeOrder
  });

  let protection = { attached: false, reason: "Awaiting fill confirmation" };
  if (intent.orderType === "market_order") {
    try {
      const freshPositions = await getPositions({ page: 1, size: 50, marginCurrency: settings.marginCurrency });
      const active = findActivePosition(freshPositions, intent.pair);
      if (active) {
        const result = await attachProtectionForPosition(trade, active, instrument || {});
        protection = result;
      } else {
        trade.tpslStatus = "pending_reconciliation";
        trade.warnings.push("Market order was accepted but the active position is not yet visible. Reconcile immediately; do not assume TP/SL protection is attached.");
        await trade.save();
        protection = { attached: false, reason: "Position not yet visible in account positions" };
      }
    } catch (error) {
      trade.tpslStatus = "failed";
      trade.warnings.push(`TP/SL attachment failed: ${error.message}`);
      await trade.save();
      protection = { attached: false, reason: error.message };
    }
  } else {
    trade.tpslStatus = "pending_fill";
    trade.warnings.push("Limit-order TP/SL is not attached until the exchange confirms an active filled position. Use the reconciliation action after fill.");
    await trade.save();
  }

  const outcome = trade.outcome;
  await writeApiLog({
    provider: "CoinDCX", action: "CREATE_FUTURES_ORDER", success: true,
    outcome, message: "Order accepted by exchange API",
    metadata: { tradeId: String(trade._id), orderId: trade.exchangeOrderId, tpslStatus: trade.tpslStatus }
  });
  return { trade, exchangeResponse: response, protection };
}

async function reconcilePendingTpsl() {
  const settings = await getSettings();
  const pending = await Trade.find({ tpslStatus: { $in: ["pending_fill", "pending_reconciliation", "failed", "needs_manual_reconciliation"] } })
    .sort({ createdAt: 1 }).limit(50);
  const positions = await getPositions({ page: 1, size: 100, marginCurrency: settings.marginCurrency });
  const results = [];
  for (const trade of pending) {
    const active = findActivePosition(positions, trade.pair);
    if (!active) {
      results.push({ tradeId: String(trade._id), status: "still_waiting_for_fill" });
      continue;
    }
    try {
      const instrument = await getInstrumentDetails(trade.pair, trade.marginCurrency || settings.marginCurrency);
      const result = await attachProtectionForPosition(trade, active, instrument || {});
      results.push({ tradeId: String(trade._id), status: result.attached ? "attached" : "needs_attention", reason: result.reason || null });
    } catch (error) {
      trade.tpslStatus = "failed";
      trade.warnings.push(`TP/SL reconciliation failed: ${error.message}`);
      await trade.save();
      results.push({ tradeId: String(trade._id), status: "failed", reason: error.message });
    }
  }
  await writeApiLog({
    provider: "CoinDCX", action: "RECONCILE_POSITION_TPSL", success: results.every(r => r.status === "attached" || r.status === "still_waiting_for_fill"),
    outcome: results.some(r => r.status === "failed" || r.status === "needs_attention") ? "ERROR" : "SUCCESS",
    message: `TP/SL reconciliation checked ${results.length} pending trade(s)`
  });
  return { checked: results.length, results };
}

async function getTradeHistory({ page = 1, limit = 20 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const [items, total] = await Promise.all([
    Trade.find().sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
    Trade.countDocuments()
  ]);
  return { items, page: safePage, limit: safeLimit, total, pages: Math.ceil(total / safeLimit) };
}

module.exports = { executeLiveOrder, reconcilePendingTpsl, getTradeHistory };
