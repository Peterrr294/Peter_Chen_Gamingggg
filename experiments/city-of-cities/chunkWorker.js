// TWIN-03 observation-first loading: one module worker of the showcase loader. It runs the unchanged generators off the
// main thread and returns plain data only (checked: every chunk record and its layers pass structuredClone with no class
// instance and no function). Messages:
//   init  { saved }        restore the same World State as the page (WorldContext.restore, no generation)
//   chunk { chunkId }      WorldContext.generateChunk → { chunk (record with outputs), layers (terrain, net, city) }
//   warm  { chunks }       with every generated record: one frontier evaluation (the one TerritoryModel.refresh and the next
//                          Grow make), returning its derivable caches: world terrain probes and the adapter's target terrain.
// Generation shares no state between chunks (WorldContext.generateChunk), so the worker order cannot change a result.
import { WorldContext } from './WorldContext.js';
import { WorldGrowthController } from './WorldGrowthController.js';

let world = null;

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') { world = WorldContext.restore(data.saved); return; }
    if (data.type === 'chunk') {
      const t0 = performance.now();
      const { chunk, layers } = world.generateChunk(data.chunkId);
      self.postMessage({ type: 'chunk', chunkId: data.chunkId, chunk, layers, workerMs: Math.round(performance.now() - t0) });
      return;
    }
    if (data.type === 'warm') {
      const t0 = performance.now();
      for (const c of data.chunks) world.chunks.set(c.chunkId, c);
      const controller = new WorldGrowthController(world);
      controller.evaluate(world.growth.step + 1);
      const terrain = controller.adapter ? [...controller.adapter.morph.terrainCache].map(([k, v]) => [k, { cell: v.cell, terrain: v.terrain }]) : []; // the height sampler is rebuilt by the page
      self.postMessage({ type: 'warm', probes: [...world.probes], terrain, workerMs: Math.round(performance.now() - t0) });
    }
  } catch (error) {
    self.postMessage({ type: 'error', message: `${data.type}${data.chunkId ? ` ${data.chunkId}` : ''}: ${error.message}` });
  }
};
