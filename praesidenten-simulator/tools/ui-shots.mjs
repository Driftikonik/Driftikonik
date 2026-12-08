// Oberflächen-Aufnahmen: Startbildschirm, HUD (Tag/Nacht), Handy, Gebäude-/Raum-Panel, Pause.
// Aufruf: OUT=<ordner> [PHONE=1] [QUALITY=hoch] node tools/ui-shots.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/ui";
const PHONE = !!process.env.PHONE;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// VIEW=1024x768: eigene Größe (mit TOUCH=1 als Tablet)
const [VW, VH] = (process.env.VIEW || "").split("x").map(Number);
const page = await browser.newPage(VW ? { viewport: { width: VW, height: VH }, deviceScaleFactor: 1, hasTouch: !!process.env.TOUCH, isMobile: !!process.env.TOUCH } : PHONE ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
const pre = VW ? `v${VW}x${VH}` : PHONE ? "phone" : "pc";
const shot = (n) => page.screenshot({ path: path.join(OUT, `${pre}-${n}.png`) });
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const W = (src, a) => page.evaluate(([s, x]) => new Function("w", "a", s)(window.__praesimWorld, x), [src, a]);
await page.goto("file://" + path.join(root, "dist/pwa/index.html"));
await page.evaluate((q) => {
  localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
  localStorage.setItem("praesim-test", "true");
  localStorage.setItem("praesim-prolog", "1");
  sessionStorage.setItem("praesim-intro", "1");
}, process.env.QUALITY || "hoch");
await page.reload();
await page.waitForSelector("#btn-new");
await page.waitForTimeout(1200);
await shot("01-start");
if (process.env.EXTRA) {
  await tap("#btn-settings");
  await page.waitForTimeout(700);
  await shot("01b-einstellungen");
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.querySelector(".modal-x, [aria-label='Schließen']")?.click());
  await page.waitForTimeout(500);
}
await tap("#btn-new");
await page.waitForTimeout(800);
await shot("02-neues-leben");
await tap("#bio-unten");
await page.waitForTimeout(300);
await tap("#btn-start");
if (process.env.EXTRA) {
  await page.waitForSelector("#loading", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  await shot("02b-laden");
}
await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
await page.waitForTimeout(1500);
await shot("03-prolog");
await tap("#w-prolog");
await page.waitForSelector(".tut", { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(1500);
await shot("03b-tutorial");
await tap("#tut-skip");
await page.waitForTimeout(600);
for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
await page.evaluate(() => window.__praesimRun((d) => { d.clock = 10; }));
await W("w.setClock(10); w.teleport(10, -3, Math.PI); w.snapCamera();");
await page.waitForTimeout(2500);
await shot("04-hud-tag");
await tap("#btn-phone");
await page.waitForTimeout(1200);
await shot("05-handy");
await tap("#app-essen");
await page.waitForTimeout(900);
await shot("06-handy-app");
await tap("#phone-close");
await page.waitForTimeout(500);
// vor dem Discounter (Gebäude-Panel)
await W("w.teleport(58, 3.4, 0); w.snapCamera();");
await page.waitForTimeout(2500);
await shot("07-gebaeude-panel");
await tap("#w-enter");
await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 20000 }).catch(() => {});
await W("w.player.position.set(-5, 0, -0.4);");
await page.waitForTimeout(2500);
await shot("08-raum-panel");
await tap("#w-exit");
await page.waitForTimeout(1500);
await page.evaluate(() => window.__praesimRun((d) => { d.clock = 22; }));
await W("w.setClock(22); w.teleport(10, -3, Math.PI); w.snapCamera();");
await page.waitForTimeout(2500);
await shot("09-hud-nacht");
await tap("#btn-menu");
await page.waitForTimeout(900);
await shot("10-pause");
if (process.env.EXTRA) {
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  // Beförderung (Rangaufstieg-Szene)
  await page.evaluate(() => window.__praesimRun((d) => { d.player.rank = 1; d.promo = { rank: 1, day: d.day }; }));
  await page.waitForTimeout(1500);
  await shot("11-befoerderung");
  await page.evaluate(() => document.querySelector("#promo-ok")?.click());
  await page.waitForTimeout(600);
  // Entscheidung (Ereigniskarte) und rote Systemwarnung
  await page.evaluate(() => window.__praesimRun((d) => { d.pending.push({ id: "t1", day: d.day, type: "choice", ev: "netz_gefallen", title: "Dr. Weber bittet um einen Gefallen", text: "„Sie erinnern sich an meine Unterstützung? Ich bitte Sie, bei der Ausschreibung ein gutes Wort einzulegen.“", options: [{ key: "ja", label: "Gefallen erweisen" }, { key: "nein", label: "Ablehnen" }], data: {} }); }));
  await page.waitForTimeout(1200);
  await shot("12-entscheidung");
  await page.evaluate(() => window.__praesimRun((d) => { d.pending = []; d.alerts.push({ id: "a1", text: "Ihr Konto ist überzogen. Die Bank sperrt Ihre Karte.", stress: 10, ansehen: 0, day: d.day }); }));
  await page.waitForTimeout(1200);
  await shot("13-warnung");
}
console.log(JSON.stringify({ errs }));
await browser.close();
