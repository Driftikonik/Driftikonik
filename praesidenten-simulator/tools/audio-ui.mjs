// Browser-Test Ton & Sprache: Entsperren beim ersten Tippen, Hintergrundmusik,
// Button-Klicks, Schritte, Motor beim Fahren, Handy-Pling, vorgelesenes Tutorial.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=user-gesture-required"] });
const errors = [];
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const audio = () => page.evaluate(() => window.__praesimAudio?.());
const sfxLog = () => page.evaluate(() => window.__praesimSfx || []);
const said = () => page.evaluate(() => (window.__praesimSay || []).map((x) => x.text));
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());

try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: true, music: true, volume: 0.6 }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new");
  await page.evaluate(() => (window.__praesimSfx = []));

  step("Ton wird beim ersten Tippen entsperrt, Musik läuft");
  const a0 = await audio();
  if (a0?.unlocked) errors.push("Ton schon vor dem ersten Tippen entsperrt");
  await page.mouse.click(10, 10); // erste echte Geste
  await page.click("#btn-new", { timeout: 60000 });
  await page.waitForTimeout(500);
  const a1 = await audio();
  if (!a1?.unlocked || a1.ctx !== "running") errors.push(`Audio nicht entsperrt (${JSON.stringify(a1)})`);
  if (!a1?.synth && !a1?.file) errors.push("Keine Hintergrundmusik");
  if (!(await sfxLog()).includes("click")) errors.push("Kein Klick-Sound bei Knopfdruck");

  step("Start als Baby: Tutorial wird vorgelesen");
  await page.click("#btn-start", { timeout: 60000 });
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });
  await page.waitForSelector("#tutorial", { timeout: 15000 }).catch(() => errors.push("Kinder-Tutorial erscheint nicht"));
  await page.waitForTimeout(800);
  let s = await said();
  if (!s.some((t) => /Baby/.test(t))) errors.push("Willkommenstext des Kinder-Tutorials nicht gesprochen");
  if (await vis("#tut-password")) errors.push("Kinder-Tutorial zeigt Laptop-Passwort");
  // durch alle Schritte (Warte-Schritte per „Weiter“)
  for (let i = 0; i < 20 && (await vis("#tut-next")); i++) {
    await page.evaluate(() => document.querySelector("#tut-next")?.click());
    await page.waitForTimeout(250);
  }
  s = await said();
  for (const k of ["Bedürfnisse", "Älter werden", "Bürgergeld", "Renovieren", "Präsidialamt"]) if (!s.some((t) => t.includes(k))) errors.push(`Tutorial-Schritt „${k}“ nicht vorgelesen`);
  if (await vis("#tut-done")) await page.evaluate(() => document.querySelector("#tut-done").click());
  await page.waitForTimeout(500);
  const music = await audio();
  if (music.track !== "game") errors.push(`Spielmusik nicht aktiv (${music.track})`);

  step("Schritte beim Laufen, Handy-Pling");
  await page.evaluate(() => (window.__praesimSfx = []));
  await page.keyboard.down("w");
  await page.waitForTimeout(2500);
  await page.keyboard.up("w");
  if (!(await sfxLog()).some((n) => n === "step" || n === "stepWood")) errors.push("Keine Schrittgeräusche beim Laufen");
  await page.keyboard.press("m");
  await page.waitForTimeout(400);
  if (!(await sfxLog()).includes("ping")) errors.push("Kein Pling beim Öffnen des Handys");
  await page.keyboard.press("m");
  await page.waitForTimeout(300);

  step("Motor beim Fahren, Hupe");
  await page.evaluate(() => window.__praesimRun((d) => { d.player.alter = 30; d.player.money = 50000; d.player.garage = [{ id: "c1", model: "kompakt", color: "#b8462e", km: 0, value: 2900, bought: 1 }]; d.player.carActive = "c1"; }));
  await page.waitForTimeout(800);
  await W("w.teleport(-10, 31.2, 0);");
  await page.waitForTimeout(500);
  const entered = await W("return w.enterCar();");
  if (!entered) errors.push("Einsteigen nicht möglich");
  await page.keyboard.down("w");
  await page.waitForTimeout(1500);
  await page.keyboard.up("w");
  if (!(await audio()).engine) errors.push("Kein Motorgeräusch beim Fahren");
  await page.evaluate(() => document.querySelector("#w-horn")?.click());
  await page.waitForTimeout(200);
  if (!(await sfxLog()).includes("horn")) errors.push("Hupe fehlt");
  await W("w.exitCar();");
  await page.waitForTimeout(600);
  if ((await audio()).engine) errors.push("Motor läuft nach dem Aussteigen weiter");
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n").slice(0, 3).join(" / "));
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Ton & Sprache im Browser: alles in Ordnung.");
