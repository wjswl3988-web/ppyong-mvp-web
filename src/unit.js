/**
 * Unit & UnitManager — 내부 슬롯 배치 아군 유닛, 개별 증강(최대 3개) 및 6종 증강 전투 로직 모듈
 *
 * 지원 증강 6종:
 * - split3: 투사체(또는 레이저) 3갈래 부채꼴 발사
 * - explosive: 명중 시 광역 폭발 스플래시 데미지
 * - rapid: 공격 속도 2배
 * - laser: 사거리 끝까지 관통하는 굵은 레이저 빔
 * - quake: 주인공 뿅망치 내려찍기 시 이 유닛 주변 추가 충격파 & 넉백
 * - execute: 체력 40% 이하 적에게 3배 치명타 데미지
 */
export const MAX_UNIT_AUGMENTS = 3;

function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

export class Unit {
  constructor(id, { slotId, fireInterval = 0.6, damage = 35 } = {}) {
    this.id = id;
    this.slotId = slotId;
    this.fireInterval = fireInterval;
    this.damage = damage;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;

    // 개별 장착 증강 ID 목록 (최대 3개)
    this.augments = [];

    this.fireCooldown = 0;
    this.aimAngle = 0;
    this.recoil = 0;
  }

  get canEquipAugment() {
    return this.augments.length < MAX_UNIT_AUGMENTS;
  }

  get isAce() {
    return this.augments.length >= MAX_UNIT_AUGMENTS;
  }

  countAugment(augId) {
    let n = 0;
    for (let i = 0; i < this.augments.length; i++) {
      if (this.augments[i] === augId) n++;
    }
    return n;
  }

  hasAugment(augId) {
    return this.augments.includes(augId);
  }

  addAugment(augId) {
    if (!this.canEquipAugment) return false;
    this.augments.push(augId);
    return true;
  }

  get currentFireInterval() {
    const rapidStacks = this.countAugment('rapid');
    const rapidMult = Math.pow(2, rapidStacks); // 초고속 연사: 1개당 공속 2배
    const odMult = this.isOverdrive ? this.overdriveSpeedMultiplier : 1;
    return Math.max(0.08, this.fireInterval / (rapidMult * odMult));
  }

  findTarget(slot, range, enemies, track) {
    let bestTarget = null;
    let bestDistance = -Infinity;
    const rangeSq = range * range;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.isDead) continue;

      const pt = track.getPointAtDistance(enemy.distance);
      const dx = pt.x - slot.cx;
      const dy = pt.y - slot.cy;

      if (dx * dx + dy * dy <= rangeSq && enemy.distance > bestDistance) {
        bestDistance = enemy.distance;
        bestTarget = enemy;
      }
    }

    return bestTarget;
  }

  /**
   * [처형자의 일격] 40% 이하 체력 적에게 3배 치명타 계산
   */
  computeDamageFor(enemy, baseDamage) {
    if (this.hasAugment('execute') && enemy.hp / enemy.maxHp <= 0.4) {
      return { amount: baseDamage * 3, isExecute: true };
    }
    return { amount: baseDamage, isExecute: false };
  }

  fireAt(slot, target, range, track, enemies, projectileManager, rhythm, effects, onEnemyKilled) {
    const targetPt = track.getPointAtDistance(target.distance);
    this.aimAngle = Math.atan2(targetPt.y - slot.cy, targetPt.x - slot.cx);
    this.recoil = 1;

    const overdrive = this.isOverdrive;
    const isPerfectShot = overdrive && rhythm.isPerfectBoost;
    const hasSplit3 = this.hasAugment('split3');
    const hasExplosive = this.hasAugment('explosive');
    const hasLaser = this.hasAugment('laser');
    const hasExecute = this.hasAugment('execute');

    const angles = hasSplit3
      ? [this.aimAngle - 0.28, this.aimAngle, this.aimAngle + 0.28]
      : [this.aimAngle];

    // 1. [관통 레이저] 장착 시: 사거리 끝까지 직선 빔으로 경로상 모든 적 동시 타격
    if (hasLaser) {
      const beamLength = range * 1.12;
      for (const ang of angles) {
        const endX = slot.cx + Math.cos(ang) * beamLength;
        const endY = slot.cy + Math.sin(ang) * beamLength;
        if (effects) {
          effects.spawnLaserBeam(slot.cx, slot.cy, endX, endY, { isOverdrive: overdrive });
        }

        const hitWidth = overdrive ? 18 : 14;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.isDead) continue;
          const pt = track.getPointAtDistance(e.distance);
          const distSq = pointToSegmentDistSq(pt.x, pt.y, slot.cx, slot.cy, endX, endY);
          const thresh = e.radius + hitWidth * 0.5;
          if (distSq <= thresh * thresh) {
            const { amount, isExecute } = this.computeDamageFor(e, this.damage);
            const killed = e.takeDamage(amount);
            if (isExecute && effects) {
              effects.spawnFloatingText(pt.x, pt.y - 16, 'EXEC!', '#f43f5e', 12);
            }
            if (!overdrive && rhythm) {
              rhythm.addFeverGauge(killed ? 6 : 1.5);
            }
            if (killed && onEnemyKilled) onEnemyKilled(e);

            // [관통 레이저] + [광역 폭발탄] 시너지
            if (hasExplosive) {
              this._triggerSplash(pt.x, pt.y, e, enemies, track, effects, onEnemyKilled);
            }
          }
        }
      }
      return;
    }

    // 2. 일반 투사체 / [투사체 3갈래 분열]
    const speed = overdrive ? 700 : 560;
    const radius = isPerfectShot ? 8 : (overdrive ? 6.8 : 5);

    angles.forEach((ang, idx) => {
      const isCenter = !hasSplit3 || idx === 1;
      projectileManager.spawn({
        x: slot.cx,
        y: slot.cy,
        target: isCenter ? target : null,
        vx: isCenter ? 0 : Math.cos(ang) * speed,
        vy: isCenter ? 0 : Math.sin(ang) * speed,
        maxTravel: range * 1.25,
        damage: this.damage,
        speed,
        radius,
        isOverdriveShot: overdrive,
        isPerfectShot,
        hasExplosive,
        hasExecute,
      });
    });
  }

  _triggerSplash(cx, cy, primaryEnemy, enemies, track, effects, onEnemyKilled) {
    const splashRadius = 66;
    const splashSq = splashRadius * splashRadius;
    const splashDmg = Math.round(this.damage * 0.65);

    if (effects) effects.spawnExplosion(cx, cy, splashRadius);

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.isDead || e === primaryEnemy) continue;
      const pt = track.getPointAtDistance(e.distance);
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      if (dx * dx + dy * dy <= splashSq) {
        const { amount } = this.computeDamageFor(e, splashDmg);
        const killed = e.takeDamage(amount);
        if (killed && onEnemyKilled) onEnemyKilled(e);
      }
    }
  }

  update(dt, slot, range, enemies, track, projectileManager, rhythm, effects, onEnemyKilled) {
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 7);
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }

    if (this.fireCooldown <= 0) {
      const target = this.findTarget(slot, range, enemies, track);
      if (target) {
        this.fireAt(slot, target, range, track, enemies, projectileManager, rhythm, effects, onEnemyKilled);
        this.fireCooldown = this.currentFireInterval;
      }
    }
  }
}

export class UnitManager {
  constructor() {
    this.units = [];
    this._nextId = 1;
  }

  reset(track) {
    this.units = [];
    this._nextId = 1;
    if (track) {
      for (const slot of track.slots) {
        slot.unit = null;
      }
    }
  }

  placeUnit(slot, isOverdriveActive = false) {
    if (!slot || slot.unit) return null;
    const unit = new Unit(this._nextId++, {
      slotId: slot.id,
      fireInterval: 0.6,
      damage: 35,
    });
    unit.isOverdrive = isOverdriveActive;
    slot.unit = unit;
    this.units.push(unit);
    return unit;
  }

  setOverdriveAll(active) {
    for (let i = 0; i < this.units.length; i++) {
      this.units[i].isOverdrive = active;
    }
  }

  hasEquippableUnit() {
    return this.units.some((u) => u.canEquipAugment);
  }

  /**
   * [뿅망치 지진파] 증강을 가진 모든 유닛 주변에서 추가 충격파 + 넉백 발동
   */
  triggerHammerQuakes({ track, enemies, effects, isPerfect, onEnemyKilled }) {
    const quakeRadius = isPerfect ? 145 : 118;
    const radiusSq = quakeRadius * quakeRadius;
    const knockbackDist = isPerfect ? 95 : 58;
    const quakeDamage = isPerfect ? 32 : 20;

    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      const stacks = unit.countAugment('quake');
      if (stacks <= 0) continue;

      const slot = track.getSlotById(unit.slotId);
      if (!slot) continue;

      if (effects) {
        effects.spawnUnitQuake(slot.cx, slot.cy, quakeRadius);
      }

      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.isDead) continue;
        const pt = track.getPointAtDistance(e.distance);
        const dx = pt.x - slot.cx;
        const dy = pt.y - slot.cy;
        if (dx * dx + dy * dy <= radiusSq) {
          const { amount, isExecute } = unit.computeDamageFor(e, quakeDamage * stacks);
          const killed = e.takeDamage(amount);
          if (isExecute && effects) {
            effects.spawnFloatingText(pt.x, pt.y - 16, 'EXEC!', '#f43f5e', 12);
          }
          if (killed) {
            if (onEnemyKilled) onEnemyKilled(e);
          } else {
            e.applyKnockback(knockbackDist * stacks);
          }
        }
      }
    }
  }

  update(dt, track, enemies, projectileManager, rhythm, effects, onEnemyKilled) {
    const range = track.getDefaultUnitRange();
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      const slot = track.getSlotById(unit.slotId);
      if (!slot) continue;
      unit.update(dt, slot, range, enemies, track, projectileManager, rhythm, effects, onEnemyKilled);
    }
  }
}
