'use client';

/** Reasigna una partida a un grupo (o la vuelve «suelta»): author/admin. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FolderInput } from 'lucide-react';

import { assignMatchGroupAction } from '../../actions/groups.ts';
import { useToast } from '../toast.tsx';

export function MatchGroupAssign({
  matchId,
  currentGroupId,
  groups,
}: {
  matchId: string;
  currentGroupId: string | null;
  groups: Array<{ id: string; name: string; icon: string | null }>;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, setPending] = useState(false);

  const handleChange = async (value: string) => {
    const groupId = value === '' ? null : value;
    setPending(true);
    const result = await assignMatchGroupAction({ matchId, groupId });
    setPending(false);
    if (result.ok) {
      showToast({
        title: groupId === null ? 'Volvió a partida suelta' : 'Partida asignada al grupo',
        variant: 'success',
      });
      router.refresh();
    } else {
      showToast({ title: 'No se pudo reasignar', description: result.error, variant: 'error' });
    }
  };

  return (
    <label className="card inline-flex items-center gap-1.5 px-2 py-1.5 text-sm">
      <FolderInput size={14} strokeWidth={2.5} className="text-muted-foreground" />
      <select
        className="bg-transparent text-sm font-semibold outline-none"
        value={currentGroupId ?? ''}
        disabled={pending}
        onChange={(event) => void handleChange(event.target.value)}
        aria-label="Grupo de la partida"
      >
        <option value="">Partida suelta</option>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>
            {g.icon ? `${g.icon} ` : ''}
            {g.name}
          </option>
        ))}
      </select>
    </label>
  );
}
