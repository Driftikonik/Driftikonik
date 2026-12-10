// Browser-Test Modul 8 (Querformat): Handy-Apps Kleidung, Haustier,
// Imperium, Märkte, Bote & FM, Erfolge (3D-Regal), Action; Hund folgt in 3D,
// Leibwächter, Outfit an der Figur, Selfie-Modus, Linienbusse im Verkehr.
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
const openApp = async (id) => {
  if (!(await vis(".phone-open, #phone .app-ico"))) await page.keyboard.press("m");
  await page.waitForTimeout(250);
  if (!(await vis("#app-" + id))) {
    // zurück zum Home-Bildschirm des Handys
    const back = page.locator(".phone-back, [aria-label='Zurück']").first();
    if (await back.count()) await back.click().catch(() => {});
    await page.waitForTimeout(250);
  }
  await page.click("#app-" + id);
  await page.waitForTimeout(400);
};
const closePhone = async () => {
  await page.keyboard.press("m");
  await page.waitForTimeout(300);
};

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
  await run("d.player.alter = 30; d.player.money = 400000; d.player.energie = 100; d.player.rank = 6; d.player.housing = 'villa';");
  await page.waitForTimeout(800);
  await dismiss();

  step("Linienbusse fahren im Verkehr");
  const buses = await W("return w.traffic.buses.length");
  if (buses < 2) errors.push(`Nur ${buses} Linienbusse`);
  const bx0 = await W("return w.traffic.buses[0].pos");
  await page.waitForTimeout(1500);
  const bx1 = await W("return w.traffic.buses[0].pos + w.traffic.buses[0].wait * 0");
  if (bx0 === bx1 && !(await W("return w.traffic.buses[0].wait > 0"))) errors.push("Bus bewegt sich nicht");

  step("Kleidung: Business-Anzug kaufen, Figur trägt ihn");
  await openApp("kleidung");
  await must("#wardrobe", "Kleiderschrank");
  await page.click("#buy-business");
  await page.waitForTimeout(800);
  if ((await save()).player.outfit !== "business") errors.push("Outfit nicht gespeichert");
  const wear = await W("return JSON.stringify(w.playerOpts.look.wear || null)");
  if (!/"suit":true/.test(wear)) errors.push("3D-Figur trägt keinen Anzug");
  await shot("x1-kleidung");

  step("Haustier: Hund adoptieren, folgt in 3D");
  await openApp("haustier");
  await page.fill("#pet-name", "Bello");
  await page.click("#adopt-hund");
  await page.waitForTimeout(600);
  await must("#pet-status", "Haustier-Status");
  await closePhone();
  await page.waitForTimeout(600);
  const dog = await W("return w.dog ? { vis: w.dog.mesh.visible, d: Math.hypot(w.dog.mesh.position.x - w.player.position.x, w.dog.mesh.position.z - w.player.position.z) } : null");
  if (!dog) errors.push("Kein Hund in der 3D-Welt");
  else if (dog.d > 4) errors.push(`Hund zu weit weg (${dog.d.toFixed(1)} m)`);
  // ein Stück laufen: Hund folgt
  await W("w.teleport(w.player.position.x + 6, w.player.position.z, Math.PI / 2);");
  // der Hund läuft hinterher (im Software-Renderer langsamer, daher warten)
  await page.waitForFunction(() => { const w = window.__praesimWorld; return Math.hypot(w.dog.mesh.position.x - w.player.position.x, w.dog.mesh.position.z - w.player.position.z) < 2.4; }, null, { timeout: 12000 }).catch(() => {});
  const dog2 = await W("return Math.hypot(w.dog.mesh.position.x - w.player.position.x, w.dog.mesh.position.z - w.player.position.z)");
  if (dog2 > 2.4) errors.push(`Hund folgt nicht (${dog2.toFixed(1)} m)`);
  await W("w.yaw = w.player.rotation.y + Math.PI * 0.75; w.snapCamera();");
  await page.waitForTimeout(400);
  await shot("x2-hund");

  step("Action: Leibwächter, Rivale, Polizei");
  await openApp("action");
  await must("#rival-stats", "Rivale");
  await page.click("#guards");
  await page.waitForTimeout(500);
  await run("d.player.wanted = 2;");
  await page.waitForTimeout(400);
  if (!(await vis("#wanted-stars"))) errors.push("Fahndungssterne fehlen");
  await page.click("#surrender");
  // der Spielstand wird verzögert gespeichert: unter Last darauf warten
  await page.waitForFunction(() => !JSON.parse(localStorage.getItem("praesim-save-v3")).player.wanted, null, { timeout: 10000 }).catch(() => {});
  if ((await save()).player.wanted) errors.push("Stellen setzt Fahndung nicht zurück");
  await shot("x3-action");
  await closePhone();
  await page.waitForTimeout(800);
  const guards = await W("return (w.guards || []).length");
  if (guards !== 2) errors.push(`Leibwächter in 3D: ${guards}`);

  step("Imperium: Firma kaufen, Tresor, Talente");
  await openApp("imperium");
  await page.click("#buy-firm-kiosk");
  await page.waitForTimeout(400);
  await page.locator("#seg-imperium button", { hasText: "Tresor" }).click();
  await page.fill("#safe-amount", "50");
  await page.click("#gold-buy");
  await page.waitForTimeout(400);
  await page.locator("#seg-imperium button", { hasText: "Handwerk" }).click();
  await page.click("#learn-maler");
  // gespeichert wird verzögert – auf den Spielstand warten, statt fest zu schlafen
  await page.waitForFunction(() => {
    const p = JSON.parse(localStorage.getItem("praesim-save-v3")).player;
    return (p.firms || []).length && p.safe?.gold >= 50 && p.skills?.maler >= 1;
  }, null, { timeout: 10000 }).catch(() => {});
  const s1 = await save();
  if (!(s1.player.firms || []).length) errors.push("Firma nicht gekauft");
  if (!(s1.player.safe?.gold >= 50)) errors.push("Gold nicht im Tresor");
  if (!(s1.player.skills?.maler >= 1)) errors.push("Talent nicht gelernt");
  await shot("x4-imperium");

  step("Märkte, Bote & FM, Erfolge");
  await openApp("maerkte");
  await must("#auctions", "Auktionshaus");
  await openApp("bote");
  await must("#bote", "Kesselbacher Bote");
  await page.click("#radio-news");
  await page.waitForTimeout(300);
  const said = await page.evaluate(() => (window.__praesimSay || []).map((x) => x.text || x));
  if (!said.some((t) => /Kesselbach FM/.test(t))) errors.push("Radio-Nachrichten nicht gesprochen");
  await shot("x5-bote");
  await openApp("erfolge");
  await must("#trophy-3d", "3D-Trophäenregal");
  await page.waitForTimeout(900);
  const got = Object.keys((await save()).trophies || {}).length;
  if (got < 3) errors.push(`Nur ${got} Erfolge freigeschaltet`);
  await shot("x6-erfolge");
  await closePhone();

  step("Selfie-Modus");
  await page.waitForTimeout(400);
  await page.click("#w-selfie");
  await must("#w-shutter", "Auslöser");
  await page.waitForTimeout(600);
  await shot("x7-selfie");
  await page.click("#w-shutter");
  await must("#w-selfie-prev img", "Selfie-Vorschau");
  const f0 = (await save()).player.followers || 0;
  await page.click("#w-selfie-post");
  // Spielstand wird 500 ms nach jeder Änderung gespeichert – unter Last etwas später
  let f1 = f0;
  for (let i = 0; i < 20 && f1 <= f0; i++) {
    await page.waitForTimeout(200);
    f1 = (await save()).player.followers || 0;
  }
  if (!(f1 > f0)) errors.push("Selfie bringt keine Follower");
  if (await W("return !!w.selfie")) errors.push("Selfie-Modus bleibt aktiv");
} catch (e) {
  errors.push("Abbruch: " + e.message.split("\n")[0]);
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + errors.map((e) => " - " + e).join("\n"));
  process.exit(1);
}
console.log("Modul 8 im Browser: alles in Ordnung.");
