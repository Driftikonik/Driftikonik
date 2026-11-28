#!/usr/bin/env bash
# Online-Mehrspieler-Test: echtes PostgreSQL 16 mit supabase/setup.sql, lokaler
# Supabase-Ersatz (Auth, REST mit RLS, Realtime) und zwei Browser-„Geräte“.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
BIN=/usr/lib/postgresql/16/bin
PGDATA="$WORK/pg"
chown -R postgres "$WORK" 2>/dev/null || true
as() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
as "$BIN/initdb -D $PGDATA -A trust -U postgres >/dev/null"
as "$BIN/pg_ctl -D $PGDATA -o '-k $WORK -p 55433 -c listen_addresses=' -l $WORK/log.txt start >/dev/null"
MOCK=""
cleanup() { [ -n "$MOCK" ] && kill "$MOCK" 2>/dev/null || true; as "$BIN/pg_ctl -D $PGDATA stop -m fast >/dev/null" || true; rm -rf "$WORK"; }
trap cleanup EXIT
export PGOPTIONS="-c client_min_messages=warning"
P="psql -h $WORK -p 55433 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create database t;"
$P -d t -f "$ROOT/tools/supabase-stub.sql"
$P -d t -f "$ROOT/supabase/setup.sql"
$P -d t -f "$ROOT/tools/supabase-mock-triggers.sql"
node "$ROOT/tools/supabase-mock.mjs" "$WORK" 55433 54321 > "$WORK/mock.log" 2>&1 &
MOCK=$!
for i in $(seq 1 40); do grep -q "läuft" "$WORK/mock.log" && break; sleep 0.25; done
PGSOCK="$WORK" PGPORT=55433 node "${1:-$ROOT/tools/online-ui.mjs}"; echo "--- Mock-Log"; tail -n 20 "$WORK/mock.log"
