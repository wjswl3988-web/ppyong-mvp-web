import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const stageWrap = canvas.parentElement;

const ui = {
  enemyCountCard: document.getElementById('enemy-count-card'),
  enemyCountValue: document.getElementById('enemy-count-value'),
  waveValue: document.getElementById('wave-value'),
  goldValue: document.getElementById('gold-value'),
  btnToggleCodex: document.getElementById('btn-toggle-codex'),
  codexDrawer: document.getElementById('codex-drawer'),
  btnCloseCodex: document.getElementById('btn-close-codex'),
  codexList: document.getElementById('codex-list'),
  craftReadyBar: document.getElementById('craft-ready-bar'),
  pausedBadge: document.getElementById('paused-badge'),
  bossBanner: document.getElementById('boss-banner'),
  unitInfoBar: document.getElementById('unit-info-bar'),
  unitInfoText: document.getElementById('unit-info-text'),
  btnSynthUnit: document.getElementById('btn-synth-unit'),
  btnSellUnit: document.getElementById('btn-sell-unit'),
  btnSummon: document.getElementById('btn-summon'),
  equipBanner: document.getElementById('equip-banner'),
  equipBannerText: document.getElementById('equip-banner-text'),
  btnEquipCancel: document.getElementById('btn-equip-cancel'),
  btnEquipSkip: document.getElementById('btn-equip-skip'),
  augmentOverlay: document.getElementById('augment-overlay'),
  waveClearTitle: document.getElementById('wave-clear-title'),
  waveClearReward: document.getElementById('wave-clear-reward'),
  augmentCards: document.getElementById('augment-cards'),
  btnReroll: document.getElementById('btn-reroll'),
  btnAddGold: document.getElementById('btn-add-gold'),
  btnLegendMaterials: document.getElementById('btn-legend-materials'),
  btnGotoBoss: document.getElementById('btn-goto-boss'),
  btnSkipWave: document.getElementById('btn-skip-wave'),
  btnSpawn10: document.getElementById('btn-spawn-10'),
  btnTogglePause: document.getElementById('btn-toggle-pause'),
  gameoverOverlay: document.getElementById('gameover-overlay'),
  gameoverReason: document.getElementById('gameover-reason'),
  statWave: document.getElementById('stat-wave'),
  statKills: document.getElementById('stat-kills'),
  statGold: document.getElementById('stat-gold'),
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
