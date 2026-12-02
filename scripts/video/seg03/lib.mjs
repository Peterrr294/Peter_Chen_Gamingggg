import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export { ff, writeWav, sleep, log } from '../seg01/lib.mjs';
export { inspectFFmpeg, readWav } from '../seg02/lib.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
export const WORK = 'C:/rv/seg03';
export const STEMS = path.join(HERE, 'stems');
export const VIDEO = path.join(ROOT, 'docs/assets/videos');
export const TL = JSON.parse(fs.readFileSync(path.join(HERE, 'timeline.json'), 'utf8'));
export const BEAT = 60 / TL.bpm;
export const OUTPUT = {
  part: 'PART_03_A_WORLD_IN_MOTION.mp4',
  partLive: 'PART_03_LIVE_PRESENTATION.mp4',
  master: 'A_CITY_OF_CITIES_FINAL_REVIEW.mp4',
  masterLive: 'A_CITY_OF_CITIES_FINAL_REVIEW_LIVE.mp4',
};
