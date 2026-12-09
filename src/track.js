/**
 * LoopTrack — 모서리가 둥근 직사각형 순환 트랙 + 내부 유닛 배치 슬롯 모듈
 *
 * 설계 포인트:
 * - 트랙 전체 둘레 길이(totalLength)를 1차원 거리(distance)로 매개변수화
 * - getPointAtDistance(distance)는 양수/음수(넉백 포함) 모두 자동 순환 처리
 * - 내부 배치 슬롯(8칸: 4x2)은 추후 유닛 배치/드래그 스왑/증강 장착에 바로 연결 가능
 */
export class LoopTrack {
  constructor() {
    this.cx = 0;
    this.cy = 0;
    this.width = 560;
    this.height = 360;
    this.cornerRadius = 56;
    this.laneWidth = 48;

    this.topStraight = 0;
    this.sideStraight = 0;
    this.arcLength = 0;
    this.totalLength = 1;

    this.slots = [];
    this.updateLayout(800, 600);
  }

  /**
   * 캔버스 크기에 맞춰 트랙과 내부 슬롯 레이아웃을 재계산
   */
  updateLayout(canvasWidth, canvasHeight) {
    const isPortrait = canvasHeight > canvasWidth * 1.1;
    const padX = Math.max(36, canvasWidth * 0.09);
    const padYTop = Math.max(44, canvasHeight * 0.1);
    const padYBottom = Math.max(76, canvasHeight * 0.14);

    const availW = Math.max(220, canvasWidth - padX * 2);
    const availH = Math.max(220, canvasHeight - padYTop - padYBottom);

    if (isPortrait) {
      // 모바일 세로 화면: 세로형 둥근 직사각형 + 2x4 슬롯
      this.width = Math.min(availW, 440);
      this.height = Math.min(availH, this.width * 1.38);
      if (this.height < 280) this.height = Math.min(availH, 320);
    } else {
      // 데스크톱/가로 화면: 운빨존많겜 스타일 가로형 둥근 직사각형 + 4x2 슬롯
      const aspect = 1.52;
      let w = Math.min(availW, 740);
      let h = w / aspect;
      if (h > availH) {
        h = Math.min(availH, 480);
        w = h * aspect;
      }
      this.width = w;
      this.height = h;
    }

    this.cx = canvasWidth * 0.5;
    this.cy = padYTop + availH * 0.5;

    const minDim = Math.min(this.width, this.height);
    this.cornerRadius = Math.round(minDim * 0.16);
    this.laneWidth = Math.max(30, Math.min(52, Math.round(minDim * 0.125)));

    this.topStraight = Math.max(0, this.width - 2 * this.cornerRadius);
    this.sideStraight = Math.max(0, this.height - 2 * this.cornerRadius);
    this.arcLength = 0.5 * Math.PI * this.cornerRadius;
    this.totalLength = 2 * this.topStraight + 2 * this.sideStraight + 4 * this.arcLength;

    this._buildInnerSlots(isPortrait);
  }

  /**
   * 트랙 안쪽에 8개 정사각형 슬롯(가로 4x2 / 세로 2x4) 생성
   */
  _buildInnerSlots(isPortrait) {
    const cols = isPortrait ? 2 : 4;
    const rows = isPortrait ? 4 : 2;

    const innerMargin = this.laneWidth * 0.5 + 22;
    const innerW = Math.max(80, this.width - innerMargin * 2);
    const innerH = Math.max(80, this.height - innerMargin * 2);

    const gap = Math.max(10, Math.min(18, Math.round(Math.min(innerW, innerH) * 0.06)));
    const maxSlotW = (innerW - gap * (cols - 1)) / cols;
    const maxSlotH = (innerH - gap * (rows - 1)) / rows;
    const slotSize = Math.max(36, Math.floor(Math.min(maxSlotW, maxSlotH, 86)));

    const gridW = cols * slotSize + (cols - 1) * gap;
    const gridH = rows * slotSize + (rows - 1) * gap;
    const startX = this.cx - gridW * 0.5;
    const startY = this.cy - gridH * 0.5;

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

  /**
   * 1차원 거리 값을 [0, totalLength) 범위로 정규화 (음수 넉백 포함)
   */
  normalizeDistance(distance) {
    const len = this.totalLength;
    return ((distance % len) + len) % len;
  }

  /**
   * 거리(distance)를 받아 시계 방향 트랙 위의 (x, y) 좌표와 진행 각도(angle) 반환
   * distance = 0 지점은 좌측 상단 직선 시작점(스폰 포인트)
   */
  getPointAtDistance(distance) {
    let d = this.normalizeDistance(distance);

    const left = this.cx - this.width * 0.5;
    const right = this.cx + this.width * 0.5;
    const top = this.cy - this.height * 0.5;
    const bottom = this.cy + this.height * 0.5;
    const r = this.cornerRadius;

    // 1. 상단 직선 (좌 -> 우)
    if (d <= this.topStraight) {
      return { x: left + r + d, y: top, angle: 0 };
    }
    d -= this.topStraight;

    // 2. 우상단 코너 (시계 방향: -90도 -> 0도)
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

    // 3. 우측 직선 (상 -> 하)
    if (d <= this.sideStraight) {
      return { x: right, y: top + r + d, angle: Math.PI * 0.5 };
    }
    d -= this.sideStraight;

    // 4. 우하단 코너 (0도 -> 90도)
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

    // 5. 하단 직선 (우 -> 좌)
    if (d <= this.topStraight) {
      return { x: right - r - d, y: bottom, angle: Math.PI };
    }
    d -= this.topStraight;

    // 6. 좌하단 코너 (90도 -> 180도)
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

    // 7. 좌측 직선 (하 -> 상)
    if (d <= this.sideStraight) {
      return { x: left, y: bottom - r - d, angle: -Math.PI * 0.5 };
    }
    d -= this.sideStraight;

    // 8. 좌상단 코너 (180도 -> 270도)
    const t = Math.min(1, d / this.arcLength);
    const theta = Math.PI + t * Math.PI * 0.5;
    return {
      x: left + r + Math.cos(theta) * r,
      y: top + r + Math.sin(theta) * r,
      angle: theta + Math.PI * 0.5,
    };
  }

  /**
   * 둥근 직사각형 경로를 캔버스 컨텍스트에 생성
   */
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
