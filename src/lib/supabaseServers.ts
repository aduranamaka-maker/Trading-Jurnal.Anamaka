export const SUPABASE_SERVERS = [
  {
    id: 's1',
    name: 'Server 1',
    projectRef: 'zodviluhritleedbqmmw',
    url: 'https://zodviluhritleedbqmmw.supabase.co',
    publishableKey: 'sb_publishable_RMxWxwd4BDcV9rlSorFWuw_ZO5YXnJP',
  },
  {
    id: 's2',
    name: 'Server 2',
    projectRef: 'pqvioxxgpueshosfphbx',
    url: 'https://pqvioxxgpueshosfphbx.supabase.co',
    publishableKey: 'sb_publishable_BF0QZrjOOIRDH7RlegS95w_WhsLci1e',
  },
  {
    id: 's3',
    name: 'Server 3',
    projectRef: 'noqexqmqcceopfpeqjxg',
    url: 'https://noqexqmqcceopfpeqjxg.supabase.co',
    publishableKey: 'sb_publishable_Wxoc9ivkMNdfUkbD0Khc5A_BzSpoZnf',
  },
  {
    id: 's4',
    name: 'Server 4',
    projectRef: 'uisngsgaebfxhulhyxcu',
    url: 'https://uisngsgaebfxhulhyxcu.supabase.co',
    publishableKey: 'sb_publishable_fd0N1uE3qwpJF3QfLqROZw_IkgOYAI4',
  },
  {
    id: 's5',
    name: 'Server 5',
    projectRef: 'nbjyywdehqnnycdupemh',
    url: 'https://nbjyywdehqnnycdupemh.supabase.co',
    publishableKey: 'sb_publishable_8NIOLH03vWN8_o-F02vfHw_AnSbcwzB',
  },
] as const;

export type SupabaseServerConfig = (typeof SUPABASE_SERVERS)[number];
export type SupabaseServerId = SupabaseServerConfig['id'];

export const DEFAULT_SERVER_ID: SupabaseServerId = 's1';

export function isValidServerId(id: string | null | undefined): id is SupabaseServerId {
  return SUPABASE_SERVERS.some((s) => s.id === id);
}

export function getServerById(id: string | null | undefined): SupabaseServerConfig {
  const found = SUPABASE_SERVERS.find((s) => s.id === id);
  return found ?? SUPABASE_SERVERS[0];
}
