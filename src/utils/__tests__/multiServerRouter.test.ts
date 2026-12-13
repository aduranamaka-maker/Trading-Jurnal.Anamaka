import {
  SUPABASE_SERVERS,
  SupabaseServerConfig,
  SupabaseServerId,
} from '../../lib/supabaseServers';
import {
  ACTIVE_SERVER_STORAGE_KEY,
  USER_SERVER_MAP_STORAGE_KEY,
  clearRouterStorageForTests,
  setClientResolverForTests,
  getActiveServer,
  getActiveServerId,
  setActiveServer,
  getMappedServerForEmail,
  pickLeastLoadedServer,
  signUpOnLeastLoadedServer,
  signInAcrossServers,
  signOutFromActiveServer,
  subscribeAuthStateChange,
} from '../../lib/supabaseRouter';
import {
  supabase,
  SUPABASE_CONFIG,
  getSupabaseConfigState,
} from '../../lib/supabase';

interface MockServerState {
  userCount: number;
  rpcFail?: boolean;
  users: Map<string, { password: string; confirmed: boolean; id: string }>;
  rpcCalls: number;
  signUpCalls: number;
  signInCalls: number;
  fromCalls: number;
  signOutCalls: number;
  activeSession: any;
  authListeners: Set<(event: any, session: any) => void>;
}

function installLocalStorageMock() {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
  return store;
}

function createMockServerPool(initialCounts: Record<SupabaseServerId, number>) {
  const states = new Map<SupabaseServerId, MockServerState>();

  for (const s of SUPABASE_SERVERS) {
    states.set(s.id, {
      userCount: initialCounts[s.id] ?? 0,
      users: new Map(),
      rpcCalls: 0,
      signUpCalls: 0,
      signInCalls: 0,
      fromCalls: 0,
      signOutCalls: 0,
      activeSession: null,
      authListeners: new Set(),
    });
  }

  setClientResolverForTests((server: SupabaseServerConfig) => {
    const st = states.get(server.id)!;
    return {
      supabaseUrl: server.url,
      rpc: async (fnName: string) => {
        st.rpcCalls++;
        if (fnName !== 'get_public_user_count' || st.rpcFail) {
          return { data: null, error: { message: 'RPC failed' } };
        }
        return { data: st.userCount, error: null };
      },
      from: (_table: string) => {
        st.fromCalls++;
        return {
          __serverId: server.id,
          select: () => Promise.resolve({ data: [], error: null }),
        };
      },
      auth: {
        signUp: async ({ email, password }: { email: string; password: string }) => {
          st.signUpCalls++;
          const normalized = email.trim().toLowerCase();
          if (st.users.has(normalized)) {
            return {
              data: { user: null, session: null },
              error: { message: 'User already registered', code: 'user_already_exists' },
            };
          }
          const user = { id: `uid-${server.id}-${st.users.size + 1}`, email: normalized };
          st.users.set(normalized, { password, confirmed: true, id: user.id });
          st.userCount++;
          const session = { access_token: `tok-${server.id}`, user };
          st.activeSession = session;
          st.authListeners.forEach((cb) => cb('SIGNED_IN', session));
          return { data: { user, session }, error: null };
        },
        signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
          st.signInCalls++;
          const normalized = email.trim().toLowerCase();
          const rec = st.users.get(normalized);
          if (!rec || rec.password !== password) {
            return {
              data: { user: null, session: null },
              error: { message: 'Invalid login credentials', code: 'invalid_credentials' },
            };
          }
          if (!rec.confirmed) {
            return {
              data: { user: null, session: null },
              error: { message: 'Email not confirmed', code: 'email_not_confirmed' },
            };
          }
          const user = { id: rec.id, email: normalized };
          const session = { access_token: `tok-${server.id}`, user };
          st.activeSession = session;
          st.authListeners.forEach((cb) => cb('SIGNED_IN', session));
          return { data: { user, session }, error: null };
        },
        signOut: async () => {
          st.signOutCalls++;
          st.activeSession = null;
          st.authListeners.forEach((cb) => cb('SIGNED_OUT', null));
          return { error: null };
        },
        getSession: async () => ({
          data: { session: st.activeSession },
          error: null,
        }),
        onAuthStateChange: (cb: (event: any, session: any) => void) => {
          st.authListeners.add(cb);
          cb('INITIAL_SESSION', st.activeSession);
          return {
            data: {
              subscription: {
                unsubscribe: () => {
                  st.authListeners.delete(cb);
                },
              },
            },
          };
        },
      },
    } as any;
  });

  return states;
}

export async function runMultiServerRouterTests() {
  console.log('\n======================================================');
  console.log('Multi-Supabase 5-Server Router Test Suite');
  console.log('======================================================');

  let passed = 0;
  let total = 0;
  let failed = 0;

  function assert(cond: boolean, msg: string, detail?: string) {
    total++;
    if (cond) {
      console.log(`  ✓ PASS: ${msg}`);
      passed++;
    } else {
      failed++;
      console.error(`  ✗ FAIL: ${msg}${detail ? ` (${detail})` : ''}`);
    }
  }

  try {
    const ls = installLocalStorageMock();

    // 1. Validate 5 server configs & absence of secrets
    assert(SUPABASE_SERVERS.length === 5, 'Exactly 5 Supabase servers are configured');
    const allPublishableOnly = SUPABASE_SERVERS.every(
      (s) =>
        s.url.startsWith('https://') &&
        s.publishableKey.startsWith('sb_publishable_') &&
        !JSON.stringify(s).includes('service_role')
    );
    assert(allPublishableOnly, 'All 5 servers use HTTPS URLs and public publishable keys only');

    // 2. Least-loaded server selection queries all 5 servers
    clearRouterStorageForTests();
    ls.clear();
    let states = createMockServerPool({ s1: 42, s2: 17, s3: 3, s4: 29, s5: 8 });
    const pick1 = await pickLeastLoadedServer();
    assert(pick1.server.id === 's3', `pickLeastLoadedServer picks s3 (count=3), got ${pick1.server.id}`);
    assert(
      SUPABASE_SERVERS.every((s) => states.get(s.id)!.rpcCalls === 1),
      'pickLeastLoadedServer queried ALL 5 servers'
    );

    // 3. Partial RPC failure tolerance
    clearRouterStorageForTests();
    ls.clear();
    states = createMockServerPool({ s1: 1, s2: 12, s3: 9, s4: 4, s5: 15 });
    states.get('s1')!.rpcFail = true;
    const pick2 = await pickLeastLoadedServer();
    assert(
      pick2.server.id === 's4',
      `pickLeastLoadedServer skips failing s1 and picks lowest healthy s4 (count=4), got ${pick2.server.id}`
    );

    // 4. Sign-up routes ONLY to least-loaded server, persists mapping, switches Proxy & SUPABASE_CONFIG
    clearRouterStorageForTests();
    ls.clear();
    states = createMockServerPool({ s1: 20, s2: 15, s3: 18, s4: 11, s5: 2 });
    const signupRes = await signUpOnLeastLoadedServer('newtrader@example.com', 'secret123', {
      full_name: 'New Trader',
    });
    assert(!signupRes.error && signupRes.server.id === 's5', 'Sign-up succeeds on least-loaded server s5');
    assert(
      states.get('s5')!.signUpCalls === 1 &&
        (['s1', 's2', 's3', 's4'] as SupabaseServerId[]).every((id) => states.get(id)!.signUpCalls === 0),
      'Account creation executed ONLY on s5 (zero signUp calls on other 4 servers)'
    );
    assert(
      ls.get(ACTIVE_SERVER_STORAGE_KEY) === 's5',
      'Active server s5 persisted in localStorage'
    );
    assert(
      getMappedServerForEmail('newtrader@example.com') === 's5',
      'User email -> s5 mapping persisted in localStorage'
    );
    assert(
      SUPABASE_CONFIG.PROJECT_URL === 'https://nbjyywdehqnnycdupemh.supabase.co',
      'SUPABASE_CONFIG.PROJECT_URL dynamically reflects s5'
    );
    assert(
      getSupabaseConfigState().url === 'https://nbjyywdehqnnycdupemh.supabase.co',
      'getSupabaseConfigState() dynamically reflects s5'
    );
    const queryBuilder: any = supabase!.from('trades');
    assert(
      queryBuilder.__serverId === 's5' && states.get('s5')!.fromCalls === 1,
      'Subsequent supabase.from() calls route ONLY to s5'
    );

    // 5. Sign-in when email is unknown probes all 5 servers in parallel and switches to s2
    clearRouterStorageForTests();
    ls.clear();
    states = createMockServerPool({ s1: 10, s2: 10, s3: 10, s4: 10, s5: 10 });
    states.get('s2')!.users.set('veteran@example.com', {
      password: 'mypassword',
      confirmed: true,
      id: 'uid-s2-99',
    });

    const authEvents: string[] = [];
    const unsubAuth = subscribeAuthStateChange((ev, sess) => {
      authEvents.push(`${ev}:${sess?.user?.id ?? 'none'}`);
    });

    const loginProbeRes = await signInAcrossServers('veteran@example.com', 'mypassword');
    assert(!loginProbeRes.error && loginProbeRes.server.id === 's2', 'Unknown-server login finds veteran on s2');
    assert(
      SUPABASE_SERVERS.every((s) => states.get(s.id)!.signInCalls === 1),
      'Probed all 5 servers in parallel on unknown login'
    );
    assert(getActiveServerId() === 's2', 'Active server switched to s2');
    assert(getMappedServerForEmail('veteran@example.com') === 's2', 'Saved mapping veteran@example.com -> s2');
    assert(
      authEvents.some((e) => e.endsWith('uid-s2-99')),
      'subscribeAuthStateChange automatically re-bound to s2 and received s2 session'
    );

    // 6. Subsequent sign-in uses cached server directly without probing other 4 servers
    for (const s of SUPABASE_SERVERS) states.get(s.id)!.signInCalls = 0;
    const cachedLoginRes = await signInAcrossServers('veteran@example.com', 'mypassword');
    assert(!cachedLoginRes.error && cachedLoginRes.server.id === 's2', 'Cached login succeeds on s2');
    assert(
      states.get('s2')!.signInCalls === 1 &&
        (['s1', 's3', 's4', 's5'] as SupabaseServerId[]).every((id) => states.get(id)!.signInCalls === 0),
      'Cached login queried ONLY known server s2 (0 probes on other 4)'
    );

    // 7. Email not confirmed error on s4 is preserved and mapped
    states.get('s4')!.users.set('pending@example.com', {
      password: 'mypassword',
      confirmed: false,
      id: 'uid-s4-unconfirmed',
    });
    const unconfirmedRes = await signInAcrossServers('pending@example.com', 'mypassword');
    assert(
      unconfirmedRes.error?.code === 'email_not_confirmed' && unconfirmedRes.server.id === 's4',
      'Email not confirmed error surfaced accurately from s4'
    );

    // 8. Sign-out clears active server marker while keeping email mapping
    setActiveServer('s2');
    await signOutFromActiveServer();
    unsubAuth();
    assert(states.get('s2')!.signOutCalls === 1, 'signOutFromActiveServer signed out s2');
    assert(!ls.has(ACTIVE_SERVER_STORAGE_KEY), 'Active server storage key cleared on sign out');
    assert(
      getMappedServerForEmail('veteran@example.com') === 's2',
      'Email -> server mapping preserved across sign out for fast next login'
    );

    // 9. Reload persistence: simulated fresh boot with tj_active_server = 's4' in localStorage
    clearRouterStorageForTests();
    ls.set(ACTIVE_SERVER_STORAGE_KEY, 's4');
    ls.set(USER_SERVER_MAP_STORAGE_KEY, JSON.stringify({ 'reload@example.com': 's4' }));
    assert(getActiveServer().id === 's4', 'Fresh boot restores active server s4 from localStorage');
    assert(
      SUPABASE_CONFIG.PROJECT_REF === 'uisngsgaebfxhulhyxcu',
      'SUPABASE_CONFIG reflects restored s4 across reloads'
    );

    console.log('\n======================================================');
    console.log(`Multi-Server Router Summary: ${passed}/${total} passed (${failed} failed)`);
    console.log('======================================================\n');
    return { passed, total, failed };
  } finally {
    setClientResolverForTests(null);
    clearRouterStorageForTests();
    delete (globalThis as any).localStorage;
  }
}

if (process.argv[1]?.endsWith('multiServerRouter.test.ts')) {
  runMultiServerRouterTests().then(({ failed }) => {
    if (failed > 0) process.exit(1);
  });
}
