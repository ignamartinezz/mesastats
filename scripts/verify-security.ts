/**
 * Auditoría automática de seguridad — MesaStats.
 *
 * Uso: npm run verify
 *
 * Node >= 23.6 ejecuta TypeScript con type stripping nativo; los hooks que
 * registra scripts/register-hooks.mjs neutralizan 'server-only' para poder
 * importar los módulos de servidor en un entorno de pruebas.
 */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

// Variables ficticias ANTES de importar los módulos (la validación de env
// es lazy, al momento de uso).
process.env.SESSION_SECRET = 'secreto-de-verificacion-0123456789abcdef';
process.env.SUPABASE_URL = 'https://verify-test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-test-service-role-key';
process.env.APP_ACCESS_PIN = '4321';

const { createSessionToken, verifySessionToken } = await import('../src/lib/session.ts');
const { loginSchema, matchInputSchema, playerInputSchema } = await import('../src/lib/validations.ts');
const { buildMatchMetadata, buildResultMetadata, validateGameMetadata } = await import('../src/lib/games.ts');
const { computeLeaderboard, computeRanking } = await import('../src/lib/stats.ts');

let passed = 0;
function pass(message: string): void {
  passed += 1;
  console.log(`  ✔ ${message}`);
}

/** Recorre un directorio recolectando .ts/.tsx (para las auditorías). */
async function collect(dir: string, files: string[] = []): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collect(full, files);
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      files.push(full);
    }
  }
  return files;
}

console.log('[1/5] Token de sesión (HMAC-SHA256 con Web Crypto)…');
{
  const secret = process.env.SESSION_SECRET as string;
  const token = await createSessionToken(secret);
  assert.ok(await verifySessionToken(token, secret), 'el token propio verifica');
  assert.equal(await verifySessionToken(token, 'otro-secreto-largo-y-distinto'), null, 'secreto distinto');
  assert.equal(await verifySessionToken('basura.total', secret), null, 'basura');
  assert.equal(await verifySessionToken(null, secret), null, 'null');
  pass('firma y verificación; rechaza secreto ajeno y tokens corruptos');
}

console.log('[2/5] Esquemas zod rechazan entradas basura…');
{
  assert.equal(loginSchema.safeParse({ pin: '12' }).success, false, 'PIN corto');
  assert.equal(loginSchema.safeParse({ pin: '9999' }).success, true, 'PIN válido');
  assert.equal(
    playerInputSchema.safeParse({ name: '', avatar_color: '#3b82f6' }).success,
    false,
    'nombre vacío',
  );
  assert.equal(
    playerInputSchema.safeParse({ name: 'Nach', avatar_color: 'rojo' }).success,
    false,
    'color no hex',
  );
  assert.equal(
    matchInputSchema.safeParse({ gameId: 'no-uuid', playedAt: '', results: [] }).success,
    false,
    'partida con ids y resultados inválidos',
  );
  assert.equal(
    matchInputSchema.safeParse({
      gameId: '11111111-1111-4111-8111-111111111111',
      playedAt: '2026-01-01T22:00',
      results: [
        { playerId: '22222222-2222-4222-8222-222222222222', score: 5 },
        { playerId: '33333333-3333-4333-8333-333333333333', score: 6 },
      ],
    }).success,
    true,
    'partida bien formada',
  );
  pass('login, jugador y partida validan formas y límites');
}

console.log('[3/5] Metadata por juego queda blanqueada (sin claves inyectadas)…');
{
  const clean = buildResultMetadata('catan', { color: '#ef4444', inyectado: '<script>' });
  assert.deepEqual(Object.keys(clean).sort(), ['color'], 'solo claves conocidas');
  assert.deepEqual(buildMatchMetadata('catan', { expansion_5_6: true }), { expansion_5_6: true });
  assert.equal(
    validateGameMetadata('catan', null, [
      { playerId: 'a', metadata: { color: '#ef4444' } },
      { playerId: 'b', metadata: { color: '#ef4444' } },
    ]).length,
    1,
    'colores duplicados',
  );
  pass('solo claves conocidas se guardan; colores únicos por mesa');
}

console.log('[4/5] Ranking ponderado y casos límite…');
{
  const ranked = computeRanking(
    [
      { playerId: 'a', score: 10 },
      { playerId: 'b', score: 10 },
    ],
    'highest_wins',
  );
  assert.equal(ranked.filter((r) => r.isWinner).length, 2, 'empate comparte victoria');
  assert.deepEqual(computeLeaderboard([]), [], 'leaderboard vacío no explota');
  pass('empates comparten victoria; sin datos no crashea');
}

console.log('[5/5] Auditoría de archivos: cero secretos en el cliente…');
{
  const FORBIDDEN = [/SUPABASE_SERVICE_ROLE_KEY/, /APP_ACCESS_PIN/, /SESSION_SECRET/, /process\.env/];
  const SERVER_MODULES = /from ['"](?:\.\.|@\/)\/?lib\/(?:supabase|auth|data|env)\.ts['"]/;
  const files = await collect('src');
  let clientFiles = 0;
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    // La directiva tiene que estar al inicio del archivo para valer: así no
    // se arrastra a archivos que solo la mencionan en comentarios.
    const isClient = /^\s*['"]use client['"]/.test(source);
    if (!isClient) continue;
    clientFiles += 1;
    for (const pattern of FORBIDDEN) {
      assert.ok(!pattern.test(source), `${file} contiene ${pattern} en un componente cliente`);
    }
    assert.ok(!SERVER_MODULES.test(source), `${file} importa módulos server-only desde el cliente`);
  }
  assert.ok(clientFiles > 0, 'se encontraron componentes cliente para auditar');
  pass(`${clientFiles} componentes cliente limpios de secretos y de imports de servidor`);
}

console.log(`\nVerificación de seguridad OK: ${passed} controles en verde.`);
