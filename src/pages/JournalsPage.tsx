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

interface JournalsPageProps {
  journals: Journal[];
  trades: Trade[];
  onSelectJournal: (id: string) => void;
  onCreateJournal: (data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateJournal: (id: string, updates: Partial<Journal>) => void;
  onDeleteJournal: (id: string) => void;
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
  const { t, language } = useTranslation();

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

  const confirmDelete = () => {
    if (deletingJournal) {
      onDeleteJournal(deletingJournal.id);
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

  const formatDate = (isoString: string) => {
    try {
      const localeMap: Record<string, string> = {
        fa: 'fa-IR',
        ar: 'ar-EG',
        'zh-CN': 'zh-CN',
        fr: 'fr-FR',
        en: 'en-US',
      };
      return new Date(isoString).toLocaleDateString(localeMap[language] || 'en-US');
    } catch {
      return isoString.slice(0, 10);
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150">
      {/* Top Filter and Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search box */}
          <div className="relative w-full sm:w-64">
            <Search className="absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('common.search')}
              className="w-full rounded-lg border border-slate-800 bg-slate-900/80 ps-9 pe-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Status filter */}
          <div className="inline-flex rounded-lg bg-slate-950 p-1 border border-slate-800">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-800 text-slate-100 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('common.all')}
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-slate-800 text-slate-100 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t('common.active')}
            </button>
            <button
              onClick={() => setStatusFilter('archived')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                statusFilter === 'archived'
                  ? 'bg-slate-800 text-slate-100 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200'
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
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('journals.createJournal')}</span>
        </button>
      </div>

      {/* Journals Grid */}
      {filteredJournals.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-12 text-center">
          <BookOpen className="h-10 w-10 text-slate-600 mb-3" />
          <h3 className="text-base font-semibold text-slate-200">{t('journals.noJournals')}</h3>
          <button
            onClick={() => {
              setEditingJournal(null);
              setIsFormOpen(true);
            }}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer"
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
                className={`flex flex-col justify-between rounded-2xl border transition-all duration-150 cursor-pointer overflow-hidden p-5 ${
                  isSelected
                    ? 'border-emerald-500/50 bg-slate-900/90 ring-1 ring-emerald-500/30'
                    : 'border-slate-800/80 bg-slate-900/50 hover:border-slate-700'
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
                      <h3 className="font-semibold text-sm text-slate-100 truncate">
                        {journal.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => handleEdit(journal, e)}
                        title={t('journals.editJournal')}
                        className="p-1.5 text-slate-400 hover:text-slate-200 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleDeletePrompt(journal, e)}
                        title={t('common.delete')}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Account Label & Description */}
                  <div className="text-xs font-mono text-slate-400 mb-2">
                    {journal.accountLabel}
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4">
                    {journal.description || '—'}
                  </p>
                </div>

                {/* Performance snapshot row */}
                <div>
                  <div className="grid grid-cols-3 gap-2 py-3 border-y border-slate-800/80 font-mono text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">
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
                      <span className="text-[10px] text-slate-500 block uppercase">
                        {t('overview.winRate')}
                      </span>
                      <span className="text-slate-200 tabular-nums">
                        {m ? formatPercent(m.winRate) : '0%'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block uppercase">
                        {t('common.trades')}
                      </span>
                      <span className="text-slate-200 tabular-nums">
                        {stats?.tradesCount || 0}
                      </span>
                    </div>
                  </div>

                  {/* Footer link */}
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-slate-500">
                      {t('journals.currentBalance')}: {formatCurrency(journal.currentBalance, journal.currency)}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-emerald-400 hover:text-emerald-300">
                      {t('journals.viewJournalTrades')} →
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
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 space-y-5 animate-in fade-in duration-150">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: currentJournal.colorTag }}
                />
                <h2 className="text-lg font-bold text-slate-100">
                  {currentJournal.name}
                </h2>
                <span className="text-xs px-2 py-0.5 rounded font-mono bg-slate-800 text-slate-300">
                  {currentJournal.accountLabel}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {currentJournal.description}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => onSelectJournal(currentJournal.id)}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white rounded-lg border border-slate-700 bg-slate-800 transition-colors cursor-pointer"
              >
                {t('trades.filterByJournal')}
              </button>
              {currentJournalTrades.length > 0 && (
                <button
                  onClick={() => onOpenReplay(currentJournalTrades[0])}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-indigo-400" />
                  <span>{t('trades.replay')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Quick Metrics Strip for this Journal */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 font-mono text-xs">
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('overview.netPnl')}</span>
              <span
                className={`text-base font-bold tabular-nums ${
                  currentJournalMetrics.totalNetPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {currentJournalMetrics.totalNetPnl >= 0 ? '+' : ''}
                {formatCurrency(currentJournalMetrics.totalNetPnl)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('overview.winRate')}</span>
              <span className="text-base font-bold text-slate-100 tabular-nums">
                {formatPercent(currentJournalMetrics.winRate)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('overview.profitFactor')}</span>
              <span className="text-base font-bold text-slate-100 tabular-nums">
                {currentJournalMetrics.profitFactor.toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('journals.totalTrades')}</span>
              <span className="text-base font-bold text-slate-100 tabular-nums">
                {currentJournalMetrics.totalTrades}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('overview.maxDrawdown')}</span>
              <span className="text-base font-bold text-rose-400 tabular-nums">
                -{formatPercent(currentJournalMetrics.maxDrawdownPercent)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-slate-800 bg-slate-950/60">
              <span className="text-[10px] text-slate-500 block uppercase">{t('journals.currentBalance')}</span>
              <span className="text-base font-bold text-slate-100 tabular-nums">
                {formatCurrency(currentJournal.currentBalance, currentJournal.currency)}
              </span>
            </div>
          </div>

          {/* Trades inside this journal */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
              {t('trades.title')} ({currentJournalTrades.length})
            </h3>

            {currentJournalTrades.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {t('overview.noTrades')}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800/80">
                <table className="w-full text-start text-xs">
                  <thead className="bg-slate-950 border-b border-slate-800 font-mono text-slate-400">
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
                  <tbody className="divide-y divide-slate-800 font-mono bg-slate-900/40">
                    {currentJournalTrades.map((tItem) => (
                      <tr key={tItem.id} className="hover:bg-slate-800/50">
                        <td className="p-3 font-bold text-slate-200">{tItem.symbol}</td>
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
                        <td className="p-3 text-slate-400">
                          {formatDate(tItem.entryTime)}
                        </td>
                        <td className="p-3 text-slate-300">{tItem.entryPrice}</td>
                        <td className="p-3 text-slate-300">{tItem.volume}</td>
                        <td
                          className={`p-3 text-end font-semibold tabular-nums ${
                            tItem.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {tItem.netPnl >= 0 ? '+' : ''}
                          {formatCurrency(tItem.netPnl)}
                        </td>
                        <td className="p-3 text-end text-slate-400 tabular-nums">
                          {tItem.rMultiple !== undefined ? `${tItem.rMultiple}R` : '—'}
                        </td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => onOpenTrade(tItem)}
                            className="text-xs text-emerald-400 hover:text-emerald-300 underline font-sans cursor-pointer"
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
        onSave={(data) => {
          if (editingJournal) {
            onUpdateJournal(editingJournal.id, data);
          } else {
            onCreateJournal(data);
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!deletingJournal}
        title={t('journals.deleteConfirmTitle')}
        message={t('journals.deleteConfirmMessage')}
        confirmLabel={t('journals.archiveJournal')}
        isDestructive={true}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingJournal(null)}
      />
    </div>
  );
};
