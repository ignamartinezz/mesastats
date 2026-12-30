'use client';

/**
 * Toolbar de /groups: alta de grupo y unión por código. Cablea las actions
 * del servidor con los modales de src/components/groups.
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';

import { createGroupAction, joinGroupByCodeAction } from '../../actions/groups.ts';
import { CreateGroupModal } from './CreateGroupModal.tsx';
import { JoinGroupCard } from './JoinGroupCard.tsx';
import { useToast } from '../toast.tsx';

export function GroupsClient() {
  const router = useRouter();
  const { showToast } = useToast();
  const [createOpen, setCreateOpen] = useState(false);

  const handleCreate = async (input: {
    name: string;
    icon: string;
    accentColor: string;
    description?: string;
  }) => {
    const result = await createGroupAction(input);
    if (result.ok) {
      showToast({ title: 'Grupo creado', description: 'Ya sos su owner: compartí el código cuando quieras.', variant: 'success' });
      router.push(`/groups/${result.data.slug}`);
      return { ok: true as const };
    }
    return { ok: false as const, error: result.error };
  };

  const handleJoin = async (code: string) => {
    const result = await joinGroupByCodeAction(code);
    if (result.ok) {
      showToast({ title: '¡Bienvenido al grupo!', variant: 'success' });
      router.push(`/groups/${result.data.slug}`);
      return { ok: true as const };
    }
    showToast({ title: 'No pudimos unirte', description: result.error, variant: 'error' });
    return { ok: false as const, error: result.error };
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
        <Plus size={16} strokeWidth={2.5} /> Crear grupo
      </button>
      <div className="sm:min-w-72 sm:flex-1">
        <JoinGroupCard preview={null} code={null} onJoin={handleJoin} alreadyMember={false} />
      </div>
      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} onCreate={handleCreate} />
    </div>
  );
}
