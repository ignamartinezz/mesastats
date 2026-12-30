'use client';

/**
 * Cablea LoginCard con el cliente de Supabase del navegador: Google OAuth
 * (PKCE) y el fallback de email/contraseña. La validación de sesión REAL
 * siempre ocurre en el servidor (supabase.auth.getUser).
 */
import { LoginCard } from './LoginCard.tsx';
import { createSupabaseBrowserClient } from '../../lib/supabase/client.ts';

export function LoginPanel({ nextPath, initialError }: { nextPath: string | null; initialError: string | null }) {
  const onGoogleSignIn = async (next: string | null) => {
    const supabase = createSupabaseBrowserClient();
    const callbackUrl = next
      ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
      : `${window.location.origin}/auth/callback`;
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: callbackUrl },
    });
    // signInWithOAuth redirige solo; si falla, LoginCard vuelve del loading.
  };

  const onEmailSubmit = async (input: { email: string; password: string; isSignUp: boolean }) => {
    const supabase = createSupabaseBrowserClient();
    if (input.isSignUp) {
      const { data, error } = await supabase.auth.signUp({ email: input.email, password: input.password });
      if (error) return { ok: false, error: error.message };
      if (!data.session) {
        return {
          ok: false,
          error: '¡Listo! Te mandamos un email para confirmar la cuenta; después volvé a ingresar.',
        };
      }
      window.location.assign(nextPath ?? '/');
      return { ok: true };
    }
    const { error } = await supabase.auth.signInWithPassword({ email: input.email, password: input.password });
    if (error) return { ok: false, error: error.message };
    window.location.assign(nextPath ?? '/');
    return { ok: true };
  };

  return <LoginCard nextPath={nextPath} initialError={initialError} onGoogleSignIn={onGoogleSignIn} onEmailSubmit={onEmailSubmit} />;
}
