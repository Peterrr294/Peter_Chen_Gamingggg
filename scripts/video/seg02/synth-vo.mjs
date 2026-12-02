// Render the authored English narration with the local Windows SAPI voice.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { TIMELINE as TL, STEMS, WORK, ff, readWav, writeWav, log } from './lib.mjs';

const rate = 48000;
const directory = path.join(STEMS, 'vo');
const scratch = path.join(WORK, 'vo');
fs.mkdirSync(directory, { recursive: true });
fs.mkdirSync(scratch, { recursive: true });
const cues = TL.sections.map(({ n, vo }) => ({ ...vo, file: path.join(scratch, `raw-${n}.wav`) }));
const cueFile = path.join(scratch, 'cues.json');
fs.writeFileSync(cueFile, JSON.stringify(cues));
execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', String.raw`
  $ErrorActionPreference = 'Stop'
  Add-Type -AssemblyName System.Speech
  $cues = Get-Content -Raw -Encoding UTF8 -LiteralPath $env:SEG02_VO_CUES | ConvertFrom-Json
  foreach ($cue in $cues) {
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    try {
      $synth.SelectVoice('Microsoft Zira Desktop')
      $synth.Rate = $cue.rate
      $synth.SetOutputToWaveFile($cue.file)
      $synth.Speak($cue.text)
    } finally { $synth.Dispose() }
  }
`], { env: { ...process.env, SEG02_VO_CUES: cueFile }, stdio: 'inherit' });

const samples = seconds => Math.round(seconds * rate);
const aligned = new Float32Array(samples(TL.duration));
for (const [i, section] of TL.sections.entries()) {
  const mono = path.join(scratch, 'mono.wav');
  const input = cues[i].file;
  ff(['-i', input, '-af', 'highpass=f=75', '-ar', String(rate), '-ac', '1', mono]);
  const signal = readWav(mono).ch[0];
  const audible = x => Math.abs(x) > 0.002;
  const first = signal.findIndex(audible);
  if (first < 0) throw new Error(`Empty narration for section ${section.n}`);
  let speech = signal.slice(Math.max(0, first - samples(0.02)), signal.findLastIndex(audible) + samples(0.04));
  const start = samples(section.vo.beat * TL.beatSec);
  // Clear the music stop before the reverse riser in section 6.
  const end = section.n === 6 ? (TL.sfx.reverseRiser[0] - 1) * TL.beatSec : section.end;
  const available = samples(end - 0.15) - start;
  if (available <= 0) throw new Error(`Invalid narration window for section ${section.n}`);
  if (speech.length > available) {
    const dry = path.join(scratch, 'trimmed.wav');
    writeWav(dry, speech, speech, rate);
    ff(['-i', dry, '-af', `atempo=${(speech.length / (available - samples(0.08))).toFixed(6)}`, '-ac', '1', mono]);
    speech = readWav(mono).ch[0];
  }
  if (speech.length > available) throw new Error(`Narration exceeds section ${section.n}'s window`);
  let peak = 0;
  for (const x of speech) peak = Math.max(peak, Math.abs(x));
  const gain = 10 ** (-5 / 20) / peak;
  const fade = samples(0.012);
  for (let j = 0; j < speech.length; j++) {
    speech[j] *= gain * Math.min(1, j / fade, (speech.length - 1 - j) / fade);
  }
  writeWav(path.join(directory, `section-${String(section.n).padStart(2, '0')}.wav`), speech, speech, rate);
  aligned.set(speech, start);
  log(`VO ${section.n}: ${(speech.length / rate).toFixed(3)} s at ${(start / rate).toFixed(3)} s`);
}
writeWav(path.join(STEMS, 'vo.wav'), aligned, aligned, rate);
