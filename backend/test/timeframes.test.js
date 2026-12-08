const test = require("node:test");
const assert = require("node:assert/strict");
const { TIMEFRAMES, ANALYSIS_FREQUENCIES, frequencyMs } = require("../src/utils/timeframes");
const { aggregateCandles } = require("../src/utils/candles");

test("dashboard candle timeframes and AI frequencies match the spec", () => {
  assert.deepEqual(TIMEFRAMES, ["1m", "3m", "5m", "15m", "1h", "4h", "1d"]);
  assert.deepEqual(ANALYSIS_FREQUENCIES, ["30s", "1m", "2m", "3m", "5m", "15m"]);
  assert.equal(frequencyMs("30s"), 30_000);
  assert.equal(frequencyMs("5m"), 300_000);
});

test("candle aggregation uses first open, max high, min low, final close and summed volume", () => {
  const candles = [
    { time: 0, open: 10, high: 12, low: 9, close: 11, volume: 5, complete: true },
    { time: 60, open: 11, high: 14, low: 10, close: 13, volume: 7, complete: true },
    { time: 120, open: 13, high: 13.5, low: 8, close: 9, volume: 3, complete: true },
    { time: 180, open: 9, high: 10, low: 7, close: 8, volume: 2, complete: true }
  ];
  const result = aggregateCandles(candles, 3);
  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { time: 0, open: 10, high: 14, low: 8, close: 9, volume: 15, quoteVolume: 0, complete: true });
  assert.equal(result[1].close, 8);
});
