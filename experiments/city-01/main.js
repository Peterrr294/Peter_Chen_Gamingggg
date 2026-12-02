// CITY-01 Multi-Origin World Composer page. Setup mode: place two Urban DNA origins on the shared terrain map (world-space
// metres, no snapping), with the minimum separation shown and every placement validated in the worker. World mode: the
// PLAY-01E cartographic page (full rectangular loaded terrain, Touch/Pull, GROWTH-02A playback) driven by a bounded
// automatic growth loop (one worker request in flight at a time). Debug: ?debug=cells, ?debug=dna. ?clean=1 hides markers.
import { IncrementalScheduler } from '../play-01a/scheduler.js';
import { ORIGIN_DNAS } from '../play-01a/worldConfig.js';
import { prepareScene, drawPrepared, closeScene } from '../play-01e/renderer.js';
import { drawRoads, STAGES } from '../directional-growth/construction.js';
import { drawBuilding, FOG, DEFAULT_FOG, fogCss, COLOURS } from '../play-01e/palette.js';
import { DiscoveryMask } from '../play-01e/discovery.js';
import { UrbanFrontier, RADIUS_M } from '../play-01e/frontier.js';

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const canvas = $('map'); const ctx = canvas.getContext('2d'); const root = $('world');
const workerCreatedAt=performance.now();const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const calls = new Map(); let sequence = 0; let messages = 0;
const state = { ready: false, config: null, hash: null, eventCount: 0, canUndo: false, worlds: [], scene: null, busy: false };
const metrics = { feedbackMs: [], commits: [], rejected: [], frameMs: [], longTasks: [], workerMs: [], memory: [], transitions: [], discarded: 0, disposedScenes: 0,
  drawMs: [], revealStepMs: [], maskStampMs: [], hoverFrameMs: [], maskBuildMs: [], frontierMs: [], predictions: [], disposedMasks: 0 };
const sceneCache = new Map(); let requestedVersion=0; let pendingWorld=null; let transitionRunning=false;
const discovery = query.get('discovery') !== '0';
const fog = FOG[query.get('fog')] ?? FOG[DEFAULT_FOG]; const FOG_CSS = fogCss(fog);
const debugCells = query.get('debug') === 'cells'; const debugDNA = query.get('debug') === 'dna'; const transitionOn = query.get('transition') !== '0';
const view = { s: .8, ox: 0, oz: 0, w: 1, h: 1, dpr: 1 };
const jobs = new Map(); const regionJobs = new Map(); let lastPlayback = []; let lastRegionPlayback = [];
const recent = new Map(); const failures = []; let inflight = null; let hoverState = '';
let ordered = []; let dirty = true; let hover = null; let pointer = null; let pan = null; let space = false; let gestureNumber = 0; let feedbackAt = null; let pendingFrame = []; let controlPending = false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let animation = query.get('animate') !== '0' && !reduce.matches;
const P2 = (x, z) => [(x - view.ox) * view.s, (z - view.oz) * view.s];
const worldPoint = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / view.s + view.ox, z: (e.clientY - r.top) / view.s + view.oz }; };
const line = (c, a, transform = P2, close = true) => { c.beginPath(); for (let i = 0; i < a.length; i += 2) { const p = transform(a[i], a[i + 1]); if (i) c.lineTo(...p); else c.moveTo(...p); } if (close) c.closePath(); };
const status = text => { $('status').textContent = text; };
document.documentElement.style.setProperty('--fog', FOG_CSS);

function rpc(type, payload = {}) {
  const requestId = ++sequence; messages++;
  return new Promise((resolve, reject) => { calls.set(requestId, { resolve, reject }); worker.postMessage({ type, requestId, ...payload }); });
}
worker.onmessage = ({ data }) => {
  if(data.progress){if(data.booted)metrics.workerReadyMs=performance.now()-workerCreatedAt;if(data.requestVersion===requestedVersion)status(data.phase);return;}
  const call = calls.get(data.requestId); if (!call) return; calls.delete(data.requestId);
  if (data.ok) call.resolve(data); else call.reject(new Error(data.error));
};
worker.onerror = e => { for (const c of calls.values()) c.reject(new Error(e.message)); calls.clear(); status(`Worker failed: ${e.message}. Existing worlds were not overwritten.`); };
try { new PerformanceObserver(list => metrics.longTasks.push(...list.getEntries().map(e => ({ ms: e.duration, at: e.startTime, busy: scheduler.running })))).observe({ type: 'longtask', buffered: true }); } catch { /* optional browser metric */ }

// Presentation state is attached to each prepared scene and disposed with it. Authoritative data is never touched.
async function prepare(data, current) {
  const scene = await prepareScene(data, current);
  scene.discovery = await DiscoveryMask.create(scene, fog); metrics.maskBuildMs.push(scene.discovery.buildMs);
  scene.frontierView = new UrbanFrontier(scene); metrics.frontierMs.push(scene.frontierView.refreshMs);
  scene.refused = new Set(); // lots the worker refused for lot-intrinsic reasons in this scene (cleared with the scene)
  return scene;
}
function dispose(scene) { if (!scene) return; closeScene(scene); if (scene.discovery) { scene.discovery.dispose(); metrics.disposedMasks++; } }
function fit() {
  if (!state.scene) return;
  const ss=state.scene.sources??[state.scene.origin];const xs=ss.map(s=>s.x),zs=ss.map(s=>s.z);
  view.s=Math.min(view.w/(Math.max(...xs)-Math.min(...xs)+1200),view.h/(Math.max(...zs)-Math.min(...zs)+1200));
  view.ox=(Math.max(...xs)+Math.min(...xs))/2-view.w/view.s/2;view.oz=(Math.max(...zs)+Math.min(...zs))/2-view.h/view.s/2;dirty=true;
}
function receive(packet, { refit = false } = {}) {
  Object.assign(state, packet.state); state.versions = packet.versions ?? state.versions ?? []; state.ready = true;
  if (packet.scene) { if (state.scene && state.scene !== packet.scene) { dispose(state.scene); metrics.disposedScenes++; } state.scene = packet.scene; }
  ordered = state.scene.ordered;
  $('worldLabel').textContent = `Seed ${state.config.worldSeed} · ${state.config.origins.map(o => ORIGIN_DNAS[o.dna]).join(' + ')} · version ${state.versions.findIndex(v => v.active) + 1} of ${state.versions.length}`;
  $('commitCount').textContent = `${state.eventCount} committed change${state.eventCount === 1 ? '' : 's'}${pointer?.mode === 'pull' ? ' · pointer held' : ''}`;
  $('undo').disabled = !state.canUndo || (composer.running && !composer.paused);
  renderPanel(); if (refit) fit(); dirty = true;
}
function updateGeometry(result) {
  if (!result.render) return;
  const { before, after } = result.render;
  state.scene.update(result);ordered=state.scene.ordered;
  const t=performance.now();state.scene.frontierView.refresh();metrics.frontierMs.push(performance.now()-t);
  metrics.maskStampMs.push(state.scene.discovery.addBuilding(after));
  const job = { before, after, t0: performance.now() };
  lastPlayback.push(job); if (animation) jobs.set(after.id, job);
  recent.set(after.id, { p: after.p, t0: performance.now() });
  $('replay').disabled = false; $('skip').hidden = !jobs.size && !regionJobs.size;
}
// Refusals that depend only on the lot's own rule and block (PlaySession.apply / validateBuilding), not on other commits.
const INTRINSIC = /^(No valid generated building|Self-intersecting|Footprint leaves|Footprint crosses|Invalid height)/;
const shortReason = text => text.replace(/:.*$/, '').replace(/\.$/, '').slice(0, 72);
function fail(position, reason) { if (position) failures.push({ p: { ...position }, text: shortReason(reason), t0: performance.now() }); while (failures.length > 4) failures.shift(); dirty = true; }
const usedIn = gestureId => new Set(metrics.commits.filter(c => c.gestureId === gestureId).map(c => c.target.parcelId));
const revealedAt = p => state.scene?.discovery?.availableAt(p.x, p.z);
const scheduler = new IncrementalScheduler(async intent => {
  const started = performance.now(); state.busy = true;
  const revealed = revealedAt(intent.position);
  const fv = state.scene.frontierView;
  const predicted = !revealed ? null : intent.interaction === 'touch' ? fv.touchTarget(intent.position) : fv.influence(intent.position, intent.direction, usedIn(intent.gestureId)).target;
  inflight = { kind: revealed ? 'local' : 'region', position: { ...intent.position }, predicted, t0: started }; dirty = true;
  status(revealed ? 'Computing and validating one parcel…' : 'Surveying unexplored terrain · generating one 1024 m region from the seed. This takes several seconds…');
  let packet;
  try {
    packet = await rpc('apply', { instanceId: state.config.instanceId, intent: { ...intent, parentHash: state.hash } });
    if(packet.scene)packet.scene=await prepare(packet.scene);
  } finally { inflight = null; dirty = true; }
  const arrived = performance.now(); state.busy = false;
  const result = packet.result; let reveal = null;
  if (result.accepted && result.event.target.kind === 'region' && packet.scene) reveal = packet.scene.discovery.revealJob(result.event.target.chunkId, state.scene.discovery);
  receive(packet);
  if (result.accepted) {
    updateGeometry(result);
    if (result.event.target.kind === 'region' && state.scene.composer) { composer.log.push({ kind: 'player', text: `Player ${intent.interaction} grew region ${result.event.target.chunkId} (${result.grownBy ? ORIGIN_DNAS[result.grownBy] : 'city'})` }); logEncounters(); renderPanel(); }
    if (revealed) metrics.predictions.push({ interaction: intent.interaction, predicted: predicted?.id ?? null, actual: result.event.target.parcelId ?? null });
    if (result.event.target.kind === 'region') {
      const r = state.scene.regions.find(r => r.id === result.event.target.chunkId);
      const job = { region: r, t0: performance.now(), reveal }; lastRegionPlayback.push(job); if (animation) regionJobs.set(r.id, job);
      $('replay').disabled = false;
    }
    const entry = { eventId: result.event.id, gestureId: intent.gestureId, interaction: intent.interaction, target: result.event.target, position: result.event.position, direction: result.event.direction, hash: result.stateHash, heldAtCommit: Boolean(pointer?.mode === 'pull'), requestToCommitMs: arrived - started, workerMs: packet.workerMs, timing: result.timing, at: arrived };
    metrics.commits.push(entry); pendingFrame.push(entry);
    metrics.workerMs.push(packet.workerMs);
    if (performance.memory) metrics.memory.push({ at: arrived, usedJSHeapSize: performance.memory.usedJSHeapSize });
    const tl = result.event.target.kind === 'region' ? state.transitionLog?.find(x => x.chunkId === result.event.target.chunkId) : null;
    status(tl?.status === 'transition' ? `Committed region ${tl.chunkId} · ${tl.primary === 'manhattanGrid' ? 'Manhattan' : 'Venice'} streets met ${tl.secondary === 'manhattanGrid' ? 'Manhattan' : 'Venice'} influence: ${tl.rules['keep-base'] ?? 0} kept, ${tl.rules['yield-base'] ?? 0} yielded, ${tl.rules['adopt-street'] ?? 0} adopted, ${tl.rules['negotiated-junction'] ?? 0} new junctions, ${tl.rules['lane-subdivision'] ?? 0} block lanes` : `Committed ${result.operation} · ${state.eventCount} changes`);
  } else { metrics.rejected.push(result); status(result.reason); fail(intent.position, result.reason); if (predicted && INTRINSIC.test(result.reason)) { state.scene.refused.add(predicted.id); metrics.refusedLots = state.scene.refused.size; } }
  dirty = true; return result;
}, { intervalMs: 90, onError: error => { state.busy = false; inflight = null; status(error.message); fail(hover, error.message); } });

function localIntent(e, interaction = 'pull') {
  const p = worldPoint(e); const old = pointer?.last ?? p;
  const moved = Math.hypot(p.x - old.x, p.z - old.z);
  const direction = moved > .01 ? { x: p.x - old.x, z: p.z - old.z } : pointer?.direction ?? { x: 0, z: 0 };
  if (pointer) { pointer.last = p; pointer.direction = direction; }
  return { gestureId: pointer?.gestureId, interaction, position: p, direction };
}
function beginPull() {
  if (!pointer || pointer.mode === 'pull') return;
  pointer.mode = 'pull'; lastPlayback = []; lastRegionPlayback = [];
  scheduler.begin({ gestureId: pointer.gestureId, interaction: 'pull', position: pointer.last, direction: pointer.direction });
  $('hint').textContent = 'Pulling · move to guide the next commit. Release to stop pending work.'; hoverState = 'pull'; dirty = true;
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (state.busy && !state.ready) return;
  if (e.button === 1 || e.button === 2 || space) { pan = { x: e.clientX, y: e.clientY, ox: view.ox, oz: view.oz }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('panning'); return; }
  if (composer.mode === 'setup') { if (e.button === 0) setupDown(e); return; }
  if (e.button !== 0 || !state.ready || scheduler.running || state.busy || (composer.running && !composer.paused)) { if (composer.running && !composer.paused) status('Automatic growth is running. Pause it to Touch or Pull.'); return; }
  const p = worldPoint(e); gestureNumber++;
  pointer = { id: e.pointerId, gestureId: `gesture-${gestureNumber}`, startX: e.clientX, startY: e.clientY, last: p, direction: { x: 0, z: 0 }, mode: 'press' };
  canvas.setPointerCapture(e.pointerId); hover = p; feedbackAt = performance.now(); dirty = true;
  $('hint').textContent = 'Preview · release for one change, or keep holding to continue. Geometry is validated before commit.'; hoverState = 'press';
  pointer.timer = setTimeout(beginPull, 120);
});
canvas.addEventListener('pointermove', e => {
  if (pan) { view.ox = pan.ox - (e.clientX - pan.x) / view.s; view.oz = pan.oz - (e.clientY - pan.y) / view.s; dirty = true; return; }
  if (composer.mode === 'setup') { setupMove(e); dirty = true; return; }
  hover = worldPoint(e); feedbackAt ??= performance.now();
  if (pointer) {
    const intent = localIntent(e);
    if (Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) >= 6) { clearTimeout(pointer.timer); beginPull(); }
    if (pointer.mode === 'pull') scheduler.move(intent);
  }
  dirty = true;
});
function release(e, cancelled = false) {
  if (pan) { pan = null; canvas.classList.remove('panning'); return; }
  if (composer.mode === 'setup') { void setupUp(e, cancelled); return; }
  if (!pointer) return;
  clearTimeout(pointer.timer);
  if (!cancelled && pointer.mode === 'press') {
    lastPlayback = []; lastRegionPlayback = [];
    scheduler.touch(localIntent(e, 'touch'));
  } else scheduler.release();
  pointer = null; hoverState = '';
  $('commitCount').textContent = `${state.eventCount} committed change${state.eventCount === 1 ? '' : 's'}`; dirty = true;
}
canvas.addEventListener('pointerup', e => release(e));
canvas.addEventListener('pointercancel', e => release(e, true));
canvas.addEventListener('lostpointercapture', e => { if (pointer || composer.drag) release(e, true); });
canvas.addEventListener('pointerleave', () => { if (!pointer) hover = null; dirty = true; });
canvas.addEventListener('wheel', e => {
  e.preventDefault(); const p = worldPoint(e); const r = canvas.getBoundingClientRect();
  view.s = Math.min(8, Math.max(.08, view.s * Math.exp(-e.deltaY * .001)));
  view.ox = p.x - (e.clientX - r.left) / view.s; view.oz = p.z - (e.clientY - r.top) / view.s; dirty = true;
}, { passive: false });

function clearRegionJobs() { for (const j of regionJobs.values()) state.scene?.discovery?.restore(j.reveal); regionJobs.clear(); }
async function control(type, payload = {}) {
  if(transitionRunning){status('A new world is preparing. The current camera remains free; Undo resumes after the swap.');return;}
  if (controlPending) { status('Finish the current world operation before starting another.'); return; }
  controlPending = true; state.busy = true;
  if (pointer) { clearTimeout(pointer.timer); pointer = null; }
  await scheduler.stop(); state.busy = true;
  try {
    status(type === 'create' ? 'Generating a separate world; previous histories remain stored…' : 'Restoring the recorded world…');
    const packet = await rpc(type, payload);if(packet.scene)packet.scene=await prepare(packet.scene); jobs.clear(); clearRegionJobs(); recent.clear(); lastPlayback = []; lastRegionPlayback = [];
    receive(packet, { refit: type !== 'undo' }); $('replay').disabled = true;
    status(type === 'undo' ? (packet.result ? 'Entire gesture undone.' : 'Nothing to undo.') : `Ready · Seed ${state.config.worldSeed}`);
    return packet;
  } catch (error) { status(error.message); }
  finally { state.busy = false; controlPending = false; dirty = true; }
}
function transition(text) { const el = $('transition'); el.hidden = !text; if (text) el.textContent = text; }
$('undo').addEventListener('click', () => control('undo'));
function setAnimation(value) { animation = value; $('animation').setAttribute('aria-pressed', String(value)); if (!value) { jobs.clear(); clearRegionJobs(); } dirty = true; }
setAnimation(animation); reduce.addEventListener('change', e => { if (e.matches) setAnimation(false); });
$('animation').addEventListener('click', () => setAnimation(!animation));
$('skip').addEventListener('click', () => { jobs.clear(); clearRegionJobs(); $('skip').hidden = true; dirty = true; });
$('replay').addEventListener('click', () => {
  if (!animation || scheduler.running) return;
  jobs.clear(); clearRegionJobs(); const t = performance.now();
  for (const j of lastPlayback) { jobs.set(j.after.id, { ...j, t0: t }); recent.set(j.after.id, { p: j.after.p, t0: t }); }
  for (const j of lastRegionPlayback) regionJobs.set(j.region.id, { ...j, t0: t, revealDone: false });
  $('skip').hidden = !jobs.size && !regionJobs.size; status('Replaying committed footprints and extrusion. World state is unchanged.'); dirty = true;
});
$('export').addEventListener('click', async () => {
  await scheduler.stop(); const packet = await rpc('export');
  const url = URL.createObjectURL(new Blob([JSON.stringify(packet.result, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'city-01-world-versions.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
});
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); void control('undo'); }
  if (e.code === 'Space') { e.preventDefault(); space = true; }
  if (e.key === 'Escape') { if (pointer) { clearTimeout(pointer.timer); pointer = null; } scheduler.release(); }
  if (e.key === 'Enter' && e.target === root && state.ready && !scheduler.running) { gestureNumber++; lastPlayback = []; lastRegionPlayback = []; scheduler.touch({ interaction: 'touch', gestureId: `gesture-${gestureNumber}`, position: hover ?? { x: view.ox + view.w / view.s / 2, z: view.oz + view.h / view.s / 2 }, direction: { x: 0, z: 0 } }); }
});
addEventListener('keyup', e => { if (e.code === 'Space') space = false; });
addEventListener('blur', () => { space = false; pan = null; if (pointer) { clearTimeout(pointer.timer); pointer = null; } scheduler.release(); });

const footprintMs = STAGES.find(s => s[0] === 'building footprints').slice(1).reduce((a, b) => b - a)*.06;
const extrusionMs = STAGES.find(s => s[0] === '3D extrusion').slice(1).reduce((a, b) => b - a)*.27;
// Fog front spans the real 'terrain and water' + 'roads' stages of the GROWTH-02A sequence (0–1600 ms).
const REVEAL_MS = STAGES.find(s => s[0] === 'roads')[2]; const HIGHLIGHT_MS = 900; const FAILURE_MS = 2400;
const cellOf = p => ({ gx: Math.round(p.x / 1024), gy: Math.round(p.z / 1024) });
function setHint(next, text) { if (hoverState === next || (next === '' && hoverState === 'pull')) return; hoverState = next; $('hint').textContent = text; }

// GROWTH-02A region playback on recorded artifacts. Settled regions keep their pre-rendered bitmaps (painter order by z);
// only the region being presented is drawn stage by stage, with only its own buildings (PLAY-01B redrew every building).
const insideRegion = (b, r) => b.p[0] >= r.grid.originX - 512 && b.p[0] <= r.grid.originX + 512 && b.p[1] >= r.grid.originZ - 512 && b.p[1] <= r.grid.originZ + 512;
// Lots inside a region whose playback has not yet reached its parcel stage are not presented yet.
const PARCELS_DONE_MS = STAGES.find(s => s[0] === 'parcels')[2];
function presenting(p, now) { for (const [id, j] of regionJobs) { const r = j.region; if (now - j.t0 < PARCELS_DONE_MS && Math.abs(p.x - r.grid.originX) <= 512 && Math.abs(p.z - r.grid.originZ) <= 512) return true; } return false; }
function drawRegionStage(r, now) {
  const job = regionJobs.get(r.id); if (!job) return false;
  const elapsed = now - job.t0; if (elapsed >= 4400) return false;
  const [x, y] = P2(r.grid.originX - 512, r.grid.originZ - 512); const w = 1024 * view.s;
  ctx.save(); ctx.fillStyle = FOG_CSS; ctx.fillRect(x, y, w, w); ctx.globalAlpha = Math.min(1, elapsed / 350); ctx.drawImage(r.terrain, x, y, w, w); ctx.restore();
  if (elapsed >= 350) drawRoads(ctx, r.roads.slice(0, Math.ceil(r.roads.length * Math.min(1, (elapsed - 350) / 1250))), P2, view.s);
  ctx.strokeStyle = '#746d6044'; ctx.lineWidth = .6;
  if (elapsed >= 1600) for (const p of r.blocks) { line(ctx, p); ctx.stroke(); }
  if (elapsed >= 2100) for (const p of r.parcels.slice(0, Math.ceil(r.parcels.length * Math.min(1, (elapsed - 2100) / 900)))) { line(ctx, p); ctx.stroke(); }
  if (elapsed < 3000) return true;
  if (job.buildingsFor !== ordered) { job.buildings = ordered.filter(b => insideRegion(b, r)); job.buildingsFor = ordered; }
  const k = Math.min(1, Math.max(0, (elapsed - 3500) / 900));
  for (const b of job.buildings) {
    const j = jobs.get(b.id); let height = b.h * k;
    if (j) { const f = Math.min(1, Math.max(0, (now - j.t0 - footprintMs) / extrusionMs)); height = (j.before?.h ?? 0) + (j.after.h - (j.before?.h ?? 0)) * (1 - (1 - f) ** 3); if (f === 1) jobs.delete(b.id); }
    drawBuilding(ctx, b, P2, view.s, height);
  }
  return true;
}
function drawWorld(now) {
  drawPrepared(ctx, state.scene, view, jobs, { footprintMs, extrusionMs }, FOG_CSS, regionJobs.size ? r => drawRegionStage(r, now) : null);
  for (const [id, job] of regionJobs) if (now - job.t0 >= 4400) regionJobs.delete(id);
}
// ESTABLISHED: committed geometry above. GROWING (committed, presenting): warm highlight on the affected lot only.
function drawCommitted(now) {
  for (const [id, h] of recent) {
    const t = (now - h.t0) / HIGHLIGHT_MS; if (t >= 1) { recent.delete(id); continue; }
    ctx.save(); line(ctx, h.p); ctx.globalAlpha = 1 - t; ctx.fillStyle = 'rgba(214,158,96,.35)'; ctx.fill(); ctx.strokeStyle = COLOURS.committed; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
}
// Urban growth frontier: vacant legal lots adjoining committed buildings (persistent, restrained).
function drawFrontier(mask, now) {
  const fv = state.scene.frontierView; if (!fv || view.s < .12) return;
  const x0 = view.ox, z0 = view.oz, x1 = view.ox + view.w / view.s, z1 = view.oz + view.h / view.s;
  ctx.save(); ctx.fillStyle = COLOURS.frontier; ctx.strokeStyle = COLOURS.frontierEdge; ctx.lineWidth = debugCells ? 1.5 : .8;
  for (const c of fv.lots) {
    if (state.scene.refused.has(c.id) || (regionJobs.size && presenting(c.position, now))) continue;
    if (c.box[2] < x0 || c.box[0] > x1 || c.box[3] < z0 || c.box[1] > z1) continue;
    const vis = 1 - mask.presentationAt(c.position.x, c.position.z); if (vis <= .02) continue;
    ctx.globalAlpha = vis; line(ctx, c.p); ctx.fill(); if (view.s >= .5 || debugCells) ctx.stroke();
  }
  ctx.restore();
}
function drawDebug() {
  ctx.save(); ctx.strokeStyle = COLOURS.debugData; ctx.lineWidth = 1.5;
  for (const r of state.scene.regions) { const [x, y] = P2(r.grid.originX - 512, r.grid.originZ - 512); ctx.strokeRect(x, y, 1024 * view.s, 1024 * view.s); }
  ctx.setLineDash([5, 7]);
  for (const c of state.scene.frontier) { const [x, y] = P2(c.gx * 1024 - 512, c.gy * 1024 - 512); ctx.strokeStyle = c.status === 'eligible' ? COLOURS.debugCell : COLOURS.debugRefused; ctx.strokeRect(x, y, 1024 * view.s, 1024 * view.s); }
  ctx.restore();
}
// ?debug=dna: sampled secondary-DNA influence (heat), edge provenance and negotiation records. Debug only.
const TAGC = { kept: 'rgba(40,44,52,.9)', adopted: '#1f6fb2', stitch: '#8a3fb0', lane: '#0f9a8a' };
const RECC = { 'yield-base': '#b23a2f', 'negotiated-junction': '#d9822b', 'stitch-connector': '#8a3fb0', 'refuse-shallow-crossing': '#7a1f1f', 'refuse-duplicate': '#777', 'refuse-stitch': '#777', 'adopt-street': '#1f6fb2', 'adopt-canal': '#1f6fb2', 'refuse-lane': '#777', 'refuse-inland-venice-street': '#bbb' };
function drawDNA() {
  for (const t of state.scene.transition ?? []) {
    const c = t.grid.size / t.grid.n; ctx.save(); ctx.globalAlpha = .38;
    for (let j = 0; j < t.grid.n; j++) for (let i = 0; i < t.grid.n; i++) { const w = t.field[j * t.grid.n + i]; const v = t.secondary === 'veniceWaterNetwork' ? w : 1 - w; ctx.fillStyle = `rgb(${Math.round(60 + 170 * (1 - v))},${Math.round(120 + 40 * v)},${Math.round(90 + 150 * v)})`; const [x, y] = P2(t.grid.x0 + i * c, t.grid.z0 + j * c); ctx.fillRect(x, y, c * view.s + .5, c * view.s + .5); }
    ctx.restore(); ctx.save(); ctx.lineCap = 'round';
    for (const e of t.edges) { ctx.strokeStyle = TAGC[e.t]; ctx.lineWidth = e.t === 'kept' ? 2 : 3; line(ctx, e.p, P2, false); ctx.stroke(); }
    for (const r of t.records) { if (r.rule === 'keep-base' || r.rule === 'adopt-street' || r.rule === 'adopt-canal' || r.rule === 'lane-subdivision' || r.rule === 'no-lane-block-short' || r.rule === 'refuse-inland-venice-street') continue; const q = P2(r.x, r.z); ctx.strokeStyle = RECC[r.rule] ?? '#333'; ctx.lineWidth = 2; ctx.beginPath(); if (r.rule === 'negotiated-junction') ctx.arc(...q, 6, 0, Math.PI * 2); else { ctx.moveTo(q[0] - 4, q[1] - 4); ctx.lineTo(q[0] + 4, q[1] + 4); ctx.moveTo(q[0] + 4, q[1] - 4); ctx.lineTo(q[0] - 4, q[1] + 4); } ctx.stroke(); }
    const [lx, ly] = P2(t.grid.x0 + 8, t.grid.z0 + 8); ctx.font = '12px system-ui'; const text = `${t.id} · base ${t.primary === 'manhattanGrid' ? 'Manhattan' : 'Venice'} (grew from ${t.parentSide}) · ` + Object.entries(t.rules).map(([k, v]) => `${k} ${v}`).join(' · ');
    ctx.fillStyle = 'rgba(251,250,247,.92)'; ctx.fillRect(lx, ly, ctx.measureText(text).width + 12, 20); ctx.fillStyle = '#22252b'; ctx.fillText(text, lx + 6, ly + 14); ctx.restore();
  }
}
// ---------- PLAY-01E map layer (screen space; no authoritative data involved) ----------
// Coordinates are projected world-space metres: Easting E = x, Northing N = -z (screen up is north). The generated world
// has no geographic reference, so no latitude/longitude is shown. The camera never rotates: north stays screen-up.
const NICE = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000];
const fmtM = v => `${v < 0 ? '-' : ''}${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
export function scaleBar(s, minPx = 80, maxPx = 200) { const m = NICE.find(n => n * s >= minPx && n * s <= maxPx) ?? NICE.find(n => n * s >= minPx) ?? NICE.at(-1); return { metres: m, px: m * s }; }
export function graticuleStep(s, minPx = 110) { return NICE.find(n => n * s >= minPx) ?? NICE.at(-1); }
const mapState = { step: 0, bar: null };
function drawMap() {
  const s = view.s; const step = graticuleStep(s); mapState.step = step;
  const x0 = Math.floor(view.ox / step) * step, x1 = view.ox + view.w / s, z0 = Math.floor(view.oz / step) * step, z1 = view.oz + view.h / s;
  ctx.save(); ctx.strokeStyle = 'rgba(36,48,62,.12)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = x0; x <= x1; x += step) { const X = Math.round((x - view.ox) * s) + .5; ctx.moveTo(X, 0); ctx.lineTo(X, view.h); }
  for (let z = z0; z <= z1; z += step) { const Y = Math.round((z - view.oz) * s) + .5; ctx.moveTo(0, Y); ctx.lineTo(view.w, Y); }
  ctx.stroke(); ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.6)';
  ctx.textAlign = 'left'; for (let x = x0; x <= x1; x += step) ctx.fillText(`E ${fmtM(x)}`, Math.round((x - view.ox) * s) + 3, view.h - 6);
  ctx.textAlign = 'right'; for (let z = z0; z <= z1; z += step) ctx.fillText(`N ${fmtM(-z)}`, view.w - 4, Math.round((z - view.oz) * s) - 3);
  // compass rose (top right): north is screen-up because the camera has no rotation
  const cx = view.w - 46, cy = 46, r = 24; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(36,48,62,.35)'; ctx.stroke();
  ctx.fillStyle = '#22252b'; ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#22252b'; ctx.beginPath(); ctx.moveTo(cx, cy + r); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.stroke();
  ctx.font = '600 10px system-ui, sans-serif'; ctx.fillText('N', cx, cy - r - 2); ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.75)'; ctx.fillText('S', cx, cy + r + 9); ctx.fillText('E', cx + r + 5, cy + 3); ctx.fillText('W', cx - r - 5, cy + 3);
  // scale bar, cursor Easting/Northing and world identity (bottom left)
  const bar = scaleBar(s); mapState.bar = bar; const bx = 16, by = view.h - 26; const id = composer.mode === 'setup' ? `Seed ${composer.seed} · World Composer · ${composer.origins.length} of 2 origins placed` : state.config ? `Seed ${state.config.worldSeed} · ${state.config.origins.map(o => ORIGIN_DNAS[o.dna]).join(' + ')}` : '';
  const coord = hover ? `E ${fmtM(hover.x)} m · N ${fmtM(-hover.z)} m` : 'E — · N —'; mapState.coord = coord;
  ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; const wBox = Math.max(bar.px + 70, ctx.measureText(coord).width, ctx.measureText(id).width) + 20;
  ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.fillRect(bx - 8, by - 52, wBox, 72);
  ctx.fillStyle = '#22252b'; ctx.fillText(id, bx, by - 36); ctx.fillStyle = 'rgba(36,48,62,.85)'; ctx.fillText(coord, bx, by - 20);
  ctx.fillStyle = '#22252b'; ctx.fillRect(bx, by, bar.px / 2, 4); ctx.strokeStyle = '#22252b'; ctx.lineWidth = 1; ctx.strokeRect(bx + .5, by + .5, bar.px, 4);
  ctx.fillText(`${bar.metres.toLocaleString('en-US')} m`, bx + bar.px + 8, by + 6); ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.6)'; ctx.fillText('projected world grid · metres', bx, by + 15);
  ctx.restore();
}
// Hover / pull feedback. Provisional = dashed outline only; nothing here looks like committed geometry.
function drawFeedback(now, mask) {
  const fv = state.scene.frontierView;
  if (inflight?.kind === 'region') { // GROWING (being calculated): survey glow at the request, inside the fog
    const q = P2(inflight.position.x, inflight.position.z); const r = 180 * view.s; const pulse = reduce.matches ? .3 : .26 + .1 * Math.sin((now - inflight.t0) / 260);
    const g = ctx.createRadialGradient(...q, 0, ...q, r); g.addColorStop(0, `rgba(${COLOURS.survey.join(',')},${pulse})`); g.addColorStop(1, `rgba(${COLOURS.survey.join(',')},0)`);
    ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
  }
  if (inflight?.kind === 'local' && inflight.predicted) { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = COLOURS.provisional; ctx.lineWidth = 2; line(ctx, inflight.predicted.p); ctx.stroke(); ctx.restore(); }
  if (hover && !pan) {
    const q = P2(hover.x, hover.z); const known = mask.availableAt(hover.x, hover.z) && mask.presentationAt(hover.x, hover.z) < .9;
    if (!known && mask.availableAt(hover.x, hover.z)) { setHint('fog-data', 'Not yet known · grow streets or buildings nearby to extend what the city knows here.'); }
    if (!known && !mask.availableAt(hover.x, hover.z)) {
      const cell = cellOf(hover); const eligible = state.scene.frontier.some(c => c.gx === cell.gx && c.gy === cell.gy && c.status === 'eligible');
      if (eligible && !inflight) {
        const r = 150 * view.s; const g = ctx.createRadialGradient(...q, 0, ...q, r); g.addColorStop(0, `rgba(${COLOURS.survey.join(',')},.32)`); g.addColorStop(1, `rgba(${COLOURS.survey.join(',')},0)`);
        ctx.fillStyle = g; ctx.fillRect(q[0] - r, q[1] - r, 2 * r, 2 * r);
        ctx.strokeStyle = COLOURS.provisional; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(...q, 8, 0, Math.PI * 2); ctx.stroke();
        setHint('fog-eligible', 'Unexplored · click to survey: the seed generates this 1,024 m region (several seconds).');
      } else if (!inflight) {
        ctx.strokeStyle = 'rgba(60,66,74,.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(...q, 6, 0, Math.PI * 2); ctx.stroke();
        setHint('fog-blocked', 'Unexplored · not reachable yet. Survey from the edge of revealed terrain.');
      }
    } else if (known) {
      const pull = pointer?.mode === 'pull'; const d = pull ? pointer.direction : { x: 0, z: 0 };
      const { rows, target } = fv.influence(hover, d, pull ? usedIn(pointer.gestureId) : undefined);
      const touch = pull ? null : fv.touchTarget(hover);
      ctx.save(); // local influence area: the real 120 m solver radius, tinted by distance
      for (const row of rows) { if (regionJobs.size && presenting(row.c.position, now)) continue; const a = .13 * (1 - row.distance / RADIUS_M) * (1 - mask.presentationAt(row.c.position.x, row.c.position.z)); if (a <= .01) continue; ctx.fillStyle = `rgba(${COLOURS.influence.join(',')},${a})`; line(ctx, row.c.p); ctx.fill(); }
      ctx.beginPath(); ctx.arc(...q, RADIUS_M * view.s, 0, Math.PI * 2); ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(168,101,46,.45)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      const candidate = touch ?? (pull ? target : null); const next = candidate && !(regionJobs.size && presenting(candidate.position, now)) ? candidate : null;
      if (next && !inflight) { ctx.setLineDash(touch ? [] : [4, 4]); ctx.strokeStyle = COLOURS.provisional; ctx.lineWidth = 2; line(ctx, next.p); if (pointer) { ctx.fillStyle = 'rgba(196,132,70,.18)'; ctx.fill(); } ctx.stroke(); }
      if (!next && !pull) { ctx.strokeStyle = 'rgba(120,110,96,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(...q, 7, 0, Math.PI * 2); ctx.stroke(); }
      if (pull && Math.hypot(d.x, d.z) > .01) { const l = Math.hypot(d.x, d.z); ctx.strokeStyle = COLOURS.provisional; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...q); ctx.lineTo(q[0] + d.x / l * 52, q[1] + d.z / l * 52); ctx.stroke(); }
      ctx.restore();
      if (!pointer) setHint(touch ? 'lot' : rows.length ? 'influence' : 'none', touch ? (touch.floors ? `Lot · ${touch.floors} of ${touch.maxFloors} floors · click to add one floor, hold to keep growing.` : 'Vacant legal lot · click to build, hold and move to extend the city.') : rows.length ? `No lot under the cursor · hold and move to pull from ${rows.length} eligible lots within ${RADIUS_M} m.` : 'Revealed terrain · no eligible lot within reach (water, roads, reserves or height limits).');
    }
  }
  if (!hover && !pointer) setHint('', 'Click a lot to grow. Hold and move to guide the next change. Click the unexplored edge to survey.');
  for (let i = failures.length - 1; i >= 0; i--) { // brief, legible failure reason at the place it happened
    const f = failures[i]; const t = (now - f.t0) / FAILURE_MS; if (t >= 1) { failures.splice(i, 1); continue; }
    const q = P2(f.p.x, f.p.z); ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 2);
    ctx.strokeStyle = COLOURS.failure; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(q[0] - 6, q[1] - 6); ctx.lineTo(q[0] + 6, q[1] + 6); ctx.moveTo(q[0] + 6, q[1] - 6); ctx.lineTo(q[0] - 6, q[1] + 6); ctx.stroke();
    ctx.font = '12px system-ui, sans-serif'; const w = ctx.measureText(f.text).width + 14; ctx.fillStyle = 'rgba(251,250,247,.94)'; ctx.fillRect(q[0] + 12, q[1] - 22, w, 22); ctx.fillStyle = COLOURS.failure; ctx.fillText(f.text, q[0] + 19, q[1] - 7);
    ctx.restore();
  }
}
function draw() {
  const t0 = performance.now();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = FOG_CSS; ctx.fillRect(0, 0, view.w, view.h);
  drawOverview();
  if (composer.mode === 'setup' || !state.scene) { drawComposer(performance.now()); drawMap(); if (feedbackAt !== null) { metrics.feedbackMs.push(performance.now() - feedbackAt); feedbackAt = null; } metrics.drawMs.push(performance.now() - t0); if (metrics.drawMs.length > 4000) metrics.drawMs.shift(); return; }
  const now = performance.now(); const mask = state.scene.discovery;
  for (const j of regionJobs.values()) if (j.reveal && !j.revealDone) { const ts = performance.now(); const p = Math.min(1, (now - j.t0) / REVEAL_MS); j.revealDone = !mask.stepReveal(j.reveal, 1 - (1 - p) ** 2); metrics.revealStepMs.push(performance.now() - ts); if (metrics.revealStepMs.length > 4000) metrics.revealStepMs.shift(); }
  drawWorld(now); drawFrontier(mask, now); drawCommitted(now);
  mask.draw(ctx, view, debugCells ? .55 : 1);
  if (debugCells) drawDebug();
  if (debugDNA) drawDNA();
  drawFeedback(now, mask);
  drawEncounters(now); drawComposer(now);
  drawMap();
  if (feedbackAt !== null) { metrics.feedbackMs.push(now - feedbackAt); feedbackAt = null; if (metrics.feedbackMs.length > 4000) metrics.feedbackMs.shift(); }
  for (const entry of pendingFrame.splice(0)) { entry.firstVisibleAt = now; entry.receiptToVisibleMs = now - entry.at; }
  $('skip').hidden = !jobs.size && !regionJobs.size;
  metrics.drawMs.push(performance.now() - t0); if (metrics.drawMs.length > 4000) metrics.drawMs.shift();
}
// ---------- CITY-01 World Composer (setup mode + automatic growth loop). Presentation and requests only. ----------
const DNA_COLOUR = { manhattanGrid: '#2f5d8a', veniceWaterNetwork: '#1c8577' };
const clean = query.get('clean') === '1';
const composer = { mode: 'setup', seed: Number(query.get('seed') ?? 6202), dna: 'manhattanGrid', origins: [], overview: null, hover: null, drag: null, failure: null,
  running: false, paused: false, stepping: false, log: [], minSepM: 4096, result: null, timings: { steps: [], validations: [] }, seenEncounters: new Set() };
const until = test => new Promise(resolve => { const tick = () => test() ? resolve() : setTimeout(tick, 60); tick(); });
const fmtEN = p => `E ${fmtM(p.x)} · N ${fmtM(-p.z)}`;
function fitExtent() { const o = composer.overview; if (!o) return; const e = o.extent; view.s = Math.min(view.w / (e.x1 - e.x0), view.h / (e.z1 - e.z0)) * .96; view.ox = (e.x0 + e.x1) / 2 - view.w / view.s / 2; view.oz = (e.z0 + e.z1) / 2 - view.h / view.s / 2; dirty = true; }
function drawOverview() {
  const o = composer.overview; if (!o) return; const e = o.extent; const [x, y] = P2(e.x0, e.z0); const w = (e.x1 - e.x0) * view.s, h = (e.z1 - e.z0) * view.s;
  ctx.save(); ctx.globalAlpha = composer.mode === 'setup' ? 1 : .45; ctx.imageSmoothingEnabled = true; ctx.drawImage(o.bitmap, x, y, w, h); ctx.restore();
  ctx.save(); ctx.strokeStyle = 'rgba(36,48,62,.45)'; ctx.setLineDash([6, 4]); ctx.strokeRect(Math.round(x) + .5, Math.round(y) + .5, Math.round(w), Math.round(h));
  ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.7)'; ctx.fillText(composer.mode === 'setup' ? 'study extent · shared terrain sampled every 16 m' : 'terrain preview outside generated regions', x + 6, y + 14); ctx.restore();
}
// Quick client check (distance and extent only). The worker repeats it with the terrain rules before anything is placed.
function quickCheck(dna, p) {
  const e = composer.overview?.extent; const reasons = [];
  if (e && (p.x < e.x0 + 512 || p.x > e.x1 - 512 || p.z < e.z0 + 512 || p.z > e.z1 - 512)) reasons.push('Outside the study extent.');
  for (const o of composer.origins) if (o.dna !== dna) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < composer.minSepM) reasons.push(`${Math.round(d).toLocaleString('en-US')} m from ${ORIGIN_DNAS[o.dna]}; ${composer.minSepM.toLocaleString('en-US')} m required.`); }
  return reasons;
}
function marker(o, { ghost = false, bad = false, index = 0 } = {}) {
  const q = P2(o.x, o.z); const col = bad ? COLOURS.failure : DNA_COLOUR[o.dna];
  ctx.save(); ctx.globalAlpha = ghost ? .7 : 1; ctx.fillStyle = ghost ? 'rgba(251,250,247,.75)' : col; ctx.strokeStyle = col; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(...q, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = ghost ? col : '#fff'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ghost ? '+' : String(index), q[0], q[1] + 3.5);
  const label = `${ORIGIN_DNAS[o.dna]}${ghost ? '' : ` · ${fmtEN(o)}`}`; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; const w = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(251,250,247,.92)'; ctx.fillRect(q[0] + 13, q[1] - 9, w, 18); ctx.fillStyle = col; ctx.fillText(label, q[0] + 18, q[1] + 4); ctx.restore();
}
function drawComposer() {
  if (clean && composer.mode !== 'setup') return;
  const setup = composer.mode === 'setup';
  if (setup) for (const o of composer.origins) { // minimum separation: other origins must lie outside this ring
    const q = P2(o.x, o.z); ctx.save(); ctx.setLineDash([7, 5]); ctx.strokeStyle = DNA_COLOUR[o.dna]; ctx.globalAlpha = .8; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(...q, composer.minSepM * view.s, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = .07; ctx.fillStyle = DNA_COLOUR[o.dna]; ctx.fill(); ctx.globalAlpha = .55; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.arc(...q, (o.influenceRadiusM ?? 1200) * view.s, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  composer.origins.forEach((o, i) => marker(o, { index: i + 1 }));
  if (setup && composer.hover && !composer.drag && !composer.origins.some(o => o.dna === composer.dna)) {
    const reasons = quickCheck(composer.dna, composer.hover); marker({ dna: composer.dna, ...composer.hover }, { ghost: true, bad: reasons.length > 0 });
    if (reasons.length) { const q = P2(composer.hover.x, composer.hover.z); ctx.save(); ctx.font = '12px system-ui, sans-serif'; const w = ctx.measureText(reasons[0]).width + 14; ctx.fillStyle = 'rgba(251,250,247,.95)'; ctx.fillRect(q[0] + 13, q[1] + 12, w, 22); ctx.fillStyle = COLOURS.failure; ctx.fillText(reasons[0], q[0] + 20, q[1] + 27); ctx.restore(); }
  }
  const f = composer.failure; if (setup && f) {
    const q = P2(f.p.x, f.p.z); ctx.save(); ctx.strokeStyle = COLOURS.failure; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(q[0] - 7, q[1] - 7); ctx.lineTo(q[0] + 7, q[1] + 7); ctx.moveTo(q[0] + 7, q[1] - 7); ctx.lineTo(q[0] - 7, q[1] + 7); ctx.stroke();
    ctx.font = '12px system-ui, sans-serif'; const lines = f.reasons.slice(0, 3); const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16;
    ctx.fillStyle = 'rgba(251,250,247,.96)'; ctx.fillRect(q[0] + 12, q[1] - 10, w, 8 + lines.length * 17); ctx.fillStyle = COLOURS.failure; lines.forEach((l, i) => ctx.fillText(l, q[0] + 20, q[1] + 6 + i * 17)); ctx.restore();
  }
}
// Real encounter evidence on the map: recorded cross-city road joins (the worker's connection records), not a drawing.
function drawEncounters() {
  if (clean || !state.scene?.composer) return;
  for (const e of state.scene.composer.encounters) for (const [k, j] of e.joins.entries()) {
    const q = P2(j.x, j.z); ctx.save(); ctx.strokeStyle = '#b4532a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(...q, Math.max(7, 14 * Math.min(1, view.s)), 0, Math.PI * 2); ctx.stroke();
    if (k) { ctx.restore(); continue; }
    ctx.fillStyle = 'rgba(251,250,247,.92)'; ctx.font = '11px system-ui, sans-serif'; const t = e.joins.length > 1 ? `${e.joins.length} cross-city road joins` : 'cross-city road join'; const w = ctx.measureText(t).width + 10; ctx.fillRect(q[0] + 16, q[1] - 9, w, 18); ctx.fillStyle = '#8c4f22'; ctx.fillText(t, q[0] + 21, q[1] + 4); ctx.restore();
  }
}
async function validate(dna, p) {
  const t = performance.now(); const others = composer.origins.filter(o => o.dna !== dna).map(({ dna, x, z }) => ({ dna, x, z }));
  const packet = await rpc('validate', { worldSeed: composer.seed, dna, x: p.x, z: p.z, others }); composer.timings.validations.push(performance.now() - t); return packet.result;
}
async function place(dna, p, from = null) {
  status('Checking the terrain under this origin…');
  const v = await validate(dna, p);
  if (!v.ok) {
    composer.failure = { p: { ...p }, dna, reasons: v.reasons }; if (from) Object.assign(composer.origins.find(o => o.dna === dna), from);
    status(`${ORIGIN_DNAS[dna]} cannot be placed here: ${v.reasons[0]}`); renderPanel(); dirty = true; return v;
  }
  composer.failure = null; const entry = { dna, x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, influenceRadiusM: 1200, validation: v };
  const i = composer.origins.findIndex(o => o.dna === dna); if (i >= 0) composer.origins[i] = entry; else composer.origins.push(entry);
  status(`${ORIGIN_DNAS[dna]} placed at ${fmtEN(entry)} m · ${Math.round(v.opportunity.buildableShare * 100)} % buildable founding region${v.notes.length ? ' · ' + v.notes[0] : ''}`);
  if (i < 0 && composer.origins.length < 2) { composer.dna = dna === 'manhattanGrid' ? 'veniceWaterNetwork' : 'manhattanGrid'; for (const r of document.querySelectorAll('input[name=dna]')) r.checked = r.value === composer.dna; }
  renderPanel(); dirty = true; return v;
}
const hitOrigin = e => { const r = canvas.getBoundingClientRect(); return composer.origins.find(o => { const q = P2(o.x, o.z); return Math.hypot(q[0] - (e.clientX - r.left), q[1] - (e.clientY - r.top)) <= 14; }); };
function setupDown(e) {
  const hit = hitOrigin(e); const p = worldPoint(e);
  if (hit) { composer.drag = { dna: hit.dna, from: { x: hit.x, z: hit.z } }; canvas.setPointerCapture(e.pointerId); status(`Moving ${ORIGIN_DNAS[hit.dna]} · release to validate the new position.`); return; }
  void place(composer.dna, p);
}
function setupMove(e) { const p = worldPoint(e); composer.hover = p; hover = p; if (composer.drag) Object.assign(composer.origins.find(o => o.dna === composer.drag.dna), { x: p.x, z: p.z }); }
async function setupUp(e, cancelled) {
  const d = composer.drag; if (!d) return; composer.drag = null; const o = composer.origins.find(x => x.dna === d.dna);
  if (cancelled) { Object.assign(o, d.from); dirty = true; return; }
  await place(d.dna, { x: o.x, z: o.z }, d.from);
}
function removeOrigin(dna) { composer.origins = composer.origins.filter(o => o.dna !== dna); composer.failure = null; composer.dna = dna; for (const r of document.querySelectorAll('input[name=dna]')) r.checked = r.value === dna; status(`${ORIGIN_DNAS[dna]} removed.`); renderPanel(); dirty = true; }
const LOGC = { origin: '#22252b', establish: '#2f5d8a', approach: '#5e6268', meet: '#8c4f22', player: '#744220', encounter: '#b4532a', done: '#1c6b3f', partial: '#9a403f', refused: '#9a403f' };
function renderPanel() {
  const setup = composer.mode === 'setup';
  $('setupPanel').hidden = !setup; $('growthPanel').hidden = setup;
  $('originList').replaceChildren(...composer.origins.map((o, i) => { const li = document.createElement('li'); li.innerHTML = `<span class="dot" style="background:${DNA_COLOUR[o.dna]}"></span><span><b>${i + 1} · ${ORIGIN_DNAS[o.dna]}</b><br><small>${fmtEN(o)} m · ${Math.round(o.validation.opportunity.buildableShare * 100)} % buildable · ${o.validation.openNeighbours}/4 open neighbours</small></span>`; const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Remove'; b.addEventListener('click', () => removeOrigin(o.dna)); li.append(b); return li; }));
  const pairDist = composer.origins.length === 2 ? Math.hypot(composer.origins[0].x - composer.origins[1].x, composer.origins[0].z - composer.origins[1].z) : null;
  $('placementMsg').textContent = composer.failure ? `Not placed: ${composer.failure.reasons.join(' ')}` : composer.origins.length < 2 ? `Click the map to place ${ORIGIN_DNAS[composer.dna]}. Drag a marker to move it.` : `Separation ${Math.round(pairDist).toLocaleString('en-US')} m. ${composer.origins[1].validation.notes[0] ?? composer.origins[1].validation.corridors?.[0]?.text ?? ''}`;
  $('placementMsg').classList.toggle('bad', Boolean(composer.failure));
  $('generate').disabled = composer.origins.length !== 2 || composer.running;
  $('seed').disabled = composer.origins.length > 0; $('loadSeed').disabled = composer.origins.length > 0;
  $('phase').textContent = composer.running ? (composer.paused ? 'Paused · Touch or Pull to influence growth, then resume.' : 'Growing · both cities use the same generators; each step is one validated region.') : composer.result ? (composer.result.partial ? `Stopped with a partial result: ${composer.result.reason}` : `Settled: ${composer.result.reason}`) : '';
  $('pause').textContent = composer.paused ? 'Resume' : 'Pause'; $('pause').disabled = !composer.running;
  $('editOrigins').disabled = composer.running && !composer.paused;
  if (state.ready) $('undo').disabled = !state.canUndo || (composer.running && !composer.paused);
  $('growthLog').replaceChildren(...composer.log.slice(-12).map(l => { const li = document.createElement('li'); li.style.borderColor = LOGC[l.kind] ?? '#999'; li.textContent = l.text; return li; }));
}
function logEncounters() {
  for (const e of state.scene.composer.encounters) if (!composer.seenEncounters.has(e.id)) { composer.seenEncounters.add(e.id); composer.log.push({ kind: 'encounter', text: `Encounter · ${e.level} in ${e.region} (grown by ${ORIGIN_DNAS[e.grownBy]}): ${e.joins.length} cross-city road join${e.joins.length === 1 ? '' : 's'}${e.path.length ? `, core-to-core path through ${e.path.length} regions` : ''}` }); }
}
async function generateWorld() {
  if (composer.running || composer.origins.length !== 2) return;
  const origins = composer.origins.map(({ dna, x, z }) => ({ dna, x, z })); const t0 = performance.now();
  composer.mode = 'world'; composer.running = true; composer.paused = false; composer.result = null; composer.log = []; composer.seenEncounters = new Set(); composer.timings.steps = [];
  if (pointer) { clearTimeout(pointer.timer); pointer = null; } await scheduler.stop(); renderPanel(); state.busy = true; composer.stepping = true; dirty = true;
  status('Generating both founding regions with the shared pipeline (worker)…'); let packet;
  try { packet = await rpc('compose', { composer: { worldSeed: composer.seed, origins } }); packet.scene = await prepare(packet.scene); }
  catch (error) { composer.mode = 'setup'; composer.running = false; composer.stepping = false; state.busy = false; status(error.message); renderPanel(); return; }
  jobs.clear(); clearRegionJobs(); recent.clear(); failures.length = 0; lastPlayback = []; lastRegionPlayback = [];
  receive(packet, { refit: true }); state.busy = false; hoverState = 'auto'; $('hint').textContent = 'Both cities grow automatically. Pause to Touch or Pull; drag with the right button to pan, wheel to zoom.'; composer.timings.compose = { requestToSceneMs: performance.now() - t0, workerMs: packet.workerMs, initMs: packet.result.initMs };
  const tFirst = performance.now(); for (const r of state.scene.regions) { const job = { region: r, t0: performance.now() }; lastRegionPlayback.push(job); if (animation) regionJobs.set(r.id, job); }
  composer.log.push(...packet.result.establishment.map(e => ({ kind: 'origin', text: `${ORIGIN_DNAS[e.dna]} founded in ${e.chunkId}: ${e.streets} streets${e.canals ? `, ${e.canals} canals` : ''}, ${e.blocks} blocks, ${e.buildings} buildings${e.viable ? '' : ' · weak standalone fabric'}` })));
  composer.timings.firstVisibleMs = tFirst - t0; renderPanel(); status('Both cities founded · establishing their own fabric before they approach each other…');
  while (composer.running) {
    composer.idle = true; await until(() => !composer.running || (!composer.paused && !scheduler.running && !state.busy && !pointer)); composer.idle = false;
    if (!composer.running) break;
    const ts = performance.now(); composer.stepping = true; let p;
    metrics.autoInFlight = (metrics.autoInFlight ?? 0) + 1; metrics.autoInFlightMax = Math.max(metrics.autoInFlightMax ?? 0, metrics.autoInFlight); metrics.autoRequests = (metrics.autoRequests ?? 0) + 1;
    try { p = await rpc('auto', { instanceId: state.config.instanceId }); if (p.scene) p.scene = await prepare(p.scene); }
    catch (error) { status(error.message); composer.running = false; break; }
    finally { metrics.autoInFlight--; }
    const ready = performance.now(); await until(() => !regionJobs.size); // the previous region finishes its construction first
    receive(p); const r = p.result;
    composer.timings.steps.push({ requestToReadyMs: ready - ts, workerMs: p.workerMs, waitedForPlaybackMs: performance.now() - ready, accepted: r.accepted, done: r.done, phase: r.step?.phase ?? null });
    if (r.done) { composer.running = false; composer.result = r; composer.log.push({ kind: r.partial ? 'partial' : 'done', text: r.partial ? `Partial result: ${r.reason}` : `World settled: ${r.reason}` }); status(r.partial ? `Stopped truthfully: ${r.reason}` : `World settled · ${r.reason}. Touch or Pull to keep growing.`); break; }
    const name = ORIGIN_DNAS[r.step.city]; const where = `(${r.step.cell.gx}, ${r.step.cell.gy})`;
    if (r.accepted) {
      const tl = state.transitionLog?.find(x => x.chunkId === r.event.target.chunkId);
      composer.log.push({ kind: r.step.phase, text: `${{ establish: 'Establish', approach: 'Approach', meet: 'Meet' }[r.step.phase]} · ${name} grew region ${where}${tl?.status === 'transition' ? ` as a negotiated transition: ${tl.rules['keep-base'] ?? 0} kept, ${tl.rules['adopt-street'] ?? 0} adopted, ${tl.rules['lane-subdivision'] ?? 0} lanes, ${tl.rules['negotiated-junction'] ?? 0} junctions` : ''}` });
      const reg = state.scene.regions.find(x => x.id === r.event.target.chunkId); const job = { region: reg, t0: performance.now() }; lastRegionPlayback = [job]; if (animation) regionJobs.set(reg.id, job); $('replay').disabled = false;
      logEncounters(); status(`${name} grew ${where} · ${r.encounters.map(x => x.level).join(' · ')}`);
    } else composer.log.push({ kind: 'refused', text: `${name} could not grow ${where}: ${r.step.refusal}` });
    renderPanel();
  }
  composer.stepping = false; composer.timings.settledMs = performance.now() - t0; renderPanel(); dirty = true;
}
async function loadTerrain(seed) {
  const t = performance.now(); status('Sampling the shared terrain of the study extent (worker)…'); composer.overview?.bitmap?.close?.();
  try { const packet = await rpc('setup', { worldSeed: seed }); composer.overview = packet.result; composer.seed = Number(packet.result.seed ?? seed); composer.timings.overview = { requestToMapMs: performance.now() - t, workerMs: packet.result.ms }; }
  catch (error) { status(error.message); return; }
  fitExtent(); status(`Shared terrain of Seed ${composer.seed} · ${((composer.overview.extent.x1 - composer.overview.extent.x0) / 1000).toFixed(1)} km square. Choose a DNA and click to place its origin.`); renderPanel();
}
function editOrigins() {
  if (composer.running && !composer.paused) return; composer.running = false; composer.paused = false; composer.mode = 'setup'; composer.result = null; hoverState = 'setup'; $('hint').textContent = 'Click to place the selected DNA; drag a marker to move it. Generating again creates a new world version.';
  status('Editing origins. The generated world stays stored as a version; generating again creates a new version.'); renderPanel(); fitExtent();
}
$('generate').addEventListener('click', () => void generateWorld());
$('pause').addEventListener('click', () => { composer.paused = !composer.paused; renderPanel(); status(composer.paused ? 'Paused after the current step · Touch or Pull now; Resume continues from the latest committed world.' : 'Resumed.'); });
$('editOrigins').addEventListener('click', editOrigins);
for (const r of document.querySelectorAll('input[name=dna]')) r.addEventListener('change', () => { composer.dna = r.value; composer.failure = null; renderPanel(); dirty = true; });
$('seedForm').addEventListener('submit', e => { e.preventDefault(); if (!composer.origins.length) void loadTerrain($('seed').value); });

function resize() { const r = canvas.getBoundingClientRect(); view.w = r.width; view.h = r.height; view.dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); dirty = true; }
new ResizeObserver(resize).observe(root);
let lastFrame = performance.now();
const animating = () => jobs.size || regionJobs.size || recent.size || failures.length || inflight?.kind === 'region' || composer.stepping;
function frame(t) {
  const interval = t - lastFrame;
  if (state.busy || scheduler.running || pointer || composer.running || animating()) { metrics.frameMs.push(interval); if (metrics.frameMs.length > 4000) metrics.frameMs.shift(); }
  if (dirty && hover && !animating()) { metrics.hoverFrameMs.push(interval); if (metrics.hoverFrameMs.length > 4000) metrics.hoverFrameMs.shift(); }
  lastFrame = t; if (dirty || animating()) { dirty = false; draw(); } requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
window.__city01 = { state, metrics, scheduler, jobs, regionJobs, composer, get scene() { return state.scene; }, get hoverState() { return hoverState; }, fit, fitExtent, place, removeOrigin, generateWorld, loadTerrain, editOrigins,
  focus: (p, span = 400) => { view.s = Math.min(view.w, view.h) / span; view.ox = p.x - view.w / view.s / 2; view.oz = p.z - view.h / view.s / 2; dirty = true; }, view, setView: v => { Object.assign(view, v); dirty = true; },
  toScreen: p => { const r = canvas.getBoundingClientRect(); const q = P2(p.x, p.z); return { x: q[0] + r.left, y: q[1] + r.top }; },
  settled: () => scheduler.idle && !jobs.size && !regionJobs.size && !state.busy && !composer.running, exportWorlds: () => rpc('export').then(p => p.result), inspect: () => rpc('inspect').then(p => p.result), messages: () => messages,
  redraw: () => { dirty = true; }, map: mapState, graticuleStep, scaleBar };
$('seed').value = composer.seed; renderPanel(); void loadTerrain(composer.seed);
