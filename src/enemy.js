/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) + 풀 상태이상 엔진
 *
 * 지원 상태이상:
 * - 스턴(stunTimer): 이동 불가
 * - 빙결(freezeTimer) & 둔화(slowTimer, slowAmount, chillHits): 이속 -15%~35%, 누적 시 1.5초 완전 빙결
 * - 방어력 & 방깎(baseArmor, armorShred, timedArmorShred): 받는 피해 % 계산 + 방어 무시 지원
 * - 출혈(bleedStacks, bleedTimer): 초당 최대 체력 비례 고정 도트 피해
 * - 모래바람 도트(sandDotTimer, sandDotDps)
 * - 받는 피해 증가 표식(vulnTimer, vulnBonus) & 현상수배(wantedBounty: 처치 시 +50G)
 */
export class Enemy {
  constructor(id, { distance = 0, speed = 120, radius = 11, maxHp = 100, armor = 10, isBoss = false, kind = 'mouse', bonusGold = 0 } = {}) {
    this.id = id;
    this.kind = kind; // mouse(태엽 쥐) / vacuum(로봇청소기) / snack(황금 간식·보너스) / bath(거품 괴물·보스)
    this.bonusGold = bonusGold;
    this.distance = distance;
    this.speed = speed;
    this.radius = radius;
    this.isBoss = isBoss;

    this.maxHp = maxHp;
    this.hp = maxHp;
    this.baseArmor = armor;
    this.permArmorShred = 0;
    this.timedArmorShred = 0;
    this.timedArmorTimer = 0;

    this.isDead = false;
    this.hitFlashTimer = 0;

    this.knockbackRemaining = 0;
    this.knockbackTrailTimer = 0;

    // 상태이상
    this.stunTimer = 0;
    this.freezeTimer = 0;
    this.slowTimer = 0;
    this.slowAmount = 0; // 0 ~ 0.5
    this.chillHits = 0;

    this.bleedStacks = 0;
    this.bleedTimer = 0;
    this._bleedTick = 0;

    this.sandDotTimer = 0;
    this.sandDotDps = 0;
    this._sandTick = 0;

    this.vulnTimer = 0;
    this.vulnBonus = 0; // 0.05 ~ 0.30
    this.wantedBounty = 0; // 서부 보안관 현상수배 (+50G)
  }

  get effectiveArmor() {
    return this.baseArmor - this.permArmorShred - (this.timedArmorTimer > 0 ? this.timedArmorShred : 0);
  }

  get isStunned() {
    return this.stunTimer > 0;
  }

  get isFrozen() {
    return this.freezeTimer > 0;
  }

  get isSlowed() {
    return this.slowTimer > 0 || this.freezeTimer > 0;
  }

  applyStun(duration) {
    if (this.isDead || duration <= 0) return;
    const eff = this.isBoss ? duration * 0.45 : duration;
    this.stunTimer = Math.max(this.stunTimer, eff);
  }

  applyFreeze(duration = 1.5) {
    if (this.isDead || duration <= 0) return;
    const eff = this.isBoss ? duration * 0.55 : duration;
    this.freezeTimer = Math.max(this.freezeTimer, eff);
    this.chillHits = 0;
  }

  applySlow(amount, duration, { addChillStack = false, freezeAt = 4 } = {}) {
    if (this.isDead) return;
    this.slowAmount = Math.max(this.slowAmount, Math.min(0.55, amount));
    this.slowTimer = Math.max(this.slowTimer, duration);
    if (addChillStack) {
      this.chillHits += 1;
      if (this.chillHits >= freezeAt) {
        this.applyFreeze(1.5);
      }
    }
  }

  applyArmorShred(amount, duration = 0) {
    if (this.isDead || amount <= 0) return;
    if (duration <= 0) {
      this.permArmorShred = Math.min(80, Math.max(this.permArmorShred, amount));
    } else {
      this.timedArmorShred = Math.max(this.timedArmorShred, amount);
      this.timedArmorTimer = Math.max(this.timedArmorTimer, duration);
    }
  }

  applyBleed(stacks = 1, duration = 4.0) {
    if (this.isDead) return;
    this.bleedStacks = Math.min(8, this.bleedStacks + stacks);
    this.bleedTimer = Math.max(this.bleedTimer, duration);
  }

  applySandDot(dps, duration = 2.5) {
    if (this.isDead) return;
    this.sandDotDps = Math.max(this.sandDotDps, dps);
    this.sandDotTimer = Math.max(this.sandDotTimer, duration);
  }

  applyVulnerability(bonus, duration = 2.5) {
    if (this.isDead) return;
    this.vulnBonus = Math.max(this.vulnBonus, bonus);
    this.vulnTimer = Math.max(this.vulnTimer, duration);
  }

  applyWanted(bounty = 50) {
    if (this.isDead) return;
    this.applyVulnerability(0.30, 8.0);
    this.wantedBounty = Math.max(this.wantedBounty, bounty);
  }

  update(dt, track, onDotKill = null) {
    if (this.isDead) return;

    // 보스 재생
    if (this.regenPct > 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * this.regenPct * dt);

    // 상태이상 타이머 갱신
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.freezeTimer > 0) this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
      if (this.slowTimer === 0) this.slowAmount = 0;
    }
    if (this.timedArmorTimer > 0) {
      this.timedArmorTimer = Math.max(0, this.timedArmorTimer - dt);
      if (this.timedArmorTimer === 0) this.timedArmorShred = 0;
    }
    if (this.vulnTimer > 0) {
      this.vulnTimer = Math.max(0, this.vulnTimer - dt);
      if (this.vulnTimer === 0) this.vulnBonus = 0;
    }

    // 출혈: 초당 최대 체력 비례 고정 도트 피해
    if (this.bleedTimer > 0 && this.bleedStacks > 0) {
      this.bleedTimer = Math.max(0, this.bleedTimer - dt);
      this._bleedTick += dt;
      if (this._bleedTick >= 0.5) {
        this._bleedTick -= 0.5;
        const pct = this.isBoss ? 0.004 : 0.015;
        const dmg = Math.max(3, this.maxHp * pct * this.bleedStacks * 0.5);
        if (this.takeDamage(dmg, { ignoreArmorRatio: 1.0, silentFlash: true })) {
          if (onDotKill) onDotKill(this);
          return;
        }
      }
      if (this.bleedTimer === 0) this.bleedStacks = 0;
    }

    // 모래바람 도트
    if (this.sandDotTimer > 0) {
      this.sandDotTimer = Math.max(0, this.sandDotTimer - dt);
      this._sandTick += dt;
      if (this._sandTick >= 0.5) {
        this._sandTick -= 0.5;
        if (this.takeDamage(this.sandDotDps * 0.5, { silentFlash: true })) {
          if (onDotKill) onDotKill(this);
          return;
        }
      }
    }

    // 이동 / 넉백 처리
    if (this.knockbackRemaining > 0.2) {
      const pushStep = Math.min(this.knockbackRemaining, Math.max(420, this.knockbackRemaining * 11) * dt);
      this.distance = Math.max(0, this.distance - pushStep);
      this.knockbackRemaining = Math.max(0, this.knockbackRemaining - pushStep);
      if (this.distance === 0) this.knockbackRemaining = 0;
    } else if (!this.isStunned && !this.isFrozen) {
      this.knockbackRemaining = 0;
      const moveMult = Math.max(0.35, 1 - this.slowAmount);
      this.distance = track.normalizeDistance(this.distance + this.speed * moveMult * dt);
    }

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.knockbackTrailTimer > 0) this.knockbackTrailTimer = Math.max(0, this.knockbackTrailTimer - dt);
  }

  /**
   * 방어력 + 받는 피해 증가 표식 반영 피격 처리
   */
  takeDamage(rawAmount, { ignoreArmorRatio = 0, silentFlash = false } = {}) {
    if (this.isDead || rawAmount <= 0) return false;

    const effArmor = this.effectiveArmor * (1 - Math.max(0, Math.min(1, ignoreArmorRatio)));
    let armorMult = 1;
    if (effArmor >= 0) {
      armorMult = 100 / (100 + effArmor);
    } else {
      armorMult = 1 + Math.min(0.65, -effArmor / 100);
    }

    const vulnMult = 1 + (this.vulnTimer > 0 ? this.vulnBonus : 0);
    const finalDmg = Math.max(1, rawAmount * armorMult * vulnMult);

    this.hp = Math.max(0, this.hp - finalDmg);
    if (!silentFlash) this.hitFlashTimer = 0.085;

    if (this.hp <= 0) {
      this.isDead = true;
      return true;
    }
    return false;
  }

  applyKnockback(amount, { isPerfectHammer = false } = {}) {
    if (this.isDead || amount <= 0) return;
    let effective = amount;
    if (this.isBoss) {
      effective = isPerfectHammer ? amount * 0.85 : amount * 0.18;
    }
    this.knockbackRemaining = Math.min(360, this.knockbackRemaining + effective);
    this.knockbackTrailTimer = 0.26;
  }
}

export class EnemyManager {
  static HP_GROWTH = 1.17; // 웨이브당 체력 증가율
  static DIFF_RAMP_WAVES = 8; // 난이도 배수가 100% 적용되는 웨이브
  constructor({ baseSpawnInterval = 0.85, baseSpeed = 120, baseMaxHp = 100, diffHp = 1 } = {}) {
    this.diffHp = diffHp;
    this.baseSpawnInterval = baseSpawnInterval;
    this.baseSpeed = baseSpeed;
    this.baseMaxHp = baseMaxHp;

    this.wave = 1;
    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  reset() {
    this.wave = 1;
    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  setWave(wave) {
    this.wave = Math.max(1, wave);
    this.spawnTimer = 0;
  }

  get currentSpawnInterval() {
    return Math.max(0.3, this.baseSpawnInterval * Math.pow(0.93, this.wave - 1));
  }

  // 난이도 배수는 초반(1~RAMP웨이브)에 서서히 적용 → 어려움/악몽 초반 절벽 방지
  get diffRamp() {
    return Math.min(1, (this.wave - 1) / EnemyManager.DIFF_RAMP_WAVES);
  }

  get currentMaxHp() {
    const m = 1 + ((this.diffHp ?? 1) - 1) * this.diffRamp;
    return Math.round(this.baseMaxHp * m * (this.ruleHp ?? 1) * Math.pow(this.hpGrowth ?? EnemyManager.HP_GROWTH, this.wave - 1));
  }

  spawnOne(track, distanceOffset = 0) {
    const startDist = track.normalizeDistance(distanceOffset);
    // 황금 간식(보너스) 4%: 조금 빠르고 약하지만 처치 시 +10G / 나머지는 태엽 쥐 60% · 로봇청소기 40% (능력치 동일)
    const roll = Math.random();
    const isSnack = roll < 0.04;
    const kind = isSnack ? 'snack' : (roll < 0.64 ? 'mouse' : 'vacuum');
    const enemy = new Enemy(this._nextId++, {
      distance: startDist,
      speed: (this.baseSpeed + (this.wave - 1) * 4) * (isSnack ? 1.3 : 1),
      radius: kind === 'vacuum' ? 13 : 11,
      maxHp: Math.round(this.currentMaxHp * (isSnack ? 0.6 : 1)),
      armor: 8 + this.wave * 2,
      isBoss: false,
      kind,
      bonusGold: isSnack ? 10 : 0,
    });
    this.enemies.push(enemy);
    return enemy;
  }

  // 보스마다 개성: 10 질주 / 20 철갑 / 30 재생 / 40 광폭(전부)
  static bossTrait(wave) {
    if (wave >= 40) return { id: 'berserk', label: '광폭 — 빠르고 단단하고 회복까지!', speed: 1.2, armor: 30, regen: 0.003 };
    if (wave >= 30) return { id: 'regen', label: '재생 — 시간이 지나면 체력을 회복해요', speed: 1, armor: 0, regen: 0.005 };
    if (wave >= 20) return { id: 'iron', label: '철갑 — 방어력이 아주 높아요', speed: 1, armor: 45, regen: 0 };
    return { id: 'rush', label: '질주 — 평소보다 훨씬 빨라요', speed: 1.45, armor: 0, regen: 0 };
  }

  spawnBoss(track) {
    const trait = EnemyManager.bossTrait(this.wave);
    const bossHp = Math.round(this.currentMaxHp * 13);
    const boss = new Enemy(this._nextId++, {
      distance: 0,
      speed: Math.round((this.baseSpeed + (this.wave - 1) * 3) * 0.72 * trait.speed),
      radius: 30,
      maxHp: bossHp,
      armor: 32 + this.wave * 4 + trait.armor,
      isBoss: true,
      kind: 'bath',
    });
    boss.trait = trait;
    boss.regenPct = trait.regen;
    this.enemies.push(boss);
    return boss;
  }

  spawnBurst(track, count) {
    const spacing = 16;
    for (let i = 0; i < count; i++) {
      this.spawnOne(track, i * spacing);
    }
  }

  removeDeadEnemies() {
    if (this.enemies.length === 0) return;
    this.enemies = this.enemies.filter((e) => !e.isDead);
  }

  update(dt, track, onDotKill = null) {
    const interval = this.currentSpawnInterval;
    this.spawnTimer += dt;
    while (this.spawnTimer >= interval) {
      this.spawnTimer -= interval;
      this.spawnOne(track, 0);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].update(dt, track, onDotKill);
    }

    this.removeDeadEnemies();
  }

  get count() {
    return this.enemies.length;
  }
}
