// REBOOT-01-K1 (Round 10): bridge abutment side-street entry test, waterfront bank close-up, and an expanded ~1750 m
// Corridor Expand border crossover showcase in Chrome.
// Page 1 rebuilds the J1 bridge world (Chicago + Venice + Kyoto) and walks (W key, steered) from an angled side street onto a
// bridge deck, then frames a low waterfront bank. Page 2 founds Chicago + Kyoto ~1.79 km apart, sets Directive = Corridor
// Expand and clicks Grow Wave (+8) (anchor on the border frontier, as in H2) until roads of both dominant DNAs share a real
// street junction (degree >= 3) and Class 10 Chicago x Kyoto crossover lots exist.
// Writes only experiments/reboot-01/evidence/browser-k1-showcase.json and two screenshots; never rewrites browser-world-*.json.
// Usage: node scripts/capture-reboot-01-k1.mjs [port=4488] [seed=6202]   (temporary Vite server; never touches port 4480)
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { World } from '../experiments/reboot-01/core/world.js';
import { influenceAt } from '../experiments/reboot-01/core/plan.js';

const port = Number(process.argv[2] ?? 4488); assert.notEqual(port, 4480); const seed = Number(process.argv[3] ?? 6202);
const shots = 'docs/assets/screenshots/procedural-mini-world'; const EV = 'experiments/reboot-01/evidence';
const BRIDGE_WORLD = { dnas: ['chicago', 'venice', 'kyoto'], cells: [[3, 2], [3, 6], [8, 4]], waves: 6 }; // J1: 3 river bridges on 6202
// Node probe (seed 6202, Corridor Expand, border anchor): Chicago (2,1) + Kyoto (9,1) are 1792 m apart; blocks of both
// dominant DNAs first share street junctions at wave 6.
const CROSS_WORLD = { dnas: ['chicago', 'kyoto'], cells: [[2, 1], [9, 1]], maxWaves: 20 };
const server = await createServer({ server: { host: '127.0.0.1', port, strictPort: true, open: false } });
let browser; const report = { task: 'REBOOT-01-K1 bridge abutment entry + waterfront close-up + expanded Corridor Expand crossover', testedAt: new Date().toISOString(), port, seed };

async function openWorld(dnas, cells) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }); page.setDefaultTimeout(90000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /webgl|shader|invalid_(operation|value|enum)|context lost/i.test(m.text()))) errors.push(m.text()); });
  const E = (fn, a) => page.evaluate(fn, a); const idle = () => page.waitForFunction(() => __reboot.idle());
  await page.goto(`http://127.0.0.1:${port}/experiments/reboot-01/index.html?seed=${seed}`); await page.waitForFunction(() => window.__reboot?.S?.ready);
  for (const [ci, dna] of dnas.entries()) { // card drag + double-click, exactly like the J1 / H2 flows
    const cell = await E(([dna, w]) => __reboot.validCells(dna).find(c => c.gx === w[0] && c.gy === w[1]) ?? null, [dna, cells[ci]]); assert.ok(cell, `valid cell for ${dna}`);
    await E(c => __reboot.view.setOrbit({ target: c, yaw: 0, pitch: -89.5 * Math.PI / 180, dist: 2800 }), cell); await page.waitForTimeout(100);
    const card = page.locator(`.card[data-dna="${dna}"]`); await card.scrollIntoViewIfNeeded(); const b = await card.boundingBox(); const t = await E(c => __reboot.worldToScreen(c.x, c.z), cell);
    await page.mouse.move(b.x + b.width / 2, b.y + Math.min(60, b.height / 2)); await page.mouse.down(); await page.mouse.move(t.x, t.y, { steps: 20 });
    await page.waitForFunction(id => __reboot.S.ghosts.get(id)?.ok, dna); await page.mouse.up(); await page.mouse.dblclick(t.x, t.y);
    await page.waitForFunction(id => __reboot.S.origins.some(o => o.dna === id), dna); await idle();
  }
  return { page, errors, E, idle };
}
const settle = async (page, E) => { await page.mouse.move(1595, 995); await page.waitForFunction(() => __reboot.S.visible === __reboot.S.counts.committed); await page.waitForTimeout(2500); void E; };
async function replayCheck(E) { const exp = await E(async () => (await __reboot.exportWorld()).data); const w = World.replay(exp); assert.equal(w.stateHash(), exp.hash, 'Node replay hash'); return { exp, w }; }
const gl = E => E(() => { const g = __reboot.view.renderer.getContext(); return { renderer: __reboot.view.rendererName(), error: g.getError(), lost: g.isContextLost() }; });

try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });

  // ---------------- page 1: bridge world ----------------
  {
    const { page, errors, E, idle } = await openWorld(BRIDGE_WORLD.dnas, BRIDGE_WORLD.cells);
    for (let i = 0; i < BRIDGE_WORLD.waves; i++) { await page.locator('#wave').click(); await idle(); }
    await settle(page, E); const { exp } = await replayCheck(E);
    const r1 = report.bridgeWorld = { dnas: BRIDGE_WORLD.dnas, cells: BRIDGE_WORLD.cells, waves: BRIDGE_WORLD.waves, directive: 'balanced', events: exp.events.length, hash: exp.hash, committed: await E(() => __reboot.S.blocks.length), bridges: await E(() => __reboot.S.bridges.length) };

    // (a) side street meeting a bridge end at an angle: pick the bridge end E (deck over water) with the most angled street
    const pick = await E(() => { const S = __reboot.S, g = __reboot.groundAt; let best = null;
      for (const l of S.bridges) { const L = Math.hypot(l[2] - l[0], l[3] - l[1]); if (L < 6) continue; const wet = Math.min(...[0.25, 0.5, 0.75].map(t => g(l[0] + (l[2] - l[0]) * t, l[1] + (l[3] - l[1]) * t))); if (wet >= 0) continue;
        for (const end of [0, 1]) { const ex = end ? l[2] : l[0], ez = end ? l[3] : l[1]; const ux = ((end ? l[0] : l[2]) - ex) / L, uz = ((end ? l[1] : l[3]) - ez) / L; // u points from E into the deck
          for (const r of S.roadLines) { if (r[4] === 5 || r[4] === 7) continue; let ox, oz;
            if (Math.hypot(r[0] - ex, r[1] - ez) < 1.5) { ox = r[2]; oz = r[3]; } else if (Math.hypot(r[2] - ex, r[3] - ez) < 1.5) { ox = r[0]; oz = r[1]; } else continue;
            const vl = Math.hypot(ox - ex, oz - ez); if (vl < 8) continue; const vx = (ox - ex) / vl, vz = (oz - ez) / vl; const ang = Math.acos(Math.max(-1, Math.min(1, -(vx * ux + vz * uz)))) * 180 / Math.PI; // 0 = straight continuation
            if (ang < 20 || ang > 115) continue; const sc = Math.min(ang, 90) - wet * 5; if (best && sc <= best.sc) continue; const wetS = [0.25, 0.35, 0.5, 0.65, 0.75].map(t => t * L).reduce((p, q) => (g(ex + ux * q, ez + uz * q) < g(ex + ux * p, ez + uz * p) ? q : p)); best = { sc, l: l.slice(0, 6), L, E: [ex, ez], u: [ux, uz], v: [vx, vz], ang, sideLen: vl, sideClass: r[4], wetS }; } } }
      return best; });
    assert.ok(pick, 'no bridge end with an angled side street');
    // the legacy J1 rule (deck capsule only, no apron) vs the K1 rule along the steered path, every 0.25 m
    const P1 = [pick.E[0] + pick.v[0] * 3, pick.E[1] + pick.v[1] * 3], start = [pick.E[0] + pick.v[0] * 16, pick.E[1] + pick.v[1] * 16], D = [pick.E[0] + pick.u[0] * (pick.L - 2), pick.E[1] + pick.u[1] * (pick.L - 2)]; // across the whole span, 2 m short of the far abutment
    const geo = await E(([pts]) => { const S = __reboot.S, g = __reboot.groundAt; const legacy = (x, z) => S.bridges.some(l => { const dx = l[2] - l[0], dz = l[3] - l[1], L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - l[0]) * dx + (z - l[1]) * dz) / L2)); return Math.hypot(x - l[0] - dx * t, z - l[1] - dz * t) <= (l[5] ?? 8) / 2 - 0.4; });
      const legacySurf = (x, z) => legacy(x, z) ? Math.max(g(x, z), 2.6) + 0.34 : Math.max(g(x, z), 0); let n = 0, legacyWet = 0, newWet = 0, maxStep = 0, legacyMaxStep = 0, prev = null, prevL = null;
      for (let s = 0; s + 1 < pts.length; s++) { const [ax, az] = pts[s], [bx, bz] = pts[s + 1]; const m = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
        for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m; n++; if (g(x, z) < -0.2 && !legacy(x, z)) legacyWet++; if (g(x, z) < -0.2 && __reboot.bridgeSurfaceAt(x, z) == null) newWet++;
          const y = __reboot.walkSurfaceAt(x, z), yl = legacySurf(x, z); if (prev != null) maxStep = Math.max(maxStep, Math.abs(y - prev)); if (prevL != null) legacyMaxStep = Math.max(legacyMaxStep, Math.abs(yl - prevL)); prev = y; prevL = yl; } }
      return { points: n, legacyWaterBlocks: legacyWet, k1WaterBlocks: newWet, k1MaxSurfaceStepPer025m: +maxStep.toFixed(3), legacyMaxSurfaceStepPer025m: +legacyMaxStep.toFixed(3) }; }, [[start, P1, D]]);
    // every street (any angle) meeting every land bridge end: path E+16v -> E+3v -> deck 0.5 L, legacy J1 rule vs K1
    r1.allEntries = await E(() => { const S = __reboot.S, g = __reboot.groundAt; const legacy = (x, z) => S.bridges.some(l => { const dx = l[2] - l[0], dz = l[3] - l[1], L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - l[0]) * dx + (z - l[1]) * dz) / L2)); return Math.hypot(x - l[0] - dx * t, z - l[1] - dz * t) <= (l[5] ?? 8) / 2 - 0.4; });
      const legacySurf = (x, z) => (legacy(x, z) ? Math.max(g(x, z), 2.6) + 0.34 : Math.max(g(x, z), 0)); const out = { entries: 0, legacyBlockedEntries: 0, k1BlockedEntries: 0, legacyWaterPoints: 0, k1WaterPoints: 0, legacyMaxStepPer025m: 0, k1MaxStepPer025m: 0, angles: [] };
      for (const l of S.bridges) { const L = Math.hypot(l[2] - l[0], l[3] - l[1]); if (L < 6) continue;
        for (const end of [0, 1]) { const ex = end ? l[2] : l[0], ez = end ? l[3] : l[1]; if (g(ex, ez) < 0) continue; const ux = ((end ? l[0] : l[2]) - ex) / L, uz = ((end ? l[1] : l[3]) - ez) / L;
          for (const r of S.roadLines) { if (r[4] === 5 || r[4] === 7) continue; let ox, oz; if (Math.hypot(r[0] - ex, r[1] - ez) < 1.5) { ox = r[2]; oz = r[3]; } else if (Math.hypot(r[2] - ex, r[3] - ez) < 1.5) { ox = r[0]; oz = r[1]; } else continue;
            const vl = Math.hypot(ox - ex, oz - ez); if (vl < 4) continue; const vx = (ox - ex) / vl, vz = (oz - ez) / vl; const ang = Math.acos(Math.max(-1, Math.min(1, -(vx * ux + vz * uz)))) * 180 / Math.PI;
            const pts = [[ex + vx * Math.min(16, vl), ez + vz * Math.min(16, vl)], [ex + vx * 3, ez + vz * 3], [ex + ux * L * 0.5, ez + uz * L * 0.5]]; let lw = 0, kw = 0, pl = null, pk = null;
            for (let s = 0; s < 2; s++) { const [ax, az] = pts[s], [bx, bz] = pts[s + 1]; const m = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25);
              for (let k = 0; k <= m; k++) { const x = ax + (bx - ax) * k / m, z = az + (bz - az) * k / m; const wet = g(x, z) < -0.2; if (wet && !legacy(x, z)) lw++; if (wet && __reboot.bridgeSurfaceAt(x, z) == null) kw++;
                const yl = legacySurf(x, z), yk = __reboot.walkSurfaceAt(x, z); if (pl != null) out.legacyMaxStepPer025m = Math.max(out.legacyMaxStepPer025m, Math.abs(yl - pl)); if (pk != null) out.k1MaxStepPer025m = Math.max(out.k1MaxStepPer025m, Math.abs(yk - pk)); pl = yl; pk = yk; } }
            out.entries++; out.angles.push(Math.round(ang)); out.legacyWaterPoints += lw; out.k1WaterPoints += kw; if (lw) out.legacyBlockedEntries++; if (kw) out.k1BlockedEntries++; } } }
      out.legacyMaxStepPer025m = +out.legacyMaxStepPer025m.toFixed(3); out.k1MaxStepPer025m = +out.k1MaxStepPer025m.toFixed(3); return out; });
    // live steered walk in Explore: hold W, re-aim at the current waypoint every sample
    await E(([x, z]) => __reboot.view.setOrbit({ target: { x, z }, yaw: 0, pitch: -0.6, dist: 200 }), pick.E); await page.waitForTimeout(300);
    await E(() => __reboot.setView('explore', true)); await page.waitForFunction(() => __reboot.view.mode === 'explore' && __reboot.view.tween == null);
    await E(([s]) => { const v = __reboot.view; v.walk.vel[0] = v.walk.vel[1] = 0; v.pose = { ...v.pose, x: s[0], z: s[1], y: __reboot.walkSurfaceAt(s[0], s[1]) + 1.7, yaw: 0, pitch: 0.04 }; v.tween = null; v.applyPose(); }, [start]);
    await page.mouse.click(800, 500); await page.waitForTimeout(200);
    const aim = wp => E(w => { const v = __reboot.view; v.pose.yaw = Math.atan2(w[0] - v.pose.x, -(w[1] - v.pose.z)); v.applyPose(); }, wp);
    const samples = []; let wi = 0; const wps = [P1, D]; await aim(wps[0]); await page.keyboard.down('KeyW');
    for (let i = 0; i < 120 && wi < wps.length; i++) { await page.waitForTimeout(80);
      const s = await E(() => { const p = __reboot.view.pose; return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(3), ground: +__reboot.groundAt(p.x, p.z).toFixed(2), surf: +__reboot.walkSurfaceAt(p.x, p.z).toFixed(3), onBridge: __reboot.onBridge(p.x, p.z) }; }); samples.push(s);
      if (Math.hypot(s.x - wps[wi][0], s.z - wps[wi][1]) < 1.2) { wi++; if (wi < wps.length) await aim(wps[wi]); } }
    await page.keyboard.up('KeyW'); await page.waitForTimeout(300);
    // a snag = a sample (after the first 3 accelerating ones) that advanced < 0.15 m while W was held (cruise ~0.48 m / 80 ms)
    const snags = samples.slice(3).filter((s, i) => Math.hypot(s.x - samples[i + 2].x, s.z - samples[i + 2].z) < 0.15).length;
    const overWater = samples.filter(s => s.ground < 0); let maxDy = 0; for (let i = 1; i < samples.length; i++) maxDy = Math.max(maxDy, Math.abs(samples[i].y - samples[i - 1].y));
    r1.sideStreetEntry = { bridge: pick.l.map(v => +v.toFixed(1)), bridgeLenM: +pick.L.toFixed(1), end: pick.E.map(v => +v.toFixed(1)), sideStreetClass: pick.sideClass, sideStreetAngleDeg: +pick.ang.toFixed(1), start: start.map(v => +v.toFixed(1)), corner: P1.map(v => +v.toFixed(1)), deckTarget: D.map(v => +v.toFixed(1)), path: geo,
      samples: samples.length, reachedDeckTarget: wi >= wps.length, snags, overWater: overWater.length, minYOverWater: overWater.length ? Math.min(...overWater.map(s => s.y)) : null, maxPoseDyPerSample: +maxDy.toFixed(3), firstOnBridge: samples.find(s => s.onBridge) ?? null, last: samples.at(-1) };
    r1.sideStreetEntry.pass = r1.sideStreetEntry.reachedDeckTarget && snags === 0 && geo.k1WaterBlocks === 0 && overWater.length > 0 && overWater.every(s => s.y > 4);

    // (b) waterfront bank view: a bank point (dry > 0.2 m, water < 0 within 4 m, built street within 30 m, i.e. where blockMesh
    // drops a stone embankment with a pale coping) seen across the water from a visible reed cluster (>= 3 reeds within 25 m).
    // On seed 6202 visible reeds never share a dry shore with a built bank, and the closest such pairs are about 115 m apart
    // across the river, so the camera stands 7 m behind the reeds at 2.6 m eye height and looks at the bank (+0.3 rad).
    const shot = await E(() => { const S = __reboot.S, g = __reboot.groundAt; const { sites, idx } = __reboot.scatterVisible(); const reeds = idx.filter(i => sites[i * 10 + 3] === 2).map(i => [sites[i * 10], sites[i * 10 + 2]]);
      const lines = S.roadLines.filter(r => r[4] !== 7); const segD = (r, x, z) => { const dx = r[2] - r[0], dz = r[3] - r[1], L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - r[0]) * dx + (z - r[1]) * dz) / L2)); return Math.hypot(x - r[0] - dx * t, z - r[1] - dz * t); };
      const near = (x, z, R, f = () => true) => lines.some(r => f(r) && segD(r, x, z) < R); const dirs = [...Array(16)].map((_, m) => [Math.sin(m * Math.PI / 8), -Math.cos(m * Math.PI / 8)]);
      let best = null; const stats = { visibleReeds: reeds.length, clusters: 0, bankPoints: 0 };
      for (const [rx, rz] of reeds) { let n = 0; for (const [qx, qz] of reeds) if (Math.hypot(qx - rx, qz - rz) < 25) n++; if (n < 3) continue; stats.clusters++;
        for (const [fx, fz] of dirs) for (let d = 25; d <= 140; d += 5) { const x = rx + fx * d, z = rz + fz * d; if (g(x, z) <= 0.2) continue;
          if (!dirs.some(([ax, az]) => g(x + ax * 4, z + az * 4) < 0) || !near(x, z, 30)) continue;
          let wetRun = 0; for (let k = 1; k < 10; k++) if (g(rx + fx * d * k / 10, rz + fz * d * k / 10) < -0.2) wetRun++; if (wetRun < 3) continue; stats.bankPoints++;
          const canal = near(x, z, 60, r => r[4] === 5); const sc = n + (canal ? 10 : 0) - Math.abs(d - 40) / 10; if (!best || sc > best.sc) best = { sc, reed: [rx, rz], bank: [x, z], d, n, canal, cam: [rx - fx * 7, rz - fz * 7], look: [x, z] }; break; } }
      if (!best) return { stats }; best.stats = stats; return best; });
    assert.ok(shot.reed, `no reed + built-bank waterfront found: ${JSON.stringify(shot.stats)}`);
    const yaw = Math.atan2(shot.look[0] - shot.cam[0], -(shot.look[1] - shot.cam[1])) + 0.3;
    await E(([c, yaw]) => { const v = __reboot.view; v.pose = { ...v.pose, x: c[0], z: c[1], y: Math.max(__reboot.groundAt(c[0], c[1]), 0) + 2.6, yaw, pitch: -0.05 }; v.tween = null; v.applyPose(); }, [shot.cam, yaw]); await page.waitForTimeout(1800);
    await page.screenshot({ path: `${shots}/reboot-01-k1-waterfront-reeds-embankment.png` });
    r1.waterfront = { file: 'reboot-01-k1-waterfront-reeds-embankment.png', search: shot.stats, reedsWithin25m: shot.n, reed: shot.reed.map(v => +v.toFixed(1)), bank: shot.bank.map(v => +v.toFixed(1)), reedToBankM: shot.d, canalWithin60m: shot.canal, pose: await E(() => { const p = __reboot.view.pose; return { x: +p.x.toFixed(1), y: +p.y.toFixed(2), z: +p.z.toFixed(1), yaw: +p.yaw.toFixed(3), pitch: p.pitch }; }) };
    r1.scatter = await E(() => __reboot.scatter()); r1.gl = await gl(E); r1.errors = errors;
    await page.close(); assert.deepEqual(errors, [], 'page 1 console / page errors'); assert.ok(r1.sideStreetEntry.pass, `side-street entry: ${JSON.stringify({ ...r1.sideStreetEntry, firstOnBridge: undefined })}`);
  }

  // ---------------- page 2: expanded Corridor Expand crossover ----------------
  {
    const [A, B] = CROSS_WORLD.dnas; const { page, errors, E, idle } = await openWorld(CROSS_WORLD.dnas, CROSS_WORLD.cells);
    await page.locator('#directive').selectOption('corridor');
    // a physical meet: a road node shared by streets of an A-dominant block and a B-dominant block (dominance by block
    // centre), joined by >= 3 distinct segments. Roads come from re-running the exported events in Node (same hash).
    const meet = async () => { const data = await E(async () => (await __reboot.exportWorld()).data); const w = new World(data.seed); const roads = [];
      for (const e of data.events) { const r = e.kind === 'found' ? w.found(e.dna, e.gx, e.gy) : w.develop(e.x, e.z, { k: e.k, radius: e.radius, directive: e.directive, density: e.density }); assert.ok(r.accepted); roads.push(...r.roads); }
      assert.equal(w.stateHash(), data.hash); const dom = new Map([...w.committed.values()].map(b => [b.key, influenceAt(w.origins, b.cx, b.cz).dominantDna])); const N = new Map();
      for (const q of roads) { const id = `${Math.min(q.a, q.b)}-${Math.max(q.a, q.b)}`; for (const [n, x, z] of [[q.a, q.ax, q.az], [q.b, q.bx, q.bz]]) { let e = N.get(n); if (!e) N.set(n, (e = { x, z, segs: new Set(), d: new Set() })); e.segs.add(id); e.d.add(dom.get(q.block)); } }
      return [...N.values()].filter(e => e.segs.size >= 3 && e.d.has(A) && e.d.has(B)).map(e => ({ x: +e.x.toFixed(1), z: +e.z.toFixed(1), deg: e.segs.size })); };
    let junctions = [], waves = 0;
    for (; waves < CROSS_WORLD.maxWaves && !junctions.length; waves++) {
      await E(i => { const S = __reboot.S, o = S.origins, own = o[i % 2], other = o[1 - (i % 2)], d = (p, q) => Math.hypot(p.x - q.x, p.z - q.z); const mid = { x: (own.x + other.x) / 2, z: (own.z + other.z) / 2 }; // borderTarget (H2)
        let best = null; for (const b of S.frontier) { const p = { x: b.cx, z: b.cz }; if (d(p, own) > d(p, other) + 120) continue; if (!best || d(p, mid) < d({ x: best.cx, z: best.cz }, mid)) best = b; }
        S.macro.anchor = best ? { x: best.cx, z: best.cz } : mid; }, waves);
      await page.locator('#wave').click(); await idle(); junctions = await meet();
    }
    await settle(page, E); const { exp, w } = await replayCheck(E);
    const parts = [...w.committed.values()].flatMap(b => b.geo.parts.filter(p => p.role !== 'crown' && p.parentDnas?.includes(A) && p.parentDnas.includes(B)));
    const nearJ = j => [...w.committed.values()].filter(b => Math.hypot(b.cx - j.x, b.cz - j.z) < 300).flatMap(b => b.geo.parts.filter(p => p.role !== 'crown' && p.parentDnas?.includes(A) && p.parentDnas.includes(B))).length;
    const origins = await E(() => __reboot.S.origins.map(o => ({ dna: o.dna, x: +o.x.toFixed(1), z: +o.z.toFixed(1) })));
    // frame the junction closest to the midpoint of the two origins
    const mid = { x: (origins[0].x + origins[1].x) / 2, z: (origins[0].z + origins[1].z) / 2 }; const J = junctions.slice().sort((p, q) => Math.hypot(p.x - mid.x, p.z - mid.z) - Math.hypot(q.x - mid.x, q.z - mid.z))[0];
    assert.ok(J, `no ${A}/${B} shared junction after ${waves} waves`);
    const cam = { target: { x: J.x, z: J.z }, yaw: Math.atan2(origins[1].x - origins[0].x, -(origins[1].z - origins[0].z)) + Math.PI / 2, pitch: -0.55, dist: 760 };
    await E(c => { __reboot.setView('city', true); __reboot.view.setOrbit(c); }, cam); await page.waitForTimeout(1800);
    await page.screenshot({ path: `${shots}/reboot-01-k1-expanded-crossover-junction.png` });
    report.crossWorld = { dnas: CROSS_WORLD.dnas, cells: CROSS_WORLD.cells, originDistanceM: +Math.hypot(origins[1].x - origins[0].x, origins[1].z - origins[0].z).toFixed(0), origins, directive: 'corridor', waves, events: exp.events.length, hash: exp.hash,
      corridorEvents: exp.events.filter(e => e.kind === 'develop' && e.directive === 'corridor').length, committed: w.committed.size, sharedJunctions: junctions.length, junctions: junctions.slice(0, 12), framedJunction: J,
      crossoverParts: parts.length, crossoverPartsWithin300mOfJunction: nearJ(J), crossoverRoofTypes: [...new Set(parts.map(p => p.roofType))].sort(), crossoverFacadeDnas: [...new Set(parts.map(p => p.facadeDna))].sort(), mixedRoofFacade: parts.filter(p => p.roofDna !== p.facadeDna).length,
      shot: { file: 'reboot-01-k1-expanded-crossover-junction.png', cam: { ...cam, yaw: +cam.yaw.toFixed(3) } }, gl: await gl(E), errors };
    await page.close(); assert.deepEqual(errors, [], 'page 2 console / page errors'); assert.ok(nearJ(J) > 0, 'Class 10 crossover parts near the junction');
  }
  report.pass = true;
} finally {
  writeFileSync(`${EV}/browser-k1-showcase.json`, JSON.stringify(report, null, 1));
  try { await browser?.close(); } finally { await server.close(); }
}
console.log(JSON.stringify(report, (k, v) => (k === 'junctions' || k === 'errors' && !v.length ? undefined : v), 1));
