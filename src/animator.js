/**
 * animator.js — 공용 5단계 전투 상태 머신(CombatFSM) + 5프레임 가로 시트 로더
 *
 * 개선된 상태 흐름 (정신없는 반복 장전 제거 -> 묵직한 4번 조준 ↔ 5번 발사 고정 연사):
 * - 비전투: 사거리(attackRange) 내 적 없음 -> index 0 (1번: 대기) 정지
 * - 전투 진입 (최초 1회): 사거리 내 적 진입 시
 *     index 1 (2번: 눈 반짝임, 0.10초) -> index 2 (3번: 닥스훈트 장전, 0.18초) -> index 3 (4번: 무릎 꿇고 조준)
 * - 연사 유지 (자세 고정): 사거리 내 적이 1마리라도 남아있는 동안 절대 1·2·3번으로 복귀하지 않음!
 *     평소 index 3 (4번: 조준) 완전 고정 -> 공격 쿨타임 도달 시 발사 + index 4 (5번: 발사, 0.12초) -> 즉시 index 3 복귀
 * - 전투 종료: 사거리 내 모든 적이 처치/이탈 시에만 index 0 (1번: 대기) 복귀
 */

export const COMBAT_STATE = {
  IDLE: 'IDLE',
  ALERT: 'ALERT',
  LOAD: 'LOAD',
  AIM: 'AIM',
  FIRE: 'FIRE',
};

const ALERT_DURATION = 0.10;
const LOAD_DURATION = 0.18;
const FIRE_FLASH_DURATION = 0.12;

export class CombatFSM {
  constructor(staggerDelay = 0) {
    this.state = COMBAT_STATE.IDLE;
    this.timer = 0;
    this.fireCooldown = 0;
    this.staggerDelay = staggerDelay; // 미니 유닛 간 0.12초 시차
    this.pendingStagger = 0;
    this.aimAngle = Math.PI;
    this.recoil = 0;
  }

  get frameIndex() {
    switch (this.state) {
      case COMBAT_STATE.IDLE:
        return 0;
      case COMBAT_STATE.ALERT:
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
   * @param {object} ctx { targetInAttackRange, attackCooldown }
   * @returns {boolean} 이번 프레임에 5번(FIRE)에 진입하며 실제 투사체를 발사해야 하면 true
   */
  update(dt, { targetInAttackRange, attackCooldown }) {
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 6.5);
    }

    const cd = Math.max(0.12, attackCooldown);
    const fireVisDur = Math.min(FIRE_FLASH_DURATION, cd * 0.45);

    // 1. 비전투 대기 (index 0)
    if (this.state === COMBAT_STATE.IDLE) {
      if (targetInAttackRange) {
        this.state = COMBAT_STATE.ALERT;
        this.timer = 0;
        this.pendingStagger = this.staggerDelay;
      }
      return false;
    }

    // 사거리 내 모든 적이 처치되거나 완전히 벗어났을 때만 1번(대기)으로 복귀
    if (!targetInAttackRange) {
      // 발사 중(0.12초)이면 발사 모션만 깔끔하게 마무리하고 대기 복귀
      if (this.state === COMBAT_STATE.FIRE) {
        this.timer += dt;
        if (this.timer >= fireVisDur) {
          this.state = COMBAT_STATE.IDLE;
          this.timer = 0;
          this.fireCooldown = 0;
        }
        return false;
      }
      this.state = COMBAT_STATE.IDLE;
      this.timer = 0;
      this.fireCooldown = 0;
      return false;
    }

    // 2. 최초 진입 1회: 눈 반짝임 (index 1, 0.10초)
    if (this.state === COMBAT_STATE.ALERT) {
      if (this.pendingStagger > 0) {
        this.pendingStagger = Math.max(0, this.pendingStagger - dt);
        return false;
      }
      this.timer += dt;
      if (this.timer >= ALERT_DURATION) {
        this.state = COMBAT_STATE.LOAD;
        this.timer = 0;
      }
      return false;
    }

    // 3. 최초 진입 1회: 닥스훈트 장전 (index 2, 0.18초) -> 이후 절대 1·2·3번 복귀 안 함
    if (this.state === COMBAT_STATE.LOAD) {
      this.timer += dt;
      if (this.timer >= LOAD_DURATION) {
        this.state = COMBAT_STATE.AIM;
        this.timer = 0;
        // 장전 직후 짧은 조준(0.06초) 후 바로 첫 발사
        this.fireCooldown = 0.06;
      }
      return false;
    }

    // 4. 무릎 꿇고 조준 고정 (index 3) -> 쿨타임 차면 5번(발사)
    if (this.state === COMBAT_STATE.AIM) {
      this.fireCooldown -= dt;
      if (this.fireCooldown <= 0) {
        this.state = COMBAT_STATE.FIRE;
        this.timer = 0;
        this.fireCooldown = Math.max(0.04, cd - fireVisDur);
        this.recoil = 1;
        return true; // 5번 프레임(index 4) 도달 순간 투사체 발사!
      }
      return false;
    }

    // 5. 발사 (index 4, 0.12초 출력 후 즉시 4번 조준 복귀)
    if (this.state === COMBAT_STATE.FIRE) {
      this.timer += dt;
      if (this.timer >= fireVisDur) {
        this.state = COMBAT_STATE.AIM;
        this.timer = 0;
      }
      return false;
    }

    return false;
  }
}

/**
 * 공용 5프레임 가로 시트 로더 (`./assets/units/{defId}_5step_sheet.png`)
 */
const sheetCache = new Map();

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
