import { Game } from './game.js';
import { UNIT_ROSTER } from './roster.js';
import { initLobby } from './lobby.js';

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
if (new URLSearchParams(location.search).has("dbg")) window.__game = game;

// 화면 크기에 캔버스를 맞춤 (폰 회전/주소창 변화/HUD 줄바꿈에도 대응)
function handleResize() {
  const rect = stageWrap.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  game.resize(rect.width, rect.height);
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => setTimeout(handleResize, 250));
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(handleResize).observe(stageWrap);
handleResize();
game.start();

// 로딩(스플래시) 화면: 게임 이미지를 실제로 불러오고, 끝나면 자동으로 넘어감
(() => {
  const overlay = document.getElementById('title-overlay');
  if (!overlay) return;
  if (sessionStorage.getItem('ppyong_skip_splash')) { sessionStorage.removeItem('ppyong_skip_splash'); overlay.classList.add('gone'); return; }
  const fill = document.getElementById('title-bar-fill');
  const label = document.getElementById('title-load-text');
  const urls = [
    ...UNIT_ROSTER.map((u) => u.spritePath),
    ...['mouse', 'vacuum', 'bath_boss', 'golden_snack'].map((k) => `./assets/mobs/mob_${k}.png`),
  ];
  const total = urls.length;
  let done = 0;
  let finished = false;
  const startedAt = performance.now();
  const MIN_MS = 1800; // 일러스트를 보여줄 최소 시간
  const MAX_MS = 9000; // 너무 오래 걸리면 그냥 진행

  const setProgress = (r) => {
    const pct = Math.round(Math.min(1, r) * 100);
    if (fill) fill.style.width = `${pct}%`;
    if (label) label.textContent = pct >= 100 ? '준비 완료!' : `불러오는 중… ${pct}%`;
  };
  const leave = () => {
    if (finished) return;
    finished = true;
    setProgress(1);
    overlay.classList.add('leaving');
    setTimeout(() => overlay.classList.add('gone'), 520);
  };
  const tick = () => {
    const timeR = Math.min(1, (performance.now() - startedAt) / MIN_MS);
    const loadR = total ? done / total : 1;
    const shown = Math.min(loadR, timeR);
    setProgress(shown);
    if (shown >= 1) setTimeout(leave, 250);
    else if (performance.now() - startedAt > MAX_MS) leave();
    else requestAnimationFrame(tick);
  };
  const one = (src) => new Promise((res) => {
    const im = new Image();
    im.onload = im.onerror = () => { done += 1; res(); };
    im.src = src;
  });
  urls.forEach(one);
  requestAnimationFrame(tick);
})();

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

// 로비: 게임 시작 → 진영 선택 화면으로
initLobby({ onStart: () => game.applyDifficulty(), onStory: (id, side) => game.startStory(id, side) });
document.getElementById('btn-to-lobby')?.addEventListener('click', () => {
  sessionStorage.setItem('ppyong_skip_splash', '1');
  location.reload();
});
