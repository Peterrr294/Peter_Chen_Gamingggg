// Assemble the REBOOT-01 final review video from the live frames recorded by record-reboot-01-final-review.mjs.
// Every clip is retimed to an exact frame count at 30 fps, captioned, and concatenated to exactly 210.0 s.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const FF = fs.readFileSync('C:/rv/ff.txt', 'utf8').trim().replace(/^\/c\//, 'C:/');
const FR = 'C:/rv/frames', CAP = 'C:/rv/captions', WORK = 'C:/rv/clips';
const OUT = 'docs/assets/videos/reboot-01-final-review-test.mp4';
const FPS = 30;
// [segment, seconds, options]  (sum = 210)
const PLAN = [
  ['s01-flavor', 12, { fadeIn: 0.6 }], ['s02-roadmesh', 3], ['s03-worldgrid', 4, { cap: 0.3 }],
  ['s03b-growingworld', 6, { cap: 0.3 }], ['s04-cityofcities', 6, { cap: 0.3 }], ['s04b-encounter', 6, { cap: 0.3 }], ['s04c-procfilm', 6, { cap: 0.3 }],
  ['s05-island-shader', 22], ['s06-nolli-chunk', 16], ['s07-ai-search', 15],
  ['s08-parks', 26], ['s09-agents-weather', 32],
  ['s10-found-convert', 23], ['s11-explore', 21, { trimEnd: 2.2 }], ['s12-archive-atlas', 7, { fadeOut: 0.7 }],
  ['s13-summary', 5, { caption: false, fadeIn: 0.7, fadeOut: 0.6 }],
];
const total = PLAN.reduce((s, p) => s + p[1], 0);
if (total !== 210) throw new Error(`plan sums to ${total} s`);
fs.mkdirSync(WORK, { recursive: true });
const run = args => execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

const clips = [];
for (const [seg, D, o = {}] of PLAN) {
  const idx = JSON.parse(fs.readFileSync(path.join(FR, seg, 'index.json'), 'utf8'));
  let fr = idx.frames; const t0 = fr[0].t; const end = Math.max(fr.at(-1).t + 1 / FPS, t0 + idx.wallMs / 1000 - 0.15);
  let stop = end; if (o.trimEnd) { stop = end - o.trimEnd; fr = fr.filter(f => f.t < stop); }
  const cap = o.cap ?? 1.0;
  const dur = fr.map((f, i) => Math.min(cap, Math.max(1 / 240, (i + 1 < fr.length ? fr[i + 1].t : Math.min(stop, f.t + 2.5)) - f.t)));
  const raw = dur.reduce((a, b) => a + b, 0), k = D / raw;
  console.log(`${seg.padEnd(20)} ${fr.length} frames, live ${(end - t0).toFixed(1)} s, used ${raw.toFixed(1)} s -> ${D} s (playback x${(1 / k).toFixed(2)})`);
  const list = path.join(WORK, `${seg}.txt`);
  fs.writeFileSync(list, fr.map((f, i) => `file '${FR}/${seg}/${f.file}'\nduration ${(dur[i] * k).toFixed(6)}`).join('\n') + `\nfile '${FR}/${seg}/${fr.at(-1).file}'\n`);
  const N = D * FPS, out = path.join(WORK, `${seg}.mp4`).replace(/\\/g, '/');
  const fi = o.fadeIn ?? 0.25, fo = o.fadeOut ?? 0.25;
  let filter = `[0:v]fps=${FPS},scale=1920:1080:flags=lanczos:in_range=pc:out_range=tv,setsar=1,format=yuv420p,fade=t=in:st=0:d=${fi},fade=t=out:st=${D - fo}:d=${fo}[v]`;
  const inputs = ['-f', 'concat', '-safe', '0', '-i', list];
  if (o.caption !== false) {
    const cIn = 0.35, cOut = Math.max(cIn + 1.5, D - (o.fadeOut ?? 0.25) - 0.55);
    inputs.push('-loop', '1', '-t', String(D + 1), '-i', `${CAP}/${seg}.png`);
    filter += `;[1:v]format=rgba,fade=t=in:st=${cIn}:d=0.45:alpha=1,fade=t=out:st=${cOut.toFixed(2)}:d=0.45:alpha=1[c];[v][c]overlay=0:0:format=auto,format=yuv420p[v2]`;
  }
  run([...inputs, '-filter_complex', filter, '-map', o.caption !== false ? '[v2]' : '[v]', '-frames:v', String(N), '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '3400k', '-bufsize', '6800k', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '15360', out]);
  clips.push(out);
}
const cl = path.join(WORK, 'concat.txt');
fs.writeFileSync(cl, clips.map(c => `file '${c}'`).join('\n') + '\n');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
run(['-f', 'concat', '-safe', '0', '-i', cl, '-c', 'copy', '-movflags', '+faststart', 'C:/rv/final.mp4']);
fs.copyFileSync('C:/rv/final.mp4', OUT);
console.log(`wrote ${OUT}`);
