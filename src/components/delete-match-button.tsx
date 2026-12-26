'use client';

/** Eliminar partida con confirmación (borra también sus resultados). */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';

import { deleteMatchAction } from '../actions/matches.ts';
import { ConfirmDialog } from './modal.tsx';
import { useToast } from './toast.tsx';

export function DeleteMatchButton({ matchId, gameName }: { matchId: string; gameName: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);

  const handleDelete = async () => {
    const result = await deleteMatchAction(matchId);
    setOpen(false);
    if (result.ok) {
      showToast({ title: 'Partida eliminada', variant: 'success' });
      router.push('/matches');
      router.refresh();
    } else {
      showToast({ title: 'No pudimos eliminarla', description: result.error, variant: 'error' });
    }
  };

  return (
    <>
      <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setOpen(true)}>
        <Trash2 size={14} strokeWidth={2.5} /> Eliminar
      </button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={handleDelete}
        title="¿Eliminar esta partida?"
        description={`Se borra la mesa de ${gameName} con todos sus puntajes y deja de contar para las estadísticas. No se puede deshacer.`}
        confirmLabel="Eliminar"
        danger
      />
    </>
  );
}
