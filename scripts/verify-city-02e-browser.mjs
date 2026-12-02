// CITY-02E browser verification and captures A-I (dev server on 4470). Run with the bundled Node:
//   .tools/node-v24.19.0-win-x64/node.exe scripts/verify-city-02e-browser.mjs
import { chromium } from 'playwright-core';
import { writeFile, mkdir } from 'node:fs/promises';
import { StudioWorld } from '../experiments/city-02e/StudioWorld.js';

const BASE = process.env.CITY02E_BASE ?? 'http://127.0.0.1:4470'; const SHOTS = 'docs/assets/screenshots/procedural-mini-world';
const out = { task: 'CITY-02E browser verification', testedAt: new Date().toISOString(), base: BASE, checks: [], performance: {}, captures: [], errors: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1500)); };
const stats = a => { const s = [...a].sort((x, y) => x - y); const q = p => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : null; return { n: s.length, p50: q(.5), p95: q(.95), max: s.length ? +s.at(-1).toFixed(2) : null }; };
const M = 'manhattanGrid', V = 'veniceWaterNetwork';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
const p = await ctx.newPage(); p.on('pageerror', e => out.errors.push(e.message)); p.on('console', e => { if (e.type() === 'error') out.errors.push(e.text()); });
const E = (f, a) => p.evaluate(f, a);
const settled = () => p.waitForFunction(() => __city02e.settled() && !__city02e.studio.fly, null, { timeout: 300000 });
const scr = w => E(w => __city02e.toScreen(w), w);
const info = () => E(() => ({ hash: __city02e.composer.info.hash ?? __city02e.state.hash, history: __city02e.composer.info.history.length, origins: __city02e.composer.origins.map(o => ({ id: o.id, dna: o.dna, cell: o.cell, founded: o.founded })), status: document.getElementById('status').textContent }));
const shot = async (file, meta, park = true) => { if (park) { await p.mouse.move(700, 996); await p.waitForTimeout(250); } await p.screenshot({ path: `${SHOTS}/${file}` }); out.captures.push({ file, seed: meta.seed ?? 6202, ...meta }); };
// drag a city card to a chunk; returns once the pointer rests over the chunk (button still down)
async function dragCard(dna, gx, gy, steps = 20) {
  const card = await p.locator(`.city-card[data-dna="${dna}"]`).boundingBox(); const to = await scr({ x: gx * 1024 + 180, z: gy * 1024 - 140 });
  const s = { x: card.x + 40, y: card.y + 40 }; await p.mouse.move(s.x, s.y); await p.mouse.down();
  for (let i = 1; i <= steps; i++) await p.mouse.move(s.x + (to.x - s.x) * i / steps, s.y + (to.y - s.y) * i / steps);
}
const ghost = (dna, gx, gy) => E(([d, x, y]) => { const g = __city02e.ghostFor(d, x, y); return { kind: g.kind, counts: g.result?.counts ?? null, ok: g.result?.ok ?? null, reasons: g.result?.reasons ?? null, signatures: g.result?.signatures ?? null }; }, [dna, gx, gy]);
const waitGhost = (dna, gx, gy, kinds = ['verified', 'refused']) => p.waitForFunction(([d, x, y, k]) => k.includes(__city02e.ghostFor(d, x, y).kind), [dna, gx, gy, kinds], { timeout: 120000 });

try {
  for (let i = 0; i < 30; i++) { try { await p.goto(`${BASE}/experiments/city-02e/index.html`); break; } catch { await p.waitForTimeout(1000); } }
  await p.waitForFunction(() => window.__city02e?.composer.info && __city02e.studio.cards.length === 2, null, { timeout: 90000 }); await settled();
  // ---------- A. city card library ----------
  const cards = await E(() => [...document.querySelectorAll('.city-card')].map(el => ({ dna: el.dataset.dna, text: el.innerText.replace(/\s+/g, ' '), thumb: (() => { const c = el.querySelector('canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const set = new Set(); for (let i = 0; i < d.length; i += 16) set.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); return set.size; })() })));
  check('card-library', 'the card library is data-driven: two cards (Manhattan "Orthogonal Grid DNA", Venice "Canal & Fine-Grained Fabric DNA"), each with a thumbnail drawn from real generated geometry (many distinct colours, not an icon)', cards.length === 2 && /Orthogonal Grid DNA/.test(cards[0].text) && /Canal & Fine-Grained Fabric DNA/.test(cards[1].text) && cards.every(c => c.thumb > 20), cards);
  await shot('city-02e-a-card-library-after.png', { state: 'A. empty Seed 6202 world: City library with real-geometry thumbnails, minimap (upper right) with capacity readouts, compass left of the minimap' });
  // layout: compass does not overlap the minimap, sidebar hierarchy
  const layout = await E(() => { const mb = document.getElementById('minimapBox').getBoundingClientRect(); const cv = document.querySelector('canvas#map, #map, canvas').getBoundingClientRect(); const compassRight = cv.left + __city02e.view.w - 252 + 24; const order = [...document.querySelectorAll('#composer h2, #composer details summary')].map(e => e.textContent.trim()); const sf = document.getElementById('seedForm'); const sr = sf.getBoundingClientRect(), cr = document.getElementById('composer').getBoundingClientRect(); return { minimapLeft: mb.left, compassRight, order, stats: document.getElementById('miniStats').textContent, seedForm: { position: getComputedStyle(sf).position, top: Math.round(sr.top - cr.top) } }; });
  check('layout', 'the seed form sits at the top of the sidebar in normal flow; the compass ends left of the minimap (no overlap); the sidebar reads City library, City origins, History and debug; the minimap reports 16 x 16 chunks, origins 0/4 and 2 DNA types', layout.seedForm.position === 'static' && layout.seedForm.top < 40 && layout.compassRight < layout.minimapLeft && layout.order.join('|') === 'City library|City origins|History and debug' && /16 × 16 chunks/.test(layout.stats) && /origins 0\/4/.test(layout.stats) && /2 DNA types/.test(layout.stats), layout);

  // ---------- B/C/D. card drag, approximate ghost, authoritative ghost; frame timing during drag ----------
  await E(() => { window.__frames = []; let last = performance.now(); const f = t => { window.__frames.push(t - last); last = t; if (window.__frames.length < 4000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await dragCard(M, -5, 2); await p.waitForTimeout(60);
  const g0 = await ghost(M, -5, 2); await shot('city-02e-b-drag-approximate-after.png', { state: 'B/C. dragging the Manhattan card over chunk (-5, 2): approximate ghost (the card\'s real example geometry at 48 % opacity) shown instantly', ghost: g0.kind }, false);
  let t = Date.now(); await waitGhost(M, -5, 2); out.performance.authoritativePreviewMs = Date.now() - t;
  const gv = await ghost(M, -5, 2); await shot('city-02e-d-ghost-verified-after.png', { state: 'D. same drag after the worker preview: authoritative ghost of the real founding (terrain event + core chunk)', counts: gv.counts }, false);
  check('ghost-approximate-then-verified', 'while dragging, the ghost is approximate immediately and becomes "verified" (authoritative worker preview of the founding) without releasing the pointer', g0.kind === 'approximate' && gv.kind === 'verified' && gv.counts?.buildings > 100, { g0, gv: { kind: gv.kind, counts: gv.counts } });
  await p.mouse.up(); await p.waitForFunction(() => __city02e.composer.origins.length === 1, null, { timeout: 60000 }); await settled();
  await p.waitForFunction(() => !__city02e.studio.fly, null, { timeout: 10000 }); // the page flies to the new origin; frame both origin sites again for the next drags
  await E(() => __city02e.focus({ x: -2560, z: -1024 }, 9000)); await p.waitForTimeout(300);
  let I = await info(); check('drag-plant', 'releasing the card over the map plants origin-1 Manhattan exactly in chunk (-5, 2)', I.origins[0]?.dna === M && I.origins[0].cell.gx === -5 && I.origins[0].cell.gy === 2, I);
  // drag cancel with Escape
  await dragCard(V, -1, -2); await p.keyboard.press('Escape'); await p.mouse.up(); await p.waitForTimeout(600);
  I = await info(); check('drag-cancel', 'Escape during a card drag cancels the placement: nothing is planted', I.origins.length === 1 && /cancelled/i.test(I.status), I);
  // stale previews: sweep across many chunks; only the resting chunk is previewed
  const seq0 = await E(() => __city02e.studio.preview.seq);
  const card = await p.locator(`.city-card[data-dna="${V}"]`).boundingBox(); await p.mouse.move(card.x + 40, card.y + 40); await p.mouse.down();
  for (let k = 0; k <= 30; k++) { const q = await scr({ x: (-3 + k * 0.12) * 1024, z: (-6 + k * 0.15) * 1024 }); await p.mouse.move(q.x, q.y); await p.waitForTimeout(25); }
  // E. invalid placement: rest inside Manhattan's 5 x 5 exclusion
  let q = await scr({ x: -4 * 1024 + 150, z: 1 * 1024 - 150 }); await p.mouse.move(q.x, q.y, { steps: 4 }); await p.waitForTimeout(900);
  const invalid = await E(() => ({ status: document.getElementById('hint')?.textContent, validity: [...__city02e.composer.validity.entries()].filter(([k]) => k.includes('-4,1')).map(([, v]) => v) }));
  await shot('city-02e-e-ghost-invalid-debug.png', { state: 'E. Venice card held over chunk (-4, 1) inside Manhattan\'s 5 x 5 exclusion: red-tinted ghost, forbidden chunks shaded, reason shown' }, false);
  check('ghost-invalid', 'a card held inside the 5 x 5 exclusion shows a refused placement with the grid reason (forbidden chunks tinted)', invalid.validity.some(v => v.ok === false && /5 x 5/.test(v.reasons.join(' '))), invalid);
  q = await scr({ x: 0 * 1024 + 150, z: -1 * 1024 - 150 }); await p.mouse.move(q.x, q.y, { steps: 6 }); await waitGhost(V, 0, -1);
  const seq1 = await E(() => __city02e.studio.preview.seq); const cacheN = await E(() => __city02e.studio.preview.cache.size);
  check('stale-preview-discard', 'sweeping across ~30 chunks sends only a few worker previews (debounce + latest-wins) and the preview cache stays bounded (<= 12)', seq1 - seq0 <= 6 && cacheN <= 12, { sent: seq1 - seq0, cacheN });
  const gV = await ghost(V, 0, -1);
  await p.mouse.up(); await p.waitForFunction(() => __city02e.composer.origins.length === 2, null, { timeout: 60000 }); await settled();
  // relocation of an unfounded origin (drag the marker)
  let a = await scr({ x: 0, z: -1024 }), b = await scr({ x: 1024, z: -1024 }); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); await p.waitForTimeout(400); await p.mouse.up();
  await p.waitForFunction(() => __city02e.composer.origins[1]?.cell.gx === 1, null, { timeout: 60000 }).catch(() => {}); await settled();
  const moved = await info();
  a = await scr({ x: 1024, z: -1024 }); b = await scr({ x: 0, z: -1024 }); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(a.x + (b.x - a.x) * i / 12, a.y + (b.y - a.y) * i / 12); await p.waitForTimeout(400); await p.mouse.up();
  await p.waitForFunction(() => __city02e.composer.origins[1]?.cell.gx === 0, null, { timeout: 60000 }).catch(() => {}); await settled(); I = await info();
  check('relocate', 'an unfounded origin is relocated by dragging its marker (same id), and back', moved.origins[1]?.id === 'origin-2' && moved.origins[1].cell.gx === 1 && I.origins[1].cell.gx === 0 && I.origins[1].cell.gy === -1, { moved: moved.origins[1], back: I.origins[1] });

  // ---------- F. found both; the founded city matches its verified preview ----------
  const founded = []; let gVfinal = null;
  for (const id of ['origin-1', 'origin-2']) { if (id === 'origin-2') { await E(() => __city02e.requestPreview('veniceWaterNetwork', 0, -1)); await waitGhost(V, 0, -1); gVfinal = await ghost(V, 0, -1); } t = Date.now(); const r = await E(id => __city02e.act({ kind: 'found', originId: id }, 'found').then(r => ({ accepted: r?.accepted, detail: r?.event?.detail ? { buildings: r.event.detail.buildings, streets: r.event.detail.streets, signatures: r.event.detail.signatures } : null })), id); await settled(); founded.push({ id, ms: Date.now() - t, ...r }); }
  out.performance.foundMs = founded.map(f => f.ms);
  const exp = await E(() => __city02e.exportWorld()); const replayW = StudioWorld.replay(exp); const fr = replayW.foundingRecords;
  // compare within one runtime: the ghost (Chrome preview worker) against the founding record of the Chrome world worker
  const same = (x, y) => Boolean(x && y) && JSON.stringify(x) === JSON.stringify(y); const diff = (x, y) => Object.keys(x ?? {}).filter(k => x[k] !== y?.[k]);
  const bw = founded.map(f => f.detail?.signatures ?? null);
  out.previewContext = { browserFounding: bw, manhattanDragGhost: same(gv.signatures, bw[0]), veniceDragGhost: same(gV.signatures, bw[1]), veniceGhostAfterManhattan: same(gVfinal?.signatures, bw[1]), nodeReplayVsBrowser: [diff(bw[0], fr[0]?.signatures), diff(bw[1], fr[1]?.signatures)] };
  check('founded-matches-preview', 'in the browser, each founded city has exactly the six signatures of the verified ghost shown before it was founded (Manhattan: its drag ghost; Venice: its drag ghost and the ghost recomputed after Manhattan was founded)', founded.every(f => f.accepted) && out.previewContext.manhattanDragGhost && out.previewContext.veniceDragGhost && out.previewContext.veniceGhostAfterManhattan, out.previewContext);
  await E(() => __city02e.focus({ x: -5 * 1024, z: 2 * 1024 }, 1400)); await p.waitForTimeout(800); await shot('city-02e-f-founded-after.png', { state: 'F. Manhattan founded at (-5, 2): roads, parcels and buildings identical (signatures) to the verified ghost', signatures: fr[0].signatures });

  // ---------- Plant / Grow separation ----------
  const before = await info(); await E(() => __city02e.setMode('world')); q = await scr({ x: 4 * 1024, z: 6 * 1024 }); await p.mouse.click(q.x, q.y); await p.waitForTimeout(800); await settled();
  const afterClick = await info(); check('plant-grow-separation', 'in Grow mode a click on an empty chunk plants nothing and grows nothing', afterClick.origins.length === before.origins.length && afterClick.history === before.history, { before: before.history, after: afterClick.history });

  // ---------- H. growth inside Venice's own exclusion ----------
  await E(() => __city02e.select('veniceWaterNetwork')); await settled();
  const vc = await E(() => __city02e.candidateList().find(c => Math.max(Math.abs(c.gx - 0), Math.abs(c.gy + 1)) <= 2));
  await E(() => __city02e.overview()); await p.waitForTimeout(700); await E(c => __city02e.focus({ x: c.gx * 1024, z: c.gy * 1024 }, 4200), vc); await p.waitForTimeout(300);
  q = await scr({ x: vc.gx * 1024, z: vc.gy * 1024 }); const hBefore = (await info()).history; await p.mouse.click(q.x, q.y); await p.waitForFunction(h => __city02e.composer.info.history.length > h || /refused|failed|unavailable/i.test(document.getElementById('status').textContent), hBefore, { timeout: 300000 }); await settled();
  I = await info(); check('grow-own-exclusion', "Venice grows into a frontier chunk inside its own 5 x 5 placement exclusion (growth is not blocked by placement rules)", I.history === hBefore + 1, { candidate: vc, status: I.status });
  await shot('city-02e-h-growth-after.png', { state: `H. Venice grown into chunk (${vc.gx}, ${vc.gy}) inside its own placement exclusion; the next frontier candidates are shown`, chunk: vc });

  // ---------- I. failure and retry ----------
  await E(() => __city02e.select('manhattanGrid')); await settled();
  const mc = await E(() => __city02e.candidateList().find(c => c.preferred) ?? __city02e.candidateList()[0]);
  await E(c => __city02e.focus({ x: c.gx * 1024, z: c.gy * 1024 }, 4200), mc); await p.waitForTimeout(300);
  const pre = await info(); await E(() => __city02e.rpc('injectFault'));
  q = await scr({ x: mc.gx * 1024, z: mc.gy * 1024 }); await p.mouse.click(q.x, q.y); await p.waitForFunction(() => /Growth failed/.test(document.getElementById('status').textContent), null, { timeout: 300000 }); await settled();
  const failed = await info(); const diag = await E(() => { const d = document.querySelector('#composer details'); d.open = true; document.getElementById('diagnostics').scrollIntoView({ block: 'start' }); return document.getElementById('diagnostics').textContent; });
  await shot('city-02e-i-retry-debug.png', { state: 'I. a generator exception (labelled test fault: RangeError "Invalid array length") during Manhattan growth: concise message, world preserved, full diagnostics in History and debug', chunk: mc });
  check('failure-preserves-world', 'a generator exception in the worker shows "Growth failed. Existing world preserved." with the full exception (message, stack, chunk, stage, world hash) only in the debug view; hash and history are unchanged', failed.hash === pre.hash && failed.history === pre.history && /Growth failed\. Existing world preserved/.test(failed.status) && /Invalid array length/.test(diag) && /stack/.test(diag) && /worldHash/.test(diag), { status: failed.status, diag: diag.slice(0, 400) });
  await p.mouse.click(q.x, q.y); await p.waitForFunction(h => __city02e.composer.info.history.length > h || /refused|failed|unavailable/i.test(document.getElementById('status').textContent), pre.history, { timeout: 300000 }); await settled();
  I = await info(); check('retry', 'clicking the same candidate again grows it successfully (no stuck state, no automatic retry loop)', I.history === pre.history + 1, { status: I.status });

  // ---------- G. minimap ----------
  await E(() => __city02e.overview()); await p.waitForTimeout(900); await settled();
  const mm = await E(() => { const m = __city02e.miniMapping(); const o = __city02e.composer.origins[0]; const [px, py] = m.toPx(o.x, o.z); const back = m.toWorld(px, py); return { px, py, err: Math.hypot(back.x - o.x, back.z - o.z), stats: document.getElementById('miniStats').textContent, o: { x: o.x, z: o.z } }; });
  await E(() => __city02e.focus({ x: -2560, z: 0 }, 7000)); await p.waitForTimeout(400);
  await shot('city-02e-g-minimap-after.png', { state: 'G. world overview: minimap (16 x 16 chunks) with both origins, generated chunks by DNA, candidates and the camera viewport; capacity readouts below it' });
  const box = await p.locator('#minimap').boundingBox(); await p.mouse.click(box.x + mm.px * box.width / 192, box.y + mm.py * box.height / 192); await p.waitForTimeout(300);
  const centre = await E(() => { const v = __city02e.view; return { x: v.ox + v.w / v.s / 2, z: v.oz + v.h / v.s / 2 }; });
  check('minimap', 'minimap mapping is exact (world -> minimap -> world error < 1 m), a click on an origin in the minimap centres the camera on it (< 1 chunk), and the readouts report generated chunks and origins 2/4', mm.err < 1 && Math.hypot(centre.x - mm.o.x, centre.z - mm.o.z) < 1024 && /origins 2\/4/.test(mm.stats) && /generated [1-9]\d*\/256/.test(mm.stats), { mm, centre });
  // encounter state is exposed
  const enc = await E(() => __city02e.composer.info.encounterStatus); check('encounter-status', 'the page receives encounter states from the worker and never reports FUSED', Array.isArray(enc) && enc.length === 1 && enc[0].state !== 'FUSED' && enc[0].flags.fused === false, enc);

  // ---------- undo and replay ----------
  const last = await info(); const ex = await E(() => __city02e.exportWorld());
  await p.locator('#undo').click(); await p.waitForFunction(h => __city02e.composer.info.history.length === h - 1, last.history, { timeout: 300000 }); await settled();
  const un = await info(); const R = StudioWorld.replay(ex);
  check('undo-replay', 'Undo restores the previous world (hash of the previous event) and the exported browser world replays in Node to the identical hash', un.hash === ex.history.at(-2).resultHash && R.stateHash() === ex.resultHash, { undo: un.hash, expected: ex.history.at(-2).resultHash, replay: R.stateHash(), exported: ex.resultHash });
  out.history = ex;

  // ---------- seed reset ----------
  const locked = await E(() => document.getElementById('seed').disabled && document.getElementById('loadSeed').disabled);
  const frames = await E(() => window.__frames); out.performance.frames = stats(frames); out.performance.previewTimings = await E(() => ({ approx: __city02e.studio.preview.timings.approxMs.slice(-200), auth: __city02e.studio.preview.timings.authoritativeMs }));
  out.performance.minimapMs = stats(await E(() => __city02e.studio.timings.minimapMs));
  await p.goto(`${BASE}/experiments/city-02e/index.html?seed=1009`); await p.waitForFunction(() => __city02e?.composer.info && __city02e.studio.cards.length === 2, null, { timeout: 90000 }); await settled();
  await E(() => __city02e.requestPreview('manhattanGrid', -5, 2)); const k1009 = await E(() => __city02e.studio.preview.latestKey);
  const g1009 = await ghost(M, -5, 2); const st = await E(() => document.getElementById('miniStats').textContent);
  check('seed-reset', 'the World Seed cannot be changed while origins exist (no silent loss of a world); a new seed opens an empty world (0 origins, generated 0/256) whose preview keys carry the new seed, so no old ghost can be shown', locked && g1009.kind === 'approximate' && /^1009\|/.test(k1009) && /generated 0\/256/.test(st) && /origins 0\/4/.test(st), { locked, g1009: g1009.kind, k1009, st });

  out.performance.approxGhostMs = stats(out.performance.previewTimings.approx); out.performance.authoritativeMs = stats(out.performance.previewTimings.auth); delete out.performance.previewTimings;
  check('responsiveness', 'the approximate ghost draws in under 16 ms (p95) and the minimap redraw stays under 8 ms (p95)', out.performance.approxGhostMs.p95 < 16 && out.performance.minimapMs.p95 < 8, out.performance);
} catch (e) { out.errors.push(`script: ${e.stack}`); console.log(e); }
check('no-errors', 'no page errors during the run', out.errors.length === 0, out.errors);
await mkdir('experiments/city-02e/evidence', { recursive: true });
await writeFile('experiments/city-02e/evidence/browser-verification.json', JSON.stringify({ ...out, history: undefined }, null, 2));
if (out.history) await writeFile('experiments/city-02e/evidence/browser-history.json', JSON.stringify(out.history, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify(out.performance));
await browser.close(); if (out.checks.some(c => !c.pass)) process.exitCode = 1;
