// REBOOT-01 navigator: discovered terrain, committed blocks, frontier, origins and the camera footprint (x right, z down,
// the same orientation as the World View). Redrawn at most ~6 times per second.
import { SLATE } from './render.js';
import { GRID_N } from './core/terrain.js';
import { getCityDNA } from './core/cityRegistry.js';
export class Minimap {
  constructor(canvas, world = 4608) { this.c = canvas; this.g = canvas.getContext('2d'); this.W = world; this.base = null; this.last = 0; this.dirty = true; }
  setTerrain(T, disc) { const n = 192; const img = new ImageData(n, n); const s = this.W / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * s, z = (j + 0.5) * s; const ti = Math.min(T.n - 1, Math.round(x / T.step)), tj = Math.min(T.n - 1, Math.round(z / T.step)); const k = tj * T.n + ti; const w = T.wet[k] < 0; const h = Math.min(1, Math.max(0, (T.height[k] - 1) / 18)); const c = w ? [157, 191, 210] : [230 - 19 * h, 223 - 22 * h, 205 - 31 * h]; const o = (j * n + i) * 4; img.data.set([...c, 255], o); } this.terrainImg = img; this.disc = disc; this.dirty = true; }
  draw(state, footprint, now) {
    if (!this.terrainImg || (!this.dirty && now - this.last < 160)) return; this.last = now; this.dirty = false; const g = this.g; const n = 192; const s = n / this.W;
    const img = new ImageData(n, n); const d = this.disc; const dn = d.n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 4; const known = d.a[Math.floor((j / n) * dn) * dn + Math.floor((i / n) * dn)]; if (known) { img.data[o] = this.terrainImg.data[o]; img.data[o + 1] = this.terrainImg.data[o + 1]; img.data[o + 2] = this.terrainImg.data[o + 2]; } else { img.data[o] = SLATE[0] * 255; img.data[o + 1] = SLATE[1] * 255; img.data[o + 2] = SLATE[2] * 255; } img.data[o + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(48,54,62,.18)'; g.lineWidth = 1; g.beginPath(); const cp = n / GRID_N; for (let k = 1; k < GRID_N; k++) { const p = Math.round(k * cp) + 0.5; g.moveTo(p, 0); g.lineTo(p, n); g.moveTo(0, p); g.lineTo(n, p); } g.stroke();
    g.fillStyle = 'rgba(196,140,82,.55)'; for (const f of state.frontier) g.fillRect(f.cx * s - 1.5, f.cz * s - 1.5, 3, 3);
    for (const b of state.blocks) { const t = Math.round(60 + 50 * (1 - b.sV)); g.fillStyle = `rgb(${t + 20},${t + 26},${t + 38})`; g.fillRect(b.cx * s - 1.6, b.cz * s - 1.6, 3.2, 3.2); }
    for (const o of state.origins) { g.fillStyle = getCityDNA(o.dna)?.cardColor ?? '#1f6f8b'; g.beginPath(); g.arc(o.x * s, o.z * s, 3.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#fbfaf7'; g.lineWidth = 1.5; g.stroke(); }
    for (const gh of state.ghosts.values()) { g.strokeStyle = gh.ok ? '#1c6b3f' : '#9a403f'; g.lineWidth = 1.5; g.strokeRect(gh.gx * cp + 0.5, gh.gy * cp + 0.5, cp, cp); }
    if (footprint) { g.strokeStyle = '#22252b'; g.lineWidth = 1.2; g.beginPath(); footprint.forEach(([x, z], k) => (k ? g.lineTo : g.moveTo).call(g, x * s, z * s)); g.closePath(); g.stroke(); }
  }
}
