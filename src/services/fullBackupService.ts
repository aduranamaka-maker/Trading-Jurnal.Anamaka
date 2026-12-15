import JSZip from 'jszip';
import {
  CandleBar,
  Journal,
  ReplayTimeframe,
  ScreenshotMeta,
  Trade,
  TradeReview,
  UserSettings,
} from '../types';
import { tradeRepository } from './tradeRepository';
import { replayCacheService } from './replayCacheService';
import { supabase } from '../lib/supabase';
import { parseUtcTimestampSec, validateCandleBars } from '../utils/replayEngine';
import { calculateTradeRMultiple, gradeToScore } from '../utils/calculations';
import { translateStatic } from '../i18n/staticTranslate';

export const BACKUP_FORMAT = 'tradejournal-full-backup';
export const BACKUP_VERSION = '1.0.0';
const MAX_BACKUP_ZIP_BYTES = 150 * 1024 * 1024; // 150 MB
const MAX_SCREENSHOT_BYTES = 10 * 1024 * 1024; // 10 MB

export interface BackupManifest {
  format: string;
  version: string;
  exportedAt: string;
  app: string;
  sourceMode: 'supabase' | 'local';
  counts: {
    journals: number;
    trades: number;
    reviews: number;
    screenshots: number;
    candleDatasets: number;
    candleBars: number;
  };
  files: {
    backup: string;
    candles: string;
    screenshotsDir: string;
  };
}

export interface BackupScreenshotEntry {
  id: string;
  type: 'ENTRY' | 'EXIT' | 'ANALYSIS';
  timeframe: 'M1' | 'M5' | 'M15' | 'H1' | 'H4' | 'D1';
  timestamp: string;
  caption?: string;
  archivePath?: string;
  mimeType?: string;
  originalUrl?: string;
}

export interface BackupReviewEntry {
  tradeId: string;
  reviewComplete: boolean;
  setupGrade?: Trade['setupGrade'];
  rating?: number;
  exitReason?: string;
  notes?: string;
  review: TradeReview;
}

export interface BackupTradeEntry extends Omit<Trade, 'screenshots'> {
  screenshots: BackupScreenshotEntry[];
}

export interface BackupJsonPayload {
  metadata: {
    exportedAt: string;
    sourceUserId: string;
    sourceMode: 'supabase' | 'local';
    currency: string;
    timeZone: string;
  };
  settings: UserSettings;
  journals: Journal[];
  trades: BackupTradeEntry[];
  reviews: BackupReviewEntry[];
}

export interface BackupCandleDataset {
  symbol: string;
  timeframe: ReplayTimeframe;
  startTime: number;
  endTime: number;
  bars: CandleBar[];
}

export interface BackupCandlesPayload {
  format: string;
  version: string;
  datasets: BackupCandleDataset[];
}

export interface BackupInspectionResult {
  manifest: BackupManifest;
  journalsCount: number;
  tradesCount: number;
  reviewsCount: number;
  screenshotsCount: number;
  candleDatasetsCount: number;
  candleBarsCount: number;
  exportedAt: string;
  version: string;
}

export interface RestoreSummary {
  journalsRestored: number;
  tradesRestored: number;
  reviewsRestored: number;
  screenshotsRestored: number;
  screenshotsFailed: number;
  candleDatasetsRestored: number;
  candleBarsRestored: number;
}

function getExtensionForMime(mime: string): string {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('webp')) return 'webp';
  return 'png';
}

function getMimeForPath(path: string): 'image/png' | 'image/jpeg' | 'image/webp' {
  const lower = path.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

function sanitizeArchiveSegment(val: string): string {
  return val.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'item';
}

function isSafeArchiveScreenshotPath(archivePath: string): boolean {
  if (!archivePath || typeof archivePath !== 'string') return false;
  if (!archivePath.startsWith('screenshots/')) return false;
  if (archivePath.includes('..') || archivePath.includes('\\')) return false;
  return /\.(png|jpe?g|webp)$/i.test(archivePath);
}

function decodeDataUri(dataUri: string): { bytes: Uint8Array; mime: string } | null {
  const match = dataUri.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const b64 = match[2];
  const binStr = atob(b64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return { bytes, mime };
}

function bytesToDataUri(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

async function fetchStoragePathsByScreenshotId(
  userId: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!supabase || userId === 'demo_local') return map;

  try {
    const { data, error } = await supabase
      .from('trade_screenshots')
      .select('id, storage_path')
      .eq('user_id', userId);

    if (!error && data) {
      for (const row of data as any[]) {
        if (row.id && row.storage_path) {
          map.set(String(row.id), String(row.storage_path));
        }
      }
    }
  } catch {
    // non-fatal; fallback to signed url fetch
  }
  return map;
}

async function fetchCloudCandlesForUser(userId: string): Promise<BackupCandleDataset[]> {
  if (!supabase || !navigator.onLine || userId === 'demo_local') return [];

  const grouped = new Map<string, Map<number, CandleBar>>();
  const pageSize = 1000;
  const maxRows = 50000;

  try {
    for (let offset = 0; offset < maxRows; offset += pageSize) {
      const { data, error } = await supabase
        .from('mt5_candle_bars')
        .select('symbol, timeframe, bar_time, open, high, low, close, volume')
        .eq('user_id', userId)
        .order('bar_time', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error || !data || data.length === 0) break;

      for (const row of data as any[]) {
        const tf = String(row.timeframe || '').toUpperCase() as ReplayTimeframe;
        if (tf !== 'M1' && tf !== 'M5' && tf !== 'M15') continue;
        const sym = String(row.symbol || '').toUpperCase().trim();
        const timeSec = parseUtcTimestampSec(row.bar_time);
        if (!sym || !timeSec) continue;

        const key = `${sym}::${tf}`;
        let map = grouped.get(key);
        if (!map) {
          map = new Map<number, CandleBar>();
          grouped.set(key, map);
        }

        const open = Number(row.open);
        const high = Number(row.high);
        const low = Number(row.low);
        const close = Number(row.close);
        if (
          !Number.isFinite(open) ||
          !Number.isFinite(high) ||
          !Number.isFinite(low) ||
          !Number.isFinite(close) ||
          high < low
        ) {
          continue;
        }

        map.set(timeSec, {
          time: timeSec,
          open,
          high,
          low,
          close,
          volume: Number(row.volume) || 0,
          isClosed: true,
        });
      }

      if (data.length < pageSize) break;
    }
  } catch {
    // non-fatal
  }

  const datasets: BackupCandleDataset[] = [];
  for (const [key, barsMap] of grouped.entries()) {
    const [symbol, timeframe] = key.split('::') as [string, ReplayTimeframe];
    const bars = Array.from(barsMap.values()).sort((a, b) => a.time - b.time);
    if (bars.length === 0) continue;
    datasets.push({
      symbol,
      timeframe,
      startTime: bars[0].time,
      endTime: bars[bars.length - 1].time,
      bars,
    });
  }
  return datasets;
}

function mergeCandleDatasets(
  localDatasets: BackupCandleDataset[],
  cloudDatasets: BackupCandleDataset[]
): BackupCandleDataset[] {
  const byKey = new Map<string, { startTime: number; endTime: number; bars: Map<number, CandleBar> }>();

  for (const ds of [...localDatasets, ...cloudDatasets]) {
    if (!ds.symbol || !ds.timeframe || !Array.isArray(ds.bars) || ds.bars.length === 0) continue;
    const sym = ds.symbol.toUpperCase().trim();
    const tf = ds.timeframe;
    const key = `${sym}::${tf}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = {
        startTime: ds.startTime || ds.bars[0].time,
        endTime: ds.endTime || ds.bars[ds.bars.length - 1].time,
        bars: new Map<number, CandleBar>(),
      };
      byKey.set(key, entry);
    } else {
      entry.startTime = Math.min(entry.startTime, ds.startTime || ds.bars[0].time);
      entry.endTime = Math.max(entry.endTime, ds.endTime || ds.bars[ds.bars.length - 1].time);
    }

    for (const bar of ds.bars) {
      if (
        bar &&
        Number.isFinite(bar.time) &&
        bar.time > 0 &&
        Number.isFinite(bar.open) &&
        Number.isFinite(bar.high) &&
        Number.isFinite(bar.low) &&
        Number.isFinite(bar.close) &&
        bar.high >= bar.low
      ) {
        entry.bars.set(bar.time, {
          time: bar.time,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: Number(bar.volume) || 0,
          isClosed: true,
        });
      }
    }
  }

  const merged: BackupCandleDataset[] = [];
  for (const [key, entry] of byKey.entries()) {
    const [symbol, timeframe] = key.split('::') as [string, ReplayTimeframe];
    const bars = Array.from(entry.bars.values()).sort((a, b) => a.time - b.time);
    if (bars.length === 0) continue;
    merged.push({
      symbol,
      timeframe,
      startTime: Math.min(entry.startTime, bars[0].time),
      endTime: Math.max(entry.endTime, bars[bars.length - 1].time),
      bars,
    });
  }
  return merged;
}

/**
 * Exports the entire workspace (journals, trades, reviews, settings, screenshots, and replay candles)
 * as a portable ZIP archive.
 */
export async function exportFullBackupZip(options: {
  userId?: string;
  onProgress?: (stage: string, pct: number) => void;
}): Promise<{ blob: Blob; filename: string; manifest: BackupManifest }> {
  const userId = options.userId || 'demo_local';
  const sourceMode: 'supabase' | 'local' = supabase && userId !== 'demo_local' ? 'supabase' : 'local';

  options.onProgress?.('collecting_data', 10);

  const [journals, trades, settings, storagePathMap, localCandles, cloudCandles] = await Promise.all([
    tradeRepository.getJournals(),
    tradeRepository.getTrades(),
    tradeRepository.getUserSettings(),
    fetchStoragePathsByScreenshotId(userId),
    replayCacheService.exportAllUserCandles(userId),
    fetchCloudCandlesForUser(userId),
  ]);

  const zip = new JSZip();
  const screenshotsFolder = zip.folder('screenshots');

  options.onProgress?.('packaging_screenshots', 35);

  let screenshotCount = 0;
  const backupTrades: BackupTradeEntry[] = [];
  const reviews: BackupReviewEntry[] = [];

  for (const trade of trades) {
    reviews.push({
      tradeId: trade.id,
      reviewComplete: Boolean(trade.reviewComplete ?? trade.review?.isComplete),
      setupGrade: trade.setupGrade || trade.review?.setupGrade,
      rating: trade.rating ?? trade.review?.rating,
      exitReason: trade.exitReason || trade.review?.exitReason,
      notes: trade.notes,
      review: trade.review,
    });

    const exportedShots: BackupScreenshotEntry[] = [];
    const shots = trade.screenshots || [];

    for (let idx = 0; idx < shots.length; idx++) {
      const sc = shots[idx];
      let imageBytes: Uint8Array | null = null;
      let mime = 'image/png';

      // 1. Data URI
      if (sc.url && sc.url.startsWith('data:')) {
        const decoded = decodeDataUri(sc.url);
        if (decoded) {
          imageBytes = decoded.bytes;
          mime = decoded.mime;
        }
      }

      // 2. Supabase Storage download using storage_path (resilient against signed URL expiry)
      if (!imageBytes && supabase && storagePathMap.has(sc.id)) {
        try {
          const storagePath = storagePathMap.get(sc.id)!;
          const { data: downloadedBlob } = await supabase.storage
            .from('trade-screenshots')
            .download(storagePath);
          if (downloadedBlob) {
            mime = downloadedBlob.type || getMimeForPath(storagePath);
            imageBytes = new Uint8Array(await downloadedBlob.arrayBuffer());
          }
        } catch {
          // fallback to URL fetch
        }
      }

      // 3. Direct HTTPS signed URL fetch fallback
      if (!imageBytes && sc.url && (sc.url.startsWith('https://') || sc.url.startsWith('http://'))) {
        try {
          const resp = await fetch(sc.url);
          if (resp.ok) {
            const blob = await resp.blob();
            mime = blob.type || mime;
            imageBytes = new Uint8Array(await blob.arrayBuffer());
          }
        } catch {
          // skip unreadable remote screenshot
        }
      }

      if (imageBytes && imageBytes.length > 0 && imageBytes.length <= MAX_SCREENSHOT_BYTES && screenshotsFolder) {
        const ext = getExtensionForMime(mime);
        const safeTradeSeg = sanitizeArchiveSegment(trade.id);
        const safeShotSeg = sanitizeArchiveSegment(sc.id || `shot_${idx}`);
        const relInScreenshots = `${safeTradeSeg}/${idx + 1}_${safeShotSeg}.${ext}`;
        const archivePath = `screenshots/${relInScreenshots}`;
        screenshotsFolder.file(relInScreenshots, imageBytes);
        screenshotCount++;

        exportedShots.push({
          id: sc.id,
          type: sc.type,
          timeframe: sc.timeframe,
          timestamp: sc.timestamp,
          caption: sc.caption,
          archivePath,
          mimeType: mime,
        });
      }
    }

    const { screenshots: _origShots, ...restTrade } = trade;
    backupTrades.push({
      ...restTrade,
      screenshots: exportedShots,
    });
  }

  options.onProgress?.('packaging_candles', 70);

  const mergedCandles = mergeCandleDatasets(localCandles, cloudCandles);
  const totalCandleBars = mergedCandles.reduce((sum, ds) => sum + ds.bars.length, 0);

  const exportedAt = new Date().toISOString();
  const manifest: BackupManifest = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    app: 'TradeJournal',
    sourceMode,
    counts: {
      journals: journals.length,
      trades: backupTrades.length,
      reviews: reviews.length,
      screenshots: screenshotCount,
      candleDatasets: mergedCandles.length,
      candleBars: totalCandleBars,
    },
    files: {
      backup: 'backup.json',
      candles: 'candles.json',
      screenshotsDir: 'screenshots/',
    },
  };

  const backupPayload: BackupJsonPayload = {
    metadata: {
      exportedAt,
      sourceUserId: userId,
      sourceMode,
      currency: settings.currency || 'USD',
      timeZone: settings.timeZone || 'UTC',
    },
    settings,
    journals,
    trades: backupTrades,
    reviews,
  };

  const candlesPayload: BackupCandlesPayload = {
    format: 'tradejournal-candles',
    version: BACKUP_VERSION,
    datasets: mergedCandles,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('backup.json', JSON.stringify(backupPayload, null, 2));
  zip.file('candles.json', JSON.stringify(candlesPayload, null, 2));

  options.onProgress?.('compressing_zip', 88);

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  options.onProgress?.('done', 100);

  const filename = `tradejournal-full-backup-${exportedAt.slice(0, 10)}.zip`;
  return { blob, filename, manifest };
}

async function readCandlesFromZip(zip: JSZip): Promise<BackupCandleDataset[]> {
  const collected: BackupCandleDataset[] = [];

  const mainCandlesFile = zip.file('candles.json');
  if (mainCandlesFile) {
    const raw = await mainCandlesFile.async('string');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.datasets)) {
      collected.push(...parsed.datasets);
    } else if (Array.isArray(parsed)) {
      collected.push(...parsed);
    }
  }

  // Also support individual files inside candles/ directory
  const candleEntries = Object.keys(zip.files).filter(
    (name) => name.startsWith('candles/') && name.endsWith('.json') && !zip.files[name].dir
  );
  for (const name of candleEntries) {
    try {
      const raw = await zip.files[name].async('string');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.datasets)) {
        collected.push(...parsed.datasets);
      } else if (parsed?.symbol && parsed?.timeframe && Array.isArray(parsed?.bars)) {
        collected.push(parsed);
      }
    } catch {
      // skip invalid file
    }
  }

  // Sanitize & validate chronological order
  const validDatasets: BackupCandleDataset[] = [];
  for (const ds of collected) {
    if (!ds?.symbol || !ds?.timeframe || !Array.isArray(ds.bars) || ds.bars.length === 0) continue;
    const tf = String(ds.timeframe).toUpperCase() as ReplayTimeframe;
    if (tf !== 'M1' && tf !== 'M5' && tf !== 'M15') continue;

    const dedup = new Map<number, CandleBar>();
    for (const b of ds.bars) {
      if (
        b &&
        Number.isFinite(Number(b.time)) &&
        Number(b.time) > 0 &&
        Number.isFinite(Number(b.open)) &&
        Number.isFinite(Number(b.high)) &&
        Number.isFinite(Number(b.low)) &&
        Number.isFinite(Number(b.close)) &&
        Number(b.high) >= Number(b.low) &&
        Number(b.high) >= Number(b.open) &&
        Number(b.high) >= Number(b.close) &&
        Number(b.low) <= Number(b.open) &&
        Number(b.low) <= Number(b.close)
      ) {
        const t = Number(b.time);
        dedup.set(t, {
          time: t,
          open: Number(b.open),
          high: Number(b.high),
          low: Number(b.low),
          close: Number(b.close),
          volume: Number(b.volume) || 0,
          isClosed: true,
        });
      }
    }

    const sortedBars = Array.from(dedup.values()).sort((a, b) => a.time - b.time);
    const check = validateCandleBars(sortedBars);
    if (check.valid) {
      validDatasets.push({
        symbol: String(ds.symbol).toUpperCase().trim(),
        timeframe: tf,
        startTime: Number(ds.startTime) || sortedBars[0].time,
        endTime: Number(ds.endTime) || sortedBars[sortedBars.length - 1].time,
        bars: sortedBars,
      });
    }
  }

  return validDatasets;
}

/**
 * Validates and inspects a TradeJournal full backup ZIP file without modifying current account data.
 */
export async function inspectFullBackupZip(file: File): Promise<BackupInspectionResult> {
  if (file.size > MAX_BACKUP_ZIP_BYTES) {
    throw new Error(translateStatic('settings.backupTooLarge'));
  }

  const zip = await JSZip.loadAsync(file);

  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error(translateStatic('settings.backupMissingManifest'));
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT) {
    throw new Error(translateStatic('settings.backupUnsupportedFormat'));
  }

  const backupFile = zip.file(manifest.files?.backup || 'backup.json');
  if (!backupFile) {
    throw new Error(translateStatic('settings.backupMissingPayload'));
  }

  const backup = JSON.parse(await backupFile.async('string')) as BackupJsonPayload;
  if (!Array.isArray(backup.journals) || !Array.isArray(backup.trades)) {
    throw new Error(translateStatic('settings.backupCorruptPayload'));
  }

  const candleDatasets = await readCandlesFromZip(zip);
  const candleBarsCount = candleDatasets.reduce((sum, ds) => sum + ds.bars.length, 0);

  let screenshotsCount = 0;
  for (const t of backup.trades) {
    if (Array.isArray(t.screenshots)) {
      for (const sc of t.screenshots) {
        if (sc.archivePath && isSafeArchiveScreenshotPath(sc.archivePath) && zip.file(sc.archivePath)) {
          screenshotsCount++;
        } else if (sc.originalUrl && sc.originalUrl.startsWith('data:')) {
          screenshotsCount++;
        }
      }
    }
  }

  return {
    manifest,
    journalsCount: backup.journals.length,
    tradesCount: backup.trades.length,
    reviewsCount: Array.isArray(backup.reviews) ? backup.reviews.length : backup.trades.length,
    screenshotsCount,
    candleDatasetsCount: candleDatasets.length,
    candleBarsCount,
    exportedAt: manifest.exportedAt || backup.metadata?.exportedAt || '',
    version: manifest.version || '1.0.0',
  };
}

/**
 * Restores a validated full backup ZIP into the current active account:
 * - Restores settings
 * - Creates journals and trades with reviews
 * - Uploads screenshots to Supabase Storage + trade_screenshots (or embeds base64 in local mode)
 * - Restores OHLC candles into IndexedDB Replay Cache (and best-effort cloud sync)
 */
export async function restoreFullBackupZip(
  file: File,
  options: {
    userId?: string;
    onProgress?: (stage: string, pct: number) => void;
  }
): Promise<RestoreSummary> {
  if (file.size > MAX_BACKUP_ZIP_BYTES) {
    throw new Error(translateStatic('settings.backupTooLarge'));
  }

  const userId = options.userId || 'demo_local';
  const isSupabaseMode = Boolean(supabase && userId !== 'demo_local');

  options.onProgress?.('reading_archive', 5);

  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error(translateStatic('settings.backupMissingManifest'));
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT) {
    throw new Error(translateStatic('settings.backupUnsupportedFormat'));
  }

  const backupFile = zip.file(manifest.files?.backup || 'backup.json');
  if (!backupFile) {
    throw new Error(translateStatic('settings.backupMissingPayload'));
  }

  const backup = JSON.parse(await backupFile.async('string')) as BackupJsonPayload;
  if (!Array.isArray(backup.journals) || !Array.isArray(backup.trades)) {
    throw new Error(translateStatic('settings.backupCorruptPayload'));
  }

  // 1. Restore settings (preserve user's current active theme/language if preferred, while restoring strategies, symbols, currency, timezone, risk)
  options.onProgress?.('restoring_settings', 15);
  if (backup.settings) {
    await tradeRepository.updateUserSettings({
      traderName: backup.settings.traderName,
      tradingBio: backup.settings.tradingBio,
      experienceLevel: backup.settings.experienceLevel,
      currency: backup.settings.currency,
      timeZone: backup.settings.timeZone,
      dateFormat: backup.settings.dateFormat,
      defaultRiskPercent: backup.settings.defaultRiskPercent,
      favoriteSymbols: backup.settings.favoriteSymbols,
      strategies: backup.settings.strategies,
      compactTableView: backup.settings.compactTableView,
    });
  }

  // 2. Restore journals and build oldId -> newId map
  options.onProgress?.('restoring_journals', 25);
  const journalIdMap = new Map<string, string>();
  let journalsRestored = 0;

  for (const oldJournal of backup.journals) {
    const created = await tradeRepository.createJournal({
      name: oldJournal.name || translateStatic('journals.restoredAccount'),
      description: oldJournal.description || '',
      accountLabel: oldJournal.accountLabel || oldJournal.broker || translateStatic('repoErrors.defaultAccountName'),
      accountType: oldJournal.accountType || 'prop_firm',
      broker: oldJournal.broker || '',
      currency: oldJournal.currency || 'USD',
      initialBalance: Number(oldJournal.initialBalance) || 10000,
      currentBalance: Number(oldJournal.initialBalance) || 10000,
      status: oldJournal.status === 'archived' ? 'archived' : 'active',
      colorTag: oldJournal.colorTag || '#EF233C',
    });
    journalIdMap.set(oldJournal.id, created.id);
    journalsRestored++;
  }

  let fallbackJournalId = Array.from(journalIdMap.values())[0];
  if (!fallbackJournalId && backup.trades.length > 0) {
    const createdFallback = await tradeRepository.createJournal({
      name: translateStatic('journals.restoredJournal'),
      description: translateStatic('journals.restoredJournalDesc'),
      accountLabel: translateStatic('journals.standardLabel'),
      accountType: 'prop_firm',
      broker: '',
      currency: 'USD',
      initialBalance: 10000,
      currentBalance: 10000,
      status: 'active',
      colorTag: '#EF233C',
    });
    fallbackJournalId = createdFallback.id;
    journalsRestored++;
  }

  // Index explicit reviews by tradeId
  const reviewMap = new Map<string, BackupReviewEntry>();
  if (Array.isArray(backup.reviews)) {
    for (const r of backup.reviews) {
      if (r?.tradeId) reviewMap.set(r.tradeId, r);
    }
  }

  // 3. Restore trades, reviews, and upload/link screenshots
  options.onProgress?.('restoring_trades', 40);
  let tradesRestored = 0;
  let reviewsRestored = 0;
  let screenshotsRestored = 0;
  let screenshotsFailed = 0;

  const totalTrades = backup.trades.length;
  for (let idx = 0; idx < totalTrades; idx++) {
    const oldTrade = backup.trades[idx];
    const targetJournalId = journalIdMap.get(oldTrade.journalId) || fallbackJournalId;
    if (!targetJournalId) continue;

    const explicitReview = reviewMap.get(oldTrade.id);
    const mergedReview: TradeReview = explicitReview?.review || oldTrade.review || {
      isComplete: false,
      strategy: '',
      marketConditions: 'Trending Bullish',
      ruleAdherence: 'Strictly Followed',
      mistakes: '',
      lessonsLearned: '',
      followUpNotes: '',
    };

    const resolvedGrade = explicitReview?.setupGrade || oldTrade.setupGrade || mergedReview.setupGrade;
    const resolvedRating =
      explicitReview?.rating ?? oldTrade.rating ?? mergedReview.rating ?? (resolvedGrade ? gradeToScore(resolvedGrade) : undefined);
    const resolvedExitReason = explicitReview?.exitReason || oldTrade.exitReason || mergedReview.exitReason;
    const resolvedNotes = explicitReview?.notes ?? oldTrade.notes;
    const resolvedReviewComplete =
      explicitReview?.reviewComplete ??
      oldTrade.reviewComplete ??
      Boolean(mergedReview.isComplete || mergedReview.strategy || resolvedNotes);

    const rMultiple =
      oldTrade.rMultiple !== undefined && oldTrade.rMultiple !== null && !isNaN(Number(oldTrade.rMultiple))
        ? Number(oldTrade.rMultiple)
        : calculateTradeRMultiple(
            oldTrade.direction,
            Number(oldTrade.entryPrice),
            oldTrade.exitPrice !== undefined ? Number(oldTrade.exitPrice) : undefined,
            oldTrade.stopLoss !== undefined ? Number(oldTrade.stopLoss) : undefined,
            oldTrade.takeProfit !== undefined ? Number(oldTrade.takeProfit) : undefined,
            oldTrade.status
          );

    // Prepare local screenshots first if not in Supabase mode; in Supabase mode we upload after creating trade ID
    const localRestoredShots: ScreenshotMeta[] = [];
    const pendingStorageShots: Array<{
      meta: BackupScreenshotEntry;
      bytes: Uint8Array;
      mime: 'image/png' | 'image/jpeg' | 'image/webp';
      filename: string;
    }> = [];

    const shouldUploadShotsToCloud = isSupabaseMode && oldTrade.source === 'MT5_EA';

    if (Array.isArray(oldTrade.screenshots)) {
      for (let sIdx = 0; sIdx < oldTrade.screenshots.length; sIdx++) {
        const sc = oldTrade.screenshots[sIdx];
        let bytes: Uint8Array | null = null;
        let mime: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png';
        let filename = `screenshot_${sIdx + 1}.png`;

        if (sc.archivePath && isSafeArchiveScreenshotPath(sc.archivePath)) {
          const zipEntry = zip.file(sc.archivePath);
          if (zipEntry) {
            bytes = await zipEntry.async('uint8array');
            mime = getMimeForPath(sc.archivePath);
            filename = sc.archivePath.split('/').pop() || filename;
          }
        } else if (sc.originalUrl && sc.originalUrl.startsWith('data:')) {
          const decoded = decodeDataUri(sc.originalUrl);
          if (decoded) {
            bytes = decoded.bytes;
            mime = getMimeForPath(`img.${getExtensionForMime(decoded.mime)}`);
          }
        }

        if (!bytes || bytes.length === 0 || bytes.length > MAX_SCREENSHOT_BYTES) {
          screenshotsFailed++;
          continue;
        }

        if (shouldUploadShotsToCloud) {
          pendingStorageShots.push({ meta: sc, bytes, mime, filename });
        } else {
          localRestoredShots.push({
            id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            type: sc.type || 'ENTRY',
            timeframe: sc.timeframe || 'M15',
            timestamp: sc.timestamp || new Date().toISOString(),
            caption: sc.caption,
            url: bytesToDataUri(bytes, mime),
          });
          screenshotsRestored++;
        }
      }
    }

    const createdTrade = await tradeRepository.createTrade({
      journalId: targetJournalId,
      symbol: (oldTrade.symbol || 'EURUSD').toUpperCase().trim(),
      direction: oldTrade.direction === 'SHORT' ? 'SHORT' : 'LONG',
      status: oldTrade.status === 'OPEN' ? 'OPEN' : 'CLOSED',
      entryTime: oldTrade.entryTime,
      exitTime: oldTrade.exitTime,
      entryPrice: Number(oldTrade.entryPrice),
      exitPrice: oldTrade.exitPrice !== undefined ? Number(oldTrade.exitPrice) : undefined,
      volume: Number(oldTrade.volume) || 1.0,
      stopLoss: oldTrade.stopLoss !== undefined ? Number(oldTrade.stopLoss) : undefined,
      takeProfit: oldTrade.takeProfit !== undefined ? Number(oldTrade.takeProfit) : undefined,
      commission: Number(oldTrade.commission) || 0,
      swap: Number(oldTrade.swap) || 0,
      grossPnl: Number(oldTrade.grossPnl ?? oldTrade.netPnl) || 0,
      netPnl: Number(oldTrade.netPnl) || 0,
      rMultiple,
      pips: oldTrade.pips,
      mt5Ticket: oldTrade.mt5Ticket,
      mt5Account: oldTrade.mt5Account,
      brokerServer: oldTrade.brokerServer,
      source: oldTrade.source === 'MT5_EA' ? 'MT5_EA' : 'MANUAL',
      events: Array.isArray(oldTrade.events) ? oldTrade.events : [],
      screenshots: shouldUploadShotsToCloud ? [] : localRestoredShots,
      review: {
        ...mergedReview,
        isComplete: resolvedReviewComplete,
        setupGrade: resolvedGrade,
        rating: resolvedRating,
        exitReason: resolvedExitReason,
      },
      notes: resolvedNotes,
      rating: resolvedRating,
      setupGrade: resolvedGrade,
      reviewComplete: resolvedReviewComplete,
      exitReason: resolvedExitReason,
    });

    tradesRestored++;
    if (resolvedReviewComplete || mergedReview.strategy || resolvedNotes) {
      reviewsRestored++;
    }

    // Upload screenshots to Supabase Storage & link in `trade_screenshots` only for cloud-backed MT5_EA trades
    if (shouldUploadShotsToCloud && supabase && pendingStorageShots.length > 0 && !createdTrade.id.startsWith('local-tr-')) {
      for (let pIdx = 0; pIdx < pendingStorageShots.length; pIdx++) {
        const item = pendingStorageShots[pIdx];
        try {
          const cleanName = sanitizeArchiveSegment(item.filename);
          const storagePath = `${userId}/${createdTrade.id}/${Date.now()}_${pIdx}_${cleanName}`;
          const blob = new Blob([new Uint8Array(item.bytes) as BlobPart], { type: item.mime });

          const { error: uploadErr } = await supabase.storage
            .from('trade-screenshots')
            .upload(storagePath, blob, {
              contentType: item.mime,
              cacheControl: '3600',
              upsert: false,
            });

          if (uploadErr) {
            screenshotsFailed++;
            continue;
          }

          const { error: metaErr } = await supabase.from('trade_screenshots').insert({
            user_id: userId,
            trade_id: createdTrade.id,
            storage_path: storagePath,
            screenshot_type: item.meta.type || 'ENTRY',
            timeframe: item.meta.timeframe || 'M15',
            caption: item.meta.caption || null,
          });

          if (metaErr) {
            screenshotsFailed++;
          } else {
            screenshotsRestored++;
          }
        } catch {
          screenshotsFailed++;
        }
      }
    }

    if (totalTrades > 0) {
      const pct = 40 + Math.round(((idx + 1) / totalTrades) * 40);
      options.onProgress?.('restoring_trades', pct);
    }
  }

  // 4. Restore OHLC Replay candles
  options.onProgress?.('restoring_candles', 85);
  const candleDatasets = await readCandlesFromZip(zip);
  let candleDatasetsRestored = 0;
  let candleBarsRestored = 0;

  if (candleDatasets.length > 0) {
    candleDatasetsRestored = await replayCacheService.importCandles(userId, candleDatasets);
    candleBarsRestored = candleDatasets.reduce((sum, ds) => sum + ds.bars.length, 0);
  }

  options.onProgress?.('done', 100);

  return {
    journalsRestored,
    tradesRestored,
    reviewsRestored,
    screenshotsRestored,
    screenshotsFailed,
    candleDatasetsRestored,
    candleBarsRestored,
  };
}
