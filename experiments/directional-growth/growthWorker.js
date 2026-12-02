// A City of Cities — GROWTH-01 worker: the growth session (world, frontier evaluation, generators) runs here, off the
// page's main thread. The page receives plain render data. Messages in:
//   init  { worldSeed }   origin region, then the frontier
//   apply { drag }        one directional growth event (grow or intensify)
//   undo                  restore the state before the last event
// Messages out: ready, region, buildings, progress, event, frontier, undone, error (+ networkDebug with init { debug: true }).
import { GrowthSession } from './GrowthSession.js';
import { worldNetworkDebug } from './networkDebug.js';

let session = null;
let seamDebug = false; // GROWTH-01D (?debug=seams): block outlines for the outline view
const post = (msg, transfer = []) => self.postMessage(msg, transfer);
const flat = pts => { const a = new Float32Array(pts.length * 2); pts.forEach((q, i) => { a[2 * i] = q.x; a[2 * i + 1] = q.z; }); return a; };

// Terrain raster of one region (generated fields only): water, hill shading, steep ground.
// GROWTH-01A: drawn at 2 m from the block generator's own shoreline term (bilinear of height − water surface on the 4 m
// grid, < 0 = water), not from the 4 m nearest-node water mask, which put the drawn shore up to one node (4 m) away
// from the shoreline the blocks, parcels and buildings were cut against.
const IMG_STEP = 2;
let waterMode = 'shore'; // 'nearest' (?water=nearest): the GROWTH-01 4 m nearest-node drawing, kept only for the before/after evidence
function terrainImage(f, wf = f) { // f: shown terrain (with ramps); wf: the terrain the blocks were cut against
  const { columns, segments, spacing, size } = f.grid; const n = Math.round(size / IMG_STEP) + 1; const img = new Uint8ClampedArray(n * n * 4);
  const bil = (arr, gx, gz, fn = v => v) => { const c0 = Math.min(segments - 1, Math.floor(gx)); const r0 = Math.min(segments - 1, Math.floor(gz)); const tx = gx - c0; const tz = gz - r0; const at = (r, c) => fn(arr[r * columns + c], r * columns + c); return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz; };
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) {
    const o = (r * n + c) * 4; const gx = Math.min(segments, c * IMG_STEP / spacing); const gz = Math.min(segments, r * IMG_STEP / spacing);
    const water = waterMode !== 'nearest' && wf.waterSurface ? bil(wf.height, gx, gz, (h, i) => { const sf = wf.waterSurface[i]; return Number.isFinite(sf) ? Math.max(-3, Math.min(3, h - sf)) : 3; }) < 0 : wf.waterMask[Math.round(gz) * columns + Math.round(gx)];
    if (water) { img[o] = 159; img[o + 1] = 195; img[o + 2] = 214; img[o + 3] = 255; continue; }
    const e = 1 / spacing; const hx = bil(f.height, Math.min(segments, gx + e), gz) - bil(f.height, Math.max(0, gx - e), gz); const hz = bil(f.height, gx, Math.min(segments, gz + e)) - bil(f.height, gx, Math.max(0, gz - e));
    const shade = Math.max(-1, Math.min(1, (-hx - hz) / 4)); // light from the north-west (2 m differences; same scale as GROWTH-01)
    const steep = (f.slope?.[Math.round(gz) * columns + Math.round(gx)] ?? 0) > 15 ? 0.82 : 1;
    const base = [233, 228, 216].map(v => Math.round(v * steep * (1 + 0.18 * shade)));
    img[o] = base[0]; img[o + 1] = base[1]; img[o + 2] = base[2]; img[o + 3] = 255;
  }
  return { img, n };
}
// GROWTH-01D: a region shows its own objects minus replaced seam fragments, plus every seam object that touches it (the
// region cache is clipped to the region, so each region draws its half of a seam block).
// GROWTH-02B: m = the morphology rule that massed the building (1 street wall, 2 street-wall corner, 3 perimeter, 4 perimeter
// corner; absent = DNA base rule), read from the owner's plan; used only by ?debug=morphology.
const MCODE = { streetWall: 1, 'streetWall+corner': 2, perimeter: 3, 'perimeter+corner': 4 };
const morphTag = (owners, parcelId) => { for (const o of owners) { const t = session.morph.get(o)?.plan.parcelRule.get(parcelId)?.rule.morphology; if (t) return MCODE[t]; } return undefined; };
const ownersOf = chunkId => [chunkId, ...session.seamsOf(chunkId).map(c => c.seamId)];
function buildingData(chunkId) { const owners = ownersOf(chunkId); return session.renderOf(chunkId).buildings.map(b => { const m = morphTag(owners, b.parcelId); return { p: flat(b.footprint.polygon), h: b.height, id: b.parcelId, ...(b.seam ? { seam: true } : {}), ...(m ? { m } : {}) }; }); }
function regionData(chunk, layers, rec = null) {
  const f = layers.terrain.fields; const { img, n: imgN } = terrainImage(f, (layers.worldTerrain ?? layers.terrain).fields);
  return {
    msg: {
      type: 'region', chunkId: chunk.chunkId, gx: chunk.worldCoordinate.gx, gy: chunk.worldCoordinate.gy, role: chunk.role, parentChunkId: chunk.parentChunkId ?? null,
      grid: { n: f.grid.columns, imgN, size: f.grid.size, originX: f.grid.originX, originZ: f.grid.originZ }, image: img,
      roads: layers.city.network.edges.map(e => ({ k: e.kind, c: e.roadClass, w: e.width, p: flat(e.points), ...(/G01B/.test(e.source ?? '') ? { g01b: true } : {}), ...(/connector/.test(e.source ?? '') ? { link: true } : {}) })),
      parcels: session.renderOf(chunk.chunkId).parcels.map(p => flat(p.polygon)),
      // GROWTH-02A: blocks and the block of every parcel (seam-owned parcels: -1), for the construction sequence and outlines
      blocks: layers.city.blocks.blocks.map(b => ({ id: b.id, p: flat(b.polygon) })),
      parcelBlock: (() => { const ix = new Map(layers.city.blocks.blocks.map((b, i) => [b.id, i])); return Int32Array.from(session.renderOf(chunk.chunkId).parcels.map(p => (p.seamId ? -1 : ix.get(p.blockId) ?? -1))); })(),
      parentDir: chunk.generationParameters.growthContext?.side ?? null, genMs: rec?.ms ?? null,
      buildings: buildingData(chunk.chunkId), counts: chunk.outputs.counts, signatures: chunk.outputs.signatures,
      dna: chunk.outputs.localDNA ? { dominant: chunk.outputs.localDNA.dominantPrototype, outcome: chunk.outputs.localDNA.outcome } : null,
    },
    transfer: [img.buffer],
  };
}
function sendRegion(chunk, layers, rec = null) { const { msg, transfer } = regionData(chunk, layers, rec); post(msg, transfer); }
// GROWTH-02A: a seam committed in this event, for the construction sequence (posted before its regions are re-sent)
function seamBuild(c) { post({ type: 'seamBuild', id: c.seamId, regions: c.regions, blocks: c.blocks.map(b => flat(b.polygon)), parcels: c.parcels.map(p => flat(p.polygon)), buildings: session.seamBuildingsOf(c).map(b => { const m = morphTag([c.seamId], b.parcelId); return { p: flat(b.footprint.polygon), h: b.height, id: b.parcelId, ...(m ? { m } : {}) }; }), removedParcelIds: Object.fromEntries(c.regions.map(id => [id, (c.removedParcelIds[id] ?? []).slice()])) }); }
// GROWTH-01A (?debug=network): road components per region (root-reached or not) and unmatched cross-region ports.
function networkDebug() { if (!session?.refusalDebug) return; post({ type: 'networkDebug', regions: worldNetworkDebug(session.world, id => session.layers.get(id), session.origin) }); }
// GROWTH-01D (?debug=seams): completed seam blocks and the region fragments they replaced.
function seamData() { if (!seamDebug) return; post({ type: 'seamDebug', seams: [...session.seams.values()].map(c => ({ id: c.seamId, regions: c.regions, blocks: c.blocks.map(b => flat(b.polygon)), fragments: c.metrics.blocks.flatMap(b => Object.entries(b.fragments).flatMap(([cid, ids]) => ids.map(id => `${cid}/${id}`))) })) }); }
function frontier() {
  seamData();
  networkDebug();
  const t0 = performance.now(); const list = session.ex.growth.evaluate(session.world.growth.step + 1)[session.origin] ?? [];
  post({ type: 'frontier', candidates: list.map(c => ({ gx: c.gx, gy: c.gy, parentChunkId: c.parentChunkId, status: c.status, score: c.score, rejectionReason: c.rejectionReason ?? null })), regions: [...session.world.chunks.keys()], stateHash: session.stateHash(), ms: Math.round(performance.now() - t0) });
}
// The event record without bulky geometry, plus the changed building outlines for the map highlight.
function slimRecord(r) {
  const result = r.kind === 'grow' ? r.result : { regions: r.result.regions.map(g => ({ ...g, changedGeometry: undefined, changedOutlines: (g.changedGeometry ?? []).map(x => ({ before: x.before ? flat(x.before) : null, after: x.after ? flat(x.after) : null })) })) };
  return { ...r, result };
}

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') {
      const t0 = performance.now();
      waterMode = data.waterMode === 'nearest' ? 'nearest' : 'shore'; seamDebug = data.seamDebug === true;
      session = new GrowthSession({ worldSeed: data.worldSeed, debug: data.debug === true, networkPolicy: data.networkPolicy === 'legacy' ? 'legacy' : 'g01b', geometryPolicy: ['legacy', 'g01c', 'g01d', 'g01e', 'g02a'].includes(data.geometryPolicy) ? data.geometryPolicy : 'g02b', onRegion: (chunk, layers, rec) => sendRegion(chunk, layers, rec), onProgress: p => post({ ...p, kind: p.type, type: 'progress' }) });
      for (const { chunk, layers } of session.ex.initial) sendRegion(chunk, layers);
      post({ type: 'ready', ms: Math.round(performance.now() - t0), stateHash: session.stateHash(), worldSeed: session.worldSeed, networkPolicy: session.networkPolicy, geometryPolicy: session.geometryPolicy });
      frontier(); return;
    }
    if (data.type === 'apply') {
      const seamsBefore = new Set(session.seams.keys()); const r = session.apply(data.drag);
      const fresh = [...session.seams.values()].filter(c => !seamsBefore.has(c.seamId)); for (const c of fresh) seamBuild(c);
      const reseam = new Set(fresh.flatMap(c => c.regions));
      for (const id of [...reseam].sort()) if (session.world.chunks.has(id)) sendRegion(session.world.chunks.get(id), session.layers.get(id));
      if (r.kind === 'intensify') for (const g of r.result.regions) if (g.status === 'regenerated') for (const cid of g.kind === 'seam' ? g.regions : [g.chunkId]) if (session.world.chunks.has(cid)) post({ type: 'buildings', chunkId: cid, buildings: buildingData(cid) });
      post({ type: 'event', record: slimRecord(r), canUndo: session.undoStack.length > 0 });
      frontier(); return;
    }
    if (data.type === 'undo') {
      const seamsBefore = [...session.seams.values()]; const u = session.undo();
      if (u) for (const id of [...new Set(seamsBefore.filter(c => !session.seams.has(c.seamId)).flatMap(c => c.regions))].sort()) if (session.world.chunks.has(id) && !u.removed.includes(id)) sendRegion(session.world.chunks.get(id), session.layers.get(id));
      if (u) for (const id of u.reverted) for (const cid of id.startsWith('seam:') ? (seamsBefore.find(c => c.seamId === id)?.regions ?? session.seams.get(id)?.regions ?? []) : [id]) if (session.world.chunks.has(cid)) post({ type: 'buildings', chunkId: cid, buildings: buildingData(cid) });
      post({ type: 'undone', result: u, canUndo: session.undoStack.length > 0 });
      frontier(); return;
    }
  } catch (error) { post({ type: 'error', message: `${data.type}: ${error.message}`, stack: error.stack }); }
};
