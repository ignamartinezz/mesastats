/**
 * Constantes compartidas por los componentes de Dune: Imperium.
 *
 * Duplican a propósito DUNE_* de src/lib/dune-imperium.ts (que se arma en
 * paralelo): hasta que ese módulo exista no podemos importarlo, y estos
 * valores son estables por contrato. Cuando conviva, se puede migrar.
 */
import type { DuneColor, DuneEdition, DuneExpansion, DuneFaction, DuneTiebreakers } from '../../../types/dune-imperium.ts';

export const DUNE_EDITIONS: readonly DuneEdition[] = ['Base', 'Uprising'];
export const DUNE_EXPANSIONS: readonly DuneExpansion[] = ['Rise of Ix', 'Immortality', 'Bloodlines'];
export const DUNE_FACTIONS: readonly DuneFaction[] = ['Emperador', 'Gremio Espacial', 'Bene Gesserit', 'Fremen'];
export const DUNE_COLORS: readonly DuneColor[] = ['Rojo', 'Azul', 'Verde', 'Amarillo'];

/** Hex visual de cada color de jugador (dato del juego, no del tema). */
export const DUNE_COLOR_HEX: Record<DuneColor, string> = {
  Rojo: '#dc2626',
  Azul: '#3b82f6',
  Verde: '#16a34a',
  Amarillo: '#eab308',
};

/** Etiqueta corta para mini-badges de alianzas (title = nombre completo). */
export const DUNE_FACTION_SHORT: Record<DuneFaction, string> = {
  Emperador: 'Emperador',
  'Gremio Espacial': 'Gremio',
  'Bene Gesserit': 'B. Gesserit',
  Fremen: 'Fremen',
};

/** Criterios de desempate oficiales, en orden, con su etiqueta en español. */
export const DUNE_TIEBREAK_LABELS: ReadonlyArray<{ key: keyof DuneTiebreakers; label: string }> = [
  { key: 'spice', label: 'Especia' },
  { key: 'solari', label: 'Solari' },
  { key: 'water', label: 'Agua' },
  { key: 'troops', label: 'Tropas' },
];

/* ── chips compactos (misma línea visual que la top bar de TM) ─────────── */

export const CHIP_BASE =
  'flex h-8 shrink-0 select-none touch-manipulation items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold transition-colors';
export const CHIP_OFF = 'border-border bg-background text-muted-foreground active:bg-muted';
/** Multi-seleccionado activo: tinte ámbar/desértico válido en ambos modos. */
export const CHIP_AMBER = 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-400';
