// HYBRID-04 water–road co-design (pure; the worker runs it on the real draft network, before and after the canal edit).
//
//   diagnoseCanal     what the canal edit did to the land network (actual generated edges + authoritative water, never
//                     visual overlap): roads cut by the new water, dead ends at the new shore, components, reachable road
//                     length, bridges still valid, designer overrides that need reconciliation.
//   (metrics of proposals are ESTIMATES on the draft network before the generator's final repair steps — restoring
//    cut-off lanes and trimming dead ends; Apply recomputes the authoritative city)
//   proposeCrossings  a small set of LEGAL crossings over K1 from the existing crossing solver (HYBRID-02 / 02B), each
//                     measured on the real graph with that crossing inserted: bridge, connections to real RoadGraph nodes,
//                     added road, span, components, reachable road length, detour removed, land taken. Nothing is applied:
//                     the designer selects one (a crossing edit bound to K1) or none.
import { applyBridgeEdits, builderFrom, snapshot } from './bridgeEdits.js';
import { CROSSING_RULES, solveCrossing } from './crossingSolver.js';

export const CODESIGN_RULES = Object.freeze({ anchorStepM: 20, mouthSkipM: 30, minApartM: 30, maxCandidates: 4, shoreM: 10, slotId: 'C2' });
const k2 = p => `${Math.round(p.x * 100)}:${Math.round(p.z * 100)}`;
const L = pts => pts.reduce((t, q, i) => (i ? t + Math.hypot(q.x - pts[i - 1].x, q.z - pts[i - 1].z) : 0), 0);

// Land graph of a list of edges (roads and bridges; canals excluded).
export function landGraph(edges, win) {
  const land = edges.filter(e => e.kind === 'road' || e.kind === 'bridgeCandidate'); const adj = new Map(); const par = new Map();
  const f = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  for (const e of land) { const a = k2(e.points[0]); const b = k2(e.points.at(-1)); for (const n of [a, b]) { if (!adj.has(n)) adj.set(n, []); if (!par.has(n)) par.set(n, n); } const w = L(e.points); adj.get(a).push([b, w, e]); adj.get(b).push([a, w, e]); par.set(f(a), f(b)); }
  const inW = p => p.x >= win.minX && p.x <= win.maxX && p.z >= win.minZ && p.z <= win.maxZ;
  const lengthIn = new Map(); for (const e of land) { const r = f(k2(e.points[0])); let l = 0; for (let i = 1; i < e.points.length; i += 1) { const a = e.points[i - 1]; const b = e.points[i]; if (inW({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })) l += Math.hypot(b.x - a.x, b.z - a.z); } lengthIn.set(r, (lengthIn.get(r) ?? 0) + l); }
  const main = land.find(e => /main road/.test(e.source ?? '') || (e.origin === 'main' && e.kind === 'road'));
  const dist = (s, t, skip = null) => { if (!adj.has(s) || !adj.has(t)) return Infinity; const d = new Map([[s, 0]]); const q = [[0, s]]; while (q.length) { q.sort((x, y) => x[0] - y[0]); const [du, u] = q.shift(); if (u === t) return du; if (du > (d.get(u) ?? Infinity)) continue; for (const [v, w, e] of adj.get(u)) { if (e === skip) continue; const nd = du + w; if (nd < (d.get(v) ?? Infinity)) { d.set(v, nd); q.push([nd, v]); } } } return Infinity; };
  return { components: new Set([...par.keys()].map(f)).size, reachableM: main ? Math.round(lengthIn.get(f(k2(main.points[0]))) ?? 0) : 0, totalInWindowM: Math.round([...lengthIn.values()].reduce((s, v) => s + v, 0)), dist, nodes: adj, degree: n => adj.get(n)?.length ?? 0 };
}

// Canal diagnosis. before / after: edges of the same draft without / with the canal; phiK: canal distance field (m);
// phi: authoritative water; edits: the draft's bridge edits.
export function diagnoseCanal({ before, after, phiK, phi, edits, win, protectRadiusM = 48 }) {
  const cut = before.filter(e => e.kind === 'road' && e.points.some((p, i) => { if (!i) return phiK(p.x, p.z) < 0; const a = e.points[i - 1]; const st = Math.max(1, Math.ceil(Math.hypot(p.x - a.x, p.z - a.z) / 2)); for (let s = 0; s <= st; s += 1) if (phiK(a.x + ((p.x - a.x) * s) / st, a.z + ((p.z - a.z) * s) / st) < 0) return true; return false; }));
  const ga = landGraph(after, win); const gb = landGraph(before, win);
  const shoreEnds = []; for (const [n, list] of ga.nodes) if (list.length === 1) { const [x, z] = n.split(':').map(v => Number(v) / 100); if (phiK(x, z) < CODESIGN_RULES.shoreM) shoreEnds.push({ x, z }); }
  const bridges = after.filter(e => e.kind === 'bridgeCandidate'); const validBridges = bridges.filter(e => phi(e.points[0].x, e.points[0].z) >= 0 && phi(e.points.at(-1).x, e.points.at(-1).z) >= 0 && phi((e.points[0].x + e.points.at(-1).x) / 2, (e.points[0].z + e.points.at(-1).z) / 2) < 0);
  const overrides = Object.entries(edits ?? {}).map(([id, e]) => { const pts = [...(e.anchor ? [e.anchor] : []), ...(e.vias ?? [])]; const d = pts.length ? Math.min(...pts.map(p => phiK(p.x, p.z))) : Infinity; return { id, bound: e.target === 'K1', distanceM: Number.isFinite(d) ? Math.round(d) : null, needsReconciliation: e.target !== 'K1' && d < protectRadiusM }; }).filter(o => o.distanceM !== null);
  return {
    roadsCutByWater: { edges: cut.length, lengthM: Math.round(cut.reduce((s, e) => s + L(e.points), 0)) },
    deadEndsAtNewShore: shoreEnds.length, shoreEnds,
    components: { before: gb.components, after: ga.components }, reachableRoadM: { before: gb.reachableM, after: ga.reachableM },
    bridges: { total: bridges.length, valid: validBridges.length }, overrides,
  };
}

// Crossing proposals over K1 (centre: K1 centreline, mouth first). env: solver env of the draft (canal context).
// builder: the draft network after all other edits (not modified).
export function proposeCrossings({ builder, env, centre, venice, win, rules = CODESIGN_RULES }) {
  const base = snapshot(builder); const grid = env.fields.grid; const out = []; const tried = [];
  // anchors every anchorStepM along the centreline, starting mouthSkipM from the mouth (walk to each target distance)
  const cum = [0]; for (let i = 1; i < centre.length; i += 1) cum.push(cum[i - 1] + Math.hypot(centre[i].x - centre[i - 1].x, centre[i].z - centre[i - 1].z));
  const anchors = []; for (let t = rules.mouthSkipM; t <= cum.at(-1); t += rules.anchorStepM) { let i = 1; while (i < centre.length - 1 && cum[i] < t) i += 1; const a = centre[i - 1]; const b = centre[i]; const u = (t - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); anchors.push({ x: Math.round(a.x + (b.x - a.x) * u), z: Math.round(a.z + (b.z - a.z) * u), alongM: Math.round(t) }); }
  for (const an of anchors) {
    const anchor = { x: an.x, z: an.z }; const sol = solveCrossing(anchor, { ...env, edges: [...builder.edges.values()].map(e => ({ id: e.id, kind: e.kind, source: e.source, points: e.points })) }, { ...CROSSING_RULES, canalFilter: e => /#K=K1/.test(e.source ?? '') });
    tried.push({ anchor, valid: sol.valid, reason: sol.valid ? null : sol.reasons[0] });
    if (!sol.valid) continue;
    const m = { x: (sol.deck.a.x + sol.deck.b.x) / 2, z: (sol.deck.a.z + sol.deck.b.z) / 2 };
    if (out.some(c => Math.hypot(c.centre.x - m.x, c.centre.z - m.z) < rules.minApartM)) continue;
    // measure on the real graph with this crossing inserted (same function Apply uses)
    const b = builderFrom(base, grid); const res = applyBridgeEdits(b, { [rules.slotId]: { anchor, target: 'K1' } }, venice, env, { invalid: [], junctions: 0 });
    if (!res[rules.slotId]?.valid) { tried.at(-1).reason = res[rules.slotId]?.reasons?.[0] ?? 'insertion refused'; continue; }
    const edges = [...b.edges.values()]; const g = landGraph(edges, win); const deck = edges.find(e => e.kind === 'bridgeCandidate' && /#B=C2/.test(e.source));
    const detour = deck ? g.dist(k2(deck.points[0]), k2(deck.points.at(-1)), deck) : Infinity;
    out.push({ id: `P${out.length + 1}`, anchor, alongM: an.alongM, centre: { x: +m.x.toFixed(1), z: +m.z.toFixed(1) }, deck: sol.deck, connectors: sol.connectors, targets: sol.targets.map(t => t.point), spanM: sol.deck.spanM, addedRoadM: sol.connectorM, components: g.components, reachableRoadM: g.reachableM, detourWithoutBridgeM: Number.isFinite(detour) ? Math.round(detour) : null, detourSavedM: Number.isFinite(detour) ? Math.round(detour - sol.deck.spanM) : null, landTakenM2: Math.round(sol.connectorM * CROSSING_RULES.roadWidthM) });
    if (out.length >= rules.maxCandidates) break;
  }
  return { candidates: out, tried: tried.length, rejected: tried.filter(t => !t.valid).length, reasons: out.length ? [] : [...new Set(tried.map(t => t.reason).filter(Boolean))].slice(0, 3) };
}
