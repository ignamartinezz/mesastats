import type { Metadata } from 'next';

import { TMBoardTool } from '@/components/terraforming-mars/BoardTool.tsx';
import { requireAuthorizedPlayer } from '@/lib/auth.ts';
import { collectCorporations, getGames, getMatches } from '@/lib/data.ts';

export const metadata: Metadata = { title: 'Tablero TM' };

// Las corporaciones sugeridas vienen de la base en cada visita.
export const dynamic = 'force-dynamic';

export default async function TerraformingMarsToolPage() {
  // Herramienta para el grupo logueado (y con perfil vinculado).
  await requireAuthorizedPlayer();
  // Corporaciones ya cargadas en partidas TM de MesaStats (para sugerir en
  // el chip editable). Si la base no responde, el tablero funciona igual.
  let knownCorporations: string[] = [];
  try {
    const [games, matches] = await Promise.all([getGames(), getMatches()]);
    const tmGame = games.find((g) => g.slug === 'terraforming-mars');
    if (tmGame) knownCorporations = collectCorporations(matches)[tmGame.id] ?? [];
  } catch {
    knownCorporations = [];
  }

  // Ruta FUERA del grupo (app): sin shell global, el 100dvh es real en
  // landscape. La sesión la sigue exigiendo el middleware.
  return <TMBoardTool knownCorporations={knownCorporations} />;
}
