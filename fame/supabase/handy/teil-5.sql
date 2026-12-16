-- FAME Datenbank · Teil 5 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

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
