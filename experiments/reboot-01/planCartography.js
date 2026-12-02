// REBOOT-01 Architectural Nolli & Urban Masterplan 2D Cartography (512x512 logical 256x256 precision).
// Each city renders recognizable real-world urban morphology, landmark roof plans, parks, and water bathymetry.
import { templateOf } from './core/cityRegistry.js';

const ROOF_PALETTE = {
  manhattan: '#7f8c99', chicago: '#6e8094', venice: '#c68366', amsterdam: '#9e634e',
  paris: '#939ba6', barcelona: '#c28a68', lisbon: '#cc9068', santorini: '#f4f0e4',
  tokyo: '#8c909c', kyoto: '#6e7b86', fez: '#c7a16e', singapore: '#7f9b97',
};

const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const tint = (h, t, to = '#f4efe4') => {
  const a = hexRgb(h), b = hexRgb(to);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
};
const rngOf = id => {
  let s = [...String(id)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function makeCtx(g, city) {
  const R = rngOf(city.id);
  const INK = city.cardColor || '#3a4652';
  const B = ROOF_PALETTE[city.id] ?? ROOF_PALETTE[templateOf(city.id)] ?? INK;
  const P = '#f3eee2', W = '#9abbc6', G = '#c1cda3', ROAD = '#ebe4d3';

  const polyPath = pts => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  };
  const stroke = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
  const fillPoly = (pts, c, sc = null, sw = 0.3) => {
    polyPath(pts); g.fillStyle = c; g.fill();
    if (sc) stroke(sc, sw);
  };
  const waterStroke = w => {
    stroke('#dce9e3', w + 5.2);
    stroke('#618590', w + 1.4);
    stroke('#bcd6d8', w + 0.4);
    if (w > 1.0) stroke(W, Math.max(0.5, w - 0.9));
  };
  const waterPoly = pts => { fillPoly(pts, W); polyPath(pts); waterStroke(0); };
  const waterLine = (pts, w) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    waterStroke(w);
  };
  const roadLine = (pts, w, center = false) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    stroke('#9c9484', w + 0.6);
    stroke(ROAD, w);
    if (center) { g.setLineDash([2.2, 2.2]); stroke('#b8b0a0', 0.35); g.setLineDash([]); }
  };

  // Architectural roof footprint with directional cast shadow, lit plane, ridge & hairline ink
  const bldg = (pts, col = B, shadow = 1.4) => {
    fillPoly(pts.map(([x, y]) => [x + shadow, y + shadow * 1.1]), '#23293326');
    fillPoly(pts, col, '#36393f', 0.32);
    if (pts.length === 4) {
      const [a, b, c, d] = pts;
      const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const lng = Math.hypot(a[0] - b[0], a[1] - b[1]) > Math.hypot(a[0] - d[0], a[1] - d[1]);
      const [r, s] = lng ? [m(a, d), m(b, c)] : [m(a, b), m(d, c)];
      fillPoly(lng ? [a, b, s, r] : [a, r, s, d], tint(col, 0.25, '#fff8ea'));
      g.beginPath(); g.moveTo(r[0], r[1]); g.lineTo(s[0], s[1]); stroke(tint(col, 0.45, '#2b2e33'), 0.28);
      polyPath(pts); stroke('#36393f', 0.32);
    }
  };
  const box = (x, y, w, h, col = B, sh = 1.3) => bldg([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], col, sh);

  // Architectural block typologies (H-plan, U-court, L-wing, setback tower, perimeter court)
  const blockType = (x, y, w, h, col = B, force = null) => {
    const t = force ?? (R() < 0.28 ? 'u' : R() < 0.55 ? 'h' : R() < 0.78 ? 'l' : 'row');
    if (t === 'u' && w > 8 && h > 8) {
      const d = Math.min(w, h) * 0.28;
      box(x, y, w, d, col, 1.1); box(x, y + d, d, h - d, col, 1.1); box(x + w - d, y + d, d, h - d, col, 1.1);
      fillPoly([[x + d + 0.5, y + d + 0.5], [x + w - d - 0.5, y + d + 0.5], [x + w - d - 0.5, y + h - 0.5], [x + d + 0.5, y + h - 0.5]], '#d6dec0');
    } else if (t === 'h' && w > 9 && h > 9) {
      const d = w * 0.27, bar = h * 0.28;
      box(x, y, d, h, col, 1.2); box(x + w - d, y, d, h, col, 1.2); box(x + d, y + (h - bar) / 2, w - 2 * d, bar, tint(col, 0.12), 1.0);
    } else if (t === 'l' && w > 7 && h > 7) {
      const d = Math.min(w, h) * 0.36;
      box(x, y, w, d, col, 1.1); box(x, y + d, d, h - d, col, 1.1);
    } else {
      const n = Math.max(2, Math.round(w / 4.2)), pw = w / n;
      for (let i = 0; i < n; i++) {
        const ins = R() * 1.1;
        box(x + i * pw, y + ins, pw - 0.5, h - ins - R() * 0.8, R() > 0.86 ? tint(col, 0.2, INK) : col, 1.0);
      }
    }
  };

  const tree = (x, y, r, col = '#5d7c54') => {
    g.fillStyle = '#2d3b282c';
    g.beginPath(); g.arc(x + 0.9, y + 1.1, r, 0, Math.PI * 2); g.fill();
    for (const [dx, dy, kr, c] of [[0.38, 0.12, 0.72, col], [-0.38, 0.05, 0.74, col], [0, -0.38, 0.68, tint(col, 0.24, '#e5edd4')]]) {
      g.fillStyle = c; g.beginPath(); g.arc(x + dx * r, y + dy * r, kr * r, 0, Math.PI * 2); g.fill();
    }
    g.beginPath(); g.arc(x, y, r * 0.95, 0, Math.PI * 2); stroke('#32422d70', 0.25);
  };

  const park = (x, y, w, h, style = 'lawn') => {
    fillPoly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], G, '#748664', 0.35);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    if (style === 'central') {
      // Winding paths + Reservoir + Great Lawn + peripheral oak groves
      g.strokeStyle = '#efe9da'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, y + h * 0.28); g.bezierCurveTo(x + w * 0.35, y + h * 0.18, x + w * 0.65, y + h * 0.42, x + w, y + h * 0.24); g.stroke();
      g.beginPath(); g.moveTo(x, y + h * 0.72); g.bezierCurveTo(x + w * 0.3, y + h * 0.85, x + w * 0.7, y + h * 0.62, x + w, y + h * 0.76); g.stroke();
      g.fillStyle = '#8db3bf'; g.beginPath(); g.ellipse(x + w * 0.56, y + h * 0.36, w * 0.22, h * 0.12, -0.1, 0, Math.PI * 2); g.fill(); stroke('#5e828d', 0.35);
      g.fillStyle = '#cfdaae'; g.beginPath(); g.ellipse(x + w * 0.44, y + h * 0.66, w * 0.24, h * 0.13, 0.1, 0, Math.PI * 2); g.fill();
    } else if (style === 'formal') {
      g.strokeStyle = '#efe9da'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x + w / 2, y + h); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
      g.fillStyle = '#8db3bf'; g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.14, 0, Math.PI * 2); g.fill(); stroke('#5e828d', 0.35);
    }
    const cnt = Math.max(4, Math.round((w + h) / 10));
    for (let i = 0; i < cnt; i++) {
      const tx = x + (0.08 + 0.84 * R()) * w, ty = y + (0.08 + 0.84 * R()) * h;
      if (Math.hypot((tx - x) / w - 0.5, (ty - y) / h - 0.5) < 0.24) continue;
      tree(tx, ty, 1.3 + R() * 1.1);
    }
    g.restore();
  };

  return { g, R, INK, B, P, W, G, ROAD, fillPoly, waterPoly, waterLine, roadLine, bldg, box, blockType, tree, park, stroke, polyPath };
}

const PLANS = {
  manhattan(k) {
    const { g, B, INK, W, P } = k;
    // Hudson & East Rivers with authentic finger piers
    k.waterPoly([[0, 0], [28, 0], [23, 88], [21, 176], [28, 256], [0, 256]]);
    k.waterPoly([[226, 0], [256, 0], [256, 256], [224, 256], [231, 168], [228, 82]]);
    for (let y = 18; y < 240; y += 16) {
      k.box(13, y, 14, 3.2, '#b9af9c', 0.5);
      k.box(227, y + 4, 14, 3.2, '#b9af9c', 0.5);
    }
    // 1811 Commissioners' Grid with H / U / courtyard / setback blocks
    const xs = [34, 68, 102, 136, 170, 198], ys = [];
    for (let y = 8; y < 244; y += 17) ys.push(y);
    for (let i = 0; i < xs.length; i++) {
      const bw = i === 5 ? 21 : 28;
      for (let j = 0; j < ys.length; j++) {
        if (i >= 1 && i <= 2 && j >= 2 && j <= 6) continue; // Central Park
        const col = j >= 10 ? INK : B;
        k.blockType(xs[i], ys[j], bw, 12.5, col);
      }
    }
    // Central Park (Reservoir, Great Lawn, winding paths)
    k.park(68, 42, 62, 79, 'central');
    // Broadway diagonal with Times Square & Union Square bowties
    k.roadLine([[46, 256], [198, 0]], 4.2, true);
    for (const [px, py] of [[112, 145], [88, 185], [142, 95]]) {
      k.fillPoly([[px - 5, py - 2], [px + 5, py - 4], [px + 4, py + 4], [px - 4, py + 3]], '#e6dfd0', '#8d8575', 0.4);
    }
    // Empire State & Chrysler Art Deco setback landmarks
    k.box(139, 145, 22, 11, INK, 2.2); k.box(144, 147.5, 12, 6, tint(INK, 0.25), 1.4);
    k.box(172, 128, 18, 11, INK, 2.0);
  },

  chicago(k) {
    const { g, B, INK, W, P } = k;
    k.waterPoly([[224, 0], [256, 0], [256, 256], [222, 256]]);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
      const x = 10 + i * 33, y = 10 + j * 34;
      if (i >= 4 && j >= 3 && j <= 5) continue; // Millennium / Grant Park
      const col = i >= 2 && i <= 4 && j >= 2 && j <= 4 ? INK : B;
      // Mid-block service alley splitting each Loop block
      k.blockType(x, y, 27, 11.5, col);
      k.blockType(x, y + 15.5, 27, 11.5, col);
    }
    // Millennium Park (reflecting basin + pavilion lawn + Cloud Gate)
    k.park(142, 112, 74, 96, 'formal');
    g.fillStyle = '#c8d2d8'; g.beginPath(); g.ellipse(179, 134, 11, 6, 0, 0, Math.PI * 2); g.fill(); k.stroke('#36393f', 0.4);
    // Chicago River Fork + Bascule Bridges
    k.waterLine([[226, 84], [140, 82], [96, 94], [90, 150], [90, 256]], 11);
    k.waterLine([[96, 92], [88, 42], [88, 0]], 8.5);
    for (const [bx, by, bw, bh] of [[176, 76, 5, 13], [132, 76, 5, 13], [84, 146, 13, 5], [84, 38, 11, 5]]) {
      k.box(bx, by, bw, bh, P, 0.6);
    }
    // Willis Tower 3x3 bundled-tube footprint & Marina City twin circles
    k.box(46, 148, 18, 18, INK, 2.4); k.box(50, 152, 10, 10, tint(INK, 0.25), 1.2);
    for (const cx of [148, 164]) { g.fillStyle = INK; g.beginPath(); g.arc(cx, 66, 5.5, 0, Math.PI * 2); g.fill(); k.stroke('#f3eee2', 0.5); }
  },

  venice(k) {
    const { g, R, B, INK, W, P } = k;
    k.waterPoly([[0, 0], [256, 0], [256, 256], [0, 256]]);
    const isle = [[18, 104], [58, 48], [126, 32], [198, 46], [240, 92], [232, 166], [184, 212], [112, 224], [46, 198], [12, 148]];
    k.fillPoly(isle, P); k.polyPath(isle); k.waterStroke?.(0);
    g.save(); k.polyPath(isle); g.clip();
    for (let x = 14; x < 242; x += 14) for (let y = 26; y < 224; y += 12) {
      if (R() > 0.16) k.blockType(x + R() * 2, y + R() * 2, 10.5, 8.5, B, R() < 0.4 ? 'u' : 'row');
      else k.tree(x + 5, y + 5, 2.2);
    }
    // Branching Rii canals
    for (const pts of [[[68, 78], [56, 44]], [[116, 70], [128, 30]], [[166, 108], [204, 42]], [[62, 134], [18, 150]], [[104, 152], [84, 218]], [[174, 166], [192, 214]]]) {
      k.waterLine(pts, 4.4);
    }
    g.restore();
    // Grand Canal S-curve + Rialto Bridge
    k.waterLine([[0, 96], [84, 34], [106, 206], [256, 144]], 13.5);
    for (const [ax, ay, bx, by] of [[48, 68, 54, 84], [114, 114, 128, 102], [204, 152, 210, 168]]) k.roadLine([[ax, ay], [bx, by]], 4.2);
    // Piazza San Marco + Basilica 5-dome plan + Campanile
    k.fillPoly([[134, 116], [170, 112], [172, 132], [136, 134]], '#e7dfd0', '#8d8575', 0.4);
    k.box(172, 114, 14, 14, INK, 1.8);
    for (const [dx, dy] of [[179, 121], [175, 121], [183, 121], [179, 117], [179, 125]]) {
      g.fillStyle = tint(INK, 0.35); g.beginPath(); g.arc(dx, dy, 2.2, 0, Math.PI * 2); g.fill();
    }
    k.box(164, 132, 4.5, 4.5, INK, 1.6);
  },

  amsterdam(k) {
    const { g, R, B, INK, W, P } = k;
    const cx = 128, cy = 14;
    for (const r of [34, 58, 70, 90, 102, 122, 134, 154, 168, 190, 204]) {
      for (let a = 0.04; a < Math.PI - 0.04; a += 7.2 / r) {
        g.save(); g.translate(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.rotate(a + Math.PI / 2);
        k.box(-2.8, -3.5, 5.4, 6.2 + R() * 3.2, R() < 0.2 ? INK : B, 0.9);
        g.restore();
      }
      for (let a = 0.14; a < Math.PI - 0.14; a += 13 / r) k.tree(cx + (r + 5.8) * Math.cos(a), cy + (r + 5.8) * Math.sin(a), 1.3);
    }
    for (let a = 0.14; a < Math.PI; a += 0.22) k.roadLine([[cx + 28 * Math.cos(a), cy + 28 * Math.sin(a)], [cx + 214 * Math.cos(a), cy + 214 * Math.sin(a)]], 2.8);
    for (const [r, w] of [[48, 6.4], [80, 7.6], [112, 7.6], [144, 7.6], [180, 7.0], [212, 9.5]]) {
      g.beginPath(); g.arc(cx, cy, r, -0.04, Math.PI + 0.04); waterStroke(w);
    }
    function waterStroke(w) { k.waterLine([], 0); } // unused local shadow
    for (const a of [0.42, 1.15, 1.98, 2.72]) k.waterLine([[cx + 44 * Math.cos(a), cy + 44 * Math.sin(a)], [cx + 214 * Math.cos(a), cy + 214 * Math.sin(a)]], 4.2);
    k.waterPoly([[0, 0], [256, 0], [256, 22], [0, 22]]);
    // Dam Square + Royal Palace
    k.fillPoly([[116, 26], [140, 26], [140, 40], [116, 40]], '#e8e1d2', '#8c8474', 0.4);
    k.box(120, 28, 16, 10, INK, 1.6);
  },

  paris(k) {
    const { g, R, B, INK, P } = k;
    for (let y = 4; y < 252; y += 18) for (let x = 4; x < 252; x += 24) {
      if (R() < 0.16) k.park(x, y, 20, 14, 'formal');
      else k.blockType(x + R() * 2, y + R() * 2, 20, 14, B, 'u');
    }
    // Two Haussmann Etoiles (12-ray & 8-ray) + boulevard trees
    for (const [x, y, m] of [[84, 80, 12], [188, 188, 8]]) {
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + 0.2, dx = Math.cos(a), dy = Math.sin(a);
        k.roadLine([[x, y], [x + 260 * dx, y + 260 * dy]], 5.5, true);
        if (i % 3 === 0) for (let t = 22; t < 180; t += 9) k.tree(x + t * dx - 2.6 * dy, y + t * dy + 2.6 * dx, 1.3);
      }
    }
    // Seine + Ile de la Cite + Notre-Dame cruciform plan + bridges
    k.waterLine([[0, 152], [80, 120], [140, 208], [256, 132]], 15);
    k.fillPoly([[108, 158], [134, 150], [152, 160], [130, 168]], P, '#618590', 0.5);
    k.box(126, 156, 10, 6, INK, 1.4);
    for (const [bx, by] of [[64, 142], [124, 152], [192, 164]]) k.roadLine([[bx, by - 11], [bx, by + 11]], 3.6);
    for (const [x, y, r] of [[84, 80, 14], [188, 188, 10]]) {
      g.fillStyle = P; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); k.stroke('#36393f', 0.7);
      k.box(x - 3, y - 3, 6, 6, INK, 1.2);
    }
  },

  barcelona(k) {
    const { B, INK, P } = k;
    const c = 7.2, s = 26;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const x = 4 + i * 32.5, y = 4 + j * 32.5;
      const pts = [[x + c, y], [x + s - c, y], [x + s, y + c], [x + s, y + s - c], [x + s - c, y + s], [x + c, y + s], [x, y + s - c], [x, y + c]];
      k.fillPoly(pts, '#d2c2aa80', '#70685a', 0.25);
      k.blockType(x + 2.5, y + 2.5, s - 5, s - 5, i === 5 && j === 2 ? INK : B, 'u');
    }
    k.roadLine([[0, 52], [256, 208]], 7.5, true);
    k.waterPoly([[256, 184], [256, 256], [132, 256]]);
  },

  lisbon(k) {
    const { g, B, INK, P } = k;
    // Contour lines + Alfama curved terrace fabric
    for (let r = 0; r < 9; r++) {
      const y0 = 12 + r * 21, f = r * 0.7;
      g.strokeStyle = '#8b817060'; g.lineWidth = 0.6;
      g.beginPath(); for (let x = 0; x <= 256; x += 6) g.lineTo(x, y0 - 6 + 10 * Math.sin(x / 36 + f)); g.stroke();
      for (let x = 4; x < 252; x += 15) {
        const y = y0 + 10 * Math.sin(x / 36 + f);
        k.blockType(x, y, 12, 8.5, B, 'row');
        if (k.R() < 0.26) k.tree(x + 6, y + 11, 1.7);
      }
    }
    // Tagus + Praca do Comercio U-arcade
    k.waterPoly([[0, 208], [80, 200], [160, 212], [256, 196], [256, 256], [0, 256]]);
    k.fillPoly([[92, 174], [156, 174], [156, 206], [92, 206]], P, '#8c8474', 0.4);
    k.box(94, 174, 60, 6, INK, 1.3); k.box(94, 180, 6, 22, INK, 1.3); k.box(148, 180, 6, 22, INK, 1.3);
    for (const x of [48, 180]) k.roadLine([[x, 36], [x + 8, 192]], 2.6);
  },

  santorini(k) {
    const { g, R, B, INK, W, P } = k;
    k.waterPoly([[0, 0], [256, 0], [256, 256], [0, 256]]);
    g.beginPath(); g.arc(236, 128, 152, 0, Math.PI * 2); g.fillStyle = P; g.fill(); k.waterStroke?.(0);
    g.beginPath(); g.arc(28, 128, 112, 0, Math.PI * 2); g.fillStyle = W; g.fill();
    k.fillPoly([[36, 112], [60, 104], [68, 128], [48, 144], [28, 132]], P, '#618590', 0.5);
    for (let i = 0; i < 110; i++) {
      const a = -0.98 + R() * 1.96, rad = 118 + R() * 44, x = 28 + rad * Math.cos(a), y = 128 + rad * Math.sin(a);
      k.box(x, y, 7.2, 5.6, i % 9 === 0 ? INK : B, 1.0);
      if (i % 14 === 0) k.tree(x + 7.5, y + 6.5, 1.6);
      if (R() > 0.85) { g.fillStyle = '#3b73a8'; g.beginPath(); g.arc(x + 3.6, y + 2.5, 2.5, 0, Math.PI * 2); g.fill(); }
    }
  },

  tokyo(k) {
    const { g, R, B, INK } = k;
    for (let y = 4; y < 252; y += 9.5) for (let x = 4; x < 252;) {
      const w = 4 + R() * 7; k.box(x, y, w, 6.8, R() > 0.86 ? INK : B, 0.9); x += w + 2.0;
    }
    // Imperial Palace moat + gardens + Yamanote loop + Tokyo Bay
    k.park(96, 106, 40, 32, 'central');
    k.waterLine([[94, 104], [138, 104], [138, 140], [94, 140], [94, 104]], 3.2);
    k.waterPoly([[174, 256], [256, 170], [256, 256]]);
    k.roadLine([[0, 80], [80, 104], [140, 60], [256, 88]], 4.5, true);
    k.roadLine([[60, 0], [88, 120], [72, 256]], 4.5, true);
    g.strokeStyle = INK; g.lineWidth = 3.2; g.beginPath(); g.ellipse(124, 116, 76, 88, 0.3, 0, Math.PI * 2); g.stroke();
    for (const [x, y] of [[88, 52], [60, 140], [172, 84], [144, 192]]) {
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, 6.2, 0, Math.PI * 2); g.fill();
    }
  },

  kyoto(k) {
    const { B, INK, G } = k;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const x = 6 + i * 52, y = 6 + j * 50;
      if (i === 1 && j === 0) { k.park(x, y, 96, 42, 'central'); k.box(x + 34, y + 14, 22, 12, INK, 1.6); continue; }
      if (i === 2 && j === 0) continue;
      k.blockType(x, y, 46, 17, B, 'row');
      k.blockType(x, y + 25, 46, 17, B, 'row');
      for (let s = 4; s < 44; s += 8) k.tree(x + s, y + 20.5, 1.4, s % 16 === 4 ? '#c47b86' : '#5d7c54');
    }
    k.fillPoly([[208, 0], [214, 0], [214, 256], [208, 256]], G);
    k.waterPoly([[214, 0], [234, 0], [234, 256], [214, 256]]);
    k.fillPoly([[234, 0], [240, 0], [240, 256], [234, 256]], G);
  },

  fez(k) {
    const { g, R, B, INK, G, P } = k;
    k.fillPoly([[0, 0], [256, 0], [256, 256], [0, 256]], G);
    const wall = [[16, 40], [80, 12], [172, 20], [240, 56], [244, 152], [208, 236], [104, 244], [24, 200], [8, 120]];
    k.fillPoly(wall, P);
    g.save(); k.polyPath(wall); g.clip();
    const N = 11, s = 256 / N, jx = [];
    for (let i = 0; i <= N; i++) {
      jx[i] = [];
      for (let j = 0; j <= N; j++) jx[i][j] = [i * s + (R() - 0.5) * s * 0.65, j * s + (R() - 0.5) * s * 0.65];
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const q = [jx[i][j], jx[i + 1][j], jx[i + 1][j + 1], jx[i][j + 1]];
      const m = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
      const ins = q.map(p => [m[0] + (p[0] - m[0]) * 0.82, m[1] + (p[1] - m[1]) * 0.82]);
      k.bldg(ins, B, 0.9);
      const inner = q.map(p => [m[0] + (p[0] - m[0]) * 0.34, m[1] + (p[1] - m[1]) * 0.34]);
      k.fillPoly(inner, R() > 0.65 ? '#9abbc6' : '#c9d6ab');
    }
    g.restore();
    k.polyPath(wall); k.stroke(INK, 4.0);
    for (const [x, y] of [[80, 12], [244, 152], [24, 200]]) k.box(x - 5, y - 5, 10, 10, INK, 1.4);
  },

  singapore(k) {
    const { g, R, B, INK, W, G } = k;
    k.fillPoly([[0, 0], [256, 0], [256, 256], [0, 256]], G);
    k.waterPoly([[0, 214], [96, 198], [168, 224], [256, 190], [256, 256], [0, 256]]);
    g.beginPath(); g.ellipse(116, 52, 32, 18, 0.2, 0, Math.PI * 2); g.fillStyle = W; g.fill(); k.stroke('#618590', 0.6);
    const nodes = [[56, 120], [140, 128], [200, 72], [192, 176]];
    k.roadLine([...nodes, nodes[0]], 6.0, true);
    for (const [cx, cy] of nodes) {
      for (let i = 0; i < 16; i++) {
        const a = R() * 2 * Math.PI, r = 10 + R() * 34;
        k.tree(cx + r * Math.cos(a), cy + r * Math.sin(a), 1.8 + R() * 1.8);
      }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const x = cx + i * 14 - 5, y = cy + j * 14 - 4, tower = R() > 0.4;
        k.box(x, y, 10.5, 8.8, tower ? INK : B, 1.4);
        if (tower) k.fillPoly([[x + 1.5, y + 1.5], [x + 9, y + 1.5], [x + 9, y + 3.8], [x + 1.5, y + 3.8]], G);
      }
    }
  },
};

export function drawCityPlan(cv, city) {
  const g = cv.getContext('2d');
  const n = cv.width;
  g.save();
  g.setTransform(n / 256, 0, 0, n / 256, 0, 0);
  g.lineJoin = 'round';
  const k = makeCtx(g, city);
  k.fillPoly([[0, 0], [256, 0], [256, 256], [0, 256]], k.P);
  const drawFn = PLANS[city.id] ?? PLANS[templateOf(city.id)] ?? PLANS.manhattan;
  drawFn(k);
  // Archival paper vignette + double-hairline cartographic neatline + scale bar
  const vig = g.createRadialGradient(128, 128, 70, 128, 128, 184);
  vig.addColorStop(0, 'rgba(243,238,226,0)');
  vig.addColorStop(1, 'rgba(130,118,96,0.12)');
  g.fillStyle = vig; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#36393f'; g.lineWidth = 0.9; g.strokeRect(2.5, 2.5, 251, 251);
  g.strokeStyle = '#36393f60'; g.lineWidth = 0.45; g.strokeRect(5, 5, 246, 246);
  g.fillStyle = '#f3eee2de'; g.fillRect(186, 236, 58, 12);
  g.fillStyle = '#36393f'; g.fillRect(190, 240.5, 20, 3);
  g.strokeStyle = '#36393f'; g.lineWidth = 0.5; g.strokeRect(190, 240.5, 40, 3);
  g.restore();
}
