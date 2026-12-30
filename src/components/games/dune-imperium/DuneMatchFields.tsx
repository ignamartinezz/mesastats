'use client';

/**
 * Campos de partida de Dune: Imperium para el paso de detalles del formulario:
 * edición (chips excluyentes, tocar la activa la deselecciona), expansiones
 * (multi-select) y rondas opcional. Una sola fila compacta, sin card: el
 * formulario arma el layout alrededor.
 *
 * PATCHES: los arrays llegan SIEMPRE completos (expansions: [] = ninguna,
 * el formulario reemplaza el set entero); los escalares se limpian con
 * `clave: undefined`.
 */
import type { DuneEdition, DuneExpansion, DuneMatchFieldsProps } from '../../../types/dune-imperium.ts';
import { CHIP_BASE, CHIP_OFF, DUNE_EDITIONS, DUNE_EXPANSIONS } from './constants.ts';

export function DuneMatchFields({ value, onChange }: DuneMatchFieldsProps) {
  const selectEdition = (edition: DuneEdition) => {
    // Tocar la edición activa la deselecciona → partida sin edición.
    onChange(value.edition === edition ? { edition: undefined } : { edition });
  };

  const toggleExpansion = (expansion: DuneExpansion) => {
    const current = value.expansions ?? [];
    const next = current.includes(expansion)
      ? current.filter((item) => item !== expansion)
      : [...current, expansion];
    // Array completo (vacío = ninguna): reemplaza el set entero.
    onChange({ expansions: next });
  };

  const setRounds = (raw: string) => {
    // Solo dígitos: lo que no es dígito se come acá y el input controlado
    // vuelve al valor limpio (nunca queda pegado en el DOM).
    const digits = raw.replace(/[^\d]+/g, '');
    if (digits === '') {
      onChange({ rounds: undefined });
      return;
    }
    onChange({ rounds: Number(digits) });
  };

  return (
    <div role="group" aria-label="Edición, expansiones y rondas" className="flex flex-wrap items-center gap-1.5">
      {DUNE_EDITIONS.map((edition) => {
        const active = value.edition === edition;
        return (
          <button
            key={edition}
            type="button"
            aria-pressed={active}
            onClick={() => selectEdition(edition)}
            className={`${CHIP_BASE} ${active ? 'border-transparent bg-accent text-accent-foreground' : CHIP_OFF}`}
          >
            {edition}
          </button>
        );
      })}

      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />

      {DUNE_EXPANSIONS.map((expansion) => {
        const active = (value.expansions ?? []).includes(expansion);
        return (
          <button
            key={expansion}
            type="button"
            aria-pressed={active}
            onClick={() => toggleExpansion(expansion)}
            className={`${CHIP_BASE} ${active ? 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-400' : CHIP_OFF}`}
          >
            {expansion}
          </button>
        );
      })}

      <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />

      <input
        type="text"
        inputMode="numeric"
        aria-label="Rondas de la partida"
        placeholder="Rondas"
        maxLength={2}
        value={value.rounds ?? ''}
        onChange={(event) => setRounds(event.target.value)}
        className="input h-9 w-20 shrink-0 py-0 text-center text-xs font-semibold tabular-nums"
      />
    </div>
  );
}
