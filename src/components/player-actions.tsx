'use client';

/** Acciones del perfil: editar (modal), archivar/reactivar y eliminar. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Archive, ArchiveRestore, LoaderCircle, Pencil, Trash2 } from 'lucide-react';

import { deletePlayerAction, setPlayerActiveAction } from '../actions/players.ts';
import { PlayerFormModal } from './players-list.tsx';
import { ConfirmDialog } from './modal.tsx';
import { useToast } from './toast.tsx';
import type { Player } from '../types/database.ts';

export function PlayerActions({
  player,
  hasMatches,
  viewerIsAdmin,
  isOwn,
}: {
  player: Player;
  hasMatches: boolean;
  viewerIsAdmin: boolean;
  isOwn: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<'active' | 'delete' | null>(null);

  const toggleActive = async () => {
    setBusy('active');
    const result = await setPlayerActiveAction(player.id, !player.is_active);
    setBusy(null);
    if (result.ok) {
      showToast({
        title: player.is_active ? 'Jugador archivado' : 'Jugador reactivado',
        description: player.is_active ? 'El historial se conserva entero.' : undefined,
        variant: 'success',
      });
      router.refresh();
    } else {
      showToast({ title: 'No pudimos actualizar', description: result.error, variant: 'error' });
    }
  };

  const handleDelete = async () => {
    setBusy('delete');
    const result = await deletePlayerAction(player.id);
    setBusy(null);
    if (result.ok) {
      showToast({ title: 'Jugador eliminado', variant: 'success' });
      router.push('/players');
    } else {
      showToast({ title: 'No se puede eliminar', description: result.error, variant: 'error' });
    }
  };

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {isOwn || viewerIsAdmin ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditOpen(true)}>
          <Pencil size={13} strokeWidth={2.5} /> Editar
        </button>
      ) : null}
      {viewerIsAdmin ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggleActive()} disabled={busy !== null}>
          {busy === 'active' ? (
            <LoaderCircle size={13} strokeWidth={2.5} className="animate-spin" />
          ) : player.is_active ? (
            <Archive size={13} strokeWidth={2.5} />
          ) : (
            <ArchiveRestore size={13} strokeWidth={2.5} />
          )}
          {player.is_active ? 'Archivar' : 'Reactivar'}
        </button>
      ) : null}
      {viewerIsAdmin ? (
        hasMatches ? (
          <span
            title="Tiene partidas registradas: se conserva el historial (archivalo si ya no juega)."
            className="btn btn-ghost btn-sm cursor-not-allowed text-muted-foreground"
          >
            <Trash2 size={13} strokeWidth={2.5} /> Eliminar
          </span>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={13} strokeWidth={2.5} /> Eliminar
          </button>
        )
      ) : null}

      <PlayerFormModal
        key={`edit-${player.id}-${player.name}`}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        player={player}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title={`¿Eliminar a ${player.name}?`}
        description="Como no tiene partidas registradas, se puede borrar. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        danger
      />
    </div>
  );
}
