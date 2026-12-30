'use client';

/**
 * Ajustes del grupo: edición de datos (borrador local que se resetea con
 * key), invitación (código + link, copiado al portapapeles con fallback
 * manual y regeneración con confirmación), salida guiada para el dueño
 * único y zona de peligro con eliminación. Todas las operaciones llegan
 * por props; acá solo hay borradores, pendings y toasts.
 */
import { useState } from 'react';
import { Copy, Crown, Link2, LoaderCircle, LogOut, RefreshCw, Trash2 } from 'lucide-react';

import { AVATAR_COLORS } from '../../lib/games.ts';
import { cn } from '../../lib/utils.ts';
import type { GroupSettingsModalProps, GroupSummary } from '../../types/groups.ts';
import { ConfirmDialog, Modal } from '../modal.tsx';
import { useToast } from '../toast.tsx';

const EMOJI_PICKS = ['🎲', '🃏', '♟️', '🐉', '🚀', '🌵', '🎯', '🪐'];

const SECTION_TITLE = 'text-[11px] font-bold uppercase tracking-wider text-muted-foreground';

/** Paleta de acento: siempre incluye el color actual, aunque sea propio. */
function accentSwatches(current: string): string[] {
  return AVATAR_COLORS.includes(current) ? AVATAR_COLORS : [current, ...AVATAR_COLORS];
}

/* ── (a) Datos del grupo: borrador con reset por key ─────────────────── */

function GroupEditSection({
  group,
  onUpdate,
}: {
  group: GroupSummary;
  onUpdate: GroupSettingsModalProps['onUpdate'];
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(group.name);
  const [icon, setIcon] = useState(group.icon ?? '🎲');
  const [color, setColor] = useState(group.accentColor ?? AVATAR_COLORS[7] ?? '#3b82f6');
  const [description, setDescription] = useState(group.description ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const trimmedIcon = icon.trim();
  const trimmedDescription = description.trim();
  const dirty =
    trimmedName !== group.name ||
    trimmedIcon !== (group.icon ?? '') ||
    color !== (group.accentColor ?? '') ||
    trimmedDescription !== (group.description ?? '');

  const save = async () => {
    if (pending || !dirty) return;
    if (trimmedName === '') {
      setError('El nombre no puede quedar vacío.');
      return;
    }
    if (trimmedIcon === '') {
      setError('Elegí un ícono para el grupo.');
      return;
    }
    const input: { name?: string; icon?: string; accentColor?: string; description?: string } = {};
    if (trimmedName !== group.name) input.name = trimmedName;
    if (trimmedIcon !== (group.icon ?? '')) input.icon = trimmedIcon;
    if (color !== (group.accentColor ?? '')) input.accentColor = color;
    if (trimmedDescription !== (group.description ?? '')) input.description = trimmedDescription;
    setPending(true);
    setError(null);
    const result = await onUpdate(input);
    setPending(false);
    if (result.ok) {
      showToast({ title: 'Cambios guardados', variant: 'success' });
    } else {
      setError(result.error ?? 'No pudimos guardar los cambios. Probá de nuevo.');
    }
  };

  return (
    <section>
      <p className={SECTION_TITLE}>Datos del grupo</p>
      <div className="mt-2.5 space-y-3.5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl leading-none"
            style={{ backgroundColor: `${color}33` }}
          >
            {icon || '🎲'}
          </span>
          <div className="min-w-0 flex-1">
            <label htmlFor={`group-settings-name-${group.id}`} className="mb-1 block text-xs font-semibold">
              Nombre
            </label>
            <input
              id={`group-settings-name-${group.id}`}
              className="input"
              value={name}
              maxLength={60}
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
          <label htmlFor={`group-settings-description-${group.id}`} className="mb-1 block text-xs font-semibold">
            Descripción <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <textarea
            id={`group-settings-description-${group.id}`}
            className="input resize-none"
            rows={3}
            value={description}
            maxLength={200}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        {error ? (
          <p role="alert" className="text-sm font-medium leading-snug text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void save()}
            disabled={pending || !dirty}
          >
            {pending ? <LoaderCircle size={13} strokeWidth={2.5} className="animate-spin" /> : null}
            Guardar cambios
          </button>
        </div>
      </div>
    </section>
  );
}

/* ── (b) Invitación: código, copiado y regeneración ──────────────────── */

function InviteSection({
  code,
  joinUrl,
  onRegenerate,
}: {
  code: string | null;
  joinUrl: string;
  onRegenerate: GroupSettingsModalProps['onRegenerateInvite'];
}) {
  const { showToast } = useToast();
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  // El action puede devolver el código nuevo sin refrescar: lo mostramos ya.
  const [overrideCode, setOverrideCode] = useState<string | null>(null);
  const shown = overrideCode ?? code;

  const copyText = async (text: string, successTitle: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ title: successTitle, variant: 'success' });
    } catch {
      // Fallback: el texto queda visible y seleccionable más arriba.
      showToast({
        title: 'No pudimos copiar automáticamente',
        description: 'Seleccionalo con el dedo o el mouse y copialo a mano.',
        variant: 'info',
      });
    }
  };

  const handleRegenerate = async () => {
    const result = await onRegenerate();
    setConfirmRegenerate(false);
    if (result.ok) {
      if (result.code !== undefined) setOverrideCode(result.code);
      showToast({
        title: 'Código renovado',
        description: 'El código anterior ya no funciona.',
        variant: 'success',
      });
    } else {
      showToast({ title: 'No pudimos regenerar el código', description: result.error, variant: 'error' });
    }
  };

  return (
    <section>
      <p className={SECTION_TITLE}>Invitación</p>
      {shown ? (
        <div className="mt-2.5 space-y-2.5">
          <code className="block w-full select-all rounded-xl border border-border bg-muted px-3 py-3 text-center text-lg font-bold tracking-widest">
            {shown}
          </code>
          <p className="break-all text-center text-[11px] leading-snug text-muted-foreground">{joinUrl}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void copyText(shown, 'Código copiado')}
            >
              <Copy size={13} strokeWidth={2.5} /> Copiar código
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void copyText(joinUrl, 'Link copiado')}
            >
              <Link2 size={13} strokeWidth={2.5} /> Copiar link
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmRegenerate(true)}>
              <RefreshCw size={13} strokeWidth={2.5} /> Regenerar
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2.5 text-sm text-muted-foreground">El código de invitación no está disponible.</p>
      )}
      <ConfirmDialog
        open={confirmRegenerate}
        onClose={() => setConfirmRegenerate(false)}
        onConfirm={handleRegenerate}
        title="¿Regenerar el código?"
        description="El código actual deja de funcionar: quien lo tenga va a necesitar el nuevo. Los miembros actuales no se ven afectados."
        confirmLabel="Regenerar"
      />
    </section>
  );
}

/* ── (c) Salir del grupo ─────────────────────────────────────────────── */

function LeaveSection({
  group,
  viewerIsSoleOwner,
  onRequestLeave,
}: {
  group: GroupSummary;
  viewerIsSoleOwner: boolean;
  onRequestLeave: () => void;
}) {
  if (viewerIsSoleOwner) {
    return (
      <section className="rounded-xl border border-warning/40 bg-warning/10 p-3.5">
        <p className="flex items-center gap-1.5 text-sm font-bold text-warning">
          <Crown size={14} strokeWidth={2.5} aria-hidden="true" /> Sos el único dueño del grupo
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Para salir, primero transferí la propiedad a otro miembro (desde la lista de miembros) o eliminá el
          grupo acá abajo: la mesa no puede quedar sin dueño.
        </p>
      </section>
    );
  }
  return (
    <section className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs leading-snug text-muted-foreground">
        Podés salir de «{group.name}» cuando quieras y volver con el código de invitación.
      </p>
      <button type="button" className="btn btn-ghost btn-sm shrink-0 text-danger" onClick={onRequestLeave}>
        <LogOut size={13} strokeWidth={2.5} /> Salir del grupo
      </button>
    </section>
  );
}

/* ── Modal principal ─────────────────────────────────────────────────── */

export function GroupSettingsModal({
  open,
  onClose,
  group,
  joinUrl,
  onUpdate,
  onRegenerateInvite,
  onLeave,
  onDelete,
  viewerIsSoleOwner,
}: GroupSettingsModalProps) {
  const { showToast } = useToast();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleLeave = async () => {
    const result = await onLeave();
    setConfirmLeave(false);
    if (result.ok) {
      showToast({ title: `Saliste de «${group.name}»`, variant: 'success' });
      onClose();
    } else {
      showToast({ title: 'No pudimos salir del grupo', description: result.error, variant: 'error' });
    }
  };

  const handleDelete = async () => {
    const result = await onDelete();
    setConfirmDelete(false);
    if (result.ok) {
      showToast({
        title: 'Grupo eliminado',
        description: 'Las partidas quedaron como partidas sueltas.',
        variant: 'success',
      });
      onClose();
    } else {
      showToast({ title: 'No pudimos eliminar el grupo', description: result.error, variant: 'error' });
    }
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title="Ajustes del grupo">
        {open ? (
          <div className="space-y-5">
            <GroupEditSection key={`edit-${group.id}`} group={group} onUpdate={onUpdate} />
            <InviteSection
              key={`invite-${group.id}`}
              code={group.inviteCode ?? null}
              joinUrl={joinUrl}
              onRegenerate={onRegenerateInvite}
            />
            <LeaveSection group={group} viewerIsSoleOwner={viewerIsSoleOwner} onRequestLeave={() => setConfirmLeave(true)} />
            {group.myRole === 'owner' ? (
              <section className="rounded-xl border border-danger/40 p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-danger">Zona de peligro</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs leading-snug text-muted-foreground">
                    Eliminar «{group.name}» es para siempre: se borran el grupo y sus {group.memberCount}{' '}
                    {group.memberCount === 1 ? 'miembro' : 'miembros'}, y las partidas quedan sueltas.
                  </p>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm shrink-0"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={13} strokeWidth={2.5} /> Eliminar grupo
                  </button>
                </div>
              </section>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        onConfirm={handleLeave}
        title={`¿Salir de «${group.name}»?`}
        description="Dejás de ver las estadísticas y las partidas del grupo. Podés volver más adelante con el código de invitación."
        confirmLabel="Salir del grupo"
      />
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
        title={`¿Eliminar «${group.name}»?`}
        description={`Se eliminan «${group.name}» y sus ${group.memberCount} ${group.memberCount === 1 ? 'miembro' : 'miembros'}. Las partidas no se pierden: quedan como partidas sueltas. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar grupo"
        danger
      />
    </>
  );
}
