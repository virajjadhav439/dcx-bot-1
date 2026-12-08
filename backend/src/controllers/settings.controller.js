const { getSettings, saveSettings, getSettingsHistory } = require("../services/settings/settings.service");

async function readSettings(req, res) {
  res.json({ success: true, data: await getSettings() });
}

async function updateSettings(req, res) {
  const result = await saveSettings(req.body || {});
  res.json({ success: true, ...result });
}

async function history(req, res) {
  res.json({ success: true, data: await getSettingsHistory(req.query.limit) });
}

module.exports = { readSettings, updateSettings, history };
