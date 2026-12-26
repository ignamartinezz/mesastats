'use client';

/** CRUD de juegos: alta/edición en modal, eliminación protegida. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LoaderCircle, Pencil, Plus, Trash2 } from 'lucide-react';

import { createGameAction, deleteGameAction, updateGameAction } from '../actions/games.ts';
import { AVATAR_COLORS, SCORING_MODE_LABELS } from '../lib/games.ts';
import { cn } from '../lib/utils.ts';
import type { Game, ScoringMode } from '../types/database.ts';
import { Modal } from './modal.tsx';
import { ConfirmDialog } from './modal.tsx';
import { useToast } from './toast.tsx';

const EMOJI_PICKS = ['🎲', '🃏', '♟️', '🧩', '🎯', '🗺️', '🚀', '🏗️', '💎', '🐉', '🛰️', '🧠', '⛵', '🦖'];

function GameFormModal({
  open,
  onClose,
  game,
}: {
  open: boolean;
  onClose: () => void;
  game?: Game | null;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [name, setName] = useState(game?.name ?? '');
  const [icon, setIcon] = useState(game?.icon ?? '🎲');
  const [color, setColor] = useState(game?.accent_color ?? AVATAR_COLORS[7] ?? '#3b82f6');
  const [mode, setMode] = useState<ScoringMode>(game?.scoring_mode ?? 'highest_wins');
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (pending) return;
    setPending(true);
    const input = { name, icon, accent_color: color, scoring_mode: mode };
    const result = game ? await updateGameAction(game.id, input) : await createGameAction(input);
    setPending(false);
    if (result.ok) {
      showToast({ title: game ? 'Juego actualizado' : `¡${name.trim()} entró a la biblioteca!`, variant: 'success' });
      onClose();
      router.refresh();
    } else {
      showToast({ title: 'No pudimos guardar', description: result.error, variant: 'error' });
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={game ? 'Editar juego' : 'Nuevo juego'}>
      <div className="space-y-3.5">
        <div className="flex items-center gap-3">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-2xl text-3xl"
            style={{ backgroundColor: `${color}33` }}
          >
            {icon || '🎲'}
          </span>
          <div className="flex-1">
            <label htmlFor="game-name" className="mb-1 block text-xs font-semibold">
              Nombre
            </label>
            <input
              id="game-name"
              className="input"
              value={name}
              maxLength={60}
              placeholder="Ej.: Carcassonne"
              onChange={(event) => setName(event.target.value)}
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
                onClick={() => setIcon(emoji)}
                className={cn(
                  'grid size-9 place-items-center rounded-xl border text-lg transition-colors',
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
            onChange={(event) => setIcon(event.target.value)}
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold">Color de acento</p>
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

        <div>
          <label htmlFor="game-mode" className="mb-1 block text-xs font-semibold">
            ¿Cómo se gana?
          </label>
          <select
            id="game-mode"
            className="input"
            value={mode}
            onChange={(event) => setMode(event.target.value as ScoringMode)}
          >
            {(Object.keys(SCORING_MODE_LABELS) as ScoringMode[]).map((value) => (
              <option key={value} value={value}>
                {SCORING_MODE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={pending}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={pending}>
            {pending ? <LoaderCircle size={14} strokeWidth={2.5} className="animate-spin" /> : null}
            {game ? 'Guardar cambios' : 'Crear juego'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function GamesList({ games, matchCounts }: { games: Game[]; matchCounts: Record<string, number> }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [modal, setModal] = useState<{ open: boolean; game: Game | null }>({ open: false, game: null });
  const [deleteTarget, setDeleteTarget] = useState<Game | null>(null);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const result = await deleteGameAction(deleteTarget.id);
    if (result.ok) {
      showToast({ title: 'Juego eliminado', variant: 'success' });
      setDeleteTarget(null);
      router.refresh();
    } else {
      showToast({ title: 'No se puede eliminar', description: result.error, variant: 'error' });
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" className="btn btn-primary" onClick={() => setModal({ open: true, game: null })}>
          <Plus size={16} strokeWidth={2.5} /> Nuevo juego
        </button>
      </div>

      {games.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="text-base font-bold">La biblioteca está vacía</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Agregá el primer juego con su nombre, un emoji y cómo se gana.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {games.map((game) => {
            const count = matchCounts[game.id] ?? 0;
            return (
              <div key={game.id} className="card p-4">
                <div className="flex items-start gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl"
                    style={{ backgroundColor: `${game.accent_color ?? '#f5b642'}33` }}
                  >
                    {game.icon ?? '🎲'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold leading-tight">{game.name}</p>
                    <p className="text-xs text-muted-foreground">{SCORING_MODE_LABELS[game.scoring_mode]}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                        {count} {count === 1 ? 'partida' : 'partidas'}
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                        /{game.slug}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setModal({ open: true, game })}
                  >
                    <Pencil size={13} strokeWidth={2.5} /> Editar
                  </button>
                  {count > 0 ? (
                    <span
                      title="Tiene partidas registradas y no se puede borrar."
                      className="btn btn-ghost btn-sm cursor-not-allowed text-muted-foreground"
                    >
                      <Trash2 size={13} strokeWidth={2.5} /> Eliminar
                    </span>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={() => setDeleteTarget(game)}>
                      <Trash2 size={13} strokeWidth={2.5} /> Eliminar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <GameFormModal
        key={modal.game?.id ?? 'nuevo'}
        open={modal.open}
        onClose={() => setModal((current) => ({ ...current, open: false }))}
        game={modal.game}
      />
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={`¿Eliminar ${deleteTarget?.name ?? ''}?`}
        description="No tiene partidas registradas, así que se puede borrar. Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        danger
      />
    </div>
  );
}
