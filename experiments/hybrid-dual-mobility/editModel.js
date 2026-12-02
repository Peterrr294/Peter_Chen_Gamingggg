// HYBRID-02B edit model, shared by the page, the worker and the generator (pure, no dependencies): the same edit history
// always normalises to the same input (integer metres and degrees, at most two approach waypoints, sorted bridge ids).
//   bridgeEdits[id] = { disabled: true } | { anchor?, angleDeg?, vias?, leg? }
//   ids: V<x>_<z> Venice (default deck midpoint), M<k> main-road bridge, C1 designer crossing.
export function normalizeEdits(raw) {
  const r = p => (p ? { x: Math.round(p.x), z: Math.round(p.z) } : null); const out = {};
  for (const id of Object.keys(raw ?? {}).sort()) {
    const e = raw[id]; if (!e) continue; const n = {};
    if (e.disabled) n.disabled = true;
    else { if (e.anchor) n.anchor = r(e.anchor); if (Number.isFinite(e.angleDeg)) n.angleDeg = ((Math.round(e.angleDeg) % 180) + 180) % 180; const v = (e.vias ?? []).filter(Boolean).map(r).slice(0, 2); if (v.length) n.vias = v; if (Number.isInteger(e.leg)) n.leg = e.leg; if (e.target === 'K1') n.target = 'K1'; } // HYBRID-04: a crossing bound to canal K1
    if (Object.keys(n).length) out[id] = n;
  }
  return out;
}
const canalPart = canal => (canal?.points ? canal.points.map(p => [Math.round(p.x), Math.round(p.z)]) : null); // HYBRID-03 designer canal
import { densityKeyPart } from './densityField.js';
import { dnaKeyPart } from './dnaField.js';
import { landUseKeyPart } from './landUse.js';
// HYBRID-06: density strokes join the draft key only when present (every earlier key is unchanged)
// HYBRID-07: Urban DNA strokes likewise (tagged, so a DNA-only key never equals a density-only key)
// HYBRID-08: land-use overrides likewise (tagged)
export const draftKey = (controlPoints, preset, edits, canal = null, density = null, dna = null, landUse = null) => { const d = densityKeyPart(density); const g = dnaKeyPart(dna); const u = landUseKeyPart(landUse); return JSON.stringify([controlPoints.map(p => [Math.round(p.x), Math.round(p.z)]), preset, normalizeEdits(edits), canalPart(canal), ...(d || g || u ? [d ?? []] : []), ...(g ? [['dna', g]] : []), ...(u ? [['landUse', u]] : [])]); };
export const networkKey = (controlPoints, preset, edits, canal = null) => JSON.stringify([controlPoints.map(p => [Math.round(p.x), Math.round(p.z)]), preset, normalizeEdits(edits).M1 ?? null, canalPart(canal)]);
export const BRIDGE_SOURCE_RULES = Object.freeze({ venice: 'Venice bridge: span ≤ 70 m, deck 6 m', main: 'Main-road bridge: span ≤ 80 m, grade ≤ 6 %, deck 20 m; its approaches are the main road (control points)', crossing: 'Designer crossing: span ≤ 80 m, deck 8 m' });
