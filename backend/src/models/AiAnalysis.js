const mongoose = require("mongoose");

const AiAnalysisSchema = new mongoose.Schema({
  pair: { type: String, required: true, index: true },
  model: String,
  frequency: String,
  candleTimeframes: [String],
  inputSummary: mongoose.Schema.Types.Mixed,
  decision: mongoose.Schema.Types.Mixed,
  success: { type: Boolean, default: false },
  error: String,
  latencyMs: Number,
  createdAt: { type: Date, default: Date.now, index: true }
}, { minimize: false });

module.exports = mongoose.model("AiAnalysis", AiAnalysisSchema);
