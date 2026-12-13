import { createClient, SupabaseClient, AuthChangeEvent, Session } from '@supabase/supabase-js';
import {
  SUPABASE_SERVERS,
  SupabaseServerConfig,
  SupabaseServerId,
  DEFAULT_SERVER_ID,
  isValidServerId,
  getServerById,
} from './supabaseServers';

export const ACTIVE_SERVER_STORAGE_KEY = 'tj_active_server';
export const USER_SERVER_MAP_STORAGE_KEY = 'tj_user_server_map';
const RPC_TIMEOUT_MS = 6000;

export interface ServerUserCountResult {
  server: SupabaseServerConfig;
  count: number | null;
  ok: boolean;
  error?: string;
}

export interface MultiServerAuthResult<TData = any> {
  data: TData;
  error: any;
  server: SupabaseServerConfig;
}

// Fallback storage for non-browser environments (e.g. Node.js unit tests)
const memoryStorage = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof globalThis !== 'undefined' && typeof (globalThis as any).localStorage !== 'undefined') {
      return (globalThis as any).localStorage.getItem(key);
    }
  } catch {
    // Ignore storage access restrictions
  }
  return memoryStorage.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof globalThis !== 'undefined' && typeof (globalThis as any).localStorage !== 'undefined') {
      (globalThis as any).localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Ignore storage access restrictions
  }
  memoryStorage.set(key, value);
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof globalThis !== 'undefined' && typeof (globalThis as any).localStorage !== 'undefined') {
      (globalThis as any).localStorage.removeItem(key);
      return;
    }
  } catch {
    // Ignore storage access restrictions
  }
  memoryStorage.delete(key);
}

export function clearRouterStorageForTests(): void {
  safeRemoveItem(ACTIVE_SERVER_STORAGE_KEY);
  safeRemoveItem(USER_SERVER_MAP_STORAGE_KEY);
  memoryStorage.clear();
  activeServerOverride = null;
}

// Cache one SupabaseClient instance per server so auth storage keys never collide
const clientPool = new Map<SupabaseServerId, SupabaseClient>();
let clientResolverOverride: ((server: SupabaseServerConfig) => SupabaseClient) | null = null;
let activeServerOverride: SupabaseServerId | null = null;
const activeServerListeners = new Set<(server: SupabaseServerConfig) => void>();

export function setClientResolverForTests(
  resolver: ((server: SupabaseServerConfig) => SupabaseClient) | null
): void {
  clientResolverOverride = resolver;
}

export function getClientForServer(serverOrId: SupabaseServerConfig | SupabaseServerId): SupabaseClient {
  const server = typeof serverOrId === 'string' ? getServerById(serverOrId) : serverOrId;

  if (clientResolverOverride) {
    return clientResolverOverride(server);
  }

  const existing = clientPool.get(server.id);
  if (existing) {
    return existing;
  }

  const client = createClient(server.url, server.publishableKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: `sb-${server.projectRef}-auth-token`,
    },
  });
  clientPool.set(server.id, client);
  return client;
}

export function getStoredActiveServerId(): SupabaseServerId | null {
  const raw = safeGetItem(ACTIVE_SERVER_STORAGE_KEY);
  return isValidServerId(raw) ? raw : null;
}

export function getActiveServerId(): SupabaseServerId {
  if (activeServerOverride) {
    return activeServerOverride;
  }
  return getStoredActiveServerId() ?? DEFAULT_SERVER_ID;
}

export function getActiveServer(): SupabaseServerConfig {
  return getServerById(getActiveServerId());
}

export function getActiveSupabaseClient(): SupabaseClient {
  return getClientForServer(getActiveServer());
}

export function setActiveServer(serverId: SupabaseServerId): SupabaseServerConfig {
  const validServer = getServerById(serverId);
  const previousId = getActiveServerId();
  activeServerOverride = validServer.id;
  safeSetItem(ACTIVE_SERVER_STORAGE_KEY, validServer.id);

  if (previousId !== validServer.id) {
    activeServerListeners.forEach((listener) => {
      try {
        listener(validServer);
      } catch (err) {
        console.warn('[supabaseRouter] activeServerListener error:', err);
      }
    });
  }

  return validServer;
}

export function subscribeActiveServerChange(
  listener: (server: SupabaseServerConfig) => void
): () => void {
  activeServerListeners.add(listener);
  return () => {
    activeServerListeners.delete(listener);
  };
}

export function getEmailServerMap(): Record<string, SupabaseServerId> {
  const raw = safeGetItem(USER_SERVER_MAP_STORAGE_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const sanitized: Record<string, SupabaseServerId> = {};
    for (const [emailKey, serverId] of Object.entries(parsed)) {
      if (typeof emailKey === 'string' && isValidServerId(serverId as string)) {
        sanitized[emailKey.toLowerCase()] = serverId as SupabaseServerId;
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

export function getMappedServerForEmail(email: string): SupabaseServerId | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const map = getEmailServerMap();
  return map[normalized] ?? null;
}

export function setMappedServerForEmail(email: string, serverId: SupabaseServerId): void {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isValidServerId(serverId)) return;
  const map = getEmailServerMap();
  map[normalized] = serverId;
  safeSetItem(USER_SERVER_MAP_STORAGE_KEY, JSON.stringify(map));
}

function isEmailNotConfirmedError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '').toLowerCase();
  return code === 'email_not_confirmed' || msg.includes('email not confirmed');
}

function isInvalidCredentialsError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '').toLowerCase();
  return (
    code === 'invalid_credentials' ||
    msg.includes('invalid login credentials') ||
    msg.includes('invalid_grant')
  );
}

/**
 * Safely query a server's public user count via `public.get_public_user_count()`.
 * Uses a timeout so a degraded/unreachable server does not block registration.
 */
export async function getUserCount(
  server: SupabaseServerConfig,
  timeoutMs: number = RPC_TIMEOUT_MS
): Promise<ServerUserCountResult> {
  const client = getClientForServer(server);
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const rpcPromise = client.rpc('get_public_user_count');
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('RPC timeout')), timeoutMs);
    });

    const { data, error } = (await Promise.race([rpcPromise, timeoutPromise])) as {
      data: any;
      error: any;
    };

    if (error) {
      return {
        server,
        count: null,
        ok: false,
        error: error.message || 'RPC error',
      };
    }

    const numericCount = typeof data === 'number' ? data : Number(data);
    if (!Number.isFinite(numericCount) || numericCount < 0) {
      return {
        server,
        count: null,
        ok: false,
        error: `Invalid count response: ${String(data)}`,
      };
    }

    return {
      server,
      count: numericCount,
      ok: true,
    };
  } catch (err: any) {
    return {
      server,
      count: null,
      ok: false,
      error: err?.message || 'Network/RPC exception',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Query all 5 servers in parallel and pick the healthy server with the lowest user count.
 * Ties at the minimum count are broken randomly so fresh servers distribute users evenly.
 */
export async function pickLeastLoadedServer(): Promise<{
  server: SupabaseServerConfig;
  counts: ServerUserCountResult[];
}> {
  const counts = await Promise.all(SUPABASE_SERVERS.map((server) => getUserCount(server)));
  const healthy = counts.filter((item): item is ServerUserCountResult & { count: number } =>
    item.ok && typeof item.count === 'number'
  );

  if (healthy.length === 0) {
    console.warn(
      '[supabaseRouter] get_public_user_count failed on all servers; falling back to default server.',
      counts.map((c) => `${c.server.id}:${c.error}`).join(', ')
    );
    return { server: SUPABASE_SERVERS[0], counts };
  }

  let minCount = Infinity;
  for (const item of healthy) {
    if (item.count < minCount) {
      minCount = item.count;
    }
  }

  const tied = healthy.filter((item) => item.count === minCount);
  const chosen = tied[Math.floor(Math.random() * tied.length)] ?? healthy[0];
  return { server: chosen.server, counts };
}

/**
 * Registration flow:
 * 1. Query all 5 servers for current user count.
 * 2. Pick the server with the lowest user count.
 * 3. Create the account ONLY on that server.
 * 4. Persist email -> server mapping & active server in localStorage.
 */
export async function signUpOnLeastLoadedServer(
  email: string,
  password: string,
  metadata?: Record<string, any>
): Promise<MultiServerAuthResult<{ user: any; session: any }>> {
  const cleanEmail = email.trim();
  const { server: chosenServer } = await pickLeastLoadedServer();
  const client = getClientForServer(chosenServer);

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password,
    options: metadata ? { data: metadata } : undefined,
  });

  if (!error && data?.user) {
    setMappedServerForEmail(cleanEmail, chosenServer.id);
    setActiveServer(chosenServer.id);
  }

  return { data, error, server: chosenServer };
}

async function probeSignInOnServers(
  servers: readonly SupabaseServerConfig[],
  email: string,
  password: string
): Promise<MultiServerAuthResult<{ user: any; session: any }>[]> {
  const settled = await Promise.allSettled(
    servers.map(async (server) => {
      const client = getClientForServer(server);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      return { data, error, server };
    })
  );

  return settled.map((result, idx) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return {
      data: { user: null, session: null },
      error: result.reason instanceof Error ? result.reason : new Error('Network request failed'),
      server: servers[idx],
    };
  });
}

function selectBestAuthError(results: MultiServerAuthResult<{ user: any; session: any }>[]): any {
  const unconfirmed = results.find((r) => isEmailNotConfirmedError(r.error));
  if (unconfirmed) return unconfirmed.error;

  const invalidCreds = results.find((r) => isInvalidCredentialsError(r.error));
  if (invalidCreds) return invalidCreds.error;

  const firstError = results.find((r) => Boolean(r.error));
  return firstError?.error ?? new Error('Invalid login credentials');
}

/**
 * Login flow:
 * 1. If we already know the user's server (localStorage mapping / previous session), try that server first.
 * 2. Otherwise (or if not matched on cached server), probe remaining servers in parallel.
 * 3. Persist the matching server mapping & switch the active Supabase client to that server only.
 */
export async function signInAcrossServers(
  email: string,
  password: string
): Promise<MultiServerAuthResult<{ user: any; session: any }>> {
  const cleanEmail = email.trim();
  const mappedServerId = getMappedServerForEmail(cleanEmail);
  const preferredServerId = mappedServerId ?? getStoredActiveServerId();

  if (preferredServerId) {
    const preferredServer = getServerById(preferredServerId);
    const preferredClient = getClientForServer(preferredServer);
    const firstAttempt = await preferredClient.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (!firstAttempt.error && firstAttempt.data?.session && firstAttempt.data?.user) {
      setMappedServerForEmail(cleanEmail, preferredServer.id);
      setActiveServer(preferredServer.id);
      return { data: firstAttempt.data, error: null, server: preferredServer };
    }

    if (isEmailNotConfirmedError(firstAttempt.error)) {
      setMappedServerForEmail(cleanEmail, preferredServer.id);
      setActiveServer(preferredServer.id);
      return { data: firstAttempt.data, error: firstAttempt.error, server: preferredServer };
    }

    // Probe remaining servers in case user's account lives on another server
    // (e.g. previous active server belonged to another user or user registered on another device)
    const remainingServers = SUPABASE_SERVERS.filter((s) => s.id !== preferredServer.id);
    const remainingResults = await probeSignInOnServers(remainingServers, cleanEmail, password);

    const winners = remainingResults.filter(
      (r) => !r.error && r.data?.session && r.data?.user
    );
    if (winners.length > 0) {
      const winner = winners[0];
      // Ensure no duplicate sessions remain on other servers
      if (winners.length > 1) {
        await Promise.allSettled(
          winners.slice(1).map((extra) => getClientForServer(extra.server).auth.signOut())
        );
      }
      setMappedServerForEmail(cleanEmail, winner.server.id);
      setActiveServer(winner.server.id);
      return { data: winner.data, error: null, server: winner.server };
    }

    const unconfirmed = remainingResults.find((r) => isEmailNotConfirmedError(r.error));
    if (unconfirmed) {
      setMappedServerForEmail(cleanEmail, unconfirmed.server.id);
      setActiveServer(unconfirmed.server.id);
      return unconfirmed;
    }

    return {
      data: firstAttempt.data,
      error: firstAttempt.error ?? selectBestAuthError(remainingResults),
      server: preferredServer,
    };
  }

  // No known server yet: probe all 5 servers in parallel
  const allResults = await probeSignInOnServers(SUPABASE_SERVERS, cleanEmail, password);
  const winners = allResults.filter((r) => !r.error && r.data?.session && r.data?.user);

  if (winners.length > 0) {
    const winner = winners[0];
    if (winners.length > 1) {
      await Promise.allSettled(
        winners.slice(1).map((extra) => getClientForServer(extra.server).auth.signOut())
      );
    }
    setMappedServerForEmail(cleanEmail, winner.server.id);
    setActiveServer(winner.server.id);
    return { data: winner.data, error: null, server: winner.server };
  }

  const unconfirmed = allResults.find((r) => isEmailNotConfirmedError(r.error));
  if (unconfirmed) {
    setMappedServerForEmail(cleanEmail, unconfirmed.server.id);
    setActiveServer(unconfirmed.server.id);
    return unconfirmed;
  }

  return {
    data: { user: null, session: null },
    error: selectBestAuthError(allResults),
    server: getActiveServer(),
  };
}

/**
 * Send password reset email on the user's known server (or active server if unknown).
 */
export async function resetPasswordAcrossServers(
  email: string,
  redirectTo?: string
): Promise<{ error: any; server: SupabaseServerConfig }> {
  const cleanEmail = email.trim();
  const mappedId = getMappedServerForEmail(cleanEmail);
  const server = mappedId ? getServerById(mappedId) : getActiveServer();
  const client = getClientForServer(server);
  const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });
  return { error, server };
}

/**
 * Sign out from the currently active server and clear active server session marker.
 * Email -> server mapping is preserved for fast future logins.
 */
export async function signOutFromActiveServer(): Promise<void> {
  const activeClient = getActiveSupabaseClient();
  try {
    await activeClient.auth.signOut();
  } finally {
    safeRemoveItem(ACTIVE_SERVER_STORAGE_KEY);
    activeServerOverride = DEFAULT_SERVER_ID;
    const defaultServer = getServerById(DEFAULT_SERVER_ID);
    activeServerListeners.forEach((listener) => {
      try {
        listener(defaultServer);
      } catch (err) {
        console.warn('[supabaseRouter] activeServerListener error on signOut:', err);
      }
    });
  }
}

/**
 * Reactive auth state subscription that automatically re-binds whenever the active
 * Supabase server switches (e.g. from s1 to s3 during login/signup).
 */
export function subscribeAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  let currentAuthSub: { unsubscribe: () => void } | null = null;

  const attachToActiveClient = () => {
    currentAuthSub?.unsubscribe();
    const client = getActiveSupabaseClient();
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange(callback);
    currentAuthSub = subscription;
  };

  attachToActiveClient();
  const unsubscribeServer = subscribeActiveServerChange(() => {
    attachToActiveClient();
  });

  return () => {
    unsubscribeServer();
    currentAuthSub?.unsubscribe();
    currentAuthSub = null;
  };
}
