const mongoose = require("mongoose");

const NewsEventSchema = new mongoose.Schema({
  eventKey: { type: String, unique: true },
  title: String,
  currency: String,
  impact: String,
  eventTime: Date,
  actual: String,
  forecast: String,
  previous: String,
  source: { type: String, default: "Forex Factory weekly JSON feed" },
  sourceUpdatedAt: Date
}, { timestamps: true, minimize: false });

NewsEventSchema.index({ eventTime: 1, impact: 1 });
module.exports = mongoose.model("NewsEvent", NewsEventSchema);
