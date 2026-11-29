// Browser-Test Modul „Audio, Führung & Bedürfnisse“ (Querformat):
// Prolog-Kameraflug mit Sprecher, goldener Navigationspfeil + Zielkreis,
// Haltestelle mit Snackautomat/Powernap, Busreise, Taxi über die Minikarte,
// Bäckerei-Stand, Motivations-Anzeige.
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
const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const said = () => page.evaluate(() => (window.__praesimSay || []).map((x) => x.text || x));
async function dismiss() {
  for (let i = 0; i < 14; i++) {
    if (await vis("#alert-ok")) await page.click("#alert-ok");
    else if (await vis("#pending-ok")) await page.click("#pending-ok");
    else if (await vis("#promo-ok")) await page.click("#promo-ok");
    else if (await vis(".choice")) await page.locator(".choice").first().click();
    else break;
    await page.waitForTimeout(250);
  }
}

try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-prolog", "1");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.click("#btn-new");
  await page.waitForTimeout(400);
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 60000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 60000 });

  step("Prolog: Kameraflug über Kesselbach mit gesprochener Einführung");
  await must("#w-prolog", "Prolog-Hinweis", 8000);
  const fly = await W("return !!w.fly && w.camera.position.y > 20");
  if (!fly) errors.push("Kamera fliegt nicht über die Stadt");
  await page.waitForTimeout(1500);
  await shot("n1-prolog");
  if (!(await said()).some((t) => /Willkommen in Kesselbach/.test(t))) errors.push("Einführung nicht gesprochen");
  await page.click("#w-prolog");
  await page.waitForTimeout(800);
  if (await W("return !!w.fly")) errors.push("Prolog lässt sich nicht überspringen");
  // der Spielstand wird verzögert gespeichert: unter Last darauf warten
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("praesim-save-v3") || "{}").prolog === true, null, { timeout: 10000 }).catch(() => {});
  const s0 = await save();
  if (s0.prolog !== true) errors.push("Prolog nicht als gesehen gespeichert");
  if (await vis("#tut-skip")) await page.click("#tut-skip");
  await page.waitForTimeout(600);
  await dismiss();
  await W("for (const n of w.crowd) { n.wait = 999; n.mesh.visible = false; }");

  step("Goldener Navigationspfeil über der Figur und Zielkreis");
  // erwachsene Figur (der Standard-Start ist ein Baby), Ziel weit weg
  await run("d.player.alter = 30; d.player.money = 200;");
  await page.waitForTimeout(900);
  await W("w.setWaypoint({ target: 'autohaus' });");
  await page.waitForTimeout(400);
  const nav = await W("return { arrow: w.navArrow.visible, ring: w.wpGroup.visible, target: w.wp && w.wp.target, ry: w.navArrow.rotation.y, y: w.navArrow.position.y }");
  if (!nav.target) errors.push("Kein Missionsziel gesetzt");
  else {
    if (!nav.arrow) errors.push("Navigationspfeil über der Figur fehlt");
    if (!nav.ring) errors.push("Zielkreis am Ziel fehlt");
    if (!(nav.y > 0.1 && nav.y < 0.8)) errors.push(`Pfeil-Höhe unpassend (${nav.y})`);
  }
  await shot("n2-pfeil");

  step("Haltestelle: Automat und Powernap");
  await run("d.player.money = 200; d.player.energie = 35; d.player.hunger = 40; d.player.psyche = 82; d.player.alter = 30;");
  await page.waitForTimeout(400);
  await W("const s = a; w.teleport(s.x + 0.4, s.z + 1.6, Math.PI); w.snapCamera();", { x: -29.6, z: 5.25 });
  await must("#w-panel-stop", "Haltestellen-Panel");
  await shot("n3-haltestelle");
  await page.click("#w-panel-stop #w-more");
  await must("#w-stop-pause", "Pausen-Liste");
  const e0 = (await save()).player.energie;
  await page.locator("#w-stop-pause button", { hasText: "Kaffee" }).first().click();
  // der Spielstand wird verzögert gespeichert: auf die Änderung warten
  await page.waitForFunction((e) => JSON.parse(localStorage.getItem("praesim-save-v3")).player.energie > e, e0, { timeout: 8000 }).catch(() => {});
  const s1 = await save();
  if (!(s1.player.energie > e0)) errors.push(`Kaffeeautomat bringt keine Energie (${e0} → ${s1.player.energie})`);
  if (!(await vis("#hud-motiv"))) errors.push("Motivations-Anzeige fehlt bei Psyche 82 %");

  step("Bus fahren: Ziel auf dem Stadtplan wählen");
  await page.click("#w-bus");
  await must("#travel[data-mode='bus']", "Bus-Fahrplan");
  await shot("n4-busplan");
  const m0 = (await save()).player.money;
  await page.click("#travel-autohaus");
  await page.waitForTimeout(900);
  const pos = await W("return { x: w.player.position.x, z: w.player.position.z }");
  if (Math.hypot(pos.x - 58, pos.z - 50.5) > 5) errors.push(`Bus bringt nicht zum Autohaus (${pos.x.toFixed(1)}, ${pos.z.toFixed(1)})`);
  const s2 = await save();
  if (Math.abs(m0 - s2.player.money - 2.9) > 0.01) errors.push(`Busticket nicht 2,90 € (${m0} → ${s2.player.money})`);
  if (!(s2.clock > s1.clock)) errors.push("Busfahrt kostet keine Zeit");
  await must("#w-panel-building", "Autohaus nach der Ankunft");

  step("Taxi über die Minikarte");
  await page.click("#w-mini");
  await must("#travel[data-mode='taxi']", "Taxi-Karte");
  await page.click("#tm-baeckerei");
  await page.waitForTimeout(900);
  const pos2 = await W("return { x: w.player.position.x, z: w.player.position.z }");
  if (Math.hypot(pos2.x + 51.4, pos2.z - 52.5) > 4) errors.push(`Taxi bringt nicht zur Bäckerei (${pos2.x.toFixed(1)}, ${pos2.z.toFixed(1)})`);

  step("Bäckerei-Stand: Brötchen");
  await W("w.teleport(-51.4, 52.5, -Math.PI / 2); w.snapCamera();");
  await must("#w-panel-building", "Bäckerei-Panel");
  await shot("n5-baeckerei");
  const h0 = (await save()).player.hunger;
  await page.click("#w-enter");
  await page.waitForTimeout(300);
  await page.locator("#w-panel-building button", { hasText: "Brötchen" }).first().click();
  await page.waitForFunction((h) => JSON.parse(localStorage.getItem("praesim-save-v3")).player.hunger > h + 10, h0, { timeout: 8000 }).catch(() => {});
  const h1 = (await save()).player.hunger;
  if (!(h1 > h0 + 10)) errors.push(`Brötchen macht nicht satt (${h0} → ${h1})`);
  // Blick auf den Stand für das Foto
  await W("w.teleport(-56, 52.5, -Math.PI / 2); w.yaw = -Math.PI / 2; w.snapCamera();");
  await page.waitForTimeout(500);
  await shot("n6-stand");
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Bedürfnisse, Führung, Schnellreise im Browser: alles in Ordnung.");
