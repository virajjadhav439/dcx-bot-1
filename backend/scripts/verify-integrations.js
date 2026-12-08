require("dotenv").config();

const env = require("../src/config/env");
const { getBalances } = require("../src/services/exchange/coindcx/account.service");
const { getCandles } = require("../src/services/exchange/coindcx/market.service");
const { analyzeCandles } = require("../src/services/market/indicators.service");
const { analyzeMarket } = require("../src/services/ai/deepseek.service");

async function main() {
  const report = {
    startedAt: new Date().toISOString(),
    coinDcxBalance: null,
    publicCandleData: null,
    deepSeekCandleAnalysis: null
  };

  console.log("\\n[1/3] Testing CoinDCX authenticated balance endpoint...");
  try {
    const balances = await getBalances();
    report.coinDcxBalance = {
      status: "PASS",
      currencyCount: Array.isArray(balances) ? balances.length : null,
      currencies: Array.isArray(balances) ? balances.map(b => b.currency || b.currency_short_name).filter(Boolean) : []
    };
    console.log("CoinDCX balance request: PASS");
    console.log("Balance records:", report.coinDcxBalance.currencyCount);
  } catch (error) {
    report.coinDcxBalance = { status: "FAIL", httpStatus: error.status || null, message: error.message };
    console.error("CoinDCX balance request: FAIL -", error.message);
  }

  console.log("\\n[2/3] Fetching real public 1-minute Futures candles...");
  let candles = [];
  try {
    candles = await getCandles(env.defaultPair, "1m", 120);
    report.publicCandleData = { status: candles.length >= 30 ? "PASS" : "WARN", pair: env.defaultPair, candleCount: candles.length };
    console.log("Public candle request:", report.publicCandleData.status, `(${candles.length} bars)`);
  } catch (error) {
    report.publicCandleData = { status: "FAIL", message: error.message };
    console.error("Public candle request: FAIL -", error.message);
  }

  console.log("\\n[3/3] Sending candle data to DeepSeek Chat Completions...");
  if (!env.deepseek.apiKey) {
    report.deepSeekCandleAnalysis = { status: "SKIP", message: "DEEPSEEK_API_KEY not configured" };
    console.log("DeepSeek request: SKIP - no key configured");
  } else if (candles.length < 30) {
    report.deepSeekCandleAnalysis = { status: "SKIP", message: "Insufficient real candle data" };
    console.log("DeepSeek request: SKIP - insufficient candles");
  } else {
    try {
      const result = await analyzeMarket({
        pair: env.defaultPair,
        analysisFrequency: env.defaultAnalysisFrequency,
        candlesByTimeframe: { "1m": candles.slice(-100) },
        indicatorsByTimeframe: { "1m": analyzeCandles(candles) },
        note: "Integration verification only. Analyze the candle data; do not execute a trade."
      });
      report.deepSeekCandleAnalysis = {
        status: "PASS",
        model: result.model,
        latencyMs: result.latencyMs,
        action: result.decision.action,
        confidencePct: result.decision.confidencePct
      };
      console.log("DeepSeek candle analysis: PASS");
      console.log("Decision:", result.decision.action, "| confidence:", result.decision.confidencePct);
    } catch (error) {
      report.deepSeekCandleAnalysis = { status: "FAIL", httpStatus: error.response?.status || error.status || null, message: error.message };
      console.error("DeepSeek candle analysis: FAIL -", error.message);
    }
  }

  console.log("\\n========== INTEGRATION REPORT ==========");
  console.log(JSON.stringify(report, null, 2));
  const failed = report.coinDcxBalance.status === "FAIL" ||
    report.publicCandleData.status === "FAIL" ||
    report.deepSeekCandleAnalysis.status === "FAIL";
  process.exitCode = failed ? 1 : 0;
}

main().catch(error => {
  console.error("Verification script failed:", error.message);
  process.exitCode = 1;
});
