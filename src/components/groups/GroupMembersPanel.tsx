'use client';

/** Miembros del grupo: cablea GroupMembersList con las actions del servidor. */
import { useRouter } from 'next/navigation';

import {
  addLocalPlayerToGroupAction,
  removeMemberFromGroupAction,
  transferOwnershipAction,
  updateMemberRoleAction,
} from '../../actions/groups.ts';
import { GroupMembersList } from './GroupMembersList.tsx';
import { useToast } from '../toast.tsx';
import type { GroupMemberDetail, GroupRole } from '../../types/groups.ts';

export function GroupMembersPanel({
  groupId,
  members,
  viewerPlayerId,
  viewerRole,
}: {
  groupId: string;
  members: GroupMemberDetail[];
  viewerPlayerId: string;
  viewerRole: GroupRole;
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const refreshOrToast = (result: { ok: boolean; error?: string }, okTitle: string) => {
    if (result.ok) {
      showToast({ title: okTitle, variant: 'success' });
      router.refresh();
    } else {
      showToast({ title: 'No se pudo actualizar', description: result.error, variant: 'error' });
    }
  };

  return (
    <GroupMembersList
      members={members}
      viewerPlayerId={viewerPlayerId}
      viewerRole={viewerRole}
      onSetRole={(playerId, role) => {
        void updateMemberRoleAction({ groupId, playerId, role }).then((r) =>
          refreshOrToast(r, role === 'admin' ? 'Ahora es admin del grupo' : 'Volvió a miembro'),
        );
      }}
      onTransferOwnership={(playerId) => {
        void transferOwnershipAction({ groupId, playerId }).then((r) =>
          refreshOrToast(r, '¡Grupo transferido! Quedaste como admin'),
        );
      }}
      onRemoveMember={(playerId) => {
        void removeMemberFromGroupAction({ groupId, playerId }).then((r) =>
          refreshOrToast(r, 'Miembro removido (su historial se conserva)'),
        );
      }}
      onAddLocalPlayer={(input) => {
        void addLocalPlayerToGroupAction({ groupId, ...input }).then((r) =>
          refreshOrToast(r, 'Jugador agregado al grupo'),
        );
      }}
    />
  );
}
