// FUSION-01 page: the CITY-03C page unchanged; its worker runs FusionWorld.
// CITY-03C page: the CITY-03B page unchanged in layout, plus one committed `pocket` event (History and debug) that
// regenerates the buildings of complete blocks around the camera centre with the shared morphology grammar.
// CITY-03B page notes: the CITY-03A page unchanged in layout; the candidate overlay shows the world's frontier states (terrain
// genesis first, terrain committed, blocked), the preferred chunk and its label come from the encounter-corridor planner.
import { IncrementalScheduler } from '../play-01a/scheduler.js';
import { ORIGIN_DNAS } from '../play-01a/worldConfig.js';
import { prepareScene, drawPrepared, closeScene } from '../play-01e/renderer.js';
import { drawRoads, STAGES } from '../directional-growth/construction.js';
import { drawBuilding, FOG, DEFAULT_FOG, fogCss, COLOURS } from '../play-01e/palette.js';
import { DiscoveryMask } from '../play-01e/discovery.js';
import { UrbanFrontier, RADIUS_M } from '../play-01e/frontier.js';
import { CELL_M, cellKey, spacingCheck, forbiddenCells } from '../city-02c/placementRules.js';
import { influenceAt } from '../city-02d/influence.js';
import { CityView3D, webglAvailable, forwardOf } from '../city-02f/view3d.js';
import { INFLUENCE_03A } from '../city-03a/policy03a.js';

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
  return new Promise((resolve, reject) => { calls.set(requestId, { resolve, reject }); worker.postMessage({ type, requestId, selected: composer.selected, ...payload }); });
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
  if (packet.info) { composer.info = packet.info; composer.origins = packet.info.origins.map(x => ({ ...x })); }
  $('worldLabel').textContent = `Seed ${state.config.worldSeed} · ${composer.origins.map(o => ORIGIN_DNAS[o.dna]).join(' + ') || 'calm ocean'} · ${state.eventCount} events`;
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
  if (views.mode !== 'world') return;
  if (e.button === 1 || e.button === 2 || space) { pan = { x: e.clientX, y: e.clientY, ox: view.ox, oz: view.oz }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('panning'); return; }
  if (e.button === 0 && !space) { const g = ghostAt(e); if (g) { ghostDown(e, g); return; } }
  if (e.button === 0 && candidateAt(e) && !composer.busy) { void chooseCandidate(candidateAt(e)); return; }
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
  if (composer.mode === 'setup' || composer.drag) { setupMove(e); dirty = true; return; }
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
  if (composer.mode === 'setup' || composer.drag) { void setupUp(e, cancelled); return; }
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
canvas.addEventListener('pointerleave', () => { if (!pointer) hover = null; composer.hover = null; dirty = true; });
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
$('undo').addEventListener('click', () => void undoWorld());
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
  await scheduler.stop(); const packet = await rpc('export'); packet.result = { worlds: [packet.result] };
  const url = URL.createObjectURL(new Blob([JSON.stringify(packet.result, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'fusion-01-world.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
});
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); void undoWorld(); }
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
function syncMinimap() { const k = `${views.mode}|${view3d?.poseKey() ?? ''}|${view.s.toFixed(5)}|${view.ox.toFixed(1)}|${view.oz.toFixed(1)}|${state.hash}|${composer.selected}|${composer.origins.map(o => o.cell.gx + ',' + o.cell.gy + o.founded).join(';')}|${candidateList().length}`; if (k !== studio.miniKey || studio.minimapDirty) { studio.miniKey = k; drawMinimap(); } }
function drawMap() { stepFly(performance.now()); syncMinimap();
  // CITY-02C: the map grid IS the growth-chunk grid (boundaries at (k + 0.5) * 1024 m); when zoomed out, every n-th boundary.
  const s = view.s; let n = 1; while (CELL_M * n * s < 28) n *= 2; const step = CELL_M * n; mapState.step = step; mapState.chunkM = CELL_M; mapState.everyNth = n;
  const first = v => Math.floor((v - CELL_M / 2) / step) * step + CELL_M / 2;
  const x0 = first(view.ox), x1 = view.ox + view.w / s, z0 = first(view.oz), z1 = view.oz + view.h / s;
  ctx.save(); ctx.strokeStyle = 'rgba(36,48,62,.16)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = x0; x <= x1; x += step) { const X = Math.round((x - view.ox) * s) + .5; ctx.moveTo(X, 0); ctx.lineTo(X, view.h); }
  for (let z = z0; z <= z1; z += step) { const Y = Math.round((z - view.oz) * s) + .5; ctx.moveTo(0, Y); ctx.lineTo(view.w, Y); }
  ctx.stroke(); ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.6)'; const lab = Math.max(1, Math.ceil(70 / (step * s)));
  ctx.textAlign = 'left'; let i = 0; for (let x = x0; x <= x1; x += step, i++) if (i % lab === 0) ctx.fillText(`E ${fmtM(x)}`, Math.round((x - view.ox) * s) + 3, view.h - 6);
  ctx.textAlign = 'right'; i = 0; for (let z = z0; z <= z1; z += step, i++) if (i % lab === 0) ctx.fillText(`N ${fmtM(-z)}`, view.w - 4, Math.round((z - view.oz) * s) - 3);
  if (debugCells) { ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(36,48,62,.5)'; for (let gx = Math.ceil(view.ox / CELL_M); gx * CELL_M <= x1; gx += n) for (let gy = Math.ceil(view.oz / CELL_M); gy * CELL_M <= z1; gy += n) ctx.fillText(`${gx},${gy}`, (gx * CELL_M - view.ox) * s, (gy * CELL_M - view.oz) * s); }
  // compass rose (top right): north is screen-up because the camera has no rotation
  const cx = view.w - 252, cy = 46, r = 24; // left of the minimap ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(36,48,62,.35)'; ctx.stroke();
  ctx.fillStyle = '#22252b'; ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#22252b'; ctx.beginPath(); ctx.moveTo(cx, cy + r); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx - 6, cy); ctx.closePath(); ctx.stroke();
  ctx.font = '600 10px system-ui, sans-serif'; ctx.fillText('N', cx, cy - r - 2); ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = 'rgba(36,48,62,.75)'; ctx.fillText('S', cx, cy + r + 9); ctx.fillText('E', cx + r + 5, cy + 3); ctx.fillText('W', cx - r - 5, cy + 3);
  // scale bar, cursor Easting/Northing and world identity (bottom left)
  const bar = scaleBar(s); mapState.bar = bar; const bx = 16, by = view.h - 26; const id = `Seed ${composer.seed} · ${composer.origins.length ? composer.origins.map(o => ORIGIN_DNAS[o.dna]).join(' + ') : 'calm ocean'}`;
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
        setHint('fog-eligible', 'Unknown chunk · nothing is known here yet. Click a translucent candidate chunk to grow the selected city.');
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
  if (!state.scene) { drawComposer(performance.now()); drawMap(); if (feedbackAt !== null) { metrics.feedbackMs.push(performance.now() - feedbackAt); feedbackAt = null; } metrics.drawMs.push(performance.now() - t0); if (metrics.drawMs.length > 4000) metrics.drawMs.shift(); return; }
  const now = performance.now(); const mask = state.scene.discovery;
  for (const j of regionJobs.values()) if (j.reveal && !j.revealDone) { const ts = performance.now(); const p = Math.min(1, (now - j.t0) / REVEAL_MS); j.revealDone = !mask.stepReveal(j.reveal, 1 - (1 - p) ** 2); metrics.revealStepMs.push(performance.now() - ts); if (metrics.revealStepMs.length > 4000) metrics.revealStepMs.shift(); }
  drawWorld(now); drawFrontier(mask, now); drawCommitted(now);
  mask.draw(ctx, view, debugCells ? .55 : 1);
  if (debugCells) drawDebug();
  drawDnaDiagnostics();
  if (composer.mode !== 'setup') drawFeedback(now, mask);
  drawEncounters(now); drawFrontierTags(); drawPocket(now); drawComposer(now);
  drawMap();
  if (feedbackAt !== null) { metrics.feedbackMs.push(now - feedbackAt); feedbackAt = null; if (metrics.feedbackMs.length > 4000) metrics.feedbackMs.shift(); }
  for (const entry of pendingFrame.splice(0)) { entry.firstVisibleAt = now; entry.receiptToVisibleMs = now - entry.at; }
  $('skip').hidden = !jobs.size && !regionJobs.size;
  metrics.drawMs.push(performance.now() - t0); if (metrics.drawMs.length > 4000) metrics.drawMs.shift();
}
// ---------- CITY-02C layer: chunk-snapped origins, moves, grid exclusion, translucent candidate chunks. ----------
const DNA_COLOUR = { manhattanGrid: '#2f5d8a', veniceWaterNetwork: '#1c8577' };
const clean = query.get('clean') === '1'; const debugGrowth = query.get('debug') === 'growth';
const composer = { mode: 'setup', seed: Number(query.get('seed') ?? 6202), dna: 'manhattanGrid', origins: [], overview: null, previous: null, hover: null, hoverCell: null, drag: null, failure: null,
  running: false, paused: false, stepping: false, log: [], info: null, busy: false, selected: null, hoverCandidate: null, pending: null, validity: new Map(), timings: { actions: [], candidates: [], validations: [], dragFrames: [] } };
const until = test => new Promise(resolve => { const tick = () => test() ? resolve() : setTimeout(tick, 60); tick(); });
const fmtEN = p => `E ${fmtM(p.x)} · N ${fmtM(-p.z)}`;
const STATE_TEXT = { PLANTED: 'planted', ESTABLISHING: 'establishing', ESTABLISHED: 'established', APPROACHING_ENCOUNTER: 'approaching encounter', ENCOUNTER_ELIGIBLE: 'encounter eligible' };
const stateOf = o => composer.info?.status.find(s => s.id === o.id);
const originCells = () => composer.origins.map(o => ({ id: o.id, dna: o.dna, gx: o.cell.gx, gy: o.cell.gy }));
const cellRect = (gx, gy) => { const [x, y] = P2(gx * CELL_M - CELL_M / 2, gy * CELL_M - CELL_M / 2); return [x, y, CELL_M * view.s, CELL_M * view.s]; };
function fitExtent() { const e = composer.info?.extent; if (!e) return; const x0 = (e.gx0 - .5) * 1024, x1 = (e.gx1 + .5) * 1024, z0 = (e.gy0 - .5) * 1024, z1 = (e.gy1 + .5) * 1024; view.s = Math.min(view.w / (x1 - x0), view.h / (z1 - z0)) * .96; view.ox = (x0 + x1) / 2 - view.w / view.s / 2; view.oz = (z0 + z1) / 2 - view.h / view.s / 2; dirty = true; }
function drawOverview() { const e = composer.info?.extent; if (!e) return; const [x, y] = P2((e.gx0 - .5) * 1024, (e.gy0 - .5) * 1024); ctx.save(); ctx.strokeStyle = 'rgba(36,48,62,.3)'; ctx.setLineDash([6, 4]); ctx.strokeRect(Math.round(x) + .5, Math.round(y) + .5, Math.round((e.gx1 - e.gx0 + 1) * 1024 * view.s), Math.round((e.gy1 - e.gy0 + 1) * 1024 * view.s)); ctx.restore(); }
// Validity of a destination chunk: spacing locally (placementRules.js, the commit's own function), terrain from the worker.
const vKey = (dna, gx, gy, ex) => `${state.hash}|${dna}|${gx},${gy}|${ex ?? ''}`;
let validating = null;
function requestValidity(dna, gx, gy, excludeId = null) {
  const k = vKey(dna, gx, gy, excludeId); if (composer.validity.has(k) || validating === k) return composer.validity.get(k) ?? null;
  const local = spacingCheck(originCells(), dna, gx, gy, excludeId); if (!local.ok) { const v = { ok: false, reasons: local.reasons, local: true }; composer.validity.set(k, v); return v; }
  validating = k; const t = performance.now();
  rpc('validate', { dna, gx, gy, excludeId }).then(p => { composer.validity.set(k, p.result); composer.timings.validations.push(performance.now() - t); if (composer.validity.size > 400) composer.validity.clear(); }).catch(() => {}).finally(() => { if (validating === k) validating = null; dirty = true; });
  return null;
}
function fillCell(gx, gy, fill, stroke = null, dash = null, width = 1) { const [x, y, w] = cellRect(gx, gy); ctx.save(); if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, w); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.strokeRect(x + width / 2, y + width / 2, w - width, w - width); } ctx.restore(); }
function marker(o, { ghost = false, bad = false, index = 0 } = {}) {
  const q = P2(o.x, o.z); const col = bad ? COLOURS.failure : DNA_COLOUR[o.dna]; const sel = !ghost && composer.selected === o.dna && o.founded; const planted = !ghost && !o.founded;
  ctx.save(); ctx.globalAlpha = ghost ? .8 : 1; ctx.fillStyle = ghost || planted ? 'rgba(251,250,247,.92)' : col; ctx.strokeStyle = sel ? '#22252b' : col; ctx.lineWidth = sel ? 3 : 2; if (planted) ctx.setLineDash([3, 2]);
  ctx.beginPath(); ctx.arc(...q, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = ghost || planted ? col : '#fff'; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ghost ? '+' : String(index), q[0], q[1] + 3.5);
  const st = ghost ? null : stateOf(o); const text = ghost ? `${ORIGIN_DNAS[o.dna]} · chunk (${o.cell.gx}, ${o.cell.gy})` : `${ORIGIN_DNAS[o.dna]} · ${STATE_TEXT[st?.state] ?? 'planted'}${planted ? ' · drag to move' : ''}`;
  ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; const w = ctx.measureText(text).width + 10; ctx.fillStyle = 'rgba(251,250,247,.92)'; ctx.fillRect(q[0] + 13, q[1] - 9, w, 18); ctx.fillStyle = col; ctx.fillText(text, q[0] + 18, q[1] + 4); ctx.restore();
}
function drawComposer() {
  if (clean) return; const planting = composer.mode === 'setup' || composer.drag || studio.cardDrag;
  if (planting) {
    const dna = composer.drag ? composer.origins.find(o => o.id === composer.drag.id).dna : composer.dna; const ex = composer.drag?.id ?? null;
    const t0 = performance.now(); const forbidden = forbiddenCells(originCells(), dna, ex); // the same rule as the commit
    for (const f of forbidden.values()) fillCell(f.gx, f.gy, f.rule === 'exclusion-5x5' ? 'rgba(154,64,63,.13)' : 'rgba(154,64,63,.07)');
    for (const o of composer.origins) if (o.id !== ex) fillCell(o.cell.gx, o.cell.gy, null, DNA_COLOUR[o.dna], null, 2);
    const h = composer.drag ? composer.drag.to : composer.hoverCell;
    if (h) {
      const v = composer.validity.get(vKey(dna, h.gx, h.gy, ex)) ?? (forbidden.has(cellKey(h.gx, h.gy)) ? { ok: false, reasons: [forbidden.get(cellKey(h.gx, h.gy)).reason] } : null);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) fillCell(h.gx + dx, h.gy + dz, null, 'rgba(36,48,62,.35)', [3, 3]); // its own 5 x 5 exclusion
      const ghost = drawGhost(h, dna, v ? v.ok : null);
      fillCell(h.gx, h.gy, v ? (v.ok ? 'rgba(46,125,80,.28)' : 'rgba(154,64,63,.3)') : 'rgba(36,48,62,.12)', v ? (v.ok ? '#2e7d50' : COLOURS.failure) : 'rgba(36,48,62,.5)', null, 2);
      marker({ dna, x: h.gx * CELL_M, z: h.gy * CELL_M, cell: h }, { ghost: true, bad: v ? !v.ok : false });
      const gl = ghost?.kind === 'verified' ? `verified preview · ${ghost.result.counts.streets} streets · ${ghost.result.counts.buildings} buildings` : ghost?.kind === 'refused' ? `preview refused: ${ghost.result.reasons[0]}` : 'approximate preview (representative example)';
      const msg = v ? (v.ok ? `Chunk (${h.gx}, ${h.gy}) · valid · ${gl}` : `City cannot be placed here: ${v.reasons[0]}`) : `Chunk (${h.gx}, ${h.gy}) · checking… · ${gl}`;
      const [x, y, w] = cellRect(h.gx, h.gy); ctx.save(); ctx.font = '12px system-ui, sans-serif'; const tw = ctx.measureText(msg).width + 14; ctx.fillStyle = 'rgba(251,250,247,.96)'; ctx.fillRect(x, y + w + 4, tw, 22); ctx.fillStyle = v && !v.ok ? COLOURS.failure : '#22252b'; ctx.fillText(msg, x + 7, y + w + 19); ctx.restore();
    }
    composer.timings.dragFrames.push(performance.now() - t0); if (composer.timings.dragFrames.length > 2000) composer.timings.dragFrames.shift();
  }
  drawPlantedGhosts();
  composer.origins.forEach((o, i) => { if (composer.drag?.id === o.id) { ctx.save(); ctx.globalAlpha = .35; marker(o, { index: i + 1 }); ctx.restore(); } else marker(o, { index: i + 1 }); });
  const f = composer.failure; if (f) { const [x, y, w] = cellRect(f.gx, f.gy); fillCell(f.gx, f.gy, 'rgba(154,64,63,.25)', COLOURS.failure, null, 2); ctx.save(); ctx.font = '12px system-ui, sans-serif'; const lines = f.reasons.slice(0, 3); const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16; ctx.fillStyle = 'rgba(251,250,247,.96)'; ctx.fillRect(x, y + w + 4, tw, 8 + lines.length * 17); ctx.fillStyle = COLOURS.failure; lines.forEach((l, i) => ctx.fillText(l, x + 8, y + w + 20 + i * 17)); ctx.restore(); }
}
// Translucent candidate chunks of the selected city (Grow mode). They never show terrain or future geometry.
const candidateData = () => (composer.info?.candidates?.city === composer.selected ? composer.info.candidates : null);
const candidateList = () => candidateData()?.list ?? [];
function candidateAt(e) { if (composer.mode !== 'world') return null; const p = worldPoint(e); const c = { gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) }; return candidateList().find(x => x.gx === c.gx && x.gy === c.gy) ?? null; }
function drawInfluence() {
  if (!(debugDNA || dnaDebug.on)) return; const src = composer.origins.filter(o => o.founded).map(o => ({ id: o.id, dna: o.dna, x: o.x, z: o.z })); if (!src.length) return;
  const step = 128; const x0 = Math.floor(view.ox / step) * step, x1 = view.ox + view.w / view.s, z0 = Math.floor(view.oz / step) * step, z1 = view.oz + view.h / view.s; ctx.save();
  for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) { const r = influenceAt(src, x + step / 2, z + step / 2, INFLUENCE_03A); const m = r.absolute.manhattanGrid ?? 0, v = r.absolute.veniceWaterNetwork ?? 0; if (r.strength < 0.05) continue; ctx.fillStyle = `rgba(${Math.round(47 + 160 * v)},${Math.round(93 + 40 * v)},${Math.round(138 - 30 * v)},${(0.08 + 0.25 * Math.min(1, r.strength)).toFixed(3)})`; const [px, py] = P2(x, z); ctx.fillRect(px, py, step * view.s + .5, step * view.s + .5); }
  ctx.restore();
}
function drawEncounters() { drawInfluence();
  const data = candidateData(); if (clean || !data || composer.mode !== 'world') return;
  for (const r of data.rejected) fillCell(r.gx, r.gy, 'rgba(154,64,63,.14)', 'rgba(154,64,63,.45)', [4, 3]);
  for (const c of data.list) { const pending = composer.pending && composer.pending.gx === c.gx && composer.pending.gy === c.gy; fillCell(c.gx, c.gy, c.state === 'TERRAIN_GENESIS_ELIGIBLE' ? 'rgba(170,205,180,.38)' : c.state === 'TERRAIN_COMMITTED' ? 'rgba(214,196,160,.5)' : 'rgba(232,206,170,.4)', pending ? '#c9853a' : c.preferred ? '#a8652e' : 'rgba(168,101,46,.45)', pending ? [6, 4] : null, c.preferred ? 3 : 1.2);
    if (c.preferred) { const [x, y] = cellRect(c.gx, c.gy); ctx.save(); ctx.font = '600 11px system-ui, sans-serif'; const t = c.preferredLabel ?? data.preferredLabel ?? 'preferred'; ctx.fillStyle = 'rgba(251,250,247,.92)'; ctx.fillRect(x + 4, y + 4, ctx.measureText(t).width + 10, 18); ctx.fillStyle = '#8c4f22'; ctx.fillText(t, x + 9, y + 17); ctx.restore(); } }
  if (debugGrowth && data.debug) { const p = data.list.find(c => c.preferred); const a = P2(p.gx * CELL_M, p.gy * CELL_M), b = P2(data.debug.target.point.gx * CELL_M, data.debug.target.point.gy * CELL_M); ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#8c4f22'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.restore(); }
  const c = composer.hoverCandidate; if (c) { const [x, y, w] = cellRect(c.gx, c.gy); const lines = [`Grow ${c.direction} into chunk (${c.gx}, ${c.gy}) · click`, ...c.labels, c.why]; ctx.save(); ctx.font = '12px system-ui, sans-serif'; const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 16, th = 8 + lines.length * 17; const tx = Math.min(x + w + 6, view.w - tw - 8), ty = Math.min(Math.max(y, 60), view.h - th - 60); ctx.fillStyle = 'rgba(251,250,247,.97)'; ctx.fillRect(tx, ty, tw, th); ctx.strokeStyle = 'rgba(168,101,46,.5)'; ctx.strokeRect(tx + .5, ty + .5, tw, th); lines.forEach((l, i) => { ctx.font = i ? '12px system-ui, sans-serif' : '600 12px system-ui, sans-serif'; ctx.fillStyle = '#22252b'; ctx.fillText(l, tx + 8, ty + 17 + i * 17); }); ctx.restore(); }
}
function logEncounters() {}
async function act(action, label) {
  if (composer.busy) return null; views.acts.push({ kind: action.kind, t: Math.round(performance.now()) }); composer.busy = true; state.busy = true; renderPanel(); status(label); const t0 = performance.now(); let p;
  try { p = await rpc('act', { action }); } catch (error) { status(error.message); composer.busy = false; state.busy = false; composer.pending = null; renderPanel(); return null; }
  await absorb(p); const r = p.result; composer.timings.actions.push({ kind: action.kind, requestToVisibleMs: performance.now() - t0, workerMs: p.workerMs, accepted: r.accepted });
  composer.busy = false; state.busy = false; composer.pending = null;
  if (!r.accepted) status(action.kind === 'grow' ? (/generator error/.test(r.reason ?? '') ? 'Growth failed. Existing world preserved. (Details in Debug.)' : /orphan|separates|not reachable/.test(r.reason ?? '') ? 'Connection unavailable in this direction. Existing world preserved.' : `Growth refused: ${r.reason}`) : action.kind === 'plant' || action.kind === 'move' ? `City cannot be placed: ${r.reason}` : `Refused: ${r.reason}`); else status(`${action.kind} committed · ${p.info.history.at(-1).summary}`);
  renderDebug();
  renderPanel(); dirty = true; return r;
}
async function absorb(p, { playback = true } = {}) {
  composer.info = p.info; composer.origins = p.info.origins.map(o => ({ ...o })); studio.minimapDirty = true; renderDebug(); syncPhases(); setModeButtons(); updateCardStates();
  if (views.mode !== 'world' && view3d) { if (!(p.info.cells ?? []).length) void setViewMode('world'); else void ensure3d(view3d.orbit?.target ?? { x: view3d.pose.x, z: view3d.pose.z }); } if (p.info.candidateMs !== null) composer.timings.candidates.push(p.info.candidateMs);
  if (!composer.selected || !composer.origins.some(o => o.founded && o.dna === composer.selected)) composer.selected = composer.origins.find(o => o.founded)?.dna ?? null;
  if (p.scene) { const old = new Set(state.scene?.regions.map(r => r.id) ?? []); p.scene = await prepare(p.scene); receive(p); if (playback) for (const r of state.scene.regions) if (!old.has(r.id)) { const job = { region: r, t0: performance.now() }; lastRegionPlayback.push(job); if (animation) regionJobs.set(r.id, job); } }
  else if (p.state) { Object.assign(state, p.state); renderPanel(); }
  dirty = true;
}
async function refresh() { const p = await rpc('info'); await absorb(p, { playback: false }); renderPanel(); }
async function select(dna) { composer.selected = dna; composer.hoverCandidate = null; await refresh(); const d = candidateData(); status(`${ORIGIN_DNAS[dna]} selected · ${candidateList().length} candidate chunk(s)${d?.target ? `, preferring progress toward ${d.target.id}` : ''}.`); }
async function chooseCandidate(c) { composer.hoverCandidate = null; composer.pending = { gx: c.gx, gy: c.gy }; composer.pendingState = c.state ?? null; dirty = true; return act({ kind: 'grow', city: composer.selected, gx: c.gx, gy: c.gy }, `${c.state === 'TERRAIN_GENESIS_ELIGIBLE' ? 'TERRAIN_GENERATING → URBANIZING' : 'URBANIZING'} · ${ORIGIN_DNAS[composer.selected]} into chunk (${c.gx}, ${c.gy})${c.state === 'TERRAIN_GENESIS_ELIGIBLE' ? ': terrain genesis, then the real network, block, parcel and building validators' : ' · real generation and validation'}…`); }
async function plantAt(dna, gx, gy) {
  const t = performance.now(); const v = (await rpc('validate', { dna, gx, gy })).result; composer.timings.validations.push(performance.now() - t);
  if (!v.ok) { composer.failure = { gx, gy, dna, reasons: v.reasons }; status(`${ORIGIN_DNAS[dna]} cannot be planted in chunk (${gx}, ${gy}): ${v.reasons[0]}`); renderPanel(); dirty = true; return v; }
  composer.failure = null; const r = await act({ kind: 'plant', dna, gx, gy }, `Planting ${ORIGIN_DNAS[dna]} in chunk (${gx}, ${gy})…`);
  if (r?.accepted) { const next = Object.keys(DNA_COLOUR).find(d => !composer.origins.some(o => o.dna === d)); if (next) { composer.dna = next; for (const x of document.querySelectorAll('input[name=dna]')) x.checked = x.value === next; } }
  return r;
}
const plant = (dna, p) => plantAt(dna, Math.round(p.x / CELL_M), Math.round(p.z / CELL_M));
async function moveOrigin(id, gx, gy) { const r = await act({ kind: 'move', originId: id, gx, gy }, `Moving ${id} to chunk (${gx}, ${gy})…`); if (r && !r.accepted) { const o = composer.origins.find(x => x.id === id); composer.failure = { gx, gy, dna: o.dna, reasons: r.reasons ?? [r.reason] }; } return r; }
const hitOrigin = e => { const r = canvas.getBoundingClientRect(); return composer.origins.find(o => { const q = P2(o.x, o.z); return Math.hypot(q[0] - (e.clientX - r.left), q[1] - (e.clientY - r.top)) <= 14; }); };
function setupDown(e) {
  const o = hitOrigin(e); const p = worldPoint(e); const c = { gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) };
  if (o && !o.founded) { composer.drag = { id: o.id, from: { ...o.cell }, to: { ...o.cell }, t0: performance.now() }; composer.failure = null; canvas.setPointerCapture(e.pointerId); status(`Moving ${o.id} (${ORIGIN_DNAS[o.dna]}) · drop on a valid chunk; Esc cancels.`); dirty = true; return; }
  if (o?.founded) { void select(o.dna); status(`${o.id} is ${STATE_TEXT[stateOf(o)?.state] ?? 'founded'}: a founded city is not moved. Use Branch plan to re-plan its origin.`); return; }
  void plantAt(composer.dna, c.gx, c.gy);
}
function setupMove(e) { const p = worldPoint(e); composer.hover = p; hover = p; const c = { gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) }; const target = composer.drag ? composer.drag.to : composer.hoverCell;
  if (!target || target.gx !== c.gx || target.gy !== c.gy) { if (composer.drag) composer.drag.to = c; else composer.hoverCell = c; const dna = composer.drag ? composer.origins.find(o => o.id === composer.drag.id).dna : composer.dna; requestValidity(dna, c.gx, c.gy, composer.drag?.id ?? null); requestPreview(dna, c.gx, c.gy); } }
async function setupUp(e, cancelled) {
  const d = composer.drag; if (!d) return; composer.drag = null; dirty = true;
  if (cancelled || (d.to.gx === d.from.gx && d.to.gy === d.from.gy)) { if (cancelled) status('Move cancelled · the origin stays where it was.'); return; /* an unmoved press (half of a double-click) does nothing */ }
  await moveOrigin(d.id, d.to.gx, d.to.gy);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && composer.drag) { composer.drag = null; status('Move cancelled · the origin stays where it was.'); dirty = true; } });
function setMode(mode) { composer.mode = mode; for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === mode)); composer.hover = null; composer.hoverCell = null; $('hint').textContent = mode === 'setup' ? 'Plant: drag a city card onto the map (or click a chunk), then double-click its ghost to found the city; drag the ghost to move it first.' : 'Grow: click a translucent candidate chunk, or click a lot / hold and drag to Touch and Pull.'; hoverState = mode; dirty = true; }
function renderPanel() {
  const list = composer.origins;
  $('originList').replaceChildren(...list.map((o, i) => { const st = stateOf(o); const m = st?.measure; const li = document.createElement('li'); li.innerHTML = `<span class="dot" style="background:${o.founded ? DNA_COLOUR[o.dna] : 'transparent'};border:2px ${o.founded ? 'solid' : 'dashed'} ${DNA_COLOUR[o.dna]}"></span><span><b>${i + 1} · ${ORIGIN_DNAS[o.dna]}</b> <small>${o.id}</small><br><small>chunk (${o.cell.gx}, ${o.cell.gy}) · ${fmtEN(o)} · <b>${(STATE_TEXT[st?.state] ?? 'planted').toUpperCase()}</b>${m ? ` · ${m.regions} regions` : ''}</small></span>`; const b = document.createElement(o.founded ? 'button' : 'span'); if (o.founded) { b.type = 'button'; b.disabled = composer.busy; } if (!o.founded) { b.className = 'phase-tag'; b.dataset.phase = phases.get(o.id) ?? 'PREVIEWING'; b.textContent = phaseLabel(o); } else { b.textContent = composer.selected === o.dna ? 'Selected' : 'Select'; b.setAttribute('aria-pressed', String(composer.selected === o.dna)); b.addEventListener('click', () => void select(o.dna)); } li.append(b); return li; }));
  $('placementMsg').textContent = composer.failure ? `Not placed: ${composer.failure.reasons.join(' ')}` : '';
  $('placementMsg').classList.toggle('bad', Boolean(composer.failure));
  const d = candidateData(); $('tileInfo').textContent = d ? `${ORIGIN_DNAS[d.city]}: ${d.list.length} candidate chunk(s)${d.target ? ` · target ${d.target.id} (${(d.target.distanceM / 1000).toFixed(1)} km)` : ''}${d.rejected.length ? ` · ${d.rejected.length} blocked` : ''}` : '';
  $('growthLog').replaceChildren(...(composer.info?.history ?? []).slice(-6).map(h => { const li = document.createElement('li'); li.textContent = `${h.index}. ${h.kind} · ${h.summary}`; li.style.borderColor = { plant: '#5e6268', move: '#7a6a3a', found: '#2f5d8a', grow: '#1c6b3f', play: '#744220' }[h.kind]; return li; }));
  $('seed').disabled = list.length > 0; $('loadSeed').disabled = list.length > 0; $('branch').disabled = composer.busy || !list.some(o => o.founded);
  if (state.config) $('undo').disabled = !state.canUndo || composer.busy;
}
async function loadTerrain(seed) {
  const t = performance.now(); status('Preparing the chunk grid…');
  try { const p = await rpc('init', { worldSeed: seed }); composer.seed = p.state.config.worldSeed; composer.selected = null; if (state.scene) { dispose(state.scene); state.scene = null; } await absorb(p); composer.timings.world = { requestToMapMs: performance.now() - t, workerMs: p.workerMs }; }
  catch (error) { status(error.message); return; }
  fitExtent(); status(`Seed ${composer.seed} · placement grid = growth chunks of 1,024 m. Plant an Urban DNA origin anywhere: its terrain is created when it is founded.`); renderPanel();
}
async function undoWorld() {
  if (composer.busy) return; composer.busy = true; state.busy = true; status('Undo · re-executing the history without its last event…'); const t = performance.now();
  try { const p = await rpc('undo'); if (!p.scene && state.scene && !p.info.cells.length) { dispose(state.scene); state.scene = null; } jobs.clear(); clearRegionJobs(); await absorb(p, { playback: false }); composer.timings.undo = { ms: performance.now() - t, workerMs: p.workerMs }; status(`Undone (exact re-execution, ${(p.workerMs / 1000).toFixed(1)} s).`); }
  catch (error) { status(error.message); } finally { composer.busy = false; state.busy = false; renderPanel(); dirty = true; }
}
async function branchPlan() {
  if (composer.busy) return; composer.busy = true; state.busy = true; status('Branch plan · the founded world is kept in Export; origins return to PLANTED in a new plan…');
  try { const p = await rpc('branch'); if (state.scene) { dispose(state.scene); state.scene = null; } jobs.clear(); clearRegionJobs(); await absorb(p, { playback: false }); status('New plan: the same origins, all PLANTED and movable. The previous world is preserved for export.'); }
  catch (error) { status(error.message); } finally { composer.busy = false; state.busy = false; renderPanel(); dirty = true; }
}
canvas.addEventListener('pointermove', e => { const c = candidateAt(e); if (c !== composer.hoverCandidate) { composer.hoverCandidate = c; canvas.style.cursor = c ? 'pointer' : ''; dirty = true; } });
canvas.addEventListener('pointerleave', () => { composer.hoverCell = null; composer.hoverCandidate = null; dirty = true; });
for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => setMode(b.dataset.tool));

$('seedForm').addEventListener('submit', e => { e.preventDefault(); if (!composer.origins.length) void loadTerrain($('seed').value); });
$('branch').addEventListener('click', () => void branchPlan());

// ---------- CITY-02E studio layer: city cards, ghost previews, minimap, camera focus, diagnostics ----------
const studio = { cards: [], cardDrag: null, ghostCache: new Map(), preview: { cache: new Map(), queue: [], inflight: null, pending: null, latestKey: null, timer: null, seq: 0, timings: { approxMs: [], authoritativeMs: [] } }, fly: null, minimapDirty: true, timings: { minimapMs: [] } };
const previewWorker = new Worker(new URL('../city-02e/preview-worker.js', import.meta.url), { type: 'module' });
const DNA_ORDER = ['manhattanGrid', 'veniceWaterNetwork'];
// context of a founding preview = everything the founding depends on (World Seed, terrain events, committed chunks, DNA, chunk)
function previewContext(dna, gx, gy) { const info = composer.info; return { worldSeed: composer.seed, events: info?.terrainEventsFull ?? [], committed: (info?.cells ?? []).map(c => ({ gx: c.gx, gy: c.gy })), origin: `origin-${composer.origins.length + 1}`, dna, gx, gy }; }
const ctxKey = c => `${c.worldSeed}|${c.events.map(e => e.id).join(',')}|${c.committed.map(x => `${x.gx},${x.gy}`).sort().join(';')}|${c.dna}|${c.gx},${c.gy}`;
function requestPreview(dna, gx, gy) {
  const ctx = previewContext(dna, gx, gy); const key = ctxKey(ctx); studio.preview.latestKey = key;
  if (studio.preview.cache.has(key)) return;
  clearTimeout(studio.preview.timer);
  studio.preview.timer = setTimeout(() => { if (studio.preview.latestKey !== key) return; if (studio.preview.inflight) { studio.preview.pending = { key, ctx }; return; } sendPreview(key, ctx); }, 280); // debounce: the snapped cell must be stable
}
function sendPreview(key, ctx) { const id = ++studio.preview.seq; studio.preview.inflight = { id, key, t0: performance.now() }; previewWorker.postMessage({ id, ctx }); }
previewWorker.onmessage = ({ data }) => {
  const job = studio.preview.inflight; studio.preview.inflight = null; if (!job || job.id !== data.id) return;
  const ms = performance.now() - job.t0; studio.preview.timings.authoritativeMs.push(ms);
  studio.preview.cache.set(job.key, data.ok ? data.result : { ok: false, reasons: [`preview failed: ${data.error}`], error: data }); if (studio.preview.cache.size > 12) studio.preview.cache.delete(studio.preview.cache.keys().next().value); // bounded memory
  const next = studio.preview.pending; studio.preview.pending = null;
  if (next && next.key === studio.preview.latestKey && !studio.preview.cache.has(next.key)) sendPreview(next.key, next.ctx); // only the latest request survives
  pumpQueue();
  dirty = true;
};
// Ghost: authoritative geometry when available for exactly this context, otherwise the DNA card's real example (approximate).
function ghostFor(dna, gx, gy, persistent = false) { const key = ctxKey(previewContext(dna, gx, gy)); const a = studio.preview.cache.get(key); if (a && (persistent || key === studio.preview.latestKey)) return { kind: a.ok ? 'verified' : 'refused', result: a, geometry: a.ok ? a.geometry : studio.cards.find(c => c.dna === dna)?.example.geometry }; return { kind: 'approximate', geometry: studio.cards.find(c => c.dna === dna)?.example.geometry }; }
function renderGhostBitmap(geometry, s, verified) {
  const size = Math.ceil(1024 * s); if (size < 8) return null; const cv = new OffscreenCanvas(size, size); const c = cv.getContext('2d'); const T = (x, z) => [(x + 512) * s, (z + 512) * s];
  if (verified && geometry.water) { const n = geometry.water.n; c.fillStyle = 'rgba(120,170,200,.55)'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (geometry.water.cells[j * n + i]) c.fillRect(i * size / n, j * size / n, size / n + .5, size / n + .5); }
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const r of geometry.roads) { if (r.p.length < 4) continue; c.strokeStyle = r.k === 'canal' ? 'rgba(90,150,190,.9)' : 'rgba(250,248,240,.95)'; c.lineWidth = Math.max(1, r.w * s); c.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const [x, y] = T(r.p[i], r.p[i + 1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
  for (const b of geometry.buildings) { const t = Math.min(1, b.h / 100); c.fillStyle = `rgb(${Math.round(150 - 70 * t)},${Math.round(160 - 70 * t)},${Math.round(178 - 60 * t)})`; c.beginPath(); for (let i = 0; i < b.p.length; i += 2) { const [x, y] = T(b.p[i], b.p[i + 1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); c.fill(); }
  return cv;
}
function drawGhost(h, dna, valid, persistent = false) {
  const t0 = performance.now(); const g = ghostFor(dna, h.gx, h.gy, persistent); if (!g.geometry) return g;
  const k = `${g.kind}|${dna}|${view.s.toFixed(4)}|${g.result?.key ?? 'example'}`; let gc = studio.ghostCache.get(k);
  if (!gc) { gc = { cv: renderGhostBitmap(g.geometry, view.s, g.kind === 'verified') }; studio.ghostCache.set(k, gc); if (studio.ghostCache.size > 8) studio.ghostCache.delete(studio.ghostCache.keys().next().value); }
  const [x, y, w] = cellRect(h.gx, h.gy); ctx.save(); ctx.globalAlpha = 0.48; if (gc.cv) ctx.drawImage(gc.cv, x, y, w, w);
  if (valid === false || g.kind === 'refused') { ctx.globalAlpha = 0.22; ctx.fillStyle = COLOURS.failure; ctx.fillRect(x, y, w, w); }
  ctx.restore(); studio.preview.timings.approxMs.push(performance.now() - t0); if (studio.preview.timings.approxMs.length > 500) studio.preview.timings.approxMs.shift();
  return g;
}
// ---------- city card library ----------
function thumbnail(card, size = 96) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d'); const s = size / 1024; const g = card.example.geometry;
  c.fillStyle = '#ebe6da'; c.fillRect(0, 0, size, size); const n = g.water.n; c.fillStyle = '#9fc3d6'; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (g.water.cells[j * n + i]) c.fillRect(i * size / n, j * size / n, size / n + .5, size / n + .5);
  c.strokeStyle = '#fbfaf6'; c.lineWidth = 1; for (const r of g.roads) { if (r.k === 'canal') continue; c.beginPath(); for (let i = 0; i < r.p.length; i += 2) { const x = (r.p[i] + 512) * s, y = (r.p[i + 1] + 512) * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
  for (const b of g.buildings) { const t = Math.min(1, b.h / 100); c.fillStyle = `rgb(${Math.round(204 - 92 * t)},${Math.round(210 - 88 * t)},${Math.round(218 - 78 * t)})`; c.beginPath(); for (let i = 0; i < b.p.length; i += 2) { const x = (b.p[i] + 512) * s, y = (b.p[i + 1] + 512) * s; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); c.fill(); }
  return cv;
}
function renderCards() {
  const host = $('cardLibrary'); host.replaceChildren(...studio.cards.map(card => {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'city-card'; el.dataset.dna = card.dna; el.setAttribute('aria-pressed', String(composer.dna === card.dna));
    el.title = `${card.name} · ${card.descriptor}. Drag onto the map, or click to select then click a chunk.`;
    const meta = document.createElement('span'); meta.className = 'card-meta'; meta.innerHTML = `<b>${card.name.toUpperCase()}</b><small>${card.descriptor}</small><code>${card.dna}</code><em>${card.status === 'available' ? 'available' : card.status}</em>`;
    el.append(thumbnail(card), meta);
    el.addEventListener('pointerdown', e => cardDown(e, card)); return el;
  }));
  updateCardStates(); // availability from the world's DNA slots
}
function selectDNA(dna) { composer.dna = dna; composer.failure = null; for (const x of document.querySelectorAll('input[name=dna]')) x.checked = x.value === dna; for (const el of document.querySelectorAll('.city-card')) el.setAttribute('aria-pressed', String(el.dataset.dna === dna)); dirty = true; }
function cardDown(e, card) {
  if (e.button !== 0 || composer.busy) return; if (views.mode !== 'world') { status('Switch to World View to place a city.'); return; } if (usedDNA(card.dna)) { const s = slotOf(card.dna); status(`${s.name} is already placed in this world (${s.originId}): one origin per DNA. Select its origin on the map to move it, or grow the city.`); e.preventDefault(); return; } e.preventDefault(); views.auto = null; phaseLog.push({ t: Math.round(performance.now()), origin: 'card', from: null, to: 'DRAGGING', dna: card.dna }); selectDNA(card.dna); if (composer.mode !== 'setup') setMode('setup');
  studio.cardDrag = { dna: card.dna, id: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false, el: e.currentTarget }; e.currentTarget.setPointerCapture(e.pointerId);
  const move = ev => { if (!studio.cardDrag) return; if (Math.hypot(ev.clientX - studio.cardDrag.startX, ev.clientY - studio.cardDrag.startY) > 4) studio.cardDrag.moved = true; const r = canvas.getBoundingClientRect(); const over = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom && !$('composer').contains(document.elementFromPoint(ev.clientX, ev.clientY)) && !$('minimapBox').contains(document.elementFromPoint(ev.clientX, ev.clientY));
    if (over) { const p = worldPoint(ev); const c = { gx: Math.round(p.x / CELL_M), gy: Math.round(p.z / CELL_M) }; hover = p; composer.hover = p; if (!composer.hoverCell || composer.hoverCell.gx !== c.gx || composer.hoverCell.gy !== c.gy) { composer.hoverCell = c; requestValidity(studio.cardDrag.dna, c.gx, c.gy); requestPreview(studio.cardDrag.dna, c.gx, c.gy); } } else composer.hoverCell = null; dirty = true; };
  const el = e.currentTarget; const detach = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', cancel); };
  studio.cardDrag.detach = detach; // every exit path (drop, cancel, Escape) removes this drag's listeners
  const up = async ev => { const d = studio.cardDrag; detach(); if (!d) return; studio.cardDrag = null;
    if (!d.moved) { status(`${ORIGIN_DNAS[d.dna]} selected · click a chunk to plant, or drag the card onto the map.`); return; }
    const c = composer.hoverCell; if (!c) { status('Placement cancelled.'); dirty = true; return; } views.droppingCard = true; let r; try { r = await plantAt(d.dna, c.gx, c.gy); } finally { views.droppingCard = false; } if (r?.accepted) { const o = composer.origins.at(-1); ensurePreview(o.dna, o.cell.gx, o.cell.gy); status(`${ORIGIN_DNAS[o.dna]} placed in chunk (${c.gx}, ${c.gy}) · double-click its ghost to found the city, or drag the ghost to move it.`); } };
  const cancel = () => { detach(); if (!studio.cardDrag) return; studio.cardDrag = null; composer.hoverCell = null; status('Placement cancelled.'); dirty = true; };
  e.currentTarget.addEventListener('pointermove', move); e.currentTarget.addEventListener('pointerup', up); e.currentTarget.addEventListener('pointercancel', cancel);
}
addEventListener('keydown', e => { if (e.key === 'Escape' && studio.cardDrag) { studio.cardDrag.detach?.(); studio.cardDrag.el.releasePointerCapture?.(studio.cardDrag.id); studio.cardDrag = null; composer.hoverCell = null; status('Placement cancelled.'); dirty = true; } });
// ---------- camera focus ----------
function flyTo(p, span = 3200) { if (studio.cardDrag || composer.drag) return; const to = { s: Math.min(view.w, view.h) / span }; to.ox = p.x - view.w / to.s / 2; to.oz = p.z - view.h / to.s / 2; studio.fly = { from: { s: view.s, ox: view.ox, oz: view.oz }, to, t0: performance.now(), ms: 450 }; dirty = true; }
function stepFly(now) { const f = studio.fly; if (!f) return; const k = Math.min(1, (now - f.t0) / f.ms); const e = 1 - (1 - k) ** 3; view.s = f.from.s + (f.to.s - f.from.s) * e; view.ox = f.from.ox + (f.to.ox - f.from.ox) * e; view.oz = f.from.oz + (f.to.oz - f.from.oz) * e; if (k >= 1) studio.fly = null; studio.minimapDirty = true; }
function overview() { const e = composer.info?.studyWorld; if (!e) return fitExtent(); const x0 = (e.gx0 - .5) * CELL_M, x1 = (e.gx1 + .5) * CELL_M, z0 = (e.gy0 - .5) * CELL_M, z1 = (e.gy1 + .5) * CELL_M; const s = Math.min(view.w / (x1 - x0), view.h / (z1 - z0)) * .95; flyTo({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, Math.min(view.w, view.h) / s); }
// ---------- minimap (north-up; same world coordinates; chunk occupancy only, no terrain) ----------
const mini = $('minimap'); const mctx = mini.getContext('2d'); const DNA_FILL = { manhattanGrid: 'rgba(47,93,138,.55)', veniceWaterNetwork: 'rgba(28,133,119,.55)' };
function miniMapping() { const e = composer.info?.studyWorld; if (!e) return null; const nx = e.gx1 - e.gx0 + 1, ny = e.gy1 - e.gy0 + 1; const S = mini.width / Math.max(nx, ny); return { e, S, toPx: (x, z) => [(x / CELL_M - (e.gx0 - .5)) * S, (z / CELL_M - (e.gy0 - .5)) * S], toWorld: (px, py) => ({ x: (px / S + e.gx0 - .5) * CELL_M, z: (py / S + e.gy0 - .5) * CELL_M }) }; }
function drawMinimap() {
  const t0 = performance.now(); const m = miniMapping(); if (!m) return; const { e, S } = m; mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.fillStyle = '#dde1e5'; mctx.fillRect(0, 0, mini.width, mini.height);
  mctx.strokeStyle = 'rgba(36,48,62,.12)'; mctx.lineWidth = 1; for (let i = 0; i <= e.gx1 - e.gx0 + 1; i++) { mctx.beginPath(); mctx.moveTo(i * S + .5, 0); mctx.lineTo(i * S + .5, (e.gy1 - e.gy0 + 1) * S); mctx.stroke(); } for (let j = 0; j <= e.gy1 - e.gy0 + 1; j++) { mctx.beginPath(); mctx.moveTo(0, j * S + .5); mctx.lineTo((e.gx1 - e.gx0 + 1) * S, j * S + .5); mctx.stroke(); }
  const cell = (gx, gy) => [(gx - e.gx0) * S, (gy - e.gy0) * S];
  for (const c of composer.info?.cells ?? []) { const [x, y] = cell(c.gx, c.gy); mctx.fillStyle = DNA_FILL[c.cityId] ?? '#999'; mctx.fillRect(x + 1, y + 1, S - 1, S - 1); }
  for (const h of composer.info?.hybridRegions ?? []) { const [gx, gy] = h.chunkId.slice(2).split('_').map(Number); const [x, y] = cell(gx, gy); mctx.strokeStyle = '#8c4f22'; mctx.lineWidth = 1.5; mctx.strokeRect(x + 2, y + 2, S - 4, S - 4); }
  for (const c of candidateList()) { const [x, y] = cell(c.gx, c.gy); mctx.strokeStyle = c.preferred ? '#a8652e' : 'rgba(168,101,46,.6)'; mctx.setLineDash([2, 2]); mctx.lineWidth = 1; mctx.strokeRect(x + 1.5, y + 1.5, S - 3, S - 3); mctx.setLineDash([]); }
  for (const o of composer.origins) { const [x, y] = m.toPx(o.x, o.z); mctx.beginPath(); mctx.arc(x, y, 4, 0, Math.PI * 2); mctx.fillStyle = o.founded ? DNA_COLOUR[o.dna] : '#fbfaf7'; mctx.fill(); mctx.strokeStyle = DNA_COLOUR[o.dna]; mctx.lineWidth = 1.5; mctx.stroke(); }
  drawMiniViewport(m);
  mctx.fillStyle = '#22252b'; mctx.font = '600 10px system-ui'; mctx.fillText('N', mini.width - 12, 12);
  const cap = composer.info?.capacity; if (cap) $('miniStats').textContent = `${cap.world.chunksX} × ${cap.world.chunksY} chunks · ${cap.world.km} km · generated ${cap.generated}/${cap.total} · origins ${cap.origins}/${cap.maxOrigins} · ${cap.supportedDNA} DNA types`;
  studio.minimapDirty = false; studio.timings.minimapMs.push(performance.now() - t0); if (studio.timings.minimapMs.length > 300) studio.timings.minimapMs.shift();
}
mini.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); const m = miniMapping(); if (!m) return; const r = mini.getBoundingClientRect(); const p = m.toWorld((e.clientX - r.left) * mini.width / r.width, (e.clientY - r.top) * mini.height / r.height); if (views.mode !== 'world' && view3d) void focus3d(p); else { view.ox = p.x - view.w / view.s / 2; view.oz = p.z - view.h / view.s / 2; } studio.minimapDirty = true; dirty = true; });
// ---------- debug panel ----------
function renderDebug() { const d = composer.info; if (!d) return; renderPocketInfo(d); d.diagnosticsTrace = d.traceTail; const f = d.lastFailure, g = f?.diagnostic; const head = f ? [`LAST FAILURE  ${f.action?.kind} ${f.action?.city ?? ''} (${f.action?.gx}, ${f.action?.gy})`, `exception     ${g ? `${g.name}: ${g.message}` : f.reason}`, `stage         ${g?.stage ?? '-'} · front ${g?.front ?? '-'}`, `world hash    ${f.worldHash} · unchanged ${f.unchanged}`, `retry         ${f.generatorException ? (f.retryable ? `allowed (attempt ${f.attempts} of ${f.retryLimit})` : 'chunk withdrawn after repeated failure') : 'validator refusal (withdrawn)'}`, ''].join(String.fromCharCode(10)) : 'No failure recorded.' + String.fromCharCode(10, 10); $('diagnostics').textContent = head + JSON.stringify({ lastFailure: d.lastFailure ?? null, diagnostics: (d.diagnostics ?? []).slice(-3), encounters: d.encounterStatus ?? [], trace: d.traceTail ?? [] }, null, 1).slice(0, 6000); }
fetch(new URL('../city-02e/dna-examples.json', import.meta.url)).then(r => r.json()).then(reg => { studio.cards = reg.cards; renderCards(); dirty = true; });
$('overview').addEventListener('click', () => { if (views.mode === 'world') overview(); else void setViewMode('world').then(ok => { if (ok) overview(); }); });

// ---------- CITY-02F: one-step founding (double-click a ghost) and three camera modes ----------
// Founding states per origin: DRAGGING (card in hand) -> PREVIEWING (planted, ghost editable) -> CONFIRMING (double-click
// accepted once) -> GENERATING (the founding event runs in the world worker) -> ESTABLISHED (committed). A failed founding
// returns to PREVIEWING with the world unchanged. Camera modes never touch the World State: World View is the 2D map;
// City and Explore View draw the committed geometry in 3D (view3d.js).
const PHASE_ORDER = ['DRAGGING', 'PREVIEWING', 'CONFIRMING', 'GENERATING', 'ESTABLISHED'];
const phases = new Map(); const phaseLog = [];
const views = { mode: 'world', supported3d: webglAvailable(), auto: null, packetKey: null, cityOrbit: null, droppingCard: false, duplicateConfirmations: 0, ignoredDblclicks: 0, acts: [], timings: { switches: [], founding: [] }, compassYaw: 0, lastPacket: null };
let view3d = null;
function setPhase(id, to, extra = {}) { const from = phases.get(id) ?? null; if (from === to) return; phases.set(id, to); phaseLog.push({ t: Math.round(performance.now()), origin: id, from, to, ...extra }); dirty = true; }
function syncPhases() {
  for (const o of composer.origins) { const p = phases.get(o.id); if (o.founded) { if (p !== 'ESTABLISHED') setPhase(o.id, 'ESTABLISHED'); } else if (!p) { if (views.droppingCard) phases.set(o.id, 'DRAGGING'); setPhase(o.id, 'PREVIEWING'); } else if (p === 'ESTABLISHED') setPhase(o.id, 'PREVIEWING', { reason: 'undo' }); }
  for (const id of [...phases.keys()]) if (!composer.origins.some(o => o.id === id)) phases.delete(id);
}
const phaseLabel = o => ({ PREVIEWING: 'double-click its ghost to found', CONFIRMING: 'confirmed · waiting', GENERATING: 'founding…', DRAGGING: 'placing…' })[phases.get(o.id) ?? 'PREVIEWING'] ?? '';
// an unfounded origin owns its whole chunk for input: no growth, Touch, Pull or second planting starts there
const ghostAt = e => { if (studio.cardDrag || views.mode !== 'world') return null; const p = worldPoint(e); const gx = Math.round(p.x / CELL_M), gy = Math.round(p.z / CELL_M); return composer.origins.find(o => !o.founded && o.cell.gx === gx && o.cell.gy === gy) ?? null; };
function ghostDown(e, o) {
  const ph = phases.get(o.id); if (ph === 'CONFIRMING' || ph === 'GENERATING' || composer.busy) return; // consumed: nothing else may start here
  composer.drag = { id: o.id, from: { ...o.cell }, to: { ...o.cell }, t0: performance.now() }; composer.failure = null; canvas.setPointerCapture(e.pointerId); dirty = true;
}
// A double-click confirms a ghost only when BOTH of its presses landed on that ghost, i.e. the ghost existed before the
// gesture: a double-click on empty ground in Plant mode may plant on its first click, but it never founds that new origin.
const downs = []; canvas.addEventListener('pointerdown', e => { downs.push({ t: e.timeStamp, ghost: ghostAt(e)?.id ?? null }); if (downs.length > 2) downs.shift(); }, true);
canvas.addEventListener('dblclick', e => {
  e.preventDefault(); if (views.mode !== 'world') return; const p = worldPoint(e); const gx = Math.round(p.x / CELL_M), gy = Math.round(p.z / CELL_M);
  const o = composer.origins.find(x => !x.founded && x.cell.gx === gx && x.cell.gy === gy);
  if (o && downs.length === 2 && downs.every(d => d.ghost === o.id)) void confirmOrigin(o.id, 'double-click'); else { views.ignoredDblclicks++; if (o) status('This ghost was placed by this gesture: double-click it again to found the city.'); }
});
async function confirmOrigin(id, via = 'api') {
  const t0 = performance.now(); const ph = phases.get(id); if (ph === 'CONFIRMING' || ph === 'GENERATING') { views.duplicateConfirmations++; return null; }
  const o = composer.origins.find(x => x.id === id); if (!o || o.founded) return null;
  const g = ghostFor(o.dna, o.cell.gx, o.cell.gy, true);
  if (g.kind === 'refused') { composer.failure = { gx: o.cell.gx, gy: o.cell.gy, dna: o.dna, reasons: g.result.reasons }; status(`City cannot be founded here: ${g.result.reasons[0]}`); dirty = true; return null; }
  const rec = { origin: id, dna: o.dna, cell: { ...o.cell }, via, preview: g.kind, hashBefore: state.hash }; views.timings.founding.push(rec);
  setPhase(id, 'CONFIRMING', { via, preview: g.kind }); requestAnimationFrame(() => { rec.ackFrameMs = Math.round(performance.now() - t0); });
  while (composer.busy) await new Promise(r => setTimeout(r, 25)); // an earlier action (a move) completes first; no second confirmation is asked
  setPhase(id, 'GENERATING'); rec.waitMs = Math.round(performance.now() - t0);
  const r = await act({ kind: 'found', originId: id }, `Founding ${ORIGIN_DNAS[o.dna]}: terrain event, then roads, blocks, parcels and buildings…`);
  rec.resultMs = Math.round(performance.now() - t0); rec.workerMs = Math.round(composer.timings.actions.at(-1)?.workerMs ?? 0); rec.accepted = Boolean(r?.accepted); rec.hashAfter = state.hash;
  if (!r?.accepted) { rec.reason = r?.reason ?? 'no response'; setPhase(id, 'PREVIEWING', { failed: rec.reason }); composer.failure = { gx: o.cell.gx, gy: o.cell.gy, dna: o.dna, reasons: [rec.reason] }; status(`Founding failed: ${rec.reason} Existing world preserved; the ghost is still editable.`); renderPanel(); dirty = true; return r; }
  const sig = r.event?.detail?.signatures ?? null; rec.chunkId = r.event?.detail?.chunkId ?? null; rec.previewMatches = g.kind === 'verified' ? JSON.stringify(g.result.signatures) === JSON.stringify(sig) : null;
  requestAnimationFrame(() => { rec.firstConstructionFrameMs = Math.round(performance.now() - t0); }); // the first frame that draws the committed region's construction stages
  flyTo({ x: o.x, z: o.z });
  if (views.supported3d && rec.chunkId) views.auto = { at: performance.now() + (animation ? STAGES.find(s => s[0] === '3D extrusion')[1] - 500 : 0), focus: { x: o.x, z: o.z }, revealId: rec.chunkId };
  return r;
}
// ---------- persistent ghosts of planted, unfounded origins ----------
function ensurePreview(dna, gx, gy) { const ctx = previewContext(dna, gx, gy); const key = ctxKey(ctx); const P = studio.preview; if (P.cache.has(key) || P.inflight?.key === key || P.pending?.key === key || P.queue.some(q => q.key === key)) return; P.queue.push({ key, ctx }); pumpQueue(); }
function pumpQueue() { const P = studio.preview; if (P.inflight || P.pending) return; while (P.queue.length) { const q = P.queue.shift(); if (!P.cache.has(q.key)) { sendPreview(q.key, q.ctx); return; } } }
function drawPlantedGhosts() {
  for (const o of composer.origins) {
    if (o.founded || composer.drag?.id === o.id) continue; ensurePreview(o.dna, o.cell.gx, o.cell.gy);
    const ph = phases.get(o.id) ?? 'PREVIEWING'; const g = drawGhost(o.cell, o.dna, true, true); const busy = ph === 'CONFIRMING' || ph === 'GENERATING';
    const [x, y, w] = cellRect(o.cell.gx, o.cell.gy); ctx.save(); ctx.strokeStyle = g.kind === 'refused' ? COLOURS.failure : busy ? '#a8652e' : '#2e7d50'; ctx.lineWidth = 2; if (busy) { ctx.setLineDash([6, 4]); ctx.lineDashOffset = -performance.now() / 40; } ctx.strokeRect(x + 1, y + 1, w - 2, w - 2); ctx.restore();
    const label = ph === 'CONFIRMING' ? 'confirmed · waiting for the world' : ph === 'GENERATING' ? 'founding · terrain event and city generation…' : g.kind === 'refused' ? `cannot be founded: ${g.result.reasons[0]}` : `${g.kind === 'verified' ? 'verified' : 'approximate'} preview · double-click to found · drag to move`;
    ctx.save(); ctx.font = '12px system-ui, sans-serif'; const tw = ctx.measureText(label).width + 14; ctx.fillStyle = 'rgba(251,250,247,.96)'; ctx.fillRect(x, y + w + 4, tw, 22); ctx.fillStyle = g.kind === 'refused' ? COLOURS.failure : '#22252b'; ctx.fillText(label, x + 7, y + w + 19); ctx.restore();
  }
}
// ---------- camera modes ----------
function focusPoint() {
  const c = { x: view.ox + view.w / view.s / 2, z: view.oz + view.h / view.s / 2 }; const cells = composer.info?.cells ?? [];
  if (cells.some(k => Math.max(Math.abs(k.gx * CELL_M - c.x), Math.abs(k.gy * CELL_M - c.z)) <= 1536)) return c;
  const o = composer.origins.find(x => x.founded && x.dna === composer.selected) ?? composer.origins.find(x => x.founded); return o ? { x: o.x, z: o.z } : c;
}
async function ensure3d(focus) {
  if (!view3d) { view3d = new CityView3D(root, canvas.nextSibling); view3d.resize(view.w, view.h); }
  const fg = { gx: Math.round(focus.x / CELL_M), gy: Math.round(focus.z / CELL_M) }; const cells = composer.info?.cells ?? [];
  const ids = cells.filter(c => Math.max(Math.abs(c.gx - fg.gx), Math.abs(c.gy - fg.gy)) <= 2).map(c => c.chunkId).sort(); // bounded: at most 25 chunks around the focus
  const key = `${state.hash}|${ids.join(',')}`; const out = { fetched: false, built: 0 };
  if (key !== views.packetKey) { const t = performance.now(); const p = await rpc('city3d', { chunkIds: ids }); views.packetKey = key; view3d.retain(new Set(ids)); view3d.load(p.result); out.fetched = true; views.lastPacket = { ms: Math.round(performance.now() - t), workerMs: Math.round(p.workerMs), unchanged: p.result.unchanged, chunks: p.result.chunks.length, worldHash: p.result.worldHash }; }
  const d = c => Math.max(Math.abs(c.gx - fg.gx), Math.abs(c.gy - fg.gy)); view3d.pending.sort((a, b) => d(a) - d(b));
  while (view3d.pending.length && d(view3d.pending[0]) <= 1) { view3d.buildChunk(view3d.pending.shift()); out.built++; } view3d.updateMeanGround(); // the rest is time-sliced per frame
  return out;
}
const ORBIT_DEFAULT = { yaw: 20 * Math.PI / 180, pitch: -42 * Math.PI / 180, dist: 1500 };
function setModeButtons() { for (const b of document.querySelectorAll('[data-view]')) { b.setAttribute('aria-pressed', String(b.dataset.view === views.mode)); if (b.dataset.view !== 'world') b.disabled = !views.supported3d || !(composer.info?.cells ?? []).length; } $('exploreHelp').hidden = views.mode !== 'explore'; compass3d.hidden = views.mode === 'world'; root.classList.toggle('in3d', views.mode !== 'world'); }
async function setViewMode(mode, { focus = null, revealId = null, reason = 'user' } = {}) {
  if (!['world', 'city', 'explore'].includes(mode)) return false;
  if (studio.cardDrag || composer.drag) { status('Finish the drag first: the camera does not move during a city-card drag.'); return false; }
  if (mode !== 'world' && !views.supported3d) { status('City and Explore View need WebGL, which is not available here.'); return false; }
  if (mode !== 'world' && !(composer.info?.cells ?? []).length) { status('Found a city first: City and Explore View show committed geometry only.'); return false; }
  if (mode === views.mode && !view3d?.tween) return true;
  view3d?.interrupt(); views.auto = null; const from = views.mode; const t0 = performance.now(); const rec = { from, to: mode, reason, hashBefore: state.hash, acts: views.acts.length }; views.timings.switches.push(rec);
  if (from === 'world' && mode !== 'world') {
    const f = focus ?? focusPoint(); const prep = await ensure3d(f); rec.prepareMs = Math.round(performance.now() - t0); rec.fetched = prep.fetched; rec.built = prep.built;
    const c = { x: view.ox + view.w / view.s / 2, z: view.oz + view.h / view.s / 2 }; view3d.pose = view3d.topDownPose(c.x, c.z, view.h / view.s); view3d.applyPose(); view3d.mode = 'city'; views.mode = 'city'; view3d.show(true); setModeButtons();
    requestAnimationFrame(() => { rec.firstFrameMs = Math.round(performance.now() - t0); });
    const o = { target: { x: f.x, y: view3d.groundAt(f.x, f.z), z: f.z }, ...ORBIT_DEFAULT }; if (revealId) view3d.reveal(revealId, 1800);
    await new Promise(res => view3d.transition(view3d.orbitPose(o), 1000, 'world→city', { onDone: () => { view3d.orbit = o; res(); }, onInterrupt: () => { view3d.orbit = view3d.orbitFromPose(view3d.pose); res(); } }));
    if (mode === 'explore') return setViewMode('explore', { reason }); rec.totalMs = Math.round(performance.now() - t0); rec.hashAfter = state.hash; rec.actsAfter = views.acts.length; return true;
  }
  if (mode === 'world') {
    if (from === 'explore') { await setViewMode('city', { reason }); }
    const t = view3d.orbit?.target ?? { x: view3d.pose.x, z: view3d.pose.z }; const to = view3d.topDownPose(t.x, t.z, view.h / view.s); views.mode = 'world'; setModeButtons();
    await new Promise(res => view3d.transition(to, 800, 'city→world', { onDone: res, onInterrupt: res }));
    view.ox = t.x - view.w / view.s / 2; view.oz = t.z - view.h / view.s / 2; view3d.show(false); view3d.mode = 'world'; studio.minimapDirty = true; dirty = true;
    rec.totalMs = Math.round(performance.now() - t0); rec.hashAfter = state.hash; rec.actsAfter = views.acts.length; return true;
  }
  if (mode === 'explore') {
    const t = view3d.orbit?.target ?? { x: view3d.pose.x, z: view3d.pose.z }; await ensure3d(t); const sp = view3d.streetPointNear(t.x, t.z);
    if (!sp) { status('No street to stand on near this point.'); return false; } views.cityOrbit = view3d.orbit ? { ...view3d.orbit, target: { ...view3d.orbit.target } } : null;
    const yaw = Math.atan2(sp.dx, -sp.dz); const eye = { x: sp.x, y: view3d.surfaceAt(sp.x, sp.z) + 1.7, z: sp.z, yaw, pitch: -3 * Math.PI / 180 };
    views.mode = 'explore'; view3d.mode = 'explore'; view3d.orbit = null; setModeButtons(); rec.prepareMs = Math.round(performance.now() - t0);
    await new Promise(res => view3d.transition(eye, 1300, 'city→explore', { onDone: res, onInterrupt: res })); view3d.canvas.focus({ preventScroll: true });
    status('Explore View · W A S D or arrow keys to walk (Shift to run), drag to look, Esc returns to City View.'); rec.totalMs = Math.round(performance.now() - t0); rec.hashAfter = state.hash; rec.actsAfter = views.acts.length; return true;
  }
  // explore -> city
  const p = view3d.pose; const o = views.cityOrbit && Math.hypot(views.cityOrbit.target.x - p.x, views.cityOrbit.target.z - p.z) < 900 ? views.cityOrbit : { target: { x: p.x, y: view3d.groundAt(p.x, p.z), z: p.z }, yaw: p.yaw, pitch: -40 * Math.PI / 180, dist: 700 };
  views.mode = 'city'; view3d.mode = 'city'; view3d.keys.clear(); setModeButtons();
  await new Promise(res => view3d.transition(view3d.orbitPose(o), 1000, 'explore→city', { onDone: () => { view3d.orbit = o; res(); }, onInterrupt: () => { view3d.orbit = view3d.orbitFromPose(view3d.pose); res(); } }));
  rec.totalMs = Math.round(performance.now() - t0); rec.hashAfter = state.hash; rec.actsAfter = views.acts.length; return true;
}
async function focus3d(p) { // minimap navigation in City / Explore View
  await ensure3d(p);
  if (views.mode === 'city' && view3d.orbit) { const o = { ...view3d.orbit, target: { x: p.x, y: view3d.groundAt(p.x, p.z), z: p.z } }; view3d.transition(view3d.orbitPose(o), 500, 'minimap pan', { onDone: () => { view3d.orbit = o; }, onInterrupt: () => { view3d.orbit = view3d.orbitFromPose(view3d.pose); } }); }
  else if (views.mode === 'explore') { const sp = view3d.streetPointNear(p.x, p.z); if (sp) view3d.transition({ ...view3d.pose, x: sp.x, z: sp.z, y: view3d.surfaceAt(sp.x, sp.z) + 1.7 }, 600, 'minimap move'); }
}
function drawMiniViewport(m) {
  mctx.strokeStyle = '#22252b'; mctx.lineWidth = 1.5;
  if (views.mode !== 'world' && view3d?.visible) {
    const fp = view3d.footprint(); mctx.beginPath(); fp.forEach((q, i) => { const [x, y] = m.toPx(q.x, q.z); if (i) mctx.lineTo(x, y); else mctx.moveTo(x, y); }); mctx.closePath(); mctx.fillStyle = 'rgba(34,37,43,.08)'; mctx.fill(); mctx.stroke();
    const [cx, cy] = m.toPx(view3d.pose.x, view3d.pose.z); const f = forwardOf(view3d.pose.yaw, 0); mctx.beginPath(); mctx.arc(cx, cy, 3, 0, Math.PI * 2); mctx.fillStyle = '#a8652e'; mctx.fill(); mctx.beginPath(); mctx.moveTo(cx, cy); mctx.lineTo(cx + f.x * 12, cy + f.z * 12); mctx.strokeStyle = '#a8652e'; mctx.stroke(); return;
  }
  const [vx0, vy0] = m.toPx(view.ox, view.oz), [vx1, vy1] = m.toPx(view.ox + view.w / view.s, view.oz + view.h / view.s); mctx.strokeRect(vx0, vy0, vx1 - vx0, vy1 - vy0);
}
const compass3d = $('compass3d');
function drawCompass3d() { // north on screen: heading h puts north at -h
  const c = compass3d.getContext('2d'); views.compassYaw = -(view3d?.pose.yaw ?? 0); c.clearRect(0, 0, 64, 64); c.save(); c.translate(32, 32);
  c.fillStyle = 'rgba(251,250,247,.92)'; c.strokeStyle = 'rgba(36,48,62,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 24, 0, Math.PI * 2); c.fill(); c.stroke();
  c.rotate(views.compassYaw); c.fillStyle = '#22252b'; c.beginPath(); c.moveTo(0, -19); c.lineTo(5, 3); c.lineTo(0, 0); c.lineTo(-5, 3); c.closePath(); c.fill(); c.strokeStyle = '#22252b'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 17); c.stroke();
  c.font = '600 9px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('N', 0, -21 + 0.5); c.restore();
}
let compassVersion = -1;
function tick3d(now) {
  if (views.auto && now >= views.auto.at && !composer.busy && !studio.cardDrag && !composer.drag) { const a = views.auto; views.auto = null; void setViewMode('city', { focus: a.focus, revealId: a.revealId, reason: 'after founding' }); }
  if (!view3d || (views.mode === 'world' && !view3d.tween && !view3d.visible)) return;
  view3d.tick(now); if (view3d.version !== compassVersion) { compassVersion = view3d.version; drawCompass3d(); syncMinimap(); }
}
for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => void setViewMode(b.dataset.view));
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && views.mode === 'explore') { void setViewMode('city'); return; }
  const m = { Digit1: 'world', Digit2: 'city', Digit3: 'explore' }[e.code]; if (m) void setViewMode(m);
});

// ---------- CITY-03A: DNA slots (card availability) and the developer DNA diagnostics layer ----------
// Card availability is DERIVED from the world's DNA slots (worker info.capacity.slots, i.e. the authoritative origins);
// the page keeps no separate "used" flag. Undo / branch / a new world change the slots and therefore the cards.
const dnaDebug = { on: debugDNA };
const slotOf = dna => composer.info?.capacity?.slots?.find(s => s.dna === dna) ?? null;
const usedDNA = dna => Boolean(slotOf(dna)?.used);
function updateCardStates() {
  for (const el of document.querySelectorAll('.city-card')) {
    const s = slotOf(el.dataset.dna); const used = Boolean(s?.used); el.dataset.baseTitle ??= el.title;
    el.classList.toggle('used', used); el.setAttribute('aria-disabled', String(used)); el.dataset.origin = s?.originId ?? '';
    let tag = el.querySelector('.used-tag'); if (used && !tag) { tag = document.createElement('span'); tag.className = 'used-tag'; el.append(tag); }
    if (tag) { tag.hidden = !used; tag.textContent = s?.founded ? 'Placed · founded' : 'Placed'; }
    const em = el.querySelector('.card-meta em'); if (em) em.textContent = used ? `in this world: ${s.originId}` : 'available';
    el.title = used ? `${s.name} is already placed in this world (${s.originId}). One origin per DNA: select its origin on the map to move it, or grow the city.` : el.dataset.baseTitle;
  }
  if (usedDNA(composer.dna)) { const free = composer.info?.capacity?.slots?.find(x => !x.used); if (free) selectDNA(free.dna); }
}
const pct = v => `${Math.round(v * 100)}`;
function influenceText(x, z) {
  const src = composer.origins.filter(o => o.founded).map(o => ({ id: o.id, dna: o.dna, x: o.x, z: o.z })); const r = influenceAt(src, x, z, INFLUENCE_03A);
  const per = src.map(s => `${s.id} ${ORIGIN_DNAS[s.dna]} ${influenceAt([s], x, z, INFLUENCE_03A).strength.toFixed(2)}`).join(' · ');
  return { r, lines: [`absolute: ${per || 'no founded origin'}`, r.significant ? `relative: ${Object.entries(r.relative).map(([d, v]) => `${ORIGIN_DNAS[d]} ${pct(v)} %`).join(' / ')} · strength ${r.strength.toFixed(2)}` : `no significant influence (strength ${r.strength.toFixed(2)} < ${INFLUENCE_03A.minStrength}): the growing city keeps its own DNA`] };
}
function drawDnaDiagnostics() {
  if (!(debugDNA || dnaDebug.on) || clean) return; const info = composer.info; if (!info) return;
  ctx.save(); ctx.font = '11px system-ui, sans-serif';
  for (const c of info.chunkPolicies ?? []) {
    const [x, y, w] = cellRect(c.gx, c.gy); ctx.strokeStyle = DNA_COLOUR[c.cityId] ?? '#22252b'; ctx.lineWidth = 2; ctx.setLineDash(c.hybrid ? [6, 3] : []); ctx.strokeRect(x + 2, y + 2, w - 4, w - 4); ctx.setLineDash([]);
    if (w < 90) continue; const t = influenceText(c.gx * CELL_M, c.gy * CELL_M);
    const lines = [`${c.id} · grown by ${ORIGIN_DNAS[c.cityId] ?? c.cityId}`, c.hybrid ? `negotiated with ${ORIGIN_DNAS[c.hybrid.secondary]}: ${Object.entries(c.hybrid.rules).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).slice(0, 4).join(', ')}` : 'single-DNA policy', ...t.lines];
    const tw = Math.max(...lines.map(l => ctx.measureText(l).width)) + 10; ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.fillRect(x + 4, y + 4, Math.min(tw, w - 8), lines.length * 14 + 6); ctx.fillStyle = '#22252b'; lines.forEach((l, i) => ctx.fillText(l, x + 9, y + 17 + i * 14, w - 18));
  }
  const enc = info.encounterStatus?.[0]; const head = enc ? `Encounter ${enc.state} · adjacent ${enc.flags.adjacent} · road joined ${enc.flags.networkConnected} · negotiated ${enc.negotiatedRegions.length} region(s) · fused ${enc.flags.fused}` : 'Encounter: fewer than two founded cities';
  const at = composer.hover ?? hover; const hv = at ? influenceText(at.x, at.z).lines : []; const all = [`DNA diagnostics (developer) · ${INFLUENCE_03A.version} · core ${INFLUENCE_03A.coreM} m, outer ${INFLUENCE_03A.outerM} m`, head, ...(hv.length ? ['At the cursor:', ...hv] : [])];
  const tw = Math.max(...all.map(l => ctx.measureText(l).width)) + 14; const y0 = 150; ctx.fillStyle = 'rgba(34,37,43,.88)'; ctx.fillRect(view.w / 2 - tw / 2, y0, tw, all.length * 15 + 10); ctx.fillStyle = '#fbfaf7'; all.forEach((l, i) => ctx.fillText(l, view.w / 2 - tw / 2 + 7, y0 + 16 + i * 15)); ctx.restore(); // top centre, clear of the footer and the panels
}
$('dnaDebug').checked = dnaDebug.on; $('dnaDebug').addEventListener('change', e => { dnaDebug.on = e.target.checked; dirty = true; });

// ---------- CITY-03B: frontier states on the existing candidate overlay (no new panel) ----------
// States come from the world (worker candidates.frontier); the page only adds the transient states while the worker works.
const STATE_TAG = { TERRAIN_GENESIS_ELIGIBLE: 'terrain genesis first', TERRAIN_COMMITTED: 'terrain committed', URBAN_GROWTH_ELIGIBLE: '', BLOCKED_WITH_REASON: 'blocked' };
function drawFrontierTags() {
  if (clean) return; const info = composer.info; ctx.save(); ctx.font = '10px system-ui, sans-serif';
  for (const t of info?.terrainOnly ?? []) { const [x, y, w] = cellRect(t.gx, t.gy); ctx.fillStyle = 'rgba(214,196,160,.35)'; ctx.fillRect(x, y, w, w); ctx.strokeStyle = 'rgba(140,110,60,.7)'; ctx.setLineDash([2, 3]); ctx.strokeRect(x + 1, y + 1, w - 2, w - 2); ctx.setLineDash([]); if (w > 70) { const s = `terrain committed (${ORIGIN_DNAS[t.city]} genesis) · no streets yet`; ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.fillRect(x + 4, y + w - 20, Math.min(w - 8, ctx.measureText(s).width + 8), 16); ctx.fillStyle = '#5a4520'; ctx.fillText(s, x + 8, y + w - 8, w - 16); } }
  const data = candidateData(); if (data && composer.mode === 'world') for (const c of data.list) { const tag = STATE_TAG[c.state]; if (!tag || c.preferred) continue; const [x, y, w] = cellRect(c.gx, c.gy); if (w < 60) continue; ctx.fillStyle = 'rgba(251,250,247,.9)'; ctx.fillRect(x + 4, y + 4, ctx.measureText(tag).width + 8, 15); ctx.fillStyle = '#2d5a3d'; ctx.fillText(tag, x + 8, y + 15); }
  const p = composer.pending; if (p && composer.pendingState) { const [x, y, w] = cellRect(p.gx, p.gy); const s = composer.pendingState === 'TERRAIN_GENESIS_ELIGIBLE' ? 'TERRAIN_GENERATING → URBANIZING' : 'URBANIZING'; ctx.fillStyle = 'rgba(34,37,43,.85)'; ctx.fillRect(x + 4, y + w / 2 - 9, ctx.measureText(s).width + 10, 18); ctx.fillStyle = '#fbfaf7'; ctx.fillText(s, x + 9, y + w / 2 + 4); }
  ctx.restore();
}

// ---------- CITY-03C: pocket-scale morphology (History and debug; no new view-mode buttons) ----------
// "Regenerate pocket here" commits one `pocket` event at the camera centre (World View: map centre; City / Explore View:
// orbit target). The grammar runs in the worker on authoritative blocks / parcels; the page only draws what it returns.
// The rule overlay colours every grammar footprint by its rule role (developer layer, off by default; ?debug=pocket).
const pocket = { overlay: query.get('debug') === 'pocket', anim: null, last: null };
const ROLE_COLOUR = { 'street wall': 'rgba(190,88,60,.88)', 'court ring': 'rgba(64,112,168,.88)', corner: 'rgba(214,158,36,.95)', waterfront: 'rgba(32,146,146,.9)' };
const ROLE_ORDER = ['street wall', 'court ring', 'waterfront', 'corner']; // construction sequence: frontage first, accents last
function pocketCentre() {
  if (views.mode !== 'world' && view3d) { const t = view3d.orbit?.target ?? { x: view3d.pose.x, z: view3d.pose.z }; return { x: t.x, z: t.z }; }
  return { x: view.ox + view.w / view.s / 2, z: view.oz + view.h / view.s / 2 };
}
async function pocketHere(r = 110, at = null) {
  const c = at ?? pocketCentre(); const x = Math.round(c.x), z = Math.round(c.z);
  const res = await act({ kind: 'pocket', x, z, r }, `Regenerating the pocket at (${x}, ${z}), radius ${r} m, with the CITY-03C morphology grammar…`);
  if (res?.accepted) { pocket.last = res.record; pocket.anim = animation ? { t0: performance.now() } : null; if (views.mode !== 'world' && view3d) { await ensure3d(c); for (const g of res.record.regions) view3d.reveal(g.id, 1800); } dirty = true; }
  return res;
}
function drawPocket(now) {
  if (clean) return; const a = pocket.anim; const k = a ? Math.min(1, (now - a.t0) / 1800) : 1; if (a && k >= 1) pocket.anim = null; else if (a) dirty = true;
  if (!pocket.overlay && !pocket.anim) return; const parts = state.scene?.pocketParts ?? [];
  ctx.save();
  for (const p of parts) { const order = ROLE_ORDER.indexOf(p.role); if (pocket.anim && k < (order + 1) / ROLE_ORDER.length) continue; ctx.fillStyle = ROLE_COLOUR[p.role] ?? 'rgba(120,120,120,.8)'; line(ctx, p.p); ctx.fill(); }
  ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(36,48,62,.7)';
  for (const w of composer.info?.pocketWindows ?? []) { const [x, y] = P2(w.x, w.z); ctx.beginPath(); ctx.arc(x, y, w.r * view.s, 0, Math.PI * 2); ctx.stroke(); }
  if (pocket.overlay) { ctx.setLineDash([]); ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; const lx = view.w - 300, ly = view.h - 104; ctx.fillStyle = 'rgba(250,249,246,.92)'; ctx.fillRect(lx - 10, ly - 22, 134, 92); let y0 = ly - 4; for (const [role, col] of Object.entries(ROLE_COLOUR)) { ctx.fillStyle = col; ctx.fillRect(lx, y0 - 10, 12, 12); ctx.fillStyle = 'rgba(36,48,62,.9)'; ctx.fillText(role, lx + 18, y0); y0 += 18; } }
  ctx.restore();
}
function renderPocketInfo(d) {
  const el = $('pocketInfo'); if (!el) return; const r = d?.pocketLast;
  if (!r) { el.textContent = 'No pocket event yet. Centre the camera on committed blocks and press "Regenerate pocket here".'; return; }
  el.textContent = `Last pocket (${r.window.x}, ${r.window.z}) r ${r.window.r} m · ${r.ms} ms · ` + r.regions.map(g => `${g.id}${g.hybrid ? ' (transition)' : ''}: ${g.blocks} blocks, ${g.before} → ${g.after} buildings, ${Object.entries(g.rules).map(([k, v]) => `${k} ${v}`).join(', ')}`).join(' · ');
}
$('pocketHere').addEventListener('click', () => void pocketHere());
$('pocketDebug').checked = pocket.overlay; $('pocketDebug').addEventListener('change', e => { pocket.overlay = e.target.checked; dirty = true; });

function resize() { const r = canvas.getBoundingClientRect(); view.w = r.width; view.h = r.height; view3d?.resize(r.width, r.height); view.dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); dirty = true; }
new ResizeObserver(resize).observe(root);
let lastFrame = performance.now();
const animating = () => jobs.size || regionJobs.size || recent.size || failures.length || inflight?.kind === 'region' || composer.stepping || Boolean(composer.previous) || Boolean(studio.fly) || Boolean(studio.preview.inflight) || Boolean(studio.cardDrag) || [...phases.values()].some(p => p === 'CONFIRMING' || p === 'GENERATING');
function frame(t) {
  const interval = t - lastFrame;
  if (state.busy || scheduler.running || pointer || composer.running || animating()) { metrics.frameMs.push(interval); if (metrics.frameMs.length > 4000) metrics.frameMs.shift(); }
  if (dirty && hover && !animating()) { metrics.hoverFrameMs.push(interval); if (metrics.hoverFrameMs.length > 4000) metrics.hoverFrameMs.shift(); }
  lastFrame = t; if (views.mode === 'world' || !view3d?.visible || regionJobs.size || jobs.size) { if (dirty || animating()) { dirty = false; draw(); } } tick3d(t); requestAnimationFrame(frame);
}
resize(); requestAnimationFrame(frame);
window.__fusion01 = { pocketHere, pocket, drawFrontierTags,  updateCardStates, usedDNA, slotOf, dnaDebug, influenceText, setMode,  views, phases, phaseLog, get view3d() { return view3d; }, setViewMode, confirmOrigin, ensure3d, focusPoint, ghostAt, rpc, studio, drawMinimap, flyTo, overview, requestPreview, selectDNA, ghostFor, miniMapping, state, metrics, scheduler, jobs, regionJobs, composer, get scene() { return state.scene; }, fit, fitExtent, plant, plantAt, moveOrigin, act, undoWorld, branchPlan, setMode, select, chooseCandidate, refresh, loadTerrain, candidateList, candidateData,
  focus: (p, span = 400) => { view.s = Math.min(view.w, view.h) / span; view.ox = p.x - view.w / view.s / 2; view.oz = p.z - view.h / view.s / 2; dirty = true; }, view, setView: v => { Object.assign(view, v); dirty = true; },
  toScreen: p => { const r = canvas.getBoundingClientRect(); const q = P2(p.x, p.z); return { x: q[0] + r.left, y: q[1] + r.top }; },
  settled: () => scheduler.idle && !jobs.size && !regionJobs.size && !state.busy && !composer.busy, exportWorld: () => rpc('export').then(p => p.result), messages: () => messages,
  redraw: () => { dirty = true; }, map: mapState, scaleBar, forbiddenCells, spacingCheck };
$('seed').value = composer.seed; setModeButtons(); setMode('setup'); renderPanel(); void loadTerrain(composer.seed);
