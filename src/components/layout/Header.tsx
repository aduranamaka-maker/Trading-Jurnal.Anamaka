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
    subtitle: 'Trader profile, display preferences, and local data management',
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

        {/* Demo Mode Indicator */}
        <div
          title="Running in local prototype mode with browser storage. No real broker or remote backend."
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-900 border border-slate-800 text-[11px] text-slate-400"
        >
          <Database className="h-3.5 w-3.5 text-cyan-400" />
          <span className="text-cyan-300 font-mono">Demo Mode</span>
        </div>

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

        {/* User profile avatar badge */}
        <div className="flex items-center gap-2 pl-1 border-l border-slate-800">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-800 text-slate-300 font-mono text-xs border border-slate-700">
            {settings.traderName ? settings.traderName.charAt(0) : <User className="h-3.5 w-3.5" />}
          </div>
          <span className="hidden xl:inline text-xs font-medium text-slate-300">
            {settings.traderName.split(' ')[0]}
          </span>
        </div>
      </div>
    </header>
  );
};
