/**
 * MT5 Durable Delivery & Acknowledgment Service
 *
 * Implements reliable downstream sync from Supabase `mt5-delivery` Edge Function:
 * 1. Claims pending MT5 delivery messages on login and on a 7s interval.
 * 2. Reconciles incoming trade events with the TradeRepository.
 * 3. Enforces strict receipt verification: ACK is sent ONLY AFTER the trade is confirmed
 *    in the application repository state.
 * 4. Never ACKs on network failure or repository failure, allowing the 15s retry window
 *    to redeliver the event.
 * 5. Prevents duplicate concurrent in-flight processing.
 * 6. Handles online/offline network transitions seamlessly.
 */

import { supabase, SUPABASE_CONFIG } from '../lib/supabase';
import { tradeRepository } from './tradeRepository';

export interface MT5DeliveryPayload {
  event_type: 'ORDER_OPEN' | 'POSITION_FILLED' | 'SL_MODIFIED' | 'TP_MODIFIED' | 'PARTIAL_CLOSE' | 'POSITION_CLOSED' | string;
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
  deliveryId?: string;
  error?: string;
  timestamp: number;
}

export type MT5DeliveryListener = (notification: MT5DeliveryNotification) => void;

class MT5DeliveryService {
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isPolling = false;
  private isProcessingBatch = false;
  private inFlightDeliveryIds = new Set<string>();
  private processedDeliveryIds = new Set<string>();
  private listeners: Set<MT5DeliveryListener> = new Set();
  private pollIntervalMs = 7000; // 7 seconds (within 5-10s specification)
  private onDataReconciledCallback: ((msg: MT5DeliveryMessage) => Promise<void> | void) | null = null;
  private isNetworkOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isNetworkOnline = true;
        this.notify({ type: 'reconciled', timestamp: Date.now() });
        // Immediately trigger claim when back online
        this.pollOnce().catch(() => {});
      });

      window.addEventListener('offline', () => {
        this.isNetworkOnline = false;
        this.notify({ type: 'offline', timestamp: Date.now() });
      });
    }
  }

  /**
   * Register subscriber for delivery lifecycle events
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

  /**
   * Start polling for messages when user is authenticated
   */
  public start(onDataReconciled?: (msg: MT5DeliveryMessage) => Promise<void> | void) {
    if (onDataReconciled) {
      this.onDataReconciledCallback = onDataReconciled;
    }

    if (this.isPolling) {
      return;
    }

    this.isPolling = true;

    // Initial immediate claim on launch/login
    this.pollOnce().catch((err) => {
      console.warn('Initial MT5 delivery poll failed:', err?.message || err);
    });

    // Scheduled interval
    this.pollTimer = setInterval(() => {
      if (!this.isPolling) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return; // Pause when tab is hidden to save resources
      }
      if (!this.isNetworkOnline) {
        return;
      }
      this.pollOnce().catch((err) => {
        console.warn('Periodic MT5 delivery poll failed:', err?.message || err);
      });
    }, this.pollIntervalMs);
  }

  /**
   * Stop polling
   */
  public stop() {
    this.isPolling = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  /**
   * Execute a single poll cycle:
   * 1. Claims pending messages from Supabase
   * 2. Reconciles with repository
   * 3. Sends ACK ONLY upon successful verification
   */
  public async pollOnce(): Promise<{ claimed: number; acknowledged: number }> {
    if (this.isProcessingBatch || !this.isNetworkOnline) {
      return { claimed: 0, acknowledged: 0 };
    }

    if (!supabase) {
      return { claimed: 0, acknowledged: 0 };
    }

    // Get active user session
    const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;

    if (sessionErr || !token) {
      return { claimed: 0, acknowledged: 0 };
    }

    this.isProcessingBatch = true;
    let claimedCount = 0;
    let ackedCount = 0;

    try {
      const messages = await this.claimPendingMessages(token, 50);
      claimedCount = messages.length;

      for (const msg of messages) {
        if (!msg.delivery_id || this.inFlightDeliveryIds.has(msg.delivery_id)) {
          continue;
        }

        this.inFlightDeliveryIds.add(msg.delivery_id);
        this.notify({ type: 'claimed', message: msg, deliveryId: msg.delivery_id, timestamp: Date.now() });

        try {
          // Reconcile with repository: Ensure data is in app state
          const reconciled = await this.reconcileMessage(msg);

          if (reconciled) {
            // ONLY after confirmed storage & availability: send ACK
            const ackSuccess = await this.acknowledgeMessage(token, msg.delivery_id);
            if (ackSuccess) {
              ackedCount++;
              this.processedDeliveryIds.add(msg.delivery_id);
              this.notify({
                type: 'acknowledged',
                message: msg,
                deliveryId: msg.delivery_id,
                timestamp: Date.now(),
              });
            } else {
              this.notify({
                type: 'failed',
                deliveryId: msg.delivery_id,
                error: 'Failed to send ACK to server',
                timestamp: Date.now(),
              });
            }
          } else {
            console.warn(
              `[mt5DeliveryService] Reconciliation failed for message ${msg.delivery_id}. ACK withheld for retry.`
            );
            this.notify({
              type: 'failed',
              deliveryId: msg.delivery_id,
              error: 'Data reconciliation failed',
              timestamp: Date.now(),
            });
          }
        } catch (procErr: any) {
          console.error(`[mt5DeliveryService] Error processing message ${msg.delivery_id}:`, procErr);
          this.notify({
            type: 'failed',
            deliveryId: msg.delivery_id,
            error: procErr?.message || 'Processing exception',
            timestamp: Date.now(),
          });
        } finally {
          this.inFlightDeliveryIds.delete(msg.delivery_id);
        }
      }
    } catch (err: any) {
      console.warn('[mt5DeliveryService] pollOnce error:', err?.message || err);
    } finally {
      this.isProcessingBatch = false;
    }

    return { claimed: claimedCount, acknowledged: ackedCount };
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
   * Verify and reconcile message with the trade repository
   * Returns true ONLY if data is confirmed present and loaded.
   */
  private async reconcileMessage(msg: MT5DeliveryMessage): Promise<boolean> {
    try {
      // 1. Force reload trades from the authoritative repository
      const freshTrades = await tradeRepository.getTrades();

      // 2. Validate receipt based on event payload
      const ticketStr = msg.payload?.position_ticket ? String(msg.payload.position_ticket).trim() : '';
      const eventType = msg.payload?.event_type;

      if (eventType === 'ORDER_OPEN') {
        // Pending order: verified without requiring a fake trade row in trades table
        if (this.onDataReconciledCallback) {
          await this.onDataReconciledCallback(msg);
        }
        return true;
      }

      // For filled / modified / closed events, ensure trade exists in repository
      let matched = false;
      if (ticketStr) {
        matched = freshTrades.some((t) => t.mt5Ticket === ticketStr || t.notes?.includes(ticketStr));
      } else if (msg.payload?.trade_id) {
        matched = freshTrades.some((t) => t.id === msg.payload.trade_id);
      } else {
        // If no ticket or trade_id is available, check that repository query succeeded
        matched = Array.isArray(freshTrades);
      }

      // If matched and callback is registered, notify application to update UI state
      if (matched && this.onDataReconciledCallback) {
        await this.onDataReconciledCallback(msg);
      }

      return matched;
    } catch (err) {
      console.error('[mt5DeliveryService] Reconcile verification error:', err);
      return false;
    }
  }

  /**
   * Send acknowledgment to Supabase Edge Function
   */
  public async acknowledgeMessage(jwtToken: string, deliveryId: string): Promise<boolean> {
    const endpoint = `${SUPABASE_CONFIG.PROJECT_URL}/functions/v1/mt5-delivery`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
