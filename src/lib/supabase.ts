import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Canonical public client configuration for TradeJournal.
 * These are public publishable credentials safe for inclusion in client-side web builds.
 * (Service role and secret management keys must NEVER be placed here).
 */
export const SUPABASE_CONFIG = {
  PROJECT_URL: 'https://zodviluhritleedbqmmw.supabase.co',
  PROJECT_REF: 'zodviluhritleedbqmmw',
  PUBLISHABLE_KEY: 'sb_publishable_RMxWxwd4BDcV9rlSorFWuw_ZO5YXnJP',
} as const;

export type SupabaseConfigState =
  | {
      status: 'unconfigured';
      reason: 'missing_env' | 'placeholder_value';
      detail: string;
      url: string | null;
      key: string | null;
    }
  | {
      status: 'invalid_format';
      reason: 'invalid_url' | 'invalid_key';
      detail: string;
      url: string;
      key: string;
    }
  | {
      status: 'ready';
      detail?: string;
      url: string;
      key: string;
    };

/**
 * Helper to detect placeholder template strings.
 */
function isPlaceholderValue(val?: string | null): boolean {
  if (!val) return true;
  const lower = val.toLowerCase();
  return (
    lower.includes('your-project') ||
    lower.includes('placeholder') ||
    lower.includes('example.com') ||
    lower.includes('your-supabase') ||
    lower.includes('your-anon-key') ||
    lower.includes('your-publishable-key')
  );
}

/**
 * Evaluates the configuration state.
 * Uses environment variables (VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) if defined and non-placeholder,
 * and seamlessly falls back to the canonical public project credentials so that production builds
 * on Cloudflare Workers, Pages, Docker, or CI never fail with "missing environment variables".
 */
export function getSupabaseConfigState(): SupabaseConfigState {
  const env =
    typeof import.meta !== 'undefined' && import.meta?.env
      ? import.meta.env
      : typeof process !== 'undefined'
      ? (process.env as any)
      : ({} as any);

  const envUrl = (env?.VITE_SUPABASE_URL || '').trim();
  const envKey = (env?.VITE_SUPABASE_PUBLISHABLE_KEY || env?.VITE_SUPABASE_ANON_KEY || '').trim();

  // If environment provides valid non-placeholder values, respect them;
  // otherwise, fall back to the canonical public project credentials.
  const rawUrl = !isPlaceholderValue(envUrl) ? envUrl : SUPABASE_CONFIG.PROJECT_URL;
  const rawKey = !isPlaceholderValue(envKey) ? envKey : SUPABASE_CONFIG.PUBLISHABLE_KEY;

  if (!rawUrl || !rawKey) {
    return {
      status: 'unconfigured',
      reason: 'missing_env',
      detail: 'Supabase project credentials are missing.',
      url: rawUrl || null,
      key: rawKey || null,
    };
  }

  // Format validation
  if (!rawUrl.startsWith('https://') || !rawUrl.includes('.supabase.co')) {
    return {
      status: 'invalid_format',
      reason: 'invalid_url',
      detail: `Invalid Supabase URL format (${rawUrl}). Expected format: https://<project-ref>.supabase.co`,
      url: rawUrl,
      key: rawKey,
    };
  }

  if (rawKey.length < 20) {
    return {
      status: 'invalid_format',
      reason: 'invalid_key',
      detail: 'Publishable key length is too short to be a valid Supabase API key.',
      url: rawUrl,
      key: rawKey,
    };
  }

  return {
    status: 'ready',
    detail: 'Connected to Supabase project zodviluhritleedbqmmw.',
    url: rawUrl,
    key: rawKey,
  };
}

/**
 * Returns true if Supabase URL and Publishable Key are set and valid.
 */
export const isSupabaseConfigured = (): boolean => {
  return getSupabaseConfigState().status === 'ready';
};

// Initialize single canonical Supabase client if configured
const configState = getSupabaseConfigState();
export const supabase: SupabaseClient | null =
  configState.status === 'ready'
    ? createClient(configState.url, configState.key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null;

export interface ConnectivityResult {
  ok: boolean;
  state: 'connected' | 'unconfigured' | 'invalid_credentials' | 'network_error';
  message: string;
  authSettings?: {
    emailEnabled: boolean;
    mailerAutoconfirm: boolean;
    signupDisabled: boolean;
  };
}

/**
 * Tests live connectivity to the Supabase Auth endpoint without creating any test accounts.
 */
export async function testSupabaseConnectivity(): Promise<ConnectivityResult> {
  const state = getSupabaseConfigState();
  if (state.status !== 'ready') {
    return {
      ok: false,
      state: 'unconfigured',
      message: state.detail || 'Supabase configuration is not ready.',
    };
  }

  try {
    const res = await fetch(`${state.url}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: state.key,
      },
    });

    if (res.status === 200) {
      const data = await res.json();
      return {
        ok: true,
        state: 'connected',
        message: 'Connected to Supabase project.',
        authSettings: {
          emailEnabled: Boolean(data?.external?.email),
          mailerAutoconfirm: Boolean(data?.mailer_autoconfirm),
          signupDisabled: Boolean(data?.disable_signup),
        },
      };
    } else if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        state: 'invalid_credentials',
        message: 'Supabase rejected the Publishable Key (HTTP 401/403). Check project API settings.',
      };
    } else {
      return {
        ok: false,
        state: 'network_error',
        message: `Unexpected HTTP status ${res.status} from Supabase Auth service.`,
      };
    }
  } catch (err: any) {
    return {
      ok: false,
      state: 'network_error',
      message: `Failed to connect to Supabase: ${err?.message || 'Network request failed'}. Please check internet connection.`,
    };
  }
}

/**
 * Upload a trade screenshot file to the private Supabase Storage bucket.
 * Returns the stable storage path {userId}/{tradeId}/{timestamp}_{filename}.
 */
export async function uploadTradeScreenshotToStorage(
  file: File,
  userId: string,
  tradeId: string
): Promise<{ storagePath: string; error: string | null }> {
  if (!supabase) {
    return { storagePath: '', error: 'Supabase client is not configured' };
  }

  try {
    const timestamp = Date.now();
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${userId}/${tradeId}/${timestamp}_${cleanFileName}`;

    const { error: uploadError } = await supabase.storage
      .from('trade-screenshots')
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      return { storagePath: '', error: uploadError.message };
    }

    return { storagePath, error: null };
  } catch (err: any) {
    return { storagePath: '', error: err?.message || 'Upload exception' };
  }
}

/**
 * Retrieve a temporary signed URL (valid for 1 hour) for viewing a private trade screenshot.
 */
export async function getScreenshotSignedUrl(
  storagePath: string
): Promise<{ signedUrl: string | null; error: string | null }> {
  if (!supabase) {
    return { signedUrl: null, error: 'Supabase client is not configured' };
  }

  try {
    const { data, error } = await supabase.storage
      .from('trade-screenshots')
      .createSignedUrl(storagePath, 3600); // 1 hour validity

    if (error) {
      return { signedUrl: null, error: error.message };
    }

    return { signedUrl: data.signedUrl, error: null };
  } catch (err: any) {
    return { signedUrl: null, error: err?.message || 'Failed to sign URL' };
  }
}
