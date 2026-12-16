-- FAME Datenbank · Teil 4 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
