// Browser-Test der 3D-Stadt: Handy (Joystick) und PC (Tastatur), Gebäude betreten,
// Innenräume benutzen (Jobcenter-Schalter, Bett zu Hause), Tageszeit.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const shot = async (page, n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
async function setup(opts, quality = "niedrig") {
  const page = await browser.newPage(opts);
  // zählt neu erzeugte WebGL-Kontexte (ein Leck macht das Bild auf Handys weiß)
  await page.addInitScript(() => {
    window.__gl = 0;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) {
      if (/webgl/.test(t)) window.__gl++;
      return orig.call(this, t, ...a);
    };
  });
  page.on("console", (m) => /Too many active WebGL contexts/.test(m.text()) && errors.push("Zu viele WebGL-Kontexte"));
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("crash", () => { errors.push("Seite abgestürzt"); console.log("!! Seite abgestürzt"); });
  page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
  await page.goto(url);
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.removeItem("praesim-intro"); // Intro soll beim Neuladen erscheinen
  }, quality);
  await page.reload({ waitUntil: "commit" });
  await page.waitForSelector("#studio-intro", { timeout: 8000 }).catch(() => errors.push("Studio-Intro fehlt"));
  const introTxt = await page.textContent("#studio-intro").catch(() => "");
  if (!/Developer/i.test(introTxt) || !/Niyadim/.test(introTxt)) errors.push("Studio-Logo „Developer Niyadim“ fehlt");
  // Hinter dem Vorspann wird die Titel-Stadt gebaut; im Software-Renderer der
  // Testumgebung blockiert das 6–7 s, deshalb großzügig warten.
  await page.waitForSelector("#studio-intro", { state: "detached", timeout: 30000 });
  await shot(page, "w0-title-" + quality);
  await page.click("#btn-new");
  await page.waitForTimeout(500);
  // Erwachsenen-Start mit Tutorial (Standard ist seit 1.5 der Start bei 0 Jahren)
  await page.click("#bio-unten");
  await page.click("#look-skin-3");
  await page.click("#look-style-2");
  await shot(page, "w0-create-" + quality);
  await page.click("#btn-start");
  await page.waitForSelector("#loading-pct", { timeout: 30000 }).catch(() => errors.push("Ladebildschirm mit Prozentanzeige fehlt"));
  await page.waitForSelector("#world3d canvas.world-canvas");
  await page.waitForSelector("#loading", { state: "detached", timeout: 60000 }).catch(() => errors.push("Ladebildschirm verschwindet nicht"));
  return page;
}
// Pause öffnen (Welt hält an und sichert die Position), Spielstand lesen, weiterspielen
async function leaveCity(page) {
  await page.click("#btn-menu");
  await page.waitForTimeout(1300);
  const w = (await save(page)).world;
  await page.click("#pause-resume");
  await ready(page);
  return w;
}
async function rendered(page, label) {
  // Ausschnitt der Leinwand direkt fotografieren (ohne „Element stabil“-Wartezeit:
  // der Software-Renderer der Testumgebung braucht auf „Hoch“ Sekunden pro Bild)
  const box = await page.locator("#world3d canvas.world-canvas").boundingBox();
  const buf = await page.screenshot({ clip: box, timeout: 60000 });
  const uniq = new Set();
  for (let i = 0; i < buf.length; i += 997) uniq.add(buf[i]);
  if (uniq.size < 20) errors.push(`${label}: Canvas wirkt leer (${uniq.size} Werte)`);
}
const teleport = (page, x, z, ry = 0) => page.evaluate(([x, z, ry]) => {
  const w = window.__praesimWorld;
  w.player.position.set(x, 0, z);
  w.player.rotation.y = ry;
  w.snapCamera();
}, [x, z, ry]);
const mode = (page) => page.getAttribute("#world3d", "data-mode");
// warten, bis die Szene läuft (Shader sind kompiliert, Bilder werden gezeichnet)
const ready = (page) => page.waitForFunction(() => window.__praesimWorld && window.__praesimWorld.time > 0.4, null, { timeout: 60000 });
const vis = async (page, sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
// Tagesereignisse und Briefe wegklicken (normales Spielverhalten nach einem neuen Tag)
async function dismiss(page) {
  for (let i = 0; i < 12; i++) {
    if (await vis(page, "#alert-ok")) await page.click("#alert-ok");
    else if (await vis(page, "#pending-ok")) await page.click("#pending-ok");
    else if (await vis(page, ".choice")) await page.locator(".choice").first().click();
    else break;
    await page.waitForTimeout(250);
  }
}

// ---- Handy ----
// Handy im Querformat; hochkant muss der Dreh-Hinweis erscheinen
const phone = await setup({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }, "mittel");
await phone.setViewportSize({ width: 390, height: 844 });
await phone.waitForSelector("#rotate-hint", { timeout: 15000 }).catch(() => errors.push("Hochkant: kein Hinweis zum Drehen"));
await phone.setViewportSize({ width: 844, height: 390 });
await phone.waitForSelector("#rotate-hint", { state: "detached", timeout: 5000 }).catch(() => errors.push("Querformat: Dreh-Hinweis bleibt stehen"));
await phone.waitForSelector("#w-joy");
// ---- Tutorial komplett durchspielen ----
await phone.waitForSelector("#tutorial", { timeout: 8000 }).catch(() => errors.push("Tutorial startet nicht"));
await ready(phone);
const tutStep = () => phone.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3"))?.tutorial?.step);
// wartet nach jedem Schritt auf die nächste Überschrift
const tutTitle = () => phone.evaluate(() => document.querySelector(".tut-title")?.textContent || "");
async function tut(action, next) {
  await action();
  await phone.waitForFunction((t) => (document.querySelector(".tut-title")?.textContent || "").includes(t), next, { timeout: 30000 }).catch(async () => errors.push(`Tutorial: „${next}“ erscheint nicht (steht bei „${await tutTitle()}“)`));
}
await tut(() => phone.click("#tut-next"), "Das bist du");
await shot(phone, "w0-tut-1");
await tut(() => phone.click("#tut-next"), "Laufen");
{
  // Laufen: der Schritt wartet, bis man sich bewegt hat
  const jb0 = await phone.locator("#w-joy").boundingBox();
  await phone.mouse.move(jb0.x + jb0.width / 2, jb0.y + jb0.height / 2);
  await phone.mouse.down();
  await phone.mouse.move(jb0.x + jb0.width - 6, jb0.y + jb0.height / 2, { steps: 4 });
  await phone.waitForFunction(() => document.querySelector(".tut-title")?.textContent.includes("Mission"), null, { timeout: 30000 }).catch(() => errors.push("Tutorial erkennt das Laufen nicht"));
  await phone.mouse.up();
  await phone.waitForTimeout(500);
}
await tut(() => phone.click("#tut-next"), "Minikarte");
await tut(() => phone.click("#tut-next"), "Passwort");
const tutPw = (await phone.textContent("#tut-password")).trim();
const savedPw = (await save(phone)).laptop?.password;
if (!/^Kesselbach\d{4}$/.test(tutPw) || tutPw !== savedPw) errors.push(`Tutorial-Passwort stimmt nicht (${tutPw} / ${savedPw})`);
await tut(() => phone.click("#tut-next"), "nach Hause");
// zurück zur Haustür (beim Laufen hat man sich bewegt) und hineingehen
await teleport(phone, -18, 35.8, Math.PI);
await phone.waitForSelector("#w-panel-building", { timeout: 20000 });
await tut(() => phone.click("#w-enter"), "Laptop entsperren");
const lpPoint = await phone.evaluate(() => window.__praesimWorld.room.points.find((x) => x.id === "laptop"));
if (!lpPoint) errors.push("Kein Laptop in der Wohnung");
await teleport(phone, lpPoint.x, lpPoint.z, Math.PI);
await phone.waitForSelector("#w-panel-point", { timeout: 20000 });
await phone.click("#w-point-nav");
await phone.waitForSelector("#laptop-pw");
await shot(phone, "w0-laptop-lock");
await phone.fill("#laptop-pw", "Falsch123");
await phone.click("#laptop-login");
await phone.waitForSelector("#laptop-err", { timeout: 3000 }).catch(() => errors.push("Falsches Passwort wird nicht abgelehnt"));
if (await phone.locator("#laptop-desktop").count()) errors.push("Laptop entsperrt mit falschem Passwort");
await phone.fill("#laptop-pw", tutPw);
await tut(() => phone.click("#laptop-login"), "Dein Laptop");
if (!(await phone.locator("#laptop-desktop").count())) errors.push("Laptop entsperrt nicht mit richtigem Passwort");
await phone.click("#laptop-app-mail");
await phone.waitForTimeout(300);
await shot(phone, "w0-laptop-mail");
await tut(() => phone.click("#laptop-close"), "Handy");
await tut(() => phone.click("#btn-phone"), "Apps");
await shot(phone, "w0-tut-apps");
await tut(() => phone.click("#tut-next"), "Klipp");
await tut(() => phone.click("#tut-next"), "Zurück in die Stadt");
await tut(() => phone.click("#phone-close"), "Uhr");
await tut(() => phone.click("#tut-next"), "Tag beenden");
await tut(() => phone.click("#tut-next"), "Pause");
// ausführliche, vorgelesene Erklär-Schritte
await tut(() => phone.click("#tut-next"), "Bedürfnisse");
await tut(() => phone.click("#tut-next"), "Älter werden");
await tut(() => phone.click("#tut-next"), "Arbeit oder Bürgergeld");
await tut(() => phone.click("#tut-next"), "Renovieren");
await tut(() => phone.click("#tut-next"), "Präsidialamt");
await tut(() => phone.click("#tut-next"), "Selbst hingehen");
{
  const spoken = await phone.evaluate(() => (window.__praesimSay || []).map((x) => x.text).join(" | "));
  if (!/Bedürfnisse/.test(spoken) || !/Bürgergeld/.test(spoken)) errors.push("Tutorial wird nicht vorgelesen");
}
await tut(() => phone.click("#tut-next"), "Los geht");
await phone.click("#tut-done");
await phone.waitForTimeout(400);
// wieder hinaus in die Stadt (das Tutorial endet in der Wohnung)
await phone.click("#w-exit");
await phone.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "city", null, { timeout: 15000 }).catch(() => errors.push("Nach dem Tutorial nicht zurück in die Stadt"));
if (await phone.locator("#tutorial").count()) errors.push("Tutorial endet nicht");
const tdone = await phone.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3"))?.tutorial?.done);
if (!tdone) errors.push("Tutorial-Abschluss nicht gespeichert");
await phone.waitForTimeout(1500);
await rendered(phone, "Handy");
await shot(phone, "w1-phone");
const gl0 = await phone.evaluate(() => window.__gl);
await phone.waitForTimeout(8000);
const gl1 = await phone.evaluate(() => window.__gl);
if (gl1 > gl0) errors.push(`Während des Spielens wurden ${gl1 - gl0} neue WebGL-Kontexte erzeugt`);
const look = (await save(phone)).player.look;
if (!look || !look.skin) errors.push("Aussehen aus der Charaktererstellung wurde nicht gespeichert");
await leaveCity(phone);
const pos = (page) => page.evaluate(() => ({ x: window.__praesimWorld.player.position.x, z: window.__praesimWorld.player.position.z }));
// so lange halten, bis die angegebene Spielzeit vergangen ist (unabhängig von der Bildrate)
const simWait = async (page, sec) => {
  const t0 = await page.evaluate(() => window.__praesimWorld.time);
  await page.waitForFunction((t) => window.__praesimWorld.time > t, t0 + sec, { timeout: 120000 }).catch(() => {});
};
const before = await pos(phone);
const jb = await phone.locator("#w-joy").boundingBox();
await phone.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
await phone.mouse.down();
await phone.mouse.move(jb.x + jb.width / 2 + 40, jb.y + jb.height / 2, { steps: 4 });
await simWait(phone, 1.5);
await phone.mouse.up();
await phone.waitForTimeout(300);
await shot(phone, "w2-phone-walk");
const after = await pos(phone);
const moved = Math.hypot(after.x - before.x, after.z - before.z);
console.log(`Handy: Figur bewegt sich per Joystick um ${moved.toFixed(1)} m`);
if (moved < 1) errors.push("Joystick bewegt die Figur nicht");

// Himmel ohne Foto (hier per file:// wie auf „Niedrig“): gemalter Himmel muss sichtbar sein,
// nicht schwarz (früher stand der Foto-Anteil von Anfang an auf 1)
await phone.evaluate(() => window.__praesimWorld.setClock(13));
await phone.waitForTimeout(400);
const skyNoPhoto = await phone.evaluate(() => {
  const s = window.__praesimWorld.sky;
  return { photo: !!s.hasPhoto, w: s.mat.uniforms.skyW.value.w, top: s.top.getHexString() };
});
if (!skyNoPhoto.photo && skyNoPhoto.w !== 0) errors.push(`Himmel ohne Foto wird schwarz (Foto-Anteil ${skyNoPhoto.w})`);
else console.log(`Handy: Himmel mittags ${skyNoPhoto.photo ? "mit Foto" : "gemalt, #" + skyNoPhoto.top}`);

// Jobcenter: vor die Tür stellen, hineingehen, Schalter 1 benutzen (geöffnet ab 7:30 Uhr)
await phone.evaluate(() => window.__praesimWorld.setClock(9));
await teleport(phone, -18, 3.2, 0);
await phone.waitForSelector("#w-panel-building", { timeout: 5000 }).catch(() => errors.push("Gebäudekarte am Jobcenter erscheint nicht"));
const ptxt = await phone.locator("#w-panel-building").textContent().catch(() => "");
if (!ptxt.includes("Jobcenter")) errors.push("Falsches Gebäude: " + ptxt.slice(0, 60));
await shot(phone, "w3-phone-jobcenter");
await phone.click("#w-enter");
await phone.waitForSelector("#w-exit", { timeout: 4000 }).catch(() => errors.push("Jobcenter lässt sich nicht betreten"));
await phone.waitForTimeout(900);
if ((await mode(phone)) !== "interior") errors.push("Nicht im Innenraum");
await rendered(phone, "Jobcenter innen");
await shot(phone, "w4-phone-jobcenter-innen");
await teleport(phone, 1, -2.6, Math.PI);
await phone.waitForSelector("#w-panel-point", { timeout: 4000 }).catch(() => errors.push("Schalter-Karte erscheint nicht"));
const stxt = await phone.locator("#w-panel-point").textContent().catch(() => "");
if (!stxt.includes("Schalter 1")) errors.push("Falscher Interaktionspunkt: " + stxt.slice(0, 60));
await phone.waitForTimeout(500);
await shot(phone, "w5-phone-schalter");
await phone.click("#w-point-nav");
await phone.waitForSelector(".sheet-full", { timeout: 3000 }).catch(() => errors.push("Schalter öffnet den Antrag nicht"));
await phone.keyboard.press("Escape");
await phone.waitForTimeout(400);
if (await phone.locator(".sheet-full").count()) {
  const close = phone.locator(".sheet-full [aria-label='Schließen']").first();
  if (await close.count()) await close.click();
}
await phone.waitForTimeout(300);
await phone.click("#w-exit");
await phone.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "city", null, { timeout: 15000 }).catch(() => errors.push("Verlassen führt nicht zurück in die Stadt"));
// Zuhause: hineingehen, ins Bett → neuer Tag
const day0 = (await save(phone)).day;
await teleport(phone, -18, 35.6, 0);
await phone.waitForSelector("#w-panel-building", { timeout: 5000 });
await phone.click("#w-enter");
await phone.waitForSelector("#w-exit", { timeout: 4000 }).catch(() => errors.push("Zuhause lässt sich nicht betreten"));
await phone.waitForTimeout(800);
await shot(phone, "w6-phone-zuhause");
const bed = await phone.evaluate(() => window.__praesimWorld.room.points.find((p) => p.id === "bett"));
await teleport(phone, bed.x, bed.z, Math.PI);
await phone.waitForSelector("#w-panel-point", { timeout: 4000 });
await phone.click("#w-point-nav");
await phone.waitForTimeout(2200);
const day1 = (await save(phone)).day;
if (day1 !== day0 + 1) errors.push(`Schlafen beendet den Tag nicht (${day0} → ${day1})`);
const clock = await phone.textContent("#w-clock");
console.log(`Handy: geschlafen, Tag ${day0} → ${day1}, Uhr: ${clock.trim().slice(0, 5)}`);
await shot(phone, "w7-phone-morgen");
await dismiss(phone);
await phone.click("#w-exit");
await phone.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "city", null, { timeout: 15000 }).catch(() => errors.push("Zuhause verlassen klappt nicht"));
await phone.waitForTimeout(600);
// Missionsziel: Lichtsäule am Jobcenter, Tracker zeigt Entfernung
const wpT = await phone.evaluate(() => window.__praesimWorld.wp?.target);
if (wpT !== "jobcenter") errors.push("Wegmarkierung zeigt nicht zum Jobcenter: " + wpT);
const qtxt = await phone.textContent("#hud-quest");
if (!/Bürgergeld/.test(qtxt) || !/\d+ m/.test(qtxt)) errors.push("Missions-Tracker unvollständig: " + qtxt.slice(0, 80));
// Handy: Missionen-App und zurück in die Stadt
await phone.click("#btn-phone");
await phone.click("#app-missionen");
await phone.waitForSelector(".mstep");
await shot(phone, "w8-phone-missionen");
await phone.click("#nav-stadt");
await phone.waitForTimeout(300);
if (await phone.locator("#phone").count()) errors.push("Handy schließt nicht");
// Grafikabsturz simulieren: Hinweis statt weißem Bild, Stadt wird neu aufgebaut
await phone.evaluate(() => { window.__old = window.__praesimWorld; window.__praesimWorld.renderer.getContext().getExtension("WEBGL_lose_context").loseContext(); });
await phone.waitForSelector("#w-lost", { timeout: 3000 }).catch(() => errors.push("Kein Hinweis bei Grafikabsturz"));
await phone.waitForFunction(() => window.__praesimWorld && window.__praesimWorld !== window.__old && window.__praesimWorld.time > 0.3, null, { timeout: 60000 }).catch(() => errors.push("Stadt wird nach Grafikabsturz nicht neu aufgebaut"));
if (await phone.locator("#w-lost").count()) errors.push("Absturz-Hinweis bleibt stehen");
await rendered(phone, "nach Grafikabsturz");
// Klipp: Clip drehen, kostet Energie und Zeit, bringt Aufrufe
{
  const before = await save(phone);
  await phone.click("#btn-phone");
  if (await phone.locator("#phone-back").count()) await phone.click("#phone-back"); // zurück zur App-Übersicht
  await phone.click("#app-klipp");
  await phone.waitForSelector("#klipp-post");
  await phone.click("#klipp-len-60");
  await phone.click("#klipp-post");
  // der Spielstand wird verzögert gespeichert: unter Last auf die Änderung warten
  await phone.waitForFunction((e) => (JSON.parse(localStorage.getItem("praesim-save-v3")).player.energie || 0) < e, before.player.energie, { timeout: 10000 }).catch(() => {});
  await shot(phone, "w8b-klipp");
  const after = await save(phone);
  const clip = after.social?.clips?.[0];
  if (!clip || !(clip.views > 0)) errors.push("Klipp-Clip wurde nicht veröffentlicht");
  if (!(after.player.energie < before.player.energie)) errors.push("Klipp kostet keine Energie");
  if (!(after.clock >= 9.5)) errors.push("Klipp kostet keine Zeit (Uhr: " + after.clock + ")");
  console.log(`Klipp: ${clip?.views} Aufrufe, Uhr danach ${after.clock}`);
  await phone.click("#phone-close");
}
// Beförderung: Szene mit 3D-Figur, danach Kapitel-Einblendung
await phone.evaluate(() => window.__praesimRun((d) => { d.player.rank = 1; d.player.daysInRank = 0; }));
await phone.waitForSelector("#promo", { timeout: 15000 }).catch(() => errors.push("Beförderungsszene erscheint nicht"));
await phone.waitForTimeout(800);
await shot(phone, "w9-phone-befoerderung");
await phone.click("#promo-ok");
// Text gleich beim Erscheinen prüfen (die Einblendung verschwindet nach ein paar Sekunden wieder)
const ch = await phone.waitForFunction(() => document.querySelector("#chapter-banner")?.textContent || "", null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
if (ch === null) errors.push("Kapitel-Einblendung fehlt");
else if (!ch.includes("Der erste Job")) errors.push("Falsches Kapitel: " + ch.slice(0, 60));
await phone.close();

// ---- PC ----
// „Mittel“: der Software-Renderer der Testumgebung schafft „Hoch“ bei 1280×800 nur ein
// Bild alle paar Sekunden (Tastatur-Bewegung wäre nicht messbar). „Hoch“ prüft tools/shots.mjs.
const pc = await setup({ viewport: { width: 1280, height: 800 } }, "mittel");
await pc.waitForSelector("#tut-skip", { timeout: 30000 }).then(() => pc.click("#tut-skip")).catch(() => errors.push("PC: Tutorial fehlt"));
await pc.waitForTimeout(1200);
await rendered(pc, "PC");
await shot(pc, "w9-pc");
await leaveCity(pc);
const b2 = await pos(pc);
await pc.keyboard.down("d");
await simWait(pc, 2.5);
await pc.keyboard.up("d");
await pc.keyboard.down("Shift");
await pc.keyboard.down("s");
await simWait(pc, 1.5);
await pc.keyboard.up("s");
await pc.keyboard.up("Shift");
await pc.waitForTimeout(200);
const a2 = await pos(pc);
// Position wird beim Verlassen der Stadt gespeichert
const saved = await leaveCity(pc);
if (!saved || Math.hypot(saved.x - a2.x, saved.z - a2.z) > 0.5) errors.push("Position wird beim Tabwechsel nicht gespeichert");
const m2 = Math.hypot(a2.x - b2.x, a2.z - b2.z);
console.log(`PC: Figur bewegt sich per Tastatur um ${m2.toFixed(1)} m`);
if (m2 < 1) errors.push("Tastatur bewegt die Figur nicht");
// Öffnungszeiten: abends ist das Jobcenter zu
await pc.evaluate(() => window.__praesimWorld.setClock(20.5));
await teleport(pc, -18, 3.2, 0);
await pc.waitForSelector("#w-closed", { timeout: 20000 }).catch(() => errors.push("Kein Hinweis „Geschlossen“ am Jobcenter um 20:30"));
await pc.keyboard.press("e");
await pc.waitForTimeout(800);
if ((await mode(pc)) !== "city") errors.push("Geschlossenes Jobcenter ließ sich betreten");
await pc.evaluate(() => window.__praesimWorld.setClock(9));
// Bundestag mit E betreten
await teleport(pc, 0, -46.5, Math.PI);
await pc.waitForSelector("#w-panel-building", { timeout: 20000 });
await pc.keyboard.press("e");
await pc.waitForSelector("#w-exit", { timeout: 15000 }).catch(() => errors.push("E betritt den Bundestag nicht"));
await ready(pc);
await pc.waitForTimeout(900);
await rendered(pc, "Bundestag innen");
await shot(pc, "w10-pc-bundestag");
// Mit E am Ausgang wieder hinaus
await pc.waitForFunction(() => document.querySelector("#w-panel-point"), null, { timeout: 20000 }).catch(() => {});
await pc.keyboard.press("e");
await pc.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "city", null, { timeout: 15000 }).catch(() => {});
if ((await mode(pc)) !== "city") errors.push("E am Ausgang führt nicht hinaus");
// Abend: Uhr vorstellen und Stadt bei Nacht prüfen
await pc.evaluate(() => window.__praesimWorld.setClock(21.5));
await teleport(pc, 6, 3, Math.PI);
await pc.waitForTimeout(800);
await rendered(pc, "Nacht");
await shot(pc, "w11-pc-nacht");
// Laterne direkt vor der Kamera wird ausgeblendet und danach wieder eingeblendet
const lampCheck = await pc.evaluate(() => {
  const c = window.__praesimWorld.city;
  const [x, z] = c.lampPts[0];
  const m = c.lampMats[0].clone();
  // alle Teile der Laterne (Mast, Leuchte, ggf. Glühbirne) müssen mitgehen
  const vis = (mesh) => (mesh.getMatrixAt(0, m), m.elements[0] !== 0 || m.elements[10] !== 0);
  const parts = c.lampMeshes || [c.lampPoleMesh, c.lampHeadMesh];
  c.hideLampsNear({ x, y: 4.8, z: z - 2.2 }, { x, y: 1.45, z: z + 6 });
  const hid = c.lampHidden.has(0) && !parts.some(vis);
  c.hideLampsNear({ x: x + 60, y: 4.8, z: z + 60 }, { x: x + 60, y: 1.45, z: z + 68 });
  return { hid, back: !c.lampHidden.has(0) && parts.every(vis) };
});
if (!lampCheck.hid) errors.push("Laterne direkt vor der Kamera wird nicht ausgeblendet");
if (!lampCheck.back) errors.push("Ausgeblendete Laterne erscheint nicht wieder");
console.log(`Laterne vor der Linse: ausgeblendet ${lampCheck.hid}, wieder sichtbar ${lampCheck.back}`);
// Rücken an der Hauswand: Kamera bleibt vor der Wand (nicht im Haus), Figur wird bei Kamera am Kopf ausgeblendet
const jc = await pc.evaluate(() => { const c = window.__praesimWorld.city.colliders.find((q) => q.id === "jobcenter"); return c && [c.maxX + 0.8, (c.minZ + c.maxZ) / 2]; });
if (!jc) errors.push("Jobcenter-Kollision für den Wand-Test fehlt");
else {
  await pc.evaluate(([x, z]) => { const w = window.__praesimWorld; w.dist = 9; w.teleport(x, z, Math.PI / 2); }, jc);
  await pc.waitForTimeout(1200);
  const wc = await pc.evaluate(() => { const w = window.__praesimWorld, c = w.camera.position; return { inside: w.city.colliders.some((q) => c.y < (q.h || 10) && c.x > q.minX && c.x < q.maxX && c.z > q.minZ && c.z < q.maxZ), hidden: !w.player.visible }; });
  if (wc.inside) errors.push("Kamera steckt im Haus, wenn die Figur mit dem Rücken zur Wand steht");
  if (!wc.hidden) errors.push("Figur wird bei Kamera direkt am Kopf nicht ausgeblendet");
  // Selfie mit dem Rücken zur Wand: die Figur muss auf dem Selfie zu sehen sein
  const selfieVis = await pc.evaluate(async () => {
    const w = window.__praesimWorld;
    if (!w.setSelfie(true)) return null;
    await new Promise((r) => setTimeout(r, 800));
    const v = w.player.visible;
    w.setSelfie(false);
    return v;
  });
  if (selfieVis !== true) errors.push("Selfie mit dem Rücken zur Wand: Figur ist unsichtbar");
  console.log(`Selfie mit dem Rücken zur Wand: Figur sichtbar ${selfieVis}`);
  await teleport(pc, 6, 3, Math.PI);
  await pc.waitForTimeout(1200);
  const back = await pc.evaluate(() => window.__praesimWorld.player.visible);
  if (!back) errors.push("Figur erscheint nach der Wand nicht wieder");
  console.log(`Rücken zur Wand: Kamera im Haus ${wc.inside}, Figur ausgeblendet ${wc.hidden}, wieder sichtbar ${back}`);
}
// Tastatur: M öffnet das Handy, Esc schließt es, Esc öffnet die Pause
await pc.keyboard.press("m");
await pc.waitForSelector("#phone", { timeout: 15000 }).catch(() => errors.push("M öffnet das Handy nicht"));
await shot(pc, "w12-pc-handy");
await pc.keyboard.press("Escape");
await pc.waitForTimeout(300);
if (await pc.locator("#phone").count()) errors.push("Esc schließt das Handy nicht");
await pc.keyboard.press("Escape");
await pc.waitForSelector("#pause", { timeout: 3000 }).catch(() => errors.push("Esc öffnet die Pause nicht"));
await pc.keyboard.press("Escape");
await pc.waitForTimeout(300);
if (await pc.locator("#pause").count()) errors.push("Esc schließt die Pause nicht");
await pc.close();
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + [...new Set(errors)].join("\n"));
  process.exit(1);
}
console.log("3D-Test bestanden.");
