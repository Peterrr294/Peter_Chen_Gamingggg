import { worldConfig } from './worldConfig.js';
import { PlaySession } from './PlaySession.js';

export class Worlds {
  constructor() { this.sessions = new Map(); this.activeId = null; this.nextInstance = 1; }
  get active() { return this.sessions.get(this.activeId); }
  create(draft) {
    if (this.sessions.size >= 3) throw new Error('Three session worlds are already preserved. Return to one of them; reload only after exporting histories to begin a fresh session.');
    const config = worldConfig({ ...draft, instanceId: undefined }, this.nextInstance);
    const session = new PlaySession(config); // failure retains the current world and the instance counter
    this.sessions.set(config.instanceId, session); this.activeId = config.instanceId; this.nextInstance++;
    return session;
  }
  select(id) {
    if (!this.sessions.has(id)) throw new Error('Unknown session world.');
    this.activeId = id; return this.active;
  }
  list() { return [...this.sessions.values()].map(s => ({ config: s.config, hash: s.stateHash(), events: s.events.length, active: s === this.active })); }
}
