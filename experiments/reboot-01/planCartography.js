// REBOOT-01 2D Plan: code-drawn architectural figure-ground cartography for the 12 built-in City DNAs.
// Logical frame 256 x 256 units (north up), rendered at the canvas resolution (1024 px in the card modal).
// Every plan is procedural: zero external images or map tiles. Real urban morphology is abstracted from
// public knowledge of each city's street pattern, water and landmarks; seeds only jitter fine grain.
import { templateOf } from './core/cityRegistry.js';

const TAU = Math.PI * 2;
const BIG = [[-420, -420], [420, -420], [420, 420], [-420, 420]];
const C = {
  paper: '#f4f0e6', ink: '#2c3036', water: '#a9c8d2', wline: 'rgba(56,102,120,0.30)', bank: '#55808e',
  green: '#c9d8a9', greenEdge: '#8ea576', tree: '#6c8f5d', court: '#ebe3d1', shadow: 'rgba(36,30,22,0.38)',
  label: '#2f3339', waterLabel: '#3c6676', parkLabel: '#3e5a34',
};

// Spatial frame of each plan: metres spanned by the 256-unit square (scale bar) and the cartouche line.
const META = {
  manhattan: { span: 4600, sub: 'Midtown grid, Broadway, Central Park' },
  chicago: { span: 3200, sub: 'The Loop, river fork, lakefront' },
  barcelona: { span: 2600, sub: 'Eixample, Diagonal, Ciutat Vella' },
  paris: { span: 6000, sub: 'Seine, etoiles, Haussmann blocks' },
  venice: { span: 3400, sub: 'Canal Grande, rii, campi, San Marco' },
  amsterdam: { span: 2800, sub: 'Grachtengordel canal rings, Amstel' },
  santorini: { span: 1500, sub: 'Fira on the caldera rim' },
  lisbon: { span: 2200, sub: 'Baixa grid, Alfama, Tagus front' },
  kyoto: { span: 3400, sub: 'Heian-kyo grid, Kamo-gawa, Gosho' },
  tokyo: { span: 14000, sub: 'Yamanote loop, palace moat, stations' },
  fez: { span: 1900, sub: 'Fes el-Bali medina, derbs, riads' },
  singapore: { span: 4200, sub: 'Marina Bay, CBD, green connectors' },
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
const normals = pts => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
});
const offsetLine = (pts, d) => { const N = normals(pts); return pts.map((p, i) => [p[0] + N[i][0] * d, p[1] + N[i][1] * d]); };
function resample(pts, step) {
  const out = []; let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay);
    if (!L) continue;
    const nx = -(by - ay) / L, ny = (bx - ax) / L;
    for (let t = carry; t < L; t += step) out.push([ax + (bx - ax) * t / L, ay + (by - ay) * t / L, nx, ny]);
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
const bbox = pts => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [1e9, 1e9, -1e9, -1e9]);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ell = (cx, cy, rx, ry, rot = 0, n = 44) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a);
  return [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
});
const arcPts = (cx, cy, r, a0, a1, n = 64) => Array.from({ length: n + 1 }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const rotRect = (cx, cy, w, h, a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
};

// ---------- cartographic kit ----------
function kit(g, city, px) {
  const R = rngOf(city.id);
  const rnd = (a, b) => a + (b - a) * R();
  const P = s => (s instanceof Path2D ? s : path(s, true));
  const k = { g, R, rnd, px, P };

  k.fill = (s, col, sc = null, sw = 0.3, rule = 'nonzero') => {
    const p = P(s); g.fillStyle = col; g.fill(p, rule);
    if (sc) { g.strokeStyle = sc; g.lineWidth = sw; g.stroke(p); }
  };
  k.line = (pts, col, w, dash = null, closed = false, cap = 'round') => {
    const p = pts instanceof Path2D ? pts : path(pts, closed);
    g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round';
    if (dash) g.setLineDash(dash);
    g.stroke(p); g.restore();
  };
  // Building / block mass: figure with a soft south-east cast shadow (device-space, so light is constant on screen).
  k.mass = (s, col, o = {}) => {
    const p = P(s), sh = o.sh ?? 0.55;
    g.save(); g.shadowColor = o.shadow ?? C.shadow; g.shadowOffsetX = g.shadowOffsetY = sh * px; g.shadowBlur = (o.blur ?? 0.5) * px;
    g.fillStyle = col; g.fill(p, o.rule ?? 'nonzero'); g.restore();
    if (o.edge !== null) { g.strokeStyle = o.edge ?? 'rgba(30,28,26,0.5)'; g.lineWidth = o.ew ?? 0.18; g.stroke(p); }
  };
  // Carve a street out of a mass (Nolli figure-ground): shaded north-west kerb, paper surface.
  k.carve = (s, w, col = C.paper) => {
    const p = s instanceof Path2D ? s : path(s, false);
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(36,30,22,0.30)'; g.lineWidth = w + 0.25; g.stroke(p);
    g.translate(0.28, 0.28); g.strokeStyle = col; g.lineWidth = w; g.stroke(p);
    g.restore();
  };
  // Water body with cartographic waterlining parallel to its shore.
  k.water = (s, o = {}) => {
    const p = P(s), fill = o.fill ?? C.water;
    g.fillStyle = fill; g.fill(p);
    g.save(); g.clip(p); g.lineJoin = 'round';
    for (const d of [...(o.lines ?? [1.2, 2.6, 4.6])].sort((a, b) => b - a)) {
      g.strokeStyle = o.wline ?? C.wline; g.lineWidth = 2 * d + 0.32; g.stroke(p);
      g.strokeStyle = fill; g.lineWidth = 2 * d - 0.32; g.stroke(p);
    }
    g.restore();
    if (o.bank !== null) { g.strokeStyle = o.bank ?? C.bank; g.lineWidth = o.bw ?? 0.55; g.stroke(p); }
  };
  // Open sea around land polygons: sea fill, waterlines hugging every coast, then the land on top.
  k.sea = (lands, o = {}) => {
    const fill = o.fill ?? C.water;
    g.fillStyle = fill; g.fill(P(BIG));
    const lp = lands.map(l => P(l));
    g.save(); g.lineJoin = 'round';
    for (const d of [...(o.lines ?? [1.4, 3.0, 5.2, 8.2])].sort((a, b) => b - a)) {
      for (const p of lp) { g.strokeStyle = o.wline ?? C.wline; g.lineWidth = 2 * d + 0.32; g.stroke(p); }
      for (const p of lp) { g.strokeStyle = fill; g.lineWidth = 2 * d - 0.32; g.stroke(p); }
    }
    g.restore();
    for (const p of lp) { g.fillStyle = o.land ?? C.paper; g.fill(p); }
    for (const p of lp) { g.strokeStyle = o.bank ?? C.bank; g.lineWidth = o.bw ?? 0.6; g.stroke(p); }
  };
  // Rivers / canals as cased centre-lines so forks and junctions join seamlessly.
  k.rivers = (list, o = {}) => {
    g.save(); g.lineJoin = 'round'; g.lineCap = o.cap ?? 'butt';
    const ps = list.map(r => ({ ...r, p: path(r.pts, !!r.closed) }));
    if (o.verge) for (const r of ps) { g.strokeStyle = o.verge; g.lineWidth = r.w + (o.vw ?? 6); g.stroke(r.p); }
    for (const r of ps) { g.strokeStyle = o.bank ?? C.bank; g.lineWidth = r.w + 0.7; g.stroke(r.p); }
    for (const r of ps) { g.strokeStyle = o.fill ?? C.water; g.lineWidth = r.w; g.stroke(r.p); }
    if (o.ring !== false) for (const r of ps) if (r.w > 3) {
      g.strokeStyle = C.wline; g.lineWidth = r.w - 1.5; g.stroke(r.p);
      g.strokeStyle = o.fill ?? C.water; g.lineWidth = r.w - 1.85; g.stroke(r.p);
    }
    g.restore();
  };
  k.trees = (list, col = C.tree) => {
    if (!list.length) return;
    const sh = new Path2D(), cn = new Path2D(), hl = new Path2D();
    for (const [x, y, r] of list) {
      sh.moveTo(x + 1.45 * r, y + 0.55 * r); sh.arc(x + 0.45 * r, y + 0.55 * r, r, 0, TAU);
      cn.moveTo(x + r, y); cn.arc(x, y, r, 0, TAU);
      hl.moveTo(x + 0.2 * r, y - 0.3 * r); hl.arc(x - 0.25 * r, y - 0.3 * r, 0.45 * r, 0, TAU);
    }
    g.fillStyle = 'rgba(40,52,34,0.26)'; g.fill(sh);
    g.fillStyle = col; g.fill(cn);
    g.strokeStyle = 'rgba(38,54,32,0.45)'; g.lineWidth = 0.14; g.stroke(cn);
    g.fillStyle = 'rgba(236,244,210,0.32)'; g.fill(hl);
  };
  k.treeRow = (pts, offs, step = 3, r = 0.95, col) => {
    const out = [];
    for (const [x, y, nx, ny] of resample(pts, step)) for (const s of offs) out.push([x + nx * s, y + ny * s, r]);
    k.trees(out, col);
  };
  k.park = (pts, o = {}) => {
    const p = P(pts);
    g.fillStyle = o.fill ?? C.green; g.fill(p);
    g.save(); g.clip(p);
    if (o.paths) for (const q of o.paths) k.line(q, o.pathCol ?? '#f2ecdc', o.pw ?? 0.8);
    if (o.inner) o.inner();
    const bb = bbox(pts), n = Math.round((bb[2] - bb[0]) * (bb[3] - bb[1]) * (o.trees ?? 0.06)), list = [];
    for (let i = 0; i < n; i++) {
      const x = rnd(bb[0], bb[2]), y = rnd(bb[1], bb[3]);
      if (pip(pts, x, y) && !(o.avoid && o.avoid(x, y))) list.push([x, y, rnd(o.r0 ?? 0.8, o.r1 ?? 1.5)]);
    }
    k.trees(list, o.tree);
    g.restore();
    if (o.edge !== null) { g.strokeStyle = o.edge ?? C.greenEdge; g.lineWidth = 0.35; g.stroke(p); }
  };
  k.road = (pts, w, o = {}) => {
    const line = o.smooth ? smooth(pts) : pts, p = path(line, !!o.closed);
    g.save(); g.lineCap = o.cap ?? 'round'; g.lineJoin = 'round';
    g.strokeStyle = o.casing ?? 'rgba(74,66,54,0.72)'; g.lineWidth = w + 0.5; g.stroke(p);
    g.strokeStyle = o.fill ?? '#fdfbf5'; g.lineWidth = w; g.stroke(p);
    if (o.center) { g.setLineDash([1.6, 1.6]); g.strokeStyle = o.center; g.lineWidth = 0.25; g.stroke(p); }
    g.restore();
    if (o.trees) k.treeRow(line, w >= 3 ? [-(w / 2 - 0.85), w / 2 - 0.85] : [-(w / 2 + 0.9), w / 2 + 0.9], o.step ?? 2.6, o.tr ?? 0.8);
  };
  k.rail = (pts, w = 1.0, closed = false, col = '#2b2f35') => {
    const p = path(pts, closed);
    g.save(); g.lineJoin = 'round';
    g.strokeStyle = col; g.lineWidth = w; g.stroke(p);
    g.setLineDash([1.8, 1.8]); g.strokeStyle = '#f7f4ec'; g.lineWidth = w * 0.5; g.stroke(p);
    g.restore();
  };
  k.label = (t, x, y, o = {}) => {
    const size = o.size ?? 4.4;
    g.save(); g.translate(x, y); if (o.ang) g.rotate(o.ang);
    g.font = o.serif ? `italic ${o.weight ?? 500} ${size}px Georgia, 'Times New Roman', serif`
      : `${o.weight ?? 700} ${size}px 'Helvetica Neue', Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${(o.track ?? 0.14) * size}px`;
    g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
    if (o.halo !== null) { g.strokeStyle = o.halo ?? 'rgba(246,242,233,0.9)'; g.lineWidth = o.hw ?? size * 0.4; g.lineJoin = 'round'; g.strokeText(t, 0, 0); }
    g.fillStyle = o.color ?? C.label; g.fillText(t, 0, 0);
    g.restore();
  };
  k.contours = (list, col = 'rgba(122,92,62,0.42)', w = 0.32, dash = null) => list.forEach(c => k.line(c, col, w, dash, true));
  k.hatch = (s, ang, gap, col, w = 0.22) => {
    g.save(); g.clip(P(s)); g.translate(128, 128); g.rotate(ang); g.beginPath();
    for (let x = -380; x < 380; x += gap) { g.moveTo(x, -380); g.lineTo(x, 380); }
    g.strokeStyle = col; g.lineWidth = w; g.stroke(); g.restore();
  };
  // Regular block grid in a (rotated) frame; skip(wx, wy) tests block centres in the caller's frame.
  k.grid = o => {
    const { ang = 0, ox = 128, oy = 128, pitchX, pitchY, bw, bh, ext = 190 } = o;
    g.save(); if (o.region) g.clip(P(o.region));
    const c = Math.cos(ang), s = Math.sin(ang);
    g.translate(ox, oy); g.rotate(ang);
    const blocks = new Path2D(), list = [];
    const ni = Math.ceil(ext / pitchX), nj = Math.ceil(ext / pitchY);
    for (let i = -ni; i <= ni; i++) for (let j = -nj; j <= nj; j++) {
      const lx = i * pitchX, ly = j * pitchY, wx = ox + c * lx - s * ly, wy = oy + s * lx + c * ly;
      if (o.skip && o.skip(wx, wy, i, j)) continue;
      const b = o.shape ? o.shape(lx - bw / 2, ly - bh / 2, bw, bh, i, j) : rect(lx - bw / 2, ly - bh / 2, bw, bh);
      blocks.addPath(path(b)); list.push({ x: lx - bw / 2, y: ly - bh / 2, w: bw, h: bh, i, j, wx, wy });
    }
    k.mass(blocks, o.color, { edge: o.edge, sh: o.sh });
    if (o.decorate) list.forEach(o.decorate);
    g.restore(); return list;
  };
  // Organic fabric: solid mass carved by a jittered, partly broken lane mesh with light courts.
  k.organic = (region, o) => {
    const pitch = o.pitch ?? 8, jit = o.jit ?? 0.32, bb = bbox(region);
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2, a = o.ang ?? 0, ca = Math.cos(a), sa = Math.sin(a);
    const half = Math.hypot(bb[2] - bb[0], bb[3] - bb[1]) / 2 + pitch;
    g.save(); g.clip(P(region));
    k.mass(region, o.color, { edge: null });
    const n = Math.ceil((2 * half) / pitch) + 1, N = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const lx = -half + i * pitch + rnd(-jit, jit) * pitch, ly = -half + j * pitch + rnd(-jit, jit) * pitch;
      N.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
    }
    const at = (i, j) => N[i * (n + 1) + j], net = new Path2D(), keep = o.keep ?? 0.8;
    const seg = (p, q) => {
      net.moveTo(p[0], p[1]);
      net.quadraticCurveTo((p[0] + q[0]) / 2 + rnd(-1, 1) * pitch * 0.16, (p[1] + q[1]) / 2 + rnd(-1, 1) * pitch * 0.16, q[0], q[1]);
    };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      if (i < n && R() < keep) seg(at(i, j), at(i + 1, j));
      if (j < n && R() < keep * (o.keepY ?? 1)) seg(at(i, j), at(i, j + 1));
    }
    k.carve(net, o.w ?? 1.0);
    if (o.courts) {
      const cp = new Path2D();
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R() < o.courts) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        const m = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]), sz = pitch * rnd(0.14, 0.24);
        cp.addPath(path(rotRect(m[0], m[1], sz * 1.2, sz, a)));
      }
      k.fill(cp, o.courtCol ?? C.court, 'rgba(40,32,24,0.35)', 0.15);
    }
    g.restore();
  };
  return k;
}

// ---------- the 12 city plans ----------
const PLANS = {
  manhattan(k) {
    const { g, R, rnd } = k;
    const rot = (29 * Math.PI) / 180;
    g.save(); g.translate(128, 128); g.rotate(rot); g.translate(-2, 46);
    const island = smooth([[-50, -260], [-55, -150], [-58, -80], [-59, -10], [-57, 60], [-55, 130], [-60, 260], [56, 260], [52, 150], [50, 90], [46, 30], [47, -20], [52, -90], [58, -150], [62, -260]], true, 6);
    const nj = [[-340, -340], [-86, -340], [-82, -150], [-88, -40], [-84, 60], [-88, 140], [-82, 340], [-340, 340]];
    const qb = [[340, -340], [90, -340], [84, -150], [79, -80], [85, -20], [77, 60], [83, 150], [87, 340], [340, 340]];
    const rvi = smooth([[63.5, -96], [67, -97], [70, -34], [67.5, -14], [65.5, -16]], true, 4);
    k.sea([island, nj, qb, rvi], { lines: [1.3, 2.9, 5.0, 7.8] });
    k.grid({ region: nj, ang: 0.2, ox: -170, oy: 0, pitchX: 11, pitchY: 8, bw: 8.4, bh: 5.6, ext: 260, color: '#d2ccbf', edge: null, sh: 0.25 });
    k.grid({ region: qb, ang: -0.34, ox: 170, oy: 0, pitchX: 10, pitchY: 8.6, bw: 7.6, bh: 6.2, ext: 260, color: '#d2ccbf', edge: null, sh: 0.25 });
    k.grid({ region: rvi, ang: 0.05, ox: 66, oy: -50, pitchX: 4, pitchY: 6, bw: 2.4, bh: 4, ext: 60, color: '#9aa2ab', edge: null });
    // Commissioners' Grid: 11 avenues x numbered cross streets (3.6 units per street, major streets wider).
    const A = i => -56 + i * 9.8, Y = n => -40 + (59 - n) * 3.6;
    const MAJOR = new Set([14, 23, 34, 42, 57, 59, 72, 79, 86, 96, 110]);
    const blocks = new Path2D(), dark = new Path2D(), yards = new Path2D(), towers = new Path2D();
    g.save(); g.clip(k.P(island));
    for (let i = 0; i < 11; i++) for (let n = 0; n < 130; n++) {
      if (i >= 4 && i <= 6 && n >= 59) continue; // Central Park, 59th St northwards
      if (n < 14 && i < 6) continue; // Greenwich Village, drawn as its own fabric
      const x0 = A(i) + 0.95, x1 = A(i + 1) - 0.95;
      const y0 = Y(n + 1) + (MAJOR.has(n + 1) ? 0.85 : 0.45), y1 = Y(n) - (MAJOR.has(n) ? 0.85 : 0.45);
      const mid = n >= 28 && n < 60;
      (mid ? dark : blocks).rect(x0, y0, x1 - x0, y1 - y0);
      yards.rect(x0 + 1.4, (y0 + y1) / 2 - 0.14, x1 - x0 - 2.8, 0.28);
      if (mid && R() < 0.5) { const w = rnd(1.8, 4), x = rnd(x0 + 0.2, x1 - w - 0.2); towers.rect(x, y0 + 0.25, w, y1 - y0 - 0.5); }
    }
    k.mass(blocks, '#7d8793'); k.mass(dark, '#5f6974');
    k.fill(yards, 'rgba(222,226,222,0.55)');
    k.mass(towers, '#3a434d', { sh: 1.2, blur: 0.9, edge: null });
    k.organic([[-66, Y(14) + 0.85], [A(6) - 0.95, Y(14) + 0.85], [A(6) - 0.95, 280], [-66, 280]], { pitch: 6, jit: 0.3, keep: 0.93, w: 1.0, color: '#7d8793', ang: -rot, courts: 0.25 });
    g.restore();
    // Highways along both shores and the Hudson piers.
    k.road(smooth([[-49, -260], [-53.5, -150], [-56.5, -80], [-57.5, -10], [-55.5, 60], [-53.5, 130], [-58, 260]]), 1.5);
    k.road(smooth([[54, 260], [50, 150], [48, 90], [44, 30], [45, -20], [50, -90], [56, -150], [60, -260]]), 1.5);
    for (let y = 30; y < 200; y += 11) k.mass(rect(-70, y, 11.5, 2.4), '#bdb5a5', { sh: 0.3, edge: 'rgba(40,40,40,0.5)' });
    // Central Park: Reservoir, Great Lawn, the Lake, Sheep Meadow, the Pond; transverse roads.
    const cx = (A(4) + A(7)) / 2;
    const cp = [[A(4) + 0.6, -300], [A(7) - 0.6, -300], [A(7) - 0.6, Y(59) - 0.6], [A(4) + 0.6, Y(59) - 0.6]];
    const avoid = (x, y) => Math.hypot((x - cx) / 12.5, (y + 138) / 16) < 1 || Math.hypot((x - cx) / 9.5, (y + 102) / 7.5) < 1
      || Math.hypot((x - cx + 2) / 9, (y + 76) / 7) < 1 || Math.hypot((x - cx + 5) / 6, (y + 53) / 4.5) < 1;
    k.park(cp, {
      trees: 0.1, avoid,
      paths: [smooth([[A(4) + 1.5, -41], [cx - 12, -60], [cx - 13, -100], [cx - 12.5, -150], [cx - 13, -300]]),
        smooth([[A(7) - 1.5, -41], [cx + 12, -80], [cx + 13, -130], [cx + 12, -300]]), [[A(4), Y(66)], [A(7), Y(65)]], [[A(4), Y(80)], [A(7), Y(79)]], [[A(4), Y(97)], [A(7), Y(97)]]],
      inner: () => {
        k.water(smooth([[cx - 11, -148], [cx + 2, -155], [cx + 12, -142], [cx + 10, -124], [cx - 4, -120], [cx - 12, -130]], true, 6), { lines: [0.8], bw: 0.4 });
        k.fill(ell(cx - 0.5, -102, 8.6, 6.6), '#dde7c0', '#a9b98e', 0.3);
        k.water(smooth([[cx - 10, -78], [cx - 2, -84], [cx + 6, -76], [cx - 1, -70], [cx - 8, -68]], true, 5), { lines: [0.7], bw: 0.4 });
        k.fill(ell(cx - 5, -53, 5.4, 3.8), '#dde7c0', '#a9b98e', 0.3);
        k.water(smooth([[cx + 6, -46], [cx + 11, -48], [cx + 12, -43], [cx + 7, -42]], true, 4), { lines: [], bw: 0.35 });
      },
    });
    // Small parks of the grid.
    k.park(rect(A(5) + 0.95, Y(42) + 0.85, 8, 5.6), { trees: 0.5, r0: 0.5, r1: 0.9 }); // Bryant Park
    k.park(rect(A(6) + 0.95, Y(26) + 0.45, 7.9, 9.6), { trees: 0.45, r0: 0.5, r1: 0.9 }); // Madison Square
    k.park(rect(A(7) + 0.95, Y(17) + 0.45, 7.9, 9.9), { trees: 0.45, r0: 0.5, r1: 0.9 }); // Union Square
    // Broadway, the diagonal that breaks the grid, with its bowtie squares.
    const bway = smooth([[16, 280], [14, 160], [13, 122], [4, 89.6], [-7, 50], [-16.8, 10], [-26.6, -40], [-31, -80], [-37, -150], [-42, -300]], false, 6);
    g.save(); g.clip(k.P(island)); k.carve(bway, 1.6, '#fbf7ee'); g.restore();
    k.line(bway, 'rgba(160,140,100,0.7)', 0.25, [1.2, 1.2]);
    for (const [x, y] of [[-16.8, 10], [-7, 50], [4, 89.6]]) k.fill(ell(x, y, 1.6, 4.2, -0.24), '#f7f2e6', '#9d9380', 0.22);
    k.fill(ell(-26.6, -40, 2.5, 2.5), '#f7f2e6', C.ink, 0.35);
    // Landmarks: Empire State, Chrysler, Grand Central, Rockefeller Center, UN, Hudson Yards.
    k.mass(rect(-5.6, Y(34) + 0.6, 6.4, 2.5), '#4b545f', { sh: 0.8 });
    k.mass(rect(-3.6, Y(34) + 0.95, 2.4, 1.8), '#1f252b', { sh: 2.2, blur: 1.2 });
    k.mass(rect(A(8) + 1.4, Y(43) + 0.7, 2.4, 2.2), '#1f252b', { sh: 2.0, blur: 1.2 });
    k.mass(rect(A(7) + 1.4, Y(43) + 0.6, 6.8, 2.6), '#c9c2b2', { sh: 0.5 });
    k.fill(rect(A(5) + 1.6, Y(51) + 1, 6.6, 9.6), '#e9e2d2', 'rgba(40,40,40,0.4)', 0.2);
    k.mass(rect(A(5) + 2.4, Y(50) + 0.6, 1.6, 6), '#1f252b', { sh: 1.8, blur: 1 });
    k.mass(rect(A(10) + 3.8, Y(48), 1.6, 9), '#1f252b', { sh: 1.8, blur: 1 });
    for (const [dx, dy] of [[1, 0], [4.5, 1], [2, 4]]) k.mass(rect(A(0) + 1 + dx, Y(33) + dy, 2.4, 2.4), '#1f252b', { sh: 1.8, blur: 1 });
    // Labels (local frame; -rot gives screen-horizontal text).
    const H = -rot;
    k.label('HUDSON RIVER', -72, 30, { serif: true, size: 6.4, ang: -Math.PI / 2, color: C.waterLabel, halo: null, track: 0.3 });
    k.label('EAST RIVER', 64, 100, { serif: true, size: 5.2, ang: -Math.PI / 2, color: C.waterLabel, halo: null, track: 0.3 });
    k.label('CENTRAL PARK', cx + 1, -90, { size: 4.6, ang: -Math.PI / 2, color: C.parkLabel, track: 0.25, halo: 'rgba(214,226,186,0.9)' });
    k.label('BROADWAY', -12.4, 31, { size: 3.2, ang: Math.atan2(-40, -9.8), color: '#5a3f24' });
    k.label('TIMES SQ', -27, 9, { size: 3.4, ang: H });
    k.label('EMPIRE STATE', 4, 60, { size: 3.1, ang: H });
    k.label('MIDTOWN', 28, 34, { size: 5, ang: H, track: 0.3 });
    k.label('UPPER WEST SIDE', -38, -118, { size: 3.8, ang: -Math.PI / 2, track: 0.25 });
    k.label('UPPER EAST SIDE', 34, -110, { size: 3.8, ang: -Math.PI / 2, track: 0.25 });
    k.label('GREENWICH VILLAGE', -22, 140, { size: 3.6, ang: H });
    k.label('NEW JERSEY', -120, 20, { size: 4.2, ang: H, color: '#837b6d' });
    k.label('QUEENS', 118, -50, { size: 4.2, ang: H, color: '#837b6d' });
    g.restore();
  },

  chicago(k) {
    const { R, rnd } = k;
    const land = [[-20, -20], [203, -20], [205, 20], [209, 48], [208, 58], [211, 74], [207, 92], [216, 100], [218, 180], [216, 232], [211, 280], [-20, 280]];
    const pier = [[208, 59], [252, 59.5], [252, 65.5], [208, 66]];
    k.sea([land, pier], { lines: [1.4, 3.2, 5.6, 8.6, 12.5] });
    const inLoop = (x, y) => x > 104 && x < 180 && y > 90 && y < 196;
    const skip = (x, y) => x > 201 || (x > 181 && y > 94 && y < 236) || (x > 186 && y < 34);
    const bl = new Path2D(), dk = new Path2D(), tw = new Path2D(), al = new Path2D();
    for (let m = -1; m < 13; m++) for (let j = -6; j < 10; j++) {
      const x = 181.5 - 17 * (m + 1), y = 93.5 + 17 * j;
      if (skip(x + 7, y + 7)) continue;
      const loop = inLoop(x + 7, y + 7), t = loop ? dk : bl;
      t.rect(x, y, 14, 14); al.rect(x, y + 6.65, 14, 0.7);
      if (loop) for (let q = 0; q < 2; q++) if (R() < 0.75) { const w = rnd(3, 6.5); tw.rect(x + rnd(0.4, 13.6 - w), y + q * 7.4 + 0.4, w, 5.8); }
    }
    k.mass(bl, '#8692a0'); k.mass(dk, '#5d6874');
    k.fill(al, '#ece6d6');
    k.mass(tw, '#323a44', { sh: 1.3, blur: 1, edge: null });
    // Grant Park & Millennium Park on lakefront landfill; Lincoln Park to the north.
    k.park([[183, 96], [214, 101], [216.5, 180], [214.5, 234], [183, 234]], {
      trees: 0.09, paths: [[[183, 124], [215, 124]], [[183, 150], [216, 150]], [[183, 188], [216, 188]], [[199, 96], [199, 234]], [[191, 124], [191, 234]], [[207, 124], [207, 234]]],
      inner: () => {
        k.fill(rect(186, 101, 25, 19), '#dde6c4');
        k.fill(ell(193, 108, 3.2, 2, 0), '#d3d8dc', C.ink, 0.3);
        for (let a = -2.6; a <= -0.5; a += 0.35) k.line([[204, 112], [204 + 6 * Math.cos(a), 112 + 6 * Math.sin(a)]], '#8a8f94', 0.3);
        k.water(ell(199, 169, 4.6, 4.6), { lines: [1.2], bw: 0.5 });
      },
      avoid: (x, y) => Math.hypot(x - 199, y - 169) < 6 || (y < 120 && y > 101 && x < 211),
    });
    k.park([[186, -20], [203, -20], [205, 20], [208.5, 34], [191, 34]], { trees: 0.12 });
    // Chicago River: main stem, North and South branches (the Y), with bascule bridges.
    const main = smooth([[209, 84], [180, 83], [150, 84.5], [124, 82], [100, 84]]);
    const north = smooth([[100, 84], [96, 60], [90, 36], [84, 10], [79, -20]]);
    const south = smooth([[100, 84], [104, 110], [102.5, 140], [100, 180], [104, 220], [100, 280]]);
    k.road(offsetLine(main, -5.6), 1.8); // Wacker Drive
    k.rivers([{ pts: main, w: 6.4 }, { pts: north, w: 5 }, { pts: south, w: 5.4 }]);
    for (let x = 180 - 17 * 4; x <= 197; x += 17) k.fill(rect(x - 1.1, 79.6, 2.2, 9), '#f6f1e5', C.ink, 0.3);
    for (let y = 93.5 - 17 * 4 - 1.5; y < 256; y += 17) {
      const sx = y < 84 ? 100 - (84 - y) * 0.2 : 102;
      k.fill(rect(sx - 5, y - 1.1, 10, 2.2), '#f6f1e5', C.ink, 0.3);
    }
    k.road([[200, -20], [203, 30], [207, 56], [205, 92], [212, 102], [213.5, 180], [211, 234], [207, 280]], 2.2, { smooth: true, center: '#b3a78f' });
    k.road([[180, -20], [180, 280]], 2.6, { trees: true });
    k.road([[104, 160.5], [180, 160.5]], 2.4, { trees: true }); // Congress Parkway
    k.rail([[108, 96], [176, 96], [176, 164], [108, 164]], 1.1, true); // the elevated Loop
    // Landmarks: Willis Tower bundled tube, Marina City, Cloud Gate, Navy Pier wheel.
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.mass(rect(110 + i * 2.6, 128 + j * 2.6, 2.5, 2.5), '#151a1f', { sh: 2.6, blur: 1.4, edge: 'rgba(200,200,200,0.4)' });
    for (const x of [146, 154]) { k.mass(ell(x, 77, 2.6, 2.6), '#2a3038', { sh: 1.8 }); k.line(ell(x, 77, 1.4, 1.4), '#9aa3ab', 0.25, null, true); }
    k.fill(ell(244, 62.5, 4.4, 4.4), 'rgba(0,0,0,0)', C.ink, 0.35);
    k.label('LAKE MICHIGAN', 236, 168, { serif: true, size: 7, ang: -Math.PI / 2, color: C.waterLabel, halo: null, track: 0.35 });
    k.label('CHICAGO RIVER', 152, 92, { serif: true, size: 3.4, color: C.waterLabel });
    k.label('NORTH BRANCH', 80, 30, { serif: true, size: 3.2, ang: -1.32, color: C.waterLabel });
    k.label('SOUTH BRANCH', 94, 210, { serif: true, size: 3.2, ang: -Math.PI / 2, color: C.waterLabel });
    k.label('THE LOOP', 142, 132, { size: 6, track: 0.35 });
    k.label('GRANT PARK', 194, 206, { size: 3.6, ang: -Math.PI / 2, color: C.parkLabel, halo: 'rgba(214,226,186,0.9)' });
    k.label('MILLENNIUM PK', 198, 117, { size: 2.6, color: C.parkLabel, halo: 'rgba(214,226,186,0.9)' });
    k.label('NAVY PIER', 230, 54, { size: 3.4 });
    k.label('MICHIGAN AVE', 177, 40, { size: 2.8, ang: -Math.PI / 2 });
    k.label('WILLIS TOWER', 114, 142, { size: 2.8 });
  },

  barcelona(k) {
    const { g, R } = k;
    const land = [[-20, -20], [276, -20], [276, 150], [232, 172], [198, 191], [162, 210], [148, 214], [152, 262], [122, 262], [116, 240], [96, 244], [72, 276], [-20, 276]];
    k.sea([land], { lines: [1.4, 3, 5.2, 8.4, 12.6] });
    const cv = smooth([[-4, 196], [30, 182], [70, 172], [96, 172], [128, 194], [146, 212], [118, 238], [96, 244], [60, 270], [-4, 270]], true, 5);
    const ciutadella = [[132, 190], [160, 176], [172, 194], [150, 210]];
    const sf = [[163.5, 87.5], [184.5, 87.5], [184.5, 108.5], [163.5, 108.5]];
    const pitch = 26, s = 21, ch = 5;
    const oct = (x, y, sz, c) => [[x + c, y], [x + sz - c, y], [x + sz, y + c], [x + sz, y + sz - c], [x + sz - c, y + sz], [x + c, y + sz], [x, y + sz - c], [x, y + c]];
    const blocks = new Path2D(), courts = new Path2D(), full = new Path2D();
    for (let i = -5; i < 7; i++) for (let j = -7; j < 5; j++) {
      const x = 98.5 + i * pitch, y = 150.5 + j * pitch, mx = x + s / 2, my = y + s / 2;
      if (pip(cv, mx, my) || pip(ciutadella, mx, my) || !pip(land, mx, my) || pip(sf, mx, my)) continue;
      if (pip(land, x, y + s) === false || pip(land, x + s, y + s) === false) continue;
      const r = R();
      if (r < 0.12) { full.addPath(path(oct(x, y, s, ch))); continue; }
      blocks.addPath(path(oct(x, y, s, ch)));
      const d = 5.2, open = r > 0.8 ? Math.floor(R() * 4) : -1;
      const inner = oct(x + d, y + d, s - 2 * d, 2.2);
      courts.addPath(path(inner));
      if (open >= 0) courts.addPath(path([rect(x + s / 2 - 3, y - 1, 6, d + 2), rect(x + s - d - 1, y + s / 2 - 3, d + 2, 6), rect(x + s / 2 - 3, y + s - d - 1, 6, d + 2), rect(x - 1, y + s / 2 - 3, d + 2, 6)][open]));
    }
    k.mass(blocks, '#c28d68'); k.mass(full, '#b07a57');
    k.fill(courts, '#dfe3c4', 'rgba(60,50,40,0.35)', 0.18);
    // Ciutat Vella: medieval mesh, La Rambla, Barceloneta's long slabs.
    k.organic(cv, { pitch: 6.2, jit: 0.34, keep: 0.86, w: 0.95, color: '#b9805d', courts: 0.3 });
    k.grid({ region: [[118, 236], [148, 216], [152, 262], [122, 262]], ang: -0.5, ox: 136, oy: 240, pitchX: 3.4, pitchY: 9, bw: 2.4, bh: 8, ext: 40, color: '#b9805d' });
    k.road([[96, 176], [100, 200], [106, 222], [112, 240]], 2.6, { smooth: true, trees: true, step: 2 });
    k.label('LA RAMBLA', 98, 214, { size: 3, ang: 1.32 });
    // Parks and Sagrada Familia.
    k.park(ciutadella, { trees: 0.12, inner: () => k.water(ell(150, 196, 3.4, 2.2, -0.5), { lines: [], bw: 0.35 }) });
    k.park(sf, { trees: 0.12, avoid: (x, y) => Math.abs(x - 174) < 6.5 && Math.abs(y - 98) < 6.5 });
    k.mass([[171.5, 90.5], [176.5, 90.5], [176.5, 94.5], [181, 94.5], [181, 99.5], [176.5, 99.5], [176.5, 106], [171.5, 106], [171.5, 99.5], [167, 99.5], [167, 94.5], [171.5, 94.5]], '#4a3b30', { sh: 1.4, blur: 1 });
    for (const [dx, dy] of [[172.5, 90.5], [175.5, 90.5], [172.5, 105.5], [175.5, 105.5], [174, 97]]) k.mass(ell(dx, dy, 0.9, 0.9), '#2a211c', { sh: 1.6, blur: 1, edge: null });
    k.park(rect(88.5, 164.5, 16, 10), { trees: 0.2, fill: '#e4dfcd' }); // Placa de Catalunya
    k.park([[-20, 206], [14, 214], [26, 240], [16, 276], [-20, 276]], { trees: 0.14 }); // Montjuic
    // Avinguda Diagonal, Gran Via, Meridiana and the Glories node; Passeig de Gracia.
    k.road([[-20, 58], [213, 150]], 5.2, { trees: true, center: '#b9ad95' });
    k.road([[-20, 150.5], [276, 150.5]], 3.6, { trees: true });
    k.road([[213, 150], [276, 104]], 3.8, { trees: true });
    k.road([[96, 164], [96, 96]], 3.4, { trees: true });
    g.save(); k.fill(ell(213, 150, 9, 9), '#fdfbf5', 'rgba(74,66,54,0.72)', 0.5); g.restore();
    k.park(ell(213, 150, 6.4, 6.4), { trees: 0.3 });
    k.label('AVINGUDA DIAGONAL', 70, 76.5, { size: 3.6, ang: Math.atan2(92, 233), track: 0.3 });
    k.label('GRAN VIA', 40, 150.5, { size: 2.8, track: 0.3 });
    k.label('PASSEIG DE GRACIA', 96, 128, { size: 2.6, ang: -Math.PI / 2 });
    k.label('GLORIES', 213, 163, { size: 3.2 });
    k.label('SAGRADA FAMILIA', 174, 113.5, { size: 3 });
    k.label('EIXAMPLE', 150, 40, { size: 6, track: 0.4 });
    k.label('CIUTAT VELLA', 50, 210, { size: 4.2, track: 0.3 });
    k.label('BARCELONETA', 160, 238, { size: 2.8 });
    k.label('MEDITERRANEAN SEA', 214, 226, { serif: true, size: 5.6, ang: -0.48, color: C.waterLabel, halo: null, track: 0.3 });
  },

  paris(k) {
    const { g } = k;
    k.fill(BIG, C.paper);
    k.organic([[-10, -10], [266, -10], [266, 266], [-10, 266]], { pitch: 10.5, jit: 0.3, keep: 0.9, w: 1.1, color: '#a3a6ab', courts: 0.65 });
    // Haussmann boulevards: etoiles radiate from Etoile, Nation, Place d'Italie and Republique.
    const E = [26, 98], N = [236, 170], I = [168, 228], Rp = [180, 88];
    const star = (c, m, L, w, a0 = 0) => { for (let i = 0; i < m; i++) { const a = a0 + (i / m) * TAU; k.carve([[c[0], c[1]], [c[0] + L * Math.cos(a), c[1] + L * Math.sin(a)]], w, '#fbf8f0'); } };
    star(E, 12, 70, 2.3, 0.62); star(N, 10, 48, 2.1, 0.3); star(I, 7, 42, 2.1, 0.2); star(Rp, 6, 40, 2, 0.4);
    const boulevards = [
      [[26, 98], [62, 124]], [[62, 118], [160, 128]],
      smooth([[56, 104], [90, 92], [130, 84], [180, 88], [192, 118], [188, 152]]),
      smooth([[134, 0], [133, 60], [132, 128], [128, 156], [122, 220], [120, 270]]),
      smooth([[66, 150], [100, 160], [130, 152], [160, 146], [186, 152]]),
      [[188, 152], [236, 170]], smooth([[90, 92], [86, 60], [70, 30]]),
    ];
    for (const b of boulevards) k.carve(b, 2.6, '#fbf8f0');
    for (const b of boulevards) k.treeRow(b, [-0.9, 0.9], 2.4, 0.62);
    k.carve(smooth([[0, 205], [40, 214], [80, 210], [120, 220], [170, 228], [200, 220], [256, 222]]), 2.3, '#fbf8f0'); // southern boulevards
    // Gardens.
    k.park(rotRect(80, 120.5, 34, 7.4, -0.08), { trees: 0.12, paths: [[[64, 122], [97, 119]]], avoid: (x, y) => Math.hypot(x - 80, y - 120.5) < 2.5 }); // Tuileries
    k.park(rotRect(45, 190, 8, 34, -0.62), { trees: 0.08, paths: [[[34, 176], [56, 204]]] }); // Champ de Mars
    k.park(rotRect(74, 168, 7, 20, 0), { trees: 0.12, fill: '#dbe3c0' }); // Invalides esplanade
    k.park(rect(104, 178, 16, 14), { trees: 0.12, inner: () => k.water(ell(112, 185, 2.4, 1.6), { lines: [], bw: 0.3 }), avoid: (x, y) => Math.hypot(x - 112, y - 185) < 3.5 }); // Luxembourg
    k.park(rect(158, 168, 16, 12), { trees: 0.12 }); // Jardin des Plantes
    k.park(ell(214, 50, 12, 8, 0.3), { trees: 0.14 }); // Buttes-Chaumont
    k.park(ell(56, 66, 6, 5, 0), { trees: 0.2 }); // Monceau
    k.park(arcPts(25, 162, 9, Math.PI, TAU, 20), { trees: 0.1, fill: '#dde6c2' }); // Trocadero
    // The Seine with Ile de la Cite and Ile Saint-Louis.
    const seine = smooth([[276, 188], [236, 173], [204, 160], [178, 151], [156, 143], [136, 134.5], [110, 129], [86, 126], [66, 131], [50, 145], [38, 161], [24, 177], [10, 196], [-20, 222]]);
    k.road(offsetLine(seine, 5.6), 1.4); k.road(offsetLine(seine, -5.6), 1.4);
    k.rivers([{ pts: seine, w: 7 }]);
    k.treeRow(offsetLine(seine, 4.2), [0], 2.2, 0.6); k.treeRow(offsetLine(seine, -4.2), [0], 2.2, 0.6);
    const cite = smooth([[118, 132], [132, 132.6], [148, 137.5], [140, 139.6], [124, 136.4]], true, 5);
    const louis = smooth([[152, 141], [161, 143], [167, 147], [158, 146]], true, 5);
    k.fill(cite, '#a3a6ab', C.bank, 0.5); k.fill(louis, '#a3a6ab', C.bank, 0.5);
    for (const [x, y] of [[66, 131], [86, 126], [100, 127.5], [116, 130], [128, 133], [144, 140], [170, 148], [196, 157], [40, 159]]) {
      const ang = Math.atan2(y - 128, 0) || 0; void ang;
      k.fill(rotRect(x, y, 1.8, 9, 0.12), '#f4efe2', C.ink, 0.22);
    }
    // Landmarks.
    k.mass([[136, 135], [143, 136.6], [143, 137.6], [141, 137.4], [141, 139], [139.6, 139], [139.6, 137.2], [136, 136.6]], '#3a3f46', { sh: 1, blur: 0.8 }); // Notre-Dame
    k.mass([[98, 113], [118, 115], [117.5, 124], [97, 122], [97.5, 120], [115, 121.6], [115.4, 116.6], [98.4, 115.4]], '#4f555d', { sh: 1, blur: 0.8 }); // Louvre
    k.fill([[104.6, 118.3], [106.4, 118.4], [105.4, 119.8]], '#dfe8ee', C.ink, 0.2);
    k.fill(ell(E[0], E[1], 6.2, 6.2), '#fbf8f0', '#6c6457', 0.4); k.mass(rect(E[0] - 1.6, E[1] - 1, 3.2, 2), '#2d3238', { sh: 1 });
    k.fill(rotRect(63, 123, 7, 7, 0.4), '#fbf8f0', '#6c6457', 0.35);
    k.fill(ell(Rp[0], Rp[1], 3.6, 2.6), '#fbf8f0', '#6c6457', 0.35); k.fill(ell(N[0], N[1], 4.6, 4.6), '#fbf8f0', '#6c6457', 0.35);
    k.fill(ell(188, 152, 3.2, 3.2), '#fbf8f0', '#6c6457', 0.35); k.mass(ell(188, 152, 0.8, 0.8), '#2d3238', { sh: 1.4 });
    k.fill(ell(I[0], I[1], 4.4, 4.4), '#fbf8f0', '#6c6457', 0.35);
    // Eiffel Tower: four legs and a square base.
    k.fill(rotRect(34.5, 176.5, 4.4, 4.4, 0.95), 'rgba(0,0,0,0)', '#2d3238', 0.5);
    const et = rotRect(34.5, 176.5, 4.4, 4.4, 0.95); k.line([et[0], et[2]], '#2d3238', 0.4); k.line([et[1], et[3]], '#2d3238', 0.4);
    k.mass(ell(74, 178.5, 2.2, 2.2), '#3a3f46', { sh: 1.2 }); // Invalides dome
    k.mass(rect(86, 87.5, 6, 4), '#3a3f46', { sh: 1 }); // Opera Garnier
    k.label('LA SEINE', 56, 150, { serif: true, size: 5, ang: 0.9, color: C.waterLabel, halo: null, track: 0.3 });
    k.label('CHAMPS-ELYSEES', 44, 104.5, { size: 3, ang: Math.atan2(26, 36) });
    k.label('ETOILE', 26, 88, { size: 3.2 });
    k.label('LOUVRE', 107, 108.5, { size: 3.2 });
    k.label('TOUR EIFFEL', 26, 186, { size: 3, ang: -0.62 });
    k.label('ILE DE LA CITE', 134, 125.5, { size: 2.8 });
    k.label('LUXEMBOURG', 112, 195.5, { size: 2.8, color: C.parkLabel });
    k.label('OPERA', 89, 83, { size: 3 });
    k.label('REPUBLIQUE', 180, 80, { size: 3 });
    k.label('BASTILLE', 196, 145, { size: 3 });
    k.label('NATION', 236, 180, { size: 3 });
    k.label('MONTMARTRE', 110, 14, { size: 3.6, track: 0.3 });
  },

  venice(k) {
    const { g, R, rnd } = k;
    const isle = smooth([[18, 120], [30, 98], [56, 82], [92, 72], [130, 66], [162, 72], [196, 80], [226, 92], [246, 110], [242, 128], [216, 140], [188, 148], [162, 154], [140, 156], [116, 160], [92, 166], [68, 162], [46, 152], [28, 138]], true, 6);
    const giud = smooth([[30, 180], [70, 175], [120, 171], [142, 172], [140, 180], [110, 184], [60, 188], [32, 188]], true, 5);
    const sgm = smooth([[156, 168], [168, 166], [172, 172], [160, 176]], true, 4);
    const lido = [[250, 190], [276, 150], [276, 276], [236, 276]];
    k.sea([isle, giud, sgm, lido, [[-20, 108], [18, 116], [18, 122], [-20, 116]]], { lines: [1.3, 2.8, 4.8, 7.4, 11] });
    const terracotta = '#c47a5a';
    g.save(); g.clip(k.P(isle));
    k.organic(isle, { pitch: 5.2, jit: 0.36, keep: 0.72, w: 0.7, color: terracotta, courts: 0.25, courtCol: '#ecdfc8' });
    k.organic(giud, { pitch: 5, jit: 0.3, keep: 0.7, w: 0.7, color: terracotta, ang: -0.08 });
    // Rii: a meandering canal mesh across the sestieri.
    const nodes = [];
    for (let x = 20; x < 250; x += 15) for (let y = 70; y < 170; y += 15) { const p = [x + rnd(-5, 5), y + rnd(-5, 5)]; if (pip(isle, p[0], p[1])) nodes.push(p); }
    const rii = [];
    for (const a of nodes) for (const b of nodes) {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (a !== b && a[0] <= b[0] && d < 21 && R() < 0.3) rii.push({ pts: smooth([a, [(a[0] + b[0]) / 2 + rnd(-3, 3), (a[1] + b[1]) / 2 + rnd(-3, 3)], b], false, 5), w: 0.95 });
    }
    k.rivers(rii, { ring: false, bw: 0.4 });
    // Campi: open paved squares with a wellhead.
    for (let i = 0; i < 26; i++) {
      const x = rnd(30, 236), y = rnd(76, 158);
      if (!pip(isle, x, y)) continue;
      const q = rotRect(x, y, rnd(4, 7), rnd(3.4, 5.4), rnd(-0.4, 0.4));
      k.fill(q, '#efe6d3', 'rgba(60,40,30,0.4)', 0.2); k.fill(ell(x, y, 0.45, 0.45), '#6d7880');
    }
    g.restore();
    k.water([[196, 104], [214, 102], [216, 118], [198, 120]], { lines: [0.9], bw: 0.5 }); // Arsenale
    k.park([[222, 124], [240, 116], [244, 126], [226, 136]], { trees: 0.3 }); // Giardini
    // Canal Grande: the reverse-S spine, Rialto & Accademia bridges.
    const gc = smooth([[24, 108], [50, 101], [78, 96], [104, 95], [124, 101], [132, 113], [122, 126], [102, 131], [97, 141], [112, 151], [140, 157], [160, 160]], false, 8);
    k.rivers([{ pts: gc, w: 5.8 }]);
    k.fill(rotRect(126.3, 103.6, 2.6, 6.4, -0.9), '#f4ede0', C.ink, 0.35); // Rialto
    k.fill(rotRect(100, 141.5, 6.4, 2, 0.2), '#f4ede0', C.ink, 0.3); // Accademia
    k.fill(rotRect(46, 101.5, 2, 6.4, 0.25), '#f4ede0', C.ink, 0.3); // Scalzi
    // Piazza San Marco, Basilica (five domes), Campanile, Doge's Palace.
    k.fill([[148, 140], [168, 139], [169, 144], [162, 144], [162, 154], [158, 154.5], [158, 145], [148, 145.5]], '#f2eadb', 'rgba(60,40,30,0.5)', 0.3);
    k.mass(rect(168.4, 138.6, 6, 6.4), '#6f4b3c', { sh: 1 });
    for (const [x, y] of [[171.4, 141.8], [169.8, 141.8], [173, 141.8], [171.4, 140], [171.4, 143.6]]) k.mass(ell(x, y, 0.75, 0.75), '#9aa7a6', { sh: 0.3, edge: 'rgba(30,30,30,0.6)' });
    k.mass(rect(161, 144.6, 1.4, 1.4), '#2f2522', { sh: 1.8 });
    k.mass(rect(163, 145.5, 5.6, 7.6), '#7a5444', { sh: 0.8 }); k.fill(rect(164.4, 146.9, 2.8, 4.8), '#efe6d3');
    // Railway causeway from the mainland, station at the canal head.
    k.rail([[-20, 112], [20, 119]], 1.2);
    k.mass(rect(26, 104, 10, 4), '#5a4a42', { sh: 0.8 });
    k.label('CANAL GRANDE', 76, 90, { serif: true, size: 4, ang: -0.12, color: C.waterLabel });
    k.label('RIALTO', 136, 98, { size: 3.2 });
    k.label('SAN MARCO', 160, 133, { size: 3.6, track: 0.25 });
    k.label('GIUDECCA', 86, 179, { size: 3.4, ang: -0.08, track: 0.3, color: '#4a3326' });
    k.label('S. GIORGIO', 164, 182, { size: 2.6 });
    k.label('ARSENALE', 206, 96, { size: 2.8 });
    k.label('CANNAREGIO', 92, 78, { size: 3.2, track: 0.3, color: '#4a3326' });
    k.label('DORSODURO', 72, 150, { size: 3.2, track: 0.3, color: '#4a3326' });
    k.label('CASTELLO', 210, 130, { size: 3.2, track: 0.3, color: '#4a3326' });
    k.label('LAGUNA VENETA', 120, 32, { serif: true, size: 6.4, color: C.waterLabel, halo: null, track: 0.4 });
    k.label('BACINO DI SAN MARCO', 190, 164, { serif: true, size: 3, color: C.waterLabel, halo: null });
  },

  amsterdam(k) {
    const { g, R, rnd } = k;
    const cx = 128, cy = 24;
    k.fill(BIG, C.paper);
    // Outer 19th-century fabric and the Jordaan oblique grid.
    k.grid({ ang: 0.3, ox: 128, oy: 128, pitchX: 12, pitchY: 9, bw: 9.6, bh: 6.6, ext: 220, color: '#cdb3a3', edge: null, sh: 0.35,
      skip: (x, y) => Math.hypot(x - cx, y - cy) < 158 });
    k.organic(arcPts(cx, cy, 41, -0.05, Math.PI + 0.05, 40), { pitch: 5, jit: 0.3, keep: 0.85, w: 0.75, color: '#a5604a', courts: 0.2 });
    k.organic([...arcPts(cx, cy, 131, 0.06, Math.PI - 0.06, 80), ...arcPts(cx, cy, 155.5, Math.PI - 0.06, 0.06, 80)], { pitch: 6, jit: 0.3, keep: 0.85, w: 0.9, color: '#a5604a', courts: 0.35, ang: 0.4 });
    // Grachtengordel: four canal rings; between each pair two rows of narrow canal houses back to back with gardens.
    const canals = [[44, 6], [64, 6.4], [86, 6.8], [108, 6.8], [128, 4.4], [160, 9]];
    const bands = [[47, 61], [67.2, 82.6], [89.4, 104.6], [111.4, 125.8]];
    const span0 = 0.06, span1 = Math.PI - 0.06;
    const houses = new Path2D(), gardens = new Path2D();
    for (const [r0, r1] of bands) {
      const q0 = r0 + 0.8, q1 = r1 - 0.8, mid = (q0 + q1) / 2;
      gardens.addPath(path([...arcPts(cx, cy, q0, span0, span1, 60), ...arcPts(cx, cy, q1, span1, span0, 60)]));
      for (const [ra, rb] of [[q0, mid - 0.8], [mid + 0.8, q1]]) {
        for (let a = span0; a < span1;) {
          const fw = rnd(1.5, 2.6) / ((ra + rb) / 2), d = rnd(0.55, 1);
          const near = ra === q0 ? ra : rb, far = ra === q0 ? ra + (rb - ra) * d : rb - (rb - ra) * d;
          houses.addPath(path([[cx + near * Math.cos(a), cy + near * Math.sin(a)], [cx + far * Math.cos(a), cy + far * Math.sin(a)], [cx + far * Math.cos(a + fw * 0.92), cy + far * Math.sin(a + fw * 0.92)], [cx + near * Math.cos(a + fw * 0.92), cy + near * Math.sin(a + fw * 0.92)]]));
          a += fw;
        }
      }
    }
    k.fill(gardens, '#cfdcb0');
    k.trees(Array.from({ length: 260 }, () => { const r = rnd(48, 125), a = rnd(span0, span1); return [cx + r * Math.cos(a), cy + r * Math.sin(a), rnd(0.6, 1.1)]; }).filter(([x, y]) => bands.some(([a, b]) => { const d = Math.hypot(x - cx, y - cy); return d > (a + b) / 2 - 2.5 && d < (a + b) / 2 + 2.5; })));
    k.mass(houses, '#a5604a', { ew: 0.12 });
    // Radial cross streets (dwarsstraten) cut the bands.
    for (const a of [0.32, 0.62, 0.9, 1.2, 1.5, 1.78, 2.06, 2.34, 2.62, 2.88]) k.carve([[cx + 40 * Math.cos(a), cy + 40 * Math.sin(a)], [cx + 166 * Math.cos(a), cy + 166 * Math.sin(a)]], 1.5);
    // Canals with tree-lined quays; Amstel; the IJ and Centraal Station.
    for (const [r] of canals.slice(0, 5)) for (const off of [-4.4, 4.4]) k.treeRow(arcPts(cx, cy, r + off, span0, span1, 90), [0], 2.4, 0.75);
    k.rivers(canals.map(([r, w]) => ({ pts: arcPts(cx, cy, r, span0 - 0.02, span1 + 0.02, 90), w })));
    const amstel = smooth([[276, 236], [226, 196], [196, 160], [174, 116], [158, 80], [148, 60]]);
    k.rivers([{ pts: amstel, w: 7.4 }]);
    for (const a of [0.32, 0.62, 0.9, 1.2, 1.5, 1.78, 2.06, 2.34, 2.62, 2.88]) for (const [r, w] of canals.slice(0, 5)) {
      k.fill(rotRect(cx + r * Math.cos(a), cy + r * Math.sin(a), w + 1.6, 1.8, a), '#f3eee2', C.ink, 0.25);
    }
    k.water([[-30, -30], [286, -30], [286, 22.5], [-30, 22.5]], { lines: [1.3, 2.8, 4.8, 7.6] });
    k.fill([[96, 10], [160, 10], [162, 21], [94, 21]], '#ece6d6', C.bank, 0.5);
    k.mass(rect(104, 12, 48, 5), '#7d4a3b', { sh: 1 }); k.fill(rect(124, 12.6, 8, 3.8), '#cfd6d8', C.ink, 0.2);
    k.fill(rect(119, 36, 16, 10), '#f1ebdd', 'rgba(60,40,30,0.5)', 0.3); // Dam
    k.mass(rect(120, 36.4, 9, 4.6), '#5c3a30', { sh: 1.2 }); // Royal Palace
    k.park(rotRect(56, 214, 60, 12, 0.3), { trees: 0.14, inner: () => k.water(ell(52, 213, 6, 2.2, 0.3), { lines: [], bw: 0.35 }), avoid: (x, y) => Math.hypot(x - 52, y - 213) < 5 }); // Vondelpark
    k.mass(rect(98, 176, 16, 8), '#6b3e31', { sh: 1.2 }); // Rijksmuseum
    k.park(rect(92, 188, 22, 14), { trees: 0.06, fill: '#d9e3bd' }); // Museumplein
    k.label('IJ', 40, 12, { serif: true, size: 7, color: C.waterLabel, halo: null });
    k.label('CENTRAAL STATION', 128, 4.5, { size: 3.2 });
    k.label('DAM', 136, 51, { size: 3.4 });
    const ringLabel = (t, r, a) => k.label(t, cx + r * Math.cos(a), cy + r * Math.sin(a), { serif: true, size: 2.8, ang: a - Math.PI / 2, color: C.waterLabel, halo: null });
    ringLabel('SINGEL', 44, 1.0); ringLabel('HERENGRACHT', 64, 1.05); ringLabel('KEIZERSGRACHT', 86, 1.05); ringLabel('PRINSENGRACHT', 108, 1.05);
    k.label('AMSTEL', 210, 172, { serif: true, size: 4, ang: 0.82, color: C.waterLabel, halo: null });
    k.label('JORDAAN', 32, 70, { size: 3.8, track: 0.3 });
    k.label('VONDELPARK', 56, 202, { size: 3.2, ang: 0.3, color: C.parkLabel });
    k.label('RIJKSMUSEUM', 106, 172, { size: 2.6 });
  },

  santorini(k) {
    const { g, rnd } = k;
    const O = [-150, 140], RIM = 232, SHORE = 213;
    const atX = (r, y) => O[0] + Math.sqrt(r * r - (y - O[1]) ** 2);
    const shore = []; for (let y = -20; y <= 280; y += 3) shore.push([atX(SHORE, y), y]);
    const land = [...shore, [300, 280], [300, -20]];
    const sea = g.createRadialGradient(O[0], O[1], 40, O[0], O[1], SHORE);
    sea.addColorStop(0, '#123f63'); sea.addColorStop(0.6, '#1a5580'); sea.addColorStop(0.86, '#2a7099'); sea.addColorStop(1, '#4f9db8');
    k.sea([land], { fill: sea, wline: 'rgba(255,255,255,0.20)', lines: [1.1, 2.4, 4.0], land: '#ece2cc', bank: '#2c221c' });
    // Bathymetry of the flooded caldera.
    for (const [r, d] of [[200, '50'], [184, '150'], [160, '250'], [128, '300'], [96, '390']]) {
      k.line(arcPts(O[0], O[1], r, -0.9, 0.9, 80), 'rgba(220,236,244,0.28)', 0.3, [1.6, 1.4]);
      k.label(d, O[0] + r * Math.cos(-0.2) - 2, O[1] + r * Math.sin(-0.2), { serif: true, size: 2.6, color: 'rgba(225,238,246,0.75)', halo: null });
    }
    // Banded volcanic cliff between the shore and the rim (lava, red scoria, white pumice).
    const band = (r0, r1) => [...arcPts(O[0], O[1], r0, -1.2, 1.2, 120), ...arcPts(O[0], O[1], r1, 1.2, -1.2, 120)];
    const strata = [[SHORE, 215.5, '#4c3a31'], [215.5, 219, '#8f523c'], [219, 221.5, '#d6c5a2'], [221.5, 225, '#6f4c3d'], [225, 228.5, '#b98c66'], [228.5, RIM, '#e3d2b2']];
    for (const [a, b, c] of strata) k.fill(band(a, b), c);
    g.save(); g.clip(k.P(band(SHORE, RIM)));
    for (let a = -1.2; a < 1.2; a += 0.0042) {
      const r0 = SHORE + rnd(0, 3), r1 = RIM - rnd(0, 4);
      k.line([[O[0] + r0 * Math.cos(a), O[1] + r0 * Math.sin(a)], [O[0] + r1 * Math.cos(a), O[1] + r1 * Math.sin(a)]], 'rgba(40,26,18,0.32)', 0.16);
    }
    g.restore();
    k.line(arcPts(O[0], O[1], RIM, -1.2, 1.2, 120), '#2c221c', 0.55);
    // Gentle eastern slope: contours and vineyard kouloures.
    for (let i = 1; i <= 6; i++) k.line(arcPts(O[0], O[1], RIM + 8 + i * i * 2.6, -1.2, 1.2, 120), 'rgba(132,100,68,0.38)', 0.3, i % 2 ? null : [2, 1.4]);
    const vines = [];
    for (let x = 150; x < 262; x += 4.2) for (let y = -4; y < 262; y += 4.2) {
      const xx = x + rnd(-1, 1), yy = y + rnd(-1, 1);
      if (Math.hypot(xx - O[0], yy - O[1]) > RIM + 48 && rnd(0, 1) < 0.7) vines.push([xx, yy, 0.7]);
    }
    k.trees(vines, '#a2ab72');
    // Main ridge road and lanes down to the rim.
    k.road(arcPts(O[0], O[1], RIM + 40, -0.75, 0.75, 80), 2.2, { casing: 'rgba(90,70,50,0.7)', fill: '#f8f2e4' });
    // Town ground, occupancy grid, paths reserved first so houses leave lanes open.
    const occ = new Set(), key = (x, y) => `${Math.round(x / 1.2)},${Math.round(y / 1.2)}`;
    const mark = (x, y, r = 1) => { for (let dx = -r; dx <= r; dx += 0.6) for (let dy = -r; dy <= r; dy += 0.6) occ.add(key(x + dx, y + dy)); };
    const free = (x, y, r) => { for (let dx = -r; dx <= r; dx += 0.6) for (let dy = -r; dy <= r; dy += 0.6) if (occ.has(key(x + dx, y + dy))) return false; return true; };
    const town = [...arcPts(O[0], O[1], RIM, -0.44, 0.42, 60), ...arcPts(O[0], O[1], RIM + 32, 0.4, -0.42, 60)];
    k.fill(town, '#e0d3b8');
    const prom = arcPts(O[0], O[1], RIM + 1.6, -0.46, 0.44, 90);
    for (const [x, y] of resample(prom, 0.6)) mark(x, y, 0.8);
    const lanes = [];
    for (let a = -0.38; a < 0.4; a += 0.085) {
      const pts = []; let r = RIM + 2, aa = a;
      while (r < RIM + 40) { pts.push([O[0] + r * Math.cos(aa), O[1] + r * Math.sin(aa)]); r += 4; aa += rnd(-0.012, 0.012); }
      lanes.push(pts); for (const [x, y] of resample(pts, 0.6)) mark(x, y, 0.6);
    }
    // Karavolades steps: zig-zag down the cliff from Fira to the old port.
    const steps = []; let up = true;
    for (let y = 150; y <= 176; y += 2.6) { steps.push([atX(up ? RIM - 0.4 : SHORE + 2.2, y), y]); up = !up; }
    steps.push([atX(SHORE + 0.5, 178), 178]);
    // Blue-domed churches along the rim (reserved before the houses).
    const domes = [58, 78, 97, 116, 131, 168, 186, 203, 220].map(y => { const r = RIM + rnd(3, 9), x = atX(r, y); mark(x, y, 3); return [x, y]; });
    // Cave houses on the cliff and whitewashed cubes on the rim, radially aligned.
    const houses = [], pastel = ['#fbfaf6', '#fbfaf6', '#fbfaf6', '#fbfaf6', '#f3ddb0', '#ecc2a8', '#d8e6ea'];
    for (let i = 0; i < 4200 && houses.length < 820; i++) {
      const cliff = i % 4 === 0, y = rnd(42, 234);
      const taper = Math.min(1, (y - 42) / 30, (234 - y) / 30);
      const r = cliff ? rnd(RIM - 9, RIM - 0.5) : rnd(RIM + 0.6, RIM + 4 + 28 * taper);
      if (cliff && (y < 70 || y > 210)) continue;
      const x = atX(r, y), w = rnd(1.8, 3.8), h = rnd(1.6, 3.2);
      if (!free(x, y, Math.max(w, h) / 2)) continue;
      mark(x, y, Math.max(w, h) / 2 - 0.3);
      houses.push([x, y, w, h, Math.atan2(y - O[1], x - O[0]), pastel[Math.floor(rnd(0, pastel.length))]]);
    }
    for (const col of new Set(houses.map(h => h[5]))) {
      const p = new Path2D(); for (const [x, y, w, h, a, c] of houses) if (c === col) p.addPath(path(rotRect(x, y, w, h, a)));
      k.mass(p, col, { sh: 0.5, blur: 0.5, edge: 'rgba(96,88,78,0.7)', ew: 0.14 });
    }
    k.line(prom, 'rgba(120,96,70,0.55)', 0.25, [1, 0.8]);
    for (const l of lanes) k.line(l, 'rgba(120,96,70,0.4)', 0.2, [0.8, 0.8]);
    for (const [x, y] of domes) {
      k.mass(rect(x - 2.4, y - 1.8, 4.8, 3.6), '#fbfaf6', { edge: 'rgba(96,88,78,0.8)', sh: 0.6 });
      const gr = g.createRadialGradient(x - 0.6, y - 0.6, 0.2, x, y, 2);
      gr.addColorStop(0, '#5b9be0'); gr.addColorStop(1, '#1747a0');
      k.mass(ell(x, y, 1.75, 1.75), gr, { sh: 0.8, edge: '#0f2f6e', ew: 0.2 });
      k.fill(ell(x, y, 0.35, 0.35), '#fbfaf6');
      k.mass(rect(x + 2.5, y - 2.6, 1.3, 1.6), '#fbfaf6', { edge: 'rgba(96,88,78,0.8)', sh: 0.8 });
    }
    k.line(steps, '#5a4232', 1.6); k.line(steps, '#f3e7cf', 1.0);
    for (const [x, y, nx, ny] of resample(steps, 0.7)) k.line([[x - nx * 0.5, y - ny * 0.5], [x + nx * 0.5, y + ny * 0.5]], 'rgba(90,66,50,0.7)', 0.12);
    // Old port with mole, and the cable car.
    const px = atX(SHORE, 178);
    k.fill([[px + 1, 172], [px - 5, 174], [px - 7, 182], [px + 1.5, 183]], '#d8cbb2', '#2c221c', 0.4);
    k.line([[px - 7, 182], [px - 14, 176]], '#d8cbb2', 1.4); k.line([[px - 7, 182], [px - 14, 176]], '#2c221c', 0.2);
    for (const [bx, by] of [[px - 10, 186], [px - 13, 182], [px - 17, 189]]) k.fill(ell(bx, by, 1.6, 0.6, 0.4), '#fbfaf6', '#2c221c', 0.15);
    const ca = [atX(RIM + 3, 120), 120], cb = [atX(SHORE - 1, 128), 128];
    k.line([ca, cb], '#2c3036', 0.3, [1.2, 0.8]); k.fill(rect(ca[0] - 1, ca[1] - 1, 2, 2), '#2c3036'); k.fill(rect(cb[0] - 1, cb[1] - 1, 2, 2), '#2c3036');
    k.label('CALDERA', 30, 128, { ang: -Math.PI / 2, serif: true, size: 8, color: 'rgba(236,244,250,0.92)', halo: null, track: 0.5 });
    k.label('AEGEAN SEA', 41, 128, { ang: -Math.PI / 2, serif: true, size: 3.6, color: 'rgba(214,230,240,0.8)', halo: null, track: 0.4 });
    k.label('FIRA', atX(RIM + 22, 142), 142, { size: 6, track: 0.4 });
    k.label('FIROSTEFANI', atX(RIM + 20, 64), 64, { size: 3.4, track: 0.25 });
    k.label('IMEROVIGLI', atX(RIM + 14, 20), 20, { size: 3.4, track: 0.25 });
    k.label('OLD PORT', px - 14, 196, { size: 3, color: '#f4efe4', halo: 'rgba(20,50,80,0.6)' });
    k.label('KARAVOLADES STEPS', atX(SHORE - 14, 162), 162, { size: 2.6, color: '#f4efe4', halo: 'rgba(20,50,80,0.6)' });
    k.label('CABLE CAR', atX(SHORE - 10, 116), 116, { size: 2.6, color: '#f4efe4', halo: 'rgba(20,50,80,0.6)' });
    k.label('CALDERA CLIFF', atX(SHORE - 4, 236), 236, { size: 2.6, ang: -1.32, color: '#f4efe4', halo: 'rgba(20,50,80,0.6)' });
    k.label('VINEYARDS', 222, 30, { size: 3, color: '#5c6338' });
  },

  lisbon(k) {
    const { g } = k;
    const land = [[-20, -20], [276, -20], [276, 204], [232, 207], [192, 211], [156, 215], [151, 221], [99, 221], [95, 215], [60, 216], [20, 212], [-20, 214]];
    k.sea([land], { lines: [1.4, 3, 5.2, 8.4, 12.6] });
    g.save(); g.clip(k.P(land));
    k.organic(land, { pitch: 7.2, jit: 0.34, keep: 0.8, w: 0.9, color: '#cb875f', courts: 0.3 });
    // Alfama: finer, steeper, more broken mesh under the castle.
    const alfama = smooth([[150, 112], [206, 96], [244, 120], [250, 186], [196, 206], [156, 200]], true, 5);
    k.fill(alfama, C.paper);
    k.organic(alfama, { pitch: 4.4, jit: 0.4, keep: 0.68, w: 0.75, color: '#c77f55', courts: 0.2 });
    // Bairro Alto: a 16th-century tilted grid on the western hill.
    const ba = [[28, 104], [88, 94], [94, 168], [38, 180]];
    k.fill(ba, C.paper);
    k.grid({ region: ba, ang: -0.16, ox: 60, oy: 136, pitchX: 7, pitchY: 10, bw: 5.4, bh: 8.6, ext: 60, color: '#cb875f' });
    // Baixa Pombalina: the post-1755 rational grid between the hills.
    k.fill(rect(98, 84, 56, 104), C.paper);
    const bx = [102, 114, 126, 138], blocks = new Path2D();
    for (const x of bx) for (let y = 111; y < 186; y += 12.6) blocks.rect(x + 0.9, y + 0.8, 10.2, 11);
    k.mass(blocks, '#b9744c');
    k.fill(rect(108, 88, 22, 20), '#efe7d4', 'rgba(60,40,30,0.45)', 0.3); // Rossio
    for (const [x, y] of [[113, 98], [125, 98]]) k.water(ell(x, y, 1.4, 1.4), { lines: [], bw: 0.3 });
    k.fill(rect(134, 92, 16, 15), '#efe7d4', 'rgba(60,40,30,0.45)', 0.3); // Praca da Figueira
    k.mass(ell(142, 99.5, 1, 1), '#3a3f46', { sh: 1 });
    // Praca do Comercio: arcaded U open to the river, Arco da Rua Augusta.
    k.fill(rect(98, 188, 56, 33), '#efe7d4', 'rgba(60,40,30,0.45)', 0.3);
    k.mass([[98, 188], [154, 188], [154, 212], [149, 212], [149, 193.5], [103, 193.5], [103, 212], [98, 212]], '#e6c36a', { sh: 1, edge: 'rgba(60,40,30,0.6)' });
    k.mass(rect(124.4, 187.6, 3.2, 6.2), '#8a6a3a', { sh: 1 });
    k.mass(ell(126, 204, 1.3, 1.3), '#3a3f46', { sh: 1.2 });
    k.fill(rect(122, 221, 8, 3.6), '#d9cfba', C.bank, 0.3); // Cais das Colunas
    g.restore();
    // Avenida da Liberdade up the valley.
    k.fill([[116, 86], [126, 86], [108, -20], [96, -20]], C.paper);
    k.road([[121, 86], [102, -20]], 7, { trees: true, step: 2.2 });
    k.road([[121, 86], [102, -20]], 2.2);
    // Hills: contour lines around Castelo and Bairro Alto.
    g.save(); g.clip(k.P(land));
    for (let i = 0; i < 6; i++) k.line(ell(184, 118, 14 + i * 15, 10 + i * 12, -0.2), 'rgba(110,74,46,0.45)', 0.35, null, true);
    for (let i = 0; i < 5; i++) k.line(ell(58, 128, 16 + i * 13, 22 + i * 14, 0.1), 'rgba(110,74,46,0.45)', 0.35, null, true);
    g.restore();
    // Castelo de Sao Jorge with walls and towers; Se Cathedral; miradouros.
    const castle = [[168, 108], [190, 102], [202, 114], [196, 128], [176, 130], [166, 120]];
    k.park(castle, { trees: 0.2, edge: null });
    k.line(castle, '#3b2f28', 1.3, null, true);
    for (const [x, y] of castle) k.mass(rect(x - 1.6, y - 1.6, 3.2, 3.2), '#3b2f28', { sh: 1 });
    k.mass(rect(182, 110, 8, 6), '#6f5a4a', { sh: 1 });
    k.mass([[156, 166], [166, 166], [166, 176], [156, 176]], '#6f5a4a', { sh: 1 });
    k.mass(rect(156, 176, 3, 3), '#3b2f28', { sh: 1.2 }); k.mass(rect(163, 176, 3, 3), '#3b2f28', { sh: 1.2 });
    for (const [x, y] of [[172, 150], [84, 120]]) { k.fill(ell(x, y, 2.6, 2.6), '#fbf8f0', C.ink, 0.35); k.fill(ell(x, y, 0.8, 0.8), C.ink); }
    // Tram 28 winding from Bairro Alto through Baixa up into Alfama.
    const tram = smooth([[40, 150], [70, 162], [96, 172], [114, 178], [140, 178], [160, 170], [172, 156], [188, 146], [204, 150], [218, 136], [232, 112], [252, 98]]);
    k.line(tram, '#3b2f28', 1.4); k.line(tram, '#f2b705', 0.8);
    k.label('RIO TEJO', 128, 240, { serif: true, size: 8, color: C.waterLabel, halo: null, track: 0.45 });
    k.label('PRACA DO COMERCIO', 126, 198, { size: 2.8 });
    k.label('BAIXA', 126, 150, { size: 4.6, track: 0.35 });
    k.label('ROSSIO', 119, 93, { size: 2.8 });
    k.label('ALFAMA', 218, 170, { size: 5, track: 0.35 });
    k.label('CASTELO DE S. JORGE', 184, 96, { size: 3 });
    k.label('BAIRRO ALTO', 58, 112, { size: 4, track: 0.3 });
    k.label('AV. DA LIBERDADE', 108, 40, { size: 3, ang: Math.atan2(-106, -19) + Math.PI });
    k.label('TRAM 28', 216, 152, { size: 2.8, color: '#7a5a00' });
    k.label('SE', 161, 183, { size: 2.8 });
  },

  kyoto(k) {
    const { g, R, rnd } = k;
    k.fill(BIG, C.paper);
    const pitch = 13, bwid = 10.6, x0 = 4, y0 = 2;
    const gosho = [125.5, -10, 158, 66], nijo = [26, 84, 57, 109];
    const inside = (b, x, y) => x > b[0] - 2 && x < b[2] + 2 && y > b[1] - 2 && y < b[3] + 2;
    const hon = [[78, 198, 108, 232], [125, 198, 152, 232]];
    const blocks = [];
    for (let i = 0; i < 16; i++) for (let j = 0; j < 20; j++) {
      const x = x0 + i * pitch, y = y0 + j * pitch, mx = x + bwid / 2, my = y + bwid / 2;
      if (mx > 196 || inside(gosho, mx, my) || inside(nijo, mx, my) || hon.some(h => inside(h, mx, my)) || my > 240) continue;
      blocks.push([x, y]);
    }
    // Machiya blocks: deep narrow plots ringing the block, moss gardens in the core.
    const mass = new Path2D(), splits = new Path2D(), cores = new Path2D(), niwa = [];
    for (const [x, y] of blocks) {
      mass.rect(x, y, bwid, bwid);
      const d = 3.5;
      cores.rect(x + d, y + d, bwid - 2 * d, bwid - 2 * d);
      for (let t = x + rnd(0.9, 1.4); t < x + bwid - 0.6; t += rnd(0.9, 1.5)) { splits.moveTo(t, y); splits.lineTo(t, y + d); splits.moveTo(t, y + bwid - d); splits.lineTo(t, y + bwid); }
      for (let t = y + d + rnd(0.9, 1.4); t < y + bwid - d; t += rnd(0.9, 1.5)) { splits.moveTo(x, t); splits.lineTo(x + d, t); splits.moveTo(x + bwid - d, t); splits.lineTo(x + bwid, t); }
      for (let n = 0; n < 3; n++) niwa.push([x + rnd(d + 0.6, bwid - d - 0.6), y + rnd(d + 0.6, bwid - d - 0.6), rnd(0.5, 0.9)]);
    }
    k.mass(mass, '#5f6a74');
    k.fill(cores, '#cfdab0', 'rgba(40,50,30,0.35)', 0.14);
    k.line(splits, 'rgba(226,222,210,0.6)', 0.14);
    k.trees(niwa, '#6b8a57');
    // Major dori with street trees.
    for (const x of [x0 + 9 * pitch - 1.2, x0 + 4 * pitch - 1.2, x0 + 14 * pitch - 1.2]) k.road([[x, -20], [x, 276]], 2.2, { trees: x === x0 + 9 * pitch - 1.2 });
    for (const j of [5, 7, 12, 17]) k.road([[-20, y0 + j * pitch - 1.2], [196, y0 + j * pitch - 1.2]], 2.2, { trees: j === 7 });
    // Kyoto Gosho: imperial park with the walled palace compound.
    k.park(rect(gosho[0], gosho[1], gosho[2] - gosho[0], gosho[3] - gosho[1]), {
      trees: 0.1, fill: '#cdd9ad', paths: [[[141.75, -10], [141.75, 66]], [[125.5, 50], [158, 50]]],
      inner: () => {
        k.fill(rect(131, 10, 20, 30), '#ebe5d6', '#4a3f36', 0.6);
        k.mass(rect(136, 16, 10, 6), '#3b434b', { sh: 1 }); k.mass(rect(134, 26, 14, 4), '#3b434b', { sh: 0.8 }); k.mass(rect(137, 33, 8, 4), '#3b434b', { sh: 0.8 });
      },
      avoid: (x, y) => x > 129 && x < 153 && y > 8 && y < 42,
    });
    // Nijo-jo with outer and inner moats.
    k.water(rect(nijo[0], nijo[1], nijo[2] - nijo[0], nijo[3] - nijo[1]), { lines: [], bw: 0.5 });
    k.park(rect(nijo[0] + 2.2, nijo[1] + 2.2, nijo[2] - nijo[0] - 4.4, nijo[3] - nijo[1] - 4.4), { trees: 0.12, fill: '#d6dfb8', avoid: (x, y) => x < 42 && y > 88 && y < 105 });
    k.water(rect(28.5, 88, 13, 17), { lines: [], bw: 0.5 }); k.park(rect(30.5, 90, 9, 13), { trees: 0.1 });
    k.mass(rect(44, 92, 8, 5), '#3b434b', { sh: 1 }); k.mass(rect(32, 93, 5, 5), '#3b434b', { sh: 1 });
    // Honganji temple compounds and Kyoto Station.
    for (const [a, b, c, d] of hon) {
      k.fill(rect(a, b, c - a, d - b), '#ece6d6', '#4a3f36', 0.55);
      k.mass(rect(a + 4, b + 6, (c - a) * 0.45, 13), '#3b434b', { sh: 1.4 }); k.mass(rect(a + (c - a) * 0.6, b + 8, (c - a) * 0.3, 10), '#3b434b', { sh: 1.2 });
      k.trees([[a + 3, d - 3, 1.2], [c - 3, d - 3, 1.2], [c - 3, b + 3, 1.2]]);
    }
    k.rail([[-20, 248], [276, 248]], 1.4);
    k.mass(rect(96, 241, 74, 5), '#4a5058', { sh: 1 });
    // Kamo-gawa with the Takano confluence (the Y at Demachiyanagi) and grass banks; Higashiyama hills.
    const kamo = smooth([[188, -20], [196, 20], [205, 40], [206, 100], [203, 170], [202, 276]]);
    const takano = smooth([[250, -20], [228, 12], [205, 40]]);
    k.park([[236, -20], [276, -20], [276, 276], [240, 276], [236, 200], [232, 120], [236, 60]], { trees: 0.18, fill: '#bfcf9c', tree: '#5d7e4e' });
    for (let i = 0; i < 5; i++) k.line(smooth([[244 + i * 6, -20], [240 + i * 6, 80], [246 + i * 6, 160], [244 + i * 6, 276]]), 'rgba(84,104,60,0.45)', 0.35);
    k.organic([[212, 110], [234, 110], [236, 214], [212, 214]], { pitch: 4.6, jit: 0.3, keep: 0.8, w: 0.7, color: '#5f6a74', courts: 0.2 }); // Gion
    k.rivers([{ pts: kamo, w: 7.4 }, { pts: takano, w: 5 }], { verge: '#cdd9ad', vw: 7 });
    k.line(smooth([[197.5, 100], [197.5, 170]]), '#c9c2b0', 0.5); // Pontocho
    k.mass(rect(242, 140, 12, 10), '#b0473a', { sh: 1 }); k.mass(rect(240, 112, 12, 12), '#3b434b', { sh: 1 });
    for (const [x, y] of [[238, 146], [236, 118]]) { k.line([[x - 1.6, y - 1], [x + 1.6, y - 1]], '#c43b2b', 0.5); k.line([[x - 1, y - 1], [x - 1, y + 1.4]], '#c43b2b', 0.4); k.line([[x + 1, y - 1], [x + 1, y + 1.4]], '#c43b2b', 0.4); }
    k.label('KAMO-GAWA', 206, 210, { serif: true, size: 3.6, ang: -Math.PI / 2, color: C.waterLabel });
    k.label('KYOTO GOSHO', 141.75, 58, { size: 3.4, color: C.parkLabel, halo: 'rgba(214,226,186,0.9)' });
    k.label('NIJO-JO', 41.5, 113.5, { size: 3.2 });
    k.label('HIGASHIYAMA', 254, 60, { size: 3.4, ang: -Math.PI / 2, color: '#3e5a34' });
    k.label('GION', 224, 180, { size: 3.4 });
    k.label('YASAKA', 248, 156, { size: 2.6 });
    k.label('SHIJO-DORI', 60, y0 + 12 * pitch - 1.2, { size: 2.8 });
    k.label('OIKE-DORI', 92, y0 + 7 * pitch - 1.2, { size: 2.8 });
    k.label('KARASUMA', x0 + 9 * pitch - 1.2, 128, { size: 2.8, ang: -Math.PI / 2 });
    k.label('HONGAN-JI', 138.5, 226, { size: 2.6 });
    k.label('KYOTO STA.', 133, 252.5, { size: 2.8 });
  },

  tokyo(k) {
    const { g, R, rnd } = k;
    const land = [[-20, -20], [276, -20], [276, 196], [240, 206], [214, 222], [192, 240], [180, 276], [-20, 276]];
    k.sea([land], { lines: [1.4, 3, 5.2, 8.4] });
    const cbd = [[196, 136, 22], [40, 120, 22], [62, 192, 14], [72, 34, 12]];
    g.save(); g.clip(k.P(land));
    for (let ci = 0; ci < 9; ci++) for (let cj = 0; cj < 9; cj++) {
      const ox = ci * 32 - 8, oy = cj * 32 - 8, ang = rnd(-0.55, 0.55), p = rnd(4.4, 5.8);
      g.save(); g.beginPath(); g.rect(ox, oy, 32, 32); g.clip();
      g.translate(ox + 16, oy + 16); g.rotate(ang);
      const small = new Path2D(), tall = new Path2D();
      for (let x = -26; x < 26; x += p) for (let y = -26; y < 26; y += p) {
        const n = 1 + Math.floor(rnd(0, 3)), w = (p - 1.05) / n;
        for (let q = 0; q < n; q++) {
          const c = Math.cos(ang), s = Math.sin(ang), wx = ox + 16 + c * x - s * y, wy = oy + 16 + s * x + c * y;
          const hot = cbd.some(([a, b, r]) => Math.hypot(wx - a, wy - b) < r);
          if (hot && q === 0 && R() < 0.5) { tall.rect(x, y, p - 1.05, p - 1.05); break; }
          (R() < 0.08 ? tall : small).rect(x + q * w, y + rnd(0, 0.5), w - 0.3, p - 1.1 - rnd(0, 0.6));
        }
      }
      k.mass(small, '#8f939c', { sh: 0.35, edge: null }); k.mass(tall, '#4a505a', { sh: 1, blur: 0.8, edge: null });
      g.restore();
    }
    // Arterials radiating from the palace, and the Shuto expressway ring.
    for (const r of [[[160, 136], [40, 120], [-20, 112]], [[160, 136], [62, 192], [-20, 250]], [[160, 136], [150, 236], [146, 276]], [[160, 136], [120, -20]], [[160, 136], [214, -20]], [[160, 136], [276, 120]], [[160, 136], [276, 170]]]) k.carve(smooth(r), 2.2, '#fbf8f0');
    g.restore();
    k.road(smooth([[150, 100], [196, 112], [200, 160], [170, 174], [126, 168], [120, 124], [150, 100]]), 1.6, { casing: 'rgba(60,60,70,0.8)', fill: '#dcd9d0' });
    // Green core: Imperial Palace inside its moat; Meiji Jingu, Shinjuku Gyoen, Ueno, Hama-rikyu.
    const palace = smooth([[140, 116], [166, 110], [184, 120], [186, 146], [172, 160], [148, 158], [136, 142]], true, 6);
    k.water(smooth([[136, 112], [168, 105], [190, 118], [191, 148], [174, 165], [146, 163], [131, 144]], true, 6), { lines: [], bw: 0.6 });
    k.park(palace, { trees: 0.2, fill: '#bfd09c', tree: '#4f7346', inner: () => k.fill(rect(158, 128, 12, 8), '#ece6d6', '#4a3f36', 0.4) });
    k.park(smooth([[30, 146], [50, 140], [56, 160], [52, 178], [36, 176]], true, 5), { trees: 0.3, tree: '#4f7346' });
    k.park(rect(68, 128, 22, 12), { trees: 0.2 });
    k.park(smooth([[178, 50], [196, 48], [198, 70], [182, 72]], true, 4), { trees: 0.2, inner: () => k.water(ell(181, 66, 4, 3), { lines: [], bw: 0.3 }) });
    k.park(rect(186, 196, 10, 8), { trees: 0.3 });
    // Pocket shrines: small groves with a vermilion torii.
    for (let i = 0; i < 16; i++) {
      const x = rnd(14, 230), y = rnd(14, 220);
      if (!pip(land, x, y)) continue;
      k.park(rect(x - 2, y - 2, 4, 4), { trees: 0.5, r0: 0.5, r1: 0.9 });
      k.line([[x - 1.2, y + 2.6], [x + 1.2, y + 2.6]], '#d23b26', 0.45); k.line([[x - 0.8, y + 2.6], [x - 0.8, y + 3.8]], '#d23b26', 0.35); k.line([[x + 0.8, y + 2.6], [x + 0.8, y + 3.8]], '#d23b26', 0.35);
    }
    // Sumida-gawa.
    k.rivers([{ pts: smooth([[250, -20], [238, 40], [232, 100], [236, 150], [226, 200]]), w: 6 }]);
    // Rail: Yamanote loop, Chuo line, lines converging on Tokyo Station.
    const st = { Tokyo: [200, 140], Yurakucho: [196, 156], Shimbashi: [190, 176], Hamamatsucho: [186, 196], Shinagawa: [160, 234], Meguro: [102, 222], Ebisu: [80, 208], Shibuya: [64, 190], Harajuku: [58, 162], Shinjuku: [52, 120], Takadanobaba: [60, 80], Ikebukuro: [72, 36], Komagome: [136, 34], Nippori: [182, 46], Ueno: [196, 64], Akihabara: [200, 100] };
    const loop = smooth(Object.values(st), true, 6);
    k.rail(loop, 1.5, true, '#2b2f35');
    k.line(loop, 'rgba(154,205,50,0.75)', 0.4, null, true);
    k.rail(smooth([[-20, 116], [52, 120], [100, 116], [150, 102], [196, 98], [200, 140]]), 1.2);
    k.rail(smooth([[200, 140], [216, 120], [250, 80], [276, 60]]), 1.1);
    k.rail(smooth([[160, 234], [170, 256], [176, 276]]), 1.1);
    for (const [name, [x, y]] of Object.entries(st)) {
      const big = ['Tokyo', 'Shinjuku', 'Shibuya', 'Ikebukuro', 'Ueno', 'Shinagawa'].includes(name);
      k.fill(rect(x - (big ? 2.4 : 1.4), y - (big ? 1.6 : 1), big ? 4.8 : 2.8, big ? 3.2 : 2), '#ffffff', C.ink, 0.45);
      if (big) k.label(name.toUpperCase(), x + (x < 128 ? -4 : 4), y - 4, { size: 3.6, align: x < 128 ? 'right' : 'left', track: 0.18 });
    }
    k.label('IMPERIAL PALACE', 160, 135, { size: 3, color: '#2f4a28', halo: 'rgba(200,214,166,0.9)' });
    k.label('MEIJI JINGU', 43, 160, { size: 2.8, color: '#2f4a28', halo: 'rgba(200,214,166,0.9)' });
    k.label('SUMIDA-GAWA', 244, 120, { serif: true, size: 3.4, ang: -1.5, color: C.waterLabel });
    k.label('TOKYO BAY', 236, 240, { serif: true, size: 6, color: C.waterLabel, halo: null, track: 0.35 });
    k.label('YAMANOTE LINE', 120, 26, { size: 3, color: '#4c6a18' });
  },

  fez(k) {
    const { g, R, rnd } = k;
    k.fill(BIG, '#e2d9bf');
    for (let i = 0; i < 9; i++) k.line(ell(128 + i * 3, 128, 128 + i * 16, 122 + i * 15, 0.1), 'rgba(122,96,62,0.35)', 0.32, null, true);
    const groves = []; for (let i = 0; i < 900; i++) { const x = rnd(-4, 260), y = rnd(-4, 260); groves.push([x, y, rnd(0.8, 1.4)]); }
    k.trees(groves, '#8f9b66');
    const wall = smooth([[16, 100], [34, 54], [82, 24], [150, 20], [208, 42], [242, 90], [246, 156], [214, 214], [150, 242], [80, 234], [30, 192], [12, 142]], true, 6);
    const ochre = '#c9a170';
    k.fill(wall, '#e7d9bb');
    g.save(); g.clip(k.P(wall));
    k.mass(wall, ochre, { edge: null });
    // Souk spines (Talaa Kebira & Talaa Seghira) and the derb trees that branch off them into dead ends.
    const spines = [
      smooth([[18, 110], [54, 114], [90, 124], [116, 134], [132, 140]]),
      smooth([[18, 116], [52, 132], [86, 144], [110, 148], [128, 150]]),
      smooth([[132, 142], [160, 136], [188, 128], [222, 112], [246, 104]]),
      smooth([[130, 150], [148, 176], [160, 210], [168, 246]]),
      smooth([[128, 140], [118, 100], [110, 60], [116, 20]]),
    ];
    const samples = [];
    const derbs = [new Path2D(), new Path2D(), new Path2D()];
    const grow = (x, y, a, len, depth) => {
      const pts = [[x, y]];
      for (let s = 0; s < len; s += 2.6) { a += rnd(-0.45, 0.45); x += 2.6 * Math.cos(a); y += 2.6 * Math.sin(a); pts.push([x, y]); }
      const p = derbs[depth]; pts.forEach(([px, py], i) => (i ? p.lineTo(px, py) : p.moveTo(px, py)));
      for (const q of pts) samples.push(q);
      if (depth < 2) for (let i = 2; i < pts.length; i += 2) if (R() < 0.6) {
        const [bx, by] = pts[i], side = R() < 0.5 ? 1 : -1;
        grow(bx, by, a + side * rnd(1.1, 1.9), rnd(6, depth ? 9 : 22), depth + 1);
      }
    };
    for (const sp of spines) {
      for (const [x, y, nx, ny] of resample(sp, 7)) {
        for (const side of [1, -1]) if (R() < 0.85) grow(x, y, Math.atan2(ny * side, nx * side) + rnd(-0.3, 0.3), rnd(14, 34), 1);
        samples.push([x, y]);
      }
    }
    for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, x = 128 + 108 * Math.cos(a), y = 132 + 96 * Math.sin(a); grow(x, y, a + Math.PI + rnd(-0.4, 0.4), rnd(16, 30), 1); }
    k.carve(derbs[2], 0.7, '#f3ead6'); k.carve(derbs[1], 1.1, '#f3ead6');
    for (const sp of spines) k.carve(sp, 2.3, '#f6eedc');
    for (const sp of spines.slice(0, 2)) k.line(sp, 'rgba(140,90,40,0.45)', 0.35, [1, 1]);
    // Riads: inward-facing courtyards with a fountain or orange tree, placed clear of every derb.
    const far = (x, y, r) => samples.every(([sx, sy]) => (sx - x) ** 2 + (sy - y) ** 2 > r * r);
    const courts = new Path2D(), pools = new Path2D(), orange = [];
    for (let i = 0; i < 2400; i++) {
      const x = rnd(14, 246), y = rnd(20, 244), s = rnd(2.6, 4.4);
      if (!pip(wall, x, y) || !far(x, y, s * 0.75 + 1.3)) continue;
      samples.push([x, y]);
      courts.addPath(path(rect(x - s / 2, y - s / 2, s, s)));
      if (R() < 0.5) pools.addPath(path(ell(x, y, 0.5, 0.5, 0, 12))); else orange.push([x, y, s * 0.18]);
    }
    k.fill(courts, '#f1e6cf', 'rgba(90,60,30,0.55)', 0.16);
    k.fill(pools, '#5f9fb0'); k.trees(orange, '#6f8f4a');
    // Al-Qarawiyyin: the great courtyard mosque with green-tiled prayer-hall roofs.
    k.mass(rect(116, 126, 30, 24), '#b8935f', { sh: 0.6 });
    k.fill(rect(119, 129, 10, 18), '#f2e8d4', '#7a5a32', 0.3);
    for (const [x, y] of [[124, 133], [124, 143]]) k.water(ell(x, y, 1, 1), { lines: [], bw: 0.25 });
    for (let x = 131; x < 145; x += 1.6) k.line([[x, 127], [x, 149]], '#3f7a5c', 0.8);
    k.mass(rect(116.5, 126.5, 3, 3), '#8a6a3c', { sh: 1.4 });
    // Chouara tannery vats by the river.
    const vat = ['#f3efe4', '#c98b3a', '#9b3d2a', '#6b4a2e', '#d9b44a', '#7a8a8e'];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) k.fill(ell(154 + i * 2.4, 106 + j * 2.4, 0.95, 0.95, 0, 14), vat[(i * 3 + j * 5) % vat.length], '#5a4430', 0.15);
    g.restore();
    // Oued Fes splitting Fes el-Bali from the Andalusian quarter.
    k.rivers([{ pts: smooth([[176, -10], [168, 40], [166, 90], [170, 118], [164, 160], [160, 210], [164, 276]]), w: 2.4 }], { ring: false });
    // Ramparts with square bastions and Bab Boujloud.
    k.line(wall, '#7b5a36', 2.4, null, true); k.line(wall, '#a97f4f', 1.2, null, true);
    for (const [x, y] of resample([...wall, wall[0]], 13)) k.mass(rect(x - 1.7, y - 1.7, 3.4, 3.4), '#7b5a36', { sh: 0.8 });
    k.mass(rect(12, 108, 7, 10), '#2a6fb0', { sh: 1, edge: '#1d3f66', ew: 0.3 }); k.fill(rect(14, 111, 3, 4), '#f3ead6');
    k.label('FES EL-BALI', 70, 80, { size: 5, track: 0.35 });
    k.label('BAB BOUJLOUD', 16, 100, { size: 3, align: 'left' });
    k.label('TALAA KEBIRA', 62, 112, { size: 2.6, ang: 0.2 });
    k.label('AL-QARAWIYYIN', 131, 156, { size: 3 });
    k.label('CHOUARA TANNERY', 160, 99, { size: 2.6 });
    k.label('OUED FES', 172, 186, { serif: true, size: 3, ang: -1.5, color: C.waterLabel });
    k.label('ANDALUS QUARTER', 210, 150, { size: 3.2, track: 0.25 });
  },

  singapore(k) {
    const { g, R, rnd } = k;
    const land = [[-20, -20], [276, -20], [276, 186], [250, 196], [244, 214], [212, 218], [196, 200], [212, 186], [206, 158], [186, 146], [162, 140], [146, 148], [146, 176], [140, 206], [100, 214], [60, 222], [-20, 230]];
    const marina = [[198, 160], [236, 168], [244, 196], [212, 198], [202, 186]];
    k.sea([land, marina], { lines: [1.4, 3, 5.2, 8.4, 12.6] });
    // Continuous green: base canopy everywhere, park connectors and the Rail Corridor.
    g.save(); g.clip(k.P(land));
    k.trees(Array.from({ length: 1400 }, () => [rnd(-4, 260), rnd(-4, 236), rnd(0.9, 1.8)]), '#7fa067');
    // Podium-tower blocks: town centres to the north, the CBD at the river mouth.
    const blocks = new Path2D(), podia = new Path2D(), towers = new Path2D();
    for (let x = -4; x < 256; x += 16) for (let y = -4; y < 236; y += 15) {
      const cx = x + 8, cy = y + 7.5;
      if (!pip(land, cx, cy) || Math.hypot(cx - 190, cy - 140) < 20) continue;
      const cbd = Math.hypot(cx - 124, cy - 170) < 34, tc = Math.hypot(cx - 44, cy - 34) < 26 || Math.hypot(cx - 216, cy - 44) < 26;
      if (!cbd && !tc && R() < 0.45) continue;
      podia.rect(x + 1.2, y + 1.2, 13, 11.8);
      const n = cbd ? 3 : 2;
      for (let q = 0; q < n; q++) { const s = cbd ? rnd(3, 5) : rnd(2.2, 3.4); towers.rect(x + 2 + rnd(0, 11 - s), y + 2 + rnd(0, 10 - s), s, tc ? s * 2.2 : s); }
      if (!cbd && !tc) blocks.rect(x + 2, y + 2, rnd(6, 11), rnd(5, 9));
    }
    k.fill(podia, '#e2ded2', 'rgba(60,60,60,0.35)', 0.18);
    k.mass(blocks, '#9aa8a6', { sh: 0.5 });
    k.mass(towers, '#3c4a52', { sh: 1.4, blur: 1, edge: null });
    g.restore();
    for (const c of [[44, 34], [216, 44]]) {
      k.park(ell(c[0], c[1], 7, 6), { trees: 0.3 });
      k.fill(rect(c[0] - 2, c[1] + 9, 4, 2.6), '#ffffff', C.ink, 0.4);
    }
    k.rail(smooth([[44, 45], [80, 70], [120, 96], [160, 104], [216, 56]]), 1.2, false, '#2b2f35');
    k.line(smooth([[44, 45], [80, 70], [120, 96], [160, 104], [216, 56]]), 'rgba(214,40,40,0.7)', 0.35);
    // Broad avenues with rain-tree canopies.
    for (const r of [[[-20, 70], [60, 84], [110, 100], [150, 118]], [[150, 118], [186, 130], [214, 140]], [[124, 96], [110, 150], [100, 214]], [[150, 118], [176, 60], [190, -20]], [[-20, 150], [60, 140], [100, 150], [140, 160]]]) k.road(r, 3.4, { smooth: true, trees: true, step: 2.2, tr: 1 });
    // Park connectors (continuous green corridors).
    for (const r of [smooth([[20, -20], [30, 60], [24, 140], [36, 230]]), smooth([[60, 120], [100, 104], [124, 120], [140, 122]]), smooth([[150, 10], [170, 70], [188, 120]])]) {
      k.line(r, '#a9c48a', 5.2); k.line(r, '#7fa067', 0.6, [1.4, 1]);
    }
    // Singapore River, Fort Canning, Padang, Esplanade, Marina Bay Sands, Gardens by the Bay.
    const river = smooth([[-20, 112], [40, 126], [80, 140], [110, 148], [140, 152], [162, 146]]);
    k.rivers([{ pts: river, w: 4.4 }], { verge: '#c3d6a2', vw: 4 });
    k.park(ell(84, 118, 12, 7, -0.2), { trees: 0.3, tree: '#5d8a4e' });
    for (let i = 1; i < 4; i++) k.line(ell(84, 118, 12 - i * 3, 7 - i * 1.8, -0.2), 'rgba(70,90,50,0.45)', 0.3, null, true);
    k.park(rect(140, 120, 14, 10), { trees: 0.02, fill: '#d4e2b0' });
    k.mass(ell(168, 136, 3.6, 2.4, 0.2), '#b9a77a', { sh: 0.8, edge: '#5a4c30' }); k.mass(ell(175, 138, 3, 2, 0.2), '#b9a77a', { sh: 0.8, edge: '#5a4c30' });
    k.park(marina, { trees: 0.04, fill: '#c3d6a2', edge: C.bank, inner: () => {
      for (let i = 0; i < 12; i++) { const x = 216 + rnd(-8, 10), y = 180 + rnd(-8, 8); k.fill(ell(x, y, 1.4, 1.4), '#5d8a4e', '#2e4a2a', 0.2); k.line(ell(x, y, 0.7, 0.7), '#a7c86a', 0.2, null, true); }
      k.mass(ell(232, 188, 4, 2.6, 0.3), '#cfe2ea', { sh: 0.6, edge: '#5f8091' }); k.mass(ell(236, 180, 3.4, 2.2, 0.3), '#cfe2ea', { sh: 0.6, edge: '#5f8091' });
    } });
    for (let i = 0; i < 3; i++) k.mass(rect(192 + i * 4.6, 166, 2.6, 7), '#2d3740', { sh: 2.2, blur: 1.2 });
    k.mass(rotRect(197, 165.6, 16, 2.2, -0.04), '#556770', { sh: 2.6, blur: 1.2 });
    k.mass(ell(186, 156, 2.4, 2.4), '#f2eee4', { sh: 1, edge: '#55606a' }); // ArtScience Museum lotus
    for (let a = 0; a < TAU; a += TAU / 10) k.line([[186, 156], [186 + 2.4 * Math.cos(a), 156 + 2.4 * Math.sin(a)]], '#8a959e', 0.15);
    k.fill(rect(206, 196, 8, 3), '#e2ded2', C.ink, 0.3); // Marina Barrage
    k.label('MARINA BAY', 178, 150, { serif: true, size: 3.8, color: C.waterLabel, halo: null });
    k.label('SINGAPORE STRAIT', 110, 242, { serif: true, size: 6, color: C.waterLabel, halo: null, track: 0.35 });
    k.label('SINGAPORE RIVER', 56, 138, { serif: true, size: 3, ang: 0.3, color: C.waterLabel });
    k.label('CBD', 124, 180, { size: 5, track: 0.35 });
    k.label('MARINA BAY SANDS', 200, 178, { size: 2.6 });
    k.label('GARDENS BY THE BAY', 222, 204, { size: 2.6, color: C.parkLabel });
    k.label('FORT CANNING', 84, 108, { size: 2.6, color: C.parkLabel });
    k.label('PADANG', 147, 125, { size: 2.4 });
    k.label('TOWN CENTRE', 44, 22, { size: 3 });
    k.label('TOWN CENTRE', 216, 32, { size: 3 });
    k.label('MRT', 120, 90, { size: 2.6, color: '#8a1d1d' });
  },
};

// ---------- frame: neatline, north arrow, scale bar, cartouche ----------
function finish(k, city, meta) {
  const { g } = k;
  const v = g.createRadialGradient(128, 128, 96, 128, 128, 196);
  v.addColorStop(0, 'rgba(244,240,230,0)'); v.addColorStop(1, 'rgba(110,94,70,0.12)');
  g.fillStyle = v; g.fillRect(0, 0, 256, 256);
  g.fillStyle = C.paper; g.fillRect(0, 0, 256, 3.2); g.fillRect(0, 252.8, 256, 3.2); g.fillRect(0, 0, 3.2, 256); g.fillRect(252.8, 0, 3.2, 256);
  g.strokeStyle = C.ink; g.lineWidth = 0.8; g.strokeRect(3.2, 3.2, 249.6, 249.6);
  g.lineWidth = 0.22; g.strokeRect(5.4, 5.4, 245.2, 245.2);
  // North arrow.
  const nx = 238, ny = 22;
  k.fill(ell(nx, ny, 7.4, 7.4), 'rgba(246,242,233,0.92)', C.ink, 0.35);
  k.fill([[nx, ny - 5.6], [nx + 2.4, ny + 3.6], [nx, ny + 2]], '#ffffff', C.ink, 0.3);
  k.fill([[nx, ny - 5.6], [nx - 2.4, ny + 3.6], [nx, ny + 2]], C.ink, C.ink, 0.3);
  k.label('N', nx, ny - 10.6, { size: 4, halo: 'rgba(246,242,233,0.92)' });
  // Scale bar.
  const mpu = meta.span / 256, nice = [25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000];
  const m = nice.filter(n => n / mpu <= 52).pop() ?? 25, L = m / mpu, sx = 11, sy = 243;
  k.fill(rect(sx - 3, sy - 7.6, L + 18, 12.4), 'rgba(246,242,233,0.9)', 'rgba(44,48,54,0.5)', 0.25);
  for (let i = 0; i < 4; i++) k.fill(rect(sx + (i * L) / 4, sy, L / 4, 1.6), i % 2 ? '#ffffff' : C.ink, C.ink, 0.25);
  k.label('0', sx, sy - 3, { size: 2.8, halo: null });
  k.label(m >= 1000 ? `${m / 1000} km` : `${m} m`, sx + L, sy - 3, { size: 2.8, halo: null });
  // Cartouche.
  const name = (city.name ?? city.id).toUpperCase(), sub = meta.sub;
  g.save(); g.font = "700 6px 'Helvetica Neue', Arial, sans-serif"; if ('letterSpacing' in g) g.letterSpacing = '1.2px';
  const w1 = g.measureText(name).width; g.font = "italic 500 3.4px Georgia, serif"; if ('letterSpacing' in g) g.letterSpacing = '0px';
  const w = Math.max(w1, g.measureText(sub).width) + 10; g.restore();
  const cx = 249 - w, cy = 232;
  k.fill(rect(cx, cy, w, 17), 'rgba(246,242,233,0.94)', C.ink, 0.45);
  k.line([[cx + 1.4, cy + 10.6], [cx + w - 1.4, cy + 10.6]], 'rgba(44,48,54,0.5)', 0.2);
  k.label(name, cx + w / 2, cy + 6, { size: 6, halo: null, track: 0.2 });
  k.label(sub, cx + w / 2, cy + 13.8, { serif: true, size: 3.4, halo: null, track: 0 });
}

export function drawCityPlan(cv, city) {
  const g = cv.getContext('2d');
  const n = cv.width, px = n / 256;
  g.save();
  g.setTransform(px, 0, 0, px, 0, 0);
  g.lineJoin = 'round';
  const k = kit(g, city, px);
  k.fill([[0, 0], [256, 0], [256, 256], [0, 256]], C.paper);
  const id = PLANS[city.id] ? city.id : PLANS[templateOf(city.id)] ? templateOf(city.id) : 'manhattan';
  g.save(); PLANS[id](k); g.restore();
  finish(k, city, META[id]);
  g.restore();
}
