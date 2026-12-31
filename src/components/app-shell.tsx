'use client';

/**
 * Shell de la app: barra inferior fija en móvil (con botón central de
 * «registrar partida») y sidebar en escritorio. Sin encabezado: la atribución,
 * los controles de sesión y el link de GitHub viven todos en el pie de
 * página unificado que cierra cada vista.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ChartColumnBig,
  Dices,
  Gamepad2,
  History,
  Home,
  Plus,
  Users,
  Wrench,
} from 'lucide-react';

import { logoutAction } from '../actions/auth.ts';
import { cn } from '../lib/utils.ts';
import { ThemeToggle } from './theme.tsx';
import { UserMenu } from './auth/UserMenu.tsx';
import { GroupSwitcher } from './groups/GroupSwitcher.tsx';

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

const BOTTOM_NAV = [
  { href: '/', label: 'Inicio', icon: Home },
  { href: '/matches', label: 'Partidas', icon: History },
  { href: '/matches/new', label: 'Registrar', icon: Plus, center: true },
  { href: '/stats', label: 'Stats', icon: ChartColumnBig },
  { href: '/tools', label: 'Herramientas', icon: Wrench },
  { href: '/players', label: 'Jugadores', icon: Users },
] as const;

const SIDEBAR_NAV = [
  { href: '/', label: 'Inicio', icon: Home },
  { href: '/matches', label: 'Historial', icon: History },
  { href: '/matches/new', label: 'Registrar partida', icon: Plus },
  { href: '/stats', label: 'Estadísticas', icon: ChartColumnBig },
  { href: '/players', label: 'Jugadores', icon: Users },
  { href: '/groups', label: 'Grupos', icon: Users },
  { href: '/games', label: 'Juegos', icon: Gamepad2 },
  { href: '/tools', label: 'Herramientas', icon: Wrench },
] as const;

function SidebarLink({
  href,
  label,
  icon: Icon,
  active,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
        active ? 'bg-accent/12 text-accent' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
      )}
    >
      <Icon size={18} strokeWidth={2.5} />
      {label}
    </Link>
  );
}

export interface ShellSession {
  playerName: string;
  avatarUrl: string | null;
  avatarColor: string | null;
  role: 'admin' | 'member';
  profileHref: string;
  isAdmin: boolean;
}

/** Opción del selector de alcance (Todo / sueltas / grupos / gestionar). */
export interface ShellScopeOption {
  scope: string;
  label: string;
  icon: string | null;
  accentColor: string | null;
}

export function AppShell({
  session,
  scopeOptions,
  children,
}: {
  session: ShellSession;
  scopeOptions: ShellScopeOption[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeScope = searchParams.get('scope') ?? 'all';

  const handleScopeChange = (scope: string) => {
    if (scope === 'manage') {
      router.push('/groups');
      return;
    }
    // El alcance aplica a Inicio, Historial y Stats; en el resto, Inicio.
    const base = pathname === '/' || pathname === '/stats' || pathname === '/matches' ? pathname : '/';
    router.push(`${base}?scope=${scope}`);
  };

  const signOut = () => {
    void logoutAction();
  };

  return (
    <div className="min-h-dvh">
      {/* Sidebar (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-card px-4 py-5 md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2">
          <span className="grid size-9 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Dices size={20} strokeWidth={2.5} />
          </span>
          <span className="text-lg font-extrabold tracking-tight">MesaStats</span>
        </Link>
        <div className="mb-4">
          <GroupSwitcher activeScope={activeScope} options={scopeOptions} onChange={handleScopeChange} />
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {SIDEBAR_NAV.map((item) => (
            <SidebarLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={isActive(pathname, item.href)}
            />
          ))}
        </nav>
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-4">
          <UserMenu
            playerName={session.playerName}
            avatarUrl={session.avatarUrl}
            avatarColor={session.avatarColor}
            role={session.role}
            profileHref={session.profileHref}
            onSignOut={signOut}
          />
          <ThemeToggle />
        </div>
      </aside>

      {/* Contenido: sin encabezado; el pie unificado cierra la vista */}

      <div className="md:pl-60">
        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">
          {children}
          <footer className="mt-8 border-t border-border pt-5 text-center text-xs">
            {/* En móvil el pie unificado absorbe los controles que estaban en el encabezado */}
            <div className="mb-4 flex flex-wrap items-center justify-center gap-3 md:hidden">
              <GroupSwitcher activeScope={activeScope} options={scopeOptions} onChange={handleScopeChange} />
              <ThemeToggle />
              <UserMenu
                playerName={session.playerName}
                avatarUrl={session.avatarUrl}
                avatarColor={session.avatarColor}
                role={session.role}
                profileHref={session.profileHref}
                onSignOut={signOut}
              />
            </div>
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
        </main>
      </div>

      {/* Barra inferior (móvil) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="relative grid h-16 grid-cols-6">
          {BOTTOM_NAV.map((item) =>
            'center' in item && item.center ? (
              <Link
                key={item.href}
                href={item.href}
                aria-label="Registrar partida"
                className="relative flex items-start justify-center"
              >
                <span className="absolute -top-5 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground shadow-md ring-4 ring-background">
                  <Plus size={24} strokeWidth={2.5} />
                </span>
              </Link>
            ) : (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium tracking-tight transition-colors',
                  isActive(pathname, item.href) ? 'text-accent' : 'text-muted-foreground',
                )}
              >
                <item.icon size={20} strokeWidth={2.5} />
                {item.label}
              </Link>
            ),
          )}
        </div>
      </nav>
    </div>
  );
}
