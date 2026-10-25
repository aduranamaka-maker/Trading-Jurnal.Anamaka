import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Journal, Trade, TradeDirection, TradeStatus } from '../../types';
import { useTranslation } from '../../i18n';

interface TradeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tradeData: Partial<Trade>) => void;
  journals: Journal[];
  editingTrade?: Trade | null;
  strategies: string[];
}

export const TradeFormModal: React.FC<TradeFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  journals,
  editingTrade,
  strategies,
}) => {
  const { t } = useTranslation();
  const [journalId, setJournalId] = useState<string>(journals[0]?.id || '');
  const [symbol, setSymbol] = useState('EURUSD');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [status, setStatus] = useState<TradeStatus>('CLOSED');
  const [entryTime, setEntryTime] = useState<string>('');
  const [exitTime, setExitTime] = useState<string>('');
  const [entryPrice, setEntryPrice] = useState<string>('1.08500');
  const [exitPrice, setExitPrice] = useState<string>('1.09000');
  const [volume, setVolume] = useState<string>('1.0');
  const [stopLoss, setStopLoss] = useState<string>('1.08200');
  const [takeProfit, setTakeProfit] = useState<string>('1.09100');
  const [commission, setCommission] = useState<string>('7.0');
  const [swap, setSwap] = useState<string>('0.0');
  const [netPnl, setNetPnl] = useState<string>('500.0');
  const [strategy, setStrategy] = useState<string>(strategies[0] || 'ICT Fair Value Gap (FVG)');
  const [entryRationale, setEntryRationale] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (editingTrade) {
      setJournalId(editingTrade.journalId);
      setSymbol(editingTrade.symbol);
      setDirection(editingTrade.direction);
      setStatus(editingTrade.status);
      setEntryTime(editingTrade.entryTime ? editingTrade.entryTime.slice(0, 16) : '');
      setExitTime(editingTrade.exitTime ? editingTrade.exitTime.slice(0, 16) : '');
      setEntryPrice(editingTrade.entryPrice?.toString() || '');
      setExitPrice(editingTrade.exitPrice?.toString() || '');
      setVolume(editingTrade.volume?.toString() || '1.0');
      setStopLoss(editingTrade.stopLoss?.toString() || '');
      setTakeProfit(editingTrade.takeProfit?.toString() || '');
      setCommission(editingTrade.commission?.toString() || '0');
      setSwap(editingTrade.swap?.toString() || '0');
      setNetPnl(editingTrade.netPnl?.toString() || '0');
      setStrategy(editingTrade.review?.strategy || strategies[0] || '');
      setEntryRationale(editingTrade.review?.entryRationale || '');
    } else {
      // Default to current local time
      const now = new Date();
      const isoLocal = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      const oneHourLater = new Date(now.getTime() - now.getTimezoneOffset() * 60000 + 3600000)
        .toISOString()
        .slice(0, 16);
      setEntryTime(isoLocal);
      setExitTime(oneHourLater);
      setJournalId(journals[0]?.id || '');
      setSymbol('EURUSD');
      setDirection('LONG');
      setStatus('CLOSED');
      setEntryPrice('1.08500');
      setExitPrice('1.08950');
      setVolume('1.0');
      setStopLoss('1.08250');
      setTakeProfit('1.09100');
      setCommission('7.0');
      setSwap('0.0');
      setNetPnl('443.0');
      setStrategy(strategies[0] || 'ICT Fair Value Gap (FVG)');
      setEntryRationale('');
    }
    setErrors({});
  }, [editingTrade, isOpen, journals, strategies]);

  if (!isOpen) return null;

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!journalId) errs.journalId = t('trades.selectJournalPrompt');
    if (!symbol.trim()) errs.symbol = t('trades.symbolRequired');
    if (!entryTime) errs.entryTime = t('trades.entryTimeRequired');
    const numEntry = parseFloat(entryPrice);
    if (isNaN(numEntry) || numEntry <= 0) errs.entryPrice = t('trades.entryPriceRequired');
    const numVol = parseFloat(volume);
    if (isNaN(numVol) || numVol <= 0) errs.volume = t('trades.volumeRequired');

    if (status === 'CLOSED') {
      const numExit = parseFloat(exitPrice);
      if (isNaN(numExit) || numExit <= 0) errs.exitPrice = t('trades.exitPriceRequired');
      if (!exitTime) errs.exitTime = t('trades.exitTimeRequired');
      const numPnl = parseFloat(netPnl);
      if (isNaN(numPnl)) errs.netPnl = t('trades.netPnlRequired');
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const numEntry = parseFloat(entryPrice);
    const numExit = status === 'CLOSED' ? parseFloat(exitPrice) : undefined;
    const numVol = parseFloat(volume);
    const numSl = stopLoss ? parseFloat(stopLoss) : undefined;
    const numTp = takeProfit ? parseFloat(takeProfit) : undefined;
    const numComm = parseFloat(commission) || 0;
    const numSwap = parseFloat(swap) || 0;
    const numNet = status === 'CLOSED' ? parseFloat(netPnl) || 0 : 0;

    // Calculate approximate R-Multiple if SL exists
    let rMultiple: number | undefined = undefined;
    if (numSl && numExit) {
      const riskDistance = Math.abs(numEntry - numSl);
      if (riskDistance > 0) {
        const gainDistance = direction === 'LONG' ? numExit - numEntry : numEntry - numExit;
        rMultiple = parseFloat((gainDistance / riskDistance).toFixed(2));
      }
    }

    const tradeData: Partial<Trade> = {
      journalId,
      symbol: symbol.toUpperCase().trim(),
      direction,
      status,
      entryTime: new Date(entryTime).toISOString(),
      exitTime: status === 'CLOSED' && exitTime ? new Date(exitTime).toISOString() : undefined,
      entryPrice: numEntry,
      exitPrice: numExit,
      volume: numVol,
      stopLoss: numSl,
      takeProfit: numTp,
      commission: numComm,
      swap: numSwap,
      grossPnl: numNet + numComm + numSwap,
      netPnl: numNet,
      rMultiple,
      source: 'MANUAL',
      events: editingTrade?.events || [
        {
          id: `ev-${Date.now()}-1`,
          timestamp: new Date(entryTime).toISOString(),
          type: 'ORDER_OPEN',
          price: numEntry,
          volume: numVol,
          sl: numSl,
          tp: numTp,
          note: 'Manual trade logged',
        },
        ...(status === 'CLOSED' && exitTime
          ? [
              {
                id: `ev-${Date.now()}-2`,
                timestamp: new Date(exitTime).toISOString(),
                type: 'POSITION_CLOSED' as const,
                price: numExit,
                realizedPnl: numNet,
                note: 'Position closed',
              },
            ]
          : []),
      ],
      screenshots: editingTrade?.screenshots || [],
      review: {
        isComplete: editingTrade?.review?.isComplete || false,
        strategy,
        entryRationale,
        marketConditions: editingTrade?.review?.marketConditions || 'Trending Bullish',
        emotionalState: editingTrade?.review?.emotionalState || ['Disciplined'],
        ruleAdherence: editingTrade?.review?.ruleAdherence || 'Strictly Followed',
        mistakes: editingTrade?.review?.mistakes || '',
        lessonsLearned: editingTrade?.review?.lessonsLearned || '',
        followUpNotes: editingTrade?.review?.followUpNotes || '',
        rating: editingTrade?.review?.rating || 4,
      },
    };

    onSave(tradeData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0F172A] shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/60">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              {editingTrade ? t('trades.editTradeTitle') : t('trades.logTradeTitle')}
            </h2>
            <p className="text-xs text-slate-400">
              {t('trades.manualNotice')}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Target Journal */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              {t('trades.filterByJournal')} <span className="text-rose-400">*</span>
            </label>
            <select
              value={journalId}
              onChange={(e) => setJournalId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              {journals.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({j.accountLabel})
                </option>
              ))}
            </select>
            {errors.journalId && (
              <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> {errors.journalId}
              </p>
            )}
          </div>

          {/* Symbol, Direction, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.symbol')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                placeholder="e.g. EURUSD, XAUUSD"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 uppercase focus:border-emerald-500 focus:outline-none"
              />
              {errors.symbol && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.symbol}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.direction')}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 border border-slate-700">
                <button
                  type="button"
                  onClick={() => setDirection('LONG')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors ${
                    direction === 'LONG'
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('trades.longBuy')}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('SHORT')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors ${
                    direction === 'SHORT'
                      ? 'bg-rose-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('trades.shortSell')}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.filterByStatus')}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 border border-slate-700">
                <button
                  type="button"
                  onClick={() => setStatus('CLOSED')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors ${
                    status === 'CLOSED'
                      ? 'bg-slate-800 text-slate-100 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('trades.closed')}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('OPEN')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors ${
                    status === 'OPEN'
                      ? 'bg-slate-800 text-cyan-400 font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {t('trades.open')}
                </button>
              </div>
            </div>
          </div>

          {/* Timestamps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.entryTimestamp')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="datetime-local"
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
              {errors.entryTime && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.entryTime}</p>
              )}
            </div>

            {status === 'CLOSED' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  {t('trades.exitTimestamp')} <span className="text-rose-400">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
                {errors.exitTime && (
                  <p className="text-[11px] text-rose-400 mt-1">{errors.exitTime}</p>
                )}
              </div>
            )}
          </div>

          {/* Execution Prices & Volume */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.entryPrice')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="any"
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
              {errors.entryPrice && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.entryPrice}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.exitPrice')} {status === 'CLOSED' && <span className="text-rose-400">*</span>}
              </label>
              <input
                type="number"
                step="any"
                disabled={status === 'OPEN'}
                value={exitPrice}
                onChange={(e) => setExitPrice(e.target.value)}
                placeholder={status === 'OPEN' ? t('trades.holdingOpenPlaceholder') : '1.08950'}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 disabled:opacity-40 focus:border-emerald-500 focus:outline-none"
              />
              {errors.exitPrice && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.exitPrice}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.volume')} <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
              {errors.volume && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.volume}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.pnl')} ($) {status === 'CLOSED' && <span className="text-rose-400">*</span>}
              </label>
              <input
                type="number"
                step="0.01"
                disabled={status === 'OPEN'}
                value={netPnl}
                onChange={(e) => setNetPnl(e.target.value)}
                placeholder="450.00"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 disabled:opacity-40 focus:border-emerald-500 focus:outline-none"
              />
              {errors.netPnl && (
                <p className="text-[11px] text-rose-400 mt-1">{errors.netPnl}</p>
              )}
            </div>
          </div>

          {/* SL & TP & Costs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.stopLoss')}
              </label>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.takeProfit')}
              </label>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('tradeDetail.commission')} ($)
              </label>
              <input
                type="number"
                step="0.01"
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('tradeDetail.swap')} ($)
              </label>
              <input
                type="number"
                step="0.01"
                value={swap}
                onChange={(e) => setSwap(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Strategy & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.strategyLabel')}
              </label>
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                {strategies.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {t('trades.entryRationaleLabel')}
              </label>
              <input
                type="text"
                value={entryRationale}
                onChange={(e) => setEntryRationale(e.target.value)}
                placeholder={t('trades.entryRationalePlaceholder')}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Footer actions */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
            >
              {editingTrade ? t('trades.saveChangesBtn') : t('trades.recordTradeBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
