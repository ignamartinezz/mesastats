'use client';

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../../types/database.ts';

let cached: SupabaseClient<Database> | null = null;

/**
 * Cliente Supabase del navegador (anon key, sesión persistida en cookies para
 * que el servidor la lea). Memoizado: createBrowserClient ya es singleton en
 * el navegador, pero cacheamos igual para no revalidar variables de entorno
 * en cada render y mantener una única instancia estable para los listeners
 * de onAuthStateChange.
 */
export function createSupabaseBrowserClient(): SupabaseClient<Database> {
  if (cached) return cached;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY. En local van en .env.local (ver .env.example).',
    );
  }

  cached = createBrowserClient<Database>(url, anonKey);
  return cached;
}
