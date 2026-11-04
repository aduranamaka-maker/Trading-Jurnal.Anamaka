/**
 * TradeJournal Type Definitions
 * Designed to cleanly separate presentation, domain logic, and data storage.
 * Prepared for future Supabase cloud storage and MT5 EA sync.
 */

export type TradeDirection = 'LONG' | 'SHORT';
export type TradeStatus = 'OPEN' | 'CLOSED';
export type TradeSource = 'MANUAL' | 'MT5_EA';

export type MarketCondition =
  | 'Trending Bullish'
  | 'Trending Bearish'
  | 'Range-Bound'
  | 'High Volatility'
  | 'Consolidation'
  | 'News Release';

export type EmotionalTag =
  | 'Disciplined'
  | 'Confidence'
  | 'Patient'
  | 'FOMO'
  | 'Greed'
  | 'Fear'
  | 'Hesitation'
  | 'Revenge'
  | 'Overtrading';

export type RuleAdherence = 'Strictly Followed' | 'Minor Slip' | 'Plan Broken';

export interface ScreenshotMeta {
  id: string;
  type: 'ENTRY' | 'EXIT' | 'ANALYSIS';
  timeframe: 'M1' | 'M5' | 'M15' | 'H1' | 'H4' | 'D1';
  timestamp: string;
  caption?: string;
  url: string;
}

export type TradeEventType =
  | 'ORDER_OPEN'
  | 'POSITION_FILLED'
  | 'SL_MODIFIED'
  | 'TP_MODIFIED'
  | 'PARTIAL_CLOSE'
  | 'POSITION_CLOSED'
  | 'COMMENT_ADDED';

export interface TradeEvent {
  id: string;
  timestamp: string;
  type: TradeEventType;
  price?: number;
  volume?: number;
  sl?: number;
  tp?: number;
  realizedPnl?: number;
  note?: string;
}

export interface TradeReview {
  isComplete: boolean;
  strategy: string;
  entryRationale: string;
  marketConditions: MarketCondition;
  emotionalState: EmotionalTag[];
  ruleAdherence: RuleAdherence;
  mistakes: string;
  lessonsLearned: string;
  followUpNotes: string;
  rating?: number; // 1 to 5
  setupGrade?: 'A+' | 'A' | 'B' | 'C' | 'D';
  exitReason?: string;
}

export interface Trade {
  id: string;
  journalId: string;
  symbol: string;
  direction: TradeDirection;
  status: TradeStatus;
  entryTime: string; // ISO 8601 string
  exitTime?: string; // ISO 8601 string
  entryPrice: number;
  exitPrice?: number;
  volume: number; // in lots
  stopLoss?: number;
  takeProfit?: number;
  commission: number;
  swap: number;
  grossPnl: number;
  netPnl: number;
  rMultiple?: number;
  pips?: number;
  
  // Future MT5 broker fields
  mt5Ticket?: string;
  mt5Account?: string;
  brokerServer?: string;
  source: TradeSource;

  // Multi-event support
  events: TradeEvent[];

  // Visuals and review
  screenshots: ScreenshotMeta[];
  review: TradeReview;
  notes?: string;
  emotion?: string;
  rating?: number;
  reviewComplete?: boolean;

  createdAt: string;
  updatedAt: string;
}

export type AccountType = 'demo' | 'live' | 'prop_firm' | 'other';

export interface Journal {
  id: string;
  name: string;
  description: string;
  accountLabel: string;
  accountType?: AccountType;
  broker?: string;
  currency: string;
  initialBalance: number;
  currentBalance: number;
  status: 'active' | 'archived';
  colorTag: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserSettings {
  traderName: string;
  email: string;
  tradingBio: string;
  experienceLevel: 'Beginner' | 'Intermediate' | 'Advanced' | 'Professional';
  theme: 'dark' | 'light';
  language: 'en' | 'fa' | 'zh-CN' | 'fr' | 'ar';
  currency: string;
  timeZone: string;
  dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY';
  defaultRiskPercent: number;
  favoriteSymbols: string[];
  strategies: string[];
  compactTableView: boolean;
}

export type DateRangePreset =
  | 'all'
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'last_30_days'
  | 'custom';

export interface FilterState {
  dateRange: DateRangePreset;
  customStartDate?: string;
  customEndDate?: string;
  journalId: string; // 'all' or specific id
  symbol: string; // 'all' or specific symbol
  strategy: string; // 'all' or specific strategy
  direction: 'ALL' | 'LONG' | 'SHORT';
  outcome: 'ALL' | 'WIN' | 'LOSS' | 'BREAKEVEN';
  reviewStatus: 'ALL' | 'REVIEWED' | 'PENDING';
  searchQuery: string;
}

export interface PerformanceMetrics {
  totalTrades: number;
  closedTrades: number;
  openTrades: number;
  winningTrades: number;
  losingTrades: number;
  breakEvenTrades: number;
  winRate: number; // percentage (0-100)
  totalNetPnl: number;
  totalGrossPnl: number;
  totalCommissions: number;
  totalSwaps: number;
  totalProfit: number;
  totalLoss: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  winLossRatio: number;
  maxDrawdownAmount: number;
  maxDrawdownPercent: number;
  avgRMultiple: number;
  expectancy: number; // average expected return per trade in currency
  longWinRate: number;
  shortWinRate: number;
  longTradesCount: number;
  shortTradesCount: number;
  longNetPnl: number;
  shortNetPnl: number;
  bestTrade: number;
  worstTrade: number;
  avgTradeDurationMinutes: number;
}

export interface EquityPoint {
  index: number;
  timestamp: string;
  dateStr: string;
  tradeId?: string;
  symbol?: string;
  tradePnl?: number;
  cumulativePnl: number;
  equity: number;
  peakEquity: number;
  drawdownAmount: number;
  drawdownPercent: number;
}

export interface DayPerformance {
  dateStr: string; // YYYY-MM-DD
  dayOfWeek: number; // 0-6
  tradeCount: number;
  winCount: number;
  lossCount: number;
  netPnl: number;
  trades: Trade[];
}

export type ReplayTimeframe = 'M1' | 'M5' | 'M15';
export type ReplayPlaybackSpeed = '0.25x' | '0.5x' | '1x' | '2x' | '5x' | '10x';

export interface CandleBar {
  time: number; // Unix timestamp in seconds (candle OPEN time)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed?: boolean;
}

export interface ReplayDataset {
  id: string;
  userId?: string;
  symbol: string;
  timeframe: ReplayTimeframe;
  startTime: number; // in seconds
  endTime: number; // in seconds
  bars: CandleBar[];
  source: 'MT5_CLOUD' | 'INDEXED_DB' | 'DEMO_SEED';
  cachedAt?: string;
}

// --- SUBSCRIPTIONS & TRX PAYMENTS ---

export type SubscriptionPlanId = '1_month' | '3_months' | '1_year';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  durationMonths: number;
  priceTrx: number;
  equivalentMonthlyTrx: number;
  savingsPercent: number;
  isBestValue: boolean;
  features: string[];
}

export type OrderStatus = 'pending_payment' | 'pending_review' | 'approved' | 'rejected';

export interface SubscriptionOrder {
  id: string;
  userId: string;
  userEmail?: string;
  planId: SubscriptionPlanId;
  planName: string;
  durationMonths: number;
  priceTrx: number;
  walletAddress: string;
  txid?: string;
  status: OrderStatus;
  rejectionReason?: string;
  createdAt: string;
  txidSubmittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string;
  updatedAt: string;
}


