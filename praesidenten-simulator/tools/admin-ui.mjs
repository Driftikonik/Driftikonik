// Admin-Seite + Zuschauer-Modus gegen den lokalen Supabase-Ersatz (echtes PostgreSQL mit setup.sql):
// • Admin-Konto (E-Mail) meldet sich auf admin.html an, falsches Passwort und Nicht-Admin werden abgewiesen
// • Muse spielt anonym; der Admin macht sie zum Testkonto → Hinweis im Spiel, Position und Aktionen live
// • Meldung aus dem Spiel, Verwarnung, Sperre; Spieler sehen keine fremden Daten
// Start: bash tools/online-test.sh tools/admin-ui.mjs   (Fotos: SHOTS=<ordner>)
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const GAME = "file://" + path.join(root, "dist/pwa/index.html");
const ADMIN = "file://" + path.join(root, "dist/pwa/admin.html");
const API = "http://localhost:54321";
const KEY = "lokaler-anon-key";
const db = new pg.Client({ host: process.env.PGSOCK, port: Number(process.env.PGPORT || 55433), user: "postgres", database: "t" });
await db.connect();
const q = async (sql, v) => (await db.query(sql, v)).rows;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);
const shot = async (p, n) => SHOTS && (await p.screenshot({ path: path.join(SHOTS, n + ".png") }));
const until = (p, fn, arg, label, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => (errors.push(label), false));
const watchErrors = (page, name) => {
  page.on("pageerror", (e) => errors.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource|status of 4\d\d/.test(m.text()) && errors.push(`${name} console: ${m.text()}`));
};
const api = async (p, opts = {}) => {
  const r = await fetch(API + p, { ...opts, headers: { apikey: KEY, "content-type": "application/json", ...(opts.headers || {}) } });
  const t = await r.text();
  let j = null;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  return { status: r.status, body: j };
};

async function game(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  watchErrors(page, name);
  await page.goto(GAME);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-online-v1", JSON.stringify({ url: "http://localhost:54321", key: "lokaler-anon-key", enabled: true }));
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new", { timeout: 30000 });
  await page.evaluate(() => document.querySelector("#btn-new").click());
  await page.waitForTimeout(300);
  await page.click("#bio-unten");
  await page.fill("#c-vorname", name);
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 60000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 60000 });
  if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 10000 }).catch(() => errors.push(`${name}: Tutorial lässt sich nicht überspringen`));
  return page;
}
async function adminPage() {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  watchErrors(page, "Admin-Seite");
  await page.goto(ADMIN);
  await page.evaluate(() => localStorage.setItem("praesim-admin-cfg", JSON.stringify({ url: "http://localhost:54321", key: "lokaler-anon-key-fuer-die-admin-seite" })));
  await page.reload();
  return page;
}
const login = async (p, email, pw) => {
  await p.waitForSelector("#adm-login", { timeout: 15000 });
  await p.fill("#adm-email", email);
  await p.fill("#adm-pw", pw);
  await p.click("#adm-login-go");
};

try {
  step("Admin-Konto anlegen (wie im Supabase-Dashboard) und in „admins“ eintragen");
  const ADMIN_MAIL = "niyadim-admin@test.invalid";
  const ADMIN_PW = "Sehr-geheim-2026!";
  const su = await api("/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: ADMIN_MAIL, password: ADMIN_PW }) });
  if (su.status !== 200) errors.push(`Admin-Konto nicht angelegt (${su.status})`);
  const other = await api("/auth/v1/signup", { method: "POST", body: JSON.stringify({ email: "spieler@test.invalid", password: "Spieler-Passwort-1" }) });
  if (other.status !== 200) errors.push("Zweites E-Mail-Konto nicht angelegt");
  await q("insert into public.admins (user_id) select id from auth.users where lower(email) = lower($1)", [ADMIN_MAIL]);
  const adminId = (await q("select id::text from auth.users where email = $1", [ADMIN_MAIL]))[0]?.id;

  step("Muse spielt anonym und ist online");
  const M = await game("Muse");
  await until(M, () => window.__praesimNet.netState.get().mode === "online", null, "Muse kommt nicht online", 45000);
  const museId = await M.evaluate(() => window.__praesimNet.netState.get().userId);
  if (!museId) errors.push("Muse hat keine Spieler-ID");
  if (await M.evaluate(() => window.__praesimNet.netState.get().isAdmin)) errors.push("Anonymer Spieler gilt als Admin");
  await M.waitForFunction(() => true);
  // Live-Status kommt sofort nach dem Verbinden
  for (let i = 0; i < 30 && !(await q("select 1 from public.live_status where user_id = $1", [museId])).length; i++) await M.waitForTimeout(500);
  const ls = (await q("select name, ort, x, z, test_mode, version from public.live_status where user_id = $1", [museId]))[0];
  if (!ls) errors.push("Kein Live-Status von Muse");
  else {
    if (!/^Muse/.test(ls.name)) errors.push(`Live-Status: falscher Name ${ls.name}`);
    if (ls.x != null || ls.z != null || ls.test_mode) errors.push("Normale Spieler dürfen keine Koordinaten senden");
    if (!ls.version) errors.push("Live-Status ohne Spielversion");
  }

  step("Spieler-ID im Spiel: Handy → Online");
  await M.keyboard.press("m");
  await M.click("#app-online");
  await M.waitForSelector("#online-player-id", { timeout: 8000 });
  const shown = (await M.textContent("#online-player-id")).trim();
  if (shown !== museId) errors.push(`Angezeigte Spieler-ID ${shown} ≠ ${museId}`);
  if (await M.locator("#online-testmode").count()) errors.push("Testmodus-Hinweis, obwohl kein Testkonto");
  await shot(M, "a1-spieler-id");

  step("Spieler sehen keine fremden Daten (direkt über die Schnittstelle)");
  const museToken = await M.evaluate(() => JSON.parse(localStorage.getItem("praesim-auth") || "{}").access_token || "");
  if (!museToken) errors.push("Kein Token von Muse gefunden");
  const H = { authorization: `Bearer ${museToken}` };
  const r1 = await api("/rest/v1/rpc/is_admin", { method: "POST", headers: H, body: "{}" });
  if (r1.body !== false) errors.push(`is_admin für Muse: ${JSON.stringify(r1.body)}`);
  const r2 = await api("/rest/v1/test_accounts", { method: "POST", headers: H, body: JSON.stringify({ user_id: museId }) });
  if (r2.status < 400) errors.push("Muse konnte sich selbst zum Testkonto machen");
  const r3 = await api("/rest/v1/admin_events", { method: "POST", headers: H, body: JSON.stringify({ type: "news", payload: {} }) });
  if (r3.status < 400) errors.push("Muse konnte Admin-Ereignisse senden");

  step("Admin-Seite: falsches Passwort und Nicht-Admin werden abgewiesen");
  const P = await adminPage();
  await login(P, ADMIN_MAIL, "falsch");
  await until(P, () => /fehlgeschlagen/.test(document.querySelector("#adm-login-msg")?.textContent || ""), null, "Falsches Passwort ohne Meldung");
  if (await P.locator("#adm-console").count()) errors.push("Konsole trotz falschem Passwort");
  await login(P, "spieler@test.invalid", "Spieler-Passwort-1");
  await until(P, () => /keine Admin-Rechte/.test(document.querySelector("#adm-login-msg")?.textContent || ""), null, "Nicht-Admin-Konto ohne Meldung");
  if (await P.locator("#adm-console").count()) errors.push("Konsole für Nicht-Admin");
  await shot(P, "a2-admin-login");

  step("Admin-Seite: Anmeldung mit dem Admin-Konto, Spielerliste live");
  await login(P, ADMIN_MAIL, ADMIN_PW);
  await P.waitForSelector("#adm-console", { timeout: 15000 });
  await until(P, (id) => !!document.querySelector(`#adm-players tr[data-id="${id}"]`), museId, "Muse fehlt in der Spielerliste");
  await until(P, () => /Live/.test(document.querySelector("#adm-conn")?.textContent || ""), null, "Admin-Seite ohne Echtzeit-Verbindung");
  const row = await P.textContent(`#adm-players tr[data-id="${museId}"]`).catch(() => "");
  if (!/Arbeitslos|Bürger/.test(row)) errors.push(`Rang fehlt in der Zeile: ${row}`);
  if (/@/.test(await P.textContent("#adm-players"))) errors.push("E-Mail-Adresse in der Spielerliste");

  step("Muse handelt im Spiel → Aktion erscheint live auf der Admin-Seite");
  await M.keyboard.press("Escape").catch(() => {});
  await M.evaluate(() => window.__praesimPhoneClose?.());
  await M.waitForTimeout(300);
  await M.evaluate(() => window.__praesimAct("akt", "meditation"));
  await until(P, () => (document.querySelector("#adm-feed")?.textContent || "").includes("Meditation"), null, "Aktion von Muse erscheint nicht im Aktionsfeed", 20000);

  step("Admin macht Muse zum Testkonto → sichtbarer Hinweis im Spiel");
  await P.click(`#adm-players tr[data-id="${museId}"]`);
  await P.waitForSelector("#adm-detail", { timeout: 5000 });
  await shot(P, "a3-admin-spielerliste");
  await P.click("#adm-act-test-on");
  await until(M, () => !!document.querySelector("#net-testmode"), null, "Kein Testkonto-Hinweis im Spiel", 20000);
  if (!(await q("select 1 from public.test_accounts where user_id = $1", [museId])).length) errors.push("Testkonto nicht gespeichert");

  step("Zuschauer-Modus: Position und Ort live");
  await M.evaluate(() => window.__praesimWorld.teleport(-18, 3, 0));
  await P.click("#adm-tab-zuschauen");
  await P.selectOption("#adm-watch-sel", museId);
  await until(P, () => !!document.querySelector("#adm-map-dot"), null, "Kein Punkt auf der Karte", 20000);
  const dot1 = await P.getAttribute("#adm-map-dot", "transform").catch(() => "");
  if (!/translate\(-1[6-9]/.test(dot1 || "")) errors.push(`Punkt an falscher Stelle: ${dot1}`);
  await M.evaluate(() => window.__praesimWorld.teleport(18, 3, 0));
  await until(P, () => /translate\(1[6-9]/.test(document.querySelector("#adm-map-dot")?.getAttribute("transform") || ""), null, "Punkt folgt Muse nicht (live)", 15000);
  // wie ein Spieler: vor die Tür der Sparkasse gehen und „Betreten“ tippen
  // Öffnungszeiten beachten: um 10 Uhr hat die Sparkasse geöffnet
  await M.evaluate(() => { window.__praesimWorld.setClock?.(10); window.__praesimWorld.teleport(-18, -4.4, Math.PI); window.__praesimWorld.snapCamera?.(); });
  await M.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").includes("Sparkasse"), null, { timeout: 15000 }).catch(() => errors.push("Sparkassen-Tür nicht erreicht"));
  await M.evaluate(() => document.querySelector("#w-enter")?.click());
  await M.waitForFunction(() => window.__praesimWorld?.mode === "interior", null, { timeout: 20000 }).catch(() => errors.push("Sparkasse nicht betreten"));
  await until(P, () => /Sparkasse/.test(document.querySelector("#adm-watch-ort")?.textContent || ""), null, "Ort „Sparkasse“ kommt nicht an", 15000);
  await M.evaluate(() => window.__praesimAct("lotto"));
  await until(P, () => (document.querySelector("#adm-watch-feed")?.textContent || "").includes("Lottoschein"), null, "Aktion im Zuschauer-Feed fehlt", 15000);
  await shot(P, "a4-zuschauen-karte");
  await shot(M, "a5-muse-testkonto-hinweis");
  await M.evaluate(() => window.__praesimWorld.exit?.());
  await M.waitForFunction(() => window.__praesimWorld?.mode !== "interior", null, { timeout: 15000 }).catch(() => {});
  await M.waitForTimeout(1200);

  step("Meldung aus dem Spiel → Admin-Seite → erledigt");
  for (let i = 0; i < 3 && !(await M.$("#app-online")); i++) {
    await M.keyboard.press("m");
    await M.waitForTimeout(900);
    if (await M.$("#phone-back")) await M.click("#phone-back").catch(() => {});
  }
  await M.click("#app-online");
  await M.waitForSelector("#rep-body", { timeout: 8000 });
  await M.selectOption("#rep-kind", "fehler");
  await M.fill("#rep-body", "Die Kasse im Kiosk reagiert nicht auf Tippen.");
  await M.click("#rep-send");
  await M.waitForTimeout(800);
  await shot(M, "a6-meldung-im-spiel");
  await P.click("#adm-tab-meldungen");
  await until(P, () => (document.querySelector("#adm-reports")?.textContent || "").includes("Kasse im Kiosk"), null, "Meldung kommt nicht an", 15000);
  await shot(P, "a7-admin-meldungen");
  await P.click("#adm-reports .item button.primary");
  for (let i = 0; i < 20 && (await q("select status from public.reports"))[0]?.status !== "erledigt"; i++) await P.waitForTimeout(250);
  if ((await q("select status from public.reports"))[0]?.status !== "erledigt") errors.push("Meldung nicht auf erledigt gesetzt");

  step("Verwarnen und Sperren");
  await P.click("#adm-tab-live");
  await P.click(`#adm-players tr[data-id="${museId}"]`);
  await P.fill("#adm-reason", "Testverwarnung");
  await P.click("#adm-act-warn");
  for (let i = 0; i < 20 && !(await q("select 1 from public.warnings where user_id = $1", [museId])).length; i++) await P.waitForTimeout(250);
  if (!(await q("select 1 from public.warnings where user_id = $1", [museId])).length) errors.push("Verwarnung nicht gespeichert");
  await P.fill("#adm-reason", "Testsperre");
  await P.selectOption("#adm-ban-hours", "1");
  await P.click("#adm-act-ban");
  await P.click("#adm-act-ban");
  await until(M, () => window.__praesimNet.netState.get().mode !== "online", null, "Gesperrte Spielerin bleibt online", 15000);
  const banned = await api("/rest/v1/action_log", { method: "POST", headers: H, body: JSON.stringify({ aktion: "trotz Sperre" }) });
  if (banned.status < 400) errors.push("Gesperrte Spielerin kann weiter Aktionen schreiben");
  await shot(P, "a8-admin-gesperrt");

  step("Abmelden: Konsole weg, Sitzung beendet");
  await P.click("#adm-logout");
  await P.waitForSelector("#adm-login", { timeout: 8000 });
  if (adminId && (await P.evaluate(() => Object.keys(sessionStorage).some((k) => k.includes("praesim-admin-auth") && sessionStorage.getItem(k)?.includes("access_token"))))) errors.push("Admin-Sitzung nach dem Abmelden noch gespeichert");
} catch (e) {
  errors.push("Abbruch: " + (e.stack || e.message));
} finally {
  await browser.close();
  await db.end();
}
if (errors.length) {
  console.log("FEHLER:\n- " + errors.join("\n- "));
  process.exit(1);
}
console.log("Admin-Seite + Zuschauer-Modus: alles OK");
