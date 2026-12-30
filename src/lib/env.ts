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
  /** Onboarding: código de invitación del grupo (comparación timing-safe). */
  groupInviteCode: string;
  /** Email del admin (case-insensitive, email verificado). Vacío = sin bypass. */
  adminEmail: string;
  /** Beta cerrada del onboarding: exige GROUP_INVITE_CODE salvo 'false'. */
  betaInviteRequired: boolean;
}

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;

  const missing: string[] = [];
  if (!process.env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!process.env.GROUP_INVITE_CODE) missing.push('GROUP_INVITE_CODE');
  if (missing.length > 0) {
    throw new MissingConfigError(
      `Falta configurar: ${missing.join(', ')}. En local van en .env.local (ver .env.example); en Vercel, en Project Settings → Environment Variables.`,
    );
  }

  cached = {
    supabaseUrl: process.env.SUPABASE_URL as string,
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY as string,
    groupInviteCode: process.env.GROUP_INVITE_CODE as string,
    adminEmail: (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase(),
    betaInviteRequired: process.env.BETA_INVITE_REQUIRED !== 'false',
  };
  return cached;
}
