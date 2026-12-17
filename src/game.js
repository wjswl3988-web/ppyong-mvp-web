import { getDifficulty, getSettings, recordRun } from './lobby.js';
import { LoopTrack } from './track.js';
import { EnemyManager } from './enemy.js';
import { UnitManager, Unit } from './unit.js';
import { ProjectileManager } from './projectile.js';
import { RhythmEngine } from './rhythm.js';
import { EffectsManager } from './effects.js';
import { HeroDuo } from './heroes.js';
import { Renderer } from './renderer.js';
import { AUGMENT_MAP, rollRandomAugments, ENABLE_AUGMENTS } from './augments.js';
import {
  GRADES,
  UNIT_MAP,
  RECIPES,
  getUnitsByFaction,
  getRecipesForFaction,
  rollBossReward,
  BOSS_REWARD_TIERS,
  preloadAllUnitSprites,
  RESEARCH_ATK_PER_LEVEL,
  RESEARCH_MAX_ATK_LEVEL,
  RESEARCH_LUCK_COSTS,
  RESEARCH_MAX_LUCK,
  researchAtkCost,
  getSummonRates,
  COMMON_MIN_RATE,
  SUMMON_UNLOCK_WAVE,
} from './roster.js';
import { preloadFiveStepAssets } from './animator.js';

/**
 * Game — 5등급 41종 캐릭터 + 1칸 3중첩 + 드래그 합치기/스왑 + 랜덤 3합성 + 확정 조합 레시피 통합 컨트롤러
 */
export class Game {
  constructor({ canvas, ui }) {
    this.ENEMY_LIMIT = 50;
    this.WAVE_DURATION = 30.0;
    this.INITIAL_GOLD = 150;
    this.SUMMON_COST = 50;
    this.KILL_GOLD = 5;
    this.BOSS_KILL_GOLD = 200;
    this.MAX_WAVE = 40;
    this.BOSS_INTERVAL = 10;
    this.BOSS_TIME_LIMIT = 60; // 보스 웨이브 타임어택(초)
    this.gameOverReason = '';
    this.victory = false;
    this.WAVE_BASE_REWARD = 100;
    this.WAVE_CLEAR_MAX_BONUS = 50;
    this.REROLL_COST = 30;

    this.canvas = canvas;
    this.ui = ui;

    preloadAllUnitSprites();
    preloadFiveStepAssets();

    this.track = new LoopTrack();
    const diff = getDifficulty();
    this.enemyManager = new EnemyManager({
      baseSpawnInterval: 0.85,
      baseSpeed: 120 * diff.speed,
      baseMaxHp: Math.round(100 * diff.hp),
    });
    this.unitManager = new UnitManager();
    this.projectileManager = new ProjectileManager();
    this.rhythm = new RhythmEngine({ bpm: 120, feverDuration: 8.0 });
    this.effects = new EffectsManager();
    this.heroDuo = new HeroDuo();
    this.renderer = new Renderer(canvas);

    // 'faction_select' | 'running' | 'paused' | 'augment_pick' | 'augment_equip' | 'merc_pick' | 'merc_make_room' | 'gameover'
    this.state = 'faction_select';
    this.faction = 'dog'; // 'cat' (냥아치 파) | 'dog' (개야치 파)
    this.gold = this.INITIAL_GOLD;
    this.wave = 1;
    this.waveTimer = this.WAVE_DURATION;
    this.totalKills = 0;
    this.elapsedAnimTime = 0;

    this.bossBannerTimer = 0;
    this.bossBannerMessage = '';
    this.bossBannerType = 'down';

    this.currentOffers = [];
    this.pendingAugmentId = null;

    // 5웨이브 보스 처치 보상: 타 진영 용병 3지선다 (리롤 없음)
    this.mercOffers = [];
    this.pendingMercDefId = null;

    this.hoveredSlotId = null;
    this.selectedSlotId = null;
    this.codexOpen = false;
    this.spawnerOpen = false;
    this._legendTestToggle = 0;

    // 드래그 합치기 / 자리 맞교환 상태
    this.dragState = {
      pointerDown: false,
      active: false,
      fromSlotId: null,
      unit: null,
      startX: 0,
      startY: 0,
      currX: 0,
      currY: 0,
    };

    this._lastCraftSignature = '';
    this._lastTimestamp = 0;
    this._rafId = null;

    this._bindEvents();
  }

  _getCanvasPoint(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  _showBossBanner(message, type = 'down', duration = 2.4) {
    this.bossBannerMessage = message;
    this.bossBannerType = type;
    this.bossBannerTimer = duration;
  }

  _onEnemyKilled = (enemy, killerUnit = null) => {
    this.totalKills += 1;
    if (killerUnit) {
      killerUnit.killCount = (killerUnit.killCount || 0) + 1;
    }

    const pt = this.track.getPointAtDistance(enemy.distance);

    // 페르시안 아라비아 술탄: 처치 시 추가 골드 드랍 (+8G)
    if (killerUnit && killerUnit.defId === 'cat_persian_sultan') {
      this.gold += 8;
      this.effects.spawnFloatingText(pt.x, pt.y - 22, '+8G 술탄', '#fde047', 10);
    }

    // 시고르자브종 서부 보안관 현상수배 보너스 (+50G)
    if (enemy.wantedBounty > 0) {
      this.gold += enemy.wantedBounty;
      this.effects.spawnFloatingText(pt.x, pt.y - 30, `현상금 +${enemy.wantedBounty}G!`, '#facc15', 13);
    }

    if (enemy.bonusGold > 0) {
      this.gold += enemy.bonusGold;
      this.effects.spawnFloatingText(pt.x, pt.y - 30, `황금 간식! +${enemy.bonusGold}G`, '#facc15', 13);
    }

    if (enemy.isBoss) {
      this._vibrate([60, 40, 90]);
      this.gold += this.BOSS_KILL_GOLD;
      this.effects.spawnExplosion(pt.x, pt.y, 120);
      this.effects.spawnFloatingText(pt.x, pt.y - 24, `+${this.BOSS_KILL_GOLD}G!`, '#fde047', 16);
      if (this.wave >= this.MAX_WAVE) {
        // 최종(40웨이브) 보스 처치 = 승리
        this.victory = true;
        this.state = 'gameover';
        this._syncHud();
        return;
      }
      this._showBossBanner(`BOSS DOWN! +${this.BOSS_KILL_GOLD} G · 보스 보상!`, 'down', 2.6);
      // 보스 처치 시 웨이브 타이머 종료 → 보상 선택이 끝나면 바로 다음 웨이브
      this.waveTimer = 0;
      // 보스(10/20/30웨이브) 처치 직후 등급 확률 3지선다 팝업 (리롤 없음)
      this._openMercenaryDraft();
    } else {
      this.gold += this.KILL_GOLD;
      this.effects.spawnFloatingText(pt.x, pt.y - 10, `+${this.KILL_GOLD}G`, '#fde047', 11);
    }
  };

  _openMercenaryDraft() {
    const reward = rollBossReward(this.wave, this.faction, 3);
    this.mercOffers = reward.choices;
    this.rewardTier = reward.tier;
    this.pendingMercDefId = null;
    this.state = 'merc_pick';
    this._renderMercCards();
    this._syncHud();
    this._renderFrame();
  }

  _renderMercCards() {
    const tier = BOSS_REWARD_TIERS[this.rewardTier] || BOSS_REWARD_TIERS.silver;
    this.ui.mercTitle.textContent = `BOSS 처치 보상 · ${tier.label} 등급`;
    this.ui.mercTitle.style.color = tier.color;
    this.ui.mercCards.innerHTML = '';

    for (const u of this.mercOffers) {
      const g = GRADES[u.grade];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `augment-card merc-card${u.grade === 'transcendent' ? ' is-transcendent' : ''}`;
      btn.style.setProperty('--aug-color', g.color);
      btn.innerHTML = `
        <img class="merc-img" src="${u.spritePath}" alt="${u.name}" onerror="this.style.display='none'" />
        <div class="aug-name"><span class="grade-tag grade-${u.grade}" style="background:${g.color}">${g.label}</span> ${u.name}</div>
        <div class="aug-desc">${u.skillDesc}</div>
        <div class="aug-cta">영입하기</div>
      `;
      btn.addEventListener('click', () => this._pickMercenary(u.id));
      this.ui.mercCards.appendChild(btn);
    }
  }

  _pickMercenary(defId) {
    if (!this.unitManager.canPlaceOrStack(defId, this.track)) {
      // 18칸 만석 예외 처리: 필드로 내려가 유닛 판매 후 영입
      this.pendingMercDefId = defId;
      this.state = 'merc_make_room';
      this._syncHud();
      this._renderFrame();
      return;
    }

    const res = this.unitManager.addOrStackUnit(defId, this.track, { count: 1 });
    if (res) {
      const g = GRADES[res.unit.grade];
      this.effects.spawnExplosion(res.slot.cx, res.slot.cy, 72);
      this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 18, `합류! ${res.unit.name}`, g.color, 13);
      this.selectedSlotId = res.slot.id;
    }

    this.pendingMercDefId = null;
    this.mercOffers = [];
    this.state = 'running';
    this._lastTimestamp = performance.now();
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _selectFaction(faction, { resetBoard = false } = {}) {
    this.faction = faction;
    if (resetBoard) {
      this._resetMatchState();
    }
    if (this.state === 'faction_select') {
      this.state = 'running';
      this._lastTimestamp = performance.now();
    }
    const label = faction === 'cat' ? '🐱 냥아치 파 (고양이 전용 풀)' : '🐶 개야치 파 (강아지 전용 풀)';
    this._showBossBanner(`${label} 선택!`, 'down', 1.8);
    this._renderUnitSpawnerMenu();
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _spawnSpecificUnit(defId) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const res = this.unitManager.addOrStackUnit(defId, this.track, { count: 1 });
    if (!res) {
      this.effects.spawnFloatingText(this.track.cx, this.track.cy, '빈 슬롯이 없습니다!', '#f87171', 14);
      return;
    }
    const g = GRADES[res.unit.grade];
    this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 18, `${res.unit.name} 소환!`, g.color, 12);
    this.selectedSlotId = res.slot.id;
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _renderUnitSpawnerMenu() {
    if (!this.ui.spawnerList) return;
    const units = getUnitsByFaction(this.faction);
    this.ui.spawnerList.innerHTML = '';
    this.ui.spawnerTitle.textContent =
      this.faction === 'cat' ? '🐱 냥아치 지정 소환' : '🐶 개야치 지정 소환';

    for (const u of units) {
      const g = GRADES[u.grade];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'spawner-item';
      btn.style.setProperty('--grade-color', g.color);
      btn.innerHTML = `
        <img src="${u.spritePath}" alt="${u.name}" onerror="this.style.display='none'" />
        <span class="spawner-grade" style="background:${g.color}">${g.label}</span>
        <span class="spawner-name">${u.name}</span>
      `;
      btn.addEventListener('click', () => {
        this._spawnSpecificUnit(u.id);
      });
      this.ui.spawnerList.appendChild(btn);
    }
  }

  _summonUnit(preferredSlot = null) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.gold < this.SUMMON_COST) {
      const target = preferredSlot || { cx: this.track.cx, cy: this.track.cy };
      this.effects.spawnFloatingText(target.cx, target.cy - 14, `${this.SUMMON_COST}G 필요!`, '#f87171', 13);
      this._renderFrame();
      return;
    }

    const res = this.unitManager.summonRandom(this.track, preferredSlot, this.faction, this.wave, this.research.luck);
    if (!res) {
      this.effects.spawnFloatingText(this.track.cx, this.track.cy, '18칸이 가득 찼습니다! 유닛을 판매하세요', '#f87171', 13);
      this._renderFrame();
      return;
    }

    this.gold -= this.SUMMON_COST;
    const g = GRADES[res.unit.grade];
    const tag = res.unit.stack > 1 ? `${res.unit.name} x${res.unit.stack}!` : `${g.label} ${res.unit.name}!`;
    this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 18, tag, g.color, 12);
    this.selectedSlotId = res.slot.id;
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _synthesizeSelectedSlot() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.selectedSlotId === null) return;
    const slot = this.track.getSlotById(this.selectedSlotId);
    if (!slot || !slot.unit || !slot.unit.canRandomSynthesize) return;

    const res = this.unitManager.synthesizeSlot(slot, this.track, this.faction);
    if (!res) return;

    const g = GRADES[res.unit.grade];
    this.effects.spawnExplosion(res.slot.cx, res.slot.cy, 72);
    this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 20, `3합성! ${g.label} ${res.unit.name}`, g.color, 13);
    this.selectedSlotId = res.slot.id;
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _craftRecipe(recipe) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const res = this.unitManager.craftRecipe(recipe, this.track);
    if (!res) return;

    if (res.toWarehouse) {
      const wd = UNIT_MAP[res.defId];
      this._showBossBanner(`${GRADES[wd.grade].label} [${wd.name}] 조합 완성! (판이 가득 차서 창고로)`, 'down', 2.2);
      this._refreshRecipesUI(true);
      this._renderWarehouse();
      this._syncHud();
      this._renderFrame();
      return;
    }

    const g = GRADES[res.unit.grade];
    this.effects.spawnExplosion(res.slot.cx, res.slot.cy, 96);
    this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 22, `조합 완성! ${res.unit.name}`, g.color, 14);
    this._showBossBanner(`${g.label} [${res.unit.name}] 조합 완성!`, 'down', 2.0);
    this.selectedSlotId = res.slot.id;
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  /* ---------- 창고 ---------- */
  _storeSelectedUnit() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.selectedSlotId === null) return;
    const slot = this.track.getSlotById(this.selectedSlotId);
    if (!slot || !slot.unit) return;
    const name = slot.unit.name;
    this.unitManager.storeUnit(slot, this.track);
    this.effects.spawnFloatingText(slot.cx, slot.cy - 14, '📦 창고로', '#bfe6ff', 12);
    this.selectedSlotId = null;
    this._whFlash = true;
    this._refreshRecipesUI(true);
    this._renderWarehouse();
    this._syncHud();
    this._renderFrame();
    void name;
  }

  /* ---------- 연구소 ---------- */
  _toggleResearch(force = null) {
    const open = force === null ? this._rsSheet.classList.contains('hidden') : force;
    this._rsSheet.classList.toggle('hidden', !open);
    this._rsBtn.classList.toggle('active', open);
    if (open) {
      this._toggleWarehouse(false);
      this._renderResearch();
    }
  }

  _renderResearch() {
    this._rsSheet.querySelectorAll('[data-rs]').forEach((b) => b.classList.toggle('on', b.dataset.rs === this._rsTab));
    const body = document.getElementById('rs-body');
    const rs = this.research;
    let h = '';
    if (this._rsTab === 'atk') {
      h += '<p class="rs-note">등급별로 공격력을 키워요. 레벨당 +10%, 최대 Lv10 (×2). 레벨이 오를수록 비싸져요.</p>';
      for (const gid of ['common', 'rare', 'epic', 'legendary', 'mythic', 'transcendent']) {
        const gr = GRADES[gid];
        const lv = rs.atk[gid] || 0;
        const maxed = lv >= RESEARCH_MAX_ATK_LEVEL;
        const cost = researchAtkCost(gid, lv);
        h += `<div class="rs-row" style="--gc:${gr.color}">
          <span class="rs-dot"></span>
          <div class="rs-info"><b>${gr.label} 공격력</b><small>+${Math.round(lv * RESEARCH_ATK_PER_LEVEL * 100)}% · Lv ${lv}/${RESEARCH_MAX_ATK_LEVEL}</small>
            <div class="rs-bar"><i style="width:${(lv / RESEARCH_MAX_ATK_LEVEL) * 100}%"></i></div></div>
          <button type="button" class="rs-buy" data-atk="${gid}" data-cost="${maxed ? '' : cost}" ${maxed ? 'disabled' : ''}>${maxed ? 'MAX' : `강화 ${cost}G`}</button>
        </div>`;
      }
    } else {
      const lv = rs.luck;
      const cur = getSummonRates(lv);
      const nxt = lv < RESEARCH_MAX_LUCK ? getSummonRates(lv + 1) : null;
      const pct = (v) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
      const row = (id, label, color) => {
        const locked = (id === 'epic' && this.wave < SUMMON_UNLOCK_WAVE.epic) || (id === 'legendary' && this.wave < SUMMON_UNLOCK_WAVE.legendary);
        const diff = nxt ? nxt[id] - cur[id] : 0;
        return `<div class="rs-rate" style="--gc:${color}"><span>${label}${locked ? ' 🔒' : ''}</span><b>${pct(cur[id])}</b>${nxt ? `<em class="${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '▲' : '▼'} ${pct(Math.abs(diff))}</em>` : '<em>MAX</em>'}</div>`;
      };
      h += `<p class="rs-note">소환 확률을 올려요. 일반은 줄고 희귀 이상이 늘어요. <b>일반은 최소 ${Math.round(COMMON_MIN_RATE * 100)}%</b>는 남아요(합성 재료). (영웅 ${SUMMON_UNLOCK_WAVE.epic}웨이브·전설 ${SUMMON_UNLOCK_WAVE.legendary}웨이브부터 나옴, 🔒는 아직 잠김)</p>
        <div class="rs-lv">행운 Lv ${lv}/${RESEARCH_MAX_LUCK}</div>
        ${row('common', '일반', GRADES.common.color)}${row('rare', '희귀', GRADES.rare.color)}${row('epic', '영웅', GRADES.epic.color)}${row('legendary', '전설', GRADES.legendary.color)}
        <button type="button" class="rs-buy wide" data-luck="1" data-cost="${nxt ? RESEARCH_LUCK_COSTS[lv] : ''}" ${nxt ? '' : 'disabled'}>${nxt ? `행운 강화 ${RESEARCH_LUCK_COSTS[lv]}G` : 'MAX'}</button>`;
    }
    body.innerHTML = h;
    body.querySelectorAll('[data-atk]').forEach((b) => b.addEventListener('click', () => this._buyResearchAtk(b.dataset.atk)));
    body.querySelectorAll('[data-luck]').forEach((b) => b.addEventListener('click', () => this._buyResearchLuck()));
    this._refreshResearchButtons();
  }

  // 지금 살 수 있는 연구소 항목이 있는지 (버튼 알림용)
  _researchAffordable() {
    const rs = this.research;
    if (!rs) return false;
    let min = Infinity;
    for (const gid of ['common', 'rare', 'epic', 'legendary', 'mythic', 'transcendent']) {
      const lv = rs.atk[gid] || 0;
      if (lv < RESEARCH_MAX_ATK_LEVEL) min = Math.min(min, researchAtkCost(gid, lv));
    }
    if (rs.luck < RESEARCH_MAX_LUCK) min = Math.min(min, RESEARCH_LUCK_COSTS[rs.luck]);
    // 소환(2번)할 골드를 남기고도 살 수 있을 때만 알림 (초반부터 계속 켜져 있지 않게)
    return this.gold >= min + this.SUMMON_COST * 2;
  }

  _updateResearchAlert() {
    if (!this._rsBtn) return;
    const ok = (this.state === 'running' || this.state === 'paused') && this._researchAffordable();
    this._rsBtn.classList.toggle('ready', ok);
    if (ok && !this._rsHinted && this.state === 'running') {
      this._rsHinted = true;
      this._showBossBanner('🔬 연구소를 쓸 수 있어요! 골드로 유닛을 강화해보세요', 'down', 2.6);
    }
  }

  _refreshResearchButtons() {
    if (!this._rsSheet || this._rsSheet.classList.contains('hidden')) return;
    this._rsSheet.querySelectorAll('.rs-buy[data-cost]').forEach((b) => {
      const c = Number(b.dataset.cost);
      if (!c) return;
      b.disabled = this.gold < c;
    });
  }

  _buyResearchAtk(gid) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const lv = this.research.atk[gid] || 0;
    if (lv >= RESEARCH_MAX_ATK_LEVEL) return;
    const cost = researchAtkCost(gid, lv);
    if (this.gold < cost) return;
    this.gold -= cost;
    this.research.atk[gid] = lv + 1;
    this._showBossBanner(`${GRADES[gid].label} 공격력 Lv${lv + 1}! (+${Math.round((lv + 1) * RESEARCH_ATK_PER_LEVEL * 100)}%)`, 'down', 1.3);
    this._renderResearch();
    this._syncHud();
  }

  _buyResearchLuck() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const lv = this.research.luck;
    if (lv >= RESEARCH_MAX_LUCK) return;
    const cost = RESEARCH_LUCK_COSTS[lv];
    if (this.gold < cost) return;
    this.gold -= cost;
    this.research.luck = lv + 1;
    this._showBossBanner(`행운 Lv${lv + 1}! 희귀 이상이 더 잘 나와요`, 'down', 1.5);
    this._renderResearch();
    this._syncHud();
  }

  _toggleWarehouse(force = null) {
    const open = force === null ? this._whSheet.classList.contains('hidden') : force;
    this._whSheet.classList.toggle('hidden', !open);
    this._whBtn.classList.toggle('active', open);
    if (open) { if (this._rsSheet && force !== false) this._toggleResearch(false); this._renderWarehouse(); }
  }

  _renderWarehouse() {
    const wh = this.unitManager.warehouse;
    const cnt = document.getElementById('wh-count');
    if (cnt) { cnt.textContent = String(wh.reduce((s, w) => s + w.stack, 0)); cnt.parentElement.classList.toggle('has', wh.length > 0); }
    document.getElementById('wh-title').textContent = `📦 창고 (${wh.length}칸)`;
    if (this._whSheet.classList.contains('hidden')) return;
    const grid = document.getElementById('wh-grid');
    grid.innerHTML = '';
    if (!wh.length) {
      grid.innerHTML = '<p class="wh-empty">창고가 비었어요.<br>필드의 유닛을 눌러 📦 보관을 누르거나, 끌어서 📦 버튼에 놓아보세요.</p>';
      return;
    }
    wh.forEach((rec, i) => {
      const def = UNIT_MAP[rec.defId];
      const gr = GRADES[def.grade];
      const val = this.unitManager.warehouseSellValue(rec);
      const tile = document.createElement('div');
      tile.className = 'wh-tile';
      tile.style.setProperty('--gc', gr.color);
      tile.innerHTML = `
        <div class="wh-img"><img src="${def.spritePath}" alt="" />${rec.stack > 1 ? `<i>×${rec.stack}</i>` : ''}</div>
        <div class="wh-name">${def.name.replace(/\(.*\)/, '').trim()}</div>
        <div class="wh-acts"><button type="button" class="wh-out">꺼내기</button><button type="button" class="wh-sell">판매 +${val}</button></div>`;
      tile.querySelector('.wh-out').addEventListener('click', () => this._retrieveFromWarehouse(i));
      tile.querySelector('.wh-sell').addEventListener('click', () => this._sellFromWarehouse(i));
      grid.appendChild(tile);
    });
  }

  _retrieveFromWarehouse(i) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const res = this.unitManager.retrieveFromWarehouse(i, this.track);
    if (!res) {
      this._showBossBanner('판에 빈 칸이 없어요! 유닛을 판매하거나 합쳐서 자리를 만들어요', 'down', 1.8);
      return;
    }
    this.effects.spawnFloatingText(res.slot.cx, res.slot.cy - 14, '꺼냄!', '#86efac', 12);
    this._refreshRecipesUI(true);
    this._renderWarehouse();
    this._syncHud();
    this._renderFrame();
  }

  _sellFromWarehouse(i) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const v = this.unitManager.sellFromWarehouse(i);
    if (!v) return;
    this.gold += v;
    this._showBossBanner(`창고 판매 +${v}G`, 'down', 1.2);
    this._refreshRecipesUI(true);
    this._renderWarehouse();
    this._syncHud();
  }

  _sellSelectedUnit() {
    if (this.state !== 'running' && this.state !== 'paused' && this.state !== 'merc_make_room') return;
    if (this.selectedSlotId === null) return;
    const slot = this.track.getSlotById(this.selectedSlotId);
    if (!slot || !slot.unit) return;

    const refund = slot.unit.sellValue;
    this.unitManager.removeUnit(slot, this.track);
    this.gold += refund;
    this.effects.spawnFloatingText(slot.cx, slot.cy - 14, `+${refund}G 판매`, '#4ade80', 12);
    this.selectedSlotId = null;

    // 18칸 만석에서 용병 영입 대기 중이었다면 빈 칸 확보 즉시 용병 합류 완료!
    if (this.state === 'merc_make_room' && this.pendingMercDefId) {
      this._pickMercenary(this.pendingMercDefId);
      return;
    }

    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  /**
   * [전설 재료 테스트 소환] 디버그 버튼:
   * - 1회차: 메인쿤(붕어빵 대포) 재료 즉시 배치
   * - 2회차: 도베르만(야쿠자 이레즈미) 재료 즉시 배치
   */
  _spawnLegendaryTestMaterials() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    // 현재 진영에 맞는 전설 재료 즉시 소환
    const targetRecipeId = this.faction === 'cat' ? 'cat_mainecoon_cannon' : 'dog_doberman_yakuza';
    const recipe = RECIPES.find((r) => r.resultId === targetRecipeId);
    if (!recipe) return;

    const inv = this.unitManager.getInventoryCounts();
    for (const ing of recipe.ingredients) {
      const need = Math.max(0, ing.count - (inv[ing.id] || 0));
      if (need > 0) {
        this.unitManager.addOrStackUnit(ing.id, this.track, { count: need });
      }
    }

    const resDef = UNIT_MAP[recipe.resultId];
    this._showBossBanner(`[${resDef.name}] 재료 소환 완료! 조합 버튼을 누르세요`, 'down', 2.4);
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _triggerWaveClear() {
    const baseReward = this.WAVE_BASE_REWARD;
    const remainingEnemies = this.enemyManager.count;
    const clearRatio = Math.max(0, 1 - remainingEnemies / this.ENEMY_LIMIT);
    const defenseBonus = Math.round(this.WAVE_CLEAR_MAX_BONUS * clearRatio);
    const supporterBonus = this.unitManager.getSupporterWaveGold();

    this.gold += baseReward + defenseBonus + supporterBonus.gold;

    // 증강 시스템 비활성화: 보상만 지급하고 바로 다음 웨이브 시작
    if (!ENABLE_AUGMENTS) {
      const total = baseReward + defenseBonus + supporterBonus.gold;
      this._showBossBanner(`WAVE ${this.wave} CLEAR!  +${total} G`, 'down', 2.0);
      this._startNextWave();
      return;
    }

    this.state = 'augment_pick';
    this.pendingAugmentId = null;
    this.currentOffers = rollRandomAugments(3);

    this.ui.waveClearTitle.textContent = `WAVE ${this.wave} CLEAR!`;
    const supText = supporterBonus.gold > 0
      ? `  +  골드 서포터 +${supporterBonus.gold} G (${supporterBonus.supporterCount}마리)`
      : '';
    this.ui.waveClearReward.textContent =
      `기본 +${baseReward} G  +  방어 +${defenseBonus} G (잔여 ${remainingEnemies}마리)${supText}`;

    this._renderAugmentCards();
    this._syncHud();
    this._renderFrame();
  }

  _renderAugmentCards() {
    this.ui.augmentCards.innerHTML = '';

    for (const aug of this.currentOffers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'augment-card';
      btn.style.setProperty('--aug-color', aug.color);
      btn.innerHTML = `
        <div class="aug-icon">${aug.icon}</div>
        <div class="aug-name">${aug.name}</div>
        <div class="aug-desc">${aug.desc}</div>
        <div class="aug-cta">선택 후 유닛 지정</div>
      `;
      btn.addEventListener('click', () => {
        this._selectAugmentCard(aug.id);
      });
      this.ui.augmentCards.appendChild(btn);
    }

    this.ui.btnReroll.disabled = this.gold < this.REROLL_COST;
    this.ui.btnReroll.textContent = `리롤 (${this.REROLL_COST} G)`;
  }

  _selectAugmentCard(augId) {
    if (this.state !== 'augment_pick') return;
    this.pendingAugmentId = augId;
    this.state = 'augment_equip';
    this._syncHud();
    this._renderFrame();
  }

  _startNextWave() {
    this.wave += 1;
    this.waveTimer = this.WAVE_DURATION;
    this.pendingAugmentId = null;
    this.enemyManager.setWave(this.wave);

    if (this.wave % this.BOSS_INTERVAL === 0) {
      this.waveTimer = this.BOSS_TIME_LIMIT;
      this.enemyManager.spawnBoss(this.track);
      this._showBossBanner(`WARNING! WAVE ${this.wave} BOSS 등장!`, 'spawn', 2.5);
    }

    this.state = 'running';
    this._lastTimestamp = performance.now();
    this._syncHud();
    this._renderFrame();
  }

  /**
   * [조합 가능!] 퀵 바 & [조합 도감] 사이드 패널 갱신
   */
  _refreshRecipesUI(force = false) {
    const inv = this.unitManager.getInventoryCounts();
    const sig = JSON.stringify(inv) + `|${this.codexOpen}|${this.faction}`;
    if (!force && sig === this._lastCraftSignature) return;
    this._lastCraftSignature = sig;

    // 1. 현재 진영의 [조합 가능!] 퀵 버튼 바
    const craftable = this.unitManager.getCraftableRecipes(this.faction);
    this.ui.craftReadyBar.innerHTML = '';
    this.ui.craftReadyBar.classList.toggle('hidden', craftable.length === 0);

    for (const r of craftable) {
      const def = UNIT_MAP[r.resultId];
      const g = GRADES[def.grade];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'craft-ready-btn';
      btn.style.setProperty('--grade-color', g.color);
      btn.innerHTML = `
        <img src="${def.spritePath}" alt="${def.name}" onerror="this.style.display='none'" />
        <span class="cr-t"><b>[조합 가능!]</b> ${def.name} <small>(${g.label})</small></span>
      `;
      btn.addEventListener('click', () => this._craftRecipe(r));
      this.ui.craftReadyBar.appendChild(btn);
    }

    // 2. [조합 도감] 패널이 열려 있으면 현재 진영 레시피만 실시간 갱신
    if (this.codexOpen) {
      this._renderCodexPanel(inv);
    }
  }

  // 폰: 선택한 유닛 바로 위(공간 없으면 아래)에 말풍선처럼 정보 표시
  _placeInfoBubble(slot) {
    const bar = this.ui.unitInfoBar;
    const mobile = window.matchMedia('(max-width: 600px), (max-height: 520px)').matches;
    bar.classList.toggle('bubble', mobile);
    if (!mobile || !slot) { bar.style.left = bar.style.top = bar.style.bottom = bar.style.transform = bar.style.maxWidth = ''; return; }
    // 적이 다니는 길(러그)을 가리지 않도록, 유닛 칸이 있는 안쪽 영역 안에서만 배치
    const gb = this.track.gridBounds;
    bar.style.maxWidth = `${Math.max(180, gb.width)}px`;
    const bw = Math.min(bar.offsetWidth || 240, gb.width);
    const bh = bar.offsetHeight || 60;
    let x = slot.cx - bw / 2;
    x = Math.max(gb.x, Math.min(gb.x + gb.width - bw, x));
    let y = slot.y - bh - 4;
    if (y < gb.y) y = slot.y + slot.size + 2;
    y = Math.max(gb.y, Math.min(gb.y + gb.height - bh, y));
    bar.style.left = `${x}px`;
    bar.style.top = `${y}px`;
    bar.style.bottom = 'auto';
    bar.style.transform = 'none';
  }

  _renderCodexPanel(inv) {
    const factionRecipes = getRecipesForFaction(this.faction);
    this.ui.codexTitle.textContent =
      this.faction === 'cat'
        ? `🐱 냥아치 확정 조합 도감 (${factionRecipes.length}종)`
        : `🐶 개야치 확정 조합 도감 (${factionRecipes.length}종)`;

    this.ui.codexList.innerHTML = '';
    for (const r of factionRecipes) {
      const resDef = UNIT_MAP[r.resultId];
      const g = GRADES[resDef.grade];
      const canCraft = this.unitManager.canCraftRecipe(r, inv);

      const card = document.createElement('div');
      card.className = `codex-item${canCraft ? ' ready' : ''}${this._codexFocusId === r.resultId ? ' codex-flash' : ''}`;
      card.dataset.result = r.resultId;
      card.style.setProperty('--grade-color', g.color);
      if (resDef.grade === 'transcendent') card.classList.add('is-transcendent');

      const ingHtml = r.ingredients
        .map((ing) => {
          const idef = UNIT_MAP[ing.id];
          const owned = inv[ing.id] || 0;
          const ok = owned >= ing.count;
          const mercTag = idef.side !== this.faction ? ' [용병]' : '';
          const hasRec = factionRecipes.some((rr) => rr.resultId === ing.id);
          return `<span class="codex-ing${ok ? ' ok' : ''}${hasRec ? ' nav' : ''}" data-ing="${ing.id}">${idef.name}${mercTag} ${owned}/${ing.count}${hasRec ? ' ›' : ''}</span>`;
        })
        .join('');

      const crossTag = r.cross ? '<span class="cross-tag">크로스</span>' : '';
      card.innerHTML = `
        <div class="codex-top">
          <img src="${resDef.spritePath}" alt="${resDef.name}" onerror="this.style.display='none'" />
          <div class="codex-meta">
            <div class="codex-title">
              <span class="grade-tag grade-${resDef.grade}" style="background:${g.color}">${g.label}</span>
              ${crossTag}
              ${resDef.name}
            </div>
            <div class="codex-ings">${ingHtml}</div>
          </div>
        </div>
      `;

      if (canCraft) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'codex-craft-btn';
        btn.textContent = '즉시 조합!';
        btn.addEventListener('click', () => this._craftRecipe(r));
        card.appendChild(btn);
      }

      card.querySelectorAll('.codex-ing').forEach((chip) => {
        chip.addEventListener('click', () => this._codexGoto(chip.dataset.ing));
      });

      this.ui.codexList.appendChild(card);
    }
    this._updateCodexBack();
  }

  // 재료 이름을 누르면 그 유닛의 조합식 카드로 이동 (+ 돌아가기 스택)
  _codexGoto(unitId) {
    const list = this.ui.codexList;
    let target = list.querySelector(`[data-result="${unitId}"]`);
    if (!target) {
      // 다른 진영 용병 등 현재 목록에 없으면: 기본 유닛이라 조합식이 없음
      const nm = UNIT_MAP[unitId]?.name || '';
      this._showBossBanner(`${nm}: 조합식이 없는 기본 유닛이에요`, 'down', 1.6);
      return;
    }
    if (!this._codexNav) this._codexNav = [];
    this._codexNav.push(list.scrollTop);
    this._codexFocusId = unitId;
    target.classList.add('codex-flash');
    const top = list.scrollTop + target.getBoundingClientRect().top - list.getBoundingClientRect().top - 6;
    list.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    clearTimeout(this._codexFlashTimer);
    this._codexFlashTimer = setTimeout(() => {
      this._codexFocusId = null;
      list.querySelectorAll('.codex-flash').forEach((el) => el.classList.remove('codex-flash'));
    }, 1800);
    this._updateCodexBack();
  }

  _updateCodexBack() {
    const head = this.ui.codexList.previousElementSibling;
    if (!head) return;
    let btn = head.querySelector('.codex-back-btn');
    const has = this._codexNav && this._codexNav.length > 0;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'codex-back-btn';
      btn.textContent = '↩ 이전';
      btn.addEventListener('click', () => {
        const prev = this._codexNav && this._codexNav.pop();
        if (prev != null) this.ui.codexList.scrollTo({ top: prev, behavior: 'smooth' });
        this._updateCodexBack();
      });
      head.insertBefore(btn, head.querySelector('.codex-close-btn'));
    }
    btn.style.display = has ? '' : 'none';
  }

  _handleSlotClick(slot) {
    if (
      this.state === 'gameover' ||
      this.state === 'augment_pick' ||
      this.state === 'merc_pick' ||
      this.state === 'faction_select'
    ) {
      return;
    }

    // 18칸 만석 용병 영입 대기 모드: 기존 유닛 선택(판매용)만 허용
    if (this.state === 'merc_make_room') {
      if (!slot || !slot.unit) {
        this.selectedSlotId = null;
      } else {
        this.selectedSlotId = slot.id;
      }
      this._syncHud();
      this._renderFrame();
      return;
    }

    // 증강 장착 모드
    if (this.state === 'augment_equip') {
      if (!slot) return;
      if (!slot.unit) {
        this.effects.spawnFloatingText(slot.cx, slot.cy - 12, '배치된 유닛을 클릭하세요!', '#fde047', 12);
        return;
      }
      if (!slot.unit.canEquipAugment) {
        this.effects.spawnFloatingText(slot.cx, slot.cy - 16, '최대 3개 장착 완료!', '#f87171', 12);
        return;
      }

      slot.unit.addAugment(this.pendingAugmentId);
      const aug = AUGMENT_MAP[this.pendingAugmentId];
      this.effects.spawnFloatingText(slot.cx, slot.cy - 18, `${aug.short} 장착!`, aug.color, 14);
      this.selectedSlotId = slot.id;
      this._startNextWave();
      return;
    }

    if (!slot) {
      this.selectedSlotId = null;
      this._syncHud();
      return;
    }

    if (!slot.unit) {
      this._summonUnit(slot);
    } else {
      this.selectedSlotId = this.selectedSlotId === slot.id ? null : slot.id;
      this._syncHud();
      this._renderFrame();
    }
  }

  _bindEvents() {
    // 시작 진영 선택 모달 버튼
    this.ui.btnPickCat.addEventListener('click', () => this._selectFaction('cat', { resetBoard: true }));
    this.ui.btnPickDog.addEventListener('click', () => this._selectFaction('dog', { resetBoard: true }));

    // 상단 HUD 진영 즉시 전환 버튼
    this.ui.btnHudCat.addEventListener('click', () => {
      if (this.faction !== 'cat' || this.state === 'faction_select') {
        this._selectFaction('cat');
      }
    });
    this.ui.btnHudDog.addEventListener('click', () => {
      if (this.faction !== 'dog' || this.state === 'faction_select') {
        this._selectFaction('dog');
      }
    });

    // 디버그: [진영 전환] 버튼
    if (this.ui.btnSwapFaction) {
      this.ui.btnSwapFaction.addEventListener('click', () => {
        this._selectFaction(this.faction === 'cat' ? 'dog' : 'cat');
      });
    }

    // 용병 만석 대기 배너 -> 카드 다시 보기
    if (this.ui.btnMercBack) {
      this.ui.btnMercBack.addEventListener('click', () => {
        if (this.state !== 'merc_make_room') return;
        this.pendingMercDefId = null;
        this.state = 'merc_pick';
        this._renderMercCards();
        this._syncHud();
      });
    }

    // 디버그: [도베르만 소환] 단축 버튼 & [유닛 지정 소환] 메뉴 토글
    this.ui.btnSpawnDoberman.addEventListener('click', () => {
      this._spawnSpecificUnit('dog_doberman_base');
    });
    this.ui.btnToggleSpawner.addEventListener('click', () => {
      this.spawnerOpen = !this.spawnerOpen;
      this.ui.spawnerPopover.classList.toggle('hidden', !this.spawnerOpen);
      this.ui.btnToggleSpawner.classList.toggle('active', this.spawnerOpen);
      if (this.spawnerOpen) this._renderUnitSpawnerMenu();
    });
    this.ui.btnCloseSpawner.addEventListener('click', () => {
      this.spawnerOpen = false;
      this.ui.spawnerPopover.classList.add('hidden');
      this.ui.btnToggleSpawner.classList.remove('active');
    });

    // 하단 중앙 [유닛 소환 (50 G)] 버튼
    this.ui.btnSummon.addEventListener('click', () => this._summonUnit(null));

    // 선택 유닛 [3합성 승급] / [판매]
    this.ui.btnSynthUnit.addEventListener('click', () => this._synthesizeSelectedSlot());
    this.ui.btnSellUnit.addEventListener('click', () => this._sellSelectedUnit());

    // [조합 도감 보기] 토글
    this.ui.btnToggleCodex.addEventListener('click', () => {
      this.codexOpen = !this.codexOpen;
      this.ui.codexDrawer.classList.toggle('hidden', !this.codexOpen);
      this.ui.btnToggleCodex.classList.toggle('active', this.codexOpen);
      this._refreshRecipesUI(true);
    });
    this.ui.btnCloseCodex.addEventListener('click', () => {
      this.codexOpen = false;
      this.ui.codexDrawer.classList.add('hidden');
      this.ui.btnToggleCodex.classList.remove('active');
    });

    // 증강 모달 버튼들
    this.ui.btnReroll.addEventListener('click', () => {
      if (this.state !== 'augment_pick' || this.gold < this.REROLL_COST) return;
      this.gold -= this.REROLL_COST;
      this.currentOffers = rollRandomAugments(3);
      this._renderAugmentCards();
      this._syncHud();
    });

    this.ui.btnEquipCancel.addEventListener('click', () => {
      if (this.state !== 'augment_equip') return;
      this.pendingAugmentId = null;
      this.state = 'augment_pick';
      this._renderAugmentCards();
      this._syncHud();
    });

    this.ui.btnEquipSkip.addEventListener('click', () => {
      if (this.state !== 'augment_equip') return;
      this._startNextWave();
    });

    // 디버그 버튼들
    this.ui.btnAddGold.addEventListener('click', () => {
      if (this.state === 'gameover') return;
      this.gold += 500;
      if (this.state === 'augment_pick') this._renderAugmentCards();
      this._syncHud();
      this._renderFrame();
    });

    this.ui.btnLegendMaterials.addEventListener('click', () => {
      this._spawnLegendaryTestMaterials();
    });

    this.ui.btnGotoBoss.addEventListener('click', () => {
      if (this.state === 'gameover') return;
      this.wave = 10;
      this.waveTimer = this.BOSS_TIME_LIMIT;
      this.pendingAugmentId = null;
      this.enemyManager.setWave(10);
      this.enemyManager.spawnBoss(this.track);
      this._showBossBanner('WARNING! WAVE 10 BOSS 등장!', 'spawn', 2.6);
      this.state = 'running';
      this._lastTimestamp = performance.now();
      this._syncHud();
      this._renderFrame();
    });

    this.ui.btnSkipWave.addEventListener('click', () => {
      if (this.state !== 'running') return;
      this.waveTimer = 0;
      this._triggerWaveClear();
    });

    this.ui.btnSpawn10.addEventListener('click', () => {
      if (this.state !== 'running' && this.state !== 'paused') return;
      this.enemyManager.spawnBurst(this.track, 10);
      this._checkGameOver();
      this._syncHud();
      this._renderFrame();
    });

    this.ui.btnTogglePause.addEventListener('click', () => {
      if (this.state === 'running') {
        this.state = 'paused';
      } else if (this.state === 'paused') {
        this.state = 'running';
        this._lastTimestamp = performance.now();
      }
      this._syncHud();
    });

    this.ui.btnRestart.addEventListener('click', () => this.restart());

    // 창고
    this._rsBtn = document.getElementById('btn-research');
    this._rsSheet = document.getElementById('rs-sheet');
    this._rsTab = 'atk';
    this._rsBtn.addEventListener('click', () => this._toggleResearch());
    document.getElementById('rs-close').addEventListener('click', () => this._toggleResearch(false));
    this._rsSheet.querySelectorAll('[data-rs]').forEach((b) => b.addEventListener('click', () => {
      this._rsTab = b.dataset.rs;
      this._renderResearch();
    }));
    this._whBtn = document.getElementById('btn-warehouse');
    this._whSheet = document.getElementById('wh-sheet');
    this._whBtn.addEventListener('click', () => this._toggleWarehouse());
    document.getElementById('wh-close').addEventListener('click', () => this._toggleWarehouse(false));
    document.getElementById('btn-store-unit').addEventListener('click', () => this._storeSelectedUnit());

    // 캔버스 포인터 이벤트 (클릭 + 드래그 합치기/자리 맞교환)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (
        this.state === 'gameover' ||
        this.state === 'augment_pick' ||
        this.state === 'merc_pick' ||
        this.state === 'faction_select'
      ) {
        return;
      }
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);

      const canDrag = this.state !== 'augment_equip' && this.state !== 'merc_make_room';
      this.dragState = {
        pointerDown: true,
        active: false,
        fromSlotId: slot && slot.unit && canDrag ? slot.id : null,
        unit: slot && slot.unit ? slot.unit : null,
        startX: pt.x,
        startY: pt.y,
        currX: pt.x,
        currY: pt.y,
      };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);
      this.hoveredSlotId = slot ? slot.id : null;

      if (this.dragState.pointerDown && this.dragState.fromSlotId !== null) {
        this.dragState.currX = pt.x;
        this.dragState.currY = pt.y;
        if (!this.dragState.active && Math.hypot(pt.x - this.dragState.startX, pt.y - this.dragState.startY) > 8) {
          this.dragState.active = true;
        }
      }

      this.canvas.style.cursor = this.dragState.active ? 'grabbing' : (slot ? 'pointer' : 'default');
      if (this._whBtn) this._whBtn.classList.toggle('drop-ready', Boolean(this.dragState.active));
    });

    const finishPointer = (e) => {
      if (!this.dragState.pointerDown) return;
      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const targetSlot = this.track.getSlotAtPoint(pt.x, pt.y);

      if (this._whBtn) this._whBtn.classList.remove('drop-ready');
      const overWh = this.dragState.active && this.dragState.fromSlotId !== null &&
        document.elementFromPoint(e.clientX, e.clientY)?.closest('#btn-warehouse');
      if (overWh) {
        this.selectedSlotId = this.dragState.fromSlotId;
        this._storeSelectedUnit();
      } else if (this.dragState.active && this.dragState.fromSlotId !== null) {
        const fromSlot = this.track.getSlotById(this.dragState.fromSlotId);
        if (fromSlot && targetSlot && fromSlot !== targetSlot) {
          const res = this.unitManager.mergeOrSwapSlots(fromSlot, targetSlot, this.track);
          if (res) {
            if (res.action === 'merge') {
              this.effects.spawnFloatingText(targetSlot.cx, targetSlot.cy - 16, `합치기 x${targetSlot.unit.stack}!`, '#38bdf8', 12);
            }
            this.selectedSlotId = targetSlot.id;
            this._refreshRecipesUI(true);
            this._syncHud();
          }
        }
      } else {
        // 짧은 클릭
        this._handleSlotClick(targetSlot);
      }

      this.dragState.pointerDown = false;
      this.dragState.active = false;
      this.dragState.fromSlotId = null;
      this.dragState.unit = null;
      this._renderFrame();
    };

    this.canvas.addEventListener('pointerup', finishPointer);
    this.canvas.addEventListener('pointercancel', () => {
      this.dragState.pointerDown = false;
      this.dragState.active = false;
      this.dragState.fromSlotId = null;
      this.dragState.unit = null;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredSlotId = null;
    });
  }

  resize(width, height) {
    this.renderer.resize(width, height);
    this.track.updateLayout(width, height);
    this.unitManager.recomputeAdjacencyBuffs(this.track);
    this.heroDuo.update(0, this.track);
    this._renderFrame();
  }

  start() {
    this._resetMatchState();
    this.state = 'faction_select';
    this._renderUnitSpawnerMenu();
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();

    this._lastTimestamp = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this._lastTimestamp) / 1000, 0.1);
      this._lastTimestamp = now;
      this.elapsedAnimTime += dt;

      if (this.bossBannerTimer > 0) {
        this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
      }

      if (this.state === 'running') {
        this.effects.update(dt);
        this.waveTimer = Math.max(0, this.waveTimer - dt);
        this.heroDuo.update(dt, this.track);

        this.enemyManager.update(dt, this.track, (e) => this._onEnemyKilled(e, null));
        this.unitManager.update(
          dt,
          this.track,
          this.enemyManager.enemies,
          this.projectileManager,
          null,
          this.effects,
          this._onEnemyKilled,
        );
        this.projectileManager.update(
          dt,
          this.track,
          this.enemyManager.enemies,
          this.effects,
          {
            gameGold: this.gold,
            onEnemyKilled: this._onEnemyKilled,
            onBonusGold: (amt, gx, gy) => {
              this.gold += amt;
              this.effects.spawnFloatingText(gx, gy - 14, `+${amt}G`, '#fde047', 11);
            },
            onAllySpeedPulse: (u, bonus, dur) => {
              this.unitManager.buffAdjacentAllies(u, this.track, { speedBonus: bonus, duration: dur });
            },
            onAllyDmgPulse: (u, bonus, dur) => {
              this.unitManager.buffAdjacentAllies(u, this.track, { dmgBonus: bonus, duration: dur });
            },
            onAdjCritPulse: (u, bonus, dur) => {
              this.unitManager.buffAdjacentAllies(u, this.track, { critBonus: bonus, duration: dur });
            },
          },
        );
        for (const d of this.unitManager.takeBakerGold(this.track)) {
          this.gold += d.amount;
          this.effects.spawnFloatingText(d.x, d.y - 24, `${d.fish ? '🐟 금 물고기' : '🥐 황금 크루아상'} +${d.amount}G`, '#fde047', 12);
        }
        this.enemyManager.removeDeadEnemies();

        this._checkGameOver();
        if (this.state === 'running' && this.waveTimer <= 0) {
          if (this.enemyManager.enemies.some((e) => e.isBoss)) {
            // 보스 60초 타임어택 실패
            this.gameOverReason = `보스 타임어택 실패! (${this.BOSS_TIME_LIMIT}초 안에 처치하지 못했습니다)`;
            this.state = 'gameover';
          } else {
            this._triggerWaveClear();
          }
        }

        this._syncHud();
      } else if (this.state === 'augment_equip') {
        this.effects.update(dt);
      }

      this._renderFrame();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _resetMatchState() {
    this._runRecorded = false;
    this.gameOverReason = '';
    this.victory = false;
    this.enemyManager.reset();
    this.research = { atk: {}, luck: 0 };
    this._rsHinted = false;
    Unit.researchLevels = this.research.atk;
    this.unitManager.reset(this.track);
    if (this._rsSheet) this._toggleResearch(false);
    if (this._whSheet) { this._toggleWarehouse(false); this._renderWarehouse(); }
    this.projectileManager.reset();
    this.rhythm.reset();
    this.effects.reset();
    this.heroDuo.reset();
    this.heroDuo.update(0, this.track);

    this.gold = this.INITIAL_GOLD;
    this.wave = 1;
    this.waveTimer = this.WAVE_DURATION;
    this.totalKills = 0;
    this.bossBannerTimer = 0;
    this.bossBannerMessage = '';
    this.currentOffers = [];
    this.pendingAugmentId = null;
    this.hoveredSlotId = null;
    this.selectedSlotId = null;
    this._lastTimestamp = performance.now();

    this.enemyManager.spawnOne(this.track, 0);
  }

  applyDifficulty() {
    const d = getDifficulty();
    this.enemyManager.baseSpeed = 120 * d.speed;
    this.enemyManager.baseMaxHp = Math.round(100 * d.hp);
  }

  _vibrate(ms) {
    if (getSettings().vibrate && navigator.vibrate) navigator.vibrate(ms);
  }

  restart() {
    this.applyDifficulty();
    this._resetMatchState();
    this.state = 'faction_select';
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _checkGameOver() {
    if (this.enemyManager.count > this.ENEMY_LIMIT) {
      this.state = 'gameover';
    }
  }

  _syncHud() {
    const count = this.enemyManager.count;
    this.ui.enemyCountValue.textContent = `${count} / ${this.ENEMY_LIMIT}`;
    this.ui.goldValue.textContent = `${this.gold} G`;
    const bossAlive = this.enemyManager.enemies.some((e) => e.isBoss);
    this.ui.waveValue.textContent = `WAVE ${this.wave} · ${bossAlive ? 'BOSS ' : ''}${this.waveTimer.toFixed(1)}s`;

    this.ui.enemyCountCard.classList.remove('warn', 'danger');
    if (count >= 45) this.ui.enemyCountCard.classList.add('danger');
    else if (count >= 35) this.ui.enemyCountCard.classList.add('warn');

    const isFactionSelect = this.state === 'faction_select';
    const isPaused = this.state === 'paused';
    const isGameOver = this.state === 'gameover';
    const isAugPick = this.state === 'augment_pick';
    const isAugEquip = this.state === 'augment_equip';
    const isMercPick = this.state === 'merc_pick';
    const isMercMakeRoom = this.state === 'merc_make_room';
    const isRunning = this.state === 'running';

    this.ui.factionOverlay.classList.toggle('hidden', !isFactionSelect);
    this.ui.btnHudCat.classList.toggle('active', this.faction === 'cat');
    this.ui.btnHudDog.classList.toggle('active', this.faction === 'dog');

    this.ui.pausedBadge.classList.toggle('hidden', !isPaused);
    this.ui.augmentOverlay.classList.toggle('hidden', !isAugPick);
    this.ui.equipBanner.classList.toggle('hidden', !isAugEquip);
    this.ui.mercOverlay.classList.toggle('hidden', !isMercPick);
    this.ui.mercRoomBanner.classList.toggle('hidden', !isMercMakeRoom);

    if (isMercMakeRoom && this.pendingMercDefId) {
      const mDef = UNIT_MAP[this.pendingMercDefId];
      this.ui.mercRoomText.textContent =
        `빈 슬롯이 필요합니다! 필드의 유닛을 클릭해 [판매]하면 [${mDef.name}] 용병이 즉시 합류합니다.`;
    }

    if (this.bossBannerTimer > 0 && !isGameOver) {
      this.ui.bossBanner.textContent = this.bossBannerMessage;
      this.ui.bossBanner.className = `boss-banner ${this.bossBannerType}`;
    } else {
      this.ui.bossBanner.className = 'boss-banner hidden';
    }

    if (isAugEquip && this.pendingAugmentId) {
      const aug = AUGMENT_MAP[this.pendingAugmentId];
      const hasTarget = this.unitManager.hasEquippableUnit();
      this.ui.equipBannerText.textContent = hasTarget
        ? `[${aug.name}] 장착할 유닛을 클릭하세요! (최대 3개, 합성/조합 시 승계)`
        : `[${aug.name}] 장착 가능한 유닛 없음 — 건너뛰기 가능`;
      this.ui.btnEquipSkip.classList.toggle('hidden', hasTarget);
    }

    // 선택된 유닛 액션 바 (정보 + [3합성 승급] + [판매])
    const selSlot = this.selectedSlotId !== null ? this.track.getSlotById(this.selectedSlotId) : null;
    if (selSlot && selSlot.unit && !isAugPick && !isAugEquip && !isMercPick && !isGameOver) {
      const u = selSlot.unit;
      const g = GRADES[u.grade];
      const augStr = u.augments.length > 0
        ? ` · ${u.augments.map((id) => AUGMENT_MAP[id]?.short || id).join('·')}`
        : '';
      const buffStr = u.adjacentSupporterStacks > 0 ? ` · 공속+${u.adjacentSupporterStacks * 25}%` : '';
      const genStr = u.generalSpeedBonus > 0 ? ' · 대장군(공속+25%·치피+30%)' : '';
      let supStr = u.isGoldSupporter ? ` · 웨이브+${u.stack * 15}G` : '';
      if (u.defId === 'dog_corgi_baker' || u.defId === 'cat_scottish_fisher') {
        const fish = u.defId === 'cat_scottish_fisher';
        const left = Math.max(0, Math.ceil(10 - u.ovenTimer));
        const names = fish
          ? { NORMAL: '물고기(인접 공속+30%)', GOLDEN: '금 물고기(+15G)', BURNT: '뼈만 남은 물고기(공격력×1.5)' }
          : { NORMAL: '크루아상(인접 공속+30%)', GOLDEN: '황금 크루아상(+15G)', BURNT: '탄 크루아상(공격력×1.5)' };
        supStr = u.ovenState === 'BAKING'
          ? ` · ${fish ? '🎣 낚시 중' : '🥐 굽는 중'} ${left}s`
          : ` · ${names[u.currentBread]} ${left}s`;
      }

      this.ui.unitInfoText.textContent =
        `[${g.label}] ${u.name} x${u.stack}${buffStr}${genStr}${supStr}${augStr} | ${u.skillDesc}`;
      this.ui.btnSynthUnit.classList.toggle('hidden', !u.canRandomSynthesize || isMercMakeRoom);
      if (u.canRandomSynthesize) {
        const nextLabel = GRADES[g.nextGrade].label;
        this.ui.btnSynthUnit.textContent = `3합성 → ${nextLabel}`;
      }
      this.ui.btnSellUnit.textContent = `판매 (+${u.sellValue} G)`;
      this.ui.unitInfoBar.classList.remove('hidden');
      this._placeInfoBubble(selSlot);
      requestAnimationFrame(() => this._placeInfoBubble(selSlot));
    } else {
      this.ui.unitInfoBar.classList.add('hidden');
    }

    this._refreshResearchButtons();
    this._updateResearchAlert();
    this.ui.btnSummon.disabled = (!isRunning && !isPaused) || this.gold < this.SUMMON_COST;
    this.ui.btnTogglePause.textContent = isPaused ? '재개' : '일시정지';
    this.ui.btnTogglePause.classList.toggle('active', isPaused);
    this.ui.btnTogglePause.disabled = !isRunning && !isPaused;
    this.ui.btnSpawn10.disabled = !isRunning && !isPaused;
    this.ui.btnSkipWave.disabled = !isRunning;
    this.ui.btnAddGold.disabled = isGameOver || isFactionSelect;
    this.ui.btnSpawnDoberman.disabled = !isRunning && !isPaused;
    this.ui.btnToggleSpawner.disabled = !isRunning && !isPaused;
    this.ui.btnLegendMaterials.disabled = !isRunning && !isPaused;
    this.ui.btnGotoBoss.disabled = isGameOver || isFactionSelect;

    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver);
    if (isGameOver) {
      if (!this._runRecorded) {
        this._runRecorded = true;
        recordRun({ wave: this.wave, kills: this.totalKills, victory: this.victory, faction: this.faction });
      }
      const title = this.ui.gameoverOverlay.querySelector('.gameover-title');
      if (title) title.textContent = this.victory ? 'VICTORY!' : 'GAME OVER';
      this.ui.gameoverReason.textContent = this.victory
        ? `🎉 ${this.MAX_WAVE}웨이브 최종 보스를 처치했습니다!`
        : (this.gameOverReason || `트랙 적 수 한도 초과! (${count} / ${this.ENEMY_LIMIT})`);
      this.ui.statWave.textContent = `WAVE ${this.wave}`;
      this.ui.statKills.textContent = `${this.totalKills} 마리`;
      this.ui.statGold.textContent = `${this.gold} G`;
    }
  }

  _renderFrame() {
    this.renderer.render(
      this.track,
      this.enemyManager.enemies,
      this.projectileManager.projectiles,
      this.rhythm,
      this.effects,
      this.heroDuo,
      this.unitManager.buffLinks,
      {
        elapsedTime: this.elapsedAnimTime,
        enemyLimit: this.ENEMY_LIMIT,
        hoveredSlotId: this.hoveredSlotId,
        selectedSlotId: this.selectedSlotId,
        isEquipMode: this.state === 'augment_equip',
        dragState: this.dragState,
      },
    );
  }
}
