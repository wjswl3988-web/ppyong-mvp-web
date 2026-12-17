/**
 * roster.js — 88종 캐릭터(고양이 44 + 강아지 44) 6등급(일반 7·희귀 9·영웅 10·전설 10·신화 7·초월 1 / 진영별) 데이터, 조합식 74종(티어리스트 최종 보드 기준) & 스프라이트 로더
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
    baseDamage: 1100,
    baseInterval: 0.18,
    sellPerUnit: 800,
  },
};

// 유닛별 사거리 배율 (기본 1.0). 근접형은 짧게(대신 피해 보정), 저격·포격·마법형은 길게.
const RANGE_BY_ID = {
  // 근접·격투 (짧은 사거리)
  cat_munchkin: 0.75, dog_dachshund: 0.75, cat_exotic_boxer: 0.75, dog_bulldog_boxer: 0.75,
  cat_exotic_champ: 0.75, dog_bulldog_champ: 0.75, cat_american_curl_wrestler: 0.75, dog_bichon_wrestler: 0.75,
  cat_american_curl_champ: 0.75, dog_bichon_champ: 0.75, cat_cheese_double_champ: 0.8, dog_bulldog_double_champ: 0.8,
  cat_bengal: 0.8, dog_dachshund_jiangshi: 0.8, cat_savannah_base: 0.8, cat_mainecoon_base: 0.8,
  cat_bengal_ninja: 0.85, cat_nero_wukong: 0.85, dog_sapsal_hwarang: 0.85, cat_savannah_aztec: 0.9, dog_shiba_samurai: 0.85,
  // 사격·저격·탐정
  cat_tuxedo_gun: 1.3, dog_sigor_gun: 1.3, cat_tuxedo_007: 1.6, dog_sigor_sheriff: 1.4,
  cat_abyssinian: 1.3, dog_bloodhound: 1.3, dog_doberman_yakuza: 1.3, dog_collie_mecha: 1.5,
  dog_doberman_base: 1.4, cat_mainecoon_cannon: 1.5, dog_baekgu: 1.25, cat_vampire_tuxedo: 1.3, dog_yeomra_mastiff: 1.3,
  // 마법·지원
  cat_rusblue: 1.2, cat_rusblue_ice: 1.25, cat_sphynx_shaman: 1.25, cat_persian_scholar: 1.2, cat_persian_allnighter: 1.25,
  dog_pomeranian_student: 1.2, dog_pomeranian_allnighter: 1.25, dog_collie_lab: 1.25, dog_husky_base: 1.2,
  cat_rusblue_empress: 1.35, dog_husky_viking: 1.3, cat_sphynx_pharaoh: 1.4, cat_cornish_rex: 1.3, cat_gumiho_angora: 1.25,
  cat_sphynx_sun_pharaoh: 1.35, dog_collie_golden_mecha: 1.4, cat_zeus_maine: 1.3, dog_thor_husky: 1.3,
  cat_nezha_bengal: 1.2, dog_anubis_doberman: 1.3, cat_white_thorn: 1.2,
  // 초월
  cat_nyangachi: 1.5, dog_gaeyachi: 1.5,
};
export function rangeLabel(m) {
  return m >= 1.4 ? '매우 넓음' : m >= 1.15 ? '넓음' : m >= 0.95 ? '보통' : '좁음 (근접)';
}

function def(id, name, grade, side, skillDesc, extra = {}) {
  const g = GRADES[grade];
  const rm = extra.rangeMult ?? RANGE_BY_ID[id] ?? 1.0;
  // 근접형은 짧은 사거리 보상으로 피해 +15%
  const dmgBase = extra.damage ?? g.baseDamage;
  return {
    id,
    name,
    grade,
    side, // 'cat' | 'dog'
    skillDesc,
    spritePath: `./assets/units/${id}.png`,
    maxStack: g.maxStack,
    damage: rm < 0.95 ? Math.round(dmgBase * 1.15) : dmgBase,
    fireInterval: extra.fireInterval ?? g.baseInterval,
    isGoldSupporter: Boolean(extra.isGoldSupporter),
    isLevitating: Boolean(extra.isLevitating),
    ...extra,
    rangeMult: rm,
    damage: rm < 0.95 ? Math.round(dmgBase * 1.15) : dmgBase,
  };
}

const PENDING = '고유 스킬 준비 중 (등급 기본 공격)';

export const UNIT_ROSTER = [
  // ===== 🐱 냥아치 파 (44종) =====
  // 일반 (7종)
  def('cat_tuxedo', '턱시도', 'common', 'cat', '깔끔한 단일공격'),
  def('cat_cheese', '치즈냥이', 'common', 'cat', '묵직한 단일공격 (피해 ↑, 조금 느림)', { damage: 32, fireInterval: 0.80 }),
  def('cat_munchkin', '먼치킨', 'common', 'cat', '짧은 보폭으로 빠른 단일공격', { fireInterval: 0.46, damage: 18 }),
  def('cat_scottish', '스코티시폴드', 'common', 'cat', '좁은 범위공격'),
  def('cat_persian', '페르시안', 'common', 'cat', '차분한 단일공격'),
  def('cat_siamese', '샴 고양이', 'common', 'cat', '날카로운 단일공격'),
  def('cat_american_curl', '아메리칸 컬', 'common', 'cat', '단단한 단일공격'),

  // 희귀 (9종)
  def('cat_tuxedo_gun', '턱시도(007 보급 생선총)', 'rare', 'cat', '단일공격', { damage: 48 }),
  def('cat_scottish_fisher', '스코티시(낚시꾼·골드)', 'rare', 'cat', '좁은 범위공격 + 소량 재화 수급', { damage: 28 }),
  def('cat_exotic_boxer', '엑조틱(복서)', 'rare', 'cat', '묵직한 단일공격', { damage: 62, fireInterval: 0.70 }),
  def('cat_bengal', '벵갈', 'rare', 'cat', '빠른 단일공격', { damage: 36, fireInterval: 0.44 }),
  def('cat_rusblue', '러시안블루', 'rare', 'cat', '단일공격 + 이속 감소'),
  def('cat_siamese_cleaner', '샴 고양이(해적 청소부)', 'rare', 'cat', '좁은 범위공격'),
  def('cat_american_curl_wrestler', '아메리칸 컬(레슬러)', 'rare', 'cat', '좁은 범위공격'),
  def('cat_persian_scholar', '페르시안(안경 모범생)', 'rare', 'cat', '단일공격 + 마깎(받는 피해 증가)'),
  def('cat_cheese_mafia', '치즈냥이(마피아 갱스터)', 'rare', 'cat', '단일공격 + 방깎'),

  // 영웅 (10종)
  def('cat_tuxedo_007', '턱시도(007 비밀요원·신규)', 'epic', 'cat', '4발마다 보스 최대 체력 15% 저격 + 체력 20% 이하 즉사', { damage: 90, fireInterval: 0.46 }),
  def('cat_mainecoon_base', '메인쿤(기본)', 'epic', 'cat', '거구 어깨빵으로 전방 넉백 및 15% 확률 기절', { damage: 88 }),
  def('cat_rusblue_ice', '러시안블루(얼음 마법사)', 'epic', 'cat', '범위 이속 -35%, 4회 피격 시 1.5초 완전 빙결'),
  def('cat_exotic_champ', '엑조틱(챔피언 복서)', 'epic', 'cat', '22% 확률로 주변 좁은 범위 1.2초 광역 기절', { damage: 86 }),
  def('cat_sphynx_shaman', '스핑크스(이집트 주술사)', 'epic', 'cat', '범위 내 적 방어력 -20 및 모래바람 도트 피해'),
  def('cat_savannah_base', '사바나캣(기본)', 'epic', 'cat', '지그재그 할퀴기로 중첩 출혈 부여', { fireInterval: 0.44 }),
  def('cat_american_curl_champ', '아메리칸 컬(챔피언 레슬러)', 'epic', 'cat', '범위공격 + 스턴'),
  def('cat_scottish_angler', '스코티시(베테랑 낚시꾼)', 'epic', 'cat', '3종 랜덤 뽑기 — 황금 잉어(골드)·싱싱한 생선(주변 공속)·장화/깡통(범위공격)'),
  def('cat_siamese_captain', '샴 고양이(해적 선장)', 'epic', 'cat', '범위공격 + 이속 감소'),
  def('cat_persian_allnighter', '페르시안(밤샘 대학생)', 'epic', 'cat', '단일공격 + 마깎'),

  // 전설 (10종)
  def('cat_cheese_double_champ', '치즈냥이(무패의 태그팀 챔피언)', 'legendary', 'cat', '원투 어퍼컷(4타마다 1.5초 확정 광역 기절+충격파) / 보스 타격 시 최대체력 8% 고정피해 + 3초 받피증 +15%', { damage: 215, fireInterval: 0.36 }),
  def('cat_bengal_ninja', '벵갈(그림자 닌자)', 'legendary', 'cat', '범위공격 + 강방깎 + 지속 피해'),
  def('cat_rusblue_empress', '러시안블루(설원의 냉기 여제)', 'legendary', 'cat', '공중 부양 · 얼음 폭풍 광역 둔화 + 3초마다 광역 빙결(1.5초)', { damage: 185, fireInterval: 0.42, isLevitating: true }),
  def('cat_mainecoon_cannon', '메인쿤(붕어빵 대포)', 'legendary', 'cat', '착탄 대형 폭발(AoE) + 1.5초 광역 기절 및 강넉백', { damage: 240, fireInterval: 0.40 }),
  def('cat_savannah_aztec', '사바나캣(아즈텍 전사)', 'legendary', 'cat', '체력 비례 추가 피해 + 관통 황금 투창 + 처치 10마리당 공격력 +1% 영구 증가', { damage: 235, fireInterval: 0.38 }),
  def('cat_sphynx_pharaoh', '스핑크스(파라오 대주술사)', 'legendary', 'cat', '6마리 연쇄 황금 번개 + 피격 적 방어력 -45 감소', { damage: 240, fireInterval: 0.40 }),
  def('cat_cornish_rex', '코니시 렉스(UFO 외계인 침략자)', 'legendary', 'cat', '넓은 범위공격 + 강마깎'),
  def('cat_abyssinian', '아비시니안(천재 소년탐정)', 'legendary', 'cat', '단일공격 + 강방깎 + 처형 보조'),
  def('cat_gumiho_angora', '터키시 앙고라(구미호)', 'legendary', 'cat', '넓은 범위공격 + 이속 감소'),
  def('cat_calico_gold', '삼색이(황금 복고양이)', 'legendary', 'cat', '넓은 범위공격 + 3종 가챠 (대박: 다량 골드 / 중박: 다단히트·짧은 스턴 / 소박: 소량 골드·아군 버프)'),

  // 신화 (7종)
  def('cat_white_thorn', '화이트(가시 왕관)', 'mythic', 'cat', '넓은 범위공격 + 강방깎 + 지속 피해'),
  def('cat_nero_wukong', '검은고양이 네로(제천대성)', 'mythic', 'cat', '빠른 다단 공격 + 스턴 + 주변 아군 공속 버프'),
  def('cat_sphynx_sun_pharaoh', '스핑크스(태양신 파라오)', 'mythic', 'cat', '넓은 범위공격 + 강마깎 + 이속 감소'),
  def('cat_zeus_maine', '메인쿤(번개의 제우스)', 'mythic', 'cat', '넓은 범위공격 + 스턴 + 체력 비례 딜'),
  def('cat_nezha_bengal', '벵갈(불의 나타)', 'mythic', 'cat', '묵직한 범위공격 + 스턴 + 주변 아군 공격력 버프'),
  def('cat_dokkaebi_scottish', '스코티시 폴드(붉은 도깨비)', 'mythic', 'cat', '묵직한 범위공격 + 스턴 + 재화 수급'),
  def('cat_vampire_tuxedo', '턱시도(흡혈귀 백작)', 'mythic', 'cat', '단일공격 + 지속 피해 + 체력 비례 딜/처형 보조'),

  // 초월 (1종)
  def('cat_nyangachi', '냥아치(P1)', 'transcendent', 'cat', '초월 필살: 광역 대폭발 + 적 방어력 대폭 감소'),

  // ===== 🐶 개야치 파 (44종) =====
  // 일반 (7종)
  def('dog_sigor', '시고르자브종', 'common', 'dog', '거친 단일공격'),
  def('dog_dachshund', '닥스훈트', 'common', 'dog', '낮은 자세로 빠른 단일공격', { fireInterval: 0.50, damage: 20 }),
  def('dog_bulldog', '프렌치불독', 'common', 'dog', '묵직한 단일공격 (피해 ↑, 조금 느림)', { damage: 32, fireInterval: 0.80 }),
  def('dog_corgi', '웰시코기', 'common', 'dog', '좁은 범위공격'),
  def('dog_pomeranian', '포메라니안', 'common', 'dog', '앙칼진 단일공격'),
  def('dog_bichon', '비숑(기본)', 'common', 'dog', '좁은 범위공격'),
  def('dog_poodle', '푸들', 'common', 'dog', '경쾌한 단일공격'),

  // 희귀 (9종)
  def('dog_sigor_gun', '시고르자브종(서부 낡은 뼈총)', 'rare', 'dog', '단일공격', { damage: 46, fireInterval: 0.52 }),
  def('dog_corgi_baker', '웰시코기(제빵사·골드)', 'rare', 'dog', '좁은 범위공격 + 소량 재화 수급', { damage: 28 }),
  def('dog_bulldog_boxer', '프렌치불독(복서)', 'rare', 'dog', '묵직한 단일공격', { damage: 62, fireInterval: 0.70 }),
  def('dog_baby_husky', '아기 허스키', 'rare', 'dog', '단일공격 + 이속 감소'),
  def('dog_shiba', '시바견', 'rare', 'dog', '단일공격 + 방깎'),
  def('dog_poodle_pirate', '푸들(꼬마 해적)', 'rare', 'dog', '좁은 범위공격'),
  def('dog_bichon_wrestler', '비숑(레슬러)', 'rare', 'dog', '좁은 범위공격'),
  def('dog_pomeranian_student', '포메라니안(책가방 학생)', 'rare', 'dog', '단일공격 + 마깎(받는 피해 증가)'),
  def('dog_dachshund_jiangshi', '닥스훈트(강시)', 'rare', 'dog', '빠른 단일공격', { damage: 36, fireInterval: 0.44 }),

  // 영웅 (10종)
  def('dog_sigor_sheriff', '시고르자브종(서부 보안관·신규)', 'epic', 'dog', '7연쇄 초고속 도탄 + 보스 현상수배(받는 피해 +30%, 처치 시 +50G)', { damage: 90, fireInterval: 0.44 }),
  def('dog_bulldog_champ', '프렌치불독(챔피언 복서)', 'epic', 'dog', '대지 분쇄 스매시로 주변 1.3초 광역 기절 및 넉백', { damage: 86 }),
  def('dog_baekgu', '진돗개(백구)', 'epic', 'dog', '순간 일섬, 방어력 무시 고정 피해', { damage: 84 }),
  def('dog_husky_base', '진화 허스키(기본)', 'epic', 'dog', '둔화된 적 타격 시 피해 +40% 및 20% 확률 빙결', { damage: 84 }),
  def('dog_collie_lab', '보더콜리(공대생 체크남방)', 'epic', 'dog', '산성 플라스크 투척, 범위 내 방어력 -22 및 이속 -15%'),
  def('dog_doberman_base', '도베르만(기본)', 'epic', 'dog', '바주카포 닥스훈트 로켓 발사, 착탄 소형 폭발 및 미세 넉백', { damage: 90 }),
  def('dog_bichon_champ', '비숑(챔피언 레슬러)', 'epic', 'dog', '범위공격 + 스턴'),
  def('dog_corgi_baker_master', '웰시코기(황금 제빵 장인)', 'epic', 'dog', '3종 랜덤 뽑기 — 황금빵(골드)·그냥 빵(주변 공속)·탄빵(범위공격)'),
  def('dog_poodle_captain', '푸들(애꾸눈 선장)', 'epic', 'dog', '범위공격 + 이속 감소'),
  def('dog_pomeranian_allnighter', '포메라니안(아이스커피 대학생)', 'epic', 'dog', '단일공격 + 마깎'),

  // 전설 (10종)
  def('dog_bulldog_double_champ', '프렌치불독(무패의 태그팀 챔피언)', 'legendary', 'dog', '원투 어퍼컷(4타마다 1.5초 확정 광역 기절+충격파) / 보스 타격 시 최대체력 8% 고정피해 + 3초 받피증 +15%', { damage: 215, fireInterval: 0.36 }),
  def('dog_shiba_samurai', '시바견(방랑 사무라이)', 'legendary', 'dog', '묵직한 단일공격 + 체력 비례 딜'),
  def('dog_husky_viking', '허스키(얼음 바이킹)', 'legendary', 'dog', '부채꼴 광역 빙결 파동(1.5초) + 빙결 대상 폭딜', { damage: 205, fireInterval: 0.40 }),
  def('dog_doberman_yakuza', '도베르만(야쿠자 이레즈미)', 'legendary', 'dog', '기관단총 3점사 + 처치 10마리당 공속 +1% 영구 증가', { damage: 235, fireInterval: 0.40 }),
  def('dog_baekgu_general', '백구(조선 대장군)', 'legendary', 'dog', '일월 참격(전맵 관통 황금 검기·방깎 -50 영구·보스 최대체력 15% 고정피해) + 대장군의 위엄(개야치 공속 +25%, 치피 +30%)', { damage: 245, fireInterval: 0.34, rangeMult: 4.5 }),
  def('dog_collie_mecha', '보더콜리(레드&골드 메카)', 'legendary', 'dog', '유도 미사일 폭격 + 관통 레이저(방어력 50% 무시)', { damage: 245, fireInterval: 0.38 }),
  def('dog_dalmatian', '달마시안(불도저 소방관)', 'legendary', 'dog', '넓은 범위공격 + 강마깎'),
  def('dog_bloodhound', '블러드하운드(명탐정 셜록)', 'legendary', 'dog', '단일공격 + 강방깎 + 처형 보조'),
  def('dog_werewolf_shepherd', '저먼 셰퍼드(달밤의 늑대인간)', 'legendary', 'dog', '넓은 범위공격 + 강방깎'),
  def('dog_golden_retriever', '골든 리트리버(황금 거물)', 'legendary', 'dog', '넓은 범위공격 + 3종 가챠 (대박: 다량 골드 / 중박: 다단히트·짧은 스턴 / 소박: 소량 골드·아군 버프)'),

  // 신화 (7종)
  def('dog_hades_rottweiler', '로트와일러(지옥의 군주)', 'mythic', 'dog', '넓은 범위공격 + 강방깎 + 지속 피해'),
  def('dog_sapsal_hwarang', '삽살개(신라 화랑·초월)', 'mythic', 'dog', '빠른 다단 공격 + 스턴 + 주변 아군 공속 버프'),
  def('dog_collie_golden_mecha', '보더콜리(골든 메카)', 'mythic', 'dog', '넓은 범위공격 + 강마깎 + 이속 감소'),
  def('dog_thor_husky', '허스키(천둥의 토르)', 'mythic', 'dog', '묵직한 범위공격 + 스턴 + 주변 아군 공격력 버프'),
  def('dog_anubis_doberman', '도베르만(사막의 아누비스)', 'mythic', 'dog', '넓은 범위공격 + 스턴 + 체력 비례 딜'),
  def('dog_dokkaebi_corgi', '웰시코기(도깨비 방망이)', 'mythic', 'dog', '묵직한 범위공격 + 스턴 + 재화 수급'),
  def('dog_yeomra_mastiff', '티베탄 마스티프(염라대왕)', 'mythic', 'dog', '단일공격 + 지속 피해 + 체력 비례 딜/처형 보조'),

  // 초월 (1종)
  def('dog_gaeyachi', '개야치(P2)', 'transcendent', 'dog', '초월 필살: 광역 대폭발 + 약점 표식(받는 피해 +20%) + 감속'),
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

  // ===== 초월 조합식 (티어리스트 최종 보드) =====
  {
    resultId: 'cat_nyangachi',
    cross: false,
    ingredients: [
      { id: 'cat_white_thorn', count: 1 },
      { id: 'cat_nero_wukong', count: 1 },
      { id: 'cat_calico_gold', count: 1 },
    ],
  },
  {
    resultId: 'dog_gaeyachi',
    cross: false,
    ingredients: [
      { id: 'dog_hades_rottweiler', count: 1 },
      { id: 'dog_sapsal_hwarang', count: 1 },
      { id: 'dog_golden_retriever', count: 1 },
    ],
  },

  // ===== 신화 조합식 (티어리스트 최종 보드) =====
  {
    resultId: 'cat_white_thorn',
    cross: false,
    ingredients: [
      { id: 'cat_gumiho_angora', count: 1 },
      { id: 'cat_sphynx_pharaoh', count: 1 },
      { id: 'cat_sphynx_shaman', count: 1 },
    ],
  },
  {
    resultId: 'cat_nero_wukong',
    cross: false,
    ingredients: [
      { id: 'cat_cheese_double_champ', count: 1 },
      { id: 'cat_bengal_ninja', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_sphynx_sun_pharaoh',
    cross: false,
    ingredients: [
      { id: 'cat_sphynx_pharaoh', count: 1 },
      { id: 'cat_calico_gold', count: 1 },
      { id: 'cat_persian_scholar', count: 1 },
    ],
  },
  {
    resultId: 'cat_zeus_maine',
    cross: false,
    ingredients: [
      { id: 'cat_mainecoon_cannon', count: 1 },
      { id: 'cat_cornish_rex', count: 1 },
      { id: 'cat_mainecoon_base', count: 1 },
    ],
  },
  {
    resultId: 'cat_nezha_bengal',
    cross: false,
    ingredients: [
      { id: 'cat_bengal_ninja', count: 1 },
      { id: 'cat_savannah_aztec', count: 1 },
      { id: 'cat_bengal', count: 1 },
    ],
  },
  {
    resultId: 'cat_dokkaebi_scottish',
    cross: false,
    ingredients: [
      { id: 'cat_savannah_aztec', count: 1 },
      { id: 'cat_cheese_double_champ', count: 1 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'cat_vampire_tuxedo',
    cross: false,
    ingredients: [
      { id: 'cat_abyssinian', count: 1 },
      { id: 'cat_rusblue_empress', count: 1 },
      { id: 'cat_tuxedo_007', count: 1 },
    ],
  },
  {
    resultId: 'dog_hades_rottweiler',
    cross: false,
    ingredients: [
      { id: 'dog_werewolf_shepherd', count: 1 },
      { id: 'dog_doberman_yakuza', count: 1 },
      { id: 'dog_doberman_base', count: 1 },
    ],
  },
  {
    resultId: 'dog_sapsal_hwarang',
    cross: false,
    ingredients: [
      { id: 'dog_baekgu_general', count: 1 },
      { id: 'dog_shiba_samurai', count: 1 },
      { id: 'dog_baekgu', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_golden_mecha',
    cross: false,
    ingredients: [
      { id: 'dog_collie_mecha', count: 1 },
      { id: 'dog_golden_retriever', count: 1 },
      { id: 'dog_collie_lab', count: 1 },
    ],
  },
  {
    resultId: 'dog_thor_husky',
    cross: false,
    ingredients: [
      { id: 'dog_husky_viking', count: 1 },
      { id: 'dog_bulldog_double_champ', count: 1 },
      { id: 'dog_husky_base', count: 1 },
    ],
  },
  {
    resultId: 'dog_anubis_doberman',
    cross: false,
    ingredients: [
      { id: 'dog_doberman_yakuza', count: 1 },
      { id: 'dog_bloodhound', count: 1 },
      { id: 'dog_dachshund_jiangshi', count: 1 },
    ],
  },
  {
    resultId: 'dog_dokkaebi_corgi',
    cross: false,
    ingredients: [
      { id: 'dog_golden_retriever', count: 1 },
      { id: 'dog_dalmatian', count: 1 },
      { id: 'dog_corgi_baker_master', count: 1 },
    ],
  },
  {
    resultId: 'dog_yeomra_mastiff',
    cross: false,
    ingredients: [
      { id: 'dog_baekgu_general', count: 1 },
      { id: 'dog_werewolf_shepherd', count: 1 },
      { id: 'dog_dachshund_jiangshi', count: 1 },
    ],
  },

  // ===== 전설 조합식 (티어리스트 최종 보드) =====
  {
    resultId: 'cat_cheese_double_champ',
    cross: false,
    ingredients: [
      { id: 'cat_exotic_champ', count: 1 },
      { id: 'cat_american_curl_champ', count: 1 },
    ],
  },
  {
    resultId: 'cat_bengal_ninja',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_007', count: 1 },
      { id: 'cat_bengal', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_rusblue_empress',
    cross: false,
    ingredients: [
      { id: 'cat_rusblue_ice', count: 2 },
      { id: 'cat_rusblue', count: 1 },
    ],
  },
  {
    resultId: 'cat_mainecoon_cannon',
    cross: false,
    ingredients: [
      { id: 'cat_mainecoon_base', count: 1 },
      { id: 'cat_scottish_angler', count: 1 },
    ],
  },
  {
    resultId: 'cat_savannah_aztec',
    cross: false,
    ingredients: [
      { id: 'cat_savannah_base', count: 1 },
      { id: 'cat_siamese_captain', count: 1 },
    ],
  },
  {
    resultId: 'cat_sphynx_pharaoh',
    cross: false,
    ingredients: [
      { id: 'cat_sphynx_shaman', count: 2 },
      { id: 'cat_cheese_mafia', count: 1 },
    ],
  },
  {
    resultId: 'cat_cornish_rex',
    cross: false,
    ingredients: [
      { id: 'cat_persian_allnighter', count: 1 },
      { id: 'cat_tuxedo_gun', count: 1 },
      { id: 'cat_munchkin', count: 1 },
    ],
  },
  {
    resultId: 'cat_abyssinian',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_007', count: 1 },
      { id: 'cat_persian_allnighter', count: 1 },
    ],
  },
  {
    resultId: 'cat_gumiho_angora',
    cross: false,
    ingredients: [
      { id: 'cat_sphynx_shaman', count: 1 },
      { id: 'cat_rusblue_ice', count: 1 },
    ],
  },
  {
    resultId: 'cat_calico_gold',
    cross: false,
    ingredients: [
      { id: 'cat_scottish_angler', count: 1 },
      { id: 'cat_scottish_fisher', count: 1 },
      { id: 'cat_cheese_mafia', count: 1 },
    ],
  },
  {
    resultId: 'dog_bulldog_double_champ',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog_champ', count: 1 },
      { id: 'dog_bichon_champ', count: 1 },
    ],
  },
  {
    resultId: 'dog_shiba_samurai',
    cross: false,
    ingredients: [
      { id: 'dog_baekgu', count: 1 },
      { id: 'dog_shiba', count: 1 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
  {
    resultId: 'dog_husky_viking',
    cross: false,
    ingredients: [
      { id: 'dog_husky_base', count: 1 },
      { id: 'dog_poodle_captain', count: 1 },
    ],
  },
  {
    resultId: 'dog_doberman_yakuza',
    cross: false,
    ingredients: [
      { id: 'dog_doberman_base', count: 1 },
      { id: 'dog_sigor_sheriff', count: 1 },
    ],
  },
  {
    resultId: 'dog_baekgu_general',
    cross: false,
    ingredients: [
      { id: 'dog_baekgu', count: 2 },
      { id: 'dog_shiba', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_mecha',
    cross: false,
    ingredients: [
      { id: 'dog_collie_lab', count: 1 },
      { id: 'dog_corgi_baker_master', count: 1 },
    ],
  },
  {
    resultId: 'dog_dalmatian',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_sheriff', count: 1 },
      { id: 'dog_bulldog_champ', count: 1 },
    ],
  },
  {
    resultId: 'dog_bloodhound',
    cross: false,
    ingredients: [
      { id: 'dog_collie_lab', count: 1 },
      { id: 'dog_pomeranian_allnighter', count: 1 },
    ],
  },
  {
    resultId: 'dog_werewolf_shepherd',
    cross: false,
    ingredients: [
      { id: 'dog_doberman_base', count: 1 },
      { id: 'dog_dachshund_jiangshi', count: 1 },
      { id: 'dog_baby_husky', count: 1 },
    ],
  },
  {
    resultId: 'dog_golden_retriever',
    cross: false,
    ingredients: [
      { id: 'dog_corgi_baker_master', count: 1 },
      { id: 'dog_corgi_baker', count: 1 },
      { id: 'dog_pomeranian_allnighter', count: 1 },
    ],
  },

  // ===== 영웅 조합식 (티어리스트 최종 보드) =====
  {
    resultId: 'cat_tuxedo_007',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo_gun', count: 1 },
      { id: 'cat_cheese_mafia', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_mainecoon_base',
    cross: false,
    ingredients: [
      { id: 'cat_bengal', count: 1 },
      { id: 'cat_american_curl_wrestler', count: 1 },
      { id: 'cat_munchkin', count: 1 },
    ],
  },
  {
    resultId: 'cat_rusblue_ice',
    cross: false,
    ingredients: [
      { id: 'cat_rusblue', count: 2 },
      { id: 'cat_persian_scholar', count: 1 },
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
      { id: 'cat_persian_scholar', count: 1 },
      { id: 'cat_cheese_mafia', count: 1 },
      { id: 'cat_siamese', count: 1 },
    ],
  },
  {
    resultId: 'cat_savannah_base',
    cross: false,
    ingredients: [
      { id: 'cat_bengal', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_american_curl_champ',
    cross: false,
    ingredients: [
      { id: 'cat_american_curl_wrestler', count: 2 },
      { id: 'cat_american_curl', count: 1 },
    ],
  },
  {
    resultId: 'cat_scottish_angler',
    cross: false,
    ingredients: [
      { id: 'cat_scottish_fisher', count: 2 },
      { id: 'cat_scottish', count: 1 },
    ],
  },
  {
    resultId: 'cat_siamese_captain',
    cross: false,
    ingredients: [
      { id: 'cat_siamese_cleaner', count: 2 },
      { id: 'cat_scottish_fisher', count: 1 },
    ],
  },
  {
    resultId: 'cat_persian_allnighter',
    cross: false,
    ingredients: [
      { id: 'cat_persian_scholar', count: 2 },
      { id: 'cat_persian', count: 1 },
    ],
  },
  {
    resultId: 'dog_sigor_sheriff',
    cross: false,
    ingredients: [
      { id: 'dog_sigor_gun', count: 1 },
      { id: 'dog_poodle_pirate', count: 1 },
      { id: 'dog_sigor', count: 1 },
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
    resultId: 'dog_baekgu',
    cross: false,
    ingredients: [
      { id: 'dog_shiba', count: 2 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
  {
    resultId: 'dog_husky_base',
    cross: false,
    ingredients: [
      { id: 'dog_baby_husky', count: 2 },
      { id: 'dog_corgi', count: 1 },
    ],
  },
  {
    resultId: 'dog_collie_lab',
    cross: false,
    ingredients: [
      { id: 'dog_pomeranian_student', count: 1 },
      { id: 'dog_shiba', count: 1 },
      { id: 'dog_bichon', count: 1 },
    ],
  },
  {
    resultId: 'dog_doberman_base',
    cross: false,
    ingredients: [
      { id: 'dog_dachshund_jiangshi', count: 1 },
      { id: 'dog_bulldog_boxer', count: 1 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_bichon_champ',
    cross: false,
    ingredients: [
      { id: 'dog_bichon_wrestler', count: 2 },
      { id: 'dog_bichon', count: 1 },
    ],
  },
  {
    resultId: 'dog_corgi_baker_master',
    cross: false,
    ingredients: [
      { id: 'dog_corgi_baker', count: 2 },
      { id: 'dog_corgi', count: 1 },
    ],
  },
  {
    resultId: 'dog_poodle_captain',
    cross: false,
    ingredients: [
      { id: 'dog_poodle_pirate', count: 2 },
      { id: 'dog_corgi_baker', count: 1 },
    ],
  },
  {
    resultId: 'dog_pomeranian_allnighter',
    cross: false,
    ingredients: [
      { id: 'dog_pomeranian_student', count: 2 },
      { id: 'dog_pomeranian', count: 1 },
    ],
  },

  // ===== 희귀 조합식 (티어리스트 최종 보드) =====
  {
    resultId: 'cat_tuxedo_gun',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_scottish_fisher',
    cross: false,
    ingredients: [
      { id: 'cat_scottish', count: 2 },
      { id: 'cat_munchkin', count: 1 },
    ],
  },
  {
    resultId: 'cat_exotic_boxer',
    cross: false,
    ingredients: [
      { id: 'cat_cheese', count: 2 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_bengal',
    cross: false,
    ingredients: [
      { id: 'cat_cheese', count: 1 },
      { id: 'cat_tuxedo', count: 1 },
      { id: 'cat_american_curl', count: 1 },
    ],
  },
  {
    resultId: 'cat_rusblue',
    cross: false,
    ingredients: [
      { id: 'cat_tuxedo', count: 1 },
      { id: 'cat_siamese', count: 1 },
      { id: 'cat_american_curl', count: 1 },
    ],
  },
  {
    resultId: 'cat_siamese_cleaner',
    cross: false,
    ingredients: [
      { id: 'cat_siamese', count: 2 },
      { id: 'cat_tuxedo', count: 1 },
    ],
  },
  {
    resultId: 'cat_american_curl_wrestler',
    cross: false,
    ingredients: [
      { id: 'cat_american_curl', count: 2 },
      { id: 'cat_cheese', count: 1 },
    ],
  },
  {
    resultId: 'cat_persian_scholar',
    cross: false,
    ingredients: [
      { id: 'cat_persian', count: 2 },
      { id: 'cat_munchkin', count: 1 },
    ],
  },
  {
    resultId: 'cat_cheese_mafia',
    cross: false,
    ingredients: [
      { id: 'cat_munchkin', count: 3 },
    ],
  },
  {
    resultId: 'dog_sigor_gun',
    cross: false,
    ingredients: [
      { id: 'dog_sigor', count: 2 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_corgi_baker',
    cross: false,
    ingredients: [
      { id: 'dog_corgi', count: 2 },
      { id: 'dog_dachshund', count: 1 },
    ],
  },
  {
    resultId: 'dog_bulldog_boxer',
    cross: false,
    ingredients: [
      { id: 'dog_bulldog', count: 2 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
  {
    resultId: 'dog_baby_husky',
    cross: false,
    ingredients: [
      { id: 'dog_sigor', count: 1 },
      { id: 'dog_bichon', count: 1 },
      { id: 'dog_poodle', count: 1 },
    ],
  },
  {
    resultId: 'dog_shiba',
    cross: false,
    ingredients: [
      { id: 'dog_bichon', count: 1 },
      { id: 'dog_sigor', count: 1 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_poodle_pirate',
    cross: false,
    ingredients: [
      { id: 'dog_poodle', count: 2 },
      { id: 'dog_sigor', count: 1 },
    ],
  },
  {
    resultId: 'dog_bichon_wrestler',
    cross: false,
    ingredients: [
      { id: 'dog_bichon', count: 2 },
      { id: 'dog_bulldog', count: 1 },
    ],
  },
  {
    resultId: 'dog_pomeranian_student',
    cross: false,
    ingredients: [
      { id: 'dog_pomeranian', count: 2 },
      { id: 'dog_dachshund', count: 1 },
    ],
  },
  {
    resultId: 'dog_dachshund_jiangshi',
    cross: false,
    ingredients: [
      { id: 'dog_dachshund', count: 3 },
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

// 웨이브 잠금: 영웅은 5웨이브부터, 전설은 10웨이브(첫 보스)부터 뽑기에서 나옴. 잠긴 등급 확률은 희귀/일반으로 흘러감
export const SUMMON_UNLOCK_WAVE = { epic: 5, legendary: 10 };

/**
 * 연구소(판 안 골드 강화)
 *  - 등급별 공격력: 레벨당 +10% (최대 Lv10 = ×2.0). 비용 = 등급 기본값 × (1 + 현재레벨 × 0.8)
 *  - 행운(소환 확률): 레벨당 일반 -8%p → 희귀 +4 / 영웅 +3 / 전설 +1 (최대 Lv5)
 */
export const RESEARCH_ATK_PER_LEVEL = 0.15;
export const RESEARCH_MAX_ATK_LEVEL = 10;
export const RESEARCH_GRADES = ['common', 'rare', 'epic', 'legendary', 'mythic'];
export const RESEARCH_ATK_BASE_COST = { common: 80, rare: 120, epic: 200, legendary: 320, mythic: 480, transcendent: 800 };
export const RESEARCH_LUCK_COSTS = [200, 350, 550, 800, 1100]; // Lv0→1 … Lv4→5
export const RESEARCH_MAX_LUCK = RESEARCH_LUCK_COSTS.length;

export function researchAtkCost(grade, level) {
  return Math.round((RESEARCH_ATK_BASE_COST[grade] || 200) * (1 + level * 0.6) / 10) * 10;
}

// 일반 유닛은 3합성 재료이므로, 행운을 아무리 올려도 이 비율 밑으로는 내려가지 않는다
export const COMMON_MIN_RATE = 0.35;

export function getSummonRates(luck = 0) {
  const L = Math.max(0, Math.min(RESEARCH_MAX_LUCK, luck));
  let legendary = SUMMON_RATES.legendary + 0.01 * L;
  let epic = SUMMON_RATES.epic + 0.03 * L;
  let rare = SUMMON_RATES.rare + 0.04 * L;
  let common = 1 - legendary - epic - rare;
  if (common < COMMON_MIN_RATE) {
    // 부족한 만큼을 희귀 이상 비율에서 같은 비례로 덜어내 일반 최소치를 보장
    const hi = legendary + epic + rare;
    const k = (1 - COMMON_MIN_RATE) / hi;
    legendary *= k; epic *= k; rare *= k;
    common = COMMON_MIN_RATE;
  }
  return { legendary, epic, rare, common };
}

export function rollSummonUnitDef(faction = 'dog', wave = 99, luck = 0) {
  const rt = getSummonRates(luck);
  const roll = Math.random();
  let grade = 'common';
  if (roll < rt.legendary) grade = wave >= SUMMON_UNLOCK_WAVE.legendary ? 'legendary' : 'rare';
  else if (roll < rt.legendary + rt.epic) grade = wave >= SUMMON_UNLOCK_WAVE.epic ? 'epic' : 'rare';
  else if (roll < rt.legendary + rt.epic + rt.rare) grade = 'rare';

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
 *  실버 = 내 진영 희귀 / 골드 = 내 진영 영웅 / 프리즘 = 내 진영 전설 (최종 보드에는 크로스 조합이 없어 상대 진영 조커는 제외)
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
    pool = mine('legendary');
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
