-- Nur für den lokalen Supabase-Ersatz: Änderungen an Realtime-Tabellen per NOTIFY melden
create or replace function public._mock_notify() returns trigger language plpgsql security definer as $$
begin
  perform pg_notify('mock_changes', json_build_object('table', tg_table_name, 'type', tg_op, 'record', row_to_json(new), 'old', case when tg_op = 'UPDATE' then row_to_json(old) else null end)::text);
  return null;
end $$;
do $$ declare t record; begin
  for t in select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' loop
    execute format('drop trigger if exists _mock_rt on public.%I', t.tablename);
    execute format('create trigger _mock_rt after insert or update on public.%I for each row execute function public._mock_notify()', t.tablename);
  end loop;
end $$;
