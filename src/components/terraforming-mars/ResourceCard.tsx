'use client';

/** Card de un recurso de TM: stock dominante con −/+ en línea, producción abajo. */
import { useState } from 'react';

import type { ResourceCardProps } from '../../types/terraforming-mars.ts';

const BTN_CLS =
  'flex h-8 w-9 shrink-0 select-none touch-manipulation items-center justify-center rounded-lg border border-border bg-background text-base font-bold text-foreground transition-colors active:bg-muted disabled:cursor-not-allowed disabled:opacity-35';

export function ResourceCard({
  resourceKey,
  label,
  accent,
  emoji,
  stock,
  production,
  minStock,
  minProduction,
  onStockAdjust,
  onProductionAdjust,
  onStockSet,
  onProductionSet,
  extras,
}: ResourceCardProps) {
  const [editingStock, setEditingStock] = useState(false);
  const [stockDraft, setStockDraft] = useState('');
  const [editingProduction, setEditingProduction] = useState(false);
  const [productionDraft, setProductionDraft] = useState('');

  const commitStock = () => {
    setEditingStock(false);
    const parsed = Number(stockDraft.trim());
    if (stockDraft.trim() !== '' && Number.isInteger(parsed)) onStockSet?.(parsed);
    setStockDraft('');
  };

  const commitProduction = () => {
    setEditingProduction(false);
    const parsed = Number(productionDraft.trim());
    if (productionDraft.trim() !== '' && Number.isInteger(parsed)) onProductionSet?.(parsed);
    setProductionDraft('');
  };

  const startStockEdit = () => {
    if (!onStockSet) return;
    setStockDraft(String(stock));
    setEditingStock(true);
  };

  const startProductionEdit = () => {
    if (!onProductionSet) return;
    setProductionDraft(String(production));
    setEditingProduction(true);
  };

  return (
    <div
      data-resource={resourceKey}
      className="card flex min-h-0 flex-col gap-1.5 overflow-hidden p-2"
      style={{ borderTop: `2px solid ${accent}` }}
    >
      {/* Franja superior: emoji + label + marca de acento. */}
      <div className="flex items-center gap-1.5">
        {emoji ? <span aria-hidden="true" className="text-sm">{emoji}</span> : null}
        <span className="truncate text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span
          aria-hidden="true"
          className="ml-auto size-2 shrink-0 rounded-full"
          style={{ backgroundColor: accent }}
        />
      </div>

      {/* Stock: − número + en una sola fila (tap en el número = edición exacta). */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onStockAdjust(-1)}
          disabled={stock <= minStock}
          aria-label={`Stock de ${label}: -1`}
          className={BTN_CLS}
        >
          −
        </button>
        {editingStock ? (
          <input
            autoFocus
            value={stockDraft}
            inputMode="numeric"
            aria-label={`Stock de ${label}`}
            onChange={(event) => setStockDraft(event.target.value)}
            onBlur={commitStock}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitStock();
              if (event.key === 'Escape') setEditingStock(false);
            }}
            className="input h-9 min-w-0 flex-1 rounded-lg px-1 text-center text-2xl font-bold tabular-nums"
          />
        ) : (
          <button
            type="button"
            onClick={startStockEdit}
            aria-label={onStockSet ? `Editar stock de ${label}` : undefined}
            className={`min-w-0 flex-1 select-none touch-manipulation rounded-lg py-0.5 text-center leading-none text-foreground ${
              onStockSet ? 'cursor-pointer active:bg-muted' : 'cursor-default'
            }`}
          >
            <span className="block text-3xl font-bold tabular-nums">{stock}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onStockAdjust(+1)}
          aria-label={`Stock de ${label}: +1`}
          className={BTN_CLS}
        >
          +
        </button>
      </div>

      {/* Producción: bloque diferenciado con borde tipo tablero. */}
      <div
        className="rounded-xl border-2 bg-muted px-1 py-0.5"
        style={{ borderColor: accent }}
      >
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => onProductionAdjust(-1)}
            disabled={production <= minProduction}
            aria-label={`Producción de ${label}: -1`}
            className={BTN_CLS}
          >
            −
          </button>
          {editingProduction ? (
            <input
              autoFocus
              value={productionDraft}
              inputMode="numeric"
              aria-label={`Producción de ${label}`}
              onChange={(event) => setProductionDraft(event.target.value)}
              onBlur={commitProduction}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitProduction();
                if (event.key === 'Escape') setEditingProduction(false);
              }}
              className="input h-8 w-14 rounded-lg px-1 text-center text-sm font-bold tabular-nums"
            />
          ) : (
            <button
              type="button"
              onClick={startProductionEdit}
              aria-label={onProductionSet ? `Editar producción de ${label}` : undefined}
              className={`min-w-8 flex-1 select-none touch-manipulation rounded-lg py-0.5 text-center text-sm font-bold tabular-nums text-foreground ${
                onProductionSet ? 'cursor-pointer active:bg-background' : 'cursor-default'
              }`}
            >
              <span className="block text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                Prod.
              </span>
              {production}
            </button>
          )}
          <button
            type="button"
            onClick={() => onProductionAdjust(+1)}
            aria-label={`Producción de ${label}: +1`}
            className={BTN_CLS}
          >
            +
          </button>
        </div>
      </div>

      {/* Acciones rápidas propias de cada recurso (las compone la página). */}
      {extras ? <div className="mt-auto flex flex-wrap gap-1.5">{extras}</div> : null}
    </div>
  );
}
