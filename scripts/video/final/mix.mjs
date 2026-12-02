import path from 'node:path';
import { readWav, writeWav } from '../seg02/lib.mjs';
import { ffmpeg, here, scratch } from './lib.mjs';
import { beat, duration, loudnessTargets, musicBedDb, parts, sampleRate, transitions } from './timeline.mjs';

const sample = t => Math.round(t * sampleRate);
const samples = sample(duration);
const smooth = u => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
const ramp = (i, from, to) => smooth((i - from) / (to - from));
const between = (t, from, to) => ramp(t, sample(from), sample(to));
const db = value => 10 ** (value / 20);

function loadStem(part, key) {
  const file = path.join(here, '..', part.id, 'stems', `${key}.wav`);
  const { sr, ch } = readWav(file);
  if (sr !== sampleRate || ch.length !== 2 || ch[0].length !== sample(part.end - part.start)) {
    throw new Error(`Unexpected stereo PCM format or duration: ${file}`);
  }
  return ch;
}

export function loadVoice() {
  const voice = [new Float32Array(samples), new Float32Array(samples)];
  for (const part of parts.slice(1)) {
    const input = loadStem(part, 'vo');
    voice.forEach((channel, index) => channel.set(input[index], sample(part.start)));
  }
  return voice;
}

function voiceEnvelope(voice) {
  const stride = sample(0.01);
  const energy = new Float32Array(samples / stride);
  for (let i = 0; i < samples; i++) energy[Math.floor(i / stride)] += voice[0][i] ** 2 / stride;
  const duck = new Float32Array(energy.length + 1);
  const attack = Math.exp(-0.01 / 0.042);
  const release = Math.exp(-0.01 / 0.35);
  for (let i = 1; i < duck.length; i++) {
    const request = smooth((Math.sqrt(energy[Math.min(i + 7, energy.length - 1)]) - 0.002) / 0.023);
    const coefficient = request > duck[i - 1] ? attack : release;
    duck[i] = request + coefficient * (duck[i - 1] - request);
  }
  return { duck, stride };
}

// Each carry is one contiguous, beat-aligned passage from the incoming score.
// It crosses the edit underneath the natural outgoing tail and incoming pickup.
const carries = [
  { next: 1, seam: transitions.A.center, pickup: 4, interval: 24, end: 19 },
  { next: 2, seam: transitions.C.center, pickup: 4, interval: 8, end: 5 },
].map(cue => ({
  ...cue,
  pre: sample(cue.seam - cue.pickup * beat),
  center: sample(cue.seam),
  post: sample(cue.seam + cue.end * beat),
  offset: sample(cue.interval * beat),
}));

export function buildMixes() {
  const music = parts.map(part => loadStem(part, 'music'));
  const sfx = parts.map(part => loadStem(part, 'sfx'));
  const voice = loadVoice();
  const { duck, stride } = voiceEnvelope(voice);
  const review = [new Float32Array(samples), new Float32Array(samples)];
  const live = [new Float32Array(samples), new Float32Array(samples)];
  const bedEnergy = Array(duration).fill(0);
  const { B } = transitions;
  const dip = db(-13);
  const reviewDuck = 1 - db(-12);
  const bedScales = [0.55, 0.57, 0.63];
  const bedTrim = db(musicBedDb);
  // Part 01's SFX were voiced against the old, louder bed; 5 dB less keeps them in scale with the quiet underscore.
  const sfxTrim = [db(-5), 1, 1];
  const peakScale = [0, 0];
  const tails = parts.slice(1).map(part => sample(part.start));
  const tailDelay = sample(0.42);
  const riseMemory = [0, 0];
  const riseStart = sample(B.rise);
  const riseEnd = sample(B.end);
  // Global beat 268 to source beat 224 puts the borrowed phrase on the same grid.
  const riseOffset = sample((268 - 224) * beat);

  let partIndex = 0;
  for (let i = 0; i < samples; i++) {
    if (partIndex < tails.length && i === tails[partIndex]) partIndex++;
    const local = i - sample(parts[partIndex].start);
    const remaining = sample(parts[partIndex].end) - i;
    const carry = carries.find(cue => i >= cue.pre && i < cue.post);
    const cross = !carry ? 0 : i < carry.center
      ? ramp(i, carry.pre, carry.center)
      : 1 - ramp(i, carry.center, carry.post);

    // Keep most of the rise behind the original full-screen research question.
    const reduction = 1 - (1 - dip) * between(i, B.start - 0.35, B.start);
    const rise = between(i, B.rise, B.diagram) * 0.19 + between(i, B.diagram, B.end) * 0.81;
    const study = reduction + (1 - reduction) * rise;
    const climax = 1 + 0.50 * between(i, 185, 197) * (1 - between(i, 203.2, 207.4));
    const musicGain = bedScales[partIndex] * study * climax;
    const isRising = i >= riseStart && i < riseEnd;
    const pickup = isRising ? between(i, B.rise, 127.35) * (1 - between(i, 127.35, B.end)) : 0;
    const filterAmount = isRising ? 1 - Math.exp(-2 * Math.PI * (125 + 2900 * pickup ** 2) / sampleRate) : 0;
    const seamFade = Math.min(1, local / sample(0.085), remaining / sample(0.11));
    const ending = 1 - between(i, 209.4, duration);
    const d = i / stride;
    const slot = Math.floor(d);
    const duckGain = 1 - reviewDuck * (duck[slot] + (duck[slot + 1] - duck[slot]) * (d - slot));
    // The existing beat-220 impact is enhanced at global beat 286 (130.000 s).
    const impact = between(i, B.end, B.end + 0.012) * (1 - between(i, B.end + 0.10, B.end + 0.70));
    for (let c = 0; c < 2; c++) {
      const dryMusic = music[partIndex][c][local];
      const phrase = cross && music[carry.next][c][i - carry.center + carry.offset];
      if (isRising) riseMemory[c] += filterAmount * (music[1][c][i - riseOffset] - riseMemory[c]);
      const score = ((dryMusic * (1 - cross) + phrase * cross) * musicGain + riseMemory[c] * pickup * 0.39) * ending * bedTrim;
      let effects = sfx[partIndex][c][local] * seamFade * sfxTrim[partIndex];
      if (partIndex && local < tailDelay) {
        const previous = sfx[partIndex - 1][c];
        const tail = Math.sin(Math.PI * local / tailDelay) ** 2;
        effects += previous[previous.length - tailDelay + local] * tail * 0.38 * sfxTrim[partIndex - 1];
      }
      effects *= (0.58 + 0.36 * impact) * ending;
      live[c][i] = score + effects;
      review[c][i] = score * duckGain + effects * (0.80 + 0.20 * duckGain) + 1.12 * voice[c][i];
      peakScale[0] = Math.max(peakScale[0], Math.abs(review[c][i]));
      peakScale[1] = Math.max(peakScale[1], Math.abs(live[c][i]));
      bedEnergy[Math.floor(i / sampleRate)] += score ** 2 / (sampleRate * 2);
    }
  }
  if (peakScale.some(peak => peak >= 1)) throw new Error(`Pre-master PCM would clip: ${peakScale}`);
  return { review, live, bedDbfsBySecond: bedEnergy.map(energy => energy > 0 ? Number((10 * Math.log10(energy)).toFixed(2)) : null) };
}

export function loudness(file, target = -16, filter = `loudnorm=I=${target}:TP=-1.65:LRA=50:print_format=json`) {
  const log = ffmpeg(['-i', file, '-vn', '-af', filter, '-f', 'null', '-'], { level: 'info' }).stderr;
  const json = log.match(/\{\s*"input_i"[\s\S]*?\}/g)?.at(-1);
  if (!json) throw new Error(`No loudnorm measurement for ${file}`);
  return JSON.parse(json);
}

// Linear mastering: one static gain to the target plus a fast peak limiter at -2.3 dBFS for true-peak headroom.
// (loudnorm's own linear mode falls back to dynamic gain riding when the gain would breach the peak ceiling, which
// would lift the quiet underscore passages back up.) A second measurement corrects the small loudness the limiter takes.
// latency=enabled removes the 3 ms look-ahead delay so the masters stay sample-aligned with the stems and the picture.
const limiter = `alimiter=limit=${db(-2.3).toFixed(5)}:attack=3:release=60:level=disabled:latency=enabled`;
const linearChain = gain => `volume=${gain.toFixed(3)}dB,${limiter}`;

export function masterAudio(mix, name) {
  const raw = path.join(scratch, `${name}-premaster.wav`);
  const aac = path.join(scratch, `${name}-audio.m4a`);
  writeWav(raw, ...mix, sampleRate);
  const target = loudnessTargets[name];
  let gain = target - Number(loudness(raw, target).input_i);
  for (let pass = 0; pass < 2; pass++) {
    const measured = Number(loudness(raw, target, `${linearChain(gain)},loudnorm=I=${target}:TP=-1.65:LRA=50:print_format=json`).input_i);
    gain += target - measured;
  }
  ffmpeg([
    '-i', raw, '-af', `${linearChain(gain)},aresample=${sampleRate},apad,atrim=end_sample=${samples}`,
    '-c:a', 'aac', '-b:a', '320k', '-ar', String(sampleRate), '-ac', '2', '-movflags', '+faststart', aac,
  ]);
  console.log(`${name}: linear gain ${gain.toFixed(2)} dB to ${target} LUFS`);
  return aac;
}
