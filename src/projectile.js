/**
 * Projectile & ProjectileManager — 유도탄 + 3갈래 직선 분열탄 + 광역 폭발탄 + 처형자 치명타 지원
 */
export class Projectile {
  constructor({
    x,
    y,
    target = null,
    vx = 0,
    vy = 0,
    maxTravel = 340,
    damage = 35,
    speed = 560,
    radius = 5,
    isOverdriveShot = false,
    isPerfectShot = false,
    hasExplosive = false,
    hasExecute = false,
    rocketType = null,
  }) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.vx = vx;
    this.vy = vy;
    this.isDirectional = !target;
    this.traveled = 0;
    this.maxTravel = maxTravel;

    this.damage = damage;
    this.speed = speed;
    this.radius = radius;
    this.isOverdriveShot = isOverdriveShot;
    this.isPerfectShot = isPerfectShot;
    this.hasExplosive = hasExplosive;
    this.hasExecute = hasExecute;
    this.rocketType = rocketType; // 'dachshund' 등 전용 투사체 스프라이트
    this.angle = Math.atan2(vy, vx);
    this.trailTimer = 0;
    this.alive = true;

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  _applyHit(enemy, hitX, hitY, enemies, track, effects, rhythm, onEnemyKilled) {
    const isExec = this.hasExecute && enemy.hp / enemy.maxHp <= 0.4;
    const dmg = isExec ? this.damage * 3 : this.damage;
    const killed = enemy.takeDamage(dmg);

    if (isExec && effects) {
      effects.spawnFloatingText(hitX, hitY - 16, 'EXEC!', '#f43f5e', 13);
    }

    if (this.isOverdriveShot) {
      if (effects) effects.spawnOverdriveSpark(hitX, hitY);
    } else if (rhythm) {
      rhythm.addFeverGauge(killed ? 8.5 : 2.5);
    }

    if (killed && onEnemyKilled) {
      onEnemyKilled(enemy);
    }

    // 닥스훈트 로켓 명중 시 소형 폭발 충격파 + 미세 넉백
    if (this.rocketType === 'dachshund') {
      if (!killed) {
        enemy.applyKnockback(22, { isPerfectHammer: false });
      }
      if (effects && !this.hasExplosive) {
        effects.spawnExplosion(hitX, hitY, 48);
      }
    }

    // [광역 폭발탄]: 주변 반경 내 모든 적에게 스플래시 데미지 + 붉은 폭발 이펙트
    if (this.hasExplosive) {
      const splashRadius = 68;
      const splashSq = splashRadius * splashRadius;
      const splashDmg = Math.round(this.damage * 0.65);

      if (effects) effects.spawnExplosion(hitX, hitY, splashRadius);

      for (let i = 0; i < enemies.length; i++) {
        const other = enemies[i];
        if (other.isDead || other === enemy) continue;
        const pt = track.getPointAtDistance(other.distance);
        const dx = pt.x - hitX;
        const dy = pt.y - hitY;
        if (dx * dx + dy * dy <= splashSq) {
          const splashExec = this.hasExecute && other.hp / other.maxHp <= 0.4;
          const sKilled = other.takeDamage(splashExec ? splashDmg * 3 : splashDmg);
          if (splashExec && effects) {
            effects.spawnFloatingText(pt.x, pt.y - 14, 'EXEC!', '#f43f5e', 11);
          }
          if (sKilled && onEnemyKilled) onEnemyKilled(other);
        }
      }
    }
  }

  update(dt, track, enemies, effects, rhythm, onEnemyKilled) {
    if (!this.alive) return;

    // 1. 직선 분열탄 (3갈래 좌/우 사이드 샷)
    if (this.isDirectional) {
      const stepX = this.vx * dt;
      const stepY = this.vy * dt;
      this.x += stepX;
      this.y += stepY;
      this.traveled += Math.hypot(stepX, stepY);

      if (this.traveled >= this.maxTravel) {
        this.alive = false;
        return;
      }

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.isDead) continue;
        const pt = track.getPointAtDistance(e.distance);
        const dx = pt.x - this.x;
        const dy = pt.y - this.y;
        const hitR = e.radius + this.radius + 3;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this._applyHit(e, pt.x, pt.y, enemies, track, effects, rhythm, onEnemyKilled);
          this.alive = false;
          return;
        }
      }
      return;
    }

    // 2. 타겟 유도탄 (중앙 메인 샷)
    if (this.target && !this.target.isDead) {
      const pt = track.getPointAtDistance(this.target.distance);
      this.lastTargetX = pt.x;
      this.lastTargetY = pt.y;
    }

    const dx = this.lastTargetX - this.x;
    const dy = this.lastTargetY - this.y;
    const dist = Math.hypot(dx, dy);
    const step = this.speed * dt;
    const hitRadius = (this.target ? this.target.radius : 6) + this.radius;

    if (dist <= step + hitRadius * 0.5) {
      if (this.target && !this.target.isDead) {
        this._applyHit(
          this.target,
          this.lastTargetX,
          this.lastTargetY,
          enemies,
          track,
          effects,
          rhythm,
          onEnemyKilled,
        );
      }
      this.alive = false;
      return;
    }

    this.angle = Math.atan2(dy, dx);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;

    // 닥스훈트 로켓 비행 중 꽁무니 불꽃·연기 파티클
    if (this.rocketType === 'dachshund' && effects) {
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.022;
        effects.spawnRocketTrail(this.x, this.y, this.angle);
      }
    }
  }
}

export class ProjectileManager {
  constructor() {
    this.projectiles = [];
  }

  reset() {
    this.projectiles = [];
  }

  spawn(config) {
    const proj = new Projectile(config);
    this.projectiles.push(proj);
    return proj;
  }

  update(dt, track, enemies, effects, rhythm, onEnemyKilled) {
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt, track, enemies, effects, rhythm, onEnemyKilled);
    }
    if (this.projectiles.length > 0) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }
  }
}
