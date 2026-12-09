/**
 * Renderer — 순수 도형(원, 사각형, 선) 기반 2D 캔버스 렌더러
 *
 * Quest 1-4 업데이트:
 * - Screen Shake 카메라 오프셋 적용
 * - RHYTHM COMBO 배지(비트 바 우측) 표시
 * - 넉백 중인 적 잔상(Afterimage) + 충격파 링(Shockwaves) + 타격 파편(Particles) 렌더링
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

  render(track, enemies, projectiles, rhythm, effects, { elapsedTime, enemyLimit, hoveredSlotId, selectedSlotId }) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const shake = effects.getShakeOffset();

    ctx.save();
    ctx.translate(shake.x, shake.y);

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track, rhythm);
    this._drawDirectionChevrons(ctx, track);
    this._drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawInnerSlotsAndUnits(ctx, track, rhythm, hoveredSlotId, selectedSlotId);
    this._drawRhythmBar(ctx, track, rhythm);
    this._drawSpawnPoint(ctx, track, elapsedTime);
    this._drawShockwaves(ctx, effects.shockwaves);
    this._drawEnemies(ctx, track, enemies, enemyLimit);
    this._drawProjectiles(ctx, projectiles);
    this._drawParticles(ctx, effects.particles);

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

  _drawTrack(ctx, track, rhythm) {
    ctx.save();
    const pulse = rhythm.beatPulse;
    const overdrive = rhythm.isOverdrive;
    const isPerfect = rhythm.isPerfectOverdrive;

    track.tracePath(ctx);
    if (isPerfect) {
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.48 + pulse * 0.45})`;
      ctx.lineWidth = track.laneWidth + 10 + pulse * 4;
    } else if (overdrive) {
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = track.laneWidth + 9 + pulse * 4;
    } else {
      ctx.strokeStyle = `rgba(99, 122, 184, ${0.42 + pulse * 0.35})`;
      ctx.lineWidth = track.laneWidth + 7 + pulse * 3;
    }
    ctx.lineJoin = 'round';
    ctx.stroke();

    track.tracePath(ctx);
    ctx.strokeStyle = '#20263d';
    ctx.lineWidth = track.laneWidth;
    ctx.stroke();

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
    const isPerfect = rhythm.isPerfectOverdrive;

    for (const slot of track.slots) {
      const r = Math.min(9, slot.size * 0.15);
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
          ? (isPerfect
              ? `rgba(250, 204, 21, ${0.6 + pulse * 0.4})`
              : `rgba(56, 189, 248, ${0.55 + pulse * 0.45})`)
          : (isSelected ? '#60a5fa' : '#4a6096');
        ctx.lineWidth = isSelected ? 2.5 : 1.75;
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isHovered ? '#7dd3fc' : '#4e5d91';
        ctx.lineWidth = 1.5;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      if (size >= 34) {
        ctx.fillStyle = 'rgba(155, 168, 214, 0.5)';
        ctx.font = `600 ${size < 48 ? 9 : 10}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`S${slot.id + 1}`, x + 5, y + 4);
      }

      if (!unit) {
        const cross = Math.min(8, size * 0.15);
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

        if (unit.isOverdrive) {
          ctx.save();
          ctx.shadowColor = isPerfect ? '#fde047' : '#38bdf8';
          ctx.shadowBlur = 10 + pulse * 10;
          ctx.beginPath();
          ctx.roundRect(
            -uSize * 0.5 - 3,
            -uSize * 0.5 - 3,
            uSize + 6,
            uSize + 6,
            7,
          );
          ctx.strokeStyle = isPerfect ? '#fde047' : (pulse > 0.45 ? '#fde047' : '#38bdf8');
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }

        ctx.beginPath();
        ctx.roundRect(-uSize * 0.5, -uSize * 0.5, uSize, uSize, 5);
        ctx.fillStyle = unit.isOverdrive ? '#0ea5e9' : '#3b82f6';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = unit.isOverdrive ? '#fef08a' : '#172554';
        ctx.stroke();

        ctx.rotate(unit.aimAngle);
        ctx.fillStyle = unit.isOverdrive ? '#67e8f9' : '#fde047';
        ctx.fillRect(uSize * 0.18, -2.5, uSize * 0.38, 5);

        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * 그리드 아래쪽 중앙 120 BPM 비트 바 + 오버드라이브 게이지 + RHYTHM COMBO 표시 + 판정 팝업
   */
  _drawRhythmBar(ctx, track, rhythm) {
    const grid = track.gridBounds;
    const barW = Math.min(grid.width * 0.72, 300);
    const barH = 16;
    const cx = track.cx;
    const trackInnerBottom = track.cy + track.height * 0.5 - track.laneWidth * 0.5;
    const gridBottom = grid.y + grid.height;
    const cy = gridBottom + (trackInnerBottom - gridBottom) * 0.52;

    const left = cx - barW * 0.5;
    const top = cy - barH * 0.5;

    ctx.save();

    // 배경 바
    ctx.beginPath();
    ctx.roundRect(left, top, barW, barH, 8);
    ctx.fillStyle = 'rgba(15, 20, 34, 0.9)';
    ctx.fill();
    ctx.strokeStyle = rhythm.isPerfectOverdrive
      ? `rgba(250, 204, 21, ${0.65 + rhythm.beatPulse * 0.35})`
      : (rhythm.isOverdrive
          ? `rgba(56, 189, 248, ${0.6 + rhythm.beatPulse * 0.4})`
          : '#3b4873');
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 정밀해진 PERFECT 존 하이라이트
    const perfectRatio = (rhythm.perfectWindow / rhythm.beatInterval) * 2;
    const zoneW = Math.max(12, barW * 0.5 * perfectRatio);
    ctx.fillStyle = rhythm.isOverdrive
      ? 'rgba(56, 189, 248, 0.3)'
      : 'rgba(250, 204, 21, 0.22)';
    ctx.fillRect(cx - zoneW * 0.5, top + 1.5, zoneW, barH - 3);

    // 중앙 타겟 선
    ctx.strokeStyle = rhythm.hitFlash > 0.1 ? '#ffffff' : '#fde047';
    ctx.lineWidth = 2.5 + rhythm.hitFlash * 2;
    ctx.beginPath();
    ctx.moveTo(cx, top - 3);
    ctx.lineTo(cx, top + barH + 3);
    ctx.stroke();

    // 양옆에서 중앙으로 수렴하는 비트 바
    const travel = rhythm.beatPhase;
    const halfW = barW * 0.5 - 7;
    const offset = (1 - travel) * halfW;

    const drawNote = (x) => {
      ctx.beginPath();
      ctx.roundRect(x - 3.5, top + 2, 7, barH - 4, 3);
      ctx.fillStyle = rhythm.isPerfectOverdrive ? '#fde047' : (rhythm.isOverdrive ? '#38bdf8' : '#f8fafc');
      ctx.fill();
    };
    drawNote(cx - offset);
    drawNote(cx + offset);

    // 오버드라이브 남은 시간 얇은 게이지
    const odH = 3.5;
    const odTop = top + barH + 4;
    ctx.fillStyle = 'rgba(30, 41, 66, 0.85)';
    ctx.fillRect(left + 10, odTop, barW - 20, odH);

    if (rhythm.isOverdrive) {
      const fillW = (barW - 20) * rhythm.overdriveRatio;
      const grad = ctx.createLinearGradient(left + 10, 0, left + barW - 10, 0);
      grad.addColorStop(0, '#38bdf8');
      grad.addColorStop(1, '#fde047');
      ctx.fillStyle = grad;
      ctx.fillRect(left + 10, odTop, fillW, odH);
    }

    // 비트 바 좌측 상태 라벨
    ctx.font = '800 10px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rhythm.isPerfectOverdrive
      ? '#fde047'
      : (rhythm.isOverdrive ? '#67e8f9' : 'rgba(155, 168, 214, 0.72)');
    const leftLabel = rhythm.isOverdrive
      ? `${rhythm.isPerfectOverdrive ? 'PERFECT' : 'GOOD'} ${rhythm.overdriveTimer.toFixed(1)}s`
      : '120 BPM';
    ctx.fillText(leftLabel, left - 8, cy);

    // 비트 바 우측 RHYTHM COMBO 표시
    ctx.save();
    const comboX = left + barW + 10;
    const comboScale = 1 + rhythm.comboPop * 0.28;
    ctx.translate(comboX, cy);
    ctx.scale(comboScale, comboScale);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '900 12px sans-serif';
    ctx.fillStyle = rhythm.combo >= 5
      ? '#fde047'
      : (rhythm.combo > 0 ? '#38bdf8' : 'rgba(148, 163, 212, 0.5)');
    ctx.fillText(`COMBO ${rhythm.combo}`, 0, 0);
    ctx.restore();

    // 판정 피드백 텍스트 팝업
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
    ctx.arc(0, 0, 16 * pulse, 0, Math.PI * 2);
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
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = s.lineWidth * alpha;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawEnemies(ctx, track, enemies, enemyLimit) {
    const isDanger = enemies.length >= enemyLimit - 5;

    ctx.save();
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      const pt = track.getPointAtDistance(enemy.distance);
      const isFlashing = enemy.hitFlashTimer > 0;

      // 넉백 잔상 (밀려나는 동안 앞쪽에 반투명 시안 잔상)
      if (enemy.knockbackTrailTimer > 0) {
        const trailAlpha = (enemy.knockbackTrailTimer / 0.22) * 0.45;
        const ghostPt = track.getPointAtDistance(enemy.distance + 12);
        ctx.save();
        ctx.globalAlpha = trailAlpha;
        ctx.beginPath();
        ctx.arc(ghostPt.x, ghostPt.y, enemy.radius * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.restore();
      }

      // 적 본체
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = isFlashing ? '#ffffff' : (isDanger ? '#ff3b3b' : '#ef4444');
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = isFlashing
        ? '#bae6fd'
        : (enemy.knockbackTrailTimer > 0 ? '#38bdf8' : '#24141d');
      ctx.stroke();

      if (!isFlashing) {
        ctx.beginPath();
        ctx.arc(pt.x - enemy.radius * 0.3, pt.y - enemy.radius * 0.3, enemy.radius * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();
      }

      // 머리 위 체력 바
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
        ctx.save();
        ctx.shadowColor = p.isPerfectShot ? '#fde047' : '#22d3ee';
        ctx.shadowBlur = p.isPerfectShot ? 16 : 12;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#22d3ee';
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = p.isPerfectShot ? '#fef08a' : '#ecfeff';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 0.44, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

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
}
