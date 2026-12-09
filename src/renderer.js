/**
 * Renderer — 순수 도형(원, 사각형, 선) 기반 2D 캔버스 렌더러
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
  }

  resize(width, height) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.floor(width * this.dpr);
    this.canvas.height = Math.floor(height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(track, enemies, projectiles, { elapsedTime, enemyLimit, hoveredSlotId, selectedSlotId }) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track);
    this._drawDirectionChevrons(ctx, track);
    this._drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawInnerSlotsAndUnits(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawSpawnPoint(ctx, track, elapsedTime);
    this._drawEnemies(ctx, track, enemies, enemyLimit);
    this._drawProjectiles(ctx, projectiles);
  }

  _drawBackgroundGrid(ctx) {
    ctx.fillStyle = '#141724';
    ctx.fillRect(0, 0, this.width, this.height);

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
    ctx.strokeStyle = 'rgba(148, 163, 212, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  _drawDirectionChevrons(ctx, track) {
    const count = 8;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 212, 0.35)';
    ctx.lineWidth = 2;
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

  /**
   * 빈 슬롯 호버 미리보기 사거리 원 + 선택된 유닛의 사거리 원
   */
  _drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId) {
    const range = track.getDefaultUnitRange();

    // 선택된 배치 유닛 사거리
    if (selectedSlotId !== null) {
      const selectedSlot = track.getSlotById(selectedSlotId);
      if (selectedSlot && selectedSlot.unit) {
        this._drawRangeCircle(ctx, selectedSlot.cx, selectedSlot.cy, range, {
          fill: 'rgba(59, 130, 246, 0.14)',
          stroke: 'rgba(96, 165, 250, 0.65)',
          dashed: false,
        });
      }
    }

    // 빈 슬롯 마우스 호버 미리보기 사거리
    if (hoveredSlotId !== null && hoveredSlotId !== selectedSlotId) {
      const hoveredSlot = track.getSlotById(hoveredSlotId);
      if (hoveredSlot && !hoveredSlot.unit) {
        this._drawRangeCircle(ctx, hoveredSlot.cx, hoveredSlot.cy, range, {
          fill: 'rgba(56, 189, 248, 0.10)',
          stroke: 'rgba(125, 211, 252, 0.55)',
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

  _drawInnerSlotsAndUnits(ctx, track, hoveredSlotId, selectedSlotId) {
    ctx.save();

    for (const slot of track.slots) {
      const r = 10;
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;
      const isSelected = slot.id === selectedSlotId;

      // 슬롯 배경
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, r);
      if (isSelected) {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
      } else if (isHovered && !unit) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      } else {
        ctx.fillStyle = 'rgba(34, 42, 68, 0.65)';
      }
      ctx.fill();

      // 슬롯 테두리
      if (unit) {
        ctx.setLineDash([]);
        ctx.strokeStyle = isSelected ? '#60a5fa' : '#4a6096';
        ctx.lineWidth = isSelected ? 2.5 : 2;
      } else {
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = isHovered ? '#7dd3fc' : '#4e5d91';
        ctx.lineWidth = 2;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 슬롯 번호
      ctx.fillStyle = 'rgba(155, 168, 214, 0.55)';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`S${slot.id + 1}`, x + 7, y + 6);

      if (!unit) {
        // 빈 슬롯 중앙 십자 가이드(+)
        const cross = Math.min(8, size * 0.14);
        ctx.strokeStyle = isHovered ? 'rgba(125, 211, 252, 0.75)' : 'rgba(130, 148, 206, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(slot.cx - cross, slot.cy);
        ctx.lineTo(slot.cx + cross, slot.cy);
        ctx.moveTo(slot.cx, slot.cy - cross);
        ctx.lineTo(slot.cx, slot.cy + cross);
        ctx.stroke();
      } else {
        // 배치된 기본 아군 유닛 (파란색 정사각형 + 발사 반동)
        const baseUnitSize = Math.round(size * 0.52);
        const scale = 1 + unit.recoil * 0.12;
        const uSize = baseUnitSize * scale;

        ctx.save();
        ctx.translate(slot.cx, slot.cy);

        // 본체 (파란색 정사각형)
        ctx.beginPath();
        ctx.roundRect(-uSize * 0.5, -uSize * 0.5, uSize, uSize, 6);
        ctx.fillStyle = unit.isOverdrive ? '#38bdf8' : '#3b82f6';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#172554';
        ctx.stroke();

        // 조준 방향 표시선 (작은 노란 코어/포구)
        ctx.rotate(unit.aimAngle);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(uSize * 0.2, -3, uSize * 0.36, 6);

        ctx.restore();
      }
    }

    ctx.restore();
  }

  _drawSpawnPoint(ctx, track, elapsedTime) {
    const pt = track.getPointAtDistance(0);
    const pulse = 1 + Math.sin(elapsedTime * 5) * 0.14;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    ctx.beginPath();
    ctx.arc(0, 0, 18 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SPAWN', 0, -24);

    ctx.restore();
  }

  _drawEnemies(ctx, track, enemies, enemyLimit) {
    const isDanger = enemies.length >= enemyLimit - 5;

    ctx.save();
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const pt = track.getPointAtDistance(enemy.distance);
      const isFlashing = enemy.hitFlashTimer > 0;

      // 적 본체 (피격 시 하얗게 반짝임)
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = isFlashing ? '#ffffff' : (isDanger ? '#ff3b3b' : '#ef4444');
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = isFlashing ? '#fca5a5' : '#24141d';
      ctx.stroke();

      if (!isFlashing) {
        ctx.beginPath();
        ctx.arc(pt.x - enemy.radius * 0.3, pt.y - enemy.radius * 0.3, enemy.radius * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();
      }

      // 적 머리 위 작은 체력 바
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
    ctx.restore();
  }

  _drawProjectiles(ctx, projectiles) {
    ctx.save();
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];

      // 노란색 원형 투사체
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ca8a04';
      ctx.stroke();
    }
    ctx.restore();
  }
}
