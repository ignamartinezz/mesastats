/**
 * Contrato compartido del sistema de Grupos de Juego.
 *
 * Puro: tipos + payloads Zod. Lo consumen src/lib/groups.ts,
 * src/actions/groups.ts, src/lib/stats.ts, las rutas /groups/*, el selector
 * de alcance y los componentes de src/components/groups/*.
 */
import { z } from 'zod';

export type GroupRole = 'owner' | 'admin' | 'member';

/**
 * Alcance de estadísticas: 'all' (todo), 'standalone' (partidas sueltas,
 * group_id === null) o el id de un grupo del que el usuario es miembro
 * activo.
 */
export type StatsScope = 'all' | 'standalone' | (string & {});

export interface GroupBadgeInfo {
  slug: string
  name: string
  icon: string | null
  accentColor: string | null
}

/** Grupo tal como lo ve un miembro activo (listas propias y /groups/[slug]). */
export interface GroupSummary {
  id: string
  slug: string
  name: string
  icon: string | null
  accentColor: string | null
  description: string | null
  memberCount: number
  matchCount: number
  myRole: GroupRole
  /** Solo para owner/admin del grupo: jamás llega a no-managers ni al perfil. */
  inviteCode?: string
}

export interface GroupMemberDetail {
  playerId: string
  name: string
  nickname: string | null
  avatarColor: string | null
  avatarUrl: string | null
  isAccountLinked: boolean
  role: GroupRole
  joinedAt: string
}

/** Badge «Juega en:» — sin invite_code ni miembros del grupo. */
export interface PlayerGroupBadge extends GroupBadgeInfo {
  groupId: string
  sharedWithViewer: boolean
}

/* ── payloads Zod de las actions ──────────────────────────────────────── */

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Poné un nombre para el grupo').max(60, 'Máximo 60 caracteres'),
  icon: z.string().trim().min(1, 'Elegí un ícono').max(8),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido (formato #rrggbb)'),
  description: z.string().trim().max(200, 'Máximo 200 caracteres').optional(),
});

export const updateGroupSchema = createGroupSchema.partial().extend({
  groupId: z.uuid('Grupo inválido.'),
});

export const joinGroupSchema = z.object({
  code: z.string().trim().min(4, 'El código tiene que tener al menos 4 caracteres.').max(32, 'Demasiado largo.'),
});

export const addLocalPlayerSchema = z.object({
  groupId: z.uuid('Grupo inválido.'),
  name: z.string().trim().min(1, 'Poné un nombre').max(40, 'Máximo 40 caracteres'),
  nickname: z.string().trim().max(40).optional(),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color inválido (formato #rrggbb)'),
});

export const updateMemberRoleSchema = z.object({
  groupId: z.uuid('Grupo inválido.'),
  playerId: z.uuid('Jugador inválido.'),
  role: z.enum(['member', 'admin']),
});

export const transferOwnershipSchema = z.object({
  groupId: z.uuid('Grupo inválido.'),
  playerId: z.uuid('Jugador inválido.'),
});

export const removeMemberSchema = z.object({
  groupId: z.uuid('Grupo inválido.'),
  playerId: z.uuid('Jugador inválido.'),
});

export const assignMatchGroupSchema = z.object({
  matchId: z.uuid('Partida inválida.'),
  /** null = volver a «partida suelta». */
  groupId: z.uuid('Grupo inválido.').nullable(),
});

/* ── props de los componentes (src/components/groups) ─────────────────── */

export interface GroupSwitcherProps {
  /** 'all' | 'standalone' | groupId (reflejado del ?scope= de la URL). */
  activeScope: string
  options: Array<{ scope: string; label: string; icon: string | null; accentColor: string | null }>
  onChange: (scope: string) => void
}

export interface GroupCardProps {
  group: GroupSummary
  href: string
}

export interface CreateGroupModalProps {
  open: boolean
  onClose: () => void
  onCreate: (input: z.infer<typeof createGroupSchema>) => Promise<{ ok: boolean; error?: string; slug?: string }>
}

export interface JoinGroupCardProps {
  /** Vista previa del grupo (por código válido) o null si no se resolvió. */
  preview: { name: string; icon: string | null; accentColor: string | null; memberCount: number } | null
  /** Código pre-cargado desde la URL /groups/join/[code]. */
  code: string | null
  onJoin: (code: string) => Promise<{ ok: boolean; error?: string; slug?: string }>
  alreadyMember: boolean
  groupHref?: string
}

export interface GroupMembersListProps {
  members: GroupMemberDetail[]
  viewerPlayerId: string
  viewerRole: GroupRole
  onSetRole: (playerId: string, role: 'member' | 'admin') => void
  onTransferOwnership: (playerId: string) => void
  onRemoveMember: (playerId: string) => void
  onAddLocalPlayer: (input: { name: string; nickname?: string; avatarColor: string }) => void
}

export interface GroupSettingsModalProps {
  open: boolean
  onClose: () => void
  /** Con inviteCode presente: este modal solo lo abre un manager. */
  group: GroupSummary
  joinUrl: string
  onUpdate: (input: { name?: string; icon?: string; accentColor?: string; description?: string }) => Promise<{ ok: boolean; error?: string }>
  onRegenerateInvite: () => Promise<{ ok: boolean; error?: string; code?: string }>
  onLeave: () => Promise<{ ok: boolean; error?: string; redirectTo?: string }>
  onDelete: () => Promise<{ ok: boolean; error?: string; redirectTo?: string }>
  /** true si es el único owner con otros miembros: flujo guiado de salida. */
  viewerIsSoleOwner: boolean
}

export interface PlayerGroupsBadgesProps {
  groups: PlayerGroupBadge[]
}

/*
 * Contrato de los módulos — firmas exactas:
 *
 * src/lib/groups.ts (PURO, con node:crypto; server/tests, NO cliente):
 *   generateInviteCode(): string — 8 caracteres MAYÚSCULAS sin ambiguos
 *     (sin 0/O/1/I) del abecedario 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'.
 *   normalizeInviteCode(raw: string): string — trim + uppercase + sin espacios internos.
 *   slugifyGroupName(name: string): string — como slugify de games.ts.
 *   resolveRejoinDecision(membership: { leftAt: string | null } | null):
 *     'insert' | 'reactivate' | 'already-active'
 *   canManageGroup(role: GroupRole): boolean — owner | admin.
 *   canRegenerateInvite(role: GroupRole): boolean — owner | admin.
 *   canRemoveMember(actor: { role: GroupRole }, target: { role: GroupRole; isSelf: boolean }): boolean
 *     — nunca a uno mismo (eso es leave); owner saca a cualquiera (incl. admins);
 *       admin solo a members.
 *   canLeaveGroup(m: { role: GroupRole }, active: { owners: number; actives: number }):
 *     { allowed: boolean; reason: 'ok' | 'sole-owner-with-members' | 'ok-delete-group' }
 *     — member sale siempre; owner con otros activos y owners === 1 NO sale
 *       (transfiere primero); owner único miembro activo sale y el grupo se elimina.
 *   canDeleteGroup(role: GroupRole): boolean — owner.
 *   classifyPlayerGroups(
 *     all: Array<GroupBadgeInfo & { groupId: string; leftAt: string | null }>,
 *     viewerActiveGroupIds: Set<string>,
 *   ): PlayerGroupBadge[] — solo membresías activas (leftAt null);
 *     sharedWithViewer según el set; JAMÁS incluye invite_code.
 *   resolveStatsScope(raw: string | null | undefined, allowedGroupIds: string[]):
 *     'all' | 'standalone' | { groupId: string } — groupId solo si ∈ allowed
 *     (grupos activos del usuario); si no, 'all'.
 *
 * src/lib/stats.ts (extensión SIN romper la API actual):
 *   HistoryMatch gana `groupId?: string | null` (opcional, retrocompatible).
 *   applyStatsScope(matches: HistoryMatch[], scope: 'all' | 'standalone' | { groupId: string }): HistoryMatch[]
 *     — all: tal cual; standalone: groupId == null; grupo: groupId === scope.groupId.
 *       Las partidas de ex-miembros SIGUEN contando: se filtra por
 *       matches.group_id, no por membresía vigente.
 *
 * src/actions/groups.ts ('use server', zod, requireAuthorizedPlayer() siempre):
 *   createGroupAction(input: z.infer<typeof createGroupSchema>):
 *     ActionResultWithData<{ slug: string }> — grupo + memberships[owner];
 *     slug único (reintenta -2/-3…); invite_code = generateInviteCode() único.
 *   joinGroupByCodeAction(code: string): ActionResultWithData<{ slug: string }>
 *     — normalize + rate limit (5 fallas / 15 min por player, lib/invite.ts);
 *       resolveRejoinDecision: insert / reactivar (left_at = null, role 'member').
 *   leaveGroupAction(groupId: string): ActionResult
 *     — canLeaveGroup; si era el último activo: DELETE del grupo (cascade).
 *   updateGroupAction(input: z.infer<typeof updateGroupSchema>): ActionResult — canManageGroup.
 *   regenerateInviteCodeAction(groupId: string): ActionResultWithData<{ code: string }> — canRegenerateInvite.
 *   addLocalPlayerToGroupAction(input: z.infer<typeof addLocalPlayerSchema>):
 *     ActionResultWithData<{ playerId: string }> — canManageGroup; jugador local
 *     (auth_user_id null) + INSERT member 'member'.
 *   updateMemberRoleAction(input: z.infer<typeof updateMemberRoleSchema>): ActionResult
 *     — canManageGroup + canRemoveMember(actor, target, isSelf false) como techo.
 *   transferOwnershipAction(input: z.infer<typeof transferOwnershipSchema>): ActionResult
 *     — SOLO owner; target activo; el transferidor queda 'admin'.
 *   removeMemberFromGroupAction(input: z.infer<typeof removeMemberSchema>): ActionResult
 *     — canRemoveMember; soft-leave: left_at = now().
 *   deleteGroupAction(groupId: string): ActionResult — canDeleteGroup;
 *     matches.group_id queda NULL (FK ON DELETE SET NULL).
 *   assignMatchGroupAction(input: z.infer<typeof assignMatchGroupSchema>): ActionResult
 *     — author de la partida (recorded_by) o admin global; groupId ∈ grupos
 *       activos del usuario (o null para volver a suelta).
 */
