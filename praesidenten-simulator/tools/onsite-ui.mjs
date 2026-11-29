// Browser-Test „Vor Ort statt Handy“: Der Wocheneinkauf geht nur im Discounter.
// Handy zeigt „Nur vor Ort“ und führt hin; im Laden an den Regalen in den
// Einkaufswagen (3D-Wagen vor der Figur), an der Kasse bezahlen; Laden
// verlassen stellt den Wagen ab; Kochen nur zu Hause.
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
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout, state: "attached" }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
const cartItems = () => W("return w.cartMesh ? w.cartMesh.userData.items.filter((i) => i.visible).length : 0");
// im Raum an eine Stelle stellen und warten, bis die Station ihr Panel zeigt
async function standAt(x, z, label, text) {
  await W("w.player.position.set(a[0], 0, a[1]);", [x, z]);
  if (text) return page.waitForFunction((t) => (document.querySelector("#w-panel-point")?.textContent || "").includes(t), text, { timeout: 8000 }).then(() => true).catch(() => (errors.push(`${label}: Panel „${text}“ fehlt`), false));
  return must("#w-panel-point", label, 8000);
}

try {
  await page.goto(url);
  await page.evaluate((q) => {
    localStorage.setItem("praesim-settings-v1", JSON.stringify({ quality: q, sound: false, music: false }));
    localStorage.setItem("praesim-test", "true");
    localStorage.setItem("praesim-prolog", "1");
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
  await run("d.player.money = 500; d.player.vorrat = 0; d.player.hunger = 60; d.player.energie = 90; d.clock = 10;");
  await W("w.setClock(10);");
  await page.waitForTimeout(400);

  step("Handy: Wocheneinkauf nur vor Ort, „Weg zeigen“ führt zum Discounter");
  // weg von der Haustür (dort gilt man als „zu Hause“)
  await W("w.teleport(0, 20, 0); w.snapCamera();");
  await page.waitForTimeout(600);
  await tap("#btn-phone");
  await must("#phone", "Handy");
  await tap("#app-essen");
  await page.waitForTimeout(500);
  if (!(await has('.action-away[data-onsite="markt"]'))) errors.push("Wocheneinkauf ist am Handy nicht als „Nur vor Ort“ markiert");
  if (!(await has('.action-away[data-onsite="home"]'))) errors.push("Kochen ist am Handy nicht als „Nur vor Ort“ (zu Hause) markiert");
  await shot("o1-handy");
  await page.evaluate(() => document.querySelector('.action-away[data-onsite="markt"] .action-go')?.click());
  await page.waitForTimeout(600);
  if (await has("#phone")) errors.push("„Weg zeigen“ schließt das Handy nicht");
  const wp = await W("return w.wp && w.wp.target");
  if (wp !== "markt") errors.push(`Lichtsäule zeigt nicht zum Discounter (Ziel: ${wp})`);

  step("Discounter betreten");
  await W("w.teleport(58, 3.4, 0); w.snapCamera();");
  await page.waitForFunction(() => (document.querySelector("#w-panel-building")?.textContent || "").includes("Discounter"), null, { timeout: 15000 }).catch(() => errors.push("Discounter-Panel erscheint nicht"));
  await tap("#w-enter");
  await page.waitForFunction(() => window.__praesimWorld.mode === "interior" && window.__praesimWorld.roomId === "markt", null, { timeout: 15000 }).catch(() => errors.push("Discounter lässt sich nicht betreten"));
  await page.waitForTimeout(500);

  step("Regal: Ware in den Einkaufswagen");
  if (await standAt(-5, -0.4, "Regal Frische Lebensmittel", "Frische")) {
    await tap("#w-point-nav");
    await must('#shop[data-mode="regal"]', "Regal-Ansicht");
    if (await has("#shop-pay")) errors.push("Am Regal kann man bezahlen (sollte nur an der Kasse gehen)");
    await tap("#plus-obst");
    await tap("#plus-obst");
    await tap("#plus-brot");
    await page.waitForTimeout(400);
    const n = await cartItems();
    if (n !== 3) errors.push(`3D-Einkaufswagen zeigt ${n} statt 3 Artikel`);
    await shot("o2-regal");
    await tap("#shop-weiter");
    await page.waitForTimeout(300);
    if (SHOTS) {
      // Einkaufswagen von der Seite (nur für die Aufnahme)
      await W("w.player.position.set(-2.8, 0, 1.8); w.player.rotation.y = Math.PI / 2; w.yaw = 0.4; w.pitch = 0.45; w.dist = 4; w.camDist = 4; w.snapCamera();");
      await page.waitForTimeout(700);
      await shot("o2b-wagen");
    }
  }

  step("Kasse: bezahlen, Vorrat steigt");
  const before = await save();
  if (await standAt(4, 5.6, "Kasse", "Kasse")) {
    await shot("o3-wagen");
    await tap("#w-point-nav");
    await must('#shop[data-mode="kasse"]', "Kassen-Ansicht");
    await tap("#shop-pay");
    await page.waitForFunction((v) => (JSON.parse(localStorage.getItem("praesim-save-v3")).player.vorrat || 0) > v, before.player.vorrat || 0, { timeout: 10000 }).catch(() => {});
    const after = await save();
    if (after.player.vorrat !== (before.player.vorrat || 0) + 8) errors.push(`Vorrat ${before.player.vorrat} → ${after.player.vorrat} (erwartet +8)`);
    if (!(Math.abs(before.player.money - after.player.money - 16.47) < 0.02)) errors.push(`Bezahlt ${(before.player.money - after.player.money).toFixed(2)} € statt 16,47 €`);
    if ((await cartItems()) !== 0) errors.push("Einkaufswagen nach dem Bezahlen nicht leer");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }

  step("Laden mit vollem Wagen verlassen: Wagen bleibt im Laden");
  if (await standAt(-0.8, -0.4, "Regal Snacks", "Snacks")) {
    await tap("#w-point-nav");
    await must('#shop[data-mode="regal"]', "Regal Snacks");
    await tap("#plus-chips");
    await page.waitForTimeout(300);
    if ((await cartItems()) !== 1) errors.push("Chips landen nicht im Einkaufswagen");
    await tap("#shop-weiter");
    await page.waitForTimeout(300);
    const m0 = (await save()).player.money;
    await tap("#w-exit");
    await page.waitForFunction(() => window.__praesimWorld.mode === "city", null, { timeout: 10000 }).catch(() => errors.push("Laden verlassen klappt nicht"));
    await page.waitForTimeout(800);
    if ((await cartItems()) !== 0) errors.push("3D-Wagen bleibt nach dem Verlassen an der Figur");
    const toast = await page.evaluate(() => [...document.querySelectorAll("[class*=toast]")].map((x) => x.textContent).join(" | "));
    if (!/Einkaufswagen abgestellt/.test(toast)) errors.push("Kein Hinweis „Einkaufswagen abgestellt“");
    if ((await save()).player.money !== m0) errors.push("Beim Verlassen wurde Geld abgebucht");
  }

  step("Straße: Geldautomat an der Sparkasse – Rechnungen direkt überweisen");
  await run("d.player.money = 500; d.bills.push({ id: 'testbill', from: 'Stadtwerke', title: 'Test-Rechnung', amount: 12.5, issued: d.day, due: d.day + 10, stage: 0, fees: 0, paid: false, key: null });");
  await W("w.teleport(-23.2, -4.6, Math.PI); w.snapCamera();");
  await must('#w-panel-spot[data-kind="atm"]', "Geldautomat-Panel");
  await shot("o4-geldautomat");
  const btn = page.locator("#w-panel-spot button.action-main", { hasText: "überweisen" }).first();
  if (await btn.count()) {
    await btn.evaluate((b) => b.click());
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("praesim-save-v3")).bills.find((b) => b.id === "testbill")?.paid, null, { timeout: 8000 }).catch(() => errors.push("Rechnung am Geldautomaten nicht bezahlt"));
  } else errors.push("Knopf „Rechnungen überweisen“ fehlt am Geldautomaten");

  step("Straße: Parkbank am See und Mülleimer");
  await W("w.teleport(12.4, 52.8, Math.PI); w.snapCamera();");
  await must('#w-panel-spot[data-kind="bank"]', "Parkbank-Panel");
  await W("w.teleport(6, 44.8, Math.PI); w.snapCamera();");
  await must('#w-panel-spot[data-kind="pfand"]', "Mülleimer-Panel");

  step("Kochen geht zu Hause");
  await run("d.player.vorrat = 3; d.player.hunger = 40;");
  await W("w.teleport(-18, 35.5, Math.PI); w.snapCamera();");
  await page.waitForTimeout(800);
  await tap("#btn-phone");
  await must("#phone", "Handy zu Hause");
  await tap("#app-essen");
  await page.waitForTimeout(500);
  if (await has('.action-away[data-onsite="home"]')) errors.push("Kochen gilt vor der eigenen Haustür nicht als „zu Hause“");
  await tap("#phone-close");
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n").slice(0, 3).join(" / "));
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Vor Ort statt Handy: alles in Ordnung.");
