// Fotos der Tankstelle Kessel-Tank, der Waschanlage, der Ladesäulen und eines Blitzers (2.3)
// Aufruf: OUT=<ordner> QUALITY=hoch node tools/station-shots.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/station";
const Q = process.env.QUALITY || "hoch";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => m.type() === "error" && !/fonts|ERR_|net::|Failed to load/.test(m.text()) && errs.push(m.text()));
await page.goto(process.env.BASE ? process.env.BASE + "index.html" : "file://" + path.join(root, "dist/pwa/index.html"));
await page.evaluate((q) => {
  localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
  localStorage.setItem("praesim-test", "true");
  sessionStorage.setItem("praesim-intro", "1");
}, Q);
await page.reload();
await page.click("#btn-new");
await page.waitForTimeout(300);
await page.click("#bio-unten");
await page.click("#btn-start");
await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 90000 });
if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 180000 });
await page.addStyleTag({ content: ".hud, .w-panel, .w-tr, .w-joy, .w-thumbs, .toasts, .hud-dock, .w-help, #admin-fab, .tut, .chapter, .w-dash, .w-pedals, [class^='hud'] { display: none !important; }" });
const W = (src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);
const run = (src) => page.evaluate((s) => window.__praesimRun((d) => new Function("d", s)(d)), src);
await W("w.fixedRes = true; w.renderer.setPixelRatio(w.prBase); w.resize(); w.setClock(15.5);");
const wait = async (extra = 400) => {
  await W("w._shotT = w.time;");
  await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(extra);
};
const cam = (pos, at) => W("w.manualCam = 99; w.debugCam = { pos: a.pos, at: a.at };", { pos, at });
const shot = async (name, pos, at, extra) => {
  if (ONLY && !ONLY.includes(name)) return;
  await cam(pos, at);
  await wait(extra);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log("Foto:", name);
};
// Eigenes Auto mit Tuning (Goldfelgen, tiefer, getönt) an der Zapfsäule
await run(`d.player.money = 500000; d.player.licenses = { B: true }; d.player.garage = [{ id: "cx", model: "linea", color: "#1d2733", km: 1200, value: 30000, bought: 1, tank: 0.3, dirt: 0.0, tune: { felgen: "gold", tiefer: true, toenung: true } }]; d.player.carActive = "cx";`);
await page.waitForTimeout(900);
for (const sel of ["#promo-ok", "#pending-ok", "#alert-ok"]) if (await page.locator(sel).count()) await page.click(sel).catch(() => {});
await W("const c = w.car; Object.assign(c, { x: 51.2, z: 71.7, ry: Math.PI / 2, speed: 0 }); w.resetTrail(); w.placeCar(); w.teleport(57.9, 76.3, -Math.PI / 2); for (const n of w.crowd || []) n.mesh.visible = false;");
await shot("tankstelle-ueberblick", [33, 15, 58], [58, 1.5, 72]);
await shot("tankstelle-zapfsaeule", [46.2, 1.9, 66.3], [51.5, 1.1, 71.5]);
await shot("tankstelle-strasse", [33.5, 1.8, 70], [52, 2.6, 71.5]);
// E-Auto an der Ladesäule
await run(`d.player.garage = [{ id: "cv", model: "volta", color: "#f2f2f2", km: 80, value: 40000, bought: 1, tank: 0.4, dirt: 0 }]; d.player.carActive = "cv";`);
await page.waitForTimeout(900);
await W("const c = w.car; Object.assign(c, { x: 67.0, z: 75.8, ry: 0, speed: 0 }); w.resetTrail(); w.placeCar();");
await shot("tankstelle-ladesaeule", [72.8, 2.3, 71.2], [67.6, 0.9, 77.2]);
// schmutziges Auto in der Waschanlage, Portal läuft
await run(`d.player.garage = [{ id: "ck", model: "kombi", color: "#2f4b6e", km: 9000, value: 8000, bought: 1, tank: 0.6, dirt: 0.9 }]; d.player.carActive = "ck";`);
await page.waitForTimeout(900);
await W("const c = w.car; Object.assign(c, { x: 71.4, z: 67.0, ry: Math.PI / 2, speed: 0 }); w.resetTrail(); w.placeCar(); w.city.station.startWash(30);");
await shot("waschanlage", [60.4, 2.2, 67.2], [71.5, 1.0, 67.0]);
// Blitzer an der Oststraße
await shot("blitzer", [33.5, 1.7, 8], [30.8, 2.0, 20]);
// Nacht: Leuchtband, Downlights, Preistafel
await W("w.setClock(21.6);");
await page.waitForTimeout(500);
await W("w.city.station.startWash(0);");
await shot("tankstelle-nacht", [34, 4.5, 60], [55, 2.5, 72], 900);
if (errs.length) console.log("FEHLER:", [...new Set(errs)].join(" | "));
await browser.close();
