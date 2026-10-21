import React, { useEffect, useRef, useState } from 'react';
import {
  createChart,
  ColorType,
  LineStyle,
  CrosshairMode,
  IChartApi,
  ISeriesApi,
  CandlestickSeries,
  HistogramSeries,
} from 'lightweight-charts';
import { CandleBar, Trade } from '../../types';
import { formatCurrency, formatPrice } from '../../utils/calculations';

interface ReplayCandleChartProps {
  bars: CandleBar[];
  trade: Trade;
  currentReplayTime?: number;
  entryCandleTime?: number;
  exitCandleTime?: number;
  height?: number;
  theme?: 'dark' | 'light';
}

export const ReplayCandleChart: React.FC<ReplayCandleChartProps> = ({
  bars,
  trade,
  currentReplayTime,
  entryCandleTime,
  exitCandleTime,
  height = 480,
  theme = 'dark',
}) => {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  const [hoveredBar, setHoveredBar] = useState<CandleBar | null>(null);

  // Initialize Lightweight Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const container = chartContainerRef.current;
    const isDark = theme !== 'light';

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#070A0F' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.4)' : 'rgba(226, 232, 240, 0.8)', style: LineStyle.Dotted },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.4)' : 'rgba(226, 232, 240, 0.8)', style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#1E293B' : '#E2E8F0',
        },
        horzLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#1E293B' : '#E2E8F0',
        },
      },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
        scaleMargins: {
          top: 0.1,
          bottom: 0.2, // Leaves room for volume histogram below
        },
      },
    });

    chartRef.current = chart;

    // Candlestick series
    const candleSeries = (chart as any).addSeries
      ? (chart as any).addSeries(CandlestickSeries, {
          upColor: '#10B981',
          downColor: '#EF4444',
          borderVisible: false,
          wickUpColor: '#10B981',
          wickDownColor: '#EF4444',
        })
      : (chart as any).addCandlestickSeries({
          upColor: '#10B981',
          downColor: '#EF4444',
          borderVisible: false,
          wickUpColor: '#10B981',
          wickDownColor: '#EF4444',
        });

    candleSeriesRef.current = candleSeries;

    // Volume Series
    const volumeSeries = (chart as any).addSeries
      ? (chart as any).addSeries(HistogramSeries, {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume_scale',
        })
      : (chart as any).addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume_scale',
        });

    chart.priceScale('volume_scale').applyOptions({
      scaleMargins: {
        top: 0.8,
        bottom: 0,
      },
    });

    volumeSeriesRef.current = volumeSeries;

    // Entry Price Line
    candleSeries.createPriceLine({
      price: trade.entryPrice,
      color: '#38BDF8',
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: `ENTRY (${trade.direction})`,
    });

    // Stop Loss Line
    if (trade.stopLoss && trade.stopLoss > 0) {
      candleSeries.createPriceLine({
        price: trade.stopLoss,
        color: '#EF4444',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'STOP LOSS',
      });
    }

    // Take Profit Line
    if (trade.takeProfit && trade.takeProfit > 0) {
      candleSeries.createPriceLine({
        price: trade.takeProfit,
        color: '#10B981',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'TAKE PROFIT',
      });
    }

    // Crosshair move subscription for hover telemetry
    chart.subscribeCrosshairMove((param) => {
      if (
        param.point === undefined ||
        !param.time ||
        param.point.x < 0 ||
        param.point.x > container.clientWidth ||
        param.point.y < 0 ||
        param.point.y > container.clientHeight
      ) {
        setHoveredBar(null);
      } else {
        const barData = param.seriesData.get(candleSeries) as any;
        if (barData) {
          setHoveredBar({
            time: Number(param.time),
            open: barData.open,
            high: barData.high,
            low: barData.low,
            close: barData.close,
            volume: 0,
          });
        }
      }
    });

    // ResizeObserver for clean responsive behavior across desktop, tablet, and mobile
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect && chartRef.current) {
          chartRef.current.applyOptions({
            width: Math.floor(entry.contentRect.width),
            height: Math.floor(entry.contentRect.height) || height,
          });
        }
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [trade, height]); // Re-create if trade changes

  // Update theme dynamically without re-creating series
  useEffect(() => {
    if (!chartRef.current) return;
    const isDark = theme !== 'light';

    chartRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#070A0F' : '#FFFFFF' },
        textColor: isDark ? '#94A3B8' : '#475569',
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(30, 41, 59, 0.4)' : 'rgba(226, 232, 240, 0.8)' },
        horzLines: { color: isDark ? 'rgba(30, 41, 59, 0.4)' : 'rgba(226, 232, 240, 0.8)' },
      },
      crosshair: {
        vertLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          labelBackgroundColor: isDark ? '#1E293B' : '#E2E8F0',
        },
        horzLine: {
          color: isDark ? '#64748B' : '#94A3B8',
          labelBackgroundColor: isDark ? '#1E293B' : '#E2E8F0',
        },
      },
      timeScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
      },
      rightPriceScale: {
        borderColor: isDark ? '#1E293B' : '#CBD5E1',
      },
    });
  }, [theme]);

  // Update candlestick and volume data dynamically on step / stream tick
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;

    const formattedCandles = bars.map((b) => ({
      time: b.time as any,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));

    const formattedVolume = bars.map((b) => ({
      time: b.time as any,
      value: b.volume || 1,
      color: b.close >= b.open ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)',
    }));

    candleSeriesRef.current.setData(formattedCandles);
    volumeSeriesRef.current.setData(formattedVolume);

    // Trade markers: Entry and Exit markers
    const markers: any[] = [];

    if (entryCandleTime && bars.some((b) => b.time === entryCandleTime)) {
      markers.push({
        time: entryCandleTime as any,
        position: trade.direction === 'LONG' ? 'belowBar' : 'aboveBar',
        color: trade.direction === 'LONG' ? '#10B981' : '#EF4444',
        shape: trade.direction === 'LONG' ? 'arrowUp' : 'arrowDown',
        text: `ENTRY ${trade.direction} @ ${formatPrice(trade.entryPrice, trade.symbol)}`,
      });
    }

    if (exitCandleTime && bars.some((b) => b.time === exitCandleTime)) {
      markers.push({
        time: exitCandleTime as any,
        position: trade.direction === 'LONG' ? 'aboveBar' : 'belowBar',
        color: trade.netPnl >= 0 ? '#10B981' : '#EF4444',
        shape: 'circle',
        text: `EXIT ${trade.netPnl >= 0 ? '+' : ''}${formatCurrency(trade.netPnl)}`,
      });
    }

    if (markers.length > 0 && (candleSeriesRef.current as any).setMarkers) {
      (candleSeriesRef.current as any).setMarkers(markers);
    }
  }, [bars, entryCandleTime, exitCandleTime, trade]);

  const activeBar = hoveredBar || (bars.length > 0 ? bars[bars.length - 1] : null);

  return (
    <div
      dir="ltr"
      className="relative flex flex-col w-full h-full bg-[#070A0F] dark:bg-[#070A0F] rounded-xl overflow-hidden border border-slate-800"
    >
      {/* Top Floating Telemetry Bar */}
      <div className="absolute top-2.5 left-3.5 z-20 flex flex-wrap items-center gap-3 text-xs font-mono pointer-events-none select-none bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800/80 backdrop-blur-xs">
        <span className="font-bold text-slate-200">{trade.symbol}</span>
        {activeBar && (
          <div className="flex items-center gap-3 text-[11px]">
            <span>
              O: <strong className="text-slate-300">{formatPrice(activeBar.open, trade.symbol)}</strong>
            </span>
            <span>
              H: <strong className="text-emerald-400">{formatPrice(activeBar.high, trade.symbol)}</strong>
            </span>
            <span>
              L: <strong className="text-rose-400">{formatPrice(activeBar.low, trade.symbol)}</strong>
            </span>
            <span>
              C:{' '}
              <strong
                className={activeBar.close >= activeBar.open ? 'text-emerald-400' : 'text-rose-400'}
              >
                {formatPrice(activeBar.close, trade.symbol)}
              </strong>
            </span>
            <span className="text-slate-500">
              {new Date(activeBar.time * 1000).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>
        )}
      </div>

      {/* Main Chart Canvas Container */}
      <div ref={chartContainerRef} className="w-full flex-1 min-h-[300px]" style={{ height }} />

      {/* Attribution Footer */}
      <div className="flex flex-wrap items-center justify-between px-3 py-1 bg-slate-950/90 border-t border-slate-900 text-[10px] text-slate-500 font-mono gap-2">
        <span>
          Replay: {bars.length} visible bars
          {currentReplayTime && ` · Cursor: ${new Date(currentReplayTime * 1000).toLocaleTimeString()}`}
        </span>
        <span className="hidden sm:inline">Powered by Lightweight Charts™</span>
      </div>
    </div>
  );
};
