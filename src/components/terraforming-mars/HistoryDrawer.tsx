'use client';

/** Drawer lateral derecho con el historial de movimientos de la mesa. */
import { useEffect } from 'react';
import { X } from 'lucide-react';

import type { HistoryDrawerProps, TMHistoryEntry } from '../../types/terraforming-mars.ts';

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function HistoryDrawer({ open, onClose, entries }: HistoryDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Historial de movimientos"
        className="absolute inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col border-l border-border bg-card shadow-lg"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
          <h2 className="text-sm font-bold text-foreground">Historial</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            className="grid size-10 select-none touch-manipulation place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X size={18} strokeWidth={2.5} />
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Todavía no hay movimientos.</p>
        ) : (
          <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-2">
            {entries.map((entry: TMHistoryEntry) => (
              <li
                key={entry.id}
                className="rounded-lg px-2 py-1.5 transition-colors hover:bg-muted"
              >
                <span className="mr-2 text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {formatShortTime(entry.at)}
                </span>
                <span className="text-sm font-bold text-foreground">{entry.label}</span>
                {entry.boardName ? (
                  <span className="ml-1 text-[11px] text-muted-foreground">· {entry.boardName}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
