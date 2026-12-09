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
 * Game — Stage 3 통합 컨트롤러
 * - 70% 딜러 / 30% 버프 서포터 확률 소환 + 판매(25 G 환급) + 인접 4칸 공속/넉백 +35% 중첩
 * - 5의 배수 웨이브 거대 BOSS 등장 + 처치 시 +200 G & 피버 100% 즉시 충전 (`BOSS DOWN! FEVER READY!`)
 * - 50마리 초과 시 GAME OVER 결과 정산 모달 (최종 웨이브, 총 처치 수, 피버 뿅망치 누적 타격 수) + 다시 도전하기
 */
export class Game {
  constructor({ canvas, ui }) {
    this.ENEMY_LIMIT = 50;
    this.WAVE_DURATION = 30.0;
    this.INITIAL_GOLD = 150;
    this.UNIT_COST = 50;
    this.SELL_REFUND = 25;
    this.KILL_GOLD = 5;
    this.BOSS_KILL_GOLD = 200;
    this.WAVE_BASE_REWARD = 100;
    this.HAMMER_BONUS_PER_HIT = 15;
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
    this.rhythm = new RhythmEngine({
      bpm: 120,
      feverDuration: 8.0,
      graceDuration: 0.3,
      perfectWindow: 0.06,
      goodWindow: 0.165,
    });
    this.effects = new EffectsManager();
    this.heroDuo = new HeroDuo();
    this.renderer = new Renderer(canvas);

    // 'running' | 'paused' | 'augment_pick' | 'augment_equip' | 'gameover'
    this.state = 'running';
    this.gold = this.INITIAL_GOLD;
    this.wave = 1;
    this.waveTimer = this.WAVE_DURATION;
    this.waveHammerHits = 0;

    // 결과 정산용 누적 통계
    this.totalKills = 0;
    this.totalHammerHits = 0;
    this.elapsedAnimTime = 0;

    // 보스 등장 / 보스 처치 배너 알림 타이머
    this.bossBannerTimer = 0;
    this.bossBannerMessage = '';
    this.bossBannerType = 'down'; // 'spawn' | 'down'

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
      // 보스 처치 보너스: +200 G + FEVER GAUGE 100% 즉시 풀충전 + 알림
      this.gold += this.BOSS_KILL_GOLD;
      this.rhythm.fillFeverGauge();
      this.effects.spawnHammerSlamImpact(pt.x, pt.y, {
        aoeRadius: 150,
        isPerfect: true,
        combo: 10,
        heroColor: '#fde047',
      });
      this.effects.spawnFloatingText(pt.x, pt.y - 24, `+${this.BOSS_KILL_GOLD}G!`, '#fde047', 16);
      this._showBossBanner('BOSS DOWN! FEVER READY!', 'down', 2.8);
    } else {
      this.gold += this.KILL_GOLD;
      this.effects.spawnFloatingText(pt.x, pt.y - 10, `+${this.KILL_GOLD}G`, '#fde047', 11);
    }
  };

  _handleFeverOrRhythmAction() {
    if (this.state !== 'running') return;
    const res = this.rhythm.triggerAction();
    if (!res) return;

    this.unitManager.setOverdriveAll(this.rhythm.isFever);

    if (res.type === 'fever_start' || res.type === 'perfect' || res.type === 'good') {
      const isPerfect = res.type === 'fever_start' || res.type === 'perfect';
      this.waveHammerHits += 1;
      this.totalHammerHits += 1;

      this.heroDuo.triggerHammerSlam({
        isPerfect,
        combo: this.rhythm.combo,
        track: this.track,
        enemies: this.enemyManager.enemies,
        effects: this.effects,
        onEnemyKilled: this._onEnemyKilled,
      });

      this.unitManager.triggerHammerQuakes({
        track: this.track,
        enemies: this.enemyManager.enemies,
        effects: this.effects,
        isPerfect,
        onEnemyKilled: this._onEnemyKilled,
      });

      this.enemyManager.removeDeadEnemies();
    }

    this._syncHud();
    this._renderFrame();
  }

  _triggerWaveClear() {
    const baseReward = this.WAVE_BASE_REWARD;
    const hammerBonus = this.waveHammerHits * this.HAMMER_BONUS_PER_HIT;
    this.gold += baseReward + hammerBonus;

    this.state = 'augment_pick';
    this.pendingAugmentId = null;
    this.currentOffers = rollRandomAugments(3);

    this.ui.waveClearTitle.textContent = `WAVE ${this.wave} CLEAR!`;
    this.ui.waveClearReward.textContent =
      `기본 보상 +${baseReward} G  +  뿅망치 보너스 +${hammerBonus} G (${this.waveHammerHits}회 타격)`;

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
    this.waveHammerHits = 0;
    this.pendingAugmentId = null;
    this.enemyManager.setWave(this.wave);

    // 5의 배수 웨이브마다 거대 BOSS 1마리 스폰!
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
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        this._handleFeverOrRhythmAction();
      }
    });

    this.ui.btnRhythmHit.addEventListener('click', () => {
      this._handleFeverOrRhythmAction();
    });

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

    if (this.ui.btnFillFever) {
      this.ui.btnFillFever.addEventListener('click', () => {
        if (this.state !== 'running' && this.state !== 'paused') return;
        this.rhythm.fillFeverGauge();
        this._syncHud();
        this._renderFrame();
      });
    }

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
        this.waveHammerHits = 0;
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

    if (this.ui.btnMute) {
      this.ui.btnMute.addEventListener('click', () => {
        const muted = this.rhythm.toggleMute();
        this.ui.btnMute.textContent = muted ? '소리 OFF' : '소리 ON';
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
      this.rhythm.unlockAudio();

      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);

      // 증강 장착 모드
      if (this.state === 'augment_equip') {
        if (!slot) return;
        if (!slot.unit) {
          if (this.gold >= this.UNIT_COST) {
            this.gold -= this.UNIT_COST;
            const newUnit = this.unitManager.placeRandomUnit(slot, this.track, {
              isOverdriveActive: this.rhythm.isFever,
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

      // 일반/일시정지 상태 슬롯 클릭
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
          isOverdriveActive: this.rhythm.isFever,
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
        this.rhythm.update(dt);
        this.effects.update(dt);

        const isHitStopped = this.effects.consumeHitStop(dt);
        if (!isHitStopped) {
          this.waveTimer = Math.max(0, this.waveTimer - dt);
          this.unitManager.setOverdriveAll(this.rhythm.isFever);
          this.heroDuo.update(dt, this.track);

          this.enemyManager.update(dt, this.track);
          this.unitManager.update(
            dt,
            this.track,
            this.enemyManager.enemies,
            this.projectileManager,
            this.rhythm,
            this.effects,
            this._onEnemyKilled,
          );
          this.projectileManager.update(
            dt,
            this.track,
            this.enemyManager.enemies,
            this.effects,
            this.rhythm,
            this._onEnemyKilled,
          );
          this.enemyManager.removeDeadEnemies();

          this._checkGameOver();
          if (this.state === 'running' && this.waveTimer <= 0) {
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
    this.waveHammerHits = 0;
    this.totalKills = 0;
    this.totalHammerHits = 0;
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

    const isFever = this.rhythm.isFever;
    const isReady = this.rhythm.isFeverReady;
    const pct = isFever
      ? Math.round(this.rhythm.feverRatio * 100)
      : Math.floor(this.rhythm.feverGauge);

    this.ui.feverFill.style.width = `${pct}%`;
    this.ui.feverValue.textContent = isFever
      ? `FEVER ${this.rhythm.feverTimer.toFixed(1)}s`
      : `${pct}%`;
    this.ui.feverCard.classList.toggle('ready', isReady);
    this.ui.feverCard.classList.toggle('active', isFever);

    const isPaused = this.state === 'paused';
    const isGameOver = this.state === 'gameover';
    const isAugPick = this.state === 'augment_pick';
    const isAugEquip = this.state === 'augment_equip';
    const isRunning = this.state === 'running';

    this.ui.pausedBadge.classList.toggle('hidden', !isPaused);
    this.ui.augmentOverlay.classList.toggle('hidden', !isAugPick);
    this.ui.equipBanner.classList.toggle('hidden', !isAugEquip);

    // 보스 등장/처치 배너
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

    // 선택된 유닛 정보 & 판매 버튼(25 G 환급)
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
    if (this.ui.btnFillFever) {
      this.ui.btnFillFever.disabled = !isRunning && !isPaused;
    }
    if (this.ui.btnSkipWave) {
      this.ui.btnSkipWave.disabled = !isRunning;
    }
    if (this.ui.btnAddGold) {
      this.ui.btnAddGold.disabled = isGameOver;
    }
    if (this.ui.btnGotoBoss) {
      this.ui.btnGotoBoss.disabled = isGameOver;
    }

    this.ui.btnRhythmHit.disabled = !isRunning || (!isReady && !isFever);
    this.ui.btnRhythmHit.classList.toggle('ready', isReady && isRunning);
    this.ui.btnRhythmHit.classList.toggle('overdrive', isFever);

    if (isFever) {
      this.ui.btnRhythmHit.innerHTML = '뿅망치 SMASH! <span class="key-hint">SPACE</span>';
    } else if (isReady) {
      this.ui.btnRhythmHit.innerHTML = 'FEVER 발동! <span class="key-hint">SPACE</span>';
    } else {
      this.ui.btnRhythmHit.innerHTML = `FEVER ${pct}% <span class="key-hint">대기</span>`;
    }

    // 게임 오버 결과 정산 모달
    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver);
    if (isGameOver) {
      this.ui.gameoverReason.textContent = `트랙 적 수 한도 초과! (${count} / ${this.ENEMY_LIMIT})`;
      this.ui.statWave.textContent = `WAVE ${this.wave}`;
      this.ui.statKills.textContent = `${this.totalKills} 마리`;
      this.ui.statHammers.textContent = `${this.totalHammerHits} 회`;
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
