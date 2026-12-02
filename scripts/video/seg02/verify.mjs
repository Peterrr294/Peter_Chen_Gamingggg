// Verify the delivered MP4 and write a contact sheet of its decoded shots.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, STEMS, TIMELINE as TL, WORK, ff, inspectFFmpeg } from './lib.mjs';

const file = process.argv[2] ?? path.join(ROOT, TL.output);
const { duration, width, height, fps, sections, shots } = TL;
const cutFrame = t => Math.ceil(t * fps - 0.0001);
const chapterTime = t => Math.round(cutFrame(t) * 1000 / fps);
const checks = [];
const check = (label, ok, detail) => {
  checks.push(Boolean(ok));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  ${detail ?? ''}`);
};

// Read raw MP4 clock ticks because FFmpeg's terminal summary rounds to centiseconds.
function boxList(bytes, start = 0, end = bytes.length) {
  const boxes = [];
  while (start + 8 <= end) {
    const size = bytes.readUInt32BE(start);
    const header = size === 1 ? 16 : 8;
    const length = size === 1 ? Number(bytes.readBigUInt64BE(start + 8)) : size || end - start;
    if (length < header || start + length > end) throw new Error('Invalid MP4 box size');
    boxes.push({ type: bytes.toString('ascii', start + 4, start + 8), body: start + header, end: start + length });
    start += length;
  }
  return boxes;
}

function readMovie() {
  const fd = fs.openSync(file, 'r');
  const length = fs.fstatSync(fd).size;
  const header = Buffer.alloc(16);
  try {
    for (let pos = 0; pos + 8 <= length;) {
      fs.readSync(fd, header, 0, 16, pos);
      const size = header.readUInt32BE(0);
      const start = size === 1 ? 16 : 8;
      const len = size === 1 ? Number(header.readBigUInt64BE(8)) : size || length - pos;
      if (len < start || pos + len > length) throw new Error('Invalid top-level MP4 box');
      if (header.toString('ascii', 4, 8) === 'moov') {
        const data = Buffer.alloc(len - start);
        if (fs.readSync(fd, data, 0, data.length, pos + start) !== data.length) throw new Error('Truncated MP4 movie');
        return data;
      }
      pos += len;
    }
  } finally {
    fs.closeSync(fd);
  }
  throw new Error('Missing MP4 movie box');
}

const movie = readMovie();
const movieBoxes = boxList(movie);
const mvhd = movieBoxes.find(b => b.type === 'mvhd').body;
const version = movie[mvhd];
const timescale = movie.readUInt32BE(mvhd + (version === 1 ? 20 : 12));
const ticks = (p, offset32, offset64) => movie[p] === 1
  ? Number(movie.readBigUInt64BE(p + offset64))
  : movie.readUInt32BE(p + offset32);
const trackTicks = new Map();
for (const track of movieBoxes.filter(b => b.type === 'trak')) {
  const children = boxList(movie, track.body, track.end);
  const tkhd = children.find(b => b.type === 'tkhd').body;
  const media = children.find(b => b.type === 'mdia');
  const handler = boxList(movie, media.body, media.end).find(b => b.type === 'hdlr').body;
  trackTicks.set(movie.toString('ascii', handler + 8, handler + 12), ticks(tkhd, 20, 28));
}
const movieTicks = ticks(mvhd, 16, 24);
check('Exact MP4 duration', movieTicks === duration * timescale, `${(movieTicks / timescale).toFixed(3)} s`);
check('Exact video and audio track duration', ['vide', 'soun'].every(k => trackTicks.get(k) === duration * timescale),
  `${trackTicks.get('vide')}/${timescale} s video, ${trackTicks.get('soun')}/${timescale} s audio`);

const { stdout: hashes, stderr: video } = inspectFFmpeg(['-threads', '6', '-i', file, '-map', '0:v:0',
  '-filter_threads', '2', '-vf', 'blackdetect=d=0.1:pix_th=0.025,scale=160:90,format=gray',
  '-fps_mode', 'passthrough', '-threads', '1', '-f', 'framehash', '-']);
const v = video.match(/Stream #\S+.*Video: (\w+).*?, (\d+)x(\d+).*?, ([\d.]+) fps/);
const a = video.match(/Stream #\S+.*Audio: (\w+).*?, (\d+) Hz, ([^,]+)/);
check('H.264 at 1920×1080', v?.[1] === 'h264' && +v[2] === width && +v[3] === height, v && `${v[1]} ${v[2]}×${v[3]}`);
check('AAC stereo at 48 kHz', a?.[1] === 'aac' && +a[2] === 48000 && a[3] === 'stereo', a?.slice(1).join(' '));
const frames = hashes.trim().split(/\r?\n/).filter(line => /^\d+,/.test(line)).map(line => line.split(',').map(x => x.trim()));
check('30 fps, every decoded frame on the frame grid', +v?.[4] === fps && hashes.includes(`#tb 0: 1/${fps}`)
  && frames.length === duration * fps && frames.every((f, i) => +f[2] === i && +f[3] === 1), `${frames.length} frames`);
check('No black intervals of 0.1 s or longer', !video.includes('black_start:'));

const { stderr: meter } = inspectFFmpeg(['-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
const integrated = Number(meter.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0]);
const truePeak = Number(meter.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0]);
check('Integrated loudness within 1 LU of −16 LUFS', Math.abs(integrated + 16) <= 1, `${integrated} LUFS`);
check('True peak at or below −1 dBTP', truePeak <= -1, `${truePeak} dBTP`);

const metadata = inspectFFmpeg(['-loglevel', 'error', '-i', file, '-f', 'ffmetadata', '-']).stdout;
const chapters = Array.from(metadata.matchAll(/\[CHAPTER\]\s+TIMEBASE=1\/(\d+)\s+START=(\d+)\s+END=(\d+)\s+title=([^\r\n]+)/g));
check('Eight embedded chapters', chapters.length === 8 && chapters.length === sections.length, chapters.length);

const sr = 12000;
const pcm = input => inspectFFmpeg(['-loglevel', 'error', '-i', input, '-map', '0:a:0',
  '-ac', '1', '-ar', String(sr), '-f', 's16le', '-'], null).stdout;
const finalAudio = pcm(file);
const voice = pcm(path.join(STEMS, 'vo.wav'));
for (const [i, s] of sections.entries()) {
  const chapter = chapters[i];
  const beatShots = shots.filter(shot => shot.sec === s.n);
  const begin = cutFrame(s.start), end = cutFrame(s.end);
  const chapterMatches = chapter && chapter[4] === s.title
    && +chapter[2] * 1000 === chapterTime(s.start) * +chapter[1]
    && +chapter[3] * 1000 === chapterTime(s.end) * +chapter[1];
  const sectionFrames = frames.slice(begin, end);
  const solid = sectionFrames.length === end - begin && beatShots.every((shot, j) =>
    cutFrame(shot.start) === cutFrame(j ? beatShots[j - 1].start + beatShots[j - 1].dur : s.start))
    && beatShots.length > 0 && cutFrame(beatShots.at(-1).start + beatShots.at(-1).dur) === end;
  const moving = new Set(sectionFrames.map(f => f[5])).size > 1;
  let product = 0, voicePower = 0, mixPower = 0;
  const voiceStart = Math.round(s.vo.beat * TL.beatSec * sr);
  const limit = Math.min(Math.round(s.end * sr), voice.length / 2, finalAudio.length / 2);
  for (let j = voiceStart; j < limit; j++) {
    const x = voice.readInt16LE(j * 2);
    if (Math.abs(x) < 96) continue;
    const y = finalAudio.readInt16LE(j * 2);
    product += x * y;
    voicePower += x * x;
    mixPower += y * y;
  }
  const correlation = product / Math.sqrt(voicePower * mixPower);
  check(`Chapter ${s.n} · ${s.title}`, chapterMatches && solid && moving && correlation >= 0.35,
    `${sectionFrames.length} frames, ${beatShots.length} shots, VO correlation ${correlation.toFixed(3)}`);
}

const dir = path.join(WORK, 'verify');
fs.mkdirSync(dir, { recursive: true });
const targetFrames = shots.map(s => {
  const position = ({ statement: 0.75, framework: 0.88, variants: 0.83, merge: 0.9 })[s.layout] ?? 0.55;
  return Math.round((s.start + s.dur * position) * fps);
});
const select = targetFrames.map(n => `eq(n\\,${n})`).join('+');
const cols = 4, rows = Math.ceil(targetFrames.length / cols);
const sheet = path.join(dir, 'sheet.jpg');
ff(['-threads', '6', '-i', file, '-an', '-filter_threads', '2',
  '-vf', `select='${select}',scale=480:270,tile=${cols}x${rows}:nb_frames=${targetFrames.length}:padding=3:color=0x202322`,
  '-frames:v', '1', '-q:v', '2', '-threads', '1', '-update', '1', sheet]);
check('Contact sheet', fs.statSync(sheet).size > 0, sheet);
process.exitCode = checks.every(Boolean) ? 0 : 1;
