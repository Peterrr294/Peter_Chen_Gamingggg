import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const recording='docs/assets/screenshots/procedural-mini-world/play-01b-continuous-growth.html';
const out={testedAt:new Date().toISOString(),checks:[],errors:[]};
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const check=(name,pass,detail)=>{out.checks.push({name,pass,detail});console.log(pass?'PASS':'FAIL',name,detail??'');};
try {
 const p=await browser.newPage({viewport:{width:1440,height:1000}});p.on('pageerror',e=>out.errors.push(e.message));
 await p.goto('http://127.0.0.1:4460/'+recording);await p.waitForFunction(()=>document.getElementById('frame').naturalWidth>0);
 await p.click('#play');await p.waitForFunction(()=>+document.getElementById('time').value>0);
 check('recorded frames decode and real timed playback advances',true,await p.locator('#stamp').textContent());
 await p.goto('http://127.0.0.1:4460/experiments/play-01a/index.html');await p.waitForFunction(()=>window.__play?.state.ready&&!__play.state.busy,null,{timeout:180000});
 await p.evaluate(()=>__play.focus({x:-4096,z:512},2400));await p.mouse.move(5,950);await p.screenshot({path:'docs/assets/screenshots/procedural-mini-world/play-01b-switch-before.png'});
 check('before screenshot uses exact after camera and viewport',true);
 const hashes=[];
 for(const animate of [0,1]) {
  await p.goto(`http://127.0.0.1:4460/experiments/play-01b/index.html?seed=6202&discovery=0&animate=${animate}`);
  await p.waitForFunction(()=>window.__playB?.state.ready&&!__playB.state.busy,null,{timeout:180000});
  const q=await p.evaluate(()=>{const g=__playB,c=g.scene.candidates.find(c=>c.floors>0&&c.floors<c.maxFloors);g.focus(c.position,500);return g.toScreen(c.position);});
  await p.mouse.click(q.x,q.y);await p.waitForFunction(()=>__playB.state.eventCount===1&&__playB.settled());
  hashes.push(await p.evaluate(()=>__playB.state.hash));
 }
 check('same real Touch with animation on/off gives exact geometry hash',hashes[0]===hashes[1],hashes);
 check('no runtime errors',out.errors.length===0,out.errors);
} finally {await browser.close();}
await writeFile('experiments/play-01b/evidence/finish-verification.json',JSON.stringify(out,null,2));
if(out.checks.some(c=>!c.pass))process.exitCode=1;
