// REBOOT-01-G2 behavior-first city agents (Class 08). Render-only: agents read the committed street / canal graph the
// worker sends (roadLines = built edges) and the committed blocks' zones; nothing here feeds the World or its hashes.
//
// Graph:      nodes = frozen lattice nodes of built edges; edges keep their class (avenue, street, collector, calle,
//             canal, edge quay, bridge) and carriageway width. Grows append-only as roads / canals are committed.
// Modes:      pedestrian (every street class and canal quays), vehicle (streets >= 6 m wide, no calli or footbridges),
//             boat (canal channels only).
// FSM:        COMMUTE      travel to a commercial / civic hub along a per-hub distance field (Dijkstra on the mode graph)
//             PLAZA_GATHER pause at a campo / park / civic hub, then leave
//             WANDER       a few edges on secondary lanes (streets, calli, quays), weighted away from busy lanes
//             CANAL_CRUISE boats roam the canal graph without U-turns unless the channel dead-ends
// Perception: each agent looks ahead along its lane (same edge, same direction, same mode) and into the next edge it has
//             already chosen; it slows behind a slower leader, stops at a minimum gap, waits at a busy junction and gives
//             way before a narrow bridge with oncoming traffic (deadlock breaker: never waits longer than 2.5 s).
import { C, walkOf } from './core/plan.js';
import { roadSurfaceY } from './core/mesh.js';
import { stream } from './core/rng.js';

export const STATE = Object.freeze({ COMMUTE: 0, GATHER: 1, WANDER: 2, CANAL: 3 });
export const STATE_NAME = ['commute', 'gather', 'wander', 'canal'];
export const MODE = Object.freeze({ PED: 0, VEH: 1, BOAT: 2 });
export const MODE_NAME = ['pedestrian', 'vehicle', 'boat'];
// Spatial / behavioural parameters (each one has a physical meaning)
export const AGENTS = Object.freeze({
  max: 300,            // hard cap on live agents (frame budget)
  perEdge: 0.45,       // agents per built edge (population scales with the network)
  speed: [1.4, 9, 3.2],          // cruise speed m/s per mode (walk, streetcar / car, boat)
  lookahead: [4, 16, 14],        // perception distance along the lane (m)
  minGap: [1.1, 6.5, 8],         // stop distance to the leader (m)
  junctionR: 7,        // a vehicle within this many metres of a node counts as occupying the junction
  bridgeNarrowM: 10,   // a bridge narrower than this is a one-lane bottleneck for vehicles and boats
  maxWait: 2.5,        // longest yield before an agent proceeds anyway (s)
  hubs: 16,            // commute destinations sampled from committed commercial / civic / plaza blocks
  hubPick: 3,          // a commuter heads for one of its this-many nearest hubs (trips stay neighbourhood-scale)
  stopLineM: 4.8,      // L1: on an avenue, a vehicle that must give way stops this far beyond the half-width (behind the crosswalk)
});
const PED_W = { 1: 0.8, 2: 2.5, 3: 1.5, 4: 3, 5: 2.5, 6: 1.5, 7: 1.2 }; // wander preference by class: secondary lanes first
const VEH_W = { 1: 1.5, 2: 2, 3: 2.5, 6: 1.2, 7: 1 };
const allowed = (mode, k, w) => (mode === MODE.BOAT ? k === C.CANAL : mode === MODE.PED ? k >= 1 && k <= 7 : (k === 1 || k === 2 || k === 3 || k === 6 || k === 7) && w >= 6);
// Desired cruise speed multiplier and relative population per usable metre.
const STREET_ACTIVITY = {
  [C.AVENUE]: [[0.94, 1.35], [1.18, 1.4]],
  [C.STREET]: [[1.00, 1.0], [0.88, 0.9]],
  [C.COLLECTOR]: [[0.96, 1.15], [0.78, 1.05]],
  [C.CALLE]: [[0.80, 0.78]],
  [C.CANAL]: [[0.83, 0.90], null, [0.78, 1]],
  [C.EDGE]: [[0.91, 1.0], [0.82, 0.6]],
  [C.BRIDGE]: [[0.85, 0.85], [0.70, 0.7]],
};
const LOCAL_ACTIVITY = {
  amsterdam: { [C.CANAL]: [[0.91, 1.25], null, [0.90, 1.30]] },
  paris: { [C.AVENUE]: [[0.95, 1.65], [1.06, 1.55]] },
  tokyo: { [C.STREET]: [[1.04, 1.28], [0.73, 0.75]], [C.CALLE]: [[0.76, 1.13]], [C.AVENUE]: [[1.00, 1.45], [1.20, 1.60]] },
  venice: { [C.CANAL]: [[0.79, 1.10], null, [0.74, 1.18]], [C.CALLE]: [[0.74, 0.95]] },
  chicago: { [C.AVENUE]: [[1.02, 1.35], [1.24, 1.65]] },
  // H1: walkable organic cores draw more pedestrians and fewer, slower vehicles; tower cities push avenue flow.
  kyoto: { [C.STREET]: [[0.88, 1.30], [0.66, 0.50]], [C.CALLE]: [[0.74, 1.35]] },
  fez: { [C.STREET]: [[0.82, 1.40], [0.55, 0.30]], [C.CALLE]: [[0.70, 1.50]] },
  barcelona: { [C.STREET]: [[0.96, 1.30], [0.86, 0.95]], [C.AVENUE]: [[0.95, 1.40], [1.10, 1.35]] },
  singapore: { [C.AVENUE]: [[1.00, 1.15], [1.22, 1.70]], [C.COLLECTOR]: [[0.96, 1.05], [1.08, 1.35]] },
  lisbon: { [C.STREET]: [[0.85, 1.15], [0.72, 0.70]], [C.CALLE]: [[0.76, 1.10]] },
};

class Heap { // binary min-heap of [cost, node]
  constructor() { this.a = []; }
  push(c, n) { const a = this.a; a.push([c, n]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}

export class AgentSystem {
  constructor(T, seed) {
    this.T = T; this.rng = stream((seed * 2654435761) >>> 0 ^ 0x5eed);
    this.nodes = []; this.nodeKey = new Map(); this.edges = []; this.agents = []; this.lanes = new Map(); this.fields = new Map(); this.hubs = []; this.blocks = [];
    this.yields = 0; this.yieldBy = { follow: 0, junction: 0, bridge: 0 }; this.avenueStops = 0; this.arrivals = 0; this.forced = 0; this.steps = []; this.fieldsBuilt = 0; this.fieldBudget = 3; this.hubsDirty = false;
    this.plazas = new Map(); this.gatherVisits = { campo: 0, park: 0, civic: 0 }; this.nextId = 0; this.plazaCursor = 0;
    this.populationClock = 0; this.population = null;
  }
  // ---------- graph (append-only) ----------
  node(x, z) { const k = `${Math.round(x * 100)},${Math.round(z * 100)}`; let n = this.nodeKey.get(k); if (n == null) { n = this.nodes.length; this.nodes.push({ x, z, e: [], occ: 0 }); this.nodeKey.set(k, n); } return n; }
  addRoads(lines) {
    let added = 0;
    for (const r of lines) {
      const [ax, az, bx, bz, k, w0, sM = 0.5, dna] = r; const w = w0 ?? 8; const a = this.node(ax, az), b = this.node(bx, bz); if (a === b) continue;
      if (this.nodes[a].e.some(i => { const E = this.edges[i]; return (E.a === b || E.b === b) && E.k === k; })) continue;
      const len = Math.hypot(bx - ax, bz - az); const tx = (bx - ax) / len, tz = (bz - az) / len; const id = this.edges.length;
      const ya = roadSurfaceY(this.T, ax, az, k), yb = roadSurfaceY(this.T, bx, bz, k);
      const activity = LOCAL_ACTIVITY[dna]?.[k] ?? STREET_ACTIVITY[k];
      this.edges.push({ id, a, b, k, w, len, tx, tz, ya, yb, dna, activity, walk: walkOf(k, sM), m: [allowed(0, k, w), allowed(1, k, w), allowed(2, k, w)] });
      this.nodes[a].e.push(id); this.nodes[b].e.push(id); added++;
      if (k === C.AVENUE) for (const n of [a, b]) this.nodes[n].avW = Math.max(this.nodes[n].avW ?? 0, w); // widest avenue at the node
    }
    if (added) { this.fields.clear(); this.hubsDirty = true; this.planPopulation(); }
    return added;
  }
  // committed blocks (centre, zone, type) feed the hubs: commercial / civic zones are commute targets, campi / parks / civic are gathering places
  addBlocks(blocks) { for (const b of blocks) this.blocks.push({ x: b.cx, z: b.cz, zone: b.zone ?? 'residential', type: b.type }); this.hubsDirty = true; }
  nearestNode(x, z, mode, maxD = 90) { let best = -1, bd = maxD; for (let n = 0; n < this.nodes.length; n++) { const N = this.nodes[n]; if (!N.e.some(i => this.edges[i].m[mode])) continue; const d = Math.hypot(N.x - x, N.z - z); if (d < bd) { bd = d; best = n; } } return best; }
  rebuildHubs() {
    this.hubsDirty = false;
    // spread: greedy farthest-point sampling (deterministic: start from the first committed candidate), run separately for
    // work places (commercial) and gathering places (campi / parks / civic) so a commercial-heavy core cannot crowd out plazas
    const fps = (cand, k) => { const pick = []; if (cand.length) pick.push(cand[0]); while (pick.length < Math.min(k, cand.length)) { let best = null, bd = -1; for (const c of cand) { let d = Infinity; for (const p of pick) d = Math.min(d, Math.hypot(c.x - p.x, c.z - p.z)); if (d > bd) { bd = d; best = c; } } if (!best || bd < 20) break; pick.push(best); } return pick; };
    const gather = b => b.type !== 'urban' || b.zone === 'civic';
    const pick = [...fps(this.blocks.filter(b => b.zone === 'commercial' && !gather(b)), AGENTS.hubs / 2), ...fps(this.blocks.filter(gather), AGENTS.hubs / 2)];
    this.hubs = []; this.plazas.clear();
    for (const b of pick) for (const mode of [MODE.PED, MODE.VEH]) {
      const n = this.nearestNode(b.x, b.z, mode);
      if (n < 0) continue;
      this.hubs.push({ node: n, mode, kind: b.type !== 'urban' ? 'plaza' : b.zone, x: b.x, z: b.z });
      if (mode === MODE.PED && gather(b)) this.plazas.set(n, b.type === 'urban' ? 'civic' : b.type);
    }
  }
  // distance field to one hub on one mode graph (lazy, at most fieldBudget Dijkstra runs per frame)
  field(mode, target) {
    const key = mode * 1e6 + target; const f = this.fields.get(key); if (f) return f; if (this.fieldBudget <= 0) return null; this.fieldBudget--;
    const d = new Float64Array(this.nodes.length).fill(Infinity); d[target] = 0; const h = new Heap(); h.push(0, target);
    while (h.size) { const [c, n] = h.pop(); if (c > d[n]) continue; for (const i of this.nodes[n].e) { const E = this.edges[i]; if (!E.m[mode]) continue; const o = E.a === n ? E.b : E.a; const nc = c + E.len * (mode === MODE.VEH && E.k === C.AVENUE ? 0.8 : 1); if (nc < d[o]) { d[o] = nc; h.push(nc, o); } } }
    this.fields.set(key, d); this.fieldsBuilt++; return d;
  }
  // ---------- population ----------
  planPopulation() {
    const pools = [[], [], []], total = [0, 0, 0];
    for (const edge of this.edges) for (const mode of [MODE.PED, MODE.VEH, MODE.BOAT]) {
      if (!edge.m[mode]) continue;
      total[mode] += edge.len / 40 * edge.activity[mode][1];
      pools[mode].push({ edge, mass: total[mode] });
    }
    const target = Math.min(AGENTS.max, Math.round(total[MODE.PED] * AGENTS.perEdge));
    const vehicles = Math.min(Math.round(target * 0.25), Math.round(total[MODE.VEH] * 0.35));
    const boats = Math.min(Math.round(target * 0.15), Math.round(total[MODE.BOAT] * 0.60));
    this.population = { pools, total, want: [target - vehicles - boats, vehicles, boats] };
  }
  populate(dt) {
    if (!this.population) return;
    this.populationClock -= dt;
    if (this.populationClock > 0) return;
    this.populationClock = 0.2;
    const { pools, total, want } = this.population, by = [0, 0, 0];
    for (const a of this.agents) by[a.mode]++;
    for (const mode of [MODE.BOAT, MODE.VEH, MODE.PED]) {
      if (by[mode] > want[mode]) {
        const index = this.agents.findIndex(a => a.mode === mode && a.state === STATE.WANDER);
        if (index >= 0) { this.leaveLane(this.agents[index]); this.agents.splice(index, 1); }
      }
      if (by[mode] >= want[mode]) continue;
      for (let count = 0; count < 2 && by[mode] < want[mode] && this.agents.length < AGENTS.max; count++, by[mode]++) {
        const pool = pools[mode], pick = this.rng() * total[mode];
        const E = pool.find(p => p.mass > pick).edge;
        let plaza = -1, approach = E;
        if (mode === MODE.PED && this.plazas.size && this.nextId % 4 === 0) {
          const nodes = [...this.plazas.keys()];
          plaza = nodes[this.plazaCursor++ % nodes.length];
          const lanes = this.nodes[plaza].e.filter(i => this.edges[i].m[mode]);
          approach = this.edges[lanes[Math.floor(this.rng() * lanes.length)]];
        }
        this.spawn(mode, approach, plaza);
      }
    }
  }
  spawn(mode, E, plaza) {
    const r = this.rng; const dir = plaza >= 0 ? Number(E.a === plaza) : r() < 0.5 ? 0 : 1;
    const a = { id: this.nextId++, mode, e: E.id, dir, s: plaza >= 0 ? Math.max(0, E.len - 3 - r() * 7) : r() * E.len, v: 0, vMax: AGENTS.speed[mode] * (0.85 + 0.3 * r()), side: r() < 0.5 ? 1 : -1,
      state: mode === MODE.BOAT ? STATE.CANAL : plaza >= 0 || r() < 0.6 ? STATE.COMMUTE : STATE.WANDER, target: plaza, dwell: 0, wanderLeft: 2 + Math.floor(r() * 5), next: -1, yielding: null, wait: 0, pass: false, x: 0, y: 0, z: 0, yaw: 0, init: false, lane: null };
    this.agents.push(a); this.enterLane(a); a.next = this.chooseNext(a, this.headNode(a), E.id);
  }
  // ---------- lanes and perception ----------
  laneKey(e, mode, dir, side) { return ((e * 3 + mode) * 2 + dir) * 2 + (mode === MODE.PED ? (side > 0 ? 1 : 0) : 0); }
  enterLane(a) { const k = this.laneKey(a.e, a.mode, a.dir, a.side); let l = this.lanes.get(k); if (!l) this.lanes.set(k, (l = [])); l.push(a); a.lane = k; }
  leaveLane(a) { const l = this.lanes.get(a.lane); if (l) { const i = l.indexOf(a); if (i >= 0) l.splice(i, 1); } }
  laneCount(e, mode, dir) { let n = 0; for (const side of mode === MODE.PED ? [1, -1] : [1]) n += this.lanes.get(this.laneKey(e, mode, dir, side))?.length ?? 0; return n; }
  headNode(a) { const E = this.edges[a.e]; return a.dir === 0 ? E.b : E.a; }
  // ---------- decisions at a junction ----------
  chooseNext(a, n, from) {
    const N = this.nodes[n]; const opts = N.e.filter(i => this.edges[i].m[a.mode]); if (!opts.length) return -1;
    const fwd = opts.filter(i => i !== from); const list = fwd.length ? fwd : opts; // U-turn only at a dead end
    const r = this.rng; const occ = i => { const E = this.edges[i]; return this.laneCount(i, a.mode, E.a === n ? 0 : 1); };
    if (a.state === STATE.COMMUTE && a.target >= 0) {
      const f = this.field(a.mode, a.target);
      if (f && Number.isFinite(f[n])) {
        let best = -1, bs = Infinity;
        for (const i of opts) {
          const E = this.edges[i], o = E.a === n ? E.b : E.a;
          if (f[o] >= f[n]) continue;
          const sc = f[o] + E.len + occ(i) * (a.mode === MODE.VEH ? 25 : 6) + r() * 6;
          if (sc < bs) { bs = sc; best = i; }
        }
        if (best >= 0) return best;
      }
      if (f && !Number.isFinite(f[n])) { a.target = -1; a.state = STATE.WANDER; a.wanderLeft = 3; } // hub unreachable from this component
    }
    const W = a.mode === MODE.VEH ? VEH_W : PED_W; let sum = 0; const w = list.map(i => { const v = (a.mode === MODE.BOAT ? 1 : W[this.edges[i].k] ?? 1) / (1 + occ(i)); sum += v; return v; });
    let x = r() * sum; for (let j = 0; j < list.length; j++) { x -= w[j]; if (x <= 0) return list[j]; } return list[list.length - 1];
  }
  pickHub(a, kinds) { const N = this.nodes[this.headNode(a)]; const hs = this.hubs.filter(h => h.mode === a.mode && kinds.includes(h.kind) && h.node !== this.headNode(a)).sort((p, q) => Math.hypot(p.x - N.x, p.z - N.z) - Math.hypot(q.x - N.x, q.z - N.z)).slice(0, AGENTS.hubPick); if (!hs.length) return -1; return hs[Math.floor(this.rng() * hs.length)].node; }
  // trip purpose: vehicles serve commercial / civic hubs; pedestrians split between work (commercial) and gathering places
  tripKinds(a) { return a.mode === MODE.VEH ? ['commercial', 'civic'] : this.rng() < 0.5 ? ['plaza', 'civic'] : ['commercial']; }
  arrive(a, n) { // FSM transitions at a node
    if (a.mode === MODE.BOAT) return;
    const arrived = a.state === STATE.COMMUTE && n === a.target;
    const plaza = this.plazas.get(n);
    if (arrived) this.arrivals++;
    if (a.mode === MODE.PED && plaza && (arrived || (a.state === STATE.WANDER && this.rng() < 0.25))) {
      const gathering = this.agents.filter(p => p.gatherNode === n);
      if (gathering.length < 4) {
        this.gatherVisits[plaza]++;
        this.leaveLane(a);
        a.state = STATE.GATHER; a.gatherNode = n; a.dwell = 6 + 5 * this.rng();
        a.target = -1; a.yielding = null; a.v = 0;
        a.s = this.edges[a.e].len - Math.min(this.edges[a.e].len, 1.5 + gathering.length * 1.5);
        return;
      }
    }
    if (arrived) {
      a.state = STATE.WANDER; a.wanderLeft = 3 + Math.floor(this.rng() * 6); a.target = -1; return; }
    if (a.state === STATE.WANDER && --a.wanderLeft <= 0) { a.state = STATE.COMMUTE; a.target = this.pickHub(a, this.tripKinds(a)); if (a.target < 0) { a.state = STATE.WANDER; a.wanderLeft = 4; } }
  }
  // ---------- per-frame update ----------
  step(dt) {
    const t0 = performance.now(); if (this.hubsDirty) this.rebuildHubs(); this.fieldBudget = 3; dt = Math.min(dt, 0.1); const L = AGENTS;
    this.populate(dt);
    // junction occupancy: per node the vehicle closest to (or already inside) it holds the right of way, first come first served
    for (const N of this.nodes) { N.occ = null; N.occD = Infinity; }
    const claim = (n, a, d) => { const N = this.nodes[n]; if (d < N.occD || (d === N.occD && a.id < N.occ.id)) { N.occD = d; N.occ = a; } };
    for (const a of this.agents) if (a.mode === MODE.VEH) { const E = this.edges[a.e]; if (E.len - a.s < L.junctionR) claim(this.headNode(a), a, E.len - a.s); if (a.s < L.junctionR) claim(a.dir === 0 ? E.a : E.b, a, 0); }
    for (const a of this.agents) {
      if (a.state === STATE.COMMUTE && a.target < 0) { a.target = this.pickHub(a, this.tripKinds(a)); if (a.target < 0) { a.state = STATE.WANDER; a.wanderLeft = 4; } else a.next = this.chooseNext(a, this.headNode(a), a.e); }
      if (a.state === STATE.GATHER) {
        a.dwell -= dt;
        if (a.dwell <= 0) {
          a.state = STATE.WANDER; a.gatherNode = null; a.wanderLeft = 3 + Math.floor(this.rng() * 5);
          this.enterLane(a); a.next = this.chooseNext(a, this.headNode(a), a.e);
        }
        this.place(a, dt); continue;
      }
      const E = this.edges[a.e]; const m = a.mode; const look = L.lookahead[m], gap0 = L.minGap[m];
      let vT = a.vMax * E.activity[m][0] * (a.state === STATE.WANDER && m === MODE.PED ? 0.8 : 1); let cause = null;
      // 1. leader in my lane
      let lead = null, lg = Infinity; for (const o of this.lanes.get(a.lane) ?? []) { if (o === a) continue; const g = o.s - a.s; if (g > 0 && g < lg) { lg = g; lead = o; } }
      // 2. the last agent in the next lane, seen across the node
      const rem = E.len - a.s; if (!lead && rem < look && a.next >= 0) { const NE = this.edges[a.next]; const h = this.headNode(a); const nd = NE.a === h ? 0 : 1; for (const o of this.lanes.get(this.laneKey(a.next, m, nd, a.side)) ?? []) { const g = rem + o.s; if (g < lg) { lg = g; lead = o; } } }
      if (lead && lg < look) { const v = lg <= gap0 ? 0 : Math.min(vT, lead.v + (lg - gap0) * 1.2); if (v < vT * 0.6) cause = 'follow'; vT = Math.min(vT, v); }
      // 3. junction / bridge bottlenecks ahead (vehicles and boats; pedestrians share sidewalks freely)
      // L1: at a busy avenue junction (>= 3 spokes, one an avenue) a vehicle that must give way brakes smoothly to a stop
      // line behind the avenue crosswalk (or behind the avenue's kerb on a side street) instead of stopping at the node
      const H = m === MODE.VEH && a.next >= 0 ? this.nodes[this.headNode(a)] : null; const busyAv = !!H && H.avW > 0 && H.e.length >= 3;
      const stop = busyAv ? (E.k === C.AVENUE ? E.w / 2 + L.stopLineM : H.avW / 2 + 1.5) : 1.5; let approach = false;
      if (m !== MODE.PED && rem < (busyAv ? Math.max(look, stop + (a.v * a.v) / 11.2 + 2) : look) && a.next >= 0 && !a.pass) {
        const h = this.headNode(a); const NE = this.edges[a.next];
        const nd = NE.a === h ? 0 : 1; const o = this.nodes[h].occ;
        if (m === MODE.VEH && o && o !== a && o.lane !== a.lane && o.lane !== this.laneKey(a.next, m, nd, a.side) && this.nodes[h].occD < rem - 0.5 && rem > (busyAv ? stop - 0.5 : 1.5)) {
          approach = busyAv && rem - stop > 0.3; vT = approach ? Math.min(vT, Math.sqrt(11.2 * (rem - stop))) : 0;
          if (!cause && busyAv && !a.yielding) this.avenueStops++; cause = cause ?? 'junction'; }
        // one-lane bottleneck (narrow bridge for vehicles, any rio for boats): give way to oncoming traffic already on it, unless it is itself waiting for a lower-id agent
        if ((NE.k === C.BRIDGE || m === MODE.BOAT) && NE.w < L.bridgeNarrowM && rem > 1.5) { const on = this.lanes.get(this.laneKey(a.next, m, 1 - nd, a.side)) ?? []; if (on.some(b => !(b.yielding === 'bridge' && b.id > a.id))) { vT = 0; cause = cause ?? 'bridge'; } }
      }
      if (cause) { if (!approach) a.wait += dt; if (!a.yielding) { this.yields++; this.yieldBy[cause]++; } if (a.wait >= L.maxWait && cause !== 'follow') { a.pass = true; this.forced++; } } else a.wait = Math.max(0, a.wait - dt * 2);
      a.yielding = cause;
      // 4. steering: bounded acceleration / braking toward the perceived target speed
      const acc = [1.2, 3, 1][m], brk = [3, 7, 2.5][m]; a.v += Math.max(-brk * dt, Math.min(acc * dt, vT - a.v)); if (a.v < 0) a.v = 0;
      a.s += a.v * dt;
      // 5. traverse the node: FSM transition, then the edge chosen on entry
      if (a.s >= E.len) {
        const h = this.headNode(a), state = a.state; this.arrive(a, h);
        if (a.state === STATE.GATHER) { this.place(a, dt); continue; }
        let nx = a.next; if (state !== a.state || nx < 0 || !this.edges[nx].m[m]) nx = this.chooseNext(a, h, a.e);
        if (nx < 0) { a.s = E.len; a.v = 0; } else { const over = a.s - E.len; this.leaveLane(a); const NE = this.edges[nx]; a.e = nx; a.dir = NE.a === h ? 0 : 1; a.s = Math.min(over, NE.len * 0.5); a.wait = 0; a.pass = false; this.enterLane(a); a.next = this.chooseNext(a, this.headNode(a), nx); }
      }
      this.place(a, dt);
    }
    const ms = performance.now() - t0; this.steps.push(ms); if (this.steps.length > 600) this.steps.splice(0, 300); return ms;
  }
  // world position: lane offset to the right of travel (vehicles, boats) or on a sidewalk / quay (pedestrians), smoothed
  // so a turn at a junction is a short steering arc rather than a jump
  place(a, dt) {
    const E = this.edges[a.e]; const f = Math.min(1, Math.max(0, a.s / E.len)); const t = a.dir === 0 ? f : 1 - f; const sx = a.dir === 0 ? E.tx : -E.tx, sz = a.dir === 0 ? E.tz : -E.tz;
    const N0 = this.nodes[E.a], N1 = this.nodes[E.b]; const hw = E.w / 2;
    const off = a.mode === MODE.PED ? (hw + Math.max(0.5, E.walk * 0.5)) * a.side : a.mode === MODE.VEH ? Math.max(1.6, hw * 0.5) : Math.min(2, hw * 0.4);
    const x = N0.x + (N1.x - N0.x) * t + -sz * off, z = N0.z + (N1.z - N0.z) * t + sx * off; const y = E.ya + (E.yb - E.ya) * t + (a.mode === MODE.BOAT ? 0.05 : 0.08);
    if (!a.init) { a.x = x; a.y = y; a.z = z; a.yaw = Math.atan2(sx, -sz); a.init = true; return; }
    const k = 1 - Math.exp(-dt * (a.mode === MODE.PED ? 8 : 6)); const px = a.x, pz = a.z; a.x += (x - a.x) * k; a.y += (y - a.y) * k; a.z += (z - a.z) * k;
    const mx = a.x - px, mz = a.z - pz; if (mx * mx + mz * mz > 1e-6) { let d = Math.atan2(mx, -mz) - a.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); a.yaw += d * Math.min(1, dt * 8); }
  }
  // ---------- telemetry ----------
  stats() {
    const st = { commute: 0, gather: 0, wander: 0, canal: 0 }; const by = { pedestrian: 0, vehicle: 0, boat: 0 }; let yieldingNow = 0, moving = 0;
    for (const a of this.agents) { st[STATE_NAME[a.state]]++; by[MODE_NAME[a.mode]]++; if (a.yielding) yieldingNow++; if (a.v > 0.2) moving++; }
    const s = [...this.steps].sort((x, y) => x - y); const q = p => (s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3) : null);
    return { total: this.agents.length, ...by, states: st, moving, yieldingNow, yields: this.yields, yieldBy: { ...this.yieldBy }, avenueStops: this.avenueStops, forcedPass: this.forced, arrivals: this.arrivals, nodes: this.nodes.length, edges: this.edges.length,
      hubs: this.hubs.length, gatherVisits: { ...this.gatherVisits }, fieldsBuilt: this.fieldsBuilt, stepMs: { p50: q(0.5), p95: q(0.95), n: s.length } };
  }
}
