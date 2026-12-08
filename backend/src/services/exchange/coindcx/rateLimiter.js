// CoinDCX docs state a general API ceiling of 16 requests/second and 960/minute.
// Endpoint-specific ceilings may be lower. This limiter enforces both configurable global ceilings.
class RollingWindowLimiter {
  constructor({ maxRps = 16, maxRpm = 960 } = {}) {
    this.maxRps = maxRps;
    this.maxRpm = maxRpm;
    this.timestamps = [];
    this.queue = Promise.resolve();
  }

  async acquire() {
    const run = async () => {
      while (true) {
        const now = Date.now();
        this.timestamps = this.timestamps.filter((ts) => now - ts < 60_000);
        const lastSecond = this.timestamps.filter((ts) => now - ts < 1_000);
        const secondWait = lastSecond.length >= this.maxRps
          ? Math.max(5, 1_000 - (now - lastSecond[0]) + 5)
          : 0;
        const minuteWait = this.timestamps.length >= this.maxRpm
          ? Math.max(5, 60_000 - (now - this.timestamps[0]) + 5)
          : 0;
        const waitMs = Math.max(secondWait, minuteWait);
        if (!waitMs) {
          this.timestamps.push(Date.now());
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    };
    const result = this.queue.then(run);
    this.queue = result.catch(() => {});
    return result;
  }
}

module.exports = { RollingWindowLimiter };
