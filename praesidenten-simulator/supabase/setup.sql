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

-- ---------------------------------------------------------------------
-- Globale Wahlen (für alle Spieler gleichzeitig)
-- ---------------------------------------------------------------------
create table if not exists public.elections (
  id uuid primary key default gen_random_uuid(),
  office text not null check (office in ('buergermeister','bundestag','kanzler','praesident')),
  title text not null,
  status text not null default 'open' check (status in ('open','closed')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  winner_user uuid,
  winner_name text
);
create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  election_id uuid not null references public.elections (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  party text,
  votes int not null default 0,
  unique (election_id, user_id)
);
create table if not exists public.votes (
  election_id uuid not null references public.elections (id) on delete cascade,
  voter uuid not null references auth.users (id) on delete cascade,
  candidate_id uuid not null references public.candidates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (election_id, voter)
);

create or replace function public.run_for_office(p_election uuid, p_name text, p_party text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  if not exists (select 1 from elections where id = p_election and status = 'open' and ends_at > now()) then
    raise exception 'Die Wahl ist nicht offen';
  end if;
  insert into candidates (election_id, user_id, name, party) values (p_election, auth.uid(), left(p_name, 40), left(p_party, 10))
    on conflict (election_id, user_id) do update set name = excluded.name, party = excluded.party;
end $$;

-- Eine Stimme pro Spieler und Wahl; Stimmenzahl wird serverseitig hochgezählt
create or replace function public.cast_vote(p_candidate uuid) returns void
  language plpgsql security definer set search_path = public as $$
declare e uuid;
begin
  if auth.uid() is null then raise exception 'Nicht angemeldet'; end if;
  select c.election_id into e from candidates c join elections el on el.id = c.election_id
    where c.id = p_candidate and el.status = 'open' and el.ends_at > now();
  if e is null then raise exception 'Wahl geschlossen oder Kandidat unbekannt'; end if;
  insert into votes (election_id, voter, candidate_id) values (e, auth.uid(), p_candidate);
  update candidates set votes = votes + 1 where id = p_candidate;
exception when unique_violation then
  raise exception 'Du hast bei dieser Wahl schon abgestimmt';
end $$;

create or replace function public.open_election(p_office text, p_title text, p_hours int) returns uuid
  language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  if not public.is_admin() then raise exception 'Nur für Admins'; end if;
  insert into elections (office, title, ends_at) values (p_office, left(p_title, 80), now() + make_interval(hours => greatest(1, least(p_hours, 336))))
    returning id into nid;
  return nid;
end $$;

-- Abgelaufene Wahlen schließen und Sieger eintragen (auch per pg_cron aufrufbar)
create or replace function public.close_elections() returns int
  language plpgsql security definer set search_path = public as $$
declare r record; n int := 0;
begin
  for r in select id from elections where status = 'open' and ends_at <= now() loop
    update elections el set status = 'closed',
      winner_user = w.user_id, winner_name = w.name
      from (select user_id, name from candidates where election_id = r.id order by votes desc, name limit 1) w
      where el.id = r.id;
    update elections set status = 'closed' where id = r.id and status = 'open';
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Admin-Seite (ab 1.8.7): Live-Status, Aktionsprotokoll, Meldungen, Testkonten
-- Nur Spieldaten. Lesen darf jeweils nur der Spieler selbst und das Admin-Konto.
-- ---------------------------------------------------------------------
create table if not exists public.live_status (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default 'Gast' check (char_length(name) <= 40),
  rank int not null default 0 check (rank between 0 and 9),
  money bigint not null default 0,
  ort text check (char_length(ort) <= 40),           -- Ort in der Spielwelt (z. B. 'sparkasse' oder 'stadt')
  x real check (x between -400 and 400),             -- Position in der Spielwelt (Meter) – nur bei Testkonten
  z real check (z between -400 and 400),
  tag int check (tag between 0 and 1000000),
  uhr real check (uhr between 0 and 48),
  aktion text check (char_length(aktion) <= 80),
  version text check (char_length(version) <= 16),
  test_mode boolean not null default false,          -- vom Server gesetzt, nicht vom Spiel
  updated_at timestamptz not null default now()
);
create table if not exists public.action_log (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  aktion text not null check (char_length(aktion) between 1 and 80),
  detail text check (char_length(detail) <= 160),
  ort text check (char_length(ort) <= 40),
  tag int,
  uhr real,
  created_at timestamptz not null default now()
);
create index if not exists action_log_user on public.action_log (user_id, id desc);
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('cheat','beleidigung','spam','fehler','sonstiges')),
  body text not null check (char_length(body) between 3 and 500),
  status text not null default 'offen' check (status in ('offen','in_arbeit','erledigt')),
  created_at timestamptz not null default now()
);
create table if not exists public.test_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  label text check (char_length(label) <= 40),
  created_at timestamptz not null default now()
);

-- Live-Status: Serverzeit, Testkonto-Kennzeichen und Koordinaten bestimmt der Server;
-- Geld-/Rangsprünge landen als Verdacht in suspicions (Anti-Cheat)
create or replace function public.live_status_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
declare secs int;
begin
  new.test_mode := exists (select 1 from test_accounts where user_id = new.user_id);
  -- genaue Position nur im Zuschauer-Modus (Testkonto) speichern – sonst nur den Ort
  if not new.test_mode then new.x := null; new.z := null; end if;
  if tg_op = 'UPDATE' then
    secs := greatest(1, extract(epoch from (now() - old.updated_at))::int);
    if new.money - old.money > 250000 and secs < 600 then
      insert into suspicions (user_id, name, kind, delta, seconds) values (new.user_id, new.name, 'geld', new.money - old.money, secs);
    end if;
    if new.rank - old.rank > 2 then
      insert into suspicions (user_id, name, kind, delta, seconds) values (new.user_id, new.name, 'rang', new.rank - old.rank, secs);
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_live_status_guard on public.live_status;
create trigger trg_live_status_guard before insert or update on public.live_status for each row execute function public.live_status_guard();

-- Aktionsprotokoll: höchstens 30 Einträge pro Minute, je Spieler nur die letzten 200 behalten
create or replace function public.action_log_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from action_log where user_id = new.user_id and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Zu viele Aktionen pro Minute';
  end if;
  new.created_at := now();
  return new;
end $$;
create or replace function public.action_log_trim() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  delete from action_log where user_id = new.user_id and id <= (select id from action_log where user_id = new.user_id order by id desc offset 200 limit 1);
  return null;
end $$;
drop trigger if exists trg_action_log_guard on public.action_log;
create trigger trg_action_log_guard before insert on public.action_log for each row execute function public.action_log_guard();
drop trigger if exists trg_action_log_trim on public.action_log;
create trigger trg_action_log_trim after insert on public.action_log for each row execute function public.action_log_trim();

-- Meldungen: höchstens 5 pro Stunde und Spieler
create or replace function public.reports_guard() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from reports where reporter = new.reporter and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Zu viele Meldungen. Bitte später erneut.';
  end if;
  new.status := 'offen';
  new.created_at := now();
  return new;
end $$;
drop trigger if exists trg_reports_guard on public.reports;
create trigger trg_reports_guard before insert on public.reports for each row execute function public.reports_guard();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.saves enable row level security;
alter table public.player_stats enable row level security;
alter table public.suspicions enable row level security;
alter table public.server_state enable row level security;
alter table public.admin_events enable row level security;
alter table public.bans enable row level security;
alter table public.warnings enable row level security;
alter table public.klipp_posts enable row level security;
alter table public.trends enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.elections enable row level security;
alter table public.candidates enable row level security;
alter table public.votes enable row level security;
alter table public.live_status enable row level security;
alter table public.action_log enable row level security;
alter table public.reports enable row level security;
alter table public.test_accounts enable row level security;

-- Policies sauber neu anlegen (Skript ist mehrfach ausführbar)
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'ps_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy ps_admins_self on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
-- admins: Eintrag nur über den Block „ADMIN-KONTO“ oben (SQL-Editor), nie aus dem Spiel

create policy ps_saves_own on public.saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy ps_stats_read on public.player_stats for select to authenticated using (true);
create policy ps_stats_own_ins on public.player_stats for insert to authenticated with check (user_id = auth.uid());
create policy ps_stats_own_upd on public.player_stats for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy ps_susp_admin on public.suspicions for select to authenticated using (public.is_admin());

create policy ps_server_read on public.server_state for select to anon, authenticated using (true);
create policy ps_server_admin on public.server_state for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_events_read on public.admin_events for select to authenticated using (target = 'all' or target = auth.uid()::text or public.is_admin());
create policy ps_events_admin on public.admin_events for insert to authenticated with check (public.is_admin());

create policy ps_bans_read on public.bans for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_bans_admin on public.bans for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_warn_read on public.warnings for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_warn_admin on public.warnings for insert to authenticated with check (public.is_admin());

create policy ps_klipp_read on public.klipp_posts for select to authenticated using (not deleted or user_id = auth.uid() or public.is_admin());
create policy ps_klipp_own on public.klipp_posts for insert to authenticated with check (user_id = auth.uid());
create policy ps_klipp_admin on public.klipp_posts for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_trends_read on public.trends for select to authenticated using (true);
create policy ps_trends_admin on public.trends for insert to authenticated with check (public.is_admin());

create policy ps_tickets_read on public.tickets for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_tickets_ins on public.tickets for insert to authenticated with check (user_id = auth.uid());
create policy ps_tickets_upd on public.tickets for update to authenticated using (user_id = auth.uid() or public.is_admin());

create policy ps_tmsg_read on public.ticket_messages for select to authenticated using (
  public.is_admin() or exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = auth.uid()));
create policy ps_tmsg_ins on public.ticket_messages for insert to authenticated with check (
  sender = auth.uid() and (
    (is_admin and public.is_admin()) or
    (not is_admin and exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = auth.uid()))));

create policy ps_elect_read on public.elections for select to authenticated using (true);
create policy ps_cand_read on public.candidates for select to authenticated using (true);
create policy ps_votes_own on public.votes for select to authenticated using (voter = auth.uid() or public.is_admin());
-- Kandidaturen und Stimmen nur über run_for_office / cast_vote (security definer)

-- Admin-Seite: Live-Status, Aktionen, Meldungen, Testkonten
create policy ps_live_read on public.live_status for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_live_ins on public.live_status for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_live_upd on public.live_status for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_live_del on public.live_status for delete to authenticated using (public.is_admin());
create policy ps_alog_read on public.action_log for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_alog_ins on public.action_log for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_alog_del on public.action_log for delete to authenticated using (public.is_admin());
create policy ps_rep_read on public.reports for select to authenticated using (reporter = auth.uid() or public.is_admin());
create policy ps_rep_ins on public.reports for insert to authenticated with check (reporter = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_rep_upd on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy ps_test_read on public.test_accounts for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_test_admin on public.test_accounts for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Verwarnungen und Verdachtsfälle löschen (Admin-Seite)
create policy ps_warn_del on public.warnings for delete to authenticated using (public.is_admin());
create policy ps_susp_del on public.suspicions for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- TABELLEN-RECHTE (GRANTs) – nötig für neue Supabase-Projekte, die neuen Tabellen
-- keine Rechte mehr automatisch geben. Ohne sie antwortet die Web-API mit
-- „permission denied for table …“ (Bericht V-14). Jede Tabelle bekommt nur die
-- Befehle, für die es oben eine Policy gibt; welche ZEILEN erlaubt sind,
-- entscheiden weiterhin die Policies (RLS). Erst alles entziehen, dann genau vergeben:
-- so sind alte Projekte (alle Rechte automatisch) und neue gleich. Mehrfach ausführbar.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
revoke all on public.admins, public.saves, public.player_stats, public.suspicions, public.server_state,
  public.admin_events, public.bans, public.warnings, public.klipp_posts, public.trends, public.tickets,
  public.ticket_messages, public.elections, public.candidates, public.votes, public.live_status,
  public.action_log, public.reports, public.test_accounts from anon, authenticated;
grant select on public.server_state to anon;
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.saves to authenticated;
grant select, insert, update on public.player_stats to authenticated;
grant select, delete on public.suspicions to authenticated;
grant select, update on public.server_state to authenticated;
grant select, insert on public.admin_events to authenticated;
grant select, insert, update, delete on public.bans to authenticated;
grant select, insert, delete on public.warnings to authenticated;
grant select, insert, update on public.klipp_posts to authenticated;
grant select, insert on public.trends to authenticated;
grant select, insert, update on public.tickets to authenticated;
grant select, insert on public.ticket_messages to authenticated;
grant select on public.elections, public.candidates, public.votes to authenticated;
grant select, insert, update, delete on public.live_status to authenticated;
grant select, insert, delete on public.action_log to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, insert, update, delete on public.test_accounts to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_banned(uuid) to authenticated;
grant execute on function public.run_for_office(uuid, text, text) to authenticated;
grant execute on function public.cast_vote(uuid) to authenticated;
grant execute on function public.open_election(text, text, int) to authenticated;
grant execute on function public.close_elections() to authenticated;
revoke execute on function public.check_stats() from public;
revoke execute on function public.live_status_guard() from public;
revoke execute on function public.action_log_guard() from public;
revoke execute on function public.action_log_trim() from public;
revoke execute on function public.reports_guard() from public;

-- ---------------------------------------------------------------------
-- Realtime: Änderungen an diese Tabellen live an die Spiele senden
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['server_state','admin_events','ticket_messages','tickets','klipp_posts','trends','suspicions','elections','candidates','live_status','action_log','reports','test_accounts','bans','warnings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Optional (Supabase Pro / pg_cron): Wahlen jede Minute schließen
-- select cron.schedule('wahlen-schliessen', '* * * * *', 'select public.close_elections()');

-- Optional: erste globale Wahl öffnen (als Admin im Spiel oder hier):
-- insert into public.elections (office, title, ends_at) values ('praesident', 'Präsidentschaftswahl Kesselbach', now() + interval '3 days');
