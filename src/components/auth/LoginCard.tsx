'use client';

/**
 * Card de ingreso: Google como vía principal y, plegada de forma discreta,
 * la alternativa de email y contraseña. Toda la lógica de autenticación
 * llega por props (la página cablea Supabase); acá solo hay UI, estado de
 * carga y mensajes de error en español rioplatense.
 */
import { useState } from 'react';
import { ChevronDown, LoaderCircle } from 'lucide-react';

import { cn } from '../../lib/utils.ts';
import type { LoginCardProps } from '../../types/auth.ts';

/** Logo «G» de Google: paths públicos estándar de su guía de branding. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </svg>
  );
}

/** Mensaje voseo para el ?error= inicial (p. ej. 'auth_failed' del callback). */
function initialErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  if (code === 'auth_failed') return 'No pudimos completar el ingreso con Google. Probá de nuevo.';
  return 'No pudimos iniciar sesión. Probá de nuevo en un rato.';
}

/** Traduce los errores crudos típicos de Supabase a mensajes voseo claros. */
function emailErrorMessage(raw: string | undefined, isSignUp: boolean): string {
  const text = raw?.trim() ?? '';
  if (text !== '') {
    const normalized = text.toLowerCase();
    if (normalized.includes('invalid login credentials') || normalized === 'invalid_credentials') {
      return 'El email o la contraseña no coinciden. Revisalos y probá de nuevo.';
    }
    if (normalized.includes('already registered') || normalized.includes('already exists')) {
      return 'Ya hay una cuenta con ese email. Probá ingresar directamente.';
    }
    if (normalized.includes('password should be at least') || normalized.includes('password is too short')) {
      return 'La contraseña tiene que tener al menos 6 caracteres.';
    }
    if (normalized.includes('email not confirmed')) {
      return 'Todavía no confirmaste el email: revisá tu casilla y volvé a probar.';
    }
    return text;
  }
  return isSignUp
    ? 'No pudimos crear la cuenta. Probá de nuevo en un rato.'
    : 'No pudimos ingresar. Probá de nuevo en un rato.';
}

export function LoginCard({ nextPath, initialError, onGoogleSignIn, onEmailSubmit }: LoginCardProps) {
  const [googlePending, setGooglePending] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [emailPending, setEmailPending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialErrorMessage(initialError));

  const handleGoogle = async () => {
    if (googlePending) return;
    setGooglePending(true);
    setError(null);
    try {
      // La redirección a Google la maneja el handler de la página.
      await onGoogleSignIn(nextPath);
    } catch {
      setError('No pudimos arrancar el ingreso con Google. Probá de nuevo.');
    } finally {
      setGooglePending(false);
    }
  };

  const handleEmail = async () => {
    if (emailPending) return;
    const trimmedEmail = email.trim();
    if (trimmedEmail === '' || password === '') {
      setEmailError('Completá el email y la contraseña para seguir.');
      return;
    }
    setEmailPending(true);
    setEmailError(null);
    const result = await onEmailSubmit({ email: trimmedEmail, password, isSignUp });
    setEmailPending(false);
    if (!result.ok) {
      setEmailError(emailErrorMessage(result.error, isSignUp));
      return;
    }
    // Ingreso OK: la redirección la maneja la página.
  };

  return (
    <section className="card p-5">
      {error ? (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-danger/10 px-3 py-2.5 text-sm font-medium leading-snug text-danger"
        >
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => void handleGoogle()}
        disabled={googlePending}
        className="btn h-12 w-full bg-white text-base font-bold text-neutral-900 hover:opacity-90"
      >
        {googlePending ? (
          <LoaderCircle size={20} strokeWidth={2.5} className="animate-spin" />
        ) : (
          <GoogleLogo />
        )}
        {googlePending ? 'Yendo a Google…' : 'Continuar con Google'}
      </button>

      {/* Alternativa discreta, plegada por defecto */}
      <div className="mt-2">
        <button
          type="button"
          onClick={() => {
            setEmailOpen((current) => !current);
            setEmailError(null);
          }}
          aria-expanded={emailOpen}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          Ingresar con email y contraseña
          <ChevronDown
            size={14}
            strokeWidth={2.5}
            className={cn('transition-transform', emailOpen && 'rotate-180')}
          />
        </button>

        {emailOpen ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void handleEmail();
            }}
            className="mt-3 space-y-3 border-t border-border pt-4"
          >
            <div>
              <label htmlFor="login-email" className="mb-1 block text-sm font-semibold">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="input"
                placeholder="tu@email.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setEmailError(null);
                }}
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1 block text-sm font-semibold">
                Contraseña
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete={isSignUp ? 'new-password' : 'current-password'}
                className="input"
                placeholder="••••••••"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setEmailError(null);
                }}
              />
            </div>

            {emailError ? (
              <p role="alert" className="text-sm font-medium leading-snug text-danger">
                {emailError}
              </p>
            ) : null}

            <button type="submit" className="btn btn-primary w-full" disabled={emailPending}>
              {emailPending ? <LoaderCircle size={16} strokeWidth={2.5} className="animate-spin" /> : null}
              {isSignUp ? 'Crear cuenta' : 'Ingresar'}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsSignUp((current) => !current);
                setEmailError(null);
              }}
              className="block w-full text-center text-xs font-semibold text-accent transition-colors hover:opacity-80"
            >
              {isSignUp ? 'Ya tengo cuenta' : 'No tengo cuenta'}
            </button>
          </form>
        ) : null}
      </div>
    </section>
  );
}
