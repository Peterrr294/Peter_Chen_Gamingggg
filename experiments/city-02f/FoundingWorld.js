// CITY-02F world (pure; Node + worker). Extends the CITY-02E StudioWorld (unchanged) with:
//   - an atomic founding: a founding that fails after the core chunk was generated restores the growth session snapshot,
//     so a failed founding leaves no chunk, city, layer or terrain residue (the CITY-02D rollback restores terrain only);
//   - a developer fault hook for the founding (labelled, off unless armed);
//   - a read-only 3D export of committed chunks (terrain grid, water surface, roads, buildings) for the City and Explore
//     views. Exporting never changes the world: it is checked against the state hash on every call.
import { StudioWorld } from '../city-02e/StudioWorld.js';
import { fnv } from '../directional-growth/growthIntent.js';

export const FOUNDING_WORLD_VERSION = 'CITY-02F/founding-world/v1';
export const PACKET_VERSION = 'CITY-02F/city3d/v1';
const TERRAIN_STEP = 2; // 257 x 257 samples at 4 m -> 129 x 129 at 8 m for display
export const DISPLAY_WIDTH = Object.freeze({ primary: 8, secondary: 6, lane: 4, default: 4 }); // metres, display only, for edges without a width

export class FoundingWorld extends StudioWorld {
  constructor({ worldSeed = 6202 } = {}) {
    super({ worldSeed });
    const identity = { ...this.config, version: FOUNDING_WORLD_VERSION }; delete identity.configId;
    this.config = Object.freeze({ ...identity, configId: fnv(JSON.stringify(identity)) }); this.foundingFailures = [];
  }
  // ---------- atomic founding ----------
  armFoundingFault() { if (!this.session) return { armed: false, reason: 'the fault is injected after core-chunk generation, which needs an existing session (second founding)' }; this.foundFault = true; return { armed: true }; }
  found(a) {
    const before = this.stateHash(); const snap = this.session ? this.session.growth.snapshot() : null; const hadSession = Boolean(this.session); const env = this.env;
    let restoreFault = null;
    if (this.foundFault && this.session) { // throw once inside the founding's own try block, after the chunk exists
      this.foundFault = false; const g = this.session.growth; const own = Object.hasOwn(g, 'morphRegion'); const orig = g.morphRegion;
      g.morphRegion = () => { throw new Error('injected founding fault (after core-chunk generation)'); };
      restoreFault = () => { if (own) g.morphRegion = orig; else delete g.morphRegion; };
    }
    let r; try { r = super.found(a); } finally { restoreFault?.(); }
    if (!r.accepted) {
      const residue = this.stateHash() !== before;
      if (snap) this.session.growth.restore(snap); else if (!hadSession) this.session = null;
      if (this.env !== env) { this.env = env; if (this.session) this.session.growth.ex.env = env; }
      this.candidateCache.clear(); if (this.session) { this.session.candidateIndex = null; this.session.contexts.clear(); }
      this.foundingFailures.push({ action: a, reason: r.reason, residueBeforeRestore: residue, restored: this.stateHash() === before, worldHash: before });
    }
    return r;
  }
  // ---------- read-only 3D export ----------
  city3d(chunkIds = null) {
    const before = this.stateHash(); if (!this.session) return { version: PACKET_VERSION, chunks: [], worldHash: before, unchanged: true };
    const g = this.session.growth; const ids = (chunkIds ?? this.committedCells().map(c => c.chunkId)).filter(id => g.layers.has(id));
    const chunks = this.run(() => ids.map(id => {
      const c = this.world.chunks.get(id); const L = g.layers.get(id); const f = (L.worldTerrain ?? L.terrain).fields; const G = f.grid;
      const n = Math.floor((G.columns - 1) / TERRAIN_STEP) + 1; const height = new Float32Array(n * n); const water = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * TERRAIN_STEP) * G.columns + i * TERRAIN_STEP; height[j * n + i] = f.height[k]; water[j * n + i] = Number.isFinite(f.waterSurface[k]) ? f.waterSurface[k] : NaN; }
      // some edges (Venice quays and lanes) carry no width: a per-class display width is used and counted, never invented silently
      const roads = L.city.network.edges.filter(e => e.kind !== 'canal' && e.kind !== 'tunnel' && e.kind !== 'bridgeCandidate').map(e => ({ w: Number.isFinite(e.width) ? e.width : DISPLAY_WIDTH[e.roadClass] ?? DISPLAY_WIDTH.default, widthDefaulted: !Number.isFinite(e.width), c: e.roadClass, p: Float32Array.from(e.points.flatMap(p => [p.x, p.y ?? NaN, p.z])) }));
      const blds = g.renderOf(id).buildings.map(b => ({ id: b.id, h: b.height, base: b.baseElevation, bottom: b.bottomElevation, court: Boolean(b.validationFlags?.courtyard), p: Float32Array.from(b.footprint.polygon.flatMap(q => [q.x, q.z])), holes: (b.footprint.holes ?? []).map(r => Float32Array.from(r.flatMap(q => [q.x, q.z]))) }));
      const [gx, gy] = id.slice(2).split('_').map(Number); // chunk ids are c_<gx>_<gy>
      return { id, gx, gy, cityId: c.cityId, signatures: c.outputs.signatures, key: fnv(JSON.stringify([id, c.outputs.signatures, blds.length, blds.reduce((s, b) => s + b.h, 0).toFixed(2)])), grid: { n, spacing: G.spacing * TERRAIN_STEP, originX: G.originX, originZ: G.originZ, size: G.size }, height, water, roads, buildings: blds };
    }));
    const after = this.stateHash();
    return { version: PACKET_VERSION, chunks, worldHash: before, unchanged: after === before };
  }
  export() { return { ...super.export(), version: FOUNDING_WORLD_VERSION }; }
  static replay(saved, { upTo = saved.history.length } = {}) {
    const w = new FoundingWorld({ worldSeed: saved.config.worldSeed }); if (w.config.configId !== saved.config.configId) throw new Error('World configuration differs.');
    for (const e of saved.history.slice(0, upTo)) { const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void detail; const r = w.apply(action); if (!r.accepted || r.event.parentHash !== parentHash || r.stateHash !== resultHash) throw new Error(`Replay mismatch at event ${e.index} (${e.kind}): ${r.reason ?? r.stateHash}`); }
    return w;
  }
  undo() { if (!this.history.length) return null; const t0 = performance.now(); const w = FoundingWorld.replay(this.export(), { upTo: this.history.length - 1 }); return { world: w, ms: Math.round(performance.now() - t0) }; }
  branch() { const plan = new FoundingWorld({ worldSeed: this.config.worldSeed }); for (const o of this.origins) plan.apply({ kind: 'plant', dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }); return plan; }
}

export const transfersOf = packet => packet.chunks.flatMap(c => [c.height.buffer, c.water.buffer, ...c.roads.map(r => r.p.buffer), ...c.buildings.flatMap(b => [b.p.buffer, ...b.holes.map(h => h.buffer)])]);
