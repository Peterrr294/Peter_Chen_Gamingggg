// HYBRID-12: the HYBRID-09 consequence analysis off the main thread (and off the generation worker, so previews are never
// queued behind it). The page sends each applied city once (trimmed to what consequences() reads) and then asks for the
// comparison of two stored cities by id. Pure computation; nothing is generated here.
import { consequences } from './consequences.js';
import { geometryDiff } from './scenario.js';

const store = new Map(); // city id → trimmed result (a few recent cities)
self.onmessage = ({ data }) => {
  if (data.type === 'put') { store.set(data.cid, data.result); while (store.size > 10) store.delete(store.keys().next().value); return; }
  // FINAL-01: the Compare difference (HYBRID-05 geometryDiff, default options = the same numbers as the page) and the
  // consequences of a scenario pair, precomputed off the main thread for Presentation Mode.
  if (data.type === 'pair') {
    const a = store.get(data.prev); const b = store.get(data.cur);
    if (!a || !b) { self.postMessage({ type: 'pair', id: data.id, missing: true }); return; }
    const t0 = performance.now(); const d = geometryDiff(a, b, data.win); const q = consequences(a, b, { win: data.win });
    self.postMessage({ type: 'pair', id: data.id, ref: data.ref, cur: data.curId, d, q, ms: Math.round(performance.now() - t0) }); return;
  }
  if (data.type === 'compute') {
    const a = store.get(data.prev); const b = store.get(data.cur);
    if (!a || !b) { self.postMessage({ type: 'conseq', id: data.id, prev: data.prev, cur: data.cur, missing: true }); return; }
    const t0 = performance.now(); const q = consequences(a, b, { win: data.win }); const ms = Math.round(performance.now() - t0);
    self.postMessage({ type: 'conseq', id: data.id, prev: data.prev, cur: data.cur, q, ms });
  }
};
