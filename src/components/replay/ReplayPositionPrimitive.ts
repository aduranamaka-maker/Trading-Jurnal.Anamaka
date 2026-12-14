import {
  AutoscaleInfo,
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  Logical,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import { CanvasRenderingTarget2D } from 'fancy-canvas';
import { CandleBar, ReplayTimeframe } from '../../types';
import { formatPrice } from '../../utils/calculations';
import { getTimeframeDurationSeconds } from '../../utils/replayEngine';

export interface ReplayPositionLabels {
  target: string;
  stop: string;
  long: string;
  short: string;
  durationDay: (count: number) => string;
  durationHour: (count: number) => string;
  durationMinute: (count: number) => string;
  durationSecond: (count: number) => string;
}

export interface ReplayPositionData {
  enabled: boolean;
  direction: 'LONG' | 'SHORT';
  symbol: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice?: number;
  entryTimeSec: number;
  exitTimeSec: number;
  isOpenTrade: boolean;
  bars: CandleBar[];
  timeframe: ReplayTimeframe;
  currentReplayTime: number;
  theme: 'dark' | 'light';
  fontFamily?: string;
  labels?: ReplayPositionLabels;
}

interface ComputedGeometry {
  xLeft: number;
  xRight: number;
  yEntry: number;
  yStop: number;
  yTarget: number;
  yExit: number | null;
  showExitPoint: boolean;
  durationSec: number;
  isPreviewOnly: boolean;
}

const DEFAULT_LABELS: ReplayPositionLabels = {
  target: 'Target',
  stop: 'Stop',
  long: 'LONG',
  short: 'SHORT',
  durationDay: (c) => `${c}d`,
  durationHour: (c) => `${c}h`,
  durationMinute: (c) => `${c}m`,
  durationSecond: (c) => `${c}s`,
};

function formatDurationCompact(seconds: number, labels: ReplayPositionLabels): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const totalSec = Math.floor(seconds);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days > 0) return hours > 0 ? `${labels.durationDay(days)} ${labels.durationHour(hours)}` : labels.durationDay(days);
  if (hours > 0) return mins > 0 ? `${labels.durationHour(hours)} ${labels.durationMinute(mins)}` : labels.durationHour(hours);
  if (mins > 0) return labels.durationMinute(mins);
  return labels.durationSecond(secs);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function computePositionGeometry(
  attached: SeriesAttachedParameter<Time>,
  data: ReplayPositionData
): ComputedGeometry | null {
  if (!data.enabled || data.bars.length === 0) return null;

  const { chart, series } = attached;
  const timeScale = chart.timeScale();
  const bars = data.bars;
  const tfDuration = getTimeframeDurationSeconds(data.timeframe);

  const yEntry = series.priceToCoordinate(data.entryPrice);
  const yStop = series.priceToCoordinate(data.stopLoss);
  const yTarget = series.priceToCoordinate(data.takeProfit);

  if (yEntry === null || yStop === null || yTarget === null) {
    return null;
  }

  // Determine exact bar spacing in CSS pixels
  const c0 = timeScale.logicalToCoordinate(0 as Logical);
  const c1 = timeScale.logicalToCoordinate(1 as Logical);
  let barSpacing = c0 !== null && c1 !== null ? Math.abs(c1 - c0) : 0;
  if (!barSpacing || !Number.isFinite(barSpacing)) {
    if (bars.length >= 2) {
      const xA = timeScale.timeToCoordinate(bars[0].time as Time);
      const xB = timeScale.timeToCoordinate(bars[1].time as Time);
      if (xA !== null && xB !== null) {
        barSpacing = Math.abs(xB - xA);
      }
    }
  }
  if (!barSpacing || !Number.isFinite(barSpacing)) {
    barSpacing = 10;
  }
  barSpacing = Math.max(3, barSpacing);

  const resolveTimeToX = (targetSec: number, mode: 'start' | 'end'): number | null => {
    const firstBar = bars[0];
    if (targetSec <= firstBar.time) {
      const xFirst = timeScale.timeToCoordinate(firstBar.time as Time);
      return xFirst !== null ? xFirst - barSpacing * 0.5 : null;
    }

    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i];
      const barClose = bar.time + tfDuration;

      if (targetSec >= bar.time && targetSec <= barClose) {
        const xBar = timeScale.timeToCoordinate(bar.time as Time);
        if (xBar === null) return null;
        const fraction = Math.min(1, Math.max(0, (targetSec - bar.time) / tfDuration));
        return xBar - barSpacing * 0.5 + fraction * barSpacing;
      }

      if (i < bars.length - 1 && targetSec > barClose && targetSec < bars[i + 1].time) {
        if (mode === 'start') {
          const xNext = timeScale.timeToCoordinate(bars[i + 1].time as Time);
          return xNext !== null ? xNext - barSpacing * 0.5 : null;
        } else {
          const xCurr = timeScale.timeToCoordinate(bar.time as Time);
          return xCurr !== null ? xCurr + barSpacing * 0.5 : null;
        }
      }
    }

    const lastBar = bars[bars.length - 1];
    const xLast = timeScale.timeToCoordinate(lastBar.time as Time);
    return xLast !== null ? xLast + barSpacing * 0.5 : null;
  };

  const lastBar = bars[bars.length - 1];
  const lastBarClose = lastBar.time + tfDuration;
  const isEntryRevealed = data.entryTimeSec < lastBarClose;

  let xLeft = resolveTimeToX(data.entryTimeSec, 'start');
  if (xLeft === null) return null;

  let xRight: number | null = null;
  let durationSec = 0;
  let isPreviewOnly = false;
  let showExitPoint = false;

  if (!isEntryRevealed) {
    // Step 0 preview right at the close edge of the initial closed candle
    isPreviewOnly = true;
    const previewWidth = Math.max(barSpacing * 4, 72);
    xRight = xLeft + previewWidth;
    if (!data.isOpenTrade && data.exitTimeSec > data.entryTimeSec) {
      durationSec = data.exitTimeSec - data.entryTimeSec;
    }
  } else {
    const hasValidExit = !data.isOpenTrade && data.exitTimeSec > data.entryTimeSec;
    const reachedExit = hasValidExit && data.currentReplayTime >= data.exitTimeSec;
    const effectiveEndSec = hasValidExit
      ? Math.min(data.currentReplayTime, data.exitTimeSec)
      : data.currentReplayTime;

    xRight = resolveTimeToX(effectiveEndSec, 'end');
    if (xRight === null) return null;

    if (xRight <= xLeft + 4) {
      xRight = xLeft + Math.max(4, Math.min(barSpacing * 0.6, 10));
    }

    durationSec = Math.max(0, effectiveEndSec - data.entryTimeSec);
    showExitPoint = reachedExit;
  }

  const yExit =
    showExitPoint && data.exitPrice && data.exitPrice > 0
      ? series.priceToCoordinate(data.exitPrice)
      : null;

  return {
    xLeft,
    xRight,
    yEntry,
    yStop,
    yTarget,
    yExit,
    showExitPoint,
    durationSec,
    isPreviewOnly,
  };
}

class PositionZoneRenderer implements IPrimitivePaneRenderer {
  private _attached: SeriesAttachedParameter<Time> | null;
  private _data: ReplayPositionData;

  constructor(attached: SeriesAttachedParameter<Time> | null, data: ReplayPositionData) {
    this._attached = attached;
    this._data = data;
  }

  draw(target: CanvasRenderingTarget2D): void {
    if (!this._attached || !this._data.enabled) return;
    const geom = computePositionGeometry(this._attached, this._data);
    if (!geom) return;

    const isDark = this._data.theme !== 'light';

    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const { xLeft, xRight, yEntry, yStop, yTarget, yExit, showExitPoint, isPreviewOnly } = geom;

      if (xRight < 0 || xLeft > mediaSize.width) return;

      const drawLeft = Math.max(-2, xLeft);
      const drawRight = Math.min(mediaSize.width + 2, xRight);
      const boxWidth = drawRight - drawLeft;
      if (boxWidth <= 0) return;

      ctx.save();

      // 1. Profit Zone (Entry <-> Take Profit)
      const profitTop = Math.min(yEntry, yTarget);
      const profitHeight = Math.abs(yTarget - yEntry);
      if (profitHeight > 0.5) {
        ctx.fillStyle = isDark
          ? isPreviewOnly
            ? 'rgba(16, 185, 129, 0.12)'
            : 'rgba(16, 185, 129, 0.17)'
          : isPreviewOnly
          ? 'rgba(16, 185, 129, 0.11)'
          : 'rgba(16, 185, 129, 0.15)';
        ctx.fillRect(drawLeft, profitTop, boxWidth, profitHeight);

        // Side vertical borders
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (xLeft >= -2) {
          ctx.moveTo(drawLeft, profitTop);
          ctx.lineTo(drawLeft, profitTop + profitHeight);
        }
        if (xRight <= mediaSize.width + 2) {
          ctx.moveTo(drawRight, profitTop);
          ctx.lineTo(drawRight, profitTop + profitHeight);
        }
        ctx.stroke();
      }

      // 2. Risk / Stop Loss Zone (Entry <-> Stop Loss)
      const riskTop = Math.min(yEntry, yStop);
      const riskHeight = Math.abs(yStop - yEntry);
      if (riskHeight > 0.5) {
        ctx.fillStyle = isDark
          ? isPreviewOnly
            ? 'rgba(239, 68, 68, 0.12)'
            : 'rgba(239, 68, 68, 0.17)'
          : isPreviewOnly
          ? 'rgba(239, 68, 68, 0.11)'
          : 'rgba(239, 68, 68, 0.15)';
        ctx.fillRect(drawLeft, riskTop, boxWidth, riskHeight);

        // Side vertical borders
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (xLeft >= -2) {
          ctx.moveTo(drawLeft, riskTop);
          ctx.lineTo(drawLeft, riskTop + riskHeight);
        }
        if (xRight <= mediaSize.width + 2) {
          ctx.moveTo(drawRight, riskTop);
          ctx.lineTo(drawRight, riskTop + riskHeight);
        }
        ctx.stroke();
      }

      // 3. Outer TP & SL horizontal borders
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#10B981';
      ctx.beginPath();
      ctx.moveTo(drawLeft, yTarget);
      ctx.lineTo(drawRight, yTarget);
      ctx.stroke();

      ctx.strokeStyle = '#EF4444';
      ctx.beginPath();
      ctx.moveTo(drawLeft, yStop);
      ctx.lineTo(drawRight, yStop);
      ctx.stroke();

      // 4. Entry Price divider line
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(drawLeft, yEntry);
      ctx.lineTo(drawRight, yEntry);
      ctx.stroke();

      // 5. Execution trace diagonal from Entry to Exit once closed
      if (showExitPoint && yExit !== null && xRight - xLeft > 6) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = isDark ? 'rgba(223, 229, 235, 0.55)' : 'rgba(30, 41, 59, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(xLeft, yEntry);
        ctx.lineTo(xRight, yExit);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    });
  }
}

class PositionOverlayRenderer implements IPrimitivePaneRenderer {
  private _attached: SeriesAttachedParameter<Time> | null;
  private _data: ReplayPositionData;

  constructor(attached: SeriesAttachedParameter<Time> | null, data: ReplayPositionData) {
    this._attached = attached;
    this._data = data;
  }

  draw(target: CanvasRenderingTarget2D): void {
    if (!this._attached || !this._data.enabled) return;
    const geom = computePositionGeometry(this._attached, this._data);
    if (!geom) return;

    const isDark = this._data.theme !== 'light';

    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const { xLeft, xRight, yEntry, yStop, yTarget, yExit, showExitPoint, durationSec } = geom;

      if (xRight < 0 || xLeft > mediaSize.width) return;

      ctx.save();

      // Anchor dots at entry (and exit when reached)
      if (xLeft >= 0 && xLeft <= mediaSize.width) {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = isDark ? '#111217' : '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(xLeft, yEntry, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (showExitPoint && yExit !== null && xRight >= 0 && xRight <= mediaSize.width) {
        const isWin =
          this._data.direction === 'LONG'
            ? (this._data.exitPrice ?? this._data.entryPrice) >= this._data.entryPrice
            : (this._data.exitPrice ?? this._data.entryPrice) <= this._data.entryPrice;
        ctx.fillStyle = isWin ? '#10B981' : '#EF4444';
        ctx.strokeStyle = isDark ? '#111217' : '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(xRight, yExit, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Compute TradingView-style stats
      const labels = this._data.labels || DEFAULT_LABELS;
      const fontFamily = this._data.fontFamily || "'JetBrains Mono', monospace";
      const riskDiff = Math.abs(this._data.entryPrice - this._data.stopLoss);
      const rewardDiff = Math.abs(this._data.takeProfit - this._data.entryPrice);
      const rrRatio = riskDiff > 0 ? rewardDiff / riskDiff : 0;
      const riskPct = (riskDiff / this._data.entryPrice) * 100;
      const rewardPct = (rewardDiff / this._data.entryPrice) * 100;
      const durationStr = formatDurationCompact(durationSec, labels);

      const drawPill = (
        text: string,
        anchorX: number,
        anchorY: number,
        bgColor: string,
        textColor: string,
        borderColor?: string
      ) => {
        ctx.font = `600 10px ${fontFamily}`;
        const metrics = ctx.measureText(text);
        const padX = 6;
        const pillH = 17;
        const pillW = Math.ceil(metrics.width) + padX * 2;

        const minX = 6;
        const maxX = Math.max(minX, mediaSize.width - pillW - 6);
        const px = Math.min(maxX, Math.max(minX, anchorX - pillW / 2));
        const py = Math.min(Math.max(4, anchorY - pillH / 2), mediaSize.height - pillH - 4);

        ctx.fillStyle = bgColor;
        drawRoundedRect(ctx, px, py, pillW, pillH, 4);
        ctx.fill();

        if (borderColor) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = 1;
          drawRoundedRect(ctx, px, py, pillW, pillH, 4);
          ctx.stroke();
        }

        ctx.fillStyle = textColor;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        ctx.fillText(text, px + pillW / 2, py + pillH / 2 + 0.5);
      };

      const clampedLeft = Math.max(0, xLeft);
      const clampedRight = Math.min(mediaSize.width, xRight);
      const centerX = (clampedLeft + clampedRight) / 2;

      const tpAboveEntry = yTarget < yEntry;
      const slAboveEntry = yStop < yEntry;
      const hasVerticalSpaceForTP = Math.abs(yTarget - yEntry) >= 22;
      const hasVerticalSpaceForSL = Math.abs(yStop - yEntry) >= 22;

      // Target Label (placed just outside the TP boundary so candles inside box stay clear)
      if (hasVerticalSpaceForTP) {
        const tpText = `${labels.target} ${formatPrice(this._data.takeProfit, this._data.symbol)} (+${rewardPct.toFixed(2)}%)`;
        const tpY = tpAboveEntry ? yTarget - 11 : yTarget + 11;
        drawPill(
          tpText,
          centerX,
          tpY,
          isDark ? 'rgba(5, 150, 105, 0.92)' : 'rgba(16, 185, 129, 0.94)',
          '#FFFFFF'
        );
      }

      // Stop Label (placed just outside the SL boundary)
      if (hasVerticalSpaceForSL) {
        const slText = `${labels.stop} ${formatPrice(this._data.stopLoss, this._data.symbol)} (-${riskPct.toFixed(2)}%)`;
        const slY = slAboveEntry ? yStop - 11 : yStop + 11;
        drawPill(
          slText,
          centerX,
          slY,
          isDark ? 'rgba(220, 38, 38, 0.92)' : 'rgba(239, 68, 68, 0.94)',
          '#FFFFFF'
        );
      }

      // Center Entry / Risk-Reward Badge
      const directionLabel = this._data.direction === 'LONG' ? labels.long : labels.short;
      const rrText = `${directionLabel} · R:R ${rrRatio > 0 ? `1:${rrRatio.toFixed(2)}` : '—'}${
        durationStr ? ` · ${durationStr}` : ''
      }`;
      drawPill(
        rrText,
        centerX,
        yEntry,
        isDark ? 'rgba(24, 26, 33, 0.94)' : 'rgba(248, 250, 252, 0.95)',
        isDark ? '#DFE5EB' : '#111217',
        '#38BDF8'
      );

      ctx.restore();
    });
  }
}

class PositionPaneView implements IPrimitivePaneView {
  private _primitive: ReplayPositionPrimitive;
  private _layer: PrimitivePaneViewZOrder;

  constructor(primitive: ReplayPositionPrimitive, layer: PrimitivePaneViewZOrder) {
    this._primitive = primitive;
    this._layer = layer;
  }

  zOrder(): PrimitivePaneViewZOrder {
    return this._layer;
  }

  renderer(): IPrimitivePaneRenderer | null {
    const data = this._primitive.getData();
    const attached = this._primitive.getAttached();
    if (!data.enabled || !attached) return null;
    return this._layer === 'bottom'
      ? new PositionZoneRenderer(attached, data)
      : new PositionOverlayRenderer(attached, data);
  }
}

export class ReplayPositionPrimitive implements ISeriesPrimitive<Time> {
  private _attached: SeriesAttachedParameter<Time> | null = null;
  private _data: ReplayPositionData;
  private _paneViews: readonly IPrimitivePaneView[];

  constructor(initialData: ReplayPositionData) {
    this._data = initialData;
    this._paneViews = [
      new PositionPaneView(this, 'bottom'),
      new PositionPaneView(this, 'top'),
    ];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this._attached = param;
    this._attached.requestUpdate();
  }

  detached(): void {
    this._attached = null;
  }

  updateData(nextData: ReplayPositionData): void {
    this._data = nextData;
    this._attached?.requestUpdate();
  }

  getData(): ReplayPositionData {
    return this._data;
  }

  getAttached(): SeriesAttachedParameter<Time> | null {
    return this._attached;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this._paneViews;
  }

  autoscaleInfo(): AutoscaleInfo | null {
    if (!this._data.enabled) return null;
    const minValue = Math.min(this._data.entryPrice, this._data.stopLoss, this._data.takeProfit);
    const maxValue = Math.max(this._data.entryPrice, this._data.stopLoss, this._data.takeProfit);
    if (
      !Number.isFinite(minValue) ||
      !Number.isFinite(maxValue) ||
      minValue <= 0 ||
      maxValue <= minValue
    ) {
      return null;
    }
    // Guard against outliers distorting the price axis
    if ((maxValue - minValue) / this._data.entryPrice > 1.5) {
      return null;
    }
    return {
      priceRange: {
        minValue,
        maxValue,
      },
    };
  }
}
