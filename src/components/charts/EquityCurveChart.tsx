import React, { useState } from 'react';
import { EquityPoint } from '../../types';
import { formatCurrency } from '../../utils/calculations';
import { useTranslation } from '../../i18n';

interface EquityCurveChartProps {
  data: EquityPoint[];
  height?: number;
  initialBalance?: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  data,
  height = 260,
  initialBalance = 100000,
}) => {
  const { t } = useTranslation();
  const [hoverPoint, setHoverPoint] = useState<EquityPoint | null>(null);

  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 w-full items-center justify-center rounded-xl border border-[#252833] tj-chart-well text-sm text-[#6C7482]">
        {t('charts.noEquityData')}
      </div>
    );
  }

  const padding = { top: 20, right: 24, bottom: 32, left: 60 };
  const width = 800; // SVG viewBox coordinate width

  const values = data.map((d) => d.equity);

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const valRange = maxVal - minVal === 0 ? 1 : maxVal - minVal;

  const getX = (idx: number) => {
    if (data.length <= 1) return padding.left;
    return (
      padding.left +
      (idx / (data.length - 1)) * (width - padding.left - padding.right)
    );
  };

  const getY = (val: number) => {
    return (
      height -
      padding.bottom -
      ((val - minVal) / valRange) * (height - padding.top - padding.bottom)
    );
  };

  // Build SVG path
  const points = data.map((d, i) => `${getX(i)},${getY(d.equity)}`);

  const pathD = points.length > 0 ? `M ${points.join(' L ')}` : '';
  const areaD =
    points.length > 0
      ? `M ${getX(0)},${height - padding.bottom} L ${points.join(' L ')} L ${getX(
          data.length - 1
        )},${height - padding.bottom} Z`
      : '';

  // Baseline reference line for initial balance
  const baselineVal = initialBalance;
  const baselineY =
    baselineVal >= minVal && baselineVal <= maxVal
      ? getY(baselineVal)
      : null;

  const isNetPositive = data[data.length - 1].cumulativePnl >= 0;
  const strokeColor = isNetPositive ? '#10B981' : '#EF4444';
  const fillGradientId = isNetPositive
    ? 'equity-profit-gradient'
    : 'equity-loss-gradient';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 min-h-[26px]">
        <span className="text-xs font-medium text-[#98A1AD]">
          {t('charts.equityButton')}
        </span>

        {hoverPoint ? (
          <div className="text-xs text-[#C8D0DA] font-mono tabular-nums flex items-center gap-3">
            <span>
              {hoverPoint.symbol ? `${hoverPoint.symbol} · ` : ''}
              {hoverPoint.dateStr}
            </span>
            <span>
              {t('charts.balanceTooltip')}{' '}
              <span className="font-semibold text-[#DFE5EB]">
                {formatCurrency(hoverPoint.equity)}
              </span>{' '}
              (
              <span
                className={
                  hoverPoint.cumulativePnl >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }
              >
                {hoverPoint.cumulativePnl >= 0 ? '+' : ''}
                {formatCurrency(hoverPoint.cumulativePnl)}
              </span>
              )
            </span>
          </div>
        ) : (
          <div className="text-xs text-[#6C7482] font-mono tabular-nums">
            {`${t('charts.endEquityLabel')} ${formatCurrency(data[data.length - 1].equity)}`}
          </div>
        )}
      </div>

      <div className="relative w-full overflow-hidden rounded-xl border border-[#252833] tj-chart-well p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          preserveAspectRatio="none"
          onMouseLeave={() => setHoverPoint(null)}
        >
          <defs>
            <linearGradient id="equity-profit-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="equity-loss-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#EF4444" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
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
            y1={(height - padding.bottom + padding.top) / 2}
            x2={width - padding.right}
            y2={(height - padding.bottom + padding.top) / 2}
            stroke="#252833"
            strokeDasharray="3 3"
          />
          <line
            x1={padding.left}
            y1={height - padding.bottom}
            x2={width - padding.right}
            y2={height - padding.bottom}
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
            />
          )}

          {/* Y Axis labels */}
          <text
            x={padding.left - 8}
            y={padding.top + 4}
            textAnchor="end"
            className="fill-[#7A828F] font-mono text-[10px]"
          >
            {formatCurrency(maxVal).replace(/\.00$/, '')}
          </text>
          <text
            x={padding.left - 8}
            y={height - padding.bottom}
            textAnchor="end"
            className="fill-[#7A828F] font-mono text-[10px]"
          >
            {formatCurrency(minVal).replace(/\.00$/, '')}
          </text>

          {/* Shaded Area */}
          <path d={areaD} fill={`url(#${fillGradientId})`} />

          {/* Curve Stroke */}
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data Points and Interaction Nodes */}
          {data.map((point, idx) => {
            const x = getX(idx);
            const y = getY(point.equity);

            return (
              <g key={idx}>
                <circle
                  cx={x}
                  cy={y}
                  r={hoverPoint?.index === point.index ? 4.5 : 2}
                  fill={
                    point.tradePnl && point.tradePnl > 0
                      ? '#10B981'
                      : point.tradePnl && point.tradePnl < 0
                      ? '#EF4444'
                      : '#94A3B8'
                  }
                  stroke="#181A21"
                  strokeWidth="1.5"
                  className="transition-all duration-150"
                />
                {/* Invisible wide hit target for smooth hover on desktop & touch */}
                <rect
                  x={x - 12}
                  y={0}
                  width={24}
                  height={height}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverPoint(point)}
                  onTouchStart={() => setHoverPoint(point)}
                />
              </g>
            );
          })}

          {/* Hover Crosshair indicator */}
          {hoverPoint && (
            <g>
              <line
                x1={getX(hoverPoint.index)}
                y1={padding.top}
                x2={getX(hoverPoint.index)}
                y2={height - padding.bottom}
                stroke="#7A828F"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
            </g>
          )}

          {/* X Axis labels */}
          {data.length > 0 && (
            <>
              <text
                x={getX(0)}
                y={height - 10}
                textAnchor="start"
                className="fill-[#7A828F] font-mono text-[10px]"
              >
                {data[0].dateStr}
              </text>
              {data.length > 4 && (
                <text
                  x={getX(Math.floor(data.length / 2))}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#7A828F] font-mono text-[10px]"
                >
                  {data[Math.floor(data.length / 2)].dateStr}
                </text>
              )}
              <text
                x={getX(data.length - 1)}
                y={height - 10}
                textAnchor="end"
                className="fill-[#7A828F] font-mono text-[10px]"
              >
                {data[data.length - 1].dateStr}
              </text>
            </>
          )}
        </svg>
      </div>
    </div>
  );
};
