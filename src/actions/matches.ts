'use server';

import { revalidatePath } from 'next/cache';

import type { ActionResult, ActionResultWithData } from './action-result.ts';
import { requireAdmin, requireAuthorizedPlayer } from '../lib/auth.ts';
import { isMissingTableError } from '../lib/data.ts';
import { buildMatchMetadata, buildResultMetadata, validateGameMetadata } from '../lib/games.ts';
import { rankDuneResults } from '../lib/dune-imperium.ts';
import { canEditMatch } from '../lib/security.ts';
import { StatsValidationError, computeRanking } from '../lib/stats.ts';
import { getSupabaseAdmin } from '../lib/supabase.ts';
import { fromDatetimeLocalToIso } from '../lib/utils.ts';
import { matchInputSchema, uuidSchema } from '../lib/validations.ts';
import type { JsonObject, MatchResultInsert } from '../types/database.ts';

const MISSING_TABLE = 'Las tablas todavía no existen en Supabase: ejecutá supabase/schema.sql en el editor SQL.';

/**
 * Núcleo compartido por crear y editar: valida (zod + reglas del juego),
 * calcula ranking e is_winner según scoring_mode (con overrides manuales
 * para empates) y persiste la partida con sus resultados.
 */
async function persistMatch(input: unknown, existingId?: string): Promise<ActionResultWithData<{ matchId: string }>> {
  // Cualquier miembro vinculado registra partidas; queda como autor.
  const session = await requireAuthorizedPlayer();

  const parsed = matchInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };
  const data = parsed.data;

  const playedIso = fromDatetimeLocalToIso(data.playedAt);
  if (!playedIso) return { ok: false, error: 'La fecha y hora de la partida no son válidas.' };

  const ids = data.results.map((r) => r.playerId);
  if (new Set(ids).size !== ids.length) return { ok: false, error: 'Hay jugadores repetidos en la partida.' };

  const db = getSupabaseAdmin();
  const { data: game, error: gameError } = await db.from('games').select('*').eq('id', data.gameId).single();
  if (gameError || !game) return { ok: false, error: 'No encontramos el juego elegido.' };

  const issues = validateGameMetadata(
    game.slug,
    data.metadata,
    data.results.map((r) => ({ playerId: r.playerId, metadata: r.metadata })),
  );
  if (issues.length > 0) return { ok: false, error: issues.join(' ') };

  let ranked;
  try {
    if (game.slug === 'dune-imperium') {
      // Desempate oficial de Dune: PV → Especia → Solari → Agua → Tropas.
      // La metadata llega plana (tb_*) desde el form y anidada desde la DB:
      // rankDuneResults lee ambas formas.
      ranked = rankDuneResults(
        data.results.map((r) => ({
          playerId: r.playerId,
          score: r.score,
          isWinnerOverride: r.isWinnerOverride,
          metadata: r.metadata ?? null,
        })),
      );
    } else {
      ranked = computeRanking(
        data.results.map((r) => ({ playerId: r.playerId, score: r.score, isWinnerOverride: r.isWinnerOverride })),
        game.scoring_mode,
      );
    }
  } catch (error) {
    if (error instanceof StatsValidationError) return { ok: false, error: error.message };
    throw error;
  }

  const cleanMatchMetadata: JsonObject = buildMatchMetadata(game.slug, data.metadata);
  // Grupo de juego: se acepta solo si el autor es miembro activo.
  const groupId = data.groupId ?? null;
  if (groupId !== null) {
    const { data: membership, error: memberError } = await db
      .from('group_members')
      .select('id')
      .eq('group_id', groupId)
      .eq('player_id', session.player.id)
      .is('left_at', null)
      .maybeSingle();
    if (memberError) throw memberError;
    if (!membership) return { ok: false, error: 'No sos miembro activo de ese grupo.' };
  }
  const baseValues = {
    game_id: game.id,
    played_at: playedIso,
    notes: data.notes || null,
    metadata: Object.keys(cleanMatchMetadata).length > 0 ? cleanMatchMetadata : null,
    group_id: groupId,
  };

  let matchId: string | null = existingId ?? null;
  if (existingId) {
    // Al editar se conserva el autor original (la autorización la validó
    // updateMatchAction antes de llegar acá).
    const { error: updateError } = await db.from('matches').update(baseValues).eq('id', existingId);
    if (updateError) throw updateError;
    // Se reemplazan los resultados (no hay delta: la mesa puede cambiar).
    const { error: deleteError } = await db.from('match_results').delete().eq('match_id', existingId);
    if (deleteError) throw deleteError;
  } else {
    const { data: inserted, error: insertError } = await db
      .from('matches')
      .insert({ ...baseValues, recorded_by_player_id: session.player.id })
      .select('id')
      .single();
    if (insertError) throw insertError;
    matchId = inserted?.id ?? null;
  }
  if (!matchId) return { ok: false, error: 'No pudimos guardar la partida.' };
  const matchIdFinal: string = matchId;

  const byPlayer = new Map(data.results.map((r) => [r.playerId, r]));
  type ResultRow = MatchResultInsert & { rank: number };
  const rows: ResultRow[] = ranked
    .map((r): ResultRow | null => {
      const inputRow = byPlayer.get(r.playerId);
      if (!inputRow) return null;
      const cleanMeta = buildResultMetadata(game.slug, inputRow.metadata);
      return {
        match_id: matchIdFinal,
        player_id: r.playerId,
        score: game.scoring_mode === 'winner_only' ? null : inputRow.score,
        rank: r.rank,
        is_winner: r.isWinner,
        metadata: Object.keys(cleanMeta).length > 0 ? cleanMeta : null,
      };
    })
    .filter((row): row is ResultRow => row !== null)
    .sort((a, b) => a.rank - b.rank);

  const { error: resultsError } = await db.from('match_results').insert(rows);
  if (resultsError) throw resultsError;

  revalidatePath('/', 'layout');
  return { ok: true, data: { matchId } };
}

export async function createMatchAction(input: unknown): Promise<ActionResultWithData<{ matchId: string }>> {
  try {
    return await persistMatch(input);
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[createMatch]', error);
    return { ok: false, error: 'No pudimos guardar la partida. Probá de nuevo.' };
  }
}

export async function updateMatchAction(
  matchId: string,
  input: unknown,
): Promise<ActionResultWithData<{ matchId: string }>> {
  try {
    if (!uuidSchema.safeParse(matchId).success) return { ok: false, error: 'Partida inválida.' };
    // Solo edita quien la registró (o un admin).
    const session = await requireAuthorizedPlayer();
    const db = getSupabaseAdmin();
    const { data: existing } = await db
      .from('matches')
      .select('recorded_by_player_id')
      .eq('id', matchId)
      .maybeSingle();
    if (!existing) return { ok: false, error: 'No encontramos esa partida.' };
    if (
      !canEditMatch(
        { playerId: session.player.id, role: session.isAdmin ? 'admin' : 'member' },
        { recordedByPlayerId: existing.recorded_by_player_id ?? null },
      )
    ) {
      return { ok: false, error: 'Solo puede editarla quien la registró (o un admin).' };
    }
    return await persistMatch(input, matchId);
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[updateMatch]', error);
    return { ok: false, error: 'No pudimos guardar los cambios. Probá de nuevo.' };
  }
}

/** Eliminar cualquier partida: solo admins. */
export async function deleteMatchAction(matchId: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!uuidSchema.safeParse(matchId).success) return { ok: false, error: 'Partida inválida.' };
    const db = getSupabaseAdmin();
    const { error: resultsError } = await db.from('match_results').delete().eq('match_id', matchId);
    if (resultsError) throw resultsError;
    const { error: matchError } = await db.from('matches').delete().eq('id', matchId);
    if (matchError) throw matchError;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[deleteMatch]', error);
    return { ok: false, error: 'No pudimos eliminar la partida. Probá de nuevo.' };
  }
}
