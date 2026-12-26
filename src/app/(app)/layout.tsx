import type { ReactNode } from 'react';

import { AppShell } from '../../components/app-shell.tsx';
import { requireSession } from '../../lib/auth.ts';

/**
 * Layout del área logueada: verifica la sesión server-side (además del
 * middleware) y envuelve todo con el shell de navegación.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireSession();
  return <AppShell>{children}</AppShell>;
}
