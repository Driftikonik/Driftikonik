-- FAME Datenbank · Teil 5 von 7
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 7.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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

drop function if exists public.my_notifications(int);
create or replace function public.my_notifications(p_limit int default 50)
returns table (id bigint, type text, created_at timestamptz, read_at timestamptz, post_id uuid, comment_body text,
               actor_id uuid, username text, display_name text, avatar_path text, actor_is_owner boolean, thumb_path text, media_path text, post_kind text)
language sql stable security definer set search_path = '' as $$
  select n.id, n.type, n.created_at, n.read_at, n.post_id, c.body, n.actor_id, pr.username, pr.display_name, pr.avatar_path,
         public.is_owner(pr.id), p.thumb_path, p.media_path, p.kind
  from public.notifications n
  join public.profiles pr on pr.id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.comments c on c.id = n.comment_id
  where n.recipient_id = auth.uid() and pr.banned_at is null and not public.blocked_between(n.actor_id)
  order by n.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100);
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
