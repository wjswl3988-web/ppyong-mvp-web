/**
 * roster.js — 55종 캐릭터(고양이 28 + 강아지 27) 6등급(일반~초월) 데이터, 조합식(티어리스트 보드 기준) & 스프라이트 로더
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
    sellPerUnit: 25,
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
    sellPerUnit: 50,
  },
  epic: {
    id: 'epic',
    label: '영웅',
    color: '#c084fc',
    bg: 'rgba(192, 132, 252, 0.18)',
    maxStack: 3,
    nextGrade: null,
    baseDamage: 78,
    baseInterval: 0.50,
    sellPerUnit: 100,
  },
  legendary: {
    id: 'legendary',
    label: '전설',
    color: '#fb923c',
    bg: 'rgba(251, 146, 60, 0.22)',
    maxStack: 1,
    nextGrade: null,
    baseDamage: 195,
    baseInterval: 0.42,
    sellPerUnit: 200,
  },
  mythic: {
    id: 'mythic',
    label: '신화',
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.24)',
    maxStack: 1,
    nextGrade: null,
    baseDamage: 295,
    baseInterval: 0.35,
    sellPerUnit: 400,
  },
  transcendent: {
    id: 'transcendent',
    label: '초월',
    color: '#ff4d4f',
    goldColor: '#facc15',
    bg: 'rgba(220, 38, 38, 0.28)',
    maxStack: 1,
    nextGrade: null,
    baseDamage: 590,
    baseInterval: 0.18,
    sellPerUnit: 800,
  },
};

function def(id, name, grade, side, skillDesc, extra = {}) {
  const g = GRADES[grade];
  return {
    id,
    name,
    grade,
    side, // 'cat' | 'dog'
    skillDesc,
    spritePath: `./assets/units/${id}.png`,
    maxStack: g.maxStack,
    damage: extra.damage ?? g.baseDamage,
    fireInterval: extra.fireInterval ?? g.baseInterval,
    rangeMult: extra.rangeMult ?? 1.0,
    isGoldSupporter: Boolean(extra.isGoldSupporter),
    isLevitating: Boolean(extra.isLevitating),
    ...extra,
  };
}

const PENDING = '고유 스킬 준비 중 (등급 기본 공격)';

export const UNIT_ROSTER = [
  // ===== 🐱 냥아치 파 (28종) =====
  // 일반 (5종)
  def('cat_tuxedo', '턱시도', 'common', 'cat', '2회 타격마다 치명타율 +20%'),
  def('cat_cheese', '치즈냥이', 'common', 'cat', '명중 시 미세 넉백'),
  def('cat_munchkin', '먼치킨', 'common', 'cat', '빠른 연타 (3타마다 출혈)', { fireInterval: 0.46, damage: 18 }),
  def('cat_scottish', '스코티시폴드', 'common', 'cat', '타격 시 2초간 받는 피해 +5% 표식'),
  def('cat_siamese', '샴 고양이', 'common', 'cat', PENDING),

  // 희귀 (5종)
  def('cat_tuxedo_gun', '턱시도(007 보급 생선총)', 'rare', 'cat', '4발마다 보라색 저격탄 (현재 체력 8% 추가 피해)', { damage: 48 }),
  def('cat_scottish_fisher', '스코티시(낚시꾼·골드)', 'rare', 'cat', '낚시: 10초 낚기 → 10초 효과 반복. 물고기 50% 인접 공속+30% / 금 물고기 25% 즉시 +15G / 뼈만 남은 물고기 25% 본인 공격력 ×1.5', { damage: 28 }),
  def('cat_exotic_boxer', '엑조틱(복서)', 'rare', 'cat', '15% 확률로 1초 기절', { damage: 50 }),
  def('cat_bengal', '벵갈', 'rare', 'cat', '25% 확률로 2배 치명타 도약 공격', { damage: 46, fireInterval: 0.52 }),
  def('cat_rusblue', '러시안블루', 'rare', 'cat', '냉기 탄환 적중 시 2.5초간 이속 -25%'),

  // 영웅 (6종)
  def('cat_tuxedo_007', '턱시도(007 비밀요원)', 'epic', 'cat', '4발마다 보스 최대 체력 15% 저격 + 체력 20% 이하 즉사', { damage: 90, fireInterval: 0.46 }),
  def('cat_mainecoon_base', '메인쿤(기본)', 'epic', 'cat', '거구 어깨빵으로 전방 넉백 및 15% 확률 기절', { damage: 88 }),
  def('cat_rusblue_ice', '러시안블루(얼음 마법사)', 'epic', 'cat', '범위 이속 -35%, 4회 피격 시 1.5초 완전 빙결'),
  def('cat_exotic_champ', '엑조틱(챔피언 복서)', 'epic', 'cat', '22% 확률로 주변 좁은 범위 1.2초 광역 기절', { damage: 86 }),
  def('cat_sphynx_shaman', '스핑크스(이집트 주술사)', 'epic', 'cat', '범위 내 적 방어력 -20 및 모래바람 도트 피해'),
  def('cat_savannah_base', '사바나캣(기본)', 'epic', 'cat', '지그재그 할퀴기로 중첩 출혈 부여', { fireInterval: 0.44 }),

  // 전설 (4종)
  def('cat_cheese_double_champ', '치즈냥이(무패의 태그팀 챔피언)', 'legendary', 'cat', '원투 어퍼컷(4타마다 1.5초 확정 광역 기절+충격파) / 보스 타격 시 최대체력 8% 고정피해 + 3초 받피증 +15%', { damage: 215, fireInterval: 0.36 }),
  def('cat_rusblue_empress', '러시안블루(설원의 냉기 여제)', 'legendary', 'cat', '공중 부양 · 얼음 폭풍 광역 둔화 + 3초마다 광역 빙결(1.5초)', { damage: 185, fireInterval: 0.42, isLevitating: true }),
  def('cat_bengal_ninja', '벵갈(그림자 닌자)', 'legendary', 'cat', PENDING),
  def('cat_calico_gold', '삼색이(황금 복고양이)', 'legendary', 'cat', PENDING),

  // 신화 (6종)
  def('cat_savannah_aztec', '사바나캣(아즈텍 전사)', 'mythic', 'cat', '관통 황금 투창 + 처치 10마리당 공격력 +1% 영구 증가', { damage: 270, fireInterval: 0.36 }),
  def('cat_mainecoon_cannon', '메인쿤(붕어빵 대포)', 'mythic', 'cat', '착탄 대형 폭발(AoE) + 1.5초 광역 기절 및 강넉백', { damage: 285, fireInterval: 0.38 }),
  def('cat_sphynx_pharaoh', '스핑크스(파라오 대주술사)', 'mythic', 'cat', '6마리 연쇄 황금 번개 + 피격 적 방어력 -45 감소', { damage: 285, fireInterval: 0.38 }),
  def('cat_abyssinian', '아비시니안(천재 소년탐정)', 'mythic', 'cat', PENDING),
  def('cat_cornish_rex', '코니시 렉스(UFO 외계인 침략자)', 'mythic', 'cat', PENDING),
  def('cat_persian_sultan', '페르시안(아라비아 술탄)', 'mythic', 'cat', '처치 시 골드 드랍 + 보유 골드 100G당 최종 피해 +4%', { damage: 280, fireInterval: 0.35 }),

  // 초월 (2종)
  def('cat_nero_wukong', '검은고양이 네로(제천대성)', 'transcendent', 'cat', PENDING),
  def('cat_sphynx_sun_pharaoh', '스핑크스(태양신 파라오)', 'transcendent', 'cat', PENDING),

  // ===== 🐶 개야치 파 (27종) =====
  // 일반 (5종)
  def('dog_sigor', '시고르자브종', 'common', 'dog', '15% 확률로 치명타'),
  def('dog_bulldog', '프렌치불독', 'common', 'dog', '불도저 박치기로 전방 좁은 범위 동시 타격'),
  def('dog_dachshund', '닥스훈트', 'common', 'dog', '긴 사거리 찌르기, 3타마다 방어 무시 피해', { rangeMult: 1.25 }),
  def('dog_corgi', '웰시코기', 'common', 'dog', '엉덩이 돌진 후 공속 2초간 +10%'),
  def('dog_poodle', '푸들', 'common', 'dog', '핑크 음파 링, 주변 아군 공속 2초간 +12%'),

  // 희귀 (5종)
  def('dog_sigor_gun', '시고르자브종(서부 낡은 뼈총)', 'rare', 'dog', '회전 뼈다귀 투척, 최대 3마리 도탄', { damage: 46, fireInterval: 0.52 }),
  def('dog_corgi_baker', '웰시코기(제빵사·골드)', 'rare', 'dog', '오븐: 10초 굽기 → 10초 효과 반복. 크루아상 50% 인접 공속+30% / 황금 25% 즉시 +15G / 탄 25% 본인 공격력 ×1.5', { damage: 28 }),
  def('dog_bulldog_boxer', '프렌치불독(복서)', 'rare', 'dog', '어퍼컷 충격파로 15% 확률로 1초 기절', { damage: 50 }),
  def('dog_baby_husky', '아기 허스키', 'rare', 'dog', '눈덩이 투척, 2.5초간 이속 -25%'),
  def('dog_shiba', '시바견', 'rare', 'dog', '드릴 회전 태클, 경로 적 방어력 -8 감소'),

  // 영웅 (6종)
  def('dog_sigor_sheriff', '시고르자브종(서부 보안관)', 'epic', 'dog', '7연쇄 초고속 도탄 + 보스 현상수배(받는 피해 +30%, 처치 시 +50G)', { damage: 90, fireInterval: 0.44 }),
  def('dog_bulldog_champ', '프렌치불독(챔피언 복서)', 'epic', 'dog', '대지 분쇄 스매시로 주변 1.3초 광역 기절 및 넉백', { damage: 86 }),
  def('dog_baekgu', '진돗개(백구)', 'epic', 'dog', '순간 일섬, 방어력 무시 고정 피해', { damage: 84 }),
  def('dog_husky_base', '진화 허스키(기본)', 'epic', 'dog', '둔화된 적 타격 시 피해 +40% 및 20% 확률 빙결', { damage: 84 }),
  def('dog_collie_lab', '보더콜리(공대생 체크남방)', 'epic', 'dog', '산성 플라스크 투척, 범위 내 방어력 -22 및 이속 -15%'),
  def('dog_doberman_base', '도베르만(기본)', 'epic', 'dog', '바주카포 닥스훈트 로켓 발사, 착탄 소형 폭발 및 미세 넉백', { damage: 90 }),

  // 전설 (4종)
  def('dog_bulldog_double_champ', '프렌치불독(무패의 태그팀 챔피언)', 'legendary', 'dog', '원투 어퍼컷(4타마다 1.5초 확정 광역 기절+충격파) / 보스 타격 시 최대체력 8% 고정피해 + 3초 받피증 +15%', { damage: 215, fireInterval: 0.36 }),
  def('dog_husky_viking', '허스키(얼음 바이킹)', 'legendary', 'dog', '부채꼴 광역 빙결 파동(1.5초) + 빙결 대상 폭딜', { damage: 205, fireInterval: 0.40 }),
  def('dog_shiba_samurai', '시바견(방랑 사무라이)', 'legendary', 'dog', PENDING),
  def('dog_golden_retriever', '골든 리트리버(황금 거물)', 'legendary', 'dog', PENDING),

  // 신화 (5종)
  def('dog_baekgu_general', '백구(조선 대장군)', 'mythic', 'dog', '일월 참격(전맵 관통 황금 검기·방깎 -50 영구·보스 최대체력 15% 고정피해) + 대장군의 위엄(개야치 공속 +25%, 치피 +30%)', { damage: 300, fireInterval: 0.30, rangeMult: 4.5 }),
  def('dog_doberman_yakuza', '도베르만(야쿠자 이레즈미)', 'mythic', 'dog', '기관단총 3점사 + 처치 10마리당 공속 +1% 영구 증가', { damage: 280, fireInterval: 0.38 }),
  def('dog_collie_mecha', '보더콜리(레드&골드 메카)', 'mythic', 'dog', '유도 미사일 폭격 + 관통 레이저(방어력 50% 무시)', { damage: 300, fireInterval: 0.36 }),
  def('dog_bloodhound', '블러드하운드(명탐정 셜록)', 'mythic', 'dog', PENDING),
  def('dog_dalmatian', '달마시안(불도저 소방관)', 'mythic', 'dog', PENDING),

  // 초월 (2종)
  def('dog_sapsal_hwarang', '삽살개(신라 화랑·초월)', 'transcendent', 'dog', PENDING),
  def('dog_collie_golden_mecha', '보더콜리(골든 메카)', 'transcendent', 'dog', PENDING),
];

export const UNIT_MAP = Object.fromEntries(UNIT_ROSTER.map((u) => [u.id, u]));

export const UNITS_BY_GRADE = {
  common: UNIT_ROSTER.filter((u) => u.grade === 'common'),
  rare: UNIT_ROSTER.filter((u) => u.grade === 'rare'),
  epic: UNIT_ROSTER.filter((u) => u.grade === 'epic'),
  legendary: UNIT_ROSTER.filter((u) => u.grade === 'legendary'),
  mythic: UNIT_ROSTER.filter((u) => u.grade === 'mythic'),
  transcendent: UNIT_ROSTER.filter((u) => u.grade === 'transcendent'),
};

/**
 * 확정 조합 레시피 — 티어리스트 보드의 조합식 (초월은 상대 진영 황금 캐릭터를 재료로 사용)
 */
export const RECIPES = [

  // ===== 초월 조합식 (게임 스펙 기준) =====
  {
    resultId: 'cat_nero_wukong',
    cross: true,
    ingredients: [
      { id: 'dog_golden_retriever', count: 1 },
      { id: 'cat_calico_gold', count: 1 },
      { id: 'cat_savannah_aztec', count: 1 },
      { id: 'cat_cheese_double_champ', count: 1 },
    ],
  },
  {
    resultId: 'cat_sphynx_sun_pharaoh',
    cross: false,
    ingredients: [
      { id: 'cat_sphynx_pharaoh', count: 1 },
      { id: 'cat_abyssinian', count: 1 },
      { id: 'cat_calico_gold', count: 1 },
      { id: 'cat_sphynx_shaman', count: 1 },
    ],
  },
  {
    resultId: 'dog_sapsal_hwarang',
    cross: true,
    ingredients: [
      { id: 'cat_calico_gold', count: 1 },
      { id: 'dog_golden_retriever', count: 1 },
      { id: 'dog_baekgu_general', count: 1 },
      { id: 'dog_bulldog_double_champ', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_golden_mecha',
    cross: false,
    ingredients: [
      { id: 'dog_collie_lab', count: 1 },
      { id: 'dog_golden_retriever', count: 1 },
      { id: 'dog_collie_mecha', count: 1 },
      { id: 'dog_bloodhound', count: 1 },
    ],
  },

  // ===== 신화 조합식 (게임 스펙 기준) =====
  {
    resultId: 'cat_savannah_aztec',
    cross: false,
    ingredients: [
      { id: 'cat_bengal_ninja', count: 1 },
      { id: 'cat_savannah_base', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
      { id: 'cat_cheese', count: 1 },
      { id: 'cat_siamese', count: 1 },
    ],
  },
  {
    resultId: 'cat_mainecoon_cannon',
    cross: false,
    ingredients: [
      { id: 'cat_mainecoon_base', count: 2 },
      { id: 'cat_exotic_boxer', count: 1 },
      { id: 'cat_munchkin', count: 5 },
    ],
  },
  {
    resultId: 'cat_sphynx_pharaoh',
    cross: false,
    ingredients: [
      { id: 'cat_rusblue_empress', count: 1 },
      { id: 'cat_tuxedo_gun', count: 1 },
      { id: 'cat_sphynx_shaman', count: 1 },
    ],
  },
  {
    resultId: 'cat_abyssinian',
    cross: false,
    ingredients: [
      { id: 'cat_cheese_double_champ', count: 1 },
      { id: 'cat_sphynx_shaman', count: 1 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'cat_cornish_rex',
    cross: false,
    ingredients: [
      { id: 'cat_bengal_ninja', count: 1 },
      { id: 'cat_tuxedo_007', count: 1 },
      { id: 'cat_rusblue', count: 1 },
    ],
  },
  {
    resultId: 'cat_persian_sultan',
    cross: false,
    ingredients: [
      { id: 'cat_rusblue_empress', count: 1 },
      { id: 'cat_mainecoon_base', count: 1 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'dog_baekgu_general',
    cross: false,
    ingredients: [
      { id: 'dog_shiba_samurai', count: 1 },
      { id: 'dog_baekgu', count: 1 },
      { id: 'dog_sigor', count: 1 },
      { id: 'dog_bulldog', count: 1 },
      { id: 'dog_poodle', count: 1 },
    ],
  },
  {
    resultId: 'dog_doberman_yakuza',
    cross: false,
    ingredients: [
      { id: 'dog_doberman_base', count: 2 },
      { id: 'dog_bulldog_boxer', count: 1 },
      { id: 'dog_dachshund', count: 5 },
    ],
  },
  {
    resultId: 'dog_collie_mecha',
    cross: false,
    ingredients: [
      { id: 'dog_collie_lab', count: 1 },
      { id: 'dog_sigor_gun', count: 1 },
      { id: 'dog_husky_viking', count: 1 },
    ],
  },
  {
    resultId: 'dog_bloodhound',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog_double_champ', count: 1 },
      { id: 'dog_collie_lab', count: 1 },
      { id: 'dog_corgi_baker', count: 1 },
    ],
  },
  {
    resultId: 'dog_dalmatian',
    cross: false,
    ingredients: [
      { id: 'dog_husky_viking', count: 1 },
      { id: 'dog_doberman_base', count: 1 },
      { id: 'dog_baby_husky', count: 1 },
    ],
  },

  // ===== 전설 조합식 (게임 스펙 기준) =====
  {
    resultId: 'cat_cheese_double_champ',
    cross: false,
    ingredients: [
      { id: 'cat_exotic_champ', count: 2 },
      { id: 'cat_exotic_boxer', count: 1 },
    ],
  },
  {
    resultId: 'cat_bengal_ninja',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_007', count: 1 },
      { id: 'cat_bengal', count: 3 },
    ],
  },
  {
    resultId: 'cat_rusblue_empress',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_007', count: 1 },
      { id: 'cat_rusblue_ice', count: 1 },
    ],
  },
  {
    resultId: 'dog_bulldog_double_champ',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog_champ', count: 2 },
      { id: 'dog_bulldog_boxer', count: 1 },
    ],
  },
  {
    resultId: 'dog_shiba_samurai',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_sheriff', count: 1 },
      { id: 'dog_shiba', count: 3 },
    ],
  },
  {
    resultId: 'dog_husky_viking',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_sheriff', count: 1 },
      { id: 'dog_husky_base', count: 1 },
    ],
  },

  // ===== 영웅 조합식 (게임 스펙 기준) =====
  {
    resultId: 'cat_tuxedo_007',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_gun', count: 2 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_mainecoon_base',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_gun', count: 1 },
      { id: 'cat_bengal', count: 1 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_rusblue_ice',
    cross: false,
    ingredients: [
      { id: 'cat_rusblue', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_exotic_champ',
    cross: false,
    ingredients: [
      { id: 'cat_exotic_boxer', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_sphynx_shaman',
    cross: false,
    ingredients: [
      { id: 'cat_scottish', count: 1 },
      { id: 'cat_scottish_fisher', count: 2 },
    ],
  },
  {
    resultId: 'dog_sigor_sheriff',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_gun', count: 2 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
  {
    resultId: 'dog_doberman_base',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_gun', count: 1 },
      { id: 'dog_shiba', count: 1 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_husky_base',
    cross: false,
    ingredients: [
      { id: 'dog_baby_husky', count: 2 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_bulldog_champ',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog_boxer', count: 2 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_lab',
    cross: false,
    ingredients: [
      { id: 'dog_corgi', count: 1 },
      { id: 'dog_corgi_baker', count: 2 },
    ],
  },

  // ===== 희귀 조합식 (게임 스펙 기준) =====
  {
    resultId: 'cat_tuxedo_gun',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo', count: 3 },
    ],
  },
  {
    resultId: 'cat_scottish_fisher',
    cross: false,
    ingredients: [
      { id: 'cat_scottish', count: 3 },
    ],
  },
  {
    resultId: 'cat_exotic_boxer',
    cross: false,
    ingredients: [
      { id: 'cat_cheese', count: 3 },
    ],
  },
  {
    resultId: 'cat_rusblue',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo', count: 1 },
      { id: 'cat_cheese', count: 1 },
      { id: 'cat_siamese', count: 1 },
    ],
  },
  {
    resultId: 'cat_bengal',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'dog_sigor_gun',
    cross: false,
    ingredients: [
      { id: 'dog_sigor', count: 3 },
    ],
  },
  {
    resultId: 'dog_corgi_baker',
    cross: false,
    ingredients: [
      { id: 'dog_corgi', count: 3 },
    ],
  },
  {
    resultId: 'dog_bulldog_boxer',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog', count: 3 },
    ],
  },
  {
    resultId: 'dog_baby_husky',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog', count: 1 },
      { id: 'dog_sigor', count: 1 },
      { id: 'dog_poodle', count: 1 },
    ],
  },
  {
    resultId: 'dog_shiba',
    cross: false,
    ingredients: [
      { id: 'dog_sigor', count: 2 },
      { id: 'dog_bulldog', count: 1 },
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
 * 50 G 소환 (내 진영 전용): 일반 75% / 희귀 21% / 영웅 3.5% / 전설 0.5%
 * 영웅·전설 등급은 조커 기물(사바나캣·백구 / 삼색이·골든 리트리버) 가중치 2배
 */
export const SUMMON_RATES = { legendary: 0.005, epic: 0.035, rare: 0.21 }; // 누적이 아닌 등급별 확률
const JOKER_IDS = new Set(['cat_savannah_base', 'dog_baekgu', 'cat_calico_gold', 'dog_golden_retriever']);

export function rollSummonUnitDef(faction = 'dog') {
  const roll = Math.random();
  let grade = 'common';
  if (roll < SUMMON_RATES.legendary) grade = 'legendary';
  else if (roll < SUMMON_RATES.legendary + SUMMON_RATES.epic) grade = 'epic';
  else if (roll < SUMMON_RATES.legendary + SUMMON_RATES.epic + SUMMON_RATES.rare) grade = 'rare';

  const pool = (UNITS_BY_GRADE[grade] || []).filter((u) => u.side === faction);
  const weighted = [];
  for (const u of pool) {
    const w = JOKER_IDS.has(u.id) ? 2 : 1;
    for (let i = 0; i < w; i++) weighted.push(u);
  }
  return weighted[Math.floor(Math.random() * weighted.length)];
}

/**
 * 보스 처치 보상 (10 / 20 / 30웨이브): 등급 확률로 3지선다 (리롤 없음, 중복 없음)
 *  실버 = 내 진영 희귀 / 골드 = 내 진영 영웅 / 프리즘 = 내 진영 전설 + 상대 진영 황금이
 */
export const BOSS_REWARD_RATES = {
  10: { silver: 0.9, gold: 0.09, prism: 0.01 },
  20: { silver: 0.45, gold: 0.45, prism: 0.1 },
  30: { silver: 0.15, gold: 0.55, prism: 0.3 },
};
export const BOSS_REWARD_TIERS = {
  silver: { label: '실버', color: '#cbd5e1' },
  gold: { label: '골드', color: '#facc15' },
  prism: { label: '프리즘', color: '#f0abfc' },
};

export function rollBossReward(wave, myFaction, count = 3) {
  const rates = BOSS_REWARD_RATES[wave] || BOSS_REWARD_RATES[30];
  const roll = Math.random();
  let tier = 'silver';
  if (roll < rates.prism) tier = 'prism';
  else if (roll < rates.prism + rates.gold) tier = 'gold';

  const mine = (grade) => (UNITS_BY_GRADE[grade] || []).filter((u) => u.side === myFaction);
  let pool;
  if (tier === 'silver') pool = mine('rare');
  else if (tier === 'gold') pool = mine('epic');
  else {
    const enemyGold = UNIT_MAP[myFaction === 'cat' ? 'dog_golden_retriever' : 'cat_calico_gold'];
    pool = [...mine('legendary'), enemyGold].filter(Boolean);
  }
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  return { tier, choices: shuffled.slice(0, count) };
}

export function getUnitsByFaction(faction) {
  return UNIT_ROSTER.filter((u) => u.side === faction || u.side === 'both');
}

/**
 * 현재 진영의 조합 도감:
 * - 같은 진영 자체 조합 + 양 진영 공용 조합 + 현재 진영 유닛을 주력으로 쓰는 크로스 합체 레시피 노출
 */
export function getRecipesForFaction(faction) {
  return RECIPES.filter((r) => {
    if (r.factionOnly) return r.factionOnly === faction;
    const res = UNIT_MAP[r.resultId];
    if (res?.side === 'both') return true;
    if (!r.cross) return res?.side === faction;
    return res?.side === faction || r.ingredients.some((ing) => UNIT_MAP[ing.id]?.side === faction);
  });
}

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
