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
  ExternalLink,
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

  // Revoke state
  const [revokingConnectionId, setRevokingConnectionId] = useState<string | null>(null);

  const ingestEndpointUrl = isConfigured && import.meta.env.VITE_SUPABASE_URL
    ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mt5-ingest`
    : 'https://your-project.supabase.co/functions/v1/mt5-ingest';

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
        // Generate initial ingest token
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

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-150 max-w-5xl">
      {/* Top Banner: Status Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Unplug className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-100">
                  MetaTrader 5 (MT5) Desktop Connector
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  Status: Not Connected
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {isConfigured && currentUser
                  ? `Authenticated as ${currentUser.email} · Supabase Cloud Ingestion Active`
                  : 'Stage 2 Ingestion Protocol · Running in Local Demo Mode'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!currentUser && isConfigured && onOpenAuthModal && (
              <button
                onClick={onOpenAuthModal}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors"
              >
                Sign In to Cloud
              </button>
            )}
            <span className="text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
              Environment:{' '}
              <strong className={isConfigured ? 'text-emerald-400' : 'text-cyan-400'}>
                {isConfigured ? 'Supabase Configured' : 'Demo Prototype'}
              </strong>
            </span>
          </div>
        </div>

        {/* Sync Telemetry Diagnostics strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80 font-mono text-xs">
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Active Terminals</span>
            <span className="text-slate-300 font-semibold">{connections.length} registered</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Last Heartbeat</span>
            <span className="text-slate-500">
              {connections[0]?.lastHeartbeatAt
                ? new Date(connections[0].lastHeartbeatAt).toLocaleTimeString()
                : 'Awaiting first event'}
            </span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Ingestion Queue</span>
            <span className="text-slate-300 font-semibold">Durable Local Queue</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Ingest Endpoint</span>
            <span className="text-emerald-400">HTTPS Ready</span>
          </div>
        </div>
      </div>

      {/* Connection Management & Token Provisioning */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-400" />
              Registered MT5 Terminals & Ingest Credentials
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Each terminal uses a dedicated hashed token. Tokens are never stored in plaintext on the server.
            </p>
          </div>
          <button
            onClick={() => setIsAddConnectionOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Register MT5 Terminal</span>
          </button>
        </div>

        {/* Connections List */}
        {connections.length === 0 ? (
          <div className="p-6 text-center text-slate-500 rounded-xl border border-dashed border-slate-800">
            <Unplug className="h-8 w-8 mx-auto mb-2 text-slate-600" />
            <p className="text-xs text-slate-400">No MT5 desktop connections registered yet.</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Click "Register MT5 Terminal" to generate an ingest token for your EA.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => (
              <div
                key={conn.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-800 bg-slate-950/70"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-xs text-slate-200">
                      {conn.accountLabel}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                        conn.status === 'CONNECTED'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                      }`}
                    >
                      {conn.status}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400 space-x-2">
                    <span>Server: {conn.brokerServer || 'Auto-detecting'}</span>
                    {conn.mt5AccountNumber && <span>· Account #{conn.mt5AccountNumber}</span>}
                    <span>· Created: {new Date(conn.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-slate-500">
                    {conn.lastSyncAt ? `Last Sync: ${new Date(conn.lastSyncAt).toLocaleTimeString()}` : 'No events yet'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Target Ingest WebRequest Endpoint Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Terminal className="h-4 w-4 text-cyan-400" />
          MT5 Terminal WebRequest Configuration
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          In your MetaTrader 5 desktop terminal, open <strong className="text-slate-200">Tools → Options → Expert Advisors</strong>, check <strong className="text-slate-200">Allow WebRequest for listed URL</strong>, and add this exact HTTPS URL:
        </p>

        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={ingestEndpointUrl}
            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-300 focus:outline-none"
          />
          <button
            onClick={() => copyToClipboard(ingestEndpointUrl, false)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-xs shrink-0"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
          </button>
        </div>
      </div>

      {/* Step-by-Step Installation Guide for MQL5 EA */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <FileCode className="h-4 w-4 text-purple-400" />
          MQL5 Expert Advisor Installation Steps
        </h3>

        <div className="space-y-3 text-xs text-slate-300">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 font-mono font-bold text-[10px]">
              1
            </span>
            <div>
              <strong className="text-slate-100">Locate Source File:</strong>
              <p className="text-slate-400 mt-0.5">
                Copy <code className="text-emerald-300 bg-slate-900 px-1 py-0.5 rounded">mt5/TradeJournalConnector.mq5</code> from this project into your MT5 terminal directory: <code className="text-slate-400 bg-slate-900 px-1 py-0.5 rounded">MQL5\Experts\</code>.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-400 font-mono font-bold text-[10px]">
              2
            </span>
            <div>
              <strong className="text-slate-100">Compile in MetaEditor:</strong>
              <p className="text-slate-400 mt-0.5">
                Open MetaEditor (press F4 in MT5), open <code className="text-slate-300">TradeJournalConnector.mq5</code>, and click <strong className="text-slate-200">Compile (F7)</strong>. Verify 0 errors.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-400 font-mono font-bold text-[10px]">
              3
            </span>
            <div>
              <strong className="text-slate-100">Attach to Chart & Enter Parameters:</strong>
              <p className="text-slate-400 mt-0.5">
                Drag the EA onto any chart. In the Inputs tab, paste your <code className="text-slate-300">InpIngestToken</code> and confirm the <code className="text-slate-300">InpApiEndpoint</code> matches the URL above.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/60 border border-slate-800">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-500/10 text-purple-400 font-mono font-bold text-[10px]">
              4
            </span>
            <div>
              <strong className="text-slate-100">Durable Offline Queue:</strong>
              <p className="text-slate-400 mt-0.5">
                The EA persists events to <code className="text-slate-300">MQL5\Files\TradeJournal_EventQueue.txt</code> until the server acknowledges them with an HTTP 200 receipt, preventing lost trades.
              </p>
            </div>
          </div>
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
              Copy this token now and paste it into the <code className="text-emerald-300">InpIngestToken</code> parameter of your MT5 EA. For security, only the SHA-256 hash is stored and this plaintext token will not be displayed again.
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
    </div>
  );
};
