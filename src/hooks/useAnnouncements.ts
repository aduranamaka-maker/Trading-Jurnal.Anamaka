import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  AnnouncementDismissalRecord,
  AnnouncementRecord,
} from '../types/announcements';
import {
  dismissAnnouncementForCurrentUser,
  fetchAnnouncementsAndDismissals,
  makeDismissalKey,
  partitionActiveAnnouncements,
} from '../services/announcementService';

const REALTIME_FALLBACK_POLL_MS = 30000;
const REALTIME_HEALTHY_RECONCILE_MS = 90000;

export function useAnnouncements(
  userId: string | null | undefined,
  enabled: boolean = true
) {
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [rawAnnouncements, setRawAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [dismissals, setDismissals] = useState<AnnouncementDismissalRecord[]>([]);
  const [optimisticDismissedKeys, setOptimisticDismissedKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [dismissingId, setDismissingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const queuedRefetchRef = useRef(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const isRealtimeConnectedRef = useRef(false);
  const activeUserKeyRef = useRef<string | null>(null);

  const resetState = useCallback(() => {
    setAuthUserId(null);
    setRawAnnouncements([]);
    setDismissals([]);
    setOptimisticDismissedKeys(new Set());
    setDismissingId(null);
  }, []);

  const refreshAnnouncements = useCallback(async () => {
    if (!enabled || !userId || !supabase) {
      resetState();
      return;
    }

    if (inFlightRef.current) {
      queuedRefetchRef.current = true;
      return;
    }

    inFlightRef.current = true;
    const expectedUserId = userId;

    try {
      const result = await fetchAnnouncementsAndDismissals();
      if (!mountedRef.current || activeUserKeyRef.current !== expectedUserId) {
        return;
      }

      if (!result.error || result.rawAnnouncements.length > 0 || !result.authUserId) {
        setAuthUserId(result.authUserId);
        setRawAnnouncements(result.rawAnnouncements);
        setDismissals(result.dismissals);
        setNowMs(Date.now());
      }
    } catch {
      // Isolated failure: dashboard continues working normally
    } finally {
      inFlightRef.current = false;
      if (queuedRefetchRef.current && mountedRef.current && activeUserKeyRef.current === expectedUserId) {
        queuedRefetchRef.current = false;
        refreshAnnouncements();
      }
    }
  }, [enabled, userId, resetState]);

  const scheduleDebouncedRefetch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      refreshAnnouncements();
    }, 180);
  }, [refreshAnnouncements]);

  // Setup initial fetch, Realtime subscription on `public.announcements`, visibility/online hooks, and fallback polling
  useEffect(() => {
    mountedRef.current = true;
    activeUserKeyRef.current = enabled && userId ? userId : null;

    if (!enabled || !userId || !supabase) {
      resetState();
      return () => {
        mountedRef.current = false;
      };
    }

    // Clear previous user's optimistic dismissals on user switch
    setOptimisticDismissedKeys(new Set());
    setDismissingId(null);

    refreshAnnouncements();

    let cancelled = false;
    const client = supabase;

    const teardownChannel = () => {
      isRealtimeConnectedRef.current = false;
      if (realtimeChannelRef.current) {
        const ch = realtimeChannelRef.current;
        realtimeChannelRef.current = null;
        client.removeChannel(ch).catch(() => {});
      }
    };

    const setupRealtime = async () => {
      try {
        const { data } = await client.auth.getSession();
        const token = data?.session?.access_token;
        if (token && (client as any)?.realtime?.setAuth) {
          (client as any).realtime.setAuth(token);
        }
      } catch {
        // continue with default client auth
      }

      if (cancelled) return;
      teardownChannel();

      const channel = client
        .channel(`announcements-live:${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'announcements',
          },
          (payload) => {
            if (cancelled) return;
            // If an announcement was deleted, remove it immediately while refetch syncs cleanly
            if (payload?.eventType === 'DELETE' && payload?.old && (payload.old as any).id) {
              const deletedId = String((payload.old as any).id);
              setRawAnnouncements((prev) => prev.filter((item) => item.id !== deletedId));
            }
            scheduleDebouncedRefetch();
          }
        )
        .subscribe((status) => {
          if (cancelled) return;
          if (status === 'SUBSCRIBED') {
            isRealtimeConnectedRef.current = true;
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            isRealtimeConnectedRef.current = false;
          }
        });

      realtimeChannelRef.current = channel;
    };

    setupRealtime();

    const handleOnline = () => {
      if (!cancelled) {
        refreshAnnouncements();
        if (!isRealtimeConnectedRef.current) {
          setupRealtime();
        }
      }
    };

    const handleVisibilityChange = () => {
      if (!cancelled && document.visibilityState === 'visible' && navigator.onLine) {
        refreshAnnouncements();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Resilience polling fallback when Realtime is disconnected or RLS filters out published->archived WAL updates
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleResilienceTick = () => {
      if (cancelled) return;
      const delay = isRealtimeConnectedRef.current
        ? REALTIME_HEALTHY_RECONCILE_MS
        : REALTIME_FALLBACK_POLL_MS;
      pollTimer = setTimeout(async () => {
        if (cancelled) return;
        if (
          typeof document === 'undefined' ||
          (document.visibilityState === 'visible' && navigator.onLine)
        ) {
          await refreshAnnouncements();
        }
        scheduleResilienceTick();
      }, delay);
    };
    scheduleResilienceTick();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      activeUserKeyRef.current = null;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (pollTimer) {
        clearTimeout(pollTimer);
      }
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      teardownChannel();
      resetState();
    };
  }, [enabled, userId, refreshAnnouncements, scheduleDebouncedRefetch, resetState]);

  // Schedule exact boundary re-evaluation for starts_at / ends_at transitions
  useEffect(() => {
    if (!enabled || !userId || rawAnnouncements.length === 0) return;

    const currentMs = Date.now();
    let nextBoundaryMs: number | null = null;

    for (const ann of rawAnnouncements) {
      if (ann.starts_at) {
        const sMs = Date.parse(ann.starts_at);
        if (Number.isFinite(sMs) && sMs > currentMs) {
          nextBoundaryMs = nextBoundaryMs === null ? sMs : Math.min(nextBoundaryMs, sMs);
        }
      }
      if (ann.ends_at) {
        const eMs = Date.parse(ann.ends_at);
        if (Number.isFinite(eMs) && eMs > currentMs) {
          nextBoundaryMs = nextBoundaryMs === null ? eMs : Math.min(nextBoundaryMs, eMs);
        }
      }
    }

    if (nextBoundaryMs === null) return;

    // Cap timer to 6 hours max; long-lived intervals re-sync cleanly
    const waitMs = Math.min(Math.max(nextBoundaryMs - currentMs + 250, 500), 6 * 60 * 60 * 1000);
    const timer = setTimeout(() => {
      setNowMs(Date.now());
      refreshAnnouncements();
    }, waitMs);

    return () => clearTimeout(timer);
  }, [enabled, userId, rawAnnouncements, refreshAnnouncements]);

  const effectiveUserId = authUserId || userId || '';

  const { headerAnnouncements, modalAnnouncements } = useMemo(() => {
    if (!enabled || !effectiveUserId) {
      return { headerAnnouncements: [], modalAnnouncements: [] };
    }
    return partitionActiveAnnouncements(
      rawAnnouncements,
      dismissals,
      effectiveUserId,
      optimisticDismissedKeys,
      nowMs
    );
  }, [enabled, effectiveUserId, rawAnnouncements, dismissals, optimisticDismissedKeys, nowMs]);

  const dismissModal = useCallback(
    async (announcement: AnnouncementRecord) => {
      if (!announcement.dismissible || announcement.placement !== 'modal') return;
      if (dismissingId === announcement.id) return;

      const key = makeDismissalKey(announcement.id, announcement.revision);
      setDismissingId(announcement.id);

      // Optimistically mark dismissed for this session so UI advances cleanly to the next modal
      setOptimisticDismissedKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });

      try {
        const res = await dismissAnnouncementForCurrentUser(announcement.id, announcement.revision);
        if (res.ok && mountedRef.current) {
          setDismissals((prev) => {
            if (
              prev.some(
                (d) =>
                  d.announcement_id === announcement.id &&
                  d.announcement_revision === announcement.revision
              )
            ) {
              return prev;
            }
            return [
              ...prev,
              {
                announcement_id: announcement.id,
                user_id: effectiveUserId,
                announcement_revision: announcement.revision,
                dismissed_at: new Date().toISOString(),
              },
            ];
          });
        }
      } finally {
        if (mountedRef.current) {
          setDismissingId(null);
        }
      }
    },
    [dismissingId, effectiveUserId]
  );

  return {
    headerAnnouncements,
    activeModal: modalAnnouncements[0] || null,
    modalQueueCount: modalAnnouncements.length,
    dismissingId,
    dismissModal,
  };
}
