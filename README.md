# 🎲 MesaStats

Registro de partidas de juegos de mesa del grupo, con estadísticas globales y por juego. **Mobile-first**: pensado para cargar la mesa desde el celular apenas termina la partida (barra inferior fija, alta en 4 pasos) y cómodo en escritorio (sidebar).

## Stack

- **Next.js 16** (App Router) + TypeScript estricto
- **Tailwind CSS 4** + lucide-react (íconos) + Recharts (gráficos responsivos)
- **Supabase (PostgreSQL)**, accedido **solo desde el servidor** con la service role key
- **Zod** validando todos los inputs (formularios, Server Actions y Route Handlers)
- **Login individual**: Google OAuth (PKCE) vía Supabase Auth + fallback email/contraseña, con onboarding por código de invitación y RBAC (admin / miembro); los perfiles locales sin cuenta siguen funcionando igual
- **Grupos de Juego**: una mesa por grupo de amigos con código/link de invitación, historial y estadísticas aisladas por alcance (sin perder las globales ni las partidas sueltas), jugadores locales invitados, «Juega en:» en cada perfil y roles owner/admin/member con protección del último owner
- **Dune: Imperium**: desempate oficial (PV → Especia → Solari → Agua → Tropas) en vivo y al guardar, edición/expansiones/rondas, catálogo de 23 líderes con autocompletado, colores únicos por mesa, alianzas y Maestro de Espadas/Alto Consejo, y panel de stats propio (top líderes, alianzas ganadoras, winrate por color) en Global, por Grupo y Partidas sueltas
- Modo oscuro por defecto con toggle a claro; interfaz en español (Argentina)

## Setup local

1. `npm install`
2. Creá `.env.local` a partir de `.env.example` y completá:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Settings → API en Supabase)
   - `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (solo servidor, nunca al navegador)
   - `GROUP_INVITE_CODE` (el código del grupo para vincular perfiles)
   - `ADMIN_EMAIL` (tu email: omite el código y entra como admin)
3. Si las tablas ya existían, ejecutá en orden y una sola vez: `supabase/migrate-oauth.sql` (agrega `avatar_url`/`linked_email` a `players`) y `supabase/migrate-groups.sql` (tablas de Grupos de Juego + `matches.group_id`, con los `GRANT` a `service_role`). Si el proyecto está vacío, ejecutá `supabase/schema.sql` y las dos migraciones.
4. **Google OAuth**: en Supabase → Authentication → Providers → Google, habilitá el provider con el Client ID/Secret de Google Cloud (Credentials → OAuth Client, con redirect URI `https://<tuproyecto>.supabase.co/auth/v1/callback`).
5. `npm run dev` → http://localhost:3000 (entrás con Google; la primera vez pedís el código del grupo o creás tu perfil)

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
- La sesión la maneja Supabase Auth con cookies httpOnly; el middleware refresca los tokens y redirige a `/login` (conservando `?next=` sanitizado), y las páginas vuelven a exigir sesión server-side.
- El login es individual (Google OAuth con PKCE o email/contraseña) y **la sesión siempre se valida en el servidor con `supabase.auth.getUser()`** (nunca `getSession()`).
- El onboarding exige `GROUP_INVITE_CODE` (comparación en tiempo constante, rate limit de 5 intentos / 15 min) para reclamar un perfil local existente o crear uno nuevo; el email de `ADMIN_EMAIL` omite el código y entra como admin.
- RBAC: los miembros registran/editan sus partidas y crean perfiles locales; solo los admins eliminan partidas, editan las ajenas, gestionan juegos, archivan jugadores, desvinculan cuentas y cambian roles. El último admin activo no se puede degradar ni desvincular.
- Los redirects post-login se sanitizan (solo rutas internas relativas) y todos los secretos viven solo en el servidor: el cliente de navegador usa exclusivamente las claves públicas `NEXT_PUBLIC_*`.
- `npm run verify` audita que ningún componente `'use client'` contenga secretos ni imports de los módulos de servidor.

## Cómo se calcula el ranking

**Puntos ponderados por tamaño de mesa**: en una partida de *N* jugadores, la posición *p* suma `100 × (N − p) / (N − 1)`. El 1.° siempre suma 100 y el último 0; el resto se interpola según el tamaño de la mesa (ganar una mesa de 6 pesa más que dominar un 1v1). Los empates comparten posición y puntaje. La fórmula también está documentada en un tooltip de la tabla de posiciones.

## Preparado para lo que viene

- **Fase 2 — foto del tablero (IA)**: `matches.board_image_url` y `ai_analysis` ya existen en el esquema, y el formulario de Catán muestra el badge «Próximamente».
- **Cuentas individuales**: la sesión vive aislada en `src/lib/auth.ts` sobre los clientes de `@supabase/ssr` (`src/lib/supabase/{server,client}.ts`), y cada jugador muestra si está vinculado a una cuenta (`auth_user_id`) o es «Perfil local · sin cuenta»; cualquiera de esos perfiles puede reclamarse después desde `/onboarding`.
