// Fahr-Prüfung: Einsteigen, Gas geben, lenken, Kameras, Licht – mit Fotos und Messwerten
// Aufruf: OUT=<ordner> QUALITY=hoch PHONE=1 CAR=limousine node tools/drive-shots.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/drive";
const Q = process.env.QUALITY || "hoch";
const PHONE = !!process.env.PHONE;
const CAR = process.env.CAR || "limousine";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage(PHONE ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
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
await page.evaluate((car) => window.__praesimRun((d) => { d.player.money = 500000; d.player.licenses = ["B", "A", "C", "D", "AM"]; d.player.fuehrerschein = ["B", "A", "C", "D", "AM"]; d.player.garage = [{ id: "c1", model: car, color: "#24476b", km: 1234.5, value: 0, bought: 1 }]; d.player.carActive = "c1"; d.weather = { type: "klar", day: d.day, admin: true, until: d.day + 5 }; }), CAR);
await page.waitForTimeout(800);
// Meldungen wegklicken (bis zu 4 Runden, die nächste kann erst nach der vorigen erscheinen)
for (let k = 0; k < 4; k++) for (const sel of ["#promo-ok", "#pending-ok", "#alert-ok"]) if (await page.locator(sel).count()) await page.click(sel, { timeout: 20000 }).catch(() => {});
await page.addStyleTag({ content: ".chapter-banner, .banner-chapter, .toasts, .tut, #admin-fab { display: none !important; }" });
const W = (src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);
await W("w.fixedRes = true; w.renderer.setPixelRatio(w.prBase); w.resize();");
const wait = async (sec) => {
  await W("w._shotT = w.time;");
  await page.waitForFunction((s) => window.__praesimWorld.time > window.__praesimWorld._shotT + s, sec, { timeout: 180000 }).catch(() => {});
};
const T0 = Date.now();
const shot = async (n) => {
  await page.waitForTimeout(300);
  console.log(`[${Math.round((Date.now() - T0) / 1000)} s] Foto ${n}`);
  await page.screenshot({ path: path.join(OUT, `${PHONE ? "phone-" : ""}${Q}-${n}.png`) });
};
const state = () => W("const c = w.car; const d = c.drive; return { kmh: Math.round(Math.abs(d.speed) * 3.6), gear: d.gear + (d.gear === 'D' ? d.auto : ''), rpm: Math.round(d.rpm), steer: +d.steer.toFixed(3), x: +c.x.toFixed(1), z: +c.z.toFixed(1), ry: +c.ry.toFixed(2), engine: d.engine, lights: d.lights, cam: w.camMode || 'chase' };");
// Auto auf eine lange, freie Straße stellen und einsteigen
await W("w.setClock(a.h); const c = w.car; Object.assign(c, { x: a.x, z: a.z, ry: a.ry, speed: 0 }); w.resetTrail(); w.placeCar(); w.teleport(a.x + 2.2, a.z, a.ry); w.enterCar();", { h: Number(process.env.HOUR || 13), x: Number(process.env.X || -40), z: Number(process.env.Z || 0), ry: Number(process.env.RY || Math.PI / 2) });
await wait(0.08);
console.log("eingestiegen", JSON.stringify(await state()));
const inp = (o) => page.evaluate((o) => Object.assign(window.__praesimInput, o), o);
// Fahrphysik schnell vorspulen (ohne Bild), dann zwei echte Bilder abwarten
const sim = async (sec, o) => {
  await W("const st = window.__praesimInput; Object.assign(st, a.o); for (let i = 0; i < a.n; i++) w.update(1 / 30, st);", { o, n: Math.round(sec * 30) });
  await wait(0.08);
};
// Gas geben
await sim(4, { ky: 1 });
console.log("Gas 2,5 s", JSON.stringify(await state()));
await shot("fahrt-verfolger");
await W("w.carCmd('cam'); w.carCmd('belt');");
await sim(1, { ky: 1 });
console.log("Fahrersitz", JSON.stringify(await state()));
await shot("fahrt-fahrersitz");
await W("w.carCmd('ind', 1);");
await sim(0.8, { ky: 0.4, kx: 0.6 });
await shot("fahrt-fahrersitz-kurve");
console.log("Kurve", JSON.stringify(await state()));
await inp({ ky: 0, kx: 0 });
await W("w.carCmd('ind', 1); w.lookYaw = -0.95; w.lookPitch = -0.12; w.manualCam = 99;");
await wait(0.08);
await shot("fahrt-blick-rechts");
await W("w.lookYaw = 0.0; w.lookPitch = -0.5; w.manualCam = 99;");
await wait(0.08);
await shot("fahrt-blick-unten");
await W("w.manualCam = 0; w.lookYaw = 0; w.lookPitch = 0; w.carCmd('cam');");
await wait(0.08);
await shot("fahrt-haube");
// Bremsen bis zum Stillstand
await sim(3, { ky: -1, kx: 0 });
console.log("gebremst", JSON.stringify(await state()));
await inp({ ky: 0 });
// Nacht mit Licht
await W("w.setClock(22); w.carCmd('lights'); w.carCmd('cam'); w.carCmd('cam');");
await wait(0.08);
await shot("nacht-fahrersitz");
await W("w.carCmd('cam');");
await W("w.yaw = w.car.ry + Math.PI - 0.5; w.pitch = 0.25; w.manualCam = 99;");
await wait(0.08);
await shot("nacht-verfolger");
console.log("Ende", JSON.stringify(await state()));
if (errs.length) console.log("FEHLER:", [...new Set(errs)].join(" | "));
await browser.close();
