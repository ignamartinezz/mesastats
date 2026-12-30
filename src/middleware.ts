import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

import { sanitizeRedirectPath } from './lib/security.ts';
import type { Database } from './types/database.ts';

/**
 * Gate de sesión individual: refresca las cookies de Supabase Auth de forma
 * transparente y exige login en todo excepto /login y /auth/callback. El
 * gate de jugador vinculado (/onboarding) lo hacen las páginas server-side
 * con requireAuthorizedPlayer(), para no consultar la base en cada request.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return response;

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === '/login';
  const isCallback = pathname.startsWith('/auth/callback');

  if (!data.user) {
    if (isLogin || isCallback) return response;
    const redirect = request.nextUrl.clone();
    redirect.pathname = '/login';
    const next = sanitizeRedirectPath(`${pathname}${search}`);
    if (next) redirect.searchParams.set('next', next);
    return NextResponse.redirect(redirect);
  }

  if (isLogin) {
    const redirect = request.nextUrl.clone();
    redirect.pathname = '/';
    return NextResponse.redirect(redirect);
  }

  return response;
}

export const config = {
  // Todo excepto: /login, /auth/callback, assets de Next y archivos estáticos.
  matcher: [
    '/((?!_next|auth/callback|login|favicon\\.ico|icon\\.svg|robots\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
