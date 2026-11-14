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

  // Generated token reveal modal
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Revoke / delete state
  const [deletingConnectionId, setDeletingConnectionId] = useState<string | null>(null);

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
    if (!newAccountLabel.trim()) return;
    setCreateError(null);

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
  };

  const handleDeleteConnection = async () => {
    if (!deletingConnectionId) return;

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
        label: 'Awaiting First Sync',
        badgeClass: 'bg-[#20232C] text-[#98A1AD] border-[#2D313E]',
        detail: 'Terminal not yet transmitting events',
        isHealthy: false,
      };
    }

    const lastTime = new Date(conn.lastHeartbeatAt || conn.lastSyncAt!).getTime();
    const ageMinutes = (Date.now() - lastTime) / (1000 * 60);

    if (ageMinutes <= 5) {
      return {
        label: 'Connected & Active',
        badgeClass: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
        detail: `Heartbeat received ${Math.round(ageMinutes)}m ago`,
        isHealthy: true,
      };
    } else {
      return {
        label: 'Connection Stale',
        badgeClass: 'bg-amber-500/10 text-amber-500 dark:text-amber-400 border-amber-500/20',
        detail: `Last heartbeat ${Math.round(ageMinutes)}m ago`,
        isHealthy: false,
      };
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 max-w-5xl">
      {/* SECTION 1: PROMINENT CONNECT METATRADER 5 BANNER */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] dark:bg-gradient-to-br dark:from-[#181A21] dark:via-[#12141A] dark:to-[#161820] p-6 sm:p-7 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#EF233C]/10 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EF233C]/12 text-[#EF233C] border border-[#EF233C]/25 shadow-inner">
              <Cable className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-[#DFE5EB]">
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
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <a
              href="/TradeJournalConnector.mq5"
              download="TradeJournalConnector.mq5"
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#EF233C] hover:bg-[#D90429] text-white font-semibold text-xs sm:text-sm transition-all shadow-[0_2px_12px_rgba(239,35,60,0.32)]"
            >
              <Download className="h-4 w-4" />
              <span>{t('connections.downloadEa')}</span>
            </a>
            <span className="text-[11px] font-mono text-[#98A1AD]">
              {t('connections.sourceFile')} <strong className="text-[#DFE5EB]">TradeJournalConnector.mq5</strong> (v3.52 · ~31 KB)
            </span>
          </div>
        </div>

        {/* Cloud Ingestion Environment Diagnostics */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#252833] font-mono text-xs">
          <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <span className="text-[10px] text-[#6C7482] block uppercase">{isFa ? 'پروتکل اتصال' : 'Sync Protocol'}</span>
            <span className="text-[#C8D0DA] font-semibold truncate block">
              {isFa ? 'اتصال مستقیم EA (رمزنگاری TLS)' : 'Direct EA Protocol'}
            </span>
          </div>
          <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <span className="text-[10px] text-[#6C7482] block uppercase">{t('connections.environmentState')}</span>
            <span className={isConfigured ? 'text-emerald-400 font-semibold' : 'text-amber-500 dark:text-amber-400 font-semibold'}>
              {isConfigured ? 'Supabase Project Active' : 'Local Demo Fallback'}
            </span>
          </div>
          <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <span className="text-[10px] text-[#6C7482] block uppercase">{t('connections.activeTerminalsCount')}</span>
            <span className="text-[#DFE5EB] font-semibold">{t('connections.registeredCount', { count: connections.length })}</span>
          </div>
          <div className="p-3 rounded-xl border border-[#252833] bg-[#0D0E12]">
            <span className="text-[10px] text-[#6C7482] block uppercase">{t('connections.accountSession')}</span>
            <span className="text-[#C8D0DA] truncate block">
              {currentUser ? currentUser.email : 'Local Demo Session'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 3: REGISTERED MT5 TERMINALS & TOKENS */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252833] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#DFE5EB] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#EF233C]" />
              {t('connections.activeTerminals')}
            </h3>
            <p className="text-xs text-[#98A1AD] mt-0.5">
              {t('connections.tokenModalSubtitle')}
            </p>
          </div>
          <button
            onClick={() => {
              if (!currentUser && isConfigured && onOpenAuthModal) {
                onOpenAuthModal();
              } else {
                setIsAddConnectionOpen(true);
              }
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg transition-colors shadow-[0_2px_10px_rgba(239,35,60,0.28)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('connections.registerTerminal')}</span>
          </button>
        </div>

        {/* Connections List */}
        {connections.length === 0 ? (
          <div className="p-8 text-center text-[#6C7482] rounded-xl border border-dashed border-[#2D313E] space-y-2">
            <Unplug className="h-8 w-8 mx-auto text-[#6C7482]" />
            <p className="text-xs text-[#C8D0DA] font-medium">{t('connections.noConnections')}</p>
            <p className="text-[11px] text-[#6C7482] max-w-md mx-auto">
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
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-[#252833] bg-[#0D0E12]"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-xs text-[#DFE5EB]">
                        {conn.accountLabel}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${health.badgeClass}`}
                      >
                        {health.isHealthy ? t('connections.statusActive') : t('connections.statusOffline')}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#98A1AD] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{t('connections.brokerServer')}: {conn.brokerServer || 'Auto'}</span>
                      {conn.mt5AccountNumber && <span>· Account #{conn.mt5AccountNumber}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setDeletingConnectionId(conn.id)}
                      className="p-1.5 rounded-lg border border-[#252833] bg-[#181A21] text-[#98A1AD] hover:text-rose-400 hover:border-rose-500/30 transition-colors cursor-pointer"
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

      {/* SECTION 4: COMPLETE 12-STEP INSTALLATION GUIDE */}
      <div className="tj-card rounded-2xl border border-[#252833] bg-[#161820] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#DFE5EB] flex items-center gap-2">
            <FileCode className="h-4 w-4 text-[#EF233C]" />
            {t('connections.eaGuideTitle')}
          </h3>
          <span className="text-[10px] font-mono text-[#98A1AD]">{t('connections.metaEditorRequired')}</span>
        </div>
        <p className="text-xs text-[#98A1AD]">
          {t('connections.desc')}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            {
              step: 1,
              title: isFa ? 'دانلود و نصب فایل اکسپرت' : t('connections.downloadEa'),
              desc: isFa
                ? 'فایل TradeJournalConnector.mq5 را دانلود کرده، در متاتریدر ۵ در مسیر File → Open Data Folder → MQL5 → Experts قرار دهید و در MetaEditor کامپایل کنید.'
                : t('connections.setupInstructionsStep1'),
            },
            {
              step: 2,
              title: isFa ? 'ثبت ترمینال و صدور توکن اختصاصی' : t('connections.registerTerminal'),
              desc: isFa
                ? 'دکمه «ثبت ترمینال MT5 جدید» را در بالا بزنید و توکن امن صادرشده را کپی کنید. (آدرس سرور مستقیماً درون اکسپرت تعبیه شده و نیازی به وارد کردن هیچ آدرسی ندارید).'
                : t('connections.setupInstructionsStep2'),
            },
            {
              step: 3,
              title: isFa ? 'اجرای اکسپرت و درج توکن' : t('connections.eaGuideTitle'),
              desc: isFa
                ? 'اکسپرت را روی هر چارت دلخواهی در MT5 اجرا کنید، گزینه Allow Algo Trading را روشن کنید و توکن اختصاصی خود را در فیلد InpIngestToken قرار دهید.'
                : t('connections.setupInstructionsStep3'),
            },
            {
              step: 4,
              title: isFa ? 'همگام‌سازی لحظه‌ای و خودکار' : t('connections.testConnection'),
              desc: isFa
                ? 'اتصال برقرار است؛ تمام ورودها، حد سود و ضرر، خروج‌ها و اسکرین‌شات‌های چارت به صورت خودکار و امن به ژورنال منتقل می‌شوند.'
                : t('connections.setupInstructionsStep4'),
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex items-start gap-3 p-3 rounded-xl bg-[#0D0E12] border border-[#252833]"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EF233C]/12 text-[#EF233C] font-mono font-bold text-[10px]">
                {item.step}
              </span>
              <div>
                <strong className="text-[#DFE5EB] block text-xs">{item.title}</strong>
                <p className="text-[#98A1AD] text-[11px] mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Register Connection Modal */}
      {isAddConnectionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#252833] bg-[#181A21] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-[#DFE5EB]">{t('connections.registerTerminalModalTitle')}</h3>
            <p className="text-xs text-[#98A1AD] mt-1">
              {t('connections.registerTerminalDesc')}
            </p>

            {createError && (
              <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateConnection} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-[#C8D0DA] mb-1 font-medium">
                  {t('connections.accountLabelField')} <span className="text-[#EF233C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newAccountLabel}
                  onChange={(e) => setNewAccountLabel(e.target.value)}
                  placeholder={t('connections.accountLabelPlaceholder')}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[#C8D0DA] mb-1 font-medium">
                  {t('connections.brokerServerField')}
                </label>
                <input
                  type="text"
                  value={newBrokerServer}
                  onChange={(e) => setNewBrokerServer(e.target.value)}
                  placeholder={t('connections.brokerServerPlaceholder')}
                  className="w-full rounded-lg border border-[#2D313E] bg-[#0D0E12] px-3 py-2 text-[#DFE5EB] focus:border-[#EF233C] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddConnectionOpen(false)}
                  className="px-4 py-2 text-xs text-[#98A1AD] hover:text-[#DFE5EB] rounded-lg border border-[#252833] bg-[#20232C] cursor-pointer"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#EF233C] hover:bg-[#D90429] rounded-lg shadow-sm cursor-pointer"
                >
                  {t('connections.registerButton')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Secret Token Reveal Dialog (shown once upon creation) */}
      {revealedToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#EF233C]/40 bg-[#181A21] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2.5 text-[#EF233C]">
              <CheckCircle2 className="h-5 w-5" />
              <h3 className="text-base font-bold text-[#DFE5EB]">
                {t('connections.tokenModalTitle')}
              </h3>
            </div>
            <p className="text-xs text-[#98A1AD] leading-relaxed">
              {t('connections.tokenModalSubtitle')}
            </p>

            <div className="p-3 rounded-lg bg-[#0D0E12] border border-[#252833] flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-[#DFE5EB] select-all break-all">
                {revealedToken}
              </span>
              <button
                onClick={() => copyToClipboard(revealedToken)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EF233C] hover:bg-[#D90429] text-white text-xs font-semibold shrink-0 transition-colors shadow-sm cursor-pointer"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedToken ? t('common.copied') : t('common.copy')}</span>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setRevealedToken(null)}
                className="px-5 py-2 text-xs font-semibold text-[#DFE5EB] bg-[#20232C] hover:bg-[#252833] rounded-lg border border-[#2D313E] transition-colors cursor-pointer"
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
        onConfirm={handleDeleteConnection}
        onCancel={() => setDeletingConnectionId(null)}
      />
    </div>
  );
};
