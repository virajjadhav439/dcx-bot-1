function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function roundToIncrement(value, increment) {
  const step = Number(increment);
  if (!Number.isFinite(step) || step <= 0) return Number(value);
  const decimals = Math.max(0, (String(step).split(".")[1] || "").length);
  return Number((Math.round(Number(value) / step) * step).toFixed(decimals));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value)));
}

module.exports = { safeJsonParse, roundToIncrement, clamp };
