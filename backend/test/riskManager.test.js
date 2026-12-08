const test = require("node:test");
const assert = require("node:assert/strict");
const {
  priceFromRoe,
  validateTradeIntent,
  validateAgainstInstrument,
  marginFromConfidence
} = require("../src/services/risk/riskManager.service");

const settings = {
  masterBotEnabled: true,
  liveTradingEnabled: true,
  maxOpenPositions: 1,
  breakEvenRoePct: 3,
  confidenceTiers: {
    standard: { minConfidence: 70, marginPercent: 10, maxStopLossRoePct: -20 },
    high: { minConfidence: 85, marginPercent: 25, maxStopLossRoePct: -10 }
  }
};
const env = { liveTradingEnabled: true, liveTradingAck: "I_UNDERSTAND_LIVE_ORDERS" };

test("isolated-margin ROE price conversion is direction-aware", () => {
  assert.equal(priceFromRoe({ entryPrice: 100, direction: "LONG", leverage: 10, roePct: -20, priceIncrement: 0.01 }), 98);
  assert.equal(priceFromRoe({ entryPrice: 100, direction: "LONG", leverage: 10, roePct: 40, priceIncrement: 0.01 }), 104);
  assert.equal(priceFromRoe({ entryPrice: 100, direction: "SHORT", leverage: 10, roePct: -20, priceIncrement: 0.01 }), 102);
  assert.equal(priceFromRoe({ entryPrice: 100, direction: "SHORT", leverage: 10, roePct: 40, priceIncrement: 0.01 }), 96);
});

test("risk gate requires server and dashboard gates plus explicit confirmation", () => {
  const intent = { direction: "LONG", orderType: "market_order", marginAmount: 100, leverage: 10, quantity: 1, stopLossRoePct: -20, takeProfitRoePct: 40, confirmLive: true };
  assert.equal(validateTradeIntent(intent, settings, env, 0).allowed, true);
  assert.equal(validateTradeIntent({ ...intent, confirmLive: false }, settings, env, 0).allowed, false);
  assert.equal(validateTradeIntent(intent, { ...settings, masterBotEnabled: false }, env, 0).allowed, false);
  assert.equal(validateTradeIntent(intent, settings, env, 1).allowed, false);
});

test("AI confidence tier stop-loss limits are enforced", () => {
  const base = { direction: "LONG", orderType: "market_order", marginAmount: 100, leverage: 10, quantity: 1, takeProfitRoePct: 30, confirmLive: true };
  assert.equal(validateTradeIntent({ ...base, confidencePct: 80, stopLossRoePct: -20 }, settings, env, 0).allowed, true);
  assert.equal(validateTradeIntent({ ...base, confidencePct: 80, stopLossRoePct: -25 }, settings, env, 0).allowed, false);
  assert.equal(validateTradeIntent({ ...base, confidencePct: 90, stopLossRoePct: -10 }, settings, env, 0).allowed, true);
  assert.equal(validateTradeIntent({ ...base, confidencePct: 90, stopLossRoePct: -15 }, settings, env, 0).allowed, false);
  assert.equal(validateTradeIntent({ ...base, confidencePct: 69, stopLossRoePct: -10 }, settings, env, 0).allowed, false);
});

test("instrument metadata gates quantity increments and leverage tiers", () => {
  const instrument = {
    min_quantity: 0.01,
    max_quantity: 100,
    quantity_increment: 0.01,
    price_increment: 0.1,
    unit_contract_value: 1,
    dynamic_position_leverage_details: { "5": 1000, "10": 100, "20": 1 }
  };
  assert.equal(validateAgainstInstrument({ quantity: 0.02, referencePrice: 100, leverage: 10, instrument }).allowed, true);
  assert.equal(validateAgainstInstrument({ quantity: 0.025, referencePrice: 100, leverage: 10, instrument }).allowed, false);
  assert.equal(validateAgainstInstrument({ quantity: 0.02, referencePrice: 100, leverage: 20, instrument }).allowed, false);
  assert.equal(validateAgainstInstrument({ quantity: 0.02, referencePrice: 100, leverage: 90, instrument }).allowed, false);
  assert.equal(validateAgainstInstrument({ quantity: 0.02, leverage: 10, instrument }).allowed, false);
});

test("confidence sizing respects selected tier and available margin", () => {
  const sizing = marginFromConfidence(88, 1000, settings);
  assert.equal(sizing.allowed, true);
  assert.equal(sizing.marginAmount, 250);
  assert.equal(sizing.tier.marginPercent, 25);
  assert.equal(marginFromConfidence(60, 1000, settings).allowed, false);
});
