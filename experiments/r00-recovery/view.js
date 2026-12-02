import { runComparison } from './compare.js';

// A City of Cities — R00 comparison page. Every drawing comes from runComparison() (legacy chain and P-Series engine).
window.__r00 = { ready: false, error: null };
const q = new URLSearchParams(location.search); const W = 640; const DPR = 2; const HALF = 512;
const $ = s => document.querySelector(s);
const ROAD = { primary: '#22262a', secondary: '#4a4f55', lane: '#6b6f74', canal: '#2f6fa8', bridge: '#b3261e' };

function canvasFor(title, cap) { const el = document.createElement('section'); el.innerHTML = `<h2>${title}</h2>`; const cv = document.createElement('canvas'); cv.width = W * DPR; cv.height = W * DPR; const ctx = cv.getContext('2d'); ctx.scale(DPR, DPR); el.appendChild(cv); const p = document.createElement('p'); p.className = 'cap'; p.textContent = cap; el.appendChild(p); $('#panels').appendChild(el); return ctx; }
function base(ctx, env, c) {
  const s = W / (2 * HALF); const X = p => (p.x - c.x + HALF) * s; const Y = p => (p.z - c.z + HALF) * s; const n = 128; const st = (2 * HALF) / n;
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) { const x = c.x - HALF + (i + 0.5) * st; const z = c.z - HALF + (j + 0.5) * st; const p = env.point(x, z); if (p.water) ctx.fillStyle = '#9eb5c2'; else { const t = Math.max(0, Math.min(1, (p.elevation - 10) / 110)); ctx.fillStyle = `rgb(${Math.round(236 - 70 * t)},${Math.round(232 - 60 * t)},${Math.round(214 - 70 * t)})`; } ctx.fillRect(i * st * s, j * st * s, st * s + 0.6, st * s + 0.6); }
  return { X, Y, s };
}
function road(ctx, f, env, pts, color, width) { // centreline, then red where the ground grade over 10 m exceeds 8 %
  ctx.lineCap = 'round'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.2, width * f.s); ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.stroke();
  for (let i = 1; i < pts.length; i += 1) { const a = pts[i - 1]; const b = pts[i]; const L = Math.hypot(b.x - a.x, b.z - a.z); for (let d = 0; d + 10 <= L; d += 5) { const p = { x: a.x + ((b.x - a.x) * d) / L, z: a.z + ((b.z - a.z) * d) / L }; const r = { x: a.x + ((b.x - a.x) * (d + 10)) / L, z: a.z + ((b.z - a.z) * (d + 10)) / L }; if (Math.abs(env.elevation(r.x, r.z) - env.elevation(p.x, p.z)) / 10 > 0.08) { ctx.strokeStyle = '#d0021b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.X(p), f.Y(p)); ctx.lineTo(f.X(r), f.Y(r)); ctx.stroke(); } } }
}
const fmt = m => `roads ${m.roadKm} km in the window · entropy ${m.entropy} · orthogonal ${m.orthogonal} · max grade ${m.maxGrade} · above 8 % ${Math.round(m.shareAbove8pct * 1000) / 10} % of length · widths ${m.widths.join(' / ')} m`;
function render(seed) {
  $('#panels').innerHTML = ''; const R = runComparison(seed); window.__r00.data = R;
  for (const k of R.cases) {
    if (!k.centre) { canvasFor(`${k.city} · legacy`, k.note); canvasFor(`${k.city} · P-Series`, k.note); continue; }
    const L = k.legacyRun; const env = L.env;
    { const ctx = canvasFor(`${k.city} · legacy ${k.legacyDna} (${k.legacy.strategy} strategy)`, `Actual result, legacy chain on the P-Series terrain · centre (${k.centre.x}, ${k.centre.z})${k.centre.waterShare ? ` · water ${Math.round(k.centre.waterShare * 100)} %` : ''}\n${fmt(k.legacy)}\ncomponents ${k.legacy.components} · blocks ${k.legacy.blocks} · parcels ${k.legacy.parcels} · buildings ${k.legacy.buildings}`); const f = base(ctx, env, k.centre);
      ctx.fillStyle = 'rgba(70,64,56,0.55)'; for (const b of L.city.buildings.buildings) { const pg = b.footprint.polygon; ctx.beginPath(); pg.forEach((p, i) => (i ? ctx.lineTo(f.X(p), f.Y(p)) : ctx.moveTo(f.X(p), f.Y(p)))); ctx.closePath(); ctx.fill(); }
      for (const e of L.city.network.edges) road(ctx, f, env, e.points, ROAD[e.roadClass] ?? ROAD[e.kind] ?? '#22262a', e.kind === 'canal' ? e.width ?? 10 : 1.5); }
    { const ctx = canvasFor(`${k.city} · P-Series ${k.profile ?? 'none'}`, k.pseries ? `Actual result, P-Series profile ${k.profile} (Hypothesis), 40 decisions, same origin · same window\n${fmt(k.pseries)}\nblocks ${k.pseries.blocks} · parcels ${k.pseries.parcels} · buildings Pending (P02-01a)` : k.note); const f = base(ctx, env, k.centre);
      if (k.pseriesRun) { const { city, parcels } = k.pseriesRun; ctx.fillStyle = 'rgba(150,130,96,0.45)'; for (const p of parcels.parcels) { ctx.beginPath(); p.parcelPolygon.forEach((v, i) => (i ? ctx.lineTo(f.X(v), f.Y(v)) : ctx.moveTo(f.X(v), f.Y(v)))); ctx.closePath(); ctx.fill(); } for (const e of city.edges) road(ctx, f, env, [city.nodes[e.from], city.nodes[e.to]], e.order === 0 ? ROAD.primary : ROAD.secondary, 1.5); }
      else { ctx.fillStyle = 'rgba(252,252,251,0.85)'; ctx.fillRect(0, W / 2 - 34, W, 68); ctx.fillStyle = '#52514e'; ctx.font = '14px Segoe UI, Arial'; ctx.fillText('No Venice profile in the P-Series (canals, quays and bridges', 20, W / 2 - 6); ctx.fillText('cannot be expressed by straight road segments). Left blank on purpose.', 20, W / 2 + 14); } }
  }
}
try { const seed = Number(q.get('seed') ?? 6202); $('#seed').value = String(seed); render(seed); $('#seed').onchange = ev => { render(Number(ev.target.value)); }; $('#status').textContent = 'done'; window.__r00.ready = true; }
catch (error) { window.__r00.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }
