import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { BEAT, ROOT, STEMS, TL, WORK, ff, log, readWav, writeWav } from './lib.mjs';

const sr = 48000;
const samples = t => Math.round(t * sr);
const n = samples(TL.duration);
const stem = name => path.join(STEMS, name + '.wav');
const scratch = path.join(WORK, 'vo');
fs.mkdirSync(scratch, { recursive: true });

// Re-edit the original PCM score on its authored beat grid. Keep the dominant
// pickup, the pulse and the original four-beat D-minor resolution.
const source = readWav(path.join(ROOT, 'scripts/video/seg02/stems/music.wav'));
if (source.sr !== sr || source.ch.length !== 2) throw new Error('Unexpected Part 02 score format');
const phrases = [[252, 8], [88, 32], [120, 32], [220, 32], [236, 28]];
const music = source.ch.map(channel => {
  const destination = new Float32Array(n);
  let cursor = 0;
  for (const [index, [from, beats]] of phrases.entries()) {
    const begin = samples(cursor * BEAT);
    const end = samples((cursor + beats) * BEAT);
    const src = samples(from * BEAT);
    const blend = samples(0.025);
    const previous = phrases[index - 1];
    const tailStart = previous ? samples((previous[0] + previous[1]) * BEAT) : null;
    for (let i = begin; i < end; i++) {
      const local = i - begin;
      const smooth = cursor && local < blend ? local / blend : 1;
      const tail = tailStart !== null && smooth < 1 ? channel[tailStart + local] || 0 : 0;
      const time = i / sr;
      const level = 0.76 + 0.24 * Math.min(1, time / 15);
      const ending = Math.min(1, (TL.duration - time) / 0.65);
      destination[i] = (channel[src + local] * smooth + tail * (1 - smooth)) * level * Math.max(0, ending);
    }
    cursor += beats;
  }
  if (samples(cursor * BEAT) !== n) throw new Error('Score does not span 132 beats');
  return destination;
});
writeWav(stem('music'), ...music, sr);

const effects = [new Float32Array(n), new Float32Array(n)];
const voices = {
  snap: [0.14, 740, 410, 0.13, 0.12],
  refuse: [0.23, 165, 91, 0.10, 0.04],
  tick: [0.12, 580, 370, 0.085, 0.14],
  found: [0.81, 117, 62, 0.24, 0.21],
  sweep: [0.73, 182, 322, 0.09, 0.44],
};
let seed = 6202;
for (const [beat, name] of TL.effects) {
  const [length, f0, f1, gain, air] = voices[name];
  const start = samples(beat * BEAT);
  let noise = 0, phase = 0;
  for (let i = 0; i < samples(length) && start + i < n; i++) {
    const t = i / sr, k = t / length;
    const random = (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    noise += 0.13 * (2 * random - 1 - noise);
    phase += 2 * Math.PI * (f0 + (f1 - f0) * k) / sr;
    const envelope = name === 'sweep' ? Math.sin(Math.PI * k) ** 2 : Math.min(1, t / 0.008) * (1 - k) ** 3;
    const signal = (Math.sin(phase) * (1 - air) + noise * air) * envelope * gain;
    const pan = 0.12 * Math.sin(beat);
    effects[0][start + i] += signal * (0.7 - pan);
    effects[1][start + i] += signal * (0.7 + pan);
  }
}
writeWav(stem('sfx'), ...effects, sr);

const cues = TL.sections.map((s, i) => ({ text: s.voice, rate: s.rate ?? 0, file: path.join(scratch, `raw-${i}.wav`) }));
const cuesFile = path.join(scratch, 'cues.json');
fs.writeFileSync(cuesFile, JSON.stringify(cues));
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', String.raw`
  $ErrorActionPreference = 'Stop'
  Add-Type -AssemblyName System.Speech
  $cues = Get-Content -Raw -Encoding UTF8 -LiteralPath $env:SEG03_VO_CUES | ConvertFrom-Json
  foreach ($cue in $cues) {
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
      $synth.SelectVoice('Microsoft Zira Desktop')
      $synth.Rate = $cue.rate
      $synth.SetOutputToWaveFile($cue.file)
      $synth.Speak($cue.text)
    } finally { $synth.Dispose() }
  }
`], { env: { ...process.env, SEG03_VO_CUES: cuesFile }, stdio: 'inherit' });

const voiced = new Float32Array(n);
for (const [i, section] of TL.sections.entries()) {
  const mono = path.join(scratch, `mono-${i}.wav`);
  ff(['-i', cues[i].file, '-af', 'highpass=f=75', '-ar', String(sr), '-ac', '1', mono]);
  const signal = readWav(mono).ch[0];
  const audible = x => Math.abs(x) > 0.002;
  const first = signal.findIndex(audible);
  if (first < 0) throw new Error(`Empty narration cue ${i + 1}`);
  let speech = signal.slice(Math.max(0, first - samples(0.02)), signal.findLastIndex(audible) + samples(0.04));
  const start = samples(section.voiceBeat * BEAT);
  const available = samples(section.end - 0.27) - start;
  if (speech.length > available) {
    const dry = path.join(scratch, `trimmed-${i}.wav`);
    writeWav(dry, speech, speech, sr);
    ff(['-i', dry, '-af', `atempo=${(speech.length / (available - samples(0.08))).toFixed(6)}`, '-ac', '1', mono]);
    speech = readWav(mono).ch[0];
  }
  if (speech.length > available) throw new Error(`Narration cue ${i + 1} overruns`);
  let peak = 0;
  for (const sample of speech) peak = Math.max(peak, Math.abs(sample));
  const gain = 10 ** (-5 / 20) / peak, fade = samples(0.012);
  for (let j = 0; j < speech.length; j++) speech[j] *= gain * Math.min(1, j / fade, (speech.length - 1 - j) / fade);
  voiced.set(speech, start);
  log('VO', i + 1, (start / sr).toFixed(3), (speech.length / sr).toFixed(3));
}
writeWav(stem('vo'), voiced, voiced, sr);
