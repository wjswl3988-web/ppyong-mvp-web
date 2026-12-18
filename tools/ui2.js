const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,vp] of [['p',{width:412,height:780}],['l',{width:844,height:390}]]){
const p=await b.newPage({viewport:vp,hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push('C:'+m.text())});
await p.goto('http://localhost:8765/?dbg=1&sp');await p.waitForTimeout(600);
await p.evaluate(()=>{document.getElementById('title-overlay')?.classList.add('gone')});
await p.waitForTimeout(2500);
await p.screenshot({path:`${process.env.S}/s/lobby_${n}.png`});
await p.click('#lb-start');await p.waitForTimeout(700);
await p.evaluate(()=>document.getElementById('btn-pick-cat').click());await p.waitForTimeout(500);
await p.screenshot({path:`${process.env.S}/s/tut_${n}.png`});
for(let i=0;i<4;i++){await p.click('#tut-next');await p.waitForTimeout(150);}
const r=await p.evaluate(()=>{const g=window.__game;const o={tut:g.tutOpen,state:g.state,rule:g.rule.id,sc:g.SUMMON_COST};
 document.getElementById('btn-speed').click();document.getElementById('btn-speed').click();o.speed=g.timeScale;
 g.gold=2000;for(let i=0;i<8;i++)g._summonUnit();
 for(let i=0;i<30*130;i++){g._advance(1/30);if(g.state==='gameover')break;}
 o.state=g.state;o.wave=g.wave;o.time=g.runTime|0;return o;});
console.log(n,JSON.stringify(r));
await p.waitForTimeout(400);
await p.screenshot({path:`${process.env.S}/s/res_${n}.png`});
const rv=await p.evaluate(()=>{const g=window.__game;const vis=!document.getElementById('btn-revive').classList.contains('hidden');g._revive();return {vis,st:g.state,rev:g.revives}});
console.log(n,'revive',JSON.stringify(rv),errs.slice(0,4));
await p.evaluate(()=>{const g=window.__game;g.state='gameover';g._resultShown=false;g._syncHud()});
await p.click('#btn-restart');await p.waitForTimeout(300);
console.log(n,'after restart',await p.evaluate(()=>{const g=window.__game;return {st:g.state,f:g.faction,wave:g.wave,gold:g.gold}}));
await p.close();}
await b.close();})();
