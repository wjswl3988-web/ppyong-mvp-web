import { AUGMENT_MAP } from './augments.js';

/**
 * Renderer — Stage 2 캔버스 렌더러
 * - 슬롯 하단 장착 증강 보석/별 아이콘(1~3개) + 3개 완성 시 에이스 금색 오라
 * - 증강 장착 대상 선택 모드(augment_equip) 시 장착 가능한 유닛 밝은 펄스 하이라이트
 * - 관통 레이저 빔, 광역 폭발탄, 뿅망치 지진파, 치명타 팝업 렌더링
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

  render(
    track,
    enemies,
    projectiles,
    rhythm,
    effects,
    heroDuo,
    buffLinks,
    { elapsedTime, enemyLimit, hoveredSlotId, selectedSlotId, isEquipMode },
  ) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const shake = effects.getShakeOffset();

    ctx.save();
    ctx.translate(shake.x, shake.y);

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track, rhythm);
    this._drawDirectionChevrons(ctx, track);
    this._drawRangeIndicators(ctx, track, hoveredSlotId, selectedSlotId);
    this._drawInnerSlotsAndUnits(ctx, track, rhythm, hoveredSlotId, selectedSlotId, isEquipMode, elapsedTime, buffLinks);
    this._drawFeverAndRhythmBar(ctx, track, rhythm);
    this._drawSpawnPoint(ctx, track, elapsedTime);
    this._drawShockwaves(ctx, effects.shockwaves);
    this._drawBeams(ctx, effects.beams);
    this._drawEnemies(ctx, track, enemies, enemyLimit);
    this._drawProjectiles(ctx, projectiles);
    this._drawHeroDuo(ctx, heroDuo, elapsedTime);
    this._drawParticles(ctx, effects.particles);
    this._drawFloatingTexts(ctx, effects.floatingTexts);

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
    const isFever = rhythm.isFever;
    const isPerfect = rhythm.isPerfectBoost;

    track.tracePath(ctx);
    if (isFever) {
      ctx.strokeStyle = isPerfect
        ? `rgba(250, 204, 21, ${0.5 + pulse * 0.45})`
        : `rgba(56, 189, 248, ${0.48 + pulse * 0.45})`;
      ctx.lineWidth = track.laneWidth + 10 + pulse * 4;
    } else if (rhythm.isFeverReady) {
      const readyGlow = 0.45 + Math.sin(rhythm.readyPulseTime * 7) * 0.25;
      ctx.strokeStyle = `rgba(250, 204, 21, ${readyGlow})`;
      ctx.lineWidth = track.laneWidth + 9;
    } else {
      ctx.strokeStyle = '#333d61';
      ctx.lineWidth = track.laneWidth + 8;
    }
    ctx.lineJoin = 'round';
    ctx.stroke();

    track.tracePath(ctx);
    ctx.strokeStyle = '#20263d';
    ctx.lineWidth = track.laneWidth;
    ctx.stroke();

    track.tracePath(ctx);
    ctx.setLineDash([10, 12]);
    ctx.strokeStyle = isFever
      ? `rgba(125, 211, 252, ${0.32 + pulse * 0.28})`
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
      if (selectedSlot && selectedSlot.unit && selectedSlot.unit.isDealer) {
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

  /**
   * 버프 서포터 -> 상하좌우 인접 딜러 은은한 초록색 연결선 (시각적 절제 + 명확한 시인성)
   */
  _drawBuffLinks(ctx, buffLinks, elapsedTime) {
    if (!buffLinks || buffLinks.length === 0) return;
    const bpmPulse = 0.5 + 0.5 * Math.sin(elapsedTime * Math.PI * 4);
    ctx.save();
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = `rgba(74, 222, 128, ${0.48 + bpmPulse * 0.34})`;
    ctx.lineWidth = 3.5;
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

  _drawInnerSlotsAndUnits(ctx, track, rhythm, hoveredSlotId, selectedSlotId, isEquipMode, elapsedTime, buffLinks) {
    ctx.save();
    const pulse = rhythm.beatPulse;
    const isPerfect = rhythm.isPerfectBoost;
    const equipPulse = 0.5 + 0.5 * Math.sin(elapsedTime * 8);

    // 1패스: 슬롯 배경 및 테두리 먼저 그리기
    for (const slot of track.slots) {
      const r = Math.min(9, slot.size * 0.15);
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;
      const isSelected = slot.id === selectedSlotId;
      const isEquipTarget = isEquipMode && unit && unit.canEquipAugment;

      ctx.beginPath();
      ctx.roundRect(x, y, size, size, r);
      if (isEquipTarget) {
        ctx.fillStyle = isHovered
          ? 'rgba(250, 204, 21, 0.34)'
          : `rgba(56, 189, 248, ${0.18 + equipPulse * 0.16})`;
      } else if (isSelected) {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
      } else if (isHovered && !unit) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      } else {
        ctx.fillStyle = 'rgba(34, 42, 68, 0.62)';
      }
      ctx.fill();

      if (unit) {
        ctx.setLineDash([]);
        if (isEquipTarget) {
          ctx.strokeStyle = isHovered ? '#fde047' : `rgba(253, 224, 71, ${0.55 + equipPulse * 0.45})`;
          ctx.lineWidth = isHovered ? 3 : 2.5;
        } else if (unit.isBuffer) {
          ctx.strokeStyle = isSelected ? '#4ade80' : 'rgba(74, 222, 128, 0.65)';
          ctx.lineWidth = isSelected ? 2.5 : 1.75;
        } else if (unit.isAce) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 2.5;
        } else if (unit.isOverdrive) {
          ctx.strokeStyle = isPerfect
            ? `rgba(250, 204, 21, ${0.6 + pulse * 0.4})`
            : `rgba(56, 189, 248, ${0.55 + pulse * 0.45})`;
          ctx.lineWidth = 2;
        } else {
          ctx.strokeStyle = isSelected ? '#60a5fa' : '#4a6096';
          ctx.lineWidth = isSelected ? 2.5 : 1.75;
        }
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isHovered && !isEquipMode ? '#7dd3fc' : '#4e5d91';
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
    }

    // 2패스: 슬롯 배경 위, 유닛 본체 아래에 초록 버프 연결선 그리기 (시인성 극대화)
    this._drawBuffLinks(ctx, buffLinks, elapsedTime);

    // 3패스: 빈 슬롯 십자 / 버프 서포터(초록 원형) / 공격 유닛(파란 사각형) 그리기
    for (const slot of track.slots) {
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;

      if (!unit) {
        const cross = Math.min(8, size * 0.15);
        ctx.strokeStyle = isHovered && !isEquipMode
          ? 'rgba(125, 211, 252, 0.75)'
          : 'rgba(130, 148, 206, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(slot.cx - cross, slot.cy);
        ctx.lineTo(slot.cx + cross, slot.cy);
        ctx.moveTo(slot.cx, slot.cy - cross);
        ctx.lineTo(slot.cx, slot.cy + cross);
        ctx.stroke();
      } else if (unit.isBuffer) {
        // [버프 서포터]: 초록색 원형, 120 BPM에 맞춰 제자리 통통 튀는 모션
        const beatWave = Math.abs(Math.sin(elapsedTime * Math.PI * 2)); // 120 BPM (0.5s 주기)
        const bounceY = -beatWave * 4.5;
        const rBuf = Math.round(size * 0.255);

        ctx.save();
        ctx.translate(slot.cx, slot.cy + bounceY);

        // 은은한 초록 버프 오라 링
        ctx.beginPath();
        ctx.arc(0, 0, rBuf + 4 + beatWave * 2, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.32 + beatWave * 0.25})`;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 본체 (초록 원형)
        ctx.beginPath();
        ctx.arc(0, 0, rBuf, 0, Math.PI * 2);
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#14532d';
        ctx.stroke();

        // 중앙 '+' 버프 마크
        const pSize = Math.max(4, rBuf * 0.42);
        ctx.strokeStyle = '#ecfdf5';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-pSize, 0);
        ctx.lineTo(pSize, 0);
        ctx.moveTo(0, -pSize);
        ctx.lineTo(0, pSize);
        ctx.stroke();

        ctx.restore();
      } else {
        const baseUnitSize = Math.round(size * 0.48);
        const overdriveScale = unit.isOverdrive ? 1 + pulse * 0.08 : 1;
        const scale = (1 + unit.recoil * 0.12) * overdriveScale;
        const uSize = baseUnitSize * scale;
        const unitCenterY = slot.cy - (unit.augments.length > 0 ? 4 : 0);

        ctx.save();
        ctx.translate(slot.cx, unitCenterY);

        // 인접 버프 서포터 적용 중이면 은은한 초록 외곽 링
        if (unit.adjacentBufferCount > 0) {
          ctx.beginPath();
          ctx.roundRect(-uSize * 0.5 - 5.5, -uSize * 0.5 - 5.5, uSize + 11, uSize + 11, 9);
          ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // 3증강 에이스 오라 (금색 테두리 광채)
        if (unit.isAce) {
          ctx.save();
          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 12 + Math.sin(elapsedTime * 6) * 4;
          ctx.beginPath();
          ctx.roundRect(-uSize * 0.5 - 4, -uSize * 0.5 - 4, uSize + 8, uSize + 8, 8);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.restore();
        } else if (unit.isOverdrive) {
          ctx.save();
          ctx.shadowColor = isPerfect ? '#fde047' : '#38bdf8';
          ctx.shadowBlur = 10 + pulse * 10;
          ctx.beginPath();
          ctx.roundRect(-uSize * 0.5 - 3, -uSize * 0.5 - 3, uSize + 6, uSize + 6, 7);
          ctx.strokeStyle = isPerfect ? '#fde047' : (pulse > 0.45 ? '#fde047' : '#38bdf8');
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
        ctx.strokeStyle = unit.isAce ? '#fef08a' : (unit.isOverdrive ? '#bae6fd' : '#172554');
        ctx.stroke();

        // 조준 방향 표시선
        ctx.rotate(unit.aimAngle);
        ctx.fillStyle = unit.hasAugment('laser')
          ? '#22d3ee'
          : (unit.isOverdrive ? '#67e8f9' : '#fde047');
        ctx.fillRect(uSize * 0.18, -2.5, uSize * 0.38, 5);

        ctx.restore();

        // 인접 버프 배지 (+35% / +70%...)
        if (unit.adjacentBufferCount > 0 && size >= 40) {
          ctx.fillStyle = '#4ade80';
          ctx.font = '800 9px sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.fillText(`+${unit.adjacentBufferCount * 35}%`, x + size - 4, y + 4);
        }

        // 슬롯 하단 장착된 증강 보석/별 아이콘 (최대 3개)
        if (unit.augments.length > 0) {
          const count = unit.augments.length;
          const gemSpacing = Math.min(13, size * 0.24);
          const startGemX = slot.cx - ((count - 1) * gemSpacing) * 0.5;
          const gemY = y + size - 8;

          for (let g = 0; g < count; g++) {
            const aug = AUGMENT_MAP[unit.augments[g]];
            const gx = startGemX + g * gemSpacing;
            ctx.save();
            ctx.translate(gx, gemY);
            ctx.rotate(Math.PI * 0.25);
            ctx.fillStyle = aug ? aug.color : '#fde047';
            ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
            ctx.restore();
          }
        }
      }
    }

    ctx.restore();
  }

  _drawFeverAndRhythmBar(ctx, track, rhythm) {
    const grid = track.gridBounds;
    const barW = Math.min(grid.width * 0.72, 310);
    const barH = 18;
    const cx = track.cx;
    const trackInnerBottom = track.cy + track.height * 0.5 - track.laneWidth * 0.5;
    const gridBottom = grid.y + grid.height;
    const cy = gridBottom + (trackInnerBottom - gridBottom) * 0.52;

    const left = cx - barW * 0.5;
    const top = cy - barH * 0.5;

    ctx.save();

    if (!rhythm.isFever) {
      const isReady = rhythm.isFeverReady;
      const flash = 0.5 + 0.5 * Math.sin(rhythm.readyPulseTime * 8);

      ctx.globalAlpha = isReady ? 1 : 0.62;
      ctx.beginPath();
      ctx.roundRect(left, top, barW, barH, 9);
      ctx.fillStyle = 'rgba(15, 20, 34, 0.86)';
      ctx.fill();

      const fillW = Math.max(0, (barW - 4) * rhythm.gaugeRatio);
      if (fillW > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(left + 2, top + 2, fillW, barH - 4, 7);
        if (isReady) {
          const grad = ctx.createLinearGradient(left, 0, left + barW, 0);
          grad.addColorStop(0, '#38bdf8');
          grad.addColorStop(0.5, '#fde047');
          grad.addColorStop(1, '#38bdf8');
          ctx.fillStyle = grad;
        } else {
          ctx.fillStyle = '#3b82f6';
        }
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.roundRect(left, top, barW, barH, 9);
      ctx.strokeStyle = isReady
        ? `rgba(253, 224, 71, ${0.6 + flash * 0.4})`
        : '#3b4873';
      ctx.lineWidth = isReady ? 2 : 1.5;
      ctx.stroke();

      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isReady ? '#0f172a' : '#cbd5f5';
      ctx.fillText(
        isReady
          ? 'PRESS SPACE FOR FEVER!'
          : `FEVER CHARGING  ${Math.floor(rhythm.feverGauge)}%`,
        cx,
        cy + 0.5,
      );

      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.roundRect(left, top, barW, barH, 9);
    ctx.fillStyle = 'rgba(15, 20, 34, 0.92)';
    ctx.fill();
    ctx.strokeStyle = rhythm.isPerfectBoost
      ? `rgba(250, 204, 21, ${0.7 + rhythm.beatPulse * 0.3})`
      : `rgba(56, 189, 248, ${0.65 + rhythm.beatPulse * 0.35})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    const perfectRatio = (rhythm.perfectWindow / rhythm.beatInterval) * 2;
    const zoneW = Math.max(14, barW * 0.5 * perfectRatio);
    ctx.fillStyle = rhythm.isPerfectBoost
      ? 'rgba(250, 204, 21, 0.32)'
      : 'rgba(56, 189, 248, 0.28)';
    ctx.fillRect(cx - zoneW * 0.5, top + 1.5, zoneW, barH - 3);

    ctx.strokeStyle = rhythm.hitFlash > 0.1 ? '#ffffff' : '#fde047';
    ctx.lineWidth = 2.5 + rhythm.hitFlash * 2;
    ctx.beginPath();
    ctx.moveTo(cx, top - 3);
    ctx.lineTo(cx, top + barH + 3);
    ctx.stroke();

    const halfW = barW * 0.5 - 7;
    const offset = (1 - rhythm.beatPhase) * halfW;
    const drawNote = (x) => {
      ctx.beginPath();
      ctx.roundRect(x - 3.5, top + 2.5, 7, barH - 5, 3);
      ctx.fillStyle = rhythm.isPerfectBoost ? '#fde047' : '#38bdf8';
      ctx.fill();
    };
    drawNote(cx - offset);
    drawNote(cx + offset);

    const odH = 3.5;
    const odTop = top + barH + 4;
    ctx.fillStyle = 'rgba(30, 41, 66, 0.85)';
    ctx.fillRect(left + 10, odTop, barW - 20, odH);

    const fillW = (barW - 20) * rhythm.feverRatio;
    const grad = ctx.createLinearGradient(left + 10, 0, left + barW - 10, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(1, '#fde047');
    ctx.fillStyle = grad;
    ctx.fillRect(left + 10, odTop, fillW, odH);

    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`FEVER ${rhythm.feverTimer.toFixed(1)}s`, left - 8, cy);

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
      : (rhythm.combo > 0 ? '#38bdf8' : 'rgba(148, 163, 212, 0.55)');
    ctx.fillText(`COMBO ${rhythm.combo}`, 0, 0);
    ctx.restore();

    if (rhythm.feedback) {
      const { label, type, timer, duration } = rhythm.feedback;
      const progress = 1 - timer / duration;
      const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
      const lift = progress * 18;
      const scale = progress < 0.15 ? 0.85 + (progress / 0.15) * 0.25 : 1.0;

      ctx.save();
      ctx.translate(cx, top - 14 - lift);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      ctx.font = '900 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let color = '#94a3b8';
      if (type === 'perfect') color = '#38bdf8';
      else if (type === 'good') color = '#fde047';

      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 20, 34, 0.92)';
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawHeroDuo(ctx, heroDuo, elapsedTime) {
    if (!heroDuo) return;

    ctx.save();
    for (let i = 0; i < heroDuo.heroes.length; i++) {
      const h = heroDuo.heroes[i];
      const isSlamming = h.slamTimer > 0;
      const idleBob = isSlamming ? 0 : Math.sin(elapsedTime * 5 + i * Math.PI) * 2.5;
      const radius = isSlamming ? 16 : 14;

      const drawX = isSlamming ? h.x - 24 : h.x;
      const drawY = (isSlamming ? h.y - 10 : h.y) + idleBob;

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

      if (!isSlamming) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
        ctx.font = '700 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(h.name, 0, radius + 3);
      }

      ctx.restore();

      if (isSlamming) {
        const progress = 1 - h.slamTimer / h.slamDuration;
        const bounce = progress < 0.25 ? (progress / 0.25) * 0.15 : 0.15 * (1 - (progress - 0.25) / 0.75);
        const angle = -0.08 - bounce;
        const alpha = progress > 0.72 ? Math.max(0, 1 - (progress - 0.72) / 0.28) : 1;
        const s = h.hammerScale;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(drawX + 6, drawY + 2);
        ctx.rotate(angle);

        const handleLen = 28 * s;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#713f12';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(0, -3.5 * s, handleLen, 7 * s, 3);
        ctx.fill();
        ctx.stroke();

        const headW = 22 * s;
        const headH = 38 * s;
        const headX = handleLen - 4 * s;
        const headY = -headH * 0.5;

        if (h.isPerfect) {
          ctx.shadowColor = '#fde047';
          ctx.shadowBlur = 16;
        }

        ctx.beginPath();
        ctx.roundRect(headX, headY, headW, headH, 7 * s);
        ctx.fillStyle = h.isPerfect ? '#ef4444' : '#f43f5e';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#4c0519';
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.fillRect(headX + 2, headY + 4 * s, headW - 4, 5 * s);
        ctx.fillRect(headX + 2, headY + headH - 9 * s, headW - 4, 5 * s);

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

      // 외곽 네온 글로우 빔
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

      // 내부 흰색 코어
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

  _drawEnemies(ctx, track, enemies, enemyLimit) {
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

      // 적 본체 (보스는 3배 크기 + 진홍색 + 왕관 + 굵은 체력 바)
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, enemy.radius, 0, Math.PI * 2);
      if (isFlashing) {
        ctx.fillStyle = '#ffffff';
      } else if (enemy.isBoss) {
        ctx.fillStyle = '#be123c';
      } else {
        ctx.fillStyle = isDanger ? '#ff3b3b' : '#ef4444';
      }
      ctx.fill();

      ctx.lineWidth = enemy.isBoss ? 3.5 : 2;
      ctx.strokeStyle = isFlashing
        ? '#fef08a'
        : (enemy.isBoss ? '#fde047' : (enemy.knockbackTrailTimer > 0 ? '#fde047' : '#24141d'));
      ctx.stroke();

      if (!isFlashing) {
        ctx.beginPath();
        ctx.arc(pt.x - enemy.radius * 0.3, pt.y - enemy.radius * 0.3, enemy.radius * 0.24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.fill();
      }

      if (enemy.isBoss) {
        // 보스 왕관 도형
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

        // 보스 굵은 체력 바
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
