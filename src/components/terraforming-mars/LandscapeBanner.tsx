'use client';

/** Aviso discreto para girar el celular: visible solo en vertical (portrait). */
import { X } from 'lucide-react';

import type { LandscapeBannerProps } from '../../types/terraforming-mars.ts';

export function LandscapeBanner({ onDismiss }: LandscapeBannerProps) {
  return (
    <div className="hidden portrait:block">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-accent/10 px-3 py-1.5">
        <p className="min-w-0 text-xs font-semibold text-foreground">
          Girá el celular: el tablero rinde en horizontal.
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="grid size-10 shrink-0 select-none touch-manipulation place-items-center rounded-lg text-muted-foreground transition-colors active:bg-muted"
        >
          <X size={16} strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
