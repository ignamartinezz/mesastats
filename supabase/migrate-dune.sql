-- Dune: Imperium (slug 'dune-imperium') — seeder idempotente del juego.
-- Correr una vez en el editor SQL de Supabase (o volver a correr: es seguro).
-- La UI dedicada (desempates, líderes, alianzas) es código: este archivo solo
-- agrega el juego al catálogo con modo de puntuación "gana el puntaje más alto".

insert into public.games (slug, name, icon, accent_color, scoring_mode, config)
select
  'dune-imperium',
  'Dune: Imperium',
  '🏜️',
  '#d97706',
  'highest_wins',
  '{}'::jsonb
where not exists (select 1 from public.games where slug = 'dune-imperium');
