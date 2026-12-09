/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) 기반 적 개체, 웨이브별 스폰/HP 스케일링, 트랙 넉백 모듈
 */
export class Enemy {
  constructor(id, { distance = 0, speed = 120, radius = 11, maxHp = 100 } = {}) {
    this.id = id;
    this.distance = distance;
    this.speed = speed;
    this.radius = radius;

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

  applyKnockback(amount) {
    if (this.isDead || amount <= 0) return;
    this.knockbackRemaining = Math.min(340, this.knockbackRemaining + amount);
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

  /**
   * 웨이브가 오를수록 스폰 주기 단축 (Wave 1: 0.85s -> Wave 5: ~0.50s -> 최소 0.24s)
   */
  get currentSpawnInterval() {
    return Math.max(0.24, this.baseSpawnInterval * Math.pow(0.88, this.wave - 1));
  }

  /**
   * 웨이브가 오를수록 최대 체력 증가 (Wave 1: 100 -> Wave 2: 130 -> Wave 3: 169...)
   */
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
    });
    this.enemies.push(enemy);
    return enemy;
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
