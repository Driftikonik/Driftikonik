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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
async function dismiss(max = 15) {
  for (let i = 0; i < max; i++) {
    if (await vis("#alert-ok")) { await page.click("#alert-ok"); continue; }
    if (await vis("#pending-ok")) { await page.click("#pending-ok"); continue; }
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
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

try {
await page.goto(url);
await page.waitForSelector("#btn-new");
if (!(await page.textContent("body")).includes("Niyatim")) errors.push("Credit fehlt auf Titelbildschirm");
await shot("01-title");
await page.click("#btn-new");
await page.fill("#c-vorname", "Alex");
await page.fill("#c-nachname", "Weber");
await page.click("#bg-strasse");
await page.click("#diff-normal");
await shot("02-create");
await page.click("#btn-start");
await page.waitForSelector("#nav-leben");
await dismiss();
await shot("03-leben");
if ((await overflow()) > 1) errors.push("Horizontaler Overflow auf Leben: " + (await overflow()));

// Bürgergeld-Antrag korrekt ausfüllen
await page.click("#nav-amt");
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
}
if (s.player.bg.status !== "bewilligt") errors.push("Bürgergeld nach 25 Tagen nicht bewilligt: " + s.player.bg.status);
await page.click("#nav-amt");
await shot("06-amt-bewilligt");
await page.click("#nav-post");
await page.locator(".letter-row").first().click();
await shot("07-brief");
await page.keyboard.press("Escape");

// Alle Bereiche öffnen
for (const tab of ["leben", "amt", "staat", "welt", "post"]) {
  await page.click("#nav-" + tab);
  const segs = await page.locator(".seg-item").count();
  for (let i = 0; i < segs; i++) {
    await page.locator(".seg-item").nth(i).click();
    await page.waitForTimeout(60);
    const o = await overflow();
    if (o > 1) errors.push(`Overflow ${tab}#${i}: ${o}px`);
  }
}
await page.click("#nav-welt");
await page.locator(".seg-item").first().click();
await shot("08-welt");

// Admin über 5× Tippen auf den Entwicklernamen
await page.click("#nav-leben");
for (let i = 0; i < 5; i++) await page.click(".nav-credit");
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
  if (!(await vis(".admin"))) { for (let i = 0; i < 5; i++) await page.click(".nav-credit"); await page.fill("#admin-pw", "nidirab23"); await page.click("#admin-submit"); await page.waitForSelector(".admin"); }
  await page.click("#admin-tab-inspektor");
  await page.click("#admin-p-p");
  await page.selectOption("#admin-rank", String(r));
  await page.click("#admin-close");
  await dismiss();
  for (const tab of ["amt", "staat", "leben"]) {
    await page.click("#nav-" + tab);
    const segs = tab === "staat" ? await page.locator(".seg-item").count() : 1;
    for (let i = 0; i < segs; i++) {
      if (tab === "staat") await page.locator(".seg-item").nth(i).click();
      await page.waitForTimeout(50);
      const o = await overflow();
      if (o > 1) errors.push(`Overflow Rang ${r} ${tab}#${i}: ${o}px`);
    }
  }
  await page.click("#nav-amt");
  if (r === 3 || r === 5 || r === 9) await shot(`10-amt-rang-${r}`);
  for (let k = 0; k < 2; k++) { await page.click("#fab-next"); await dismiss(); }
}
// Rote Warnung an sich selbst
for (let i = 0; i < 5; i++) await page.click(".nav-credit");
await page.fill("#admin-pw", "nidirab23");
await page.click("#admin-submit");
await page.waitForSelector(".admin");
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
for (let i = 0; i < 10; i++) { await page.click("#btn-skip7"); await dismiss(25); }
s = await save();
console.log(`Tag ${s.day}, Rang ${s.player.rank}, Geld ${Math.round(s.player.money)}, Briefe ${s.mail.length}`);
await page.click("#nav-staat");
await shot("13-staat");
} catch (e) { errors.push("ABBRUCH: " + e.message.split("\n")[0]); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, "zz-fail.png") }); }
await browser.close();
if (errors.length) { console.log("FEHLER:\n" + [...new Set(errors)].join("\n")); process.exit(1); }
console.log("Rauchtest bestanden.");
