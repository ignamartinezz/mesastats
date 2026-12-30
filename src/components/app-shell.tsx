'use client';

/**
 * Shell de la app: barra inferior fija en móvil (con botón central de
 * «registrar partida») y sidebar en escritorio.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ChartColumnBig,
  Dices,
  Gamepad2,
  History,
  Home,
  LogOut,
  Plus,
  Sprout,
  Users,
} from 'lucide-react';

import { logoutAction } from '../actions/auth.ts';
import { cn } from '../lib/utils.ts';
import { SiteFooter, SiteHeader } from './site-attribution.tsx';
import { ThemeToggle } from './theme.tsx';

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

const BOTTOM_NAV = [
  { href: '/', label: 'Inicio', icon: Home },
  { href: '/matches', label: 'Partidas', icon: History },
  { href: '/matches/new', label: 'Registrar', icon: Plus, center: true },
  { href: '/stats', label: 'Stats', icon: ChartColumnBig },
  { href: '/tools/terraforming-mars', label: 'Tablero', icon: Sprout },
  { href: '/players', label: 'Jugadores', icon: Users },
] as const;

const SIDEBAR_NAV = [
  { href: '/', label: 'Inicio', icon: Home },
  { href: '/matches', label: 'Historial', icon: History },
  { href: '/matches/new', label: 'Registrar partida', icon: Plus },
  { href: '/stats', label: 'Estadísticas', icon: ChartColumnBig },
  { href: '/players', label: 'Jugadores', icon: Users },
  { href: '/games', label: 'Juegos', icon: Gamepad2 },
  { href: '/tools/terraforming-mars', label: 'Tablero TM', icon: Sprout },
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

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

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
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <ThemeToggle />
          <form action={logoutAction}>
            <button type="submit" className="btn btn-ghost btn-sm">
              <LogOut size={14} strokeWidth={2.5} /> Salir
            </button>
          </form>
        </div>
      </aside>

      {/* Header (móvil) */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Dices size={18} strokeWidth={2.5} />
          </span>
          <span className="text-base font-extrabold tracking-tight">MesaStats</span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label="Cerrar sesión"
              className="grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut size={18} strokeWidth={2.5} />
            </button>
          </form>
        </div>
      </header>

      <div className="md:pl-60">
        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">
          <SiteHeader />
          {children}
          <SiteFooter />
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
                  'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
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
