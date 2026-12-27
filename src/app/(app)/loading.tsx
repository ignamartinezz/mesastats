/** Esqueleto de carga: feedback inmediato mientras viaja cada navegación. */
import { LoaderCircle } from 'lucide-react';

export default function Loading() {
  return (
    <div role="status" aria-label="Cargando" className="grid place-items-center py-24">
      <LoaderCircle size={28} strokeWidth={2.5} className="animate-spin text-muted-foreground" />
    </div>
  );
}
