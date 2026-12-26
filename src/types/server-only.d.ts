// El paquete `server-only` no publica tipos y `import 'server-only'` falla
// tsc --noEmit con TS2882. La protección real (romper el build si un
// componente cliente lo importa) la resuelve el bundler de Next.
declare module 'server-only';
