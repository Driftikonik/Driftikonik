-- Minimaler Ersatz für die Supabase-Umgebung (nur für den lokalen SQL-Test)
create schema if not exists auth;
create schema if not exists extensions;
create table if not exists auth.users (id uuid primary key, created_at timestamptz default now());
alter table auth.users add column if not exists email text;
alter table auth.users add column if not exists is_anonymous boolean not null default true;
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
-- wie bei Supabase: alle Angaben des Anmelde-Tokens (u. a. is_anonymous)
create or replace function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant execute on function auth.jwt() to anon, authenticated;
-- Neue Supabase-Projekte geben neuen Tabellen KEINE Rechte mehr automatisch (Data-API nicht
-- freigegeben). Der Test bildet das nach, damit fehlende GRANTs in setup.sql auffallen (Bericht V-14).
-- Ältere Projekte (alle Rechte automatisch) prüft tools/sql-test.sh zusätzlich mit ALTE_DEFAULTS=1.
do $$ begin
  if current_setting('ps.alte_defaults', true) = '1' then
    execute 'alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated';
    execute 'alter default privileges in schema public grant usage, select on sequences to anon, authenticated';
  end if;
end $$;
