// Browser-Test der 3D-Stadt: Handy (Joystick) und PC (Tastatur), Gebäude-Interaktion.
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
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
async function setup(opts) {
  const page = await browser.newPage(opts);
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
  await page.goto(url);
  await page.click("#btn-new");
  await page.click("#btn-start");
  await page.waitForSelector("#btn-city");
  return page;
}
async function leaveCity(page) {
  await page.click("#nav-leben");
  await page.waitForTimeout(800);
  return (await save(page)).world;
}
// Bildpunkte prüfen: ist etwas gerendert (nicht leer/einfarbig)?
async function rendered(page, label) {
  const buf = await page.locator("#world3d canvas.world-canvas").screenshot();
  const uniq = new Set();
  for (let i = 0; i < buf.length; i += 997) uniq.add(buf[i]);
  if (uniq.size < 20) errors.push(`${label}: Canvas wirkt leer (${uniq.size} Werte)`);
}

// ---- Handy ----
const phone = await setup({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await phone.click("#btn-city");
await phone.waitForSelector("#w-joy");
await phone.waitForTimeout(1500);
await rendered(phone, "Handy");
if (SHOTS) await phone.screenshot({ path: path.join(SHOTS, "w1-phone.png") });
const before = (await leaveCity(phone)) || { x: 0, z: 0 };
await phone.click("#nav-welt");
await phone.waitForSelector("#w-joy");
const jb = await phone.locator("#w-joy").boundingBox();
await phone.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2);
await phone.mouse.down();
await phone.mouse.move(jb.x + jb.width / 2 + 40, jb.y + jb.height / 2, { steps: 4 });
await phone.waitForTimeout(1500);
await phone.mouse.up();
await phone.waitForTimeout(300);
if (SHOTS) await phone.screenshot({ path: path.join(SHOTS, "w2-phone-walk.png") });
const after = await leaveCity(phone);
const moved = Math.hypot(after.x - before.x, after.z - before.z);
console.log(`Handy: Figur bewegt sich per Joystick um ${moved.toFixed(1)} m`);
if (moved < 2) errors.push("Joystick bewegt die Figur nicht");
// vor das Jobcenter stellen und Karte prüfen
await phone.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("praesim-save-v3"));
  s.world = { x: -18, z: 1.5, ry: 0, yaw: Math.PI };
  localStorage.setItem("praesim-save-v3", JSON.stringify(s));
});
await phone.reload();
await phone.click("#btn-continue");
await phone.click("#nav-welt");
await phone.waitForSelector("#w-panel-building", { timeout: 5000 }).catch(() => errors.push("Gebäudekarte am Jobcenter erscheint nicht"));
const ptxt = await phone.locator("#w-panel-building").textContent().catch(() => "");
if (!ptxt.includes("Jobcenter")) errors.push("Falsches Gebäude: " + ptxt.slice(0, 60));
await phone.waitForTimeout(800);
if (SHOTS) await phone.screenshot({ path: path.join(SHOTS, "w3-phone-jobcenter.png") });
await phone.click("#w-full");
await phone.waitForTimeout(500);
if (SHOTS) await phone.screenshot({ path: path.join(SHOTS, "w4-phone-full.png") });
await phone.click("#w-enter");
await phone.waitForSelector(".sheet-full", { timeout: 3000 }).catch(() => errors.push("Betreten öffnet den Antrag nicht"));
await phone.close();

// ---- PC ----
const pc = await setup({ viewport: { width: 1280, height: 800 } });
await pc.click("#btn-city");
await pc.waitForSelector("#world3d");
await pc.waitForTimeout(1200);
await rendered(pc, "PC");
if (SHOTS) await pc.screenshot({ path: path.join(SHOTS, "w5-pc.png") });
const b2 = (await leaveCity(pc)) || { x: 0, z: 0 };
await pc.click("#nav-welt");
await pc.waitForSelector("#world3d");
await pc.keyboard.down("d");
await pc.waitForTimeout(1200);
await pc.keyboard.up("d");
await pc.keyboard.down("Shift");
await pc.keyboard.down("s");
await pc.waitForTimeout(800);
await pc.keyboard.up("s");
await pc.keyboard.up("Shift");
await pc.waitForTimeout(200);
if (SHOTS) await pc.screenshot({ path: path.join(SHOTS, "w6-pc-walk.png") });
const a2 = await leaveCity(pc);
const m2 = Math.hypot(a2.x - b2.x, a2.z - b2.z);
console.log(`PC: Figur bewegt sich per Tastatur um ${m2.toFixed(1)} m`);
if (m2 < 3) errors.push("Tastatur bewegt die Figur nicht");
await pc.close();
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + [...new Set(errors)].join("\n"));
  process.exit(1);
}
console.log("3D-Test bestanden.");
