'use client';

/**
 * Hook cliente del Tablero de Terraforming Mars. Encapsula estado, acciones,
 * undo en memoria, persistencia en localStorage y Wake Lock. Cero fetch/red:
 * toda la lógica vive en src/lib/terraforming-mars.ts.
 *
 * Regla crítica react-hooks v7: nunca setState directo en el cuerpo de un
 * efecto. La inicialización post-mount (localStorage, detección de Wake Lock)
 * va dentro de un setTimeout(…, 0) con cleanup.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  TM_STORAGE_KEY,
  type TMAction,
  type TMGameState,
  type TMPlayerBoard,
  type UseTerraformingMarsReturn,
} from '../types/terraforming-mars.ts';
import {
  applyTMAction,
  createInitialState,
  deserializeTMState,
  popUndoState,
  pushUndoState,
  serializeTMState,
} from '../lib/terraforming-mars.ts';

/** TS puede no conocer WakeLockSentinel según la versión de lib.dom. */
interface TMWakeLockSentinel {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

type TMNavigator = Navigator & {
  wakeLock?: { request: (type: 'screen') => Promise<TMWakeLockSentinel> };
};

export function useTerraformingMars(): UseTerraformingMarsReturn {
  /* Determinista: SSR y primer pintado del cliente son idénticos. */
  const [state, setState] = useState<TMGameState>(() => createInitialState());
  const [isHydrated, setIsHydrated] = useState(false);
  const [undoStack, setUndoStack] = useState<TMGameState[]>([]);
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const wakeLockRef = useRef<TMWakeLockSentinel | null>(null);
  /** Guarda la intención del usuario para re-adquirir al volver a 'visible'. */
  const wakeLockIntentRef = useRef(false);

  /* ── hidratación: leer localStorage recién post-mount ── */
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const restored = deserializeTMState(window.localStorage.getItem(TM_STORAGE_KEY));
        if (restored) {
          setState(restored);
          setUndoStack([]);
        }
      } catch {
        /* localStorage bloqueado: arrancamos con el estado inicial. */
      }
      setIsHydrated(true);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  /* ── persistencia: DOM puro, solo cuando ya hidratamos ── */
  useEffect(() => {
    if (!isHydrated) return;
    try {
      const snapshot = serializeTMState({
        ...state,
        savedAt: new Date().toISOString(),
      });
      window.localStorage.setItem(TM_STORAGE_KEY, snapshot);
    } catch {
      /* Cuota llena o storage bloqueado: la partida sigue en memoria. */
    }
  }, [isHydrated, state]);

  /* ── acciones (closure del render; nada de updaters con efectos) ── */
  const dispatch = useCallback(
    (action: TMAction) => {
      const next = applyTMAction(state, action);
      if (next !== state) {
        setUndoStack(pushUndoState(undoStack, state));
        setState(next);
      }
    },
    [state, undoStack],
  );

  const undo = useCallback(() => {
    const { stack, state: previous } = popUndoState(undoStack);
    if (previous) {
      setUndoStack(stack);
      setState(previous);
    }
  }, [undoStack]);

  /* ── Wake Lock ── */
  const requestWakeLock = useCallback(async () => {
    try {
      const sentinel = await (navigator as TMNavigator).wakeLock?.request('screen');
      if (!sentinel) return;
      wakeLockRef.current = sentinel;
      sentinel.addEventListener('release', () => {
        wakeLockRef.current = null;
        setWakeLockActive(false);
      });
      setWakeLockActive(true);
    } catch {
      /* Sin soporte, permiso negado o pestaña oculta: no-op silencioso. */
    }
  }, []);

  const toggleWakeLock = useCallback(() => {
    if (wakeLockActive) {
      wakeLockIntentRef.current = false;
      void wakeLockRef.current?.release();
      return;
    }
    if (!wakeLockSupported) return;
    wakeLockIntentRef.current = true;
    void requestWakeLock();
  }, [wakeLockActive, wakeLockSupported, requestWakeLock]);

  /* Soporte detectado post-mount (evita mismatch SSR). */
  useEffect(() => {
    const timer = setTimeout(() => {
      setWakeLockSupported(
        typeof navigator !== 'undefined' && 'wakeLock' in navigator,
      );
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  /* Re-adquisición al volver a la pestaña si el usuario lo había activado. */
  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        wakeLockIntentRef.current &&
        wakeLockSupported &&
        !wakeLockRef.current
      ) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [wakeLockSupported, requestWakeLock]);

  const activePlayer: TMPlayerBoard = useMemo(() => {
    return (
      state.players.find((player) => player.id === state.activePlayerId) ??
      (state.players[0] as TMPlayerBoard)
    );
  }, [state.players, state.activePlayerId]);

  return {
    isHydrated,
    state,
    activePlayer,
    canUndo: undoStack.length > 0,
    undo,
    dispatch,
    wakeLockSupported,
    wakeLockActive,
    toggleWakeLock,
  };
}
