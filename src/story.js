/**
 * story.js — 스토리 모드: 처음 하는 사람도 게임과 조합식을 자연스럽게 배우는 6개의 장
 * 각 장은 (1) 짧은 이야기 → (2) 목표를 하나씩 따라 하며 배우기 → (3) 클리어 보상/다음 장 구조
 */
import { RECIPES, UNIT_MAP, GRADES } from './roster.js';

const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const KEY = 'ppyong_story_v1';
export const getStoryProgress = () => ({ cleared: [], ...rd(KEY, {}) });
export function markStoryCleared(id) {
  const p = getStoryProgress();
  if (!p.cleared.includes(id)) p.cleared.push(id);
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 저장 불가 무시 */ }
}

const REC = Object.fromEntries(RECIPES.map((r) => [r.resultId, r]));
// 스토리에서는 일반·희귀 유닛을 '기본 재료'로 본다 (소환/3합성으로 얻을 수 있음)
const isLeaf = (id) => ['common', 'rare'].includes(UNIT_MAP[id]?.grade);
const nm = (id) => UNIT_MAP[id]?.name || id;

/** 어떤 유닛을 만드는 데 필요한 기본(소환으로 얻는) 유닛 목록 */
function baseNeeds(id, mult = 1, acc = {}) {
  const r = REC[id];
  if (isLeaf(id) || !r) { acc[id] = (acc[id] || 0) + mult; return acc; }
  for (const i of r.ingredients) baseNeeds(i.id, mult * i.count, acc);
  return acc;
}
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

/** 진영별로 가장 간단한 영웅 조합식 (재료가 전부 일반/희귀) */
function simpleEpic(faction) {
  const c = RECIPES.filter((r) => r.resultId.startsWith(faction) && UNIT_MAP[r.resultId].grade === 'epic' && r.ingredients.every((i) => isLeaf(i.id)));
  c.sort((a, b) => sum(baseNeeds(a.resultId)) - sum(baseNeeds(b.resultId)) || a.resultId.localeCompare(b.resultId));
  return c[0];
}
/** 진영별로 가장 간단한 전설 조합식 (재료가 전부 영웅 → 영웅 재료도 기본 유닛 조합) */
function simpleLegend(faction) {
  const c = RECIPES.filter((r) => r.resultId.startsWith(faction) && UNIT_MAP[r.resultId].grade === 'legendary'
    && r.ingredients.every((i) => UNIT_MAP[i.id].grade === 'epic' && REC[i.id] && REC[i.id].ingredients.every((x) => isLeaf(x.id))));
  c.sort((a, b) => sum(baseNeeds(a.resultId)) - sum(baseNeeds(b.resultId)) || a.resultId.localeCompare(b.resultId));
  return c[0];
}
const gifts = (needs) => Object.entries(needs).map(([id, count]) => ({ id, count }));
const firstCommon = (faction) => Object.values(UNIT_MAP).find((u) => u.side === faction && u.grade === 'common')?.id;

export const STORY_SPEAKERS = {
  n: { icon: '🌙', name: '이야기' },
  cat: { icon: '😼', name: '냥아치' },
  dog: { icon: '🐶', name: '개야치' },
};

/** 압축 튜토리얼: 한 판 안에서 7단계를 바로바로 따라 하며 배운다 (웨이브를 기다리지 않음) */
export function buildStages(faction) {
  const me = faction;
  const epic = simpleEpic(faction);
  const epicId = epic.resultId;
  const epicNeeds = baseNeeds(epicId);
  const recipeRow = (id) => ({ result: id, ingredients: REC[id].ingredients.map((i) => ({ id: i.id, count: i.count })) });
  const give = (g, list) => { for (const x of list) g.unitManager.addOrStackUnit(x.id, g.track, { count: x.count }); g._refreshRecipesUI(true); };

  return [
    {
      id: 't1', icon: '📖', title: '3분 튜토리얼',
      sum: '소환 · 합성 · 조합 · 연구소 · 리롤 · 창고를 직접 해봐요',
      intro: [
        ['n', '쥐와 청소기가 몰려오는 꿈속 골목! 7가지만 따라 하면 바로 게임할 수 있어.'],
        [me, '적은 천천히 올 테니 걱정 마. 위쪽 목표를 하나씩 해보자!'],
      ],
      outro: [
        ['n', '튜토리얼 끝! 이제 정식 판에서 보스를 쓰러뜨리고 초월 유닛까지 노려봐.'],
      ],
      gold: 150, waves: 999,
      objectives: [
        { text: '유닛 소환 2번 하기', target: 2, value: (g) => g.stats.summon, hint: '아래 [유닛 소환] 버튼을 눌러요', say: '' },
        { text: '[3합성] 해보기 (3마리 → 한 단계 위 1마리)', target: 1, value: (g) => g.stats.synth,
          onStart: (g) => {
            give(g, [{ id: firstCommon(me), count: 3 }]);
            const sl = g.track.slots.find((x) => x.unit && x.unit.canRandomSynthesize);
            if (sl) { g.selectedSlotId = sl.id; g._syncHud(); g._renderFrame(); }
          },
          hint: '같은 유닛 3마리가 한 단계 위 등급의 랜덤 유닛 1마리로! 깜빡이는 [3합성] 버튼을 눌러요', say: '🎁 3마리 겹친 유닛 지급!' },
        { text: `[${nm(epicId)}] 조합하기`, target: 1, value: (g) => (g.stats.crafted.has(epicId) ? 1 : 0), recipe: recipeRow(epicId),
          onStart: (g) => give(g, gifts(epicNeeds)),
          hint: '재료가 모이면 [조합 가능!] 아이콘이 떠요. 눌러요', say: '🎁 조합 재료 지급!' },
        { text: '📖 조합 도감 열어보기', target: 1, value: (g) => g.stats.codex, hint: '오른쪽 위 📖 버튼 — 모든 조합식이 나와요', say: '' },
        { text: '🔬 연구소에서 강화 1번 하기', target: 1, value: (g) => g.stats.lab,
          onStart: (g) => { g.gold += 300; },
          hint: '아래 [연구소] 버튼 → 칸을 누르면 바로 강화돼요', say: '🎁 +300G 지급!' },
        { text: '🎲 유닛 리롤 1번 하기', target: 1, value: (g) => g.stats.reroll,
          onStart: (g) => { g.gold += 100; },
          hint: '유닛을 누르면 말풍선에 [리롤] 버튼 — 같은 등급의 다른 유닛으로 바뀌어요', say: '🎁 +100G 지급!' },
        { text: '📦 유닛 창고에 보관하기', target: 1, value: (g) => g.stats.store, hint: '유닛 말풍선의 [보관] — 창고 유닛도 조합 재료로 쳐줘요', say: '' },
      ],
    },
  ];
}
export const stageIndex = (stages, id) => stages.findIndex((s) => s.id === id);
export const GRADE_LABEL = (id) => GRADES[UNIT_MAP[id]?.grade]?.label || '';
