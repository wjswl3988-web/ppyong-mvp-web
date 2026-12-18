const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:412,height:780},hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.addInitScript(()=>{localStorage.ppyong_tut_v1='true'});
await p.goto('http://localhost:8765/?dbg=1&sp');await p.waitForTimeout(600);
await p.evaluate(()=>document.getElementById('title-overlay')?.classList.add('gone'));
await p.waitForTimeout(1500);
await p.click('#lb-start');await p.waitForTimeout(500);
await p.evaluate(()=>document.getElementById('btn-pick-cat').click());await p.waitForTimeout(500);
for(const [id,tag] of [['cat_tuxedo_007','long'],['cat_exotic_boxer','short'],['cat_tuxedo','base']]){
await p.evaluate(async(id)=>{const g=window.__game;g.unitManager.addOrStackUnit(id,g.track,{preferredSlot:g.track.slots[7]});g.selectedSlotId=g.track.slots[7].id;},id);
await p.waitForTimeout(300);
await p.screenshot({path:`${process.env.S}/s/rng_${tag}.png`});
await p.evaluate(()=>{const g=window.__game;g.track.slots[7].unit=null;});
}
console.log(errs);await b.close()})();
