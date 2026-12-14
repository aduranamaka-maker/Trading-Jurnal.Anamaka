import { Trade } from '../types';
import { tradeRepository } from './tradeRepository';
import { mt5ParsedRowToTradePayload, parseMt5HistoryFile } from '../utils/mt5HistoryParser';
import { translateStatic } from '../i18n/staticTranslate';

const MAX_MT5_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface Mt5ImportSummary {
  format: 'HTML' | 'CSV';
  totalParsed: number;
  importedCount: number;
  skippedDuplicatesCount: number;
  skippedInvalidCount: number;
}

function normalizeTicket(ticket?: string | null): string {
  return String(ticket || '').trim().toLowerCase();
}

/**
 * Imports MetaTrader 5 trade history (CSV or HTML) into a chosen journal.
 * - Deduplicates strictly by `mt5Ticket` against existing trades in the target journal and within the file.
 * - Imports trades only (no screenshots, no candles).
 */
export async function importMt5HistoryToJournal(
  file: File,
  targetJournalId: string,
  existingTrades: Trade[],
  onProgress?: (processed: number, total: number) => void
): Promise<Mt5ImportSummary> {
  if (!targetJournalId || targetJournalId === 'all') {
    throw new Error(translateStatic('settings.mt5ImportNeedJournal'));
  }

  if (file.size > MAX_MT5_FILE_BYTES) {
    throw new Error(translateStatic('settings.mt5ImportTooLarge'));
  }

  const parsed = await parseMt5HistoryFile(file);
  if (parsed.trades.length === 0) {
    throw new Error(
      parsed.warnings[0] || translateStatic('settings.mt5ImportNoTrades')
    );
  }

  // Collect existing ticket IDs inside the target journal to prevent duplicates
  const existingTickets = new Set<string>();
  for (const t of existingTrades) {
    if (t.journalId === targetJournalId && t.mt5Ticket) {
      const norm = normalizeTicket(t.mt5Ticket);
      if (norm) existingTickets.add(norm);
    }
  }

  const seenInFile = new Set<string>();
  const toInsert = [];
  let skippedDuplicatesCount = 0;

  for (const row of parsed.trades) {
    const normTicket = normalizeTicket(row.mt5Ticket);
    if (!normTicket || existingTickets.has(normTicket) || seenInFile.has(normTicket)) {
      skippedDuplicatesCount++;
      continue;
    }
    seenInFile.add(normTicket);
    toInsert.push(row);
  }

  let importedCount = 0;
  for (let i = 0; i < toInsert.length; i++) {
    const payload = mt5ParsedRowToTradePayload(toInsert[i], targetJournalId);
    await tradeRepository.createTrade(payload);
    importedCount++;
    onProgress?.(i + 1, toInsert.length);
  }

  return {
    format: parsed.format,
    totalParsed: parsed.trades.length,
    importedCount,
    skippedDuplicatesCount,
    skippedInvalidCount: parsed.skippedRows,
  };
}
