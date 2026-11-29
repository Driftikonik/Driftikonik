// Gesamtprüfung Schatten (Stufe hoch): jedes größere, undurchsichtige Objekt der Stadt
// (Gebäude, Bäume, Büsche, Autos, Figuren, Laternen) muss Schatten werfen.
// Ausnahmen: Glas, Leuchtflächen, Blattkarten (die Krone wirft über ihre Ballen Schatten),
// Bodenflächen und Markierungen.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
const errors = [];
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "hoch", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.waitForSelector("#btn-new");
  await tap("#btn-new");
  await page.waitForTimeout(500);
  await tap("#bio-unten");
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
  const r = await page.evaluate(() => {
    const w = window.__praesimWorld;
    const out = { shadowsOn: w.renderer.shadowMap.enabled, total: 0, casting: 0, missing: [], byKind: {} };
    const box = new w.player.position.constructor();
    w.scene.updateMatrixWorld(true);
    out.skip = {};
    const skip = (k) => ((out.skip[k] = (out.skip[k] || 0) + 1), true);
    w.scene.traverse((o) => {
      if (!o.isMesh) return;
      if (!o.visible && skip("unsichtbar")) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m && skip("ohne Material")) return;
      if (m.transparent && skip("transparent")) return;
      if (m.isMeshBasicMaterial && skip("unbeleuchtet")) return;
      if (m.alphaTest > 0 && skip("alphaTest")) return;
      if (m.isShaderMaterial && skip("Shader")) return;
      if (m.blending !== 1 && skip("Blending")) return;
      // leuchtende Flächen (Emissive-Farbe gesetzt und hell) – Standard ist schwarz mit Stärke 1
      if (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0.5 && skip("leuchtend")) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      // Größe in Weltmaßstab (bei Instanzen: Einzelform)
      const s = o.getWorldScale(box.clone());
      const sx = (bb.max.x - bb.min.x) * Math.abs(s.x), sy = (bb.max.y - bb.min.y) * Math.abs(s.y), sz = (bb.max.z - bb.min.z) * Math.abs(s.z);
      // flache Dinge (Boden, Straßen, Markierungen, Platten) werfen keinen sichtbaren Schatten
      if ((sy < 0.35 || Math.max(sx, sz) < 0.25) && skip("flach/klein")) return;
      if (Math.max(sx, sz) > 60 && skip("Horizont")) return;
      if ((g.type === "PlaneGeometry" || g.type === "CircleGeometry") && skip("Fläche")) return;
      out.total++;
      if (o.castShadow) out.casting++;
      else if (out.missing.length < 40) out.missing.push(`${o.name || g.type} ${sx.toFixed(1)}×${sy.toFixed(1)}×${sz.toFixed(1)} @${o.getWorldPosition(box.clone()).toArray().map((v) => v.toFixed(0)).join(",")}${o.isInstancedMesh ? " (×" + o.count + ")" : ""}`);
    });
    return out;
  });
  console.log(`Schatten an: ${r.shadowsOn} · ${r.casting}/${r.total} größere Objekte werfen Schatten · übersprungen: ${JSON.stringify(r.skip)}`);
  if (!r.shadowsOn) errors.push("Schatten sind auf Stufe hoch aus");
  for (const m of r.missing) console.log("  ohne Schatten: " + m);
  if (r.total && r.casting / r.total < 0.98) errors.push(`Nur ${Math.round((r.casting / r.total) * 100)} % der größeren Objekte werfen Schatten`);
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n")[0]);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Schatten-Prüfung: in Ordnung.");
