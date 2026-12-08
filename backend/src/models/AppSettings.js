const mongoose = require("mongoose");

const AppSettingsSchema = new mongoose.Schema({
  key: { type: String, default: "default", unique: true, immutable: true },
  settings: { type: mongoose.Schema.Types.Mixed, required: true },
  version: { type: Number, default: 1 },
  updatedAt: { type: Date, default: Date.now }
}, { minimize: false });

module.exports = mongoose.model("AppSettings", AppSettingsSchema);
