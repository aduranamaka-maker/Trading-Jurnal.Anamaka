import React, { useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  SkipBack,
  SkipForward,
  Clock,
  Layers,
  Info,
  X,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { Trade } from '../../types';
import { formatCurrency, formatPrice, formatRMultiple } from '../../utils/calculations';

interface ReplayModalProps {
  trade: Trade | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ReplayModal: React.FC<ReplayModalProps> = ({
  trade,
  isOpen,
  onClose,
}) => {
  const [selectedTimeframe, setSelectedTimeframe] = useState<'M1' | 'M5' | 'M15'>('M5');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<'1x' | '2x' | '5x'>('1x');
  const [currentStep, setCurrentStep] = useState(0);
  const maxSimulatedSteps = 12;

  if (!isOpen || !trade) return null;

  const handleStepForward = () => {
    setCurrentStep((prev) => Math.min(prev + 1, maxSimulatedSteps));
  };

  const handleStepBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const handleRestart = () => {
    setCurrentStep(0);
    setIsPlaying(false);
  };

  const handlePlayToggle = () => {
    setIsPlaying(!isPlaying);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
      <div className="flex flex-col w-full max-w-5xl h-[88vh] rounded-2xl border border-slate-800 bg-[#0B0F17] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-100 font-sans">
                  Interactive Candle Replay Engine
                </h2>
                <span className="text-xs px-2 py-0.5 rounded font-mono font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  Stage 2 Foundation Preview
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono">
                {trade.symbol} · {trade.direction} · Entered at {formatPrice(trade.entryPrice, trade.symbol)} · Result: {trade.netPnl >= 0 ? '+' : ''}{formatCurrency(trade.netPnl)} ({formatRMultiple(trade.rMultiple)})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Informational Architecture Banner */}
        <div className="px-6 py-3 bg-slate-900/40 border-b border-slate-800/80 flex items-start gap-3">
          <Info className="h-4 w-4 text-cyan-400 mt-0.5 shrink-0" />
          <div className="text-xs text-slate-400 space-y-1">
            <p>
              <strong className="text-slate-200">Replay Architecture Protocol:</strong> In Stage 2, historical OHLCV candlestick data will be captured directly from your local MetaTrader 5 broker feed via the MQL5 Expert Advisor. No external paid data feeds (TradingView/Polygon) will be required.
            </p>
            <p className="text-slate-500">
              Playback strictly initializes with the last fully closed candle prior to entry timestamp ({trade.entryTime}), preventing lookahead bias.
            </p>
          </div>
        </div>

        {/* Chart Viewport Canvas */}
        <div className="relative flex-1 bg-[#070A0F] flex flex-col justify-between p-6 overflow-hidden">
          {/* Watermark Details */}
          <div className="absolute top-6 left-6 pointer-events-none select-none z-10 space-y-1 font-mono text-xs text-slate-600">
            <div>SYMBOL: {trade.symbol}</div>
            <div>TF: {selectedTimeframe} (Replay Mode)</div>
            <div>ENTRY TIME: {new Date(trade.entryTime).toLocaleString()}</div>
            {trade.exitTime && <div>EXIT TIME: {new Date(trade.exitTime).toLocaleString()}</div>}
          </div>

          {/* Planned Replay Canvas Area */}
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
            <div className="max-w-md w-full rounded-xl border border-slate-800/80 bg-slate-900/50 p-6 backdrop-blur-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-800 text-slate-300 mb-4">
                <Sliders className="h-6 w-6 text-indigo-400" />
              </div>
              <h3 className="text-base font-semibold text-slate-200 mb-1">
                Chart Replay Canvas Layout
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                The visual candle stream will reveal closed bars sequentially without displaying future candles ahead of the playback cursor.
              </p>

              {/* Trade execution markers summary */}
              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-950/60 border border-slate-800 text-left font-mono text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Entry</span>
                  <span className="text-slate-200">{formatPrice(trade.entryPrice, trade.symbol)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Stop Loss</span>
                  <span className="text-rose-400">
                    {trade.stopLoss ? formatPrice(trade.stopLoss, trade.symbol) : 'None'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block uppercase">Take Profit</span>
                  <span className="text-emerald-400">
                    {trade.takeProfit ? formatPrice(trade.takeProfit, trade.symbol) : 'None'}
                  </span>
                </div>
              </div>

              {/* Local caching note */}
              <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span>Local offline candle cache interface ready</span>
              </div>
            </div>
          </div>

          {/* Stepper progress indicator */}
          <div className="w-full bg-slate-900/60 rounded-lg p-2 border border-slate-800/80 mb-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5">
              <span>Entry: 00:00 (Candle 0)</span>
              <span className="text-slate-300">
                Current Cursor: Candle {currentStep} / {maxSimulatedSteps}
              </span>
              <span>Trade Exit Target</span>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-indigo-500 h-full transition-all duration-200 rounded-full"
                style={{ width: `${(currentStep / maxSimulatedSteps) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Playback Control Bar */}
        <div className="px-6 py-4 border-t border-slate-800 bg-slate-900/80 flex flex-wrap items-center justify-between gap-4">
          {/* Timeframe Selector (M1, M5, M15 only in v1) */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 flex items-center gap-1.5 font-medium">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              Timeframe:
            </span>
            <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800">
              {(['M1', 'M5', 'M15'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setSelectedTimeframe(tf)}
                  className={`px-3 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                    selectedTimeframe === tf
                      ? 'bg-slate-800 text-indigo-300 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          {/* Playback Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleRestart}
              title="Restart Replay"
              className="p-2 text-slate-400 hover:text-slate-100 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              onClick={handleStepBack}
              title="Step Back 1 Candle"
              disabled={currentStep === 0}
              className="p-2 text-slate-400 hover:text-slate-100 disabled:opacity-40 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 transition-colors"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              onClick={handlePlayToggle}
              title={isPlaying ? 'Pause' : 'Play'}
              className="px-4 py-2 flex items-center gap-2 text-xs font-medium text-white rounded-lg bg-indigo-600 hover:bg-indigo-500 transition-colors shadow-sm"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Play
                </>
              )}
            </button>
            <button
              onClick={handleStepForward}
              title="Step Forward 1 Candle"
              disabled={currentStep === maxSimulatedSteps}
              className="p-2 text-slate-400 hover:text-slate-100 disabled:opacity-40 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-800 transition-colors"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>

          {/* Playback Speed */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-medium">Speed:</span>
            <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800">
              {(['1x', '2x', '5x'] as const).map((spd) => (
                <button
                  key={spd}
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                    playbackSpeed === spd
                      ? 'bg-slate-800 text-indigo-300 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
