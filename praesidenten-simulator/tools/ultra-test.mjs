// Browser-Test für ein echtes Ultra-Paket (*.prsultra): über die Einstellungen
// einlesen (wie auf dem Handy), Spiel neu starten, Figuren bzw. Gegenstände in
// Kameranähe bekommen ihre Originalbilder, keine Fehler in der Konsole, Paket
// wieder entfernen. Macht dabei Vergleichsfotos ohne / mit Paket.
//
//   node tools/ultra-test.mjs <paket.prsultra> [<paket2.prsultra> …] [fotoordner]
// Mehrere Pakete: alle nacheinander einlesen, dann zusammen prüfen.
// Spieleentwickler: Niyadim
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, "dist/pwa");
const ARGS = process.argv.slice(2);
const PACKS = ARGS.filter((a) => a.endsWith(".prsultra"));
const SHOTS = ARGS.find((a) => !a.endsWith(".prsultra")) || "";
if (!PACKS.length || PACKS.some((f) => !fs.existsSync(f))) {
  console.log("Aufruf: node tools/ultra-test.mjs <paket.prsultra> [<paket2.prsultra> …] [fotoordner]");
  process.exit(1);
}
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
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
const W = (page, src, a) => page.evaluate(([s, a]) => new Function("w", "a", s)(window.__praesimWorld, a), [src, a]);

// Paket-Kennung aus dem Inhaltsverzeichnis
function readIndex(file) {
  const fd = fs.openSync(file, "r");
  const head = Buffer.alloc(12);
  fs.readSync(fd, head, 0, 12, 0);
  const ilen = head.readUInt32LE(8);
  const ibuf = Buffer.alloc(ilen);
  fs.readSync(fd, ibuf, 0, ilen, 12);
  fs.closeSync(fd);
  return { ...JSON.parse(ibuf.toString("utf8")), base: 12 + ilen };
}
const IDXS = PACKS.map(readIndex);
let people = 0, PROPS = false, SKIES = null, TEX = false;
IDXS.forEach((IDX, i) => {
  const n = Object.keys(IDX.files).filter((p) => /^people\/[^/]+\.json$/.test(p)).length;
  const pr = !!IDX.files["props/index.json"];
  const tx = !!IDX.files["tex/asphalt_c.ktx2"];
  people += n;
  PROPS ||= pr;
  TEX ||= tx;
  // Himmel-Liste direkt aus der Paketdatei (zum Abgleich, was das Spiel wählt)
  // seit 2.7 auch geteilte Himmel-Pakete: sky/skies.json, sky/skies-2.json … (das Spiel legt sie zusammen)
  const lists = Object.keys(IDX.files).filter((p) => /^sky\/skies(-[a-z0-9]+)?\.json$/.test(p));
  let here = 0;
  for (const p of lists) {
    const sk = IDX.files[p];
    const fd = fs.openSync(PACKS[i], "r");
    const b = Buffer.alloc(sk[1]);
    fs.readSync(fd, b, 0, sk[1], IDX.base + sk[0]);
    fs.closeSync(fd);
    const add = JSON.parse(b.toString("utf8")).skies;
    here += add.length;
    SKIES = [...(SKIES || []), ...add.filter((e) => !(SKIES || []).some((o) => o.id === e.id))];
  }
  console.log(`Paket ${IDX.id} · ${Object.keys(IDX.files).length} Dateien · ${n} Figuren${pr ? " · Gegenstände" : ""}${here ? ` · ${here} Himmel` : ""}${tx ? " · Oberflächen" : ""} · ${(fs.statSync(PACKS[i]).size / 1e6).toFixed(0)} MB`);
});

function watch(page) {
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/fonts|ERR_|net::|Failed to load/.test(m.text()) && errs.push(m.text()));
  return errs;
}
async function settings(page, q) {
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  }, q);
  await page.reload();
}
async function play(page) {
  await page.click("#btn-new");
  await page.waitForTimeout(300);
  await page.click("#bio-unten");
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 120000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.5, null, { timeout: 120000 });
  if (await page.locator("#tut-skip").count()) await page.click("#tut-skip", { timeout: 60000 }).catch(() => {});
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await page.evaluate((s) => document.querySelector(s)?.click(), s);
}
// Nahaufnahme der Spielfigur (Gesicht und Oberkörper) am Seeufer, Mittag
const a_all = (have, want) => want.every((n) => have.includes(n));
async function face(page, name) {
  await W(page, "w.setClock(12.5); w.teleport(-46, 34.6, Math.PI); w.yaw = Math.PI; w.pitch = 0.05; w.dist = 2; w.camDist = 2; w.snapCamera(); w.manualCam = 99; w.debugCam = { pos: [-45.55, 1.66, 33.55], at: [-46, 1.5, 34.6] };");
  await page.waitForTimeout(5000);
  if (SHOTS && name) await page.screenshot({ path: path.join(SHOTS, name + ".png") });
}

// Himmelsfotos: von 7 m Höhe über den See, mittags nach Süden (Sonne), abends nach Westen, nachts nach oben
const SKY_SHOTS = [
  ["mittag", 12.5, "[4, 7, 38]", "[4, 16, 110]"],
  ["abend", 19.4, "[14, 7, 46]", "[-60, 14, 50]"],
  ["nacht", 23.2, "[4, 7, 38]", "[20, 45, 80]"],
];
async function skyShots(page, suffix) {
  for (const [n, h, pos, at] of SKY_SHOTS) {
    await W(page, `w.setClock(${h}); w.teleport(4, 40, 0); w.snapCamera(); w.manualCam = 99; w.debugCam = { pos: ${pos}, at: ${at} };`);
    await page.waitForTimeout(4000);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `himmel-${n}-${suffix}.png`) });
  }
  await W(page, "w.debugCam = null; w.manualCam = 0; w.setClock(12.5);");
}

// ---------- 1) Ultra ohne Paket ----------
{
  console.log("Ultra ohne Paket");
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  const errs = watch(page);
  await page.goto(base + "index.html");
  await settings(page, "ultra");
  await play(page);
  check(!(await W(page, "return !!w.ultraPeople || !!w.ultraProps")), "ohne Paket kein Ultra-Tausch");
  if (people) await face(page, "gesicht-ohne-paket");
  if (SKIES) await skyShots(page, "ohne-paket");
  if (TEX) {
    const src = await W(page, "return w.photoInfo?.source");
    check(src === "jpg-1024", `ohne Paket: normale Oberflächenfotos (${src})`);
    await surfaceShots(page, "ohne-paket");
  }
  check(errs.length === 0, "keine Fehler in der Konsole" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await page.context().close();
}

// ---------- 2) Paket einlesen, Spiel starten ----------
{
  console.log("Paket einlesen");
  const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
  const errs = watch(page);
  await page.goto(base + "index.html");
  await settings(page, "ultra");
  await page.click("#btn-settings");
  await page.waitForSelector("#ultra-panel", { timeout: 15000 }).catch(() => {});
  check(await page.locator("#ultra-panel").count(), "Einstellungen zeigen „Ultra-Pakete“");
  for (const [i, IDX] of IDXS.entries()) {
    const t0 = Date.now();
    await page.setInputFiles("#ultra-file", PACKS[i]);
    await page.waitForSelector(`#ultra-pack-${IDX.id}`, { timeout: 600000 }).catch(() => {});
    // warten, bis das Einlesen ganz fertig ist (Knopf wieder frei), bevor das nächste kommt
    await page.waitForFunction(() => !document.querySelector("#ultra-import")?.disabled, null, { timeout: 120000 }).catch(() => {});
    const msg = await page.evaluate(() => document.querySelector("#ultra-msg")?.textContent || "");
    check(await page.locator(`#ultra-pack-${IDX.id}`).count(), `Paket eingelesen in ${((Date.now() - t0) / 1000).toFixed(0)} s („${msg}“)`);
  }
  if (IDXS.length > 1) {
    const total = await page.evaluate(() => document.querySelector("#ultra-total")?.textContent || "");
    check(total.startsWith(`${IDXS.length} Pakete`), `alle ${IDXS.length} Pakete gleichzeitig eingelesen („${total}“)`);
  }
  // Neu laden: Paket muss aus dem Speicher wieder da sein
  await page.reload();
  await play(page);
  if (SKIES) await skyPart(page);
  if (TEX) await texPart(page);
  if (PROPS) await propsPart(page);
  if (people) await peoplePart(page);
  check(errs.length === 0, "keine Fehler in der Konsole" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));

  // ---------- 3) Paket wieder entfernen ----------
  console.log("Paket entfernen");
  // ohne Neuladen zurück ins Hauptmenü (wie auf dem Handy): so prüft der Test auch, dass die nächste
  // Runde nach dem Entfernen nicht die Bilder der vorigen weiterbenutzt
  await page.keyboard.press("Escape");
  const toTitle = await page.waitForSelector("#pause-title", { timeout: 15000 }).then(() => page.click("#pause-title")).then(() => true).catch(() => false);
  if (!toTitle) {
    await page.evaluate(() => localStorage.removeItem("praesim-save-v3"));
    await page.reload();
  }
  await page.waitForSelector("#btn-settings", { timeout: 30000 }).catch(() => {});
  for (const IDX of IDXS) {
    if (!(await page.locator(`#ultra-del-${IDX.id}`).count())) await page.click("#btn-settings").catch(() => {});
    await page.waitForSelector(`#ultra-del-${IDX.id}`, { timeout: 15000 }).catch(() => {});
    await page.click(`#ultra-del-${IDX.id}`).catch(() => {});
    await page.click(`#ultra-del-ok-${IDX.id}`).catch(() => {});
    await page.waitForTimeout(3000);
    await page.waitForFunction(() => !document.querySelector("#ultra-import")?.disabled, null, { timeout: 120000 }).catch(() => {});
    await page.waitForSelector("#btn-settings", { timeout: 20000 }).catch(() => {});
    if (!(await page.locator("#ultra-panel").count()) && (await page.locator("#btn-settings").count())) await page.click("#btn-settings").catch(() => {});
    await page.waitForTimeout(800);
    check(!(await page.locator(`#ultra-pack-${IDX.id}`).count()), `Paket „${IDX.id}“ lässt sich wieder entfernen`);
  }
  if (TEX && toTitle) {
    // nächste Runde in derselben Sitzung: wieder die normalen Fotos
    await page.evaluate(() => localStorage.removeItem("praesim-save-v3"));
    await page.keyboard.press("Escape").catch(() => {});
    await play(page).catch(() => {});
    const src = await W(page, "return w.photoInfo?.source").catch(() => "");
    check(src === "jpg-1024", `nach dem Entfernen: nächste Runde ohne Neustart wieder mit normalen Fotos (${src})`);
  }
  check(errs.length === 0, "keine Fehler in der Konsole" + (errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""));
  await page.context().close();
}

await browser.close();
server.close();
console.log(fails.length ? `\n${fails.length} Fehler` : "\nAlle Prüfungen bestanden");
process.exit(fails.length ? 1 : 0);

// ---------- Oberflächen: Wände und Boden aus nächster Nähe ----------
// Kamera 2,6 m vor einer Hauswand (je Fassadenfoto ein Haus) und schräg nach unten auf Gehweg und Straße
async function surfaceShots(page, suffix) {
  const SURF = [
    ["beton", "jobcenter"],
    ["klinker", "sparkasse"],
    ["backstein", "vhs"],
    ["sandstein", "rathaus"],
  ];
  for (const [n, id] of SURF) {
    const ok = await W(page, `
      const c = w.city.colliders.find((q) => q.id === a); if (!c) return false;
      const x = c.maxX, z = (c.minZ + c.maxZ) / 2;
      w.setClock(10.5); w.teleport(x + 3.4, z + 2, 0); w.snapCamera(); w.manualCam = 99;
      w.debugCam = { pos: [x + 2.6, 1.7, z + 1.4], at: [x, 1.5, z - 0.6] };
      return true;`, id);
    if (!ok) continue;
    await page.waitForTimeout(3500);
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `wand-${n}-${suffix}.png`) });
  }
  await W(page, `
    const c = w.city.colliders.find((q) => q.id === "jobcenter"); const x = c.maxX, z = (c.minZ + c.maxZ) / 2;
    w.teleport(x + 6, z + 6, 0); w.snapCamera(); w.manualCam = 99;
    w.debugCam = { pos: [x + 1.2, 1.6, z + 4], at: [x + 4.2, 0, z + 0.5] };`);
  await page.waitForTimeout(3500);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `boden-${suffix}.png`) });
  await W(page, "w.debugCam = null; w.manualCam = 0; w.setClock(12.5);");
}
async function texPart(page) {
  console.log("Oberflächen");
  const info = await W(page, "return { ...w.photoInfo }");
  check(info.source === "ultra-2048", `mit Paket: schärfere Oberflächen aktiv (${info.source}, Grafikkarten-Format ${info.format})`);
  // Alle Wände und Böden mit Fotos haben jetzt gepackte 2048er-Bilder; keins ist ungepackt geblieben
  const st = await W(page, `
    const seen = new Set(); let big = 0, packed = 0, jpg = 0;
    w.scene.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) for (const t of [m.map, m.normalMap, m.roughnessMap]) {
        if (!t || seen.has(t.source)) continue;
        seen.add(t.source);
        const im = t.isCompressedTexture ? t.mipmaps?.[0] : t.image;
        if (t.isCompressedTexture) { packed++; if (im?.width >= 2048) big++; }
        else if (im?.src && im.src.includes("/assets/tex/")) jpg++;
      }
    });
    return { big, packed, jpg };`);
  check(st.big >= 18 && st.packed >= 27, `Wände und Böden mit gepackten Bildern (${st.packed} Bilder, davon ${st.big} mit 2048 Pixeln)`);
  check(st.jpg === 0, `keine normalen Oberflächenfotos mehr in der Stadt (${st.jpg})`);
  await surfaceShots(page, "mit-paket");
}

// ---------- Gegenstände: Hydrant/Café-Tisch in der Nähe scharf, weg wieder klein ----------
async function skyPart(page) {
  console.log("Himmel");
  const ids = () => W(page, "const U = w.sky?.ultra; return U ? { ...U.id } : null;");
  const byId = Object.fromEntries(SKIES.map((e) => [e.id, e]));
  // Das Spiel wählt den Himmel, sobald es den Spieltag kennt (setEffects); Tag, Abend und Nacht
  const got = await page.waitForFunction(() => { const U = window.__praesimWorld?.sky?.ultra; return !!(U && U.id.day && U.id.dusk && U.id.night); }, null, { timeout: 300000 }).then(() => true).catch(() => false);
  let id = await ids();
  check(got, `echte Himmel geladen (Tag ${id?.day}, Abend ${id?.dusk}, Nacht ${id?.night})`);
  check(byId[id?.day]?.kind === "tag" && byId[id?.dusk]?.kind === "abend" && byId[id?.night]?.kind === "nacht", "jeder Platz hat die passende Sorte Himmel");
  const tex = await W(page, "const t = w.sky.ultra.tex.day?.image; return t ? [t.width, t.height] : null;");
  check(tex && tex[0] >= 2048, `Himmelsbild in voller Größe (${tex?.join("×")})`);
  await W(page, "w.setClock(12.5);");
  await page.waitForTimeout(1500);
  check(await W(page, "return w.sky.u.skyDay.value === w.sky.ultra.tex.day && w.sky.u.skyW.value.w > 0.5;"), "der echte Himmel ist mittags zu sehen");
  await skyShots(page, "mit-paket");
  // jeden Tag ein anderer Himmel, Regentage trüb
  const seen = new Set();
  for (let d = 1; d <= 6; d++) {
    await W(page, `w.sky.ultraDay(${d}, "klar");`);
    await page.waitForFunction((d) => window.__praesimWorld.sky.ultraReady === d + "|k", d, { timeout: 120000 }).catch(() => {});
    id = await ids();
    seen.add(id.day);
  }
  check(seen.size === 6, `jeden Spieltag ein anderer Himmel (6 Tage: ${seen.size} verschiedene)`);
  // Vergleichsfotos an einem Tag, dessen Himmel nicht schon im Spiel eingebaut sind (assets/sky: Tag und Abend)
  if (SHOTS) {
    const BUILTIN = ["kloofendal_48d_partly_cloudy_puresky", "qwantani_dusk_2_puresky"];
    for (let d = 8; d <= 40; d++) {
      await W(page, `w.sky.ultraDay(${d}, "klar");`);
      await page.waitForFunction((d) => window.__praesimWorld.sky.ultraReady === d + "|k", d, { timeout: 120000 }).catch(() => {});
      id = await ids();
      if (!BUILTIN.includes(id.day) && !BUILTIN.includes(id.dusk)) break;
    }
    console.log(`  (Fotos an einem anderen Tag: ${id.day}, ${id.dusk}, ${id.night})`);
    await skyShots(page, "mit-paket-anderer-tag");
  }
  await W(page, `w.sky.ultraDay(7, "regen");`);
  await page.waitForFunction(() => window.__praesimWorld.sky.ultraReady === "7|t", null, { timeout: 120000 }).catch(() => {});
  const regenOk = await page.waitForFunction((list) => { const U = window.__praesimWorld.sky.ultra; return list.includes(U.id.day) && list.includes(U.id.dusk); }, SKIES.filter((e) => e.trueb).map((e) => e.id), { timeout: 120000 }).then(() => true).catch(() => false);
  id = await ids();
  check(regenOk, `Regentag: trüber Tag- und Abendhimmel (${id.day}, ${id.dusk})`);
  if (SHOTS) {
    await W(page, `w.setClock(12.5); w.teleport(4, 40, 0); w.snapCamera(); w.manualCam = 99; w.debugCam = { pos: [4, 7, 38], at: [4, 16, 110] };`);
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(SHOTS, "himmel-regentag-mit-paket.png") });
    await W(page, "w.debugCam = null; w.manualCam = 0;");
  }
}
async function propsPart(page) {
  console.log("Gegenstände");
  check(await W(page, "return !!w.ultraProps"), "mit Paket: Ultra-Gegenstände aktiv");
  await page.waitForFunction(() => !!window.__praesimWorld.ultraProps?.index, null, { timeout: 60000 }).catch(() => {});
  // ein echter Gegenstand auf der Straße, der im Paket steckt: Kamera davor
  const target = await W(page, `
    const u = w.ultraProps; let best = null;
    w.scene.traverse((o) => {
      if (best || !o.isInstancedMesh || !o.userData.prop || !u.hasKey(o.userData.prop)) return;
      const a = o.instanceMatrix.array; o.updateMatrixWorld(true);
      const v = o.position.clone().set(a[12], a[13], a[14]).applyMatrix4(o.matrixWorld);
      best = { key: o.userData.prop, x: v.x, y: v.y, z: v.z };
    });
    return best;`);
  check(!!target, `Gegenstand im Paket gefunden (${target?.key})`);
  if (!target) return;
  const cam = `w.setClock(12.5); w.teleport(${target.x + 2.2}, ${target.z + 2.2}, 0); w.snapCamera(); w.manualCam = 99; w.debugCam = { pos: [${target.x + 1.0}, ${target.y + 1.1}, ${target.z + 1.0}], at: [${target.x}, ${target.y + 0.45}, ${target.z}] };`;
  await W(page, cam);
  await page.waitForFunction((k) => {
    const u = window.__praesimWorld.ultraProps;
    return !!u && (u.on.get(k)?.maps.length || 0) > 0 && !u.busy;
  }, target.key, { timeout: 300000, polling: 1000 }).catch(() => {});
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "gegenstand-mit-paket.png") });
  const st = await W(page, `
    const u = w.ultraProps; const sizes = [];
    for (const [k, s] of u.on) for (const m of s.maps) sizes.push(m.bm.width);
    return { on: [...u.on.keys()], max: Math.max(0, ...sizes), maps: sizes.length, up: u.stats.up };`);
  check(st && st.on.includes(target.key), `Gegenstand in der Nähe scharf geschaltet (${st?.on.join(", ")})`);
  check(st && st.max >= 1024, `größere Bilder geladen (größtes Bild ${st?.max} Pixel, ${st?.maps} Bilder)`);
  // gleiches Bild ohne Paket-Bilder
  await W(page, "w.ultraProps.wait = 1e9;");
  await page.waitForFunction(() => !window.__praesimWorld.ultraProps?.busy, null, { timeout: 300000, polling: 1000 }).catch(() => {});
  await W(page, "const u = w.ultraProps; for (const k of [...u.on.keys()]) u.down(k);");
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "gegenstand-ohne-paket.png") });
  check((await W(page, "return w.ultraProps.on.size")) === 0, "Gegenstände zurück auf die kleinen Bilder");
  await W(page, "w.ultraProps.wait = 0;");
  // weg vom Gegenstand: nichts Fernes bleibt scharf
  await W(page, "w.debugCam = null; w.manualCam = 0; w.teleport(58, -44, 0); w.snapCamera();");
  await page.waitForFunction(() => {
    const u = window.__praesimWorld.ultraProps;
    if (!u || u.busy) return false;
    const near = new Set(u.wanted().slice(0, u.slots + 2).map(([k]) => k));
    return [...u.on.keys()].every((k) => near.has(k));
  }, null, { timeout: 300000, polling: 1000 }).catch(() => {});
  const far = await W(page, "const u = w.ultraProps; const near = new Set(u.wanted().slice(0, u.slots + 2).map(([k]) => k)); return [...u.on.keys()].filter((k) => !near.has(k)).length;");
  check(far === 0, `weit entfernte Gegenstände haben wieder kleine Bilder (zu weit weg: ${far})`);
}

// ---------- Menschen ----------
async function peoplePart(page) {
  const has = await W(page, "return !!w.ultraPeople");
  check(has, "mit Paket: Ultra-Figuren aktiv");
  // Kamera nah an die Spielfigur, dann warten, bis Körper UND Gesicht der Spielfigur ihre Originalbilder haben.
  // (Ohne Grafikkarte zeichnet der Testrechner jedes Bild in Software – das Spiel lädt je Bild eines
  // und wartet danach einen Frame, das dauert hier mehrere Sekunden je Bild, am Handy Bruchteile.)
  await face(page, "");
  const mine = await W(page, "const f = w.player.userData.figure || {}; return [f.body, f.face].filter(Boolean);");
  await page.waitForFunction((names) => {
    const u = window.__praesimWorld.ultraPeople;
    return !!u && names.every((n) => (u.on.get(n)?.maps.length || 0) > 0) && !u.busy;
  }, mine, { timeout: 300000, polling: 1000 }).catch(() => {});
  await page.waitForTimeout(1500);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "gesicht-mit-paket.png") });
  const st = await W(page, `
    const u = w.ultraPeople; if (!u) return null;
    const sizes = [];
    for (const [n, s] of u.on) for (const m of s.maps) sizes.push(m.bm.width);
    return { up: u.stats.up, on: [...u.on.keys()], max: Math.max(0, ...sizes), maps: sizes.length };
  `);
  check(st && a_all(st.on, mine), `Spielfigur scharf geschaltet (Körper und Gesicht: ${mine.join(" + ")}; scharf: ${st?.on.join(", ")})`);
  check(st && st.max >= 2048, `Originalbilder geladen (größtes Bild ${st?.max} Pixel, ${st?.maps} Bilder)`);
  // Vergleich mit derselben Figur: Tausch anhalten, laufenden Durchgang abwarten, zurücktauschen, gleiches Foto
  await W(page, "w.ultraPeople.wait = 1e9;");
  await page.waitForFunction(() => !window.__praesimWorld.ultraPeople?.busy, null, { timeout: 300000, polling: 1000 }).catch(() => {});
  await W(page, "const u = w.ultraPeople; for (const n of [...u.on.keys()]) u.down(n);");
  await page.waitForTimeout(2500);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "gesicht-gleiche-figur-ohne.png") });
  const back = await W(page, "return w.ultraPeople.on.size");
  check(back === 0, "Zurücktauschen auf die kleinen Bilder klappt");
  await W(page, "w.ultraPeople.wait = 0;");
  await page.waitForFunction(() => (window.__praesimWorld.ultraPeople?.on.size || 0) >= 1, null, { timeout: 120000 }).catch(() => {});
  // Weggehen: scharf bleiben nur Figuren in Kameranähe (die eigene Spielfigur läuft mit)
  await W(page, "w.debugCam = null; w.manualCam = 0; w.teleport(58, -44, 0); w.snapCamera();");
  await page.waitForFunction(() => {
    const u = window.__praesimWorld.ultraPeople;
    if (!u || u.busy) return false;
    const near = new Set(u.wanted().slice(0, u.slots + 2).map(([n]) => n));
    return [...u.on.keys()].every((n) => near.has(n));
  }, null, { timeout: 300000, polling: 1000 }).catch(() => {});
  const after = await W(page, `
    const u = w.ultraPeople; if (!u) return null;
    const near = new Set(u.wanted().slice(0, u.slots + 2).map(([n]) => n));
    return { on: [...u.on.keys()], far: [...u.on.keys()].filter((n) => !near.has(n)), down: u.stats.down };
  `);
  check(after && after.far.length === 0, `weit entfernte Figuren haben wieder kleine Bilder (scharf: ${after?.on.join(", ") || "keine"}; zu weit weg: ${after?.far.length})`);
}
