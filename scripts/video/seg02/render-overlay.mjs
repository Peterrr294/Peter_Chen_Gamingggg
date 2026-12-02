// Renders the deterministic PART 02 overlay (overlay.html) to a transparent PNG sequence, one file per output frame.
// Repository screenshots are read only (file URLs); live renders come from <WORK>/stills (capture-live.mjs).
// Usage: node scripts/video/seg02/render-overlay.mjs [--stills 1.5,20,40 | --shots id,id] [--jobs 4]
// Output: <WORK>/overlay/%05d.png. --shots refreshes only the named shots in that sequence.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { HERE, TIMELINE as TL, WORK, log, imagePath, shotImages, ff } from './lib.mjs';

const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const stills = arg('--stills')?.split(',').map(Number) ?? null, JOBS = +(arg('--jobs') ?? 4);
const shots = arg('--shots')?.split(',');
if (shots && (stills || shots.some(id => !TL.shots.some(s => s.id === id)))) throw new Error('Use --shots with known shot IDs or --stills');
if (!Number.isInteger(JOBS) || JOBS < 1) throw new Error('--jobs must be a positive integer');
const out = path.join(WORK, stills ? 'overlay-stills' : 'overlay');
const meta = JSON.parse(fs.readFileSync(path.join(WORK, 'capture-meta.json'), 'utf8'));
if (!meta.film || !meta.layers || !meta.seamLab || !meta.reboot || meta.variants?.panels?.length !== 6) {
  throw new Error('Run a full capture-live.mjs before rendering the overlay');
}
if (!stills && !shots) fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const url = f => pathToFileURL(f).href;

// image table: every still referenced by a shot + live renders (film stage layers, REBOOT-01 layers and variants)
const urls = {}, keyed = [];
for (const s of TL.shots) for (const p of shotImages(s)) urls[p] = url(imagePath(p));
for (const id of ['terrain', 'analysis', 'roads', 'blocks', 'parcels', 'buildings']) { urls[id] = url(path.join(WORK, 'stills', `layer-${id}.png`)); keyed.push(id); }
for (const f of Object.values(meta.reboot?.layers ?? {})) urls[f] = url(path.join(WORK, 'stills', f));
for (const p of meta.variants?.panels ?? []) urls[p.file] = url(path.join(WORK, 'stills', p.file));
const filmIdx = JSON.parse(fs.readFileSync(path.join(WORK, 'frames', 'film', 'index.json'), 'utf8')).frames;
// live readouts appended to captions (values recorded by capture-live.mjs, never typed by hand)
const tl = structuredClone(TL), sl = meta.seamLab;
if (sl) tl.shots.find(s => s.id === 's1a-seamlab').cap.live = [`Live readout: ${sl.leftBuildings} Venice-side vs ${sl.rightBuildings} Japan-side buildings · ${sl.japanGlbMeshes} Tokyo GLB meshes`];
if (meta.film) tl.shots.find(s => s.id === 's2a-film').cap.live = [`Live: ${meta.film.signatures.buildingCount} buildings · network ${meta.film.signatures.network} = archived 06.1 baseline`];

// earlier presentation films (milestone shots): decode exactly one source frame per output frame, read only,
// into <WORK>/pres/<shot>-<n>/; the overlay loads them on demand (lazy) so memory stays bounded.
const presVideo = Object.fromEntries((JSON.parse(fs.readFileSync(path.join(HERE, 'evidence-inventory.json'), 'utf8')).presentations?.videos ?? []).map(v => [v.id, v.file]));
const lazy = {};
function decode(shot, tag, v, count, width) {
  const dir = path.join(WORK, 'pres', `${shot.id}-${tag}`), stamp = JSON.stringify({ v, count, width });
  const done = path.join(dir, 'done.json');
  if (!fs.existsSync(done) || fs.readFileSync(done, 'utf8') !== stamp) {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const span = v.to - v.from;
    ff(['-ss', String(v.from), '-t', String(span), '-i', imagePath(presVideo[v.video]),
      '-vf', `fps=${count}/${span},scale=${width}:-2:flags=lanczos`, '-frames:v', String(count), '-q:v', '3', path.join(dir, '%04d.jpg')]);
    fs.writeFileSync(done, stamp);
  }
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.jpg')).sort();
  if (files.length < count * 0.9) throw new Error(`Decoded ${files.length}/${count} frames for ${shot.id} ${tag}`);
  return files.map(f => { const k = `pres:${shot.id}-${tag}/${f}`; lazy[k] = url(path.join(dir, f)); return k; });
}
for (const s of tl.shots.filter(s => s.milestone)) {
  const ms = s.milestone;
  ms.media.forEach((m, i) => { if (m.video) m.keys = decode(s, `m${i}`, m, Math.ceil(m.beats * TL.beatSec * TL.fps) + 1, 1280); });
  if (ms.insetVideo) ms.insetVideo.keys = decode(s, 'inset', ms.insetVideo, Math.ceil(s.dur * TL.fps) + 1, 640);
}

const N = Math.round(TL.duration * TL.fps), times = stills ?? Array.from({ length: N }, (_, i) => i / TL.fps);
const indices = Array.from(times.keys()).filter(i => !shots || TL.shots.some(s =>
  shots.includes(s.id) && times[i] >= s.start - 1e-6 && times[i] < s.start + s.dur - 1e-6));
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--allow-file-access-from-files'] });
async function worker(j) {
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('pageerror', e => log('pageerror', e.message));
  await page.goto(url(path.join(HERE, 'overlay.html')));
  const r = await page.evaluate(a => window.setData(...a), [tl, meta, urls, keyed, filmIdx, lazy]); if (j === 0) log('overlay data', JSON.stringify(r));
  await page.evaluate(() => document.fonts.ready);
  for (let k = j; k < indices.length; k += JOBS) {
    const i = indices[k];
    await page.evaluate(t => window.frame(t), times[i]);
    await page.screenshot({ path: path.join(out, stills ? `t${times[i].toFixed(2)}.png` : `${String(i).padStart(5, '0')}.png`), omitBackground: true, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
    if (k % 300 === j) log(`overlay ${k}/${indices.length}`);
  }
}
try {
  await Promise.all(Array.from({ length: Math.min(JOBS, indices.length) }, (_, j) => worker(j)));
} finally {
  await browser.close();
}
log(`overlay frames -> ${out} (${indices.length})`);
