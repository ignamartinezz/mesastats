'use client';

/**
 * Ensamblado del Tablero de Terraforming Mars: conecta el hook de estado
 * (useTerraformingMars) con los componentes de presentación. Esta es la
 * ÚNICA pieza que conoce la lógica; los componentes siguen siendo tontos.
 */
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';

import { HistoryDrawer } from './HistoryDrawer.tsx';
import { LandscapeBanner } from './LandscapeBanner.tsx';
import { NextGenerationModal } from './NextGenerationModal.tsx';
import { PlayerSetupModal } from './PlayerSetupModal.tsx';
import { ResourceCard } from './ResourceCard.tsx';
import { TopBar } from './TopBar.tsx';
import { useTerraformingMars } from '../../hooks/useTerraformingMars.ts';
import { previewNextGeneration } from '../../lib/terraforming-mars.ts';
import { formatNumber } from '../../lib/utils.ts';
import {
  TM_LIMITS,
  TM_MIN_PRODUCTION,
  TM_RESOURCE_META,
  type TMResourceKey,
} from '../../types/terraforming-mars.ts';
import { ConfirmDialog } from '../modal.tsx';

/** Sugerencias fijas de corporaciones clásicas de TM (base). */
const CLASSIC_CORPORATIONS = [
  'Ecoline',
  'Helion',
  'Mining Guild',
  'Teractor',
  'CrediCor',
  'Interplanetary Cinematics',
  'Inventrix',
  'Thorgate',
  'Phobolog',
  'Saturn Systems',
  'Stormcraft',
  'Arklight',
  'Recyclon',
  'Aridor',
  'Terralabs',
];

export function TMBoardTool({ knownCorporations }: { knownCorporations: string[] }) {
  const router = useRouter();
  const tm = useTerraformingMars();
  const { state, activePlayer, dispatch } = tm;

  const [genOpen, setGenOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const multiple = state.players.length > 1;
  const scope: 'all' | 'active' = multiple && state.applyGenerationToAll ? 'all' : 'active';

  const preview = useMemo(() => previewNextGeneration(state, scope), [state, scope]);

  /** URL de «Finalizar y registrar partida» con todo precargado. */
  const finishUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set('game', 'terraforming-mars');
    params.set('generations', String(state.generacion));
    if (multiple) {
      params.set('players', String(state.players.length));
      params.set('corporations', state.players.map((p) => p.corporation ?? '').join(','));
    } else if (activePlayer.corporation) {
      params.set('corporation', activePlayer.corporation);
    }
    return `/matches/new?${params.toString()}`;
  }, [state.generacion, state.players, multiple, activePlayer.corporation]);

  const counters = (resource: TMResourceKey) => activePlayer.resources[resource];
  const vt = (delta: number) =>
    dispatch({ type: 'set-vt', playerId: activePlayer.id, value: Math.max(0, activePlayer.vt + delta) });
  const cycleOption = (option: 'steelValue' | 'titaniumValue' | 'plantCost', values: number[], current: number) => {
    const index = values.indexOf(current);
    const next = values[(index + 1) % values.length] ?? values[0] ?? current;
    dispatch({ type: 'set-resource-option', playerId: activePlayer.id, option, value: next });
  };

  const corporationSuggestions = [...new Set([...knownCorporations, ...CLASSIC_CORPORATIONS])];

  const chipClass =
    'touch-manipulation select-none rounded-full bg-muted px-2 py-1 text-[11px] font-semibold text-muted-foreground';

  const extras: Record<TMResourceKey, React.ReactNode> = {
    mc: (
      <p className="text-[11px] leading-snug text-muted-foreground">
        (+VT + Prod. = +{formatNumber(Math.max(0, activePlayer.vt + counters('mc').production))} M€)
      </p>
    ),
    steel: (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={chipClass}
          onClick={() => cycleOption('steelValue', [2, 3, 4], activePlayer.steelValue)}
        >
          Acero = {activePlayer.steelValue} M€ c/u
        </button>
        <span className="text-[11px] text-muted-foreground">
          equivale a {formatNumber(counters('steel').stock * activePlayer.steelValue)} M€
        </span>
      </div>
    ),
    titanium: (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className={chipClass}
          onClick={() => cycleOption('titaniumValue', [3, 4, 5], activePlayer.titaniumValue)}
        >
          Titanio = {activePlayer.titaniumValue} M€ c/u
        </button>
        <span className="text-[11px] text-muted-foreground">
          equivale a {formatNumber(counters('titanium').stock * activePlayer.titaniumValue)} M€
        </span>
      </div>
    ),
    plants: (
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          className="btn btn-primary btn-sm touch-manipulation select-none"
          disabled={counters('plants').stock < activePlayer.plantCost}
          onClick={() => dispatch({ type: 'plant-tree', playerId: activePlayer.id })}
        >
          🌳 -{activePlayer.plantCost} (+1 VT)
        </button>
        <button
          type="button"
          className={chipClass}
          onClick={() => cycleOption('plantCost', [8, 7], activePlayer.plantCost)}
        >
          {activePlayer.plantCost === 8 ? 'Usar Ecoline (-7)' : 'Volver a -8'}
        </button>
      </div>
    ),
    energy: (
      <p className="text-[11px] leading-snug text-muted-foreground">
        {counters('energy').stock > 0 ? (
          <span className="font-semibold text-warning">⚡ → +{formatNumber(counters('energy').stock)} a Calor</span>
        ) : (
          'La energía sobrante pasa a calor al terminar la generación'
        )}
      </p>
    ),
    heat: (
      <button
        type="button"
        className="btn btn-primary btn-sm touch-manipulation select-none"
        disabled={counters('heat').stock < TM_LIMITS.heatForVt}
        onClick={() => dispatch({ type: 'heat-to-vt', playerId: activePlayer.id })}
      >
        🔥 -{TM_LIMITS.heatForVt} (+1 VT)
      </button>
    ),
  };

  const cards: TMResourceKey[] = ['mc', 'steel', 'titanium', 'plants', 'energy', 'heat'];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-background landscape:h-[100dvh] landscape:overflow-hidden">
      <TopBar
        generacion={state.generacion}
        players={state.players}
        activePlayerId={state.activePlayerId}
        onSelectPlayer={(playerId) => dispatch({ type: 'set-active-player', playerId })}
        onAddPlayer={() => dispatch({ type: 'add-player' })}
        onEditActivePlayer={() => setSetupOpen(true)}
        vt={activePlayer.vt}
        onVtAdjust={vt}
        onVtSet={(value) => dispatch({ type: 'set-vt', playerId: activePlayer.id, value: Math.max(0, value) })}
        canUndo={tm.canUndo}
        onUndo={tm.undo}
        onOpenHistory={() => setHistoryOpen(true)}
        onNextGeneration={() => setGenOpen(true)}
        onExit={() => router.push('/')}
        wakeLockSupported={tm.wakeLockSupported}
        wakeLockActive={tm.wakeLockActive}
        onToggleWakeLock={() => void tm.toggleWakeLock()}
        onRestart={() => setResetOpen(true)}
        onFinish={() => router.push(finishUrl)}
      />

      {!bannerDismissed ? <LandscapeBanner onDismiss={() => setBannerDismissed(true)} /> : null}

      {/* Grilla 3×2 en horizontal, 2×3 en vertical */}
      <main className="grid grid-cols-2 gap-2 p-2 landscape:min-h-0 landscape:flex-1 landscape:grid-cols-3 landscape:grid-rows-2 landscape:overflow-hidden">
        {cards.map((resourceKey) => {
          const meta = TM_RESOURCE_META[resourceKey];
          const countersOf = counters(resourceKey);
          return (
            <ResourceCard
              key={resourceKey}
              resourceKey={resourceKey}
              label={meta.label}
              accent={meta.accent}
              emoji={meta.emoji}
              stock={countersOf.stock}
              production={countersOf.production}
              minStock={TM_LIMITS.minStock}
              minProduction={TM_MIN_PRODUCTION[resourceKey]}
              onStockAdjust={(delta) =>
                dispatch({ type: 'adjust-stock', playerId: activePlayer.id, resource: resourceKey, delta })
              }
              onProductionAdjust={(delta) =>
                dispatch({ type: 'adjust-production', playerId: activePlayer.id, resource: resourceKey, delta })
              }
              onStockSet={(value) =>
                dispatch({ type: 'set-stock', playerId: activePlayer.id, resource: resourceKey, value })
              }
              extras={extras[resourceKey]}
            />
          );
        })}
      </main>

      <NextGenerationModal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        preview={preview}
        applyToAll={state.applyGenerationToAll}
        canApplyToAll={multiple}
        onApplyToAllChange={(value) => dispatch({ type: 'set-apply-generation-to-all', value })}
        onConfirm={() => {
          dispatch({ type: 'next-generation', scope });
          setGenOpen(false);
        }}
      />

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} entries={state.history} />

      <PlayerSetupModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        player={activePlayer}
        knownCorporations={corporationSuggestions}
        onSave={(patch) => {
          dispatch({ type: 'update-player', playerId: activePlayer.id, patch });
          setSetupOpen(false);
        }}
      />

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          dispatch({ type: 'reset' });
          setResetOpen(false);
        }}
        title="¿Reiniciar el tablero?"
        description="Se borran los stocks, producciones, VT e historial de todos los tableros y vuelve todo a la Generación 1. Podés deshacerlo con Deshacer."
        confirmLabel="Reiniciar"
        danger
      />
    </div>
  );
}
