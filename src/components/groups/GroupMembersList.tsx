'use client';

/**
 * Lista de miembros del grupo con gestión: promover/degradar admins,
 * transferir la propiedad (solo el dueño), sacar miembros y sumar
 * jugadores locales. Las acciones llegan por props; la lista solo decide
 * qué botones corresponden según el rol del que mira y el del objetivo:
 * nunca sobre uno mismo ni sobre dueños, y el admin solo toca a members.
 */
import { useState } from 'react';
import { Crown, Plus, ShieldCheck, ShieldOff, UserMinus } from 'lucide-react';

import { AVATAR_COLORS } from '../../lib/games.ts';
import { cn, formatDate } from '../../lib/utils.ts';
import type { GroupMemberDetail, GroupMembersListProps, GroupRole } from '../../types/groups.ts';
import { ConfirmDialog } from '../modal.tsx';
import { PlayerAvatar } from '../player-avatar.tsx';
import { Badge } from '../ui.tsx';

/** Badge de rol (mismo criterio que la card del grupo). */
function RoleBadge({ role }: { role: GroupRole }) {
  if (role === 'owner') {
    return (
      <Badge tone="accent">
        <Crown size={11} strokeWidth={2.5} /> Dueño
      </Badge>
    );
  }
  if (role === 'admin') {
    return (
      <Badge tone="neutral">
        <ShieldCheck size={11} strokeWidth={2.5} /> Admin
      </Badge>
    );
  }
  return <Badge tone="neutral">Miembro</Badge>;
}

/** Avatar del miembro: foto si tiene (con fallback si falla) o iniciales. */
function MemberAvatar({ member }: { member: GroupMemberDetail }) {
  const [broken, setBroken] = useState(false);
  if (member.avatarUrl !== null && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={member.avatarUrl}
        alt=""
        onError={() => setBroken(true)}
        className="size-9 shrink-0 rounded-full object-cover ring-1 ring-white/25"
      />
    );
  }
  return <PlayerAvatar name={member.name} color={member.avatarColor} />;
}

/** Mini form inline de jugador local: nombre, apodo y color de avatar. */
function AddLocalPlayerForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: GroupMembersListProps['onAddLocalPlayer'];
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[0] ?? '#ef4444');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const trimmedName = name.trim();
    if (trimmedName === '') {
      setError('Poné un nombre para el jugador.');
      return;
    }
    const trimmedNickname = nickname.trim();
    onSubmit({
      name: trimmedName,
      nickname: trimmedNickname === '' ? undefined : trimmedNickname,
      avatarColor: color,
    });
  };

  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3">
      <div className="flex items-center gap-3">
        <PlayerAvatar name={name || '?'} color={color} />
        <div className="min-w-0 flex-1 space-y-2">
          <input
            aria-label="Nombre del jugador"
            className="input h-9 py-2 text-sm"
            value={name}
            maxLength={40}
            placeholder="Nombre"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          <input
            aria-label="Apodo del jugador (opcional)"
            className="input h-9 py-2 text-sm"
            value={nickname}
            maxLength={40}
            placeholder="Apodo (opcional)"
            onChange={(event) => setNickname(event.target.value)}
          />
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {AVATAR_COLORS.map((option) => (
          <button
            key={option}
            type="button"
            aria-label={`Color ${option}`}
            onClick={() => setColor(option)}
            className={cn(
              'size-6 rounded-full transition-transform',
              color === option && 'scale-110 outline outline-2 outline-offset-2 outline-accent',
            )}
            style={{ backgroundColor: option }}
          />
        ))}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={submit}>
          Agregar jugador
        </button>
      </div>
    </div>
  );
}

export function GroupMembersList({
  members,
  viewerPlayerId,
  viewerRole,
  onSetRole,
  onTransferOwnership,
  onRemoveMember,
  onAddLocalPlayer,
}: GroupMembersListProps) {
  const [transferTarget, setTransferTarget] = useState<GroupMemberDetail | null>(null);
  const [removeTarget, setRemoveTarget] = useState<GroupMemberDetail | null>(null);
  const [adding, setAdding] = useState(false);

  const canManage = viewerRole === 'owner' || viewerRole === 'admin';

  // Nunca acciones sobre el propio viewer ni sobre dueños.
  const canActOn = (member: GroupMemberDetail): boolean =>
    member.playerId !== viewerPlayerId && member.role !== 'owner';

  // Owner puede todo; admin solo a members (techo de canRemoveMember).
  const canModify = (member: GroupMemberDetail): boolean =>
    canManage && canActOn(member) && (viewerRole === 'owner' || member.role === 'member');

  return (
    <div className="space-y-3">
      <ul className="card divide-y divide-border">
        {members.length === 0 ? (
          <li className="p-4 text-sm text-muted-foreground">Todavía no hay miembros en este grupo.</li>
        ) : (
          members.map((member) => {
            const showTransfer = viewerRole === 'owner' && canActOn(member);
            const showModify = canModify(member);
            return (
              <li key={member.playerId} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                <MemberAvatar member={member} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold leading-tight">
                    {member.name}
                    {member.playerId === viewerPlayerId ? (
                      <span className="ml-1.5 font-normal text-muted-foreground">(vos)</span>
                    ) : null}
                  </p>
                  {member.nickname !== null ? (
                    <p className="truncate text-xs text-muted-foreground">«{member.nickname}»</p>
                  ) : null}
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-none text-muted-foreground">
                    <span>Desde {formatDate(member.joinedAt)}</span>
                    {member.isAccountLinked ? (
                      <span title="Tiene cuenta vinculada" className="inline-flex items-center gap-1">
                        <ShieldCheck size={11} strokeWidth={2.5} aria-hidden="true" /> Cuenta vinculada
                      </span>
                    ) : (
                      <span title="Jugador local: sin cuenta vinculada">Invitado</span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <RoleBadge role={member.role} />
                  {showTransfer ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Transferir la propiedad del grupo"
                      onClick={() => setTransferTarget(member)}
                    >
                      <Crown size={13} strokeWidth={2.5} /> Transferir
                    </button>
                  ) : null}
                  {showModify && member.role === 'member' ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Dar permisos de admin del grupo"
                      onClick={() => onSetRole(member.playerId, 'admin')}
                    >
                      <ShieldCheck size={13} strokeWidth={2.5} /> Hacer admin
                    </button>
                  ) : null}
                  {showModify && member.role === 'admin' ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      title="Quitar permisos de admin del grupo"
                      onClick={() => onSetRole(member.playerId, 'member')}
                    >
                      <ShieldOff size={13} strokeWidth={2.5} /> Quitar admin
                    </button>
                  ) : null}
                  {showModify ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-danger"
                      title="Sacar del grupo"
                      onClick={() => setRemoveTarget(member)}
                    >
                      <UserMinus size={13} strokeWidth={2.5} /> Sacar
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })
        )}
      </ul>

      {canManage ? (
        adding ? (
          <AddLocalPlayerForm
            onSubmit={(input) => {
              onAddLocalPlayer(input);
              setAdding(false);
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            className="btn btn-ghost w-full border-dashed"
            onClick={() => setAdding(true)}
          >
            <Plus size={15} strokeWidth={2.5} /> Agregar jugador local
          </button>
        )
      ) : null}

      <ConfirmDialog
        open={transferTarget !== null}
        onClose={() => setTransferTarget(null)}
        onConfirm={() => {
          if (transferTarget !== null) onTransferOwnership(transferTarget.playerId);
          setTransferTarget(null);
        }}
        title="¿Transferir la propiedad?"
        description={`«${transferTarget?.name ?? ''}» pasa a ser dueño del grupo y vos quedás como admin. No se puede deshacer.`}
        confirmLabel="Transferir"
      />
      <ConfirmDialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget !== null) onRemoveMember(removeTarget.playerId);
          setRemoveTarget(null);
        }}
        title={`¿Sacar a ${removeTarget?.name ?? ''} del grupo?`}
        description={`«${removeTarget?.name ?? ''}» deja de ver las estadísticas del grupo. Sus partidas ya cargadas siguen contando y puede volver con el código de invitación.`}
        confirmLabel="Sacar del grupo"
        danger
      />
    </div>
  );
}
