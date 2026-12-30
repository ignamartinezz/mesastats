/**
 * Tests de src/lib/dune-imperium.ts (node --test): desempate oficial
 * (PV → Especia → Solari → Agua → Tropas), estadísticas nulas-tolerantes
 * (mezcla de partidas completas y mínimas, cero NaN), alcance por grupo,
 * schemas del contrato, validación cruzada de la mesa y builders.
 * Corré con: node --import ./scripts/register-hooks.mjs src/lib/dune-imperium.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  duneMatchMetadataSchema,
  duneResultMetadataSchema,
  duneTiebreakersSchema,
} from '../types/dune-imperium.ts';
import {
  DUNE_COLORS,
  DUNE_FACTIONS,
  DUNE_LEADERS,
  buildDuneMatchMetadata,
  buildDuneResultMetadata,
  computeDuneStats,
  leaderCatalogFor,
  rankDuneResults,
  validateDuneMatch,
  type DuneRankingInput,
} from './dune-imperium.ts';
import {
  applyStatsScope,
  computeRanking,
  StatsValidationError,
  type HistoryMatch,
  type HistoryResult,
} from './stats.ts';
import type { Player } from '../types/database.ts';

/* ── helpers ─────────────────────────────────────────────────────────── */

function result(
  playerId: string,
  score: number | null,
  rank: number,
  isWinner: boolean,
  metadata: Record<string, unknown> | null = null,
): HistoryResult {
  return { playerId, score, rank, isWinner, metadata };
}

function match(
  id: string,
  playedAt: string,
  results: HistoryResult[],
  overrides: Partial<HistoryMatch> = {},
): HistoryMatch {
  return {
    id,
    gameId: 'dune-game',
    playedAt,
    scoringMode: 'highest_wins',
    metadata: null,
    results,
    ...overrides,
  };
}

/** El panel de Dune muestra líderes por nombre de líder: no hace falta resolver jugadores. */
const NO_PLAYERS: Player[] = [];

/** Recorre el objeto: ningún número puede ser NaN ni ±Infinity (0/0, x/0). */
function assertNoNaN(value: unknown, path = 'stats'): void {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `${path} = ${value}: no puede ser NaN ni Infinity`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoNaN(item, `${path}[${index}]`));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) assertNoNaN(child, `${path}.${key}`);
  }
}

/* ── constantes y catálogo de líderes ────────────────────────────────── */

test('constantes Dune: colores, facciones y catálogo completo de líderes', () => {
  assert.deepEqual(DUNE_COLORS, ['Rojo', 'Azul', 'Verde', 'Amarillo']);
  assert.deepEqual(DUNE_FACTIONS, ['Emperador', 'Gremio Espacial', 'Bene Gesserit', 'Fremen']);
  assert.equal(DUNE_LEADERS.length, 23);
  assert.equal(DUNE_LEADERS.filter((l) => l.edition === 'Base' && l.expansion === null).length, 8);
  assert.equal(DUNE_LEADERS.filter((l) => l.edition === 'Base' && l.expansion === 'Rise of Ix').length, 6);
  assert.equal(DUNE_LEADERS.filter((l) => l.edition === 'Uprising' && l.expansion === null).length, 9);
  const names = DUNE_LEADERS.map((l) => l.name);
  assert.ok(names.includes('Paul Atreides'));
  assert.ok(names.includes('Glossu "La Bestia" Rabban'));
  assert.ok(names.includes('Ilban Richese'));
  assert.ok(names.includes('Vizconde Hundro Moritani'));
  assert.ok(names.includes("Muad'Dib"));
  assert.ok(names.includes('Lady Margot Fenring'));
});

test('leaderCatalogFor: Base suma Ix si está activa; Uprising va sola', () => {
  assert.equal(leaderCatalogFor(undefined, []).length, 8);
  assert.equal(leaderCatalogFor('Base', []).length, 8);
  const conIx = leaderCatalogFor('Base', ['Rise of Ix', 'Immortality']);
  assert.equal(conIx.length, 14);
  assert.ok(conIx.some((l) => l.name === 'Archiduque Armand Ecaz'));
  assert.equal(leaderCatalogFor('Base', ['Immortality', 'Bloodlines']).length, 8, 'sin Ix no suma nada');
  const uprising = leaderCatalogFor('Uprising', ['Rise of Ix']);
  assert.equal(uprising.length, 9);
  assert.ok(uprising.every((l) => l.edition === 'Uprising'));
  assert.equal(leaderCatalogFor(undefined, ['Rise of Ix']).length, 14, 'sin dato de edición + Ix activa');
});

/* ── desempate oficial (rankDuneResults) ─────────────────────────────── */

test('desempate Dune: la Especia define cuando dos jugadores igualan en PV', () => {
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 5 } },
    { playerId: 'b', score: 10, metadata: { tb_spice: 2 } },
    { playerId: 'c', score: 9, metadata: null },
  ]);
  assert.deepEqual(ranked, [
    { playerId: 'a', rank: 1, isWinner: true },
    { playerId: 'b', rank: 2, isWinner: false },
    { playerId: 'c', rank: 3, isWinner: false },
  ]);
});

test('desempate Dune: mismos PV y Especia → define el Solari', () => {
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 5, tb_solari: 7 } },
    { playerId: 'b', score: 10, metadata: { tb_spice: 5, tb_solari: 3 } },
  ]);
  assert.deepEqual(ranked, [
    { playerId: 'a', rank: 1, isWinner: true },
    { playerId: 'b', rank: 2, isWinner: false },
  ]);
});

test('desempate Dune: PV, Especia y Solari iguales → define el Agua (claves planas o anidadas)', () => {
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 5, tb_solari: 7, tb_water: 4 } },
    { playerId: 'b', score: 10, metadata: { tiebreakers: { spice: 5, solari: 7, water: 1 } } },
  ]);
  assert.deepEqual(ranked, [
    { playerId: 'a', rank: 1, isWinner: true },
    { playerId: 'b', rank: 2, isWinner: false },
  ]);
});

test('desempate Dune: PV, Especia, Solari y Agua iguales → definen las Tropas (metadata construida)', () => {
  const metaGanador = buildDuneResultMetadata({ tb_spice: 5, tb_solari: 7, tb_water: 4, tb_troops: 6 });
  const metaPerdedor = buildDuneResultMetadata({ tb_spice: 5, tb_solari: 7, tb_water: 4, tb_troops: 2 });
  assert.deepEqual(metaGanador.tiebreakers, { spice: 5, solari: 7, water: 4, troops: 6 });
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10, metadata: metaGanador },
    { playerId: 'b', score: 10, metadata: metaPerdedor },
  ]);
  assert.deepEqual(ranked, [
    { playerId: 'a', rank: 1, isWinner: true },
    { playerId: 'b', rank: 2, isWinner: false },
  ]);
});

test('desempate Dune: empate exacto en PV sin recursos → mismo rank (1,1,3) y ganan ambos', () => {
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10 },
    { playerId: 'b', score: 10 },
    { playerId: 'c', score: 8 },
  ]);
  assert.deepEqual(ranked, [
    { playerId: 'a', rank: 1, isWinner: true },
    { playerId: 'b', rank: 1, isWinner: true },
    { playerId: 'c', rank: 3, isWinner: false },
  ]);
});

test('desempate Dune: empate total con recursos idénticos también comparte posición', () => {
  const ranked = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 5, tb_solari: 1 } },
    { playerId: 'b', score: 10, metadata: { tb_spice: 5, tb_solari: 1 } },
  ]);
  assert.deepEqual(ranked.map((r) => r.rank), [1, 1]);
  assert.deepEqual(ranked.map((r) => r.isWinner), [true, true]);
});

test('desempate Dune: recurso ausente no aporta (vale 0 en la comparación)', () => {
  const conEspecia = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 5 } },
    { playerId: 'b', score: 10, metadata: null },
  ]);
  assert.deepEqual(conEspecia.map((r) => r.playerId), ['a', 'b']);
  assert.deepEqual(conEspecia.map((r) => r.rank), [1, 2]);

  const especiaEnCero = rankDuneResults([
    { playerId: 'a', score: 10, metadata: { tb_spice: 0 } },
    { playerId: 'b', score: 10, metadata: null },
  ]);
  assert.deepEqual(especiaEnCero.map((r) => r.rank), [1, 1], '0 cargado = 0 sin cargar: empate total');
});

test('desempate Dune: isWinnerOverride decide los empates totales', () => {
  const conOverride = rankDuneResults([
    { playerId: 'a', score: 10, isWinnerOverride: true },
    { playerId: 'b', score: 10, isWinnerOverride: false },
  ]);
  assert.deepEqual(conOverride.map((r) => [r.playerId, r.rank, r.isWinner]), [
    ['a', 1, true],
    ['b', 1, false],
  ]);

  const sinOverride = rankDuneResults([
    { playerId: 'a', score: 10, isWinnerOverride: null },
    { playerId: 'b', score: 10 },
  ]);
  assert.deepEqual(sinOverride.map((r) => r.isWinner), [true, true], 'null = no marcado: ganan ambos');
});

test('ranking Dune: mismos StatsValidationError que computeRanking (<2, repetidos, score faltante)', () => {
  const tooFew: DuneRankingInput[] = [{ playerId: 'a', score: 5 }];
  assert.throws(
    () => rankDuneResults(tooFew),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Se necesitan al menos 2 jugadores por partida.',
  );
  assert.throws(
    () => computeRanking([{ playerId: 'a', score: 5 }], 'highest_wins'),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Se necesitan al menos 2 jugadores por partida.',
  );

  assert.throws(
    () => rankDuneResults([{ playerId: 'a', score: 5 }, { playerId: 'a', score: 6 }]),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Hay jugadores repetidos en la partida.',
  );
  assert.throws(
    () => computeRanking([{ playerId: 'a', score: 5 }, { playerId: 'a', score: 6 }], 'highest_wins'),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Hay jugadores repetidos en la partida.',
  );

  assert.throws(
    () => rankDuneResults([{ playerId: 'a', score: 5 }, { playerId: 'b', score: null }]),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Faltan puntajes: completá el puntaje de todos los jugadores.',
  );
  assert.throws(
    () => computeRanking([{ playerId: 'a', score: 5 }, { playerId: 'b', score: null }], 'highest_wins'),
    (error: unknown) => error instanceof StatsValidationError && error.message === 'Faltan puntajes: completá el puntaje de todos los jugadores.',
  );
});

/* ── estadísticas (computeDuneStats) ─────────────────────────────────── */

/** Dos partidas completas y tres mínimas (solo PV), con récord empatado a 15. */
const mixedHistory: HistoryMatch[] = [
  match(
    'd1',
    '2026-01-01T00:00:00.000Z',
    [
      result('a', 12, 1, true, {
        leader: 'Paul Atreides',
        color: 'Rojo',
        alliances: ['Emperador'],
        swordmaster: true,
        high_council: false,
        tiebreakers: { spice: 5 },
      }),
      result('b', 10, 2, false, {
        leader: 'Archiduque Armand Ecaz',
        color: 'Azul',
        alliances: ['Bene Gesserit'],
        swordmaster: false,
        high_council: false,
      }),
    ],
    { metadata: { edition: 'Base', expansions: ['Rise of Ix'], rounds: 10 } },
  ),
  match(
    'd2',
    '2026-01-02T00:00:00.000Z',
    [
      result('b', 11, 1, true, {
        leader: "Muad'Dib",
        color: 'Verde',
        alliances: ['Fremen', 'Bene Gesserit'],
        swordmaster: false,
        high_council: true,
      }),
      result('c', 9, 2, false, {
        leader: 'Lady Jessica',
        color: 'Amarillo',
        alliances: ['Fremen'],
      }),
    ],
    { metadata: { edition: 'Uprising', expansions: ['Immortality'] } },
  ),
  match('d3', '2026-01-03T00:00:00.000Z', [result('c', 15, 1, true, null), result('a', 8, 2, false, null)]),
  match('d4', '2026-01-04T00:00:00.000Z', [result('d', 12, 1, true, null), result('c', 11, 2, false, null)], {
    metadata: {},
  }),
  match('d5', '2026-01-05T00:00:00.000Z', [result('a', 15, 1, true, null), result('e', 7, 2, false, null)]),
];

test('estadísticas Dune: mezcla de completas y mínimas, sin NaN ni divisiones por cero', () => {
  const stats = computeDuneStats(mixedHistory, NO_PLAYERS);

  // las mínimas cuentan para el total, el promedio de ganadores y el récord
  assert.equal(stats.totalMatches, 5);
  assert.ok(Math.abs((stats.avgWinnerScore ?? 0) - 13) < 1e-9, '(12+11+15+12+15)/5 = 13');
  assert.equal(stats.avgRounds, 10, 'solo d1 cargó rondas');
  assert.deepEqual(stats.recordScore, { score: 15, playerId: 'a', playedAt: '2026-01-05T00:00:00.000Z' }, '15 empatado: gana el más reciente');

  // líderes: solo de partidas completas
  assert.equal(stats.leaders.length, 4);
  assert.deepEqual(stats.leaders.find((l) => l.leader === 'Paul Atreides'), {
    leader: 'Paul Atreides',
    played: 1,
    wins: 1,
    winrate: 1,
    avgScore: 12,
  });
  assert.deepEqual(stats.leaders.find((l) => l.leader === 'Archiduque Armand Ecaz'), {
    leader: 'Archiduque Armand Ecaz',
    played: 1,
    wins: 0,
    winrate: 0,
    avgScore: 10,
  });
  assert.deepEqual(stats.leaders.find((l) => l.leader === "Muad'Dib"), {
    leader: "Muad'Dib",
    played: 1,
    wins: 1,
    winrate: 1,
    avgScore: 11,
  });
  assert.deepEqual(stats.leaders.find((l) => l.leader === 'Lady Jessica'), {
    leader: 'Lady Jessica',
    played: 1,
    wins: 0,
    winrate: 0,
    avgScore: 9,
  });

  assert.deepEqual(stats.editions.find((e) => e.edition === 'Base'), { edition: 'Base', played: 1 });
  assert.deepEqual(stats.editions.find((e) => e.edition === 'Uprising'), { edition: 'Uprising', played: 1 });
  assert.deepEqual(stats.expansions.find((e) => e.expansion === 'Rise of Ix'), { expansion: 'Rise of Ix', played: 1 });
  assert.deepEqual(stats.expansions.find((e) => e.expansion === 'Immortality'), { expansion: 'Immortality', played: 1 });

  assert.deepEqual(stats.alliances.find((f) => f.faction === 'Emperador'), {
    faction: 'Emperador',
    playedWithAlliance: 1,
    winsWithAlliance: 1,
    winrateWithAlliance: 1,
  });
  assert.deepEqual(stats.alliances.find((f) => f.faction === 'Bene Gesserit'), {
    faction: 'Bene Gesserit',
    playedWithAlliance: 2,
    winsWithAlliance: 1,
    winrateWithAlliance: 0.5,
  });
  assert.deepEqual(stats.alliances.find((f) => f.faction === 'Fremen'), {
    faction: 'Fremen',
    playedWithAlliance: 2,
    winsWithAlliance: 1,
    winrateWithAlliance: 0.5,
  });

  // flags: solo resultados con el dato cargado (true o false explícito)
  assert.deepEqual(stats.swordmaster, { matchesWithData: 3, winsWith: 1, winrateWith: 1 / 3 });
  assert.deepEqual(stats.highCouncil, { matchesWithData: 3, winsWith: 1, winrateWith: 1 / 3 });

  assert.deepEqual(stats.colors.find((c) => c.color === 'Rojo'), { color: 'Rojo', played: 1, wins: 1, winrate: 1 });
  assert.deepEqual(stats.colors.find((c) => c.color === 'Azul'), { color: 'Azul', played: 1, wins: 0, winrate: 0 });
  assert.deepEqual(stats.colors.find((c) => c.color === 'Verde'), { color: 'Verde', played: 1, wins: 1, winrate: 1 });
  assert.deepEqual(stats.colors.find((c) => c.color === 'Amarillo'), { color: 'Amarillo', played: 1, wins: 0, winrate: 0 });

  assertNoNaN(stats, 'stats');
});

test('estadísticas Dune: historial vacío → todo null o vacío, nunca NaN', () => {
  const stats = computeDuneStats([], NO_PLAYERS);
  assert.equal(stats.totalMatches, 0);
  assert.equal(stats.avgWinnerScore, null);
  assert.equal(stats.avgRounds, null);
  assert.equal(stats.recordScore, null);
  assert.deepEqual(stats.leaders, []);
  assert.deepEqual(stats.editions, []);
  assert.deepEqual(stats.expansions, []);
  assert.deepEqual(stats.alliances, []);
  assert.deepEqual(stats.swordmaster, { matchesWithData: 0, winsWith: 0, winrateWith: null });
  assert.deepEqual(stats.highCouncil, { matchesWithData: 0, winsWith: 0, winrateWith: null });
  assert.deepEqual(stats.colors, []);
  assertNoNaN(stats, 'stats');
});

/* ── alcance (applyStatsScope + computeDuneStats) ────────────────────── */

const scopedHistory: HistoryMatch[] = [
  match(
    'h1',
    '2026-02-01T00:00:00.000Z',
    [result('a', 10, 1, true, { leader: 'Paul Atreides', color: 'Rojo' }), result('b', 8, 2, false, null)],
    { groupId: 'g1', metadata: { edition: 'Base', rounds: 10 } },
  ),
  match('h2', '2026-02-02T00:00:00.000Z', [result('b', 12, 1, true, null), result('a', 9, 2, false, null)], {
    groupId: 'g1',
  }),
  match('h3', '2026-02-03T00:00:00.000Z', [result('c', 9, 1, true, { leader: "Muad'Dib" }), result('d', 7, 2, false, null)], {
    groupId: 'g2',
    metadata: { edition: 'Uprising' },
  }),
  match('h4', '2026-02-04T00:00:00.000Z', [result('a', 7, 1, true, null), result('b', 6, 2, false, null)], {
    groupId: null,
  }),
  match('h5', '2026-02-05T00:00:00.000Z', [result('d', 6, 1, true, null), result('c', 5, 2, false, null)]),
];

test('estadísticas Dune: alcance de grupo cuenta solo las partidas de ese grupo', () => {
  const stats = computeDuneStats(applyStatsScope(scopedHistory, { groupId: 'g1' }), NO_PLAYERS);
  assert.equal(stats.totalMatches, 2);
  assert.ok(Math.abs((stats.avgWinnerScore ?? 0) - 11) < 1e-9, '(10+12)/2');
  assert.equal(stats.leaders.length, 1, 'Muad\'Dib quedó afuera: es de g2');
  assert.deepEqual(stats.leaders[0], { leader: 'Paul Atreides', played: 1, wins: 1, winrate: 1, avgScore: 10 });
  assert.deepEqual(stats.recordScore, { score: 12, playerId: 'b', playedAt: '2026-02-02T00:00:00.000Z' });
  assert.equal(stats.avgRounds, 10);
  assert.deepEqual(stats.editions, [{ edition: 'Base', played: 1 }]);
});

test('estadísticas Dune: alcance standalone cuenta solo las sueltas (null o sin groupId)', () => {
  const stats = computeDuneStats(applyStatsScope(scopedHistory, 'standalone'), NO_PLAYERS);
  assert.equal(stats.totalMatches, 2);
  assert.ok(Math.abs((stats.avgWinnerScore ?? 0) - 6.5) < 1e-9, '(7+6)/2');
  assert.deepEqual(stats.leaders, []);
  assert.deepEqual(stats.recordScore, { score: 7, playerId: 'a', playedAt: '2026-02-04T00:00:00.000Z' });
});

test('estadísticas Dune: alcance all ve todo el historial', () => {
  const stats = computeDuneStats(applyStatsScope(scopedHistory, 'all'), NO_PLAYERS);
  assert.equal(stats.totalMatches, 5);
  assert.equal(stats.leaders.length, 2);
});

/* ── schemas del contrato ────────────────────────────────────────────── */

test('schema tiebreakers: rechaza negativos y decimales, acepta enteros ≥ 0', () => {
  assert.equal(duneTiebreakersSchema.safeParse({ spice: -1 }).success, false);
  assert.equal(duneTiebreakersSchema.safeParse({ spice: 1.5 }).success, false);
  assert.equal(duneTiebreakersSchema.safeParse({ troops: -0.5 }).success, false);
  assert.equal(duneTiebreakersSchema.safeParse({ spice: 3, solari: 0 }).success, true);
  assert.equal(duneTiebreakersSchema.safeParse({}).success, true);
});

test('schema metadata de partida: rondas enteras 0-30, edición y expansiones válidas; mínima acepta', () => {
  assert.equal(duneMatchMetadataSchema.safeParse({ rounds: -2 }).success, false);
  assert.equal(duneMatchMetadataSchema.safeParse({ rounds: 2.5 }).success, false);
  assert.equal(duneMatchMetadataSchema.safeParse({ rounds: 31 }).success, false);
  assert.equal(duneMatchMetadataSchema.safeParse({ edition: 'Mixta' }).success, false);
  assert.equal(duneMatchMetadataSchema.safeParse({ expansions: ['Choice of Ix'] }).success, false);
  assert.equal(
    duneMatchMetadataSchema.safeParse({ edition: 'Base', expansions: ['Rise of Ix', 'Bloodlines'], rounds: 10 }).success,
    true,
  );
  assert.equal(duneMatchMetadataSchema.safeParse({}).success, true, 'partida mínima: metadata vacía');
});

test('schema metadata de resultado: color válido, alianzas reales, líder ≤ 60; mínima acepta', () => {
  assert.equal(duneResultMetadataSchema.safeParse({ color: 'Violeta' }).success, false);
  assert.equal(duneResultMetadataSchema.safeParse({ alliances: ['Harkonnen'] }).success, false);
  assert.equal(duneResultMetadataSchema.safeParse({ tiebreakers: { spice: -1 } }).success, false);
  assert.equal(duneResultMetadataSchema.safeParse({ leader: 'x'.repeat(61) }).success, false);
  assert.equal(
    duneResultMetadataSchema.safeParse({
      leader: 'Paul Atreides',
      color: 'Rojo',
      alliances: ['Emperador', 'Fremen'],
      swordmaster: true,
      high_council: false,
      tiebreakers: { water: 2 },
    }).success,
    true,
  );
  assert.equal(duneResultMetadataSchema.safeParse({}).success, true, 'resultado mínimo: metadata vacía');
});

/* ── validación cruzada (validateDuneMatch) ──────────────────────────── */

test('validación Dune: todo ausente → sin issues', () => {
  assert.deepEqual(
    validateDuneMatch(null, [
      { playerId: 'a', metadata: null },
      { playerId: 'b', metadata: null },
    ]),
    [],
  );
  assert.deepEqual(
    validateDuneMatch({}, [
      { playerId: 'a', metadata: {} },
      { playerId: 'b', metadata: {} },
    ]),
    [],
  );
});

test('validación Dune: color repetido y líder repetido en la mesa → issue', () => {
  const colorDup = validateDuneMatch(null, [
    { playerId: 'a', metadata: { color: 'Rojo' } },
    { playerId: 'b', metadata: { color: 'Rojo' } },
  ]);
  assert.ok(colorDup.includes('Hay colores de Dune repetidos en la misma partida.'));

  const leaderDup = validateDuneMatch(null, [
    { playerId: 'a', metadata: { leader: 'Paul Atreides' } },
    { playerId: 'b', metadata: { leader: 'Paul Atreides' } },
  ]);
  assert.ok(leaderDup.includes('Hay líderes repetidos en la misma partida.'));
});

test('validación Dune: líderes vacíos no cuentan como repetidos', () => {
  const issues = validateDuneMatch(null, [
    { playerId: 'a', metadata: { leader: '' } },
    { playerId: 'b', metadata: { leader: '   ' } },
  ]);
  assert.deepEqual(issues, [], 'ambos sin líder cargado no es repetición ni error de schema');
});

test('validación Dune: valores que no parsean → issues en español', () => {
  const issues = validateDuneMatch(
    { edition: 'Mixta', rounds: 3.5 },
    [
      { playerId: 'a', metadata: { color: 'Violeta', tb_spice: -5 } },
      { playerId: 'b', metadata: { alliances: ['Harkonnen'] } },
    ],
  );
  assert.ok(issues.includes('La edición de Dune tiene que ser Base o Uprising.'));
  assert.ok(issues.includes('Las rondas de Dune tienen que ser un número entero entre 0 y 30.'));
  assert.ok(issues.includes('El color de Dune tiene que ser Rojo, Azul, Verde o Amarillo.'));
  assert.ok(issues.includes('La especia de desempate tiene que ser un número entero mayor o igual a 0.'));
  assert.ok(issues.includes('Las alianzas de Dune tienen que ser Emperador, Gremio Espacial, Bene Gesserit o Fremen.'));
});

test('validación Dune: strings numéricos y junk no molestan', () => {
  const issues = validateDuneMatch(
    { rounds: '10' },
    [
      { playerId: 'a', metadata: { tb_solari: '3', leader: '  Paul Atreides  ', junk: 'x' } },
      { playerId: 'b', metadata: { color: 'Azul' } },
    ],
  );
  assert.deepEqual(issues, []);
});

/* ── builders ────────────────────────────────────────────────────────── */

test('builder de metadata de partida: claves planas, junk afuera, inválidos descartados', () => {
  assert.deepEqual(buildDuneMatchMetadata(null), {});
  assert.deepEqual(buildDuneMatchMetadata({}), {});
  assert.deepEqual(
    buildDuneMatchMetadata({
      junk: 'x',
      edition: 'Base',
      expansions: ['Rise of Ix', 'Basura', 'Rise of Ix'],
      rounds: '10',
    }),
    { edition: 'Base', expansions: ['Rise of Ix'], rounds: 10 },
  );
  assert.deepEqual(buildDuneMatchMetadata({ edition: 'Mixta', rounds: -1 }), {});
  assert.deepEqual(buildDuneMatchMetadata({ rounds: 3.5 }), {});
  assert.deepEqual(buildDuneMatchMetadata({ rounds: 0 }), { rounds: 0 }, '0 rondas es un valor válido');
});

test('builder de metadata de resultado: tb_* → anidadas, trim, inválidos afuera, false se conserva', () => {
  assert.deepEqual(buildDuneResultMetadata(null), {});
  assert.deepEqual(
    buildDuneResultMetadata({ tb_spice: 5, tb_troops: 0, tb_solari: -3, tb_water: 2.5 }),
    { tiebreakers: { spice: 5, troops: 0 } },
    'negativos y decimales se descartan; 0 es válido',
  );
  assert.deepEqual(
    buildDuneResultMetadata({
      leader: '  Paul Atreides  ',
      color: 'Violeta',
      alliances: ['Emperador', 'Fremen', 'Basura'],
      swordmaster: false,
      high_council: 'si',
    }),
    { leader: 'Paul Atreides', alliances: ['Emperador', 'Fremen'], swordmaster: false },
  );
  assert.deepEqual(buildDuneResultMetadata({ leader: '   ' }), {});
  assert.deepEqual(buildDuneResultMetadata({ tiebreakers: { solari: 2 } }), { tiebreakers: { solari: 2 } }, 'anidadas pasan directo');
});

test('builders: la salida siempre parsea con el schema del contrato', () => {
  const built = buildDuneResultMetadata({
    tb_spice: 5,
    tb_solari: 7,
    tb_water: 4,
    tb_troops: 6,
    leader: '  Lady Margot Fenring  ',
    color: 'Amarillo',
    alliances: ['Fremen'],
    swordmaster: true,
    high_council: false,
    junk: 1,
  });
  assert.equal(duneResultMetadataSchema.safeParse(built).success, true);

  const matchBuilt = buildDuneMatchMetadata({ edition: 'Uprising', expansions: ['Immortality'], rounds: 12, junk: true });
  assert.equal(duneMatchMetadataSchema.safeParse(matchBuilt).success, true);
});
