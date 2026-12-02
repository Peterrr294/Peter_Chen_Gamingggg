// Export authoritative geometry for the controlled cases selected by measure-growth-02b.mjs.
// Run after measurement. Does not change world state beyond the recorded east growth event.
import { readFile, writeFile } from 'node:fs/promises';
import { GrowthSession } from '../experiments/directional-growth/GrowthSession.js';

const directory = new URL('../experiments/directional-growth/evidence/', import.meta.url);
const measurement = JSON.parse(await readFile(new URL('growth-02b-morphology.json', directory), 'utf8'));
const session = new GrowthSession({ worldSeed: 6202, networkPolicy: 'g01b', geometryPolicy: 'g02b' });
session.apply({ from: { x: -4096, z: 0 }, to: { x: -2048, z: 0 } });
const cases = {};
for (const [name, selected] of Object.entries(measurement.cases)) {
  if (!selected?.blockId) continue;
  const seam = session.seams.get(selected.owner);
  const layer = session.layers.get(selected.owner);
  const plan = session.morph.get(selected.owner)?.plan;
  const blocks = seam?.blocks ?? layer.city.blocks.blocks;
  const parcels = (seam?.parcels ?? session.parcelsOf(selected.owner).parcels).filter(p => p.blockId === selected.blockId);
  const ids = new Set(parcels.map(p => p.id));
  const before = seam?.buildings ?? layer.city.buildings.buildings;
  const after = seam ? session.seamBuildingsOf(seam) : session.buildingsOf(selected.owner).buildings;
  cases[name] = {
    owner: selected.owner,
    block: blocks.find(b => b.id === selected.blockId),
    parcels,
    decision: plan.blocks.find(b => b.context.blockId === selected.blockId),
    before: before.filter(b => ids.has(b.parcelId)),
    after: after.filter(b => ids.has(b.parcelId)),
  };
}
const output = { task: 'GROWTH-02B case geometry', worldSeed: 6202, dna: 'manhattanGrid', networkPolicy: 'g01b', geometryPolicy: 'g02b', units: 'metres in world coordinates', stateHash: session.stateHash(), cases };
await writeFile(new URL('growth-02b-case-geometry.json', directory), `${JSON.stringify(output, null, 1)}\n`);
console.log(`Exported ${Object.keys(cases).length} cases; world hash ${output.stateHash}`);
