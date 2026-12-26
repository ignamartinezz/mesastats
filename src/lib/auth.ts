import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { getServerEnv } from './env.ts';
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  verifySessionToken,
} from './session.ts';

/**
 * Sesión de Fase 1 (PIN compartido). Toda la lógica de sesión vive acá:
 * cuando lleguen cuentas individuales (Supabase Auth), solo este módulo y
 * src/lib/session.ts cambian; el resto de la app sigue llamando
 * getSession() / requireSession().
 */

export interface Session {
  sub: string;
  expiresAt: number;
}

/** Lee y verifica la cookie de sesión. null = no logueado (o cookie inválida). */
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null;
  const payload = await verifySessionToken(jar.get(SESSION_COOKIE)?.value, secret);
  if (!payload) return null;
  return { sub: payload.sub, expiresAt: payload.exp };
}

/** Exige sesión: sin ella redirige a /login. Usar en layouts y actions. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect('/login');
  return session;
}

/** Opciones de la cookie firmada (HttpOnly, SameSite=Lax, Secure en prod). */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

/** Compara el PIN enviado contra APP_ACCESS_PIN vía digeridos (timing-safe). */
export function verifyAccessPin(pin: string): boolean {
  const env = getServerEnv();
  const submitted = createHash('sha256').update(pin, 'utf8').digest();
  const expected = createHash('sha256').update(env.appAccessPin, 'utf8').digest();
  return timingSafeEqual(submitted, expected);
}

/** Emite un token de sesión nuevo (lo firma con SESSION_SECRET). */
export async function issueSessionToken(): Promise<string> {
  const env = getServerEnv();
  return createSessionToken(env.sessionSecret);
}
