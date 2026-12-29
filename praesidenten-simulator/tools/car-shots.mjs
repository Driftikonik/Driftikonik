// Fotos der eigenen Autos im Spiel (Straße, Tageslicht): je Modell schräg vorn, schräg hinten, Seite
// Aufruf: OUT=<ordner> QUALITY=hoch CARS=linea,volta node tools/car-shots.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/cars";
const Q = process.env.QUALITY || "hoch";
const MODELS = (process.env.CARS || "linea,volta").split(",");
const COLORS = (process.env.COLORS || "").split(",");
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
await W("w.fixedRes = true; w.renderer.setPixelRatio(w.prBase); w.resize(); w.setClock(Number(a));", process.env.HOUR || 15.5);
const wait = async () => {
  await W("w._shotT = w.time;");
  await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 180000 }).catch(() => {});
  await page.waitForTimeout(400);
};
const X = Number(process.env.X || -24), Z = Number(process.env.Z || 0.9);
for (const [i, model] of MODELS.entries()) {
  await page.evaluate(([m, c]) => window.__praesimRun((d) => { d.player.money = 500000; d.player.garage = [{ id: "c" + m, model: m, color: c || undefined, km: 0, value: 0, bought: 1 }]; if (!c) delete d.player.garage[0].color; d.player.carActive = "c" + m; }), [model, COLORS[i] || ""]);
  await page.waitForTimeout(900);
  for (const sel of ["#promo-ok", "#pending-ok", "#alert-ok"]) if (await page.locator(sel).count()) await page.click(sel).catch(() => {});
  await W("const c = w.car; Object.assign(c, { x: a.x, z: a.z, ry: Math.PI / 2, speed: 0 }); w.resetTrail(); w.placeCar(); w.teleport(a.x, a.z + 6, 0); for (const n of w.crowd || []) n.mesh.visible = false;", { x: X, z: Z });
  for (const [n, an, ds, h] of [["vorn", 0.75, 6.2, 1.35], ["hinten", Math.PI - 0.7, 6.2, 1.5], ["seite", Math.PI / 2 + 0.0, 7, 1.0]]) {
    await W("const c = w.car.mesh; const r = c.rotation.y + a.an; w.manualCam = 99; w.debugCam = { pos: [c.position.x + Math.sin(r) * a.ds, a.h, c.position.z + Math.cos(r) * a.ds], at: [c.position.x, 0.72, c.position.z] };", { an, ds, h });
    await wait();
    await page.screenshot({ path: path.join(OUT, `auto-${model}-${n}.png`) });
  }
}
if (errs.length) console.log("FEHLER:", [...new Set(errs)].join(" | "));
await browser.close();
