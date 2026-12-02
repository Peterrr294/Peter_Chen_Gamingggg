// Isolated continuation: reuse PLAY-01A input, authoritative transactions and construction vocabulary.
import { IncrementalScheduler } from '../play-01a/scheduler.js';
import { ORIGIN_DNAS } from '../play-01a/worldConfig.js';
import { inside } from '../play-01a/geometry.js';
import { prepareScene, drawPrepared, closeScene } from './renderer.js';
import { drawBuilding, drawRoads, southOrder, STAGES } from '../directional-growth/construction.js';

const $ = id => document.getElementById(id);
const canvas = $('map'); const ctx = canvas.getContext('2d'); const root = $('world');
const workerCreatedAt=performance.now();const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const calls = new Map(); let sequence = 0; let messages = 0;
const state = { ready: false, config: null, hash: null, eventCount: 0, canUndo: false, worlds: [], scene: null, busy: false };
const metrics = { feedbackMs: [], commits: [], rejected: [], frameMs: [], longTasks: [], workerMs: [], memory: [], transitions: [], discarded: 0, disposedScenes: 0 };
const sceneCache = new Map(); let requestedVersion=0; let pendingWorld=null; let transitionRunning=false;
const discovery = new URLSearchParams(location.search).get('discovery') !== '0';
const view = { s: .8, ox: 0, oz: 0, w: 1, h: 1, dpr: 1 };
const jobs = new Map(); const regionJobs = new Map(); let lastPlayback = []; let lastRegionPlayback = [];
let ordered = []; let dirty = true; let hover = null; let pointer = null; let pan = null; let space = false; let gestureNumber = 0; let feedbackAt = null; let pendingFrame = []; let controlPending = false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let animation = new URLSearchParams(location.search).get('animate') !== '0' && !reduce.matches;
const P2 = (x, z) => [(x - view.ox) * view.s, (z - view.oz) * view.s];
const worldPoint = e => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / view.s + view.ox, z: (e.clientY - r.top) / view.s + view.oz }; };
const line = (c, a, transform = P2, close = true) => { c.beginPath(); for (let i = 0; i < a.length; i += 2) { const p = transform(a[i], a[i + 1]); if (i) c.lineTo(...p); else c.moveTo(...p); } if (close) c.closePath(); };
const status = text => { $('status').textContent = text; };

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
try { new PerformanceObserver(list => metrics.longTasks.push(...list.getEntries().map(e => ({ ms: e.duration, busy: scheduler.running })))).observe({ type: 'longtask', buffered: true }); } catch { /* optional browser metric */ }

function ground(r) {
  const image = new OffscreenCanvas(r.n, r.n); image.getContext('2d').putImageData(new ImageData(r.image, r.n, r.n), 0, 0);
  r.terrain = image;
  const cache = new OffscreenCanvas(1024, 1024); const c = cache.getContext('2d'); c.drawImage(image, 0, 0, 1024, 1024);
  const T = (x, z) => [x - r.grid.originX + 512, z - r.grid.originZ + 512];
  drawRoads(c, r.roads, T, 1); c.strokeStyle = '#22252b24'; c.lineWidth = .45;
  for (const p of r.parcels) { line(c, p, T); c.stroke(); }
  r.ground = cache;
}
function fit() {
  if (!state.scene) return;
  const ss=state.scene.sources??[state.scene.origin];const xs=ss.map(s=>s.x),zs=ss.map(s=>s.z);
  view.s=Math.min(view.w/(Math.max(...xs)-Math.min(...xs)+1200),view.h/(Math.max(...zs)-Math.min(...zs)+1200));
  view.ox=(Math.max(...xs)+Math.min(...xs))/2-view.w/view.s/2;view.oz=(Math.max(...zs)+Math.min(...zs))/2-view.h/view.s/2;dirty=true;
}
function receive(packet, { refit = false } = {}) {
  Object.assign(state, packet.state); state.worlds = packet.worlds; state.ready = true;
  if (packet.scene) {
    const old=sceneCache.get(state.config.instanceId);if(old&&old.scene!==packet.scene){closeScene(old.scene);metrics.disposedScenes++;}
    state.scene=packet.scene;
    sceneCache.set(state.config.instanceId,{scene:packet.scene,hash:state.hash});
  }
  ordered=state.scene.ordered;const cached=sceneCache.get(state.config.instanceId);if(cached)cached.hash=state.hash;
  $('worldLabel').textContent = `Seed ${state.config.worldSeed} · ${ORIGIN_DNAS[state.config.originDNA]} · World ${state.worlds.findIndex(w => w.active) + 1}`;
  $('commitCount').textContent = `${state.eventCount} committed change${state.eventCount === 1 ? '' : 's'}${pointer?.mode === 'pull' ? ' · pointer held' : ''}`;
  $('undo').disabled = !state.canUndo && !scheduler.running;
  $('worlds').replaceChildren(...state.worlds.map((w, i) => new Option(`World ${i + 1} · Seed ${w.config.worldSeed} · ${ORIGIN_DNAS[w.config.originDNA]} · ${w.events} changes`, w.config.instanceId, false, w.active)));
  $('worlds').disabled = state.worlds.length < 2;
  $('discover').hidden=state.scene.sources.length<2;
  const other=state.scene.sources.find(s=>s.dna!==state.config.originDNA);if(other)$('discover').textContent=`Discover ${ORIGIN_DNAS[other.dna]}`;
  $('integration').hidden=!other;$('integration').textContent=other?'Two DNA sources · separate street roots; inter-city connection is not integrated.':'';
  if(state.scene.integration?.refusedEvents?.length){$('integration').hidden=false;$('integration').textContent=`Seam integration remains refused: ${state.scene.integration.refusedEvents.at(-1).seams[0].reason}`;}
  if (refit) fit(); dirty = true;
}
function updateGeometry(result) {
  if (!result.render) return;
  const { before, after } = result.render;
  state.scene.update(result);ordered=state.scene.ordered;
  const job = { before, after, t0: performance.now() };
  lastPlayback.push(job); if (animation) jobs.set(after.id, job);
  $('replay').disabled = false; $('skip').hidden = !jobs.size && !regionJobs.size;
}
const scheduler = new IncrementalScheduler(async intent => {
  const started = performance.now(); state.busy = true;
  const revealed = state.scene.regions.some(r => Math.abs(intent.position.x - r.grid.originX) <= 512 && Math.abs(intent.position.z - r.grid.originZ) <= 512);
  status(revealed ? 'Computing and validating one parcel…' : 'World reveal · generating one 1024 m region from the seed. This takes several seconds…');
  const packet = await rpc('apply', { instanceId: state.config.instanceId, intent: { ...intent, parentHash: state.hash } });
  if(packet.scene)packet.scene=await prepareScene(packet.scene);
  const arrived = performance.now(); state.busy = false;
  receive(packet); const result = packet.result;
  if (result.accepted) {
    updateGeometry(result);
    if (result.event.target.kind === 'region') {
      const r = state.scene.regions.find(r => r.id === result.event.target.chunkId);
      const job = { region: r, t0: performance.now() }; lastRegionPlayback.push(job); if (animation) regionJobs.set(r.id, job);
      $('replay').disabled = false;
    }
    const entry = { eventId: result.event.id, gestureId: intent.gestureId, interaction: intent.interaction, target: result.event.target, position: result.event.position, direction: result.event.direction, hash: result.stateHash, heldAtCommit: Boolean(pointer?.mode === 'pull'), requestToCommitMs: arrived - started, workerMs: packet.workerMs, timing: result.timing, at: arrived };
    metrics.commits.push(entry); pendingFrame.push(entry);
    metrics.workerMs.push(packet.workerMs);
    if (performance.memory) metrics.memory.push({ at: arrived, usedJSHeapSize: performance.memory.usedJSHeapSize });
    status(`Committed ${result.operation} · ${state.eventCount} changes`);
  } else { metrics.rejected.push(result); status(result.reason); }
  dirty = true; return result;
}, { intervalMs: 90, onError: error => { state.busy = false; status(error.message); } });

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
  $('hint').textContent = 'Pulling · move to guide the next commit. Release to stop pending work.'; dirty = true;
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => {
  if (state.busy && !state.ready) return;
  if (e.button === 1 || e.button === 2 || space) { pan = { x: e.clientX, y: e.clientY, ox: view.ox, oz: view.oz }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('panning'); return; }
  if (e.button !== 0 || !state.ready || scheduler.running || state.busy) return;
  const p = worldPoint(e); gestureNumber++;
  pointer = { id: e.pointerId, gestureId: `gesture-${gestureNumber}`, startX: e.clientX, startY: e.clientY, last: p, direction: { x: 0, z: 0 }, mode: 'press' };
  canvas.setPointerCapture(e.pointerId); hover = p; feedbackAt = performance.now(); dirty = true;
  $('hint').textContent = 'Preview · release for one change, or keep holding to continue. Geometry is validated before commit.';
  pointer.timer = setTimeout(beginPull, 120);
});
canvas.addEventListener('pointermove', e => {
  if (pan) { view.ox = pan.ox - (e.clientX - pan.x) / view.s; view.oz = pan.oz - (e.clientY - pan.y) / view.s; dirty = true; return; }
  hover = worldPoint(e); feedbackAt = performance.now();
  if (pointer) {
    const intent = localIntent(e);
    if (Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY) >= 6) { clearTimeout(pointer.timer); beginPull(); }
    if (pointer.mode === 'pull') scheduler.move(intent);
  }
  dirty = true;
});
function release(e, cancelled = false) {
  if (pan) { pan = null; canvas.classList.remove('panning'); return; }
  if (!pointer) return;
  clearTimeout(pointer.timer);
  if (!cancelled && pointer.mode === 'press') {
    lastPlayback = []; lastRegionPlayback = [];
    scheduler.touch(localIntent(e, 'touch'));
  } else scheduler.release();
  pointer = null; $('hint').textContent = 'Click a lot to grow. Hold and move to guide the next change.';
  $('commitCount').textContent = `${state.eventCount} committed change${state.eventCount === 1 ? '' : 's'}`; dirty = true;
}
canvas.addEventListener('pointerup', e => release(e));
canvas.addEventListener('pointercancel', e => release(e, true));
canvas.addEventListener('lostpointercapture', e => { if (pointer) release(e, true); });
canvas.addEventListener('pointerleave', () => { if (!pointer) hover = null; dirty = true; });
canvas.addEventListener('wheel', e => {
  e.preventDefault(); const p = worldPoint(e); const r = canvas.getBoundingClientRect();
  view.s = Math.min(8, Math.max(.08, view.s * Math.exp(-e.deltaY * .001)));
  view.ox = p.x - (e.clientX - r.left) / view.s; view.oz = p.z - (e.clientY - r.top) / view.s; dirty = true;
}, { passive: false });

async function control(type, payload = {}) {
  if(type==='create'||type==='switch')return requestWorld(type,payload);
  if(transitionRunning){status('A new world is preparing. The current camera remains free; Undo resumes after the swap.');return;}
  if (controlPending) { status('Finish the current world operation before starting another.'); return; }
  controlPending = true; $('create').disabled = true; state.busy = true;
  if (pointer) { clearTimeout(pointer.timer); pointer = null; }
  await scheduler.stop(); state.busy = true;
  try {
    status(type === 'create' ? 'Generating a separate world; previous histories remain stored…' : 'Restoring the recorded world…');
    const packet = await rpc(type, payload);if(packet.scene)packet.scene=await prepareScene(packet.scene); jobs.clear(); regionJobs.clear(); lastPlayback = []; lastRegionPlayback = [];
    receive(packet, { refit: type !== 'undo' }); $('replay').disabled = true;
    status(type === 'undo' ? (packet.result ? 'Entire gesture undone.' : 'Nothing to undo.') : `Ready · Seed ${state.config.worldSeed} · ${ORIGIN_DNAS[state.config.originDNA]}`);
    return packet;
  } catch (error) { status(error.message); }
  finally { state.busy = false; controlPending = false; $('create').disabled = false; dirty = true; }
}
async function requestWorld(type,payload){
  const requestVersion=++requestedVersion;const started=performance.now();
  const selected=type==='switch'?state.worlds.find(w=>w.config.instanceId===payload.instanceId)?.config:payload.config;
  pendingWorld={type,payload,config:{...selected,discovery:selected?.discovery??discovery},requestVersion,started};
  if(pointer){clearTimeout(pointer.timer);pointer=null;}scheduler.release();state.busy=true;dirty=true;
  if(transitionRunning)return null;transitionRunning=true;
  try{
    while(pendingWorld){
      const item=pendingWorld;pendingWorld=null;await scheduler.stop();
      const previousHash=state.hash;const previousView={...view};
      const clientCache=Object.fromEntries([...sceneCache].map(([id,x])=>[id,x.hash]));
      const response=await rpc('prepare',{config:item.config,instanceId:item.payload.instanceId,requestVersion:item.requestVersion,clientCache});
      if(item.requestVersion!==requestedVersion){if(response.scene)closeScene(response.scene);await rpc('discard',{requestVersion:item.requestVersion});metrics.discarded++;continue;}
      let scene;
      try{scene=response.scene?await prepareScene(response.scene,()=>item.requestVersion===requestedVersion):sceneCache.get(response.state.config.instanceId)?.scene;}
      catch(error){await rpc('discard',{requestVersion:item.requestVersion});metrics.discarded++;if(item.requestVersion!==requestedVersion)continue;throw error;}
      if(item.requestVersion!==requestedVersion){if(response.scene)closeScene(scene);await rpc('discard',{requestVersion:item.requestVersion});metrics.discarded++;continue;}
      if(!scene)throw new Error('Valid replacement scene is unavailable.');
      const activated=await rpc('activate',{requestVersion:item.requestVersion,instanceId:response.state.config.instanceId});
      if(item.requestVersion!==requestedVersion){if(response.scene)closeScene(scene);metrics.discarded++;continue;}
      const swapStart=performance.now();jobs.clear();regionJobs.clear();lastPlayback=[];lastRegionPlayback=[];receive({...activated,scene},{refit:true});
      metrics.transitions.push({requestVersion:item.requestVersion,seed:state.config.worldSeed,workerMs:response.workerMs,cached:response.result.cached,preparation:response.scene?scene.preparation:null,usableMs:performance.now()-item.started,swapMs:performance.now()-swapStart,previousHash,hash:state.hash,oldViewNavigated:previousView.ox!==view.ox});
      status(`Ready · Seed ${state.config.worldSeed} · ${ORIGIN_DNAS[state.config.originDNA]}`);$('settings').open=false;
    }
  }catch(error){status(error.message);}
  finally{transitionRunning=false;state.busy=false;dirty=true;if(pendingWorld)void requestWorld(pendingWorld.type,pendingWorld.payload);}
  return state.ready;
}
$('undo').addEventListener('click', () => control('undo'));
$('discover').addEventListener('click',()=>{const other=state.scene?.sources.find(s=>s.dna!==state.config.originDNA);if(other){view.s=Math.min(view.w,view.h)/1100;view.ox=other.x-view.w/view.s/2;view.oz=other.z-view.h/view.s/2;dirty=true;status(`Exploring ${ORIGIN_DNAS[other.dna]} · generated streets and parcels, separate city root.`);}});
$('settings').addEventListener('toggle',()=>{if($('settings').open)document.documentElement.style.setProperty('--setup-top',`${$('settings').querySelector('summary').getBoundingClientRect().bottom+8}px`);});
function setAnimation(value) { animation = value; $('animation').setAttribute('aria-pressed', String(value)); if (!value) { jobs.clear(); regionJobs.clear(); } dirty = true; }
setAnimation(animation); reduce.addEventListener('change', e => { if (e.matches) setAnimation(false); });
$('animation').addEventListener('click', () => setAnimation(!animation));
$('skip').addEventListener('click', () => { jobs.clear(); regionJobs.clear(); $('skip').hidden = true; dirty = true; });
$('replay').addEventListener('click', () => {
  if (!animation || scheduler.running) return;
  jobs.clear(); regionJobs.clear(); const t = performance.now();
  for (const j of lastPlayback) jobs.set(j.after.id, { ...j, t0: t });
  for (const j of lastRegionPlayback) regionJobs.set(j.region.id, { ...j, t0: t });
  $('skip').hidden = !jobs.size && !regionJobs.size; status('Replaying committed footprints and extrusion. World state is unchanged.'); dirty = true;
});
$('worldForm').addEventListener('submit', async e => { e.preventDefault(); const packet = await control('create', { config: { worldSeed: $('seed').value, originDNA: $('dna').value } }); if (packet) { $('seed').value = state.config.worldSeed; $('settings').open = false; $('draftState').textContent = 'Draft values do not change the active world.'; } });
for (const id of ['seed', 'dna']) $(id).addEventListener('input', () => { $('draftState').textContent = 'Draft changed. Create a separate world to apply it.'; });
$('reroll').addEventListener('click', () => { const n = new Uint32Array(1); crypto.getRandomValues(n); $('seed').value = 1 + n[0] % 99999; $('draftState').textContent = 'Draft seed rerolled. The active world is unchanged.'; }); // setup randomness is recorded as an explicit seed before any generator runs
$('worlds').addEventListener('change', () => control('switch', { instanceId: $('worlds').value }));
$('export').addEventListener('click', async () => {
  await scheduler.stop(); const packet = await rpc('export');
  const url = URL.createObjectURL(new Blob([JSON.stringify(packet.result, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'play-01a-world-histories.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
});
addEventListener('keydown', e => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); void control('undo'); }
  if (e.code === 'Space') { e.preventDefault(); space = true; }
  if (e.key === 'Escape') { if (pointer) { clearTimeout(pointer.timer); pointer = null; } scheduler.release(); $('settings').open = false; }
  if (e.key === 'Enter' && e.target === root && state.ready && !scheduler.running) { gestureNumber++; lastPlayback = []; lastRegionPlayback = []; scheduler.touch({ interaction: 'touch', gestureId: `gesture-${gestureNumber}`, position: hover ?? { x: view.ox + view.w / view.s / 2, z: view.oz + view.h / view.s / 2 }, direction: { x: 0, z: 0 } }); }
});
addEventListener('keyup', e => { if (e.code === 'Space') space = false; });
addEventListener('blur', () => { space = false; pan = null; if (pointer) { clearTimeout(pointer.timer); pointer = null; } scheduler.release(); });

const footprintMs = STAGES.find(s => s[0] === 'building footprints').slice(1).reduce((a, b) => b - a)*.06;
const extrusionMs = STAGES.find(s => s[0] === '3D extrusion').slice(1).reduce((a, b) => b - a)*.27;
function draw() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = '#e6e1d5'; ctx.fillRect(0, 0, view.w, view.h);
  if (!state.scene) return;
  const now = performance.now();
  if(!regionJobs.size)drawPrepared(ctx,state.scene,view,jobs,{footprintMs,extrusionMs});else{
  for (const r of state.scene.regions) {
    const [x, y] = P2(r.grid.originX - 512, r.grid.originZ - 512); const w = 1024 * view.s;
    const job = regionJobs.get(r.id); const elapsed = job ? now - job.t0 : Infinity;
    if (elapsed >= 4400) { if (job) regionJobs.delete(r.id); ctx.drawImage(r.ground, x, y, w, w); }
    else {
      ctx.save(); ctx.globalAlpha = Math.min(1, elapsed / 350); ctx.drawImage(r.terrain, x, y, w, w); ctx.restore();
      if (elapsed >= 350) drawRoads(ctx, r.roads.slice(0, Math.ceil(r.roads.length * Math.min(1, (elapsed - 350) / 1250))), P2, view.s);
      ctx.strokeStyle = '#746d6044'; ctx.lineWidth = .6;
      if (elapsed >= 1600) for (const p of r.blocks) { line(ctx, p); ctx.stroke(); }
      if (elapsed >= 2100) for (const p of r.parcels.slice(0, Math.ceil(r.parcels.length * Math.min(1, (elapsed - 2100) / 900)))) { line(ctx, p); ctx.stroke(); }
    }
  }
  for (const b of ordered) {
    const j = jobs.get(b.id); let height = b.h;
    const r = state.scene.regions.find(r => regionJobs.has(r.id) && b.p[0] >= r.grid.originX - 512 && b.p[0] <= r.grid.originX + 512 && b.p[1] >= r.grid.originZ - 512 && b.p[1] <= r.grid.originZ + 512);
    if (r) { const t = now - regionJobs.get(r.id).t0; if (t < 3000) continue; height *= Math.min(1, Math.max(0, (t - 3500) / 900)); }
    if (j) { const f = Math.min(1, Math.max(0, (now - j.t0 - footprintMs) / extrusionMs)); height = (j.before?.h ?? 0) + (j.after.h - (j.before?.h ?? 0)) * (1 - (1 - f) ** 3); if (f === 1) jobs.delete(b.id); }
    drawBuilding(ctx, b, P2, view.s, height);
    if (j) { ctx.strokeStyle = '#21634e'; ctx.lineWidth = 2; line(ctx, b.p); ctx.stroke(); }
  }
  }
  for (const c of new URLSearchParams(location.search).get('debug')==='cells'?state.scene.frontier:[]) {
    const [x, y] = P2(c.gx * 1024 - 512, c.gy * 1024 - 512);
    ctx.save(); ctx.setLineDash([5, 7]); ctx.strokeStyle = c.status === 'eligible' ? '#22252b50' : '#9a403f60'; ctx.strokeRect(x, y, 1024 * view.s, 1024 * view.s); ctx.restore();
  }
  if (hover) {
    const q = P2(hover.x, hover.z); const c = state.scene.candidates.find(c => c.floors < c.maxFloors && hover.x >= c.box[0] && hover.z >= c.box[1] && hover.x <= c.box[2] && hover.z <= c.box[3] && inside(c.ring, hover));
    ctx.save();ctx.beginPath();ctx.arc(...q,120*view.s,0,Math.PI*2);ctx.setLineDash([3,5]);ctx.strokeStyle='#21634e66';ctx.lineWidth=1;ctx.stroke();ctx.restore();
    ctx.strokeStyle = c ? '#21634e' : '#a84921'; ctx.lineWidth = 2;
    if (c) { line(ctx, c.p); if (pointer) { ctx.fillStyle = '#21634e20'; ctx.fill(); } ctx.stroke(); } else { ctx.beginPath(); ctx.arc(...q, pointer ? 12 : 7, 0, Math.PI * 2); ctx.stroke(); }
    if (pointer && Math.hypot(pointer.direction.x, pointer.direction.z) > .01) { const d = pointer.direction; const l = Math.hypot(d.x, d.z); ctx.beginPath(); ctx.moveTo(...q); ctx.lineTo(q[0] + d.x / l * 52, q[1] + d.z / l * 52); ctx.stroke(); }
  }
  if (feedbackAt !== null) { metrics.feedbackMs.push(now - feedbackAt); feedbackAt = null; }
  for (const entry of pendingFrame.splice(0)) { entry.firstVisibleAt = now; entry.receiptToVisibleMs = now - entry.at; }
  $('skip').hidden = !jobs.size && !regionJobs.size;
}
function resize() { const r = canvas.getBoundingClientRect(); view.w = r.width; view.h = r.height; view.dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); dirty = true; }
new ResizeObserver(resize).observe(root);
let lastFrame = performance.now();
function frame(t) { if (state.busy || scheduler.running || pointer || jobs.size || regionJobs.size) { metrics.frameMs.push(t - lastFrame); if (metrics.frameMs.length > 4000) metrics.frameMs.shift(); } lastFrame = t; if (dirty || jobs.size || regionJobs.size) { dirty = false; draw(); } requestAnimationFrame(frame); }
resize(); requestAnimationFrame(frame);
window.__playB = { state, metrics, scheduler, jobs, regionJobs, requestWorld, get scene() { return state.scene; }, fit, focus: (p, span = 400) => { view.s = Math.min(view.w, view.h) / span; view.ox = p.x - view.w / view.s / 2; view.oz = p.z - view.h / view.s / 2; dirty = true; }, view, toScreen: p => { const r = canvas.getBoundingClientRect(); const q = P2(p.x, p.z); return { x: q[0] + r.left, y: q[1] + r.top }; }, settled: () => scheduler.idle && !jobs.size && !regionJobs.size && !state.busy, exportWorlds: () => rpc('export').then(p => p.result), messages: () => messages, get held() { return Boolean(pointer); } };
const query = new URLSearchParams(location.search);
window.__inspectPlayB=()=>rpc('inspect').then(p=>p.result);
$('seed').value = query.get('seed') ?? 6202; $('dna').value = query.get('dna') ?? 'manhattanGrid';
void control('create', { config: { worldSeed: query.get('seed') ?? 6202, originDNA: query.get('dna') ?? 'manhattanGrid' } });
