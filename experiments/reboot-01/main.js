// REBOOT-01 page: drag a DNA card -> translucent preview -> double-click to found -> click / hold-and-move on the frontier
// to grow -> explore in World, City and Explore views. All geometry comes from the worker; this file only draws, routes
// input and measures. One outstanding world request at most; pointer moves during a request are coalesced, never queued.
import { Scene3D, DEG, VIZ_MODES, VISION_HEX } from './render.js';
const WORLD_PITCH = -89.5 * DEG; // World View: straight top-down so the island plateau and coastline read as a clean map
import { Minimap } from './minimap.js';
import { placementCheck, label, DEVELOP, insideIsland, LEGACY_WORLD_VERSION } from './core/world.js';
import { influenceAt, widthOf, C, L } from './core/plan.js';
import { PLANTING, AVENUE_TREES, STREET_TREES } from './core/blockGeometry.js';
import { ZONES, ZONE_LABEL, ZONE_COLOR, zoneProportions } from './core/zoning.js';
import { listCities, getCityDNA, customCities, onCityRegistered, templateOf } from './core/cityRegistry.js';
import { registerCityDNA, normalizeCitySpec, CITY_DNA_SCHEMA, citySummaries } from './core/citySchema.js';
import { AI_PROVIDERS, AI_PIPELINE_STEPS, runCityAiPipeline } from './core/cityAiSearch.js';
import { generateCityCover, COVER_W, COVER_H } from './cardArt.js';
import { drawCityPlan } from './planCartography.js';
import { WORLD, GRID, GRID_N, islandSignedDist, islandHarbors } from './core/terrain.js';
import { valueNoise } from './core/rng.js';
import { AgentSystem, AGENTS } from './agents.js';
import { ChunkPreview, dnaTag } from './chunkPreview.js';
import { scatterSites, surfaceSlope, SCATTER, SCATTER_STRIDE, UrbanMask, scatterVisible, SPECIES_OF_STYLE, treeSpecies, treeVertexCount, SCATTER_CLEAR_M, SCATTER_FOOT_M, scatterClearM, BRIDGE_APRON_M, roadSurfaceY } from './core/mesh.js';
import { createDebugOverlay } from './debugOverlay.js';
import { computeWorldScore, saveWorldState, loadSavedWorld, createSoundEngine } from './gameLoop.js';
import { NETWORK_INTRO } from './cityStories.js';
import { loadArchive, archiveCurrentIsland, renderAtlasGrid, archipelagoSummary } from './islandArchive.js';

const $ = id => document.getElementById(id); const q = new URLSearchParams(location.search);
const stage = $('stage'); const view = new Scene3D(stage); const mini = new Minimap($('minimap'), WORLD);
const debugLayer = createDebugOverlay({ root: $('debugLayer'), toggleBtn: $('traceBtn'), closeBtn: $('debugClose') });
const sound = createSoundEngine(q.get('sound') !== '0');
$('soundBtn')?.addEventListener('click', () => {
  const next = !sound.isOn(); sound.setOn(next);
  $('soundBtn').setAttribute('aria-pressed', String(next));
  $('soundBtn').querySelector('.tool-label').textContent = next ? 'Sound' : 'Muted';
});
$('resumeBtn')?.addEventListener('click', () => {
  const saved = loadSavedWorld(); if (saved) newWorld(saved.seed, saved.events, saved.version);
});
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const DISC_N = 144; const DISC_M = WORLD / DISC_N;
const S = {
  seed: Number(q.get('seed')) || 6202, T: null, ready: false, ghosts: new Map(), origins: [], blocks: [], frontier: [], planned: new Float32Array(0), roadLines: [], bridges: [], bridgeHash: new Map(),
  disc: { n: DISC_N, a: new Uint8Array(DISC_N * DISC_N) }, foot: new Map(), busy: false, pendingPoint: null, req: 0, waits: new Map(), hash: null, counts: null, log: [],
  growth: null, drag: null, hover: null, urbanTrees: [], visible: 0, visibleTimers: [], macro: { directive: 'balanced', density: 1, anchor: null, auto: null },
  perf: { feedback: [], actions: [], idle: null, seedSwitch: [] },
};
window.__reboot = { harbors: () => islandHarbors(S.seed), focusHarbor, setZones, setAgentsOn, setDebugFlow, agents: () => G2.agents?.stats() ?? null, agentSystem: () => G2.agents, flow: () => G2.flowStats, scatter: () => G2.scatterStats, scatterVisible: () => ({ sites: G2.scatter?.sites ?? null, idx: G2.scatterIdx ?? [] }), S, view, worldToScreen, groundAt: (x, z) => view.groundAt(x, z), walkSurfaceAt: (x, z) => walkSurfaceAt(x, z), onBridge: (x, z) => onBridge(x, z), bridgeSurfaceAt: (x, z) => bridgeSurfaceAt(x, z), exportWorld, setView, drawValidZone, frontierNear, newWorld, wave, setAuto, idle: () => !S.busy && view.tween == null, validCells };
// verification helper: the cells where a DNA could be founded now (same rule the worker applies)
function validCells(dna) { const out = []; if (!S.T) return out; for (let gy = 0; gy < GRID_N; gy++) for (let gx = 0; gx < GRID_N; gx++) { const r = placementCheck(S.T, S.origins, dna, gx, gy); if (r.ok) out.push({ gx, gy, x: r.x, z: r.z, land: r.land }); } return out; }

// ---------- worker plumbing ----------
function send(msg) { const req = ++S.req; msg.req = req; return new Promise(res => { S.waits.set(req, res); worker.postMessage(msg); }); }
worker.onmessage = ({ data: m }) => {
  if (m.type === 'idle') { S.counts = m.counts; S.perf.idle = m.look; hud(); return; }
  if (m.type === 'error') { status(`Worker error: ${m.message.split('\n')[0]}`, true); console.error(m.message); }
  if (m.type === 'result' && m.replayed) { applyResult(m, false); return; }
  const w = S.waits.get(m.req); if (w) { S.waits.delete(m.req); w(m); }
};
async function newWorld(seed, events = null, version = events?.length ? LEGACY_WORLD_VERSION : undefined) {
  const t = performance.now(); S.ready = false; S.seed = seed; S.ghosts.clear(); S.origins = []; S.blocks = []; S.frontier = []; S.planned = new Float32Array(0); S.roadLines = []; S.bridges = []; S.bridgeHash = new Map(); S.disc.a.fill(0); S.foot.clear(); S.urbanTrees = []; S.log = []; S.visible = 0; S.visibleTimers.forEach(clearTimeout); S.visibleTimers = [];
  setAuto(false); S.macro.anchor = null; view.clearWorld(); view.clearAgentLayers(); G2.gen++; G2.agents = null; G2.flowStats = null; G2.urban.a.fill(0); status(events ? 'Resuming saved world…' : 'Preparing an unknown world…');
  const m = await send({ type: 'init', seed, events, version, cities: customCities(), lookahead: q.get('lookahead') !== '0' }); S.T = { seed, n: m.n, step: m.step, height: m.height, wet: m.wet, mountain: m.mountain }; view.setTerrain(S.T, seed); mini.setTerrain(S.T, S.disc); G2.agents = new AgentSystem(S.T, seed); G2.scatter = scatterSites(S.T, seed); G2.scatterStats = { ...G2.scatter.stats, visible: 0 };
  if (G2.flowOn) G2.flowT = 0;
  S.ready = true; closeInspector(); if (!events) { S.hash = null; S.counts = null; } clearProbe(); view.setOrbit({ target: { x: WORLD / 2, z: WORLD / 2 }, yaw: 0, pitch: WORLD_PITCH, dist: 7000 }, 0); setView('world', true);
  $('seed').value = seed; $('resumeBtn').hidden = !loadSavedWorld(); updateAtlasBtn();
  renderFilters(); renderCards(); renderLog(); hud(); updateAtlasBtn(); status(events ? `Resumed island (seed ${seed}).` : `Island charted (seed ${seed}). Drag a city card onto the map.`);
  S.perf.seedSwitch.push({ seed, ms: Math.round(performance.now() - t), workerMs: m.ms }); return m;
}
async function exportWorld() { const m = await send({ type: 'export' }); return m; }

// ---------- cards ----------
const CARDS = listCities();
// shelf filters: registry categories grouped into five spatial families (radial Paris sits with organic Fez)
const FILTERS = [['all', 'All', () => true], ['grid', 'Grid', c => c.category === 'grid'], ['canal', 'Canal', c => c.category === 'canal'],
  ['hillside', 'Hillside', c => c.category === 'hillside'], ['organic', 'Organic / Poly', c => ['organic', 'radial', 'polycentric'].includes(c.category)]];
let cardFilter = 'all';
function renderFilters() {
  const host = $('cardFilters'); host.innerHTML = '';
  for (const [id, name, test] of FILTERS) {
    const n = CARDS.filter(test).length; const b = document.createElement('button'); b.type = 'button'; b.className = 'pill'; b.dataset.filter = id;
    b.setAttribute('aria-pressed', String(id === cardFilter)); b.textContent = `${name} (${n})`;
    b.addEventListener('click', () => { cardFilter = id; $('cards').scrollTop = 0; renderFilters(); renderCards(); }); host.append(b);
  }
}
// Card art: one deterministic cartographic mini-diagram per city on a 128-unit board, inked in the city's cardColor
// (B = block tint, INK = landmark / dense core, W = water, G = green, P = paper / street).
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const tint = (h, t, to = '#ece7dc') => { const a = hexRgb(h), b = hexRgb(to); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; };
const artRng = id => { let s = [...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ART = {
  manhattan(k) { // long avenue blocks between two rivers, Central Park, the Broadway diagonal, dense downtown
    const { g, rect, poly, line, B, INK, W, P } = k;
    poly([[0, 0], [14, 0], [12, 42], [11, 88], [14, 128], [0, 128]], W);
    poly([[114, 0], [128, 0], [128, 128], [113, 128], [116, 86], [115, 40]], W);
    for (let y = 12; y < 120; y += 11) { line([[11, y], [15, y]], INK, 0.25); line([[112, y], [116, y]], INK, 0.25); }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 14; j++) k.row(17 + i * 19.5, 3 + j * 9, 16, 6.4, 5, j > 10 ? INK : B);
    k.garden(36.5, 21, 36, 42);
    line([[25, 128], [103, 0]], P, 2.2);
    line([[25, 128], [103, 0]], '#9e9788', 0.25);
    for (const [px, py] of [[56, 77], [70, 54], [43, 98]]) { g.fillStyle = P; g.beginPath(); g.arc(px, py, 1.5, 0, Math.PI * 2); g.fill(); }
  },
  chicago(k) { // square blocks with mid-block alleys, the Loop by the connected river fork, Lake Michigan
    const { g, rect, B, INK, W, P } = k;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 8; j++) {
      const x = 3 + i * 15, y = 3 + j * 16, ink = i >= 4 && j >= 2 && j <= 4 ? INK : B;
      k.row(x, y, 12, 5.5, 3, ink); k.row(x, y + 7.5, 12, 5.5, 4, ink);
    }
    k.garden(104, 58, 7, 46);
    rect(112, 0, 16, 128, W);
    g.beginPath(); g.moveTo(114, 44); g.bezierCurveTo(84, 42, 62, 42, 46, 50); g.bezierCurveTo(42, 58, 44, 92, 44, 128); k.waterStroke(5.5);
    g.beginPath(); g.moveTo(50, 46); g.bezierCurveTo(44, 34, 44, 18, 44, 0); k.waterStroke(4.2);
    for (const [bx, by, w, h] of [[86, 41, 2.2, 6.5], [64, 41, 2.2, 6.5], [41, 78, 6.5, 2.2], [41, 20, 5.5, 2.2]]) k.rect(bx, by, w, h, P);
  },
  venice(k) { // lagoon island with Grand Canal connected end-to-end, branching rii canals, bridges & campi
    const { g, R, B, INK, W, P } = k; k.rect(0, 0, 128, 128, W);
    const isle = [[10, 52], [30, 26], [64, 18], [98, 24], [120, 46], [116, 82], [92, 104], [56, 110], [24, 98], [6, 74]];
    k.path(isle); k.waterStroke(0); k.poly(isle, P); g.save(); k.path(isle); g.clip();
    for (let x = 0; x < 128; x += 6.5) for (let y = 0; y < 128; y += 5.5) {
      if (R() > 0.14) k.row(x + R() * 0.8, y + R() * 0.8, 5.0, 2.8 + R() * 1.8, 2, B);
      else k.tree(x + 2, y + 2, 0.75);
    }
    // Connected rii side canals branching from Grand Canal out to the lagoon perimeter
    for (const pts of [
      [[34, 40], [28, 24]], [[58, 36], [64, 16]], [[82, 54], [102, 22]],
      [[32, 66], [10, 74]], [[52, 76], [42, 108]], [[86, 82], [96, 106]]
    ]) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); k.waterStroke(2.2); }
    g.restore();
    // Grand Canal connected cleanly to lagoon on both west (x=0) and east (x=128)
    g.beginPath(); g.moveTo(0, 48); g.bezierCurveTo(42, 18, 52, 102, 128, 72); k.waterStroke(6.5);
    for (const [ax, ay, bx, by] of [[24, 34, 27, 42], [58, 57, 65, 51], [102, 76, 105, 84]]) k.line([[ax, ay], [bx, by]], P, 2.2);
    k.garden(69, 57, 8, 6); k.foot(74, 59, 2.6, 2.6, INK);
    for (const [x, y] of [[19, 70], [22, 73], [18, 77], [89, 92], [92, 90], [95, 92]]) k.tree(x, y, 1.25);
  },
  amsterdam(k) { // concentric canal rings connected into the IJ harbor + radial connecting canals & bridges
    const { g, R, B, INK, W, P } = k; const cx = 64, cy = 6;
    for (const r of [17, 29, 35, 45, 51, 61, 67, 77, 84, 95, 101]) {
      for (let a = 0; a < Math.PI; a += 3.3 / r) {
        g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a + Math.PI / 2);
        k.foot(-1.3, -1.6, 2.55, 3 + R() * 1.6, R() < 0.2 ? INK : B); g.restore();
      }
      for (let a = 0.16; a < Math.PI; a += 6 / r) k.tree(cx + (r + 2.8) * Math.cos(a), cy + (r + 2.8) * Math.sin(a), 0.55);
    }
    for (let a = 0.12; a < Math.PI; a += 0.21) k.line([[cx + 14 * Math.cos(a), cy + 14 * Math.sin(a)], [cx + 106 * Math.cos(a), cy + 106 * Math.sin(a)]], P, 1.4);
    for (const [r, w] of [[24, 3.2], [40, 4], [56, 4], [72, 4], [90, 3.6], [106, 5]]) { g.beginPath(); g.arc(cx, cy, r, -0.05, Math.PI + 0.05); k.waterStroke(w); }
    for (const a of [0.42, 1.15, 1.98, 2.72]) { g.beginPath(); g.moveTo(cx + 22 * Math.cos(a), cy + 22 * Math.sin(a)); g.lineTo(cx + 107 * Math.cos(a), cy + 107 * Math.sin(a)); k.waterStroke(2.0); }
    k.rect(0, 0, 128, 10, W); g.fillStyle = INK; g.beginPath(); g.arc(cx, cy + 10, 6, 0, Math.PI); g.fill();
  },
  paris(k) { // star boulevards from two etoiles slicing a continuous fabric, the Seine + Ile de la Cite
    const { g, R, B, INK, W, P } = k;
    for (let y = 0; y < 128; y += 9) for (let x = -2; x < 128; x += 12) {
      k.row(x + R() * 2, y + R(), 11, 3.3, 3, B); k.row(x, y + 4.5, 10.4, 3.2, 3, B);
      if (R() < 0.2) k.garden(x + 2, y + 2.6, 5, 3.7);
    }
    for (let i = 0; i < 26; i++) { const x = R() * 128, y = R() * 128, a = R() * Math.PI; k.line([[x - 30 * Math.cos(a), y - 30 * Math.sin(a)], [x + 30 * Math.cos(a), y + 30 * Math.sin(a)]], P, 1); }
    for (const [x, y, m] of [[42, 40, 12], [94, 94, 8]]) for (let i = 0; i < m; i++) {
      const a = (i / m) * 2 * Math.PI + 0.2, dx = Math.cos(a), dy = Math.sin(a);
      k.line([[x, y], [x + 140 * dx, y + 140 * dy]], P, 3);
      if (i % 3 === 0) for (let t = 11; t < 100; t += 4) k.tree(x + t * dx - 1.2 * dy, y + t * dy + 1.2 * dx, 0.6);
    }
    g.beginPath(); g.moveTo(0, 76); g.bezierCurveTo(40, 60, 70, 104, 128, 66); k.waterStroke(7.5);
    k.poly([[54, 79], [66, 75], [76, 80], [65, 84]], P); k.foot(63, 78, 4, 2.5, INK);
    for (const [bx, by] of [[32, 71], [62, 76], [96, 82]]) k.line([[bx, by - 5], [bx, by + 5]], P, 1.8);
    for (const [x, y, r] of [[42, 40, 7], [94, 94, 5]]) { g.fillStyle = P; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke(); }
  },
  barcelona(k) { // chamfered Eixample octagons with open courtyards, the Diagonal, the sea
    const { B, INK, W, P } = k; const c = 3.6, s = 13;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = 2 + i * 16.5, y = 2 + j * 16.5;
      k.court([[x + c, y], [x + s - c, y], [x + s, y + c], [x + s, y + s - c], [x + s - c, y + s], [x + c, y + s], [x, y + s - c], [x, y + c]], i === 5 && j === 2 ? INK : B, 0.4);
    }
    k.line([[0, 26], [128, 104]], P, 5); k.poly([[128, 92], [128, 128], [64, 128]], W);
  },
  lisbon(k) { // terraced rows that follow the contours, stair / funicular lines, the Baixa grid on the Tagus
    const { g, B, INK, W } = k;
    for (let r = 0; r < 9; r++) { const y0 = 6 + r * 10.5, f = r * 0.7;
      g.globalAlpha = 0.35; g.strokeStyle = INK; g.lineWidth = 0.8; g.beginPath(); for (let x = 0; x <= 128; x += 4) g.lineTo(x, y0 - 3 + 5 * Math.sin(x / 18 + f)); g.stroke(); g.globalAlpha = 1;
      for (let x = 1; x < 128; x += 6.5) {
        const y = y0 + 5 * Math.sin(x / 18 + f);
        k.row(x, y, 5.7, 4.5, 2, B); if (k.R() < 0.24) k.tree(x + 3, y + 6, 0.8);
      }
    }
    k.poly([[0, 104], [40, 100], [80, 106], [128, 98], [128, 128], [0, 128]], W);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.rect(46 + i * 8, 86 + j * 6, 6, 4.5, INK);
    for (const x of [24, 90]) k.line([[x, 20], [x + 4, 96]], INK, 1.2);
  },
  santorini(k) { // caldera cliff crescent, white cubic houses strung along the rim, a few domes, the volcanic islet
    const { g, R, INK, W, P } = k; k.rect(0, 0, 128, 128, W); g.beginPath(); g.arc(118, 64, 76, 0, 2 * Math.PI); k.waterStroke(0); g.fillStyle = P; g.fill();
    g.beginPath(); g.arc(14, 64, 56, 0, 2 * Math.PI); g.fillStyle = W; g.fill(); k.waterStroke(0);
    k.poly([[18, 56], [30, 52], [34, 64], [24, 72], [14, 66]], P);
    for (let i = 0; i < 96; i++) { const a = -0.98 + R() * 1.96, r = 60 + R() * 21, x = 14 + r * Math.cos(a), y = 64 + r * Math.sin(a); k.foot(x, y, 3.5, 2.8, i % 7 ? k.B : INK);
      if (i % 13 === 0) k.tree(x + 3.9, y + 3.3, 0.85);
      if (R() > 0.85) { g.fillStyle = INK; g.beginPath(); g.arc(x + 1.7, y, 1.4, Math.PI, 0); g.fill(); } }
  },
  tokyo(k) { // dense micro-lots, a few through roads, the rail loop with station sub-centres, the bay
    const { g, R, B, INK, W, P } = k;
    for (let y = 1; y < 128; y += 4.6) for (let x = 1; x < 128;) { const w = 1.8 + R() * 3.4; k.foot(x, y, w, 3.4, R() > 0.85 ? INK : B); x += w + 0.9; }
    k.garden(51, 60, 13, 9); k.garden(96, 48, 10, 12);
    k.poly([[86, 128], [128, 84], [128, 128]], W);
    k.line([[0, 40], [40, 52], [70, 30], [128, 44]], P, 2.6); k.line([[30, 0], [44, 60], [36, 128]], P, 2.6); k.line([[90, 0], [80, 64], [100, 100]], P, 2.6);
    g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.ellipse(62, 58, 38, 44, 0.3, 0, 2 * Math.PI); g.stroke();
    for (const [x, y] of [[44, 26], [30, 70], [86, 42], [72, 96]]) { g.fillStyle = INK; g.beginPath(); g.arc(x, y, 3.4, 0, 2 * Math.PI); g.fill(); }
  },
  kyoto(k) { // strict grid, each block lined with narrow deep machiya strips facing both streets, palace grounds, Kamo river
    const { B, INK, W, G } = k;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const x = 3 + i * 26, y = 3 + j * 25; if (i === 1 && j === 0) { k.garden(x, y, 48, 21); k.foot(x + 16, y + 7, 11, 6, INK); continue; } if (i === 2 && j === 0) continue;
      k.row(x, y, 23, 8.5, 9, B); k.row(x, y + 12.5, 23, 8.5, 9, B);
      for (let s = 0; s < 23; s += 3.3) k.tree(x + s, y + 10.3, 0.7, s % 2 < 0.5 ? '#b07078' : undefined);
    }
    k.rect(104, 0, 3, 128, G); k.rect(108, 0, 8, 128, W); k.rect(117, 0, 3, 128, G);
  },
  fez(k) { // walled medina of irregular cells, courtyards, dead-end alleys, gates, gardens outside the wall
    const { g, R, B, INK, G, P } = k; k.rect(0, 0, 128, 128, G); const wall = [[8, 20], [40, 6], [86, 10], [120, 28], [122, 76], [104, 118], [52, 122], [12, 100], [4, 60]];
    k.poly(wall, P); g.save(); k.path(wall); g.clip(); const N = 11, s = 128 / N, jx = [];
    for (let i = 0; i <= N; i++) { jx[i] = []; for (let j = 0; j <= N; j++) jx[i][j] = [i * s + (R() - 0.5) * s * 0.7, j * s + (R() - 0.5) * s * 0.7]; }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = [jx[i][j], jx[i + 1][j], jx[i + 1][j + 1], jx[i][j + 1]]; const m = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
      k.court(q.map(p => [m[0] + (p[0] - m[0]) * 0.84, m[1] + (p[1] - m[1]) * 0.84]), B, 0.28);
      if (R() > 0.72) k.rect(m[0] - 0.6, m[1] - 0.6, 1.2, 1.2, k.W);
    }
    g.restore(); k.path(wall); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); for (const [x, y] of [[40, 6], [122, 76], [12, 100]]) k.rect(x - 3, y - 3, 6, 6, INK);
  },
  singapore(k) { // polycentric tower clusters set in green, an expressway ring between centres, reservoir, the strait
    const { g, R, B, INK, W, G, P } = k; k.rect(0, 0, 128, 128, G); k.poly([[0, 108], [48, 100], [84, 112], [128, 96], [128, 128], [0, 128]], W);
    g.beginPath(); g.ellipse(58, 26, 16, 9, 0.2, 0, 2 * Math.PI); g.fillStyle = W; g.fill(); k.waterStroke(0);
    const nodes = [[28, 60], [70, 64], [100, 36], [96, 88]]; k.line([...nodes, nodes[0]], P, 3.2);
    for (const [cx, cy] of nodes) {
      for (let i = 0; i < 16; i++) { const a = R() * 2 * Math.PI, r = 5 + R() * 17; k.tree(cx + r * Math.cos(a), cy + r * Math.sin(a), 0.9 + R()); }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const x = cx + i * 7 - 2.5, y = cy + j * 7 - 1.7, tower = R() > 0.4;
        k.foot(x, y, 5.3, 4.4, tower ? INK : B);
        if (tower) k.rect(x + 0.7, y + 0.6, 3.8, 1.2, G);
      }
    }
  },
};
const CARD_ROOFS = {
  manhattan: '#8e9ba8', chicago: '#8194a8', venice: '#ce8d6f', amsterdam: '#a66b56',
  paris: '#9da5ae', barcelona: '#ca9472', lisbon: '#d39a72', santorini: '#f6f3e8',
  tokyo: '#9c9fab', kyoto: '#788691', fez: '#cfab79', singapore: '#8da8a4',
};
function drawCardArt(cv, city) {
  const g = cv.getContext('2d'); const n = cv.width; const INK = city.cardColor;
  const roofInk = '#3a3d42', water = '#9dbec9', green = '#c5cfa8';
  const path = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const stroke = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const waterStroke = w => {
    stroke('#ddebe5', w + 3.6);
    stroke('#688b96', w + 0.9);
    stroke('#bed7da', w + 0.3);
    if (w > 0.8) stroke(water, Math.max(0.4, w - 0.7));
  };
  const hatch = (x, y, w, h) => {
    g.save(); g.clip(); g.beginPath();
    for (let dx = -h; dx < w; dx += 3.2) {
      g.moveTo(x + dx, y + h);
      g.lineTo(x + dx + h * 0.65, y);
    }
    stroke('#6c805b38', 0.28); g.restore();
  };
  const k = { g, R: artRng(city.id), INK, B: CARD_ROOFS[city.id] ?? INK, W: water, G: green, P: '#f3eee2', path, waterStroke,
    rect: (x, y, w, h, c) => {
      g.fillStyle = c; g.fillRect(x, y, w, h);
      if (c === water && (w < 128 || h < 128)) { g.beginPath(); g.rect(x, y, w, h); waterStroke(0); }
      if (c === green) { g.beginPath(); g.rect(x, y, w, h); hatch(x, y, w, h); }
    },
    poly: (pts, c) => { path(pts); g.fillStyle = c; g.fill(); if (c === water) waterStroke(0); },
    line: (pts, c, w) => {
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (c === water) waterStroke(w); else stroke(c, w);
    } };
  const roof = (corners, ink) => {
    const [a, b, c, d] = corners;
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const longSide = Math.hypot(a[0] - b[0], a[1] - b[1]) > Math.hypot(a[0] - d[0], a[1] - d[1]);
    const [r, s] = longSide ? [mid(a, d), mid(b, c)] : [mid(a, b), mid(d, c)];
    k.poly(corners.map(([x, y]) => [x + 0.85, y + 0.95]), '#2b323d28');
    k.poly(corners, ink);
    k.poly(longSide ? [a, b, s, r] : [a, r, s, d], tint(ink, 0.24, '#fff7e6'));
    k.line([r, s], tint(ink, 0.45, roofInk), 0.2);
    path(corners); stroke(roofInk, 0.22);
  };
  k.foot = (x, y, w, h, ink) => {
    roof([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], ink);
  };
  k.row = (x, y, w, h, lots, ink) => {
    k.rect(x - 0.18, y - 0.2, w + 0.36, h + 0.48, '#b1a18636');
    const pitch = w / lots;
    for (let i = 0; i < lots; i++) {
      const inset = k.R() * 0.75;
      k.foot(x + i * pitch, y + inset, pitch - 0.34, h - inset - k.R() * 0.55, ink);
    }
  };
  k.tree = (x, y, r, ink = '#607f57') => {
    const lobes = [[0.45, 0.14, 0.72], [-0.44, 0.04, 0.75], [0, -0.44, 0.68]];
    const dot = (dx, dy, radius, c) => { g.fillStyle = c; g.beginPath(); g.arc(x + dx, y + dy, radius, 0, Math.PI * 2); g.fill(); };
    for (const [dx, dy, radius] of lobes) dot(dx * r + 0.55, dy * r + 0.65, radius * r, '#37463130');
    lobes.forEach(([dx, dy, radius], i) => {
      dot(dx * r, dy * r, radius * r, i === 2 ? (ink === '#607f57' ? '#79996b' : tint(ink, 0.26)) : ink);
      stroke('#2c322c80', 0.18);
    });
  };
  k.garden = (x, y, w, h) => {
    k.rect(x, y, w, h, k.G);
    // Fine landscaped paths & serene pond instead of uniform dot grid
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.strokeStyle = '#ece6d8'; g.lineWidth = Math.max(0.7, Math.min(w, h) * 0.045);
    g.beginPath(); g.ellipse(x + w * 0.5, y + h * 0.52, w * 0.34, h * 0.34, 0.15, 0, Math.PI * 2); g.stroke();
    k.line([[x, y + h * 0.5], [x + w, y + h * 0.5]], '#ece6d8', 0.75);
    if (w > 18 && h > 18) {
      g.fillStyle = '#8eb3bf'; g.beginPath(); g.ellipse(x + w * 0.62, y + h * 0.34, w * 0.14, h * 0.09, -0.2, 0, Math.PI * 2); g.fill();
      stroke('#5f838e', 0.22);
    }
    const clusters = Math.max(3, Math.round((w + h) / 14));
    for (let i = 0; i < clusters; i++) {
      const cx = x + (0.14 + 0.72 * k.R()) * w, cy = y + (0.14 + 0.72 * k.R()) * h;
      if (Math.hypot((cx - x) / w - 0.5, (cy - y) / h - 0.5) < 0.22) continue; // keep central lawn open
      k.tree(cx, cy, 0.85 + k.R() * 0.65);
    }
    g.restore();
    g.strokeStyle = '#6c7a5f70'; g.lineWidth = 0.25; g.strokeRect(x, y, w, h);
  };
  k.court = (pts, ink, ratio) => {
    const center = pts.reduce(([x, y], [a, b]) => [x + a / pts.length, y + b / pts.length], [0, 0]);
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const inner = pts.map(p => mix(center, p, ratio));
    k.poly(pts, '#caad9350'); k.poly(inner, k.G);
    hatch(center[0] - 8, center[1] - 8, 16, 16);
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      const edge = [pts[i], pts[j], inner[j], inner[i]];
      for (const [a, b] of [[0.06, 0.46], [0.52, 0.94]]) {
        const lot = [mix(edge[0], edge[1], a), mix(edge[0], edge[1], b), mix(edge[3], edge[2], b), mix(edge[3], edge[2], a)];
        roof(lot, ink);
      }
    }
    k.tree(...center, 0.6);
  };
  g.save(); g.setTransform(n / 128, 0, 0, n / 128, 0, 0); g.lineJoin = 'round'; k.rect(0, 0, 128, 128, k.P);
  const drawFn = ART[city.id] ?? ART[templateOf(city.id)] ?? ART.manhattan;
  drawFn(k);
  // Subtle paper vignette + archival double-hairline cartographic neatline + mini scale bar
  const vig = g.createRadialGradient(64, 64, 34, 64, 64, 92);
  vig.addColorStop(0, 'rgba(243,238,226,0)'); vig.addColorStop(1, 'rgba(130,118,96,0.10)');
  g.fillStyle = vig; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#3a3d42'; g.lineWidth = 0.45; g.strokeRect(1.2, 1.2, 125.6, 125.6);
  g.strokeStyle = '#3a3d4260'; g.lineWidth = 0.22; g.strokeRect(2.4, 2.4, 123.2, 123.2);
  g.fillStyle = '#f3eee2d8'; g.fillRect(94, 118.5, 28, 5.5);
  g.fillStyle = '#3a3d42'; g.fillRect(96, 120.5, 10, 1.4); g.strokeStyle = '#3a3d42'; g.lineWidth = 0.25; g.strokeRect(96, 120.5, 20, 1.4);
  g.restore();
}
// The front remains the drag / fly control. The back shares one WebGL canvas across all cities.
// FLIP.mode: 'plan' (single click: 2D plan + City DNA specs) or 'chunk' (double click: the live 3D ChunkPreview growth)
const preview = new ChunkPreview(); const FLIP = { dna: null, mode: null, fresh: false };
const CLICK_MS = 220; let cardClickT = null; let cardDragEndT = -1e9;
const CARD_ILLUSTRATIONS = new Set(['manhattan', 'chicago', 'venice', 'amsterdam', 'paris', 'barcelona', 'lisbon', 'santorini', 'tokyo', 'kyoto', 'fez', 'singapore']);
const CARD_ART = import.meta.glob('./assets/cards/*.png', { eager: true, query: '?url', import: 'default' });
const cardPrints = new Map();
function cardPrint(city) {
  let print = cardPrints.get(city.id);
  if (!print) {
    print = document.createElement('canvas'); print.width = print.height = 256;
    drawCardArt(print, city); cardPrints.set(city.id, print);
  }
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  cv.getContext('2d').drawImage(print, 0, 0);
  return cv;
}
// custom / AI cities: their stored painted coverUrl, else (older stored specs, no user image) a cover painted once on demand
const paintedCovers = new Map();
function customCoverUrl(city) {
  if (city.coverUrl) return city.coverUrl;
  if (!city.custom || (city.image && !city.image.startsWith('data:image/svg+xml'))) return null;
  if (!paintedCovers.has(city.id)) { try { paintedCovers.set(city.id, generateCityCover(city)); } catch { paintedCovers.set(city.id, null); } }
  return paintedCovers.get(city.id);
}
function cardCover(city) {
  const cover = customCoverUrl(city);
  if (cover) { const img = document.createElement('img'); img.src = cover; img.alt = ''; img.draggable = false; img.className = 'card-cover-painted'; img.addEventListener('error', () => img.replaceWith(cardPrint(city)), { once: true }); return img; }
  if (city.image) { const img = document.createElement('img'); img.src = city.image; img.alt = ''; img.draggable = false; img.addEventListener('error', () => img.replaceWith(cardPrint(city)), { once: true }); return img; }
  if (!CARD_ILLUSTRATIONS.has(city.id)) return cardPrint(city);
  const artUrl = CARD_ART[`./assets/cards/${city.id}.png`];
  if (!artUrl) return cardPrint(city);
  const img = document.createElement('img');
  img.src = artUrl;
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => img.replaceWith(cardPrint(city)), { once: true });
  return img;
}
function renderCards() {
  const host = $('cards'); const scrollTop = host.scrollTop; host.innerHTML = '';
  const test = FILTERS.find(f => f[0] === cardFilter)[2]; let flippedShown = false;
  for (const city of CARDS) {
    if (!test(city)) continue;
    const { id, name, descriptor } = city; const flipped = FLIP.dna === id;
    const used = S.origins.some(o => o.dna === id); const card = document.createElement('div'); card.className = 'card' + (used ? ' used' : '') + (flipped ? ` flipped flip-${FLIP.mode}` + (FLIP.fresh ? ' flip-anim' : '') : ''); card.dataset.dna = id;
    const inner = document.createElement('div'); inner.className = 'card-inner'; card.append(inner);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'card-front'; inner.append(b);
    b.setAttribute('aria-label', `${name}${used ? ', founded' : ' DNA card. Drag onto the map'}. Click or press Enter for the 2D plan; double-click or press Shift+Enter for the 3D chunk.`); b.title = 'Click: 2D plan · Double-click: 3D chunk';
    if (flipped) b.inert = true;
    b.append(cardCover(city)); const t = document.createElement('span'); t.className = 'card-meta'; t.innerHTML = `<b>${name}</b><span>${descriptor}</span>${used ? '<em>Founded</em>' : S.ghosts.has(id) ? '<em class="ghost">Preview</em>' : ''}`; b.append(t);
    if (used) { // a span, not a nested <button>: the whole front is already a button
      const fly = document.createElement('span'); fly.className = 'card-fly'; fly.setAttribute('role', 'button'); fly.tabIndex = 0; fly.textContent = 'Locate'; fly.title = `Fly to ${name}`;
      const go = e => { e.stopPropagation(); e.preventDefault(); flyToCity(id); };
      fly.addEventListener('click', go); fly.addEventListener('dblclick', e => { e.stopPropagation(); e.preventDefault(); });
      fly.addEventListener('pointerdown', e => e.stopPropagation()); fly.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') go(e); }); t.append(fly);
    }
    // single click (no drag, not on Locate) -> 2D plan after CLICK_MS unless a dblclick cancels it; double click -> 3D chunk
    b.addEventListener('click', e => {
      if (e.target.closest('.card-fly') || e.detail > 1 || performance.now() - cardDragEndT < 300) return;
      clearTimeout(cardClickT); cardClickT = setTimeout(() => { cardClickT = null; flipCard(id, 'plan'); }, CLICK_MS);
    });
    b.addEventListener('pointerdown', e => { if (used || !S.ready || e.button !== 0) return; e.preventDefault(); S.drag = { kind: 'card', dna: id, moved: false, x: e.clientX, y: e.clientY }; document.body.classList.add('dragging'); });
    b.addEventListener('dblclick', e => { if (e.target.closest('.card-fly')) return; e.preventDefault(); clearTimeout(cardClickT); cardClickT = null; flipCard(id, 'chunk'); });
    b.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target !== b) return; // Enter: 2D plan; Shift+Enter: 3D chunk
      e.preventDefault(); flipCard(id, e.shiftKey ? 'chunk' : 'plan'); document.querySelector('.card.flipped .flip-back')?.focus();
    });
    if (flipped) { flippedShown = true; }
    host.append(card);
  }
  if (FLIP.dna && !flippedShown) { FLIP.dna = null; FLIP.mode = null; preview.unmount(); $('cardModal').hidden = true; }
  host.scrollTop = scrollTop;
  updateGuide();
}
function renderModal(city) {
  const modal = $('cardModal');
  if (!city || !FLIP.mode) { modal.hidden = true; return; }
  const d = getCityDNA(city.id);
  const family = FILTERS.find(f => f[0] !== 'all' && f[2](d))?.[1] ?? d.category;
  $('modalTitle').textContent = city.name;
  $('modalFamily').textContent = `${family} · ${d.category}`;
  $('modalToPlan').setAttribute('aria-pressed', String(FLIP.mode === 'plan'));
  $('modalToChunk').setAttribute('aria-pressed', String(FLIP.mode === 'chunk'));
  const vis = $('modalVisual'); vis.innerHTML = '';
  if (FLIP.mode === 'plan') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1024; cv.className = 'plan-canvas';
    drawCityPlan(cv, city);
    vis.append(cv);
    const foot = document.createElement('div'); foot.className = 'modal-visual-foot';
    foot.innerHTML = `<span>Figure-ground plan · procedural, no map tiles · 1024 px</span><span>${dnaTag(city.id)}</span>`;
    vis.append(foot);
  } else {
    vis.innerHTML = `<div class="chunk-frame"><div class="chunk-host"></div><output class="chunk-stage" aria-live="polite">Terrain</output></div>
      <div class="modal-visual-foot"><span>${dnaTag(city.id)} · Drag to orbit, wheel to zoom</span><button type="button" class="replay">Replay</button></div>`;
    vis.querySelector('.replay').addEventListener('click', () => preview.replay());
    const out = vis.querySelector('.chunk-stage');
    requestAnimationFrame(() => {
      if (!vis.isConnected || FLIP.mode !== 'chunk') return;
      preview.mount(vis.querySelector('.chunk-host'), st => { out.textContent = st; out.dataset.stage = st; });
      if (FLIP.fresh) { FLIP.fresh = false; preview.show(city.id, S.seed); }
      else preview.ensure(city.id, S.seed);
    });
  }
  const intro = NETWORK_INTRO[city.id];
  const traitsHtml = intro?.traits?.length ? `<div class="net-traits">${intro.traits.map(t => `<span>${t}</span>`).join('')}</div>` : '';
  $('modalInfo').innerHTML = `${intro ? `<section class="net-intro"><h3>${intro.subtitle}</h3><p>${intro.body}</p>${traitsHtml}</section>` : ''}
    <div><h3 class="spec-head">City DNA Spatial Specs</h3>${specGrid(city.id)}</div>`;
  modal.hidden = false;
}
$('modalClose')?.addEventListener('click', () => flipCard(null));
$('modalToPlan')?.addEventListener('click', () => FLIP.dna && flipCard(FLIP.dna, 'plan'));
$('modalToChunk')?.addEventListener('click', () => FLIP.dna && flipCard(FLIP.dna, 'chunk'));
$('cardModal')?.querySelector('.modal-backdrop')?.addEventListener('click', () => flipCard(null));
function flipCard(dna, mode = 'chunk') {
  if (!dna) mode = null; if (FLIP.dna === dna && FLIP.mode === mode) return;
  if (dna) sound.playFlip();
  if (dna && !FILTERS.find(f => f[0] === cardFilter)[2](getCityDNA(dna))) { cardFilter = 'all'; renderFilters(); }
  const wasChunk = FLIP.mode === 'chunk'; FLIP.dna = dna; FLIP.mode = mode; FLIP.fresh = !!dna;
  if (wasChunk) preview.unmount();
  renderCards();
  renderModal(dna ? CARDS.find(c => c.id === dna) : null);
}
// City DNA spatial specs, read from the registry (getCityDNA) and the shared plan / zoning / planting constants
const SPECIES_NAME = { oak: 'Oak', plane: 'London Plane', cypress: 'Cypress', palm: 'Date Palm', willow: 'Weeping Willow', umbrella: 'Rain Tree', kyoto: 'Maple / Pine / Bamboo', maple: 'Japanese Maple', pine: 'Cloud-pruned Pine', bamboo: 'Bamboo' };
const TOWER_DNA = new Set(['manhattan', 'chicago', 'tokyo', 'singapore']); // core/blockGeometry.js TOWER keys
function dnaSpecs(id) {
  const d = getCityDNA(id); if (!d) return []; const n = d.network, m = d.morphology;
  const fl = ZONES.map(z => zoneProportions(id, z)); const fMin = Math.min(...fl.map(f => f[0])), fMax = Math.max(...fl.map(f => f[1]));
  const roads = `Avenue ${widthOf(C.AVENUE)} · Street ${widthOf(C.STREET)}${n.canalProb > 0 ? ` · Canal ${widthOf(C.CANAL)}` : ''}${n.alleyProb > 0 ? ` · Alley ${widthOf(C.CALLE)}` : ''} m`;
  const [r, h, rate] = PLANTING[m.landscapeStyle] ?? [];
  return [['Category', d.category], ['Block span', `${n.primarySpan * L} × ${n.secondarySpan * L} m`], ['Road widths', roads],
    ['Lot', `${m.frontM} × ${m.depthM} m · court ${Math.round(m.courtProb * 100)}%`], ['Height range', `${fMin}-${fMax} floors${TOWER_DNA.has(id) ? ' + towers' : ''}`],
    ['Roof', m.roofType], ['Facade', m.facadeStyle], ['Landscape', m.landscapeStyle],
    ['Species', `${SPECIES_NAME[SPECIES_OF_STYLE[m.landscapeStyle]] ?? '-'}${r ? ` · r ${r} m · h ${h} m · yard ${Math.round(rate * 100)}%` : ''}`]];
}
const specGrid = id => `<dl class="dna-specs">${dnaSpecs(id).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
const specGrid_placeholder = null;

// ---------- custom City DNA API (core/citySchema.js) ----------
// One public entry for code and UI: a spec (object or JSON string) is normalised, registered in the page registry, mirrored
// to the worker (postMessage is FIFO, so it is registered there before any later found request) and kept in localStorage
// so a resumed world can replay it. Built-in and custom cities then run the same five pipeline stages.
const CUSTOM_KEY = 'reboot01.customCities';
onCityRegistered(city => {
  if (!CARDS.some(c => c.id === city.id)) CARDS.push(city);
  worker.postMessage({ type: 'registerCity', spec: city });
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify(customCities())); } catch { /* storage full or blocked */ }
  if (S.ready) { renderFilters(); renderCards(); }
});
// every new custom spec gets a painted library cover (cardArt.js) unless it brings its own image or cover
function withCover(spec) {
  let obj = spec; if (typeof obj === 'string') { try { obj = JSON.parse(obj); } catch { return spec; } }
  if (!obj || typeof obj !== 'object' || obj.coverUrl || obj.image) return spec;
  const n = normalizeCitySpec(obj); if (!n.ok) return spec;
  const prev = getCityDNA(n.city.id); if (prev && !prev.coverUrl) return spec; // keep re-registration of an older cover-less spec identical
  try { return { ...obj, coverUrl: generateCityCover(n.city) }; } catch { return spec; }
}
// shrink an AI image (e.g. 1792 x 1024 PNG) to the 320 x 200 card cover, centre-cropped, as JPEG
function fitCover(uri) {
  return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => {
    const cv = document.createElement('canvas'); cv.width = COVER_W; cv.height = COVER_H; const k = Math.max(COVER_W / im.width, COVER_H / im.height);
    cv.getContext('2d').drawImage(im, (COVER_W - im.width * k) / 2, (COVER_H - im.height * k) / 2, im.width * k, im.height * k); resolve(cv.toDataURL('image/jpeg', 0.88)); };
    im.onerror = () => reject(new Error('AI image could not be decoded')); im.src = uri; });
}
function registerCity(spec) {
  const r = registerCityDNA(withCover(spec));
  if (!r.ok) { status(`Custom city refused: ${r.error}`, true); return { ok: false, error: r.error }; }
  const c = r.city;
  if (!r.existing) { S.log.unshift(`Registered custom City DNA ${c.name} (${c.category}, template ${label(c.template)})`); renderLog(); status(`${c.name} added to the library. Drag its card onto the island.`); }
  return { ok: true, city: { id: c.id, name: c.name, category: c.category, template: c.template, cardColor: c.cardColor, hasCover: !!c.coverUrl, placement: c.placement, network: c.network, morphology: c.morphology, terrain: c.terrain, massing: c.massing }, warnings: r.warnings ?? [] };
}
try { for (const c of JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]')) registerCityDNA(c); } catch { /* ignore a corrupt store */ }
Object.assign(window.__reboot, { registerCity, listCities: citySummaries, citySchema: () => CITY_DNA_SCHEMA, normalizeCity: normalizeCitySpec });

const API = { tab: 'fields' };
const renderAiSteps = (states = {}, notes = {}) => {
  const el = $('aiPipeline'); if (!el) return;
  el.innerHTML = AI_PIPELINE_STEPS.map(s => `<li class="ai-step" data-state="${states[s.id] ?? 'pending'}"><span>${s.title}</span><small>${notes[s.id] ?? (states[s.id] ?? 'pending')}</small></li>`).join('');
};
function syncAiProvider() {
  const f = $('cityApiForm'); if (!f) return;
  const prov = AI_PROVIDERS[f.aiProvider.value] ?? AI_PROVIDERS.offline;
  f.aiModel.value = prov.defaultModel;
  f.aiKey.disabled = !prov.needsKey;
  f.aiKey.value = prov.needsKey ? (localStorage.getItem(`reboot01.aiKey.${prov.id}`) ?? '') : '';
  try { localStorage.setItem('reboot01.aiProvider', prov.id); } catch {}
}
function openCityApi() {
  const f = $('cityApiForm'); if (!f.json.value) f.json.value = JSON.stringify(CITY_DNA_SCHEMA.example, null, 2);
  try { const savedProv = localStorage.getItem('reboot01.aiProvider'); if (savedProv && AI_PROVIDERS[savedProv]) f.aiProvider.value = savedProv; } catch {}
  syncAiProvider(); renderAiSteps();
  $('cityApiOut').textContent = ''; $('cityApiOut').classList.remove('bad'); $('cityApiModal').hidden = false; setApiTab(API.tab);
  (API.tab === 'json' ? f.json : API.tab === 'ai' ? f.aiQuery : f.elements.namedItem('name')).focus();
}
function closeCityApi() { $('cityApiModal').hidden = true; $('customCityBtn').focus(); }
function setApiTab(tab) {
  API.tab = tab; for (const b of document.querySelectorAll('[data-api-tab]')) b.setAttribute('aria-pressed', String(b.dataset.apiTab === tab));
  for (const p of document.querySelectorAll('#cityApiForm .api-pane')) p.hidden = p.dataset.pane !== tab;
  const sub = $('cityApiForm')?.querySelector('.api-submit'); if (sub) sub.hidden = tab === 'ai';
}
$('customCityBtn')?.addEventListener('click', openCityApi);
$('cityApiClose')?.addEventListener('click', closeCityApi);
$('cityApiModal')?.querySelector('.modal-backdrop')?.addEventListener('click', closeCityApi);
for (const b of document.querySelectorAll('[data-api-tab]')) b.addEventListener('click', () => setApiTab(b.dataset.apiTab));
$('cityApiForm')?.aiProvider?.addEventListener('change', syncAiProvider);
$('cityApiForm')?.aiKey?.addEventListener('input', e => { const p = $('cityApiForm').aiProvider.value; try { localStorage.setItem(`reboot01.aiKey.${p}`, e.target.value); } catch {} });
$('aiRunBtn')?.addEventListener('click', async () => {
  const f = $('cityApiForm'), btn = $('aiRunBtn'), out = $('cityApiOut');
  const states = {}, notes = {}; out.textContent = ''; out.classList.remove('bad'); btn.disabled = true;
  try {
    const res = await runCityAiPipeline({
      query: f.aiQuery.value, provider: f.aiProvider.value, apiKey: f.aiKey.value, model: f.aiModel.value,
      onStep: (id, st, msg) => { states[id] = st; notes[id] = msg; renderAiSteps(states, notes); },
      paintCover: generateCityCover, fitCover,
    });
    if (!res.ok) { out.classList.add('bad'); out.textContent = res.error; return; }
    f.json.value = JSON.stringify(res.raw, null, 2);
    const r = registerCity(res.raw);
    if (!r.ok) { states.register = 'error'; notes.register = r.error; renderAiSteps(states, notes); out.classList.add('bad'); out.textContent = r.error; return; }
    states.register = 'done'; notes.register = `Added "${r.city.name}" (${r.city.category}) to Library`; renderAiSteps(states, notes);
    out.textContent = `AI generated & registered ${r.city.name} (${r.city.category}, template ${label(r.city.template)}).`;
    cardFilter = 'all'; renderFilters(); renderCards();
    setTimeout(() => { if (!$('cityApiModal').hidden) closeCityApi(); document.querySelector(`.card[data-dna="${r.city.id}"]`)?.scrollIntoView({ block: 'nearest' }); }, 900);
  } finally { btn.disabled = false; }
});
$('cityApiForm')?.density.addEventListener('input', e => { $('apiDensityOut').textContent = `${Number(e.target.value).toFixed(1)}x`; });
$('cityApiForm')?.addEventListener('submit', e => {
  e.preventDefault(); const f = e.currentTarget; const out = $('cityApiOut');
  const spec = API.tab === 'json' ? f.json.value : { name: f.elements.namedItem('name').value, category: f.category.value, density: Number(f.density.value), cardColor: f.cardColor.value, descriptor: f.descriptor.value };
  const r = registerCity(spec); out.classList.toggle('bad', !r.ok);
  if (!r.ok) { out.textContent = r.error; return; }
  out.textContent = `Registered ${r.city.name} (${r.city.category}, template ${label(r.city.template)}).${r.warnings.length ? `\nNote: ${r.warnings.join('; ')}` : ''}`;
  cardFilter = 'all'; renderFilters(); renderCards();
  setTimeout(() => { if (!$('cityApiModal').hidden) closeCityApi(); document.querySelector(`.card[data-dna="${r.city.id}"]`)?.scrollIntoView({ block: 'nearest' }); }, r.warnings.length ? 1600 : 700);
});
window.__reboot.flipCard = flipCard; window.__reboot.preview = () => preview.state();

// ---------- ghosts (unfounded, editable origins) ----------
function ghostAt(px, py, dna) {
  const p = view.ground(px, py); if (!p) return null; const gx = Math.floor(p.x / GRID), gy = Math.floor(p.z / GRID); if (gx < 0 || gy < 0 || gx >= GRID_N || gy >= GRID_N) return null;
  const others = [...S.origins, ...[...S.ghosts.values()].filter(g => g.dna !== dna)]; const r = placementCheck(S.T, others, dna, gx, gy); return { dna, gx, gy, x: (gx + 0.5) * GRID, z: (gy + 0.5) * GRID, ok: r.ok, reason: r.reason };
}
// founding-zone highlight while a card / preview is dragged: every cell where this DNA could be founded now (the same
// placementCheck the worker applies: >= 2 cells inside the island coast, spacing, land / water needs). Cleared on pointerup.
function drawValidZone(dna) {
  if (!dna || !S.T) { view.setOverlay('validZone', null); view.setOverlay('validZoneEdge', null); return; }
  const others = [...S.origins, ...[...S.ghosts.values()].filter(g => g.dna !== dna)]; const quads = [];
  for (let gy = 0; gy < GRID_N; gy++) for (let gx = 0; gx < GRID_N; gx++) { if (!placementCheck(S.T, others, dna, gx, gy).ok) continue; const x0 = gx * GRID, z0 = gy * GRID, x1 = x0 + GRID, z1 = z0 + GRID; quads.push([x0, z0, x1, z0, x1, z1, x0, z1]); }
  const fill = quads.length ? view.quadMesh(quads, '#1c6b3f', 0.13, 1) : null; const edge = quads.length ? view.quadOutline(quads, '#1c6b3f', 0.55, 1.2) : null;
  for (const o of [fill, edge]) o?.traverse(m => { if (m.material) m.material.depthTest = false; m.renderOrder = 3; });
  view.setOverlay('validZone', fill); view.setOverlay('validZoneEdge', edge); S.validZone = { dna, cells: quads.length };
}
function drawGhosts() {
  view.ghost.clear();
  for (const g of S.ghosts.values()) {
    const col = g.forming ? '#8c4f22' : g.ok ? '#1c6b3f' : '#9a403f';
    const spacing = getCityDNA(g.dna).placement.minSpacingM;
    view.ghost.add(view.disc(g.x, g.z, 200, col, g.forming ? 0.32 : 0.2), view.square(g.x, g.z, GRID / 2, col, 0.95), view.ring(g.x, g.z, spacing, col, 0.35, 128), view.pin(g.x, g.z, col, 50));
  }
  const tip = $('ghostTip'); const g = S.drag?.ghost; if (g) { const s = worldToScreen(g.x, g.z); tip.hidden = false; tip.style.left = `${s.x + 16}px`; tip.style.top = `${s.y - 10}px`; tip.textContent = g.ok ? `${label(g.dna)} · cell (${g.gx}, ${g.gy}) · drop, then double-click to found` : g.reason; tip.classList.toggle('bad', !g.ok); } else tip.hidden = true;
}
async function found(g) {
  if (!g.ok || g.forming || S.busy) return; g.forming = true; drawGhosts(); status(`Forming ${label(g.dna)}…`); S.busy = true; const t = performance.now();
  const r = await send({ type: 'found', dna: g.dna, gx: g.gx, gy: g.gy }); S.busy = false; g.forming = false;
  if (!r.accepted) { status(r.reason, true); drawGhosts(); return; }
  S.ghosts.delete(g.dna); S.macro.anchor = { x: g.x, z: g.z }; applyResult(r, true, { kind: 'found', rtt: performance.now() - t }); renderCards(); drawGhosts(); updateAtlasBtn();
  if (S.origins.length === 1) view.setOrbit({ target: { x: g.x, z: g.z }, yaw: 0, pitch: -89.5 * DEG, dist: 2400 }, 1100, 'frame origin');
}

// ---------- applying committed results ----------
// survey discs get a ragged, noise-modulated rim (radius x 0.8..1.1) so the trees / planned streets they unlock never form a perfect circle
function markDisc(x, z, r) { const n = DISC_N; const i0 = Math.max(0, Math.floor((x - r) / DISC_M)), i1 = Math.min(n - 1, Math.floor((x + r) / DISC_M)), j0 = Math.max(0, Math.floor((z - r) / DISC_M)), j1 = Math.min(n - 1, Math.floor((z + r) / DISC_M)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot((i + 0.5) * DISC_M - x, (j + 0.5) * DISC_M - z) <= r * (0.8 + 0.3 * valueNoise(S.seed + 4241, i / 6, j / 6))) S.disc.a[j * n + i] = 1; mini.dirty = true; }
function applyResult(r, animate = true, meta = {}) {
  const now = view.now(); const base = animate ? now + (r.event.kind === 'found' ? 0.75 : 0.12) : now - 10;
  if (r.event.kind === 'found') { const o = r.origins.at(-1); view.reveal(o.x, o.z, 880, animate ? now : now - 10); markDisc(o.x, o.z, 880); }
  for (const b of r.blocks) { view.reveal(b.cx, b.cz, 340, base - 0.35); markDisc(b.cx, b.cz, 340); view.addBlock(b, base); S.blocks.push({ key: b.key, cx: b.cx, cz: b.cz, sM: b.sM, sV: b.sV, type: b.type, stats: b.stats, dna: influenceAt(r.origins, b.cx, b.cz).dominantDna });
    for (const t of b.trees ?? []) S.urbanTrees.push({ ...t, block: b.key, dna: influenceAt(r.origins, t.x, t.z).dominantDna });
    for (const f of b.foot) indexFoot(f); if (animate) S.visibleTimers.push(setTimeout(() => { S.visible++; hud(); }, (base + b.offset + 2.1 - now) * 1000)); else S.visible++; }
  view.addRoads(r.roads, base); view.setStreetFurniture(r.furniture);
  S.roadLines.push(...r.roadLines); for (const l of r.roadLines) if (l[4] === 7) indexBridge(l); S.origins = r.origins; S.frontier = r.frontier; S.planned = r.planned; S.counts = r.counts; S.hash = r.hash;
  drawMarkers(); drawFrontier(); drawPlanned(); g2Apply(r, animate);
  const tm = r.timing; const cold = tm.coldBlocks > 0; if (meta.rtt != null) S.perf.actions.push({ kind: r.event.kind, blocks: r.blocks.length, cold, coldBlocks: tm.coldBlocks, cachedBlocks: tm.cachedBlocks, rttMs: +meta.rtt.toFixed(1), workerMs: tm.workerMs, worldMs: tm.worldMs, meshMs: tm.meshMs, planMs: tm.planMs, applyMs: +(performance.now() - meta.applyT0 || 0).toFixed(1) });
  S.log.unshift(r.event.kind === 'found' ? `Founded ${label(r.event.dna)} at (${r.event.gx}, ${r.event.gy}): ${r.blocks.length} core blocks` : `Developed ${r.blocks.length} block${r.blocks.length > 1 ? 's' : ''} · Venice share ${mean(r.blocks.map(b => b.sV)).toFixed(2)}${meta.rtt != null ? ` · ${Math.round(meta.rtt)} ms${cold ? ' (cold)' : ' (cached)'}` : ''}`);
  if (r.event.kind === 'found') { if (animate) sound.playFound(); debugLayer.recordFound(r.event.dna, label(r.event.dna), r.event.gx, r.event.gy, meta.rtt ?? 0, r.blocks.length); }
  else if (r.blocks.length) {
    if (animate) sound.playDevelop();
    const b0 = r.blocks[0];
    debugLayer.recordDevelop({ terraced: r.blocks.filter(b => b.slope === 'terrace').length, kind: meta.kind, blocks: r.blocks.length, rtt: meta.rtt ?? 0, cold, directive: $('directive').selectedOptions[0].text, blend: blendLabel(b0.cx, b0.cz), zone: ZONE_LABEL[b0.zone] ?? b0.type, parts: r.blocks.reduce((n, b) => n + (b.stats?.buildings ?? 0), 0) });
  }
  if (animate) exportWorld().then(m => { if (m?.data?.events?.length) { saveWorldState(m.data.seed, m.data.events, m.data.version); $('resumeBtn').hidden = false; } });
  renderLog(); hud(); mini.dirty = true;
}
const mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
function indexFoot(f) { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let i = 0; i < f.length; i += 2) { a = Math.min(a, f[i]); b = Math.max(b, f[i]); c = Math.min(c, f[i + 1]); d = Math.max(d, f[i + 1]); } for (let x = Math.floor(a / 32); x <= Math.floor(b / 32); x++) for (let z = Math.floor(c / 32); z <= Math.floor(d / 32); z++) { const k = x * 1000 + z; let l = S.foot.get(k); if (!l) S.foot.set(k, (l = [])); l.push(f); } }
function pip(p, x, z) { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; }
// J1 bridge-walkable Explore: built C.BRIDGE (7) segments [ax, az, bx, bz, k, w], hashed on a 32 m grid. A point within the
// deck half-width (minus a 0.4 m parapet) stands on the linear deck drawn by roadMesh.
const BRIDGE_CELL = 32;
// K1 abutment apron: within BRIDGE_APRON m of each bridge end on land (before and after the end line) the walk surface eases
// (smoothstep) from the street to the deck height, both along the axis and sideways over a BRIDGE_APRON_FLARE m flare past
// the deck edge. Mid-span the 0.4 m parapet still bounds the deck. Angled side-street entries therefore reach the deck
// without a height jump and without being blocked by a low bank (ground < -0.2) just beside the abutment.
const BRIDGE_APRON = BRIDGE_APRON_M, BRIDGE_APRON_FLARE = 1.0;
const smooth01 = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
function indexBridge(l) { S.bridges.push(l); const r = (l[5] ?? 8) / 2 + BRIDGE_APRON + BRIDGE_APRON_FLARE; const c = v => Math.floor(v / BRIDGE_CELL);
  for (let x = c(Math.min(l[0], l[2]) - r); x <= c(Math.max(l[0], l[2]) + r); x++) for (let z = c(Math.min(l[1], l[3]) - r); z <= c(Math.max(l[1], l[3]) + r); z++) { const k = x * 1000 + z; let a = S.bridgeHash.get(k); if (!a) S.bridgeHash.set(k, (a = [])); a.push(l); } }
// Highest bridge walk surface at (x, z), or null when the point is on no deck or apron.
function bridgeSurfaceAt(x, z) { const a = S.bridgeHash?.get(Math.floor(x / BRIDGE_CELL) * 1000 + Math.floor(z / BRIDGE_CELL)); if (!a) return null; let best = null;
  for (const l of a) { const dx = l[2] - l[0], dz = l[3] - l[1], L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
    const s = (x - l[0]) * ux + (z - l[1]) * uz, lat = Math.abs((x - l[0]) * uz - (z - l[1]) * ux), rail = (l[5] ?? 8) / 2 - 0.4;
    const landA = view.groundAt(l[0], l[1]) >= 0, landB = view.groundAt(l[2], l[3]) >= 0; // only abutments on land get an apron (not deck-to-deck joints over water)
    const out = Math.max(0, -s, s - L), nearEnd = (s < BRIDGE_APRON && landA) || (s > L - BRIDGE_APRON && landB); if (out > BRIDGE_APRON || (out > 0 && !(s < 0 ? landA : landB))) continue;
    if (lat > rail && !(nearEnd && lat <= rail + 0.4 + BRIDGE_APRON_FLARE)) continue; // mid-span: parapet bounds the deck
    const w = smooth01(1 - out / BRIDGE_APRON) * (lat <= rail ? 1 : smooth01(1 - (lat - rail) / (0.4 + BRIDGE_APRON_FLARE))); if (w <= 0) continue;
    const t = Math.max(0, Math.min(1, s / L));
    const ya = roadSurfaceY(S.T, l[0], l[1], C.BRIDGE), yb = roadSurfaceY(S.T, l[2], l[3], C.BRIDGE);
    const deck = ya + (yb - ya) * t, land = Math.max(view.groundAt(x, z), 0);
    const y = w >= 1 ? deck : Math.max(land, land + (deck - land) * w); if (best == null || y > best) best = y; }
  return best; }
function onBridge(x, z) { return bridgeSurfaceAt(x, z) != null; }
function walkSurfaceAt(x, z) { const b = bridgeSurfaceAt(x, z); return b ?? Math.max(view.groundAt(x, z), 0); }
function blocked(x, z) { if (x < 2 || z < 2 || x > WORLD - 2 || z > WORLD - 2) return true; if (view.groundAt(x, z) < -0.2 && bridgeSurfaceAt(x, z) == null) return true; for (const [dx, dz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const l = S.foot.get(Math.floor((x + dx) / 32) * 1000 + Math.floor((z + dz) / 32)); if (l) for (const f of l) if (pip(f, x + dx, z + dz)) return true; } return false; }
function drawMarkers() { view.markers.clear(); for (const o of S.origins) view.markers.add(view.pin(o.x, o.z, getCityDNA(o.dna).cardColor, 90)); }
function drawFrontier() { const grow = S.origins.length > 0; view.setOverlay('frontier', grow && S.frontier.length && !S.zones ? view.quadMesh(S.frontier.map(f => f.quads), '#c48c52', 0.17) : null); drawZones(); drawHover(); }
// G1 Zones overlay (Z): planned frontier blocks tinted by their plan-only zone in muted cartographic tones
function drawZones() { for (const z of ZONES) { const q = S.zones && S.origins.length ? S.frontier.filter(f => f.zone === z).map(f => f.quads) : []; view.setOverlay(`zone-${z}`, q.length ? view.quadMesh(q, ZONE_COLOR[z], 0.5) : null); } }
function setZones(on) { S.zones = on; const b = $('zones'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Zones · on' : 'Zones'; const lg = $('zoneLegend'); lg.hidden = !on; if (on && !lg.childElementCount) for (const z of ZONES) { const i = document.createElement('i'); i.style.setProperty('--zc', ZONE_COLOR[z]); i.textContent = ZONE_LABEL[z]; lg.append(i); } drawFrontier(); }
$('zones').addEventListener('click', () => setZones(!S.zones));
// hover: the click's candidate set as a warm wash with one ink outline; the block under the cursor in solid dark warm
function drawHover() { const h = S.hover; const live = new Set(S.frontier.map(f => f.key)); const stale = !h || !S.hoverSet?.some(b => b.key === h.key) || S.hoverSet.some(b => !live.has(b.key));
  if (stale) { S.hoverSet = h ? [h] : null; S.hoverSetKey = h ? String(h.key) : ''; } const set = S.hoverSet;
  view.setOverlay('hover', set ? view.quadMesh(set.map(b => b.quads), '#c48c52', 0.42, 0.8) : null);
  view.setOverlay('hoverCore', h ? view.quadMesh([h.quads], '#8c4f22', 0.62, 0.85) : null);
  view.setOverlay('hoverEdge', set ? view.quadOutline(set.map(b => b.quads), '#4a2c16', 0.95, 0.95) : null); }
function drawPlanned() { const known = (a, i) => { const x = (a[i] + a[i + 2]) / 2, z = (a[i + 1] + a[i + 3]) / 2; const di = Math.floor(x / DISC_M), dj = Math.floor(z / DISC_M); return di >= 0 && dj >= 0 && di < DISC_N && dj < DISC_N && S.disc.a[dj * DISC_N + di] === 1 && insideIsland(S.T, x, z, 0); }; /* no planned street over the open sea, nor in the feathered sheet-edge margin where growth can never reach */ view.setOverlay('planned', S.planned.length ? view.lineSet(S.planned, 5, '#a8652e', 0.5, 0.7, known) : null); }

// ---------- growth input ----------
function frontierNear(x, z, r = 150) { let best = null; for (const f of S.frontier) { const d = Math.hypot(f.cx - x, f.cz - z); if (d <= r && (!best || d < best.d)) best = { d, f }; } return best?.f ?? null; }
function frontierToward(x, z) { let best = null; for (const f of S.frontier) { const d = Math.hypot(f.cx - x, f.cz - z); if (!best || d < best.d) best = { d, f }; } return best?.f ?? null; }
async function develop(p, reason = 'click') {
  if (S.busy) { S.pendingPoint = p; return; } const target = frontierNear(p.x, p.z, 200) ? p : (() => { const f = frontierToward(p.x, p.z); return f ? { x: f.cx + (p.x - f.cx) * 0.15, z: f.cz + (p.z - f.cz) * 0.15 } : p; })();
  S.busy = true; const t = performance.now(); const r = await send({ type: 'develop', x: target.x, z: target.z, ...macroOpts() }); S.busy = false; if (r.accepted) S.macro.anchor = { x: target.x, z: target.z };
  if (!r.accepted) status(r.reason, true); else { applyResult(r, true, { kind: reason, rtt: performance.now() - t, applyT0: performance.now() }); status(`Committed ${r.blocks.length} block(s) · ${Math.round(performance.now() - t)} ms`); }
  if (S.pendingPoint && S.growth) { const n = S.pendingPoint; S.pendingPoint = null; setTimeout(() => S.growth && develop(n, 'guide'), 60); } else S.pendingPoint = null;
}
// ---------- macro-control: a directive re-ranks the frontier, density scales new heights, a wave commits 8 blocks ----------
function macroOpts() { const m = S.macro; const o = {}; if (m.directive !== 'balanced') o.directive = m.directive; if (m.density !== 1) o.density = m.density; return o; }
// one wave = one ordinary develop event: k = 8, unbounded radius, anchored at the last focus (last develop point or last origin)
async function wave() {
  if (!S.ready || S.busy || !S.origins.length) return { accepted: false, reason: S.origins.length ? 'busy' : 'Found a city first' };
  const a = S.macro.anchor ?? S.origins.at(-1); S.busy = true; const t = performance.now(); const r = await send({ type: 'develop', x: a.x, z: a.z, k: 8, radius: 1e9, ...macroOpts() }); S.busy = false;
  if (!r.accepted) { status(r.reason, true); setAuto(false); return r; }
  applyResult(r, true, { kind: 'wave', rtt: performance.now() - t }); status(`Wave · ${$('directive').selectedOptions[0].text} · ${S.macro.density.toFixed(1)}x · ${r.blocks.length} blocks · ${Math.round(performance.now() - t)} ms`);
  if (!S.frontier.length) { setAuto(false); status('Frontier exhausted. Auto-Grow stopped.'); } return r;
}
// PWB time control: Auto-Grow paces its waves on the simulation clock (one wave per 0.35 sim-seconds, see g2Frame), so
// Pause stops it, Step advances it by one fixed frame and 0.25x / 4x stretch or compress it. Same waves, same World rules.
function setAuto(on) { const m = S.macro; m.auto = on && S.origins.length ? { acc: 0 } : null; const b = $('auto'); b.setAttribute('aria-pressed', String(!!m.auto)); b.textContent = m.auto ? 'Auto-Grow · on' : 'Auto-Grow'; }
$('directive').addEventListener('change', e => { S.macro.directive = e.target.value; if (G2.flowOn) G2.flowT = 0; });
$('density').addEventListener('input', e => { S.macro.density = Math.round(Number(e.target.value) * 10) / 10; $('densityOut').textContent = `${S.macro.density.toFixed(1)}x`; });
$('wave').addEventListener('click', () => wave()); $('auto').addEventListener('click', () => setAuto(!S.macro.auto));
function updateAtlasBtn() {
  const sum = archipelagoSummary(loadArchive(), S.origins.length ? { cities: S.origins.map(o => o.dna) } : null);
  const lbl = $('atlasBtn')?.querySelector('.tool-label');
  if (lbl) lbl.textContent = `Archipelago · ${sum.islands} isl · ${sum.dnas.length}/${sum.total} DNA`;
  $('atlasBtn')?.setAttribute('title', `Archipelago World Atlas: ${sum.islands} island${sum.islands === 1 ? '' : 's'} charted, ${sum.dnas.length} of ${sum.total} city DNAs represented`);
}
function openAtlas() {
  const m = $('atlasModal'); if (!m) return;
  const archive = loadArchive();
  let thumb = ''; try { thumb = $('minimap')?.toDataURL('image/png') ?? ''; } catch {}
  const cur = S.origins.length ? { seed: S.seed, score: computeWorldScore(S).score, cities: S.origins.map(o => o.dna), blocks: S.blocks.length, trees: S.urbanTrees.length, thumb } : null;
  renderAtlasGrid($('atlasGrid'), archive, cur, item => { m.hidden = true; newWorld(item.seed, item.events, item.version); }); updateAtlasBtn();
  m.hidden = false;
}
$('atlasBtn')?.addEventListener('click', openAtlas);
$('atlasClose')?.addEventListener('click', () => { $('atlasModal').hidden = true; });
$('atlasModal')?.querySelector('.modal-backdrop')?.addEventListener('click', () => { $('atlasModal').hidden = true; });
$('fillIslandBtn')?.addEventListener('click', async () => {
  if (!S.ready || !S.origins.length) { status('Found at least one city before filling the island.', true); return; }
  setAuto(false);
  status('Converting the whole island to city according to the founded DNA…');
  let guard = 0;
  while (S.frontier.length && guard++ < 48) {
    if (!S.busy) {
      const r = await wave();
      if (!r?.accepted) break;
    }
    await new Promise(res => setTimeout(res, 40));
  }
  status(`Island converted to city by DNA (${S.blocks.length} blocks). Archive Island & Next to chart it and sail on.`); updateAtlasBtn();
});
$('archiveBtn')?.addEventListener('click', async () => {
  if (!S.ready || !S.origins.length) { status('Found at least one city before archiving this island.', true); return; }
  const exp = await exportWorld();
  const { entry } = archiveCurrentIsland({ seed: S.seed, events: exp?.data?.events ?? [], version: exp?.data?.version, score: computeWorldScore(S), origins: S.origins, blocks: S.blocks, trees: S.urbanTrees, minimapCanvas: $('minimap') });
  updateAtlasBtn();
  const nextSeed = 1 + Math.floor(Math.random() * 99998);
  await newWorld(nextSeed);
  status(`Archived Island #${entry.index} (${entry.score} pts). Emerged on new Island (seed ${nextSeed}).`);
});
function pulse(p) { view.setOverlay('pulse', view.ring(p.x, p.z, 26, '#8c4f22', 0.95, 40)); clearTimeout(pulse.t); pulse.t = setTimeout(() => view.setOverlay('pulse', null), 420); }
let lastFocus = 0;
// the blocks a click at (x, z) would commit: same rule as World.candidates / develop (k nearest frontier blocks in radius)
function candidatesAt(x, z) { const out = []; for (const f of S.frontier) { const d = Math.hypot(f.cx - x, f.cz - z); if (d <= DEVELOP.radiusM) out.push([d, f]); } return out.sort((a, b) => a[0] - b[0] || a[1].key - b[1].key).slice(0, DEVELOP.k).map(a => a[1]); }
// local blended DNA composition at a block centre: every normalised share >= 5% (up to four cities, strongest first) from
// the same influence field the plan uses
function blendLabel(x, z) { const all = Object.entries(influenceAt(S.origins, x, z).shares).sort((a, b) => b[1] - a[1]); const sh = all.filter(([, s]) => s >= 0.05).slice(0, 4); return sh.length ? sh.map(([d, s]) => `${label(d)} ${Math.round(s * 100)}%`).join(' / ') : 'outside all influence'; }
function onHover(px, py, e) {
  if (!S.ready || S.drag) return; const p = view.ground(px, py); if (!p) return; const f = S.origins.length ? frontierNear(p.x, p.z, 120) : null;
  const set = f ? candidatesAt(p.x, p.z) : null; const setKey = set ? set.map(b => b.key).join(',') : '';
  if (f?.key !== S.hover?.key || setKey !== S.hoverSetKey) { S.hover = f; S.hoverSet = set; S.hoverSetKey = setKey; drawHover(); } stage.style.cursor = f ? 'crosshair' : '';
  const text = f ? `Frontier block · ${blendLabel(f.cx, f.cz)} · Zone ${ZONE_LABEL[f.zone] ?? '-'}${f.slope ? ` · ${f.slope === 'terrace' ? 'terraced hillside' : f.slope} ${f.slopeDeg}°${f.terrainBias ? ` (DNA slope pull ${f.terrainBias > 0 ? '+' : ''}${Math.round(f.terrainBias)} m)` : ''}` : ''} · Fitness ${f.fit?.[S.macro.directive] ?? '-'} (${$('directive').selectedOptions[0].text}) · click grows ${set.length} block${set.length > 1 ? 's' : ''} · ${f.cached ? 'geometry ready' : 'not generated yet'}${f.type !== 'urban' ? ` · ${f.type}` : ''}` : '';
  const probe = $('probe'); if (probe.textContent !== text) probe.textContent = text;
  debugLayer.updateHover(text);
  if (e.timeStamp - lastFocus > 250 && S.origins.length) { lastFocus = e.timeStamp; worker.postMessage({ type: 'focus', x: p.x, z: p.z }); }
}

// ---------- pointer routing ----------
let feedbackT = null;
stage.addEventListener('pointerdown', e => {
  if (!S.ready) return; view.canvas.focus({ preventScroll: true }); const p = view.ground(e.clientX, e.clientY);
  if (view.mode === 'explore') { S.drag = { kind: 'look', x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); return; }
  const gh = p && [...S.ghosts.values()].find(g => Math.abs(p.x - g.x) <= GRID / 2 && Math.abs(p.z - g.z) <= GRID / 2 && !g.forming);
  if (e.button === 0 && gh && e.detail < 2) { S.drag = { kind: 'ghost', dna: gh.dna, ghost: gh, moved: false, x: e.clientX, y: e.clientY }; stage.setPointerCapture(e.pointerId); return; }
  if (e.button === 0 && p && S.origins.length && !e.shiftKey && !urbanTreeNear(p.x, p.z)) { const f = frontierNear(p.x, p.z, 150); if (f) { S.growth = { p, t: e.timeStamp, last: performance.now(), lastP: p }; S.hover = f; drawHover(); pulse(p); feedbackT = e.timeStamp; develop(p, 'click'); stage.setPointerCapture(e.pointerId); return; } }
  S.drag = { kind: e.button === 2 || e.shiftKey || view.mode === 'world' ? 'pan' : 'orbit', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button }; stage.setPointerCapture(e.pointerId);
});
addEventListener('pointermove', e => {
  const d = S.drag;
  if (d?.kind === 'card' || d?.kind === 'ghost') { if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return; if (!d.moved) drawValidZone(d.dna); d.moved = true; const over = e.target === view.canvas || stage.contains(e.target); const g = over ? ghostAt(e.clientX, e.clientY, d.dna) : null; if (g) { d.ghost = g; S.ghosts.set(d.dna, g); } drawGhosts(); mini.dirty = true; feedbackT = feedbackT ?? e.timeStamp; return; }
  if (d?.kind === 'pan') { view.panPx(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; return; }
  if (d?.kind === 'orbit') { view.rotatePx(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; return; }
  if (d?.kind === 'look') { view.look(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; return; }
  if (S.growth) { const p = view.ground(e.clientX, e.clientY); if (p) { S.growth.p = p; const f = frontierNear(p.x, p.z, 150) ?? frontierToward(p.x, p.z); if (f && f.key !== S.hover?.key) { S.hover = f; drawHover(); } } return; }
  if (e.target === view.canvas) onHover(e.clientX, e.clientY, e);
});
addEventListener('pointerup', e => {
  const d = S.drag; S.drag = null; document.body.classList.remove('dragging'); if (d?.kind === 'card' || d?.kind === 'ghost') drawValidZone(null);
  if (d?.kind === 'card' && d.moved) { cardDragEndT = performance.now(); const g = d.ghost; if (g) { S.ghosts.set(d.dna, g); status(g.ok ? `${label(g.dna)} preview placed. Double-click it to found the city; drag it to move it.` : `${g.reason}. Drag the preview to a valid cell.`, !g.ok); } renderCards(); drawGhosts(); } // P1: a click without movement leaves the DOM alone, so a double-click can flip the card
  if (d?.kind === 'ghost' && d.moved) { renderCards(); status(d.ghost.ok ? 'Preview moved. Double-click it to found.' : d.ghost.reason, !d.ghost.ok); drawGhosts(); }
  if (S.growth) { S.growth = null; S.pendingPoint = null; }
  if ((d?.kind === 'pan' || d?.kind === 'orbit') && d.button === 0 && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) <= 5) { const p = view.ground(e.clientX, e.clientY); if (p) inspectPlantAt(p.x, p.z); }
});
stage.addEventListener('dblclick', e => { const p = view.ground(e.clientX, e.clientY); if (!p) return; const g = [...S.ghosts.values()].find(g => Math.abs(p.x - g.x) <= GRID / 2 && Math.abs(p.z - g.z) <= GRID / 2); if (g) found(g); });
stage.addEventListener('wheel', e => { e.preventDefault(); if (view.mode === 'explore') return; view.zoom(e.deltaY, view.ground(e.clientX, e.clientY)); }, { passive: false });
stage.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? '')) return;
  if (view.mode === 'explore' && /^(Key[WASD]|Arrow(Up|Down|Left|Right)|Shift(Left|Right))$/.test(e.code)) { view.walk.keys.add(e.code); e.preventDefault(); return; }
  if (e.key === '1') setView('world'); if (e.key === '2') setView('city'); if (e.key === '3') setView('explore');
  if (e.key === 'Escape') { if (!$('cityApiModal').hidden) closeCityApi(); else if (!$('atlasModal').hidden) $('atlasModal').hidden = true; else if (FLIP.dna) flipCard(null); else if (view.mode === 'explore') setView('city'); }
  if (e.key === 'z' || e.key === 'Z') setZones(!S.zones);
  if (e.key === 'a' || e.key === 'A') setAgentsOn(!G2.agentsOn);
  if (e.key === 'p' || e.key === 'P') setDebugFlow(!G2.flowOn);
  if (e.key === 'Enter') { const g = [...S.ghosts.values()].find(g => g.ok); if (g) found(g); }
});
addEventListener('keyup', e => view.walk.keys.delete(e.code)); addEventListener('blur', () => view.walk.keys.clear());

// ---------- views (same committed buffers; only the camera changes) ----------
// Round 5: probe text and frontier hover overlay are cleared on every view switch, new world and pointer leave
function clearProbe() { const probe = $('probe'); if (probe.textContent) probe.textContent = ''; S.hover = null; S.hoverSet = null; S.hoverSetKey = ''; view.setOverlay('hover', null); view.setOverlay('hoverCore', null); if (!S.growth) stage.style.cursor = ''; }
stage.addEventListener('pointerleave', () => { if (!S.growth && !S.drag) clearProbe(); });
// Round 5: a founded card flies the camera to its city origin in City View (from any view, including Explore)
function flyToCity(dna) {
  const o = S.origins.find(c => c.dna === dna); if (!o || !S.ready) return; clearProbe(); $('exploreHelp').hidden = true;
  const yaw = view.mode === 'city' && Math.abs(view.orbit.yaw) > 0.01 ? view.orbit.yaw : -32 * DEG;
  view.mode = 'city'; view.gridOn = false; updateGuide(); document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === 'city')));
  view.setOrbit({ target: { x: o.x, z: o.z }, yaw, pitch: -34 * DEG, dist: 650 }, 1100, `fly to ${dna}`); status(`Camera: ${label(dna)} (City View).`);
}
window.__reboot.flyToCity = flyToCity;
function setView(mode, instant = false) {
  clearProbe(); const o = view.orbit; const ms = instant ? 0 : 1000; document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === mode)));
  if (mode === 'explore') {
    const free = (x, z, yaw) => { let s = 0; while (s < 160 && !blocked(x + Math.sin(yaw) * s, z - Math.cos(yaw) * s)) s += 4; return s; }; // clear sight line along the street
    const cand = []; for (const r of S.roadLines) { if (r[4] === 5) continue; const x = (r[0] + r[2]) / 2, z = (r[1] + r[3]) / 2; const d = Math.hypot(x - o.target.x, z - o.target.z); if (d < 400) cand.push({ r, x, z, d }); } cand.sort((a, b) => a.d - b.d);
    let best = null; for (const c of cand.slice(0, 40)) { if (blocked(c.x, c.z)) continue; const y0 = Math.atan2(c.r[2] - c.r[0], -(c.r[3] - c.r[1])); for (const yaw of [y0, y0 + Math.PI]) { const f = free(c.x, c.z, yaw); const sc = c.d * 0.4 - f; if (!best || sc < best.sc) best = { sc, d: c.d, x: c.x, z: c.z, yaw }; } } // spawn mid-street, facing the longest clear view
    if (!best) { status('Explore needs a built street. Found a city first.', true); return setView(view.mode === 'explore' ? 'city' : view.mode); }
    view.mode = 'explore'; view.transition({ x: best.x, y: Math.max(view.groundAt(best.x, best.z), 0) + 1.7, z: best.z, yaw: best.yaw, pitch: 4 * DEG }, instant ? 1 : 1300, 'to explore'); $('exploreHelp').hidden = false; view.gridOn = false; updateGuide(); return;
  }
  $('exploreHelp').hidden = true;
  if (view.mode === 'explore') { const p = view.pose; o.target.set(p.x + Math.sin(p.yaw) * 40, 0, p.z - Math.cos(p.yaw) * 40); }
  view.mode = mode; view.gridOn = mode === 'world' && S.origins.length < 2; updateGuide();
  if (mode === 'world') view.setOrbit({ target: o.target, yaw: 0, pitch: WORLD_PITCH, dist: Math.max(1500, Math.min(o.dist * 1.6, 7000)) }, ms, 'to world');
  else view.setOrbit({ target: o.target, yaw: view.mode === 'city' && Math.abs(o.yaw) > 0.01 ? o.yaw : -32 * DEG, pitch: -36 * DEG, dist: Math.min(Math.max(o.dist * 0.4, 380), 1100) }, ms, 'to city');
}
document.querySelectorAll('#views button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
$('seedForm').addEventListener('submit', e => { e.preventDefault(); const s = Math.max(1, Math.min(99999, Number($('seed').value) || 1)); newWorld(s); });
$('randomSeed').addEventListener('click', () => newWorld(1 + Math.floor(Math.random() * 99998)));
$('minimap').addEventListener('pointerdown', e => { const r = e.currentTarget.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * WORLD, z = ((e.clientY - r.top) / r.height) * WORLD; if (view.mode === 'explore') { view.orbit.target.set(x, 0, z); setView('explore'); return; } view.setOrbit({ ...view.orbit, target: { x, z } }, 700, 'minimap'); });
$('export').addEventListener('click', async () => { const m = await exportWorld(); const blob = new Blob([JSON.stringify(m.data, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `reboot-01-world-${S.seed}.json`; a.click(); });

// ---------- HUD ----------
function status(t, bad = false) { const s = $('status'); s.textContent = t; s.classList.toggle('bad', bad); }
function renderLog() { $('log').innerHTML = S.log.slice(0, 8).map(l => `<li>${l}</li>`).join(''); }
function pct(a, p) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); }
let guideDismissed = false;
$('guideClose')?.addEventListener('click', () => { guideDismissed = true; $('guideBar').hidden = true; });
function updateGuide() {
  const bar = $('guideBar'); if (!bar) return;
  bar.hidden = guideDismissed || !$('exploreHelp').hidden;
  if (bar.hidden) return;
  const step = $('guideStep'), text = $('guideText');
  if (!S.origins.length && !S.ghosts.size) {
    step.textContent = 'Step 1/3';
    text.textContent = 'Drag a city card onto the 18×18 grid. Click for a 2D plan or double-click for 3D.';
  } else if (S.ghosts.size && !S.origins.length) {
    step.textContent = 'Step 2/3';
    text.textContent = 'Double-click the map preview to found the city. Drag it to move it.';
  } else {
    step.textContent = 'Step 3/3';
    text.textContent = 'Click or drag warm blocks to grow. Click a tree or city label to inspect.';
  }
}
function hud() {
  const c = S.counts; const last = S.perf.actions.at(-1); const fr = view.frames.slice(-240).map(f => f[0]);
  $('stats').innerHTML = c ? `<b>${c.planned}</b> planned · <b>${c.cached}</b> generated · <b>${c.committed}</b> committed · <b>${S.visible}</b> visible<br>${last ? `last: ${last.blocks} block(s) ${Math.round(last.rttMs)} ms ${last.cold ? 'cold' : 'cached'} (worker ${Math.round(last.workerMs)} ms)` : ''}<br>frame p95 ${pct(fr, 0.95) ?? '-'} ms · look-ahead queue ${S.perf.idle?.maxQueue ?? 0} max${agentLine()}${mountainLine(c)}<br><span class="hash">world ${S.hash ?? '-'}</span>` : '';
  const worldLabel = $('worldLabel');
  const ports = S.T ? islandHarbors(S.seed).length : 0; const summary = (S.origins.length ? `Seed ${S.seed} · ${S.origins.map(o => label(o.dna)).join(' + ')}` : `Seed ${S.seed} · unknown world`) + (ports ? ` · ${ports} harbors` : '');
  if (worldLabel.textContent !== summary) worldLabel.textContent = worldLabel.title = summary;
  $('miniStats').textContent = c ? `${c.committed} blocks · ${c.parts} buildings` : '';
  const sc = computeWorldScore(S);
  const pill = $('scorePill');
  if (pill) {
    pill.textContent = `${sc.score.toLocaleString('en-US')} pts · ${sc.rank}`;
    pill.title = `Cities ${sc.cities}/12 · Blocks ${sc.blocks} · Bridges ${sc.bridges} · Crossovers ${sc.crossovers} · Green ${sc.greenPct}%`;
  }
  debugLayer.updateMetrics({ mountain: c?.mountain ?? S.T?.mountain ?? null, seed: S.seed, hash: S.hash, planned: c?.planned ?? 0, cached: c?.cached ?? 0, committed: c?.committed ?? 0, parts: c?.parts ?? 0, urbanTrees: S.urbanTrees.length, scatterVisible: G2.scatterStats?.visible ?? 0, agents: G2.agents ? `${G2.agents.stats().total}` : '0' });
  updateGuide();
}
function worldToScreen(x, z, y = null) { const v = { x, y: y ?? view.groundAt(x, z), z }; const p = new view.camera.position.constructor(v.x, v.y, v.z).project(view.camera); const r = view.canvas.getBoundingClientRect(); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height, visible: p.z < 1 }; }
// coastal harbors (core/terrain.js islandHarbors, drawn by render.js): one clickable label per harbor; click flies the
// camera to it. Render-only: harbors never feed the World or its hashes.
function harborLabels() {
  const hs = S.T ? islandHarbors(S.seed) : []; const box = stage.getBoundingClientRect();
  for (const h of hs) { let el = document.getElementById(`harbor-${h.id}`);
    if (!el) { el = document.createElement('div'); el.id = `harbor-${h.id}`; el.className = 'hlabel'; el.setAttribute('role', 'button'); el.tabIndex = 0; el.textContent = `Harbor #${h.id}`; const id = h.id;
      el.addEventListener('pointerdown', ev => ev.stopPropagation()); el.addEventListener('click', ev => { ev.stopPropagation(); focusHarbor(id); }); el.addEventListener('keydown', ev => { if (ev.key === 'Enter') focusHarbor(id); }); stage.append(el); }
    el.title = `Harbor #${h.id}: maritime outlet, pier, breakwater and beacon (cove depth ${Math.round(h.cove)} m). Click to fly there.`;
    const s = worldToScreen(h.x + h.nx * 90, h.z + h.nz * 90, 40); el.style.transform = `translate(${s.x - box.left}px, ${s.y - box.top}px)`; el.hidden = !s.visible || view.mode === 'explore' || !view.harbors.visible; }
  for (const el of stage.querySelectorAll('.hlabel')) if (!hs.some(h => `harbor-${h.id}` === el.id)) el.remove();
}
function focusHarbor(id) { const h = islandHarbors(S.seed).find(q => q.id === id); if (!h) return; view.setOrbit({ target: { x: h.x + h.nx * 60, z: h.z + h.nz * 60 }, yaw: Math.atan2(-h.nx, h.nz), pitch: -38 * DEG, dist: 520 }, 900); status(`Harbor #${h.id} · maritime outlet ${h.id} of ${islandHarbors(S.seed).length} · facing ${Math.round(((Math.atan2(h.nx, -h.nz) / DEG) + 360) % 360)} deg`); }
function labels() { for (const [i, o] of [...S.origins.entries()]) { let el = document.getElementById(`lab-${o.dna}`); if (!el) { el = document.createElement('div'); el.id = `lab-${o.dna}`; el.className = 'olabel'; el.textContent = label(o.dna); el.setAttribute('role', 'button'); el.tabIndex = 0; el.title = `${label(o.dna)}: city info`; const dna = o.dna; el.addEventListener('pointerdown', ev => ev.stopPropagation()); el.addEventListener('click', ev => { ev.stopPropagation(); inspectCity(dna); }); el.addEventListener('keydown', ev => { if (ev.key === 'Enter') inspectCity(dna); }); stage.append(el); } const s = worldToScreen(o.x, o.z, view.groundAt(o.x, o.z) + 100); el.style.transform = `translate(${s.x - stage.getBoundingClientRect().left}px, ${s.y - stage.getBoundingClientRect().top}px)`; el.hidden = !s.visible || view.mode === 'explore'; void i; } for (const el of stage.querySelectorAll('.olabel')) if (!S.origins.some(o => `lab-${o.dna}` === el.id)) el.remove(); }

// ---------- REBOOT-01-G2: behaviour-first agents, Debug Particle Layer, Class 06 scatter (render-only) ----------
// None of this feeds the World, its signatures or hashes: it reads committed roads / blocks the worker already sent.
const G2 = { gen: 0, agents: null, agentsOn: q.get('agents') !== '0', flowOn: false, flowStats: null, scatter: null, scatterStats: null, urban: new UrbanMask(WORLD), lastT: null, flowT: 0 };
// urban mask (core/mesh.js UrbanMask): committed plates and built road / canal / bridge ribbons (plus a verge) exclude scatter
function g2Apply(r, animate) {
  for (const b of r.blocks) G2.urban.plate(b.plate);
  for (const l of r.roadLines) G2.urban.road(l[0], l[1], l[2], l[3], l[5] ?? 8);
  updateScatter();
  const A = G2.agents; if (!A) return; A.addBlocks(r.blocks); const gen = G2.gen; const lines = r.roadLines;
  // agents enter a street once its construction animation has drawn it (~1.6 s after the commit)
  if (animate) setTimeout(() => { if (G2.gen === gen) A.addRoads(lines); }, 1600); else A.addRoads(lines);
  if (G2.flowOn) G2.flowT = 0; // rebuild the debug field on the next frame
}
// a site is hidden when any urban mask cell lies within its clearance radius (scatterVisible in core/mesh.js)
function updateScatter() {
  const sc = G2.scatter; if (!sc) return; const s = sc.sites; const idx = [];
  if (!sc.onIsland) { sc.onIsland = new Uint8Array(s.length / SCATTER_STRIDE); for (let i = 0; i < sc.onIsland.length; i++) { const x = s[i * SCATTER_STRIDE], z = s[i * SCATTER_STRIDE + 2]; sc.onIsland[i] = islandSignedDist(S.seed, x, z) >= 2 && Math.min(x, z, WORLD - x, WORLD - z) >= 240 * valueNoise(S.seed + 7919, x / 300, z / 300) && !islandHarbors(S.seed).some(h => Math.hypot(h.x - x, h.z - z) < 80) ? 1 : 0; } } // no rural scatter in the sea beyond the island coast; scatter exists only on the sheet, so it thins out along a noisy tree line instead of stopping on a straight x / z = 0 / WORLD edge
  for (let i = 0; i < s.length / SCATTER_STRIDE; i++) { if (!sc.onIsland[i]) continue; const b = i * SCATTER_STRIDE; const x = s[b], z = s[b + 2]; const di = Math.floor(x / DISC_M), dj = Math.floor(z / DISC_M); if (S.disc.a[dj * DISC_N + di] !== 1) continue;
    if (!scatterVisible(s, i, G2.urban)) continue; idx.push(i); }
  G2.scatterIdx = idx; let maxDeg = 0; for (const i of idx) maxDeg = Math.max(maxDeg, s[i * SCATTER_STRIDE + 9]);
  G2.scatterStats = { ...sc.stats, visible: idx.length, visibleMaxSlopeDeg: +maxDeg.toFixed(2), ...view.setScatter(s, idx) };
}
function setAgentsOn(on) { G2.agentsOn = on; const b = $('agentsBtn'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.tool-label').textContent = on ? 'Agents · on' : 'Agents'; if (!on) view.setAgents([], false); hud(); }
function setDebugFlow(on) { G2.flowOn = on; const b = $('flowBtn'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.tool-label').textContent = on ? 'Debug Flow · on' : 'Debug Flow'; $('flowLegend').hidden = !on; if (on) buildFlow(); else { view.setDebugFlow(null); G2.flowStats = null; } }
$('agentsBtn').addEventListener('click', () => setAgentsOn(!G2.agentsOn)); $('flowBtn').addEventListener('click', () => setDebugFlow(!G2.flowOn));
// MOUNTAIN-01 telemetry: highest summit, cliff-protected reserve (area and planned blocks) and terraced hillside blocks
function mountainLine(c) { const m = c?.mountain; if (!m || !m.massifs) return ''; return `<br>mountains: ${m.massifs} massif${m.massifs > 1 ? 's' : ''} · peak ${Math.round(m.peakM)} m · cliff reserve ${m.cliffHa} ha / ${m.cliffBlocks} blocks protected · terraced ${m.terracedCommitted} built of ${m.terraceBlocksPlanned} planned`; }
function agentLine() { if (!G2.agentsOn || !G2.agents) return ''; const t = G2.agents.stats(); if (!t.total) return '<br>agents: waiting for streets'; const s = t.states;
  return `<br>agents <b>${t.total}</b> (${t.pedestrian} ped · ${t.vehicle} veh · ${t.boat} boat) · commute ${s.commute} · gather ${s.gather} · wander ${s.wander} · canal ${s.canal} · yields ${t.yields} · step p95 ${t.stepMs.p95 ?? '-'} ms`; }
function g2Frame(now) {
  const dt = G2.lastT == null ? 0 : (now - G2.lastT) / 1000; G2.lastT = now;
  const sdt = simDt(Math.min(dt, 0.25)); TC.simTime += sdt; view.simClock = TC.simTime; // sim clock: agents, water, wind, Auto-Grow
  if (G2.agentsOn && G2.agents) { for (let r = sdt; r > 1e-6; r -= 0.1) G2.agents.step(Math.min(r, 0.1)); view.setAgents(G2.agents.agents, true); } // <= 0.1 s substeps (AgentSystem's own cap)
  view.setAgentVision(G2.agents?.agents ?? [], LAB.vision && G2.agentsOn && !!G2.agents, AGENTS.lookahead);
  view.wind.step(sdt);
  const m = S.macro; if (m.auto && sdt > 0) { m.auto.acc += sdt; if (m.auto.acc >= 0.35) { m.auto.acc = 0; if (!S.busy) wave(); } }
  if (G2.flowOn && G2.flowT === 0) buildFlow();
}

// ---------- PWB Lab: Shader & Visual Debug Lab, Performance HUD, wind particles, Agent Vision, time control ----------
// Everything here is presentation or simulation pacing of render-only layers: the World, its events, hashes and replay
// are never read for writing. Step advances exactly one fixed 1/60 s frame while paused.
const TC = { scale: 1, paused: false, steps: 0, simTime: 0, FIXED: 1 / 60 };
const LAB = { vision: q.get('vision') === '1', perfAt: 0, fpsT: [], dnaKey: '' };
function simDt(dtReal) { if (TC.paused) { if (TC.steps > 0) { TC.steps--; return TC.FIXED; } return 0; } return dtReal * TC.scale; }
const VIZ_LEGEND = {
  slope: [['#6aa962', '< 12° valley slope'], ['#f2b340', '12–28° terrace slope'], ['#cc2b29', '> 28° steep ground'], ['#5c0a14', '> 33° hatched: block peak and scatter limit']],
  hypsometric: [['#9ecce0', 'Sea'], ['#6eab70', '0 m'], ['#bdcf85', '20 m'], ['#e3c778', '75 m'], ['#c78f61', '125 m'], ['#d1dbe8', '180 m'], ['#fffdfa', '240 m'], ['#38332e', 'Contours 4 m / 20 m']],
  normals: [['#ff8080', '+X east'], ['#80ff80', '+Y up'], ['#8080ff', '+Z south']],
  wireframe: [['#5b6f8a', 'Mesh topology: terrain, skirt, plates, buildings']],
};
function setVizMode(name) {
  const mode = view.setVizMode(name); const sel = $('vizMode'); if (sel.value !== mode) sel.value = mode;
  const items = mode === 'dna' ? (S.origins.length ? S.origins.map(o => [getCityDNA(o.dna)?.cardColor ?? '#888', label(o.dna)]) : [['#c8c8c4', 'Found a city to see its DNA field']]) : VIZ_LEGEND[mode];
  const lg = $('vizLegend'); lg.hidden = !items; lg.replaceChildren(...(items ? legendItems(items) : []));
  return mode;
}
function legendItems(items, cls = '') { return items.map(([c, t]) => { const i = document.createElement('i'); i.style.setProperty('--zc', c); if (cls) i.className = cls; i.textContent = t; return i; }); }
function syncDnaField() { const key = S.origins.map(o => `${o.dna}:${o.x}:${o.z}`).join('|'); if (key === LAB.dnaKey) return; LAB.dnaKey = key;
  view.setDnaField(S.origins.map(o => ({ x: o.x, z: o.z, color: getCityDNA(o.dna)?.cardColor ?? '#888888' }))); if (view.viz.mode === 'dna') setVizMode('dna'); }
function setAtmosphere(on) { view.wind.on = on; const b = $('atmoBtn'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.tool-label').textContent = on ? 'Atmosphere · on' : 'Atmosphere'; return on; }
function updateWindBtn() { const ws = view.wind.windState(); const deg = Math.round(((ws.heading * 180 / Math.PI) % 360 + 360) % 360); $('windRotBtn').querySelector('.tool-label').textContent = `Wind ${deg}° · ${ws.speed.toFixed(1)}m/s`; updateWeatherLegend(); }
function updateWeatherLegend() {
  const el = $('weatherLegend'); if (!el) return;
  el.hidden = !view.wind.debugOn; if (el.hidden) return;
  const m = view.wind.mode, ws = view.wind.windState(), deg = Math.round(((ws.heading * 180 / Math.PI) % 360 + 360) % 360);
  const items = m === 'clear' ? [['#f2b838', `Wind ${deg}° (${ws.speed.toFixed(1)} m/s)`], ['#fff4b8', 'Solar incidence rays']]
    : m === 'breeze' ? [['#29c2ad', `Deflected breeze ${deg}° (${ws.speed.toFixed(1)} m/s)`], ['#8cd9ff', 'Cloud deck 500 m'], ['#59f2e0', 'Coast spray & alpine wisps']]
    : m === 'fog' ? [['#a6ccd9', `Onshore drift ${deg}° (${ws.speed.toFixed(1)} m/s)`], ['#d1e0eb', 'Inversion cap 260 m'], ['#eef5fa', 'Valley & coast fog basin']]
    : [['#388cf2', `Squall flow ${deg}° (${ws.speed.toFixed(1)} m/s)`], ['#59b8ff', 'Storm shadow & rain cones'], ['#ffd270', 'Lit city windows & streetlamps']];
  const head = document.createElement('b'); head.textContent = `Weather Debug · ${m.toUpperCase()}`;
  el.replaceChildren(head, ...legendItems(items));
}
function setWeather(mode) { const selected = view.wind.setMode(mode); $('weatherMode').value = selected; updateWindBtn(); return selected; }
function setWeatherDebug(on) { view.wind.setDebug(on); const b = $('weatherDebugBtn'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.tool-label').textContent = on ? 'Weather Debug · on' : 'Weather Debug'; updateWeatherLegend(); return on; }
function setWindHeading(deg, speed = null) { const st = view.wind.setWind(deg == null ? null : deg * Math.PI / 180, speed); updateWindBtn(); return st; }
function setAgentVision(on) { LAB.vision = on; const b = $('visionBtn'); b.setAttribute('aria-pressed', String(on)); b.querySelector('.tool-label').textContent = on ? 'Agent Vision · on' : 'Agent Vision'; $('visionLegend').hidden = !on; if (on && !G2.agentsOn) setAgentsOn(true); return on; }
function setTimeScale(s) { // 0 pauses; 0.25 / 1 / 4 run at that rate
  if (s === 0) TC.paused = true; else { TC.paused = false; TC.scale = s; }
  for (const b of document.querySelectorAll('#timeBar [data-ts]')) b.setAttribute('aria-pressed', String(TC.paused ? b.dataset.ts === '0' : Number(b.dataset.ts) === TC.scale && b.dataset.ts !== '0'));
  return timeControl();
}
function stepSim(n = 1) { if (!TC.paused) setTimeScale(0); TC.steps += n; return timeControl(); }
const timeControl = () => ({ paused: TC.paused, scale: TC.scale, effective: TC.paused ? 0 : TC.scale, simTime: +TC.simTime.toFixed(4), pendingSteps: TC.steps, fixedDt: TC.FIXED });
function perfStats() { const fr = view.frames.slice(-60).map(f => f[0]).filter(v => v > 0); const mean = fr.length ? fr.reduce((a, b) => a + b, 0) / fr.length : 0;
  return { fps: mean ? +(1000 / mean).toFixed(1) : 0, drawCalls: view.perf.calls, triangles: view.perf.triangles, lines: view.perf.lines, points: view.perf.points, agents: G2.agentsOn && G2.agents ? G2.agents.agents.length : 0, particles: view.wind.points.visible ? view.wind.active : 0, vision: view.visionCount ?? 0 }; }
function labTick(now) {
  syncDnaField(); if (now - LAB.perfAt < 250) return; LAB.perfAt = now; const p = perfStats(); const k = v => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : `${v}`);
  const text = `FPS ${p.fps.toFixed(0)} · Calls ${p.drawCalls} · Tris ${k(p.triangles)} · Agents ${p.agents} · Particles ${p.particles}`; const el = $('perfHud'); if (el.textContent !== text) el.textContent = text;
  if (LAB.vision) { const t = `${view.visionCount} in view · ${view.visionYield} yielding`; const vc = $('visionCount'); if (vc.textContent !== t) vc.textContent = t; }
}
$('vizMode').addEventListener('change', e => setVizMode(e.target.value));
$('weatherMode').addEventListener('change', e => setWeather(e.target.value));
$('atmoBtn').addEventListener('click', () => setAtmosphere(!view.wind.on)); $('weatherDebugBtn').addEventListener('click', () => setWeatherDebug(!view.wind.debugOn)); $('windRotBtn').addEventListener('click', () => { const cur = view.wind.windState().heading * 180 / Math.PI; setWindHeading((cur + 45) % 360); }); $('visionBtn').addEventListener('click', () => setAgentVision(!LAB.vision));
for (const b of document.querySelectorAll('#timeBar [data-ts]')) b.addEventListener('click', () => setTimeScale(Number(b.dataset.ts)));
$('stepBtn').addEventListener('click', () => stepSim(1));
{ const head = document.createElement('b'); head.textContent = 'Agent Vision · FSM'; const sep = document.createElement('b'); sep.textContent = 'Cone'; const out = document.createElement('output'); out.id = 'visionCount';
  $('visionLegend').replaceChildren(head, ...legendItems(['COMMUTE', 'PLAZA_GATHER', 'WANDER', 'CANAL_CRUISE'].map((t, i) => [VISION_HEX.fsm[i], t])), sep,
    ...legendItems(Object.entries({ clear: 'clear', follow: 'yield: follow', junction: 'yield: junction', bridge: 'yield: bridge' }).map(([k, t]) => [VISION_HEX.yield[k], t]), 'cone'), out); }
setAtmosphere(q.get('atmo') !== '0'); setWeather(q.get('weather') ?? 'breeze'); setAgentVision(LAB.vision); setTimeScale(1); setVizMode(VIZ_MODES[q.get('viz')] != null ? q.get('viz') : 'painterly');
Object.assign(window.__reboot, { setVizMode, vizMode: () => view.viz.mode, setAtmosphere, setWeather, setWeatherDebug, setWindHeading, wind: () => view.wind.stats(), setAgentVision, agentVision: () => ({ on: LAB.vision, drawn: view.visionCount ?? 0, yielding: view.visionYield ?? 0 }), setTimeScale, stepSim, timeControl, perf: perfStats });
// Field samples (stride 10: x, y0, z, dirx, dirz, length, y1, r, g, b). Three families, each a real spatial field:
//  1. terrain slope / drainage: downhill vector of the rendered surface on revealed land; amber-red where > 33 deg (the
//     Class 06 scatter limit), teal where gentle; length grows with slope
//  2. DNA influence gradient: gradient of the dominant city's normalised share (toward its core), strongest in blend
//     zones; tinted with that city's card colour
//  3. growth-frontier fitness pull: from 40 m outside each frontier block toward its centre, more particles where its
//     fitness under the current directive is higher (warm)
function buildFlow() {
  G2.flowT = performance.now(); if (!S.T) return; const t0 = performance.now(); const out = []; const st = { slope: 0, steep: 0, dna: 0, frontier: 0 };
  const known = (x, z) => { const i = Math.floor(x / DISC_M), j = Math.floor(z / DISC_M); return i >= 0 && j >= 0 && i < DISC_N && j < DISC_N && S.disc.a[j * DISC_N + i] === 1; };
  const gy = (x, z) => Math.max(view.groundAt(x, z), -0.35);
  const push = (x, z, dx, dz, len, rgb) => { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; out.push(x, gy(x, z), z, dx, dz, len, gy(x + dx * len, z + dz * len), ...rgb); };
  const STEP = 20; const hexC = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  for (let z = STEP / 2; z < WORLD; z += STEP) for (let x = STEP / 2; x < WORLD; x += STEP) {
    if (!known(x, z)) continue; const jx = x + ((x * 7 + z * 3) % 11) - 5, jz = z + ((x * 5 + z * 13) % 11) - 5;
    if (view.groundAt(jx, jz) > -0.2) { const [dx, dz, deg] = surfaceSlope(S.T, jx, jz); if (deg > 2) { const steep = deg > SCATTER.maxSlopeDeg; st.slope++; if (steep) st.steep++;
      push(jx, jz, dx, dz, 6 + Math.min(18, deg * 0.5), steep ? (deg > 45 ? [0.78, 0.18, 0.12] : [0.90, 0.52, 0.10]) : [0.13, 0.55, 0.52]); } }
    if (S.origins.length > 1 && (Math.round(x / STEP) + Math.round(z / STEP)) % 2 === 0) {
      const I = influenceAt(S.origins, x, z); const d = I.dominantDna; if (!d) continue; const e = 8; const sh = (px, pz) => influenceAt(S.origins, px, pz).shares[d] ?? 0;
      const gx = (sh(x + e, z) - sh(x - e, z)) / (2 * e), gz = (sh(x, z + e) - sh(x, z - e)) / (2 * e); const g = Math.hypot(gx, gz); if (g < 1e-4) continue;
      st.dna++; push(x + 3, z + 3, gx, gz, 10 + Math.min(30, g * 6000), hexC(getCityDNA(d).cardColor));
    }
  }
  const dir = S.macro.directive; for (const f of S.frontier) { const fit = f.fit?.[dir] ?? 50; const n = 1 + Math.round(fit / 25);
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + (f.key % 7); const sx = f.cx + Math.cos(a) * 40, sz = f.cz + Math.sin(a) * 40; st.frontier++; push(sx, sz, f.cx - sx, f.cz - sz, 36, [0.66, 0.40, 0.18]); } }
  view.setDebugFlow(new Float32Array(out)); G2.flowStats = { particles: out.length / 10, ...st, buildMs: +(performance.now() - t0).toFixed(1) };
}

// ---------- frame loop ----------
function resize() { const r = stage.getBoundingClientRect(); view.resize(r.width, r.height); }
new ResizeObserver(resize).observe(stage); resize();
function loop(now) {
  if (S.growth && !S.busy) { const g = S.growth; const moved = Math.hypot(g.p.x - g.lastP.x, g.p.z - g.lastP.z); if (performance.now() - g.last > 230 && (moved > 25 || performance.now() - g.last > 520)) { g.last = performance.now(); g.lastP = g.p; pulse(g.p); develop(g.p, 'guide'); } }
  g2Frame(now); view.frame(now, blocked, walkSurfaceAt); labTick(now); if (feedbackT != null) { S.perf.feedback.push(+(performance.now() - feedbackT).toFixed(1)); feedbackT = null; }
  mini.draw(S, view.footprint(), now); labels(); harborLabels(); cartoHud(); debugLayer.tick(now); if (S.drag?.kind === 'card' || S.drag?.kind === 'ghost') drawGhostsTipOnly();
  requestAnimationFrame(loop);
}
// Cartographic HUD: compass dial follows camera yaw, scale bar is measured on screen along the camera's right vector at
// the orbit target, and the readout names the hovered grid cell (A..R + 01..18) and its arc-minute lat / lon.
const CARTO_IDLE = `Island Archipelago · ${GRID_N}×${GRID_N}`; const SCALE_STEPS = [20, 50, 100, 200, 250, 500, 1000, 2000];
const carto = { rot: '', w: '', label: '' };
function cartoHud() {
  // SVG attribute rotation about the dial's own origin (the ring centre), not a CSS transform-origin: browser-invariant
  const rot = (-view.orbit.yaw * 180 / Math.PI).toFixed(1); if (rot !== carto.rot) { carto.rot = rot; $('compassDial').setAttribute('transform', `rotate(${rot})`); }
  const o = view.orbit.target, yaw = view.orbit.yaw; let w = '', text = '';
  if (view.mode !== 'explore') { const a = worldToScreen(o.x, o.z, o.y), b = worldToScreen(o.x + Math.cos(yaw) * 1000, o.z + Math.sin(yaw) * 1000, o.y); const ppm = Math.hypot(b.x - a.x, b.y - a.y) / 1000;
    const m = SCALE_STEPS.find(s => s * ppm >= 48) ?? SCALE_STEPS[SCALE_STEPS.length - 1]; w = `${Math.round(m * ppm)}px`; text = m >= 1000 ? `${m / 1000} km` : `${m} m`; }
  if (w !== carto.w) { carto.w = w; $('scaleBar').style.width = w || '0px'; $('scaleRow').hidden = !w; }
  if (text !== carto.label) { carto.label = text; $('scaleLabel').textContent = text; }
}
function cartoCoord(px, py) {
  const p = px == null ? null : view.ground(px, py); const gx = p ? Math.floor(p.x / GRID) : -1, gy = p ? Math.floor(p.z / GRID) : -1;
  const inside = gx >= 0 && gy >= 0 && gx < GRID_N && gy < GRID_N; const mm = v => String(Math.floor(v)).padStart(2, '0');
  const text = inside ? `GRID ${String.fromCharCode(65 + gx)}${gy + 1} · 45°${mm(GRID_N - p.z / GRID)}'N 12°${mm(p.x / GRID)}'E` : CARTO_IDLE;
  const out = $('coordOut'); if (out.textContent !== text) out.textContent = text;
}
view.canvas.addEventListener('pointermove', e => cartoCoord(e.clientX, e.clientY)); view.canvas.addEventListener('pointerleave', () => cartoCoord());
function drawGhostsTipOnly() { const tip = $('ghostTip'); const g = S.drag?.ghost; if (!g) return; const s = worldToScreen(g.x, g.z); tip.style.left = `${s.x + 16}px`; tip.style.top = `${s.y - 10}px`; }
requestAnimationFrame(loop); setInterval(hud, 1000);
$('renderer').textContent = ''; newWorld(S.seed).then(() => { $('renderer').textContent = view.rendererName(); });

// ---------- inspector: City Info (click a city label) and Plant Debug & Code (click any vegetation) ----------
// Read-only: it reads committed results the page already holds (S.urbanTrees, S.blocks, visible G2 scatter); never the World.
const INSPECT_M = 14; const INS = { kind: null, plant: null, drawer: false };
const SCATTER_NAME = ['Boulder', 'Shrub', 'Reed', 'Oak', 'Windmill', 'Pine', 'Birch', 'Blossom', 'Grass Tuft'];
const SCATTER_TREE = new Set([3, 5, 6, 7]);
// morphology bands as built by core/mesh.js addTree (urban) and render.js setScatter (wild); display text only
const MORPHO = {
  oak: 'Trunk to 42% h, 7-sided faceted rounded crown 30-100% h', plane: 'Trunk to 52% h, 8-sided clipped ellipsoid crown 46-98% h, always in a stone pit',
  cypress: 'Trunk to 12% h, 6-sided narrow flame spire 5-120% h', palm: 'Segmented leaning trunk, star of 7 fronds', willow: 'Trunk to 48% h, dome over two drooping skirts 44-100% h',
  umbrella: 'Trunk to 50% h on boughs, 9-sided flat spreading crown 55-80% h', maple: 'Trunk to 46% h, wide low cloud tier + rounded cap', pine: 'Trunk to 40% h, three cloud-pruned tiers',
  bamboo: '5-cane bamboo clump', 0: 'Squashed icosahedron, reach 0.75 m per unit scale', 1: 'Dodecahedron shrub, reach 0.95 m per unit scale', 2: '6 slender blades, 1.1-1.8 m tall',
  3: 'Forked oak: short trunk, two limbs, four crown lobes', 5: 'Straight trunk, three stacked evergreen cones', 6: 'Slim pale trunk, narrow crown', 7: 'Short trunk, rounded blossom crown', 8: '6 short blades',
};
const urbanTreeNear = (x, z) => S.urbanTrees.some(t => Math.hypot(t.x - x, t.z - z) <= Math.max(t.r + 2, 6));
function nearestPlant(x, z) {
  const c = [];
  for (const t of S.urbanTrees) { const d = Math.hypot(t.x - x, t.z - z); if (d <= INSPECT_M) c.push({ d, rank: 0, src: 'urban', t }); }
  const sc = G2.scatter; if (sc) for (const i of G2.scatterIdx ?? []) { const b = i * SCATTER_STRIDE, k = sc.sites[b + 3]; if (k === 4) continue; const d = Math.hypot(sc.sites[b] - x, sc.sites[b + 2] - z); if (d <= INSPECT_M) c.push({ d, rank: SCATTER_TREE.has(k) ? 1 : 2, src: 'scatter', i }); }
  if (!c.length) return null; const dMin = Math.min(...c.map(v => v.d));
  return c.filter(v => v.d <= dMin + 1).sort((a, b) => a.rank - b.rank || a.d - b.d)[0]; // ties within 1 m: urban tree > wild tree > shrub / reed / grass / rock
}
function plantRecord(hit) {
  const inf = (x, z) => { const f = influenceAt(S.origins, x, z); return { dna: f.dominantDna, share: f.shares?.[f.dominantDna] ?? 0 }; };
  if (hit.src === 'urban') {
    const t = hit.t; const sp = treeSpecies(t); const pit = t.pit || sp === 'plane' ? 1 : 0; const y = view.groundAt(t.x, t.z); const [r0, h0, rate] = PLANTING[t.style] ?? [];
    const lines = [AVENUE_TREES.has(t.style) && 'avenue sidewalk', STREET_TREES.has(t.style) && 'street sidewalk (roll < 0.72)'].filter(Boolean);
    return { src: 'urban', name: SPECIES_NAME[sp] ?? sp, category: 'Urban Street/Park Tree', x: t.x, y, z: t.z, slope: surfaceSlope(S.T, t.x, t.z)[2], r: t.r, h: t.h, pit, block: t.block, ...inf(t.x, t.z), planter: t.dna,
      morph: MORPHO[sp] ?? '-', verts: treeVertexCount(t),
      trace: [['Placement', 'core/blockGeometry.js → landscapePlanter() / canPlant()'], ['Rule', `PLANTING['${t.style}'] = [${r0}, ${h0}, ${rate}] (r m, h m, yard rate)`], ['Sidewalk', lines.length ? lines.join(' · ') : 'yards / parks only'],
        ['Clearance', 'insideWithClearance · segDist · pip · wetAt · tree spacing'], ['Species', `core/mesh.js → treeSpecies(): SPECIES_OF_STYLE['${t.style}'] = '${SPECIES_OF_STYLE[t.style] ?? 'oak'}'`],
        ['Vertices', `core/mesh.js → treeVertexCount() = ${treeVertexCount(t)}${pit ? ' (with pit)' : ''}`]] };
  }
  const s = G2.scatter.sites, b = hit.i * SCATTER_STRIDE, k = s[b + 3], sc = s[b + 4]; const x = s[b], z = s[b + 2];
  return { src: 'scatter', name: SCATTER_NAME[k], category: 'Class 06 Slope-Gated Scatter', x, y: s[b + 1], z, slope: s[b + 9], r: SCATTER_FOOT_M[k] * sc, h: null, scale: sc, kind: k, site: hit.i, ...inf(x, z),
    morph: MORPHO[k] ?? '-', verts: null,
    trace: [['Placement', 'core/mesh.js → scatterSites()'], ['Rule', `slope ≤ SCATTER.maxSlopeDeg (${SCATTER.maxSlopeDeg}°) · spacing ${SCATTER.spacingM} m jittered · kind ${k}`],
      ['Clearance', `core/mesh.js → scatterVisible(): SCATTER_CLEAR_M[${k}] + 2·scale = ${SCATTER_CLEAR_M[k]} + 2·${sc.toFixed(2)} = ${scatterClearM(s, b).toFixed(2)} m from urban mask`],
      ['Footprint', `SCATTER_FOOT_M[${k}] · scale = ${(SCATTER_FOOT_M[k] * sc).toFixed(2)} m`], ['Vertices', 'one merged geometry per kind, instanced (render.js → setScatter())']] };
}
const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rows = r => r.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
function openInspector(kind, html) { const el = $('inspector'); el.dataset.mode = kind; INS.kind = kind; $('inspectorBody').innerHTML = html; el.hidden = false; }
function closeInspector() { const el = $('inspector'); if (el) { el.hidden = true; el.dataset.mode = ''; } INS.kind = null; INS.plant = null; INS.drawer = false; view.setOverlay('inspect', null); }
$('inspectorClose').addEventListener('click', closeInspector);
function inspectPlantAt(x, z) {
  if (!S.ready) return null; const hit = nearestPlant(x, z); if (!hit) return null; const p = plantRecord(hit); INS.plant = p; INS.drawer = false;
  view.setOverlay('inspect', view.ring(p.x, p.z, Math.max(p.r, 1.2) + 1.2, '#8c4f22', 0.95, 32));
  const slopeOk = p.slope <= SCATTER.maxSlopeDeg;
  const metrics = [['Position', `(${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})`], ['Slope', `${p.slope.toFixed(1)}° ${slopeOk ? '≤' : '>'} ${SCATTER.maxSlopeDeg}° Class 06 limit`],
    ['Canopy r', `${p.r.toFixed(2)} m`], ['Height h', p.h != null ? `${p.h.toFixed(2)} m` : `scale ${p.scale.toFixed(2)}`], ['Nearest DNA', p.dna ? `${label(p.dna)} · share ${(p.share * 100).toFixed(0)}%` : '-'],
    ...(p.src === 'urban' ? [['Planted by', `${label(p.planter)} · block ${p.block}${p.pit ? ' · pit' : ''}`]] : [['Site', `#${p.site}`]])];
  openInspector('plant', `<div class="ins-plant-head"><button type="button" class="plant-tag" aria-expanded="false" data-src="${p.src}"><b>${esc(p.name)}</b><span>${esc(p.category)}</span></button></div>
    <h3>Debug Metrics</h3><dl class="ins-grid">${rows(metrics)}</dl>
    <h3>Code &amp; Rule Trace</h3><dl class="ins-grid code">${rows(p.trace)}</dl>
    <div class="plant-drawer" hidden><h3>Botanical &amp; Code Detail</h3><dl class="ins-grid">${rows([['Morphology', p.morph], ['Vertex budget', p.verts != null ? `${p.verts} vertices / tree` : 'instanced per kind'], ['Placement rule', p.trace[1][1]]])}</dl></div>`);
  const tag = $('inspectorBody').querySelector('.plant-tag');
  tag.addEventListener('click', () => { INS.drawer = !INS.drawer; tag.setAttribute('aria-expanded', String(INS.drawer)); const dr = $('inspectorBody').querySelector('.plant-drawer'); dr.hidden = !INS.drawer; if (INS.drawer) dr.scrollIntoView({ block: 'nearest' }); });
  return p;
}
function inspectCity(dna) {
  const o = S.origins.find(c => c.dna === dna); const d = getCityDNA(dna); if (!o || !d) return null; view.setOverlay('inspect', null);
  const blocks = S.blocks.filter(b => b.dna === dna); const parts = blocks.reduce((n, b) => n + (b.stats?.buildings ?? 0), 0); const trees = S.urbanTrees.filter(t => t.dna === dna).length;
  const family = FILTERS.find(f => f[0] !== 'all' && f[2](d))?.[1] ?? d.category;
  const info = { dna, name: d.name, family, gx: o.gx, gy: o.gy, blocks: blocks.length, parts, trees };
  openInspector('city', `<div class="ins-city-head"><span class="swatch" style="background:${d.cardColor}"></span><div><b>${esc(d.name)}</b><span>${esc(family)} family · cell (${o.gx}, ${o.gy})</span></div></div>
    <dl class="ins-stats"><div><dt>Blocks</dt><dd>${blocks.length}</dd></div><div><dt>Parts</dt><dd>${parts}</dd></div><div><dt>Urban trees</dt><dd>${trees}</dd></div></dl>
    <h3>City DNA Rules</h3>${specGrid(dna)}
    <div class="ins-acts"><button type="button" data-act="locate">Locate</button><button type="button" data-act="plan">2D Plan</button><button type="button" data-act="chunk">3D Chunk</button></div>`);
  $('inspectorBody').querySelectorAll('.ins-acts button').forEach(b => b.addEventListener('click', () => { const a = b.dataset.act; if (a === 'locate') flyToCity(dna); else flipCard(dna, a); }));
  return info;
}
window.__reboot.inspectPlantAt = inspectPlantAt; window.__reboot.inspectCity = inspectCity; window.__reboot.closeInspector = closeInspector; window.__reboot.inspector = () => ({ ...INS, open: !$('inspector').hidden }); window.__reboot.debugLayer = debugLayer; window.__reboot.score = () => computeWorldScore(S); window.__reboot.openAtlas = openAtlas;
