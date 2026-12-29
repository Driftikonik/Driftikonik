// Browser-Test Fahrschule (Querformat, Tastatur):
// Leben-App → Fahrschule → Anmeldung → Theorieprüfung (30 Fragen) →
// Fahrstunde in 3D mit gesprochenen Anweisungen → Praxisprüfung → Führerschein.
// Außerdem: Fahrschule am Autohaus und Abbruch per „Fahrt abbrechen“.
import { createRequire } from "node:module";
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
const page = await browser.newPage({ viewport: { width: 1100, height: 620 } });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const said = () => page.evaluate(() => (window.__praesimSay || []).map((x) => x.text || x));
async function dismiss() {
  for (let i = 0; i < 14; i++) {
    if (await vis("#alert-ok")) await page.click("#alert-ok");
    else if (await vis("#pending-ok")) await page.click("#pending-ok");
    else if (await vis("#promo-ok")) await page.click("#promo-ok");
    else if (await vis(".choice")) await page.locator(".choice").first().click();
    else break;
    await page.waitForTimeout(250);
  }
}
// Fahrstrecke abfahren: Auto Punkt für Punkt versetzen (ohne Ampel/Tempo-Fehler)
async function driveRoute() {
  for (let k = 0; k < 14; k++) {
    const left = await W("if (!w.lesson) return -1; const c = w.lesson.route[w.lesson.idx]; w.car.speed = 0; w.car.x = c[0] + 1; w.car.z = c[1]; w.placeCar(); return w.lesson.route.length - w.lesson.idx;");
    if (left < 0) return true;
    await page.waitForTimeout(450);
  }
  return false;
}

try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
  await page.reload();
  await page.click("#btn-new");
  await page.waitForTimeout(400);
  await page.click("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 60000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 60000 });
  if (await vis("#tut-skip")) await page.click("#tut-skip");
  await page.waitForTimeout(600);
  await dismiss();
  // Kesselbacher Passanten aus dem Weg (sonst hält der Wagen korrekt vor ihnen)
  await W("for (const n of w.crowd) { n.wait = 999; n.mesh.visible = false; } for (const n of w.npcs.values()) { n.wait = 999; n.mesh.visible = false; }");

  step("Leben-App: Fahrschule, Klasse B anmelden");
  await run("d.player.money = 9000; d.player.energie = 100; d.player.alter = 19; d.player.licenses = {};");
  await page.waitForTimeout(400);
  await page.keyboard.press("m");
  await page.waitForTimeout(300);
  await page.click("#app-fahrschule");
  await must("#fs-B", "Fahrschul-Karte Klasse B");
  await must("#fs-reg-B", "Anmelde-Knopf B");
  await page.click("#fs-reg-B");
  // der Spielstand wird verzögert gespeichert: auf Anmeldung und Abbuchung warten
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem("praesim-save-v3")).player;
    return !!p.fahrschule?.B && Math.round(p.money) === 9000 - 2400;
  }, null, { timeout: 10000 }).catch(() => {});
  const s1 = await save();
  if (!s1.player.fahrschule?.B) errors.push("Anmeldung B nicht gespeichert");
  if (Math.round(s1.player.money) !== 9000 - 2400) errors.push(`Kosten B falsch abgebucht (${s1.player.money})`);
  if (await vis("#fs-reg-C")) errors.push("LKW-Anmeldung mit 19 sichtbar");

  step("Theorieprüfung: 30 Fragen beantworten");
  await page.click("#fs-theory-B");
  await must("#theory", "Theoriebogen");
  const sheet = await page.evaluate(() => window.__praesimExam?.("B"));
  if (!sheet || sheet.length !== 30) errors.push(`Bogen hat ${sheet?.length} Fragen statt 30`);
  await shot("fs1-theorie");
  for (let i = 0; i < 30; i++) {
    const okIdx = sheet ? sheet[i] : 0;
    await page.click("#ans-" + okIdx);
    await page.waitForTimeout(40);
  }
  await page.click("#theory-submit");
  await must("#theory-result", "Prüfungsergebnis");
  const passed = await page.getAttribute("#theory-result", "data-passed");
  if (passed !== "1") errors.push("Theorie mit richtigen Antworten nicht bestanden");
  await shot("fs2-theorie-ergebnis");
  await page.click("#theory-close");
  await page.waitForTimeout(300);

  step("Fahrstunde starten: Fahrlehrerin spricht");
  await must("#fs-lesson-B", "Fahrstunden-Knopf");
  await page.click("#fs-lesson-B");
  await page.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "drive", null, { timeout: 8000 }).catch(() => errors.push("Fahrstunde startet nicht"));
  await must("#drive-overlay", "Fahr-Overlay");
  await page.waitForTimeout(500);
  const t0 = await page.textContent("#drive-say");
  if (!/abbiegen|geradeaus|Ampel|Kreuzung/i.test(t0)) errors.push(`Erste Ansage unklar: ${t0}`);
  if (!(await vis("#drive-abort"))) errors.push("Fahrt-abbrechen-Knopf fehlt");
  // Bedienleiste (Blinker, Licht …) ist in der Fahrstunde da, darf die Fahrlehrer-Box aber nicht verdecken
  const overlap = await page.evaluate(() => {
    const a = document.querySelector("#w-panel-drive")?.getBoundingClientRect(), b = document.querySelector("#drive-overlay")?.getBoundingClientRect();
    if (!a || !b) return false;
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  });
  if (overlap) errors.push("Bedienleiste überdeckt die Fahrlehrer-Box");
  // echtes Gasgeben: das Fahrschulauto bewegt sich
  const x0 = await W("return w.car.x");
  await page.keyboard.down("w");
  await page.waitForFunction(() => Math.abs(window.__praesimWorld.car.speed) > 3, null, { timeout: 10000 }).catch(() => {});
  await page.keyboard.up("w");
  const x1 = await W("return w.car.x");
  if (!(Math.abs(x1 - x0) > 1)) errors.push(`Fahrschulwagen fährt nicht (${x0} → ${x1})`);
  await shot("fs3-fahrstunde");
  const ok1 = await driveRoute();
  if (!ok1) errors.push("Fahrstunde nicht abgeschlossen");
  await page.waitForTimeout(500);
  if (await vis("#drive-overlay")) errors.push("Overlay bleibt nach der Stunde");
  const lines = await said();
  if (!lines.some((t) => /Fahrlehrerin/.test(t))) errors.push("Begrüßung der Fahrlehrerin nicht gesprochen");
  if (!lines.some((t) => /rechts abbiegen/.test(t))) errors.push("Ansage „rechts abbiegen“ fehlt");
  if (!lines.some((t) => /Ampel/.test(t))) errors.push("Ansage zur Ampel fehlt");
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("praesim-save-v3")).player.fahrschule?.B?.stunden || 0) >= 1, null, { timeout: 10000 }).catch(() => {});
  const s2 = await save();
  if ((s2.player.fahrschule?.B?.stunden || 0) < 1) errors.push("Fahrstunde nicht gezählt");
  if (await W("return !!w.lesson || w.driving")) errors.push("Welt bleibt im Fahrschulmodus");

  step("Restliche Stunden, dann Abbruch einer Stunde");
  await run("d.player.fahrschule.B.stunden = 3;");
  await page.waitForTimeout(400);
  await W("w.startDrive('B', true);");
  await must("#drive-overlay[data-exam='1']", "Prüfungs-Overlay");
  // Fehler: rote Ampel überfahren (Kreuzung bei Rot mit Tempo)
  // Nur die Ampel prüfen: Verkehr kurz ausblenden, sonst steht dort evtl. ein an der Ampel
  // wartendes Auto und es zählt zusätzlich ein (berechtigter) Zusammenstoß
  const near = await W("return w.traffic.cars.map((c) => w.traffic.xz(c)).filter(([x, z]) => Math.abs(x - 39) < 5 && Math.abs(z - 40) < 3).length");
  await W("w._tb = w.traffic.blocks; w.traffic.blocks = () => false;");
  await W("const k = w.lesson.route[0]; w.lesson.inCross = null; w.car.speed = 9; w.car.x = 36 + 3; w.car.z = 40; w.car.ry = -Math.PI / 2; w.time = w.lesson.t0 = 11; w.updateLesson(0.016);");
  await page.waitForTimeout(300);
  const f = await page.textContent("#drive-faults").catch(() => "");
  // erst nach dem Ablesen: Auto anhalten, Verkehr wieder als Hindernis
  await W("w.car.speed = 0; w.traffic.blocks = w._tb; delete w._tb;");
  if (near) console.log(`  (an der Kreuzung standen ${near} Autos des Verkehrs)`);
  if (!/1/.test(f)) errors.push(`Ampelfehler nicht gezählt (${f})`);
  await page.click("#drive-abort");
  // der Spielstand wird verzögert gespeichert: unter Last auf den Fehlversuch warten
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("praesim-save-v3")).player.fahrschule?.B?.praxisVersuche || 0) >= 1, null, { timeout: 10000 }).catch(() => {});
  const s3 = await save();
  if (s3.player.licenses?.B) errors.push("Abgebrochene Prüfung gibt Führerschein");
  if ((s3.player.fahrschule?.B?.praxisVersuche || 0) < 1) errors.push("Abgebrochene Prüfung nicht gezählt");

  step("Praxisprüfung fehlerfrei: Führerschein B");
  await W("w.time = 2; w.startDrive('B', true);");
  await must("#drive-overlay", "Prüfungs-Overlay 2");
  const ok2 = await driveRoute();
  if (!ok2) errors.push("Prüfstrecke nicht abgeschlossen");
  // der Spielstand wird verzögert gespeichert: auf den Führerschein warten
  await page.waitForFunction(() => !!JSON.parse(localStorage.getItem("praesim-save-v3")).player.licenses?.B, null, { timeout: 10000 }).catch(() => {});
  const s4 = await save();
  if (!s4.player.licenses?.B) errors.push("Führerschein B nach bestandener Prüfung fehlt");
  const lines2 = await said();
  if (!lines2.some((t) => /bestanden/.test(t))) errors.push("Prüfungsergebnis nicht gesprochen");
  await shot("fs4-bestanden");

  step("Fahrschule am Autohaus");
  await dismiss();
  if (await vis("#pause-resume")) await page.click("#pause-resume");
  await W("w.teleport(58, 49.6, Math.PI); w.snapCamera();");
  await must("#w-panel-building", "Autohaus-Eingang");
  await page.locator("#w-panel-building button", { hasText: "Fahrschule" }).first().click();
  await must("#fahrschule", "Fahrschul-Fenster am Autohaus");
  if (!(await vis("#fs-B"))) errors.push("Klassen fehlen im Autohaus-Fenster");
  await shot("fs5-autohaus");
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Fahrschule im Browser: alles in Ordnung.");
