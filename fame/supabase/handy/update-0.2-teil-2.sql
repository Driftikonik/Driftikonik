-- FAME Update 0.2 · Teil 2 von 3
-- NUR für eine schon eingerichtete FAME-Datenbank (Teil 1–9 wurden früher ausgeführt).
-- Der Reihe nach ausführen: Teil 1 bis Teil 3. Darf mehrfach ausgeführt werden.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
