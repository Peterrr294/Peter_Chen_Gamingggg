import fs from 'node:fs';
import path from 'node:path';
import { BEAT, OUTPUT, STEMS, TL, VIDEO, WORK, ff, inspectFFmpeg } from './lib.mjs';

// The narrated 210 s preview stays in the work directory (scripts/video/final/ publishes the reviewed master).
const located = kind => path.join(kind === 'master' ? path.join(WORK, 'assemble') : VIDEO, OUTPUT[kind]);

const results = [];
function check(label, passed, detail = '') {
  results.push(Boolean(passed));
  console.log((passed ? 'PASS' : 'FAIL') + '  ' + label + '  ' + detail);
}

check('Part 03 timeline spans 132 beats at 132 BPM', TL.bpm === 132 && TL.duration * TL.bpm / 60 === 132
  && TL.shots.at(-1).end === TL.duration && TL.shots.every((s, i) => s.start === (TL.shots[i - 1]?.end ?? 0)));

// MP4 movie and track durations in exact container ticks. Read only moov.
function boxes(bytes, start = 0, end = bytes.length) {
  const out = [];
  for (let p = start; p + 8 <= end;) {
    const size = bytes.readUInt32BE(p);
    const header = size === 1 ? 16 : 8;
    const length = size === 1 ? Number(bytes.readBigUInt64BE(p + 8)) : size || end - p;
    if (length < header || p + length > end) throw new Error('Invalid MP4 atom');
    out.push({ type: bytes.toString('ascii', p + 4, p + 8), body: p + header, end: p + length });
    p += length;
  }
  return out;
}

function mp4Clocks(file) {
  const fd = fs.openSync(file, 'r');
  const size = fs.fstatSync(fd).size;
  let movie;
  try {
    const header = Buffer.alloc(16);
    for (let p = 0; p + 8 <= size;) {
      fs.readSync(fd, header, 0, 16, p);
      const size32 = header.readUInt32BE(0);
      const prefix = size32 === 1 ? 16 : 8;
      const length = size32 === 1 ? Number(header.readBigUInt64BE(8)) : size32 || size - p;
      if (length < prefix || p + length > size) throw new Error('Invalid MP4 top-level atom');
      if (header.toString('ascii', 4, 8) === 'moov') {
        movie = Buffer.alloc(length - prefix);
        if (fs.readSync(fd, movie, 0, movie.length, p + prefix) !== movie.length) throw new Error('Truncated moov');
        break;
      }
      p += length;
    }
  } finally {
    fs.closeSync(fd);
  }
  if (!movie) throw new Error('Missing MP4 movie atom');
  const atoms = boxes(movie);
  const mvhd = atoms.find(b => b.type === 'mvhd').body;
  const scale = movie.readUInt32BE(mvhd + (movie[mvhd] === 1 ? 20 : 12));
  const ticks = (p, v0, v1) => movie[p] === 1 ? Number(movie.readBigUInt64BE(p + v1)) : movie.readUInt32BE(p + v0);
  const tracks = {};
  for (const track of atoms.filter(b => b.type === 'trak')) {
    const children = boxes(movie, track.body, track.end);
    const tkhd = children.find(b => b.type === 'tkhd').body;
    const mdia = children.find(b => b.type === 'mdia');
    const hdlr = boxes(movie, mdia.body, mdia.end).find(b => b.type === 'hdlr').body;
    tracks[movie.toString('ascii', hdlr + 8, hdlr + 12)] = ticks(tkhd, 20, 28);
  }
  return { scale, movie: ticks(mvhd, 16, 24), video: tracks.vide, audio: tracks.soun };
}

const sr = 12000;
const pcm = (file, offset = 0) => inspectFFmpeg(['-loglevel', 'error', '-i', file, '-ss', String(offset),
  '-t', '60', '-map', '0:a:0', '-ar', String(sr), '-ac', '1', '-f', 's16le', '-'], null).stdout;
const voice = pcm(path.join(STEMS, 'vo.wav'));
const videoHashes = new Map();
for (const [kind, name] of Object.entries(OUTPUT)) {
  console.log('\n' + name);
  const file = located(kind);
  const master = kind.startsWith('master');
  const live = kind.endsWith('Live');
  const duration = master ? 210 : 60;
  const clock = mp4Clocks(file);
  check('Exact MP4, video and audio durations', [clock.movie, clock.video, clock.audio].every(t => t === duration * clock.scale),
    [clock.movie, clock.video, clock.audio].map(t => (t / clock.scale).toFixed(3) + ' s').join(' / '));
  const { stdout: hash, stderr: video } = inspectFFmpeg(['-nostats', '-threads', '6', '-i', file, '-map', '0:v:0',
    '-filter_threads', '2', '-vf', 'blackdetect=d=0.0999:pix_th=0.025:pic_th=0.98,scale=160:90,format=gray',
    '-fps_mode', 'passthrough', '-threads', '1', '-f', 'framehash', '-']);
  const v = video.match(/Stream #\S+.*Video: (\w+).*?, (\d+)x(\d+).*?, ([\d.]+) fps/);
  const a = video.match(/Stream #\S+.*Audio: (\w+).*?, (\d+) Hz, ([^,]+)/);
  check('1920×1080 H.264', v?.[1] === 'h264' && +v[2] === 1920 && +v[3] === 1080, v?.slice(1, 4).join(' '));
  check('48 kHz stereo AAC', a?.[1] === 'aac' && +a[2] === 48000 && a[3] === 'stereo', a?.slice(1).join(' '));
  const frames = hash.split(/\r?\n/).filter(line => /^\d+,/.test(line)).map(line => line.split(',').map(s => s.trim()));
  check('Continuous 30 fps presentation clock', +v?.[4] === 30 && hash.includes('#tb 0: 1/30')
    && frames.length === 30 * duration && frames.every((f, i) => +f[2] === i && +f[3] === 1), frames.length + ' decoded frames');
  const inputHeader = video.split('Stream mapping:', 1)[0];
  const chapters = Array.from(inputHeader.matchAll(/Chapter #\d+:\d+: start ([\d.]+), end ([\d.]+)/g), m => [Number(m[1]), Number(m[2])]);
  const expected = master ? [[0, 30], [30, 150], ...TL.sections.map(s => [150 + s.start, 150 + s.end])]
    : TL.sections.map(s => [s.start, s.end]);
  check('Exact chapter boundaries', chapters.length === expected.length
    && chapters.every(([start, end], i) => start === expected[i][0] && end === expected[i][1]), chapters.length + ' chapters');
  const black = video.match(/black_start:[^\r\n]+/g) ?? [];
  check('Zero black runs ≥0.100 s', black.length === 0, black.join(' / '));
  const bitstream = inspectFFmpeg(['-loglevel', 'error', '-i', file, '-map', '0:v:0',
    '-c:v', 'copy', '-f', 'streamhash', '-']).stdout.trim();
  videoHashes.set(kind, bitstream);
  const { stderr: meter } = inspectFFmpeg(['-nostats', '-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const loudness = Number(meter.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0]);
  const peak = Number(meter.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0]);
  check('−16 ±1 LUFS integrated and ≤ −1 dBTP', Math.abs(loudness + 16) <= 1 && peak <= -1, loudness + ' LUFS / ' + peak + ' dBTP');

  const rendered = pcm(file, master ? 150 : 0);
  const correlations = TL.sections.map(section => {
    let xy = 0, xx = 0, yy = 0;
    for (let i = Math.round(section.voiceBeat * BEAT * sr); i < Math.min(section.end * sr, rendered.length / 2); i++) {
      const x = voice.readInt16LE(i * 2);
      if (Math.abs(x) < 96) continue;
      const y = rendered.readInt16LE(i * 2);
      xy += x * y;
      xx += x * x;
      yy += y * y;
    }
    return xy / Math.sqrt(xx * yy);
  });
  check(live ? 'Part 03 VO absent in live mix' : 'All Part 03 VO cues present',
    correlations.every(r => live ? Math.abs(r) < 0.10 : r > 0.30), correlations.map(r => r.toFixed(2)).join(' / '));
}

check('Identical H.264 payload for both Part 03 mixes', videoHashes.get('part') === videoHashes.get('partLive'));
check('Identical H.264 payload for both master mixes', videoHashes.get('master') === videoHashes.get('masterLive'));

function sheet(kind, directory, times) {
  fs.mkdirSync(directory, { recursive: true });
  const sample = times.map(t => 'eq(n\\,' + Math.round(t * 30) + ')').join('+');
  const file = path.join(directory, 'sheet.jpg');
  ff(['-threads', '6', '-i', located(kind), '-an', '-filter_threads', '2',
    '-vf', "select='" + sample + "',scale=480:270,tile=4x" + Math.ceil(times.length / 4)
      + ':nb_frames=' + times.length + ':padding=4:color=0x1a1d1f',
    '-frames:v', '1', '-threads', '1', '-q:v', '2', '-update', '1', file]);
  check('Contact sheet', fs.statSync(file).size > 0, file);
}
const moments = [1.5, 5.6, 8.0, 10.0, 12.2, 13.6, 15.5, 17.5, 20.0, 24.5, 26.5, 29.0,
  31.5, 34.5, 37.5, 40.5, 43.0, 44.8, 46.5, 48.0, 50.0, 52.0, 54.0, 58.5];
sheet('part', path.join(WORK, 'verify'), moments);
sheet('master', path.join(WORK, 'verify-master'), [0.5, 8, 16, 24, 29.8, 30.2, 44, 59, 74, 89, 104, 119, 134, 149.8,
  152, 157, 162, 168, 175, 181, 186, 192, 199, 208]);
console.log('\n' + (results.every(Boolean) ? 'ALL CHECKS PASS' : 'VERIFICATION FAILED'));
process.exitCode = results.every(Boolean) ? 0 : 1;
