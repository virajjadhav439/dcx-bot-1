const TIMEFRAMES = ["1m", "3m", "5m", "15m", "1h", "4h", "1d"];
const ANALYSIS_FREQUENCIES = ["30s", "1m", "2m", "3m", "5m", "15m"];

const MS_BY_TIMEFRAME = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000
};

function frequencyMs(value) {
  const match = /^(\d+)(s|m)$/.exec(value || "");
  if (!match) throw new Error(`Unsupported analysis frequency: ${value}`);
  return Number(match[1]) * (match[2] === "s" ? 1000 : 60_000);
}

function isBoundary(epochMs, intervalMs) {
  return epochMs % intervalMs < 1000;
}

module.exports = { TIMEFRAMES, ANALYSIS_FREQUENCIES, MS_BY_TIMEFRAME, frequencyMs, isBoundary };
