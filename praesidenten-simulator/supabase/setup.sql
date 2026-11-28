-- =====================================================================
--  Präsidenten-Simulator · Supabase-Einrichtung (Online-Mehrspieler)
--  Spieleentwickler: Niyatim
--
--  So geht's:
--   1. Neues Projekt auf supabase.com anlegen.
--   2. Authentication → Sign In / Providers → „Anonymous sign-ins“ aktivieren.
--   3. Dieses Skript komplett im SQL-Editor ausführen (mehrfach ausführbar).
--   4. Unten bei „ADMIN-PASSWORT“ das Passwort ändern (Standard: das Admin-
--      Passwort des Spiels). Nur wer es kennt, erhält Adminrechte am Server.
--   5. Project Settings → API: „Project URL“ und „anon public key“ im Spiel
--      eintragen (Handy → App „Online“) oder beim Build als SUPABASE_URL /
--      SUPABASE_ANON_KEY setzen bzw. in dist/pwa/config.js hinterlegen.
--
--  Inhalt: Cloud-Spielstände, Spielerstatistik mit Anti-Cheat-Trigger,
--  globale Wahlen, Adminrechte, Admin-Ereignisse (Freeze, Kick, Bann,
--  Belohnungen, Breaking News, Wetter, Wartung), Verwarnungen, Bans,
--  Klipp-Beiträge und Trends, Support-Tickets mit Live-Chat.
--  Echtzeit-Positionen laufen über Realtime-Channels (Presence/Broadcast)
--  und brauchen keine Tabelle.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Adminrechte
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_secret (
  id int primary key default 1 check (id = 1),
  hash text not null
);
-- ADMIN-PASSWORT: hier ändern und das Skript erneut ausführen
insert into public.admin_secret (id, hash) values (1, crypt('nidirab23', gen_salt('bf')))
  on conflict (id) do update set hash = excluded.hash;

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Adminrechte mit dem Passwort holen (Brute-Force-Schutz: max. 5 Versuche/Stunde)
create table if not exists public.admin_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create or replace function public.claim_admin(p_secret text) returns boolean
  language plpgsql security definer set search_path = public, extensions as $$
declare ok boolean;
begin
  if auth.uid() is null then return false; end if;
  if (select count(*) from admin_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 5 then
    raise exception 'Zu viele Versuche. Bitte später erneut.';
  end if;
  insert into admin_attempts (user_id) values (auth.uid());
  select hash = crypt(p_secret, hash) into ok from admin_secret where id = 1;
  if coalesce(ok, false) then
    insert into admins (user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return false;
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
  type text not null check (type in ('news','freeze','unfreeze','kick','ban','reward','warn','weather','event','maintenance','klipp_delete','trend','teleport')),
  target text not null default 'all',
  payload jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists admin_events_created on public.admin_events (created_at desc);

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
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.admins enable row level security;
alter table public.admin_secret enable row level security;
alter table public.admin_attempts enable row level security;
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

-- Policies sauber neu anlegen (Skript ist mehrfach ausführbar)
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' and policyname like 'ps_%' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy ps_admins_self on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
-- admin_secret und admin_attempts: kein Zugriff von außen (nur über claim_admin)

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

grant execute on function public.is_admin() to authenticated;
grant execute on function public.claim_admin(text) to authenticated;
grant execute on function public.run_for_office(uuid, text, text) to authenticated;
grant execute on function public.cast_vote(uuid) to authenticated;
grant execute on function public.open_election(text, text, int) to authenticated;
grant execute on function public.close_elections() to authenticated;
revoke execute on function public.check_stats() from public;

-- ---------------------------------------------------------------------
-- Realtime: Änderungen an diese Tabellen live an die Spiele senden
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['server_state','admin_events','ticket_messages','tickets','klipp_posts','trends','suspicions','elections','candidates'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Optional (Supabase Pro / pg_cron): Wahlen jede Minute schließen
-- select cron.schedule('wahlen-schliessen', '* * * * *', 'select public.close_elections()');

-- Optional: erste globale Wahl öffnen (als Admin im Spiel oder hier):
-- insert into public.elections (office, title, ends_at) values ('praesident', 'Präsidentschaftswahl Kesselbach', now() + interval '3 days');
