// ZFIGHT-01 (render-only; nothing here feeds a World signature). The terrain the player sees is NOT heightAt: render.js
// draws one vertex per raster node at shoreY(wet, height) and splits each 6 m cell into triangles (i,j)-(i,j+1)-(i+1,j) and
// (i+1,j)-(i,j+1)-(i+1,j+1). Anything laid on the ground (block plates, park layers, tree pits, benches) used to be a few
// large flat triangles between polygon corners at heightAt + lift, so the drawn terrain rose through them on convex
// ground (6.5% of plate area on seed 6202, up to 0.9 m) and flickered where they nearly touched.
// drapeTriangles() clips every ground triangle against the raster's three line families (x = i s, z = j s, x + z = k s),
// so each piece lies inside ONE drawn terrain triangle, and lifts its corners by groundY() + lift. On one terrain triangle
// the drawn surface is linear and so is the piece, so the piece is >= drawn terrain + lift everywhere: no interpenetration.
import { heightAt, shoreY } from './terrain.js';

const node = (T, i, j) => { const n = T.n; i = i < 0 ? 0 : i >= n ? n - 1 : i; j = j < 0 ? 0 : j >= n ? n - 1 : j; const k = j * n + i; return shoreY(T.wet[k], T.height[k]); };
// Height of the drawn core terrain triangle under (x, z); outside the raster it falls back to heightAt.
export function renderedY(T, x, z) {
  const s = T.step, lim = (T.n - 1) * s; if (x < 0 || z < 0 || x > lim || z > lim) return heightAt(T, x, z);
  const fx = Math.min(x / s, T.n - 1.000001), fz = Math.min(z / s, T.n - 1.000001); const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, t = fz - j;
  const a = node(T, i, j), b = node(T, i + 1, j), e = node(T, i, j + 1);
  if (u + t <= 1) return a + (b - a) * u + (e - a) * t;
  const f = node(T, i + 1, j + 1); return f + (e - f) * (1 - u) + (b - f) * (1 - t);
}
// Ground for anything resting on the drawn terrain: never below the generator's heightAt nor the drawn surface.
export const groundY = (T, x, z) => Math.max(heightAt(T, x, z), renderedY(T, x, z));

// split a convex polygon [[x, z], ...] by f(p) = c into the parts with f <= c and f >= c
function split(poly, f, c) {
  const lo = [], hi = []; const n = poly.length;
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; const fa = f(a) - c, fb = f(b) - c;
    if (fa <= 0) lo.push(a); if (fa >= 0) hi.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; lo.push(p); hi.push(p); } }
  return [lo, hi];
}
const area2 = p => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return Math.abs(s); };
const FAMILIES = [p => p[0], p => p[1], p => p[0] + p[1]];
// tri: [[x, z], [x, z], [x, z]] -> flat list of [x, z] triangles (each inside one drawn terrain triangle), winding kept
export function clipToRaster(T, tri) {
  const s = T.step; let pieces = [tri];
  for (const f of FAMILIES) { const next = [];
    for (const poly of pieces) { let lo = Infinity, hi = -Infinity; for (const p of poly) { const v = f(p); if (v < lo) lo = v; if (v > hi) hi = v; }
      let cur = poly; for (let k = Math.floor(lo / s) + 1; k * s < hi; k++) { const [a, b] = split(cur, f, k * s); if (a.length >= 3) next.push(a); cur = b; if (cur.length < 3) break; }
      if (cur.length >= 3) next.push(cur); }
    pieces = next; }
  const out = []; for (const p of pieces) { if (area2(p) < 1e-6) continue; for (let i = 1; i < p.length - 1; i++) out.push(p[0], p[i], p[i + 1]); }
  return out;
}
// Push a draped copy of the triangle (a, b, c are [x, z]) through emit(x, y, z), y = groundY + lift.
export function drapeTriangle(T, a, b, c, lift, emit) {
  for (const p of clipToRaster(T, [a, b, c])) emit(p[0], groundY(T, p[0], p[1]) + lift, p[1]);
}
