import { Trade, TradeDirection, TradeStatus } from '../types';
import { calculateTradeRMultiple } from './calculations';

export interface ParsedMt5TradeRow {
  mt5Ticket: string;
  symbol: string;
  direction: TradeDirection;
  status: TradeStatus;
  entryTime: string;
  exitTime?: string;
  entryPrice: number;
  exitPrice?: number;
  volume: number;
  stopLoss?: number;
  takeProfit?: number;
  commission: number;
  swap: number;
  grossPnl: number;
  netPnl: number;
  rMultiple?: number;
  notes?: string;
}

export interface Mt5ParseResult {
  format: 'HTML' | 'CSV';
  trades: ParsedMt5TradeRow[];
  skippedRows: number;
  warnings: string[];
}

/**
 * Decodes ArrayBuffer handling UTF-16LE/BE (common in MetaTrader 5 HTML reports) and UTF-8 BOM.
 */
export function decodeTextFileBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }

  // Heuristic for UTF-16LE without BOM (common in Windows/MT5 exports)
  const sampleLen = Math.min(bytes.length, 200);
  if (sampleLen >= 8) {
    let oddZeroCount = 0;
    let evenZeroCount = 0;
    for (let i = 0; i < sampleLen; i++) {
      if (bytes[i] === 0) {
        if (i % 2 === 1) oddZeroCount++;
        else evenZeroCount++;
      }
    }
    if (oddZeroCount > sampleLen * 0.25 && evenZeroCount < sampleLen * 0.05) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (evenZeroCount > sampleLen * 0.25 && oddZeroCount < sampleLen * 0.05) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
  }

  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Cleans MT5 localized numeric strings (e.g. "1 250.45", "-12\u00a0340,50", "$100.00").
 */
export function parseMt5Number(raw: string | undefined | null): number | undefined {
  if (!raw) return undefined;
  let cleaned = raw
    .replace(/[\u00a0\u2009\u202f\s]/g, '')
    .replace(/[$€£¥]/g, '')
    .trim();

  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned === 'N/A') return undefined;

  // Handle European comma decimal (e.g. "1.250,50" or "125,50") vs US ("1,250.50")
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 5) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : undefined;
}

/**
 * Parses MT5 timestamps ("2026.11.15 14:32:05", "2026-11-15 14:32:05", "15.11.2026 14:32", ISO) into UTC ISO string.
 */
export function parseMt5Timestamp(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || trimmed === '—') return undefined;

  // Match YYYY.MM.DD HH:MM(:SS(.ms))? or YYYY-MM-DD HH:MM(:SS(.ms))?
  const ymdMatch = trimmed.match(
    /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d+))?)?)?(?:\s*(Z|[+-]\d{2}:?\d{2}))?$/i
  );
  if (ymdMatch) {
    const [, y, m, d, hh = '00', mm = '00', ss = '00', msRaw, tz] = ymdMatch;
    if (tz) {
      const parsed = new Date(trimmed.replace(/\./g, '-').replace(' ', 'T'));
      return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
    }
    const ms = msRaw ? Number(msRaw.slice(0, 3).padEnd(3, '0')) : 0;
    const utcMs = Date.UTC(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss),
      ms
    );
    const dt = new Date(utcMs);
    return isNaN(dt.getTime()) ? undefined : dt.toISOString();
  }

  // Match DD.MM.YYYY HH:MM(:SS)?
  const dmyMatch = trimmed.match(
    /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[T\s]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (dmyMatch) {
    const [, d, m, y, hh = '00', mm = '00', ss = '00'] = dmyMatch;
    const utcMs = Date.UTC(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss)
    );
    const dt = new Date(utcMs);
    return isNaN(dt.getTime()) ? undefined : dt.toISOString();
  }

  const fallback = new Date(trimmed);
  return isNaN(fallback.getTime()) ? undefined : fallback.toISOString();
}

function normalizeHeaderName(cell: string): string {
  return cell
    .toLowerCase()
    .replace(/[\u00a0\s]+/g, ' ')
    .replace(/\s*\/\s*/g, '/')
    .trim();
}

function parseDirection(raw: string | undefined | null): TradeDirection | null {
  if (!raw) return null;
  const val = raw.toLowerCase().trim();
  if (
    val === 'buy' ||
    val === 'long' ||
    val.startsWith('buy ') ||
    val.includes('buy limit') ||
    val.includes('buy stop')
  ) {
    // Skip pending order types like "buy limit" if clearly non-position
    if (val.includes('limit') || val.includes('stop')) return null;
    return 'LONG';
  }
  if (
    val === 'sell' ||
    val === 'short' ||
    val.startsWith('sell ') ||
    val.includes('sell limit') ||
    val.includes('sell stop')
  ) {
    if (val.includes('limit') || val.includes('stop')) return null;
    return 'SHORT';
  }
  return null;
}

interface ColumnMap {
  ticketIdx: number;
  symbolIdx: number;
  typeIdx: number;
  volumeIdx: number;
  entryTimeIdx: number;
  exitTimeIdx: number;
  entryPriceIdx: number;
  exitPriceIdx: number;
  slIdx: number;
  tpIdx: number;
  commissionIdx: number;
  feeIdx: number;
  swapIdx: number;
  profitIdx: number;
  netPnlIdx: number;
  statusIdx: number;
  commentIdx: number;
  dealDirIdx: number; // MT5 Deals "Direction": in / out / in/out
  orderIdx: number;
}

function buildColumnMap(headers: string[]): ColumnMap {
  const norm = headers.map(normalizeHeaderName);

  const map: ColumnMap = {
    ticketIdx: -1,
    symbolIdx: -1,
    typeIdx: -1,
    volumeIdx: -1,
    entryTimeIdx: -1,
    exitTimeIdx: -1,
    entryPriceIdx: -1,
    exitPriceIdx: -1,
    slIdx: -1,
    tpIdx: -1,
    commissionIdx: -1,
    feeIdx: -1,
    swapIdx: -1,
    profitIdx: -1,
    netPnlIdx: -1,
    statusIdx: -1,
    commentIdx: -1,
    dealDirIdx: -1,
    orderIdx: -1,
  };

  for (let i = 0; i < norm.length; i++) {
    const h = norm[i];
    if (!h) continue;

    if (
      map.ticketIdx === -1 &&
      (h === 'position' ||
        h === 'ticket' ||
        h === 'position id' ||
        h === 'position_id' ||
        h === 'mt5_ticket' ||
        h === 'mt5 ticket' ||
        h === 'deal' ||
        h === 'trade id' ||
        h === 'id')
    ) {
      map.ticketIdx = i;
    } else if (h === 'position' || h === 'ticket') {
      map.ticketIdx = i;
    }

    if (map.orderIdx === -1 && (h === 'order' || h === 'order id')) {
      map.orderIdx = i;
    }

    if (
      map.symbolIdx === -1 &&
      (h === 'symbol' || h === 'instrument' || h === 'pair' || h === 'item' || h === 'asset')
    ) {
      map.symbolIdx = i;
    }

    if (map.typeIdx === -1 && (h === 'type' || h === 'side' || h === 'cmd' || h === 'action')) {
      map.typeIdx = i;
    }

    if (h === 'direction') {
      // MT5 Deals uses "Direction" for in/out while custom CSVs use "Direction" for LONG/SHORT
      if (map.dealDirIdx === -1) map.dealDirIdx = i;
      if (map.typeIdx === -1) map.typeIdx = i;
    }

    if (
      map.volumeIdx === -1 &&
      (h === 'volume' || h === 'lots' || h === 'lot' || h === 'quantity' || h === 'qty' || h === 'size' || h === 'volume (lots)')
    ) {
      map.volumeIdx = i;
    }

    // Time columns: MT5 Positions has two "Time" columns (open time, close time)
    if (h === 'open time' || h === 'entry time' || h === 'opened at' || h === 'open_time' || h === 'entry_time') {
      map.entryTimeIdx = i;
    } else if (h === 'close time' || h === 'exit time' || h === 'closed at' || h === 'close_time' || h === 'exit_time') {
      map.exitTimeIdx = i;
    } else if (h === 'time' || h === 'date' || h === 'open date') {
      if (map.entryTimeIdx === -1) map.entryTimeIdx = i;
      else if (map.exitTimeIdx === -1) map.exitTimeIdx = i;
    }

    // Price columns: MT5 Positions has two "Price" columns (entry price, exit price)
    if (h === 'open price' || h === 'entry price' || h === 'open_price' || h === 'entry_price') {
      map.entryPriceIdx = i;
    } else if (h === 'close price' || h === 'exit price' || h === 'close_price' || h === 'exit_price') {
      map.exitPriceIdx = i;
    } else if (h === 'price') {
      if (map.entryPriceIdx === -1) map.entryPriceIdx = i;
      else if (map.exitPriceIdx === -1) map.exitPriceIdx = i;
    }

    if (map.slIdx === -1 && (h === 's/l' || h === 'sl' || h === 'stop loss' || h === 'stop_loss' || h === 'stoploss')) {
      map.slIdx = i;
    }

    if (map.tpIdx === -1 && (h === 't/p' || h === 'tp' || h === 'take profit' || h === 'take_profit' || h === 'takeprofit')) {
      map.tpIdx = i;
    }

    if (map.commissionIdx === -1 && (h === 'commission' || h === 'commissions' || h === 'comm')) {
      map.commissionIdx = i;
    }

    if (map.feeIdx === -1 && (h === 'fee' || h === 'fees')) {
      map.feeIdx = i;
    }

    if (map.swapIdx === -1 && (h === 'swap' || h === 'swaps')) {
      map.swapIdx = i;
    }

    if (map.netPnlIdx === -1 && (h === 'net pnl' || h === 'net_pnl' || h === 'net pnl (usd)' || h === 'net profit')) {
      map.netPnlIdx = i;
    }

    if (map.profitIdx === -1 && (h === 'profit' || h === 'pnl' || h === 'gross pnl' || h === 'p/l' || h === 'pl')) {
      map.profitIdx = i;
    }

    if (map.statusIdx === -1 && h === 'status') {
      map.statusIdx = i;
    }

    if (map.commentIdx === -1 && (h === 'comment' || h === 'notes' || h === 'note')) {
      map.commentIdx = i;
    }
  }

  return map;
}

function isUsefulPositionHeader(headers: string[]): boolean {
  const norm = headers.map(normalizeHeaderName);
  const hasSymbol = norm.some((h) => h === 'symbol' || h === 'instrument' || h === 'pair' || h === 'item');
  const hasVolumeOrPrice = norm.some(
    (h) => h === 'volume' || h === 'lots' || h === 'quantity' || h === 'price' || h === 'entry price' || h === 'open price'
  );
  return hasSymbol && hasVolumeOrPrice;
}

function rowToParsedTrade(cells: string[], cols: ColumnMap, allowMissingTicketFallback: boolean): ParsedMt5TradeRow | null {
  const rawSymbol = cols.symbolIdx >= 0 ? (cells[cols.symbolIdx] || '').trim() : '';
  const symbol = rawSymbol.toUpperCase().replace(/[^A-Z0-9._-]/g, '');
  if (!symbol) return null;

  // Direction
  let direction = cols.typeIdx >= 0 ? parseDirection(cells[cols.typeIdx]) : null;
  if (!direction && cols.dealDirIdx >= 0 && cols.dealDirIdx !== cols.typeIdx) {
    direction = parseDirection(cells[cols.dealDirIdx]);
  }
  if (!direction) return null;

  const entryTime = cols.entryTimeIdx >= 0 ? parseMt5Timestamp(cells[cols.entryTimeIdx]) : undefined;
  const exitTime = cols.exitTimeIdx >= 0 ? parseMt5Timestamp(cells[cols.exitTimeIdx]) : undefined;
  if (!entryTime) return null;

  const entryPrice = cols.entryPriceIdx >= 0 ? parseMt5Number(cells[cols.entryPriceIdx]) : undefined;
  if (entryPrice === undefined || entryPrice <= 0) return null;

  const exitPrice = cols.exitPriceIdx >= 0 ? parseMt5Number(cells[cols.exitPriceIdx]) : undefined;
  const volume = cols.volumeIdx >= 0 ? parseMt5Number(cells[cols.volumeIdx]) : undefined;
  const validVolume = volume !== undefined && volume > 0 ? volume : 1.0;

  const stopLossRaw = cols.slIdx >= 0 ? parseMt5Number(cells[cols.slIdx]) : undefined;
  const takeProfitRaw = cols.tpIdx >= 0 ? parseMt5Number(cells[cols.tpIdx]) : undefined;
  const stopLoss = stopLossRaw && stopLossRaw > 0 ? stopLossRaw : undefined;
  const takeProfit = takeProfitRaw && takeProfitRaw > 0 ? takeProfitRaw : undefined;

  const rawComm =
    (cols.commissionIdx >= 0 ? parseMt5Number(cells[cols.commissionIdx]) : undefined) ?? 0;
  const rawFee = (cols.feeIdx >= 0 ? parseMt5Number(cells[cols.feeIdx]) : undefined) ?? 0;
  const signedCommission = rawComm + rawFee;
  const commission = Number(Math.abs(signedCommission).toFixed(2));

  const swap = Number(((cols.swapIdx >= 0 ? parseMt5Number(cells[cols.swapIdx]) : undefined) ?? 0).toFixed(2));

  const explicitNet = cols.netPnlIdx >= 0 ? parseMt5Number(cells[cols.netPnlIdx]) : undefined;
  const rawProfit = cols.profitIdx >= 0 ? parseMt5Number(cells[cols.profitIdx]) : undefined;

  const rawStatus = cols.statusIdx >= 0 ? (cells[cols.statusIdx] || '').trim().toUpperCase() : '';
  const status: TradeStatus =
    rawStatus === 'OPEN'
      ? 'OPEN'
      : rawStatus === 'CLOSED'
      ? 'CLOSED'
      : exitTime && exitPrice !== undefined && exitPrice > 0
      ? 'CLOSED'
      : 'OPEN';

  let grossPnl = 0;
  let netPnl = 0;
  if (status === 'CLOSED') {
    if (explicitNet !== undefined) {
      netPnl = Number(explicitNet.toFixed(2));
      grossPnl = rawProfit !== undefined ? Number(rawProfit.toFixed(2)) : netPnl;
    } else if (rawProfit !== undefined) {
      grossPnl = Number(rawProfit.toFixed(2));
      // In MT5 reports, commission is negative (-7.00) and profit is gross before commission & swap
      const commDelta = signedCommission <= 0 ? signedCommission : -signedCommission;
      netPnl = Number((grossPnl + commDelta + swap).toFixed(2));
    }
  }

  let ticket = '';
  if (cols.ticketIdx >= 0) {
    ticket = (cells[cols.ticketIdx] || '').trim();
  }
  if (!ticket && cols.orderIdx >= 0) {
    ticket = (cells[cols.orderIdx] || '').trim();
  }
  if (!ticket) {
    if (!allowMissingTicketFallback) return null;
    ticket = `mt5_${symbol}_${direction}_${entryTime}_${entryPrice}_${validVolume}`;
  }

  const rMultiple = calculateTradeRMultiple(
    direction,
    entryPrice,
    exitPrice,
    stopLoss,
    takeProfit,
    status
  );

  const notesRaw = cols.commentIdx >= 0 ? (cells[cols.commentIdx] || '').trim() : '';

  return {
    mt5Ticket: ticket,
    symbol,
    direction,
    status,
    entryTime,
    exitTime: status === 'CLOSED' ? exitTime : undefined,
    entryPrice,
    exitPrice: status === 'CLOSED' ? exitPrice : undefined,
    volume: validVolume,
    stopLoss,
    takeProfit,
    commission,
    swap,
    grossPnl,
    netPnl,
    rMultiple,
    notes: notesRaw || undefined,
  };
}

/**
 * Parses an HTML Trade History Report exported by MetaTrader 5 safely using DOMParser.
 */
export function parseMt5HtmlHistory(htmlText: string): Mt5ParseResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const rows = Array.from(doc.querySelectorAll('tr'));

  const trades: ParsedMt5TradeRow[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  let currentSection: 'NONE' | 'POSITIONS' | 'OPEN_POSITIONS' | 'ORDERS' | 'DEALS' | 'OTHER' = 'NONE';
  let activeCols: ColumnMap | null = null;
  let foundPositionsSection = false;

  // Fallback collection if report only contains Deals
  const dealFallbackRows: { cells: string[]; cols: ColumnMap }[] = [];

  for (const tr of rows) {
    const cellNodes = Array.from(tr.querySelectorAll('th, td'));
    if (cellNodes.length === 0) continue;

    // MT5 puts hidden spacer or section title rows spanning multiple columns
    const cells = cellNodes.map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim());
    const nonEmpty = cells.filter(Boolean);
    if (nonEmpty.length === 0) continue;

    // Detect MT5 Report Section Headings (usually single merged cell like "Positions", "Open Positions", "Orders", "Deals")
    if (nonEmpty.length === 1 || cellNodes.some((el) => Number(el.getAttribute('colspan') || '1') >= 5)) {
      const heading = nonEmpty[0].toLowerCase();
      if (heading === 'positions' || heading.includes('closed positions') || heading === 'پوزیشن‌ها') {
        currentSection = 'POSITIONS';
        foundPositionsSection = true;
        activeCols = null;
        continue;
      }
      if (heading === 'open positions') {
        currentSection = 'OPEN_POSITIONS';
        foundPositionsSection = true;
        activeCols = null;
        continue;
      }
      if (heading === 'orders' || heading.startsWith('orders')) {
        currentSection = 'ORDERS';
        activeCols = null;
        continue;
      }
      if (heading === 'deals' || heading.startsWith('deals')) {
        currentSection = 'DEALS';
        activeCols = null;
        continue;
      }
      if (
        heading.startsWith('results') ||
        heading.startsWith('summary') ||
        heading.startsWith('balance:') ||
        heading.startsWith('total')
      ) {
        currentSection = 'OTHER';
        activeCols = null;
        continue;
      }
    }

    // Detect table header rows (either <th> or bold MT5 header row containing Symbol + Price/Volume)
    const isThRow = cellNodes.every((el) => el.tagName.toLowerCase() === 'th');
    if ((isThRow || !activeCols) && isUsefulPositionHeader(cells)) {
      const candidateCols = buildColumnMap(cells);
      const normHeaders = cells.map(normalizeHeaderName);
      if (normHeaders.includes('deal') && normHeaders.includes('direction') && !foundPositionsSection) {
        currentSection = 'DEALS';
      } else if (normHeaders.includes('order') && normHeaders.includes('state') && !normHeaders.includes('profit')) {
        currentSection = 'ORDERS';
      } else if (currentSection === 'NONE') {
        currentSection = 'POSITIONS';
      }
      activeCols = candidateCols;
      continue;
    }

    if (!activeCols) continue;
    if (currentSection === 'ORDERS' || currentSection === 'OTHER') continue;

    // Skip MT5 summary/footer rows inside table
    const firstNonEmpty = nonEmpty[0].toLowerCase();
    if (
      firstNonEmpty.startsWith('total') ||
      firstNonEmpty.startsWith('balance') ||
      firstNonEmpty.startsWith('credit')
    ) {
      continue;
    }

    if (currentSection === 'DEALS') {
      if (!foundPositionsSection) {
        dealFallbackRows.push({ cells, cols: activeCols });
      }
      continue;
    }

    const parsed = rowToParsedTrade(cells, activeCols, false);
    if (parsed) {
      if (currentSection === 'OPEN_POSITIONS') {
        parsed.status = 'OPEN';
        parsed.exitTime = undefined;
        parsed.exitPrice = undefined;
        parsed.netPnl = 0;
        parsed.grossPnl = 0;
      }
      trades.push(parsed);
    } else if (cells.length >= 4) {
      skippedRows++;
    }
  }

  // If HTML report had no Positions section but had a Deals table, pair/import closed 'out' deals
  if (trades.length === 0 && dealFallbackRows.length > 0) {
    const openBySymbolAndOrder = new Map<string, { time: string; price: number }>();
    for (const item of dealFallbackRows) {
      const { cells, cols } = item;
      const dealDir = cols.dealDirIdx >= 0 ? (cells[cols.dealDirIdx] || '').toLowerCase().trim() : '';
      const rawType = cols.typeIdx >= 0 ? parseDirection(cells[cols.typeIdx]) : null;
      if (!rawType) continue;

      const sym = (cols.symbolIdx >= 0 ? cells[cols.symbolIdx] : '').toUpperCase().trim();
      const tStr = cols.entryTimeIdx >= 0 ? parseMt5Timestamp(cells[cols.entryTimeIdx]) : undefined;
      const pNum = cols.entryPriceIdx >= 0 ? parseMt5Number(cells[cols.entryPriceIdx]) : undefined;

      if (dealDir === 'in' && sym && tStr && pNum) {
        openBySymbolAndOrder.set(sym, { time: tStr, price: pNum });
        continue;
      }

      if (dealDir === 'out' || dealDir === 'in/out' || dealDir === '') {
        const parsed = rowToParsedTrade(cells, cols, true);
        if (parsed) {
          const matchingIn = openBySymbolAndOrder.get(parsed.symbol);
          if (dealDir === 'out' && matchingIn) {
            parsed.exitTime = parsed.entryTime;
            parsed.exitPrice = parsed.entryPrice;
            parsed.entryTime = matchingIn.time;
            parsed.entryPrice = matchingIn.price;
            parsed.status = 'CLOSED';
            // Reverse direction if MT5 out-deal shows closing side
            parsed.direction = parsed.direction === 'LONG' ? 'SHORT' : 'LONG';
            openBySymbolAndOrder.delete(parsed.symbol);
          }
          trades.push(parsed);
        }
      }
    }
  }

  if (trades.length === 0) {
    warnings.push('No valid MT5 trade rows detected in HTML report.');
  }

  return {
    format: 'HTML',
    trades,
    skippedRows,
    warnings,
  };
}

function detectCsvDelimiter(headerLine: string): string {
  const counts = {
    '\t': (headerLine.match(/\t/g) || []).length,
    ';': (headerLine.match(/;/g) || []).length,
    ',': (headerLine.match(/,/g) || []).length,
  };
  if (counts['\t'] >= counts[';'] && counts['\t'] >= counts[','] && counts['\t'] > 0) return '\t';
  if (counts[';'] > counts[','] && counts[';'] > 0) return ';';
  return ',';
}

function splitCsvLines(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Parses a CSV/TSV trade history file exported from MetaTrader 5.
 */
export function parseMt5CsvHistory(csvText: string): Mt5ParseResult {
  const firstNonEmptyLine =
    csvText.split(/\r?\n/).find((line) => line.trim().length > 0) || '';
  const delimiter = detectCsvDelimiter(firstNonEmptyLine);
  const rawRows = splitCsvLines(csvText, delimiter);

  const trades: ParsedMt5TradeRow[] = [];
  const warnings: string[] = [];
  let skippedRows = 0;

  let cols: ColumnMap | null = null;
  let headerRowIdx = -1;

  for (let i = 0; i < Math.min(rawRows.length, 30); i++) {
    if (isUsefulPositionHeader(rawRows[i])) {
      cols = buildColumnMap(rawRows[i]);
      headerRowIdx = i;
      break;
    }
  }

  if (!cols || headerRowIdx === -1) {
    return {
      format: 'CSV',
      trades: [],
      skippedRows: rawRows.length,
      warnings: ['Missing required MT5 CSV header columns (Symbol, Type/Direction, Volume, Price, Time).'],
    };
  }

  for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
    const cells = rawRows[i];
    if (cells.length === 0) continue;

    // Skip repeated header or section footer rows
    const first = (cells[0] || '').toLowerCase();
    if (first.startsWith('total') || first.startsWith('balance') || first.startsWith('summary')) {
      continue;
    }

    const parsed = rowToParsedTrade(cells, cols, true);
    if (parsed) {
      trades.push(parsed);
    } else {
      skippedRows++;
    }
  }

  if (trades.length === 0) {
    warnings.push('No valid MT5 trade rows detected in CSV file.');
  }

  return {
    format: 'CSV',
    trades,
    skippedRows,
    warnings,
  };
}

/**
 * Parses an uploaded MetaTrader 5 CSV or HTML file cleanly into normalized trade objects.
 */
export async function parseMt5HistoryFile(file: File): Promise<Mt5ParseResult> {
  const buffer = await file.arrayBuffer();
  const text = decodeTextFileBuffer(buffer);
  const lowerName = file.name.toLowerCase();
  const trimmedStart = text.trimStart().slice(0, 300).toLowerCase();

  const looksLikeHtml =
    lowerName.endsWith('.html') ||
    lowerName.endsWith('.htm') ||
    trimmedStart.startsWith('<!doctype') ||
    trimmedStart.startsWith('<html') ||
    trimmedStart.includes('<table');

  if (looksLikeHtml) {
    return parseMt5HtmlHistory(text);
  }
  return parseMt5CsvHistory(text);
}

/**
 * Converts a parsed MT5 row to a Trade creation payload (strictly trades only, no screenshots or candles).
 */
export function mt5ParsedRowToTradePayload(
  row: ParsedMt5TradeRow,
  journalId: string
): Omit<Trade, 'id' | 'createdAt' | 'updatedAt'> {
  const events: Trade['events'] = [
    {
      id: `ev-mt5-open-${row.mt5Ticket}`,
      timestamp: row.entryTime,
      type: 'ORDER_OPEN',
      price: row.entryPrice,
      volume: row.volume,
      sl: row.stopLoss,
      tp: row.takeProfit,
      note: `Imported from MT5 (#${row.mt5Ticket})`,
    },
  ];

  if (row.status === 'CLOSED' && row.exitTime) {
    events.push({
      id: `ev-mt5-close-${row.mt5Ticket}`,
      timestamp: row.exitTime,
      type: 'POSITION_CLOSED',
      price: row.exitPrice,
      volume: row.volume,
      realizedPnl: row.netPnl,
      note: `Closed MT5 (#${row.mt5Ticket})`,
    });
  }

  return {
    journalId,
    symbol: row.symbol,
    direction: row.direction,
    status: row.status,
    entryTime: row.entryTime,
    exitTime: row.exitTime,
    entryPrice: row.entryPrice,
    exitPrice: row.exitPrice,
    volume: row.volume,
    stopLoss: row.stopLoss,
    takeProfit: row.takeProfit,
    commission: row.commission,
    swap: row.swap,
    grossPnl: row.grossPnl,
    netPnl: row.netPnl,
    rMultiple: row.rMultiple,
    mt5Ticket: row.mt5Ticket,
    source: 'MT5_EA',
    events,
    screenshots: [], // Strictly trades only (no screenshots)
    notes: row.notes,
    reviewComplete: false,
    review: {
      isComplete: false,
      strategy: '',
      marketConditions: 'Trending Bullish',
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
    },
  };
}
