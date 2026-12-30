'use client';

/** CRUD de jugadores: alta/edición en modal, archivado sin borrar historial. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, LoaderCircle, Pencil, Plus, Users } from 'lucide-react';

import { setPlayerRoleAction, unlinkPlayerAction } from '../actions/auth.ts';
import { createPlayerAction, setPlayerActiveAction, updatePlayerAction } from '../actions/players.ts';
import { AVATAR_COLORS } from '../lib/games.ts';
import type { LeaderboardRow } from '../lib/stats.ts';
import { cn, formatPercent } from '../lib/utils.ts';
import type { Player } from '../types/database.ts';
import type { PlayerRole } from '../types/auth.ts';
import { Modal } from './modal.tsx';
import { PlayerLinkBadge } from './auth/PlayerLinkBadge.tsx';
import { PlayerAvatar } from './player-avatar.tsx';
import { useToast } from './toast.tsx';

function displayName(player: Player): string {
  return player.nickname || player.name;
}

export function PlayerFormModal({
  open,
  onClose,
  player,
}: {
  open: boolean;
  onClose: () => void;
  player?: Player | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [name, setName] = useState(player?.name ?? '');
  const [nickname, setNickname] = useState(player?.nickname ?? '');
  const [color, setColor] = useState(player?.avatar_color ?? AVATAR_COLORS[0] ?? '#3b82f6');
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (pending) return;
    setPending(true);
    const result = player
      ? await updatePlayerAction(player.id, { name, nickname, avatar_color: color })
      : await createPlayerAction({ name, nickname, avatar_color: color });
    setPending(false);
    if (result.ok) {
      showToast({
        title: player ? 'Jugador actualizado' : `¡${name.trim()} se sumó al grupo!`,
        variant: 'success',
      });
      onClose();
      router.refresh();
    } else {
      showToast({ title: 'No pudimos guardar', description: result.error, variant: 'error' });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={player ? 'Editar jugador' : 'Nuevo jugador'}>
      <div className="space-y-3.5">
        <div className="flex items-center gap-3">
          <PlayerAvatar name={name || '?'} color={color} size="lg" />
          <div className="flex-1 space-y-2.5">
            <div>
              <label htmlFor="player-name" className="mb-1 block text-xs font-semibold">
                Nombre
              </label>
              <input
                id="player-name"
                className="input"
                value={name}
                maxLength={40}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="player-nickname" className="mb-1 block text-xs font-semibold">
                Apodo <span className="font-normal text-muted-foreground">(opcional)</span>
              </label>
              <input
                id="player-nickname"
                className="input"
                value={nickname}
                maxLength={40}
                placeholder="Como le dicen en la mesa"
                onChange={(event) => setNickname(event.target.value)}
              />
            </div>
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold">Color de avatar</p>
          <div className="flex flex-wrap gap-1.5">
            {AVATAR_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                aria-label={`Color ${option}`}
                onClick={() => setColor(option)}
                className={cn(
                  'size-8 rounded-full transition-transform',
                  color === option && 'scale-110 outline outline-2 outline-offset-2 outline-accent',
                )}
                style={{ backgroundColor: option }}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={pending}>
            {pending ? <LoaderCircle size={14} strokeWidth={2.5} className="animate-spin" /> : null}
            {player ? 'Guardar cambios' : 'Crear jugador'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function PlayersList({
  players,
  leaderboard,
  viewerPlayerId,
  viewerIsAdmin,
  activeAdminCount,
}: {
  players: Player[];
  leaderboard: LeaderboardRow[];
  viewerPlayerId: string;
  viewerIsAdmin: boolean;
  activeAdminCount: number;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const rowsById = useMemo(() => new Map(leaderboard.map((r) => [r.playerId, r])), [leaderboard]);
  const [modal, setModal] = useState<{ open: boolean; player: Player | null }>({ open: false, player: null });
  const [busyId, setBusyId] = useState<string | null>(null);

  const active = players.filter((p) => p.is_active);
  const archived = players.filter((p) => !p.is_active);

  const toggleActive = async (player: Player) => {
    setBusyId(player.id);
    const result = await setPlayerActiveAction(player.id, !player.is_active);
    setBusyId(null);
    if (result.ok) {
      showToast({
        title: player.is_active
          ? `${displayName(player)} quedó archivado`
          : `${displayName(player)} vuelve a la mesa`,
        description: player.is_active ? 'Su historial se conserva entero.' : undefined,
        variant: 'success',
      });
      router.refresh();
    } else {
      showToast({ title: 'No pudimos actualizar', description: result.error, variant: 'error' });
    }
  };

  const handleUnlink = async (playerId: string) => {
    const result = await unlinkPlayerAction(playerId);
    if (result.ok) {
      showToast({ title: 'Cuenta desvinculada', description: 'El perfil queda como perfil local.', variant: 'success' });
      router.refresh();
    } else {
      showToast({ title: 'No se pudo desvincular', description: result.error, variant: 'error' });
    }
  };

  const handleSetRole = async (playerId: string, role: PlayerRole) => {
    const result = await setPlayerRoleAction(playerId, role);
    if (result.ok) {
      showToast({ title: role === 'admin' ? 'Ahora es admin' : 'Volvió a ser miembro', variant: 'success' });
      router.refresh();
    } else {
      showToast({ title: 'No se pudo cambiar el rol', description: result.error, variant: 'error' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button type="button" className="btn btn-primary" onClick={() => setModal({ open: true, player: null })}>
          <Plus size={16} strokeWidth={2.5} /> Nuevo jugador
        </button>
      </div>

      {active.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <Users size={26} strokeWidth={2.5} />
          </span>
          <p className="text-base font-bold">Todavía no hay jugadores</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Creá a los del grupo: después los elegís al cargar cada partida.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {active.map((player) => {
            const row = rowsById.get(player.id);
            return (
              <div key={player.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <PlayerAvatar name={player.name} color={player.avatar_color} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold leading-tight">{player.name}</p>
                    {player.nickname ? (
                      <p className="truncate text-xs text-muted-foreground">«{player.nickname}»</p>
                    ) : null}
                    <div className="mt-1.5">
                      <PlayerLinkBadge
                        playerId={player.id}
                        authUserId={player.auth_user_id}
                        linkedEmail={player.linked_email}
                        playerRole={player.role ?? 'member'}
                        viewerIsAdmin={viewerIsAdmin}
                        protectedAdmin={
                          player.role === 'admin' && (activeAdminCount <= 1 || player.id === viewerPlayerId)
                        }
                        onUnlink={(playerId) => void handleUnlink(playerId)}
                        onSetRole={(playerId, role) => void handleSetRole(playerId, role)}
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-xs text-muted-foreground">
                  {row
                    ? `${row.played} ${row.played === 1 ? 'partida' : 'partidas'} · ${row.wins}V · ${formatPercent(row.winrate)}`
                    : 'Sin partidas todavía'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/players/${player.id}`} className="btn btn-ghost btn-sm">
                    Ver perfil
                  </Link>
                  {viewerIsAdmin || player.id === viewerPlayerId ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setModal({ open: true, player })}
                    >
                      <Pencil size={13} strokeWidth={2.5} /> Editar
                    </button>
                  ) : null}
                  {viewerIsAdmin ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void toggleActive(player)}
                      disabled={busyId === player.id}
                    >
                      {busyId === player.id ? (
                        <LoaderCircle size={13} strokeWidth={2.5} className="animate-spin" />
                      ) : (
                        <Archive size={13} strokeWidth={2.5} />
                      )}
                      Archivar
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {archived.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-bold text-muted-foreground">Archivados ({archived.length})</h2>
          <div className="space-y-2">
            {archived.map((player) => (
              <div key={player.id} className="card flex items-center gap-3 p-3">
                <PlayerAvatar name={player.name} color={player.avatar_color} size="sm" />
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">
                  {displayName(player)}
                </p>
                {viewerIsAdmin ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void toggleActive(player)}
                    disabled={busyId === player.id}
                  >
                    {busyId === player.id ? (
                      <LoaderCircle size={13} strokeWidth={2.5} className="animate-spin" />
                    ) : (
                      <ArchiveRestore size={13} strokeWidth={2.5} />
                    )}
                    Activar
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <PlayerFormModal
        key={modal.player?.id ?? 'nuevo'}
        open={modal.open}
        onClose={() => setModal((current) => ({ ...current, open: false }))}
        player={modal.player}
      />
    </div>
  );
}
