/**
 * MT5 Durable Delivery & Acknowledgment Service (v5)
 *
 * Implements high-throughput, resilient downstream sync from Supabase `mt5-delivery` Edge Function:
 * 1. Private Realtime channel `mt5-delivery:${userId}` listening for `mt5_delivery_available` signal.
 * 2. Adaptive backup polling with random jitter (only backup; pauses on tab blur / offline).
 * 3. Immediate wake-up on network reconnect ('online') and tab focus ('visibilitychange').
 * 4. Strict single-flight polling cycle protection (prevents overlapping concurrent poll runs).
 * 5. Idempotency protection with delivery_id and idempotency_key deduplication (preserves existing queue).
 * 6. Batch-level caching: fetches trade repository state once per batch, checking both position_ticket & trade_id.
 * 7. Worker-pool concurrency limit (5 concurrent messages) with complete error isolation.
 * 8. Strict conditional ACK contract: sends ACK ONLY after confirmed repository verification AND app state update.
 */

import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, SUPABASE_CONFIG } from '../lib/supabase';
import { tradeRepository } from './tradeRepository';
import { Trade } from '../types';

export interface MT5DeliveryPayload {
  event_type:
    | 'ORDER_OPEN'
    | 'POSITION_FILLED'
    | 'SL_MODIFIED'
    | 'TP_MODIFIED'
    | 'PARTIAL_CLOSE'
    | 'POSITION_CLOSED'
    | string;
  position_ticket: string | number;
  order_ticket?: string | number;
  deal_ticket?: string | number;
  symbol: string;
  direction?: 'LONG' | 'SHORT' | 'long' | 'short';
  volume?: number;
  price?: number;
  stop_loss?: number | null;
  take_profit?: number | null;
  profit?: number;
  commission?: number;
  swap?: number;
  timestamp: string;
  account_id?: string;
  trade_id?: string | null;
  [key: string]: any;
}

export interface MT5DeliveryMessage {
  delivery_id: string;
  user_id: string;
  connection_id?: string;
  idempotency_key: string;
  payload: MT5DeliveryPayload;
  status: 'pending' | 'delivered' | 'acknowledged';
  received_at: string;
  delivered_at?: string;
  last_attempt_at?: string;
  acknowledged_at?: string;
  delete_after?: string;
  delivery_attempts: number;
}

export interface MT5DeliveryNotification {
  type: 'claimed' | 'reconciled' | 'acknowledged' | 'failed' | 'offline';
  message?: MT5DeliveryMessage;
  matchedTrade?: Trade | null;
  deliveryId?: string;
  error?: string;
  timestamp: number;
}

export type MT5DeliveryListener = (notification: MT5DeliveryNotification) => void;
export type MT5ReconciliationHandler = (
  msg: MT5DeliveryMessage,
  matchedTrade: Trade | null
) => Promise<void> | void;

class MT5DeliveryService {
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private realtimeChannel: RealtimeChannel | null = null;
  private currentUserId: string | null = null;
  private isPolling = false;
  private isPollingCycleRunning = false;
  private isRealtimeConnected = false;
  private consecutiveEmptyPolls = 0;
  private inFlightDeliveryIds = new Set<string>();
  private processedDeliveryIds = new Set<string>();
  private processedIdempotencyKeys = new Set<string>();
  private listeners: Set<MT5DeliveryListener> = new Set();
  private onDataReconciledCallback: MT5ReconciliationHandler | null = null;
  private isNetworkOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private concurrencyLimit = 5;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isNetworkOnline = true;
        this.notify({ type: 'reconciled', timestamp: Date.now() });
        if (this.isPolling) {
          this.consecutiveEmptyPolls = 0;
          this.pollOnce().catch(() => {});
        }
      });

      window.addEventListener('offline', () => {
        this.isNetworkOnline = false;
        this.notify({ type: 'offline', timestamp: Date.now() });
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.isPolling && this.isNetworkOnline) {
          this.consecutiveEmptyPolls = 0;
          this.pollOnce().catch(() => {});
        }
      });
    }
  }

  /**
   * Register subscriber for delivery lifecycle notifications
   */
  public addListener(listener: MT5DeliveryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(notification: MT5DeliveryNotification) {
    this.listeners.forEach((listener) => {
      try {
        listener(notification);
      } catch (err) {
        console.error('Error in MT5Delivery listener:', err);
      }
    });
  }

  private addRandomJitter(baseMs: number, jitterRatio = 0.25): number {
    const spread = baseMs * jitterRatio;
    const offset = (Math.random() * 2 - 1) * spread;
    return Math.max(250, Math.round(baseMs + offset));
  }

  private computeNextBackupDelayMs(lastClaimedCount: number): number {
    // When messages are actively queued (e.g. draining backlog), follow up quickly with small jitter
    if (lastClaimedCount > 0) {
      return this.addRandomJitter(450, 0.35);
    }

    // Adaptive backoff when queue is empty; slower when Realtime channel is healthy
    if (this.isRealtimeConnected) {
      const step = Math.min(this.consecutiveEmptyPolls, 2); // 15s -> 30s -> 60s
      const base = 15000 * Math.pow(2, step);
      return this.addRandomJitter(Math.min(base, 60000), 0.2);
    }

    // Fallback polling when Realtime is not subscribed yet: 8s -> 12s -> 18s -> 27s
    const step = Math.min(this.consecutiveEmptyPolls, 3);
    const base = 8000 * Math.pow(1.5, step);
    return this.addRandomJitter(Math.min(base, 30000), 0.2);
  }

  private scheduleNextBackupPoll(delayMs: number) {
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (!this.isPolling) return;

    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      if (!this.isPolling) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        this.scheduleNextBackupPoll(this.addRandomJitter(15000, 0.2));
        return;
      }
      if (!this.isNetworkOnline) {
        this.scheduleNextBackupPoll(this.addRandomJitter(15000, 0.2));
        return;
      }
      this.pollOnce().catch((err) => {
        console.warn('Backup MT5 delivery poll failed:', err?.message || err);
      });
    }, delayMs);
  }

  private teardownRealtimeChannel() {
    this.isRealtimeConnected = false;
    if (this.realtimeChannel && supabase) {
      const ch = this.realtimeChannel;
      this.realtimeChannel = null;
      supabase.removeChannel(ch).catch(() => {});
    }
  }

  private setupRealtimeChannel(userId: string) {
    if (!supabase || !userId) return;
    this.teardownRealtimeChannel();

    // Ensure private channel auth token is set on Realtime client
    supabase.auth
      .getSession()
      .then(({ data }) => {
        const token = data?.session?.access_token;
        if (token && (supabase as any)?.realtime?.setAuth) {
          (supabase as any).realtime.setAuth(token);
        }
      })
      .catch(() => {});

    this.realtimeChannel = supabase
      .channel(`mt5-delivery:${userId}`, {
        config: { private: true },
      })
      .on('broadcast', { event: 'mt5_delivery_available' }, () => {
        // Notification is strictly a wake-up signal; fetch actual data via Edge Function `claim`
        if (!this.isPolling || !this.isNetworkOnline) return;
        this.consecutiveEmptyPolls = 0;
        this.pollOnce().catch((err) => {
          console.warn('[mt5DeliveryService] Realtime-triggered claim failed:', err?.message || err);
        });
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.isRealtimeConnected = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          this.isRealtimeConnected = false;
        }
      });
  }

  /**
   * Start MT5 delivery sync for an authenticated user (Realtime + adaptive backup polling).
   */
  public start(
    userIdOrHandler?: string | MT5ReconciliationHandler,
    onDataReconciled?: MT5ReconciliationHandler
  ) {
    const userId = typeof userIdOrHandler === 'string' ? userIdOrHandler : null;
    const handler = typeof userIdOrHandler === 'function' ? userIdOrHandler : onDataReconciled;

    if (handler) {
      this.onDataReconciledCallback = handler;
    }

    if (this.isPolling && this.currentUserId === userId) {
      return;
    }

    // If switching users, clean up prior user's channel and deduplication state
    if (this.isPolling && this.currentUserId !== userId) {
      this.stop();
      if (handler) {
        this.onDataReconciledCallback = handler;
      }
    }

    this.currentUserId = userId;
    this.isPolling = true;
    this.consecutiveEmptyPolls = 0;

    if (userId) {
      this.setupRealtimeChannel(userId);
    } else if (supabase) {
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (data?.user?.id && this.isPolling && !this.currentUserId) {
            this.currentUserId = data.user.id;
            this.setupRealtimeChannel(data.user.id);
          }
        })
        .catch(() => {});
    }

    // Initial immediate claim on login/start
    this.pollOnce().catch((err) => {
      console.warn('Initial MT5 delivery poll failed:', err?.message || err);
    });
  }

  /**
   * Stop Realtime subscription and backup polling completely (e.g. on logout or teardown).
   */
  public stop() {
    this.isPolling = false;
    this.isPollingCycleRunning = false;
    this.currentUserId = null;
    this.consecutiveEmptyPolls = 0;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    this.teardownRealtimeChannel();
    this.inFlightDeliveryIds.clear();
    this.processedDeliveryIds.clear();
    this.processedIdempotencyKeys.clear();
    this.onDataReconciledCallback = null;
  }

  /**
   * Execute a single claim & reconciliation cycle:
   * 1. Claims pending messages from Supabase `mt5-delivery`
   * 2. Pre-caches repository trade state once for the entire batch
   * 3. Reconciles with repository checking both position_ticket and trade_id
   * 4. Updates app state FIRST, then sends ACK ONLY on confirmed success
   */
  public async pollOnce(): Promise<{ claimed: number; acknowledged: number }> {
    if (this.isPollingCycleRunning || !this.isNetworkOnline || !this.isPolling) {
      return { claimed: 0, acknowledged: 0 };
    }

    if (!supabase) {
      return { claimed: 0, acknowledged: 0 };
    }

    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    const sessionUserId = sessionData?.session?.user?.id;

    if (sessionErr || !token) {
      return { claimed: 0, acknowledged: 0 };
    }

    // Guard against user mismatch if session changed mid-flight
    if (this.currentUserId && sessionUserId && this.currentUserId !== sessionUserId) {
      return { claimed: 0, acknowledged: 0 };
    }

    this.isPollingCycleRunning = true;
    let claimedCount = 0;
    let ackedCount = 0;

    try {
      const messages = await this.claimPendingMessages(token, 50);
      claimedCount = messages.length;

      if (messages.length === 0) {
        this.consecutiveEmptyPolls++;
        return { claimed: 0, acknowledged: 0 };
      }

      this.consecutiveEmptyPolls = 0;

      // Pre-fetch fresh trades ONCE for the entire batch
      const freshTrades = await tradeRepository.getTrades();
      const tradesById = new Map<string, Trade>();
      const tradesByTicket = new Map<string, Trade>();

      for (const t of freshTrades) {
        if (t.id) tradesById.set(t.id.trim(), t);
        if (t.mt5Ticket) tradesByTicket.set(String(t.mt5Ticket).trim(), t);
      }

      // Filter out duplicate messages currently in-flight or already processed
      const validMessages: MT5DeliveryMessage[] = [];
      for (const msg of messages) {
        if (!msg.delivery_id) continue;
        if (this.inFlightDeliveryIds.has(msg.delivery_id)) continue;

        const alreadyProcessedByDelivery = this.processedDeliveryIds.has(msg.delivery_id);
        const alreadyProcessedByKey =
          Boolean(msg.idempotency_key) && this.processedIdempotencyKeys.has(msg.idempotency_key);

        if (alreadyProcessedByDelivery || alreadyProcessedByKey) {
          // Already processed & applied in app state during this session: safely ACK without duplicating work
          const ackOk = await this.acknowledgeMessage(token, msg.delivery_id);
          if (ackOk) {
            this.processedDeliveryIds.add(msg.delivery_id);
            ackedCount++;
          }
          continue;
        }

        validMessages.push(msg);
      }

      if (validMessages.length > 0) {
        const results = await this.processBatchWithConcurrency(
          validMessages,
          token,
          tradesById,
          tradesByTicket,
          this.concurrencyLimit
        );

        ackedCount += results.filter((r) => r.acknowledged).length;
      }
    } catch (err: any) {
      console.warn('[mt5DeliveryService] pollOnce cycle error:', err?.message || err);
    } finally {
      this.isPollingCycleRunning = false;
      if (this.isPolling) {
        const nextDelay = this.computeNextBackupDelayMs(claimedCount);
        this.scheduleNextBackupPoll(nextDelay);
      }
    }

    return { claimed: claimedCount, acknowledged: ackedCount };
  }

  /**
   * Process a batch of messages with a concurrency limit
   */
  private async processBatchWithConcurrency(
    messages: MT5DeliveryMessage[],
    jwtToken: string,
    tradesById: Map<string, Trade>,
    tradesByTicket: Map<string, Trade>,
    limit: number
  ): Promise<Array<{ deliveryId: string; acknowledged: boolean }>> {
    const results: Array<{ deliveryId: string; acknowledged: boolean }> = [];
    let currentIndex = 0;

    const worker = async (): Promise<void> => {
      while (currentIndex < messages.length) {
        const idx = currentIndex++;
        const msg = messages[idx];
        if (!msg) break;

        const deliveryId = msg.delivery_id;
        this.inFlightDeliveryIds.add(deliveryId);
        this.notify({
          type: 'claimed',
          message: msg,
          deliveryId,
          timestamp: Date.now(),
        });

        try {
          // Step 1: Verify data in Repository using batch-cached maps (checking both position_ticket & trade_id)
          const reconciliation = await this.reconcileMessage(msg, tradesById, tradesByTicket);

          if (!reconciliation.success) {
            console.warn(
              `[mt5DeliveryService] Reconciliation failed for message ${deliveryId}. ACK withheld for retry.`
            );
            this.notify({
              type: 'failed',
              deliveryId,
              error: reconciliation.reason || 'Data reconciliation failed',
              timestamp: Date.now(),
            });
            results.push({ deliveryId, acknowledged: false });
            continue;
          }

          // Step 2: Update app state BEFORE sending ACK
          if (this.onDataReconciledCallback) {
            try {
              await this.onDataReconciledCallback(msg, reconciliation.trade);
            } catch (cbErr: any) {
              console.warn(
                `[mt5DeliveryService] App state update failed for ${deliveryId}; ACK withheld:`,
                cbErr
              );
              this.notify({
                type: 'failed',
                deliveryId,
                error: cbErr?.message || 'App state update failed',
                timestamp: Date.now(),
              });
              results.push({ deliveryId, acknowledged: false });
              continue;
            }
          }

          // Step 3: ONLY AFTER Repository confirmation AND App state update: send ACK
          const ackSuccess = await this.acknowledgeMessage(jwtToken, deliveryId);

          if (ackSuccess) {
            this.processedDeliveryIds.add(deliveryId);
            if (msg.idempotency_key) {
              this.processedIdempotencyKeys.add(msg.idempotency_key);
            }

            this.notify({
              type: 'acknowledged',
              message: msg,
              matchedTrade: reconciliation.trade,
              deliveryId,
              timestamp: Date.now(),
            });

            results.push({ deliveryId, acknowledged: true });
          } else {
            this.notify({
              type: 'failed',
              deliveryId,
              error: 'Failed to send ACK to server',
              timestamp: Date.now(),
            });
            results.push({ deliveryId, acknowledged: false });
          }
        } catch (procErr: any) {
          console.error(`[mt5DeliveryService] Exception processing message ${deliveryId}:`, procErr);
          this.notify({
            type: 'failed',
            deliveryId,
            error: procErr?.message || 'Processing exception',
            timestamp: Date.now(),
          });
          results.push({ deliveryId, acknowledged: false });
        } finally {
          this.inFlightDeliveryIds.delete(deliveryId);
        }
      }
    };

    const workers = Array.from({ length: Math.min(limit, messages.length) }, () => worker());
    await Promise.all(workers);

    return results;
  }

  /**
   * Request pending delivery messages from Supabase Edge Function
   */
  public async claimPendingMessages(jwtToken: string, limit = 50): Promise<MT5DeliveryMessage[]> {
    const endpoint = `${SUPABASE_CONFIG.PROJECT_URL}/functions/v1/mt5-delivery`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_CONFIG.PUBLISHABLE_KEY,
          'Authorization': `Bearer ${jwtToken}`,
        },
        body: JSON.stringify({ action: 'claim', limit }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`claim returned HTTP ${res.status}: ${errorText}`);
      }

      const json = await res.json();
      if (json && Array.isArray(json.messages)) {
        return json.messages as MT5DeliveryMessage[];
      }
      return [];
    } catch (err: any) {
      console.warn('[mt5DeliveryService] Failed to claim messages:', err?.message || err);
      return [];
    }
  }

  /**
   * Reconcile trade message against batch-cached repository state:
   * 1. Check position_ticket first in batch map.
   * 2. If position_ticket match fails (or is absent), explicitly check trade_id as well.
   * 3. Only fall back to direct repository query if batch maps were not provided.
   * 4. Handle ORDER_OPEN without creating fake trades.
   */
  public async reconcileMessage(
    msg: MT5DeliveryMessage,
    tradesById?: Map<string, Trade>,
    tradesByTicket?: Map<string, Trade>
  ): Promise<{ success: boolean; trade: Trade | null; reason?: string }> {
    const payload = msg.payload || ({} as MT5DeliveryPayload);
    const eventType = payload.event_type;
    const ticketStr = payload.position_ticket ? String(payload.position_ticket).trim() : '';
    const payloadTradeId = payload.trade_id ? String(payload.trade_id).trim() : '';

    // Pending orders do NOT create a trade row in `trades`
    if (eventType === 'ORDER_OPEN') {
      return { success: true, trade: null };
    }

    const hasBatchCache = Boolean(tradesById || tradesByTicket);
    let matchedTrade: Trade | null = null;

    // 1. Check position_ticket in batch map
    if (ticketStr && tradesByTicket?.has(ticketStr)) {
      matchedTrade = tradesByTicket.get(ticketStr)!;
    }

    // 2. If position_ticket match failed, explicitly check trade_id in batch map
    if (!matchedTrade && payloadTradeId && tradesById?.has(payloadTradeId)) {
      matchedTrade = tradesById.get(payloadTradeId)!;
    }

    // 3. Standalone fallback ONLY when caller did not supply batch maps
    if (!matchedTrade && !hasBatchCache) {
      if (payloadTradeId) {
        matchedTrade = await tradeRepository.getTradeById(payloadTradeId);
      }
      if (!matchedTrade && ticketStr) {
        const all = await tradeRepository.getTrades();
        matchedTrade =
          all.find(
            (t) =>
              t.mt5Ticket === ticketStr ||
              (payloadTradeId ? t.id === payloadTradeId : false)
          ) || null;
      }
    }

    if (!matchedTrade) {
      return {
        success: false,
        trade: null,
        reason: `Trade record not found in repository for position_ticket '${ticketStr}' or trade_id '${payloadTradeId}'.`,
      };
    }

    if (eventType === 'PARTIAL_CLOSE') {
      return { success: true, trade: matchedTrade };
    } else if (eventType === 'POSITION_CLOSED') {
      return { success: true, trade: matchedTrade };
    } else if (eventType === 'SL_MODIFIED' || eventType === 'TP_MODIFIED') {
      return { success: true, trade: matchedTrade };
    } else if (eventType === 'POSITION_FILLED') {
      return { success: true, trade: matchedTrade };
    }

    return { success: true, trade: matchedTrade };
  }

  /**
   * Send acknowledgment to Supabase Edge Function (v5 contract)
   * Expects: { success: true, status: 'acknowledged' }
   */
  public async acknowledgeMessage(jwtToken: string, deliveryId: string): Promise<boolean> {
    const endpoint = `${SUPABASE_CONFIG.PROJECT_URL}/functions/v1/mt5-delivery`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_CONFIG.PUBLISHABLE_KEY,
          'Authorization': `Bearer ${jwtToken}`,
        },
        body: JSON.stringify({ action: 'ack', delivery_id: deliveryId }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.warn(`[mt5DeliveryService] ACK failed for ${deliveryId}: HTTP ${res.status} - ${errText}`);
        return false;
      }

      const json = await res.json();
      return Boolean(json?.success && json?.status === 'acknowledged');
    } catch (err: any) {
      console.warn(`[mt5DeliveryService] ACK request failed for ${deliveryId}:`, err?.message || err);
      return false;
    }
  }

  public getInFlightCount(): number {
    return this.inFlightDeliveryIds.size;
  }

  public getProcessedCount(): number {
    return this.processedDeliveryIds.size;
  }

  public isRunning(): boolean {
    return this.isPolling;
  }
}

export const mt5DeliveryService = new MT5DeliveryService();

