import { GRADES, UNIT_MAP, RECIPES, pickRandomUnitByGrade, rollSummonUnitDef } from './roster.js';

/**
 * Unit & UnitManager — 5등급 캐릭터, 1칸 최대 3마리 중첩(Stacking), 드래그 합치기/스왑,
 * 랜덤 3합성, 확정 조합 레시피, 증강 승계, 골드 서포터(인접 공속 +25%/스택 & +15G/웨이브) 모듈
 */
export const MAX_UNIT_AUGMENTS = 3;
export const SUPPORTER_SPEED_PER_STACK = 0.25;
export const SUPPORTER_GOLD_PER_STACK = 15;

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
    this.stack = Math.max(1, Math.min(def.maxStack, stack));
    this.damage = def.damage;
    this.fireInterval = def.fireInterval;
    this.isGoldSupporter = def.isGoldSupporter;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;

    // 상하좌우 인접 골드 서포터(스코티시 낚시꾼 / 웰시코기 제빵사) 스택 합계
    this.adjacentSupporterStacks = 0;

    // 장착 증강 (최대 3개)
    this.augments = augments.slice(0, MAX_UNIT_AUGMENTS);

    this.fireCooldown = 0;
    this.quakeCooldown = 4.0;
    this.aimAngle = 0;
    this.recoil = 0;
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
    return Math.max(0.06, this.fireInterval / (rapidMult * odMult * this.speedBuffMultiplier));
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

  /**
   * 스택 수(x1~x3)만큼 투사체 수 증가 + 증강(3갈래/폭발/레이저/처형) 적용
   */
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

    // 스택(1~3)만큼 발사 수 증가 + 3갈래 증강 시 +2발 추가
    const shotCount = this.stack + (hasSplit3 ? 2 : 0);
    const angles = [];
    if (shotCount === 1) {
      angles.push(this.aimAngle);
    } else {
      const spreadStep = 0.14;
      const startOffset = -((shotCount - 1) * spreadStep) * 0.5;
      for (let i = 0; i < shotCount; i++) {
        angles.push(this.aimAngle + startOffset + i * spreadStep);
      }
    }

    // 1. [관통 레이저]
    if (hasLaser) {
      const beamLength = range * 1.15;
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
            if (killed && onEnemyKilled) onEnemyKilled(e);
            if (hasExplosive) {
              this._triggerSplash(pt.x, pt.y, e, enemies, track, effects, onEnemyKilled);
            }
          }
        }
      }
      return;
    }

    // 2. 투사체 발사 (중앙 탄환은 타겟 유도, 추가 스택/분열 탄환은 미세 각도 확산 발사)
    const speed = overdrive ? 700 : 580;
    const isHighTier = this.grade === 'legendary' || this.grade === 'mythic';
    const radius = isHighTier ? 7.5 : (overdrive ? 6.5 : 5);
    const midIdx = Math.floor(angles.length / 2);

    angles.forEach((ang, idx) => {
      const isCenter = idx === midIdx;
      // 같은 칸에 x2/x3 중첩 시 살짝 발사 위치 오프셋을 주어 마릿수 사격감이 시각적으로 보임
      const perpX = -Math.sin(this.aimAngle) * (idx - midIdx) * 6;
      const perpY = Math.cos(this.aimAngle) * (idx - midIdx) * 6;

      projectileManager.spawn({
        x: slot.cx + perpX,
        y: slot.cy + perpY,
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

  /**
   * 특정 캐릭터(defId)를 필드에 추가:
   * - maxStack > 1이고 필드에 이미 같은 캐릭터(stack < maxStack)가 있으면 기존 칸에 자동 합류(+1)
   * - 그렇지 않으면 preferredSlot 또는 첫 번째 빈 칸에 새로 배치
   */
  addOrStackUnit(defId, track, { preferredSlot = null, count = 1, inheritedAugments = [] } = {}) {
    const def = UNIT_MAP[defId];
    if (!def) return null;

    let remaining = count;
    let lastAffectedSlot = null;

    // 1. 기존 칸 자동 합류 (일반/희귀/영웅)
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

    // 2. 남은 마릿수는 빈 슬롯에 배치
    while (remaining > 0) {
      let targetSlot = preferredSlot && !preferredSlot.unit ? preferredSlot : null;
      preferredSlot = null;
      if (!targetSlot) {
        targetSlot = track.slots.find((s) => !s.unit) || null;
      }
      if (!targetSlot) break; // 18칸 모두 가득 참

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

  /**
   * 50 G 랜덤 소환 (자동 합류 우선)
   */
  summonRandom(track, preferredSlot = null) {
    const def = rollSummonUnitDef();
    // 필드가 꽉 찼는데 자동 합류도 불가능하면 null 반환
    const hasEmpty = track.slots.some((s) => !s.unit);
    const canAutoStack =
      def.maxStack > 1 &&
      track.slots.some((s) => s.unit && s.unit.defId === def.id && s.unit.canStackMore);

    if (!hasEmpty && !canAutoStack) return null;
    return this.addOrStackUnit(def.id, track, { preferredSlot, count: 1 });
  }

  /**
   * 드래그 앤 드롭:
   * - 같은 캐릭터이고 대상 칸이 최대 스택 미만이면 합치기(증강도 승계)
   * - 그 외에는 두 칸 자리 맞교환(Swap)
   */
  mergeOrSwapSlots(fromSlot, toSlot, track) {
    if (!fromSlot || !toSlot || fromSlot === toSlot || !fromSlot.unit) return null;

    const src = fromSlot.unit;
    const dst = toSlot.unit;

    // 같은 캐릭터 합치기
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

    // 자리 맞교환(Swap) 또는 빈 칸 이동
    toSlot.unit = src;
    src.slotId = toSlot.id;

    fromSlot.unit = dst;
    if (dst) dst.slotId = fromSlot.id;

    this.recomputeAdjacencyBuffs(track);
    return { action: dst ? 'swap' : 'move', targetSlot: toSlot };
  }

  /**
   * 랜덤 3합성: x3 스택 소모 -> 상위 등급 랜덤 유닛 x1 생성 + 증강 승계
   */
  synthesizeSlot(slot, track) {
    if (!slot || !slot.unit || !slot.unit.canRandomSynthesize) return null;
    const oldUnit = slot.unit;
    const nextGrade = GRADES[oldUnit.grade].nextGrade;
    if (!nextGrade) return null;

    const inherited = [...oldUnit.augments];
    const nextDef = pickRandomUnitByGrade(nextGrade);

    // 기존 유닛 제거
    slot.unit = null;
    this.units = this.units.filter((u) => u !== oldUnit);

    // 상위 유닛 생성 (자동 합류 가능하면 합류, 아니면 방금 비운 자리에 배치)
    return this.addOrStackUnit(nextDef.id, track, {
      preferredSlot: slot,
      count: 1,
      inheritedAugments: inherited,
    });
  }

  /**
   * 18칸 필드 전체의 캐릭터별 보유 마릿수(스택 합산) 집계
   */
  getInventoryCounts() {
    const counts = {};
    for (const u of this.units) {
      counts[u.defId] = (counts[u.defId] || 0) + u.stack;
    }
    return counts;
  }

  /**
   * 특정 확정 조합 레시피 제작 가능 여부
   */
  canCraftRecipe(recipe, counts = null) {
    const inv = counts || this.getInventoryCounts();
    return recipe.ingredients.every((ing) => (inv[ing.id] || 0) >= ing.count);
  }

  getCraftableRecipes() {
    const inv = this.getInventoryCounts();
    return RECIPES.filter((r) => this.canCraftRecipe(r, inv));
  }

  /**
   * 확정 조합 실행: 재료 마릿수 차감 + 소모된 유닛의 증강 최대 3개 승계 + 결과 유닛 즉시 소환
   */
  craftRecipe(recipe, track) {
    if (!this.canCraftRecipe(recipe)) return null;

    const inheritedAugments = [];
    let freedSlot = null;

    for (const ing of recipe.ingredients) {
      let need = ing.count;
      // 스택이 적은 칸부터 차감하여 빈 칸을 깔끔하게 확보
      const matchingSlots = track.slots
        .filter((s) => s.unit && s.unit.defId === ing.id)
        .sort((a, b) => a.unit.stack - b.unit.stack);

      for (const s of matchingSlots) {
        if (need <= 0) break;
        const u = s.unit;
        const take = Math.min(need, u.stack);

        // 재료 유닛의 증강 승계 수집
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

  /**
   * 스코티시(낚시꾼·골드) & 웰시코기(제빵사·골드): 상하좌우 인접 유닛 공속 +25%/스택 버프
   */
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

  /**
   * 웨이브 종료 시 골드 서포터(낚시꾼 스코티시 / 제빵사 코기) 마리당 +15 G 계산
   */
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
