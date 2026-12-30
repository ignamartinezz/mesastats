'use client';

/**
 * Modal de alta de grupo: nombre, emoji (picker rápido o propio), color de
 * acento de la paleta y descripción opcional. La creación llega por props
 * (onCreate hace la action de verdad); acá hay validación amable, estado
 * de carga, toast de éxito y errores inline. El borrador vive en el form
 * interno, que se desmonta al cerrarse: reabrir arranca limpio.
 */
import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { AVATAR_COLORS } from '../../lib/games.ts';
import { cn } from '../../lib/utils.ts';
import type { CreateGroupModalProps } from '../../types/groups.ts';
import { Modal } from '../modal.tsx';
import { useToast } from '../toast.tsx';

const EMOJI_PICKS = ['🎲', '🃏', '♟️', '🐉', '🚀', '🌵', '🎯', '🪐'];

/** Paleta de acento: siempre incluye el color elegido, aunque sea propio. */
function accentSwatches(current: string): string[] {
  return AVATAR_COLORS.includes(current) ? AVATAR_COLORS : [current, ...AVATAR_COLORS];
}

function CreateGroupForm({ onClose, onCreate }: { onClose: () => void; onCreate: CreateGroupModalProps['onCreate'] }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('🎲');
  const [color, setColor] = useState(AVATAR_COLORS[7] ?? '#3b82f6');
  const [description, setDescription] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (pending) return;
    const trimmedName = name.trim();
    const trimmedIcon = icon.trim();
    if (trimmedName === '') {
      setError('Poné un nombre para el grupo.');
      return;
    }
    if (trimmedIcon === '') {
      setError('Elegí un ícono para el grupo.');
      return;
    }
    setPending(true);
    setError(null);
    const trimmedDescription = description.trim();
    const result = await onCreate({
      name: trimmedName,
      icon: trimmedIcon,
      accentColor: color,
      description: trimmedDescription === '' ? undefined : trimmedDescription,
    });
    setPending(false);
    if (result.ok) {
      showToast({
        title: `¡${trimmedName} quedó creado!`,
        description: 'Compartí el código de invitación para sumar a la mesa.',
        variant: 'success',
      });
      onClose();
    } else {
      setError(result.error ?? 'No pudimos crear el grupo. Probá de nuevo en un rato.');
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-3.5"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl leading-none"
          style={{ backgroundColor: `${color}33` }}
        >
          {icon || '🎲'}
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor="new-group-name" className="mb-1 block text-xs font-semibold">
            Nombre
          </label>
          <input
            id="new-group-name"
            className="input"
            value={name}
            maxLength={60}
            placeholder="Ej.: Mesa de los viernes"
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold">Ícono (emoji)</p>
        <div className="flex flex-wrap gap-1.5">
          {EMOJI_PICKS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                setIcon(emoji);
                setError(null);
              }}
              className={cn(
                'grid size-9 place-items-center rounded-xl border text-lg leading-none transition-colors',
                icon === emoji ? 'border-accent bg-accent/10' : 'border-border hover:bg-muted',
              )}
            >
              {emoji}
            </button>
          ))}
        </div>
        <input
          aria-label="Ícono personalizado"
          className="input mt-2 py-2"
          value={icon}
          maxLength={8}
          placeholder="O escribí otro emoji"
          onChange={(event) => {
            setIcon(event.target.value);
            setError(null);
          }}
        />
      </div>

      <div>
        <p className="mb-1.5 text-xs font-semibold">Color de acento</p>
        <div className="flex flex-wrap gap-1.5">
          {accentSwatches(color).map((option) => (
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

      <div>
        <label htmlFor="new-group-description" className="mb-1 block text-xs font-semibold">
          Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
        </label>
        <textarea
          id="new-group-description"
          className="input resize-none"
          rows={3}
          value={description}
          maxLength={200}
          placeholder="Ej.: Catán y Terraforming Mars, casa de Nacho"
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm font-medium leading-snug text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? <LoaderCircle size={14} strokeWidth={2.5} className="animate-spin" /> : null}
          Crear grupo
        </button>
      </div>
    </form>
  );
}

export function CreateGroupModal({ open, onClose, onCreate }: CreateGroupModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Nuevo grupo">
      {open ? <CreateGroupForm onClose={onClose} onCreate={onCreate} /> : null}
    </Modal>
  );
}
