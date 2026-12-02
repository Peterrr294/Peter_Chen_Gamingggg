// PLAY-01C: authoritative infill outcome for every vacant legal lot of the default world (seed 6202, two DNAs).
// Each lot is tried with the real PLAY-01B session transaction and undone; the world hash must return each time.
import { writeFile } from 'node:fs/promises';
import { DiscoverySession } from '../experiments/play-01b/DiscoverySession.js';
const t0 = performance.now(); const s = new DiscoverySession({ worldSeed: 6202, originDNA: 'manhattanGrid' }); const init = s.stateHash();
const vacant = s.index().filter(r => !s.current.has(r.parcel.id)); const rows = []; let restored = true;
for (const r of vacant) {
  const res = s.apply({ interaction: 'touch', gestureId: `probe-${r.parcel.id}`, position: r.position, direction: { x: 0, z: 0 }, targetId: r.parcel.id });
  rows.push({ id: r.parcel.id, owner: r.owner, accepted: res.accepted, reason: res.accepted ? null : res.reason });
  if (res.accepted) { s.undo(); if (s.stateHash() !== init) restored = false; }
}
const reasons = {}; for (const r of rows.filter(r => !r.accepted)) reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
const out = { seed: 6202, initialHash: init, vacant: rows.length, accepted: rows.filter(r => r.accepted).length, refused: reasons, restoredAfterEachUndo: restored, finalHash: s.stateHash(), ms: Math.round(performance.now() - t0), rows };
await writeFile('experiments/play-01c/evidence/frontier-infill-outcomes.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify({ ...out, rows: undefined }));
