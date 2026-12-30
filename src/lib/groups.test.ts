/**
 * Tests unitarios de src/lib/groups.ts (node --test, sin dependencias).
 *
 * Cubre lo exigido por la spec: códigos de invitación (charset sin
 * ambiguos + normalización), decisiones de reingreso, RBAC de
 * membresías (matriz completa), badges de jugador (sin invite_code) y
 * resolución del alcance de estadísticas.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canDeleteGroup,
  canLeaveGroup,
  canManageGroup,
  canRegenerateInvite,
  canRemoveMember,
  classifyPlayerGroups,
  generateInviteCode,
  normalizeInviteCode,
  resolveRejoinDecision,
  resolveStatsScope,
  slugifyGroupName,
} from './groups.ts';

/* ── códigos de invitación ───────────────────────────────────────────── */

test('generateInviteCode: 8 mayúsculas del charset, sin 0/O/1/I', () => {
  for (let i = 0; i < 300; i += 1) {
    const code = generateInviteCode();
    assert.equal(code.length, 8, `largo fijo de 8 (salió «${code}»)`);
    assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/, 'solo caracteres del abecedario sin ambiguos');
    assert.equal(/[0O1I]/.test(code), false, 'jamás 0, O, 1 ni I');
  }
});

test('normalizeInviteCode: trim, mayúsculas y sin espacios internos', () => {
  assert.equal(normalizeInviteCode('  abcd efgh  '), 'ABCDEFGH');
  assert.equal(normalizeInviteCode(' aB3fKp9z '), 'AB3FKP9Z');
  assert.equal(normalizeInviteCode('ABCDEFGH'), 'ABCDEFGH');
});

test('slugifyGroupName: minúsculas, sin acentos y separado con guiones', () => {
  assert.equal(slugifyGroupName('Los Colonos de Catán'), 'los-colonos-de-catan');
  assert.equal(slugifyGroupName('  Mesa de los martes!  '), 'mesa-de-los-martes');
});

/* ── reingreso por código ────────────────────────────────────────────── */

test('resolveRejoinDecision: insert / reactivate / already-active', () => {
  assert.equal(resolveRejoinDecision(null), 'insert');
  assert.equal(resolveRejoinDecision({ leftAt: '2026-12-01T00:00:00.000Z' }), 'reactivate');
  assert.equal(resolveRejoinDecision({ leftAt: null }), 'already-active');
});

/* ── RBAC de membresías ──────────────────────────────────────────────── */

test('canManageGroup / canRegenerateInvite: owner y admin sí, member no', () => {
  for (const role of ['owner', 'admin'] as const) {
    assert.equal(canManageGroup(role), true, `${role} gestiona el grupo`);
    assert.equal(canRegenerateInvite(role), true, `${role} regenera el código`);
  }
  assert.equal(canManageGroup('member'), false);
  assert.equal(canRegenerateInvite('member'), false);
});

test('canDeleteGroup: solo el owner', () => {
  assert.equal(canDeleteGroup('owner'), true);
  assert.equal(canDeleteGroup('admin'), false);
  assert.equal(canDeleteGroup('member'), false);
});

test('canRemoveMember: matriz completa de roles, self siempre bloqueado', () => {
  const targets = ['owner', 'admin', 'member'] as const;

  // El owner saca a cualquiera (incl. admins y otros owners)…
  for (const target of targets) {
    assert.equal(
      canRemoveMember({ role: 'owner' }, { role: target, isSelf: false }),
      true,
      `owner → ${target}`,
    );
  }
  // …menos a sí mismo (salir del grupo es leave, no remove).
  assert.equal(canRemoveMember({ role: 'owner' }, { role: 'owner', isSelf: true }), false);

  // Un admin solo saca a members.
  assert.equal(canRemoveMember({ role: 'admin' }, { role: 'member', isSelf: false }), true);
  assert.equal(canRemoveMember({ role: 'admin' }, { role: 'admin', isSelf: false }), false);
  assert.equal(canRemoveMember({ role: 'admin' }, { role: 'owner', isSelf: false }), false);
  assert.equal(canRemoveMember({ role: 'admin' }, { role: 'member', isSelf: true }), false);

  // Un member no saca a nadie.
  for (const target of targets) {
    assert.equal(
      canRemoveMember({ role: 'member' }, { role: target, isSelf: false }),
      false,
      `member → ${target}`,
    );
  }
});

test('canLeaveGroup: member y admin salen siempre', () => {
  assert.deepEqual(canLeaveGroup({ role: 'member' }, { owners: 1, actives: 5 }), { allowed: true, reason: 'ok' });
  assert.deepEqual(canLeaveGroup({ role: 'admin' }, { owners: 2, actives: 6 }), { allowed: true, reason: 'ok' });
});

test('canLeaveGroup: único owner con otros activos NO sale (transfiere primero)', () => {
  assert.deepEqual(canLeaveGroup({ role: 'owner' }, { owners: 1, actives: 3 }), {
    allowed: false,
    reason: 'sole-owner-with-members',
  });
});

test('canLeaveGroup: único owner siendo único miembro activo → sale y el grupo se elimina', () => {
  assert.deepEqual(canLeaveGroup({ role: 'owner' }, { owners: 1, actives: 1 }), {
    allowed: true,
    reason: 'ok-delete-group',
  });
});

test('canLeaveGroup: con 2 owners, uno sale libre', () => {
  assert.deepEqual(canLeaveGroup({ role: 'owner' }, { owners: 2, actives: 4 }), { allowed: true, reason: 'ok' });
  assert.deepEqual(canLeaveGroup({ role: 'owner' }, { owners: 2, actives: 2 }), { allowed: true, reason: 'ok' });
});

/* ── badges «Juega en:» ──────────────────────────────────────────────── */

test('classifyPlayerGroups: solo activas, sharedWithViewer por el set y sin invite_code', () => {
  const all = [
    { groupId: 'g1', slug: 'mesa-de-los-martes', name: 'Mesa de los martes', icon: '🎲', accentColor: '#22c55e', leftAt: null },
    { groupId: 'g2', slug: 'cataneros', name: 'Cataneros', icon: '🏔️', accentColor: '#3b82f6', leftAt: '2026-11-01T00:00:00.000Z' },
    { groupId: 'g3', slug: 'spoilers', name: 'Spoilers', icon: '🎯', accentColor: '#f97316', leftAt: null },
  ];
  const badges = classifyPlayerGroups(all, new Set(['g1']));

  assert.equal(badges.length, 2, 'la membresía con leftAt no aparece');
  assert.deepEqual(
    badges.map((b) => b.groupId),
    ['g1', 'g3'],
  );

  const first = badges[0];
  assert.ok(first, 'g1 está primero');
  // El objeto devuelto JAMÁS tiene clave invite_code.
  assert.deepEqual([...Object.keys(first)].sort(), [
    'accentColor',
    'groupId',
    'icon',
    'name',
    'sharedWithViewer',
    'slug',
  ]);
  assert.equal('invite_code' in first, false, 'el invite_code no viaja en el badge');
  assert.equal(first.sharedWithViewer, true, 'g1 lo comparte con quien mira');
  assert.equal(badges[1]?.sharedWithViewer, false, 'g3 no lo comparte con quien mira');
});

/* ── alcance de estadísticas ─────────────────────────────────────────── */

test('resolveStatsScope: null/undefined/vacío/"all" → "all"', () => {
  assert.equal(resolveStatsScope(null, ['g1']), 'all');
  assert.equal(resolveStatsScope(undefined, ['g1']), 'all');
  assert.equal(resolveStatsScope('', ['g1']), 'all');
  assert.equal(resolveStatsScope('all', ['g1']), 'all');
});

test('resolveStatsScope: groupId ajeno cae a "all"', () => {
  assert.equal(resolveStatsScope('g-ajeno', ['g1', 'g2']), 'all');
  assert.equal(resolveStatsScope('g1', []), 'all', 'sin grupos permitidos tampoco filtra');
});

test('resolveStatsScope: groupId permitido → { groupId }', () => {
  assert.deepEqual(resolveStatsScope('g2', ['g1', 'g2']), { groupId: 'g2' });
  assert.deepEqual(resolveStatsScope('  g1  ', ['g1']), { groupId: 'g1' }, 'tolera espacios de la URL');
});

test('resolveStatsScope: "standalone" → partidas sueltas', () => {
  assert.equal(resolveStatsScope('standalone', ['g1']), 'standalone');
  assert.equal(resolveStatsScope('standalone', []), 'standalone');
});
