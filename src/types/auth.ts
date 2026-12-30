/**
 * Contrato compartido del sistema de autenticación individual (Supabase Auth
 * + Google OAuth) y del onboarding con código de invitación.
 *
 * Puro: solo tipos. Lo consumen src/lib/auth.ts, src/lib/security.ts,
 * src/lib/invite.ts, src/actions/auth.ts, src/app/auth/callback/route.ts y
 * los componentes de src/components/auth/*.
 */
import type { Player } from './database.ts';

export type PlayerRole = 'admin' | 'member';

/** Usuario autenticado vía Supabase Auth (Google o email/contraseña). */
export interface AuthUser {
  /** auth.users.id (UUID de Supabase Auth). */
  id: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  avatarUrl: string | null;
}

/** Contexto de sesión resuelto en el servidor tras validar el JWT real. */
export interface SessionContext {
  user: AuthUser;
  /** null => autenticado sin perfil vinculado: falta /onboarding. */
  player: Player | null;
  /** role === 'admin' del player, o email verificado === ADMIN_EMAIL. */
  isAdmin: boolean;
}

export interface LinkPlayerPayload {
  inviteCode: string;
  mode: 'link' | 'create';
  /** Solo en mode 'link': id del jugador local a reclamar. */
  playerId?: string;
  /** Solo en mode 'create'. */
  name?: string;
  nickname?: string;
  avatar_color?: string;
}

export type OnboardingResult = { ok: true; playerId: string } | { ok: false; error: string };

/** Jugador local candidato a ser reclamado en /onboarding. */
export interface ClaimablePlayer {
  id: string;
  name: string;
  nickname: string | null;
  avatar_color: string | null;
}

/* ── props de los componentes (src/components/auth) ──────────────────── */

export interface LoginCardProps {
  /** Ruta interna ya sanitizada a la que volver tras el login. */
  nextPath: string | null;
  /** Ej.: 'auth_failed' desde /auth/callback → mensaje claro. */
  initialError?: string | null;
  /** Dispara Google OAuth (PKCE) — lo cablea la página. */
  onGoogleSignIn: (next: string | null) => Promise<void>;
  /** Login/registro por email: lo cablea la página (cliente Supabase). */
  onEmailSubmit: (input: { email: string; password: string; isSignUp: boolean }) => Promise<{ ok: boolean; error?: string }>;
}

export interface OnboardingFlowProps {
  claimable: ClaimablePlayer[];
  /** false cuando el email verificado coincide con ADMIN_EMAIL. */
  needsInviteCode: boolean;
  defaultName: string | null;
  defaultEmail: string | null;
  defaultAvatarUrl: string | null;
  /** Acción del servidor que valida el código y vincula/crea el perfil. */
  onSubmit: (payload: LinkPlayerPayload) => Promise<OnboardingResult>;
}

export interface UserMenuProps {
  playerName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
  role: PlayerRole;
  profileHref: string;
  onSignOut: () => void;
}

export interface PlayerLinkBadgeProps {
  authUserId: string | null;
  linkedEmail: string | null;
  playerRole: string;
  viewerIsAdmin: boolean;
  /** true para el último admin activo (controles de rol/desvinculado off). */
  protectedAdmin: boolean;
  onUnlink: (playerId: string) => void;
  onSetRole: (playerId: string, role: PlayerRole) => void;
}

/*
 * Contrato de los módulos — firmas exactas:
 *
 * src/lib/supabase/server.ts (solo servidor):
 *   createSupabaseServerClient(): SupabaseClient tipado con cookies de
 *   @supabase/ssr (getAll/setAll con await cookies() de next/headers).
 *   Autenticación SIEMPRE con supabase.auth.getUser() (nunca getSession()).
 *
 * src/lib/supabase/client.ts ('use client'):
 *   createSupabaseBrowserClient(): createBrowserClient de @supabase/ssr con
 *   NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.
 *
 * src/lib/auth.ts (solo servidor, sobre el cliente SSR):
 *   getSession(): Promise<SessionContext | null>   — con cache() de React
 *     (getUser() + resolución del player por auth_user_id vía cliente admin;
 *      isAdmin = player.role === 'admin' || email verificado === ADMIN_EMAIL).
 *   requireAuthenticatedUser(): Promise<SessionContext>  — redirect('/login') sin usuario.
 *   requireAuthorizedPlayer(): Promise<SessionContext & { player: Player }> — redirect('/onboarding') sin vínculo.
 *   requireAdmin(): Promise<SessionContext & { player: Player }> — redirect('/') sin admin.
 *   ADMIN_EMAIL (case-insensitive sobre email verificado) ⇒ isAdmin true y
 *   rol 'admin' al vincular/crear perfil, sin código de invitación.
 *
 * src/lib/security.ts (PURO, edge-safe: sin node:crypto, sin localStorage,
 *   importable desde el middleware):
 *   sanitizeRedirectPath(raw: string | null | undefined): string | null
 *     — acepta rutas internas relativas ('/stats', '/matches/new?game=catan');
 *       rechaza '//…', '/\\…', 'http:', 'javascript:', cadenas sin '/' inicial.
 *   canEditMatch(actor: { playerId: string; role: PlayerRole }, match: { recordedByPlayerId: string | null }): boolean
 *     — author o admin.
 *   canDeleteMatch(actor: { role: PlayerRole }): boolean — solo admin.
 *   canClaimPlayer(target: { authUserId: string | null; isActive: boolean; role: string }, claimerIsAdmin: boolean): boolean
 *     — solo perfiles sin cuenta, activos, role 'member' (admins pueden reclamar cualquiera sin cuenta).
 *   canDemoteAdmin(target: { id: string; role: string }, actorId: string, activeAdminCount: number): boolean
 *     — el último admin activo jamás se degrada ni se desvincula a sí mismo.
 *
 * src/lib/invite.ts (solo runtime Node: server actions y tests):
 *   verifyInviteCode(submitted: string, expected: string): boolean
 *     — trim + comparación en tiempo constante (crypto.timingSafeEqual sobre
 *       digeridos sha256); códigos vacíos ⇒ false.
 *   Rate limiter en memoria por clave (userId o IP), 5 fallas / 15 min:
 *   checkInviteAttempts(key: string): { allowed: boolean; retryAfterSeconds: number }
 *   registerInviteFailure(key: string): void
 *
 * src/app/auth/callback/route.ts (runtime nodejs):
 *   GET: exchangeCodeForSession → getUser(); sin usuario → '/login?error=auth_failed';
 *   con usuario: si ya está vinculado, completa avatar_url/linked_email si
 *   faltan y redirige a next sanitizado (o '/'); si no → '/onboarding'.
 *
 * src/actions/auth.ts (Server Actions, Zod, con la sesión del SSR client):
 *   logoutAction(): Promise<void>   — signOut + redirect('/login').
 *   linkPlayerAction(input: LinkPlayerPayload): Promise<OnboardingResult>
 *     — requireAuthenticatedUser; rate-limit + verifyInviteCode salvo
 *       ADMIN_EMAIL; UPDATE atómico
 *       `UPDATE players SET auth_user_id WHERE id = $1 AND auth_user_id IS NULL`
 *       (verificar la fila afectada); crear perfil nuevo en mode 'create';
 *       setear avatar_url/linked_email del AuthUser.
 *   unlinkPlayerAction(playerId: string): ActionResult — requireAdmin, respeta
 *     canDemoteAdmin.
 *   setPlayerRoleAction(playerId: string, role: PlayerRole): ActionResult —
 *     requireAdmin, respeta canDemoteAdmin.
 */
