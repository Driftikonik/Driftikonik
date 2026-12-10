// V-01 (Bericht 1.8.7): Absturz „isReady of undefined“, wenn eine 3D-Welt verworfen wird, während
// three.js noch auf parallel kompilierte Shader wartet (Menü verlassen, Größe/Grafik ändern).
// Startet das Spiel, wechselt dabei mehrfach die Fenstergröße und prüft auf Seitenfehler.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = process.argv[2] || path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = "file://" + root + "/dist/pwa/index.html";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// Handy-/Desktop-Chrome mit KHR_parallel_shader_compile nachstellen (SwiftShader hat die Erweiterung nicht):
// Programme melden erst nach 1,5 s „fertig“, damit three.js wie auf echten Geräten nachfragt
await page.addInitScript(() => {
  const t0 = performance.now();
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const ge = C.prototype.getExtension, gp = C.prototype.getProgramParameter;
    C.prototype.getExtension = function (n) { return n === "KHR_parallel_shader_compile" ? { COMPLETION_STATUS_KHR: 0x91b1 } : ge.call(this, n); };
    const first = new WeakMap();
    C.prototype.getProgramParameter = function (pr, k) {
      if (k !== 0x91b1) return gp.call(this, pr, k);
      if (!first.has(pr)) first.set(pr, performance.now());
      return performance.now() - first.get(pr) > 2500;
    };
  }
});
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
await page.goto(url);
await page.evaluate(() => { localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false })); localStorage.setItem("praesim-test", "true"); sessionStorage.setItem("praesim-intro", "1"); });
await page.reload();
await page.waitForSelector("#btn-new");
await page.waitForTimeout(300);
// Resize mitten im Hauptmenü (Hintergrund-Stadt kompiliert Shader)
for (const [w, h] of [[844, 390], [1024, 480], [1280, 720], [700, 360], [1280, 720]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(120); }
await page.click("#btn-new");
await page.click("#bio-unten");
await page.click("#btn-start");
await page.waitForSelector("#world3d canvas.world-canvas", { timeout: 60000 });
// Resize während des Ladens/Shader-Kompilierens
for (let i = 0; i < 12; i++) { await page.setViewportSize(i % 2 ? { width: 844, height: 390 } : { width: 1280, height: 720 }); await page.waitForTimeout(80); }
await page.waitForSelector("#loading", { state: "detached", timeout: 90000 }).catch(() => errors.push("Laden hängt"));
for (let i = 0; i < 8; i++) { await page.setViewportSize(i % 2 ? { width: 1024, height: 480 } : { width: 1280, height: 720 }); await page.waitForTimeout(250); }
await page.waitForTimeout(1500);
const crash = await page.$(".crash");
if (crash) errors.push("Absturzbildschirm sichtbar");
const cam = await page.evaluate(() => { const w = window.__praesimWorld; if (!w) return null; return { dist: w.camDist, vis: w.player?.visible }; });
console.log("Kamera:", JSON.stringify(cam));
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
console.log(errors.length ? "FEHLER:\n" + errors.join("\n") : "OK – keine Fehler");
await browser.close();
process.exit(errors.length ? 1 : 0);
