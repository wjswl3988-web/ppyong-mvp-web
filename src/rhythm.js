/**
 * RhythmEngine — 게이지 충전식 8초 피버 타임(Fever Time) & 120 BPM 리듬 콤보 모듈
 *
 * 상태 흐름:
 * - 'charging': 평소 자동 사격 중 피버 게이지(0~100%) 충전, 리듬 판정기 비활성(대기)
 * - 'ready': 게이지 100% 도달 -> 반짝임 + PRESS SPACE FOR FEVER!
 * - 'fever': 8초간 120 BPM 리듬 비트 바 활성 + 전체 유닛 오버드라이브
 *   · 발동 즉시 첫 박자 자동 PERFECT(1콤보 시작) + 0.3초 오입력 MISS 유예
 *   · 박자 미스 시 콤보만 0으로 초기화 (노리스크: 남은 피버 시간 오버드라이브 유지)
 *   · 8초 종료 시 게이지 0% 초기화 후 일반 상태로 복귀
 */
export class RhythmEngine {
  constructor({
    bpm = 120,
    feverDuration = 8.0,
    graceDuration = 0.3,
    perfectWindow = 0.06,
    goodWindow = 0.165,
  } = {}) {
    this.bpm = bpm;
    this.beatInterval = 60 / bpm; // 0.5s
    this.feverDuration = feverDuration;
    this.graceDuration = graceDuration;
    this.perfectWindow = perfectWindow;
    this.goodWindow = goodWindow;

    this.feverGauge = 0; // 0 ~ 100
    this.feverTimer = 0; // 0 ~ 8.0
    this.graceTimer = 0; // 발동 직후 0.3초 MISS 유예
    this.perfectBoostTimer = 0; // PERFECT 직후 강력 넉백 유지 창

    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;

    this.combo = 0;
    this.comboPop = 0;
    this._lastHitBeatIndex = -99;

    this.feedback = null;
    this.hitFlash = 0;
    this.readyPulseTime = 0;

    this.audioCtx = null;
    this.muted = false;
  }

  reset() {
    this.feverGauge = 0;
    this.feverTimer = 0;
    this.graceTimer = 0;
    this.perfectBoostTimer = 0;
    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.combo = 0;
    this.comboPop = 0;
    this._lastHitBeatIndex = -99;
    this.feedback = null;
    this.hitFlash = 0;
    this.readyPulseTime = 0;
  }

  get isFever() {
    return this.feverTimer > 0;
  }

  get isOverdrive() {
    return this.isFever;
  }

  get isFeverReady() {
    return !this.isFever && this.feverGauge >= 100;
  }

  get isPerfectBoost() {
    return this.isFever && this.perfectBoostTimer > 0;
  }

  get feverRatio() {
    return Math.max(0, Math.min(1, this.feverTimer / this.feverDuration));
  }

  get gaugeRatio() {
    return Math.max(0, Math.min(1, this.feverGauge / 100));
  }

  /**
   * 일반 상태에서 적 타격 / 처치 시 피버 게이지 충전
   */
  addFeverGauge(amount) {
    if (this.isFever || amount <= 0) return;
    this.feverGauge = Math.min(100, this.feverGauge + amount);
  }

  /**
   * 디버그 버튼 또는 보스 처치 보상용: 피버 게이지 100% 즉시 충전
   */
  fillFeverGauge() {
    this.feverGauge = 100;
    if (this.isFever) {
      // 이미 피버 중이라면 남은 피버 시간을 8초로 풀 충전
      this.feverTimer = this.feverDuration;
    }
  }

  /**
   * 현재 피버 상태 + PERFECT 직후 여부 + 콤보에 따른 넉백 거리 계산
   */
  getKnockbackAmount() {
    if (!this.isFever) return 0;
    const base = this.isPerfectBoost ? 52 : 24;
    const comboMult = 1 + Math.min(this.combo, 25) * 0.09;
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
    osc.frequency.setValueAtTime(isDownbeat ? 175 : 130, now);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.06);

    gain.gain.setValueAtTime(isDownbeat ? 0.13 : 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  _playFeverStartSfx() {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      const t = now + idx * 0.04;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  _playHitSfx(type) {
    if (this.muted || !this.audioCtx || this.audioCtx.state !== 'running') return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    if (type === 'perfect') {
      // 묵직한 뿅망치 타격 + 뿅! 사운드
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      const squeak = this.audioCtx.createOscillator();
      const sGain = this.audioCtx.createGain();
      squeak.type = 'triangle';
      squeak.frequency.setValueAtTime(740, now);
      squeak.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
      sGain.gain.setValueAtTime(0.11, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      squeak.connect(sGain);
      sGain.connect(this.audioCtx.destination);
      squeak.start(now);
      squeak.stop(now + 0.11);
    } else if (type === 'good') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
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

  /**
   * 100% 상태에서 8초 피버 타임 발동
   * - 첫 박자 자동 PERFECT (즉시 1콤보 시작)
   * - 직후 0.3초 오입력 MISS 유예
   */
  activateFever() {
    this.feverGauge = 100;
    this.feverTimer = this.feverDuration;
    this.graceTimer = this.graceDuration;
    this.perfectBoostTimer = 1.0;

    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 1;
    this.beatCount = 0;

    this.combo = 1;
    this.comboPop = 1;
    this._lastHitBeatIndex = 0;
    this.hitFlash = 1;

    this.feedback = {
      label: 'FEVER! PERFECT!',
      type: 'perfect',
      timer: 0.7,
      duration: 0.7,
    };

    this._playFeverStartSfx();
    return { type: 'fever_start', label: 'FEVER! PERFECT!' };
  }

  update(dt) {
    this.readyPulseTime += dt;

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

    if (!this.isFever) {
      this.beatPulse = 0;
      return;
    }

    // 피버 타임 8초 카운트다운
    this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
    }
    if (this.perfectBoostTimer > 0) {
      this.perfectBoostTimer = Math.max(0, this.perfectBoostTimer - dt);
    }

    if (this.feverTimer <= 0) {
      // 8초 종료 -> 피버 게이지 0% 초기화 후 일반 상태 복귀
      this.feverGauge = 0;
      this.combo = 0;
      this.perfectBoostTimer = 0;
      this.beatPulse = 0;
      this.beatPhase = 0;
      this._lastHitBeatIndex = -99;
      return;
    }

    // 피버 타임 중 120 BPM 리듬 시계 진행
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

    // 한 박자 이상 놓쳤으면 콤보만 0으로 초기화 (노리스크: 오버드라이브 유지)
    if (this.combo > 0) {
      const nextExpectedBeatTime = (this._lastHitBeatIndex + 1) * this.beatInterval;
      if (this.beatTime > nextExpectedBeatTime + this.goodWindow) {
        this.combo = 0;
      }
    }
  }

  /**
   * 원버튼(Spacebar / 하단 버튼) 통합 입력 처리
   * - 게이지 100% 대기 중 -> 8초 피버 발동
   * - 피버 중 -> 120 BPM 리듬 판정 (발동 후 0.3초 유예)
   * - 충전 중(0~99%) -> 무반응
   */
  triggerAction() {
    this.unlockAudio();

    if (this.isFeverReady) {
      return this.activateFever();
    }

    if (!this.isFever) {
      return null;
    }

    // 발동 직후 0.3초 오입력 MISS 유예
    if (this.graceTimer > 0) {
      return null;
    }

    const nearestBeatIndex = Math.round(this.beatTime / this.beatInterval);
    const errorSec = Math.abs(this.beatTime - nearestBeatIndex * this.beatInterval);

    let type = 'miss';
    let label = 'MISS';

    if (errorSec <= this.perfectWindow) {
      type = 'perfect';
      label = 'PERFECT!';
      this.perfectBoostTimer = 0.95;
      this._incrementCombo(nearestBeatIndex);
      this.hitFlash = 1;
    } else if (errorSec <= this.goodWindow) {
      type = 'good';
      label = 'GOOD!';
      this._incrementCombo(nearestBeatIndex);
      this.hitFlash = 0.7;
    } else {
      // 노리스크: 콤보만 0 초기화, 오버드라이브 사격 유지
      this.combo = 0;
      this.perfectBoostTimer = 0;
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
    if (beatIndex > this._lastHitBeatIndex) {
      this.combo += 1;
      this.comboPop = 1;
      this._lastHitBeatIndex = beatIndex;
    }
  }
}
