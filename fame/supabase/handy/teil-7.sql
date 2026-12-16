-- FAME Datenbank · Teil 7 von 9
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 9.
-- Automatisch aus supabase/schema.sql erzeugt (tools/split-schema.mjs). Nicht von Hand ändern.

create policy fame_upload_own on storage.objects for insert to authenticated
  with check (bucket_id in ('medien', 'avatare') and (storage.foldername(name))[1] = auth.uid()::text and not public.is_banned(auth.uid()));
drop policy if exists fame_update_own on storage.objects;
create policy fame_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatare' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatare' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists fame_read_own on storage.objects;
create policy fame_read_own on storage.objects for select to authenticated
  using (bucket_id in ('medien', 'avatare') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_owner()));
drop policy if exists fame_delete_own on storage.objects;
create policy fame_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('medien', 'avatare') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_owner()));

-- ---------------------------------------------------------------------
-- 13) Echtzeit: neue Benachrichtigungen sofort in der App
-- ---------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

-- =====================================================================
--  14) Version 0.2 „Bühne“
--  Neu: Entdecker (Talentscout), Durchbruch-Meldung, Umfragen in Beiträgen,
--  Challenge der Woche. Wer FAME schon eingerichtet hat, führt NUR diesen
--  Abschnitt aus (am Handy: supabase/handy/update-0.2-teil-*.sql).
--  Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Server-Version: Die App fragt sie ab und zeigt neue Funktionen erst,
-- wenn dieses Update eingespielt ist.
create or replace function public.fame_version() returns int language sql immutable as $$ select 2 $$;

-- Neue Arten von Benachrichtigungen
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('folgen', 'like', 'kommentar', 'entdeckt', 'durchbruch', 'challenge'));
create unique index if not exists notifications_post_event_uq on public.notifications (recipient_id, post_id, type)
  where type in ('entdeckt', 'durchbruch', 'challenge');

-- ---------------------------------------------------------------------
-- 14a) Entdecker: Wer einen Beitrag liked, solange er noch in seiner
--      Testgruppe ist, und der Beitrag schafft danach die Testgruppe,
--      hat ihn „entdeckt“. Gezählt wird nur, was wirklich passiert ist.
-- ---------------------------------------------------------------------
alter table public.likes add column if not exists in_test boolean not null default false;

create table if not exists public.discoveries (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
alter table public.discoveries enable row level security;
revoke all on public.discoveries from anon, authenticated;
create index if not exists discoveries_post_idx on public.discoveries (post_id);

create or replace function public.likes_trg() returns trigger language plpgsql security definer set search_path = '' as $$
declare a uuid; v text;
begin
  if tg_op = 'INSERT' then
    perform public.require_active_user();
    if new.user_id is distinct from auth.uid() then raise exception 'Nicht erlaubt.'; end if;
    perform public.rate_limit('like', 300, interval '1 hour');
    select author_id, verteilung into a, v from public.posts where id = new.post_id and status = 'aktiv';
    if a is null then raise exception 'Dieser Beitrag ist nicht mehr verfügbar.'; end if;
    if public.blocked_between(a) then raise exception 'Nicht möglich.'; end if;
    -- Vom Server gesetzt, nie von der App: War der Beitrag noch in der Testgruppe?
    new.in_test := (v = 'test' and a <> new.user_id);
    new.created_at := now();
    update public.posts set like_count = like_count + 1 where id = new.post_id;
    update public.profiles set like_count = like_count + 1 where id = a;
    if a <> new.user_id then
      insert into public.notifications (recipient_id, actor_id, type, post_id) values (a, new.user_id, 'like', new.post_id)
      on conflict do nothing;
    end if;
    return new;
  else
    select author_id into a from public.posts where id = old.post_id;
    update public.posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
    update public.profiles set like_count = greatest(like_count - 1, 0) where id = a;
    return old;
  end if;
end $$;
drop trigger if exists likes_ins on public.likes;
drop trigger if exists likes_del on public.likes;
create trigger likes_ins before insert on public.likes for each row execute function public.likes_trg();
create trigger likes_del after delete on public.likes for each row execute function public.likes_trg();

-- Beitrag hat die Testgruppe geschafft: Creator und Entdecker bekommen Bescheid
create or replace function public.celebrate_breakthrough(p_post uuid, p_author uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, actor_id, type, post_id) values (p_author, p_author, 'durchbruch', p_post)
  on conflict do nothing;
  insert into public.discoveries (user_id, post_id)
    select l.user_id, p_post from public.likes l join public.profiles pr on pr.id = l.user_id
    where l.post_id = p_post and l.in_test and l.user_id <> p_author and pr.banned_at is null
  on conflict do nothing;
  insert into public.notifications (recipient_id, actor_id, type, post_id)
    select d.user_id, p_author, 'entdeckt', p_post from public.discoveries d where d.post_id = p_post
  on conflict do nothing;
end $$;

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
      if p.verteilung = 'test' and p.status = 'aktiv' then perform public.celebrate_breakthrough(p_post, p.author_id); end if;
    else
      update public.posts set verteilung = 'ruhend' where id = p_post;
    end if;
  end if;
end $$;

-- Eigene Entdecker-Zahlen: Entdeckungen, laufende Tipps, ausgewertete Tipps
drop function if exists public.my_scout_stats();
create or replace function public.my_scout_stats()
returns table (discoveries bigint, tips_open bigint, tips_done bigint)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from public.discoveries d join public.posts p on p.id = d.post_id
       where d.user_id = auth.uid() and p.status = 'aktiv'),
    (select count(*) from public.likes l join public.posts p on p.id = l.post_id
       where l.user_id = auth.uid() and l.in_test and p.status = 'aktiv' and p.verteilung = 'test'),
    (select count(*) from public.likes l join public.posts p on p.id = l.post_id
       where l.user_id = auth.uid() and l.in_test and p.status = 'aktiv' and p.verteilung <> 'test');
$$;

drop function if exists public.discovered_posts(int);
create or replace function public.discovered_posts(p_limit int default 60)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select d.post_id from public.discoveries d join public.posts p on p.id = d.post_id
  where d.user_id = auth.uid() and p.status = 'aktiv' and public.visible_author(p.author_id)
  order by d.created_at desc limit least(greatest(coalesce(p_limit, 60), 1), 100);
$$;

-- ---------------------------------------------------------------------
-- 14b) Umfragen: Der Creator stellt beim Hochladen eine Frage mit 2–4
--      Antworten. Jedes Konto stimmt einmal ab. Die Zahlen sind echt.
-- ---------------------------------------------------------------------
create table if not exists public.polls (
  post_id uuid primary key references public.posts (id) on delete cascade,
  question text not null check (char_length(btrim(question)) between 1 and 100 and question !~ '[\r\n]'),
  options text[] not null check (cardinality(options) between 2 and 4),
  created_at timestamptz not null default now()
);
alter table public.polls enable row level security;
revoke all on public.polls from anon, authenticated;

create table if not exists public.poll_votes (
  post_id uuid not null references public.polls (post_id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  choice smallint not null check (choice between 1 and 4),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;
revoke all on public.poll_votes from anon, authenticated;

create or replace function public.poll_state(p_post uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'question', pl.question,
    'options', to_jsonb(pl.options),
    'counts', (select coalesce(jsonb_agg(coalesce(c.n, 0) order by i.i), '[]'::jsonb)
               from generate_subscripts(pl.options, 1) i (i)
               left join (select v.choice, count(*) n from public.poll_votes v where v.post_id = pl.post_id group by v.choice) c
                 on c.choice = i.i),
    'mine', (select v.choice from public.poll_votes v where v.post_id = pl.post_id and v.user_id = auth.uid()))
  from public.polls pl where pl.post_id = p_post;
$$;

drop function if exists public.add_poll(uuid, text, text[]);
create or replace function public.add_poll(p_post uuid, p_question text, p_options text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.posts; opts text[]; q text := btrim(coalesce(p_question, ''));
begin
  perform public.require_active_user();
  perform public.rate_limit('umfrage', 30, interval '24 hours');
  select * into p from public.posts where id = p_post;
  if not found or p.author_id <> auth.uid() then raise exception 'Nicht erlaubt.'; end if;
  if p.created_at < now() - interval '15 minutes' then
    raise exception 'Eine Umfrage kann nur direkt beim Hochladen hinzugefügt werden.';
  end if;
  if char_length(q) not between 1 and 100 or q ~ '[\r\n]' then raise exception 'Die Frage muss 1 bis 100 Zeichen haben.'; end if;
  select array_agg(btrim(o) order by i) into opts from unnest(p_options) with ordinality t (o, i) where btrim(coalesce(o, '')) <> '';
  if coalesce(cardinality(opts), 0) not between 2 and 4 then raise exception 'Eine Umfrage braucht 2 bis 4 Antworten.'; end if;
  if exists (select 1 from unnest(opts) o where char_length(o) > 40 or o ~ '[\r\n]') then
    raise exception 'Jede Antwort darf höchstens 40 Zeichen haben.';
  end if;
  if (select count(distinct lower(o)) from unnest(opts) o) <> cardinality(opts) then
    raise exception 'Die Antworten müssen unterschiedlich sein.';
  end if;
  if exists (select 1 from public.polls where post_id = p_post) then raise exception 'Dieser Beitrag hat schon eine Umfrage.'; end if;
  insert into public.polls (post_id, question, options) values (p_post, q, opts);
end $$;
