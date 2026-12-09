/**
 * Enemy & EnemyManager — 1차원 트랙 거리(distance) 기반 적 개체, HP/피격, 스폰 관리 모듈
 *
 * Quest 1-2 확장:
 * - maxHp / hp / hitFlashTimer / isDead 추가
 * - takeDamage(amount) 피격 및 처치 처리 분리
 * - applyKnockback(amount, track) 메서드 준비 (Quest 1-4 바로 연동 가능)
 * - 시간에 따른 최대 HP 기본 스케일링 변수(hpScalePerSecond) 적용
 */
export class Enemy {
  constructor(id, { distance = 0, speed = 115, radius = 11, maxHp = 100 } = {}) {
    this.id = id;
    this.distance = distance;
    this.speed = speed;
    this.radius = radius;

    this.maxHp = maxHp;
    this.hp = maxHp;
    this.isDead = false;
    this.hitFlashTimer = 0;
  }

  update(dt, track) {
    if (this.isDead) return;

    this.distance = track.normalizeDistance(this.distance + this.speed * dt);

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    }
  }

  /**
   * 피격 처리 (Hit Flash 발동 + HP 감소 + 사망 판정)
   */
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
   * Quest 1-4 트랙 넉백용 메서드
   * distance를 뒤로 밀어내며, track이 주어지면 즉시 정규화
   */
  applyKnockback(amount, track = null) {
    if (this.isDead) return;
    this.distance -= amount;
    if (track) {
      this.distance = track.normalizeDistance(this.distance);
    }
  }
}

export class EnemyManager {
  constructor({
    spawnInterval = 0.8,
    baseSpeed = 120,
    baseMaxHp = 100,
    hpScalePerSecond = 0.015, // 초당 +1.5% 최대 체력 증가 (60초 경과 시 +90%)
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

  /**
   * 현재 생존 시간 기준 스케일링된 적 최대 HP 계산
   */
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

  /**
   * 디버그 버튼용 다중 즉시 소환
   */
  spawnBurst(track, count, elapsedTime = 0) {
    const spacing = 16;
    for (let i = 0; i < count; i++) {
      this.spawnOne(track, i * spacing, elapsedTime);
    }
  }

  /**
   * HP가 0 이하인 적 즉시 제거
   */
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
