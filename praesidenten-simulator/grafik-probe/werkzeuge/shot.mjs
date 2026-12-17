// Fotos der Demo: node shot.mjs <url> <ausgabe.png> [breite] [hoehe] [dpr]
import { createRequire } from "module";
const { chromium } = createRequire(import.meta.url)("playwright");
const [url, out, w = "1560", h = "720", dpr = "1"] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr });
const errors = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text().slice(0, 300)); });
page.on("pageerror", (e) => errors.push("pageerror: " + (e.stack || e.message).slice(0, 600)));
const t0 = Date.now();
await page.goto(url);
try {
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 600000, polling: 500 });
} catch (e) {
  errors.push("timeout waiting for ready");
}
await page.waitForTimeout(900);
const info = await page.evaluate(() => window.__info || null);
await page.screenshot({ path: out });
console.log(JSON.stringify({ ms: Date.now() - t0, info, errors: errors.slice(0, 20) }, null, 1));
await browser.close();
