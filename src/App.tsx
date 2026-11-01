/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  tradeRepository,
  localTradeRepository,
  setActiveRepository,
} from './services/tradeRepository';
import { SupabaseTradeRepository } from './services/supabaseTradeRepository';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import { Journal, Trade, UserSettings, AccountType } from './types';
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
import { SubscriptionPage } from './pages/SubscriptionPage';
import { AdminOrdersPage } from './pages/AdminOrdersPage';
import { subscriptionService } from './services/subscriptionService';
import { AuthPage } from './pages/AuthPage';
import { OnboardingAccountPage } from './pages/OnboardingAccountPage';
import { TradeFormModal } from './components/trades/TradeFormModal';
import { JournalFormModal } from './components/journals/JournalFormModal';
import { ReplayModal } from './components/replay/ReplayModal';
import { SEED_USER_SETTINGS } from './services/seedData';
import { applyTheme, getInitialTheme, isDarkTheme } from './utils/theme';
import { LanguageProvider, applyLanguage, getInitialLanguage, Language } from './i18n';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function App() {
  const [currentPage, setCurrentPage] = useState<NavPage>('overview');
  const [journals, setJournals] = useState<Journal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [settings, setSettings] = useState<UserSettings>(SEED_USER_SETTINGS);
  const [selectedJournalId, setSelectedJournalId] = useState<string>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Authentication & Cloud Sync state
  const isCloudConfigured = isSupabaseConfigured();
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Modals and detail states
  const [inspectingTrade, setInspectingTrade] = useState<Trade | null>(null);
  const [replayTrade, setReplayTrade] = useState<Trade | null>(null);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<Journal | null>(null);

  // Setup repository based on active authentication
  const setupRepositoryForUser = useCallback((user: any | null) => {
    if (user && supabase) {
      const cloudRepo = new SupabaseTradeRepository(supabase);
      setActiveRepository(cloudRepo);
    } else {
      setActiveRepository(localTradeRepository);
    }
  }, []);

  // Initialize theme & language on mount from persistent storage/system
  useEffect(() => {
    applyTheme(getInitialTheme());
    applyLanguage(getInitialLanguage());
  }, []);

  // Load repository data from real Supabase
  const loadData = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const [loadedJournals, loadedTrades, loadedSettings] = await Promise.all([
        tradeRepository.getJournals(),
        tradeRepository.getTrades(),
        tradeRepository.getUserSettings(),
      ]);
      setJournals(loadedJournals);
      setTrades(loadedTrades);
      setSettings(loadedSettings);

      // Apply theme and language immediately to document root
      applyTheme(loadedSettings.theme);
      if (loadedSettings.language) {
        applyLanguage(loadedSettings.language);
      }
    } catch (e: any) {
      console.error('Failed to load TradeJournal repository data:', e);
      setFetchError(e?.message || 'Error communicating with Supabase database.');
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
        if (user) {
          subscriptionService.checkIsAdmin(user).then(setIsAdmin);
          loadData();
        } else {
          setIsAdmin(false);
          setLoading(false);
        }
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        (_event, session) => {
          const user = session?.user ?? null;
          setCurrentUser(user);
          setupRepositoryForUser(user);
          if (user) {
            subscriptionService.checkIsAdmin(user).then(setIsAdmin);
            loadData();
          } else {
            setIsAdmin(false);
            setJournals([]);
            setTrades([]);
            setLoading(false);
          }
        }
      );

      return () => {
        subscription.unsubscribe();
      };
    } else {
      setupRepositoryForUser(null);
      setLoading(false);
    }
  }, [setupRepositoryForUser, loadData]);

  // Sign out handler
  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setupRepositoryForUser(null);
    setJournals([]);
    setTrades([]);
    setIsAdmin(false);
    setSelectedJournalId('all');
    setInspectingTrade(null);
    setReplayTrade(null);
    setLoading(false);
  };

  // Theme toggle
  const handleToggleTheme = async () => {
    const currentTheme = isDarkTheme() ? 'dark' : 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(newTheme);
    setSettings((prev) => ({ ...prev, theme: newTheme }));
    try {
      const updated = await tradeRepository.updateUserSettings({ theme: newTheme });
      setSettings(updated);
    } catch {
      setSettings((prev) => ({ ...prev, theme: newTheme }));
    }
  };

  // Language change handler
  const handleLanguageChange = async (newLang: Language) => {
    applyLanguage(newLang);
    try {
      const updated = await tradeRepository.updateUserSettings({ language: newLang });
      setSettings(updated);
    } catch {
      setSettings((prev) => ({ ...prev, language: newLang }));
    }
  };

  // Create initial trading account onboarding handler
  const handleCreateInitialAccount = async (data: {
    name: string;
    initialBalance: number;
    accountType: AccountType;
    broker: string;
    description: string;
  }) => {
    setLoading(true);
    setFetchError(null);
    try {
      await tradeRepository.createJournal({
        name: data.name,
        initialBalance: data.initialBalance,
        currentBalance: data.initialBalance,
        accountType: data.accountType,
        broker: data.broker,
        accountLabel: data.broker || data.accountType || 'Trading Account',
        description: data.description,
        currency: 'USD',
        status: 'active',
        colorTag: '#10B981',
      });
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to create initial trading account');
      setLoading(false);
    }
  };

  // Trade actions
  const handleSaveTrade = async (tradeData: Partial<Trade>) => {
    setFetchError(null);
    try {
      if (editingTrade) {
        const updated = await tradeRepository.updateTrade(editingTrade.id, tradeData);
        if (inspectingTrade?.id === editingTrade.id) {
          setInspectingTrade(updated);
        }
        setEditingTrade(null);
      } else {
        await tradeRepository.createTrade(
          tradeData as Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>
        );
      }
      setIsTradeModalOpen(false);
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to save trade');
    }
  };

  const handleDeleteTrade = async (id: string) => {
    setFetchError(null);
    try {
      await tradeRepository.deleteTrade(id);
      if (inspectingTrade?.id === id) {
        setInspectingTrade(null);
      }
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to delete trade');
    }
  };

  const handleSaveReview = async (tradeId: string, updates: Partial<Trade>) => {
    setFetchError(null);
    try {
      const updated = await tradeRepository.updateTrade(tradeId, updates);
      setInspectingTrade(updated);
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to update trade review');
    }
  };

  // Journal actions
  const handleCreateJournal = async (
    data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    setFetchError(null);
    try {
      await tradeRepository.createJournal(data);
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to create journal');
    }
  };

  const handleUpdateJournal = async (id: string, updates: Partial<Journal>) => {
    setFetchError(null);
    try {
      await tradeRepository.updateJournal(id, updates);
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to update journal');
    }
  };

  const handleDeleteJournal = async (id: string) => {
    setFetchError(null);
    try {
      await tradeRepository.deleteJournal(id);
      if (selectedJournalId === id) {
        setSelectedJournalId('all');
      }
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to delete journal');
    }
  };

  // Data management actions
  const handleExportJSON = async () => {
    try {
      const dataStr = await tradeRepository.exportDataAsJSON();
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tradejournal-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to export JSON data');
    }
  };

  const handleExportCSV = async () => {
    try {
      const csvStr = await tradeRepository.exportTradesAsCSV();
      const blob = new Blob([csvStr], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `tradejournal-trades-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setFetchError(err?.message || 'Failed to export CSV trades');
    }
  };

  const handleImportLocalToCloud = async () => {
    if (tradeRepository.importLocalDataToCloud) {
      const res = await tradeRepository.importLocalDataToCloud();
      await loadData();
      return res;
    }
    return { importedJournals: 0, importedTrades: 0 };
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
    return journals.find((j) => j.id === jId)?.name || 'Default Account';
  };

  // 1. Initial Loading Screen
  if (loading) {
    return (
      <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
        <div className="flex h-screen w-full items-center justify-center bg-[var(--background)] text-[var(--foreground)]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
            <span className="font-mono text-xs text-slate-400">Loading TradeJournal...</span>
          </div>
        </div>
      </LanguageProvider>
    );
  }

  // 2. Unauthenticated State: Show Login & Sign-up Page First
  if (!currentUser) {
    return (
      <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
        <AuthPage
          onAuthSuccess={async () => {
            if (supabase) {
              const { data: { session } } = await supabase.auth.getSession();
              const user = session?.user ?? null;
              if (user) {
                setCurrentUser(user);
                setupRepositoryForUser(user);
                await loadData();
              }
            } else {
              await loadData();
            }
          }}
          currentTheme={settings.theme}
          onToggleTheme={handleToggleTheme}
        />
      </LanguageProvider>
    );
  }

  // 3. Authenticated but No Trading Accounts Yet: Onboarding Flow
  if (currentUser && journals.length === 0) {
    return (
      <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
        <OnboardingAccountPage
          onCreateAccount={handleCreateInitialAccount}
          onSignOut={handleSignOut}
          userEmail={currentUser.email}
          currentTheme={settings.theme}
          onToggleTheme={handleToggleTheme}
        />
      </LanguageProvider>
    );
  }

  // 4. Authenticated with Trading Account(s): Full Dashboard View
  return (
    <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
      <div className="flex h-screen w-full overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
        {/* Sidebar Navigation */}
        <Sidebar
          currentPage={currentPage}
          onNavigate={(p) => {
            setCurrentPage(p);
            setInspectingTrade(null);
          }}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          isAdmin={isAdmin}
        />

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col overflow-hidden min-w-0">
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
            onOpenAuthModal={() => {}}
            onSignOut={handleSignOut}
            onNavigateToProfile={() => {
              setCurrentPage('settings');
              setInspectingTrade(null);
            }}
          />

          {/* Error Banner when database query fails */}
          {fetchError && (
            <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 flex items-center justify-between text-xs text-rose-300">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{fetchError}</span>
              </div>
              <button
                onClick={loadData}
                className="flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-medium transition-colors cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Dynamic Page Views */}
          <main className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
            {inspectingTrade ? (
              <TradeDetailPage
                trade={inspectingTrade}
                journalName={getActiveJournalName(inspectingTrade.journalId)}
                onBack={() => setInspectingTrade(null)}
                onSaveReview={handleSaveReview}
                onOpenReplay={() => setReplayTrade(inspectingTrade)}
                onEditTrade={(t) => {
                  setEditingTrade(t);
                  setIsTradeModalOpen(true);
                }}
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
                onOpenAuthModal={() => {}}
              />
            ) : currentPage === 'subscription' ? (
              <SubscriptionPage
                currentUser={currentUser}
                isAdmin={isAdmin}
                onNavigateToAdmin={() => setCurrentPage('admin_orders')}
              />
            ) : currentPage === 'admin_orders' ? (
              <AdminOrdersPage
                currentUser={currentUser}
                onBackToUserView={() => setCurrentPage('subscription')}
              />
            ) : (
              <SettingsPage
                settings={settings}
                onUpdateSettings={async (updates) => {
                  if (updates.theme) applyTheme(updates.theme);
                  if (updates.language) applyLanguage(updates.language);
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
                journals={journals}
                selectedJournalId={selectedJournalId}
                onSelectJournal={setSelectedJournalId}
                onOpenNewJournal={() => {
                  setEditingJournal(null);
                  setIsJournalModalOpen(true);
                }}
                onEditJournal={(j) => {
                  setEditingJournal(j);
                  setIsJournalModalOpen(true);
                }}
                onDeleteJournal={handleDeleteJournal}
                onSignOut={handleSignOut}
              />
            )}
          </main>
        </div>

        {/* Trade Modal (Create / Edit) */}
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
          favoriteSymbols={settings.favoriteSymbols}
          existingSymbols={Array.from(new Set(trades.map((t) => t.symbol))).filter(Boolean)}
        />

        {/* Journal Modal (Create / Edit) */}
        <JournalFormModal
          isOpen={isJournalModalOpen}
          onClose={() => {
            setIsJournalModalOpen(false);
            setEditingJournal(null);
          }}
          editingJournal={editingJournal}
          onSave={async (data) => {
            if (editingJournal) {
              await handleUpdateJournal(editingJournal.id, data);
            } else {
              await handleCreateJournal(data);
            }
            setIsJournalModalOpen(false);
            setEditingJournal(null);
          }}
        />

        {/* Interactive Candle Replay Engine Modal */}
        <ReplayModal
          isOpen={!!replayTrade}
          trade={replayTrade}
          userId={currentUser?.id || 'demo_local'}
          onClose={() => setReplayTrade(null)}
          theme={settings.theme}
        />
      </div>
    </LanguageProvider>
  );
}
