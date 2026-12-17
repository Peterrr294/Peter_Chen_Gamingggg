// WEB-05 / WEB-06 / WEB-07: silent, seamless 3840x2160 hero loop for the landing cover, cut from frame-stepped pure-3D
// REBOOT-01 captures (scripts/video/hero/capture-hero.mjs, seed 6202, cinema mode: no UI, no labels, no text overlay).
// Usage: node scripts/video/hero/capture-hero.mjs && node scripts/video/hero/build-hero-loop.mjs   (frames: C:/rv/hero; HERO_SRC)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ffmpegPath } from '../seg01/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SRC = path.join(process.env.HERO_SRC || 'C:/rv/hero', 'frames');
const OUT = path.join(ROOT, 'docs/assets/videos/hero-loop.mp4');
const POSTER = path.join(ROOT, 'docs/assets/screenshots/procedural-mini-world/web-05-hero-poster.jpg');
const FPS = 30, W = 3840, H = 2160, XF = 0.5; // crossfade seconds

// [frames folder, first frame, last frame, speed]. Frames are stepped at exactly 30 fps of page time, so every clip plays at
// speed 1. Story: the finished five-city island orbit (theme in the first second) -> Manhattan rising -> low flyover across
// the Manhattan towers and parks -> low glide over the Venice canals -> crossfade back to the island.
const CLIPS = [
  ['world', 0, 107, 1],
  ['grow', 0, 95, 1],
  ['manhattan', 0, 89, 1],
  ['venice', 0, 89, 1],
];

// CRF 20 alone gave 72.9 MB (54 Mbit/s) on this 4K content; the 36 Mbit/s cap keeps the file well under 60 MB (WEB-07).
const ff = args => execFileSync(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const dur = ([, a, b, s]) => (b - a + 1) / FPS / s;

const inputs = [], filters = [];
const norm = `scale=${W}:${H}:flags=lanczos:in_range=pc:out_range=tv,setsar=1,fps=${FPS},format=yuv420p`;
CLIPS.forEach(([dir, start], i) => {
  inputs.push('-framerate', String(FPS), '-start_number', String(start), '-i', path.join(SRC, dir, '%05d.jpg'));
  const [, a, b, s] = CLIPS[i];
  filters.push(`[${i}:v]trim=end_frame=${b - a + 1},setpts=(PTS-STARTPTS)/${s},${norm}[c${i}]`);
});
// Seamless loop: the head of the first clip (its first XF seconds) is cut from the start and appended after the last clip,
// so the last frame flows into the first frame.
const first = CLIPS[0];
filters.push(`[c0]split[h0][h1]`, `[h0]trim=start=${XF},setpts=PTS-STARTPTS[c0b]`, `[h1]trim=end=${XF * 2},setpts=PTS-STARTPTS[tail]`);
const labels = ['c0b', ...CLIPS.slice(1).map((_, i) => `c${i + 1}`), 'tail'];
const lengths = [dur(first) - XF, ...CLIPS.slice(1).map(dur), XF * 2];
let acc = labels[0], t = lengths[0];
for (let i = 1; i < labels.length; i++) {
  const out = i === labels.length - 1 ? 'v' : `x${i}`;
  filters.push(`[${acc}][${labels[i]}]xfade=transition=fade:duration=${XF}:offset=${(t - XF).toFixed(4)}[${out}]`);
  t += lengths[i] - XF;
  acc = out;
}
// The tail's last XF seconds after the fade equal the opening head; trim them so the file ends where it starts.
filters.push(`[v]trim=end=${(t - XF).toFixed(4)},setpts=PTS-STARTPTS[vout]`);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
ff([...inputs, '-filter_complex', filters.join(';'), '-map', '[vout]', '-an',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '36M', '-bufsize', '72M', '-pix_fmt', 'yuv420p',
  '-profile:v', 'high', '-level:v', '5.1', '-g', String(FPS * 2), '-movflags', '+faststart', OUT]);
// Poster: the loop's first frame (the finished multi-city island), so the swap from poster to video does not jump.
const posterFrame = first[1] + Math.round(XF * first[3] * FPS);
ff(['-framerate', String(FPS), '-start_number', String(posterFrame),'-i', path.join(SRC, 'world/%05d.jpg'), '-frames:v', '1',
  '-vf', `scale=${W}:${H}:flags=lanczos`, '-q:v', '2', POSTER]);
console.log(`hero-loop.mp4 ${(fs.statSync(OUT).size / 1e6).toFixed(2)} MB, ~${(t - XF).toFixed(2)} s; poster ${(fs.statSync(POSTER).size / 1e3).toFixed(0)} kB`);
