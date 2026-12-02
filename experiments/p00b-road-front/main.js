import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { DEFAULT_PARAMS, PARAMS, RULES, cityStats, replayGraph, signatures, simulate } from './roadGrowth.js';
import { ENV } from './environment.js';
import { cycleClosedBy, pathTo, shortestPaths } from './intersections.js';
import { planarFaces } from '../p01-road-to-plot/blockContract.js';

// A City of Cities — P00b-01 viewer. Everything drawn comes from the simulation run on this page: the timeline replays
// the real growth history, candidates are the evaluated records of that step. Debug lines have a fixed screen width;
// they mark road centrelines and never change a road.
window.__p00b = { ready: false, error: null };
const query = new URLSearchParams(location.search);
const KEYS = { worldSeed: 'seed', maxGrade: 'grade', directionalPersistence: 'persistence', terrainSensitivity: 'sensitivity', branchingTendency: 'branching', segmentLengthM: 'length' };
const params = Object.fromEntries(Object.entries(DEFAULT_PARAMS).map(([k, v]) => [k, query.has(KEYS[k]) ? Number(query.get(KEYS[k])) : v]));
const MAX_STEPS = Number(query.get('steps') ?? 30);
// P00b-02b junction mode (?junctions=1): valid intersections are built, and the timeline has eight states, drawn with the
// base phases (MAP) plus the edge split and the cycle a commit closed. Without it, the viewer is the P00b-01 / 02a one.
const JMODE = query.get('junctions') === '1';
const PHASES = JMODE ? ['Existing network', 'Growth front', 'Candidate intersection', 'Junction feasibility', 'Edge split', 'New road commit', 'Network cycle analysis', 'Updated fronts'] : ['Existing road', 'Candidates', 'Environment evaluation', 'Selection', 'Commit', 'Updated fronts'];
const MAP = JMODE ? [0, 1, 1, 2, 3, 5, 5, 5, 6] : [0, 1, 2, 3, 4, 5, 6];
const VIEWS = { terrain: 'Terrain view', network: 'Road network view', evaluation: 'Candidate evaluation view', history: 'Growth history view', topology: 'Network topology', cycles: 'Cycle highlight' };
const COLOR = { road: 0x22262a, selected: 0xff8a00, rejected: 0xd8342c, feasible: 0x4f7f8f, neutral: 0x8a8f94, front: 0xc2187a, root: 0x111111, storage: 0x9a958a };
const $ = s => document.querySelector(s);
const ui = { step: Number(query.get('step') ?? 0), phase: Number(query.get('phase') ?? (JMODE ? 8 : 6)), view: VIEWS[query.get('view')] ? query.get('view') : 'evaluation', playing: false, pick: null };

const canvas = $('#canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe9e6de);
const camera = new THREE.PerspectiveCamera(40, 1, 5, 60000);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = false;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-3000, 5000, -2000); scene.add(sun);
const groups = Object.fromEntries(['terrain', 'storage', 'roads', 'candidates', 'fronts'].map(k => { const g = new THREE.Group(); g.name = k; scene.add(g); return [k, g]; }));
let city; let terrainMesh; let frame; let lineMaterials = []; let pickables = [];

function resize() { const w = canvas.clientWidth; const h = canvas.clientHeight; if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); lineMaterials.forEach(m => m.resolution.set(w, h)); } }
renderer.setAnimationLoop(() => { resize(); renderer.render(scene, camera); });

function clear(group) { group.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); group.clear(); }
function line(points, color, width, { dashed = false, opacity = 1, lift = 2, order = 10 } = {}) {
  const g = new LineGeometry(); g.setPositions(points.flatMap(p => [p.x, (p.y ?? city.env.elevation(p.x, p.z)) + lift, p.z]));
  const m = new LineMaterial({ color, linewidth: width, dashed, dashSize: 10, gapSize: 8, transparent: true, opacity, depthTest: false, depthWrite: false }); // transparent pass: drawn after the terrain (renderOrder)
  m.resolution.set(canvas.clientWidth, canvas.clientHeight); lineMaterials.push(m);
  const l = new Line2(g, m); l.computeLineDistances(); l.renderOrder = order; return l;
}
function dots(points, color, size, order = 20) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(p => [p.x, city.env.elevation(p.x, p.z) + 4, p.z]), 3)); const d = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false, transparent: true })); d.renderOrder = order; return d; }

// Frame of the whole run: every node and candidate end, plus a margin.
function computeFrame() {
  const pts = [...city.nodes, ...city.history.flatMap(e => (e.candidates ?? []).flatMap(c => c.proposedPolyline))];
  if (!pts.length && city.origin.site) pts.push(city.origin.site);
  if (!pts.length) pts.push({ x: 0, z: 0 });
  const xs = pts.map(p => p.x); const zs = pts.map(p => p.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2; const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const size = Math.max(2400, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 800;
  return { cx, cz, size };
}
// R00: terrain on demand. One mesh per 1024 m storage cell, built the first time the replayed growth needs it (cells
// under the roads and candidates up to the shown step, plus one ring), cached, and shown only while needed. Tiles
// sample the same continuous environment, so shared edges match exactly. (Before R00: one mesh over the final extent
// of the whole run, built before step 0.)
const tiles = new Map();
function terrainTile(gx, gz) {
  const key = `${gx},${gz}`; if (tiles.has(key)) return tiles.get(key);
  const S = RULES.storageCellM; const n = 96; const geo = new THREE.PlaneGeometry(S, S, n, n); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position; const colors = new Float32Array(pos.count * 3); const c = new THREE.Color();
  const steep = Math.atan(params.maxGrade) * 180 / Math.PI;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i) + gx * S; const z = pos.getZ(i) + gz * S; const s = city.env.sample(x, z);
    pos.setXYZ(i, x, s.water && s.elevation < ENV.seaLevelM ? ENV.seaLevelM : s.elevation, z);
    if (s.water) c.setRGB(0.62, 0.71, 0.76);
    else { const t = Math.min(1, Math.max(0, s.elevation / 160)); c.setRGB(0.80 + 0.08 * t, 0.80 + 0.02 * t, 0.72 - 0.06 * t); if (s.slopeDeg > steep) c.lerp(new THREE.Color(0.74, 0.58, 0.50), Math.min(1, (s.slopeDeg - steep) / 10)); }
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMesh.material); mesh.renderOrder = -1; groups.terrain.add(mesh); tiles.set(key, mesh); return mesh;
}
function showTerrain(step) {
  const S = RULES.storageCellM; const need = new Set();
  const pts = [...city.nodes.filter(nd => nd.step <= step), ...city.history.filter(e => e.step <= step).flatMap(e => (e.candidates ?? []).flatMap(c => c.proposedPolyline))];
  for (const p of pts) for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) need.add(`${Math.round(p.x / S) + dx},${Math.round(p.z / S) + dz}`);
  for (const k of need) { const [gx, gz] = k.split(',').map(Number); terrainTile(gx, gz); }
  for (const [k, mesh] of tiles) mesh.visible = need.has(k);
  window.__p00b.terrainTiles = { shown: need.size, built: tiles.size };
}
// Lab: largest height difference between the shared-edge vertices of adjacent built tiles (0 = continuous).
function tileSeam() {
  let worst = 0; let edges = 0; const S = RULES.storageCellM; const ys = mesh => { const p = mesh.geometry.attributes.position; const m = new Map(); for (let i = 0; i < p.count; i += 1) m.set(`${Math.round(p.getX(i) * 10)},${Math.round(p.getZ(i) * 10)}`, p.getY(i)); return m; };
  for (const [k, mesh] of tiles) { const [gx, gz] = k.split(',').map(Number); for (const [dx, dz] of [[1, 0], [0, 1]]) { const other = tiles.get(`${gx + dx},${gz + dz}`); if (!other) continue; edges += 1; const a = ys(mesh); const b = ys(other); const line = dx ? Math.round((gx + 0.5) * S * 10) : Math.round((gz + 0.5) * S * 10); for (const [key, y] of a) { const [x, z] = key.split(',').map(Number); if ((dx ? x : z) !== line) continue; const yb = b.get(key); if (yb !== undefined) worst = Math.max(worst, Math.abs(y - yb)); } } }
  return { sharedEdges: edges, maxHeightStepM: worst };
}
function buildTerrain() {
  clear(groups.terrain); tiles.clear(); const { cx, cz, size } = frame;
  terrainMesh = { material: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 1 }) }; // shared by all tiles
  // Storage cells (index only): 1024 m lines, shown in the road network view.
  clear(groups.storage); const S = RULES.storageCellM; const lo = k => Math.floor((k - size / 2) / S); const hi = k => Math.ceil((k + size / 2) / S);
  for (let i = lo(cx); i <= hi(cx); i += 1) { const x = (i + 0.5) * S; groups.storage.add(line([{ x, z: cz - size / 2 }, { x, z: cz + size / 2 }].map(p => ({ ...p, y: 300 })), COLOR.storage, 1, { dashed: true, opacity: 0.6, lift: 0, order: 5 })); }
  for (let j = lo(cz); j <= hi(cz); j += 1) { const z = (j + 0.5) * S; groups.storage.add(line([{ x: cx - size / 2, z }, { x: cx + size / 2, z }].map(p => ({ ...p, y: 300 })), COLOR.storage, 1, { dashed: true, opacity: 0.6, lift: 0, order: 5 })); }
}
function topView(f = frame) { const y = city.env.elevation(f.cx, f.cz); controls.target.set(f.cx, y, f.cz); camera.position.set(f.cx, y + f.size * 1.25, f.cz + f.size * 0.18); camera.updateProjectionMatrix(); controls.update(); }

const eventAt = k => city.history.find(e => e.step === k) ?? null;
const frontNode = id => city.nodes[Number(id.split(':')[1])];
function render() {
  [groups.roads, groups.candidates, groups.fronts].forEach(clear); lineMaterials = lineMaterials.filter(m => groups.storage.children.some(o => o.material === m)); pickables = [];
  const e = eventAt(ui.step); const jp = ui.step === 0 ? PHASES.length : ui.phase; const ph = MAP[jp]; const view = ui.view;
  showTerrain(ui.step); terrainMesh.material.opacity = view === 'network' ? 0.45 : 1; groups.storage.visible = view === 'network';
  const upTo = ph >= 5 || (JMODE && jp === 5) ? ui.step : ui.step - 1; const g = replayGraph(city, Math.max(0, upTo));
  const maxStep = Math.max(1, ...g.edges.map(x => x.step));
  const newRoad = new Set(e?.edgeIds ?? (e?.edgeId !== undefined ? [e.edgeId] : []));
  const splitIds = JMODE && jp === 5 && e?.split ? new Set([e.split.edgeId, e.split.newEdgeId]) : null;
  const deg = new Map(); for (const ed of g.edges) for (const n of [ed.from, ed.to]) deg.set(n, (deg.get(n) ?? 0) + 1);
  for (const edge of g.edges) {
    if (splitIds && newRoad.has(edge.id)) continue; // state 5: the split alone, before the new road
    const isNew = newRoad.has(edge.id) && ph >= 5 && edge.step === ui.step;
    if (splitIds?.has(edge.id)) { const l = line(edge.points, edge.id === e.split.edgeId ? 0x2a78d6 : 0x6250d6, 6, { order: 15 }); groups.roads.add(l); pickables.push({ kind: 'edge', edge, points: edge.points }); continue; }
    const col = view === 'history' ? new THREE.Color().setHSL(0.58 - 0.5 * (edge.step / maxStep), 0.45, 0.42).getHex() : isNew ? COLOR.selected : COLOR.road;
    const l = line(edge.points, col, view === 'network' ? 4 : 3); groups.roads.add(l); pickables.push({ kind: 'edge', edge, points: edge.points });
  }
  if (city.rootNodeId !== null) groups.fronts.add(dots([city.nodes[city.rootNodeId]], COLOR.root, 14, 21));
  if (view === 'topology') { groups.fronts.add(dots([...deg].filter(([, d]) => d >= 3).map(([n]) => city.nodes[n]), 0x0b0b0b, 11, 22)); groups.fronts.add(dots([...deg].filter(([, d]) => d === 1).map(([n]) => city.nodes[n]), COLOR.front, 9, 22)); }
  if (view === 'cycles') for (const face of planarFaces({ nodes: city.nodes, edges: g.edges }).bounded) groups.candidates.add(line([...face.polygon, face.polygon[0]], 0xd8a200, 4, { order: 16 }));
  if (JMODE && e?.split && (jp === 5)) groups.fronts.add(dots([city.nodes[e.split.junctionNodeId]], 0xffffff, 16, 24));
  if (JMODE && jp === 7 && e?.status === 'committed') { const cyc = cycleClosedBy(g, e.edgeId); ui.cycle = cyc; if (cyc) { for (const id of cyc.edges) { const ed = g.edges.find(x => x.id === id); if (ed) groups.candidates.add(line(ed.points, 0xd8a200, 7, { order: 17 })); } groups.fronts.add(dots(cyc.nodes.map(n => city.nodes[n]), 0x0b0b0b, 10, 23)); } } else ui.cycle = null;
  if (e && e.kind === 'growth' && view !== 'history') {
    if (JMODE && (jp === 3 || jp === 4)) groups.fronts.add(dots(e.candidates.filter(c => c.junction).map(c => c.junction.point), 0xffffff, 12, 24));
    if (JMODE && jp === 2 && e.sourceFrontId) { const sf = e.frontsBefore.find(f => f.frontId === e.sourceFrontId); if (sf) groups.fronts.add(dots([sf.position], COLOR.front, 18, 25)); }
    if (ph >= 2 && ph <= 4 && !(JMODE && jp === 5)) for (const c of e.candidates) {
      const pts = c.profile.map(([s]) => { const t = c.proposedLength ? s / c.proposedLength : 0; const [a, b] = c.proposedPolyline; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; });
      const col = ph === 2 ? COLOR.neutral : c.status === 'rejected' ? COLOR.rejected : c.status === 'selected' && ph === 4 ? COLOR.selected : COLOR.feasible;
      const width = c.status === 'selected' && ph === 4 ? 5 : c.status === 'rejected' ? 1.5 : 2.5;
      const l = line(pts, col, width, { dashed: ph >= 3 && c.status === 'rejected', opacity: ph === 4 && c.status !== 'selected' ? 0.55 : 1, order: c.status === 'selected' ? 14 : 12 }); groups.candidates.add(l);
      pickables.push({ kind: 'candidate', candidate: c, points: pts });
    }
    const fronts = ph === 6 ? (e.frontsAfter ?? []).map(frontNode).filter(Boolean) : e.frontsBefore.map(f => f.position);
    if ((ph === 1 && !(JMODE && jp === 1)) || ph === 6) groups.fronts.add(dots(fronts, COLOR.front, 9));
  } else if (e && e.kind === 'initialization' && e.status === 'committed') groups.fronts.add(dots(e.frontsAfter.map(frontNode).filter(Boolean), COLOR.front, 9));
  renderPanels(e, jp);
}

function renderPanels(e, ph) {
  $('#slider').max = String(city.step); $('#slider').value = String(ui.step);
  $('#stepLabel').textContent = `step ${ui.step} of ${city.step}${e?.status === 'stalled' ? ' · stalled' : ''}`;
  $('#phases').innerHTML = PHASES.map((p, i) => `<button data-phase="${i + 1}" class="${ph === i + 1 ? 'on' : ''}">${i + 1} ${p}</button>`).join('');
  $('#views').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-view="${k}" class="${ui.view === k ? 'on' : ''}">${v}</button>`).join('');
  const legend = [['Committed road', '#22262a'], ['Growth front', '#c2187a'], ['Selected candidate', '#ff8a00'], ['Rejected (dashed)', '#d8342c'], ['Feasible, not selected', '#4f7f8f'], ['Steeper than the grade limit', '#bd9480'], ['Water', '#9eb5c2']];
  $('#legend').innerHTML = (ui.view === 'history' ? [['Older', '#3f7f97'], ['Newer', '#9a8f3c'], ['Root', '#111']] : legend).map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('') + (ui.view === 'network' ? '<span><i style="background:repeating-linear-gradient(90deg,#9a958a 0 5px,transparent 5px 8px)"></i>Storage cell (1024 m, index only)</span>' : '');
  const dl = [];
  if (!e) dl.push(['Step', ui.step]);
  else if (e.kind === 'initialization') dl.push(['Step', '0 · initialization'], ['Status', e.status], ['Origin', e.origin ? `(${e.origin.x}, ${e.origin.z}) · level share ${e.origin.flatShare} · ${city.origin.qualified} qualified sites` : e.reason], ['Rule', city.origin.rule], ['Initial segment', e.selected ? `${e.selected} → e${e.edgeId}` : '—'], ['Candidates', `${e.candidates?.length ?? 0} directions`]);
  else {
    const sel = e.candidates.find(c => c.status === 'selected'); const rej = e.candidates.filter(c => c.status === 'rejected'); const types = {}; rej.forEach(c => { const k = c.reason.split(':')[0]; types[k] = (types[k] ?? 0) + 1; });
    const kinds = {}; e.frontsBefore.forEach(f => { kinds[f.kind] = (kinds[f.kind] ?? 0) + 1; });
    const src = sel ? e.frontsBefore.find(f => f.frontId === sel.sourceFrontId) : null;
    dl.push(['Step / phase', `${e.step} · ${PHASES[ph - 1]}`], ['Status', e.status], ['Growth fronts', `${e.frontsBefore.length} (${Object.entries(kinds).map(([k, v]) => `${v} ${k}`).join(', ')})`],
      ['Candidates', `${e.candidates.length}: ${e.candidates.length - rej.length} feasible, ${rej.length} rejected`], ['Rejected by type', Object.entries(types).map(([k, v]) => `${k} ${v}`).join(', ') || '—'],
      ['Grade limit', `${(params.maxGrade * 100).toFixed(1)} % (hard)`]);
    if (sel?.junction) { const j = sel.junction; dl.push(['Junction', `${j.mode === 'T' ? 'T (stops on the road)' : 'X (goes through)'} on road e${j.edgeId} at ${j.sOnEdgeM} m · point (${j.point.x}, ${j.point.z})`], ['3D check', `existing road ${j.existingHeightM} m · candidate ground ${j.candidateGroundM} m · Δh ${j.heightDifferenceM} m (≤ 0.05 m) · angle ${j.crossingAngleDeg}°`], ['Split', e.split ? `e${e.split.edgeId} → e${e.split.edgeId} (${e.split.lengthsAfter[0]} m) + e${e.split.newEdgeId} (${e.split.lengthsAfter[1]} m) of ${e.split.lengthBefore} m; junction node ${e.split.junctionNodeId}; stored points kept: ${e.split.existingPointsKept}` : '—']); }
    if (JMODE && ui.phase === 7) dl.push(['Cycle closed', ui.cycle ? `nodes ${ui.cycle.nodes.join('-')} · edges ${ui.cycle.edges.map(x => `e${x}`).join(' ')} · ${ui.cycle.lengthM} m` : 'none (this commit closed no cycle)']);
    if (sel) dl.push(['Source front', `${src.frontId} · node ${src.roadNodeId} · ${src.kind}`], ['Parent road', src.parentRoadId === null ? '—' : `e${src.parentRoadId} (order ${src.localRoadHierarchy})`], ['Selected', `${sel.candidateId}`], ['Direction / length', `${sel.proposedDirection}° · ${sel.proposedLength} m${sel.joinNodeId !== null ? ` · joins node ${sel.joinNodeId}` : ''}`], ['Max grade', `${(sel.maxGrade * 100).toFixed(1)} % · mean ${(sel.meanGrade * 100).toFixed(1)} %`], ['Score', `${sel.score} = ${params.directionalPersistence} × persistence ${sel.terms.persistence} − ${params.terrainSensitivity} × terrain ${sel.terms.terrainCost} + kind ${sel.terms.kind}${sel.terms.join ? ` + join ${sel.terms.join}` : ''} + variation ${sel.terms.variation}`], ['Random input', e.randomInputs], ['Decision', `committed e${e.edgeId}${e.split ? ` to junction node ${e.split.junctionNodeId} (road e${e.split.edgeId} split, new e${e.split.newEdgeId})${(e.edgeIds ?? []).length > 1 ? ` and on to e${e.edgeIds[1]}` : ''}` : e.newNodeId !== null ? ` + node ${e.newNodeId}` : ` (loop to node ${e.joinedNodeId})`}`], ['Fronts', `+${e.frontsAdded.length} / −${e.frontsRemoved.length} → ${e.frontsAfter.length}`]);
    else dl.push(['Decision', e.reason]);
  }
  $('#inspect').innerHTML = dl.map(([k, v]) => `<dt>${k}</dt><dd>${String(v).replace(/</g, '&lt;')}</dd>`).join('');
  const rows = e?.candidates ? [...e.candidates].sort((a, b) => (b.status === 'selected') - (a.status === 'selected') || (a.status === 'rejected') - (b.status === 'rejected') || (b.score ?? -9) - (a.score ?? -9) || a.candidateId.localeCompare(b.candidateId)) : [];
  $('#cands').innerHTML = rows.length ? `<table><thead><tr><th>front</th><th>dir</th><th>max grade</th><th>score</th><th>result</th></tr></thead><tbody>${rows.slice(0, 120).map(c => `<tr data-cand="${c.candidateId}" class="${c.status === 'selected' ? 'sel' : c.status === 'rejected' ? 'rej' : ''}${ui.pick === c.candidateId ? ' pick' : ''}"><td>${c.sourceFrontId.replace('front:', 'n')}</td><td>${c.proposedDirection}°</td><td>${(c.maxGrade * 100).toFixed(1)} %</td><td>${c.score ?? '—'}</td><td>${c.status === 'rejected' ? c.reason : c.status}</td></tr>`).join('')}</tbody></table>${rows.length > 120 ? `<p>${rows.length - 120} more not listed</p>` : ''}` : '—';
  $('#status').textContent = `seed ${params.worldSeed} · ${city.status} · ${city.edges.length} roads`;
}

function renderStats() {
  const s = cityStats(city); const sig = signatures(city); const growth = city.history.filter(e => e.kind === 'growth');
  let len = 0; const cum = [0, ...growth.map(e => (len += e.status === 'committed' ? city.edges[e.edgeId].length : 0))];
  const W = 760; const H = 150; const maxL = Math.max(1, ...cum); const maxC = Math.max(1, ...growth.map(e => e.candidates.length));
  const X = i => 40 + (i / Math.max(1, growth.length)) * (W - 60);
  const bars = growth.map((e, i) => { const rej = e.candidates.filter(c => c.status === 'rejected').length; const h = (e.candidates.length / maxC) * (H - 40); const hr = (rej / maxC) * (H - 40); const x = X(i + 0.5) - 6; return `<rect x="${x}" y="${H - 20 - h}" width="12" height="${h - hr}" fill="#9fb8c0"/><rect x="${x}" y="${H - 20 - hr}" width="12" height="${hr}" fill="#e2a19c"/>`; }).join('');
  const path = cum.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${(H - 20 - (v / maxL) * (H - 40)).toFixed(1)}`).join(' ');
  $('#stats').innerHTML = `<h2 style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6d7378;margin:0 0 6px">Growth statistics (this run)</h2>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Candidates per step and cumulative road length"><line x1="40" y1="${H - 20}" x2="${W - 20}" y2="${H - 20}" stroke="#b9b4a8"/>${bars}<path d="${path}" fill="none" stroke="#22262a" stroke-width="2"/><text x="40" y="12" font-size="11" fill="#6d7378">bars: candidates per step (blue feasible, red rejected; max ${maxC}) · line: cumulative road length (max ${Math.round(maxL)} m)</text><text x="40" y="${H - 4}" font-size="11" fill="#6d7378">step 1</text><text x="${W - 60}" y="${H - 4}" font-size="11" fill="#6d7378">step ${growth.length}</text></svg>
    <dl style="grid-template-columns:repeat(4,max-content 1fr);margin-top:6px"><dt>Decisions</dt><dd>${s.decisions}</dd><dt>Committed</dt><dd>${s.committed}</dd><dt>Loops closed</dt><dd>${s.joins}</dd><dt>Candidates</dt><dd>${s.candidates} (${s.rejected} rejected)</dd><dt>Road length</dt><dd>${s.roadLengthM} m</dd><dt>Max grade</dt><dd>${(s.maxGrade * 100).toFixed(1)} %</dd><dt>Root-reachable</dt><dd>${s.ratio}</dd><dt>Runtime</dt><dd>${s.ms} ms</dd><dt>Storage cells</dt><dd>${s.storageCells} (${s.edgesInSeveralStorageCells} roads cross a cell edge)</dd><dt>Full chunk discards</dt><dd>${s.fullChunkDiscards}</dd><dt>Signature</dt><dd>graph ${sig.graph} · history ${sig.history}</dd><dt>Status</dt><dd>${s.status}${s.stalledAtStep ? ` at step ${s.stalledAtStep}` : ''}</dd></dl>`;
}

function renderParams() {
  $('#params').innerHTML = Object.entries(PARAMS).map(([k, p]) => `<label title="${p.meaning}">${k}<input data-param="${k}" type="number" min="${p.min}" max="${p.max}" step="${p.step}" value="${params[k]}"></label>`).join('');
}
function run() {
  city = simulate(params, MAX_STEPS, JMODE ? { junctions: true } : {}); frame = computeFrame(); buildTerrain(); ui.step = Math.min(ui.step, city.step); render(); renderStats();
}

// Interaction.
function project(p) { const v = new THREE.Vector3(p.x, (p.y ?? city.env.elevation(p.x, p.z)) + 2, p.z).project(camera); return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight }; }
function pickAt(px, py) {
  let best = null;
  for (const it of pickables) for (let i = 1; i < it.points.length; i += 1) { const a = project(it.points[i - 1]); const b = project(it.points[i]); const dx = b.x - a.x; const dy = b.y - a.y; const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1))); const d = Math.hypot(px - a.x - t * dx, py - a.y - t * dy); if (d < 10 && (!best || d < best.d || (d === best.d && it.kind === 'candidate'))) best = { d, it }; }
  return best?.it ?? null;
}
function showPick(it) {
  if (!it) return;
  if (it.kind === 'candidate') { const c = it.candidate; ui.pick = c.candidateId; $('#pick').textContent = `${c.candidateId}\nfront ${c.sourceFrontId} · ${c.kind}\ndirection ${c.proposedDirection}° · length ${c.proposedLength} m${c.joinNodeId !== null ? ` · joins node ${c.joinNodeId}` : ''}\nmax grade ${(c.maxGrade * 100).toFixed(1)} % (limit ${(params.maxGrade * 100).toFixed(1)} %) · elevation change ${c.elevationChangeM} m\n${c.status === 'rejected' ? `REJECTED — ${c.reason}` : `${c.status.toUpperCase()} — score ${c.score} (${Object.entries(c.terms).map(([k, v]) => `${k} ${v}`).join(', ')})`}`; }
  else { const e = it.edge; ui.pick = `e${e.id}`; $('#pick').textContent = `road e${e.id} · committed at step ${e.step} · ${e.kind}\nnodes ${e.from} → ${e.to} · ${e.length} m · order ${e.order} · max grade ${(e.maxGrade * 100).toFixed(1)} %\nstorage cells ${e.storage.join(', ')}`; }
  renderPanels(eventAt(ui.step), ui.step === 0 ? PHASES.length : ui.phase);
}
let down = null;
canvas.addEventListener('pointerdown', ev => { down = [ev.clientX, ev.clientY]; });
canvas.addEventListener('pointerup', ev => { if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4) return; const r = canvas.getBoundingClientRect(); showPick(pickAt(ev.clientX - r.left, ev.clientY - r.top)); });
$('#phases').addEventListener('click', ev => { const p = ev.target.dataset?.phase; if (p) { ui.phase = Number(p); render(); } });
$('#views').addEventListener('click', ev => { const v = ev.target.dataset?.view; if (v) { ui.view = v; render(); } });
$('#cands').addEventListener('click', ev => { const id = ev.target.closest('tr')?.dataset?.cand; const c = eventAt(ui.step)?.candidates?.find(x => x.candidateId === id); if (c) showPick({ kind: 'candidate', candidate: c }); });
const go = k => { ui.step = Math.max(0, Math.min(city.step, k)); ui.pick = null; render(); };
$('#prev').onclick = () => { ui.playing = false; $('#play').textContent = 'Play'; go(ui.step - 1); };
$('#next').onclick = () => { ui.playing = false; $('#play').textContent = 'Play'; go(ui.step + 1); };
$('#slider').oninput = ev => { ui.playing = false; $('#play').textContent = 'Play'; go(Number(ev.target.value)); };
$('#play').onclick = () => { ui.playing = !ui.playing; $('#play').textContent = ui.playing ? 'Pause' : 'Play'; if (ui.playing && ui.step >= city.step) go(0); };
$('#replay').onclick = () => { go(0); ui.playing = true; $('#play').textContent = 'Pause'; };
setInterval(() => { if (!ui.playing) return; if (ui.step >= city.step) { ui.playing = false; $('#play').textContent = 'Play'; return; } go(ui.step + 1); }, 700);
$('#run').onclick = () => { for (const el of document.querySelectorAll('[data-param]')) params[el.dataset.param] = Number(el.value); ui.step = 0; run(); topView(); };

renderParams(); $("#run").textContent = `Run ${MAX_STEPS} decisions`;
try { run(); topView(); } catch (error) { window.__p00b.error = error.message; $('#status').textContent = `ERROR ${error.message}`; throw error; }

// Lab hooks for the verifier.
Object.assign(window.__p00b, {
  params: () => ({ ...params }), stats: () => cityStats(city), signatures: () => signatures(city), step: () => city.step,
  history: () => city.history.map(e => ({ step: e.step, kind: e.kind, status: e.status, selected: e.selected ?? null, edgeId: e.edgeId ?? null, candidates: (e.candidates ?? []).map(c => ({ candidateId: c.candidateId, status: c.status, score: c.score, reason: c.reason, proposedPolyline: c.proposedPolyline, maxGrade: c.maxGrade })) })),
  showPath: target => { const g = replayGraph(city, ui.step); const p = pathTo(shortestPaths(g, city.rootNodeId), target); if (p) for (const id of p.edges) { const ed = g.edges.find(x => x.id === id); groups.candidates.add(line(ed.points, 0xd8a200, 7, { order: 17 })); } if (p) groups.fronts.add(dots(p.nodes.map(n => city.nodes[n]), 0x0b0b0b, 9, 23)); return p; }, // debug: Dijkstra path from the root on the shown graph
  ui: () => ({ ...ui, cycle: ui.cycle ?? null }), junctionMode: () => JMODE, junctionEvents: () => city.history.filter(x => x.split).map(x => ({ step: x.step, split: x.split, edgeId: x.edgeId, edgeIds: x.edgeIds, selected: x.selected })), setStep: k => go(k), setPhase: p => { ui.phase = p; render(); }, setView: v => { ui.view = v; render(); },
  frame: () => ({ ...frame }), tileSeam: () => tileSeam(), topView: f => topView(f ?? frame), focus: (x, z, d) => { const y = city.env.elevation(x, z); controls.target.set(x, y, z); camera.position.set(x, y + d, z + d * 0.18); controls.update(); }, project: p => project(p), picked: () => ui.pick, pickText: () => $('#pick').textContent,
});
window.__p00b.ready = !window.__p00b.error;
