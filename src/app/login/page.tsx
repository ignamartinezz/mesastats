import type { Metadata } from 'next';

import { LoginPinPad } from '../../components/login-pin-pad.tsx';
import { SiteFooter, SiteHeader } from '../../components/site-attribution.tsx';

export const metadata: Metadata = { title: 'Ingresar' };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-xs">
        <SiteHeader />
        <div className="mb-8 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-accent text-3xl">🎲</span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">MesaStats</h1>
          <p className="mt-1 text-sm text-muted-foreground">Ingresá el PIN del grupo para ver y cargar partidas.</p>
        </div>
        <LoginPinPad />
        <p className="mt-8 text-center text-xs leading-relaxed text-muted-foreground">
          Fase 1: acceso compartido con PIN.
          <br />
          Después, cada jugador va a poder vincular su cuenta.
        </p>
        <SiteFooter />
      </div>
    </main>
  );
}
