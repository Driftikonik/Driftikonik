// Browser-Test 2.3 „Rund ums Auto“: an die Zapfsäule fahren und volltanken, in der
// Waschanlage waschen (Portal läuft), am Blitzer zu schnell (Blitz, Bußgeld, Punkt),
// Tank leer → Pannendienst, Taxi-Fahrt mit Abholen und Absetzen, Tuning im Autohaus.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as L from "../src/world/layout.js";
import { CAMERAS, STATION } from "../src/carlife.js";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = process.env.BASE ? process.env.BASE + "index.html" : "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: 1100, height: 620 }, deviceScaleFactor: Number(process.env.SCALE || 1) });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const must = (sel, label, timeout = 12000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const saved = (cond, label, timeout = 8000) => page.waitForFunction((c) => new Function("s", "return " + c)(JSON.parse(localStorage.getItem("praesim-save-v3"))), cond, { timeout }).then(() => true).catch(() => (errors.push(label), false));
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const closeModal = async () => {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  if (await page.locator(".modal-back").count()) await page.locator('.modal-back button[aria-label="Schließen"]').first().click().catch(() => {});
  await page.waitForTimeout(300);
};
// Auto an eine Stelle setzen (steht still)
const park = (x, z, ry = Math.PI / 2) => W("const c = w.car; Object.assign(c, { x: a.x, z: a.z, ry: a.ry, speed: 0 }); if (c.drive) c.drive.speed = 0; w.resetTrail(); w.placeCar();", { x, z, ry });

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
  await run("d.player.energie = 95; d.player.hunger = 90; d.clock = 11; d.player.alter = 30; d.player.money = 6000; d.player.licenses = { ...(d.player.licenses || {}), B: true }; d.player.garage = [{ id: 'ctk', model: 'linea', color: '#24486e', km: 1500, value: 26000, bought: 1, tank: 0.3, dirt: 0.8 }]; d.player.carActive = 'ctk';");
  await page.waitForTimeout(900);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  await W("w.setClock(11); for (const n of w.crowd || []) { n.wait = 99; n.mesh.visible = false; }");
  // Fotos: Tutorial-Hinweis ausblenden (verdeckt sonst die Mitte)
  if (SHOTS) await page.addStyleTag({ content: ".tut { display: none !important; }" });

  step("Ort „Tankstelle“ im Stadtplan, Auto an die Zapfsäule fahren");
  if (!L.byId.tankstelle) errors.push("Tankstelle fehlt im Stadtplan");
  await park(51.2, STATION.lanes[1]);
  await W("w.teleport(a.x, a.z, 0); w.snapCamera();", { x: 51.2 + 3.0, z: STATION.lanes[1] });
  await page.waitForTimeout(400);
  if (!(await W("return w.enterCar();"))) errors.push("Einsteigen an der Tankstelle klappt nicht");
  await page.waitForFunction(() => window.__praesimWorld.driving, null, { timeout: 8000 }).catch(() => errors.push("Fahrmodus startet nicht"));
  await must("#w-tanken", "Knopf „Tanken“ an der Zapfsäule");
  await W("w.snapCamera();");
  await page.waitForTimeout(1200);
  await shot("c1-zapfsaeule");

  step("Volltanken: Tank voll, Geld abgezogen");
  const m0 = (await save()).player.money;
  await tap("#w-tanken");
  await must("#station", "Tankstellen-Fenster");
  await must("#station-full", "Knopf „Volltanken“");
  await shot("c2-tankfenster");
  await tap("#station-full");
  await saved("s.player.garage[0].tank === 1", "Nach dem Volltanken ist der Tank nicht voll");
  const s1 = await save();
  const paid = Math.round((m0 - s1.player.money) * 100) / 100;
  // 70 % von 66 l (Limousine) à 1,79 €
  if (!(paid > 60 && paid < 100)) errors.push(`Tankrechnung unplausibel (${paid} €)`);
  const fuelW = await W("return w.car.fuel;");
  if (!(fuelW > 0.99)) errors.push(`3D-Auto kennt den neuen Tankstand nicht (${fuelW})`);
  await closeModal();

  step("Waschanlage: unter das Portal fahren, Premium waschen, Portal läuft");
  await park(STATION.wash.x, STATION.wash.z);
  await must("#w-waschen", "Knopf „Waschen“ in der Waschhalle");
  await tap("#w-waschen");
  await must("#wash-premium", "Knopf „Premium“");
  await tap("#wash-premium");
  await saved("s.player.garage[0].dirt === 0 && s.player.garage[0].wax === 7", "Waschen macht das Auto nicht sauber (oder ohne Wachs)");
  await page.waitForTimeout(500);
  if (!(await W("return !!w.city.station.washing;"))) errors.push("Das Waschportal fährt nicht");
  await shot("c3-waschanlage");
  await page.waitForTimeout(800);
  const lookDirt = await W("return w.car.spec.dirt;");
  if (lookDirt !== 0) errors.push(`3D-Auto bleibt schmutzig (${lookDirt})`);

  step("Blitzer: mit 79 km/h vorbei – Blitz, Bußgeld, Punkt");
  const cam = CAMERAS[0];
  await park(cam.x + 3.2, cam.z - 4, 0);
  await W("w.car.camHit = {}; w.checkCameras(w.car, { speed: 22 });");
  await page.waitForSelector(".w-flash", { timeout: 12000 }).catch(() => errors.push("Kein Blitz auf dem Bildschirm"));
  await page.waitForFunction(() => /Geblitzt/.test(document.body.textContent || ""), null, { timeout: 12000 }).catch(() => errors.push("Keine Meldung „Geblitzt“"));
  await shot("c4-blitzer");
  await saved("s.player.punkte === 1 && (s.bills || []).some((b) => /Bußgeld/.test(b.from || '') || /Geschwindigkeit/.test(b.title || b.label || ''))", "Bußgeld oder Punkt fehlt im Spielstand");
  await W("w.car.camHit = {}; w.checkCameras(w.car, { speed: 13 });");
  await page.waitForTimeout(600);
  if ((await save()).player.punkte !== 1) errors.push("Langsam vorbeifahren kostet trotzdem");

  step("Tank leer: Auto rollt aus, Pannendienst rufen");
  await run("d.player.garage[0].tank = 0;");
  await page.waitForFunction(() => window.__praesimWorld.fuelEmpty, null, { timeout: 8000 }).catch(() => errors.push("Leerer Tank wird in der 3D-Welt nicht erkannt"));
  await must("#w-panne", "Knopf „Panne“");
  await page.waitForFunction(() => /Tank leer/.test(document.body.textContent || ""), null, { timeout: 4000 }).catch(() => errors.push("Keine Meldung „Tank leer“"));
  const m2 = (await save()).player.money;
  await tap("#w-panne");
  await saved(`s.player.garage[0].tank > 0.1 && s.player.money <= ${m2} - 78`, "Pannendienst bringt keinen Sprit oder kostet nichts");
  await page.waitForFunction(() => !window.__praesimWorld.fuelEmpty, null, { timeout: 6000 }).catch(() => errors.push("Nach dem Pannendienst bleibt das Auto liegen"));

  step("Taxi: Fahrt annehmen, Fahrgast abholen, ans Ziel bringen");
  await page.keyboard.press("m");
  await page.waitForTimeout(400);
  await must("#app-garage", "Garage-App");
  await tap("#app-garage");
  await must("#taxi-start", "Knopf „Fahrt annehmen“");
  await tap("#taxi-start");
  await saved("s.player.taxi && s.player.taxi.stage === 'pickup'", "Taxi-Fahrt startet nicht");
  await page.waitForTimeout(500);
  if (await page.locator(".phone-wrap.open, #phone.open").count()) errors.push("Handy bleibt nach dem Annehmen offen");
  await must("#w-taxi", "Taxi-Anzeige beim Fahren");
  const ride = (await save()).player.taxi;
  await page.waitForFunction((t) => window.__praesimWorld.wp?.target === t, ride.from, { timeout: 6000 }).catch(() => errors.push("Navi zeigt nicht zum Abholort"));
  await shot("c5-taxi");
  const dFrom = L.door(L.byId[ride.from]);
  await park(dFrom.x + 2, dFrom.z + 2);
  await saved("s.player.taxi && s.player.taxi.stage === 'drive'", "Abholen klappt nicht (Fahrgast steigt nicht ein)");
  await page.waitForFunction((t) => window.__praesimWorld.wp?.target === t, ride.to, { timeout: 6000 }).catch(() => errors.push("Navi zeigt nicht zum Fahrziel"));
  const m3 = (await save()).player.money;
  const dTo = L.door(L.byId[ride.to]);
  await park(dTo.x + 2, dTo.z + 2);
  await saved(`!s.player.taxi && s.player.taxiStats && s.player.taxiStats.rides === 1 && s.player.money > ${m3}`, "Fahrt endet nicht oder bringt kein Geld");
  await page.waitForFunction(() => /Fahrt beendet/.test(document.body.textContent || ""), null, { timeout: 5000 }).catch(() => errors.push("Keine Meldung „Fahrt beendet“"));

  step("Werkstatt im Autohaus: Goldfelgen einbauen");
  await W("w.exitCar();");
  await page.waitForTimeout(600);
  await W("w.teleport(58, 49.6, Math.PI); w.snapCamera();");
  await must("#w-panel-building", "Autohaus-Eingang");
  await tap("#w-enter");
  await must("#werkstatt", "Werkstatt im Autohaus");
  await page.evaluate(() => document.querySelector("#werkstatt")?.scrollIntoView());
  await shot("c6-werkstatt");
  await tap("#tune-felgen-gold");
  await saved("s.player.garage[0].tune && s.player.garage[0].tune.felgen === 'gold'", "Felgen werden nicht eingebaut");
  await page.waitForTimeout(800);
  const look = await W("return w.car?.spec?.look || '';");
  if (!/^gold\|/.test(look)) errors.push(`3D-Auto zeigt die Felgen nicht (look „${look}“)`);
  await closeModal();
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n - " + errors.join("\n - "));
  process.exit(1);
}
console.log("Rund ums Auto im Browser: alles in Ordnung.");
