/**
 * Unit & UnitManager — 내부 슬롯 배치 아군 유닛 및 자동 사격 로직 모듈
 *
 * Quest 1-3(리듬 오버드라이브) 확장 대비:
 * - isOverdrive = false 상태 플래그 내장
 * - findTarget / fireAt 메서드 분리
 */
export class Unit {
  constructor(id, { slotId, fireInterval = 0.6, damage = 35 } = {}) {
    this.id = id;
    this.slotId = slotId;
    this.fireInterval = fireInterval;
    this.damage = damage;

    // Quest 1-3 리듬 오버드라이브 연동용 상태 플래그
    this.isOverdrive = false;

    this.fireCooldown = 0;
    this.aimAngle = 0;
    this.recoil = 0;
  }

  /**
   * 현재 슬롯의 사거리 내에서 가장 많이 전진한 적(distance가 가장 큰 적) 선택
   */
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
   * 투사체 발사 (추후 오버드라이브/증강 분기점)
   */
  fireAt(slot, target, track, projectileManager) {
    const targetPt = track.getPointAtDistance(target.distance);
    this.aimAngle = Math.atan2(targetPt.y - slot.cy, targetPt.x - slot.cx);
    this.recoil = 1;

    projectileManager.spawn({
      x: slot.cx,
      y: slot.cy,
      target,
      damage: this.damage,
      speed: 560,
      radius: 5,
    });
  }

  update(dt, slot, range, enemies, track, projectileManager) {
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 7);
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }

    if (this.fireCooldown <= 0) {
      const target = this.findTarget(slot, range, enemies, track);
      if (target) {
        this.fireAt(slot, target, track, projectileManager);
        this.fireCooldown = this.fireInterval;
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

  placeUnit(slot) {
    if (!slot || slot.unit) return null;
    const unit = new Unit(this._nextId++, {
      slotId: slot.id,
      fireInterval: 0.6,
      damage: 35,
    });
    slot.unit = unit;
    this.units.push(unit);
    return unit;
  }

  update(dt, track, enemies, projectileManager) {
    const range = track.getDefaultUnitRange();
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      const slot = track.getSlotById(unit.slotId);
      if (!slot) continue;
      unit.update(dt, slot, range, enemies, track, projectileManager);
    }
  }
}
