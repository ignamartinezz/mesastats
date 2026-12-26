'use server';

import { revalidatePath } from 'next/cache';

import type { ActionResult, ActionResultWithData } from './action-result.ts';
import { requireSession } from '../lib/auth.ts';
import { isMissingTableError } from '../lib/data.ts';
import { slugify } from '../lib/games.ts';
import { getSupabaseAdmin } from '../lib/supabase.ts';
import { gameInputSchema, uuidSchema } from '../lib/validations.ts';
import type { Game } from '../types/database.ts';

const MISSING_TABLE = 'Las tablas todavía no existen en Supabase: ejecutá supabase/schema.sql en el editor SQL.';

/** Slug único a partir del nombre (catan-2, catan-3… si ya existe). */
async function uniqueSlug(base: string): Promise<string> {
  const db = getSupabaseAdmin();
  const root = base === '' ? 'juego' : base;
  for (let attempt = 0; attempt < 25; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const { data } = await db.from('games').select('id').eq('slug', candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${root}-${Date.now()}`;
}

export async function createGameAction(input: unknown): Promise<ActionResultWithData<{ game: Game }>> {
  try {
    await requireSession();
    const parsed = gameInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };

    const db = getSupabaseAdmin();
    const slug = await uniqueSlug(slugify(parsed.data.name));
    const { data, error } = await db
      .from('games')
      .insert({
        slug,
        name: parsed.data.name,
        icon: parsed.data.icon,
        accent_color: parsed.data.accent_color,
        scoring_mode: parsed.data.scoring_mode,
        config: {},
      })
      .select('*')
      .single();
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true, data: { game: data as Game } };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[createGame]', error);
    return { ok: false, error: 'No pudimos crear el juego. Probá de nuevo.' };
  }
}

export async function updateGameAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    await requireSession();
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: 'Juego inválido.' };
    const parsed = gameInputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos.' };

    const db = getSupabaseAdmin();
    // El slug no se toca: las URL y los configs por juego dependen de él.
    const { error } = await db
      .from('games')
      .update({
        name: parsed.data.name,
        icon: parsed.data.icon,
        accent_color: parsed.data.accent_color,
        scoring_mode: parsed.data.scoring_mode,
      })
      .eq('id', id);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[updateGame]', error);
    return { ok: false, error: 'No pudimos guardar los cambios. Probá de nuevo.' };
  }
}

/** Borrado físico: solo si no tiene partidas. */
export async function deleteGameAction(id: string): Promise<ActionResult> {
  try {
    await requireSession();
    if (!uuidSchema.safeParse(id).success) return { ok: false, error: 'Juego inválido.' };
    const db = getSupabaseAdmin();
    const { count, error: countError } = await db
      .from('matches')
      .select('*', { count: 'exact', head: true })
      .eq('game_id', id);
    if (countError) throw countError;
    if ((count ?? 0) > 0) {
      return { ok: false, error: 'Este juego ya tiene partidas registradas y no se puede borrar.' };
    }
    const { error } = await db.from('games').delete().eq('id', id);
    if (error) throw error;
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    if (isMissingTableError(error)) return { ok: false, error: MISSING_TABLE };
    console.error('[deleteGame]', error);
    return { ok: false, error: 'No pudimos eliminar el juego. Probá de nuevo.' };
  }
}
