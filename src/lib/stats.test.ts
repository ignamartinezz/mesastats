/**
 * Tests unitarios de src/lib/stats.ts (node --test, sin dependencias).
 *
 * Cubre lo exigido por la spec: ranking ponderado por tamaño de mesa,
 * winrates, empates, rachas, némesis/rivales, insights por juego y el
 * alcance de estadísticas por grupo (applyStatsScope).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MIN_SHARED_FOR_NEMESIS,
  applyStatsScope,
  buildCumulativeWins,
  catanInsights,
  computeGameSummary,
  computeHeadToHeads,
  computeLeaderboard,
  computeNemesisReports,
  computeRanking,
  scoreHistogram,
  splendorInsights,
  streaksFromTimeline,
  terraformingMarsInsights,
  weightedPointsForMatch,
  StatsValidationError,
  type HistoryMatch,
  type HistoryResult,
} from './stats.ts';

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
    gameId: 'g1',
    playedAt,
    scoringMode: 'highest_wins',
    metadata: null,
    results,
    ...overrides,
  };
}

/* ── computeRanking ──────────────────────────────────────────────────── */

test('ranking highest_wins: ordena por puntaje descendente y marca ganador', () => {
  const ranked = computeRanking(
    [
      { playerId: 'a', score: 7 },
      { playerId: 'b', score: 10 },
      { playerId: 'c', score: 8 },
    ],
    'highest_wins',
  );
  const byId = new Map(ranked.map((r) => [r.playerId, r]));
  assert.equal(byId.get('b')?.rank, 1);
  assert.equal(byId.get('b')?.isWinner, true);
  assert.equal(byId.get('c')?.rank, 2);
  assert.equal(byId.get('c')?.isWinner, false);
  assert.equal(byId.get('a')?.rank, 3);
  assert.equal(byId.get('a')?.isWinner, false);
});

test('ranking highest_wins: empate en la cima comparten el 1°, ambos ganan y el siguiente es 3°', () => {
  const ranked = computeRanking(
    [
      { playerId: 'a', score: 10 },
      { playerId: 'b', score: 10 },
      { playerId: 'c', score: 8 },
    ],
    'highest_wins',
  );
  const byId = new Map(ranked.map((r) => [r.playerId, r]));
  assert.equal(byId.get('a')?.rank, 1);
  assert.equal(byId.get('a')?.isWinner, true);
  assert.equal(byId.get('b')?.rank, 1);
  assert.equal(byId.get('b')?.isWinner, true);
  assert.equal(byId.get('c')?.rank, 3);
  assert.equal(byId.get('c')?.isWinner, false);
});

test('ranking: el override manual rompe un empate a favor del marcado', () => {
  const ranked = computeRanking(
    [
      { playerId: 'a', score: 10, isWinnerOverride: true },
      { playerId: 'b', score: 10, isWinnerOverride: false },
    ],
    'highest_wins',
  );
  const byId = new Map(ranked.map((r) => [r.playerId, r]));
  assert.equal(byId.get('a')?.isWinner, true);
  assert.equal(byId.get('b')?.isWinner, false);
});

test('ranking lowest_wins: gana el puntaje más bajo', () => {
  const ranked = computeRanking(
    [
      { playerId: 'a', score: 30 },
      { playerId: 'b', score: 25 },
    ],
    'lowest_wins',
  );
  const byId = new Map(ranked.map((r) => [r.playerId, r]));
  assert.equal(byId.get('b')?.rank, 1);
  assert.equal(byId.get('b')?.isWinner, true);
  assert.equal(byId.get('a')?.rank, 2);
});

test('ranking winner_only: el marcado manualmente gana y el resto va detrás', () => {
  const ranked = computeRanking(
    [
      { playerId: 'a', score: null, isWinnerOverride: false },
      { playerId: 'b', score: null, isWinnerOverride: true },
      { playerId: 'c', score: null },
    ],
    'winner_only',
  );
  const byId = new Map(ranked.map((r) => [r.playerId, r]));
  assert.equal(byId.get('b')?.rank, 1);
  assert.equal(byId.get('b')?.isWinner, true);
  assert.equal(byId.get('a')?.rank, 2);
  assert.equal(byId.get('a')?.isWinner, false);
  assert.equal(byId.get('c')?.rank, 3);
});

test('ranking: exige al menos 2 jugadores', () => {
  assert.throws(() => computeRanking([{ playerId: 'a', score: 5 }], 'highest_wins'), StatsValidationError);
});

test('ranking: rechaza jugadores repetidos', () => {
  assert.throws(
    () =>
      computeRanking(
        [
          { playerId: 'a', score: 5 },
          { playerId: 'a', score: 6 },
        ],
        'highest_wins',
      ),
    StatsValidationError,
  );
});

test('ranking: rechaza puntajes faltantes en modos con puntaje', () => {
  assert.throws(
    () =>
      computeRanking(
        [
          { playerId: 'a', score: 5 },
          { playerId: 'b', score: null },
        ],
        'highest_wins',
      ),
    StatsValidationError,
  );
});

test('ranking winner_only: exige al menos un ganador marcado', () => {
  assert.throws(
    () =>
      computeRanking(
        [
          { playerId: 'a', score: null },
          { playerId: 'b', score: null },
        ],
        'winner_only',
      ),
    StatsValidationError,
  );
});

/* ── puntos ponderados ───────────────────────────────────────────────── */

test('puntos ponderados: mesa de 2 → 100 para el 1°, 0 para el 2°', () => {
  assert.equal(weightedPointsForMatch(2, 1), 100);
  assert.equal(weightedPointsForMatch(2, 2), 0);
});

test('puntos ponderados: mesa de 3 (100/50/0) y mesa de 4 (100/66,7/33,3/0)', () => {
  assert.equal(weightedPointsForMatch(3, 1), 100);
  assert.equal(weightedPointsForMatch(3, 2), 50);
  assert.equal(weightedPointsForMatch(3, 3), 0);
  assert.equal(weightedPointsForMatch(4, 1), 100);
  assert.ok(Math.abs(weightedPointsForMatch(4, 2) - 200 / 3) < 1e-9);
  assert.ok(Math.abs(weightedPointsForMatch(4, 3) - 100 / 3) < 1e-9);
  assert.equal(weightedPointsForMatch(4, 4), 0);
});

test('puntos ponderados: mesas de menos de 2 jugadores no suman', () => {
  assert.equal(weightedPointsForMatch(1, 1), 0);
  assert.equal(weightedPointsForMatch(0, 1), 0);
});

/* ── leaderboard ─────────────────────────────────────────────────────── */

const leaderboardMatches: HistoryMatch[] = [
  match('m1', '2026-01-10T00:00:00.000Z', [
    result('a', 10, 1, true),
    result('b', 8, 2, false),
    result('c', 7, 3, false),
  ]),
  match('m2', '2026-01-11T00:00:00.000Z', [
    result('b', 12, 1, true),
    result('a', 9, 2, false),
  ]),
  match('m3', '2026-01-12T00:00:00.000Z', [
    result('c', 15, 1, true),
    result('a', 14, 2, false),
    result('b', 13, 3, false),
  ]),
  match('m4', '2026-01-13T00:00:00.000Z', [
    result('a', 11, 1, true),
    result('c', 9, 2, false),
  ]),
  match('m5', '2026-01-14T00:00:00.000Z', [
    result('a', 13, 1, true),
    result('b', 10, 2, false),
  ]),
];

test('leaderboard: partidas, victorias, winrate, podios y puntos ponderados', () => {
  const rows = computeLeaderboard(leaderboardMatches);
  assert.deepEqual(rows.map((r) => r.playerId), ['a', 'b', 'c'], 'ordena por puntos ponderados');
  const a = rows[0];
  assert.equal(a?.played, 5);
  assert.equal(a?.wins, 3);
  assert.equal(a?.winrate, 0.6);
  // podios de a: m1 (1° de 3), m3 (2° de 3), m4 y m5 (ganador de 2); m2 (2° de 2) no cuenta.
  assert.equal(a?.podiums, 4);
  // puntos de a: m1 100 + m2 0 + m3 50 + m4 100 + m5 100 = 350
  assert.equal(a?.weightedPoints, 350);
  assert.equal(a?.weightedAvg, 70);
  const b = rows[1];
  assert.equal(b?.podiums, 3);
  assert.equal(b?.weightedPoints, 150);
  const c = rows[2];
  assert.equal(c?.podiums, 2);
  assert.equal(c?.weightedPoints, 100);
});

test('leaderboard: racha actual y mejor racha', () => {
  const rows = computeLeaderboard(leaderboardMatches);
  const byId = new Map(rows.map((r) => [r.playerId, r]));
  // a: perdió m2 y m3, ganó m4 y m5 → racha actual 2 victorias, mejor 2.
  assert.deepEqual(byId.get('a')?.currentStreak, { type: 'win', count: 2 });
  assert.equal(byId.get('a')?.bestStreak, 2);
  // b: ganó m2, perdió m3 y m5 → racha actual 2 derrotas, mejor 1.
  assert.deepEqual(byId.get('b')?.currentStreak, { type: 'loss', count: 2 });
  assert.equal(byId.get('b')?.bestStreak, 1);
});

test('streaksFromTimeline: casos puros', () => {
  assert.deepEqual(streaksFromTimeline(['win', 'win', 'loss', 'win', 'win', 'win']), {
    current: { type: 'win', count: 3 },
    best: 3,
  });
  assert.deepEqual(streaksFromTimeline(['loss', 'loss']), { current: { type: 'loss', count: 2 }, best: 0 });
  assert.deepEqual(streaksFromTimeline([]), { current: { type: 'none', count: 0 }, best: 0 });
});

/* ── némesis y rivales ───────────────────────────────────────────────── */

const nemesisMatches: HistoryMatch[] = [
  match('n1', '2026-02-01T00:00:00.000Z', [
    result('a', 10, 1, true),
    result('b', 8, 2, false),
    result('c', 7, 3, false),
  ]),
  match('n2', '2026-02-02T00:00:00.000Z', [
    result('b', 12, 1, true),
    result('a', 9, 2, false),
  ]),
  match('n3', '2026-02-03T00:00:00.000Z', [
    result('b', 11, 1, true),
    result('a', 9, 2, false),
  ]),
  match('n4', '2026-02-04T00:00:00.000Z', [
    result('c', 13, 1, true),
    result('a', 10, 2, false),
    result('b', 9, 3, false),
  ]),
];

test('némesis: contra quién se pierde más seguido, y rival al revés', () => {
  const reports = computeNemesisReports(nemesisMatches);
  const byId = new Map(reports.map((r) => [r.playerId, r]));

  // a vs b: 4 partidas compartidas → 1 victoria (n1), 2 derrotas (n2, n3) y
  // 1 empate (n4, donde gana c).
  const a = byId.get('a');
  assert.equal(a?.nemesis?.opponentId, 'b');
  assert.equal(a?.nemesis?.shared, 4);
  assert.equal(a?.nemesis?.losses, 2);
  assert.equal(a?.nemesis?.draws, 1);
  // a no le gana a nadie con mayoría → sin rival.
  assert.equal(a?.rival, null);

  const b = byId.get('b');
  assert.equal(b?.rival?.opponentId, 'a');
  assert.equal(b?.rival?.wins, 2);
  assert.equal(b?.rival?.shared, 4);
  assert.equal(b?.nemesis, null);

  // c solo compartió 2 partidas con a y con b: debajo del mínimo.
  const c = byId.get('c');
  assert.equal(c?.nemesis, null);
  assert.equal(c?.rival, null);
  assert.equal(c?.headToHeads.length, 2);
});

test('némesis: head-to-head directo también disponible', () => {
  const perPlayer = computeHeadToHeads(nemesisMatches);
  const aVs = perPlayer.get('a');
  assert.equal(aVs?.size, 2);
  assert.equal(aVs?.get('b')?.shared, 4);
  assert.equal(aVs?.get('c')?.shared, 2);
});

test('némesis: exige mínimo de partidas compartidas para opinar', () => {
  assert.equal(MIN_SHARED_FOR_NEMESIS, 3);
  const few: HistoryMatch[] = [
    match('f1', '2026-03-01T00:00:00.000Z', [result('a', 10, 1, true), result('b', 8, 2, false)]),
    match('f2', '2026-03-02T00:00:00.000Z', [result('a', 11, 1, true), result('b', 9, 2, false)]),
  ];
  const reports = computeNemesisReports(few);
  const byId = new Map(reports.map((r) => [r.playerId, r]));
  assert.equal(byId.get('b')?.nemesis, null, 'b perdió las 2, pero no alcanza el mínimo');
  assert.equal(byId.get('a')?.rival, null);
});

/* ── resumen por juego ───────────────────────────────────────────────── */

test('gameSummary: récord histórico, promedios y winrate por jugador (highest_wins)', () => {
  const matches: HistoryMatch[] = [
    match('s1', '2026-04-01T00:00:00.000Z', [result('a', 12, 1, true), result('b', 8, 2, false)]),
    match('s2', '2026-04-02T00:00:00.000Z', [result('b', 10, 1, true), result('a', 9, 2, false)]),
    match('s3', '2026-04-03T00:00:00.000Z', [
      result('c', 15, 1, true),
      result('a', 11, 2, false),
      result('b', 9, 3, false),
    ]),
  ];
  const summary = computeGameSummary(matches);
  assert.equal(summary.totalMatches, 3);
  assert.equal(summary.record?.score, 15);
  assert.equal(summary.record?.playerId, 'c');
  assert.equal(summary.record?.matchId, 's3');
  assert.ok(Math.abs((summary.avgScore ?? 0) - 74 / 7) < 1e-9);
  const byId = new Map(summary.players.map((p) => [p.playerId, p]));
  assert.equal(byId.get('a')?.played, 3);
  assert.equal(byId.get('a')?.wins, 1);
  assert.ok(Math.abs((byId.get('a')?.avgScore ?? 0) - 32 / 3) < 1e-9);
  assert.equal(byId.get('a')?.bestScore, 12);
  assert.equal(byId.get('c')?.bestScore, 15);
});

test('gameSummary: lowest_wins registra el puntaje más bajo como récord', () => {
  const matches: HistoryMatch[] = [
    match('l1', '2026-04-10T00:00:00.000Z', [result('b', 25, 1, true), result('a', 30, 2, false)], {
      scoringMode: 'lowest_wins',
    }),
    match('l2', '2026-04-11T00:00:00.000Z', [result('a', 28, 1, true), result('b', 33, 2, false)], {
      scoringMode: 'lowest_wins',
    }),
  ];
  const summary = computeGameSummary(matches);
  assert.equal(summary.record?.score, 25);
  assert.equal(summary.record?.playerId, 'b');
  assert.equal(summary.record?.matchId, 'l1');
  // el "mejor" puntaje de cada uno es su más bajo.
  const byId = new Map(summary.players.map((p) => [p.playerId, p]));
  assert.equal(byId.get('a')?.bestScore, 28);
});

test('gameSummary: winner_only no tiene puntajes (récord y promedios en null)', () => {
  const matches: HistoryMatch[] = [
    match('w1', '2026-04-20T00:00:00.000Z', [result('a', null, 1, true), result('b', null, 2, false)], {
      scoringMode: 'winner_only',
    }),
  ];
  const summary = computeGameSummary(matches);
  assert.equal(summary.record, null);
  assert.equal(summary.avgScore, null);
  const byId = new Map(summary.players.map((p) => [p.playerId, p]));
  assert.equal(byId.get('a')?.avgScore, null);
  assert.equal(byId.get('a')?.bestScore, null);
  assert.equal(byId.get('a')?.wins, 1);
});

/* ── insights por juego ──────────────────────────────────────────────── */

test('catán: winrate por color y victorias con ruta/ejército (tolera metadata null)', () => {
  const matches: HistoryMatch[] = [
    match('c1', '2026-05-01T00:00:00.000Z', [
      result('a', 10, 1, true, { color: '#ef4444', longest_road: true }),
      result('b', 8, 2, false, { color: '#3b82f6' }),
      result('c', 7, 3, false, { color: '#22c55e' }),
    ]),
    match('c2', '2026-05-02T00:00:00.000Z', [
      result('b', 9, 1, true, { color: '#3b82f6', largest_army: true }),
      result('a', 8, 2, false, { color: '#ef4444' }),
      result('c', 6, 3, false, null),
    ]),
  ];
  const insights = catanInsights(matches);
  const red = insights.colors.find((x) => x.color === '#ef4444');
  const blue = insights.colors.find((x) => x.color === '#3b82f6');
  const green = insights.colors.find((x) => x.color === '#22c55e');
  assert.equal(red?.played, 2);
  assert.equal(red?.wins, 1);
  assert.equal(blue?.played, 2);
  assert.equal(blue?.wins, 1);
  assert.equal(green?.played, 1);
  assert.equal(green?.wins, 0);
  assert.deepEqual(insights.longestRoad, { hadIt: 1, wonWithIt: 1 });
  assert.deepEqual(insights.largestArmy, { hadIt: 1, wonWithIt: 1 });
});

test('terraforming mars: generaciones promedio, winrate por mapa y corporaciones ganadoras', () => {
  const matches: HistoryMatch[] = [
    match('t1', '2026-06-01T00:00:00.000Z', [
      result('a', 90, 1, true, { corporation: 'Teractor' }),
      result('b', 80, 2, false, { corporation: 'CrediCor' }),
    ], { metadata: { map: 'Tharsis', generations: 12 } }),
    match('t2', '2026-06-02T00:00:00.000Z', [
      result('b', 95, 1, true, { corporation: 'Teractor' }),
      result('a', 85, 2, false, { corporation: 'Teractor' }),
    ], { metadata: { map: 'Tharsis', generations: 14 } }),
    match('t3', '2026-06-03T00:00:00.000Z', [
      result('a', 88, 1, true, { corporation: 'CrediCor' }),
      result('b', 82, 2, false, null),
    ], { metadata: { map: 'Hellas' } }),
  ];
  const insights = terraformingMarsInsights(matches);
  assert.equal(insights.avgGenerations, 13);
  const tharsis = insights.maps.find((m) => m.map === 'Tharsis');
  const hellas = insights.maps.find((m) => m.map === 'Hellas');
  assert.equal(tharsis?.played, 2);
  assert.equal(tharsis?.topWins, 1);
  assert.equal(hellas?.played, 1);
  assert.equal(hellas?.topPlayerId, 'a');
  assert.equal(hellas?.topWinrate, 1);
  const teractor = insights.corporations.find((c) => c.corporation === 'Teractor');
  const credicor = insights.corporations.find((c) => c.corporation === 'CrediCor');
  assert.equal(teractor?.wins, 2);
  assert.equal(teractor?.played, 3);
  assert.equal(credicor?.wins, 1);
  assert.equal(credicor?.played, 2);
  assert.equal(insights.corporations[0]?.corporation, 'Teractor', 'ordena por victorias');
});

test('splendor: promedios del ganador (puntaje, nobles, cartas) sin crashear por null', () => {
  const matches: HistoryMatch[] = [
    match('p1', '2026-07-01T00:00:00.000Z', [
      result('a', 15, 1, true, { nobles_count: 2, cards_count: 12 }),
      result('b', 10, 2, false, { nobles_count: 0 }),
    ]),
    match('p2', '2026-07-02T00:00:00.000Z', [
      result('b', 16, 1, true, { nobles_count: 1, cards_count: 9 }),
      result('a', 14, 2, false, null),
    ]),
    match('p3', '2026-07-03T00:00:00.000Z', [
      result('c', 13, 1, true, null),
      result('a', 11, 2, false, { nobles_count: 3 }),
    ]),
  ];
  const insights = splendorInsights(matches);
  assert.ok(Math.abs((insights.avgWinnerScore ?? 0) - 44 / 3) < 1e-9);
  assert.equal(insights.avgWinnerNobles, 1.5);
  assert.equal(insights.avgWinnerCards, 10.5);
});

/* ── series para gráficos ────────────────────────────────────────────── */

test('victorias acumuladas: suma por partido y excluye a quien nunca ganó', () => {
  const matches: HistoryMatch[] = [
    match('cw1', '2026-08-01T00:00:00.000Z', [
      result('a', 10, 1, true),
      result('b', 8, 2, false),
      result('c', 7, 3, false),
    ]),
    match('cw2', '2026-08-02T00:00:00.000Z', [result('b', 12, 1, true), result('a', 9, 2, false)]),
    match('cw3', '2026-08-03T00:00:00.000Z', [result('a', 11, 1, true), result('b', 10, 2, false)]),
  ];
  const series = buildCumulativeWins(matches);
  assert.equal(series.labels.length, 3);
  const byId = new Map(series.players.map((p) => [p.playerId, p.wins]));
  assert.deepEqual(byId.get('a'), [1, 1, 2]);
  assert.deepEqual(byId.get('b'), [0, 1, 1]);
  assert.equal(byId.has('c'), false, 'c nunca ganó: no entra a la serie');
});

test('histograma de puntajes: bins parejos y caso degenerado', () => {
  const scores = [10, 11, 12, 13, 14, 15, 16, 17];
  const bins = scoreHistogram(scores, 4);
  assert.equal(bins.length, 4);
  assert.deepEqual(bins.map((b) => b.count), [2, 2, 2, 2]);
  assert.equal(bins[0]?.start, 10);
  assert.equal(bins[3]?.end, 17);
  const single = scoreHistogram([5], 4);
  assert.equal(single.length, 1);
  assert.equal(single[0]?.count, 1);
  assert.deepEqual(scoreHistogram([], 4), []);
});

/* ── alcance de estadísticas (grupos) ────────────────────────────────── */

const scopedMatches: HistoryMatch[] = [
  match('sc1', '2026-09-01T00:00:00.000Z', [result('a', 10, 1, true), result('b', 8, 2, false)], {
    groupId: 'g1',
  }),
  match('sc2', '2026-09-02T00:00:00.000Z', [result('a', 11, 1, true), result('b', 9, 2, false)], {
    groupId: 'g2',
  }),
  match('sc3', '2026-09-03T00:00:00.000Z', [result('a', 12, 1, true), result('b', 10, 2, false)], {
    groupId: null,
  }),
  match('sc4', '2026-09-04T00:00:00.000Z', [result('a', 13, 1, true), result('b', 11, 2, false)]),
];

test('applyStatsScope: "all" devuelve las partidas tal cual', () => {
  assert.deepEqual(applyStatsScope(scopedMatches, 'all'), scopedMatches);
});

test('applyStatsScope: "standalone" solo partidas sueltas (groupId null o ausente)', () => {
  const filtered = applyStatsScope(scopedMatches, 'standalone');
  assert.deepEqual(filtered.map((m) => m.id), ['sc3', 'sc4']);
});

test('applyStatsScope: el grupo exacto filtra por matches.group_id', () => {
  assert.deepEqual(applyStatsScope(scopedMatches, { groupId: 'g1' }).map((m) => m.id), ['sc1']);
  assert.deepEqual(applyStatsScope(scopedMatches, { groupId: 'g2' }).map((m) => m.id), ['sc2']);
});

test('applyStatsScope: las partidas de un ex-miembro SIGUEN contando en el grupo', () => {
  // 'ex' jugó dos partidas de g1 y después dejó el grupo: el filtro es por
  // matches.group_id, no por membresía vigente, así que sus partidas
  // siguen dentro del alcance (y en el leaderboard) del grupo.
  const g1Matches: HistoryMatch[] = [
    match('x1', '2026-10-01T00:00:00.000Z', [result('a', 10, 1, true), result('ex', 8, 2, false)], {
      groupId: 'g1',
    }),
    match('x2', '2026-10-02T00:00:00.000Z', [result('ex', 12, 1, true), result('a', 9, 2, false)], {
      groupId: 'g1',
    }),
    match('x3', '2026-10-03T00:00:00.000Z', [result('a', 11, 1, true), result('b', 9, 2, false)], {
      groupId: null,
    }),
  ];
  const scoped = applyStatsScope(g1Matches, { groupId: 'g1' });
  assert.deepEqual(scoped.map((m) => m.id), ['x1', 'x2'], 'las dos partidas de g1 siguen');

  const rows = computeLeaderboard(scoped);
  const ex = rows.find((r) => r.playerId === 'ex');
  assert.ok(ex, 'el ex-miembro sigue contando en las estadísticas del grupo');
  assert.equal(ex?.played, 2);
  assert.equal(ex?.wins, 1);
});
