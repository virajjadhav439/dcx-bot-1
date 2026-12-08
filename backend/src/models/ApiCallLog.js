const mongoose = require("mongoose");

const ApiCallLogSchema = new mongoose.Schema({
  provider: { type: String, enum: ["CoinDCX", "DeepSeek", "ForexFactory", "Internal"], required: true },
  action: { type: String, required: true },
  outcome: { type: String, enum: ["HOLD", "MARKET_BUY", "MARKET_SELL", "LIMIT_BUY", "LIMIT_SELL", "SUCCESS", "ERROR", "SKIPPED"], default: "SUCCESS" },
  httpStatus: Number,
  durationMs: Number,
  success: { type: Boolean, default: false },
  message: String,
  metadata: mongoose.Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now, index: true }
}, { minimize: false });

module.exports = mongoose.model("ApiCallLog", ApiCallLogSchema);
