/**
 * sfx.js — 외부 파일 없이 WebAudio로 합성하는 효과음 + 가벼운 BGM
 * 설정(소리)이 꺼져 있으면 아무것도 재생하지 않는다. 첫 터치 때 오디오가 열린다.
 */
import { getSettings } from './lobby.js';

let ctx = null;
let master = null;
let bgmGain = null;
let bgmTimer = null;
let lastKill = 0;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}
const on = () => getSettings().sound !== false;

function tone({ f = 440, f2 = null, t = 0, d = 0.15, type = 'sine', v = 0.3, a = 0.005 }) {
  const c = ensure(); if (!c || !on()) return;
  if (c.state === 'suspended') c.resume();
  const o = c.createOscillator();
  const g = c.createGain();
  const t0 = c.currentTime + t;
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + d + 0.03);
}
function noise({ t = 0, d = 0.2, v = 0.2, hp = 800 }) {
  const c = ensure(); if (!c || !on()) return;
  const len = Math.max(1, Math.floor(c.sampleRate * d));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = c.createGain(); g.gain.value = v;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(c.currentTime + t);
}
const arp = (notes, step = 0.07, o = {}) => notes.forEach((f, i) => tone({ f, t: i * step, ...o }));

const N = { C5: 523, E5: 659, G5: 784, C6: 1047, E6: 1319, G6: 1568, A4: 440, D5: 587, A5: 880 };

export const sfx = {
  unlock() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); },
  play(name, arg) {
    if (!on()) return;
    switch (name) {
      case 'tap': tone({ f: 620, d: 0.05, type: 'triangle', v: 0.12 }); break;
      case 'summon': tone({ f: 330, f2: 660, d: 0.12, type: 'triangle', v: 0.25 }); tone({ f: 880, t: 0.1, d: 0.1, v: 0.15 }); break;
      case 'merge': arp([N.C5, N.E5, N.G5], 0.06, { d: 0.14, type: 'triangle', v: 0.25 }); break;
      case 'craft': arp([N.C5, N.E5, N.G5, N.C6], 0.07, { d: 0.18, type: 'square', v: 0.14 }); noise({ d: 0.15, v: 0.08, hp: 3000 }); break;
      case 'big': // 영웅 이상 완성
        arp([N.C5, N.E5, N.G5, N.C6, N.E6], 0.075, { d: 0.22, type: 'square', v: 0.15 });
        tone({ f: 130, f2: 65, d: 0.4, type: 'sine', v: 0.4 }); noise({ d: 0.3, v: 0.12, hp: 2500 }); break;
      case 'epic': // 전설·신화·초월
        arp([N.C5, N.G5, N.C6, N.E6, N.G6, N.C6, N.G6], 0.08, { d: 0.3, type: 'sawtooth', v: 0.1 });
        tone({ f: 110, f2: 55, d: 0.6, v: 0.5 }); noise({ d: 0.5, v: 0.15, hp: 2000 }); break;
      case 'sell': tone({ f: 988, d: 0.07, type: 'square', v: 0.12 }); tone({ f: 1319, t: 0.07, d: 0.12, type: 'square', v: 0.12 }); break;
      case 'store': tone({ f: 400, f2: 250, d: 0.12, type: 'triangle', v: 0.2 }); break;
      case 'upgrade': arp([N.G5, N.C6, N.E6], 0.06, { d: 0.12, type: 'triangle', v: 0.22 }); break;
      case 'reroll': noise({ d: 0.12, v: 0.12, hp: 1500 }); arp([N.E5, N.A5], 0.08, { d: 0.1, type: 'triangle', v: 0.2 }); break;
      case 'deny': tone({ f: 200, f2: 140, d: 0.15, type: 'sawtooth', v: 0.12 }); break;
      case 'kill': {
        const n = performance.now(); if (n - lastKill < 70) return; lastKill = n;
        tone({ f: 700 + Math.random() * 300, f2: 300, d: 0.06, type: 'triangle', v: 0.05 }); break;
      }
      case 'bossWarn':
        tone({ f: 90, f2: 70, d: 0.9, type: 'sawtooth', v: 0.3 });
        tone({ f: 120, t: 0.4, d: 0.9, type: 'sawtooth', v: 0.25 }); noise({ d: 0.6, v: 0.1, hp: 200 }); break;
      case 'bossDown': arp([N.G5, N.C6, N.E6, N.G6], 0.09, { d: 0.35, type: 'square', v: 0.16 }); tone({ f: 80, f2: 40, d: 0.7, v: 0.5 }); break;
      case 'wave': tone({ f: 523, d: 0.1, type: 'triangle', v: 0.18 }); tone({ f: 784, t: 0.1, d: 0.16, type: 'triangle', v: 0.18 }); break;
      case 'over': arp([392, 330, 262, 196], 0.18, { d: 0.35, type: 'triangle', v: 0.25 }); break;
      case 'win': arp([N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6, N.G6], 0.1, { d: 0.35, type: 'square', v: 0.15 }); break;
      case 'new': arp([N.E5, N.A5, N.E6], 0.08, { d: 0.18, type: 'triangle', v: 0.22 }); break;
      default: break;
    }
    void arg;
  },
  /** 은은한 BGM (펜타토닉 아르페지오). 설정 소리가 켜져 있을 때만 */
  bgm(start) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    if (!start) return;
    const c = ensure(); if (!c) return;
    if (!bgmGain) { bgmGain = c.createGain(); bgmGain.gain.value = 0.35; bgmGain.connect(master); }
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 440, 392];
    const bass = [130.8, 130.8, 174.6, 196];
    let i = 0;
    bgmTimer = setInterval(() => {
      if (!on() || c.state !== 'running') return;
      const t0 = c.currentTime;
      const note = scale[(i * 3 + (i >> 3)) % scale.length];
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'triangle'; o.frequency.value = note;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      o.connect(g); g.connect(bgmGain); o.start(t0); o.stop(t0 + 0.45);
      if (i % 4 === 0) {
        const b = c.createOscillator(); const bg = c.createGain();
        b.type = 'sine'; b.frequency.value = bass[(i >> 2) % bass.length];
        bg.gain.setValueAtTime(0.0001, t0); bg.gain.exponentialRampToValueAtTime(0.1, t0 + 0.03); bg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
        b.connect(bg); bg.connect(bgmGain); b.start(t0); b.stop(t0 + 1.5);
      }
      i++;
    }, 360);
  },
};

// 첫 터치/클릭에서 오디오 해제
['pointerdown', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => sfx.unlock(), { once: false, passive: true }));
