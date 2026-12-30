import type { ReactNode } from 'react';

import { AppShell } from '../../components/app-shell.tsx';
import { requireAuthorizedPlayer } from '../../lib/auth.ts';
import { getActiveGroupsForPlayer } from '../../lib/data.ts';

/**
 * Layout del área logueada: exige usuario autenticado CON perfil vinculado
 * (sin vínculo → /onboarding, sin usuario → /login), arma la sesión del
 * shell y las opciones del selector de alcance (grupos activos del usuario).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAuthorizedPlayer();
  const activeGroups = await getActiveGroupsForPlayer(session.player.id);

  const scopeOptions = [
    { scope: 'all', label: 'Todo', icon: null, accentColor: null },
    ...activeGroups.map((g) => ({
      scope: g.groupId,
      label: g.name,
      icon: g.icon,
      accentColor: g.accentColor,
    })),
    { scope: 'standalone', label: 'Partidas sueltas', icon: null, accentColor: null },
    { scope: 'manage', label: 'Gestionar grupos →', icon: null, accentColor: null },
  ];

  return (
    <AppShell
      session={{
        playerName: session.player.nickname || session.player.name,
        avatarUrl: session.player.avatar_url ?? null,
        avatarColor: session.player.avatar_color ?? null,
        role: session.player.role === 'admin' ? 'admin' : 'member',
        profileHref: `/players/${session.player.id}`,
        isAdmin: session.isAdmin,
      }}
      scopeOptions={scopeOptions}
    >
      {children}
    </AppShell>
  );
}
