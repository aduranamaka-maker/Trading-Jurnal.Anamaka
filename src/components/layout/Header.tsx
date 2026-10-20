import React from 'react';
import {
  Menu,
  Sun,
  Moon,
  Database,
  Unplug,
  User,
  Plus,
} from 'lucide-react';
import { Journal, UserSettings } from '../../types';
import { NavPage } from './Sidebar';

interface HeaderProps {
  currentPage: NavPage;
  journals: Journal[];
  selectedJournalId: string;
  onSelectJournal: (id: string) => void;
  onOpenNewTrade: () => void;
  onToggleMobileMenu: () => void;
  settings: UserSettings;
  onToggleTheme: () => void;
  currentUser?: any | null;
  isCloudConfigured?: boolean;
  onOpenAuthModal?: () => void;
  onSignOut?: () => void;
}

const pageTitles: Record<NavPage, { title: string; subtitle: string }> = {
  overview: {
    title: 'Performance Overview',
    subtitle: 'High-level trading analytics, equity curve, and win rate diagnostics',
  },
  journals: {
    title: 'Trading Journals',
    subtitle: 'Organize trades across accounts, prop firms, and distinct strategies',
  },
  trades: {
    title: 'Trade Log & Records',
    subtitle: 'Filter, inspect, and review individual trade executions',
  },
  analytics: {
    title: 'Detailed Analytics',
    subtitle: 'In-depth performance by symbol, strategy, day of week, and distribution',
  },
  calendar: {
    title: 'Trading Calendar',
    subtitle: 'Daily P&L matrix, frequency analysis, and session reviews',
  },
  connections: {
    title: 'Terminal Connections',
    subtitle: 'MetaTrader 5 (MT5) Expert Advisor setup and sync protocol',
  },
  settings: {
    title: 'Settings & Data',
    subtitle: 'Trader profile, display preferences, and cloud data management',
  },
};

export const Header: React.FC<HeaderProps> = ({
  currentPage,
  journals,
  selectedJournalId,
  onSelectJournal,
  onOpenNewTrade,
  onToggleMobileMenu,
  settings,
  onToggleTheme,
  currentUser,
  isCloudConfigured = false,
  onOpenAuthModal,
  onSignOut,
}) => {
  const meta = pageTitles[currentPage] || { title: 'TradeJournal', subtitle: '' };

  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-slate-800 bg-[#0B0F17]/90 px-4 md:px-8 backdrop-blur-md">
      {/* Left: Mobile hamburger & Page Title */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base md:text-lg font-bold text-slate-100 tracking-tight">
            {meta.title}
          </h1>
          <p className="hidden md:block text-xs text-slate-400">
            {meta.subtitle}
          </p>
        </div>
      </div>

      {/* Right Zone: Status Indicators + Journal Filter + Quick Actions */}
      <div className="flex items-center gap-3 md:gap-4">
        {/* MT5 Status Indicator */}
        <div
          title="MetaTrader 5 terminal connector is not connected in this prototype stage."
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] text-slate-400"
        >
          <Unplug className="h-3.5 w-3.5 text-amber-500" />
          <span className="font-medium text-slate-300">MT5:</span>
          <span className="text-amber-400 font-mono">Not Connected</span>
        </div>

        {/* Cloud Persistence / Demo Indicator */}
        {currentUser ? (
          <div
            title={`Connected to Supabase PostgreSQL as ${currentUser.email}`}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-400"
          >
            <Database className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono hidden sm:inline">Cloud Synced</span>
            <span className="font-mono sm:hidden">Cloud</span>
          </div>
        ) : (
          <button
            onClick={onOpenAuthModal}
            title={
              isCloudConfigured
                ? 'Click to sign in to your Supabase cloud account'
                : 'Running in local prototype mode with browser storage. Click to view cloud configuration.'
            }
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 hover:border-slate-700 text-[11px] text-slate-400 transition-colors cursor-pointer"
          >
            <Database className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-cyan-300 font-mono">Demo Mode</span>
            {isCloudConfigured && (
              <span className="text-[10px] text-emerald-400 font-medium underline ml-1">
                (Sign In)
              </span>
            )}
          </button>
        )}

        {/* Active Journal Filter Selector */}
        <div className="hidden md:flex items-center gap-2">
          <select
            value={selectedJournalId}
            onChange={(e) => onSelectJournal(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          >
            <option value="all">All Journals ({journals.length})</option>
            {journals.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Log Trade Button */}
        <button
          onClick={onOpenNewTrade}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-xs"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Log Trade</span>
        </button>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          title={`Switch to ${settings.theme === 'dark' ? 'Light' : 'Dark'} mode`}
          className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors"
        >
          {settings.theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* User profile avatar badge or Sign In / Out */}
        <div className="flex items-center gap-2 pl-1 border-l border-slate-800">
          <button
            onClick={currentUser ? onSignOut : onOpenAuthModal}
            title={currentUser ? `Signed in as ${currentUser.email}. Click to Sign Out.` : 'Sign in to Cloud'}
            className="flex items-center gap-2 text-left group"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-300 font-mono text-xs border border-slate-700 group-hover:border-emerald-500 transition-colors">
              {settings.traderName ? settings.traderName.charAt(0) : <User className="h-3.5 w-3.5" />}
            </div>
            <div className="hidden xl:flex flex-col text-[11px]">
              <span className="font-medium text-slate-200 truncate max-w-[100px]">
                {currentUser?.email?.split('@')[0] || settings.traderName.split(' ')[0]}
              </span>
              <span className="text-[10px] text-slate-500 group-hover:text-emerald-400 transition-colors">
                {currentUser ? 'Sign out' : 'Cloud Login'}
              </span>
            </div>
          </button>
        </div>
      </div>
    </header>
  );
};
