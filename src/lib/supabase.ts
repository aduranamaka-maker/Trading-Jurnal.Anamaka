import { createClient, SupabaseClient } from '@supabase/supabase-js';

const env = (typeof import.meta !== 'undefined' && import.meta?.env) ? import.meta.env : (typeof process !== 'undefined' ? process.env : {}) as any;
const supabaseUrl = env?.VITE_SUPABASE_URL;
const supabaseKey = env?.VITE_SUPABASE_PUBLISHABLE_KEY || env?.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = (): boolean => {
  if (!supabaseUrl || !supabaseKey) return false;
  if (
    supabaseUrl.includes('your-project') ||
    supabaseKey.includes('your-supabase') ||
    supabaseKey.includes('placeholder')
  ) {
    return false;
  }
  return true;
};

// Initialize Supabase client if valid credentials exist
export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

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
