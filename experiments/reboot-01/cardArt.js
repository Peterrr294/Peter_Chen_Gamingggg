// drawMinimalCityCard: architectural-drafting fallback prints; generateCityCover: painted covers for custom / AI cities (below).
// Refined architectural-drafting & topographic print covers for the 12 city cards.
// Muted warm-vellum and slate-ink palette with subtle contour lines and fine architectural elevation strokes.

const INK = '#22252b';
const PAPER = '#f2ede2';

function sky(g, top = '#e7e4dc', bot = '#f5f1e7', accent = '#c9c1b0') {
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top);
  gr.addColorStop(1, bot);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  // Subtle topographic drafting arcs instead of bright cartoon sun circles
  g.strokeStyle = accent;
  g.lineWidth = 0.9;
  for (const r of [48, 76, 106, 138]) {
    g.beginPath();
    g.arc(198, 52, r, Math.PI * 0.45, Math.PI * 1.12);
    g.stroke();
  }
}

function poly(g, pts, fill, stroke = INK, lw = 2) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}

function box(g, x, y, w, h, fill, stroke = INK, lw = 2) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.strokeRect(x, y, w, h); }
}

function line(g, pts, stroke = INK, lw = 2) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = stroke;
  g.lineWidth = lw;
  g.stroke();
}

function water(g, y, color = '#8cb7c4', wave = '#d7e8ec') {
  g.fillStyle = color;
  g.fillRect(0, y, 256, 256 - y);
  line(g, [[0, y], [256, y]], INK, 2);
  g.strokeStyle = wave;
  g.lineWidth = 2;
  for (const [wx, wy, ww] of [[24, y + 16, 44], [116, y + 26, 56], [186, y + 14, 40], [56, y + 40, 52]]) {
    line(g, [[wx, wy], [wx + ww, wy]], wave, 2);
  }
}

function tree(g, x, y, r, fill = '#7da072') {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.8;
  g.stroke();
}

const CITIES = {
  manhattan(g) {
    sky(g, '#d6e3ea', '#f5ede0', [200, 54, 18, '#f2d39c']);
    // Background towers
    box(g, 24, 124, 34, 96, '#b7c1c9');
    box(g, 194, 118, 36, 102, '#b7c1c9');
    // Chrysler-style Art Deco tower
    box(g, 152, 104, 34, 116, '#d9cfc1');
    poly(g, [[154, 104], [169, 72], [184, 104]], '#dfe4e8');
    line(g, [[169, 72], [169, 50]], INK, 2);
    // Empire State Building
    box(g, 78, 128, 60, 92, '#c8beb0');
    box(g, 88, 92, 40, 36, '#d6cdc0');
    box(g, 97, 66, 22, 26, '#e2dad0');
    poly(g, [[102, 66], [108, 44], [114, 66]], '#d5dce2');
    line(g, [[108, 44], [108, 22]], INK, 2.2);
    for (let y = 100; y < 210; y += 14) line(g, [[94, y], [122, y]], '#8f887d', 1.2);
    // Central Park green strip + ground
    g.fillStyle = '#87a878';
    g.fillRect(0, 214, 256, 42);
    line(g, [[0, 214], [256, 214]], INK, 2);
    for (const [tx, ty, tr] of [[24, 214, 14], [46, 218, 11], [218, 214, 15], [238, 218, 11]]) tree(g, tx, ty, tr);
  },

  chicago(g) {
    sky(g, '#d5e2eb', '#f4ece0', [54, 54, 17, '#f2d39c']);
    // John Hancock Center (X-braced)
    poly(g, [[164, 190], [174, 64], [202, 64], [212, 190]], '#56626e');
    line(g, [[179, 64], [179, 36]], INK, 2);
    line(g, [[197, 64], [197, 36]], INK, 2);
    for (const [y0, y1] of [[70, 106], [106, 146], [146, 186]]) {
      line(g, [[174, y0], [206, y1]], '#2b3238', 1.6);
      line(g, [[204, y0], [170, y1]], '#2b3238', 1.6);
    }
    // Willis Tower
    box(g, 42, 76, 46, 114, '#47515c');
    box(g, 52, 50, 26, 26, '#56626e');
    line(g, [[59, 50], [59, 22]], INK, 2);
    line(g, [[71, 50], [71, 22]], INK, 2);
    // Cloud Gate bean
    g.fillStyle = '#cfd8df';
    g.beginPath();
    g.ellipse(128, 184, 28, 15, 0, Math.PI, 0);
    g.closePath();
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke();
    // River & bascule bridge
    water(g, 190, '#7eaeb8', '#cde3e7');
    box(g, 24, 178, 14, 24, '#b88267');
    box(g, 218, 178, 14, 24, '#b88267');
    line(g, [[38, 186], [218, 186]], '#6b757e', 5);
    line(g, [[38, 184], [218, 184]], INK, 1.8);
  },

  venice(g) {
    sky(g, '#dce8ed', '#f7efe1', [60, 56, 18, '#f3d49b']);
    // St Mark's Campanile & Basilica domes
    box(g, 168, 66, 24, 114, '#c97859');
    poly(g, [[166, 66], [180, 34], [194, 66]], '#89a18e');
    for (const [dx, dy, r] of [[112, 134, 16], [140, 136, 13]]) {
      g.fillStyle = '#b9c6c9';
      g.beginPath(); g.arc(dx, dy, r, Math.PI, 0); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    }
    box(g, 92, 134, 64, 46, '#e5d8c3');
    // Waterfront palazzi
    box(g, 14, 114, 44, 66, '#d99672');
    poly(g, [[12, 114], [36, 100], [60, 114]], '#b86246');
    box(g, 200, 118, 42, 62, '#dfb685');
    poly(g, [[198, 118], [221, 104], [244, 118]], '#b86246');
    // Grand Canal + Rialto-style arch bridge + Gondola
    water(g, 180, '#78aebc', '#cbe3e8');
    poly(g, [[58, 180], [128, 150], [198, 180], [182, 180], [128, 162], [74, 180]], '#ebe4d6');
    poly(g, [[84, 214], [156, 214], [168, 202], [160, 222], [92, 222], [78, 204]], '#2d3138');
  },

  amsterdam(g) {
    sky(g, '#dce6ea', '#f5ede0', [196, 52, 17, '#f2d39c']);
    // Narrow Dutch gable houses
    const houses = [
      [22, 92, 42, 88, '#c56b52', 'step'],
      [64, 82, 42, 98, '#d9a45b', 'bell'],
      [106, 96, 42, 84, '#6e8c7a', 'step'],
      [148, 86, 42, 94, '#6b7b8c', 'bell'],
      [190, 100, 44, 80, '#b55e4c', 'step'],
    ];
    for (const [x, y, w, h, c, roof] of houses) {
      box(g, x, y, w, h, c);
      if (roof === 'step') {
        poly(g, [[x, y], [x + 10, y], [x + 10, y - 12], [x + 32, y - 12], [x + 32, y], [x + w, y]], c);
      } else {
        poly(g, [[x, y], [x + w / 2, y - 18], [x + w, y]], c);
      }
      g.fillStyle = '#f5f2ea';
      for (let wy = y + 14; wy < y + h - 18; wy += 24) {
        g.fillRect(x + 8, wy, 10, 14);
        g.fillRect(x + 24, wy, 10, 14);
      }
    }
    // Canal & arched bridge
    water(g, 180, '#7eaab5', '#cde1e6');
    poly(g, [[46, 180], [128, 160], [210, 180], [194, 180], [128, 170], [62, 180]], '#a85f4b');
    tree(g, 32, 176, 14, '#7ea06f');
    tree(g, 224, 176, 14, '#7ea06f');
  },

  paris(g) {
    sky(g, '#dce6ec', '#f6eee0', [194, 56, 18, '#f3d49b']);
    // Eiffel Tower
    poly(g, [[92, 198], [118, 96], [126, 40], [130, 40], [138, 96], [164, 198], [148, 198], [128, 144], [108, 198]], '#7c6d63');
    line(g, [[128, 40], [128, 22]], INK, 2);
    line(g, [[106, 142], [150, 142]], INK, 2.5);
    line(g, [[114, 100], [142, 100]], INK, 2.5);
    // Haussmann wings
    box(g, 14, 128, 66, 70, '#e8dfd0');
    poly(g, [[12, 128], [22, 108], [74, 108], [80, 128]], '#6e7b87');
    box(g, 176, 128, 66, 70, '#e8dfd0');
    poly(g, [[176, 128], [182, 108], [234, 108], [244, 128]], '#6e7b87');
    // Seine
    water(g, 198, '#83b0bc', '#d3e5ea');
    tree(g, 76, 194, 13, '#7b9c6e');
    tree(g, 180, 194, 13, '#7b9c6e');
  },

  barcelona(g) {
    sky(g, '#e4e9e6', '#f7ebd8', [56, 52, 17, '#f2cc8f']);
    // Sagrada Familia spires
    for (const [x, h] of [[88, 132], [108, 152], [128, 166], [148, 152], [168, 132]]) {
      poly(g, [[x - 8, 196], [x, 196 - h], [x + 8, 196]], '#d6a477');
      g.fillStyle = '#e8c499';
      g.beginPath(); g.arc(x, 196 - h, 3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
    }
    box(g, 92, 148, 72, 48, '#c99368');
    // Eixample chamfered corner blocks
    box(g, 16, 136, 58, 60, '#dfaf84');
    box(g, 182, 136, 58, 60, '#dfaf84');
    g.fillStyle = '#d9cbb8';
    g.fillRect(0, 196, 256, 60);
    line(g, [[0, 196], [256, 196]], INK, 2);
    // Clean palm silhouettes
    for (const px of [52, 204]) {
      line(g, [[px, 196], [px, 162]], '#756452', 3);
      for (const a of [-0.7, -0.2, 0.2, 0.7]) line(g, [[px, 162], [px + Math.sin(a) * 16, 158 - Math.cos(a) * 10]], '#6c8c62', 2.4);
    }
  },

  lisbon(g) {
    sky(g, '#dce7ec', '#f6ede0', [192, 54, 17, '#f3d49b']);
    // 25 de Abril red bridge
    line(g, [[12, 128], [244, 128]], '#b85042', 3.5);
    for (const bx of [68, 188]) line(g, [[bx, 164], [bx, 84]], '#b85042', 4);
    g.strokeStyle = '#b85042'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(12, 128); g.quadraticCurveTo(40, 124, 68, 84); g.quadraticCurveTo(128, 126, 188, 84); g.quadraticCurveTo(216, 124, 244, 128); g.stroke();
    // Tagus
    water(g, 164, '#83b1be', '#d2e5ea');
    // Hillside terrace + Yellow Tram 28
    poly(g, [[0, 188], [256, 214], [256, 256], [0, 256]], '#ded4c3');
    box(g, 18, 146, 52, 46, '#e3c9a8');
    poly(g, [[16, 146], [44, 134], [72, 146]], '#c46a4e');
    // Tram
    g.save();
    g.translate(132, 174);
    g.rotate(0.08);
    box(g, -40, -18, 80, 32, '#e6b83e');
    box(g, -40, -18, 80, 14, '#fbfaf7');
    for (let wx = -32; wx <= 24; wx += 14) box(g, wx, -15, 10, 9, '#7a95a3', INK, 1.4);
    g.restore();
  },

  santorini(g) {
    sky(g, '#d6e7f0', '#f7f1e6', [54, 54, 17, '#f5d99c']);
    water(g, 178, '#4e8ea8', '#a6d1df');
    // Dramatic caldera cliff
    poly(g, [[20, 200], [72, 124], [256, 118], [256, 256], [0, 256], [0, 216]], '#c8bba4');
    // Whitewashed Cycladic cubes + blue domes
    box(g, 76, 110, 44, 34, '#fbfaf7');
    box(g, 124, 96, 52, 44, '#fbfaf7');
    box(g, 180, 108, 46, 36, '#fbfaf7');
    box(g, 102, 134, 48, 32, '#f2efe8');
    for (const [dx, dy, r] of [[150, 96, 19], [98, 110, 14], [203, 108, 14]]) {
      g.fillStyle = '#2d689c';
      g.beginPath(); g.arc(dx, dy, r, Math.PI, 0); g.fill();
      g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      line(g, [[dx, dy - r], [dx, dy - r - 7]], INK, 1.8);
      line(g, [[dx - 4, dy - r - 4], [dx + 4, dy - r - 4]], INK, 1.8);
    }
  },

  tokyo(g) {
    sky(g, '#dce6ec', '#f8eee0', [194, 54, 17, '#f0b89e']);
    // Mt Fuji in calm distance
    poly(g, [[120, 196], [176, 118], [192, 118], [248, 196]], '#9ab0bf');
    poly(g, [[160, 140], [176, 118], [192, 118], [208, 140], [196, 136], [184, 142], [172, 136]], '#fbfaf7');
    // Tokyo Tower
    poly(g, [[58, 196], [84, 94], [89, 44], [95, 44], [100, 94], [126, 196], [110, 196], [92, 150], [74, 196]], '#d15643');
    line(g, [[92, 44], [92, 22]], INK, 2);
    line(g, [[78, 116], [106, 116]], '#fbfaf7', 3);
    // Clean foreground blocks + sakura accent
    box(g, 16, 162, 34, 34, '#cfd6dc');
    box(g, 144, 154, 36, 42, '#b9c4cd');
    g.fillStyle = '#d9cbb8';
    g.fillRect(0, 196, 256, 60);
    line(g, [[0, 196], [256, 196]], INK, 2);
    tree(g, 206, 190, 16, '#e6b3be');
    tree(g, 228, 194, 12, '#eabec8');
  },

  kyoto(g) {
    sky(g, '#e4e7e2', '#f6ecda', [58, 56, 17, '#f2cf94']);
    // Soft misty hills
    poly(g, [[0, 176], [76, 132], [164, 154], [256, 128], [256, 204], [0, 204]], '#b6c4ae', null);
    // 5-tier Pagoda
    for (let i = 0; i < 5; i++) {
      const y = 166 - i * 22, w = 52 - i * 6;
      box(g, 128 - w / 2, y, w, 14, '#7d5a48');
      poly(g, [[128 - w / 2 - 10, y + 2], [128, y - 9], [128 + w / 2 + 10, y + 2]], '#475059');
    }
    line(g, [[128, 56], [128, 30]], INK, 2);
    // Vermilion Torii gate
    line(g, [[46, 198], [46, 152]], '#c94c38', 5);
    line(g, [[82, 198], [82, 152]], '#c94c38', 5);
    line(g, [[34, 152], [94, 152]], '#c94c38', 6);
    line(g, [[42, 164], [86, 164]], '#c94c38', 4);
    g.fillStyle = '#cfd4c3';
    g.fillRect(0, 198, 256, 58);
    line(g, [[0, 198], [256, 198]], INK, 2);
    tree(g, 206, 192, 15, '#c96b4b');
  },

  fez(g) {
    sky(g, '#e5e3d8', '#f6e7cc', [194, 54, 18, '#f0c988']);
    // Medina walls + square Minaret
    box(g, 176, 62, 32, 136, '#d6b07c');
    box(g, 184, 42, 16, 20, '#d6b07c');
    poly(g, [[184, 42], [192, 32], [200, 42]], '#6d9478');
    box(g, 18, 114, 158, 84, '#dfb988');
    // Ornate Bab Bou Jeloud horseshoe arch
    box(g, 58, 120, 72, 78, '#4e7ea1');
    g.fillStyle = PAPER;
    g.beginPath();
    g.arc(94, 154, 19, Math.PI * 0.85, Math.PI * 2.15);
    g.lineTo(110, 198);
    g.lineTo(78, 198);
    g.closePath();
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = '#d4b78c';
    g.fillRect(0, 198, 256, 58);
    line(g, [[0, 198], [256, 198]], INK, 2);
  },

  singapore(g) {
    sky(g, '#d8e7ec', '#f6efe2', [56, 54, 17, '#f2d39c']);
    // Marina Bay Sands (3 towers + SkyPark)
    for (const x of [66, 108, 150]) box(g, x, 72, 24, 112, '#8da4ad');
    poly(g, [[46, 72], [198, 66], [208, 76], [48, 82]], '#d8dfe2');
    // Supertrees
    for (const [sx, sy] of [[36, 146], [218, 138]]) {
      line(g, [[sx, 184], [sx, sy]], '#7b6370', 4);
      poly(g, [[sx - 20, sy], [sx, sy + 10], [sx + 20, sy]], '#6c9c78');
    }
    water(g, 184, '#76aab8', '#cde3e8');
  },
};

export function drawMinimalCityCard(cv, city) {
  const g = cv.getContext('2d');
  const n = cv.width;
  g.save();
  g.setTransform(n / 256, 0, 0, n / 256, 0, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  (CITIES[city.id] ?? (() => sky(g)))(g);
  g.strokeStyle = city.cardColor || INK;
  g.lineWidth = 2;
  g.strokeRect(1, 1, 254, 254);
  g.restore();
}

// ---------- Procedural painted cover for custom / AI-registered cities ----------
// generateCityCover(city) paints a 320 x 200 gouache-style miniature landscape in the muted, warm illustrated palette of the
// 12 built-in covers (assets/cards/*.png): a golden-hour sky, atmospheric ridges, a category scene and ink-sketch outlines,
// all brushed from many soft daubs. The scene follows city.category; city.cardColor tints accents and the overall glaze.
// Deterministic per city id (seeded RNG); returns a JPEG data URI. Needs a 2D canvas (page or OffscreenCanvas).
export const COVER_W = 320, COVER_H = 200;
const hexRgb = h => { const n = parseInt(String(h || '#5b6f8a').replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mixC = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(',')},${a})`;
function coverRng(id) {
  let s = 2166136261; for (const ch of String(id)) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function painter(g, rnd, tintRgb) {
  const P = { g };
  const jit = (c, k = 14) => c.map(v => v + (rnd() - 0.5) * k);
  const glaze = c => mixC(c, tintRgb, 0.10);
  // a soft elliptical brush daub; many overlapping daubs build the gouache texture
  P.dab = (x, y, rx, ry, c, a = 0.55, rot = 0) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.ellipse(0, 0, Math.max(0.3, rx), Math.max(0.3, ry), 0, 0, Math.PI * 2);
    g.fillStyle = css(glaze(c), a); g.fill(); g.restore();
  };
  // fill a polygon flat, then brush it with jittered daubs clipped to its shape
  P.fill = (pts, c, n = 30, size = 6, a = 0.35) => {
    g.save(); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = css(glaze(c)); g.fill(); g.clip();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let i = 0; i < n; i++) P.dab(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), size * (0.6 + rnd()), size * (0.25 + rnd() * 0.35), jit(c, 26), a, (rnd() - 0.5) * 0.6);
    g.restore();
  };
  P.rect = (x, y, w, h, c, n, size, a) => P.fill([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c, n ?? Math.max(4, (w * h) / 40), size ?? Math.max(2, Math.min(w, h) * 0.35), a);
  // hand-inked outline with a slight wobble, like the sketch lines on the built-in covers
  P.ink = (pts, close = true, w = 0.75, a = 0.7) => {
    g.beginPath(); pts.forEach(([x, y], i) => { const X = x + (rnd() - 0.5) * 0.5, Y = y + (rnd() - 0.5) * 0.5; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
    if (close) g.closePath(); g.strokeStyle = `rgba(62,46,38,${a})`; g.lineWidth = w; g.stroke();
  };
  P.sky = (top, mid, low) => {
    const gr = g.createLinearGradient(0, 0, 0, COVER_H * 0.7); gr.addColorStop(0, css(glaze(top))); gr.addColorStop(0.55, css(glaze(mid))); gr.addColorStop(1, css(glaze(low)));
    g.fillStyle = gr; g.fillRect(0, 0, COVER_W, COVER_H);
    const sx = 60 + rnd() * 200, sy = 40 + rnd() * 20, sun = g.createRadialGradient(sx, sy, 2, sx, sy, 120);
    sun.addColorStop(0, 'rgba(255,240,205,0.85)'); sun.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = sun; g.fillRect(0, 0, COVER_W, COVER_H);
    for (let k = 0; k < 5; k++) { const cx = rnd() * COVER_W, cy = 12 + rnd() * 50, w = 30 + rnd() * 50; for (let i = 0; i < 14; i++) P.dab(cx + (rnd() - 0.5) * w, cy + (rnd() - 0.5) * 7, 8 + rnd() * 12, 2.5 + rnd() * 3, [252, 244, 230], 0.22); }
  };
  // a noisy ridge silhouette around y0 with amplitude amp, filled to the bottom of the cover
  P.ridge = (y0, amp, c, peaks = 3, snow = false) => {
    const pts = [[0, COVER_H]]; const ph = rnd() * 6;
    for (let x = 0; x <= COVER_W; x += 4) { const s = Math.sin(x / COVER_W * Math.PI * peaks + ph); pts.push([x, y0 - amp * (0.55 + 0.45 * s) * (0.85 + rnd() * 0.15) - Math.abs(Math.sin(x * 0.11 + ph)) * amp * 0.12]); }
    pts.push([COVER_W, COVER_H]); P.fill(pts, c, 90, 9, 0.22);
    if (snow) for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i]; if (y < y0 - amp * 0.72) P.dab(x, y + 2 + rnd() * 3, 3 + rnd() * 3, 1.2 + rnd(), [246, 244, 240], 0.75, (rnd() - 0.5) * 0.8); }
    return pts;
  };
  P.water = (y0, c) => {
    const gr = g.createLinearGradient(0, y0, 0, COVER_H); gr.addColorStop(0, css(glaze(mixC(c, [235, 225, 205], 0.35)))); gr.addColorStop(1, css(glaze(c)));
    g.fillStyle = gr; g.fillRect(0, y0, COVER_W, COVER_H - y0);
    for (let i = 0; i < 140; i++) { const y = y0 + Math.pow(rnd(), 0.8) * (COVER_H - y0); P.dab(rnd() * COVER_W, y, 3 + rnd() * 10 * (y - y0 + 8) / 60, 0.5 + rnd() * 0.6, rnd() < 0.5 ? [250, 238, 214] : mixC(c, [20, 40, 60], 0.3), 0.35); }
  };
  P.tree = (x, y, r, c = [92, 128, 78]) => {
    for (let i = 0; i < 9; i++) P.dab(x + (rnd() - 0.5) * r * 1.2, y + (rnd() - 0.6) * r, r * (0.45 + rnd() * 0.35), r * (0.4 + rnd() * 0.3), jit(i < 3 ? mixC(c, [30, 50, 30], 0.35) : c, 20), 0.8);
    P.dab(x - r * 0.25, y - r * 0.35, r * 0.35, r * 0.25, mixC(c, [235, 225, 150], 0.35), 0.55);
  };
  P.cypress = (x, y, h, c = [70, 100, 64]) => { for (let i = 0; i < 7; i++) P.dab(x + (rnd() - 0.5) * 1.5, y - h * (i / 7) - h / 14, h * 0.13 * (1 - i / 9), h / 9, jit(c, 18), 0.85); };
  P.palm = (x, y, h) => {
    g.strokeStyle = 'rgba(110,84,60,0.95)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y - h / 2, x + 1, y - h); g.stroke();
    for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.48; P.dab(x + 1 + Math.cos(a) * 6, y - h + Math.sin(a) * 4 + 3, 6.5, 1.6, jit([88, 122, 70], 18), 0.9, a); }
  };
  // a building: lit face, shaded side, window daubs and a roof (gable / flat / mansard / dome)
  P.house = (x, y, w, h, wall, roof = 'gable', roofC = [176, 96, 70]) => {
    const side = Math.max(2, w * 0.28), shade = mixC(wall, [60, 50, 60], 0.32);
    P.rect(x, y - h, w, h, wall); P.rect(x + w, y - h + 1, side, h - 1, shade);
    const rows = Math.max(1, Math.floor(h / 9)), cols = Math.max(1, Math.floor(w / 6));
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (rnd() < 0.85) {
      g.fillStyle = css(rnd() < 0.25 ? [244, 214, 150] : mixC(tintRgb, [40, 40, 50], 0.45), 0.85); g.fillRect(x + (c + 0.5) * (w / cols) - 1, y - h + 4 + r * (h - 6) / rows, 2, 3);
    }
    if (roof === 'gable') {
      const pts = [[x - 1.5, y - h], [x + w / 2, y - h - w * 0.45], [x + w + 1.5, y - h]]; P.fill(pts, roofC, 6, 3, 0.4);
      P.fill([[x + w / 2, y - h - w * 0.45], [x + w + side, y - h + 1], [x + w, y - h]], mixC(roofC, [50, 30, 30], 0.3), 3, 2, 0.4); P.ink(pts, false);
    } else if (roof === 'mansard') {
      const pts = [[x - 1, y - h], [x + 2, y - h - 6], [x + w - 2, y - h - 6], [x + w + 1, y - h]]; P.fill(pts, [112, 120, 132], 6, 3, 0.4); P.ink(pts, false);
    } else if (roof === 'dome') {
      g.beginPath(); g.ellipse(x + w / 2, y - h, w / 2, w * 0.55, 0, Math.PI, 0); g.fillStyle = css(glaze([150, 170, 160])); g.fill();
      P.dab(x + w * 0.35, y - h - w * 0.3, w * 0.12, w * 0.18, [230, 236, 220], 0.6); P.rect(x + w / 2 - 0.8, y - h - w * 0.75, 1.6, w * 0.22, [190, 160, 90]);
    } else P.rect(x - 1, y - h - 1.5, w + side + 1, 1.5, mixC(wall, [255, 255, 255], 0.3), 2, 1, 0.3);
    P.ink([[x, y], [x, y - h], [x + w, y - h], [x + w, y]], false, 0.65, 0.6); P.ink([[x + w, y - h + 1], [x + w + side, y - h + 1], [x + w + side, y]], false, 0.5, 0.4);
  };
  // warm glaze in the card colour, paper grain, vignette and an inked border
  P.finish = () => {
    // oil / gouache texture: short directional strokes that re-use the paint underneath, slightly varied
    const src = g.getImageData(0, 0, COVER_W, COVER_H).data;
    for (let i = 0; i < 2600; i++) {
      const x = rnd() * COVER_W, y = rnd() * COVER_H, k = ((y | 0) * COVER_W + (x | 0)) * 4;
      const c = [src[k], src[k + 1], src[k + 2]].map(v => v + (rnd() - 0.45) * 22);
      g.save(); g.translate(x, y); g.rotate((y < COVER_H * 0.45 ? 0 : 0.5) * (rnd() - 0.5) + (rnd() - 0.5) * 0.35); g.beginPath();
      g.ellipse(0, 0, 1.6 + rnd() * 3.2, 0.6 + rnd() * 0.7, 0, 0, Math.PI * 2); g.fillStyle = css(c, 0.55); g.fill(); g.restore();
    }
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = css(tintRgb, 0.22); g.fillRect(0, 0, COVER_W, COVER_H); g.globalCompositeOperation = 'source-over';
    const img = g.getImageData(0, 0, COVER_W, COVER_H), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9; }
    g.putImageData(img, 0, 0);
    const v = g.createRadialGradient(COVER_W / 2, COVER_H / 2, COVER_H * 0.4, COVER_W / 2, COVER_H / 2, COVER_W * 0.62);
    v.addColorStop(0, 'rgba(120,90,60,0)'); v.addColorStop(1, 'rgba(110,80,55,0.28)'); g.fillStyle = v; g.fillRect(0, 0, COVER_W, COVER_H);
    g.strokeStyle = css(mixC(tintRgb, [40, 32, 28], 0.4), 0.8); g.lineWidth = 1.2; g.strokeRect(1, 1, COVER_W - 2, COVER_H - 2);
  };
  return P;
}

const COVER_SCENES = {
  // terraced gabled roofs stepping up a slope, snow-capped alpine ridge and a coastal strip
  hillside(P, rnd, tint) {
    P.sky([150, 178, 196], [236, 214, 182], [246, 226, 196]);
    P.ridge(78, 46, [150, 162, 184], 2.4, true); P.ridge(102, 26, [128, 146, 140], 3.3);
    P.water(118, [104, 150, 168]);
    const slope = x => 196 - (COVER_W - x) * 0.30;
    P.fill([[0, COVER_H], [0, slope(0) - 8], [COVER_W * 0.9, 200], [COVER_W, COVER_H]], [146, 140, 100], 120, 10, 0.3);
    const walls = [[238, 226, 206], [230, 196, 160], [214, 222, 214], [236, 210, 178], mixC(tint, [240, 230, 214], 0.55)];
    for (let row = 0; row < 7; row++) for (let x = 4 + row * 3; x < COVER_W * 0.82; x += 15 + rnd() * 9) {
      const base = slope(x) + row * 9 - 20; if (base > COVER_H + 10 || base < 70) continue;
      P.house(x, base, 11 + rnd() * 7, 10 + rnd() * 10, walls[Math.floor(rnd() * walls.length)], 'gable', mixC([182, 98, 68], [150, 70, 60], rnd()));
      if (rnd() < 0.22) P.cypress(x - 3, base, 14 + rnd() * 8);
    }
    for (let i = 0; i < 6; i++) P.tree(rnd() * 120, 190 + rnd() * 10, 7 + rnd() * 4, [104, 136, 82]);
  },
  // gabled canal houses, an arched stone bridge and water reflections
  canal(P, rnd, tint) {
    P.sky([158, 184, 198], [238, 218, 188], [246, 230, 204]);
    const wl = 128; const fronts = [];
    for (let x = -4; x < COVER_W; x += 15 + rnd() * 6) {
      const w = 13 + rnd() * 5, h = 46 + rnd() * 34; const c = [[180, 96, 72], [214, 176, 128], [150, 120, 100], [226, 210, 186], mixC(tint, [220, 200, 170], 0.45)][Math.floor(rnd() * 5)];
      P.house(x, wl, w, h, c, 'gable', mixC([90, 70, 64], [160, 88, 66], rnd())); fronts.push([x, w, h, c]);
    }
    P.water(wl, [92, 132, 140]);
    for (const [x, w, h, c] of fronts) for (let i = 0; i < 10; i++) P.dab(x + w / 2 + (rnd() - 0.5) * w, wl + 4 + rnd() * h * 0.7, w * 0.35, 0.9, mixC(c, [92, 132, 140], 0.45), 0.4);
    // humpbacked stone bridge: a curved deck over one semicircular arch, mirrored in the water
    const bx0 = 84, bx1 = 236, wy = 158, mid = (bx0 + bx1) / 2, ar = 34, deck = t => wy - 12 - 16 * Math.sin(t * Math.PI);
    const top = []; for (let i = 0; i <= 24; i++) top.push([bx0 + (bx1 - bx0) * i / 24, deck(i / 24)]);
    const arch = []; for (let i = 0; i <= 20; i++) { const a = Math.PI * i / 20; arch.push([mid + ar * Math.cos(a), wy - ar * 0.78 * Math.sin(a)]); }
    const span = [...top, [bx1, wy], ...arch, [bx0, wy]];
    for (let i = 0; i < 30; i++) P.dab(mid + (rnd() - 0.5) * (bx1 - bx0), wy + 3 + rnd() * 26, 8 + rnd() * 8, 1, [150, 140, 120], 0.35); // reflection
    const g = P.g; g.save(); g.beginPath(); g.ellipse(mid, wy, ar, ar * 0.7, 0, 0, Math.PI); g.fillStyle = 'rgba(52,70,78,0.55)'; g.fill(); g.restore(); // arch shadow in the water
    P.fill(span, [208, 190, 160], 70, 5, 0.35); P.ink(span, true, 0.9, 0.6);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; P.ink([[mid + ar * Math.cos(a), wy - ar * 0.78 * Math.sin(a)], [mid + (ar + 5) * Math.cos(a), wy - (ar * 0.78 + 5) * Math.sin(a)]], false, 0.5, 0.45); } // voussoirs
    for (let i = 1; i < 24; i += 2) { const [x, y] = top[i]; P.ink([[x, y], [x, y - 4]], false, 0.6, 0.5); } P.ink(top.map(([x, y]) => [x, y - 4]), false, 0.7, 0.55); // balustrade
    P.fill([[20, 176], [70, 176], [64, 184], [26, 184]], mixC(tint, [120, 70, 50], 0.5), 8, 3, 0.4); P.ink([[20, 176], [70, 176], [64, 184], [26, 184]]);
    for (let i = 0; i < 4; i++) P.tree(250 + i * 20, 124 - rnd() * 4, 7 + rnd() * 3);
  },
  // sunlit tower skyline and a tree-lined avenue in one-point perspective
  grid(P, rnd, tint) {
    P.sky([140, 172, 196], [232, 212, 184], [244, 226, 198]);
    P.ridge(120, 10, [168, 176, 184], 2);
    const facades = [[190, 200, 206], [214, 196, 170], [170, 180, 190], mixC(tint, [210, 210, 210], 0.5), [226, 214, 192]];
    for (let x = -6; x < COVER_W; x += 12 + rnd() * 10) { const centre = 1 - Math.abs(x - COVER_W * 0.55) / COVER_W; P.house(x, 140, 10 + rnd() * 10, 30 + rnd() * 80 * centre, facades[Math.floor(rnd() * facades.length)], 'flat'); }
    const vx = COVER_W * 0.52, vy = 140;
    P.fill([[0, COVER_H], [vx - 6, vy], [vx + 6, vy], [COVER_W, COVER_H]], [176, 168, 156], 60, 8, 0.3);
    P.fill([[0, 140], [vx - 6, vy], [0, COVER_H]], [214, 204, 186], 20, 6, 0.3); P.fill([[COVER_W, 140], [vx + 6, vy], [COVER_W, COVER_H]], [214, 204, 186], 20, 6, 0.3);
    for (let k = 0; k < 4; k++) { const t = (k + 1) / 4, w = 10 + t * 26, h = 30 + t * 70; P.house(vx - 40 - t * 120 - w, vy + t * 50, w, h, mixC([214, 196, 170], tint, 0.12 * (k % 2)), 'flat'); P.house(vx + 36 + t * 110, vy + t * 50, w, h, mixC([196, 190, 180], tint, 0.12 * ((k + 1) % 2)), 'flat'); }
    for (let k = 1; k <= 7; k++) { const t = Math.pow(k / 7, 1.8); for (const s of [-1, 1]) P.tree(vx + s * (8 + t * 120), vy + t * 58 - 3, 2 + t * 14, [96, 132, 80]); }
    for (let k = 0; k < 8; k++) { const t = k / 8; P.dab(vx, vy + 6 + t * 54, 0.6 + t * 2, 0.3 + t, [244, 236, 214], 0.8); }
  },
  // grand boulevard of mansard blocks converging on a domed monument
  radial(P, rnd, tint) {
    P.sky([150, 176, 196], [236, 214, 186], [246, 228, 200]);
    const vx = COVER_W / 2, vy = 126;
    P.house(vx - 17, vy, 34, 30, [222, 208, 182], 'dome'); for (let i = 0; i < 5; i++) P.rect(vx - 15 + i * 7, vy - 22, 2, 20, [236, 226, 206], 2, 1, 0.3);
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const x0 = vx + s * (26 + k * 22), w = 20 + k * 6, h = 26 + k * 9; P.house(s > 0 ? x0 : x0 - w, vy + 10 + k * 12, w, h, mixC([228, 212, 184], tint, 0.08 * (k % 2)), 'mansard'); }
    P.fill([[0, COVER_H], [vx - 10, vy], [vx + 10, vy], [COVER_W, COVER_H]], [198, 186, 166], 60, 8, 0.3);
    for (let k = 1; k <= 7; k++) { const t = Math.pow(k / 7, 1.7); for (const s of [-1, 1]) P.tree(vx + s * (14 + t * 120), vy + t * 72, 2 + t * 13, [108, 138, 84]); }
    P.ink([[vx - 10, vy], [0, COVER_H]], false, 0.5, 0.3); P.ink([[vx + 10, vy], [COVER_W, COVER_H]], false, 0.5, 0.3);
  },
  // walled medina: stacked flat-roof cubes, a minaret, crenellated wall and palms
  organic(P, rnd, tint) {
    P.sky([164, 182, 196], [240, 212, 172], [248, 226, 188]);
    P.ridge(100, 22, [176, 150, 124], 2.2);
    const sand = [[222, 188, 146], [210, 168, 124], [232, 206, 170], [198, 150, 110], mixC(tint, [226, 190, 150], 0.55)];
    for (let row = 0; row < 6; row++) for (let x = -4 + (row % 2) * 7; x < COVER_W; x += 12 + rnd() * 10) P.house(x, 112 + row * 11, 10 + rnd() * 9, 8 + rnd() * 9, sand[Math.floor(rnd() * sand.length)], 'flat');
    const mx = 70 + rnd() * 160; P.house(mx, 118, 9, 54, [228, 204, 170], 'flat'); P.rect(mx + 1.5, 58, 6, 5, mixC(tint, [90, 130, 110], 0.5), 3, 2, 0.4);
    P.rect(0, 168, COVER_W, 32, [196, 146, 102], 80, 8, 0.3); for (let x = 0; x < COVER_W; x += 10) P.rect(x, 163, 6, 6, [196, 146, 102], 3, 2, 0.3);
    P.ink([[0, 168], [COVER_W, 168]], false, 0.8, 0.5); P.fill([[150, 200], [150, 182], [160, 174], [170, 182], [170, 200]], [80, 60, 50], 6, 2, 0.4);
    for (const x of [24, 52, 252, 290]) P.palm(x + rnd() * 8, 172, 34 + rnd() * 10);
  },
  // clusters of green-terraced towers across a bay, lush foreground canopy
  polycentric(P, rnd, tint) {
    P.sky([146, 180, 194], [232, 216, 186], [242, 228, 200]);
    P.ridge(108, 24, [120, 150, 128], 2.6);
    P.water(132, [96, 146, 150]);
    for (const cx of [60, 168, 262]) for (let k = 0; k < 4; k++) {
      const w = 9 + rnd() * 7, h = 34 + rnd() * 52, x = cx + (k - 2) * 13 + rnd() * 4;
      P.house(x, 132, w, h, mixC([214, 220, 216], tint, 0.12 * rnd()), 'flat'); for (let y = 132 - h + 6; y < 128; y += 9) P.dab(x + w / 2, y, w * 0.55, 1.6, [92, 140, 84], 0.75);
    }
    P.fill([[0, 172], [COVER_W, 168], [COVER_W, 176], [0, 180]], [200, 188, 160], 20, 5, 0.3);
    for (let i = 0; i < 40; i++) P.tree(rnd() * COVER_W, 176 + rnd() * 24, 8 + rnd() * 6, rnd() < 0.5 ? [84, 128, 76] : [110, 146, 84]);
  },
};

export function generateCityCover(city, canvas = null) {
  const cv = canvas ?? (typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(COVER_W, COVER_H));
  cv.width = COVER_W; cv.height = COVER_H;
  const g = cv.getContext('2d'); const rnd = coverRng(`${city.id ?? city.name}:${city.category}`); const tint = hexRgb(city.cardColor);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const P = painter(g, rnd, tint);
  (COVER_SCENES[city.category] ?? COVER_SCENES.organic)(P, rnd, tint);
  P.finish();
  return cv.toDataURL('image/jpeg', 0.88);
}
