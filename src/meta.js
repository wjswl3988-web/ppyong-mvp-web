/**
 * meta.js — 오늘의 규칙 · 게임 모드 · 도감 수집 · 첫 판 안내 (모두 localStorage)
 */
const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 무시 */ } };

/* ---------- 모드 ---------- */
export const MODES = [
  { id: 'short', label: '빠른 판', icon: '⚡', maxWave: 20, desc: '20웨이브 보스까지 · 약 10분' },
  { id: 'full', label: '정식 판', icon: '🏆', maxWave: 40, desc: '40웨이브 최종 보스까지 · 약 20분' },
];
const KEY_MODE = 'ppyong_mode_v1';
export function getMode() { const id = rd(KEY_MODE, 'full'); return MODES.find((m) => m.id === id) || MODES[1]; }
export function setMode(id) { wr(KEY_MODE, id); }

/* ---------- 오늘의 규칙 (날짜마다 하나, 모든 판에 적용) ---------- */
export const RULES = [
  { id: 'common', icon: '🍞', label: '일반의 날', desc: '일반 유닛 공격력 +40%', dmg: { common: 1.4 } },
  { id: 'rich', icon: '💰', label: '부자의 날', desc: '시작 골드 +150', startGold: 150 },
  { id: 'bounty', icon: '🪙', label: '현상금의 날', desc: '처치 골드 +60%', killGoldMul: 1.6 },
  { id: 'reroll', icon: '🎲', label: '리롤 세일', desc: '리롤 가격 -50%', rerollMul: 0.5 },
  { id: 'lab', icon: '🔬', label: '연구 지원', desc: '연구소 가격 -35%', researchMul: 0.65 },
  { id: 'cheap', icon: '🎁', label: '소환 할인', desc: '소환 비용 40G (적 체력 +12%)', summonCost: 40, enemyHp: 1.12 },
  { id: 'fast', icon: '🏃', label: '질주의 날', desc: '적이 10% 빠르지만 처치 골드 +40%', enemySpeed: 1.1, killGoldMul: 1.4 },
];
export function ruleForDate(d = new Date()) {
  const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  return RULES[((day % RULES.length) + RULES.length) % RULES.length];
}
export const todayRule = () => ruleForDate(new Date());

/* ---------- 도감 수집 ---------- */
const KEY_COL = 'ppyong_collection_v1';
export function getCollection() { return new Set(rd(KEY_COL, [])); }
/** 처음 얻은 유닛이면 true */
export function addCollected(defId) {
  const s = getCollection();
  if (s.has(defId)) return false;
  s.add(defId);
  wr(KEY_COL, [...s]);
  return true;
}

/* ---------- 첫 판 안내 ---------- */
const KEY_TUT = 'ppyong_tut_v1';
export const tutorialDone = () => !!rd(KEY_TUT, false);
export const setTutorialDone = (v = true) => wr(KEY_TUT, v);
