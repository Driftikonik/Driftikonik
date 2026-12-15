-- FAME Datenbank · Teil 6 von 7
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 7.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
