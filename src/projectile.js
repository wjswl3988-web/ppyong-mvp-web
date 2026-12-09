/**
 * Projectile & ProjectileManager — 18칸 아군 유닛 자동 사격(집중 포화) & 피버 게이지 충전 모듈
 *
 * 변경:
 * - 트랙 넉백은 주인공 뿅망치 내려찍기(HeroDuo)로 전담
 * - 아군 유닛은 피버 타임 중에도 공속 1.5배 집중 포화로 뭉친 적 무리를 섬멸하는 시너지 유지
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
  }) {
    this.x = x;
    this.y = y;
    this.target = target;
    this.damage = damage;
    this.speed = speed;
    this.radius = radius;
    this.isOverdriveShot = isOverdriveShot;
    this.isPerfectShot = isPerfectShot;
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
          if (effects) {
            effects.spawnOverdriveSpark(this.lastTargetX, this.lastTargetY);
          }
        } else if (rhythm) {
          // 일반 자동 사격 타격/처치로 피버 게이지 충전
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
