// Browser-Test der Bugfixes (Handy, Querformat, 3-fache Pixeldichte):
// Kleinkind steckt im Kinderzimmer nicht fest, Kletter-Parcours erreichbar,
// Joystick-Reset beim Raumwechsel, Pixeldichte ≤ 1,25, Admin per Knopf und
// 5× Tippen (Passwort nidirab23), „Neues Leben starten“ setzt zurück.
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
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
// DOM-Klick (der Software-Renderer ist langsam, Playwright wartet sonst auf ruhige Frames)
const tapEl = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
// mit dem Joystick-Zustand zu einem Punkt im Raum laufen
async function walkTo(x, z, tol = 0.6) {
  for (let i = 0; i < 60; i++) {
    const d = await page.evaluate(([tx, tz]) => {
      const w = window.__praesimWorld;
      const p = w.player.position;
      const dx = tx - p.x, dz = tz - p.z;
      return { dist: Math.hypot(dx, dz), ang: Math.atan2(dx, dz) - (w.yaw + Math.PI) };
    }, [x, z]);
    if (d.dist < tol) break;
    await page.evaluate(([a]) => {
      const s = window.__praesimInput;
      s.jx = Math.sin(-a);
      s.jy = Math.cos(-a);
    }, [d.ang]);
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => {
    const s = window.__praesimInput;
    s.jx = 0;
    s.jy = 0;
  });
  return W("return Math.hypot(a[0] - w.player.position.x, a[1] - w.player.position.z)", [x, z]);
}

try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "mittel", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new");
  await tapEl("#btn-new");
  await page.waitForTimeout(400);
  await tapEl("#btn-start"); // Standard: neues Leben ab Geburt
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });
  await page.waitForTimeout(600);

  step("Pixeldichte auf höchstens 1,25 begrenzt (Gerät: 3-fach)");
  const pr = await W("return w.renderer.getPixelRatio()");
  if (pr > 1.25 + 1e-6) errors.push(`Pixeldichte ${pr} statt ≤ 1,25`);

  step("Figur im Stand: atmet (Brustkorb) und bewegt die Arme leicht");
  {
    const samples = [];
    for (let i = 0; i < 8; i++) {
      samples.push(await W("const u = w.player.userData; return [u.chest.scale.y, u.chest.scale.z, u.armL.rotation.x, w.moving ? 1 : 0];"));
      await page.waitForTimeout(220);
    }
    const span = (k) => Math.max(...samples.map((x) => x[k])) - Math.min(...samples.map((x) => x[k]));
    if (samples.some((x) => x[3])) errors.push("Figur läuft während der Atem-Prüfung");
    if (span(1) < 0.004) errors.push(`Kein sichtbares Atmen im Stand (Brustkorb ändert sich nur um ${span(1).toFixed(4)})`);
    if (span(2) < 0.005) errors.push(`Arme im Stand völlig starr (${span(2).toFixed(4)} rad)`);
    console.log(`  Atmen: Brustkorb ±${(span(1) * 50).toFixed(1)} %, Arme ±${((span(2) * 90) / Math.PI).toFixed(1)}°`);
  }

  step("Kleinkind: ins Kinderzimmer, nicht feststecken, Kletter-Parcours erreichen");
  const s0 = await save();
  if (s0.player.alter !== 0) errors.push(`Start nicht bei 0 Jahren (${s0.player.alter})`);
  await W("w.teleport(-18, 35.5, Math.PI);");
  await page.waitForTimeout(500);
  await must("#w-enter", "Haustür");
  await tapEl("#w-enter");
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 10000 }).catch(() => errors.push("Wohnung nicht betreten"));
  await page.waitForTimeout(600);
  const st = await W("const p = w.player.position; return { blocked: w.collideRoom(p.x, p.z), k: w.room.points.find((q) => q.id === 'klettern') }");
  if (st.blocked) errors.push("Figur startet in einem Möbelstück");
  if (!st.k) errors.push("Kein Kletter-Parcours im Kinderzimmer");
  else {
    const rest = await walkTo(st.k.x, st.k.z);
    if (rest > 0.9) errors.push(`Kletter-Parcours nicht erreichbar (${rest.toFixed(2)} m entfernt)`);
    await page.waitForTimeout(500);
    await shot("b1-kletter");
    // Aufgabe „Laufen üben“ am Parcours
    const btn = page.locator(".w-panel button", { hasText: "Laufen üben" }).first();
    if (await btn.count()) {
      await btn.evaluate((b) => b.click());
      const counted = await page.waitForFunction(() => (JSON.parse(localStorage.getItem("praesim-save-v3")).player.life?.done?.laufen_lernen || 0) >= 1, null, { timeout: 6000 }).then(() => true).catch(() => false);
      if (!counted) errors.push("Laufen üben wird nicht gezählt: " + (await page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "))));
    } else errors.push("Knopf „Laufen üben“ fehlt am Parcours: " + (await page.evaluate(() => [...document.querySelectorAll(".w-panel button")].map((b) => b.textContent).join(" | "))));
  }
  // überall im Zimmer laufen: in jede Richtung kommt man mindestens 1 m weit
  for (const [dx, dz] of [[1.5, 0], [-1.5, 0], [0, -1.5]]) {
    const p0 = await W("return [w.player.position.x, w.player.position.z]");
    await walkTo(p0[0] + dx, p0[1] + dz, 0.4);
  }

  step("Joystick wird beim Raumwechsel zurückgesetzt");
  // Daumen liegt noch auf dem Joystick, während „Verlassen“ gedrückt wird
  await page.evaluate(() => {
    window.__praesimInput.jx = 0.8;
    window.__praesimInput.jy = 0.6;
    document.querySelector("#w-exit")?.click();
  });
  await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => errors.push("Verlassen klappt nicht"));
  await page.waitForTimeout(400);
  const js1 = await page.evaluate(() => [window.__praesimInput.jx, window.__praesimInput.jy]);
  if (js1[0] !== 0 || js1[1] !== 0) errors.push(`Joystick nach Verlassen nicht zurückgesetzt (${js1})`);
  await W("w.teleport(-18, 35.5, Math.PI);");
  await must("#w-enter", "Haustür 2");
  // Daumen liegt noch auf dem Joystick, während die Tür gedrückt wird
  await page.evaluate(() => {
    window.__praesimInput.jx = 0.8;
    window.__praesimInput.jy = 0.6;
    document.querySelector("#w-enter").click();
  });
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 10000 }).catch(() => errors.push("Zweites Betreten klappt nicht"));
  await page.waitForTimeout(400);
  const js = await page.evaluate(() => [window.__praesimInput.jx, window.__praesimInput.jy]);
  if (js[0] !== 0 || js[1] !== 0) errors.push(`Joystick nach Raumwechsel nicht zurückgesetzt (${js})`);
  if (await vis("#pause")) await tapEl("#pause-resume");

  step("Admin-Konsole: Knopf im Pausemenü, Passwort nidirab23");
  await tapEl("#btn-menu");
  await must("#pause", "Pausemenü");
  await tapEl("#menu-admin");
  await must("#admin-pw", "Admin-Passwort");
  await page.fill("#admin-pw", "falsch");
  await tapEl("#admin-submit");
  await page.waitForTimeout(400);
  if (await vis(".admin")) errors.push("Falsches Passwort öffnet die Konsole");
  await page.fill("#admin-pw", "nidirab23");
  await tapEl("#admin-submit");
  await must(".admin", "Admin-Konsole nach richtigem Passwort");
  await shot("b2-admin");
  // Konsole schließen und Sitzung beenden
  await page.evaluate(() => sessionStorage.removeItem("praesim-admin-session"));
  await page.evaluate(() => document.querySelector('.admin button[aria-label="Schließen"], .admin .admin-close, #admin-close')?.click());
  await page.waitForTimeout(500);

  step("Admin-Konsole: 5× Tippen auf „Spieleentwickler: Niyadim“");
  if (!(await vis("#pause"))) await tapEl("#btn-menu");
  await must("#pause", "Pausemenü 2");
  for (let i = 0; i < 5; i++) await page.evaluate(() => document.querySelector(".pause-credit")?.click());
  await must("#admin-pw, .admin", "Admin nach 5× Tippen");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('.admin button[aria-label="Schließen"], #admin-close')?.click());
  await page.waitForTimeout(400);

  step("Neues Leben starten (Zurücksetzen)");
  if (!(await vis("#pause"))) await tapEl("#btn-menu");
  await must("#pause-newlife", "Knopf Neues Leben");
  await tapEl("#pause-newlife");
  await must("#pause-newlife-confirm", "Sicherheitsabfrage");
  await shot("b3-neues-leben");
  await tapEl("#pause-newlife-yes");
  await must("#btn-start", "Charakter-Auswahl nach Zurücksetzen");
  const left = await page.evaluate(() => localStorage.getItem("praesim-save-v3"));
  if (left) errors.push("Alter Spielstand nicht gelöscht");
  await tapEl("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 }).catch(() => errors.push("Neues Leben startet nicht"));
  await page.waitForFunction(() => !!localStorage.getItem("praesim-save-v3"), null, { timeout: 10000 }).catch(() => {});
  const s2 = await save();
  if (!s2 || s2.player.alter !== 0 || s2.day !== 1) errors.push("Neues Leben beginnt nicht bei 0 Jahren / Tag 1");
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n").slice(0, 3).join(" / "));
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Bugfixes im Browser: alles in Ordnung.");
