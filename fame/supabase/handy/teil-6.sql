-- FAME Datenbank · Teil 6 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
