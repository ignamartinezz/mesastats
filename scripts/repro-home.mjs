/**
 * Repro local del flujo de datos de `/` (con la base real), para cazar el
 * error que en producción solo se ve como «No pudimos conectar».
 * Uso: node --import ./scripts/register-hooks.mjs scripts/repro-home.mjs
 */
process.env.SUPABASE_URL = process.env.SUPABASE_URL ?? '';
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
process.env.GROUP_INVITE_CODE = process.env.GROUP_INVITE_CODE ?? 'repro';

const { getMatches, getActiveGroupsForPlayer, getGames, getPlayers, toHistoryMatches } = await import(
  '../src/lib/data.ts'
);
const { computeLeaderboard, applyStatsScope } = await import('../src/lib/stats.ts');
const { resolveStatsScope } = await import('../src/lib/groups.ts');

const ADMIN_ID = '327a2a86-b64e-4c11-b44d-59e39a4e1938';

const steps = [
  ['getMatches', () => getMatches()],
  ['getActiveGroupsForPlayer', () => getActiveGroupsForPlayer(ADMIN_ID)],
  ['getGames', () => getGames()],
  ['getPlayers', () => getPlayers({ includeInactive: true })],
];

let matches = null;
for (const [name, fn] of steps) {
  try {
    const result = await fn();
    console.log(`✔ ${name} OK (${Array.isArray(result) ? result.length : 'obj'})`);
    if (name === 'getMatches') matches = result;
  } catch (error) {
    console.log(`✖ ${name} LANZA:`, error instanceof Error ? `${error.name}: ${error.message}` : String(error));
    process.exitCode = 1;
  }
}

if (matches) {
  try {
    const history = toHistoryMatches(matches);
    const scope = resolveStatsScope(undefined, []);
    const scoped = applyStatsScope(history, scope);
    computeLeaderboard(scoped);
    console.log('✔ stats (toHistoryMatches + applyStatsScope + computeLeaderboard) OK');
  } catch (error) {
    console.log('✖ stats LANZA:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
