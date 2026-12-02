import { Worlds } from './Worlds.js';
import { sceneOf, building } from './renderData.js';

const worlds = new Worlds();
self.onmessage = ({ data }) => {
  const start = performance.now();
  try {
    let result = null; let scene = null;
    if (data.type === 'create') { worlds.create(data.config); scene = sceneOf(worlds.active); }
    else if (data.type === 'switch') { worlds.select(data.instanceId); scene = sceneOf(worlds.active); }
    else if (data.type === 'apply') {
      if (data.instanceId !== worlds.activeId) throw new Error('Request belongs to a different world instance.');
      result = worlds.active.apply(data.intent);
      if (result.accepted && result.event.target.kind === 'region') scene = sceneOf(worlds.active);
      else if (result.accepted) result.render = { before: result.before ? building(result.before) : null, after: building(result.after) };
    } else if (data.type === 'undo') { result = worlds.active.undo(); scene = sceneOf(worlds.active); }
    else if (data.type === 'export') result = { active: worlds.activeId, worlds: [...worlds.sessions.values()].map(s => s.export()) };
    else throw new Error('Unknown PLAY-01A request.');
    const s = worlds.active;
    self.postMessage({ requestId: data.requestId, ok: true, result, scene, worlds: worlds.list(), state: { config: s.config, hash: s.stateHash(), eventCount: s.events.length, canUndo: s.undoStack.length > 0 }, workerMs: performance.now() - start });
  } catch (error) { self.postMessage({ requestId: data.requestId, ok: false, error: error.message }); }
};
