// Renders the deterministic SEG01 overlay (overlay.html) to a transparent PNG sequence, one file per output frame.
// Usage: node scripts/video/seg01/render-overlay.mjs [--stills 2,9,20,28]   Output: <WORK>/overlay/%05d.png
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { HERE, TIMELINE, WORK, log } from './lib.mjs';

const meta = JSON.parse(fs.readFileSync(path.join(WORK, 'capture-meta.json'), 'utf8'));
const si = process.argv.indexOf('--stills');
const stills = si > 0 ? process.argv[si + 1].split(',').map(Number) : null;
const out = path.join(WORK, stills ? 'overlay-stills' : 'overlay');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(pathToFileURL(path.join(HERE, 'overlay.html')).href);
// real top-down island renders (capture-live main.png + capture-islands.mjs) with their coast polygons, placed per timeline
const IW = path.join(WORK, 'islands'), im = JSON.parse(fs.readFileSync(path.join(IW, 'islands.json'), 'utf8'));
const NAME = d => d.charAt(0).toUpperCase() + d.slice(1);
const src = { main: { ...meta.mainTopdown, label: `Seed ${meta.seed} · five DNAs`, origins: meta.origins.map(o => o.dna) }, ...im };
const islands = Object.entries(TIMELINE.archipelago.at).map(([id, at]) => {
  const m = src[id]; if (!m?.poly) throw new Error(`missing island render ${id}: run capture-islands.mjs / capture-live.mjs`);
  return { id, at, label: id === 'main' ? m.label : `${m.label} · seed ${m.seed}`, names: m.origins.map(NAME).join(' + '), poly: m.poly, center: m.center, pxPerM: m.pxPerM,
    url: 'data:image/png;base64,' + fs.readFileSync(path.join(IW, m.file)).toString('base64') };
});
const hz = await page.evaluate(({ tl, meta, islands }) => window.setData(tl, meta, islands), { tl: TIMELINE, meta, islands });
log('archipelago', JSON.stringify(hz));
await page.evaluate(() => document.fonts.ready);
const times = stills ?? Array.from({ length: Math.round(TIMELINE.duration * TIMELINE.fps) }, (_, i) => i / TIMELINE.fps);
for (const [i, t] of times.entries()) {
  const url = await page.evaluate(t => window.frame(t), t);
  fs.writeFileSync(path.join(out, stills ? `t${t.toFixed(2)}.png` : `${String(i).padStart(5, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  if (i % 150 === 0) log(`overlay ${i}/${times.length}`);
}
await browser.close();
log(`overlay frames -> ${out} (${times.length})`);
