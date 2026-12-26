import 'server-only';

/**
 * Variables de entorno del servidor, validadas AL MOMENTO DE USO (lazy) para
 * que `next build` compile sin .env.local. Solo este módulo y los que lo
 * importan (supabase, auth, api) pueden leer process.env: los componentes
 * cliente jamás.
 */

export class MissingConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingConfigError';
  }
}

export interface ServerEnv {
  supabaseUrl: string;
  supabaseServiceKey: string;
  appAccessPin: string;
  sessionSecret: string;
}

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;

  const missing: string[] = [];
  if (!process.env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!process.env.APP_ACCESS_PIN) missing.push('APP_ACCESS_PIN');
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
    missing.push('SESSION_SECRET (mínimo 16 caracteres)');
  }
  if (missing.length > 0) {
    throw new MissingConfigError(
      `Falta configurar: ${missing.join(', ')}. En local van en .env.local (ver .env.example); en Vercel, en Project Settings → Environment Variables.`,
    );
  }

  cached = {
    supabaseUrl: process.env.SUPABASE_URL as string,
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY as string,
    appAccessPin: process.env.APP_ACCESS_PIN as string,
    sessionSecret: process.env.SESSION_SECRET as string,
  };
  return cached;
}
