import { PARAMS, signatures, simulate } from './roadGrowth.js';
import { gradeAudit, morphology } from './metrics.js';

// A City of Cities — P00b-02a matrix page. Every network and every number is computed here from the same code as the
// Node sweep (scripts/run-p00b-parameter-sweep.mjs); the page compares its signatures with the Node record.
window.__p00bm = { ready: false, error: null };
const SEEDS = [6201, 6202, 6203]; const BUDGET = 40; const NAMES = ['low', 'medium', 'high'];
const level = (k, share) => { const p = PARAMS[k]; return Math.round((p.min + share * (p.max - p.min)) * 100) / 100; };
const LP = [0.1, 0.5, 0.9].map(s => level('directionalPersistence', s)); const LB = [0.1, 0.5, 0.9].map(s => level('branchingTendency', s));
const SEED_STYLE = { 6201: { color: '#2a78d6', shape: 'circle' }, 6202: { color: '#eb6834', shape: 'square' }, 6203: { color: '#1baf7a', shape: 'triangle' } };
const REASON_ORDER = ['grade', 'crossing', 'junction', 'clearance', 'water', 'join', 'duplicate'];
const SLOTS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const runs = [];
for (const seed of SEEDS) for (const [pi, P] of LP.entries()) for (const [bi, B] of LB.entries()) {
  const city = simulate({ worldSeed: seed, directionalPersistence: P, branchingTendency: B }, BUDGET);
  runs.push({ id: `${seed}-P${NAMES[pi]}-B${NAMES[bi]}`, seed, pi, bi, P, B, city, m: morphology(city), g: gradeAudit(city), sig: signatures(city) });
}

// ---------- boards ----------
const CELL = 400; const LEFT = 92; const TOP = 64; const GAP = 14; const TXT = 74;
function terrainImage(env, ext, px) {
  const img = new ImageData(px, px); const h = new Float32Array(px * px); const wet = new Uint8Array(px * px); const step = ext.size / px;
  for (let j = 0; j < px; j += 1) for (let i = 0; i < px; i += 1) { const p = env.point(ext.x0 + (i + 0.5) * step, ext.z0 + (j + 0.5) * step); h[j * px + i] = p.elevation; wet[j * px + i] = p.water ? 1 : 0; }
  for (let j = 0; j < px; j += 1) for (let i = 0; i < px; i += 1) {
    const k = j * px + i; const dx = (h[j * px + Math.min(px - 1, i + 1)] - h[j * px + Math.max(0, i - 1)]) / (2 * step); const dz = (h[Math.min(px - 1, j + 1) * px + i] - h[Math.max(0, j - 1) * px + i]) / (2 * step);
    const shade = Math.max(0, Math.min(1, 0.82 - 1.6 * (dx * 0.6 + dz * 0.8) / Math.sqrt(1 + dx * dx + dz * dz)));
    const t = Math.max(0, Math.min(1, h[k] / 160));
    const [r, g, b] = wet[k] ? [158, 181, 194] : [218 + 12 * t, 214 + 4 * t, 196 - 14 * t].map(v => v * (0.78 + 0.28 * shade));
    img.data.set([r, g, b, 255], k * 4);
  }
  return img;
}
function drawBoard(seed) {
  const list = runs.filter(r => r.seed === seed);
  const pts = list.flatMap(r => r.city.nodes); const xs = pts.map(p => p.x); const zs = pts.map(p => p.z);
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 500;
  const ext = { x0: (Math.min(...xs) + Math.max(...xs)) / 2 - size / 2, z0: (Math.min(...zs) + Math.max(...zs)) / 2 - size / 2, size };
  const W = LEFT + 3 * CELL + 2 * GAP + 16; const H = TOP + 3 * (CELL + TXT) + 2 * GAP + 40; const dpr = 2;
  const el = $(`#board-${seed}`); const origin = list[0].city.origin.site;
  el.innerHTML = `<h2>Board ${'ABC'[SEEDS.indexOf(seed)]} — seed ${seed}</h2><p class="sub">Same world frame in all nine cells: ${Math.round(size)} m square, top orthographic view, north up. Origin (${origin.x}, ${origin.z}) by the same rule in every cell. Fixed: max grade ${list[0].city.params.maxGrade * 100} %, terrain sensitivity ${list[0].city.params.terrainSensitivity}, segment ${list[0].city.params.segmentLengthM} m, ${BUDGET} growth decisions.</p>`;
  const cv = document.createElement('canvas'); cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; el.appendChild(cv);
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.fillStyle = '#fcfcfb'; ctx.fillRect(0, 0, W, H);
  const off = document.createElement('canvas'); const px = 320; off.width = px; off.height = px; off.getContext('2d').putImageData(terrainImage(list[0].city.env, ext, px), 0, 0);
  ctx.fillStyle = '#0b0b0b'; ctx.font = '600 13px Segoe UI, Arial'; ctx.textAlign = 'center';
  ctx.fillText('Branching tendency →', LEFT + (3 * CELL + 2 * GAP) / 2, 18);
  LB.forEach((b, i) => { ctx.font = '12px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.fillText(`${NAMES[i]} · ${b}`, LEFT + i * (CELL + GAP) + CELL / 2, 40); });
  ctx.save(); ctx.translate(20, TOP + (3 * (CELL + TXT) + 2 * GAP) / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = '#0b0b0b'; ctx.font = '600 13px Segoe UI, Arial'; ctx.fillText('Directional persistence →', 0, 0); ctx.restore();
  for (const r of list) {
    const x = LEFT + r.bi * (CELL + GAP); const y = TOP + (2 - r.pi) * (CELL + TXT + GAP); // high persistence on top
    if (r.bi === 0) { ctx.save(); ctx.translate(48, y + CELL / 2); ctx.rotate(-Math.PI / 2); ctx.fillStyle = '#52514e'; ctx.font = '12px Segoe UI, Arial'; ctx.textAlign = 'center'; ctx.fillText(`${NAMES[r.pi]} · ${r.P}`, 0, 0); ctx.restore(); }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(off, x, y, CELL, CELL); ctx.strokeStyle = '#d6d2c8'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);
    const X = p => x + ((p.x - ext.x0) / ext.size) * CELL; const Y = p => y + ((p.z - ext.z0) / ext.size) * CELL;
    ctx.strokeStyle = '#0b0b0b'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    for (const e of r.city.edges) { const a = r.city.nodes[e.from]; const b = r.city.nodes[e.to]; ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke(); }
    const o = r.city.nodes[r.city.rootNodeId]; ctx.fillStyle = '#c2187a'; ctx.fillRect(X(o) - 4.5, Y(o) - 4.5, 9, 9);
    const m = r.m; ctx.textAlign = 'left'; ctx.fillStyle = '#0b0b0b'; ctx.font = '600 12px Segoe UI, Arial';
    ctx.fillText(`P ${r.P} · B ${r.B}`, x, y + CELL + 15);
    ctx.font = '12px Segoe UI, Arial'; ctx.fillStyle = '#52514e';
    ctx.fillText(`${m.growth.committed} roads from ${m.growth.decisions} decisions · ${(m.growth.lengthM / 1000).toFixed(2)} km`, x, y + CELL + 31);
    ctx.fillText(`junctions ${m.junctions.junctions} (${m.junctions.junctionsPerKm}/km) · cycle rank ${m.cycles.cycleRank}`, x, y + CELL + 47);
    ctx.fillText(`root-reachable ${r.city.rootNodeId !== null ? '1' : '—'}${r.city.status === 'stalled' ? ` · stalled at ${r.city.step}` : ''} · orth. coherence ${m.directional.orthogonalCoherence}`, x, y + CELL + 63);
  }
  // Scale bar and legend.
  const by = H - 22; const bar = (1000 / ext.size) * CELL; ctx.fillStyle = '#0b0b0b'; ctx.fillRect(LEFT, by, bar, 3); ctx.font = '12px Segoe UI, Arial'; ctx.fillStyle = '#52514e'; ctx.textAlign = 'left'; ctx.fillText('1 km', LEFT + bar + 6, by + 5);
  ctx.fillStyle = '#c2187a'; ctx.fillRect(LEFT + bar + 60, by - 3, 9, 9); ctx.fillStyle = '#52514e'; ctx.fillText('city root (origin)', LEFT + bar + 74, by + 5);
  ctx.strokeStyle = '#0b0b0b'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(LEFT + bar + 200, by + 1); ctx.lineTo(LEFT + bar + 226, by + 1); ctx.stroke(); ctx.fillText('committed road (centreline)', LEFT + bar + 232, by + 5);
  ctx.fillStyle = 'rgb(158,181,194)'; ctx.fillRect(LEFT + bar + 420, by - 3, 14, 9); ctx.fillStyle = '#52514e'; ctx.fillText('water', LEFT + bar + 440, by + 5);
}

// ---------- charts (SVG; one axis each; seeds = 3 categorical slots + shapes + direct labels) ----------
function shape(kind, x, y, color, title) {
  const t = `<title>${esc(title)}</title>`;
  if (kind === 'square') return `<rect x="${x - 4.5}" y="${y - 4.5}" width="9" height="9" rx="1" fill="${color}" stroke="#fcfcfb" stroke-width="2">${t}</rect>`;
  if (kind === 'triangle') return `<path d="M${x},${y - 6} L${x + 5.5},${y + 4} L${x - 5.5},${y + 4} Z" fill="${color}" stroke="#fcfcfb" stroke-width="2">${t}</path>`;
  return `<circle cx="${x}" cy="${y}" r="5" fill="${color}" stroke="#fcfcfb" stroke-width="2">${t}</circle>`;
}
// Round an axis maximum up to 1, 2, 2.5 or 5 × 10^k; push direct labels apart (≥ 13 px) so they never overlap.
function niceMax(v) { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= v * 1.05); }
function dodge(ys) { const order = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]); for (let k = 1; k < order.length; k += 1) if (order[k][0] - order[k - 1][0] < 13) order[k][0] = order[k - 1][0] + 13; const out = []; for (const [y, i] of order) out[i] = y; return out; }
function axisChart({ title, xLabels, xTitle, yTitle, series, yMin = 0, yMax, format = v => v }) {
  const W = 460; const H = 262; const L = 50; const R = 70; const T = 52; const B = 44;
  const all = series.flatMap(s => s.values); const hi = yMax ?? niceMax(Math.max(...all) || 1);
  const X = i => L + (xLabels.length === 1 ? 0.5 : i / (xLabels.length - 1)) * (W - L - R); const Y = v => T + (1 - (v - yMin) / (hi - yMin)) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(t => yMin + t * (hi - yMin));
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}"><text class="ttl" x="0" y="16">${esc(title)}</text>`;
  s += ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#e1e0d9"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${format(+t.toFixed(2))}</text>`).join('');
  s += xLabels.map((l, i) => `<text x="${X(i)}" y="${H - B + 16}" text-anchor="middle">${esc(l)}</text>`).join('') + `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(xTitle)}</text><text x="0" y="${T - 16}">${esc(yTitle)}</text>`;
  const labelY = dodge(series.map(se => Y(se.values.at(-1))));
  for (const [si, se] of series.entries()) {
    s += `<path d="${se.values.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' ')}" fill="none" stroke="${se.color}" stroke-width="2"/>`;
    s += se.values.map((v, i) => shape(se.shape, X(i), Y(v), se.color, `seed ${se.name}, ${xLabels[i]}: ${format(v)}`)).join('');
    s += `<text x="${X(se.values.length - 1) + 9}" y="${labelY[si] + 4}" style="fill:#0b0b0b">${esc(se.name)}</text>`;
  }
  return `${s}</svg>`;
}
function stackedBars({ title, groups, keys, values }) {
  const W = 940; const H = 290; const L = 50; const T = 34; const B = 64; const R = 10; const n = groups.length; const bw = (W - L - R) / n - 14;
  const totals = groups.map((_, i) => keys.reduce((s, k) => s + values[i][k], 0)); const hi = Math.max(...totals) * 1.08;
  const Y = v => T + (1 - v / hi) * (H - T - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}"><text class="ttl" x="${L}" y="18">${esc(title)}</text>`;
  s += [0, 0.5, 1].map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t * hi)}" y2="${Y(t * hi)}" stroke="#e1e0d9"/><text x="${L - 6}" y="${Y(t * hi) + 4}" text-anchor="end">${Math.round(t * hi)}</text>`).join('');
  groups.forEach((g, i) => {
    const x = L + i * ((W - L - R) / n) + 7; let acc = 0;
    keys.forEach((k, ki) => { const v = values[i][k]; if (!v) return; const y1 = Y(acc + v); const h = Y(acc) - y1; acc += v; s += `<rect x="${x}" y="${y1}" width="${bw}" height="${Math.max(0, h - 2)}" fill="${SLOTS[ki]}"><title>${esc(`${g}: ${k} ${v}`)}</title></rect>`; });
    s += `<text x="${x + bw / 2}" y="${H - B + 16}" text-anchor="middle">${esc(g.split(' · ')[0])}</text><text x="${x + bw / 2}" y="${H - B + 30}" text-anchor="middle">${esc(g.split(' · ')[1])}</text>`;
  });
  s += keys.map((k, ki) => `<rect x="${L + ki * 120}" y="${H - 16}" width="12" height="10" fill="${SLOTS[ki]}"/><text x="${L + ki * 120 + 17}" y="${H - 7}">${k}</text>`).join('');
  return `${s}</svg>`;
}
function drawCharts() {
  const get = (seed, pi, bi) => runs.find(r => r.seed === seed && r.pi === pi && r.bi === bi);
  const seriesOf = (fn, vary) => SEEDS.map(seed => ({ name: String(seed), ...SEED_STYLE[seed], values: [0, 1, 2].map(i => fn(vary === 'P' ? get(seed, i, 1) : get(seed, 1, i))) }));
  const combos = []; for (const pi of [0, 1, 2]) for (const bi of [0, 1, 2]) combos.push({ pi, bi, label: `P ${LP[pi]} · B ${LB[bi]}` });
  const comboSeries = fn => SEEDS.map(seed => ({ name: String(seed), ...SEED_STYLE[seed], values: combos.map(c => fn(get(seed, c.pi, c.bi))) }));
  const pLabels = LP.map((v, i) => `${NAMES[i]} ${v}`); const bLabels = LB.map((v, i) => `${NAMES[i]} ${v}`);
  const charts = [
    ['1a', axisChart({ title: 'Persistence vs tip direction change', xLabels: pLabels, xTitle: `directional persistence (branching ${LB[1]})`, yTitle: 'mean change at tips, °', series: seriesOf(r => r.m.directional.parentChildChangeDeg.tip, 'P') }), 'Mean angle between a road tip and the road that continued it.'],
    ['1b', axisChart({ title: 'Persistence vs orthogonal coherence', xLabels: pLabels, xTitle: `directional persistence (branching ${LB[1]})`, yTitle: 'coherence (0–1)', series: seriesOf(r => r.m.directional.orthogonalCoherence, 'P'), yMax: 1 }), 'Length-weighted |mean of e^(4iθ)|: 1 = all roads on one orthogonal pair of axes, 0 = no common axis pair.'],
    ['2', axisChart({ title: 'Branching vs junction density', xLabels: bLabels, xTitle: `branching tendency (persistence ${LP[1]})`, yTitle: 'junctions per km', series: seriesOf(r => r.m.junctions.junctionsPerKm, 'B') }), 'Graph nodes with three or more roads, per km of road.'],
    ['3', axisChart({ title: 'Parameter combination vs cycle rank', xLabels: combos.map(c => `${NAMES[c.pi][0].toUpperCase()}${NAMES[c.bi][0].toUpperCase()}`), xTitle: 'persistence / branching level (L, M, H)', yTitle: 'cycle rank E − V + C', series: comboSeries(r => r.m.cycles.cycleRank) }), 'Independent cycles of the road graph; 0 is a tree. First letter: persistence; second: branching.'],
    ['4', axisChart({ title: 'Parameter combination vs growth success', xLabels: combos.map(c => `${NAMES[c.pi][0].toUpperCase()}${NAMES[c.bi][0].toUpperCase()}`), xTitle: 'persistence / branching level (L, M, H)', yTitle: 'accepted road length, km', series: comboSeries(r => +(r.m.growth.lengthM / 1000).toFixed(2)) }), `Acceptance rate (committed / decisions) is 1.0 in ${runs.filter(r => r.m.growth.acceptanceRate === 1).length} of 27 runs${runs.some(r => r.city.status === 'stalled') ? `; stalled: ${runs.filter(r => r.city.status === 'stalled').map(r => `${r.id} at decision ${r.city.step} (${r.city.fronts.length} front left)`).join(', ')}` : ''}. Length also differs because loop joins are shorter than full segments.`],
  ];
  const keys = REASON_ORDER.filter(k => runs.some(r => r.m.growth.rejections[k]));
  const groups = combos.map(c => c.label); const values = combos.map(c => Object.fromEntries(keys.map(k => [k, SEEDS.reduce((s, seed) => s + (get(seed, c.pi, c.bi).m.growth.rejections[k] ?? 0), 0)])));
  const table = `<details><summary>Table view: all 27 runs</summary><table><thead><tr><th>run</th><th>roads</th><th>km</th><th>junctions/km</th><th>dead ends</th><th>cycle rank</th><th>orth. coh.</th><th>axial coh.</th><th>entropy</th><th>tip change °</th><th>fronts</th><th>max grade</th><th>signature</th></tr></thead><tbody>${runs.map(r => `<tr><td>${r.id}</td><td>${r.m.growth.committed}</td><td>${(r.m.growth.lengthM / 1000).toFixed(2)}</td><td>${r.m.junctions.junctionsPerKm}</td><td>${r.m.junctions.deadEnds}</td><td>${r.m.cycles.cycleRank}</td><td>${r.m.directional.orthogonalCoherence}</td><td>${r.m.directional.axialCoherence}</td><td>${r.m.directional.angularEntropy}</td><td>${r.m.directional.parentChildChangeDeg.tip}</td><td>${r.m.growth.activeFronts}</td><td>${(r.m.environment.maxGrade * 100).toFixed(1)} %</td><td>${r.sig.history}</td></tr>`).join('')}</tbody></table></details>`;
  $('#charts').innerHTML = `<h2>Metrics from the 27 runs</h2><p style="color:#52514e;font-size:12px;margin:0 0 8px">Three seeds only: an exploratory sample, not a general law. Hover a mark for its value. Seeds: 6201 blue circle, 6202 orange square, 6203 aqua triangle.</p><div class="chartgrid">${charts.map(([id, svg, cap]) => `<figure id="chart-${id}">${svg}<figcaption>${esc(cap)}</figcaption></figure>`).join('')}</div><figure id="chart-5" style="margin-top:14px">${stackedBars({ title: 'Rejected candidates by reason and parameter combination (three seeds summed)', groups, keys, values })}<figcaption>Every candidate the evaluator refused, by refusal type.</figcaption></figure>${table}`;
}

try {
  SEEDS.forEach(drawBoard); drawCharts();
  let node = null; try { const res = await fetch('./evidence/parameter-sweep.json', { cache: 'no-store' }); if (res.ok) node = await res.json(); } catch { node = null; }
  const compare = node ? runs.map(r => { const n = node.runs.find(x => x.id === r.id); return { id: r.id, same: !!n && JSON.stringify(n.signatures) === JSON.stringify(r.sig), node: n?.signatures ?? null, page: r.sig }; }) : null;
  window.__p00bm.compare = compare;
  window.__p00bm.runs = runs.map(r => ({ id: r.id, sig: r.sig, committed: r.m.growth.committed, cycleRank: r.m.cycles.cycleRank, gradeViolations: r.g.violations }));
  $('#status').textContent = `27 runs · ${compare ? `${compare.filter(c => c.same).length} of 27 equal to the Node record` : 'Node record not found'}`;
  window.__p00bm.ready = true;
} catch (error) { window.__p00bm.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }
