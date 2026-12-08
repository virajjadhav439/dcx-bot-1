const { roundToIncrement } = require("../../utils/serialize");

function marginFromConfidence(confidencePct, availableMargin, settings) {
  const tier = confidencePct >= settings.confidenceTiers.high.minConfidence
    ? settings.confidenceTiers.high
    : confidencePct >= settings.confidenceTiers.standard.minConfidence
      ? settings.confidenceTiers.standard
      : null;
  if (!tier) return { allowed: false, reason: "Confidence below configured minimum", marginAmount: 0, tier: null };
  const marginAmount = settings.manualMarginInr > 0
    ? settings.manualMarginInr
    : Number(availableMargin || 0) * tier.marginPercent / 100;
  if (marginAmount <= 0 || marginAmount > Number(availableMargin || 0)) {
    return { allowed: false, reason: "Insufficient available margin or invalid manual margin", marginAmount, tier };
  }
  return { allowed: true, marginAmount, tier };
}

// Approximate linear-contract conversion. Exact liquidation/fees/funding are exchange/instrument-specific.
// ROE is measured on isolated margin: price move ~= ROE% / leverage (before fees/funding).
function priceFromRoe({ entryPrice, direction, leverage, roePct, priceIncrement }) {
  const entry = Number(entryPrice);
  const lev = Number(leverage);
  if (!(entry > 0 && lev > 0)) throw new Error("Entry price and leverage must be positive");
  const sign = direction === "LONG" ? 1 : -1;
  const raw = entry * (1 + sign * (Number(roePct) / 100 / lev));
  return roundToIncrement(raw, priceIncrement);
}

function validateTradeIntent(intent, settings, env, openTradeCount = 0) {
  const errors = [];
  if (!env.liveTradingEnabled) errors.push("LIVE_TRADING_ENABLED is false on the server");
  if (!env.liveTradingAck || env.liveTradingAck !== "I_UNDERSTAND_LIVE_ORDERS") errors.push("LIVE_TRADING_ACK is not configured");
  if (!settings.masterBotEnabled) errors.push("Master Bot switch is OFF in dashboard settings");
  if (!settings.liveTradingEnabled) errors.push("Live trading switch is OFF in dashboard settings");
  if (openTradeCount >= settings.maxOpenPositions) errors.push("Maximum open-position limit reached");
  if (!["LONG", "SHORT"].includes(intent.direction)) errors.push("Direction must be LONG or SHORT");
  if (!["market_order", "limit_order"].includes(intent.orderType)) errors.push("Unsupported order type");
  if (!(Number(intent.marginAmount) > 0)) errors.push("Margin must be positive");
  if (!(Number(intent.leverage) >= 1)) errors.push("Leverage must be at least 1x");
  if (!(Number(intent.quantity) > 0)) errors.push("Quantity must be positive");
  if (intent.orderType === "limit_order" && !(Number(intent.limitPrice) > 0)) errors.push("Limit price is required");
  if (!(Number(intent.stopLossRoePct) < 0)) errors.push("Stop-loss must be a negative %ROE on isolated margin");
  if (!(Number(intent.takeProfitRoePct) > 0)) errors.push("Take-profit must be a positive %ROE on isolated margin");
  if (intent.confidencePct != null) {
    const confidence = Number(intent.confidencePct);
    if (!Number.isFinite(confidence) || confidence < 70 || confidence > 100) errors.push("AI trade confidence must be between 70 and 100; below 70 is HOLD");
    if (confidence >= 85 && Number(intent.stopLossRoePct) < Number(settings.confidenceTiers.high.maxStopLossRoePct)) {
      errors.push(`At confidence >= ${settings.confidenceTiers.high.minConfidence}%, stop-loss cannot be wider than ${settings.confidenceTiers.high.maxStopLossRoePct}% ROE`);
    } else if (confidence >= 70 && Number(intent.stopLossRoePct) < Number(settings.confidenceTiers.standard.maxStopLossRoePct)) {
      errors.push(`At confidence >= ${settings.confidenceTiers.standard.minConfidence}%, stop-loss cannot be wider than ${settings.confidenceTiers.standard.maxStopLossRoePct}% ROE`);
    }
  }
  if (!intent.confirmLive) errors.push("Explicit live-order confirmation is required");
  return { allowed: errors.length === 0, errors };
}

function getMaxAllowedLeverageForNotional(positionNotional, leverageDetails) {
  if (!leverageDetails || typeof leverageDetails !== "object") return null;
  const eligible = Object.entries(leverageDetails)
    .map(([leverage, maxNotional]) => ({ leverage: Number(leverage), maxNotional: Number(maxNotional) }))
    .filter(tier => Number.isFinite(tier.leverage) && tier.leverage > 0 && Number.isFinite(tier.maxNotional) && tier.maxNotional > 0)
    .filter(tier => positionNotional <= tier.maxNotional);
  return eligible.length ? Math.max(...eligible.map(tier => tier.leverage)) : 0;
}

function validateAgainstInstrument({ quantity, referencePrice, leverage, instrument }) {
  const errors = [];
  const qty = Number(quantity);
  const price = Number(referencePrice || 0);
  const minQty = Number(instrument.min_quantity ?? instrument.min_trade_size ?? 0);
  const maxQty = Number(instrument.max_quantity ?? Infinity);
  const qtyIncrement = Number(instrument.quantity_increment || 0);
  const priceIncrement = Number(instrument.price_increment || 0);
  const requestedLeverage = Number(leverage);

  if (qty < minQty || qty > maxQty) errors.push(`Quantity must be between ${minQty} and ${maxQty}`);
  if (qtyIncrement && Math.abs(qty / qtyIncrement - Math.round(qty / qtyIncrement)) > 1e-8) {
    errors.push(`Quantity must respect increment ${qtyIncrement}`);
  }
  if (price > 0 && priceIncrement && Math.abs(price / priceIncrement - Math.round(price / priceIncrement)) > 1e-8) {
    errors.push(`Reference/limit price must respect increment ${priceIncrement}`);
  }

  const tiers = instrument.dynamic_position_leverage_details;
  if (!tiers || typeof tiers !== "object" || !Object.keys(tiers).length) {
    errors.push("Instrument does not publish dynamic_position_leverage_details; leverage cannot be safely verified");
  } else if (!(price > 0)) {
    errors.push("A current reference price is required to validate the instrument's notional leverage tier");
  } else {
    const contractValue = Number(instrument.unit_contract_value || 1);
    const positionNotional = qty * price * contractValue;
    const maxAllowed = getMaxAllowedLeverageForNotional(positionNotional, tiers);
    if (!maxAllowed) {
      errors.push(`Position notional ${positionNotional} exceeds all published leverage-tier limits`);
    } else if (requestedLeverage > maxAllowed) {
      errors.push(`Requested leverage ${requestedLeverage}x exceeds the ${maxAllowed}x maximum for this position notional (${positionNotional.toFixed(4)} in quote currency)`);
    }
  }

  return { allowed: errors.length === 0, errors };
}

function buildOrderPriceTargets({ entryPrice, direction, leverage, slRoePct, tpRoePct, instrument }) {
  const priceIncrement = instrument.price_increment;
  return {
    stopLossPrice: priceFromRoe({ entryPrice, direction, leverage, roePct: slRoePct, priceIncrement }),
    takeProfitPrice: priceFromRoe({ entryPrice, direction, leverage, roePct: tpRoePct, priceIncrement }),
    explanation: "Approximation for linear contracts before fees, funding, slippage and exchange-specific margin rules; verify the exchange position after execution."
  };
}

module.exports = { marginFromConfidence, priceFromRoe, validateTradeIntent, getMaxAllowedLeverageForNotional, validateAgainstInstrument, buildOrderPriceTargets };
