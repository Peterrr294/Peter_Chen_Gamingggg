import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ensureScratch, ffmpeg, scratch, streamHash, videoDir, work } from './lib.mjs';
import { loadVoice, loudness } from './mix.mjs';
import { inspectMp4 } from './mp4.mjs';
import { duration, fps, frameCount, height, loudnessTargets, outputs, parts, sampleRate, transitions, width } from './timeline.mjs';

function checkStreams(file) {
  const { movie, tracks } = inspectMp4(file);
  assert.equal(movie.ticks, movie.scale * duration, 'MP4 movie duration');
  const [video, audio] = ['vide', 'soun'].map(type => {
    const selected = tracks.filter(track => track.type === type);
    assert.equal(selected.length, 1, `Exactly one ${type} track`);
    assert.equal(selected[0].ticks, movie.ticks, `${type} track duration`);
    if (selected[0].editTicks !== null) assert.equal(selected[0].editTicks, movie.ticks, `${type} edit duration`);
    return selected[0];
  });
  assert.deepEqual([video.codec, video.width, video.height, video.count], ['avc1', width, height, frameCount]);
  assert.equal(video.media.ticks, video.media.scale * duration, 'Video media duration');
  assert.deepEqual(video.timing, [{ count: frameCount, delta: video.media.scale / fps }], 'Constant frame cadence');
  assert.deepEqual([audio.codec, audio.rate, audio.channels, audio.media.scale], ['mp4a', sampleRate, 2, sampleRate]);
  const info = ffmpeg(['-i', file], { level: 'info', allowFailure: true }).stderr;
  assert.match(info, /Audio: aac \(LC\).*48000 Hz, stereo/, 'Decoded AAC stream format');
  const chapterLog = [...info.matchAll(/Chapter #\d+:\d+: start ([\d.]+), end ([\d.]+)/g)]
    .map(match => [Number(match[1]), Number(match[2])]);
  assert.deepEqual(chapterLog, parts.map(part => [part.start, part.end]), 'Three narrative sections');
  return {
    mp4Seconds: movie.ticks / movie.scale,
    videoSeconds: video.ticks / movie.scale,
    audioSeconds: audio.ticks / movie.scale,
    video: { codec: 'H.264', width, height, fps, frames: video.count },
    audio: { codec: 'AAC LC', sampleRate, channels: audio.channels, presentationSamples: duration * sampleRate },
    chapterRanges: chapterLog,
  };
}

function checkBlack(file) {
  const result = ffmpeg([
    '-i', file, '-map', '0:v:0', '-vf', 'blackdetect=d=0.066:pix_th=0.10:pic_th=0.98',
    '-progress', 'pipe:1', '-f', 'null', '-',
  ], { level: 'info' });
  const count = Number([...result.stdout.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]);
  assert.equal(count, frameCount, 'Decoded frame count');
  const runs = [...result.stderr.matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)];
  // Count the final frame when a black run extends to end-of-stream.
  const longRuns = runs.filter(([, start, end, length]) =>
    Number(length) >= 0.09999 || (Number(end) >= duration - 1 / fps - 0.00001 && duration - Number(start) >= 0.09999));
  assert.equal(longRuns.length, 0, longRuns.map(run => run[0]).join('\n'));
  return { thresholdSeconds: 0.100, pixelThreshold: 0.10, pictureThreshold: 0.98, runs: longRuns.length };
}

function checkLiveClimax(file) {
  const log = ffmpeg(['-i', file, '-vn', '-af', 'ebur128=framelog=info', '-f', 'null', '-'], { level: 'info' }).stderr;
  const points = [...log.matchAll(/t:\s*([\d.]+)\s+TARGET:.*?S:\s*(-?[\d.]+)/g)]
    .map(match => ({ endSecond: Number(match[1]), shortTermLufs: Number(match[2]) }));
  assert(points.length > 0, 'Missing short-term loudness scan');
  // Reported only: with the score as a quiet underscore, the loudest window can be an SFX hit (the 130 s impact).
  // The Part 03 climax is asserted on the score envelope below.
  const crest = points.reduce((best, point) => point.shortTermLufs > best.shortTermLufs ? point : best);
  return { ...crest, endSecond: Number(crest.endSecond.toFixed(3)) };
}

function voiceCorrelation(file, reference, name) {
  const analysisRate = 12000;
  const dataFile = path.join(scratch, `${name}-voice-analysis.f32`);
  ffmpeg(['-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(analysisRate),
    '-af', `atrim=duration=${duration}`, '-f', 'f32le', dataFile]);
  const buffer = fs.readFileSync(dataFile);
  const actual = new Float32Array(buffer.buffer, buffer.byteOffset, buffer.length / 4);
  assert.equal(actual.length, duration * analysisRate, 'Playable audio coverage');
  fs.unlinkSync(dataFile);
  return parts.slice(1).map(part => {
    let xy = 0, xx = 0, yy = 0;
    for (let i = part.start * analysisRate + 2; i < part.end * analysisRate; i++) {
      // A two-sample difference suppresses the score's bass and DC.
      const i0 = 4 * i;
      const x = (reference[i0] + reference[i0 + 1] + reference[i0 + 2] + reference[i0 + 3]
        - reference[i0 - 8] - reference[i0 - 7] - reference[i0 - 6] - reference[i0 - 5]) / 4;
      const y = actual[i] - actual[i - 2];
      xy += x * y;
      xx += x * x;
      yy += y * y;
    }
    return Number((xy / Math.sqrt(xx * yy)).toFixed(4));
  });
}

const timestamp = seconds => {
  const ms = Math.round(seconds * 1000);
  return `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${(ms % 60000 / 1000).toFixed(3).padStart(6, '0')}`;
};

function makeSheet(file, name, moments, columns, tileWidth = 384) {
  const dir = path.join(scratch, name);
  fs.mkdirSync(dir, { recursive: true });
  const tileHeight = tileWidth * 9 / 16;
  for (const [index, time] of moments.entries()) {
    fs.writeFileSync(path.join(dir, 'time.txt'), timestamp(time));
    ffmpeg([
      '-ss', time.toFixed(6), '-i', file, '-map', '0:v:0', '-frames:v', '1',
      '-vf', `scale=${tileWidth}:${tileHeight}:flags=lanczos,drawtext=font=Consolas:textfile=time.txt:x=9:y=8:fontsize=16:fontcolor=white:box=1:boxcolor=0x192020@0.9:boxborderw=5`,
      '-q:v', '2', '-update', '1', `frame-${String(index).padStart(2, '0')}.jpg`,
    ], { cwd: dir });
  }
  const dest = path.join(work, name + '.jpg');
  ffmpeg(['-framerate', '1', '-i', 'frame-%02d.jpg', '-vf',
    `tile=${columns}x${Math.ceil(moments.length / columns)}:nb_frames=${moments.length}:margin=8:padding=5:color=0x192020`,
    '-frames:v', '1', '-q:v', '2', '-update', '1', dest], { cwd: dir });
  return dest;
}

export async function verify(files) {
  ensureScratch();
  const result = {};
  const reference = loadVoice()[0];
  for (const [name, file] of Object.entries(files)) {
    console.log(`Verifying ${name}`);
    const stats = checkStreams(file);
    const { input_i, input_tp } = loudness(file, loudnessTargets[name]);
    stats.integratedLufs = Number(input_i);
    stats.truePeakDbtp = Number(input_tp);
    stats.targetLufs = loudnessTargets[name];
    assert(Math.abs(stats.integratedLufs - loudnessTargets[name]) <= 1, `${name} outside loudness target ${loudnessTargets[name]}: ${input_i} LUFS`);
    assert(stats.truePeakDbtp <= -1, `${name} exceeds true-peak target: ${input_tp} dBTP`);
    stats.h264Sha256 = streamHash(file, '0:v:0');
    stats.aacSha256 = streamHash(file, '0:a:0');
    stats.voCorrelationParts02And03 = voiceCorrelation(file, reference, name);
    if (name === 'review') assert(stats.voCorrelationParts02And03.every(r => r > 0.45), 'Both narration stems must be present in Review');
    else assert(stats.voCorrelationParts02And03.every(r => Math.abs(r) < 0.035), 'Narration reference must be absent in Live');
    result[name] = stats;
  }
  assert.match(result.review.h264Sha256, /^[0-9a-f]{64}$/);
  assert.equal(result.review.h264Sha256, result.live.h264Sha256, 'H.264 packet payload identity');
  assert.notEqual(result.review.aacSha256, result.live.aacSha256, 'Distinct soundtracks');
  result.black = checkBlack(files.review);
  result.liveShortTermClimax = checkLiveClimax(files.live);

  const { A, B, C } = transitions;
  const grid = (from, to, n) => Array.from({ length: n }, (_, i) => Math.round((from + (to - from) * i / (n - 1)) * fps) / fps);
  const lastFrame = duration - 1 / fps;
  result.sheets = [
    makeSheet(files.review, 'sheet_master',
      [0, 4, 10, 18, 24, 30, 38, 51, 65, 81, 96, 109, 117, 123, 130, 139, 145, 150, 156, 165, 175, 185, 195, 202, 207, lastFrame], 5),
    makeSheet(files.review, 'transition_A', grid(A.start, A.end, 9), 3, 512),
    makeSheet(files.review, 'transition_B', grid(B.start, B.end, 9), 3, 512),
    makeSheet(files.review, 'transition_C', grid(C.start, C.end, 9), 3, 512),
  ];
  const envelope = path.join(scratch, 'music-envelope.json');
  if (fs.existsSync(envelope)) {
    const scores = JSON.parse(fs.readFileSync(envelope, 'utf8'));
    const crest = Math.max(...scores.filter(Number.isFinite));
    result.livePremasterScoreCrest = { second: scores.indexOf(crest), rmsDbfs: crest };
    assert(result.livePremasterScoreCrest.second >= parts[2].start, 'The score must climax in Part 03');
    result.transitionBScoreRmsDbfs = scores.slice(B.start, B.end + 1);
  }
  fs.writeFileSync(path.join(work, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verify(Object.fromEntries(Object.entries(outputs).map(([name, filename]) => [name, path.join(videoDir, filename)])));
}
