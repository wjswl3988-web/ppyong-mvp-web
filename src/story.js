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

/** faction: 'cat' | 'dog' */
export function buildStages(faction) {
  const me = faction;
  const rival = faction === 'cat' ? 'dog' : 'cat';
  const epic = simpleEpic(faction);
  const legend = simpleLegend(faction);
  const epicId = epic.resultId;
  const legendId = legend.resultId;
  const epicNeeds = baseNeeds(epicId);
  const legendNeeds = baseNeeds(legendId);
  const legendEpics = legend.ingredients.map((i) => i.id);
  const recipeRow = (id) => ({ result: id, ingredients: REC[id].ingredients.map((i) => ({ id: i.id, count: i.count })) });

  return [
    {
      id: 's1', icon: '🌙', title: '1장. 꿈속 골목의 첫날',
      sum: '소환 버튼으로 유닛을 뽑아봐요',
      intro: [
        ['n', '쥐와 청소기가 몰려오는 꿈속 골목. 이곳을 지킬 수 있는 건 단 둘뿐이야.'],
        [me, '나는 지키는 쪽! 일단 아래 [유닛 소환] 버튼을 눌러서 동료를 뽑자.'],
        [rival, '소환에는 골드가 들어. 적을 잡으면 골드가 쌓이니까 걱정 마.'],
        ['n', '한 칸에는 같은 유닛을 3마리까지 겹칠 수 있어. 먼저 세 번만 소환해 볼까?'],
      ],
      outro: [[me, '좋아, 첫 동료들이 모였어! 다음은 같은 애들을 합치는 법이야.']],
      gold: 250, waves: 3,
      objectives: [
        { text: '유닛 소환 3번 하기', target: 3, value: (g) => g.stats.summon, hint: '화면 아래 [유닛 소환] 버튼을 눌러요' },
        { text: 'WAVE 3까지 버티기', target: 3, value: (g) => g.wave, hint: '적이 오면 유닛이 알아서 싸워요. 기다리면 돼요!' },
      ],
    },
    {
      id: 's2', icon: '✨', title: '2장. 셋이 모이면 강해져',
      sum: '같은 유닛 3마리 → 3합성',
      intro: [
        [me, '이번엔 합치는 법! 같은 유닛 3마리가 한 칸에 모이면 한 단계 위 유닛이 돼.'],
        ['n', '일반 → 희귀 → 영웅… 이렇게 등급이 올라가. 이걸 [3합성]이라고 해.'],
        [rival, '3마리 쌓인 유닛을 눌러봐. 말풍선에 [3합성] 버튼이 떠.'],
      ],
      outro: [[rival, '봤지? 같은 애를 모으면 더 센 애가 나와. 하지만 진짜 비밀은 다음 장이야!']],
      gold: 150, waves: 4,
      gifts: [{ id: firstCommon(me), count: 3 }],
      objectives: [
        { text: '3마리 겹친 유닛으로 [3합성] 하기', target: 1, value: (g) => g.stats.synth, hint: '3마리 쌓인 유닛을 눌러 [3합성] 버튼!' },
        { text: 'WAVE 4까지 버티기', target: 4, value: (g) => g.wave, hint: '합성한 유닛이 더 강해졌는지 보세요' },
      ],
    },
    {
      id: 's3', icon: '📜', title: '3장. 조합식의 비밀',
      sum: '정해진 재료를 모아 [조합]하기',
      intro: [
        ['n', '3합성은 운이야. 하지만 [조합식]은 달라. 정해진 재료만 모으면 원하는 유닛을 확실히 만들 수 있어!'],
        [me, `예를 들어 [${nm(epicId)}]은(는) ${epic.ingredients.map((i) => `${nm(i.id)}${i.count > 1 ? ' ×' + i.count : ''}`).join(' + ')}(으)로 만들어져.`],
        [rival, '재료를 다 모으면 화면에 [조합 가능!] 아이콘이 떠. 그걸 누르면 끝!'],
        ['n', '이번엔 재료를 미리 줄게. 위쪽 안내줄의 그림을 보고 따라 해봐.'],
      ],
      outro: [[me, `해냈다! [${nm(epicId)}] 완성! 조합식을 알면 운에 기대지 않아도 돼.`]],
      gold: 100, waves: 4,
      gifts: gifts(epicNeeds),
      objectives: [
        { text: `[${nm(epicId)}] 조합하기`, target: 1, value: (g) => (g.stats.crafted.has(epicId) ? 1 : 0), recipe: recipeRow(epicId), hint: '[조합 가능!] 아이콘이 뜨면 눌러요' },
        { text: 'WAVE 4까지 버티기', target: 4, value: (g) => g.wave, hint: '📖 버튼을 누르면 모든 조합식을 볼 수 있어요' },
      ],
    },
    {
      id: 's4', icon: '🌳', title: '4장. 조합의 조합',
      sum: '조합한 유닛이 다시 재료가 되는 구조',
      intro: [
        ['n', '더 높은 등급은 [조합한 유닛]을 재료로 써. 나무처럼 아래에서 위로 올라가는 거야.'],
        [rival, `[${nm(legendId)}] = ${legendEpics.map(nm).join(' + ')}. 그런데 이 영웅들도 각각 재료로 만들어야 해.`],
        [me, '그래서 도감(📖)에서 [조합 트리]를 보는 게 중요해. 이번엔 재료를 전부 줄 테니 순서대로 만들어봐!'],
      ],
      outro: [[rival, '전설 등급 완성! 이 구조를 알면 신화, 그리고 초월까지 갈 수 있어.']],
      gold: 100, waves: 6,
      gifts: gifts(legendNeeds),
      objectives: [
        ...legendEpics.map((id) => ({ text: `[${nm(id)}] 조합하기`, target: 1, value: (g) => (g.stats.crafted.has(id) ? 1 : 0), recipe: recipeRow(id), hint: '먼저 영웅 재료부터 만들어요' })),
        { text: `[${nm(legendId)}] 조합하기`, target: 1, value: (g) => (g.stats.crafted.has(legendId) ? 1 : 0), recipe: recipeRow(legendId), hint: '영웅 둘이 모이면 전설을 만들어요' },
        { text: 'WAVE 6까지 버티기', target: 6, value: (g) => g.wave, hint: '' },
      ],
    },
    {
      id: 's5', icon: '💰', title: '5장. 골드 잘 쓰는 법',
      sum: '연구소·리롤·창고·판매',
      intro: [
        ['n', '골드는 소환에만 쓰는 게 아니야. 네 가지 쓸모를 배워보자!'],
        [me, '🔬 연구소: 등급별 공격력을 영구(이번 판 동안) 강화해. 칸을 누르면 바로 올라가.'],
        [rival, '🎲 리롤: 유닛을 누르면 같은 등급의 다른 유닛으로 바꿔줘. 원하는 재료가 필요할 때 써.'],
        [me, '📦 창고: 당장 안 쓰는 유닛을 맡겨둬. 판은 18칸이라 자리가 모자라거든. 창고 유닛도 조합 재료로 인정돼!'],
        [rival, '그리고 약한 유닛은 [판매]해서 골드로 바꿔. 골드는 넉넉하게 줄게!'],
      ],
      outro: [[me, '이제 골드가 남아돌지 않을 거야. 연구소와 리롤을 잘 써봐!']],
      gold: 700, waves: 6,
      gifts: [{ id: firstCommon(me), count: 2 }],
      objectives: [
        { text: '🔬 연구소에서 강화 1번 하기', target: 1, value: (g) => g.stats.lab, hint: '아래 [연구소] 버튼 → 칸을 눌러요' },
        { text: '🎲 유닛 리롤 1번 하기', target: 1, value: (g) => g.stats.reroll, hint: '유닛을 누르면 말풍선에 [리롤] 버튼이 떠요' },
        { text: '📦 유닛 창고에 보관하기', target: 1, value: (g) => g.stats.store, hint: '유닛 말풍선의 [보관] 버튼' },
        { text: '유닛 판매 1번 하기', target: 1, value: (g) => g.stats.sell, hint: '유닛 말풍선의 [판매] 버튼' },
      ],
    },
    {
      id: 's6', icon: '👹', title: '6장. 첫 번째 보스',
      sum: '10웨이브 보스를 쓰러뜨려요',
      intro: [
        ['n', '10웨이브마다 보스가 나타나. 보스는 60초 안에 쓰러뜨려야 해!'],
        [me, '10웨이브 보스는 [질주] — 아주 빨라. 유닛이 모자라면 금방 지나가 버려.'],
        [rival, '그동안 배운 걸 다 써봐. 소환, 합성, 조합, 연구소… 골드도 넉넉히 줄게.'],
        ['n', '보스를 쓰러뜨리면 보상 유닛 3장 중 하나를 고를 수 있어.'],
      ],
      outro: [
        [me, '해냈다! 보스를 쓰러뜨렸어!'],
        ['n', '이제 정식 판에서 40웨이브까지 도전해 봐. 그 끝에는 초월 유닛 [냥아치]와 [개야치]가 기다리고 있어.'],
      ],
      gold: 600, waves: 10,
      gifts: [{ id: firstCommon(me), count: 3 }],
      objectives: [
        { text: '10웨이브 보스 쓰러뜨리기', target: 1, value: (g) => g.stats.bossKill, hint: '보스는 60초 안에! 유닛과 연구소를 키워요' },
      ],
    },
  ];
}
export const stageIndex = (stages, id) => stages.findIndex((s) => s.id === id);
export const GRADE_LABEL = (id) => GRADES[UNIT_MAP[id]?.grade]?.label || '';
