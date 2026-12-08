function ema(values, period) {
  if (!values.length) return null;
  const k = 2 / (period + 1);
  let value = values[0];
  for (let i = 1; i < values.length; i += 1) value = values[i] * k + value * (1 - k);
  return value;
}

function rsi(values, period = 14) {
  if (values.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    gain += Math.max(0, diff);
    loss += Math.max(0, -diff);
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(0, diff)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(0, -diff)) / period;
  }
  if (avgLoss === 0) return 100;
  return 100 - 100 / (1 + avgGain / avgLoss);
}

function atr(candles, period = 14) {
  if (candles.length < period + 1) return null;
  const trs = [];
  for (let i = 1; i < candles.length; i += 1) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose)));
  }
  let value = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < trs.length; i += 1) value = (value * (period - 1) + trs[i]) / period;
  return value;
}

function adx(candles, period = 14) {
  if (candles.length < period * 2 + 1) return null;
  const trs = [];
  const plusDM = [];
  const minusDM = [];
  for (let i = 1; i < candles.length; i += 1) {
    const current = candles[i];
    const previous = candles[i - 1];
    const up = current.high - previous.high;
    const down = previous.low - current.low;
    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
    trs.push(Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close)
    ));
  }
  let smTR = trs.slice(0, period).reduce((a, b) => a + b, 0);
  let smPlus = plusDM.slice(0, period).reduce((a, b) => a + b, 0);
  let smMinus = minusDM.slice(0, period).reduce((a, b) => a + b, 0);
  const dx = [];
  for (let i = period; i < trs.length; i += 1) {
    if (i > period) {
      smTR = smTR - smTR / period + trs[i];
      smPlus = smPlus - smPlus / period + plusDM[i];
      smMinus = smMinus - smMinus / period + minusDM[i];
    }
    const plusDI = smTR ? (100 * smPlus) / smTR : 0;
    const minusDI = smTR ? (100 * smMinus) / smTR : 0;
    const denom = plusDI + minusDI;
    dx.push(denom ? (100 * Math.abs(plusDI - minusDI)) / denom : 0);
  }
  if (dx.length < period) return null;
  let result = dx.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < dx.length; i += 1) result = (result * (period - 1) + dx[i]) / period;
  return result;
}

function sessionVwap(candles) {
  if (!candles.length) return null;
  const lastDay = new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10);
  const session = candles.filter(c => new Date(c.time * 1000).toISOString().slice(0, 10) === lastDay);
  let pv = 0;
  let volume = 0;
  for (const c of session) {
    const typical = (c.high + c.low + c.close) / 3;
    pv += typical * (c.volume || 0);
    volume += c.volume || 0;
  }
  return volume ? pv / volume : null;
}

function average(values) {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

function findStructure(candles, lookback = 20) {
  const recent = candles.slice(-lookback);
  if (recent.length < 7) return { bias: "unknown", bos: null, choch: null, swingHigh: null, swingLow: null };
  const highs = [];
  const lows = [];
  for (let i = 2; i < recent.length - 2; i += 1) {
    const c = recent[i];
    if (c.high > recent[i - 1].high && c.high > recent[i - 2].high && c.high >= recent[i + 1].high && c.high >= recent[i + 2].high) highs.push(c.high);
    if (c.low < recent[i - 1].low && c.low < recent[i - 2].low && c.low <= recent[i + 1].low && c.low <= recent[i + 2].low) lows.push(c.low);
  }
  const swingHigh = highs.at(-1) ?? Math.max(...recent.slice(0, -2).map(c => c.high));
  const swingLow = lows.at(-1) ?? Math.min(...recent.slice(0, -2).map(c => c.low));
  const last = recent.at(-1);
  const previous = recent.at(-2);
  let bos = null;
  if (last.close > swingHigh) bos = "bullish";
  if (last.close < swingLow) bos = "bearish";
  const prevBias = previous.close > (previous.open + previous.close) / 2 ? "bullish" : "bearish";
  const choch = bos && bos !== prevBias ? bos : null;
  const bias = bos || (last.close > (last.open + last.close) / 2 ? "bullish" : "bearish");
  return { bias, bos, choch, swingHigh, swingLow };
}

function detectFvgs(candles, maxItems = 5) {
  const found = [];
  for (let i = 2; i < candles.length; i += 1) {
    const a = candles[i - 2];
    const c = candles[i];
    if (a.high < c.low) found.push({ type: "bullish", low: a.high, high: c.low, formedAt: c.time });
    if (a.low > c.high) found.push({ type: "bearish", low: c.high, high: a.low, formedAt: c.time });
  }
  const latest = candles.at(-1);
  return found.slice(-maxItems).map(gap => ({
    ...gap,
    retest: latest.close >= gap.low && latest.close <= gap.high,
    invalidated: gap.type === "bullish" ? latest.close < gap.low : latest.close > gap.high,
    ifvgRetest: gap.type === "bullish"
      ? latest.close < gap.low && latest.high >= gap.low
      : latest.close > gap.high && latest.low <= gap.high
  }));
}

function detectLiquiditySweep(candles, lookback = 20) {
  if (candles.length < lookback + 1) return null;
  const prior = candles.slice(-(lookback + 1), -1);
  const recent = candles.at(-1);
  const priorHigh = Math.max(...prior.map(c => c.high));
  const priorLow = Math.min(...prior.map(c => c.low));
  if (recent.high > priorHigh && recent.close < priorHigh) return { direction: "bearish", level: priorHigh, sweptAt: recent.time };
  if (recent.low < priorLow && recent.close > priorLow) return { direction: "bullish", level: priorLow, sweptAt: recent.time };
  return null;
}

function analyzeCandles(candles) {
  if (!Array.isArray(candles) || candles.length < 30) {
    return { ready: false, reason: "At least 30 candles are required for a basic indicator summary" };
  }
  const closes = candles.map(c => Number(c.close));
  const volumes = candles.map(c => Number(c.volume || 0));
  const last = candles.at(-1);
  const previous = candles.at(-2);
  const atr14 = atr(candles, 14);
  const volumeAvg20 = average(volumes.slice(-21, -1));
  const body = Math.abs(last.close - last.open);
  const range = Math.max(1e-12, last.high - last.low);
  const closeLocation = (last.close - last.low) / range;
  const volumeRatio = volumeAvg20 ? (last.volume || 0) / volumeAvg20 : null;
  const displacement = atr14 ? body / atr14 : null;
  const strongBullish = last.close > last.open && displacement >= 0.6 && closeLocation >= 0.7 && (volumeRatio == null || volumeRatio >= 1.2);
  const strongBearish = last.close < last.open && displacement >= 0.6 && closeLocation <= 0.3 && (volumeRatio == null || volumeRatio >= 1.2);
  return {
    ready: true,
    lastPrice: last.close,
    candle: {
      direction: last.close > last.open ? "bullish" : last.close < last.open ? "bearish" : "neutral",
      bodyToAtr: displacement,
      closeLocation,
      volume: last.volume || 0,
      volumeAverage20: volumeAvg20,
      volumeRatio,
      strongBullish,
      strongBearish
    },
    ema12: ema(closes.slice(-Math.max(100, Math.min(closes.length, 200))), 12),
    ema200: closes.length >= 200 ? ema(closes.slice(-400), 200) : null,
    rsi14: rsi(closes, 14),
    atr14,
    adx14: adx(candles, 14),
    vwapDailyUtcProxy: sessionVwap(candles),
    structure: findStructure(candles),
    liquiditySweep: detectLiquiditySweep(candles),
    fvgs: detectFvgs(candles),
    trend: {
      aboveEma12: closes.at(-1) > (ema(closes, 12) || Infinity),
      aboveEma200: closes.length >= 200 ? closes.at(-1) > (ema(closes, 200) || Infinity) : null
    },
    candleTimestamp: last.time,
    previousClose: previous.close
  };
}

function orderBookImbalance(orderBook) {
  if (!orderBook || !orderBook.bids || !orderBook.asks) return null;
  const sum = (levels) => Object.values(levels).reduce((total, level) => {
    const quantity = Array.isArray(level) ? level[1] : (level?.quantity ?? level?.qty ?? level?.q ?? level);
    return total + (Number(quantity) || 0);
  }, 0);
  const bidVolume = sum(orderBook.bids);
  const askVolume = sum(orderBook.asks);
  const total = bidVolume + askVolume;
  return { bidVolume, askVolume, ratio: total ? (bidVolume - askVolume) / total : 0 };
}

function correlationMatrix(priceSeriesByPair) {
  const pairs = Object.keys(priceSeriesByPair || {});
  const returns = {};
  for (const pair of pairs) {
    const prices = priceSeriesByPair[pair] || [];
    returns[pair] = prices.slice(1).map((price, i) => {
      const prev = Number(prices[i]);
      return prev ? Number(price) / prev - 1 : 0;
    });
  }
  const corr = (a, b) => {
    const n = Math.min(a.length, b.length);
    if (n < 3) return null;
    const aa = a.slice(-n);
    const bb = b.slice(-n);
    const ma = average(aa);
    const mb = average(bb);
    const cov = average(aa.map((x, i) => (x - ma) * (bb[i] - mb)));
    const va = average(aa.map(x => (x - ma) ** 2));
    const vb = average(bb.map(x => (x - mb) ** 2));
    return va && vb ? cov / Math.sqrt(va * vb) : null;
  };
  return Object.fromEntries(pairs.map(a => [a, Object.fromEntries(pairs.map(b => [b, corr(returns[a], returns[b])]))]));
}

module.exports = {
  ema, rsi, atr, adx, sessionVwap, findStructure, detectFvgs,
  detectLiquiditySweep, analyzeCandles, orderBookImbalance, correlationMatrix
};
