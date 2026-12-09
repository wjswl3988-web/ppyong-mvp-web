/**
 * LoopTrack — 모서리가 둥근 직사각형 순환 트랙 + 내부 18칸(6x3) 배치 슬롯 모듈
 *
 * Quest 1-3 업데이트:
 * - 내부 슬롯을 가로 6칸 × 세로 3칸 (총 18칸, S1~S18)으로 확장
 * - 기본 사거리를 기존 대비 약 28% 축소하여 구간별 요격 전략성 확보
 */
export class LoopTrack {
  constructor() {
    this.cx = 0;
    this.cy = 0;
    this.width = 620;
    this.height = 380;
    this.cornerRadius = 52;
    this.laneWidth = 42;

    this.topStraight = 0;
    this.sideStraight = 0;
    this.arcLength = 0;
    this.totalLength = 1;

    this.slots = [];
    this.gridBounds = { x: 0, y: 0, width: 0, height: 0 };
    this.updateLayout(800, 600);
  }

  /**
   * 캔버스 크기에 맞춰 트랙과 내부 6x3 슬롯 레이아웃을 재계산
   */
  updateLayout(canvasWidth, canvasHeight) {
    const isNarrow = canvasWidth < 560;
    const padX = Math.max(24, canvasWidth * 0.065);
    const padYTop = Math.max(38, canvasHeight * 0.08);
    // 하단 리듬 버튼 영역 여유 확보
    const padYBottom = Math.max(92, canvasHeight * 0.16);

    const availW = Math.max(260, canvasWidth - padX * 2);
    const availH = Math.max(220, canvasHeight - padYTop - padYBottom);

    // 6x3 그리드가 균형 있게 들어가도록 가로형 비율 유지
    const aspect = isNarrow ? 1.32 : 1.56;
    let w = Math.min(availW, 820);
    let h = w / aspect;
    if (h > availH) {
      h = Math.min(availH, 520);
      w = Math.min(availW, h * aspect);
    }

    this.width = w;
    this.height = h;
    this.cx = canvasWidth * 0.5;
    this.cy = padYTop + availH * 0.5;

    const minDim = Math.min(this.width, this.height);
    this.cornerRadius = Math.round(minDim * 0.145);
    this.laneWidth = Math.max(26, Math.min(46, Math.round(minDim * 0.11)));

    this.topStraight = Math.max(0, this.width - 2 * this.cornerRadius);
    this.sideStraight = Math.max(0, this.height - 2 * this.cornerRadius);
    this.arcLength = 0.5 * Math.PI * this.cornerRadius;
    this.totalLength = 2 * this.topStraight + 2 * this.sideStraight + 4 * this.arcLength;

    this._buildInnerSlots();
  }

  /**
   * 트랙 크기에 비례한 기본 유닛 공격 사거리 반환
   * (Quest 1-2의 0.43 -> 0.305로 약 29% 축소하여 구간별 요격 유도)
   */
  getDefaultUnitRange() {
    return Math.round(Math.max(this.width, this.height) * 0.305);
  }

  /**
   * 트랙 안쪽에 가로 6칸 × 세로 3칸 (총 18칸) 정사각형 슬롯 생성
   */
  _buildInnerSlots() {
    const cols = 6;
    const rows = 3;

    const innerMarginX = this.laneWidth * 0.5 + 18;
    const innerMarginTop = this.laneWidth * 0.5 + 14;
    // 그리드 아래쪽에 120 BPM 비트 바 공간 확보
    const rhythmBarReserve = Math.max(38, Math.min(54, Math.round(this.height * 0.125)));
    const innerMarginBottom = this.laneWidth * 0.5 + rhythmBarReserve;

    const innerW = Math.max(120, this.width - innerMarginX * 2);
    const innerH = Math.max(90, this.height - innerMarginTop - innerMarginBottom);

    const gap = Math.max(5, Math.min(12, Math.round(Math.min(innerW, innerH) * 0.032)));
    const maxSlotW = (innerW - gap * (cols - 1)) / cols;
    const maxSlotH = (innerH - gap * (rows - 1)) / rows;
    const slotSize = Math.max(24, Math.floor(Math.min(maxSlotW, maxSlotH, 76)));

    const gridW = cols * slotSize + (cols - 1) * gap;
    const gridH = rows * slotSize + (rows - 1) * gap;
    const startX = this.cx - gridW * 0.5;
    const topInnerY = this.cy - this.height * 0.5 + innerMarginTop;
    const startY = topInnerY + (innerH - gridH) * 0.5;

    this.gridBounds = { x: startX, y: startY, width: gridW, height: gridH };

    const prevSlots = this.slots;
    const nextSlots = [];

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * (slotSize + gap);
        const y = startY + r * (slotSize + gap);
        nextSlots.push({
          id: idx,
          row: r,
          col: c,
          x,
          y,
          cx: x + slotSize * 0.5,
          cy: y + slotSize * 0.5,
          size: slotSize,
          unit: prevSlots[idx]?.unit ?? null,
        });
        idx++;
      }
    }

    this.slots = nextSlots;
  }

  getSlotAtPoint(x, y) {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (x >= s.x && x <= s.x + s.size && y >= s.y && y <= s.y + s.size) {
        return s;
      }
    }
    return null;
  }

  getSlotById(slotId) {
    return this.slots[slotId] ?? null;
  }

  normalizeDistance(distance) {
    const len = this.totalLength;
    return ((distance % len) + len) % len;
  }

  getPointAtDistance(distance) {
    let d = this.normalizeDistance(distance);

    const left = this.cx - this.width * 0.5;
    const right = this.cx + this.width * 0.5;
    const top = this.cy - this.height * 0.5;
    const bottom = this.cy + this.height * 0.5;
    const r = this.cornerRadius;

    if (d <= this.topStraight) {
      return { x: left + r + d, y: top, angle: 0 };
    }
    d -= this.topStraight;

    if (d <= this.arcLength) {
      const t = d / this.arcLength;
      const theta = -Math.PI * 0.5 + t * Math.PI * 0.5;
      return {
        x: right - r + Math.cos(theta) * r,
        y: top + r + Math.sin(theta) * r,
        angle: theta + Math.PI * 0.5,
      };
    }
    d -= this.arcLength;

    if (d <= this.sideStraight) {
      return { x: right, y: top + r + d, angle: Math.PI * 0.5 };
    }
    d -= this.sideStraight;

    if (d <= this.arcLength) {
      const t = d / this.arcLength;
      const theta = t * Math.PI * 0.5;
      return {
        x: right - r + Math.cos(theta) * r,
        y: bottom - r + Math.sin(theta) * r,
        angle: theta + Math.PI * 0.5,
      };
    }
    d -= this.arcLength;

    if (d <= this.topStraight) {
      return { x: right - r - d, y: bottom, angle: Math.PI };
    }
    d -= this.topStraight;

    if (d <= this.arcLength) {
      const t = d / this.arcLength;
      const theta = Math.PI * 0.5 + t * Math.PI * 0.5;
      return {
        x: left + r + Math.cos(theta) * r,
        y: bottom - r + Math.sin(theta) * r,
        angle: theta + Math.PI * 0.5,
      };
    }
    d -= this.arcLength;

    if (d <= this.sideStraight) {
      return { x: left, y: bottom - r - d, angle: -Math.PI * 0.5 };
    }
    d -= this.sideStraight;

    const t = Math.min(1, d / this.arcLength);
    const theta = Math.PI + t * Math.PI * 0.5;
    return {
      x: left + r + Math.cos(theta) * r,
      y: top + r + Math.sin(theta) * r,
      angle: theta + Math.PI * 0.5,
    };
  }

  tracePath(ctx) {
    const left = this.cx - this.width * 0.5;
    const top = this.cy - this.height * 0.5;
    const w = this.width;
    const h = this.height;
    const r = this.cornerRadius;

    ctx.beginPath();
    ctx.moveTo(left + r, top);
    ctx.lineTo(left + w - r, top);
    ctx.arcTo(left + w, top, left + w, top + r, r);
    ctx.lineTo(left + w, top + h - r);
    ctx.arcTo(left + w, top + h, left + w - r, top + h, r);
    ctx.lineTo(left + r, top + h);
    ctx.arcTo(left, top + h, left, top + h - r, r);
    ctx.lineTo(left, top + r);
    ctx.arcTo(left, top, left + r, top, r);
    ctx.closePath();
  }
}
