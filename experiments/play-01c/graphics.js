// PLAY-01C copy of play-01b/graphics.js: identical bitmap layout; only the building tone comes from ./palette.js.
import { drawRoads, southOrder } from '../directional-growth/construction.js';
import { drawBuilding } from './palette.js';
const path = (c, a, T) => { c.beginPath(); for (let i=0;i<a.length;i+=2) { const q=T(a[i],a[i+1]); if(i)c.lineTo(...q);else c.moveTo(...q); } c.closePath(); };
// Rendering work runs in the generation worker. Only completed bitmaps are transferred to the UI.
export function graphics(scene) {
  let bytes = 0; const PAD = 160;
  for (const r of scene.regions) {
    const raster = new OffscreenCanvas(r.n, r.n); raster.getContext('2d').putImageData(new ImageData(r.image, r.n, r.n),0,0);
    r.terrain = raster.transferToImageBitmap(); delete r.image;
    const ground = new OffscreenCanvas(1024,1024); const c=ground.getContext('2d'); c.drawImage(r.terrain,0,0,1024,1024);
    const T=(x,z)=>[x-r.grid.originX+512,z-r.grid.originZ+512]; drawRoads(c,r.roads,T,1);
    c.strokeStyle='#22252b24';c.lineWidth=.45;for(const p of r.parcels){path(c,p,T);c.stroke();}
    r.ground=ground.transferToImageBitmap();
    const settled=new OffscreenCanvas(1024,1024+PAD);const s=settled.getContext('2d');s.drawImage(r.ground,0,PAD);
    const bs=scene.buildings.filter(b=>b.p[0]>=r.grid.originX-512&&b.p[0]<r.grid.originX+512&&b.p[1]>=r.grid.originZ-512&&b.p[1]<r.grid.originZ+512);
    for(const i of southOrder(bs))drawBuilding(s,bs[i],(x,z)=>[x-r.grid.originX+512,z-r.grid.originZ+512+PAD],1,bs[i].h);
    r.settled=settled.transferToImageBitmap();r.padM=PAD;
    bytes+=(r.n*r.n+1024*1024+1024*(1024+PAD))*4;
  }
  return bytes;
}
export function transfers(scene) {
  const list=[];const seen=new Set();
  const visit=v=>{if(!v||typeof v!=='object')return;if(v instanceof ImageBitmap){list.push(v);return;}if(ArrayBuffer.isView(v)){if(!seen.has(v.buffer)){list.push(v.buffer);seen.add(v.buffer);}return;}for(const x of Object.values(v))visit(x);};visit(scene);return list;
}
