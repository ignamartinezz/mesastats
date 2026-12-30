/**
 * Tests de las reglas puras de seguridad: sanitización de redirects
 * (anti open-redirect) y RBAC de partidas, perfiles y roles.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canClaimPlayer,
  canDeleteMatch,
  canDemoteAdmin,
  canEditMatch,
  sanitizeRedirectPath,
} from './security.ts';

/* ── sanitizeRedirectPath ────────────────────────────────────────────── */

test('sanitizeRedirectPath acepta rutas internas, con query y con espacios de sobra', () => {
  assert.equal(sanitizeRedirectPath('/stats'), '/stats');
  assert.equal(sanitizeRedirectPath('/matches/new?game=catan'), '/matches/new?game=catan');
  assert.equal(sanitizeRedirectPath('  /stats  '), '/stats');
  assert.equal(sanitizeRedirectPath('/'), '/');
});

test('sanitizeRedirectPath rechaza open redirects, esquemas y basura', () => {
  const rechazados: (string | null | undefined)[] = [
    'https://evil.com',
    'http://evil.com/x',
    '//evil.com',
    '/\\evil.com',
    '/\\evil',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'stats', // sin '/' inicial
    '',
    '   ',
    null,
    undefined,
  ];
  for (const candidato of rechazados) {
    assert.equal(
      sanitizeRedirectPath(candidato),
      null,
      `tenía que rechazar: ${JSON.stringify(candidato ?? 'nullish')}`,
    );
  }
});

test('sanitizeRedirectPath rechaza caracteres de control (inyección de headers)', () => {
  assert.equal(sanitizeRedirectPath('/stats\r\nSet-Cookie: evil=1'), null);
  assert.equal(sanitizeRedirectPath('/\tstats'), null);
});

/* ── canEditMatch / canDeleteMatch ───────────────────────────────────── */

const autor = { playerId: 'player-1', role: 'member' as const };
const otroMiembro = { playerId: 'player-2', role: 'member' as const };
const admin = { playerId: 'player-9', role: 'admin' as const };

test('canEditMatch: el autor sí, otro miembro no, el admin siempre', () => {
  assert.equal(canEditMatch(autor, { recordedByPlayerId: 'player-1' }), true);
  assert.equal(canEditMatch(otroMiembro, { recordedByPlayerId: 'player-1' }), false);
  assert.equal(canEditMatch(admin, { recordedByPlayerId: 'player-1' }), true);
});

test('canEditMatch: sin autor registrado, solo el admin puede editar', () => {
  assert.equal(canEditMatch(autor, { recordedByPlayerId: null }), false);
  assert.equal(canEditMatch(otroMiembro, { recordedByPlayerId: null }), false);
  assert.equal(canEditMatch(admin, { recordedByPlayerId: null }), true);
});

test('canDeleteMatch: exclusivo del admin', () => {
  assert.equal(canDeleteMatch({ role: 'member' }), false);
  assert.equal(canDeleteMatch({ role: 'admin' }), true);
});

/* ── canClaimPlayer ──────────────────────────────────────────────────── */

test('canClaimPlayer: exige perfil libre, activo y con rol member', () => {
  const perfilLibre = { authUserId: null, isActive: true, role: 'member' };
  assert.equal(canClaimPlayer(perfilLibre, false), true);
  assert.equal(canClaimPlayer({ ...perfilLibre, authUserId: 'auth-1' }, false), false); // ocupado
  assert.equal(canClaimPlayer({ ...perfilLibre, isActive: false }, false), false); // inactivo
  assert.equal(canClaimPlayer({ ...perfilLibre, role: 'admin' }, false), false); // rol admin
});

test('canClaimPlayer: el admin puede reclamar cualquier perfil sin cuenta', () => {
  assert.equal(canClaimPlayer({ authUserId: null, isActive: true, role: 'admin' }, true), true);
  assert.equal(canClaimPlayer({ authUserId: null, isActive: true, role: 'member' }, true), true);
  // Pero ni el admin se apropia de perfiles ocupados o inactivos.
  assert.equal(canClaimPlayer({ authUserId: 'auth-1', isActive: true, role: 'member' }, true), false);
  assert.equal(canClaimPlayer({ authUserId: null, isActive: false, role: 'member' }, true), false);
});

/* ── canDemoteAdmin ──────────────────────────────────────────────────── */

test('canDemoteAdmin: el último admin activo nunca se degrada ni se desvincula', () => {
  assert.equal(canDemoteAdmin({ id: 'player-9', role: 'admin' }, 'player-1', 1), false);
  assert.equal(canDemoteAdmin({ id: 'player-9', role: 'admin' }, 'player-1', 0), false);
});

test('canDemoteAdmin: nadie se degrada ni se desvincula a sí mismo', () => {
  assert.equal(canDemoteAdmin({ id: 'player-1', role: 'admin' }, 'player-1', 5), false);
  assert.equal(canDemoteAdmin({ id: 'player-1', role: 'member' }, 'player-1', 5), false);
});

test('canDemoteAdmin: con dos admins activos, el otro se puede degradar', () => {
  assert.equal(canDemoteAdmin({ id: 'player-9', role: 'admin' }, 'player-1', 2), true);
  assert.equal(canDemoteAdmin({ id: 'player-1', role: 'admin' }, 'player-9', 3), true);
});

test('canDemoteAdmin: un target que no es admin no amenaza el quórum', () => {
  assert.equal(canDemoteAdmin({ id: 'player-2', role: 'member' }, 'player-1', 1), true);
});
