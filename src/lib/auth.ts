import 'server-only';

import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { AuthUser as SupabaseAuthUser } from '@supabase/supabase-js';

import type { AuthUser, SessionContext } from '../types/auth.ts';
import type { Player } from '../types/database.ts';
import { getServerEnv } from './env.ts';
import { getSupabaseAdmin } from './supabase.ts';
import { createSupabaseServerClient } from './supabase/server.ts';

/**
 * Sesión individual sobre Supabase Auth, del lado del servidor.
 *
 * La autenticación se valida SIEMPRE con auth.getUser() del cliente SSR
 * (revalida el JWT de verdad contra el servidor de Auth); nunca con
 * getSession(), que solo lee la cookie y no prueba nada. El player se
 * resuelve con el cliente admin (service role) porque la tabla players no
 * está sujeta a RLS por usuario.
 */

function metaString(user: SupabaseAuthUser, key: string): string | null {
  const value = (user.user_metadata as Record<string, unknown> | null | undefined)?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

/**
 * Email verificado: confirmado por Auth (email_confirmed_at/confirmed_at) o
 * marcado como verificado por el proveedor OAuth en user_metadata.
 */
function isEmailVerified(user: SupabaseAuthUser): boolean {
  if (user.email_confirmed_at != null || user.confirmed_at != null) return true;
  return user.user_metadata?.email_verified === true;
}

function toAuthUser(user: SupabaseAuthUser): AuthUser {
  return {
    id: user.id,
    email: user.email ?? null,
    emailVerified: isEmailVerified(user),
    name: metaString(user, 'full_name') ?? metaString(user, 'name'),
    avatarUrl: metaString(user, 'avatar_url') ?? metaString(user, 'picture'),
  };
}

/**
 * Contexto de sesión de la request, deduplicado con cache() de React: todos
 * los componentes, layouts y actions del mismo render comparten UNA llamada
 * a getUser() y UNA query de player.
 *
 * null ⇒ no hay usuario autenticado. Con usuario pero player null ⇒ falta
 * vincular el perfil: la ruta correcta es /onboarding.
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const { data: player, error: playerError } = await getSupabaseAdmin()
    .from('players')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (playerError) {
    // Tablas sin migrar o caída de la base: el usuario queda como
    // «autenticado sin perfil» y el flujo lo manda a /onboarding, que es
    // quien explica el problema. Igual dejamos el error registrado.
    console.error('[auth] no pudimos resolver el player:', playerError.message);
  }

  const resolvedPlayer = (player ?? null) as Player | null;
  const env = getServerEnv();
  const isAdminByEmail =
    env.adminEmail !== '' &&
    user.email != null &&
    user.email.toLowerCase() === env.adminEmail &&
    isEmailVerified(user);

  return {
    user: toAuthUser(user),
    player: resolvedPlayer,
    isAdmin: resolvedPlayer?.role === 'admin' || isAdminByEmail,
  };
});

/** Exige usuario autenticado: sin sesión redirige a /login. */
export async function requireAuthenticatedUser(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect('/login');
  return session;
}

/** Exige usuario autenticado y con perfil vinculado: sin perfil, /onboarding. */
export async function requireAuthorizedPlayer(): Promise<SessionContext & { player: Player }> {
  const session = await requireAuthenticatedUser();
  if (!session.player) redirect('/onboarding');
  return { ...session, player: session.player };
}

/**
 * Exige admin con perfil vinculado. Un admin por ADMIN_EMAIL que todavía no
 * vinculó perfil va a /onboarding (ahí crea su perfil con rol admin); un
 * usuario con perfil pero sin permisos, a /.
 */
export async function requireAdmin(): Promise<SessionContext & { player: Player }> {
  const session = await requireAuthenticatedUser();
  if (!session.player) redirect('/onboarding');
  if (!session.isAdmin) redirect('/');
  return { ...session, player: session.player };
}
