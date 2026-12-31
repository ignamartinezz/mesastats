import type { Metadata } from 'next';

import { LoginPanel } from '../../components/auth/LoginPanel.tsx';
import VoxelDiceLogo from '../../components/auth/VoxelDiceLogo.tsx';
import { sanitizeRedirectPath } from '../../lib/security.ts';

export const metadata: Metadata = { title: 'Ingresar' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const nextPath = sanitizeRedirectPath(sp.next ?? null);
  const initialError = typeof sp.error === 'string' && sp.error !== '' ? sp.error : null;

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <VoxelDiceLogo className="mx-auto mb-2" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">MesaStats</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Entrá con tu cuenta y seguí las mesas del grupo en vivo.
          </p>
        </div>
        <LoginPanel nextPath={nextPath} initialError={initialError} />
        <p className="mt-8 text-center text-xs leading-relaxed text-muted-foreground">
          MesaStats sigue siendo privado: después del ingreso, hace falta el
          código de invitación del grupo para vincular tu perfil.
        </p>
        <footer className="mt-6 border-t border-border pt-5 text-center text-xs">
          <p className="font-medium text-muted-foreground">
            Aplicación hecha por Ignacio Martinez · 2026
          </p>
          <a
            href="https://github.com/ignamartinezz"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block text-muted-foreground underline decoration-dotted underline-offset-4 transition-colors hover:text-foreground"
          >
            github.com/ignamartinezz
          </a>
        </footer>
      </div>
    </main>
  );
}
