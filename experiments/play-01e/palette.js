// PLAY-01D presentation palette (from PLAY-01C). Colours only: nothing here reaches a generator, a seed or a world-state hash.
import { OBLIQUE } from '../directional-growth/construction.js';

// Discovery treatments compared internally (Phase 2). Selected per page load with the undocumented ?fog=a|b query;
// there is no gameplay control. `rgb` is the fully unexplored colour; the band settings act only INSIDE computed data.
// PLAY-01D: one cartographic treatment. Unexplored slate; known edge = short ramp + thin contour (rgba line).
export const FOG = Object.freeze({
  d: Object.freeze({ id: 'd', name: 'cartographic coverage', rgb: [208, 212, 216], line: [70, 78, 90, 0.75] }), // PLAY-01E: cool neutral beyond loaded coverage
});
export const DEFAULT_FOG = 'd';
export const fogCss = f => `rgb(${f.rgb.join(',')})`;

export const COLOURS = Object.freeze({
  frontier: 'rgba(196,140,82,.30)', frontierEdge: 'rgba(170,110,58,.55)', // vacant legal lots adjoining built fabric
  influence: [196, 132, 70], // warm highlight; alpha is computed from distance inside the 120 m solver radius
  provisional: '#a8652e', committed: '#8c4f22', failure: '#9a403f', survey: [242, 226, 196],
  debugData: '#22252bcc', debugCell: '#22252b66', debugRefused: '#9a403f88',
});

// Established buildings: muted blue-grey, darker with height. Same projection, footprints and heights as
// construction.js drawBuilding; only the tone function differs.
export const buildingTone = h => { const t = Math.min(1, h / 100); return [Math.round(204 - 92 * t), Math.round(210 - 88 * t), Math.round(218 - 78 * t)]; };
export function drawBuilding(c, b, P2, scale, hm) {
  const a = b.p; const n = a.length / 2; const dy = -hm * OBLIQUE * scale; const [r, g, bl] = buildingTone(b.h);
  if (hm > 0.2) for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n; const [x1, y1] = P2(a[2 * i], a[2 * i + 1]); const [x2, y2] = P2(a[2 * j], a[2 * j + 1]);
    const nx = (a[2 * j + 1] - a[2 * i + 1]); const shade = 0.8 + 0.08 * Math.sign(nx) * Math.min(1, Math.abs(nx) / 4);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x2, y2 + dy); c.lineTo(x1, y1 + dy); c.closePath();
    c.fillStyle = `rgb(${Math.round(r * shade)},${Math.round(g * shade)},${Math.round(bl * shade)})`; c.fill();
  }
  c.beginPath(); for (let i = 0; i < n; i += 1) { const [x, y] = P2(a[2 * i], a[2 * i + 1]); if (i) c.lineTo(x, y + dy); else c.moveTo(x, y + dy); } c.closePath();
  c.fillStyle = `rgb(${r},${g},${bl})`; c.fill();
  if (scale >= 0.6) { c.strokeStyle = 'rgba(52,58,68,.35)'; c.lineWidth = Math.min(1, 0.5 * scale); c.stroke(); }
}
