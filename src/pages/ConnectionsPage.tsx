import React, { useState, useEffect } from 'react';
import {
  Cable,
  Unplug,
  Shield,
  Layers,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FileCode,
  Terminal,
  Copy,
  Check,
  Server,
  Cloud,
  Plus,
  RefreshCw,
  KeyRound,
  Trash2,
  Lock,
  Download,
  Activity,
  Radio,
  ExternalLink,
  Code,
  X,
  Clock,
  Loader2,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { SupabaseTradeRepository, MT5ConnectionRecord } from '../services/supabaseTradeRepository';
import { ConfirmationModal } from '../components/common/ConfirmationModal';
import { useTranslation } from '../i18n';

interface ConnectionsPageProps {
  onOpenAuthModal?: () => void;
}

export const ConnectionsPage: React.FC<ConnectionsPageProps> = ({
  onOpenAuthModal,
}) => {
  const { t, language } = useTranslation();
  const isFa = language === 'fa';
  const isConfigured = isSupabaseConfigured();
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [connections, setConnections] = useState<MT5ConnectionRecord[]>([]);
  const [loading, setLoading] = useState(false);

  // Connection creation form state
  const [isAddConnectionOpen, setIsAddConnectionOpen] = useState(false);
  const [newAccountLabel, setNewAccountLabel] = useState('');
  const [newBrokerServer, setNewBrokerServer] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmittingConnection, setIsSubmittingConnection] = useState(false);

  // Generated token reveal modal
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Revoke / delete state
  const [deletingConnectionId, setDeletingConnectionId] = useState<string | null>(null);
  const [isDeletingConnection, setIsDeletingConnection] = useState(false);

  useEffect(() => {
    if (isConfigured && supabase) {
      supabase.auth.getUser().then(({ data: { user } }) => {
        setCurrentUser(user);
        if (user) {
          loadConnections(user.id);
        }
      });
    }
  }, [isConfigured]);

  const loadConnections = async (userId: string) => {
    if (!supabase) return;
    setLoading(true);
    try {
      const repo = new SupabaseTradeRepository(supabase);
      const list = await repo.getMt5Connections();
      setConnections(list);
    } catch (e) {
      console.warn('Failed to load MT5 connections:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingConnection || !newAccountLabel.trim()) return;
    setCreateError(null);
    setIsSubmittingConnection(true);

    try {
      if (isConfigured && supabase && currentUser) {
        try {
          const repo = new SupabaseTradeRepository(supabase);
          const connection = await repo.createMt5Connection(newAccountLabel, newBrokerServer);
          try {
            // Generate initial ingest token (SHA-256 hashed on server)
            const { plaintextToken } = await repo.generateMt5Token(connection.id, `${newAccountLabel} EA Token`);
            setRevealedToken(plaintextToken);
            setIsAddConnectionOpen(false);
            setNewAccountLabel('');
            setNewBrokerServer('');
            await loadConnections(currentUser.id);
          } catch (tokenErr: any) {
            // Safely rollback orphaned connection
            try {
              await repo.deleteMt5Connection(connection.id);
            } catch {
              // ignore rollback error
            }
            throw new Error(`خطا در صدور توکن اتصال: ${tokenErr?.message || 'نامشخص'}. اتصال بازنشانی شد.`);
          }
        } catch (err: any) {
          setCreateError(err?.message || 'Failed to create connection');
        }
      } else {
        // Demo prototype local mock connection
        const randomSuffix = Math.random().toString(36).substr(2, 16);
        const mockToken = `tj_live_ea_${randomSuffix}`;
        const mockConn: MT5ConnectionRecord = {
          id: `mock-conn-${Date.now()}`,
          accountLabel: newAccountLabel.trim(),
          brokerServer: newBrokerServer.trim() || 'Demo-MT5-Server',
          status: 'DISCONNECTED',
          createdAt: new Date().toISOString(),
        };
        setConnections([mockConn, ...connections]);
        setRevealedToken(mockToken);
        setIsAddConnectionOpen(false);
        setNewAccountLabel('');
        setNewBrokerServer('');
      }
    } finally {
      setIsSubmittingConnection(false);
    }
  };

  const handleDeleteConnection = async () => {
    if (isDeletingConnection || !deletingConnectionId) return;
    setIsDeletingConnection(true);

    try {
      if (isConfigured && supabase && currentUser) {
        try {
          const repo = new SupabaseTradeRepository(supabase);
          await repo.deleteMt5Connection(deletingConnectionId);
          await loadConnections(currentUser.id);
        } catch (err: any) {
          console.error('Failed to delete connection:', err);
        }
      } else {
        setConnections(connections.filter((c) => c.id !== deletingConnectionId));
      }
      setDeletingConnectionId(null);
    } finally {
      setIsDeletingConnection(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  /**
   * Genuine Health State Evaluator:
   * Requires actual recent heartbeat within 5 minutes. Never marks as healthy purely from record presence.
   */
  const getConnectionHealth = (conn: MT5ConnectionRecord) => {
    if (!conn.lastHeartbeatAt && !conn.lastSyncAt) {
      return {
        label: t('connections.statusOffline'),
        badgeClass: 'bg-[#20232C] text-[#98A1AD] border-[#2D313E]',
        dotClass: 'bg-[#6C7482]',
        detail: isFa ? 'در انتظار اولین همگام‌سازی ترمینال' : 'Awaiting first terminal sync',
        isHealthy: false,
      };
    }

    const lastTime = new Date(conn.lastHeartbeatAt || conn.lastSyncAt!).getTime();
    const ageMinutes = Math.max(0, Math.round((Date.now() - lastTime) / (1000 * 60)));

    if (ageMinutes <= 5) {
      return {
        label: t('connections.statusActive'),
        badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25',
        dotClass: 'bg-emerald-400',
        detail: isFa
          ? ageMinutes === 0
            ? 'همگام‌سازی فعال · لحظاتی پیش'
            : `همگام‌سازی فعال · ${ageMinutes} دقیقه پیش`
          : `Heartbeat received ${ageMinutes}m ago`,
        isHealthy: true,
      };
    } else {
      return {
        label: t('connections.statusOffline'),
        badgeClass: 'bg-amber-500/10 text-amber-500 dark:text-amber-400 border-amber-500/25',
        dotClass: 'bg-amber-400',
        detail: isFa ? `آخرین ارتباط ${ageMinutes} دقیقه پیش` : `Last heartbeat ${ageMinutes}m ago`,
        isHealthy: false,
      };
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 pb-12 animate-in fade-in duration-150">
      {/* SECTION 1: PROMINENT CONNECT METATRADER 5 BANNER */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] dark:bg-gradient-to-br dark:from-[#181A21] dark:via-[#12141A] dark:to-[#161820] p-5 sm:p-7 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -end-24 h-64 w-64 rounded-full bg-[#EF233C]/10 blur-3xl" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4 min-w-0 flex-1">
            <div className="flex h-13 w-13 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25 shadow-inner">
              <Cable className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-bold text-[#DFE5EB]">
                  {t('connections.title')}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/30">
                  MT5
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#98A1AD] max-w-2xl leading-relaxed">
                {t('connections.desc')}
              </p>
            </div>
          </div>

          {/* Download EA Action Button */}
          <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
            <a
              href="/TradeJournalConnector.mq5"
              download="TradeJournalConnector.mq5"
              className="inline-flex items-center justify-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#EF233C] hover:bg-[#D90429] text-white font-semibold text-xs sm:text-sm transition-all shadow-[0_2px_12px_rgba(239,35,60,0.32)]"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>{t('connections.downloadEa')}</span>
            </a>
            <div className="flex items-center sm:justify-end gap-1.5 text-[11px] text-[#98A1AD]">
              <span>{t('connections.sourceFile')}</span>
              <span className="font-mono text-[#DFE5EB] font-semibold" dir="ltr">
                TradeJournalConnector.mq5 (v3.52 · ~31 KB)
              </span>
            </div>
          </div>
        </div>

        {/* Cloud Ingestion Environment Diagnostics */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[#252833] text-xs">
          <div className="p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-1">
            <span className="text-[10px] font-medium text-[#6C7482] block">
              {isFa ? 'پروتکل اتصال' : 'Sync Protocol'}
            </span>
            <span className="text-[#C8D0DA] font-semibold truncate block">
              {isFa ? 'اتصال مستقیم EA (رمزنگاری TLS)' : 'Direct EA Protocol (TLS)'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-1">
            <span className="text-[10px] font-medium text-[#6C7482] block">
              {t('connections.environmentState')}
            </span>
            <span className={`font-semibold block truncate ${isConfigured ? 'text-emerald-400' : 'text-amber-500 dark:text-amber-400'}`}>
              {isConfigured
                ? isFa ? 'سرور ابری فعال' : 'Supabase Project Active'
                : isFa ? 'حالت دمو محلی' : 'Local Demo Fallback'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-1">
            <span className="text-[10px] font-medium text-[#6C7482] block">
              {t('connections.activeTerminalsCount')}
            </span>
            <span className="text-[#DFE5EB] font-semibold tabular-nums block">
              {t('connections.registeredCount', { count: connections.length })}
            </span>
          </div>
          <div className="p-3.5 rounded-xl border border-[#252833] bg-[#0D0E12] space-y-1">
            <span className="text-[10px] font-medium text-[#6C7482] block">
              {t('connections.accountSession')}
            </span>
            <span
              className={`truncate block font-medium ${currentUser ? 'font-mono text-[#C8D0DA]' : 'text-[#C8D0DA]'}`}
              dir={currentUser ? 'ltr' : undefined}
            >
              {currentUser ? currentUser.email : isFa ? 'نشست دمو محلی' : 'Local Demo Session'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 2: REGISTERED MT5 TERMINALS & TOKENS */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252833] pb-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-[#DFE5EB] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#EF233C] shrink-0" />
              <span>{t('connections.activeTerminals')}</span>
            </h3>
            <p className="text-xs text-[#98A1AD] mt-1 leading-relaxed">
              {t('connections.tokenModalSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentUser && isConfigured && onOpenAuthModal) {
                onOpenAuthModal();
              } else {
                setCreateError(null);
                setIsAddConnectionOpen(true);
              }
            }}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-xl transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('connections.registerTerminal')}</span>
          </button>
        </div>

        {/* Connections List */}
        {loading && connections.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#98A1AD] rounded-xl border border-[#252833] bg-[#0D0E12]/60">
            {t('common.loading')}
          </div>
        ) : connections.length === 0 ? (
          <div className="p-8 text-center text-[#6C7482] rounded-xl border border-dashed border-[#2D313E] space-y-2.5">
            <Unplug className="h-8 w-8 mx-auto text-[#6C7482]" />
            <p className="text-xs text-[#C8D0DA] font-medium">{t('connections.noConnections')}</p>
            <p className="text-[11px] text-[#6C7482] max-w-md mx-auto leading-relaxed">
              {t('connections.registerTerminalDesc')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => {
              const health = getConnectionHealth(conn);
              return (
                <div
                  key={conn.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#252833] bg-[#0D0E12] hover:border-[#343847] transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-bold text-xs sm:text-sm text-[#DFE5EB]">
                        {conn.accountLabel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10px] font-semibold px-2.5 py-0.5 rounded-md border ${health.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${health.dotClass}`} />
                        <span>{health.label}</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-[#98A1AD] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>
                        {t('connections.brokerServer')}:{' '}
                        <span className="font-mono text-[#C8D0DA]" dir="ltr">
                          {conn.brokerServer || 'Auto'}
                        </span>
                      </span>
                      {conn.mt5AccountNumber && (
                        <span className="font-mono text-[#C8D0DA]" dir="ltr">
                          · Account #{conn.mt5AccountNumber}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-[#6C7482]">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>{health.detail}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDeletingConnectionId(conn.id)}
                      className="p-2 rounded-lg border border-[#252833] bg-[#181A21] text-[#98A1AD] hover:text-rose-400 hover:border-rose-500/30 transition-colors cursor-pointer"
                      title={t('connections.deleteConnectionTitle')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECTION 3: 4-STEP INSTALLATION GUIDE */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252833] pb-3">
          <h3 className="text-sm font-bold text-[#DFE5EB] flex items-center gap-2">
            <FileCode className="h-4 w-4 text-[#EF233C] shrink-0" />
            <span>{t('connections.eaGuideTitle')}</span>
          </h3>
          <span className="text-[10px] font-mono text-[#98A1AD] px-2 py-0.5 rounded bg-[#0D0E12] border border-[#252833]">
            {t('connections.metaEditorRequired')}
          </span>
        </div>
        <p className="text-xs text-[#98A1AD] leading-relaxed">
          {t('connections.subtitle')}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
          {[
            {
              step: 1,
              title: isFa ? 'دانلود و نصب فایل اکسپرت' : t('connections.downloadEa'),
              desc: isFa
                ? 'فایل TradeJournalConnector.mq5 را دانلود کرده، در متاتریدر ۵ در مسیر File → Open Data Folder → MQL5 → Experts قرار دهید و در MetaEditor کامپایل کنید.'
                : t('connections.setupInstructionsStep1').replace(/^\d+\.\s*/, ''),
            },
            {
              step: 2,
              title: isFa ? 'ثبت ترمینال و صدور توکن اختصاصی' : t('connections.registerTerminal'),
              desc: isFa
                ? 'دکمه «ثبت ترمینال MT5 جدید» را در بالا بزنید و توکن امن صادرشده را کپی کنید. (آدرس سرور مستقیماً درون اکسپرت تعبیه شده و نیازی به وارد کردن هیچ آدرسی ندارید).'
                : t('connections.setupInstructionsStep2').replace(/^\d+\.\s*/, ''),
            },
            {
              step: 3,
              title: isFa ? 'اجرای اکسپرت و درج توکن' : t('connections.eaGuideTitle'),
              desc: isFa
                ? 'اکسپرت را روی هر چارت دلخواهی در MT5 اجرا کنید، گزینه Allow Algo Trading را روشن کنید و توکن اختصاصی خود را در فیلد InpIngestToken قرار دهید.'
                : t('connections.setupInstructionsStep3').replace(/^\d+\.\s*/, ''),
            },
            {
              step: 4,
              title: isFa ? 'همگام‌سازی لحظه‌ای و خودکار' : t('connections.testConnection'),
              desc: isFa
                ? 'اتصال برقرار است؛ تمام ورودها، حد سود و ضرر، خروج‌ها و اسکرین‌شات‌های چارت به صورت خودکار و امن به ژورنال منتقل می‌شوند.'
                : t('connections.setupInstructionsStep4').replace(/^\d+\.\s*/, ''),
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex items-start gap-3 p-3.5 rounded-xl bg-[#0D0E12] border border-[#252833]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EF233C]/12 border border-[#EF233C]/25 text-[#EF233C] font-mono font-bold text-[11px]">
                {item.step}
              </span>
              <div className="min-w-0 flex-1">
                <strong className="text-[#DFE5EB] block text-xs mb-1">{item.title}</strong>
                <p className="text-[#98A1AD] text-[11px] leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Register Connection Modal */}
      {isAddConnectionOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => {
            if (!isSubmittingConnection) setIsAddConnectionOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-[#252833] bg-[#181A21] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#DFE5EB]">
                  {t('connections.registerTerminalModalTitle')}
                </h3>
                <p className="text-xs text-[#98A1AD] mt-1 leading-relaxed">
                  {t('connections.registerTerminalDesc')}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingConnection}
                onClick={() => setIsAddConnectionOpen(false)}
                className="p-1.5 rounded-lg text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                aria-label={t('common.cancel')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createError && (
              <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateConnection} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-[#C8D0DA] mb-1.5 font-medium">
                  {t('connections.accountLabelField')} <span className="text-[#EF233C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={isSubmittingConnection}
                  value={newAccountLabel}
                  onChange={(e) => setNewAccountLabel(e.target.value)}
                  placeholder={t('connections.accountLabelPlaceholder')}
                  className="w-full rounded-xl border border-[#2D313E] bg-[#0D0E12] px-3 py-2.5 text-[#DFE5EB] disabled:opacity-60 focus:border-[#EF233C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#C8D0DA] mb-1.5 font-medium">
                  {t('connections.brokerServerField')}
                </label>
                <input
                  type="text"
                  disabled={isSubmittingConnection}
                  value={newBrokerServer}
                  onChange={(e) => setNewBrokerServer(e.target.value)}
                  placeholder={t('connections.brokerServerPlaceholder')}
                  className="w-full rounded-xl border border-[#2D313E] bg-[#0D0E12] px-3 py-2.5 text-[#DFE5EB] disabled:opacity-60 focus:border-[#EF233C] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  disabled={isSubmittingConnection}
                  onClick={() => setIsAddConnectionOpen(false)}
                  className="px-4 py-2 text-xs text-[#98A1AD] hover:text-[#DFE5EB] rounded-xl border border-[#252833] bg-[#20232C] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingConnection}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-sm cursor-pointer transition-colors"
                >
                  {isSubmittingConnection && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
                  <span>
                    {isSubmittingConnection
                      ? isFa ? 'در حال ساخت توکن...' : 'Generating Token...'
                      : t('connections.registerButton')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Secret Token Reveal Dialog (shown once upon creation) */}
      {revealedToken && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#EF233C]/40 bg-[#181A21] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#EF233C]">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <h3 className="text-base font-bold text-[#DFE5EB]">
                  {t('connections.tokenModalTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRevealedToken(null)}
                className="p-1.5 rounded-lg text-[#98A1AD] hover:text-[#DFE5EB] hover:bg-[#20232C] transition-colors cursor-pointer shrink-0"
                aria-label={t('common.confirm')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#98A1AD] leading-relaxed">
              {t('connections.tokenModalSubtitle')}
            </p>

            <div className="p-3 rounded-xl bg-[#0D0E12] border border-[#252833] flex items-center justify-between gap-2.5">
              <span className="font-mono text-xs text-[#DFE5EB] select-all break-all text-left" dir="ltr">
                {revealedToken}
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(revealedToken)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF233C] hover:bg-[#D90429] text-white text-xs font-semibold shrink-0 transition-colors shadow-sm cursor-pointer"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedToken ? t('common.copied') : t('common.copy')}</span>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setRevealedToken(null)}
                className="px-5 py-2 text-xs font-semibold text-[#DFE5EB] bg-[#20232C] hover:bg-[#252833] rounded-xl border border-[#2D313E] transition-colors cursor-pointer"
              >
                {t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revocation Confirmation Dialog */}
      <ConfirmationModal
        isOpen={!!deletingConnectionId}
        title={t('connections.deleteConnectionTitle')}
        message={t('connections.deleteConnectionMessage')}
        confirmLabel={t('connections.deleteConnectionTitle')}
        isDestructive={true}
        isLoading={isDeletingConnection}
        onConfirm={handleDeleteConnection}
        onCancel={() => {
          if (!isDeletingConnection) setDeletingConnectionId(null);
        }}
      />
    </div>
  );
};
