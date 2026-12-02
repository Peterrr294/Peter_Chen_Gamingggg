// LAB-01B · Which trips does the bridge serve?
// Read-only: draws the six recorded LAB-01A cities (exported unchanged by scripts/export-lab-01b.mjs) and the 60 recorded
// LAB-01A.1 routes. Nothing is generated here. scenario.js (HYBRID) is imported only to re-check the loaded data:
// geometryHash(render) must equal LAB-01A, and landRoute(render, anchors) must equal the recorded route.
import { geometryHash, landRoute } from '../hybrid-dual-mobility/scenario.js';
import LAB from './data/lab.json';
import WATER from './data/water.json';

const SCEN = import.meta.glob('./data/scenario-*.json', { import: 'default' });
const $ = id => document.getElementById(id);
const r1 = v => Math.round(v * 10) / 10;
const fmt = v => (v == null ? '–' : v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// ---------- registered entities (all from lab.json = LAB-01A1-OD-DATASET.json) ----------
const NORTH = ['N-W', 'N-C', 'N-E']; const SOUTH = ['S-W', 'S-C', 'S-E'];
const THIRD = { W: 'West', C: 'Centre', E: 'East' };
const nameOf = k => (k.startsWith('H-') ? (k === 'H-O' ? 'Historical O' : 'Historical D') : `${k[0] === 'N' ? 'North' : 'South'} · ${THIRD[k[2]]}`);
const CROSS = { X0: 'No added crossing', P1: 'P1', P2: 'P2' };
const PROG = { S0: 'Procedural', S1: 'Mixed Use (as F)' };
const TOL = { absM: 10, rel: 0.1 }; // LAB-01A1-OD-PROTOCOL section 4 (registered)
const pairOf = id => LAB.pairs.find(p => p.id === id);
const route = (crossing, program, pairId) => LAB.routes[`${crossing}-${program}`][pairId];
// P1 versus P2 for a pair, by the registered convention; plus "neither added crossing used" where both routes avoid C2
function category(pair) {
  const a = pair.networkM.P1; const b = pair.networkM.P2;
  if (!pair.usesC2.P1 && !pair.usesC2.P2) return { key: 'unused', label: 'Neither added crossing used' };
  const d = Math.abs(a - b); const lo = Math.min(a, b);
  if (d >= TOL.absM && d >= TOL.rel * lo) return a < b ? { key: 'p1', label: 'P1 shorter' } : { key: 'p2', label: 'P2 shorter' };
  return { key: 'same', label: 'No meaningful difference' };
}

// ---------- state ----------
const state = { north: null, south: null, historical: false, crossing: 'X0', program: 'S1', showAll: true, showChanges: true, viewed: new Set(), pairsViewed: new Set(), stepDone: [false, false, false, false] };
const cities = new Map(); const hashOk = new Map(); const timing = { load: {}, draw: [], select: [] };
const pairId = () => (state.historical ? 'H' : state.north && state.south ? `${state.north}>${state.south}` : null);
const sid = () => `${state.crossing}-${state.program}`;

async function city(id) {
  if (cities.has(id)) return cities.get(id);
  const t0 = performance.now(); const data = await SCEN[`./data/scenario-${id}.json`]();
  const h = geometryHash(data.render); hashOk.set(id, h === LAB.scenarios[id].geometryHash && h === data.geometryHash);
  cities.set(id, data); timing.load[id] = Math.round(performance.now() - t0); return data;
}

// ---------- view transform: world (x right, z down = south) -> screen ----------
const canvas = $('map'); const ctx = canvas.getContext('2d');
const view = { s: 2, ox: 1840, oz: 1150, w: 0, h: 0, dpr: 1 };
const toScreen = p => ({ x: (p.x - view.ox) * view.s, y: (p.z - view.oz) * view.s });
const toWorld = q => ({ x: q.x / view.s + view.ox, z: q.y / view.s + view.oz });
function fit(b) { const pad = 40; view.s = Math.min((view.w - 2 * pad) / (b.maxX - b.minX), (view.h - 2 * pad - 60) / (b.maxZ - b.minZ)); view.ox = (b.minX + b.maxX) / 2 - view.w / 2 / view.s; view.oz = (b.minZ + b.maxZ) / 2 - (view.h - 30) / 2 / view.s; draw(); }
const CORRIDOR = { minX: 1845, maxX: 2105, minZ: 1150, maxZ: 1280 };
const STUDY = { minX: LAB.window.minX, maxX: LAB.window.maxX, minZ: LAB.window.minZ, maxZ: LAB.window.maxZ };
function resize() { const r = canvas.getBoundingClientRect(); view.dpr = window.devicePixelRatio || 1; view.w = r.width; view.h = r.height; canvas.width = Math.round(r.width * view.dpr); canvas.height = Math.round(r.height * view.dpr); }

// ---------- drawing primitives ----------
function path(pts, close = false) { ctx.beginPath(); pts.forEach((p, i) => { const s = toScreen(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }); if (close) ctx.closePath(); }
function line(pts, color, width, dash = null, alpha = 1) { ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash); path(pts); ctx.stroke(); ctx.restore(); }
function label(text, p, { color = css('--ink'), dx = 0, dy = 0, align = 'center', bold = false, bg = true } = {}) {
  const s = toScreen(p); ctx.save(); ctx.font = `${bold ? 600 : 400} 12px system-ui, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width; const x = s.x + dx; const y = s.y + dy; const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  if (bg) { ctx.fillStyle = 'rgba(251,250,248,.9)'; ctx.fillRect(x0 - 3, y - 8, w + 6, 16); }
  ctx.fillStyle = color; ctx.fillText(text, x, y); ctx.restore();
}
const drawn = { routes: {}, anchors: {}, c2: null, changes: [] }; // what the last frame drew (exposed for verification)

function drawCity(data) {
  const R = data.render; const s = view.s;
  // water: the HYBRID worker's applied regions (phi_total incl. K1)
  ctx.fillStyle = css('--water'); ctx.beginPath(); for (const poly of WATER.water.polys) poly.forEach((q, i) => { const p = toScreen(q); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }); ctx.fill();
  ctx.strokeStyle = css('--waterline'); ctx.lineWidth = 0.8; ctx.beginPath(); for (const [a, b] of WATER.water.segments) { const p = toScreen(a); const q = toScreen(b); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); } ctx.stroke();
  // lots and programmed lots
  ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(34,37,43,.14)'; for (const p of R.parcels) { path(p.polygon, true); ctx.stroke(); }
  for (const o of R.openSpaces ?? []) { path(o.polygon, true); ctx.fillStyle = 'rgba(111,174,124,.55)'; ctx.fill(); }
  for (const p of R.parcels) if (p.program === 'M') { path(p.polygon, true); ctx.fillStyle = 'rgba(142,91,176,.16)'; ctx.fill(); }
  // buildings (footprints, lighter when low)
  for (const b of R.buildings) { path(b.polygon, true); const t = Math.min(1, b.height / 80); ctx.fillStyle = b.program === 'M' ? `rgba(142,91,176,${0.45 + 0.35 * t})` : `rgba(110,114,124,${0.35 + 0.4 * t})`; ctx.fill(); }
  // roads and bridges (generated edges, unchanged)
  const roads = R.edges.filter(e => e.kind === 'road'); const decks = R.edges.filter(e => e.kind === 'bridgeCandidate');
  for (const e of roads) line(e.points, css('--roadcase'), Math.max(2, e.width * s) + 1.5);
  for (const e of roads) line(e.points, css('--road'), Math.max(1.2, e.width * s));
  for (const e of decks) line(e.points, '#5c6068', Math.max(3, e.width * s) + 2);
  for (const e of decks) line(e.points, '#ffffff', Math.max(1.5, e.width * s - 1));
}
function drawPrograms() {
  for (const lot of LAB.programLots) { if (lot.bank === 'south' && state.program === 'S0') continue; path(lot.polygon, true); ctx.save(); ctx.strokeStyle = lot.program === 'W' ? css('--commons') : css('--mixed'); ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.restore(); }
}
function drawCrossings() {
  for (const k of ['P1', 'P2']) {
    const c2 = LAB.scenarios[`${k}-S0`].c2; const deck = [c2.deck.a, c2.deck.b]; const col = css(k === 'P1' ? '--p1' : '--p2');
    if (state.crossing === k) { line(deck, col, Math.max(6, 10 * view.s)); drawn.c2 = { crossing: k, deck: c2.deck }; }
    else line(deck, col, Math.max(4, 8 * view.s), [5, 4], 0.55);
    const mid = { x: (c2.deck.a.x + c2.deck.b.x) / 2, z: (c2.deck.a.z + c2.deck.b.z) / 2 };
  }
  if (state.crossing === 'X0') drawn.c2 = null;
}
function drawDeckLabels() {
  for (const k of ['P1', 'P2']) {
    const d = LAB.scenarios[`${k}-S0`].c2.deck; const col = css(k === 'P1' ? '--p1' : '--p2'); const at = { x: Math.max(d.a.x, d.b.x), z: (d.a.z + d.b.z) / 2 };
    label(state.crossing === k ? `${k} · built` : `${k} site`, at, { color: col, dx: Math.max(10, 8 * view.s), align: 'left', bold: state.crossing === k });
  }
}
function drawChanges() {
  drawn.changes = []; if (!state.showChanges || state.crossing === 'X0') return;
  const ch = LAB.changes[`${state.crossing}vsX0-${state.program}`]; const col = css('--change');
  for (const p of ch.addedPieces) { line(p.points, col, 3, null, 0.6); drawn.changes.push({ kind: p.kind, n: p.points.length }); }
  for (const m of [...ch.lots.meaningful, ...ch.buildings.meaningful]) {
    path(m.before, true); ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.restore();
    path(m.after, true); ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); drawn.changes.push({ kind: 'polygon', at: m.centroid });
  }
}
function drawRoutes() {
  drawn.routes = {}; const id = pairId(); if (!id) return;
  const order = ['X0', 'P1', 'P2'].filter(k => k !== state.crossing).concat(state.crossing);
  for (const k of order) {
    const rr = route(k, state.program, id); if (!rr.reachable) continue; const sel = k === state.crossing; if (!sel && !state.showAll) continue;
    const col = css(k === 'X0' ? '--x0' : k === 'P1' ? '--p1' : '--p2');
    if (sel) { line(rr.points, '#ffffff', 9); line(rr.points, col, 5); } else { line(rr.points, '#ffffff', 5.5, null, 0.8); line(rr.points, col, 3, k === 'X0' ? [7, 5] : [9, 4]); }
    drawn.routes[k] = { selected: sel, points: rr.points };
  }
}
function drawAnchors() {
  drawn.anchors = {}; const pid = pairId(); const sel = pid ? (pid === 'H' ? ['H-O', 'H-D'] : [state.north, state.south]) : [];
  const keys = [...NORTH, ...SOUTH, 'H-O', 'H-D'];
  for (const k of keys) {
    const a = LAB.anchors[k]; const s = toScreen(a); const on = sel.includes(k); const hist = k.startsWith('H-');
    if (hist && !state.historical) { ctx.save(); ctx.fillStyle = 'rgba(34,37,43,.35)'; ctx.beginPath(); ctx.moveTo(s.x, s.y - 5); ctx.lineTo(s.x + 5, s.y); ctx.lineTo(s.x, s.y + 5); ctx.lineTo(s.x - 5, s.y); ctx.closePath(); ctx.fill(); ctx.restore(); continue; }
    if (on) {
      const sn = a.perScenario[sid()]; const q = toScreen(sn.point);
      ctx.save(); ctx.strokeStyle = css('--ink'); ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2; ctx.fillRect(q.x - 4, q.y - 4, 8, 8); ctx.strokeRect(q.x - 4, q.y - 4, 8, 8);
      if (sn.offsetM > 0) label(`access ${fmt(sn.offsetM)} m`, { x: (a.x + sn.point.x) / 2, z: (a.z + sn.point.z) / 2 }, { dx: 8, align: 'left', color: css('--muted') });
      drawn.anchors[k] = { fixed: { x: a.x, z: a.z }, snapped: sn.point, offsetM: sn.offsetM };
    }
    ctx.save(); ctx.beginPath(); ctx.arc(s.x, s.y, on ? 8 : 6, 0, Math.PI * 2); ctx.fillStyle = on ? css('--ink') : '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = css('--ink'); ctx.stroke(); ctx.restore();
    label(hist ? (k === 'H-O' ? 'Historical O' : 'Historical D') : nameOf(k), a, { dy: k[0] === 'N' || k === 'H-O' ? -18 : 18, bold: on });
  }
}
function drawScale() {
  const m = [10, 20, 50, 100, 200].find(v => v * view.s >= 70) ?? 200; const x = view.w - 20 - m * view.s; const y = view.h - 22;
  ctx.save(); ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + m * view.s, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.moveTo(x + m * view.s, y - 4); ctx.lineTo(x + m * view.s, y + 4); ctx.stroke();
  ctx.font = '11px system-ui'; ctx.fillStyle = css('--ink'); ctx.textAlign = 'center'; ctx.fillText(`${m} m · north up`, x + (m * view.s) / 2, y - 8); ctx.restore();
}
function draw() {
  if (!view.w) return; const t0 = performance.now();
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0); ctx.fillStyle = css('--land'); ctx.fillRect(0, 0, view.w, view.h);
  const data = cities.get(sid()); if (data) drawCity(data);
  drawPrograms(); drawChanges(); drawCrossings(); drawRoutes(); drawAnchors(); drawDeckLabels(); drawScale();
  timing.draw.push(Math.round((performance.now() - t0) * 10) / 10); if (timing.draw.length > 50) timing.draw.shift();
}

// ---------- panels ----------
function buttons(el, items, onPick, isOn) { el.replaceChildren(...items.map(([k, text]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = text; b.setAttribute('aria-pressed', String(isOn(k))); b.addEventListener('click', () => onPick(k)); return b; })); }
function renderControls() {
  buttons($('northBtns'), NORTH.map(k => [k, THIRD[k[2]]]), k => select({ north: k, historical: false }), k => !state.historical && state.north === k);
  buttons($('southBtns'), SOUTH.map(k => [k, THIRD[k[2]]]), k => select({ south: k, historical: false }), k => !state.historical && state.south === k);
  buttons($('crossBtns'), Object.entries({ X0: 'None', P1: 'P1', P2: 'P2' }), k => select({ crossing: k }), k => state.crossing === k);
  buttons($('progBtns'), Object.entries(PROG), k => select({ program: k }), k => state.program === k);
  $('histBtn').setAttribute('aria-pressed', String(state.historical));
}
function renderMatrix() {
  const m = $('matrix'); const cells = [el('div', 'hd', 'north ↓ · south →')];
  for (const s of SOUTH) cells.push(el('div', 'hd', THIRD[s[2]]));
  for (const n of NORTH) {
    cells.push(el('div', 'hd rh', THIRD[n[2]]));
    for (const s of SOUTH) {
      const p = pairOf(`${n}>${s}`); const c = category(p); const d = r1(p.networkM.P1 - p.networkM.P2);
      const b = document.createElement('button'); b.type = 'button'; b.className = `c-${c.key}`; b.dataset.pair = p.id; b.dataset.cat = c.key; b.dataset.diff = String(d);
      b.innerHTML = `<b>${c.key === 'unused' ? 'neither added crossing used' : c.key === 'same' ? 'no meaningful difference' : `${c.label} by ${fmt(Math.abs(d))} m`}</b>P1 − P2 = ${d > 0 ? '+' : ''}${fmt(d)} m`;
      b.title = `${nameOf(n)} → ${nameOf(s)}: P1 ${fmt(p.networkM.P1)} m, P2 ${fmt(p.networkM.P2)} m, no added crossing ${fmt(p.networkM.X0)} m`;
      b.setAttribute('aria-pressed', String(!state.historical && pairId() === p.id)); b.addEventListener('click', () => select({ north: n, south: s, historical: false }));
      cells.push(b);
    }
  }
  m.replaceChildren(...cells);
  $('matrixNote').innerHTML = 'Value = P1 route − P2 route (network metres; negative: P1 shorter). An advantage is shown only when the difference is ≥ 10 m <em>and</em> ≥ 10 % of the shorter route (registered protocol, LAB-01A.1 §4). Dashed: neither P1 nor P2 is on the shortest route. Program-independent: identical for both south-bank programs.';
}
function el(tag, cls, text) { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; }
const ptDist = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const L2 = dx * dx + dz * dz; const t = L2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)) : 0; return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z); };
function renderTrip() {
  const id = pairId(); const box = $('trip');
  if (!id) { $('tripTitle').textContent = 'Selected trip'; box.innerHTML = '<p class="hint">Choose one point on each bank (buttons on the left, the points on the map, or a cell above).</p>'; return; }
  const p = pairOf(id); const o = LAB.anchors[p.origin]; const d = LAB.anchors[p.destination];
  $('tripTitle').textContent = id === 'H' ? 'Historical reference pair (not one of the nine)' : `${nameOf(p.origin)} → ${nameOf(p.destination)}`;
  const rows = ['X0', 'P1', 'P2'].map(k => { const rr = route(k, state.program, id); const eff = rr.reachable && k !== 'X0' ? r1(rr.networkM - route('X0', state.program, id).networkM) : null; const col = css(k === 'X0' ? '--x0' : k === 'P1' ? '--p1' : '--p2');
    return `<tr data-k="${k}" class="${k === state.crossing ? 'sel' : ''}"><td><span class="sw" style="background:${col}"></span>${CROSS[k]}</td><td data-f="net">${rr.reachable ? fmt(rr.networkM) : 'unreachable'}</td><td data-f="eff">${eff == null ? '–' : `${eff > 0 ? '+' : ''}${fmt(eff)}`}</td><td data-f="c2">${k === 'X0' ? '–' : rr.bridgesUsed.includes('C2') ? 'yes' : 'no'}</td><td data-f="conn">${rr.reachable ? 'connected' : 'no route'}</td></tr>`; }).join('');
  const so = o.perScenario[sid()]; const sd = d.perScenario[sid()]; const c = id === 'H' ? null : category(p);
  const dist = k => { const c2 = LAB.scenarios[`${k}-S0`].c2.deck; return r1(ptDist({ x: (c2.a.x + c2.b.x) / 2, z: (c2.a.z + c2.b.z) / 2 }, o, d)); };
  box.innerHTML = `
    <table class="rt"><thead><tr><th>Crossing</th><th>Network m</th><th>vs none</th><th>Uses C2</th><th>Route</th></tr></thead><tbody>${rows}</tbody></table>
    <dl class="kv">
      <dt>Origin</dt><dd data-f="o">${nameOf(p.origin)} (${o.x}, ${o.z}) → road (${so.point.x}, ${so.point.z}), access ${fmt(so.offsetM)} m</dd>
      <dt>Destination</dt><dd data-f="d">${nameOf(p.destination)} (${d.x}, ${d.z}) → road (${sd.point.x}, ${sd.point.z}), access ${fmt(sd.offsetM)} m</dd>
      <dt>Straight line</dt><dd>${fmt(p.straightM)} m between the fixed points</dd>
      <dt>New deck to trip line</dt><dd data-f="dist">P1 ${fmt(dist('P1'))} m · P2 ${fmt(dist('P2'))} m <span class="muted">(descriptive: deck centre to the straight O–D line)</span></dd>
    </dl>
    <p class="hint">Network distance runs between the two road access points; the access distances are reported separately and are not walking time. Access points are identical in all six cities.</p>
    <div class="reading" data-f="reading">${reading(p, c, dist)}</div>`;
  box.querySelectorAll('tr[data-k]').forEach(tr => tr.addEventListener('click', () => select({ crossing: tr.dataset.k })));
}
function reading(p, c, dist) {
  const N = p.networkM; const used = k => route(k, state.program, p.id).bridgesUsed; const x0b = used('X0');
  const around = x0b.length ? `over existing bridge${x0b.length > 1 ? 's' : ''} (${x0b.join(', ')})` : 'around K1 without any bridge';
  if (p.id === 'H') return `This is the pair used before LAB-01A.1, at x = 2030, between the two new decks (P1 ${fmt(dist('P1'))} m, P2 ${fmt(dist('P2'))} m from its line). Both crossings shorten it from ${fmt(N.X0)} m to ${fmt(N.P1)} / ${fmt(N.P2)} m, a difference of ${fmt(Math.abs(N.P1 - N.P2))} m. On its own this pair suggests the bridges are equivalent; the nine trips show they are not.`;
  if (c.key === 'unused') return `Neither added crossing is on the shortest route for this trip. All three routes are ${fmt(N.X0)} m and go ${around}. Building P1 or P2 changes nothing for this trip in this model.`;
  const best = c.key === 'p1' ? 'P1' : c.key === 'p2' ? 'P2' : null; const other = best === 'P1' ? 'P2' : 'P1';
  const onlyOne = ['P1', 'P2'].filter(k => !p.usesC2[k]);
  const base = `Without an added crossing the trip is ${fmt(N.X0)} m (${around}).`;
  if (!best) return `${base} P1 gives ${fmt(N.P1)} m, P2 ${fmt(N.P2)} m: a difference of ${fmt(Math.abs(N.P1 - N.P2))} m, below the registered tolerance.${onlyOne.length ? ` ${onlyOne.join(' and ')} is not on its shortest route.` : ''}`;
  return `${base} ${best} shortens it to ${fmt(N[best])} m; with ${other} it is ${fmt(N[other])} m${p.usesC2[other] ? '' : ` (${other} is not on the shortest route)`}. ${best}'s deck lies ${fmt(dist(best))} m from the straight line between the two points, ${other}'s ${fmt(dist(other))} m: on the map, compare where each route has to travel along the quay to reach its crossing.`;
}
function renderGeom() {
  const box = $('geom');
  if (state.crossing === 'X0') { box.innerHTML = `<p class="hint">This is the baseline city (${PROG[state.program]} south bank). Select P1 or P2 to see what building it changes, measured against this city.</p>`; return; }
  const ch = LAB.changes[`${state.crossing}vsX0-${state.program}`]; const m = ch.lots.meaningful; const b = ch.buildings.meaningful;
  const lotTxt = m.length ? m.map(x => `lot at (${x.centroid.x}, ${x.centroid.z}), ${x.areaM2} m², ${x.vertexCount[0]} → ${x.vertexCount[1]} vertices, ${x.areaChangeM2 > 0 ? '+' : ''}${x.areaChangeM2} m²`).join('; ') : 'none';
  const bTxt = b.length ? `${b.length} (footprints shifted ≤ 1 m, heights unchanged: ${b.map(x => `${r1(x.heightM[0])} m`).join(', ')})` : 'none';
  box.innerHTML = `<dl class="kv" data-f="geom">
    <dt>Baseline</dt><dd>No added crossing, ${PROG[state.program]} south bank (same program)</dd>
    <dt>Lots meaningfully changed</dt><dd data-f="lots">${m.length + ch.lots.removed.length + ch.lots.added.length}: ${lotTxt}</dd>
    <dt>Buildings meaningfully changed</dt><dd data-f="blds">${bTxt}</dd>
    <dt>Programmed K1 land affected</dt><dd data-f="prog">${ch.programLotOverlapM2} m² (the 8 south-bank lot polygons are unchanged)</dd>
    <dt>Added road / deck</dt><dd data-f="infra">${ch.infrastructure.roadM.added.cell} m road · ${ch.infrastructure.bridgeDeckM.added.cell} m deck</dd>
    <dt>Lots identical</dt><dd>${ch.lots.identical.toLocaleString('en-US')} (≤ 0.05 m); ${ch.lots.idOnly} of them only received a new parcel id, which is not a geometric change</dd>
  </dl><p class="hint">Tolerances (LAB-01A.1 §5): identical ≤ 0.05 m; negligible ≤ 0.25 m and &lt; 1 m²; meaningful otherwise (or a vertex-count change). Magenta on the map: dashed = before, solid = after.</p>`;
}
function renderFindings() {
  const nine = LAB.pairs.filter(p => !p.historical); const by = k => nine.filter(p => category(p).key === k);
  const list = ps => ps.map(p => `${nameOf(p.origin).replace(' · ', ' ')} → ${nameOf(p.destination).replace(' · ', ' ')}`).join('; ');
  const H = pairOf('H');
  $('findingsBody').innerHTML = `<ul class="tight">
    <li><b>P1 shorter</b> for ${by('p1').length} trip(s): ${list(by('p1'))}.</li>
    <li><b>P2 shorter</b> for ${by('p2').length} trip(s): ${list(by('p2'))}.</li>
    <li><b>No meaningful difference</b> for ${by('same').length} trip(s): ${list(by('same'))}.</li>
    <li><b>Neither added crossing used</b> for ${by('unused').length} trip(s): ${list(by('unused'))}. These trips pass K1 at its inland end.</li>
    <li>The historical pair alone shows ${fmt(Math.abs(H.networkM.P1 - H.networkM.P2))} m between P1 and P2; it sits between both decks and cannot characterise the corridor.</li>
    <li>The south-bank program changes no route: all 30 trip × crossing distances and polylines are identical under both programs (${Object.values(LAB.programInvariant).every(Boolean) ? 'verified' : 'NOT verified'}).</li>
  </ul><p class="hint">Statements about this procedural model only (seed 6202, one site, road-network distance between registered points). Not walking time, use, equity or real-world transport benefit. No bridge is preferred overall.</p>`;
}
function renderSteps() {
  const done = state.stepDone; const active = done.findIndex(d => !d);
  document.querySelectorAll('#steps li').forEach((li, i) => { li.classList.toggle('done', done[i]); li.classList.toggle('active', i === (active < 0 ? 3 : active)); });
  const prompt = !pairId() ? 'Choose one point on the north bank and one on the south bank: buttons on the left, the circles on the map, or a cell of the matrix.'
    : !done[1] ? 'Now compare the bridges: switch between None, P1 and P2 and watch the route.'
      : !done[2] ? 'Inspect the routes: where does each one cross K1, and how far does it travel along the quay?'
        : !done[3] ? 'Change destinations: does the same bridge serve another trip as well?' : '';
  $('prompt').textContent = prompt;
}
function renderLegend() {
  $('legend').innerHTML = `<span><i style="border-color:${css('--x0')}" class="dash"></i>route, no added crossing</span><span><i style="border-color:${css('--p1')}"></i>route with P1</span><span><i style="border-color:${css('--p2')}"></i>route with P2</span><span><i class="box" style="border-color:${css('--change')}"></i>geometric change</span><span><i class="box" style="border-color:${css('--commons')}"></i>Commons lot</span><span><i class="box" style="border-color:${css('--mixed')}"></i>Mixed Use lot</span><span>● fixed point · ▫ road access</span>`;
}

// ---------- data check: the loaded geometry and the selected route recomputed with HYBRID's own functions ----------
const lastCheck = { hash: null, route: null };
function check() {
  const id = pairId(); const data = cities.get(sid()); if (!data) return;
  lastCheck.hash = { scenario: sid(), ok: hashOk.get(sid()) };
  if (id) {
    const p = pairOf(id); const access = [{ id: 'O', x: LAB.anchors[p.origin].x, z: LAB.anchors[p.origin].z }, { id: 'D', x: LAB.anchors[p.destination].x, z: LAB.anchors[p.destination].z }];
    const t0 = performance.now(); const rt = landRoute(data.render, access); const rec = route(state.crossing, state.program, id);
    lastCheck.route = { pair: id, scenario: sid(), ok: rt.reachable === rec.reachable && rt.networkM === rec.networkM && JSON.stringify(rt.points) === JSON.stringify(rec.points) && JSON.stringify(rt.bridgesUsed) === JSON.stringify(rec.bridgesUsed), ms: Math.round(performance.now() - t0) };
  } else lastCheck.route = null;
  $('dataCheck').textContent = `Data check (${sid()}): geometry hash ${lastCheck.hash.ok ? '= LAB-01A ✓' : '≠ LAB-01A ✗'}` + (lastCheck.route ? ` · route recomputed in the browser with HYBRID landRoute ${lastCheck.route.ok ? '= recorded ✓' : '≠ recorded ✗'} (${lastCheck.route.ms} ms)` : '') + ' · sources: LAB-01A matrix, LAB-01A.1 O/D dataset.';
}

// ---------- selection ----------
async function select(patch) {
  const t0 = performance.now();
  Object.assign(state, patch); if (patch.historical) { state.north = null; state.south = null; }
  const id = pairId();
  if (id) { state.stepDone[0] = true; if (state.lastPair !== id) { if (state.stepDone[2]) state.stepDone[3] = true; state.pairsViewed.add(id); state.lastPair = id; state.viewed = new Set(); } state.viewed.add(state.crossing); if (state.viewed.size >= 2) state.stepDone[1] = true; if (state.viewed.size >= 3) state.stepDone[2] = true; }
  if (!cities.has(sid())) { $('loading').classList.add('on'); await city(sid()); $('loading').classList.remove('on'); }
  renderControls(); renderMatrix(); renderTrip(); renderGeom(); renderSteps(); draw(); check();
  timing.select.push(Math.round(performance.now() - t0)); if (timing.select.length > 100) timing.select.shift();
}

// ---------- map interaction: drag to pan, wheel to zoom, click a point to choose it ----------
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { x: e.offsetX, y: e.offsetY, ox: view.ox, oz: view.oz, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!drag) return; const dx = e.offsetX - drag.x; const dy = e.offsetY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 3) { drag.moved = true; canvas.classList.add('dragging'); } if (drag.moved) { view.ox = drag.ox - dx / view.s; view.oz = drag.oz - dy / view.s; draw(); } });
canvas.addEventListener('pointerup', e => {
  canvas.classList.remove('dragging'); const d = drag; drag = null; if (!d || d.moved) return;
  const hit = [...NORTH, ...SOUTH, 'H-O', 'H-D'].map(k => ({ k, s: toScreen(LAB.anchors[k]) })).map(h => ({ ...h, d: Math.hypot(h.s.x - e.offsetX, h.s.y - e.offsetY) })).filter(h => h.d <= 14).sort((a, b) => a.d - b.d)[0];
  if (!hit) return; if (hit.k.startsWith('H-')) select({ historical: true }); else if (hit.k[0] === 'N') select({ north: hit.k, historical: false }); else select({ south: hit.k, historical: false });
});
canvas.addEventListener('wheel', e => { e.preventDefault(); const w = toWorld({ x: e.offsetX, y: e.offsetY }); view.s = Math.min(40, Math.max(0.3, view.s * Math.exp(-e.deltaY * 0.0015))); view.ox = w.x - e.offsetX / view.s; view.oz = w.z - e.offsetY / view.s; draw(); }, { passive: false });
$('fitCorridor').addEventListener('click', () => fit(CORRIDOR)); $('fitStudy').addEventListener('click', () => fit(STUDY));
$('histBtn').addEventListener('click', () => select({ historical: true }));
$('showAll').addEventListener('change', e => { state.showAll = e.target.checked; draw(); });
$('showChanges').addEventListener('change', e => { state.showChanges = e.target.checked; draw(); });
new ResizeObserver(() => { const first = !view.w; resize(); if (first) fit(CORRIDOR); else draw(); }).observe(canvas);

// ---------- start ----------
window.__lab = { state, view, toScreen, toWorld, drawn, lastCheck, timing, hashOk, LAB, category, select, ready: false, loadedScenarios: () => [...cities.keys()], city: id => cities.get(id), fit: () => fit(CORRIDOR) };
(async () => {
  renderLegend(); renderFindings(); resize(); fit(CORRIDOR);
  await select({});
  window.__lab.ready = true;
  // prefetch the other five recorded cities so switching never waits (no generation: static data only)
  for (const id of Object.keys(LAB.scenarios)) await city(id);
  window.__lab.prefetched = true;
})();
