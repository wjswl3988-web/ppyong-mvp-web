const { chromium } = require('playwright');
const [diff,policy,N,RULE,MODE]=[process.argv[2],process.argv[3],+process.argv[4],+process.argv[5],process.argv[6]];
(async()=>{
const b=await chromium.launch(); const res=[];
for(let i=0;i<N;i++){
 const p=await b.newPage({viewport:{width:844,height:390}}); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 await p.addInitScript(([R,M])=>{window.__MODE=M;const RD=Date;const off=R*86400000;const day=Math.floor(RD.now()/86400000);const target=(Math.ceil(day/7)*7+R-0)*86400000;class D extends RD{constructor(...a){if(a.length===0)super(target+ (RD.now()%86400000)+43200000-43200000);else super(...a);}static now(){return target+(RD.now()%86400000);}}window.Date=D;},[RULE,MODE]);
 await p.addInitScript(d=>{localStorage.setItem('ppyong_diff_v1',JSON.stringify(d));localStorage.setItem('ppyong_tut_v1','true');localStorage.setItem('ppyong_mode_v1',JSON.stringify(window.__MODE||'full'));},diff);
 await p.goto('http://localhost:8765/?dbg=1'); await p.waitForTimeout(500);
 const r=await p.evaluate(({policy,faction})=>{
  const g=window.__game; g.applyDifficulty&&g.applyDifficulty(); g._selectFaction(faction,{resetBoard:true});
  const base={common:80,rare:120,epic:200,legendary:320,mythic:480};
  const cost=(gid,l)=>Math.round(base[gid]*(1+l*0.6)/10)*10;
  const used=()=>g.track.slots.filter(s=>s.unit).length;
  const dist=()=>{const c={};for(const s of g.track.slots)if(s.unit)c[s.unit.grade]=(c[s.unit.grade]||0)+s.unit.stack;return c;};
  const rank={common:0,rare:1,epic:2,legendary:3,mythic:4,transcendent:5};
  const craftedBy={};const anom=[];let revived=null;let t=0,crafts=0,merges=0,sells=0,fullWave=null,hoardWave=null,maxGold=0,lastW=0,bossT={},waves=[],stuck=0;
  const bossEnemyMax={};
  while(g.state!=='gameover'&&t<45*60*30){
   if(g.state==='merc_pick') g._pickMercenary(g.mercOffers.sort((a,b)=>rank[b.grade]-rank[a.grade])[0].id);
   if(g.state==='merc_make_room'){const sl=g.track.slots.filter(s=>s.unit).sort((a,b)=>rank[a.unit.grade]-rank[b.unit.grade]||a.unit.stack-b.unit.stack)[0];g.unitManager.removeUnit(sl,g.track);g.gold+=25;g._pickMercenary(g.pendingMercDefId);}
   if(g.state==='running'&&t%10===0){
    for(let k=0;k<40;k++){
      const cr=g.unitManager.getCraftableRecipes(g.faction); if(cr.length){const rc=cr[Math.floor(Math.random()*cr.length)];const rid=rc.result||rc.id||rc.resultId;craftedBy[rid]=(craftedBy[rid]||0)+1;g._craftRecipe(rc);crafts++;continue;}
      const sy=g.track.slots.find(s=>s.unit&&s.unit.canRandomSynthesize); if(sy){g.selectedSlotId=sy.id;g._synthesizeSelectedSlot();merges++;continue;}
      break;}
    const smart=policy!=='nolab'&&policy!=='simple';
    let guard=0;
    while(guard++<30){
      const full=used()>=18;
      if(full&&g.gold>=50&&smart){ // free a slot: sell lowest-grade single
        const sl=g.track.slots.filter(s=>s.unit).sort((a,b)=>rank[a.unit.grade]-rank[b.unit.grade]||a.unit.stack-b.unit.stack)[0];
        if(rank[sl.unit.grade]<=1){g.unitManager.removeUnit(sl,g.track);g.gold+=25;sells++;}
      } else if(full&&!smart&&g.gold>=50){ const sl=g.track.slots.find(s=>s.unit&&s.unit.grade==='common'); if(sl){g.unitManager.removeUnit(sl,g.track);g.gold+=25;sells++;} }
      if(used()>=18&&fullWave===null)fullWave=g.wave;
      if(policy==='labfirst'&&used()>=6){const d0=dist();let bb=null;for(const gid of Object.keys(d0)){if(!base[gid])continue;const l=g.research.atk[gid]||0;if(l>=10)continue;const c=cost(gid,l);const sc=d0[gid]*rank[gid==='common'?'rare':gid]/c;if(g.gold>=c&&(!bb||sc>bb.sc))bb={gid,sc};}if(bb){g._buyResearchAtk(bb.gid);continue;}}
      const before=g.gold; if(g.gold>=50){g._summonUnit(); if(g.gold!==before) continue;}
      // lab
      if(policy!=='nolab'){
        const d=dist(); let best=null;
        for(const gid of Object.keys(d)){ if(!base[gid])continue; const l=g.research.atk[gid]||0; if(l>=10)continue; const c=cost(gid,l); const score=d[gid]*rank[gid==='common'?'rare':gid]/c; if(g.gold>=c+(smart?0:150)&&(!best||score>best.score))best={gid,score}; }
        if(best){g._buyResearchAtk(best.gid);continue;}
      }
      break;}
    if(g.gold>1000&&hoardWave===null)hoardWave=g.wave; maxGold=Math.max(maxGold,g.gold);
   }
   if(g.state==='running'&&t%90===0){
     const sl=g.track.slots.filter(x=>x.unit);
     if(sl.length&&Math.random()<0.3){const x=sl[Math.floor(Math.random()*sl.length)];g.selectedSlotId=x.id;if(Math.random()<.5)g._rerollSelectedUnit();else if(g.unitManager.warehouse.length<6){g._storeSelectedUnit();}}
     if(g.unitManager.warehouse.length&&used()<14&&Math.random()<.5)g._retrieveFromWarehouse(0);
     if(!(g.gold>=0)||!isFinite(g.gold))anom.push('gold '+g.gold+' w'+g.wave);
   }
   if(g.state==='gameover'&&!g.victory&&g.revives<1){g._revive();revived=g.wave;}
   g._advance(1/30); t++;
   if(g.state==='running'&&g.wave%10===0){bossEnemyMax[g.wave]=Math.max(bossEnemyMax[g.wave]||0,g.enemyManager.count);}
   if(g.wave!==lastW){lastW=g.wave;waves.push(g.enemyManager.count);}
   if(g.wave>=g.MAX_WAVE&&g.enemyManager.count===0&&g.waveTimer<=0)break;
  }
  const fin={};for(const sl of g.track.slots)if(sl.unit)fin[sl.unit.defId]=(fin[sl.unit.defId]||0)+sl.unit.stack;return {anom,revived,rule:g.rule.id,maxW:g.MAX_WAVE,victory:g.victory,craftedBy,fin,faction:g.faction,wave:g.wave,state:g.state,t:(t/30)|0,crafts,merges,sells,fullWave,hoardWave,maxGold:maxGold|0,lab:g.research.atk,dist:dist(),waves,bossEnemyMax};
 },{policy,faction:i%2?'dog':'cat'});
 r.errs=errs; res.push(r); await p.close();
}
console.log(JSON.stringify({diff,policy,res}));
await b.close();})();
