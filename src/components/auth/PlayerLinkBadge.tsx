'use client';

/**
 * Estado de vínculo de un jugador para su card: «Cuenta vinculada» /
 * «Sin cuenta · perfil local», con los controles de admin (desvincular y
 * cambiar rol) detrás de una confirmación. No importa acciones de servidor:
 * recibe callbacks por props y les pasa el playerId.
 *
 * Nota: el contrato PlayerLinkBadgeProps (src/types/auth.ts) no incluye
 * playerId, pero onUnlink/onSetRole lo esperan como argumento. Lo recibimos
 * como prop opcional para que el padre pueda compartir un mismo handler
 * entre todas las cards; si el padre ya bindea el callback por jugador,
 * puede omitirlo sin problema.
 */
import { useState } from 'react';
import { Pencil, ShieldCheck, X } from 'lucide-react';

import type { PlayerLinkBadgeProps, PlayerRole } from '../../types/auth.ts';
import { ConfirmDialog } from '../modal.tsx';
import { Badge } from '../ui.tsx';

export function PlayerLinkBadge({
  authUserId,
  linkedEmail,
  playerRole,
  viewerIsAdmin,
  protectedAdmin,
  onUnlink,
  onSetRole,
  playerId,
}: PlayerLinkBadgeProps & { playerId?: string }) {
  const [askUnlink, setAskUnlink] = useState(false);
  const [askRole, setAskRole] = useState(false);

  const isAdmin = playerRole === 'admin';
  const nextRole: PlayerRole = isAdmin ? 'member' : 'admin';
  const id = playerId ?? '';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {authUserId ? (
          <>
            <Badge tone="success">
              <ShieldCheck size={11} strokeWidth={2.5} /> Cuenta vinculada
            </Badge>
            {linkedEmail ? (
              <span className="min-w-0 max-w-full truncate text-xs text-muted-foreground">{linkedEmail}</span>
            ) : null}
          </>
        ) : (
          <Badge>Sin cuenta · perfil local</Badge>
        )}
      </div>

      {viewerIsAdmin && authUserId ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setAskUnlink(true)}
            disabled={protectedAdmin}
            title={
              protectedAdmin
                ? 'Es el último administrador activo: no se puede desvincular.'
                : 'Desvincular la cuenta de este perfil.'
            }
          >
            <X size={13} strokeWidth={2.5} /> Desvincular
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setAskRole(true)}
            disabled={protectedAdmin}
            title={
              protectedAdmin
                ? 'Es el último administrador activo: no se puede cambiar el rol.'
                : 'Cambiar el rol de este perfil.'
            }
          >
            {isAdmin ? <Pencil size={13} strokeWidth={2.5} /> : <ShieldCheck size={13} strokeWidth={2.5} />}
            {isAdmin ? 'Pasar a miembro' : 'Pasar a admin'}
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={askUnlink}
        onClose={() => setAskUnlink(false)}
        onConfirm={() => {
          setAskUnlink(false);
          onUnlink(id);
        }}
        title="¿Desvincular la cuenta?"
        description="El jugador vuelve a ser un perfil local y va a poder reclamarlo con otra cuenta. Su historial de partidas no se toca."
        confirmLabel="Desvincular"
        danger
      />

      <ConfirmDialog
        open={askRole}
        onClose={() => setAskRole(false)}
        onConfirm={() => {
          setAskRole(false);
          onSetRole(id, nextRole);
        }}
        title={isAdmin ? '¿Pasar a miembro?' : '¿Pasar a admin?'}
        description={
          isAdmin
            ? 'Va a dejar de administrar el grupo: no va a poder editar partidas de otros ni gestionar jugadores.'
            : 'Va a poder editar cualquier partida y gestionar los jugadores del grupo.'
        }
        confirmLabel={isAdmin ? 'Pasar a miembro' : 'Pasar a admin'}
      />
    </div>
  );
}
