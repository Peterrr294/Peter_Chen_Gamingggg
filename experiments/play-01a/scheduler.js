// One in-flight transaction and at most one replaceable intention. Running work always finishes atomically.
export class IncrementalScheduler {
  constructor(run, { onResult = () => {}, onError = () => {}, intervalMs = 220 } = {}) {
    this.run = run; this.onResult = onResult; this.onError = onError; this.intervalMs = intervalMs;
    this.running = false; this.held = false; this.pending = null; this.latest = null; this.timer = null; this.waiters = [];
    this.metrics = { maxInFlight: 0, maxPending: 0, superseded: 0, started: 0, committed: 0 };
  }
  copy(intent) { return { ...intent, position: { ...intent.position }, direction: { ...(intent.direction ?? { x: 0, z: 0 }) } }; }
  begin(intent) { this.held = true; this.latest = this.copy(intent); this.offer(this.latest); }
  move(intent) {
    if (!this.held) return;
    this.latest = this.copy(intent); this.offer(this.latest);
  }
  touch(intent) { if (!this.running) this.offer(this.copy(intent)); }
  offer(intent) {
    if (this.pending) this.metrics.superseded++;
    this.pending = this.copy(intent); this.metrics.maxPending = 1;
    if (!this.running && !this.timer) void this.pump();
  }
  async pump() {
    const intent = this.pending; this.pending = null;
    if (!intent || this.running) return;
    this.running = true; this.metrics.maxInFlight = 1; this.metrics.started++;
    let accepted = false;
    try {
      const result = await this.run(intent); accepted = result.accepted;
      if (accepted) this.metrics.committed++;
      this.onResult(result, intent);
    } catch (error) { this.onError(error); this.held = false; this.pending = null; }
    finally {
      this.running = false;
      if (this.held && (accepted || this.pending)) {
        if (!this.pending) this.pending = this.copy(this.latest);
        this.timer = setTimeout(() => { this.timer = null; void this.pump(); }, this.intervalMs);
      } else { this.pending = null; this.resolveIdle(); }
    }
  }
  release() {
    this.held = false; this.pending = null; clearTimeout(this.timer); this.timer = null;
    if (!this.running) this.resolveIdle();
  }
  resolveIdle() { for (const resolve of this.waiters.splice(0)) resolve(); }
  async stop() { this.release(); if (this.running) await new Promise(resolve => this.waiters.push(resolve)); }
  get idle() { return !this.running && !this.pending && !this.timer; }
}
