/**
 * Utilidades compartidas entre servidor y cliente: sin imports de servidor,
 * sin process.env, safe para componentes 'use client'.
 */

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/** Zona horaria del grupo: todas las fechas se muestran (y se interpretan) acá. */
export const APP_TIME_ZONE = 'America/Argentina/Buenos_Aires';

/** Fecha corta: 25/12/2026. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));
}

/** Fecha y hora: 25/12/2026 23:45. */
export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Tiempo relativo amigable; si pasa un mes, fecha corta. */
export function formatRelative(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '—';
  const minutes = Math.round((now - then) / 60000);
  if (minutes < 1) return 'recién';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `hace ${days} ${days === 1 ? 'día' : 'días'}`;
  return formatDate(iso);
}

/** Porcentaje en es-AR: 66,7 % */
export function formatPercent(value: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 }).format(value);
}

/** Número en es-AR con un decimal como máximo: 1.234,5 */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value);
}

/** Puntaje para mostrar: null (juegos sin puntaje) → «—». */
export function displayScore(score: number | null): string {
  return score === null ? '—' : formatNumber(score);
}

/** Iniciales para el avatar: «Nach» → NA… no: primera letra de cada palabra. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '?';
  const second = parts.length > 1 ? (parts[1]?.[0] ?? '') : (parts[0]?.[1] ?? '');
  return `${first}${second}`.toUpperCase();
}

/** Valor datetime-local (yyyy-MM-ddTHH:mm) de un Date, en la zona del grupo. */
export function toDatetimeLocal(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

/** ISO guardado (UTC) → valor datetime-local en hora del grupo, para editar. */
export function isoToDatetimeLocal(iso: string): string {
  return toDatetimeLocal(new Date(iso));
}

/**
 * Valor datetime-local elegido por el usuario (hora del grupo) → ISO UTC para
 * guardar en el timestamptz. Argentina no usa horario de verano desde 2009:
 * el offset fijo -03:00 es correcto todo el año.
 */
export function fromDatetimeLocalToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
  const withSeconds = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${withSeconds}-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/* ── lectura tolerante de metadata jsonb ─────────────────────────────── */

/** String no vacío (recortado) o null: para metadata jsonb nunca confiable. */
export function metaString(metadata: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = metadata?.[key];
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  return null;
}

/** Número finito o null (acepta string numérico: el numeric llega a veces así). */
export function metaNumber(metadata: Record<string, unknown> | null | undefined, key: string): number | null {
  const value = metadata?.[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Booleano estricto o false (nunca crashea por metadata null). */
export function metaBool(metadata: Record<string, unknown> | null | undefined, key: string): boolean {
  const value = metadata?.[key];
  return value === true || value === 'true';
}

/** Mensaje de error seguro para mostrar al usuario. */
export function errMessage(error: unknown): string {
  if (error instanceof MissingSetupError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Error inesperado.';
}

/** Error de «las tablas todavía no existen»: instruye correr schema.sql. */
export class MissingSetupError extends Error {
  constructor(detail: string) {
    super(
      `No pudimos leer la base de datos (${detail}). Si el proyecto Supabase está vacío, ejecutá supabase/schema.sql en el editor SQL y recargá la página.`,
    );
    this.name = 'MissingSetupError';
  }
}
