/**
 * EffectsManager — 타격감 연출 모듈 (0.03s Hit-stop, Screen Shake, 파편 파티클, 대형 뿅망치 AOE 충격파)
 */
export class EffectsManager {
  constructor() {
    this.particles = [];
    this.shockwaves = [];

    this.shakeTime = 0;
    this.shakeDuration = 0.16;
    this.shakeMagnitude = 0;

    this.hitStopTimer = 0;
  }

  reset() {
    this.particles = [];
    this.shockwaves = [];
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.hitStopTimer = 0;
  }

  /**
   * 주인공 뿅망치 내려찍기 타격감 연출:
   * - 대형 광역 충격파 원(AOE 반경 시각화)
   * - 사방으로 튀는 파편 파티클
   * - 0.03초 짧은 히트스톱
   * - 강렬한 화면 흔들림(Screen Shake)
   */
  spawnHammerSlamImpact(x, y, { aoeRadius = 90, isPerfect = false, combo = 0, heroColor = '#fb923c' } = {}) {
    const particleCount = (isPerfect ? 22 : 14) + Math.min(combo, 12);

    // 1. 타격 파편(Particles)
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

    // 2. 메인 대형 광역 충격파(AOE 반경 정확히 표시)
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

    // 내부 2차 임팩트 링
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

    // 3. 강렬한 화면 흔들림 (PERFECT & 고콤보 비례)
    const targetMag = isPerfect
      ? Math.min(14, 7.5 + combo * 0.45)
      : Math.min(9.5, 4.5 + combo * 0.3);

    this.shakeMagnitude = Math.max(this.shakeMagnitude, targetMag);
    this.shakeDuration = isPerfect ? 0.18 : 0.13;
    this.shakeTime = this.shakeDuration;

    // 4. 타격 순간 0.03초 짧은 히트스톱
    this.hitStopTimer = 0.03;
  }

  /**
   * 18칸 아군 유닛 오버드라이브 탄환 명중 시 가벼운 스파크
   */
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
