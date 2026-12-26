/**
 * PostgREST «de mentira» para smoke tests locales: responde `[]` a todo.
 *
 * Uso: node scripts/mock-postgrest.mjs  (escucha en :4560)
 * Después levantá la app con SUPABASE_URL=http://localhost:4560 y las páginas
 * renderizan con estados vacíos, sin proyecto Supabase real.
 */
import { createServer } from 'node:http';

const port = Number(process.env.MOCK_PORT ?? 4560);

createServer((req, res) => {
  res.writeHead(200, {
    'content-type': 'application/json',
    'content-range': '*/0',
  });
  res.end('[]');
}).listen(port, () => {
  console.log(`mock-postgrest escuchando en http://localhost:${port}`);
});
