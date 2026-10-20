import React, { useState } from 'react';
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
  ExternalLink,
} from 'lucide-react';

export const ConnectionsPage: React.FC = () => {
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const mockPlannedUrl = 'https://api.tradejournal.io/v1/mt5/events';
  const mockPlannedToken = 'tj_live_ea_9f81a7b293e41029c55b';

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
                Stage 1 Foundation · Terminal connector protocol & architectural specifications
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-400">
              Environment: <strong className="text-cyan-400">Demo Prototype</strong>
            </span>
          </div>
        </div>

        {/* Sync Telemetry Diagnostics strip */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800/80 font-mono text-xs">
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">MT5 Terminal</span>
            <span className="text-slate-300 font-semibold">Disconnected</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Last Sync Event</span>
            <span className="text-slate-500">Never (Demo Mode)</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Pending Queue</span>
            <span className="text-slate-300 font-semibold">0 events</span>
          </div>
          <div className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60">
            <span className="text-[10px] text-slate-500 block uppercase">Sync Health</span>
            <span className="text-slate-500">Inactive</span>
          </div>
        </div>
      </div>

      {/* Planned Integration Architecture Diagram & Explanation */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-400" />
          Planned Integration Flow & Architecture
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          The planned architecture ensures that all broker execution telemetry, order fills, stop-loss modifications, partial exits, and chart screenshots are transmitted reliably from your MT5 terminal directly to your TradeJournal account.
        </p>

        {/* 4 Step Process Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2">
          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 space-y-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 text-xs font-mono font-bold">
              01
            </div>
            <h4 className="text-xs font-semibold text-slate-200">Install Custom EA</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Compile and attach TradeJournalSync.mq5 to any chart in your MT5 terminal.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 space-y-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-400 text-xs font-mono font-bold">
              02
            </div>
            <h4 className="text-xs font-semibold text-slate-200">Authorize Endpoint</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Add the WebRequest URL into MT5 Options → Expert Advisors and enter your API token.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 space-y-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-400 text-xs font-mono font-bold">
              03
            </div>
            <h4 className="text-xs font-semibold text-slate-200">OnTrade Capture</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              EA captures fills, SL adjustments, and takes instant clean chart screenshots.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 space-y-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-500/10 text-purple-400 text-xs font-mono font-bold">
              04
            </div>
            <h4 className="text-xs font-semibold text-slate-200">Review & Replay</h4>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Review psychology in web app; launch candle replay using MT5 cached history.
            </p>
          </div>
        </div>
      </div>

      {/* Planned Endpoint & Credentials Preview (Stage 2) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-cyan-400" />
              Terminal Configuration Credentials (Planned for Stage 2)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              These endpoint parameters will be generated once Supabase authentication is active in Stage 2.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
            Preview Mock
          </span>
        </div>

        <div className="space-y-3 font-mono text-xs">
          <div>
            <label className="block text-[11px] text-slate-400 font-sans mb-1">
              WebRequest Allowed URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={mockPlannedUrl}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-300 text-xs focus:outline-none"
              />
              <button
                onClick={() => copyToClipboard(mockPlannedUrl, false)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-xs font-sans shrink-0"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 font-sans mb-1">
              Secret EA Authorization Token
            </label>
            <div className="flex items-center gap-2">
              <input
                type="password"
                readOnly
                value={mockPlannedToken}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-slate-300 text-xs focus:outline-none"
              />
              <button
                onClick={() => copyToClipboard(mockPlannedToken, true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors text-xs font-sans shrink-0"
              >
                {copiedToken ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedToken ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Development Roadmap */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
          <Server className="h-4 w-4 text-purple-400" />
          Three-Stage Development Plan
        </h3>

        <div className="space-y-3 text-xs">
          {/* Stage 1 */}
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex items-start gap-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="font-bold text-slate-200">
                Stage 1 (Current): Complete Foundation & Prototype UX
              </span>
              <p className="text-slate-400 mt-0.5">
                Full 8-page responsive application, mathematical calculations engine, journal CRUD, trade review psychology system, calendar navigation, local persistence, and replay layout foundation.
              </p>
            </div>
          </div>

          {/* Stage 2 */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 flex items-start gap-3">
            <div className="h-4 w-4 rounded-full border border-slate-600 flex items-center justify-center text-[10px] text-slate-400 mt-0.5 shrink-0">
              2
            </div>
            <div>
              <span className="font-bold text-slate-200">
                Stage 2 (Planned): Supabase Cloud Sync & MQL5 EA Connector
              </span>
              <p className="text-slate-400 mt-0.5">
                PostgreSQL database, secure user authentication, token-authenticated REST ingestion API, automated MT5 chart screenshot uploads, and candle replay playback engine.
              </p>
            </div>
          </div>

          {/* Stage 3 */}
          <div className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/60 flex items-start gap-3">
            <div className="h-4 w-4 rounded-full border border-slate-600 flex items-center justify-center text-[10px] text-slate-400 mt-0.5 shrink-0">
              3
            </div>
            <div>
              <span className="font-bold text-slate-200">
                Stage 3 (Planned): Self-Managed Linux VPS Relay & Multi-Account Orchestration
              </span>
              <p className="text-slate-400 mt-0.5">
                Headless MT5 Linux wine runner, low-latency WebSocket live trade streaming, multi-broker aggregation, and advanced institutional export features.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
