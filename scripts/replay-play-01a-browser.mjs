import { readFile, writeFile } from 'node:fs/promises';
import { PlaySession } from '../experiments/play-01a/PlaySession.js';
const history = JSON.parse(await readFile('experiments/play-01a/evidence/browser-hold-history.json', 'utf8'));
const results = [];
for (const saved of history.worlds) {
  const s = PlaySession.replay(saved);
  results.push({ config: saved.config, events: saved.events.length, recorded: saved.resultHash, replayed: s.stateHash(), pass: s.stateHash() === saved.resultHash });
}
await writeFile('experiments/play-01a/evidence/browser-replay.json', JSON.stringify({ testedAt: new Date().toISOString(), results }, null, 2));
console.log(JSON.stringify(results));
process.exit(results.every(r => r.pass) ? 0 : 1);
