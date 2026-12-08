const { frequencyMs } = require("../../utils/timeframes");

class AnalysisScheduler {
  constructor({ getFrequency, onTick, enabled, clock = () => Date.now() }) {
    this.getFrequency = getFrequency;
    this.onTick = onTick;
    this.enabled = enabled;
    this.clock = clock;
    this.timer = null;
    this.running = false;
    this.lastBucket = null;
  }

  start() {
    if (this.running) return;
    this.running = true;
    void this.scheduleNext();
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  async scheduleNext() {
    if (!this.running) return;
    let intervalMs = 5 * 60_000;
    try {
      // getFrequency may be async (settings are stored in MongoDB).
      intervalMs = frequencyMs(await this.getFrequency());
    } catch {
      // Safe fallback while settings cannot be read.
    }
    if (!this.running) return;
    const now = this.clock();
    const nextBoundary = Math.floor(now / intervalMs + 1) * intervalMs;
    const delay = Math.max(20, nextBoundary - now + 250);
    this.timer = setTimeout(async () => {
      try {
        const bucket = Math.floor(this.clock() / intervalMs);
        if (bucket !== this.lastBucket && this.enabled()) {
          this.lastBucket = bucket;
          await this.onTick({ scheduledAt: new Date(this.clock()), intervalMs });
        }
      } catch (error) {
        console.error("[AI SCHEDULER]", error.message);
      } finally {
        void this.scheduleNext();
      }
    }, delay);
  }
}

module.exports = { AnalysisScheduler };
