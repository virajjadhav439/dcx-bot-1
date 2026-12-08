function normalizeCandle(c) {
  const time = Number(c.time ?? c.t ?? c.open_time);
  return {
    time: time > 1e12 ? Math.floor(time / 1000) : time,
    open: Number(c.open ?? c.o),
    high: Number(c.high ?? c.h),
    low: Number(c.low ?? c.l),
    close: Number(c.close ?? c.c),
    volume: Number(c.volume ?? c.v ?? 0),
    quoteVolume: Number(c.quote_volume ?? c.q ?? 0),
    complete: c.x !== false
  };
}

function aggregateCandles(candles, targetMinutes) {
  const sorted = [...candles].sort((a, b) => a.time - b.time);
  const buckets = new Map();
  for (const candle of sorted) {
    const bucketStart = Math.floor(candle.time / (targetMinutes * 60)) * targetMinutes * 60;
    const current = buckets.get(bucketStart);
    if (!current) {
      buckets.set(bucketStart, {
        time: bucketStart,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
        quoteVolume: candle.quoteVolume || 0,
        complete: candle.complete
      });
    } else {
      current.high = Math.max(current.high, candle.high);
      current.low = Math.min(current.low, candle.low);
      current.close = candle.close;
      current.volume += candle.volume;
      current.quoteVolume += candle.quoteVolume || 0;
      current.complete = current.complete && candle.complete;
    }
  }
  return [...buckets.values()];
}

module.exports = { normalizeCandle, aggregateCandles };
