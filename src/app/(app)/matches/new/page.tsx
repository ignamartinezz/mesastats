import type { Metadata } from 'next';
import Link from 'next/link';
import { Gamepad2 } from 'lucide-react';

import { MatchForm, type MatchFormPrefill } from '@/components/match-form.tsx';
import { EmptyState, PageHeader } from '@/components/ui.tsx';
import { collectCorporations, getGames, getMatches, getPlayers } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Registrar partida' };

export default async function NewMatchPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string; generations?: string; corporation?: string; corporations?: string }>;
}) {
  const sp = await searchParams;
  const [games, players, matches] = await Promise.all([getGames(), getPlayers(), getMatches()]);
  const corporations = collectCorporations(matches);

  // Precarga desde el Tablero TM:
  // /matches/new?game=terraforming-mars&generations=5&corporation=Teractor
  // (con varios tableros: &corporations=Teractor,Ecoline,…)
  const prefill: MatchFormPrefill = {};
  if (sp.game) {
    const game = games.find((g) => g.slug === sp.game);
    if (game) prefill.gameId = game.id;
  }
  const generations = Number(sp.generations);
  if (Number.isFinite(generations) && generations >= 1) {
    prefill.generations = Math.min(60, Math.round(generations));
  }
  const corporationsParam = sp.corporations ?? sp.corporation ?? '';
  const suggestedCorporations = corporationsParam
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (suggestedCorporations.length > 0) prefill.corporations = suggestedCorporations;

  return (
    <div>
      <PageHeader title="Registrar partida" subtitle="Cuatro pasos rápidos y la mesa queda en el historial." />
      {games.length === 0 ? (
        <EmptyState
          icon={Gamepad2}
          title="Todavía no hay juegos cargados"
          description="Creá el primer juego (nombre, ícono y cómo se gana) para poder registrar partidas."
          action={
            <Link href="/games" className="btn btn-primary">
              Ir a Juegos
            </Link>
          }
        />
      ) : (
        <MatchForm
          games={games}
          players={players}
          corporations={corporations}
          prefill={Object.keys(prefill).length > 0 ? prefill : undefined}
        />
      )}
    </div>
  );
}
