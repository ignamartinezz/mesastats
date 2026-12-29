/**
 * Tests de src/lib/terraforming-mars.ts: fórmulas del paso de generación
 * (spec §4), no-ops por identidad (===), undo, bordes y persistencia.
 * Runner: node --test src/lib/terraforming-mars.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  TM_LIMITS,
  TM_MIN_PRODUCTION,
  type TMGameState,
  type TMPlayerBoard,
  type TMResourceKey,
} from '../types/terraforming-mars.ts';
import {
  applyTMAction,
  createInitialState,
  deserializeTMState,
  popUndoState,
  previewNextGeneration,
  pushUndoState,
  serializeTMState,
} from './terraforming-mars.ts';

/* ── utilidades ──────────────────────────────────────────────────────── */

/** Tablero de prueba con stocks/producciones a medida (no muta el original). */
function withBoard(
  state: TMGameState,
  playerId: string,
  patch: (player: TMPlayerBoard) => TMPlayerBoard,
): TMGameState {
  const index = state.players.findIndex((player) => player.id === playerId);
  const players = [...state.players];
  players[index] = patch({ ...players[index], resources: structuredClone(players[index]?.resources) });
  return { ...state, players };
}

function setStock(
  state: TMGameState,
  playerId: string,
  resource: TMResourceKey,
  stock: number,
  production = 0,
): TMGameState {
  return withBoard(state, playerId, (player) => ({
    ...player,
    resources: {
      ...player.resources,
      [resource]: { stock, production },
    },
  }));
}

function resourcesOf(state: TMGameState, playerId = 'p1') {
  return state.players.find((p) => p.id === playerId)?.resources;
}

/* ── estado inicial ──────────────────────────────────────────────────── */

test('createInitialState es determinista e hidratación segura', () => {
  const a = createInitialState();
  const b = createInitialState();
  assert.deepEqual(a, b);
  assert.equal(a.version, 1);
  assert.equal(a.players.length, 1);
  assert.equal(a.players[0]?.id, 'p1');
  assert.equal(a.players[0]?.name, 'Mi tablero');
  assert.equal(a.players[0]?.vt, 20);
  assert.equal(a.activePlayerId, 'p1');
  assert.equal(a.generacion, 1);
  assert.equal(a.applyGenerationToAll, true);
  assert.deepEqual(a.history, []);
  assert.equal(a.savedAt, '');
  for (const key of ['mc', 'steel', 'titanium', 'plants', 'energy', 'heat'] as const) {
    assert.deepEqual(a.players[0]?.resources[key], { stock: 0, production: 0 });
  }
});

/* ── a. energía sobrante → calor ANTES de sumar su producción ────────── */

test('paso de generación: la energía sobrante pasa a calor antes de su propia producción', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'energy', 4, 1);
  state = setStock(state, 'p1', 'heat', 2, 3);

  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  const resources = resourcesOf(state);
  assert.equal(resources?.heat.stock, 9); // 2 + 4 + 3
  assert.equal(resources?.energy.stock, 1); // = prod energía

  const previewState = setStock(setStock(createInitialState(), 'p1', 'energy', 4, 1), 'p1', 'heat', 2, 3);
  const preview = previewNextGeneration(previewState, 'all');
  assert.equal(preview.rows[0]?.newHeat, 9);
  assert.equal(preview.rows[0]?.newEnergy, 1);
  assert.equal(preview.rows[0]?.energyToHeat, 4);
});

/* ── b. producción M€ negativa y piso en 0 ───────────────────────────── */

test('paso de generación: M€ negativos (hasta -5) se suman al VT sin bajar de 0', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'mc', 2, -5);
  state = withBoard(state, 'p1', (player) => ({ ...player, vt: 20 }));
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  assert.equal(resourcesOf(state)?.mc.stock, 17); // max(0, 2 + 20 - 5)

  let floorState = createInitialState();
  floorState = setStock(floorState, 'p1', 'mc', 0, -5);
  floorState = withBoard(floorState, 'p1', (player) => ({ ...player, vt: 0 }));
  floorState = applyTMAction(floorState, { type: 'next-generation', scope: 'all' });
  assert.equal(resourcesOf(floorState)?.mc.stock, 0); // piso en 0
});

test('la producción de M€ no baja de -5 y el resto no baja de 0', () => {
  let state = createInitialState();
  state = applyTMAction(state, { type: 'adjust-production', playerId: 'p1', resource: 'mc', delta: -10 });
  assert.equal(resourcesOf(state)?.mc.production, TM_MIN_PRODUCTION.mc);
  state = applyTMAction(state, { type: 'adjust-production', playerId: 'p1', resource: 'steel', delta: -3 });
  assert.equal(resourcesOf(state)?.steel.production, 0);
  // Restar de a poco hasta cruzar el mínimo también respeta el piso.
  for (let i = 0; i < 4; i++) {
    state = applyTMAction(state, { type: 'adjust-production', playerId: 'p1', resource: 'mc', delta: -1 });
  }
  assert.equal(resourcesOf(state)?.mc.production, -5);
});

/* ── c. heat-to-vt ───────────────────────────────────────────────────── */

test('heat-to-vt descuenta 8 calor y sube 1 VT', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'heat', 12);
  state = applyTMAction(state, { type: 'heat-to-vt', playerId: 'p1' });
  assert.equal(resourcesOf(state)?.heat.stock, 4);
  assert.equal(state.players[0]?.vt, 21);
  assert.equal(state.history[0]?.label, '-8 Calor → +1 VT');
});

test('heat-to-vt con calor < 8 es no-op: mismo objeto y sin historial', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'heat', 7);
  const result = applyTMAction(state, { type: 'heat-to-vt', playerId: 'p1' });
  assert.equal(result, state); // === identidad
  assert.deepEqual(state.history, []);
});

/* ── d. plant-tree ───────────────────────────────────────────────────── */

test('plant-tree con costo 8 y con Ecoline 7', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'plants', 16);
  state = applyTMAction(state, { type: 'plant-tree', playerId: 'p1' });
  assert.equal(resourcesOf(state)?.plants.stock, 8);
  assert.equal(state.players[0]?.vt, 21);
  assert.equal(state.history[0]?.label, '-8 Plantas → +1 VT');

  state = applyTMAction(state, {
    type: 'set-resource-option',
    playerId: 'p1',
    option: 'plantCost',
    value: 7,
  });
  state = applyTMAction(state, { type: 'plant-tree', playerId: 'p1' });
  assert.equal(resourcesOf(state)?.plants.stock, 1);
  assert.equal(state.players[0]?.vt, 22);
  assert.equal(state.history[0]?.label, '-7 Plantas → +1 VT');
});

test('plant-tree sin plantas suficientes es no-op', () => {
  let state = createInitialState();
  state = setStock(state, 'p1', 'plants', 7);
  const result = applyTMAction(state, { type: 'plant-tree', playerId: 'p1' });
  assert.equal(result, state);
  assert.deepEqual(state.history, []);
});

/* ── e. undo restaura exactamente el estado previo ───────────────────── */

test('undo restaura el estado previo tras 1 paso y tras varios pasos de generación', () => {
  const initial = createInitialState();

  // Un paso.
  let stack = pushUndoState([], initial);
  const afterOne = applyTMAction(initial, { type: 'set-stock', playerId: 'p1', resource: 'heat', value: 9 });
  const poppedOne = popUndoState(stack);
  assert.equal(poppedOne.stack.length, 0);
  assert.deepEqual(poppedOne.state, initial);

  // Varios pasos de generación, deshaciendo de a uno.
  let state = afterOne;
  stack = pushUndoState([initial], state);
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  stack = pushUndoState(stack, state);
  const afterGen1 = state;
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  stack = pushUndoState(stack, state);
  const afterGen2 = state;
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });

  const undo2 = popUndoState(stack);
  assert.deepEqual(undo2.state, afterGen2);
  stack = undo2.stack;
  const undo1 = popUndoState(stack);
  assert.deepEqual(undo1.state, afterGen1);
  stack = undo1.stack;
  const undo0 = popUndoState(stack);
  assert.deepEqual(undo0.state, afterOne);
  const undoInitial = popUndoState(undo0.stack);
  assert.deepEqual(undoInitial.state, initial);
  assert.equal(undoInitial.stack.length, 0);
  assert.equal(popUndoState(undoInitial.stack).state, null);
});

/* ── f. next-generation scope 'all' vs 'active' ──────────────────────── */

test("next-generation scope 'all' avanza todos los tableros; 'active' solo el activo", () => {
  let state = createInitialState();
  state = applyTMAction(state, { type: 'add-player' });
  const p2 = state.players[1] as TMPlayerBoard;
  state = setStock(state, 'p1', 'mc', 5, 2);
  state = setStock(state, p2.id, 'steel', 1, 3);
  const p2Before = structuredClone(state.players[1]);

  const allState = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  assert.equal(allState.generacion, 2);
  assert.equal(resourcesOf(allState, 'p1')?.mc.stock, 27); // 5 + 20 + 2
  assert.equal(resourcesOf(allState, p2.id)?.steel.stock, 4); // 1 + 3

  const activeState = applyTMAction(state, { type: 'next-generation', scope: 'active' });
  assert.equal(activeState.generacion, 2); // la mesa SIEMPRE +1
  assert.equal(resourcesOf(activeState, 'p1')?.mc.stock, 27); // p1 es el activo
  assert.deepEqual(activeState.players.find((p) => p.id === p2.id), p2Before); // p2 intacto

  // Con p2 activo, solo p2 avanza.
  const withActive2 = applyTMAction(state, { type: 'set-active-player', playerId: p2.id });
  const p1Before = structuredClone(withActive2.players[0]);
  const active2 = applyTMAction(withActive2, { type: 'next-generation', scope: 'active' });
  assert.deepEqual(active2.players.find((p) => p.id === 'p1'), p1Before);
  assert.equal(resourcesOf(active2, p2.id)?.steel.stock, 4);
  // Historial: UNA entrada por acción, con boardName si hay varios tableros.
  assert.equal(active2.history[0]?.label, 'Gen 1 → 2');
  assert.equal(active2.history[0]?.boardName, p2.name);
});

/* ── g. bordes ───────────────────────────────────────────────────────── */

test('bordes: clamp de stock, opción inválida, remove del único jugador y tope de 6', () => {
  // Stock clamp ≥ 0.
  let state = applyTMAction(createInitialState(), { type: 'adjust-stock', playerId: 'p1', resource: 'mc', delta: -3 });
  assert.equal(resourcesOf(state)?.mc.stock, 0);
  state = applyTMAction(state, { type: 'set-stock', playerId: 'p1', resource: 'titanium', value: -2 });
  assert.equal(resourcesOf(state)?.titanium.stock, 0);

  // Producción mc clamp ≥ -5.
  state = applyTMAction(state, { type: 'set-production', playerId: 'p1', resource: 'mc', value: -99 });
  assert.equal(resourcesOf(state)?.mc.production, -5);

  // Opción fuera de rango → no-op.
  const before = state;
  assert.equal(
    applyTMAction(state, { type: 'set-resource-option', playerId: 'p1', option: 'steelValue', value: 5 }),
    before,
  );
  assert.equal(
    applyTMAction(state, { type: 'set-resource-option', playerId: 'p1', option: 'plantCost', value: 9 }),
    before,
  );
  assert.equal(
    applyTMAction(state, { type: 'set-resource-option', playerId: 'p1', option: 'titaniumValue', value: 2 }),
    before,
  );

  // Remove del único jugador → no-op.
  assert.equal(applyTMAction(state, { type: 'remove-player', playerId: 'p1' }), before);

  // Add-player tope 6.
  let capped = state;
  for (let i = 0; i < 10; i++) {
    capped = applyTMAction(capped, { type: 'add-player' });
  }
  assert.equal(capped.players.length, TM_LIMITS.maxPlayers);
  // Y el sexto intento (el que excede) no agregó historial extra.
  const adds = capped.history.filter((entry) => entry.label.startsWith('Se sumó'));
  assert.equal(adds.length, 5);

  // set-active-player con id inexistente → no-op.
  assert.equal(
    applyTMAction(capped, { type: 'set-active-player', playerId: 'no-existe' }),
    capped,
  );
});

test('update-player: nombre vacío es no-op; corporation vacía pasa a null', () => {
  let state = applyTMAction(createInitialState(), {
    type: 'update-player',
    playerId: 'p1',
    patch: { corporation: '  Ecoline  ' },
  });
  assert.equal(state.players[0]?.corporation, 'Ecoline');

  state = applyTMAction(state, { type: 'update-player', playerId: 'p1', patch: { corporation: '   ' } });
  assert.equal(state.players[0]?.corporation, null);

  const before = state;
  assert.equal(
    applyTMAction(state, { type: 'update-player', playerId: 'p1', patch: { name: '   ' } }),
    before,
  );
});

test('reset vuelve al estado inicial con historial vacío', () => {
  let state = setStock(createInitialState(), 'p1', 'mc', 42);
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  const reset = applyTMAction(state, { type: 'reset' });
  assert.deepEqual(reset, createInitialState());
  assert.deepEqual(reset.history, []);
});

/* ── h. serialize / deserialize ──────────────────────────────────────── */

test('serialize/deserialize roundtrip conserva el estado', () => {
  let state = createInitialState();
  state = applyTMAction(state, { type: 'add-player' });
  state = setStock(state, 'p1', 'mc', 12, -3);
  state = applyTMAction(state, { type: 'next-generation', scope: 'all' });
  const raw = serializeTMState(state);
  assert.deepEqual(deserializeTMState(raw), state);
});

test('deserialize devuelve null ante basura, {} y null', () => {
  assert.equal(deserializeTMState(null), null);
  assert.equal(deserializeTMState(undefined), null);
  assert.equal(deserializeTMState(''), null);
  assert.equal(deserializeTMState('{}'), null);
  assert.equal(deserializeTMState('no es json {'), null);
  assert.equal(deserializeTMState('[1,2,3]'), null);
  assert.equal(deserializeTMState('{"version":2,"players":[]}'), null);
});

test('deserialize repara un estado recortado sin lanzar', () => {
  const repaired = deserializeTMState(
    JSON.stringify({
      version: 1,
      generacion: 7,
      players: [
        {
          id: 'p1',
          name: 'Tablero roto',
          resources: {
            mc: { stock: -4, production: -99 },
            steel: { stock: 3 },
            heat: 'no-es-numero',
          },
        },
      ],
      activePlayerId: 'desconocido',
    }),
  );
  assert.ok(repaired);
  assert.equal(repaired.generacion, 7);
  assert.equal(repaired.players.length, 1);
  const board = repaired.players[0] as TMPlayerBoard;
  assert.equal(board.name, 'Tablero roto');
  assert.equal(board.resources.mc.stock, 0); // clamp ≥ 0
  assert.equal(board.resources.mc.production, -5); // clamp mc ≥ -5
  assert.deepEqual(board.resources.steel, { stock: 3, production: 0 }); // clave faltante reparada
  assert.deepEqual(board.resources.heat, { stock: 0, production: 0 });
  assert.deepEqual(board.resources.plants, { stock: 0, production: 0 });
  assert.equal(board.vt, 20); // VT faltante → default
  assert.equal(repaired.activePlayerId, 'p1'); // activo inválido → primer tablero
  assert.deepEqual(repaired.history, []);
  // roundtrip del reparado también es estable.
  assert.deepEqual(deserializeTMState(serializeTMState(repaired)), repaired);
});

/* ── i. pushUndoState respeta el tope de 30 ──────────────────────────── */

test('pushUndoState recorta la pila a 30 conservando los más recientes', () => {
  let stack: TMGameState[] = [];
  const states: TMGameState[] = [];
  for (let i = 0; i < 40; i++) {
    const next = applyTMAction(createInitialState(), {
      type: 'set-vt',
      playerId: 'p1',
      value: 20 + i,
    });
    states.push(next);
    stack = pushUndoState(stack, next);
  }
  assert.equal(stack.length, TM_LIMITS.undoStackMax);
  assert.deepEqual(stack[0], states[states.length - TM_LIMITS.undoStackMax]);
  assert.deepEqual(stack[stack.length - 1], states[states.length - 1]);
  // No muta la pila original.
  const base: TMGameState[] = [];
  const pushed = pushUndoState(base, createInitialState());
  assert.equal(base.length, 0);
  assert.equal(pushed.length, 1);
});
