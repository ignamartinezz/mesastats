'use server';

import { revalidatePath } from 'next/cache';

import type { ActionResult, ActionResultWithData } from './action-result.ts';
import { requireSession } from '../lib/auth.ts';
import { isMissingTableError } from '../lib/data.ts';
import { getSupabaseAdmin } from '../lib/supabase.ts';
import { playerInputSchema, uuidSchema } from '../lib/validations.ts';
import type { Player } from '../types/database.ts';

const MISSING_TABLE = 'Las tablas todavía no existen en Supabase: ejecutá supabase/schema.sql en el editor SQL.';

export async function createPlayerAction(input: unknown): Promise<ActionResultWithData<{ player: Player }>> {
  try {
    await requireSession();
    const parsed = playerInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };

    const db = getSupabaseAdmin();
    const { data, error } = await db
      .from('players')
      .insert({
        name: parsed.data.name,
        nickname: parsed.data.nickname || null,
        avatar_color: parsed.data.avatar_color,
        is_active: true,
      })
      .select('*')
      .single();
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true, data: { player: data as Player } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[createPlayer]', error);
    return { ok: false, error: 'No pudimos crear el jugador. Probá de nuevo.' };
  }
}

export async function updatePlayerAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    await requireSession();
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: 'Jugador inválido.' };
    const parsed = playerInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };

    const db = getSupabaseAdmin();
    const { error } = await db
      .from('players')
      .update({
        name: parsed.data.name,
        nickname: parsed.data.nickname || null,
        avatar_color: parsed.data.avatar_color,
      })
      .eq('id', id);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[updatePlayer]', error);
    return { ok: false, error: 'No pudimos guardar los cambios. Probá de nuevo.' };
  }
}

/** Archivar (o reactivar) sin borrar historial. */
export async function setPlayerActiveAction(id: string, isActive: boolean): Promise<ActionResult> {
  try {
    await requireSession();
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: 'Jugador inválido.' };
    const db = getSupabaseAdmin();
    const { error } = await db.from('players').update({ is_active: isActive }).eq('id', id);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[setPlayerActive]', error);
    return { ok: false, error: 'No pudimos actualizar el jugador. Probá de nuevo.' };
  }
}

/** Borrado físico: solo si no tiene partidas (si tiene, hay que archivar). */
export async function deletePlayerAction(id: string): Promise<ActionResult> {
  try {
    await requireSession();
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: 'Jugador inválido.' };
    const db = getSupabaseAdmin();
    const { count, error: countError } = await db
      .from('match_results')
      .select('*', { count: 'exact', head: true })
      .eq('player_id', id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      return { ok: false, error: 'Este jugador ya tiene partidas registradas: archivalo para conservar el historial.' };
    }
    const { error } = await db.from('players').delete().eq('id', id);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[deletePlayer]', error);
    return { ok: false, error: 'No pudimos eliminar el jugador. Probá de nuevo.' };
  }
}
