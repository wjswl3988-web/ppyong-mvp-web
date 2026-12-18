const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,vp] of [['l',{width:844,height:390}],['p',{width:412,height:780}]]){
const p=await b.newPage({viewport:vp,hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.addInitScript(()=>sessionStorage.setItem('ppyong_skip_splash','1'));
await p.goto('http://localhost:8765/?dbg=1');await p.waitForTimeout(900);
await p.evaluate(()=>document.getElementById('lobby-overlay')?.classList.add('gone'));
await p.evaluate(()=>{const g=window.__game;g.startStory('t1','cat',{skipIntro:true});g._advance(.05);g._summonUnit();g._summonUnit();g._advance(.05);g._advance(.05);});
await p.waitForTimeout(500);await p.screenshot({path:`${process.env.S}/s/t3_${n}.png`});
console.log(n,errs, await p.evaluate(()=>document.getElementById('btn-synth-unit').className));await p.close();}
await b.close();})();
