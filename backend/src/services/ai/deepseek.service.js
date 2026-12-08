const axios = require("axios");
const env = require("../../config/env");
const AiAnalysis = require("../../models/AiAnalysis");
const { writeApiLog } = require("../logging/apiLog.service");
const { buildAnalysisMessages } = require("./tradingPrompt");

function validateDecision(data) {
  const allowedActions = ["HOLD", "MARKET_BUY", "MARKET_SELL", "LIMIT_BUY", "LIMIT_SELL"];
  if (!data || !allowedActions.includes(data.action)) throw new Error("DeepSeek response has an invalid action");
  const confidencePct = Number(data.confidencePct);
  if (!Number.isFinite(confidencePct) || confidencePct < 0 || confidencePct > 100) {
    throw new Error("DeepSeek response confidencePct must be between 0 and 100");
  }
  if (data.action === "HOLD" && data.direction !== "NONE" && data.direction !== undefined) {
    throw new Error("HOLD response must not request a direction");
  }
  if (data.action !== "HOLD" && !["LONG", "SHORT"].includes(data.direction)) {
    throw new Error("Trade response must specify LONG or SHORT");
  }
  return {
    action: data.action,
    confidencePct,
    direction: data.action === "HOLD" ? "NONE" : data.direction,
    orderType: data.action.startsWith("LIMIT") ? "limit_order" : data.action.startsWith("MARKET") ? "market_order" : "none",
    entryPrice: data.entryPrice == null ? null : Number(data.entryPrice),
    stopLossRoePct: data.stopLossRoePct == null ? null : Number(data.stopLossRoePct),
    takeProfitRoePct: data.takeProfitRoePct == null ? null : Number(data.takeProfitRoePct),
    targetPips: data.targetPips == null ? null : Number(data.targetPips),
    pipSize: data.pipSize == null ? null : Number(data.pipSize),
    setup: String(data.setup || ""),
    marketBias: data.marketBias || "neutral",
    session: data.session || "unknown",
    reason: String(data.reason || ""),
    supportingEvidence: Array.isArray(data.supportingEvidence) ? data.supportingEvidence : [],
    contradictingEvidence: Array.isArray(data.contradictingEvidence) ? data.contradictingEvidence : [],
    invalidation: String(data.invalidation || ""),
    timeframesUsed: Array.isArray(data.timeframesUsed) ? data.timeframesUsed : [],
    newsRisk: data.newsRisk || "unknown"
  };
}

async function analyzeMarket(payload) {
  if (!env.deepseek.apiKey) throw new Error("DEEPSEEK_API_KEY is not configured");
  const started = Date.now();
  try {
    const response = await axios.post(`${env.deepseek.baseUrl}/chat/completions`, {
      model: env.deepseek.model,
      messages: buildAnalysisMessages(payload),
      response_format: { type: "json_object" },
      thinking: { type: "disabled" },
      max_tokens: 1800,
      temperature: 0.1,
      stream: false
    }, {
      headers: {
        "Authorization": `Bearer ${env.deepseek.apiKey}`,
        "Content-Type": "application/json"
      },
      timeout: env.deepseek.timeoutMs
    });

    const raw = response.data?.choices?.[0]?.message?.content;
    if (!raw || !raw.trim()) throw new Error("DeepSeek returned empty JSON content");
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw new Error("DeepSeek returned non-JSON content"); }
    const decision = validateDecision(parsed);
    const latencyMs = Date.now() - started;

    const { chartImageDataUrl, ...safeInput } = payload;
    const record = await AiAnalysis.create({
      pair: payload.pair,
      model: response.data.model || env.deepseek.model,
      frequency: payload.analysisFrequency,
      candleTimeframes: Object.keys(payload.candlesByTimeframe || {}),
      inputSummary: { ...safeInput, chartImageIncluded: Boolean(chartImageDataUrl) },
      decision,
      success: true,
      latencyMs
    });

    await writeApiLog({
      provider: "DeepSeek", action: "CHAT_COMPLETION", success: true,
      httpStatus: response.status, durationMs: latencyMs,
      outcome: decision.action, message: "DeepSeek market analysis completed",
      metadata: { pair: payload.pair, model: response.data.model, analysisId: String(record._id) }
    });

    return { decision, analysisId: record._id, model: response.data.model || env.deepseek.model, latencyMs };
  } catch (error) {
    const latencyMs = Date.now() - started;
    await AiAnalysis.create({
      pair: payload.pair || "unknown",
      model: env.deepseek.model,
      frequency: payload.analysisFrequency,
      candleTimeframes: Object.keys(payload.candlesByTimeframe || {}),
      inputSummary: { chartImageIncluded: Boolean(payload.chartImageDataUrl) },
      success: false,
      error: String(error.message || "DeepSeek request failed").slice(0, 500),
      latencyMs
    }).catch(() => null);
    await writeApiLog({
      provider: "DeepSeek", action: "CHAT_COMPLETION", success: false,
      httpStatus: error.response?.status || error.status,
      durationMs: latencyMs,
      outcome: "ERROR",
      message: error.response?.data?.error?.message || error.message || "DeepSeek request failed"
    });
    throw error;
  }
}

module.exports = { analyzeMarket, validateDecision };
