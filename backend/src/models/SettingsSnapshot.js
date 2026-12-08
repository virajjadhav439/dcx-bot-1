const mongoose = require("mongoose");

const SettingsSnapshotSchema = new mongoose.Schema({
  version: { type: Number, required: true },
  settings: { type: mongoose.Schema.Types.Mixed, required: true },
  changedKeys: [{ type: String }],
  savedAt: { type: Date, default: Date.now }
}, { minimize: false });

SettingsSnapshotSchema.index({ savedAt: -1 });
module.exports = mongoose.model("SettingsSnapshot", SettingsSnapshotSchema);
