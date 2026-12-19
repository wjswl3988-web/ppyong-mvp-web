import {
  GRADES,
  UNIT_MAP,
  RECIPES,
  pickRandomUnitByGrade,
  UNITS_BY_GRADE,
  rollSummonUnitDef,
  RESEARCH_ATK_PER_LEVEL,
  getRecipesForFaction,
} from './roster.js';
import { CombatFSM, getFormationLayout } from './animator.js';
import { updatePeriodicUnitSkill, firePiercingSkillBeam } from './skills.js';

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
  // 연구소 공격력 강화 레벨 (등급별). 게임이 매 판 갱신한다.
  static researchLevels = {};
  static ruleMults = {}; // 오늘의 규칙: 등급별 공격력 배율

  get researchMult() {
    return (1 + (Unit.researchLevels[this.grade] || 0) * RESEARCH_ATK_PER_LEVEL) * (Unit.ruleMults[this.grade] || 1);
  }

  // 모든 공격 계산이 이 값을 쓰므로 연구소 배율이 자동으로 적용된다
  get damage() { return this._dmg * this.researchMult; }
  set damage(v) { this._dmg = v; }

  constructor(id, { slotId, defId, stack = 1, augments = [] }) {
    const def = UNIT_MAP[defId];
    this.id = id;
    this.slotId = slotId;
    this.defId = defId;
    this.name = def.name;
    this.grade = def.grade;
    this.side = def.side;
    this.skillDesc = def.skillDesc || '';
    this.maxStack = def.maxStack;
    this._stack = Math.max(1, Math.min(def.maxStack, stack));
    this.damage = def.damage;
    this.baseDamage = def.damage;
    this.fireInterval = def.fireInterval;
    this.rangeMult = def.rangeMult ?? 1.0;
    this.isGoldSupporter = def.isGoldSupporter;
    this.isLevitating = def.isLevitating;

    this.isOverdrive = false;
    this.overdriveSpeedMultiplier = 1.5;
    this.adjacentSupporterStacks = 0;

    // 스킬 누적 상태
    this.hitCounter = 0;
    this.killCount = 0;
    this.tempSpeedTimer = 0;
    this.tempSpeedBonus = 0;
    this.tempCritTimer = 0;
    this.tempCritBonus = 0;

    this.augments = augments.slice(0, MAX_UNIT_AUGMENTS);
    this.members = [];
    this._syncMembers();

    // 제빵사/낚시꾼 타이머: 'BAKING'(10초 굽기·낚시) → 'BUFF_ACTIVE'(10초 효과) 반복
    this.ovenState = 'BAKING';
    this.ovenTimer = 0;
    this.currentBread = null; // 'NORMAL' | 'GOLDEN' | 'BURNT'
    this.pendingGold = 0;

    this.quakeCooldown = 4.0;
    this.aimAngle = Math.PI;
    this.recoil = 0;
  }

  get stack() {
    return this._stack;
  }

  set stack(val) {
    if (val > (this._stack || 0)) this.popStart = null; // 마리 수가 늘면 등장 팝 다시 재생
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
    let mult = 1 + this.adjacentSupporterStacks * SUPPORTER_SPEED_PER_STACK;
    if (this.tempSpeedTimer > 0) mult += this.tempSpeedBonus;
    if (this.generalSpeedBonus > 0) mult += this.generalSpeedBonus;
    // 도베르만 야쿠자 이레즈미: 처치 10마리당 공속 +1% 영구 증가
    if (this.defId === 'dog_doberman_yakuza' && this.killCount > 0) {
      mult += Math.floor(this.killCount / 10) * 0.01;
    }
    return mult;
  }

  get sellValue() {
    return this.gradeInfo.sellPerUnit * this.stack;
  }

  get isDobermanRocket() {
    return this.defId === 'dog_doberman_base';
  }

  /**
   * 역할군별 모션 스타일: 'melee' (근접 돌진·베기) | 'magic' (마법·서포터 캐스팅) | 'ranged' (사격·포격 반동)
   */
  get motionStyle() {
    const id = this.defId;
    if (
      this.rangeMult < 0.96 ||
      /boxer|champ|samurai|ninja|baekgu|savannah|drunken|shiba|cheese|munchkin|bengal|bulldog|mainecoon_base|werewolf|dokkaebi/.test(id)
    ) {
      return 'melee';
    }
    if (
      this.isGoldSupporter ||
      /rusblue|sphynx|persian|empress|poodle|fisher|baker|collie_lab|sapsal|nero|anubis|zeus|hades|yeomra|white_thorn|nine_tail|vampire/.test(id)
    ) {
      return 'magic';
    }
    return 'ranged';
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
    return Math.max(0.10, this.fireInterval / (rapidMult * odMult * this.speedBuffMultiplier));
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

  computeDamageFor(enemy, baseDamage) {
    if (this.hasAugment('execute') && enemy.hp / enemy.maxHp <= 0.4) {
      return { amount: baseDamage * 3, isExecute: true };
    }
    return { amount: baseDamage, isExecute: false };
  }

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

    // 특수 선형 관통 스킬 (아즈텍 투창 / [초월] 백구 조선 대장군 일월 참격 / 메카 관통 레이저)
    if (this.defId === 'dog_baekgu_general') {
      firePiercingSkillBeam({
        unit: this,
        originX,
        originY,
        angle: aimAngle,
        length: 1400,
        color: '#facc15',
        width: 24,
        ignoreArmorRatio: 1.0,
        enemies,
        track,
        effects,
        onEnemyKilled,
      });
      return;
    }

    if (this.defId === 'cat_savannah_aztec') {
      firePiercingSkillBeam({
        unit: this,
        originX,
        originY,
        angle: aimAngle,
        length: range * 1.45,
        color: '#facc15',
        width: 9,
        ignoreArmorRatio: 0.25,
        enemies,
        track,
        effects,
        onEnemyKilled,
      });
      return;
    }

    if (this.defId === 'dog_collie_mecha') {
      // 관통 레이저(방어 50% 무시) + 유도 미사일 동시 발사
      firePiercingSkillBeam({
        unit: this,
        originX,
        originY,
        angle: aimAngle,
        length: range * 1.25,
        color: '#f43f5e',
        width: 9,
        ignoreArmorRatio: 0.5,
        enemies,
        track,
        effects,
        onEnemyKilled,
      });
    }

    // 기관단총 3점사 (도베르만 야쿠자) 또는 3갈래 증강
    let angles = [aimAngle];
    if (hasSplit3 || this.defId === 'dog_doberman_yakuza') {
      angles = [aimAngle - 0.16, aimAngle, aimAngle + 0.16];
    }

    // [관통 레이저] 증강
    if (hasLaser && !this.isDobermanRocket) {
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
            if (killed && onEnemyKilled) onEnemyKilled(e, this);
            if (hasExplosive) {
              this._triggerSplash(pt.x, pt.y, e, enemies, track, effects, onEnemyKilled);
            }
          }
        }
      }
      return;
    }

    const speed = this.isDobermanRocket ? 490 : (overdrive ? 700 : 580);
    const isHighTier = this.grade === 'legendary' || this.grade === 'mythic';
    const radius = this.isDobermanRocket ? 12 : (isHighTier ? 7.5 : (overdrive ? 6.5 : 5));
    const midIdx = Math.floor(angles.length / 2);

    const facingRight = Math.cos(aimAngle) > 0.1;
    const muzzleX = this.isDobermanRocket ? originX + (facingRight ? 20 : -20) : originX + Math.cos(aimAngle) * 14;
    const muzzleY = this.isDobermanRocket ? originY - 4 : originY + Math.sin(aimAngle) * 14;

    if (effects) {
      const mStyle = this.motionStyle;
      const flashColor = this.isDobermanRocket
        ? '#fb923c'
        : (isHighTier ? '#facc15' : (overdrive ? '#22d3ee' : '#fde047'));
      if (mStyle === 'melee') {
        effects.spawnSlashArc(
          originX + Math.cos(aimAngle) * 18,
          originY + Math.sin(aimAngle) * 18,
          aimAngle,
          isHighTier ? 32 : 24,
          flashColor,
        );
      } else if (mStyle === 'magic') {
        effects.spawnCastRing(originX, originY, flashColor, isHighTier ? 30 : 22);
      } else {
        effects.spawnMuzzleFlash(muzzleX, muzzleY, aimAngle, flashColor, this.isDobermanRocket ? 18 : (isHighTier ? 16 : 13));
      }
    }

    angles.forEach((ang, idx) => {
      const isCenter = idx === midIdx;
      projectileManager.spawn({
        x: muzzleX,
        y: muzzleY,
        target: isCenter ? target : null,
        vx: isCenter ? 0 : Math.cos(ang) * speed,
        vy: isCenter ? 0 : Math.sin(ang) * speed,
        maxTravel: range * 1.3,
        damage: this.damage,
        speed,
        radius,
        unit: this,
        isOverdriveShot: overdrive || isHighTier,
        isPerfectShot: isPerfectShot || this.grade === 'mythic',
        hasExplosive,
        hasExecute,
        rocketType: this.isDobermanRocket ? 'dachshund' : null,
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
        if (killed && onEnemyKilled) onEnemyKilled(e, this);
      }
    }
  }

  /** 제빵사(웰시코기)·낚시꾼(스코티시) 공용 10초 준비/10초 효과 타이머: 굽기 완료 시 빵 결정, 효과 종료 시 즉시 다음 빵 굽기 */
  _updateOven(dt, slot, track) {
    this.ovenTimer += dt;
    if (this.ovenState === 'BAKING' && this.ovenTimer >= 10.0) {
      this.ovenTimer = 0;
      this.ovenState = 'BUFF_ACTIVE';
      const roll = Math.random();
      if (roll < 0.5) {
        // 그냥 크루아상 / 물고기: 인접 아군 공속 +30% (10초)
        this.currentBread = 'NORMAL';
        for (const s of track.slots) {
          if (!s.unit || s.unit === this) continue;
          if (Math.abs(s.row - slot.row) + Math.abs(s.col - slot.col) !== 1) continue;
          s.unit.tempSpeedBonus = Math.max(s.unit.tempSpeedBonus, 0.3);
          s.unit.tempSpeedTimer = Math.max(s.unit.tempSpeedTimer, 10.0);
        }
      } else if (roll < 0.75) {
        // 황금 크루아상 / 금 물고기: 즉시 +15G
        this.currentBread = 'GOLDEN';
        this.pendingGold += 15;
      } else {
        // 탄 크루아상 / 뼈만 남은 물고기: 본인 공격력 ×1.5 (10초)
        this.currentBread = 'BURNT';
        this.damage = Math.round(this.baseDamage * 1.5);
      }
    } else if (this.ovenState === 'BUFF_ACTIVE' && this.ovenTimer >= 10.0) {
      this.ovenTimer = 0;
      this.ovenState = 'BAKING';
      this.currentBread = null;
      this.damage = this.baseDamage;
    }
  }

  update(dt, slot, baseRange, enemies, track, projectileManager, rhythm, effects, onEnemyKilled) {
    if (this.defId === 'dog_corgi_baker' || this.defId === 'cat_scottish_fisher') this._updateOven(dt, slot, track);
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 7);
    if (this.tempSpeedTimer > 0) {
      this.tempSpeedTimer = Math.max(0, this.tempSpeedTimer - dt);
      if (this.tempSpeedTimer === 0) this.tempSpeedBonus = 0;
    }
    if (this.tempDmgTimer > 0) {
      this.tempDmgTimer = Math.max(0, this.tempDmgTimer - dt);
      if (this.tempDmgTimer === 0) this.tempDmgBonus = 0;
    }
    if (this.tempCritTimer > 0) {
      this.tempCritTimer = Math.max(0, this.tempCritTimer - dt);
      if (this.tempCritTimer === 0) this.tempCritBonus = 0;
    }

    const range = baseRange * this.rangeMult;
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

    // 주기적 발동형 고유 스킬 (설원의 냉기 여제 3초마다 광역 빙결 등)
    updatePeriodicUnitSkill(this, slot, dt, { enemies, track, effects });

    // [충격파 지진파] 증강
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
              if (onEnemyKilled) onEnemyKilled(e, this);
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
    this.warehouse = []; // 창고(무제한): { defId, stack, augments }
  }

  reset(track) {
    this.units = [];
    this.buffLinks = [];
    this._nextId = 1;
    this.warehouse = [];
    if (track) {
      for (const slot of track.slots) {
        slot.unit = null;
      }
    }
  }

  canPlaceOrStack(defId, track) {
    const def = UNIT_MAP[defId];
    if (!def) return false;
    const hasEmpty = track.slots.some((s) => !s.unit);
    if (hasEmpty) return true;
    return def.maxStack > 1 && track.slots.some((s) => s.unit && s.unit.defId === defId && s.unit.canStackMore);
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

  // 초반 안전장치: 이미 보드에 있고 더 겹칠 수 있는 일반/희귀 유닛 하나를 고른다
  pickDuplicateCandidate() {
    const c = this.units.filter((u) => (u.grade === 'common' || u.grade === 'rare') && u.canStackMore);
    return c.length ? c[Math.floor(Math.random() * c.length)].defId : null;
  }

  summonRandom(track, preferredSlot = null, faction = 'dog', wave = 99, luck = 0, forceDup = false) {
    const dupId = forceDup ? this.pickDuplicateCandidate() : null;
    const def = dupId ? UNIT_MAP[dupId] : rollSummonUnitDef(faction, wave, luck);
    if (!this.canPlaceOrStack(def.id, track)) return null;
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
    // 창고에 맡긴 유닛도 조합 재료로 인정
    for (const w of this.warehouse) {
      counts[w.defId] = (counts[w.defId] || 0) + w.stack;
    }
    return counts;
  }

  canCraftRecipe(recipe, counts = null) {
    const inv = counts || this.getInventoryCounts();
    return recipe.ingredients.every((ing) => (inv[ing.id] || 0) >= ing.count);
  }

  getCraftableRecipes(faction = null) {
    const inv = this.getInventoryCounts();
    const list = faction ? getRecipesForFaction(faction) : RECIPES;
    return list.filter((r) => this.canCraftRecipe(r, inv));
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

      // 필드 재료가 모자라면 창고에서 이어서 소모
      for (let wi = 0; wi < this.warehouse.length && need > 0; ) {
        const w = this.warehouse[wi];
        if (w.defId !== ing.id) { wi++; continue; }
        const take = Math.min(need, w.stack);
        for (const augId of w.augments) {
          if (inheritedAugments.length < MAX_UNIT_AUGMENTS) inheritedAugments.push(augId);
        }
        w.stack -= take;
        need -= take;
        if (w.stack <= 0) this.warehouse.splice(wi, 1); else wi++;
      }
    }

    // 판이 꽉 찼는데 재료를 창고에서만 썼다면 완성품은 창고로 (재료 증발 방지)
    if (!freedSlot && !this.canPlaceOrStack(recipe.resultId, track)) {
      this.warehouse.push({ defId: recipe.resultId, stack: 1, augments: inheritedAugments.slice() });
      return { slot: null, unit: null, placed: 1, toWarehouse: true, defId: recipe.resultId };
    }

    return this.addOrStackUnit(recipe.resultId, track, {
      preferredSlot: freedSlot,
      count: 1,
      inheritedAugments,
    });
  }

  /* ---------- 창고 ---------- */
  storeUnit(slot, track) {
    if (!slot || !slot.unit) return null;
    const u = slot.unit;
    const rec = { defId: u.defId, stack: u.stack, augments: [...u.augments] };
    this.removeUnit(slot, track);
    const max = UNIT_MAP[rec.defId].maxStack;
    const same = rec.augments.length === 0 && max > 1
      ? this.warehouse.find((w) => w.defId === rec.defId && w.augments.length === 0 && w.stack + rec.stack <= max)
      : null;
    if (same) same.stack += rec.stack; else this.warehouse.push(rec);
    return rec;
  }

  retrieveFromWarehouse(index, track, preferredSlot = null) {
    const rec = this.warehouse[index];
    if (!rec) return null;
    const res = this.addOrStackUnit(rec.defId, track, { preferredSlot, count: rec.stack, inheritedAugments: [...rec.augments] });
    if (!res || !res.placed) return null;
    if (res.placed >= rec.stack) this.warehouse.splice(index, 1);
    else { rec.stack -= res.placed; rec.augments = []; }
    return res;
  }

  warehouseSellValue(rec) {
    return GRADES[UNIT_MAP[rec.defId].grade].sellPerUnit * rec.stack;
  }

  sellFromWarehouse(index) {
    const rec = this.warehouse[index];
    if (!rec) return 0;
    const v = this.warehouseSellValue(rec);
    this.warehouse.splice(index, 1);
    return v;
  }

  // 리롤: 같은 등급(일반~전설)의 다른 유닛으로 교체. 마리 수 유지
  canReroll(unit) {
    return ['common', 'rare', 'epic', 'legendary'].includes(unit.grade);
  }

  rerollSlot(slot, track, faction) {
    const old = slot.unit;
    if (!old || !this.canReroll(old)) return null;
    const pool = (UNITS_BY_GRADE[old.grade] || []).filter((d) => d.side === faction && d.id !== old.defId);
    if (!pool.length) return null;
    const def = pool[Math.floor(Math.random() * pool.length)];
    const unit = new Unit(this._nextId++, { slotId: slot.id, defId: def.id, stack: old.stack });
    slot.unit = unit;
    this.units = this.units.filter((x) => x !== old);
    this.units.push(unit);
    this.recomputeAdjacencyBuffs(track);
    return { slot, unit };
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

    const hasBaekguGeneral = this.units.some((u) => u.defId === 'dog_baekgu_general');

    for (const u of this.units) {
      u.adjacentSupporterStacks = 0;
      // [초월] 백구(조선 대장군) 패시브 — 대장군의 위엄: 모든 개야치 아군 공속 +25%, 치피 +30%
      if (hasBaekguGeneral && (u.side === 'dog' || u.side === 'both')) {
        u.generalSpeedBonus = 0.25;
        u.generalCritDmgBonus = 0.30;
      } else {
        u.generalSpeedBonus = 0;
        u.generalCritDmgBonus = 0;
      }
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
   * 푸들 음파 링: 주변 아군 공속 +12% (2초) / 웰시코기 제빵사: 인접 아군 치명타 +15% (4초)
   */
  buffAdjacentAllies(sourceUnit, track, { speedBonus = 0, critBonus = 0, dmgBonus = 0, duration = 2.0 }) {
    const srcSlot = track.getSlotById(sourceUnit.slotId);
    if (!srcSlot) return;
    for (const s of track.slots) {
      if (!s.unit) continue;
      const dist = Math.abs(s.row - srcSlot.row) + Math.abs(s.col - srcSlot.col);
      if (dist <= 1) {
        if (speedBonus > 0) {
          s.unit.tempSpeedBonus = Math.max(s.unit.tempSpeedBonus, speedBonus);
          s.unit.tempSpeedTimer = Math.max(s.unit.tempSpeedTimer, duration);
        }
        if (dmgBonus > 0) {
          s.unit.tempDmgBonus = Math.max(s.unit.tempDmgBonus || 0, dmgBonus);
          s.unit.tempDmgTimer = Math.max(s.unit.tempDmgTimer || 0, duration);
        }
        if (critBonus > 0) {
          s.unit.tempCritBonus = Math.max(s.unit.tempCritBonus, critBonus);
          s.unit.tempCritTimer = Math.max(s.unit.tempCritTimer, duration);
        }
      }
    }
  }

  /** 제빵사 황금 크루아상 골드 수거 (매 프레임 game.js 에서 호출) */
  takeBakerGold(track) {
    const drops = [];
    for (const u of this.units) {
      if (u.pendingGold > 0) {
        const slot = track.getSlotById(u.slotId);
        drops.push({ fish: u.defId === 'cat_scottish_fisher', amount: u.pendingGold, x: slot?.cx ?? 0, y: slot?.cy ?? 0 });
        u.pendingGold = 0;
      }
    }
    return drops;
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
