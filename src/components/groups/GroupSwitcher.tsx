'use client';

/**
 * Selector de alcance de las estadísticas: todo, partidas sueltas o uno de
 * los grupos activos del usuario. Compacto (h-9) para el header móvil y el
 * sidebar de escritorio. No navega por sí mismo: al elegir avisa con
 * onChange(scope) y la página actualiza el ?scope= de la URL.
 */
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Dices, Globe, Users } from 'lucide-react';

import { cn } from '../../lib/utils.ts';
import type { GroupSwitcherProps } from '../../types/groups.ts';

type SwitcherOption = GroupSwitcherProps['options'][number];

/** Emoji del alcance o ícono de fallback (Globe/Dices/Users) según el scope. */
function ScopeGlyph({ option, size = 15 }: { option: SwitcherOption; size?: number }) {
  if (option.icon) {
    return (
      <span aria-hidden="true" className="text-sm leading-none">
        {option.icon}
      </span>
    );
  }
  const Fallback = option.scope === 'all' ? Globe : option.scope === 'standalone' ? Dices : Users;
  return <Fallback size={size} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-accent" />;
}

const TRIGGER_CLASSES =
  'flex h-9 max-w-full items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50';

export function GroupSwitcher({ activeScope, options, onChange }: GroupSwitcherProps) {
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
      // En el sidebar de escritorio puede vivir abajo: abrimos hacia arriba
      // para que el dropdown no se corte contra el borde del viewport.
      const rect = buttonRef.current?.getBoundingClientRect();
      setDropUp(rect !== undefined && rect.bottom + 300 > window.innerHeight);
    }
    setOpen(next);
  };

  // Sin opciones cargadas queda deshabilitado, con la razón a mano en el title.
  if (options.length === 0) {
    return (
      <button
        type="button"
        disabled
        title="Todavía no pertenecés a ningún grupo de juego"
        className={TRIGGER_CLASSES}
      >
        <Globe size={15} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <span className="max-w-32 truncate">Estadísticas</span>
        <ChevronDown size={14} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-muted-foreground" />
      </button>
    );
  }

  const active: SwitcherOption =
    options.find((option) => option.scope === activeScope) ?? {
      scope: activeScope,
      label: 'Estadísticas',
      icon: null,
      accentColor: null,
    };

  return (
    <div className="relative max-w-full">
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
        title="Cambiar el alcance de las estadísticas"
        className={cn(TRIGGER_CLASSES, open && 'ring-2 ring-accent/60')}
      >
        <ScopeGlyph option={active} />
        <span className="max-w-32 truncate">{active.label}</span>
        <ChevronDown
          size={14}
          strokeWidth={2.5}
          aria-hidden="true"
          className={cn('shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Alcance de las estadísticas"
          className={cn(
            'card absolute right-0 z-50 max-h-72 w-64 max-w-[calc(100vw-2rem)] overflow-y-auto p-1.5 shadow-lg',
            dropUp ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          {options.map((option) => {
            const isActive = option.scope === active.scope;
            return (
              <button
                key={option.scope}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  if (!isActive) onChange(option.scope);
                }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm transition-colors',
                  isActive ? 'bg-accent/10 font-semibold text-accent' : 'font-medium hover:bg-muted',
                )}
              >
                {option.icon ? (
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-md text-xs leading-none"
                    style={option.accentColor ? { backgroundColor: `${option.accentColor}2e` } : undefined}
                  >
                    {option.icon}
                  </span>
                ) : (
                  <ScopeGlyph option={option} size={14} />
                )}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {isActive ? <Check size={15} strokeWidth={2.5} aria-hidden="true" className="shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
