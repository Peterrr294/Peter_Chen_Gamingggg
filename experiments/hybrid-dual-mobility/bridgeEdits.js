// HYBRID-02B editable bridges: a small edit / override layer around the generated network (pure; Node and the worker).
//
// Ownership (diagnosed in HYBRID-02B-EDITABLE-BRIDGE-NETWORK.md):
//   V…  Venice bridges   canal-street strategy (shared, unchanged): every 260 m along a canal, perpendicular; the two
//                        shore cells become forced road nodes with a 'secondary' approach path to the quay network.
//   M…  main-road bridge HYBRID route planner (designer control points), inserted with the main road.
//   C1  designer crossing HYBRID-02 crossing anchor.
// The finalized network keeps only `source` per edge (edge ids are array indices, transient), so the stable identity is
// carried in `source` as tags: '#B=<id>' on a deck, '#A=<id>' on its approach edges. Splits copy the tag.
// Stable ids: Venice V<x>_<z> = rounded midpoint of the DEFAULT deck (the Venice base network does not depend on any edit,
// so the same id names the same bridge after every Apply, Undo, Reset and regeneration); main M<k> = k-th bridge along the
// main route; designer crossing C1.
// Edits (draft.bridgeEdits[id]): { disabled } | { anchor, angleDeg?, vias? } (move / align / approach) | { vias } (approach
// only). The default geometry is the generator's; an edit replaces the bridge (old deck and its own approach chain are
// removed first, so nothing is left behind as a duplicate) and the solver builds the new one, or the whole request fails.
import { GraphBuilder } from '../seed-terrain/NetworkGraph.js';
import { CROSSING_RULES, solveConnector, solveCrossing, solveDecks } from './crossingSolver.js';

export const BRIDGE_RULES = Object.freeze({
  venice: { maxSpanM: 70, deckWidthM: 6, roadWidthM: 6 }, // canal-street bridge rule (maxBridgeSpan 70 m, width 6 m)
  crossing: { maxSpanM: 80, deckWidthM: CROSSING_RULES.deckWidthM, roadWidthM: CROSSING_RULES.roadWidthM },
  main: { maxSpanM: 80, deckWidthM: 20 }, // main-road rule (route planner)
});
export const tagOf = source => ({ bridge: /#B=([\w-]+)/.exec(source ?? '')?.[1] ?? null, approach: /#A=([\w-]+)/.exec(source ?? '')?.[1] ?? null });
const key = p => `${Math.round(p.x * 100)}:${Math.round(p.z * 100)}`;
const mid = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });

// 1. Register the Venice bridges of the base network (inside the transition hook, before any HYBRID change).
export function registerVeniceBridges(builder) {
  const out = []; const used = new Set();
  const decks = [...builder.edges.values()].filter(e => e.kind === 'bridgeCandidate' && !tagOf(e.source).bridge).sort((p, q) => mid(p.points[0], p.points.at(-1)).x - mid(q.points[0], q.points.at(-1)).x || mid(p.points[0], p.points.at(-1)).z - mid(q.points[0], q.points.at(-1)).z);
  for (const e of decks) {
    const m = mid(e.points[0], e.points.at(-1)); let id = `V${Math.round(m.x)}_${Math.round(m.z)}`; let k = 2; while (used.has(id)) id = `V${Math.round(m.x)}_${Math.round(m.z)}_${k++}`; used.add(id);
    e.source = `${e.source} #B=${id}`;
    // its own approach: secondary road edges reachable from each landing through nodes of degree 2
    for (const end of [e.from, e.to]) {
      let node = end; let prev = e.id;
      for (let guard = 0; guard < 64; guard += 1) {
        const next = [...builder.nodes.get(node).edges].map(x => builder.edges.get(x)).filter(x => x.id !== prev && x.kind === 'road' && x.roadClass === 'secondary' && !tagOf(x.source).approach);
        if (next.length !== 1) break; const x = next[0]; x.source = `${x.source} #A=${id}`;
        const other = x.from === node ? x.to : x.from; prev = x.id; node = other; if (builder.nodes.get(node).edges.size !== 2) break;
      }
    }
    out.push({ id, source: 'venice', defaultDeck: { a: { ...e.points[0] }, b: { ...e.points.at(-1) } } });
  }
  return out;
}

// Removes a bridge deck and its own approach chain (tagged edges reachable from the landings). Returns the old deck.
function removeBridge(builder, id) {
  const deck = [...builder.edges.values()].find(e => e.kind === 'bridgeCandidate' && tagOf(e.source).bridge === id); if (!deck) return null;
  const old = { a: { ...deck.points[0] }, b: { ...deck.points.at(-1) } }; const ends = [deck.from, deck.to]; builder.removeEdge(deck.id);
  for (const end of ends) removeApproach(builder, id, end);
  return old;
}
function removeApproach(builder, id, landingNode) {
  const stack = [landingNode]; const seen = new Set();
  while (stack.length) { const n = stack.pop(); if (seen.has(n)) continue; seen.add(n); const node = builder.nodes.get(n); if (!node) continue; for (const eid of [...node.edges]) { const e = builder.edges.get(eid); if (!e || tagOf(e.source).approach !== id) continue; const other = e.from === n ? e.to : e.from; builder.removeEdge(eid); stack.push(other); } }
}

// Splits the road edge passing within 2 cm of t (connector targets are rounded to 1 cm).
function splitAt(builder, t) {
  let best = null;
  for (const e of builder.edges.values()) { if (e.kind !== 'road') continue; for (let k = 1; k < e.points.length; k += 1) { const a = e.points[k - 1]; const b = e.points[k]; const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz || 1e-12; const u = Math.max(0, Math.min(1, ((t.x - a.x) * dx + (t.z - a.z) * dz) / L2)); const d = Math.hypot(t.x - (a.x + dx * u), t.z - (a.z + dz * u)); if (d < 0.02 && (!best || d < best.d)) best = { d, id: e.id, seg: k - 1 }; } }
  if (!best) return false; builder.splitEdgeAt(best.id, best.seg, t); return true;
}

// Inserts a solved deck and / or connectors with tags, through the composer's crossing rules (env.insert).
function insertSolved(builder, env, id, { deck, connectors = [], targets = [] }, rules, log) {
  const before = log.invalid.length;
  for (const t of targets) if (t && !splitAt(builder, t.point)) return 'an approach target is no longer on a road';
  for (const c of connectors) if (c && c.length > 1) env.insert(builder, c, { kind: 'road', roadClass: 'secondary', width: rules.roadWidthM, source: `HYBRID bridge approach #A=${id}` }, log);
  if (deck) env.insert(builder, [deck.a, deck.b], { kind: 'bridgeCandidate', roadClass: 'bridge', width: rules.deckWidthM, source: `${id.startsWith('C') ? 'HYBRID crossing bridge' : id.startsWith('V') ? 'perpendicular to canal (HYBRID edit)' : 'HYBRID main bridge'} #B=${id}` }, log);
  if (log.invalid.length > before) return `the composer refused a piece: ${log.invalid.slice(before).map(x => x.reason).join('; ')}`;
  return null;
}

const snapshot = builder => [...builder.edges.values()].map(({ id, from, to, points, ...props }) => ({ ...props, id, points: points.map(p => ({ x: p.x, z: p.z })) }));
const solverEdges = builder => [...builder.edges.values()].map(e => ({ id: e.id, kind: e.kind, source: e.source, points: e.points }));

// 2. Apply the Venice and designer-crossing edits (fixed order: Venice ids sorted, then C1). Returns per-bridge results.
// Each bridge is applied atomically: on any failure the request is invalid (Apply keeps the previous city).
export function applyBridgeEdits(builder, edits, registry, env, log) {
  const results = {}; const ids = Object.keys(edits ?? {}).filter(id => !id.startsWith('M')).sort((a, b) => (a.startsWith('C') - b.startsWith('C')) || (a < b ? -1 : a > b ? 1 : 0));
  for (const id of ids) {
    const edit = edits[id]; const reg = registry.find(r => r.id === id);
    const isCrossing = id.startsWith('C'); const rules = isCrossing ? BRIDGE_RULES.crossing : BRIDGE_RULES.venice;
    if (!isCrossing && !reg) { results[id] = { id, valid: false, reasons: [`unknown bridge ${id}`] }; continue; }
    if (edit.disabled) { if (isCrossing) { results[id] = { id, valid: true, disabled: true }; continue; } removeBridge(builder, id); results[id] = { id, valid: true, disabled: true }; continue; }
    const moved = edit.anchor || Number.isFinite(edit.angleDeg) || isCrossing;
    if (moved) {
      const old = isCrossing ? null : removeBridge(builder, id);
      const anchor = edit.anchor ?? (old ? mid(old.a, old.b) : null);
      const sol = solveCrossing(anchor, { ...env, edges: solverEdges(builder) }, { ...rules, angleDeg: edit.angleDeg, vias: edit.vias, ...(edit.target === 'K1' ? { canalFilter: e => /#K=K1/.test(e.source ?? '') } : {}) });
      if (!sol.valid) { results[id] = { id, valid: false, reasons: sol.reasons, anchor }; continue; }
      const err = insertSolved(builder, env, id, sol, rules, log);
      results[id] = err ? { id, valid: false, reasons: [err], anchor } : { id, valid: true, solution: sol };
      continue;
    }
    // approach only: keep the default deck, replace the approach on the side of each waypoint
    const deck = [...builder.edges.values()].find(e => e.kind === 'bridgeCandidate' && tagOf(e.source).bridge === id);
    if (!deck) { results[id] = { id, valid: false, reasons: ['bridge deck not found'] }; continue; }
    const d = { a: deck.points[0], b: deck.points.at(-1) }; const conns = []; const targets = []; let bad = null;
    for (const v of (edit.vias ?? []).filter(Boolean)) {
      const sideA = Math.hypot(v.x - d.a.x, v.z - d.a.z) <= Math.hypot(v.x - d.b.x, v.z - d.b.z); const L = sideA ? d.a : d.b;
      removeApproach(builder, id, key(L));
      const c = solveConnector(L, d, { ...env, edges: solverEdges(builder) }, v, rules);
      if (!c) { bad = 'approach through the waypoint is not legal'; break; }
      conns.push(c.points); targets.push(c.target);
    }
    if (bad) { results[id] = { id, valid: false, reasons: [bad] }; continue; }
    const err = insertSolved(builder, env, id, { connectors: conns, targets }, rules, log);
    results[id] = err ? { id, valid: false, reasons: [err] } : { id, valid: true, solution: { deck: { a: d.a, b: d.b }, connectors: conns, targets, vias: edit.vias } };
  }
  return results;
}

// 3. Main-road adapter. Precedence: the four control points define the main road; a main-bridge edit (M1) is an explicit
// crossing constraint for the leg it belongs to (edit.leg): that leg is planned to the constrained deck's landing, over the
// deck, and on from the other landing. Control-point edits re-plan around the constraint; if no legal route through a legal
// deck exists, the request is rejected (never two planners writing the same bridge).
export function forcedMainRoute(cps, weights, edit, env) {
  const { router } = env; const k = Math.max(0, Math.min(cps.length - 2, edit.leg ?? 0));
  const { decks, reject } = solveDecks(edit.anchor, { ...env, edges: env.edges ?? [] }, { ...BRIDGE_RULES.main, angleDeg: edit.angleDeg, minBridgeGapM: 0 });
  if (!decks.length) return { valid: false, reasons: [`main-road bridge: ${reject}`], pointErrors: cps.map(() => null), legs: [] };
  const fixEnd = (pieces, p, atStart) => { const pc = atStart ? pieces[0] : pieces.at(-1); if (!pc || pc.kind !== 'road') return false; const q = atStart ? pc.points[0] : pc.points.at(-1); if (Math.hypot(q.x - p.x, q.z - p.z) > 3.5) return false; if (atStart) pc.points[0] = { ...p }; else pc.points[pc.points.length - 1] = { ...p }; return true; };
  for (const dk of decks) {
    const near = Math.hypot(dk.a.x - cps[k].x, dk.a.z - cps[k].z) <= Math.hypot(dk.b.x - cps[k].x, dk.b.z - cps[k].z); const La = near ? dk.a : dk.b; const Lb = near ? dk.b : dk.a;
    const r1 = router.plan([...cps.slice(0, k + 1), La], weights, { refine: true }); if (!r1.valid) continue;
    const r2 = router.plan([Lb, ...cps.slice(k + 1)], weights, { refine: true }); if (!r2.valid) continue;
    const p1 = r1.pieces.map(p => ({ ...p, points: p.points.map(q => ({ ...q })) })); const p2 = r2.pieces.map(p => ({ ...p, points: p.points.map(q => ({ ...q })) }));
    if (!fixEnd(p1, La, false) || !fixEnd(p2, Lb, true)) continue;
    const bridge = { kind: 'bridge', points: [{ ...La }, { ...Lb }], spanM: +dk.span.toFixed(1), grade: +dk.grade.toFixed(4), constrained: true };
    const pieces = [...p1, bridge, ...p2]; const lengthM = Math.round(pieces.reduce((s, p) => s + p.points.reduce((t, q, i) => (i ? t + Math.hypot(q.x - p.points[i - 1].x, q.z - p.points[i - 1].z) : 0), 0), 0));
    return { valid: true, reasons: [], pointErrors: cps.map(() => null), pieces, bridges: pieces.filter(p => p.kind === 'bridge').map(p => ({ spanM: p.spanM, grade: p.grade })), lengthM, cost: r1.cost + r2.cost, constraint: { id: 'M1', leg: k, anchor: edit.anchor, angleDeg: edit.angleDeg ?? null, deck: { a: La, b: Lb, spanM: bridge.spanM, grade: bridge.grade } } };
  }
  return { valid: false, reasons: ['main-road bridge: no legal main route reaches a legal deck near the anchor from both control points'], pointErrors: cps.map(() => null), legs: [] };
}

// Rebuilds a GraphBuilder from a snapshot (preview of edits against the cached pre-edit network: same ids, same order).
export function builderFrom(snap, grid) { const b = new GraphBuilder(grid); for (const e of snap) { const { id, points, ...props } = e; b.edge(points.map(p => ({ ...p })), props); } return b; }
export { snapshot };

// 4. Registry of every bridge in a finalized network: identity, geometry, connections, state, validation.
export function bridgeRegistry(network, venice, defaults, edits, results, window) {
  const nodes = network.nodes; const deg = new Map(); for (const e of network.edges) if (e.kind !== 'canal') for (const n of [e.from, e.to]) deg.set(n, (deg.get(n) ?? 0) + 1);
  const L = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);
  const out = new Map();
  for (const e of network.edges) {
    const { bridge } = tagOf(e.source); if (!bridge || e.kind !== 'bridgeCandidate') continue;
    const a = e.points[0]; const b = e.points.at(-1); const approach = network.edges.filter(x => tagOf(x.source).approach === bridge);
    const m = mid(a, b); const inW = p => p.x >= window.minX && p.x <= window.maxX && p.z >= window.minZ && p.z <= window.maxZ;
    out.set(bridge, { id: bridge, source: bridge[0] === 'V' ? 'venice' : bridge[0] === 'M' ? 'main' : 'crossing', enabled: true, deck: { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z } }, centre: { x: +m.x.toFixed(2), z: +m.z.toFixed(2) }, angleDeg: Math.round(((Math.atan2(b.z - a.z, b.x - a.x) * 180) / Math.PI + 180) % 180), spanM: +L(e.points).toFixed(1), landingNodes: [e.from, e.to].map(n => ({ node: n, x: nodes[n].x, z: nodes[n].z, degree: deg.get(n) })), approach: { edges: approach.length, lengthM: Math.round(approach.reduce((s, x) => s + L(x.points), 0)) }, inStudyArea: inW(a) || inW(b) || inW(m) });
  }
  for (const v of [...venice, ...defaults]) {
    const r = out.get(v.id) ?? { id: v.id, source: v.source, enabled: false, deck: null };
    r.defaultDeck = v.defaultDeck; r.override = edits?.[v.id] ?? null; r.validation = results?.[v.id] ? { valid: results[v.id].valid, reasons: results[v.id].reasons ?? [] } : { valid: true, reasons: [] };
    if (!out.has(v.id)) r.enabled = !(edits?.[v.id]?.disabled); out.set(v.id, r);
  }
  for (const [id, r] of out) { r.override ??= edits?.[id] ?? null; r.validation ??= results?.[id] ? { valid: results[id].valid, reasons: results[id].reasons ?? [] } : { valid: true, reasons: [] }; }
  return [...out.values()].sort((p, q) => (p.id < q.id ? -1 : 1));
}
