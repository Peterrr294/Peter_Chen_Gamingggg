// HYBRID worker: runs the hybrid generator off the main thread.
//   init          terrain fields, axis, baseline, filled regions (study area 2 m lattice, whole cell 4 m lattice)
//   generate      full city for one draft (Apply: the whole draft is validated again; invalid → previous city kept)
//   previewDraft  (HYBRID-02B) bridge edits of the CURRENT draft: the network for the draft's main road / preset / main
//                 bridge is built once and cached (networkKey); every other edit of the draft is then applied to a copy of
//                 it with the same functions Apply uses. The reply names the draft it was computed for.
//   previewMain   (HYBRID-02B) main-road route under a main-bridge constraint (the route planner adapter).
//   regenerate    (HYBRID-05) generate a saved scenario's input again and return only its signatures and geometry hash
//                 (restore check: the same design input must give the same city); the applied city is not replaced.
import { BASELINE, STUDY, contextFor, generateHybrid, insert, studyContext, studyWindow, veniceCanals } from './hybridGenerator.js';
import { canalCenterline, canalPhi, normalizeCanal, regionsWith, validateCanal } from './canalField.js';
import { diagnoseCanal, proposeCrossings } from './codesign.js';
import { regionGeometry } from '../hybrid-core/areaBoundary.js';
import { applyBridgeEdits, builderFrom, forcedMainRoute } from './bridgeEdits.js';
import { draftKey, networkKey, normalizeEdits } from './editModel.js';
import { ROUTE_PRESETS } from './routePlanner.js';
import { exactConflicts, geometryHash } from './scenario.js';

let warmed = false;
const cache = new Map(); // networkKey → { preEdits, venice } (at most 4 kept)
const remember = (k, v) => { cache.set(k, v); while (cache.size > 4) cache.delete(cache.keys().next().value); };
const cellWindow = g => ({ minX: g.originX - g.size / 2, maxX: g.originX + g.size / 2, minZ: g.originZ - g.size / 2, maxZ: g.originZ + g.size / 2 });

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') {
      const t0 = performance.now(); const c = studyContext(); const f = c.terrain.fields;
      self.postMessage({ type: 'terrain', study: STUDY, baseline: BASELINE, window: studyWindow(), cellWindow: cellWindow(f.grid), axisDeg: c.axisDeg, grid: f.grid, height: f.height, waterMask: f.waterMask, slope: f.slope, buildableMask: f.buildableMask, waterSurface: f.waterSurface, regions: regionGeometry(f, studyWindow(), STUDY.worldSeed), cellRegions: regionGeometry(f, cellWindow(f.grid), STUDY.worldSeed, { waterStep: 4, margin: 0 }), ms: Math.round(performance.now() - t0) });
    } else if (data.type === 'generate') {
      const result = generateHybrid({ controlPoints: data.controlPoints, preset: data.preset, refine: data.refine !== false, exactWater: data.exactWater ?? (data.refine !== false), crossing: data.crossing ?? null, bridgeEdits: data.bridgeEdits ?? null, canal: data.canal ?? null, density: data.density ?? null, dna: data.dna ?? null, landUse: data.landUse ?? null, keepPreCrossing: true }); // HYBRID-06: density-only changes reuse the cached blocks
      if (result.valid) result.exactConflicts = exactConflicts(result.render, contextFor(STUDY, result.input.canal).exact.phi); // HYBRID-05: final water conflicts, authoritative field
      if (result.valid) remember(networkKey(result.input.controlPoints, result.input.preset, result.input.bridgeEdits, result.input.canal), { preEdits: result.preEdits, venice: result.venice });
      // HYBRID-03: filled regions of the applied water (with the designer canal), drawn from the same phi_total
      if (result.valid && result.input.canal) { const c = contextFor(STUDY, result.input.canal); const f = c.terrain.fields; result.regions = { canal: result.input.canal, study: regionsWith(f, studyWindow(), c.exact.phi), cell: regionsWith(f, cellWindow(f.grid), c.exact.phi, { waterStep: 4, margin: 0 }) }; }
      const { preEdits, venice, mainDefaults, ...rest } = result;
      self.postMessage({ type: 'result', id: data.id, result: rest });
      if (!warmed) { warmed = true; veniceCanals(studyContext(), STUDY); } // idle after the first city: prepare the main-bridge adapter's canal set (about 0.8 s once)
    } else if (data.type === 'story') { // HYBRID-11: a presentation stage = a complete city by the Apply path (cached urban stage reused where the inputs allow)
      const t0 = performance.now(); const i = data.input;
      const result = generateHybrid({ controlPoints: i.controlPoints, preset: i.preset, refine: true, exactWater: true, bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, keepPreCrossing: true });
      if (result.valid) result.exactConflicts = exactConflicts(result.render, contextFor(STUDY, result.input.canal).exact.phi);
      if (result.valid && result.input.canal) { const c = contextFor(STUDY, result.input.canal); const f = c.terrain.fields; result.regions = { canal: result.input.canal, study: regionsWith(f, studyWindow(), c.exact.phi), cell: regionsWith(f, cellWindow(f.grid), c.exact.phi, { waterStep: 4, margin: 0 }) }; }
      const { preEdits, venice, mainDefaults, ...rest } = result;
      self.postMessage({ type: 'storyResult', id: data.id, stage: data.stage, result: rest, ms: Math.round(performance.now() - t0) });
    } else if (data.type === 'regenerate') {
      const t0 = performance.now(); const i = data.input;
      const r = generateHybrid({ controlPoints: i.controlPoints, preset: i.preset, refine: i.refine !== false, exactWater: i.exactWater ?? (i.refine !== false), bridgeEdits: i.bridgeEdits ?? null, canal: i.canal ?? null, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null, reuseUrban: false }); // from scratch
      self.postMessage({ type: 'regenerated', id: data.id, scenario: data.scenario, valid: r.valid, reasons: r.reasons ?? [], signatures: r.signatures ?? null, geometryHash: r.valid ? geometryHash(r.render) : null, ms: Math.round(performance.now() - t0) });
    } else if (data.type === 'previewDraft') {
      const t0 = performance.now(); const d = data.draft; const edits = normalizeEdits(d.bridgeEdits); const canal = normalizeCanal(d.canal); const nk = networkKey(d.controlPoints, d.preset, edits, canal);
      let built = false;
      if (!cache.has(nk)) { const r = generateHybrid({ controlPoints: d.controlPoints, preset: d.preset, bridgeEdits: edits, canal, stage: 'pre' }); if (!r.valid) { self.postMessage({ type: 'draftPreview', id: data.id, key: draftKey(d.controlPoints, d.preset, edits, canal), result: { valid: false, reasons: r.reasons }, ms: Math.round(performance.now() - t0) }); return; } remember(nk, { preEdits: r.preEdits, venice: r.venice }); built = true; }
      const c = contextFor(STUDY, canal); const f = c.terrain.fields; const { preEdits, venice } = cache.get(nk);
      const builder = builderFrom(preEdits, f.grid); const log = { invalid: [], junctions: 0 };
      const results = applyBridgeEdits(builder, edits, venice, { phi: c.exact.phi, router: c.router, fields: f, weights: ROUTE_PRESETS[d.preset] ?? ROUTE_PRESETS.grid, window: cellWindow(f.grid), insert }, log);
      const slim = Object.fromEntries(Object.entries(results).map(([id, r]) => [id, { id, valid: r.valid, disabled: Boolean(r.disabled), reasons: r.reasons ?? [], anchor: r.anchor ?? null, solution: r.solution ? { deck: r.solution.deck, connectors: r.solution.connectors, targets: r.solution.targets?.map(t => t.point), connectorM: r.solution.connectorM, shiftM: r.solution.shiftM, angleDeg: r.solution.angleDeg ?? r.solution.deck?.angleDeg ?? null, vias: r.solution.vias ?? [] } : null }]));
      self.postMessage({ type: 'draftPreview', id: data.id, key: draftKey(d.controlPoints, d.preset, edits, canal), against: nk, builtNetwork: built, result: { valid: Object.values(slim).every(r => r.valid), results: slim }, ms: Math.round((performance.now() - t0) * 10) / 10 });
    } else if (data.type === 'proposeCrossings') {
      // HYBRID-04: canal diagnosis and crossing proposals for the CURRENT draft (reply carries its draft key)
      const t0 = performance.now(); const d = data.draft; const canal = normalizeCanal(d.canal); const all = normalizeEdits(d.bridgeEdits); const key = draftKey(d.controlPoints, d.preset, Object.fromEntries(Object.entries(all).filter(([, e]) => e.target !== 'K1')), canal); // proposals do not depend on the co-design slot itself
      if (!canal) { self.postMessage({ type: 'crossingProposals', id: data.id, key, result: { valid: false, reasons: ['no canal K1 in the draft'] }, ms: 0 }); return; }
      const others = Object.fromEntries(Object.entries(all).filter(([, e]) => e.target !== 'K1')); // the co-design slot itself is re-proposed
      const net = (cnl, edits) => { const nk = networkKey(d.controlPoints, d.preset, edits, cnl); if (!cache.has(nk)) { const r = generateHybrid({ controlPoints: d.controlPoints, preset: d.preset, bridgeEdits: edits, canal: cnl, stage: 'pre' }); if (!r.valid) return { error: r.reasons }; remember(nk, { preEdits: r.preEdits, venice: r.venice }); } const c = contextFor(STUDY, cnl); const f = c.terrain.fields; const { preEdits, venice } = cache.get(nk); const b = builderFrom(preEdits, f.grid); const env = { phi: c.exact.phi, router: c.router, fields: f, weights: ROUTE_PRESETS[d.preset] ?? ROUTE_PRESETS.grid, window: cellWindow(f.grid), insert }; const res = applyBridgeEdits(b, edits, venice, env, { invalid: [], junctions: 0 }); return { b, env, venice, res, c }; };
      const after = net(canal, others); if (after.error) { self.postMessage({ type: 'crossingProposals', id: data.id, key, result: { valid: false, reasons: after.error }, ms: 0 }); return; }
      const before = net(null, Object.fromEntries(Object.entries(others).filter(([, e]) => e.target !== 'K1')));
      const centre = canalCenterline(canal); const phiK = canalPhi(centre); const tD = performance.now();
      const diagnosis = before.error ? null : diagnoseCanal({ before: [...before.b.edges.values()], after: [...after.b.edges.values()], phiK, phi: after.c.exact.phi, edits: all, win: studyWindow() });
      const tP = performance.now(); const proposals = proposeCrossings({ builder: after.b, env: after.env, centre, venice: after.venice, win: studyWindow() });
      self.postMessage({ type: 'crossingProposals', id: data.id, key, result: { valid: true, diagnosis, ...proposals }, ms: { total: Math.round(performance.now() - t0), diagnosis: Math.round(tP - tD), proposals: Math.round(performance.now() - tP) } });
    } else if (data.type === 'previewCanal') {
      // HYBRID-03: fast canal check while dragging (no city rebuild): the same hard rules Apply runs first
      const t0 = performance.now(); const canal = normalizeCanal(data.canal); const edits = normalizeEdits(data.bridgeEdits);
      // same rule as Apply (generateHybrid): crossings bound to K1 are not protected from it (HYBRID-05 fix: a loaded
      // scenario with canal + bound crossing was rejected by this preview although Apply accepts it)
      const protectedPoints = Object.entries(edits).filter(([, e]) => e.target !== 'K1').flatMap(([id, e]) => [...(e.anchor ? [{ id, p: e.anchor }] : []), ...(e.vias ?? []).map(p => ({ id, p }))]);
      const v = validateCanal(canal, { phiEnv: studyContext().exact.phi, window: studyWindow(), protectedPoints });
      self.postMessage({ type: 'canalPreview', id: data.id, key: JSON.stringify([canal, edits]), result: { valid: v.valid, reasons: v.reasons, centre: v.centre, stats: v.stats }, ms: Math.round((performance.now() - t0) * 10) / 10 });
    } else if (data.type === 'previewMain') {
      const t0 = performance.now(); const c = contextFor(STUDY, normalizeCanal(data.canal)); const f = c.terrain.fields; const edit = normalizeEdits({ M1: data.edit }).M1;
      const route = !edit ? c.router.plan(data.controlPoints, ROUTE_PRESETS[data.preset] ?? ROUTE_PRESETS.grid, { refine: true }) : forcedMainRoute(data.controlPoints, ROUTE_PRESETS[data.preset] ?? ROUTE_PRESETS.grid, edit, { router: c.router, phi: c.exact.phi, fields: f, window: cellWindow(f.grid), edges: veniceCanals(c, STUDY) });
      route.canalKey = JSON.stringify(normalizeCanal(data.canal));
      self.postMessage({ type: 'mainPreview', id: data.id, route, ms: Math.round((performance.now() - t0) * 10) / 10 });
    }
  } catch (error) { self.postMessage({ type: 'error', id: data.id ?? null, message: `${error.message}` }); }
};

