'use client';

/** Modal de alta/edición de tablero: nombre, corporación y valores propios. */
import { useState } from 'react';

import { Modal } from '../modal.tsx';
import type {
  PlayerSetupModalProps,
  TMPlantCost,
  TMPlayerBoard,
  TMSteelValue,
  TMTitaniumValue,
} from '../../types/terraforming-mars.ts';

function SetupForm({
  player,
  knownCorporations,
  onSave,
  onClose,
}: {
  player: TMPlayerBoard;
  knownCorporations?: string[];
  onSave: PlayerSetupModalProps['onSave'];
  onClose: () => void;
}) {
  const [name, setName] = useState(player.name);
  const [corporation, setCorporation] = useState(player.corporation ?? '');
  const [steelValue, setSteelValue] = useState<TMSteelValue>(player.steelValue);
  const [titaniumValue, setTitaniumValue] = useState<TMTitaniumValue>(player.titaniumValue);
  const [plantCost, setPlantCost] = useState<TMPlantCost>(player.plantCost);

  const cycleSteel = () =>
    setSteelValue((value) => (value === 2 ? 3 : value === 3 ? 4 : 2) as TMSteelValue);
  const cycleTitanium = () =>
    setTitaniumValue((value) => (value === 3 ? 4 : value === 4 ? 5 : 3) as TMTitaniumValue);
  const cyclePlantCost = () =>
    setPlantCost((value) => (value === 8 ? 7 : 8) as TMPlantCost);

  return (
    <>
      <label className="block text-xs font-semibold text-muted-foreground">
        Nombre
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre del jugador"
          className="input mt-1 h-10 w-full text-sm font-medium text-foreground"
        />
      </label>

      <label className="mt-3 block text-xs font-semibold text-muted-foreground">
        Corporación (opcional)
        <input
          value={corporation}
          onChange={(event) => setCorporation(event.target.value)}
          list="tm-corporation-options"
          placeholder="Sin corporación"
          className="input mt-1 h-10 w-full text-sm font-medium text-foreground"
        />
      </label>
      <datalist id="tm-corporation-options">
        {(knownCorporations ?? []).map((corp) => (
          <option key={corp} value={corp} />
        ))}
      </datalist>

      <button
        type="button"
        onClick={cycleSteel}
        className="mt-3 flex h-10 w-full select-none touch-manipulation items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground active:bg-muted"
      >
        <span className="text-xs font-semibold text-muted-foreground">
          M€ por unidad de acero
        </span>
        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent">
          {steelValue} M€
        </span>
      </button>

      <button
        type="button"
        onClick={cycleTitanium}
        className="mt-2 flex h-10 w-full select-none touch-manipulation items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground active:bg-muted"
      >
        <span className="text-xs font-semibold text-muted-foreground">
          M€ por unidad de titanio
        </span>
        <span className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-bold text-accent">
          {titaniumValue} M€
        </span>
      </button>

      <button
        type="button"
        onClick={cyclePlantCost}
        className="mt-2 flex h-10 w-full select-none touch-manipulation items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground active:bg-muted"
      >
        <span className="text-xs font-semibold text-muted-foreground">Costo de vegetación</span>
        <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-bold text-success">
          {plantCost === 7 ? '7 · Ecoline' : '8'}
        </span>
      </button>

      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            onSave({
              name: name.trim() || player.name,
              corporation: corporation.trim() ? corporation.trim() : null,
              steelValue,
              titaniumValue,
              plantCost,
            })
          }
        >
          Guardar
        </button>
      </div>
    </>
  );
}

export function PlayerSetupModal({
  open,
  onClose,
  player,
  knownCorporations,
  onSave,
}: PlayerSetupModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={`Editar tablero${player.name ? ` · ${player.name}` : ''}`}>
      {/* key: el borrador se reinicia limpio si cambia el tablero editado. */}
      <SetupForm
        key={player.id}
        player={player}
        knownCorporations={knownCorporations}
        onSave={onSave}
        onClose={onClose}
      />
    </Modal>
  );
}
