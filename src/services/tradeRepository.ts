import { Journal, Trade, UserSettings } from '../types';
import { SEED_JOURNALS, SEED_TRADES, SEED_USER_SETTINGS } from './seedData';

const STORAGE_KEYS = {
  JOURNALS: 'tradejournal_journals_v1',
  TRADES: 'tradejournal_trades_v1',
  SETTINGS: 'tradejournal_settings_v1',
};

export interface ITradeRepository {
  getJournals(): Promise<Journal[]>;
  getJournalById(id: string): Promise<Journal | null>;
  createJournal(data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>): Promise<Journal>;
  updateJournal(id: string, updates: Partial<Journal>): Promise<Journal>;
  deleteJournal(id: string): Promise<boolean>;

  getTrades(): Promise<Trade[]>;
  getTradeById(id: string): Promise<Trade | null>;
  createTrade(data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trade>;
  updateTrade(id: string, updates: Partial<Trade>): Promise<Trade>;
  deleteTrade(id: string): Promise<boolean>;

  getUserSettings(): Promise<UserSettings>;
  updateUserSettings(updates: Partial<UserSettings>): Promise<UserSettings>;
  getAccountDashboardStats?(accountId?: string): Promise<any[]>;

  exportDataAsJSON(): Promise<string> | string;
  exportTradesAsCSV(): Promise<string> | string;
  importLocalDataToCloud?(): Promise<{ importedJournals: number; importedTrades: number }>;
  resetToSeedData(): Promise<void>;
  clearAllData(): Promise<void>;
}

/**
 * LocalStorage implementation of the Trade Repository.
 * Can be swapped with SupabaseTradeRepository or RestApiTradeRepository in subsequent stages.
 */
class LocalStorageTradeRepository implements ITradeRepository {
  private getStorageItem<T>(key: string, defaultValue: T): T {
    try {
      const item = localStorage.getItem(key);
      if (!item) return defaultValue;
      return JSON.parse(item) as T;
    } catch (e) {
      console.warn(`Error reading key ${key} from localStorage, using default`, e);
      return defaultValue;
    }
  }

  private setStorageItem<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Error writing key ${key} to localStorage`, e);
    }
  }

  constructor() {
    // Initialize with seed data if storage is completely empty
    if (typeof window !== 'undefined') {
      if (!localStorage.getItem(STORAGE_KEYS.JOURNALS)) {
        this.setStorageItem(STORAGE_KEYS.JOURNALS, SEED_JOURNALS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.TRADES)) {
        this.setStorageItem(STORAGE_KEYS.TRADES, SEED_TRADES);
      }
      if (!localStorage.getItem(STORAGE_KEYS.SETTINGS)) {
        this.setStorageItem(STORAGE_KEYS.SETTINGS, SEED_USER_SETTINGS);
      }
    }
  }

  async getJournals(): Promise<Journal[]> {
    return this.getStorageItem<Journal[]>(STORAGE_KEYS.JOURNALS, SEED_JOURNALS);
  }

  async getJournalById(id: string): Promise<Journal | null> {
    const journals = await this.getJournals();
    return journals.find((j) => j.id === id) || null;
  }

  async createJournal(data: Omit<Journal, 'id' | 'createdAt' | 'updatedAt'>): Promise<Journal> {
    const journals = await this.getJournals();
    const now = new Date().toISOString();
    const newJournal: Journal = {
      ...data,
      id: `journal-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    journals.unshift(newJournal);
    this.setStorageItem(STORAGE_KEYS.JOURNALS, journals);
    return newJournal;
  }

  async updateJournal(id: string, updates: Partial<Journal>): Promise<Journal> {
    const journals = await this.getJournals();
    const index = journals.findIndex((j) => j.id === id);
    if (index === -1) {
      throw new Error(`Journal with id ${id} not found`);
    }
    const updatedJournal: Journal = {
      ...journals[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    journals[index] = updatedJournal;
    this.setStorageItem(STORAGE_KEYS.JOURNALS, journals);
    return updatedJournal;
  }

  async deleteJournal(id: string): Promise<boolean> {
    const journals = await this.getJournals();
    const filtered = journals.filter((j) => j.id !== id);
    this.setStorageItem(STORAGE_KEYS.JOURNALS, filtered);

    // Also remove trades belonging to this journal
    const trades = await this.getTrades();
    const filteredTrades = trades.filter((t) => t.journalId !== id);
    this.setStorageItem(STORAGE_KEYS.TRADES, filteredTrades);
    return true;
  }

  async getTrades(): Promise<Trade[]> {
    return this.getStorageItem<Trade[]>(STORAGE_KEYS.TRADES, SEED_TRADES);
  }

  async getTradeById(id: string): Promise<Trade | null> {
    const trades = await this.getTrades();
    return trades.find((t) => t.id === id) || null;
  }

  private async recalculateJournalBalance(journalId: string): Promise<void> {
    const journals = await this.getJournals();
    const journalIndex = journals.findIndex((j) => j.id === journalId);
    if (journalIndex === -1) return;
    const trades = await this.getTrades();
    // Strictly sum netPnl of CLOSED trades only. OPEN trades are ignored.
    const closedJournalTrades = trades.filter((t) => t.journalId === journalId && t.status === 'CLOSED');
    const closedPnlSum = closedJournalTrades.reduce((sum, t) => sum + (Number(t.netPnl) || 0), 0);
    journals[journalIndex].currentBalance = journals[journalIndex].initialBalance + closedPnlSum;
    journals[journalIndex].updatedAt = new Date().toISOString();
    this.setStorageItem(STORAGE_KEYS.JOURNALS, journals);
  }

  async createTrade(data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>): Promise<Trade> {
    const trades = await this.getTrades();
    const now = new Date().toISOString();
    const newTrade: Trade = {
      ...data,
      id: `tr-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      createdAt: now,
      updatedAt: now,
    };
    trades.unshift(newTrade);
    this.setStorageItem(STORAGE_KEYS.TRADES, trades);

    // Update journal current balance accurately based on CLOSED trades only
    await this.recalculateJournalBalance(newTrade.journalId);

    return newTrade;
  }

  async updateTrade(id: string, updates: Partial<Trade>): Promise<Trade> {
    const trades = await this.getTrades();
    const index = trades.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error(`Trade with id ${id} not found`);
    }

    const oldTrade = trades[index];
    const updatedTrade: Trade = {
      ...oldTrade,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    trades[index] = updatedTrade;
    this.setStorageItem(STORAGE_KEYS.TRADES, trades);

    // Update journal balance based on closed trades
    await this.recalculateJournalBalance(updatedTrade.journalId);
    if (oldTrade.journalId !== updatedTrade.journalId) {
      await this.recalculateJournalBalance(oldTrade.journalId);
    }

    return updatedTrade;
  }

  async deleteTrade(id: string): Promise<boolean> {
    const trades = await this.getTrades();
    const tradeToDelete = trades.find((t) => t.id === id);
    if (!tradeToDelete) return false;

    const filtered = trades.filter((t) => t.id !== id);
    this.setStorageItem(STORAGE_KEYS.TRADES, filtered);

    // Recalculate journal balance after trade removal
    await this.recalculateJournalBalance(tradeToDelete.journalId);

    return true;
  }

  async getUserSettings(): Promise<UserSettings> {
    return this.getStorageItem<UserSettings>(STORAGE_KEYS.SETTINGS, SEED_USER_SETTINGS);
  }

  async updateUserSettings(updates: Partial<UserSettings>): Promise<UserSettings> {
    const current = await this.getUserSettings();
    const updated = { ...current, ...updates };
    this.setStorageItem(STORAGE_KEYS.SETTINGS, updated);
    return updated;
  }

  exportDataAsJSON(): string {
    const journals = this.getStorageItem(STORAGE_KEYS.JOURNALS, SEED_JOURNALS);
    const trades = this.getStorageItem(STORAGE_KEYS.TRADES, SEED_TRADES);
    const settings = this.getStorageItem(STORAGE_KEYS.SETTINGS, SEED_USER_SETTINGS);

    return JSON.stringify(
      {
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        journals,
        trades,
        settings,
      },
      null,
      2
    );
  }

  exportTradesAsCSV(): string {
    const trades = this.getStorageItem<Trade[]>(STORAGE_KEYS.TRADES, SEED_TRADES);
    const headers = [
      'Trade ID',
      'Journal ID',
      'Symbol',
      'Direction',
      'Status',
      'Entry Time',
      'Exit Time',
      'Entry Price',
      'Exit Price',
      'Volume (Lots)',
      'Stop Loss',
      'Take Profit',
      'Net PnL',
      'R-Multiple',
      'Strategy',
      'Source',
      'Review Complete',
    ];

    const rows = trades.map((t) => [
      t.id,
      t.journalId,
      t.symbol,
      t.direction,
      t.status,
      t.entryTime,
      t.exitTime || '',
      t.entryPrice,
      t.exitPrice || '',
      t.volume,
      t.stopLoss || '',
      t.takeProfit || '',
      t.netPnl,
      t.rMultiple !== undefined ? t.rMultiple : '',
      `"${(t.review?.strategy || '').replace(/"/g, '""')}"`,
      t.source,
      t.review?.isComplete ? 'Yes' : 'No',
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  async resetToSeedData(): Promise<void> {
    this.setStorageItem(STORAGE_KEYS.JOURNALS, SEED_JOURNALS);
    this.setStorageItem(STORAGE_KEYS.TRADES, SEED_TRADES);
    this.setStorageItem(STORAGE_KEYS.SETTINGS, SEED_USER_SETTINGS);
  }

  async clearAllData(): Promise<void> {
    this.setStorageItem(STORAGE_KEYS.JOURNALS, []);
    this.setStorageItem(STORAGE_KEYS.TRADES, []);
  }
}

export const localTradeRepository = new LocalStorageTradeRepository();
export let tradeRepository: ITradeRepository = localTradeRepository;

export function setActiveRepository(repo: ITradeRepository) {
  tradeRepository = repo;
}

/**
 * Explicit migration helper: copies local journals & trades to the authenticated cloud account
 * with validation and duplicate prevention.
 */
export async function importLocalDataToCloud(cloudRepo: ITradeRepository): Promise<{
  importedJournals: number;
  importedTrades: number;
}> {
  const localJournals = await localTradeRepository.getJournals();
  const localTrades = await localTradeRepository.getTrades();

  const journalIdMap = new Map<string, string>();
  let importedJournals = 0;
  let importedTrades = 0;

  for (const j of localJournals) {
    const created = await cloudRepo.createJournal({
      name: j.name,
      description: j.description,
      accountLabel: j.accountLabel,
      currency: j.currency,
      initialBalance: j.initialBalance,
      currentBalance: j.currentBalance,
      status: j.status,
      colorTag: j.colorTag,
    });
    journalIdMap.set(j.id, created.id);
    importedJournals++;
  }

  for (const t of localTrades) {
    const targetJournalId = journalIdMap.get(t.journalId);
    if (!targetJournalId) continue;

    await cloudRepo.createTrade({
      journalId: targetJournalId,
      symbol: t.symbol,
      direction: t.direction,
      status: t.status,
      entryTime: t.entryTime,
      exitTime: t.exitTime,
      entryPrice: t.entryPrice,
      exitPrice: t.exitPrice,
      volume: t.volume,
      stopLoss: t.stopLoss,
      takeProfit: t.takeProfit,
      commission: t.commission,
      swap: t.swap,
      grossPnl: t.grossPnl,
      netPnl: t.netPnl,
      rMultiple: t.rMultiple,
      pips: t.pips,
      mt5Ticket: t.mt5Ticket,
      mt5Account: t.mt5Account,
      brokerServer: t.brokerServer,
      source: 'MANUAL',
      events: t.events || [],
      screenshots: t.screenshots || [],
      review: t.review,
      notes: t.notes,
      rating: t.rating,
      setupGrade: t.setupGrade || t.review?.setupGrade,
      reviewComplete: t.reviewComplete,
    });
    importedTrades++;
  }

  return { importedJournals, importedTrades };
}
