import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Código de invitación del grupo y su rate limiter. Runtime Node únicamente
 * (server actions y tests): usa node:crypto y un Map en memoria, así que NUNCA
 * lo importe el middleware edge.
 */

/** Ventana de rate limit: 15 minutos. */
export const INVITE_WINDOW_MS = 15 * 60 * 1000;
/** Fallas toleradas por clave (userId o IP) dentro de la ventana. */
export const INVITE_MAX_ATTEMPTS = 5;

/**
 * Compara el código enviado contra el esperado en TIEMPO CONSTANTE: se
 * digieren ambos con sha256 (mismo largo garantizado para timingSafeEqual)
 * y la comparación no filtra información por cuánto se parece el código.
 * Trim en ambos lados; cualquiera vacío ⇒ false.
 */
export function verifyInviteCode(submitted: string, expected: string): boolean {
  const sent = submitted.trim();
  const wanted = expected.trim();
  if (sent.length === 0 || wanted.length === 0) return false;
  const sentDigest = createHash('sha256').update(sent, 'utf8').digest();
  const wantedDigest = createHash('sha256').update(wanted, 'utf8').digest();
  return timingSafeEqual(sentDigest, wantedDigest);
}

interface InviteAttempts {
  /** Fallas registradas dentro de la ventana corriente. */
  failures: number;
  /** Epoch ms del primer fallo: la ventana corre desde acá. */
  windowStart: number;
}

/** Clave (userId o IP) → intentos fallidos. Vive en la instancia del server. */
const attemptsByKey = new Map<string, InviteAttempts>();

/**
 * Reloj inyectable: los tests adelantan el tiempo para vencer la ventana sin
 * esperar 15 minutos reales. null vuelve al reloj del sistema.
 */
let clock: () => number = () => Date.now();

/** SOLO TESTS: inyecta un reloj determinista para el rate limiter. */
export function __setInviteClockForTests(injected: (() => number) | null): void {
  clock = injected ?? (() => Date.now());
}

/** SOLO TESTS: borra todo el estado del limiter y restaura el reloj real. */
export function __resetInviteLimiterForTests(): void {
  attemptsByKey.clear();
  clock = () => Date.now();
}

function isWindowExpired(record: InviteAttempts, nowMs: number): boolean {
  return nowMs - record.windowStart >= INVITE_WINDOW_MS;
}

/**
 * ¿La clave puede intentar otro código? retryAfterSeconds es 0 si se puede
 * (o si la ventana ya venció y el contador arrancó de cero).
 */
export function checkInviteAttempts(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const record = attemptsByKey.get(key);
  if (!record) return { allowed: true, retryAfterSeconds: 0 };

  const nowMs = clock();
  if (isWindowExpired(record, nowMs)) {
    attemptsByKey.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (record.failures >= INVITE_MAX_ATTEMPTS) {
    const remainingMs = record.windowStart + INVITE_WINDOW_MS - nowMs;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Registra un fallo para la clave. De paso jubila las ventanas vencidas para
 * que el Map no crezca sin límite. La ventana se ancla al PRIMER fallo: los
 * bloqueos siempre liberan, pase lo que pase después.
 */
export function registerInviteFailure(key: string): void {
  const nowMs = clock();
  for (const [staleKey, record] of attemptsByKey) {
    if (isWindowExpired(record, nowMs)) attemptsByKey.delete(staleKey);
  }

  const record = attemptsByKey.get(key);
  if (!record || isWindowExpired(record, nowMs)) {
    attemptsByKey.set(key, { failures: 1, windowStart: nowMs });
    return;
  }
  record.failures += 1;
}
