'use client';

/**
 * Chips «Juega en:» para el perfil de un jugador: cada grupo activo con su
 * emoji y color de acento. Los grupos compartidos con quien mira linkean a
 * la página del grupo; el resto queda como chip neutro («Otro grupo»).
 * Sin grupos → no se renderiza nada.
 */
import Link from 'next/link';

import type { PlayerGroupsBadgesProps } from '../../types/groups.ts';

export function PlayerGroupsBadges({ groups }: PlayerGroupsBadgesProps) {
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-semibold text-muted-foreground">Juega en:</span>
      {groups.map((group) => {
        const accent = group.accentColor ?? '#64748b';
        if (group.sharedWithViewer) {
          return (
            <Link
              key={group.groupId}
              href={`/groups/${group.slug}`}
              title={`Ver ${group.name}`}
              className="inline-flex min-w-0 max-w-48 items-center gap-1 overflow-hidden rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-80"
              style={{ borderColor: `${accent}66`, backgroundColor: `${accent}1a`, color: accent }}
            >
              <span aria-hidden="true" className="leading-none">
                {group.icon ?? '🎲'}
              </span>
              <span className="truncate">{group.name}</span>
            </Link>
          );
        }
        return (
          <span
            key={group.groupId}
            title="Otro grupo"
            className="inline-flex min-w-0 max-w-48 cursor-default items-center gap-1 overflow-hidden rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground"
          >
            <span aria-hidden="true" className="leading-none">
              {group.icon ?? '🎲'}
            </span>
            <span className="truncate">{group.name}</span>
          </span>
        );
      })}
    </div>
  );
}
