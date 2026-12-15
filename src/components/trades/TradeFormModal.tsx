import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  AlertCircle,
  Star,
  Plus,
  Check,
  ChevronDown,
  Award,
  LogOut,
  Tag,
  Search,
  Upload,
  Trash2,
  Image as ImageIcon,
  FileText,
  Loader2,
} from 'lucide-react';
import { Journal, Trade, TradeDirection, TradeStatus, TradeGrade, ScreenshotMeta } from '../../types';
import { useTranslation } from '../../i18n';
import { toDateTimeLocalString, fromDateTimeLocalString } from '../../utils/dateUtils';
import { tradeRepository } from '../../services/tradeRepository';
import { calculateTradeRMultiple, TRADE_GRADES, gradeToScore, scoreToGrade } from '../../utils/calculations';

interface TradeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (tradeData: Partial<Trade>) => void | Promise<void>;
  journals: Journal[];
  editingTrade?: Trade | null;
  strategies: string[];
  favoriteSymbols?: string[];
  existingSymbols?: string[];
}

// Comprehensive catalog of standard symbols across Forex, Commodities, Indices, Crypto
const DEFAULT_SYMBOLS_CATALOG = [
  // Forex Majors & Minors
  'EURUSD', 'GBPUSD', 'USDJPY', 'USDCHF', 'USDCAD', 'AUDUSD', 'NZDUSD',
  'EURGBP', 'EURJPY', 'GBPJPY', 'AUDJPY', 'EURAUD', 'EURCAD', 'GBPCHF',
  'CADJPY', 'NZDJPY', 'GBPAUD', 'GBPCAD', 'AUDCAD', 'AUDNZD', 'USDTRY', 'USDCNH',
  // Commodities
  'XAUUSD', 'XAGUSD', 'USOIL', 'UKOIL', 'NATGAS', 'COPPER',
  // Indices
  'NAS100', 'US30', 'SPX500', 'GER40', 'UK100', 'JPN225', 'FRA40', 'EUSTX50',
  // Crypto
  'BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD', 'BNBUSD',
];

const DEFAULT_STRATEGIES_CATALOG = [
  'ICT Fair Value Gap (FVG)',
  'Liquidity Sweep & MSS',
  'Order Block (OB) Retest',
  'Break & Retest',
  'Trend Continuation',
  'NY Open Momentum Breakout',
  'London Killzone Sweep',
  'Range-Bound Mean Reversion',
  'Supply & Demand Zone',
  'Fibonacci Golden Pocket',
];

const DEFAULT_EXIT_REASONS: { value: string; labelKey: string }[] = [
  { value: 'Take Profit Hit (TP)', labelKey: 'trades.exitReasons.targetHit' },
  { value: 'Stop Loss Hit (SL)', labelKey: 'trades.exitReasons.stopHit' },
  { value: 'Trailing Stop / Breakeven', labelKey: 'trades.exitReasons.trailingStop' },
  { value: 'Manual Early Exit', labelKey: 'trades.exitReasons.manualExit' },
  { value: 'Session Close / End of Day', labelKey: 'trades.exitReasons.sessionClose' },
  { value: 'Setup Invalidated', labelKey: 'trades.exitReasons.setupInvalidated' },
  { value: 'News Volatility Exit', labelKey: 'trades.exitReasons.newsExit' },
  { value: 'Partial Take Profit', labelKey: 'trades.exitReasons.partialProfit' },
];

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
  const [pnlType, setPnlType] = useState<'PROFIT' | 'LOSS'>('PROFIT');
  const [pnlAmount, setPnlAmount] = useState<string>('');
  const [strategy, setStrategy] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [setupGrade, setSetupGrade] = useState<TradeGrade>('A');
  const [exitReason, setExitReason] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  // --- STARRED & CUSTOM SYMBOLS (Item 7) ---
  const [starredSymbols, setStarredSymbols] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('tradejournal_starred_symbols');
      if (saved) return JSON.parse(saved);
    } catch {}
    return ['EURUSD', 'GBPUSD', 'XAUUSD', 'NAS100', 'USDJPY', 'US30'];
  });
  const [isSymbolDropdownOpen, setIsSymbolDropdownOpen] = useState(false);
  const [symbolSearchQuery, setSymbolSearchQuery] = useState('');
  const symbolDropdownRef = useRef<HTMLDivElement>(null);

  // --- STARRED & CUSTOM STRATEGIES (Item 8) ---
  const [savedStrategies, setSavedStrategies] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('tradejournal_custom_strategies');
      if (saved) {
        const parsed = JSON.parse(saved);
        const combined = Array.from(new Set([...strategies, ...parsed, ...DEFAULT_STRATEGIES_CATALOG]));
        return combined;
      }
    } catch {}
    return Array.from(new Set([...strategies, ...DEFAULT_STRATEGIES_CATALOG]));
  });
  const [starredStrategies, setStarredStrategies] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('tradejournal_starred_strategies');
      if (saved) return JSON.parse(saved);
    } catch {}
    return ['ICT Fair Value Gap (FVG)', 'Liquidity Sweep & MSS'];
  });
  const [isStrategyDropdownOpen, setIsStrategyDropdownOpen] = useState(false);
  const [newStrategyInput, setNewStrategyInput] = useState('');
  const [showNewStrategyBox, setShowNewStrategyBox] = useState(false);
  const strategyDropdownRef = useRef<HTMLDivElement>(null);

  // --- SCREENSHOTS & IMAGE UPLOAD (Item 2) ---
  const [screenshots, setScreenshots] = useState<ScreenshotMeta[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (uploadEvent) => {
        const base64Url = uploadEvent.target?.result as string;
        if (!base64Url) return;

        const newShot: ScreenshotMeta = {
          id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'ENTRY',
          timeframe: 'M15',
          timestamp: new Date().toISOString(),
          caption: file.name.replace(/\.[^/.]+$/, ''),
          url: base64Url,
        };

        setScreenshots((prev) => [...prev, newShot]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveScreenshot = (id: string) => {
    setScreenshots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateScreenshotMeta = (id: string, updates: Partial<ScreenshotMeta>) => {
    setScreenshots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    );
  };

  // Click outside listener for all custom combobox dropdowns
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (symbolDropdownRef.current && !symbolDropdownRef.current.contains(target)) {
        setIsSymbolDropdownOpen(false);
      }
      if (strategyDropdownRef.current && !strategyDropdownRef.current.contains(target)) {
        setIsStrategyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Sync state on trade edit or open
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
      const rawPnl = editingTrade.netPnl ?? 0;
      if (rawPnl >= 0) {
        setPnlType('PROFIT');
        setPnlAmount(rawPnl !== 0 ? Math.abs(rawPnl).toString() : '0');
      } else {
        setPnlType('LOSS');
        setPnlAmount(Math.abs(rawPnl).toString());
      }
      setStrategy(editingTrade.review?.strategy || savedStrategies[0] || '');
      setNotes(editingTrade.notes || '');
      setSetupGrade(
        scoreToGrade(
          editingTrade.rating ?? editingTrade.review?.rating,
          editingTrade.setupGrade || editingTrade.review?.setupGrade
        )
      );
      setExitReason(editingTrade.exitReason || editingTrade.review?.exitReason || DEFAULT_EXIT_REASONS[0].value);
      setScreenshots(editingTrade.screenshots || []);
    } else {
      const now = new Date();
      setEntryTime(toDateTimeLocalString(now));
      setExitTime(toDateTimeLocalString(new Date(now.getTime() + 3600000)));
      setJournalId(journals[0]?.id || '');
      const defaultSym = starredSymbols[0] || DEFAULT_SYMBOLS_CATALOG[0];
      setSymbol(defaultSym);
      setDirection('LONG');
      setStatus('CLOSED');
      setEntryPrice('');
      setExitPrice('');
      setVolume('1.0');
      setStopLoss('');
      setTakeProfit('');
      setPnlType('PROFIT');
      setPnlAmount('');
      setStrategy(starredStrategies[0] || savedStrategies[0] || '');
      setNotes('');
      setSetupGrade('A');
      setExitReason(DEFAULT_EXIT_REASONS[0].value);
      setScreenshots([]);
    }
    setErrors({});
    setIsSaving(false);
  }, [editingTrade, isOpen, journals]);

  // Toggle star for symbol
  const handleToggleStarSymbol = (sym: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const upper = sym.toUpperCase().trim();
    let updated: string[];
    if (starredSymbols.includes(upper)) {
      updated = starredSymbols.filter((s) => s !== upper);
    } else {
      updated = [upper, ...starredSymbols];
    }
    setStarredSymbols(updated);
    try {
      localStorage.setItem('tradejournal_starred_symbols', JSON.stringify(updated));
    } catch {}
  };

  // Toggle star for strategy
  const handleToggleStarStrategy = (strat: string, e: React.MouseEvent) => {
    e.stopPropagation();
    let updated: string[];
    if (starredStrategies.includes(strat)) {
      updated = starredStrategies.filter((s) => s !== strat);
    } else {
      updated = [strat, ...starredStrategies];
    }
    setStarredStrategies(updated);
    try {
      localStorage.setItem('tradejournal_starred_strategies', JSON.stringify(updated));
    } catch {}
  };

  // Add new custom strategy (Item 8) - persists to user profile for MT5 EA fetch
  const handleAddNewStrategy = () => {
    const trimmed = newStrategyInput.trim();
    if (!trimmed) return;
    if (!savedStrategies.includes(trimmed)) {
      const updated = [trimmed, ...savedStrategies];
      setSavedStrategies(updated);
      try {
        localStorage.setItem('tradejournal_custom_strategies', JSON.stringify(updated));
      } catch {}
      // Persist to user profile so MT5 EA can fetch via fetch_strategies action
      tradeRepository.updateUserSettings({ strategies: updated }).catch((err) => {
        console.warn('Could not sync strategy to user profile:', err);
      });
    }
    setStrategy(trimmed);
    setNewStrategyInput('');
    setShowNewStrategyBox(false);
  };

  // Computed all symbols list ordered by starred first, then filtered
  const sortedSymbols = useMemo(() => {
    const pool = Array.from(
      new Set([
        ...starredSymbols,
        ...favoriteSymbols.map((s) => s.toUpperCase()),
        ...existingSymbols.map((s) => s.toUpperCase()),
        ...DEFAULT_SYMBOLS_CATALOG,
      ])
    ).filter(Boolean);

    const q = symbolSearchQuery.toUpperCase().trim();
    const filtered = q ? pool.filter((s) => s.includes(q)) : pool;

    const starredPart = filtered.filter((s) => starredSymbols.includes(s));
    const nonStarredPart = filtered.filter((s) => !starredSymbols.includes(s));

    return {
      starred: starredPart,
      others: nonStarredPart,
      isCustomQuery: q.length >= 2 && !pool.includes(q),
    };
  }, [starredSymbols, favoriteSymbols, existingSymbols, symbolSearchQuery]);

  // Computed strategies ordered by starred first
  const sortedStrategies = useMemo(() => {
    const starred = savedStrategies.filter((s) => starredStrategies.includes(s));
    const others = savedStrategies.filter((s) => !starredStrategies.includes(s));
    return [...starred, ...others];
  }, [savedStrategies, starredStrategies]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !validate()) return;

    const numEntry = parseFloat(entryPrice);
    const numExit = status === 'CLOSED' ? parseFloat(exitPrice) : undefined;
    const numVol = parseFloat(volume);
    const numSl = stopLoss ? parseFloat(stopLoss) : undefined;
    const numTp = takeProfit ? parseFloat(takeProfit) : undefined;
    // Commission and swap are removed from form per Item 10; set to 0
    const numComm = 0;
    const numSwap = 0;
    const absPnl = parseFloat(pnlAmount) || 0;
    const numNet = status === 'CLOSED'
      ? (pnlType === 'PROFIT' ? Math.abs(absPnl) : -Math.abs(absPnl))
      : 0;

    const rMultiple = calculateTradeRMultiple(direction, numEntry, numExit, numSl, numTp, status);
    const ratingScore = gradeToScore(setupGrade);

    const isEditingAutoTrade = editingTrade?.source === 'MT5_EA';
    const baseReviewFields: Partial<Trade> = {
      notes: notes.trim() || undefined,
      exitReason: status === 'CLOSED' ? exitReason : undefined,
      rating: ratingScore,
      setupGrade,
      reviewComplete: Boolean(strategy?.trim() || notes.trim() || exitReason || setupGrade),
      source: editingTrade?.source || 'MANUAL',
      mt5Ticket: editingTrade?.mt5Ticket,
      mt5Account: editingTrade?.mt5Account,
      brokerServer: editingTrade?.brokerServer,
      screenshots: screenshots,
      review: {
        isComplete: Boolean(strategy?.trim() || notes.trim() || exitReason || setupGrade),
        strategy,
        setupGrade,
        exitReason: status === 'CLOSED' ? exitReason : undefined,
        marketConditions: editingTrade?.review?.marketConditions || 'Trending Bullish',
        ruleAdherence: editingTrade?.review?.ruleAdherence || 'Strictly Followed',
        mistakes: editingTrade?.review?.mistakes || '',
        lessonsLearned: editingTrade?.review?.lessonsLearned || '',
        followUpNotes: editingTrade?.review?.followUpNotes || '',
        rating: ratingScore,
      },
    };

    let tradeData: Partial<Trade>;

    if (isEditingAutoTrade && editingTrade) {
      // Only include execution overrides if the user actually changed them in the form,
      // preserving exact MT5 timestamps & letting future live MT5 updates flow through.
      tradeData = { ...baseReviewFields };

      if (journalId !== editingTrade.journalId) tradeData.journalId = journalId;
      if (symbol.toUpperCase().trim() !== editingTrade.symbol) tradeData.symbol = symbol.toUpperCase().trim();
      if (direction !== editingTrade.direction) tradeData.direction = direction;
      if (status !== editingTrade.status) tradeData.status = status;

      const initEntryStr = editingTrade.entryTime ? toDateTimeLocalString(editingTrade.entryTime) : '';
      if (entryTime !== initEntryStr) tradeData.entryTime = fromDateTimeLocalString(entryTime);

      const initExitStr = editingTrade.exitTime ? toDateTimeLocalString(editingTrade.exitTime) : '';
      if (status === 'CLOSED' && exitTime && exitTime !== initExitStr) {
        tradeData.exitTime = fromDateTimeLocalString(exitTime);
      } else if (status === 'OPEN' && editingTrade.status === 'CLOSED') {
        tradeData.exitTime = undefined;
      }

      if (entryPrice !== (editingTrade.entryPrice?.toString() || '')) tradeData.entryPrice = numEntry;
      if (status === 'CLOSED' && exitPrice !== (editingTrade.exitPrice?.toString() || '')) {
        tradeData.exitPrice = numExit;
      }
      if (volume !== (editingTrade.volume?.toString() || '1.0')) tradeData.volume = numVol;
      if (stopLoss !== (editingTrade.stopLoss?.toString() || '')) tradeData.stopLoss = numSl;
      if (takeProfit !== (editingTrade.takeProfit?.toString() || '')) tradeData.takeProfit = numTp;

      const initRawPnl = editingTrade.netPnl ?? 0;
      const initPnlType = initRawPnl >= 0 ? 'PROFIT' : 'LOSS';
      const initPnlAmt = initRawPnl >= 0 ? (initRawPnl !== 0 ? Math.abs(initRawPnl).toString() : '0') : Math.abs(initRawPnl).toString();
      if (pnlType !== initPnlType || pnlAmount !== initPnlAmt) {
        tradeData.netPnl = numNet;
        tradeData.grossPnl = numNet;
      }
    } else {
      tradeData = {
        ...baseReviewFields,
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
        grossPnl: numNet,
        netPnl: numNet,
        rMultiple,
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
      };
    }

    setIsSaving(true);
    try {
      await onSave(tradeData);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl border border-[#252833] bg-[#181A21] shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150 text-[#DFE5EB]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#252833] bg-[#14161C]">
          <div>
            <h2 className="text-base font-semibold text-[#DFE5EB]">
              {editingTrade ? t('trades.editTradeTitle') : t('trades.logTradeTitle')}
            </h2>
            <p className="text-xs text-[#98A1AD]">
              {t('trades.manualNotice')}
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg hover:bg-[#20232C] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Target Journal */}
          <div>
            <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
              {t('trades.filterByJournal')} <span className="text-rose-500 dark:text-rose-400">*</span>
            </label>
            <select
              value={journalId}
              onChange={(e) => setJournalId(e.target.value)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
            >
              {journals.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} ({j.accountLabel})
                </option>
              ))}
            </select>
            {errors.journalId && (
              <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="h-3 w-3" /> {errors.journalId}
              </p>
            )}
          </div>

          {/* Symbol, Direction, Status (Item 7) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Symbol Combobox with Star button & Free Typing */}
            <div className="relative" ref={symbolDropdownRef}>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.symbol')} <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>

              <div className="relative" dir="ltr">
                <input
                  type="text"
                  dir="ltr"
                  value={symbol}
                  onChange={(e) => {
                    const val = e.target.value.toUpperCase();
                    setSymbol(val);
                    setSymbolSearchQuery(val);
                    setIsSymbolDropdownOpen(true);
                  }}
                  onFocus={() => {
                    setSymbolSearchQuery(symbol);
                    setIsSymbolDropdownOpen(true);
                  }}
                  placeholder={t('trades.selectSymbolOrType')}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] pl-3 pr-9 py-2 text-left font-mono text-xs text-[#DFE5EB] uppercase focus:border-[#EF233C] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setIsSymbolDropdownOpen(!isSymbolDropdownOpen)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#98A1AD] hover:text-[#DFE5EB] cursor-pointer p-0.5"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform ${isSymbolDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {/* Star / Favorite quick toggle for currently active symbol */}
              {symbol && (
                <div className="flex items-center justify-between mt-1 px-1 text-[11px] text-[#98A1AD]">
                  <span className="font-mono text-[10px] text-[#6C7482] truncate">{symbol}</span>
                  <button
                    type="button"
                    onClick={(e) => handleToggleStarSymbol(symbol, e)}
                    className="flex items-center gap-1 text-[10px] hover:text-amber-400 transition-colors cursor-pointer"
                  >
                    <Star
                      className={`h-3 w-3 ${
                        starredSymbols.includes(symbol)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-[#6C7482]'
                      }`}
                    />
                    <span>{starredSymbols.includes(symbol) ? t('trades.starredLabel') : t('trades.starAction')}</span>
                  </button>
                </div>
              )}

              {/* Symbol Dropdown List */}
              {isSymbolDropdownOpen && (
                <div className="absolute top-full start-0 mt-1 w-full sm:w-72 max-h-60 overflow-y-auto rounded-xl border border-[#2D313E] bg-[#181A21] shadow-2xl z-50 p-1.5 space-y-1 animate-in fade-in zoom-in-95 duration-100">
                  {/* Custom symbol option if typed unknown */}
                  {sortedSymbols.isCustomQuery && (
                    <div
                      onClick={() => {
                        const custom = symbolSearchQuery.toUpperCase().trim();
                        setSymbol(custom);
                        setIsSymbolDropdownOpen(false);
                      }}
                      className="p-2 rounded-lg bg-[#EF233C]/12 border border-[#EF233C]/35 text-[#EF233C] text-xs font-mono font-semibold cursor-pointer hover:bg-[#EF233C]/20 flex items-center justify-between"
                    >
                      <span>{t('trades.selectCustomSymbol', { symbol: symbolSearchQuery.toUpperCase() })}</span>
                      <Plus className="h-3.5 w-3.5" />
                    </div>
                  )}

                  {/* Starred symbols section (At the top per Item 7) */}
                  {sortedSymbols.starred.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-mono uppercase font-bold text-amber-500 dark:text-amber-400 flex items-center gap-1">
                        <Star className="h-3 w-3 fill-amber-400" />
                        <span>{t('trades.starredSymbols')}</span>
                      </div>
                      <div className="space-y-0.5">
                        {sortedSymbols.starred.map((sym) => (
                          <div
                            key={sym}
                            onClick={() => {
                              setSymbol(sym);
                              setIsSymbolDropdownOpen(false);
                            }}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                              symbol === sym
                                ? 'bg-[#20232C] text-[#EF233C] font-bold'
                                : 'text-[#DFE5EB] hover:bg-[#20232C]/70'
                            }`}
                          >
                            <span>{sym}</span>
                            <button
                              type="button"
                              onClick={(e) => handleToggleStarSymbol(sym, e)}
                              className="p-1 text-amber-400 hover:scale-110 transition-transform cursor-pointer"
                            >
                              <Star className="h-3.5 w-3.5 fill-amber-400" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Other symbols catalog */}
                  {sortedSymbols.others.length > 0 && (
                    <div>
                      <div className="px-2 py-1 text-[10px] font-mono uppercase font-bold text-[#6C7482] border-t border-[#252833] mt-1 pt-1.5">
                        {t('trades.allSymbolsHeader')}
                      </div>
                      <div className="space-y-0.5">
                        {sortedSymbols.others.map((sym) => (
                          <div
                            key={sym}
                            onClick={() => {
                              setSymbol(sym);
                              setIsSymbolDropdownOpen(false);
                            }}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono cursor-pointer transition-colors ${
                              symbol === sym
                                ? 'bg-[#20232C] text-[#EF233C] font-bold'
                                : 'text-[#C8D0DA] hover:bg-[#20232C]/70'
                            }`}
                          >
                            <span>{sym}</span>
                            <button
                              type="button"
                              onClick={(e) => handleToggleStarSymbol(sym, e)}
                              className="p-1 text-[#6C7482] hover:text-amber-400 transition-colors cursor-pointer"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {errors.symbol && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.symbol}</p>
              )}
            </div>

            {/* Direction */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.direction')}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0D0E12] p-1 border border-[#2D313E]">
                <button
                  type="button"
                  onClick={() => setDirection('LONG')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    direction === 'LONG'
                      ? 'bg-emerald-600 text-white font-semibold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
                  }`}
                >
                  {t('trades.longBuy')}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('SHORT')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    direction === 'SHORT'
                      ? 'bg-rose-600 text-white font-semibold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
                  }`}
                >
                  {t('trades.shortSell')}
                </button>
              </div>
            </div>

            {/* Status */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.filterByStatus')}
              </label>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0D0E12] p-1 border border-[#2D313E]">
                <button
                  type="button"
                  onClick={() => setStatus('CLOSED')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    status === 'CLOSED'
                      ? 'bg-[#20232C] text-[#DFE5EB] font-semibold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
                  }`}
                >
                  {t('trades.closed')}
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('OPEN')}
                  className={`py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    status === 'OPEN'
                      ? 'bg-[#20232C] text-sky-600 dark:text-cyan-400 font-semibold'
                      : 'text-[#98A1AD] hover:text-[#DFE5EB]'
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
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.entryTimestamp')} <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <input
                type="datetime-local"
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
              {errors.entryTime && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.entryTime}</p>
              )}
            </div>

            {status === 'CLOSED' && (
              <div>
                <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                  {t('trades.exitTimestamp')} <span className="text-rose-500 dark:text-rose-400">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={exitTime}
                  onChange={(e) => setExitTime(e.target.value)}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                />
                {errors.exitTime && (
                  <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.exitTime}</p>
                )}
              </div>
            )}
          </div>

          {/* Execution Prices, Volume & Net P&L (Commission & Swap REMOVED per Item 10) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.entryPrice')} <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="any"
                value={entryPrice}
                onChange={(e) => setEntryPrice(e.target.value)}
                placeholder="1.0850"
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
              {errors.entryPrice && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.entryPrice}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.exitPrice')} {status === 'CLOSED' && <span className="text-rose-500 dark:text-rose-400">*</span>}
              </label>
              <input
                type="number"
                step="any"
                disabled={status === 'OPEN'}
                value={exitPrice}
                onChange={(e) => setExitPrice(e.target.value)}
                placeholder={status === 'OPEN' ? t('trades.holdingOpenPlaceholder') : '1.0920'}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] disabled:opacity-40 focus:border-[#EF233C] focus:outline-none"
              />
              {errors.exitPrice && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.exitPrice}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.volume')} <span className="text-rose-500 dark:text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                placeholder="1.0"
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
              {errors.volume && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.volume}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.pnl')} ($) {status === 'CLOSED' && <span className="text-rose-500 dark:text-rose-400">*</span>}
              </label>
              <div className="flex items-center gap-1.5">
                <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-[#0D0E12] p-0.5 border border-[#2D313E] shrink-0">
                  <button
                    type="button"
                    disabled={status === 'OPEN'}
                    onClick={() => setPnlType('PROFIT')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      pnlType === 'PROFIT'
                        ? 'bg-emerald-600 text-white font-semibold'
                        : 'text-[#98A1AD] hover:text-[#DFE5EB]'
                    }`}
                  >
                    {t('trades.profit')}
                  </button>
                  <button
                    type="button"
                    disabled={status === 'OPEN'}
                    onClick={() => setPnlType('LOSS')}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      pnlType === 'LOSS'
                        ? 'bg-rose-600 text-white font-semibold'
                        : 'text-[#98A1AD] hover:text-[#DFE5EB]'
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
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] disabled:opacity-40 focus:border-[#EF233C] focus:outline-none"
                />
              </div>
              {errors.netPnl && (
                <p className="text-[11px] text-rose-500 dark:text-rose-400 mt-1">{errors.netPnl}</p>
              )}
            </div>
          </div>

          {/* SL & TP */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.stopLoss')} (SL)
              </label>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                placeholder={t('common.optional')}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1">
                {t('trades.takeProfit')} (TP)
              </label>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                placeholder={t('common.optional')}
                className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 font-mono text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
              />
            </div>
          </div>

          {/* ========================================================================= */}
          {/* STRATEGY (Item 8)                                                         */}
          {/* ========================================================================= */}
          <div>
            {/* Strategy Combobox with + Button and Star on each strategy (Item 8) */}
            <div className="relative" ref={strategyDropdownRef}>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-[#C8D0DA]">
                  {t('trades.strategyLabel')}
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewStrategyBox(!showNewStrategyBox)}
                  className="flex items-center gap-1 text-[11px] text-[#EF233C] hover:text-[#D90429] transition-colors cursor-pointer font-medium"
                >
                  <Plus className="h-3 w-3" />
                  <span>{t('trades.addStrategy')}</span>
                </button>
              </div>

              {/* Inline Add Strategy Box */}
              {showNewStrategyBox && (
                <div className="mb-2 p-2 rounded-xl bg-[#14161C] border border-[#2D313E] flex items-center gap-1.5 animate-in fade-in duration-150">
                  <input
                    type="text"
                    value={newStrategyInput}
                    onChange={(e) => setNewStrategyInput(e.target.value)}
                    placeholder={t('trades.strategyNamePlaceholder')}
                    className="flex-1 rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddNewStrategy}
                    className="px-2.5 py-1 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors cursor-pointer"
                  >
                    {t('common.save')}
                  </button>
                </div>
              )}

              {/* Trigger Input */}
              <div
                onClick={() => setIsStrategyDropdownOpen(!isStrategyDropdownOpen)}
                className="w-full flex items-center justify-between rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] cursor-pointer"
              >
                <span className="truncate">{strategy || t('trades.selectStrategyPlaceholder')}</span>
                <ChevronDown className={`h-4 w-4 text-[#98A1AD] transition-transform ${isStrategyDropdownOpen ? 'rotate-180' : ''}`} />
              </div>

              {/* Strategy Dropdown List */}
              {isStrategyDropdownOpen && (
                <div className="absolute top-full start-0 mt-1 w-full max-h-56 overflow-y-auto rounded-xl border border-[#2D313E] bg-[#181A21] shadow-2xl z-50 p-1.5 space-y-0.5 animate-in fade-in zoom-in-95 duration-100">
                  {/* Top + row in dropdown per Item 8 */}
                  <div
                    onClick={() => {
                      setShowNewStrategyBox(true);
                      setIsStrategyDropdownOpen(false);
                    }}
                    className="flex items-center gap-1.5 p-2 rounded-lg bg-[#EF233C]/12 hover:bg-[#EF233C]/20 border border-[#EF233C]/35 text-[#EF233C] text-xs font-semibold cursor-pointer mb-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t('trades.addCustomStrategyOption')}</span>
                  </div>

                  {sortedStrategies.map((stratItem) => {
                    const isStarred = starredStrategies.includes(stratItem);
                    const isSelected = strategy === stratItem;
                    return (
                      <div
                        key={stratItem}
                        onClick={() => {
                          setStrategy(stratItem);
                          setIsStrategyDropdownOpen(false);
                        }}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#20232C] text-[#EF233C] font-semibold'
                            : 'text-[#DFE5EB] hover:bg-[#20232C]/70'
                        }`}
                      >
                        <span className="truncate">{stratItem}</span>
                        <button
                          type="button"
                          onClick={(e) => handleToggleStarStrategy(stratItem, e)}
                          title={isStarred ? t('trades.unstarLabel') : t('trades.starAction')}
                          aria-label={isStarred ? t('trades.unstarLabel') : t('trades.starAction')}
                          className="p-1 hover:scale-110 transition-transform cursor-pointer shrink-0"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              isStarred
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-[#6C7482] hover:text-[#98A1AD]'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* FREE-TEXT NOTES (DB: trades.notes)                                         */}
          {/* ========================================================================= */}
          <div className="pt-3 border-t border-[#252833]">
            <label className="block text-xs font-medium text-[#C8D0DA] mb-1.5 flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[#EF233C]" />
              <span>{t('trades.notesSectionTitle')}</span>
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('trades.notesPlaceholder')}
              className="w-full rounded-xl border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] placeholder-[#6C7482] focus:border-[#EF233C] focus:outline-none resize-none leading-relaxed"
            />
          </div>

          {/* ========================================================================= */}
          {/* GRADE & EXIT REASON                                                       */}
          {/* ========================================================================= */}
          <div className="pt-3 border-t border-[#252833] space-y-3.5">
            {/* Trade Rating Grade (A+, A, B, C, D) */}
            <div>
              <label className="block text-xs font-medium text-[#C8D0DA] mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 text-[#EF233C]" />
                  <span>{t('trades.tradeRatingLabel')}</span>
                </span>
                <span className="font-mono text-xs font-bold text-[#EF233C] bg-[#EF233C]/12 border border-[#EF233C]/30 px-2 py-0.5 rounded-md">
                  {setupGrade}
                </span>
              </label>
              <div className="grid grid-cols-5 gap-2" dir="ltr">
                {TRADE_GRADES.map((gradeItem) => {
                  const isSelected = setupGrade === gradeItem.grade;
                  return (
                    <button
                      key={gradeItem.grade}
                      type="button"
                      onClick={() => setSetupGrade(gradeItem.grade)}
                      aria-pressed={isSelected}
                      className={`py-2 px-2 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? 'border-[#EF233C] bg-[#EF233C]/15 text-[#EF233C] shadow-xs ring-1 ring-[#EF233C]/35'
                          : 'border-[#252833] bg-[#0D0E12] text-[#98A1AD] hover:border-[#343847] hover:text-[#DFE5EB]'
                      }`}
                    >
                      <span>{gradeItem.grade}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exit Reason (Only when CLOSED) */}
            {status === 'CLOSED' && (
              <div>
                <label className="block text-xs font-medium text-[#C8D0DA] mb-1 flex items-center gap-1.5">
                  <LogOut className="h-3.5 w-3.5 text-[#EF233C]" />
                  <span>{t('trades.exitReasonLabel')}</span>
                </label>
                <div className="space-y-2">
                  <select
                    value={exitReason}
                    onChange={(e) => setExitReason(e.target.value)}
                    className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
                  >
                    {DEFAULT_EXIT_REASONS.map((reason) => (
                      <option key={reason.value} value={reason.value}>
                        {t(reason.labelKey)}
                      </option>
                    ))}
                    {exitReason && !DEFAULT_EXIT_REASONS.some((r) => r.value === exitReason) && (
                      <option value={exitReason}>{exitReason}</option>
                    )}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* ========================================================================= */}
          {/* SCREENSHOT & CHART UPLOAD (Item 2)                                       */}
          {/* ========================================================================= */}
          <div className="pt-3 border-t border-[#252833] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#C8D0DA] flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-[#EF233C]" />
                <span>{t('trades.screenshotsSectionTitle')}</span>
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[#EF233C]/12 hover:bg-[#EF233C]/20 text-[#EF233C] border border-[#EF233C]/30 transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('trades.uploadImage')}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleFileUpload}
              />
            </div>

            {/* Screenshots list / preview */}
            {screenshots.length === 0 ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#252833] hover:border-[#EF233C]/45 rounded-xl p-4 text-center cursor-pointer transition-colors bg-[#0D0E12] group"
              >
                <div className="flex flex-col items-center justify-center gap-1.5">
                  <div className="w-8 h-8 rounded-lg bg-[#20232C] flex items-center justify-center text-[#98A1AD] group-hover:text-[#EF233C] transition-colors">
                    <Upload className="h-4 w-4" />
                  </div>
                  <p className="text-xs text-[#98A1AD] group-hover:text-[#DFE5EB]">
                    {t('trades.uploadHint')}
                  </p>
                  <span className="text-[10px] text-[#6C7482]">
                    {t('trades.uploadMultipleHint')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {screenshots.map((shot, idx) => (
                  <div
                    key={shot.id}
                    className="relative rounded-lg border border-[#252833] bg-[#0D0E12] overflow-hidden group/shot"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-[#14161C]">
                      <img
                        src={shot.url}
                        alt={shot.caption || t('trades.screenshotLabel', { index: idx + 1 })}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="p-1.5 flex items-center justify-between gap-1 text-[10px] bg-[#14161C]">
                      <select
                        value={shot.type}
                        onChange={(e) =>
                          handleUpdateScreenshotMeta(shot.id, {
                            type: e.target.value as 'ENTRY' | 'EXIT' | 'ANALYSIS',
                          })
                        }
                        className="bg-[#0D0E12] border border-[#2D313E] rounded px-1 py-0.5 text-[10px] text-[#DFE5EB]"
                      >
                        <option value="ENTRY">{t('trades.screenshotTypeEntry')}</option>
                        <option value="EXIT">{t('trades.screenshotTypeExit')}</option>
                        <option value="ANALYSIS">{t('trades.screenshotTypeAnalysis')}</option>
                      </select>

                      <select
                        value={shot.timeframe}
                        onChange={(e) =>
                          handleUpdateScreenshotMeta(shot.id, {
                            timeframe: e.target.value as any,
                          })
                        }
                        className="bg-[#0D0E12] border border-[#2D313E] rounded px-1 py-0.5 text-[10px] text-[#DFE5EB] font-mono"
                      >
                        <option value="M1">M1</option>
                        <option value="M5">M5</option>
                        <option value="M15">M15</option>
                        <option value="H1">H1</option>
                        <option value="H4">H4</option>
                        <option value="D1">D1</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleRemoveScreenshot(shot.id)}
                        className="p-1 rounded text-rose-500 dark:text-rose-400 hover:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer transition-colors"
                        title={t('trades.deleteImage')}
                        aria-label={t('trades.deleteImage')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="pt-4 border-t border-[#252833] flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#2D313E] bg-[#20232C] hover:bg-[#252833] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
              <span>
                {isSaving
                  ? t('common.saving')
                  : editingTrade
                  ? t('trades.saveChangesBtn')
                  : t('trades.recordTradeBtn')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
