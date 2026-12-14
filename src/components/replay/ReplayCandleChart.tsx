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
import { CandleBar, ReplayTimeframe, Trade } from '../../types';
import { formatCurrency, formatPrice } from '../../utils/calculations';
import { formatUtcTime, parseUtcTimestampSec } from '../../utils/replayEngine';
import { ReplayPositionData, ReplayPositionPrimitive } from './ReplayPositionPrimitive';
import { useTranslation } from '../../i18n';

interface ReplayCandleChartProps {
  bars: CandleBar[];
  trade: Trade;
  currentReplayTime?: number;
  entryCandleTime?: number;
  exitCandleTime?: number;
  timeframe?: ReplayTimeframe;
  height?: number;
  theme?: 'dark' | 'light';
}

export const ReplayCandleChart: React.FC<ReplayCandleChartProps> = ({
  bars,
  trade,
  currentReplayTime,
  entryCandleTime,
  exitCandleTime,
  timeframe = 'M5',
  height = 480,
  theme = 'dark',
}) => {
  const { t, language } = useTranslation();
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const positionPrimitiveRef = useRef<ReplayPositionPrimitive | null>(null);

  const [hoveredBar, setHoveredBar] = useState<CandleBar | null>(null);

  const chartFontFamily =
    language === 'ar'
      ? "'IBM Plex Sans Arabic', 'JetBrains Mono', monospace"
      : language === 'fa'
      ? "'Vazirmatn', 'JetBrains Mono', monospace"
      : "'JetBrains Mono', monospace";

  const buildPositionData = (): ReplayPositionData => {
    const entryTimeSec = parseUtcTimestampSec(trade.entryTime);
    const exitTimeSec = parseUtcTimestampSec(trade.exitTime);
    const hasValidSLTP =
      typeof trade.stopLoss === 'number' &&
      Number.isFinite(trade.stopLoss) &&
      trade.stopLoss > 0 &&
      typeof trade.takeProfit === 'number' &&
      Number.isFinite(trade.takeProfit) &&
      trade.takeProfit > 0 &&
      typeof trade.entryPrice === 'number' &&
      Number.isFinite(trade.entryPrice) &&
      trade.entryPrice > 0 &&
      entryTimeSec > 0;

    return {
      enabled: hasValidSLTP,
      direction: trade.direction,
      symbol: trade.symbol,
      entryPrice: trade.entryPrice,
      stopLoss: trade.stopLoss || 0,
      takeProfit: trade.takeProfit || 0,
      exitPrice: trade.exitPrice,
      entryTimeSec,
      exitTimeSec,
      isOpenTrade: trade.status === 'OPEN' || !exitTimeSec || exitTimeSec <= entryTimeSec,
      bars,
      timeframe,
      currentReplayTime: currentReplayTime || entryTimeSec,
      theme,
      fontFamily: chartFontFamily,
      labels: {
        target: t('replay.targetBadge'),
        stop: t('replay.stopBadge'),
        long: t('replay.longLabel'),
        short: t('replay.shortLabel'),
        durationDay: (count) => t('replay.durationDay', { count }),
        durationHour: (count) => t('replay.durationHour', { count }),
        durationMinute: (count) => t('replay.durationMinute', { count }),
        durationSecond: (count) => t('replay.durationSecond', { count }),
      },
    };
  };

  // Initialize Lightweight Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    const container = chartContainerRef.current;
    const isDark = theme !== 'light';

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height,
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#111217' : '#FFFFFF' },
        textColor: isDark ? '#98A1AD' : '#4F5664',
        fontFamily: chartFontFamily,
        fontSize: 11,
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(37, 40, 51, 0.55)' : 'rgba(210, 218, 226, 0.7)', style: LineStyle.Dotted },
        horzLines: { color: isDark ? 'rgba(37, 40, 51, 0.55)' : 'rgba(210, 218, 226, 0.7)', style: LineStyle.Dotted },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: isDark ? '#6C7482' : '#98A1AD',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#20232C' : '#DFE5EB',
        },
        horzLine: {
          color: isDark ? '#6C7482' : '#98A1AD',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? '#20232C' : '#DFE5EB',
        },
      },
      timeScale: {
        borderColor: isDark ? '#252833' : '#D2DAE2',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
      rightPriceScale: {
        borderColor: isDark ? '#252833' : '#D2DAE2',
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

    // Attach TradingView-style Long/Short Position box primitive
    const positionPrimitive = new ReplayPositionPrimitive(buildPositionData());
    if (typeof (candleSeries as any).attachPrimitive === 'function') {
      (candleSeries as any).attachPrimitive(positionPrimitive);
    }
    positionPrimitiveRef.current = positionPrimitive;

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

    const dirLabel = trade.direction === 'LONG' ? t('replay.longLabel') : t('replay.shortLabel');

    // Entry Price Line
    candleSeries.createPriceLine({
      price: trade.entryPrice,
      color: '#38BDF8',
      lineWidth: 2,
      lineStyle: LineStyle.Solid,
      axisLabelVisible: true,
      title: `${t('replay.entryLineLabel')} (${dirLabel})`,
    });

    // Stop Loss Line
    if (trade.stopLoss && trade.stopLoss > 0) {
      candleSeries.createPriceLine({
        price: trade.stopLoss,
        color: '#EF4444',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: t('replay.stopLossLineLabel'),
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
        title: t('replay.takeProfitLineLabel'),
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
      if (positionPrimitiveRef.current && candleSeriesRef.current && typeof (candleSeriesRef.current as any).detachPrimitive === 'function') {
        try {
          (candleSeriesRef.current as any).detachPrimitive(positionPrimitiveRef.current);
        } catch {
          // ignore cleanup failure if chart already disposed
        }
      }
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      positionPrimitiveRef.current = null;
    };
  }, [trade, height, language]); // Re-create if trade or language changes

  // Update theme dynamically without re-creating series
  useEffect(() => {
    if (!chartRef.current) return;
    const isDark = theme !== 'light';

    chartRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: isDark ? '#111217' : '#FFFFFF' },
        textColor: isDark ? '#98A1AD' : '#4F5664',
      },
      grid: {
        vertLines: { color: isDark ? 'rgba(37, 40, 51, 0.55)' : 'rgba(210, 218, 226, 0.7)' },
        horzLines: { color: isDark ? 'rgba(37, 40, 51, 0.55)' : 'rgba(210, 218, 226, 0.7)' },
      },
      crosshair: {
        vertLine: {
          color: isDark ? '#6C7482' : '#98A1AD',
          labelBackgroundColor: isDark ? '#20232C' : '#DFE5EB',
        },
        horzLine: {
          color: isDark ? '#6C7482' : '#98A1AD',
          labelBackgroundColor: isDark ? '#20232C' : '#DFE5EB',
        },
      },
      timeScale: {
        borderColor: isDark ? '#252833' : '#D2DAE2',
      },
      rightPriceScale: {
        borderColor: isDark ? '#252833' : '#D2DAE2',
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

    const dirLabel = trade.direction === 'LONG' ? t('replay.longLabel') : t('replay.shortLabel');

    if (entryCandleTime && bars.some((b) => b.time === entryCandleTime)) {
      markers.push({
        time: entryCandleTime as any,
        position: trade.direction === 'LONG' ? 'belowBar' : 'aboveBar',
        color: trade.direction === 'LONG' ? '#10B981' : '#EF4444',
        shape: trade.direction === 'LONG' ? 'arrowUp' : 'arrowDown',
        text: `${t('replay.entryMarkerLabel')} ${dirLabel} @ ${formatPrice(trade.entryPrice, trade.symbol)}`,
      });
    }

    if (exitCandleTime && bars.some((b) => b.time === exitCandleTime)) {
      markers.push({
        time: exitCandleTime as any,
        position: trade.direction === 'LONG' ? 'aboveBar' : 'belowBar',
        color: trade.netPnl >= 0 ? '#10B981' : '#EF4444',
        shape: 'circle',
        text: `${t('replay.exitMarkerLabel')} ${trade.netPnl >= 0 ? '+' : ''}${formatCurrency(trade.netPnl)}`,
      });
    }

    if ((candleSeriesRef.current as any).setMarkers) {
      (candleSeriesRef.current as any).setMarkers(markers);
    }

    if (positionPrimitiveRef.current) {
      positionPrimitiveRef.current.updateData(buildPositionData());
    }
  }, [bars, entryCandleTime, exitCandleTime, trade, currentReplayTime, timeframe, theme, language]);

  const activeBar = hoveredBar || (bars.length > 0 ? bars[bars.length - 1] : null);

  return (
    <div
      dir="ltr"
      className="relative flex flex-col w-full h-full bg-[#111217] rounded-xl overflow-hidden border border-[#252833]"
    >
      {/* Top Floating Telemetry Bar */}
      <div className="absolute top-2.5 left-3.5 z-20 flex flex-wrap items-center gap-3 text-xs font-mono pointer-events-none select-none bg-[#181A21]/90 px-3 py-1.5 rounded-lg border border-[#252833] backdrop-blur-xs">
        <span className="font-bold text-[#DFE5EB]">{trade.symbol}</span>
        {activeBar && (
          <div className="flex items-center gap-3 text-[11px] text-[#98A1AD]">
            <span>
              O: <strong className="text-[#C8D0DA]">{formatPrice(activeBar.open, trade.symbol)}</strong>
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
            <span className="text-[#6C7482]">
              {formatUtcTime(activeBar.time)}
            </span>
          </div>
        )}
      </div>

      {/* Main Chart Canvas Container */}
      <div ref={chartContainerRef} className="w-full flex-1 min-h-[300px]" style={{ height }} />

      {/* Attribution Footer */}
      <div className="flex flex-wrap items-center justify-between px-3 py-1 bg-[#14161C] border-t border-[#252833] text-[10px] text-[#98A1AD] font-mono gap-2">
        <span>
          {t('replay.currentBar')}: {bars.length}
          {currentReplayTime ? ` · ${t('replay.replayCursor')}: ${formatUtcTime(currentReplayTime)}` : ''}
        </span>
        <span className="hidden sm:inline">{t('replay.poweredBy')}</span>
      </div>
    </div>
  );
};
