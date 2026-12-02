import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ensureScratch, ffmpeg, scratch, videoDir, work } from './lib.mjs';
import { buildMixes, masterAudio } from './mix.mjs';
import { renderPicture } from './picture.mjs';
import { outputs, parts } from './timeline.mjs';

const hashFile = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const args = new Set(process.argv.slice(2));
ensureScratch();
const picture = path.join(scratch, 'picture.mp4');
const audio = {};
if (!args.has('--reuse-picture')) {
  console.log('Encoding shared H.264 picture');
  renderPicture(picture);
}
if (!args.has('--reuse-audio')) {
  console.log('Building and mastering both mixes from stems');
  const mixes = buildMixes();
  fs.writeFileSync(path.join(scratch, 'music-envelope.json'), JSON.stringify(mixes.bedDbfsBySecond));
  for (const name of Object.keys(outputs)) audio[name] = masterAudio(mixes[name], name);
}

const chapters = path.join(scratch, 'chapters.txt');
fs.writeFileSync(chapters, ';FFMETADATA1\ntitle=A City of Cities\n' + parts.map(part =>
  `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${part.start * 1000}\nEND=${part.end * 1000}\ntitle=${part.title}\n`).join(''));

const staged = {};
for (const [name, filename] of Object.entries(outputs)) {
  staged[name] = path.join(videoDir, `.${filename}.staging.mp4`);
  ffmpeg([
    '-i', picture, '-i', audio[name] || path.join(scratch, `${name}-audio.m4a`),
    '-f', 'ffmetadata', '-i', chapters, '-map', '0:v:0', '-map', '1:a:0',
    '-map_metadata', '2', '-map_chapters', '2', '-c', 'copy', '-movflags', '+faststart',
    '-movie_timescale', '48000', staged[name],
  ]);
}

const { verify } = await import('./verify.mjs');
await verify(staged);

for (const [name, filename] of Object.entries(outputs)) {
  const destination = path.join(videoDir, filename);
  if (fs.existsSync(destination)) {
    const originalHash = hashFile(destination);
    const backupDir = path.join(work, 'backups', originalHash);
    fs.mkdirSync(backupDir, { recursive: true });
    const backup = path.join(backupDir, filename);
    if (!fs.existsSync(backup)) fs.copyFileSync(destination, backup, fs.constants.COPYFILE_EXCL);
    if (hashFile(backup) !== originalHash) throw new Error(`Backup hash mismatch: ${backup}`);
    console.log(`Preserved prior export at ${backup}`);
  }
  fs.renameSync(staged[name], destination);
  console.log(`Published ${destination}`);
}
