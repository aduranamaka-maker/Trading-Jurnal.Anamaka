import React, { useState, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  MoreVertical,
  Edit2,
  Trash2,
  ExternalLink,
  TrendingUp,
  ArrowRight,
  Shield,
  Layers,
  Play,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { Journal, Trade } from '../types';
import { calculateMetrics, formatCurrency, formatPercent } from '../utils/calculations';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { JournalFormModal } from '../components/journals/JournalFormModal';
import { useTranslation } from '../i18n';
import { useTimezone } from '../contexts/TimezoneContext';

interface JournalsPageProps {
  journals: Journal[];
  trades: Trade[];
  onSelectJournal: (id: string) => void;
  onCreateJournal: (data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>) => void | Promise<void>;
  onUpdateJournal: (id: string, updates: Partial<Journal>) => void | Promise<void>;
  onDeleteJournal: (id: string) => void | Promise<void>;
  onOpenTrade: (trade: Trade) => void;
  onOpenReplay: (trade: Trade) => void;
}

export const JournalsPage: React.FC<JournalsPageProps> = ({
  journals,
  trades,
  onSelectJournal,
  onCreateJournal,
  onUpdateJournal,
  onDeleteJournal,
  onOpenTrade,
  onOpenReplay,
}) => {
  const { t, isRTL } = useTranslation();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [inspectingJournalId, setInspectingJournalId] = useState<string | null>(null);

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<Journal | null>(null);
  const [deletingJournal, setDeletingJournal] = useState<Journal | null>(null);

  // Filtered journals
  const filteredJournals = useMemo(() => {
    return journals.filter((j) => {
      if (statusFilter !== 'all' && j.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          j.name.toLowerCase().includes(q) ||
          j.accountLabel.toLowerCase().includes(q) ||
          j.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [journals, statusFilter, searchQuery]);

  // Performance data calculated per journal
  const journalStatsMap = useMemo(() => {
    const map = new Map<string, { metrics: any; tradesCount: number }>();
    journals.forEach((j) => {
      const journalTrades = trades.filter((t) => t.journalId === j.id);
      const metrics = calculateMetrics(journalTrades, j.initialBalance);
      map.set(j.id, { metrics, tradesCount: journalTrades.length });
    });
    return map;
  }, [journals, trades]);

  const handleEdit = (j: Journal, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingJournal(j);
    setIsFormOpen(true);
  };

  const handleDeletePrompt = (j: Journal, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeletingJournal(j);
  };

  const confirmDelete = async () => {
    if (deletingJournal) {
      await onDeleteJournal(deletingJournal.id);
      if (inspectingJournalId === deletingJournal.id) {
        setInspectingJournalId(null);
      }
      setDeletingJournal(null);
    }
  };

  const currentJournal = useMemo(() => {
    return journals.find((j) => j.id === inspectingJournalId) || null;
  }, [journals, inspectingJournalId]);

  const currentJournalTrades = useMemo(() => {
    if (!inspectingJournalId) return [];
    return trades.filter((t) => t.journalId === inspectingJournalId);
  }, [trades, inspectingJournalId]);

  const currentJournalMetrics = useMemo(() => {
    if (!currentJournal) return null;
    return calculateMetrics(currentJournalTrades, currentJournal.initialBalance);
  }, [currentJournal, currentJournalTrades]);

  const { formatDate: tzFormatDate } = useTimezone();

  const formatDate = (isoString: string) => {
    return tzFormatDate(isoString, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Top Filter and Actions */}
      <div className="tj-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#252833] bg-[#161820] p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-[#6C7482]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('common.search')}
              className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] ps-9 pe-3 py-1.5 text-xs text-[#DFE5EB] placeholder:text-[#6C7482] focus:border-[#EF233C] focus:outline-none"
            />
          </div>

          {/* Status filter */}
          <div className="inline-flex rounded-lg bg-[#0D0E12] p-0.5 border border-[#252833]">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#EF233C] text-white font-semibold shadow-[0_2px_8px_rgba(239,35,60,0.3)]'
                  : 'font-medium text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('common.all')}
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-[#EF233C] text-white font-semibold shadow-[0_2px_8px_rgba(239,35,60,0.3)]'
                  : 'font-medium text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('common.active')}
            </button>
            <button
              onClick={() => setStatusFilter('archived')}
              className={`px-3 py-1 text-xs rounded-md transition-all cursor-pointer ${
                statusFilter === 'archived'
                  ? 'bg-[#EF233C] text-white font-semibold shadow-[0_2px_8px_rgba(239,35,60,0.3)]'
                  : 'font-medium text-[#98A1AD] hover:text-[#DFE5EB]'
              }`}
            >
              {t('common.archived')}
            </button>
          </div>
        </div>

        <button
          onClick={() => {
            setEditingJournal(null);
            setIsFormOpen(true);
          }}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('journals.createJournal')}</span>
        </button>
      </div>

      {/* Journals Grid */}
      {filteredJournals.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#2D313E] bg-[#181A21]/60 p-12 text-center">
          <BookOpen className="h-10 w-10 text-[#6C7482] mb-3" />
          <h3 className="text-base font-semibold text-[#DFE5EB]">{t('journals.noJournals')}</h3>
          <button
            onClick={() => {
              setEditingJournal(null);
              setIsFormOpen(true);
            }}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors cursor-pointer"
          >
            {t('journals.createJournal')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredJournals.map((journal) => {
            const stats = journalStatsMap.get(journal.id);
            const m = stats?.metrics;
            const net = m ? m.totalNetPnl : 0;
            const isNetPositive = net >= 0;
            const isSelected = inspectingJournalId === journal.id;

            return (
              <div
                key={journal.id}
                onClick={() => setInspectingJournalId(isSelected ? null : journal.id)}
                className={`tj-card flex flex-col justify-between rounded-2xl border transition-all duration-150 cursor-pointer overflow-hidden p-5 ${
                  isSelected
                    ? 'border-[#EF233C]/55 bg-[#161820] ring-1 ring-[#EF233C]/35 shadow-[0_0_24px_-8px_rgba(239,35,60,0.22)]'
                    : 'border-[#252833] bg-[#161820] hover:border-[#343847]'
                }`}
              >
                <div>
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: journal.colorTag }}
                      />
                      <h3 className="font-semibold text-sm text-[#DFE5EB] truncate">
                        {journal.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => handleEdit(journal, e)}
                        title={t('journals.editJournal')}
                        className="p-1.5 text-[#98A1AD] hover:text-[#DFE5EB] rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleDeletePrompt(journal, e)}
                        title={t('common.delete')}
                        className="p-1.5 text-[#98A1AD] hover:text-rose-400 rounded-md hover:bg-[#20232C] transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Account Label & Description */}
                  <div className="text-xs font-mono text-[#98A1AD] mb-2">
                    {journal.accountLabel}
                  </div>
                  <p className="text-xs text-[#6C7482] line-clamp-2 leading-relaxed mb-4">
                    {journal.description || '—'}
                  </p>
                </div>

                {/* Performance snapshot row */}
                <div>
                  <div className="grid grid-cols-3 gap-2 py-3 border-y border-[#252833] font-mono text-xs">
                    <div>
                      <span className="text-[10px] text-[#6C7482] block uppercase">
                        {t('overview.netPnl')}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          isNetPositive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isNetPositive ? '+' : ''}
                        {formatCurrency(net, journal.currency)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#6C7482] block uppercase">
                        {t('overview.winRate')}
                      </span>
                      <span className="text-[#DFE5EB] tabular-nums">
                        {m ? formatPercent(m.winRate) : '0%'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#6C7482] block uppercase">
                        {t('common.trades')}
                      </span>
                      <span className="text-[#DFE5EB] tabular-nums">
                        {stats?.tradesCount || 0}
                      </span>
                    </div>
                  </div>

                  {/* Footer link */}
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-[#6C7482]">
                      {t('journals.currentBalance')}: {formatCurrency(journal.currentBalance, journal.currency)}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-[#EF233C] hover:opacity-85">
                      {t('journals.viewJournalTrades')} {isRTL ? '←' : '→'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspecting Journal Detailed Drawer / Sub-view */}
      {currentJournal && currentJournalMetrics && (
        <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-5 animate-in fade-in duration-150">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252833] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: currentJournal.colorTag }}
                />
                <h2 className="text-lg font-bold text-[#DFE5EB]">
                  {currentJournal.name}
                </h2>
                <span className="text-xs px-2 py-0.5 rounded font-mono bg-[#20232C] text-[#C8D0DA]">
                  {currentJournal.accountLabel}
                </span>
              </div>
              <p className="text-xs text-[#98A1AD] mt-1">
                {currentJournal.description}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => onSelectJournal(currentJournal.id)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#C8D0DA] hover:text-[#DFE5EB] rounded-lg border border-[#2D313E] bg-[#20232C] hover:bg-[#252833] transition-colors cursor-pointer"
              >
                {t('trades.filterByJournal')}
              </button>
              {currentJournalTrades.length > 0 && (
                <button
                  onClick={() => onOpenReplay(currentJournalTrades[0])}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#EF233C] bg-[#EF233C]/10 hover:bg-[#EF233C]/20 border border-[#EF233C]/30 rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-[#EF233C]" />
                  <span>{t('trades.replay')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Metrics Strip for this Journal */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 font-mono text-xs">
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('overview.netPnl')}</span>
              <span
                className={`text-base font-bold tabular-nums ${
                  currentJournalMetrics.totalNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {currentJournalMetrics.totalNetPnl >= 0 ? '+' : ''}
                {formatCurrency(currentJournalMetrics.totalNetPnl)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('overview.winRate')}</span>
              <span className="text-base font-bold text-[#DFE5EB] tabular-nums">
                {formatPercent(currentJournalMetrics.winRate)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('overview.profitFactor')}</span>
              <span className="text-base font-bold text-[#DFE5EB] tabular-nums">
                {currentJournalMetrics.profitFactor.toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('journals.totalTrades')}</span>
              <span className="text-base font-bold text-[#DFE5EB] tabular-nums">
                {currentJournalMetrics.totalTrades}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('overview.maxDrawdown')}</span>
              <span className="text-base font-bold text-rose-400 tabular-nums">
                -{formatPercent(currentJournalMetrics.maxDrawdownPercent)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
              <span className="text-[10px] text-[#6C7482] block uppercase">{t('journals.currentBalance')}</span>
              <span className="text-base font-bold text-[#DFE5EB] tabular-nums">
                {formatCurrency(currentJournal.currentBalance, currentJournal.currency)}
              </span>
            </div>
          </div>

          {/* Trades inside this journal */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#98A1AD] mb-3">
              {t('trades.title')} ({currentJournalTrades.length})
            </h3>

            {currentJournalTrades.length === 0 ? (
              <p className="text-xs text-[#6C7482] py-4 text-center">
                {t('overview.noTrades')}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#252833]">
                <table className="w-full text-start text-xs">
                  <thead className="bg-[#14161C] border-b border-[#252833] font-mono text-[#98A1AD]">
                    <tr>
                      <th className="p-3 text-start">{t('trades.symbol')}</th>
                      <th className="p-3 text-start">{t('trades.direction')}</th>
                      <th className="p-3 text-start">{t('trades.date')}</th>
                      <th className="p-3 text-start">{t('trades.entryPrice')}</th>
                      <th className="p-3 text-start">{t('trades.volume')}</th>
                      <th className="p-3 text-end">{t('trades.pnl')}</th>
                      <th className="p-3 text-end">{t('trades.rMultiple')}</th>
                      <th className="p-3 text-center">{t('trades.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#252833] font-mono bg-[#181A21]">
                    {currentJournalTrades.map((tItem) => (
                      <tr key={tItem.id} className="hover:bg-[#20232C]/60">
                        <td className="p-3 font-bold text-[#DFE5EB]">{tItem.symbol}</td>
                        <td className="p-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              tItem.direction === 'LONG'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {tItem.direction === 'LONG' ? t('common.long') : t('common.short')}
                          </span>
                        </td>
                        <td className="p-3 text-[#98A1AD]">
                          {formatDate(tItem.entryTime)}
                        </td>
                        <td className="p-3 text-[#C8D0DA]">{tItem.entryPrice}</td>
                        <td className="p-3 text-[#C8D0DA]">{tItem.volume}</td>
                        <td
                          className={`p-3 text-end font-semibold tabular-nums ${
                            tItem.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tItem.netPnl >= 0 ? '+' : ''}
                          {formatCurrency(tItem.netPnl)}
                        </td>
                        <td className="p-3 text-end text-[#98A1AD] tabular-nums">
                          {tItem.rMultiple !== undefined ? `${tItem.rMultiple}R` : '—'}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => onOpenTrade(tItem)}
                            className="text-xs text-[#EF233C] hover:opacity-85 underline font-sans cursor-pointer"
                          >
                            {t('trades.review')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Journal Create/Edit Modal */}
      <JournalFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingJournal={editingJournal}
        onSave={async (data) => {
          if (editingJournal) {
            await onUpdateJournal(editingJournal.id, data);
          } else {
            await onCreateJournal(data);
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deletingJournal}
        title={t('journals.deleteConfirmTitle')}
        message={t('journals.deleteConfirmMessage')}
        confirmLabel={t('common.delete')}
        isDestructive={true}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingJournal(null)}
      />
    </div>
  );
};
