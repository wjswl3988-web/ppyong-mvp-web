const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();
for(const [n,vp] of [['p',{width:412,height:780}],['l',{width:844,height:390}]]){
const p=await b.newPage({viewport:vp,hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:8765/?dbg=1');await p.waitForTimeout(3500);
await p.screenshot({path:`${process.env.S}/s/st_lobby_${n}.png`});
await p.click('#lb-story');await p.waitForTimeout(400);
await p.screenshot({path:`${process.env.S}/s/st_list_${n}.png`});
await p.click('[data-st="s3"]').catch(()=>{});
// s3 is locked at first -> click s1
await p.click('[data-st="s1"]');await p.waitForTimeout(900);
await p.screenshot({path:`${process.env.S}/s/st_dlg_${n}.png`});
for(let i=0;i<4;i++){await p.click('#sd-next').catch(()=>{});await p.waitForTimeout(150);}
await p.waitForTimeout(300);
await p.screenshot({path:`${process.env.S}/s/st_bar_${n}.png`});
console.log(n,await p.evaluate(()=>({st:window.__game.state,tut:window.__game.tutOpen,bar:document.getElementById('story-bar').className,cur:document.getElementById('sb-cur').textContent})),errs);
await p.close();}
// flow test both factions
for(const f of ['cat','dog']){
const p=await b.newPage({viewport:{width:412,height:780}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:8765/?dbg=1');await p.waitForTimeout(600);
const r=await p.evaluate(async(f)=>{const g=window.__game;const out=[];
 const run=(sec)=>{for(let i=0;i<sec*30&&g.state==='running';i++)g._advance(1/30);};
 // s1
 g.startStory('s1',f,{skipIntro:true});g.gold=999;for(let i=0;i<3;i++)g._summonUnit();run(80);out.push(['s1',g.state,g._storyDone]);
 g.startStory('s2',f,{skipIntro:true});let sl=g.track.slots.find(x=>x.unit&&x.unit.canRandomSynthesize);g.selectedSlotId=sl.id;g._synthesizeSelectedSlot();run(130);out.push(['s2',g.state,g._storyDone]);
 g.startStory('s3',f,{skipIntro:true});for(let k=0;k<5;k++){const c=g.unitManager.getCraftableRecipes(g.faction);if(c.length)g._craftRecipe(c[0]);}run(130);out.push(['s3',g.state,g._storyDone,g.stats.craft]);
 g.startStory('s4',f,{skipIntro:true});for(let k=0;k<12;k++){const c=g.unitManager.getCraftableRecipes(g.faction);if(c.length)g._craftRecipe(c[0]);}run(200);out.push(['s4',g.state,g._storyDone,g.stats.craft,g.wave]);
 g.startStory('s5',f,{skipIntro:true});g._buyResearchAtk('common');let s5=g.track.slots.find(x=>x.unit);g.selectedSlotId=s5.id;g.gold=999;g._rerollSelectedUnit();g._summonUnit();g._summonUnit();s5=g.track.slots.find(x=>x.unit);g.selectedSlotId=s5.id;g._storeSelectedUnit();s5=g.track.slots.find(x=>x.unit);g.selectedSlotId=s5.id;g._sellSelectedUnit();run(3);out.push(['s5',g.state,g._storyDone,JSON.stringify(g.stats)]);
 g.startStory('s6',f,{skipIntro:true});g.wave=10;g.enemyManager.setWave(10);const bo=g.enemyManager.spawnBoss(g.track);bo.takeDamage(1e9);g._onEnemyKilled(bo,null);out.push(['s6',g.state,g._storyDone,document.getElementById('sr-title').textContent,!document.getElementById('sr-next').classList.contains('hidden')]);
 return out;},f);
console.log(f,JSON.stringify(r),errs);await p.close();}
await b.close();})();
