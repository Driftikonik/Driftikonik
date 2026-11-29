// iPhone-PWA-Prüfung: dist/pwa per HTTP (wie Netlify), iPhone-Emulation,
// keine 404 bei Manifest/Icons/Service Worker, Apple-Tags, Dreh-Hinweis hochkant,
// Spielstart im Querformat. Aufruf: node tools/pwa-ios.mjs
import { createRequire } from "node:module";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium, devices } = require("playwright");
const root = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "dist/pwa");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".css": "text/css" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    // wie Netlify mit _redirects: jede unbekannte Adresse liefert index.html
    res.writeHead(200, { "content-type": "text/html" });
    return fs.createReadStream(path.join(root, "index.html")).pipe(res);
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(54329, r));
const errors = [];
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const iphone = devices["iPhone 13"];
const ctx = await browser.newContext({ ...iphone, viewport: { width: iphone.viewport.height, height: iphone.viewport.width } });
const page = await ctx.newPage();
const bad = [];
page.on("response", (r) => r.status() >= 400 && bad.push(r.status() + " " + r.url()));
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
try {
  await page.goto("http://localhost:54329/");
  await page.waitForSelector("#btn-new", { timeout: 60000 });
  const tags = await page.evaluate(() => ({
    capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content,
    icon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href"),
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href"),
    viewport: document.querySelector('meta[name="viewport"]')?.content,
  }));
  if (tags.capable !== "yes") errors.push("apple-mobile-web-app-capable fehlt");
  for (const u of [tags.icon, tags.manifest, "sw.js", "icons/icon-512.png"]) {
    const r = await page.request.get("http://localhost:54329/" + u);
    if (r.status() !== 200) errors.push(`${u}: HTTP ${r.status()}`);
  }
  const man = await (await page.request.get("http://localhost:54329/manifest.webmanifest")).json();
  if (man.orientation !== "landscape" || man.display !== "standalone") errors.push("Manifest nicht Querformat/standalone");
  // Unterseite (z. B. geteilter Link) → kein 404
  const sub = await page.request.get("http://localhost:54329/irgendwas/unterseite");
  if (sub.status() !== 200) errors.push("Unterseite liefert " + sub.status());
  // Service Worker registriert
  await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.getRegistration().then((r) => !!r), null, { timeout: 15000 }).catch(() => errors.push("Service Worker nicht registriert"));
  // Hochkant: Dreh-Hinweis
  await page.setViewportSize({ width: iphone.viewport.width, height: iphone.viewport.height });
  await page.waitForSelector("#rotate-hint", { timeout: 5000 }).catch(() => errors.push("Hochkant: kein Dreh-Hinweis"));
  await page.setViewportSize({ width: iphone.viewport.height, height: iphone.viewport.width });
  await page.waitForSelector("#rotate-hint", { state: "detached", timeout: 5000 }).catch(() => errors.push("Querformat: Dreh-Hinweis bleibt"));
  // Spiel starten (Antippen)
  await page.tap("#btn-new");
  await page.waitForTimeout(400);
  await page.tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 120000 }).catch(() => errors.push("Spiel startet nicht"));
  await page.waitForSelector("#w-joy", { timeout: 30000 }).catch(() => errors.push("Joystick fehlt"));
  await page.screenshot({ path: process.env.SHOT || "/tmp/pwa-ios.png" });
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n")[0]);
}
if (bad.length) errors.push("Fehlerhafte Antworten: " + bad.join(", "));
await browser.close();
server.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("iPhone-PWA: alles in Ordnung (keine 404, Apple-Tags, Querformat).");
