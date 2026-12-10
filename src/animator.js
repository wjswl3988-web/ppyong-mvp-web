/**
 * animator.js — 공용 5단계 전투 상태 머신(CombatFSM) + 5프레임 가로 시트 로더
 *
 * 상태 및 프레임 매핑:
 * - IDLE       -> index 0 (1번 프레임: 대기)            : 사거리 × 1.35 밖
 * - ALERT      -> index 1 (2번 프레임: 눈 반짝임/경계)   : 사거리 × 1.35 진입 시 0.15초 재생
 * - LOAD       -> index 2 (3번 프레임: 장전/준비)        : 사거리 내 전투 사이클 시작
 * - AIM        -> index 3 (4번 프레임: 무릎 꿇고 조준)   : 발사 직전 조준
 * - FIRE       -> index 4 (5번 프레임: 발사)             : 진입 순간 투사체 발사!
 * - STAND_DOWN -> index 1 (2번 프레임: 0.10초 경유)      : 사거리 내 적 전멸/이탈 시에만 1번으로 복귀
 *
 * 연속 사격 규칙:
 * - 사거리 내 적이 1마리라도 있으면 절대 0/1번으로 돌아가지 않고 2 -> 3 -> 4 -> 2 만 무한 반복
 * - attackCooldown(공속)에 비례해 2 -> 3 -> 4 전체 길이가 정확히 동기화됨
 */

export const COMBAT_STATE = {
  IDLE: 'IDLE',
  ALERT: 'ALERT',
  LOAD: 'LOAD',
  AIM: 'AIM',
  FIRE: 'FIRE',
  STAND_DOWN: 'STAND_DOWN',
};

const ALERT_DURATION = 0.15;
const STAND_DOWN_DURATION = 0.10;

// 3 -> 4 -> 5 루프 비율 (합계 1.0 = attackCooldown)
const LOAD_RATIO = 0.34;
const AIM_RATIO = 0.36;
const FIRE_RATIO = 0.30;

export class CombatFSM {
  constructor(staggerDelay = 0) {
    this.state = COMBAT_STATE.IDLE;
    this.timer = 0;
    this.staggerDelay = staggerDelay; // 미니 유닛 간 0.12초 시차
    this.pendingStagger = 0;
    this.aimAngle = Math.PI; // 기본 왼쪽 조준
    this.recoil = 0;
  }

  get frameIndex() {
    switch (this.state) {
      case COMBAT_STATE.IDLE:
        return 0;
      case COMBAT_STATE.ALERT:
      case COMBAT_STATE.STAND_DOWN:
        return 1;
      case COMBAT_STATE.LOAD:
        return 2;
      case COMBAT_STATE.AIM:
        return 3;
      case COMBAT_STATE.FIRE:
        return 4;
      default:
        return 0;
    }
  }

  /**
   * @param {number} dt
   * @param {object} ctx { hasEnemyInAlert, targetInAttackRange, attackCooldown }
   * @returns {boolean} 이번 프레임에 정확히 5번(FIRE)에 진입해 발사해야 하면 true
   */
  update(dt, { hasEnemyInAlert, targetInAttackRange, attackCooldown }) {
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 6.5);
    }

    const cycle = Math.max(0.08, attackCooldown);
    const loadDur = cycle * LOAD_RATIO;
    const aimDur = cycle * AIM_RATIO;
    const fireDur = cycle * FIRE_RATIO;

    // 1. 대기 (index 0)
    if (this.state === COMBAT_STATE.IDLE) {
      if (hasEnemyInAlert || targetInAttackRange) {
        this.state = COMBAT_STATE.ALERT;
        this.timer = 0;
        this.pendingStagger = this.staggerDelay;
      }
      return false;
    }

    // 2. 눈 반짝임 / 경계 (index 1, 0.15초)
    if (this.state === COMBAT_STATE.ALERT) {
      this.timer += dt;
      if (this.timer >= ALERT_DURATION) {
        if (targetInAttackRange) {
          if (this.pendingStagger > 0) {
            this.pendingStagger = Math.max(0, this.pendingStagger - dt);
            return false;
          }
          this.state = COMBAT_STATE.LOAD;
          this.timer = 0;
        } else if (!hasEnemyInAlert) {
          this.state = COMBAT_STATE.IDLE;
          this.timer = 0;
        }
      }
      return false;
    }

    // 3. 일어나기 (index 1, 0.10초 -> index 0)
    if (this.state === COMBAT_STATE.STAND_DOWN) {
      if (targetInAttackRange) {
        // 일어나려는 찰나 다시 사거리 진입 시 바로 전투 태세
        this.state = COMBAT_STATE.LOAD;
        this.timer = 0;
        return false;
      }
      this.timer += dt;
      if (this.timer >= STAND_DOWN_DURATION) {
        this.state = COMBAT_STATE.IDLE;
        this.timer = 0;
      }
      return false;
    }

    // ===== 앉은 전투 루프 (LOAD 2 -> AIM 3 -> FIRE 4 -> LOAD 2) =====
    this.timer += dt;

    if (this.state === COMBAT_STATE.LOAD) {
      if (!targetInAttackRange) {
        this.state = COMBAT_STATE.STAND_DOWN;
        this.timer = 0;
        return false;
      }
      if (this.timer >= loadDur) {
        this.timer -= loadDur;
        this.state = COMBAT_STATE.AIM;
      }
      return false;
    }

    if (this.state === COMBAT_STATE.AIM) {
      if (!targetInAttackRange) {
        this.state = COMBAT_STATE.STAND_DOWN;
        this.timer = 0;
        return false;
      }
      if (this.timer >= aimDur) {
        this.timer -= aimDur;
        this.state = COMBAT_STATE.FIRE;
        this.recoil = 1;
        return true; // 5번 프레임(index 4) 도달 순간 정확한 발사 트리거!
      }
      return false;
    }

    if (this.state === COMBAT_STATE.FIRE) {
      if (this.timer >= fireDur) {
        this.timer = 0;
        if (targetInAttackRange) {
          // 사거리 내 적이 살아있는 동안 절대 1/2번으로 복귀하지 않고 3번(장전)으로 직행!
          this.state = COMBAT_STATE.LOAD;
        } else {
          // 사거리 내 모든 적이 처치/이탈 시에만 2번(0.1초) -> 1번(대기)
          this.state = COMBAT_STATE.STAND_DOWN;
        }
      }
      return false;
    }

    return false;
  }
}

/**
 * 공용 5프레임 가로 시트 로더 (`./assets/units/{defId}_5step_sheet.png`)
 * - 파일이 존재하는 캐릭터만 자동 로드하여 5단계 시트 애니메이션 재생
 * - 향후 다른 캐릭터도 `{id}_5step_sheet.png` 파일만 추가하면 즉시 적용
 */
const sheetCache = new Map();

// 현재 실제로 배포된 5스텝 시트 목록 (불필요한 404 네트워크 요청 방지 + 자동 확장 가능)
export const KNOWN_FIVE_STEP_SHEETS = new Set([
  'dog_doberman_yakuza',
  'dog_doberman_base',
]);

export function getUnitFiveStepSheet(defId) {
  if (!KNOWN_FIVE_STEP_SHEETS.has(defId)) return null;
  const cached = sheetCache.get(defId);
  if (cached) return cached.loaded ? cached.img : null;

  const entry = { img: new Image(), loaded: false, failed: false };
  entry.img.onload = () => {
    entry.loaded = true;
  };
  entry.img.onerror = () => {
    entry.failed = true;
  };
  entry.img.src = `./assets/units/${defId}_5step_sheet.png`;
  sheetCache.set(defId, entry);
  return null;
}

// 도베르만 전용 날아가는 닥스훈트 로켓 스프라이트
let dachshundRocketEntry = null;
export function getDachshundRocketSprite() {
  if (dachshundRocketEntry) return dachshundRocketEntry.loaded ? dachshundRocketEntry.img : null;
  dachshundRocketEntry = { img: new Image(), loaded: false };
  dachshundRocketEntry.img.onload = () => {
    dachshundRocketEntry.loaded = true;
  };
  dachshundRocketEntry.img.src = './assets/units/dog_dachshund_fly.png';
  return null;
}

export function preloadFiveStepAssets() {
  for (const id of KNOWN_FIVE_STEP_SHEETS) {
    getUnitFiveStepSheet(id);
  }
  getDachshundRocketSprite();
}

/**
 * 1칸 미니 유닛 삼각형 대형 오프셋 및 스케일 반환
 * - 1마리: 중앙 (0, 0), 100%
 * - 2마리: 좌/우 배치, 78%
 * - 3마리: 삼각형 대형 (상단 1 + 하단 좌/우 2), 72%
 */
export function getFormationLayout(stack, slotSize) {
  if (stack <= 1) {
    return [{ ox: 0, oy: 0, scale: 1.0 }];
  }
  if (stack === 2) {
    const dx = slotSize * 0.21;
    const dy = slotSize * 0.04;
    return [
      { ox: -dx, oy: dy, scale: 0.78 },
      { ox: dx, oy: dy, scale: 0.78 },
    ];
  }
  const dx = slotSize * 0.22;
  return [
    { ox: 0, oy: -slotSize * 0.17, scale: 0.72 },
    { ox: -dx, oy: slotSize * 0.16, scale: 0.72 },
    { ox: dx, oy: slotSize * 0.16, scale: 0.72 },
  ];
}
