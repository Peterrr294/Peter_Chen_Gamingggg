// REBOOT-01 2D Plan: code-drawn Nolli figure-ground plans for the 12 built-in City DNAs (PLAN-02).
// Logical frame 256 x 256 units (north up unless META.north rotates the arrow), rendered at the canvas resolution.
// Strict figure-ground: built mass is solid ink, every public void (street, square, court) is vellum, water is flat
// slate, parks are flat sage. No shadows, outlines, window dots, tree blobs or scattered speckles.
// Every plan is procedural: zero external images or map tiles. Morphology is abstracted from public knowledge of
// each city's street pattern, water and landmarks; the city id seeds only the fine grain.
import { templateOf } from './core/cityRegistry.js';

const TAU = Math.PI * 2;
const D = Math.PI / 180;
const BIG = [[-420, -420], [420, -420], [420, 420], [-420, 420]];
const C = {
  ground: '#F6F4EE', ink: '#18191C', water: '#C8D6E2', edge: '#8DA3B8', green: '#E3EBE0',
  deep: '#9EB5CA', shallow: '#B9CAD8', accent: '#2563EB', waterInk: '#4E6A82',
};

// span: metres across the 256-unit frame (scale bar); north: rotation of the north arrow (radians, clockwise).
const META = {
  manhattan: { span: 4000, north: -29 * D, sub: 'Midtown grid, Broadway, Central Park' },
  chicago: { span: 3200, sub: 'The Loop, river fork, lakefront' },
  barcelona: { span: 3600, north: 45 * D, sub: 'Eixample, Diagonal, Ciutat Vella' },
  paris: { span: 6000, sub: 'Seine, etoiles, Haussmann blocks' },
  venice: { span: 3400, sub: 'Canal Grande, rii, campi, San Marco' },
  amsterdam: { span: 2800, sub: 'Grachtengordel canal rings, Amstel' },
  santorini: { span: 1500, sub: 'Fira on the caldera rim' },
  lisbon: { span: 2200, sub: 'Baixa grid, Alfama, Tagus front' },
  kyoto: { span: 3400, sub: 'Heian-kyo grid, Kamo-gawa, Gosho' },
  tokyo: { span: 18000, sub: 'Yamanote loop, palace moat, arterials' },
  fez: { span: 1900, sub: 'Fes el-Bali medina, derbs, riads' },
  singapore: { span: 4200, sub: 'Marina Bay, CBD, green corridors' },
};

// ---------- geometry ----------
const rngOf = id => {
  let s = [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
function smooth(pts, closed = false, seg = 8) {
  const n = pts.length, out = [];
  const P = i => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let s = 0; s < seg; s++) {
      const t = s / seg, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(q => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t2
        + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * t3)));
    }
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
function resample(pts, step) {
  const out = []; let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay);
    if (!L) continue;
    for (let t = carry; t < L; t += step) out.push([ax + (bx - ax) * t / L, ay + (by - ay) * t / L, Math.atan2(by - ay, bx - ax)]);
    carry = (carry - L) % step; if (carry < 0) carry += step;
  }
  return out;
}
const path = (pts, closed = true) => {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (closed) p.closePath();
  return p;
};
const pip = (pts, x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const area = pts => pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0) / 2;
const bbox = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ell = (cx, cy, rx, ry, rot = 0, n = 48) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a);
  return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
});
const arcPts = (cx, cy, r, a0, a1, n = 72) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const ann = (cx, cy, r0, r1, a0, a1) => [...arcPts(cx, cy, r1, a0, a1), ...arcPts(cx, cy, r0, a1, a0)];
const rotRect = (cx, cy, w, h, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
};
const octagon = (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c],
  [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
// Inset a convex polygon by d (perimeter block -> light court). Returns null when the inset collapses.
function inset(poly, d) {
  const n = poly.length, A = area(poly), s = Math.sign(A) || 1, L = [];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % n], l = Math.hypot(bx - ax, by - ay);
    if (l < 1e-6) return null;
    const dx = (bx - ax) / l, dy = (by - ay) / l, nx = -dy * s, ny = dx * s;
    L.push([ax + nx * d, ay + ny * d, dx, dy]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const [px, py, dx, dy] = L[(i + n - 1) % n], [qx, qy, ex, ey] = L[i], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((qx - px) * ey - (qy - py) * ex) / den, v = [px + dx * t, py + dy * t];
    if (!pip(poly, v[0], v[1])) return null;
    out.push(v);
  }
  const B = area(out);
  return Math.sign(B) === s && Math.abs(B) < Math.abs(A) ? out : null;
}

// ---------- figure-ground kit ----------
function kit(g, city) {
  const R = rngOf(city.id);
  const rnd = (a, b) => a + (b - a) * R();
  const P = s => (s instanceof Path2D ? s : path(s, true));
  const k = { g, R, rnd };

  k.fill = (s, col, rule = 'nonzero') => { g.fillStyle = col; g.fill(P(s), rule); };
  k.mass = s => k.fill(s, C.ink);
  k.voidF = s => k.fill(s, C.ground);
  k.line = (pts, col, w, dash = null, closed = false, cap = 'round') => {
    const p = pts instanceof Path2D ? pts : path(pts, closed);
    g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round';
    if (dash) g.setLineDash(dash);
    g.stroke(p); g.restore();
  };
  // A street / alley carved out of the built mass: a plain vellum stroke.
  k.carve = (pts, w, closed = false, cap = 'round') => k.line(pts, C.ground, w, null, closed, cap);
  k.land = s => { k.fill(s, C.ground); k.line(P(s), C.edge, 0.4); };
  k.water = (s, o = {}) => {
    const p = P(s);
    if (o.quay) k.line(p, C.ground, 2 * o.quay);
    k.fill(p, o.fill ?? C.water);
    if (o.edge !== false) k.line(p, C.edge, 0.4);
  };
  k.green = (s, buf = 1) => { const p = P(s); if (buf) k.line(p, C.ground, 2 * buf); k.fill(p, C.green); };
  // Rivers / canals as centre-lines in three passes (quay void, edge, water) so forks join seamlessly.
  k.rivers = (list, o = {}) => {
    const ps = list.map(r => ({ w: r.w, p: path(r.pts, false) }));
    const q = o.quay ?? 1;
    g.save(); g.lineJoin = 'round'; g.lineCap = 'butt';
    if (q) for (const r of ps) { g.strokeStyle = C.ground; g.lineWidth = r.w + 2 * q; g.stroke(r.p); }
    for (const r of ps) { g.strokeStyle = C.edge; g.lineWidth = r.w + 0.8; g.stroke(r.p); }
    for (const r of ps) { g.strokeStyle = C.water; g.lineWidth = r.w; g.stroke(r.p); }
    g.restore();
  };
  // Rotated block grid. shape(w, h, i, j) gives a local polygon; court insets a light court; at(b, x, y) maps local -> frame.
  k.rgrid = o => {
    const { ox = 128, oy = 128, ang = 0, pX, pY = pX, bw, bh = bw, ext = 200 } = o;
    const c = Math.cos(ang), s = Math.sin(ang), mass = new Path2D(), voids = new Path2D(), list = [];
    const ni = Math.ceil(ext / pX), nj = Math.ceil(ext / pY);
    for (let i = -ni; i <= ni; i++) for (let j = -nj; j <= nj; j++) {
      const lx = i * pX, ly = j * pY, wx = ox + c * lx - s * ly, wy = oy + s * lx + c * ly;
      if (o.skip && o.skip(wx, wy, i, j)) continue;
      const at = (x, y) => [wx + c * x - s * y, wy + s * x + c * y];
      const poly = (o.shape ? o.shape(bw, bh, i, j) : rect(-bw / 2, -bh / 2, bw, bh)).map(([x, y]) => at(x, y));
      mass.addPath(path(poly));
      const d = typeof o.court === 'function' ? o.court(i, j) : o.court;
      if (d > 0) { const cc = inset(poly, d); if (cc) voids.addPath(path(cc)); }
      list.push({ poly, wx, wy, i, j, at });
    }
    g.save(); if (o.region) g.clip(P(o.region));
    k.fill(mass, C.ink); k.fill(voids, C.ground);
    if (o.decorate) list.forEach(o.decorate);
    g.restore(); return list;
  };
  // Irregular fabric: solid mass carved by a lightly jittered straight street lattice, with optional perimeter courts.
  k.fabric = (region, o) => {
    const px = o.pitch, py = o.pitchY ?? px, jit = o.jit ?? 0.15, a = o.ang ?? 0, ca = Math.cos(a), sa = Math.sin(a);
    const bb = region ? bbox(region) : [0, 0, 256, 256];
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, half = Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) / 2 + 2 * px;
    const ni = Math.ceil((2 * half) / px), nj = Math.ceil((2 * half) / py), N = [];
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const lx = -half + i * px + rnd(-jit, jit) * px, ly = -half + j * py + rnd(-jit, jit) * py;
      N.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
    }
    const at = (i, j) => N[i * (nj + 1) + j], net = new Path2D(), keep = o.keep ?? 1;
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const p = at(i, j);
      if (i < ni && R() < keep * (o.keepX ?? 1)) { const q = at(i + 1, j); net.moveTo(p[0], p[1]); net.lineTo(q[0], q[1]); }
      if (j < nj && R() < keep * (o.keepY ?? 1)) { const q = at(i, j + 1); net.moveTo(p[0], p[1]); net.lineTo(q[0], q[1]); }
    }
    g.save(); if (region) g.clip(P(region));
    k.fill(region ?? BIG, C.ink);
    k.carve(net, o.w ?? 1.2);
    if (o.court) {
      const cp = new Path2D();
      for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) if (R() < o.court.p) {
        const cc = inset([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], (o.w ?? 1.2) / 2 + o.court.d);
        if (cc && Math.abs(area(cc)) > (o.court.min ?? 1.5)) cp.addPath(path(cc));
      }
      k.fill(cp, C.ground);
    }
    g.restore();
  };
  k.label = (t, x, y, o = {}) => {
    const size = o.size ?? 3.6;
    g.save(); g.translate(x, y); if (o.ang) g.rotate(o.ang);
    g.font = `${o.weight ?? 700} ${size}px 'Helvetica Neue', Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${(o.track ?? 0.22) * size}px`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.halo !== null) { g.strokeStyle = o.halo ?? C.ground; g.lineWidth = o.hw ?? size * 0.55; g.lineJoin = 'round'; g.strokeText(t, 0, 0); }
    g.fillStyle = o.color ?? C.ink; g.fillText(t, 0, 0);
    g.restore();
  };
  k.wlabel = (t, x, y, o = {}) => k.label(t, x, y, { color: C.waterInk, halo: null, weight: 600, ...o });
  return k;
}

// ---------- the 12 city plans ----------
const PLANS = {
  manhattan(k) {
    const { g } = k;
    k.fill(BIG, C.water);
    g.save(); g.translate(128, 128); g.rotate(29 * D); g.scale(1.5, 1.5); g.translate(-5, 40); // local y runs up-island (avenue direction)
    const island = smooth([[-46, -320], [-50, -160], [-53, -40], [-54, 60], [-50, 170], [-58, 320], [54, 320], [50, 190], [45, 90], [42, 20], [46, -60], [52, -160], [60, -320]], true, 6);
    k.land([[-400, -400], [-74, -400], [-77, -120], [-75, 90], [-70, 400], [-400, 400]]);
    k.land([[400, -400], [84, -400], [78, -140], [80, -10], [74, 110], [80, 400], [400, 400]]);
    k.land(island);
    k.land(ell(65, -30, 2.4, 44));
    k.rgrid({ ox: -46.25, oy: 0, pX: 11.5, pY: 3.8, bw: 9.7, bh: 2.8, ext: 200, region: island, skip: (x, y) => x > -7 && x < 19 && y < -67 });
    k.carve([[52, 200], [-6, -69], [-30, -200]], 1.6); // Broadway
    k.voidF(ell(-6, -69, 3.2, 3.2)); // Columbus Circle
    k.green(rect(-5, -260, 22, 191), 0);
    k.water(ell(6, -112, 8, 9));
    k.line(island, C.edge, 0.4, null, true);
    k.label('CENTRAL PARK', 6, -84, { ang: -Math.PI / 2, size: 3.4, halo: null });
    k.wlabel('HUDSON RIVER', -64, -60, { ang: -Math.PI / 2, size: 3.6 });
    k.wlabel('EAST RIVER', 61, -20, { ang: -Math.PI / 2, size: 2.4 });
    g.restore();
  },

  chicago(k) {
    const lake = [[212, -10], [211, 60], [215, 100], [213, 170], [217, 266], [300, 266], [300, -10]];
    const park = [[184, 99], [212, 99], [213, 226], [184, 226]];
    const inLoop = (x, y) => x > 108 && x < 168 && y > 84 && y < 144;
    k.rgrid({ ox: 6, oy: 6, pX: 12, bw: 9.6, ext: 270, skip: (x, y) => x > 210 || pip(park, x, y),
      decorate: b => { if (!inLoop(b.wx, b.wy)) k.carve([b.at(0, -4.8), b.at(0, 4.8)], 0.55, false, 'butt'); } }); // alleys
    k.green(park, 1.2);
    k.water(lake, { quay: 1.4 });
    k.land(rect(214, 66, 34, 4.4));
    k.mass(rect(240, 66.8, 6.5, 2.8));
    k.rivers([{ pts: [[220, 72], [150, 72], [96, 72]], w: 5 }, { pts: smooth([[96, 72], [88, 40], [80, -6]]), w: 4.4 },
      { pts: smooth([[96, 72], [99, 130], [94, 190], [100, 264]]), w: 4.6 }], { quay: 1.2 });
    k.line(rect(108, 84, 60, 60), C.ink, 0.55, [2, 1.3], true, 'butt'); // elevated Loop
    k.wlabel('LAKE MICHIGAN', 236, 150, { ang: -Math.PI / 2, size: 4.2 });
    k.label('THE LOOP', 138, 114, { size: 4 });
    k.label('CHICAGO RIVER', 156, 65, { size: 2.8 });
  },

  barcelona(k) {
    const sea = [[262, 112], [214, 160], [176, 196], [146, 224], [118, 262], [262, 262]];
    const cv = [[-6, 170], [52, 170], [68, 172], [100, 198], [126, 236], [130, 262], [-6, 262]];
    const sagrada = [147, 77];
    k.rgrid({ ox: 7, oy: 7, pX: 14, bw: 11.2, ext: 270, shape: (w, h) => octagon(w, h, 2.6),
      court: () => (k.R() < 0.1 ? 0 : 2.8),
      skip: (x, y) => pip(sea, x, y) || (x === 63 && y === 161) || (x === sagrada[0] && y === sagrada[1]) });
    const sx = sagrada[0], sy = sagrada[1];
    k.mass(rect(sx - 1.6, sy - 7.5, 3.2, 15)); k.mass(rect(sx - 6, sy - 3.4, 12, 3.2));
    k.carve([[-4, 42.3], [262, 152.5]], 4.2); // Avinguda Diagonal
    k.carve([[-4, 154], [262, 154]], 4); // Gran Via
    k.carve([[70, -4], [70, 154]], 3.4); // Passeig de Gracia
    k.voidF(ell(196, 125.2, 8, 8)); k.green(ell(196, 125.2, 5, 5), 0); // Glories
    k.carve(cv, 5, true);
    k.fabric(cv, { pitch: 6.4, jit: 0.22, w: 0.9, keep: 0.86, ang: 0.5, court: { p: 0.25, d: 0.9, min: 0.8 } });
    k.carve([[62, 170], [124, 246]], 2.6); // La Rambla
    k.water(sea, { quay: 2 });
    k.label('EIXAMPLE', 112, 30, { size: 4.4 });
    k.label('AVINGUDA DIAGONAL', 92, 82.4, { ang: Math.atan2(110.2, 266), size: 2.6, halo: null });
    k.label('CIUTAT VELLA', 42, 214, { size: 3.4 });
  },

  paris(k) {
    k.fabric(null, { pitch: 15, jit: 0.12, w: 1.5, keep: 0.96, ang: 0.12, court: { p: 0.8, d: 3.4, min: 6 } });
    const star = (cx, cy, n, len, w, a0, r) => {
      for (let i = 0; i < n; i++) { const a = a0 + (i * TAU) / n; k.carve([[cx, cy], [cx + len * Math.cos(a), cy + len * Math.sin(a)]], w, false, 'butt'); }
      k.voidF(ell(cx, cy, r, r));
    };
    star(54, 84, 12, 80, 2.6, 0.12, 6.5); k.mass(rect(52.5, 82.5, 3, 3)); // Etoile + Arc
    star(236, 136, 10, 60, 2.4, 0.3, 5); // Nation
    star(194, 150, 7, 40, 2.2, 0.5, 4); // Bastille
    star(184, 86, 7, 36, 2.2, 0.2, 4); // Republique
    k.carve([[54, 84], [106, 112]], 4.2); // Champs-Elysees
    k.voidF(rotRect(106, 112, 11, 11, 0.49)); // Concorde
    k.carve(smooth([[100, 100], [124, 84], [154, 78], [184, 86], [198, 116], [194, 150]]), 2.8); // Grands Boulevards
    k.carve(smooth([[78, 150], [110, 160], [146, 160], [170, 156]]), 2.6); // Saint-Germain
    k.green(rotRect(121, 119.5, 22, 8, 0.49));
    k.green(rect(128, 170, 16, 12));
    k.green(rotRect(84, 172, 24, 8, -0.4));
    k.rivers([{ pts: smooth([[262, 178], [214, 160], [176, 146], [150, 140], [120, 134], [98, 131], [78, 138], [60, 156], [48, 182], [30, 214], [10, 240], [-6, 250]]), w: 8 }], { quay: 1.6 });
    k.voidF(ell(158, 142, 12, 3, -0.22)); k.mass(ell(158, 142, 10.6, 2.1, -0.22));
    k.voidF(ell(178, 147, 6, 2.8, -0.33)); k.mass(ell(178, 147, 4.8, 1.9, -0.33));
    k.label('ETOILE', 54, 71, { size: 3.6 });
    k.wlabel('LA SEINE', 230, 166, { ang: 0.36, size: 3 });
    k.label('ILE DE LA CITE', 154, 133, { size: 2.6 });
  },

  venice(k) {
    k.fill(BIG, C.water);
    const isl = smooth([[22, 150], [40, 118], [80, 100], [130, 96], [175, 104], [215, 118], [240, 140], [232, 166], [200, 178], [160, 184], [120, 196], [78, 198], [40, 184]], true, 8);
    const giu = smooth([[30, 220], [80, 212], [124, 206], [150, 210], [148, 221], [100, 228], [56, 232], [28, 228]], true, 6);
    k.fill(rect(-6, 148.6, 30, 2.6), C.ground); // rail and road bridge
    k.land(isl); k.land(giu);
    k.fabric(isl, { pitch: 6.4, jit: 0.22, w: 0.8, keep: 0.8, ang: 0.25, court: { p: 0.05, d: 0.8, min: 0.8 } });
    k.fabric(giu, { pitch: 5.6, jit: 0.2, w: 0.8, keep: 0.8, ang: -0.1 });
    for (const [x, y, w, h, a] of [[70, 150, 7, 5, 0.2], [108, 140, 6, 6, 0], [150, 124, 7, 5, -0.2], [198, 142, 6, 5, 0.3], [88, 116, 5, 6, 0.1], [178, 122, 5, 5, 0]]) k.voidF(rotRect(x, y, w, h, a)); // campi
    k.voidF(rect(166, 158, 26, 6)); k.voidF(rect(186, 158, 6, 24)); // Piazza San Marco + Piazzetta
    k.mass(rect(184, 152, 7, 6)); // basilica
    k.water(rect(214, 128, 14, 13)); // Arsenale basin
    k.rivers([[[60, 104], [70, 140], [56, 196]], [[150, 98], [160, 130], [150, 160]], [[200, 108], [206, 150], [214, 180]], [[90, 178], [100, 150]], [[118, 100], [124, 112]]].map(p => ({ pts: smooth(p), w: 1.6 })), { quay: 0 });
    k.rivers([{ pts: smooth([[14, 141], [34, 136], [62, 124], [96, 112], [126, 116], [138, 132], [120, 150], [104, 166], [124, 180], [146, 188], [160, 205]]), w: 5 }], { quay: 0.7 });
    k.line(isl, C.edge, 0.45, null, true); k.line(giu, C.edge, 0.45, null, true);
    k.wlabel('LAGUNA VENETA', 128, 50, { size: 4.4 });
    k.label('CANAL GRANDE', 92, 103, { size: 2.8 });
    k.wlabel('BACINO DI SAN MARCO', 196, 198, { size: 2.6 });
  },

  amsterdam(k) {
    const cx = 128, cy = 20, R = [36, 52, 68, 84, 110], W = [3.4, 3.6, 3.6, 3.6, 5.2], Q = 1.3;
    k.fabric(null, { pitch: 11, jit: 0.08, w: 1.6, court: { p: 0.85, d: 2.2, min: 3 } });
    k.voidF(arcPts(cx, cy, 116, 0, Math.PI));
    for (let i = 0; i < 4; i++) {
      const r0 = R[i] + W[i] / 2 + Q, r1 = R[i + 1] - W[i + 1] / 2 - Q, d = Math.min(4.4, (r1 - r0) / 2 - 1.2);
      k.mass(ann(cx, cy, r0, r0 + d, 0, Math.PI)); k.mass(ann(cx, cy, r1 - d, r1, 0, Math.PI));
      k.fill(ann(cx, cy, r0 + d, r1 - d, 0, Math.PI), C.green); // canal-house gardens
    }
    k.fabric(arcPts(cx, cy, 34.4, 0, Math.PI), { pitch: 6, jit: 0.22, w: 0.8, keep: 0.86, court: { p: 0.12, d: 0.6, min: 0.6 } });
    for (let a = 0.13; a < Math.PI - 0.1; a += 0.21) k.carve([[cx + 33 * Math.cos(a), cy + 33 * Math.sin(a)], [cx + 113 * Math.cos(a), cy + 113 * Math.sin(a)]], 1.3, false, 'butt');
    k.voidF(rect(120, 34, 15, 8)); // Dam
    k.rivers([...R.map((r, i) => ({ pts: arcPts(cx, cy, r, -0.03, Math.PI + 0.03), w: W[i] })), { pts: [[128, 12], [128, 33]], w: 3.6 },
      { pts: smooth([[176, 264], [170, 210], [162, 160], [152, 118], [142, 76], [134, 46], [130, 34]]), w: 6 }], { quay: Q });
    k.water([[-10, -10], [266, -10], [266, 18], [-10, 18]], { quay: 1.4 });
    k.land(rect(92, 3, 72, 11)); k.mass(rect(98, 6, 60, 5)); // Centraal Station
    k.green(rotRect(54, 178, 46, 9, -0.32));
    k.wlabel('IJ', 40, 9, { size: 4.4 });
    k.label('CANAL RING', 128, 99, { size: 3.2 });
    k.wlabel('AMSTEL', 169.6, 214, { ang: -1.45, size: 3 });
  },

  santorini(k) {
    const cx = -190, cy = 128, R = 240, a0 = -0.72, a1 = 0.72;
    const coast = arcPts(cx, cy, R, a0, a1, 140);
    k.fill([[-20, -40], ...coast, [-20, 300]], C.deep);
    k.fill([...coast, ...arcPts(cx, cy, R - 12, a1, a0, 140)], C.shallow);
    k.line(coast, C.edge, 0.5);
    for (const d of [5, 10, 14.5]) k.line(arcPts(cx, cy, R + d, a0, a1, 140), C.edge, 0.3);
    k.line(arcPts(cx, cy, R + 18, a0, a1, 140), C.ink, 0.6); // caldera rim
    // fields on the plateau (flat sage voids)
    for (const [x, y, w, h, a] of [[196, 40, 24, 14, 0.1], [224, 62, 20, 16, -0.08], [200, 196, 26, 14, 0.12], [230, 176, 18, 18, 0], [214, 112, 16, 22, 0.05]]) k.green(rotRect(x, y, w, h, a), 0);
    k.line(smooth([[166, -4], [160, 70], [168, 150], [158, 262]]), C.ink, 0.5); // ridge road
    // stepped Cycladic rows along the rim, broken by radial stair lanes
    const lanes = [16, 34, 52, 70, 88, 104, 120, 136, 152, 170, 188, 206, 224];
    const domes = [];
    const rows = y => Math.round(3 + 10 * Math.exp(-(((y - 140) / 62) ** 2)) + 5 * Math.exp(-(((y - 22) / 22) ** 2)));
    const foot = new Path2D();
    for (let row = 0; row < 13; row++) {
      if (row === 5) continue; // ridge lane (Ypapantis)
      const r = R + 21 + row * 4.4;
      for (let s = -r * 0.55 + k.rnd(0, 3); ; ) {
        const len = k.rnd(2.6, 5.4), a = (s + len / 2) / r; s += len + 0.75;
        if (a > 0.6) break;
        const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
        if (y < -4 || row >= rows(y) || lanes.some(l => Math.abs(y - l) < 1.1)) continue;
        foot.addPath(path(rotRect(x, y, 3.0, len, a)));
        if (row < 2 && k.R() < 0.12) domes.push([x, y]);
      }
    }
    k.fill(foot, C.ink);
    for (const [x, y] of domes) k.fill(ell(x, y, 1.15, 1.15), C.accent);
    // Karavolades stair: zigzag up the cliff from the old port
    const zig = []; for (let i = 0; i <= 8; i++) { const r = R + i * 2.2, y = 197 - i * 1.6 + (i % 2 ? 3 : -3); zig.push([cx + Math.sqrt(r * r - (y - cy) ** 2), y]); }
    k.line(zig, C.ink, 0.45);
    k.land(rotRect(36, 201, 9, 2.4, 0.3)); k.mass(rect(41, 196, 3, 2.2));
    k.wlabel('CALDERA', 16, 128, { ang: -Math.PI / 2, size: 4.6, track: 0.5 });
    k.label('FIRA', 146, 128, { size: 5.2, track: 0.45 });
    k.wlabel('OLD PORT', 22, 212, { size: 2.6 });
  },

  lisbon(k) {
    const BA = [[0, 58], [86, 66], [90, 178], [70, 206], [0, 206]];
    const AF = [[158, 70], [200, 58], [262, 52], [262, 206], [156, 206], [160, 150]];
    const BX = rect(96, 96, 56, 82);
    k.fabric(null, { pitch: 12, jit: 0.12, w: 1.6, ang: -0.2, court: { p: 0.75, d: 2.3, min: 3 } });
    for (const r of [BA, AF, BX]) { k.carve(r, 3, true); k.voidF(r); }
    k.rgrid({ ox: 40, oy: 120, ang: -0.1, pX: 7.4, pY: 12.4, bw: 5.8, bh: 10.6, region: BA });
    k.fabric(AF, { pitch: 6.6, jit: 0.24, w: 0.9, keep: 0.84, ang: 0.4, court: { p: 0.06, d: 0.8, min: 0.8 } });
    k.rgrid({ ox: 118.8, oy: 137, pX: 10.4, pY: 14.6, bw: 8.6, bh: 12.8, court: 2.6, region: BX });
    k.voidF(rect(98, 78, 24, 17)); k.voidF(rect(126, 80, 20, 14)); // Rossio, Figueira
    k.carve([[112, 80], [100, 30], [94, -4]], 5); k.line([[112, 80], [100, 30], [94, -4]], C.green, 1.4); // Avenida da Liberdade
    const cast = [[180, 98], [200, 92], [214, 102], [210, 120], [190, 124], [178, 114]];
    k.carve(cast, 3, true); k.green(cast, 0); k.line(cast, C.ink, 1.4, null, true); k.mass(rect(192, 102, 8, 7));
    k.carve([[-4, 208], [262, 208]], 4);
    k.water([[-10, 213], [266, 213], [266, 266], [-10, 266]]);
    k.voidF(rect(96, 178, 56, 34)); // Praca do Comercio
    k.mass(rect(96, 178, 5, 30)); k.mass(rect(147, 178, 5, 30)); k.mass(rect(96, 178, 26.5, 5)); k.mass(rect(125.5, 178, 26.5, 5));
    k.mass(ell(124, 197, 1.1, 1.1));
    k.label('BAIXA', 124, 150, { size: 3.6 });
    k.label('ALFAMA', 214, 170, { size: 3.8 });
    k.wlabel('RIO TEJO', 124, 230, { size: 4, track: 0.5 });
  },

  kyoto(k) {
    const gosho = rect(98, 8, 56, 62);
    // machiya strips: short lot notches mark the narrow frontages; the inset core is the shared inner court
    const tsubo = b => {
      for (const t of [-2.2, 2.2]) for (const [p, q] of [[[t, -6.1], [t, -4.2]], [[t, 6.1], [t, 4.2]], [[-6.1, t], [-4.2, t]], [[6.1, t], [4.2, t]]]) k.carve([b.at(...p), b.at(...q)], 0.45, false, 'butt');
    };
    k.rgrid({ ox: 7, oy: 7, pX: 14, bw: 12.2, ext: 270, court: 3.4, decorate: tsubo,
      skip: (x, y) => x > 196 || pip(gosho, x, y) || (x > 40 && x < 74 && y > 96 && y < 128) });
    for (const x of [98, 84]) k.carve([[x, -4], [x, 262]], 3); // Karasuma, Horikawa
    for (const y of [84, 168, 224]) k.carve([[-4, y], [200, y]], 3); // Oike, Shijo, Gojo
    k.green(gosho, 1.2); k.mass(rect(114, 16, 24, 30)); k.voidF(rect(118, 21, 16, 20));
    k.water(rect(42, 98, 28, 28)); k.green(rect(45.5, 101.5, 21, 21), 0); k.mass(rect(50, 106, 9, 8)); // Nijo-jo
    k.green([[242, 40], [262, 30], [262, 262], [242, 262], [236, 180], [242, 120]], 0); // Higashiyama hills
    k.fabric([[216, 60], [242, 52], [238, 120], [244, 180], [240, 262], [218, 262], [220, 120]], { pitch: 7, jit: 0.24, w: 0.9, keep: 0.88, court: { p: 0.06, d: 0.8, min: 0.8 } });
    k.rivers([{ pts: smooth([[208, -4], [206, 50], [209, 120], [206, 190], [210, 264]]), w: 7 }, { pts: smooth([[206, 50], [222, 26], [236, -4]]), w: 5 }], { quay: 2.5 });
    k.wlabel('KAMO-GAWA', 207.8, 150, { ang: -Math.PI / 2, size: 3 });
    k.label('KYOTO GOSHO', 126, 58, { size: 3.2, halo: null });
    k.label('NIJO-JO', 56, 92, { size: 3 });
  },

  tokyo(k) {
    const pal = [143, 118];
    k.fabric(null, { pitch: 6.4, jit: 0.16, w: 0.9, keep: 0.97, ang: 0.15 });
    for (let i = 0; i < 8; i++) { const a = 0.2 + (i * TAU) / 8; k.carve([pal, [pal[0] + 220 * Math.cos(a), pal[1] + 220 * Math.sin(a)]], 2.6, false, 'butt'); }
    k.carve(ell(143, 118, 40, 36), 1.8, true); k.carve(ell(143, 118, 84, 78), 2, true);
    const loop = smooth([[160, 120], [161, 104], [167, 68], [160, 42], [146, 28], [130, 30], [100, 34], [67, 41], [66, 80], [68, 111], [72, 132], [84, 163], [96, 186], [110, 198], [141, 212], [150, 192], [152, 158], [157, 132]], true, 8);
    k.carve(loop, 3.4, true); k.line(loop, C.ink, 0.5, [1.6, 1.2], true, 'butt'); // Yamanote line
    for (const [x, y, rx, ry] of [[62, 124, 6, 10], [84, 117, 7, 3.6], [162, 58, 6, 7]]) k.green(ell(x, y, rx, ry));
    for (const [x, y] of [[68, 111], [84, 163], [67, 41], [167, 68], [160, 120]]) k.voidF(rect(x - 3, y - 2, 6, 4)); // station plazas
    k.water([[180, 262], [184, 214], [204, 198], [232, 186], [262, 176], [262, 262]], { quay: 1.4 });
    k.rivers([{ pts: smooth([[186, -4], [184, 40], [180, 80], [178, 120], [176, 160], [180, 192], [188, 214]]), w: 4.6 }], { quay: 0.8 });
    k.water(ell(143, 118, 13.5, 12), { quay: 1.2 }); k.green(ell(143, 118, 10.5, 9), 0); k.mass(rect(139, 115, 6, 4));
    k.label('IMPERIAL PALACE', 143, 101, { size: 3 });
    k.label('SHINJUKU', 50, 104, { size: 3 });
    k.wlabel('TOKYO BAY', 226, 214, { size: 3.6 });
  },

  fez(k) {
    const { R, rnd } = k;
    const med = smooth(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU, r = 96 + rnd(-5, 5); return [130 + r * Math.cos(a), 124 + r * 0.98 * Math.sin(a)]; }), true, 6);
    k.green(ell(58, 20, 26, 9, -0.25), 0); k.green(ell(228, 212, 18, 8, 0.2), 0); // cemeteries outside the walls
    k.mass(med);
    k.g.save(); k.g.clip(path(med));
    const riad = new Path2D();
    for (let x = 30; x < 236; x += 10) for (let y = 24; y < 228; y += 10) if (R() < 0.3) {
      const px = x + rnd(-2.5, 2.5), py = y + rnd(-2.5, 2.5), s = rnd(2.6, 3.6);
      riad.addPath(path(rotRect(px, py, s, s * rnd(0.85, 1.2), rnd(-0.3, 0.3))));
    }
    k.fill(riad, C.ground);
    const walk = (p, a, len, w, depth) => {
      const pts = [p]; let q = p, ang = a;
      for (let s = 0; s < 3; s++) {
        ang += rnd(-0.4, 0.4); q = [q[0] + (Math.cos(ang) * len) / 3, q[1] + (Math.sin(ang) * len) / 3]; pts.push(q);
        if (depth > 0 && R() < 0.5) walk(q, ang + (R() < 0.5 ? -1 : 1) * rnd(1.0, 1.4), len * rnd(0.5, 0.7), w * 0.78, depth - 1);
      }
      k.carve(pts, w);
    };
    const spines = [[[30, 112], [56, 116], [76, 114], [96, 122], [116, 124], [136, 128]], [[34, 120], [60, 130], [86, 134], [110, 136], [130, 134]],
      [[136, 128], [160, 124], [190, 120], [226, 118]], [[136, 128], [132, 96], [124, 64], [118, 26]], [[136, 128], [140, 160], [132, 196], [128, 224]]];
    for (const sp of spines) {
      resample(sp, 8).forEach(([x, y, a], i) => walk([x, y], a + (i % 2 ? 1 : -1) * rnd(1.1, 1.6), rnd(14, 24), 1.4, 2));
    }
    for (const sp of spines) k.carve(sp, 2.5);
    k.voidF(rect(127.5, 124.5, 25, 19)); k.mass(rect(129, 126, 22, 16)); k.voidF(rect(134, 127.5, 12, 5.5)); // Al-Qarawiyyin + sahn
    k.g.restore();
    k.rivers([{ pts: smooth([[150, -4], [146, 60], [156, 120], [150, 180], [158, 264]]), w: 2.6 }], { quay: 1 });
    k.line(med, C.ink, 2.4, null, true); // walls
    k.voidF(rect(30, 109.5, 8, 5)); k.carve([[-4, 112], [36, 112]], 1.9); // Bab Boujloud
    k.label('FES EL-BALI', 96, 62, { size: 3.6 });
    k.label('AL-QARAWIYYIN', 140, 150, { size: 2.8 });
    k.label('BAB BOUJLOUD', 36, 102, { size: 2.6 });
  },

  singapore(k) {
    const cbd = [[96, 140], [134, 154], [144, 176], [158, 194], [164, 214], [162, 232], [110, 232], [88, 214], [84, 176]];
    k.fabric(null, { pitch: 13, jit: 0.1, w: 1.8, ang: -0.1, court: { p: 0.35, d: 2.8, min: 4 } });
    k.carve(cbd, 3.2, true); k.voidF(cbd);
    k.rgrid({ ox: 124, oy: 190, ang: -0.35, pX: 15, bw: 11, region: cbd, decorate: b => {
      if (k.R() < 0.6) { const sx = k.R() < 0.5 ? -1 : 1, sy = k.R() < 0.5 ? -1 : 1; k.voidF([b.at(sx * 5.5, sy * 5.5), b.at(sx * 1, sy * 5.5), b.at(sx * 1, sy * 1), b.at(sx * 5.5, sy * 1)]); }
    } }); // podium blocks with tower-base plazas
    for (const c of [[[-4, 40], [40, 58], [76, 80]], [[96, 90], [124, 104], [150, 116]]]) { k.carve(smooth(c), 9); k.line(smooth(c), C.green, 7); } // green corridors
    k.green(ell(86, 84, 12, 9, 0.3), 1.2); // Fort Canning
    k.green(rect(144, 106, 16, 12), 1.2); // Padang
    k.voidF(rect(210, 142, 34, 40)); k.voidF(ell(178, 128, 10, 6));
    k.mass(ell(174, 128, 3.4, 3.4)); k.mass(ell(182, 128, 3.4, 3.4)); // Esplanade
    k.mass(rotRect(217, 162, 4.2, 26, 0.05)); for (const y of [151, 162, 173]) k.mass(rotRect(228, y, 9, 4, 0.08)); // Marina Bay Sands
    k.green([[206, 190], [250, 184], [254, 226], [210, 230]], 1.4); // Gardens by the Bay
    k.water(smooth([[-10, 236], [60, 232], [120, 236], [166, 236], [170, 214], [160, 192], [146, 176], [138, 162], [146, 150], [170, 138], [196, 142], [212, 156], [210, 176], [198, 188], [200, 214], [200, 234], [266, 230], [266, 266], [-10, 266]], true, 6), { quay: 1.6 });
    k.rivers([{ pts: smooth([[-4, 92], [30, 98], [60, 104], [86, 112], [104, 126], [122, 136], [140, 150], [152, 158]]), w: 5 }], { quay: 1.2 });
    k.wlabel('MARINA BAY', 178, 166, { size: 3.2 });
    k.label('CBD', 120, 200, { size: 4.4 });
    k.wlabel('SINGAPORE STRAIT', 110, 248, { size: 3.2, track: 0.35 });
  },
};

// ---------- frame: neatline, north arrow, scale bar, cartouche ----------
function finish(k, city, meta) {
  const { g } = k;
  g.fillStyle = C.ground; g.fillRect(0, 0, 256, 4); g.fillRect(0, 252, 256, 4); g.fillRect(0, 0, 4, 256); g.fillRect(252, 0, 4, 256);
  g.strokeStyle = C.ink; g.lineWidth = 0.5; g.strokeRect(4, 4, 248, 248);
  // North arrow (rotated where the plan is drawn street-up rather than north-up).
  g.save(); g.translate(238, 22); g.rotate(meta.north ?? 0);
  k.fill(ell(0, 0, 7, 7), C.ground); k.line(ell(0, 0, 7, 7), C.ink, 0.3, null, true);
  k.fill([[0, -5.4], [2.3, 3.4], [0, 1.8]], C.ground); k.fill([[0, -5.4], [-2.3, 3.4], [0, 1.8]], C.ink);
  k.line([[0, -5.4], [2.3, 3.4], [0, 1.8], [-2.3, 3.4], [0, -5.4]], C.ink, 0.25);
  k.label('N', 0, -9.8, { size: 3.6, track: 0, hw: 1.4 });
  g.restore();
  // Scale bar.
  const mpu = meta.span / 256, nice = [25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
  const m = nice.filter(n => n / mpu <= 52).pop() ?? 25, L = m / mpu, sx = 12, sy = 243;
  k.fill(rect(sx - 4, sy - 7.6, L + 20, 12.6), C.ground); k.line(rect(sx - 4, sy - 7.6, L + 20, 12.6), C.ink, 0.25, null, true);
  for (let i = 0; i < 4; i++) k.fill(rect(sx + (i * L) / 4, sy, L / 4, 1.5), i % 2 ? C.ground : C.ink);
  k.line(rect(sx, sy, L, 1.5), C.ink, 0.22, null, true);
  k.label('0', sx, sy - 3, { size: 2.6, halo: null, track: 0 });
  k.label(m >= 1000 ? `${m / 1000} km` : `${m} m`, sx + L, sy - 3, { size: 2.6, halo: null, track: 0 });
  // Cartouche.
  const name = (city.name ?? city.id).toUpperCase(), sub = meta.sub;
  g.save(); g.font = "700 5.6px 'Helvetica Neue', Arial, sans-serif"; if ('letterSpacing' in g) g.letterSpacing = '1.4px';
  const w1 = g.measureText(name).width; g.font = "500 3px 'Helvetica Neue', Arial, sans-serif"; if ('letterSpacing' in g) g.letterSpacing = '0.3px';
  const w = Math.max(w1, g.measureText(sub).width) + 10; g.restore();
  const cx = 248 - w, cy = 231.5;
  k.fill(rect(cx, cy, w, 16.5), C.ground); k.line(rect(cx, cy, w, 16.5), C.ink, 0.4, null, true);
  k.line([[cx + 2, cy + 10.2], [cx + w - 2, cy + 10.2]], C.ink, 0.15);
  k.label(name, cx + w / 2, cy + 5.6, { size: 5.6, halo: null, track: 0.25 });
  k.label(sub, cx + w / 2, cy + 13.4, { size: 3, weight: 500, halo: null, track: 0.1 });
}

export function drawCityPlan(cv, city) {
  const g = cv.getContext('2d');
  const n = cv.width, px = n / 256;
  g.save();
  g.setTransform(px, 0, 0, px, 0, 0);
  g.lineJoin = 'round';
  const k = kit(g, city);
  k.fill([[0, 0], [256, 0], [256, 256], [0, 256]], C.ground);
  const id = PLANS[city.id] ? city.id : PLANS[templateOf(city.id)] ? templateOf(city.id) : 'manhattan';
  g.save(); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); PLANS[id](k); g.restore();
  finish(k, city, META[id]);
  g.restore();
}
