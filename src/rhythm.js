/**
 * RhythmEngine — 120 BPM 노리스크 리듬 판정기 & 오버드라이브 타이머 모듈
 *
 * 설계 포인트:
 * - 120 BPM (0.5초 간격) 정밀 박자 위상 관리
 * - PERFECT / GOOD 시 오버드라이브 3.5초 발동 및 갱신
 * - MISS 시 어떠한 페널티도 없음 (오버드라이브 유지, 기본 사격 유지)
 * - Web Audio API 경량 신스 메트로놈(첫 입력 후 자동 활성화, 음소거 가능)
 */
export class RhythmEngine {
  constructor({
    bpm = 120,
    overdriveDuration = 3.5,
    perfectWindow = 0.085,
    goodWindow = 0.165,
  } = {}) {
    this.bpm = bpm;
    this.beatInterval = 60 / bpm; // 0.5s at 120 BPM
    this.overdriveDuration = overdriveDuration;
    this.perfectWindow = perfectWindow;
    this.goodWindow = goodWindow;

    this.beatTime = 0;
    this.beatPhase = 0; // [0, 1) — 0이 정박
    this.beatPulse = 0; // 정박마다 1 -> 0 감쇠 (트랙 테두리 펄스용)
    this.beatCount = 0;

    this.overdriveTimer = 0;
    this.combo = 0;

    // 화면 팝업용 최근 판정 피드백
    this.feedback = null; // { label, type: 'perfect'|'good'|'miss', timer, duration }
    this.hitFlash = 0; // 비트 바 타겟선 번쩍임

    // 경량 Web Audio 컨텍스트
    this.audioCtx = null;
    this.muted = false;
  }

  reset() {
    this.beatTime = 0;
    this.beatPhase = 0;
    this.beatPulse = 0;
    this.beatCount = 0;
    this.overdriveTimer = 0;
    this.combo = 0;
    this.feedback = null;
    this.hitFlash = 0;
  }

  get isOverdrive() {
    return this.overdriveTimer > 0;
  }

  get overdriveRatio() {
    return Math.max(0, Math.min(1, this.overdriveTimer / this.overdriveDuration));
  }

  /**
   * 첫 사용자 인터랙션 시 Web Audio 초기화
   */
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
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09); // A5
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    } else if (type === 'good') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(554.37, now + 0.07);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else {
      // MISS는 불쾌하지 않은 약한 톡 소리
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

    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
    }

    if (this.feedback) {
      this.feedback.timer -= dt;
      if (this.feedback.timer <= 0) {
        this.feedback = null;
      }
    }
  }

  /**
   * Spacebar 또는 [RHYTHM HIT] 버튼 입력 판정 (노리스크)
   */
  triggerHit() {
    this.unlockAudio();

    const distPhase = Math.min(this.beatPhase, 1 - this.beatPhase);
    const errorSec = distPhase * this.beatInterval;

    let type = 'miss';
    let label = 'MISS';

    if (errorSec <= this.perfectWindow) {
      type = 'perfect';
      label = 'PERFECT!';
      this.overdriveTimer = this.overdriveDuration;
      this.combo += 1;
      this.hitFlash = 1;
    } else if (errorSec <= this.goodWindow) {
      type = 'good';
      label = 'GOOD!';
      this.overdriveTimer = this.overdriveDuration;
      this.combo += 1;
      this.hitFlash = 0.7;
    } else {
      // 노리스크: 페널티 전혀 없음 (오버드라이브 유지, 기본 사격 유지)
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
}
