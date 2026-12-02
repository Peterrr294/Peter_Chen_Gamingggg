// Assemble the beat-aligned live plates, Canvas overlay and three audio buses.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { ROOT, STEMS, TIMELINE as TL, WORK, ff, ffmpegPath, inspectFFmpeg, log } from './lib.mjs';

const { width, height, fps, duration, sections, shots, mix } = TL;
const count = duration * fps;
const cutFrame = t => Math.ceil(t * fps - 0.0001);
const frameName = i => String(i).padStart(5, '0');
const build = path.join(WORK, 'assemble');
const plates = path.join(build, 'plates');
fs.mkdirSync(plates, { recursive: true });
const overlay = path.join(WORK, 'overlay');
for (let i = 0; i < count; i++) {
  if (!fs.existsSync(path.join(overlay, `${frameName(i)}.png`))) {
    throw new Error(`Missing overlay frame ${i}. Run render-overlay.mjs after capture-live.mjs.`);
  }
}

const paper = path.join(build, 'paper.jpg');
ff(['-f', 'lavfi', '-i', `color=c=0x${TL.palette.paper.slice(1)}:s=${width}x${height}`,
  '-frames:v', '1', '-threads', '1', '-update', '1', paper]);
let nextFrame = 0;
for (const shot of shots) {
  const from = cutFrame(shot.start), to = cutFrame(shot.start + shot.dur);
  if (from !== nextFrame || to <= from) throw new Error(`Invalid shot interval for ${shot.id}`);
  const n = to - from;
  const folder = shot.clip && path.join(WORK, 'frames', shot.clip);
  const clip = folder && JSON.parse(fs.readFileSync(path.join(folder, 'index.json'), 'utf8'));
  if (clip && (!clip.frames.length || clip.frames.some((f, i) => !Number.isFinite(f.t)
    || (i > 0 && f.t <= clip.frames[i - 1].t) || !fs.existsSync(path.join(folder, f.file))))) {
    throw new Error(`Invalid capture index for ${shot.clip}`);
  }
  let nearest = 0;
  for (let i = 0; i < n; i++) {
    let source = paper;
    if (clip) {
      const fr = clip.frames;
      if (clip.deterministic) {
        // The shot may be shorter than its seek capture: sample it proportionally (overlay.html L.film does the same).
        nearest = Math.min(fr.length - 1, Math.round(i * (fr.length - 1) / Math.max(1, n - 1)));
      } else {
        const t = fr[0].t + (fr.at(-1).t - fr[0].t) * i / Math.max(1, n - 1);
        while (nearest + 1 < fr.length && Math.abs(fr[nearest + 1].t - t) <= Math.abs(fr[nearest].t - t)) nearest++;
      }
      source = path.join(folder, fr[nearest].file);
    }
    const plate = path.join(plates, `${frameName(from + i)}.jpg`);
    if (fs.existsSync(plate)) fs.unlinkSync(plate);
    fs.copyFileSync(source, plate);
  }
  nextFrame = to;
}
if (nextFrame !== count) throw new Error(`Timeline ends on frame ${nextFrame}, expected ${count}`);
log(`Prepared ${count} background frames for ${shots.length} shots`);

const db = x => 10 ** (x / 20);
const premix = path.join(build, 'premix.wav');
const music = `[0:a]volume=${db(mix.musicDb)}[music]`;
const sfx = `[1:a]volume=${db(mix.sfxDb)}[sfx]`;
const voice = `[2:a]volume=${db(mix.voDb)},asplit[voice][key]`;
const duck = `[music][key]sidechaincompress=threshold=${db(mix.duckThresholdDb)}:ratio=${mix.duckRatio}:attack=12:release=280[bed]`;
const mixFilter = mix.vo
  ? `${music};${sfx};${voice};${duck};[bed][sfx][voice]amix=inputs=3:normalize=0`
  : `${music};${sfx};[music][sfx]amix=inputs=2:normalize=0`;
ff(['-i', path.join(STEMS, 'music.wav'), '-i', path.join(STEMS, 'sfx.wav'),
  ...(mix.vo ? ['-i', path.join(STEMS, 'vo.wav')] : []),
  '-filter_complex', `${mixFilter},atrim=end_sample=${duration * 48000}[mix]`,
  '-map', '[mix]', '-c:a', 'pcm_f32le', premix]);

const loudness = 'loudnorm=I=-16:TP=-1.5:LRA=11';
const { stderr: analysis } = inspectFFmpeg(['-i', premix, '-af', `${loudness}:print_format=json`, '-f', 'null', '-']);
const measured = JSON.parse(analysis.match(/\{[^{}]*"input_i"[^{}]*\}/s)?.[0] ?? '{}');
if (!Number.isFinite(Number(measured.input_i))) throw new Error('Missing premix loudness measurement');
const normalize = `${loudness}:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}`
  + `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`;
const mixed = path.join(build, 'mix.wav');
ff(['-i', premix, '-af', `${normalize},aresample=48000,apad,atrim=end_sample=${duration * 48000}`,
  '-c:a', 'pcm_f32le', mixed]);
log(`Mixed music, effects and ${mix.vo ? 'English narration' : 'no narration'} at -16 LUFS target`);

const chapters = path.join(build, 'chapters.ffmeta');
const chapterTime = t => Math.round(cutFrame(t) / fps * 1000);
const escapeMetadata = s => s.replace(/[\\=;#\n]/g, '\\$&');
fs.writeFileSync(chapters, ';FFMETADATA1\n'
  + `title=PART 02 - Evolution Through Experimentation\n`
  + sections.map(s => `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${chapterTime(s.start)}\nEND=${chapterTime(s.end)}\ntitle=${escapeMetadata(s.title)}\n`).join(''));

const output = path.join(ROOT, TL.output);
const pending = path.join(path.dirname(output), `.${path.basename(output)}.${process.pid}.tmp.mp4`);
fs.mkdirSync(path.dirname(output), { recursive: true });
log('Encoding the 120-second master');
try {
  const binary = ffmpegPath();
  // Chromium emits RGB for opaque frames and RGBA when alpha is present. Give the
  // timed compositor one stable format so FFmpeg does not reset it at those cuts.
  const producer = spawn(binary, ['-hide_banner', '-loglevel', 'error', '-nostdin',
    '-threads', '4', '-framerate', String(fps), '-start_number', '0', '-i', path.join(overlay, '%05d.png'),
    '-filter_threads', '4', '-vf', 'format=yuva420p', '-c:v', 'rawvideo', '-threads', '1',
    '-frames:v', String(count), '-fps_mode', 'passthrough', '-f', 'nut', 'pipe:1'],
  { stdio: ['ignore', 'pipe', 'inherit'] });
  const encoder = spawn(binary, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-threads', '4', '-framerate', String(fps), '-start_number', '0', '-i', path.join(plates, '%05d.jpg'),
    '-f', 'nut', '-i', 'pipe:0',
    '-i', mixed, '-f', 'ffmetadata', '-i', chapters,
    '-filter_complex_threads', '4', '-filter_complex',
    `[0:v]scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,setsar=1[base];[base][1:v]overlay=shortest=1,format=yuv420p[v]`,
    '-map', '[v]', '-map', '2:a:0', '-map_metadata', '3', '-map_chapters', '3',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', '-profile:v', 'high', '-threads', '12',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-video_track_timescale', String(fps * 1000), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-t', String(duration), '-movflags', '+faststart', pending], { stdio: ['pipe', 'inherit', 'inherit'] });
  producer.stdout.pipe(encoder.stdin);
  encoder.stdin.on('error', () => producer.kill());
  try {
    const [[producerCode], [encoderCode]] = await Promise.all([once(producer, 'close'), once(encoder, 'close')]);
    if (producerCode !== 0 || encoderCode !== 0) {
      throw new Error(`Overlay conversion exited ${producerCode}, MP4 encoding exited ${encoderCode}`);
    }
  } finally {
    if (producer.exitCode === null && !producer.signalCode) producer.kill();
    if (encoder.exitCode === null && !encoder.signalCode) encoder.kill();
  }
  fs.renameSync(pending, output);
} finally {
  if (fs.existsSync(pending)) fs.unlinkSync(pending);
}
log(`Wrote ${path.relative(ROOT, output)}`);
