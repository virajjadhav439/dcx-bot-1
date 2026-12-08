const ApiCallLog = require("../models/ApiCallLog");
const AiAnalysis = require("../models/AiAnalysis");
const Trade = require("../models/Trade");
const { getSettings } = require("../services/settings/settings.service");
const env = require("../config/env");

async function dashboard(req, res) {
  const [settings, calls, latestAnalysis, activeTrades, tradeCount] = await Promise.all([
    getSettings(),
    ApiCallLog.find().sort({ createdAt: -1 }).limit(10).lean(),
    AiAnalysis.findOne().sort({ createdAt: -1 }).lean(),
    Trade.find({ status: { $in: ["submitted", "initial", "open", "pending_fill", "pending_reconciliation", "partially_filled"] } }).sort({ createdAt: -1 }).limit(10).lean(),
    Trade.countDocuments()
  ]);
  const stream = req.app.get("marketStream");
  res.json({
    success: true,
    data: {
      settings,
      marketStream: stream?.getStatus?.() || { status: "not-started" },
      execution: {
        serverLiveEnabled: env.liveTradingEnabled,
        liveAckConfigured: env.liveTradingAck === "I_UNDERSTAND_LIVE_ORDERS",
        privateCredentialsConfigured: Boolean(env.coindcx.apiKey && env.coindcx.apiSecret),
        deepseekConfigured: Boolean(env.deepseek.apiKey)
      },
      latestAnalysis,
      activeTrades,
      tradeCount,
      recentApiCalls: calls
    }
  });
}

async function apiLogs(req, res) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const [items, total] = await Promise.all([
    ApiCallLog.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ApiCallLog.countDocuments()
  ]);
  res.json({ success: true, data: { items, page, limit, total, pages: Math.ceil(total / limit) } });
}

module.exports = { dashboard, apiLogs };
