-- Präsidenten-Simulator Datenbank · Teil 2 von 3
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 3.
-- Automatisch aus supabase/setup.sql erzeugt (tools/split-setup.mjs). Nicht von Hand ändern.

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
