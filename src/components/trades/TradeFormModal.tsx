import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Journal, Trade, TradeDirection, TradeStatus } from '../../types';
import { useTranslation } from '../../i18n';
import { toDateTimeLocalString, fromDateTimeLocalString } from '../../utils/dateUtils';

interface TradeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tradeData: Partial<Trade>) => void;
  journals: Journal[];
  editingTrade?: Trade | null;
  strategies: string[];
  favoriteSymbols?: string[];
  existingSymbols?: string[];
}

export const TradeFormModal: React.FC<TradeFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  journals,
  editingTrade,
  strategies,
  favoriteSymbols = [],
  existingSymbols = [],
}) => {
  const { t } = useTranslation();
  const [journalId, setJournalId] = useState<string>(journals[0]?.id || '');
  const [symbol, setSymbol] = useState('');
  const [direction, setDirection] = useState<TradeDirection>('LONG');
  const [status, setStatus] = useState<TradeStatus>('CLOSED');
  const [entryTime, setEntryTime] = useState<string>('');
  const [exitTime, setExitTime] = useState<string>('');
  const [entryPrice, setEntryPrice] = useState<string>('');
  const [exitPrice, setExitPrice] = useState<string>('');
  const [volume, setVolume] = useState<string>('1.0');
  const [stopLoss, setStopLoss] = useState<string>('');
  const [takeProfit, setTakeProfit] = useState<string>('');
  const [commission, setCommission] = useState<string>('0');
  const [swap, setSwap] = useState<string>('0');
  const [pnlType, setPnlType] = useState<'PROFIT' | 'LOSS'>('PROFIT');
  const [pnlAmount, setPnlAmount] = useState<string>('');
  const [strategy, setStrategy] = useState<string>(strategies[0] || '');
  const [entryRationale, setEntryRationale] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const availableSymbols = React.useMemo(() => {
    const set = new Set<string>();
    (favoriteSymbols || []).forEach((s) => s && set.add(s.toUpperCase().trim()));
    (existingSymbols || []).forEach((s) => s && set.add(s.toUpperCase().trim()));
    return Array.from(set).sort();
  }, [favoriteSymbols, existingSymbols]);

  useEffect(() => {
    if (editingTrade) {
      setJournalId(editingTrade.journalId);
      setSymbol(editingTrade.symbol);
      setDirection(editingTrade.direction);
      setStatus(editingTrade.status);
      setEntryTime(editingTrade.entryTime ? toDateTimeLocalString(editingTrade.entryTime) : '');
      setExitTime(editingTrade.exitTime ? toDateTimeLocalString(editingTrade.exitTime) : '');
      setEntryPrice(editingTrade.entryPrice?.toString() || '');
      setExitPrice(editingTrade.exitPrice?.toString() || '');
      setVolume(editingTrade.volume?.toString() || '1.0');
      setStopLoss(editingTrade.stopLoss?.toString() || '');
      setTakeProfit(editingTrade.takeProfit?.toString() || '');
      setCommission(editingTrade.commission?.toString() || '0');
      setSwap(editingTrade.swap?.toString() || '0');
      const rawPnl = editingTrade.netPnl ?? 0;
      if (rawPnl >= 0) {
        setPnlType('PROFIT');
        setPnlAmount(rawPnl !== 0 ? Math.abs(rawPnl).toString() : '0');
      } else {
        setPnlType('LOSS');
        setPnlAmount(Math.abs(rawPnl).toString());
      }
      setStrategy(editingTrade.review?.strategy || strategies[0] || '');
      setEntryRationale(editingTrade.review?.entryRationale || '');
    } else {
      // Default to current local time without offset drift
      const now = new Date();
      setEntryTime(toDateTimeLocalString(now));
      setExitTime(toDateTimeLocalString(new Date(now.getTime() + 3600000)));
      setJournalId(journals[0]?.id || '');
      const defaultSym = favoriteSymbols?.[0] || existingSymbols?.[0] || '';
      setSymbol(defaultSym);
      setDirection('LONG');
      setStatus('CLOSED');
      setEntryPrice('');
      setExitPrice('');
      setVolume('1.0');
      setStopLoss('');
      setTakeProfit('');
      setCommission('0');
      setSwap('0');
      setPnlType('PROFIT');
      setPnlAmount('');
      setStrategy(strategies[0] || '');
      setEntryRationale('');
    }
    setErrors({});
  }, [editingTrade, isOpen, journals, strategies, favoriteSymbols, existingSymbols]);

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
      const numPnl = parseFloat(pnlAmount);
      if (isNaN(numPnl) || numPnl < 0) errs.netPnl = t('trades.netPnlRequired');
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
    const absPnl = parseFloat(pnlAmount) || 0;
    const numNet = status === 'CLOSED'
      ? (pnlType === 'PROFIT' ? Math.abs(absPnl) : -Math.abs(absPnl))
      : 0;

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
      entryTime: fromDateTimeLocalString(entryTime),
      exitTime: status === 'CLOSED' && exitTime ? fromDateTimeLocalString(exitTime) : undefined,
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
          timestamp: fromDateTimeLocalString(entryTime),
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
                timestamp: fromDateTimeLocalString(exitTime),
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
                list="symbol-combobox-options"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                placeholder={t('trades.selectSymbolOrType')}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 uppercase focus:border-emerald-500 focus:outline-none"
              />
              <datalist id="symbol-combobox-options">
                {availableSymbols.map((sym) => (
                  <option key={sym} value={sym} />
                ))}
              </datalist>
              {favoriteSymbols && favoriteSymbols.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 mt-1.5">
                  <span className="text-[10px] text-slate-500">{t('trades.favoriteSymbols')}:</span>
                  {favoriteSymbols.slice(0, 5).map((fav) => (
                    <button
                      key={fav}
                      type="button"
                      onClick={() => setSymbol(fav.toUpperCase().trim())}
                      className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors ${
                        symbol === fav.toUpperCase().trim()
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 font-semibold'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {fav}
                    </button>
                  ))}
                </div>
              )}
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
                placeholder={status === 'OPEN' ? t('trades.holdingOpenPlaceholder') : '0.00'}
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
              <div className="flex items-center gap-1.5">
                <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-950 p-0.5 border border-slate-700 shrink-0">
                  <button
                    type="button"
                    disabled={status === 'OPEN'}
                    onClick={() => setPnlType('PROFIT')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors ${
                      pnlType === 'PROFIT'
                        ? 'bg-emerald-600 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t('trades.profit')}
                  </button>
                  <button
                    type="button"
                    disabled={status === 'OPEN'}
                    onClick={() => setPnlType('LOSS')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors ${
                      pnlType === 'LOSS'
                        ? 'bg-rose-600 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t('trades.loss')}
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={status === 'OPEN'}
                  value={pnlAmount}
                  onChange={(e) => setPnlAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200 disabled:opacity-40 focus:border-emerald-500 focus:outline-none"
                />
              </div>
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
