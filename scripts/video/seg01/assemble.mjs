// SEG01 assembly: live clips (retimed to exact beat-aligned lengths) + overlay PNG sequence + music/SFX mix -> final mp4.
// Prereqs: capture-live.mjs, render-overlay.mjs, synth-audio.mjs (see README.md).
// Usage: node scripts/video/seg01/assemble.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, TIMELINE as TL, WORK, STEMS, ff, log } from './lib.mjs';

const FPS = TL.fps, W = TL.width, H = TL.height, DUR = TL.duration, NF = Math.round(DUR * FPS);
const CLIPS = path.join(WORK, 'clips'), FR = path.join(WORK, 'frames');
fs.mkdirSync(CLIPS, { recursive: true });
// every cut sits on a beat; frame boundaries are the beat times rounded to the 30 fps grid, so the shots tile 900 frames exactly
TL.shots.forEach((s, i) => {
  if (Math.abs(s.start - s.beat * TL.beatSec) > 1e-4) throw new Error(`${s.id} does not start on beat ${s.beat}`);
  const next = TL.shots[i + 1]; if (next ? Math.abs(s.start + s.dur - next.start) > 1e-4 : Math.abs(s.start + s.dur - DUR) > 1e-4) throw new Error(`${s.id} leaves a gap`);
});
const f0 = s => Math.round(s.start * FPS), nfOf = (s, i) => (TL.shots[i + 1] ? f0(TL.shots[i + 1]) : NF) - f0(s);
const X264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(FPS)];

// ---------- 1. per-shot clips with exact frame counts ----------
const parts = [];
for (const [i, s] of TL.shots.entries()) {
  const out = path.join(CLIPS, `${s.id}.mp4`).replace(/\\/g, '/'), nf = nfOf(s, i);
  if (s.kind === 'generated') {
    ff(['-f', 'lavfi', '-i', `color=c=${s.bg}:s=${W}x${H}:r=${FPS}`, '-frames:v', String(nf), ...X264, out]);
  } else {
    const idx = JSON.parse(fs.readFileSync(path.join(FR, s.clip, 'index.json'), 'utf8'));
    const fr = idx.frames, end = Math.max(fr.at(-1).t + 1 / FPS, fr[0].t + idx.wallMs / 1000 - 0.15);
    const dur = fr.map((f, i) => Math.max(1 / 240, (i + 1 < fr.length ? fr[i + 1].t : end) - f.t));
    const raw = dur.reduce((a, b) => a + b, 0), k = (nf / FPS) / raw;
    const list = path.join(CLIPS, `${s.id}.txt`), dir = path.join(FR, s.clip).replace(/\\/g, '/');
    fs.writeFileSync(list, fr.map((f, i) => `file '${dir}/${f.file}'\nduration ${(dur[i] * k).toFixed(6)}`).join('\n') + `\nfile '${dir}/${fr.at(-1).file}'\n`);
    ff(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `fps=${FPS},scale=${W}:${H}:flags=lanczos,setsar=1,format=yuv420p`, '-frames:v', String(nf), ...X264, out]);
    log(`${s.id.padEnd(16)} ${s.clip.padEnd(14)} ${String(nf).padStart(3)} f  live ${raw.toFixed(2)}s -> ${s.dur}s (x${(1 / k).toFixed(2)} speed)`);
  }
  parts.push(out);
}
const baseList = path.join(CLIPS, 'base.txt'), base = path.join(WORK, 'base.mp4').replace(/\\/g, '/');
fs.writeFileSync(baseList, parts.map(p => `file '${p}'`).join('\n') + '\n');
ff(['-f', 'concat', '-safe', '0', '-i', baseList, '-c', 'copy', base]);

// ---------- 2. mix: music + custom SFX (no narration), limiter ----------
const db = x => Math.pow(10, x / 20).toFixed(4), M = TL.mix;
const mixStem = path.join(STEMS, 'mix.wav');
ff(['-i', path.join(STEMS, 'music.wav'), '-i', path.join(STEMS, 'sfx.wav'), '-filter_complex',
  `[0]volume=${db(M.musicDb)}[m];[1]volume=${db(M.sfxDb)}[s];[m][s]amix=inputs=2:normalize=0,alimiter=limit=0.89:attack=5:release=60,atrim=0:${DUR}[o]`,
  '-map', '[o]', '-ar', '48000', '-ac', '2', mixStem]);

// ---------- 3. final: base + overlay sequence + mix -> H.264/AAC ----------
const OUT = path.join(ROOT, TL.output);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
ff(['-i', base, '-framerate', String(FPS), '-i', path.join(WORK, 'overlay', '%05d.png'), '-i', mixStem,
  '-filter_complex', `[0:v][1:v]overlay=0:0:format=auto,format=yuv420p[v]`, '-map', '[v]', '-map', '2:a',
  '-frames:v', String(NF), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(FPS),
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-t', String(DUR), '-movflags', '+faststart', OUT]);
log(`wrote ${path.relative(ROOT, OUT)}`);
