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

-- ---------------------------------------------------------------------
-- 5) Beiträge (Videos und Fotos)
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('video', 'foto')),
  media_path text not null unique,
  thumb_path text,
  width int check (width is null or width between 1 and 8000),
  height int check (height is null or height between 1 and 8000),
  duration_ms int check (duration_ms is null or duration_ms between 500 and 61000),
  size_bytes bigint,
  content_hash text not null,
  caption text not null default '' check (char_length(caption) <= 300),
  hashtags text[] not null default '{}',
  status text not null default 'aktiv' check (status in ('aktiv', 'entfernt')),
  removed_reason text,
  -- Faire Verteilung (siehe README „So funktioniert der Feed“)
  verteilung text not null default 'test' check (verteilung in ('test', 'wachsend', 'ruhend')),
  stage int not null default 0,
  score real not null default 0,
  view_count int not null default 0,
  complete_count int not null default 0,
  like_count int not null default 0,
  comment_count int not null default 0,
  share_count int not null default 0,
  save_count int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.posts enable row level security;
create unique index if not exists posts_hash_uq on public.posts (content_hash);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);
create index if not exists posts_feed_idx on public.posts (status, verteilung, created_at desc);
create index if not exists posts_tags_idx on public.posts using gin (hashtags);

create or replace function public.visible_author(p_author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.is_owner() or not public.is_banned(p_author)) and not public.blocked_between(p_author);
$$;

create or replace function public.posts_before_insert() returns trigger language plpgsql security definer set search_path = '' as $$
declare o record; t record; mime text;
begin
  perform public.require_active_user();
  if new.author_id is distinct from auth.uid() then raise exception 'Du kannst nur eigene Beiträge hochladen.'; end if;
  perform public.rate_limit('upload', 20, interval '24 hours');
  -- Datei muss wirklich im Speicher liegen, im eigenen Ordner
  if split_part(new.media_path, '/', 1) <> auth.uid()::text then raise exception 'Ungültiger Dateipfad.'; end if;
  select * into o from storage.objects where bucket_id = 'medien' and name = new.media_path;
  if not found then raise exception 'Die Datei wurde nicht gefunden. Bitte lade sie erneut hoch.'; end if;
  mime := coalesce(o.metadata ->> 'mimetype', '');
  if new.kind = 'video' and mime not like 'video/%' then raise exception 'Die Datei ist kein Video.'; end if;
  if new.kind = 'foto' and mime not like 'image/%' then raise exception 'Die Datei ist kein Foto.'; end if;
  new.size_bytes := coalesce((o.metadata ->> 'size')::bigint, (o.metadata ->> 'contentLength')::bigint);
  if new.kind = 'video' then
    if new.thumb_path is null then raise exception 'Für ein Video wird ein Vorschaubild benötigt.'; end if;
    if new.duration_ms is null then raise exception 'Die Länge des Videos fehlt.'; end if;
  end if;
  if new.thumb_path is not null then
    if split_part(new.thumb_path, '/', 1) <> auth.uid()::text then raise exception 'Ungültiger Pfad für das Vorschaubild.'; end if;
    select * into t from storage.objects where bucket_id = 'medien' and name = new.thumb_path;
    if not found then raise exception 'Das Vorschaubild wurde nicht gefunden.'; end if;
  end if;
  -- Doppelte Uploads erkennen: Prüfsumme vom Server bevorzugen (eTag = MD5 bei normalem Upload)
  new.content_hash := lower(coalesce(nullif(regexp_replace(coalesce(o.metadata ->> 'eTag', ''), '"', '', 'g'), ''), new.content_hash));
  if exists (select 1 from public.posts p where p.content_hash = new.content_hash) then
    raise exception 'Dieses Video oder Foto wurde schon einmal hochgeladen.';
  end if;
  new.caption := btrim(new.caption);
  new.hashtags := array(
    select distinct lower(m[1]) from regexp_matches(new.caption, '#([[:alnum:]_]{1,30})', 'g') m limit 10);
  new.status := 'aktiv'; new.removed_reason := null; new.verteilung := 'test'; new.stage := 0; new.score := 0;
  new.view_count := 0; new.complete_count := 0; new.like_count := 0; new.comment_count := 0; new.share_count := 0; new.save_count := 0;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists posts_before_insert on public.posts;
create trigger posts_before_insert before insert on public.posts for each row execute function public.posts_before_insert();

create or replace function public.posts_before_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Nutzer dürfen nur die Beschreibung ändern; Hashtags folgen daraus
  if new.caption is distinct from old.caption then
    new.caption := btrim(new.caption);
    new.hashtags := array(
      select distinct lower(m[1]) from regexp_matches(new.caption, '#([[:alnum:]_]{1,30})', 'g') m limit 10);
  end if;
  return new;
end $$;
drop trigger if exists posts_before_update on public.posts;
create trigger posts_before_update before update of caption on public.posts for each row execute function public.posts_before_update();

create or replace function public.posts_count() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.profiles set post_count = post_count + 1 where id = new.author_id;
  elsif tg_op = 'DELETE' then
    update public.profiles set post_count = greatest(post_count - 1, 0),
                               like_count = greatest(like_count - old.like_count, 0) where id = old.author_id;
  end if;
  return null;
end $$;
drop trigger if exists posts_count on public.posts;
create trigger posts_count after insert or delete on public.posts for each row execute function public.posts_count();

-- ---------------------------------------------------------------------
-- 6) Aufrufe, Likes, Kommentare, Teilen, Speichern, Folgen
-- ---------------------------------------------------------------------
create table if not exists public.post_views (
  post_id uuid not null references public.posts (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  watched_ms int not null default 0,
  completed boolean not null default false,
  first_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, viewer_id)
);
alter table public.post_views enable row level security;
create index if not exists post_views_viewer_idx on public.post_views (viewer_id, first_at desc);

create table if not exists public.likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.likes enable row level security;
create index if not exists likes_user_idx on public.likes (user_id);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  status text not null default 'aktiv' check (status in ('aktiv', 'entfernt')),
  created_at timestamptz not null default now()
);
alter table public.comments enable row level security;
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.shares (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.shares enable row level security;

create table if not exists public.saves (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.saves enable row level security;
create index if not exists saves_user_idx on public.saves (user_id, created_at desc);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
alter table public.follows enable row level security;
create index if not exists follows_followee_idx on public.follows (followee_id, created_at desc);

-- Benachrichtigungen (entstehen nur durch den Server)
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('folgen', 'like', 'kommentar')),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public.notifications enable row level security;
create index if not exists notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create unique index if not exists notifications_like_uq on public.notifications (actor_id, post_id) where type = 'like';
create unique index if not exists notifications_follow_uq on public.notifications (actor_id, recipient_id) where type = 'folgen';

-- Meldungen
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('beitrag', 'kommentar', 'nutzer')),
  post_id uuid references public.posts (id) on delete set null,
  comment_id uuid references public.comments (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (reason in ('minderjaehrige', 'sexuell', 'gewalt', 'hass', 'belaestigung', 'spam', 'urheberrecht', 'falschinfo', 'nachahmung', 'sonstiges')),
  details text not null default '' check (char_length(details) <= 500),
  priority boolean not null default false,
  status text not null default 'offen' check (status in ('offen', 'erledigt', 'abgelehnt')),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null
);
alter table public.reports enable row level security;
create index if not exists reports_status_idx on public.reports (status, priority desc, created_at);
create unique index if not exists reports_once_post on public.reports (reporter_id, post_id) where target_type = 'beitrag';
create unique index if not exists reports_once_comment on public.reports (reporter_id, comment_id) where target_type = 'kommentar';
create unique index if not exists reports_once_user on public.reports (reporter_id, user_id) where target_type = 'nutzer';

-- Admin-Protokoll: jede Admin-Aktion wird hier festgehalten
create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) Zähler und Benachrichtigungen per Trigger (nicht von der App setzbar)
--    (Likes: siehe Abschnitt 14a)
-- ---------------------------------------------------------------------
create or replace function public.comments_trg() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if tg_op = 'INSERT' then
    perform public.require_active_user();
    if new.author_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
    perform public.rate_limit('kommentar_min', 6, interval '1 minute');
    perform public.rate_limit('kommentar', 60, interval '1 hour');
    select author_id into a from public.posts where id = new.post_id and status = 'aktiv';
    if a is null then raise exception 'Dieser Beitrag ist nicht mehr verfügbar.'; end if;
    if public.blocked_between(a) then raise exception 'Nicht möglich.'; end if;
    new.body := btrim(new.body); new.status := 'aktiv'; new.created_at := now();
    return new;
  elsif tg_op = 'UPDATE' then
    -- nur Status-Wechsel durch Admin-Funktionen
    if old.status = 'aktiv' and new.status = 'entfernt' then
      update public.posts set comment_count = greatest(comment_count - 1, 0) where id = new.post_id;
    elsif old.status = 'entfernt' and new.status = 'aktiv' then
      update public.posts set comment_count = comment_count + 1 where id = new.post_id;
    end if;
    return new;
  else
    if old.status = 'aktiv' then
      update public.posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
    end if;
    return old;
  end if;
end $$;
create or replace function public.comments_after_ins() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  select author_id into a from public.posts where id = new.post_id;
  update public.posts set comment_count = comment_count + 1 where id = new.post_id;
  if a <> new.author_id then
    insert into public.notifications (recipient_id, actor_id, type, post_id, comment_id) values (a, new.author_id, 'kommentar', new.post_id, new.id);
  end if;
  return null;
end $$;
drop trigger if exists comments_ins on public.comments;
drop trigger if exists comments_ins_after on public.comments;
drop trigger if exists comments_upd on public.comments;
drop trigger if exists comments_del on public.comments;
create trigger comments_ins before insert on public.comments for each row execute function public.comments_trg();
create trigger comments_ins_after after insert on public.comments for each row execute function public.comments_after_ins();
create trigger comments_upd before update of status on public.comments for each row execute function public.comments_trg();
create trigger comments_del after delete on public.comments for each row execute function public.comments_trg();

create or replace function public.saves_trg() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.require_active_user();
    if new.user_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
    perform public.rate_limit('speichern', 300, interval '1 hour');
    if not exists (select 1 from public.posts where id = new.post_id and status = 'aktiv') then
      raise exception 'Dieser Beitrag ist nicht mehr verfügbar.';
    end if;
    update public.posts set save_count = save_count + 1 where id = new.post_id;
    return new;
  else
    update public.posts set save_count = greatest(save_count - 1, 0) where id = old.post_id;
    return old;
  end if;
end $$;
drop trigger if exists saves_ins on public.saves;
drop trigger if exists saves_del on public.saves;
create trigger saves_ins before insert on public.saves for each row execute function public.saves_trg();
create trigger saves_del after delete on public.saves for each row execute function public.saves_trg();

create or replace function public.follows_trg() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.require_active_user();
    if new.follower_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
    perform public.rate_limit('folgen', 200, interval '24 hours');
    if public.blocked_between(new.followee_id) then raise exception 'Nicht möglich.'; end if;
    if public.is_banned(new.followee_id) then raise exception 'Dieses Konto ist nicht verfügbar.'; end if;
    update public.profiles set following_count = following_count + 1 where id = new.follower_id;
    update public.profiles set follower_count = follower_count + 1 where id = new.followee_id;
    insert into public.notifications (recipient_id, actor_id, type) values (new.followee_id, new.follower_id, 'folgen')
    on conflict do nothing;
    return new;
  else
    update public.profiles set following_count = greatest(following_count - 1, 0) where id = old.follower_id;
    update public.profiles set follower_count = greatest(follower_count - 1, 0) where id = old.followee_id;
    return old;
  end if;
end $$;
drop trigger if exists follows_ins on public.follows;
drop trigger if exists follows_del on public.follows;
create trigger follows_ins before insert on public.follows for each row execute function public.follows_trg();
create trigger follows_del after delete on public.follows for each row execute function public.follows_trg();

create or replace function public.blocks_trg() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_active_user();
  if new.blocker_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
  if public.is_owner(new.blocked_id) then raise exception 'Dieses Konto kann nicht blockiert werden.'; end if;
  perform public.rate_limit('blockieren', 100, interval '24 hours');
  -- gegenseitiges Folgen beenden
  delete from public.follows where (follower_id = new.blocker_id and followee_id = new.blocked_id)
                               or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end $$;
drop trigger if exists blocks_ins on public.blocks;
create trigger blocks_ins before insert on public.blocks for each row execute function public.blocks_trg();

create or replace function public.reports_trg() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_active_user();
  if new.reporter_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
  perform public.rate_limit('melden', 30, interval '1 hour');
  if (new.target_type = 'beitrag' and new.post_id is null) or (new.target_type = 'kommentar' and new.comment_id is null)
     or (new.target_type = 'nutzer' and new.user_id is null) then
    raise exception 'Unvollständige Meldung.';
  end if;
  new.priority := new.reason in ('minderjaehrige', 'sexuell', 'gewalt');
  new.status := 'offen'; new.handled_at := null; new.handled_by := null; new.created_at := now();
  new.details := btrim(new.details);
  return new;
end $$;
drop trigger if exists reports_ins on public.reports;
create trigger reports_ins before insert on public.reports for each row execute function public.reports_trg();

-- Benutzer dürfen nur das Gelesen-Datum ihrer Benachrichtigungen ändern
create or replace function public.notifications_upd() returns trigger language plpgsql set search_path = '' as $$
begin
  new.recipient_id := old.recipient_id; new.actor_id := old.actor_id; new.type := old.type;
  new.post_id := old.post_id; new.comment_id := old.comment_id; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists notifications_upd on public.notifications;
create trigger notifications_upd before update on public.notifications for each row execute function public.notifications_upd();

-- ---------------------------------------------------------------------
-- 8) Faire Verteilung: Testgruppe → schrittweise mehr Zuschauer
--    Stufe 0 (Testgruppe): bis 30 Aufrufe, Stufe 1: 150, Stufe 2: 600,
--    Stufe 3: 2.500, Stufe 4: 10.000, danach offen.
--    Nach jeder Stufe wird bewertet; gut → nächste Stufe, sonst „ruhend“.
--    Ruhend heißt NICHT bestraft: Das Video bleibt auf dem Profil, in der
--    Suche, bei Followern und (seltener) in „Neu hier“. Das nächste Video
--    startet wieder ganz normal mit einer eigenen Testgruppe.
-- ---------------------------------------------------------------------
create or replace function public.stage_target(p_stage int) returns int language sql immutable as $$
  select case p_stage when 0 then 30 when 1 then 150 when 2 then 600 when 3 then 2500 when 4 then 10000 else 2147483647 end;
$$;

create or replace function public.post_score(p public.posts) returns real language sql immutable as $$
  -- 0 bis 1: zu Ende schauen zählt am meisten, danach Likes, Kommentare, Teilen, Speichern
  select case when p.view_count = 0 then 0 else (
      0.45 * least(p.complete_count::real / p.view_count, 1)
    + 0.20 * least(p.like_count::real / p.view_count * 4, 1)
    + 0.10 * least(p.comment_count::real / p.view_count * 20, 1)
    + 0.13 * least(p.share_count::real / p.view_count * 25, 1)
    + 0.12 * least(p.save_count::real / p.view_count * 20, 1)
  )::real end;
$$;

-- Aufruf melden: zählt nur echte, angemeldete Zuschauer, einmal pro Konto,
-- nicht beim eigenen Beitrag, erst ab 1,5 Sekunden (Fotos: 1 Sekunde).
create or replace function public.report_view(p_post uuid, p_watched_ms int, p_completed boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare p public.posts; v public.post_views; ms int; done boolean; was_counted boolean;
begin
  perform public.require_active_user();
  perform public.rate_limit('aufruf', 1200, interval '1 hour');
  select * into p from public.posts where id = p_post and status = 'aktiv';
  if not found or p.author_id = auth.uid() then return; end if;
  if not public.visible_author(p.author_id) then return; end if;
  ms := greatest(0, least(coalesce(p_watched_ms, 0), coalesce(p.duration_ms, 60000) + 1000));
  if p.kind = 'video' then
    done := coalesce(p_completed, false) and ms >= coalesce(p.duration_ms, 0) * 0.9;
  else
    done := ms >= 1000;
  end if;
  if ms < (case when p.kind = 'video' then 1500 else 1000 end) and not done then return; end if;

  select * into v from public.post_views where post_id = p_post and viewer_id = auth.uid() for update;
  was_counted := found;
  if not was_counted then
    insert into public.post_views (post_id, viewer_id, watched_ms, completed) values (p_post, auth.uid(), ms, done);
    update public.posts set view_count = view_count + 1, complete_count = complete_count + (case when done then 1 else 0 end)
      where id = p_post;
  else
    update public.post_views set watched_ms = greatest(v.watched_ms, ms), completed = v.completed or done, updated_at = now()
      where post_id = p_post and viewer_id = auth.uid();
    if done and not v.completed then
      update public.posts set complete_count = complete_count + 1 where id = p_post;
    end if;
  end if;
  perform public.evaluate_post(p_post);
end $$;

-- Teilen melden (einmal pro Konto und Beitrag)
create or replace function public.report_share(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  perform public.require_active_user();
  perform public.rate_limit('teilen', 100, interval '1 hour');
  select author_id into a from public.posts where id = p_post and status = 'aktiv';
  if a is null or a = auth.uid() then return; end if;
  insert into public.shares (post_id, user_id) values (p_post, auth.uid()) on conflict do nothing;
  if found then
    update public.posts set share_count = share_count + 1 where id = p_post;
    perform public.evaluate_post(p_post);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 9) Lese-Funktionen für die App (geben nur öffentliche Felder zurück)
-- ---------------------------------------------------------------------
drop function if exists public.feed_for_you(int, uuid[]);
drop function if exists public.feed_new_here(int, uuid[]);
drop function if exists public.posts_by_user(uuid, int, timestamptz);
drop function if exists public.posts_by_hashtag(text, int);
drop function if exists public.my_saved_posts(int);

-- „Für dich“: Jede Seite hat feste Plätze für neue Videos in ihrer Testgruppe
-- (bis zu 50 %, die mit den wenigsten Aufrufen zuerst), mindestens 30 % für kleine
-- Creator (< 1.000 Follower), höchstens 2 Beiträge pro Creator. Der Rest nach Qualität.
create or replace function public.feed_for_you(p_limit int default 10, p_exclude uuid[] default '{}')
returns setof uuid language plpgsql volatile security definer set search_path = '' as $$
declare lim int := least(greatest(coalesce(p_limit, 10), 1), 30); ints text[];
begin
  perform public.require_active_user();
  select coalesce(pp.interests, '{}') into ints from public.profile_private pp where pp.user_id = auth.uid();
  return query
  with cand as (
    select p.id, p.author_id, p.view_count, (p.verteilung = 'test') as is_test, (pr.follower_count < 1000) as is_small,
      (case p.verteilung
         when 'test' then 1.2 + random() * 0.6
         when 'wachsend' then 0.5 + p.score * 0.8 + least(p.stage, 4) * 0.04 + random() * 0.3
         else 0.05 + p.score * 0.4 + random() * 0.2 end)
      + (case when exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id) then 0.25 else 0 end)
      + (case when p.hashtags && coalesce(ints, '{}') then 0.15 else 0 end)
      - least(extract(epoch from now() - p.created_at) / 86400.0, 30) * 0.03 as prio
    from public.posts p join public.profiles pr on pr.id = p.author_id
    where p.status = 'aktiv' and pr.banned_at is null and p.author_id <> auth.uid()
      and not (p.id = any (coalesce(p_exclude, '{}')))
      and not exists (select 1 from public.post_views v where v.post_id = p.id and v.viewer_id = auth.uid())
      and not public.blocked_between(p.author_id)
      and p.created_at > now() - interval '90 days'
  ), ranked as (
    select c.*, row_number() over (partition by c.author_id order by c.prio desc) as nth from cand c
  ), capped as (select * from ranked where nth <= 2),
  pick_test as (select id, prio from capped where is_test order by (view_count / 10), prio desc limit ceil(lim * 0.5)::int),
  pick_small as (select id, prio from capped where is_small and id not in (select id from pick_test) order by prio desc limit ceil(lim * 0.3)::int),
  pick_rest as (select id, prio from capped where id not in (select id from pick_test) and id not in (select id from pick_small) order by prio desc limit lim),
  merged as (
    select id, prio, 0 as grp from pick_test union all select id, prio, 1 from pick_small union all select id, prio, 2 from pick_rest
  ), chosen as (select id, prio from merged order by grp, prio desc limit lim)
  select ch.id from chosen ch order by ch.prio desc;
end $$;

-- „Neu hier“: nur kleine Creator (< 1.000 Follower),
-- Videos, die noch Zuschauer brauchen, zuerst.
create or replace function public.feed_new_here(p_limit int default 10, p_exclude uuid[] default '{}')
returns setof uuid language plpgsql volatile security definer set search_path = '' as $$
declare lim int := least(greatest(coalesce(p_limit, 10), 1), 30);
begin
  perform public.require_active_user();
  return query
  with cand as (
    select p.id, p.author_id,
      (case when p.verteilung = 'test' then 1.0 else 0.3 end)
      + (1 - least(p.view_count, 100) / 100.0) * 0.5
      + p.score * 0.4 + random() * 0.35
      - least(extract(epoch from now() - p.created_at) / 86400.0, 14) * 0.04 as prio,
      exists (select 1 from public.post_views v where v.post_id = p.id and v.viewer_id = auth.uid()) as seen
    from public.posts p join public.profiles pr on pr.id = p.author_id
    where p.status = 'aktiv' and pr.banned_at is null and p.author_id <> auth.uid()
      and pr.follower_count < 1000
      and not (p.id = any (coalesce(p_exclude, '{}')))
      and not public.blocked_between(p.author_id)
      and p.created_at > now() - interval '30 days'
  ), ranked as (
    select c.*, row_number() over (partition by c.author_id order by c.prio desc) as nth from cand c
  )
  select r.id from ranked r where r.nth <= 2 order by r.seen asc, r.prio desc limit lim;
end $$;

create or replace function public.posts_by_user(p_user uuid, p_limit int default 30, p_before timestamptz default null)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.posts p
  where p.author_id = p_user and p.status = 'aktiv' and public.visible_author(p_user)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 60);
$$;

create or replace function public.posts_by_hashtag(p_tag text, p_limit int default 30)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.posts p join public.profiles pr on pr.id = p.author_id
  where lower(p_tag) = any (p.hashtags) and p.status = 'aktiv' and pr.banned_at is null and not public.blocked_between(p.author_id)
  order by p.score desc, p.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 60);
$$;

create or replace function public.my_saved_posts(p_limit int default 60)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select s.post_id from public.saves s join public.posts p on p.id = s.post_id
  where s.user_id = auth.uid() and p.status = 'aktiv' and public.visible_author(p.author_id)
  order by s.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 100);
$$;

drop function if exists public.search_users(text, int);
create or replace function public.search_users(p_q text, p_limit int default 20)
returns table (id uuid, username text, display_name text, avatar_path text, is_owner boolean, follower_count int)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.username, pr.display_name, pr.avatar_path, public.is_owner(pr.id), pr.follower_count
  from public.profiles pr
  where char_length(btrim(coalesce(p_q, ''))) >= 1
    and (pr.username ilike '%' || replace(replace(lower(btrim(p_q)), '%', ''), '_', '\_') || '%'
         or pr.display_name ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '\_') || '%')
    and pr.banned_at is null and not public.blocked_between(pr.id)
  order by (pr.username = lower(btrim(p_q))) desc, pr.follower_count desc, pr.username
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

drop function if exists public.search_hashtags(text, int);
create or replace function public.search_hashtags(p_q text, p_limit int default 20)
returns table (tag text, posts bigint)
language sql stable security definer set search_path = '' as $$
  select t, count(*) from public.posts p, unnest(p.hashtags) t
  where p.status = 'aktiv' and t like replace(lower(btrim(coalesce(p_q, ''))), '#', '') || '%'
    and char_length(btrim(coalesce(p_q, ''))) >= 1
  group by t order by count(*) desc, t limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

drop function if exists public.post_comments(uuid, int);
create or replace function public.post_comments(p_post uuid, p_limit int default 100)
returns table (id uuid, body text, created_at timestamptz, author_id uuid, username text, display_name text,
               avatar_path text, author_is_owner boolean, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.body, c.created_at, c.author_id, pr.username, pr.display_name, pr.avatar_path, public.is_owner(pr.id),
         c.author_id = auth.uid()
  from public.comments c join public.profiles pr on pr.id = c.author_id
  join public.posts p on p.id = c.post_id
  where c.post_id = p_post and c.status = 'aktiv' and p.status = 'aktiv'
    and pr.banned_at is null and not public.blocked_between(c.author_id) and public.visible_author(p.author_id)
  order by c.created_at asc limit least(greatest(coalesce(p_limit, 100), 1), 300);
$$;

-- Creator-Statistik (nur eigene Zahlen)
drop function if exists public.my_stats();
create or replace function public.my_stats()
returns table (posts int, views bigint, completes bigint, likes bigint, comments bigint, shares bigint, saves bigint,
               followers int, new_followers_7d bigint, new_followers_30d bigint)
language sql stable security definer set search_path = '' as $$
  select pr.post_count,
         coalesce(sum(p.view_count), 0), coalesce(sum(p.complete_count), 0), coalesce(sum(p.like_count), 0),
         coalesce(sum(p.comment_count), 0), coalesce(sum(p.share_count), 0), coalesce(sum(p.save_count), 0),
         pr.follower_count,
         (select count(*) from public.follows f where f.followee_id = pr.id and f.created_at > now() - interval '7 days'),
         (select count(*) from public.follows f where f.followee_id = pr.id and f.created_at > now() - interval '30 days')
  from public.profiles pr left join public.posts p on p.author_id = pr.id and p.status = 'aktiv'
  where pr.id = auth.uid()
  group by pr.id;
$$;

drop function if exists public.my_post_stats(int);
create or replace function public.my_post_stats(p_limit int default 50)
returns table (id uuid, kind text, caption text, thumb_path text, media_path text, created_at timestamptz, status text,
               verteilung text, stage int, view_count int, complete_count int, like_count int, comment_count int,
               share_count int, save_count int, avg_watch_ms int, duration_ms int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.kind, p.caption, p.thumb_path, p.media_path, p.created_at, p.status, p.verteilung, p.stage,
         p.view_count, p.complete_count, p.like_count, p.comment_count, p.share_count, p.save_count,
         (select avg(v.watched_ms)::int from public.post_views v where v.post_id = p.id), p.duration_ms
  from public.posts p where p.author_id = auth.uid()
  order by p.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- Profil anlegen (Registrierung abschließen): öffentlich + privat in einem Schritt
drop function if exists public.create_profile(text, text, date, text, text[], text);
create or replace function public.create_profile(p_username text, p_display_name text, p_birth_date date,
                                                 p_bio text default '', p_interests text[] default '{}', p_avatar_path text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.'; end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'Dein Profil ist bereits eingerichtet.'; end if;
  perform public.rate_limit('profil', 20, interval '1 hour');
  if p_birth_date is null then raise exception 'Bitte gib dein Geburtsdatum ein.'; end if;
  if p_birth_date > (current_date - interval '16 years')::date then
    raise exception 'Du musst mindestens 16 Jahre alt sein.';
  end if;
  if exists (select 1 from public.profiles where username = lower(btrim(p_username))) then
    raise exception 'Dieser Benutzername ist schon vergeben.';
  end if;
  if p_avatar_path is not null and split_part(p_avatar_path, '/', 1) <> auth.uid()::text then
    raise exception 'Ungültiges Profilbild.';
  end if;
  insert into public.profiles (id, username, display_name, bio, avatar_path)
    values (auth.uid(), p_username, p_display_name, coalesce(p_bio, ''), p_avatar_path);
  insert into public.profile_private (user_id, birth_date, interests) values (auth.uid(), p_birth_date, coalesce(p_interests, '{}'));
end $$;

drop function if exists public.username_free(text);
create or replace function public.username_free(p_username text) returns text
language sql stable security definer set search_path = '' as $$
  -- 'frei', 'vergeben', 'reserviert' oder 'ungueltig'
  select case
    when lower(btrim(coalesce(p_username, ''))) !~ '^[a-z0-9_.]{3,24}$' or p_username ~ '^[._]' or p_username ~ '[._]$' or p_username ~ '\.\.' then 'ungueltig'
    when exists (select 1 from public.profiles where username = lower(btrim(p_username)) and id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)) then 'vergeben'
    when public.name_reserved(p_username) and not public.is_owner() then 'reserviert'
    else 'frei' end;
$$;

drop function if exists public.am_i_owner();
create or replace function public.am_i_owner() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_owner(auth.uid()); $$;

-- Eigener Sperr-Status für die Sperr-Seite der App (null = nicht gesperrt)
drop function if exists public.my_ban_reason();
create or replace function public.my_ban_reason() returns text
language sql stable security definer set search_path = '' as $$
  select case when p.banned_at is null then null else coalesce(nullif(btrim(p.ban_reason), ''), 'Kein Grund angegeben.') end
  from public.profiles p where p.id = auth.uid(); $$;

-- Eigenes Konto löschen (Dateien löscht die App vorher über den Speicher)
drop function if exists public.delete_my_account();
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.'; end if;
  if public.is_owner(auth.uid()) then
    raise exception 'Das Besitzer-Konto kann in der App nicht gelöscht werden. Ändere zuerst den Besitzer in Supabase.';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ---------------------------------------------------------------------
-- 10) Admin-Funktionen – NUR für das Besitzer-Konto, jede Aktion wird protokolliert
-- ---------------------------------------------------------------------
create or replace function public.require_owner() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner(auth.uid()) then raise exception 'Kein Zugriff. Dieser Bereich ist nur für den Besitzer.'; end if;
end $$;

create or replace function public.admin_write_log(p_action text, p_type text, p_id text, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.admin_log (admin_id, action, target_type, target_id, details) values (auth.uid(), p_action, p_type, p_id, coalesce(p_details, '{}'));
$$;

drop function if exists public.admin_overview();
create or replace function public.admin_overview()
returns table (users bigint, banned bigint, posts bigint, removed_posts bigint, comments bigint, open_reports bigint, priority_reports bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query select
    (select count(*) from public.profiles), (select count(*) from public.profiles where banned_at is not null),
    (select count(*) from public.posts where status = 'aktiv'), (select count(*) from public.posts where status = 'entfernt'),
    (select count(*) from public.comments where status = 'aktiv'),
    (select count(*) from public.reports where status = 'offen'),
    (select count(*) from public.reports where status = 'offen' and priority);
end $$;

drop function if exists public.admin_users(text, int);
create or replace function public.admin_users(p_q text default '', p_limit int default 50)
returns table (id uuid, username text, display_name text, email text, created_at timestamptz, banned_at timestamptz,
               ban_reason text, post_count int, follower_count int, open_reports bigint, is_owner boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query
  select pr.id, pr.username, pr.display_name, u.email::text, pr.created_at, pr.banned_at, pr.ban_reason, pr.post_count, pr.follower_count,
         (select count(*) from public.reports r where r.status = 'offen' and (r.user_id = pr.id
             or r.post_id in (select id from public.posts where author_id = pr.id))),
         public.is_owner(pr.id)
  from public.profiles pr join auth.users u on u.id = pr.id
  where coalesce(p_q, '') = '' or pr.username ilike '%' || p_q || '%' or pr.display_name ilike '%' || p_q || '%' or u.email ilike '%' || p_q || '%'
  order by pr.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

drop function if exists public.admin_posts(text, int);
create or replace function public.admin_posts(p_status text default 'alle', p_limit int default 50)
returns table (id uuid, author_id uuid, username text, kind text, caption text, media_path text, thumb_path text,
               status text, removed_reason text, view_count int, like_count int, comment_count int, created_at timestamptz, open_reports bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query
  select p.id, p.author_id, pr.username, p.kind, p.caption, p.media_path, p.thumb_path, p.status, p.removed_reason,
         p.view_count, p.like_count, p.comment_count, p.created_at,
         (select count(*) from public.reports r where r.post_id = p.id and r.status = 'offen')
  from public.posts p join public.profiles pr on pr.id = p.author_id
  where coalesce(p_status, 'alle') = 'alle' or p.status = p_status
  order by p.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

drop function if exists public.admin_comments(int);
create or replace function public.admin_comments(p_limit int default 50)
returns table (id uuid, post_id uuid, author_id uuid, username text, body text, status text, created_at timestamptz, open_reports bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query
  select c.id, c.post_id, c.author_id, pr.username, c.body, c.status, c.created_at,
         (select count(*) from public.reports r where r.comment_id = c.id and r.status = 'offen')
  from public.comments c join public.profiles pr on pr.id = c.author_id
  order by c.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

drop function if exists public.admin_reports(text, int);
create or replace function public.admin_reports(p_status text default 'offen', p_limit int default 100)
returns table (id uuid, target_type text, reason text, details text, priority boolean, status text, created_at timestamptz,
               reporter_username text, post_id uuid, post_kind text, post_caption text, post_media_path text, post_thumb_path text, post_status text,
               comment_id uuid, comment_body text, comment_status text, user_id uuid, target_username text, target_banned boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query
  select r.id, r.target_type, r.reason, r.details, r.priority, r.status, r.created_at, rp.username,
         r.post_id, p.kind, p.caption, p.media_path, p.thumb_path, p.status,
         r.comment_id, c.body, c.status,
         coalesce(r.user_id, p.author_id, c.author_id), tu.username, tu.banned_at is not null
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  left join public.posts p on p.id = r.post_id
  left join public.comments c on c.id = r.comment_id
  left join public.profiles tu on tu.id = coalesce(r.user_id, p.author_id, c.author_id)
  where coalesce(p_status, 'offen') = 'alle' or r.status = p_status
  order by r.priority desc, r.created_at asc limit least(greatest(coalesce(p_limit, 100), 1), 300);
end $$;

drop function if exists public.admin_remove_post(uuid, text);
create or replace function public.admin_remove_post(p_post uuid, p_reason text)
returns table (media_path text, thumb_path text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Bitte gib einen Grund an.'; end if;
  update public.posts set status = 'entfernt', removed_reason = p_reason where id = p_post;
  if not found then raise exception 'Beitrag nicht gefunden.'; end if;
  update public.reports set status = 'erledigt', handled_at = now(), handled_by = auth.uid() where post_id = p_post and status = 'offen';
  perform public.admin_write_log('beitrag_entfernt', 'beitrag', p_post::text, jsonb_build_object('grund', p_reason));
  return query select p.media_path, p.thumb_path from public.posts p where p.id = p_post;
end $$;

drop function if exists public.admin_restore_post(uuid);
create or replace function public.admin_restore_post(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  if not exists (select 1 from storage.objects o join public.posts p on p.media_path = o.name and o.bucket_id = 'medien' where p.id = p_post) then
    raise exception 'Die Datei dieses Beitrags wurde bereits gelöscht. Wiederherstellen ist nicht möglich.';
  end if;
  update public.posts set status = 'aktiv', removed_reason = null where id = p_post;
  perform public.admin_write_log('beitrag_wiederhergestellt', 'beitrag', p_post::text);
end $$;

drop function if exists public.admin_remove_comment(uuid, text);
create or replace function public.admin_remove_comment(p_comment uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  update public.comments set status = 'entfernt' where id = p_comment;
  if not found then raise exception 'Kommentar nicht gefunden.'; end if;
  update public.reports set status = 'erledigt', handled_at = now(), handled_by = auth.uid() where comment_id = p_comment and status = 'offen';
  perform public.admin_write_log('kommentar_entfernt', 'kommentar', p_comment::text, jsonb_build_object('grund', p_reason));
end $$;

drop function if exists public.admin_ban_user(uuid, text);
create or replace function public.admin_ban_user(p_user uuid, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  if public.is_owner(p_user) then raise exception 'Das Besitzer-Konto kann nicht gesperrt werden.'; end if;
  if coalesce(btrim(p_reason), '') = '' then raise exception 'Bitte gib einen Grund an.'; end if;
  update public.profiles set banned_at = now(), ban_reason = p_reason where id = p_user;
  if not found then raise exception 'Nutzer nicht gefunden.'; end if;
  -- Anmeldung sperren (auch auf allen Geräten nach Ablauf des Zugangs-Tokens)
  update auth.users set banned_until = now() + interval '100 years' where id = p_user;
  delete from auth.sessions where user_id = p_user;
  update public.reports set status = 'erledigt', handled_at = now(), handled_by = auth.uid() where user_id = p_user and status = 'offen';
  perform public.admin_write_log('konto_gesperrt', 'nutzer', p_user::text, jsonb_build_object('grund', p_reason));
end $$;

drop function if exists public.admin_unban_user(uuid);
create or replace function public.admin_unban_user(p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  update public.profiles set banned_at = null, ban_reason = null where id = p_user;
  update auth.users set banned_until = null where id = p_user;
  perform public.admin_write_log('konto_entsperrt', 'nutzer', p_user::text);
end $$;

drop function if exists public.admin_set_report(uuid, text);
create or replace function public.admin_set_report(p_report uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  if p_status not in ('offen', 'erledigt', 'abgelehnt') then raise exception 'Ungültiger Status.'; end if;
  update public.reports set status = p_status, handled_at = case when p_status = 'offen' then null else now() end,
                            handled_by = case when p_status = 'offen' then null else auth.uid() end where id = p_report;
  perform public.admin_write_log('meldung_' || p_status, 'meldung', p_report::text);
end $$;

drop function if exists public.admin_log_list(int);
create or replace function public.admin_log_list(p_limit int default 100)
returns table (id bigint, action text, target_type text, target_id text, details jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query select l.id, l.action, l.target_type, l.target_id, l.details, l.created_at from public.admin_log l
  order by l.id desc limit least(greatest(coalesce(p_limit, 100), 1), 500);
end $$;

-- Protokolliert das Löschen von Dateien durch den Admin (wird von der App nach dem Löschen aufgerufen)
drop function if exists public.admin_log_file_delete(text[]);
create or replace function public.admin_log_file_delete(p_paths text[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  perform public.admin_write_log('dateien_geloescht', 'speicher', null, jsonb_build_object('pfade', p_paths));
end $$;

-- ---------------------------------------------------------------------
-- 11) Zugriffsregeln (Row Level Security) und Rechte
-- ---------------------------------------------------------------------
revoke all on public.profiles, public.profile_private, public.blocks, public.posts, public.post_views, public.likes,
  public.comments, public.shares, public.saves, public.follows, public.notifications, public.reports from anon, authenticated;

-- Profile: lesen dürfen angemeldete Nutzer (nur öffentliche Spalten), ändern nur sich selbst
grant select (id, username, display_name, bio, avatar_path, follower_count, following_count, like_count, post_count, created_at)
  on public.profiles to authenticated;
grant update (username, display_name, bio, avatar_path) on public.profiles to authenticated;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using (banned_at is null or id = auth.uid() or public.is_owner());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() and banned_at is null) with check (id = auth.uid()
    and (avatar_path is null or split_part(avatar_path, '/', 1) = auth.uid()::text));

-- Private Daten: nur man selbst
grant select, update (interests) on public.profile_private to authenticated;
drop policy if exists private_own on public.profile_private;
create policy private_own on public.profile_private for select to authenticated using (user_id = auth.uid());
drop policy if exists private_own_upd on public.profile_private;
create policy private_own_upd on public.profile_private for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Beiträge: lesen über die Feed-Funktionen; direkt nur eigene. Einfügen/Ändern/Löschen nur eigene.
grant select (id, author_id, kind, media_path, thumb_path, caption, hashtags, status, created_at) on public.posts to authenticated;
grant insert (author_id, kind, media_path, thumb_path, width, height, duration_ms, content_hash, caption) on public.posts to authenticated;
grant update (caption) on public.posts to authenticated;
grant delete on public.posts to authenticated;
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select to authenticated using (author_id = auth.uid() or public.is_owner());
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated with check (author_id = auth.uid());
drop policy if exists posts_update on public.posts;
create policy posts_update on public.posts for update to authenticated using (author_id = auth.uid() and status = 'aktiv') with check (author_id = auth.uid());
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete to authenticated using (author_id = auth.uid());

-- Likes / Speichern: eigene setzen und entfernen; eigene lesen
grant select, insert, delete on public.likes, public.saves to authenticated;
drop policy if exists likes_own on public.likes;
create policy likes_own on public.likes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists saves_own on public.saves;
create policy saves_own on public.saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Kommentare: schreiben und eigene löschen (lesen über post_comments)
grant select (id, post_id, author_id, body, status, created_at) on public.comments to authenticated;
grant insert (post_id, author_id, body) on public.comments to authenticated;
grant delete on public.comments to authenticated;
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select to authenticated using (author_id = auth.uid());
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete to authenticated using (author_id = auth.uid());

-- Folgen: eigene setzen/entfernen; lesen eigene Beziehungen
grant select, insert, delete on public.follows to authenticated;
drop policy if exists follows_own on public.follows;
create policy follows_own on public.follows for all to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid()) with check (follower_id = auth.uid());

-- Blockieren: nur eigene Liste
grant select, insert, delete on public.blocks to authenticated;
drop policy if exists blocks_own on public.blocks;
create policy blocks_own on public.blocks for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- Benachrichtigungen: nur eigene lesen, als gelesen markieren, löschen
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for select to authenticated using (recipient_id = auth.uid());
drop policy if exists notifications_own_upd on public.notifications;
create policy notifications_own_upd on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
drop policy if exists notifications_own_del on public.notifications;
create policy notifications_own_del on public.notifications for delete to authenticated using (recipient_id = auth.uid());

-- Meldungen: nur einreichen (lesen kann nur der Besitzer über Admin-Funktionen)
grant insert (reporter_id, target_type, post_id, comment_id, user_id, reason, details) on public.reports to authenticated;
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid());

-- Aufrufe/Teilen nur über Funktionen (kein direkter Zugriff)

-- Funktionen: Standardmäßig niemand, dann gezielt freigeben
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.feed_for_you(int, uuid[]), public.feed_new_here(int, uuid[]),
  public.posts_by_user(uuid, int, timestamptz), public.posts_by_hashtag(text, int), public.my_saved_posts(int),
  public.search_users(text, int), public.search_hashtags(text, int),
  public.post_comments(uuid, int), public.my_stats(), public.my_post_stats(int),
  public.create_profile(text, text, date, text, text[], text), public.username_free(text), public.am_i_owner(), public.my_ban_reason(),
  public.delete_my_account(), public.report_view(uuid, int, boolean), public.report_share(uuid),
  public.admin_overview(), public.admin_users(text, int), public.admin_posts(text, int), public.admin_comments(int),
  public.admin_reports(text, int), public.admin_remove_post(uuid, text), public.admin_restore_post(uuid),
  public.admin_remove_comment(uuid, text), public.admin_ban_user(uuid, text), public.admin_unban_user(uuid),
  public.admin_set_report(uuid, text), public.admin_log_list(int), public.admin_log_file_delete(text[])
to authenticated;
-- Hilfsfunktionen, die in Zugriffsregeln benutzt werden
grant execute on function public.is_owner(uuid), public.is_banned(uuid), public.blocked_between(uuid, uuid),
  public.visible_author(uuid), public.name_key(text), public.name_reserved(text) to authenticated;

-- ---------------------------------------------------------------------
-- 12) Speicher (Storage): Videos, Vorschaubilder, Fotos, Profilbilder
--     Jeder lädt nur in seinen eigenen Ordner (<Nutzer-ID>/…).
--     Öffentliche Dateien mit zufälligen Namen; entfernte Inhalte werden gelöscht.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medien', 'medien', true, 52428800, array['video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp', 'image/jpeg', 'image/png', 'image/webp']),
       ('avatare', 'avatare', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists fame_upload_own on storage.objects;
create policy fame_upload_own on storage.objects for insert to authenticated
  with check (bucket_id in ('medien', 'avatare') and (storage.foldername(name))[1] = auth.uid()::text and not public.is_banned(auth.uid()));
drop policy if exists fame_update_own on storage.objects;
create policy fame_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatare' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatare' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists fame_read_own on storage.objects;
create policy fame_read_own on storage.objects for select to authenticated
  using (bucket_id in ('medien', 'avatare') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_owner()));
drop policy if exists fame_delete_own on storage.objects;
create policy fame_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('medien', 'avatare') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_owner()));

-- ---------------------------------------------------------------------
-- 13) Echtzeit: neue Benachrichtigungen sofort in der App
-- ---------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- =====================================================================
--  14) Version 0.2 „Bühne“
--  Neu: Entdecker (Talentscout), Durchbruch-Meldung, Umfragen in Beiträgen,
--  Challenge der Woche. Wer FAME schon eingerichtet hat, führt NUR diesen
--  Abschnitt aus (am Handy: supabase/handy/update-0.2-teil-*.sql).
--  Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Server-Version: Die App fragt sie ab und zeigt neue Funktionen erst,
-- wenn dieses Update eingespielt ist.
create or replace function public.fame_version() returns int language sql immutable as $$ select 2 $$;

-- Neue Arten von Benachrichtigungen
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('folgen', 'like', 'kommentar', 'entdeckt', 'durchbruch', 'challenge'));
create unique index if not exists notifications_post_event_uq on public.notifications (recipient_id, post_id, type)
  where type in ('entdeckt', 'durchbruch', 'challenge');

-- ---------------------------------------------------------------------
-- 14a) Entdecker: Wer einen Beitrag liked, solange er noch in seiner
--      Testgruppe ist, und der Beitrag schafft danach die Testgruppe,
--      hat ihn „entdeckt“. Gezählt wird nur, was wirklich passiert ist.
-- ---------------------------------------------------------------------
alter table public.likes add column if not exists in_test boolean not null default false;

create table if not exists public.discoveries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.discoveries enable row level security;
revoke all on public.discoveries from anon, authenticated;
create index if not exists discoveries_post_idx on public.discoveries (post_id);

create or replace function public.likes_trg() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid; v text;
begin
  if tg_op = 'INSERT' then
    perform public.require_active_user();
    if new.user_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
    perform public.rate_limit('like', 300, interval '1 hour');
    select author_id, verteilung into a, v from public.posts where id = new.post_id and status = 'aktiv';
    if a is null then raise exception 'Dieser Beitrag ist nicht mehr verfügbar.'; end if;
    if public.blocked_between(a) then raise exception 'Nicht möglich.'; end if;
    -- Vom Server gesetzt, nie von der App: War der Beitrag noch in der Testgruppe?
    new.in_test := (v = 'test' and a <> new.user_id);
    new.created_at := now();
    update public.posts set like_count = like_count + 1 where id = new.post_id;
    update public.profiles set like_count = like_count + 1 where id = a;
    if a <> new.user_id then
      insert into public.notifications (recipient_id, actor_id, type, post_id) values (a, new.user_id, 'like', new.post_id)
      on conflict do nothing;
    end if;
    return new;
  else
    select author_id into a from public.posts where id = old.post_id;
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    update public.profiles set like_count = greatest(like_count - 1, 0) where id = a;
    return old;
  end if;
end $$;
drop trigger if exists likes_ins on public.likes;
drop trigger if exists likes_del on public.likes;
create trigger likes_ins before insert on public.likes for each row execute function public.likes_trg();
create trigger likes_del after delete on public.likes for each row execute function public.likes_trg();

-- Beitrag hat die Testgruppe geschafft: Creator und Entdecker bekommen Bescheid
create or replace function public.celebrate_breakthrough(p_post uuid, p_author uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, actor_id, type, post_id) values (p_author, p_author, 'durchbruch', p_post)
  on conflict do nothing;
  insert into public.discoveries (user_id, post_id)
    select l.user_id, p_post from public.likes l join public.profiles pr on pr.id = l.user_id
    where l.post_id = p_post and l.in_test and l.user_id <> p_author and pr.banned_at is null
  on conflict do nothing;
  insert into public.notifications (recipient_id, actor_id, type, post_id)
    select d.user_id, p_author, 'entdeckt', p_post from public.discoveries d where d.post_id = p_post
  on conflict do nothing;
end $$;

create or replace function public.evaluate_post(p_post uuid) returns void language plpgsql security definer set search_path = '' as $$
declare p public.posts; s real;
begin
  select * into p from public.posts where id = p_post for update;
  if not found then return; end if;
  s := public.post_score(p);
  update public.posts set score = s where id = p_post;
  if p.verteilung in ('test', 'wachsend') and p.view_count >= public.stage_target(p.stage) then
    if s >= 0.30 then
      update public.posts set stage = p.stage + 1, verteilung = 'wachsend' where id = p_post;
      if p.verteilung = 'test' and p.status = 'aktiv' then perform public.celebrate_breakthrough(p_post, p.author_id); end if;
    else
      update public.posts set verteilung = 'ruhend' where id = p_post;
    end if;
  end if;
end $$;

-- Eigene Entdecker-Zahlen: Entdeckungen, laufende Tipps, ausgewertete Tipps
drop function if exists public.my_scout_stats();
create or replace function public.my_scout_stats()
returns table (discoveries bigint, tips_open bigint, tips_done bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.discoveries d join public.posts p on p.id = d.post_id
       where d.user_id = auth.uid() and p.status = 'aktiv'),
    (select count(*) from public.likes l join public.posts p on p.id = l.post_id
       where l.user_id = auth.uid() and l.in_test and p.status = 'aktiv' and p.verteilung = 'test'),
    (select count(*) from public.likes l join public.posts p on p.id = l.post_id
       where l.user_id = auth.uid() and l.in_test and p.status = 'aktiv' and p.verteilung <> 'test');
$$;

drop function if exists public.discovered_posts(int);
create or replace function public.discovered_posts(p_limit int default 60)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select d.post_id from public.discoveries d join public.posts p on p.id = d.post_id
  where d.user_id = auth.uid() and p.status = 'aktiv' and public.visible_author(p.author_id)
  order by d.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 100);
$$;

-- ---------------------------------------------------------------------
-- 14b) Umfragen: Der Creator stellt beim Hochladen eine Frage mit 2–4
--      Antworten. Jedes Konto stimmt einmal ab. Die Zahlen sind echt.
-- ---------------------------------------------------------------------
create table if not exists public.polls (
  post_id uuid primary key references public.posts (id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 100 and question !~ '[\r\n]'),
  options text[] not null check (cardinality(options) between 2 and 4),
  created_at timestamptz not null default now()
);
alter table public.polls enable row level security;
revoke all on public.polls from anon, authenticated;

create table if not exists public.poll_votes (
  post_id uuid not null references public.polls (post_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null check (choice between 1 and 4),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;

create or replace function public.poll_state(p_post uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'question', pl.question,
    'options', to_jsonb(pl.options),
    'counts', (select coalesce(jsonb_agg(coalesce(c.n, 0) order by i.i), '[]'::jsonb)
               from generate_subscripts(pl.options, 1) i (i)
               left join (select v.choice, count(*) n from public.poll_votes v where v.post_id = pl.post_id group by v.choice) c
                 on c.choice = i.i),
    'mine', (select v.choice from public.poll_votes v where v.post_id = pl.post_id and v.user_id = auth.uid()))
  from public.polls pl where pl.post_id = p_post;
$$;

drop function if exists public.add_poll(uuid, text, text[]);
create or replace function public.add_poll(p_post uuid, p_question text, p_options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.posts; opts text[]; q text := btrim(coalesce(p_question, ''));
begin
  perform public.require_active_user();
  perform public.rate_limit('umfrage', 30, interval '24 hours');
  select * into p from public.posts where id = p_post;
  if not found or p.author_id <> auth.uid() then raise exception 'Nicht erlaubt.'; end if;
  if p.created_at < now() - interval '15 minutes' then
    raise exception 'Eine Umfrage kann nur direkt beim Hochladen hinzugefügt werden.';
  end if;
  if char_length(q) not between 1 and 100 or q ~ '[\r\n]' then raise exception 'Die Frage muss 1 bis 100 Zeichen haben.'; end if;
  select array_agg(btrim(o) order by i) into opts from unnest(p_options) with ordinality t (o, i) where btrim(coalesce(o, '')) <> '';
  if coalesce(cardinality(opts), 0) not between 2 and 4 then raise exception 'Eine Umfrage braucht 2 bis 4 Antworten.'; end if;
  if exists (select 1 from unnest(opts) o where char_length(o) > 40 or o ~ '[\r\n]') then
    raise exception 'Jede Antwort darf höchstens 40 Zeichen haben.';
  end if;
  if (select count(distinct lower(o)) from unnest(opts) o) <> cardinality(opts) then
    raise exception 'Die Antworten müssen unterschiedlich sein.';
  end if;
  if exists (select 1 from public.polls where post_id = p_post) then raise exception 'Dieser Beitrag hat schon eine Umfrage.'; end if;
  insert into public.polls (post_id, question, options) values (p_post, q, opts);
end $$;

drop function if exists public.vote_poll(uuid, int);
create or replace function public.vote_poll(p_post uuid, p_choice int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a uuid; n int;
begin
  perform public.require_active_user();
  perform public.rate_limit('abstimmen', 300, interval '1 hour');
  select p.author_id, cardinality(pl.options) into a, n
  from public.posts p join public.polls pl on pl.post_id = p.id where p.id = p_post and p.status = 'aktiv';
  if a is null then raise exception 'Diese Umfrage gibt es nicht mehr.'; end if;
  if a = auth.uid() then raise exception 'Bei deiner eigenen Umfrage kannst du nicht abstimmen.'; end if;
  if not public.visible_author(a) then raise exception 'Nicht möglich.'; end if;
  if p_choice is null or p_choice < 1 or p_choice > n then raise exception 'Ungültige Antwort.'; end if;
  insert into public.poll_votes (post_id, user_id, choice) values (p_post, auth.uid(), p_choice) on conflict do nothing;
  return public.poll_state(p_post);
end $$;

-- Beitragszeilen für die App (jetzt mit Testgruppe und Umfrage)
drop function if exists public.post_rows(uuid[]);
create or replace function public.post_rows(p_ids uuid[])
returns table (
  id uuid, author_id uuid, kind text, media_path text, thumb_path text, width int, height int, duration_ms int,
  caption text, hashtags text[], created_at timestamptz,
  view_count int, like_count int, comment_count int, share_count int, save_count int,
  username text, display_name text, avatar_path text, author_is_owner boolean, author_followers int,
  liked boolean, saved boolean, following boolean, ord int, in_test boolean, poll jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, p.kind, p.media_path, p.thumb_path, p.width, p.height, p.duration_ms,
         p.caption, p.hashtags, p.created_at,
         p.view_count, p.like_count, p.comment_count, p.share_count, p.save_count,
         pr.username, pr.display_name, pr.avatar_path, public.is_owner(pr.id), pr.follower_count,
         exists (select 1 from public.likes l where l.post_id = p.id and l.user_id = auth.uid()),
         exists (select 1 from public.saves s where s.post_id = p.id and s.user_id = auth.uid()),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id),
         x.ord::int, p.verteilung = 'test', public.poll_state(p.id)
  from unnest(p_ids) with ordinality x (pid, ord)
  join public.posts p on p.id = x.pid
  join public.profiles pr on pr.id = p.author_id
  where p.status = 'aktiv' and public.visible_author(p.author_id)
  order by x.ord;
$$;

-- ---------------------------------------------------------------------
-- 14c) Challenge der Woche: Der Besitzer startet ein Thema mit Hashtag.
--      Mitmachen = Beitrag mit dem Hashtag im Zeitraum. Am Ende zählen
--      echte Zahlen (Zu-Ende-Schauen, Likes, Kommentare …), höchstens
--      ein Platz pro Creator, mindestens 3 echte Aufrufe.
-- ---------------------------------------------------------------------
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 3 and 60 and title !~ '[\r\n]'),
  hashtag text not null check (hashtag ~ '^[[:alnum:]_]{2,30}$' and hashtag = lower(hashtag)),
  description text not null default '' check (char_length(description) <= 300),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
alter table public.challenges enable row level security;
revoke all on public.challenges from anon, authenticated;
create index if not exists challenges_time_idx on public.challenges (ends_at desc);

create table if not exists public.challenge_results (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  place smallint not null check (place between 1 and 3),
  post_id uuid not null references public.posts (id) on delete cascade,
  primary key (challenge_id, place)
);
alter table public.challenge_results enable row level security;
revoke all on public.challenge_results from anon, authenticated;

create or replace function public.challenge_entry_ok(c public.challenges, p public.posts) returns boolean
language sql stable set search_path = '' as $$
  select p.status = 'aktiv' and p.hashtags @> array[c.hashtag] and p.created_at >= c.starts_at and p.created_at < c.ends_at
     and not public.is_banned(p.author_id);
$$;

create or replace function public.finalize_challenge(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = p_id for update;
  if not found or c.finalized_at is not null or c.ends_at > now() then return; end if;
  insert into public.challenge_results (challenge_id, place, post_id)
  select c.id, r.rn::smallint, r.id from (
    select b.id, row_number() over (order by b.score desc, b.like_count desc, b.view_count desc, b.created_at asc) as rn
    from (
      select distinct on (p.author_id) p.id, p.score, p.like_count, p.view_count, p.created_at
      from public.posts p
      where public.challenge_entry_ok(c, p) and p.view_count >= 3
      order by p.author_id, p.score desc, p.like_count desc, p.view_count desc, p.created_at asc
    ) b
  ) r where r.rn <= 3
  on conflict do nothing;
  insert into public.notifications (recipient_id, actor_id, type, post_id)
    select p.author_id, p.author_id, 'challenge', r.post_id
    from public.challenge_results r join public.posts p on p.id = r.post_id where r.challenge_id = c.id
  on conflict do nothing;
  update public.challenges set finalized_at = now() where id = c.id;
end $$;

drop function if exists public.challenge_info(uuid);
create or replace function public.challenge_info(p_id uuid)
returns table (id uuid, title text, hashtag text, description text, starts_at timestamptz, ends_at timestamptz,
               entries bigint, my_entries bigint, running boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_active_user();
  perform public.finalize_challenge(p_id);
  return query
  select c.id, c.title, c.hashtag, c.description, c.starts_at, c.ends_at,
         (select count(*) from public.posts p where public.challenge_entry_ok(c, p)),
         (select count(*) from public.posts p where public.challenge_entry_ok(c, p) and p.author_id = auth.uid()),
         c.starts_at <= now() and c.ends_at > now()
  from public.challenges c where c.id = p_id;
end $$;

-- Laufende Challenge, sonst die zuletzt beendete (bis 7 Tage danach, mit Ergebnis)
drop function if exists public.current_challenge();
create or replace function public.current_challenge()
returns table (id uuid, title text, hashtag text, description text, starts_at timestamptz, ends_at timestamptz,
               entries bigint, my_entries bigint, running boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare cid uuid;
begin
  perform public.require_active_user();
  select c.id into cid from public.challenges c where c.starts_at <= now() and c.ends_at > now() order by c.starts_at desc limit 1;
  if cid is null then
    select c.id into cid from public.challenges c where c.ends_at <= now() and c.ends_at > now() - interval '7 days'
    order by c.ends_at desc limit 1;
  end if;
  if cid is null then return; end if;
  return query select * from public.challenge_info(cid);
end $$;

drop function if exists public.challenge_posts(uuid, text, int);
create or replace function public.challenge_posts(p_id uuid, p_sort text default 'top', p_limit int default 30)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.challenges c join public.posts p on public.challenge_entry_ok(c, p)
  where c.id = p_id and public.visible_author(p.author_id)
  order by case when p_sort = 'neu' then extract(epoch from p.created_at) else 0 end desc,
           p.score desc, p.like_count desc, p.view_count desc, p.created_at asc
  limit least(greatest(coalesce(p_limit, 30), 1), 60);
$$;

drop function if exists public.challenge_winners(uuid);
create or replace function public.challenge_winners(p_id uuid)
returns table (place smallint, post_id uuid) language sql stable security definer set search_path = '' as $$
  select r.place, r.post_id from public.challenge_results r join public.posts p on p.id = r.post_id
  where r.challenge_id = p_id and p.status = 'aktiv' and public.visible_author(p.author_id)
  order by r.place;
$$;

-- Admin: Challenge starten, vorzeitig beenden, Liste
drop function if exists public.admin_start_challenge(text, text, text, int);
create or replace function public.admin_start_challenge(p_title text, p_hashtag text, p_description text, p_days int)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t text := lower(btrim(replace(coalesce(p_hashtag, ''), '#', ''))); nid uuid;
begin
  perform public.require_owner();
  if exists (select 1 from public.challenges where starts_at <= now() and ends_at > now()) then
    raise exception 'Es läuft schon eine Challenge. Beende sie zuerst.';
  end if;
  if t !~ '^[[:alnum:]_]{2,30}$' then raise exception 'Der Hashtag darf nur Buchstaben, Ziffern und _ enthalten (2–30 Zeichen).'; end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 3 and 60 then raise exception 'Der Titel muss 3 bis 60 Zeichen haben.'; end if;
  if coalesce(p_days, 0) not between 1 and 14 then raise exception 'Eine Challenge dauert 1 bis 14 Tage.'; end if;
  insert into public.challenges (title, hashtag, description, starts_at, ends_at)
  values (btrim(p_title), t, btrim(coalesce(p_description, '')), now(), now() + make_interval(days => p_days))
  returning id into nid;
  perform public.admin_write_log('challenge_gestartet', 'challenge', nid::text, jsonb_build_object('titel', btrim(p_title), 'hashtag', t, 'tage', p_days));
  return nid;
end $$;

drop function if exists public.admin_end_challenge(uuid);
create or replace function public.admin_end_challenge(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_owner();
  update public.challenges set ends_at = now() where id = p_id and ends_at > now() and starts_at <= now();
  if not found then raise exception 'Diese Challenge läuft nicht (mehr).'; end if;
  perform public.finalize_challenge(p_id);
  perform public.admin_write_log('challenge_beendet', 'challenge', p_id::text);
end $$;

drop function if exists public.admin_challenges(int);
create or replace function public.admin_challenges(p_limit int default 20)
returns table (id uuid, title text, hashtag text, starts_at timestamptz, ends_at timestamptz, entries bigint, running boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.require_owner();
  return query select c.id, c.title, c.hashtag, c.starts_at, c.ends_at,
    (select count(*) from public.posts p where public.challenge_entry_ok(c, p)), c.starts_at <= now() and c.ends_at > now()
  from public.challenges c order by c.created_at desc limit least(greatest(coalesce(p_limit, 20), 1), 100);
end $$;

-- ---------------------------------------------------------------------
-- 14d) Profil und Benachrichtigungen (mit Entdeckungen und Challenge-Platz)
-- ---------------------------------------------------------------------
drop function if exists public.profile_view(text);
create or replace function public.profile_view(p_username text)
returns table (id uuid, username text, display_name text, bio text, avatar_path text, is_owner boolean,
               follower_count int, following_count int, like_count int, post_count int, created_at timestamptz,
               i_follow boolean, i_blocked boolean, is_me boolean, discoveries bigint)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, public.is_owner(pr.id),
         pr.follower_count, pr.following_count, pr.like_count, pr.post_count, pr.created_at,
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = pr.id),
         exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = pr.id),
         pr.id = auth.uid(),
         (select count(*) from public.discoveries d join public.posts p on p.id = d.post_id where d.user_id = pr.id and p.status = 'aktiv')
  from public.profiles pr
  where pr.username = lower(btrim(p_username))
    and (pr.banned_at is null or public.is_owner() or pr.id = auth.uid())
    and not exists (select 1 from public.blocks b where b.blocker_id = pr.id and b.blocked_id = auth.uid());
$$;

drop function if exists public.my_notifications(int);
create or replace function public.my_notifications(p_limit int default 50)
returns table (id bigint, type text, created_at timestamptz, read_at timestamptz, post_id uuid, comment_body text,
               actor_id uuid, username text, display_name text, avatar_path text, actor_is_owner boolean, thumb_path text, media_path text,
               post_kind text, place int, challenge_tag text)
language sql stable security definer set search_path = '' as $$
  select n.id, n.type, n.created_at, n.read_at, n.post_id, c.body, n.actor_id, pr.username, pr.display_name, pr.avatar_path,
         public.is_owner(pr.id), p.thumb_path, p.media_path, p.kind, ch.place::int, ch.hashtag
  from public.notifications n
  join public.profiles pr on pr.id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.comments c on c.id = n.comment_id
  left join lateral (
    select r.place, cc.hashtag from public.challenge_results r join public.challenges cc on cc.id = r.challenge_id
    where n.type = 'challenge' and r.post_id = n.post_id order by cc.ends_at desc limit 1
  ) ch on true
  where n.recipient_id = auth.uid() and pr.banned_at is null and not public.blocked_between(n.actor_id)
  order by n.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- ---------------------------------------------------------------------
-- 14e) Rechte für Version 0.2: erst allen entziehen, dann gezielt freigeben
-- ---------------------------------------------------------------------
revoke execute on function
  public.fame_version(), public.likes_trg(), public.celebrate_breakthrough(uuid, uuid), public.evaluate_post(uuid),
  public.my_scout_stats(), public.discovered_posts(int), public.poll_state(uuid), public.add_poll(uuid, text, text[]),
  public.vote_poll(uuid, int), public.post_rows(uuid[]), public.challenge_entry_ok(public.challenges, public.posts),
  public.finalize_challenge(uuid), public.challenge_info(uuid), public.current_challenge(), public.challenge_posts(uuid, text, int),
  public.challenge_winners(uuid), public.admin_start_challenge(text, text, text, int), public.admin_end_challenge(uuid),
  public.admin_challenges(int), public.profile_view(text), public.my_notifications(int)
from public, anon, authenticated;
grant execute on function public.fame_version() to anon, authenticated;
grant execute on function
  public.my_scout_stats(), public.discovered_posts(int), public.add_poll(uuid, text, text[]), public.vote_poll(uuid, int),
  public.post_rows(uuid[]), public.challenge_info(uuid), public.current_challenge(), public.challenge_posts(uuid, text, int),
  public.challenge_winners(uuid), public.admin_start_challenge(text, text, text, int), public.admin_end_challenge(uuid),
  public.admin_challenges(int), public.profile_view(text), public.my_notifications(int)
to authenticated;

-- Fertig. Nächster Schritt: README → „Besitzer eintragen“.
