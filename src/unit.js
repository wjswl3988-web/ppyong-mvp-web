/**
 * Unit & UnitManager — 내부 슬롯 배치 아군 유닛, 자동 사격 및 오버드라이브 모듈
 *
 * Quest 1-4 업데이트:
 * - 오버드라이브 발사 시 현재 리듬 등급(GOOD/PERFECT)과 콤보에 따른 knockbackAmount를 투사체에 전달
 */
export class Unit {
  constructor(id, { slotId, fireInterval = 0.6, damage = 35 } = {}) {
    this.id = id;
    this.slotId = slotId;
    this.fireInterval = fireInterval;
    this.damage = damage;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;

    this.fireCooldown = 0;
    this.aimAngle = 0;
    this.recoil = 0;
  }

  get currentFireInterval() {
    return this.isOverdrive
      ? this.fireInterval / this.overdriveSpeedMultiplier
      : this.fireInterval;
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

  fireAt(slot, target, track, projectileManager, rhythm) {
    const targetPt = track.getPointAtDistance(target.distance);
    this.aimAngle = Math.atan2(targetPt.y - slot.cy, targetPt.x - slot.cx);
    this.recoil = 1;

    const overdrive = this.isOverdrive;
    const isPerfectShot = overdrive && rhythm.isPerfectOverdrive;
    const knockbackAmount = overdrive ? rhythm.getKnockbackAmount() : 0;

    projectileManager.spawn({
      x: slot.cx,
      y: slot.cy,
      target,
      damage: this.damage,
      speed: overdrive ? 700 : 560,
      radius: isPerfectShot ? 8.5 : (overdrive ? 7 : 5),
      isOverdriveShot: overdrive,
      isPerfectShot,
      knockbackAmount,
      comboAtFire: rhythm.combo,
    });
  }

  update(dt, slot, range, enemies, track, projectileManager, rhythm) {
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 7);
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown -= dt;
    }

    if (this.fireCooldown <= 0) {
      const target = this.findTarget(slot, range, enemies, track);
      if (target) {
        this.fireAt(slot, target, track, projectileManager, rhythm);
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

  update(dt, track, enemies, projectileManager, rhythm) {
    const range = track.getDefaultUnitRange();
    for (let i = 0; i < this.units.length; i++) {
      const unit = this.units[i];
      const slot = track.getSlotById(unit.slotId);
      if (!slot) continue;
      unit.update(dt, slot, range, enemies, track, projectileManager, rhythm);
    }
  }
}
