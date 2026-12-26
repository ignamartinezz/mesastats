import { NextResponse } from 'next/server';

import { issueSessionToken, sessionCookieOptions, verifyAccessPin } from '@/lib/auth.ts';
import { MissingConfigError } from '@/lib/env.ts';
import { SESSION_COOKIE } from '@/lib/session.ts';
import { loginSchema } from '@/lib/validations.ts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Límite básico en memoria: 8 intentos fallidos por IP cada 10 minutos. */
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
    const now = Date.now();
    const record = attempts.get(ip);
    if (record && record.resetAt > now && record.count >= MAX_ATTEMPTS) {
      return NextResponse.json(
        { error: 'Demasiados intentos seguidos. Esperá unos minutos y probá de nuevo.' },
        { status: 429 },
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'PIN inválido.' },
        { status: 400 },
      );
    }

    if (!verifyAccessPin(parsed.data.pin)) {
      const current = record && record.resetAt > now ? record : { count: 0, resetAt: now + WINDOW_MS };
      current.count += 1;
      attempts.set(ip, current);
      return NextResponse.json({ error: 'PIN incorrecto.' }, { status: 401 });
    }

    attempts.delete(ip);
    const token = await issueSessionToken();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    return response;
  } catch (error) {
    if (error instanceof MissingConfigError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error('[api/auth/login]', error);
    return NextResponse.json({ error: 'No pudimos validar el PIN. Probá de nuevo.' }, { status: 500 });
  }
}
