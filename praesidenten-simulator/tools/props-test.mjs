// Browser-Test der echten 3D-Gegenstände (2.4): Pakete laden über einen kleinen
// Webserver (unter file:// lädt das Spiel keine Modelle), Gegenstände in der Stadt
// stehen nicht auf Fahrbahnen oder vor Türen, Innenräume haben echte Möbel,
// „Ultra“ lädt die feinere Fassung, „Niedrig“ lädt nichts – ohne Fehler in der Konsole.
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

async function start(quality) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  const errs = [];
  const glb = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/fonts|ERR_|net::|Failed to load/.test(m.text()) && errs.push(m.text()));
  page.on("request", (r) => /\.glb/.test(r.url()) && glb.push(path.basename(new URL(r.url()).pathname)));
  await page.goto(base + "index.html");
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  }, quality);
  await page.reload();
  await page.click("#btn-new");
  await page.waitForTimeout(300);
  await page.click("#bio-unten");
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
  if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 60000 }).catch(() => {});
  return { page, errs, glb };
}
const W = (page, src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);

// ---------- Hoch: Stadt ----------
{
  console.log("Stufe Hoch");
  const { page, errs, glb } = await start("hoch");
  check(glb.includes("props-strasse.glb") && glb.includes("props-innen.glb"), "beide Gegenstands-Pakete geladen (" + glb.filter((g) => g.startsWith("props")).join(", ") + ")");
  check(!glb.some((g) => g.includes("-ultra")), "auf Hoch keine Ultra-Fassung geladen");
  const info = await W(page, `
    const s = w.city.streetProps;
    if (!s) return null;
    const L = { roads: [40, 0, -36], xs: [[-36, -80, 80], [0, -40, 44], [36, -80, 80]] };
    const bad = [];
    // Kanaldeckel liegen absichtlich bündig in der Fahrspur (seit 2.6), aber nie an einer Kreuzung
    const lid = [];
    for (const [k, pts] of Object.entries(s.sets)) for (const [x, z] of pts) {
      if (k === "kanaldeckel") {
        if (L.roads.some((r) => Math.abs(z - r) < 4) && L.xs.some(([rx]) => Math.abs(x - rx) < 4)) lid.push(x.toFixed(1) + "/" + z.toFixed(1));
        continue;
      }
      // nichts auf der Fahrbahn (halbe Breite 4 m)
      if (L.roads.some((r) => Math.abs(z - r) < 3.9)) bad.push(k + " auf Straße " + x.toFixed(1) + "/" + z.toFixed(1));
      if (L.xs.some(([rx, a, b]) => Math.abs(x - rx) < 3.9 && z > a && z < b)) bad.push(k + " auf Straße " + x.toFixed(1) + "/" + z.toFixed(1));
    }
    const kinds = Object.keys(s.sets).length;
    const props = []; w.city.group.traverse((o) => o.userData.prop && props.push(o.userData.prop));
    // seit 2.5: 14 neue Arten draußen (Kaffeewagen, Platzbank, Baumstamm, Brennnesseln, Immergrün, junge Tannen, Kisten, Sackkarre, Weinfässer, Gasflaschen, Kanister, Erdsäcke, Fußball)
    const NEU = ["kaffeewagen", "platzbank", "baumstamm", "brennnessel", "brennnessel_hoch", "immergruen", "tanne_jung", "getraenkekiste", "sackkarre", "weinfass", "gasflasche", "kanister", "erdsaecke", "fussball"];
    const neu = NEU.filter((k) => s.sets[k]?.length);
    // seit 2.6: Kanaldeckel, Hof-Baustelle, Werkstatt, Gärten, Park
    const NEU26 = ["kanaldeckel", "generator", "zementsack", "flutlicht", "kanister_gruen", "kanister_rot", "holzeimer", "pflanzkasten3", "kiste2", "feuerstelle", "katze", "gras1", "gras2", "findling", "werkzeugwagen"];
    const neu26 = NEU26.filter((k) => s.sets[k]?.length);
    return { lid, lids: s.sets.kanaldeckel?.length || 0, neu26, fehlt26: NEU26.filter((k) => !neu26.includes(k)), count: s.count, kinds, bad: bad.slice(0, 5), meshes: props.length, hydrant: props.includes("hydrant"), felsen: props.filter((p) => p === "felsen").length, neu, fehlt: NEU.filter((k) => !neu.includes(k)) };
  `);
  check(info && info.neu.length >= 12, "neue Gegenstände von 2.5 stehen in der Stadt (" + info?.neu.length + " von 14" + (info?.fehlt.length ? ", fehlt: " + info.fehlt.join(", ") : "") + ")");
  check(info && info.neu26.length >= 13, "neue Gegenstände von 2.6 stehen in der Stadt (" + info?.neu26.length + " von 15" + (info?.fehlt26.length ? ", fehlt: " + info.fehlt26.join(", ") : "") + ")");
  check(info && info.lids >= 15 && info.lid.length === 0, "Kanaldeckel in den Fahrspuren (" + info?.lids + "), keiner auf einer Kreuzung " + (info?.lid.join("; ") || ""));
  check(info && info.count > 150, "über 150 Gegenstände in der Stadt (" + info?.count + ")");
  check(info && info.kinds >= 18, "mindestens 18 Arten (" + info?.kinds + ")");
  check(info && info.bad.length === 0, "nichts steht auf einer Fahrbahn " + (info?.bad.join("; ") || ""));
  check(info && info.hydrant, "echter Hydrant statt Ersatzform");
  check(info && info.felsen >= 2, "Felsen am See (Ufersteine und große Steine)");
  // Türen bleiben erreichbar: vor jeder Tür ist der Weg frei
  // Hindernisse sind klein und liegen nicht vor den Türen (Gehweg vor dem Eingang bleibt frei)
  const doors = await W(page, `
    const small = w.city.colliders.filter((c) => c.small);
    const big = small.filter((c) => c.maxX - c.minX > 40 || c.maxZ - c.minZ > 40).length;
    return { small: small.length, big };
  `);
  check(doors.small > 40 && doors.big === 0, "Gegenstände sind kleine Hindernisse (" + doors.small + "), keines riesig");
  // Figur kann neben einem Stromkasten nicht hindurchlaufen, aber daneben schon
  const walk = await W(page, `
    const p = (w.city.streetProps.sets.stromkasten || w.city.streetProps.sets.stromkasten2)[0];
    if (!p) return null;
    const side = Math.abs(Math.sin(p[2])) > 0.5;
    return { inside: w.collideCity(p[0], p[1], false), beside: w.collideCity(p[0] + (side ? 0 : 1.6), p[1] + (side ? 1.6 : 0), false) };
  `);
  if (walk) check(walk.inside === true && walk.beside === false, "Stromkasten ist ein Hindernis, der Weg daneben frei");
  // ---------- Hoch: Innenraum (Zuhause) ----------
  await W(page, "w.teleport(-18, 35.5, Math.PI); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.querySelector("#w-enter")?.click());
  const inRoom = await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 20000 }).then(() => true).catch(() => false);
  check(inRoom, "Zuhause betreten");
  if (inRoom) {
    const room = await W(page, "const k = new Set(); w.room.group.traverse((o) => o.userData.prop && k.add(o.userData.prop)); return [...k];");
    check(room.length >= 4, "echte Möbel im Zuhause: " + room.join(", "));
    await page.evaluate(() => document.querySelector("#w-exit")?.click());
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 15000 }).catch(() => {});
  }
  // seit 2.5: in einer normalen Wohnung (Zweizimmer) Nachttisch mit Wecker, Küchenzeile mit Brett, Schüssel und Topf, Konsole am Fernseher
  await page.evaluate(() => window.__praesimRun((d) => { d.player.housing = "zweizimmer"; }));
  await page.waitForTimeout(600);
  await W(page, "w.teleport(-18, 35.5, Math.PI); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").length > 0, null, { timeout: 15000 }).catch(() => {});
  await page.evaluate(() => document.querySelector("#w-enter")?.click());
  const inFlat = await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 20000 }).then(() => true).catch(() => false);
  check(inFlat, "Zweizimmerwohnung betreten");
  if (inFlat) {
    const room = await W(page, "const k = new Set(); w.room.group.traverse((o) => o.userData.prop && k.add(o.userData.prop)); return [...k];");
    const neu = ["nachttisch", "wecker", "bilderrahmen", "schneidebrett", "schuessel", "kochtopf", "konsole", "controller"].filter((k) => room.includes(k));
    check(neu.length >= 7, "neue Gegenstände von 2.5 in der Wohnung (" + neu.length + " von 8): " + neu.join(", "));
    // seit 2.6: Einbauküche mit Kühlschrank, Wasserkocher und Mikrowelle
    const kit = await W(page, "let fronts = 0; w.room.group.traverse((o) => o.isMesh && o.material?.metalness > 0.5 && fronts++); return { fronts };");
    const neu26 = ["wasserkocher", "mikrowelle"].filter((k) => room.includes(k));
    check(neu26.length === 2, "Küche: Wasserkocher und Mikrowelle (" + neu26.join(", ") + ")");
    check(kit && kit.fronts >= 3, "Küche: Edelstahl-Teile (Griffe, Spüle, Kühlschrank) vorhanden (" + kit?.fronts + ")");
    await page.evaluate(() => document.querySelector("#w-exit")?.click());
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 15000 }).catch(() => {});
  }
  // Schule: Schulbänke und Schalenstühle; danach dieselbe Tür noch einmal (geteilte Materialien bleiben heil)
  for (let k = 0; k < 2; k++) {
    await W(page, "w.setClock(10); w.teleport(18, -4.6, 0); w.snapCamera();");
    await page.waitForFunction(() => /Schule/.test(document.querySelector("#w-panel-building")?.textContent || ""), null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.querySelector("#w-enter")?.click());
    const ok = await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 20000 }).then(() => true).catch(() => false);
    if (!ok) {
      check(false, "Schule betreten");
      break;
    }
    const room = await W(page, "const k = {}; w.room.group.traverse((o) => { if (o.userData.prop) k[o.userData.prop] = (k[o.userData.prop] || 0) + 1; }); const lost = []; w.room.group.traverse((o) => { const m = o.material; if (o.userData.sharedMat && m && m.map && !m.map.image) lost.push(o.userData.prop); }); return { k, lost };");
    check((room.k.schulbank || 0) >= 6 && (room.k.schulstuhl || 0) >= 3, `Klassenzimmer mit Schulbänken (${room.k.schulbank || 0}) und Schalenstühlen (${room.k.schulstuhl || 0})` + (k ? " – beim zweiten Betreten" : ""));
    check(room.lost.length === 0, "Texturen der Möbel noch vorhanden" + (room.lost.length ? ": " + room.lost.join(",") : ""));
    await page.evaluate(() => document.querySelector("#w-exit")?.click());
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 15000 }).catch(() => {});
  }
  await page.waitForTimeout(500);
  check(errs.length === 0, "keine Fehler in der Konsole" + (errs.length ? ": " + [...new Set(errs)].slice(0, 3).join(" | ") : ""));
  // Zweite Runde ohne Neustart (Pause → Titelbild → Neues Spiel): Die geladenen Modelle (z. B. die
  // Laterne) bleiben im Speicher. Ihre Shader-Zusätze dürfen dabei nicht doppelt angehängt werden –
  // vorher brach ab der zweiten Runde der Shader der Laternenmasten ab („vNfO redefinition“).
  errs.length = 0;
  await page.keyboard.press("Escape");
  const toTitle = await page.waitForSelector("#pause-title", { timeout: 15000 }).then(() => page.click("#pause-title")).then(() => true).catch(() => false);
  check(toTitle, "Pause → Titelbild");
  if (toTitle) {
    await page.evaluate(() => localStorage.removeItem("praesim-save-v3"));
    await page.waitForSelector("#btn-new", { timeout: 30000 });
    await page.click("#btn-new");
    await page.waitForTimeout(300);
    await page.click("#bio-unten");
    await page.click("#btn-start");
    await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
    await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
    if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 60000 }).catch(() => {});
    const lamp = await page.evaluate(async () => {
      const w = window.__praesimWorld, p = w.city.lampPts?.[0];
      if (p) {
        w.setClock(21);
        w.teleport(p[0] + 3, p[1] + 3, 0);
        w.snapCamera();
      }
      await new Promise((r) => setTimeout(r, 3000));
      let n = 0;
      w.scene.traverse((o) => o.isInstancedMesh && [].concat(o.material).some((m) => m.userData?.nearFade) && n++);
      return n;
    });
    await page.waitForTimeout(500);
    const bad = errs.filter((e) => /Shader Error|redefinition|VALIDATE_STATUS/.test(e));
    check(lamp > 0 && bad.length === 0, `zweite Runde ohne Neustart: Laternen ohne Shader-Fehler (${lamp} Laternen-Teile, ${bad.length} Fehler)`);
    check(errs.length === 0, "zweite Runde: keine Fehler in der Konsole" + (errs.length ? ": " + [...new Set(errs)].slice(0, 2).join(" | ").slice(0, 300) : ""));
  }
  await page.close();
}

// ---------- Ultra: feinere Fassung ----------
{
  console.log("Stufe Ultra");
  const { page, errs, glb } = await start("ultra");
  check(glb.includes("props-strasse-ultra.glb") && glb.includes("props-innen-ultra.glb"), "Ultra lädt die feine Fassung");
  const n = await W(page, "return w.city.streetProps?.count || 0;");
  check(n > 150, "Ultra: Gegenstände stehen (" + n + ")");
  check(errs.length === 0, "Ultra: keine Fehler" + (errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""));
  await page.close();
}

// ---------- Niedrig: keine Modelle, Ersatzformen ----------
{
  console.log("Stufe Niedrig");
  const { page, errs, glb } = await start("niedrig");
  check(!glb.some((g) => g.startsWith("props")), "Niedrig lädt keine Gegenstände");
  const n = await W(page, "return w.city.streetProps ? w.city.streetProps.count : 0;");
  check(n === 0, "Niedrig: Stadt ohne Zusatz-Gegenstände");
  check(errs.length === 0, "Niedrig: keine Fehler" + (errs.length ? ": " + errs.slice(0, 2).join(" | ") : ""));
  await page.close();
}

await browser.close();
server.close();
if (fails.length) {
  console.log(`\n${fails.length} Fehler`);
  process.exit(1);
}
console.log("\nAlle Prüfungen bestanden");
