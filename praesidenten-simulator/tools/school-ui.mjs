// Browser-Test „Echte Schule“: Ein Schulkind (2. Klasse) geht in die Schule, setzt sich,
// löst Aufgaben im Heft und an der Tafel (Zahlenfeld bzw. Antwortknöpfe), schreibt eine
// Klassenarbeit, macht Hausaufgaben zu Hause und bekommt am Geburtstag sein Zeugnis.
// Danach: Lernen für die Arbeit zu Hause und die Wahl der weiterführenden Schule nach Klasse 4.
// Aufruf: [SHOTS=<ordner>] [QUALITY=niedrig] [VIEW=844x390] node tools/school-ui.mjs
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { weekday } from "../src/util.js";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const [VW, VH] = (process.env.VIEW || "1100x620").split("x").map(Number);
const url = "file://" + path.join(root, "dist/pwa/index.html");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: SHOTS ? 2 : 1 });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
// warten, bis der (verzögert gespeicherte) Spielstand eine Bedingung erfüllt
const waitSave = (src, ms = 10000) => page.waitForFunction((code) => { try { return new Function("s", code)(JSON.parse(localStorage.getItem("praesim-save-v3"))); } catch { return false; } }, src, { timeout: ms }).catch(() => {});
const toasts = () => page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "));
const nextWeekday = (day, wd) => {
  let d = day + 1;
  while (weekday(d) !== wd) d++;
  return d;
};

// Ein offenes Aufgabenblatt lösen: falsch = Liste der Aufgaben-Nummern, die absichtlich falsch beantwortet werden
async function solveQuiz(name, falsch = [], shotAt = -1) {
  await page.waitForSelector("#quiz", { timeout: 10000 });
  const spec = await page.evaluate(() => window.__praesimQuiz);
  for (let i = 0; i < spec.questions.length; i++) {
    const q = spec.questions[i];
    const wrong = falsch.includes(i);
    if (q.type === "num") {
      const v = wrong ? q.answer + 1 : q.answer;
      const s = String(Math.round(v * 100) / 100).replace(".", ",");
      for (const ch of s) await page.click(`.quiz-key[data-k="${ch === "-" ? "−" : ch}"]`);
      if (i === shotAt) await shot(name + "-eingabe");
      await page.click("#quiz-ok");
    } else {
      const opt = wrong ? q.options.find((o) => o !== q.answer) : q.answer;
      if (i === shotAt) await shot(name + "-auswahl");
      await page.click(`.quiz-opt[data-opt="${opt.replace(/"/g, '\\"')}"]`);
    }
    await page.waitForSelector("#quiz-fb", { timeout: 4000 });
    const fb = await page.evaluate(() => document.querySelector("#quiz-fb").className);
    if (wrong && !/bad/.test(fb)) errors.push(`${name}: falsche Antwort wird als richtig gewertet`);
    if (!wrong && !/ok/.test(fb)) errors.push(`${name}: richtige Antwort wird als falsch gewertet (${q.q} → ${q.answer})`);
    if (wrong && i === falsch[0]) {
      if (SHOTS) await page.waitForTimeout(350); // Einblenden der Korrektur abwarten
      await shot(name + "-korrektur");
    }
    await page.click("#quiz-next");
  }
  await page.waitForSelector("#quiz-done", { timeout: 4000 });
  if (SHOTS) await page.waitForTimeout(500); // Stempel-Animation abwarten
  await shot(name + "-ergebnis");
  await page.click("#quiz-finish");
  await page.waitForSelector("#quiz", { state: "detached", timeout: 4000 });
  return spec;
}
// Stunde in der Schule durchgehen: zu jedem grünen Ring, „E“, bei Blättern lösen
async function doLesson(name, falsch = []) {
  let g = 0, quizzes = 0, sat = false;
  while ((await W("return !!w.shift")) && g++ < 14) {
    const tgt = await W("const S = w.shift; const t = S.tasks[S.i]; return { xy: S.stage ? t.b : t.a, sit: !!t.sit && !S.stage, quiz: !!t.quiz && !S.stage };");
    await W("w.player.position.set(a[0], 0, a[1]);", tgt.xy);
    await page.waitForTimeout(250);
    await page.keyboard.press("e");
    await page.waitForTimeout(450);
    if (tgt.sit && (await W("return !!w.player.userData.sit")) && !sat) {
      sat = true;
      await shot(name + "-sitzen");
    }
    if (tgt.quiz) {
      await solveQuiz(`${name}-blatt${++quizzes}`, quizzes === 1 ? falsch : [], quizzes === 1 ? 0 : -1);
      await page.waitForTimeout(300);
    }
    await page.waitForFunction(() => { const S = window.__praesimWorld.shift; return !S || (!S.working && !S.waitQuiz); }, null, { timeout: 15000 }).catch(() => errors.push(`${name}: Aufgabe wird nicht fertig`));
  }
  if (await W("return !!w.shift")) errors.push(`${name}: Stunde endet nicht`);
  if (!sat) errors.push(`${name}: Figur setzt sich nicht an ihren Platz`);
  return quizzes;
}
async function enterSchoolAndStart(act) {
  if (await W("return w.mode === 'interior'")) {
    await tap("#w-exit");
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  }
  await W("w.teleport(18, -4.4, Math.PI); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").includes("Schule"), null, { timeout: 15000 }).catch(() => errors.push("Schul-Panel erscheint nicht"));
  if (!(await has(`[data-act="${act}"]`))) await tap("#w-more");
  await page.waitForSelector(`[data-act="${act}"]`, { timeout: 8000 }).catch(() => errors.push(`Knopf „${act}“ fehlt`));
  const dis = await page.evaluate((a) => document.querySelector(`[data-act="${a}"]`)?.disabled, act);
  if (dis) errors.push(`Knopf „${act}“ ist gesperrt: ` + (await page.evaluate((a) => document.querySelector(`[data-act="${a}"]`)?.textContent, act)));
  await page.evaluate((a) => document.querySelector(`[data-act="${a}"]`)?.click(), act);
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "vhs" && !!window.__praesimWorld.shift, null, { timeout: 15000 }).catch(() => errors.push(`${act}: Unterricht startet nicht im Klassenzimmer`));
  await page.waitForTimeout(500);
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
  await tap("#bio-geburt");
  await page.waitForTimeout(300);
  await tap("#btn-start");
  await page.waitForSelector("#loading", { state: "detached", timeout: 90000 });
  await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 90000 });
  await tap("#tut-skip");
  await page.waitForTimeout(500);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  // Schulkind: 7 Jahre, 2. Klasse, an einem Montag (Mathe) um 8 Uhr
  const day0 = (await save()).day;
  const montag = nextWeekday(day0, 1);
  await run("d.day = a; d.today = {}; d.clock = 8; d.player.alter = 7; d.player.edu = { level: 'keine', fach: null }; d.player.schule = { klasse: 2, noten: {}, fehltage: 0, zeugnisse: [] }; d.player.energie = 100; d.player.hunger = 100; d.player.life = { year: 7, done: {}, started: Date.now() }; if (d.tutorial) d.tutorial.done = true;", montag);
  await page.waitForTimeout(800);
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
  await W("w.setClock(8);");

  step("Montag, 2. Klasse: Mathe-Unterricht – Platz nehmen, Heft, Tafel, abgeben");
  await enterSchoolAndStart("schultag");
  const board = await W("return w.room?.points?.find((p) => p.id === 'kurs')?.label");
  if (board !== "Klassenzimmer") errors.push("Klassenzimmer wird nicht als Schule gezeigt: " + board);
  const card = await page.evaluate(() => document.querySelector("#w-shift")?.textContent || "");
  if (!/Mathematik/.test(card) || !/Klasse 2/.test(card)) errors.push("Schicht-Karte zeigt nicht „Mathematik · Klasse 2“: " + card);
  await shot("schule-1-klassenzimmer");
  const n1 = await doLesson("schule-2-mathe", [1]);
  if (n1 !== 2) errors.push(`Unterricht hat ${n1} statt 2 Aufgabenblätter (Heft + Tafel)`);
  await waitSave("return (s.player.schule?.noten?.mathe || []).length > 0");
  let s = await save();
  const m = s.player.schule?.noten?.mathe || [];
  if (m.length !== 1 || m[0].art !== "muendlich") errors.push("Mündliche Mathenote fehlt im Notenheft: " + JSON.stringify(m));
  else if (m[0].n !== 2) errors.push(`4 von 5 richtig sollte mündlich eine 2 sein, ist ${m[0].n}`);
  const t1 = await toasts();
  if (!/mündliche Note 2/.test(t1)) errors.push("Kein Hinweis auf die mündliche Note: " + t1.slice(0, 200));
  await shot("schule-3-nach-der-stunde");

  step("Klassenarbeit (alles richtig → Note 1)");
  await run("d.clock = 9; d.player.energie = 100;");
  await enterSchoolAndStart("klassenarbeit");
  await doLesson("schule-4-arbeit");
  await waitSave("return !!s.player.life?.done?.klassenarbeit");
  s = await save();
  const arbeit = Object.values(s.player.schule.noten).flat().filter((x) => x.art === "arbeit");
  if (arbeit.length !== 1 || arbeit[0].n !== 1) errors.push("Klassenarbeit mit allem richtig ist keine 1: " + JSON.stringify(arbeit) + " · Meldungen: " + (await toasts()).slice(0, 300));
  if (!s.player.life?.done?.klassenarbeit) errors.push("Klassenarbeit zählt nicht für die Lebensjahr-Mission");

  step("Hausaufgaben zu Hause (vor der Haustür)");
  await tap("#w-exit");
  await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  await run("d.clock = 15; d.player.energie = 100;");
  await W("w.teleport(-18, 35.5, 0); w.snapCamera();");
  await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "home", null, { timeout: 15000 }).catch(() => errors.push("Haustür nicht erreicht"));
  await page.waitForTimeout(400);
  if (!(await has('[data-act="hausaufgaben"]'))) await tap("#w-more");
  await page.waitForSelector('[data-act="hausaufgaben"]', { timeout: 8000 }).catch(() => errors.push("Knopf „Hausaufgaben“ fehlt"));
  await page.evaluate(() => document.querySelector('[data-act="hausaufgaben"]')?.click());
  const hw = await solveQuiz("schule-5-hausaufgaben", [], 0);
  if (hw.look !== "haus" || hw.questions.length !== 3) errors.push("Hausaufgaben-Blatt falsch aufgebaut");
  await waitSave("return !!s.player.life?.done?.hausaufgaben");
  s = await save();
  if (!s.player.life?.done?.hausaufgaben) errors.push("Hausaufgaben zählen nicht");
  if (!Object.values(s.player.schule.noten).flat().some((x) => x.art === "haus")) errors.push("Hausaufgaben-Note fehlt");

  step("Zeugnis am Geburtstag: Mitarbeit + Hausaufgaben + Klassenarbeit erfüllen");
  await run("d.player.life.done.schultag = 3; d.player.life.done.hausaufgaben = 2; d.player.life.done.klassenarbeit = 1; d.player.bildung = 70; d.player.schule.fehltage = 2;");
  await page.waitForTimeout(500);
  for (const s2 of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s2);
  await tap("#btn-age");
  await page.waitForSelector("#zeugnis", { timeout: 8000 }).catch(() => errors.push("Zeugnis erscheint nicht"));
  await page.waitForTimeout(500);
  const zt = await page.evaluate(() => document.querySelector("#zeugnis")?.textContent || "");
  if (!/Mathematik/.test(zt) || !/Sachunterricht/.test(zt)) errors.push("Zeugnis ohne Fächer: " + zt.slice(0, 160));
  if (!/Versetzt in Klasse 3/.test(zt)) errors.push("Zeugnis ohne Versetzungsvermerk: " + zt.slice(0, 260));
  if (!/unentschuldigt 2/.test(zt)) errors.push("Fehltage stehen nicht im Zeugnis");
  await shot("schule-6-zeugnis");
  await tap("#zeugnis-ok");
  await waitSave("return s.player.alter === 8");
  s = await save();
  if (s.player.alter !== 8 || s.player.schule.klasse !== 3) errors.push(`Nach dem Zeugnis nicht in Klasse 3 (Alter ${s.player.alter}, Klasse ${s.player.schule.klasse})`);
  if ((s.player.schule.zeugnisse || []).length !== 1) errors.push("Zeugnis nicht im Zeugnisheft gespeichert");

  step("Zeugnisheft im Handy (App „Schule“)");
  await page.keyboard.press("m");
  await page.waitForSelector("#app-schule", { timeout: 6000 }).catch(() => errors.push("App „Schule“ fehlt im Handy"));
  await tap("#app-schule");
  await page.waitForSelector("#schul-heft", { timeout: 6000 }).catch(() => errors.push("Zeugnisheft fehlt"));
  const heft = await page.evaluate(() => document.querySelector("#schul-heft")?.textContent || "");
  if (!/Klasse 3/.test(heft) || !/Zeugnis Klasse 2/.test(heft)) errors.push("Zeugnisheft zeigt Klasse oder altes Zeugnis nicht: " + heft.slice(0, 200));
  await page.waitForTimeout(400);
  await shot("schule-7-zeugnisheft");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  if (await has("#schul-heft")) await page.keyboard.press("m");

  step("Zu Hause für die nächste Klassenarbeit lernen (Übungsblatt ohne Note)");
  await run("d.clock = 16; d.player.energie = 100;");
  await W("w.teleport(-18, 35.5, 0); w.snapCamera();");
  await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "home", null, { timeout: 15000 }).catch(() => errors.push("Haustür nicht erreicht (Lernen)"));
  await page.waitForTimeout(400);
  if (!(await has('[data-act="schul_lernen"]'))) await tap("#w-more");
  await page.waitForSelector('[data-act="schul_lernen"]', { timeout: 8000 }).catch(() => errors.push("Knopf „Für die Arbeit lernen“ fehlt"));
  await page.evaluate(() => document.querySelector('[data-act="schul_lernen"]')?.click());
  const ler = await solveQuiz("schule-8-lernen", [1]);
  if (ler.grade !== false || ler.questions.length !== 4) errors.push("Lernblatt falsch aufgebaut");
  await waitSave("return s.player.schule?.gelernt != null");
  s = await save();
  if (s.player.schule?.gelernt == null) errors.push("Lernen wird nicht gespeichert");
  const notenNachLernen = Object.values(s.player.schule.noten || {}).flat().length;
  if (notenNachLernen !== 0) errors.push("Lernen hat eine Note erzeugt");

  step("Ende der Grundschule: Zeugnis Klasse 4 mit Schulempfehlung und eigener Wahl");
  await run('const p = d.player; p.schule.klasse = 4; p.bildung = 70; p.schule.noten = { mathe: [{ n: 3, art: "arbeit" }], deutsch: [{ n: 3, art: "arbeit" }] }; p.life.done.schultag = 3; p.life.done.hausaufgaben = 2; p.life.done.klassenarbeit = 1;');
  await page.waitForTimeout(500);
  for (const s2 of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s2);
  await tap("#btn-age");
  await page.waitForSelector("#zeugnis-wahl", { timeout: 8000 }).catch(() => errors.push("Schulwahl erscheint nicht im Zeugnis der 4. Klasse"));
  await page.waitForTimeout(600);
  const wt = await page.evaluate(() => document.querySelector("#zeugnis")?.textContent || "");
  if (!/Empfehlung: Realschule/.test(wt)) errors.push("Empfehlung Realschule fehlt: " + wt.slice(0, 300));
  if (!(await has('.zeugnis-form.on[data-form="realschule"]'))) errors.push("Empfehlung ist nicht vorausgewählt");
  await shot("schule-9-schulwahl");
  await tap('.zeugnis-form[data-form="gymnasium"]');
  await page.waitForTimeout(200);
  const okText = await page.evaluate(() => document.querySelector("#zeugnis-ok")?.textContent || "");
  if (!/Gymnasium wählen/.test(okText)) errors.push("Knopf zeigt die Wahl nicht: " + okText);
  await tap("#zeugnis-ok");
  await waitSave('return s.player.schule?.form === "gymnasium" && s.player.schule.klasse === 5');
  s = await save();
  if (s.player.schule?.form !== "gymnasium" || s.player.schule.klasse !== 5) errors.push(`Wahl nicht übernommen (Schulform ${s.player.schule?.form}, Klasse ${s.player.schule?.klasse})`);
  if (s.player.schule?.zeugnisse?.[0]?.gewaehlt !== "gymnasium") errors.push("Wahl steht nicht im Zeugnis");
  if (await has("#zeugnis")) errors.push("Zeugnis bleibt nach der Wahl offen");
} catch (e) {
  errors.push("Ausnahme: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n- " + errors.join("\n- "));
  process.exit(1);
}
console.log("Schule: alles in Ordnung.");
