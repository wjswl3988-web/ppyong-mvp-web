import { LoopTrack } from './track.js';
import { EnemyManager } from './enemy.js';
import { Renderer } from './renderer.js';

/**
 * Game — Quest 1-1 메인 게임 루프, 상태, UI 바인딩 컨트롤러
 */
export class Game {
  constructor({ canvas, ui }) {
    this.ENEMY_LIMIT = 50;
    this.SPAWN_INTERVAL = 0.8;

    this.ui = ui;
    this.track = new LoopTrack();
    this.enemyManager = new EnemyManager({
      spawnInterval: this.SPAWN_INTERVAL,
      baseSpeed: 120,
    });
    this.renderer = new Renderer(canvas);

    this.state = 'running'; // 'running' | 'paused' | 'gameover'
    this.survivalTime = 0;
    this._lastTimestamp = 0;
    this._rafId = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.ui.btnSpawn10.addEventListener('click', () => {
      if (this.state === 'gameover') return;
      this.enemyManager.spawnBurst(this.track, 10);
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
        this.survivalTime += dt;
        this.enemyManager.update(dt, this.track);
        this._checkGameOver();
        this._syncHud();
      }

      this._renderFrame();
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  restart() {
    this.enemyManager.reset();
    this.survivalTime = 0;
    this.state = 'running';
    this._lastTimestamp = performance.now();

    // 시작 직후 트랙이 비어 보이지 않도록 첫 1마리 즉시 스폰
    this.enemyManager.spawnOne(this.track, 0);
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

    this.ui.gameoverOverlay.classList.toggle('hidden', !isGameOver);
    if (isGameOver) {
      this.ui.gameoverReason.textContent = `트랙 적 수 ${this.ENEMY_LIMIT}마리 초과! (현재 ${count}마리)`;
      this.ui.gameoverStats.textContent = `생존 시간 ${this._formatTime(this.survivalTime)}`;
    }
  }

  _renderFrame() {
    this.renderer.render(this.track, this.enemyManager.enemies, {
      elapsedTime: this.survivalTime,
      enemyLimit: this.ENEMY_LIMIT,
    });
  }
}
