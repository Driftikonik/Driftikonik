// =====================================================================
//  Online-Mehrspieler über Supabase – mit automatischem Offline-Fallback
//  • Anonyme Anmeldung, Cloud-Spielstände (Tabelle saves)
//  • Echtzeit-Positionen über Realtime-Channels (Presence + Broadcast)
//  • Globale Wahlen (elections/candidates/votes, RPC cast_vote)
//  • Adminrechte NUR mit dem Admin-Konto (E-Mail + Passwort, is_admin)
//    und Admin-Ereignisse (admin_events, server_state) – RLS prüft alles
//  • Live-Status, Aktionsprotokoll, Meldungen und Testkonten für die
//    Admin-Seite (admin.html) – nur Spieldaten, keine Gerätedaten
//  • Support-Tickets, Klipp-Beiträge, Trends, Anti-Cheat (player_stats)
//  Ohne Konfiguration oder ohne Verbindung läuft das Spiel offline weiter:
//  Mitspieler sind dann die lokalen KI-Bots, Admin-Werkzeuge wirken lokal.
//  Spieleentwickler: Niyadim
// =====================================================================
import { createClient } from "@supabase/supabase-js";
import { VERSION } from "../data.js";

const CFG_KEY = "praesim-online-v1";
const LOCAL_TICKETS = "praesim-tickets-v1";
const ENV_URL = typeof __SUPABASE_URL__ !== "undefined" ? __SUPABASE_URL__ : "";
const ENV_KEY = typeof __SUPABASE_ANON_KEY__ !== "undefined" ? __SUPABASE_ANON_KEY__ : "";
const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* Speicher blockiert */
  }
};

// Reihenfolge: Einstellungen im Spiel > window.PRAESIM_CONFIG (z. B. config.js der PWA) > Build-Variablen
export function onlineConfig() {
  const ls = read(CFG_KEY) || {};
  const w = (typeof window !== "undefined" && window.PRAESIM_CONFIG) || {};
  const url = (ls.url || w.SUPABASE_URL || ENV_URL || "").trim();
  const key = (ls.key || w.SUPABASE_ANON_KEY || ENV_KEY || "").trim();
  return { url, key, enabled: ls.enabled !== false, source: ls.url ? "Spiel" : w.SUPABASE_URL ? "config.js" : ENV_URL ? "Build" : "keine" };
}
export function saveOnlineConfig(cfg) {
  write(CFG_KEY, { ...(read(CFG_KEY) || {}), ...cfg });
}
const validUrl = (u) => /^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i.test(u);

const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what}: Zeitüberschreitung`)), ms))]);

// ---------------- Zustand (für React per useSyncExternalStore) ----------------
const listeners = new Set();
let state = { mode: "offline", reason: "Nicht verbunden", userId: null, isAdmin: false, testMode: false, players: [], server: null, banned: null, lastSync: null };
const set = (patch) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
export const netState = {
  get: () => state,
  sub: (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
// Ereignisse an das Spiel (Admin-Aktionen, Positionen, Server-Zustand, Tickets)
export const netBus = typeof EventTarget !== "undefined" ? new EventTarget() : { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
const emit = (type, detail) => netBus.dispatchEvent(new CustomEvent(type, { detail }));

let sb = null;
let world = null;
let db = null;
let profile = null;
let retryTimer = null;
const remote = new Map(); // userId → { name, rank, look, x, z, ry, anim, ghost, t }
let ghost = false;
let lastPos = 0;

export const isOnline = () => state.mode === "online" && !!sb;

export async function connect(p) {
  profile = p || profile;
  clearTimeout(retryTimer);
  const cfg = onlineConfig();
  if (!cfg.enabled) return set({ mode: "offline", reason: "Online-Modus ausgeschaltet" });
  if (!cfg.url || !cfg.key) return set({ mode: "offline", reason: "Offline: Für diese Version ist kein Online-Server eingerichtet. Du spielst mit zehn KI-Mitspielern." });
  if (!validUrl(cfg.url)) return set({ mode: "offline", reason: "Ungültige SUPABASE_URL" });
  await disconnect(true);
  set({ mode: "connecting", reason: "Verbinde mit Kesselbach-Server …" });
  try {
    sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, storageKey: "praesim-auth", autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 12 } } });
    let { data: sess } = await withTimeout(sb.auth.getSession(), 8000, "Sitzung");
    let user = sess?.session?.user;
    if (!user) {
      const { data, error } = await withTimeout(sb.auth.signInAnonymously(), 9000, "Anmeldung");
      if (error) throw error;
      user = data.user;
    }
    // Der Server muss wirklich antworten (eine gespeicherte Sitzung allein reicht nicht)
    const srvRes = await withTimeout(sb.from("server_state").select("*").eq("id", 1).maybeSingle(), 8000, "Server");
    if (srvRes.error) throw new Error(srvRes.error.message || "Server antwortet nicht");
    const { data: ban, error: banErr } = await withTimeout(sb.from("bans").select("reason, until").eq("user_id", user.id).maybeSingle(), 8000, "Sperrliste");
    if (banErr) throw new Error(banErr.message);
    if (ban && (!ban.until || new Date(ban.until) > new Date())) {
      set({ mode: "banned", reason: `Gesperrt: ${ban.reason || "Verstoß gegen die Regeln"}`, banned: ban, userId: user.id });
      await disconnect(true);
      return state;
    }
    // Adminrechte entscheidet der Server (nur das eingetragene, nicht anonyme Admin-Konto)
    const admRes = user.is_anonymous ? { data: false } : await sb.rpc("is_admin").then((r) => r, () => ({ data: false }));
    const srv = srvRes.data;
    set({ userId: user.id, isAdmin: admRes.data === true, server: srv || null });
    subscribeWorld(user.id);
    subscribeDb(user.id);
    set({ mode: "online", reason: "Verbunden", lastSync: Date.now() });
    emit("server", srv);
    lastLive = 0;
    await checkTestMode();
    clearInterval(testPoll);
    testPoll = setInterval(checkTestMode, 60000);
    if (liveSnap) publishLive(liveSnap, true);
    return state;
  } catch (e) {
    console.warn("Online-Modus nicht verfügbar:", e);
    await disconnect(true);
    set({ mode: "offline", reason: `Server nicht erreichbar – Offline-Modus (${String(e.message || e).slice(0, 80)})` });
    retryTimer = setTimeout(() => connect(), 60000);
    return state;
  }
}
export async function disconnect(silent = false) {
  clearTimeout(retryTimer);
  clearInterval(testPoll);
  if (state.testMode) set({ testMode: false });
  try {
    if (world) await sb?.removeChannel(world);
    if (db) await sb?.removeChannel(db);
  } catch {
    /* egal */
  }
  world = db = null;
  remote.clear();
  if (!silent) set({ mode: "offline", reason: "Abgemeldet", players: [] });
  sb = silent ? sb : null;
}

function pushPlayers() {
  const now = Date.now();
  for (const [id, r] of remote) if (now - r.t > 20000) remote.delete(id);
  set({ players: [...remote.entries()].filter(([, r]) => !r.ghost || state.isAdmin).map(([id, r]) => ({ id, ...r })) });
}
function subscribeWorld(uid) {
  world = sb.channel("kesselbach-world", { config: { presence: { key: uid }, broadcast: { self: false } } });
  world
    .on("presence", { event: "sync" }, () => {
      const st = world.presenceState();
      for (const [id, metas] of Object.entries(st)) {
        if (id === uid) continue;
        const m = metas[metas.length - 1] || {};
        remote.set(id, { ...(remote.get(id) || {}), name: String(m.name || "Gast").slice(0, 24), rank: m.rank | 0, look: m.look || null, ghost: !!m.ghost, t: Date.now() });
      }
      for (const id of [...remote.keys()]) if (!st[id]) remote.delete(id);
      pushPlayers();
    })
    .on("broadcast", { event: "pos" }, ({ payload: p }) => {
      if (!p?.id || p.id === uid) return;
      const r = remote.get(p.id) || { name: "Gast", rank: 0 };
      remote.set(p.id, { ...r, x: +p.x || 0, z: +p.z || 0, ry: +p.ry || 0, anim: String(p.anim || "idle").slice(0, 5), t: Date.now() });
      emit("pos", { id: p.id, ...remote.get(p.id) });
    })
    .subscribe(async (status) => {
      if (status === "SUBSCRIBED") await world.track({ name: profile?.name || "Gast", rank: profile?.rank || 0, look: profile?.look || null, ghost });
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        set({ mode: "offline", reason: "Verbindung verloren – Offline-Modus, neuer Versuch in 30 s" });
        retryTimer = setTimeout(() => connect(), 30000);
      }
    });
}
function subscribeDb(uid) {
  db = sb
    .channel("kesselbach-db")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "admin_events" }, ({ new: ev }) => {
      // eigene Admin-Aktionen wurden lokal schon angewendet
      if (ev.payload?._by === uid) return;
      if (ev.type === "testmode") {
        if (ev.target === uid) checkTestMode();
        return;
      }
      if (!ev.target || ev.target === uid || ev.target === "all") emit("admin", { type: ev.type, payload: ev.payload || {}, target: ev.target === uid ? "p" : ev.target, at: ev.created_at });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "server_state" }, ({ new: srv }) => {
      set({ server: srv });
      emit("server", srv);
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "ticket_messages" }, ({ new: m }) => emit("ticket", m))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "klipp_posts", filter: `user_id=eq.${uid}` }, ({ new: k }) => k.deleted && emit("admin", { type: "klipp_delete", payload: { id: k.client_id } }))
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "suspicions" }, ({ new: s }) => state.isAdmin && emit("suspicion", s))
    .subscribe();
}

// ---------------- Spielerdaten ----------------
export function updateProfile(p) {
  profile = { ...profile, ...p };
  if (isOnline() && world) world.track({ name: profile.name, rank: profile.rank, look: profile.look, ghost }).catch(() => {});
}
export function sendPos(x, z, ry, anim) {
  if (!isOnline() || !world || ghost) return;
  const now = Date.now();
  if (now - lastPos < 180) return;
  lastPos = now;
  world.send({ type: "broadcast", event: "pos", payload: { id: state.userId, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, ry: Math.round(ry * 100) / 100, anim: String(anim || "idle") } }).catch(() => {});
}
export function setGhost(on) {
  ghost = !!on;
  updateProfile({});
}
export const remotePlayers = () => remote;

let lastSave = 0;
export async function cloudSave(g, force = false) {
  if (!isOnline()) return { ok: false, reason: state.reason };
  if (!force && Date.now() - lastSave < 30000) return { ok: true, skipped: true };
  lastSave = Date.now();
  const { error } = await sb.from("saves").upsert({ user_id: state.userId, data: g, version: g.v || 3, updated_at: new Date().toISOString() });
  if (!error) set({ lastSync: Date.now() });
  return { ok: !error, reason: error?.message };
}
export async function cloudLoad() {
  if (!isOnline()) return { ok: false, reason: state.reason };
  const { data, error } = await sb.from("saves").select("data, updated_at").eq("user_id", state.userId).maybeSingle();
  return { ok: !error && !!data, data: data?.data || null, at: data?.updated_at, reason: error?.message || (!data ? "Kein Cloud-Spielstand" : null) };
}
let lastStats = 0;
export function publishStats(p, force = false) {
  if (!isOnline() || (!force && Date.now() - lastStats < 20000)) return Promise.resolve();
  lastStats = Date.now();
  const row = { user_id: state.userId, name: `${p.vorname} ${p.nachname}`.slice(0, 40), rank: p.rank, money: Math.round(p.money), followers: Math.round(p.followers), updated_at: new Date().toISOString() };
  const ext = { ...row, age: Math.max(0, Math.min(150, Math.round(p.alter ?? 30))), job: p.job?.id || null, trophies: Object.keys(p.trophiesRef || {}).length, licenses: Object.keys(p.licenses || {}).join(",") || null, wanted: Math.max(0, Math.min(5, p.wanted || 0)) };
  // ältere Server ohne die neuen Spalten (vor Version 1.5): Grundzeile senden
  return sb.from("player_stats").upsert(ext).then((r) => (r?.error ? sb.from("player_stats").upsert(row) : r)).then(() => {}, () => {});
}
export function postClip(clip) {
  if (!isOnline()) return;
  sb.from("klipp_posts").insert({ user_id: state.userId, client_id: String(clip.id), title: String(clip.title || "").slice(0, 120), hashtags: clip.tags || [], views: Math.round(clip.views || 0) }).then(() => {}, () => {});
}
export async function trends() {
  if (!isOnline()) return [];
  const { data } = await sb.from("trends").select("hashtag, until").gt("until", new Date().toISOString()).order("created_at", { ascending: false }).limit(5);
  return (data || []).map((t) => t.hashtag);
}

// ---------------- Globale Wahlen ----------------
export async function openElections() {
  if (!isOnline()) return [];
  const { data } = await sb.from("elections").select("id, office, title, ends_at, status, winner_name, candidates(id, name, party, votes, user_id)").in("status", ["open", "closed"]).order("ends_at", { ascending: false }).limit(5);
  return data || [];
}
export async function runForOffice(electionId, name, party) {
  if (!isOnline()) return { error: state.reason };
  const { error } = await sb.rpc("run_for_office", { p_election: electionId, p_name: name, p_party: party || null });
  return error ? { error: error.message } : { ok: true };
}
export async function castVote(candidateId) {
  if (!isOnline()) return { error: state.reason };
  const { error } = await sb.rpc("cast_vote", { p_candidate: candidateId });
  return error ? { error: error.message } : { ok: true };
}

// ---------------- Admin ----------------
// Anmeldung mit dem Admin-Konto. Zuerst mit einem eigenen, nicht gespeicherten Zugang prüfen –
// so bleibt bei falschen Daten oder einem Nicht-Admin-Konto die eigene Spieler-Sitzung unberührt.
export async function adminAccountLogin(email, password) {
  if (!isOnline()) return { ok: false, reason: "Für das Admin-Konto braucht es eine Server-Verbindung." };
  const cfg = onlineConfig();
  const probe = createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "praesim-auth-pruefung" } });
  try {
    const { data, error } = await withTimeout(probe.auth.signInWithPassword({ email: String(email || "").trim(), password: String(password || "") }), 10000, "Anmeldung");
    if (error || !data?.session) return { ok: false, reason: "Anmeldung fehlgeschlagen. E-Mail oder Passwort stimmt nicht." };
    const { data: ok } = await probe.rpc("is_admin");
    if (ok !== true) {
      await probe.auth.signOut().catch(() => {});
      return { ok: false, reason: "Dieses Konto hat keine Admin-Rechte." };
    }
    // Sitzung des Admin-Kontos übernehmen und neu verbinden (Presence, Kanäle, Rechte)
    const { error: e2 } = await sb.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    if (e2) return { ok: false, reason: e2.message };
    await connect();
    return { ok: state.isAdmin, reason: state.isAdmin ? null : state.reason };
  } catch (e) {
    return { ok: false, reason: `Server nicht erreichbar (${String(e.message || e).slice(0, 60)})` };
  }
}
// Admin-Konto abmelden: danach spielt dieses Gerät wieder als anonymer Spieler
export async function adminAccountLogout() {
  if (!sb || !state.isAdmin) return;
  try {
    await sb.auth.signOut();
  } catch {
    /* egal */
  }
  set({ isAdmin: false });
  await connect();
}
// Admin-Ereignis an einen Spieler (target = userId) oder alle ("all")
export async function adminSend(type, payload = {}, target = "all") {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.from("admin_events").insert({ type, payload: { ...payload, _by: state.userId }, target });
  return { ok: !error, reason: error?.message };
}
export async function adminServer(patch) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.from("server_state").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", 1);
  return { ok: !error, reason: error?.message };
}
export async function adminBan(userId, reason, hours) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const until = hours ? new Date(Date.now() + hours * 3600e3).toISOString() : null;
  const { error } = await sb.from("bans").upsert({ user_id: userId, reason, until });
  if (!error) await adminSend("ban", { reason }, userId);
  return { ok: !error, reason: error?.message };
}
export async function adminWarnings(userId) {
  if (!isOnline()) return 0;
  const { count } = await sb.from("warnings").select("id", { count: "exact", head: true }).eq("user_id", userId);
  return count || 0;
}
export async function adminAddWarning(userId, reason) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.from("warnings").insert({ user_id: userId, reason });
  if (!error) await adminSend("warn", { reason }, userId);
  return { ok: !error };
}
export async function adminSuspicions() {
  if (!isOnline() || !state.isAdmin) return [];
  const { data } = await sb.from("suspicions").select("*").order("created_at", { ascending: false }).limit(30);
  return data || [];
}
export async function adminClips() {
  if (!isOnline() || !state.isAdmin) return [];
  const { data } = await sb.from("klipp_posts").select("*").eq("deleted", false).order("created_at", { ascending: false }).limit(40);
  return data || [];
}
export async function adminDeleteClip(id) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.from("klipp_posts").update({ deleted: true }).eq("id", id);
  return { ok: !error };
}
export async function adminPushTrend(tag, hours = 24) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.from("trends").insert({ hashtag: tag, until: new Date(Date.now() + hours * 3600e3).toISOString() });
  if (!error) await adminSend("trend", { tag });
  return { ok: !error };
}
export async function adminElection(office, title, hours) {
  if (!isOnline() || !state.isAdmin) return { ok: false, local: true };
  const { error } = await sb.rpc("open_election", { p_office: office, p_title: title, p_hours: hours });
  return { ok: !error, reason: error?.message };
}

// ---------------- Live-Status, Aktionsprotokoll, Meldungen, Testkonten ----------------
// Nur Spieldaten: Spielname, Rang, Spielgeld, Ort im Spiel, Spieltag/-uhrzeit, Tätigkeit.
// Koordinaten nur bei Testkonten (Zuschauer-Modus) – der Server löscht sie sonst ohnehin.
const LIVE_MS = 30000;
const LIVE_TEST_MS = 2000;
let liveSnap = null;
let lastLive = 0;
let lastLiveKey = "";
let testPoll = null;
let actTimes = [];
const cut = (v, n) => (v == null || v === "" ? null : String(v).slice(0, n));
const clampN = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : null);
export async function checkTestMode() {
  if (!isOnline() || !state.userId) return state.testMode;
  const { data, error } = await sb.from("test_accounts").select("user_id").eq("user_id", state.userId).maybeSingle().then((r) => r, () => ({ error: true }));
  if (error) return state.testMode;
  const on = !!data;
  if (on !== state.testMode) {
    set({ testMode: on });
    emit("testmode", { on });
    lastLive = 0;
    if (liveSnap) publishLive(liveSnap, true);
  }
  return on;
}
export function publishLive(snap, force = false) {
  if (snap) liveSnap = snap;
  if (!isOnline() || ghost || !liveSnap) return;
  const now = Date.now();
  const s = liveSnap;
  const key = `${s.ort}|${s.aktion}`;
  const every = state.testMode ? LIVE_TEST_MS : LIVE_MS;
  // im Takt; Ortswechsel oder neue Tätigkeit sofort (aber höchstens alle 2 s)
  if (!force && now - lastLive < every && !(key !== lastLiveKey && now - lastLive >= LIVE_TEST_MS)) return;
  lastLive = now;
  lastLiveKey = key;
  const pos = state.testMode && Number.isFinite(s.x) && Number.isFinite(s.z);
  const row = {
    user_id: state.userId,
    name: cut(s.name, 40) || "Gast",
    rank: clampN(s.rank, 0, 9) | 0,
    money: Math.round(clampN(s.money, -1e12, 1e12) || 0),
    ort: cut(s.ort, 40),
    x: pos ? Math.round(clampN(s.x, -400, 400) * 100) / 100 : null,
    z: pos ? Math.round(clampN(s.z, -400, 400) * 100) / 100 : null,
    tag: clampN(s.tag, 0, 1000000) | 0,
    uhr: s.uhr == null ? null : Math.round(clampN(s.uhr, 0, 48) * 100) / 100,
    aktion: cut(s.aktion, 80),
    version: cut(VERSION, 16),
    updated_at: new Date().toISOString(),
  };
  sb.from("live_status").upsert(row).then(() => {}, () => {});
}
export function logAction(aktion, detail, snap) {
  if (!isOnline() || ghost || !aktion) return;
  const now = Date.now();
  actTimes = actTimes.filter((t) => now - t < 60000);
  if (actTimes.length >= 25) return; // der Server erlaubt 30 pro Minute
  actTimes.push(now);
  const s = snap || liveSnap || {};
  sb.from("action_log").insert({ aktion: cut(aktion, 80), detail: cut(detail, 160), ort: cut(s.ort, 40), tag: clampN(s.tag, 0, 1000000), uhr: s.uhr == null ? null : Math.round(clampN(s.uhr, 0, 48) * 100) / 100 }).then(() => {}, () => {});
  if (liveSnap) publishLive({ ...liveSnap, ...(snap || {}), aktion: cut(aktion, 80) }, state.testMode);
}
export const REPORT_KINDS = [
  ["fehler", "Spielfehler"],
  ["cheat", "Jemand schummelt"],
  ["beleidigung", "Beleidigung"],
  ["spam", "Spam"],
  ["sonstiges", "Sonstiges"],
];
export async function sendReport(kind, body, target = null) {
  if (!isOnline()) return { ok: false, reason: "Melden geht nur mit Server-Verbindung." };
  const text = String(body || "").trim();
  if (text.length < 3) return { ok: false, reason: "Bitte kurz beschreiben, was passiert ist." };
  const { error } = await sb.from("reports").insert({ kind, body: text.slice(0, 500), target: target || null });
  if (error) return { ok: false, reason: /Zu viele/.test(error.message) ? "Zu viele Meldungen – bitte in einer Stunde noch einmal." : error.message };
  return { ok: true };
}

// ---------------- Support-Tickets (online: Tabellen, offline: lokal) ----------------
const localTickets = () => read(LOCAL_TICKETS) || [];
const saveLocal = (list) => {
  write(LOCAL_TICKETS, list);
  emit("ticket", null);
};
export async function listTickets(all = false) {
  if (isOnline()) {
    let q = sb.from("tickets").select("id, user_id, subject, status, created_at, ticket_messages(id, sender, is_admin, body, created_at)").order("created_at", { ascending: false }).limit(30);
    if (!all) q = q.eq("user_id", state.userId);
    const { data } = await q;
    return (data || []).map((t) => ({ ...t, messages: (t.ticket_messages || []).sort((a, b) => a.created_at.localeCompare(b.created_at)) }));
  }
  return localTickets();
}
export async function openTicket(subject, body, who = "Spieler") {
  if (isOnline()) {
    const { data, error } = await sb.from("tickets").insert({ user_id: state.userId, subject }).select("id").single();
    if (error) return { error: error.message };
    await sb.from("ticket_messages").insert({ ticket_id: data.id, sender: state.userId, is_admin: false, body });
    return { ok: true, id: data.id };
  }
  const id = "t" + Date.now().toString(36);
  saveLocal([{ id, user_id: who, subject, status: "offen", created_at: new Date().toISOString(), messages: [{ id: id + "m", is_admin: false, body, created_at: new Date().toISOString() }] }, ...localTickets()].slice(0, 40));
  return { ok: true, id };
}
export async function replyTicket(id, body, asAdmin = false) {
  if (isOnline()) {
    const { error } = await sb.from("ticket_messages").insert({ ticket_id: id, sender: state.userId, is_admin: asAdmin, body });
    if (asAdmin && !error) await sb.from("tickets").update({ status: "beantwortet" }).eq("id", id);
    return error ? { error: error.message } : { ok: true };
  }
  saveLocal(localTickets().map((t) => (t.id === id ? { ...t, status: asAdmin ? "beantwortet" : "offen", messages: [...t.messages, { id: id + Date.now(), is_admin: asAdmin, body, created_at: new Date().toISOString() }] } : t)));
  return { ok: true };
}
export async function closeTicket(id) {
  if (isOnline()) {
    await sb.from("tickets").update({ status: "geschlossen" }).eq("id", id);
    return { ok: true };
  }
  saveLocal(localTickets().map((t) => (t.id === id ? { ...t, status: "geschlossen" } : t)));
  return { ok: true };
}
