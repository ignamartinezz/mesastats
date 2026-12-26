'use client';

/** Filtros del historial por juego (slug) y por jugador (id), vía query params. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Filter } from 'lucide-react';

import type { Game, Player } from '../types/database.ts';
import { cn } from '../lib/utils.ts';

export function MatchFilters({ games, players }: { games: Game[]; players: Player[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const game = params.get('game') ?? '';
  const player = params.get('player') ?? '';

  const update = (key: 'game' | 'player', value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    const query = next.toString();
    startTransition(() => {
      router.replace(query ? `/matches?${query}` : '/matches', { scroll: false });
    });
  };

  return (
    <div className={cn('card mb-4 flex flex-wrap items-center gap-3 p-3', pending && 'opacity-60')}>
      <Filter size={16} strokeWidth={2.5} className="shrink-0 text-muted-foreground" />
      <select
        aria-label="Filtrar por juego"
        className="input min-w-44 flex-1 py-2"
        value={game}
        onChange={(event) => update('game', event.target.value)}
      >
        <option value="">Todos los juegos</option>
        {games.map((g) => (
          <option key={g.id} value={g.slug}>
            {g.icon ?? '🎲'} {g.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Filtrar por jugador"
        className="input min-w-44 flex-1 py-2"
        value={player}
        onChange={(event) => update('player', event.target.value)}
      >
        <option value="">Todos los jugadores</option>
        {players.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nickname || p.name}
          </option>
        ))}
      </select>
    </div>
  );
}
