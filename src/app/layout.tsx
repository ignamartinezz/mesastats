import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';

import { ThemeProvider } from '../components/theme.tsx';
import { ToastProvider } from '../components/toast.tsx';
import { cn } from '../lib/utils.ts';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'MesaStats', template: '%s · MesaStats' },
  description: 'Registro de partidas de juegos de mesa y estadísticas del grupo.',
  applicationName: 'MesaStats',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b1016',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // className="dark": el modo oscuro es el default; el provider ajusta
    // según lo guardado (suppressHydrationWarning por ese ajuste post-mount).
    <html lang="es" className="dark" suppressHydrationWarning>
      <body className={cn('min-h-dvh font-sans', inter.variable)}>
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
