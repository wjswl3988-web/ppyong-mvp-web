/**
 * Projectile & ProjectileManager — 자동 사격 피버 게이지 충전 + 피버 넉백 명중 처리 모듈
 */
export class Projectile {
  constructor({
    x,
    y,
    target,
    damage = 35,
    speed = 560,
    radius = 5,
    isOverdriveShot = false,
    isPerfectShot = false,
    knockbackAmount = 0,
    comboAtFire = 0,
  }) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.damage = damage;
    this.speed = speed;
    this.radius = radius;
    this.isOverdriveShot = isOverdriveShot;
    this.isPerfectShot = isPerfectShot;
    this.knockbackAmount = knockbackAmount;
    this.comboAtFire = comboAtFire;
    this.alive = true;

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  update(dt, track, effects, rhythm) {
    if (!this.alive) return;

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
        const killed = this.target.takeDamage(this.damage);

        if (this.isOverdriveShot) {
          // 피버 강화 탄환: 트랙 넉백 + 타격감 연출(파편/흔들림/충격파)
          if (!killed && this.knockbackAmount > 0) {
            this.target.applyKnockback(this.knockbackAmount);
          }
          if (effects) {
            effects.spawnKnockbackImpact(this.lastTargetX, this.lastTargetY, {
              isPerfect: this.isPerfectShot,
              combo: this.comboAtFire,
            });
          }
        } else if (rhythm) {
          // 일반 자동 사격: 타격(+2.5%) 및 처치(+6%)로 피버 게이지 충전
          rhythm.addFeverGauge(killed ? 8.5 : 2.5);
        }
      }
      this.alive = false;
      return;
    }

    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;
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

  update(dt, track, effects, rhythm) {
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt, track, effects, rhythm);
    }
    if (this.projectiles.length > 0) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }
  }
}
