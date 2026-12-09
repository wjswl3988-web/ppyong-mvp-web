import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const stageWrap = canvas.parentElement;

const ui = {
  enemyCountCard: document.getElementById('enemy-count-card'),
  enemyCountValue: document.getElementById('enemy-count-value'),
  survivalTimeValue: document.getElementById('survival-time-value'),
  feverCard: document.getElementById('fever-card'),
  feverValue: document.getElementById('fever-value'),
  feverFill: document.getElementById('fever-fill'),
  pausedBadge: document.getElementById('paused-badge'),
  btnRhythmHit: document.getElementById('btn-rhythm-hit'),
  btnFillFever: document.getElementById('btn-fill-fever'),
  btnMute: document.getElementById('btn-mute'),
  btnSpawn10: document.getElementById('btn-spawn-10'),
  btnTogglePause: document.getElementById('btn-toggle-pause'),
  gameoverOverlay: document.getElementById('gameover-overlay'),
  gameoverReason: document.getElementById('gameover-reason'),
  gameoverStats: document.getElementById('gameover-stats'),
  btnRestart: document.getElementById('btn-restart'),
};

const game = new Game({ canvas, ui });

function handleResize() {
  const rect = stageWrap.getBoundingClientRect();
  game.resize(rect.width, rect.height);
}

window.addEventListener('resize', handleResize);
handleResize();
game.start();
