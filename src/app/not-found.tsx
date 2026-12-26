import Link from 'next/link';
import { SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="card max-w-md p-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
          <SearchX size={26} strokeWidth={2.5} />
        </span>
        <h1 className="mt-4 text-lg font-bold">No encontramos esta página</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Puede que la partida o el jugador no exista, o que se haya borrado.
        </p>
        <Link href="/" className="btn btn-primary mt-5">
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
