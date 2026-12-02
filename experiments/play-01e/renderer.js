// PLAY-01C copy of play-01b/renderer.js: identical damage/patch logic; building tone and clear colour are presentation-only.
import { drawBuilding } from './palette.js';
const SIZE=64;
const frame=()=>new Promise(requestAnimationFrame);
const bounds=b=>[Math.min(...b.p.filter((_,i)=>i%2===0))-2,Math.min(...b.p.filter((_,i)=>i%2===1))-b.h*.4-2,Math.max(...b.p.filter((_,i)=>i%2===0))+2,Math.max(...b.p.filter((_,i)=>i%2===1))+2];
const keys=box=>{const out=[];for(let x=Math.floor(box[0]/SIZE);x<=Math.floor(box[2]/SIZE);x++)for(let z=Math.floor(box[1]/SIZE);z<=Math.floor(box[3]/SIZE);z++)out.push(`${x}:${z}`);return out;};
const intersects=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const rank=b=>Math.max(...b.p.filter((_,i)=>i%2));
export function closeScene(scene){if(!scene)return;for(const r of scene.regions)for(const key of ['terrain','ground','settled'])r[key]?.close?.();}
export async function prepareScene(data,current=()=>true){
  const started=performance.now();let budget=performance.now();let maxBatchMs=0;
  const yieldIfNeeded=async()=>{const elapsed=performance.now()-budget;maxBatchMs=Math.max(maxBatchMs,elapsed);if(elapsed>=3){await frame();budget=performance.now();}if(!current())throw new Error('obsolete scene preparation');};
  const scene={...data,buildings:new Map(),bins:new Map(),patches:new Map(),damage:[],candidates:[]};
  const add=b=>{b.box=bounds(b);b.sortZ=rank(b);scene.buildings.set(b.id,b);for(const k of keys(b.box)){if(!scene.bins.has(k))scene.bins.set(k,new Set());scene.bins.get(k).add(b.id);}};
  try{
    for(let i=0;i<data.buildings.length;i++){add(data.buildings[i]);if(i%32===0)await yieldIfNeeded();}
    for(let i=0;i<data.candidates.length;i++){const c=data.candidates[i];c.ring=Array.from({length:c.p.length/2},(_,j)=>({x:c.p[j*2],z:c.p[j*2+1]}));c.box=[Math.min(...c.ring.map(p=>p.x)),Math.min(...c.ring.map(p=>p.z)),Math.max(...c.ring.map(p=>p.x)),Math.max(...c.ring.map(p=>p.z))];scene.candidates.push(c);if(i%32===0)await yieldIfNeeded();}
  }catch(error){closeScene(data);throw error;}
  scene.preparation={ms:performance.now()-started,maxBatchMs,bitmapBytes:data.bitmapBytes,graphicsMs:data.graphicsMs};
  scene.ordered=[...scene.buildings.values()].sort((a,b)=>a.sortZ-b.sortZ||a.id.localeCompare(b.id));
  scene.update=result=>{
    const {before,after}=result.render;const old=scene.buildings.get(after.id);
    if(old)for(const k of keys(old.box))scene.bins.get(k)?.delete(old.id);
    add(after);scene.patches.set(after.id,{before,after});
    const index=scene.ordered.findIndex(b=>b.id===after.id);if(index>=0)scene.ordered[index]=after;else{scene.ordered.push(after);scene.ordered.sort((a,b)=>a.sortZ-b.sortZ||a.id.localeCompare(b.id));}
    let box=after.box.slice();if(before){const bb=bounds(before);box=[Math.min(box[0],bb[0]),Math.min(box[1],bb[1]),Math.max(box[2],bb[2]),Math.max(box[3],bb[3])];}
    for(let i=0;i<scene.damage.length;){const b=scene.damage[i];if(intersects(box,b)){box=[Math.min(box[0],b[0]),Math.min(box[1],b[1]),Math.max(box[2],b[2]),Math.max(box[3],b[3])];scene.damage.splice(i,1);i=0;}else i++;}scene.damage.push(box);
    const c=scene.candidates.find(c=>c.id===after.id);if(c)c.floors=result.after.floorsEstimate;
  };
  return scene;
}
// PLAY-01C: `custom(r)` may draw a region itself (construction playback) and return true; others use the settled bitmap.
export function drawPrepared(c,scene,view,jobs,animationTime,clearColour='#e6e1d5',custom=null){
  const P=(x,z)=>[(x-view.ox)*view.s,(z-view.oz)*view.s];
  for(const r of [...scene.regions].sort((a,b)=>a.grid.originZ-b.grid.originZ||a.grid.originX-b.grid.originX)){if(custom?.(r))continue;
    const [x,y]=P(r.grid.originX-512,r.grid.originZ-512);c.drawImage(r.settled,x,y-r.padM*view.s,1024*view.s,(1024+r.padM)*view.s);
  }
  const damage=scene.damage.slice();
  for(const j of jobs.values())if(!scene.patches.has(j.after.id))damage.push(bounds(j.after));
  const now=performance.now();
  for(const rect of damage){
    const [x,y]=P(rect[0],rect[1]);c.save();c.beginPath();c.rect(x,y,(rect[2]-rect[0])*view.s,(rect[3]-rect[1])*view.s);c.clip();c.fillStyle=clearColour;c.fillRect(x,y,(rect[2]-rect[0])*view.s,(rect[3]-rect[1])*view.s);
    for(const r of scene.regions){const q=P(r.grid.originX-512,r.grid.originZ-512);c.drawImage(r.ground,q[0],q[1],1024*view.s,1024*view.s);}
    const selected=new Set();for(const k of keys(rect))for(const id of scene.bins.get(k)??[])selected.add(id);
    const list=[...selected].map(id=>scene.buildings.get(id)).filter(b=>intersects(b.box,rect)).sort((a,b)=>a.sortZ-b.sortZ||a.id.localeCompare(b.id));
    for(const b of list){const j=jobs.get(b.id);let h=b.h;if(j){const t=now-j.t0;const fraction=Math.max(0,Math.min(1,(t-animationTime.footprintMs)/animationTime.extrusionMs));h=(j.before?.h??0)+(j.after.h-(j.before?.h??0))*(1-(1-fraction)**3);if(fraction===1)jobs.delete(b.id);}drawBuilding(c,b,P,view.s,h);}
    c.restore();
  }
}
