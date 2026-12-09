import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const stageWrap = canvas.parentElement;

const ui = {
  enemyCountCard: document.getElementById('enemy-count-card'),
  enemyCountValue: document.getElementById('enemy-count-value'),
  waveValue: document.getElementById('wave-value'),
  goldValue: document.getElementById('gold-value'),
  feverCard: document.getElementById('fever-card'),
  feverValue: document.getElementById('fever-value'),
  feverFill: document.getElementById('fever-fill'),
  pausedBadge: document.getElementById('paused-badge'),
  bossBanner: document.getElementById('boss-banner'),
  unitInfoBar: document.getElementById('unit-info-bar'),
  unitInfoText: document.getElementById('unit-info-text'),
  btnSellUnit: document.getElementById('btn-sell-unit'),
  equipBanner: document.getElementById('equip-banner'),
  equipBannerText: document.getElementById('equip-banner-text'),
  btnEquipCancel: document.getElementById('btn-equip-cancel'),
  btnEquipSkip: document.getElementById('btn-equip-skip'),
  augmentOverlay: document.getElementById('augment-overlay'),
  waveClearTitle: document.getElementById('wave-clear-title'),
  waveClearReward: document.getElementById('wave-clear-reward'),
  augmentCards: document.getElementById('augment-cards'),
  btnReroll: document.getElementById('btn-reroll'),
  btnRhythmHit: document.getElementById('btn-rhythm-hit'),
  btnAddGold: document.getElementById('btn-add-gold'),
  btnGotoBoss: document.getElementById('btn-goto-boss'),
  btnSkipWave: document.getElementById('btn-skip-wave'),
  btnFillFever: document.getElementById('btn-fill-fever'),
  btnMute: document.getElementById('btn-mute'),
  btnSpawn10: document.getElementById('btn-spawn-10'),
  btnTogglePause: document.getElementById('btn-toggle-pause'),
  gameoverOverlay: document.getElementById('gameover-overlay'),
  gameoverReason: document.getElementById('gameover-reason'),
  statWave: document.getElementById('stat-wave'),
  statKills: document.getElementById('stat-kills'),
  statHammers: document.getElementById('stat-hammers'),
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
