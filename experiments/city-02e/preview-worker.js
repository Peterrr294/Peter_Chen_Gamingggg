// CITY-02E preview worker: authoritative founding previews only (no World State, no session). One job at a time; the page
// sends the next request only after the previous one returned, and discards results for stale cells.
import { previewFoundation } from './preview.js';
self.onmessage = ({ data }) => {
  const t0 = performance.now();
  try { const result = previewFoundation(data.ctx); self.postMessage({ id: data.id, ok: true, result, workerMs: performance.now() - t0 }); }
  catch (error) { self.postMessage({ id: data.id, ok: false, error: error.message, stack: error.stack, workerMs: performance.now() - t0 }); }
};
