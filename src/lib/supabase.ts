import 'server-only';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../types/database.ts';
import { getServerEnv } from './env.ts';

let client: SupabaseClient<Database> | null = null;

/**
 * Cliente admin de Supabase (service role). SOLO servidor: la service key
 * atraviesa RLS aunque no haya políticas públicas, así que jamás puede
 * llegar al navegador. Las variables se validan al primer uso (lazy).
 */
export function getSupabaseAdmin(): SupabaseClient<Database> {
  if (client) return client;
  const env = getServerEnv();
  client = createClient<Database>(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
