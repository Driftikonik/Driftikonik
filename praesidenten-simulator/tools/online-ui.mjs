// Zwei Geräte gleichzeitig online (Spieler A, Admin B) gegen den lokalen Supabase-Ersatz:
// Anmeldung, Presence, Positionen, Cloud-Spielstand, Adminrechte nur mit Admin-Konto,
// alle Live-Admin-Werkzeuge auf einen echten zweiten Spieler, globale Wahl, Tickets.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const pg = require("pg");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = "file://" + path.join(root, "dist/pwa/index.html");
const db = new pg.Client({ host: process.env.PGSOCK, port: Number(process.env.PGPORT || 55433), user: "postgres", database: "t" });
await db.connect();
const q = async (sql, v) => (await db.query(sql, v)).rows;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);

async function device(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push(`${name} console: ${m.text()}`));
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-online-v1", JSON.stringify({ url: "http://localhost:54321", key: "lokaler-anon-key", enabled: true }));
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  // Titelbild mit 3D-Stadt: im Software-Renderer mit zwei Geräten sehr langsam,
  // daher den Knopf direkt auslösen (Playwright wartet sonst auf ruhige Frames)
  await page.waitForSelector("#btn-new", { timeout: 30000 });
  await page.evaluate(() => document.querySelector("#btn-new").click());
  await page.waitForTimeout(300);
  await page.click("#bio-unten");
  await page.fill("#c-vorname", name);
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 60000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 60000 });
  if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 10000 }).catch(async () => {
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `o0-${name}-tut.png`) });
    errors.push(`${name}: Tutorial lässt sich nicht überspringen`);
  });
  await page.evaluate(() => (window.__praesimSfx = []));
  return page;
}
const net = (p) => p.evaluate(() => {
  const s = window.__praesimNet.netState.get();
  return { mode: s.mode, reason: s.reason, userId: s.userId, isAdmin: s.isAdmin, players: s.players.map((x) => x.id) };
});
const until = (p, fn, arg, label, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => (errors.push(label), false));
const vis = async (p, sel) => (await p.locator(sel).count()) > 0 && (await p.locator(sel).first().isVisible());
const shot = async (p, n) => SHOTS && (await p.screenshot({ path: path.join(SHOTS, n + ".png") }));

try {
  step("Zwei Geräte verbinden sich (anonyme Anmeldung, Presence)");
  const A = await device("Anna");
  const B = await device("Bert");
  await until(A, () => window.__praesimNet.netState.get().mode === "online", null, "A kommt nicht online", 45000);
  await until(B, () => window.__praesimNet.netState.get().mode === "online", null, "B kommt nicht online", 45000);
  const na = await net(A);
  let nb = await net(B);
  if (!na.userId || !nb.userId || na.userId === nb.userId) errors.push("Keine eigenen Benutzer-IDs");
  await until(A, (id) => window.__praesimNet.netState.get().players.some((x) => x.id === id), nb.userId, "A sieht B nicht (Presence)");
  await until(B, (id) => window.__praesimNet.netState.get().players.some((x) => x.id === id), na.userId, "B sieht A nicht (Presence)");
  const badge = await A.textContent("#w-panel-building, body").then(() => A.evaluate(() => document.querySelector("#net-badge")?.textContent || ""));
  if ((await q("select count(*)::int n from auth.users"))[0].n !== 2) errors.push("Anmeldungen nicht in auth.users");

  step("Echtzeit-Positionen in der 3D-Stadt");
  await B.evaluate(() => window.__praesimWorld.teleport(18, 3.5, 0));
  await until(A, (id) => { const r = window.__praesimWorld.remotes.get(id); return r && Math.hypot(r.mesh.position.x - 18, r.mesh.position.z - 3.5) < 2; }, nb.userId, "B erscheint bei A nicht an der richtigen Stelle");
  await A.evaluate(() => window.__praesimWorld.teleport(16, 3.5, Math.PI / 2));
  await A.waitForTimeout(800);
  await shot(A, "o1-mitspieler");

  step("Cloud-Spielstand speichern und laden");
  await A.keyboard.press("m");
  await A.click("#app-online");
  await A.click("#cloud-up");
  await A.waitForTimeout(800);
  const sv = await q("select user_id, data->'player'->>'vorname' v from public.saves");
  if (!sv.some((r) => r.user_id === na.userId && r.v === "Anna")) errors.push("Cloud-Spielstand fehlt in der Tabelle saves");
  await A.click("#cloud-down");
  await A.waitForTimeout(500);
  await A.keyboard.press("Escape");

  step("Admin-Login im Spiel: nur mit dem Admin-Konto (E-Mail), nie mit dem alten Passwort");
  // Admin-Konto wie im Supabase-Dashboard anlegen und im Block „ADMIN-KONTO“ eintragen
  const su = await fetch("http://localhost:54321/auth/v1/signup", { method: "POST", headers: { apikey: "lokaler-anon-key", "content-type": "application/json" }, body: JSON.stringify({ email: "admin@test.invalid", password: "Admin-Passwort-2026" }) });
  if (su.status !== 200) errors.push(`Admin-Konto nicht angelegt (${su.status})`);
  await q("insert into public.admins (user_id) select id from auth.users where email = 'admin@test.invalid'");
  await B.click("#btn-menu");
  await B.click("#menu-admin");
  await B.waitForSelector("#admin-email", { timeout: 8000 });
  // das alte Passwort aus dem Spielcode bringt online nichts mehr
  await B.fill("#admin-email", "admin@test.invalid");
  await B.fill("#admin-pw", "nidirab23");
  await B.click("#admin-submit");
  await until(B, () => /fehlgeschlagen/.test(document.querySelector("#admin-msg")?.textContent || ""), null, "Altes Passwort ohne Fehlermeldung");
  if (await B.evaluate(() => window.__praesimNet.netState.get().isAdmin)) errors.push("Altes Passwort gibt online Adminrechte");
  await B.fill("#admin-pw", "Admin-Passwort-2026");
  await B.click("#admin-submit");
  await until(B, () => window.__praesimNet.netState.get().isAdmin && window.__praesimNet.netState.get().mode === "online", null, "B erhält mit dem Admin-Konto keine Serverrechte", 25000);
  nb = await net(B);
  if (!(await q("select user_id::text from public.admins")).some((r) => r.user_id === nb.userId)) errors.push("B ist nicht mit dem Admin-Konto angemeldet");
  if ((await q("select user_id::text from public.admins")).some((r) => r.user_id === na.userId)) errors.push("A hat unberechtigt Adminrechte");
  await until(A, (id) => window.__praesimNet.netState.get().players.some((x) => x.id === id), nb.userId, "A sieht den Admin nach dem Kontowechsel nicht");
  await B.waitForSelector("#admin-tab-live", { timeout: 10000 });
  await B.click("#admin-tab-live");
  await B.click("#admin-open-live");
  await B.waitForSelector("#live-admin");
  await B.waitForFunction(() => window.__praesimWorld?.time > 0.3, null, { timeout: 30000 });

  step("Admin-Polizei: rote Warnung mit Alarm auf dem Gerät von A");
  await B.click("#live-tab-police");
  await until(B, (id) => !!document.querySelector(`#live-p-${CSS.escape(id)}`), na.userId, "A fehlt in der Spielerliste der Admin-Polizei");
  await B.click(`#live-p-${na.userId}`);
  await B.fill(".live-police input.admin-input", "Bitte keine Werbung im Chat");
  await B.click("#live-warn");
  await until(A, () => !!document.querySelector(".alert-overlay"), null, "Rotes Warnsymbol erscheint bei A nicht");
  if (!(await A.evaluate(() => window.__praesimSfx.includes("alarm")))) errors.push("Alarmton bei A wurde nicht ausgelöst");
  const warnTxt = await A.textContent(".alert-overlay").catch(() => "");
  if (!warnTxt.includes("Werbung")) errors.push("Warntext kommt bei A nicht an");
  await shot(A, "o2-warnung");
  if ((await q("select count(*)::int n from public.warnings where user_id = $1", [na.userId]))[0].n !== 1) errors.push("Verwarnungs-Zähler (warnings) stimmt nicht");
  await A.click("#alert-ok");

  step("Zuschauerkamera und Teleport zu A");
  await B.click("#live-spectate");
  await until(B, () => window.__praesimWorld.spectating !== null, null, "Zuschauerkamera startet nicht");
  await B.click("#spectate-end");
  await B.click("#live-tab-teleport");
  await B.locator("#live-admin button.admin-btn", { hasText: "Anna" }).first().click();
  await B.waitForTimeout(400);
  const dAB = await B.evaluate((id) => { const w = window.__praesimWorld; const r = w.remotes.get(id); return Math.hypot(w.player.position.x - r.mesh.position.x, w.player.position.z - r.mesh.position.z); }, na.userId);
  if (!(dAB < 4)) errors.push(`Teleport zu A ungenau (${dAB})`);

  step("Breaking News an alle");
  await B.click("#live-tab-news");
  await B.fill("#live-news", "Live aus Kesselbach: Serverfest heute Abend");
  await B.click("#live-news-send");
  await until(A, () => (document.querySelector("#breaking-news")?.textContent || "").includes("Serverfest"), null, "Eilmeldung kommt bei A nicht an");

  step("Belohnung an alle (Geld, Follower, Baumaterial)");
  const mA0 = await A.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")).player.money);
  await B.click("#live-tab-reward");
  await B.fill("#reward-money", "1234");
  await B.fill("#reward-material", "500");
  await B.click("#reward-send");
  await until(A, (m0) => { const s = JSON.parse(localStorage.getItem("praesim-save-v3")); return Math.round(s.player.money - m0) === 1234 && s.player.flags.baumaterial === 500; }, mA0, "Belohnung kommt bei A nicht an");

  step("Wetter und Stadtfest live für alle");
  await B.click("#live-tab-weather");
  await B.click("#w-schnee");
  await B.click("#ev-stadtfest");
  await until(A, () => window.__praesimWorld.fx.weather === "schnee" && (window.__praesimWorld.fx.layers.fest?.children.length || 0) > 0, null, "Wetter/Stadtfest kommt bei A nicht an");
  if ((await q("select weather, event from public.server_state"))[0].weather !== "schnee") errors.push("server_state.weather nicht gesetzt");

  step("Globale Wahl: öffnen, kandidieren, abstimmen");
  await B.click("#elect-praesident");
  await B.waitForTimeout(600);
  if ((await q("select count(*)::int n from public.elections where status = 'open'"))[0].n !== 1) errors.push("Wahl wurde nicht geöffnet");
  await A.keyboard.press("m");
  if (await vis(A, "#phone-back")) await A.click("#phone-back");
  await A.click("#app-online");
  await A.waitForTimeout(800);
  await A.locator("#online-app button", { hasText: "Selbst kandidieren" }).first().click();
  await A.waitForTimeout(700);
  if ((await q("select count(*)::int n from public.candidates"))[0].n !== 1) errors.push("Kandidatur fehlt");
  await B.keyboard.press("m").catch(() => {});
  await B.evaluate(() => window.__praesimNet.openElections()).then(async (els) => {
    const cid = els[0]?.candidates?.[0]?.id;
    const r = cid ? await B.evaluate((c) => window.__praesimNet.castVote(c), cid) : { error: "kein Kandidat" };
    if (r.error) errors.push("Abstimmen: " + r.error);
    const r2 = cid ? await B.evaluate((c) => window.__praesimNet.castVote(c), cid) : null;
    if (!r2?.error) errors.push("Doppelte Stimme wurde angenommen");
  });
  await A.locator("#online-app button", { hasText: "Aktualisieren" }).first().click();
  await A.waitForTimeout(600);
  if ((await q("select votes from public.candidates"))[0]?.votes !== 1) errors.push("Stimme nicht gezählt");
  await shot(A, "o3-wahl");
  await A.keyboard.press("Escape");
  await B.keyboard.press("Escape").catch(() => {});

  step("Support-Ticket von A, Antwort vom Admin live");
  await A.keyboard.press("m");
  if (await vis(A, "#phone-back")) await A.click("#phone-back");
  await A.click("#app-support");
  await A.fill("#ticket-subject", "Auto steckt fest");
  await A.fill("#ticket-body", "Mein Auto steht in der Hecke am Park.");
  await A.click("#ticket-send");
  await B.click("#live-tab-support");
  await until(B, () => (document.querySelector("#live-support")?.textContent || "").includes("Auto steckt fest"), null, "Ticket erscheint beim Admin nicht");
  await B.fill("#support-reply", "Wir schleppen es sofort ab!");
  await B.click("#support-send");
  await until(A, () => (document.querySelector("#support-app")?.textContent || "").includes("Wir schleppen"), null, "Antwort erscheint bei A nicht live");
  await shot(A, "o4-support");
  await A.keyboard.press("Escape");

  step("Anti-Cheat: Geldsprung von A wird serverseitig markiert");
  await A.evaluate(async () => {
    const run = window.__praesimRun;
    let s;
    run((d) => (s = d.player));
    await window.__praesimNet.publishStats(s, true);
    run((d) => (d.player.money += 900000));
    run((d) => (s = d.player));
    await window.__praesimNet.publishStats(s, true);
  });
  await A.waitForTimeout(500);
  if (!(await q("select count(*)::int n from public.suspicions where user_id = $1 and kind = 'geld'", [na.userId]))[0].n) errors.push("Server-Trigger markiert den Geldsprung nicht");
  await B.click("#live-tab-ac");
  await until(B, () => (document.querySelector(".live-body")?.textContent || "").includes("(online)"), null, "Anti-Cheat-Markierung erscheint beim Admin nicht");

  step("Klipp: Video von A löschen, Hashtag in die Trends");
  await A.evaluate(() => {
    window.__praesimRun((d) => {
      d.social = d.social || { clips: [] };
      d.social.clips = [{ id: "clip-test-1", day: d.day, topic: "politik", views: 500, total: 900, flag: null }, ...(d.social.clips || [])];
    });
    window.__praesimNet.postClip({ id: "clip-test-1", title: "Mein Testclip", tags: ["#test"], views: 500 });
  });
  await A.waitForTimeout(600);
  await B.click("#live-tab-klipp");
  await B.click("#live-tab-weather");
  await B.click("#live-tab-klipp");
  await until(B, () => (document.querySelector(".live-body")?.textContent || "").includes("Mein Testclip"), null, "Video von A erscheint nicht in der Zensur-Liste");
  await B.locator(".live-row", { hasText: "Mein Testclip" }).locator("button").click();
  await until(A, () => JSON.parse(localStorage.getItem("praesim-save-v3")).social.clips.find((c) => c.id === "clip-test-1")?.flag === "removed", null, "Gelöschtes Video bleibt bei A sichtbar");
  await B.fill("#trend-tag", "#serverfest");
  await B.click("#trend-push");
  await until(A, () => (JSON.parse(localStorage.getItem("praesim-save-v3")).adminTrends || []).some((t) => t.tag === "#serverfest"), null, "Trend kommt bei A nicht an");

  step("Freeze und Auftauen von A");
  await B.click("#live-tab-police");
  await B.click(`#live-p-${na.userId}`);
  await B.click("#live-freeze");
  await until(A, () => (document.querySelector("#server-lock")?.textContent || "").includes("Eingefroren"), null, "Freeze wirkt bei A nicht");
  await B.click("#live-freeze");
  await until(A, () => !document.querySelector("#server-lock"), null, "Auftauen wirkt bei A nicht");

  step("Ghost-Modus: B verschwindet bei A");
  await B.click("#live-tab-ghost");
  await B.click("#live-ghost");
  await until(A, (id) => !window.__praesimWorld.remotes.has(id), nb.userId, "Ghost-Admin bleibt bei A sichtbar");
  await B.click("#live-ghost");

  step("Wartungsmodus mit Countdown und automatischer Cloud-Sicherung");
  const t0 = (await q("select updated_at from public.saves where user_id = $1", [na.userId]))[0].updated_at;
  await B.click("#live-tab-maint");
  await B.fill("#maint-min", "0");
  await B.click("#maint-start");
  await until(A, () => (document.querySelector("#server-lock")?.textContent || "").includes("Wartung"), null, "Wartungssperre erscheint bei A nicht");
  await A.waitForTimeout(1200);
  const t1 = (await q("select updated_at from public.saves where user_id = $1", [na.userId]))[0].updated_at;
  if (!(t1 > t0)) errors.push("Wartung sichert den Spielstand von A nicht in der Cloud");
  await shot(A, "o5-wartung");
  await until(B, () => !!document.querySelector("#lock-admin-end"), null, "Admin kann die Wartung nicht beenden");
  await B.click("#lock-admin-end");
  await until(A, () => !document.querySelector("#server-lock"), null, "Wartungsende kommt bei A nicht an");

  step("Kick und Bann");
  await B.click("#live-tab-police");
  await B.click(`#live-p-${na.userId}`);
  await B.click("#live-kick");
  await until(A, () => (document.querySelector("#server-lock")?.textContent || "").includes("geworfen"), null, "Kick wirkt bei A nicht");
  await until(A, () => window.__praesimNet.netState.get().mode !== "online", null, "A bleibt nach dem Kick verbunden");
  await B.click(`#live-p-${na.userId}`).catch(() => {});
  await B.evaluate((id) => window.__praesimNet.adminBan(id, "Test-Bann", 0), na.userId);
  if (!(await q("select count(*)::int n from public.bans where user_id = $1", [na.userId]))[0].n) errors.push("Bann nicht gespeichert");
  await A.evaluate(() => window.__praesimNet.connect());
  await until(A, () => window.__praesimNet.netState.get().mode === "banned", null, "Gebannter Spieler kommt wieder online");
  await until(A, () => (document.querySelector("#server-lock")?.textContent || "").includes("Gesperrt"), null, "Bann-Sperre erscheint bei A nicht");
  await shot(A, "o6-bann");

  step("Offline-Fallback: Server weg → Spiel läuft weiter");
  await B.evaluate(() => window.__praesimNet.saveOnlineConfig({ url: "http://localhost:59999", key: "x" }));
  await B.evaluate(() => window.__praesimNet.connect());
  await until(B, () => window.__praesimNet.netState.get().mode === "offline", null, "Kein Offline-Fallback bei nicht erreichbarem Server", 25000);
  const okWorld = await B.evaluate(() => window.__praesimWorld.time > 1 && window.__praesimWorld.npcs.size > 0);
  if (!okWorld) errors.push("Spielwelt läuft offline nicht weiter");
} catch (e) {
  errors.push("ABBRUCH: " + e.message.split("\n").slice(0, 3).join(" / "));
}
await browser.close();
await db.end();
if (errors.length) {
  console.log("FEHLER:\n" + [...new Set(errors)].join("\n"));
  process.exit(1);
}
console.log("Online-Test (zwei Geräte, Supabase-Protokoll, echtes SQL) bestanden.");
