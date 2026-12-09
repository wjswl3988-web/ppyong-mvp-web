/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) 기반 적 개체, 5웨이브 보스전, 넉백 저항 모듈
 */
export class Enemy {
  constructor(id, { distance = 0, speed = 120, radius = 11, maxHp = 100, isBoss = false } = {}) {
    this.id = id;
    this.distance = distance;
    this.speed = speed;
    this.radius = radius;
    this.isBoss = isBoss;

    this.maxHp = maxHp;
    this.hp = maxHp;
    this.isDead = false;
    this.hitFlashTimer = 0;

    this.knockbackRemaining = 0;
    this.knockbackTrailTimer = 0;
  }

  update(dt, track) {
    if (this.isDead) return;

    if (this.knockbackRemaining > 0.2) {
      const pushStep = Math.min(this.knockbackRemaining, Math.max(420, this.knockbackRemaining * 11) * dt);
      this.distance = Math.max(0, this.distance - pushStep);
      this.knockbackRemaining = Math.max(0, this.knockbackRemaining - pushStep);
      if (this.distance === 0) {
        this.knockbackRemaining = 0;
      }
    } else {
      this.knockbackRemaining = 0;
      this.distance = track.normalizeDistance(this.distance + this.speed * dt);
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
    if (this.knockbackTrailTimer > 0) {
      this.knockbackTrailTimer = Math.max(0, this.knockbackTrailTimer - dt);
    }
  }

  takeDamage(amount) {
    if (this.isDead) return false;

    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.09;

    if (this.hp <= 0) {
      this.isDead = true;
      return true;
    }
    return false;
  }

  /**
   * 트랙 넉백 적용
   * - 보스는 일반 넉백에 강한 저항력(20%만 적용)
   * - 피버 타임 PERFECT 뿅망치(isPerfectHammer = true)에는 저항을 뚫고 크게 밀려남(85% 적용)
   */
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
  constructor({ baseSpawnInterval = 0.85, baseSpeed = 120, baseMaxHp = 100 } = {}) {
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
    return Math.max(0.24, this.baseSpawnInterval * Math.pow(0.88, this.wave - 1));
  }

  get currentMaxHp() {
    return Math.round(this.baseMaxHp * Math.pow(1.3, this.wave - 1));
  }

  spawnOne(track, distanceOffset = 0) {
    const startDist = track.normalizeDistance(distanceOffset);
    const enemy = new Enemy(this._nextId++, {
      distance: startDist,
      speed: this.baseSpeed + (this.wave - 1) * 4,
      radius: 11,
      maxHp: this.currentMaxHp,
      isBoss: false,
    });
    this.enemies.push(enemy);
    return enemy;
  }

  /**
   * 5의 배수 웨이브(5, 10, 15...) 전용 거대 BOSS 스폰
   */
  spawnBoss(track) {
    const bossHp = Math.round(this.currentMaxHp * 16);
    const boss = new Enemy(this._nextId++, {
      distance: 0,
      speed: Math.round((this.baseSpeed + (this.wave - 1) * 3) * 0.72),
      radius: 30, // 일반 적(11px) 대비 약 3배 크기
      maxHp: bossHp,
      isBoss: true,
    });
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

  update(dt, track) {
    const interval = this.currentSpawnInterval;
    this.spawnTimer += dt;
    while (this.spawnTimer >= interval) {
      this.spawnTimer -= interval;
      this.spawnOne(track, 0);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].update(dt, track);
    }

    this.removeDeadEnemies();
  }

  get count() {
    return this.enemies.length;
  }
}
