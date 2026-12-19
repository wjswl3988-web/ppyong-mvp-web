import { AUGMENT_MAP } from './augments.js';
import { GRADES, getUnitSprite } from './roster.js';
import {
  COMBAT_STATE,
  getUnitFiveStepSheet,
  getDachshundRocketSprite,
  getFormationLayout,
} from './animator.js';

/**
 * Renderer — 5등급 캐릭터 스프라이트(폴백 포함), 등급 테두리, x1~x3 스택 배지, 드래그 고스트, 서포터 연결선 렌더러
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._mobImgs = {};
  }

  _mobSprite(kind) {
    let im = this._mobImgs[kind];
    if (!im) {
      im = new Image();
      im.src = `./assets/mobs/mob_${kind === 'bath' ? 'bath_boss' : kind === 'snack' ? 'golden_snack' : kind}.png`;
      this._mobImgs[kind] = im;
    }
    return im.complete && im.naturalWidth > 0 ? im : null;
  }

  resize(width, height) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(
    track,
    enemies,
    projectiles,
    rhythm,
    effects,
    heroDuo,
    buffLinks,
    { elapsedTime, enemyLimit, hoveredSlotId, selectedSlotId, isEquipMode, dragState },
  ) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const shake = effects.getShakeOffset();

    ctx.save();
    ctx.translate(shake.x, shake.y);

    this._drawHome(ctx, track);
    this._drawDirectionChevrons(ctx, track);
    this._drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawInnerSlotsAndUnits(
      ctx,
      track,
      hoveredSlotId,
      selectedSlotId,
      isEquipMode,
      elapsedTime,
      buffLinks,
      dragState,
    );
    this._drawSpawnPoint(ctx, track, elapsedTime);
    this._drawShockwaves(ctx, effects.shockwaves);
    this._drawBeams(ctx, effects.beams);
    this._drawSlashes(ctx, effects.slashes);
    this._drawDeathPops(ctx, effects.deathPops);
    this._drawEnemies(ctx, track, enemies, enemyLimit, elapsedTime);
    this._drawProjectiles(ctx, projectiles);
    this._drawMuzzleFlashes(ctx, effects.muzzleFlashes);
    this._drawHeroDuo(ctx, heroDuo, elapsedTime);
    this._drawParticles(ctx, effects.particles);
    this._drawFloatingTexts(ctx, effects.floatingTexts);
    this._drawDragGhost(ctx, dragState, elapsedTime);

    ctx.restore();
  }


  // ===== 🏠 집 안 테마: 마룻바닥 + 러그(트랙) + 소품 (캐시된 오프스크린 캔버스) =====
  _drawHome(ctx, track) {
    if (this.width < 2 || this.height < 2) return;
    const key = [this.width, this.height, this.dpr, Math.round(track.cx), Math.round(track.width), Math.round(track.height), track.laneWidth].join('|');
    if (this._homeKey !== key) {
      const c = document.createElement('canvas');
      c.width = Math.floor(this.width * this.dpr);
      c.height = Math.floor(this.height * this.dpr);
      const g = c.getContext('2d');
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this._paintFloor(g);
      this._paintProps(g, track);
      this._paintRug(g, track);
      this._homeCanvas = c;
      this._homeKey = key;
    }
    ctx.fillStyle = '#6b4e33';
    ctx.fillRect(-16, -16, this.width + 32, this.height + 32);
    ctx.drawImage(this._homeCanvas, 0, 0, this.width, this.height);
  }

  _paintFloor(g) {
    const W = this.width;
    const H = this.height;
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const plankH = Math.max(34, Math.round(H / 16));
    const tones = ['#9d7a52', '#a58259', '#96734d', '#a98a60', '#9a7850'];
    for (let y = 0, row = 0; y < H + plankH; y += plankH, row++) {
      let x = -((rnd() * 180) | 0);
      while (x < W) {
        const w = 150 + rnd() * 170;
        g.fillStyle = tones[(rnd() * tones.length) | 0];
        g.fillRect(x, y, w, plankH);
        // 나뭇결
        g.strokeStyle = 'rgba(70, 44, 22, 0.13)';
        g.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const gy = y + 6 + rnd() * (plankH - 12);
          g.beginPath();
          g.moveTo(x + 4, gy);
          g.bezierCurveTo(x + w * 0.3, gy + (rnd() - 0.5) * 5, x + w * 0.65, gy + (rnd() - 0.5) * 5, x + w - 4, gy + (rnd() - 0.5) * 3);
          g.stroke();
        }
        // 이음새
        g.fillStyle = 'rgba(40, 24, 10, 0.38)';
        g.fillRect(x + w - 1, y, 1.5, plankH);
        x += w;
      }
      g.fillStyle = 'rgba(40, 24, 10, 0.34)';
      g.fillRect(0, y + plankH - 1, W, 1.5);
      g.fillStyle = 'rgba(255, 238, 205, 0.06)';
      g.fillRect(0, y, W, 1);
    }
    // 창문 햇살
    g.save();
    g.globalCompositeOperation = 'screen';
    const sun = g.createLinearGradient(0, 0, W * 0.55, H * 0.7);
    sun.addColorStop(0, 'rgba(255, 226, 150, 0.30)');
    sun.addColorStop(1, 'rgba(255, 226, 150, 0)');
    g.fillStyle = sun;
    for (let i = 0; i < 3; i++) {
      const off = W * (0.06 + i * 0.17);
      g.beginPath();
      g.moveTo(off, 0);
      g.lineTo(off + W * 0.13, 0);
      g.lineTo(off + W * 0.13 + W * 0.30, H * 0.85);
      g.lineTo(off + W * 0.30, H * 0.85);
      g.closePath();
      g.fill();
    }
    g.restore();
    // 가장자리 어둡게 (비네팅)
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(20, 10, 0, 0)');
    vg.addColorStop(1, 'rgba(20, 10, 0, 0.55)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
  }

  _paintProps(g, track) {
    const W = this.width;
    const H = this.height;
    const rugLeft = track.cx - track.width / 2 - track.laneWidth / 2;
    const rugRight = track.cx + track.width / 2 + track.laneWidth / 2;
    const shadow = (x, y, rx, ry) => {
      g.fillStyle = 'rgba(30, 16, 4, 0.35)';
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    // 털실 뭉치 (좌하단)
    {
      const rad = Math.max(13, Math.min(22, W * 0.02));
      const x = Math.max(rad + 8, Math.min(rugLeft - rad - 6, W * 0.05));
      const y = H - Math.max(46, H * 0.085);
      shadow(x + 2, y + rad * 0.85, rad * 1.05, rad * 0.35);
      const gr = g.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.2, x, y, rad);
      gr.addColorStop(0, '#f87171');
      gr.addColorStop(1, '#b91c1c');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255, 226, 226, 0.55)';
      g.lineWidth = 1.2;
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.ellipse(x, y, rad * 0.95, rad * (0.25 + Math.abs(k) * 0.17), k * 0.5, 0, Math.PI * 2);
        g.stroke();
      }
      g.strokeStyle = '#f87171';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + rad * 0.7, y + rad * 0.7);
      g.bezierCurveTo(x + rad * 2, y + rad * 1.1, x + rad * 2.6, y + rad * 0.2, x + rad * 3.4, y + rad * 0.8);
      g.stroke();
    }
    // 간식 그릇 (우하단 쪽 여백)
    {
      const x = Math.min(W - 40, Math.max(rugRight + 28, W * 0.93));
      const y = H - Math.max(52, H * 0.1);
      const rx = 22;
      shadow(x, y + 12, rx + 3, 8);
      g.fillStyle = '#e5e7eb';
      g.beginPath();
      g.ellipse(x, y + 4, rx, 11, 0, 0, Math.PI);
      g.lineTo(x - rx * 0.7, y + 12);
      g.fill();
      g.fillStyle = '#9ca3af';
      g.beginPath();
      g.ellipse(x, y + 4, rx, 11, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#92400e';
      g.beginPath();
      g.ellipse(x, y + 2, rx - 4, 8, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#b45309';
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.arc(x - 10 + k * 4.2, y - 1 + (k % 2) * 3, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    // 화분 (러그 옆 여백이 넉넉할 때만)
    if (rugLeft > 70) {
      const x = rugLeft * 0.5;
      const y = H * 0.44;
      shadow(x, y + 30, 22, 7);
      g.fillStyle = '#b45309';
      g.beginPath();
      g.moveTo(x - 17, y + 6);
      g.lineTo(x + 17, y + 6);
      g.lineTo(x + 12, y + 30);
      g.lineTo(x - 12, y + 30);
      g.closePath();
      g.fill();
      g.fillStyle = '#c2650f';
      g.fillRect(x - 19, y + 2, 38, 7);
      g.fillStyle = '#3f7d3a';
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.ellipse(x + k * 9, y - 12 - (2 - Math.abs(k)) * 5, 6, 17, k * 0.38, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#5da35a';
      g.beginPath();
      g.ellipse(x, y - 20, 5, 16, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  _paintRug(g, track) {
    const lw = track.laneWidth;
    g.save();
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    // 그림자
    g.save();
    g.shadowColor = 'rgba(20, 10, 0, 0.55)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 5;
    track.tracePath(g);
    g.strokeStyle = '#3d2a1a';
    g.lineWidth = lw + 22;
    g.stroke();
    g.restore();
    // 테두리 띠 / 본체 / 안쪽 문양
    track.tracePath(g);
    g.strokeStyle = '#3f6f6a';
    g.lineWidth = lw + 18;
    g.stroke();
    track.tracePath(g);
    g.strokeStyle = '#e9ddc0';
    g.lineWidth = lw + 8;
    g.stroke();
    track.tracePath(g);
    g.strokeStyle = '#d6c7a2';
    g.lineWidth = lw;
    g.stroke();
    track.tracePath(g);
    g.setLineDash([3, 9]);
    g.strokeStyle = 'rgba(120, 95, 55, 0.35)';
    g.lineWidth = lw * 0.5;
    g.stroke();
    g.setLineDash([]);
    track.tracePath(g);
    g.strokeStyle = 'rgba(63, 111, 106, 0.55)';
    g.lineWidth = 1.5;
    g.setLineDash([8, 6]);
    g.stroke();
    g.setLineDash([]);
    g.restore();

    // 러그 술 장식 (바깥/안쪽 가장자리)
    g.save();
    g.strokeStyle = '#efe6d0';
    g.lineWidth = 1.6;
    g.lineCap = 'round';
    g.beginPath();
    const step = 9;
    const reach = lw / 2 + 9;
    for (let d = 0; d < track.totalLength; d += step) {
      const pt = track.getPointAtDistance(d);
      let nx = -Math.sin(pt.angle);
      let ny = Math.cos(pt.angle);
      if ((pt.x - track.cx) * nx + (pt.y - track.cy) * ny < 0) { nx = -nx; ny = -ny; }
      g.moveTo(pt.x + nx * reach, pt.y + ny * reach);
      g.lineTo(pt.x + nx * (reach + 4.5), pt.y + ny * (reach + 4.5));
    }
    g.stroke();
    g.restore();
  }

  _drawCushion(ctx, x, y, size, r, hovered, filled) {
    // 그림자
    ctx.save();
    ctx.fillStyle = 'rgba(30, 14, 0, 0.32)';
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 5, size, size, r + 4);
    ctx.fill();
    // 방석 본체
    const cr = r + 4;
    const grad = ctx.createRadialGradient(x + size * 0.35, y + size * 0.3, size * 0.1, x + size * 0.5, y + size * 0.5, size * 0.78);
    if (filled) {
      grad.addColorStop(0, '#fbf1e1');
      grad.addColorStop(1, '#e2cba6');
    } else {
      grad.addColorStop(0, hovered ? '#f6c3bb' : '#eab2aa');
      grad.addColorStop(1, hovered ? '#d98f86' : '#c9807a');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, cr);
    ctx.fill();
    // 솔기 (스티치)
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, size - 10, size - 10, Math.max(4, cr - 4));
    ctx.stroke();
    ctx.setLineDash([]);
    // 모서리 술/단추
    ctx.fillStyle = filled ? 'rgba(150, 110, 60, 0.7)' : 'rgba(120, 50, 48, 0.7)';
    const d = Math.max(7, size * 0.1);
    for (const [px, py] of [[x + d, y + d], [x + size - d, y + d], [x + d, y + size - d], [x + size - d, y + size - d]]) {
      ctx.beginPath();
      ctx.arc(px, py, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBackgroundGrid(ctx) {
    ctx.fillStyle = '#141724';
    ctx.fillRect(-16, -16, this.width + 32, this.height + 32);

    const step = 32;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= this.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height);
    }
    for (let y = 0; y <= this.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(this.width, y);
    }
    ctx.stroke();
  }

  _drawTrack(ctx, track) {
    ctx.save();
    track.tracePath(ctx);
    ctx.strokeStyle = '#333d61';
    ctx.lineWidth = track.laneWidth + 8;
    ctx.lineJoin = 'round';
    ctx.stroke();

    track.tracePath(ctx);
    ctx.strokeStyle = '#20263d';
    ctx.lineWidth = track.laneWidth;
    ctx.stroke();

    track.tracePath(ctx);
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = 'rgba(148, 163, 212, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  _drawDirectionChevrons(ctx, track) {
    const count = 8;
    ctx.save();
    ctx.strokeStyle = 'rgba(63, 111, 106, 0.6)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < count; i++) {
      const dist = (track.totalLength / count) * (i + 0.5);
      const pt = track.getPointAtDistance(dist);

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.lineTo(4, 0);
      ctx.lineTo(-4, 5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId) {
    const range = track.getDefaultUnitRange();

    if (selectedSlotId !== null) {
      const selectedSlot = track.getSlotById(selectedSlotId);
      if (selectedSlot && selectedSlot.unit) {
        const rm = selectedSlot.unit.rangeMult ?? 1;
        this._drawRangeCircle(ctx, selectedSlot.cx, selectedSlot.cy, range * rm, {
          fill: rm > 1.05 ? 'rgba(168, 85, 247, 0.12)' : rm < 0.95 ? 'rgba(251, 146, 60, 0.16)' : 'rgba(59, 130, 246, 0.13)',
          stroke: rm > 1.05 ? 'rgba(192, 132, 252, 0.75)' : rm < 0.95 ? 'rgba(253, 186, 116, 0.8)' : 'rgba(96, 165, 250, 0.6)',
          dashed: false,
        });
      }
    }

    if (hoveredSlotId !== null && hoveredSlotId !== selectedSlotId) {
      const hoveredSlot = track.getSlotById(hoveredSlotId);
      if (hoveredSlot && !hoveredSlot.unit) {
        this._drawRangeCircle(ctx, hoveredSlot.cx, hoveredSlot.cy, range, {
          fill: 'rgba(56, 189, 248, 0.09)',
          stroke: 'rgba(125, 211, 252, 0.45)',
          dashed: true,
        });
      }
    }
  }

  _drawRangeCircle(ctx, cx, cy, radius, { fill, stroke, dashed }) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (dashed) ctx.setLineDash([8, 6]);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  _drawBuffLinks(ctx, buffLinks, elapsedTime) {
    if (!buffLinks || buffLinks.length === 0) return;
    const bpmPulse = 0.5 + 0.5 * Math.sin(elapsedTime * Math.PI * 4);
    ctx.save();
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = `rgba(74, 222, 128, ${0.46 + bpmPulse * 0.34})`;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.setLineDash([6, 4]);
    for (let i = 0; i < buffLinks.length; i++) {
      const { fromSlot, toSlot } = buffLinks[i];
      ctx.beginPath();
      ctx.moveTo(fromSlot.cx, fromSlot.cy);
      ctx.lineTo(toSlot.cx, toSlot.cy);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawInnerSlotsAndUnits(
    ctx,
    track,
    hoveredSlotId,
    selectedSlotId,
    isEquipMode,
    elapsedTime,
    buffLinks,
    dragState,
  ) {
    ctx.save();
    const equipPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 8);
    const dragSrcId = dragState?.active ? dragState.fromSlotId : null;

    // 1패스: 바닥 표시 (방석/카드 없이 땅에 서 있는 느낌: 발밑 그림자 + 등급색 링)
    for (const slot of track.slots) {
      const { size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;
      const isSelected = slot.id === selectedSlotId;
      const isEquipTarget = isEquipMode && unit && unit.canEquipAugment;
      const isDragTarget = dragSrcId !== null && dragSrcId !== slot.id && isHovered;
      const ex = slot.cx;
      const ey = slot.cy + size * 0.33;
      const rx = size * 0.4;
      const ry = size * 0.145;
      const ell = (k = 1) => { ctx.beginPath(); ctx.ellipse(ex, ey, rx * k, ry * k, 0, 0, Math.PI * 2); };

      if (!unit) {
        // 빈 자리: 바닥에 옅은 그림자 + 작은 +
        ell();
        ctx.fillStyle = isDragTarget ? 'rgba(56, 189, 248, 0.35)' : (isHovered && !isEquipMode ? 'rgba(125, 211, 252, 0.28)' : 'rgba(40, 20, 6, 0.13)');
        ctx.fill();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isDragTarget || (isHovered && !isEquipMode) ? '#7dd3fc' : 'rgba(255, 240, 215, 0.32)';
        ctx.lineWidth = isDragTarget ? 2.4 : 1.4;
        ell();
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      // 발밑 그림자
      ell();
      ctx.fillStyle = 'rgba(30, 14, 0, 0.30)';
      ctx.fill();
      // 링 색
      let ring = GRADES[unit.grade].color;
      let lw = unit.grade === 'legendary' ? 2.6 : 2;
      if (isDragTarget) { ring = '#7dd3fc'; lw = 3; }
      else if (isEquipTarget) { ring = isHovered ? '#fde047' : `rgba(253, 224, 71, ${0.55 + equipPulse * 0.45})`; lw = 2.8; }
      else if (isSelected) { lw = lw + 1.8; }
      ctx.save();
      if (!isDragTarget && !isEquipTarget && (unit.grade === 'transcendent' || unit.grade === 'mythic')) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);
        const shift = (elapsedTime * 0.7) % 1;
        const grad = ctx.createLinearGradient(ex - rx, ey, ex + rx, ey);
        if (unit.grade === 'transcendent') {
          grad.addColorStop(0, '#facc15'); grad.addColorStop((0.35 + shift) % 1, '#ff3b30'); grad.addColorStop((0.7 + shift) % 1, '#fbbf24'); grad.addColorStop(1, '#ef4444');
          ctx.shadowColor = '#ff3b30';
        } else {
          grad.addColorStop(0, '#facc15'); grad.addColorStop((0.33 + shift) % 1, '#38bdf8'); grad.addColorStop((0.66 + shift) % 1, '#f472b6'); grad.addColorStop(1, '#facc15');
          ctx.shadowColor = '#facc15';
        }
        ctx.shadowBlur = 10 + pulse * 8;
        ctx.strokeStyle = grad;
        ctx.lineWidth = isSelected ? 4.6 : 3;
      } else {
        ctx.strokeStyle = ring;
        ctx.lineWidth = lw;
      }
      if (isSelected && !isDragTarget && !isEquipTarget) { ctx.shadowColor = typeof ring === 'string' && ring.startsWith('#') ? ring : '#ffffff'; ctx.shadowBlur = 14; }
      ell(1.04);
      ctx.stroke();
      ctx.restore();
      if (isSelected) {
        // 선택 마커: 유닛 머리 위에서 통통 튀는 ▼ (링 색은 등급 그대로 유지)
        const bob = Math.sin(elapsedTime * 7) * 2.5;
        const mx = slot.cx;
        const my = slot.y + size * 0.02 + bob;
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(20, 12, 4, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - 7, my);
        ctx.lineTo(mx + 7, my);
        ctx.lineTo(mx, my + 10);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }
      if (isDragTarget) { ell(); ctx.fillStyle = 'rgba(56, 189, 248, 0.28)'; ctx.fill(); }
      else if (isEquipTarget) { ell(); ctx.fillStyle = `rgba(250, 204, 21, ${0.16 + equipPulse * 0.16})`; ctx.fill(); }
    }

    // 2패스: 골드 서포터 초록 버프 연결선
    this._drawBuffLinks(ctx, buffLinks, elapsedTime);

    // 3패스: 캐릭터 스프라이트(또는 폴백 도형), 스택 배지, 증강 보석, 3합성 가능 표시
    for (const slot of track.slots) {
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;

      if (!unit) continue; // 빈 자리는 바닥 타원만 (＋ 표시 없음)

      const isDraggingThis = dragSrcId === slot.id;
      ctx.save();
      if (isDraggingThis) ctx.globalAlpha = 0.35;

      // 에이스 오라 (증강 3/3)
      if (unit.isAce) {
        ctx.save();
        ctx.shadowColor = '#facc15';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(slot.cx, slot.cy + size * 0.33, size * 0.44, size * 0.17, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3합성 가능 시 미세 황금 펄스 테두리
      if (unit.canRandomSynthesize) {
        const p = 0.5 + 0.5 * Math.sin(elapsedTime * 7);
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.4 + p * 0.55})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(slot.cx, slot.cy + size * 0.33, size * 0.46, size * 0.18, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 1칸 미니 유닛 삼각형 대형 렌더링 (1마리 100% / 2마리 좌우 78% / 3마리 삼각형 72%)
      const fiveSheet = getUnitFiveStepSheet(unit.defId);
      const staticSprite = fiveSheet ? null : getUnitSprite(unit.defId);
      const formation = getFormationLayout(unit.stack, size);

      for (let m = 0; m < unit.members.length; m++) {
        const fsm = unit.members[m];
        const pos = formation[m] || formation[0];
        const mx = slot.cx + pos.ox;
        const my = slot.cy + pos.oy;

        // 전용 프레임 시트가 있는 유닛은 코드 기반 흔들림/바운스를 완전히 비활성화 (제자리 묵직하게 고정)
        // 설원의 냉기 여제는 공중 부양 모션 적용
        let bounceY = 0;
        if (!fiveSheet) {
          if (unit.isLevitating) {
            bounceY = Math.sin(elapsedTime * 3.5) * 4.5 - 2;
          } else if (unit.isGoldSupporter) {
            bounceY = -Math.abs(Math.sin(elapsedTime * Math.PI * 2 + m * 0.7)) * 3;
          }
        }

        // 5단계 전투 상태에 따른 프로시저럴 포즈 (시트 없는 일반 캐릭터에만 적용)
        let sx = 1;
        let sy = 1;
        let poseOffsetX = 0;
        let poseOffsetY = 0;
        let poseTilt = 0;
        let lungeX = 0;
        let lungeY = 0;
        const aimCos = Math.cos(fsm.aimAngle);
        const aimSin = Math.sin(fsm.aimAngle);
        const facingRight = aimCos > 0.1;

        if (!fiveSheet) {
          const mStyle = unit.motionStyle || 'ranged';
          if (fsm.state === COMBAT_STATE.ALERT) {
            // 포착! 펄쩍 뛰며 적 발견
            const p = Math.sin(Math.min(1, fsm.timer / 0.10) * Math.PI);
            poseOffsetY = -6.5 * p - 2.0;
            sx = 0.90;
            sy = 1.14;
          } else if (fsm.state === COMBAT_STATE.LOAD) {
            // 힘 모으기 (Wind-up): 타겟 반대쪽으로 크게 젖히며 웅크림
            const p = Math.min(1, fsm.timer / 0.18);
            poseOffsetX = -aimCos * size * 0.12 * p;
            poseOffsetY = 4.0 * p;
            sx = 1 + 0.16 * p;
            sy = 1 - 0.16 * p;
            poseTilt = (facingRight ? -0.18 : 0.18) * p;
          } else if (fsm.state === COMBAT_STATE.AIM) {
            // 조준 대기 중에도 살아있는 호흡/위빙 모션
            const weave = Math.sin(elapsedTime * 10 + slot.id + m);
            poseOffsetX = aimCos * size * 0.04 + weave * 1.4;
            poseOffsetY = 1.5 + Math.abs(weave) * 1.2;
            sx = 1.05 + weave * 0.03;
            sy = 0.94 - weave * 0.03;
            poseTilt = (facingRight ? 0.09 : -0.09) + weave * 0.05;
          } else if (fsm.state === COMBAT_STATE.FIRE) {
            const k = fsm.recoil;
            if (mStyle === 'melee') {
              // 근접: 타겟 방향으로 과감하게 돌진 + 훅 스윙!
              sx = 1 + k * 0.24;
              sy = 1 - k * 0.16;
              poseOffsetY = -k * 4.5;
              lungeX = aimCos * k * size * 0.34;
              lungeY = aimSin * k * size * 0.34;
              poseTilt = (facingRight ? 0.28 : -0.28) * k;
            } else if (mStyle === 'magic') {
              // 마법/버프: 위로 붕 떠오르며 커지는 시전 포즈
              sx = 1 + k * 0.16;
              sy = 1 + k * 0.16;
              poseOffsetY = -k * size * 0.18;
              poseTilt = Math.sin(k * Math.PI) * (facingRight ? -0.14 : 0.14);
            } else {
              // 원거리 사격: 발사 반동(뒤로 튕김 + 들림)
              sx = 1 + k * 0.20;
              sy = 1 - k * 0.12;
              poseOffsetY = -k * 3.5;
              lungeX = -aimCos * k * size * 0.20;
              lungeY = -aimSin * k * size * 0.20;
              poseTilt = (facingRight ? -0.18 : 0.18) * k;
            }
          } else {
            // 대기: 쫀득한 젤리 숨쉬기
            const ph = elapsedTime * 2.8 + slot.id * 0.9 + m * 0.7;
            const br = Math.sin(ph);
            sy = 1 + br * 0.055;
            sx = 1 - br * 0.038;
            poseOffsetY = -br * 2.2;
          }
        }

        // 등장 팝: 소환·합성 직후 통통 튀며 커지는 연출
        if (unit.popStart == null) unit.popStart = elapsedTime;
        const popT = (elapsedTime - unit.popStart) / 0.42;
        let popScale = 1;
        if (popT < 1) {
          const c1 = 2.2;
          const t1 = popT - 1;
          popScale = Math.max(0.05, 1 + (c1 + 1) * t1 * t1 * t1 + c1 * t1 * t1);
        }

        ctx.save();
        ctx.translate(mx + poseOffsetX + lungeX, my + bounceY + poseOffsetY + lungeY);
        if (popScale !== 1) ctx.scale(popScale, popScale);

        // 고등급 오라: 발밑에서 은은하게 맥동하는 후광
        if (!fiveSheet && (unit.grade === 'legendary' || unit.grade === 'mythic' || unit.grade === 'transcendent')) {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 2.6 + m);
          const gr = ctx.createRadialGradient(0, size * 0.05, size * 0.05, 0, size * 0.05, size * (0.42 + pulse * 0.06));
          const col = unit.grade === 'transcendent' ? '255, 59, 48' : (unit.grade === 'mythic' ? '250, 204, 21' : '251, 146, 60');
          gr.addColorStop(0, `rgba(${col}, ${0.28 + pulse * 0.12})`);
          gr.addColorStop(1, `rgba(${col}, 0)`);
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(0, size * 0.05, size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (unit.defId === 'cross_tagteam_champ') {
          // 무패의 태그팀 챔피언: 치즈냥이(챔피언 복서) + 프렌치불독(챔피언 복서) 2인 태그팀 나란히 렌더링
          const catSp = getUnitSprite('cat_exotic_champ');
          const dogSp = getUnitSprite('dog_bulldog_champ');
          const box = size * 0.56;
          ctx.rotate(poseTilt);
          ctx.scale(sx, sy);
          if (catSp) {
            const sc1 = Math.min(box / catSp.width, box / catSp.height);
            ctx.drawImage(catSp, -size * 0.21 - (catSp.width * sc1) * 0.5, -(catSp.height * sc1) * 0.5, catSp.width * sc1, catSp.height * sc1);
          }
          if (dogSp) {
            const sc2 = Math.min(box / dogSp.width, box / dogSp.height);
            ctx.drawImage(dogSp, size * 0.21 - (dogSp.width * sc2) * 0.5, -(dogSp.height * sc2) * 0.5, dogSp.width * sc2, dogSp.height * sc2);
          }
        } else if (fiveSheet) {
          // 5프레임 가로 시트 (3200x420 -> 칸당 640x420): 제자리 고정, 코드 흔들림 없음
          const fw = fiveSheet.width / 5;
          const fh = fiveSheet.height;
          const frameIdx = fsm.frameIndex;
          const boxW = size * 0.94 * pos.scale;
          const boxH = size * 0.86 * pos.scale;
          const sc = Math.min(boxW / fw, boxH / fh);
          const dw = fw * sc;
          const dh = fh * sc;

          // 4번(조준)·5번(발사) 프레임만 타겟 좌우 방향에 맞춰 정렬
          if (facingRight && frameIdx >= 3) {
            ctx.scale(-1, 1);
          }
          ctx.drawImage(fiveSheet, frameIdx * fw, 0, fw, fh, -dw * 0.5, -dh * 0.5, dw, dh);
        } else if (staticSprite) {
          const pad = Math.max(4, size * 0.08);
          const boxW = (size - pad * 2) * pos.scale;
          const boxH = (size - pad * 2) * pos.scale;
          const sc = Math.min(boxW / staticSprite.width, boxH / staticSprite.height);
          const dw = staticSprite.width * sc;
          const dh = staticSprite.height * sc;

          ctx.rotate(poseTilt);
          if (facingRight) ctx.scale(-1, 1);
          ctx.scale(sx, sy);
          ctx.drawImage(staticSprite, -dw * 0.5, -dh * 0.5, dw, dh);

          // 경계(2번 상태) 시 머리 옆 눈 반짝임 ◇ 표시
          if (fsm.state === COMBAT_STATE.ALERT) {
            ctx.fillStyle = '#fde047';
            ctx.font = '900 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✦', dw * 0.3, -dh * 0.34);
          }
        } else {
          // 스프라이트 미로드 시 폴백 원
          const rFallback = Math.max(10, size * 0.25) * pos.scale;
          ctx.scale(sx, sy);
          ctx.beginPath();
          ctx.arc(0, 0, rFallback, 0, Math.PI * 2);
          ctx.fillStyle = GRADES[unit.grade].color;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#0f172a';
          ctx.stroke();

          ctx.fillStyle = '#0f172a';
          ctx.font = `900 ${Math.max(8, Math.round(size * 0.13))}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(unit.name.slice(0, 3), 0, 0);
        }

        ctx.restore();
      }

      // 좌상단: 진영 미니 아이콘 (고양이/강아지/공용)
      if (size >= 38) {
        ctx.font = `${size < 52 ? 10 : 11}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const sideIcon = unit.side === 'cat' ? '🐱' : (unit.side === 'both' ? '⚡' : '🐶');
        ctx.fillText(sideIcon, x + 3, y + 3);
      }

      // 우상단: 골드 서포터 마크 또는 인접 버프 수치
      if (unit.isGoldSupporter && size >= 40) {
        ctx.fillStyle = '#fde047';
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText('+G', x + size - 4, y + 4);
      } else if (unit.adjacentSupporterStacks > 0 && size >= 42) {
        ctx.fillStyle = '#4ade80';
        ctx.font = '800 9px sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`+${unit.adjacentSupporterStacks * 25}%`, x + size - 4, y + 4);
      }

      // 좌하단: 장착된 증강 보석 아이콘 (1~3개)
      if (unit.augments.length > 0) {
        const gemY = y + size - 8;
        for (let g = 0; g < unit.augments.length; g++) {
          const aug = AUGMENT_MAP[unit.augments[g]];
          const gx = x + 9 + g * 10;
          ctx.save();
          ctx.translate(gx, gemY);
          ctx.rotate(Math.PI * 0.25);
          ctx.fillStyle = aug ? aug.color : '#fde047';
          ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
          ctx.restore();
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }

  _drawDragGhost(ctx, dragState, elapsedTime) {
    if (!dragState || !dragState.active || !dragState.unit) return;
    const u = dragState.unit;
    const sprite = getUnitSprite(u.defId);
    const x = dragState.currX;
    const y = dragState.currY;

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fill();
    ctx.strokeStyle = GRADES[u.grade].color;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (sprite) {
      const sc = Math.min(46 / sprite.width, 46 / sprite.height);
      ctx.drawImage(sprite, x - (sprite.width * sc) * 0.5, y - (sprite.height * sc) * 0.5, sprite.width * sc, sprite.height * sc);
    }

    if (u.stack > 1) {
      ctx.fillStyle = '#fde047';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`x${u.stack}`, x + 18, y + 22);
    }
    ctx.restore();
  }

  _drawHeroDuo(ctx, heroDuo, elapsedTime) {
    if (!heroDuo) return;
    ctx.save();
    for (let i = 0; i < heroDuo.heroes.length; i++) {
      const h = heroDuo.heroes[i];
      const idleBob = Math.sin(elapsedTime * 5 + i * Math.PI) * 2.5;
      const radius = 14;
      const drawX = h.x;
      const drawY = h.y + idleBob;

      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.fillStyle = h.color;
      ctx.strokeStyle = h.stroke;
      ctx.lineWidth = 2;

      if (h.earType === 'cat') {
        ctx.beginPath();
        ctx.moveTo(-11, -6);
        ctx.lineTo(-13, -18);
        ctx.lineTo(-2, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(11, -6);
        ctx.lineTo(13, -18);
        ctx.lineTo(2, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(-13, -2, 5, 9, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(13, -2, 5, 9, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fillStyle = h.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = h.stroke;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-4.5, -1.5, 2, 0, Math.PI * 2);
      ctx.arc(4.5, -1.5, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
      ctx.font = '700 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(h.name, 0, radius + 3);
      ctx.restore();
    }
    ctx.restore();
  }

  _drawSpawnPoint(ctx, track, elapsedTime) {
    const pt = track.getPointAtDistance(0);
    const pulse = 1 + Math.sin(elapsedTime * 5) * 0.14;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    ctx.beginPath();
    ctx.arc(0, 0, 17 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 220, 140, 0.18)';
    ctx.fill();
    // 쥐구멍
    ctx.beginPath();
    ctx.ellipse(0, 1, 12, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1c1008';
    ctx.fill();
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#fff4d6';
    ctx.strokeStyle = 'rgba(40, 20, 4, 0.9)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeText('SPAWN', 0, -20);
    ctx.fillText('SPAWN', 0, -20);

    ctx.restore();
  }

  _drawShockwaves(ctx, shockwaves) {
    if (shockwaves.length === 0) return;
    ctx.save();
    for (let i = 0; i < shockwaves.length; i++) {
      const s = shockwaves[i];
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      if (s.fillColor) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = s.fillColor;
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha * 0.92;
      ctx.lineWidth = s.lineWidth * alpha;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawBeams(ctx, beams) {
    if (beams.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 14;
      ctx.lineWidth = b.width * (0.6 + alpha * 0.4);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, b.width * 0.36 * alpha);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawEnemies(ctx, track, enemies, enemyLimit, elapsedTime = 0) {
    const isDanger = enemies.length >= enemyLimit - 5;

    ctx.save();
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const pt = track.getPointAtDistance(enemy.distance);
      const isFlashing = enemy.hitFlashTimer > 0;

      if (enemy.knockbackTrailTimer > 0) {
        const trailAlpha = (enemy.knockbackTrailTimer / 0.26) * 0.48;
        const ghostPt = track.getPointAtDistance(enemy.distance + 14);
        ctx.save();
        ctx.globalAlpha = trailAlpha;
        ctx.beginPath();
        ctx.arc(ghostPt.x, ghostPt.y, enemy.radius * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.restore();
      }

      const mobImg = this._mobSprite(enemy.kind || 'mouse');
      if (mobImg) {
        const h = enemy.radius * (enemy.isBoss ? 3.0 : 3.3);
        const w = h * (mobImg.naturalWidth / mobImg.naturalHeight);
        const stride = (enemy.distance + enemy.id * 17) * 0.14;
        const isStopped = enemy.isFrozen || enemy.isStunned;
        const isVacuum = enemy.kind === 'vacuum';

        // 걷기 바운스 + 뒤뚱거림 + 착지 스쿼시
        let bob = 0;
        let waddleRot = 0;
        let walkSx = 1;
        let walkSy = 1;
        if (!isStopped) {
          if (isVacuum) {
            bob = Math.sin(elapsedTime * 22 + enemy.id) * 1.4;
            waddleRot = Math.sin(elapsedTime * 9 + enemy.id) * 0.08;
          } else {
            const hop = Math.abs(Math.sin(stride));
            bob = -hop * (enemy.isBoss ? 6.0 : 7.5);
            waddleRot = Math.sin(stride) * (enemy.isBoss ? 0.11 : 0.18);
            walkSx = 1 + (1 - hop) * 0.11;
            walkSy = 1 - (1 - hop) * 0.11;
          }
        }
        const hitJitterX = isFlashing ? (Math.random() - 0.5) * 3.5 : 0;

        ctx.save();
        ctx.translate(pt.x + hitJitterX, pt.y + bob);
        ctx.fillStyle = 'rgba(20, 8, 0, 0.32)';
        ctx.beginPath();
        ctx.ellipse(0, h * 0.4 - bob * 0.5, w * 0.36, h * 0.1, 0, 0, Math.PI * 2);
        ctx.fill();
        if (Math.cos(pt.angle) < -0.1) ctx.scale(-1, 1);
        ctx.rotate(waddleRot);
        ctx.scale(walkSx, walkSy);
        if (isFlashing) ctx.scale(1.18, 0.84);
        if (isFlashing) ctx.filter = 'brightness(1.75)';
        else if (enemy.isSlowed) ctx.filter = 'hue-rotate(160deg) saturate(1.4)';
        ctx.drawImage(mobImg, -w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, enemy.radius, 0, Math.PI * 2);
      if (isFlashing) ctx.fillStyle = '#ffffff';
      else if (enemy.isFrozen) ctx.fillStyle = '#67e8f9';
      else if (enemy.isBoss) ctx.fillStyle = '#be123c';
      else ctx.fillStyle = isDanger ? '#ff3b3b' : '#ef4444';
      ctx.fill();

      ctx.lineWidth = enemy.isBoss ? 3.5 : 2;
      ctx.strokeStyle = isFlashing
        ? '#fef08a'
        : (enemy.isFrozen
            ? '#ecfeff'
            : (enemy.isSlowed
                ? '#38bdf8'
                : (enemy.isBoss ? '#fde047' : (enemy.knockbackTrailTimer > 0 ? '#fde047' : '#24141d'))));
      ctx.stroke();
      }

      // 상태이상 시각 표시 (빙결 얼음 블록 / 기절 별 / 방깎 보라 링 / 출혈 점 / 현상수배)
      if (enemy.isFrozen) {
        const s = enemy.radius * 1.15;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.5;
        ctx.fillRect(pt.x - s, pt.y - s, s * 2, s * 2);
        ctx.strokeRect(pt.x - s, pt.y - s, s * 2, s * 2);
      }
      if (enemy.isStunned) {
        ctx.fillStyle = '#fde047';
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('★', pt.x, pt.y - enemy.radius - 13);
      }
      if (enemy.bleedStacks > 0) {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(pt.x + enemy.radius * 0.65, pt.y + enemy.radius * 0.55, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (enemy.permArmorShred > 0 || enemy.timedArmorTimer > 0) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, enemy.radius + 3.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (enemy.wantedBounty > 0) {
        ctx.fillStyle = '#facc15';
        ctx.font = '900 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('WANTED', pt.x, pt.y + enemy.radius + 11);
      }

      if (!isFlashing && !mobImg) {
        ctx.beginPath();
        ctx.arc(pt.x - enemy.radius * 0.3, pt.y - enemy.radius * 0.3, enemy.radius * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.fill();
      }

      if (enemy.isBoss) {
        const cy = pt.y - enemy.radius - 2;
        ctx.save();
        ctx.translate(pt.x, cy);
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-16, -13);
        ctx.lineTo(-6, -6);
        ctx.lineTo(0, -16);
        ctx.lineTo(6, -6);
        ctx.lineTo(16, -13);
        ctx.lineTo(14, 0);
        ctx.closePath();
        ctx.fillStyle = '#facc15';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#713f12';
        ctx.stroke();
        ctx.restore();

        const barW = 64;
        const barH = 8;
        const barX = pt.x - barW * 0.5;
        const barY = pt.y - enemy.radius - 28;
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

        ctx.fillStyle = 'rgba(15, 18, 30, 0.92)';
        ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(barX - 2, barY - 2, barW + 4, barH + 4);

        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(barX, barY, barW * ratio, barH);

        ctx.fillStyle = '#fde047';
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`BOSS ${Math.ceil(enemy.hp)}`, pt.x, barY - 3);
      } else {
        const barW = 24;
        const barH = 4;
        const barX = pt.x - barW * 0.5;
        const barY = pt.y - enemy.radius - 9;
        const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

        ctx.fillStyle = 'rgba(15, 18, 30, 0.85)';
        ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);

        ctx.fillStyle = ratio > 0.5 ? '#4ade80' : (ratio > 0.25 ? '#facc15' : '#f87171');
        ctx.fillRect(barX, barY, barW * ratio, barH);
      }
    }
    ctx.restore();
  }

  _drawProjectiles(ctx, projectiles) {
    ctx.save();
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];

      // 도베르만 전용 날아가는 닥스훈트 로켓 스프라이트
      if (p.rocketType === 'dachshund') {
        const rocketImg = getDachshundRocketSprite();
        if (rocketImg) {
          ctx.save();
          ctx.translate(p.x, p.y);
          // 닥스훈트 원본 스프라이트가 왼쪽을 보므로 진행 각도에 맞춰 회전/반전
          const goingRight = Math.cos(p.angle) >= 0;
          if (goingRight) {
            ctx.rotate(p.angle);
            ctx.scale(-1, 1);
          } else {
            ctx.rotate(p.angle + Math.PI);
          }
          const rw = 36;
          const rh = (rocketImg.height / rocketImg.width) * rw;
          ctx.drawImage(rocketImg, -rw * 0.5, -rh * 0.5, rw, rh);
          ctx.restore();
          continue;
        }
      }

      // 투사체 꼬리(Trail) 잔상
      if (p.trail && p.trail.length > 1 && p.rocketType !== 'dachshund') {
        const tColor = p.hasExplosive
          ? '#fb923c'
          : (p.isOverdriveShot ? (p.isPerfectShot ? '#fde047' : '#22d3ee') : '#fef08a');
        for (let t = 0; t < p.trail.length; t++) {
          const pt = p.trail[t];
          const frac = (t + 1) / (p.trail.length + 1);
          ctx.save();
          ctx.globalAlpha = frac * 0.42;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(1.5, p.radius * frac * 0.85), 0, Math.PI * 2);
          ctx.fillStyle = tColor;
          ctx.fill();
          ctx.restore();
        }
      }

      if (p.hasExplosive) {
        ctx.save();
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius + 1, 0, Math.PI * 2);
        ctx.fillStyle = '#fb923c';
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#fef08a';
        ctx.stroke();
        ctx.restore();
      } else if (p.isOverdriveShot) {
        ctx.save();
        ctx.shadowColor = p.isPerfectShot ? '#fde047' : '#22d3ee';
        ctx.shadowBlur = p.isPerfectShot ? 14 : 10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.isPerfectShot ? '#facc15' : '#22d3ee';
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#ca8a04';
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawSlashes(ctx, slashes) {
    if (!slashes || slashes.length === 0) return;
    ctx.save();
    for (let i = 0; i < slashes.length; i++) {
      const s = slashes[i];
      const t = 1 - Math.max(0, s.life / s.maxLife);
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = (1 - t * 0.5) * 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.75 + t * 0.45), -0.85, 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (1 - t * 0.5) * 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * (0.75 + t * 0.45), -0.65, 0.65);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawMuzzleFlashes(ctx, flashes) {
    if (!flashes || flashes.length === 0) return;
    ctx.save();
    for (let i = 0; i < flashes.length; i++) {
      const f = flashes[i];
      const alpha = Math.max(0, f.life / f.maxLife);
      const r = f.radius * (0.65 + (1 - alpha) * 0.7);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(r * 1.4, 0);
      ctx.lineTo(0, r * 0.42);
      ctx.lineTo(-r * 0.45, 0);
      ctx.lineTo(0, -r * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawDeathPops(ctx, pops) {
    if (!pops || pops.length === 0) return;
    ctx.save();
    for (let i = 0; i < pops.length; i++) {
      const d = pops[i];
      const alpha = Math.max(0, d.life / d.maxLife);
      const scale = 0.55 + alpha * 0.45;
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      if (d.img) {
        ctx.drawImage(d.img, -d.w * 0.5, -d.h * 0.5, d.w, d.h);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, d.radius, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    if (particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    }
    ctx.restore();
  }

  _drawFloatingTexts(ctx, texts) {
    if (texts.length === 0) return;
    ctx.save();
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${ft.size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15, 20, 34, 0.9)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}
