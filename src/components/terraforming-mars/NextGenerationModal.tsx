'use client';

/** Confirmación del paso de generación con preview por tablero. */
import { Modal } from '../modal.tsx';
import { TM_RESOURCE_META } from '../../types/terraforming-mars.ts';
import type {
  NextGenerationModalProps,
  TMGenerationPreviewRow,
  TMResourceKey,
} from '../../types/terraforming-mars.ts';

const VALUE_KEYS: { key: TMResourceKey; field: keyof TMGenerationPreviewRow }[] = [
  { key: 'mc', field: 'newMc' },
  { key: 'steel', field: 'newSteel' },
  { key: 'titanium', field: 'newTitanium' },
  { key: 'plants', field: 'newPlants' },
  { key: 'energy', field: 'newEnergy' },
  { key: 'heat', field: 'newHeat' },
];

function PreviewRow({ row }: { row: TMGenerationPreviewRow }) {
  return (
    <li className="rounded-xl border border-border bg-muted/50 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-sm font-bold text-foreground">
          {row.boardName}
          {row.corporation ? (
            <span className="font-medium text-muted-foreground"> · {row.corporation}</span>
          ) : null}
        </p>
        {row.energyToHeat > 0 ? (
          <span className="shrink-0 whitespace-nowrap rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">
            ⚡ {row.energyToHeat} → 🔥
          </span>
        ) : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {VALUE_KEYS.map(({ key, field }) => (
          <span
            key={key}
            className="whitespace-nowrap rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-bold tabular-nums text-foreground"
          >
            {TM_RESOURCE_META[key].emoji} {TM_RESOURCE_META[key].short}{' '}
            <span className="text-muted-foreground">→</span> {String(row[field])}
          </span>
        ))}
        <span className="whitespace-nowrap rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-bold tabular-nums text-foreground">
          🏆 VT {row.vt}
        </span>
      </div>
    </li>
  );
}

export function NextGenerationModal({
  open,
  onClose,
  preview,
  applyToAll,
  canApplyToAll,
  onApplyToAllChange,
  onConfirm,
}: NextGenerationModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Pasar de generación">
      <p className="text-center text-2xl font-extrabold tabular-nums tracking-tight text-foreground">
        Gen {preview.nextGeneration - 1} <span className="text-muted-foreground">→</span>{' '}
        <span className="text-accent">{preview.nextGeneration}</span>
      </p>

      <ul className="mt-3 flex max-h-64 flex-col gap-1.5 overflow-y-auto">
        {preview.rows.map((row) => (
          <PreviewRow key={row.playerId} row={row} />
        ))}
      </ul>

      {canApplyToAll ? (
        <button
          type="button"
          role="switch"
          aria-checked={applyToAll}
          onClick={() => onApplyToAllChange(!applyToAll)}
          className="mt-3 flex h-10 w-full select-none touch-manipulation items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground"
        >
          Aplicar a todos los tableros
          <span
            className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
              applyToAll ? 'bg-accent' : 'bg-muted'
            }`}
          >
            <span
              className={`absolute top-0.5 size-4 rounded-full bg-background shadow transition-all ${
                applyToAll ? 'left-4' : 'left-0.5'
              }`}
            />
          </span>
        </button>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>
          Pasar a Gen {preview.nextGeneration}
        </button>
      </div>
    </Modal>
  );
}
