// PART 02 procedural audio: continues the SEG01 132 BPM D-minor score (same synth voices: four-on-the-floor kick, warm
// sidechained saw pulse, sub, hats / claps, Karplus-Strong pluck, pad) arranged over the 8 subsections, plus beat-locked SFX:
// section whooshes, shot ticks, wipe swishes, flip clicks, the statement hit, the 01:54 silence -> reverse riser -> impact,
// a low drone, the question tone, the framework riser and the final merge. Deterministic (seeded), plain Node.
// Writes 48 kHz stereo 16-bit stems of exactly timeline.duration seconds: stems/music.wav (+ music-<layer>.wav), stems/sfx.wav
// Usage: node scripts/video/seg02/synth-audio.mjs
import path from 'node:path';
import { TIMELINE as TL, STEMS, writeWav, log } from './lib.mjs';

const SR = 48000, DUR = TL.duration, N = Math.round(DUR * SR), BEAT = 60 / TL.bpm, TAU = Math.PI * 2;
let seed = 6202 + 2; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const buf = () => [new Float32Array(N), new Float32Array(N)];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const add = (B, i, v, pan = 0) => { if (i < 0 || i >= N) return; B[0][i] += v * Math.cos((pan + 1) * Math.PI / 4); B[1][i] += v * Math.sin((pan + 1) * Math.PI / 4); };
const S = t => Math.round(t * SR), b2t = b => b * BEAT;
const SEC = TL.sections.map(s => s.beat); // 0 31 62 88 128 154 185 220
const CUT = 181, REV = 182, HIT = 185; // music stops at beat 181; reverse riser 182-185; impact on the 01:54.09 cut

// ---------- arrangement (local beats; 264 beats = 120.0 s) ----------
const CH = { Dm9: [38, [62, 65, 69, 76]], Dm7: [38, [62, 65, 69, 72]], Bb7: [34, [58, 62, 65, 69]], F: [41, [60, 65, 69, 72]], Gm7: [43, [58, 62, 67, 70]],
  C9: [36, [60, 64, 67, 74]], A7s: [33, [57, 62, 64, 67]], Eb7: [39, [58, 63, 67, 70]], Dm: [38, [62, 65, 69, 74]], Dlow: [26, [50, 57, 62, 65]] };
const PROG = [ // [startBeat, chord]
  [0, 'Dm9'], [8, 'Bb7'], [16, 'Gm7'], [24, 'A7s'],
  [31, 'Dm7'], [39, 'Bb7'], [47, 'F'], [55, 'C9'],
  [62, 'Gm7'], [70, 'Eb7'], [78, 'Gm7'], [82, 'Dlow'],
  [88, 'Dm7'], [96, 'Bb7'], [104, 'F'], [112, 'C9'], [120, 'A7s'],
  [128, 'F'], [136, 'C9'], [144, 'Bb7'], [150, 'C9'],
  [154, 'Dm9'], [162, 'Bb7'], [170, 'Gm7'], [176, 'A7s'],
  [185, 'Dlow'], [203, 'Dm9'], [210, 'Bb7'], [216, 'A7s'],
  [220, 'Dm9'], [228, 'Bb7'], [236, 'F'], [244, 'C9'], [252, 'Bb7'], [256, 'C9'], [260, 'Dm9'],
].map(([b, k]) => [b2t(b), ...CH[k]]);
const chordAt = t => { let c = PROG[0]; for (const k of PROG) if (t >= k[0] - 1e-9) c = k; return c; };
const lerpEnv = (pts, t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a); } return pts.at(-1)[1]; };
const E = pts => pts.map(([b, v]) => [b2t(b), v]);
const ENV = {
  pad: E([[0, 0.85], [8, 0.6], [31, 0.5], [62, 0.55], [81.9, 0.5], [82, 1], [87.9, 0.9], [88, 0.45], [128, 0.5], [180.9, 0.6], [181, 0], [184.99, 0], [185, 1], [202.9, 0.8], [203, 0.55], [210, 0.7], [220, 0.65], [252, 0.8], [260, 1], [264, 0.6]]),
  sub: E([[0, 0], [7.9, 0], [8, 0.5], [30.9, 0.6], [31, 0.85], [81.9, 1], [82, 0.7], [87.9, 0.7], [88, 1], [180.9, 1], [181, 0], [184.99, 0], [185, 0.9], [202.9, 0.5], [203, 0], [213.9, 0], [214, 0.7], [219.9, 0.9], [220, 1], [259.9, 1], [260, 0.6], [264, 0]]),
  pulse: E([[0, 0.25], [30.9, 0.4], [31, 0.7], [62, 0.85], [81.9, 0.9], [82, 0.25], [87.9, 0.3], [88, 0.95], [180.9, 1], [181, 0], [184.99, 0], [185, 0], [209.9, 0], [210, 0.35], [219.9, 0.8], [220, 1], [259.9, 1], [260, 0.4], [264, 0.1]]),
  pluck: E([[0, 0.55], [30.9, 0.5], [31, 0.45], [62, 0.35], [87.9, 0.3], [88, 0.55], [128, 0.8], [180.9, 0.7], [181, 0], [202.9, 0], [203, 0.25], [210, 0.4], [220, 0.75], [260, 0.5], [264, 0.15]]),
};
const PULSE_OPEN = E([[0, 0], [31, 0.25], [62, 0.55], [88, 0.7], [128, 0.85], [154, 0.9], [180, 1], [185, 0.1], [210, 0.2], [220, 0.9], [252, 1], [264, 0.8]]);
// kicks: [time, gain]; also drive the sidechain pump
const KICKS = [];
for (let b = 0; b < 264; b++) {
  const inBar = (b - 0) % 4, acc = inBar === 0 ? 1.15 : 0.82;
  if (b >= 16 && b < 31) { if (b % 2 === 0) KICKS.push([b2t(b), b % 4 === 0 ? 0.95 : 0.6]); }        // fragments: half-time pulse
  else if (b >= 31 && b < 82) KICKS.push([b2t(b), acc]);                                             // terrain + invasion
  else if (b >= 82 && b < 88) { if (b === 82) KICKS.push([b2t(b), 1.2]); }                           // statement breakdown
  else if (b >= 88 && b < 181) { KICKS.push([b2t(b), acc]); if (b >= 177) KICKS.push([b2t(b + 0.5), 0.5 + (b - 177) * 0.1]); }
  else if (b >= 194 && b < 203 && (b - 194) % 4 === 0) KICKS.push([b2t(b), 0.55]);                  // heartbeat under the failure
  else if (b >= 214 && b < 220) { KICKS.push([b2t(b), 0.9]); if (b >= 218) KICKS.push([b2t(b + 0.5), 0.75]); }
  else if (b >= 220 && b < 260) KICKS.push([b2t(b), acc]);
  else if (b === 260) KICKS.push([b2t(b), 1.25]);
}
KICKS.sort((a, b) => a[0] - b[0]);
const pump = (() => { const g = new Float32Array(N).fill(1); for (const [t0, k] of KICKS) for (let i = S(t0), j = 0; j < S(0.32) && i < N; i++, j++) { const d = 1 - 0.62 * Math.min(1, k) * Math.exp(-j / SR / 0.11) * Math.min(1, j / (SR * 0.004)); if (d < g[i]) g[i] = d; } return g; })();
const mute = t => t >= b2t(CUT) && t < b2t(HIT); // the 01:52.7-01:54.1 silence (music only)

function pad() {
  const B = buf();
  for (const [ci, [t0, , notes]] of PROG.entries()) {
    const t1 = PROG[ci + 1]?.[0] ?? DUR, a = S(Math.max(0, t0 - 0.15)), b = Math.min(N, S(t1 + 0.45));
    notes.forEach((m, ni) => {
      const f0 = mtof(m - 12);
      [-0.11, 0, 0.12].forEach((dt, di) => {
        const f = f0 * Math.pow(2, dt / 12), ph0 = rnd() * TAU, pan = (di - 1) * 0.7 * (ni % 2 ? 1 : -1), H = Math.min(10, Math.floor(9000 / f));
        for (let i = a; i < b; i++) {
          const t = i / SR, env = Math.min(1, (t - (t0 - 0.15)) / 0.5) * Math.min(1, ((t1 + 0.45) - t) / 0.5);
          let v = 0; for (let h = 1; h <= H; h++) v += Math.sin(ph0 * h + TAU * f * h * t) / h;
          add(B, i, v * env * 0.016, pan);
        }
      });
    });
  }
  for (const ch of B) { let z = 0; for (let i = 0; i < N; i++) { const t = i / SR, fc = 600 + 1900 * lerpEnv(PULSE_OPEN, t); const k = 1 - Math.exp(-TAU * fc / SR); z += k * (ch[i] - z); ch[i] = mute(t) ? 0 : z * lerpEnv(ENV.pad, t) * (0.55 + 0.45 * pump[i]); } }
  return B;
}
function sub() {
  const B = buf();
  for (let k = 0; b2t(k / 2) < DUR; k++) {
    const t0 = b2t(k / 2), [, root] = chordAt(t0), f = mtof(root - 12 * (root > 30 ? 1 : 0)), e = lerpEnv(ENV.sub, t0); if (e <= 0 || mute(t0)) continue;
    const drone = t0 >= b2t(HIT) && t0 < b2t(203), acc = drone ? 0.8 : k % 2 ? 1 : 0.55, len = drone ? BEAT / 2 * 1.02 : BEAT / 2 * 0.92, dec = drone ? 2 : 0.16;
    for (let i = S(t0), j = 0; j < S(len); i++, j++) { const t = j / SR, env = Math.min(1, t / 0.005) * Math.exp(-t / dec); add(B, i, (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) + 0.08 * Math.sin(TAU * 3 * f * t)) * env * 0.4 * acc * e * (i < N ? pump[i] : 1), 0); }
  }
  return B;
}
function pulse() {
  const B = buf();
  for (let k = 0; b2t(k / 2) < DUR; k++) {
    const t0 = b2t(k / 2), e = lerpEnv(ENV.pulse, t0); if (e <= 0.001 || mute(t0)) continue;
    const [, , notes] = chordAt(t0), gate = BEAT / 2 * 0.7, vel = (k % 8 === 0 ? 1 : k % 2 ? 0.78 : 0.9), bright = lerpEnv(PULSE_OPEN, t0);
    notes.slice(0, 3).forEach((m, ni) => [-0.07, 0.07].forEach((dt, di) => {
      const f = mtof(m - 12) * Math.pow(2, dt / 12), H = Math.max(2, Math.min(6 + Math.round(bright * 6), Math.floor(7000 / f))), pan = (di ? 0.35 : -0.35) * (ni % 2 ? -1 : 1), ph0 = rnd() * TAU;
      for (let i = S(t0), j = 0; j < S(gate + 0.12); i++, j++) {
        const t = j / SR, env = Math.min(1, t / 0.004) * (t < gate ? Math.exp(-t / (0.09 + bright * 0.08)) * 0.75 + 0.25 : 0.25 * Math.exp(-(t - gate) / 0.03));
        let v = 0; for (let h = 1; h <= H; h++) v += Math.sin(ph0 + TAU * f * h * t) / (h * (1 + h * (1 - bright) * 0.35));
        add(B, i, v * env * 0.05 * vel * e * (i < N ? pump[i] : 1), pan);
      }
    }));
  }
  return B;
}
function pluck() {
  const B = buf(), pat = [0, 2, 1, 3, 2, 1, 3, 0, 1, 3, 2, 0, 3, 1, 2, 3];
  for (let k = 0; b2t(k / 4) < DUR; k++) {
    const t0 = b2t(k / 4), e = lerpEnv(ENV.pluck, t0), b = k / 4; if (e <= 0.001 || mute(t0)) continue;
    const sparse = b < 31 || (b >= 203 && b < 220), dense = b >= 128 && b < 181 || b >= 220;
    if (sparse && k % 2) continue; if (!dense && !sparse && k % 2 && b % 2 < 1) continue;
    const [, , notes] = chordAt(t0), m = notes[pat[k % 16]] + 12 * ((dense && k % 32 >= 24) ? 1 : 0);
    const f = mtof(m), Lw = Math.max(2, Math.round(SR / f)), line = new Float32Array(Lw);
    for (let j = 0; j < Lw; j++) line[j] = rnd() * 2 - 1;
    const vel = (k % 4 === 0 ? 1 : 0.55) * (0.85 + rnd() * 0.15), pan = Math.sin(k * 1.7) * 0.6;
    let p = 0, last = 0;
    for (let i = S(t0), j = 0; j < S(0.3); i++, j++) { const cur = line[p], nx = line[(p + 1) % Lw]; line[p] = 0.5 * (cur + nx) * 0.985; p = (p + 1) % Lw; last += 0.34 * (cur - last); add(B, i, last * vel * 0.12 * e * Math.exp(-j / SR / 0.12), pan); }
  }
  const d = S(BEAT * 0.75); for (let i = d; i < N; i++) { const l = B[0][i - d], r = B[1][i - d]; B[0][i] += r * 0.26; B[1][i] += l * 0.26; }
  return B;
}
function kick() {
  const B = buf();
  for (const [t0, g] of KICKS) for (let i = S(t0), j = 0; j < S(0.42); i++, j++) {
    const t = j / SR, ph = TAU * (48 * t + 150 * 0.03 * (1 - Math.exp(-t / 0.03)));
    const body = Math.tanh(Math.sin(ph) * Math.exp(-t / 0.2) * 1.8) / Math.tanh(1.8), click = (rnd() * 2 - 1) * Math.exp(-t / 0.0022) * 0.45;
    add(B, i, (body * 0.9 + click) * g * 0.78, 0);
  }
  return B;
}
function perc() {
  const B = buf();
  const hat = (t0, g, pan) => { let hp = 0, prev = 0; for (let i = S(t0), j = 0; j < S(0.07); i++, j++) { const n = rnd() * 2 - 1; hp = 0.86 * (hp + n - prev); prev = n; add(B, i, hp * Math.exp(-j / SR / 0.018) * g, pan); } };
  const clap = (t0, g) => { let z = 0; for (let i = S(t0), j = 0; j < S(0.22); i++, j++) { const t = j / SR, n = rnd() * 2 - 1; z += 0.45 * (n - z); const burst = [0, 0.011, 0.022].reduce((s, o) => s + (t >= o ? Math.exp(-(t - o) / 0.006) : 0), 0) * 0.5 + Math.exp(-t / 0.07); add(B, i, (n - z) * burst * g, (j % 2 ? 0.1 : -0.1)); } };
  const groove = b => (b >= 39 && b < 82) || (b >= 88 && b < 181) || (b >= 220 && b < 260);
  for (let k = 0; b2t(k / 4) < DUR; k++) {
    const b = k / 4, t0 = b2t(b); if (mute(t0)) continue;
    if (groove(b) && k % 4 === 2) hat(t0, 0.22, 0.25);
    if (((b >= 88 && b < 128) || (b >= 154 && b < 181) || (b >= 236 && b < 260)) && k % 2 === 1) hat(t0, 0.1, -0.3);
    if (k % 4 === 0 && groove(b) && b >= 62 && (b % 4 === 1 || b % 4 === 3)) clap(t0, 0.32);
    if (b >= 179 && b < 181 && k % 1 === 0) clap(t0, 0.05 + (b - 179) * 0.08);
    if (b >= 218 && b < 220) clap(t0, 0.05 + (b - 218) * 0.1);
  }
  return B;
}

// ---------- SFX (custom, beat-locked) ----------
function sfx() {
  const B = buf(), X = TL.sfx;
  const shotStarts = TL.shots.filter(s => !SEC.includes(s.beat)).map(s => s.beat);
  for (const [n, b] of shotStarts.entries()) { if (b === HIT) continue; // soft UI tick on each shot change (chronology bar update)
    const f = 2400 + (n % 4) * 160, pan = n % 2 ? 0.4 : -0.4; for (let i = S(b2t(b)), j = 0; j < S(0.05); i++, j++) { const t = j / SR; add(B, i, (Math.sin(TAU * f * t) * Math.exp(-t / 0.01) * 0.4 + (rnd() * 2 - 1) * Math.exp(-t / 0.0018) * 0.2) * 0.5, pan); } }
  const whoosh = (t0, len = 0.9, g = 0.5) => { let l1 = 0, l2 = 0; const a = S(t0 - 0.35), b = S(t0 + len);
    for (let i = a; i < b; i++) { const u = (i - a) / (b - a), fc = 400 + 3800 * Math.sin(Math.PI * u), k = 1 - Math.exp(-TAU * fc / SR); l1 += k * (rnd() * 2 - 1 - l1); l2 += k * (l1 - l2); add(B, i, (l1 - l2) * 2.4 * Math.pow(Math.sin(Math.PI * u), 2) * g, Math.cos(u * Math.PI) * 0.6); } };
  for (const b of X.whoosh) whoosh(b2t(b));
  for (const s of TL.shots.filter(s => s.layout === 'wipe')) { const t0 = s.start + s.dur * (s.wipeAt ?? 0.3); // wipe swish, left to right
    let l1 = 0; const a = S(t0), b = S(t0 + 0.5); for (let i = a; i < b; i++) { const u = (i - a) / (b - a), fc = 1200 + 5000 * u, k = 1 - Math.exp(-TAU * fc / SR); l1 += k * (rnd() * 2 - 1 - l1); add(B, i, l1 * Math.sin(Math.PI * u) * 0.22, -0.8 + 1.6 * u); } }
  for (const s of TL.shots.filter(s => s.layout === 'flip')) { const per = s.beats / s.images.length; for (let j = 1; j < s.images.length; j++) { const t0 = b2t(s.beat + j * per); // shutter-like flip click
    for (let i = S(t0), q = 0; q < S(0.04); i++, q++) { const t = q / SR; add(B, i, ((rnd() * 2 - 1) * Math.exp(-t / 0.004) + Math.sin(TAU * 900 * t) * Math.exp(-t / 0.012)) * 0.35, 0.2); } } }
  const boom = (t0, g = 1, len = 2.8, f0 = 30) => { let z = 0; for (let i = S(t0), j = 0; j < S(len); i++, j++) { const t = j / SR, ph = TAU * (f0 * t + 44 * 0.12 * (1 - Math.exp(-t / 0.12))), n = rnd() * 2 - 1; z += 0.05 * (n - z);
    add(B, i, (Math.sin(ph) * Math.exp(-t / 1.0) + z * Math.exp(-t / 0.18) * 2.4 + Math.sin(TAU * 60 * t) * Math.exp(-t / 0.4) * 0.22) * 0.75 * g * Math.min(1, t / 0.003), 0); } };
  const bell = (t0, m, g = 1, dec = 0.55) => [0, 7, 12].forEach((iv, q) => { const f = mtof(m + iv); for (let i = S(t0 + q * 0.03), j = 0; j < S(2.2); i++, j++) { const t = j / SR, I = 2.2 * Math.exp(-t / 0.3), e = Math.min(1, t / 0.003) * Math.exp(-t / dec); add(B, i, Math.sin(TAU * f * t + I * Math.sin(TAU * f * 3.5 * t)) * e * 0.12 * g * (q ? 0.7 : 1), (q - 1) * 0.4); } });
  for (const b of X.statement) { boom(b2t(b), 0.55, 2.2, 36); bell(b2t(b), 62, 0.8, 0.9); }
  { // reverse riser 182 -> 185: reversed noise swell + reversed bell, cut dead before the impact
    const a = S(b2t(X.reverseRiser[0])), e = S(b2t(X.reverseRiser[1]) - 0.02); let l1 = 0, l2 = 0;
    for (let i = a; i < e; i++) { const u = (i - a) / (e - a), fc = 200 * Math.pow(30, u * u), k = 1 - Math.exp(-TAU * fc / SR); l1 += k * (rnd() * 2 - 1 - l1); l2 += k * (l1 - l2);
      const tr = (e - i) / SR, tone = Math.sin(TAU * mtof(50) * tr + 2 * Math.exp(-tr / 0.4) * Math.sin(TAU * mtof(50) * 3.5 * tr)) * Math.exp(-tr / 0.7);
      const v = (l1 - l2) * 3 * Math.pow(u, 3) * 0.6 + tone * Math.pow(u, 2) * 0.35; add(B, i, v, Math.sin(u * 9) * 0.3 * u); }
  }
  for (const b of X.impact) { boom(b2t(b), 1.25, 3.4, 26); // cinematic impact + shutter freeze click
    let z = 0; for (let i = S(b2t(b)), j = 0; j < S(1.6); i++, j++) { const t = j / SR, n = rnd() * 2 - 1; z += 0.2 * (n - z); add(B, i, (n - z) * Math.exp(-t / 0.35) * 0.35, (j % 2 ? 0.3 : -0.3)); } }
  for (const b of X.shutter) for (const o of [0, 0.045]) for (let i = S(b2t(b) + o), j = 0; j < S(0.03); i++, j++) add(B, i, (rnd() * 2 - 1) * Math.exp(-j / SR / 0.004) * 0.5, 0.1);
  { const a = S(b2t(X.drone[0])), e = S(b2t(X.drone[1])); for (let i = a; i < e; i++) { const t = (i - a) / SR, u = (i - a) / (e - a), env = Math.min(1, t / 1.5) * Math.min(1, (1 - u) * 6);
      add(B, i, (Math.sin(TAU * 36.7 * t) + 0.6 * Math.sin(TAU * 37.3 * t) + 0.25 * Math.sin(TAU * 73.4 * t + Math.sin(TAU * 0.2 * t))) * env * 0.16, Math.sin(TAU * 0.07 * t) * 0.3); } }
  for (const b of X.question) bell(b2t(b), 81, 0.55, 1.4);
  { const a = S(b2t(X.riser[0])), e = S(b2t(X.riser[1]) - 0.04); let l1 = 0, l2 = 0, ph = 0; // framework riser
    for (let i = a; i < e; i++) { const u = (i - a) / (e - a), fc = 300 * Math.pow(5200 / 300, u * u), k = 1 - Math.exp(-TAU * fc / SR), amp = Math.pow(u, 2.2) * 0.4; l1 += k * (rnd() * 2 - 1 - l1); l2 += k * (l1 - l2); ph += TAU * (110 * Math.pow(4, u)) / SR;
      add(B, i, (l1 - l2) * 3 * amp + (Math.sin(ph) + 0.5 * Math.sin(ph * 1.5)) * Math.pow(u, 3) * 0.12, Math.sin(u * 7) * 0.4 * u); } }
  for (const b of X.impact2) { boom(b2t(b), 0.8, 2.4, 32); bell(b2t(b), 74, 0.7); }
  for (const b of X.merge) [74, 77, 81].forEach((m, q) => bell(b2t(b) + q * BEAT / 2, m, 0.6));
  for (const b of X.final) { boom(b2t(b), 0.9, 3.2, 28); bell(b2t(b), 62, 0.9, 1.2); }
  return B;
}

// ---------- reverb, mix ----------
function reverb(B, wet = 0.22, size = 0.82) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356], aps = [556, 441], out = [new Float32Array(N), new Float32Array(N)];
  for (let c = 0; c < 2; c++) { const spread = c ? 23 : 0, inp = B[c];
    for (const L0 of combs) { const L = L0 + spread, d = new Float32Array(L); let p = 0, f = 0; for (let i = 0; i < N; i++) { const y = d[p]; f = y * 0.75 + f * 0.25; d[p] = inp[i] * 0.015 + f * size; p = (p + 1) % L; out[c][i] += y; } }
    for (const L0 of aps) { const L = L0 + spread, d = new Float32Array(L); let p = 0; for (let i = 0; i < N; i++) { const b = d[p], x = out[c][i]; d[p] = x + b * 0.5; out[c][i] = b - x * 0.5; p = (p + 1) % L; } } }
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) B[c][i] += out[c][i] * wet * 8;
  return B;
}
const mixInto = (D, Sg, g = 1) => { for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) D[c][i] += Sg[c][i] * g; };
function normalize(B, peakDb) { let m = 1e-9; for (const ch of B) for (const v of ch) m = Math.max(m, Math.abs(v)); const g = Math.pow(10, peakDb / 20) / m; for (const ch of B) for (let i = 0; i < N; i++) ch[i] *= g; return g; }
function softClip(B, drive = 1.2) { for (const ch of B) for (let i = 0; i < N; i++) ch[i] = Math.tanh(ch[i] * drive) / Math.tanh(drive); }
const fadeTail = (B, sec) => { const a = N - S(sec); for (const ch of B) for (let i = a; i < N; i++) ch[i] *= (N - i) / (N - a); };
// hard silence window in the music bus (reverb tails included), so 01:52.7-01:54.1 is truly quiet before the impact
const gateSilence = B => { const a = S(b2t(CUT)), e = S(b2t(HIT)); for (const ch of B) for (let i = a; i < e; i++) ch[i] *= Math.max(0, 1 - (i - a) / S(0.06)); };

log('synth pad'); const P = reverb(pad(), 0.34, 0.86);
log('synth sub'); const U = sub();
log('synth pulse'); const Q = reverb(pulse(), 0.16, 0.78);
log('synth pluck'); const K = reverb(pluck(), 0.22, 0.8);
log('synth kick'); const D = kick();
log('synth perc'); const R = reverb(perc(), 0.12, 0.7);
const music = buf(); mixInto(music, P, 0.85); mixInto(music, U, 0.95); mixInto(music, Q, 1.0); mixInto(music, K, 0.55); mixInto(music, D, 1.1); mixInto(music, R, 0.8);
normalize(music, 0); softClip(music, 1.6); gateSilence(music); fadeTail(music, 0.35); normalize(music, -1.2);
writeWav(path.join(STEMS, 'music.wav'), music[0], music[1], SR);
for (const [name, B] of [['pad', P], ['sub', U], ['pulse', Q], ['pluck', K], ['kick', D], ['perc', R]]) { const c = [Float32Array.from(B[0]), Float32Array.from(B[1])]; gateSilence(c); fadeTail(c, 0.35); normalize(c, -3); writeWav(path.join(STEMS, `music-${name}.wav`), c[0], c[1], SR); }
log('synth sfx'); const Xs = reverb(sfx(), 0.3, 0.84); fadeTail(Xs, 0.35); normalize(Xs, -1.5);
writeWav(path.join(STEMS, 'sfx.wav'), Xs[0], Xs[1], SR);
log(`stems -> ${STEMS} (${(N / SR).toFixed(3)} s @ ${SR} Hz, ${TL.bpm} BPM, ${KICKS.length} kicks)`);
