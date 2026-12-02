// SEG01 verification with ffmpeg only (the bundled imageio build has no ffprobe): container/stream facts, exact decoded
// frame count, audio loudness, and a contact sheet of every shot midpoint. Exits non-zero on any failed check.
// Usage: node scripts/video/seg01/verify.mjs [file.mp4]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, TIMELINE as TL, WORK, STEMS, ffmpegPath, ff } from './lib.mjs';

const file = process.argv[2] ?? path.join(ROOT, TL.output);
const run = args => spawnSync(ffmpegPath(), ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }).stderr;
const info = run(['-i', file]);
const dur = info.match(/Duration: (\d+):(\d+):([\d.]+)/), v = info.match(/Stream #\S+.*Video: (\w+).*?, (\d+)x(\d+).*?, ([\d.]+) fps/), a = info.match(/Stream #\S+.*Audio: (\w+).*?, (\d+) Hz, (\w+)/);
const decoded = run(['-i', file, '-map', '0:v:0', '-f', 'null', '-']).match(/frame=\s*(\d+)/g)?.at(-1)?.match(/\d+/)[0];
const loud = run(['-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
const I = loud.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1), TP = loud.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.at(-1);
const seconds = dur ? +dur[1] * 3600 + +dur[2] * 60 + +dur[3] : NaN;
const checks = [
  ['duration ~30.0 s', Math.abs(seconds - TL.duration) <= 0.05, `${seconds.toFixed(3)} s`],
  ['video H.264', v?.[1] === 'h264', v?.[1]],
  ['1920x1080', v && +v[2] === TL.width && +v[3] === TL.height, v && `${v[2]}x${v[3]}`],
  ['30 fps', v && Math.abs(+v[4] - TL.fps) < 0.01, v?.[4]],
  ['decoded frames = 900', +decoded === Math.round(TL.duration * TL.fps), decoded],
  ['audio AAC', a?.[1] === 'aac', a && `${a[1]} ${a[2]} Hz ${a[3]}`],
  ['audio not silent', I && parseFloat(I.split(':')[1]) > -40, `${I ?? '?'}, true ${TP ?? '?'}`],
  ['132 BPM beat grid', TL.bpm === 132 && TL.shots.every(x => Math.abs(x.start - x.beat * 60 / TL.bpm) < 1e-4), `${TL.bpm} BPM, ${TL.shots.length} cuts on beats`],
  ['shots tile 30.0 s', TL.shots.every((x, i) => Math.abs(x.start + x.dur - (TL.shots[i + 1]?.start ?? TL.duration)) < 1e-4), `${TL.totalBeats} beats`],
  ['no voiceover', !TL.vo?.length && !fs.existsSync(path.join(STEMS, 'vo.wav')) && !fs.existsSync(path.join(STEMS, 'vo')), 'music + SFX only'],
];
for (const [k, ok, val] of checks) console.log(`${ok ? 'PASS' : 'FAIL'}  ${k.padEnd(24)} ${val}`);
// contact sheet: one frame per shot midpoint (+ the fully opened archipelago at 26.6 s), 4 columns
const sheetDir = path.join(WORK, 'verify'); fs.rmSync(sheetDir, { recursive: true, force: true }); fs.mkdirSync(sheetDir, { recursive: true });
const mids = [...TL.shots.map(s => s.start + s.dur / 2), 26.6].sort((a, b) => a - b), COLS = 4;
mids.forEach((t, i) => ff(['-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=640:360', path.join(sheetDir, `m${i}.jpg`)]));
ff([...mids.flatMap((_, i) => ['-i', path.join(sheetDir, `m${i}.jpg`)]), '-filter_complex', `xstack=inputs=${mids.length}:layout=${mids.map((_, i) => `${(i % COLS) * 640}_${Math.floor(i / COLS) * 360}`).join('|')}`, path.join(sheetDir, 'sheet.jpg')]);
console.log(`contact sheet: ${path.join(sheetDir, 'sheet.jpg')}`);
process.exit(checks.every(c => c[1]) ? 0 : 1);
