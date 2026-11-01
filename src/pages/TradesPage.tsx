import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowUpDown,
  Plus,
  Camera,
  CheckCircle2,
  AlertCircle,
  Play,
  Edit2,
  Trash2,
  TrendingUp,
  TrendingDown,
  LayoutGrid,
  List,
  Eye,
} from 'lucide-react';
import { Journal, Trade } from '../types';
import {
  formatCurrency,
  formatPrice,
  formatRMultiple,
} from '../utils/calculations';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { useTranslation } from '../i18n';

interface TradesPageProps {
  trades: Trade[];
  journals: Journal[];
  onOpenTrade: (trade: Trade) => void;
  onOpenNewTrade: () => void;
  onEditTrade: (trade: Trade) => void;
  onDeleteTrade: (id: string) => void;
  onOpenReplay: (trade: Trade) => void;
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  timeZone?: string;
}

type SortField = 'date' | 'pnl' | 'rMultiple' | 'symbol' | 'volume';
type SortOrder = 'asc' | 'desc';

/**
 * Procedural SVG chart preview for trades without uploaded screenshots.
 * Generates an authentic candlestick chart snapshot.
 */
const ChartPreviewFallback: React.FC<{
  symbol: string;
  direction: 'LONG' | 'SHORT';
  isWin: boolean;
  isOpen: boolean;
}> = ({ symbol, direction, isWin, isOpen }) => {
  // Generate deterministic candle sequence based on direction and win/loss
  const candles = useMemo(() => {
    // 8 candles to fit nicely
    const count = 8;
    const items = [];
    let price = 50;
    const trend = isOpen ? (direction === 'LONG' ? 1.5 : -1.5) : (isWin ? (direction === 'LONG' ? 3.5 : -3.5) : (direction === 'LONG' ? -3.5 : 3.5));

    for (let i = 0; i < count; i++) {
      const delta = (Math.sin(i * 1.7) * 4) + (trend * (i / count) * 4);
      const open = price;
      const close = Math.max(15, Math.min(85, open + delta + (i % 2 === 0 ? 3 : -2)));
      const high = Math.max(open, close) + Math.abs(Math.cos(i) * 6) + 2;
      const low = Math.min(open, close) - Math.abs(Math.sin(i) * 5) - 2;
      const isGreen = close >= open;
      items.push({ open, close, high, low, isGreen });
      price = close;
    }
    return items;
  }, [symbol, direction, isWin, isOpen]);

  return (
    <div className="relative w-full h-full bg-[#0a0f1d] overflow-hidden flex items-center justify-center select-none">
      {/* Background Grid */}
      <svg className="absolute inset-0 w-full h-full opacity-25" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id={`grid-${symbol}`} width="28" height="20" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 20" fill="none" stroke="#334155" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#grid-${symbol})`} />
      </svg>

      {/* Symbol Watermark */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="font-mono text-2xl sm:text-3xl font-black text-slate-800/40 tracking-wider uppercase">
          {symbol}
        </span>
      </div>

      {/* SVG Candlestick Graphic */}
      <svg
        viewBox="0 0 280 140"
        className="w-full h-full px-4 py-3 relative z-10"
        preserveAspectRatio="none"
      >
        {/* Horizontal reference dotted line (Entry Level) */}
        <line
          x1="0"
          y1="75"
          x2="280"
          y2="75"
          stroke={direction === 'LONG' ? '#10b981' : '#f43f5e'}
          strokeWidth="1"
          strokeDasharray="3 3"
          strokeOpacity="0.5"
        />

        {/* Candles */}
        {candles.map((c, idx) => {
          const x = 20 + idx * 32;
          const candleW = 14;
          const yTop = Math.min(c.open, c.close);
          const yHeight = Math.max(3, Math.abs(c.close - c.open));
          const color = c.isGreen ? '#10b981' : '#f43f5e';

          return (
            <g key={idx}>
              {/* Wick */}
              <line
                x1={x + candleW / 2}
                y1={140 - c.high}
                x2={x + candleW / 2}
                y2={140 - c.low}
                stroke={color}
                strokeWidth="1.2"
                strokeOpacity="0.8"
              />
              {/* Body */}
              <rect
                x={x}
                y={140 - yTop - yHeight}
                width={candleW}
                height={yHeight}
                fill={color}
                fillOpacity={c.isGreen ? '0.85' : '0.85'}
                rx="1"
              />
            </g>
          );
        })}
      </svg>

      {/* Chart snapshot watermark footer */}
      <div className="absolute bottom-1.5 end-2 px-1.5 py-0.5 rounded bg-slate-900/80 backdrop-blur-xs border border-slate-800 text-[9px] font-mono text-slate-400">
        Chart Snapshot
      </div>
    </div>
  );
};

export const TradesPage: React.FC<TradesPageProps> = ({
  trades,
  journals,
  onOpenTrade,
  onOpenNewTrade,
  onEditTrade,
  onDeleteTrade,
  onOpenReplay,
  selectedJournalId,
  onSelectJournal,
  timeZone,
}) => {
  const { t, language } = useTranslation();

  // View mode: default to 'gallery' as requested by user
  const [viewMode, setViewMode] = useState<'gallery' | 'table'>('gallery');

  const [searchQuery, setSearchQuery] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('ALL');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | 'WIN' | 'LOSS' | 'BREAKEVEN'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CLOSED' | 'OPEN'>('ALL');
  const [reviewFilter, setReviewFilter] = useState<'ALL' | 'COMPLETE' | 'PENDING'>('ALL');

  const [sortField, setSortField] = useState<SortField>('date');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [deletingTradeId, setDeletingTradeId] = useState<string | null>(null);

  // Collect distinct symbols
  const allSymbols = useMemo(() => {
    const set = new Set<string>();
    trades.forEach((t) => set.add(t.symbol));
    return Array.from(set).sort();
  }, [trades]);

  // Filtering
  const filteredTrades = useMemo(() => {
    return trades.filter((trade) => {
      // Journal filter
      if (selectedJournalId !== 'all' && trade.journalId !== selectedJournalId) {
        return false;
      }

      // Symbol filter
      if (symbolFilter !== 'ALL' && trade.symbol !== symbolFilter) {
        return false;
      }

      // Direction filter
      if (directionFilter !== 'ALL' && trade.direction !== directionFilter) {
        return false;
      }

      // Status filter
      if (statusFilter !== 'ALL' && trade.status !== statusFilter) {
        return false;
      }

      // Outcome filter
      if (outcomeFilter !== 'ALL') {
        if (outcomeFilter === 'WIN' && trade.netPnl <= 0.001) return false;
        if (outcomeFilter === 'LOSS' && trade.netPnl >= -0.001) return false;
        if (
          outcomeFilter === 'BREAKEVEN' &&
          (trade.netPnl > 0.001 || trade.netPnl < -0.001)
        )
          return false;
      }

      // Review filter
      if (reviewFilter === 'COMPLETE' && !trade.review?.isComplete) return false;
      if (reviewFilter === 'PENDING' && trade.review?.isComplete) return false;

      // Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSym = trade.symbol.toLowerCase().includes(q);
        const matchesStrat = (trade.review?.strategy || '').toLowerCase().includes(q);
        const matchesTicket = (trade.mt5Ticket || '').toLowerCase().includes(q);
        const matchesNotes = (trade.review?.entryRationale || '').toLowerCase().includes(q);
        if (!matchesSym && !matchesStrat && !matchesTicket && !matchesNotes) {
          return false;
        }
      }

      return true;
    });
  }, [
    trades,
    selectedJournalId,
    symbolFilter,
    directionFilter,
    statusFilter,
    outcomeFilter,
    reviewFilter,
    searchQuery,
  ]);

  // Sorting
  const sortedTrades = useMemo(() => {
    return [...filteredTrades].sort((a, b) => {
      let comp = 0;
      if (sortField === 'date') {
        comp = new Date(a.entryTime).getTime() - new Date(b.entryTime).getTime();
      } else if (sortField === 'pnl') {
        comp = a.netPnl - b.netPnl;
      } else if (sortField === 'rMultiple') {
        comp = (a.rMultiple ?? -99) - (b.rMultiple ?? -99);
      } else if (sortField === 'symbol') {
        comp = a.symbol.localeCompare(b.symbol);
      } else if (sortField === 'volume') {
        comp = a.volume - b.volume;
      }
      return sortOrder === 'asc' ? comp : -comp;
    });
  }, [filteredTrades, sortField, sortOrder]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const getJournalName = (jId: string) => {
    return journals.find((j) => j.id === jId)?.name || '—';
  };

  const formatDate = (isoString: string) => {
    try {
      const localeMap: Record<string, string> = {
        fa: 'fa-IR',
        ar: 'ar-EG',
        'zh-CN': 'zh-CN',
        fr: 'fr-FR',
        en: 'en-US',
      };
      return new Date(isoString).toLocaleDateString(localeMap[language] || 'en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: timeZone || undefined,
      });
    } catch {
      return isoString.slice(5, 10);
    }
  };

  return (
    <div className="space-y-5 pb-12 animate-in fade-in duration-150">
      {/* Top Filter and Search Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('trades.searchPlaceholder')}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 ps-9 pe-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Quick buttons & View switcher */}
          <div className="flex items-center gap-2">
            {/* View Mode Toggle: Gallery vs Table */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                title={t('trades.galleryView')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'gallery'
                    ? 'bg-slate-800 text-emerald-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('trades.galleryView')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title={t('trades.tableView')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-slate-800 text-emerald-400 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('trades.tableView')}</span>
              </button>
            </div>

            <button
              onClick={onOpenNewTrade}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('trades.logTrade')}</span>
            </button>
          </div>
        </div>

        {/* Filter dropdowns strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2 border-t border-slate-800/80 text-xs">
          {/* Journal */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.filterByJournal')}
            </label>
            <select
              value={selectedJournalId}
              onChange={(e) => onSelectJournal(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="all">{t('header.allJournals')}</option>
              {journals.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </div>

          {/* Symbol */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.symbol')}
            </label>
            <select
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allSymbols')}</option>
              {allSymbols.map((sym) => (
                <option key={sym} value={sym}>
                  {sym}
                </option>
              ))}
            </select>
          </div>

          {/* Direction */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.direction')}
            </label>
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allSides')}</option>
              <option value="LONG">{t('trades.longBuy')}</option>
              <option value="SHORT">{t('trades.shortSell')}</option>
            </select>
          </div>

          {/* Outcome */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.filterByOutcome')}
            </label>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allOutcomes')}</option>
              <option value="WIN">{t('trades.winsOnly')}</option>
              <option value="LOSS">{t('trades.lossesOnly')}</option>
              <option value="BREAKEVEN">{t('trades.breakeven')}</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.filterByStatus')}
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allStatuses')}</option>
              <option value="CLOSED">{t('trades.closed')}</option>
              <option value="OPEN">{t('trades.open')}</option>
            </select>
          </div>

          {/* Review Status */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              {t('trades.filterByReview')}
            </label>
            <select
              value={reviewFilter}
              onChange={(e) => setReviewFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allReviews')}</option>
              <option value="COMPLETE">{t('trades.reviewed')}</option>
              <option value="PENDING">{t('trades.pendingReview')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {sortedTrades.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-12 text-center text-slate-500 space-y-2">
          <p className="text-sm font-semibold text-slate-300">
            {t('trades.noTradesFound')}
          </p>
          <p className="text-xs text-slate-500">
            {t('trades.resetFilters')}
          </p>
        </div>
      ) : viewMode === 'gallery' ? (
        /* ========================================================================= */
        /* GALLERY / PHOTO CARD VIEW (ITEM 5)                                        */
        /* Each trade is a visual card like a screenshot gallery.                   */
        /* Clicking the image/card enters details.                                  */
        /* Below the image: Symbol + Net P&L with appropriate coloring.              */
        /* Edit capability included directly on each trade (Item 4).                */
        /* ========================================================================= */
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs text-slate-400 font-mono">
            <span>
              {t('trades.showingCount', { current: sortedTrades.length, total: trades.length })}
            </span>
            <span className="text-slate-500 text-[11px]">
              {t('trades.clickRowHint')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {sortedTrades.map((tItem) => {
              const isPositive = tItem.netPnl > 0.001;
              const isNegative = tItem.netPnl < -0.001;
              const hasScreenshot = tItem.screenshots && tItem.screenshots.length > 0;
              const screenshotUrl = hasScreenshot ? tItem.screenshots[0].url : null;

              return (
                <div
                  key={tItem.id}
                  className="group relative flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 hover:border-slate-700 hover:bg-slate-900 transition-all duration-200 overflow-hidden shadow-md hover:shadow-xl hover:shadow-black/40"
                >
                  {/* Image / Chart Area (Click to open Trade Details) */}
                  <div
                    onClick={() => onOpenTrade(tItem)}
                    className="relative aspect-video w-full overflow-hidden bg-slate-950 border-b border-slate-800/80 cursor-pointer"
                  >
                    {screenshotUrl ? (
                      <img
                        src={screenshotUrl}
                        alt={tItem.symbol}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <ChartPreviewFallback
                        symbol={tItem.symbol}
                        direction={tItem.direction}
                        isWin={isPositive}
                        isOpen={tItem.status === 'OPEN'}
                      />
                    )}

                    {/* Direction Badge */}
                    <div className="absolute top-2.5 start-2.5 z-20 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold tracking-wider uppercase shadow-xs flex items-center gap-1 ${
                          tItem.direction === 'LONG'
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-rose-500/90 text-white'
                        }`}
                      >
                        {tItem.direction === 'LONG' ? (
                          <TrendingUp className="h-3 w-3 stroke-[2.5]" />
                        ) : (
                          <TrendingDown className="h-3 w-3 stroke-[2.5]" />
                        )}
                        <span>{tItem.direction === 'LONG' ? t('common.long') : t('common.short')}</span>
                      </span>

                      {tItem.status === 'OPEN' && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-500/90 text-slate-950 shadow-xs">
                          {t('common.open')}
                        </span>
                      )}
                    </div>

                    {/* Top Right Badges: R-Multiple & Screenshot Count */}
                    <div className="absolute top-2.5 end-2.5 z-20 flex items-center gap-1.5">
                      {tItem.rMultiple !== undefined && tItem.rMultiple !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-900/85 backdrop-blur-xs border border-slate-700/80 text-[10px] font-mono font-semibold text-slate-200 shadow-xs">
                          {formatRMultiple(tItem.rMultiple)}
                        </span>
                      )}
                      {hasScreenshot && (
                        <span
                          title={`${tItem.screenshots.length} screenshot(s)`}
                          className="px-1.5 py-0.5 rounded bg-indigo-950/80 backdrop-blur-xs border border-indigo-700/60 text-[10px] font-mono text-indigo-300 flex items-center gap-1 shadow-xs"
                        >
                          <Camera className="h-3 w-3" />
                          <span>{tItem.screenshots.length}</span>
                        </span>
                      )}
                    </div>

                    {/* Subtle hover overlay to cue clicking */}
                    <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-events-none z-10">
                      <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700 text-xs font-medium text-slate-100 shadow-lg backdrop-blur-xs">
                        <Eye className="h-3.5 w-3.5 text-emerald-400" />
                        <span>{t('tradeDetail.tradeOverview')}</span>
                      </span>
                    </div>
                  </div>

                  {/* Body Beneath the Image (User requirement 5): Symbol and P&L with color */}
                  <div className="p-4 flex flex-col flex-1 justify-between gap-3">
                    {/* Primary Row: Symbol & Net P&L */}
                    <div
                      onClick={() => onOpenTrade(tItem)}
                      className="cursor-pointer space-y-1"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        {/* Symbol */}
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-mono text-lg font-black tracking-tight text-slate-100 group-hover:text-emerald-400 transition-colors">
                            {tItem.symbol}
                          </h3>
                        </div>

                        {/* Net Profit / Loss with vibrant appropriate color */}
                        <div className="text-end">
                          {tItem.status === 'OPEN' ? (
                            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                              {t('trades.holdingOpenPlaceholder')}
                            </span>
                          ) : (
                            <span
                              className={`font-mono text-base font-bold tracking-tight tabular-nums ${
                                isPositive
                                  ? 'text-emerald-400'
                                  : isNegative
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {isPositive ? '+' : ''}
                              {formatCurrency(tItem.netPnl)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Secondary Meta: Volume, Entry Price, Date */}
                      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                        <span>
                          {tItem.volume.toFixed(2)} {t('trades.volume')} · @{formatPrice(tItem.entryPrice, tItem.symbol)}
                        </span>
                        <span className="text-slate-500">
                          {formatDate(tItem.entryTime)}
                        </span>
                      </div>
                    </div>

                    {/* Bottom strip: Journal name + Action buttons (Edit, Replay, Delete) */}
                    <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                      <span className="text-[11px] text-slate-500 truncate max-w-[120px]">
                        {getJournalName(tItem.journalId)}
                      </span>

                      {/* Action buttons (Item 4: Edit trade button) */}
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenReplay(tItem)}
                          title={t('trades.replay')}
                          className="p-1.5 text-slate-400 hover:text-indigo-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTrade(tItem)}
                          title={t('trades.edit')}
                          className="p-1.5 text-slate-400 hover:text-emerald-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTradeId(tItem.id)}
                          title={t('trades.delete')}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ========================================================================= */
        /* TRADES TABLE VIEW                                                         */
        /* ========================================================================= */
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden shadow-xs">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/60 text-xs">
            <span className="font-mono text-slate-400">
              {t('trades.showingCount', { current: sortedTrades.length, total: trades.length })}
            </span>
            <span className="text-slate-500 text-[11px] hidden sm:inline">
              {t('trades.clickRowHint')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-slate-950/80 border-b border-slate-800 font-mono text-[11px] text-slate-400 select-none">
                <tr>
                  <th
                    onClick={() => toggleSort('symbol')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.symbol')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">{t('trades.direction')}</th>
                  <th
                    onClick={() => toggleSort('date')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.date')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">{t('trades.entryPrice')} / {t('trades.exitPrice')}</th>
                  <th
                    onClick={() => toggleSort('volume')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.volume')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">SL / TP</th>
                  <th
                    onClick={() => toggleSort('pnl')}
                    className="p-3 cursor-pointer hover:text-slate-200 text-end whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>{t('trades.pnl')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => toggleSort('rMultiple')}
                    className="p-3 cursor-pointer hover:text-slate-200 text-end whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>{t('trades.rMultiple')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">{t('tradeDetail.strategy')}</th>
                  <th className="p-3 text-center whitespace-nowrap">{t('tradeDetail.screenshots')}</th>
                  <th className="p-3 text-center whitespace-nowrap">{t('trades.review')}</th>
                  <th className="p-3 text-end whitespace-nowrap">{t('trades.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {sortedTrades.map((tItem) => {
                  const isPositive = tItem.netPnl > 0.001;
                  const isNegative = tItem.netPnl < -0.001;

                  return (
                    <tr
                      key={tItem.id}
                      onClick={() => onOpenTrade(tItem)}
                      className="cursor-pointer hover:bg-slate-800/40 transition-colors group"
                    >
                      {/* Symbol */}
                      <td className="p-3 font-bold text-slate-100 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{tItem.symbol}</span>
                          {tItem.status === 'OPEN' && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              {t('common.open')}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block font-sans truncate max-w-[110px]">
                          {getJournalName(tItem.journalId)}
                        </span>
                      </td>

                      {/* Direction */}
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            tItem.direction === 'LONG'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {tItem.direction === 'LONG' ? t('common.long') : t('common.short')}
                        </span>
                      </td>

                      {/* Entry / Exit Dates */}
                      <td className="p-3 text-slate-400 whitespace-nowrap">
                        <div>
                          {formatDate(tItem.entryTime)}{' '}
                          <span className="text-slate-500">
                            {new Date(tItem.entryTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              timeZone: timeZone || undefined,
                            })}
                          </span>
                        </div>
                      </td>

                      {/* Prices */}
                      <td className="p-3 text-slate-300 whitespace-nowrap">
                        <div>{formatPrice(tItem.entryPrice, tItem.symbol)}</div>
                        <div className="text-[10px] text-slate-500">
                          {tItem.status === 'OPEN' ? (
                            <span className="text-cyan-400/80 italic font-sans">{t('trades.holdingOpenPlaceholder')}</span>
                          ) : tItem.exitPrice ? (
                            formatPrice(tItem.exitPrice, tItem.symbol)
                          ) : (
                            '—'
                          )}
                        </div>
                      </td>

                      {/* Lots */}
                      <td className="p-3 text-slate-200 whitespace-nowrap">
                        {tItem.volume.toFixed(2)}
                      </td>

                      {/* SL / TP */}
                      <td className="p-3 text-slate-400 whitespace-nowrap">
                        <div className="text-rose-400/90 text-[11px]">
                          SL: {tItem.stopLoss ? formatPrice(tItem.stopLoss, tItem.symbol) : '—'}
                        </div>
                        <div className="text-emerald-400/90 text-[11px]">
                          TP: {tItem.takeProfit ? formatPrice(tItem.takeProfit, tItem.symbol) : '—'}
                        </div>
                      </td>

                      {/* Net P&L */}
                      <td
                        className={`p-3 text-end font-bold tabular-nums whitespace-nowrap ${
                          tItem.status === 'OPEN'
                            ? 'text-cyan-400'
                            : isPositive
                            ? 'text-emerald-400'
                            : isNegative
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {tItem.status === 'OPEN' ? (
                          <span className="text-[10px] font-sans font-medium px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                            {t('trades.holdingOpenPlaceholder')}
                          </span>
                        ) : (
                          <>
                            {isPositive ? '+' : ''}
                            {formatCurrency(tItem.netPnl)}
                          </>
                        )}
                      </td>

                      {/* R-Multiple */}
                      <td className="p-3 text-end text-slate-400 tabular-nums whitespace-nowrap">
                        {formatRMultiple(tItem.rMultiple)}
                      </td>

                      {/* Strategy */}
                      <td className="p-3 text-slate-300 font-sans max-w-[140px] truncate">
                        {tItem.review?.strategy || '—'}
                      </td>

                      {/* Screenshots */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {tItem.screenshots && tItem.screenshots.length > 0 ? (
                          <span
                            title={`${tItem.screenshots.length} screenshot(s)`}
                            className="inline-flex items-center gap-1 text-slate-300"
                          >
                            <Camera className="h-3.5 w-3.5 text-indigo-400" />
                            <span className="text-[10px]">{tItem.screenshots.length}</span>
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      {/* Review status */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {tItem.review?.isComplete ? (
                          <span className="text-[10px] text-emerald-400 flex items-center justify-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> {t('trades.reviewed')}
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-400/80 flex items-center justify-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {t('trades.pendingReview')}
                          </span>
                        )}
                      </td>

                      {/* Action buttons */}
                      <td className="p-3 text-end whitespace-nowrap">
                        <div
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onOpenReplay(tItem)}
                            title={t('trades.replay')}
                            className="p-1 text-slate-400 hover:text-indigo-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditTrade(tItem)}
                            title={t('trades.edit')}
                            className="p-1 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTradeId(tItem.id)}
                            title={t('trades.delete')}
                            className="p-1 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deletingTradeId}
        title={t('trades.deleteConfirmTitle')}
        message={t('trades.deleteConfirmMessage')}
        confirmLabel={t('trades.delete')}
        isDestructive={true}
        onConfirm={() => {
          if (deletingTradeId) {
            onDeleteTrade(deletingTradeId);
            setDeletingTradeId(null);
          }
        }}
        onCancel={() => setDeletingTradeId(null)}
      />
    </div>
  );
};
