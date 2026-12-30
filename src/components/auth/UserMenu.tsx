'use client';

/**
 * Menú de usuario del header móvil y del sidebar de escritorio: botón
 * compacto (size-9) con el avatar que abre un dropdown local con el rol,
 * el acceso al perfil y el cierre de sesión (todo por props).
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { LogOut, ShieldCheck, Users } from 'lucide-react';

import { cn } from '../../lib/utils.ts';
import type { UserMenuProps } from '../../types/auth.ts';
import { PlayerAvatar } from '../player-avatar.tsx';
import { Badge } from '../ui.tsx';

export function UserMenu({ playerName, avatarUrl, avatarColor, role, profileHref, onSignOut }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Esc cierra el menú (el setState vive en el handler, nunca en el efecto).
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const toggleMenu = () => {
    const next = !open;
    if (next) {
      // En el sidebar de escritorio el botón vive abajo: abrimos hacia arriba
      // para que el dropdown no se corte contra el borde del viewport.
      const rect = buttonRef.current?.getBoundingClientRect();
      setDropUp(rect !== undefined && rect.bottom + 280 > window.innerHeight);
    }
    setOpen(next);
  };

  return (
    <div className="relative">
      {/* Overlay invisible: tocar afuera cierra el menú. */}
      {open ? (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 cursor-default"
        />
      ) : null}

      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Menú de ${playerName}`}
        className={cn(
          'grid size-9 place-items-center rounded-full transition-transform active:scale-95',
          open && 'ring-2 ring-accent/60',
        )}
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="size-9 rounded-full object-cover ring-1 ring-border" />
        ) : (
          <PlayerAvatar name={playerName} color={avatarColor} />
        )}
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            'card absolute right-0 z-50 w-60 p-1.5 shadow-lg',
            dropUp ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold leading-snug">{playerName}</p>
            <div className="mt-1">
              {role === 'admin' ? (
                <Badge tone="accent">
                  <ShieldCheck size={11} strokeWidth={2.5} /> Admin
                </Badge>
              ) : (
                <Badge>Miembro</Badge>
              )}
            </div>
          </div>
          <div className="my-1 h-px bg-border" />
          <Link
            role="menuitem"
            href={profileHref}
            onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-muted"
          >
            <Users size={16} strokeWidth={2.5} className="text-muted-foreground" />
            Mi perfil
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-danger transition-colors hover:bg-danger/10"
          >
            <LogOut size={16} strokeWidth={2.5} />
            Cerrar sesión
          </button>
        </div>
      ) : null}
    </div>
  );
}
