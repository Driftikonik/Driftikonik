// =====================================================================
//  Lokaler Supabase-Ersatz für automatische Tests (kein Produktivserver!)
//  Spricht dieselben Protokolle wie Supabase, damit der echte Client
//  (@supabase/supabase-js) unverändert getestet werden kann:
//   • Auth:      POST /auth/v1/signup (anonym oder E-Mail+Passwort), /auth/v1/user,
//                /token (refresh_token, grant_type=password)
//   • REST:      /rest/v1/<tabelle> (GET/HEAD/POST/PATCH, Filter, Upsert,
//                eingebettete Tabellen) und /rest/v1/rpc/<funktion>
//                – ausgeführt auf echtem PostgreSQL mit supabase/setup.sql,
//                inkl. Row Level Security (Rolle authenticated + auth.uid())
//   • Realtime:  /realtime/v1/websocket (Phoenix-Protokoll): Presence,
//                Broadcast, postgres_changes (über LISTEN/NOTIFY, RLS-geprüft)
//  Start: node tools/supabase-mock.mjs <pg-socket-dir> <pg-port> <http-port>
// =====================================================================
import http from "node:http";
import crypto from "node:crypto";
import pg from "pg";
import { WebSocketServer } from "ws";

const [SOCK, PGPORT = "55432", PORT = "54321"] = process.argv.slice(2);
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
const pool = new pg.Pool({ host: SOCK, port: Number(PGPORT), user: "postgres", database: "t", max: 12 });
const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw Object.assign(new Error("Ungültiger Bezeichner: " + s), { status: 400 });
  return `"${s}"`;
};
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
// Konten mit E-Mail (Passwort nur im Speicher dieses Test-Servers, gehasht)
const ACCOUNTS = new Map(); // email → { id, hash }
const ANON = new Map(); // id → true/false
const pwHash = (pw) => crypto.createHash("sha256").update("mock:" + pw).digest("hex");
const makeToken = (sub) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, role: "authenticated", aud: "authenticated", is_anonymous: ANON.get(sub) !== false, exp: Math.floor(Date.now() / 1000) + 3600 })}.mock`;
const readToken = (h) => {
  const t = String(h || "").replace(/^Bearer\s+/i, "");
  try {
    const p = JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());
    if (p.sub) return { role: "authenticated", sub: p.sub, claims: p };
  } catch {
    /* anon key */
  }
  return { role: "anon", sub: "" };
};
const userObj = (id) => {
  const anon = ANON.get(id) !== false;
  const email = anon ? undefined : [...ACCOUNTS].find(([, a]) => a.id === id)?.[0];
  return { id, aud: "authenticated", role: "authenticated", is_anonymous: anon, email, app_metadata: { provider: anon ? "anonymous" : "email" }, user_metadata: {}, created_at: new Date().toISOString() };
};
const session = (id) => ({ access_token: makeToken(id), refresh_token: "r-" + id, token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: userObj(id) });

// Tabellen und Primärschlüssel
let PK = {};
async function loadMeta() {
  const { rows } = await pool.query(`select c.relname t, array_agg(a.attname::text order by a.attnum) cols from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum = any(i.indkey) where i.indisprimary and n.nspname = 'public' group by c.relname`);
  PK = Object.fromEntries(rows.map((r) => [r.t, r.cols]));
}
const EMBED = { elections: { candidates: "election_id" }, tickets: { ticket_messages: "ticket_id" } };

async function asUser(auth, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(`set local role ${auth.role === "authenticated" ? "authenticated" : "anon"}`);
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [auth.sub || ""]);
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(auth.claims || { role: auth.role })]);
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
function splitTop(s) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function parseSelect(sel) {
  const cols = [], embeds = [];
  for (const part of splitTop(sel || "*")) {
    const m = part.match(/^([a-z_]+)\((.*)\)$/);
    if (m) embeds.push({ rel: m[1], cols: splitTop(m[2]) });
    else cols.push(part);
  }
  return { cols, embeds };
}
const colList = (cols) => (cols.length === 0 || cols.includes("*") ? "*" : cols.map(ident).join(", "));
function whereFrom(params, vals) {
  const conds = [];
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    const m = v.match(/^(eq|neq|gt|gte|lt|lte|in|is)\.(.*)$/s);
    if (!m) continue;
    const [, op, raw] = m;
    const col = ident(k);
    if (op === "in") {
      vals.push(raw.replace(/^\(|\)$/g, "").split(",").map((x) => x.replace(/^"|"$/g, "")));
      conds.push(`${col} = any($${vals.length})`);
    } else if (op === "is") conds.push(`${col} is ${raw === "null" ? "null" : raw === "true" ? "true" : "false"}`);
    else {
      vals.push(raw);
      conds.push(`${col} ${{ eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]} $${vals.length}`);
    }
  }
  return conds.length ? " where " + conds.join(" and ") : "";
}
async function attachEmbeds(c, table, rows, embeds) {
  for (const e of embeds) {
    const fk = EMBED[table]?.[e.rel];
    if (!fk) throw Object.assign(new Error("Keine Beziehung " + table + "→" + e.rel), { status: 400 });
    const ids = rows.map((r) => r.id);
    const cols = e.cols.includes("*") ? "*" : [...new Set([...e.cols, fk])].map(ident).join(", ");
    const { rows: sub } = await c.query(`select ${cols} from public.${ident(e.rel)} where ${ident(fk)} = any($1)`, [ids]);
    for (const r of rows) r[e.rel] = sub.filter((s) => s[fk] === r.id).map((s) => (e.cols.includes(fk) || e.cols.includes("*") ? s : (({ [fk]: _, ...rest }) => rest)(s)));
  }
}
const pick = (row, cols) => (cols.length === 0 || cols.includes("*") ? row : Object.fromEntries(cols.map((k) => [k, row[k]])));

async function rest(req, res, url, body, auth) {
  const table = url.pathname.replace("/rest/v1/", "");
  const params = [...url.searchParams.entries()];
  const prefer = String(req.headers.prefer || "");
  const single = String(req.headers.accept || "").includes("vnd.pgrst.object");
  if (table.startsWith("rpc/")) {
    const fn = ident(table.slice(4));
    const args = Object.entries(body || {});
    const sql = `select public.${fn}(${args.map(([k], i) => `${ident(k)} => $${i + 1}`).join(", ")}) as r`;
    const r = await asUser(auth, (c) => c.query(sql, args.map(([, v]) => v)));
    return send(res, 200, r.rows[0]?.r ?? null);
  }
  ident(table);
  const { cols, embeds } = parseSelect(url.searchParams.get("select"));
  if (req.method === "GET" || req.method === "HEAD") {
    const vals = [];
    let sql = `select ${embeds.length && !cols.includes("*") && !cols.includes("id") ? colList([...cols, "id"]) : colList(cols)} from public.${ident(table)}${whereFrom(params, vals)}`;
    const order = url.searchParams.get("order");
    if (order) sql += " order by " + order.split(",").map((o) => {
      const [c, dir] = o.split(".");
      return `${ident(c)} ${dir === "desc" ? "desc" : "asc"}`;
    }).join(", ");
    if (url.searchParams.get("limit")) sql += ` limit ${Number(url.searchParams.get("limit")) | 0}`;
    return asUser(auth, async (c) => {
      const { rows } = await c.query(sql, vals);
      if (embeds.length) await attachEmbeds(c, table, rows, embeds);
      const headers = {};
      if (/count=exact/.test(prefer)) {
        const v2 = [];
        const { rows: cr } = await c.query(`select count(*)::int n from public.${ident(table)}${whereFrom(params, v2)}`, v2);
        headers["Content-Range"] = `0-${Math.max(0, rows.length - 1)}/${cr[0].n}`;
      }
      if (req.method === "HEAD") return send(res, 200, null, headers);
      if (single) return rows.length === 1 ? send(res, 200, rows[0], headers) : send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
      send(res, 200, rows, headers);
    });
  }
  const want = /return=representation/.test(prefer);
  if (req.method === "POST") {
    const list = Array.isArray(body) ? body : [body];
    const keys = [...new Set(list.flatMap((o) => Object.keys(o)))];
    const vals = [];
    const tuples = list.map((o) => "(" + keys.map((k) => (vals.push(o[k] === undefined ? null : o[k] !== null && typeof o[k] === "object" && !Array.isArray(o[k]) ? JSON.stringify(o[k]) : o[k]), `$${vals.length}`)).join(", ") + ")");
    let sql = `insert into public.${ident(table)} (${keys.map(ident).join(", ")}) values ${tuples.join(", ")}`;
    if (/resolution=merge-duplicates/.test(prefer)) {
      const target = (url.searchParams.get("on_conflict") || "").split(",").filter(Boolean);
      const pk = target.length ? target : PK[table] || ["id"];
      const upd = keys.filter((k) => !pk.includes(k));
      sql += ` on conflict (${pk.map(ident).join(", ")}) do ${upd.length ? "update set " + upd.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ") : "nothing"}`;
    }
    sql += " returning *";
    return asUser(auth, async (c) => {
      const { rows } = await c.query(sql, vals);
      if (!want) return send(res, 201, null);
      const out = rows.map((r) => pick(r, cols));
      send(res, 201, single ? out[0] : out);
    });
  }
  if (req.method === "PATCH") {
    const keys = Object.keys(body || {});
    const vals = keys.map((k) => (body[k] !== null && typeof body[k] === "object" && !Array.isArray(body[k]) ? JSON.stringify(body[k]) : body[k]));
    const sql = `update public.${ident(table)} set ${keys.map((k, i) => `${ident(k)} = $${i + 1}`).join(", ")}${whereFrom(params, vals)} returning *`;
    return asUser(auth, async (c) => {
      const { rows } = await c.query(sql, vals);
      if (!want) return send(res, 204, null);
      send(res, 200, rows.map((r) => pick(r, cols)));
    });
  }
  if (req.method === "DELETE") {
    const vals = [];
    return asUser(auth, async (c) => {
      await c.query(`delete from public.${ident(table)}${whereFrom(params, vals)}`, vals);
      send(res, 204, null);
    });
  }
  send(res, 405, { message: "Methode nicht unterstützt" });
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS", "Access-Control-Expose-Headers": "Content-Range" };
function send(res, status, body, headers = {}) {
  if (res.headersSent) return;
  res.writeHead(status, { ...CORS, "Content-Type": "application/json", ...headers });
  res.end(body === null || body === undefined ? (status === 200 ? "null" : "") : JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") return send(res, 204, null);
  const url = new URL(req.url, "http://localhost");
  let raw = "";
  for await (const ch of req) raw += ch;
  const body = raw ? JSON.parse(raw) : null;
  const auth = readToken(req.headers.authorization);
  try {
    if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
      const id = crypto.randomUUID();
      const email = body?.email ? String(body.email).toLowerCase() : null;
      if (email) {
        if (ACCOUNTS.has(email)) return send(res, 422, { code: "user_already_exists", message: "User already registered" });
        ACCOUNTS.set(email, { id, hash: pwHash(String(body.password || "")) });
      }
      ANON.set(id, !email);
      await pool.query("insert into auth.users (id, email, is_anonymous) values ($1, $2, $3)", [id, email, !email]);
      return send(res, 200, session(id));
    }
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "password") {
        const a = ACCOUNTS.get(String(body?.email || "").toLowerCase());
        if (!a || a.hash !== pwHash(String(body?.password || ""))) return send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials", code: "invalid_credentials", message: "Invalid login credentials" });
        return send(res, 200, session(a.id));
      }
      const id = String(body?.refresh_token || "").replace(/^r-/, "");
      return send(res, 200, session(id));
    }
    if (url.pathname === "/auth/v1/user") return auth.sub ? send(res, 200, userObj(auth.sub)) : send(res, 401, { message: "not logged in" });
    if (url.pathname === "/auth/v1/logout") return send(res, 204, null);
    if (url.pathname.startsWith("/rest/v1/")) return await rest(req, res, url, body, auth);
    send(res, 404, { message: "nicht gefunden" });
  } catch (e) {
    const code = e.code || "";
    const status = e.status || (code === "42501" ? 403 : code === "23505" ? 409 : code === "P0001" ? 400 : 400);
    send(res, status, { code, message: e.message, details: e.detail || null, hint: null });
  }
});

// ---------------- Realtime (Phoenix-Protokoll) ----------------
const wss = new WebSocketServer({ server, path: "/realtime/v1/websocket" });
const sockets = new Set();
const presence = new Map(); // topic → Map(key → metas)
let bindId = 1000;
const out = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const reply = (ws, msg, response = {}) => out(ws, { topic: msg.topic, event: "phx_reply", payload: { status: "ok", response }, ref: msg.ref, join_ref: msg.join_ref });
function presenceDiff(topic, joins, leaves) {
  for (const ws of sockets) if (ws.topics.has(topic)) out(ws, { topic, event: "presence_diff", payload: { joins, leaves }, ref: null });
}
function leaveAll(ws) {
  for (const [topic, t] of ws.topics) {
    const key = t.cfg?.presence?.key;
    const P = presence.get(topic);
    if (key && P?.has(key) && P.get(key).ws === ws) {
      const metas = P.get(key).metas;
      P.delete(key);
      presenceDiff(topic, {}, { [key]: { metas } });
    }
  }
}
wss.on("connection", (ws) => {
  ws.topics = new Map();
  ws.auth = { role: "anon", sub: "" };
  sockets.add(ws);
  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const { topic, event, payload } = msg;
    if (topic === "phoenix" && event === "heartbeat") return reply(ws, msg);
    if (event === "phx_join") {
      if (payload?.access_token) ws.auth = readToken(payload.access_token);
      const cfg = payload?.config || {};
      const bindings = (cfg.postgres_changes || []).map((f) => ({ ...f, id: bindId++ }));
      ws.topics.set(topic, { cfg, bindings, joinRef: msg.join_ref || msg.ref });
      reply(ws, msg, { postgres_changes: bindings.map((b) => ({ id: b.id, event: b.event, schema: b.schema, table: b.table, filter: b.filter })) });
      const P = presence.get(topic);
      if (cfg.presence) out(ws, { topic, event: "presence_state", payload: Object.fromEntries([...(P || new Map())].map(([k, v]) => [k, { metas: v.metas }])), ref: null });
      return;
    }
    if (event === "access_token") {
      if (payload?.access_token) ws.auth = readToken(payload.access_token);
      return reply(ws, msg);
    }
    if (event === "phx_leave") {
      leaveAll(ws);
      ws.topics.delete(topic);
      return reply(ws, msg);
    }
    const t = ws.topics.get(topic);
    if (!t) return;
    if (event === "broadcast") {
      for (const o of sockets) if (o.topics.has(topic) && (o !== ws || t.cfg?.broadcast?.self)) out(o, { topic, event: "broadcast", payload, ref: null });
      if (msg.ref) reply(ws, msg);
      return;
    }
    if (event === "presence") {
      const key = t.cfg?.presence?.key || ws.auth.sub || "anon";
      if (!presence.has(topic)) presence.set(topic, new Map());
      const P = presence.get(topic);
      const old = P.get(key);
      if (payload?.event === "track") {
        const metas = [{ phx_ref: crypto.randomUUID().slice(0, 12), ...(payload.payload || {}) }];
        P.set(key, { metas, ws });
        presenceDiff(topic, { [key]: { metas } }, old ? { [key]: { metas: old.metas } } : {});
      } else if (payload?.event === "untrack" && old) {
        P.delete(key);
        presenceDiff(topic, {}, { [key]: { metas: old.metas } });
      }
      return reply(ws, msg);
    }
    if (msg.ref) reply(ws, msg);
  });
  ws.on("close", () => {
    leaveAll(ws);
    sockets.delete(ws);
  });
});

// Datenbankänderungen → postgres_changes (nur an Abonnenten, die die Zeile laut RLS sehen dürfen)
async function dbChanges() {
  const c = await pool.connect();
  await c.query("listen mock_changes");
  c.on("notification", async (n) => {
    const ch = JSON.parse(n.payload);
    for (const ws of sockets)
      for (const [topic, t] of ws.topics)
        for (const b of t.bindings) {
          if (b.schema !== "public" || b.table !== ch.table || (b.event !== "*" && b.event !== ch.type)) continue;
          if (b.filter) {
            const m = b.filter.match(/^([a-z_]+)=eq\.(.*)$/);
            if (m && String(ch.record?.[m[1]]) !== m[2]) continue;
          }
          const pk = PK[ch.table] || ["id"];
          const visible = await asUser(ws.auth, (cc) => cc.query(`select 1 from public.${ident(ch.table)} where ${pk.map((k, i) => `${ident(k)}::text = $${i + 1}`).join(" and ")}`, pk.map((k) => String(ch.record[k])))).then((r) => r.rowCount > 0).catch(() => false);
          if (!visible) continue;
          out(ws, { topic, event: "postgres_changes", payload: { ids: [b.id], data: { type: ch.type, schema: "public", table: ch.table, commit_timestamp: new Date().toISOString(), columns: [], record: ch.record, old_record: ch.old || {}, errors: null } }, ref: null });
        }
  });
}

await loadMeta();
await dbChanges();
server.listen(Number(PORT), "127.0.0.1", () => console.log(`Supabase-Mock läuft auf http://localhost:${PORT}`));
