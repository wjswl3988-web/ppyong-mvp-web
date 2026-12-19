/**
 * EffectsManager — 타격감 연출 모듈
 * - Hit-stop, Screen Shake, 파편 파티클, 뿅망치 AOE 충격파
 * - Stage 2 추가: 광역 폭발탄 이펙트, 관통 레이저 빔, 뿅망치 지진파, 치명타(처형) 텍스트 팝업
 */
export class EffectsManager {
  constructor() {
    this.particles = [];
    this.shockwaves = [];
    this.beams = [];
    this.floatingTexts = [];
    this.muzzleFlashes = [];
    this.deathPops = [];
    this.slashes = [];

    this.shakeTime = 0;
    this.shakeDuration = 0.16;
    this.shakeMagnitude = 0;

    this.hitStopTimer = 0;
  }

  reset() {
    this.particles = [];
    this.shockwaves = [];
    this.beams = [];
    this.floatingTexts = [];
    this.muzzleFlashes = [];
    this.deathPops = [];
    this.slashes = [];
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.hitStopTimer = 0;
  }

  spawnHammerSlamImpact(x, y, { aoeRadius = 90, isPerfect = false, combo = 0, heroColor = '#fb923c' } = {}) {
    const particleCount = (isPerfect ? 22 : 14) + Math.min(combo, 12);

    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.35;
      const speed = (isPerfect ? 180 : 130) + Math.random() * (isPerfect ? 220 : 150);
      let color = '#ffffff';
      if (i % 3 === 1) color = isPerfect ? '#fde047' : '#38bdf8';
      else if (i % 3 === 2) color = heroColor;

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (isPerfect ? 4.4 : 3.2) + Math.random() * 2.6,
        color,
        life: 0.28 + Math.random() * 0.16,
        maxLife: 0.44,
      });
    }

    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: aoeRadius,
      color: isPerfect ? '#fde047' : '#38bdf8',
      fillColor: isPerfect ? 'rgba(253, 224, 71, 0.22)' : 'rgba(56, 189, 248, 0.18)',
      life: 0.28,
      maxLife: 0.28,
      lineWidth: isPerfect ? 5 : 3.5,
    });

    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: aoeRadius * 0.62,
      color: '#ffffff',
      fillColor: null,
      life: 0.2,
      maxLife: 0.2,
      lineWidth: 2.5,
    });

    const targetMag = isPerfect
      ? Math.min(14, 7.5 + combo * 0.45)
      : Math.min(9.5, 4.5 + combo * 0.3);

    this.shakeMagnitude = Math.max(this.shakeMagnitude, targetMag);
    this.shakeDuration = isPerfect ? 0.18 : 0.13;
    this.shakeTime = this.shakeDuration;

    this.hitStopTimer = 0.03;
  }

  /**
   * [광역 폭발탄] 붉은 폭발 이펙트
   */
  spawnExplosion(x, y, radius = 66) {
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius,
      color: '#fb923c',
      fillColor: 'rgba(239, 68, 68, 0.28)',
      life: 0.22,
      maxLife: 0.22,
      lineWidth: 3.5,
    });

    for (let i = 0; i < 10; i++) {
      const angle = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
      const speed = 90 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3.2 + Math.random() * 2,
        color: i % 2 === 0 ? '#ef4444' : '#fb923c',
        life: 0.22 + Math.random() * 0.1,
        maxLife: 0.32,
      });
    }
  }

  /**
   * [관통 레이저] 일직선 굵은 레이저 빔
   */
  spawnLaserBeam(x1, y1, x2, y2, { isOverdrive = false } = {}) {
    this.beams.push({
      x1,
      y1,
      x2,
      y2,
      color: isOverdrive ? '#38bdf8' : '#22d3ee',
      width: isOverdrive ? 9 : 6.5,
      life: 0.18,
      maxLife: 0.18,
    });
  }

  /**
   * [뿅망치 지진파] 유닛 주변 추가 황금 충격파
   */
  spawnUnitQuake(x, y, radius = 128) {
    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: radius,
      color: '#facc15',
      fillColor: 'rgba(250, 204, 21, 0.16)',
      life: 0.26,
      maxLife: 0.26,
      lineWidth: 4,
    });
  }

  /**
   * [처형자의 일격] 3배 치명타 팝업 또는 코인/알림 텍스트
   */
  spawnFloatingText(x, y, text, color = '#f43f5e', size = 13) {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      size,
      life: 0.48,
      maxLife: 0.48,
    });
  }

  /**
   * 닥스훈트 로켓 꽁무니 불꽃·연기 파티클
   */
  spawnRocketTrail(x, y, angle) {
    const backX = -Math.cos(angle);
    const backY = -Math.sin(angle);

    // 불꽃
    this.particles.push({
      x: x + backX * 14 + (Math.random() - 0.5) * 3,
      y: y + backY * 14 + (Math.random() - 0.5) * 3,
      vx: backX * (55 + Math.random() * 45) + (Math.random() - 0.5) * 24,
      vy: backY * (55 + Math.random() * 45) + (Math.random() - 0.5) * 24,
      size: 3.4 + Math.random() * 1.8,
      color: Math.random() < 0.55 ? '#fb923c' : '#fde047',
      life: 0.16,
      maxLife: 0.16,
    });

    // 연기
    this.particles.push({
      x: x + backX * 18 + (Math.random() - 0.5) * 4,
      y: y + backY * 18 + (Math.random() - 0.5) * 4,
      vx: backX * (25 + Math.random() * 20) + (Math.random() - 0.5) * 18,
      vy: backY * (25 + Math.random() * 20) - 10 + (Math.random() - 0.5) * 18,
      size: 4.2 + Math.random() * 2.2,
      color: '#cbd5e1',
      life: 0.24,
      maxLife: 0.24,
    });
  }

  spawnOverdriveSpark(x, y) {
    for (let i = 0; i < 4; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 75;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2.4,
        color: i % 2 === 0 ? '#22d3ee' : '#ffffff',
        life: 0.16,
        maxLife: 0.16,
      });
    }
  }

  /**
   * 발사 순간 총구/공격 섬광 (Muzzle Flash)
   */
  spawnMuzzleFlash(x, y, angle, color = '#fde047', radius = 15) {
    this.muzzleFlashes.push({
      x,
      y,
      angle,
      color,
      radius,
      life: 0.13,
      maxLife: 0.13,
    });
  }

  /**
   * 근접 유닛 베기/펀치 호 (Slash Arc)
   */
  spawnSlashArc(x, y, angle, radius = 26, color = '#fef08a') {
    this.slashes.push({
      x,
      y,
      angle,
      radius,
      color,
      life: 0.16,
      maxLife: 0.16,
    });
  }

  /**
   * 마법/서포터 유닛 캐스팅 링
   */
  spawnCastRing(x, y, color = '#38bdf8', radius = 26) {
    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: radius,
      color,
      fillColor: null,
      life: 0.22,
      maxLife: 0.22,
      lineWidth: 2.8,
    });
  }

  /**
   * 일반 탄환 명중 시 타격 스파크
   */
  spawnHitSpark(x, y, color = '#fde047') {
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 75 + Math.random() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3.0 + Math.random() * 1.8,
        color: i === 0 ? '#ffffff' : color,
        life: 0.20,
        maxLife: 0.20,
      });
    }
  }

  /**
   * 적 처치 시 뿅 하고 튕겨나가며 사라지는 사망 연출 + 파편
   */
  spawnEnemyDeathPop(x, y, { img = null, w = 24, h = 24, color = '#ef4444', radius = 11, isBoss = false } = {}) {
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.deathPops.push({
      img,
      x,
      y,
      w,
      h,
      vx: dir * (48 + Math.random() * 44),
      vy: -(145 + (isBoss ? 60 : 0)),
      rot: 0,
      vrot: dir * (7.5 + Math.random() * 5),
      color,
      radius,
      life: isBoss ? 0.55 : 0.36,
      maxLife: isBoss ? 0.55 : 0.36,
    });

    const pCount = isBoss ? 18 : 7;
    for (let i = 0; i < pCount; i++) {
      const angle = (Math.PI * 2 * i) / pCount + Math.random() * 0.4;
      const speed = (isBoss ? 145 : 90) + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        size: isBoss ? 4.8 : 3.2,
        color: i % 2 === 0 ? '#ffffff' : (isBoss ? '#fde047' : color),
        life: isBoss ? 0.38 : 0.24,
        maxLife: isBoss ? 0.38 : 0.24,
      });
    }
  }

  consumeHitStop(dt) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return true;
    }
    return false;
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMagnitude = 0;
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.05, dt);
      p.vy *= Math.pow(0.05, dt);
      p.life -= dt;
    }
    if (this.particles.length > 0) {
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = 12 + (s.maxRadius - 12) * (1 - Math.pow(1 - t, 3));
    }
    if (this.shockwaves.length > 0) {
      this.shockwaves = this.shockwaves.filter((s) => s.life > 0);
    }

    for (let i = 0; i < this.beams.length; i++) {
      this.beams[i].life -= dt;
    }
    if (this.beams.length > 0) {
      this.beams = this.beams.filter((b) => b.life > 0);
    }

    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
    }
    if (this.floatingTexts.length > 0) {
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
    }

    for (let i = 0; i < this.muzzleFlashes.length; i++) {
      this.muzzleFlashes[i].life -= dt;
    }
    if (this.muzzleFlashes.length > 0) {
      this.muzzleFlashes = this.muzzleFlashes.filter((m) => m.life > 0);
    }

    for (let i = 0; i < this.deathPops.length; i++) {
      const d = this.deathPops[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 420 * dt;
      d.rot += d.vrot * dt;
      d.life -= dt;
    }
    if (this.deathPops.length > 0) {
      this.deathPops = this.deathPops.filter((d) => d.life > 0);
    }

    for (let i = 0; i < this.slashes.length; i++) {
      this.slashes[i].life -= dt;
    }
    if (this.slashes.length > 0) {
      this.slashes = this.slashes.filter((s) => s.life > 0);
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0 || this.shakeMagnitude <= 0) {
      return { x: 0, y: 0 };
    }
    const decay = this.shakeTime / this.shakeDuration;
    const amp = this.shakeMagnitude * decay;
    return {
      x: (Math.random() * 2 - 1) * amp,
      y: (Math.random() * 2 - 1) * amp,
    };
  }
}
