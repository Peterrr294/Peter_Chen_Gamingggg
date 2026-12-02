// A City of Cities — EXPLORE-01 explorable growing world (page). The world, growth and generators run in exploreWorker.js;
// this page only draws plain data (existing ChunkView / NetworkView / BuildingView) and turns clicks into player decisions.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChunkView } from '../seed-terrain/ChunkView.js';
import { NetworkView } from '../seed-terrain/NetworkView.js';
import { BuildingView } from '../seed-terrain/BuildingView.js';
import { createSampler } from '../seed-terrain/NetworkGenerator.js';

const SAVE_KEY = 'explore-01-decisions-v1';
const SIZE = 1024;
const $ = id => document.getElementById(id);
const frame = () => new Promise(r => requestAnimationFrame(() => r()));
const fmtKm = m => `${(m / 1000).toFixed(1)} km`;
const pct = x => `${Math.round(100 * x)} %`;
const DIR_LABEL = { north: 'North', south: 'South', east: 'East', west: 'West' };

// ---------- scene ----------
const canvas = $('world');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b1216);
const camera = new THREE.PerspectiveCamera(42, 1, 5, 40000);
const controls = new OrbitControls(camera, canvas);
controls.screenSpacePanning = false; controls.maxPolarAngle = Math.PI * 0.46; controls.enableDamping = true;
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x2a2018, 1.4));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-2000, 4000, 1500); scene.add(sun);
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

// ---------- state ----------
const state = {
  phase: 'loading', regions: new Map(), tiles: new Map(), options: [], selected: null, bridgeMode: false, anchor: null, anchorMesh: null,
  decisions: [], blocked: new Map(), last: null, growStart: 0, maxRegions: 15, regionCount: 0,
  metrics: { maxFrameGapMs: 0, frameGapsDuringGrow: [], longTasks: [], growMs: [], firstChoiceMs: null, startedAt: performance.now() },
};
window.__explore = { state }; // lab hook (verification)
try { new PerformanceObserver(l => { for (const e of l.getEntries()) state.metrics.longTasks.push({ t: Math.round(e.startTime), ms: Math.round(e.duration), phase: state.phase }); }).observe({ type: 'longtask', buffered: true }); } catch { /* not supported */ }

// ---------- worker ----------
let worker = null;
function startWorker(msg) {
  worker?.terminate();
  worker = new Worker(new URL('./exploreWorker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => onMessage(data);
  worker.onerror = e => showError(e.message || 'worker failed');
  worker.postMessage(msg);
}

let queue = Promise.resolve();
function onMessage(data) { queue = queue.then(() => handle(data)).catch(e => showError(e.message)); }
async function handle(data) {
  if (data.type === 'error') { showError(data.message); return; }
  if (data.type === 'status') return;
  if (data.type === 'region') { await addRegion(data.summary, data.layers, data); return; }
  if (data.type === 'blocked') { onBlocked(data); return; }
  if (data.type === 'frontier') { onFrontier(data); }
}

// ---------- regions ----------
const disposeTree = root => root.traverse(o => { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach(m => m.dispose()); else o.material?.dispose?.(); });
async function addRegion(summary, layers, msg) {
  const old = state.regions.get(summary.chunkId);
  if (old) { for (const v of [old.views.chunk, old.views.network, old.views.buildings]) { v.root.removeFromParent(); disposeTree(v.root); } old.marker?.removeFromParent(); }
  removeTile(summary.gx, summary.gy);
  const { fields, config } = layers.terrain;
  const views = { chunk: new ChunkView(scene), network: new NetworkView(scene), buildings: new BuildingView(scene) };
  const region = { summary, views, marker: null }; state.regions.set(summary.chunkId, region);
  const t0 = performance.now();
  views.chunk.update(fields, config, 'classes', null, null, null);
  await frame();
  views.network.update(layers.network, createSampler(fields).height);
  views.network.markers.visible = false;
  await frame();
  views.buildings.update(layers.buildings, { progressive: !msg.origin && !msg.revised });
  region.renderMs = Math.round(performance.now() - t0);
  if (summary.bridge) region.marker = bridgeMarker(summary.bridge, fields);
  if (msg.origin || msg.revised) return;
  state.decisions.push(msg.decision); save();
  state.last = { kind: 'grown', summary, ms: msg.ms };
  state.metrics.growMs.push({ ms: msg.ms, wallMs: Math.round(performance.now() - state.growStart), chunkId: summary.chunkId });
  journal(msg.decision, `grew ${summary.chunkId}${summary.bridge ? ` with a ${Math.round(summary.bridge.bridge.spanM)} m bridge` : ''}`, true);
  focusRegion(summary.gx, summary.gy);
  const reveal = performance.now(); // buildings rise in the order of the generator's own reveal (merged mesh, draw range)
  const tick = () => { const f = Math.min(1, (performance.now() - reveal) / 1400); views.buildings.reveal(f); if (f < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function bridgeMarker(b, fields) {
  const s = createSampler(fields); const g = new THREE.Group();
  const mid = { x: (b.bridge.from.x + b.bridge.to.x) / 2, z: (b.bridge.from.z + b.bridge.to.z) / 2 };
  const y = Math.max(s.height(b.bridge.from.x, b.bridge.from.z), s.height(b.bridge.to.x, b.bridge.to.z)) + 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(30, b.bridge.spanM * 0.8), 4, 8, 48), new THREE.MeshBasicMaterial({ color: 0xff4f9a }));
  ring.rotation.x = Math.PI / 2; ring.position.set(mid.x, y + 6, mid.z); g.add(ring);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 120, 8), new THREE.MeshBasicMaterial({ color: 0xff4f9a })); pin.position.set(mid.x, y + 60, mid.z); g.add(pin);
  scene.add(g); return g;
}

// ---------- frontier tiles (what can be seen from the edge) ----------
const COL = { land: new THREE.Color('#6f9c6a'), beyond: new THREE.Color('#a8794a'), water: new THREE.Color('#2f7fa6') };
function tileMesh(t) {
  const { survey } = t; const n1 = survey.n + 1; const pos = new Float32Array(n1 * n1 * 3); const col = new Float32Array(n1 * n1 * 3);
  let min = Infinity; let max = -Infinity; for (const h of survey.elevation) { min = Math.min(min, h); max = Math.max(max, h); }
  const c = new THREE.Color();
  for (let j = 0; j < n1; j += 1) for (let i = 0; i < n1; i += 1) {
    const k = j * n1 + i; pos[k * 3] = survey.origin.x + i * survey.step; pos[k * 3 + 1] = survey.elevation[k]; pos[k * 3 + 2] = survey.origin.z + j * survey.step;
    c.copy(survey.water[k] ? COL.water : survey.reach[k] ? COL.land : COL.beyond).multiplyScalar(0.75 + 0.35 * ((survey.elevation[k] - min) / Math.max(1, max - min)));
    c.toArray(col, k * 3);
  }
  const idx = []; for (let j = 0; j < survey.n; j += 1) for (let i = 0; i < survey.n; i += 1) { const a = j * n1 + i; idx.push(a, a + n1, a + 1, a + 1, a + n1, a + n1 + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82 }));
  const y = max + 8; const x0 = survey.origin.x; const z0 = survey.origin.z;
  const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y, z0), new THREE.Vector3(x0 + SIZE, y, z0), new THREE.Vector3(x0 + SIZE, y, z0 + SIZE), new THREE.Vector3(x0, y, z0 + SIZE)]), new THREE.LineBasicMaterial({ color: 0x93a39c }));
  const group = new THREE.Group(); group.add(mesh, outline); mesh.userData.tileKey = `${t.option.gx},${t.option.gy}`;
  return { group, mesh, outline };
}
function removeTile(gx, gy) { const k = `${gx},${gy}`; const t = state.tiles.get(k); if (t) { t.group.removeFromParent(); disposeTree(t.group); state.tiles.delete(k); } }
function onFrontier(data) {
  for (const k of [...state.tiles.keys()]) { const [gx, gy] = k.split(',').map(Number); removeTile(gx, gy); }
  state.options = data.tiles.map(t => t.option); state.maxRegions = data.maxRegions; state.regionCount = data.regionCount;
  for (const t of data.tiles) { const m = tileMesh(t); scene.add(m.group); state.tiles.set(`${t.option.gx},${t.option.gy}`, { ...m, ...t }); }
  if (state.phase === 'loading') { focusRegion(state.regions.values().next().value.summary.gx, state.regions.values().next().value.summary.gy, 2.6); state.metrics.firstChoiceMs = Math.round(performance.now() - state.metrics.startedAt); }
  state.phase = data.regionCount >= data.maxRegions ? 'done' : 'choosing';
  if (state.selected && !state.tiles.has(state.selected)) state.selected = null;
  paintTiles(); render();
  if (state.phase === 'done') showSummary();
}
function paintTiles() {
  for (const [k, t] of state.tiles) t.outline.material.color.set(k === state.selected ? 0xf2c14e : state.blocked.has(k) ? 0xff7a6b : 0x93a39c);
}

// ---------- decisions ----------
function grow(option, bridge = null) {
  if (state.phase !== 'choosing') return;
  state.phase = 'growing'; state.growStart = performance.now(); state.bridgeMode = false;
  const d = { gx: option.gx, gy: option.gy, parentChunkId: option.parentChunkId, ...(bridge ? { bridge } : {}) };
  state.pending = d;
  worker.postMessage({ type: 'grow', decision: d });
  render();
}
function onBlocked(data) {
  const k = `${data.decision.gx},${data.decision.gy}`; state.blocked.set(k, data.obstacle);
  state.decisions.push(data.decision); save();
  state.last = { kind: 'blocked', obstacle: data.obstacle, bridge: data.bridge, decision: data.decision, ms: data.ms };
  state.metrics.growMs.push({ ms: data.ms, wallMs: Math.round(performance.now() - state.growStart), blocked: true });
  journal(data.decision, data.obstacle.kind, false);
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.decisions.map(({ result, step, ...d }) => d))); } catch { /* storage unavailable */ } }
function journal(d, text, ok) {
  const li = document.createElement('li'); li.className = ok ? 'ok' : 'no';
  li.textContent = `${d.gx}, ${d.gy}${d.bridge ? ' + bridge' : ''}: ${text}`; $('journal').append(li);
}

// ---------- panel ----------
function option(k) { return state.options.find(o => `${o.gx},${o.gy}` === k) ?? null; }
function tileText(t) {
  const s = t.survey.stats; const seen = t.option.seen; const bits = [];
  bits.push(`${seen.landform ?? 'land'}`); bits.push(`water ${pct(s.waterShare)}`);
  if (s.landBeyondWaterShare > 0.02) bits.push(`${pct(s.landBeyondWaterShare)} of the land lies beyond water from your roads`);
  if (seen.steepestDeg > 25) bits.push(`slopes to ${Math.round(seen.steepestDeg)}°`);
  return bits.join(' · ');
}
function render() {
  const st = $('status'); const card = $('card'); const choices = $('choices');
  st.classList.toggle('busy', state.phase === 'growing' || state.phase === 'loading');
  const n = state.regionCount;
  if (state.phase === 'loading') st.innerHTML = 'Preparing the origin city… <span class="timer" id="timer"></span>';
  else if (state.phase === 'growing') st.innerHTML = `Growing ${DIR_LABEL[option(`${state.pending.gx},${state.pending.gy}`)?.direction] ?? ''} into (${state.pending.gx}, ${state.pending.gy})${state.pending.bridge ? ' with your bridge' : ''}: terrain, roads, blocks, parcels, buildings… <span class="timer" id="timer"></span>`;
  else if (state.phase === 'done') st.textContent = `The city has ${n} regions, the limit of this prototype.`;
  else st.textContent = `Region ${n} of ${state.maxRegions}. Choose where the city grows next.`;
  // Result card
  card.hidden = !state.last && !state.selected;
  card.className = 'card';
  let html = '';
  if (state.last?.kind === 'grown' && state.phase !== 'growing') {
    const s = state.last.summary; card.classList.add('grown');
    const dna = s.dna ? Object.entries(s.dna.weights).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)} ${pct(v)}`).join(' · ') : '';
    html += `<h2>New district (${s.gx}, ${s.gy})</h2><p class="facts">${fmtKm(s.counts.roadKm * 1000)} of streets · ${s.counts.buildings.toLocaleString()} buildings · ${dna} (${s.dna?.outcome ?? ''}) · ${(state.last.ms / 1000).toFixed(1)} s</p>`;
    if (s.bridge) html += `<p>Your bridge spans ${Math.round(s.bridge.bridge.spanM)} m at ${(100 * s.bridge.bridge.grade).toFixed(1)} % and joined ${fmtKm(s.bridge.joinedPieceM)} of streets on the far bank to your city.</p>`;
    if (s.integrity?.geographicLengthM > 0) html += `<p>${fmtKm(s.integrity.geographicLengthM)} of streets here lie beyond water and are not connected to your city. The city cannot grow on from them.</p>`;
  } else if (state.last?.kind === 'blocked' && state.phase !== 'growing') {
    card.classList.add('blocked');
    html += `<h2>Blocked at (${state.last.decision.gx}, ${state.last.decision.gy})</h2><p>${state.last.obstacle.text}</p>`;
    if (state.last.bridge?.status === 'refused' && state.last.bridge.bridge) html += `<p class="facts">Tried deck: ${Math.round(state.last.bridge.bridge.spanM)} m, grade ${(100 * state.last.bridge.bridge.grade).toFixed(1)} %.</p>`;
  }
  const t = state.selected ? state.tiles.get(state.selected) : null;
  if (t && state.phase === 'choosing') {
    const o = t.option;
    html += `<h2>${DIR_LABEL[o.direction] ?? ''} (${o.gx}, ${o.gy})</h2><p class="facts">Seen from the edge: ${tileText(t)}</p>`;
    if (state.blocked.has(state.selected)) html += `<p class="facts">Earlier attempt: ${state.blocked.get(state.selected).kind}.</p>`;
    if (state.bridgeMode) html += state.anchor ? `<p>Bridge anchor at (${Math.round(state.anchor.x)}, ${Math.round(state.anchor.z)}).</p><div class="actions"><button class="primary" id="growBridge">Grow with this bridge</button><button id="cancelBridge">Cancel</button></div>` : `<p>Click on the water in this region where the bridge should cross.</p><div class="actions"><button id="cancelBridge">Cancel</button></div>`;
    else html += `<div class="actions"><button class="primary" id="growHere" ${o.status === 'eligible' ? '' : 'disabled'}>Grow here</button><button id="bridgeHere" ${o.status === 'eligible' && t.survey.stats.waterShare > 0 ? '' : 'disabled'}>Grow with a bridge…</button></div>${o.status === 'eligible' ? '' : `<p class="facts">Not available: ${o.reason}</p>`}`;
  }
  card.innerHTML = html; card.hidden = !html;
  $('growHere')?.addEventListener('click', () => grow(option(state.selected)));
  $('bridgeHere')?.addEventListener('click', () => { state.bridgeMode = true; state.anchor = null; render(); });
  $('cancelBridge')?.addEventListener('click', () => { state.bridgeMode = false; state.anchor = null; state.anchorMesh?.removeFromParent(); render(); });
  $('growBridge')?.addEventListener('click', () => { const a = state.anchor; state.anchorMesh?.removeFromParent(); grow(option(state.selected), { x: Math.round(a.x), z: Math.round(a.z) }); });
  // Choices
  choices.innerHTML = '';
  if (state.phase === 'choosing') for (const [k, tile] of state.tiles) {
    const b = document.createElement('button'); b.type = 'button'; b.className = `choice${k === state.selected ? ' selected' : ''}${tile.option.status === 'eligible' ? '' : ' unavailable'}`;
    b.innerHTML = `<strong>${DIR_LABEL[tile.option.direction] ?? ''} · (${tile.option.gx}, ${tile.option.gy})${state.blocked.has(k) ? ' · blocked before' : ''}</strong><span>${tileText(tile)}</span>`;
    b.addEventListener('click', () => select(k)); choices.append(b);
  }
}
function select(k) { if (state.phase !== 'choosing') return; state.selected = k; state.bridgeMode = false; state.anchor = null; state.anchorMesh?.removeFromParent(); paintTiles(); const t = state.tiles.get(k); focusRegion(t.option.gx, t.option.gy, 1.6); render(); }
function showSummary() {
  const grown = state.decisions.filter(d => d.result?.grown !== false && !state.blocked.has(`${d.gx},${d.gy}`) || d.bridge);
  const regions = [...state.regions.values()].map(r => r.summary).filter(s => s.role !== 'core');
  const bridges = regions.filter(s => s.bridge);
  const blockedKinds = {}; for (const o of state.blocked.values()) blockedKinds[o.kind] = (blockedKinds[o.kind] ?? 0) + 1;
  const cutOff = regions.reduce((s, r) => s + (r.integrity?.geographicLengthM ?? 0), 0);
  const roads = regions.reduce((s, r) => s + r.counts.roadKm, 0);
  const card = $('card'); card.hidden = false; card.className = 'card';
  card.innerHTML = `<h2>What your choices produced</h2><p>${regions.length} new regions · ${roads.toFixed(0)} km of streets · ${regions.reduce((s, r) => s + r.counts.buildings, 0).toLocaleString()} buildings.</p>`
    + `<p>${bridges.length} bridge(s) built${bridges.length ? `, joining ${fmtKm(bridges.reduce((s, b) => s + b.bridge.joinedPieceM, 0))} of streets across water` : ''}.</p>`
    + `<p>Blocked attempts: ${Object.entries(blockedKinds).map(([k, v]) => `${v} × ${k}`).join(', ') || 'none'}.</p>`
    + `<p>${fmtKm(cutOff)} of streets in grown regions remain cut off by water.</p><p class="facts">Decisions: ${state.decisions.length} · seed 6202 · the same decisions rebuild the same world.</p>`;
  void grown;
}
function showError(message) { $('status').textContent = `Error: ${message}`; console.error(message); }

// ---------- camera ----------
let tween = null;
function focusRegion(gx, gy, zoom = 2.2) {
  const target = new THREE.Vector3(gx * SIZE, 60, gy * SIZE); const dist = SIZE * zoom;
  const from = { t: controls.target.clone(), p: camera.position.clone() };
  const to = { t: target, p: target.clone().add(new THREE.Vector3(-0.35 * dist, 0.85 * dist, 0.75 * dist)) };
  tween = { from, to, start: performance.now(), ms: 900 };
}

// ---------- picking ----------
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let down = null;
canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0) return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects([...state.tiles.values()].map(t => t.mesh), false);
  if (!hits.length) return;
  const k = hits[0].object.userData.tileKey;
  if (state.bridgeMode && k === state.selected) { placeAnchor(hits[0].point.x, hits[0].point.z, hits[0].point.y); return; }
  select(k);
});
function placeAnchor(x, z, y = null) {
  state.anchor = { x, z };
  state.anchorMesh?.removeFromParent();
  const t = state.tiles.get(state.selected); const yy = y ?? t.survey.elevation[0];
  state.anchorMesh = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 140, 10), new THREE.MeshBasicMaterial({ color: 0xff4f9a })); state.anchorMesh.position.set(x, yy + 70, z); scene.add(state.anchorMesh);
  render();
}
Object.assign(window.__explore, { select, grow: (k, bridge) => grow(option(k), bridge), placeAnchor, option });

// ---------- loop ----------
let lastFrame = performance.now();
function loop(now) {
  const gap = now - lastFrame; lastFrame = now;
  if (state.phase === 'growing') { state.metrics.frameGapsDuringGrow.push(Math.round(gap)); const el = $('timer'); if (el) el.textContent = `${((now - state.growStart) / 1000).toFixed(1)} s`; }
  if (state.phase === 'loading') { const el = $('timer'); if (el) el.textContent = `${((now - state.metrics.startedAt) / 1000).toFixed(1)} s`; }
  state.metrics.maxFrameGapMs = Math.max(state.metrics.maxFrameGapMs, gap);
  if (tween) { const f = Math.min(1, (now - tween.start) / tween.ms); const e = f * f * (3 - 2 * f); controls.target.lerpVectors(tween.from.t, tween.to.t, e); camera.position.lerpVectors(tween.from.p, tween.to.p, e); if (f >= 1) tween = null; }
  controls.update(); renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
camera.position.set(-4096 - 900, 2400, 2000); controls.target.set(-4096, 0, 0);
requestAnimationFrame(loop);

// ---------- start / resume / restart ----------
function clearWorld() {
  for (const r of state.regions.values()) { for (const v of Object.values(r.views)) { v.root.removeFromParent(); disposeTree(v.root); } r.marker?.removeFromParent(); }
  for (const k of [...state.tiles.keys()]) { const [gx, gy] = k.split(',').map(Number); removeTile(gx, gy); }
  state.regions.clear(); state.blocked.clear(); state.decisions = []; state.last = null; state.selected = null; $('journal').innerHTML = '';
}
function begin(decisions = []) {
  clearWorld(); state.phase = 'loading'; state.metrics.startedAt = performance.now(); render();
  startWorker(decisions.length ? { type: 'replay', decisions } : { type: 'init' });
}
$('restartBtn').addEventListener('click', () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } begin(); });
$('summaryBtn').addEventListener('click', showSummary);
let saved = []; try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '[]'); } catch { saved = []; }
const params = new URLSearchParams(location.search);
if (params.has('new')) saved = [];
if (saved.length && !params.has('resume')) {
  $('status').innerHTML = `A previous exploration (${saved.length} decisions) is saved.`;
  const card = $('card'); card.hidden = false; card.innerHTML = '<div class="actions"><button class="primary" id="resumeBtn">Resume it</button><button id="newBtn">Start a new one</button></div>';
  $('resumeBtn').addEventListener('click', () => begin(saved)); $('newBtn').addEventListener('click', () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } begin(); });
} else begin(params.has('resume') ? saved : []);
