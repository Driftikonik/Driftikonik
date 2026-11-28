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
P="psql -h $WORK -p 55432 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t;" 
$P -d t -f "$ROOT/tools/supabase-stub.sql"
$P -d t -f "$ROOT/supabase/setup.sql"
echo "· Skript läuft fehlerfrei durch"
$P -d t -f "$ROOT/supabase/setup.sql"
echo "· Skript ist mehrfach ausführbar"
A=11111111-1111-1111-1111-111111111111
B=22222222-2222-2222-2222-222222222222
$P -d t <<SQL
insert into auth.users (id) values ('$A'), ('$B');
-- Spieler A (normal)
set role authenticated; select set_config('request.jwt.claim.sub', '$A', false);
insert into public.saves (user_id, data) values ('$A', '{"v":3,"day":5}');
do \$\$ begin if (select count(*) from public.saves) <> 1 then raise exception 'eigener Spielstand fehlt'; end if; end \$\$;
-- Admin-Ereignis ohne Rechte muss scheitern
do \$\$ begin
  begin insert into public.admin_events (type) values ('news'); raise exception 'Nicht-Admin durfte senden';
  exception when insufficient_privilege then null; end;
end \$\$;
do \$\$ begin if public.claim_admin('falsch') then raise exception 'falsches Passwort akzeptiert'; end if; end \$\$;
-- Statistik + Anti-Cheat
insert into public.player_stats (user_id, name, money, followers) values ('$A', 'Test A', 100, 10);
reset role;
update public.player_stats set updated_at = now() - interval '30 seconds' where user_id = '$A';
set role authenticated; select set_config('request.jwt.claim.sub', '$A', false);
update public.player_stats set money = 900000, followers = 90000 where user_id = '$A';
-- Spieler B sieht A's Spielstand nicht
select set_config('request.jwt.claim.sub', '$B', false);
do \$\$ begin if (select count(*) from public.saves) <> 0 then raise exception 'fremder Spielstand sichtbar'; end if; end \$\$;
-- B wird Admin
do \$\$ begin if not public.claim_admin('nidirab23') then raise exception 'Admin-Passwort abgelehnt'; end if; end \$\$;
insert into public.admin_events (type, payload) values ('news', '{"text":"Test"}');
update public.server_state set maintenance = true where id = 1;
do \$\$ begin if (select count(*) from public.suspicions) < 2 then raise exception 'Anti-Cheat hat nichts markiert'; end if; end \$\$;
-- Wahl: öffnen, kandidieren, abstimmen (doppelt verboten)
select public.open_election('praesident', 'Testwahl', 24) as eid \gset
select public.run_for_office(:'eid', 'Test B', 'SU');
select set_config('request.jwt.claim.sub', '$A', false);
select id as cid from public.candidates limit 1 \gset
select public.cast_vote(:'cid');
do \$\$ begin
  begin perform public.cast_vote((select id from public.candidates limit 1)); raise exception 'doppelte Stimme möglich';
  exception when raise_exception then if sqlerrm not like '%schon abgestimmt%' then raise; end if; end;
end \$\$;
do \$\$ begin if (select votes from public.candidates limit 1) <> 1 then raise exception 'Stimme nicht gezählt'; end if; end \$\$;
-- Tickets: A eröffnet, B (Admin) antwortet
insert into public.tickets (subject) values ('Hilfe beim Antrag') returning id as tid \gset
insert into public.ticket_messages (ticket_id, body) values (:'tid', 'Ich komme nicht weiter');
select set_config('request.jwt.claim.sub', '$B', false);
insert into public.ticket_messages (ticket_id, body, is_admin) values (:'tid', 'Wir helfen gern!', true);
do \$\$ begin if (select count(*) from public.ticket_messages) <> 2 then raise exception 'Ticketchat unvollständig'; end if; end \$\$;
reset role;
update public.elections set ends_at = now() - interval '1 minute';
select public.close_elections();
do \$\$ begin if (select winner_name from public.elections limit 1) <> 'Test B' then raise exception 'Wahlsieger falsch'; end if; end \$\$;
SQL
echo "· RLS, Admin-Passwort, Anti-Cheat, Wahlen, Tickets: OK"
