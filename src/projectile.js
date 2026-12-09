/**
 * Projectile & ProjectileManager — 아군 유닛 자동 사격 투사체 모듈
 */
export class Projectile {
  constructor({ x, y, target, damage = 35, speed = 560, radius = 5 }) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.damage = damage;
    this.speed = speed;
    this.radius = radius;
    this.alive = true;

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  update(dt, track) {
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
        this.target.takeDamage(this.damage);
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

  update(dt, track) {
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt, track);
    }
    if (this.projectiles.length > 0) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }
  }
}
