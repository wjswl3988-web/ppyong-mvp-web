import { getDifficulty, getSettings, recordRun } from './lobby.js';
import { sfx } from './sfx.js';
import { buildStages, STORY_SPEAKERS, markStoryCleared, getStoryProgress } from './story.js';
import { getMode, todayRule, addCollected, tutorialDone, setTutorialDone } from './meta.js';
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
  RESEARCH_GRADES,
  RESEARCH_MAX_ATK_LEVEL,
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

    this.timeScale = 1;
    this.runTime = 0;
    this.summonCount = 0;
    this.noStackStreak = 0;
    this.craftCount = 0;
    this.revives = 0;
    this.seenIds = new Set();
    this.stats = { summon: 0, synth: 0, craft: 0, lab: 0, reroll: 0, store: 0, sell: 0, bossKill: 0, codex: 0, crafted: new Set() };
    this.story = null;
    this.rule = todayRule();
    this.tutOpen = false;

    this.canvas = canvas;
    this.ui = ui;

    preloadAllUnitSprites();
    preloadFiveStepAssets();

    this.track = new LoopTrack();
    const diff = getDifficulty();
    this.enemyManager = new EnemyManager({
      baseSpawnInterval: 0.85,
      baseSpeed: 120 * diff.speed,
      baseMaxHp: 100,
      diffHp: diff.hp,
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
    this.gold = this.INITIAL_GOLD + (this.rule.startGold || 0);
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

  /** 새 유닛을 얻었을 때: 도감 등록 + 이번 판 기록 */
  _collect(unit, slot) {
    if (!unit) return;
    this.seenIds.add(unit.defId);
    if (addCollected(unit.defId) && slot) {
      this.effects.spawnFloatingText(slot.cx, slot.cy - 36, '✨ NEW! 도감 등록', '#fde68a', 11);
      sfx.play('new');
      if (unit.grade === 'transcendent') this._showBossBanner(`🌟 초월 유닛 [${unit.name}] 첫 완성! 도감에 등록됐어요`, 'down', 3.2);
    }
  }

  _gradeSfx(grade) {
    if (grade === 'legendary' || grade === 'mythic' || grade === 'transcendent') { sfx.play('epic'); this._vibrate([30, 30, 80]); }
    else if (grade === 'epic') { sfx.play('big'); this._vibrate(30); }
    else sfx.play('craft');
  }

  _showBossBanner(message, type = 'down', duration = 2.4) {
    if (type === 'spawn') sfx.play('bossWarn');
    this.bossBannerMessage = message;
    this.bossBannerType = type;
    this.bossBannerTimer = duration;
  }

  _onEnemyKilled = (enemy, killerUnit = null) => {
    sfx.play(enemy.isBoss ? 'bossDown' : 'kill');
    this.totalKills += 1;
    if (killerUnit) {
      killerUnit.killCount = (killerUnit.killCount || 0) + 1;
    }

    const pt = this.track.getPointAtDistance(enemy.distance);
    const mobImg = this.renderer?._mobSprite(enemy.kind || 'mouse') || null;
    const dh = enemy.radius * (enemy.isBoss ? 3.0 : 3.3);
    const dw = mobImg ? dh * (mobImg.naturalWidth / Math.max(1, mobImg.naturalHeight)) : enemy.radius * 2;
    this.effects.spawnEnemyDeathPop(pt.x, pt.y, {
      img: mobImg,
      w: dw,
      h: dh,
      color: enemy.isBoss ? '#facc15' : '#ef4444',
      radius: enemy.radius,
      isBoss: enemy.isBoss,
    });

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
      this.stats.bossKill += 1;
      if (this.story) {
        this._storyTick();
        if (this._storyDone) return;
      }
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
      this._collect(res.unit, res.slot);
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
    if (!this.story) this._showBossBanner(`${this.rule.icon} ${this.rule.label} · ${this.rule.desc}`, 'down', 3);
    sfx.play('tap');
    sfx.bgm(true);
    if (!this.story) this._maybeShowTutorial();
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
      sfx.play('deny');
      this._renderFrame();
      return;
    }

    // 안전장치: 초반 2·4번째 소환, 그리고 4번 연속 겹치지 않으면 겹치는 유닛이 나오게
    const forceDup = this.summonCount === 1 || this.summonCount === 3 || this.noStackStreak >= 4;
    const res = this.unitManager.summonRandom(this.track, preferredSlot, this.faction, this.wave, 0, forceDup);
    if (!res) {
      this.effects.spawnFloatingText(this.track.cx, this.track.cy, '18칸이 가득 찼습니다! 유닛을 판매하세요', '#f87171', 13);
      this._renderFrame();
      return;
    }

    this.gold -= this.SUMMON_COST;
    this.summonCount += 1;
    this.stats.summon += 1;
    this.noStackStreak = res.unit.stack > 1 ? 0 : this.noStackStreak + 1;
    const g = GRADES[res.unit.grade];
    if (res.unit.grade === 'common' || res.unit.grade === 'rare') sfx.play('summon'); else this._gradeSfx(res.unit.grade);
    this._collect(res.unit, res.slot);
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
    this.stats.synth += 1;
    if (res.unit.grade === 'common' || res.unit.grade === 'rare') sfx.play('merge'); else this._gradeSfx(res.unit.grade);
    this._collect(res.unit, res.slot);
    this.selectedSlotId = res.slot.id;
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
  }

  _craftRecipe(recipe) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const res = this.unitManager.craftRecipe(recipe, this.track);
    if (!res) return;
    this.craftCount += 1;
    this.stats.craft += 1;
    this.stats.crafted.add(recipe.resultId);

    if (res.toWarehouse) {
      const wd = UNIT_MAP[res.defId];
      this._gradeSfx(wd.grade);
      this.seenIds.add(res.defId);
      addCollected(res.defId);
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
    this._gradeSfx(res.unit.grade);
    this._collect(res.unit, res.slot);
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
    sfx.play('store');
    this.stats.store += 1;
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

  _rsCost(gid, lv) { return Math.round(researchAtkCost(gid, lv) * (this.rule.researchMul || 1) / 10) * 10; }

  _renderResearch() {
    const body = document.getElementById('rs-body');
    const rs = this.research;
    const pct = (v) => `${(v * 100).toFixed(1).replace(/\.0$/, '')}%`;
    let h = '<p class="rs-note">칸을 누르면 바로 강화돼요! 이번 판에서만 적용 · 레벨당 공격력 +15% (최대 Lv10)</p><div class="rs-tiles">';
    for (const gid of RESEARCH_GRADES) {
      const gr = GRADES[gid];
      const lv = rs.atk[gid] || 0;
      const maxed = lv >= RESEARCH_MAX_ATK_LEVEL;
      const cost = this._rsCost(gid, lv);
      h += `<button type="button" class="rs-tile" data-atk="${gid}" data-cost="${maxed ? '' : cost}" style="--gc:${gr.color}">
        <span class="rs-t-name">${gr.label}</span>
        <span class="rs-t-lv">Lv ${lv}/${RESEARCH_MAX_ATK_LEVEL}</span>
        <b class="rs-t-pct">${lv ? `+${Math.round(lv * RESEARCH_ATK_PER_LEVEL * 100)}%` : '공격력'}</b>
        <span class="rs-bar"><i style="width:${(lv / RESEARCH_MAX_ATK_LEVEL) * 100}%"></i></span>
        <span class="rs-t-cost">${maxed ? 'MAX' : `⬆ ${cost}G`}</span>
      </button>`;
    }
    h += '</div>';
    body.innerHTML = h;
    body.querySelectorAll('[data-atk]').forEach((b) => b.addEventListener('click', () => this._buyResearchAtk(b.dataset.atk, b)));
    this._refreshResearchButtons();
  }

  // 지금 살 수 있는 연구소 항목이 있는지 (버튼 알림용)
  _researchAffordable() {
    const rs = this.research;
    if (!rs) return false;
    let min = Infinity;
    for (const gid of RESEARCH_GRADES) {
      const lv = rs.atk[gid] || 0;
      if (lv < RESEARCH_MAX_ATK_LEVEL) min = Math.min(min, this._rsCost(gid, lv));
    }
    // 소환(2번)할 골드를 남기고도 살 수 있을 때만 알림 (초반부터 계속 켜져 있지 않게)
    return this.gold >= min + this.SUMMON_COST * 2;
  }

  _updateResearchAlert() {
    if (!this._rsBtn) return;
    // 스토리 1~4장에서는 아직 연구소를 배우기 전이라 알림을 끈다
    const storyLocked = this.story && !['s5', 's6'].includes(this.story.id);
    const ok = !storyLocked && (this.state === 'running' || this.state === 'paused') && this._researchAffordable();
    this._rsBtn.classList.toggle('ready', ok);
    if (ok && !this._rsHinted && this.state === 'running') {
      this._rsHinted = true;
      this._showBossBanner('🔬 연구소를 쓸 수 있어요! 골드로 유닛을 강화해보세요', 'down', 2.6);
    }
  }

  _refreshResearchButtons() {
    if (!this._rsSheet || this._rsSheet.classList.contains('hidden')) return;
    this._rsSheet.querySelectorAll('.rs-tile').forEach((b) => {
      const c = Number(b.dataset.cost);
      b.classList.toggle('cant', !c || this.gold < c);
      b.classList.toggle('maxed', !c);
    });
  }

  _buyResearchAtk(gid, el = null) {
    if (this.state !== 'running' && this.state !== 'paused') return;
    const lv = this.research.atk[gid] || 0;
    if (lv >= RESEARCH_MAX_ATK_LEVEL) return;
    const cost = this._rsCost(gid, lv);
    if (this.gold < cost) { this._showBossBanner(`골드가 부족해요 (${cost}G 필요)`, 'down', 1.0); return; }
    this.gold -= cost;
    this.research.atk[gid] = lv + 1;
    this.stats.lab += 1;
    sfx.play('upgrade');
    this._showBossBanner(`${GRADES[gid].label} 공격력 Lv${lv + 1}! (+${Math.round((lv + 1) * RESEARCH_ATK_PER_LEVEL * 100)}%)`, 'down', 1.3);
    this._renderResearch();
    this._syncHud();
  }

  /* ---------- 리롤: 같은 등급의 다른 유닛으로 교체 (판매가 ×2 × 마리수) ---------- */
  _rerollCost(unit) {
    return Math.round(unit.gradeInfo.sellPerUnit * 2 * unit.stack * (this.rule.rerollMul || 1) / 5) * 5;
  }

  _rerollSelectedUnit() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.selectedSlotId === null) return;
    const slot = this.track.getSlotById(this.selectedSlotId);
    if (!slot || !slot.unit || !this.unitManager.canReroll(slot.unit)) return;
    const cost = this._rerollCost(slot.unit);
    if (this.gold < cost) {
      this.effects.spawnFloatingText(slot.cx, slot.cy - 14, `${cost}G 필요!`, '#f87171', 13);
      this._renderFrame();
      return;
    }
    const res = this.unitManager.rerollSlot(slot, this.track, this.faction);
    if (!res) return;
    this.gold -= cost;
    const g = GRADES[res.unit.grade];
    this.effects.spawnExplosion(slot.cx, slot.cy, 60);
    this.effects.spawnFloatingText(slot.cx, slot.cy - 18, `🎲 ${res.unit.name}!`, g.color, 13);
    sfx.play('reroll');
    this.stats.reroll += 1;
    this._collect(res.unit, slot);
    this._refreshRecipesUI(true);
    this._syncHud();
    this._renderFrame();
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
    sfx.play('tap');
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
    sfx.play('sell');
    this.stats.sell += 1;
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
      sfx.play('wave');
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
      const boss = this.enemyManager.spawnBoss(this.track);
      this._showBossBanner(`WARNING! WAVE ${this.wave} BOSS · ${boss.trait.label}`, 'spawn', 3.2);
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
      if (this.codexOpen) this.stats.codex += 1;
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

    this.ui.btnRestart.addEventListener('click', () => this.restartSame());
    document.getElementById('btn-revive')?.addEventListener('click', () => this._revive());
    this._btnSpeed = document.getElementById('btn-speed');
    this._btnSpeed?.addEventListener('click', () => {
      this.timeScale = this.timeScale >= 3 ? 1 : this.timeScale + 1;
      this._btnSpeed.textContent = `⏩ x${this.timeScale}`;
      this._btnSpeed.classList.toggle('on', this.timeScale > 1);
      sfx.play('tap');
    });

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
    this._btnReroll = document.getElementById('btn-reroll-unit');
    this._btnReroll.addEventListener('click', () => this._rerollSelectedUnit());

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
      for (let k = 0; k < this.timeScale; k++) {
        if (this.state !== 'running') break;
        this._advance(dt);
      }
      if (this.state !== 'running') this._advance(dt);
      this._renderFrame();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  // 한 프레임 진행(렌더 제외). 테스트/시뮬레이션에서 빠르게 돌릴 수 있도록 분리.
  _advance(dt) {
    this.elapsedAnimTime += dt;
    if (this.story && !this._storyDone && !this.tutOpen) this._storyTick();

      if (this.bossBannerTimer > 0) {
        this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
      }

      if (this.state === 'running' && !this.tutOpen) {
        this.runTime += dt;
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
  }

  _resetMatchState() {
    this.applyDifficulty();
    this._runRecorded = false;
    this._resultShown = false;
    this.runTime = 0;
    this.summonCount = 0;
    this.noStackStreak = 0;
    this.craftCount = 0;
    this.revives = 0;
    this.seenIds = new Set();
    this.stats = { summon: 0, synth: 0, craft: 0, lab: 0, reroll: 0, store: 0, sell: 0, bossKill: 0, codex: 0, crafted: new Set() };
    this._storyObj = -1;
    this._storyDone = false;
    this._storySig = '';
    this.gameOverReason = '';
    this.victory = false;
    this.enemyManager.reset();
    this.research = { atk: {} };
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
    const r = (this.rule = todayRule());
    this.MAX_WAVE = getMode().maxWave;
    this.SUMMON_COST = r.summonCost || 50;
    this.KILL_GOLD = Math.round(5 * (r.killGoldMul || 1));
    this.enemyManager.baseSpeed = 120 * d.speed * (r.enemySpeed || 1);
    this.enemyManager.baseMaxHp = 100;
    this.enemyManager.diffHp = d.hp;
    this.enemyManager.ruleHp = r.enemyHp || 1;
    // 빠른 판(20웨이브)은 곡선을 압축해서 20웨이브가 정식 판 후반만큼 단단하게
    this.enemyManager.hpGrowth = (d.growth || 1.17) + (getMode().id === 'short' ? 0.07 : 0);
    Unit.ruleMults = r.dmg || {};
    if (this.story) {
      // 스토리: 부드러운 난이도 + 오늘의 규칙 없음 + 느긋한 소환 간격
      this.rule = { id: 'story', icon: '📖', label: '스토리', desc: '' };
      this.MAX_WAVE = 999;
      this.SUMMON_COST = 50;
      this.KILL_GOLD = 5;
      this.enemyManager.baseSpeed = 120;
      this.enemyManager.diffHp = 0.7;
      this.enemyManager.ruleHp = 1;
      this.enemyManager.hpGrowth = 1.12;
      this.enemyManager.baseSpawnInterval = 2.4;
      Unit.ruleMults = {};
    } else {
      this.enemyManager.baseSpawnInterval = 0.85;
    }
    const kh = document.querySelector('#btn-summon .key-hint');
    if (kh) kh.textContent = `${this.SUMMON_COST} G`;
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
      const canRe = this.unitManager.canReroll(u) && !isMercMakeRoom;
      this._btnReroll.classList.toggle('hidden', !canRe);
      if (canRe) {
        const rc = this._rerollCost(u);
        this._btnReroll.textContent = `🎲 리롤 ${rc}G`;
        this._btnReroll.classList.toggle('cant', this.gold < rc);
      }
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

    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver || !!this.story);
    if (isGameOver && !this._resultShown) {
      this._resultShown = true;
      this._showResult();
    }
  }

  /* ---------- 결과 화면 ---------- */
  _showResult() {
    if (this.story) { this._showStoryResult(); return; }
    sfx.bgm(false);
    sfx.play(this.victory ? 'win' : 'over');
    this._vibrate(this.victory ? [60, 40, 60, 40, 120] : [120]);
    let prevBest = 0;
    if (!this._runRecorded) {
      this._runRecorded = true;
      prevBest = recordRun({ wave: this.wave, kills: this.totalKills, victory: this.victory, faction: this.faction }) || 0;
    }
    const $ = (id) => document.getElementById(id);
    const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const title = this.ui.gameoverOverlay.querySelector('.gameover-title');
    if (title) title.textContent = this.victory ? 'VICTORY!' : 'GAME OVER';
    this.ui.gameoverReason.textContent = this.victory
      ? `🎉 ${this.MAX_WAVE}웨이브 최종 보스를 처치했어요!`
      : (this.gameOverReason || `트랙 적 수 한도 초과! (${this.enemyManager.count} / ${this.ENEMY_LIMIT})`);
    const isNew = this.wave > prevBest && prevBest > 0;
    this.ui.statWave.innerHTML = `WAVE ${this.wave}${isNew ? ' <em class="new-rec">🎉 신기록!</em>' : ''}`;
    this.ui.statKills.textContent = `${this.totalKills} 마리`;
    this.ui.statGold.textContent = `${this.gold} G`;
    $('stat-time').textContent = mmss(this.runTime);
    $('stat-crafts').textContent = `${this.craftCount}번`;

    // 아쉬움 포인트: 보스 체력 / 초월 진행도
    const lines = [];
    const boss = this.enemyManager.enemies.find((e) => e.isBoss);
    if (!this.victory && boss) {
      const pct = Math.max(1, Math.ceil((boss.hp / boss.maxHp) * 100));
      lines.push(`👹 보스 체력이 <b>${pct}%</b> 남았어요${pct <= 25 ? ' — 거의 다 왔어요!' : ''}`);
    } else if (!this.victory) {
      const nextBoss = Math.ceil((this.wave + 1) / this.BOSS_INTERVAL) * this.BOSS_INTERVAL;
      if (nextBoss <= this.MAX_WAVE) lines.push(`🎯 다음 보스는 WAVE ${nextBoss} (${nextBoss - this.wave}웨이브 남음)`);
    }
    const topId = this.faction === 'cat' ? 'cat_nyangachi' : 'dog_gaeyachi';
    const topRec = RECIPES.find((r) => r.resultId === topId);
    if (topRec) {
      const have = topRec.ingredients.filter((i) => this.seenIds.has(i.id)).length;
      const topName = UNIT_MAP[topId]?.name || '초월';
      if (this.seenIds.has(topId)) lines.push(`🌟 초월 유닛 <b>${topName}</b> 완성!`);
      else lines.push(`🌟 초월 [${topName}] 재료 신화 <b>${have}/${topRec.ingredients.length}</b> 완성`);
    }
    // 놓친 선택 힌트
    const full = this.track.slots.every((sl) => sl.unit);
    const labLv = Object.values(this.research.atk).reduce((a, b) => a + b, 0);
    if (this.gold >= 400 && full) lines.push('💡 칸이 가득 차서 골드 <b>' + this.gold + 'G</b>가 남았어요. 약한 유닛은 판매/📦창고로 자리를 비워보세요');
    else if (this.gold >= 400) lines.push('💡 남은 골드 <b>' + this.gold + 'G</b> — 🔬연구소나 🎲리롤에 써보세요');
    else if (labLv === 0 && this.wave >= 8) lines.push('💡 🔬연구소를 한 번도 안 썼어요. 공격력이 +15%씩 올라요!');
    lines.push(`${this.rule.icon} 오늘의 규칙: <b>${this.rule.label}</b> — ${this.rule.desc}`);
    $('result-notes').innerHTML = lines.map((l) => `<li>${l}</li>`).join('');
    const rv = $('btn-revive');
    if (rv) rv.classList.toggle('hidden', this.victory || this.revives >= 1);
  }

  /** 이어하기(1회): 적을 정리하고 같은 웨이브에서 계속 — 나중에 보상형 광고 자리 */
  _revive() {
    if (this.state !== 'gameover' || this.victory || this.revives >= 1) return;
    this.revives += 1;
    this.enemyManager.enemies = this.enemyManager.enemies.filter((e) => e.isBoss);
    if (this.enemyManager.enemies.length) this.waveTimer = Math.max(this.waveTimer, 30);
    else this.waveTimer = Math.max(this.waveTimer, 15);
    this.gameOverReason = '';
    this._runRecorded = false;
    this._resultShown = false;
    this.state = 'running';
    this._lastTimestamp = performance.now();
    sfx.bgm(true);
    sfx.play('upgrade');
    this._showBossBanner('💖 이어하기! 적을 정리했어요', 'down', 2);
    this._syncHud();
    this._renderFrame();
  }

  /* ---------- 스토리 모드 ---------- */
  startStory(id, faction, { skipIntro = false } = {}) {
    const stages = buildStages(faction);
    const idx = stages.findIndex((x) => x.id === id);
    if (idx < 0) return;
    const stage = stages[idx];
    this.story = { id, stage, stages, idx, faction };
    this._storyObj = -1;
    // 세로 화면에서는 목표 바(레시피 그림 포함)가 유닛을 가리지 않게 판을 아래로 내림
    this.track.topInset = 78;
    if (this.renderer.width) this.resize(this.renderer.width, this.renderer.height);
    document.getElementById('story-result')?.classList.add('hidden');
    this.timeScale = 1;
    if (this._btnSpeed) { this._btnSpeed.textContent = '⏩ x1'; this._btnSpeed.classList.remove('on'); }
    this.state = 'faction_select';
    this._selectFaction(faction, { resetBoard: true });
    this.gold = stage.gold;
    for (const g of stage.gifts || []) this.unitManager.addOrStackUnit(g.id, this.track, { count: g.count });
    this.selectedSlotId = null;
    for (const t of this.track.slots) if (t.unit) this.seenIds.add(t.unit.defId);
    this._refreshRecipesUI(true);
    this._storyRender(true);
    this._syncHud();
    this._renderFrame();
    if (!skipIntro) this._storyDialog(stage.intro);
  }

  _storyProgress() {
    return this.story.stage.objectives.map((o) => {
      const v = Math.max(0, Math.min(o.target, o.value(this)));
      return { o, v, done: v >= o.target };
    });
  }

  _storyTick() {
    if (!this.story || this._storyDone) return;
    if (this.state !== 'running' && this.state !== 'paused' && this.state !== 'merc_pick' && this.state !== 'merc_make_room') return;
    const prog = this._storyProgress();
    // 새 단계에 들어가면 재료 지급 + 한 줄 안내
    const curIdx = prog.findIndex((p) => !p.done);
    if (curIdx >= 0 && curIdx !== this._storyObj) {
      if (this._storyObj >= 0) { sfx.play('new'); this._vibrate(20); }
      this._storyObj = curIdx;
      document.body.classList.toggle('story-synth', curIdx === 1);
      const o = prog[curIdx].o;
      if (o.onStart) o.onStart(this);
      if (o.say) this._showBossBanner(o.say, 'down', 3.2);
    }
    const sig = prog.map((p) => p.v).join(',') + '|' + curIdx;
    if (sig !== this._storySig) { this._storySig = sig; this._storyRender(); }
    if (prog.every((p) => p.done)) {
      this._storyDone = true;
      markStoryCleared(this.story.id);
      this.victory = true;
      this.mercOffers = [];
      this.state = 'gameover';
      this._syncHud();
    }
  }

  _storyRender(force = false) {
    const bar = document.getElementById('story-bar');
    if (!bar) return;
    if (!this.story) { bar.classList.add('hidden'); return; }
    const { stage } = this.story;
    const prog = this._storyProgress();
    const cur = prog.find((p) => !p.done) || prog[prog.length - 1];
    document.getElementById('sb-title').textContent = stage.title;
    document.getElementById('sb-cur').innerHTML = `<b>${prog.filter((p) => p.done).length + (cur.done ? 0 : 1)}/${prog.length}</b> ${cur.o.text} <em>(${cur.v}/${cur.o.target})</em>`;
    document.getElementById('sb-hint').textContent = cur.o.hint ? `💡 ${cur.o.hint}` : '';
    const rec = cur.o.recipe;
    const rbox = document.getElementById('sb-recipe');
    if (rec && !cur.done) {
      const img = (id, n) => `<span class="sb-u"><img src="${UNIT_MAP[id].spritePath}" alt="">${n > 1 ? `<i>×${n}</i>` : ''}<small>${(UNIT_MAP[id].name.match(/\((.*)\)/) || [0, UNIT_MAP[id].name])[1]}</small></span>`;
      rbox.innerHTML = rec.ingredients.map((i) => img(i.id, i.count)).join('<b>＋</b>') + '<b>→</b>' + img(rec.result, 1);
      rbox.classList.remove('hidden');
    } else { rbox.classList.add('hidden'); rbox.innerHTML = ''; }
    document.getElementById('sb-list').innerHTML = prog.map((p) => `<li class="${p.done ? 'ok' : ''}">${p.done ? '✔' : '○'} ${p.o.text} <em>${p.v}/${p.o.target}</em></li>`).join('');
    bar.classList.remove('hidden');
    if (force) document.getElementById('sb-list').classList.add('hidden');
    if (!this._sbBound) {
      this._sbBound = true;
      document.getElementById('sb-head').addEventListener('click', () => document.getElementById('sb-list').classList.toggle('hidden'));
    }
  }

  /** 대사 카드: 탭하면 다음 줄 (게임 시간은 멈춤) */
  _storyDialog(lines, onDone = null) {
    const ov = document.getElementById('story-dialog');
    if (!ov || !lines || !lines.length) { if (onDone) onDone(); return; }
    let i = 0;
    this.tutOpen = true;
    const show = () => {
      const [who, text] = lines[i];
      const sp = STORY_SPEAKERS[who === 'cat' || who === 'dog' || who === 'n' ? who : 'n'];
      document.getElementById('sd-icon').textContent = sp.icon;
      document.getElementById('sd-name').textContent = sp.name;
      document.getElementById('sd-text').textContent = text;
      document.getElementById('sd-next').textContent = i >= lines.length - 1 ? '시작!' : '다음 ▶';
    };
    const finish = () => { ov.classList.add('hidden'); this.tutOpen = false; this._lastTimestamp = performance.now(); if (onDone) onDone(); };
    const next = () => { sfx.play('tap'); if (i >= lines.length - 1) finish(); else { i += 1; show(); } };
    document.getElementById('sd-next').onclick = next;
    document.getElementById('sd-card').onclick = (e) => { if (e.target.id !== 'sd-skip' && e.target.id !== 'sd-next') next(); };
    document.getElementById('sd-skip').onclick = (e) => { e.stopPropagation(); finish(); };
    show();
    ov.classList.remove('hidden');
  }

  _showStoryResult() {
    sfx.bgm(false);
    const cleared = this._storyDone;
    sfx.play(cleared ? 'win' : 'over');
    this._vibrate(cleared ? [60, 40, 60, 40, 120] : [120]);
    const { stage, stages, idx, faction } = this.story;
    const prog = this._storyProgress();
    const box = document.getElementById('story-result');
    const next = stages[idx + 1];
    const quote = (stage.outro || []).map(([who, t]) => `<p class="sr-q"><b>${STORY_SPEAKERS[who].icon} ${STORY_SPEAKERS[who].name}</b> ${t}</p>`).join('');
    const list = prog.map((p) => `<li class="${p.done ? 'ok' : ''}">${p.done ? '✔' : '○'} ${p.o.text}</li>`).join('');
    const failHint = (prog.find((p) => !p.done)?.o.hint) || '재료는 📖 버튼에서 확인할 수 있어요';
    document.getElementById('sr-title').textContent = cleared ? '🎓 튜토리얼 완료!' : '😿 아쉬워요! 한 번 더?';
    document.getElementById('sr-sub').textContent = stage.title;
    document.getElementById('sr-body').innerHTML = (cleared ? quote : `<p class="sr-q">적이 너무 많이 쌓였어요. 💡 ${failHint}</p>`) + `<ul class="sr-list">${list}</ul>`;
    const nextBtn = document.getElementById('sr-next');
    nextBtn.classList.toggle('hidden', !(cleared && next));
    if (next) nextBtn.textContent = `다음 이야기 ▶ ${next.title.split('. ')[1] || ''}`;
    nextBtn.onclick = () => this.startStory(next.id, faction);
    document.getElementById('sr-retry').onclick = () => this.startStory(this.story.id, faction, { skipIntro: true });
    document.getElementById('sr-list').onclick = () => { sessionStorage.setItem('ppyong_skip_splash', '1'); sessionStorage.setItem('ppyong_open_story', '1'); location.reload(); };
    box.classList.remove('hidden');
  }

  /** 같은 진영으로 바로 다시 시작 */
  restartSame() {
    const f = this.faction;
    if (this.story) { this.startStory(this.story.id, f, { skipIntro: true }); return; }
    this.applyDifficulty();
    this._resetMatchState();
    this.state = 'faction_select';
    this._selectFaction(f, { resetBoard: true });
  }

  /* ---------- 첫 판 안내 ---------- */
  _maybeShowTutorial() {
    if (tutorialDone() || this.tutOpen) return;
    const steps = [
      ['🎲 소환', '아래 <b>유닛 소환</b> 버튼으로 유닛을 뽑아요. 한 칸에는 같은 유닛이 3마리까지 겹쳐요.'],
      ['✋ 드래그', '유닛을 끌어서 다른 칸에 놓으면 <b>자리 바꾸기·합치기</b>예요. 같은 유닛 3마리가 모이면 <b>3합성</b>으로 한 단계 위가 돼요!'],
      ['✨ 조합', '재료가 모이면 <b>조합 가능!</b> 아이콘이 떠요. 눌러서 강한 유닛을 만들고, <b>📖</b>에서 레시피를 확인해요.'],
      ['💰 골드', '골드는 소환 · <b>🔬연구소</b>(공격력 강화) · <b>🎲리롤</b> · <b>📦창고</b>에 써요. 10·20·30웨이브엔 보스가 와요. 칸이 가득 차면 약한 유닛은 팔아요!'],
    ];
    const ov = document.getElementById('tut-overlay');
    if (!ov) return;
    let i = 0;
    this.tutOpen = true;
    const render = () => {
      document.getElementById('tut-title').innerHTML = steps[i][0];
      document.getElementById('tut-text').innerHTML = steps[i][1];
      document.getElementById('tut-dots').innerHTML = steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
      document.getElementById('tut-next').textContent = i === steps.length - 1 ? '시작하기!' : '다음';
    };
    const close = () => { ov.classList.add('hidden'); this.tutOpen = false; setTutorialDone(true); sfx.play('tap'); this._lastTimestamp = performance.now(); };
    document.getElementById('tut-next').onclick = () => { sfx.play('tap'); if (i >= steps.length - 1) close(); else { i += 1; render(); } };
    document.getElementById('tut-skip').onclick = close;
    render();
    ov.classList.remove('hidden');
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
