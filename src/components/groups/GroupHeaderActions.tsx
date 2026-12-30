'use client';

/** Botón de ajustes del grupo + modal completo, cableado a las actions. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Settings } from 'lucide-react';

import {
  deleteGroupAction,
  leaveGroupAction,
  regenerateInviteCodeAction,
  updateGroupAction,
} from '../../actions/groups.ts';
import { GroupSettingsModal } from './GroupSettingsModal.tsx';
import { useToast } from '../toast.tsx';
import type { GroupSummary } from '../../types/groups.ts';

type UpdateResult = Promise<{ ok: boolean; error?: string }>;
type RedirectResult = Promise<{ ok: boolean; error?: string; redirectTo?: string }>;

export function GroupHeaderActions({
  group,
  joinUrl,
  viewerIsSoleOwner,
}: {
  group: GroupSummary;
  joinUrl: string;
  viewerIsSoleOwner: boolean;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);

  const handleUpdate = async (input: {
    name?: string;
    icon?: string;
    accentColor?: string;
    description?: string;
  }): UpdateResult => {
    const result = await updateGroupAction({ groupId: group.id, ...input });
    if (result.ok) {
      showToast({ title: 'Grupo actualizado', variant: 'success' });
      router.refresh();
      return { ok: true };
    }
    showToast({ title: 'No se pudo actualizar', description: result.error, variant: 'error' });
    return { ok: false, error: result.error };
  };

  const handleRegenerate = async (): Promise<{ ok: boolean; error?: string; code?: string }> => {
    const result = await regenerateInviteCodeAction(group.id);
    if (result.ok) {
      showToast({ title: 'Código nuevo listo', description: 'El anterior dejó de funcionar.', variant: 'success' });
      router.refresh();
      return { ok: true, code: result.data.code };
    }
    showToast({ title: 'No se pudo regenerar', description: result.error, variant: 'error' });
    return { ok: false, error: result.error };
  };

  const handleLeave = async (): RedirectResult => {
    const result = await leaveGroupAction(group.id);
    if (result.ok) {
      showToast({ title: 'Saliste del grupo', description: 'Tu historial queda intacto.', variant: 'success' });
      router.push('/groups');
      router.refresh();
      return { ok: true, redirectTo: '/groups' };
    }
    showToast({ title: 'No se pudo salir', description: result.error, variant: 'error' });
    return { ok: false, error: result.error };
  };

  const handleDelete = async (): RedirectResult => {
    const result = await deleteGroupAction(group.id);
    if (result.ok) {
      showToast({ title: 'Grupo eliminado', description: 'Las partidas quedaron como sueltas.', variant: 'success' });
      router.push('/groups');
      router.refresh();
      return { ok: true, redirectTo: '/groups' };
    }
    showToast({ title: 'No se pudo eliminar', description: result.error, variant: 'error' });
    return { ok: false, error: result.error };
  };

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
        <Settings size={14} strokeWidth={2.5} /> Ajustes
      </button>
      <GroupSettingsModal
        open={open}
        onClose={() => setOpen(false)}
        group={group}
        joinUrl={joinUrl}
        onUpdate={handleUpdate}
        onRegenerateInvite={handleRegenerate}
        onLeave={handleLeave}
        onDelete={handleDelete}
        viewerIsSoleOwner={viewerIsSoleOwner}
      />
    </>
  );
}
