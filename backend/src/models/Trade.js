const mongoose = require("mongoose");

const TradeSchema = new mongoose.Schema({
  exchangeOrderId: { type: String, index: true },
  exchangePositionId: { type: String, index: true },
  pair: { type: String, required: true, index: true },
  marginCurrency: { type: String, default: "INR" },
  side: { type: String, enum: ["buy", "sell"], required: true },
  direction: { type: String, enum: ["LONG", "SHORT"], required: true },
  orderType: { type: String, enum: ["market_order", "limit_order"], required: true },
  status: { type: String, default: "submitted", index: true },
  outcome: { type: String, enum: ["HOLD", "MARKET_BUY", "MARKET_SELL", "LIMIT_BUY", "LIMIT_SELL"], default: "HOLD" },
  marginAmount: { type: Number, required: true },
  leverage: { type: Number, required: true },
  quantity: { type: Number, required: true },
  entryPrice: Number,
  exitPrice: Number,
  stopLossPrice: Number,
  takeProfitPrice: Number,
  stopLossRoePct: Number,
  takeProfitRoePct: Number,
  targetPips: Number,
  pipSize: Number,
  confidencePct: Number,
  reason: String,
  aiAnalysisId: { type: mongoose.Schema.Types.ObjectId, ref: "AiAnalysis" },
  apiResponse: mongoose.Schema.Types.Mixed,
  realizedPnl: { type: Number, default: null },
  floatingPnl: { type: Number, default: null },
  openedAt: { type: Date, default: Date.now },
  closedAt: Date,
  lastSyncedAt: Date,
  tpslStatus: { type: String, default: "not_attached" },
  warnings: [String]
}, { timestamps: true, minimize: false });

TradeSchema.index({ createdAt: -1 });
TradeSchema.index({ pair: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("Trade", TradeSchema);
