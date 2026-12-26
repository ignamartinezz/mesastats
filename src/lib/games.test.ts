/**
 * Tests de src/lib/games.ts: validación de metadata específica por juego,
 * construcción limpia de metadata para guardar y slugify.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  AVATAR_COLORS,
  buildMatchMetadata,
  buildResultMetadata,
  getGameFormConfig,
  slugify,
  validateGameMetadata,
} from './games.ts';

/* ── validateGameMetadata ────────────────────────────────────────────── */

test('catán: colores duplicados en la misma partida dan error', () => {
  const errors = validateGameMetadata('catan', { expansion_5_6: true }, [
    { playerId: 'a', metadata: { color: '#ef4444' } },
    { playerId: 'b', metadata: { color: '#ef4444' } },
  ]);
  assert.equal(errors.length, 1);
  assert.match(errors[0] ?? '', /colores/i);
});

test('catán: colores distintos y campos válidos pasan', () => {
  const errors = validateGameMetadata(
    'catan',
    { expansion_5_6: false },
    [
      { playerId: 'a', metadata: { color: '#ef4444', longest_road: true, largest_army: false, strategy: 'Oveja-Trigo-Piedra' } },
      { playerId: 'b', metadata: { color: '#3b82f6', strategy: '' } },
      { playerId: 'c', metadata: null },
    ],
  );
  assert.deepEqual(errors, []);
});

test('catán: estrategia demasiado larga da error', () => {
  const errors = validateGameMetadata('catan', null, [
    { playerId: 'a', metadata: { color: '#ef4444', strategy: 'x'.repeat(61) } },
    { playerId: 'b', metadata: { color: '#3b82f6' } },
  ]);
  assert.equal(errors.length, 1);
});

test('terraforming mars: mapa fuera de la lista da error', () => {
  const errors = validateGameMetadata('terraforming-mars', { map: 'Vastitas' }, [
    { playerId: 'a', metadata: null },
    { playerId: 'b', metadata: null },
  ]);
  assert.equal(errors.length, 1);
});

test('terraforming mars: generaciones fuera de rango dan error', () => {
  const bad = validateGameMetadata('terraforming-mars', { generations: 0 }, [
    { playerId: 'a', metadata: null },
    { playerId: 'b', metadata: null },
  ]);
  assert.equal(bad.length, 1);
  const bad2 = validateGameMetadata('terraforming-mars', { generations: 99 }, [
    { playerId: 'a', metadata: null },
    { playerId: 'b', metadata: null },
  ]);
  assert.equal(bad2.length, 1);
});

test('terraforming mars: caso válido pasa (mapa, generaciones y corporaciones)', () => {
  const errors = validateGameMetadata(
    'terraforming-mars',
    { map: 'Hellas', generations: 12 },
    [
      { playerId: 'a', metadata: { corporation: 'Teractor' } },
      { playerId: 'b', metadata: { corporation: '' } },
    ],
  );
  assert.deepEqual(errors, []);
});

test('splendor: contadores negativos dan error', () => {
  const errors = validateGameMetadata('splendor', null, [
    { playerId: 'a', metadata: { cards_count: -1, nobles_count: 2 } },
    { playerId: 'b', metadata: null },
  ]);
  assert.equal(errors.length, 1);
});

test('juego genérico: la metadata pasa sin validaciones específicas', () => {
  const errors = validateGameMetadata('la-campana', { lo_que_sea: 1 }, [
    { playerId: 'a', metadata: { cualquiera: 'cosa' } },
    { playerId: 'b', metadata: null },
  ]);
  assert.deepEqual(errors, []);
});

/* ── build*Metadata (blanqueo de claves) ─────────────────────────────── */

test('buildResultMetadata: conserva solo claves conocidas, recorta texto y coerciona', () => {
  const clean = buildResultMetadata('terraforming-mars', {
    corporation: '  Teractor ',
    color: '#ef4444', // no pertenece a TM: se descarta
    inyeccion: '<script>',
  });
  assert.deepEqual(clean, { corporation: 'Teractor' });
});

test('buildResultMetadata: catán conserva color, toggles y estrategia', () => {
  const clean = buildResultMetadata('catan', {
    color: '#22c55e',
    longest_road: true,
    largest_army: false,
    strategy: ' Puertos ',
    otra_cosa: 42,
  });
  assert.deepEqual(clean, { color: '#22c55e', longest_road: true, largest_army: false, strategy: 'Puertos' });
});

test('buildMatchMetadata: coerciona booleanos y números y descarta texto basura', () => {
  const clean = buildMatchMetadata('terraforming-mars', {
    map: 'Tharsis',
    generations: '12',
    expansion_5_6: 'no',
    junk: 'x',
  });
  assert.deepEqual(clean, { map: 'Tharsis', generations: 12 });
});

test('buildMatchMetadata: sin nada conocido devuelve objeto vacío', () => {
  assert.deepEqual(buildMatchMetadata('splendor', null), {});
  assert.deepEqual(buildMatchMetadata('desconocido', { a: 1 }), {});
});

/* ── config de formularios ───────────────────────────────────────────── */

test('getGameFormConfig: juegos conocidos tienen campos, los nuevos son genéricos', () => {
  assert.equal(getGameFormConfig('catan').playerFields.length, 4);
  assert.equal(getGameFormConfig('terraforming-mars').matchFields.length, 2);
  assert.equal(getGameFormConfig('splendor').playerFields.length, 2);
  assert.deepEqual(getGameFormConfig('juego-nuevo'), { matchFields: [], playerFields: [] });
});

test('la paleta de avatares tiene colores hex válidos y sin repetidos', () => {
  assert.ok(AVATAR_COLORS.length >= 12);
  for (const color of AVATAR_COLORS) {
    assert.match(color, /^#[0-9a-f]{6}$/);
  }
  assert.equal(new Set(AVATAR_COLORS).size, AVATAR_COLORS.length);
});

/* ── slugify ─────────────────────────────────────────────────────────── */

test('slugify: minúsculas, sin acentos ni puntuación, separado con guiones', () => {
  assert.equal(slugify('Terraforming Mars: Ares Expedition'), 'terraforming-mars-ares-expedition');
  assert.equal(slugify('¡Catan!'), 'catan');
  assert.equal(slugify('  La   Campana  '), 'la-campana');
  assert.equal(slugify('Café Muliú'), 'cafe-muliu');
  assert.equal(slugify('???'), '');
});
