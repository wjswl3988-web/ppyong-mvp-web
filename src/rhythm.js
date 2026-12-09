/**
 * RhythmEngine — 120 BPM 노리스크 리듬 판정기, 연속 콤보 & 오버드라이브(GOOD/PERFECT) 모듈
 *
 * Quest 1-4 업데이트:
 * - GOOD 범위는 넉넉하게 유지(±165ms), PERFECT 범위는 정밀하게 축소(±55ms)
 * - 연속 성공 시 RHYTHM COMBO 누적, MISS 또는 한 박자 이상 놓치면 콤보 0 초기화
 * - overdriveTier ('perfect' | 'good' | 'none') 및 넉백 강도 배율 제공
 */
export class RhythmEngine {
  constructor({
    bpm = 120,
    overdriveDuration = 3.5,
    perfectWindow = 0.055,
    goodWindow = 0.165,
  } = {}) {
    this.bpm = bpm;
    this.beatInterval = 60 / bpm; // 0.5s
    this.overdriveDuration = overdriveDuration;
    this.perfectWindow = perfectWindow;
    this.goodWindow = goodWindow;

    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;

    this.overdriveTimer = 0;
    this.overdriveTier = 'none'; // 'none' | 'good' | 'perfect'

    this.combo = 0;
    this.comboPop = 0;
    this._lastHitBeatIndex = -99;

    this.feedback = null;
    this.hitFlash = 0;

    this.audioCtx = null;
    this.muted = false;
  }

  reset() {
    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.overdriveTimer = 0;
    this.overdriveTier = 'none';
    this.combo = 0;
    this.comboPop = 0;
    this._lastHitBeatIndex = -99;
    this.feedback = null;
    this.hitFlash = 0;
  }

  get isOverdrive() {
    return this.overdriveTimer > 0;
  }

  get isPerfectOverdrive() {
    return this.overdriveTimer > 0 && this.overdriveTier === 'perfect';
  }

  get overdriveRatio() {
    return Math.max(0, Math.min(1, this.overdriveTimer / this.overdriveDuration));
  }

  /**
   * 현재 오버드라이브 등급과 콤보에 따른 트랙 넉백 거리 계산
   * - GOOD 기본 24px, PERFECT는 2배(48px)
   * - 콤보 1당 +8% 추가 증가 (최대 +240%)
   */
  getKnockbackAmount() {
    if (!this.isOverdrive) return 0;
    const base = this.overdriveTier === 'perfect' ? 48 : 24;
    const comboMult = 1 + Math.min(this.combo, 30) * 0.08;
    return Math.round(base * comboMult);
  }

  unlockAudio() {
    if (this.muted) return;
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _playBeatTick(isDownbeat) {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? 160 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);

    gain.gain.setValueAtTime(isDownbeat ? 0.12 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  _playHitSfx(type) {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    if (type === 'perfect') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.09);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (type === 'good') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(554.37, now + 0.07);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    }

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  update(dt) {
    const prevBeatIndex = Math.floor(this.beatTime / this.beatInterval);
    this.beatTime += dt;
    const currBeatIndex = Math.floor(this.beatTime / this.beatInterval);

    this.beatPhase = (this.beatTime % this.beatInterval) / this.beatInterval;

    if (currBeatIndex > prevBeatIndex) {
      this.beatCount = currBeatIndex;
      this.beatPulse = 1;
      this._playBeatTick(currBeatIndex % 4 === 0);
    } else if (this.beatPulse > 0) {
      this.beatPulse = Math.max(0, this.beatPulse - dt * 4.5);
    }

    // 한 박자 이상 놓쳤는지 체크 -> 콤보만 0으로 초기화 (노리스크: 기본 공격/오버드라이브 유지)
    if (this.combo > 0) {
      const nextExpectedBeatTime = (this._lastHitBeatIndex + 1) * this.beatInterval;
      if (this.beatTime > nextExpectedBeatTime + this.goodWindow) {
        this.combo = 0;
      }
    }

    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      if (this.overdriveTimer === 0) {
        this.overdriveTier = 'none';
      }
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    }

    if (this.comboPop > 0) {
      this.comboPop = Math.max(0, this.comboPop - dt * 6);
    }

    if (this.feedback) {
      this.feedback.timer -= dt;
      if (this.feedback.timer <= 0) {
        this.feedback = null;
      }
    }
  }

  /**
   * Spacebar 또는 [RHYTHM HIT] 버튼 입력 판정
   */
  triggerHit() {
    this.unlockAudio();

    const nearestBeatIndex = Math.round(this.beatTime / this.beatInterval);
    const errorSec = Math.abs(this.beatTime - nearestBeatIndex * this.beatInterval);

    let type = 'miss';
    let label = 'MISS';

    if (errorSec <= this.perfectWindow) {
      type = 'perfect';
      label = 'PERFECT!';
      this.overdriveTimer = this.overdriveDuration;
      this.overdriveTier = 'perfect';
      this._incrementCombo(nearestBeatIndex);
      this.hitFlash = 1;
    } else if (errorSec <= this.goodWindow) {
      type = 'good';
      label = 'GOOD!';
      this.overdriveTimer = this.overdriveDuration;
      this.overdriveTier = 'good';
      this._incrementCombo(nearestBeatIndex);
      this.hitFlash = 0.7;
    } else {
      // 노리스크: 콤보만 0으로 초기화, 기본 공격 및 기존 오버드라이브 유지
      this.combo = 0;
    }

    this.feedback = {
      label,
      type,
      timer: 0.55,
      duration: 0.55,
    };

    this._playHitSfx(type);
    return { type, label, errorSec };
  }

  _incrementCombo(beatIndex) {
    // 같은 박자 중복 연타로 콤보가 무한 폭증하지 않도록 방지
    if (beatIndex > this._lastHitBeatIndex) {
      this.combo += 1;
      this.comboPop = 1;
      this._lastHitBeatIndex = beatIndex;
    }
  }
}
