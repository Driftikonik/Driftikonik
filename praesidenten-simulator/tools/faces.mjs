// Grafik-Prüfung Figuren: Aufstellung (Kleinkind, Kind, Erwachsene, Senioren; m/w)
// in Gesamt- und Nahansicht, optional gehend. Aufruf: OUT=<ordner> QUALITY=hoch node tools/faces.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/faces";
const Q = process.env.QUALITY || "hoch";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto("file://" + path.join(root, "dist/pwa/index.html"));
await page.evaluate((q) => {
  localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
  localStorage.setItem("praesim-test", "true");
  sessionStorage.setItem("praesim-intro", "1");
}, Q);
await page.reload();
await page.evaluate(() => document.querySelector("#btn-new").click());
await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector("#bio-unten").click());
await page.evaluate(() => document.querySelector("#btn-start").click());
await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 90000 });
await page.evaluate(() => document.querySelector("#tut-skip")?.click());
await page.addStyleTag({ content: ".hud, .w-panel, .w-tr, .w-joy, .w-thumbs, .toasts, .hud-dock, .w-help, #admin-fab, .tut, .chapter, [class^='hud'], .w-exit, .chapter-banner { display: none !important; }" });
const W = (src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);
await W("w.fixedRes = true; w.renderer.setPixelRatio(1); w.resize(); w.setClock(13); w.player.visible = false; for (const n of w.crowd) n.mesh.visible = false; for (const n of w.npcs.values()) n.mesh.visible = false;");
const people = [
  { id: "f-baby-m", look: { skin: "#f3d4bc", hair: "#a47a46", top: "#3f6fb3", style: 0, gender: "m", alter: 1 } },
  { id: "f-kind-w", look: { skin: "#e6b996", hair: "#5a3a22", top: "#b5443b", style: 2, gender: "w", alter: 8 } },
  { id: "f-mann", look: { skin: "#c98f63", hair: "#231a14", top: "#3e8f5a", style: 0, gender: "m", alter: 32 } },
  { id: "f-frau", look: { skin: "#f3d4bc", hair: "#8a2f1c", top: "#7a4fa3", style: 2, gender: "w", alter: 29 } },
  { id: "f-frau2", look: { skin: "#9a6440", hair: "#231a14", top: "#d29b2c", style: 1, gender: "w", alter: 41 } },
  { id: "f-anzug", look: { skin: "#e6b996", hair: "#5a3a22", top: "#2f2f35", style: 1, gender: "m", alter: 45 }, rank: 6 },
  { id: "f-senior", look: { skin: "#e6b996", hair: "#5a3a22", top: "#6c7a89", style: 0, gender: "m", alter: 78 } },
  { id: "f-seniorin", look: { skin: "#f3d4bc", hair: "#a47a46", top: "#e8e2d6", style: 1, gender: "w", alter: 74 } },
];
const X0 = -61.5, Z = 59;
await W(`a.forEach((p, i) => { w.upsertRemote(p.id, "x", p.look, p.rank || 0); const r = w.remotes.get(p.id); r.mesh.position.set(${X0} + i * 1.0, 0, ${Z}); r.mesh.rotation.y = 0; r.buf = []; if (r.mesh.userData.tag) r.mesh.userData.tag.visible = false; });`, people);
const shot = async (n, cam) => {
  await W("w.debugCam = a; w._shotT = w.time;", cam);
  await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.15, null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, n + ".png") });
};
await shot("aufstellung", { pos: [X0 + 3.5, 1.25, Z + 5.2], at: [X0 + 3.5, 0.85, Z] });
for (const [i, p] of people.entries()) {
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(p.id)) continue;
  const x = X0 + i * 1.0;
  const hy = await W("const r = w.remotes.get(a); r.mesh.updateMatrixWorld(true); const v = new r.mesh.userData.head.position.constructor(); r.mesh.userData.head.getWorldPosition(v); return v.y + 0.1 * r.mesh.scale.y;", p.id);
  await shot("gesicht-" + p.id, { pos: [x + 0.12, hy + 0.04, Z + 0.62 * Math.max(0.6, hy / 1.7)], at: [x, hy - 0.01, Z] });
}
if (process.env.WALK) {
  // gehende Figuren seitlich (Gangbild)
  await W(`a.forEach((p, i) => { const r = w.remotes.get(p.id); r.mesh.rotation.y = Math.PI / 2; });`, people);
  await W("w._walk = setInterval(() => { for (const r of w.remotes.values()) { r.mesh.position.x += 0.0; } }, 100);");
}
console.log(JSON.stringify({ errs }));
await browser.close();
