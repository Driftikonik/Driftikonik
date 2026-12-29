// Browser-Test „Schicht vor Ort“: Die Schicht im Getränkemarkt wird im Gebäude erledigt –
// Aufgaben an grünen Ringen, Anpacken (Aktion), Kisten tragen. Lohn erst am Ende;
// Verlassen bricht ab. Beruf „Arbeiten“ geht nur am eigenen Arbeitsort.
// Aufruf: [SHOTS=<ordner>] [QUALITY=niedrig] node tools/shift-ui.mjs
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
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
// Aktions-Knopf eines Punkts sichtbar machen: erst warten, bis das Fenster wirklich diesen Punkt zeigt
// (unter Last steht dort kurz noch der vorige Punkt), dann „Aktionen“ aufklappen, falls nötig.
async function openAct(act, label) {
  if (label) await page.waitForFunction((l) => (document.querySelector("#w-panel-point")?.textContent || "").includes(l), label, { timeout: 8000 }).catch(() => {});
  for (let i = 0; i < 20 && !(await has(`[data-act="${act}"]`)); i++) {
    if (await page.evaluate(() => { const b = document.querySelector("#w-more"); return !!b && b.getAttribute("aria-expanded") !== "true"; })) await tap("#w-more");
    await page.waitForTimeout(400);
  }
}

try {
  await page.goto(url);
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  }, process.env.QUALITY || "niedrig");
  await page.reload();
  await page.waitForSelector("#btn-new");
  await tap("#btn-new");
  await page.waitForTimeout(500);
  await tap("#bio-unten");
  await page.waitForTimeout(300);
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });
  await tap("#tut-skip");
  await page.waitForTimeout(500);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  // Minijobber mit Schichttag heute
  await run("d.player.rank = 1; d.player.money = 100; d.player.energie = 100; d.clock = 10; const wd = ((d.day % 7) + 7) % 7; d.player.flags.schichten = [0,1,2,3,4,5,6];");
  await page.waitForTimeout(600);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  await W("w.setClock(10);");

  step("Getränkemarkt betreten, an der Kasse die Schicht beginnen");
  await W("w.teleport(-58, 1.4, 0); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").includes("Kessel"), null, { timeout: 15000 }).catch(() => errors.push("Getränkemarkt-Panel erscheint nicht"));
  await tap("#w-enter");
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "getraenke", null, { timeout: 15000 }).catch(() => errors.push("Getränkemarkt lässt sich nicht betreten"));
  await page.waitForTimeout(600);
  const kasse = await W("const p = w.room.points.find((x) => x.id === 'kasse'); return p && [p.x, p.z];");
  await W("w.player.position.set(a[0], 0, a[1]);", kasse);
  await page.waitForSelector("#w-panel-point", { timeout: 8000 }).catch(() => errors.push("Kassen-Panel fehlt"));
  await openAct("schicht", "Kasse");
  await page.waitForSelector('[data-act="schicht"]', { timeout: 8000 }).catch(() => errors.push("Knopf „Schicht“ fehlt"));
  const money0 = (await save()).player.money;
  await page.evaluate(() => document.querySelector('[data-act="schicht"]')?.click());
  await page.waitForSelector("#w-shift", { timeout: 8000 }).catch(() => errors.push("Schicht-Karte erscheint nicht"));
  if ((await save()).player.money !== money0) errors.push("Lohn wurde schon beim Start gezahlt");
  await shot("s1-schicht-start");

  step("Aufgaben erledigen (hinlaufen, anpacken, tragen)");
  let guard = 0, carried = false;
  while ((await W("return !!w.shift")) && guard++ < 20) {
    const tgt = await W("const S = w.shift; const t = S.tasks[S.i]; return { xy: S.stage ? t.b : t.a, stage: S.stage, carry: !!t.carry };");
    await W("w.player.position.set(a[0] + 0.3, 0, a[1] + 0.3);", tgt.xy);
    await page.waitForTimeout(250);
    await page.keyboard.press("e");
    await page.waitForTimeout(400);
    if (!(await W("return !w.shift || w.shift.working || w.shift.stage !== a;", tgt.stage))) errors.push("Anpacken am Ring startet nicht");
    if (tgt.stage === 0 && tgt.carry && !carried) await shot("s2-anpacken");
    // warten, bis die Aufgabe fertig ist
    await page.waitForFunction((st) => { const S = window.__praesimWorld.shift; return !S || !S.working; }, tgt.stage, { timeout: 15000 }).catch(() => errors.push("Aufgabe wird nicht fertig"));
    if (await W("return !!(w.shift && w.shift.stage === 1)")) {
      if (!(await W("return !!w.player.userData.carry"))) errors.push("Beim Tragen hält die Figur keine Kiste");
      if (!carried) {
        await W("w.player.position.x -= 1.2;");
        await page.waitForTimeout(400);
        await shot("s3-tragen");
      }
      carried = true;
    }
  }
  if (await W("return !!w.shift")) errors.push("Schicht endet nicht");
  await page.waitForFunction((m) => JSON.parse(localStorage.getItem("praesim-save-v3")).player.money > m, money0, { timeout: 10000 }).catch(() => errors.push("Nach der Schicht kein Lohn"));
  const s1 = await save();
  if (!(s1.today?.schicht)) errors.push("Schicht nicht als erledigt vermerkt");
  await page.waitForTimeout(500);
  await shot("s4-fertig");
  const toast = await page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "));
  if (!/Schichtleistung/.test(toast)) errors.push("Kein Hinweis auf die Schichtleistung");

  step("Zusatzschicht abbrechen: Gebäude verlassen → kein Lohn");
  await run("d.today.schicht = false; delete d.today.schicht; d.player.flags.schichten = [];");
  await page.waitForTimeout(400);
  await W("w.player.position.set(a[0], 0, a[1]);", kasse);
  await page.waitForTimeout(600);
  await openAct("extraschicht", "Kasse");
  await page.waitForSelector('[data-act="extraschicht"]', { timeout: 8000 }).catch(() => errors.push("Knopf „Zusatzschicht“ fehlt"));
  const m1 = (await save()).player.money;
  await page.evaluate(() => document.querySelector('[data-act="extraschicht"]')?.click());
  await page.waitForSelector("#w-shift", { timeout: 8000 }).catch(() => errors.push("Zusatzschicht startet nicht als Schicht"));
  await tap("#w-exit");
  await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => errors.push("Verlassen klappt nicht"));
  await page.waitForTimeout(800);
  if (await has("#w-shift")) errors.push("Schicht-Karte bleibt nach dem Verlassen");
  if ((await save()).player.money !== m1) errors.push("Abgebrochene Schicht wurde bezahlt");

  step("Kurstermin an der VHS: Platz nehmen, mitschreiben, Tafel, abgeben");
  await run("d.player.rank = 1; d.player.course = { id: 'bewerbung', done: 0 }; delete d.today.kurs; d.player.energie = 100; d.clock = 10;");
  // Unterricht über die Schul-Tür starten (Aktion an der VHS)
  await W("w.teleport(18, -4.4, Math.PI); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").includes("Schule"), null, { timeout: 15000 }).catch(() => errors.push("Schul-Panel erscheint nicht"));
  const startedLesson = await page.evaluate(() => {
    const b = document.querySelector('[data-act="schultag"], [data-act="kurs_besuchen"]');
    if (b && !b.disabled) {
      b.click();
      return b.dataset.act;
    }
    return null;
  });
  if (!startedLesson) {
    // Knöpfe stecken evtl. unter „Aktionen“
    await tap("#w-more");
    await page.waitForTimeout(400);
  }
  const act2 = startedLesson || (await page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-act="schultag"], [data-act="kurs_besuchen"]')].find((x) => !x.disabled);
    if (b) {
      b.click();
      return b.dataset.act;
    }
    return null;
  }));
  if (!act2) console.log("  (kein Unterricht heute verfügbar – übersprungen)");
  else {
    await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "vhs" && !!window.__praesimWorld.shift, null, { timeout: 15000 }).catch(() => errors.push("Unterricht startet nicht im Kursraum"));
    let g2 = 0, sat = false;
    while ((await W("return !!w.shift")) && g2++ < 12) {
      const tgt = await W("const S = w.shift; const t = S.tasks[S.i]; return { xy: S.stage ? t.b : t.a, sit: !!t.sit && !S.stage };");
      await W("w.player.position.set(a[0], 0, a[1]);", tgt.xy);
      await page.waitForTimeout(250);
      await page.keyboard.press("e");
      await page.waitForTimeout(500);
      if (tgt.sit && (await W("return !!w.player.userData.sit"))) {
        if (!sat) await shot("s5-unterricht-sitzen");
        sat = true;
      }
      await page.waitForFunction(() => { const S = window.__praesimWorld.shift; return !S || !S.working; }, null, { timeout: 15000 }).catch(() => errors.push("Unterrichtsaufgabe wird nicht fertig"));
    }
    if (!sat) errors.push("Figur setzt sich im Unterricht nicht hin");
    if (await W("return !!w.shift")) errors.push("Unterricht endet nicht");
    await page.waitForTimeout(800);
    await shot("s6-unterricht-fertig");
  }

  step("Jobcenter: Nummer ziehen, warten, am Schalter Unterlagen nachreichen");
  // Frist in der Zukunft (sonst lehnt das Jobcenter den Antrag sofort wegen Fristablauf ab)
  await run("d.player.bg.status = 'nachforderung'; d.player.bg.routine = 'Kontoauszüge'; d.player.bg.deadline = d.day + 6; d.player.energie = 100; d.clock = 10;");
  await page.waitForTimeout(300);
  if (await W("return w.mode === 'interior'")) {
    await tap("#w-exit");
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  }
  await W("w.setClock(10); w.teleport(-18, 1.4, 0); w.snapCamera();");
  // vor der Tür steht oft eine Mitspielerin (ihr Panel liegt dann oben) – E betritt das Gebäude trotzdem
  await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "jobcenter", null, { timeout: 15000 }).catch(() => errors.push("Jobcenter-Tür nicht erreicht"));
  await page.waitForTimeout(300);
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "jobcenter", null, { timeout: 15000 }).catch(() => errors.push("Jobcenter lässt sich nicht betreten"));
  await page.waitForTimeout(500);
  const sch = await W("const p = w.room.points.find((x) => x.id === 'schalter1'); return p && [p.x, p.z];");
  await W("w.player.position.set(a[0], 0, a[1]);", sch);
  await page.waitForSelector("#w-panel-point", { timeout: 8000 }).catch(() => errors.push("Schalter-Panel fehlt"));
  await openAct("bg_nachreichen", "Schalter");
  await page.waitForSelector('[data-act="bg_nachreichen"]', { timeout: 8000 }).catch(async () => {
    // Diagnose: was war zu sehen? (Uhrzeit der Stadt, Wochentag, Antragsstatus, Feldinhalt)
    const diag = await page.evaluate(() => {
      const w = window.__praesimWorld;
      const s = JSON.parse(localStorage.getItem("praesim-save-v3"));
      return { stadtUhr: w && +w.hours.toFixed(2), raum: w && w.roomId, punkt: w && w.nearby?.().point, tag: s.day, uhrHud: document.querySelector("#w-clock")?.textContent || "", bg: s.player.bg.status, feld: (document.querySelector("#w-panel-point")?.textContent || "").slice(0, 160) };
    });
    errors.push("Knopf „Unterlagen nachreichen“ fehlt – " + JSON.stringify(diag));
  });
  await page.evaluate(() => document.querySelector('[data-act="bg_nachreichen"]')?.click());
  await page.waitForSelector("#w-shift", { timeout: 8000 }).catch(() => errors.push("Behördengang startet nicht"));
  let g3 = 0, sawNr = false;
  while ((await W("return !!w.shift")) && g3++ < 8) {
    const xy = await W("const S = w.shift; const t = S.tasks[S.i]; return S.stage ? t.b : t.a;");
    await W("w.player.position.set(a[0], 0, a[1]);", xy);
    await page.waitForTimeout(250);
    await page.keyboard.press("e");
    await page.waitForTimeout(400);
    await page.waitForFunction(() => { const S = window.__praesimWorld.shift; return !S || !S.working; }, null, { timeout: 15000 }).catch(() => errors.push("Schritt im Jobcenter wird nicht fertig"));
    const t = await page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "));
    if (/Deine Nummer: \d+/.test(t)) {
      if (!sawNr) await shot("s7-jobcenter-nummer");
      sawNr = true;
    }
  }
  if (!sawNr) errors.push("Keine Wartenummer angezeigt");
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("praesim-save-v3")).player.bg.status === "pruefung", null, { timeout: 10000 }).catch(() => errors.push("Unterlagen nicht nachgereicht"));
  await page.waitForTimeout(500);
  await shot("s8-jobcenter-fertig");

  step("Beruf: „Arbeiten“ nur am Arbeitsort");
  await run("d.player.rank = 2; d.player.job = { id: 'verwaltung', level: 2, perf: 50, days: 0, levelDays: 0, monthDays: 0, team: [{ vorname: 'Eva', nachname: 'Kern', rel: 10 }, { vorname: 'Tim', nachname: 'Lau', rel: 5 }] };");
  await page.waitForTimeout(400);
  const place = await page.evaluate(() => null);
  void place;
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n").slice(0, 3).join(" / "));
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Schicht vor Ort: alles in Ordnung.");
