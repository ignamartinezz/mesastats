/**
 * Tests del núcleo de autenticación que corre en Node puro: el código de
 * invitación con su rate limiter (src/lib/invite.ts) y el sanitizador de
 * destinos que comparte el flujo de login/onboarding (src/lib/security.ts).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  INVITE_MAX_ATTEMPTS,
  INVITE_WINDOW_MS,
  __resetInviteLimiterForTests,
  __setInviteClockForTests,
  checkInviteAttempts,
  registerInviteFailure,
  verifyInviteCode,
} from './invite.ts';
import { sanitizeRedirectPath } from './security.ts';

const CODIGO = 'MESA-2026';
const OTRO_CODIGO = 'mesa-vieja';

/* ── verifyInviteCode ────────────────────────────────────────────────── */

test('verifyInviteCode: acepta el código correcto aunque venga con espacios', () => {
  assert.equal(verifyInviteCode('  MESA-2026  ', CODIGO), true);
  assert.equal(verifyInviteCode(CODIGO, `  ${CODIGO} `), true);
  assert.equal(verifyInviteCode(CODIGO, CODIGO), true);
});

test('verifyInviteCode: rechaza vacíos, cortos, parecidos y con otra capitalización', () => {
  assert.equal(verifyInviteCode('', CODIGO), false);
  assert.equal(verifyInviteCode('    ', CODIGO), false);
  assert.equal(verifyInviteCode(CODIGO, ''), false);
  assert.equal(verifyInviteCode(CODIGO, '   '), false);
  assert.equal(verifyInviteCode('MESA', CODIGO), false);
  assert.equal(verifyInviteCode(OTRO_CODIGO, CODIGO), false);
  assert.equal(verifyInviteCode('mesa-2026', CODIGO), false);
});

test('verifyInviteCode: nunca lanza y siempre devuelve un boolean', () => {
  const raros: [string, string][] = [
    ['', ''],
    ['x', ''],
    ['', 'x'],
    ['a'.repeat(10_000), 'b'],
    ['😀-código', '😀-código'],
    ['\n\tcodigo', 'codigo'],
  ];
  for (const [enviado, esperado] of raros) {
    let resultado: unknown;
    let lanzo = false;
    try {
      resultado = verifyInviteCode(enviado, esperado);
    } catch {
      lanzo = true;
    }
    assert.equal(lanzo, false, `no tenía que lanzar con ${JSON.stringify(enviado)}`);
    assert.equal(typeof resultado, 'boolean');
  }
  // El mismo código con espacios y caracteres raros alrededor sí pasa.
  assert.equal(verifyInviteCode(' 😀-código ', '😀-código'), true);
  assert.equal(verifyInviteCode('\n\tcodigo', '  codigo  '), true);
});

/* ── rate limiter ────────────────────────────────────────────────────── */

test('rate limiter: la política es 5 intentos por ventana de 15 minutos', () => {
  assert.equal(INVITE_MAX_ATTEMPTS, 5);
  assert.equal(INVITE_WINDOW_MS, 15 * 60 * 1000);
});

test('rate limiter: permite hasta 5 fallas, la 6.ª se bloquea con retryAfter', () => {
  __resetInviteLimiterForTests();
  const key = 'user:limite-1';

  for (let intento = 1; intento <= INVITE_MAX_ATTEMPTS; intento += 1) {
    const { allowed, retryAfterSeconds } = checkInviteAttempts(key);
    assert.equal(allowed, true, `el intento ${intento} tenía que estar permitido`);
    assert.equal(retryAfterSeconds, 0);
    registerInviteFailure(key);
  }

  const sexto = checkInviteAttempts(key);
  assert.equal(sexto.allowed, false);
  assert.ok(sexto.retryAfterSeconds > 0, 'retryAfterSeconds tenía que ser positivo');
  assert.ok(sexto.retryAfterSeconds <= Math.ceil(INVITE_WINDOW_MS / 1000));

  __resetInviteLimiterForTests();
});

test('rate limiter: al vencer la ventana se libera, sin esperar 15 minutos reales', () => {
  __resetInviteLimiterForTests();
  let reloj = 1_000_000;
  __setInviteClockForTests(() => reloj);

  const key = 'user:ventana-1';
  for (let i = 0; i < INVITE_MAX_ATTEMPTS; i += 1) registerInviteFailure(key);
  assert.equal(checkInviteAttempts(key).allowed, false, 'con 5 fallas tenía que estar bloqueado');

  // Adelantamos el reloj más allá de la ventana: el contador arranca de cero.
  reloj += INVITE_WINDOW_MS + 1;
  const trasVentana = checkInviteAttempts(key);
  assert.equal(trasVentana.allowed, true);
  assert.equal(trasVentana.retryAfterSeconds, 0);

  // Y el bloqueo vuelve a construirse desde cero, no desde las fallas viejas.
  for (let intento = 1; intento <= INVITE_MAX_ATTEMPTS; intento += 1) {
    assert.equal(checkInviteAttempts(key).allowed, true, `tras la ventana, el intento ${intento} tenía que estar permitido`);
    registerInviteFailure(key);
  }
  assert.equal(checkInviteAttempts(key).allowed, false);

  __resetInviteLimiterForTests();
});

test('rate limiter: retryAfterSeconds baja a medida que la ventana corre', () => {
  __resetInviteLimiterForTests();
  let reloj = 500_000;
  __setInviteClockForTests(() => reloj);

  const key = 'user:retry-1';
  for (let i = 0; i < INVITE_MAX_ATTEMPTS; i += 1) registerInviteFailure(key);

  const temprano = checkInviteAttempts(key);
  reloj += 10 * 60 * 1000; // 10 minutos después
  const tarde = checkInviteAttempts(key);

  assert.equal(temprano.allowed, false);
  assert.equal(tarde.allowed, false);
  assert.ok(tarde.retryAfterSeconds > 0);
  assert.ok(tarde.retryAfterSeconds < temprano.retryAfterSeconds, 'tenía que quedar menos espera que al principio');

  __resetInviteLimiterForTests();
});

test('rate limiter: las claves son independientes (un usuario no bloquea a otro)', () => {
  __resetInviteLimiterForTests();

  for (let i = 0; i < INVITE_MAX_ATTEMPTS; i += 1) registerInviteFailure('user:ana');
  assert.equal(checkInviteAttempts('user:ana').allowed, false);
  assert.equal(checkInviteAttempts('user:beto').allowed, true);
  assert.equal(checkInviteAttempts('ip:203.0.113.7').allowed, true);

  __resetInviteLimiterForTests();
});

/* ── integración mínima con el sanitizador del flujo ─────────────────── */

test('el ?next= del login/onboarding pasa siempre por el sanitizador', () => {
  assert.equal(sanitizeRedirectPath('/onboarding'), '/onboarding');
  assert.equal(sanitizeRedirectPath('/stats?juego=catan'), '/stats?juego=catan');
  assert.equal(sanitizeRedirectPath('//evil.com'), null);
  assert.equal(sanitizeRedirectPath('/\\evil.com'), null);
  assert.equal(sanitizeRedirectPath(null), null);
});
