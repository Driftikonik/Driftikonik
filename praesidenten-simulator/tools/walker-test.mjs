// Browser-Test: Passanten laufen um Mülleimer, Hydranten, Pflanzkästen, Baumstämme und Laternen
// herum statt hindurch. Die Gehschritte werden ohne Bild schnell nachgerechnet (stepWalker mit
// festen 0,05 s), dabei wird gezählt, wie oft jemand mitten in einem Hindernis steht und ob
// jemand hängen bleibt. Die Hindernisse prüft der Test selbst (nicht mit dem Code des Spiels).
//   node tools/walker-test.mjs
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, "dist/pwa");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".glb": "model/gltf-binary", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".mp3": "audio/mpeg", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const f = path.join(dir, p.endsWith("/") ? p + "index.html" : p);
  if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const fails = [];
const check = (ok, msg) => {
  console.log((ok ? "  ok  " : "  FEHLER  ") + msg);
  if (!ok) fails.push(msg);
};

const page = await browser.newPage({ viewport: { width: 1000, height: 560 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => m.type() === "error" && !/fonts|ERR_|net::|Failed to load/.test(m.text()) && errs.push(m.text()));
await page.goto(base + "index.html");
await page.evaluate(() => {
  localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "hoch", sound: false, music: false }));
  localStorage.setItem("praesim-test", "true");
  sessionStorage.setItem("praesim-intro", "1");
});
await page.reload();
await page.click("#btn-new");
await page.waitForTimeout(300);
await page.click("#bio-unten");
await page.click("#btn-start");
await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 60000 }).catch(() => {});
const W = (src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);

console.log("Passanten und Hindernisse");
await page.waitForFunction(() => (window.__praesimWorld.city.streetProps?.count || 0) > 150, null, { timeout: 120000 }).catch(() => {});
const res = await W(`
  const C = w.city, obs = [];
  for (const c of C.colliders) if (c.small) obs.push(c);
  for (const t of C.treePts || []) { const r = 0.3 * (t[2] || 1); obs.push({ minX: t[0] - r, maxX: t[0] + r, minZ: t[1] - r, maxZ: t[1] + r }); }
  for (const l of C.lampPts || []) obs.push({ minX: l[0] - 0.14, maxX: l[0] + 0.14, minZ: l[1] - 0.14, maxZ: l[1] + 0.14 });
  // „mittendrin“: der Körpermittelpunkt liegt im Hindernis (mit 0,1 m Rand)
  const inside = (x, z) => obs.some((b) => x > b.minX - 0.1 && x < b.maxX + 0.1 && z > b.minZ - 0.1 && z < b.maxZ + 0.1);
  const nearObs = (x, z) => obs.some((b) => x > b.minX - 0.7 && x < b.maxX + 0.7 && z > b.minZ - 0.7 && z < b.maxZ + 0.7);
  const walkers = w.crowd;
  let samples = 0, hits = 0, moved = 0, overlaps = 0, pairs = 0;
  const last = new Map(), stuck = new Set();
  const STEPS = 2400; // 120 s Spielzeit
  for (let k = 0; k < STEPS; k++) {
    // der Verkehr fährt mit (sonst warten Passanten ewig vor einem stehenden Auto)
    w.traffic.update(0.05, walkers.filter((n) => n.mesh.visible).map((n) => n.mesh.position), 0);
    for (const n of walkers) w.stepWalker(n, 0.05);
    if (k % 4) continue;
    for (const n of walkers) {
      const m = n.mesh;
      if (!m.visible || n.wait > 0) continue;
      samples++;
      if (inside(m.position.x, m.position.z)) hits++;
    }
    // ineinander: zwei Passanten unterwegs näher als 0,4 m (Körper stecken ineinander)
    const on = walkers.filter((n) => n.mesh.visible && n.wait <= 0);
    for (let i = 0; i < on.length; i++)
      for (let j = i + 1; j < on.length; j++) {
        pairs++;
        const a = on[i].mesh.position, b = on[j].mesh.position;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 0.4) overlaps++;
      }
    // an einem Hindernis hängen geblieben: unterwegs (Weg offen, nicht wartend), in 20 s weniger als 1 m
    // bewegt und dicht an einem Hindernis (Warten auf Autos an Übergängen zählt nicht)
    if (k % 400 === 0) {
      for (const n of walkers) {
        const p = n.mesh.position, l = last.get(n);
        if (l && n.path.length && n.wait <= 0 && n.mesh.visible && l.path && Math.hypot(p.x - l.x, p.z - l.z) < 1 && nearObs(p.x, p.z)) stuck.add(n.id);
        if (l) moved += Math.hypot(p.x - l.x, p.z - l.z);
        last.set(n, { x: p.x, z: p.z, path: n.path.length > 0 && n.wait <= 0 });
      }
    }
  }
  return { obs: obs.length, walkers: walkers.length, samples, hits, stuck: [...stuck], moved: Math.round(moved), overlaps, pairs };
`);
console.log(`  (${res.walkers} Passanten, ${res.obs} Hindernisse, ${res.samples} Stichproben, zusammen ${res.moved} m gegangen)`);
check(res.obs > 200, `Hindernisse auf den Gehwegen gefunden (${res.obs})`);
check(res.samples > 1000, `genug Stichproben (${res.samples})`);
const share = res.hits / Math.max(1, res.samples);
check(share < 0.002, `Passanten stehen fast nie in einem Hindernis (${res.hits} von ${res.samples}, ${(share * 100).toFixed(2)} %)`);
check(res.stuck.length <= 1, `niemand bleibt an einem Hindernis hängen (${res.stuck.length}${res.stuck.length ? ": " + res.stuck.slice(0, 5).join(", ") : ""})`);
check(res.overlaps <= res.samples * 0.002, `Passanten laufen nicht ineinander (${res.overlaps}-mal näher als 0,4 m bei ${res.samples} Stichproben)`);
check(res.moved > res.walkers * 30, `die Passanten kommen voran (${res.moved} m)`);
check(errs.length === 0, "keine Fehler in der Konsole" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));

await browser.close();
server.close();
console.log(fails.length ? `\n${fails.length} Fehler` : "\nAlle Prüfungen bestanden");
process.exit(fails.length ? 1 : 0);
