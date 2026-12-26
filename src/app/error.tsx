'use client';

import { useEffect } from 'react';
import { TriangleAlert } from 'lucide-react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[mesastats]', error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="card max-w-md p-6 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-warning/15 text-warning">
          <TriangleAlert size={26} strokeWidth={2.5} />
        </span>
        <h1 className="mt-4 text-lg font-bold">Algo no salió como esperábamos</h1>
        <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">
          {error.message || 'Se rompió algo al cargar esta página. Probá de nuevo.'}
        </p>
        <button type="button" className="btn btn-primary mt-5" onClick={reset}>
          Reintentar
        </button>
      </div>
    </main>
  );
}
