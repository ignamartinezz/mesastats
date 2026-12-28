/**
 * Atribución de autoría: encabezado con autor y año de producción, pie con el
 * link público a GitHub. En el área logueada se renderizan dentro de AppShell;
 * en login, desde la propia página.
 */

const AUTHOR = 'Ignacio Martinez';
const PRODUCTION_YEAR = '2026';
const GITHUB_URL = 'https://github.com/ignamartinezz';

export function SiteHeader() {
  return (
    <header className="pb-3 text-center text-xs font-medium text-muted-foreground">
      Aplicación hecha por {AUTHOR} · Año de producción: {PRODUCTION_YEAR}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="pt-6 text-center text-xs">
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="text-muted-foreground underline decoration-dotted underline-offset-4 transition-colors hover:text-foreground"
      >
        github.com/ignamartinezz
      </a>
    </footer>
  );
}
