import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { DiscoverySession } from '../experiments/play-01b/DiscoverySession.js';
import { PlaySession } from '../experiments/play-01a/PlaySession.js';
import { within, validateBuilding } from '../experiments/play-01a/geometry.js';
import { WorldContext } from '../experiments/city-of-cities/WorldContext.js';
import { withGridPolicy } from '../experiments/seed-terrain/NetworkGenerator.js';
import { networkIdentity } from '../experiments/play-01b/networkIdentity.js';

const out={task:'PLAY-01B deterministic and geometry verification',testedAt:new Date().toISOString(),checks:[],worlds:[]};
const check=(id,text,pass,detail=null)=>{out.checks.push({id,text,pass:!!pass,detail});console.log(`${pass?'PASS':'FAIL'} ${id} ${text}`);if(!pass)console.log(JSON.stringify(detail));};
const median=a=>{const s=a.filter(Number.isFinite).sort((a,b)=>a-b);return s[Math.floor(s.length/2)]??null;};
function metrics(l){const n=l.city.network;const blocks=l.city.blocks.blocks;const parcels=l.city.parcels.parcels;const bs=l.city.buildings.buildings;const degree=new Map();for(const e of n.edges){degree.set(e.from,(degree.get(e.from)??0)+1);degree.set(e.to,(degree.get(e.to)??0)+1);}return {dna:l.city.cityMatch.selectedDNA.id,strategy:n.strategy,roads:n.edges.filter(e=>e.kind!=='canal').length,canals:n.edges.filter(e=>e.kind==='canal').length,junctions:[...degree.values()].filter(d=>d>=3).length,blocks:blocks.length,blockAreaMedianM2:median(blocks.map(b=>b.area)),parcels:parcels.length,parcelAreaMedianM2:median(parcels.map(p=>p.area)),parcelDepthMedianM:median(parcels.map(p=>p.depth)),buildingCount:bs.length,footprintMedianM2:median(bs.map(b=>b.footprintArea)),floorsMedian:median(bs.map(b=>b.floorsEstimate)),heightSignature:l.terrain.fields.stats.heightSignature,waterSignature:l.terrain.fields.stats.waterSignature};}
for(const worldSeed of [6202,1009]){
 const t=performance.now();const s=new DiscoverySession({worldSeed});const initial=s.stateHash();const owners=[...s.growth.layers.keys()];const initialParcels=owners.flatMap(id=>s.context(id).parcels.map(p=>p.id));const initialBuildings=owners.flatMap(id=>s.ownerBuildings(id).map(b=>b.id));
 check(`${worldSeed}-sources`,'two deterministic non-cell-centred influences in one continuous world',s.config.sources.length===2&&s.config.sources.every(p=>p.x%1024!==0&&p.z%1024!==0)&&s.growth.world.cities.size===2,s.config.sources);
 const centres=s.config.sources;const mid={x:(centres[0].x+centres[1].x)/2,z:(centres[0].z+centres[1].z)/2};const weights=s.field.at(mid.x,mid.z).weights;
 check(`${worldSeed}-field`,'world-space field is continuous, normalized, and not a cell/DNA label lookup',Math.abs(Object.values(weights).reduce((a,b)=>a+b,0)-1)<1e-10&&Math.abs(Object.values(weights)[0]-.5)<1e-10&&s.field.at(centres[0].x,centres[0].z).engineDNA===centres[0].dna,weights);
 check(`${worldSeed}-ownership`,'no duplicate parcels or buildings between the two city owners',initialParcels.length===new Set(initialParcels).size&&initialBuildings.length===new Set(initialBuildings).size,{parcels:initialParcels.length,buildings:initialBuildings.length});
 const measurements=[...s.growth.layers].map(([id,l])=>({id,...metrics(l)}));
 check(`${worldSeed}-morphology`,'real road graphs, canal geometry and parcel/block organisation differ beyond colours or heights',measurements.some(m=>m.dna==='veniceWaterNetwork'&&m.canals>0)&&measurements[0].parcelAreaMedianM2!==measurements[1].parcelAreaMedianM2&&measurements[0].blockAreaMedianM2!==measurements[1].blockAreaMedianM2,measurements);
 const countByOwner={};for(const c of s.index())countByOwner[c.owner]=(countByOwner[c.owner]??0)+1;
 check(`${worldSeed}-access`,'each source has real root-accessed buildable candidates',owners.every(id=>countByOwner[id]>0),countByOwner);
 const examples=[];
 for(const id of owners){const c=s.index().find(c=>c.owner===id&&s.current.has(c.parcel.id)&&s.current.get(c.parcel.id).floorsEstimate<c.maxFloors&&within(c.parcel.polygon,c.parcel.holes,c.position));const peers=new Map(s.ownerBuildings(id).map(b=>[b.id,b]));const r=s.apply({interaction:'pull',gestureId:'cross-city-hold',position:c.position,direction:{x:1,z:0}});examples.push(r);
 check(`${worldSeed}-${id}`,'shared local solver commits actual geometry with exact peer identities and valid terrain/shoreline',r.accepted&&r.validation.ok&&s.ownerBuildings(id).every(b=>b.id===r.after.id||peers.get(b.id)===b),r.timing);}
 check(`${worldSeed}-held`,'one gesture may commit across storage cells and city roots without cell snapping',examples.every(r=>r.accepted)&&new Set(examples.map(r=>r.event.target.owner)).size===2);
 const saved=structuredClone(s.export());const replay=DiscoverySession.replay(saved);
 check(`${worldSeed}-replay`,'config including source positions and recorded events replays exact geometry',replay.stateHash()===s.stateHash(),{initial,result:s.stateHash(),replayed:replay.stateHash()});
 const undo=s.undo();check(`${worldSeed}-undo`,'one gesture undo restores both source owners exactly',undo.exact&&s.stateHash()===initial);
 const primary=s.growth.world.cities.get(s.growth.origin).originChunkId;const secondary=s.config.sources[1];let refused=false;
 try{s.growth.world.addGrowthChunk({cityId:s.config.originDNA,gx:Math.round(secondary.x/1024),gy:Math.round(secondary.z/1024),parentChunkId:primary,step:1,growthContext:{}});}catch(e){refused=/Cross-DNA/.test(e.message);}
 check(`${worldSeed}-safety`,'incompatible graph transition and cross-city seam are explicitly refused; no claimed fusion',refused&&s.stateHash()===initial&&s.integration.status.includes('not integrated'),s.integration.reasons);
 const allValidity=[];for(const id of owners){const context=s.context(id);const p=new Map(context.parcels.map(p=>[p.id,p]));for(const b of s.ownerBuildings(id))if(!validateBuilding(b,p.get(b.parcelId),context.fields).ok)allValidity.push(b.id);}
 check(`${worldSeed}-geometry`,'all visible source buildings pass footprint containment, plinth, self-intersection and sampled shoreline checks',!allValidity.length,allValidity.slice(0,10));
 out.worlds.push({worldSeed,initialHash:initial,config:s.config,initAndVerificationMs:performance.now()-t,metrics:measurements,integration:s.integration,history:saved,examples:examples.map(r=>({event:r.event,timing:r.timing}))});
 if(worldSeed===6202){const v=[...s.growth.world.chunks.values()].find(c=>c.cityId==='veniceWaterNetwork');const w=new WorldContext({worldSeed,terrainSource:'continuous',originGrowth:true,urbanDNA:['manhattan','venice']});w.registerOrigin({cityId:'manhattanGrid',...v.worldCoordinate,reason:{order:0,kind:'same-terrain controlled counterfactual'}});const pair=withGridPolicy('G02A',()=>w.generateChunk(w.cities.get('manhattanGrid').originChunkId));const actual=s.growth.layers.get(v.chunkId);out.counterfactual={manhattan:metrics(pair.layers),venice:metrics(actual)};
 check('same-terrain','same terrain/water with different DNA produces different network topology, blocks and parcels',out.counterfactual.manhattan.heightSignature===out.counterfactual.venice.heightSignature&&out.counterfactual.manhattan.waterSignature===out.counterfactual.venice.waterSignature&&out.counterfactual.manhattan.canals===0&&out.counterfactual.venice.canals>0&&out.counterfactual.manhattan.blockAreaMedianM2!==out.counterfactual.venice.blockAreaMedianM2,out.counterfactual);}
}
const baseline=JSON.parse(await readFile('experiments/play-01b/evidence/baseline.json','utf8'));const changed=[];for(const[file,hash]of Object.entries(baseline.hashes))if(createHash('sha256').update(await readFile(file)).digest('hex')!==hash)changed.push(file);
check('legacy','all 280 protected pre-existing experiment source files, including PLAY-01A and HYBRID/LAB/FINAL, are byte-identical',!changed.length,changed);
const old=new PlaySession({worldSeed:6202});check('old-hash','PLAY-01A initial geometry/config hash remains its recorded value',old.initialHash==='3af591d0',old.initialHash);
const native=JSON.parse(await readFile('experiments/play-01b/evidence/network-node-native.json','utf8'));const browserNative=JSON.parse(await readFile('experiments/play-01b/evidence/network-browser-native.json','utf8'));
check('portable-network','full authoritative road geometry/topology is identical across Node and Chrome; only derived native angle metadata differs',native.every((x,i)=>networkIdentity(x.network)===networkIdentity(browserNative[i].network)),native.map((x,i)=>({id:x.id,node:x.network.signature,browser:browserNative[i].network.signature,geometry:networkIdentity(x.network)})));
await writeFile('experiments/play-01b/evidence/node-verification.json',JSON.stringify(out,null,2));console.log(`${out.checks.filter(c=>c.pass).length}/${out.checks.length} passed`);process.exit(out.checks.every(c=>c.pass)?0:1);
