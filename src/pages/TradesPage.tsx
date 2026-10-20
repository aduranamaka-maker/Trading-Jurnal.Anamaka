import React, { useState, useMemo } from 'react';
import {
  Search,
  Filter,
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
  Clock,
  Layers,
} from 'lucide-react';
import { Journal, Trade, TradeDirection, TradeStatus } from '../types';
import {
  formatCurrency,
  formatPrice,
  formatRMultiple,
} from '../utils/calculations';
import { ConfirmationModal } from '../components/common/ConfirmationModal';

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
}

type SortField = 'date' | 'pnl' | 'rMultiple' | 'symbol' | 'volume';
type SortOrder = 'asc' | 'desc';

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
}) => {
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
    return journals.find((j) => j.id === jId)?.name || 'Unknown Journal';
  };

  return (
    <div className="space-y-5 pb-12 animate-in fade-in duration-150">
      {/* Top Filter and Search Bar */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbol, strategy, rationale..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Quick buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenNewTrade}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Log Trade</span>
            </button>
          </div>
        </div>

        {/* Filter dropdowns strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 pt-2 border-t border-slate-800/80 text-xs">
          {/* Journal */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              Journal
            </label>
            <select
              value={selectedJournalId}
              onChange={(e) => onSelectJournal(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="all">All Journals</option>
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
              Symbol
            </label>
            <select
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Symbols</option>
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
              Direction
            </label>
            <select
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Sides</option>
              <option value="LONG">Long (Buy)</option>
              <option value="SHORT">Short (Sell)</option>
            </select>
          </div>

          {/* Outcome */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              Outcome
            </label>
            <select
              value={outcomeFilter}
              onChange={(e) => setOutcomeFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Outcomes</option>
              <option value="WIN">Wins only</option>
              <option value="LOSS">Losses only</option>
              <option value="BREAKEVEN">Breakeven</option>
            </select>
          </div>

          {/* Status */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Status</option>
              <option value="CLOSED">Closed</option>
              <option value="OPEN">Open</option>
            </select>
          </div>

          {/* Review Status */}
          <div>
            <label className="block text-[10px] text-slate-500 uppercase font-mono mb-1">
              Review
            </label>
            <select
              value={reviewFilter}
              onChange={(e) => setReviewFilter(e.target.value as any)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="ALL">All Reviews</option>
              <option value="COMPLETE">Reviewed</option>
              <option value="PENDING">Pending Review</option>
            </select>
          </div>
        </div>
      </div>

      {/* Trades Table Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 overflow-hidden shadow-sm">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/60 text-xs">
          <span className="font-mono text-slate-400">
            Showing <strong className="text-slate-100">{sortedTrades.length}</strong> of{' '}
            {trades.length} trades
          </span>
          <span className="text-slate-500 text-[11px]">
            Click any row to open the complete trade review
          </span>
        </div>

        {sortedTrades.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <p className="text-sm font-semibold text-slate-300">
              No trades match the current filter criteria.
            </p>
            <p className="text-xs text-slate-500">
              Try resetting your filters or log a new trade record.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 border-b border-slate-800 font-mono text-[11px] text-slate-400 select-none">
                <tr>
                  <th
                    onClick={() => toggleSort('symbol')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>Symbol</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap">Side</th>
                  <th
                    onClick={() => toggleSort('date')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>Entry / Exit</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap">Prices</th>
                  <th
                    onClick={() => toggleSort('volume')}
                    className="p-3 cursor-pointer hover:text-slate-200 whitespace-nowrap"
                  >
                    <div className="flex items-center gap-1">
                      <span>Lots</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap">SL / TP</th>
                  <th
                    onClick={() => toggleSort('pnl')}
                    className="p-3 cursor-pointer hover:text-slate-200 text-right whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>Net P&L</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th
                    onClick={() => toggleSort('rMultiple')}
                    className="p-3 cursor-pointer hover:text-slate-200 text-right whitespace-nowrap"
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>R-Mult</span>
                      <ArrowUpDown className="h-3 w-3" />
                    </div>
                  </th>
                  <th className="p-3 whitespace-nowrap">Strategy</th>
                  <th className="p-3 text-center whitespace-nowrap">Screenshots</th>
                  <th className="p-3 text-center whitespace-nowrap">Review</th>
                  <th className="p-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono">
                {sortedTrades.map((t) => {
                  const isPositive = t.netPnl > 0.001;
                  const isNegative = t.netPnl < -0.001;

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTrade(t)}
                      className="cursor-pointer hover:bg-slate-800/40 transition-colors group"
                    >
                      {/* Symbol */}
                      <td className="p-3 font-bold text-slate-100 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{t.symbol}</span>
                          {t.status === 'OPEN' && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                              OPEN
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 block font-sans truncate max-w-[110px]">
                          {getJournalName(t.journalId)}
                        </span>
                      </td>

                      {/* Direction */}
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            t.direction === 'LONG'
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {t.direction}
                        </span>
                      </td>

                      {/* Entry / Exit Dates */}
                      <td className="p-3 text-slate-400 whitespace-nowrap">
                        <div>
                          {new Date(t.entryTime).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                          <span className="text-slate-500">
                            {new Date(t.entryTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {t.exitTime && (
                          <div className="text-[10px] text-slate-500">
                            Exit:{' '}
                            {new Date(t.exitTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        )}
                      </td>

                      {/* Prices */}
                      <td className="p-3 text-slate-300 whitespace-nowrap">
                        <div>{formatPrice(t.entryPrice, t.symbol)}</div>
                        <div className="text-[10px] text-slate-500">
                          {t.exitPrice ? formatPrice(t.exitPrice, t.symbol) : '—'}
                        </div>
                      </td>

                      {/* Lots */}
                      <td className="p-3 text-slate-200 whitespace-nowrap">
                        {t.volume.toFixed(2)}
                      </td>

                      {/* SL / TP */}
                      <td className="p-3 text-slate-400 whitespace-nowrap">
                        <div className="text-rose-400/90 text-[11px]">
                          SL: {t.stopLoss ? formatPrice(t.stopLoss, t.symbol) : '—'}
                        </div>
                        <div className="text-emerald-400/90 text-[11px]">
                          TP: {t.takeProfit ? formatPrice(t.takeProfit, t.symbol) : '—'}
                        </div>
                      </td>

                      {/* Net P&L */}
                      <td
                        className={`p-3 text-right font-bold tabular-nums whitespace-nowrap ${
                          isPositive
                            ? 'text-emerald-400'
                            : isNegative
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {isPositive ? '+' : ''}
                        {formatCurrency(t.netPnl)}
                      </td>

                      {/* R-Multiple */}
                      <td className="p-3 text-right text-slate-400 tabular-nums whitespace-nowrap">
                        {formatRMultiple(t.rMultiple)}
                      </td>

                      {/* Strategy */}
                      <td className="p-3 text-slate-300 font-sans max-w-[140px] truncate">
                        {t.review?.strategy || 'Uncategorized'}
                      </td>

                      {/* Screenshots */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {t.screenshots && t.screenshots.length > 0 ? (
                          <span
                            title={`${t.screenshots.length} screenshot(s) available`}
                            className="inline-flex items-center gap-1 text-slate-300"
                          >
                            <Camera className="h-3.5 w-3.5 text-indigo-400" />
                            <span className="text-[10px]">{t.screenshots.length}</span>
                          </span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      {/* Review status */}
                      <td className="p-3 text-center whitespace-nowrap">
                        {t.review?.isComplete ? (
                          <span className="text-[10px] text-emerald-400 flex items-center justify-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Reviewed
                          </span>
                        ) : (
                          <span className="text-[10px] text-amber-400/80 flex items-center justify-center gap-1">
                            <AlertCircle className="h-3 w-3" /> Pending
                          </span>
                        )}
                      </td>

                      {/* Action buttons */}
                      <td className="p-3 text-right whitespace-nowrap">
                        <div
                          className="flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => onOpenReplay(t)}
                            title="Interactive Replay Preview"
                            className="p-1 text-slate-400 hover:text-indigo-400 rounded-md hover:bg-slate-800 transition-colors"
                          >
                            <Play className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onEditTrade(t)}
                            title="Edit Trade"
                            className="p-1 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800 transition-colors"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingTradeId(t.id)}
                            title="Delete Trade"
                            className="p-1 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors"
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
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deletingTradeId}
        title="Delete Trade Record"
        message="Are you sure you want to permanently delete this trade record from local storage? This action cannot be undone."
        confirmLabel="Delete Trade"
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
