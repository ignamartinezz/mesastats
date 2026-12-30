'use client';

/**
 * Unirse a un grupo con código de invitación. Si la página ya resolvió una
 * preview (código válido), muestra la card del grupo con «Unirme al grupo»;
 * si no, un form para pegar el código. Cubre también el «ya estoy en este
 * grupo» y el éxito inmediato post-union, con link para entrar.
 */
import Link from 'next/link';
import { useState } from 'react';
import { Check, LoaderCircle, UserPlus, Users } from 'lucide-react';

import type { JoinGroupCardProps } from '../../types/groups.ts';
import { Badge } from '../ui.tsx';

/** Limpieza amable del código pegado: mayúsculas, sin espacios internos. */
function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function JoinGroupCard({ preview, code, onJoin, alreadyMember, groupHref }: JoinGroupCardProps) {
  const [value, setValue] = useState(code ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinedSlug, setJoinedSlug] = useState<string | null>(null);

  const join = async (rawCode: string) => {
    if (pending) return;
    const normalized = normalizeCode(rawCode);
    if (normalized.length < 4) {
      setError('El código parece incompleto: tiene menos de 4 caracteres.');
      return;
    }
    setPending(true);
    setError(null);
    const result = await onJoin(normalized);
    setPending(false);
    if (result.ok) {
      setJoinedSlug(result.slug ?? null);
    } else {
      setError(result.error ?? 'No pudimos unirte al grupo. Revisá el código y probá de nuevo.');
    }
  };

  const justJoined = joinedSlug !== null && !alreadyMember;
  const directHref = groupHref ?? (joinedSlug !== null ? `/groups/${joinedSlug}` : null);

  // Éxito: ya era miembro o acaba de unirse.
  if (alreadyMember || joinedSlug !== null) {
    return (
      <section className="card p-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl leading-none"
            style={{ backgroundColor: `${preview?.accentColor ?? '#f5b642'}33` }}
          >
            {preview?.icon ?? '🎲'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold leading-tight">{preview?.name ?? 'El grupo'}</p>
            {preview ? (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Users size={13} strokeWidth={2.5} aria-hidden="true" />
                {preview.memberCount} {preview.memberCount === 1 ? 'miembro' : 'miembros'}
              </p>
            ) : null}
            <div className="mt-2">
              <Badge tone="success">
                <Check size={11} strokeWidth={2.5} />
                {justJoined ? '¡Ya sos parte del grupo!' : 'Ya estás en este grupo'}
              </Badge>
            </div>
          </div>
        </div>
        <Link href={directHref ?? '/groups'} className="btn btn-primary mt-4 w-full">
          {directHref !== null ? 'Entrar' : 'Ir a mis grupos'}
        </Link>
      </section>
    );
  }

  // Preview del grupo resuelta desde el código: un clic y listo.
  if (preview !== null) {
    return (
      <section className="card p-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-12 shrink-0 place-items-center rounded-2xl text-2xl leading-none"
            style={{ backgroundColor: `${preview.accentColor ?? '#f5b642'}33` }}
          >
            {preview.icon ?? '🎲'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold leading-tight">{preview.name}</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <Users size={13} strokeWidth={2.5} aria-hidden="true" />
              {preview.memberCount} {preview.memberCount === 1 ? 'miembro' : 'miembros'}
            </p>
          </div>
        </div>
        {error ? (
          <p role="alert" className="mt-3 text-sm font-medium leading-snug text-danger">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          className="btn btn-primary mt-4 w-full"
          disabled={pending}
          onClick={() => void join(code ?? value)}
        >
          {pending ? (
            <LoaderCircle size={15} strokeWidth={2.5} className="animate-spin" />
          ) : (
            <UserPlus size={15} strokeWidth={2.5} />
          )}
          Unirme al grupo
        </button>
      </section>
    );
  }

  // Sin preview: form para pegar el código a mano.
  return (
    <section className="card p-5">
      <h2 className="text-base font-bold">Unirme a un grupo</h2>
      <p className="mt-1 text-sm leading-snug text-muted-foreground">
        Pegá el código de invitación que te compartió el creador del grupo.
      </p>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void join(value);
        }}
        className="mt-4 space-y-3"
      >
        <input
          aria-label="Código de invitación"
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="input py-3 text-center text-base font-bold uppercase tracking-widest"
          value={value}
          maxLength={32}
          placeholder="CÓDIGO"
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
        />
        {error ? (
          <p role="alert" className="text-sm font-medium leading-snug text-danger">
            {error}
          </p>
        ) : null}
        <button type="submit" className="btn btn-primary w-full" disabled={pending}>
          {pending ? (
            <LoaderCircle size={15} strokeWidth={2.5} className="animate-spin" />
          ) : (
            <UserPlus size={15} strokeWidth={2.5} />
          )}
          Unirme
        </button>
      </form>
    </section>
  );
}
