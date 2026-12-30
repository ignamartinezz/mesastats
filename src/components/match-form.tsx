'use client';

/**
 * Formulario de partida en 4 pasos: juego → fecha/notas/campos del juego →
 * jugadores (con alta rápida) → puntajes y campos por jugador.
 *
 * El ranking y los ganadores se previsualizan en vivo con las mismas
 * funciones puras del servidor (stats.ts); los empates se rompen a mano.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CircleHelp,
  Crown,
  LoaderCircle,
  Plus,
  UserPlus,
} from 'lucide-react';

import { createMatchAction, updateMatchAction } from '../actions/matches.ts';
import { createPlayerAction } from '../actions/players.ts';
import { addLocalPlayerToGroupAction } from '../actions/groups.ts';
import {
  DUNE_COLORS,
  leaderCatalogFor,
  rankDuneResults,
} from '../lib/dune-imperium.ts';
import { DuneMatchFields } from './games/dune-imperium/DuneMatchFields.tsx';
import { DunePlayerFields } from './games/dune-imperium/DunePlayerFields.tsx';
import type {
  DuneColor,
  DuneExpansion,
  DuneFaction,
  DuneMatchMetadata,
  DuneResultMetadata,
} from '../types/dune-imperium.ts';
import {
  AVATAR_COLORS,
  buildMatchMetadata,
  buildResultMetadata,
  getGameFormConfig,
  SCORING_MODE_LABELS,
  validateGameMetadata,
  type FieldDef,
} from '../lib/games.ts';
import { StatsValidationError, computeRanking, type RankedPlayer } from '../lib/stats.ts';
import { cn, toDatetimeLocal } from '../lib/utils.ts';
import type { Game, Player, ScoringMode } from '../types/database.ts';
import { PlayerAvatar } from './player-avatar.tsx';
import { useToast } from './toast.tsx';

export interface MatchFormInitial {
  matchId: string;
  gameId: string;
  /** Grupo de la partida (null = suelta). */
  groupId: string | null;
  playedAt: string;
  notes: string;
  matchMetadata: Record<string, unknown> | null;
  results: Array<{
    playerId: string;
    score: number | null;
    isWinner: boolean;
    metadata: Record<string, unknown> | null;
  }>;
}

interface RowState {
  score: string;
  manualWinner: boolean;
  meta: Record<string, EditableValue>;
}

type EditableValue = string | number | boolean | string[];

function toEditableMeta(raw: Record<string, unknown> | null | undefined): Record<string, EditableValue> {
  const out: Record<string, EditableValue> = {};
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') out[key] = value;
    else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) out[key] = value;
  }
  return out;
}

/**
 * Metadata de resultado de Dune guardada (tiebreakers anidado) → estado
 * plano del form (tb_spice/tb_solari/tb_water/tb_troops).
 */
function toDuneEditableResult(raw: Record<string, unknown> | null | undefined): Record<string, EditableValue> {
  const out = toEditableMeta(raw);
  const tb = raw ? (raw as { tiebreakers?: unknown }).tiebreakers : undefined;
  if (tb && typeof tb === 'object') {
    for (const key of ['spice', 'solari', 'water', 'troops'] as const) {
      const value = (tb as Record<string, unknown>)[key];
      if (typeof value === 'number' && Number.isFinite(value)) out[`tb_${key}`] = value;
    }
  }
  return out;
}

function parseScore(raw: string): number | null {
  if (raw.trim() === '') return null;
  return Number(raw.replace(',', '.'));
}

const STEPS = ['Juego', 'Detalles', 'Jugadores', 'Puntajes'] as const;

export interface MatchFormPrefill {
  /** Precarga desde el Tablero TM (query params de /matches/new). */
  gameId?: string;
  generations?: number;
  /** Corporación sugerida por posición de selección de jugador. */
  corporations?: string[];
  /** Grupo preseleccionado (desde ?scope= de un grupo). */
  groupId?: string | null;
}

export function MatchForm({
  games,
  players,
  corporations,
  groups,
  groupMembers,
  duneKnownLeaders,
  initial,
  prefill,
}: {
  games: Game[];
  players: Player[];
  corporations: Record<string, string[]>;
  /** Grupos activos del usuario (para elegir mesa) — vacío si no tiene. */
  groups: Array<{ id: string; name: string; icon: string | null; accentColor: string | null }>;
  /** Miembros activos por grupo (para priorizarlos al elegir jugadores). */
  groupMembers: Record<string, string[]>;
  /** Líderes de Dune usados en partidas anteriores (sugerencias del autocompletado). */
  duneKnownLeaders: string[];
  initial?: MatchFormInitial;
  prefill?: MatchFormPrefill;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const isEdit = initial !== undefined;
  const initialGame = initial ? games.find((g) => g.id === initial.gameId) : undefined;
  const isDuneInitial = initialGame?.slug === 'dune-imperium';

  const [step, setStep] = useState(0);
  const [gameId, setGameId] = useState<string | null>(initial?.gameId ?? prefill?.gameId ?? null);
  const [groupId, setGroupId] = useState<string | null>(initial?.groupId ?? prefill?.groupId ?? null);
  const [playedAt, setPlayedAt] = useState(initial?.playedAt ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [matchMeta, setMatchMeta] = useState<Record<string, EditableValue>>(() => {
    const base = toEditableMeta(initial?.matchMetadata);
    if (prefill?.generations && !initial) base.generations = prefill.generations;
    return base;
  });
  const [selected, setSelected] = useState<string[]>(initial?.results.map((r) => r.playerId) ?? []);
  const [rows, setRows] = useState<Record<string, RowState>>(() => {
    const out: Record<string, RowState> = {};
    for (const r of initial?.results ?? []) {
      out[r.playerId] = {
        score: r.score === null ? '' : String(r.score),
        manualWinner: initial !== undefined && games.find((g) => g.id === initial.gameId)?.scoring_mode === 'winner_only' ? r.isWinner : false,
        meta: isDuneInitial ? toDuneEditableResult(r.metadata) : toEditableMeta(r.metadata),
      };
    }
    return out;
  });
  const [playersList, setPlayersList] = useState<Player[]>(players);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickName, setQuickName] = useState('');
  const [quickNickname, setQuickNickname] = useState('');
  const [quickColor, setQuickColor] = useState(AVATAR_COLORS[0] ?? '#3b82f6');
  const [quickPending, setQuickPending] = useState(false);
  const [saving, setSaving] = useState(false);

  // Default «ahora» para la fecha: diferido (setTimeout) para respetar
  // react-hooks v7 y evitar diferencias de hidratación.
  useEffect(() => {
    if (isEdit) return;
    const timer = setTimeout(() => {
      setPlayedAt((current) => current || toDatetimeLocal(new Date()));
    }, 0);
    return () => clearTimeout(timer);
  }, [isEdit]);

  const game = useMemo(() => games.find((g) => g.id === gameId) ?? null, [games, gameId]);
  const config = useMemo(() => (game ? getGameFormConfig(game.slug) : null), [game]);
  const mode: ScoringMode | null = game?.scoring_mode ?? null;
  const withScores = mode !== null && mode !== 'winner_only';

  const playerById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of playersList) map.set(p.id, p);
    return map;
  }, [playersList]);

  const displayName = (p: Player): string => p.nickname || p.name;

  const anyManualWinner = selected.some((id) => rows[id]?.manualWinner === true);

  const overrideFor = (id: string): boolean | null => {
    if (mode === 'winner_only') return rows[id]?.manualWinner === true;
    if (anyManualWinner) return rows[id]?.manualWinner === true;
    return null;
  };

  // Preview en vivo del ranking (misma función pura que usa el servidor).
  const preview: RankedPlayer[] | null = useMemo(() => {
    if (!game || selected.length < 2) return null;
    try {
      if (game.slug === 'dune-imperium') {
        // Desempate oficial en vivo: PV → Especia → Solari → Agua → Tropas.
        return rankDuneResults(
          selected.map((id) => ({
            playerId: id,
            score: withScores ? parseScore(rows[id]?.score ?? '') : null,
            isWinnerOverride: overrideFor(id),
            metadata: rows[id]?.meta ?? null,
          })),
        );
      }
      return computeRanking(
        selected.map((id) => ({
          playerId: id,
          score: withScores ? parseScore(rows[id]?.score ?? '') : null,
          isWinnerOverride: overrideFor(id),
        })),
        game.scoring_mode,
      );
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, selected, rows, withScores, anyManualWinner]);

  const previewByPlayer = useMemo(() => {
    const map = new Map<string, RankedPlayer>();
    for (const r of preview ?? []) map.set(r.playerId, r);
    return map;
  }, [preview]);

  const autoTie =
    preview !== null && preview.filter((r) => r.isWinner).length > 1 && !anyManualWinner && withScores;

  /* ── Dune: Imperium ── valores derivados y adaptadores de estado ── */
  const isDune = game?.slug === 'dune-imperium';
  const duneEdition =
    matchMeta.edition === 'Base' || matchMeta.edition === 'Uprising'
      ? (matchMeta.edition as 'Base' | 'Uprising')
      : undefined;
  const duneExpansions: DuneExpansion[] = Array.isArray(matchMeta.expansions)
    ? matchMeta.expansions.filter(
        (value): value is DuneExpansion =>
          value === 'Rise of Ix' || value === 'Immortality' || value === 'Bloodlines',
      )
    : [];
  const duneMatchValue: Partial<DuneMatchMetadata> = {
    edition: duneEdition,
    expansions: duneExpansions,
    rounds: typeof matchMeta.rounds === 'number' ? matchMeta.rounds : undefined,
  };
  const handleDuneMatchPatch = (patch: Partial<DuneMatchMetadata>) => {
    setMatchMeta((current) => {
      const out = { ...current };
      if ('edition' in patch) {
        if (patch.edition) out.edition = patch.edition;
        else delete out.edition;
      }
      if ('expansions' in patch) {
        if (Array.isArray(patch.expansions)) out.expansions = patch.expansions;
        else delete out.expansions;
      }
      if ('rounds' in patch) {
        if (typeof patch.rounds === 'number') out.rounds = patch.rounds;
        else delete out.rounds;
      }
      return out;
    });
  };

  const duneTiebreakNeeded = useMemo(() => {
    if (!isDune || !withScores || selected.length < 2) return false;
    const scores = selected
      .map((id) => parseScore(rows[id]?.score ?? ''))
      .filter((score): score is number => score !== null);
    if (scores.length < 2) return false;
    const top = Math.max(...scores);
    return scores.filter((score) => score === top).length >= 2;
  }, [isDune, withScores, selected, rows]);

  /** Estado plano del form → valor tipado para DunePlayerFields. */
  const toDuneRowValue = (meta: Record<string, EditableValue>): Partial<DuneResultMetadata> => {
    const value: Partial<DuneResultMetadata> = {};
    if (typeof meta.leader === 'string' && meta.leader.trim() !== '') value.leader = meta.leader;
    if (
      meta.color === 'Rojo' ||
      meta.color === 'Azul' ||
      meta.color === 'Verde' ||
      meta.color === 'Amarillo'
    ) {
      value.color = meta.color;
    }
    if (
      typeof meta.tb_spice === 'number' ||
      typeof meta.tb_solari === 'number' ||
      typeof meta.tb_water === 'number' ||
      typeof meta.tb_troops === 'number'
    ) {
      value.tiebreakers = {
        spice: typeof meta.tb_spice === 'number' ? meta.tb_spice : undefined,
        solari: typeof meta.tb_solari === 'number' ? meta.tb_solari : undefined,
        water: typeof meta.tb_water === 'number' ? meta.tb_water : undefined,
        troops: typeof meta.tb_troops === 'number' ? meta.tb_troops : undefined,
      };
    }
    if (Array.isArray(meta.alliances)) {
      value.alliances = meta.alliances.filter(
        (faction): faction is DuneFaction =>
          faction === 'Emperador' ||
          faction === 'Gremio Espacial' ||
          faction === 'Bene Gesserit' ||
          faction === 'Fremen',
      );
    }
    if (meta.swordmaster === true) value.swordmaster = true;
    if (meta.high_council === true) value.high_council = true;
    return value;
  };

  /** Patch tipado de DunePlayerFields → estado plano (tb_*, flags, arrays). */
  const applyDuneRowPatch = (id: string, patch: Partial<DuneResultMetadata>) => {
    setRows((current) => {
      const row = current[id] ?? { score: '', manualWinner: false, meta: {} };
      const meta: Record<string, EditableValue> = { ...row.meta };
      if ('leader' in patch) {
        if (patch.leader) meta.leader = patch.leader;
        else delete meta.leader;
      }
      if ('color' in patch) {
        if (patch.color) meta.color = patch.color;
        else delete meta.color;
      }
      if ('tiebreakers' in patch) {
        for (const key of ['spice', 'solari', 'water', 'troops'] as const) {
          const num = patch.tiebreakers?.[key];
          if (typeof num === 'number') meta[`tb_${key}`] = num;
          else delete meta[`tb_${key}`];
        }
      }
      if ('alliances' in patch) {
        if (patch.alliances && patch.alliances.length > 0) meta.alliances = patch.alliances;
        else delete meta.alliances;
      }
      if ('swordmaster' in patch) {
        if (patch.swordmaster) meta.swordmaster = true;
        else delete meta.swordmaster;
      }
      if ('high_council' in patch) {
        if (patch.high_council) meta.high_council = true;
        else delete meta.high_council;
      }
      return { ...current, [id]: { ...row, meta } };
    });
  };

  const duneTakenColors = (id: string): DuneColor[] =>
    selected.flatMap((other) => {
      if (other === id) return [];
      const color = rows[other]?.meta.color;
      return typeof color === 'string' && (DUNE_COLORS as string[]).includes(color) ? [color as DuneColor] : [];
    });

  const duneTakenLeaders = (id: string): string[] =>
    selected.flatMap((other) => {
      if (other === id) return [];
      const leader = rows[other]?.meta.leader;
      return typeof leader === 'string' && leader.trim() !== '' ? [leader] : [];
    });

  const setRow = (id: string, patch: Partial<RowState>) => {
    setRows((current) => {
      const base: RowState = current[id] ?? { score: '', manualWinner: false, meta: {} };
      return { ...current, [id]: { ...base, ...patch } };
    });
  };

  const setRowMeta = (id: string, key: string, value: EditableValue) => {
    setRows((current) => {
      const row = current[id] ?? { score: '', manualWinner: false, meta: {} };
      return { ...current, [id]: { ...row, meta: { ...row.meta, [key]: value } } };
    });
  };

  const chooseGame = (id: string) => {
    setGameId(id);
    // Cambiar de juego resetea los campos específicos (claves distintas).
    setMatchMeta({});
    setRows((current) => {
      const out: Record<string, RowState> = {};
      for (const [playerId, row] of Object.entries(current)) out[playerId] = { ...row, meta: {} };
      return out;
    });
  };

  const togglePlayer = (id: string) => {
    if (selected.includes(id)) {
      setSelected((current) => current.filter((x) => x !== id));
      return;
    }
    // Precarga desde el Tablero TM: corporación sugerida por posición.
    const suggestedCorporation = prefill?.corporations?.[selected.length];
    setSelected((current) => (current.includes(id) ? current : [...current, id]));
    if (suggestedCorporation) setRowMeta(id, 'corporation', suggestedCorporation);
  };

  const goTo = (next: number) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const canNext = (): boolean => {
    if (step === 0) return gameId !== null;
    if (step === 1) return playedAt.trim() !== '';
    if (step === 2) return selected.length >= 2;
    return true;
  };

  const createQuickPlayer = async () => {
    if (quickPending) return;
    const name = quickName.trim();
    if (name === '') {
      showToast({ title: 'Poné un nombre para el jugador', variant: 'error' });
      return;
    }
    setQuickPending(true);
    const result = await createPlayerAction({ name, nickname: quickNickname.trim(), avatar_color: quickColor });
    setQuickPending(false);
    if (!result.ok) {
      showToast({ title: 'No pudimos crear el jugador', description: result.error, variant: 'error' });
      return;
    }
    setPlayersList((current) => [...current, result.data.player]);
    setSelected((current) => (current.includes(result.data.player.id) ? current : [...current, result.data.player.id]));
    setQuickName('');
    setQuickNickname('');
    setQuickOpen(false);
    showToast({ title: `${result.data.player.name} se sumó a la mesa`, variant: 'success' });
    // Si hay un grupo elegido, el jugador nuevo entra al grupo (best-effort:
    // la partida se puede igualmente sin la membresía).
    if (groupId) {
      const groupResult = await addLocalPlayerToGroupAction({
        groupId,
        name: result.data.player.name,
        nickname: result.data.player.nickname ?? undefined,
        avatarColor: result.data.player.avatar_color ?? quickColor,
      });
      if (!groupResult.ok) {
        showToast({
          title: 'No pudimos agregarlo al grupo',
          description: `${groupResult.error} La partida se puede registrar igual.`,
          variant: 'error',
        });
      }
    }
  };

  const submit = async () => {
    if (!game || saving) return;
    const results = selected.map((id) => {
      const row = rows[id] ?? { score: '', manualWinner: false, meta: {} };
      const score = withScores ? parseScore(row.score) : null;
      return {
        playerId: id,
        score,
        isWinnerOverride: overrideFor(id),
        metadata: buildResultMetadata(game.slug, row.meta),
      };
    });

    if (withScores && results.some((r) => r.score !== null && !Number.isFinite(r.score))) {
      showToast({ title: 'Hay un puntaje inválido', description: 'Revisá los números de la mesa.', variant: 'error' });
      return;
    }

    const issues = validateGameMetadata(
      game.slug,
      matchMeta,
      results.map((r) => ({ playerId: r.playerId, metadata: r.metadata })),
    );
    if (issues.length > 0) {
      showToast({ title: 'Revisá los datos del juego', description: issues.join(' '), variant: 'error' });
      return;
    }

    try {
      computeRanking(
        results.map((r) => ({ playerId: r.playerId, score: r.score, isWinnerOverride: r.isWinnerOverride })),
        game.scoring_mode,
      );
    } catch (error) {
      if (error instanceof StatsValidationError) {
        showToast({ title: 'Falta completar la mesa', description: error.message, variant: 'error' });
        return;
      }
      throw error;
    }

    const payload = {
      gameId: game.id,
      groupId,
      playedAt,
      notes,
      metadata: buildMatchMetadata(game.slug, matchMeta),
      results,
    };

    setSaving(true);
    const result = isEdit && initial
      ? await updateMatchAction(initial.matchId, payload)
      : await createMatchAction(payload);
    setSaving(false);

    if (result.ok) {
      showToast({ title: isEdit ? 'Cambios guardados' : '¡Partida registrada! 🎉', variant: 'success' });
      // Solo push: la página de destino ya trae datos frescos (evita un
      // refresh extra del POST que duplicaba el viaje al servidor).
      router.push(`/matches/${result.data.matchId}`);
    } else {
      showToast({ title: 'No pudimos guardar la partida', description: result.error, variant: 'error' });
    }
  };

  /* ── render ─────────────────────────────────────────────────────────── */

  const unselected = (() => {
    const memberIds = new Set(groupId ? (groupMembers[groupId] ?? []) : []);
    return playersList
      .filter((p) => !selected.includes(p.id))
      .sort((a, b) => {
        const aIn = memberIds.has(a.id) ? 0 : 1;
        const bIn = memberIds.has(b.id) ? 0 : 1;
        if (aIn !== bIn) return aIn - bIn;
        return a.name.localeCompare(b.name);
      });
  })();

  return (
    <div>
      {/* Stepper */}
      <ol className="mb-5 flex items-center gap-1.5">
        {STEPS.map((label, index) => {
          const done = (index === 0 && gameId !== null) || (index === 1 && playedAt !== '') || (index === 2 && selected.length >= 2);
          const active = index === step;
          return (
            <li key={label} className="flex flex-1 flex-col items-center gap-1">
              <span
                className={cn(
                  'grid size-7 place-items-center rounded-full border text-xs font-bold transition-colors',
                  active
                    ? 'border-accent bg-accent text-accent-foreground'
                    : done
                      ? 'border-success bg-success/15 text-success'
                      : 'border-border text-muted-foreground',
                )}
              >
                {done && !active ? <Check size={14} strokeWidth={2.5} /> : index + 1}
              </span>
              <span className={cn('text-[10px] font-medium', active ? 'text-foreground' : 'text-muted-foreground')}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Paso 1: juego (+ mesa/grupo) */}
      {step === 0 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {games.map((g) => {
            const chosen = g.id === gameId;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => chooseGame(g.id)}
                className={cn(
                  'card relative flex flex-col items-center gap-2 p-4 text-center transition-colors',
                  chosen ? 'border-accent ring-2 ring-accent/40' : 'hover:border-accent/40',
                )}
              >
                {chosen ? (
                  <span className="absolute right-2.5 top-2.5 grid size-5 place-items-center rounded-full bg-accent text-accent-foreground">
                    <Check size={12} strokeWidth={2.5} />
                  </span>
                ) : null}
                <span
                  className="grid size-12 place-items-center rounded-2xl text-2xl"
                  style={{ backgroundColor: `${g.accent_color ?? '#f5b642'}2e` }}
                >
                  {g.icon ?? '🎲'}
                </span>
                <span className="text-sm font-semibold leading-tight">{g.name}</span>
                <span className="text-[11px] leading-tight text-muted-foreground">
                  {SCORING_MODE_LABELS[g.scoring_mode]}
                </span>
              </button>
            );
          })}
          </div>

          {/* ¿En qué grupo/mesa? */}
          {groups.length > 0 || groupId !== null ? (
            <div>
              <p className="mb-1.5 text-sm font-semibold">
                ¿En qué mesa? <span className="font-normal text-muted-foreground">(opcional)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setGroupId(null)}
                  className={cn(
                    'card flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold transition-colors',
                    groupId === null ? 'border-accent ring-2 ring-accent/40' : 'hover:border-accent/40',
                  )}
                >
                  🎲 Partida suelta
                </button>
                {groups.map((g) => {
                  const chosen = g.id === groupId;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGroupId(g.id)}
                      className={cn(
                        'card flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold transition-colors',
                        chosen ? 'ring-2 ring-accent/40' : 'hover:border-accent/40',
                      )}
                      style={chosen ? { borderColor: g.accentColor ?? undefined } : undefined}
                    >
                      {g.icon ? `${g.icon} ` : ''}
                      {g.name}
                    </button>
                  );
                })}
              </div>
              {groupId !== null ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Los miembros del grupo aparecen primero al elegir jugadores, y los nuevos que crees entran solos al grupo.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {step === 1 && game ? (
        <div className="space-y-4">
          <div>
            <label htmlFor="played-at" className="mb-1.5 block text-sm font-semibold">
              ¿Cuándo se jugó?
            </label>
            <input
              id="played-at"
              type="datetime-local"
              className="input"
              value={playedAt}
              onChange={(event) => setPlayedAt(event.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">Ya viene con «ahora»; cambiá solo si la cargás después.</p>
          </div>

          <div>
            <label htmlFor="match-notes" className="mb-1.5 block text-sm font-semibold">
              Notas <span className="font-normal text-muted-foreground">(opcional)</span>
            </label>
            <textarea
              id="match-notes"
              className="input min-h-20 resize-y"
              placeholder="Ej.: la mesa eterna, Nach casi no llega…"
              value={notes}
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          {game.slug === 'dune-imperium' ? (
            <DuneMatchFields value={duneMatchValue} onChange={handleDuneMatchPatch} />
          ) : (config?.matchFields ?? []).map((field) => (
            <MatchFieldInput
              key={field.key}
              field={field}
              value={matchMeta[field.key]}
              onChange={(value) => setMatchMeta((current) => ({ ...current, [field.key]: value }))}
            />
          ))}

          {game.slug === 'catan' ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-border p-3 text-muted-foreground">
              <Camera size={18} strokeWidth={2.5} className="shrink-0" />
              <p className="text-xs leading-snug">
                <span className="font-semibold">Próximamente:</span> cargar la partida con una foto del tablero (IA).
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Paso 3: jugadores */}
      {step === 2 ? (
        <div className="space-y-4">
          {selected.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-semibold">En la mesa ({selected.length})</p>
              <div className="flex flex-wrap gap-2">
                {selected.map((id) => {
                  const p = playerById.get(id);
                  if (!p) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => togglePlayer(id)}
                      className="card flex items-center gap-2 py-1.5 pl-2 pr-3 text-sm font-medium"
                    >
                      <PlayerAvatar name={p.name} color={p.avatar_color} size="sm" />
                      {displayName(p)}
                      <span aria-hidden="true" className="text-muted-foreground">
                        ×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Tocá a los que jugaron para sumarlos a la mesa.</p>
          )}

          {unselected.length > 0 ? (
            <div>
              <p className="mb-2 text-sm font-semibold">Sumar jugadores</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {unselected.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlayer(p.id)}
                    className="card flex items-center gap-2 p-2.5 text-left text-sm transition-colors hover:border-accent/40"
                  >
                    <PlayerAvatar name={p.name} color={p.avatar_color} size="sm" />
                    <span className="min-w-0 truncate font-medium">{displayName(p)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Alta rápida de jugador sin salir del formulario */}
          <div className="card p-3.5">
            {quickOpen ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <UserPlus size={16} strokeWidth={2.5} /> Nuevo jugador
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="quick-name" className="mb-1 block text-xs font-semibold">
                      Nombre
                    </label>
                    <input
                      id="quick-name"
                      className="input"
                      value={quickName}
                      maxLength={40}
                      onChange={(event) => setQuickName(event.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-nickname" className="mb-1 block text-xs font-semibold">
                      Apodo <span className="font-normal text-muted-foreground">(opcional)</span>
                    </label>
                    <input
                      id="quick-nickname"
                      className="input"
                      value={quickNickname}
                      maxLength={40}
                      onChange={(event) => setQuickNickname(event.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-semibold">Color de avatar</p>
                  <div className="flex flex-wrap gap-1.5">
                    {AVATAR_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Color ${color}`}
                        onClick={() => setQuickColor(color)}
                        className={cn(
                          'size-7 rounded-full transition-transform',
                          quickColor === color && 'scale-110 outline outline-2 outline-offset-2 outline-accent',
                        )}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuickOpen(false)}>
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void createQuickPlayer()}
                    disabled={quickPending}
                  >
                    {quickPending ? <LoaderCircle size={14} strokeWidth={2.5} className="animate-spin" /> : <Plus size={14} strokeWidth={2.5} />}
                    Crear y sumar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setQuickOpen(true)}
                className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-accent"
              >
                <UserPlus size={16} strokeWidth={2.5} />
                Crear un jugador nuevo sin salir de acá
              </button>
            )}
          </div>

          {selected.length < 2 ? (
            <p className="text-center text-xs text-muted-foreground">Hacen falta al menos 2 jugadores.</p>
          ) : null}
        </div>
      ) : null}

      {/* Paso 4: puntajes y campos por jugador */}
      {step === 3 && game ? (
        <div className="space-y-3">
          {autoTie ? (
            <div className="card flex items-start gap-2.5 border-warning/40 p-3.5">
              <CircleHelp size={18} strokeWidth={2.5} className="mt-0.5 shrink-0 text-warning" />
              <p className="text-sm leading-snug">
                Hay un <strong>empate</strong> en el puntaje más{' '}
                {game.scoring_mode === 'lowest_wins' ? 'bajo' : 'alto'}: marcá al ganador real a mano (o dejalo
                compartido si así lo decidieron).
              </p>
            </div>
          ) : null}

          {selected.map((id) => {
            const p = playerById.get(id);
            if (!p) return null;
            const row = rows[id] ?? { score: '', manualWinner: false, meta: {} };
            const previewRow = previewByPlayer.get(id);
            const takenColors = selected
              .filter((other) => other !== id)
              .map((other) => (typeof rows[other]?.meta.color === 'string' ? (rows[other].meta.color as string) : null))
              .filter((c): c is string => c !== null);
            return (
              <div key={id} className="card p-3.5">
                <div className="mb-3 flex items-center gap-2.5">
                  <PlayerAvatar name={p.name} color={p.avatar_color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold leading-tight">{displayName(p)}</p>
                    {previewRow ? (
                      <p className="text-xs text-muted-foreground">
                        {previewRow.rank}° · {previewRow.isWinner ? 'gana la mesa' : 'no gana'}
                      </p>
                    ) : (
                      <p className="text-xs text-muted-foreground">—</p>
                    )}
                  </div>
                  {previewRow?.isWinner ? (
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                      <Crown size={16} strokeWidth={2.5} />
                    </span>
                  ) : null}
                </div>

                {isDune ? (
                  <DunePlayerFields
                    playerId={id}
                    playerName={displayName(p)}
                    value={toDuneRowValue(row.meta)}
                    onChange={(patch) => applyDuneRowPatch(id, patch)}
                    score={mode === 'winner_only' ? undefined : row.score}
                    onScoreChange={mode === 'winner_only' ? undefined : (score) => setRow(id, { score })}
                    takenColors={duneTakenColors(id)}
                    takenLeaders={duneTakenLeaders(id)}
                    leaderCatalog={leaderCatalogFor(duneEdition, duneExpansions)}
                    knownLeaders={duneKnownLeaders}
                    tiebreakNeeded={duneTiebreakNeeded}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    {mode === 'winner_only' ? (
                    <button
                      type="button"
                      onClick={() => setRow(id, { manualWinner: !row.manualWinner })}
                      className={cn(
                        'col-span-2 btn',
                        row.manualWinner ? 'btn-primary' : 'btn-ghost',
                      )}
                    >
                      <Trophyish />
                      {row.manualWinner ? 'Ganó ✓' : 'Marcar como ganador'}
                    </button>
                  ) : (
                    <div>
                      <label htmlFor={`score-${id}`} className="mb-1 block text-xs font-semibold">
                        Puntaje
                      </label>
                      <input
                        id={`score-${id}`}
                        type="number"
                        inputMode="decimal"
                        step="any"
                        className="input"
                        placeholder="—"
                        value={row.score}
                        onChange={(event) => setRow(id, { score: event.target.value })}
                      />
                    </div>
                  )}

                    {(config?.playerFields ?? []).map((field) => (
                      <PlayerFieldInput
                        key={field.key}
                        field={field}
                        value={row.meta[field.key]}
                        disabledOptions={field.key === 'color' ? takenColors : []}
                        datalistId={`corp-${game.id}`}
                        datalist={corporations[game.id] ?? []}
                        onChange={(value) => setRowMeta(id, field.key, value)}
                      />
                    ))}
                  </div>
                )}

                {mode !== 'winner_only' && (autoTie || row.manualWinner) ? (
                  <button
                    type="button"
                    onClick={() => setRow(id, { manualWinner: !row.manualWinner })}
                    className={cn(
                      'mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
                      row.manualWinner ? 'bg-accent/15 text-accent' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Crown size={12} strokeWidth={2.5} />
                    {row.manualWinner ? 'Ganador manual' : 'Definir como ganador'}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Navegación del flujo */}
      <div className="mt-6 flex items-center justify-between gap-3">
        {step > 0 ? (
          <button type="button" className="btn btn-ghost" onClick={() => goTo(step - 1)} disabled={saving}>
            <ArrowLeft size={16} strokeWidth={2.5} /> Volver
          </button>
        ) : (
          <span />
        )}
        {step < 3 ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => goTo(step + 1)}
            disabled={!canNext()}
          >
            Continuar <ArrowRight size={16} strokeWidth={2.5} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? <LoaderCircle size={16} strokeWidth={2.5} className="animate-spin" /> : <Check size={16} strokeWidth={2.5} />}
            {isEdit ? 'Guardar cambios' : 'Guardar partida'}
          </button>
        )}
      </div>
    </div>
  );
}

function Trophyish() {
  return <Crown size={14} strokeWidth={2.5} />;
}

/* ── inputs de campos declarativos ──────────────────────────────────── */

function labelFor(field: FieldDef): string {
  return field.optional ? `${field.label} (opcional)` : field.label;
}

function MatchFieldInput({
  field,
  value,
  onChange,
}: {
  field: FieldDef;
  value: EditableValue | undefined;
  onChange: (value: EditableValue) => void;
}) {
  if (field.kind === 'boolean') {
    const checked = value === true;
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="card flex w-full items-center justify-between gap-3 p-3.5 text-left"
      >
        <span>
          <span className="block text-sm font-semibold">{field.label}</span>
          {field.help ? <span className="text-xs text-muted-foreground">{field.help}</span> : null}
        </span>
        <span
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full transition-colors',
            checked ? 'bg-accent' : 'bg-muted-foreground/30',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 size-5 rounded-full bg-white shadow transition-all',
              checked ? 'left-[1.375rem]' : 'left-0.5',
            )}
          />
        </span>
      </button>
    );
  }
  return (
    <div>
      <label htmlFor={`match-${field.key}`} className="mb-1 block text-sm font-semibold">
        {labelFor(field)}
      </label>
      {field.kind === 'select' ? (
        <select
          id={`match-${field.key}`}
          className="input"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={`match-${field.key}`}
          type={field.kind === 'number' ? 'number' : 'text'}
          inputMode={field.kind === 'number' ? 'numeric' : undefined}
          className="input"
          placeholder={field.placeholder}
          value={value === undefined ? '' : String(value)}
          onChange={(event) =>
            onChange(field.kind === 'number' ? event.target.value : event.target.value)
          }
        />
      )}
    </div>
  );
}

function PlayerFieldInput({
  field,
  value,
  onChange,
  disabledOptions,
  datalistId,
  datalist,
}: {
  field: FieldDef;
  value: EditableValue | undefined;
  onChange: (value: EditableValue) => void;
  disabledOptions: string[];
  datalistId?: string;
  datalist?: string[];
}) {
  if (field.kind === 'boolean') {
    const checked = value === true;
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        title={field.help}
        onClick={() => onChange(!checked)}
        className={cn(
          'btn h-10 px-3 text-xs',
          checked ? 'btn-primary' : 'btn-ghost',
        )}
      >
        {field.label} {checked ? '✓' : ''}
      </button>
    );
  }
  return (
    <div className="min-w-0">
      <label htmlFor={`player-${field.key}-${datalistId ?? ''}`} className="mb-1 block text-xs font-semibold">
        {field.label}
        {field.optional ? <span className="font-normal text-muted-foreground"> (opc.)</span> : null}
      </label>
      {field.kind === 'select' ? (
        <select
          id={`player-${field.key}-${datalistId ?? ''}`}
          className="input py-2"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value} disabled={disabledOptions.includes(option.value)}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <>
          <input
            id={`player-${field.key}-${datalistId ?? ''}`}
            type={field.kind === 'number' ? 'number' : 'text'}
            inputMode={field.kind === 'number' ? 'numeric' : undefined}
            list={field.kind === 'autocomplete' ? datalistId : undefined}
            className="input py-2"
            placeholder={field.placeholder}
            value={value === undefined ? '' : String(value)}
            onChange={(event) => onChange(event.target.value)}
          />
          {field.kind === 'autocomplete' && datalist && datalist.length > 0 ? (
            <datalist id={datalistId}>
              {datalist.map((option) => (
                <option key={option} value={option} />
              ))}
            </datalist>
          ) : null}
        </>
      )}
    </div>
  );
}
