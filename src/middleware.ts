import { NextResponse, type NextRequest } from 'next/server';

import { SESSION_COOKIE, verifySessionToken } from './lib/session.ts';

/**
 * Gate de Fase 1: sin cookie de sesión válida, todo va a /login (excepto
 * /login y /api/auth/*). La verificación criptográfica la hace
 * src/lib/session.ts con Web Crypto, que anda igual en edge y en Node.
 * Las páginas bajo (app) vuelven a exigir sesión server-side.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isLogin = pathname === '/login';
  const secret = process.env.SESSION_SECRET;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = secret ? await verifySessionToken(token, secret) : null;

  if (!session && !isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }
  if (session && isLogin) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Todo excepto: /login, /api/auth/*, assets de Next y archivos estáticos.
  matcher: [
    '/((?!_next|api/auth|login|favicon\\.ico|icon\\.svg|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
