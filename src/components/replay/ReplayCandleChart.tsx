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
}

export const ReplayCandleChart: React.FC<ReplayCandleChartProps> = ({
  bars,
  trade,
  currentReplayTime,
  entryCandleTime,
  exitCandleTime,
  height = 480,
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

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#070A0F' },
        textColor: '#94A3B8',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.4)', style: LineStyle.Dotted },
        horzLines: { color: 'rgba(30, 41, 59, 0.4)', style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#64748B',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E293B',
        },
        horzLine: {
          color: '#64748B',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1E293B',
        },
      },
      timeScale: {
        borderColor: '#1E293B',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: '#1E293B',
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

    // Exit Price Line
    if (trade.exitPrice && trade.exitPrice > 0) {
      candleSeries.createPriceLine({
        price: trade.exitPrice,
        color: trade.netPnl >= 0 ? '#10B981' : '#F43F5E',
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `EXIT ($${formatPrice(trade.exitPrice, trade.symbol)})`,
      });
    }

    // Crosshair hover listener to update tooltip
    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoveredBar(null);
        return;
      }
      const data = param.seriesData.get(candleSeries) as any;
      if (data) {
        setHoveredBar({
          time: Number(param.time),
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
          volume: 0,
        });
      }
    });

    // Resize observer
    const handleResize = () => {
      if (chartContainerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: chartContainerRef.current.clientWidth,
        });
      }
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [height, trade]);

  // Update data when bars change
  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || !bars || bars.length === 0) {
      return;
    }

    const candleData = bars.map((b) => ({
      time: b.time as any,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
    }));

    const volumeData = bars.map((b) => ({
      time: b.time as any,
      value: b.volume,
      color: b.close >= b.open ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)',
    }));

    candleSeriesRef.current.setData(candleData);
    volumeSeriesRef.current.setData(volumeData);

    // Entry & Exit Markers
    const markers: any[] = [];
    if (entryCandleTime) {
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
    <div className="relative flex flex-col w-full h-full bg-[#070A0F] rounded-xl overflow-hidden border border-slate-800">
      {/* Top Floating Telemetry Bar */}
      <div className="absolute top-2.5 left-3.5 z-20 flex flex-wrap items-center gap-4 text-xs font-mono pointer-events-none select-none bg-slate-950/80 px-3 py-1.5 rounded-lg border border-slate-800/80 backdrop-blur-xs">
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
      <div ref={chartContainerRef} className="w-full flex-1" style={{ minHeight: height }} />

      {/* Attribution Footer */}
      <div className="flex items-center justify-between px-3 py-1 bg-slate-950/90 border-t border-slate-900 text-[10px] text-slate-500 font-mono">
        <span>
          Replay: {bars.length} visible closed bars
          {currentReplayTime && ` · Replay Cursor: ${new Date(currentReplayTime * 1000).toLocaleString()}`}
        </span>
        <span>Powered by Lightweight Charts™ (Apache-2.0, TradingView, Inc.)</span>
      </div>
    </div>
  );
};
