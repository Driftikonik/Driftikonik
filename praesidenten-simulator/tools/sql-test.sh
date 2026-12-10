#!/usr/bin/env bash
# Prüft supabase/setup.sql gegen ein lokales PostgreSQL 16 mit Supabase-Ersatzschema.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AUTO=0; if [ -z "${1:-}" ]; then WORK="$(mktemp -d)"; AUTO=1; else WORK="$1"; fi
BIN=/usr/lib/postgresql/16/bin
PGDATA="$WORK/pg"
rm -rf "$PGDATA"; mkdir -p "$WORK"
chown -R postgres "$WORK" 2>/dev/null || true
as() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
as "$BIN/initdb -D $PGDATA -A trust -U postgres >/dev/null"
as "$BIN/pg_ctl -D $PGDATA -o '-k $WORK -p 55432 -c listen_addresses=' -l $WORK/log.txt start >/dev/null"
trap 'as "$BIN/pg_ctl -D $PGDATA stop -m fast >/dev/null"; [ "$AUTO" = 1 ] && rm -rf "$WORK"' EXIT
export PGOPTIONS="-c client_min_messages=warning"
# ALTE_DEFAULTS=1: Supabase-Projekt alter Art (neue Tabellen bekommen automatisch alle Rechte)
[ "${ALTE_DEFAULTS:-0}" = 1 ] && export PGOPTIONS="$PGOPTIONS -c ps.alte_defaults=1"
P="psql -h $WORK -p 55432 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t;" 
$P -d t -f "$ROOT/tools/supabase-stub.sql"
$P -d t -f "$ROOT/supabase/setup.sql"
echo "· Skript läuft fehlerfrei durch"
$P -d t -f "$ROOT/supabase/setup.sql"
echo "· Skript ist mehrfach ausführbar"
A=11111111-1111-1111-1111-111111111111
B=22222222-2222-2222-2222-222222222222
N=33333333-3333-3333-3333-333333333333
M=44444444-4444-4444-4444-444444444444
# als(user, anonym?): Rolle „authenticated“ mit Token-Angaben wie bei Supabase
als() { echo "select set_config('request.jwt.claim.sub', '$1', false), set_config('request.jwt.claims', '{\"sub\":\"$1\",\"is_anonymous\":$2}', false);"; }
$P -d t <<SQL
-- A, B, M: anonyme Spieler (M = Muses Testkonto); N: Niyadims Admin-Konto (E-Mail, nicht anonym)
insert into auth.users (id, email, is_anonymous) values ('$A', null, true), ('$B', null, true), ('$N', 'admin@test.invalid', false), ('$M', null, true);
-- Admin-Konto wie im Block „ADMIN-KONTO“ eintragen; B steht (z. B. aus einer alten Version) ebenfalls drin
insert into public.admins (user_id) values ('$N'), ('$B');

set role authenticated; $(als $A true)
insert into public.saves (user_id, data) values ('$A', '{"v":3,"day":5}');
do \$\$ begin if (select count(*) from public.saves) <> 1 then raise exception 'eigener Spielstand fehlt'; end if; end \$\$;
do \$\$ begin
  begin insert into public.admin_events (type) values ('news'); raise exception 'Nicht-Admin durfte senden';
  exception when insufficient_privilege then null; end;
end \$\$;
-- Die alte Passwort-Anmeldung gibt es nicht mehr
do \$\$ begin
  begin perform public.claim_admin('nidirab23'); raise exception 'claim_admin existiert noch';
  exception when undefined_function then null; end;
end \$\$;
-- Statistik + Anti-Cheat
insert into public.player_stats (user_id, name, money, followers) values ('$A', 'Test A', 100, 10);
reset role;
update public.player_stats set updated_at = now() - interval '30 seconds' where user_id = '$A';
set role authenticated; $(als $A true)
update public.player_stats set money = 900000, followers = 90000 where user_id = '$A';
-- Live-Status: eigener Eintrag ja; Koordinaten werden ohne Testkonto verworfen; Testkonto-Kennzeichen setzt nur der Server
insert into public.live_status (user_id, name, rank, money, ort, x, z, aktion, test_mode) values ('$A', 'Test A', 1, 100, 'sparkasse', 12.5, -3, 'Arbeiten', true);
do \$\$ begin if (select test_mode or x is not null or z is not null from public.live_status where user_id = '$A') then raise exception 'Spieler kann Testmodus/Position erzwingen'; end if; end \$\$;
do \$\$ begin
  begin insert into public.live_status (user_id, name) values ('$B', 'Gefälscht'); raise exception 'fremder Live-Status schreibbar';
  exception when insufficient_privilege then null; end;
end \$\$;
insert into public.action_log (aktion, ort) values ('Arbeiten: Bankkaufmann', 'sparkasse');
do \$\$ begin
  begin insert into public.action_log (user_id, aktion) values ('$B', 'Gefälscht'); raise exception 'fremde Aktion schreibbar';
  exception when insufficient_privilege then null; end;
end \$\$;
insert into public.reports (kind, body, target) values ('cheat', 'Spieler hat plötzlich Millionen', '$B');
do \$\$ begin
  begin insert into public.test_accounts (user_id) values ('$A'); raise exception 'Spieler macht sich selbst zum Testkonto';
  exception when insufficient_privilege then null; end;
end \$\$;
do \$\$ begin if public.is_admin() then raise exception 'A ist Admin'; end if; end \$\$;

-- B: anonym, obwohl in admins eingetragen → KEIN Admin, sieht nichts von A
$(als $B true)
do \$\$ begin if public.is_admin() then raise exception 'anonymes Konto gilt als Admin'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.saves) <> 0 then raise exception 'fremder Spielstand sichtbar'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.live_status) <> 0 then raise exception 'fremder Live-Status sichtbar'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.action_log) <> 0 then raise exception 'fremde Aktionen sichtbar'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.reports) <> 0 then raise exception 'fremde Meldungen sichtbar'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.suspicions) <> 0 then raise exception 'Verdachtsfälle für Spieler sichtbar'; end if; end \$\$;
do \$\$ begin
  begin insert into public.admin_events (type) values ('news'); raise exception 'anonymes Admin-Konto durfte senden';
  exception when insufficient_privilege then null; end;
end \$\$;
-- B mit gefälschtem Token „is_anonymous: false“, aber anderer ID: bleibt ohne Rechte an fremden Daten
$(als $B false)
do \$\$ begin if (select count(*) from public.live_status where user_id = '$A') <> 0 then raise exception 'B sieht A trotz Token-Trick'; end if; end \$\$;

-- N: echtes Admin-Konto
$(als $N false)
do \$\$ begin if not public.is_admin() then raise exception 'Admin-Konto wird nicht erkannt'; end if; end \$\$;
insert into public.admin_events (type, payload) values ('news', '{"text":"Test"}');
update public.server_state set maintenance = true where id = 1;
do \$\$ begin if (select count(*) from public.suspicions) < 2 then raise exception 'Anti-Cheat hat nichts markiert'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.live_status) <> 1 or (select count(*) from public.action_log) <> 1 or (select count(*) from public.reports) <> 1 then raise exception 'Admin sieht Live-Status/Aktionen/Meldungen nicht'; end if; end \$\$;
update public.reports set status = 'erledigt';
-- Muses Konto wird Testkonto (Zuschauer-Modus)
insert into public.test_accounts (user_id, label) values ('$M', 'Muse (Test)');
insert into public.admin_events (type, target, payload) values ('testmode', '$M', '{"on":true}');

-- M: Testkonto → genaue Position wird gespeichert; sieht nur sich selbst
$(als $M true)
do \$\$ begin if (select count(*) from public.test_accounts) <> 1 then raise exception 'Testkonto sieht eigenen Eintrag nicht'; end if; end \$\$;
insert into public.live_status (user_id, name, ort, x, z, aktion) values ('$M', 'Muse', 'stadt', 4.5, 30.25, 'Laufen');
do \$\$ begin if not (select test_mode and x = 4.5 and z = 30.25 from public.live_status where user_id = '$M') then raise exception 'Testkonto: Position fehlt'; end if; end \$\$;
do \$\$ begin if (select count(*) from public.live_status) <> 1 then raise exception 'Testkonto sieht andere Spieler'; end if; end \$\$;
-- Geldsprung im Live-Status → Verdacht
reset role; update public.live_status set updated_at = now() - interval '20 seconds' where user_id = '$M';
set role authenticated; $(als $M true)
update public.live_status set money = 5000000 where user_id = '$M';
-- Aktionen: höchstens 30 pro Minute
do \$\$ begin
  for i in 1..30 loop insert into public.action_log (aktion) values ('Aktion ' || i); end loop;
  begin insert into public.action_log (aktion) values ('zu viel'); raise exception 'Aktions-Grenze greift nicht';
  exception when raise_exception then if sqlerrm not like '%Zu viele Aktionen%' then raise; end if; end;
end \$\$;
-- Meldungen: höchstens 5 pro Stunde
do \$\$ begin
  for i in 1..5 loop insert into public.reports (kind, body) values ('fehler', 'Fehler Nummer ' || i); end loop;
  begin insert into public.reports (kind, body) values ('fehler', 'zu viele'); raise exception 'Meldungs-Grenze greift nicht';
  exception when raise_exception then if sqlerrm not like '%Zu viele Meldungen%' then raise; end if; end;
end \$\$;

-- N sieht den Verdacht und sperrt B
$(als $N false)
do \$\$ begin if not exists (select 1 from public.suspicions where user_id = '$M' and kind = 'geld') then raise exception 'Geldsprung im Live-Status nicht erkannt'; end if; end \$\$;
insert into public.bans (user_id, reason) values ('$B', 'Test-Sperre');
insert into public.warnings (user_id, reason) values ('$A', 'Bitte fair spielen');

-- B gesperrt: darf nichts mehr schreiben
$(als $B true)
do \$\$ begin
  begin insert into public.live_status (user_id, name) values ('$B', 'B'); raise exception 'gesperrter Spieler schreibt Live-Status';
  exception when insufficient_privilege then null; end;
  begin insert into public.action_log (aktion) values ('trotz Sperre'); raise exception 'gesperrter Spieler schreibt Aktionen';
  exception when insufficient_privilege then null; end;
end \$\$;

-- Wahl: öffnen (Admin), kandidieren, abstimmen (doppelt verboten)
$(als $N false)
select public.open_election('praesident', 'Testwahl', 24) as eid \gset
select public.run_for_office(:'eid', 'Test N', 'SU');
$(als $A true)
select id as cid from public.candidates limit 1 \gset
select public.cast_vote(:'cid');
do \$\$ begin
  begin perform public.cast_vote((select id from public.candidates limit 1)); raise exception 'doppelte Stimme möglich';
  exception when raise_exception then if sqlerrm not like '%schon abgestimmt%' then raise; end if; end;
end \$\$;
do \$\$ begin if (select votes from public.candidates limit 1) <> 1 then raise exception 'Stimme nicht gezählt'; end if; end \$\$;
-- Tickets: A eröffnet, N (Admin) antwortet
insert into public.tickets (subject) values ('Hilfe beim Antrag') returning id as tid \gset
insert into public.ticket_messages (ticket_id, body) values (:'tid', 'Ich komme nicht weiter');
$(als $N false)
insert into public.ticket_messages (ticket_id, body, is_admin) values (:'tid', 'Wir helfen gern!', true);
do \$\$ begin if (select count(*) from public.ticket_messages) <> 2 then raise exception 'Ticketchat unvollständig'; end if; end \$\$;
reset role;
update public.elections set ends_at = now() - interval '1 minute';
select public.close_elections();
do \$\$ begin if (select winner_name from public.elections limit 1) <> 'Test N' then raise exception 'Wahlsieger falsch'; end if; end \$\$;
-- Aktionsprotokoll behält je Spieler nur die letzten 200 Einträge
alter table public.action_log disable trigger trg_action_log_guard;
insert into public.action_log (user_id, aktion) select '$A', 'Massentest ' || g from generate_series(1, 260) g;
alter table public.action_log enable trigger trg_action_log_guard;
do \$\$ begin if (select count(*) from public.action_log where user_id = '$A') <> 200 then raise exception 'Aktionsprotokoll wird nicht gekürzt'; end if; end \$\$;
-- Live-Daten für die Admin-Seite kommen per Realtime
do \$\$ begin if (select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('live_status','action_log','reports','test_accounts','bans','warnings')) <> 6 then raise exception 'Realtime-Tabellen fehlen'; end if; end \$\$;
-- Tabellen-Rechte (V-14): neue Supabase-Projekte geben keine Rechte automatisch
do \$\$ declare t text; begin
  foreach t in array array['admins','saves','player_stats','suspicions','server_state','admin_events','bans','warnings','klipp_posts','trends','tickets','ticket_messages','elections','candidates','votes','live_status','action_log','reports','test_accounts'] loop
    if not has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception 'authenticated darf % nicht lesen (GRANT fehlt)', t; end if;
  end loop;
  if not has_table_privilege('authenticated', 'public.saves', 'insert') or not has_table_privilege('authenticated', 'public.live_status', 'update') then raise exception 'Schreibrechte fehlen'; end if;
  if has_table_privilege('anon', 'public.saves', 'select') or has_table_privilege('anon', 'public.live_status', 'select') then raise exception 'anon darf Spielerdaten lesen'; end if;
  if not has_table_privilege('anon', 'public.server_state', 'select') then raise exception 'anon darf server_state nicht lesen'; end if;
  if has_table_privilege('authenticated', 'public.votes', 'insert') or has_table_privilege('authenticated', 'public.admins', 'insert') then raise exception 'zu viele Rechte (votes/admins)'; end if;
end \$\$;
set role anon;
do \$\$ begin perform 1 from public.server_state; end \$\$;
do \$\$ begin
  begin perform 1 from public.saves; raise exception 'anon liest Spielstände';
  exception when insufficient_privilege then null; end;
end \$\$;
reset role;
-- Trigger-Funktionen sind für Spieler nicht direkt aufrufbar
do \$\$ begin if has_function_privilege('authenticated', 'public.live_status_guard()', 'execute') then raise exception 'Trigger-Funktion aufrufbar'; end if; end \$\$;
SQL
echo "· Admin nur mit Admin-Konto (anonym nie, Passwort-RPC entfernt), RLS für Live-Status/Aktionen/Meldungen/Testkonten,"
echo "  Position nur bei Testkonten, Sperren blockieren Schreiben, Grenzen (30 Aktionen/Min, 5 Meldungen/Std, 200 je Spieler),"
echo "  Anti-Cheat, Wahlen, Tickets, Tabellen-Rechte (GRANTs, auch ohne automatische Rechte): OK"
