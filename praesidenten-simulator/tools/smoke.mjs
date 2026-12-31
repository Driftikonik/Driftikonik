// Browser-Rauchtest (Handy-Viewport): Titel → Charakter → Antrag → Tage → Ränge → Admin → Warnung.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as D from "../src/data.js";
import { fmtDate } from "../src/util.js";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = process.env.SHOTS || "";
const url = "file://" + path.join(root, "dist/pwa/index.html");

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// Handy im Querformat (das Spiel ist fest auf Querformat ausgelegt)
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = [];
page.setDefaultTimeout(25000);
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
async function dismiss(max = 15) {
  for (let i = 0; i < max; i++) {
    if (await vis("#alert-ok")) { await page.click("#alert-ok"); continue; }
    if (await vis("#pending-ok")) { await page.click("#pending-ok"); continue; }
    if (await vis("#promo-ok")) { await page.click("#promo-ok"); continue; }
    if (await vis("#w-prolog")) { await page.click("#w-prolog"); await page.waitForTimeout(600); continue; }
    if (await vis("#tut-skip")) { await page.click("#tut-skip"); continue; }
    if (await vis("#dynasty-stay")) { await page.click("#dynasty-stay"); continue; }
    if (await vis(".choice")) { await page.locator(".choice").first().click(); continue; }
    if (await vis("fieldset.quiz")) {
      const n = await page.locator("fieldset.quiz").count();
      for (let q = 0; q < n; q++) await page.locator(`#q${q}-1`).check();
      await page.getByText("Antworten abgeben").click();
      continue;
    }
    break;
  }
}
const save = async () => (await page.waitForTimeout(650), page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3"))));
const W = (src, a) => page.evaluate(([x, y]) => new Function("w", "a", x)(window.__praesimWorld, y), [src, a]);
// Behördengang vor Ort (Unterlagen nachreichen geht nicht mehr übers Handy): zum Jobcenter,
// hinein, am Schalter die Aktion wählen und die Stationen (Nummer, Warten, Schalter) erledigen
async function jobcenterVisit(act) {
  if (await vis("#phone-close")) await page.click("#phone-close");
  await page.waitForTimeout(300);
  if (await W("return w.mode === 'interior'")) {
    await page.evaluate(() => document.querySelector("#w-exit")?.click());
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  }
  // Ein neuer Tag beginnt um 7:00, das Jobcenter öffnet um 7:30. Vorher kam der Test direkt nach
  // „Tag beenden“ um 7:00 an, fand verschlossene Türen und verpasste die Frist – das fiel nur auf,
  // wenn das Jobcenter zufällig (~22 %) Unterlagen nachforderte. Wie ein Spieler bis zur Öffnung warten.
  await W("if (w.hours < 7.75) w.setClock(8);");
  // Unter hoher Last kann das „Guten Morgen“ (Aufwachen vor der Haustür) erst nach dem Sprung zum
  // Jobcenter greifen: dann stand die Figur wieder vor der Wohnung, „E“ öffnete die Wohnung und die
  // Frist verstrich Tag für Tag. Darum prüfen, ob die Figur wirklich vor dem Jobcenter steht, sonst erneut.
  let there = false;
  for (let k = 0; k < 4 && !there; k++) {
    if (await W("return w.mode === 'interior'")) {
      await page.evaluate(() => document.querySelector("#w-exit")?.click());
      await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
    }
    await W("w.teleport(-18, 1.4, 0); w.snapCamera();");
    there = await page.waitForFunction(() => window.__praesimWorld.nearby?.().near === "jobcenter", null, { timeout: 5000 }).then(() => true).catch(() => false);
    if (there) {
      await page.keyboard.press("e");
      there = await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "jobcenter", null, { timeout: 15000 }).then(() => true).catch(() => false);
      // vor dem Jobcenter, aber nicht hineingekommen und auch nirgends sonst drin: geschlossen (z. B. Wochenende)
      if (!there && (await W("return w.mode === 'city'"))) return false;
    }
    if (!there) console.log(`Jobcenter-Gang Versuch ${k + 1} misslungen:`, JSON.stringify(await W("const p = w.player.position; return { mode: w.mode, room: w.roomId, x: Math.round(p.x), z: Math.round(p.z), near: w.nearby?.().near || null, h: +w.hours.toFixed(2) }")));
  }
  if (!there) return false;
  await page.waitForTimeout(400);
  const xy = await W("const p = w.room.points.find((x) => x.id === 'schalter1'); return p && [p.x, p.z];");
  await W("w.player.position.set(a[0], 0, a[1]);", xy);
  await page.waitForSelector("#w-panel-point", { timeout: 8000 }).catch(() => {});
  if (!(await page.locator(`[data-act="${act}"]`).count())) await page.evaluate(() => document.querySelector("#w-more")?.click());
  await page.waitForSelector(`[data-act="${act}"]`, { timeout: 8000 }).catch(() => {});
  await page.evaluate((a) => document.querySelector(`[data-act="${a}"]`)?.click(), act);
  await page.waitForFunction(() => !!window.__praesimWorld.shift, null, { timeout: 8000 }).catch(() => {});
  for (let k = 0; k < 8 && (await W("return !!w.shift")); k++) {
    const t = await W("const S = w.shift; const x = S.tasks[S.i]; return S.stage ? x.b : x.a;");
    await W("w.player.position.set(a[0], 0, a[1]);", t);
    await page.waitForTimeout(200);
    await page.keyboard.press("e");
    await page.waitForFunction(() => { const S = window.__praesimWorld.shift; return !S || !S.working; }, null, { timeout: 15000 }).catch(() => {});
  }
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector("#w-exit")?.click());
  await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => {});
  return true;
}
// Navigation: Apps im Ingame-Handy (Handy bei Bedarf öffnen), "stadt" schließt das Handy
async function nav(tab) {
  // Angebot zum Generationswechsel (nach Amtsverlust) ablehnen und weiterspielen
  if (await vis("#dynasty-stay")) await page.click("#dynasty-stay");
  if (tab === "stadt") {
    if (await vis("#phone-close")) await page.click("#phone-close");
    return;
  }
  if (!(await vis("#nav-" + tab))) await page.click("#btn-phone");
  await page.click("#nav-" + tab);
}
async function openAdmin() {
  await nav("stadt");
  await page.click("#btn-menu");
  await page.click("#menu-admin");
  if (await vis("#admin-pw")) {
    await page.fill("#admin-pw", "nidirab23");
    await page.click("#admin-submit");
  }
  await page.waitForSelector(".admin");
}
// Prüft, ob das letzte Element des Inhalts nach ganz unten scrollbar ist und nicht vom Dock verdeckt wird
async function bottomClear(label) {
  const r = await page.evaluate(() => {
    const body = document.querySelector(".phone-body");
    if (!body) return null;
    body.scrollTop = body.scrollHeight;
    const foot = body.querySelector(".credits-foot");
    const bar = document.querySelector(".phone-day");
    if (!foot || !bar) return null;
    return { foot: foot.getBoundingClientRect().bottom, bar: bar.getBoundingClientRect().top };
  });
  if (r && r.foot > r.bar + 0.5) errors.push(`${label}: Inhalt endet ${Math.round(r.foot - r.bar)} px unter der Tagesleiste`);
}
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

try {
await page.goto(url);
await page.waitForSelector("#btn-new");
if (!(await page.textContent("body")).includes("Niyadim")) errors.push("Credit fehlt auf Titelbildschirm");
await shot("01-title");
await page.click("#btn-new");
// Erwachsenen-Start „Ganz unten“ (Standard ist seit 1.5 der Start bei 0 Jahren)
await page.click("#bio-unten");
await page.fill("#c-vorname", "Alex");
await page.fill("#c-nachname", "Weber");
await page.click("#bg-strasse");
await page.click("#diff-normal");
await shot("02-create");
await page.click("#btn-start");
await page.waitForSelector("#btn-phone");
await page.waitForSelector("#loading", { state: "detached", timeout: 30000 }).catch(() => errors.push("Ladebildschirm verschwindet nicht"));
// Prolog-Kameraflug (Spiel ohne Testmodus): erscheint kurz nach dem Laden, dann überspringen
await page.waitForSelector("#w-prolog", { timeout: 15000 }).catch(() => errors.push("Prolog-Kameraflug startet nicht"));
await dismiss();
await page.waitForSelector("#tut-skip", { timeout: 8000 }).catch(() => {});
await dismiss();
for (const sel of ["#hud-player", "#hud-quest", "#btn-phone", "#fab-next", "#btn-menu"]) if (!(await vis(sel))) errors.push("HUD-Element fehlt: " + sel);
// Startansicht ist die 3D-Stadt
if (!(await vis("#world3d"))) errors.push("Startansicht ist nicht die 3D-Stadt");
await page.waitForTimeout(600);
await shot("03a-stadt");
await nav("leben");
await shot("03-leben");
if ((await overflow()) > 1) errors.push("Horizontaler Overflow auf Leben: " + (await overflow()));

// Bürgergeld-Antrag korrekt ausfüllen
await nav("amt");
await page.click("#btn-bgform");
await page.waitForTimeout(700);
let s = await save();
const p = s.player, d = p.docs, H = D.HOUSING[p.housing];
await page.fill("#bg-nachname", p.nachname);
await page.fill("#bg-vorname", p.vorname);
await page.fill("#bg-geburtsdatum", d.geburtsdatum);
await page.fill("#bg-strasse", d.strasse);
await page.fill("#bg-plz", d.plz);
await page.fill("#bg-ort", d.ort);
await page.selectOption("#bg-familienstand", d.familienstand);
await page.fill("#bg-staat", "deutsch");
await page.fill("#bg-steuerId", d.steuerId);
await page.click("#btn-docs");
await shot("04-form");
await page.click("#bg-next");
await page.selectOption("#bg-wohnart", H.wohnart);
if (H.kalt) { await page.fill("#bg-kaltmiete", String(H.kalt)); await page.fill("#bg-nebenkosten", String(H.nk)); }
await page.click("#bg-next");
await page.fill("#bg-kontostand", String(Math.round(p.money)));
await page.fill("#bg-vermoegen", "0");
await page.click("#bg-next");
await page.fill("#bg-einkommen", "0");
await page.fill("#bg-iban", d.iban);
await page.fill("#bg-kontoinhaber", `${p.vorname} ${p.nachname}`);
await page.click("#bg-next");
for (const k of ["anl_ausweis", "anl_kontoauszuege", "erwerbsfaehig", "wahrheit"]) await page.check("#bg-" + k);
if (H.kalt) { await page.check("#bg-anl_mietvertrag"); await page.check("#bg-anl_nk"); }
await page.fill("#bg-ortDatum", `Kesselbach, ${fmtDate(s.day)}`);
await page.fill("#bg-unterschrift", `${p.vorname} ${p.nachname}`);
await shot("05-form-sign");
await page.click("#bg-submit");
await page.waitForTimeout(700);
s = await save();
if (s.player.bg.status !== "eingereicht") errors.push("Antrag nicht eingereicht: " + s.player.bg.status + " " + JSON.stringify(s.player.bg.errors));
if (s.player.bg.errors.length) errors.push("Korrekter Antrag hat Fehler: " + JSON.stringify(s.player.bg.errors));

// Tage vergehen lassen, bis bewilligt
for (let i = 0; i < 25; i++) {
  await page.click("#fab-next");
  await dismiss();
  s = await save();
  if (s.player.bg.status === "bewilligt") break;
  if (s.player.bg.status === "nachforderung" && s.player.bg.routine) {
    // Jobcenter hat werktags geöffnet: an Wochenenden erst weiterspielen
    if (await jobcenterVisit("bg_nachreichen")) await dismiss();
  }
}
if (s.player.bg.status !== "bewilligt") errors.push("Bürgergeld nach 25 Tagen nicht bewilligt: " + s.player.bg.status + (s.player.bg.reason ? ` (${s.player.bg.reason})` : "") + " · Verlauf: " + JSON.stringify((s.player.bg.history || []).slice(0, 4)) + " · Unterlage: " + (s.player.bg.routine || "–"));
await nav("amt");
await shot("06-amt-bewilligt");
await nav("post");
await page.locator(".letter-row").first().click();
await shot("07-brief");
await page.keyboard.press("Escape");

// Alle Bereiche öffnen
for (const tab of ["leben", "amt", "staat", "welt", "post"]) {
  await nav(tab);
  const segs = await page.locator(".seg-item").count();
  for (let i = 0; i < segs; i++) {
    await page.locator(".seg-item").nth(i).click();
    await page.waitForTimeout(60);
    const o = await overflow();
    if (o > 1) errors.push(`Overflow ${tab}#${i}: ${o}px`);
  }
}
await nav("welt");
await page.locator(".seg-item").first().click();
await shot("08-welt");

// Admin über 5× Tippen auf den Entwicklernamen
await nav("leben");
await nav("stadt");
await page.click("#btn-menu");
await page.click("#menu-admin");
await page.waitForSelector("#admin-pw");
await page.fill("#admin-pw", "falsch");
await page.click("#admin-submit");
if (await vis(".admin")) errors.push("Admin öffnet mit falschem Passwort!");
await page.fill("#admin-pw", "nidirab23");
await page.click("#admin-submit");
await page.waitForSelector(".admin");
await shot("09-admin");
// Jeden Rang einmal rendern
for (let r = 0; r <= 9; r++) {
  if (!(await vis(".admin"))) await openAdmin();
  await page.click("#admin-tab-inspektor");
  await page.click("#admin-p-p");
  await page.selectOption("#admin-rank", String(r));
  await page.click("#admin-close");
  await dismiss();
  for (const tab of ["amt", "staat", "leben"]) {
    await nav(tab);
    const segs = tab === "staat" ? await page.locator(".seg-item").count() : 1;
    for (let i = 0; i < segs; i++) {
      if (tab === "staat") await page.locator(".seg-item").nth(i).click();
      await page.waitForTimeout(50);
      const o = await overflow();
      if (o > 1) errors.push(`Overflow Rang ${r} ${tab}#${i}: ${o}px`);
    }
  }
  await nav("amt");
  await bottomClear(`Rang ${r} Amt`);
  if (r === 3 || r === 5 || r === 9) await shot(`10-amt-rang-${r}`);
  for (let k = 0; k < 2; k++) { await page.click("#fab-next"); await dismiss(); }
}
// Schnellsteuerung: Werte setzen, fixieren, Krise, Vorspulen, Speichern
for (let i = 0; i < 5; i++) await page.click(".nav-credit");
await page.waitForSelector(".admin");
await shot("11a-admin-schnell");
await page.fill("#n-zufriedenheit-num", "77");
await page.press("#n-zufriedenheit-num", "Enter");
await page.click("#n-zufriedenheit-lock");
await page.fill("#n-inflation-num", "4,5");
await page.press("#n-inflation-num", "Enter");
// Läuft die Energiekrise zufällig schon, ist der Knopf gesperrt (dann ist sie ja aktiv)
const crisisKnopf = await page.evaluate(() => {
  const b = document.querySelector("#adm-crisis-energie");
  if (b && !b.disabled) b.click();
  return b ? (b.disabled ? "schon aktiv" : "ausgelöst") : "fehlt";
});
if (crisisKnopf === "fehlt") errors.push("Krisen-Knopf fehlt");
await page.click("#adm-skip-1");
// Geld erst nach dem übersprungenen Tag setzen (an Zahltagen kommt sonst das Gehalt dazu)
await page.fill("#q-money-num", "250000");
await page.press("#q-money-num", "Enter");
await page.click("#adm-save-now");
s = await save();
if (s.nation.zufriedenheit !== 77) errors.push("Fixierte Zufriedenheit nicht 77: " + s.nation.zufriedenheit);
if (!s.adminLocks || s.adminLocks.zufriedenheit !== 77) errors.push("Fixierung nicht gespeichert");
if (Math.abs(s.player.money - 250000) > 2000) errors.push("Geld nicht gesetzt: " + s.player.money + " · Tag " + s.day + " · " + s.log.slice(0, 8).map((l) => l.text).join(" | "));
if (!s.crises.some((c) => c.type === "energie")) errors.push("Krise nicht ausgelöst");
// Rote Warnung an sich selbst
await page.click("#admin-tab-warnung");
await page.selectOption("#warn-target", "p");
await shot("11-admin-warn");
const before = (await save()).player.ansehen;
await page.click("#admin-send");
await page.waitForSelector("#alert-ok", { timeout: 3000 }).catch(() => errors.push("Warn-Overlay erscheint nicht"));
await shot("12-alert");
await page.click("#alert-ok");
const after = (await save()).player.ansehen;
if (!(after < before || before <= 0)) errors.push(`Ansehen sank nicht durch Warnung (${before} → ${after})`);
// Warnung an alle
await page.selectOption("#warn-target", "all");
await page.click("#admin-send");
await dismiss();
await page.click("#admin-close").catch(() => {});
// Langlauf: 10 × 7 Tage
for (let i = 0; i < 10; i++) { await dismiss(25); await page.click("#btn-skip7"); await dismiss(25); }
s = await save();
console.log(`Tag ${s.day}, Rang ${s.player.rank}, Geld ${Math.round(s.player.money)}, Briefe ${s.mail.length}`);
await nav("staat");
await page.click("#seg-staat .seg-item >> nth=0");
const tiles = await page.locator(".tiles .tile").count();
const cols = await page.evaluate(() => getComputedStyle(document.querySelector(".tiles")).gridTemplateColumns.split(" ").length);
if (tiles < 14 || cols !== 2) errors.push(`Kennzahlen-Raster: ${tiles} Kacheln, ${cols} Spalten`);
await page.evaluate(() => window.scrollTo(0, 0));
await shot("13-staat");
await bottomClear("Staat Lage");
} catch (e) { errors.push("ABBRUCH: " + e.message.split("\n").slice(0, 3).join(" / ") + " @ " + (e.stack.split("\n").find((l) => l.includes("smoke.mjs")) || "")); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "zz-fail.png") }); }
await browser.close();
if (errors.length) { console.log("FEHLER:\n" + [...new Set(errors)].join("\n")); process.exit(1); }
console.log("Rauchtest bestanden.");
