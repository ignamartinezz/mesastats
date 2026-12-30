import { redirect } from 'next/navigation';

import { isMissingTableError } from '../../../lib/data.ts';
import { sanitizeRedirectPath } from '../../../lib/security.ts';
import { getSupabaseAdmin } from '../../../lib/supabase.ts';
import { createSupabaseServerClient } from '../../../lib/supabase/server.ts';
import type { Database } from '../../../types/database.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type PlayerUpdate = Database['public']['Tables']['players']['Update'];

/**
 * Callback de Supabase Auth (Google OAuth y magic links, flujo PKCE).
 *
 * Cambia el code por la sesión (el cliente SSR escribe las cookies), valida
 * con getUser() y deriva:
 * - perfil ya vinculado → completa avatar_url/linked_email si faltan (sin
 *   pisar los existentes) y redirige al `next` sanitizado o a '/';
 * - autenticado sin perfil → /onboarding;
 * - cualquier fallo → /login?error=auth_failed.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const nextPath = sanitizeRedirectPath(url.searchParams.get('next'));

  if (!code) redirect('/login?error=auth_failed');

  const supabase = await createSupabaseServerClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) {
    console.error('[auth/callback] exchangeCodeForSession falló:', exchangeError.message);
    redirect('/login?error=auth_failed');
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?error=auth_failed');

  const { data: player, error: playerError } = await getSupabaseAdmin()
    .from('players')
    .select('*')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (playerError && !isMissingTableError(playerError)) {
    console.error('[auth/callback] no pudimos resolver el player:', playerError.message);
  }

  if (player) {
    // Enriquecemos el perfil con lo que trae Auth, sin pisar lo existente.
    const patch: PlayerUpdate = {};
    const currentAvatarUrl = player.avatar_url ?? null;
    const currentLinkedEmail = player.linked_email ?? null;
    const metadataAvatarUrl =
      typeof user.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : null;

    if (currentAvatarUrl === null && metadataAvatarUrl !== null) patch.avatar_url = metadataAvatarUrl;
    if (currentLinkedEmail === null && user.email != null) patch.linked_email = user.email;

    if (Object.keys(patch).length > 0) {
      const { error: updateError } = await getSupabaseAdmin()
        .from('players')
        .update(patch)
        .eq('id', player.id);
      if (updateError) {
        console.error('[auth/callback] no pudimos completar el perfil:', updateError.message);
      }
    }

    redirect(nextPath ?? '/');
  }

  // Autenticado pero sin perfil vinculado (o sin tablas): a reclamar/crear.
  redirect('/onboarding');
}
