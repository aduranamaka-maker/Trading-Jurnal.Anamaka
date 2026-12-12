import { supabase } from '../lib/supabase';
import {
  AnnouncementAudienceType,
  AnnouncementDismissalRecord,
  AnnouncementPlacement,
  AnnouncementRecord,
  AnnouncementStatus,
} from '../types/announcements';

const ANNOUNCEMENTS_BUCKET = 'announcement-posters';
const MAX_POSTER_BYTES = 12 * 1024 * 1024; // 12 MB safety ceiling

const VALID_PLACEMENTS = new Set<AnnouncementPlacement>(['header', 'modal']);
const VALID_STATUSES = new Set<AnnouncementStatus>(['draft', 'published', 'archived']);
const VALID_AUDIENCES = new Set<AnnouncementAudienceType>(['all', 'selected']);

/**
 * Validates and returns a strict HTTPS URL without embedded credentials.
 * Blocks http:, javascript:, data:, vbscript:, relative links, and malformed URLs.
 */
export function sanitizeHttpsUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Validates and normalizes a Supabase Storage object path for the private poster bucket.
 */
export function normalizePosterStoragePath(posterPath?: string | null): string | null {
  if (!posterPath || typeof posterPath !== 'string') return null;
  let cleaned = posterPath.trim().replace(/^\/+/, '');
  if (!cleaned) return null;
  if (cleaned.includes('..') || cleaned.includes('\\')) return null;
  if (/^(https?:|data:|javascript:)/i.test(cleaned)) return null;
  // Handle case where storage path accidentally includes bucket prefix
  if (cleaned.startsWith(`${ANNOUNCEMENTS_BUCKET}/`)) {
    cleaned = cleaned.slice(ANNOUNCEMENTS_BUCKET.length + 1);
  }
  return cleaned || null;
}

export function makeDismissalKey(announcementId: string, revision: number): string {
  return `${announcementId}::${Number(revision) || 1}`;
}

export function normalizeAnnouncementRow(row: any): AnnouncementRecord | null {
  if (!row || typeof row.id !== 'string') return null;
  const placement = String(row.placement || '').toLowerCase() as AnnouncementPlacement;
  const status = String(row.status || '').toLowerCase() as AnnouncementStatus;
  const audienceType = String(row.audience_type || '').toLowerCase() as AnnouncementAudienceType;

  if (!VALID_PLACEMENTS.has(placement)) return null;
  if (!VALID_STATUSES.has(status)) return null;
  if (!VALID_AUDIENCES.has(audienceType)) return null;

  const targetUserIds = Array.isArray(row.target_user_ids)
    ? row.target_user_ids.map((id: any) => String(id).trim()).filter(Boolean)
    : null;

  const revisionNum = Number(row.revision);
  const priorityNum = Number(row.priority);

  return {
    id: row.id,
    title: typeof row.title === 'string' ? row.title : '',
    body: typeof row.body === 'string' ? row.body : '',
    placement,
    status,
    dismissible: Boolean(row.dismissible),
    poster_path: typeof row.poster_path === 'string' && row.poster_path.trim() ? row.poster_path.trim() : null,
    button_text: typeof row.button_text === 'string' && row.button_text.trim() ? row.button_text.trim() : null,
    target_url: typeof row.target_url === 'string' && row.target_url.trim() ? row.target_url.trim() : null,
    audience_type: audienceType,
    target_user_ids: targetUserIds,
    priority: Number.isFinite(priorityNum) ? priorityNum : 0,
    starts_at: typeof row.starts_at === 'string' && row.starts_at.trim() ? row.starts_at.trim() : null,
    ends_at: typeof row.ends_at === 'string' && row.ends_at.trim() ? row.ends_at.trim() : null,
    revision: Number.isFinite(revisionNum) && revisionNum >= 0 ? revisionNum : 1,
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date(0).toISOString(),
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : new Date(0).toISOString(),
  };
}

/**
 * Determines whether an announcement should be shown right now to a specific authenticated user.
 * Enforces status, scheduling window, audience targeting, and per-revision dismissal state.
 */
export function isAnnouncementActiveForUser(
  announcement: AnnouncementRecord,
  authUserId: string,
  dismissedKeys: ReadonlySet<string>,
  nowMs: number = Date.now()
): boolean {
  if (!authUserId) return false;
  if (announcement.status !== 'published') return false;
  if (announcement.placement !== 'header' && announcement.placement !== 'modal') return false;

  if (announcement.starts_at) {
    const startMs = Date.parse(announcement.starts_at);
    if (!Number.isFinite(startMs) || startMs > nowMs) {
      return false;
    }
  }

  if (announcement.ends_at) {
    const endMs = Date.parse(announcement.ends_at);
    if (!Number.isFinite(endMs) || endMs <= nowMs) {
      return false;
    }
  }

  if (announcement.audience_type === 'selected') {
    if (!Array.isArray(announcement.target_user_ids)) return false;
    if (!announcement.target_user_ids.includes(authUserId)) return false;
  } else if (announcement.audience_type !== 'all') {
    return false;
  }

  // Header announcements cannot be dismissed by users; they remain until removed/deactivated on server.
  if (announcement.placement === 'modal' && announcement.dismissible) {
    const key = makeDismissalKey(announcement.id, announcement.revision);
    if (dismissedKeys.has(key)) {
      return false;
    }
  }

  return true;
}

/**
 * Sorts announcements from highest priority to lowest, breaking ties by most recently updated/created.
 */
export function sortAnnouncementsByPriority(list: AnnouncementRecord[]): AnnouncementRecord[] {
  return [...list].sort((a, b) => {
    const pDiff = (Number(b.priority) || 0) - (Number(a.priority) || 0);
    if (pDiff !== 0) return pDiff;

    const bUpdated = Date.parse(b.updated_at || b.created_at) || 0;
    const aUpdated = Date.parse(a.updated_at || a.created_at) || 0;
    if (bUpdated !== aUpdated) return bUpdated - aUpdated;

    return b.id.localeCompare(a.id);
  });
}

export function partitionActiveAnnouncements(
  rawAnnouncements: AnnouncementRecord[],
  dismissals: AnnouncementDismissalRecord[],
  authUserId: string,
  extraDismissedKeys?: ReadonlySet<string>,
  nowMs: number = Date.now()
): {
  headerAnnouncements: AnnouncementRecord[];
  modalAnnouncements: AnnouncementRecord[];
} {
  const dismissedKeys = new Set<string>(extraDismissedKeys);
  for (const d of dismissals) {
    if (d.user_id === authUserId && d.announcement_id) {
      dismissedKeys.add(makeDismissalKey(d.announcement_id, d.announcement_revision));
    }
  }

  const active = rawAnnouncements.filter((item) =>
    isAnnouncementActiveForUser(item, authUserId, dismissedKeys, nowMs)
  );
  const sorted = sortAnnouncementsByPriority(active);

  return {
    headerAnnouncements: sorted.filter((a) => a.placement === 'header'),
    modalAnnouncements: sorted.filter((a) => a.placement === 'modal'),
  };
}

/**
 * Resolves the verified authenticated user ID directly from Supabase Auth.
 */
async function getVerifiedAuthUserId(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user?.id) {
      return data.user.id;
    }
    const { data: sessionData } = await supabase.auth.getSession();
    return sessionData?.session?.user?.id || null;
  } catch {
    return null;
  }
}

export interface FetchAnnouncementsResult {
  authUserId: string | null;
  rawAnnouncements: AnnouncementRecord[];
  dismissals: AnnouncementDismissalRecord[];
  error: string | null;
}

/**
 * Fetches published announcements (RLS-enforced) and the current user's dismissal records.
 * Never throws; errors are isolated so the main dashboard remains unaffected.
 */
export async function fetchAnnouncementsAndDismissals(): Promise<FetchAnnouncementsResult> {
  if (!supabase) {
    return { authUserId: null, rawAnnouncements: [], dismissals: [], error: null };
  }

  try {
    const authUserId = await getVerifiedAuthUserId();
    if (!authUserId) {
      return { authUserId: null, rawAnnouncements: [], dismissals: [], error: null };
    }

    const [announcementsRes, dismissalsRes] = await Promise.all([
      supabase
        .from('announcements')
        .select(
          'id, title, body, placement, status, dismissible, poster_path, button_text, target_url, audience_type, target_user_ids, priority, starts_at, ends_at, revision, created_at, updated_at'
        )
        .eq('status', 'published')
        .in('placement', ['header', 'modal'])
        .order('priority', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('announcement_dismissals')
        .select('announcement_id, user_id, announcement_revision, dismissed_at')
        .eq('user_id', authUserId),
    ]);

    if (announcementsRes.error) {
      return {
        authUserId,
        rawAnnouncements: [],
        dismissals: [],
        error: announcementsRes.error.message,
      };
    }

    const rawAnnouncements = (announcementsRes.data || [])
      .map(normalizeAnnouncementRow)
      .filter((item): item is AnnouncementRecord => item !== null);

    const dismissals: AnnouncementDismissalRecord[] = Array.isArray(dismissalsRes.data)
      ? (dismissalsRes.data as any[])
          .filter((d) => d && d.announcement_id && d.user_id === authUserId)
          .map((d) => ({
            announcement_id: String(d.announcement_id),
            user_id: String(d.user_id),
            announcement_revision: Number(d.announcement_revision) || 1,
            dismissed_at: String(d.dismissed_at || ''),
          }))
      : [];

    return {
      authUserId,
      rawAnnouncements,
      dismissals,
      error: dismissalsRes.error ? dismissalsRes.error.message : null,
    };
  } catch (err: any) {
    return {
      authUserId: null,
      rawAnnouncements: [],
      dismissals: [],
      error: err?.message || 'Failed to fetch announcements',
    };
  }
}

/**
 * Idempotently records dismissal of a dismissible modal announcement for the current authenticated user & revision.
 */
export async function dismissAnnouncementForCurrentUser(
  announcementId: string,
  revision: number
): Promise<{ ok: boolean; error: string | null }> {
  if (!supabase) {
    return { ok: false, error: 'Supabase not configured' };
  }

  try {
    const authUserId = await getVerifiedAuthUserId();
    if (!authUserId) {
      return { ok: false, error: 'User is not authenticated' };
    }

    const safeRevision = Number.isFinite(Number(revision)) ? Number(revision) : 1;

    const { error } = await supabase.from('announcement_dismissals').upsert(
      {
        announcement_id: announcementId,
        user_id: authUserId,
        announcement_revision: safeRevision,
        dismissed_at: new Date().toISOString(),
      },
      {
        onConflict: 'announcement_id,user_id,announcement_revision',
        ignoreDuplicates: true,
      }
    );

    if (error) {
      return { ok: false, error: error.message };
    }

    return { ok: true, error: null };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to record dismissal' };
  }
}

/**
 * Downloads a poster from the private `announcement-posters` bucket and returns a Blob Object URL.
 * Callers MUST revoke the returned Object URL via `URL.revokeObjectURL(url)` during cleanup.
 */
export async function downloadAnnouncementPosterBlobUrl(
  posterPath?: string | null
): Promise<string | null> {
  if (!supabase) return null;
  const cleanPath = normalizePosterStoragePath(posterPath);
  if (!cleanPath) return null;

  try {
    const { data: blob, error } = await supabase.storage
      .from(ANNOUNCEMENTS_BUCKET)
      .download(cleanPath);

    if (error || !blob || blob.size === 0 || blob.size > MAX_POSTER_BYTES) {
      return null;
    }

    const mime = (blob.type || '').toLowerCase();
    const isExplicitImageMime = mime.startsWith('image/');
    const isFallbackBinaryWithImageExt =
      (!mime || mime === 'application/octet-stream') &&
      /\.(png|jpe?g|webp|gif|avif)$/i.test(cleanPath);

    if (!isExplicitImageMime && !isFallbackBinaryWithImageExt) {
      return null;
    }

    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
