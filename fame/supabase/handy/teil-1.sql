-- FAME Datenbank · Teil 1 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

-- =====================================================================
--  FAME · Datenbank (Phase 1)
--  Einmal komplett im Supabase-Dashboard ausführen: SQL Editor → New query →
--  diesen ganzen Text einfügen → Run. Die Datei darf mehrfach ausgeführt
--  werden (z. B. nach einem Update).
--
--  Wichtig: Hier stehen alle Sicherheitsregeln. Die App kann sie nicht
--  umgehen, weil der Server (Postgres mit Row Level Security) sie prüft.
-- =====================================================================

create extension if not exists unaccent with schema extensions;

-- ---------------------------------------------------------------------
-- 1) Besitzer (einziger Admin). Genau EINE Zeile ist möglich.
--    Eintragen NUR im SQL Editor (siehe README, Schritt „Besitzer“).
--    Die App hat keinerlei Rechte auf diese Tabelle – es gibt keine
--    Funktion, mit der jemand Admin werden oder Admin-Rechte vergeben kann.
-- ---------------------------------------------------------------------
create table if not exists public.app_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null unique references auth.users (id) on delete restrict,
  set_at timestamptz not null default now()
);
alter table public.app_owner enable row level security;
revoke all on public.app_owner from anon, authenticated;

create or replace function public.is_owner(p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select p_uid is not null and exists (select 1 from public.app_owner o where o.user_id = p_uid);
$$;

-- ---------------------------------------------------------------------
-- 2) Gesperrte Namen (gegen Nachahmung von Besitzer, Admin, Support, Team)
--    mode 'enthaelt': Name darf das Wort nirgends enthalten
--    mode 'genau':    Name darf nicht genau so heißen
--    Vergleich nach Vereinfachung: Großschreibung, Akzente, Ziffern statt
--    Buchstaben (0→o, 1→i, 3→e …), Sonderzeichen, doppelte Buchstaben,
--    ähnlich aussehende kyrillische/griechische Zeichen.
-- ---------------------------------------------------------------------
create table if not exists public.reserved_names (
  word text primary key,
  mode text not null default 'enthaelt' check (mode in ('enthaelt', 'genau'))
);
alter table public.reserved_names enable row level security;
revoke all on public.reserved_names from anon, authenticated;

insert into public.reserved_names (word, mode) values
  ('admin', 'enthaelt'), ('administrator', 'enthaelt'), ('support', 'enthaelt'), ('moderator', 'enthaelt'),
  ('niyadim', 'enthaelt'), ('niyatim', 'enthaelt'), ('fameteam', 'enthaelt'), ('teamfame', 'enthaelt'),
  ('famesupport', 'enthaelt'), ('offiziell', 'enthaelt'), ('official', 'enthaelt'), ('besitzer', 'enthaelt'),
  ('kundenservice', 'enthaelt'), ('sicherheitsteam', 'enthaelt'), ('securityteam', 'enthaelt'), ('helpdesk', 'enthaelt'),
  ('fame', 'genau'), ('team', 'genau'), ('mod', 'genau'), ('mods', 'genau'), ('staff', 'genau'), ('owner', 'genau'),
  ('root', 'genau'), ('system', 'genau'), ('hilfe', 'genau'), ('help', 'genau'), ('service', 'genau'), ('info', 'genau'),
  ('kontakt', 'genau'), ('verifiziert', 'enthaelt'), ('verified', 'enthaelt')
on conflict (word) do nothing;

create or replace function public.name_key(p text)
returns text language sql immutable set search_path = '' as $$
  select regexp_replace(
           regexp_replace(
             replace(replace(
               translate(
                 lower(extensions.unaccent(normalize(coalesce(p, ''), NFKC))),
                 -- kyrillisch/griechisch ähnlich aussehend, Ziffern und Zeichen als Buchstaben
                 'авеёкмнорстухіїјѕԁɑαβεζηικμνορτυχ01!|l3457@$98y',
                 'abeekmhopctixiijsdaabezhikmnoptixoiiiieastasgbi'),
               'rn', 'm'), 'vv', 'w'),
             '[^a-z]', '', 'g'),
           '(.)\1+', '\1', 'g');
$$;

create or replace function public.name_reserved(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.reserved_names r
    where (r.mode = 'enthaelt' and public.name_key(p) like '%' || public.name_key(r.word) || '%')
       or (r.mode = 'genau' and public.name_key(p) = public.name_key(r.word))
  );
$$;

-- ---------------------------------------------------------------------
-- 3) Profile (öffentlich) und private Daten (nur für einen selbst)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_.]{3,24}$' and username !~ '^[._]' and username !~ '[._]$' and username !~ '\.\.'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40 and display_name !~ '[\r\n]'),
  bio text not null default '' check (char_length(bio) <= 160),
  avatar_path text check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_.-]+$'),
  follower_count int not null default 0,
  following_count int not null default 0,
  like_count int not null default 0,
  post_count int not null default 0,
  created_at timestamptz not null default now(),
  banned_at timestamptz,
  ban_reason text
);
alter table public.profiles enable row level security;

create table if not exists public.profile_private (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  birth_date date not null,
  interests text[] not null default '{}' check (cardinality(interests) <= 10),
  created_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;

create or replace function public.is_banned(p_uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_uid and p.banned_at is not null);
$$;

-- Blockieren (in beide Richtungen unsichtbar)
create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
alter table public.blocks enable row level security;
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

create or replace function public.blocked_between(p_other uuid, p_me uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks b
                 where (b.blocker_id = p_me and b.blocked_id = p_other) or (b.blocker_id = p_other and b.blocked_id = p_me));
$$;

-- Namen prüfen und Felder schützen
create or replace function public.profiles_check() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.id is distinct from auth.uid() and auth.uid() is not null then
      raise exception 'Du kannst nur dein eigenes Profil anlegen.';
    end if;
    new.follower_count := 0; new.following_count := 0; new.like_count := 0; new.post_count := 0;
    new.banned_at := null; new.ban_reason := null; new.created_at := now();
  end if;
  new.username := lower(btrim(new.username));
  new.display_name := btrim(new.display_name);
  if not public.is_owner(new.id) then
    if public.name_reserved(new.username) then
      raise exception 'Dieser Benutzername ist reserviert. Bitte wähle einen anderen.';
    end if;
    if public.name_reserved(new.display_name) then
      raise exception 'Dieser Anzeigename ist reserviert. Bitte wähle einen anderen.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_check on public.profiles;
create trigger profiles_check before insert or update of username, display_name on public.profiles
  for each row execute function public.profiles_check();

-- Mindestalter 16 Jahre
create or replace function public.private_check() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.birth_date > (current_date - interval '16 years')::date then
    raise exception 'Du musst mindestens 16 Jahre alt sein.';
  end if;
  if new.birth_date < date '1900-01-01' then
    raise exception 'Bitte gib ein gültiges Geburtsdatum ein.';
  end if;
  new.interests := array(select distinct lower(btrim(i)) from unnest(new.interests) i where btrim(i) <> '' limit 10);
  return new;
end $$;
drop trigger if exists private_check on public.profile_private;
create trigger private_check before insert or update on public.profile_private
  for each row execute function public.private_check();

-- ---------------------------------------------------------------------
-- 4) Schutz gegen Spam: einfache Zähler pro Nutzer und Aktion
-- ---------------------------------------------------------------------
create table if not exists public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null default now(),
  hits int not null default 0,
  primary key (user_id, bucket)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.rate_limit(p_bucket text, p_max int, p_window interval, p_uid uuid default auth.uid())
returns void language plpgsql security definer set search_path = '' as $$
declare h int;
begin
  if p_uid is null then return; end if;
  insert into public.rate_limits as r (user_id, bucket, window_start, hits) values (p_uid, p_bucket, now(), 1)
  on conflict (user_id, bucket) do update
    set hits = case when r.window_start < now() - p_window then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - p_window then now() else r.window_start end
  returning hits into h;
  if h > p_max then
    raise exception 'Zu viele Aktionen in kurzer Zeit. Bitte warte kurz und versuche es dann erneut.';
  end if;
end $$;

create or replace function public.require_active_user() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.'; end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid()) then
    raise exception 'Bitte richte zuerst dein Profil ein.';
  end if;
  if public.is_banned(auth.uid()) then raise exception 'Dein Konto ist gesperrt.'; end if;
end $$;
