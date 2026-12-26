'use client';

/**
 * Tema claro/oscuro sin scripts inline (CSP intacta): estado en módulo,
 * lectura con useSyncExternalStore, y un único efecto de DOM puro que
 * aplica la clase en <html>. El modo oscuro es el default.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';

const THEME_KEY = 'mesastats-theme';
const listeners = new Set<() => void>();
let cached: Theme | null = null;

function readStored(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    /* storage bloqueado (modo privado): queda el default en memoria */
  }
  return 'dark';
}

function currentTheme(): Theme {
  if (cached === null) cached = readStored();
  return cached;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setTheme(next: Theme): void {
  cached = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    /* sin storage: el toggle igual funciona durante la sesión */
  }
  document.documentElement.classList.toggle('dark', next === 'dark');
  for (const listener of listeners) listener();
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Efecto de DOM puro: aplica el tema guardado apenas monta (sin setState).
  useEffect(() => {
    document.documentElement.classList.toggle('dark', currentTheme() === 'dark');
  }, []);
  return children;
}

export function useTheme(): { theme: Theme; toggle: () => void } {
  const theme = useSyncExternalStore<Theme>(
    subscribe,
    currentTheme,
    () => 'dark',
  );
  return { theme, toggle: () => setTheme(currentTheme() === 'dark' ? 'light' : 'dark') };
}

/** Botón con ambos íconos y visibilidad por CSS: sin estado ni hidratación. */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Cambiar entre modo claro y oscuro"
      className={`grid size-9 place-items-center rounded-xl border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${className}`}
    >
      <Sun className="hidden dark:block" size={18} strokeWidth={2.5} />
      <Moon className="dark:hidden" size={18} strokeWidth={2.5} />
    </button>
  );
}
