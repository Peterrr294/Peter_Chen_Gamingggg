// EXP-01: the playground's generation worker. It runs the real generator chain off the main thread (TWIN-03 pattern) and
// returns plain data. Messages: init → the study terrain fields; generate { id, dna, origin } → { id, result }.
import { STUDY, generateStudy, studyTerrain, studyWindow } from './studyGenerator.js';

self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') {
      const t0 = performance.now(); const { fields } = studyTerrain();
      self.postMessage({ type: 'terrain', study: STUDY, window: studyWindow(), grid: fields.grid, height: fields.height, waterMask: fields.waterMask, slope: fields.slope, buildableMask: fields.buildableMask, ms: Math.round(performance.now() - t0) });
    } else if (data.type === 'generate') {
      self.postMessage({ type: 'result', id: data.id, result: generateStudy({ dna: data.dna, origin: data.origin }) });
    }
  } catch (error) { self.postMessage({ type: 'error', id: data.id ?? null, message: error.message }); }
};
