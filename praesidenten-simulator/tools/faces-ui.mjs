// Gesichter-Auswahl bei „Neues Leben“ über HTTP (wie Netlify, damit die echten Figuren laden):
// eine Bildkarte je wählbarem Gesicht (people.json), Klick wählt, Geschlecht wechselt die Karten, das gewählte Gesicht
// landet im Spielstand und an der Spielfigur – auch ein Gesicht, das auf dem Handy erst
// nachgeladen werden muss. Aufruf: node tools/faces-ui.mjs   (SHOTS=<ordner> für Fotos)
import { createRequire } from "node:module";
import path from "node:path";
import http from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "dist/pwa");
const SHOTS = process.env.SHOTS || "";
// so viele wählbare Gesichter je Geschlecht liefert people.json (HD-Figuren ohne Kinder)
const AVS = JSON.parse(fs.readFileSync(path.join(root, "assets/people/people.json"), "utf8")).avatars;
const WANT = Object.fromEntries(["m", "w"].map((s) => [s, Object.values(AVS).filter((a) => a.hd && !a.kid && a.sex === s).length]));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".css": "text/css", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(54331, r));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
async function run(name, opts, want) {
  const page = await browser.newPage(opts);
  page.on("pageerror", (e) => errors.push(name + " pageerror: " + e.message));
  page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push(name + " console: " + m.text()));
  await page.goto("http://localhost:54331/");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "mittel", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new", { timeout: 60000 });
  await page.click("#btn-new");
  await page.click("#bio-unten").catch(() => {});
  await page.waitForSelector("#look-faces", { timeout: 20000 }).catch(() => errors.push(name + ": Gesichter-Auswahl fehlt"));
  const cards = await page.locator(".face-card").count();
  if (cards !== WANT.w && cards !== WANT.m) errors.push(`${name}: ${WANT.m}/${WANT.w} Gesichter erwartet, ${cards} gefunden`);
  if ((await page.locator('.face-card[aria-checked="true"]').count()) !== 1) errors.push(name + ": genau ein Gesicht sollte vorausgewählt sein");
  await page.waitForTimeout(800);
  const widths = await page.$$eval(".face-card img", (l) => l.map((i) => i.naturalWidth));
  if (widths.some((w) => !w)) errors.push(name + ": Porträtbild nicht geladen");
  await page.waitForSelector("#look-loading", { state: "detached", timeout: 90000 }).catch(() => errors.push(name + ": echte Figur lädt nicht fertig"));
  // Geschlecht wechseln → andere Gesichter
  const other = want.gender === "w" ? "m" : "w";
  await page.click("#gender-" + other);
  await page.waitForTimeout(400);
  const before = await page.$$eval(".face-card img", (l) => l.map((i) => i.getAttribute("src")).join());
  await page.click("#gender-" + want.gender);
  await page.waitForTimeout(400);
  const after = await page.$$eval(".face-card img", (l) => l.map((i) => i.getAttribute("src")).join());
  if (before === after) errors.push(name + ": Geschlecht wechselt die Gesichter nicht");
  const idx = await page.$$eval(".face-card img", (l, f) => l.findIndex((i) => i.getAttribute("src").includes("bild_" + f + ".jpg")), want.face);
  if (idx < 0) {
    errors.push(name + ": Gesicht " + want.face + " fehlt in der Auswahl");
    return page.close();
  }
  await page.click("#face-" + idx);
  await page.waitForTimeout(300);
  if ((await page.getAttribute("#face-" + idx, "aria-checked")) !== "true") errors.push(name + ": Klick wählt das Gesicht nicht");
  if (SHOTS) {
    await page.waitForTimeout(3000);
    await page.locator("#c-look").screenshot({ path: path.join(SHOTS, `gesichter-${name}.png`) });
  }
  await page.click("#btn-start");
  await page.waitForSelector("#world3d canvas.world-canvas", { timeout: 90000 });
  await page.waitForSelector("#loading", { state: "detached", timeout: 120000 }).catch(() => errors.push(name + ": Laden endet nicht"));
  await page.waitForTimeout(1500);
  const face = await page.evaluate(() => {
    let f = null;
    window.__praesimWorld?.player?.traverse((o) => {
      if (o.userData?.real && o.userData.figure) f = o.userData.figure.face;
    });
    return f;
  });
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3") || "null")?.player?.look?.figur);
  console.log(`${name}: gewählt ${want.face}, Spielfigur ${face}, Spielstand ${saved}`);
  if (face !== want.face) errors.push(`${name}: Spielfigur trägt ${face} statt ${want.face}`);
  if (saved !== want.face) errors.push(`${name}: Spielstand merkt sich das Gesicht nicht (${saved})`);
  await page.close();
}
try {
  // Handy: Female_Adult_05 gehört nicht zum Grundbestand und muss nachgeladen werden
  await run("handy", { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true }, { gender: "w", face: "Female_Adult_05" });
  await run("pc", { viewport: { width: 1280, height: 800 } }, { gender: "m", face: "Male_Adult_12" });
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n")[0]);
}
await browser.close();
server.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("Gesichter-Auswahl: alles in Ordnung.");
