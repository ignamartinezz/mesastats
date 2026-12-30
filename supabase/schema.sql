-- MesaStats — esquema de referencia (idempotente).
--
-- Ejecutá este bloque SOLO si tu proyecto Supabase está vacío. Si las tablas
-- ya existen, cada `create table if not exists` es un no-op y no rompe nada.
-- La app usa exclusivamente la service role key desde el servidor: RLS queda
-- habilitado sin políticas públicas y aún así el backend puede leer/escribir.

create extension if not exists pgcrypto;

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  nickname text,
  avatar_color text,
  auth_user_id uuid,               -- vínculo con la cuenta de Supabase Auth
  avatar_url text,                 -- foto de perfil (Google), si la dio
  linked_email text,                -- email con el que se vinculó
  role text default 'member',      -- 'member' | 'admin'
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  icon text,
  accent_color text,
  scoring_mode text not null check (scoring_mode in ('highest_wins', 'lowest_wins', 'winner_only')),
  config jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  played_at timestamptz not null default now(),
  notes text,
  metadata jsonb,                  -- campos específicos: expansión 5-6, mapa, generaciones…
  board_image_url text,            -- Fase 2: foto del tablero
  ai_analysis jsonb,               -- Fase 2: análisis por IA
  recorded_by_player_id uuid references public.players (id),
  created_at timestamptz not null default now()
);
create index if not exists matches_played_at_idx on public.matches (played_at desc);

create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  player_id uuid not null references public.players (id),
  score numeric,
  rank int,
  is_winner boolean not null default false,
  metadata jsonb,                  -- campos por jugador: color, corporación, ruta más larga…
  created_at timestamptz not null default now(),
  unique (match_id, player_id)
);
create index if not exists match_results_match_idx on public.match_results (match_id);

-- RLS habilitado sin políticas públicas: nada para el navegador; todo por
-- el backend (service role), que no está sujeto a RLS.
alter table public.players enable row level security;
alter table public.games enable row level security;
alter table public.matches enable row level security;
alter table public.match_results enable row level security;

-- Privilegios de service_role (la clave del backend): en algunos proyectos,
-- las tablas creadas desde el editor SQL NO le conceden permisos solas y la
-- API responde 403 «permission denied for table …» aunque el editor SQL
-- (que corre como postgres) funcione perfecto. Bloque idempotente:
grant select, insert, update, delete on all tables in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

-- Juegos precargados (no duplica si ya existen por slug).
insert into public.games (slug, name, icon, accent_color, scoring_mode)
select *
from (
  values
    ('catan', 'Catán', '🏝️', '#f59e0b', 'highest_wins'),
    ('terraforming-mars', 'Terraforming Mars', '🔴', '#ef4444', 'highest_wins'),
    ('splendor', 'Splendor', '💎', '#8b5cf6', 'highest_wins'),
    ('la-campana', 'La Campana', '🔔', '#14b8a6', 'winner_only'),
    ('dune-imperium', 'Dune: Imperium', '🏜️', '#d97706', 'highest_wins')
) as seed (slug, name, icon, accent_color, scoring_mode)
where not exists (select 1 from public.games g where g.slug = seed.slug);
