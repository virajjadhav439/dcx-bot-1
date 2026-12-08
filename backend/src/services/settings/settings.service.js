const AppSettings = require("../../models/AppSettings");
const SettingsSnapshot = require("../../models/SettingsSnapshot");
const { DEFAULT_SETTINGS } = require("./defaults");
const { ANALYSIS_FREQUENCIES, TIMEFRAMES } = require("../../utils/timeframes");

const ALLOWED_KEYS = new Set(Object.keys(DEFAULT_SETTINGS));

function mergeSettings(base, patch) {
  const next = { ...base };
  for (const [key, value] of Object.entries(patch || {})) {
    if (!ALLOWED_KEYS.has(key)) continue;
    if (key === "confidenceTiers") {
      next.confidenceTiers = {
        standard: { ...base.confidenceTiers.standard, ...(value?.standard || {}) },
        high: { ...base.confidenceTiers.high, ...(value?.high || {}) }
      };
    } else if (["asiaSession", "londonSession", "newYorkSession"].includes(key)) {
      next[key] = { ...base[key], ...(value || {}) };
    } else {
      next[key] = value;
    }
  }
  if (!ANALYSIS_FREQUENCIES.includes(next.analysisFrequency)) throw new Error("Unsupported DeepSeek analysis frequency");
  if (!TIMEFRAMES.includes(next.analysisTimeframe)) throw new Error("Unsupported analysis timeframe");
  if (!["market_order", "limit_order"].includes(next.orderType)) throw new Error("Unsupported order type");
  next.leverage = Math.max(1, Math.min(150, Number(next.leverage) || 1));
  next.manualMarginInr = Math.max(0, Number(next.manualMarginInr) || 0);
  next.defaultMarginPercent = Math.max(1, Math.min(100, Number(next.defaultMarginPercent) || 10));
  next.breakEvenRoePct = Number(next.breakEvenRoePct);
  next.slRoePct = Number(next.slRoePct);
  next.tpRoePct = Number(next.tpRoePct);
  if (!(next.breakEvenRoePct > 0)) throw new Error("Break-even ROE must be positive");
  if (!(next.slRoePct < 0)) throw new Error("Stop-loss setting must be negative %ROE");
  if (!(next.tpRoePct > 0)) throw new Error("Take-profit setting must be positive %ROE");
  for (const tierName of ["standard", "high"]) {
    const tier = next.confidenceTiers[tierName];
    tier.minConfidence = Math.max(0, Math.min(100, Number(tier.minConfidence)));
    tier.marginPercent = Math.max(1, Math.min(100, Number(tier.marginPercent)));
    tier.maxStopLossRoePct = Number(tier.maxStopLossRoePct);
    if (!(tier.maxStopLossRoePct < 0)) throw new Error(`${tierName} tier maximum stop-loss must be negative %ROE`);
  }
  if (next.pipSize != null && (!(Number(next.pipSize) > 0) || !Number.isFinite(Number(next.pipSize)))) throw new Error("pipSize must be a positive number or blank");
  next.pipSize = next.pipSize == null ? null : Number(next.pipSize);
  next.newsCurrencies = Array.isArray(next.newsCurrencies) ? [...new Set(next.newsCurrencies.map(v => String(v).trim().toUpperCase()).filter(Boolean))] : ["USD"];
  next.targetPips = [100, 200, 300].includes(Number(next.targetPips)) ? Number(next.targetPips) : 100;
  next.maxOpenPositions = Math.max(1, Math.min(1, Number(next.maxOpenPositions) || 1));
  next.newsBlackoutBeforeMinutes = Math.max(0, Math.min(60, Number(next.newsBlackoutBeforeMinutes) || 0));
  next.newsBlackoutAfterMinutes = Math.max(0, Math.min(60, Number(next.newsBlackoutAfterMinutes) || 0));
  next.masterBotEnabled = Boolean(next.masterBotEnabled);
  next.liveTradingEnabled = Boolean(next.liveTradingEnabled);
  next.deepseekEnabled = Boolean(next.deepseekEnabled);
  next.newsBlackoutEnabled = Boolean(next.newsBlackoutEnabled);
  next.aiAutoExecute = Boolean(next.aiAutoExecute);
  return next;
}

function changedKeys(before, after) {
  return Object.keys(after).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
}

async function getSettings() {
  let doc = await AppSettings.findOne({ key: "default" }).lean();
  if (!doc) {
    doc = await AppSettings.create({ key: "default", settings: DEFAULT_SETTINGS, version: 1 });
    await SettingsSnapshot.create({ version: 1, settings: DEFAULT_SETTINGS, changedKeys: Object.keys(DEFAULT_SETTINGS) });
    return { ...DEFAULT_SETTINGS, _version: 1 };
  }
  return { ...DEFAULT_SETTINGS, ...doc.settings, _version: doc.version };
}

async function saveSettings(patch) {
  const current = await getSettings();
  const currentVersion = current._version || 1;
  const before = { ...current };
  delete before._version;
  const next = mergeSettings(before, patch);
  const keys = changedKeys(before, next);
  if (!keys.length) return { settings: current, changedKeys: [], saved: false };
  const version = currentVersion + 1;
  const updated = await AppSettings.findOneAndUpdate(
    { key: "default" },
    { $set: { settings: next, version, updatedAt: new Date() }, $setOnInsert: { key: "default" } },
    { upsert: true, new: true }
  ).lean();
  await SettingsSnapshot.create({ version, settings: next, changedKeys: keys });
  return { settings: { ...updated.settings, _version: updated.version }, changedKeys: keys, saved: true };
}

async function getSettingsHistory(limit = 20) {
  return SettingsSnapshot.find().sort({ savedAt: -1 }).limit(Math.min(100, Math.max(1, Number(limit) || 20))).lean();
}

module.exports = { DEFAULT_SETTINGS, getSettings, saveSettings, getSettingsHistory };
