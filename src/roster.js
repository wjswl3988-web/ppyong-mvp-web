/**
 * roster.js — 5등급(일반/희귀/영웅/전설/신화) 41종 캐릭터 데이터, 확정 조합 레시피 & 스프라이트 로더
 */

export const GRADES = {
  common: {
    id: 'common',
    label: '일반',
    color: '#cbd5e1',
    bg: 'rgba(148, 163, 184, 0.16)',
    maxStack: 3,
    nextGrade: 'rare',
    baseDamage: 24,
    baseInterval: 0.68,
    sellPerUnit: 20,
  },
  rare: {
    id: 'rare',
    label: '희귀',
    color: '#38bdf8',
    bg: 'rgba(56, 189, 248, 0.16)',
    maxStack: 3,
    nextGrade: 'epic',
    baseDamage: 44,
    baseInterval: 0.58,
    sellPerUnit: 35,
  },
  epic: {
    id: 'epic',
    label: '영웅',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.18)',
    maxStack: 3,
    nextGrade: null, // 영웅 이상은 확정 조합으로 전설/신화 승급
    baseDamage: 78,
    baseInterval: 0.50,
    sellPerUnit: 65,
  },
  legendary: {
    id: 'legendary',
    label: '전설',
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.22)',
    maxStack: 1,
    nextGrade: null,
    baseDamage: 190,
    baseInterval: 0.40,
    sellPerUnit: 150,
  },
  mythic: {
    id: 'mythic',
    label: '신화',
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.24)',
    maxStack: 1,
    nextGrade: null,
    baseDamage: 290,
    baseInterval: 0.34,
    sellPerUnit: 250,
  },
};

function def(id, name, grade, side, extra = {}) {
  const g = GRADES[grade];
  return {
    id,
    name,
    grade,
    side, // 'cat' | 'dog'
    spritePath: `./assets/units/${id}.png`,
    maxStack: g.maxStack,
    damage: extra.damage ?? g.baseDamage,
    fireInterval: extra.fireInterval ?? g.baseInterval,
    isGoldSupporter: Boolean(extra.isGoldSupporter),
    ...extra,
  };
}

export const UNIT_ROSTER = [
  // ===== 일반 (8종: 고양이 4 + 강아지 4) =====
  def('cat_tuxedo', '턱시도', 'common', 'cat'),
  def('cat_cheese', '치즈냥이', 'common', 'cat'),
  def('cat_munchkin', '먼치킨', 'common', 'cat'),
  def('cat_scottish', '스코티시폴드', 'common', 'cat'),
  def('dog_sigor', '시고르자브종', 'common', 'dog'),
  def('dog_bulldog', '프렌치불독', 'common', 'dog'),
  def('dog_dachshund', '닥스훈트', 'common', 'dog'),
  def('dog_corgi', '웰시코기', 'common', 'dog'),

  // ===== 희귀 (12종: 고양이 6 + 강아지 6) =====
  def('cat_tuxedo_gun', '턱시도(007 생선총)', 'rare', 'cat', { damage: 48 }),
  def('cat_scottish_fisher', '스코티시(낚시꾼·골드)', 'rare', 'cat', { isGoldSupporter: true, damage: 28 }),
  def('cat_exotic_boxer', '엑조틱(복서)', 'rare', 'cat', { damage: 50 }),
  def('cat_bengal', '벵갈', 'rare', 'cat', { damage: 46, fireInterval: 0.52 }),
  def('cat_rusblue', '러시안블루', 'rare', 'cat'),
  def('cat_sphynx', '스핑크스', 'rare', 'cat'),
  def('dog_sigor_gun', '시고르자브종(서부 뼈총)', 'rare', 'dog', { damage: 48, fireInterval: 0.52 }),
  def('dog_corgi_baker', '웰시코기(제빵사·골드)', 'rare', 'dog', { isGoldSupporter: true, damage: 28 }),
  def('dog_bulldog_boxer', '프렌치불독(복서)', 'rare', 'dog', { damage: 50 }),
  def('dog_baby_husky', '아기 허스키', 'rare', 'dog'),
  def('dog_shiba', '시바견', 'rare', 'dog'),
  def('dog_poodle', '푸들', 'rare', 'dog'),

  // ===== 영웅 (11종: 고양이 6 + 강아지 5) =====
  def('cat_exotic_champ', '엑조틱(챔피언 복서)', 'epic', 'cat', { damage: 86 }),
  def('cat_persian', '페르시안', 'epic', 'cat'),
  def('cat_sphynx_shaman', '스핑크스(이집트 주술사)', 'epic', 'cat'),
  def('cat_rusblue_ice', '러시안블루(얼음 마법사)', 'epic', 'cat'),
  def('cat_mainecoon_base', '메인쿤(기본)', 'epic', 'cat', { damage: 88 }),
  def('cat_savannah_base', '사바나캣(기본)', 'epic', 'cat', { fireInterval: 0.45 }),
  def('dog_bulldog_champ', '프렌치불독(챔피언 복서)', 'epic', 'dog', { damage: 86 }),
  def('dog_baekgu', '진돗개(백구)', 'epic', 'dog', { damage: 84 }),
  def('dog_husky_base', '진화 허스키(기본)', 'epic', 'dog', { damage: 84 }),
  def('dog_collie_lab', '보더콜리(공대생 체크남방)', 'epic', 'dog'),
  def('dog_doberman_base', '도베르만(기본)', 'epic', 'dog', { damage: 88 }),

  // ===== 전설 (4종: 고양이 2 + 강아지 2, 1칸 1마리) =====
  def('cat_mainecoon_cannon', '메인쿤(붕어빵 대포)', 'legendary', 'cat', { damage: 210, fireInterval: 0.42 }),
  def('cat_savannah_aztec', '사바나캣(아즈텍 전사)', 'legendary', 'cat', { damage: 185, fireInterval: 0.36 }),
  def('dog_doberman_yakuza', '도베르만(야쿠자 이레즈미)', 'legendary', 'dog', { damage: 215, fireInterval: 0.40 }),
  def('dog_husky_viking', '허스키(얼음 바이킹)', 'legendary', 'dog', { damage: 195, fireInterval: 0.38 }),

  // ===== 신화 (6종: 고양이 3 + 강아지 3, 1칸 1마리) =====
  def('cat_tuxedo_007', '턱시도(007 비밀요원)', 'mythic', 'cat', { damage: 300, fireInterval: 0.34 }),
  def('cat_persian_sultan', '페르시안(아라비아 술탄)', 'mythic', 'cat', { damage: 285, fireInterval: 0.35 }),
  def('cat_sphynx_pharaoh', '스핑크스(파라오 대주술사)', 'mythic', 'cat', { damage: 295, fireInterval: 0.35 }),
  def('dog_collie_mecha', '보더콜리(레드&골드 메카)', 'mythic', 'dog', { damage: 310, fireInterval: 0.34 }),
  def('dog_baekgu_general', '백구(조선 대장군)', 'mythic', 'dog', { damage: 305, fireInterval: 0.33 }),
  def('dog_sigor_sheriff', '시고르자브종(서부 보안관)', 'mythic', 'dog', { damage: 290, fireInterval: 0.30 }),
];

export const UNIT_MAP = Object.fromEntries(UNIT_ROSTER.map((u) => [u.id, u]));

export const UNITS_BY_GRADE = {
  common: UNIT_ROSTER.filter((u) => u.grade === 'common'),
  rare: UNIT_ROSTER.filter((u) => u.grade === 'rare'),
  epic: UNIT_ROSTER.filter((u) => u.grade === 'epic'),
  legendary: UNIT_ROSTER.filter((u) => u.grade === 'legendary'),
  mythic: UNIT_ROSTER.filter((u) => u.grade === 'mythic'),
};

/**
 * 확정 조합 레시피 (13종)
 */
export const RECIPES = [
  // 요청된 핵심 확정 조합식 5종
  {
    resultId: 'cat_bengal',
    ingredients: [
      { id: 'cat_munchkin', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'dog_baby_husky',
    ingredients: [
      { id: 'dog_dachshund', count: 2 },
      { id: 'dog_corgi', count: 1 },
    ],
  },
  {
    resultId: 'dog_husky_base',
    ingredients: [
      { id: 'dog_baby_husky', count: 2 },
      { id: 'dog_dachshund', count: 1 },
    ],
  },
  {
    resultId: 'cat_mainecoon_cannon',
    ingredients: [
      { id: 'cat_mainecoon_base', count: 1 },
      { id: 'cat_persian', count: 3 },
      { id: 'cat_exotic_champ', count: 3 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'dog_doberman_yakuza',
    ingredients: [
      { id: 'dog_doberman_base', count: 1 },
      { id: 'dog_husky_base', count: 1 },
      { id: 'dog_bulldog_champ', count: 3 },
      { id: 'dog_collie_lab', count: 3 },
    ],
  },

  // 나머지 전설 2종 (테스트용 확정 레시피)
  {
    resultId: 'cat_savannah_aztec',
    ingredients: [
      { id: 'cat_savannah_base', count: 1 },
      { id: 'cat_bengal', count: 2 },
      { id: 'cat_rusblue_ice', count: 1 },
    ],
  },
  {
    resultId: 'dog_husky_viking',
    ingredients: [
      { id: 'dog_husky_base', count: 1 },
      { id: 'dog_baekgu', count: 1 },
      { id: 'dog_shiba', count: 2 },
    ],
  },

  // 신화 6종 (테스트용 확정 레시피)
  {
    resultId: 'cat_tuxedo_007',
    ingredients: [
      { id: 'cat_tuxedo_gun', count: 2 },
      { id: 'cat_exotic_champ', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_persian_sultan',
    ingredients: [
      { id: 'cat_persian', count: 2 },
      { id: 'cat_sphynx_shaman', count: 1 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'cat_sphynx_pharaoh',
    ingredients: [
      { id: 'cat_sphynx_shaman', count: 2 },
      { id: 'cat_sphynx', count: 1 },
      { id: 'cat_rusblue_ice', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_mecha',
    ingredients: [
      { id: 'dog_collie_lab', count: 2 },
      { id: 'dog_corgi_baker', count: 1 },
      { id: 'dog_poodle', count: 1 },
    ],
  },
  {
    resultId: 'dog_baekgu_general',
    ingredients: [
      { id: 'dog_baekgu', count: 2 },
      { id: 'dog_bulldog_champ', count: 1 },
      { id: 'dog_shiba', count: 1 },
    ],
  },
  {
    resultId: 'dog_sigor_sheriff',
    ingredients: [
      { id: 'dog_sigor_gun', count: 2 },
      { id: 'dog_bulldog_boxer', count: 1 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
];

export function pickRandomUnitByGrade(grade, faction = null) {
  let pool = UNITS_BY_GRADE[grade] || UNITS_BY_GRADE.common;
  if (faction) {
    const filtered = pool.filter((u) => u.side === faction);
    if (filtered.length > 0) pool = filtered;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * 50 G 기본 소환: 선택한 진영(cat/dog)의 일반 4종에서만 소환 (진영 완전 분리)
 */
export function rollSummonUnitDef(faction = 'dog') {
  return pickRandomUnitByGrade('common', faction);
}

export function getUnitsByFaction(faction) {
  return UNIT_ROSTER.filter((u) => u.side === faction);
}

export function getRecipesByFaction(faction) {
  return RECIPES.filter((r) => UNIT_MAP[r.resultId]?.side === faction);
}

/**
 * 스프라이트 이미지 캐시 로더 (없거나 로드 실패 시 null 반환 -> 도형 폴백 렌더)
 */
const spriteCache = new Map();

export function getUnitSprite(defId) {
  const u = UNIT_MAP[defId];
  if (!u) return null;
  const cached = spriteCache.get(defId);
  if (cached) return cached.loaded ? cached.img : null;

  const entry = { img: new Image(), loaded: false, failed: false };
  entry.img.onload = () => {
    entry.loaded = true;
  };
  entry.img.onerror = () => {
    entry.failed = true;
  };
  entry.img.src = u.spritePath;
  spriteCache.set(defId, entry);
  return null;
}

export function preloadAllUnitSprites() {
  for (const u of UNIT_ROSTER) {
    getUnitSprite(u.id);
  }
}
