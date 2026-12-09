/**
 * Unit & UnitManager — 딜러(파란 사각형, 70%) & 버프 서포터(초록 원형, 30%) + 상하좌우 인접 버프 시너지 모듈
 *
 * Stage 3 규칙:
 * - 소환 시 70% 공격 유닛(dealer) / 30% 버프 서포터(buffer)
 * - 버프 서포터는 직접 공격하지 않고 상하좌우 인접 4칸 아군 유닛의 공격 속도 & 넉백 위력을 각각 +35%씩 중첩 증폭
 * - 유닛 클릭 후 판매 시 소환 비용의 50%(25 G) 환급
 */
export const MAX_UNIT_AUGMENTS = 3;
export const BUFFER_BONUS_PER_ADJACENT = 0.35;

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
  constructor(id, { slotId, role = 'dealer', fireInterval = 0.6, damage = 35 } = {}) {
    this.id = id;
    this.slotId = slotId;
    this.role = role; // 'dealer' | 'buffer'
    this.fireInterval = fireInterval;
    this.damage = damage;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;

    // 인접 버프 서포터 개수 (상하좌우 4칸)
    this.adjacentBufferCount = 0;

    // 개별 장착 증강 ID 목록 (공격 유닛 전용, 최대 3개)
    this.augments = [];

    this.fireCooldown = 0;
    this.quakeCooldown = 4.0;
    this.aimAngle = 0;
    this.recoil = 0;
  }

  get isBuffer() {
    return this.role === 'buffer';
  }

  get isDealer() {
    return this.role === 'dealer';
  }

  get canEquipAugment() {
    return this.isDealer && this.augments.length < MAX_UNIT_AUGMENTS;
  }

  get isAce() {
    return this.isDealer && this.augments.length >= MAX_UNIT_AUGMENTS;
  }

  get buffMultiplier() {
    return 1 + this.adjacentBufferCount * BUFFER_BONUS_PER_ADJACENT;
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
    const rapidMult = Math.pow(2, rapidStacks);
    const odMult = this.isOverdrive ? this.overdriveSpeedMultiplier : 1;
    const bufferSpeedMult = this.buffMultiplier; // 인접 버퍼당 공속 +35% 중첩
    return Math.max(0.06, this.fireInterval / (rapidMult * odMult * bufferSpeedMult));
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
    const isPerfectShot = overdrive && rhythm && rhythm.isPerfectBoost;
    const hasSplit3 = this.hasAugment('split3');
    const hasExplosive = this.hasAugment('explosive');
    const hasLaser = this.hasAugment('laser');
    const hasExecute = this.hasAugment('execute');

    const angles = hasSplit3
      ? [this.aimAngle - 0.28, this.aimAngle, this.aimAngle + 0.28]
      : [this.aimAngle];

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

            if (hasExplosive) {
              this._triggerSplash(pt.x, pt.y, e, enemies, track, effects, onEnemyKilled);
            }
          }
        }
      }
      return;
    }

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
    // 버프 서포터는 직접 공격하지 않음
    if (this.isBuffer) return;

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

    // [충격파 지진파] 순수 디펜스 모드용 4초 주기 자체 충격파 & 넉백
    const quakeStacks = this.countAugment('quake');
    if (quakeStacks > 0) {
      this.quakeCooldown -= dt;
      if (this.quakeCooldown <= 0) {
        this.quakeCooldown = 4.0;
        const quakeRadius = 128;
        const radiusSq = quakeRadius * quakeRadius;
        const knockbackDist = Math.round(62 * quakeStacks * this.buffMultiplier);
        const quakeDamage = 24 * quakeStacks;

        if (effects) effects.spawnUnitQuake(slot.cx, slot.cy, quakeRadius);

        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.isDead) continue;
          const pt = track.getPointAtDistance(e.distance);
          const dx = pt.x - slot.cx;
          const dy = pt.y - slot.cy;
          if (dx * dx + dy * dy <= radiusSq) {
            const { amount, isExecute } = this.computeDamageFor(e, quakeDamage);
            const killed = e.takeDamage(amount);
            if (isExecute && effects) {
              effects.spawnFloatingText(pt.x, pt.y - 16, 'EXEC!', '#f43f5e', 12);
            }
            if (killed) {
              if (onEnemyKilled) onEnemyKilled(e);
            } else {
              e.applyKnockback(knockbackDist, { isPerfectHammer: false });
            }
          }
        }
      }
    }
  }
}

export class UnitManager {
  constructor() {
    this.units = [];
    this.buffLinks = []; // [{ fromSlot, toSlot }] 렌더링용 초록 연결선
    this._nextId = 1;
  }

  reset(track) {
    this.units = [];
    this.buffLinks = [];
    this._nextId = 1;
    if (track) {
      for (const slot of track.slots) {
        slot.unit = null;
      }
    }
  }

  /**
   * 70% 공격 유닛(dealer) / 30% 버프 서포터(buffer) 확률 소환
   */
  placeRandomUnit(slot, track, { isOverdriveActive = false, forceRole = null } = {}) {
    if (!slot || slot.unit) return null;
    const role = forceRole ?? (Math.random() < 0.7 ? 'dealer' : 'buffer');
    const unit = new Unit(this._nextId++, {
      slotId: slot.id,
      role,
      fireInterval: 0.6,
      damage: 35,
    });
    unit.isOverdrive = isOverdriveActive;
    slot.unit = unit;
    this.units.push(unit);
    this.recomputeAdjacencyBuffs(track);
    return unit;
  }

  /**
   * 선택된 슬롯의 유닛 판매/제거
   */
  removeUnit(slot, track) {
    if (!slot || !slot.unit) return null;
    const removed = slot.unit;
    slot.unit = null;
    this.units = this.units.filter((u) => u !== removed);
    this.recomputeAdjacencyBuffs(track);
    return removed;
  }

  /**
   * 상하좌우 인접 4칸 버프 서포터 수 계산 및 연결선 갱신
   */
  recomputeAdjacencyBuffs(track) {
    this.buffLinks = [];
    if (!track) return;

    for (const u of this.units) {
      u.adjacentBufferCount = 0;
    }

    const slotByRC = new Map();
    for (const s of track.slots) {
      slotByRC.set(`${s.row},${s.col}`, s);
    }

    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    for (const slot of track.slots) {
      if (!slot.unit || !slot.unit.isBuffer) continue;

      for (const [dr, dc] of dirs) {
        const nb = slotByRC.get(`${slot.row + dr},${slot.col + dc}`);
        if (nb && nb.unit && nb.unit.isDealer) {
          nb.unit.adjacentBufferCount += 1;
          this.buffLinks.push({ fromSlot: slot, toSlot: nb });
        }
      }
    }
  }

  /**
   * 배치된 버프 서포터가 인접 딜러에게 부여 중인 총 넉백 보너스 배율 (주인공 뿅망치에도 시너지 연동 가능)
   */
  getActiveBufferCountForSlot(slot, track) {
    if (!slot || !track) return 0;
    let count = 0;
    for (const link of this.buffLinks) {
      if (link.fromSlot.id === slot.id) count++;
    }
    return count;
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
   * [뿅망치 지진파] 증강을 가진 딜러 유닛들의 추가 충격파 + 인접 버프 서포터 넉백 위력(+35%/기) 반영
   */
  triggerHammerQuakes({ track, enemies, effects, isPerfect, onEnemyKilled }) {
    const quakeRadius = isPerfect ? 145 : 118;
    const radiusSq = quakeRadius * quakeRadius;
    const baseKnockback = isPerfect ? 95 : 58;
    const quakeDamage = isPerfect ? 32 : 20;

    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      if (!unit.isDealer) continue;
      const stacks = unit.countAugment('quake');
      if (stacks <= 0) continue;

      const slot = track.getSlotById(unit.slotId);
      if (!slot) continue;

      if (effects) {
        effects.spawnUnitQuake(slot.cx, slot.cy, quakeRadius);
      }

      const knockbackDist = Math.round(baseKnockback * stacks * unit.buffMultiplier);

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
            e.applyKnockback(knockbackDist, { isPerfectHammer: false });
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
