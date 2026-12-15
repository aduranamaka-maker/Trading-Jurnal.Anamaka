/**
 * User-scoped local storage + IndexedDB media persistence for:
 * 1. Manual trades (`source === 'MANUAL'`) — stored 100% locally, never sent to Supabase.
 * 2. Local trade reviews & annotations (strategy, notes, exit reason, rating/grade,
 *    screenshots, and optional edits) for any trade including auto-synced MT5 trades.
 *
 * Scoped strictly per `userId` so switching accounts never leaks local data.
 */

import { ScreenshotMeta, Trade, TradeGrade, TradeReview } from '../types';
import { calculateTradeRMultiple, gradeToScore, scoreToGrade } from '../utils/calculations';

const MANUAL_TRADES_PREFIX = 'tj_local_manual_trades_v1:';
const ANNOTATIONS_PREFIX = 'tj_local_trade_annotations_v1:';
const DELETED_IDS_PREFIX = 'tj_local_deleted_trade_ids_v1:';

const MEDIA_DB_NAME = 'TradeJournal_LocalMedia_v1';
const MEDIA_DB_VERSION = 1;
const MEDIA_STORE_NAME = 'screenshots';
const IDB_URI_PREFIX = 'idb://';
const INLINE_URL_THRESHOLD_BYTES = 16 * 1024; // Store data URIs > 16KB in IndexedDB when available

export interface LocalTradeAnnotation {
  tradeId: string;
  mt5Ticket?: string;
  strategy?: string;
  notes?: string;
  exitReason?: string;
  rating?: number;
  setupGrade?: TradeGrade;
  reviewComplete?: boolean;
  review?: Partial<TradeReview>;
  localScreenshots?: ScreenshotMeta[];
  removedScreenshotIds?: string[];
  executionOverrides?: Partial<
    Pick<
      Trade,
      | 'journalId'
      | 'symbol'
      | 'direction'
      | 'status'
      | 'entryTime'
      | 'exitTime'
      | 'entryPrice'
      | 'exitPrice'
      | 'volume'
      | 'stopLoss'
      | 'takeProfit'
      | 'netPnl'
      | 'grossPnl'
      | 'rMultiple'
    >
  >;
  updatedAt: string;
}

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

class MemoryStorageAdapter implements StorageAdapter {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const memoryFallbackStorage = new MemoryStorageAdapter();

function getDefaultStorage(): StorageAdapter {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return memoryFallbackStorage;
}

function normalizeUserScope(userId?: string | null): string {
  const cleaned = String(userId || 'demo_local').trim().toLowerCase();
  return cleaned || 'demo_local';
}

export class LocalTradeStore {
  private storage: StorageAdapter;
  private mediaDbPromise: Promise<IDBDatabase> | null = null;
  private memoryMediaMap = new Map<string, string>();

  constructor(storage?: StorageAdapter) {
    this.storage = storage || getDefaultStorage();
  }

  public setStorageAdapter(storage: StorageAdapter): void {
    this.storage = storage;
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = this.storage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJson<T>(key: string, value: T): void {
    try {
      this.storage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`LocalTradeStore write failed for ${key}:`, err);
    }
  }

  // ---------------------------------------------------------------------------
  // IndexedDB Screenshot Media Helpers (keeps localStorage lightweight)
  // ---------------------------------------------------------------------------

  private async getMediaDB(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return null;
    }
    if (this.mediaDbPromise) return this.mediaDbPromise;

    this.mediaDbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      try {
        const req = window.indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = (event.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
            db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'mediaKey' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Failed to open media IndexedDB'));
      } catch (err) {
        reject(err);
      }
    });

    try {
      return await this.mediaDbPromise;
    } catch {
      this.mediaDbPromise = null;
      return null;
    }
  }

  private async saveMediaBlob(mediaKey: string, dataUrl: string): Promise<boolean> {
    this.memoryMediaMap.set(mediaKey, dataUrl);
    const db = await this.getMediaDB();
    if (!db) return false;

    return new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MEDIA_STORE_NAME);
        const putReq = store.put({ mediaKey, dataUrl, updatedAt: new Date().toISOString() });
        putReq.onsuccess = () => resolve(true);
        putReq.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  private async loadMediaBlob(mediaKey: string): Promise<string | null> {
    if (this.memoryMediaMap.has(mediaKey)) {
      return this.memoryMediaMap.get(mediaKey)!;
    }
    const db = await this.getMediaDB();
    if (!db) return null;

    return new Promise<string | null>((resolve) => {
      try {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
        const store = tx.objectStore(MEDIA_STORE_NAME);
        const getReq = store.get(mediaKey);
        getReq.onsuccess = () => {
          const url = getReq.result?.dataUrl || null;
          if (url) this.memoryMediaMap.set(mediaKey, url);
          resolve(url);
        };
        getReq.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async deleteMediaBlob(mediaKey: string): Promise<void> {
    this.memoryMediaMap.delete(mediaKey);
    const db = await this.getMediaDB();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MEDIA_STORE_NAME);
        const delReq = store.delete(mediaKey);
        delReq.onsuccess = () => resolve();
        delReq.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async dehydrateScreenshots(
    userId: string,
    screenshots: ScreenshotMeta[]
  ): Promise<ScreenshotMeta[]> {
    const scope = normalizeUserScope(userId);
    const result: ScreenshotMeta[] = [];

    for (const sc of screenshots) {
      if (!sc) continue;
      if (sc.url && sc.url.startsWith('data:') && sc.url.length > INLINE_URL_THRESHOLD_BYTES) {
        const mediaKey = `${scope}::${sc.id}`;
        const storedInIdb = await this.saveMediaBlob(mediaKey, sc.url);
        if (storedInIdb) {
          result.push({ ...sc, url: `${IDB_URI_PREFIX}${mediaKey}` });
          continue;
        }
      }
      result.push(sc);
    }

    return result;
  }

  public async hydrateScreenshots(screenshots: ScreenshotMeta[]): Promise<ScreenshotMeta[]> {
    if (!screenshots || screenshots.length === 0) return [];
    const hydrated = await Promise.all(
      screenshots.map(async (sc) => {
        if (!sc?.url || !sc.url.startsWith(IDB_URI_PREFIX)) return sc;
        const mediaKey = sc.url.slice(IDB_URI_PREFIX.length);
        const dataUrl = await this.loadMediaBlob(mediaKey);
        return dataUrl ? { ...sc, url: dataUrl } : sc;
      })
    );
    return hydrated;
  }

  public async hydrateTrade(trade: Trade): Promise<Trade> {
    if (!trade.screenshots || trade.screenshots.length === 0) return trade;
    const needsHydration = trade.screenshots.some((s) => s?.url?.startsWith(IDB_URI_PREFIX));
    if (!needsHydration) return trade;
    return {
      ...trade,
      screenshots: await this.hydrateScreenshots(trade.screenshots),
    };
  }

  // ---------------------------------------------------------------------------
  // Manual Trades (100% Local)
  // ---------------------------------------------------------------------------

  private getManualTradesKey(userId: string): string {
    return `${MANUAL_TRADES_PREFIX}${normalizeUserScope(userId)}`;
  }

  public getRawManualTrades(userId: string): Trade[] {
    return this.readJson<Trade[]>(this.getManualTradesKey(userId), []);
  }

  public async getManualTrades(userId: string): Promise<Trade[]> {
    const raw = this.getRawManualTrades(userId);
    return Promise.all(raw.map((t) => this.hydrateTrade(t)));
  }

  public async getManualTradeById(userId: string, id: string): Promise<Trade | null> {
    const raw = this.getRawManualTrades(userId);
    const found = raw.find((t) => t.id === id);
    return found ? this.hydrateTrade(found) : null;
  }

  public hasManualTrade(userId: string, id: string): boolean {
    return this.getRawManualTrades(userId).some((t) => t.id === id);
  }

  public async createManualTrade(
    userId: string,
    data: Omit<Trade, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<Trade> {
    const trades = this.getRawManualTrades(userId);
    const now = new Date().toISOString();
    const id = `local-tr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const resolvedGrade =
      data.setupGrade ||
      data.review?.setupGrade ||
      (data.rating !== undefined || data.review?.rating !== undefined
        ? scoreToGrade(data.rating ?? data.review?.rating)
        : undefined);
    const resolvedRating =
      data.rating ?? data.review?.rating ?? (resolvedGrade ? gradeToScore(resolvedGrade) : undefined);
    const resolvedExitReason = data.exitReason || data.review?.exitReason || undefined;
    const resolvedStrategy = data.review?.strategy || '';
    const resolvedNotes = data.notes?.trim() || undefined;
    const resolvedReviewComplete =
      data.reviewComplete ??
      data.review?.isComplete ??
      Boolean(resolvedStrategy.trim() || resolvedNotes);

    const rMultiple =
      data.rMultiple !== undefined && data.rMultiple !== null && !isNaN(Number(data.rMultiple))
        ? Number(data.rMultiple)
        : calculateTradeRMultiple(
            data.direction,
            Number(data.entryPrice),
            data.exitPrice !== undefined ? Number(data.exitPrice) : undefined,
            data.stopLoss !== undefined ? Number(data.stopLoss) : undefined,
            data.takeProfit !== undefined ? Number(data.takeProfit) : undefined,
            data.status
          );

    const rawScreenshots = Array.isArray(data.screenshots) ? data.screenshots : [];
    const storedScreenshots = await this.dehydrateScreenshots(userId, rawScreenshots);

    const newTrade: Trade = {
      ...data,
      id,
      symbol: (data.symbol || 'EURUSD').toUpperCase().trim(),
      commission: Number(data.commission) || 0,
      swap: Number(data.swap) || 0,
      grossPnl: Number(data.grossPnl ?? data.netPnl) || 0,
      netPnl: Number(data.netPnl) || 0,
      rMultiple,
      source: 'MANUAL',
      events: Array.isArray(data.events) ? data.events : [],
      screenshots: storedScreenshots,
      notes: resolvedNotes,
      exitReason: resolvedExitReason,
      rating: resolvedRating,
      setupGrade: resolvedGrade,
      reviewComplete: resolvedReviewComplete,
      review: {
        isComplete: resolvedReviewComplete,
        strategy: resolvedStrategy,
        setupGrade: resolvedGrade,
        exitReason: resolvedExitReason,
        marketConditions: data.review?.marketConditions || 'Trending Bullish',
        ruleAdherence: data.review?.ruleAdherence || 'Strictly Followed',
        mistakes: data.review?.mistakes || '',
        lessonsLearned: data.review?.lessonsLearned || '',
        followUpNotes: data.review?.followUpNotes || '',
        rating: resolvedRating,
      },
      createdAt: now,
      updatedAt: now,
    };

    trades.unshift(newTrade);
    this.writeJson(this.getManualTradesKey(userId), trades);

    return {
      ...newTrade,
      screenshots: rawScreenshots,
    };
  }

  public async updateManualTrade(
    userId: string,
    id: string,
    updates: Partial<Trade>
  ): Promise<Trade> {
    const trades = this.getRawManualTrades(userId);
    const index = trades.findIndex((t) => t.id === id);
    if (index === -1) {
      throw new Error(`Local manual trade with id ${id} not found`);
    }

    const existing = trades[index];
    const nextDirection = updates.direction ?? existing.direction;
    const nextStatus = updates.status ?? existing.status;
    const nextEntryPrice = updates.entryPrice ?? existing.entryPrice;
    const nextExitPrice = updates.exitPrice !== undefined ? updates.exitPrice : existing.exitPrice;
    const nextStopLoss = updates.stopLoss !== undefined ? updates.stopLoss : existing.stopLoss;
    const nextTakeProfit = updates.takeProfit !== undefined ? updates.takeProfit : existing.takeProfit;

    const mergedReview: TradeReview = {
      ...existing.review,
      ...(updates.review || {}),
    };

    const resolvedGrade =
      updates.setupGrade ||
      updates.review?.setupGrade ||
      (updates.rating !== undefined || updates.review?.rating !== undefined
        ? scoreToGrade(updates.rating ?? updates.review?.rating, existing.setupGrade)
        : existing.setupGrade || mergedReview.setupGrade);
    const resolvedRating =
      updates.rating ??
      updates.review?.rating ??
      (updates.setupGrade || updates.review?.setupGrade ? gradeToScore(resolvedGrade) : existing.rating);
    const resolvedExitReason =
      updates.exitReason !== undefined
        ? updates.exitReason
        : updates.review?.exitReason !== undefined
        ? updates.review.exitReason
        : existing.exitReason;
    const resolvedNotes = updates.notes !== undefined ? updates.notes : existing.notes;
    const resolvedReviewComplete =
      updates.reviewComplete !== undefined
        ? updates.reviewComplete
        : updates.review?.isComplete !== undefined
        ? updates.review.isComplete
        : existing.reviewComplete ?? Boolean(mergedReview.strategy?.trim() || resolvedNotes?.trim());

    mergedReview.isComplete = resolvedReviewComplete;
    mergedReview.setupGrade = resolvedGrade;
    mergedReview.rating = resolvedRating;
    mergedReview.exitReason = resolvedExitReason;

    const rMultiple =
      updates.rMultiple !== undefined
        ? updates.rMultiple
        : calculateTradeRMultiple(
            nextDirection,
            Number(nextEntryPrice),
            nextExitPrice !== undefined ? Number(nextExitPrice) : undefined,
            nextStopLoss !== undefined ? Number(nextStopLoss) : undefined,
            nextTakeProfit !== undefined ? Number(nextTakeProfit) : undefined,
            nextStatus
          );

    const rawScreenshots = updates.screenshots !== undefined ? updates.screenshots : existing.screenshots;
    const storedScreenshots =
      updates.screenshots !== undefined
        ? await this.dehydrateScreenshots(userId, updates.screenshots)
        : existing.screenshots;

    const updatedTrade: Trade = {
      ...existing,
      ...updates,
      id: existing.id,
      source: 'MANUAL',
      symbol: (updates.symbol ?? existing.symbol).toUpperCase().trim(),
      rMultiple,
      notes: resolvedNotes,
      exitReason: resolvedExitReason,
      rating: resolvedRating,
      setupGrade: resolvedGrade,
      reviewComplete: resolvedReviewComplete,
      review: mergedReview,
      screenshots: storedScreenshots,
      updatedAt: new Date().toISOString(),
    };

    trades[index] = updatedTrade;
    this.writeJson(this.getManualTradesKey(userId), trades);

    return this.hydrateTrade({
      ...updatedTrade,
      screenshots: updates.screenshots !== undefined ? rawScreenshots : updatedTrade.screenshots,
    });
  }

  public async deleteManualTrade(userId: string, id: string): Promise<boolean> {
    const trades = this.getRawManualTrades(userId);
    const target = trades.find((t) => t.id === id);
    if (!target) return false;

    const filtered = trades.filter((t) => t.id !== id);
    this.writeJson(this.getManualTradesKey(userId), filtered);

    const scope = normalizeUserScope(userId);
    for (const sc of target.screenshots || []) {
      if (sc?.id) {
        await this.deleteMediaBlob(`${scope}::${sc.id}`);
      }
    }
    return true;
  }

  public async deleteManualTradesForJournal(userId: string, journalId: string): Promise<void> {
    const trades = this.getRawManualTrades(userId);
    const toRemove = trades.filter((t) => t.journalId === journalId);
    if (toRemove.length === 0) return;

    const remaining = trades.filter((t) => t.journalId !== journalId);
    this.writeJson(this.getManualTradesKey(userId), remaining);

    const scope = normalizeUserScope(userId);
    for (const t of toRemove) {
      for (const sc of t.screenshots || []) {
        if (sc?.id) {
          await this.deleteMediaBlob(`${scope}::${sc.id}`);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Local Trade Annotations / Reviews (for Auto-Synced MT5 & Cloud Trades)
  // ---------------------------------------------------------------------------

  private getAnnotationsKey(userId: string): string {
    return `${ANNOTATIONS_PREFIX}${normalizeUserScope(userId)}`;
  }

  public getAnnotationsMap(userId: string): Record<string, LocalTradeAnnotation> {
    return this.readJson<Record<string, LocalTradeAnnotation>>(this.getAnnotationsKey(userId), {});
  }

  public findAnnotationForTrade(
    annotationsMap: Record<string, LocalTradeAnnotation>,
    trade: Pick<Trade, 'id' | 'mt5Ticket'>
  ): LocalTradeAnnotation | null {
    if (trade.id && annotationsMap[trade.id]) {
      return annotationsMap[trade.id];
    }
    if (trade.mt5Ticket) {
      const ticket = String(trade.mt5Ticket).trim();
      const ticketKey = `ticket:${ticket}`;
      if (annotationsMap[ticketKey]) {
        return annotationsMap[ticketKey];
      }
      const matched = Object.values(annotationsMap).find(
        (ann) => ann.mt5Ticket && String(ann.mt5Ticket).trim() === ticket
      );
      if (matched) return matched;
    }
    return null;
  }

  public async saveAnnotation(
    userId: string,
    baseTrade: Trade,
    updates: Partial<Trade>
  ): Promise<Trade> {
    const map = this.getAnnotationsKey(userId);
    const allAnnotations = this.getAnnotationsMap(userId);
    const existing = this.findAnnotationForTrade(allAnnotations, baseTrade);

    const nextAnnotation: LocalTradeAnnotation = {
      ...(existing || {}),
      tradeId: baseTrade.id,
      mt5Ticket: baseTrade.mt5Ticket || existing?.mt5Ticket,
      updatedAt: new Date().toISOString(),
    };

    if (updates.review?.strategy !== undefined) {
      nextAnnotation.strategy = updates.review.strategy;
    }
    if ('notes' in updates) {
      nextAnnotation.notes = updates.notes?.trim() || undefined;
    }
    if ('exitReason' in updates || (updates.review && 'exitReason' in updates.review)) {
      nextAnnotation.exitReason = updates.exitReason ?? updates.review?.exitReason;
    }

    const explicitGrade = updates.setupGrade || updates.review?.setupGrade;
    const explicitRating = updates.rating ?? updates.review?.rating;
    if (explicitGrade !== undefined || explicitRating !== undefined) {
      const resolvedGrade = scoreToGrade(explicitRating, explicitGrade || existing?.setupGrade);
      const resolvedRating = explicitRating ?? gradeToScore(resolvedGrade);
      nextAnnotation.setupGrade = resolvedGrade;
      nextAnnotation.rating = resolvedRating;
    }

    if (updates.reviewComplete !== undefined || updates.review?.isComplete !== undefined) {
      nextAnnotation.reviewComplete = updates.reviewComplete ?? updates.review?.isComplete;
    } else if (
      updates.review?.strategy !== undefined ||
      updates.notes !== undefined ||
      updates.exitReason !== undefined ||
      explicitGrade !== undefined ||
      explicitRating !== undefined
    ) {
      const mergedStrat = nextAnnotation.strategy ?? baseTrade.review?.strategy ?? '';
      const mergedNotes = nextAnnotation.notes ?? baseTrade.notes ?? '';
      nextAnnotation.reviewComplete = Boolean(
        mergedStrat.trim() || mergedNotes.trim() || nextAnnotation.exitReason || nextAnnotation.setupGrade
      );
    }

    if (updates.review) {
      nextAnnotation.review = {
        ...(existing?.review || {}),
        ...updates.review,
      };
    }

    // Handle screenshots locally without touching Supabase Storage
    if (updates.screenshots !== undefined) {
      const serverShotIds = new Set(
        (baseTrade.screenshots || [])
          .filter((s) => s?.url && !s.url.startsWith('data:') && !s.url.startsWith(IDB_URI_PREFIX))
          .map((s) => s.id)
      );
      const nextIds = new Set(updates.screenshots.map((s) => s.id));
      const removedServerIds = Array.from(serverShotIds).filter((id) => !nextIds.has(id));
      const existingRemoved = new Set(existing?.removedScreenshotIds || []);
      for (const rId of removedServerIds) existingRemoved.add(rId);
      // If a server screenshot re-appears in updates.screenshots, un-remove it
      for (const keptId of nextIds) existingRemoved.delete(keptId);
      nextAnnotation.removedScreenshotIds = Array.from(existingRemoved);

      const localOnlyShots = updates.screenshots.filter(
        (s) => !serverShotIds.has(s.id) || s.url?.startsWith('data:') || s.url?.startsWith(IDB_URI_PREFIX)
      );
      nextAnnotation.localScreenshots = await this.dehydrateScreenshots(userId, localOnlyShots);
    }

    // Record optional execution overrides ONLY if explicitly provided and differing from baseTrade
    const execFields = [
      'journalId',
      'symbol',
      'direction',
      'status',
      'entryTime',
      'exitTime',
      'entryPrice',
      'exitPrice',
      'volume',
      'stopLoss',
      'takeProfit',
      'netPnl',
      'grossPnl',
      'rMultiple',
    ] as const;

    const overrides: NonNullable<LocalTradeAnnotation['executionOverrides']> = {
      ...(existing?.executionOverrides || {}),
    };

    for (const key of execFields) {
      if (updates[key] !== undefined) {
        (overrides as any)[key] = updates[key];
      }
    }

    if (Object.keys(overrides).length > 0) {
      nextAnnotation.executionOverrides = overrides;
    }

    allAnnotations[baseTrade.id] = nextAnnotation;
    this.writeJson(map, allAnnotations);

    const merged = this.applyAnnotationToTradeSync(baseTrade, nextAnnotation);
    return this.hydrateTrade(merged);
  }

  public applyAnnotationToTradeSync(
    baseTrade: Trade,
    annotation: LocalTradeAnnotation | null
  ): Trade {
    if (!annotation) return baseTrade;

    const exec = annotation.executionOverrides || {};
    const nextDirection = exec.direction ?? baseTrade.direction;
    const nextStatus = exec.status ?? baseTrade.status;
    const nextEntryPrice = exec.entryPrice ?? baseTrade.entryPrice;
    const nextExitPrice = exec.exitPrice !== undefined ? exec.exitPrice : baseTrade.exitPrice;
    const nextStopLoss = exec.stopLoss !== undefined ? exec.stopLoss : baseTrade.stopLoss;
    const nextTakeProfit = exec.takeProfit !== undefined ? exec.takeProfit : baseTrade.takeProfit;

    const hasExecPriceChange =
      exec.direction !== undefined ||
      exec.status !== undefined ||
      exec.entryPrice !== undefined ||
      exec.exitPrice !== undefined ||
      exec.stopLoss !== undefined ||
      exec.takeProfit !== undefined;

    const rMultiple =
      exec.rMultiple !== undefined
        ? exec.rMultiple
        : hasExecPriceChange
        ? calculateTradeRMultiple(
            nextDirection,
            Number(nextEntryPrice),
            nextExitPrice !== undefined ? Number(nextExitPrice) : undefined,
            nextStopLoss !== undefined ? Number(nextStopLoss) : undefined,
            nextTakeProfit !== undefined ? Number(nextTakeProfit) : undefined,
            nextStatus
          )
        : baseTrade.rMultiple;

    const strategy =
      annotation.strategy !== undefined
        ? annotation.strategy
        : annotation.review?.strategy !== undefined
        ? annotation.review.strategy
        : baseTrade.review?.strategy || '';

    const notes = annotation.notes !== undefined ? annotation.notes : baseTrade.notes;
    const exitReason =
      annotation.exitReason !== undefined
        ? annotation.exitReason
        : annotation.review?.exitReason !== undefined
        ? annotation.review.exitReason
        : baseTrade.exitReason ?? baseTrade.review?.exitReason;

    const setupGrade =
      annotation.setupGrade ??
      annotation.review?.setupGrade ??
      (annotation.rating !== undefined
        ? scoreToGrade(annotation.rating)
        : baseTrade.setupGrade ?? baseTrade.review?.setupGrade);

    const rating =
      annotation.rating ??
      annotation.review?.rating ??
      (setupGrade ? gradeToScore(setupGrade) : baseTrade.rating ?? baseTrade.review?.rating);

    const reviewComplete =
      annotation.reviewComplete !== undefined
        ? annotation.reviewComplete
        : annotation.review?.isComplete !== undefined
        ? annotation.review.isComplete
        : baseTrade.reviewComplete ?? baseTrade.review?.isComplete ?? Boolean(strategy.trim() || notes?.trim());

    const removedSet = new Set(annotation.removedScreenshotIds || []);
    const baseShots = (baseTrade.screenshots || []).filter((s) => !removedSet.has(s.id));
    const localShots = annotation.localScreenshots || [];
    const mergedShots: ScreenshotMeta[] = [];
    const seenIds = new Set<string>();
    for (const sc of [...baseShots, ...localShots]) {
      if (!sc || seenIds.has(sc.id)) continue;
      seenIds.add(sc.id);
      mergedShots.push(sc);
    }

    const mergedReview: TradeReview = {
      ...baseTrade.review,
      ...(annotation.review || {}),
      strategy,
      isComplete: reviewComplete,
      setupGrade,
      rating,
      exitReason,
    };

    return {
      ...baseTrade,
      ...exec,
      rMultiple,
      notes,
      exitReason,
      rating,
      setupGrade,
      reviewComplete,
      review: mergedReview,
      screenshots: mergedShots,
      updatedAt: annotation.updatedAt || baseTrade.updatedAt,
    };
  }

  public async applyAnnotationToTrade(
    userId: string,
    baseTrade: Trade
  ): Promise<Trade> {
    const allAnnotations = this.getAnnotationsMap(userId);
    const ann = this.findAnnotationForTrade(allAnnotations, baseTrade);
    const merged = this.applyAnnotationToTradeSync(baseTrade, ann);
    return this.hydrateTrade(merged);
  }

  public async removeAnnotation(userId: string, tradeId: string): Promise<void> {
    const allAnnotations = this.getAnnotationsMap(userId);
    const target = allAnnotations[tradeId];
    if (!target) return;

    const scope = normalizeUserScope(userId);
    for (const sc of target.localScreenshots || []) {
      if (sc?.id) {
        await this.deleteMediaBlob(`${scope}::${sc.id}`);
      }
    }
    delete allAnnotations[tradeId];
    this.writeJson(this.getAnnotationsKey(userId), allAnnotations);
  }

  // ---------------------------------------------------------------------------
  // Locally Deleted Legacy Server Trade IDs (so deleted manual cloud rows never hit server)
  // ---------------------------------------------------------------------------

  private getDeletedIdsKey(userId: string): string {
    return `${DELETED_IDS_PREFIX}${normalizeUserScope(userId)}`;
  }

  public getDeletedTradeIds(userId: string): Set<string> {
    const list = this.readJson<string[]>(this.getDeletedIdsKey(userId), []);
    return new Set(list);
  }

  public markTradeDeletedLocally(userId: string, tradeId: string): void {
    const current = this.getDeletedTradeIds(userId);
    current.add(tradeId);
    this.writeJson(this.getDeletedIdsKey(userId), Array.from(current));
  }

  public async clearUserLocalData(userId: string): Promise<void> {
    const scope = normalizeUserScope(userId);
    const manualTrades = this.getRawManualTrades(userId);
    const annotations = this.getAnnotationsMap(userId);

    for (const t of manualTrades) {
      for (const sc of t.screenshots || []) {
        if (sc?.id) await this.deleteMediaBlob(`${scope}::${sc.id}`);
      }
    }
    for (const ann of Object.values(annotations)) {
      for (const sc of ann.localScreenshots || []) {
        if (sc?.id) await this.deleteMediaBlob(`${scope}::${sc.id}`);
      }
    }

    try {
      this.storage.removeItem(this.getManualTradesKey(userId));
      this.storage.removeItem(this.getAnnotationsKey(userId));
      this.storage.removeItem(this.getDeletedIdsKey(userId));
    } catch {}
  }
}

export const localTradeStore = new LocalTradeStore();
