'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';

import type { ActionResult } from './action-result.ts';
import type { LinkPlayerPayload, OnboardingResult, PlayerRole } from '../types/auth.ts';
import type { Database } from '../types/database.ts';
import { requireAdmin, requireAuthenticatedUser } from '../lib/auth.ts';
import { isMissingTableError } from '../lib/data.ts';
import { getServerEnv } from '../lib/env.ts';
import { checkInviteAttempts, registerInviteFailure, verifyInviteCode } from '../lib/invite.ts';
import { canClaimPlayer, canDemoteAdmin } from '../lib/security.ts';
import { getSupabaseAdmin } from '../lib/supabase.ts';
import { createSupabaseServerClient } from '../lib/supabase/server.ts';
import { uuidSchema } from '../lib/validations.ts';

/**
 * Server Actions de sesión y onboarding. La sesión se resuelve con el
 * cliente SSR (auth.getUser() del lado del servidor) y los writes a players
 * van por el cliente admin (service role), con las validaciones de
 * security.ts como única fuente de verdad para el RBAC.
 */

type PlayerUpdate = Database['public']['Tables']['players']['Update'];
type PlayerInsert = Database['public']['Tables']['players']['Insert'];

const linkPayloadSchema = z.object({
  inviteCode: z.string().default(''),
  mode: z.enum(['link', 'create']),
  playerId: z.string().optional(),
  name: z.string().optional(),
  nickname: z.string().optional(),
  avatar_color: z.string().optional(),
});

const createProfileSchema = z.object({
  name: z.string().trim().min(1, 'Poné tu nombre.').max(40, 'El nombre: máximo 40 caracteres.'),
  nickname: z.string().trim().max(40, 'El apodo: máximo 40 caracteres.'),
  avatar_color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'El color tiene que ser un hex como #22c55e.')
    .optional(),
});

const playerRoleSchema = z.enum(['admin', 'member']);

function isUniqueViolation(error: unknown): boolean {
  const code = typeof (error as { code?: unknown } | null)?.code === 'string' ? (error as { code: string }).code : '';
  const message = error instanceof Error ? error.message : String(error);
  return /23505|unique constraint|duplicate key/i.test(`${code} ${message}`);
}

function describeDbError(error: unknown): string {
  if (isMissingTableError(error)) {
    return 'No pudimos leer la base de datos. Si el proyecto Supabase está vacío, ejecutá supabase/schema.sql en el editor SQL y volvé a probar.';
  }
  console.error('[actions/auth] error de base de datos:', error instanceof Error ? error.message : error);
  return 'No pudimos conectar con la base de datos. Probá de nuevo en un momento.';
}

/** Cantidad de admins activos (para proteger al último). Ante error, 0: el valor más conservador. */
async function countActiveAdmins(): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from('players')
    .select('*', { count: 'exact', head: true })
    .eq('role', 'admin')
    .eq('is_active', true);
  if (error) {
    console.error('[actions/auth] no pudimos contar los admins activos:', error instanceof Error ? error.message : error);
    return 0;
  }
  return count ?? 0;
}

/** Cierra la sesión de Supabase Auth y vuelve al login. */
export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}

/**
 * Vincula (mode 'link') o crea (mode 'create') el perfil del jugador para la
 * cuenta autenticada, validando el código de invitación del grupo con rate
 * limit (5 fallas / 15 min por usuario). El email verificado que coincide
 * con ADMIN_EMAIL omite el código y entra directamente como admin.
 */
export async function linkPlayerAction(input: LinkPlayerPayload): Promise<OnboardingResult> {
  const session = await requireAuthenticatedUser();

  const parsedPayload = linkPayloadSchema.safeParse(input);
  if (!parsedPayload.success) {
    return { ok: false, error: 'Los datos del formulario no son válidos. Recargá la página y probá de nuevo.' };
  }
  const payload = parsedPayload.data;

  if (session.player) {
    return { ok: false, error: 'Tu cuenta ya tiene un perfil vinculado.' };
  }

  const env = getServerEnv();
  const isAdminBypass =
    env.adminEmail !== '' &&
    session.user.email !== null &&
    session.user.email.toLowerCase() === env.adminEmail &&
    session.user.emailVerified;

  const limiterKey = `user:${session.user.id}`;

  // Rate limit solo para cuentas comunes: un admin no se bloquea a sí mismo.
  if (!session.isAdmin) {
    const { allowed, retryAfterSeconds } = checkInviteAttempts(limiterKey);
    if (!allowed) {
      const minutos = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return {
        ok: false,
        error: `Demasiados intentos con el código incorrecto. Esperá ${minutos} minuto${minutos === 1 ? '' : 's'} y probá de nuevo.`,
      };
    }
  }

  if (env.betaInviteRequired && !isAdminBypass && !verifyInviteCode(payload.inviteCode, env.groupInviteCode)) {
    if (!session.isAdmin) registerInviteFailure(limiterKey);
    return { ok: false, error: 'El código de invitación no es correcto. Pedíselo al admin del grupo.' };
  }

  const db = getSupabaseAdmin();

  if (payload.mode === 'link') {
    const parsedId = uuidSchema.safeParse(payload.playerId);
    if (!parsedId.success) {
      return { ok: false, error: 'Elegí tu perfil de la lista para vincularlo.' };
    }

    const { data: target, error: targetError } = await db
      .from('players')
      .select('*')
      .eq('id', parsedId.data)
      .maybeSingle();
    if (targetError) return { ok: false, error: describeDbError(targetError) };
    if (!target) return { ok: false, error: 'No encontramos ese jugador. Recargá la página y elegí de nuevo.' };

    const claimable = canClaimPlayer(
      {
        authUserId: target.auth_user_id ?? null,
        isActive: target.is_active,
        role: target.role ?? '',
      },
      session.isAdmin || isAdminBypass,
    );
    if (!claimable) {
      return { ok: false, error: 'Ese perfil no se puede reclamar: ya tiene una cuenta o no está disponible.' };
    }

    const patch: PlayerUpdate = {
      auth_user_id: session.user.id,
      linked_email: session.user.email,
    };
    if (session.user.avatarUrl !== null) patch.avatar_url = session.user.avatarUrl;
    if (isAdminBypass) patch.role = 'admin';

    // UPDATE atómico: solo matchea si el perfil sigue libre. Si otra cuenta
    // se nos adelantó, no hay fila afectada y no se escribe nada.
    const { data: updated, error: updateError } = await db
      .from('players')
      .update(patch)
      .eq('id', parsedId.data)
      .is('auth_user_id', null)
      .select()
      .single();

    if (updateError) {
      if (isMissingTableError(updateError)) {
        return { ok: false, error: describeDbError(updateError) };
      }
      console.error('[actions/auth] no pudimos vincular el perfil:', updateError.message);
      return { ok: false, error: 'Ese jugador ya fue reclamado por otra cuenta.' };
    }
    if (!updated) {
      return { ok: false, error: 'Ese jugador ya fue reclamado por otra cuenta.' };
    }
    return { ok: true, playerId: updated.id };
  }

  // mode 'create': perfil nuevo para la cuenta.
  const parsedProfile = createProfileSchema.safeParse({
    name: payload.name,
    nickname: payload.nickname,
    avatar_color: payload.avatar_color,
  });
  if (!parsedProfile.success) {
    return { ok: false, error: parsedProfile.error.issues[0]?.message ?? 'Revisá los datos del perfil.' };
  }

  const insert: PlayerInsert = {
    name: parsedProfile.data.name,
    nickname: parsedProfile.data.nickname.length > 0 ? parsedProfile.data.nickname : null,
    avatar_color: parsedProfile.data.avatar_color ?? null,
    auth_user_id: session.user.id,
    role: isAdminBypass ? 'admin' : 'member',
    is_active: true,
    linked_email: session.user.email,
  };
  if (session.user.avatarUrl !== null) insert.avatar_url = session.user.avatarUrl;

  const { data: created, error: insertError } = await db.from('players').insert(insert).select().single();
  if (insertError) {
    if (isMissingTableError(insertError)) return { ok: false, error: describeDbError(insertError) };
    if (isUniqueViolation(insertError)) {
      return { ok: false, error: 'Tu cuenta ya tiene un perfil vinculado.' };
    }
    console.error('[actions/auth] no pudimos crear el perfil:', insertError.message);
    return { ok: false, error: 'No pudimos crear tu perfil. Probá de nuevo en un momento.' };
  }
  return { ok: true, playerId: created.id };
}

/**
 * Desvincula la cuenta de Supabase Auth de un jugador. Solo admins, y
 * respeta la protección del último admin activo (canDemoteAdmin).
 */
export async function unlinkPlayerAction(playerId: string): Promise<ActionResult> {
  const session = await requireAdmin();

  const parsedId = uuidSchema.safeParse(playerId);
  if (!parsedId.success) return { ok: false, error: 'Ese jugador no existe.' };

  const db = getSupabaseAdmin();
  const { data: target, error: targetError } = await db
    .from('players')
    .select('*')
    .eq('id', parsedId.data)
    .maybeSingle();
  if (targetError) return { ok: false, error: describeDbError(targetError) };
  if (!target) return { ok: false, error: 'No encontramos ese jugador.' };
  if (target.auth_user_id == null) {
    return { ok: false, error: 'Ese jugador no tiene ninguna cuenta vinculada.' };
  }

  const activeAdmins = await countActiveAdmins();
  if (!canDemoteAdmin({ id: target.id, role: target.role ?? '' }, session.player.id, activeAdmins)) {
    return {
      ok: false,
      error: 'No se puede desvincular al único admin activo del grupo, ni desvincularte a vos mismo.',
    };
  }

  const { error: updateError } = await db
    .from('players')
    .update({ auth_user_id: null, linked_email: null })
    .eq('id', target.id);
  if (updateError) return { ok: false, error: describeDbError(updateError) };
  return { ok: true };
}

/**
 * Cambia el rol de un jugador. Solo admins. Promover a admin siempre está
 * permitido; degradar respeta la protección del último admin activo.
 */
export async function setPlayerRoleAction(playerId: string, role: PlayerRole): Promise<ActionResult> {
  const session = await requireAdmin();

  const parsedId = uuidSchema.safeParse(playerId);
  const parsedRole = playerRoleSchema.safeParse(role);
  if (!parsedId.success || !parsedRole.success) {
    return { ok: false, error: 'Los datos del cambio de rol no son válidos.' };
  }

  const db = getSupabaseAdmin();
  const { data: target, error: targetError } = await db
    .from('players')
    .select('*')
    .eq('id', parsedId.data)
    .maybeSingle();
  if (targetError) return { ok: false, error: describeDbError(targetError) };
  if (!target) return { ok: false, error: 'No encontramos ese jugador.' };

  if (parsedRole.data === 'member') {
    const activeAdmins = await countActiveAdmins();
    if (!canDemoteAdmin({ id: target.id, role: target.role ?? '' }, session.player.id, activeAdmins)) {
      return {
        ok: false,
        error: 'No se puede degradar al único admin activo del grupo, ni degradarte a vos mismo.',
      };
    }
  }

  const { error: updateError } = await db
    .from('players')
    .update({ role: parsedRole.data })
    .eq('id', target.id);
  if (updateError) return { ok: false, error: describeDbError(updateError) };
  return { ok: true };
}
