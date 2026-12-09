import { LoopTrack } from './track.js';
import { EnemyManager } from './enemy.js';
import { UnitManager } from './unit.js';
import { ProjectileManager } from './projectile.js';
import { RhythmEngine } from './rhythm.js';
import { EffectsManager } from './effects.js';
import { HeroDuo } from './heroes.js';
import { Renderer } from './renderer.js';
import { AUGMENT_MAP, rollRandomAugments } from './augments.js';

/**
 * Game — 순수 디펜스 밸런스 테스트 컨트롤러
 * - 피버 타임 / 뿅망치 공격 임시 비활성화 (주인공 냥아치·개야치는 상단 응원 마스코트로 유지)
 * - 웨이브 클리어 보너스: 기본 100 G + 잔여 적 적을수록 보너스 코인(최대 +50 G)
 * - 18칸 유닛(70% 딜러 / 30% 버프 서포터) + 3택 1 증강 + 5웨이브 보스전 + 50마리 초과 게임 오버
 */
export class Game {
  constructor({ canvas, ui }) {
    this.FEVER_ENABLED = false; // 순수 디펜스 밸런스 측정용 임시 비활성화 플래그
    this.ENEMY_LIMIT = 50;
    this.WAVE_DURATION = 30.0;
    this.INITIAL_GOLD = 150;
    this.UNIT_COST = 50;
    this.SELL_REFUND = 25;
    this.KILL_GOLD = 5;
    this.BOSS_KILL_GOLD = 200;
    this.WAVE_BASE_REWARD = 100;
    this.WAVE_CLEAR_MAX_BONUS = 50;
    this.REROLL_COST = 30;

    this.canvas = canvas;
    this.ui = ui;

    this.track = new LoopTrack();
    this.enemyManager = new EnemyManager({
      baseSpawnInterval: 0.85,
      baseSpeed: 120,
      baseMaxHp: 100,
    });
    this.unitManager = new UnitManager();
    this.projectileManager = new ProjectileManager();
    // 모듈 구조 보존 (추후 FEVER_ENABLED = true 시 즉시 복원 가능)
    this.rhythm = new RhythmEngine({ bpm: 120, feverDuration: 8.0 });
    this.effects = new EffectsManager();
    this.heroDuo = new HeroDuo();
    this.renderer = new Renderer(canvas);

    // 'running' | 'paused' | 'augment_pick' | 'augment_equip' | 'gameover'
    this.state = 'running';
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

    this.hoveredSlotId = null;
    this.selectedSlotId = null;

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

  _onEnemyKilled = (enemy) => {
    this.totalKills += 1;
    const pt = this.track.getPointAtDistance(enemy.distance);

    if (enemy.isBoss) {
      this.gold += this.BOSS_KILL_GOLD;
      this.effects.spawnExplosion(pt.x, pt.y, 120);
      this.effects.spawnFloatingText(pt.x, pt.y - 24, `+${this.BOSS_KILL_GOLD}G!`, '#fde047', 16);
      this._showBossBanner(`BOSS DOWN! +${this.BOSS_KILL_GOLD} G`, 'down', 2.6);
    } else {
      this.gold += this.KILL_GOLD;
      this.effects.spawnFloatingText(pt.x, pt.y - 10, `+${this.KILL_GOLD}G`, '#fde047', 11);
    }
  };

  _triggerWaveClear() {
    const baseReward = this.WAVE_BASE_REWARD;
    const remainingEnemies = this.enemyManager.count;
    // 트랙에 남은 적이 적을수록 보너스 코인 (0마리 = +50 G, 50마리 = +0 G)
    const clearRatio = Math.max(0, 1 - remainingEnemies / this.ENEMY_LIMIT);
    const defenseBonus = Math.round(this.WAVE_CLEAR_MAX_BONUS * clearRatio);
    this.gold += baseReward + defenseBonus;

    this.state = 'augment_pick';
    this.pendingAugmentId = null;
    this.currentOffers = rollRandomAugments(3);

    this.ui.waveClearTitle.textContent = `WAVE ${this.wave} CLEAR!`;
    this.ui.waveClearReward.textContent =
      `기본 보상 +${baseReward} G  +  방어 보너스 +${defenseBonus} G (잔여 적 ${remainingEnemies}마리)`;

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
        <div class="aug-cta">선택 후 공격 유닛 지정</div>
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

    if (this.wave % 5 === 0) {
      this.enemyManager.spawnBoss(this.track);
      this._showBossBanner(`WARNING! WAVE ${this.wave} BOSS 등장!`, 'spawn', 2.5);
    }

    this.state = 'running';
    this._lastTimestamp = performance.now();
    this._syncHud();
    this._renderFrame();
  }

  _sellSelectedUnit() {
    if (this.state !== 'running' && this.state !== 'paused') return;
    if (this.selectedSlotId === null) return;
    const slot = this.track.getSlotById(this.selectedSlotId);
    if (!slot || !slot.unit) return;

    this.unitManager.removeUnit(slot, this.track);
    this.gold += this.SELL_REFUND;
    this.effects.spawnFloatingText(slot.cx, slot.cy - 14, `+${this.SELL_REFUND}G 판매`, '#4ade80', 12);
    this.selectedSlotId = null;
    this._syncHud();
    this._renderFrame();
  }

  _bindEvents() {
    this.ui.btnSellUnit.addEventListener('click', () => {
      this._sellSelectedUnit();
    });

    this.ui.btnReroll.addEventListener('click', () => {
      if (this.state !== 'augment_pick') return;
      if (this.gold < this.REROLL_COST) return;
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

    if (this.ui.btnAddGold) {
      this.ui.btnAddGold.addEventListener('click', () => {
        if (this.state === 'gameover') return;
        this.gold += 500;
        if (this.state === 'augment_pick') {
          this._renderAugmentCards();
        }
        this._syncHud();
        this._renderFrame();
      });
    }

    if (this.ui.btnGotoBoss) {
      this.ui.btnGotoBoss.addEventListener('click', () => {
        if (this.state === 'gameover') return;
        this.wave = 5;
        this.waveTimer = this.WAVE_DURATION;
        this.pendingAugmentId = null;
        this.enemyManager.setWave(5);
        this.enemyManager.spawnBoss(this.track);
        this._showBossBanner('WARNING! WAVE 5 BOSS 등장!', 'spawn', 2.6);
        this.state = 'running';
        this._lastTimestamp = performance.now();
        this._syncHud();
        this._renderFrame();
      });
    }

    if (this.ui.btnSkipWave) {
      this.ui.btnSkipWave.addEventListener('click', () => {
        if (this.state !== 'running') return;
        this.waveTimer = 0;
        this._triggerWaveClear();
      });
    }

    this.canvas.addEventListener('mousemove', (e) => {
      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);
      this.hoveredSlotId = slot ? slot.id : null;
      this.canvas.style.cursor = slot ? 'pointer' : 'default';
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.hoveredSlotId = null;
      this.canvas.style.cursor = 'default';
    });

    this.canvas.addEventListener('click', (e) => {
      if (this.state === 'gameover' || this.state === 'augment_pick') return;

      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);

      if (this.state === 'augment_equip') {
        if (!slot) return;
        if (!slot.unit) {
          if (this.gold >= this.UNIT_COST) {
            this.gold -= this.UNIT_COST;
            const newUnit = this.unitManager.placeRandomUnit(slot, this.track, {
              isOverdriveActive: false,
              forceRole: 'dealer',
            });
            newUnit.addAugment(this.pendingAugmentId);
            const aug = AUGMENT_MAP[this.pendingAugmentId];
            this.effects.spawnFloatingText(slot.cx, slot.cy - 18, `${aug.short} 장착!`, aug.color, 13);
            this.selectedSlotId = slot.id;
            this._startNextWave();
          } else {
            this.effects.spawnFloatingText(slot.cx, slot.cy - 12, '공격 유닛을 클릭하세요!', '#fde047', 12);
          }
          return;
        }

        if (slot.unit.isBuffer) {
          this.effects.spawnFloatingText(slot.cx, slot.cy - 16, '공격 유닛에만 장착 가능!', '#4ade80', 12);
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
        if (this.gold < this.UNIT_COST) {
          this.effects.spawnFloatingText(slot.cx, slot.cy - 14, `${this.UNIT_COST}G 필요!`, '#f87171', 12);
          this._renderFrame();
          return;
        }
        this.gold -= this.UNIT_COST;
        const unit = this.unitManager.placeRandomUnit(slot, this.track, {
          isOverdriveActive: false,
        });
        const label = unit.isBuffer ? '버프 서포터!' : '공격 유닛!';
        const color = unit.isBuffer ? '#4ade80' : '#60a5fa';
        this.effects.spawnFloatingText(slot.cx, slot.cy - 16, label, color, 12);
        this.selectedSlotId = slot.id;
      } else {
        this.selectedSlotId = this.selectedSlotId === slot.id ? null : slot.id;
      }

      this._syncHud();
      this._renderFrame();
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

    this.ui.btnRestart.addEventListener('click', () => {
      this.restart();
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
    this.restart();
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

        this.enemyManager.update(dt, this.track);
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
          null,
          this._onEnemyKilled,
        );
        this.enemyManager.removeDeadEnemies();

        this._checkGameOver();
        if (this.state === 'running' && this.waveTimer <= 0) {
          this._triggerWaveClear();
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

  restart() {
    this.enemyManager.reset();
    this.unitManager.reset(this.track);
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
    this.state = 'running';
    this._lastTimestamp = performance.now();

    this.enemyManager.spawnOne(this.track, 0);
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
    this.ui.waveValue.textContent = `WAVE ${this.wave} · ${this.waveTimer.toFixed(1)}s`;

    this.ui.enemyCountCard.classList.remove('warn', 'danger');
    if (count >= 45) {
      this.ui.enemyCountCard.classList.add('danger');
    } else if (count >= 35) {
      this.ui.enemyCountCard.classList.add('warn');
    }

    const isPaused = this.state === 'paused';
    const isGameOver = this.state === 'gameover';
    const isAugPick = this.state === 'augment_pick';
    const isAugEquip = this.state === 'augment_equip';
    const isRunning = this.state === 'running';

    this.ui.pausedBadge.classList.toggle('hidden', !isPaused);
    this.ui.augmentOverlay.classList.toggle('hidden', !isAugPick);
    this.ui.equipBanner.classList.toggle('hidden', !isAugEquip);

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
        ? `[${aug.name}] 장착할 공격 유닛을 클릭하세요! (최대 3개)`
        : `[${aug.name}] 장착 가능한 공격 유닛 없음 — 빈 슬롯(50G) 클릭 또는 건너뛰기`;
      this.ui.btnEquipSkip.classList.toggle('hidden', hasTarget);
    }

    const selSlot = this.selectedSlotId !== null ? this.track.getSlotById(this.selectedSlotId) : null;
    if (selSlot && selSlot.unit && !isAugPick && !isAugEquip && !isGameOver) {
      const u = selSlot.unit;
      if (u.isBuffer) {
        const linked = this.unitManager.getActiveBufferCountForSlot(selSlot, this.track);
        this.ui.unitInfoText.textContent = `S${selSlot.id + 1} 버프 서포터 · 인접 ${linked}기 (+35% 공속/넉백)`;
      } else {
        const names = u.augments.length > 0
          ? u.augments.map((id) => AUGMENT_MAP[id]?.short || id).join(' · ')
          : '증강 없음';
        const buffTag = u.adjacentBufferCount > 0 ? ` · 버프 +${u.adjacentBufferCount * 35}%` : '';
        this.ui.unitInfoText.textContent =
          `S${selSlot.id + 1} 공격 유닛 (${u.augments.length}/3)${u.isAce ? ' ★ACE' : ''}${buffTag} · ${names}`;
      }
      this.ui.unitInfoBar.classList.remove('hidden');
    } else {
      this.ui.unitInfoBar.classList.add('hidden');
    }

    this.ui.btnTogglePause.textContent = isPaused ? '재개' : '일시정지';
    this.ui.btnTogglePause.classList.toggle('active', isPaused);
    this.ui.btnTogglePause.disabled = !isRunning && !isPaused;
    this.ui.btnSpawn10.disabled = !isRunning && !isPaused;
    if (this.ui.btnSkipWave) {
      this.ui.btnSkipWave.disabled = !isRunning;
    }
    if (this.ui.btnAddGold) {
      this.ui.btnAddGold.disabled = isGameOver;
    }
    if (this.ui.btnGotoBoss) {
      this.ui.btnGotoBoss.disabled = isGameOver;
    }

    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver);
    if (isGameOver) {
      this.ui.gameoverReason.textContent = `트랙 적 수 한도 초과! (${count} / ${this.ENEMY_LIMIT})`;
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
      },
    );
  }
}
