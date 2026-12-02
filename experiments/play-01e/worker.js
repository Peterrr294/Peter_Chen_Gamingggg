import { HybridSession } from './HybridSession.js';
import { sceneOf, building } from '../play-01a/renderData.js';
import { worldConfig } from '../play-01a/worldConfig.js';
// PLAY-01E: PLAY-01D worker (negotiation-v2 HybridSession) (continuous DNA transition) and debug provenance in the scene.
import { graphics, transfers } from './graphics.js';

const sessions = new Map(); const recipes = new Map(); const pending = new Map(); let activeId = null; let ordinal=0;
self.postMessage({progress:true,booted:true});
const state=s=>({config:s.config,transitionLog:s.transitionLog.slice(-4),hash:s.stateHash(),eventCount:s.events.length,canUndo:!!s.undoStack.length});
const worlds=()=>[...sessions.values()].map(s=>({config:s.config,hash:s.stateHash(),events:s.events.length,active:s.config.instanceId===activeId}));
const tagOf=e=>/01D adopt/.test(e.source??'')?'adopted':/01E lane/.test(e.source??'')?'lane':/01D stitch/.test(e.source??'')?'stitch':'kept';
const transitionOf=s=>{const out=[];for(const [id,h] of s.hybrids){const c=s.growth.world.chunks.get(id);if(!c?.generationParameters.growthContext?.hybrid||!s.growth.layers.has(id))continue;const g=c.outputs.grid??null;const G=s.growth.layers.get(id).worldTerrain?.fields.grid??s.growth.layers.get(id).terrain.fields.grid;const n=32;const field=new Float32Array(n*n);for(let j=0;j<n;j++)for(let i=0;i<n;i++)field[j*n+i]=h.field.w(G.originX-G.size/2+(i+.5)*G.size/n,G.originZ-G.size/2+(j+.5)*G.size/n);
  out.push({id,primary:c.outputs.hybrid.primary,secondary:c.outputs.hybrid.secondary,parentSide:c.outputs.hybrid.parentSide,rules:c.outputs.hybrid.rules,grid:{x0:G.originX-G.size/2,z0:G.originZ-G.size/2,size:G.size,n},field,records:h.records.filter(r=>r.at).map(r=>({rule:r.rule,x:+r.at.x.toFixed(1),z:+r.at.z.toFixed(1),w:r.w??null})),edges:s.growth.layers.get(id).city.network.edges.filter(e=>e.kind!=='canal').map(e=>({t:tagOf(e),p:Float32Array.from(e.points.flatMap(p=>[p.x,p.z]))}))});void g;}return out;};
const pack=s=>{const scene=sceneOf(s);scene.sources=s.config.sources;scene.integration=s.integrationInfo();scene.surveys=s.events.filter(e=>e.target.kind==='region').map(e=>({...e.position}));scene.transition=transitionOf(s);scene.transitionLog=s.transitionLog.slice(-8);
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
      const recipe=`${c.worldSeed}:${c.originDNA}:${data.config.discovery!==false}:${data.config.transition!==false}`;let id=data.instanceId??recipes.get(recipe);let created=false;
      if(!id){if(sessions.size>=3)throw new Error('Three worlds are preserved; return to an existing world. No history was discarded.');
        id=`play01b-${++ordinal}-${recipe}`;current=new HybridSession({...data.config,instanceId:id},phase=>self.postMessage({progress:true,requestVersion:data.requestVersion,phase}));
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
