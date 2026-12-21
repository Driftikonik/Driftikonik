// =====================================================================
//  Porträtbilder der wählbaren Gesichter (Charaktererstellung)
//  Rendert jede HD-Figur aus people.json als Kopf-und-Schulter-Foto und
//  schreibt public/assets/people/bild_<Name>.jpg (320×400, JPEG).
//  Aufruf (im Ordner praesidenten-simulator):  node tools/people/portraits.mjs [nur=Name,Name]
//  Spieleentwickler: Niyadim
// =====================================================================
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PEOPLE = path.join(ROOT, "public/assets/people");
const ONLY = (process.argv.find((a) => a.startsWith("nur=")) || "").slice(4).split(",").filter(Boolean);
const manifest = JSON.parse(fs.readFileSync(path.join(PEOPLE, "people.json"), "utf8"));
const names = Object.entries(manifest.avatars).filter(([n, i]) => i.hd && !i.kid && (!ONLY.length || ONLY.includes(n))).map(([n]) => n);

const MIME = { ".js": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary", ".html": "text/html" };
const MAP = { "/three/": path.join(ROOT, "node_modules/three/"), "/world/": path.join(ROOT, "src/world/"), "/people/": PEOPLE + "/" };

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}canvas{display:block}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></head>
<body><canvas id="c"></canvas><script type="module">
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { loadPeople, makeRealHuman, animateReal, disposeReal } from "/world/realpeople.js";
const W = 320, H = 400;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById("c"), antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(2); r.setSize(W / 2, H / 2);
r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
// Studio-Hintergrund: weicher Verlauf von warmem Grau nach Nachtblau
const bg = document.createElement("canvas"); bg.width = 64; bg.height = 128;
const g = bg.getContext("2d"), gr = g.createRadialGradient(32, 44, 4, 32, 60, 90);
gr.addColorStop(0, "#5b6270"); gr.addColorStop(0.55, "#2c3342"); gr.addColorStop(1, "#151a24");
g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
const bt = new THREE.CanvasTexture(bg); bt.colorSpace = THREE.SRGBColorSpace; scene.background = bt;
const pm = new THREE.PMREMGenerator(r);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.position.set(-1.6, 2.4, 2.6); scene.add(key);
const rim = new THREE.DirectionalLight(0xbcd4ff, 1.6); rim.position.set(1.8, 2.2, -2.2); scene.add(rim);
scene.add(new THREE.HemisphereLight(0xeef2ff, 0x4a4036, 0.55));
const cam = new THREE.PerspectiveCamera(22, W / H, 0.05, 20);
const ROLE = { arzt: 1, pflege: 1, polizei: 1, sicherheit: 1, koch: 1, arbeit: 1, buero: 1, hemd: 1, senior: 1, freizeit: 1, feuerwehr: 1, militaer: 1, fahrer: 1, lieferung: 1, garten: 1 };
const OUT = { freizeit: "casual", sport: "sport", sommer: "sommer", buero: "business", tracht: "tracht", abend: "abend", luxus: "luxus" };
await loadPeople({ base: "/people/", tier: "hoch", extra: window.NAMES });
window.shoot = (name, info) => {
  // eigener Körper der Figur: Kategorie so wählen, dass Gesicht und Körper dieselbe Figur sind
  const c = info.cats.find((x) => ROLE[x] || OUT[x]) || "freizeit";
  const look = { figur: name, gender: info.sex, alter: 32, ...(ROLE[c] ? { role: c } : { outfit: OUT[c] }) };
  const m = makeRealHuman({ id: "bild-" + name, name, look, rank: 0, shadows: false });
  if (!m) return null;
  scene.add(m);
  m.userData.plain = true; // Grundhaltung (keine Abwechslungs-Bewegung mit gedrehtem Kopf)
  for (let k = 0; k < 45; k++) animateReal(m, 0, 0.033);
  m.updateMatrixWorld(true);
  let head = null; m.traverse((o) => { if (!head && o.isBone && /Head$/.test(o.name)) head = o; }); const p = new THREE.Vector3();
  head.getWorldPosition(p);
  cam.position.set(p.x, p.y + 0.01, p.z + 1.12);
  cam.lookAt(p.x, p.y - 0.035, p.z);
  r.render(scene, cam);
  const url = r.domElement.toDataURL("image/jpeg", 0.84);
  scene.remove(m); disposeReal(m);
  return url;
};
window.__ready = true;
</script></body></html>`;

const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await b.newPage({ viewport: { width: 400, height: 500 } });
page.on("pageerror", (e) => console.log("Seitenfehler:", e.message));
await page.route("http://bilder.local/**", (route) => {
  const u = new URL(route.request().url());
  if (u.pathname === "/") return route.fulfill({ body: PAGE, contentType: "text/html" });
  for (const [pre, dir] of Object.entries(MAP)) {
    if (!u.pathname.startsWith(pre)) continue;
    const f = path.join(dir, decodeURIComponent(u.pathname.slice(pre.length)));
    if (!f.startsWith(dir) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || "application/octet-stream" });
  }
  return route.fulfill({ status: 404, body: "" });
});
await page.addInitScript((n) => (window.NAMES = n), names);
await page.goto("http://bilder.local/");
await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
for (const n of names) {
  const url = await page.evaluate(([n, i]) => window.shoot(n, i), [n, manifest.avatars[n]]);
  if (!url) { console.log("übersprungen:", n); continue; }
  const buf = Buffer.from(url.split(",")[1], "base64");
  fs.writeFileSync(path.join(PEOPLE, `bild_${n}.jpg`), buf);
  console.log(`bild_${n}.jpg`, Math.round(buf.length / 1024), "KB");
}
await b.close();
