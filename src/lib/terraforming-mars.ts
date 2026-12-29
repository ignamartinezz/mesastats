/**
 * Lógica pura del Tablero de Terraforming Mars. Nada de DOM, ni fetch, ni
 * localStorage: el hook (src/hooks/useTerraformingMars.ts) es el único que
 * toca efectos. Todas las funciones son deterministas salvo los ids/timestamps
 * del historial, que van dentro de acciones del usuario (nunca en el pintado
 * inicial, que es determinista para hidratar sin mismatch).
 */
import {
  TM_LIMITS,
  TM_MIN_PRODUCTION,
  type TMAction,
  type TMGameState,
  type TMGenerationPreview,
  type TMGenerationPreviewRow,
  type TMHistoryEntry,
  type TMPlayerBoard,
  type TMPlantCost,
  type TMResourceCounters,
  type TMResourceKey,
  type TMSteelValue,
  type TMTitaniumValue,
} from '../types/terraforming-mars.ts';

/* ── helpers internos ────────────────────────────────────────────────── */

const RESOURCE_KEYS: readonly TMResourceKey[] = [
  'mc',
  'steel',
  'titanium',
  'plants',
  'energy',
  'heat',
];

/** Nombres cortos es-AR para las etiquetas del historial. */
const RESOURCE_SHORT: Record<TMResourceKey, string> = {
  mc: 'M€',
  steel: 'Acero',
  titanium: 'Titanio',
  plants: 'Plantas',
  energy: 'Energía',
  heat: 'Calor',
};

const VALID_STEEL: readonly TMSteelValue[] = [2, 3, 4];
const VALID_TITANIUM: readonly TMTitaniumValue[] = [3, 4, 5];
const VALID_PLANT_COST: readonly TMPlantCost[] = [7, 8];

function cloneState<T>(value: T): T {
  return structuredClone(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Stock válido: entero ≥ 0. */
function clampStock(value: number): number {
  return Math.max(TM_LIMITS.minStock, Math.floor(value));
}

/** Producción válida: entero ≥ mínimo del recurso (M€ puede ser -5). */
function clampProduction(resource: TMResourceKey, value: number): number {
  return Math.max(TM_MIN_PRODUCTION[resource], Math.floor(value));
}

function emptyCounters(): TMResourceCounters {
  return { stock: 0, production: 0 };
}

function defaultResources(): Record<TMResourceKey, TMResourceCounters> {
  return {
    mc: emptyCounters(),
    steel: emptyCounters(),
    titanium: emptyCounters(),
    plants: emptyCounters(),
    energy: emptyCounters(),
    heat: emptyCounters(),
  };
}

function makeEntry(label: string, boardName?: string): TMHistoryEntry {
  const entry: TMHistoryEntry = {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    label,
  };
  if (boardName) entry.boardName = boardName;
  return entry;
}

/** Agrega la entrada al frente y recorta al tope de 50. */
function withHistory(state: TMGameState, entry: TMHistoryEntry): TMGameState {
  const history = [entry, ...state.history].slice(0, TM_LIMITS.historyMax);
  return { ...state, history };
}

/** Reemplaza un tablero (clonado) por id; null si no existe. */
function replacePlayer(
  state: TMGameState,
  playerId: string,
  patch: (player: TMPlayerBoard) => TMPlayerBoard,
): TMGameState | null {
  const index = state.players.findIndex((player) => player.id === playerId);
  if (index < 0) return null;
  const players = [...state.players];
  players[index] = patch(cloneState(state.players[index] as TMPlayerBoard));
  return { ...state, players };
}

/* ── estado inicial (determinista, hidratación segura) ───────────────── */

export function createInitialState(): TMGameState {
  return {
    version: 1,
    generacion: 1,
    players: [
      {
        id: 'p1',
        name: 'Mi tablero',
        corporation: null,
        steelValue: TM_LIMITS.defaultSteelValue,
        titaniumValue: TM_LIMITS.defaultTitaniumValue,
        plantCost: TM_LIMITS.defaultPlantCost,
        vt: TM_LIMITS.initialVt,
        resources: defaultResources(),
      },
    ],
    activePlayerId: 'p1',
    applyGenerationToAll: true,
    history: [],
    savedAt: '',
  };
}

/* ── acciones ────────────────────────────────────────────────────────── */

export function applyTMAction(state: TMGameState, action: TMAction): TMGameState {
  switch (action.type) {
    /* ── stock y producción ── */
    case 'adjust-stock':
      return handleStock(state, action.playerId, action.resource, {
        kind: 'adjust',
        delta: action.delta,
      });

    case 'set-stock':
      return handleStock(state, action.playerId, action.resource, {
        kind: 'set',
        value: action.value,
      });

    case 'adjust-production':
      return handleProduction(state, action.playerId, action.resource, {
        kind: 'adjust',
        delta: action.delta,
      });

    case 'set-production':
      return handleProduction(state, action.playerId, action.resource, {
        kind: 'set',
        value: action.value,
      });

    case 'set-vt': {
      if (!isFiniteNumber(action.value)) return state;
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) return state;
      const target = Math.max(TM_LIMITS.minStock, Math.floor(action.value));
      if (player.vt === target) return state;
      const next = replacePlayer(state, action.playerId, (board) => ({ ...board, vt: target }));
      if (!next) return state;
      return withHistory(next, makeEntry(`VT ${target}`));
    }

    /* ── acciones rápidas ── */
    case 'plant-tree': {
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player.resources.plants.stock < player.plantCost) return state;
      const next = replacePlayer(state, action.playerId, (board) => ({
        ...board,
        vt: board.vt + 1,
        resources: {
          ...board.resources,
          plants: {
            ...board.resources.plants,
            stock: board.resources.plants.stock - board.plantCost,
          },
        },
      }));
      if (!next) return state;
      return withHistory(next, makeEntry(`-${player.plantCost} Plantas → +1 VT`));
    }

    case 'heat-to-vt': {
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player.resources.heat.stock < TM_LIMITS.heatForVt) return state;
      const next = replacePlayer(state, action.playerId, (board) => ({
        ...board,
        vt: board.vt + 1,
        resources: {
          ...board.resources,
          heat: {
            ...board.resources.heat,
            stock: board.resources.heat.stock - TM_LIMITS.heatForVt,
          },
        },
      }));
      if (!next) return state;
      return withHistory(next, makeEntry(`-${TM_LIMITS.heatForVt} Calor → +1 VT`));
    }

    case 'set-resource-option': {
      const allowed =
        action.option === 'steelValue'
          ? VALID_STEEL
          : action.option === 'titaniumValue'
            ? VALID_TITANIUM
            : VALID_PLANT_COST;
      if (!allowed.includes(action.value as never)) return state;
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player || player[action.option] === action.value) return state;
      const next = replacePlayer(state, action.playerId, (board) => ({
        ...board,
        [action.option]: action.value,
      }));
      if (!next) return state;
      const label =
        action.option === 'steelValue'
          ? `Valor Acero ${action.value}`
          : action.option === 'titaniumValue'
            ? `Valor Titanio ${action.value}`
            : `Costo Plantas ${action.value}`;
      return withHistory(next, makeEntry(label));
    }

    /* ── paso de generación ── */
    case 'next-generation': {
      const next = advanceGeneration(state, action.scope);
      const boardName =
        state.players.length > 1 && action.scope === 'active'
          ? (state.players.find((p) => p.id === state.activePlayerId)?.name ?? undefined)
          : undefined;
      return withHistory(
        next,
        makeEntry(`Gen ${state.generacion} → ${state.generacion + 1}`, boardName),
      );
    }

    /* ── tableros ── */
    case 'add-player': {
      if (state.players.length >= TM_LIMITS.maxPlayers) return state;
      const name = action.name?.trim() || `Jugador ${state.players.length + 1}`;
      const player: TMPlayerBoard = {
        id: crypto.randomUUID(),
        name,
        corporation: null,
        steelValue: TM_LIMITS.defaultSteelValue,
        titaniumValue: TM_LIMITS.defaultTitaniumValue,
        plantCost: TM_LIMITS.defaultPlantCost,
        vt: TM_LIMITS.initialVt,
        resources: defaultResources(),
      };
      return withHistory(
        { ...state, players: [...state.players, player] },
        makeEntry(`Se sumó ${name}`),
      );
    }

    case 'update-player': {
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) return state;
      const patch = action.patch;
      if (patch.name !== undefined && patch.name.trim() === '') return state;
      if (
        (patch.steelValue !== undefined && !VALID_STEEL.includes(patch.steelValue)) ||
        (patch.titaniumValue !== undefined && !VALID_TITANIUM.includes(patch.titaniumValue)) ||
        (patch.plantCost !== undefined && !VALID_PLANT_COST.includes(patch.plantCost))
      ) {
        return state;
      }
      const next = replacePlayer(state, action.playerId, (board) => ({
        ...board,
        ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
        ...(patch.corporation !== undefined
          ? {
              corporation:
                patch.corporation === null || patch.corporation.trim() === ''
                  ? null
                  : patch.corporation.trim(),
            }
          : {}),
        ...(patch.steelValue !== undefined ? { steelValue: patch.steelValue } : {}),
        ...(patch.titaniumValue !== undefined ? { titaniumValue: patch.titaniumValue } : {}),
        ...(patch.plantCost !== undefined ? { plantCost: patch.plantCost } : {}),
      }));
      if (!next) return state;
      return withHistory(next, makeEntry(`Tablero actualizado: ${player.name}`));
    }

    case 'remove-player': {
      if (state.players.length <= 1) return state;
      const player = state.players.find((p) => p.id === action.playerId);
      if (!player) return state;
      const players = state.players.filter((p) => p.id !== action.playerId);
      const activePlayerId = players.some((p) => p.id === state.activePlayerId)
        ? state.activePlayerId
        : (players[0]?.id ?? state.activePlayerId);
      return withHistory(
        { ...state, players, activePlayerId },
        makeEntry(`Se fue ${player.name}`),
      );
    }

    case 'set-active-player': {
      if (
        !state.players.some((p) => p.id === action.playerId) ||
        state.activePlayerId === action.playerId
      ) {
        return state;
      }
      const player = state.players.find((p) => p.id === action.playerId);
      return withHistory(
        { ...state, activePlayerId: action.playerId },
        makeEntry(`Activo: ${player?.name ?? ''}`),
      );
    }

    case 'set-apply-generation-to-all': {
      if (state.applyGenerationToAll === action.value) return state;
      return withHistory(
        { ...state, applyGenerationToAll: action.value },
        makeEntry(
          action.value
            ? 'Generación aplicada a todos los tableros'
            : 'Generación solo al tablero activo',
        ),
      );
    }

    case 'reset':
      return createInitialState();
  }
}

/** Stock: comparte las reglas de clamp y etiqueta para adjust y set. */
function handleStock(
  state: TMGameState,
  playerId: string,
  resource: TMResourceKey,
  mode: { kind: 'adjust'; delta: number } | { kind: 'set'; value: number },
): TMGameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  if (mode.kind === 'adjust' && !isFiniteNumber(mode.delta)) return state;
  if (mode.kind === 'set' && !isFiniteNumber(mode.value)) return state;
  const current = player.resources[resource].stock;
  const target = clampStock(
    mode.kind === 'adjust' ? current + (mode.delta as number) : (mode.value as number),
  );
  if (current === target) return state;
  const next = replacePlayer(state, playerId, (board) => ({
    ...board,
    resources: {
      ...board.resources,
      [resource]: { ...board.resources[resource], stock: target },
    },
  }));
  if (!next) return state;
  const sign = target > current ? '+' : '';
  return withHistory(next, makeEntry(`Stock ${RESOURCE_SHORT[resource]} ${sign}${target}`));
}

/** Producción: comparte las reglas de clamp y etiqueta para adjust y set. */
function handleProduction(
  state: TMGameState,
  playerId: string,
  resource: TMResourceKey,
  mode: { kind: 'adjust'; delta: number } | { kind: 'set'; value: number },
): TMGameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  if (mode.kind === 'adjust' && !isFiniteNumber(mode.delta)) return state;
  if (mode.kind === 'set' && !isFiniteNumber(mode.value)) return state;
  const current = player.resources[resource].production;
  const target = clampProduction(
    resource,
    mode.kind === 'adjust' ? current + (mode.delta as number) : (mode.value as number),
  );
  if (current === target) return state;
  const next = replacePlayer(state, playerId, (board) => ({
    ...board,
    resources: {
      ...board.resources,
      [resource]: { ...board.resources[resource], production: target },
    },
  }));
  if (!next) return state;
  const sign = target > current ? '+' : '';
  return withHistory(next, makeEntry(`${sign}${target} Prod. ${RESOURCE_SHORT[resource]}`));
}

/* ── paso de generación (fórmulas spec §4) ───────────────────────────── */

/** Fórmulas spec §4, sin mutar nada: la misma matemática del paso real. */
export function previewNextGeneration(
  state: TMGameState,
  scope: 'all' | 'active',
): TMGenerationPreview {
  const included =
    scope === 'all'
      ? state.players
      : state.players.filter((p) => p.id === state.activePlayerId);
  const rows = included.map((player) => buildRow(player));
  return { nextGeneration: state.generacion + 1, scope, rows };
}

function buildRow(player: TMPlayerBoard): TMGenerationPreviewRow {
  const { resources } = player;
  return {
    playerId: player.id,
    boardName: player.name,
    corporation: player.corporation,
    energyToHeat: resources.energy.stock,
    newEnergy: resources.energy.production,
    newHeat: resources.heat.stock + resources.energy.stock + resources.heat.production,
    newMc: Math.max(0, resources.mc.stock + player.vt + resources.mc.production),
    newSteel: resources.steel.stock + resources.steel.production,
    newTitanium: resources.titanium.stock + resources.titanium.production,
    newPlants: resources.plants.stock + resources.plants.production,
    vt: player.vt,
  };
}

function advanceGeneration(state: TMGameState, scope: 'all' | 'active'): TMGameState {
  const includedIds = new Set(
    scope === 'all' ? state.players.map((p) => p.id) : [state.activePlayerId],
  );
  return {
    ...state,
    generacion: state.generacion + 1,
    players: state.players.map((player) =>
      includedIds.has(player.id) ? applyGenerationRow(player) : player,
    ),
  };
}

/** Aplica las fórmulas del paso a un tablero (devuelve uno nuevo). */
function applyGenerationRow(player: TMPlayerBoard): TMPlayerBoard {
  const { resources } = player;
  return {
    ...player,
    resources: {
      ...resources,
      mc: {
        ...resources.mc,
        stock: Math.max(0, resources.mc.stock + player.vt + resources.mc.production),
      },
      steel: {
        ...resources.steel,
        stock: resources.steel.stock + resources.steel.production,
      },
      titanium: {
        ...resources.titanium,
        stock: resources.titanium.stock + resources.titanium.production,
      },
      plants: {
        ...resources.plants,
        stock: resources.plants.stock + resources.plants.production,
      },
      energy: {
        ...resources.energy,
        stock: resources.energy.production,
      },
      heat: {
        ...resources.heat,
        stock: resources.heat.stock + resources.energy.stock + resources.heat.production,
      },
    },
  };
}

/* ── undo ────────────────────────────────────────────────────────────── */

/** Snapshot profundo del estado y recorte al tope (quedan los más recientes). */
export function pushUndoState(stack: TMGameState[], state: TMGameState): TMGameState[] {
  const next = [...stack, cloneState(state)];
  return next.length > TM_LIMITS.undoStackMax
    ? next.slice(next.length - TM_LIMITS.undoStackMax)
    : next;
}

export function popUndoState(stack: TMGameState[]): {
  stack: TMGameState[];
  state: TMGameState | null;
} {
  if (stack.length === 0) return { stack: [], state: null };
  return {
    stack: stack.slice(0, -1),
    state: stack[stack.length - 1] as TMGameState,
  };
}

/* ── persistencia ────────────────────────────────────────────────────── */

export function serializeTMState(state: TMGameState): string {
  return JSON.stringify(state);
}

/** Jamás lanza: valida versión y forma, repara valores y null ante basura. */
export function deserializeTMState(raw: string | null | undefined): TMGameState | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const data = parsed as Record<string, unknown>;
  if (data.version !== 1) return null;

  const generacion =
    isFiniteNumber(data.generacion) && data.generacion >= 1
      ? Math.floor(data.generacion)
      : 1;

  const players = Array.isArray(data.players)
    ? data.players
        .filter(
          (p): p is Record<string, unknown> =>
            p !== null && typeof p === 'object' && !Array.isArray(p),
        )
        .map((p, index) => repairPlayer(p, index))
    : [];
  if (players.length === 0) players.push(repairPlayer({}, 0));

  const ids = new Set(players.map((p) => p.id));
  const activePlayerId =
    typeof data.activePlayerId === 'string' && ids.has(data.activePlayerId)
      ? data.activePlayerId
      : (players[0]?.id ?? 'p1');

  return {
    version: 1,
    generacion,
    players,
    activePlayerId,
    applyGenerationToAll:
      typeof data.applyGenerationToAll === 'boolean' ? data.applyGenerationToAll : true,
    history: Array.isArray(data.history)
      ? data.history
          .filter(
            (entry): entry is Record<string, unknown> =>
              entry !== null && typeof entry === 'object' && !Array.isArray(entry),
          )
          .map((entry) => ({
            id: typeof entry.id === 'string' ? entry.id : crypto.randomUUID(),
            at: typeof entry.at === 'string' ? entry.at : '',
            label: typeof entry.label === 'string' ? entry.label : '',
            ...(typeof entry.boardName === 'string' ? { boardName: entry.boardName } : {}),
          }))
      : [],
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : '',
  };
}

/** Repara un tablero crudo: claves completas, mínimos y opciones válidas. */
function repairPlayer(raw: Record<string, unknown>, index: number): TMPlayerBoard {
  const rawResources =
    raw.resources !== null &&
    typeof raw.resources === 'object' &&
    !Array.isArray(raw.resources)
      ? (raw.resources as Record<string, unknown>)
      : {};
  const resources = {} as Record<TMResourceKey, TMResourceCounters>;
  for (const key of RESOURCE_KEYS) {
    const rawCounter =
      rawResources[key] !== null &&
      typeof rawResources[key] === 'object' &&
      !Array.isArray(rawResources[key])
        ? (rawResources[key] as Record<string, unknown>)
        : {};
    const stock = isFiniteNumber(rawCounter.stock) ? clampStock(rawCounter.stock) : 0;
    const production = isFiniteNumber(rawCounter.production)
      ? clampProduction(key, rawCounter.production)
      : 0;
    resources[key] = { stock, production };
  }
  return {
    id: typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id : `p${index + 1}`,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name : 'Mi tablero',
    corporation:
      typeof raw.corporation === 'string' && raw.corporation.trim() !== ''
        ? raw.corporation
        : null,
    steelValue: VALID_STEEL.includes(raw.steelValue as TMSteelValue)
      ? (raw.steelValue as TMSteelValue)
      : TM_LIMITS.defaultSteelValue,
    titaniumValue: VALID_TITANIUM.includes(raw.titaniumValue as TMTitaniumValue)
      ? (raw.titaniumValue as TMTitaniumValue)
      : TM_LIMITS.defaultTitaniumValue,
    plantCost: VALID_PLANT_COST.includes(raw.plantCost as TMPlantCost)
      ? (raw.plantCost as TMPlantCost)
      : TM_LIMITS.defaultPlantCost,
    vt: isFiniteNumber(raw.vt)
      ? Math.max(TM_LIMITS.minStock, Math.floor(raw.vt))
      : TM_LIMITS.initialVt,
    resources,
  };
}
