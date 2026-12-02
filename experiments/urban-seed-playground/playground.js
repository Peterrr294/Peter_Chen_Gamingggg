// EXP-01 Urban Seed Playground: one draggable city origin on a fixed terrain; Apply regenerates the real city in a worker.
import { suitabilityAt } from './suitability.js';
import { translationMatch } from './compare.js';

const $ = id => document.getElementById(id);
const canvas = $('map'); const ctx = canvas.getContext('2d');
const SLOPE_LIMIT = { manhattanGrid: 10, fezOrganicCore: 20 };
const state = { terrain: null, win: null, dna: 'fezOrganicCore', origin: null, applied: null, A: null, B: null, view: 'current', reqId: 0, busy: false, pending: null, dragging: false, stale: 0, timing: { lastApplyMs: null, applies: [], dragFrames: [] } };
let terrainImage = null; let size = 600; let scale = 1; let x0 = 0; let z0 = 0;

// ---------- Worker ----------
const worker = new Worker(new URL('./studyWorker.js', import.meta.url), { type: 'module' });
worker.onmessage = ({ data }) => {
  if (data.type === 'terrain') { onTerrain(data); return; }
  if (data.type === 'error') { setStatus(`Error: ${data.message}`); state.busy = false; return; }
  if (data.type !== 'result') return;
  state.busy = false;
  const started = sent.get(data.id); sent.delete(data.id);
  if (data.id !== state.reqId) { state.stale += 1; } // a newer request exists: this result is discarded
  else {
    state.applied = { ...data.result, appliedAt: new Date().toISOString() }; state.timing.lastApplyMs = Math.round(performance.now() - started); state.timing.applies.push({ dna: data.result.input.dna, ms: state.timing.lastApplyMs, workerMs: data.result.ms.total });
    setStatus(`Generated in ${state.timing.lastApplyMs} ms (generators ${data.result.ms.total} ms) · ${data.result.input.dna}`);
    renderMetrics(); renderCompare(); draw();
  }
  if (state.pending) { const p = state.pending; state.pending = null; send(p); }
};
const sent = new Map();
function send(job) { state.busy = true; sent.set(job.id, performance.now()); setStatus(`Generating ${job.dna === 'manhattanGrid' ? 'Manhattan' : 'Fez'} at (${job.origin.x}, ${job.origin.z})…`); worker.postMessage({ type: 'generate', ...job }); }
function apply() {
  if (!state.terrain) return;
  const job = { id: ++state.reqId, dna: state.dna, origin: { ...state.origin } };
  if (state.busy) { state.pending = job; setStatus('Queued: the running generation finishes first; only the newest request is kept'); } else send(job);
}
worker.postMessage({ type: 'init' });

function onTerrain(t) {
  state.terrain = { grid: t.grid, height: t.height, waterMask: t.waterMask, slope: t.slope, buildableMask: t.buildableMask };
  state.win = t.window; state.study = t.study; state.origin = { x: Math.round(t.window.centre.x), z: Math.round(t.window.centre.z) };
  terrainImage = shade(state.terrain); resize(); renderSuit(); apply();
}

// ---------- Terrain shading (real fields: height, water, slope over the DNA limit) ----------
function shade(f) {
  const n = f.grid.columns; const img = new ImageData(n, n); let lo = Infinity; let hi = -Infinity;
  for (const h of f.height) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) {
    const i = r * n + c; const k = i * 4; const t = (f.height[i] - lo) / Math.max(1, hi - lo);
    const hl = f.height[r * n + Math.max(0, c - 1)]; const hu = f.height[Math.max(0, r - 1) * n + c]; const shadeV = Math.max(0.72, Math.min(1.12, 1 + ((hl - f.height[i]) + (hu - f.height[i])) * 0.06));
    let rgb = [226 - 40 * t, 222 - 34 * t, 205 - 46 * t];
    if (f.waterMask[i]) rgb = [143, 172, 186]; else if (!f.buildableMask[i]) rgb = [rgb[0] - 22, rgb[1] - 26, rgb[2] - 22];
    img.data[k] = rgb[0] * shadeV; img.data[k + 1] = rgb[1] * shadeV; img.data[k + 2] = rgb[2] * shadeV; img.data[k + 3] = 255;
  }
  const off = document.createElement('canvas'); off.width = n; off.height = n; off.getContext('2d').putImageData(img, 0, 0); return off;
}

// ---------- View ----------
function resize() {
  const box = canvas.parentElement.getBoundingClientRect(); size = Math.floor(Math.min(box.width, box.height)) - 24;
  const dpr = Math.min(2, devicePixelRatio || 1); canvas.width = size * dpr; canvas.height = size * dpr; canvas.style.width = `${size}px`; canvas.style.height = `${size}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (!state.terrain) return; const g = state.terrain.grid; scale = size / g.size; x0 = g.originX - g.size / 2; z0 = g.originZ - g.size / 2; draw();
}
addEventListener('resize', resize);
const px = p => ({ x: (p.x - x0) * scale, y: (p.z - z0) * scale });
const world = (sx, sy) => ({ x: sx / scale + x0, z: sy / scale + z0 });
const clamp = p => ({ x: Math.round(Math.min(state.win.maxX, Math.max(state.win.minX, p.x))), z: Math.round(Math.min(state.win.maxZ, Math.max(state.win.minZ, p.z))) });
const shown = () => (state.view === 'A' ? state.A : state.view === 'B' ? state.B : state.applied);

function drawCity(res, { roads = '#2b2c30', fill = true, outline = null, alpha = 1 } = {}) {
  if (!res) return; ctx.save(); ctx.globalAlpha = alpha;
  ctx.lineWidth = 0.6; ctx.strokeStyle = 'rgba(36,37,42,.18)';
  if (fill) for (const p of res.parcels) { ctx.beginPath(); p.polygon.forEach((q, i) => { const s = px(q); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.stroke(); }
  const hMax = Math.max(12, ...res.buildings.map(b => b.height));
  for (const b of res.buildings) { ctx.beginPath(); b.polygon.forEach((q, i) => { const s = px(q); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath();
    if (fill) { const t = Math.min(1, b.height / hMax); ctx.fillStyle = `rgb(${190 - 120 * t},${186 - 118 * t},${178 - 104 * t})`; ctx.fill(); } if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = 1; ctx.stroke(); } }
  ctx.lineCap = 'round'; ctx.strokeStyle = roads;
  for (const r of res.roads) { ctx.lineWidth = Math.max(1, r.width * scale * 0.9); ctx.beginPath(); r.points.forEach((q, i) => { const s = px(q); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.stroke(); }
  ctx.restore();
}
function marker(p, { solid = true, color = '#24252a', label = '' } = {}) {
  const s = px(p); ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.fillStyle = solid ? color : 'rgba(255,255,255,.7)';
  ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s.x - 15, s.y); ctx.lineTo(s.x + 15, s.y); ctx.moveTo(s.x, s.y - 15); ctx.lineTo(s.x, s.y + 15); ctx.stroke();
  if (label) { ctx.font = '12px Helvetica, Arial'; ctx.fillStyle = color; ctx.fillText(label, s.x + 14, s.y - 12); } ctx.restore();
}
function draw() {
  if (!state.terrain) return; const t0 = performance.now(); ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(terrainImage, 0, 0, size, size);
  if (state.view === 'AB') { drawCity(state.A, { roads: '#b5651d', fill: false, outline: 'rgba(181,101,29,.9)' }); drawCity(state.B, { roads: '#1f5d8c', fill: false, outline: 'rgba(31,93,140,.9)', alpha: 0.85 }); }
  else drawCity(shown());
  // study window (outside dimmed)
  const a = px({ x: state.win.minX, z: state.win.minZ }); const b = px({ x: state.win.maxX, z: state.win.maxZ });
  ctx.fillStyle = 'rgba(241,238,232,.62)'; ctx.fillRect(0, 0, size, a.y); ctx.fillRect(0, b.y, size, size - b.y); ctx.fillRect(0, a.y, a.x, b.y - a.y); ctx.fillRect(b.x, a.y, size - b.x, b.y - a.y);
  ctx.strokeStyle = '#24252a'; ctx.lineWidth = 1; ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  ctx.font = '11px Helvetica, Arial'; ctx.fillStyle = '#5e5e60'; ctx.fillText('512 m study area', a.x + 6, a.y - 6);
  if (state.view === 'AB') { if (state.A) marker(state.A.input.origin, { color: '#b5651d', label: 'A' }); if (state.B) marker(state.B.input.origin, { color: '#1f5d8c', label: 'B' }); }
  else if (state.view === 'current') {
    const ap = state.applied?.input.origin; const moved = ap && (ap.x !== state.origin.x || ap.z !== state.origin.z || state.applied.input.dna !== state.dna);
    // Lightweight preview while the origin is not applied: the suitability radius, and for a grid the lattice it would anchor.
    const suit = suitabilityAt(state.terrain, state.origin, SLOPE_LIMIT[state.dna]); const s = px(state.origin);
    ctx.save(); ctx.strokeStyle = `hsl(${Math.round(120 * suit.score)} 55% 40%)`; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(s.x, s.y, suit.radiusM * scale, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    if (moved && state.dna === 'manhattanGrid') previewGrid(state.origin, state.applied?.input.parameters.gridAnchor?.axisDeg ?? 0);
    if (moved) marker(ap, { solid: false, color: '#5e5e60', label: 'applied' });
    marker(state.origin, { label: moved ? 'preview · press Apply' : '' });
  } else if (shown()) marker(shown().input.origin, { label: state.view });
  state.timing.lastDrawMs = performance.now() - t0;
}
function previewGrid(o, axisDeg) {
  const th = (axisDeg * Math.PI) / 180; const u = { x: Math.cos(th), z: Math.sin(th) }; const v = { x: -Math.sin(th), z: Math.cos(th) }; const R = 400;
  ctx.save(); ctx.strokeStyle = 'rgba(36,37,42,.35)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath();
  for (let k = -2; k <= 2; k += 1) { const c = { x: o.x + v.x * k * 200, z: o.z + v.z * k * 200 }; const p = px({ x: c.x - u.x * R, z: c.z - u.z * R }); const q = px({ x: c.x + u.x * R, z: c.z + u.z * R }); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); }
  for (let k = -5; k <= 5; k += 1) { const c = { x: o.x + u.x * k * 80, z: o.z + u.z * k * 80 }; const p = px({ x: c.x - v.x * R, z: c.z - v.z * R }); const q = px({ x: c.x + v.x * R, z: c.z + v.z * R }); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); }
  ctx.stroke(); ctx.restore();
}

// ---------- Panels ----------
const rows = (el, list) => el.replaceChildren(...list.flatMap(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; return [dt, dd]; }));
function setStatus(text) { $('status').textContent = text; }
function renderSuit() {
  const t0 = performance.now(); const s = suitabilityAt(state.terrain, state.origin, SLOPE_LIMIT[state.dna]);
  $('suitScore').textContent = s.score.toFixed(2); $('suitScore').style.background = `hsl(${Math.round(120 * s.score)} 45% 42%)`;
  rows($('suit'), [['Buildable land', `${Math.round(s.buildableShare * 100)} %`], ['Mean land slope', `${s.meanSlopeDeg}° (limit ${s.slopeLimitDeg}°)`], ['Water', `${Math.round(s.waterShare * 100)} %`], ['Radius', `${s.radiusM} m`]]);
  rows($('origin'), [['Origin (world m)', `x ${state.origin.x}, z ${state.origin.z}`], ['World seed', String(state.study?.worldSeed ?? '')]]);
  state.suit = s; state.timing.lastSuitMs = performance.now() - t0;
}
function renderMetrics() {
  const m = state.applied?.metrics; if (!m) return;
  rows($('metrics'), [['Road length', `${m.roadKm} km (${m.roadDensityKmPerKm2} km/km²)`], ['Parcels', String(m.parcels)], ['Buildings', String(m.buildings)], ['Built footprint', `${Math.round(m.builtFootprintM2 / 100) / 10} k m²`], ['Mean building height', `${m.meanHeightM} m`], ['Buildable land', `${Math.round(m.buildableM2 / 1000)} k m² (${Math.round(m.buildableShare * 100)} %)`], ['Suitability (applied)', m.suitability.score.toFixed(2)], ['Network signature', state.applied.signatures.network], ['Generation', `${state.applied.ms.total} ms in the worker`]]);
}
function renderCompare() {
  const { A, B } = state; const cell = v => (v === undefined || v === null ? '—' : String(v));
  const line = (label, f) => `<tr><th>${label}</th><td>${cell(A && f(A))}</td><td>${cell(B && f(B))}</td></tr>`;
  const dna = r => (r.input.dna === 'manhattanGrid' ? 'Manhattan' : 'Fez');
  let html = `<tr><th></th><th>A</th><th>B</th></tr>${line('City DNA', dna)}${line('Origin', r => `${r.input.origin.x}, ${r.input.origin.z}`)}${line('Suitability', r => r.metrics.suitability.score.toFixed(2))}${line('Road length km', r => r.metrics.roadKm)}${line('Parcels', r => r.metrics.parcels)}${line('Buildings', r => r.metrics.buildings)}${line('Built footprint m²', r => r.metrics.builtFootprintM2)}${line('Mean height m', r => r.metrics.meanHeightM)}${line('Buildable land m²', r => r.metrics.buildableM2)}${line('Network signature', r => r.signatures.network)}`;
  if (A && B) { const d = { x: B.input.origin.x - A.input.origin.x, z: B.input.origin.z - A.input.origin.z }; state.match = { shifted: translationMatch(A, B, d, state.win), unshifted: translationMatch(A, B, { x: 0, z: 0 }, state.win) }; html += `<tr class="note"><th>B roads on A moved by B − A</th><td colspan="2">${Math.round(state.match.shifted * 100)} % (100 % would be a rigid move)</td></tr>`; }
  $('compare').innerHTML = html;
}

// ---------- Interaction ----------
let frame = 0;
canvas.addEventListener('pointerdown', e => {
  if (!state.terrain || state.view !== 'current') return; const r = canvas.getBoundingClientRect(); const p = clamp(world(e.clientX - r.left, e.clientY - r.top));
  state.dragging = true; canvas.setPointerCapture(e.pointerId); state.origin = p; renderSuit(); draw();
});
canvas.addEventListener('pointermove', e => {
  if (!state.dragging) return; const r = canvas.getBoundingClientRect(); const p = clamp(world(e.clientX - r.left, e.clientY - r.top));
  state.origin = p; if (frame) return; frame = requestAnimationFrame(() => { frame = 0; const t0 = performance.now(); renderSuit(); draw(); state.timing.dragFrames.push(performance.now() - t0); });
});
canvas.addEventListener('pointerup', () => { state.dragging = false; });
$('apply').addEventListener('click', apply);
$('reset').addEventListener('click', () => { state.origin = { x: Math.round(state.win.centre.x), z: Math.round(state.win.centre.z) }; renderSuit(); draw(); apply(); });
$('dna').addEventListener('change', e => { state.dna = e.target.value; renderSuit(); draw(); });
$('saveA').addEventListener('click', () => { if (state.applied) { state.A = state.applied; renderCompare(); } });
$('saveB').addEventListener('click', () => { if (state.applied) { state.B = state.applied; renderCompare(); } });
document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; document.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); }));

// Lab hooks for the verifier (read only, plus the same actions a person takes).
window.__playground = {
  get ready() { return Boolean(state.applied) && !state.busy && !state.pending; }, get busy() { return state.busy; }, get origin() { return { ...state.origin }; }, get window() { return state.win; },
  get applied() { return state.applied ? { input: state.applied.input, metrics: state.applied.metrics, signatures: state.applied.signatures, ms: state.applied.ms } : null; },
  get suitability() { return state.suit; }, get match() { return state.match ?? null; }, get stale() { return state.stale; }, get reqId() { return state.reqId; },
  get timing() { const f = state.timing.dragFrames; return { lastApplyMs: state.timing.lastApplyMs, applies: state.timing.applies, dragFrames: f.length, maxDragFrameMs: f.length ? +Math.max(...f).toFixed(1) : null, meanDragFrameMs: f.length ? +(f.reduce((s, x) => s + x, 0) / f.length).toFixed(1) : null }; },
  screen: p => { const s = px(p); const r = canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; },
  compare: () => ({ A: state.A && { input: state.A.input, metrics: state.A.metrics, signatures: state.A.signatures }, B: state.B && { input: state.B.input, metrics: state.B.metrics, signatures: state.B.signatures } }),
};
