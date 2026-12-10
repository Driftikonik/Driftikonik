// =====================================================================
//  Präsidenten-Simulator · geschützte Admin-Seite (admin.html)
//  • Anmeldung NUR mit Niyadims Admin-Konto (E-Mail + Passwort bei Supabase).
//    Die Rechte prüft der Server (RLS + is_admin) – nicht diese Seite.
//  • Online-Spieler mit Rang, Geld, Ort, letzten Aktionen
//  • Warnungen, Sperren, Meldungen, Anti-Cheat-Verdacht, Testkonten
//  • Zuschauer-Modus: Testkonten live auf der Stadtkarte verfolgen
//  Angezeigt werden ausschließlich Spieldaten – keine Passwörter,
//  E-Mail-Adressen, IP-Adressen oder Gerätedaten.
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import { onlineConfig } from "../online/net.js";
import { RANKS } from "../data.js";
import { BUILDINGS, ROADS_X, ROADS_Z, ROAD_W, LAKE, HALF, byId } from "../world/layout.js";
import { fmtEUR } from "../util.js";

const CFG_KEY = "praesim-admin-cfg";
const LOCK_KEY = "praesim-admin-lock";
const ONLINE_MS = 120000; // „online“ = in den letzten 2 Minuten gemeldet
const IDLE_MS = 30 * 60000; // nach 30 Minuten ohne Bedienung automatisch abmelden
const VERSION = typeof window !== "undefined" ? window.__VERSION__ || "" : "";

const validUrl = (u) => /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(u);
const readJSON = (k, store = localStorage) => {
  try {
    return JSON.parse(store.getItem(k));
  } catch {
    return null;
  }
};
const writeJSON = (k, v, store = localStorage) => {
  try {
    if (v == null) store.removeItem(k);
    else store.setItem(k, JSON.stringify(v));
  } catch {
    /* Speicher blockiert */
  }
};
function loadCfg() {
  const own = readJSON(CFG_KEY) || {};
  const base = onlineConfig();
  return { url: String(own.url || base.url || "").trim(), key: String(own.key || base.key || "").trim() };
}

// Eigener Supabase-Zugang der Admin-Seite: eigene Sitzung (nicht die anonyme Spieler-Sitzung)
// und nur im Tab-Speicher – Tab zu = abgemeldet
let sb = null;
function client(cfg) {
  if (sb) return sb;
  let storage;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = undefined;
  }
  sb = createClient(cfg.url, cfg.key, { auth: { storageKey: "praesim-admin-auth", storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, realtime: { params: { eventsPerSecond: 20 } } });
  return sb;
}
async function checkAdmin() {
  try {
    const { data, error } = await sb.rpc("is_admin");
    return !error && data === true;
  } catch {
    return false;
  }
}

// ---------------- Hilfen für die Anzeige ----------------
const shortId = (id) => (id ? String(id).slice(0, 8) : "–");
const rankName = (r) => RANKS[r | 0]?.name || `Rang ${r}`;
const SHORT = { jobcenter: "Jobcenter", rathaus: "Rathaus", getraenke: "Getränke", markt: "Discounter", sparkasse: "Sparkasse", vhs: "Schule", partei: "Partei", kneipe: "Gasthaus", home: "Zuhause", arzt: "Ärzte", presse: "Presse", bundestag: "Bundestag", ministerien: "Ministerien", praesidialamt: "Präsidialamt", autohaus: "Autohaus", kiosk: "Kiosk" };
const placeName = (ort) => (!ort ? "–" : ort === "home" ? "Zuhause (Wohnung)" : byId[ort] ? byId[ort].name : ort);
const gameTime = (r) => {
  if (r?.uhr == null) return r?.tag ? `Tag ${r.tag}` : "–";
  const h = Math.floor(r.uhr) % 24;
  const m = Math.floor((r.uhr % 1) * 60);
  return `${r.tag ? `Tag ${r.tag} · ` : ""}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};
function ago(ts, now) {
  if (!ts) return "–";
  const s = Math.max(0, Math.round((now - Date.parse(ts)) / 1000));
  if (s < 5) return "gerade eben";
  if (s < 60) return `vor ${s} s`;
  if (s < 3600) return `vor ${Math.floor(s / 60)} min`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} h`;
  return new Date(ts).toLocaleDateString("de-DE");
}
const dateTime = (ts) => (ts ? new Date(ts).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "–");
const isOnline = (r, now) => r && now - Date.parse(r.updated_at) < ONLINE_MS;
const banActive = (b, now) => b && (!b.until || Date.parse(b.until) > now);
const KIND = { cheat: "Schummeln", beleidigung: "Beleidigung", spam: "Spam", fehler: "Spielfehler", sonstiges: "Sonstiges" };
const STATUS = { offen: "Offen", in_arbeit: "In Arbeit", erledigt: "Erledigt" };
const SUSP = { geld: "Geldsprung", follower: "Follower-Sprung", rang: "Rangsprung" };
const BAN_TIMES = [
  [1, "1 Stunde"],
  [24, "1 Tag"],
  [168, "7 Tage"],
  [0, "Dauerhaft"],
];

// =====================================================================
//  Anmeldung
// =====================================================================
function lockState() {
  const l = readJSON(LOCK_KEY) || { n: 0, until: 0 };
  return l;
}
function noteFail() {
  const l = lockState();
  const n = l.n + 1;
  // ab dem 5. Fehlversuch: Wartezeit 1, 2, 4 … bis 15 Minuten
  const until = n >= 5 ? Date.now() + Math.min(15 * 60000, 60000 * 2 ** (n - 5)) : 0;
  writeJSON(LOCK_KEY, { n, until });
}

function ConfigForm({ cfg, onSave }) {
  const [url, setUrl] = useState(cfg.url);
  const [key, setKey] = useState(cfg.key);
  const ok = validUrl(url.trim()) && key.trim().length > 20;
  return (
    <form
      className="card login"
      id="adm-config"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        writeJSON(CFG_KEY, { url: url.trim(), key: key.trim() });
        onSave({ url: url.trim(), key: key.trim() });
      }}
    >
      <h2>Server eintragen</h2>
      <p className="muted">Für die Admin-Seite wird dein Supabase-Projekt gebraucht (Project Settings → API). Nur die „Project URL“ und den öffentlichen „anon public“-Schlüssel eintragen – niemals den geheimen service_role-Schlüssel.</p>
      <label>
        Project URL
        <input id="cfg-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xyz.supabase.co" autoComplete="off" spellCheck={false} />
      </label>
      <label>
        anon public key
        <input id="cfg-key" value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi…" autoComplete="off" spellCheck={false} />
      </label>
      <button className="btn primary" disabled={!ok} id="cfg-save">
        Speichern
      </button>
    </form>
  );
}

function LoginForm({ onOk, onConfig }) {
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [, force] = useState(0);
  const lock = lockState();
  const wait = Math.max(0, Math.ceil((lock.until - Date.now()) / 1000));
  useEffect(() => {
    if (!wait) return undefined;
    const t = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [wait > 0]);
  const submit = async (e) => {
    e.preventDefault();
    if (busy || wait) return;
    setBusy(true);
    setMsg("");
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pw });
      if (error || !data?.user) {
        noteFail();
        setMsg("Anmeldung fehlgeschlagen. E-Mail oder Passwort stimmt nicht.");
        return;
      }
      if (!(await checkAdmin())) {
        await sb.auth.signOut();
        noteFail();
        setMsg("Dieses Konto hat keine Admin-Rechte.");
        return;
      }
      writeJSON(LOCK_KEY, null);
      setPw("");
      onOk(data.user);
    } catch (err) {
      setMsg(`Server nicht erreichbar (${String(err?.message || err).slice(0, 80)}).`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card login" onSubmit={submit} id="adm-login">
      <div className="brand">
        <span className="seal" aria-hidden="true">
          ★
        </span>
        <div>
          <b>Kesselbach · Admin</b>
          <span className="muted">Präsidenten-Simulator {VERSION}</span>
        </div>
      </div>
      <p className="muted">Nur für das Admin-Konto. Die Rechte prüft der Server – ohne Admin-Konto bleibt hier alles leer.</p>
      <label>
        E-Mail
        <input id="adm-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        Passwort
        <input id="adm-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
      </label>
      {msg && (
        <p className="msg bad" id="adm-login-msg" role="alert">
          {msg}
        </p>
      )}
      {wait > 0 && (
        <p className="msg bad" role="alert">
          Zu viele Fehlversuche – bitte {wait} s warten.
        </p>
      )}
      <button className="btn primary" disabled={busy || wait > 0} id="adm-login-go">
        {busy ? "Prüfe …" : "Anmelden"}
      </button>
      <button type="button" className="link" onClick={onConfig} id="adm-to-config">
        Server-Einstellungen
      </button>
    </form>
  );
}

// =====================================================================
//  Stadtkarte für den Zuschauer-Modus
// =====================================================================
function CityMap({ row, trail, live }) {
  const S = HALF + 4;
  const inside = row && byId[row.ort] && !byId[row.ort].spot ? row.ort : null;
  const pts = (trail || []).map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const others = (live || []).filter((r) => r !== row && r.x != null && r.z != null);
  return (
    <svg className="map" viewBox={`${-S} ${-S} ${2 * S} ${2 * S}`} role="img" aria-label={row ? `Stadtkarte: ${row.name} ist bei ${placeName(row.ort)}` : "Stadtkarte Kesselbach"} id="adm-map">
      <rect x={-S} y={-S} width={2 * S} height={2 * S} className="m-ground" />
      <circle cx={LAKE.x} cy={LAKE.z} r={LAKE.r} className="m-lake" />
      {ROADS_Z.map((z) => (
        <rect key={`z${z}`} x={-HALF} y={z - ROAD_W / 2} width={2 * HALF} height={ROAD_W} className="m-road" />
      ))}
      {ROADS_X.map((r) => (
        <rect key={`x${r.x}`} x={r.x - ROAD_W / 2} y={r.from} width={ROAD_W} height={r.to - r.from} className="m-road" />
      ))}
      {BUILDINGS.map((b) =>
        b.spot ? (
          <circle key={b.id} cx={b.x} cy={b.z} r={2.4} className={`m-spot ${row?.ort === b.id ? "on" : ""}`} />
        ) : (
          <g key={b.id}>
            <rect x={b.x - b.w / 2} y={b.z - b.d / 2} width={b.w} height={b.d} rx={1} className={`m-b ${inside === b.id ? "on" : ""}`} />
            <text x={b.x} y={b.z + 1} className="m-t">
              {SHORT[b.id] || b.name}
            </text>
          </g>
        )
      )}
      {others.map((r) => (
        <circle key={r.user_id} cx={r.x} cy={r.z} r={1.6} className="m-other" />
      ))}
      {pts && <polyline points={pts} className="m-trail" />}
      {row && row.x != null && row.z != null && (
        <g transform={`translate(${row.x} ${row.z})`} id="adm-map-dot">
          <circle r={6} className="m-pulse" />
          <circle r={2.4} className="m-dot" />
          <text y={-4.5} className="m-name">
            {row.name}
          </text>
        </g>
      )}
    </svg>
  );
}

// =====================================================================
//  Konsole
// =====================================================================
function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Console({ me, onLogout }) {
  const [tab, setTab] = useState("live");
  const [live, setLive] = useState([]);
  const [reports, setReports] = useState([]);
  const [susp, setSusp] = useState([]);
  const [warns, setWarns] = useState([]);
  const [bans, setBans] = useState([]);
  const [tests, setTests] = useState([]);
  const [feed, setFeed] = useState([]);
  const [sel, setSel] = useState(null);
  const [watch, setWatch] = useState(null);
  const [conn, setConn] = useState("verbinde");
  const [note, setNote] = useState(null);
  const [q, setQ] = useState("");
  const [onlyOnline, setOnlyOnline] = useState(true);
  const trails = useRef(new Map());
  const [, setTrailTick] = useState(0); // neue Spurpunkte → Karte neu zeichnen
  const now = useNow(1000);

  const flash = useCallback((text, tone = "good") => {
    setNote({ text, tone, at: Date.now() });
  }, []);
  useEffect(() => {
    if (!note) return undefined;
    const t = setTimeout(() => setNote(null), 4200);
    return () => clearTimeout(t);
  }, [note]);

  const pushTrail = useCallback((r) => {
    if (!r || r.x == null || r.z == null) return;
    const list = trails.current.get(r.user_id) || [];
    const last = list[list.length - 1];
    if (!last || Math.hypot(last[0] - r.x, last[1] - r.z) > 0.4) {
      list.push([r.x, r.z, Date.parse(r.updated_at) || Date.now()]);
      while (list.length > 60) list.shift();
      trails.current.set(r.user_id, list);
      setTrailTick((x) => x + 1);
    }
  }, []);

  const TABLES = useMemo(
    () => ({
      live_status: () => sb.from("live_status").select("*").gte("updated_at", new Date(Date.now() - 24 * 3600e3).toISOString()).order("updated_at", { ascending: false }).limit(300),
      reports: () => sb.from("reports").select("*").order("created_at", { ascending: false }).limit(200),
      suspicions: () => sb.from("suspicions").select("*").order("created_at", { ascending: false }).limit(100),
      warnings: () => sb.from("warnings").select("*").order("created_at", { ascending: false }).limit(300),
      bans: () => sb.from("bans").select("*").order("created_at", { ascending: false }).limit(300),
      test_accounts: () => sb.from("test_accounts").select("*").order("created_at", { ascending: false }).limit(50),
      action_log: () => sb.from("action_log").select("*").order("id", { ascending: false }).limit(200),
    }),
    []
  );
  const SETTERS = { live_status: setLive, reports: setReports, suspicions: setSusp, warnings: setWarns, bans: setBans, test_accounts: setTests, action_log: setFeed };
  const reload = useCallback(
    async (name) => {
      const names = name ? [name] : Object.keys(TABLES);
      const res = await Promise.all(names.map((n) => TABLES[n]().then((r) => [n, r], (e) => [n, { error: e }])));
      let err = null;
      for (const [n, r] of res) {
        if (r.error) err = r.error;
        else {
          SETTERS[n](r.data || []);
          if (n === "live_status") for (const row of r.data || []) pushTrail(row);
        }
      }
      if (err) {
        setConn("fehler");
        flash(`Server: ${String(err.message || err).slice(0, 120)}`, "bad");
        // abgelaufene oder entzogene Rechte: abmelden
        if (!(await checkAdmin())) onLogout("Die Admin-Rechte sind nicht mehr gültig – bitte neu anmelden.");
      }
    },
    [TABLES, flash, pushTrail, onLogout]
  );

  // Erstes Laden + Echtzeit (RLS: nur das Admin-Konto bekommt diese Zeilen) + Abfrage alle 20 s als Rückfall
  useEffect(() => {
    reload();
    const ch = sb
      .channel("admin-konsole")
      .on("postgres_changes", { event: "*", schema: "public", table: "live_status" }, ({ eventType, new: n, old }) => {
        if (eventType === "DELETE") setLive((L) => L.filter((x) => x.user_id !== old?.user_id));
        else if (n?.user_id) {
          setLive((L) => [n, ...L.filter((x) => x.user_id !== n.user_id)]);
          pushTrail(n);
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "action_log" }, ({ new: a }) => a?.id && setFeed((F) => (F.some((x) => x.id === a.id) ? F : [a, ...F].slice(0, 400))))
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => reload("reports"))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "suspicions" }, () => reload("suspicions"))
      .on("postgres_changes", { event: "*", schema: "public", table: "warnings" }, () => reload("warnings"))
      .on("postgres_changes", { event: "*", schema: "public", table: "bans" }, () => reload("bans"))
      .on("postgres_changes", { event: "*", schema: "public", table: "test_accounts" }, () => reload("test_accounts"))
      .subscribe((st) => setConn(st === "SUBSCRIBED" ? "live" : st === "CHANNEL_ERROR" || st === "TIMED_OUT" ? "abfrage" : "verbinde"));
    const poll = setInterval(() => reload(), 20000);
    return () => {
      clearInterval(poll);
      sb.removeChannel(ch);
    };
  }, [reload, pushTrail]);

  const names = useMemo(() => {
    const m = new Map();
    for (const r of live) m.set(r.user_id, r.name);
    for (const t of tests) if (!m.has(t.user_id) && t.label) m.set(t.user_id, t.label);
    return m;
  }, [live, tests]);
  const who = (id) => (id ? names.get(id) || `Spieler ${shortId(id)}` : "–");
  const testSet = useMemo(() => new Set(tests.map((t) => t.user_id)), [tests]);
  const banOf = useMemo(() => new Map(bans.map((b) => [b.user_id, b])), [bans]);
  const warnCount = useMemo(() => {
    const m = new Map();
    for (const w of warns) m.set(w.user_id, (m.get(w.user_id) || 0) + 1);
    return m;
  }, [warns]);
  const online = live.filter((r) => isOnline(r, now));
  const openReports = reports.filter((r) => r.status !== "erledigt").length;

  // Admin-Aktionen (jede geht über RLS – ohne Admin-Konto lehnt der Server ab)
  const event = (type, target, payload = {}) => sb.from("admin_events").insert({ type, target, payload: { ...payload, _by: me.id } });
  const doAct = async (label, fn, after) => {
    const res = await fn();
    const err = Array.isArray(res) ? res.find((r) => r?.error)?.error : res?.error;
    if (err) flash(`${label} fehlgeschlagen: ${err.message}`, "bad");
    else flash(`${label}: erledigt.`);
    if (after) await reload(after);
    return !err;
  };
  const A = {
    warn: (id, reason) => doAct("Verwarnung", async () => [await sb.from("warnings").insert({ user_id: id, reason }), await event("warn", id, { reason })], "warnings"),
    kick: (id) => doAct("Rauswurf", () => event("kick", id, { reason: "Vom Admin getrennt" })),
    ban: (id, reason, hours) => doAct("Sperre", async () => [await sb.from("bans").upsert({ user_id: id, reason, until: hours ? new Date(Date.now() + hours * 3600e3).toISOString() : null }), await event("ban", id, { reason })], "bans"),
    unban: (id) => doAct("Entsperren", () => sb.from("bans").delete().eq("user_id", id), "bans"),
    test: (id, on, label) => doAct(on ? "Testkonto aktiviert" : "Testkonto beendet", async () => [on ? await sb.from("test_accounts").upsert({ user_id: id, label: label || names.get(id) || null }) : await sb.from("test_accounts").delete().eq("user_id", id), await event("testmode", id, { on })], "test_accounts"),
    report: (id, status) => doAct(`Meldung ${STATUS[status]}`, () => sb.from("reports").update({ status }).eq("id", id), "reports"),
    delWarn: (id) => doAct("Warnung gelöscht", () => sb.from("warnings").delete().eq("id", id), "warnings"),
    delSusp: (id) => doAct("Verdacht erledigt", () => sb.from("suspicions").delete().eq("id", id), "suspicions"),
  };

  const ql = q.trim().toLowerCase();
  const rows = live.filter((r) => (!onlyOnline || isOnline(r, now)) && (!ql || r.name.toLowerCase().includes(ql) || r.user_id.startsWith(ql)));
  const selRow = sel ? live.find((r) => r.user_id === sel) : null;
  const watchRow = watch ? live.find((r) => r.user_id === watch) : null;
  const TABS = [
    ["live", "Spieler", online.length],
    ["zuschauen", "Zuschauen", tests.length],
    ["meldungen", "Meldungen", openReports],
    ["verdacht", "Verdacht", susp.length],
    ["warnungen", "Warnungen", warns.length],
    ["sperren", "Sperren", bans.filter((b) => banActive(b, now)).length],
    ["test", "Testkonten", tests.length],
  ];
  return (
    <div className="console" id="adm-console">
      <header className="top">
        <div className="brand">
          <span className="seal" aria-hidden="true">
            ★
          </span>
          <div>
            <b>Kesselbach · Admin</b>
            <span className="muted">
              {online.length} online · <span className={`conn ${conn}`} id="adm-conn">{conn === "live" ? "Live" : conn === "abfrage" ? "Abfrage alle 20 s" : conn === "fehler" ? "Fehler" : "Verbinde …"}</span>
            </span>
          </div>
        </div>
        <span className="grow" />
        <span className="muted who" title="Angemeldet">
          {me.email}
        </span>
        <button className="btn" onClick={() => onLogout()} id="adm-logout">
          Abmelden
        </button>
      </header>
      <nav className="tabs" role="tablist">
        {TABS.map(([id, label, n]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)} id={`adm-tab-${id}`}>
            {label}
            {n > 0 && <span className="count">{n}</span>}
          </button>
        ))}
      </nav>
      {note && (
        <div className={`toast ${note.tone}`} role="status" id="adm-note">
          {note.text}
        </div>
      )}
      <main className="body">
        {tab === "live" && (
          <section className="grid2">
            <div className="card">
              <div className="row">
                <h2>Spieler</h2>
                <span className="grow" />
                <input className="search" placeholder="Name oder Spieler-ID" value={q} onChange={(e) => setQ(e.target.value)} id="adm-search" />
                <label className="check">
                  <input type="checkbox" checked={onlyOnline} onChange={(e) => setOnlyOnline(e.target.checked)} id="adm-only-online" /> nur online
                </label>
              </div>
              {rows.length === 0 ? (
                <p className="muted empty">{onlyOnline ? "Gerade ist niemand online." : "Keine Spieler in den letzten 24 Stunden."}</p>
              ) : (
                <div className="table-wrap">
                  <table className="table" id="adm-players">
                    <thead>
                      <tr>
                        <th>Spieler</th>
                        <th>Rang</th>
                        <th className="num">Geld</th>
                        <th>Ort</th>
                        <th>Macht gerade</th>
                        <th>Zuletzt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.user_id} className={`${sel === r.user_id ? "on" : ""} ${isOnline(r, now) ? "" : "off"}`} onClick={() => setSel(r.user_id)} data-id={r.user_id}>
                          <td>
                            <span className={`dot ${isOnline(r, now) ? "on" : ""}`} aria-hidden="true" />
                            <b>{r.name}</b>
                            <span className="id">{shortId(r.user_id)}</span>
                            {testSet.has(r.user_id) && <span className="tag test">Test</span>}
                            {banActive(banOf.get(r.user_id), now) && <span className="tag bad">Gesperrt</span>}
                            {warnCount.get(r.user_id) > 0 && <span className="tag warn">{warnCount.get(r.user_id)}× verwarnt</span>}
                          </td>
                          <td>{rankName(r.rank)}</td>
                          <td className="num">{fmtEUR(r.money)}</td>
                          <td>{placeName(r.ort)}</td>
                          <td className="ellip">{r.aktion || "–"}</td>
                          <td className="muted">{ago(r.updated_at, now)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <h3>Letzte Aktionen (alle Spieler)</h3>
              <Feed list={feed.slice(0, 40)} who={who} now={now} onPick={setSel} id="adm-feed" />
            </div>
            <PlayerPanel key={sel || "leer"} id={sel} row={selRow} who={who} now={now} feed={feed} warns={warns} bans={bans} susp={susp} reports={reports} isTest={testSet.has(sel)} A={A} onWatch={(id) => { setWatch(id); setTab("zuschauen"); }} onClose={() => setSel(null)} />
          </section>
        )}
        {tab === "zuschauen" && (
          <section className="grid2 watch">
            <div className="card">
              <div className="row">
                <h2>Zuschauen</h2>
                <span className="grow" />
                <select value={watch || ""} onChange={(e) => setWatch(e.target.value || null)} id="adm-watch-sel">
                  <option value="">Testkonto wählen …</option>
                  {tests.map((t) => (
                    <option key={t.user_id} value={t.user_id}>
                      {who(t.user_id)} {t.label && t.label !== who(t.user_id) ? `(${t.label})` : ""} · {shortId(t.user_id)}
                    </option>
                  ))}
                </select>
              </div>
              <CityMap row={watchRow} trail={watch ? trails.current.get(watch) : null} live={live.filter((r) => testSet.has(r.user_id) && isOnline(r, now))} />
              <p className="muted small">Genaue Position nur bei Testkonten (Datenschutz). Normale Spieler erscheinen nur mit Ort, ohne Koordinaten.</p>
            </div>
            <div className="card">
              {!watch ? (
                <div className="empty-help" id="adm-watch-help">
                  <h3>So funktioniert der Zuschauer-Modus</h3>
                  <ol>
                    <li>Muse öffnet im Spiel: Handy → App „Online“ und liest die <b>Spieler-ID</b> vor.</li>
                    <li>Hier im Reiter „Testkonten“ die ID eintragen (oder in der Spielerliste „Als Testkonto“ tippen).</li>
                    <li>Im Spiel erscheint sofort ein Hinweis „Testkonto – der Admin sieht live zu“.</li>
                    <li>Dann hier das Testkonto wählen: Ort, Position und jede Aktion kommen live.</li>
                  </ol>
                </div>
              ) : (
                <>
                  <h2 id="adm-watch-name">{who(watch)}</h2>
                  {watchRow ? (
                    <dl className="facts" id="adm-watch-facts">
                      <dt>Status</dt>
                      <dd>
                        <span className={`dot ${isOnline(watchRow, now) ? "on" : ""}`} /> {isOnline(watchRow, now) ? "online" : "offline"} · {ago(watchRow.updated_at, now)}
                      </dd>
                      <dt>Ort</dt>
                      <dd id="adm-watch-ort">{placeName(watchRow.ort)}</dd>
                      <dt>Macht gerade</dt>
                      <dd id="adm-watch-aktion">{watchRow.aktion || "–"}</dd>
                      <dt>Spielzeit</dt>
                      <dd>{gameTime(watchRow)}</dd>
                      <dt>Rang</dt>
                      <dd>{rankName(watchRow.rank)}</dd>
                      <dt>Geld</dt>
                      <dd>{fmtEUR(watchRow.money)}</dd>
                      <dt>Position</dt>
                      <dd>{watchRow.x != null ? `x ${watchRow.x.toFixed(1)} · z ${watchRow.z.toFixed(1)}` : "noch keine (kommt mit der nächsten Meldung)"}</dd>
                    </dl>
                  ) : (
                    <p className="muted">Noch keine Live-Daten von diesem Konto. Sobald das Spiel online ist, erscheinen sie hier.</p>
                  )}
                  <h3>Aktionen live</h3>
                  <Feed list={feed.filter((a) => a.user_id === watch).slice(0, 60)} now={now} id="adm-watch-feed" />
                </>
              )}
            </div>
          </section>
        )}
        {tab === "meldungen" && (
          <section className="card">
            <h2>Meldungen von Spielern</h2>
            {reports.length === 0 ? (
              <p className="muted empty">Keine Meldungen.</p>
            ) : (
              <ul className="list" id="adm-reports">
                {reports.map((r) => (
                  <li key={r.id} className={`item ${r.status}`}>
                    <div className="row">
                      <span className={`tag ${r.kind === "fehler" ? "" : "warn"}`}>{KIND[r.kind] || r.kind}</span>
                      <span className={`tag st-${r.status}`}>{STATUS[r.status]}</span>
                      <span className="muted">{dateTime(r.created_at)}</span>
                      <span className="grow" />
                      {r.status !== "in_arbeit" && r.status !== "erledigt" && (
                        <button className="btn sm" onClick={() => A.report(r.id, "in_arbeit")}>
                          In Arbeit
                        </button>
                      )}
                      {r.status !== "erledigt" && (
                        <button className="btn sm primary" onClick={() => A.report(r.id, "erledigt")}>
                          Erledigt
                        </button>
                      )}
                    </div>
                    <p className="body-text">{r.body}</p>
                    <p className="muted small">
                      Von <button className="link" onClick={() => { setSel(r.reporter); setTab("live"); setOnlyOnline(false); }}>{who(r.reporter)}</button>
                      {r.target && (
                        <>
                          {" "}
                          über <button className="link" onClick={() => { setSel(r.target); setTab("live"); setOnlyOnline(false); }}>{who(r.target)}</button>
                        </>
                      )}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {tab === "verdacht" && (
          <section className="card">
            <h2>Anti-Cheat: auffällige Sprünge</h2>
            <p className="muted small">Der Server markiert ungewöhnlich große Sprünge bei Geld, Followern oder Rang in kurzer Zeit. Ein Verdacht ist kein Beweis – erst ansehen, dann handeln.</p>
            {susp.length === 0 ? (
              <p className="muted empty">Nichts Auffälliges.</p>
            ) : (
              <ul className="list" id="adm-susp">
                {susp.map((s) => (
                  <li key={s.id} className="item">
                    <div className="row">
                      <span className="tag warn">{SUSP[s.kind] || s.kind}</span>
                      <b>{s.name || who(s.user_id)}</b>
                      <span className="muted">
                        {s.kind === "geld" ? fmtEUR(s.delta) : s.kind === "rang" ? `+${s.delta} Ränge` : `+${Number(s.delta).toLocaleString("de-DE")}`} in {s.seconds} s · {dateTime(s.created_at)}
                      </span>
                      <span className="grow" />
                      <button className="btn sm" onClick={() => { setSel(s.user_id); setTab("live"); setOnlyOnline(false); }}>
                        Ansehen
                      </button>
                      <button className="btn sm" onClick={() => A.delSusp(s.id)}>
                        Erledigt
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {tab === "warnungen" && (
          <section className="card">
            <h2>Warnungen</h2>
            {warns.length === 0 ? (
              <p className="muted empty">Keine Warnungen.</p>
            ) : (
              <ul className="list" id="adm-warns">
                {warns.map((w) => (
                  <li key={w.id} className="item">
                    <div className="row">
                      <b>{who(w.user_id)}</b>
                      <span className="id">{shortId(w.user_id)}</span>
                      <span className="muted">{dateTime(w.created_at)}</span>
                      <span className="grow" />
                      <button className="btn sm" onClick={() => A.delWarn(w.id)}>
                        Löschen
                      </button>
                    </div>
                    <p className="body-text">{w.reason || "ohne Grund"}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {tab === "sperren" && <BansTab bans={bans} who={who} now={now} A={A} />}
        {tab === "test" && <TestTab tests={tests} who={who} live={live} now={now} A={A} onWatch={(id) => { setWatch(id); setTab("zuschauen"); }} />}
      </main>
      <footer className="foot muted small">Datenschutz: Diese Seite zeigt nur Spieldaten (Spielname, Rang, Spielgeld, Ort im Spiel, Aktionen im Spiel). Keine Passwörter, E-Mail-Adressen, IP-Adressen oder Gerätedaten. Genaue Positionen nur bei Testkonten.</footer>
    </div>
  );
}

function Feed({ list, who, now, onPick, id }) {
  if (!list.length) return <p className="muted empty">Noch keine Aktionen.</p>;
  return (
    <ul className="feed" id={id}>
      {list.map((a) => (
        <li key={a.id}>
          <span className="t muted">{ago(a.created_at, now)}</span>
          {who && (
            <button className="link" onClick={() => onPick?.(a.user_id)}>
              {who(a.user_id)}
            </button>
          )}
          <b>{a.aktion}</b>
          {a.ort && <span className="muted"> · {placeName(a.ort)}</span>}
          {a.detail && <span className="detail">{a.detail}</span>}
        </li>
      ))}
    </ul>
  );
}

function PlayerPanel({ id, row, who, now, feed, warns, bans, susp, reports, isTest, A, onWatch, onClose }) {
  const [log, setLog] = useState([]);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState(24);
  const [confirm, setConfirm] = useState(null);
  useEffect(() => {
    if (!id) return;
    sb.from("action_log")
      .select("*")
      .eq("user_id", id)
      .order("id", { ascending: false })
      .limit(50)
      .then(({ data }) => setLog(data || []));
  }, [id]);
  if (!id)
    return (
      <div className="card side muted" id="adm-detail-empty">
        <h2>Spieler-Details</h2>
        <p>Tippe in der Liste auf einen Spieler, um seine letzten Aktionen, Warnungen und Meldungen zu sehen und zu verwarnen, zu sperren oder als Testkonto zu markieren.</p>
      </div>
    );
  const merged = [...feed.filter((a) => a.user_id === id), ...log].filter((a, i, arr) => arr.findIndex((b) => b.id === a.id) === i).sort((a, b) => b.id - a.id).slice(0, 50);
  const myWarns = warns.filter((w) => w.user_id === id);
  const ban = bans.find((b) => b.user_id === id);
  const banned = banActive(ban, now);
  const mySusp = susp.filter((s) => s.user_id === id);
  const myReports = reports.filter((r) => r.target === id || r.reporter === id);
  const ask = (what, fn) => {
    if (confirm === what) {
      setConfirm(null);
      fn();
    } else setConfirm(what);
  };
  const R = reason.trim();
  return (
    <div className="card side" id="adm-detail">
      <div className="row">
        <h2>{row?.name || who(id)}</h2>
        <span className="grow" />
        <button className="btn sm" onClick={onClose} aria-label="Schließen">
          ✕
        </button>
      </div>
      <p className="muted small">
        Spieler-ID <code id="adm-detail-id">{id}</code>
        {isTest && <span className="tag test">Testkonto</span>}
        {banned && <span className="tag bad">Gesperrt{ban.until ? ` bis ${dateTime(ban.until)}` : ""}</span>}
      </p>
      {row && (
        <dl className="facts">
          <dt>Status</dt>
          <dd>
            <span className={`dot ${isOnline(row, now) ? "on" : ""}`} /> {isOnline(row, now) ? "online" : "offline"} · {ago(row.updated_at, now)}
          </dd>
          <dt>Rang</dt>
          <dd>{rankName(row.rank)}</dd>
          <dt>Geld</dt>
          <dd>{fmtEUR(row.money)}</dd>
          <dt>Ort</dt>
          <dd>{placeName(row.ort)}</dd>
          <dt>Macht gerade</dt>
          <dd>{row.aktion || "–"}</dd>
          <dt>Spielzeit</dt>
          <dd>{gameTime(row)}</dd>
          <dt>Version</dt>
          <dd>{row.version || "–"}</dd>
        </dl>
      )}
      <div className="actions">
        {isTest ? (
          <>
            <button className="btn primary" onClick={() => onWatch(id)} id="adm-act-watch">
              Zuschauen
            </button>
            <button className="btn" onClick={() => A.test(id, false)} id="adm-act-test-off">
              Testkonto beenden
            </button>
          </>
        ) : (
          <button className="btn" onClick={() => A.test(id, true, row?.name)} id="adm-act-test-on">
            Als Testkonto (Zuschauen)
          </button>
        )}
      </div>
      <label className="reason">
        Grund (für Verwarnung oder Sperre)
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="z. B. Beleidigung im Chat" id="adm-reason" />
      </label>
      <div className="actions">
        <button className="btn" disabled={!R} onClick={() => A.warn(id, R).then((ok) => ok && setReason(""))} id="adm-act-warn">
          Verwarnen
        </button>
        <button className="btn" onClick={() => ask("kick", () => A.kick(id))} id="adm-act-kick">
          {confirm === "kick" ? "Wirklich trennen?" : "Rauswerfen"}
        </button>
        {banned ? (
          <button className="btn" onClick={() => ask("unban", () => A.unban(id))} id="adm-act-unban">
            {confirm === "unban" ? "Wirklich entsperren?" : "Entsperren"}
          </button>
        ) : (
          <>
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))} id="adm-ban-hours" aria-label="Dauer der Sperre">
              {BAN_TIMES.map(([h, l]) => (
                <option key={h} value={h}>
                  {l}
                </option>
              ))}
            </select>
            <button className="btn danger" disabled={!R} onClick={() => ask("ban", () => A.ban(id, R, hours).then((ok) => ok && setReason("")))} id="adm-act-ban">
              {confirm === "ban" ? "Wirklich sperren?" : "Sperren"}
            </button>
          </>
        )}
      </div>
      <h3>Letzte Aktionen</h3>
      <Feed list={merged} now={now} id="adm-detail-feed" />
      {myWarns.length > 0 && (
        <>
          <h3>Warnungen ({myWarns.length})</h3>
          <ul className="mini">
            {myWarns.map((w) => (
              <li key={w.id}>
                {dateTime(w.created_at)} · {w.reason || "ohne Grund"}
              </li>
            ))}
          </ul>
        </>
      )}
      {mySusp.length > 0 && (
        <>
          <h3>Anti-Cheat</h3>
          <ul className="mini">
            {mySusp.map((s) => (
              <li key={s.id}>
                {SUSP[s.kind] || s.kind}: {s.kind === "geld" ? fmtEUR(s.delta) : s.delta} in {s.seconds} s · {dateTime(s.created_at)}
              </li>
            ))}
          </ul>
        </>
      )}
      {myReports.length > 0 && (
        <>
          <h3>Meldungen</h3>
          <ul className="mini">
            {myReports.map((r) => (
              <li key={r.id}>
                {r.reporter === id ? "hat gemeldet" : "wurde gemeldet"} · {KIND[r.kind]} · {STATUS[r.status]} · „{r.body.slice(0, 80)}“
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function BansTab({ bans, who, now, A }) {
  const [id, setId] = useState("");
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState(24);
  const ok = UUID.test(id.trim()) && reason.trim();
  return (
    <section className="card">
      <h2>Sperren</h2>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) A.ban(id.trim(), reason.trim(), hours).then((r) => r && (setId(""), setReason("")));
        }}
      >
        <input placeholder="Spieler-ID (vollständig)" value={id} onChange={(e) => setId(e.target.value)} className="grow" id="adm-ban-id" />
        <input placeholder="Grund" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} id="adm-ban-reason" />
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Dauer">
          {BAN_TIMES.map(([h, l]) => (
            <option key={h} value={h}>
              {l}
            </option>
          ))}
        </select>
        <button className="btn danger" disabled={!ok} id="adm-ban-add">
          Sperren
        </button>
      </form>
      {bans.length === 0 ? (
        <p className="muted empty">Niemand ist gesperrt.</p>
      ) : (
        <ul className="list" id="adm-bans">
          {bans.map((b) => (
            <li key={b.user_id} className={`item ${banActive(b, now) ? "" : "off"}`}>
              <div className="row">
                <b>{who(b.user_id)}</b>
                <span className="id">{shortId(b.user_id)}</span>
                <span className="muted">{banActive(b, now) ? (b.until ? `bis ${dateTime(b.until)}` : "dauerhaft") : "abgelaufen"}</span>
                <span className="grow" />
                <button className="btn sm" onClick={() => A.unban(b.user_id)}>
                  Entsperren
                </button>
              </div>
              <p className="body-text">{b.reason || "ohne Grund"}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TestTab({ tests, who, live, now, A, onWatch }) {
  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const ok = UUID.test(id.trim());
  return (
    <section className="card">
      <h2>Testkonten (Zuschauer-Modus)</h2>
      <p className="muted small">Bei Testkonten sieht der Admin live, wo die Figur in Kesselbach ist und was sie im Spiel macht. Das Spiel zeigt dem Testkonto dabei sichtbar an, dass zugeschaut wird. Übertragen werden nur Spieldaten.</p>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) A.test(id.trim(), true, label.trim() || null).then((r) => r && (setId(""), setLabel("")));
        }}
      >
        <input placeholder="Spieler-ID aus dem Spiel (Handy → Online)" value={id} onChange={(e) => setId(e.target.value)} className="grow" id="adm-test-id" />
        <input placeholder="Bezeichnung, z. B. Muse (Test)" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} id="adm-test-label" />
        <button className="btn primary" disabled={!ok} id="adm-test-add">
          Als Testkonto eintragen
        </button>
      </form>
      {tests.length === 0 ? (
        <p className="muted empty">Noch keine Testkonten.</p>
      ) : (
        <ul className="list" id="adm-tests">
          {tests.map((t) => {
            const r = live.find((x) => x.user_id === t.user_id);
            return (
              <li key={t.user_id} className="item">
                <div className="row">
                  <span className={`dot ${isOnline(r, now) ? "on" : ""}`} />
                  <b>{t.label || who(t.user_id)}</b>
                  <span className="id">{shortId(t.user_id)}</span>
                  <span className="muted">{r ? `${placeName(r.ort)} · ${ago(r.updated_at, now)}` : "noch nicht online gesehen"}</span>
                  <span className="grow" />
                  <button className="btn sm primary" onClick={() => onWatch(t.user_id)}>
                    Zuschauen
                  </button>
                  <button className="btn sm" onClick={() => A.test(t.user_id, false)}>
                    Beenden
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// =====================================================================
//  Rahmen: Konfiguration → Anmeldung → Konsole
// =====================================================================
function AdminApp() {
  const [cfg, setCfg] = useState(loadCfg);
  const [phase, setPhase] = useState("check");
  const [me, setMe] = useState(null);
  const [bye, setBye] = useState("");
  useEffect(() => {
    if (!cfg.url || !cfg.key || !validUrl(cfg.url)) {
      setPhase("config");
      return;
    }
    const s = client(cfg);
    s.auth
      .getSession()
      .then(async ({ data }) => {
        const u = data?.session?.user;
        if (u && !u.is_anonymous && (await checkAdmin())) {
          setMe(u);
          setPhase("ok");
        } else {
          if (u) await s.auth.signOut();
          setPhase("login");
        }
      })
      .catch(() => setPhase("login"));
  }, [cfg]);
  const logout = useCallback(async (why) => {
    try {
      await sb?.auth.signOut();
    } catch {
      /* egal */
    }
    setMe(null);
    setBye(typeof why === "string" ? why : "Abgemeldet.");
    setPhase("login");
  }, []);
  // Automatisch abmelden, wenn länger niemand die Seite bedient
  useEffect(() => {
    if (phase !== "ok") return undefined;
    let last = Date.now();
    const touch = () => (last = Date.now());
    const evs = ["pointerdown", "keydown", "wheel"];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => Date.now() - last > IDLE_MS && logout("Nach 30 Minuten ohne Bedienung automatisch abgemeldet."), 15000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, touch));
    };
  }, [phase, logout]);
  if (phase === "check") return <div className="center muted">Prüfe Anmeldung …</div>;
  if (phase === "config")
    return (
      <div className="center">
        <ConfigForm
          cfg={cfg}
          onSave={(c) => {
            sb = null;
            setCfg(c);
          }}
        />
      </div>
    );
  if (phase === "login")
    return (
      <div className="center">
        {bye && (
          <p className="msg" id="adm-bye">
            {bye}
          </p>
        )}
        <LoginForm
          onOk={(u) => {
            setBye("");
            setMe(u);
            setPhase("ok");
          }}
          onConfig={() => setPhase("config")}
        />
      </div>
    );
  return <Console me={me} onLogout={logout} />;
}

createRoot(document.getElementById("root")).render(<AdminApp />);
