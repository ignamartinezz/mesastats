/**
 * Lógica PURA del sistema de Grupos de Juego: códigos de invitación,
 * slugs, decisiones de reingreso, RBAC de membresías, badges de jugador
 * y resolución del alcance de estadísticas (src/lib/groups.test.ts con
 * node --test). Sin base de datos ni sesión: entra data plana, sale data
 * plana. Las Server Actions de src/actions/groups.ts son solo I/O.
 *
 * Usa node:crypto (randomInt) para los códigos: runtime Node únicamente
 * (server actions y tests). NUNCA lo importe el middleware edge ni un
 * componente de cliente.
 */
import { randomInt } from 'node:crypto';

import type { GroupBadgeInfo, GroupRole, PlayerGroupBadge } from '../types/groups.ts';
import { slugify } from './games.ts';

/* ── códigos de invitación ───────────────────────────────────────────── */

/** Abecedario del código sin caracteres ambiguos: ni 0/O ni 1/I. */
const INVITE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Largo fijo del código de invitación de un grupo. */
export const INVITE_CODE_LENGTH = 8;

/**
 * Código de invitación nuevo: 8 caracteres MAYÚSCULAS sacados del
 * abecedario sin ambiguos, con azar criptográfico (crypto.randomInt).
 */
export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i += 1) {
    code += INVITE_CHARSET[randomInt(INVITE_CHARSET.length)];
  }
  return code;
}

/**
 * Normaliza lo que tipeó el usuario antes de buscarlo en la base:
 * trim + mayúsculas + sin espacios internos ('  abcd efgh ' → 'ABCDEFGH').
 */
export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/** Slug del grupo a partir del nombre (mismas reglas que los juegos). */
export function slugifyGroupName(name: string): string {
  return slugify(name);
}

/* ── reingreso por código ────────────────────────────────────────────── */

/** Qué hacer con la membresía previa (si existe) al entrar por código. */
export type RejoinDecision = 'insert' | 'reactivate' | 'already-active';

/**
 * - Sin membresía previa → 'insert' (alta nueva).
 * - Membresía con leftAt → 'reactivate' (left_at = null, role 'member').
 * - Membresía activa → 'already-active' (nada que escribir, ok con slug).
 */
export function resolveRejoinDecision(membership: { leftAt: string | null } | null): RejoinDecision {
  if (membership === null) return 'insert';
  if (membership.leftAt !== null) return 'reactivate';
  return 'already-active';
}

/* ── RBAC de membresías ──────────────────────────────────────────────── */

/** ¿Puede cambiar la configuración del grupo? Owner o admin. */
export function canManageGroup(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

/** ¿Puede regenerar el código de invitación? Owner o admin. */
export function canRegenerateInvite(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

/**
 * ¿Puede el actor sacar a ese miembro del grupo?
 * - Nunca a uno mismo (salir del grupo es leave, no remove).
 * - El owner saca a cualquiera (incl. admins).
 * - Un admin solo a members; un member no saca a nadie.
 */
export function canRemoveMember(
  actor: { role: GroupRole },
  target: { role: GroupRole; isSelf: boolean },
): boolean {
  if (target.isSelf) return false;
  if (actor.role === 'owner') return true;
  if (actor.role === 'admin') return target.role === 'member';
  return false;
}

/** Resultado de «¿puedo salir del grupo?». */
export interface LeaveGroupDecision {
  allowed: boolean;
  reason: 'ok' | 'sole-owner-with-members' | 'ok-delete-group';
}

/**
 * ¿Puede salir el jugador? Un member/admin sale siempre. El owner:
 * - único owner con otros miembros activos: NO sale (transfiere primero);
 * - único miembro activo del grupo: sale y el grupo se elimina con él;
 * - con otro owner activo: sale libre y el grupo queda con dueño.
 */
export function canLeaveGroup(
  m: { role: GroupRole },
  active: { owners: number; actives: number },
): LeaveGroupDecision {
  if (m.role !== 'owner') return { allowed: true, reason: 'ok' };
  if (active.owners === 1 && active.actives > 1) {
    return { allowed: false, reason: 'sole-owner-with-members' };
  }
  if (active.actives <= 1) return { allowed: true, reason: 'ok-delete-group' };
  return { allowed: true, reason: 'ok' };
}

/** ¿Puede eliminar el grupo entero? Solo el owner. */
export function canDeleteGroup(role: GroupRole): boolean {
  return role === 'owner';
}

/* ── badges «Juega en:» ──────────────────────────────────────────────── */

/**
 * Membresías activas de un jugador como badges para su perfil:
 * - solo las que tienen leftAt null (las viejas no se muestran);
 * - sharedWithViewer según los grupos activos de quien mira el perfil;
 * - JAMÁS incluye invite_code: no entra en el objeto de salida.
 */
export function classifyPlayerGroups(
  all: Array<GroupBadgeInfo & { groupId: string; leftAt: string | null }>,
  viewerActiveGroupIds: Set<string>,
): PlayerGroupBadge[] {
  return all
    .filter((g) => g.leftAt === null)
    .map((g) => ({
      slug: g.slug,
      name: g.name,
      icon: g.icon,
      accentColor: g.accentColor,
      groupId: g.groupId,
      sharedWithViewer: viewerActiveGroupIds.has(g.groupId),
    }));
}

/* ── alcance de estadísticas ─────────────────────────────────────────── */

/**
 * Resuelve el ?scope= de la URL contra los grupos activos del usuario:
 * - null/undefined/vacío/'all' → 'all';
 * - 'standalone' → partidas sueltas;
 * - un groupId SOLO si el usuario es miembro activo de ese grupo;
 *   cualquier otro valor (groupId ajeno, texto suelto) cae a 'all'.
 */
export function resolveStatsScope(
  raw: string | null | undefined,
  allowedGroupIds: string[],
): 'all' | 'standalone' | { groupId: string } {
  if (raw === null || raw === undefined) return 'all';
  const value = raw.trim();
  if (value === '' || value === 'all') return 'all';
  if (value === 'standalone') return 'standalone';
  return allowedGroupIds.includes(value) ? { groupId: value } : 'all';
}
