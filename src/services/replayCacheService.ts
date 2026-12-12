/**
 * TradeJournal IndexedDB Offline Replay Cache
 * Provides high-performance persistent browser storage for OHLC historical candle data.
 * Guarantees cross-user isolation and offline replay capability.
 */

import { CandleBar, ReplayTimeframe } from '../types';

const DB_NAME = 'TradeJournal_ReplayCache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'candle_datasets';

export interface CachedDatasetRecord {
  cacheKey: string;
  userId: string;
  symbol: string;
  timeframe: ReplayTimeframe;
  startTime: number; // in seconds
  endTime: number; // in seconds
  bars: CandleBar[];
  cachedAt: string;
  lastAccessedAt: string;
  accessCount: number;
}

class ReplayCacheService {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private async getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    if (typeof window === 'undefined' || !window.indexedDB) {
      return Promise.reject(new Error('IndexedDB is not supported in this environment'));
    }

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
          store.createIndex('by_user', 'userId', { unique: false });
          store.createIndex('by_user_sym_tf', ['userId', 'symbol', 'timeframe'], { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
    });

    return this.dbPromise;
  }

  private generateKey(userId: string, symbol: string, timeframe: ReplayTimeframe, startSec: number, endSec: number): string {
    const safeUser = (userId || 'demo_local').trim().toLowerCase();
    const safeSymbol = symbol.trim().toUpperCase();
    // Bounded range key bucketed by 4-hour windows
    const rangeBucket = `${Math.floor(startSec / 14400)}_${Math.ceil(endSec / 14400)}`;
    return `${safeUser}::${safeSymbol}::${timeframe}::${rangeBucket}`;
  }

  /**
   * Retrieve cached candle dataset from IndexedDB for a given trade window.
   */
  async getCachedCandles(
    userId: string,
    symbol: string,
    timeframe: ReplayTimeframe,
    startSec: number,
    endSec: number
  ): Promise<CandleBar[] | null> {
    try {
      const db = await this.getDB();
      const safeUser = (userId || 'demo_local').trim().toLowerCase();
      const safeSymbol = symbol.trim().toUpperCase();

      return new Promise<CandleBar[] | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('by_user_sym_tf');
        const request = index.getAll([safeUser, safeSymbol, timeframe]);

        request.onsuccess = () => {
          const records: CachedDatasetRecord[] = request.result || [];
          if (records.length === 0) {
            resolve(null);
            return;
          }

          // 1. Prefer a record whose range covers [startSec, endSec]
          for (const rec of records) {
            if (rec.userId !== safeUser) continue;
            if (rec.startTime <= startSec && rec.endTime >= endSec && rec.bars && rec.bars.length > 0) {
              this.touchRecord(rec.cacheKey).catch(() => {});
              if (rec.bars.length > 3000) {
                const sliced = rec.bars.filter((b) => b.time >= startSec && b.time <= endSec);
                resolve(sliced.length > 0 ? sliced : rec.bars);
              } else {
                resolve(rec.bars);
              }
              return;
            }
          }

          // 2. Fallback: assemble overlapping bars from restored/partial records matching [startSec, endSec]
          const mergedByTime = new Map<number, CandleBar>();
          let matchedAny = false;
          for (const rec of records) {
            if (rec.userId !== safeUser || !rec.bars || rec.bars.length === 0) continue;
            const recMin = Math.min(rec.startTime, rec.bars[0].time);
            const recMax = Math.max(rec.endTime, rec.bars[rec.bars.length - 1].time);
            if (recMax < startSec || recMin > endSec) continue;

            for (const bar of rec.bars) {
              if (bar.time >= startSec && bar.time <= endSec) {
                mergedByTime.set(bar.time, bar);
                matchedAny = true;
              }
            }
            this.touchRecord(rec.cacheKey).catch(() => {});
          }

          if (matchedAny && mergedByTime.size > 0) {
            const sorted = Array.from(mergedByTime.values()).sort((a, b) => a.time - b.time);
            resolve(sorted);
            return;
          }

          resolve(null);
        };

        request.onerror = () => {
          resolve(null);
        };
      });
    } catch {
      return null;
    }
  }

  /**
   * Save validated candle dataset to IndexedDB.
   */
  async saveCandles(
    userId: string,
    symbol: string,
    timeframe: ReplayTimeframe,
    startSec: number,
    endSec: number,
    bars: CandleBar[]
  ): Promise<void> {
    if (!bars || bars.length === 0) return;

    try {
      const db = await this.getDB();
      const safeUser = (userId || 'demo_local').trim().toLowerCase();
      const safeSymbol = symbol.trim().toUpperCase();
      const cacheKey = this.generateKey(safeUser, safeSymbol, timeframe, startSec, endSec);

      const record: CachedDatasetRecord = {
        cacheKey,
        userId: safeUser,
        symbol: safeSymbol,
        timeframe,
        startTime: startSec,
        endTime: endSec,
        bars,
        cachedAt: new Date().toISOString(),
        lastAccessedAt: new Date().toISOString(),
        accessCount: 1,
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const putReq = store.put(record);

        putReq.onsuccess = () => resolve();
        putReq.onerror = () => {
          // Check for quota exceeded error and attempt LRU eviction
          if (putReq.error && putReq.error.name === 'QuotaExceededError') {
            this.evictOldest(db).then(() => resolve()).catch(reject);
          } else {
            reject(putReq.error);
          }
        };
      });
    } catch (e) {
      console.warn('ReplayCache save failed:', e);
    }
  }

  /**
   * Evict least recently accessed datasets when quota is tight.
   */
  private async evictOldest(db: IDBDatabase): Promise<void> {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const allReq = store.getAll();

      allReq.onsuccess = () => {
        const records: CachedDatasetRecord[] = allReq.result || [];
        if (records.length <= 5) return;

        // Sort by lastAccessedAt ascending (oldest first)
        records.sort((a, b) => new Date(a.lastAccessedAt).getTime() - new Date(b.lastAccessedAt).getTime());
        // Remove oldest 3
        const toDelete = records.slice(0, 3);
        for (const item of toDelete) {
          store.delete(item.cacheKey);
        }
      };
    } catch {}
  }

  private async touchRecord(cacheKey: string): Promise<void> {
    try {
      const db = await this.getDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(cacheKey);

      getReq.onsuccess = () => {
        const rec = getReq.result as CachedDatasetRecord;
        if (rec) {
          rec.lastAccessedAt = new Date().toISOString();
          rec.accessCount = (rec.accessCount || 0) + 1;
          store.put(rec);
        }
      };
    } catch {}
  }

  /**
   * Export all cached candle datasets belonging to a user for backup packaging.
   */
  async exportAllUserCandles(userId: string): Promise<
    Array<{
      symbol: string;
      timeframe: ReplayTimeframe;
      startTime: number;
      endTime: number;
      bars: CandleBar[];
    }>
  > {
    try {
      const db = await this.getDB();
      const safeUser = (userId || 'demo_local').trim().toLowerCase();

      return new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('by_user');
        const req = index.getAll(safeUser);

        req.onsuccess = () => {
          const records: CachedDatasetRecord[] = req.result || [];
          const results = records
            .filter((rec) => rec.userId === safeUser && Array.isArray(rec.bars) && rec.bars.length > 0)
            .map((rec) => ({
              symbol: rec.symbol,
              timeframe: rec.timeframe,
              startTime: rec.startTime,
              endTime: rec.endTime,
              bars: rec.bars,
            }));
          resolve(results);
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  /**
   * Restore multiple candle datasets into IndexedDB under the target user ID.
   */
  async importCandles(
    userId: string,
    datasets: Array<{
      symbol: string;
      timeframe: ReplayTimeframe;
      startTime: number;
      endTime: number;
      bars: CandleBar[];
    }>
  ): Promise<number> {
    let savedDatasets = 0;
    for (const ds of datasets) {
      if (!ds.symbol || !ds.timeframe || !Array.isArray(ds.bars) || ds.bars.length === 0) continue;
      const startSec = Number.isFinite(ds.startTime) && ds.startTime > 0 ? ds.startTime : ds.bars[0].time;
      const endSec =
        Number.isFinite(ds.endTime) && ds.endTime > 0 ? ds.endTime : ds.bars[ds.bars.length - 1].time;
      await this.saveCandles(userId, ds.symbol, ds.timeframe, startSec, endSec, ds.bars);
      savedDatasets++;
    }
    return savedDatasets;
  }

  /**
   * Clear cache for a specific user upon sign-out to prevent data bleeding.
   */
  async clearUserCache(userId: string): Promise<void> {
    try {
      const db = await this.getDB();
      const safeUser = (userId || 'demo_local').trim().toLowerCase();

      return new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index('by_user');
        const req = index.getAllKeys(safeUser);

        req.onsuccess = () => {
          const keys = req.result || [];
          for (const k of keys) {
            store.delete(k);
          }
          resolve();
        };
        req.onerror = () => resolve();
      });
    } catch {}
  }
}

export const replayCacheService = new ReplayCacheService();
