/**
 * EffectsManager — 타격감 연출 모듈 (Hit-stop, Screen Shake, 파편 파티클, 넉백 충격파 링)
 */
export class EffectsManager {
  constructor() {
    this.particles = [];
    this.shockwaves = [];

    this.shakeTime = 0;
    this.shakeDuration = 0.14;
    this.shakeMagnitude = 0;

    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;
  }

  reset() {
    this.particles = [];
    this.shockwaves = [];
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.hitStopTimer = 0;
    this.hitStopCooldown = 0;
  }

  /**
   * 오버드라이브 넉백 명중 시 파편 + 충격파 + 화면 흔들림 + 히트스톱 트리거
   */
  spawnKnockbackImpact(x, y, { isPerfect = false, combo = 0 } = {}) {
    const highCombo = combo >= 5;
    const particleCount = isPerfect ? 12 : (highCombo ? 9 : 7);

    // 1. 타격 파편(Particles): 시안/흰색 (PERFECT 시 금색 섞임)
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.45;
      const speed = (isPerfect ? 150 : 105) + Math.random() * (isPerfect ? 160 : 100);
      const color =
        i % 3 === 0
          ? '#ffffff'
          : (isPerfect && i % 4 === 1 ? '#fde047' : '#22d3ee');

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (isPerfect ? 3.5 : 2.6) + Math.random() * 2.2,
        color,
        life: 0.24 + Math.random() * 0.14,
        maxLife: 0.38,
      });
    }

    // 2. 넉백 충격파 링(Shockwave)
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: isPerfect ? 44 : 30,
      color: isPerfect ? '#fde047' : '#38bdf8',
      life: 0.22,
      maxLife: 0.22,
      lineWidth: isPerfect ? 3.2 : 2.2,
    });

    // 3. 화면 흔들림(Screen Shake)
    const targetMag = isPerfect
      ? Math.min(9.5, 4.8 + combo * 0.35)
      : (highCombo ? Math.min(6, 2.6 + combo * 0.2) : 1.8);

    if (targetMag >= this.shakeMagnitude || this.shakeTime <= 0) {
      this.shakeMagnitude = targetMag;
      this.shakeDuration = isPerfect ? 0.15 : 0.1;
      this.shakeTime = this.shakeDuration;
    }

    // 4. 히트스톱(Hit-stop): PERFECT 또는 고콤보에서 짧고 묵직하게 (연사 시 버벅임 방지 쿨다운 적용)
    if ((isPerfect || highCombo) && this.hitStopCooldown <= 0) {
      this.hitStopTimer = isPerfect ? 0.026 : 0.016;
      this.hitStopCooldown = 0.14;
    }
  }

  /**
   * 히트스톱 중이면 true 반환 (게임 로직 일시 정지, 파티클/흔들림 타이머만 진행)
   */
  consumeHitStop(dt) {
    if (this.hitStopCooldown > 0) {
      this.hitStopCooldown = Math.max(0, this.hitStopCooldown - dt);
    }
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
      p.vx *= Math.pow(0.06, dt);
      p.vy *= Math.pow(0.06, dt);
      p.life -= dt;
    }
    if (this.particles.length > 0) {
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      s.life -= dt;
      const t = 1 - Math.max(0, s.life / s.maxLife);
      s.radius = 10 + (s.maxRadius - 10) * (1 - Math.pow(1 - t, 2));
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
