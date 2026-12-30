-- MesaStats — migración al login individual (Supabase Auth + Google OAuth).
--
-- Ejecutá ESTE bloque una sola vez en el editor SQL de Supabase si las tablas
-- ya existían (es idempotente: re-ejecutarlo no rompe nada).
--
-- La configuración de Google OAuth NO requiere SQL: se hace en el dashboard
-- (Authentication → Providers → Google) con el Client ID/Secret de Google
-- Cloud, y en Google Cloud → Credentials se agrega
-- https://<tuproyecto>.supabase.co/auth/v1/callback como redirect URI.

alter table public.players add column if not exists avatar_url text;
alter table public.players add column if not exists linked_email text;
