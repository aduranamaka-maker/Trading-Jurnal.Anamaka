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

interface ConnectionsPageProps {
  onOpenAuthModal?: () => void;
}

export const ConnectionsPage: React.FC<ConnectionsPageProps> = ({
  onOpenAuthModal,
}) => {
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
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Revoke / delete state
  const [deletingConnectionId, setDeletingConnectionId] = useState<string | null>(null);

  // The live Supabase edge function ingestion endpoint
  const configuredBaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://zodviluhritleedbqmmw.supabase.co';
  const ingestEndpointUrl = `${configuredBaseUrl}/functions/v1/mt5-ingest`;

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
        // Generate initial ingest token (SHA-256 hashed on server)
        const { plaintextToken } = await repo.generateMt5Token(connection.id, `${newAccountLabel} EA Token`);
        setRevealedToken(plaintextToken);
        setIsAddConnectionOpen(false);
        setNewAccountLabel('');
        setNewBrokerServer('');
        await loadConnections(currentUser.id);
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

  const copyToClipboard = (text: string, isToken: boolean) => {
    navigator.clipboard?.writeText(text);
    if (isToken) {
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } else {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  /**
   * Genuine Health State Evaluator:
   * Requires actual recent heartbeat within 5 minutes. Never marks as healthy purely from record presence.
   */
  const getConnectionHealth = (conn: MT5ConnectionRecord) => {
    if (!conn.lastHeartbeatAt && !conn.lastSyncAt) {
      return {
        label: 'Awaiting First Sync',
        badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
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
        badgeClass: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
        detail: `Last heartbeat ${Math.round(ageMinutes)}m ago`,
        isHealthy: false,
      };
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 max-w-5xl">
      {/* SECTION 1: PROMINENT CONNECT METATRADER 5 BANNER */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900/90 via-[#0B0F17] to-slate-900/70 p-6 sm:p-7 relative overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-5 relative z-10">
          <div className="flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-inner">
              <Cable className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-slate-100">
                  Connect MetaTrader 5 (MT5) Desktop
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Stage 3 Real Ingestion Protocol
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 max-w-2xl leading-relaxed">
                Stream live trade transactions, chart screenshots, and M1/M5/M15 historical candle datasets directly from your MT5 terminal using the custom MQL5 Expert Advisor. Zero lookahead bias, durable offline event queue, and encrypted per-terminal tokens.
              </p>
            </div>
          </div>

          {/* Download EA Action Button */}
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <a
              href="/TradeJournalConnector.mq5"
              download="TradeJournalConnector.mq5"
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm transition-all shadow-lg hover:shadow-emerald-900/30"
            >
              <Download className="h-4 w-4" />
              <span>Download MT5 Expert Advisor</span>
            </a>
            <span className="text-[11px] font-mono text-slate-400">
              Source file: <strong className="text-slate-200">TradeJournalConnector.mq5</strong> (v3.00 · ~23 KB)
            </span>
          </div>
        </div>

        {/* Cloud Ingestion Environment Diagnostics */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80 font-mono text-xs">
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Ingestion Target</span>
            <span className="text-slate-300 font-semibold truncate block">
              {configuredBaseUrl.replace('https://', '')}
            </span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Environment State</span>
            <span className={isConfigured ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
              {isConfigured ? 'Supabase Project Active' : 'Local Demo Fallback'}
            </span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Active Terminals</span>
            <span className="text-slate-200 font-semibold">{connections.length} registered</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Account Session</span>
            <span className="text-slate-300 truncate block">
              {currentUser ? currentUser.email : 'Local Demo Session'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 2: WEB REQUEST CONFIGURATION */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Terminal className="h-4 w-4 text-cyan-400" />
            MetaTrader 5 WebRequest Permission URL
          </h3>
          <span className="text-[11px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
            Required for HTTPS HTTP WebRequest
          </span>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          MT5 requires you to whitelist the exact HTTPS endpoint before any EA can make external HTTP requests. In MetaTrader 5, open <strong className="text-slate-200">Tools → Options → Expert Advisors</strong>, check <strong className="text-slate-200">"Allow WebRequest for listed URL"</strong>, and add this exact URL:
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={ingestEndpointUrl}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-400 focus:outline-none"
          />
          <button
            onClick={() => copyToClipboard(ingestEndpointUrl, false)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-xs font-semibold shrink-0"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedUrl ? 'Copied!' : 'Copy URL'}</span>
          </button>
        </div>
      </div>

      {/* SECTION 3: REGISTERED MT5 TERMINALS & TOKENS */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              Registered MT5 Terminals & Ingest Credentials
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Unique per-connection SHA-256 hashed credentials. Never share your secret ingest token.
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
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Register MT5 Terminal</span>
          </button>
        </div>

        {/* Connections List */}
        {connections.length === 0 ? (
          <div className="p-8 text-center text-slate-500 rounded-xl border border-dashed border-slate-800 space-y-2">
            <Unplug className="h-8 w-8 mx-auto text-slate-600" />
            <p className="text-xs text-slate-300 font-medium">No MT5 desktop connections registered yet.</p>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Click "Register MT5 Terminal" above to generate a unique ingest token, then configure it in your MT5 Expert Advisor.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => {
              const health = getConnectionHealth(conn);
              return (
                <div
                  key={conn.id}
                  className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border border-slate-800 bg-slate-950/70"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-xs text-slate-200">
                        {conn.accountLabel}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${health.badgeClass}`}
                      >
                        {health.label}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>Server: {conn.brokerServer || 'Auto-detecting'}</span>
                      {conn.mt5AccountNumber && <span>· Account #{conn.mt5AccountNumber}</span>}
                      <span>· {health.detail}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setDeletingConnectionId(conn.id)}
                      className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 transition-colors"
                      title="Revoke and delete connection"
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
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <FileCode className="h-4 w-4 text-purple-400" />
            Complete MT5 Expert Advisor Setup Guide (12 Steps)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">MetaEditor Compiler Required</span>
        </div>
        <p className="text-xs text-slate-400">
          Follow these sequential steps to install the MQL5 Expert Advisor into your MetaTrader 5 terminal:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { step: 1, title: 'Download the EA source', desc: 'Click "Download MT5 Expert Advisor" to get TradeJournalConnector.mq5' },
            { step: 2, title: 'Open MetaTrader 5', desc: 'Launch your MT5 desktop terminal on Windows or VPS.' },
            { step: 3, title: 'Open Data Folder', desc: 'In MT5 top menu, click File > Open Data Folder.' },
            { step: 4, title: 'Open Experts Directory', desc: 'Navigate inside the opened folder to MQL5 > Experts.' },
            { step: 5, title: 'Copy the EA Source File', desc: 'Paste TradeJournalConnector.mq5 into the MQL5\\Experts folder.' },
            { step: 6, title: 'Compile in MetaEditor', desc: 'Press F4 to open MetaEditor, open the file, and press F7 (Compile). Verify 0 errors.' },
            { step: 7, title: 'Refresh Navigator in MT5', desc: 'Return to MT5, right-click Navigator > Expert Advisors, and select Refresh.' },
            { step: 8, title: 'Attach EA to Chart', desc: 'Drag TradeJournalConnector onto any active chart window.' },
            { step: 9, title: 'Enable Algo Trading', desc: 'Click the "Algo Trading" button on the MT5 top toolbar to green/active.' },
            { step: 10, title: 'Allow WebRequest URL', desc: 'In Tools > Options > Expert Advisors, check Allow WebRequest and add the HTTPS URL above.' },
            { step: 11, title: 'Configure EA Inputs', desc: 'Paste your secret InpIngestToken into the EA Inputs tab and confirm endpoint matches.' },
            { step: 12, title: 'Verify Connection Status', desc: 'Return to this page to see the live heartbeat and your incoming synced trades.' },
          ].map((item) => (
            <div
              key={item.step}
              className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-bold text-[10px]">
                {item.step}
              </span>
              <div>
                <strong className="text-slate-200 block text-xs">{item.title}</strong>
                <p className="text-slate-400 text-[11px] mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Register Connection Modal */}
      {isAddConnectionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0F172A] p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-100">Register MT5 Terminal Connection</h3>
            <p className="text-xs text-slate-400 mt-1">
              Create a connection record and generate a unique hashed ingest token for your terminal.
            </p>

            {createError && (
              <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <form onSubmit={handleCreateConnection} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">
                  Account Label / Nickname <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newAccountLabel}
                  onChange={(e) => setNewAccountLabel(e.target.value)}
                  placeholder="e.g. Apex 100k Main, IC Markets Raw"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">
                  Broker Server Name (Optional)
                </label>
                <input
                  type="text"
                  value={newBrokerServer}
                  onChange={(e) => setNewBrokerServer(e.target.value)}
                  placeholder="e.g. ICMarketsSC-Live02"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-200 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddConnectionOpen(false)}
                  className="px-4 py-2 text-xs text-slate-400 hover:text-white rounded-lg border border-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-sm"
                >
                  Create & Generate Token
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Secret Token Reveal Dialog (shown once upon creation) */}
      {revealedToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-emerald-500/40 bg-[#0F172A] p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2.5 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <h3 className="text-base font-bold text-slate-100">
                MT5 Ingest Token Generated
              </h3>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Copy this token now and paste it into the <code className="text-emerald-300">InpIngestToken</code> parameter of your MT5 EA. For security, only the SHA-256 hash is stored on the server and this plaintext token will not be displayed again.
            </p>

            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-between gap-2">
              <span className="font-mono text-xs text-emerald-300 select-all break-all">
                {revealedToken}
              </span>
              <button
                onClick={() => copyToClipboard(revealedToken, true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 transition-colors shadow-sm"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedToken ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setRevealedToken(null)}
                className="px-5 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
              >
                I have saved this token safely
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revocation Confirmation Dialog */}
      <ConfirmationModal
        isOpen={!!deletingConnectionId}
        title="Revoke MT5 Connection"
        message="Are you sure you want to revoke this MT5 connection? The EA will no longer be able to transmit trades with its existing token."
        confirmLabel="Revoke Connection"
        isDestructive={true}
        onConfirm={handleDeleteConnection}
        onCancel={() => setDeletingConnectionId(null)}
      />
    </div>
  );
};
