// Browser-Test „Sofort spielen, Kurz-Tutorial, Spielstand sichern & laden, Arbeitszeiten“:
//  1. Ohne Spielstand: „Sofort spielen“ startet direkt (Zufallsfigur), Tutorial hat nur 5 Schritte.
//  2. Pausemenü → Sichern & Laden: Datei herunterladen (gültiges JSON), Code kopieren (PS1.…).
//  3. Spielstand ändern, Datei wieder laden → alter Stand inkl. Position zurück, Hauptmenü mit „Fortsetzen“.
//  4. Code einfügen und laden; kaputter Code zeigt eine verständliche Meldung.
//  5. Mit Spielstand fragt „Sofort spielen“ erst nach (zweites Tippen startet).
//  6. Jobbörse zeigt Arbeitszeiten; Link-Vorschau (og:image) ist in der PWA.
// Aufruf: [SHOTS=<ordner>] node tools/save-ui.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);
const ctx = await browser.newContext({ viewport: { width: 1100, height: 620 }, acceptDownloads: true });
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent || "", sel);
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout, state: "attached" }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const inGame = () => page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });

try {
  step("Link-Vorschau in der PWA");
  const html = fs.readFileSync(path.join(root, "dist/pwa/index.html"), "utf8");
  for (const t of ['property="og:title"', 'property="og:description"', 'property="og:image"', 'name="twitter:card"']) if (!html.includes(t)) errors.push("Link-Vorschau: " + t + " fehlt");
  const img = (html.match(/property="og:image" content="([^"]+)"/) || [])[1] || "";
  if (!fs.existsSync(path.join(root, "dist/pwa", path.basename(img)))) errors.push("Vorschaubild fehlt in dist/pwa: " + img);

  await page.goto(url);
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false, speech: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-prolog", "1");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await must("#btn-quick", "Startbildschirm");
  step("Ohne Spielstand: „Sofort spielen“ ist der Hauptknopf, „Spielstand laden“ ist da");
  if (await has("#btn-continue")) errors.push("Ohne Spielstand darf es kein „Fortsetzen“ geben");
  if (!(await has("#btn-saveio"))) errors.push("Startbildschirm: „Spielstand laden“ fehlt");
  await shot("q1-start-ohne-spielstand");
  step("„Sofort spielen“ führt in die Charaktererstellung (vorausgefüllt: Ganz unten, 29)");
  await tap("#btn-quick");
  await must("#create-quick-hint", "Charaktererstellung nach „Sofort spielen“");
  if (!/29 Jahren/.test(await text("#btn-start"))) errors.push("Sofort spielen: Biografie „Ganz unten, 29“ nicht vorausgewählt: " + (await text("#btn-start")));
  await shot("q1b-charaktererstellung");
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 }).catch(() => {});
  await inGame().catch(() => errors.push("„Sofort spielen“ startet das Spiel nicht"));
  if ((await save())?.player?.alter !== 29) errors.push("Sofort spielen: Figur ist nicht 29 Jahre alt");
  const s0 = await save();
  if (!s0?.tutorial?.short) errors.push("Sofort spielen: Kurz-Tutorial nicht gesetzt");
  if (!s0?.player?.vorname) errors.push("Sofort spielen: Figur ohne Namen");
  // Begrüßungsflug über die Stadt wie ein Spieler überspringen – danach kommt das Kurz-Tutorial
  await page.waitForSelector("#w-prolog", { timeout: 8000 }).catch(() => {});
  await tap("#w-prolog");
  await page.waitForSelector(".tut-step", { timeout: 20000 }).catch(() => errors.push("Kurz-Tutorial erscheint nicht"));
  const cnt = await text(".tut-step");
  if (!/^1\/5$/.test(cnt.trim())) errors.push(`Kurz-Tutorial soll 5 Schritte haben (zeigt „${cnt}“)`);
  await shot("q2-kurz-tutorial");
  await tap("#tut-skip");
  await page.waitForTimeout(400);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);

  step("Jobbörse zeigt Arbeitszeiten");
  await run("d.player.alter = 24; d.player.rank = 0;");
  await tap("#btn-phone");
  await page.waitForTimeout(800);
  if (await has("#app-status")) {
    await tap("#app-status");
    await page.waitForTimeout(500);
    await page.evaluate(() => [...document.querySelectorAll("#seg-leben button")].find((b) => b.textContent.trim().startsWith("Beruf"))?.click());
    await page.waitForTimeout(600);
    const z = await page.evaluate(() => [...document.querySelectorAll("#job-list .job-zeit")].map((e) => e.textContent));
    if (z.length < 40) errors.push(`Arbeitszeiten in der Jobbörse fehlen (${z.length})`);
    else if (!z.some((t) => /Mo–Fr 8:30–17:00 Uhr · 40 Std\.\/Woche/.test(t))) errors.push("Arbeitszeit Bankkaufmann/-frau fehlt: " + z.slice(0, 3).join(" | "));
    console.log("  Beispiel:", z[0]);
    await shot("q3-jobboerse-zeiten");
    await tap("#phone-close");
    await page.waitForTimeout(500);
  } else errors.push("Handy öffnet sich nicht (M)");

  step("Pausemenü → Sichern & Laden: Datei und Code");
  await run("d.player.money = 4321; d.clock = 11;");
  await W("w.teleport(4, 30, 0); w.snapCamera();");
  await page.waitForTimeout(600);
  if (!(await has("#pause"))) await page.keyboard.press("Escape");
  await must("#pause-saveio", "Pausemenü");
  await tap("#pause-saveio");
  await must("#saveio", "Sichern-&-Laden-Fenster");
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 10000 }).catch(() => null), tap("#saveio-file")]);
  let file = null;
  let pose0 = null;
  if (!dl) errors.push("Datei-Download startet nicht");
  else {
    if (!/^praesidenten-simulator_.+\.json$/.test(dl.suggestedFilename())) errors.push("Dateiname ungewöhnlich: " + dl.suggestedFilename());
    file = path.join(root, "dist", "test-spielstand.json");
    await dl.saveAs(file);
    const j = JSON.parse(fs.readFileSync(file, "utf8"));
    if (j.format !== "praesidenten-simulator-spielstand" || j.game?.player?.money !== 4321) errors.push("Datei enthält nicht den aktuellen Spielstand");
    pose0 = j.game.world;
    console.log("  Datei:", dl.suggestedFilename(), Math.round(fs.statSync(file).size / 1024), "KB");
  }
  await tap("#saveio-copy");
  await page.waitForSelector("#saveio-code", { timeout: 8000 }).catch(() => errors.push("Code erscheint nicht"));
  const code = await page.evaluate(() => document.querySelector("#saveio-code")?.value || "");
  if (!/^PS[01]\./.test(code)) errors.push("Code hat nicht das erwartete Format");
  console.log("  Code:", code.length, "Zeichen");
  await shot("q4-sichern");

  step("Stand ändern, Datei laden → alter Stand (Geld, Position) zurück");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  if (await has("#pause")) await tap("#pause-resume");
  await run("d.player.money = 777;");
  await W("w.teleport(-30, -20, 0); w.snapCamera();");
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await must("#pause-saveio", "Pausemenü (2)");
  await tap("#pause-saveio");
  await must("#saveio-input", "Datei-Feld");
  if (file) await page.setInputFiles("#saveio-input", file);
  await page.waitForSelector("#saveio-found", { timeout: 8000 }).catch(() => errors.push("Datei wird nicht erkannt"));
  if (!/4\.321/.test(await text("#saveio-found"))) errors.push("Vorschau zeigt nicht den gesicherten Kontostand");
  await shot("q5-laden-vorschau");
  await tap("#saveio-load");
  await page.waitForSelector("#btn-continue", { timeout: 10000 }).catch(() => errors.push("Nach dem Laden kein Hauptmenü mit „Fortsetzen“"));
  // Das Spiel übernimmt den Stand erst, nachdem die 3D-Welt geschlossen ist (80 ms später) –
  // unter Last kann das dauern, also auf den gespeicherten Stand warten statt fest 400 ms
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("praesim-save-v3") || "{}")?.player?.money === 4321, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(700); // eine evtl. verspätete Sicherung der alten Welt hätte jetzt zugeschlagen
  const s1 = await save();
  if (s1.player.money !== 4321) errors.push(`Geld nach dem Laden ${s1.player.money} statt 4321`);
  if (pose0 && s1.world && Math.hypot(s1.world.x - pose0.x, s1.world.z - pose0.z) > 1.5) errors.push(`Position aus der alten Welt überschreibt den geladenen Stand (${s1.world.x},${s1.world.z} statt ${pose0.x},${pose0.z})`);
  await shot("q6-geladen");

  step("Code einfügen; kaputter Code → Meldung");
  await tap("#btn-saveio");
  await must("#saveio-paste", "Code-Feld");
  await page.fill("#saveio-paste", code.slice(0, 120));
  await tap("#saveio-check");
  await page.waitForSelector("#saveio-err", { timeout: 8000 }).catch(() => errors.push("Kaputter Code: keine Fehlermeldung"));
  await page.fill("#saveio-paste", code);
  await page.waitForFunction(() => { const b = document.querySelector("#saveio-check"); return b && !b.disabled; }, null, { timeout: 8000 }).catch(() => {});
  const tCode = Date.now();
  await tap("#saveio-check");
  // Software-Grafik im Testbrowser bremst den Haupt-Thread: großzügig warten, Dauer protokollieren
  await page.waitForSelector("#saveio-found", { timeout: 25000 }).then(() => console.log(`  Code geprüft in ${Date.now() - tCode} ms`)).catch(async () => {
    errors.push("Code wird nicht erkannt: " + (await text("#saveio-err").catch(() => "")) + " | Länge im Feld " + (await page.evaluate(() => document.querySelector("#saveio-paste")?.value.length)));
    await shot("dbg-code");
  });
  await tap("#saveio-load");
  await page.waitForTimeout(600);
  if ((await save()).player.money !== 4321) errors.push("Code-Import lädt nicht den gesicherten Stand");

  step("Mit Spielstand: „Sofort spielen“ öffnet nur die Charaktererstellung – „Zurück“ lässt den Spielstand unangetastet");
  // zurück auf den Startbildschirm (nach dem Laden per Code läuft schon das Spiel)
  await page.waitForTimeout(700);
  if (!(await has("#btn-continue"))) {
    for (const sel of ["#tut-skip", "#alert-ok", "#pending-ok", "#promo-ok"]) await tap(sel);
    await page.keyboard.press("Escape");
    if (!(await must("#pause-title", "Pausemenü (Hauptmenü)"))) await shot("dbg-pause");
    await tap("#pause-title");
  }
  await must("#btn-continue", "Startbildschirm mit Spielstand");
  const name0 = (await save()).player.vorname + (await save()).player.nachname;
  await tap("#btn-quick");
  await must("#create-quick-hint", "Charaktererstellung (mit Spielstand)");
  const hint = await text("#create-replace-hint");
  if (!/ersetzt deinen Spielstand/.test(hint) || !hint.includes(name0.slice(0, 3))) errors.push(`Kein Hinweis, dass „Leben starten“ den Spielstand ersetzt (Hinweis: „${hint.slice(0, 80)}“, Spielstand: ${name0})`);
  if ((await save()).player.vorname + (await save()).player.nachname !== name0) errors.push("„Sofort spielen“ hat den Spielstand schon ersetzt");
  await shot("q7-charaktererstellung-mit-spielstand");
  await page.evaluate(() => document.querySelector('.create [aria-label="Zurück"]')?.click());
  await must("#btn-continue", "Startbildschirm nach „Zurück“");
  if ((await save()).player.vorname + (await save()).player.nachname !== name0) errors.push("„Zurück“ hat den Spielstand verändert");
  step("„Neues Spiel“ startet ab Geburt (ausführliches Tutorial)");
  await tap("#btn-new");
  await must("#btn-start", "Charaktererstellung (Neues Spiel)");
  if (await has("#create-quick-hint")) errors.push("„Neues Spiel“ zeigt den Sofort-spielen-Hinweis");
  if (!/Geburt/.test(await text("#btn-start"))) errors.push("„Neues Spiel“ beginnt nicht ab Geburt: " + (await text("#btn-start")));
  if (file) fs.rmSync(file, { force: true });
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => "  ✗ " + e).join("\n"));
  process.exit(1);
}
console.log("Sofort spielen, Kurz-Tutorial, Sichern & Laden, Arbeitszeiten: alles in Ordnung.");
