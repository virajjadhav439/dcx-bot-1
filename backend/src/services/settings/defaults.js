const env = require("../../config/env");

const DEFAULT_SETTINGS = {
  masterBotEnabled: false,
  liveTradingEnabled: false,
  deepseekEnabled: true,
  newsBlackoutEnabled: true,
  closePositionsAtSessionEnd: false,
  analysisFrequency: env.defaultAnalysisFrequency,
  analysisTimeframe: "1m",
  primaryPair: env.defaultPair,
  referencePairs: ["B-ETH_USDT", "B-XAU_USDT", "B-CL_USDT"],
  marginCurrency: env.defaultMarginCurrency,
  timezone: env.defaultTimezone,
  manualMarginInr: 0,
  defaultMarginPercent: 10,
  leverage: 90,
  maxOpenPositions: 1,
  breakEvenRoePct: 3,
  slRoePct: -20,
  tpRoePct: 40,
  confidenceTiers: {
    standard: { minConfidence: 70, marginPercent: 10, maxStopLossRoePct: -20 },
    high: { minConfidence: 85, marginPercent: 25, maxStopLossRoePct: -10 }
  },
  targetPips: 100,
  pipSize: null,
  orderType: "market_order",
  newsBlackoutBeforeMinutes: 5,
  newsBlackoutAfterMinutes: 5,
  newsImpactMinimum: "High",
  newsCurrencies: ["USD"],
  asiaSession: { timezone: "Asia/Kolkata", start: "05:30", end: "14:30", tradeGoal: 2 },
  londonSession: { timezone: "Asia/Kolkata", start: "12:30", end: "21:30", tradeGoal: 0 },
  newYorkSession: { timezone: "Asia/Kolkata", start: "19:00", end: "04:00", tradeGoal: 1 },
  maxTradesPerDay: 3,
  singlePositionOnly: true,
  aiAutoExecute: false,
  chartUpdateMode: "exchange-events",
  apiCooldownSeconds: 0
};

module.exports = { DEFAULT_SETTINGS };
