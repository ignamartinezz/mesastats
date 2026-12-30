/**
 * Reglas de seguridad PURAS: sin I/O, sin node:crypto, sin localStorage.
 * El middleware (edge runtime) las importa, así que este módulo tiene que
 * correr en cualquier runtime de JavaScript. Todo lo que se pueda decidir
 * sin base de datos ni sesión vive acá y se testea en security.test.ts.
 */
import type { PlayerRole } from '../types/auth.ts';

/**
 * Valida el destino (?next=) de un redirect posterior al login/callback.
 *
 * Devuelve la ruta solo si es interna y relativa ('/stats',
 * '/matches/new?game=catan'); cualquier otra cosa devuelve null:
 * - sin '/' inicial ('stats', 'javascript:alert(1)', 'data:text/html,…'):
 *   con el '/' inicial garantizado ya no puede haber esquema, porque estos
 *   exigen ':' antes del primer '/';
 * - '//' o '/\': el navegador los resuelve como protocolo-relativos contra
 *   OTRO host ('/\\evil.com' → '//evil.com'), el clásico open redirect;
 * - vacía, solo espacios, nullish o con caracteres de control (evita
 * inyección de headers si la ruta termina en un Location).
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const path = raw.trim();
  if (path.length === 0) return null;
  if (!path.startsWith('/')) return null;
  if (path.startsWith('//') || path.startsWith('/\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  return path;
}

/**
 * ¿Puede el actor editar la partida? El autor (quien la registró) o un admin.
 * Una partida sin autor registrado solo la toca un admin.
 */
export function canEditMatch(
  actor: { playerId: string; role: PlayerRole },
  match: { recordedByPlayerId: string | null },
): boolean {
  if (actor.role === 'admin') return true;
  return match.recordedByPlayerId !== null && match.recordedByPlayerId === actor.playerId;
}

/** Borrar partidas es potestad exclusiva de los admins. */
export function canDeleteMatch(actor: { role: PlayerRole }): boolean {
  return actor.role === 'admin';
}

/**
 * ¿Se puede reclamar el perfil como propio en el onboarding?
 *
 * Requisitos: perfil libre (sin auth_user_id), activo y con rol 'member'.
 * Un admin puede reclamar cualquier perfil sin cuenta (p. ej. uno con rol
 * 'admin' que quedó huérfano); los perfiles ocupados o inactivos no se
 * reclaman nunca.
 */
export function canClaimPlayer(
  target: { authUserId: string | null; isActive: boolean; role: string },
  claimerIsAdmin: boolean,
): boolean {
  if (target.authUserId !== null) return false;
  if (!target.isActive) return false;
  if (claimerIsAdmin) return true;
  return target.role === 'member';
}

/**
 * ¿Se puede degradar o desvincular a este target?
 *
 * Invariante del grupo: nunca puede quedar un grupo sin admin activo.
 * - El propio actor jamás se degrada ni se desvincula a sí mismo (se
 *   lockearía fuera de la administración si algo sale mal con los demás).
 * - Un target con rol 'admin' solo si hay MÁS de un admin activo.
 * - Un target que no es admin no amenaza el quórum, así que se permite
 *   (la desvinculación de un miembro es una operación válida).
 */
export function canDemoteAdmin(
  target: { id: string; role: string },
  actorId: string,
  activeAdminCount: number,
): boolean {
  if (target.id === actorId) return false;
  if (target.role !== 'admin') return true;
  return activeAdminCount > 1;
}
