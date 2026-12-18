const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,vp] of [['p',{width:412,height:780}],['w',{width:945,height:825}],['l',{width:844,height:390}]]){
const p=await b.newPage({viewport:vp,hasTouch:n!=='w',isMobile:n!=='w'});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.addInitScript(()=>sessionStorage.setItem('ppyong_skip_splash','1'));
await p.goto('http://localhost:8765/');await p.waitForTimeout(1800);
await p.screenshot({path:`${process.env.S}/s/lbm_${n}.png`});console.log(n,errs);await p.close();}
await b.close();})();
