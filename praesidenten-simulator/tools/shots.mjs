// Grafik-Prüfung: Screenshots fester Ansichten bei Tag und Nacht + Render-Statistik
// Aufruf: OUT=<ordner> QUALITY=hoch|mittel|niedrig PHONE=1 node tools/shots.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = process.env.OUT || "/tmp/shots";
const Q = process.env.QUALITY || "hoch";
const PHONE = !!process.env.PHONE;
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage(PHONE ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => m.type() === "error" && !/fonts|ERR_|net::|Failed to load/.test(m.text()) && errs.push(m.text()));
await page.goto(process.env.BASE ? process.env.BASE + "index.html" : "file://" + path.join(root, "dist/pwa/index.html"));
await page.evaluate((q) => {
  localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
  localStorage.setItem("praesim-test", "true");
  sessionStorage.setItem("praesim-intro", "1");
}, Q);
await page.reload();
// Der Startbildschirm zeichnet eine 3D-Szene; auf langsamen Rechnern (Software-Grafik) dauert ein Klick
// dort über 30 Sekunden, darum großzügige Wartezeiten
const slow = { timeout: 180000 };
await page.click("#btn-new", slow);
await page.waitForTimeout(300);
// erwachsene Figur (Standard ist seit 1.5 der Start bei 0 Jahren)
if (!process.env.BABY) await page.click("#bio-unten", slow);
await page.click("#btn-start", slow);
await page.waitForSelector("#loading", { state: "detached", timeout: 240000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 240000 }).catch((e) => {
  // Welt lädt nicht: Fehler aus der Seite zeigen, statt nur „Timeout“
  console.error("Welt lädt nicht:", errs.join(" | ") || "(keine Fehlermeldung)");
  throw e;
});
if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 180000 });
// HUD ausblenden, damit man die Grafik sieht
if (!process.env.HUD) await page.addStyleTag({ content: ".hud, .w-panel, .w-tr, .w-joy, .w-thumbs, .toasts, .hud-dock, .w-help, #admin-fab, .tut, .chapter, [class^='hud'] { display: none !important; }" });
await page.evaluate((w) => window.__praesimRun((d) => { d.player.money = 500000; d.player.rank = 9; d.nation.praesidentId = "p"; d.player.garage = [{ id: "c1", model: "staat", color: "#07080a", km: 0, value: 0, bought: 1 }]; d.player.carActive = "c1"; d.weather = { type: w, day: d.day, admin: true, until: d.day + 5 }; }), process.env.WEATHER || "klar");
await page.waitForSelector("#promo-ok", { timeout: 6000 }).then(() => page.click("#promo-ok")).catch(() => {});
await page.waitForTimeout(600);
for (const sel of ["#promo-ok", "#pending-ok", "#alert-ok"]) if (await page.locator(sel).count()) await page.click(sel).catch(() => {});
await page.addStyleTag({ content: ".chapter-banner, .banner-chapter { display: none !important; }" });
const W = (src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);
// DOG=1: Hund als Haustier (folgt der Figur), für die Ansicht mit dogCam
if (process.env.DOG) {
  await page.evaluate(() => window.__praesimRun((d) => { d.player.pet = { kind: "hund", name: "Bello", bond: 40, satt: 80, since: d.day }; }));
  await page.waitForTimeout(600);
}
// feste Auflösung (Software-Renderer ist langsam, die dynamische Auflösung würde sonst herunterregeln)
await W("w.fixedRes = true; w.renderer.setPixelRatio(w.prBase); w.resize();");
// Vergleich für Belege: NOENV=1 schaltet die Umgebungs-Map (PMREM) ab, NOSHADOW=1 die Schatten
if (process.env.NOENV) await W("w.envGen = null; w.scene.environment = null; w.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) if (m.envMap) { m.envMap = null; m.needsUpdate = true; } });");
if (process.env.NOSHADOW) await W("w.renderer.shadowMap.enabled = false; w.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) m.needsUpdate = true; });");
// HOUSING=zweizimmer|altbau|…: Zuhause als dieser Wohnungstyp (für die Ansicht „haus“)
if (process.env.HOUSING) await W("w.setHome(a);", process.env.HOUSING);
// AODEBUG=1: nur den entrauschten AO-Puffer zeigen (zum Einstellen)
if (process.env.AODEBUG) await W("if (w.post && w.post.ao) w.post.ao.output = 5;");
const VIEWS0 = [
  { n: "strasse", x: 12, z: -3, ry: 0.55, yaw: Math.PI + 0.55, pitch: 0.22, dist: 9 },
  { n: "rathaus", x: 18, z: -1.5, ry: 0, yaw: Math.PI, pitch: 0.18, dist: 11 },
  { n: "ueberblick", x: 0, z: 10, ry: 0, yaw: Math.PI * 0.75, pitch: 0.75, dist: 20 },
  { n: "see", x: 4, z: 46, ry: 0, yaw: Math.PI + 0.3, pitch: 0.35, dist: 9 },
  { n: "auto", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6 },
  // Nahaufnahme der Staatskarosse schräg von vorn (Kamera relativ zum Wagen)
  { n: "wagen", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6, carCam: [0.75, 7.2, 1.7] },
  // Nahaufnahmen: Rad/Felge und Blick durchs Seitenfenster in den Innenraum
  { n: "felge", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6, carCam: [1.15, 3.0, 0.55] },
  { n: "innenraum", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6, carCam: [Math.PI / 2 + 0.25, 2.6, 1.85] },
  { n: "wagenfront", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6, carCam: [0.25, 6.5, 1.3] },
  { n: "wagenheck", x: -10.5, z: 33.5, ry: 2.6, yaw: 2.6 + Math.PI, pitch: 0.3, dist: 6, carCam: [Math.PI - 0.5, 7, 1.5] },
  // auf dem Gehweg (nicht auf der Fahrbahn, sonst hält dort der Verkehr)
  // Figur, Gesicht, Hand: Kamera nördlich der Figur (seit 2.4 steht 1 m südlich ein Haus, die Kamera rückte sonst bis an den Kopf)
  { n: "figur", x: -46, z: 34.6, ry: Math.PI * 0.15, yaw: Math.PI * 0.15, pitch: 0.12, dist: 2.6 },
  { n: "gesicht", x: -46, z: 34.6, ry: 0, yaw: 0, pitch: 0.05, dist: 2, cam: { pos: [-45.75, 1.72, 35.48], at: [-46, 1.62, 34.6] } },
  { n: "laden", x: 58, z: 0.5, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 10 },
  // Nahaufnahme der rechten Hand der Spielfigur (Kamera relativ zur Figur)
  { n: "hand", x: -46, z: 34.6, ry: Math.PI * 0.15, yaw: Math.PI * 0.15, pitch: 0.12, dist: 2.6, playerCam: [0.9, 0.75, 1.0, 0.85] },
  // Seeufer in Augenhöhe (Wasser, Schilf, Enten)
  { n: "ufer", x: 4, z: 46, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [7, 1.7, 48.5], at: [-1, 0.2, 60] } },
  // Wohnhaus (Satteldach, Balkone) und Gasthaus schräg von vorn
  { n: "haus", x: -18, z: 37, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [-8, 7, 45], at: [-18, 7, 29] } },
  { n: "kneipe", x: 58, z: -4, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [65, 3.2, 0], at: [58, 4, -11] } },
  // Linienbus von der Türseite
  { n: "bus", x: 0, z: 20, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, busCam: [-Math.PI / 2 + 0.55, 11, 2.4] },
  // Bushaltestelle Jobcenter (Wartehäuschen, Automaten)
  { n: "haltestelle", x: -29.6, z: 3.2, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [-25.5, 2.2, 2.4], at: [-30.2, 1.4, 5.6] } },
  // Kiosk am Park mit Dachschild und Verkaufsfenster
  { n: "kiosk", x: 22, z: 44, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [25.5, 2.6, 43.2], at: [21.5, 2.6, 48.5] } },
  // Discounter mit Werbetafel am Mast
  { n: "discounter", x: 58, z: 2, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [60, 4.2, -6], at: [62, 4.6, 5] } },
  // moderne Glasbauten
  { n: "jobcenter", x: -18, z: 3, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [-8, 3.2, -1], at: [-18, 4.5, 11] } },
  { n: "autohaus", x: 58, z: 49, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [68, 3.2, 45], at: [58, 3.5, 57] } },
  // Bank und Zeitungsredaktion (Schaufenster)
  { n: "sparkasse", x: -18, z: -3, ry: 0, yaw: Math.PI, pitch: 0.2, dist: 6, cam: { pos: [-12, 2.6, 1.5], at: [-18, 2.4, -6] } },
  { n: "presse", x: -58, z: 37, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [-52, 2.6, 40.5], at: [-58, 2.4, 34] } },
  // Regierungsviertel (Kamera direkt gesetzt)
  { n: "bundestag", x: 0, z: -44, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [6, 4.5, -30], at: [0, 5, -49] } },
  { n: "praesidialamt", x: 58, z: -44, ry: Math.PI, yaw: 0, pitch: 0.2, dist: 6, cam: { pos: [64, 3.5, -34], at: [58, 4, -51] } },
];
// VIEWS=<datei.json>: eigene Ansichten statt der festen Liste (gleicher Aufbau)
const views = process.env.VIEWS ? JSON.parse(fs.readFileSync(process.env.VIEWS, "utf8")) : VIEWS0;
// DUMP=<js>: Ausdruck in der Welt auswerten und ausgeben (z. B. Positionen prüfen)
if (process.env.DUMP) console.log(JSON.stringify(await W(process.env.DUMP)));
const stats = [];
const HOURS = (process.env.HOURS || "13,21.5").split(",").map(Number);
for (const hour of HOURS) {
  for (const v of views) {
    if (ONLY.length && !ONLY.includes(v.n)) continue;
    await W("w.setClock(a.h); w.teleport(a.x, a.z, a.ry); w.yaw = a.yaw; w.pitch = a.pitch; w.dist = a.dist; w.camDist = a.dist; w.snapCamera(); w.manualCam = 99; w.debugCam = a.cam || null;", { ...v, h: hour });
    if (v.playerCam) await W("const p = w.player; const [an, ds, h, ay] = a.playerCam; const r = p.rotation.y + an; w.debugCam = { pos: [p.position.x + Math.sin(r) * ds, h, p.position.z + Math.cos(r) * ds], at: [p.position.x + Math.sin(p.rotation.y + Math.PI / 2) * -0.2, ay, p.position.z + Math.cos(p.rotation.y + Math.PI / 2) * -0.2] };", v);
    // propCam: [Gegenstand, Nummer, Abstand, Höhe, Winkel, absolut]: Kamera vor einem echten Gegenstand (streetprops.js);
    // absolut = true: Winkel in Weltrichtung (0 = von +z), sonst relativ zur Drehung des Gegenstands
    if (v.propCam) await W("const [k, i, ds, h, an = 0, abs = false] = a.propCam; const p = (w.city.streetProps?.sets[k] || [])[i]; if (p) { const r = (abs ? 0 : p[2] || 0) + an; w.debugCam = { pos: [p[0] + Math.sin(r) * ds, (p[4] || 0) + h, p[1] + Math.cos(r) * ds], at: [p[0], (p[4] || 0) + 0.45, p[1]] }; }", v);
    // js: beliebiger Ausdruck in der Welt vor dem Foto (z. B. den Bus festhalten), a = Ansicht
    if (v.js) await W(v.js, v);
    // busCam: Kamera seitlich am ersten Linienbus (rechte Seite mit Türen = −x des Busses)
    if (v.busCam) await W("const b = w.traffic.buses[0].mesh; b.updateMatrixWorld(); const [an, ds, h] = a.busCam; const r = b.rotation.y + an; w.debugCam = { pos: [b.position.x + Math.sin(r) * ds, h, b.position.z + Math.cos(r) * ds], at: [b.position.x, 1.5, b.position.z] };", v);
    // dogCam: [Winkel, Abstand, Höhe]: Kamera am Hund (DOG=1), erst nachdem er der Figur gefolgt ist
    if (v.dogCam) {
      await page.waitForTimeout(2500);
      await W("const d = w.dog && w.dog.mesh; if (d) { const [an, ds, h] = a.dogCam; const r = d.rotation.y + an; w.debugCam = { pos: [d.position.x + Math.sin(r) * ds, h, d.position.z + Math.cos(r) * ds], at: [d.position.x, 0.32, d.position.z] }; }", v);
    }
    if (v.carCam) await W("const c = w.car && w.car.mesh; if (c) { const [an, ds, h] = a.carCam; const r = c.rotation.y + an; w.debugCam = { pos: [c.position.x + Math.sin(r) * ds, h, c.position.z + Math.cos(r) * ds], at: [c.position.x, 0.75, c.position.z] }; }", v);
    // WEATHER: Straßen gleich so nass (oder trocken) wie nach längerem Regen, statt erst nach und nach
    if (process.env.WEATHER) await W("if (w.city) w.city.wet = w.city.wetTarget || 0;");
    // warten, bis mindestens zwei Bilder mit der neuen Uhrzeit gerendert sind
    await W("w._shotT = w.time;");
    await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(600);
    // das Spiel kann die Uhr aus dem Spielstand zurücksetzen: vor dem Foto prüfen und notfalls erneut stellen
    for (let k = 0; k < 3 && !(await W("return Math.abs(w.hours - a) < 0.3;", hour)); k++) {
      await W("w.setClock(a); w._shotT = w.time;", hour);
      await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(500);
    }
    const s = await W("const i = w.frameInfo || w.renderer.info.render; return { calls: i.calls, tris: i.triangles };");
    stats.push({ view: v.n, hour, ...s });
    await page.screenshot({ path: path.join(OUT, `${PHONE ? "phone-" : ""}${Q}-${v.n}-${process.env.HOURS ? "h" + hour : hour < 18 ? "tag" : "nacht"}${process.env.WEATHER ? "-" + process.env.WEATHER : ""}.png`) });
  }
}
// GEBAEUDE=1: jedes Gebäude schräg von vorn (Fassade, Schild, Schaufenster), je Uhrzeit
if (process.env.GEBAEUDE) {
  const LAY0 = await import("../src/world/layout.js");
  for (const hour of HOURS)
    for (const b of LAY0.BUILDINGS) {
      if (b.spot) continue;
      // GEBAEUDE=jobcenter,markt: nur diese; FRONTAL=1: gerade von vorn und näher (falls etwas im Bild steht)
      if (process.env.GEBAEUDE !== "1" && !process.env.GEBAEUDE.split(",").includes(b.id)) continue;
      const f = b.face || 1, dist = process.env.FRONTAL ? 6.5 : Math.max(9, b.w * 0.9);
      const cam = { pos: [b.x + (process.env.FRONTAL ? 0 : b.w * 0.35), Math.min(b.h * 0.45, 6) + (process.env.FRONTAL ? 0.4 : 1.2), b.z + f * (b.d / 2 + dist)], at: [b.x, Math.min(b.h * 0.45, 5), b.z + f * (b.d / 2)] };
      await W("w.setClock(a.h); w.teleport(a.x, a.z, 0); w.manualCam = 99; w.debugCam = a.cam;", { h: hour, x: b.x + b.w * 0.6, z: b.z + f * (b.d / 2 + 3), cam });
      await W("w._shotT = w.time;");
      await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(500);
      for (let k = 0; k < 3 && !(await W("return Math.abs(w.hours - a) < 0.3;", hour)); k++) {
        await W("w.setClock(a); w._shotT = w.time;", hour);
        await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 120000 }).catch(() => {});
        await page.waitForTimeout(500);
      }
      await page.screenshot({ path: path.join(OUT, `${PHONE ? "phone-" : ""}${Q}-bau-${b.id}-${hour < 18 ? "tag" : "nacht"}.png`) });
    }
}
// ROOMS=home,rathaus,…: Innenräume (über die Tür betreten, Kamera wie im Spiel)
const LAY = await import("../src/world/layout.js");
// HOUSING=altbau: andere Wohnung für Fotos von ROOMS=home
// RENO=1: Eigenheim fertig renoviert und voll eingerichtet (für HOUSING=eigenheim)
if (process.env.RENO) await page.evaluate(() => window.__praesimRun((d) => { d.player.reno = { strom: 100, heizung: 100, waende: 100, boden: 100, material: {}, workers: [], moebel: ["bett", "kueche", "sofa", "tv", "tisch", "schreibtisch"], farbe: "salbei", started: 1, diy: 0 }; }));
// PATCH=<js>: Spielstand vor den Fotos ändern (d = Spielstand), z. B. PATCH='d.player.alter = 15; d.day = 12'
if (process.env.PATCH) await page.evaluate((src) => window.__praesimRun(new Function("d", src)), process.env.PATCH);
if (process.env.HOUSING) {
  await page.evaluate((h) => window.__praesimRun((d) => { d.player.housing = h; }), process.env.HOUSING);
  await page.waitForTimeout(600);
}
for (const id of (process.env.ROOMS || "").split(",").filter(Boolean)) {
  const b = LAY.byId[id];
  if (!b) continue;
  const d0 = LAY.door(b);
  const dp = id === "home" ? [-18, 35.5] : [d0.x, d0.z + (b.face || 0) * 0.4];
  for (const hour of HOURS) {
    await W("w.debugCam = null; w.manualCam = 0; w.setClock(a.h); w.teleport(a.x, a.z, Math.PI); w.snapCamera();", { x: dp[0], z: dp[1], h: hour });
    // warten, bis das Panel dieses Gebäude zeigt (sonst gilt noch das vorige)
    await page.waitForFunction((n) => (document.querySelector("#w-panel-building")?.textContent || "").includes(n), b.name, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.querySelector("#w-enter")?.click());
    const ok = await page.waitForFunction(() => window.__praesimWorld.mode === "interior", null, { timeout: 15000 }).then(() => true).catch(() => false);
    if (!ok) { console.log("Raum nicht betreten:", id); continue; }
    await W("w.pitch = 0.55; w.dist = 5.5; w.camDist = 5.5; w.snapCamera();");
    // ROOMCAM={"kneipe":[[x,y,z],[x,y,z]]}: feste Kamera im Raum (Raum-Koordinaten), für Nahaufnahmen
    const rc = JSON.parse(process.env.ROOMCAM || "{}")[id];
    // Werte dürfen auch Formeln mit der Raumbreite w und -tiefe d sein, z. B. "-w/2+4"
    if (rc) await W("const g = w.room.group; g.updateMatrixWorld(); const f = (q) => (typeof q === 'string' ? new Function('w', 'd', 'return ' + q)(w.room.w, w.room.d) : q); const v = (p) => g.localToWorld(w.camera.position.clone().set(f(p[0]), f(p[1]), f(p[2]))); const a0 = v(a[0]), a1 = v(a[1]); w.debugCam = { pos: [a0.x, a0.y, a0.z], at: [a1.x, a1.y, a1.z] };", rc);
    await W("w._shotT = w.time;");
    await page.waitForFunction(() => window.__praesimWorld.time > window.__praesimWorld._shotT + 0.1, null, { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, `${PHONE ? "phone-" : ""}${Q}-raum-${id}-${hour < 18 ? "tag" : "nacht"}.png`) });
    await W("w.debugCam = null;");
    await page.evaluate(() => document.querySelector("#w-exit")?.click());
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 15000 }).catch(() => {});
  }
}
console.log(JSON.stringify(stats));
if (errs.length) console.log("FEHLER:", [...new Set(errs)].join(" | "));
await browser.close();
