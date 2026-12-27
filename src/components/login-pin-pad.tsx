'use client';

/** Teclado numérico de PIN: input oculto para el teclado físico + pad en pantalla. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Delete, LoaderCircle, LogIn } from 'lucide-react';

import { cn } from '../lib/utils.ts';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function LoginPinPad() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (value: string) => {
    if (pending) return;
    if (!/^\d{4,8}$/.test(value)) {
      setError('El PIN tiene entre 4 y 8 dígitos.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pin: value }),
      });
      if (response.ok) {
        router.replace('/');
        router.refresh();
        return;
      }
      const body: unknown = await response.json().catch(() => null);
      const message =
        typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
          ? body.error
          : 'No pudimos validar el PIN.';
      setError(message);
      setPin('');
    } catch {
      setError('No hay conexión con el servidor. Probá de nuevo.');
    } finally {
      setPending(false);
    }
  };

  // Siempre se muestran los 8 símbolos y se van llenando al tipear: así el
  // pad comunica la capacidad máxima y no delata el largo real del PIN.
  const slots = 8;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit(pin);
      }}
    >
      {/* El input real queda oculto: capta el teclado físico del celu. */}
      <input
        id="pin-input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        aria-label="PIN del grupo"
        value={pin}
        onChange={(event) => {
          setPin(event.target.value.replace(/\D+/g, '').slice(0, 8));
          setError(null);
        }}
        className="sr-only"
      />

      <label htmlFor="pin-input" className="flex min-h-14 cursor-pointer items-center justify-center gap-2.5">
        {Array.from({ length: slots }, (_, index) => (
          <span
            key={index}
            className={cn(
              'size-3.5 rounded-full transition-colors',
              index < pin.length ? 'bg-accent' : 'bg-muted-foreground/25',
            )}
          />
        ))}
      </label>

      {error ? (
        <p role="alert" className="mt-3 text-center text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-6 grid grid-cols-3 gap-2.5">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            className="card h-14 text-lg font-semibold transition-transform active:scale-95"
            onClick={() => {
              setPin((current) => (current + digit).slice(0, 8));
              setError(null);
            }}
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          aria-label="Borrar último dígito"
          className="card grid h-14 place-items-center text-muted-foreground transition-transform active:scale-95"
          onClick={() => setPin((current) => current.slice(0, -1))}
        >
          <Delete size={20} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          className="card h-14 text-lg font-semibold transition-transform active:scale-95"
          onClick={() => {
            setPin((current) => (current + '0').slice(0, 8));
            setError(null);
          }}
        >
          0
        </button>
        <button
          type="submit"
          disabled={pending || pin.length < 4}
          aria-label="Ingresar con el PIN ingresado"
          className="btn btn-primary h-14"
        >
          {pending ? (
            <LoaderCircle size={20} strokeWidth={2.5} className="animate-spin" />
          ) : (
            <LogIn size={20} strokeWidth={2.5} />
          )}
        </button>
      </div>
    </form>
  );
}
