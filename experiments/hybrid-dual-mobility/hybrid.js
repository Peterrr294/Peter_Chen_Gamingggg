// HYBRID Dual Mobility City (page).
// HYBRID-01: drag main-road control points, preview a legal route, Apply regenerates the city in a worker; Undo / Reset.
// HYBRID-02: one designer crossing (purple diamond, bridge C1).
// HYBRID-06: Edit Density paints world-space density strokes (draft); Apply regenerates lots and buildings only.
// HYBRID-05: Save scenario keeps a completed applied city (Save State snapshot + final metrics + land route O → D);
// Compare shows saved scenarios with the same camera, their real differences against a reference and the routes.
// HYBRID-04: in Edit Canal, 'Propose crossings' asks the worker for legal crossings over K1 (diagnosis + alternatives on
// the current draft); the designer selects one (crossing C2 bound to K1) or keeps K1 without a crossing; Apply as usual.
// HYBRID-03: Edit Canal: one designer canal (K1), a branch from the river; it enters the authoritative water (worker).
// HYBRID-02B: every bridge is an editable design object. One DRAFT holds the main road and all bridge edits; every preview
// is computed by the worker against that draft (the reply names the draft; stale replies are dropped); Apply re-validates
// the whole draft and keeps the previous city if anything is invalid.
import { createRouter, ROUTE_PRESETS } from './routePlanner.js';
import { waterContour } from '../hybrid-core/areaBoundary.js';
import { BRIDGE_SOURCE_RULES, draftKey, normalizeEdits } from './editModel.js';
import { CANAL_RULES, DEFAULT_CANAL, canalCenterline, canalOutline } from './canalGeometry.js';
import { SCENARIO_RULES, diffSummary, geometryDiff, geometryHash, landRoute, sameAccess, scenarioSnapshot } from './scenario.js';
import { DENSITY_RULES, addStroke, densityAt, densityMetrics, eraseStrokes, normalizeDensity } from './densityField.js';
import { consequences } from './consequences.js';
import { createMassingView } from './massing3d.js';
import { assignProgram, inside as luInside, landUseMetrics, normalizeLandUse, restoreProcedural } from './landUse.js';
import { DNA_RULES, addDnaStroke, buildingWeight, eraseDnaStrokes, lotWeight, morphologyMetrics, normalizeDna } from './dnaField.js';

// HYBRID-01.5: refined geometry is the default; ?refine=0 shows the original HYBRID-01 geometry (same seed, same camera).
const REFINE = new URLSearchParams(location.search).get('refine') !== '0';
// HYBRID-01.5b: filled regions come from continuous-field contours; ?fill=cell shows the HYBRID-01.5 fill for comparison.
const FILL = REFINE && new URLSearchParams(location.search).get('fill') !== 'cell' ? 'field' : REFINE ? 'cell' : 'raster';

const $ = id => document.getElementById(id);
const canvas = $('map'); const ctx = canvas.getContext('2d');
const DEFAULT_ANCHOR = Object.freeze({ x: 2100, z: 1250 }); // designer crossing C1 start position (not applied until moved)
const state = {
  cx: { reqId: 0, inflight: false, key: null, result: null, sentAt: 0, decision: null },
  density: [], dbrush: { mode: 'up', r: DENSITY_RULES.radiusM.default, s: DENSITY_RULES.strength.default, hover: null, last: null }, dprev: null,
  landUse: [], lsel: new Set(), conseq: null, demo: null, ui: { preview: null, scenario: null },
  dna: [], gbrush: { mode: 'man', r: DNA_RULES.radiusM.default, s: DNA_RULES.strength.default, t: 'a', hover: null, last: null }, gprev: null,
  scen: { list: [], shown: null, ref: null, frame: 'study', show: { diff: true, lots: true, route: true }, diffs: new Map(), expect: null, lastLoad: null, reqId: 0 },
  canal: null, appliedRegions: null, cp: { reqId: 0, inflight: false, dirty: false, result: null, key: null, sentAt: 0 },
  terrain: null, study: null, baseline: null, win: null, cellWin: null, router: null, points: [], preset: 'grid', edits: {}, preview: null, applied: null, previous: null,
  mode: 'roads', selected: null, layers: { land: true, water: true, bridges: true, invalid: true, city: true }, reqId: 0, busy: false, pending: null, drag: null, stale: 0,
  bp: { reqId: 0, inflight: false, dirty: false, result: null, key: null, sentAt: 0, sentKey: null }, mp: { reqId: 0, inflight: false, dirty: false, sentAt: 0, sentKey: null },
  timing: { applies: [], dragFrames: [], previewMs: [], bridgePreview: [], mainPreview: [], selectMs: [], canalPreview: [], proposals: [], switchMs: [], densityPaint: [], dnaPaint: [], landPick: [], conseqMs: [], conseqPostMs: [], modeMs: [] },
};
let terrainImage = null; let waterLayer = null; let size = 600; let scale = 1; let vx0 = 0; let vz0 = 0;
const COLOR = { crossing: '#7b4fa0', main: '#1d1e22', grid: '#3f5f8f', venice: '#9a7444', canal: '#3d7ea6', bridge: '#e0851c', bad: '#d0312d', ok: '#2e7d4f', select: '#00a3a3' };
const edits = () => normalizeEdits(state.edits);
const canalNorm = c => (c?.points ? { points: c.points.map(p => ({ x: Math.round(p.x), z: Math.round(p.z) })) } : null);
const curKey = () => draftKey(state.points, state.preset, state.edits, state.canal, state.density, state.dna, state.landUse);
const bridgeKey = () => draftKey(state.points, state.preset, state.edits, state.canal); // HYBRID-06: bridge previews do not depend on density
const appliedKey = () => (state.applied ? draftKey(state.applied.input.controlPoints, state.applied.input.preset, state.applied.input.bridgeEdits ?? {}, state.applied.input.canal ?? null, state.applied.input.density ?? null, state.applied.input.dna ?? null, state.applied.input.landUse ?? null) : null);
const sameCanal = () => JSON.stringify(canalNorm(state.canal)) === JSON.stringify(state.applied?.input.canal ?? null);
const sameDraft = () => curKey() === appliedKey();
const routeKey = () => JSON.stringify([state.points, state.preset, edits().M1 ?? null, canalNorm(state.canal)]);
const sameRoute = () => state.applied && routeKey() === JSON.stringify([state.applied.input.controlPoints, state.applied.input.preset, state.applied.input.bridgeEdits?.M1 ?? null, state.applied.input.canal ?? null]);
const nonMainEdits = () => Object.fromEntries(Object.entries(edits()).filter(([id]) => !id.startsWith('M')));
const sameBridgeEdits = () => JSON.stringify(nonMainEdits()) === JSON.stringify(Object.fromEntries(Object.entries(state.applied?.input.bridgeEdits ?? {}).filter(([id]) => !id.startsWith('M'))));

// ---------- Worker ----------
const worker = new Worker(new URL('./hybridWorker.js', import.meta.url), { type: 'module' });
const sent = new Map();
worker.onmessage = ({ data }) => {
  if (data.type === 'terrain') { onTerrain(data); return; }
  if (data.type === 'draftPreview') { onDraftPreview(data); return; }
  if (data.type === 'mainPreview') { onMainPreview(data); return; }
  if (data.type === 'canalPreview') { onCanalPreview(data); return; }
  if (data.type === 'crossingProposals') { onProposals(data); return; }
  if (data.type === 'regenerated') { onRegenerated(data); return; }
  if (data.type === 'storyResult') { onStory(data); return; }
  if (data.type === 'error') { setStatus(`Error: ${data.message}`); state.busy = false; refreshButtons(); return; }
  if (data.type !== 'result') return;
  state.busy = false; const started = sent.get(data.id); sent.delete(data.id);
  if (data.id !== state.reqId) state.stale += 1; // a newer request exists: discard this one
  else if (!data.result.valid) setStatus(`Rejected: ${data.result.reasons.join('; ')}. The previous city is kept.`);
  else {
    const ms = Math.round(performance.now() - started);
    if (state.applied) state.previous = state.applied;
    state.applied = { ...data.result, appliedAt: new Date().toISOString() }; if (!state.urlIntentDone) { state.urlIntentDone = true; setTimeout(runUrlIntent, 60); } // FINAL-01: exhibition entry points if (JSON.stringify(state.appliedRegions?.canal ?? null) !== JSON.stringify(data.result.regions?.canal ?? null)) { state.appliedRegions = data.result.regions ?? null; resize(); } state.timing.applies.push({ ms, workerMs: data.result.ms.total });
    setStatus(`Applied in ${ms} ms (generators ${data.result.ms.total} ms: route ${data.result.ms.route}, grid ${data.result.ms.grid}, network ${data.result.ms.network}, blocks/parcels/buildings ${data.result.ms.urban})`);
    renderPanels(); renderRoute(); requestPreviews(); renderBridge(); renderCanal(); renderProposals(); renderDensity(); renderDna(); renderLand(); checkExpected(); renderScenarios(); draw();
    if (state.demo?.afterApply === 'propose') { state.demo.afterApply = null; setTimeout(requestProposals, 50); } // HYBRID-09 demo step 2: proposals for the applied canal
    { const pl = $('cqState'); pl.textContent = 'measuring…'; pl.className = 'pill'; } setTimeout(computeConseq, 0); // HYBRID-09: consequences once per Apply, after the city is drawn
  }
  if (state.pending) { const p = state.pending; state.pending = null; send(p); }
  refreshButtons();
};
function send(job) { state.busy = true; sent.set(job.id, performance.now()); setStatus('Generating roads, bridges, blocks, parcels and buildings…'); worker.postMessage({ type: 'generate', ...job }); refreshButtons(); }
function apply() {
  if (!state.terrain || !state.preview?.valid) return;
  const job = { id: ++state.reqId, controlPoints: state.points.map(p => ({ ...p })), preset: state.preset, refine: REFINE, exactWater: FILL === 'field', bridgeEdits: edits(), canal: canalNorm(state.canal), density: densityNorm(), dna: dnaNorm(), landUse: landNorm() };
  if (state.busy) { state.pending = job; setStatus('Queued: only the newest request is kept'); } else send(job);
}
worker.postMessage({ type: 'init' });

function onTerrain(t) {
  state.terrain = { grid: t.grid, height: t.height, waterMask: t.waterMask, slope: t.slope, buildableMask: t.buildableMask, waterSurface: t.waterSurface }; state.regions = t.regions; state.cellRegions = t.cellRegions;
  state.study = t.study; state.baseline = t.baseline; state.win = t.window; state.cellWin = t.cellWindow; state.axisDeg = t.axisDeg;
  state.router = createRouter(state.terrain, t.axisDeg); state.points = t.baseline.controlPoints.map(p => ({ ...p })); state.preset = t.baseline.preset; $('preset').value = state.preset;
  $('seed').textContent = String(t.study.worldSeed); $('area').textContent = `${t.study.windowM} m × ${t.study.windowM} m, cell (${t.study.cell.gx}, ${t.study.cell.gy})`;
  terrainImage = shade(state.terrain); resize(); plan(); renderBridge(); renderCanal(); renderProposals(); apply();
}

// ---------- Previews ----------
// Main road: the local planner (same as the worker) unless a main-bridge constraint exists, then the worker's adapter.
function plan() {
  if (edits().M1 || state.canal) { requestMainPreview(); return 0; }
  const t0 = performance.now(); state.preview = state.router.plan(state.points, ROUTE_PRESETS[state.preset], { refine: REFINE }); const ms = performance.now() - t0;
  state.timing.previewMs.push(ms); renderRoute(); refreshButtons(); return ms;
}
function requestMainPreview() {
  const m = state.mp; if (m.inflight) { m.dirty = true; return; }
  m.inflight = true; m.dirty = false; m.sentAt = performance.now(); m.sentKey = routeKey();
  worker.postMessage({ type: 'previewMain', id: ++m.reqId, controlPoints: state.points.map(p => ({ ...p })), preset: state.preset, edit: edits().M1 ?? null, canal: canalNorm(state.canal) });
}
function onMainPreview(data) {
  const m = state.mp; m.inflight = false; state.timing.mainPreview.push({ roundTrip: Math.round(performance.now() - m.sentAt), solver: data.ms });
  if (data.id === m.reqId && m.sentKey === routeKey()) { state.preview = data.route; renderRoute(); renderBridge(); refreshButtons(); draw(); }
  if (m.dirty || ((edits().M1 || state.canal) && m.sentKey !== routeKey())) requestMainPreview();
}
// Bridge edits of the whole draft (worker: cached draft network + the same edit functions Apply uses).
function requestBridgePreview() {
  const b = state.bp; if (!Object.keys(nonMainEdits()).length) { b.result = null; b.key = bridgeKey(); renderBridge(); return; }
  if (b.inflight || state.drag?.kind === 'point') { b.dirty = true; return; }
  b.inflight = true; b.dirty = false; b.sentAt = performance.now(); b.sentKey = bridgeKey();
  worker.postMessage({ type: 'previewDraft', id: ++b.reqId, draft: { controlPoints: state.points.map(p => ({ ...p })), preset: state.preset, bridgeEdits: edits(), canal: canalNorm(state.canal) } });
}
function onDraftPreview(data) {
  const b = state.bp; b.inflight = false; state.timing.bridgePreview.push({ roundTrip: Math.round(performance.now() - b.sentAt), worker: data.ms, builtNetwork: Boolean(data.builtNetwork) });
  if (data.id === b.reqId && data.key === bridgeKey()) { b.result = data.result; b.key = data.key; renderBridge(); refreshButtons(); draw(); }
  if (state.drag?.kind === 'point') { b.dirty = true; return; } // road point still moving: one preview at drag end (a new road state needs a new draft network)
  if (b.dirty || data.key !== bridgeKey()) requestBridgePreview();
}
const requestPreviews = () => { plan(); requestBridgePreview(); };
const bridgePreviewFor = id => (state.bp.key === bridgeKey() ? state.bp.result?.results?.[id] ?? null : null);
// HYBRID-03 canal check (worker, hard rules only; the city is rebuilt only on Apply)
const canalPreviewKey = () => JSON.stringify([canalNorm(state.canal), edits()]);
function requestCanalPreview() {
  const c = state.cp; if (!state.canal) { c.result = null; c.key = canalPreviewKey(); return; }
  if (c.inflight) { c.dirty = true; return; }
  c.inflight = true; c.dirty = false; c.sentAt = performance.now(); worker.postMessage({ type: 'previewCanal', id: ++c.reqId, canal: canalNorm(state.canal), bridgeEdits: edits() });
}
function onCanalPreview(data) {
  const c = state.cp; c.inflight = false; state.timing.canalPreview.push({ roundTrip: Math.round(performance.now() - c.sentAt), worker: data.ms });
  if (data.id === c.reqId && data.key === canalPreviewKey()) { c.result = data.result; c.key = data.key; renderCanal(); refreshButtons(); draw(); }
  if (c.dirty || data.key !== canalPreviewKey()) requestCanalPreview();
}
// ---------- HYBRID-04 crossing proposals over K1 ----------
const SLOT = 'C2';
const proposalKey = () => draftKey(state.points, state.preset, Object.fromEntries(Object.entries(edits()).filter(([, e]) => e.target !== 'K1')), state.canal);
const proposals = () => (state.cx.key === proposalKey() && state.cx.result?.valid ? state.cx.result : null);
function requestProposals() {
  const c = state.cx; if (!state.canal || c.inflight) return; c.inflight = true; c.sentAt = performance.now(); renderProposals();
  worker.postMessage({ type: 'proposeCrossings', id: ++c.reqId, draft: { controlPoints: state.points.map(p => ({ ...p })), preset: state.preset, bridgeEdits: edits(), canal: canalNorm(state.canal) } });
}
function onProposals(data) {
  const c = state.cx; c.inflight = false; state.timing.proposals.push({ roundTrip: Math.round(performance.now() - c.sentAt), worker: data.ms });
  if (data.id === c.reqId) { c.result = data.result; c.key = data.key; } // stale (canal / road changed since) → shown as stale, never applied
  renderProposals(); refreshButtons(); draw();
}
const selectedProposal = () => { const e = edits()[SLOT]; const P = proposals(); return e?.target === 'K1' && P ? P.candidates.find(c => c.anchor.x === e.anchor?.x && c.anchor.z === e.anchor?.z) ?? null : null; };
function chooseProposal(id) {
  const P = proposals(); if (!P) return;
  if (id === 'none') { const n = { ...state.edits }; delete n[SLOT]; state.edits = n; state.cx.decision = 'none'; }
  else { const c = P.candidates.find(x => x.id === id); if (!c) return; state.edits = { ...state.edits, [SLOT]: { anchor: { ...c.anchor }, target: 'K1' } }; state.cx.decision = id; }
  requestBridgePreview(); renderProposals(); renderBridge(); refreshButtons(); draw();
}
function renderProposals() {
  const c = state.cx; const P = proposals(); const stale = c.result && c.key !== proposalKey(); const sel = selectedProposal();
  $('proposeBtn').disabled = !state.canal || c.inflight || !(canalReady() || sameCanal());
  $('proposeBtn').textContent = c.inflight ? 'Proposing…' : P ? 'Propose again' : 'Propose crossings';
  const d = P?.diagnosis;
  rows($('diagnosis'), d ? [['Roads cut by the new water', `${d.roadsCutByWater.edges} edge(s), ${d.roadsCutByWater.lengthM} m`], ['Dead ends at the new shore', String(d.deadEndsAtNewShore)], ['Land components (estimate)', `${d.components.before} → ${d.components.after}`], ['Bridges still valid', `${d.bridges.valid} of ${d.bridges.total}`], ['Overrides to reconcile', d.overrides.filter(o => o.needsReconciliation).map(o => o.id).join(', ') || 'none']] : stale ? [['Proposals', 'stale: the canal or the road changed — propose again']] : c.result && !c.result.valid ? [['Proposals', c.result.reasons.join('; ')]] : []);
  const list = $('proposals'); list.replaceChildren();
  if (P) {
    for (const k of P.candidates) { const b = document.createElement('button'); b.type = 'button'; b.className = `prop${sel?.id === k.id ? ' on' : ''}`; b.dataset.id = k.id; b.innerHTML = `<b>${k.id}</b> bridge ${k.spanM} m · +${k.addedRoadM} m road · detour −${k.detourSavedM ?? '—'} m · reach ${(k.reachableRoadM / 1000).toFixed(2)} km`; b.addEventListener('click', () => chooseProposal(k.id)); list.append(b); }
    if (!P.candidates.length) { const p = document.createElement('p'); p.className = 'hint'; p.textContent = `No legal crossing over K1 (${P.tried} positions tried): ${P.reasons.join('; ')}`; list.append(p); }
    const none = document.createElement('button'); none.type = 'button'; none.className = `prop${!edits()[SLOT] && state.cx.decision === 'none' ? ' on' : ''}`; none.dataset.id = 'none'; none.textContent = 'Keep K1 without a crossing'; none.addEventListener('click', () => chooseProposal('none')); list.append(none);
  }
}
function drawProposals() {
  const P = proposals(); if (!P || state.mode !== 'canal') return; const sel = selectedProposal();
  for (const k of P.candidates) {
    const on = sel?.id === k.id; ctx.save(); ctx.lineCap = 'round'; ctx.globalAlpha = on ? 1 : 0.75; ctx.setLineDash(on ? [] : [6, 4]);
    ctx.strokeStyle = COLOR.crossing; ctx.lineWidth = on ? 4 : 2.5; for (const c of k.connectors) { path(c); ctx.stroke(); }
    ctx.strokeStyle = on ? COLOR.select : COLOR.bridge; ctx.lineWidth = Math.max(4, 8 * scale); path([k.deck.a, k.deck.b]); ctx.stroke();
    const m = px(k.centre); ctx.setLineDash([]); ctx.fillStyle = on ? COLOR.select : '#fff'; ctx.strokeStyle = COLOR.crossing; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(m.x, m.y - 16, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = on ? '#fff' : COLOR.crossing; ctx.font = '700 10px Helvetica, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(k.id, m.x, m.y - 16); ctx.restore();
  }
}
// ---------- HYBRID-05 scenarios: save / restore / compare completed cities ----------
// A scenario is a COMPLETED, validated applied city (never a preview) kept with its Save State snapshot. Capturing one
// never changes the draft or the applied city; restoring one makes it the applied city again (Undo returns).
const LETTERS = ['A', 'B', 'C', 'D'];
const DIFF = { add: '#12a150', rem: '#d0312d', route: '#00a3a3', refRoute: '#5e5e60' };
const scenById = id => state.scen.list.find(s => s.id === id) ?? null;
const shownScenario = () => (state.mode === 'compare' ? scenById(state.scen.shown) : null);
function describeDesign(A) {
  const e = A.input.bridgeEdits ?? {}; const c2 = e.C2; const P = state.cx.result?.valid ? state.cx.result.candidates : [];
  const sameDraftAsProposals = state.cx.key === draftKey(A.input.controlPoints, A.input.preset, Object.fromEntries(Object.entries(e).filter(([, x]) => x.target !== 'K1')), A.input.canal ?? null);
  const prop = c2?.target === 'K1' && sameDraftAsProposals ? P.find(c => c.anchor.x === c2.anchor?.x && c.anchor.z === c2.anchor?.z) ?? null : null;
  const proposal = c2 ? { slot: 'C2', id: prop?.id ?? null, anchor: c2.anchor ?? null, target: c2.target ?? null, deck: A.bridges.find(b => b.id === 'C2')?.deck ?? null } : null;
  const others = Object.keys(e).filter(id => id !== 'C2'); const dn = normalizeDensity(A.input.density ?? []); const dUp = dn.filter(s => s.s > 0).length; const dDown = dn.length - dUp; const gn = normalizeDna(A.input.dna ?? []); const gM = gn.filter(x => x.s > 0).length; const gV = gn.length - gM; const ln = normalizeLandUse(A.input.landUse ?? []);
  const label = `${A.input.canal ? 'K1' : 'no canal'} · ${c2 ? `${prop?.id ?? 'C2'} crossing` : A.input.canal ? 'no crossing over K1' : 'no co-design crossing'}${others.length ? ` · ${others.join(', ')} edited` : ''}${dn.length ? ` · density ${dUp ? `+${dUp}` : ''}${dUp && dDown ? ' ' : ''}${dDown ? `−${dDown}` : ''}` : ''}${gn.length ? ` · DNA ${gM ? `M${gM}` : ''}${gM && gV ? ' ' : ''}${gV ? `V${gV}` : ''}` : ''}${ln.length ? ` · land use ${['R', 'M', 'W'].filter(p => ln.some(o => o.p === p)).map(p => `${p}${ln.filter(o => o.p === p).length}`).join(' ')}` : ''}`;
  return { label, proposal };
}
function addScenario(A, { id = null, label = null, proposal = null, imported = false } = {}) {
  const s = state.scen; const key = draftKey(A.input.controlPoints, A.input.preset, A.input.bridgeEdits ?? {}, A.input.canal ?? null, A.input.density ?? null, A.input.dna ?? null, A.input.landUse ?? null); const dup = s.list.find(x => x.key === key);
  if (dup) { setStatus(`This city is already saved as scenario ${dup.id} (${dup.label}).`); return dup; }
  const slot = id && !scenById(id) ? id : LETTERS.find(l => !scenById(l)); if (!slot) { setStatus(`At most ${LETTERS.length} scenarios: remove one first.`); return null; }
  const t0 = performance.now(); const d = label ? { label, proposal } : describeDesign(A); const route = landRoute(A.render);
  const snapshot = scenarioSnapshot(savedStateOf(A), A, { id: slot, label: d.label, proposal: d.proposal, route, win: state.win });
  const sc = { id: slot, key, label: d.label, proposal: d.proposal, result: A, route, snapshot, metrics: snapshot.scenario.finalMetrics, verified: null, imported, captureMs: Math.round(performance.now() - t0) };
  s.list.push(sc); s.list.sort((a, b) => a.id.localeCompare(b.id));
  s.shown = slot; if (!s.ref || s.ref === slot) s.ref = s.list.find(x => x.id !== slot)?.id ?? null;
  renderScenarios(); draw(); return sc;
}
function saveScenario() {
  if (!state.applied || state.busy) return null; const n = state.scen.list.length; const sc = addScenario(state.applied); if (!sc) return null;
  renderState(); if (state.scen.list.length > n) setStatus(`Scenario ${sc.id} saved (${sc.label}) · route O → D ${sc.route.reachable ? `${sc.route.networkM} m` : 'unreachable'} · ${sc.captureMs} ms`);
  return sc;
}
function restoreScenario(id) {
  const sc = scenById(id); if (!sc || state.busy) return false; const t0 = performance.now();
  if (state.applied && state.applied !== sc.result) state.previous = state.applied;
  state.applied = sc.result; state.appliedRegions = sc.result.regions ?? null;
  if (state.mode === 'compare') setMode('view');
  restoreDraftFrom(sc.result.input); renderPanels(); resize(); renderScenarios();
  setStatus(`Scenario ${sc.id} restored as the applied city (stored result, ${Math.round(performance.now() - t0)} ms). Undo returns to the previous city; Verify regenerates it.`); return true;
}
const removeScenario = id => { const s = state.scen; s.list = s.list.filter(x => x.id !== id); if (s.shown === id) s.shown = s.list[0]?.id ?? null; if (s.ref === id || s.ref === s.shown) s.ref = s.list.find(x => x.id !== s.shown)?.id ?? null; state.scen.diffs.clear(); if (!s.list.length && state.mode === 'compare') setMode('view'); renderScenarios(); draw(); };
function verifyScenario(id) {
  const sc = scenById(id); if (!sc) return; const i = sc.result.input; sc.verified = { pending: true, sentAt: performance.now() }; renderScenarios();
  worker.postMessage({ type: 'regenerate', id: ++state.scen.reqId, scenario: id, input: { controlPoints: i.controlPoints, preset: i.preset, refine: i.refine, exactWater: i.exactWater, bridgeEdits: i.bridgeEdits, canal: i.canal, density: i.density ?? null, dna: i.dna ?? null, landUse: i.landUse ?? null } });
}
function onRegenerated(data) {
  const sc = scenById(data.scenario); if (!sc) return; const S = sc.snapshot.scenario;
  const same = data.valid && JSON.stringify(data.signatures) === JSON.stringify(S.signatures) && data.geometryHash === S.geometryHash;
  sc.verified = { pending: false, same, ms: data.ms, roundTrip: Math.round(performance.now() - (sc.verified?.sentAt ?? performance.now())), signatures: data.signatures, geometryHash: data.geometryHash };
  setStatus(same ? `Scenario ${sc.id} regenerated from its saved input: identical city (signatures and geometry hash ${data.geometryHash}).` : `Scenario ${sc.id} regenerated: DIFFERENT result (${data.valid ? 'signatures differ' : data.reasons.join('; ')}).`);
  renderScenarios();
}
function exportScenario(id) {
  const sc = scenById(id); if (!sc) return null; const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(sc.snapshot, null, 2)], { type: 'application/json' })); a.download = `hybrid-scenario-${sc.id}-${sc.snapshot.worldSeed}.json`; a.click(); URL.revokeObjectURL(a.href); return sc.snapshot;
}
// Load State of a scenario file: after Apply, the regenerated city is compared with the saved signatures and geometry hash.
function checkExpected() {
  const x = state.scen.expect; const A = state.applied; if (!x || !A || appliedKey() !== x.key) return; state.scen.expect = null;
  const same = JSON.stringify(A.signatures) === JSON.stringify(x.signatures) && geometryHash(A.render) === x.geometryHash; const versionChanged = Boolean(x.version) && x.version !== A.input.version; state.scen.lastLoad = { id: x.id, same, versionChanged };
  if (same || versionChanged) addScenario(A, { id: x.id, label: x.label, proposal: x.proposal, imported: true });
  if (!same && versionChanged) { setStatus(`Loaded scenario ${x.id} was saved with an older generator (${x.version.includes('parcel identity') ? 'other parcel identity' : 'HYBRID-05: exact-shape parcel identity'}); regenerated with the current generator (HYBRID-05.1 parcel identity): same design input, new documented baseline; kept as scenario.`); return; }
  setStatus(same ? `Loaded scenario ${x.id} reproduced exactly (signatures and geometry hash ${x.geometryHash}); kept as scenario.` : `Loaded scenario ${x.id}: the regenerated city DIFFERS from the saved one (signatures or geometry).`);
}
function diffFor(ref, cur) { const k = `${ref.id}>${cur.id}`; const m = state.scen.diffs; if (!m.has(k) || m.get(k).ref !== ref || m.get(k).cur !== cur) m.set(k, { ref, cur, d: geometryDiff(ref.result, cur.result, state.win) }); return m.get(k).d; }
const compareStats = () => { const s = state.scen; const cur = scenById(s.shown); const ref = scenById(s.ref); return cur && ref && ref !== cur ? diffSummary(diffFor(ref, cur)) : null; };
// cheap (called from refreshButtons, also while dragging): only the two buttons
function refreshScenarioButtons() {
  const s = state.scen; const k = state.applied ? appliedKey() : null; const saved = k ? s.list.find(x => x.key === k) : null;
  $('scSave').disabled = !state.applied || state.busy || Boolean(saved) || s.list.length >= LETTERS.length; $('scSave').textContent = saved ? `Saved as ${saved.id}` : 'Save scenario';
}
function renderScenarios() {
  const s = state.scen; const n = s.list.length; const st = $('scState'); st.textContent = n ? `${n} saved` : ''; st.className = `pill ${n ? 'ok' : ''}`;
  refreshScenarioButtons();
  $('scCompare').disabled = !n; $('scCompare').textContent = state.mode === 'compare' ? 'Back to View' : 'Compare';
  const list = $('scList'); list.replaceChildren();
  for (const sc of s.list) {
    const row = document.createElement('div'); row.className = `sc${s.shown === sc.id && state.mode === 'compare' ? ' on' : ''}`; row.dataset.id = sc.id; const r = sc.route; const v = sc.verified;
    row.innerHTML = `<b class="id">${sc.id}</b><span>${sc.label}</span><span class="tools"><button type="button" data-a="restore">Restore</button><button type="button" data-a="verify">${v?.pending ? '…' : 'Verify'}</button><button type="button" data-a="export">Export</button><button type="button" data-a="remove" aria-label="Remove">×</button></span><span class="meta">route O → D ${r.reachable ? `${r.networkM} m` : 'unreachable'} · ${sc.metrics.bridges.cell} bridges · ${sc.metrics.buildings.study} buildings${v && !v.pending ? (v.same ? ' · regenerated: identical' : ' · regenerated: DIFFERENT') : ''}${sc.imported ? ' · loaded from file' : ''}</span>`;
    row.querySelectorAll('button').forEach(b => b.addEventListener('click', () => ({ restore: restoreScenario, verify: verifyScenario, export: exportScenario, remove: removeScenario })[b.dataset.a](sc.id)));
    list.append(row);
  }
  $('scControls').hidden = state.mode !== 'compare';
  const seg = (el, ids, cur, on) => { el.replaceChildren(...ids.map(id => { const b = document.createElement('button'); b.type = 'button'; b.textContent = id ?? 'none'; b.setAttribute('aria-pressed', String(cur === id)); b.addEventListener('click', () => on(id)); return b; })); };
  seg($('scShow'), s.list.map(x => x.id), s.shown, id => showScenario(id)); seg($('scRef'), [null, ...s.list.map(x => x.id)], s.ref, id => setReference(id));
  for (const [b, v] of [['scFrameStudy', 'study'], ['scFrameCell', 'cell']]) $(b).setAttribute('aria-pressed', String(s.frame === v));
  const ds = state.mode === 'compare' ? compareStats() : null; const cur = scenById(s.shown);
  rows($('scDiff'), !ds ? [['Reference', s.ref && s.ref === s.shown ? 'same scenario' : 'none: choose one above']] : [
    ['Compared', `${s.shown} against ${s.ref}`],
    ['Bridges (stable id)', [...ds.bridges.added.map(i => `+${i}`), ...ds.bridges.removed.map(i => `−${i}`), ...ds.bridges.moved.map(m => `${m.id} moved ${m.shiftM} m`)].join(', ') || 'none'],
    ['Road added / removed (study)', `${ds.roadM.added.study} / ${ds.roadM.removed.study} m`], ['Bridge deck added / removed', `${ds.bridgeDeckM.added.study} / ${ds.bridgeDeckM.removed.study} m`],
    ['Blocks changed (cell)', `+${ds.blocks.added.cell} / −${ds.blocks.removed.cell} · new or split ${ds.blocks.added['new or split outline']} · same id ${ds.blocks.added['reshaped, same id'] + ds.blocks.added.perturbed}${ds.blocks.added['re-identified'] ? ` · re-identified ${ds.blocks.added['re-identified']}` : ''}`],
    ['Parcels changed (study / cell)', `+${ds.parcels.added.study} −${ds.parcels.removed.study} / +${ds.parcels.added.cell} −${ds.parcels.removed.cell}`],
    ['Buildings changed (study / cell)', `+${ds.buildings.added.study} −${ds.buildings.removed.study} / +${ds.buildings.added.cell} −${ds.buildings.removed.cell}`], ['Buildings with a new height only (study / cell)', `${ds.buildings.heightChanged?.study ?? 0} / ${ds.buildings.heightChanged?.cell ?? 0}`],
    ['Changed parcels with a spatial cause', `${ds.attribution.parcels.removed.total - ds.attribution.parcels.removed.unexplained + ds.attribution.parcels.added.total - ds.attribution.parcels.added.unexplained} of ${ds.attribution.parcels.removed.total + ds.attribution.parcels.added.total} (unexplained re-layout: ${ds.attribution.parcels.removed.unexplained + ds.attribution.parcels.added.unexplained}, ${ds.attribution.parcels.removed.unexplainedAreaM2} m²)`],
    ['Identity-only / perturbed ≤ 5 cm parcels', `${ds.attribution.parcels.identityOnly ?? '—'} / ${ds.parcels.perturbedWithin5cm ?? 0}`],
    ['Same access places', (() => { const a = scenById(s.ref).route; const b = cur.route; const q = sameAccess(a, b); return q.same ? 'yes (same O / D, snapped points identical)' : `no (O shift ${q.originShiftM} m, D shift ${q.destinationShiftM} m)`; })()],
  ]);
  // final metrics, one column per scenario (boundaries in the row labels)
  const cols = s.list; const T = $('scMetrics');
  if (!cols.length) { T.innerHTML = ''; return; }
  const f = (label, g) => `<tr><th>${label}</th>${cols.map(c => `<td>${g(c.metrics, c)}</td>`).join('')}</tr>`; const km = v => v.toLocaleString('en-US');
  const rt = c => c.route;
  T.innerHTML = `<tr><th>Final metrics</th>${cols.map(c => `<th>${c.id}</th>`).join('')}</tr>`
    + f('Water area, study (m²)', m => km(m.waterAreaM2.study)) + f('Land roads, study / cell (m)', m => `${km(m.landRoadM.study)} / ${km(m.landRoadM.cell)}`) + f('Land components, cell', m => m.landComponents.cell)
    + f('Bridges, cell / study', m => `${m.bridges.cell} / ${m.bridges.study}`) + f('Blocks, cell', m => m.blocks.cell) + f('Parcels, study / cell', m => `${m.parcels.study} / ${m.parcels.cell}`) + f('Buildings, study / cell', m => `${m.buildings.study} / ${m.buildings.cell}`)
    + f('Route O → D on the network (m)', (m, c) => (rt(c).reachable ? rt(c).networkM : 'unreachable')) + f('Access offsets O / D (m)', (m, c) => (rt(c).reachable ? `${rt(c).accessOffsetM.origin} / ${rt(c).accessOffsetM.destination}` : '—')) + f('Complete route incl. offsets (m)', (m, c) => (rt(c).reachable ? rt(c).completeM : '—'))
    + f('Straight line O–D / snapped points (m)', (m, c) => (rt(c).reachable ? `${rt(c).straightM} / ${rt(c).snappedStraightM}` : '—')) + f('Network detour ratio (network ÷ snapped straight)', (m, c) => (rt(c).reachable ? rt(c).detourRatio : '—')) + f('Door-to-door ratio (complete ÷ O–D straight)', (m, c) => (rt(c).reachable ? rt(c).completeRatio : '—')) + f('Bridges on the route', (m, c) => (rt(c).reachable ? rt(c).bridgesUsed.join(', ') || 'none' : '—'))
    + f('Road / water conflicts, cell', m => (m.conflicts.exact ? m.conflicts.exact.roadSamplesInWater + m.conflicts.planningGrid.roadsCrossingCanals : 'n/a')) + f('Building / water conflicts, cell', m => (m.conflicts.exact ? m.conflicts.exact.buildingsInWater : 'n/a'))
    + f('Density strokes (denser / sparser)', (m, c) => { const d = normalizeDensity(c.result.input.density ?? []); return d.length ? `${d.filter(s => s.s > 0).length} / ${d.filter(s => s.s < 0).length}` : 'none'; }) + f('Building footprint / floor area, cell (m²)', (m, c) => { const d = densityMetrics(c.result.render); return `${d.footprintM2.toLocaleString('en-US')} / ${d.floorAreaM2.toLocaleString('en-US')}`; })
    + f('Urban DNA strokes (toward Manhattan / Venice)', (m, c) => { const d = normalizeDna(c.result.input.dna ?? []); return d.length ? `${d.filter(x => x.s > 0).length} / ${d.filter(x => x.s < 0).length}` : 'none'; }) + f('Mean storey height / median footprint aspect, cell', (m, c) => { const g = morphOf(c.result); return `${g.meanStoreyM} m / ${g.aspect.median}`; })
    + f('Land use overrides R / M / W (applied)', (m, c) => { const g = c.result.validity?.geometry?.landUse; return g ? `${g.programs.R ?? 0} / ${g.programs.M ?? 0} / ${g.programs.W ?? 0}${g.conflicts.length ? ` · ${g.conflicts.length} conflicts` : ''}` : 'none'; }) + f('Open commons, cell (m², connected)', (m, c) => { const o = c.result.render.openSpaces ?? []; return o.length ? `${o.reduce((s, x) => s + x.areaM2, 0)} (${o.filter(x => x.access.connected).reduce((s, x) => s + x.areaM2, 0)})` : 'none'; })
    + f('Buildings signature', (m, c) => c.snapshot.scenario.signatures.buildings);
}
function showScenario(id) { if (!scenById(id)) return; const t0 = performance.now(); const before = shownScenario()?.result.regions?.canal ?? null; state.scen.shown = id; if (state.scen.ref === id) state.scen.ref = null; const sc = scenById(id); if (state.mode === 'compare' && JSON.stringify(before) !== JSON.stringify(sc.result.regions?.canal ?? null)) resize(); renderScenarios(); draw(); state.timing.switchMs.push(+(performance.now() - t0).toFixed(1)); }
function setReference(id) { state.scen.ref = id && id !== state.scen.shown ? id : null; renderScenarios(); draw(); }
// Compare map: the shown scenario's city (same camera for every scenario), then its differences against the reference.
function drawCompareCity() { const sc = shownScenario(); if (sc) drawCity(sc.result); }
function drawCompareOverlays() {
  const s = state.scen; const sc = shownScenario(); if (!sc) return; const ref = scenById(s.ref); const d = ref && ref !== sc ? diffFor(ref, sc) : null; const L = s.show;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (d && L.lots) {
    ctx.lineWidth = 1.2;
    ctx.fillStyle = 'rgba(18,161,80,.38)'; for (const p of d.buildings.added) { poly(p); ctx.fill(); }
    ctx.strokeStyle = DIFF.rem; for (const p of d.buildings.removed) { poly(p); ctx.stroke(); }
    ctx.strokeStyle = '#e0851c'; ctx.lineWidth = 1.6; for (const b of d.buildings.heightChanged ?? []) { poly(b.polygon); ctx.stroke(); } ctx.lineWidth = 1.2; // HYBRID-06: same footprint, new height
    ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
    // HYBRID-05.1: a block that kept its id and moved ≤ 0.1 m ("perturbed") is not a change: thin grey dots only
    for (const b of d.blocks.removed) { if (b.kind === 'perturbed') continue; ctx.strokeStyle = DIFF.rem; poly(b.polygon); ctx.stroke(); }
    for (const b of d.blocks.added) { if (b.kind === 'perturbed') { ctx.save(); ctx.setLineDash([1, 4]); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(94,94,96,.7)'; poly(b.polygon); ctx.stroke(); ctx.restore(); continue; } ctx.strokeStyle = DIFF.add; poly(b.polygon); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  if (d && L.diff) {
    for (const k of ['road', 'bridge']) {
      ctx.strokeStyle = DIFF.rem; ctx.setLineDash([6, 4]); ctx.lineWidth = k === 'bridge' ? 6 : 4; for (const p of d[k].removed.pieces) { path(p.points); ctx.stroke(); }
      ctx.setLineDash([]); ctx.strokeStyle = DIFF.add; ctx.lineWidth = k === 'bridge' ? 7 : 5; for (const p of d[k].added.pieces) { path(p.points); ctx.stroke(); }
    }
    ctx.font = '700 11px Helvetica, Arial';
    for (const [list, sign, col] of [[d.bridgesById.added, '+', DIFF.add], [d.bridgesById.removed, '−', DIFF.rem]]) for (const b of list) { const m = px({ x: (b.deck.a.x + b.deck.b.x) / 2, z: (b.deck.a.z + b.deck.b.z) / 2 }); ctx.fillStyle = col; ctx.fillText(`${sign}${b.id}`, m.x + 9, m.y - 8); }
    for (const mv of d.bridgesById.moved) { const b = sc.result.bridges.find(x => x.id === mv.id); if (!b?.deck) continue; const m = px({ x: (b.deck.a.x + b.deck.b.x) / 2, z: (b.deck.a.z + b.deck.b.z) / 2 }); ctx.fillStyle = DIFF.add; ctx.fillText(`${mv.id} moved ${mv.shiftM} m`, m.x + 9, m.y - 8); }
  }
  if (L.route) {
    if (ref && ref !== sc && ref.route.reachable) { ctx.setLineDash([3, 5]); ctx.strokeStyle = DIFF.refRoute; ctx.lineWidth = 3; path(ref.route.points); ctx.stroke(); ctx.setLineDash([]); }
    if (sc.route.reachable) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; path(sc.route.points); ctx.stroke(); ctx.strokeStyle = DIFF.route; ctx.lineWidth = 4; path(sc.route.points); ctx.stroke(); }
    for (const [k, a] of SCENARIO_RULES.access.entries()) {
      const sn = k ? sc.route.snapped.destination : sc.route.snapped.origin; const q = px(a);
      if (sn) { const t = px(sn.point); ctx.setLineDash([2, 3]); ctx.strokeStyle = '#24252a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = DIFF.route; ctx.beginPath(); ctx.arc(t.x, t.y, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#24252a'; ctx.fillRect(q.x - 8, q.y - 8, 16, 16); ctx.fillStyle = '#fff'; ctx.font = '700 11px Helvetica, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a.id, q.x, q.y + 0.5); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
  }
  // caption + legend (top left of the frame)
  const r = sc.route; const lines = [`Scenario ${sc.id} · ${sc.label}`, r.reachable ? `Route O → D ${r.networkM} m on the network (+ ${r.accessOffsetM.origin} / ${r.accessOffsetM.destination} m access) · ×${r.detourRatio} snap-to-snap straight (${r.snappedStraightM} m), ×${r.completeRatio} door to door (O–D ${r.straightM} m) · bridges ${r.bridgesUsed.join(', ') || 'none'}` : `Route O → D: ${r.reason}`, ...(ref && ref !== sc ? [`Differences against ${ref.id}: green = only in ${sc.id}, red = only in ${ref.id}, amber = new height; grey dashed = route in ${ref.id}${ref.route.reachable ? ` (${ref.route.networkM} m)` : ''}`] : [state.pres?.active ? 'Committed generated city (no comparison overlay)' : 'No reference: choose one under "Differences against"'])];
  ctx.font = '600 12px Helvetica, Arial'; const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16; ctx.fillStyle = 'rgba(247,245,240,.93)'; ctx.fillRect(8, 8, w, 18 * lines.length + 8); ctx.fillStyle = '#24252a'; lines.forEach((l, i) => { ctx.font = `${i ? 400 : 700} 12px Helvetica, Arial`; ctx.fillText(l, 16, 24 + i * 18); });
  ctx.restore();
}
// ---------- HYBRID-06 Edit Density: paint world-space density strokes; preview is drawn only; Apply regenerates ----------
// The draft holds the strokes (state.density); painting never regenerates anything. Increase / Decrease add a stroke at the
// pointer (and every half radius while dragging); Reset to Procedural removes the strokes under the brush.
const densityNorm = () => normalizeDensity(state.density);
const sameDensity = () => JSON.stringify(densityNorm()) === JSON.stringify(normalizeDensity(state.applied?.input.density ?? []));
function paintDensity(p) {
  const b = state.dbrush; const t0 = performance.now();
  if (b.mode === 'reset') state.density = eraseStrokes(densityNorm(), { x: p.x, z: p.z, r: b.r });
  else state.density = addStroke(densityNorm(), { x: p.x, z: p.z, r: b.r, s: (b.mode === 'up' ? 1 : -1) * b.s });
  state.dbrush.last = { x: p.x, z: p.z }; state.timing.densityPaint.push(+(performance.now() - t0).toFixed(2));
}
// Lightweight preview: lots of the APPLIED city whose centroid lies in the draft field, by sign (no generation).
function densityPreview() {
  const A = state.applied; const st = densityNorm(); if (!A) return { strokes: st.length, lots: 0, up: 0, down: 0 };
  const key = JSON.stringify([st, A.signatures?.parcels]); if (state.dprev?.key === key) return state.dprev.value;
  let up = 0; let down = 0; const lots = [];
  for (const p of A.render.parcels) { const c = { x: p.polygon.reduce((s, q) => s + q.x, 0) / p.polygon.length, z: p.polygon.reduce((s, q) => s + q.z, 0) / p.polygon.length }; const d = st.length ? densityAt(st, c.x, c.z) : 0; if (!d) continue; lots.push({ polygon: p.polygon, d }); if (d > 0) up += 1; else down += 1; }
  const value = { strokes: st.length, lots: up + down, up, down, polys: lots }; state.dprev = { key, value }; return value;
}
function drawDensity() {
  if (state.mode !== 'density' && sameDensity()) return; const st = densityNorm(); const pv = densityPreview();
  ctx.save();
  for (const l of pv.polys ?? []) { poly(l.polygon); ctx.fillStyle = l.d > 0 ? `rgba(18,161,80,${0.15 + 0.35 * l.d})` : `rgba(208,49,45,${0.15 + 0.35 * -l.d})`; ctx.fill(); }
  for (const s of st) { const c = px(s); ctx.beginPath(); ctx.arc(c.x, c.y, s.r * scale, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.strokeStyle = s.s > 0 ? 'rgba(18,161,80,.8)' : 'rgba(208,49,45,.8)'; ctx.stroke(); }
  ctx.setLineDash([]);
  if (state.mode === 'density' && state.dbrush.hover) { const c = px(state.dbrush.hover); ctx.beginPath(); ctx.arc(c.x, c.y, state.dbrush.r * scale, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = state.dbrush.mode === 'up' ? '#12a150' : state.dbrush.mode === 'down' ? '#d0312d' : '#24252a'; ctx.stroke(); }
  ctx.restore();
}
function renderDensity() {
  const st = densityNorm(); const pv = densityPreview(); const changed = !sameDensity(); const el = $('densityState');
  el.textContent = changed ? 'Draft · press Apply' : st.length ? 'Applied' : 'Procedural'; el.className = `pill ${changed ? 'ok' : 'same'}`;
  for (const [id, m] of [['dUp', 'up'], ['dDown', 'down'], ['dReset', 'reset']]) $(id).setAttribute('aria-pressed', String(state.dbrush.mode === m));
  $('dRadiusV').textContent = `${state.dbrush.r} m`; $('dStrengthV').textContent = state.dbrush.s.toFixed(2);
  const dm = state.applied?.validity?.geometry?.density ?? null;
  rows($('densityInfo'), [['Strokes (draft / applied)', `${st.length} / ${normalizeDensity(state.applied?.input.density ?? []).length}`], ['Lots under the draft field', `${pv.lots} (denser ${pv.up}, sparser ${pv.down})`], ['Response on Apply', 'occupancy, footprint depth and floors of the City DNA rule; sparser also widens the lots'], ...(dm ? [['Last Apply', dm.reusedUrban ? 'blocks reused, lots + buildings regenerated' : 'full generation']] : [])]);
  $('dClear').disabled = !st.length;
}
// ---------- HYBRID-07 Edit DNA: paint world-space Urban DNA strokes (toward Manhattan / Venice); preview only; Apply regenerates ----------
// Same brush as Edit Density (stroke list, smooth bump, half-radius spacing while dragging, eraser); a different design field.
const morphCache = new WeakMap(); // HYBRID-07: morphology metrics once per stored result (scenario switching stays cheap)
const morphOf = r => { if (!morphCache.has(r)) morphCache.set(r, morphologyMetrics(r.render)); return morphCache.get(r); };
const dnaNorm = () => normalizeDna(state.dna);
const sameDna = () => JSON.stringify(dnaNorm()) === JSON.stringify(normalizeDna(state.applied?.input.dna ?? []));
function paintDna(p) {
  const b = state.gbrush; const t0 = performance.now();
  if (b.mode === 'reset') state.dna = eraseDnaStrokes(dnaNorm(), { x: p.x, z: p.z, r: b.r });
  else state.dna = addDnaStroke(dnaNorm(), { x: p.x, z: p.z, r: b.r, s: (b.mode === 'man' ? 1 : -1) * b.s, t: b.t });
  state.gbrush.last = { x: p.x, z: p.z }; state.timing.dnaPaint.push(+(performance.now() - t0).toFixed(2));
}
// Lightweight preview: lots of the APPLIED city whose building or lot weight differs from the baseline under the draft field.
function dnaPreview() {
  const A = state.applied; const st = dnaNorm(); if (!A) return { strokes: st.length, lots: 0, man: 0, ven: 0, mixed: 0 };
  const key = JSON.stringify([st, A.signatures?.parcels]); if (state.gprev?.key === key) return state.gprev.value;
  let man = 0; let ven = 0; let mixed = 0; const lots = [];
  if (st.length) for (const p of A.render.parcels) { const c = { x: p.polygon.reduce((s, q) => s + q.x, 0) / p.polygon.length, z: p.polygon.reduce((s, q) => s + q.z, 0) / p.polygon.length }; const b = p.zone === 'manhattan' ? 1 : 0; const w = buildingWeight(st, b, c.x, c.z); const l = lotWeight(st, c.x, c.z); if (w === b && l === 0) continue; lots.push({ polygon: p.polygon, w }); if (w >= 1) man += 1; else if (w <= 0) ven += 1; else mixed += 1; }
  const value = { strokes: st.length, lots: lots.length, man, ven, mixed, polys: lots }; state.gprev = { key, value }; return value;
}
function drawDna() {
  if (state.mode !== 'dna' && sameDna()) return; const st = dnaNorm(); const pv = dnaPreview();
  ctx.save();
  const mix = w => `rgba(${Math.round(224 + (47 - 224) * w)},${Math.round(133 + (95 - 133) * w)},${Math.round(28 + (191 - 28) * w)},0.45)`;
  for (const l of pv.polys ?? []) { poly(l.polygon); ctx.fillStyle = mix(l.w); ctx.fill(); }
  for (const s of st) { const c = px(s); ctx.beginPath(); ctx.arc(c.x, c.y, s.r * scale, 0, Math.PI * 2); ctx.lineWidth = 1.2; ctx.setLineDash(s.t === 'a' ? [4, 3] : s.t === 'b' ? [1.5, 3] : [8, 3]); ctx.strokeStyle = s.s > 0 ? 'rgba(47,95,191,.85)' : 'rgba(224,133,28,.9)'; ctx.stroke(); }
  ctx.setLineDash([]);
  if (state.mode === 'dna' && state.gbrush.hover) { const c = px(state.gbrush.hover); ctx.beginPath(); ctx.arc(c.x, c.y, state.gbrush.r * scale, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = state.gbrush.mode === 'man' ? '#2f5fbf' : state.gbrush.mode === 'ven' ? '#e0851c' : '#24252a'; ctx.stroke(); }
  ctx.restore();
}
function renderDna() {
  const st = dnaNorm(); const pv = dnaPreview(); const changed = !sameDna(); const el = $('dnaState');
  el.textContent = changed ? 'Draft · press Apply' : st.length ? 'Applied' : 'Baseline'; el.className = `pill ${changed ? 'ok' : 'same'}`;
  for (const [id, m] of [['gMan', 'man'], ['gVen', 'ven'], ['gReset', 'reset']]) $(id).setAttribute('aria-pressed', String(state.gbrush.mode === m));
  $('gRadiusV').textContent = `${state.gbrush.r} m`; $('gStrengthV').textContent = state.gbrush.s.toFixed(2); $('gTrait').value = state.gbrush.t;
  const gm = state.applied?.validity?.geometry?.dna ?? null;
  rows($('dnaInfo'), [['Strokes (draft / applied)', `${st.length} / ${normalizeDna(state.applied?.input.dna ?? []).length}`], ['Lots whose rule changes in the draft', `${pv.lots} (Manhattan ${pv.man}, Venice ${pv.ven}, mixed ${pv.mixed})`], ['Response on Apply', 'buildings: occupancy, footprint depth, floors, storey height, height weights; lots: frontage, regularity, depth, minimum size'], ['Combination', 'DNA rule first, then the density field scales it'], ...(gm ? [['Last Apply', gm.lotsReused ? 'blocks + lots reused, buildings regenerated' : gm.reusedUrban ? 'blocks reused, lots + buildings regenerated' : 'full generation']] : [])]);
  $('gClear').disabled = !st.length;
}
// ---------- HYBRID-08 Edit Land Use: click real lots to select them, assign a program; preview only; Apply regenerates ----------
// The draft holds the overrides (state.landUse: { id, p, anchor }); the selection (state.lsel) is UI only. No brush: lots are
// picked one by one on the map (click toggles).
const PROGRAM_COLOR = { R: 'rgba(214,160,52,', M: 'rgba(142,68,173,', W: 'rgba(46,158,91,' };
const landNorm = () => normalizeLandUse(state.landUse);
const sameLand = () => JSON.stringify(landNorm()) === JSON.stringify(normalizeLandUse(state.applied?.input.landUse ?? []));
function lotAt(w) { const A = state.applied; if (!A) return null; return A.render.parcels.find(p => luInside(p.polygon, w.x, w.z)) ?? null; }
function pickLot(w) { const t0 = performance.now(); const lot = lotAt(w); if (!lot) return null; if (state.lsel.has(lot.id)) state.lsel.delete(lot.id); else state.lsel.add(lot.id); state.timing.landPick.push(+(performance.now() - t0).toFixed(2)); return lot.id; }
const selectedLots = () => (state.applied ? state.applied.render.parcels.filter(p => state.lsel.has(p.id)) : []);
function assignSelected(p) { const lots = selectedLots(); if (!lots.length) return; state.landUse = p ? assignProgram(landNorm(), lots, p) : restoreProcedural(landNorm(), lots.map(l => l.id)); renderLand(); refreshButtons(); draw(); }
function drawLand() {
  if (state.mode !== 'land' && sameLand()) return; const A = state.applied; if (!A) return;
  const draft = new Map(landNorm().map(o => [o.id, o.p])); const applied = new Map(normalizeLandUse(A.input.landUse ?? []).map(o => [o.id, o.p]));
  ctx.save();
  for (const lot of A.render.parcels) {
    const d = draft.get(lot.id); const a = applied.get(lot.id); const sel = state.lsel.has(lot.id);
    if (d && d !== a) { poly(lot.polygon); ctx.fillStyle = `${PROGRAM_COLOR[d]}0.45)`; ctx.fill(); }
    if (!d && a) { poly(lot.polygon); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(36,37,42,.8)'; ctx.stroke(); ctx.setLineDash([]); } // restored to procedural in the draft
    if (sel) { poly(lot.polygon); ctx.lineWidth = 2.5; ctx.strokeStyle = '#00a3a3'; ctx.stroke(); }
  }
  ctx.restore();
}
function renderLand() {
  const d = landNorm(); const changed = !sameLand(); const el = $('landState');
  el.textContent = changed ? 'Draft · press Apply' : d.length ? 'Applied' : 'Procedural'; el.className = `pill ${changed ? 'ok' : 'same'}`;
  const cnt = l => ['R', 'M', 'W'].map(p => l.filter(o => o.p === p).length).join(' / ');
  const g = state.applied?.validity?.geometry?.landUse ?? null; const m = state.applied && state.lsel.size ? landUseMetrics(state.applied.render, [...state.lsel]) : null;
  rows($('landInfo'), [['Selected lots', `${state.lsel.size}${m ? ` · ${m.lotAreaM2.toLocaleString('en-US')} m²` : ''}`], ['Overrides R / M / W (draft)', cnt(d)], ['Overrides R / M / W (applied)', cnt(normalizeLandUse(state.applied?.input.landUse ?? []))],
    ...(m ? [['Selection: buildings / coverage', `${m.buildings} / ${m.siteCoverage}`], ['Selection: open commons (connected)', `${m.commons.areaM2} m² (${m.commons.connectedAreaM2} m²)`], ['Selection: mixed-use active frontage', `${m.mixedUse.activeFrontageM} of ${m.mixedUse.lotFrontageM} m`]] : []),
    ...(g ? [['Last Apply: applied / by anchor / conflicts', `${g.applied} / ${g.byAnchor.length} / ${g.conflicts.length}`]] : []), ...(g?.conflicts?.length ? [['Conflict', g.conflicts.slice(0, 2).map(c => `${c.program} ${c.id.slice(0, 14)}…: ${c.reason}`).join('; ')]] : [])]);
  const has = state.lsel.size > 0; for (const id of ['luR', 'luM', 'luW', 'luRestore', 'luDeselect']) $(id).disabled = !has; $('luClear').disabled = !d.length;
}
// ---------- HYBRID-09 Integrated workspace: state feedback, consequences of the last Apply, guided demonstration ----------
// Draft vs committed per design dimension (the same pieces the generator reads); "committed" = the applied, generated city.
function draftDims() {
  const A = state.applied; if (!A) return [];
  const i = A.input; const e = edits(); const ea = normalizeEdits(i.bridgeEdits ?? {}); const J = JSON.stringify;
  const dims = [];
  if (J([state.points.map(p => [Math.round(p.x), Math.round(p.z)]), state.preset, e.M1 ?? null]) !== J([i.controlPoints.map(p => [p.x, p.z]), i.preset, ea.M1 ?? null])) dims.push('roads');
  if (J(Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'M1'))) !== J(Object.fromEntries(Object.entries(ea).filter(([k]) => k !== 'M1')))) dims.push('bridges');
  if (!sameCanal()) dims.push('canal'); if (!sameDensity()) dims.push('density'); if (!sameDna()) dims.push('DNA'); if (!sameLand()) dims.push('land use');
  return dims;
}
function previewState() {
  if (state.busy) return { kind: 'generating', text: 'Generating the city in the worker…' };
  const dims = draftDims(); if (!dims.length) return { kind: 'committed', text: 'You are looking at the generated city (no unapplied edits).' };
  const routeBad = state.preview && !state.preview.valid; const bridgeBad = state.bp.result && !state.bp.result.valid && state.bp.key === bridgeKey(); const canalBad = state.canal && state.cp.key === canalPreviewKey() && state.cp.result && !state.cp.result.valid;
  if (routeBad || bridgeBad || canalBad) return { kind: 'invalid', dims, text: `Draft (${dims.join(', ')}) is INVALID: ${[routeBad ? 'main road' : null, bridgeBad ? 'bridge' : null, canalBad ? 'canal' : null].filter(Boolean).join(', ')} rejected; Apply is disabled, the generated city is unchanged.` };
  const pending = $('apply').disabled; return { kind: pending ? 'checking' : 'draft', dims, text: pending ? `Draft (${dims.join(', ')}) is being validated…` : `Unapplied draft: ${dims.join(', ')}. The map shows a preview over the generated city; press Apply to generate it.` };
}
function renderState() {
  const el = $('stState'); if (!el || !state.applied) return; const pv = previewState(); state.ui.preview = pv;
  const key = appliedKey(); const sc = state.scen.list.find(x => x.key === key);
  const chips = [['City', state.busy ? 'generating' : 'generated', state.busy ? 'busy' : 'ok'], ['Draft', pv.kind === 'committed' ? 'none' : pv.kind === 'generating' ? '—' : pv.kind, pv.kind === 'invalid' ? 'bad' : pv.kind === 'committed' ? 'same' : 'draft'], ['Scenario', sc ? `saved as ${sc.id}` : 'not saved', sc ? 'ok' : 'draft']];
  el.replaceChildren(...chips.map(([k, v, c]) => { const s = document.createElement('span'); s.className = `chip ${c}`; s.textContent = `${k}: ${v}`; return s; }));
  $('stText').textContent = pv.text; $('stText').className = `hint st-${pv.kind}`;
  state.ui.scenario = sc?.id ?? null;
}
// Map badge: always say what the map shows (generated city, preview, generating, invalid).
function drawBadge() {
  const pv = state.ui.preview ?? previewState(); if (state.mode === 'compare') return;
  const label = pv.kind === 'generating' ? 'GENERATING…' : pv.kind === 'invalid' ? 'INVALID DRAFT · not generated' : pv.kind === 'committed' ? 'GENERATED CITY' : 'DRAFT PREVIEW · not generated';
  const color = pv.kind === 'invalid' ? '#d0312d' : pv.kind === 'committed' ? '#2e7d4f' : pv.kind === 'generating' ? '#5e5e60' : '#b26a00';
  ctx.save(); ctx.font = '700 12px Helvetica, Arial'; const w = ctx.measureText(label).width + 18; ctx.fillStyle = color; ctx.fillRect(size - w - 10, 10, w, 24); ctx.fillStyle = '#fff'; ctx.fillText(label, size - w - 1, 26);
  if (pv.kind === 'draft' || pv.kind === 'invalid') { ctx.setLineDash([8, 6]); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.strokeRect(1.5, 1.5, size - 3, size - 3); }
  ctx.restore();
}
// Consequences of the last committed intervention (previous applied city → applied city), computed once per Apply / Undo.
// HYBRID-12: computed in a dedicated worker (consequencesWorker.js), so the main thread and the generation worker's previews are
// never blocked by it. Each applied city is sent there once (trimmed); the panel shows "measuring…" until the reply.
const cworker = new Worker(new URL('./consequencesWorker.js', import.meta.url), { type: 'module' });
let cidSeq = 0; let cReq = 0; const cSent = new Map();
const trimForConseq = r => ({ input: r.input, render: r.render, bridges: r.bridges, signatures: r.signatures, validity: { geometry: { waterAreaM2: r.validity?.geometry?.waterAreaM2 ?? 0 } } });
function cidOf(r) { if (!r.__cid) { Object.defineProperty(r, '__cid', { value: ++cidSeq, enumerable: false }); } if (!cSent.has(r.__cid)) { const t = performance.now(); cworker.postMessage({ type: 'put', cid: r.__cid, result: trimForConseq(r) }); cSent.set(r.__cid, true); state.timing.conseqPostMs.push(+(performance.now() - t).toFixed(1)); if (cSent.size > 10) cSent.delete(cSent.keys().next().value); } return r.__cid; }
function computeConseq() {
  const P = state.previous; const A = state.applied; if (!P || !A || P === A) { state.conseq = null; renderConseq(); return; }
  const id = ++cReq; state.conseqPending = { id, t0: performance.now(), prev: cidOf(P), cur: cidOf(A) }; cworker.postMessage({ type: 'compute', id, prev: state.conseqPending.prev, cur: state.conseqPending.cur, win: state.win });
  state.conseq = null; renderConseq();
}
cworker.onmessage = ({ data }) => {
  if (data.type === 'pair') { onPairWarm(data); return; }
  const p = state.conseqPending; if (!p || data.id !== p.id) return; // stale (a newer Apply / Undo asked again)
  if (data.missing) { cSent.clear(); state.conseqPending = null; computeConseq(); return; } // the worker dropped a city: send again
  state.conseqPending = null; if (state.applied?.__cid !== data.cur) return;
  state.conseq = data.q; state.conseq.uiMs = data.ms; state.conseq.roundTripMs = Math.round(performance.now() - p.t0); state.timing.conseqMs.push(data.ms); renderConseq();
};
function renderConseq() {
  const q = state.conseq; const el = $('cqInfo'); if (!el) return; const pill = $('cqState');
  if (!q) { rows(el, [['Last Apply', state.conseqPending ? 'measuring the changes in a background worker…' : state.applied ? 'no earlier city to compare yet' : '—']]); pill.textContent = state.conseqPending ? 'measuring…' : ''; pill.className = 'pill'; return; }
  const pair = (a, b, u = '') => (a === b ? `${a}${u} (unchanged)` : `${a}${u} → ${b}${u}`); const c = q.classes; const sumC = o => Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ') || 'none';
  const inf = q.infrastructure; const b = q.buildings;
  rows(el, [
    ['Edited', q.changedInputs.join(', ') || 'nothing (same inputs)'],
    ['Roads added / removed (cell)', `${inf.roadM.added.cell} / ${inf.roadM.removed.cell} m`], ['Bridges added / removed / moved', `${inf.bridges.added.join(', ') || '–'} / ${inf.bridges.removed.join(', ') || '–'} / ${inf.bridges.moved.map(m => m.id).join(', ') || '–'}`],
    ['Water area (cell)', pair(inf.waterAreaM2[0], inf.waterAreaM2[1], ' m²')], ['Blocks added / removed', inf.blocks ? `${inf.blocks.added} / ${inf.blocks.removed}` : '–'], ['Lots added / removed', `${q.parcels.added.cell} / ${q.parcels.removed.cell}`],
    ['Buildings added / removed / new height', `${b.added.cell} / ${b.removed.cell} / ${b.heightChanged}`], ['Building coverage (cell)', pair(q.coverage.cell[0], q.coverage.cell[1])],
    ...(q.densityRealisedFar ? [['Realised FAR in the edited density area', pair(q.densityRealisedFar.before, q.densityRealisedFar.after)]] : []),
    ...(q.dnaMorphology ? [['DNA area: storey height / footprint aspect', `${pair(q.dnaMorphology.storeyM[0], q.dnaMorphology.storeyM[1], ' m')} · ${pair(q.dnaMorphology.aspect[0], q.dnaMorphology.aspect[1])}`]] : []),
    ...(q.landUse ? [['Programmed lots: buildings / coverage', `${pair(q.landUse.buildings[0], q.landUse.buildings[1])} · ${pair(q.landUse.coverage[0], q.landUse.coverage[1])}`]] : []),
    ['Open commons (cell)', pair(q.openSpaceM2[0], q.openSpaceM2[1], ' m²')], ['Route O → D on the land network', pair(q.access.networkM[0] ?? 'unreachable', q.access.networkM[1] ?? 'unreachable', ' m')],
    ['A · direct (edited place)', sumC(c.direct)], ['B · secondary (same block)', sumC(c.secondary)], ['C · unexpected', q.totals.unexpected ? `${sumC(c.unexpected)} · first at ${q.unexpected.map(u => `(${u.at.x}, ${u.at.z})`).slice(0, 2).join(' ')}` : 'none'],
  ]);
  pill.textContent = q.totals.unexpected ? `${q.totals.unexpected} unexpected` : 'all changes located'; pill.className = `pill ${q.totals.unexpected ? 'bad' : 'ok'}`;
}
// Guided demonstration: each step prepares a REAL draft with the normal tools; the designer presses Apply (the normal button)
// and may change anything before; Exit returns to free editing at any time. Nothing is prerecorded.
const DEMO_K1_LOTS = render => render.parcels.filter(p => { const c = { x: p.polygon.reduce((s, q) => s + q.x, 0) / p.polygon.length, z: p.polygon.reduce((s, q) => s + q.z, 0) / p.polygon.length }; const seg = (a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z); }; const K = (state.applied?.input.canal ?? DEFAULT_CANAL).points; return Math.min(...K.slice(1).map((b, i) => seg(K[i], b))) < 32 && c.x > 1915 && c.x < 2060; });
const DEMO = [
  { title: '1 · The procedural city', text: 'This is the generated city: Manhattan grid and main road (blue / black), Venice lanes and canals (brown / blue). The 512 m frame is the study area where metrics are measured. Step 1 resets to the procedural baseline and saves it as a scenario for later comparison.', mode: 'view', prepare: () => { state.points = state.baseline.controlPoints.map(p => ({ ...p })); state.preset = state.baseline.preset; $('preset').value = state.preset; state.edits = {}; state.canal = null; state.density = []; state.dna = []; state.landUse = []; state.lsel.clear(); requestPreviews(); requestCanalPreview(); }, after: 'save' },
  { title: '2 · Change the infrastructure', text: 'Shape the city: the canal branch K1 is drawn from the river (you can drag its handles). Press Apply to dig it: roads, bridges, blocks, lots and buildings are generated again. The bridge solver then proposes legal crossings over K1 (numbered markers); choose one on the map or in the Canal panel and Apply again, or keep none.', mode: 'canal', prepare: () => { state.canal = { points: DEFAULT_CANAL.points.map(p => ({ ...p })) }; state.demo.afterApply = 'propose'; requestCanalPreview(); requestPreviews(); } },
  { title: '3 · Urban character: DNA and density', text: 'Define urban character: nine strokes toward Manhattan morphology are painted over the Manhattan / Venice edge north-west of the river, and a denser density stroke along K1. DNA decides HOW lots and buildings are formed, density HOW MUCH. Look at the preview, then Apply.', mode: 'dna', prepare: () => { const s = []; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) s.push({ x: 1880 + 45 * i, z: 915 + 45 * j, r: 60, s: 1, t: 'a' }); state.dna = normalizeDna(s); state.density = normalizeDensity([...state.density, { x: 1990, z: 1195, r: 110, s: 0.3 }]); } },
  { title: '4 · Program the space', text: 'Program the space: the 16 lots along K1 are selected and assigned Waterfront Commons: they stay unbuilt and become open space connected to the street network. Density and DNA stay as they are; where the program forbids building, the realised density is 0 and the panel says so. Apply.', mode: 'land', prepare: () => { const lots = state.applied ? DEMO_K1_LOTS(state.applied.render) : []; state.lsel = new Set(lots.map(l => l.id)); state.landUse = assignProgram(landNorm(), lots, 'W'); } },
  { title: '5 · Compare alternatives', text: 'Evaluate: the designed city is saved as a scenario and compared with the procedural baseline, with the same camera and a difference legend (green new, red removed, amber new height, dashed grey the reference route).', mode: 'compare', prepare: () => {}, after: 'compare' },
];
function demoGo(k) {
  state.demo = { step: k }; const s = DEMO[k]; $('demoGroup').hidden = false; $('demoTitle').textContent = s.title; $('demoText').textContent = s.text; $('demoNext').textContent = k + 1 < DEMO.length ? 'Next step' : 'Finish'; $('demoPrev').disabled = k === 0;
  if (s.after === 'compare') { saveScenario(); const first = state.scen.list[0]?.id; const last = state.scen.list.find(x => x.key === appliedKey())?.id; setMode('compare'); if (last) showScenario(last); if (first && first !== last) setReference(first); }
  else { setMode(s.mode); s.prepare(); }
  renderDensity(); renderDna(); renderLand(); renderCanal(); renderProposals(); refreshButtons(); draw();
  if (s.after === 'save') { const once = () => { if (sameDraft() && !state.busy) { saveScenario(); return; } if (!$('apply').disabled) apply(); setTimeout(once, 250); }; setTimeout(once, 300); }
}
function demoExit() { state.demo = null; $('demoGroup').hidden = true; setStatus('Guided demonstration closed: free editing (all tools available).'); }
// ---------- HYBRID-10 2D Plan / 3D Massing: the same generated city, another representation (view only) ----------
let M3 = null; // created on first use
const m3state = { view: '2d', color: 'zone', key: null, switchMs: [], prepMs: [] };
function placeMassing() { const box = $('massingBox'); box.style.left = `${canvas.offsetLeft + (m3state.view === 'split' ? canvas.offsetWidth + 16 : 0)}px`; box.style.top = `${canvas.offsetTop}px`; box.style.width = `${canvas.offsetWidth}px`; box.style.height = `${canvas.offsetHeight}px`; if (M3 && m3state.view === '3d') M3.resize(); }
function m3city() { // what the 2D map shows: the applied city, or in Compare the shown scenario (+ its reference)
  if (state.mode === 'compare' && shownScenario()) { const sc = shownScenario(); const ref = state.scen.ref ? scenById(state.scen.ref) : null; return { result: sc.result, reference: ref?.result ?? null, regions: sc.result.regions?.cell ?? state.cellRegions, label: `scenario ${sc.id}${ref ? ` vs ${ref.id}` : ''}` }; }
  return state.applied ? { result: state.applied, reference: null, regions: state.applied.regions?.cell ?? state.cellRegions, label: 'generated city' } : null;
}
function refresh3d(force = false) {
  if (m3state.view === '2d' || !M3) return; const c = m3city(); if (!c) return;
  const sig = r => JSON.stringify([r.signatures, r.input.canal ?? null, (r.render.openSpaces ?? []).length]);
  const key = JSON.stringify([sig(c.result), c.reference ? sig(c.reference) : null, c.reference ? 'diff' : m3state.color]);
  if (!force && key === m3state.key) return; m3state.key = key;
  const lots = new Map(c.result.render.parcels.map(p => [p.id, p])); const dn = normalizeDna(c.result.input.dna ?? []);
  const dnaWeightOf = b => { const l = lots.get(b.parcelId); if (!l) return b.zone === 'manhattan' ? 1 : 0; const cx = l.polygon.reduce((s, q) => s + q.x, 0) / l.polygon.length; const cz = l.polygon.reduce((s, q) => s + q.z, 0) / l.polygon.length; return buildingWeight(dn, l.zone === 'manhattan' ? 1 : 0, cx, cz); };
  const e = M3.show(c.result, c.regions, key, { colorMode: m3state.color, dnaWeightOf, reference: c.reference }); if (e.ms != null && !e.counted) { m3state.prepMs.push(e.ms); e.counted = true; }
  $('m3Note').dataset.label = c.label;
}
function setView(v) {
  const t0 = performance.now(); m3state.view = v; $('view2d').setAttribute('aria-pressed', String(v === '2d')); $('view3d').setAttribute('aria-pressed', String(v === '3d'));
  if (v === '3d' || v === 'split') { resize(); if (!M3) { const t = performance.now(); M3 = createMassingView($('massingBox'), { terrain: state.terrain, studyWin: state.win, cellWin: state.cellWin }); m3state.initMs = Math.round(performance.now() - t); } $('massingBox').hidden = false; placeMassing(); M3.setActive(true); if (!m3state.fitted) { M3.fit('study'); m3state.fitted = true; } refresh3d(true); }
  else { $('massingBox').hidden = true; if (M3) M3.setActive(false); resize(); draw(); }
  m3state.switchMs.push(+(performance.now() - t0).toFixed(1));
}
// ---------- HYBRID-11 Presentation Mode: a curated design narrative over REAL generated cities ----------
// The story stages are complete cities generated by the worker's normal generator (message 'story' = the Apply path),
// kept as their own scenario list (same scenario objects, snapshots and Compare code as HYBRID-05); the editor's applied
// city, draft and saved scenarios are never touched. Entering swaps in the story list; Back to editor restores everything.
const STORY_K1 = { points: [{ x: 2090, z: 1212 }, { x: 1990, z: 1215 }, { x: 1860, z: 1225 }] };
const STORY_C2 = { C2: { anchor: { x: 2060, z: 1213 }, target: 'K1' } };
const STORY_DNA = (() => { const l = []; for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) l.push({ x: 1880 + 45 * i, z: 915 + 45 * j, r: 60, s: 1, t: 'a' }); return l; })();
const STORY_DENSITY = [{ x: 1990, z: 1195, r: 110, s: 0.3 }];
const storyLots = render => render.parcels.filter(p => { const c = { x: p.polygon.reduce((s, q) => s + q.x, 0) / p.polygon.length, z: p.polygon.reduce((s, q) => s + q.z, 0) / p.polygon.length }; const K = STORY_K1.points; const seg = (a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z); }; return Math.min(...K.slice(1).map((b, i) => seg(K[i], b))) < 32 && c.x > 1915 && c.x < 1990; });
const STORY = [
  { id: 'S1', title: 'A · The procedural hybrid city', camera: 'overview', intention: 'Start from what the procedural engine produces on its own: a designer main road with a Manhattan grid district along it, and Venice canal-streets, quays and bridges elsewhere, on one river terrain.', intervention: 'None: the generator\'s own city (seed 6202, cell (2, 1)).', input: base => base },
  { id: 'S2', title: 'B · Canal intervention', camera: 'k1', intention: 'Bring water into the Manhattan side: a designer canal branch (K1) from the river, so that a waterfront exists where the grid district was dry.', intervention: 'K1 drawn from the river (3 control points); roads, bridges, blocks, lots and buildings are generated again around it.', input: base => ({ ...base, canal: STORY_K1 }) },
  { id: 'S3', title: 'C · Designer-selected crossing', camera: 'k1', intention: 'The canal cuts the land network. Choose one legal crossing proposed by the bridge solver (P1) to reconnect both banks.', intervention: 'Crossing C2 over K1 at (2060, 1213), validated by the bridge solver.', input: base => ({ ...base, canal: STORY_K1, bridgeEdits: STORY_C2 }) },
  { id: 'S4', title: 'D · DNA and density', camera: 'manhattan', intention: 'Shift the urban character: Manhattan morphology north-west of the river where Venice and Manhattan meet, and a denser edge along K1.', intervention: 'Nine DNA strokes toward Manhattan (3 × 3, r 60 m) and one density stroke (+0.3, r 110 m) along K1.', input: base => ({ ...base, canal: STORY_K1, bridgeEdits: STORY_C2, dna: STORY_DNA, density: STORY_DENSITY }) },
  { id: 'S5', title: 'E · Waterfront public space', camera: 'commons', intention: 'Give the new waterfront back to the public: the lots along K1 become Waterfront Commons (unbuilt open space on the quay streets).', intervention: 'The 16 lots within 32 m of K1 (x 1915–1990) assigned Waterfront Commons; density and DNA unchanged.', input: (base, prev) => ({ ...base, canal: STORY_K1, bridgeEdits: STORY_C2, dna: STORY_DNA, density: STORY_DENSITY, landUse: assignProgram([], storyLots(prev.render), 'W') }) },
];
const PRESETS = { overview: { frame: 'cell', at: [2048, 1024], zoom: 0.62, az: 330, elev: 52 }, manhattan: { frame: 'study', at: [2120, 960], zoom: 1.5, az: 140, elev: 50 }, venice: { frame: 'study', at: [1880, 860], zoom: 1.7, az: 320, elev: 55 }, k1: { frame: 'study', at: [1985, 1218], zoom: 2.2, az: 20, elev: 60 }, commons: { frame: 'study', at: [1950, 1222], zoom: 2.6, az: 15, elev: 62 }, massing: { frame: 'study', at: [2040, 1030], zoom: 1.2, az: 330, elev: 42 } };
const PRESET_LABEL = { overview: 'Full hybrid city', manhattan: 'Manhattan grid', venice: 'Venice waterfront', k1: 'K1 canal + crossing', commons: 'Waterfront Commons', massing: 'Massing comparison' };
state.pres = { active: false, saved: null, scen: { list: [], shown: null, ref: null, frame: 'study', show: { diff: true, lots: true, route: true }, diffs: new Map(), expect: null, lastLoad: null, reqId: 0 }, building: false, stage: 0, ref: null, camera: null, reqId: 0, pending: new Map(), timing: { buildMs: [], stageMs: [], compareFirstMs: [], cameraMs: [], exportMs: [], enterMs: [] }, conseq: new Map(), seenPairs: new Set(), warmPending: new Map(), warm: null };
const storyScen = id => state.pres.scen.list.find(s => s.id === id) ?? null;
// FINAL-01: the panel never computes on the main thread while the worker is preparing that pair
const presConseqOrWait = (a, b) => { const k = `${a.id}>${b.id}`; if (state.pres.conseq.has(k)) return state.pres.conseq.get(k); if ([...state.pres.warmPending.values()].some(j => j.ref === a && j.cur === b)) return null; return presConseq(a, b); };
const presConseq = (a, b) => { const k = `${a.id}>${b.id}`; if (!state.pres.conseq.has(k)) { const t = performance.now(); const q = consequences(a.result, b.result, { win: state.win }); q.uiMs = Math.round(performance.now() - t); state.pres.conseq.set(k, q); } return state.pres.conseq.get(k); };
function storyRequest(stage, input) { return new Promise(res => { const id = ++state.pres.reqId; state.pres.pending.set(id, res); worker.postMessage({ type: 'story', id, stage, input }); }); }
async function buildStory() {
  const P = state.pres; if (P.building || P.scen.list.length === STORY.length) return; P.building = true;
  const base = { controlPoints: state.baseline.controlPoints.map(p => ({ ...p })), preset: state.baseline.preset }; let prev = null;
  for (let k = 0; k < STORY.length; k += 1) {
    const s = STORY[k]; if (storyScen(s.id)) { prev = storyScen(s.id).result; continue; }
    $('presProgress').textContent = `Generating stage ${k + 1} of ${STORY.length} with the city generator…`; const t0 = performance.now();
    const data = await storyRequest(s.id, s.input(base, prev)); P.timing.buildMs.push(Math.round(performance.now() - t0));
    if (!data.result?.valid) { $('presProgress').textContent = `Stage ${s.id} is not valid: ${(data.result?.reasons ?? ['unknown']).join('; ')} (not presented).`; P.building = false; return; }
    const keep = state.scen; state.scen = P.scen; addScenario({ ...data.result, appliedAt: new Date().toISOString() }, { id: s.id, label: s.title }); state.scen = keep;
    prev = data.result;
    renderPres();
  }
  $('presProgress').textContent = ''; P.building = false; renderPres(); warmStoryPairs();
}
// FINAL-01: precompute every stage pair (Compare difference + consequences) in the consequences worker, most-used pairs first,
// and put the results in the existing caches (state.pres.scen.diffs via the diffFor key, state.pres.conseq); identical numbers.
function warmStoryPairs() {
  const P = state.pres; const L = STORY.map(s => storyScen(s.id)).filter(Boolean); if (L.length < 2 || P.warmStarted) return; P.warmStarted = true; P.warm = { asked: 0, done: 0, ms: [], t0: performance.now() };
  const pairs = []; for (let k = 1; k < L.length; k += 1) pairs.push([L[k - 1], L[k]]); for (let k = 1; k < L.length; k += 1) if (k > 1) pairs.push([L[0], L[k]]); for (const a of L) for (const b of L) if (a !== b && !pairs.some(([x, y]) => x === a && y === b)) pairs.push([a, b]);
  for (const [ref, cur] of pairs) { const id = ++cReq; P.warmPending.set(id, { ref, cur }); cworker.postMessage({ type: 'pair', id, prev: cidOf(ref.result), cur: cidOf(cur.result), ref: ref.id, curId: cur.id, win: state.win }); P.warm.asked += 1; }
}
function onPairWarm(data) {
  const P = state.pres; const job = P.warmPending.get(data.id); if (!job) return; P.warmPending.delete(data.id); if (data.missing) return;
  const k = `${job.ref.id}>${job.cur.id}`; const m = P.scen.diffs; if (!m.has(k) || m.get(k).ref !== job.ref || m.get(k).cur !== job.cur) m.set(k, { ref: job.ref, cur: job.cur, d: data.d, warmed: true });
  const kc = `${job.ref.id}>${job.cur.id}`; if (!P.conseq.has(kc)) { data.q.uiMs = data.ms; data.q.warmed = true; P.conseq.set(kc, data.q); }
  P.warm.done += 1; P.warm.ms.push(data.ms); if (P.warm.done === P.warm.asked) P.warm.totalMs = Math.round(performance.now() - P.warm.t0);
  if (P.active) renderPres();
}
function onStory(data) { const r = state.pres.pending.get(data.id); if (r) { state.pres.pending.delete(data.id); r(data); } }
function enterPresentation() {
  const t0 = performance.now(); const P = state.pres; if (P.active) return;
  P.saved = { scen: state.scen, mode: state.mode, view: m3state.view, color: m3state.color }; P.active = true; state.scen = P.scen;
  document.body.classList.add('present'); $('presPanel').hidden = false; renderPres();
  buildStory().then(() => { if (state.pres.active) showStage(state.pres.stage); P.timing.enterMs.push(Math.round(performance.now() - t0)); });
  if (P.scen.list.length) showStage(P.stage);
}
function exitPresentation() {
  const P = state.pres; if (!P.active) return; P.active = false; state.scen = P.saved.scen; document.body.classList.remove('present'); $('presPanel').hidden = true;
  const s = P.saved; setView(s.view === 'split' ? '2d' : s.view); m3state.color = s.color; $('m3Color').value = s.color; setMode(s.mode); renderScenarios(); refreshButtons(); resize();
  setStatus('Back in the design editor: the applied city, the draft and your scenarios are as you left them.');
}
function showStage(k, { ref = state.pres.ref } = {}) {
  const t0 = performance.now(); const P = state.pres; const s = STORY[k]; if (!storyScen(s.id)) return; P.stage = k; P.ref = ref && ref !== s.id && storyScen(ref) ? ref : null;
  P.scen.shown = s.id; P.scen.ref = P.ref; if (state.mode !== 'compare') setMode('compare'); else { renderScenarios(); }
  applyPreset(P.camera ?? s.camera, false); renderPres(); draw(); const pair = P.ref ? `${s.id}|${P.ref}` : null; const first = pair && !P.seenPairs.has(pair); if (pair) P.seenPairs.add(pair); (first ? P.timing.compareFirstMs : P.timing.stageMs).push(+(performance.now() - t0).toFixed(1)); // first view of a comparison pair: HYBRID-05 diff + consequences + 3D comparison meshes, cached afterwards
}
function applyPreset(name, user = true) {
  const t0 = performance.now(); const p = PRESETS[name]; if (!p) return; if (user) state.pres.camera = name; state.pres.cameraNow = name;
  if (state.scen.frame !== p.frame) { state.scen.frame = p.frame; resize(); }
  if (M3 && m3state.view !== '2d') M3.lookAt(p.at[0], p.at[1], { zoom: p.zoom, azDeg: p.az, elevDeg: p.elev });
  state.pres.timing.cameraMs.push(+(performance.now() - t0).toFixed(1)); renderPresButtons();
}
const fmt = v => (typeof v === 'number' ? v.toLocaleString('en-US') : v ?? '–');
function stageMetrics(sc) { const m = sc.metrics; const r = sc.route; const open = (sc.result.render.openSpaces ?? []).reduce((s, o) => s + o.areaM2, 0); const g = morphOf(sc.result); return [['Water area, study (m²)', m.waterAreaM2.study], ['Bridges, cell', m.bridges.cell], ['Blocks / lots, cell', `${m.blocks.cell} / ${fmt(m.parcels.cell)}`], ['Buildings, study / cell', `${m.buildings.study} / ${fmt(m.buildings.cell)}`], ['Mean storey height / footprint aspect, cell', `${g.meanStoreyM} m / ${g.aspect.median}`], ['Open commons (m²)', open], ['Land route O → D on the road network (m)', r.reachable ? r.networkM : 'unreachable']]; }
function renderPresButtons() {
  const P = state.pres; for (const [id, v] of [['presV2d', '2d'], ['presV3d', '3d'], ['presVsplit', 'split']]) $(id).setAttribute('aria-pressed', String(m3state.view === v));
  for (const b of $('presCams').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.cam === P.cameraNow));
}
function renderPres() {
  const P = state.pres; if (!P.active) return; const s = STORY[P.stage]; const sc = storyScen(s.id); const ref = P.ref ? storyScen(P.ref) : null;
  $('presStages').replaceChildren(...STORY.map((x, k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.title.split(' · ')[0]; b.title = x.title; b.disabled = !storyScen(x.id); b.setAttribute('aria-pressed', String(k === P.stage)); b.addEventListener('click', () => showStage(k)); return b; }));
  $('presTitle').textContent = s.title; $('presIntention').textContent = s.intention; $('presIntervention').textContent = s.intervention;
  const sel = $('presCompare'); const want = ['', ...STORY.map(x => x.id).filter(id => id !== s.id && storyScen(id))]; if (sel.options.length !== want.length || [...sel.options].some((o, i) => o.value !== want[i])) sel.replaceChildren(...want.map(v => { const o = document.createElement('option'); o.value = v; o.textContent = v ? `Compare with ${STORY.find(x => x.id === v).title}` : 'No comparison (the committed stage only)'; return o; })); sel.value = P.ref ?? '';
  if (!sc) { $('presConsequence').textContent = P.building ? 'Generating…' : ''; rows($('presMetrics'), []); return; }
  const prevSc = P.stage > 0 ? storyScen(STORY[P.stage - 1].id) : null; const q = prevSc ? presConseqOrWait(prevSc, sc) : null;
  $('presConsequence').textContent = prevSc && !q ? 'Measuring the changes against the previous stage in a background worker…' : q ? `Against the previous stage: ${q.buildings.added.cell} buildings added, ${q.buildings.removed.cell} removed, ${q.buildings.heightChanged} with a new height; lots ${q.parcels.added.cell} / ${q.parcels.removed.cell} (added / removed); water ${fmt(q.infrastructure.waterAreaM2[0])} → ${fmt(q.infrastructure.waterAreaM2[1])} m²; route O → D ${q.access.networkM[0] ?? '–'} → ${q.access.networkM[1] ?? '–'} m. Direct changes ${q.totals.direct}, secondary (same blocks) ${q.totals.secondary}, unexpected ${q.totals.unexpected}.` : 'The reference city: every later stage is measured against the stage before it.';
  const mine = stageMetrics(sc); const theirs = ref ? stageMetrics(ref) : null;
  rows($('presMetrics'), mine.map(([k, v], i) => [k, theirs ? `${fmt(v)}  (${ref.id}: ${fmt(theirs[i][1])})` : fmt(v)]));
  const cq = ref ? presConseqOrWait(ref, sc) : null;
  $('presCompareNote').textContent = ref && !cq ? `${sc.id} against ${ref.id}: measuring direct and secondary changes in a background worker…` : cq ? `${sc.id} against ${ref.id} (comparison overlay: green new, red removed, amber new height). Direct changes ${cq.totals.direct}; secondary effects in the same blocks ${cq.totals.secondary}; unexpected ${cq.totals.unexpected}. Frontage is geometry, not commercial activity; adjacency to a road is not proof of pedestrian access.` : 'Showing the committed generated city of this stage (no overlay).';
  $('presState').textContent = `${sc.id} · ${s.title.split(' · ')[1]} · generated city · seed ${state.study.worldSeed} · buildings signature ${sc.result.signatures.buildings} · geometry hash ${sc.snapshot.scenario.geometryHash}${ref ? ` · overlay against ${ref.id}` : ''}`;
  renderPresButtons();
}
// Export: the actual rendered view(s) on a fixed 1920 × 1080 sheet with the scenario identity and key final metrics.
function exportPresentation(download = true) {
  const t0 = performance.now(); const P = state.pres; const s = STORY[P.stage]; const sc = storyScen(s.id); if (!sc) return null; const ref = P.ref ? storyScen(P.ref) : null;
  const W = 1920; const Hh = 1080; const band = 150; const c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d'); g.fillStyle = '#f1eee8'; g.fillRect(0, 0, W, Hh);
  const views = m3state.view === 'split' ? [canvas, M3.renderer.domElement] : m3state.view === '3d' ? [M3.renderer.domElement] : [canvas];
  const slotW = (W - 40 - 20 * (views.length - 1)) / views.length; const slotH = Hh - band - 40;
  views.forEach((v, i) => { const k = Math.min(slotW / v.width, slotH / v.height); const w = v.width * k; const h = v.height * k; g.drawImage(v, 20 + i * (slotW + 20) + (slotW - w) / 2, 20 + (slotH - h) / 2, w, h); });
  const m = sc.metrics; const lines = [`${s.title}${ref ? `  —  comparison overlay against ${STORY.find(x => x.id === ref.id).title}` : '  —  committed generated city'}`, `A City of Cities · HYBRID · seed ${state.study.worldSeed} · cell (${state.study.cell.gx}, ${state.study.cell.gy}) · ${m3state.view === 'split' ? '2D Plan + 3D Massing' : m3state.view === '3d' ? '3D Massing' : '2D Plan'} · ${PRESET_LABEL[P.cameraNow] ?? ''} · generator ${state.study.version.split(' · ')[0]} · buildings ${sc.result.signatures.buildings} · geometry ${sc.snapshot.scenario.geometryHash}`, `Study area: water ${fmt(m.waterAreaM2.study)} m² · bridges ${m.bridges.cell} (cell) · buildings ${m.buildings.study} · lots ${m.parcels.study} · route O → D ${sc.route.reachable ? `${sc.route.networkM} m` : 'unreachable'} · open commons ${fmt((sc.result.render.openSpaces ?? []).reduce((a, o) => a + o.areaM2, 0))} m²`];
  g.fillStyle = '#24252a'; g.font = '600 30px Helvetica, Arial'; g.fillText(lines[0], 24, Hh - band + 44); g.font = '400 20px Helvetica, Arial'; g.fillStyle = '#5e5e60'; g.fillText(lines[1], 24, Hh - band + 84); g.fillText(lines[2], 24, Hh - band + 118);
  const url = c.toDataURL('image/png'); const meta = { stage: s.id, title: s.title, reference: ref?.id ?? null, view: m3state.view, camera: P.cameraNow, width: W, height: Hh, signatures: sc.result.signatures, geometryHash: sc.snapshot.scenario.geometryHash, metrics: sc.metrics, route: (({ graph, points, byOrigin, ...r }) => r)(sc.route), lines };
  if (download) { const a = document.createElement('a'); a.href = url; a.download = `city-of-cities-${s.id}${ref ? `-vs-${ref.id}` : ''}-${m3state.view}.png`; a.click(); const j = document.createElement('a'); j.href = URL.createObjectURL(new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' })); j.download = `city-of-cities-${s.id}${ref ? `-vs-${ref.id}` : ''}-metrics.json`; j.click(); URL.revokeObjectURL(j.href); }
  P.timing.exportMs.push(Math.round(performance.now() - t0)); return { url, meta };
}
// ---------- FINAL-01 exhibition entry points (visitor-initiated by the link they clicked) ----------
// ?load=final|baseline loads the exported HYBRID-12 scenario file and applies it (the status says so); ?present=1 opens
// Presentation Mode. Without these parameters the editor starts exactly as before.
const URLQ = new URLSearchParams(location.search);
const SCENARIO_FILES = { final: new URL('./evidence/hybrid-12/final-design.json', import.meta.url).href, baseline: new URL('./evidence/hybrid-12/baseline.json', import.meta.url).href };
async function runUrlIntent() {
  const load = URLQ.get('load'); state.urlIntent = { load: load ?? null, present: URLQ.get('present') === '1', from: URLQ.get('from') ?? null, status: 'none' };
  if (load && SCENARIO_FILES[load]) {
    try { const s = await (await fetch(SCENARIO_FILES[load])).json(); loadState(s); state.urlIntent.status = 'loaded';
      const t0 = performance.now(); const go = () => { if (!$('apply').disabled) { apply(); state.urlIntent.status = 'applied'; setStatus(`Opened from the exhibition: ${s.scenario?.label ?? load} (${load === 'final' ? 'scenario F' : 'scenario O'}) — generating it now; Undo returns to the procedural city.`); return; } if (performance.now() - t0 < 60000) setTimeout(go, 150); }; setTimeout(go, 150);
    } catch (err) { state.urlIntent.status = `failed: ${err.message}`; setStatus(`Could not open the scenario file (${err.message}).`); }
  }
  if (state.urlIntent.present) enterPresentation();
}
const canalReady = () => !state.canal || sameCanal() || (state.cp.key === canalPreviewKey() && state.cp.result?.valid && !state.cp.inflight);
const bridgeDraftReady = () => !Object.keys(nonMainEdits()).length || (state.bp.key === bridgeKey() && state.bp.result && !state.bp.inflight);

// ---------- Terrain shading (real fields) ----------
function shade(f) {
  const n = f.grid.columns; const img = new ImageData(n, n); let lo = Infinity; let hi = -Infinity;
  for (const h of f.height) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) {
    const i = r * n + c; const k = i * 4; const t = (f.height[i] - lo) / Math.max(1, hi - lo);
    const hl = f.height[r * n + Math.max(0, c - 1)]; const hu = f.height[Math.max(0, r - 1) * n + c]; const s = Math.max(0.72, Math.min(1.12, 1 + ((hl - f.height[i]) + (hu - f.height[i])) * 0.06));
    let rgb = [226 - 40 * t, 222 - 34 * t, 205 - 46 * t];
    if (f.waterMask[i] && !REFINE) rgb = [160, 190, 204]; else if (f.slope[i] > 10 && FILL !== 'field') rgb = [rgb[0] - 22, rgb[1] - 26, rgb[2] - 22];
    img.data[k] = rgb[0] * s; img.data[k + 1] = rgb[1] * s; img.data[k + 2] = rgb[2] * s; img.data[k + 3] = 255;
  }
  const off = document.createElement('canvas'); off.width = n; off.height = n; off.getContext('2d').putImageData(img, 0, 0); return off;
}

// ---------- View: study area (Edit Roads, View) or the whole generated cell (Edit Bridges: all bridges on the map) ----------
const framing = () => (state.mode === 'bridges' || (state.mode === 'compare' && state.scen.frame === 'cell') ? 'cell' : 'study');
function resize() {
  const box = canvas.parentElement.getBoundingClientRect(); const lg = canvas.parentElement.querySelector('.legend')?.getBoundingClientRect().height ?? 46; size = Math.max(320, Math.floor(Math.min(m3state.view === 'split' ? (box.width - 48) / 2 : box.width - 24, (innerWidth > 900 ? innerHeight : box.height) - 64 - lg))); canvas.parentElement.classList.toggle('split', m3state.view === 'split'); // HYBRID-09: the real legend height (two rows), so the whole map stays in view
  const dpr = Math.min(2, devicePixelRatio || 1); canvas.width = size * dpr; canvas.height = size * dpr; canvas.style.width = `${size}px`; canvas.style.height = `${size}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!state.terrain) return;
  if (framing() === 'cell') { const w = state.cellWin; const span = w.maxX - w.minX + 24; scale = size / span; vx0 = w.minX - 12; vz0 = w.minZ - 12; }
  else { const span = state.study.windowM + 48; scale = size / span; vx0 = state.win.minX - 24; vz0 = state.win.minZ - 24; }
  waterLayer = REFINE ? buildWater(dpr) : null; draw();
}
addEventListener('resize', resize); addEventListener('resize', () => { if (m3state.view === '3d') placeMassing(); });
const px = p => ({ x: (p.x - vx0) * scale, y: (p.z - vz0) * scale });
const toWorld = (sx, sy) => ({ x: sx / scale + vx0, z: sy / scale + vz0 });
const clampTo = (p, w) => ({ x: Math.round(Math.min(w.maxX, Math.max(w.minX, p.x))), z: Math.round(Math.min(w.maxZ, Math.max(w.minZ, p.z))) });
const clamp = p => clampTo(p, state.win);
const path = pts => { ctx.beginPath(); pts.forEach((q, i) => { const s = px(q); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); };
const poly = pts => { path(pts); ctx.closePath(); };

function drawCity(res) {
  const L = state.layers; const R = res.render;
  if (L.city) {
    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(36,37,42,.16)'; for (const p of R.parcels) { poly(p.polygon); ctx.stroke(); }
    for (const o of R.openSpaces ?? []) { poly(o.polygon); ctx.fillStyle = 'rgba(46,158,91,.55)'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = o.access.connected ? 'rgba(20,110,60,.9)' : 'rgba(208,49,45,.9)'; ctx.stroke(); } // HYBRID-08 Waterfront Commons (open-space geometry)
    for (const b of R.buildings) { poly(b.polygon); const t = Math.min(1, b.height / 60); ctx.fillStyle = b.zone === 'manhattan' ? `rgb(${150 - 80 * t},${156 - 80 * t},${168 - 70 * t})` : `rgb(${206 - 40 * t},${170 - 40 * t},${138 - 36 * t})`; ctx.fill(); }
    for (const b of R.buildings) if (b.program === 'M') for (const l of b.frontageLines ?? []) { ctx.strokeStyle = '#8e44ad'; ctx.lineWidth = 2.5; path(l); ctx.stroke(); } // HYBRID-08 Mixed Use active-frontage street edge
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (L.water) for (const e of R.edges) if (e.kind === 'canal') { ctx.strokeStyle = COLOR.canal; ctx.lineWidth = Math.max(2, e.width * scale * (e.designerCanal ? 0.35 : 0.8)); path(e.points); ctx.stroke(); } // designer canal (12 m): thin navigable line so its water fill stays visible
  if (L.land) {
    // all casings of a class first, then all fills: no white seams where pieces of one road meet
    for (const o of ['venice', 'grid', 'crossing', 'main']) {
      if (o === 'main') for (const e of R.edges) if (e.kind === 'road' && e.origin === o) { ctx.strokeStyle = '#fff'; ctx.lineWidth = e.width * scale + 3; path(e.points); ctx.stroke(); }
      for (const e of R.edges) if (e.kind === 'road' && e.origin === o) { ctx.strokeStyle = COLOR[o]; ctx.lineWidth = Math.max(o === 'main' ? 3 : o === 'crossing' ? 2.5 : 1.2, e.width * scale * (o === 'main' ? 1 : 0.75)); path(e.points); ctx.stroke(); }
    }
  }
  if (L.bridges) {
    for (const e of R.edges) if (e.kind === 'bridgeCandidate') { ctx.strokeStyle = '#fff'; ctx.lineWidth = e.width * scale + 4; path(e.points); ctx.stroke(); }
    for (const e of R.edges) if (e.kind === 'bridgeCandidate') { ctx.strokeStyle = COLOR.bridge; ctx.lineWidth = Math.max(3, e.width * scale); path(e.points); ctx.stroke(); }
    for (const e of R.edges) if (e.kind === 'bridgeCandidate' && e.origin === 'crossing') { ctx.strokeStyle = COLOR.crossing; ctx.lineWidth = 1.5; path(e.points); ctx.stroke(); }
  }
  if (L.invalid) {
    ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = COLOR.bad; ctx.lineWidth = 2.5;
    for (const e of R.edges) if (e.kind !== 'canal' && e.component !== R.mainComponent) { path(e.points); ctx.stroke(); }
    ctx.restore();
    for (const v of res.validity.invalidConnections) cross(v.at, COLOR.bad, 7);
  }
}
function cross(p, color, r) { const s = px(p); ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x - r, s.y - r); ctx.lineTo(s.x + r, s.y + r); ctx.moveTo(s.x + r, s.y - r); ctx.lineTo(s.x - r, s.y + r); ctx.stroke(); ctx.restore(); }
function drawPreview() {
  const pv = state.preview; if (!pv) return; const edited = !sameRoute();
  ctx.save(); ctx.setLineDash([8, 6]); ctx.lineCap = 'round';
  if (pv.valid) { if (edited) for (const piece of pv.pieces) { ctx.strokeStyle = piece.kind === 'bridge' ? COLOR.bridge : COLOR.ok; ctx.lineWidth = piece.kind === 'bridge' ? Math.max(5, 20 * scale) : 4; path(piece.points); ctx.stroke(); } }
  else (pv.legs ?? []).forEach((l, k) => {
    if (l) { ctx.strokeStyle = COLOR.ok; ctx.lineWidth = 3; path(l.cells.map(state.router.world)); ctx.stroke(); }
    else { ctx.strokeStyle = COLOR.bad; ctx.lineWidth = 3; path([state.points[k], state.points[k + 1]]); ctx.stroke(); }
  });
  ctx.restore();
  if (state.mode === 'bridges') return; // control points are edited in Edit Roads
  state.points.forEach((p, k) => {
    const s = px(p); const bad = pv.pointErrors?.[k]; ctx.save();
    ctx.fillStyle = bad ? COLOR.bad : state.mode === 'roads' ? '#fff' : 'rgba(255,255,255,.75)'; ctx.strokeStyle = bad ? COLOR.bad : COLOR.main; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = bad ? '#fff' : COLOR.main; ctx.font = '600 12px Helvetica, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(k + 1), s.x, s.y + 0.5);
    if (bad) { ctx.font = '12px Helvetica, Arial'; ctx.textAlign = 'left'; ctx.fillStyle = COLOR.bad; ctx.fillText(bad === 'water' ? 'on water' : bad === 'steep' ? 'too steep' : 'outside', s.x + 15, s.y - 12); }
    ctx.restore();
  });
}

// ---------- Bridges: model on the map ----------
const registry = () => state.applied?.bridges ?? [];
const bridgeById = id => registry().find(b => b.id === id) ?? null;
// Effective draft geometry of a bridge: the preview solution when edited (else the applied deck).
function draftGeometry(id) {
  const e = edits()[id]; const ae = state.applied?.input.bridgeEdits?.[id] ?? null; const changed = JSON.stringify(e ?? null) !== JSON.stringify(ae);
  if (id.startsWith('M')) {
    const pc = (changed || !sameRoute()) && state.preview?.valid ? state.preview.pieces.filter(p => p.kind === 'bridge')[Number(id.slice(1)) - 1] : null; const b = bridgeById(id);
    return { changed, disabled: false, deck: pc ? { a: pc.points[0], b: pc.points[1] } : b?.deck ?? null, connectors: [], preview: changed ? (state.mp.inflight ? null : { valid: Boolean(state.preview?.valid), reasons: state.preview?.reasons ?? [] }) : null };
  }
  const p = changed ? bridgePreviewFor(id) : null; const b = bridgeById(id);
  if (e?.disabled) return { changed, disabled: true, deck: b?.deck ?? b?.defaultDeck ?? null, connectors: [], preview: p };
  if (changed && p?.valid && p.solution) return { changed, disabled: false, deck: p.solution.deck, connectors: p.solution.connectors ?? [], preview: p };
  return { changed, disabled: Boolean(b) && !b.enabled && !changed, deck: b?.deck ?? (id === 'C1' ? null : b?.defaultDeck ?? null), connectors: [], preview: p };
}
const deckDir = d => { const L = Math.hypot(d.b.x - d.a.x, d.b.z - d.a.z) || 1; return { x: (d.b.x - d.a.x) / L, z: (d.b.z - d.a.z) / L, L }; };
function handlesFor(id) {
  const g = draftGeometry(id); if (!g.deck) return [];
  const c = { x: (g.deck.a.x + g.deck.b.x) / 2, z: (g.deck.a.z + g.deck.b.z) / 2 }; const u = deckDir(g.deck);
  const hs = [{ kind: 'move', p: edits()[id]?.anchor ?? c }, { kind: 'rotate', p: { x: c.x + u.x * (u.L / 2 + 14), z: c.z + u.z * (u.L / 2 + 14) } }];
  if (!id.startsWith('M')) {
    const vias = edits()[id]?.vias ?? [];
    [g.deck.a, g.deck.b].forEach((L, k) => { const other = k ? g.deck.a : g.deck.b; const out = k ? 1 : -1; const def = { x: L.x + u.x * out * 22, z: L.z + u.z * out * 22 }; const mine = vias.find(v => Math.hypot(v.x - L.x, v.z - L.z) <= Math.hypot(v.x - other.x, v.z - other.z)); hs.push({ kind: `via${k}`, p: mine ?? def, set: Boolean(mine) }); });
  }
  return hs;
}
function drawBridges() {
  const ids = registry().map(b => b.id); if (edits().C1 && !ids.includes('C1')) ids.push('C1');
  const showAll = state.mode === 'bridges';
  for (const id of ids) {
    const g = draftGeometry(id); const sel = state.selected === id; if (!g.deck) continue;
    if (sel && state.applied) { ctx.save(); ctx.strokeStyle = COLOR.select; ctx.lineCap = 'round'; ctx.globalAlpha = 0.85; for (const e of state.applied.render.edges) if (e.tag?.approach === id || (id.startsWith('M') && e.origin === 'main' && e.kind === 'road')) { ctx.lineWidth = Math.max(4, (e.width ?? 6) * scale + 3); path(e.points); ctx.stroke(); } ctx.restore(); }
    if (g.changed && g.preview?.valid && !g.disabled && !id.startsWith('M')) { ctx.save(); ctx.setLineDash([7, 5]); ctx.lineCap = 'round'; ctx.strokeStyle = COLOR.crossing; ctx.lineWidth = 4; for (const k of g.connectors) { path(k); ctx.stroke(); } ctx.strokeStyle = COLOR.bridge; ctx.lineWidth = Math.max(5, 8 * scale); path([g.deck.a, g.deck.b]); ctx.stroke(); ctx.restore(); }
    if (g.disabled) { ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = COLOR.bad; ctx.lineWidth = 3; path([g.deck.a, g.deck.b]); ctx.stroke(); const m = px({ x: (g.deck.a.x + g.deck.b.x) / 2, z: (g.deck.a.z + g.deck.b.z) / 2 }); ctx.setLineDash([]); ctx.fillStyle = COLOR.bad; ctx.font = '600 11px Helvetica, Arial'; ctx.fillText('disabled', m.x + 8, m.y - 6); ctx.restore(); }
    if (sel) { ctx.save(); ctx.strokeStyle = COLOR.select; ctx.lineWidth = 3; ctx.lineCap = 'round'; const s = px(g.deck.a); const t = px(g.deck.b); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.restore(); }
    if (showAll || sel) { const m = px({ x: (g.deck.a.x + g.deck.b.x) / 2, z: (g.deck.a.z + g.deck.b.z) / 2 }); ctx.save(); ctx.font = `${sel ? 700 : 500} 10px Helvetica, Arial`; ctx.fillStyle = sel ? COLOR.select : '#24252a'; ctx.fillText(id, m.x + 7, m.y + 12); ctx.restore(); }
    if (g.changed && g.preview && g.preview.valid === false) { const a = edits()[id]?.anchor ?? { x: (g.deck.a.x + g.deck.b.x) / 2, z: (g.deck.a.z + g.deck.b.z) / 2 }; cross(a, COLOR.bad, 8); const s = px(a); ctx.save(); ctx.font = '600 11px Helvetica, Arial'; ctx.fillStyle = COLOR.bad; ctx.fillText('no legal bridge', s.x + 10, s.y - 8); ctx.restore(); }
  }
  // designer crossing anchor (C1): draggable in Edit Roads and Edit Bridges
  const c1 = edits().C1; const a = c1?.anchor ?? DEFAULT_ANCHOR; const pv = c1 ? bridgePreviewFor('C1') : null; const bad = c1 && pv && !pv.valid; const s = px(a);
  if (state.mode !== 'view') {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 4); ctx.lineWidth = 2.5; ctx.strokeStyle = bad ? COLOR.bad : COLOR.crossing; ctx.fillStyle = bad ? COLOR.bad : c1 ? COLOR.crossing : 'rgba(255,255,255,.9)'; ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16); ctx.restore();
    ctx.save(); ctx.font = '600 11px Helvetica, Arial'; ctx.fillStyle = bad ? COLOR.bad : COLOR.crossing; ctx.fillText(bad ? 'no legal crossing' : c1 ? (sameBridgeEdits() ? 'crossing' : 'crossing · press Apply') : 'drag to add a crossing', s.x + 14, s.y + 4); ctx.restore();
  }
  // handles of the selected bridge
  if (state.mode === 'bridges' && state.selected) for (const h of handlesFor(state.selected)) {
    const q = px(h.p); ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = COLOR.select; ctx.fillStyle = '#fff';
    if (h.kind === 'move') { ctx.beginPath(); ctx.arc(q.x, q.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(q.x - 5, q.y); ctx.lineTo(q.x + 5, q.y); ctx.moveTo(q.x, q.y - 5); ctx.lineTo(q.x, q.y + 5); ctx.stroke(); }
    else if (h.kind === 'rotate') { ctx.beginPath(); ctx.arc(q.x, q.y, 6, 0, Math.PI * 2); ctx.fillStyle = COLOR.select; ctx.fill(); }
    else { ctx.setLineDash(h.set ? [] : [2, 2]); ctx.strokeStyle = COLOR.crossing; ctx.beginPath(); ctx.rect(q.x - 5, q.y - 5, 10, 10); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
}
// ---------- HYBRID-03 designer canal on the map ----------
const canalShown = () => state.canal ?? (state.mode === 'canal' ? DEFAULT_CANAL : null);
function drawCanal() {
  const k = canalShown(); if (!k) return; const changed = !sameCanal(); const centre = canalCenterline(k);
  if (changed) {
    const pv = state.canal && state.cp.key === canalPreviewKey() ? state.cp.result : null; const bad = pv && !pv.valid; const proposal = !state.canal;
    ctx.save(); poly(canalOutline(centre, CANAL_RULES.widthM)); ctx.fillStyle = bad ? 'rgba(208,49,45,.18)' : 'rgba(61,126,166,.35)'; ctx.fill(); ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = bad ? COLOR.bad : proposal ? 'rgba(61,126,166,.7)' : COLOR.canal; ctx.stroke();
    ctx.setLineDash([3, 4]); ctx.lineWidth = 2; path(centre); ctx.stroke(); ctx.restore();
    if (bad) { const m = px(k.points[2]); ctx.save(); ctx.font = '600 11px Helvetica, Arial'; ctx.fillStyle = COLOR.bad; ctx.fillText('canal not valid', m.x + 12, m.y + 16); ctx.restore(); }
  }
  if (state.mode !== 'canal') return;
  if (!changed) { ctx.save(); ctx.strokeStyle = COLOR.select; ctx.lineWidth = 3; ctx.lineCap = 'round'; path(centre); ctx.stroke(); ctx.restore(); }
  k.points.forEach((p, i) => { const s = px(p); ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = i ? COLOR.select : COLOR.canal; ctx.fillStyle = i ? '#fff' : COLOR.canal; ctx.beginPath(); ctx.arc(s.x, s.y, i ? 9 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.font = '600 10px Helvetica, Arial'; ctx.fillStyle = i ? COLOR.select : COLOR.canal; ctx.fillText(i ? `K${i}` : 'mouth', s.x + 11, s.y - 9); ctx.restore(); });
  if (!state.canal && !state.applied?.input.canal) { const s = px(k.points[2]); ctx.save(); ctx.font = '600 11px Helvetica, Arial'; ctx.fillStyle = COLOR.canal; ctx.fillText('drag K1 / K2 to add a canal', s.x - 40, s.y + 24); ctx.restore(); }
}
function renderCanal() {
  const st = $('canalState'); const ac = state.applied?.input.canal ?? null; const changed = !sameCanal(); const pv = state.cp.key === canalPreviewKey() ? state.cp.result : null; const g = state.applied?.validity?.geometry;
  st.textContent = !state.canal && !ac ? 'Not set' : !changed ? 'Applied' : !state.canal ? 'Removed · press Apply' : !pv ? '…' : pv.valid ? 'Valid · press Apply' : 'Invalid'; st.className = `pill ${!changed ? 'same' : !state.canal ? 'ok' : !pv ? 'same' : pv.valid ? 'ok' : 'bad'}`;
  $('canalReasons').replaceChildren(...(changed && pv && !pv.valid ? pv.reasons : []).map(r => { const li = document.createElement('li'); li.textContent = r; return li; }));
  const stats = pv?.stats; const k = canalShown();
  rows($('canalInfo'), [['Canal', state.canal ? 'K1 (designer branch from the river)' : ac ? 'K1 applied · removed in the draft' : 'none (Edit Canal: drag K1 / K2)'], ...(k ? [['Control points', k.points.slice(1).map(p => `(${p.x}, ${p.z})`).join(' → ')]] : []), ...(stats ? [['Length / into land', `${stats.lengthM} m / ${stats.landLengthM} m`], ['Width', `${stats.widthM} m (minimum ${CANAL_RULES.minWidthM} m)`]] : []), ...(g ? [['Water area (study area)', `${Math.round(g.waterAreaM2).toLocaleString('en-US')} m²`], ['Navigable canal (study area)', `${g.navigableCanalM} m`], ['Roads crossing canals', String(g.roadCanalCrossings)]] : [])]);
  $('canalRemove').disabled = !state.canal;
}
// Filled regions, drawn once per size and framing (study: 2 m lattice; whole cell: 4 m lattice; same field).
function buildWater(dpr) {
  const t0 = performance.now(); const off = document.createElement('canvas'); off.width = size * dpr; off.height = size * dpr; const c = off.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const view = { minX: vx0, maxX: vx0 + size / scale, minZ: vz0, maxZ: vz0 + size / scale };
  const fillPolys = (polys, style) => { c.fillStyle = style; c.beginPath(); for (const p of polys) { p.forEach((q, i) => { const s = px(q); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); }); c.closePath(); } c.fill(); };
  let segments; let polys; const AR = state.mode === 'compare' && shownScenario() ? shownScenario().result.regions ?? null : state.appliedRegions; const R = framing() === 'cell' ? AR?.cell ?? state.cellRegions : AR?.study ?? state.regions; // HYBRID-03: applied water incl. the canal
  if (FILL === 'field') { fillPolys(R.steep.polys, 'rgba(52,62,40,.13)'); ({ segments, polys } = R.water); fillPolys(polys, 'rgb(160,190,204)'); }
  else { ({ segments, polys } = waterContour(state.terrain, view)); c.strokeStyle = 'rgb(160,190,204)'; c.lineWidth = 0.6; fillPolys(polys, 'rgb(160,190,204)'); c.beginPath(); for (const p of polys) { p.forEach((q, i) => { const s = px(q); if (i) c.lineTo(s.x, s.y); else c.moveTo(s.x, s.y); }); c.closePath(); } c.stroke(); }
  c.strokeStyle = 'rgba(70,110,135,.6)'; c.lineWidth = 0.9; c.lineCap = 'round'; c.beginPath(); for (const [a, b] of segments) { const p = px(a); const q = px(b); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); } c.stroke();
  state.timing.waterLayerMs = Math.round(performance.now() - t0); state.waterSegments = segments.length; return off;
}
function draw() {
  if (!state.terrain) return; if (m3state.view === '3d') { refresh3d(); return; } // HYBRID-10: the hidden 2D map is redrawn when 2D is shown again
  const t0 = performance.now(); ctx.clearRect(0, 0, size, size);
  const g = state.terrain.grid; const gx0 = g.originX - g.size / 2; const gz0 = g.originZ - g.size / 2; const n = g.columns;
  const sx = Math.max(0, (vx0 - gx0) / g.spacing); const sy = Math.max(0, (vz0 - gz0) / g.spacing); const dx = (gx0 + sx * g.spacing - vx0) * scale; const dy = (gz0 + sy * g.spacing - vz0) * scale;
  const sw = Math.min(n - 1 - sx, (size / scale) / g.spacing); const sh = Math.min(n - 1 - sy, (size / scale) / g.spacing);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(terrainImage, sx, sy, sw, sh, dx, dy, sw * g.spacing * scale, sh * g.spacing * scale);
  if (waterLayer) ctx.drawImage(waterLayer, 0, 0, size, size);
  if (state.mode === 'compare') drawCompareCity(); else if (state.applied) drawCity(state.applied);
  const a = px({ x: state.win.minX, z: state.win.minZ }); const b = px({ x: state.win.maxX, z: state.win.maxZ });
  ctx.fillStyle = framing() === 'cell' ? 'rgba(241,238,232,.42)' : 'rgba(241,238,232,.7)'; ctx.fillRect(0, 0, size, a.y); ctx.fillRect(0, b.y, size, size - b.y); ctx.fillRect(0, a.y, a.x, b.y - a.y); ctx.fillRect(b.x, a.y, size - b.x, b.y - a.y);
  ctx.strokeStyle = COLOR.main; ctx.lineWidth = 1; ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.font = '11px Helvetica, Arial'; ctx.fillStyle = '#5e5e60'; ctx.fillText(`${state.study.windowM} m study area · north up${framing() === 'cell' ? (state.mode === 'compare' ? ' · whole 1024 m cell shown (study metrics count inside the frame only)' : ' · whole 1024 m cell shown for bridge editing') : ''}`, a.x + 4, a.y - 7);
  if (state.mode === 'compare') drawCompareOverlays(); else { drawDensity(); drawDna(); drawLand(); drawPreview(); drawBridges(); drawCanal(); drawProposals(); }
  drawBadge(); refresh3d();
  state.timing.lastDrawMs = performance.now() - t0;
}

// ---------- Panels ----------
const rows = (el, list) => el.replaceChildren(...list.flatMap(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; return [dt, dd]; }));
function setStatus(text) { $('status').textContent = text; }
function renderRoute() {
  const pv = state.preview; if (!pv) return; const st = $('routeState'); const same = sameRoute();
  st.textContent = !pv.valid ? 'Invalid' : same ? 'Applied' : 'Valid · press Apply'; st.className = `pill ${!pv.valid ? 'bad' : same ? 'same' : 'ok'}`;
  $('reasons').replaceChildren(...(pv.reasons ?? []).map(r => { const li = document.createElement('li'); li.textContent = r; return li; }));
  const pts = state.points.map((p, k) => [`Point ${k + 1}`, `x ${p.x}, z ${p.z}`]);
  rows($('routeInfo'), pv.valid ? [...pts, ['Length', `${pv.lengthM} m`], ['Bridges', pv.bridges.length ? pv.bridges.map(b => `${b.spanM} m (${(b.grade * 100).toFixed(1)} %)`).join(', ') : 'none'], ['Rules', 'slope ≤ 10°, bridge ≤ 80 m, grade ≤ 6 %'], ...(pv.constraint ? [['Bridge constraint', `M1 near (${pv.constraint.anchor.x}, ${pv.constraint.anchor.z}), leg ${pv.constraint.leg + 1}`]] : [])] : pts);
}
function renderBridge() {
  const id = state.selected; const st = $('bridgeState'); const all = registry(); const e = edits();
  $('bridgeSummary').textContent = `${all.filter(b => b.enabled).length} of ${all.length} bridges enabled · ${Object.keys(e).length} edited${state.mode === 'bridges' ? '' : ' · use Edit Bridges'}`;
  if (!id) { st.textContent = ''; st.className = 'pill'; rows($('bridgeInfo'), [['Selection', state.mode === 'bridges' ? 'click any bridge on the map' : 'switch to Edit Bridges']]); $('bridgeReasons').replaceChildren(); $('bridgeToggle').disabled = true; $('bridgeRestore').disabled = true; return; }
  const b = bridgeById(id); const g = draftGeometry(id); const pv = g.preview; const changed = g.changed;
  st.textContent = !changed ? (b?.enabled === false ? 'Disabled' : 'Applied') : pv === null ? '…' : pv.valid === false ? 'Invalid' : 'Valid · press Apply'; st.className = `pill ${!changed ? 'same' : pv?.valid === false ? 'bad' : pv ? 'ok' : 'same'}`;
  $('bridgeReasons').replaceChildren(...(changed && pv?.valid === false ? pv.reasons ?? [] : []).map(r => { const li = document.createElement('li'); li.textContent = r; return li; }));
  const d = g.deck; const span = d ? Math.hypot(d.b.x - d.a.x, d.b.z - d.a.z).toFixed(1) : '—'; const ang = d ? Math.round(((Math.atan2(d.b.z - d.a.z, d.b.x - d.a.x) * 180) / Math.PI + 180) % 180) : '—';
  rows($('bridgeInfo'), [['Bridge ID', id], ['Owner', b?.source ?? (id === 'C1' ? 'crossing' : '—')], ['State', g.disabled ? 'disabled' : changed ? 'edited (draft)' : e[id] ? 'edited (applied)' : 'procedural default'], ['Span / alignment', `${span} m, ${ang}°`], ['Landing nodes', b?.landingNodes ? b.landingNodes.map(n => `deg ${n.degree}`).join(', ') : '—'], ['Approach roads', id.startsWith('M') ? 'the main road (move control points)' : b?.approach ? `${b.approach.edges} edge(s), ${b.approach.lengthM} m${e[id]?.vias ? ` · ${e[id].vias.length} waypoint(s)` : ''}` : '—'], ['Rules', BRIDGE_SOURCE_RULES[b?.source ?? 'crossing']]]);
  $('bridgeToggle').disabled = id.startsWith('M'); $('bridgeToggle').textContent = e[id]?.disabled ? 'Enable' : 'Disable'; $('bridgeRestore').disabled = !e[id];
}
function renderPanels() {
  const A = state.applied; if (!A) return; const P = state.previous; const m = A.metrics; const pm = P?.metrics;
  const line = (label, f) => `<tr><th>${label}</th><td>${f(m)}</td><td class="delta">${pm ? f(pm) : '—'}</td></tr>`;
  $('metrics').innerHTML = `<tr><th></th><th>Current</th><th>Previous</th></tr>${line('Main road km', x => x.landRoadKm.main)}${line('Manhattan grid km', x => x.landRoadKm.grid)}${line('Venice lanes km', x => x.landRoadKm.venice)}${line('Canals km', x => x.canalKm)}${line('Bridges main / grid / Venice / new', x => `${x.bridges.main} / ${x.bridges.grid} / ${x.bridges.venice} / ${x.bridges.crossing ?? 0}`)}${line('Blocks (whole cell)', x => x.blocks)}${line('Parcels Manhattan / Venice', x => `${x.parcelsManhattan} / ${x.parcelsVenice}`)}${line('Waterfront parcels', x => x.waterfrontParcels)}${line('Buildings Manhattan / Venice', x => `${x.buildingsManhattan} / ${x.buildingsVenice}`)}${line('Mean height m (M / V)', x => `${x.meanHeightM.manhattan} / ${x.meanHeightM.venice}`)}`;
  const v = A.validity;
  rows($('networks'), [['Land network', `${v.landNetwork.components} component(s), largest ${Math.round(v.landNetwork.largestShare * 100)} %`], ['Main road connected', v.landNetwork.mainRoadInOneComponent ? 'yes' : 'no'], ['Water network', `${v.waterNetwork.components} component(s)`], ['Land–water shared nodes', String(v.landWaterSharedNodes)], ['Bridges over water / end on land', `${v.bridges.overWater} / ${v.bridges.endsOnLand} of ${v.bridges.total}`], ['Buildings in water', String(v.buildingsInWater)], ['Refused crossings', String(v.invalidConnections.length)], ['Junctions inserted', String(v.composition.junctions)], ['Network signature', A.signatures.network]]);
}
function refreshButtons() {
  const bridgesOk = bridgeDraftReady() && (!state.bp.result || state.bp.result.valid);
  const routeOk = state.preview?.valid && !((edits().M1 || state.canal) && (state.mp.inflight || state.mp.sentKey !== routeKey()));
  $('apply').disabled = !routeOk || !bridgesOk || !canalReady() || state.busy || sameDraft();
  $('undo').disabled = !state.previous || state.busy;
  canvas.className = state.drag ? 'dragging' : state.mode !== 'view' && state.mode !== 'compare' ? 'edit' : 'viewmode';
  refreshScenarioButtons();
  renderState();
}

// ---------- Interaction ----------
let frame = 0;
const hit = e => {
  const r = canvas.getBoundingClientRect(); const s = { x: e.clientX - r.left, y: e.clientY - r.top }; let best = null; let bd = 14;
  const take = (d, h) => { if (d < bd) { bd = d; best = h; } };
  if (state.mode === 'bridges' && state.selected) for (const h of handlesFor(state.selected)) { const q = px(h.p); take(Math.hypot(q.x - s.x, q.y - s.y) - 2, { kind: 'handle', handle: h.kind, id: state.selected }); }
  if (state.mode === 'canal') { const P = proposals(); if (P) for (const k of P.candidates) { const m = px(k.centre); take(Math.hypot(m.x - s.x, m.y - 16 - s.y) - 4, { kind: 'proposal', id: k.id }); } const k = canalShown(); k.points.forEach((p, i) => { if (!i) return; const q = px(p); take(Math.hypot(q.x - s.x, q.y - s.y), { kind: 'canal', k: i }); }); return { best, w: toWorld(s.x, s.y) }; }
  const qa = px(edits().C1?.anchor ?? DEFAULT_ANCHOR); take(Math.hypot(qa.x - s.x, qa.y - s.y), { kind: 'anchor' });
  if (state.mode === 'roads') state.points.forEach((p, k) => { const q = px(p); take(Math.hypot(q.x - s.x, q.y - s.y), { kind: 'point', k }); });
  if (!best && state.mode === 'bridges') {
    const segD = (p, a, b) => { const dx = b.x - a.x; const dy = b.y - a.y; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t); };
    let bb = 12; const ids = registry().map(b => b.id); if (edits().C1 && !ids.includes('C1')) ids.push('C1');
    for (const id of ids) { const g = draftGeometry(id); if (!g.deck) continue; const d = segD(s, px(g.deck.a), px(g.deck.b)); if (d < bb) { bb = d; best = { kind: 'bridge', id }; } }
  }
  return { best, w: toWorld(s.x, s.y) };
};
const setEdit = (id, patch) => { const cur = { ...(state.edits[id] ?? {}) }; delete cur.disabled; const next = { ...cur, ...patch }; for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k]; state.edits = { ...state.edits, [id]: next }; };
canvas.addEventListener('pointerdown', e => {
  if (!state.terrain || state.mode === 'view' || state.mode === 'compare') return; const t0 = performance.now();
  if (state.mode === 'density') { const r = canvas.getBoundingClientRect(); const w = clamp(toWorld(e.clientX - r.left, e.clientY - r.top)); paintDensity(w); state.drag = { kind: 'density' }; canvas.setPointerCapture(e.pointerId); renderDensity(); refreshButtons(); draw(); return; }
  if (state.mode === 'land') { const r = canvas.getBoundingClientRect(); pickLot(toWorld(e.clientX - r.left, e.clientY - r.top)); renderLand(); draw(); return; }
  if (state.mode === 'dna') { const r = canvas.getBoundingClientRect(); const w = clamp(toWorld(e.clientX - r.left, e.clientY - r.top)); paintDna(w); state.drag = { kind: 'dna' }; canvas.setPointerCapture(e.pointerId); renderDna(); refreshButtons(); draw(); return; }
  const { best } = hit(e);
  if (!best) { if (state.mode === 'bridges') { state.selected = null; renderBridge(); draw(); } return; }
  if (best.kind === 'proposal') { chooseProposal(best.id); return; }
  if (best.kind === 'bridge') { state.selected = best.id; renderBridge(); draw(); state.timing.selectMs.push(performance.now() - t0); return; }
  state.drag = best; canvas.setPointerCapture(e.pointerId); refreshButtons();
});
canvas.addEventListener('pointermove', e => {
  if (state.mode === 'dna' && !state.drag) { const rr = canvas.getBoundingClientRect(); state.gbrush.hover = toWorld(e.clientX - rr.left, e.clientY - rr.top); if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); return; }
  if (state.mode === 'density' && !state.drag) { const rr = canvas.getBoundingClientRect(); state.dbrush.hover = toWorld(e.clientX - rr.left, e.clientY - rr.top); if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); return; }
  if (!state.drag) return; const r = canvas.getBoundingClientRect(); const raw = toWorld(e.clientX - r.left, e.clientY - r.top); const d = state.drag;
  if (d.kind === 'density') { const w = clamp(raw); state.dbrush.hover = w; const L = state.dbrush.last; if (!L || Math.hypot(w.x - L.x, w.z - L.z) >= state.dbrush.r / 2) paintDensity(w); if (!frame) frame = requestAnimationFrame(() => { frame = 0; const t0 = performance.now(); renderDensity(); refreshButtons(); draw(); state.timing.dragFrames.push(performance.now() - t0); }); return; }
  if (d.kind === 'dna') { const w = clamp(raw); state.gbrush.hover = w; const L = state.gbrush.last; if (!L || Math.hypot(w.x - L.x, w.z - L.z) >= state.gbrush.r / 2) paintDna(w); if (!frame) frame = requestAnimationFrame(() => { frame = 0; const t0 = performance.now(); renderDna(); refreshButtons(); draw(); state.timing.dragFrames.push(performance.now() - t0); }); return; }
  if (d.kind === 'point') state.points[d.k] = clamp(raw);
  else if (d.kind === 'canal') { const k = state.canal ?? { points: DEFAULT_CANAL.points.map(p => ({ ...p })) }; k.points = k.points.map((p, i) => (i === d.k ? clamp(raw) : { ...p })); state.canal = k; }
  else if (d.kind === 'anchor') setEdit('C1', { anchor: clampTo(raw, state.mode === 'bridges' ? state.cellWin : state.win) });
  else if (d.kind === 'handle') {
    const id = d.id; const w = clampTo(raw, state.cellWin); const g = draftGeometry(id); const leg = id.startsWith('M') ? { leg: edits()[id]?.leg ?? mainLeg() } : {};
    if (d.handle === 'move') setEdit(id, { anchor: w, ...leg });
    else if (d.handle === 'rotate' && g.deck) { const c = edits()[id]?.anchor ?? { x: (g.deck.a.x + g.deck.b.x) / 2, z: (g.deck.a.z + g.deck.b.z) / 2 }; setEdit(id, { anchor: { x: Math.round(c.x), z: Math.round(c.z) }, angleDeg: Math.round(((Math.atan2(w.z - c.z, w.x - c.x) * 180) / Math.PI + 360) % 180), ...leg }); }
    else if (d.handle.startsWith('via')) { const k = Number(d.handle.slice(3)); const hs = handlesFor(id); const other = hs.find(h => h.kind === `via${1 - k}`); setEdit(id, { vias: [w, ...(other?.set ? [other.p] : [])] }); }
  }
  if (frame) return;
  frame = requestAnimationFrame(() => { frame = 0; const t0 = performance.now(); if (d.kind === 'canal') { requestCanalPreview(); renderCanal(); renderProposals(); } else if (d.kind === 'point' || (d.kind === 'handle' && d.id.startsWith('M'))) plan(); else requestBridgePreview(); renderBridge(); refreshButtons(); draw(); state.timing.dragFrames.push(performance.now() - t0); });
});
const endDrag = () => { if (!state.drag) return; const d = state.drag; state.drag = null; if (d.kind === 'density') { state.dbrush.last = null; renderDensity(); refreshButtons(); draw(); return; } if (d.kind === 'dna') { state.gbrush.last = null; renderDna(); refreshButtons(); draw(); return; } if (d.kind === 'canal') { requestCanalPreview(); requestPreviews(); renderCanal(); } else if (d.kind === 'point') requestPreviews(); else if (d.kind === 'handle' && d.id.startsWith('M')) { plan(); requestBridgePreview(); } else requestBridgePreview(); renderBridge(); refreshButtons(); draw(); };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
// leg of the applied main route that holds bridge M1 (the constraint attaches to it)
function mainLeg() { const cps = state.applied?.input.controlPoints ?? state.points; const b = bridgeById('M1'); if (!b?.deck) return 0; const m = { x: (b.deck.a.x + b.deck.b.x) / 2, z: (b.deck.a.z + b.deck.b.z) / 2 }; let best = 0; let bd = Infinity; for (let k = 0; k < cps.length - 1; k += 1) { const a = cps[k]; const c = cps[k + 1]; const dx = c.x - a.x; const dz = c.z - a.z; const t = Math.max(0, Math.min(1, ((m.x - a.x) * dx + (m.z - a.z) * dz) / (dx * dx + dz * dz || 1))); const d = Math.hypot(m.x - a.x - dx * t, m.z - a.z - dz * t); if (d < bd) { bd = d; best = k; } } return best; }
$('apply').addEventListener('click', () => apply());
$('reset').addEventListener('click', () => { state.points = state.baseline.controlPoints.map(p => ({ ...p })); state.preset = state.baseline.preset; $('preset').value = state.preset; state.edits = {}; state.canal = null; state.density = []; state.dna = []; state.landUse = []; state.lsel.clear(); state.selected = null; requestPreviews(); requestCanalPreview(); renderBridge(); renderCanal(); renderDensity(); renderDna(); renderLand(); draw(); if (!sameDraft()) apply(); });
$('undo').addEventListener('click', () => { if (!state.previous || state.busy) return; const cur = state.applied; state.applied = state.previous; state.previous = cur; const rg = JSON.stringify(state.appliedRegions?.canal ?? null) !== JSON.stringify(state.applied.regions?.canal ?? null); state.appliedRegions = state.applied.regions ?? null; restoreDraftFrom(state.applied.input); renderPanels(); renderScenarios(); if (rg) resize(); setStatus('Undo: the previous applied scenario is restored (press Undo again to redo).'); computeConseq(); });
function restoreDraftFrom(input) { state.points = input.controlPoints.map(p => ({ ...p })); state.preset = input.preset; $('preset').value = state.preset; state.edits = JSON.parse(JSON.stringify(input.bridgeEdits ?? {})); state.canal = input.canal ? JSON.parse(JSON.stringify(input.canal)) : null; state.density = normalizeDensity(input.density ?? []); state.dna = normalizeDna(input.dna ?? []); state.landUse = normalizeLandUse(input.landUse ?? []); requestPreviews(); requestCanalPreview(); renderBridge(); renderCanal(); renderProposals(); renderDensity(); renderDna(); renderLand(); refreshButtons(); draw(); }
$('preset').addEventListener('change', e => { state.preset = e.target.value; requestPreviews(); draw(); });
const setMode = m => { const tm = performance.now(); if (m === 'compare' && !state.scen.list.length) m = 'view'; state.mode = m; for (const el of document.querySelectorAll('[data-show]')) el.hidden = !el.dataset.show.split(' ').includes(m === 'compare' ? 'compare' : m); for (const [b, v] of [['modeEdit', 'roads'], ['modeBridges', 'bridges'], ['modeCanal', 'canal'], ['modeView', 'view'], ['modeCompare', 'compare'], ['modeDensity', 'density'], ['modeDna', 'dna'], ['modeLand', 'land']]) $(b).setAttribute('aria-pressed', String(m === v)); if (m === 'roads' || m === 'canal' || m === 'compare' || m === 'density' || m === 'dna' || m === 'land') state.selected = null; state.dbrush.hover = null; state.gbrush.hover = null; refreshButtons(); renderBridge(); renderCanal(); renderProposals(); renderScenarios(); renderDensity(); renderDna(); renderLand(); resize(); state.timing.modeMs.push(+(performance.now() - tm).toFixed(1)); };
$('modeDensity').addEventListener('click', () => setMode('density'));
for (const [id, m] of [['dUp', 'up'], ['dDown', 'down'], ['dReset', 'reset']]) $(id).addEventListener('click', () => { state.dbrush.mode = m; renderDensity(); draw(); });
$('dRadius').addEventListener('input', e => { state.dbrush.r = Number(e.target.value); renderDensity(); draw(); }); $('dStrength').addEventListener('input', e => { state.dbrush.s = Number(e.target.value); renderDensity(); });
$('dClear').addEventListener('click', () => { state.density = []; renderDensity(); refreshButtons(); draw(); });
$('modeDna').addEventListener('click', () => setMode('dna'));
for (const [id, m] of [['gMan', 'man'], ['gVen', 'ven'], ['gReset', 'reset']]) $(id).addEventListener('click', () => { state.gbrush.mode = m; renderDna(); draw(); });
$('gRadius').addEventListener('input', e => { state.gbrush.r = Number(e.target.value); renderDna(); draw(); }); $('gStrength').addEventListener('input', e => { state.gbrush.s = Number(e.target.value); renderDna(); });
$('gTrait').addEventListener('change', e => { state.gbrush.t = e.target.value; renderDna(); });
$('gClear').addEventListener('click', () => { state.dna = []; renderDna(); refreshButtons(); draw(); });
$('modeLand').addEventListener('click', () => setMode('land'));
$('presOpen').addEventListener('click', enterPresentation); $('presExit').addEventListener('click', exitPresentation);
$('presV2d').addEventListener('click', () => { setView('2d'); renderPresButtons(); }); $('presV3d').addEventListener('click', () => { setView('3d'); applyPreset(state.pres.cameraNow ?? 'overview', false); }); $('presVsplit').addEventListener('click', () => { setView('split'); applyPreset(state.pres.cameraNow ?? 'overview', false); });
$('presPrev').addEventListener('click', () => { if (state.pres.stage > 0) showStage(state.pres.stage - 1); }); $('presNext').addEventListener('click', () => { if (state.pres.stage + 1 < STORY.length) showStage(state.pres.stage + 1); });
$('presCompare').addEventListener('change', e => showStage(state.pres.stage, { ref: e.target.value || null })); $('presExport').addEventListener('click', () => exportPresentation(true));
for (const b of $('presCams').querySelectorAll('button')) b.addEventListener('click', () => applyPreset(b.dataset.cam));
$('view2d').addEventListener('click', () => setView('2d')); $('view3d').addEventListener('click', () => setView('3d'));
$('m3Reset').addEventListener('click', () => M3?.fit(m3state.lastFit ?? 'study')); $('m3Study').addEventListener('click', () => { m3state.lastFit = 'study'; M3?.fit('study'); }); $('m3Cell').addEventListener('click', () => { m3state.lastFit = 'cell'; M3?.fit('cell'); });
$('m3Color').addEventListener('change', e => { m3state.color = e.target.value; refresh3d(true); });
$('demoOpen').addEventListener('click', () => demoGo(0)); $('demoExit').addEventListener('click', demoExit); $('demoNext').addEventListener('click', () => { const k = (state.demo?.step ?? -1) + 1; if (k >= DEMO.length) demoExit(); else demoGo(k); }); $('demoPrev').addEventListener('click', () => { if (state.demo?.step > 0) demoGo(state.demo.step - 1); });
for (const [id, prog] of [['luR', 'R'], ['luM', 'M'], ['luW', 'W'], ['luRestore', null]]) $(id).addEventListener('click', () => assignSelected(prog));
$('luDeselect').addEventListener('click', () => { state.lsel.clear(); renderLand(); draw(); }); $('luClear').addEventListener('click', () => { state.landUse = []; renderLand(); refreshButtons(); draw(); });
$('modeCanal').addEventListener('click', () => setMode('canal')); $('proposeBtn').addEventListener('click', requestProposals); $('canalRemove').addEventListener('click', () => { state.canal = null; requestCanalPreview(); requestPreviews(); renderCanal(); refreshButtons(); draw(); });
$('modeCompare').addEventListener('click', () => setMode('compare')); $('scSave').addEventListener('click', saveScenario); $('scCompare').addEventListener('click', () => setMode(state.mode === 'compare' ? 'view' : 'compare'));
$('scFrameStudy').addEventListener('click', () => { state.scen.frame = 'study'; renderScenarios(); resize(); }); $('scFrameCell').addEventListener('click', () => { state.scen.frame = 'cell'; renderScenarios(); resize(); });
for (const [id, k] of [['scLyDiff', 'diff'], ['scLyLots', 'lots'], ['scLyRoute', 'route']]) $(id).addEventListener('change', e => { state.scen.show[k] = e.target.checked; draw(); });
$('modeEdit').addEventListener('click', () => setMode('roads')); $('modeBridges').addEventListener('click', () => setMode('bridges')); $('modeView').addEventListener('click', () => setMode('view'));
$('bridgeToggle').addEventListener('click', () => { const id = state.selected; if (!id || id.startsWith('M')) return; if (state.edits[id]?.disabled) { const n = { ...state.edits }; delete n[id]; state.edits = n; } else state.edits = { ...state.edits, [id]: { disabled: true } }; requestBridgePreview(); renderBridge(); refreshButtons(); draw(); });
$('bridgeRestore').addEventListener('click', () => { const id = state.selected; if (!id) return; const n = { ...state.edits }; delete n[id]; state.edits = n; requestPreviews(); renderBridge(); refreshButtons(); draw(); });
$('save').addEventListener('click', () => { const s = savedState(); if (!s) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' })); a.download = `hybrid-state-${s.worldSeed}.json`; a.click(); URL.revokeObjectURL(a.href); });
$('load').addEventListener('click', () => $('loadFile').click());
$('loadFile').addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; loadState(JSON.parse(await f.text())); e.target.value = ''; });
function loadState(s) { if (!s?.controlPoints) return false; state.scen.expect = s.scenario ? { id: s.scenario.id, label: s.scenario.label, proposal: s.scenario.proposal ?? null, signatures: s.scenario.signatures, geometryHash: s.scenario.geometryHash, version: s.scenario.generatorVersion ?? null, key: draftKey(s.controlPoints, s.preset ?? 'grid', s.bridgeEdits ?? {}, s.canal ?? null, s.density ?? null, s.dna ?? null, s.landUse ?? null) } : null; restoreDraftFrom({ controlPoints: s.controlPoints, preset: s.preset ?? 'grid', bridgeEdits: s.bridgeEdits ?? (s.crossing?.anchor ? { C1: { anchor: s.crossing.anchor } } : {}), canal: s.canal ?? null, density: s.density ?? [], dna: s.dna ?? [], landUse: s.landUse ?? [] }); setStatus(s.scenario ? `Scenario ${s.scenario.id} loaded (${s.scenario.label}): press Apply to regenerate it; the result is checked against the saved city.` : 'State loaded: press Apply to regenerate it.'); return true; }
for (const [id, k] of [['lyLand', 'land'], ['lyWater', 'water'], ['lyBridges', 'bridges'], ['lyInvalid', 'invalid'], ['lyCity', 'city']]) $(id).addEventListener('change', e => { state.layers[k] = e.target.checked; draw(); });

// Saved scenario: the complete draft that produced the applied city (control points, preset, every bridge edit) + its state.
function savedState() { return state.applied ? savedStateOf(state.applied) : null; }
function savedStateOf(A) {
  return { experiment: 'HYBRID-05', version: state.study.version, worldSeed: state.study.worldSeed, cell: state.study.cell, urbanSeed: state.study.urbanSeed, controlPoints: A.input.controlPoints, preset: A.input.preset, bridgeEdits: A.input.bridgeEdits ?? {}, canal: A.input.canal ?? null, density: normalizeDensity(A.input.density ?? []), ...(normalizeDna(A.input.dna ?? []).length ? { dna: normalizeDna(A.input.dna) } : {}), ...(normalizeLandUse(A.input.landUse ?? []).length ? { landUse: normalizeLandUse(A.input.landUse) } : {}), crossing: A.input.crossing ?? null, refine: A.input.refine, parameters: { refineRules: A.input.refineRules, route: ROUTE_PRESETS[A.input.preset], districtM: state.study.districtM, mainWidthM: state.study.mainWidthM, quayKeepM: state.study.quayKeepM }, bridges: A.bridges, network: { signatures: A.signatures, validity: A.validity }, metrics: A.metrics, appliedAt: A.appliedAt };
}

// Lab hooks for the verifiers (read only, plus the same actions a person takes).
const c1Preview = () => { const p = edits().C1 ? bridgePreviewFor('C1') : null; return p ? { valid: p.valid, reasons: p.reasons, deck: p.solution?.deck ?? null, connectors: p.solution?.connectors ?? null, shiftM: p.solution?.shiftM ?? null, connectorM: p.solution?.connectorM ?? null } : null; };
window.__hybrid = {
  get ready() { return Boolean(state.applied) && !state.busy && !state.pending; }, get busy() { return state.busy; }, get points() { return state.points.map(p => ({ ...p })); }, get window() { return state.win; },
  get preview() { const p = state.preview; return p && { valid: p.valid, reasons: p.reasons, pointErrors: p.pointErrors, lengthM: p.lengthM, bridges: p.bridges, constraint: p.constraint ?? null }; },
  get applied() { return state.applied ? { input: state.applied.input, metrics: state.applied.metrics, validity: state.applied.validity, signatures: state.applied.signatures, ms: state.applied.ms, crossing: state.applied.crossing ?? null, bridges: state.applied.bridges } : null; },
  get previous() { return state.previous ? { input: state.previous.input, signatures: state.previous.signatures } : null; },
  get layers() { return { ...state.layers }; }, get stale() { return state.stale; }, get status() { return $('status').textContent; }, get applyEnabled() { return !$('apply').disabled; },
  get timing() { const f = state.timing.dragFrames; const pv = state.timing.previewMs; return { applies: state.timing.applies, dragFrames: f.length, maxDragFrameMs: f.length ? +Math.max(...f).toFixed(1) : null, meanDragFrameMs: f.length ? +(f.reduce((s, x) => s + x, 0) / f.length).toFixed(1) : null, maxPreviewMs: pv.length ? +Math.max(...pv).toFixed(1) : null, lastDrawMs: state.timing.lastDrawMs, bridgePreview: state.timing.bridgePreview, mainPreview: state.timing.mainPreview, selectMs: state.timing.selectMs }; },
  screen: p => { const s = px(p); const r = canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; },
  // HYBRID-02 compatibility: the designer crossing is bridge C1 of the shared model
  get crossing() { const p = edits().C1 ? bridgePreviewFor('C1') : null; return { anchor: { ...(edits().C1?.anchor ?? DEFAULT_ANCHOR) }, active: Boolean(edits().C1), preview: c1Preview(), applied: state.applied?.crossing ?? null, inflight: state.bp.inflight, dirty: state.bp.dirty || (Boolean(edits().C1) && !p) }; },
  get crossingTiming() { return state.timing.bridgePreview.map(t => ({ roundTrip: t.roundTrip, solver: t.worker, builtNetwork: t.builtNetwork })); }, get defaultAnchor() { return { ...DEFAULT_ANCHOR }; },
  // HYBRID-02B
  get canal() { return { draft: canalNorm(state.canal), applied: state.applied?.input.canal ?? null, preview: state.cp.key === canalPreviewKey() ? state.cp.result : null, inflight: state.cp.inflight, dirty: state.cp.dirty, same: sameCanal() }; }, get canalTiming() { return state.timing.canalPreview; }, get defaultCanal() { return DEFAULT_CANAL; },
  get proposals() { return { key: state.cx.key, current: state.cx.key === proposalKey(), inflight: state.cx.inflight, result: state.cx.result, selected: selectedProposal()?.id ?? null }; }, chooseProposal, get proposalTiming() { return state.timing.proposals; },
  // HYBRID-05
  get scenarios() { return state.scen.list.map(s => ({ id: s.id, key: s.key, label: s.label, proposal: s.proposal, input: s.result.input, signatures: s.result.signatures, geometryHash: s.snapshot.scenario.geometryHash, metrics: s.metrics, route: (({ points, ...r }) => ({ ...r, points: points?.length ?? 0 }))(s.route), verified: s.verified, imported: s.imported, captureMs: s.captureMs, isApplied: s.result === state.applied })); },
  get compare() { const s = state.scen; return { shown: s.shown, ref: s.ref, frame: s.frame, show: { ...s.show }, summary: compareStats(), view: { scale, vx0, vz0, size, framing: framing() }, lastLoad: s.lastLoad }; },
  saveScenario: () => saveScenario()?.id ?? null, restoreScenario, verifyScenario, showScenario, setReference, exportScenario: id => scenById(id)?.snapshot ?? null, routeOf: id => scenById(id)?.route ?? null, get switchTiming() { return state.timing.switchMs; },
  // HYBRID-06
  get density() { return { draft: densityNorm(), applied: normalizeDensity(state.applied?.input.density ?? []), same: sameDensity(), brush: { mode: state.dbrush.mode, r: state.dbrush.r, s: state.dbrush.s }, preview: (({ polys, ...p }) => p)(densityPreview()), paintMs: state.timing.densityPaint }; },
  setBrush: b => { Object.assign(state.dbrush, b); renderDensity(); draw(); }, paintDensity: p => { paintDensity(p); renderDensity(); refreshButtons(); draw(); }, densityMetrics: (region = null) => (state.applied ? densityMetrics(state.applied.render, region) : null),
  // HYBRID-07
  get dna() { return { draft: dnaNorm(), applied: normalizeDna(state.applied?.input.dna ?? []), same: sameDna(), brush: { mode: state.gbrush.mode, r: state.gbrush.r, s: state.gbrush.s, t: state.gbrush.t }, preview: (({ polys, ...p }) => p)(dnaPreview()), paintMs: state.timing.dnaPaint }; },
  setDnaBrush: b => { Object.assign(state.gbrush, b); renderDna(); draw(); }, paintDna: p => { paintDna(p); renderDna(); refreshButtons(); draw(); }, morphologyMetrics: (opts = {}) => (state.applied ? morphologyMetrics(state.applied.render, opts) : null),
  // HYBRID-08
  get landUse() { return { draft: landNorm(), applied: normalizeLandUse(state.applied?.input.landUse ?? []), same: sameLand(), selected: [...state.lsel], report: state.applied?.validity?.geometry?.landUse ?? null, pickMs: state.timing.landPick }; },
  lotAt: w => lotAt(w)?.id ?? null, landUseMetrics: (ids = null) => (state.applied ? landUseMetrics(state.applied.render, ids) : null), clearSelection: () => { state.lsel.clear(); renderLand(); draw(); },
  // FINAL-01
  get urlIntent() { return state.urlIntent ?? null; },
  // HYBRID-11
  get pres() { const P = state.pres; return { warm: P.warm ? { asked: P.warm.asked, done: P.warm.done, totalMs: P.warm.totalMs ?? null, maxPairMs: P.warm.ms.length ? Math.max(...P.warm.ms) : null } : null, active: P.active, building: P.building, stage: P.stage, stageId: STORY[P.stage].id, ref: P.ref, camera: P.cameraNow ?? null, view: m3state.view, stages: P.scen.list.map(s => ({ id: s.id, label: s.label, input: s.result.input, signatures: s.result.signatures, geometryHash: s.snapshot.scenario.geometryHash, metrics: s.metrics, route: (({ points, ...r }) => r)(s.route) })), timing: P.timing, state: $('presState').textContent, consequence: $('presConsequence').textContent, compareNote: $('presCompareNote').textContent, panelVisible: !$('presPanel').hidden, editorHidden: getComputedStyle(document.querySelector('.panel > header')).display === 'none' }; },
  project3d: (x, z) => { if (!M3) return null; const o = M3.origin; const v = M3.controls.target.clone(); v.set(x - o.x, M3.controls.target.y, z - o.z); v.project(M3.camera); return { ndcX: +v.x.toFixed(4), ndcY: +v.y.toFixed(4) }; },
  enterPresentation, exitPresentation, showStage, applyPreset, exportPresentation: () => exportPresentation(false), presConseq: (a, b) => { const q = presConseq(storyScen(a), storyScen(b)); return { totals: q.totals, classes: q.classes, uiMs: q.uiMs }; },
  // HYBRID-10
  get view3d() { const c = M3?.current(); return { view: m3state.view, color: m3state.color, initMs: m3state.initMs ?? null, prepMs: m3state.prepMs, switchMs: m3state.switchMs, label: $('m3Note').dataset.label ?? null, stats: M3 ? M3.stats() : null, records: c ? { buildings: c.records.buildings, roads: c.records.roads, bridges: c.records.bridges, water: c.records.water, open: c.records.open, removedGhosts: c.records.removedGhosts } : null, camera: M3 ? M3.cameraState() : null, origin: M3?.origin ?? null }; },
  setView, lookAt3d: (x, z, o) => M3?.lookAt(x, z, o), setColor3d: m => { m3state.color = m; $('m3Color').value = m; refresh3d(true); }, fit3d: w => M3?.fit(w), cameraState3d: () => M3?.cameraState(), setCameraState3d: s => M3?.setCameraState(s), fps3d: ms => M3?.measureFps(ms), orbit3d: (deg, zoom) => { if (!M3) return; const c = M3.camera; const t = M3.controls.target; const a = (deg * Math.PI) / 180; const dx = c.position.x - t.x; const dz = c.position.z - t.z; c.position.x = t.x + dx * Math.cos(a) - dz * Math.sin(a); c.position.z = t.z + dx * Math.sin(a) + dz * Math.cos(a); if (zoom) c.zoom = zoom; c.updateProjectionMatrix(); M3.controls.update(); M3.render(); }, focus3d: (x, z, zoom) => { if (!M3) return; const o = M3.origin; const t = M3.controls.target; const d = M3.camera.position.clone().sub(t); t.set(x - o.x, t.y, z - o.z); M3.camera.position.copy(t).add(d); M3.camera.zoom = zoom; M3.camera.updateProjectionMatrix(); M3.controls.update(); M3.render(); },
  // HYBRID-09
  get workspace() { return { mode: state.mode, visiblePanels: [...document.querySelectorAll('section[data-show]')].filter(el => !el.hidden).map(el => el.id || el.querySelector('h2')?.textContent?.trim().split(' ')[0] || el.dataset.show), state: previewState(), chips: [...document.querySelectorAll('#stState .chip')].map(c => c.textContent), scenario: state.scen.list.find(x => x.key === appliedKey())?.id ?? null, demo: state.demo ? { step: state.demo.step, title: DEMO[state.demo.step].title } : null }; },
  get conseq() { const q = state.conseq; return q ? (({ editedRegion, ...r }) => r)(q) : null; }, get conseqPending() { return Boolean(state.conseqPending); }, get conseqPostTiming() { return state.timing.conseqPostMs; }, demoGo, demoExit, get modeTiming() { return state.timing.modeMs; }, get conseqTiming() { return state.timing.conseqMs; },
  get mode() { return state.mode; }, get selected() { return state.selected; }, get edits() { return edits(); }, get draftKey() { return curKey(); },
  get bridgePreview() { return { key: state.bp.key, current: state.bp.key === bridgeKey(), inflight: state.bp.inflight, dirty: state.bp.dirty, result: state.bp.result }; },
  get mainPreviewPending() { return state.mp.inflight || state.mp.dirty; }, handles: id => handlesFor(id).map(h => ({ kind: h.kind, p: h.p })), draftGeometry, loadState,
  savedState, get refine() { return REFINE; }, get waterSegments() { return state.waterSegments ?? null; }, get waterLayerMs() { return state.timing.waterLayerMs ?? null; }, get fill() { return FILL; }, get regionsMs() { return state.regions?.ms ?? null; },
};
for (const el of document.querySelectorAll('[data-show]')) el.hidden = !el.dataset.show.split(' ').includes(state.mode); // HYBRID-09: contextual panels from the start
