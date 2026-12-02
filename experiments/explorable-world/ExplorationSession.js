// A City of Cities — EXPLORE-01 exploration session (pure; Node and the page's worker).
//
// One origin city grows region by region where the player chooses. The world, the growth controller, the scheduler's
// candidate evaluation, the integrity gate and every generator are the existing ones; the player's choice is passed as the
// controller's planned event for the step (the mechanism replays already use), and a bridge as ExplorableWorld.pendingBridge.
// Every decision (also a failed attempt) is recorded; seed + decisions rebuild the same world.
import { WorldGrowthController } from '../city-of-cities/WorldGrowthController.js';
import { createEnvironment } from '../p00b-road-front/environment.js';
import { cityRoot } from '../city-of-cities/NetworkIntegrity.js';
import { ExplorableWorld } from './ExplorableWorld.js';

export const EXPLORE = Object.freeze({
  worldSeed: 6202, origin: 'manhattanGrid', collection: ['manhattan', 'venice'], maxRegions: 15,
  // The ORIGIN-04 world (?world=origin): road fronts, 6 % ramps, junction ramps, continuous terrain, network integrity gate.
  options: { growthMode: 'road', gradeProfile: 'baseline', junctionRamps: true, networkIntegrity: true },
});
const DIR = { '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' };

export class ExplorationSession {
  constructor({ worldSeed = EXPLORE.worldSeed, originDNA = EXPLORE.origin } = {}) {
    // PLAY-01A optional origin selection. Legacy callers retain the same origin and collection.
    if (![EXPLORE.origin, 'veniceWaterNetwork'].includes(originDNA)) throw new Error(`unsupported exploration origin DNA: ${originDNA}`);
    this.originDNA = originDNA;
    this.worldSeed = worldSeed;
    this.world = new ExplorableWorld({ worldSeed, terrainSource: 'continuous', originGrowth: true, urbanDNA: [...EXPLORE.collection] });
    this.world.initialise([this.originDNA]);
    this.initial = [];
    for (const id of [...this.world.chunks.keys()].sort()) this.initial.push(this.world.generateChunk(id));
    this.plan = [];
    this.growth = new WorldGrowthController(this.world, { ...EXPLORE.options, cities: [this.originDNA], candidateCache: false, replay: this.plan });
    this.growth.adapter.replayKeepsUnconnected = false; // a player's pick is not an old run: a region with no join is not kept
    this.decisions = [];
    this.env = createEnvironment(worldSeed);
  }

  get regionCount() { return this.world.chunks.size; }

  // The frontier the player can choose from: every free neighbour cell of the city, with what can be seen from the edge.
  options() {
    if (this.regionCount >= EXPLORE.maxRegions) return [];
    const step = this.world.growth.step + 1;
    const list = this.growth.evaluate(step)[this.originDNA] ?? [];
    return list.map(c => {
      const parent = this.world.chunks.get(c.parentChunkId);
      const d = parent ? DIR[`${c.gx - parent.worldCoordinate.gx},${c.gy - parent.worldCoordinate.gy}`] ?? null : null;
      const t = c.terms ?? {};
      return { gx: c.gx, gy: c.gy, parentChunkId: c.parentChunkId, direction: d, status: c.status, reason: c.rejectionReason ?? null,
        seen: { landform: t.landform ?? null, waterShare: t.waterCoverage ?? null, meanSlopeDeg: t.meanLandSlope ?? null, steepestDeg: t.maxLandSlope ?? null, distanceToWaterM: t.distanceToWater ?? null } };
    });
  }

  // One player decision: grow { gx, gy, parentChunkId } (optionally with bridge: { x, z }). The world changes only on success.
  grow({ gx, gy, parentChunkId, bridge = null }) {
    const step = this.world.growth.step + 1;
    const decision = { step, gx, gy, parentChunkId, ...(bridge ? { bridge: { x: bridge.x, z: bridge.z } } : {}) };
    this.decisions.push(decision);
    this.plan[step - 1] = { cityId: this.originDNA, gx, gy, parentChunkId };
    // A bridge starts only from a parent road that reaches the city root (the integrity gate's own root analysis).
    const reach = bridge ? cityRoot(this.world, this.originDNA).reach : null;
    const rootPorts = bridge ? (this.world.chunks.get(parentChunkId)?.outputs.ports ? Object.values(this.world.chunks.get(parentChunkId).outputs.ports).flat().filter(p => reach.has(`${parentChunkId}:${p.nodeId}`)).map(p => `${parentChunkId}:${p.nodeId}`).sort() : []) : [];
    // Points on this region's edges where a root-connected road of any committed neighbour ends: a street piece of the new
    // region that starts there is already connected, so a bridge to it would join nothing new.
    const connected = [];
    if (bridge) for (const [dx, dz, side] of [[1, 0, 'minX'], [-1, 0, 'maxX'], [0, 1, 'minZ'], [0, -1, 'maxZ']]) {
      const n = this.world.chunkAt(gx + dx, gy + dz); if (!n?.outputs) continue; const size = this.world.chunkSize;
      for (const p of n.outputs.ports[side] ?? []) if (p.type === 'road' && reach.has(`${n.chunkId}:${p.nodeId}`)) connected.push(side.endsWith('X') ? { x: (gx + dx) * size + (side === 'minX' ? -size / 2 : size / 2), z: p.position } : { x: p.position, z: (gy + dz) * size + (side === 'minZ' ? -size / 2 : size / 2) });
    }
    this.world.pendingBridge = bridge ? { gx, gy, anchor: bridge, rootPorts, connected } : null;
    const g0 = { step: this.world.growth.step, generation: this.world.growth.generation, history: this.world.growth.history.length };
    const t0 = Date.now();
    let r;
    try { r = this.growth.step(); } finally { this.world.pendingBridge = null; }
    const ms = Date.now() - t0;
    const bridgeRecord = bridge ? this.world.lastBridge : null;
    // A requested bridge that the rules refuse changes nothing, even when the region would be valid without it.
    if (bridge && !r.stalled && bridgeRecord?.status !== 'built') {
      this.world.growth.history.length = g0.history; Object.assign(this.world.growth, { step: g0.step, generation: g0.generation, stalled: null });
      this.world.removeGrowthChunk(r.event.newChunkId);
      r = { stalled: { step, reason: `player bridge refused: ${bridgeRecord?.reason ?? 'not built'}`, attempts: [] } };
    }
    if (r.stalled) {
      this.plan.length = step - 1;
      const obstacle = this.describeObstacle(decision, r.stalled, bridgeRecord);
      decision.result = { grown: false, obstacle: obstacle.kind };
      return { grown: false, ms, decision, stalled: r.stalled, obstacle, bridge: bridgeRecord };
    }
    decision.result = { grown: true, chunkId: r.event.newChunkId };
    return { grown: true, ms, decision, event: r.event, chunk: r.chunk, layers: r.layers, revised: r.revised ?? [], bridge: bridgeRecord };
  }

  // Why a region could not grow, from the recorded failure and the continuous terrain (never scripted).
  describeObstacle(decision, stalled, bridgeRecord) {
    const attempt = (stalled.attempts ?? [])[0] ?? null;
    const reason = attempt?.reason ?? stalled.reason;
    const parent = this.world.chunks.get(decision.parentChunkId);
    const dx = decision.gx - parent.worldCoordinate.gx; const dz = decision.gy - parent.worldCoordinate.gy;
    const side = dx === 1 ? 'maxX' : dx === -1 ? 'minX' : dz === 1 ? 'maxZ' : 'minZ';
    const size = this.world.chunkSize; const ox = parent.worldCoordinate.gx * size; const oz = parent.worldCoordinate.gy * size;
    // Walk inward from each road port of the parent on this side: the first water run and its width.
    const crossings = [];
    for (const port of parent.outputs.ports[side] ?? []) {
      if (port.type !== 'road') continue;
      const edge = side === 'maxX' ? { x: ox + size / 2, z: port.position } : side === 'minX' ? { x: ox - size / 2, z: port.position } : side === 'maxZ' ? { x: port.position, z: oz + size / 2 } : { x: port.position, z: oz - size / 2 }; // port position = world coordinate along the side
      let wetFrom = null; let wetTo = null;
      for (let s = 0; s <= 500; s += 4) { const x = edge.x + dx * s; const z = edge.z + dz * s; const w = this.env.waterField(x, z).phi < 0; if (w && wetFrom === null) wetFrom = s; if (!w && wetFrom !== null) { wetTo = s; break; } }
      crossings.push({ port: { x: +edge.x.toFixed(1), z: +edge.z.toFixed(1) }, waterFromM: wetFrom, waterWidthM: wetFrom !== null && wetTo !== null ? wetTo - wetFrom : null });
    }
    const wet = crossings.filter(c => c.waterFromM !== null);
    const disconnected = /reaches the city root|no parent road joined|no road port/.test(reason ?? '');
    let kind = 'other'; let text = reason;
    const joinsOnCutOff = /\((\d+) parent join\(s\), 0 on a root-reached road\)/.exec(reason ?? '');
    if (bridgeRecord?.status === 'refused') { kind = 'bridge refused'; text = `The bridge cannot be built here: ${bridgeRecord.reason}.`; }
    else if (joinsOnCutOff && Number(joinsOnCutOff[1]) > 0) { kind = 'cut off behind'; text = `The ${joinsOnCutOff[1]} street(s) that lead here belong to land your city cannot reach: water already separates them from your city in ${decision.parentChunkId}.`; }
    else if (disconnected && wet.length) { kind = 'water barrier'; const n = Math.min(...wet.map(c => c.waterWidthM ?? Infinity)); text = `Water cuts this land off from your city: ${wet.length} of ${crossings.length} entering road(s) meet water ${Math.min(...wet.map(c => c.waterFromM))} m inside${Number.isFinite(n) ? ` (narrowest ${n} m)` : ''}.`; }
    else if (/slope|steep|grade|ramp/i.test(reason ?? '')) { kind = 'steep ground'; text = `The ground is too steep for the roads to continue: ${reason}.`; }
    else if (disconnected) { kind = 'no connection'; text = `No street of the new land joins your city: ${reason}.`; }
    return { kind, text, reason, crossings, failureClass: attempt?.failureClass ?? stalled.failureClass ?? null };
  }

  // Seed + decisions → the same world (failed attempts included, so the history is the same too).
  static replay(decisions, { worldSeed = EXPLORE.worldSeed } = {}) {
    const s = new ExplorationSession({ worldSeed });
    for (const d of decisions) s.grow({ gx: d.gx, gy: d.gy, parentChunkId: d.parentChunkId, bridge: d.bridge ?? null });
    return s;
  }
}
