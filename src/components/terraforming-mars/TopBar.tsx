'use client';

/** Barra superior ultra compacta: jugadores, generación, VT y menú. */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronRight, History, MoreVertical, Pencil, Plus, RotateCcw, Sun, Undo2 } from 'lucide-react';

import type { TMPlayerBoard, TopBarProps } from '../../types/terraforming-mars.ts';

const ICON_BTN =
  'flex h-10 min-w-10 shrink-0 select-none touch-manipulation items-center justify-center gap-1 rounded-lg border border-border bg-background px-2 text-sm font-semibold text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-35';

function PlayerChip({
  player,
  active,
  onSelect,
}: {
  player: TMPlayerBoard;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`h-10 max-w-36 shrink-0 select-none touch-manipulation truncate rounded-lg border px-3 text-sm font-bold transition-colors ${
        active
          ? 'border-transparent bg-accent text-accent-foreground ring-2 ring-accent/40'
          : 'border-border bg-background text-muted-foreground active:bg-muted'
      }`}
    >
      {player.name}
    </button>
  );
}

export function TopBar({
  generacion,
  players,
  activePlayerId,
  onSelectPlayer,
  onAddPlayer,
  onEditActivePlayer,
  vt,
  onVtAdjust,
  onVtSet,
  canUndo,
  onUndo,
  onOpenHistory,
  onNextGeneration,
  onExit,
  wakeLockSupported,
  wakeLockActive,
  onToggleWakeLock,
  onRestart,
  onFinish,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editingVt, setEditingVt] = useState(false);
  const [vtDraft, setVtDraft] = useState('');

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const commitVt = () => {
    setEditingVt(false);
    const parsed = Number(vtDraft.trim());
    if (vtDraft.trim() !== '' && Number.isInteger(parsed)) onVtSet?.(parsed);
    setVtDraft('');
  };

  const activePlayer = players.find((player) => player.id === activePlayerId) ?? players[0];

  return (
    <div className="relative z-30 shrink-0 border-b border-border bg-card">
      <div className="flex items-center gap-1.5 px-2 py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button
          type="button"
          onClick={onExit}
          className="flex h-10 shrink-0 select-none touch-manipulation items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-sm font-bold text-foreground transition-colors active:bg-muted"
        >
          <ArrowLeft size={16} strokeWidth={2.5} />
          Salir
        </button>

        {players.map((player) => (
          <PlayerChip
            key={player.id}
            player={player}
            active={player.id === activePlayerId}
            onSelect={() => onSelectPlayer(player.id)}
          />
        ))}
        <button
          type="button"
          onClick={onAddPlayer}
          aria-label="Agregar tablero"
          className={ICON_BTN}
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={onEditActivePlayer}
          aria-label="Editar tablero activo"
          className={ICON_BTN}
        >
          <Pencil size={16} strokeWidth={2.5} />
        </button>

        <span className="h-10 shrink-0 rounded-lg border border-border bg-muted px-2.5 text-xs font-semibold leading-10 text-muted-foreground">
          {activePlayer?.corporation || 'Sin corp.'}
        </span>

        <span className="h-10 shrink-0 rounded-lg bg-accent px-3 text-sm font-extrabold leading-10 text-accent-foreground">
          Gen {generacion}
        </span>

        {/* VT del tablero activo, bien destacado. */}
        <div className="flex h-10 shrink-0 items-center gap-1 rounded-lg border-2 border-border bg-muted px-1">
          <button
            type="button"
            onClick={() => onVtAdjust(-1)}
            aria-label="VT: -1"
            className="grid h-10 w-10 select-none touch-manipulation place-items-center rounded-md text-xl font-bold text-foreground active:bg-background"
          >
            −
          </button>
          {editingVt ? (
            <input
              autoFocus
              value={vtDraft}
              inputMode="numeric"
              aria-label="Editar VT"
              onChange={(event) => setVtDraft(event.target.value)}
              onBlur={commitVt}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitVt();
                if (event.key === 'Escape') setEditingVt(false);
              }}
              className="input h-8 w-14 rounded-md px-1 text-center text-lg font-bold tabular-nums"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!onVtSet) return;
                setVtDraft(String(vt));
                setEditingVt(true);
              }}
              aria-label={onVtSet ? 'Editar VT' : undefined}
              className={`min-w-10 select-none touch-manipulation rounded-md text-center text-xl font-bold tabular-nums text-foreground ${
                onVtSet ? 'cursor-pointer active:bg-background' : 'cursor-default'
              }`}
            >
              <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                VT
              </span>
              {vt}
            </button>
          )}
          <button
            type="button"
            onClick={() => onVtAdjust(+1)}
            aria-label="VT: +1"
            className="grid h-10 w-10 select-none touch-manipulation place-items-center rounded-md text-xl font-bold text-foreground active:bg-background"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Deshacer"
          title="Deshacer"
          className={ICON_BTN}
        >
          <Undo2 size={16} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          onClick={onOpenHistory}
          className="flex h-10 shrink-0 select-none touch-manipulation items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-sm font-semibold text-foreground transition-colors active:bg-muted"
        >
          <History size={16} strokeWidth={2.5} />
          Historial
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          className={ICON_BTN}
        >
          <MoreVertical size={18} strokeWidth={2.5} />
        </button>
      </div>

        {/* Botón primario destacado, SIEMPRE visible (fijado, fuera del scroll). */}
        <button
          type="button"
          onClick={onNextGeneration}
          className="flex h-10 shrink-0 select-none touch-manipulation items-center gap-1 rounded-lg bg-accent px-3.5 text-sm font-extrabold text-accent-foreground transition-colors active:opacity-90"
        >
          Pasar Gen
          <ChevronRight size={16} strokeWidth={2.5} />
        </button>
      </div>

      {/* Popover de menú: portal para no quedar clippeado por el overflow-x. */}
      {menuOpen
        ? createPortal(
            <>
              <div className="fixed inset-0 z-[65]" onClick={() => setMenuOpen(false)} />
              <div className="fixed right-2 top-1 z-[70] w-60 rounded-xl border border-border bg-card p-2 shadow-lg">
                <button
                  type="button"
                  onClick={onToggleWakeLock}
                  disabled={!wakeLockSupported}
                  className="flex h-10 w-full select-none touch-manipulation items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Sun size={16} strokeWidth={2.5} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">Pantalla siempre encendida</span>
                  <span
                    className={`shrink-0 text-[11px] font-bold ${
                      wakeLockSupported
                        ? wakeLockActive
                          ? 'text-success'
                          : 'text-muted-foreground'
                        : 'text-muted-foreground'
                    }`}
                  >
                    {!wakeLockSupported
                      ? 'No disponible'
                      : wakeLockActive
                        ? 'Encendida'
                        : 'Apagada'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onRestart}
                  className="flex h-10 w-full select-none touch-manipulation items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-foreground transition-colors active:bg-muted"
                >
                  <RotateCcw size={16} strokeWidth={2.5} className="shrink-0" />
                  Reiniciar tablero
                </button>
                <button
                  type="button"
                  onClick={onFinish}
                  className="btn btn-primary mt-1 h-10 w-full select-none touch-manipulation justify-center text-sm"
                >
                  Finalizar y registrar partida
                </button>
              </div>
            </>,
            document.body,
          )
        : null}
    </div>
  );
}
