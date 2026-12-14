import { Game } from './game.js';

const canvas = document.getElementById('game-canvas');
const stageWrap = canvas.parentElement;

const ui = {
  factionOverlay: document.getElementById('faction-overlay'),
  btnPickCat: document.getElementById('btn-pick-cat'),
  btnPickDog: document.getElementById('btn-pick-dog'),
  btnHudCat: document.getElementById('btn-hud-cat'),
  btnHudDog: document.getElementById('btn-hud-dog'),
  enemyCountCard: document.getElementById('enemy-count-card'),
  enemyCountValue: document.getElementById('enemy-count-value'),
  waveValue: document.getElementById('wave-value'),
  goldValue: document.getElementById('gold-value'),
  btnToggleCodex: document.getElementById('btn-toggle-codex'),
  codexDrawer: document.getElementById('codex-drawer'),
  codexTitle: document.getElementById('codex-title'),
  btnCloseCodex: document.getElementById('btn-close-codex'),
  codexList: document.getElementById('codex-list'),
  spawnerPopover: document.getElementById('spawner-popover'),
  spawnerTitle: document.getElementById('spawner-title'),
  btnCloseSpawner: document.getElementById('btn-close-spawner'),
  spawnerList: document.getElementById('spawner-list'),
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
  mercOverlay: document.getElementById('merc-overlay'),
  mercTitle: document.getElementById('merc-title'),
  mercCards: document.getElementById('merc-cards'),
  mercRoomBanner: document.getElementById('merc-room-banner'),
  mercRoomText: document.getElementById('merc-room-text'),
  btnMercBack: document.getElementById('btn-merc-back'),
  btnAddGold: document.getElementById('btn-add-gold'),
  btnSpawnDoberman: document.getElementById('btn-spawn-doberman'),
  btnToggleSpawner: document.getElementById('btn-toggle-spawner'),
  btnSwapFaction: document.getElementById('btn-swap-faction'),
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

// 타이틀 화면: 누르면 진영 선택으로 넘어감
const titleOverlay = document.getElementById('title-overlay');
if (titleOverlay) {
  let started = false;
  const leaveTitle = () => {
    if (started) return;
    started = true;
    titleOverlay.classList.add('leaving');
    setTimeout(() => titleOverlay.classList.add('gone'), 480);
  };
  titleOverlay.addEventListener('click', leaveTitle);
  window.addEventListener('keydown', (e) => { if (!started && (e.key === 'Enter' || e.key === ' ')) leaveTitle(); });
}

function handleResize() {
  const rect = stageWrap.getBoundingClientRect();
  game.resize(rect.width, rect.height);
}

window.addEventListener('resize', handleResize);
handleResize();
game.start();

// 디버그 패널 숨김 토글: 코인 카드를 5번 연속 탭
(() => {
  const card = document.getElementById('gold-value')?.closest('.hud-card') || document.getElementById('gold-value');
  if (!card) return;
  let taps = 0;
  let timer = null;
  card.addEventListener('click', () => {
    taps += 1;
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 900);
    if (taps >= 5) {
      taps = 0;
      const wide = window.matchMedia('(min-width: 900px) and (hover: hover)').matches;
      if (wide) document.body.classList.toggle('debug-off');
      else document.body.classList.toggle('debug');
    }
  });
})();
