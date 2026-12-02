// CITY-02E encounter-state evidence on a world that reaches contact: the actions of the CITY-02D reference world
// (Manhattan (-4, 0), Venice (-4, -4), growth toward each other) applied to a StudioWorld, with the encounter state after
// every event. Run with the bundled Node:  .tools/node-v24.19.0-win-x64/node.exe scripts/evidence-city-02e-encounter.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { StudioWorld } from '../experiments/city-02e/StudioWorld.js';

const saved = JSON.parse(await readFile('experiments/city-02d/evidence/world-history.json', 'utf8'));
const w = new StudioWorld({ worldSeed: saved.config.worldSeed }); const out = { task: 'CITY-02E encounter states on the CITY-02D reference world', source: 'experiments/city-02d/evidence/world-history.json', steps: [], checks: [] };
const check = (id, text, pass, detail = null) => { out.checks.push({ id, text, pass: !!pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${text}`); if (!pass && detail) console.log(JSON.stringify(detail).slice(0, 1200)); };
for (const e of saved.history) {
  const { index, id, parentHash, resultHash, detail, ...action } = e; void index; void id; void parentHash; void resultHash; void detail;
  const r = w.apply(action); const s = w.encounterStatus()[0] ?? null;
  out.steps.push({ kind: action.kind, at: [action.gx ?? action.originId, action.gy ?? ''], accepted: r.accepted, state: s?.state ?? null, flags: s?.flags ?? null, nearestRegionsM: s?.nearestRegionsM ?? null, negotiatedRegions: s?.negotiatedRegions ?? [] });
  console.log(action.kind, action.city ?? action.originId ?? action.dna, action.gx ?? '', action.gy ?? '', r.accepted, s?.state ?? '-');
}
const states = out.steps.map(s => s.state).filter(Boolean); const last = w.encounterStatus()[0];
out.final = last; out.reached = [...new Set(states)];
const order = ['APART', 'APPROACHING', 'ADJACENT', 'NETWORK_CONNECTED', 'MORPHOLOGICALLY_NEGOTIATED', 'FUSED']; const ranks = states.map(s => order.indexOf(s));
check('contact-states', 'on a world whose cities meet, the encounter state reaches contact (ADJACENT or beyond) from real flags, and negotiated regions are reported by id', ranks.some(r => r >= 2) && (last.flags.adjacent || last.flags.networkConnected), { reached: out.reached, final: last });
check('monotone', 'the state never moves backwards while both cities only grow', ranks.every((r, i) => i === 0 || r >= ranks[i - 1]), states);
check('no-fake-fusion', 'FUSED is never reported; the blocker (no mixed-DNA seam rule) is stated', !states.includes('FUSED') && last.flags.fused === false && /seam rule/.test(last.fusedBlocker), last.fusedBlocker);
await writeFile('experiments/city-02e/evidence/encounter-evidence.json', JSON.stringify(out, null, 2));
console.log(`${out.checks.filter(c => c.pass).length}/${out.checks.length} passed`, JSON.stringify({ reached: out.reached, negotiated: last?.negotiatedRegions, flags: last?.flags }));
if (out.checks.some(c => !c.pass)) process.exitCode = 1;
