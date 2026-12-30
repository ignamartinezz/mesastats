-- MesaStats — migración del sistema de Grupos de Juego.
--
-- Ejecutá ESTE bloque una sola vez en el editor SQL de Supabase (es
-- idempotente: re-ejecutarlo no rompe nada). Las tablas nuevas mantienen RLS
-- habilitado sin políticas públicas (todo pasa por el servidor con service
-- role) y los GRANT explícitos son OBLIGATORIOS: el editor SQL corre como
-- `postgres`, pero la app corre como `service_role` (sin GRANT → 403 en
-- toda la app).

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  icon text,
  accent_color text,
  description text,
  invite_code text not null,
  created_by_player_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  role text not null default 'member',      -- 'owner' | 'admin' | 'member'
  left_at timestamptz,                       -- soft-leave: preserva historial
  created_at timestamptz not null default now(),
  unique (group_id, player_id)
);

-- Partidas sueltas ↔ grupos: al borrar un grupo, las partidas quedan sueltas.
alter table public.matches
  add column if not exists group_id uuid references public.groups(id) on delete set null;

-- Retrofits (por si alguna tabla se creó a mano o con una versión vieja del
-- archivo: create table if not exists NO corrige tablas preexistentes).
alter table public.groups
  add column if not exists icon text,
  add column if not exists accent_color text,
  add column if not exists description text,
  add column if not exists created_by_player_id uuid references public.players(id) on delete set null,
  add column if not exists created_at timestamptz not null default now();
alter table public.group_members
  add column if not exists role text not null default 'member',
  add column if not exists left_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists groups_invite_code_key on public.groups (invite_code);
create index if not exists group_members_active_idx on public.group_members (group_id, player_id) where left_at is null;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

-- Sin esto, la app (service_role) recibe 403 en las tablas nuevas.
grant select, insert, update, delete on public.groups to service_role;
grant select, insert, update, delete on public.group_members to service_role;
