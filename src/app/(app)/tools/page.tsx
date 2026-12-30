import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Wrench } from 'lucide-react';

import { Card, PageHeader } from '@/components/ui.tsx';

export const metadata: Metadata = { title: 'Herramientas' };

export default function ToolsPage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Herramientas" subtitle="Para acompañar las mesas en vivo." />

      <Link
        href="/tools/terraforming-mars"
        className="card block p-4 transition-colors hover:border-accent/50"
      >
        <div className="flex items-start gap-3.5">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-red-500/15 text-2xl">
            🔴
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold leading-tight">Tablero de Terraforming Mars</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Stock, producción y VT a un toque por recurso, pensado para el celular en horizontal.
              Paso de generación con vista previa, deshacer, varios tableros en el mismo celu y
              pantalla siempre encendida. Guarda solo aunque recargues la página, y al terminar
              cargás la partida ya precargada.
            </p>
            <span className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
              Abrir tablero <ArrowRight size={14} strokeWidth={2.5} />
            </span>
          </div>
        </div>
      </Link>

      <Card>
        <p className="text-sm leading-relaxed text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
            <Wrench size={14} strokeWidth={2.5} /> En construcción
          </span>
          <br />
          Con el tiempo se suman más herramientas para las mesas del grupo: calculadoras,
          contadores y lo que vaya haciendo falta.
        </p>
      </Card>
    </div>
  );
}
