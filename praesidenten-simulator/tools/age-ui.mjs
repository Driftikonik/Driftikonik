// Browser-Test „Altersgrenzen“: Ein neugeborenes Kind darf keinen Bürgergeld-Antrag stellen –
// weder über das Tagesziel noch über das Handy, den Laptop oder Schalter 1 im Jobcenter.
// Statt „Arbeitsloser Bürger / Jobcenter“ zeigt das Handy „Kleinkind“ und die App „Zukunft“.
// Aufruf: [SHOTS=<ordner>] [URL=<datei>] [OLD=1] [VIEW=844x390] node tools/age-ui.mjs
// OLD=1: nur Fotos (für den Vorher-Vergleich mit einer älteren Version), keine Prüfungen.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const OLD = !!process.env.OLD;
const [VW, VH] = (process.env.VIEW || "1100x620").split("x").map(Number);
const url = "file://" + (process.env.URL || path.join(root, "dist/pwa/index.html"));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const fail = (m) => !OLD && errors.push(m);
const step = (t) => console.log("·", t);
const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: SHOTS ? 2 : 1 });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const tap = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const text = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent || "", sel);
const toasts = () => page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "));
const closeAll = async () => {
  for (const s of ["#alert-ok", "#pending-ok", "#promo-ok"]) await tap(s);
};
const openPhone = async () => {
  if (!(await has("#phone"))) await tap("#btn-phone");
  await page.waitForSelector("#phone", { timeout: 8000 }).catch(() => fail("Handy öffnet nicht"));
  await page.waitForTimeout(400);
  // Das Handy merkt sich die letzte App – für die Tests immer vom Startbildschirm aus
  if (await has("#phone-back")) await tap("#phone-back");
  await page.waitForTimeout(300);
};
const closePhone = async () => {
  if (await has("#phone")) await page.keyboard.press("m");
  await page.waitForTimeout(400);
};

try {
  await page.goto(url);
  await page.evaluate(() => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: "niedrig", sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    sessionStorage.setItem("praesim-intro", "1");
  });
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
  await closeAll();
  // werktags um 10 Uhr, damit das Jobcenter geöffnet hat
  await run("while ([0, 6].includes(new Date(2027, 0, 3 + d.day).getDay())) d.day++; d.today = {}; d.clock = 10; d.player.energie = 100; if (d.tutorial) d.tutorial.done = true;");
  await page.waitForTimeout(800);
  await closeAll();
  await W("w.setClock(10);");

  step("Neugeborenes: HUD ohne Bürgergeld-Ziel, Titel „Kleinkind“");
  await page.waitForTimeout(600);
  const hud = (await text("#hud-player")) + " " + (await text("#hud-quest"));
  if (/Bürgergeld/.test(hud)) fail("HUD zeigt einem Baby ein Bürgergeld-Ziel: " + hud.slice(0, 200));
  if (/Arbeitslos/.test(hud)) fail("HUD nennt das Baby „Arbeitsloser Bürger“: " + hud.slice(0, 200));
  await shot("alter-1-hud");

  step("Handy: App „Zukunft“ statt „Jobcenter“, kein Antrags-Knopf");
  await openPhone();
  await shot("alter-2-handy");
  const apps = await page.evaluate(() => [...document.querySelectorAll("#phone .app-ico")].map((x) => x.textContent.trim()));
  if (!apps.some((a) => /Zukunft/.test(a))) fail("Handy-App „Zukunft“ fehlt: " + apps.join(", "));
  if (apps.some((a) => /Jobcenter/.test(a))) fail("Baby hat eine Jobcenter-App");
  // Bericht 1.8.8, T1-08: keine Erwachsenen-Apps für ein Baby
  for (const id of ["bank", "boerse", "klipp", "kontakte", "fahrschule", "garage", "imperium", "maerkte", "action"]) if (await has(`#app-${id}`)) fail(`Baby hat die App „${id}“`);
  await tap("#app-status");
  await page.waitForTimeout(500);
  const segBaby = await text("#seg-leben");
  if (/Finanzen|Börse|Beziehungen|Fahrschule/.test(segBaby)) fail("Leben-Bereich zeigt einem Baby Finanzen/Börse/Beziehungen/Fahrschule: " + segBaby);
  if (!/Übersicht/.test(segBaby)) fail("Leben-Bereich ohne „Übersicht“");
  await shot("alter-2b-leben-baby");
  await tap("#phone-back");
  await page.waitForTimeout(300);
  await tap("#app-karriere");
  await page.waitForTimeout(600);
  const amt = await text("#phone");
  if (await has("#btn-bgform")) fail("Knopf „Bürgergeld-Antrag ausfüllen“ für ein Baby sichtbar");
  if (!/Ab wann darf ich was/.test(amt)) fail("Liste „Ab wann darf ich was?“ fehlt");
  if (!/Kleinkind/.test(amt)) fail("Titel „Kleinkind“ fehlt in der Zukunft-App");
  await shot("alter-3-zukunft");
  await closePhone();

  step("Wohnen: Kinderzimmer ohne Kostgeld und ohne Bewerbungsfragen");
  await openPhone();
  await tap("#app-wohnen");
  await page.waitForTimeout(600);
  const wohnen = await text("#phone");
  if (!/Dein Kinderzimmer/.test(wohnen) || !(await has("#kinderzimmer-hinweis"))) fail("Wohnen: „Dein Kinderzimmer“ fehlt");
  if (/Kostgeld|Bewerbungen/.test(wohnen)) fail("Wohnen: Baby soll Kostgeld zahlen / nach Bewerbungen gefragt werden");
  await shot("alter-3b-kinderzimmer");
  await closePhone();

  step("Jobcenter, Schalter 1: „Bürgergeld erst ab 18“");
  await W("w.teleport(-18, 1.4, 0); w.snapCamera();");
  await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "jobcenter", null, { timeout: 15000 }).catch(() => fail("Jobcenter-Tür nicht erreicht"));
  await page.waitForTimeout(400);
  const vorDerTuer = await text("#w-panel-building");
  if (/Bürgergeld-Antrag/.test(vorDerTuer)) fail("Vor der Jobcenter-Tür gibt es für ein Baby den Knopf „Bürgergeld-Antrag“");
  await shot("alter-4a-tuer");
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "jobcenter", null, { timeout: 15000 }).catch(() => fail("Jobcenter lässt sich nicht betreten"));
  await page.waitForTimeout(500);
  const sch = await W("const p = w.room.points.find((x) => x.id === 'schalter1'); return p && [p.x, p.z];");
  await W("w.player.position.set(a[0], 0, a[1]);", sch);
  await page.waitForSelector("#w-panel-point", { timeout: 8000 }).catch(() => fail("Schalter-Panel fehlt"));
  await page.waitForTimeout(400);
  const nav = await page.evaluate(() => {
    const b = document.querySelector("#w-point-nav");
    return b ? { t: b.textContent, dis: b.disabled } : null;
  });
  if (!nav || !/erst ab 18/.test(nav.t) || !nav.dis) fail("Schalter 1 bietet einem Baby den Bürgergeld-Antrag an: " + JSON.stringify(nav));
  await shot("alter-4-schalter");
  // Auch die E-Taste darf kein Formular öffnen
  await page.keyboard.press("e");
  await page.waitForTimeout(700);
  if (await has('[aria-label="Bürgergeld-Antrag"]')) fail("E-Taste öffnet für ein Baby das Bürgergeld-Formular");
  const t = await toasts();
  if (!/ab 18/i.test(t)) fail("Kein Hinweis „Erst ab 18“: " + t.slice(0, 200));
  await shot("alter-5-hinweis");
  await tap('[aria-label="Bürgergeld-Antrag"] button');

  step("16 Jahre: Liste zeigt, was schon erlaubt ist");
  await tap("#w-exit");
  await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  await run("d.player.alter = 16; d.player.life = { year: 16, done: {}, started: Date.now() };");
  await page.waitForTimeout(600);
  await closeAll();
  await openPhone();
  for (const id of ["bank", "klipp", "garage", "kontakte", "fahrschule"]) if (!(await has(`#app-${id}`))) fail(`16 Jahre: App „${id}“ fehlt`);
  for (const id of ["boerse", "imperium"]) if (await has(`#app-${id}`)) fail(`16 Jahre: App „${id}“ sichtbar (erst ab 18)`);
  await tap("#app-karriere");
  await page.waitForTimeout(600);
  const ok16 = await page.evaluate(() => document.querySelectorAll(".ab-alter.ok").length);
  if (ok16 !== 4) fail(`16 Jahre: ${ok16} statt 4 Stufen als „schon erlaubt“ markiert`);
  if (!/Jugendliche/.test(await text("#phone"))) fail("16 Jahre: Titel „Jugendliche“ fehlt");
  if (/Jugendliche\/r/.test(await text("#hud-player"))) fail("HUD zeigt „Jugendliche/r“ statt „Jugendliche“");
  await page.evaluate(() => document.querySelector(".ab-alter-card")?.scrollIntoView({ block: "center" }));
  await page.waitForTimeout(300);
  await shot("alter-6-sechzehn");
  await closePhone();
  // Auch mit 16 kein Bürgergeld-Knopf vor dem Jobcenter
  await W("w.teleport(-18, 1.4, 0); w.snapCamera();");
  await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "jobcenter", null, { timeout: 15000 }).catch(() => fail("Jobcenter-Tür nicht erreicht (16)"));
  await page.waitForTimeout(400);
  if (/Bürgergeld-Antrag/.test(await text("#w-panel-building"))) fail("16 Jahre: Knopf „Bürgergeld-Antrag“ vor dem Jobcenter");
  await shot("alter-7-tuer-sechzehn");
} catch (e) {
  errors.push("Abbruch: " + e.message);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.join("\n"));
  process.exit(1);
}
console.log(OLD ? "Vorher-Fotos aufgenommen." : "Altersgrenzen-Test bestanden: kein Bürgergeld für Kinder, keine Erwachsenen-Apps, App „Zukunft“, Schalter 1 gesperrt.");
