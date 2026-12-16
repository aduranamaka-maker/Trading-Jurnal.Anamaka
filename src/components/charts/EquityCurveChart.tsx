import React, { useState, useRef, useEffect, useId } from 'react';
import { EquityPoint } from '../../types';
import { formatCurrency } from '../../utils/calculations';
import { useTranslation } from '../../i18n';

interface EquityCurveChartProps {
  data: EquityPoint[];
  height?: number;
  initialBalance?: number;
}

function formatAxisEquity(val: number, compact: boolean): string {
  if (!compact || Math.abs(val) < 10000) {
    return formatCurrency(val).replace(/\.00$/, '');
  }
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    return `${sign}$${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  const k = abs / 1000;
  const formatted = Math.abs(k - Math.round(k)) < 0.05 ? Math.round(k).toString() : k.toFixed(1);
  return `${sign}$${formatted}k`;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  data,
  height = 260,
  initialBalance = 100000,
}) => {
  const { t } = useTranslation();
  const [hoverPoint, setHoverPoint] = useState<EquityPoint | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);
  const gradId = useId();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.round(entry.contentRect.width);
          if (w > 0) setContainerWidth(w);
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 w-full items-center justify-center rounded-xl border border-[#252833] tj-chart-well text-sm text-[#6C7482]">
        {t('charts.noEquityData')}
      </div>
    );
  }

  const isMobile = containerWidth < 520;
  const width = Math.max(280, containerWidth);
  const chartHeight = isMobile ? Math.max(225, Math.min(height, 250)) : height;
  const padding = isMobile
    ? { top: 18, right: 12, bottom: 26, left: 52 }
    : { top: 20, right: 20, bottom: 30, left: 64 };

  const values = data.map((d) => d.equity);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const rawSpan = rawMax - rawMin;
  // Add subtle vertical breathing room so flat or narrow curves stay legible
  const padAmount = rawSpan === 0 ? Math.max(Math.abs(rawMax) * 0.01, 50) : rawSpan * 0.08;
  const minVal = rawMin - padAmount;
  const maxVal = rawMax + padAmount;
  const valRange = maxVal - minVal === 0 ? 1 : maxVal - minVal;
  const midVal = (minVal + maxVal) / 2;

  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, chartHeight - padding.top - padding.bottom);

  const getX = (idx: number) => {
    if (data.length <= 1) return padding.left + plotWidth / 2;
    return padding.left + (idx / (data.length - 1)) * plotWidth;
  };

  const getY = (val: number) => {
    return chartHeight - padding.bottom - ((val - minVal) / valRange) * plotHeight;
  };

  const points = data.map((d, i) => `${getX(i)},${getY(d.equity)}`);
  const pathD = points.length > 0 ? `M ${points.join(' L ')}` : '';
  const areaD =
    points.length > 0
      ? `M ${getX(0)},${chartHeight - padding.bottom} L ${points.join(' L ')} L ${getX(
          data.length - 1
        )},${chartHeight - padding.bottom} Z`
      : '';

  const baselineVal = initialBalance;
  const baselineY =
    baselineVal >= minVal && baselineVal <= maxVal ? getY(baselineVal) : null;

  const isNetPositive = data[data.length - 1].cumulativePnl >= 0;
  const strokeColor = isNetPositive ? '#10B981' : '#EF4444';
  const fillGradientId = `${gradId}-${isNetPositive ? 'profit' : 'loss'}`;

  const handleScrub = (clientX: number, target: SVGSVGElement) => {
    if (data.length === 0) return;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padding.left, Math.min(width - padding.right, relX));
    const ratio = (clamped - padding.left) / plotWidth;
    const idx = Math.round(ratio * (data.length - 1));
    const clampedIdx = Math.max(0, Math.min(data.length - 1, idx));
    setHoverPoint(data[clampedIdx]);
  };

  const dotRadius = data.length > 35 ? (isMobile ? 1.8 : 2.2) : isMobile ? 2.6 : 3;

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-xl border border-[#252833] tj-chart-well p-1.5 sm:p-2.5"
    >
      {/* Floating inspection pill shown strictly on active hover / touch */}
      {hoverPoint && (
        <div
          dir="ltr"
          className="pointer-events-none absolute top-2.5 end-2.5 z-10 flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-[#343847] bg-[#161820]/95 px-2.5 py-1 text-[11px] font-mono tabular-nums text-[#C8D0DA] shadow-lg backdrop-blur-xs"
        >
          <span className="text-[#98A1AD]">
            {hoverPoint.symbol ? `${hoverPoint.symbol} · ` : ''}
            {hoverPoint.dateStr}
          </span>
          <span className="font-bold text-[#DFE5EB]">
            {formatCurrency(hoverPoint.equity)}
          </span>
          <span
            className={`font-semibold ${
              hoverPoint.cumulativePnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {hoverPoint.cumulativePnl >= 0 ? '+' : ''}
            {formatCurrency(hoverPoint.cumulativePnl)}
          </span>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="w-full h-auto block select-none touch-pan-y cursor-crosshair"
        onPointerMove={(e) => handleScrub(e.clientX, e.currentTarget)}
        onPointerDown={(e) => handleScrub(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHoverPoint(null)}
      >
        <defs>
          <linearGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines (top, mid, bottom) */}
        <line
          x1={padding.left}
          y1={padding.top}
          x2={width - padding.right}
          y2={padding.top}
          stroke="#252833"
          strokeDasharray="3 3"
        />
        <line
          x1={padding.left}
          y1={padding.top + plotHeight / 2}
          x2={width - padding.right}
          y2={padding.top + plotHeight / 2}
          stroke="#252833"
          strokeDasharray="3 3"
        />
        <line
          x1={padding.left}
          y1={chartHeight - padding.bottom}
          x2={width - padding.right}
          y2={chartHeight - padding.bottom}
          stroke="#343847"
        />

        {/* Baseline reference line */}
        {baselineY !== null && (
          <line
            x1={padding.left}
            y1={baselineY}
            x2={width - padding.right}
            y2={baselineY}
            stroke="#6C7482"
            strokeDasharray="4 4"
            strokeWidth="1"
            opacity="0.75"
          />
        )}

        {/* Crisp Y-Axis labels */}
        <text
          x={padding.left - 6}
          y={padding.top + 4}
          textAnchor="end"
          className="fill-[#7A828F] font-mono text-[10px] sm:text-[11px]"
        >
          {formatAxisEquity(maxVal, isMobile)}
        </text>
        <text
          x={padding.left - 6}
          y={padding.top + plotHeight / 2 + 3}
          textAnchor="end"
          className="fill-[#7A828F] font-mono text-[10px] sm:text-[11px]"
        >
          {formatAxisEquity(midVal, isMobile)}
        </text>
        <text
          x={padding.left - 6}
          y={chartHeight - padding.bottom + 3}
          textAnchor="end"
          className="fill-[#7A828F] font-mono text-[10px] sm:text-[11px]"
        >
          {formatAxisEquity(minVal, isMobile)}
        </text>

        {/* Shaded Area */}
        <path d={areaD} fill={`url(#${fillGradientId})`} />

        {/* Curve Stroke */}
        <path
          d={pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth={isMobile ? 2.4 : 2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data Points */}
        {data.map((point, idx) => {
          const x = getX(idx);
          const y = getY(point.equity);
          const isActive = hoverPoint?.index === point.index;

          return (
            <circle
              key={idx}
              cx={x}
              cy={y}
              r={isActive ? 5 : dotRadius}
              fill={
                point.tradePnl && point.tradePnl > 0
                  ? '#10B981'
                  : point.tradePnl && point.tradePnl < 0
                  ? '#EF4444'
                  : '#94A3B8'
              }
              stroke="#181A21"
              strokeWidth={isActive ? 2 : 1.2}
            />
          );
        })}

        {/* Active Crosshair */}
        {hoverPoint && (
          <g>
            <line
              x1={getX(hoverPoint.index)}
              y1={padding.top}
              x2={getX(hoverPoint.index)}
              y2={chartHeight - padding.bottom}
              stroke="#7A828F"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <line
              x1={padding.left}
              y1={getY(hoverPoint.equity)}
              x2={width - padding.right}
              y2={getY(hoverPoint.equity)}
              stroke="#7A828F"
              strokeDasharray="3 3"
              strokeWidth="0.75"
              opacity="0.6"
            />
          </g>
        )}

        {/* X-Axis labels */}
        {data.length > 0 && (
          <>
            <text
              x={padding.left}
              y={chartHeight - 7}
              textAnchor="start"
              className="fill-[#7A828F] font-mono text-[10px] sm:text-[11px]"
            >
              {data[0].dateStr}
            </text>
            {!isMobile && data.length > 4 && (
              <text
                x={getX(Math.floor(data.length / 2))}
                y={chartHeight - 7}
                textAnchor="middle"
                className="fill-[#7A828F] font-mono text-[11px]"
              >
                {data[Math.floor(data.length / 2)].dateStr}
              </text>
            )}
            {data.length > 1 && (
              <text
                x={width - padding.right}
                y={chartHeight - 7}
                textAnchor="end"
                className="fill-[#7A828F] font-mono text-[10px] sm:text-[11px]"
              >
                {data[data.length - 1].dateStr}
              </text>
            )}
          </>
        )}
      </svg>
    </div>
  );
};
