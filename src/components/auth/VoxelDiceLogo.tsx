'use client';

/**
 * VoxelDiceLogo — logo animado del login de MesaStats.
 * Un dado voxel (8 sub-cubos) que flota, se desarma mostrando el núcleo
 * luminoso y se rearma en loop. Al hacer click corré un ciclo extra único.
 * Todo es CSS 3D puro y determinista: nada de random ni fechas en render,
 * así la hidratación SSR no se desalinea nunca.
 */

import { useEffect, useRef, useState } from 'react';
import './voxel-dice-logo.css';

/** Duración del ciclo extra al hacer click (ms). Tiene que matchear el CSS. */
const BURST_DURATION_MS = 1900;

/** Los 8 octantes del dado, en orden determinista (índice = stagger). */
const OCTANTES = [
  { dx: -1, dy: -1, dz: -1 },
  { dx: 1, dy: -1, dz: -1 },
  { dx: -1, dy: 1, dz: -1 },
  { dx: 1, dy: 1, dz: -1 },
  { dx: -1, dy: -1, dz: 1 },
  { dx: 1, dy: -1, dz: 1 },
  { dx: -1, dy: 1, dz: 1 },
  { dx: 1, dy: 1, dz: 1 },
] as const;

/** Props serializables: solo className opcional (viene del server). */
interface VoxelDiceLogoProps {
  className?: string;
}

/**
 * Voxel individual: 6 caras CSS 3D reales posicionadas con variables CSS
 * derivadas del octante. Los pips van por clase según la cara.
 */
function Voxel({ dx, dy, dz, index }: { dx: number; dy: number; dz: number; index: number }) {
  const style = {
    '--tx': `${dx * 18}px`,
    '--ty': `${dy * 18}px`,
    '--tz': `${dz * 18}px`,
    '--ox': `${dx * 46}px`,
    '--oy': `${dy * 46}px`,
    '--oz': `${dz * 46}px`,
    '--rx': `${25 * dx}deg`,
    '--ry': `${25 * dy}deg`,
    '--rz': `${25 * dz}deg`,
    '--stagger': `${index * 32}ms`,
  } as React.CSSProperties;

  return (
    <div className="vdl-voxel" style={style}>
      <div className="vdl-face vdl-front" />
      <div className="vdl-face vdl-back" />
      <div className="vdl-face vdl-right" />
      <div className="vdl-face vdl-left" />
      <div className="vdl-face vdl-top" />
      <div className="vdl-face vdl-bottom" />
    </div>
  );
}

/**
 * Logo animado del login. Click (o Enter/Espacio con foco) dispara un
 * ciclo único de desarme/rearme; mientras corre, los clicks se ignoran.
 */
export default function VoxelDiceLogo({ className }: VoxelDiceLogoProps) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // Timer del ciclo extra: se limpia en unmount para no dejar colgados.
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => {
      busyRef.current = false;
      setBusy(false);
    }, BURST_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [busy]);

  const triggerBurst = () => {
    // Guard por ref: dos eventos en el mismo tick (click + teclado) no pasan.
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.repeat) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      triggerBurst();
    }
  };

  return (
    <div
      className={`vdl-frame ${className ?? ''}`.trim()}
      role="button"
      tabIndex={0}
      aria-label="Animar logo de MesaStats"
      aria-disabled={busy}
      onClick={triggerBurst}
      onKeyDown={handleKeyDown}
    >
      <div className={`vdl-scene${busy ? ' vdl-burst' : ''}`}>
        <div className="vdl-core-glow" />
        {OCTANTES.map((o, index) => (
          <Voxel key={`${o.dx}${o.dy}${o.dz}`} dx={o.dx} dy={o.dy} dz={o.dz} index={index} />
        ))}
      </div>
    </div>
  );
}
