/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  tradeRepository,
  localTradeRepository,
  setActiveRepository,
  importLocalDataToCloud,
} from './services/tradeRepository';
import { SupabaseTradeRepository } from './services/supabaseTradeRepository';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { Journal, Trade, UserSettings } from './types';
import { Sidebar, NavPage } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { OverviewPage } from './pages/OverviewPage';
import { JournalsPage } from './pages/JournalsPage';
import { TradesPage } from './pages/TradesPage';
import { TradeDetailPage } from './pages/TradeDetailPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CalendarPage } from './pages/CalendarPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TradeFormModal } from './components/trades/TradeFormModal';
import { JournalFormModal } from './components/journals/JournalFormModal';
import { ReplayModal } from './components/replay/ReplayModal';
import { AuthModal } from './components/auth/AuthModal';
import { SEED_USER_SETTINGS } from './services/seedData';

export default function App() {
  const [currentPage, setCurrentPage] = useState<NavPage>('overview');
  const [journals, setJournals] = useState<Journal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [settings, setSettings] = useState<UserSettings>(SEED_USER_SETTINGS);
  const [selectedJournalId, setSelectedJournalId] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Authentication & Cloud Sync state
  const isCloudConfigured = isSupabaseConfigured();
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Modals and detail states
  const [inspectingTrade, setInspectingTrade] = useState<Trade | null>(null);
  const [replayTrade, setReplayTrade] = useState<Trade | null>(null);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);

  // Setup repository based on active authentication
  const setupRepositoryForUser = useCallback((user: any | null) => {
    if (user && supabase) {
      const cloudRepo = new SupabaseTradeRepository(supabase);
      setActiveRepository(cloudRepo);
    } else {
      setActiveRepository(localTradeRepository);
    }
  }, []);

  // Load repository data
  const loadData = useCallback(async () => {
    try {
      const [loadedJournals, loadedTrades, loadedSettings] = await Promise.all([
        tradeRepository.getJournals(),
        tradeRepository.getTrades(),
        tradeRepository.getUserSettings(),
      ]);
      setJournals(loadedJournals);
      setTrades(loadedTrades);
      setSettings(loadedSettings);

      // Apply theme to document
      if (loadedSettings.theme === 'light') {
        document.documentElement.classList.remove('dark');
        document.documentElement.classList.add('light');
      } else {
        document.documentElement.classList.remove('light');
        document.documentElement.classList.add('dark');
      }
    } catch (e) {
      console.error('Failed to load TradeJournal repository data', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initialize auth listener
  useEffect(() => {
    if (supabase) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        const user = session?.user ?? null;
        setCurrentUser(user);
        setupRepositoryForUser(user);
        loadData();
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        (_event, session) => {
          const user = session?.user ?? null;
          setCurrentUser(user);
          setupRepositoryForUser(user);
          loadData();
        }
      );

      return () => {
        subscription.unsubscribe();
      };
    } else {
      setupRepositoryForUser(null);
      loadData();
    }
  }, [setupRepositoryForUser, loadData]);

  // Sign out handler
  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setCurrentUser(null);
      setupRepositoryForUser(null);
      await loadData();
    }
  };

  // Import local data into cloud account
  const handleImportLocalToCloud = async (): Promise<{
    importedJournals: number;
    importedTrades: number;
  }> => {
    if (!supabase || !currentUser) {
      throw new Error('You must be signed in to import data to your cloud account.');
    }
    const cloudRepo = new SupabaseTradeRepository(supabase);
    const result = await importLocalDataToCloud(cloudRepo);
    await loadData();
    return result;
  };

  // Theme toggle
  const handleToggleTheme = async () => {
    const newTheme = settings.theme === 'dark' ? 'light' : 'dark';
    const updated = await tradeRepository.updateUserSettings({ theme: newTheme });
    setSettings(updated);

    if (newTheme === 'light') {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
    }
  };

  // Trade actions
  const handleSaveTrade = async (tradeData: Partial<Trade>) => {
    if (editingTrade) {
      const updated = await tradeRepository.updateTrade(editingTrade.id, tradeData);
      setEditingTrade(null);
      if (inspectingTrade?.id === updated.id) {
        setInspectingTrade(updated);
      }
    } else {
      const journalId = tradeData.journalId || journals[0]?.id || 'journal-apex-100k';
      await tradeRepository.createTrade({
        journalId,
        symbol: tradeData.symbol || 'EURUSD',
        direction: tradeData.direction || 'LONG',
        status: tradeData.status || 'CLOSED',
        entryTime: tradeData.entryTime || new Date().toISOString(),
        exitTime: tradeData.exitTime,
        entryPrice: tradeData.entryPrice || 1.0,
        exitPrice: tradeData.exitPrice,
        volume: tradeData.volume || 1.0,
        stopLoss: tradeData.stopLoss,
        takeProfit: tradeData.takeProfit,
        commission: tradeData.commission || 0,
        swap: tradeData.swap || 0,
        grossPnl: tradeData.grossPnl || 0,
        netPnl: tradeData.netPnl || 0,
        rMultiple: tradeData.rMultiple,
        source: 'MANUAL',
        events: tradeData.events || [],
        screenshots: tradeData.screenshots || [],
        review: tradeData.review || {
          isComplete: false,
          strategy: 'Uncategorized',
          entryRationale: '',
          marketConditions: 'Trending Bullish',
          emotionalState: ['Disciplined'],
          ruleAdherence: 'Strictly Followed',
          mistakes: '',
          lessonsLearned: '',
          followUpNotes: '',
        },
      });
    }
    await loadData();
  };

  const handleDeleteTrade = async (id: string) => {
    await tradeRepository.deleteTrade(id);
    if (inspectingTrade?.id === id) {
      setInspectingTrade(null);
    }
    await loadData();
  };

  const handleSaveReview = async (tradeId: string, updates: Partial<Trade>) => {
    const updated = await tradeRepository.updateTrade(tradeId, updates);
    setInspectingTrade(updated);
    await loadData();
  };

  // Journal actions
  const handleCreateJournal = async (
    data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    await tradeRepository.createJournal(data);
    await loadData();
  };

  const handleUpdateJournal = async (id: string, updates: Partial<Journal>) => {
    await tradeRepository.updateJournal(id, updates);
    await loadData();
  };

  const handleDeleteJournal = async (id: string) => {
    await tradeRepository.deleteJournal(id);
    if (selectedJournalId === id) {
      setSelectedJournalId('all');
    }
    await loadData();
  };

  // Data management actions
  const handleExportJSON = () => {
    const dataStr = tradeRepository.exportDataAsJSON();
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tradejournal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    const csvStr = tradeRepository.exportTradesAsCSV();
    const blob = new Blob([csvStr], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tradejournal-trades-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleResetSeedData = async () => {
    await tradeRepository.resetToSeedData();
    setInspectingTrade(null);
    await loadData();
  };

  const handleClearAllData = async () => {
    await tradeRepository.clearAllData();
    setInspectingTrade(null);
    await loadData();
  };

  const handleOpenTradeDetail = (trade: Trade) => {
    setInspectingTrade(trade);
  };

  const getActiveJournalName = (jId: string) => {
    return journals.find((j) => j.id === jId)?.name || 'Default Journal';
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0B0F17] text-slate-100">
      {/* Sidebar Navigation */}
      <Sidebar
        currentPage={currentPage}
        onNavigate={(p) => {
          setCurrentPage(p);
          setInspectingTrade(null);
        }}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <Header
          currentPage={currentPage}
          journals={journals}
          selectedJournalId={selectedJournalId}
          onSelectJournal={setSelectedJournalId}
          onOpenNewTrade={() => {
            setEditingTrade(null);
            setIsTradeModalOpen(true);
          }}
          onToggleMobileMenu={() => setMobileMenuOpen(!mobileMenuOpen)}
          settings={settings}
          onToggleTheme={handleToggleTheme}
          currentUser={currentUser}
          isCloudConfigured={isCloudConfigured}
          onOpenAuthModal={() => setIsAuthModalOpen(true)}
          onSignOut={handleSignOut}
        />

        {/* Viewport Scroll Canvas */}
        <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
          {loading ? (
            <div className="flex h-64 w-full items-center justify-center text-sm text-slate-500 font-mono">
              Loading TradeJournal workspace...
            </div>
          ) : inspectingTrade ? (
            <TradeDetailPage
              trade={inspectingTrade}
              journalName={getActiveJournalName(inspectingTrade.journalId)}
              onBack={() => setInspectingTrade(null)}
              onSaveReview={handleSaveReview}
              onOpenReplay={(t) => setReplayTrade(t)}
            />
          ) : currentPage === 'overview' ? (
            <OverviewPage
              trades={trades}
              journals={journals}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
              onOpenTrade={handleOpenTradeDetail}
              onOpenNewTrade={() => {
                setEditingTrade(null);
                setIsTradeModalOpen(true);
              }}
              onOpenNewJournal={() => setIsJournalModalOpen(true)}
              onNavigateToTrades={() => setCurrentPage('trades')}
            />
          ) : currentPage === 'journals' ? (
            <JournalsPage
              journals={journals}
              trades={trades}
              onSelectJournal={(id) => {
                setSelectedJournalId(id);
                setCurrentPage('overview');
              }}
              onCreateJournal={handleCreateJournal}
              onUpdateJournal={handleUpdateJournal}
              onDeleteJournal={handleDeleteJournal}
              onOpenTrade={handleOpenTradeDetail}
              onOpenReplay={(t) => setReplayTrade(t)}
            />
          ) : currentPage === 'trades' ? (
            <TradesPage
              trades={trades}
              journals={journals}
              onOpenTrade={handleOpenTradeDetail}
              onOpenNewTrade={() => {
                setEditingTrade(null);
                setIsTradeModalOpen(true);
              }}
              onEditTrade={(t) => {
                setEditingTrade(t);
                setIsTradeModalOpen(true);
              }}
              onDeleteTrade={handleDeleteTrade}
              onOpenReplay={(t) => setReplayTrade(t)}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
            />
          ) : currentPage === 'analytics' ? (
            <AnalyticsPage
              trades={trades}
              journals={journals}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
            />
          ) : currentPage === 'calendar' ? (
            <CalendarPage
              trades={trades}
              journals={journals}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
              onOpenTrade={handleOpenTradeDetail}
            />
          ) : currentPage === 'connections' ? (
            <ConnectionsPage
              onOpenAuthModal={() => setIsAuthModalOpen(true)}
            />
          ) : (
            <SettingsPage
              settings={settings}
              onUpdateSettings={async (updates) => {
                const updated = await tradeRepository.updateUserSettings(updates);
                setSettings(updated);
              }}
              onExportJSON={handleExportJSON}
              onExportCSV={handleExportCSV}
              onResetSeedData={handleResetSeedData}
              onClearAllData={handleClearAllData}
              currentUser={currentUser}
              isCloudConfigured={isCloudConfigured}
              onImportLocalToCloud={handleImportLocalToCloud}
            />
          )}
        </main>
      </div>

      {/* Trade Modal (Manual Log / Edit) */}
      <TradeFormModal
        isOpen={isTradeModalOpen}
        onClose={() => {
          setIsTradeModalOpen(false);
          setEditingTrade(null);
        }}
        onSave={handleSaveTrade}
        journals={journals}
        editingTrade={editingTrade}
        strategies={settings.strategies}
      />

      {/* Journal Modal (Create) */}
      <JournalFormModal
        isOpen={isJournalModalOpen}
        onClose={() => setIsJournalModalOpen(false)}
        onSave={handleCreateJournal}
      />

      {/* Interactive Candle Replay Engine Modal */}
      <ReplayModal
        isOpen={!!replayTrade}
        trade={replayTrade}
        userId={currentUser?.id || 'demo_local'}
        onClose={() => setReplayTrade(null)}
      />

      {/* Supabase Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={loadData}
      />
    </div>
  );
}
