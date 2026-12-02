import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ffmpegPath } from '../seg01/lib.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const videoDir = path.resolve(here, '../../../docs/assets/videos');
export const work = path.resolve(process.env.FINAL_WORK || 'C:/rv/final');
export const scratch = path.join(work, 'assembly');
const executable = ffmpegPath();

export function ffmpeg(args, { level = 'error', cwd, inherit = false, allowFailure = false } = {}) {
  const result = spawnSync(executable, ['-hide_banner', '-nostdin', '-nostats', '-loglevel', level, '-y', ...args], {
    cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
    stdio: inherit ? 'inherit' : 'pipe',
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) throw new Error(result.stderr || `FFmpeg exited ${result.status}`);
  return result;
}

export function streamHash(file, stream) {
  return ffmpeg(['-i', file, '-map', stream, '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-']).stdout.trim().split('=')[1];
}

export const ensureScratch = () => fs.mkdirSync(scratch, { recursive: true });
