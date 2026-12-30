'use client';

/**
 * Card de un grupo en «Mis grupos»: ícono con acento, nombre, descripción
 * truncada, conteos de miembros y partidas, y el rol del usuario. Toda la
 * card es un Link a la página del grupo.
 */
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Crown, Dices, ShieldCheck, Users } from 'lucide-react';

import type { GroupCardProps, GroupRole } from '../../types/groups.ts';
import { Badge } from '../ui.tsx';

/** Badge del rol: dueño en acento con corona, admin con escudo, miembro neutro. */
function RoleBadge({ role }: { role: GroupRole }) {
  if (role === 'owner') {
    return (
      <Badge tone="accent">
        <Crown size={11} strokeWidth={2.5} /> Dueño
      </Badge>
    );
  }
  if (role === 'admin') {
    return (
      <Badge tone="neutral">
        <ShieldCheck size={11} strokeWidth={2.5} /> Admin
      </Badge>
    );
  }
  return <Badge tone="neutral">Miembro</Badge>;
}

export function GroupCard({ group, href }: GroupCardProps) {
  const accent = group.accentColor ?? '#f5b642';
  return (
    <Link
      href={href}
      className="card block p-4 transition-colors hover:border-[color:var(--group-accent)] hover:bg-muted/30"
      style={{ '--group-accent': accent } as CSSProperties}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl leading-none"
          style={{ backgroundColor: `${accent}33` }}
        >
          {group.icon ?? '🎲'}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 truncate font-bold leading-tight">{group.name}</p>
            <div className="shrink-0 pt-0.5">
              <RoleBadge role={group.myRole} />
            </div>
          </div>
          {group.description ? (
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground">{group.description}</p>
          ) : null}
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users size={13} strokeWidth={2.5} aria-hidden="true" />
              {group.memberCount} {group.memberCount === 1 ? 'miembro' : 'miembros'}
            </span>
            <span className="inline-flex items-center gap-1">
              <Dices size={13} strokeWidth={2.5} aria-hidden="true" />
              {group.matchCount} {group.matchCount === 1 ? 'partida' : 'partidas'}
            </span>
          </p>
        </div>
      </div>
    </Link>
  );
}
