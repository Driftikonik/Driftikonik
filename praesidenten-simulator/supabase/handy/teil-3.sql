-- Präsidenten-Simulator Datenbank · Teil 3 von 3
-- Der Reihe nach ausführen: erst Teil 1, dann Teil 2 … bis Teil 3.
-- Automatisch aus supabase/setup.sql erzeugt (tools/split-setup.mjs). Nicht von Hand ändern.

create policy ps_server_read on public.server_state for select to anon, authenticated using (true);
create policy ps_server_admin on public.server_state for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_events_read on public.admin_events for select to authenticated using (target = 'all' or target = auth.uid()::text or public.is_admin());
create policy ps_events_admin on public.admin_events for insert to authenticated with check (public.is_admin());

create policy ps_bans_read on public.bans for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_bans_admin on public.bans for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_warn_read on public.warnings for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_warn_admin on public.warnings for insert to authenticated with check (public.is_admin());

create policy ps_klipp_read on public.klipp_posts for select to authenticated using (not deleted or user_id = auth.uid() or public.is_admin());
create policy ps_klipp_own on public.klipp_posts for insert to authenticated with check (user_id = auth.uid());
create policy ps_klipp_admin on public.klipp_posts for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ps_trends_read on public.trends for select to authenticated using (true);
create policy ps_trends_admin on public.trends for insert to authenticated with check (public.is_admin());

create policy ps_tickets_read on public.tickets for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_tickets_ins on public.tickets for insert to authenticated with check (user_id = auth.uid());
create policy ps_tickets_upd on public.tickets for update to authenticated using (user_id = auth.uid() or public.is_admin());

create policy ps_tmsg_read on public.ticket_messages for select to authenticated using (
  public.is_admin() or exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = auth.uid()));
create policy ps_tmsg_ins on public.ticket_messages for insert to authenticated with check (
  sender = auth.uid() and (
    (is_admin and public.is_admin()) or
    (not is_admin and exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = auth.uid()))));

create policy ps_elect_read on public.elections for select to authenticated using (true);
create policy ps_cand_read on public.candidates for select to authenticated using (true);
create policy ps_votes_own on public.votes for select to authenticated using (voter = auth.uid() or public.is_admin());
-- Kandidaturen und Stimmen nur über run_for_office / cast_vote (security definer)

-- Admin-Seite: Live-Status, Aktionen, Meldungen, Testkonten
create policy ps_live_read on public.live_status for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_live_ins on public.live_status for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_live_upd on public.live_status for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_live_del on public.live_status for delete to authenticated using (public.is_admin());
create policy ps_alog_read on public.action_log for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_alog_ins on public.action_log for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_alog_del on public.action_log for delete to authenticated using (public.is_admin());
create policy ps_rep_read on public.reports for select to authenticated using (reporter = auth.uid() or public.is_admin());
create policy ps_rep_ins on public.reports for insert to authenticated with check (reporter = auth.uid() and not public.is_banned(auth.uid()));
create policy ps_rep_upd on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy ps_test_read on public.test_accounts for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy ps_test_admin on public.test_accounts for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Verwarnungen und Verdachtsfälle löschen (Admin-Seite)
create policy ps_warn_del on public.warnings for delete to authenticated using (public.is_admin());
create policy ps_susp_del on public.suspicions for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- TABELLEN-RECHTE (GRANTs) – nötig für neue Supabase-Projekte, die neuen Tabellen
-- keine Rechte mehr automatisch geben. Ohne sie antwortet die Web-API mit
-- „permission denied for table …“ (Bericht V-14). Jede Tabelle bekommt nur die
-- Befehle, für die es oben eine Policy gibt; welche ZEILEN erlaubt sind,
-- entscheiden weiterhin die Policies (RLS). Erst alles entziehen, dann genau vergeben:
-- so sind alte Projekte (alle Rechte automatisch) und neue gleich. Mehrfach ausführbar.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
revoke all on public.admins, public.saves, public.player_stats, public.suspicions, public.server_state,
  public.admin_events, public.bans, public.warnings, public.klipp_posts, public.trends, public.tickets,
  public.ticket_messages, public.elections, public.candidates, public.votes, public.live_status,
  public.action_log, public.reports, public.test_accounts from anon, authenticated;
grant select on public.server_state to anon;
grant select on public.admins to authenticated;
grant select, insert, update, delete on public.saves to authenticated;
grant select, insert, update on public.player_stats to authenticated;
grant select, delete on public.suspicions to authenticated;
grant select, update on public.server_state to authenticated;
grant select, insert on public.admin_events to authenticated;
grant select, insert, update, delete on public.bans to authenticated;
grant select, insert, delete on public.warnings to authenticated;
grant select, insert, update on public.klipp_posts to authenticated;
grant select, insert on public.trends to authenticated;
grant select, insert, update on public.tickets to authenticated;
grant select, insert on public.ticket_messages to authenticated;
grant select on public.elections, public.candidates, public.votes to authenticated;
grant select, insert, update, delete on public.live_status to authenticated;
grant select, insert, delete on public.action_log to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, insert, update, delete on public.test_accounts to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_banned(uuid) to authenticated;
grant execute on function public.run_for_office(uuid, text, text) to authenticated;
grant execute on function public.cast_vote(uuid) to authenticated;
grant execute on function public.open_election(text, text, int) to authenticated;
grant execute on function public.close_elections() to authenticated;
revoke execute on function public.check_stats() from public;
revoke execute on function public.live_status_guard() from public;
revoke execute on function public.action_log_guard() from public;
revoke execute on function public.action_log_trim() from public;
revoke execute on function public.reports_guard() from public;

-- ---------------------------------------------------------------------
-- Realtime: Änderungen an diese Tabellen live an die Spiele senden
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['server_state','admin_events','ticket_messages','tickets','klipp_posts','trends','suspicions','elections','candidates','live_status','action_log','reports','test_accounts','bans','warnings'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Optional (Supabase Pro / pg_cron): Wahlen jede Minute schließen
-- select cron.schedule('wahlen-schliessen', '* * * * *', 'select public.close_elections()');

-- Optional: erste globale Wahl öffnen (als Admin im Spiel oder hier):
-- insert into public.elections (office, title, ends_at) values ('praesident', 'Präsidentschaftswahl Kesselbach', now() + interval '3 days');
