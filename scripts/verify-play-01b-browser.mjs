import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const out={task:'PLAY-01B actual browser interaction and transitions',testedAt:new Date().toISOString(),checks:[],cases:[],errors:[]};
const check=(id,text,pass,detail=null)=>{out.checks.push({id,text,pass:!!pass,detail});console.log(`${pass?'PASS':'FAIL'} ${id} ${text}`);if(!pass)console.log(JSON.stringify(detail));};
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1});
const open=async query=>{const p=await context.newPage();p.on('pageerror',e=>out.errors.push(e.message));p.on('console',e=>{if(e.type()==='error')out.errors.push(e.text());});await p.goto(`http://127.0.0.1:4460/experiments/play-01b/index.html${query}`);await p.waitForFunction(()=>window.__playB?.state.ready&&!window.__playB.state.busy,null,{timeout:180000});return p;};
const settled=p=>p.waitForFunction(()=>__playB.settled(),null,{timeout:120000});const hash=p=>p.evaluate(()=>__playB.state.hash);
const point=(p,q)=>p.evaluate(q=>__playB.toScreen(q),q);
async function sequence(p,name,owner=null){
 const target=await p.evaluate(owner=>{const g=__playB;const c=g.scene.candidates.filter(c=>(!owner||c.owner===owner)&&c.floors>0&&c.floors<c.maxFloors).sort((a,b)=>Math.hypot(a.position.x-g.scene.origin.x,a.position.z-g.scene.origin.z)-Math.hypot(b.position.x-g.scene.origin.x,b.position.z-g.scene.origin.z))[0];g.focus(c.position,500);return c;},owner);
 const q=await point(p,target.position);const initial=await hash(p);await p.mouse.click(q.x,q.y);await p.waitForFunction(()=>__playB.state.eventCount===1);await settled(p);const afterTouch=await hash(p);
 check(`${name}-touch`,'click commits one actual local building change',initial!==afterTouch);
 const before=await p.evaluate(()=>__playB.metrics.commits.length);await p.mouse.move(q.x,q.y);await p.mouse.down();await p.waitForFunction(n=>__playB.metrics.commits.length>=n+2,before);
 await p.mouse.move(q.x+45,q.y+12,{steps:5});await p.waitForFunction(()=>__playB.metrics.commits.at(-1).direction.x>.2);await p.mouse.move(q.x-45,q.y+9,{steps:6});await p.waitForFunction(()=>__playB.metrics.commits.at(-1).direction.x<-.2);
 const held=await p.evaluate(n=>({held:__playB.held,entries:__playB.metrics.commits.slice(n),queue:__playB.scheduler.metrics}),before);await p.mouse.up();await settled(p);
 check(`${name}-pull`,'one held pointer commits multiple independent targets and reverses direction before release',held.held&&held.entries.length>=3&&new Set(held.entries.map(c=>c.target.parcelId)).size===held.entries.length&&held.entries.some(c=>c.direction.x>.2)&&held.entries.some(c=>c.direction.x<-.2),held);
 const final=await hash(p),posts=await p.evaluate(()=>__playB.messages());await p.click('#replay');await p.click('#skip');await settled(p);
 check(`${name}-playback`,'construction replay/skip changes no geometry and sends no generation request',await hash(p)===final&&await p.evaluate(()=>__playB.messages())===posts);
 await p.click('#undo');await settled(p);check(`${name}-undo`,'gesture Undo restores the exact post-Touch world',await hash(p)===afterTouch);
 const metrics=await p.evaluate(()=>__playB.metrics);out.cases.push({name,initialHash:initial,afterTouchHash:afterTouch,metrics});return{target,afterTouch};
}
try{
 const a=await open('?seed=6202&discovery=0');const sa=await sequence(a,'A');
 const before=await hash(a);const oldBitmap=await a.evaluate(()=>{window.__oldBitmap=__playB.scene.regions[0].ground;return __oldBitmap.width;});
 await a.click('#undo');await settled(a);check('dispose','obsolete bitmap resources are explicitly closed after scene replacement',oldBitmap>0&&await a.evaluate(()=>{const closed=__oldBitmap.width===0;delete window.__oldBitmap;return closed;}));
 const old=await hash(a);await a.evaluate(()=>{void __playB.requestWorld('create',{config:{worldSeed:1009,originDNA:'manhattanGrid',discovery:false}});setTimeout(()=>void __playB.requestWorld('create',{config:{worldSeed:6202,originDNA:'manhattanGrid',discovery:false}}),30);});
 const ox=await a.evaluate(()=>__playB.view.ox);await a.mouse.move(600,500);await a.mouse.down({button:'right'});await a.mouse.move(700,540,{steps:10});await a.mouse.up({button:'right'});
 check('navigate-pending','the committed world remains navigable and unchanged during real initialization',await a.evaluate(x=>__playB.view.ox!==x&&__playB.state.hash===__playB.state.hash,ox)&&await hash(a)===old);
 await settled(a);const stale=await a.evaluate(()=>({discarded:__playB.metrics.discarded,seed:__playB.state.config.worldSeed,transitions:__playB.metrics.transitions}));
 check('latest-request','superseded preparation cannot overwrite the latest requested world',stale.discarded>=1&&stale.seed===6202&&await hash(a)===old,stale);
 await a.close();
 const b=await open('?seed=1009&discovery=0');await sequence(b,'B');await b.close();
 const c=await open('?seed=6202');const init=await hash(c);const owners=await c.evaluate(()=>[...new Set(__playB.scene.candidates.map(c=>c.owner))]);
 check('two-dna','the same live world contains two real city graphs and actual canal edges',await c.evaluate(()=>__playB.scene.regions.length===2&&__playB.scene.regions.some(r=>r.roads.some(e=>e.k==='canal'))&&__playB.scene.integration.status.includes('not integrated')));
 await c.evaluate(()=>__playB.focus({x:-4096,z:512},2400));await c.mouse.move(5,950);await c.screenshot({path:'docs/assets/screenshots/procedural-mini-world/play-01b-discovery-after.png'});
 const target=await c.evaluate(owner=>{const g=__playB;const p=g.scene.candidates.find(c=>c.owner===owner&&c.floors>0&&c.floors<c.maxFloors);g.focus(p.position,500);return p;},owners[1]);
 const q=await point(c,target.position);await c.mouse.click(q.x,q.y);await c.waitForFunction(()=>__playB.state.eventCount===1);await settled(c);
 check('venice-touch','the same solver works on the second city, with actual canal/street parcel ownership',await hash(c)!==init);
 await c.click('#undo');await settled(c);
 const candidates=await c.evaluate(()=>__playB.scene.candidates.filter(c=>c.floors>0&&c.floors<c.maxFloors).map(c=>({owner:c.owner,position:c.position,id:c.id})));
 let pair=null,dist=Infinity;for(const x of candidates.filter(x=>x.owner===owners[0]))for(const y of candidates.filter(y=>y.owner===owners[1])){const d=Math.hypot(x.position.x-y.position.x,x.position.z-y.position.z);if(d<dist){dist=d;pair=[x,y];}}
 const mid={x:(pair[0].position.x+pair[1].position.x)/2,z:(pair[0].position.z+pair[1].position.z)/2};await c.evaluate(p=>__playB.focus(p,Math.max(500,Math.hypot(p.a.x-p.b.x,p.a.z-p.b.z)*2)),{...mid,a:pair[0].position,b:pair[1].position});
 const frames=[];const cdp=await context.newCDPSession(c);cdp.on('Page.screencastFrame',event=>{frames.push({at:event.metadata.timestamp,data:event.data});void cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId});});
 await cdp.send('Page.startScreencast',{format:'jpeg',quality:60,maxWidth:1440,maxHeight:1000,everyNthFrame:4});
 const start=await point(c,pair[0].position);const end=await point(c,pair[1].position);await c.mouse.move(start.x,start.y);await c.mouse.down();await c.waitForFunction(()=>__playB.metrics.commits.length>=3);
 await c.mouse.move(end.x,end.y,{steps:12});await c.waitForFunction(owner=>__playB.metrics.commits.some(e=>e.target.owner===owner&&e.heldAtCommit),owners[1]);
 await c.screenshot({path:'docs/assets/screenshots/procedural-mini-world/play-01b-pull-held-after.png'});await c.mouse.move(start.x,start.y,{steps:10});await c.waitForTimeout(250);
 const held=await c.evaluate(()=>({held:__playB.held,entries:__playB.metrics.commits.filter(e=>e.interaction==='pull'),queue:__playB.scheduler.metrics}));await c.mouse.up();await settled(c);await cdp.send('Page.stopScreencast');
 check('cross-cell-hold','one real hold commits legal parcels across both technical cells/city roots',held.held&&new Set(held.entries.map(e=>e.target.owner)).size===2&&held.entries.length>2,{...held,nearestParcelDistanceM:dist});
 check('queue','continuous input stays bounded to one executing and one replaceable pending operation',held.queue.maxInFlight===1&&held.queue.maxPending===1,held.queue);
 const history=await c.evaluate(()=>__playB.exportWorlds());await writeFile('experiments/play-01b/evidence/browser-history.json',JSON.stringify(history,null,2));
 const recording=`<!doctype html><meta charset="utf-8"><title>PLAY-01B real continuous-growth recording</title><style>body{margin:16px;background:#222;color:white;font:14px system-ui}img{max-width:100%;display:block}input{width:75%}</style><h1>PLAY-01B · recorded browser frames</h1><button id="play">Play / pause</button><input id="time" type="range" min="0" max="${frames.length-1}" value="0"><span id="stamp"></span><img id="frame"><script>const frames=${JSON.stringify(frames)};let playing=false,index=0,start=0;function show(i){index=i;frame.src='data:image/jpeg;base64,'+frames[i].data;time.value=i;stamp.textContent=((frames[i].at-frames[0].at)*1000).toFixed(0)+' ms';}play.onclick=()=>{playing=!playing;start=performance.now()-(frames[index].at-frames[0].at)*1000;};time.oninput=()=>{playing=false;show(+time.value);};function tick(t){if(playing){const elapsed=(t-start)/1000;while(index+1<frames.length&&frames[index+1].at-frames[0].at<=elapsed)index++;show(index);if(index===frames.length-1)playing=false;}requestAnimationFrame(tick);}show(0);requestAnimationFrame(tick);</script>`;
 await writeFile('docs/assets/screenshots/procedural-mini-world/play-01b-continuous-growth.html',recording);
 check('recording','a real screencast records more than one accepted commit during one held pointer',frames.length>4&&held.entries.length>2,{frames:frames.length});
 const final=await hash(c);await c.click('#undo');await settled(c);check('discovery-undo','undo restores both source owners after the cross-cell held gesture',await hash(c)===init);
 const beforeDraft=await hash(c);await c.click('#settings summary');await c.fill('#seed','1009');check('draft','draft Seed does not mutate the active world',await hash(c)===beforeDraft);await c.click('#create');await c.waitForFunction(()=>__playB.state.config.worldSeed===1009&&!__playB.state.busy,null,{timeout:180000});
 await c.click('#settings summary');await c.fill('#seed','6202');await c.selectOption('#dna','veniceWaterNetwork');await c.click('#create');await c.waitForFunction(()=>__playB.state.config.originDNA==='veniceWaterNetwork'&&!__playB.state.busy,null,{timeout:180000});check('origin-dna','Origin DNA remains independent of Seed and creates a distinct two-source recipe',await c.evaluate(()=>__playB.state.config.worldSeed===6202&&__playB.scene.sources[0].dna==='veniceWaterNetwork'));
 out.layout=[];for(const width of [1440,1024,768,390,320]){await c.setViewportSize({width,height:900});await c.waitForTimeout(50);out.layout.push(await c.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,height:document.querySelector('canvas').getBoundingClientRect().height,controls:[...document.querySelectorAll('nav>button:not([hidden]),summary')].map(e=>{const r=e.getBoundingClientRect();return{x:r.x,right:r.right,height:r.height};})})));}
 check('responsive','main controls and canvas remain usable at five widths',out.layout.every(l=>!l.overflow&&l.height>250&&l.controls.every(b=>b.x>=0&&b.right<=l.width&&b.height>=44)),out.layout);
 const beforeMotion=await hash(c);await c.emulateMedia({reducedMotion:'reduce'});await c.waitForFunction(()=>document.getElementById('animation').getAttribute('aria-pressed')==='false');check('motion','reduced-motion change settles presentation without changing geometry',await hash(c)===beforeMotion);
 out.discoveryMetrics=await c.evaluate(()=>__playB.metrics);out.recordedHash=final;await c.close();check('errors','no browser errors',!out.errors.length,out.errors);
}catch(error){check('HARNESS',error.message,false,error.stack);}finally{await browser.close();}
await writeFile('experiments/play-01b/evidence/browser-verification.json',JSON.stringify(out,null,2));console.log(`${out.checks.filter(c=>c.pass).length}/${out.checks.length} browser checks passed`);process.exit(out.checks.every(c=>c.pass)?0:1);
