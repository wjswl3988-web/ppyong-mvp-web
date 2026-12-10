import { GRADES, UNIT_MAP, RECIPES, pickRandomUnitByGrade, rollSummonUnitDef } from './roster.js';
import { CombatFSM, getFormationLayout } from './animator.js';

/**
 * Unit & UnitManager — 5등급 캐릭터, 1칸 최대 3마리 삼각형 대형(0.12s 시차 독립 5단계 FSM),
 * 드래그 합치기/스왑, 랜덤 3합성, 확정 조합 레시피, 증강 승계, 골드 서포터 모듈
 */
export const MAX_UNIT_AUGMENTS = 3;
export const SUPPORTER_SPEED_PER_STACK = 0.25;
export const SUPPORTER_GOLD_PER_STACK = 15;
export const MEMBER_STAGGER_SEC = 0.12;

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
  constructor(id, { slotId, defId, stack = 1, augments = [] }) {
    const def = UNIT_MAP[defId];
    this.id = id;
    this.slotId = slotId;
    this.defId = defId;
    this.name = def.name;
    this.grade = def.grade;
    this.side = def.side;
    this.maxStack = def.maxStack;
    this._stack = Math.max(1, Math.min(def.maxStack, stack));
    this.damage = def.damage;
    this.fireInterval = def.fireInterval;
    this.isGoldSupporter = def.isGoldSupporter;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;
    this.adjacentSupporterStacks = 0;

    this.augments = augments.slice(0, MAX_UNIT_AUGMENTS);

    // 각 중첩 미니 유닛별 독립 5단계 CombatFSM (0.12초 시차)
    this.members = [];
    this._syncMembers();

    this.quakeCooldown = 4.0;
    this.aimAngle = Math.PI;
    this.recoil = 0;
  }

  get stack() {
    return this._stack;
  }

  set stack(val) {
    this._stack = Math.max(0, Math.min(this.maxStack, val));
    this._syncMembers();
  }

  _syncMembers() {
    while (this.members.length < this._stack) {
      const idx = this.members.length;
      this.members.push(new CombatFSM(idx * MEMBER_STAGGER_SEC));
    }
    if (this.members.length > this._stack) {
      this.members.length = this._stack;
    }
  }

  get gradeInfo() {
    return GRADES[this.grade];
  }

  get canStackMore() {
    return this.stack < this.maxStack;
  }

  get canRandomSynthesize() {
    return this.stack >= 3 && Boolean(GRADES[this.grade].nextGrade);
  }

  get canEquipAugment() {
    return this.augments.length < MAX_UNIT_AUGMENTS;
  }

  get isAce() {
    return this.augments.length >= MAX_UNIT_AUGMENTS;
  }

  get speedBuffMultiplier() {
    return 1 + this.adjacentSupporterStacks * SUPPORTER_SPEED_PER_STACK;
  }

  get sellValue() {
    return this.gradeInfo.sellPerUnit * this.stack;
  }

  get isDoberman() {
    return this.defId === 'dog_doberman_yakuza' || this.defId === 'dog_doberman_base';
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

  absorbAugments(otherAugments) {
    for (const augId of otherAugments) {
      if (this.augments.length >= MAX_UNIT_AUGMENTS) break;
      this.augments.push(augId);
    }
  }

  get currentFireInterval() {
    const rapidStacks = this.countAugment('rapid');
    const rapidMult = Math.pow(2, rapidStacks);
    const odMult = this.isOverdrive ? this.overdriveSpeedMultiplier : 1;
    return Math.max(0.12, this.fireInterval / (rapidMult * odMult * this.speedBuffMultiplier));
  }

  findTarget(cx, cy, range, enemies, track) {
    let bestTarget = null;
    let bestDistance = -Infinity;
    const rangeSq = range * range;

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.isDead) continue;

      const pt = track.getPointAtDistance(enemy.distance);
      const dx = pt.x - cx;
      const dy = pt.y - cy;

      if (dx * dx + dy * dy <= rangeSq && enemy.distance > bestDistance) {
        bestDistance = enemy.distance;
        bestTarget = enemy;
      }
    }

    return bestTarget;
  }

  hasEnemyWithinRadius(cx, cy, radius, enemies, track) {
    const rSq = radius * radius;
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.isDead) continue;
      const pt = track.getPointAtDistance(enemy.distance);
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      if (dx * dx + dy * dy <= rSq) return true;
    }
    return false;
  }

  computeDamageFor(enemy, baseDamage) {
    if (this.hasAugment('execute') && enemy.hp / enemy.maxHp <= 0.4) {
      return { amount: baseDamage * 3, isExecute: true };
    }
    return { amount: baseDamage, isExecute: false };
  }

  /**
   * 개별 미니 유닛이 5번 프레임(FIRE)에 도달하는 정확한 순간 발사
   */
  fireMemberShot(originX, originY, target, range, track, enemies, projectileManager, rhythm, effects, onEnemyKilled) {
    const targetPt = track.getPointAtDistance(target.distance);
    const aimAngle = Math.atan2(targetPt.y - originY, targetPt.x - originX);
    this.aimAngle = aimAngle;
    this.recoil = 1;

    const overdrive = this.isOverdrive;
    const isPerfectShot = overdrive && rhythm && rhythm.isPerfectBoost;
    const hasSplit3 = this.hasAugment('split3');
    const hasExplosive = this.hasAugment('explosive');
    const hasLaser = this.hasAugment('laser');
    const hasExecute = this.hasAugment('execute');

    const angles = hasSplit3
      ? [aimAngle - 0.24, aimAngle, aimAngle + 0.24]
      : [aimAngle];

    // 1. [관통 레이저]
    if (hasLaser) {
      const beamLength = range * 1.15;
      for (const ang of angles) {
        const endX = originX + Math.cos(ang) * beamLength;
        const endY = originY + Math.sin(ang) * beamLength;
        if (effects) {
          effects.spawnLaserBeam(originX, originY, endX, endY, { isOverdrive: overdrive });
        }

        const hitWidth = overdrive ? 18 : 14;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (e.isDead) continue;
          const pt = track.getPointAtDistance(e.distance);
          const distSq = pointToSegmentDistSq(pt.x, pt.y, originX, originY, endX, endY);
          const thresh = e.radius + hitWidth * 0.5;
          if (distSq <= thresh * thresh) {
            const { amount, isExecute } = this.computeDamageFor(e, this.damage);
            const killed = e.takeDamage(amount);
            if (isExecute && effects) {
              effects.spawnFloatingText(pt.x, pt.y - 16, 'EXEC!', '#f43f5e', 12);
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

    // 2. 투사체 발사 (도베르만은 바주카포 총구에서 닥스훈트 로켓 발사!)
    const speed = this.isDoberman ? 490 : (overdrive ? 700 : 580);
    const isHighTier = this.grade === 'legendary' || this.grade === 'mythic';
    const radius = this.isDoberman ? 12 : (isHighTier ? 7.5 : (overdrive ? 6.5 : 5));
    const midIdx = Math.floor(angles.length / 2);

    // 도베르만 바주카포 총구 위치 오프셋
    const facingRight = Math.cos(aimAngle) > 0.1;
    const muzzleX = this.isDoberman ? originX + (facingRight ? 20 : -20) : originX;
    const muzzleY = this.isDoberman ? originY - 4 : originY;

    angles.forEach((ang, idx) => {
      const isCenter = idx === midIdx;
      projectileManager.spawn({
        x: muzzleX,
        y: muzzleY,
        target: isCenter ? target : null,
        vx: isCenter ? 0 : Math.cos(ang) * speed,
        vy: isCenter ? 0 : Math.sin(ang) * speed,
        maxTravel: range * 1.28,
        damage: this.damage,
        speed,
        radius,
        isOverdriveShot: overdrive || isHighTier,
        isPerfectShot: isPerfectShot || this.grade === 'mythic',
        hasExplosive,
        hasExecute,
        rocketType: this.isDoberman ? 'dachshund' : null,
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

    const alertRange = range * 1.35;
    const hasEnemyInAlert = this.hasEnemyWithinRadius(slot.cx, slot.cy, alertRange, enemies, track);
    const target = this.findTarget(slot.cx, slot.cy, range, enemies, track);
    const attackCooldown = this.currentFireInterval;
    const formation = getFormationLayout(this.stack, slot.size);

    for (let i = 0; i < this.members.length; i++) {
      const fsm = this.members[i];
      const pos = formation[i] || formation[0];
      const mx = slot.cx + pos.ox;
      const my = slot.cy + pos.oy;

      if (target) {
        const tpt = track.getPointAtDistance(target.distance);
        fsm.aimAngle = Math.atan2(tpt.y - my, tpt.x - mx);
      }

      const shouldFireNow = fsm.update(dt, {
        hasEnemyInAlert,
        targetInAttackRange: Boolean(target),
        attackCooldown,
      });

      if (shouldFireNow && target && !target.isDead) {
        this.fireMemberShot(
          mx,
          my,
          target,
          range,
          track,
          enemies,
          projectileManager,
          rhythm,
          effects,
          onEnemyKilled,
        );
      }
    }

    // [충격파 지진파] 증강: 4초 주기 자체 충격파 & 넉백
    const quakeStacks = this.countAugment('quake');
    if (quakeStacks > 0) {
      this.quakeCooldown -= dt;
      if (this.quakeCooldown <= 0) {
        this.quakeCooldown = 4.0;
        const quakeRadius = 128;
        const radiusSq = quakeRadius * quakeRadius;
        const knockbackDist = Math.round(62 * quakeStacks * this.speedBuffMultiplier);
        const quakeDamage = 26 * quakeStacks;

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
    this.buffLinks = [];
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

  addOrStackUnit(defId, track, { preferredSlot = null, count = 1, inheritedAugments = [] } = {}) {
    const def = UNIT_MAP[defId];
    if (!def) return null;

    let remaining = count;
    let lastAffectedSlot = null;

    if (def.maxStack > 1) {
      for (const slot of track.slots) {
        if (remaining <= 0) break;
        if (slot.unit && slot.unit.defId === defId && slot.unit.canStackMore) {
          const add = Math.min(remaining, slot.unit.maxStack - slot.unit.stack);
          slot.unit.stack += add;
          if (inheritedAugments.length > 0) {
            slot.unit.absorbAugments(inheritedAugments);
            inheritedAugments = [];
          }
          remaining -= add;
          lastAffectedSlot = slot;
        }
      }
    }

    while (remaining > 0) {
      let targetSlot = preferredSlot && !preferredSlot.unit ? preferredSlot : null;
      preferredSlot = null;
      if (!targetSlot) {
        targetSlot = track.slots.find((s) => !s.unit) || null;
      }
      if (!targetSlot) break;

      const placeCount = Math.min(remaining, def.maxStack);
      const unit = new Unit(this._nextId++, {
        slotId: targetSlot.id,
        defId,
        stack: placeCount,
        augments: inheritedAugments,
      });
      inheritedAugments = [];
      targetSlot.unit = unit;
      this.units.push(unit);
      remaining -= placeCount;
      lastAffectedSlot = targetSlot;
    }

    this.recomputeAdjacencyBuffs(track);
    return lastAffectedSlot ? { slot: lastAffectedSlot, unit: lastAffectedSlot.unit, placed: count - remaining } : null;
  }

  summonRandom(track, preferredSlot = null, faction = 'dog') {
    const def = rollSummonUnitDef(faction);
    const hasEmpty = track.slots.some((s) => !s.unit);
    const canAutoStack =
      def.maxStack > 1 &&
      track.slots.some((s) => s.unit && s.unit.defId === def.id && s.unit.canStackMore);

    if (!hasEmpty && !canAutoStack) return null;
    return this.addOrStackUnit(def.id, track, { preferredSlot, count: 1 });
  }

  mergeOrSwapSlots(fromSlot, toSlot, track) {
    if (!fromSlot || !toSlot || fromSlot === toSlot || !fromSlot.unit) return null;

    const src = fromSlot.unit;
    const dst = toSlot.unit;

    if (dst && src.defId === dst.defId && dst.canStackMore) {
      const space = dst.maxStack - dst.stack;
      const moveCount = Math.min(space, src.stack);
      dst.stack += moveCount;
      dst.absorbAugments(src.augments);
      src.stack -= moveCount;

      if (src.stack <= 0) {
        fromSlot.unit = null;
        this.units = this.units.filter((u) => u !== src);
      }
      this.recomputeAdjacencyBuffs(track);
      return { action: 'merge', targetSlot: toSlot };
    }

    toSlot.unit = src;
    src.slotId = toSlot.id;

    fromSlot.unit = dst;
    if (dst) dst.slotId = fromSlot.id;

    this.recomputeAdjacencyBuffs(track);
    return { action: dst ? 'swap' : 'move', targetSlot: toSlot };
  }

  synthesizeSlot(slot, track, faction = null) {
    if (!slot || !slot.unit || !slot.unit.canRandomSynthesize) return null;
    const oldUnit = slot.unit;
    const nextGrade = GRADES[oldUnit.grade].nextGrade;
    if (!nextGrade) return null;

    const inherited = [...oldUnit.augments];
    const nextDef = pickRandomUnitByGrade(nextGrade, faction || oldUnit.side);

    slot.unit = null;
    this.units = this.units.filter((u) => u !== oldUnit);

    return this.addOrStackUnit(nextDef.id, track, {
      preferredSlot: slot,
      count: 1,
      inheritedAugments: inherited,
    });
  }

  getInventoryCounts() {
    const counts = {};
    for (const u of this.units) {
      counts[u.defId] = (counts[u.defId] || 0) + u.stack;
    }
    return counts;
  }

  canCraftRecipe(recipe, counts = null) {
    const inv = counts || this.getInventoryCounts();
    return recipe.ingredients.every((ing) => (inv[ing.id] || 0) >= ing.count);
  }

  getCraftableRecipes(faction = null) {
    const inv = this.getInventoryCounts();
    return RECIPES.filter((r) => {
      if (faction && UNIT_MAP[r.resultId]?.side !== faction) return false;
      return this.canCraftRecipe(r, inv);
    });
  }

  craftRecipe(recipe, track) {
    if (!this.canCraftRecipe(recipe)) return null;

    const inheritedAugments = [];
    let freedSlot = null;

    for (const ing of recipe.ingredients) {
      let need = ing.count;
      const matchingSlots = track.slots
        .filter((s) => s.unit && s.unit.defId === ing.id)
        .sort((a, b) => a.unit.stack - b.unit.stack);

      for (const s of matchingSlots) {
        if (need <= 0) break;
        const u = s.unit;
        const take = Math.min(need, u.stack);

        for (const augId of u.augments) {
          if (inheritedAugments.length < MAX_UNIT_AUGMENTS) {
            inheritedAugments.push(augId);
          }
        }

        u.stack -= take;
        need -= take;

        if (u.stack <= 0) {
          if (!freedSlot) freedSlot = s;
          s.unit = null;
          this.units = this.units.filter((item) => item !== u);
        }
      }
    }

    return this.addOrStackUnit(recipe.resultId, track, {
      preferredSlot: freedSlot,
      count: 1,
      inheritedAugments,
    });
  }

  removeUnit(slot, track) {
    if (!slot || !slot.unit) return null;
    const removed = slot.unit;
    slot.unit = null;
    this.units = this.units.filter((u) => u !== removed);
    this.recomputeAdjacencyBuffs(track);
    return removed;
  }

  recomputeAdjacencyBuffs(track) {
    this.buffLinks = [];
    if (!track) return;

    for (const u of this.units) {
      u.adjacentSupporterStacks = 0;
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
      if (!slot.unit || !slot.unit.isGoldSupporter) continue;

      for (const [dr, dc] of dirs) {
        const nb = slotByRC.get(`${slot.row + dr},${slot.col + dc}`);
        if (nb && nb.unit) {
          nb.unit.adjacentSupporterStacks += slot.unit.stack;
          this.buffLinks.push({ fromSlot: slot, toSlot: nb });
        }
      }
    }
  }

  getSupporterWaveGold() {
    let totalCount = 0;
    for (const u of this.units) {
      if (u.isGoldSupporter) totalCount += u.stack;
    }
    return {
      supporterCount: totalCount,
      gold: totalCount * SUPPORTER_GOLD_PER_STACK,
    };
  }

  hasEquippableUnit() {
    return this.units.some((u) => u.canEquipAugment);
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
