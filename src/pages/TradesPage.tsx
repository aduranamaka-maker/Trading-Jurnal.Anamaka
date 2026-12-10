import React, { useState, useMemo, useEffect } from 'react';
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
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Journal, Trade } from '../types';
import {
  formatCurrency,
  formatPrice,
  formatRMultiple,
  calculateTradeRMultiple,
} from '../utils/calculations';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { useTranslation } from '../i18n';
import { useTimezone } from '../contexts/TimezoneContext';

interface TradesPageProps {
  trades: Trade[];
  journals: Journal[];
  onOpenTrade: (trade: Trade) => void;
  onOpenNewTrade: () => void;
  onEditTrade: (trade: Trade) => void;
  onDeleteTrade: (id: string) => void | Promise<void>;
  onOpenReplay: (trade: Trade) => void;
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  timeZone?: string;
}

type SortField = 'date' | 'pnl' | 'rMultiple' | 'symbol' | 'volume';
type SortOrder = 'asc' | 'desc';

type GallerySizeLevel = 1 | 2 | 3 | 4 | 5;

const GALLERY_SIZE_CONFIG: Record<
  GallerySizeLevel,
  {
    gridClass: string;
    colsBadge: string;
    labelFa: string;
    labelEn: string;
  }
> = {
  1: {
    gridClass: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-2 sm:gap-2.5',
    colsBadge: '8×',
    labelFa: 'خیلی ریز',
    labelEn: 'Micro',
  },
  2: {
    gridClass: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 sm:gap-3',
    colsBadge: '6×',
    labelFa: 'ریز',
    labelEn: 'Compact',
  },
  3: {
    gridClass: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4',
    colsBadge: '4×',
    labelFa: 'متوسط',
    labelEn: 'Standard',
  },
  4: {
    gridClass: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5',
    colsBadge: '3×',
    labelFa: 'بزرگ',
    labelEn: 'Large',
  },
  5: {
    gridClass: 'grid-cols-1 md:grid-cols-2 gap-6',
    colsBadge: '2×',
    labelFa: 'خیلی بزرگ',
    labelEn: 'XL',
  },
};

/**
 * Clean neutral gray canvas fallback for manual trades with no uploaded screenshots.
 * Replaces simulated chart graphics with a clean, calm blank gray slate.
 */
const BlankGrayFallback: React.FC<{
  symbol: string;
  compact?: boolean;
}> = ({ symbol, compact = false }) => {
  return (
    <div className="relative w-full h-full bg-[#20232C]/80 flex items-center justify-center select-none border-b border-[#252833]/50">
      <div className="flex flex-col items-center justify-center text-[#7E8794]">
        <ImageIcon className={`${compact ? 'h-4 w-4 mb-0.5' : 'h-6 w-6 mb-1'} opacity-35`} />
        <span className={`font-mono font-semibold tracking-widest uppercase text-[#98A1AD]/60 ${compact ? 'text-[10px]' : 'text-xs'}`}>
          {symbol}
        </span>
      </div>
    </div>
  );
};

/**
 * Evaluates whether a trade is incomplete (missing review, strategy, or notes)
 * User requirement: A trade is "incomplete" if review fields are missing:
 * no strategy/setup AND no notes/entry rationale (or review_complete = false).
 */
export function isTradeIncomplete(trade: Trade): boolean {
  if (trade.reviewComplete === false) return true;
  const hasStrategy = Boolean(trade.review?.strategy?.trim());
  const hasNotes = Boolean((trade.notes || '')?.trim());
  if (!hasStrategy && !hasNotes) return true;
  return false;
}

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
  const isFa = language === 'fa';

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

  // Gallery thumbnail zoom/density level (1 = Micro/8 cols ... 5 = XL/2 cols)
  const [gallerySize, setGallerySize] = useState<GallerySizeLevel>(() => {
    try {
      const saved = Number(localStorage.getItem('tj_trades_gallery_size'));
      if (saved >= 1 && saved <= 5) return saved as GallerySizeLevel;
    } catch {
      // ignore storage failure
    }
    return 3;
  });

  const handleChangeGallerySize = (nextSize: number) => {
    const clamped = Math.min(5, Math.max(1, Math.round(nextSize))) as GallerySizeLevel;
    setGallerySize(clamped);
    try {
      localStorage.setItem('tj_trades_gallery_size', String(clamped));
    } catch {
      // ignore storage failure
    }
  };

  // Pagination (defaults to ALL so zooming out fits many trades in one frame)
  const [pageSize, setPageSize] = useState<number | 'ALL'>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);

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

      // Review filter (Complete vs Pending/Incomplete)
      const tradeIncomplete = isTradeIncomplete(trade);
      if (reviewFilter === 'COMPLETE' && tradeIncomplete) return false;
      if (reviewFilter === 'PENDING' && !tradeIncomplete) return false;

      // Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesSym = trade.symbol.toLowerCase().includes(q);
        const matchesStrat = (trade.review?.strategy || '').toLowerCase().includes(q);
        const matchesTicket = (trade.mt5Ticket || '').toLowerCase().includes(q);
        const matchesNotes = (trade.notes || '').toLowerCase().includes(q);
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
        const rA = a.rMultiple ?? calculateTradeRMultiple(a.direction, a.entryPrice, a.exitPrice, a.stopLoss, a.takeProfit, a.status) ?? -99;
        const rB = b.rMultiple ?? calculateTradeRMultiple(b.direction, b.entryPrice, b.exitPrice, b.stopLoss, b.takeProfit, b.status) ?? -99;
        comp = rA - rB;
      } else if (sortField === 'symbol') {
        comp = a.symbol.localeCompare(b.symbol);
      } else if (sortField === 'volume') {
        comp = a.volume - b.volume;
      }
      return sortOrder === 'asc' ? comp : -comp;
    });
  }, [filteredTrades, sortField, sortOrder]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    symbolFilter,
    directionFilter,
    statusFilter,
    outcomeFilter,
    reviewFilter,
    selectedJournalId,
    pageSize,
  ]);

  const totalItems = sortedTrades.length;
  const totalPages = pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(totalItems / (pageSize as number)));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedTrades = useMemo(() => {
    if (pageSize === 'ALL') return sortedTrades;
    const start = (safeCurrentPage - 1) * (pageSize as number);
    return sortedTrades.slice(start, start + (pageSize as number));
  }, [sortedTrades, safeCurrentPage, pageSize]);

  const startItem =
    totalItems === 0
      ? 0
      : pageSize === 'ALL'
      ? 1
      : (safeCurrentPage - 1) * (pageSize as number) + 1;
  const endItem =
    pageSize === 'ALL' ? totalItems : Math.min(safeCurrentPage * (pageSize as number), totalItems);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const { formatDate: tzFormatDate, formatTime: tzFormatTime } = useTimezone();

  const getJournalName = (jId: string) => {
    return journals.find((j) => j.id === jId)?.name || '—';
  };

  const formatDate = (isoString: string) => {
    return tzFormatDate(isoString, {
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-5 pb-12 animate-in fade-in duration-150">
      {/* Top Filter and Search Bar */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[#6C7482]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('trades.searchPlaceholder')}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] ps-9 pe-3 py-1.5 text-xs text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none"
            />
          </div>

          {/* Quick buttons & View switcher */}
          <div className="flex items-center gap-2">
            {/* View Mode Toggle: Gallery vs Table */}
            <div className="flex items-center bg-[#0D0E12] border border-[#252833] rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                title={t('trades.galleryView')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                  viewMode === 'gallery'
                    ? 'bg-[#EF233C] text-white font-semibold shadow-[0_2px_8px_rgba(239,35,60,0.3)]'
                    : 'font-medium text-[#98A1AD] hover:text-[#DFE5EB]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('trades.galleryView')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                title={t('trades.tableView')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[#EF233C] text-white font-semibold shadow-[0_2px_8px_rgba(239,35,60,0.3)]'
                    : 'font-medium text-[#98A1AD] hover:text-[#DFE5EB]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('trades.tableView')}</span>
              </button>
            </div>

            <button
              onClick={onOpenNewTrade}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('trades.logTrade')}</span>
            </button>
          </div>
        </div>

        {/* Filter dropdowns strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2 border-t border-[#252833] text-xs">
          {/* Journal */}
          <div>
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.filterByJournal')}
            </label>
            <select
              value={selectedJournalId}
              onChange={(e) => onSelectJournal(e.target.value)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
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
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.symbol')}
            </label>
            <select
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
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
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.direction')}
            </label>
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as any)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allSides')}</option>
              <option value="LONG">{t('trades.longBuy')}</option>
              <option value="SHORT">{t('trades.shortSell')}</option>
            </select>
          </div>

          {/* Outcome */}
          <div>
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.filterByOutcome')}
            </label>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as any)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allOutcomes')}</option>
              <option value="WIN">{t('trades.winsOnly')}</option>
              <option value="LOSS">{t('trades.lossesOnly')}</option>
              <option value="BREAKEVEN">{t('trades.breakeven')}</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.filterByStatus')}
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
            >
              <option value="ALL">{t('trades.allStatuses')}</option>
              <option value="CLOSED">{t('trades.closed')}</option>
              <option value="OPEN">{t('trades.open')}</option>
            </select>
          </div>

          {/* Review Status */}
          <div>
            <label className="block text-[10px] text-[#6C7482] uppercase font-mono mb-1">
              {t('trades.filterByReview')}
            </label>
            <select
              value={reviewFilter}
              onChange={(e) => setReviewFilter(e.target.value as any)}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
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
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-12 text-center text-[#6C7482] space-y-2">
          <p className="text-sm font-semibold text-[#C8D0DA]">
            {t('trades.noTradesFound')}
          </p>
          <p className="text-xs text-[#6C7482]">
            {t('trades.resetFilters')}
          </p>
        </div>
      ) : viewMode === 'gallery' ? (
        /* ========================================================================= */
        /* GALLERY / PHOTO CARD VIEW                                                 */
        /* Each trade is a visual card like a photo gallery with live zoom/density   */
        /* control so users can shrink cards to fit more trades in one frame.        */
        /* ========================================================================= */
        <div className="space-y-4">
          {/* Gallery Toolbar: Count + Photo-Gallery Zoom / Density Control */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-1 text-xs">
            <div className="flex items-center gap-2 text-[#98A1AD] font-mono text-xs">
              <span className="font-semibold text-[#C8D0DA]">
                {pageSize === 'ALL'
                  ? isFa
                    ? `${totalItems} معامله`
                    : `${totalItems} trades`
                  : isFa
                  ? `نمایش ${startItem} تا ${endItem} از ${totalItems} معامله`
                  : `Showing ${startItem}-${endItem} of ${totalItems} trades`}
              </span>
              <span className="text-[#6C7482] hidden sm:inline">|</span>
              <span className="text-[#6C7482] text-[11px] hidden sm:inline font-sans">
                {t('trades.clickRowHint')}
              </span>
            </div>

            {/* Gallery Thumbnail Zoom / Card Density Control */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs text-[#98A1AD] font-medium">
                {isFa ? 'اندازه کارت‌ها:' : 'Card size:'}
              </span>
              <div
                dir="ltr"
                className="flex items-center gap-2 bg-[#181A21] border border-[#252833] rounded-xl px-2.5 py-1.5 shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => handleChangeGallerySize(gallerySize - 1)}
                  disabled={gallerySize <= 1}
                  title={isFa ? 'کوچک‌تر کردن کارت‌ها (نمایش بیشتر در یک قاب)' : 'Smaller cards (fit more in view)'}
                  aria-label={isFa ? 'کوچک‌تر کردن کارت‌ها' : 'Zoom out gallery cards'}
                  className="p-1 rounded-md text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>

                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={gallerySize}
                  onChange={(e) => handleChangeGallerySize(Number(e.target.value))}
                  aria-label={isFa ? 'تنظیم اندازه کارت‌های گالری' : 'Adjust gallery card size'}
                  className="w-24 sm:w-28 h-1.5 rounded-lg appearance-none bg-[#2D313E] accent-[#EF233C] cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() => handleChangeGallerySize(gallerySize + 1)}
                  disabled={gallerySize >= 5}
                  title={isFa ? 'بزرگ‌تر کردن کارت‌ها' : 'Larger cards'}
                  aria-label={isFa ? 'بزرگ‌تر کردن کارت‌ها' : 'Zoom in gallery cards'}
                  className="p-1 rounded-md text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>

                <span className="px-2 py-0.5 rounded-md bg-[#EF233C]/12 border border-[#EF233C]/30 text-[10px] font-mono font-bold text-[#EF233C] min-w-[34px] text-center">
                  {GALLERY_SIZE_CONFIG[gallerySize].colsBadge}
                </span>
              </div>
              <span className="text-[11px] font-medium text-[#98A1AD] hidden md:inline">
                {isFa ? GALLERY_SIZE_CONFIG[gallerySize].labelFa : GALLERY_SIZE_CONFIG[gallerySize].labelEn}
              </span>
            </div>
          </div>

          <div className={`grid ${GALLERY_SIZE_CONFIG[gallerySize].gridClass} transition-all duration-150`}>
            {paginatedTrades.map((tItem) => {
              const isPositive = tItem.netPnl > 0.001;
              const isNegative = tItem.netPnl < -0.001;
              const hasScreenshot = tItem.screenshots && tItem.screenshots.length > 0;
              const screenshotUrl = hasScreenshot ? tItem.screenshots[0].url : null;
              const isMicro = gallerySize === 1;
              const isCompact = gallerySize === 2;
              const isDense = gallerySize <= 2;

              return (
                <div
                  key={tItem.id}
                  className={`tj-card group relative flex flex-col border border-[#252833] bg-[#161820] hover:border-[#343847] transition-all duration-200 overflow-hidden shadow-md hover:shadow-xl hover:shadow-black/30 ${
                    isMicro ? 'rounded-xl' : 'rounded-2xl'
                  }`}
                >
                  {/* Image / Chart Area (Click to open Trade Details) */}
                  <div
                    onClick={() => onOpenTrade(tItem)}
                    className={`relative w-full overflow-hidden bg-[#0D0E12] border-b border-[#252833] cursor-pointer ${
                      isMicro ? 'aspect-[4/3]' : 'aspect-video'
                    }`}
                  >
                    {screenshotUrl ? (
                      <img
                        src={screenshotUrl}
                        alt={tItem.symbol}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <BlankGrayFallback symbol={tItem.symbol} compact={isDense} />
                    )}

                    {/* Direction, Status & Incomplete Badges */}
                    <div
                      className={`absolute z-20 flex flex-wrap items-center ${
                        isMicro ? 'top-1.5 start-1.5 gap-1 max-w-[75%]' : isCompact ? 'top-2 start-2 gap-1 max-w-[70%]' : 'top-2.5 start-2.5 gap-1.5 max-w-[70%]'
                      }`}
                    >
                      <span
                        className={`rounded font-mono font-bold tracking-wider uppercase shadow-xs flex items-center ${
                          isMicro
                            ? 'px-1 py-0.5 text-[9px] gap-0.5'
                            : isCompact
                            ? 'px-1.5 py-0.5 text-[9px] gap-1'
                            : 'px-2 py-0.5 text-[10px] gap-1'
                        } ${
                          tItem.direction === 'LONG'
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-rose-500/90 text-white'
                        }`}
                      >
                        {tItem.direction === 'LONG' ? (
                          <TrendingUp className={`${isDense ? 'h-2.5 w-2.5' : 'h-3 w-3'} stroke-[2.5]`} />
                        ) : (
                          <TrendingDown className={`${isDense ? 'h-2.5 w-2.5' : 'h-3 w-3'} stroke-[2.5]`} />
                        )}
                        {!isMicro && (
                          <span>{tItem.direction === 'LONG' ? t('common.long') : t('common.short')}</span>
                        )}
                      </span>

                      {tItem.status === 'OPEN' && !isMicro && (
                        <span
                          className={`rounded font-mono font-bold bg-sky-600/90 text-white shadow-xs ${
                            isCompact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
                          }`}
                        >
                          {t('common.open')}
                        </span>
                      )}

                      {isTradeIncomplete(tItem) &&
                        (isDense ? (
                          <span
                            title={isFa ? 'معامله ناقص است — فاقد استراتژی یا یادداشت' : 'Incomplete trade — review fields missing'}
                            className="p-0.5 rounded bg-amber-500/95 text-[#111217] shadow-xs flex items-center justify-center"
                          >
                            <AlertCircle className="h-2.5 w-2.5 stroke-[2.5]" />
                          </span>
                        ) : (
                          <span
                            title={isFa ? 'معامله ناقص است — فاقد استراتژی یا یادداشت' : 'Incomplete trade — review fields missing'}
                            className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/95 text-[#111217] shadow-xs flex items-center gap-1"
                          >
                            <AlertCircle className="h-3 w-3 stroke-[2.5]" />
                            <span>{isFa ? 'ناقص (نیازمند تکمیل)' : 'Incomplete'}</span>
                          </span>
                        ))}
                    </div>

                    {/* Top Right Badges: R-Multiple & Screenshot Count */}
                    <div
                      className={`absolute z-20 flex items-center ${
                        isMicro ? 'top-1.5 end-1.5 gap-1' : isCompact ? 'top-2 end-2 gap-1' : 'top-2.5 end-2.5 gap-1.5'
                      }`}
                    >
                      {!isMicro &&
                        (() => {
                          const r =
                            tItem.rMultiple ??
                            calculateTradeRMultiple(
                              tItem.direction,
                              tItem.entryPrice,
                              tItem.exitPrice,
                              tItem.stopLoss,
                              tItem.takeProfit,
                              tItem.status
                            );
                          if (r === undefined || r === null || isNaN(r)) return null;
                          return (
                            <span
                              className={`rounded bg-[#111217]/85 backdrop-blur-xs border border-[#343847] font-mono font-semibold text-[#DFE5EB] shadow-xs ${
                                isCompact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                              }`}
                            >
                              {formatRMultiple(r)}
                            </span>
                          );
                        })()}
                      {hasScreenshot && (
                        <span
                          title={`${tItem.screenshots.length} screenshot(s)`}
                          className={`rounded bg-[#181A21]/90 backdrop-blur-xs border border-[#EF233C]/40 font-mono text-[#EF233C] flex items-center gap-1 shadow-xs ${
                            isMicro ? 'px-1 py-0.5 text-[9px]' : isCompact ? 'px-1.5 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                          }`}
                        >
                          <Camera className={isDense ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
                          <span>{tItem.screenshots.length}</span>
                        </span>
                      )}
                    </div>

                    {/* Subtle hover overlay to cue clicking */}
                    <div className="absolute inset-0 bg-[#111217]/0 group-hover:bg-[#111217]/30 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-events-none z-10">
                      {!isMicro && (
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181A21]/95 border border-[#252833] text-xs font-medium text-[#DFE5EB] shadow-lg backdrop-blur-xs">
                          <Eye className="h-3.5 w-3.5 text-[#EF233C]" />
                          <span>{t('tradeDetail.tradeOverview')}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body Beneath the Image: Symbol and P&L scaled cleanly to gallery density */}
                  <div
                    className={`flex flex-col flex-1 justify-between ${
                      isMicro ? 'p-2 gap-1' : isCompact ? 'p-2.5 gap-2' : 'p-4 gap-3'
                    }`}
                  >
                    {/* Primary Row: Symbol & Net P&L */}
                    <div onClick={() => onOpenTrade(tItem)} className="cursor-pointer space-y-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        {/* Symbol */}
                        <div className="flex items-center gap-1 min-w-0">
                          <h3
                            className={`font-mono font-black tracking-tight text-[#DFE5EB] group-hover:text-[#EF233C] transition-colors truncate ${
                              isMicro ? 'text-xs' : isCompact ? 'text-sm' : 'text-lg'
                            }`}
                          >
                            {tItem.symbol}
                          </h3>
                        </div>

                        {/* Net Profit / Loss with vibrant appropriate color */}
                        <div className="text-end shrink-0">
                          {tItem.status === 'OPEN' ? (
                            <span
                              className={`font-mono font-bold rounded bg-sky-500/10 text-sky-600 dark:text-cyan-400 border border-sky-500/25 ${
                                isMicro ? 'text-[9px] px-1 py-0.5' : 'text-xs px-2 py-0.5'
                              }`}
                            >
                              {isMicro ? t('common.open') : t('trades.holdingOpenPlaceholder')}
                            </span>
                          ) : (
                            <span
                              className={`font-mono font-bold tracking-tight tabular-nums ${
                                isMicro ? 'text-[11px]' : isCompact ? 'text-xs' : 'text-base'
                              } ${
                                isPositive
                                  ? 'text-emerald-400'
                                  : isNegative
                                  ? 'text-rose-400'
                                  : 'text-[#98A1AD]'
                              }`}
                            >
                              {isPositive ? '+' : ''}
                              {formatCurrency(tItem.netPnl)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Secondary Meta: Volume, Entry Price, Date (hidden in Micro view for photo-wall compactness) */}
                      {!isMicro && (
                        <div
                          className={`flex items-center justify-between text-[#98A1AD] font-mono gap-1 ${
                            isCompact ? 'text-[10px]' : 'text-[11px]'
                          }`}
                        >
                          <span className="truncate">
                            {isCompact
                              ? `${tItem.volume.toFixed(2)}`
                              : `${tItem.volume.toFixed(2)} ${t('trades.volume')} · @${formatPrice(tItem.entryPrice, tItem.symbol)}`}
                          </span>
                          <span className="text-[#6C7482] shrink-0">
                            {formatDate(tItem.entryTime)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Bottom strip: Journal name + Action buttons (hidden in Micro view so thumbnails fit tightly in one frame) */}
                    {!isMicro && (
                      <div
                        className={`border-t border-[#252833] flex items-center justify-between text-xs ${
                          isCompact ? 'pt-1.5' : 'pt-2'
                        }`}
                      >
                        <span
                          className={`text-[#6C7482] truncate ${
                            isCompact ? 'text-[10px] max-w-[72px]' : 'text-[11px] max-w-[120px]'
                          }`}
                        >
                          {getJournalName(tItem.journalId)}
                        </span>

                        {/* Action buttons */}
                        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => onOpenReplay(tItem)}
                            title={t('trades.replay')}
                            className={`${isCompact ? 'p-1' : 'p-1.5'} text-[#98A1AD] hover:text-[#EF233C] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer`}
                          >
                            <Play className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditTrade(tItem)}
                            title={t('trades.edit')}
                            className={`${isCompact ? 'p-1' : 'p-1.5'} text-[#98A1AD] hover:text-[#EF233C] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer`}
                          >
                            <Edit2 className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTradeId(tItem.id)}
                            title={t('trades.delete')}
                            className={`${isCompact ? 'p-1' : 'p-1.5'} text-[#98A1AD] hover:text-rose-400 rounded-md hover:bg-[#20232C] transition-colors cursor-pointer`}
                          >
                            <Trash2 className={isCompact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Optional Pagination & Per-Page Footer (shown when trades > 24 or paginated) */}
          {(totalItems > 24 || pageSize !== 'ALL') && (
            <div className="pt-4 border-t border-[#252833] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-[#98A1AD]">
                <span>{isFa ? 'تعداد در صفحه:' : 'Per page:'}</span>
                <select
                  value={String(pageSize)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPageSize(val === 'ALL' ? 'ALL' : Number(val));
                  }}
                  className="rounded-lg border border-[#2D313E] bg-[#0D0E12] px-2 py-1 text-xs font-mono text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none cursor-pointer"
                >
                  <option value="ALL">{isFa ? 'همه' : 'All'}</option>
                  <option value="24">24</option>
                  <option value="48">48</option>
                  <option value="96">96</option>
                </select>
                {pageSize !== 'ALL' && totalPages > 1 && (
                  <span className="font-mono text-[#6C7482]">
                    · {isFa ? `صفحه ${safeCurrentPage} از ${totalPages}` : `Page ${safeCurrentPage} of ${totalPages}`}
                  </span>
                )}
              </div>

              {pageSize !== 'ALL' && totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeCurrentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg border border-[#252833] bg-[#181A21] text-[#C8D0DA] hover:bg-[#20232C] hover:text-[#DFE5EB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 text-xs cursor-pointer font-medium"
                  >
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" />
                    <span>{isFa ? 'قبلی' : 'Previous'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1)
                      .filter((p) => p === 1 || p === totalPages || Math.abs(p - safeCurrentPage) <= 2)
                      .map((p, index, array) => {
                        const prevPage = array[index - 1];
                        const showEllipsis = prevPage && p - prevPage > 1;

                        return (
                          <React.Fragment key={p}>
                            {showEllipsis && <span className="px-1 text-[#6C7482]">...</span>}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(p)}
                              className={`w-7 h-7 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer flex items-center justify-center ${
                                safeCurrentPage === p
                                  ? 'bg-[#EF233C] text-white font-bold shadow-xs'
                                  : 'border border-[#252833] bg-[#181A21] text-[#C8D0DA] hover:bg-[#20232C] hover:text-[#DFE5EB]'
                              }`}
                            >
                              {p}
                            </button>
                          </React.Fragment>
                        );
                      })}
                  </div>

                  <button
                    type="button"
                    disabled={safeCurrentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-lg border border-[#252833] bg-[#181A21] text-[#C8D0DA] hover:bg-[#20232C] hover:text-[#DFE5EB] disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1 text-xs cursor-pointer font-medium"
                  >
                    <span>{isFa ? 'بعدی' : 'Next'}</span>
                    <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-0 ltr:rotate-180" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* ========================================================================= */
        /* TRADES TABLE VIEW                                                         */
        /* ========================================================================= */
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] overflow-hidden shadow-xs">
          <div className="flex items-center justify-between px-5 py-3 border-b border-[#252833] bg-[#14161C] text-xs">
            <span className="font-mono text-[#98A1AD]">
              {t('trades.showingCount', { current: sortedTrades.length, total: trades.length })}
            </span>
            <span className="text-[#6C7482] text-[11px] hidden sm:inline">
              {t('trades.clickRowHint')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-[#14161C] border-b border-[#252833] font-mono text-[11px] text-[#98A1AD] select-none">
                <tr>
                  <th
                    onClick={() => toggleSort('symbol')}
                    className="p-3 cursor-pointer hover:text-[#DFE5EB] whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.symbol')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">{t('trades.direction')}</th>
                  <th
                    onClick={() => toggleSort('date')}
                    className="p-3 cursor-pointer hover:text-[#DFE5EB] whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.date')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">{t('trades.entryPrice')} / {t('trades.exitPrice')}</th>
                  <th
                    onClick={() => toggleSort('volume')}
                    className="p-3 cursor-pointer hover:text-[#DFE5EB] whitespace-nowrap text-start"
                  >
                    <div className="flex items-center gap-1">
                      <span>{t('trades.volume')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap text-start">SL / TP</th>
                  <th
                    onClick={() => toggleSort('pnl')}
                    className="p-3 cursor-pointer hover:text-[#DFE5EB] text-end whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>{t('trades.pnl')}</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => toggleSort('rMultiple')}
                    className="p-3 cursor-pointer hover:text-[#DFE5EB] text-end whitespace-nowrap"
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
              <tbody className="divide-y divide-[#252833]/70 font-mono">
                {sortedTrades.map((tItem) => {
                  const isPositive = tItem.netPnl > 0.001;
                  const isNegative = tItem.netPnl < -0.001;

                  return (
                    <tr
                      key={tItem.id}
                      onClick={() => onOpenTrade(tItem)}
                      className="cursor-pointer hover:bg-[#20232C]/50 transition-colors group"
                    >
                      {/* Symbol */}
                      <td className="p-3 font-bold text-[#DFE5EB] whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="group-hover:text-[#EF233C] transition-colors">{tItem.symbol}</span>
                          {tItem.status === 'OPEN' && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-sky-500/15 text-sky-600 dark:text-cyan-400 border border-sky-500/30">
                              {t('common.open')}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-[#6C7482] block font-sans truncate max-w-[110px]">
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
                      <td className="p-3 text-[#98A1AD] whitespace-nowrap">
                        <div>
                          {formatDate(tItem.entryTime)}{' '}
                          <span className="text-[#6C7482]">
                            {tzFormatTime(tItem.entryTime, {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </td>

                      {/* Prices */}
                      <td className="p-3 text-[#C8D0DA] whitespace-nowrap">
                        <div>{formatPrice(tItem.entryPrice, tItem.symbol)}</div>
                        <div className="text-[10px] text-[#6C7482]">
                          {tItem.status === 'OPEN' ? (
                            <span className="text-sky-600 dark:text-cyan-400/80 italic font-sans">{t('trades.holdingOpenPlaceholder')}</span>
                          ) : tItem.exitPrice ? (
                            formatPrice(tItem.exitPrice, tItem.symbol)
                          ) : (
                            '—'
                          )}
                        </div>
                      </td>

                      {/* Lots */}
                      <td className="p-3 text-[#DFE5EB] whitespace-nowrap">
                        {tItem.volume.toFixed(2)}
                      </td>

                      {/* SL / TP */}
                      <td className="p-3 text-[#98A1AD] whitespace-nowrap">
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
                            ? 'text-sky-600 dark:text-cyan-400'
                            : isPositive
                            ? 'text-emerald-400'
                            : isNegative
                            ? 'text-rose-400'
                            : 'text-[#98A1AD]'
                        }`}
                      >
                        {tItem.status === 'OPEN' ? (
                          <span className="text-[10px] font-sans font-medium px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-cyan-400 border border-sky-500/20">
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
                      <td className="p-3 text-end text-[#98A1AD] tabular-nums whitespace-nowrap">
                        {formatRMultiple(tItem.rMultiple ?? calculateTradeRMultiple(tItem.direction, tItem.entryPrice, tItem.exitPrice, tItem.stopLoss, tItem.takeProfit, tItem.status))}
                      </td>

                      {/* Strategy */}
                      <td className="p-3 text-[#C8D0DA] font-sans max-w-[140px] truncate">
                        {tItem.review?.strategy || '—'}
                      </td>

                      {/* Screenshots */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {tItem.screenshots && tItem.screenshots.length > 0 ? (
                          <span
                            title={`${tItem.screenshots.length} screenshot(s)`}
                            className="inline-flex items-center gap-1 text-[#C8D0DA]"
                          >
                            <Camera className="h-3.5 w-3.5 text-[#EF233C]" />
                            <span className="text-[10px]">{tItem.screenshots.length}</span>
                          </span>
                        ) : (
                          <span className="text-[#6C7482]">—</span>
                        )}
                      </td>

                      {/* Review status */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {isTradeIncomplete(tItem) ? (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                            <AlertCircle className="h-3 w-3" /> {isFa ? 'ناقص (نیازمند تکمیل)' : 'Incomplete'}
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> {t('trades.reviewed')}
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
                            className="p-1 text-[#98A1AD] hover:text-[#EF233C] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditTrade(tItem)}
                            title={t('trades.edit')}
                            className="p-1 text-[#98A1AD] hover:text-[#EF233C] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTradeId(tItem.id)}
                            title={t('trades.delete')}
                            className="p-1 text-[#98A1AD] hover:text-rose-400 rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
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
        onConfirm={async () => {
          if (deletingTradeId) {
            await onDeleteTrade(deletingTradeId);
            setDeletingTradeId(null);
          }
        }}
        onCancel={() => setDeletingTradeId(null)}
      />
    </div>
  );
};
