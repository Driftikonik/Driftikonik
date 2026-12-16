-- FAME Datenbank · Teil 3 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
