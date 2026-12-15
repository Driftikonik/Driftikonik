-- FAME Datenbank · Teil 4 von 7
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 7.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
    else
      update public.posts set verteilung = 'ruhend' where id = p_post;
    end if;
  end if;
end $$;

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
drop function if exists public.post_rows(uuid[]);

create or replace function public.post_rows(p_ids uuid[])
returns table (
  id uuid, author_id uuid, kind text, media_path text, thumb_path text, width int, height int, duration_ms int,
  caption text, hashtags text[], created_at timestamptz,
  view_count int, like_count int, comment_count int, share_count int, save_count int,
  username text, display_name text, avatar_path text, author_is_owner boolean, author_followers int,
  liked boolean, saved boolean, following boolean, ord int)
language sql stable security definer set search_path = '' as $$
  select p.id, p.author_id, p.kind, p.media_path, p.thumb_path, p.width, p.height, p.duration_ms,
         p.caption, p.hashtags, p.created_at,
         p.view_count, p.like_count, p.comment_count, p.share_count, p.save_count,
         pr.username, pr.display_name, pr.avatar_path, public.is_owner(pr.id), pr.follower_count,
         exists (select 1 from public.likes l where l.post_id = p.id and l.user_id = auth.uid()),
         exists (select 1 from public.saves s where s.post_id = p.id and s.user_id = auth.uid()),
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = p.author_id),
         x.ord::int
  from unnest(p_ids) with ordinality x (pid, ord)
  join public.posts p on p.id = x.pid
  join public.profiles pr on pr.id = p.author_id
  where p.status = 'aktiv' and public.visible_author(p.author_id)
  order by x.ord;
$$;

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

-- Profil ansehen (öffentliche Felder, Besitzer-Symbol kommt vom Server)
drop function if exists public.profile_view(text);
create or replace function public.profile_view(p_username text)
returns table (id uuid, username text, display_name text, bio text, avatar_path text, is_owner boolean,
               follower_count int, following_count int, like_count int, post_count int, created_at timestamptz,
               i_follow boolean, i_blocked boolean, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select pr.id, pr.username, pr.display_name, pr.bio, pr.avatar_path, public.is_owner(pr.id),
         pr.follower_count, pr.following_count, pr.like_count, pr.post_count, pr.created_at,
         exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.followee_id = pr.id),
         exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = pr.id),
         pr.id = auth.uid()
  from public.profiles pr
  where pr.username = lower(btrim(p_username))
    and (pr.banned_at is null or public.is_owner() or pr.id = auth.uid())
    and not exists (select 1 from public.blocks b where b.blocker_id = pr.id and b.blocked_id = auth.uid());
$$;

drop function if exists public.search_users(text, int);
