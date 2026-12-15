-- Präsidenten-Simulator Datenbank · Teil 1 von 3
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 3.
-- Automatisch aus supabase/setup.sql erzeugt (tools/split-setup.mjs). Nicht von Hand ändern.

-- =====================================================================
--  Präsidenten-Simulator · Supabase-Einrichtung (Online-Mehrspieler)
--  Spieleentwickler: Niyadim
--
--  So geht's:
--   1. Neues Projekt auf supabase.com anlegen.
--   2. Authentication → Sign In / Providers → „Anonymous sign-ins“ aktivieren
--      (Spieler brauchen kein Konto) und „Email“ eingeschaltet lassen.
--   3. Authentication → Users → „Add user“: das ADMIN-KONTO anlegen
--      (eigene E-Mail + starkes Passwort, „Auto Confirm User“ anhaken).
--   4. Unten bei „ADMIN-KONTO“ genau diese E-Mail eintragen.
--   5. Dieses Skript komplett im SQL-Editor ausführen (mehrfach ausführbar).
--   6. Project Settings → API: „Project URL“ und „anon public key“ in
--      dist/pwa/config.js eintragen (oder im Spiel: Handy → App „Online“).
--   7. Admin-Seite: <deine Spieladresse>/admin.html – mit dem Admin-Konto anmelden.
--
--  Sicherheit (Version 1.8.7): Adminrechte gibt es NUR für das hier
--  eingetragene Konto – nie für anonyme Spieler und nicht mehr über ein
--  Passwort im Spiel (das stand im Spielcode und war damit öffentlich).
--  Gespeichert werden nur Spieldaten: Spielname, Rang, Geld, Ort in der
--  Spielwelt, Spielaktionen. Keine Passwörter (die verwaltet Supabase Auth
--  verschlüsselt), keine IP-Adressen, keine Gerätedaten, kein GPS.
--
--  Inhalt: Cloud-Spielstände, Spielerstatistik mit Anti-Cheat-Trigger,
--  globale Wahlen, Adminrechte, Admin-Ereignisse (Freeze, Kick, Bann,
--  Belohnungen, Breaking News, Wetter, Wartung), Verwarnungen, Bans,
--  Klipp-Beiträge und Trends, Support-Tickets mit Live-Chat,
--  Live-Status für die Admin-Seite, Aktionsprotokoll, Meldungen,
--  Testkonten (Zuschauer-Modus).
--  Echtzeit-Positionen zwischen Spielern laufen über Realtime-Channels
--  (Presence/Broadcast) und brauchen keine Tabelle.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Adminrechte
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- Alte Passwort-Anmeldung (bis 1.8.6) entfernen: das Passwort stand im Spielcode
drop function if exists public.claim_admin(text);
drop table if exists public.admin_secret;
drop table if exists public.admin_attempts;

-- Admin = eingetragenes, NICHT anonymes Konto (anonyme Spieler können nie Admin sein)
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  -- Doppelt geprüft: Eintrag in „admins“ UND ein echtes (nicht anonymes) Konto laut Anmeldedienst und Token
  select exists (select 1 from public.admins a join auth.users u on u.id = a.user_id
                  where a.user_id = auth.uid() and coalesce(u.is_anonymous, false) = false)
     and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false;
$$;

-- ADMIN-KONTO: E-Mail von Niyadims Admin-Konto eintragen (Schritt 3 oben), dann Skript ausführen.
-- Andere Einträge werden dabei entfernt – es gibt genau ein Admin-Konto.
do $$
declare admin_email text := '';  -- z. B. 'name@example.com'
begin
  if admin_email <> '' then
    if not exists (select 1 from auth.users where lower(email) = lower(admin_email)) then
      raise notice 'Admin-Konto % gibt es noch nicht (Authentication → Users → Add user).', admin_email;
    else
      delete from public.admins where user_id not in (select id from auth.users where lower(email) = lower(admin_email));
      insert into public.admins (user_id) select id from auth.users where lower(email) = lower(admin_email) on conflict do nothing;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Cloud-Spielstände
-- ---------------------------------------------------------------------
create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  version int not null default 3,
  updated_at timestamptz not null default now(),
  constraint saves_size check (octet_length(data::text) < 3000000)
);

-- ---------------------------------------------------------------------
-- Spielerstatistik + Anti-Cheat
-- ---------------------------------------------------------------------
create table if not exists public.player_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default 'Gast',
  rank int not null default 0 check (rank between 0 and 9),
  money bigint not null default 0,
  followers bigint not null default 0,
  updated_at timestamptz not null default now()
);
-- Version 1.5: Lebensspanne, Beruf, Erfolge, Führerscheine, Fahndung (Bestenlisten)
alter table public.player_stats add column if not exists age int not null default 30;
alter table public.player_stats add column if not exists job text;
alter table public.player_stats add column if not exists trophies int not null default 0;
alter table public.player_stats add column if not exists licenses text;
alter table public.player_stats add column if not exists wanted int not null default 0;
do $$ begin
  alter table public.player_stats add constraint player_stats_age_chk check (age between 0 and 150);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.player_stats add constraint player_stats_wanted_chk check (wanted between 0 and 5);
exception when duplicate_object then null; end $$;
create table if not exists public.suspicions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text,
  kind text not null,
  delta bigint not null,
  seconds int not null,
  created_at timestamptz not null default now()
);
-- Unnatürliche Sprünge (Geld oder Follower in kurzer Zeit) werden markiert
create or replace function public.check_stats() returns trigger
  language plpgsql security definer set search_path = public as $$
declare secs int;
begin
  if tg_op = 'UPDATE' then
    secs := greatest(1, extract(epoch from (now() - old.updated_at))::int);
    if new.money - old.money > 250000 and secs < 600 then
      insert into suspicions (user_id, name, kind, delta, seconds) values (new.user_id, new.name, 'geld', new.money - old.money, secs);
    end if;
    if new.followers - old.followers > 50000 and secs < 600 then
      insert into suspicions (user_id, name, kind, delta, seconds) values (new.user_id, new.name, 'follower', new.followers - old.followers, secs);
    end if;
    if new.rank - old.rank > 2 then
      insert into suspicions (user_id, name, kind, delta, seconds) values (new.user_id, new.name, 'rang', new.rank - old.rank, secs);
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_check_stats on public.player_stats;
create trigger trg_check_stats before insert or update on public.player_stats for each row execute function public.check_stats();

-- ---------------------------------------------------------------------
-- Server-Zustand (eine Zeile): Wartung, Breaking News, Wetter, Ereignis
-- ---------------------------------------------------------------------
create table if not exists public.server_state (
  id int primary key default 1 check (id = 1),
  maintenance boolean not null default false,
  maintenance_at timestamptz,
  maintenance_msg text,
  news text,
  news_at timestamptz,
  weather text check (weather in ('klar','wolken','regen','gewitter','schnee','nebel')),
  event text check (event in ('stadtfest','krise','demo','stromausfall')),
  updated_at timestamptz not null default now()
);
insert into public.server_state (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Admin-Ereignisse (Freeze, Kick, Bann, Belohnung, Verwarnung, Trends …)
-- target: user-id als Text oder 'all'
-- ---------------------------------------------------------------------
create table if not exists public.admin_events (
  id bigint generated always as identity primary key,
  type text not null,
  target text not null default 'all',
  payload jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists admin_events_created on public.admin_events (created_at desc);
alter table public.admin_events drop constraint if exists admin_events_type_check;
alter table public.admin_events add constraint admin_events_type_check check (type in ('news','freeze','unfreeze','kick','ban','reward','warn','weather','event','maintenance','klipp_delete','trend','teleport','testmode'));

create table if not exists public.bans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text,
  until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.warnings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now()
);

-- gesperrt? (für Schreibrechte von Spielern)
create or replace function public.is_banned(p_user uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bans where user_id = p_user and (until is null or until > now()));
$$;


-- ---------------------------------------------------------------------
-- Klipp: Beiträge und Trends (Zensur und Trendsteuerung durch Admins)
-- ---------------------------------------------------------------------
create table if not exists public.klipp_posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text,
  title text not null check (char_length(title) <= 120),
  hashtags text[] not null default '{}',
  views bigint not null default 0,
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.trends (
  id bigint generated always as identity primary key,
  hashtag text not null check (hashtag ~ '^#[[:alnum:]_äöüÄÖÜß]{2,30}$'),
  until timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Support-Tickets mit Live-Chat
-- ---------------------------------------------------------------------
create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject text not null check (char_length(subject) between 1 and 120),
  status text not null default 'offen' check (status in ('offen','beantwortet','geschlossen')),
  created_at timestamptz not null default now()
);
create table if not exists public.ticket_messages (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.tickets (id) on delete cascade,
  sender uuid not null default auth.uid(),
  is_admin boolean not null default false,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
