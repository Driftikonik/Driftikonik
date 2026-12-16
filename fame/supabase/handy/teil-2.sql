-- FAME Datenbank · Teil 2 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
