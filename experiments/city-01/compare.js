// CITY-01: draws the four variants written by scripts/evidence-city-01.mjs at one shared scale and window. Evidence page only.
// Streets, canals, parcels and footprints only: no DNA colour coding.
const data = await (await fetch('./evidence/comparison-geometry.json')).json();
const W = data.window; const g = { originX: (W.x0 + W.x1) / 2, originZ: (W.z0 + W.z1) / 2, size: W.z1 - W.z0 }; const S = 768; const SX = S * (W.x1 - W.x0) / g.size;
for (const v of data.variants) {
  const fig = document.createElement('figure'); const c = document.createElement('canvas'); c.width = SX; c.height = S;
  const m = v.metrics; const cap = document.createElement('figcaption');
  cap.innerHTML = `<b>${v.label}</b><br>${m.streets} streets · ${m.streetKm} km · ${m.canals} canals · ${m.junctions} junctions<br>${m.blocks} blocks (median ${Math.round(m.blockAreaP50 ?? 0)} m²) · ${m.parcels} parcels (median ${Math.round(m.parcelAreaP50 ?? 0)} m²)<br>${m.buildings} buildings · median height ${m.heightP50} m · coverage ${m.coverage}<br><span style="color:#666">${v.note}</span>`;
  fig.append(c, cap); document.getElementById('panels').append(fig);
  const x = c.getContext('2d'); const T = (px, pz) => [(px - W.x0) / g.size * S, (pz - W.z0) / g.size * S];
  x.fillStyle = '#ebe6da'; x.fillRect(0, 0, SX, S); x.strokeStyle = '#22252b22'; x.setLineDash([4, 4]); const [cx0, cz0] = T(-4608, -2560), [cx1, cz1] = T(-3584, -1536); x.strokeRect(cx0, cz0, cx1 - cx0, cz1 - cz0); x.setLineDash([]);
  const path = (pts, close) => { x.beginPath(); pts.forEach(([a, b], i) => { const [u, w] = T(a, b); i ? x.lineTo(u, w) : x.moveTo(u, w); }); if (close) x.closePath(); };
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const e of v.network.filter(e => e.k === 'canal')) { x.strokeStyle = 'rgb(120,170,196)'; x.lineWidth = Math.max(1, e.w * S / g.size * .8); path(e.p); x.stroke(); }
  for (const e of v.network.filter(e => e.k !== 'canal')) { x.strokeStyle = '#b9b2a4'; x.lineWidth = Math.max(1.2, e.w * S / g.size) + 1.2; path(e.p); x.stroke(); }
  for (const e of v.network.filter(e => e.k !== 'canal')) { x.strokeStyle = '#fbfaf6'; x.lineWidth = Math.max(.8, e.w * S / g.size); path(e.p); x.stroke(); }
  x.strokeStyle = '#22252b30'; x.lineWidth = .5; for (const p of v.parcels) { path(p, true); x.stroke(); }
  for (const b of v.buildings) { const t = Math.min(1, b.h / 100); x.fillStyle = `rgb(${Math.round(204 - 92 * t)},${Math.round(210 - 88 * t)},${Math.round(218 - 78 * t)})`; path(b.p, true); x.fill(); }
}
document.documentElement.dataset.ready = '1';
