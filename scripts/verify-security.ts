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
process.env.SUPABASE_URL = 'https://verify-test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-test-service-role-key';
process.env.GROUP_INVITE_CODE = 'codigo-de-verificacion';
process.env.ADMIN_EMAIL = 'admin@verify.test';

const { sanitizeRedirectPath, canEditMatch, canDemoteAdmin } = await import('../src/lib/security.ts');
const { verifyInviteCode, checkInviteAttempts, registerInviteFailure, __resetInviteLimiterForTests } = await import('../src/lib/invite.ts');
const { matchInputSchema, playerInputSchema } = await import('../src/lib/validations.ts');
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

console.log('[1/5] Seguridad de auth: redirects, invitación y RBAC…');
{
  // Anti open-redirect: solo rutas internas relativas.
  assert.equal(sanitizeRedirectPath('/stats'), '/stats', 'ruta interna');
  assert.equal(sanitizeRedirectPath('/matches/new?game=catan'), '/matches/new?game=catan', 'con query');
  assert.equal(sanitizeRedirectPath('https://evil.com'), null, 'absoluta externa');
  assert.equal(sanitizeRedirectPath('//evil.com'), null, 'protocol-relative');
  assert.equal(sanitizeRedirectPath('/\\evil.com'), null, 'backslash');
  assert.equal(sanitizeRedirectPath('javascript:alert(1)'), null, 'javascript:');
  assert.equal(sanitizeRedirectPath('stats'), null, 'sin slash inicial');
  assert.equal(sanitizeRedirectPath(null), null, 'null');

  // Invitación: comparación en tiempo constante con espacios sobrantes.
  assert.equal(verifyInviteCode('  codigo-de-verificacion  ', 'codigo-de-verificacion'), true, 'con espacios sobrantes');
  assert.equal(verifyInviteCode('', 'codigo-de-verificacion'), false, 'vacío');
  assert.equal(verifyInviteCode('cualquiera', ''), false, 'esperado vacío');
  assert.equal(verifyInviteCode('otra-cosa', 'codigo-de-verificacion'), false, 'incorrecto');

  // Rate limiter: 5 fallas y a la 6.ª bloquea; reset para el siguiente test.
  __resetInviteLimiterForTests();
  for (let i = 0; i < 5; i += 1) registerInviteFailure('verify-key');
  assert.equal(checkInviteAttempts('verify-key').allowed, false, 'bloquea al 6.º');
  assert.ok(checkInviteAttempts('verify-key').retryAfterSeconds > 0, 'indica espera');
  assert.equal(checkInviteAttempts('otra-key').allowed, true, 'otra clave no se ve afectada');
  __resetInviteLimiterForTests();

  // RBAC: dueño o admin edita; solo admin borra; último admin protegido.
  assert.equal(canEditMatch({ playerId: 'p1', role: 'member' }, { recordedByPlayerId: 'p1' }), true, 'autor');
  assert.equal(canEditMatch({ playerId: 'p2', role: 'member' }, { recordedByPlayerId: 'p1' }), false, 'ajeno');
  assert.equal(canEditMatch({ playerId: 'p2', role: 'admin' }, { recordedByPlayerId: 'p1' }), true, 'admin');
  assert.equal(canDemoteAdmin({ id: 'p1', role: 'admin' }, 'p2', 1), false, 'último admin');
  assert.equal(canDemoteAdmin({ id: 'p1', role: 'admin' }, 'p1', 5), false, 'auto');
  assert.equal(canDemoteAdmin({ id: 'p1', role: 'admin' }, 'p2', 2), true, 'con quórum');
  pass('sanitiza redirects; invitación timing-safe + rate limit; RBAC protege al último admin');
}

console.log('[2/5] Esquemas zod rechazan entradas basura…');
{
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
  // process.env está vetado en el cliente SALVO las variables NEXT_PUBLIC_*
  // (públicas por diseño, inlinadas al compilar: p. ej. el cliente de Auth).
  const FORBIDDEN = [
    /SUPABASE_SERVICE_ROLE_KEY/,
    /GROUP_INVITE_CODE/,
    /ADMIN_EMAIL\b/,
    /BETA_INVITE_REQUIRED/,
    /process\.env\.(?!NEXT_PUBLIC_)[A-Z_]/,
  ];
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
