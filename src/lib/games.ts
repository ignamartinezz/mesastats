/**
 * Configuración declarativa de los campos específicos por juego (comparte
 * formulario y validación entre servidor y cliente) + helpers de metadata.
 *
 * Puro y serializable: sin imports de servidor, seguro para 'use client'.
 */
import type { JsonObject, ScoringMode } from '../types/database.ts';
import { metaNumber, metaString } from './utils.ts';

export const SCORING_MODE_LABELS: Record<ScoringMode, string> = {
  highest_wins: 'Gana el puntaje más alto',
  lowest_wins: 'Gana el puntaje más bajo',
  winner_only: 'Solo se marca al ganador',
};

/** Paleta para el color de avatar de jugadores. */
export const AVATAR_COLORS = [
  '#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899',
  '#f43f5e', '#78716c',
];

/** Colores oficiales de Catán. */
export const CATAN_COLORS: Array<{ value: string; label: string }> = [
  { value: '#ef4444', label: 'Rojo' },
  { value: '#3b82f6', label: 'Azul' },
  { value: '#f8fafc', label: 'Blanco' },
  { value: '#f97316', label: 'Naranja' },
  { value: '#22c55e', label: 'Verde' },
  { value: '#92400e', label: 'Marrón' },
];

const CATAN_COLOR_VALUES = new Set(CATAN_COLORS.map((c) => c.value));

/** Mapas oficiales de Terraforming Mars (base). */
export const TM_MAPS = ['Tharsis', 'Hellas', 'Elysium'];

export type FieldKind = 'boolean' | 'select' | 'number' | 'text' | 'autocomplete';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** Campos opcionales se pueden dejar vacíos. */
  optional?: boolean;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  placeholder?: string;
  help?: string;
}

export interface GameFormConfig {
  /** Campos a nivel partida (matches.metadata). */
  matchFields: FieldDef[];
  /** Campos por jugador (match_results.metadata). */
  playerFields: FieldDef[];
}

/**
 * Campos específicos por juego. Los juegos que no están acá (la-campana y
 * cualquier juego nuevo) usan el formulario genérico según su scoring_mode.
 */
export const GAME_FORM_CONFIGS: Record<string, GameFormConfig> = {
  catan: {
    matchFields: [
      { key: 'expansion_5_6', label: 'Expansión 5-6 jugadores', kind: 'boolean' },
    ],
    playerFields: [
      { key: 'color', label: 'Color', kind: 'select', options: CATAN_COLORS },
      { key: 'longest_road', label: 'Ruta más larga', kind: 'boolean' },
      { key: 'largest_army', label: 'Ejército más grande', kind: 'boolean' },
      { key: 'strategy', label: 'Estrategia', kind: 'text', optional: true, placeholder: 'Ej.: Oveja-Trigo-Piedra', help: 'En una línea: con qué plan ganó (o perdió) la mesa.' },
    ],
  },
  'terraforming-mars': {
    matchFields: [
      { key: 'map', label: 'Mapa', kind: 'select', optional: true, options: TM_MAPS.map((m) => ({ value: m, label: m })) },
      { key: 'generations', label: 'Generaciones', kind: 'number', optional: true, min: 1, max: 30, help: 'En cuántas generaciones terminó la partida.' },
    ],
    playerFields: [
      { key: 'corporation', label: 'Corporación', kind: 'autocomplete', optional: true, placeholder: 'Ej.: Teractor', help: 'Se autocompleta con las corporaciones ya cargadas.' },
    ],
  },
  splendor: {
    matchFields: [],
    playerFields: [
      { key: 'cards_count', label: 'Cartas', kind: 'number', optional: true, min: 0, max: 100, help: 'Cantidad de cartas compradas (desempate: menos cartas gana).' },
      { key: 'nobles_count', label: 'Nobles', kind: 'number', optional: true, min: 0, max: 10 },
    ],
  },
};

export function getGameFormConfig(slug: string): GameFormConfig {
  return GAME_FORM_CONFIGS[slug] ?? { matchFields: [], playerFields: [] };
}

import {
  buildDuneMatchMetadata,
  buildDuneResultMetadata,
  validateDuneMatch,
} from './dune-imperium.ts';

/**
 * Valida la metadata específica del juego (después del parseo genérico de
 * zod). Devuelve mensajes de error listos para mostrar; [] = todo bien.
 */
export function validateGameMetadata(
  slug: string,
  matchMetadata: Record<string, unknown> | null | undefined,
  results: Array<{ playerId: string; metadata: Record<string, unknown> | null | undefined }>,
): string[] {
  if (slug === 'dune-imperium') {
    // Desempates, colores/líderes únicos, rondas y expansiones (lib dedicada).
    return validateDuneMatch(
      matchMetadata ?? null,
      results.map((r) => ({ playerId: r.playerId, metadata: r.metadata ?? null })),
    );
  }

  const errors: string[] = [];

  if (slug === 'catan') {
    const colors = results
      .map((r) => metaString(r.metadata, 'color'))
      .filter((color): color is string => color !== null);
    const dupes = colors.filter((color, index) => colors.indexOf(color) !== index);
    if (dupes.length > 0) errors.push('Hay colores de Catán repetidos en la misma partida.');
    for (const r of results) {
      const color = metaString(r.metadata, 'color');
      if (color !== null && !CATAN_COLOR_VALUES.has(color)) errors.push('El color de Catán no es válido.');
      const strategy = metaString(r.metadata, 'strategy');
      if (strategy !== null && strategy.length > 60) errors.push('La estrategia de Catán: máximo 60 caracteres.');
    }
  } else if (slug === 'terraforming-mars') {
    const map = metaString(matchMetadata, 'map');
    if (map !== null && !TM_MAPS.includes(map)) {
      errors.push('El mapa de Terraforming Mars tiene que ser Tharsis, Hellas o Elysium.');
    }
    const generations = metaNumber(matchMetadata, 'generations');
    if (generations !== null && (!Number.isInteger(generations) || generations < 1 || generations > 30)) {
      errors.push('Las generaciones tienen que ser un número entero entre 1 y 30.');
    }
    for (const r of results) {
      const corporation = metaString(r.metadata, 'corporation');
      if (corporation !== null && corporation.length > 40) errors.push('La corporación: máximo 40 caracteres.');
    }
  } else if (slug === 'splendor') {
    for (const r of results) {
      const cards = metaNumber(r.metadata, 'cards_count');
      if (cards !== null && (!Number.isInteger(cards) || cards < 0 || cards > 100)) {
        errors.push('Las cartas de Splendor: número entero entre 0 y 100.');
      }
      const nobles = metaNumber(r.metadata, 'nobles_count');
      if (nobles !== null && (!Number.isInteger(nobles) || nobles < 0 || nobles > 10)) {
        errors.push('Los nobles de Splendor: número entero entre 0 y 10.');
      }
    }
  }

  return errors;
}

/**
 * Construye metadata limpia para guardar: solo claves conocidas del juego,
 * con los tipos correctos (booleanos reales, números, texto recortado).
 */
function cleanMetadata(fields: FieldDef[], raw: Record<string, unknown> | null | undefined): JsonObject {
  const out: JsonObject = {};
  if (!raw) return out;
  for (const field of fields) {
    const value = raw[field.key];
    if (value === undefined || value === null) continue;
    if (field.kind === 'boolean') {
      if (typeof value === 'boolean') out[field.key] = value;
    } else if (field.kind === 'number') {
      const num = typeof value === 'number' ? value : Number(value);
      if (Number.isFinite(num)) out[field.key] = num;
    } else if (typeof value === 'string' && value.trim().length > 0) {
      out[field.key] = value.trim();
    }
  }
  return out;
}

/** Metadata a nivel partida, blanqueada según el juego. */
export function buildMatchMetadata(slug: string, raw: Record<string, unknown> | null | undefined): JsonObject {
  if (slug === 'dune-imperium') return buildDuneMatchMetadata(raw) as unknown as JsonObject;
  return cleanMetadata(getGameFormConfig(slug).matchFields, raw);
}

/** Metadata por jugador, blanqueada según el juego. */
export function buildResultMetadata(slug: string, raw: Record<string, unknown> | null | undefined): JsonObject {
  if (slug === 'dune-imperium') return buildDuneResultMetadata(raw) as unknown as JsonObject;
  return cleanMetadata(getGameFormConfig(slug).playerFields, raw);
}

/** Slug a partir del nombre: minúsculas, sin acentos, separado con guiones. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
}
