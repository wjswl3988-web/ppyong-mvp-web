/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) 기반 적 개체, HP/피격, 부드러운 트랙 넉백 모듈
 *
 * Quest 1-4 업데이트:
 * - applyKnockback(amount): distance를 스폰 지점(0) 이상으로 클램핑하며 부드럽게 뒤로 밀려나게 처리
 * - knockbackTrailTimer: 밀려나는 동안 잔상 렌더링용 타이머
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

    // 부드러운 트랙 넉백 상태
    this.knockbackRemaining = 0;
    this.knockbackTrailTimer = 0;
  }

  update(dt, track) {
    if (this.isDead) return;

    if (this.knockbackRemaining > 0.2) {
      // 넉백 중에는 부드럽게 뒤쪽(distance 감소)으로 밀림 — 단 0 미만(스폰 지점 뒤)으로 넘어가지 않도록 클램핑
      const pushStep = Math.min(this.knockbackRemaining, Math.max(240, this.knockbackRemaining * 9.5) * dt);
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
   * Quest 1-4 부드러운 트랙 넉백 적용 (0 이상 클램핑은 update에서 처리)
   */
  applyKnockback(amount) {
    if (this.isDead || amount <= 0) return;
    // 연타로 넉백이 겹쳐도 자연스럽게 누적 (단 과도한 단일 프레임 튐 방지 상한)
    this.knockbackRemaining = Math.min(180, this.knockbackRemaining + amount);
    this.knockbackTrailTimer = 0.22;
  }
}

export class EnemyManager {
  constructor({
    spawnInterval = 0.8,
    baseSpeed = 120,
    baseMaxHp = 100,
    hpScalePerSecond = 0.015,
  } = {}) {
    this.spawnInterval = spawnInterval;
    this.baseSpeed = baseSpeed;
    this.baseMaxHp = baseMaxHp;
    this.hpScalePerSecond = hpScalePerSecond;

    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  reset() {
    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  getScaledMaxHp(elapsedTime = 0) {
    return Math.round(this.baseMaxHp * (1 + elapsedTime * this.hpScalePerSecond));
  }

  spawnOne(track, distanceOffset = 0, elapsedTime = 0) {
    const startDist = track.normalizeDistance(distanceOffset);
    const enemy = new Enemy(this._nextId++, {
      distance: startDist,
      speed: this.baseSpeed,
      radius: 11,
      maxHp: this.getScaledMaxHp(elapsedTime),
    });
    this.enemies.push(enemy);
    return enemy;
  }

  spawnBurst(track, count, elapsedTime = 0) {
    const spacing = 16;
    for (let i = 0; i < count; i++) {
      this.spawnOne(track, i * spacing, elapsedTime);
    }
  }

  removeDeadEnemies() {
    if (this.enemies.length === 0) return;
    this.enemies = this.enemies.filter((e) => !e.isDead);
  }

  update(dt, track, elapsedTime = 0) {
    this.spawnTimer += dt;
    while (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer -= this.spawnInterval;
      this.spawnOne(track, 0, elapsedTime);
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
