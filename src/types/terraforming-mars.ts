/**
 * Contrato compartido del Tablero de Terraforming Mars
 * (/tools/terraforming-mars). Solo tipos y constantes puras: lo consumen la
 * librería de lógica (src/lib/terraforming-mars.ts), el hook
 * (src/hooks/useTerraformingMars.ts) y los componentes
 * (src/components/terraforming-mars/*). Nada de acá toca el servidor ni
 * localStorage directamente.
 */
import type { ReactNode } from 'react';

/* ── dominio ─────────────────────────────────────────────────────────── */

export type TMResourceKey = 'mc' | 'steel' | 'titanium' | 'plants' | 'energy' | 'heat';

/** M€ por unidad de acero (2 default; 3/4 con Aleaciones Avanzadas). */
export type TMSteelValue = 2 | 3 | 4;
/** M€ por unidad de titanio (3 default; 4 Phobolog, 5 Aleaciones Avanzadas). */
export type TMTitaniumValue = 3 | 4 | 5;
/** Costo de vegetación: 8 default, 7 con Ecoline. */
export type TMPlantCost = 7 | 8;

export interface TMResourceCounters {
  stock: number;
  production: number;
}

export interface TMPlayerBoard {
  /** Id local: el tablero inicial usa 'p1' (determinista, hidratación segura). */
  id: string;
  name: string;
  corporation: string | null;
  steelValue: TMSteelValue;
  titaniumValue: TMTitaniumValue;
  plantCost: TMPlantCost;
  /** Valor de Terraformación: arranca en 20. */
  vt: number;
  resources: Record<TMResourceKey, TMResourceCounters>;
}

export interface TMHistoryEntry {
  id: string;
  /** ISO con hora para mostrar en el drawer. */
  at: string;
  /** Ej.: «Gen 3 → 4», «-8 Calor → +1 VT», «+2 Prod. Acero». */
  label: string;
  /** Nombre del tablero cuando la mesa tiene más de uno. */
  boardName?: string;
}

export interface TMGameState {
  /** Para migrar el localStorage a futuro sin romper datos. */
  version: 1;
  /** Generación de la MESA: se incrementa con cada paso de generación. */
  generacion: number;
  players: TMPlayerBoard[];
  activePlayerId: string;
  /** Default true: al pasar generación se aplican todos los tableros. */
  applyGenerationToAll: boolean;
  /** Más recientes primero, tope TM_LIMITS.historyMax. */
  history: TMHistoryEntry[];
  /** '' en el estado inicial (determinista); se completa al persistir. */
  savedAt: string;
}

/* ── constantes puras ────────────────────────────────────────────────── */

export const TM_LIMITS = {
  initialVt: 20,
  minStock: 0,
  /** Regla oficial de TM: la producción de M€ no baja de -5. */
  minMcProduction: -5,
  undoStackMax: 30,
  /** 8 de calor → +1 VT. */
  heatForVt: 8,
  defaultPlantCost: 8,
  defaultSteelValue: 2,
  defaultTitaniumValue: 3,
  historyMax: 50,
  maxPlayers: 6,
} as const;

/** Mínimos de producción por recurso (mc: -5 oficial; resto: 0). */
export const TM_MIN_PRODUCTION: Record<TMResourceKey, number> = {
  mc: -5,
  steel: 0,
  titanium: 0,
  plants: 0,
  energy: 0,
  heat: 0,
};

/** Paleta fiel a los recursos de TM: la comparten tarjetas y barra. */
export const TM_RESOURCE_META: Record<
  TMResourceKey,
  { label: string; short: string; accent: string; emoji: string }
> = {
  mc: { label: 'Megacréditos', short: 'M€', accent: '#eab308', emoji: '💰' },
  steel: { label: 'Acero', short: 'Acero', accent: '#b45309', emoji: '🔩' },
  titanium: { label: 'Titanio', short: 'Titanio', accent: '#94a3b8', emoji: '⚙️' },
  plants: { label: 'Plantas', short: 'Plantas', accent: '#10b981', emoji: '🌿' },
  energy: { label: 'Energía', short: 'Energía', accent: '#8b5cf6', emoji: '⚡' },
  heat: { label: 'Calor', short: 'Calor', accent: '#f97316', emoji: '🔥' },
};

/** Clave de persistencia del tablero en curso. */
export const TM_STORAGE_KEY = 'mesastats_tm_tracker_v1';

/* ── acciones (la pila de Undo NO es una acción: vive en el hook) ────── */

export type TMAction =
  | { type: 'adjust-stock'; playerId: string; resource: TMResourceKey; delta: number }
  | { type: 'set-stock'; playerId: string; resource: TMResourceKey; value: number }
  | { type: 'adjust-production'; playerId: string; resource: TMResourceKey; delta: number }
  | { type: 'set-production'; playerId: string; resource: TMResourceKey; value: number }
  | { type: 'set-vt'; playerId: string; value: number }
  /** -plantCost plantas → +1 VT (no-op si el stock no alcanza). */
  | { type: 'plant-tree'; playerId: string }
  /** -8 calor → +1 VT (no-op si el stock de calor < 8). */
  | { type: 'heat-to-vt'; playerId: string }
  | {
      type: 'set-resource-option';
      playerId: string;
      option: 'steelValue' | 'titaniumValue' | 'plantCost';
      value: number;
    }
  /** El paso de generación SIEMPRE incrementa la generación de la mesa. */
  | { type: 'next-generation'; scope: 'all' | 'active' }
  | { type: 'add-player'; name?: string }
  | {
      type: 'update-player';
      playerId: string;
      patch: Partial<
        Pick<TMPlayerBoard, 'name' | 'corporation' | 'steelValue' | 'titaniumValue' | 'plantCost'>
      >;
    }
  /** No-op si es el único tablero. */
  | { type: 'remove-player'; playerId: string }
  | { type: 'set-active-player'; playerId: string }
  | { type: 'set-apply-generation-to-all'; value: boolean }
  | { type: 'reset' };

/* ── preview del paso de generación ──────────────────────────────────── */

export interface TMGenerationPreviewRow {
  playerId: string;
  boardName: string;
  corporation: string | null;
  /** Energía sobrante que pasa a calor antes de sumar su producción. */
  energyToHeat: number;
  newEnergy: number;
  newHeat: number;
  newMc: number;
  newSteel: number;
  newTitanium: number;
  newPlants: number;
  /** VT no cambia en el paso de generación (solo con acciones). */
  vt: number;
}

export interface TMGenerationPreview {
  nextGeneration: number;
  scope: 'all' | 'active';
  rows: TMGenerationPreviewRow[];
}

/* ── firma del hook principal ────────────────────────────────────────── */

export interface UseTerraformingMarsReturn {
  /** false hasta que el efecto post-mount lea localStorage (hidratación segura). */
  isHydrated: boolean;
  state: TMGameState;
  activePlayer: TMPlayerBoard;
  canUndo: boolean;
  undo: () => void;
  dispatch: (action: TMAction) => void;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  toggleWakeLock: () => void;
}

/* ── props base de los componentes (src/components/terraforming-mars) ── */

export interface ResourceCardProps {
  resourceKey: TMResourceKey;
  label: string;
  accent: string;
  emoji?: string;
  stock: number;
  production: number;
  minStock: number;
  minProduction: number;
  onStockAdjust: (delta: number) => void;
  onProductionAdjust: (delta: number) => void;
  /** Tap sobre el número: edición exacta con teclado numérico (opcional). */
  onStockSet?: (value: number) => void;
  onProductionSet?: (value: number) => void;
  /** Chips, acción rápida o indicadores propios de cada recurso. */
  extras?: ReactNode;
}

export interface TopBarProps {
  generacion: number;
  players: TMPlayerBoard[];
  activePlayerId: string;
  onSelectPlayer: (playerId: string) => void;
  onAddPlayer: () => void;
  /** Abre el PlayerSetupModal del tablero activo (lo maneja la página). */
  onEditActivePlayer: () => void;
  /** VT del tablero activo. */
  vt: number;
  onVtAdjust: (delta: number) => void;
  onVtSet?: (value: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  onOpenHistory: () => void;
  /** Abre la confirmación del paso de generación. */
  onNextGeneration: () => void;
  onExit: () => void;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  onToggleWakeLock: () => void;
  onRestart: () => void;
  onFinish: () => void;
}

export interface NextGenerationModalProps {
  open: boolean;
  onClose: () => void;
  preview: TMGenerationPreview;
  applyToAll: boolean;
  /** Solo habilitado cuando hay más de un tablero. */
  canApplyToAll: boolean;
  onApplyToAllChange: (value: boolean) => void;
  onConfirm: () => void;
}

export interface HistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  entries: TMHistoryEntry[];
}

export interface PlayerSetupModalProps {
  open: boolean;
  onClose: () => void;
  player: TMPlayerBoard;
  /** Corporaciones sugeridas: clásicas + ya cargadas en MesaStats. */
  knownCorporations?: string[];
  onSave: (patch: {
    name: string;
    corporation: string | null;
    steelValue: TMSteelValue;
    titaniumValue: TMTitaniumValue;
    plantCost: TMPlantCost;
  }) => void;
}

/** Aviso compacto y descartable, visible solo en vertical (portrait). */
export interface LandscapeBannerProps {
  onDismiss: () => void;
}

/*
 * Contrato de la lib (src/lib/terraforming-mars.ts) — firmas exactas que
 * lógica, tests y hook deben respetar:
 *
 *   createInitialState(): TMGameState
 *     → Determinista (id 'p1', nombre «Mi tablero», savedAt '', history [])
 *       para que SSR y primer pintado del cliente coincidan.
 *   applyTMAction(state: TMGameState, action: TMAction): TMGameState
 *     → Pura, nunca muta; los no-ops devuelven EL MISMO objeto (===) y no
 *       agregan historial (ej.: heat-to-vt con calor < 8).
 *   pushUndoState(stack: TMGameState[], state: TMGameState): TMGameState[]
 *     → Copia el estado (snapshot profundo) y recorta a TM_LIMITS.undoStackMax.
 *   popUndoState(stack: TMGameState[]): { stack: TMGameState[]; state: TMGameState | null }
 *   serializeTMState(state: TMGameState): string
 *   deserializeTMState(raw: string | null | undefined): TMGameState | null
 *     → Jamás lanza; valida forma y versión, repara/normaliza valores
 *       (mínimos, claves completas) y devuelve null ante basura.
 *   previewNextGeneration(state: TMGameState, scope: 'all' | 'active'): TMGenerationPreview
 *
 * Fórmulas del paso de generación (spec §4):
 *   calor_intermedio = calor + energía · nueva_energia = prod_energia
 *   nuevo_calor = calor_intermedio + prod_calor
 *   nuevos_mc = Math.max(0, mc + vt + prod_mc)
 *   nuevos acero/titanio/plantas = actual + producción · generacion += 1
 */
