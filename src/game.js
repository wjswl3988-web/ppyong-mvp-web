import { LoopTrack } from './track.js';
import { EnemyManager } from './enemy.js';
import { UnitManager } from './unit.js';
import { ProjectileManager } from './projectile.js';
import { RhythmEngine } from './rhythm.js';
import { EffectsManager } from './effects.js';
import { Renderer } from './renderer.js';

/**
 * Game — Quest 1-4 메인 게임 루프 (트랙 넉백, 콤보, 히트스톱/화면 흔들림/파편 이펙트 통합)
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
      overdriveDuration: 3.5,
      perfectWindow: 0.055,
      goodWindow: 0.165,
    });
    this.effects = new EffectsManager();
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

  _handleRhythmHit() {
    if (this.state !== 'running') return;
    this.rhythm.triggerHit();
    this.unitManager.setOverdriveAll(this.rhythm.isOverdrive);
    this._syncHud();
    this._renderFrame();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        this._handleRhythmHit();
      }
    });

    this.ui.btnRhythmHit.addEventListener('click', () => {
      this._handleRhythmHit();
    });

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
        this.unitManager.placeUnit(slot, this.rhythm.isOverdrive);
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
    this._renderFrame();
  }

  start() {
    this.restart();
    this._lastTimestamp = performance.now();
    const tick = (now) => {
      const dt = Math.min((now - this._lastTimestamp) / 1000, 0.1);
      this._lastTimestamp = now;

      if (this.state === 'running') {
        // 리듬 시계는 히트스톱에 밀리지 않도록 항상 정박 유지
        this.rhythm.update(dt);
        this.effects.update(dt);

        const isHitStopped = this.effects.consumeHitStop(dt);
        if (!isHitStopped) {
          this.survivalTime += dt;
          this.unitManager.setOverdriveAll(this.rhythm.isOverdrive);

          this.enemyManager.update(dt, this.track, this.survivalTime);
          this.unitManager.update(
            dt,
            this.track,
            this.enemyManager.enemies,
            this.projectileManager,
            this.rhythm,
          );
          this.projectileManager.update(dt, this.track, this.effects);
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

    const isPaused = this.state === 'paused';
    const isGameOver = this.state === 'gameover';

    this.ui.pausedBadge.classList.toggle('hidden', !isPaused);
    this.ui.btnTogglePause.textContent = isPaused ? '재개' : '일시정지';
    this.ui.btnTogglePause.classList.toggle('active', isPaused);
    this.ui.btnTogglePause.disabled = isGameOver;
    this.ui.btnSpawn10.disabled = isGameOver;
    this.ui.btnRhythmHit.disabled = isGameOver || isPaused;
    this.ui.btnRhythmHit.classList.toggle('overdrive', this.rhythm.isOverdrive);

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
      {
        elapsedTime: this.survivalTime,
        enemyLimit: this.ENEMY_LIMIT,
        hoveredSlotId: this.hoveredSlotId,
        selectedSlotId: this.selectedSlotId,
      },
    );
  }
}
