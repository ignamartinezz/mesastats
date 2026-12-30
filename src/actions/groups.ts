'use server';

/**
 * Server Actions del sistema de Grupos de Juego. Todas exigen
 * requireAuthorizedPlayer() (usuario autenticado + perfil vinculado),
 * validan su input con zod (esquemas de src/types/groups.ts) y escriben
 * con el cliente admin de Supabase. El RBAC vive en src/lib/groups.ts
 * (funciones puras, testeadas): acá solo se consulta la base y se aplica.
 *
 * Las tablas groups/group_members pueden no existir todavía (el dueño del
 * proyecto corre supabase/migrate-groups.sql): todo error «tabla
 * inexistente» se traduce a un mensaje que lo explica.
 */
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import type { ActionResult, ActionResultWithData } from './action-result.ts';
import { requireAuthorizedPlayer } from '../lib/auth.ts';
import { isMissingTableError } from '../lib/data.ts';
import {
  canDeleteGroup,
  canLeaveGroup,
  canManageGroup,
  canRegenerateInvite,
  canRemoveMember,
  generateInviteCode,
  normalizeInviteCode,
  resolveRejoinDecision,
  slugifyGroupName,
} from '../lib/groups.ts';
import { checkInviteAttempts, registerInviteFailure } from '../lib/invite.ts';
import { canEditMatch } from '../lib/security.ts';
import { getSupabaseAdmin } from '../lib/supabase.ts';
import { uuidSchema } from '../lib/validations.ts';
import type {
  Database,
  GroupMember,
  GroupMemberInsert,
  GroupInsert,
  PlayerInsert,
} from '../types/database.ts';
import {
  addLocalPlayerSchema,
  assignMatchGroupSchema,
  createGroupSchema,
  joinGroupSchema,
  removeMemberSchema,
  transferOwnershipSchema,
  updateGroupSchema,
  updateMemberRoleSchema,
  type GroupRole,
} from '../types/groups.ts';

const MISSING_GROUPS_TABLE =
  'Las tablas de grupos todavía no existen: ejecutá supabase/migrate-groups.sql en el editor SQL.';

/** Patch parcial de la fila groups (tipos de database.ts). */
type GroupUpdate = Database['public']['Tables']['groups']['Update'];

/** Primera issues de zod como mensaje amable, o un default. */
function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

/** Slug único para el grupo: base, base-2, base-3… (como los juegos). */
async function uniqueGroupSlug(base: string): Promise<string> {
  const db = getSupabaseAdmin();
  const root = base === '' ? 'grupo' : base;
  // Reintentos -2..-9 y de última un sufijo con epoch: imposible colisionar.
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const { data } = await db.from('groups').select('id').eq('slug', candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${root}-${Date.now()}`;
}

/** Código de invitación único: regenera mientras colisione (32^8 ≈ 10^12). */
async function uniqueInviteCode(): Promise<string> {
  const db = getSupabaseAdmin();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = generateInviteCode();
    const { data } = await db.from('groups').select('id').eq('invite_code', code).maybeSingle();
    if (!data) return code;
  }
  throw new Error('No conseguimos un código de invitación único tras 10 intentos.');
}

/** Membresía ACTIVA del jugador en el grupo (left_at null), o null. */
async function getActiveMembership(groupId: string, playerId: string): Promise<GroupMember | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('group_members')
    .select('*')
    .eq('group_id', groupId)
    .eq('player_id', playerId)
    .is('left_at', null)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Cuántas membresías activas hay en el grupo (opcionalmente de un rol). */
async function countActiveMembers(groupId: string, options: { role?: GroupRole } = {}): Promise<number> {
  const query = getSupabaseAdmin()
    .from('group_members')
    .select('*', { count: 'exact', head: true })
    .eq('group_id', groupId)
    .is('left_at', null);
  const { count, error } =
    options.role === undefined ? await query : await query.eq('role', options.role);
  if (error) throw error;
  return count ?? 0;
}

/** Ahora, en ISO, para los soft-leaves (left_at). */
function nowIso(): string {
  return new Date().toISOString();
}

/* ── alta y entrada ──────────────────────────────────────────────────── */

/** Crea el grupo y la membresía owner de quien lo crea; devuelve el slug. */
export async function createGroupAction(
  input: z.infer<typeof createGroupSchema>,
): Promise<ActionResultWithData<{ slug: string }>> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = createGroupSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá los datos del grupo.') };

    const db = getSupabaseAdmin();
    const slug = await uniqueGroupSlug(slugifyGroupName(parsed.data.name));
    const inviteCode = await uniqueInviteCode();

    const group: GroupInsert = {
      slug,
      name: parsed.data.name,
      icon: parsed.data.icon,
      accent_color: parsed.data.accentColor,
      description: parsed.data.description ?? null,
      invite_code: inviteCode,
      created_by_player_id: session.player.id,
    };
    const { data: created, error: insertError } = await db
      .from('groups')
      .insert(group)
      .select('id, slug')
      .single();
    if (insertError) throw insertError;
    if (!created) return { ok: false, error: 'No pudimos crear el grupo. Probá de nuevo en un momento.' };

    const membership: GroupMemberInsert = {
      group_id: created.id,
      player_id: session.player.id,
      role: 'owner',
    };
    const { error: memberError } = await db.from('group_members').insert(membership);
    if (memberError) throw memberError;

    revalidatePath('/', 'layout');
    return { ok: true, data: { slug: created.slug } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[createGroupAction]', error);
    return { ok: false, error: 'No pudimos crear el grupo. Probá de nuevo en un momento.' };
  }
}

/**
 * Entra al grupo por código de invitación. Rate limit (5 códigos malos /
 * 15 min por jugador) ANTES de consultar la base. Con membresía previa:
 * alta nueva, reactivación (left_at null + role 'member') o ya activo.
 */
export async function joinGroupByCodeAction(code: string): Promise<ActionResultWithData<{ slug: string }>> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = joinGroupSchema.safeParse({ code });
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá el código de invitación.') };

    const limiterKey = `group-join:${session.player.id}`;
    const { allowed, retryAfterSeconds } = checkInviteAttempts(limiterKey);
    if (!allowed) {
      const minutos = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return {
        ok: false,
        error: `Demasiados intentos con códigos incorrectos. Esperá ${minutos} minuto${minutos === 1 ? '' : 's'} y probá de nuevo.`,
      };
    }

    const db = getSupabaseAdmin();
    const normalized = normalizeInviteCode(parsed.data.code);
    const { data: group, error: groupError } = await db
      .from('groups')
      .select('id, slug')
      .eq('invite_code', normalized)
      .maybeSingle();
    if (groupError) throw groupError;
    if (!group) {
      registerInviteFailure(limiterKey);
      return { ok: false, error: 'No encontramos ningún grupo con ese código. Pedíselo de nuevo a quien te invitó.' };
    }

    const { data: membership, error: membershipError } = await db
      .from('group_members')
      .select('*')
      .eq('group_id', group.id)
      .eq('player_id', session.player.id)
      .maybeSingle();
    if (membershipError) throw membershipError;

    const decision = resolveRejoinDecision(membership === null ? null : { leftAt: membership.left_at });
    if (decision === 'insert') {
      const { error: insertError } = await db
        .from('group_members')
        .insert({ group_id: group.id, player_id: session.player.id, role: 'member' });
      if (insertError) throw insertError;
    } else if (decision === 'reactivate' && membership !== null) {
      const { error: updateError } = await db
        .from('group_members')
        .update({ left_at: null, role: 'member' })
        .eq('id', membership.id);
      if (updateError) throw updateError;
    }
    // 'already-active': ya está dentro, no hay nada que escribir.

    revalidatePath('/', 'layout');
    return { ok: true, data: { slug: group.slug } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[joinGroupByCodeAction]', error);
    return { ok: false, error: 'No pudimos entrar al grupo. Probá de nuevo en un momento.' };
  }
}

/* ── salida y baja ───────────────────────────────────────────────────── */

/**
 * Sale del grupo. El owner único con otros miembros activos tiene que
 * transferir la propiedad primero; el último miembro activo se lleva el
 * grupo puesto (DELETE, las membresías caen por el cascade).
 */
export async function leaveGroupAction(groupId: string): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    if (!uuidSchema.safeParse(groupId).success) return { ok: false, error: 'Grupo inválido.' };

    const db = getSupabaseAdmin();
    const membership = await getActiveMembership(groupId, session.player.id);
    if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };

    // Contamos owners y activos ANTES de tocar nada: la decisión depende del estado.
    const [owners, actives] = await Promise.all([
      countActiveMembers(groupId, { role: 'owner' }),
      countActiveMembers(groupId),
    ]);
    const decision = canLeaveGroup({ role: membership.role }, { owners, actives });
    if (!decision.allowed) {
      return {
        ok: false,
        error: 'Sos el único dueño del grupo y hay otros miembros activos: transferí la propiedad a otro miembro antes de irte.',
      };
    }

    if (decision.reason === 'ok-delete-group') {
      // Último miembro activo: el grupo se elimina (membresías en cascade).
      const { error: deleteError } = await db.from('groups').delete().eq('id', groupId);
      if (deleteError) throw deleteError;
    } else {
      const { error: updateError } = await db
        .from('group_members')
        .update({ left_at: nowIso() })
        .eq('id', membership.id);
      if (updateError) throw updateError;
    }

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[leaveGroupAction]', error);
    return { ok: false, error: 'No pudimos salir del grupo. Probá de nuevo en un momento.' };
  }
}

/** Elimina el grupo entero (solo el owner). matches.group_id queda NULL
 *  por el ON DELETE SET NULL de la FK: las partidas no se tocan. */
export async function deleteGroupAction(groupId: string): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    if (!uuidSchema.safeParse(groupId).success) return { ok: false, error: 'Grupo inválido.' };

    const membership = await getActiveMembership(groupId, session.player.id);
    if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (!canDeleteGroup(membership.role)) {
      return { ok: false, error: 'Solo el dueño del grupo puede eliminarlo.' };
    }

    const { error } = await getSupabaseAdmin().from('groups').delete().eq('id', groupId);
    if (error) throw error;

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[deleteGroupAction]', error);
    return { ok: false, error: 'No pudimos eliminar el grupo. Probá de nuevo en un momento.' };
  }
}

/* ── configuración del grupo ─────────────────────────────────────────── */

/** Cambia nombre/ícono/color/descripción del grupo (owner o admin). */
export async function updateGroupAction(input: z.infer<typeof updateGroupSchema>): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = updateGroupSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá los datos del grupo.') };
    const { groupId, ...fields } = parsed.data;

    const membership = await getActiveMembership(groupId, session.player.id);
    if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (!canManageGroup(membership.role)) {
      return { ok: false, error: 'Solo los dueños y administradores del grupo pueden cambiar su configuración.' };
    }

    const patch: GroupUpdate = {};
    if (fields.name !== undefined) patch.name = fields.name;
    if (fields.icon !== undefined) patch.icon = fields.icon;
    if (fields.accentColor !== undefined) patch.accent_color = fields.accentColor;
    if (fields.description !== undefined) {
      patch.description = fields.description.length > 0 ? fields.description : null;
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await getSupabaseAdmin().from('groups').update(patch).eq('id', groupId);
      if (error) throw error;
    }

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[updateGroupAction]', error);
    return { ok: false, error: 'No pudimos guardar los cambios. Probá de nuevo en un momento.' };
  }
}

/** Regenera el código de invitación (owner o admin) y lo devuelve. */
export async function regenerateInviteCodeAction(
  groupId: string,
): Promise<ActionResultWithData<{ code: string }>> {
  const session = await requireAuthorizedPlayer();
  try {
    if (!uuidSchema.safeParse(groupId).success) return { ok: false, error: 'Grupo inválido.' };

    const membership = await getActiveMembership(groupId, session.player.id);
    if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (!canRegenerateInvite(membership.role)) {
      return {
        ok: false,
        error: 'Solo los dueños y administradores del grupo pueden regenerar el código de invitación.',
      };
    }

    const code = await uniqueInviteCode();
    const { error } = await getSupabaseAdmin().from('groups').update({ invite_code: code }).eq('id', groupId);
    if (error) throw error;

    revalidatePath('/', 'layout');
    return { ok: true, data: { code } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[regenerateInviteCodeAction]', error);
    return { ok: false, error: 'No pudimos regenerar el código. Probá de nuevo en un momento.' };
  }
}

/* ── gestión de miembros ─────────────────────────────────────────────── */

/**
 * Agrega un jugador local (sin cuenta: auth_user_id null) al grupo como
 * member. Solo dueños y administradores del grupo.
 */
export async function addLocalPlayerToGroupAction(
  input: z.infer<typeof addLocalPlayerSchema>,
): Promise<ActionResultWithData<{ playerId: string }>> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = addLocalPlayerSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá los datos del jugador.') };

    const membership = await getActiveMembership(parsed.data.groupId, session.player.id);
    if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (!canManageGroup(membership.role)) {
      return { ok: false, error: 'Solo los dueños y administradores del grupo pueden agregar jugadores.' };
    }

    const db = getSupabaseAdmin();
    const player: PlayerInsert = {
      name: parsed.data.name,
      nickname: parsed.data.nickname && parsed.data.nickname.length > 0 ? parsed.data.nickname : null,
      avatar_color: parsed.data.avatarColor,
      auth_user_id: null, // jugador local: se maneja desde el grupo, sin cuenta
      linked_email: null,
      role: 'member',
      is_active: true,
    };
    const { data: created, error: playerError } = await db.from('players').insert(player).select('id').single();
    if (playerError) throw playerError;
    if (!created) return { ok: false, error: 'No pudimos crear el jugador. Probá de nuevo en un momento.' };

    const member: GroupMemberInsert = {
      group_id: parsed.data.groupId,
      player_id: created.id,
      role: 'member',
    };
    const { error: memberError } = await db.from('group_members').insert(member);
    if (memberError) throw memberError;

    revalidatePath('/', 'layout');
    return { ok: true, data: { playerId: created.id } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[addLocalPlayerToGroupAction]', error);
    return { ok: false, error: 'No pudimos agregar el jugador al grupo. Probá de nuevo en un momento.' };
  }
}

/**
 * Cambia el rol de un miembro entre 'member' y 'admin'. Techo:
 * canRemoveMember del actor sobre el target. Desde acá jamás se toca un
 * owner (eso es transferOwnership) ni a uno mismo.
 */
export async function updateMemberRoleAction(input: z.infer<typeof updateMemberRoleSchema>): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = updateMemberRoleSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá el cambio de rol.') };
    const { groupId, playerId, role } = parsed.data;

    const actor = await getActiveMembership(groupId, session.player.id);
    if (actor === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (!canManageGroup(actor.role)) {
      return { ok: false, error: 'Solo los dueños y administradores del grupo pueden cambiar roles.' };
    }

    const target = await getActiveMembership(groupId, playerId);
    if (target === null) return { ok: false, error: 'Ese jugador no es miembro activo del grupo.' };

    const isSelf = playerId === session.player.id;
    const ceiling = canRemoveMember({ role: actor.role }, { role: target.role, isSelf });
    if (target.role === 'owner' || isSelf || !ceiling) {
      return { ok: false, error: 'No podés cambiar el rol de ese miembro.' };
    }

    const { error } = await getSupabaseAdmin().from('group_members').update({ role }).eq('id', target.id);
    if (error) throw error;

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[updateMemberRoleAction]', error);
    return { ok: false, error: 'No pudimos cambiar el rol. Probá de nuevo en un momento.' };
  }
}

/**
 * Transfiere la propiedad del grupo: SOLO el owner actual, a un miembro
 * activo que no sea él mismo; el transferidor queda como 'admin'.
 */
export async function transferOwnershipAction(input: z.infer<typeof transferOwnershipSchema>): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = transferOwnershipSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá la transferencia.') };
    const { groupId, playerId } = parsed.data;

    const actor = await getActiveMembership(groupId, session.player.id);
    if (actor === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    if (actor.role !== 'owner') {
      return { ok: false, error: 'Solo el dueño del grupo puede transferir la propiedad.' };
    }
    if (playerId === session.player.id) {
      return { ok: false, error: 'La propiedad ya es tuya: no podés transferírtela a vos mismo.' };
    }

    const target = await getActiveMembership(groupId, playerId);
    if (target === null) return { ok: false, error: 'Ese jugador no es miembro activo del grupo.' };

    const db = getSupabaseAdmin();
    // Primero el nuevo owner: si eso falla, el grupo no queda sin dueño.
    const { error: targetError } = await db.from('group_members').update({ role: 'owner' }).eq('id', target.id);
    if (targetError) throw targetError;
    const { error: actorError } = await db.from('group_members').update({ role: 'admin' }).eq('id', actor.id);
    if (actorError) throw actorError;

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[transferOwnershipAction]', error);
    return { ok: false, error: 'No pudimos transferir la propiedad. Probá de nuevo en un momento.' };
  }
}

/**
 * Saca a un miembro del grupo (soft-leave: left_at = ahora, el historial
 * no se borra). Respeta canRemoveMember: owner a cualquiera, admin solo a
 * members, nunca a uno mismo.
 */
export async function removeMemberFromGroupAction(input: z.infer<typeof removeMemberSchema>): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = removeMemberSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá los datos del miembro.') };
    const { groupId, playerId } = parsed.data;

    const actor = await getActiveMembership(groupId, session.player.id);
    if (actor === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };

    const target = await getActiveMembership(groupId, playerId);
    if (target === null) return { ok: false, error: 'Ese jugador no es miembro activo del grupo.' };

    const isSelf = playerId === session.player.id;
    if (!canRemoveMember({ role: actor.role }, { role: target.role, isSelf })) {
      return { ok: false, error: 'No podés sacar a ese miembro del grupo.' };
    }

    const { error } = await getSupabaseAdmin()
      .from('group_members')
      .update({ left_at: nowIso() })
      .eq('id', target.id);
    if (error) throw error;

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[removeMemberFromGroupAction]', error);
    return { ok: false, error: 'No pudimos sacar al miembro. Probá de nuevo en un momento.' };
  }
}

/* ── partidas ↔ grupos ───────────────────────────────────────────────── */

/**
 * Asigna la partida a un grupo (o la vuelve «suelta» con groupId null).
 * Permiso: quien registró la partida (recorded_by) o un admin global. Si
 * apunta a un grupo, el usuario tiene que ser miembro ACTIVO de ese grupo.
 */
export async function assignMatchGroupAction(input: z.infer<typeof assignMatchGroupSchema>): Promise<ActionResult> {
  const session = await requireAuthorizedPlayer();
  try {
    const parsed = assignMatchGroupSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error, 'Revisá la partida y el grupo.') };
    const { matchId, groupId } = parsed.data;

    const db = getSupabaseAdmin();
    const { data: match, error: matchError } = await db
      .from('matches')
      .select('id, recorded_by_player_id')
      .eq('id', matchId)
      .maybeSingle();
    if (matchError) throw matchError;
    if (!match) return { ok: false, error: 'No encontramos esa partida.' };

    const mayEdit = canEditMatch(
      { playerId: session.player.id, role: session.isAdmin ? 'admin' : 'member' },
      { recordedByPlayerId: match.recorded_by_player_id },
    );
    if (!mayEdit) {
      return { ok: false, error: 'Solo quien registró la partida (o un admin) puede asignarle el grupo.' };
    }

    if (groupId !== null) {
      const membership = await getActiveMembership(groupId, session.player.id);
      if (membership === null) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
    }

    const { error } = await db.from('matches').update({ group_id: groupId }).eq('id', matchId);
    if (error) throw error;

    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_GROUPS_TABLE };
    console.error('[assignMatchGroupAction]', error);
    return { ok: false, error: 'No pudimos asignar el grupo a la partida. Probá de nuevo en un momento.' };
  }
}
