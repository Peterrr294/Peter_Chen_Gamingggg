import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const mode = process.argv[2] ?? 'before'; const variant = mode === 'before' ? 'play-01a' : 'play-01b';
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const result = { task: 'PLAY-01B repeated seed switch', mode, testedAt: new Date().toISOString(), transitions: [] };
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await p.addInitScript(() => {
    window.__switchProfile = { frames: [], longTasks: [], tracking: false, last: 0 };
    new PerformanceObserver(l => { for (const e of l.getEntries()) if (window.__switchProfile.tracking) window.__switchProfile.longTasks.push({ at: e.startTime, ms: e.duration }); }).observe({ type: 'longtask' });
    const tick = t => { const s = window.__switchProfile; if (s.tracking && s.last) s.frames.push(t - s.last); s.last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  await p.goto(`http://127.0.0.1:4460/experiments/${variant}/index.html?discovery=0&animate=0`);
  const key = variant === 'play-01a' ? '__play' : '__playB';
  await p.waitForFunction(k => window[k]?.state.ready && !window[k].state.busy, key, { timeout: 180000 });
  for (const seed of [1009, 6202]) {
    await p.click('#settings summary'); await p.fill('#seed', String(seed));
    await p.evaluate(() => { Object.assign(window.__switchProfile, { frames: [], longTasks: [], tracking: true }); });
    const t = Date.now(); await p.click('#create');
    // Exercise camera navigation while real initialization runs.
    await p.mouse.move(600, 500); await p.mouse.down({ button: 'right' }); await p.mouse.move(660, 530, { steps: 12 }); await p.mouse.up({ button: 'right' });
    await p.waitForFunction(({ key, seed }) => window[key].state.config.worldSeed === seed && !window[key].state.busy, { key, seed }, { timeout: 180000 });
    const usableMs = Date.now() - t;
    await p.waitForFunction(k => window[k].settled(), key, { timeout: 60000 });
    const data = await p.evaluate(k => { const s = window.__switchProfile; s.tracking = false; const f = s.frames.slice().sort((a,b)=>a-b); return { frames: s.frames.length, p95: f[Math.floor(f.length*.95)], max: Math.max(...f), longTasks: s.longTasks, heap: performance.memory?.usedJSHeapSize ?? null, hash: window[k].state.hash, transition: window[k].metrics.transitions?.at(-1) ?? null }; }, key);
    result.transitions.push({ seed, usableMs, settledMs: Date.now() - t, ...data }); console.log(JSON.stringify(result.transitions.at(-1)));
  }
  if (mode === 'before') {
    await p.evaluate(() => __play.focus({ x: -4096, z: 512 }, 2400));
    await p.mouse.move(5, 950);
    await p.screenshot({ path: 'docs/assets/screenshots/procedural-mini-world/play-01b-switch-before.png' });
  }
} finally { await browser.close(); }
await writeFile(`experiments/play-01b/evidence/switch-${mode}.json`, JSON.stringify(result, null, 2));
