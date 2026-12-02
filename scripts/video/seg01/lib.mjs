// Shared helpers for SEGMENT 01 — GENESIS. No project files under experiments/ are touched by any seg01 script.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
export const TIMELINE = JSON.parse(fs.readFileSync(path.join(HERE, 'timeline.json'), 'utf8'));
// Large intermediates (raw frames, overlay frames, clips) live outside the repo; override with SEG01_WORK.
export const WORK = (process.env.SEG01_WORK || 'C:/rv/seg01').replace(/\\/g, '/');
export const STEMS = path.join(HERE, 'stems');
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ffmpeg resolution order: $FFMPEG, ffmpeg-static (if installed), ffmpeg on PATH, the imageio build recorded in C:/rv/ff.txt.
export function ffmpegPath() {
  const cands = [];
  if (process.env.FFMPEG) cands.push(process.env.FFMPEG);
  try { const p = path.join(ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe'); if (fs.existsSync(p)) cands.push(p); } catch {}
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); cands.push('ffmpeg'); } catch {}
  if (fs.existsSync('C:/rv/ff.txt')) cands.push(fs.readFileSync('C:/rv/ff.txt', 'utf8').trim());
  const hit = cands.find(c => c === 'ffmpeg' || fs.existsSync(c));
  if (!hit) throw new Error('ffmpeg not found: set FFMPEG=<path to ffmpeg.exe>');
  return hit;
}
export function ff(args, opts = {}) {
  return execFileSync(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: opts.capture ? 'pipe' : 'inherit', maxBuffer: 1 << 28 });
}

// ---------- 16-bit PCM WAV I/O (stereo Float32 channels) ----------
export function writeWav(file, L, R, sr = 48000) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, buf);
}
