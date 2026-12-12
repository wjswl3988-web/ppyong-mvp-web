/**
 * augments.js — Stage 2 (Quest 2-3) 체감이 확실한 초기 증강 6종 정의 및 랜덤 추첨 유틸
 */
// 증강 시스템 on/off. false 이면 웨이브 클리어 때 증강 선택 화면이 뜨지 않고 바로 다음 웨이브로 넘어갑니다.
export const ENABLE_AUGMENTS = false;

export const AUGMENTS = [
  {
    id: 'split3',
    name: '투사체 3갈래 분열',
    short: '3갈래',
    icon: '✦',
    color: '#38bdf8',
    desc: '공격 시 투사체가 부채꼴 3방향으로 동시 발사됩니다.',
  },
  {
    id: 'explosive',
    name: '광역 폭발탄',
    short: '폭발',
    icon: '✹',
    color: '#f97316',
    desc: '명중 시 주변 반경 적에게 스플래시 데미지와 붉은 폭발을 일으킵니다.',
  },
  {
    id: 'rapid',
    name: '초고속 연사',
    short: '연사×2',
    icon: '⚡',
    color: '#c084fc',
    desc: '해당 유닛의 공격 속도가 2배 빨라집니다.',
  },
  {
    id: 'laser',
    name: '관통 레이저',
    short: '레이저',
    icon: '━',
    color: '#22d3ee',
    desc: '사거리 끝까지 일직선으로 꿰뚫는 굵은 레이저 빔으로 경로상 모든 적을 타격합니다.',
  },
  {
    id: 'quake',
    name: '충격파 지진파',
    short: '지진파',
    icon: '◎',
    color: '#facc15',
    desc: '4초마다 이 유닛 주변에서 황금 충격파가 터져 주변 적에게 피해를 주고 뒤로 넉백합니다.',
  },
  {
    id: 'execute',
    name: '처형자의 일격',
    short: '처형×3',
    icon: '✕',
    color: '#f43f5e',
    desc: '체력이 40% 이하인 적에게 3배의 치명타 데미지를 입힙니다.',
  },
];

export const AUGMENT_MAP = Object.fromEntries(AUGMENTS.map((a) => [a.id, a]));

/**
 * 중복 없는 랜덤 증강 카드 count장 추첨
 */
export function rollRandomAugments(count = 3) {
  const pool = [...AUGMENTS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
