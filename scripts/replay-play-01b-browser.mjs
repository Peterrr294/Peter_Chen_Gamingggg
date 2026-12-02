import { readFile, writeFile } from 'node:fs/promises';
import { DiscoverySession } from '../experiments/play-01b/DiscoverySession.js';
const saved=JSON.parse(await readFile('experiments/play-01b/evidence/browser-history.json','utf8'));
const results=[];for(const history of saved.worlds){const s=DiscoverySession.replay(history);results.push({worldSeed:s.config.worldSeed,events:history.events.length,recorded:history.resultHash,replayed:s.stateHash(),pass:s.stateHash()===history.resultHash});}
await writeFile('experiments/play-01b/evidence/browser-replay.json',JSON.stringify({testedAt:new Date().toISOString(),results},null,2));console.log(JSON.stringify(results));process.exit(results.every(r=>r.pass)?0:1);
