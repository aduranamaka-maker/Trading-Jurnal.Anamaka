/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  tradeRepository,
  localTradeRepository,
  setActiveRepository,
} from './services/tradeRepository';
import { SupabaseTradeRepository } from './services/supabaseTradeRepository';
import {
  supabase,
  isSupabaseConfigured,
  subscribeAuthStateChange,
  signOutFromActiveServer,
} from './lib/supabase';
import { Journal, Trade, UserSettings, AccountType } from './types';
import { BottomNav, MainSection } from './components/layout/BottomNav';
import { SubNavBar, JournalSubPage } from './components/layout/SubNavBar';
import { JournalFab } from './components/journal/JournalFab';
import { OverviewPage } from './pages/OverviewPage';
import { JournalsPage } from './pages/JournalsPage';
import { TradesPage } from './pages/TradesPage';
import { TradeDetailPage } from './pages/TradeDetailPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { CalendarPage } from './pages/CalendarPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SupportPage } from './pages/SupportPage';
import { NewsPage } from './pages/NewsPage';
import { PlaceholderSectionPage } from './pages/PlaceholderSectionPage';
import { AuthPage } from './pages/AuthPage';
import { OnboardingAccountPage } from './pages/OnboardingAccountPage';
import { TradeFormModal } from './components/trades/TradeFormModal';
import { JournalFormModal } from './components/journals/JournalFormModal';
import { ReplayModal } from './components/replay/ReplayModal';
import { SEED_USER_SETTINGS } from './services/seedData';
import { applyTheme, getInitialTheme, isDarkTheme } from './utils/theme';
import { LanguageProvider, applyLanguage, getInitialLanguage, Language, useTranslation } from './i18n';
import { translateStatic } from './i18n/staticTranslate';
import { TimezoneProvider } from './contexts/TimezoneContext';
import { AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import { mt5DeliveryService } from './services/mt5DeliveryService';
import { BackgroundWaves } from './components/common/BackgroundWaves';
import { useAnnouncements } from './hooks/useAnnouncements';
import { AnnouncementHeaderBar } from './components/announcements/AnnouncementHeaderBar';
import { AnnouncementModal } from './components/announcements/AnnouncementModal';

const LoadingWorkspaceScreen: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div className="relative flex h-screen w-full items-center justify-center overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
      <BackgroundWaves />
      <div className="relative z-10 flex flex-col items-center gap-3">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#EF233C] border-t-transparent" />
        <span className="font-mono text-xs text-[#98A1AD]">{t('common.loadingWorkspace')}</span>
      </div>
    </div>
  );
};

const FetchErrorBanner: React.FC<{ error: string; onRetry: () => void }> = ({ error, onRetry }) => {
  const { t } = useTranslation();
  return (
    <div className="relative z-10 mx-4 sm:mx-6 mt-3 p-3.5 rounded-xl border border-[#EF233C]/40 bg-[#EF233C]/10 flex items-center justify-between text-xs text-rose-400 dark:text-[#FCA5A5]">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#EF233C]" />
        <span>{error}</span>
      </div>
      <button
        onClick={onRetry}
        className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#EF233C] hover:bg-[#D90429] text-white font-medium transition-colors cursor-pointer"
      >
        <RefreshCw className="h-3 w-3" />
        <span>{t('common.retry')}</span>
      </button>
    </div>
  );
};

export default function App() {
  const [mainSection, setMainSection] = useState<MainSection>('journal');
  const [journalSubPage, setJournalSubPage] = useState<JournalSubPage>('overview');
  const [settingsView, setSettingsView] = useState<'main' | 'support'>('main');
  const [journals, setJournals] = useState<Journal[]>([]);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [settings, setSettings] = useState<UserSettings>(SEED_USER_SETTINGS);
  const [selectedJournalId, setSelectedJournalId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Authentication & Cloud Sync state
  const isCloudConfigured = isSupabaseConfigured();
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [mt5SyncToast, setMt5SyncToast] = useState<string | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);

  // Modals and detail states
  const [inspectingTrade, setInspectingTrade] = useState<Trade | null>(null);
  const [replayTrade, setReplayTrade] = useState<Trade | null>(null);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [isJournalModalOpen, setIsJournalModalOpen] = useState(false);
  const [editingJournal, setEditingJournal] = useState<Journal | null>(null);

  const isDashboardActive = Boolean(currentUser && journals.length > 0);
  const {
    headerAnnouncements,
    activeModal: activeAnnouncementModal,
    modalQueueCount: announcementQueueCount,
    dismissingId: dismissingAnnouncementId,
    dismissModal: dismissAnnouncementModal,
  } = useAnnouncements(currentUser?.id, isDashboardActive);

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
      setFetchError(e?.message || translateStatic('repoErrors.loadDataFailed'));
    } finally {
      setLoading(false);
    }
  }, []);

  // Manage MT5 real-time delivery service lifecycle for the active authenticated user & server
  useEffect(() => {
    const userId = currentUser?.id;
    if (!userId) {
      mt5DeliveryService.stop();
      return;
    }

    mt5DeliveryService.start(userId, async (msg, matchedTrade) => {
      if (matchedTrade) {
        setTrades((prev) => {
          const exists = prev.some((t) => t.id === matchedTrade.id);
          if (exists) {
            return prev.map((t) => (t.id === matchedTrade.id ? matchedTrade : t));
          }
          return [matchedTrade, ...prev];
        });

        setInspectingTrade((current) => (current?.id === matchedTrade.id ? matchedTrade : current));

        const evType = msg.payload?.event_type;
        if (evType === 'POSITION_CLOSED' || evType === 'PARTIAL_CLOSE') {
          tradeRepository
            .getJournals()
            .then((freshJournals) => setJournals(freshJournals))
            .catch(() => {});
        }
      }

      const symbol = msg.payload?.symbol || '';
      const evType = msg.payload?.event_type || 'TRADE';
      setMt5SyncToast(translateStatic('mt5Sync.toastReceived', { symbol, event: evType }));
      setTimeout(() => setMt5SyncToast(null), 4500);
    });

    return () => {
      mt5DeliveryService.stop();
    };
  }, [currentUser?.id]);

  // Initialize auth listener across active Supabase server
  useEffect(() => {
    const applySessionUser = (user: any | null) => {
      if (user) {
        const isNewUserSession = hydratedUserIdRef.current !== user.id;
        hydratedUserIdRef.current = user.id;
        setCurrentUser(user);
        setupRepositoryForUser(user);
        if (isNewUserSession) {
          loadData();
        }
      } else {
        hydratedUserIdRef.current = null;
        setCurrentUser(null);
        setupRepositoryForUser(null);
        setJournals([]);
        setTrades([]);
        setLoading(false);
      }
    };

    if (supabase) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        applySessionUser(session?.user ?? null);
      });

      const unsubscribeAuth = subscribeAuthStateChange((_event, session) => {
        applySessionUser(session?.user ?? null);
      });

      return () => {
        unsubscribeAuth();
      };
    } else {
      setupRepositoryForUser(null);
      setLoading(false);
    }
  }, [setupRepositoryForUser, loadData]);

  // Sign out handler
  const handleSignOut = async () => {
    mt5DeliveryService.stop();
    hydratedUserIdRef.current = null;
    if (supabase) {
      await signOutFromActiveServer();
    }
    setCurrentUser(null);
    setupRepositoryForUser(null);
    setJournals([]);
    setTrades([]);
    setSelectedJournalId('all');
    setInspectingTrade(null);
    setReplayTrade(null);
    setMainSection('journal');
    setJournalSubPage('overview');
    setSettingsView('main');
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

  // Timezone change handler
  const handleUpdateTimeZone = async (newTz: string) => {
    setSettings((prev) => ({ ...prev, timeZone: newTz }));
    try {
      const updated = await tradeRepository.updateUserSettings({ timeZone: newTz });
      setSettings(updated);
    } catch {
      setSettings((prev) => ({ ...prev, timeZone: newTz }));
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
        accountLabel: data.broker || data.accountType || translateStatic('repoErrors.defaultAccountName'),
        description: data.description,
        currency: 'USD',
        status: 'active',
        colorTag: '#EF233C',
      });
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || translateStatic('repoErrors.createInitialAccountFailed'));
      setLoading(false);
    }
  };

  const recalculateJournalsLocally = useCallback((prevJournals: Journal[], nextTrades: Trade[]) => {
    const pnlByJournal = new Map<string, number>();
    for (const t of nextTrades) {
      if (t.status === 'CLOSED' && t.journalId) {
        pnlByJournal.set(t.journalId, (pnlByJournal.get(t.journalId) || 0) + (Number(t.netPnl) || 0));
      }
    }
    return prevJournals.map((j) => ({
      ...j,
      currentBalance: j.initialBalance + (pnlByJournal.get(j.id) || 0),
    }));
  }, []);

  // Trade actions (manual trades & trade reviews persist 100% locally)
  const handleSaveTrade = async (tradeData: Partial<Trade>) => {
    setFetchError(null);
    try {
      let nextTrades: Trade[];
      if (editingTrade) {
        const updated = await tradeRepository.updateTrade(editingTrade.id, tradeData);
        nextTrades = trades.map((t) => (t.id === updated.id ? updated : t));
        if (inspectingTrade?.id === editingTrade.id) {
          setInspectingTrade(updated);
        }
        setEditingTrade(null);
      } else {
        const created = await tradeRepository.createTrade(
          tradeData as Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>
        );
        nextTrades = [created, ...trades].sort(
          (a, b) => new Date(b.entryTime).getTime() - new Date(a.entryTime).getTime()
        );
      }
      setTrades(nextTrades);
      setJournals((prev) => recalculateJournalsLocally(prev, nextTrades));
      setIsTradeModalOpen(false);
    } catch (err: any) {
      setFetchError(err?.message || translateStatic('repoErrors.saveTradeFailed'));
    }
  };

  const handleDeleteTrade = async (id: string) => {
    setFetchError(null);
    try {
      await tradeRepository.deleteTrade(id);
      const nextTrades = trades.filter((t) => t.id !== id);
      setTrades(nextTrades);
      setJournals((prev) => recalculateJournalsLocally(prev, nextTrades));
      if (inspectingTrade?.id === id) {
        setInspectingTrade(null);
      }
    } catch (err: any) {
      setFetchError(err?.message || translateStatic('repoErrors.deleteTradeFailed'));
    }
  };

  const handleSaveReview = async (tradeId: string, updates: Partial<Trade>) => {
    setFetchError(null);
    try {
      const updated = await tradeRepository.updateTrade(tradeId, updates);
      const nextTrades = trades.map((t) => (t.id === updated.id ? updated : t));
      setTrades(nextTrades);
      setInspectingTrade(updated);
    } catch (err: any) {
      setFetchError(err?.message || translateStatic('repoErrors.updateReviewFailed'));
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
      setFetchError(err?.message || translateStatic('repoErrors.createJournalFailed'));
    }
  };

  const handleUpdateJournal = async (id: string, updates: Partial<Journal>) => {
    setFetchError(null);
    try {
      await tradeRepository.updateJournal(id, updates);
      await loadData();
    } catch (err: any) {
      setFetchError(err?.message || translateStatic('repoErrors.updateJournalFailed'));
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
      setFetchError(err?.message || translateStatic('repoErrors.deleteAccountFailed'));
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
      setFetchError(err?.message || translateStatic('repoErrors.exportJsonFailed'));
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
      setFetchError(err?.message || translateStatic('repoErrors.exportCsvFailed'));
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
    return journals.find((j) => j.id === jId)?.name || translateStatic('journals.defaultAccountName');
  };

  // 1. Initial Loading Screen
  if (loading) {
    return (
      <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
        <LoadingWorkspaceScreen />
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
              if (user && hydratedUserIdRef.current !== user.id) {
                hydratedUserIdRef.current = user.id;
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
          userId={currentUser.id}
          onRestoreComplete={loadData}
          currentTheme={settings.theme}
          onToggleTheme={handleToggleTheme}
        />
      </LanguageProvider>
    );
  }

  // 4. Authenticated with Trading Account(s): Full Dashboard View
  return (
    <LanguageProvider initialLang={settings.language} onLanguageChange={handleLanguageChange}>
      <TimezoneProvider initialTimezone={settings.timeZone} onUpdateTimezone={handleUpdateTimeZone}>
        <div className="relative flex h-screen w-full flex-col overflow-hidden bg-[var(--background)] text-[var(--foreground)]">
          <BackgroundWaves />

          {/* Top Sub-Navigation Bar */}
          <SubNavBar
            activeSection={mainSection}
            journalSubPage={journalSubPage}
            onSelectJournalSubPage={(sub) => {
              setMainSection('journal');
              setJournalSubPage(sub);
              setInspectingTrade(null);
            }}
            isInspectingTrade={!!inspectingTrade}
            onBackFromTradeDetail={() => setInspectingTrade(null)}
          />

          {/* Error Banner when database query fails */}
          {fetchError && <FetchErrorBanner error={fetchError} onRetry={loadData} />}

          {/* Server Header Announcements */}
          <AnnouncementHeaderBar announcements={headerAnnouncements} />

          {/* Dynamic Page Views */}
          <main className="relative z-10 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6 pb-24 sm:pb-22">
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
            ) : mainSection === 'news' ? (
              <NewsPage />
            ) : mainSection === 'video' || mainSection === 'messages' || mainSection === 'education' ? (
              <PlaceholderSectionPage
                section={mainSection}
                onBackToJournal={() => setMainSection('journal')}
                onOpenSupport={() => {
                  setMainSection('settings');
                  setSettingsView('support');
                }}
              />
          ) : mainSection === 'settings' ? (
            settingsView === 'support' ? (
              <SupportPage onBack={() => setSettingsView('main')} />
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
                userId={currentUser?.id || 'demo_local'}
                trades={trades}
                onDataImported={loadData}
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
                onOpenSupport={() => setSettingsView('support')}
              />
            )
          ) : journalSubPage === 'overview' ? (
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
              onOpenNewJournal={() => {
                setEditingJournal(null);
                setIsJournalModalOpen(true);
              }}
              onNavigateToTrades={() => {
                setMainSection('journal');
                setJournalSubPage('trades');
              }}
            />
          ) : journalSubPage === 'journals' ? (
            <JournalsPage
              journals={journals}
              trades={trades}
              onSelectJournal={(id) => {
                setSelectedJournalId(id);
                setMainSection('journal');
                setJournalSubPage('overview');
              }}
              onCreateJournal={handleCreateJournal}
              onUpdateJournal={handleUpdateJournal}
              onDeleteJournal={handleDeleteJournal}
              onOpenTrade={handleOpenTradeDetail}
              onOpenReplay={(t) => setReplayTrade(t)}
            />
          ) : journalSubPage === 'trades' ? (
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
          ) : journalSubPage === 'analytics' ? (
            <AnalyticsPage
              trades={trades}
              journals={journals}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
            />
          ) : journalSubPage === 'calendar' ? (
            <CalendarPage
              trades={trades}
              journals={journals}
              selectedJournalId={selectedJournalId}
              onSelectJournal={setSelectedJournalId}
              onOpenTrade={handleOpenTradeDetail}
            />
          ) : (
            <ConnectionsPage
              onOpenAuthModal={() => {}}
            />
          )}
        </main>

        {/* Animated Floating Action Button inside Journal section */}
        {mainSection === 'journal' && !inspectingTrade && !isTradeModalOpen && !isJournalModalOpen && !replayTrade && (
          <JournalFab
            onOpenNewTrade={() => {
              setEditingTrade(null);
              setIsTradeModalOpen(true);
            }}
            onOpenNewJournal={() => {
              setEditingJournal(null);
              setIsJournalModalOpen(true);
            }}
          />
        )}

        {/* Fixed Bottom Navigation */}
        <BottomNav
          activeSection={mainSection}
          onSelectSection={(sec) => {
            setMainSection(sec);
            setSettingsView('main');
            setInspectingTrade(null);
          }}
        />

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

        {/* Server Center-Screen Modal Announcements */}
        <AnnouncementModal
          announcement={activeAnnouncementModal}
          queueCount={announcementQueueCount}
          isDismissing={Boolean(
            activeAnnouncementModal && dismissingAnnouncementId === activeAnnouncementModal.id
          )}
          onDismiss={dismissAnnouncementModal}
        />

        {/* MT5 Sync Real-time Notification Toast */}
        {mt5SyncToast && (
          <div className="fixed top-4 end-4 z-50 flex items-center gap-2.5 px-4 py-3 bg-[#181A21]/95 dark:bg-[#181A21]/95 border border-[#EF233C]/40 text-[#DFE5EB] rounded-xl shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-300">
            <CheckCircle2 className="w-5 h-5 text-[#EF233C] shrink-0" />
            <span className="text-sm font-medium">{mt5SyncToast}</span>
          </div>
        )}
        </div>
      </TimezoneProvider>
    </LanguageProvider>
  );
}
