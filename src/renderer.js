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

  render(track, enemies, { elapsedTime, enemyLimit }) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    this._drawBackgroundGrid(ctx);
    this._drawTrack(ctx, track);
    this._drawDirectionChevrons(ctx, track);
    this._drawInnerSlots(ctx, track);
    this._drawSpawnPoint(ctx, track, elapsedTime);
    this._drawEnemies(ctx, track, enemies, enemyLimit);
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

    // 트랙 외곽선
    track.tracePath(ctx);
    ctx.strokeStyle = '#333d61';
    ctx.lineWidth = track.laneWidth + 8;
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

  _drawInnerSlots(ctx, track) {
    ctx.save();

    for (const slot of track.slots) {
      const r = 10;
      const { x, y, size } = slot;

      // 슬롯 배경
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, r);
      ctx.fillStyle = 'rgba(34, 42, 68, 0.65)';
      ctx.fill();

      // 점선 테두리 가이드라인
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#4e5d91';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      // 중앙 십자 가이드(+)
      const cross = Math.min(8, size * 0.14);
      ctx.strokeStyle = 'rgba(130, 148, 206, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(slot.cx - cross, slot.cy);
      ctx.lineTo(slot.cx + cross, slot.cy);
      ctx.moveTo(slot.cx, slot.cy - cross);
      ctx.lineTo(slot.cx, slot.cy + cross);
      ctx.stroke();

      // 슬롯 번호
      ctx.fillStyle = 'rgba(155, 168, 214, 0.5)';
      ctx.font = '600 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`S${slot.id + 1}`, x + 7, y + 6);
    }

    ctx.restore();
  }

  _drawSpawnPoint(ctx, track, elapsedTime) {
    const pt = track.getPointAtDistance(0);
    const pulse = 1 + Math.sin(elapsedTime * 5) * 0.14;

    ctx.save();
    ctx.translate(pt.x, pt.y);

    // 펄스 링
    ctx.beginPath();
    ctx.arc(0, 0, 18 * pulse, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 스폰 코어 점
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#7dd3fc';
    ctx.fill();

    // 라벨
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

      // 빨간색 원 본체
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, enemy.radius, 0, Math.PI * 2);
      ctx.fillStyle = isDanger ? '#ff3b3b' : '#ef4444';
      ctx.fill();

      // 선명한 외곽선
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#24141d';
      ctx.stroke();

      // 작은 하이라이트
      ctx.beginPath();
      ctx.arc(pt.x - enemy.radius * 0.3, pt.y - enemy.radius * 0.3, enemy.radius * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();
    }
    ctx.restore();
  }
}
