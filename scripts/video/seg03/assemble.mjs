import fs from 'node:fs';
import path from 'node:path';
import { OUTPUT, STEMS, TL, VIDEO, WORK, ff, inspectFFmpeg, log } from './lib.mjs';

const build = path.join(WORK, 'assemble');
fs.mkdirSync(build, { recursive: true });
const work = name => path.join(build, name);
const stem = name => path.join(STEMS, name + '.wav');
const frames = path.join(WORK, 'frames');
const sr = 48000;
const chapters = (duration, sections, name) => {
  const file = work(name + '.ffmeta');
  fs.writeFileSync(file, ';FFMETADATA1\n' + sections.map((s, i) =>
    `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${s.start * 1000}\nEND=${(sections[i + 1]?.start ?? duration) * 1000}\ntitle=${s.title}\n`).join(''));
  return file;
};

// Gallery-glass captions, shared with Parts 01 and 02: an ink glass panel (~75 % opaque; libass blends lighter than Canvas) with a 1 px hairline, a tracked
// uppercase eyebrow behind a short rule, a Georgia title and one Segoe UI description line. Panels sit 72 px above the
// frame edge; interface shots clear the app's card column (x = 372), cinematic shots use the 72 px margin.
// One panel holds for each contiguous run of a section at one position; captions crossfade inside it.
function timedTitles() {
  const bgr = hex => hex.slice(1).match(/../g).reverse().join('').toUpperCase();
  const [paper, ink] = TL.palette.map(bgr);
  const sage = bgr('#b9c8b2');
  const time = t => {
    const cs = Math.round(t * 100);
    return `0:${String(Math.floor(cs / 6000)).padStart(2, '0')}:${(cs % 6000 / 100).toFixed(2).padStart(5, '0')}`;
  };
  const lines = [];
  const event = (layer, start, end, text) => lines.push(`Dialogue: ${layer},${time(start)},${time(end)},Base,,0,0,0,,${text}`);
  const rect = (w, h) => `m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`;
  const shape = (layer, start, end, x, y, w, h, style, fx = '') =>
    event(layer, start, end, `{\\an7\\pos(${x},${y})\\bord0\\shad0${style}${fx}\\p1}${rect(w, h)}{\\p0}`);
  const label = (start, end, x, y, text, { font = 'Segoe UI', size = 21, colour = paper, alpha = '00', tracking = 0, fx = '', an = 7, italic = 0 } = {}) =>
    event(2, start, end, `{\\an${an}\\pos(${x},${y})\\fn${font}\\fs${size}\\1c&H${colour}&\\1a&H${alpha}&\\fsp${tracking}\\b0\\i${italic}\\bord0\\shad0${fx}}${text}`);
  // Text widths are estimated from average advance per glyph (Georgia 30 px title, Segoe UI 16 px description).
  const width = (title, desc, eyebrow) => Math.min(860, Math.max(380, title.length * 15.2, desc.length * 8.2, eyebrow.length * 10.6 + 30) + 56);
  const split = caption => {
    const parts = caption.split(/\s+\/\s+/);
    return parts.length === 2 ? { title: parts[0], desc: parts[1] } : { title: parts.join('  ·  '), desc: '' };
  };
  const shotAt = t => TL.shots.find(s => t >= s.start && t < s.end);
  const sectionAt = t => TL.sections.find(s => t >= s.start && t < s.end);
  const finalSection = TL.sections.at(-1);
  const runs = [];
  for (const [start, end, caption] of TL.captions) {
    const section = sectionAt(start), x = shotAt(start)?.ui ? 372 : 72, last = runs.at(-1);
    const item = { start, end, ...split(caption) };
    if (last && last.section === section && last.x === x && Math.abs(last.end - start) < 1e-6) { last.items.push(item); last.end = end; }
    else runs.push({ section, x, start, end, items: [item] });
  }
  for (const run of runs) {
    const eyebrow = run.section.title.toUpperCase();
    const w = Math.round(Math.max(...run.items.map(i => width(i.title, i.desc, eyebrow))));
    const h = run.items.some(i => i.desc) ? 132 : 102, x = run.x, y = 1080 - 72 - h;
    const fade = '\\fad(450,350)';
    const rise = (dx, dy) => `\\move(${x + dx},${y + dy + 10},${x + dx},${y + dy},0,450)`;
    event(0, run.start, run.end, `{\\an7${rise(0, 0)}\\bord0\\shad0\\1c&H${ink}&\\1a&H40&${fade}\\p1}${rect(w, h)}{\\p0}`);
    event(1, run.start, run.end, `{\\an7${rise(0, 0)}\\bord1\\shad0\\3c&H${paper}&\\3a&HCC&\\1a&HFF&${fade}\\p1}${rect(w, h)}{\\p0}`);
    event(1, run.start, run.end, `{\\an7${rise(28, 31)}\\bord0\\shad0\\1c&H${sage}&${fade}\\p1}${rect(18, 1)}{\\p0}`);
    event(2, run.start, run.end, `{\\an7${rise(58, 22)}\\fnSegoe UI Semibold\\fs17\\1c&H${sage}&\\fsp3.2\\b0\\bord0\\shad0${fade}}${eyebrow}`);
    run.items.forEach((item, i) => {
      const fx = `\\fad(${i === 0 ? 450 : 220},${i === run.items.length - 1 ? 350 : 180})`;
      const mv = (dx, dy) => i === 0 ? rise(dx, dy) : `\\pos(${x + dx},${y + dy})`;
      event(2, item.start, item.end, `{\\an7${mv(27, 46)}\\fnGeorgia\\fs34\\1c&H${paper}&\\fsp0\\b0\\bord0\\shad0${fx}}${item.title}`);
      if (item.desc) event(2, item.start, item.end, `{\\an7${mv(28, 90)}\\fnSegoe UI\\fs22\\1c&H${paper}&\\1a&H30&\\fsp0.3\\b0\\bord0\\shad0${fx}}${item.desc}`);
    });
  }
  // End card: a soft ink gradient rising from the lower edge, a short rule, the title, the line and the byline.
  const t0 = finalSection.start + 0.35, end = 60, fade = '\\fad(700,0)';
  for (const [top, alpha] of [[560, 'E6'], [640, 'C8'], [700, 'A0'], [750, '78'], [800, '50']]) {
    shape(0, t0, end, 0, top, 1920, 1080 - top, `\\1c&H${ink}&\\1a&H${alpha}&\\blur30`, fade);
  }
  shape(1, t0, end, 96, 770, 56, 1, `\\1c&H${paper}&\\1a&H20&`, fade);
  label(t0, end, 92, 786, 'A CITY OF CITIES', { font: 'Georgia', size: 96, tracking: 6, fx: fade });
  label(t0 + 0.25, end, 96, 894, 'A world grown, not placed.', { font: 'Georgia', size: 42, italic: 1, alpha: '18', fx: fade });
  label(t0 + 0.5, end, 96, 1008, 'ZHENHAO CHEN', { font: 'Segoe UI Semibold', size: 17, tracking: 3, colour: sage, fx: fade });
  label(t0 + 0.5, end, 1824, 1008, 'CORNELL AAP  ·  FALL 2026', { font: 'Segoe UI Semibold', size: 17, tracking: 3, colour: sage, an: 9, fx: fade });
  return `[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Base,Segoe UI,30,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join('\n')}
`;
}

function prepareFrames() {
  const plates = work('plates');
  fs.mkdirSync(plates, { recursive: true });
  let total = 0;
  for (const shot of TL.shots) {
    const dir = path.join(frames, shot.id);
    const live = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
    const n = (shot.end - shot.start) * TL.fps;
    const end = live.at(-1).t;
    let index = 0;
    for (let i = 0; i < n; i++) {
      const target = live[0].t + (end - live[0].t) * i / (n - 1);
      while (index + 1 < live.length && Math.abs(live[index + 1].t - target) < Math.abs(live[index].t - target)) index++;
      const to = path.join(plates, `${String(total++).padStart(5, '0')}.jpg`);
      fs.rmSync(to, { force: true });
      fs.linkSync(path.join(dir, live[index].file), to);
    }
  }
  if (total !== TL.duration * TL.fps) throw new Error(`Unexpected timeline frame count: ${total}`);
  return path.join(plates, '%05d.jpg');
}

const vEncode = ['-c:v', 'libx264', '-threads:v', '8', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
  '-profile:v', 'high', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
  '-video_track_timescale', '30000'];
const aEncode = ['-c:a', 'aac', '-b:a', '256k', '-ar', String(sr), '-ac', '2'];

function normalize(file, output, duration) {
  const norm = 'loudnorm=I=-16:TP=-1.6:LRA=11';
  const { stderr } = inspectFFmpeg(['-nostats', '-i', file, '-af', norm + ':print_format=json', '-f', 'null', '-']);
  const measured = JSON.parse(stderr.match(/\{[^{}]*"input_i"[^{}]*\}/s)[0]);
  const calibrated = `${norm}:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`;
  ff(['-i', file, '-af', `${calibrated},aresample=${sr},apad,atrim=end_sample=${sr * duration}`, '-c:a', 'pcm_f32le', output]);
}

function partAudio(narrated) {
  const kind = narrated ? 'part-vo' : 'part-live';
  const premix = work(kind + '-premix.wav');
  const mixed = work(kind + '.wav');
  const filter = narrated
    ? '[0:a]volume=-14dB[m];[1:a]volume=-5dB[s];[2:a]volume=-1dB,asplit[v][key];[m][key]sidechaincompress=threshold=0.0447:ratio=5:attack=12:release=280[d];[d][s][v]amix=inputs=3:normalize=0'
    : '[0:a]volume=-4dB[m];[1:a]volume=-5dB[s];[m][s]amix=inputs=2:normalize=0';
  ff(['-i', stem('music'), '-i', stem('sfx'), ...(narrated ? ['-i', stem('vo')] : []),
    '-filter_complex', `${filter},atrim=end_sample=${60 * sr}[mix]`, '-map', '[mix]', '-c:a', 'pcm_f32le', premix]);
  normalize(premix, mixed, 60);
  return mixed;
}

// publish = false keeps the file in the work directory: the narrated 210 s preview, because
// scripts/video/final/ owns the published A_CITY_OF_CITIES_FINAL_REVIEW.mp4.
function mux(video, audio, metadata, output, publish = true) {
  const file = path.join(VIDEO, output);
  const pending = work(output);
  ff(['-i', video, '-i', audio, '-f', 'ffmetadata', '-i', metadata,
    '-map', '0:v:0', '-map', '1:a:0', '-map_metadata', '2', '-map_chapters', '2',
    '-c:v', 'copy', ...aEncode, '-video_track_timescale', '30000', '-movflags', '+faststart', pending]);
  if (!publish) { log('Preview kept in work directory', pending); return; }
  fs.copyFileSync(pending, file);
  log('Exported', output);
}

const partVideo = work('part-video.mp4');
const titleFile = work('titles.ass');
if (!process.argv.includes('--reuse-picture')) {
  fs.writeFileSync(titleFile, timedTitles());
  const ass = titleFile.replace(/\\/g, '/').replace(':', '\\:');
  log('Encoding Part 03 picture');
  ff(['-threads', '4', '-framerate', '30', '-i', prepareFrames(), '-an', '-filter_threads', '4', '-vf',
    `scale=1920:1080:out_color_matrix=bt709:out_range=tv,setsar=1,ass=filename='${ass}',format=yuv420p`,
    '-frames:v', '1800', ...vEncode, partVideo]);
}
const partChapters = chapters(60, TL.sections, 'part');
const parts = [path.join(VIDEO, 'seg01-genesis-preview.mp4'), path.join(VIDEO, 'PART_02_EVOLUTION_THROUGH_EXPERIMENTATION.mp4')];
const mixes = [partAudio(true), partAudio(false)];
mux(partVideo, mixes[0], partChapters, OUTPUT.part);
mux(partVideo, mixes[1], partChapters, OUTPUT.partLive);

const masterVideo = work('master-video.mp4');
if (!process.argv.includes('--reuse-picture')) {
  log('Assembling the 210-second picture');
  ff([...parts.flatMap(f => ['-threads', '4', '-i', f]), '-threads', '4', '-i', partVideo, '-filter_complex_threads', '4',
    '-filter_complex', [30, 120, 60].map((duration, i) =>
      `[${i}:v]trim=end_frame=${duration * 30},settb=1/30000,setpts=N*1000,setsar=1[v${i}]`).join(';')
      + ';[v0][v1][v2]concat=n=3:v=1:a=0[v]',
    '-map', '[v]', '-an', '-r', '30', '-frames:v', '6300', ...vEncode, masterVideo]);
}
const masterSections = [
  { start: 0, title: 'Part 01 - Genesis' },
  { start: 30, title: 'Part 02 - Evolution Through Experimentation' },
  ...TL.sections.map((s, i) => ({ start: s.start + 150, title: i === 0 ? 'Part 03 - A World in Motion' : s.title })),
];
const masterChapters = chapters(210, masterSections, 'master');
for (const [i, mix] of mixes.entries()) {
  const premix = work(`master-${i}-premix.wav`);
  const mastered = work(`master-${i}.wav`);
  ff([...parts.flatMap(f => ['-i', f]), '-i', mix, '-filter_complex',
    [30, 120, 60].map((duration, j) => `[${j}:a]aresample=${sr},${j === 0 ? 'volume=-2.8dB,' : ''}apad,atrim=end_sample=${duration * sr},asetpts=N/SR/TB[a${j}]`).join(';')
    + ';[a0][a1][a2]concat=n=3:v=0:a=1[a]', '-map', '[a]', '-c:a', 'pcm_f32le', premix]);
  normalize(premix, mastered, 210);
  mux(masterVideo, mastered, masterChapters, i === 0 ? OUTPUT.master : OUTPUT.masterLive, i !== 0);
}
