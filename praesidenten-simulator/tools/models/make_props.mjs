// Baut public/assets/models/props-*.glb aus freien Poly-Haven-Modellen (CC0).
// Vorlagen (1k-glTF) vorher mit tools/models/fetch_props.sh laden.
// Aufruf (meshoptimizer einmalig bereitstellen, er kommt nicht ins Spiel):
//   npm i --no-save meshoptimizer@0.22.0      (oder MESHOPT_DIR=/pfad/zu/meshoptimizer)
//   PH_SRC=<ordner mit den Vorlagen> node tools/models/make_props.mjs [strasse|innen]
//   Ultra-Paket: PH_SRC=… PAKET_OUT=<ordner> node tools/models/make_props.mjs paket
//   (danach: node tools/ultra/pack.mjs gegenstaende "Gegenstände in Originalgröße" <ordner> <datei.prsultra>)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const meshopt = process.env.MESHOPT_DIR || path.dirname(require.resolve("meshoptimizer/package.json", { paths: [root] }));
const SRC = process.env.PH_SRC;
if (!SRC || !fs.existsSync(SRC)) throw new Error("PH_SRC (Ordner mit den Poly-Haven-Vorlagen) fehlt");
const MAP = {
  "/tool/": path.join(root, "tools/models/"),
  "/three/": path.join(root, "node_modules/three/"),
  "/meshopt/": meshopt + "/",
  "/src/": path.resolve(SRC) + "/",
};
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".jpg": "image/jpeg", ".png": "image/png", ".wasm": "application/wasm" };
const page0 = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module" src="/tool/make_props.js"></script>`;
const dir = path.join(root, "public/assets/models");
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("Fehler:", e.message));
page.on("console", (m) => (m.type() === "error" || (process.env.PROPS_LOG && m.type() === "info")) && console.error("Konsole:", m.text()));
page.on("crash", () => console.error("Seite abgestürzt (zu wenig Speicher?)"));
await page.route("http://modelle.local/**", (route) => {
  const req = route.request();
  const p = decodeURIComponent(new URL(req.url()).pathname);
  if (p === "/") return route.fulfill({ body: page0, contentType: "text/html" });
  if (req.method() === "POST" && p.startsWith("/save-tex/")) {
    // Ultra-Paket: Bilder und index.json in PAKET_OUT/props/
    const name = p.slice(10).replace(/[^A-Za-z0-9_.-]/g, "");
    const d = path.join(process.env.PAKET_OUT || path.join(root, "ultra-gegenstaende"), "props");
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, name), req.postDataBuffer());
    return route.fulfill({ body: "ok" });
  }
  if (req.method() === "POST" && p.startsWith("/save/")) {
    const name = p.slice(6).replace(/[^a-z0-9-]/g, "");
    const f = path.join(dir, name + ".glb");
    fs.writeFileSync(f, req.postDataBuffer());
    console.log(name + ".glb", (fs.statSync(f).size / 1024 / 1024).toFixed(2) + " MB");
    return route.fulfill({ body: "ok" });
  }
  const pre = Object.keys(MAP).find((k) => p.startsWith(k));
  const file = pre && path.join(MAP[pre], p.slice(pre.length));
  if (!file || !file.startsWith(MAP[pre]) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "fehlt" });
  route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || "application/octet-stream" });
});
// „paket“: Ultra-Paket „Gegenstände in Originalgröße“ statt GLB (braucht die 2k-Vorlagen: fetch_props.sh 2k)
const PAKET = process.argv[2] === "paket";
await page.goto("http://modelle.local/" + (PAKET ? "?paket=1" : process.argv[2] ? "?only=" + process.argv[2] : ""));
await page.waitForFunction(() => window.__done, null, { timeout: 1800000, polling: 2000 });
const { report } = await page.evaluate(() => window.__done);
for (const [k, v] of Object.entries(report)) console.log("  " + k + ": " + JSON.stringify(v));
if (PAKET) {
  await browser.close();
  process.exit(0);
}
// nur ein Paket neu gebaut? Die Einträge des anderen bleiben im Bericht stehen
const repPath = path.join(root, "tools/models/props-report.json");
const old = fs.existsSync(repPath) ? JSON.parse(fs.readFileSync(repPath, "utf8")) : {};
const built = new Set(Object.keys(report).map((k) => k.split("/")[0]));
const merged = Object.fromEntries(Object.entries(old).filter(([k]) => !built.has(k.split("/")[0])));
fs.writeFileSync(repPath, JSON.stringify({ ...merged, ...report }, null, 1));
await browser.close();
