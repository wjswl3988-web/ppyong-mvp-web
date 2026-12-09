import { LoopTrack } from './track.js';
import { EnemyManager } from './enemy.js';
import { UnitManager } from './unit.js';
import { ProjectileManager } from './projectile.js';
import { RhythmEngine } from './rhythm.js';
import { EffectsManager } from './effects.js';
import { HeroDuo } from './heroes.js';
import { Renderer } from './renderer.js';

/**
 * Game — Quest 1-4 (피버 타임 주인공 뿅망치 리듬 내려찍기 + 18칸 집중 포화) 컨트롤러
 */
export class Game {
  constructor({ canvas, ui }) {
    this.ENEMY_LIMIT = 50;
    this.SPAWN_INTERVAL = 0.8;

    this.canvas = canvas;
    this.ui = ui;

    this.track = new LoopTrack();
    this.enemyManager = new EnemyManager({
      spawnInterval: this.SPAWN_INTERVAL,
      baseSpeed: 120,
      baseMaxHp: 100,
      hpScalePerSecond: 0.015,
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

    this.state = 'running'; // 'running' | 'paused' | 'gameover'
    this.survivalTime = 0;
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

  _handleFeverOrRhythmAction() {
    if (this.state !== 'running') return;
    const res = this.rhythm.triggerAction();
    if (!res) return;

    this.unitManager.setOverdriveAll(this.rhythm.isFever);

    // 피버 발동(첫 박자 자동 PERFECT) 또는 피버 중 PERFECT/GOOD 성공 즉시 주인공 뿅망치 내려찍기!
    if (res.type === 'fever_start' || res.type === 'perfect' || res.type === 'good') {
      const isPerfect = res.type === 'fever_start' || res.type === 'perfect';
      this.heroDuo.triggerHammerSlam({
        isPerfect,
        combo: this.rhythm.combo,
        track: this.track,
        enemies: this.enemyManager.enemies,
        effects: this.effects,
      });
      this.enemyManager.removeDeadEnemies();
    }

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

    if (this.ui.btnFillFever) {
      this.ui.btnFillFever.addEventListener('click', () => {
        if (this.state === 'gameover') return;
        this.rhythm.fillFeverGauge();
        this._syncHud();
        this._renderFrame();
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
      if (this.state === 'gameover') return;
      this.rhythm.unlockAudio();

      const pt = this._getCanvasPoint(e.clientX, e.clientY);
      const slot = this.track.getSlotAtPoint(pt.x, pt.y);

      if (!slot) {
        this.selectedSlotId = null;
        return;
      }

      if (!slot.unit) {
        this.unitManager.placeUnit(slot, this.rhythm.isFever);
        this.selectedSlotId = slot.id;
      } else {
        this.selectedSlotId = this.selectedSlotId === slot.id ? null : slot.id;
      }

      this._renderFrame();
    });

    this.ui.btnSpawn10.addEventListener('click', () => {
      if (this.state === 'gameover') return;
      this.enemyManager.spawnBurst(this.track, 10, this.survivalTime);
      this._checkGameOver();
      this._syncHud();
      this._renderFrame();
    });

    this.ui.btnTogglePause.addEventListener('click', () => {
      if (this.state === 'gameover') return;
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
    this.heroDuo.update(0, this.track);
    this._renderFrame();
  }

  start() {
    this.restart();
    this._lastTimestamp = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this._lastTimestamp) / 1000, 0.1);
      this._lastTimestamp = now;

      if (this.state === 'running') {
        this.rhythm.update(dt);
        this.effects.update(dt);

        const isHitStopped = this.effects.consumeHitStop(dt);
        if (!isHitStopped) {
          this.survivalTime += dt;
          this.unitManager.setOverdriveAll(this.rhythm.isFever);
          this.heroDuo.update(dt, this.track);

          this.enemyManager.update(dt, this.track, this.survivalTime);
          this.unitManager.update(
            dt,
            this.track,
            this.enemyManager.enemies,
            this.projectileManager,
            this.rhythm,
          );
          this.projectileManager.update(dt, this.track, this.effects, this.rhythm);
          this.enemyManager.removeDeadEnemies();

          this._checkGameOver();
        }

        this._syncHud();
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
    this.survivalTime = 0;
    this.hoveredSlotId = null;
    this.selectedSlotId = null;
    this.state = 'running';
    this._lastTimestamp = performance.now();

    this.enemyManager.spawnOne(this.track, 0, 0);
    this._syncHud();
    this._renderFrame();
  }

  _checkGameOver() {
    if (this.enemyManager.count > this.ENEMY_LIMIT) {
      this.state = 'gameover';
    }
  }

  _formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const tenths = Math.floor((seconds * 10) % 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  _syncHud() {
    const count = this.enemyManager.count;
    this.ui.enemyCountValue.textContent = `${count} / ${this.ENEMY_LIMIT}`;
    this.ui.survivalTimeValue.textContent = this._formatTime(this.survivalTime);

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

    if (this.ui.feverFill) {
      this.ui.feverFill.style.width = `${pct}%`;
    }
    if (this.ui.feverValue) {
      this.ui.feverValue.textContent = isFever
        ? `FEVER ${this.rhythm.feverTimer.toFixed(1)}s`
        : `${pct}%`;
    }
    if (this.ui.feverCard) {
      this.ui.feverCard.classList.toggle('ready', isReady);
      this.ui.feverCard.classList.toggle('active', isFever);
    }

    const isPaused = this.state === 'paused';
    const isGameOver = this.state === 'gameover';

    this.ui.pausedBadge.classList.toggle('hidden', !isPaused);
    this.ui.btnTogglePause.textContent = isPaused ? '재개' : '일시정지';
    this.ui.btnTogglePause.classList.toggle('active', isPaused);
    this.ui.btnTogglePause.disabled = isGameOver;
    this.ui.btnSpawn10.disabled = isGameOver;
    if (this.ui.btnFillFever) {
      this.ui.btnFillFever.disabled = isGameOver || isFever;
    }

    this.ui.btnRhythmHit.disabled = isGameOver || isPaused || (!isReady && !isFever);
    this.ui.btnRhythmHit.classList.toggle('ready', isReady);
    this.ui.btnRhythmHit.classList.toggle('overdrive', isFever);

    if (isFever) {
      this.ui.btnRhythmHit.innerHTML = '뿅망치 SMASH! <span class="key-hint">SPACE</span>';
    } else if (isReady) {
      this.ui.btnRhythmHit.innerHTML = 'FEVER 발동! <span class="key-hint">SPACE</span>';
    } else {
      this.ui.btnRhythmHit.innerHTML = `FEVER ${pct}% <span class="key-hint">대기</span>`;
    }

    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver);
    if (isGameOver) {
      this.ui.gameoverReason.textContent = `트랙 적 수 ${this.ENEMY_LIMIT}마리 초과! (현재 ${count}마리)`;
      this.ui.gameoverStats.textContent = `생존 시간 ${this._formatTime(this.survivalTime)}`;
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
      {
        elapsedTime: this.survivalTime,
        enemyLimit: this.ENEMY_LIMIT,
        hoveredSlotId: this.hoveredSlotId,
        selectedSlotId: this.selectedSlotId,
      },
    );
  }
}
