'use client';

/** Toasts livianos: provider en el layout raíz, uso con useToast(). */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Check, Info, TriangleAlert, X } from 'lucide-react';

import { cn } from '../lib/utils.ts';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
}

interface ToastApi {
  showToast: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastApi>({ showToast: () => {} });
let nextId = 1;

const VARIANT_STYLES: Record<ToastVariant, string> = {
  success: 'border-success/40',
  error: 'border-danger/40',
  info: 'border-border',
};

const VARIANT_ICONS: Record<ToastVariant, ReactNode> = {
  success: <Check size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-success" />,
  error: <TriangleAlert size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-danger" />,
  info: <Info size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-accent" />,
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: ToastInput) => {
      const id = nextId;
      nextId += 1;
      const item: ToastItem = {
        id,
        title: toast.title,
        description: toast.description,
        variant: toast.variant ?? 'info',
      };
      setToasts((current) => [...current.slice(-2), item]);
      setTimeout(() => {
        setToasts((current) => current.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:pr-6"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={cn(
              'card pointer-events-auto flex w-full max-w-sm items-start gap-2.5 p-3.5 shadow-md',
              VARIANT_STYLES[toast.variant],
            )}
          >
            {VARIANT_ICONS[toast.variant]}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 break-words text-xs leading-snug text-muted-foreground">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Cerrar aviso"
              className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X size={14} strokeWidth={2.5} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
