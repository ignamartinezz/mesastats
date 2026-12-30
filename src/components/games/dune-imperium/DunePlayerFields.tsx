'use client';

/**
 * Campos por jugador de Dune: Imperium para el paso de puntajes del
 * formulario. Pensado para cargar una mesa en menos de 30 segundos: color de
 * un toque, líder con datalist nativo y dos bloques colapsables de los que
 * solo el desempate se abre solo (cuando hay empate en PV).
 *
 * PATCHES: onChange recibe patches parciales de DuneResultMetadata, pero
 * alliances y tiebreakers llegan SIEMPRE completos ([] / {} = sin dato, el
 * formulario reemplaza el set entero); los escalares se limpian con
 * `clave: undefined`. Entrada libre de líder siempre válida.
 */
import { useEffect, useRef } from 'react';
import { ChevronDown, Landmark, Swords } from 'lucide-react';

import { cn } from '../../../lib/utils.ts';
import type { DuneColor, DuneFaction, DunePlayerFieldsProps, DuneTiebreakers } from '../../../types/dune-imperium.ts';
import { CHIP_AMBER, CHIP_BASE, CHIP_OFF, DUNE_COLORS, DUNE_COLOR_HEX, DUNE_FACTIONS, DUNE_TIEBREAK_LABELS } from './constants.ts';

export function DunePlayerFields({
  playerId,
  playerName,
  value,
  onChange,
  takenColors,
  takenLeaders,
  leaderCatalog,
  knownLeaders,
  tiebreakNeeded,
  score,
  onScoreChange,
}: DunePlayerFieldsProps & {
  /**
   * Extras opcionales, fuera del contrato: pasáselos si querés que el input
   * de PV protagonista viva dentro de este componente (el formulario es el
   * dueño del puntaje). Sin ellos el PV lo renderiza el formulario aparte.
   */
  score?: string;
  onScoreChange?: (score: string) => void;
}) {
  const tiebreakRef = useRef<HTMLDetailsElement>(null);
  const leaderInputId = `dune-leader-${playerId}`;
  const leaderListId = `dune-leaders-${playerId}`;

  // Desempate inteligente: con empate en PV el bloque se abre solo. Directo
  // sobre el DOM (element.open) para cumplir react-hooks v7 (nada de setState
  // en el cuerpo del efecto); nunca se cierra solo, no pelea con el usuario.
  useEffect(() => {
    if (tiebreakNeeded && tiebreakRef.current !== null && !tiebreakRef.current.open) {
      tiebreakRef.current.open = true;
    }
  }, [tiebreakNeeded]);

  const setColor = (color: DuneColor) => {
    // Tocar el color activo lo deselecciona.
    onChange(value.color === color ? { color: undefined } : { color });
  };

  const setLeader = (raw: string) => {
    // Entrada libre: se despacha cruda (el builder trimea al guardar) y se
    // limpia con undefined cuando queda vacía.
    onChange({ leader: raw === '' ? undefined : raw });
  };

  // Datalist: conocidos que están en el catálogo → resto del catálogo →
  // usados previos que no están en el catálogo. Sin duplicados.
  const suggestions = (() => {
    const seen = new Set<string>();
    const catalogSet = new Set(leaderCatalog.map((entry) => entry.name));
    const knownInCatalog: string[] = [];
    const knownExtra: string[] = [];
    for (const name of knownLeaders) {
      if (seen.has(name)) continue;
      seen.add(name);
      if (catalogSet.has(name)) knownInCatalog.push(name);
      else knownExtra.push(name);
    }
    const rest: string[] = [];
    for (const name of leaderCatalog.map((entry) => entry.name)) {
      if (seen.has(name)) continue;
      seen.add(name);
      rest.push(name);
    }
    return [...knownInCatalog, ...rest, ...knownExtra];
  })();

  const currentLeader = value.leader?.trim() ?? '';
  // Aviso, no bloqueo: está permitido repetir líder en la mesa.
  const leaderTaken =
    currentLeader !== '' &&
    takenLeaders.some((taken) => taken.trim().toLowerCase() === currentLeader.toLowerCase());

  // Despacha siempre el tiebreakers COMPLETO (componiendo sobre el previo).
  const setTiebreaker = (key: keyof DuneTiebreakers, raw: string) => {
    // Solo dígitos: lo raro se come acá y el input controlado vuelve al
    // valor limpio (nunca queda pegado en el DOM).
    const digits = raw.replace(/[^\d]+/g, '');
    const next: DuneTiebreakers = { ...value.tiebreakers };
    if (digits === '') {
      delete next[key];
    } else {
      next[key] = Number(digits);
    }
    onChange({ tiebreakers: next });
  };

  const toggleAlliance = (faction: DuneFaction) => {
    const current = value.alliances ?? [];
    const next = current.includes(faction)
      ? current.filter((item) => item !== faction)
      : [...current, faction];
    // Array completo ([] = ninguna): reemplaza el set entero.
    onChange({ alliances: next });
  };

  const toggleSwordmaster = () => onChange({ swordmaster: !(value.swordmaster === true) });
  const toggleHighCouncil = () => onChange({ high_council: !(value.high_council === true) });

  return (
    <div className="space-y-2.5">
      {/* PV protagonista: solo si el formulario cablea el puntaje acá. */}
      {onScoreChange !== undefined ? (
        <div>
          <label htmlFor={`dune-pv-${playerId}`} className="mb-1 block text-xs font-semibold">
            PV <span className="font-normal text-muted-foreground">· puntos de victoria</span>
          </label>
          <input
            id={`dune-pv-${playerId}`}
            type="text"
            inputMode="numeric"
            aria-label={`PV de ${playerName}`}
            placeholder="—"
            value={score ?? ''}
            onChange={(event) => onScoreChange(event.target.value)}
            className="input h-14 py-0 text-center text-3xl font-extrabold tabular-nums"
          />
        </div>
      ) : null}

      {/* Color: chips con el tono real; los tomados por otros van bloqueados. */}
      <div role="group" aria-label={`Color de ${playerName}`} className="flex flex-wrap gap-1.5">
        {DUNE_COLORS.map((color) => {
          const active = value.color === color;
          const taken = takenColors.includes(color);
          return (
            <button
              key={color}
              type="button"
              aria-pressed={active}
              disabled={taken}
              title={taken ? 'Ya lo usa otro jugador' : undefined}
              onClick={() => setColor(color)}
              style={
                active
                  ? { borderColor: DUNE_COLOR_HEX[color], backgroundColor: `${DUNE_COLOR_HEX[color]}22` }
                  : undefined
              }
              className={cn(CHIP_BASE, taken && 'cursor-not-allowed opacity-40', !active && !taken && CHIP_OFF)}
            >
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: DUNE_COLOR_HEX[color] }}
              />
              {color}
            </button>
          );
        })}
      </div>

      {/* Líder: datalist nativo (liviano), entrada libre siempre válida. */}
      <div>
        <label htmlFor={leaderInputId} className="mb-1 flex items-center gap-1.5 text-xs font-semibold">
          Líder <span className="font-normal text-muted-foreground">(opc.)</span>
          {leaderTaken ? (
            <span
              title="Otro jugador ya lo eligió en esta partida"
              className="size-2 rounded-full bg-amber-500"
            />
          ) : null}
        </label>
        <input
          id={leaderInputId}
          type="text"
          list={leaderListId}
          maxLength={60}
          placeholder="Ej.: Paul Atreides"
          className="input py-2"
          value={value.leader ?? ''}
          onChange={(event) => setLeader(event.target.value)}
        />
        <datalist id={leaderListId}>
          {suggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </div>

      {/* Desempate: se abre solo cuando hay empate en PV. */}
      <details ref={tiebreakRef} className="group">
        <summary className="flex h-7 cursor-pointer select-none touch-manipulation list-none items-center gap-1 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
          <ChevronDown size={14} strokeWidth={2.5} className="shrink-0 transition-transform group-open:rotate-180" />
          <span className={tiebreakNeeded ? 'text-amber-600 dark:text-amber-400' : undefined}>Desempate</span>
          <span className="font-normal">· especia, solari, agua y tropas</span>
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {DUNE_TIEBREAK_LABELS.map(({ key, label }) => (
            <input
              key={key}
              type="text"
              inputMode="numeric"
              maxLength={4}
              aria-label={`${label} de ${playerName} para el desempate`}
              placeholder={label}
              value={value.tiebreakers?.[key] ?? ''}
              onChange={(event) => setTiebreaker(key, event.target.value)}
              className="input h-9 py-0 text-center text-sm font-semibold tabular-nums"
            />
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
          Vacío = no suma para el desempate.
        </p>
      </details>

      {/* Detalles de partida: cerrado por defecto, no alarga la carga. */}
      <details className="group">
        <summary className="flex h-7 cursor-pointer select-none touch-manipulation list-none items-center gap-1 text-xs font-semibold text-muted-foreground [&::-webkit-details-marker]:hidden">
          <ChevronDown size={14} strokeWidth={2.5} className="shrink-0 transition-transform group-open:rotate-180" />
          Detalles de partida
          <span className="font-normal">· alianzas y extras</span>
        </summary>
        <div className="mt-2 space-y-2.5">
          <div>
            <p className="mb-1.5 text-xs font-semibold">
              Alianzas finales <span className="font-normal text-muted-foreground">(marcá las que logró)</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DUNE_FACTIONS.map((faction) => {
                const active = (value.alliances ?? []).includes(faction);
                return (
                  <button
                    key={faction}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAlliance(faction)}
                    className={cn(CHIP_BASE, active ? CHIP_AMBER : CHIP_OFF)}
                  >
                    {faction}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={value.swordmaster === true}
              onClick={toggleSwordmaster}
              className={cn(CHIP_BASE, value.swordmaster === true ? CHIP_AMBER : CHIP_OFF)}
            >
              <Swords size={14} strokeWidth={2.5} className="shrink-0" />
              Maestro de Espadas
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={value.high_council === true}
              onClick={toggleHighCouncil}
              className={cn(CHIP_BASE, value.high_council === true ? CHIP_AMBER : CHIP_OFF)}
            >
              <Landmark size={14} strokeWidth={2.5} className="shrink-0" />
              Alto Consejo
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
