import 'server-only';

import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

import type { Database } from '../../types/database.ts';

/**
 * Cliente Supabase del servidor para la request corriente: anon key (respeta
 * RLS) + cookies vía @supabase/ssr. Se crea NUEVO en cada llamada y jamás se
 * comparte entre requests.
 *
 * La autenticación se valida SIEMPRE con supabase.auth.getUser() (revalida el
 * JWT contra el servidor de Auth); getSession() solo alcanza para pintar.
 *
 * cookies().set solo progresa en Server Action o Route Handler. Desde un
 * Server Component la escritura se descarta (try/catch de setAll): renovar
 * tokens en ese contexto es responsabilidad del middleware.
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient<Database>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Falta configurar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY. En local van en .env.local (ver .env.example).',
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Estamos en un Server Component: no se puede escribir cookies
          // desde acá y no es un error. El middleware refresca la sesión.
        }
      },
    },
  });
}
