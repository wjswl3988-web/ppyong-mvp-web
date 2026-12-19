import { applyUnitSkillOnHit } from './skills.js';

/**
 * Projectile & ProjectileManager — 42종 고유 스킬 명중 처리 + 닥스훈트 로켓 트레일/폭발 모듈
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
    unit = null,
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
    this.unit = unit;
    this.isOverdriveShot = isOverdriveShot;
    this.isPerfectShot = isPerfectShot;
    this.hasExplosive = hasExplosive;
    this.hasExecute = hasExecute;
    this.rocketType = rocketType;
    this.angle = Math.atan2(vy, vx);
    this.trailTimer = 0;
    this.trail = [];
    this.alive = true;

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  _applyHit(enemy, hitX, hitY, enemies, track, effects, ctx) {
    let baseDmg = this.damage;
    const isExecAug = this.hasExecute && enemy.hp / enemy.maxHp <= 0.4;
    if (isExecAug) baseDmg *= 3;

    let ignoreArmorRatio = 0;
    let isCrit = false;
    let executeKill = false;
    let extraTag = null;

    if (this.unit) {
      const skillRes = applyUnitSkillOnHit({
        unit: this.unit,
        target: enemy,
        hitX,
        hitY,
        baseDamage: baseDmg,
        enemies,
        track,
        effects,
        gameGold: ctx?.gameGold ?? 0,
        onBonusGold: ctx?.onBonusGold,
        onEnemyKilled: ctx?.onEnemyKilled,
        onAllySpeedPulse: ctx?.onAllySpeedPulse,
        onAdjCritPulse: ctx?.onAdjCritPulse,
      });
      baseDmg = skillRes.damage;
      ignoreArmorRatio = skillRes.ignoreArmorRatio;
      isCrit = skillRes.isCrit;
      executeKill = skillRes.executeKill;
      extraTag = skillRes.extraTag;
    }

    const killed = executeKill
      ? enemy.takeDamage(enemy.hp + 9999, { ignoreArmorRatio: 1.0 })
      : enemy.takeDamage(baseDmg, { ignoreArmorRatio });

    if (extraTag && effects) {
      effects.spawnFloatingText(hitX, hitY - 18, extraTag.text, extraTag.color, 12);
    } else if (isExecAug && effects) {
      effects.spawnFloatingText(hitX, hitY - 16, 'EXEC!', '#f43f5e', 13);
    } else if (isCrit && effects) {
      effects.spawnFloatingText(hitX, hitY - 14, 'CRIT!', '#fde047', 11);
    }

    if (this.isOverdriveShot && effects) {
      effects.spawnOverdriveSpark(hitX, hitY);
    } else if (effects) {
      effects.spawnHitSpark(hitX, hitY, isCrit ? '#fde047' : '#fbbf24');
    }

    if (killed && ctx?.onEnemyKilled) {
      ctx.onEnemyKilled(enemy, this.unit);
    }

    if (this.rocketType === 'dachshund' && effects && !this.hasExplosive) {
      effects.spawnExplosion(hitX, hitY, 50);
    }

    // [광역 폭발탄] 증강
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
          if (sKilled && ctx?.onEnemyKilled) ctx.onEnemyKilled(other, this.unit);
        }
      }
    }
  }

  update(dt, track, enemies, effects, ctx) {
    if (!this.alive) return;

    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 7) this.trail.shift();

    if (this.isDirectional) {
      const stepX = this.vx * dt;
      const stepY = this.vy * dt;
      this.x += stepX;
      this.y += stepY;
      this.traveled += Math.hypot(stepX, stepY);

      if (this.rocketType === 'dachshund' && effects) {
        this.trailTimer -= dt;
        if (this.trailTimer <= 0) {
          this.trailTimer = 0.022;
          effects.spawnRocketTrail(this.x, this.y, this.angle);
        }
      }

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
          this._applyHit(e, pt.x, pt.y, enemies, track, effects, ctx);
          this.alive = false;
          return;
        }
      }
      return;
    }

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
        this._applyHit(this.target, this.lastTargetX, this.lastTargetY, enemies, track, effects, ctx);
      }
      this.alive = false;
      return;
    }

    this.angle = Math.atan2(dy, dx);
    this.x += (dx / dist) * step;
    this.y += (dy / dist) * step;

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

  update(dt, track, enemies, effects, ctx) {
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].update(dt, track, enemies, effects, ctx);
    }
    if (this.projectiles.length > 0) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }
  }
}
