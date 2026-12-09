/**
 * Renderer — 순수 도형(원, 사각형, 선) 기반 2D 캔버스 렌더러
 *
 * Quest 1-3 업데이트:
 * - 120 BPM 트랙 테두리 미세 펄스 (오버드라이브 시 시안/금색 강조)
 * - 그리드 하단 중앙 120 BPM 수렴형 비트 바 + 오버드라이브 남은 시간 게이지 + PERFECT/GOOD/MISS 팝업
 * - 오버드라이브 유닛 빛나는 하늘색/금색 테두리 박동 + 네온 시안 대형 탄환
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

  render(track, enemies, projectiles, rhythm, { elapsedTime, enemyLimit, hoveredSlotId, selectedSlotId }) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track, rhythm);
    this._drawDirectionChevrons(ctx, track);
    this._drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawInnerSlotsAndUnits(ctx, track, rhythm, hoveredSlotId, selectedSlotId);
    this._drawRhythmBar(ctx, track, rhythm);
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

  _drawTrack(ctx, track, rhythm) {
    ctx.save();
    const pulse = rhythm.beatPulse;
    const overdrive = rhythm.isOverdrive;

    // 120 BPM 박자마다 미세하게 펄스하는 외곽 테두리
    track.tracePath(ctx);
    if (overdrive) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = track.laneWidth + 9 + pulse * 4;
    } else {
      ctx.strokeStyle = `rgba(99, 122, 184, ${0.42 + pulse * 0.35})`;
      ctx.lineWidth = track.laneWidth + 7 + pulse * 3;
    }
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 트랙 도로 본체
    track.tracePath(ctx);
    ctx.strokeStyle = '#20263d';
    ctx.lineWidth = track.laneWidth;
    ctx.stroke();

    // 트랙 중앙 점선 가이드라인
    track.tracePath(ctx);
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = overdrive
      ? `rgba(125, 211, 252, ${0.28 + pulse * 0.25})`
      : 'rgba(148, 163, 212, 0.24)';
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

  _drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId) {
    const range = track.getDefaultUnitRange();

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

  _drawInnerSlotsAndUnits(ctx, track, rhythm, hoveredSlotId, selectedSlotId) {
    ctx.save();
    const pulse = rhythm.beatPulse;

    for (const slot of track.slots) {
      const r = Math.min(8, slot.size * 0.16);
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;
      const isSelected = slot.id === selectedSlotId;

      ctx.beginPath();
      ctx.roundRect(x, y, size, size, r);
      if (isSelected) {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
      } else if (isHovered && !unit) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      } else {
        ctx.fillStyle = 'rgba(34, 42, 68, 0.62)';
      }
      ctx.fill();

      if (unit) {
        ctx.setLineDash([]);
        ctx.strokeStyle = unit.isOverdrive
          ? `rgba(56, 189, 248, ${0.55 + pulse * 0.45})`
          : (isSelected ? '#60a5fa' : '#4a6096');
        ctx.lineWidth = isSelected ? 2.5 : 1.75;
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isHovered ? '#7dd3fc' : '#4e5d91';
        ctx.lineWidth = 1.5;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 슬롯 번호 (작은 화면에서는 간결하게)
      if (size >= 34) {
        ctx.fillStyle = 'rgba(155, 168, 214, 0.5)';
        ctx.font = `600 ${size < 46 ? 9 : 10}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`S${slot.id + 1}`, x + 5, y + 4);
      }

      if (!unit) {
        const cross = Math.min(7, size * 0.15);
        ctx.strokeStyle = isHovered ? 'rgba(125, 211, 252, 0.75)' : 'rgba(130, 148, 206, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(slot.cx - cross, slot.cy);
        ctx.lineTo(slot.cx + cross, slot.cy);
        ctx.moveTo(slot.cx, slot.cy - cross);
        ctx.lineTo(slot.cx, slot.cy + cross);
        ctx.stroke();
      } else {
        const baseUnitSize = Math.round(size * 0.54);
        const overdriveScale = unit.isOverdrive ? 1 + pulse * 0.08 : 1;
        const scale = (1 + unit.recoil * 0.12) * overdriveScale;
        const uSize = baseUnitSize * scale;

        ctx.save();
        ctx.translate(slot.cx, slot.cy);

        // 오버드라이브 박동 오라 (밝은 하늘색/금색)
        if (unit.isOverdrive) {
          ctx.save();
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 10 + pulse * 10;
          ctx.beginPath();
          ctx.roundRect(
            -uSize * 0.5 - 3,
            -uSize * 0.5 - 3,
            uSize + 6,
            uSize + 6,
            7,
          );
          ctx.strokeStyle = pulse > 0.45 ? '#fde047' : '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }

        // 유닛 본체 (파란색 정사각형)
        ctx.beginPath();
        ctx.roundRect(-uSize * 0.5, -uSize * 0.5, uSize, uSize, 5);
        ctx.fillStyle = unit.isOverdrive ? '#0ea5e9' : '#3b82f6';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = unit.isOverdrive ? '#fef08a' : '#172554';
        ctx.stroke();

        // 조준 방향 표시선
        ctx.rotate(unit.aimAngle);
        ctx.fillStyle = unit.isOverdrive ? '#67e8f9' : '#fde047';
        ctx.fillRect(uSize * 0.18, -2.5, uSize * 0.38, 5);

        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * 그리드 아래쪽 중앙 120 BPM 리듬 비트 바 + 오버드라이브 게이지 + 판정 팝업
   */
  _drawRhythmBar(ctx, track, rhythm) {
    const grid = track.gridBounds;
    const barW = Math.min(grid.width, 320);
    const barH = 18;
    const cx = track.cx;
    const trackInnerBottom = track.cy + track.height * 0.5 - track.laneWidth * 0.5;
    const gridBottom = grid.y + grid.height;
    const cy = gridBottom + (trackInnerBottom - gridBottom) * 0.52;

    const left = cx - barW * 0.5;
    const top = cy - barH * 0.5;

    ctx.save();

    // 배경 바
    ctx.beginPath();
    ctx.roundRect(left, top, barW, barH, 9);
    ctx.fillStyle = 'rgba(15, 20, 34, 0.88)';
    ctx.fill();
    ctx.strokeStyle = rhythm.isOverdrive
      ? `rgba(56, 189, 248, ${0.6 + rhythm.beatPulse * 0.4})`
      : '#3b4873';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 중앙 퍼펙트 존 하이라이트
    const perfectRatio = (rhythm.perfectWindow / rhythm.beatInterval) * 2;
    const zoneW = Math.max(18, barW * 0.5 * perfectRatio);
    ctx.fillStyle = rhythm.isOverdrive
      ? 'rgba(56, 189, 248, 0.25)'
      : 'rgba(250, 204, 21, 0.18)';
    ctx.fillRect(cx - zoneW * 0.5, top + 1.5, zoneW, barH - 3);

    // 중앙 타겟 선
    ctx.strokeStyle = rhythm.hitFlash > 0.1 ? '#ffffff' : '#fde047';
    ctx.lineWidth = 2.5 + rhythm.hitFlash * 2;
    ctx.beginPath();
    ctx.moveTo(cx, top - 3);
    ctx.lineTo(cx, top + barH + 3);
    ctx.stroke();

    // 양옆에서 중앙으로 수렴하는 120 BPM 비트 바 (phase 0 -> 1 동안 양 끝 -> 중앙 도달)
    const travel = rhythm.beatPhase; // 0에서 출발, 1(다음 정박)에 중앙 도달
    const halfW = barW * 0.5 - 8;
    const offset = (1 - travel) * halfW;

    const drawNote = (x) => {
      ctx.beginPath();
      ctx.roundRect(x - 3.5, top + 2.5, 7, barH - 5, 3);
      ctx.fillStyle = rhythm.isOverdrive ? '#38bdf8' : '#f8fafc';
      ctx.fill();
    };
    drawNote(cx - offset);
    drawNote(cx + offset);

    // 오버드라이브 남은 시간 얇은 게이지 (비트 바 바로 아래)
    const odH = 4;
    const odTop = top + barH + 5;
    ctx.fillStyle = 'rgba(30, 41, 66, 0.8)';
    ctx.fillRect(left + 12, odTop, barW - 24, odH);

    if (rhythm.isOverdrive) {
      const fillW = (barW - 24) * rhythm.overdriveRatio;
      const grad = ctx.createLinearGradient(left + 12, 0, left + barW - 12, 0);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#fde047');
      ctx.fillStyle = grad;
      ctx.fillRect(left + 12, odTop, fillW, odH);
    }

    // 좌측 라벨 (OVERDRIVE ON / 120 BPM)
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = rhythm.isOverdrive ? '#67e8f9' : 'rgba(155, 168, 214, 0.7)';
    ctx.fillText(
      rhythm.isOverdrive
        ? `OVERDRIVE ${rhythm.overdriveTimer.toFixed(1)}s`
        : '120 BPM · SPACE',
      left + 4,
      top - 3,
    );

    // 판정 피드백 텍스트 팝업 (PERFECT! / GOOD! / MISS)
    if (rhythm.feedback) {
      const { label, type, timer, duration } = rhythm.feedback;
      const progress = 1 - timer / duration;
      const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
      const lift = progress * 18;
      const scale = progress < 0.15 ? 0.85 + (progress / 0.15) * 0.25 : 1.0;

      ctx.save();
      ctx.translate(cx, top - 12 - lift);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let color = '#94a3b8';
      if (type === 'perfect') color = '#38bdf8';
      else if (type === 'good') color = '#fde047';

      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 20, 34, 0.9)';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(label, 0, 0);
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
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('SPAWN', 0, -21);

    ctx.restore();
  }

  _drawEnemies(ctx, track, enemies, enemyLimit) {
    const isDanger = enemies.length >= enemyLimit - 5;

    ctx.save();
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const pt = track.getPointAtDistance(enemy.distance);
      const isFlashing = enemy.hitFlashTimer > 0;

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

      if (p.isOverdriveShot) {
        // 크고 강렬한 네온 시안 오버드라이브 탄환
        ctx.save();
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 12;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ecfeff';
        ctx.stroke();

        // 밝은 흰색 코어
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.restore();
      } else {
        // 기본 노란색 원형 투사체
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
}
