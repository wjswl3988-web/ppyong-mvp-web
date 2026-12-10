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

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track);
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
    this._drawEnemies(ctx, track, enemies, enemyLimit);
    this._drawProjectiles(ctx, projectiles);
    this._drawHeroDuo(ctx, heroDuo, elapsedTime);
    this._drawParticles(ctx, effects.particles);
    this._drawFloatingTexts(ctx, effects.floatingTexts);
    this._drawDragGhost(ctx, dragState, elapsedTime);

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
          fill: 'rgba(59, 130, 246, 0.13)',
          stroke: 'rgba(96, 165, 250, 0.6)',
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

    // 1패스: 슬롯 배경 및 등급별 테두리
    for (const slot of track.slots) {
      const r = Math.min(10, slot.size * 0.16);
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;
      const isSelected = slot.id === selectedSlotId;
      const isEquipTarget = isEquipMode && unit && unit.canEquipAugment;
      const isDragTarget = dragSrcId !== null && dragSrcId !== slot.id && isHovered;

      ctx.beginPath();
      ctx.roundRect(x, y, size, size, r);
      if (isDragTarget) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
      } else if (isEquipTarget) {
        ctx.fillStyle = isHovered
          ? 'rgba(250, 204, 21, 0.34)'
          : `rgba(56, 189, 248, ${0.18 + equipPulse * 0.16})`;
      } else if (unit) {
        ctx.fillStyle = GRADES[unit.grade].bg;
      } else if (isHovered) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      } else {
        ctx.fillStyle = 'rgba(34, 42, 68, 0.58)';
      }
      ctx.fill();

      // 테두리 색상 (등급별: 일반 회색 / 희귀 파랑 / 영웅 보라 / 전설 주황 / 신화 금색·무지개 / 초월 적황금 오라)
      if (unit) {
        ctx.setLineDash([]);
        if (isDragTarget) {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = 3;
        } else if (isEquipTarget) {
          ctx.strokeStyle = isHovered ? '#fde047' : `rgba(253, 224, 71, ${0.55 + equipPulse * 0.45})`;
          ctx.lineWidth = 2.8;
        } else if (unit.grade === 'transcendent') {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.2);
          ctx.save();
          ctx.shadowColor = '#ff3b30';
          ctx.shadowBlur = 14 + pulse * 10;
          const grad = ctx.createLinearGradient(x, y, x + size, y + size);
          const shift = (elapsedTime * 0.85) % 1;
          grad.addColorStop(0, '#facc15');
          grad.addColorStop((0.35 + shift) % 1, '#ff3b30');
          grad.addColorStop((0.70 + shift) % 1, '#fbbf24');
          grad.addColorStop(1, '#ef4444');
          ctx.strokeStyle = grad;
          ctx.lineWidth = isSelected ? 4.2 : 3.4;
          ctx.stroke();
          // 바깥쪽 맥동 황금-적색 오라 링
          ctx.beginPath();
          ctx.roundRect(x - 3 - pulse * 2, y - 3 - pulse * 2, size + 6 + pulse * 4, size + 6 + pulse * 4, r + 3);
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.35 + pulse * 0.45})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
          ctx.beginPath();
          ctx.roundRect(x, y, size, size, r);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.4;
        } else if (unit.grade === 'mythic') {
          const grad = ctx.createLinearGradient(x, y, x + size, y + size);
          const shift = (elapsedTime * 0.6) % 1;
          grad.addColorStop(0, '#facc15');
          grad.addColorStop((0.33 + shift) % 1, '#38bdf8');
          grad.addColorStop((0.66 + shift) % 1, '#f472b6');
          grad.addColorStop(1, '#facc15');
          ctx.strokeStyle = grad;
          ctx.lineWidth = isSelected ? 3.5 : 2.8;
        } else {
          ctx.strokeStyle = isSelected ? '#ffffff' : GRADES[unit.grade].color;
          ctx.lineWidth = isSelected ? 3 : (unit.grade === 'legendary' ? 2.6 : 2);
        }
      } else {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = isDragTarget ? '#7dd3fc' : (isHovered && !isEquipMode ? '#7dd3fc' : '#4e5d91');
        ctx.lineWidth = isDragTarget ? 2.5 : 1.5;
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // 빈 슬롯 번호
      if (!unit && size >= 34) {
        ctx.fillStyle = 'rgba(155, 168, 214, 0.42)';
        ctx.font = `600 ${size < 48 ? 9 : 10}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`S${slot.id + 1}`, x + 5, y + 4);
      }
    }

    // 2패스: 골드 서포터 초록 버프 연결선
    this._drawBuffLinks(ctx, buffLinks, elapsedTime);

    // 3패스: 캐릭터 스프라이트(또는 폴백 도형), 스택 배지, 증강 보석, 3합성 가능 표시
    for (const slot of track.slots) {
      const { x, y, size, unit } = slot;
      const isHovered = slot.id === hoveredSlotId;

      if (!unit) {
        const cross = Math.min(8, size * 0.14);
        ctx.strokeStyle = isHovered && !isEquipMode
          ? 'rgba(125, 211, 252, 0.75)'
          : 'rgba(130, 148, 206, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(slot.cx - cross, slot.cy);
        ctx.lineTo(slot.cx + cross, slot.cy);
        ctx.moveTo(slot.cx, slot.cy - cross);
        ctx.lineTo(slot.cx, slot.cy + cross);
        ctx.stroke();
        continue;
      }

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
        ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 8);
        ctx.stroke();
        ctx.restore();
      }

      // 3합성 가능 시 미세 황금 펄스 테두리
      if (unit.canRandomSynthesize) {
        const p = 0.5 + 0.5 * Math.sin(elapsedTime * 7);
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.4 + p * 0.55})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, size - 4, size - 4, 7);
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
        let poseOffsetY = 0;
        let poseTilt = 0;
        if (!fiveSheet) {
          if (fsm.state === COMBAT_STATE.ALERT) {
            poseOffsetY = -3;
            sx = 0.96;
            sy = 1.06;
          } else if (fsm.state === COMBAT_STATE.LOAD) {
            poseOffsetY = 2.5;
            sx = 1.08;
            sy = 0.88;
            poseTilt = -0.06;
          } else if (fsm.state === COMBAT_STATE.AIM) {
            poseOffsetY = 1.5;
            sx = 1.04;
            sy = 0.93;
            poseTilt = 0.05;
          } else if (fsm.state === COMBAT_STATE.FIRE) {
            const k = fsm.recoil;
            sx = 1 + k * 0.14;
            sy = 1 - k * 0.08;
            poseOffsetY = -k * 2;
          }
        }

        const facingRight = Math.cos(fsm.aimAngle) > 0.1;

        ctx.save();
        ctx.translate(mx, my + bounceY + poseOffsetY);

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

      if (!isFlashing) {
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
