import { DiscoverySession } from '../play-01b/DiscoverySession.js';
import { sceneOf, building } from '../play-01a/renderData.js';
import { worldConfig } from '../play-01a/worldConfig.js';
// PLAY-01C: identical to play-01b/worker.js except module paths: same session code; only the bitmap building tone differs.
import { graphics, transfers } from './graphics.js';

const sessions = new Map(); const recipes = new Map(); const pending = new Map(); let activeId = null; let ordinal=0;
self.postMessage({progress:true,booted:true});
const state=s=>({config:s.config,hash:s.stateHash(),eventCount:s.events.length,canUndo:!!s.undoStack.length});
const worlds=()=>[...sessions.values()].map(s=>({config:s.config,hash:s.stateHash(),events:s.events.length,active:s.config.instanceId===activeId}));
const pack=s=>{const scene=sceneOf(s);scene.sources=s.config.sources;scene.integration=s.integrationInfo();
  scene.geometrySignatures={configId:s.config.configId,underlying:s.growth.stateHash(),chunks:[...s.growth.world.chunks.values()].map(c=>({id:c.chunkId,signatures:c.outputs.signatures,axis:s.growth.layers.get(c.chunkId).city.network.params.axisDeg}))};
  const owners=new Map(s.index().map(c=>[c.parcel.id,c.owner]));for(const c of scene.candidates)c.owner=owners.get(c.id);
  scene.frontier=[];const g=s.growth;const origin=g.ex.originDNA;const cities=g.ex.growth.cities;
  try{for(const city of g.world.cities.keys()){g.ex.originDNA=city;g.ex.growth.cities=[city];scene.frontier.push(...g.ex.options());}}finally{g.ex.originDNA=origin;g.ex.growth.cities=cities;}
  const t=performance.now();scene.bitmapBytes=graphics(scene);scene.graphicsMs=performance.now()-t;return scene;};
self.onmessage=({data})=>{
  const start=performance.now();let scene=null;let result=null;let current=sessions.get(activeId);
  try{
    if(data.type==='prepare'){
      const c=worldConfig({worldSeed:data.config.worldSeed,originDNA:data.config.originDNA});
      const recipe=`${c.worldSeed}:${c.originDNA}:${data.config.discovery!==false}`;let id=data.instanceId??recipes.get(recipe);let created=false;
      if(!id){if(sessions.size>=3)throw new Error('Three worlds are preserved; return to an existing world. No history was discarded.');
        id=`play01b-${++ordinal}-${recipe}`;current=new DiscoverySession({...data.config,instanceId:id},phase=>self.postMessage({progress:true,requestVersion:data.requestVersion,phase}));
        sessions.set(id,current);created=true;
      }else{current=sessions.get(id);if(!current)throw new Error('Unknown preserved world.');}
      pending.set(data.requestVersion,{id,recipe,created});
      if(data.clientCache?.[id]!==current.stateHash())scene=pack(current);
      result={prepared:true,requestVersion:data.requestVersion,instanceId:id,cached:!created};
    }else if(data.type==='activate'){
      const p=pending.get(data.requestVersion);if(!p||p.id!==data.instanceId)throw new Error('Obsolete activation rejected.');
      activeId=p.id;recipes.set(p.recipe,p.id);pending.delete(data.requestVersion);current=sessions.get(activeId);result={activated:true,requestVersion:data.requestVersion};
    }else if(data.type==='discard'){
      const p=pending.get(data.requestVersion);if(p?.created&&p.id!==activeId&&!recipes.has(p.recipe))sessions.delete(p.id);pending.delete(data.requestVersion);result={discarded:true};
    }else if(data.type==='apply'){
      if(!current||data.instanceId!==activeId)throw new Error('Request belongs to a different world.');
      result=current.apply(data.intent);if(result.accepted&&result.event.target.kind==='region')scene=pack(current);
      else if(result.accepted)result.render={before:result.before?building(result.before):null,after:building(result.after)};
    }else if(data.type==='undo'){result=current.undo();scene=pack(current);}
    else if(data.type==='inspect')result={graphs:[...current.growth.layers].map(([id,l])=>({id,network:l.city.network}))};
    else if(data.type==='export')result={active:activeId,worlds:[...sessions.values()].filter(s=>[...recipes.values()].includes(s.config.instanceId)).map(s=>s.export())};
    else throw new Error('Unknown PLAY-01B request.');
    self.postMessage({requestId:data.requestId,ok:true,result,scene,state:current?state(current):null,worlds:worlds(),workerMs:performance.now()-start},scene?transfers(scene):[]);
  }catch(error){self.postMessage({requestId:data.requestId,ok:false,error:error.message});}
};
