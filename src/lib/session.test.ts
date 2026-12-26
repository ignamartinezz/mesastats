/**
 * Tests del token de sesión (HMAC-SHA256 con Web Crypto).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  createSessionToken,
  verifySessionToken,
} from './session.ts';

const SECRET = 'secreto-de-pruebas-0123456789abcdef';
const OTRO_SECRETO = 'otro-secreto-distinto-0123456789';

test('cookie de sesión tiene nombre propio y duración de 30 días', () => {
  assert.equal(SESSION_COOKIE, 'mesastats_session');
  assert.equal(SESSION_MAX_AGE_SECONDS, 60 * 60 * 24 * 30);
});

test('ida y vuelta: el token firmado verifica y devuelve el payload del grupo', async () => {
  const token = await createSessionToken(SECRET);
  const payload = await verifySessionToken(token, SECRET);
  assert.equal(payload?.sub, 'grupo');
  assert.equal(payload?.v, 1);
  assert.ok(payload);
  assert.equal(payload.exp - payload.iat, SESSION_MAX_AGE_SECONDS);
});

test('token firmado con otro secreto no verifica', async () => {
  const token = await createSessionToken(SECRET);
  assert.equal(await verifySessionToken(token, OTRO_SECRETO), null);
});

test('alterar el payload invalida la firma', async () => {
  const token = await createSessionToken(SECRET);
  const [body, signature] = token.split('.');
  assert.ok(body && signature);
  const bytes = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
  const tampered = btoa(bytes.replace('grupo', 'admin'))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  assert.equal(await verifySessionToken(`${tampered}.${signature}`, SECRET), null);
});

test('alterar la firma invalida el token', async () => {
  const token = await createSessionToken(SECRET);
  const [body, signature] = token.split('.');
  assert.ok(body && signature);
  const flipped = signature.endsWith('A') ? `${signature.slice(0, -1)}B` : `${signature.slice(0, -1)}A`;
  assert.equal(await verifySessionToken(`${body}.${flipped}`, SECRET), null);
});

test('token expirado no verifica', async () => {
  const ahora = Date.now();
  const hace31Dias = ahora - 31 * 24 * 60 * 60 * 1000;
  const token = await createSessionToken(SECRET, hace31Dias);
  assert.equal(await verifySessionToken(token, SECRET, ahora), null);
});

test('token a punto de expirar todavía verifica (borde de 30 días)', async () => {
  const ahora = Date.now();
  const hace29Dias = ahora - 29 * 24 * 60 * 60 * 1000;
  const token = await createSessionToken(SECRET, hace29Dias);
  const payload = await verifySessionToken(token, SECRET, ahora);
  assert.equal(payload?.sub, 'grupo');
});

test('basura no verifica y nunca lanza', async () => {
  for (const garbage of ['', 'abc', 'a.b', '....', `${'a'.repeat(64)}`, null, undefined]) {
    assert.equal(await verifySessionToken(garbage, SECRET), null);
  }
});
