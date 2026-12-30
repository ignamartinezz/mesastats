/**
 * Esquemas zod de TODOS los inputs que llegan del navegador (formularios,
 * Server Actions y Route Handlers). Puro: compartido con el cliente para
 * feedback inmediato, y revalidado en el servidor.
 */
import { z } from 'zod';

import type { ScoringMode } from '../types/database.ts';

export const uuidSchema = z.uuid('Tiene que ser un id válido.');

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'El color tiene que ser un hex como #22c55e.');

/* ── auth ────────────────────────────────────────────────────────────── */

/* ── jugadores ───────────────────────────────────────────────────────── */

export const playerInputSchema = z.object({
  name: z.string().trim().min(1, 'Poné el nombre del jugador.').max(40, 'El nombre: máximo 40 caracteres.'),
  nickname: z.string().trim().max(40, 'El apodo: máximo 40 caracteres.').default(''),
  avatar_color: hexColor,
});

export const playerActiveSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
});

/* ── juegos ──────────────────────────────────────────────────────────── */

export const gameInputSchema = z.object({
  name: z.string().trim().min(1, 'Poné el nombre del juego.').max(60, 'El nombre: máximo 60 caracteres.'),
  icon: z.string().trim().min(1, 'Elegí un ícono.').max(8, 'El ícono: máximo 8 caracteres.'),
  accent_color: hexColor,
  scoring_mode: z.enum(['highest_wins', 'lowest_wins', 'winner_only']),
});

/* ── partidas ────────────────────────────────────────────────────────── */

export const resultInputSchema = z.object({
  playerId: uuidSchema,
  score: z.number().min(-100000, 'Puntaje fuera de rango.').max(100000, 'Puntaje fuera de rango.').nullable().default(null),
  /** Solo para desempates manuales o winner_only; null = automático. */
  isWinnerOverride: z.boolean().nullable().default(null),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
});

export const matchInputSchema = z.object({
  gameId: uuidSchema,
  /** Grupo de juego (null = partida suelta); membresía validada en el servidor. */
  groupId: z.uuid('Grupo inválido.').nullable().optional(),
  /** Valor datetime-local (yyyy-MM-ddTHH:mm) en hora del grupo. */
  playedAt: z.string().trim().min(1, 'Elegí cuándo se jugó la partida.'),
  notes: z.string().trim().max(500, 'Las notas: máximo 500 caracteres.').default(''),
  metadata: z.record(z.string(), z.unknown()).nullable().default(null),
  results: z
    .array(resultInputSchema)
    .min(2, 'Se necesitan al menos 2 jugadores.')
    .max(12, 'Máximo 12 jugadores por partida.'),
});

export type PlayerInput = z.infer<typeof playerInputSchema>;
export type GameInput = z.infer<typeof gameInputSchema>;
export type MatchInput = z.infer<typeof matchInputSchema>;
export type ResultInput = z.infer<typeof resultInputSchema>;

export const SCORING_MODES: ScoringMode[] = ['highest_wins', 'lowest_wins', 'winner_only'];
