// Ablauf für neue Spieler: Prolog-Kameraflug mit Sprecher → Tutorial erscheint und spricht.
// Ein Tipp irgendwo ins Bild bricht die Einführung nicht ab (nur der Hinweis oder Leertaste).
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const said = () => page.evaluate(() => (window.__praesimSay || []).map((x) => x.text));
try {
  await page.goto(url);
  // Testmodus nur für die Protokolle; „praesim-prolog“ gesetzt = echter Prolog wie beim Spieler
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-prolog", "1");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new");
  await tap("#btn-new");
  await page.waitForTimeout(500);
  await tap("#bio-unten");
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  step("Prolog-Kameraflug mit gesprochener Einführung");
  await page.waitForSelector("#w-prolog", { timeout: 20000 }).catch(() => errors.push("Kein Prolog-Kameraflug"));
  await page.waitForTimeout(800);
  if (!(await said()).some((t) => /Willkommen in Kesselbach/.test(t))) errors.push("Prolog spricht nicht");
  step("Tipp ins Bild bricht die Einführung nicht ab");
  await page.touchscreen.tap(420, 200);
  await page.waitForTimeout(600);
  if (!(await page.locator("#w-prolog").count())) errors.push("Ein Tipp ins Bild hat den Prolog abgebrochen");
  if (await page.locator("#tutorial").count()) errors.push("Tutorial erscheint schon während des Prologs");
  step("Nach dem Flug erscheint das Tutorial und liest Schritt 1 vor");
  await tap("#w-prolog");
  await page.waitForSelector("#tutorial", { timeout: 15000 }).catch(() => errors.push("Tutorial erscheint nach dem Prolog nicht"));
  await page.waitForFunction(() => (window.__praesimSay || []).some((x) => /^Willkommen in Kesselbach!/.test(x.text)), null, { timeout: 8000 }).catch(() => errors.push("Tutorial-Schritt 1 wird nicht vorgelesen"));
  step("Weiter → Schritt 2 wird vorgelesen");
  await tap("#tut-next");
  await page.waitForFunction(() => (window.__praesimSay || []).some((x) => /^Das bist du/.test(x.text)), null, { timeout: 8000 }).catch(() => errors.push("Tutorial-Schritt 2 wird nicht vorgelesen"));
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n")[0]);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Prolog und gesprochenes Tutorial: alles in Ordnung.");
