// WEB-05: silent, seamless 1600x900 hero loop for the landing page, cut from the pure-3D REBOOT-01 film captures
// (seg01 / seg03 raw frames, seed 6202). No UI and no text overlays are added; only in-world city labels from the app remain.
// Usage: node scripts/video/hero/build-hero-loop.mjs   (frames default to C:/rv; override with HERO_SRC)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ffmpegPath } from '../seg01/lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SRC = process.env.HERO_SRC || 'C:/rv';
const OUT = path.join(ROOT, 'docs/assets/videos/hero-loop.mp4');
const POSTER = path.join(ROOT, 'docs/assets/screenshots/procedural-mini-world/web-05-hero-poster.jpg');
const FPS = 30, W = 1600, H = 900, XF = 0.5; // crossfade seconds

// [frames folder, first frame, last frame, speed]. Story: the finished multi-city island (theme in the first second) ->
// clouds over the empty island -> cities fill it -> Manhattan rises -> skyline sweep -> Venice canals -> crossfade back.
const CLIPS = [
  ['seg03/frames/world', 200, 458, 3.0],
  ['seg01/frames/opening', 0, 122, 2.0],
  ['seg01/frames/island', 150, 686, 7.0],
  ['seg01/frames/man-grow', 0, 132, 2.5],
  ['seg03/frames/city-manhattan', 0, 110, 1.5],
  ['seg03/frames/city-venice', 0, 110, 1.5],
];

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
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-maxrate', '4M', '-bufsize', '8M', '-pix_fmt', 'yuv420p',
  '-profile:v', 'high', '-g', String(FPS * 2), '-movflags', '+faststart', OUT]);
// Poster: the loop's first frame (the finished multi-city island), so the swap from poster to video does not jump.
const posterFrame = first[1] + Math.round(XF * first[3] * FPS);
ff(['-framerate', String(FPS), '-start_number', String(posterFrame),'-i', path.join(SRC, 'seg03/frames/world/%05d.jpg'), '-frames:v', '1',
  '-vf', `scale=${W}:${H}:flags=lanczos`, '-q:v', '4', POSTER]);
console.log(`hero-loop.mp4 ${(fs.statSync(OUT).size / 1e6).toFixed(2)} MB, ~${(t - XF).toFixed(2)} s; poster ${(fs.statSync(POSTER).size / 1e3).toFixed(0)} kB`);
