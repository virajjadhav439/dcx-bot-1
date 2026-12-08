export function ema(values, period) {
  if (!values.length) return null;
  const alpha = 2 / (period + 1);
  return values.reduce((previous, value, index) => index === 0 ? value : value * alpha + previous * (1 - alpha), values[0]);
}

export function computeDashboardIndicators(candles = []) {
  if (!Array.isArray(candles) || candles.length < 15) return { ready: false };
  const closes = candles.map(c => Number(c.close));
  const last = candles.at(-1);
  const prev = candles.at(-2);
  const ema12 = ema(closes.slice(-Math.min(closes.length, 120)), 12);
  const ema200 = closes.length >= 200 ? ema(closes, 200) : null;
  const period = 14;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i += 1) {
    const change = closes[i] - closes[i - 1];
    gains += Math.max(change, 0);
    losses += Math.max(-change, 0);
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  const rsi = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  const trs = [];
  for (let i = Math.max(1, candles.length - 14); i < candles.length; i += 1) {
    const c = candles[i];
    const p = candles[i - 1];
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
  }
  const atr = trs.length ? trs.reduce((a, b) => a + b, 0) / trs.length : null;
  const recentVolumes = candles.slice(-21, -1).map(c => Number(c.volume || 0));
  const avgVolume = recentVolumes.length ? recentVolumes.reduce((a, b) => a + b, 0) / recentVolumes.length : 0;
  const volumeRatio = avgVolume > 0 ? Number(last.volume || 0) / avgVolume : null;
  const recent = candles.slice(-Math.min(50, candles.length));
  let pv = 0;
  let volume = 0;
  for (const candle of recent) {
    const v = Number(candle.volume || 0);
    pv += ((candle.high + candle.low + candle.close) / 3) * v;
    volume += v;
  }
  const vwap = volume > 0 ? pv / volume : null;
  const range = Math.max(0, last.high - last.low);
  const body = Math.abs(last.close - last.open);
  const bodyRatio = range > 0 ? body / range : 0;
  const closeLocation = range > 0 ? (last.close - last.low) / range : 0.5;
  const displacement = atr && body >= atr * 1.2 && bodyRatio >= 0.65;
  return {
    ready: true,
    close: last.close,
    changePct: prev?.close ? ((last.close - prev.close) / prev.close) * 100 : 0,
    ema12,
    ema200,
    rsi,
    atr,
    adx: null,
    vwap,
    volumeRatio,
    bodyRatio,
    closeLocation,
    displacement,
    candleBias: last.close > last.open ? "bullish" : last.close < last.open ? "bearish" : "neutral",
    strongBuyCandle: last.close > last.open && displacement && closeLocation >= 0.75 && (volumeRatio == null || volumeRatio >= 1.5),
    strongSellCandle: last.close < last.open && displacement && closeLocation <= 0.25 && (volumeRatio == null || volumeRatio >= 1.5)
  };
}

export function emaSeries(candles, period) {
  const values = candles.map(c => Number(c.close));
  if (!values.length) return [];
  const alpha = 2 / (period + 1);
  let previous = values[0];
  return values.map((value, index) => {
    if (index > 0) previous = value * alpha + previous * (1 - alpha);
    return { time: candles[index].time, value: previous };
  });
}

export function formatNumber(value, digits = 2) {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return Number(value).toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatMoney(value, currency = "INR") {
  if (value == null || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value));
}

export function stableJson(value) {
  const sort = input => {
    if (Array.isArray(input)) return input.map(sort);
    if (input && typeof input === "object") return Object.fromEntries(Object.keys(input).sort().map(k => [k, sort(input[k])]));
    return input;
  };
  return JSON.stringify(sort(value));
}
