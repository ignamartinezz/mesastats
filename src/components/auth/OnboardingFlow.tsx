'use client';

/**
 * Onboarding post-login: código de invitación + elección del perfil local a
 * reclamar (o creación de uno nuevo). Recibe todo por props — la acción del
 * servidor la cablea la página — y arma el LinkPlayerPayload exacto del
 * contrato (src/types/auth.ts).
 */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, KeyRound, LoaderCircle, ShieldCheck, UserPlus, Users } from 'lucide-react';

import { AVATAR_COLORS } from '../../lib/games.ts';
import { cn } from '../../lib/utils.ts';
import type { LinkPlayerPayload, OnboardingFlowProps } from '../../types/auth.ts';
import { PlayerAvatar } from '../player-avatar.tsx';
import { useToast } from '../toast.tsx';

export function OnboardingFlow({
  claimable,
  needsInviteCode,
  defaultName,
  defaultEmail,
  defaultAvatarUrl,
  onSubmit,
}: OnboardingFlowProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [mode, setMode] = useState<'link' | 'create'>(claimable.length > 0 ? 'link' : 'create');
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [inviteCode, setInviteCode] = useState('');
  const [name, setName] = useState(defaultName ?? '');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState(AVATAR_COLORS[0] ?? '#3b82f6');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = claimable.find((player) => player.id === chosenId) ?? null;
  const missingInvite = needsInviteCode && inviteCode.trim() === '';
  const missingProfile = mode === 'link' ? chosen === null : name.trim() === '';
  const canSubmit = !pending && !missingInvite && !missingProfile;

  const submit = async () => {
    if (pending) return;
    if (missingInvite) {
      setError('Poné el código de invitación para seguir.');
      return;
    }
    if (mode === 'link' && !chosen) {
      setError('Elegí tu perfil de la lista o creá uno nuevo.');
      return;
    }
    if (mode === 'create' && name.trim() === '') {
      setError('Poné tu nombre para crear el perfil.');
      return;
    }

    const payload: LinkPlayerPayload = {
      inviteCode: needsInviteCode ? inviteCode.trim() : '',
      mode,
    };
    if (mode === 'link' && chosen) {
      payload.playerId = chosen.id;
    } else {
      payload.name = name.trim();
      payload.nickname = nickname.trim();
      payload.avatar_color = color;
    }

    setPending(true);
    setError(null);
    const result = await onSubmit(payload);
    if (result.ok) {
      showToast({ title: '¡Listo, ya sos de la mesa! 🎲', variant: 'success' });
      router.replace('/');
      router.refresh();
      return;
    }
    setPending(false);
    setError(result.error);
    showToast({ title: 'No pudimos vincular tu cuenta', description: result.error, variant: 'error' });
  };

  const switchMode = () => {
    setMode((current) => (current === 'link' ? 'create' : 'link'));
    setError(null);
  };

  return (
    <div className="space-y-5">
      {/* Con qué cuenta entraste */}
      <div className="card flex items-center gap-3 p-4">
        {defaultAvatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={defaultAvatarUrl} alt="" className="size-11 shrink-0 rounded-full object-cover" />
        ) : (
          <PlayerAvatar name={defaultName ?? defaultEmail ?? '?'} color={null} />
        )}
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Entraste con</p>
          <p className="truncate text-sm font-semibold leading-snug">{defaultEmail ?? 'tu cuenta'}</p>
        </div>
      </div>

      {/* Código de invitación (o aviso de admin) */}
      {needsInviteCode ? (
        <div>
          <label htmlFor="invite-code" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold">
            <KeyRound size={15} strokeWidth={2.5} className="text-accent" />
            Código de invitación
          </label>
          <input
            id="invite-code"
            className="input"
            value={inviteCode}
            maxLength={64}
            autoComplete="off"
            placeholder="El código del grupo"
            onChange={(event) => {
              setInviteCode(event.target.value);
              setError(null);
            }}
          />
          <p className="mt-1 text-xs text-muted-foreground">Te lo pasa el que administra el grupo.</p>
        </div>
      ) : (
        <p className="card flex items-center gap-2.5 border-accent/40 bg-accent/10 p-3.5 text-sm font-medium text-accent">
          <ShieldCheck size={18} strokeWidth={2.5} className="shrink-0" />
          Vas a entrar como administrador del grupo: no necesitás código de invitación.
        </p>
      )}

      {/* Perfil: reclamar existente o crear nuevo */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold">Tu perfil en la mesa</h2>
          {claimable.length > 0 ? (
            <button
              type="button"
              onClick={switchMode}
              className="flex items-center gap-1 text-xs font-semibold text-accent transition-colors hover:opacity-80"
            >
              {mode === 'link' ? <UserPlus size={14} strokeWidth={2.5} /> : <Users size={14} strokeWidth={2.5} />}
              {mode === 'link' ? 'Soy nuevo en la mesa' : 'Elegir un perfil existente'}
            </button>
          ) : null}
        </div>

        {mode === 'link' ? (
          claimable.length > 0 ? (
            <>
              <p className="text-xs leading-snug text-muted-foreground">
                Tocá el perfil que es tuyo para reclamar tu historial; si ya jugaste con el grupo, preferí esta
                opción antes que crear uno nuevo.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {claimable.map((player) => {
                  const selected = player.id === chosenId;
                  return (
                    <button
                      key={player.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setChosenId((current) => (current === player.id ? null : player.id));
                        setError(null);
                      }}
                      className={cn(
                        'card relative flex items-center gap-2.5 p-3 text-left transition-colors',
                        selected ? 'border-accent ring-2 ring-accent/40' : 'hover:border-accent/40',
                      )}
                    >
                      {selected ? (
                        <span className="absolute right-2.5 top-2.5 grid size-5 place-items-center rounded-full bg-accent text-accent-foreground">
                          <Check size={12} strokeWidth={2.5} />
                        </span>
                      ) : null}
                      <PlayerAvatar name={player.name} color={player.avatar_color} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold leading-tight">{player.name}</span>
                        {player.nickname ? (
                          <span className="block truncate text-xs text-muted-foreground">«{player.nickname}»</span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="card p-3.5 text-sm text-muted-foreground">
              No hay perfiles libres para reclamar: creá el tuyo nuevo.
            </p>
          )
        ) : (
          <div className="card space-y-3.5 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <UserPlus size={16} strokeWidth={2.5} /> Nuevo perfil
            </p>
            <div className="flex items-start gap-3">
              <PlayerAvatar name={name || '?'} color={color} size="lg" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <label htmlFor="onboarding-name" className="mb-1 block text-xs font-semibold">
                    Nombre
                  </label>
                  <input
                    id="onboarding-name"
                    className="input"
                    value={name}
                    maxLength={40}
                    onChange={(event) => {
                      setName(event.target.value);
                      setError(null);
                    }}
                  />
                </div>
                <div>
                  <label htmlFor="onboarding-nickname" className="mb-1 block text-xs font-semibold">
                    Apodo <span className="font-normal text-muted-foreground">(opcional)</span>
                  </label>
                  <input
                    id="onboarding-nickname"
                    className="input"
                    value={nickname}
                    maxLength={40}
                    placeholder="Como te dicen en la mesa"
                    onChange={(event) => setNickname(event.target.value)}
                  />
                </div>
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-semibold">Color de avatar</p>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_COLORS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-label={`Color ${option}`}
                    onClick={() => setColor(option)}
                    className={cn(
                      'size-8 rounded-full transition-transform',
                      color === option && 'scale-110 outline outline-2 outline-offset-2 outline-accent',
                    )}
                    style={{ backgroundColor: option }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {error ? (
        <p role="alert" className="text-sm font-medium leading-snug text-danger">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        className="btn btn-primary h-12 w-full text-base"
        onClick={() => void submit()}
        disabled={!canSubmit}
      >
        {pending ? (
          <LoaderCircle size={18} strokeWidth={2.5} className="animate-spin" />
        ) : (
          <Check size={18} strokeWidth={2.5} />
        )}
        Vincular mi cuenta y entrar
      </button>
    </div>
  );
}
