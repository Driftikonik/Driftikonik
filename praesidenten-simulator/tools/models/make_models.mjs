// Baut public/assets/models/{laterne,bank,baeume}.glb aus den freien Vorlagen der Grafik-Probe.
// Aufruf (einmalig meshoptimizer bereitstellen, er kommt nicht ins Spiel):
//   npm i --no-save meshoptimizer@0.22.0
//   node tools/models/make_models.mjs
// oder mit MESHOPT_DIR=/pfad/zu/node_modules/meshoptimizer
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const meshopt = process.env.MESHOPT_DIR || path.dirname(require.resolve("meshoptimizer/package.json", { paths: [root] }));
const MAP = {
  "/tool/": path.join(root, "tools/models/"),
  "/three/": path.join(root, "node_modules/three/"),
  "/meshopt/": meshopt + "/",
  "/probe/": path.join(root, "grafik-probe/"),
};
const TYPES = { ".js": "text/javascript", ".html": "text/html", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".jpg": "image/jpeg", ".png": "image/png", ".wasm": "application/wasm" };
const page0 = `<!doctype html><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module" src="/tool/make_models.js"></script>`;

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("Fehler:", e.message));
page.on("console", (m) => m.type() === "error" && console.error("Konsole:", m.text()));
await page.route("http://modelle.local/**", (route) => {
  const p = new URL(route.request().url()).pathname;
  if (p === "/") return route.fulfill({ body: page0, contentType: "text/html" });
  const pre = Object.keys(MAP).find((k) => p.startsWith(k));
  const file = pre && path.join(MAP[pre], decodeURIComponent(p.slice(pre.length)));
  if (!file || !file.startsWith(MAP[pre]) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: "fehlt" });
  route.fulfill({ body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || "application/octet-stream" });
});
await page.goto("http://modelle.local/");
await page.waitForFunction(() => window.__done, null, { timeout: 600000 });
const { report, out } = await page.evaluate(() => window.__done);
const dir = path.join(root, "public/assets/models");
fs.mkdirSync(dir, { recursive: true });
for (const [name, b64] of Object.entries(out)) {
  const f = path.join(dir, name + ".glb");
  fs.writeFileSync(f, Buffer.from(b64, "base64"));
  console.log(name + ".glb", (fs.statSync(f).size / 1024).toFixed(0) + " KB");
}
for (const [k, v] of Object.entries(report)) console.log("  " + k + ": " + v + " Dreiecke");
await browser.close();
