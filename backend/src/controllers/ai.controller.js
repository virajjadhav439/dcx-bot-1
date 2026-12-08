const { runAnalysis } = require("../services/market/analysis.service");
const AiAnalysis = require("../models/AiAnalysis");

async function analyze(req, res) {
  const result = await runAnalysis({
    pair: req.body?.pair,
    includeChartImage: req.body?.chartImageDataUrl || null
  });
  res.json({ success: true, data: result });
}

async function recent(req, res) {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const items = await AiAnalysis.find().sort({ createdAt: -1 }).limit(limit).lean();
  res.json({ success: true, data: items });
}

module.exports = { analyze, recent };
