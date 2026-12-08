const { getBalances } = require("../services/exchange/coindcx/account.service");
const { getCandles } = require("../services/exchange/coindcx/market.service");
const { analyzeCandles } = require("../services/market/indicators.service");
const { analyzeMarket } = require("../services/ai/deepseek.service");
const env = require("../config/env");
const { getSettings } = require("../services/settings/settings.service");
const { writeApiLog } = require("../services/logging/apiLog.service");

async function integrations(req, res) {
  const results = {
    coindcxBalance: { status: "pending" },
    marketCandles: { status: "pending" },
    deepseekCandleAnalysis: { status: "pending" }
  };

  // Run the requested checks in order. A failed private CoinDCX check does not prevent the DeepSeek test.
  try {
    const balances = await getBalances();
    results.coindcxBalance = {
      status: "passed",
      recordCount: Array.isArray(balances) ? balances.length : null,
      fields: Array.isArray(balances) && balances[0] ? Object.keys(balances[0]) : []
    };
  } catch (error) {
    results.coindcxBalance = { status: "failed", message: error.message, httpStatus: error.status || null };
  }

  const settings = await getSettings();
  let candleData = [];
  try {
    candleData = await getCandles(settings.primaryPair, "1m", 120);
    results.marketCandles = { status: candleData.length >= 30 ? "passed" : "warning", count: candleData.length, pair: settings.primaryPair };
  } catch (error) {
    results.marketCandles = { status: "failed", message: error.message };
  }

  if (!env.deepseek.apiKey) {
    results.deepseekCandleAnalysis = { status: "skipped", message: "DEEPSEEK_API_KEY is not configured" };
  } else if (candleData.length < 30) {
    results.deepseekCandleAnalysis = { status: "skipped", message: "Not enough real CoinDCX candles to send to DeepSeek" };
  } else {
    try {
      const indicators = analyzeCandles(candleData);
      const output = await analyzeMarket({
        pair: settings.primaryPair,
        analysisFrequency: settings.analysisFrequency,
        candlesByTimeframe: { "1m": candleData.slice(-100) },
        indicatorsByTimeframe: { "1m": indicators },
        note: "VPS integration verification: real public CoinDCX 1-minute candle data. Do not execute trades."
      });
      results.deepseekCandleAnalysis = {
        status: "passed",
        model: output.model,
        latencyMs: output.latencyMs,
        decision: output.decision
      };
    } catch (error) {
      results.deepseekCandleAnalysis = { status: "failed", message: error.message, httpStatus: error.response?.status || error.status || null };
    }
  }

  const passed = Object.values(results).every(r => ["passed", "warning"].includes(r.status));
  await writeApiLog({
    provider: "Internal", action: "INTEGRATION_VERIFICATION", success: passed,
    outcome: passed ? "SUCCESS" : "ERROR",
    message: "CoinDCX balance and DeepSeek candle-data verification completed",
    metadata: {
      coindcxBalance: results.coindcxBalance.status,
      marketCandles: results.marketCandles.status,
      deepseekCandleAnalysis: results.deepseekCandleAnalysis.status
    }
  });
  res.status(passed ? 200 : 207).json({ success: passed, data: results });
}

module.exports = { integrations };
