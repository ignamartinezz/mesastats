import type { ReactNode } from 'react';

import { AppShell } from '../../components/app-shell.tsx';
import { requireAuthorizedPlayer } from '../../lib/auth.ts';

/**
 * Layout del área logueada: exige usuario autenticado CON perfil vinculado
 * (sin vínculo → /onboarding, sin usuario → /login) y arma la sesión del
 * shell para el UserMenu.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await requireAuthorizedPlayer();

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
    >
      {children}
    </AppShell>
  );
}
