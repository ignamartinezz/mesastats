# 🎲 MesaStats

Registro de partidas de juegos de mesa del grupo, con estadísticas globales y por juego. **Mobile-first**: pensado para cargar la mesa desde el celular apenas termina la partida (barra inferior fija, alta en 4 pasos) y cómodo en escritorio (sidebar).

## Stack

- **Next.js 16** (App Router) + TypeScript estricto
- **Tailwind CSS 4** + lucide-react (íconos) + Recharts (gráficos responsivos)
- **Supabase (PostgreSQL)**, accedido **solo desde el servidor** con la service role key
- **Zod** validando todos los inputs (formularios, Server Actions y Route Handlers)
- **Sesión Fase 1**: PIN compartido → cookie firmada HMAC-SHA256 (HttpOnly, SameSite=Lax, 30 días)
- Modo oscuro por defecto con toggle a claro; interfaz en español (Argentina)

## Setup local

1. `npm install`
2. Creá `.env.local` a partir de `.env.example` y completá:
   - `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (Settings → API en Supabase)
   - `APP_ACCESS_PIN` (4 a 8 dígitos, el del grupo)
   - `SESSION_SECRET` (generá uno con `openssl rand -hex 32`)
3. Si el proyecto Supabase está vacío, ejecutá `supabase/schema.sql` en el editor SQL: crea las tablas de forma idempotente y precarga Catán, Terraforming Mars, Splendor y La Campana. Si las tablas ya existen, no las toca.
4. `npm run dev` → http://localhost:3000 (te va a pedir el PIN)

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Desarrollo |
| `npm run build` | Build de producción (no necesita `.env.local`) |
| `npm run start` | Sirve el build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Tests unitarios (`node --test`) de stats, juegos y sesión |
| `npm run verify` | Auditoría de seguridad (token, zod, metadata, secretos en cliente) |

## Deploy en Vercel

1. Subí el repo a GitHub e importalo en Vercel (preset Next.js; no hace falta config extra).
2. Cargá las 4 variables de entorno en *Project Settings → Environment Variables* (igual que `.env.local`). La `SUPABASE_SERVICE_ROLE_KEY` es sensible: **nunca** con prefijo `NEXT_PUBLIC_`.
3. Deploy. El middleware corre en edge; las cookies son `Secure` automáticamente en producción.

## Seguridad

- Toda la data pasa por Server Actions / Route Handlers del servidor: RLS puede quedar sin políticas públicas.
- La cookie de sesión es HttpOnly y está firmada (HMAC-SHA256); el middleware verifica la firma en cada request y las páginas vuelven a exigir sesión server-side.
- El login con PIN tiene rate limit (8 intentos / 10 minutos por IP) y comparación timing-safe.
- `npm run verify` audita que ningún componente `'use client'` contenga secretos ni imports de los módulos de servidor.

## Cómo se calcula el ranking

**Puntos ponderados por tamaño de mesa**: en una partida de *N* jugadores, la posición *p* suma `100 × (N − p) / (N − 1)`. El 1.° siempre suma 100 y el último 0; el resto se interpola según el tamaño de la mesa (ganar una mesa de 6 pesa más que dominar un 1v1). Los empates comparten posición y puntaje. La fórmula también está documentada en un tooltip de la tabla de posiciones.

## Preparado para lo que viene

- **Fase 2 — foto del tablero (IA)**: `matches.board_image_url` y `ai_analysis` ya existen en el esquema, y el formulario de Catán muestra el badge «Próximamente».
- **Cuentas individuales**: toda la sesión vive aislada en `src/lib/auth.ts` + `src/lib/session.ts`, y los jugadores ya muestran si están vinculados a una cuenta (`auth_user_id`) o son «Perfil local · sin cuenta». Migrar a Supabase Auth no toca el resto de la app.
