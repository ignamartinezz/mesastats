/**
 * Token de sesión compartida (Fase 1): payload JSON + firma HMAC-SHA256,
 * ambos en base64url y separados por un punto.
 *
 * Usa Web Crypto (crypto.subtle), disponible tanto en el middleware de Next
 * (runtime edge) como en Node 20+, para que firma y verificación sean
 * idénticas en los dos entornos. El secreto se pasa por parámetro: este
 * módulo no toca process.env ni nada del servidor, y por eso es importable
 * desde el middleware y testeable con node --test.
 */

export const SESSION_COOKIE = 'mesastats_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 días

export interface SessionPayload {
  /** Sujeto: en Fase 1 la sesión es del grupo completo. */
  sub: string;
  v: number;
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array<ArrayBuffer>): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/** Firma un token de sesión del grupo, válido por 30 días desde `now`. */
export async function createSessionToken(secret: string, now: number = Date.now()): Promise<string> {
  const issuedAt = Math.floor(now / 1000);
  const payload: SessionPayload = {
    sub: 'grupo',
    v: 1,
    iat: issuedAt,
    exp: issuedAt + SESSION_MAX_AGE_SECONDS,
  };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Verifica firma y vencimiento. Devuelve null ante cualquier problema
 * (token malformado, firma inválida, expirado, secreto distinto): nunca lanza.
 */
export async function verifySessionToken(
  token: string | null | undefined,
  secret: string,
  now: number = Date.now(),
): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const dot = token.indexOf('.');
  if (dot <= 0 || dot === token.length - 1) return null;
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  try {
    const key = await importHmacKey(secret);
    const valid = await crypto.subtle.verify('HMAC', key, fromBase64Url(signature), encoder.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(fromBase64Url(body))) as Partial<SessionPayload>;
    if (payload.sub !== 'grupo' || typeof payload.exp !== 'number' || typeof payload.iat !== 'number') {
      return null;
    }
    if (payload.exp <= Math.floor(now / 1000)) return null;
    return {
      sub: payload.sub,
      v: typeof payload.v === 'number' ? payload.v : 1,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
