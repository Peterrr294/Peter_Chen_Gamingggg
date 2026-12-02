// CITY-02C placement rules (pure; imported by the page AND the worker, so the preview and the commit use one function).
// The placement grid IS the engine's growth chunk grid: CHUNK_SIZE = 1024 m, cell (gx, gy) = { x: gx*1024 +/- 512, z: gy*1024 +/- 512 },
// index = Math.round(coordinate / 1024) (WorldContext.worldToCell), anchor = cell centre (gx*1024, gy*1024).
export const CELL_M = 1024;
export const PLACEMENT_VERSION = 'CITY-02C/chunk-placement/v1';
export const RULES = Object.freeze({
  exclusionChebyshev: 2, // 5 x 5 cells: the baseline visible exclusion around every origin
  differentDNASpacingM: 4096, // CITY-02B rule, kept: Euclidean between anchors (adds 20 cells around the 5 x 5 square)
  sameDNASpacingM: 3072, // CITY-02B rule, kept: lies entirely inside the 5 x 5 square
  maxOrigins: 4,
});
export const cellOf = p => ({ gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) });
export const anchorOf = (gx, gy) => ({ x: gx * CELL_M, z: gy * CELL_M });
export const cellKey = (gx, gy) => `${gx},${gy}`;
// Spacing verdict for one destination cell. `origins` = [{ id, dna, gx, gy }]; `excludeId` = the origin being moved.
export function spacingCheck(origins, dna, gx, gy, excludeId = null, rules = RULES) {
  const reasons = []; const blockedBy = [];
  for (const o of origins) {
    if (o.id === excludeId) continue;
    const dx = gx - o.gx, dz = gy - o.gy; const cheb = Math.max(Math.abs(dx), Math.abs(dz)); const d = Math.hypot(dx, dz) * CELL_M;
    const need = o.dna === dna ? rules.sameDNASpacingM : rules.differentDNASpacingM;
    if (cheb <= rules.exclusionChebyshev) { reasons.push(`Inside the 5 x 5 exclusion of ${o.id} (${dx >= 0 ? '+' : ''}${dx}, ${dz >= 0 ? '+' : ''}${dz} cells).`); blockedBy.push({ id: o.id, rule: 'exclusion-5x5' }); }
    else if (d < need) { reasons.push(`${Math.round(d).toLocaleString('en-US')} m from ${o.id}: ${need.toLocaleString('en-US')} m required for ${o.dna === dna ? 'the same' : 'a different'} DNA.`); blockedBy.push({ id: o.id, rule: o.dna === dna ? 'same-dna-spacing' : 'different-dna-spacing' }); }
  }
  return { ok: reasons.length === 0, reasons, blockedBy };
}
// Every cell a new origin of `dna` may not use because of spacing (for the map). Same function as the commit check.
export function forbiddenCells(origins, dna, excludeId = null, rules = RULES) {
  const out = new Map(); const r = Math.ceil(Math.max(rules.differentDNASpacingM, rules.sameDNASpacingM) / CELL_M);
  for (const o of origins) { if (o.id === excludeId) continue; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) { const gx = o.gx + dx, gy = o.gy + dz; const k = cellKey(gx, gy); if (out.has(k)) continue; const v = spacingCheck(origins, dna, gx, gy, excludeId, rules); if (!v.ok) out.set(k, { gx, gy, rule: v.blockedBy[0].rule, reason: v.reasons[0] }); } }
  return out;
}
