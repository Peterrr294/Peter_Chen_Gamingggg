// Shared helpers for PART 02 — EVOLUTION THROUGH EXPERIMENTATION. No file under experiments/ is touched by any seg02 script.
// Reuses the SEG01 conventions (132 BPM beat grid, ffmpeg resolution, 16-bit WAV I/O); shot times are derived from beats.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { ffmpegPath } from '../seg01/lib.mjs';
export { ffmpegPath, ff, writeWav, sleep } from '../seg01/lib.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
// Large intermediates (raw frames, overlay frames, clips) live outside the repo; override with SEG02_WORK.
export const WORK = (process.env.SEG02_WORK || 'C:/rv/seg02').replace(/\\/g, '/');
export const STEMS = path.join(HERE, 'stems');
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

export function inspectFFmpeg(args, encoding = 'utf8') {
  const result = spawnSync(ffmpegPath(), ['-hide_banner', '-nostdin', ...args], { encoding, maxBuffer: 32 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.toString());
  return result;
}

const raw = JSON.parse(fs.readFileSync(path.join(HERE, 'timeline.json'), 'utf8'));
export const BEAT = 60 / raw.bpm;
// every shot / section / event is authored in local beats (beat 0 = film 00:30.000 = global beat raw.globalBeatOffset)
const sec = b => +(b * BEAT).toFixed(6);
raw.beatSec = BEAT;
raw.sections.forEach(s => { s.start = sec(s.beat); s.end = sec(s.beat + s.beats); s.dur = +(s.end - s.start).toFixed(6); });
raw.shots.forEach(s => { s.start = sec(s.beat); s.dur = +(sec(s.beat + s.beats) - s.start).toFixed(6); });
export const TIMELINE = raw;
export const imagePath = p => path.join(ROOT, /^(docs|experiments|presentation)\//.test(p) ? p : raw.shotsDir + p);
// every repository still a shot reads: 'images' plus milestone media / inset stills
export const shotImages = s => [...(s.images ?? []), ...(s.milestone?.media ?? []).filter(m => m.image).map(m => m.image), ...(s.milestone?.inset ? [s.milestone.inset] : [])];
export const filmClock = t => { const x = raw.filmStart + t, m = Math.floor(x / 60), s = x - m * 60; return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`; };

// ---------- 16-bit PCM WAV reader (mono or stereo -> Float32 channels) ----------
export function readWav(file) {
  const b = fs.readFileSync(file); let p = 12, fmt = null, data = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), n = b.readUInt32LE(p + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) };
    if (id === 'data') { data = b.subarray(p + 8, p + 8 + n); break; }
    p += 8 + n + (n & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) throw new Error(`unsupported wav ${file}`);
  const n = Math.floor(data.length / 2 / fmt.ch), chs = Array.from({ length: fmt.ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) chs[c][i] = data.readInt16LE((i * fmt.ch + c) * 2) / 32768;
  return { sr: fmt.sr, ch: chs };
}
