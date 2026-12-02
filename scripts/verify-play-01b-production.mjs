import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const out={testedAt:new Date().toISOString(),errors:[],checks:[]};
try {
 const p=await browser.newPage();p.on('pageerror',e=>out.errors.push(e.message));
 await p.goto('http://127.0.0.1:4461/experiments/play-01b/index.html');await p.waitForFunction(()=>window.__playB?.state.ready&&!__playB.state.busy,null,{timeout:180000});
 const initial=await p.evaluate(()=>({hash:__playB.state.hash,regions:__playB.scene.regions.length,canals:__playB.scene.regions.flatMap(r=>r.roads).filter(e=>e.k==='canal').length}));
 out.checks.push({name:'built worker and two-city world initialize',pass:initial.regions===2&&initial.canals>0,detail:initial});
 const q=await p.evaluate(()=>{const g=__playB,c=g.scene.candidates.find(c=>c.floors>0&&c.floors<c.maxFloors);g.focus(c.position,500);return g.toScreen(c.position);});
 await p.mouse.click(q.x,q.y);await p.waitForFunction(()=>__playB.state.eventCount===1&&__playB.settled());
 out.checks.push({name:'production Touch commits actual geometry',pass:await p.evaluate(h=>__playB.state.hash!==h,initial.hash)});
 await p.click('#undo');await p.waitForFunction(()=>__playB.settled());
 out.checks.push({name:'production Undo restores exact state',pass:await p.evaluate(h=>__playB.state.hash===h,initial.hash)});
 out.checks.push({name:'no production runtime errors',pass:out.errors.length===0});
} finally {await browser.close();}
await writeFile('experiments/play-01b/evidence/production-verification.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out));if(out.checks.some(c=>!c.pass))process.exitCode=1;
