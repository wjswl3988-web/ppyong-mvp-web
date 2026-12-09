/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) 기반 적 개체 및 스폰 관리 모듈
 *
 * 추후 넉백 기능 확장 대비:
 * - enemy.applyKnockback(distanceDelta)로 distance를 부드럽게 뒤로 밀어낼 수 있음
 */
export class Enemy {
  constructor(id, { distance = 0, speed = 115, radius = 12 } = {}) {
    this.id = id;
    this.distance = distance;
    this.speed = speed;
    this.radius = radius;

    // 추후 트랙 넉백 연동용 속도 값
    this.knockbackVelocity = 0;
  }

  update(dt, track) {
    let delta = this.speed * dt;

    if (this.knockbackVelocity > 0.5) {
      delta -= this.knockbackVelocity * dt;
      this.knockbackVelocity *= Math.pow(0.04, dt);
      if (this.knockbackVelocity < 0.5) this.knockbackVelocity = 0;
    }

    this.distance = track.normalizeDistance(this.distance + delta);
  }

  /**
   * 추후 리듬 뿅망치/스킬 넉백 호출용 훅
   */
  applyKnockback(impulseSpeed) {
    this.knockbackVelocity = Math.max(this.knockbackVelocity, impulseSpeed);
  }
}

export class EnemyManager {
  constructor({ spawnInterval = 0.8, baseSpeed = 115 } = {}) {
    this.spawnInterval = spawnInterval;
    this.baseSpeed = baseSpeed;
    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  reset() {
    this.enemies = [];
    this.spawnTimer = 0;
    this._nextId = 1;
  }

  spawnOne(track, distanceOffset = 0) {
    const startDist = track.normalizeDistance(distanceOffset);
    const enemy = new Enemy(this._nextId++, {
      distance: startDist,
      speed: this.baseSpeed,
      radius: 11,
    });
    this.enemies.push(enemy);
    return enemy;
  }

  /**
   * 디버그 버튼용 다중 즉시 소환 (겹쳐 보이지 않도록 스폰 지점 앞뒤로 살짝 간격 배치)
   */
  spawnBurst(track, count) {
    const spacing = 16;
    for (let i = 0; i < count; i++) {
      this.spawnOne(track, i * spacing);
    }
  }

  update(dt, track) {
    this.spawnTimer += dt;
    while (this.spawnTimer >= this.spawnInterval) {
      this.spawnTimer -= this.spawnInterval;
      this.spawnOne(track, 0);
    }

    for (let i = 0; i < this.enemies.length; i++) {
      this.enemies[i].update(dt, track);
    }
  }

  get count() {
    return this.enemies.length;
  }
}
