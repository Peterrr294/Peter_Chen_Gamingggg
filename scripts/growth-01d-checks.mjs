// GROWTH-01D geometric invariants of a committed seam (pure; used by the evidence script and the verifier).
const inside = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]; const b = ring[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; };
const segD = (p, a, b) => { const dx = b.x - a.x; const dz = b.z - a.z; const l2 = dx * dx + dz * dz || 1e-12; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const ringDist = (ring, p) => { let d = Infinity; for (let i = 0; i < ring.length; i += 1) d = Math.min(d, segD(p, ring[i], ring[(i + 1) % ring.length])); return d; };
const segX = (p, q, a, b) => { const o = (u, v, w) => (v.x - u.x) * (w.z - u.z) - (v.z - u.z) * (w.x - u.x); return o(p, q, a) * o(p, q, b) < 0 && o(a, b, p) * o(a, b, q) < 0; };
const overlap = (A, B) => A.some(p => inside(B, p.x, p.z)) || B.some(p => inside(A, p.x, p.z)) || A.some((p, i) => B.some((a, j) => segX(p, A[(i + 1) % A.length], a, B[(j + 1) % B.length])));
const bbox = r => { const xs = r.map(p => p.x); const zs = r.map(p => p.z); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
const d180 = (a, b) => { const d = Math.abs(a - b) % 180; return Math.min(d, 180 - d); };
const inApproved = (polys, p) => polys.some(r => inside(r, p.x, p.z) || ringDist(r, p) <= 0.5);

// Shoreline term of the region that contains (x, z): bilinear of height − water surface (< 0 = water), as the block generator.
function shoreAt(session, x, z) {
  const { gx, gy } = session.world.worldToCell(x, z); const c = session.world.chunkAt(gx, gy); if (!c || !session.layers.has(c.chunkId)) return 3;
  const L = session.layers.get(c.chunkId); const f = (L.worldTerrain ?? L.terrain).fields; const g = f.grid; const h = g.size / 2;
  const fx = Math.min(g.segments, Math.max(0, (x - g.originX + h) / g.spacing)); const fz = Math.min(g.segments, Math.max(0, (z - g.originZ + h) / g.spacing));
  const c0 = Math.min(g.segments - 1, Math.floor(fx)); const r0 = Math.min(g.segments - 1, Math.floor(fz)); const tx = fx - c0; const tz = fz - r0;
  const at = (r, cc) => { const sf = f.waterSurface[r * g.columns + cc]; return Number.isFinite(sf) ? Math.max(-3, Math.min(3, f.height[r * g.columns + cc] - sf)) : 3; };
  return (at(r0, c0) * (1 - tx) + at(r0, c0 + 1) * tx) * (1 - tz) + (at(r0 + 1, c0) * (1 - tx) + at(r0 + 1, c0 + 1) * tx) * tz;
}

export function checkSeam(session, seam) {
  const out = { seamId: seam.seamId, parcels: seam.parcels.length, buildings: seam.buildings.length };
  const parcelById = new Map(seam.parcels.map(p => [p.id, p]));
  out.parcelsOutsideApproved = seam.parcels.filter(p => !p.polygon.every(v => inApproved(seam.approvedArea, v))).length;
  out.buildingsOutsideApproved = seam.buildings.filter(b => !b.footprint.polygon.every(v => inApproved(seam.approvedArea, v))).length;
  out.buildingsOutsideParcel = seam.buildings.filter(b => { const p = parcelById.get(b.parcelId); return !p || !b.footprint.polygon.every(v => inside(p.polygon, v.x, v.z)); }).length;
  out.buildingsBelowShoreline = seam.buildings.filter(b => b.footprint.polygon.some(v => shoreAt(session, v.x, v.z) < 0)).length;
  out.parcelsOnWater = seam.parcels.filter(p => p.polygon.some(v => shoreAt(session, v.x, v.z) < -0.5)).length;
  out.parcelsWithoutFrontage = seam.parcels.filter(p => !p.frontageLines?.length || !p.frontageRefs?.length).length;
  // frontage refers to a committed road whose axis the lot follows
  let badRef = 0; let worstAxis = 0;
  for (const p of seam.parcels) for (const r of p.frontageRefs ?? []) {
    const net = session.layers.get(r?.chunkId)?.city.network; const e = net?.edges.find(x => x.id === r.edgeId); if (!e) { badRef += 1; continue; }
  }
  // the lot's frontage axis must follow one of its frontage roads (a corner lot fronts two)
  for (const p of seam.parcels) { if (!p.orientation) continue; const axes = (p.frontageRefs ?? []).map(r => session.layers.get(r?.chunkId)?.city.network.edges.find(x => x.id === r.edgeId)).filter(Boolean).map(e => d180(p.orientation.frontageAxisDeg, e.axisDeg)); if (axes.length) worstAxis = Math.max(worstAxis, Math.min(...axes));
  }
  out.frontageRefsMissing = badRef; out.frontageAxisVsRoadMaxDeg = Math.round(worstAxis * 100) / 100;
  // no road corridor inside a completed block
  let roadInside = 0;
  for (const cid of seam.regions) for (const e of session.layers.get(cid).city.network.edges) if (e.kind !== 'canal') for (const p of e.points) if (seam.approvedArea.some(r => inside(r, p.x, p.z) && ringDist(r, p) > 0.5)) roadInside += 1;
  out.roadPointsInsideCompletedBlocks = roadInside;
  // overlaps: new buildings among themselves and with every other building shown in the two regions
  const others = seam.regions.flatMap(cid => session.renderOf(cid).buildings).filter(b => !seam.buildings.includes(b));
  const all = [...seam.buildings.map(b => ({ b, own: true })), ...others.map(b => ({ b, own: false }))].map(x => ({ ...x, bb: bbox(x.b.footprint.polygon) }));
  let ov = 0;
  for (let i = 0; i < all.length; i += 1) { if (!all[i].own) continue; for (let j = 0; j < all.length; j += 1) { if (j === i || (all[j].own && j < i)) continue; const a = all[i].bb; const c = all[j].bb; if (a[0] <= c[2] && c[0] <= a[2] && a[1] <= c[3] && c[1] <= a[3] && all[i].b !== all[j].b && overlap(all[i].b.footprint.polygon, all[j].b.footprint.polygon)) ov += 1; } }
  out.buildingOverlaps = ov;
  // removed objects all belong to the replaced fragments
  const frag = new Map(seam.regions.map(cid => [cid, new Set(seam.metrics.blocks.flatMap(b => b.fragments[cid] ?? []))]));
  out.removedOutsideFragments = seam.regions.reduce((s, cid) => { const ps = new Map(session.layers.get(cid).city.parcels.parcels.map(p => [p.id, p])); return s + (seam.removedParcelIds[cid] ?? []).filter(id => !frag.get(cid).has(ps.get(id)?.blockId)).length; }, 0);
  out.ok = !out.parcelsOutsideApproved && !out.buildingsOutsideApproved && !out.buildingsOutsideParcel && !out.buildingsBelowShoreline && !out.parcelsOnWater && !out.parcelsWithoutFrontage && !out.frontageRefsMissing && out.frontageAxisVsRoadMaxDeg <= 1 && !out.roadPointsInsideCompletedBlocks && !out.buildingOverlaps && !out.removedOutsideFragments;
  return out;
}
