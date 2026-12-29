// Browser-Test Hauptaufträge (2.2): Auftrag „Ein Neuanfang“ wirklich spielen –
// zur Tafel gehen, im HUD „Gespräch“ tippen, Antwort wählen, dann mit dem Auto
// zum Kiosk fahren (Ankunft im Auto, Schnell-Bonus), Belohnung und Meldung.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "../src/world/layout.js";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = process.env.BASE ? process.env.BASE + "index.html" : "file://" + path.join(root, "dist/pwa/index.html");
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
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const quest = () => page.evaluate(() => document.querySelector("#hud-quest")?.textContent || "");
const waitQuest = (re, label, timeout = 20000) =>
  page.waitForFunction((src) => new RegExp(src).test(document.querySelector("#hud-quest")?.textContent || ""), re.source, { timeout }).then(() => true).catch(async () => (errors.push(`${label} (Tracker: „${(await quest()).slice(0, 120)}“)`), false));

try {
  await page.goto(url);
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false, speech: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-prolog", "1");
    sessionStorage.setItem("praesim-intro", "1");
  }, process.env.QUALITY || "niedrig");
  await page.reload();
  await page.waitForSelector("#btn-new");
  await tap("#btn-new");
  await page.waitForTimeout(500);
  await tap("#bio-unten");
  await page.waitForTimeout(300);
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });
  await tap("#tut-skip");
  await page.waitForTimeout(500);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  await run("d.player.energie = 90; d.player.hunger = 80; d.clock = 10;");
  await W("w.setClock(10); w.teleport(0, 20, 0); w.snapCamera();");
  await page.waitForTimeout(500);

  step("Vor dem Bürgergeld-Antrag: noch kein Hauptauftrag");
  if (/Ein Neuanfang/.test(await quest())) errors.push("Hauptauftrag erscheint schon vor dem Bürgergeld-Antrag");

  step("Nach dem Antrag: Hauptauftrag „Ein Neuanfang“, Wegmarke zur Tafel");
  await run("d.player.bg.status = 'beantragt';");
  await waitQuest(/Ein Neuanfang/, "Tracker zeigt den Hauptauftrag nicht");
  await page.waitForFunction(() => window.__praesimWorld.wp?.target === "markt", null, { timeout: 8000 }).catch(() => errors.push("Wegmarke zeigt nicht zur Tafel (Discounter)"));
  await shot("s1-auftrag");

  step("Zur Tafel gehen: der nächste Schritt ist das Gespräch");
  const dm = L.door(L.byId.markt);
  await W("w.teleport(a.x, a.z + 1.2, 0); w.snapCamera();", dm);
  await waitQuest(/Renate/, "Nach der Ankunft an der Tafel geht der Auftrag nicht weiter");
  await page.waitForSelector("#hud-story-talk", { timeout: 8000 }).catch(() => errors.push("Knopf „Gespräch“ fehlt am Ziel"));
  await shot("s2-gespraech-knopf");

  step("Gespräch mit Renate: Antwort wählen");
  await tap("#hud-story-talk");
  await page.waitForSelector("#talk", { timeout: 8000 }).catch(() => errors.push("Gesprächsfenster öffnet nicht"));
  const head = await page.evaluate(() => document.querySelector("#talk")?.textContent || "");
  if (!/Renate Vogel/.test(head)) errors.push("Gesprächsfenster zeigt nicht Renate Vogel: " + head.slice(0, 80));
  const net0 = (await save())?.player?.netzwerk ?? 0;
  await tap("#talk-opt-0");
  await page.waitForSelector("#talk-done", { timeout: 8000 }).catch(() => errors.push("Gespräch endet nicht"));
  await shot("s3-gespraech");
  await tap("#talk-done");
  await page.waitForTimeout(400);
  await waitQuest(/Kiosk/, "Nach dem Gespräch steht nicht „Kiste zum Kiosk bringen“ im Tracker");
  await page.waitForTimeout(1500);
  const net1 = (await save())?.player?.netzwerk ?? 0;
  if (!(net1 > net0)) errors.push(`Antwort wirkt nicht (Netzwerk ${net0} → ${net1})`);

  step("Mit dem Auto zum Kiosk fahren: Ankunft im Auto zählt, Schnell-Bonus");
  await run("d.player.garage = [{ id: 'cst', model: 'linea', km: 0, value: 0, bought: 1 }]; d.player.carActive = 'cst';");
  await page.waitForTimeout(900);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  // erst die Figur hinstellen (Hindernisse schieben sie evtl. beiseite), dann das Auto direkt daneben
  await W("w.teleport(a.x, a.z + 7, 0); w.snapCamera();", dm);
  await page.waitForTimeout(400);
  await W("const p = w.player.position; const c = w.car; Object.assign(c, { x: p.x + 2.2, z: p.z, ry: 0, speed: 0 }); w.resetTrail(); w.placeCar();");
  await page.waitForTimeout(300);
  const inCar = await W("return w.enterCar();");
  if (!inCar) errors.push("Einsteigen klappt nicht: " + JSON.stringify(await W("return { mode: w.mode, driving: w.driving, car: w.car && [w.car.x, w.car.z, w.car.spec.id], p: [w.player.position.x, w.player.position.z] };")));
  await page.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "drive" || window.__praesimWorld.driving, null, { timeout: 8000 }).catch(() => {});
  const money0 = (await save())?.player?.money ?? 0;
  const dk = L.door(L.byId.kiosk);
  await W("const c = w.car; Object.assign(c, { x: a.x, z: a.z - 7, speed: 0 }); w.placeCar();", dk);
  await page.waitForFunction(() => /Hauptauftrag erledigt/.test(document.body.textContent || ""), null, { timeout: 20000 }).catch(() => errors.push("Ankunft im Auto am Kiosk beendet den Auftrag nicht"));
  await shot("s4-erledigt");
  await page.waitForTimeout(1500);
  const sv = await save();
  if (sv?.player?.story?.done?.neuanfang == null) errors.push("Auftrag ist im Spielstand nicht als erledigt gespeichert");
  const gain = (sv?.player?.money ?? 0) - money0;
  if (!(gain >= 20)) errors.push(`Belohnung fehlt (Geld +${gain})`);
  else if (!(gain > 20)) errors.push(`Schnell-Bonus fehlt (Geld +${gain}, erwartet mehr als 20)`);

  step("Danach: zweiter Auftrag „Der Termin beim Berater“");
  await W("w.exitCar();");
  await page.waitForTimeout(500);
  await waitQuest(/Termin beim Berater|Jobcenter/, "Zweiter Auftrag erscheint nicht");
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n - " + errors.join("\n - "));
  process.exit(1);
}
console.log("Hauptaufträge im Browser: alles in Ordnung.");
