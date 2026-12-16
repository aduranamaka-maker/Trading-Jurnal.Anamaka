import { EquityPoint, PerformanceMetrics, Trade, TradeGrade } from '../types';

/**
 * Mathematically consistent metrics calculations based on closed trades.
 */
export function calculateMetrics(
  trades: Trade[],
  initialBalance: number = 100000
): PerformanceMetrics {
  const closedTrades = trades.filter((t) => t.status === 'CLOSED');
  const openTrades = trades.filter((t) => t.status === 'OPEN');

  if (closedTrades.length === 0) {
    return {
      totalTrades: trades.length,
      closedTrades: 0,
      openTrades: openTrades.length,
      winningTrades: 0,
      losingTrades: 0,
      breakEvenTrades: 0,
      winRate: 0,
      totalNetPnl: 0,
      totalGrossPnl: 0,
      totalCommissions: 0,
      totalSwaps: 0,
      totalProfit: 0,
      totalLoss: 0,
      profitFactor: 0,
      avgWin: 0,
      avgLoss: 0,
      winLossRatio: 0,
      maxDrawdownAmount: 0,
      maxDrawdownPercent: 0,
      avgRMultiple: 0,
      expectancy: 0,
      longWinRate: 0,
      shortWinRate: 0,
      longTradesCount: 0,
      shortTradesCount: 0,
      longNetPnl: 0,
      shortNetPnl: 0,
      bestTrade: 0,
      worstTrade: 0,
      avgTradeDurationMinutes: 0,
    };
  }

  let totalNetPnl = 0;
  let totalGrossPnl = 0;
  let totalCommissions = 0;
  let totalSwaps = 0;
  let totalProfit = 0;
  let totalLoss = 0;
  let winningTrades = 0;
  let losingTrades = 0;
  let breakEvenTrades = 0;
  let totalRMultiple = 0;
  let rCount = 0;
  let bestTrade = -Infinity;
  let worstTrade = Infinity;
  let totalDurationMinutes = 0;
  let durationCount = 0;

  let longTradesCount = 0;
  let longWinningTrades = 0;
  let longNetPnl = 0;

  let shortTradesCount = 0;
  let shortWinningTrades = 0;
  let shortNetPnl = 0;

  // Sort trades chronologically for drawdown calculation
  const sortedTrades = [...closedTrades].sort((a, b) => {
    const timeA = new Date(a.exitTime || a.entryTime).getTime();
    const timeB = new Date(b.exitTime || b.entryTime).getTime();
    return timeA - timeB;
  });

  let runningEquity = initialBalance;
  let peakEquity = initialBalance;
  let maxDrawdownAmount = 0;
  let maxDrawdownPercent = 0;

  for (const trade of sortedTrades) {
    const net = trade.netPnl;
    totalNetPnl += net;
    totalGrossPnl += trade.grossPnl || 0;
    totalCommissions += trade.commission || 0;
    totalSwaps += trade.swap || 0;

    if (net > 0.001) {
      winningTrades++;
      totalProfit += net;
    } else if (net < -0.001) {
      losingTrades++;
      totalLoss += Math.abs(net);
    } else {
      breakEvenTrades++;
    }

    if (net > bestTrade) bestTrade = net;
    if (net < worstTrade) worstTrade = net;

    const r = (trade.rMultiple !== undefined && trade.rMultiple !== null && !isNaN(trade.rMultiple))
      ? trade.rMultiple
      : calculateTradeRMultiple(trade.direction, trade.entryPrice, trade.exitPrice, trade.stopLoss, trade.takeProfit, trade.status);

    if (r !== undefined && !isNaN(r)) {
      totalRMultiple += r;
      rCount++;
    }

    if (trade.entryTime && trade.exitTime) {
      const entryMs = new Date(trade.entryTime).getTime();
      const exitMs = new Date(trade.exitTime).getTime();
      const diffMin = Math.max(0, (exitMs - entryMs) / (1000 * 60));
      totalDurationMinutes += diffMin;
      durationCount++;
    }

    if (trade.direction === 'LONG') {
      longTradesCount++;
      longNetPnl += net;
      if (net > 0.001) longWinningTrades++;
    } else {
      shortTradesCount++;
      shortNetPnl += net;
      if (net > 0.001) shortWinningTrades++;
    }

    // Equity drawdown tracking
    runningEquity += net;
    if (runningEquity > peakEquity) {
      peakEquity = runningEquity;
    }
    const currentDrawdown = peakEquity - runningEquity;
    const currentDdPct = peakEquity > 0 ? (currentDrawdown / peakEquity) * 100 : 0;

    if (currentDrawdown > maxDrawdownAmount) {
      maxDrawdownAmount = currentDrawdown;
    }
    if (currentDdPct > maxDrawdownPercent) {
      maxDrawdownPercent = currentDdPct;
    }
  }

  const winRate = (winningTrades / closedTrades.length) * 100;
  const avgWin = winningTrades > 0 ? totalProfit / winningTrades : 0;
  const avgLoss = losingTrades > 0 ? totalLoss / losingTrades : 0;
  const winLossRatio = avgLoss > 0 ? avgWin / Math.abs(avgLoss) : avgWin > 0 ? Infinity : 0;
  const profitFactor =
    totalLoss > 0 ? totalProfit / totalLoss : totalProfit > 0 ? 99.99 : 0;
  const avgRMultiple = rCount > 0 ? totalRMultiple / rCount : 0;

  // Expectancy = (Win% * AvgWin) - (Loss% * AvgLoss)
  const winProb = winningTrades / closedTrades.length;
  const lossProb = losingTrades / closedTrades.length;
  const expectancy = winProb * avgWin - lossProb * avgLoss;

  const longWinRate = longTradesCount > 0 ? (longWinningTrades / longTradesCount) * 100 : 0;
  const shortWinRate =
    shortTradesCount > 0 ? (shortWinningTrades / shortTradesCount) * 100 : 0;

  return {
    totalTrades: trades.length,
    closedTrades: closedTrades.length,
    openTrades: openTrades.length,
    winningTrades,
    losingTrades,
    breakEvenTrades,
    winRate,
    totalNetPnl,
    totalGrossPnl,
    totalCommissions,
    totalSwaps,
    totalProfit,
    totalLoss,
    profitFactor,
    avgWin,
    avgLoss,
    winLossRatio,
    maxDrawdownAmount,
    maxDrawdownPercent,
    avgRMultiple,
    expectancy,
    longWinRate,
    shortWinRate,
    longTradesCount,
    shortTradesCount,
    longNetPnl,
    shortNetPnl,
    bestTrade: bestTrade === -Infinity ? 0 : bestTrade,
    worstTrade: worstTrade === Infinity ? 0 : worstTrade,
    avgTradeDurationMinutes:
      durationCount > 0 ? Math.round(totalDurationMinutes / durationCount) : 0,
  };
}

/**
 * Builds cumulative equity and drawdown curve array.
 */
export function calculateEquityCurve(
  trades: Trade[],
  initialBalance: number = 100000
): EquityPoint[] {
  const closedTrades = trades
    .filter((t) => t.status === 'CLOSED')
    .sort((a, b) => {
      const timeA = new Date(a.exitTime || a.entryTime).getTime();
      const timeB = new Date(b.exitTime || b.entryTime).getTime();
      return timeA - timeB;
    });

  const curve: EquityPoint[] = [
    {
      index: 0,
      timestamp:
        closedTrades.length > 0
          ? new Date(
              new Date(closedTrades[0].entryTime).getTime() - 3600 * 1000 * 12
            ).toISOString()
          : new Date().toISOString(),
      dateStr: 'Start',
      cumulativePnl: 0,
      equity: initialBalance,
      peakEquity: initialBalance,
      drawdownAmount: 0,
      drawdownPercent: 0,
    },
  ];

  let cumulativePnl = 0;
  let runningEquity = initialBalance;
  let peakEquity = initialBalance;

  closedTrades.forEach((trade, idx) => {
    cumulativePnl += trade.netPnl;
    runningEquity += trade.netPnl;
    if (runningEquity > peakEquity) {
      peakEquity = runningEquity;
    }
    const drawdownAmount = peakEquity - runningEquity;
    const drawdownPercent =
      peakEquity > 0 ? (drawdownAmount / peakEquity) * 100 : 0;

    const exitDate = new Date(trade.exitTime || trade.entryTime);
    const dateStr = exitDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    curve.push({
      index: idx + 1,
      timestamp: trade.exitTime || trade.entryTime,
      dateStr,
      tradeId: trade.id,
      symbol: trade.symbol,
      tradePnl: trade.netPnl,
      cumulativePnl,
      equity: runningEquity,
      peakEquity,
      drawdownAmount,
      drawdownPercent,
    });
  });

  return curve;
}

/**
 * Breakdown performance metrics by symbol.
 */
export function calculateSymbolPerformance(trades: Trade[]) {
  const map = new Map<
    string,
    {
      symbol: string;
      tradesCount: number;
      winCount: number;
      lossCount: number;
      totalNetPnl: number;
      totalProfit: number;
      totalLoss: number;
    }
  >();

  trades
    .filter((t) => t.status === 'CLOSED')
    .forEach((trade) => {
      const existing = map.get(trade.symbol) || {
        symbol: trade.symbol,
        tradesCount: 0,
        winCount: 0,
        lossCount: 0,
        totalNetPnl: 0,
        totalProfit: 0,
        totalLoss: 0,
      };

      existing.tradesCount++;
      existing.totalNetPnl += trade.netPnl;
      if (trade.netPnl > 0.001) {
        existing.winCount++;
        existing.totalProfit += trade.netPnl;
      } else if (trade.netPnl < -0.001) {
        existing.lossCount++;
        existing.totalLoss += Math.abs(trade.netPnl);
      }

      map.set(trade.symbol, existing);
    });

  return Array.from(map.values())
    .map((item) => {
      const winRate =
        item.tradesCount > 0 ? (item.winCount / item.tradesCount) * 100 : 0;
      const profitFactor =
        item.totalLoss > 0
          ? item.totalProfit / item.totalLoss
          : item.totalProfit > 0
          ? 99.99
          : 0;
      return {
        ...item,
        winRate,
        profitFactor,
      };
    })
    .sort((a, b) => b.totalNetPnl - a.totalNetPnl);
}

/**
 * Breakdown performance metrics by strategy.
 */
export function calculateStrategyPerformance(trades: Trade[]) {
  const map = new Map<
    string,
    {
      strategy: string;
      tradesCount: number;
      winCount: number;
      totalNetPnl: number;
      totalProfit: number;
      totalLoss: number;
    }
  >();

  trades
    .filter((t) => t.status === 'CLOSED')
    .forEach((trade) => {
      const strategy = trade.review?.strategy?.trim() || 'Uncategorized';
      const existing = map.get(strategy) || {
        strategy,
        tradesCount: 0,
        winCount: 0,
        totalNetPnl: 0,
        totalProfit: 0,
        totalLoss: 0,
      };

      existing.tradesCount++;
      existing.totalNetPnl += trade.netPnl;
      if (trade.netPnl > 0.001) {
        existing.winCount++;
        existing.totalProfit += trade.netPnl;
      } else if (trade.netPnl < -0.001) {
        existing.totalLoss += Math.abs(trade.netPnl);
      }

      map.set(strategy, existing);
    });

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      winRate:
        item.tradesCount > 0 ? (item.winCount / item.tradesCount) * 100 : 0,
      profitFactor:
        item.totalLoss > 0
          ? item.totalProfit / item.totalLoss
          : item.totalProfit > 0
          ? 99.99
          : 0,
    }))
    .sort((a, b) => b.totalNetPnl - a.totalNetPnl);
}

/**
 * Performance grouped by Day of the Week (Mon to Fri).
 */
export function calculateDayOfWeekPerformance(trades: Trade[]) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayStats = [1, 2, 3, 4, 5].map((d) => ({
    dayIndex: d,
    dayName: days[d],
    tradesCount: 0,
    winCount: 0,
    totalNetPnl: 0,
    totalProfit: 0,
    totalLoss: 0,
  }));

  trades
    .filter((t) => t.status === 'CLOSED')
    .forEach((trade) => {
      const date = new Date(trade.entryTime);
      const dayIndex = date.getDay();
      const target = dayStats.find((d) => d.dayIndex === dayIndex);
      if (target) {
        target.tradesCount++;
        target.totalNetPnl += trade.netPnl;
        if (trade.netPnl > 0.001) {
          target.winCount++;
          target.totalProfit += trade.netPnl;
        } else if (trade.netPnl < -0.001) {
          target.totalLoss += Math.abs(trade.netPnl);
        }
      }
    });

  return dayStats.map((item) => ({
    ...item,
    winRate:
      item.tradesCount > 0 ? (item.winCount / item.tradesCount) * 100 : 0,
  }));
}

/**
 * Performance grouped by week for bar chart.
 */
export function calculateWeeklyPerformance(trades: Trade[]) {
  const map = new Map<string, { weekLabel: string; netPnl: number; count: number; date: Date }>();

  trades
    .filter((t) => t.status === 'CLOSED')
    .forEach((trade) => {
      const d = new Date(trade.exitTime || trade.entryTime);
      // Week starting Monday
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const startOfWeek = new Date(d.setDate(diff));
      const key = `${startOfWeek.getFullYear()}-W${Math.ceil(startOfWeek.getDate() / 7)}`;
      const label = startOfWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

      const existing = map.get(key) || { weekLabel: `Wk of ${label}`, netPnl: 0, count: 0, date: startOfWeek };
      existing.netPnl += trade.netPnl;
      existing.count++;
      map.set(key, existing);
    });

  return Array.from(map.values()).sort((a, b) => a.date.getTime() - b.date.getTime());
}

/**
 * Map of daily performance by YYYY-MM-DD for Calendar view.
 */
export function calculateDailyPerformanceMap(trades: Trade[]): Map<string, { netPnl: number; count: number; trades: Trade[] }> {
  const map = new Map<string, { netPnl: number; count: number; trades: Trade[] }>();

  trades.forEach((trade) => {
    const dateStr = (trade.exitTime || trade.entryTime).split('T')[0];
    const existing = map.get(dateStr) || { netPnl: 0, count: 0, trades: [] };
    if (trade.status === 'CLOSED') {
      existing.netPnl += trade.netPnl || 0;
    }
    existing.count++;
    existing.trades.push(trade);
    map.set(dateStr, existing);
  });

  return map;
}

/**
 * Distribution buckets of P&L results.
 */
export function calculateDistributionBuckets(trades: Trade[]) {
  const closed = trades.filter((t) => t.status === 'CLOSED');
  if (closed.length === 0) return [];

  const buckets = [
    { label: '< -$1,000', min: -Infinity, max: -1000, count: 0, pnl: 0 },
    { label: '-$1,000 to -$500', min: -1000, max: -500, count: 0, pnl: 0 },
    { label: '-$500 to -$100', min: -500, max: -100, count: 0, pnl: 0 },
    { label: '-$100 to $0', min: -100, max: 0, count: 0, pnl: 0 },
    { label: '$0 to +$100', min: 0, max: 100, count: 0, pnl: 0 },
    { label: '+$100 to +$500', min: 100, max: 500, count: 0, pnl: 0 },
    { label: '+$500 to +$1,000', min: 500, max: 1000, count: 0, pnl: 0 },
    { label: '> +$1,000', min: 1000, max: Infinity, count: 0, pnl: 0 },
  ];

  closed.forEach((t) => {
    const val = t.netPnl;
    for (const b of buckets) {
      if (val >= b.min && val < b.max) {
        b.count++;
        b.pnl += val;
        break;
      }
    }
  });

  return buckets;
}

// FORMATTERS

export function formatCurrency(amount: number, currency: string = 'USD'): string {
  const isNegative = amount < -0.001;
  const abs = Math.abs(amount);

  // Validate ISO 4217 currency code (strictly 3 alphabetic characters)
  const safeCurrency =
    currency && typeof currency === 'string' && /^[A-Za-z]{3}$/.test(currency.trim())
      ? currency.trim().toUpperCase()
      : 'USD';

  try {
    const formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(abs);

    if (isNegative) {
      return `-${formatted}`;
    }
    return formatted;
  } catch {
    const fallback = abs.toFixed(2);
    return isNegative ? `-$${fallback}` : `$${fallback}`;
  }
}

export function formatNumber(value: number, decimals: number = 2): string {
  const isNegative = value < -0.001;
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return isNegative ? `-${formatted}` : formatted;
}

export function formatPercent(value: number, decimals: number = 1): string {
  return `${value.toFixed(decimals)}%`;
}

export function formatPrice(price: number, symbol?: string): string {
  if (price === undefined || price === null || isNaN(price)) return '—';
  const sym = (symbol || '').toUpperCase().trim();

  // JPY crosses (USDJPY, EURJPY, GBPJPY, etc.) - standard 3 decimal pipettes
  if (sym.includes('JPY')) {
    return price.toFixed(3);
  }

  // Gold & Precious metals (XAUUSD, XAUEUR, GOLD) - 2 decimals
  if (sym.includes('XAU') || sym.includes('GOLD') || sym.includes('XAG') || sym.includes('SILVER')) {
    return price.toFixed(2);
  }

  // Crypto assets (BTCUSD, BTC, ETHUSD, ETH, SOL) - 2 decimals
  if (sym.includes('BTC') || sym.includes('ETH') || sym.includes('SOL') || sym.includes('CRYPTO')) {
    return price.toFixed(2);
  }

  // Major Indices (US30, NAS100, US100, US500, SPX, GER40, DAX) - 2 decimals
  if (
    sym.includes('30') ||
    sym.includes('100') ||
    sym.includes('500') ||
    sym.includes('NAS') ||
    sym.includes('DOW') ||
    sym.includes('SPX') ||
    sym.includes('DAX') ||
    sym.includes('GER')
  ) {
    return price.toFixed(2);
  }

  // Standard Forex pairs (EURUSD, GBPUSD, AUDUSD, etc. price < 10) - 5 decimal pipettes
  if (price < 10) {
    return price.toFixed(5);
  }

  // Default fallback
  return price.toFixed(2);
}

/**
 * Calculates realized R-Multiple (for closed trades) or planned R:R (for open trades).
 *
 * For CLOSED trades with Stop Loss:
 *   Risk = |entryPrice - stopLoss|
 *   Reward = direction === 'LONG' ? exitPrice - entryPrice : entryPrice - exitPrice
 *   R = Reward / Risk
 *
 * For OPEN trades with Stop Loss and Take Profit:
 *   Risk = |entryPrice - stopLoss|
 *   Target = |takeProfit - entryPrice|
 *   R = Target / Risk
 */
export function calculateTradeRMultiple(
  direction: 'LONG' | 'SHORT',
  entryPrice: number,
  exitPrice?: number,
  stopLoss?: number,
  takeProfit?: number,
  status: 'OPEN' | 'CLOSED' = 'CLOSED'
): number | undefined {
  if (!entryPrice || isNaN(entryPrice) || entryPrice <= 0) return undefined;

  // Realized R-Multiple for CLOSED trades
  if (status === 'CLOSED') {
    if (exitPrice === undefined || exitPrice === null || isNaN(exitPrice)) return undefined;
    if (stopLoss !== undefined && stopLoss !== null && !isNaN(stopLoss) && stopLoss > 0) {
      const risk = Math.abs(entryPrice - stopLoss);
      if (risk > 0.0000001) {
        const reward = direction === 'LONG' ? exitPrice - entryPrice : entryPrice - exitPrice;
        return parseFloat((reward / risk).toFixed(2));
      }
    }
    return undefined;
  }

  // Planned R:R for OPEN trades with SL & TP
  if (
    stopLoss !== undefined &&
    stopLoss !== null &&
    !isNaN(stopLoss) &&
    stopLoss > 0 &&
    takeProfit !== undefined &&
    takeProfit !== null &&
    !isNaN(takeProfit) &&
    takeProfit > 0
  ) {
    const risk = Math.abs(entryPrice - stopLoss);
    const target = Math.abs(takeProfit - entryPrice);
    if (risk > 0.0000001) {
      return parseFloat((target / risk).toFixed(2));
    }
  }

  return undefined;
}

export function formatRMultiple(r?: number): string {
  if (r === undefined || r === null || isNaN(r)) return '—';
  const prefix = r > 0 ? '+' : '';
  return `${prefix}${r.toFixed(2)}R`;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return '0s';
  }
  const totalSeconds = Math.round(minutes * 60);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (hours < 24) {
    return remMinutes > 0 ? `${hours}h ${remMinutes}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

export const TRADE_GRADES: { grade: TradeGrade; score: number }[] = [
  { grade: 'A+', score: 5 },
  { grade: 'A', score: 4 },
  { grade: 'B', score: 3 },
  { grade: 'C', score: 2 },
  { grade: 'D', score: 1 },
];

export function gradeToScore(grade?: TradeGrade | string | null): number {
  if (!grade) return 4;
  const normalized = String(grade).trim().toUpperCase();
  const found = TRADE_GRADES.find((g) => g.grade === normalized);
  return found ? found.score : 4;
}

export function scoreToGrade(score?: number | string | null, explicitGrade?: TradeGrade | string | null): TradeGrade {
  if (explicitGrade) {
    const normalized = String(explicitGrade).trim().toUpperCase() as TradeGrade;
    if (TRADE_GRADES.some((g) => g.grade === normalized)) {
      return normalized;
    }
  }
  const num = Number(score);
  if (!isNaN(num) && num >= 1 && num <= 5) {
    const rounded = Math.round(num);
    const found = TRADE_GRADES.find((g) => g.score === rounded);
    if (found) return found.grade;
  }
  return 'A';
}
