-- FAME Update 0.2 · Teil 3 von 3
-- NUR für eine schon eingerichtete FAME-Datenbank (Teil 1–9 wurden früher ausgeführt).
-- Der Reihe nach ausführen: Teil 1 bis Teil 3. Darf mehrfach ausgeführt werden.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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

