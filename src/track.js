/**
 * LoopTrack — 모서리가 둥근 직사각형 순환 트랙 + 내부 18칸(6x3) 꽉 찬 배치 슬롯 모듈
 *
 * Quest 1-4 업데이트:
 * - 18칸(6x3) 슬롯 크기와 간격을 트랙 내부 테두리와 비트 바 영역까지 꽉 차게 확대
 */
export class LoopTrack {
  constructor() {
    this.cx = 0;
    this.cy = 0;
    this.width = 620;
    this.height = 380;
    this.portrait = false;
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

  updateLayout(canvasWidth, canvasHeight) {
    const isNarrow = canvasWidth < 560;
    // 세로 화면(폰): 슬롯을 3열 x 6행으로 세워서 칸을 크게
    this.portrait = canvasWidth / canvasHeight < 0.85;
    const padX = Math.max(20, canvasWidth * 0.055);
    // 트랙 상단 중앙 주인공 듀오(냥아치 & 개야치) 대기 공간 확보
    const padYTop = this.portrait ? Math.max(92, canvasHeight * 0.12) + (this.topInset || 0) : Math.max(54, canvasHeight * 0.095);
    // 낮은 가로 화면(눕힌 폰): 소환 버튼을 옆으로 빼고 맵을 최대한 크게
    const shortLand = canvasHeight < 520 && canvasWidth > canvasHeight * 1.4;
    const padYBottom = shortLand ? 16 : (this.portrait ? Math.max(78, canvasHeight * 0.105) : Math.max(90, canvasHeight * 0.155));

    const availW = Math.max(260, canvasWidth - padX * 2);
    const availH = Math.max(220, canvasHeight - padYTop - padYBottom);

    const aspect = this.portrait ? 0.7 : (isNarrow ? 1.36 : 1.62);
    let w = Math.min(availW, 860);
    let h = w / aspect;
    if (this.portrait) {
      // 폰 세로: 가용 높이를 끝까지 쓰고, 가로는 화면 폭에 맞춤
      h = Math.min(availH, 980);
      w = Math.min(availW, h * 0.8, 640);
    } else if (h > availH) {
      h = Math.min(availH, 540);
      w = Math.min(availW, h * aspect);
    }

    this.width = w;
    this.height = h;
    this.cx = canvasWidth * 0.5;
    this.cy = padYTop + availH * 0.5;

    const minDim = Math.min(this.width, this.height);
    this.cornerRadius = Math.round(minDim * 0.135);
    this.laneWidth = this.portrait
      ? Math.max(20, Math.min(30, Math.round(minDim * 0.075)))
      : Math.max(24, Math.min(44, Math.round(minDim * 0.102)));

    this.topStraight = Math.max(0, this.width - 2 * this.cornerRadius);
    this.sideStraight = Math.max(0, this.height - 2 * this.cornerRadius);
    this.arcLength = 0.5 * Math.PI * this.cornerRadius;
    this.totalLength = 2 * this.topStraight + 2 * this.sideStraight + 4 * this.arcLength;

    this._buildInnerSlots();
  }

  /**
   * 구간별 요격을 위한 기본 유닛 사거리
   */
  getDefaultUnitRange() {
    return Math.round(Math.max(this.width, this.height) * (this.portrait ? 0.27 : 0.305));
  }

  /**
   * 트랙 내부 여백을 최소화해 6x3(18칸) 슬롯을 꽉 차게 배치
   */
  _buildInnerSlots() {
    const cols = this.portrait ? 3 : 6;
    const rows = this.portrait ? 6 : 3;

    const mg = this.portrait ? 5 : 10;
    const innerMarginX = this.laneWidth * 0.5 + mg;
    const innerMarginTop = this.laneWidth * 0.5 + mg;
    // 피버 비트 바 임시 비활성화: 하단 여백도 균형 있게 최소화
    const innerMarginBottom = this.laneWidth * 0.5 + mg;

    const innerW = Math.max(140, this.width - innerMarginX * 2);
    const innerH = Math.max(100, this.height - innerMarginTop - innerMarginBottom);

    const gap = this.portrait ? 4 : Math.max(5, Math.min(11, Math.round(Math.min(innerW, innerH) * 0.026)));
    const maxSlotW = (innerW - gap * (cols - 1)) / cols;
    const maxSlotH = (innerH - gap * (rows - 1)) / rows;
    const slotSize = Math.max(26, Math.floor(Math.min(maxSlotW, maxSlotH, 120)));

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
