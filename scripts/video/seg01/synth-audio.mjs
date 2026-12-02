// SEG01 procedural audio: punchy 132 BPM electronic score (downbeat-heavy four-on-the-floor kick, warm sidechained saw
// pulse, sub, hats/claps, pluck sparkle, pad) + the custom beat-locked SFX, synthesized in plain Node. No narration.
// Deterministic (seeded). Writes 48 kHz stereo 16-bit stems of exactly timeline.duration seconds:
//   stems/music.wav (+ stems/music-{pad,sub,pulse,pluck,kick,perc}.wav), stems/sfx.wav
// Usage: node scripts/video/seg01/synth-audio.mjs
import path from 'node:path';
import { TIMELINE, STEMS, writeWav, log } from './lib.mjs';

const SR = 48000, DUR = TIMELINE.duration, N = Math.round(DUR * SR), BEAT = 60 / TIMELINE.bpm, BAR = BEAT * 4;
const TAU = Math.PI * 2;
let seed = 6202; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const buf = () => [new Float32Array(N), new Float32Array(N)];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const add = (B, i, v, pan = 0) => { if (i < 0 || i >= N) return; B[0][i] += v * Math.cos((pan + 1) * Math.PI / 4); B[1][i] += v * Math.sin((pan + 1) * Math.PI / 4); };
const S = t => Math.round(t * SR);
const b2t = b => b * BEAT;

// ---------- arrangement (in beats; 66 beats = 30.0 s) ----------
// 0-8 genesis (no drums) | 8-16 grid (kick in) | 16-32 DNA montage (full) | 32-48 full island (full + 16th hats, riser)
// 48-56 horizon breakdown (downbeat kicks) | 56-60 build | 60-66 title (impact, no drums)
const CHORDS = [ // [startBeat, bass root midi, chord tones midi] - one chord per 2 bars, D minor colour
  [0, 38, [62, 65, 69, 76]],   // Dm(add9)
  [8, 38, [62, 65, 69, 72]],   // Dm7
  [16, 34, [58, 62, 65, 69]],  // Bbmaj7
  [24, 41, [60, 65, 69, 72]],  // F
  [32, 43, [58, 62, 67, 70]],  // Gm7
  [40, 34, [58, 62, 65, 69]],  // Bbmaj7
  [48, 38, [62, 65, 69, 74]],  // Dm - horizon
  [56, 36, [60, 64, 67, 74]],  // C(add9) - lift
  [60, 38, [62, 65, 69, 76]],  // Dm(add9) - title
].map(([b, r, n]) => [b2t(b), r, n]);
const chordAt = t => { let c = CHORDS[0]; for (const k of CHORDS) if (t >= k[0] - 1e-9) c = k; return c; };
const lerpEnv = (pts, t) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (t - a) / (b - a); } return pts.at(-1)[1]; };
const E = pts => pts.map(([b, v]) => [b2t(b), v]);
const ENV = {
  pad: E([[0, 0], [3, 0.6], [8, 0.55], [16, 0.45], [47.9, 0.5], [48, 0.95], [56, 0.85], [60, 1], [63, 0.8], [66, 0]]),
  sub: E([[0, 0], [7.99, 0], [8, 0.8], [47.99, 1], [48, 0.6], [55.99, 0.75], [56, 0.9], [59.95, 1], [60, 0], [66, 0]]),
  pulse: E([[0, 0.18], [7.99, 0.35], [8, 0.6], [16, 0.85], [47.99, 1], [48, 0.55], [56, 0.8], [59.95, 1], [60, 0.45], [66, 0.12]]),
  pluck: E([[0, 0], [15.99, 0], [16, 0.55], [32, 0.7], [47.99, 0.8], [48, 0.4], [59.95, 0.6], [60, 0.3], [66, 0.15]]),
};
// kick times (s) + gains; also drive the sidechain pump
const KICKS = [];
for (let b = 8; b < 60; b++) {
  const inBar = b % 4;
  if (b < 48) KICKS.push([b2t(b), inBar === 0 ? 1.15 : 0.82]);           // four-on-the-floor, heavy downbeats
  else if (b < 56) { if (inBar === 0) KICKS.push([b2t(b), 1.15]); if (inBar === 2) KICKS.push([b2t(b), 0.55]); } // horizon breakdown
  else { KICKS.push([b2t(b), inBar === 0 ? 1.1 : 0.85]); if (b >= 58) KICKS.push([b2t(b + 0.5), 0.6 + (b - 58) * 0.12]); } // build
}
KICKS.sort((a, b) => a[0] - b[0]);
// sidechain gain at time t (dip right after each kick, ~110 ms recovery)
const pump = (() => { const g = new Float32Array(N).fill(1); for (const [t0, k] of KICKS) for (let i = S(t0), j = 0; j < S(0.32) && i < N; i++, j++) { const d = 1 - 0.62 * Math.min(1, k) * Math.exp(-j / SR / 0.11) * Math.min(1, j / (SR * 0.004)); if (d < g[i]) g[i] = d; } return g; })();

// ---------- pad: detuned band-limited saws -> one-pole LP ----------
function pad() {
  const B = buf();
  for (const [ci, [t0, , notes]] of CHORDS.entries()) {
    const t1 = CHORDS[ci + 1]?.[0] ?? DUR, a = S(Math.max(0, t0 - 0.2)), b = Math.min(N, S(t1 + 0.5));
    notes.forEach((m, ni) => {
      const f0 = mtof(m - 12);
      [-0.11, 0, 0.12].forEach((dt, di) => {
        const f = f0 * Math.pow(2, dt / 12), ph0 = rnd() * TAU, pan = (di - 1) * 0.7 * (ni % 2 ? 1 : -1), H = Math.min(10, Math.floor(9000 / f));
        for (let i = a; i < b; i++) {
          const t = i / SR, env = Math.min(1, (t - (t0 - 0.2)) / 0.6) * Math.min(1, ((t1 + 0.5) - t) / 0.6);
          let v = 0; for (let h = 1; h <= H; h++) v += Math.sin(ph0 * h + TAU * f * h * t) / h;
          add(B, i, v * env * 0.016, pan);
        }
      });
    });
  }
  for (const ch of B) { let z = 0; for (let i = 0; i < N; i++) { const t = i / SR, fc = 650 + 1700 * Math.min(1, Math.max(0, (t - b2t(16)) / b2t(32))); const k = 1 - Math.exp(-TAU * fc / SR); z += k * (ch[i] - z); ch[i] = z * lerpEnv(ENV.pad, t) * (0.55 + 0.45 * pump[i]); } }
  return B;
}
// ---------- sub: root on eighths, off-beat accent, pumped ----------
function sub() {
  const B = buf();
  for (let k = 0; b2t(k / 2) < DUR; k++) {
    const t0 = b2t(k / 2), [, root] = chordAt(t0), f = mtof(root - 12), e = lerpEnv(ENV.sub, t0); if (e <= 0) continue;
    const acc = k % 2 ? 1 : 0.55; // off-beat bass bounce between kicks
    for (let i = S(t0), j = 0; j < S(BEAT / 2 * 0.92); i++, j++) { const t = j / SR, env = Math.min(1, t / 0.005) * Math.exp(-t / 0.16); add(B, i, (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * 2 * f * t) + 0.08 * Math.sin(TAU * 3 * f * t)) * env * 0.4 * acc * e * (i < N ? pump[i] : 1), 0); }
  }
  return B;
}
// ---------- warm synth pulse: detuned saw chord stabs on eighths through an LP that opens with the build ----------
function pulse() {
  const B = buf();
  for (let k = 0; b2t(k / 2) < DUR; k++) {
    const t0 = b2t(k / 2), e = lerpEnv(ENV.pulse, t0); if (e <= 0.001) continue;
    if (t0 >= b2t(60) && k % 2) continue;                           // quarters over the title
    const [, , notes] = chordAt(t0), gate = BEAT / 2 * (t0 < b2t(8) ? 0.95 : 0.7), vel = (k % 8 === 0 ? 1 : k % 2 ? 0.78 : 0.9);
    const bright = Math.min(1, Math.max(0, (t0 - b2t(8)) / b2t(40))) * (t0 >= b2t(48) && t0 < b2t(56) ? 0.5 : 1);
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
// ---------- muted pluck sparkle on sixteenths (Karplus-Strong) ----------
function pluck() {
  const B = buf(), pat = [0, 2, 1, 3, 2, 1, 3, 0, 1, 3, 2, 0, 3, 1, 2, 3];
  for (let k = 0; b2t(k / 4) < DUR; k++) {
    const t0 = b2t(k / 4), e = lerpEnv(ENV.pluck, t0); if (e <= 0.001) continue;
    if ((t0 >= b2t(48) && t0 < b2t(56) && k % 2) || (t0 >= b2t(60) && k % 4)) continue;
    const [, , notes] = chordAt(t0), m = notes[pat[k % 16]] + 12 * (k % 32 >= 24 ? 1 : 0);
    const f = mtof(m), L = Math.max(2, Math.round(SR / f)), line = new Float32Array(L);
    for (let j = 0; j < L; j++) line[j] = rnd() * 2 - 1;
    const vel = (k % 4 === 0 ? 1 : 0.55) * (0.85 + rnd() * 0.15), pan = Math.sin(k * 1.7) * 0.6;
    let p = 0, last = 0;
    for (let i = S(t0), j = 0; j < S(0.3); i++, j++) { const cur = line[p], nx = line[(p + 1) % L]; line[p] = 0.5 * (cur + nx) * 0.985; p = (p + 1) % L; last += 0.34 * (cur - last); add(B, i, last * vel * 0.12 * e * Math.exp(-j / SR / 0.12), pan); }
  }
  const d = S(BEAT * 0.75); for (let i = d; i < N; i++) { const l = B[0][i - d], r = B[1][i - d]; B[0][i] += r * 0.26; B[1][i] += l * 0.26; }
  return B;
}
// ---------- punchy kick: pitch-swept body + click + short saturation ----------
function kick() {
  const B = buf();
  for (const [t0, g] of KICKS) for (let i = S(t0), j = 0; j < S(0.42); i++, j++) {
    const t = j / SR, ph = TAU * (48 * t + 150 * 0.03 * (1 - Math.exp(-t / 0.03)));
    const body = Math.tanh(Math.sin(ph) * Math.exp(-t / 0.2) * 1.8) / Math.tanh(1.8), click = (rnd() * 2 - 1) * Math.exp(-t / 0.0022) * 0.45;
    add(B, i, (body * 0.9 + click) * g * 0.78, 0);
  }
  return B;
}
// ---------- hats (offbeat 8ths, 16ths through the island) + claps on 2 & 4 ----------
function perc() {
  const B = buf();
  const hat = (t0, g, pan) => { let hp = 0, prev = 0; for (let i = S(t0), j = 0; j < S(0.07); i++, j++) { const n = rnd() * 2 - 1; hp = 0.86 * (hp + n - prev); prev = n; add(B, i, hp * Math.exp(-j / SR / 0.018) * g, pan); } };
  const clap = (t0, g) => { let z = 0; for (let i = S(t0), j = 0; j < S(0.22); i++, j++) { const t = j / SR, n = rnd() * 2 - 1; z += 0.45 * (n - z); const burst = [0, 0.011, 0.022].reduce((s, o) => s + (t >= o ? Math.exp(-(t - o) / 0.006) : 0), 0) * 0.5 + Math.exp(-t / 0.07); add(B, i, (n - z) * burst * g, (j % 2 ? 0.1 : -0.1)); } };
  for (let k = 0; b2t(k / 4) < b2t(60); k++) {
    const b = k / 4, t0 = b2t(b);
    if (b >= 8 && b < 48 && k % 4 === 2) hat(t0, 0.22, 0.25);
    if (b >= 32 && b < 48 && k % 2 === 1) hat(t0, 0.1, -0.3);
    if (b >= 56 && k % 2 === 0 && k % 4 !== 0) hat(t0, 0.18, 0.2);
    if (k % 4 === 0 && b >= 16 && b < 48 && (b % 4 === 1 || b % 4 === 3)) clap(t0, 0.34);
    if (b >= 58 && b < 60 && k % 1 === 0) clap(t0, 0.06 + (b - 58) * 0.09); // clap roll into the title
  }
  return B;
}

// ---------- SFX (custom, beat-locked; timings from timeline.json) ----------
function sfx() {
  const B = buf(), ev = Object.fromEntries(TIMELINE.sfx.map(e => [e.type, e]));
  for (const [n, t0] of ev.tick.times.entries()) { // coordinate ticks: short high clicks, rising slightly
    const f = 2600 + n * 120, pan = (n % 2 ? 0.45 : -0.45);
    for (let i = S(t0), j = 0; j < S(0.06); i++, j++) { const t = j / SR; add(B, i, (Math.sin(TAU * f * t) * Math.exp(-t / 0.012) * 0.5 + (rnd() * 2 - 1) * Math.exp(-t / 0.002) * 0.25) * 0.55, pan); }
  }
  for (const t0 of ev.ping.times) { // grid ping: clean bell partials + dotted echo
    for (const [rep, gain, pan] of [[0, 1, 0], [BEAT * 0.75, 0.38, -0.5], [BEAT * 1.5, 0.16, 0.5]])
      for (let i = S(t0 + rep), j = 0; j < S(1.8); i++, j++) { const t = j / SR, e = Math.min(1, t / 0.002) * Math.exp(-t / 0.5); add(B, i, (Math.sin(TAU * 1760 * t) + 0.35 * Math.sin(TAU * 2640 * t) + 0.18 * Math.sin(TAU * 4400 * t) * Math.exp(-t / 0.08)) * e * 0.26 * gain, pan); }
  }
  const CH = [74, 76, 77, 79, 81]; // DNA chimes rise D-E-F-G-A, one per city cut
  for (const [ci, t0] of ev.chime.times.entries()) {
    [0, 4, 7, 12].forEach((iv, q) => {
      const f = mtof(CH[ci % CH.length] + iv), st = t0 + q * 0.045, pan = (q - 1.5) * 0.3 + (ci % 2 ? 0.15 : -0.15);
      for (let i = S(st), j = 0; j < S(1.6); i++, j++) { const t = j / SR, I = 2.2 * Math.exp(-t / 0.3), e = Math.min(1, t / 0.003) * Math.exp(-t / 0.55); add(B, i, Math.sin(TAU * f * t + I * Math.sin(TAU * f * 3.5 * t)) * e * 0.12 * (q ? 0.7 : 1), pan); }
    });
  }
  for (const t0 of ev.whoosh?.times ?? []) { // air whoosh into a section: band-passed noise swelling over the downbeat
    let l1 = 0, l2 = 0; const a = S(t0 - 0.35), b = S(t0 + 0.9);
    for (let i = a; i < b; i++) { const u = (i - a) / (b - a), fc = 400 + 3800 * Math.sin(Math.PI * u), k = 1 - Math.exp(-TAU * fc / SR); l1 += k * (rnd() * 2 - 1 - l1); l2 += k * (l1 - l2); add(B, i, (l1 - l2) * 2.4 * Math.pow(Math.sin(Math.PI * u), 2) * 0.5, Math.cos(u * Math.PI) * 0.6); }
  }
  for (const r of [ev.riser, ev.riser2].filter(Boolean)) { // spatial expansion riser: noise sweep + rising tone pair, widening stereo, cut dead before the downbeat
    const a = S(r.start), b = S(r.end - 0.04); let l1 = 0, l2 = 0, r1 = 0, r2 = 0, ph = 0;
    for (let i = a; i < b; i++) {
      const u = (i - a) / (b - a), fc = 300 * Math.pow(5200 / 300, u * u), k = 1 - Math.exp(-TAU * fc / SR), amp = Math.pow(u, 2.2) * 0.42;
      const nl = rnd() * 2 - 1, nr = rnd() * 2 - 1; l1 += k * (nl - l1); l2 += k * (l1 - l2); r1 += k * (nr - r1); r2 += k * (r1 - r2);
      const w = 0.25 + 0.75 * u; ph += TAU * (110 * Math.pow(4, u)) / SR;
      const tone = (Math.sin(ph) + 0.5 * Math.sin(ph * 1.5)) * Math.pow(u, 3) * 0.12;
      B[0][i] += ((l1 - l2) * 3 * (1 + w) / 2 + (r1 - r2) * 3 * (1 - w) / 2) * amp + tone;
      B[1][i] += ((r1 - r2) * 3 * (1 + w) / 2 + (l1 - l2) * 3 * (1 - w) / 2) * amp + tone;
    }
  }
  for (const t0 of ev.impact.times) { // deep title sub-impact: pitch-dropping sine + LP noise thump + long tail
    let z = 0;
    for (let i = S(t0), j = 0; j < S(2.8); i++, j++) {
      const t = j / SR, ph = TAU * (30 * t + 44 * 0.12 * (1 - Math.exp(-t / 0.12)));
      const n = rnd() * 2 - 1; z += 0.05 * (n - z);
      const v = Math.sin(ph) * Math.exp(-t / 1.0) * 1.0 + z * Math.exp(-t / 0.18) * 2.4 + Math.sin(TAU * 60 * t) * Math.exp(-t / 0.4) * 0.22;
      add(B, i, v * 0.75 * Math.min(1, t / 0.003), 0);
    }
  }
  return B;
}

// ---------- simple stereo reverb (Schroeder/Freeverb-lite) ----------
function reverb(B, wet = 0.22, size = 0.82) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356], aps = [556, 441];
  const out = [new Float32Array(N), new Float32Array(N)];
  for (let c = 0; c < 2; c++) {
    const spread = c ? 23 : 0, inp = B[c];
    for (const L0 of combs) { const L = L0 + spread, d = new Float32Array(L); let p = 0, f = 0; for (let i = 0; i < N; i++) { const y = d[p]; f = y * 0.75 + f * 0.25; d[p] = inp[i] * 0.015 + f * size; p = (p + 1) % L; out[c][i] += y; } }
    for (const L0 of aps) { const L = L0 + spread, d = new Float32Array(L); let p = 0; for (let i = 0; i < N; i++) { const b = d[p], x = out[c][i]; d[p] = x + b * 0.5; out[c][i] = b - x * 0.5; p = (p + 1) % L; } }
  }
  for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) B[c][i] += out[c][i] * wet * 8;
  return B;
}
const mixInto = (D, Sg, g = 1) => { for (let c = 0; c < 2; c++) for (let i = 0; i < N; i++) D[c][i] += Sg[c][i] * g; };
function normalize(B, peakDb) { let m = 1e-9; for (const ch of B) for (const v of ch) m = Math.max(m, Math.abs(v)); const g = Math.pow(10, peakDb / 20) / m; for (const ch of B) for (let i = 0; i < N; i++) ch[i] *= g; return g; }
function softClip(B, drive = 1.2) { for (const ch of B) for (let i = 0; i < N; i++) ch[i] = Math.tanh(ch[i] * drive) / Math.tanh(drive); }
const fadeTail = (B, sec) => { const a = N - S(sec); for (const ch of B) for (let i = a; i < N; i++) ch[i] *= (N - i) / (N - a); };

log('synth pad'); const P = reverb(pad(), 0.34, 0.86);
log('synth sub'); const U = sub();
log('synth pulse'); const Q = reverb(pulse(), 0.16, 0.78);
log('synth pluck'); const K = reverb(pluck(), 0.22, 0.8);
log('synth kick'); const D = kick();
log('synth perc'); const R = reverb(perc(), 0.12, 0.7);
const music = buf(); mixInto(music, P, 0.85); mixInto(music, U, 0.95); mixInto(music, Q, 1.0); mixInto(music, K, 0.55); mixInto(music, D, 1.1); mixInto(music, R, 0.8);
normalize(music, 0); softClip(music, 1.6); fadeTail(music, 0.35); normalize(music, -1.2);
writeWav(path.join(STEMS, 'music.wav'), music[0], music[1], SR);
for (const [name, B] of [['pad', P], ['sub', U], ['pulse', Q], ['pluck', K], ['kick', D], ['perc', R]]) { const c = [Float32Array.from(B[0]), Float32Array.from(B[1])]; fadeTail(c, 0.35); normalize(c, -3); writeWav(path.join(STEMS, `music-${name}.wav`), c[0], c[1], SR); }
log('synth sfx'); const X = reverb(sfx(), 0.3, 0.84); fadeTail(X, 0.35); normalize(X, -1.5);
writeWav(path.join(STEMS, 'sfx.wav'), X[0], X[1], SR);
log(`stems -> ${STEMS} (${(N / SR).toFixed(3)} s @ ${SR} Hz, ${TIMELINE.bpm} BPM, ${KICKS.length} kicks)`);
