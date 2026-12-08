// Browser-Test der neuen Spielfunktionen (PC, Tastatur):
// Online-Fallback, Autohaus + Fahren mit Eskorte, Gespräche, Pressekonferenz,
// Marktplatz-Rede, Gesetzesfolgen/Wetter in 3D, Renovierung mit Minispiel,
// Nebenjob-Minispiel, Generationswechsel, zehn Live-Admin-Werkzeuge.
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
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => m.type() === "error" && !/fonts\.g|ERR_|net::|Failed to load resource/.test(m.text()) && errors.push("console: " + m.text()));
const shot = async (n) => SHOTS && (await page.screenshot({ path: path.join(SHOTS, n + ".png") }));
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("praesim-save-v3")));
const run = (fn, arg) => page.evaluate(([src, a]) => window.__praesimRun((d) => new Function("d", "a", src)(d, a)), [fn, arg]);
const W = (fn, arg) => page.evaluate(([src, a]) => new Function("w", "a", src)(window.__praesimWorld, a), [fn, arg]);
const mode = () => page.getAttribute("#world3d", "data-mode");
const vis = async (sel) => (await page.locator(sel).count()) > 0 && (await page.locator(sel).first().isVisible());
const must = async (sel, label, timeout = 15000) => page.waitForSelector(sel, { timeout }).then(() => true).catch(() => (errors.push(`${label}: ${sel} fehlt`), false));
// wartet, bis der (verzögert gespeicherte) Spielstand eine Bedingung erfüllt
const saved = (cond, label) => page.waitForFunction((c) => new Function("s", "return " + c)(JSON.parse(localStorage.getItem("praesim-save-v3"))), cond, { timeout: 8000 }).then(() => true).catch(() => (errors.push(label), false));
const tp = (x, z, ry = 0) => W("w.teleport(a[0], a[1], a[2]); w.snapCamera();", [x, z, ry]);
const closeModal = async () => {
  if (!(await vis(".modal-back"))) return;
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  if (await vis(".modal-back")) await page.locator('.modal-back button[aria-label="Schließen"]').first().click().catch(() => {});
  await page.waitForTimeout(250);
};
async function dismiss() {
  for (let i = 0; i < 14; i++) {
    if (await vis("#alert-ok")) await page.click("#alert-ok");
    else if (await vis("#pending-ok")) await page.click("#pending-ok");
    else if (await vis("#promo-ok")) await page.click("#promo-ok");
    else if (await vis(".choice")) await page.locator(".choice").first().click();
    else if (await vis("#dynasty-stay")) await page.click("#dynasty-stay");
    else break;
    await page.waitForTimeout(250);
  }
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
// Erwachsenen-Start (Standard ist seit 1.5 der Start bei 0 Jahren)
await page.click("#bio-unten");
await page.click("#btn-start");
await page.waitForSelector("#loading", { state: "detached", timeout: 60000 });
await page.waitForFunction(() => window.__praesimWorld?.time > 0.4, null, { timeout: 60000 });
if (await vis("#tut-skip")) await page.click("#tut-skip");
await page.waitForTimeout(600);
await dismiss();

step("Online-Modus ohne Konfiguration = Offline mit KI");
await page.keyboard.press("m");
await page.click("#app-online");
await must("#online-app", "Online-App");
const badge = await page.textContent("#net-badge").catch(() => "");
if (!/Offline/.test(badge)) errors.push(`Online-Badge zeigt „${badge}“ statt Offline`);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

step("Autohaus: Staatskarosse kaufen");
await run("d.player.money = 400000; d.player.party = 'SU'; d.player.energie = 100;");
await run("d.player.rank = 9; d.nation.praesidentId = 'p';");
await page.waitForTimeout(900);
await dismiss();
await page.waitForTimeout(400);
await tp(58, 49.6, Math.PI);
await must("#w-panel-building", "Autohaus-Eingang");
await page.click("#w-enter");
await must("#autohaus", "Autohaus-Fenster");
await shot("f1-autohaus");
await page.click("#car-buy-staat");
await saved("(s.player.garage || []).some((c) => c.model === 'staat')", "Staatskarosse nicht in der Garage");
await closeModal();
await page.waitForTimeout(600);
const esc = await W("return w.car ? w.car.escort.length : -1");
if (esc !== 3) errors.push(`Eskorte fehlt (${esc})`);

step("Einsteigen, fahren, Eskorte folgt, aussteigen");
await tp(-7.6 - 2.4, 31.2, 0);
await must("#w-panel-car", "Einsteigen-Knopf");
await page.keyboard.press("e");
await page.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "drive", null, { timeout: 8000 }).catch(() => errors.push("E startet das Fahren nicht"));
// Passanten kurz aus dem Weg (das Auto hält sonst korrekt vor ihnen an)
await W("for (const n of w.crowd) { n.wait = 99; n.mesh.visible = false; } for (const n of w.npcs.values()) { n.wait = 99; n.mesh.visible = false; }");
const z0 = await W("return w.car.z");
const e0 = await W("return w.car.escort[2].mesh.position.z");
await page.keyboard.down("w");
await page.waitForFunction(() => window.__praesimWorld.car.speed > 4, null, { timeout: 15000 }).catch(() => {});
const sp = Number(await page.textContent("#w-speed").catch(() => "0").then((t) => parseInt(t)));
await page.keyboard.up("w");
await shot("f2-fahren");
const z1 = await W("return w.car.z");
const e1 = await W("return w.car.escort[2].mesh.position.z");
if (!(z1 > z0 + 1.5)) errors.push(`Auto fährt nicht (${z0} → ${z1})`);
if (!(sp > 5)) errors.push(`Tacho zeigt ${sp} km/h`);
if (!(e1 > e0 + 1)) errors.push("Eskorte folgt nicht");
await page.waitForTimeout(1500);
if (await vis("#w-park-home")) await page.click("#w-park-home");
else await page.keyboard.press("e");
await page.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "city", null, { timeout: 8000 }).catch(() => errors.push("Aussteigen klappt nicht"));

step("Gespräch mit einem Mitspieler");
// einen Mitspieler auf einen freien Gehweg stellen (an Türen hat der Eingang Vorrang)
const bot = await W("for (const [id, n] of w.npcs) if (!w.hiddenNpc.has(id) && !n.sick) { n.path = []; n.wait = 60; n.mesh.visible = true; n.mesh.position.set(5.2, 0, 20); return { id, x: 5.2, z: 20 }; } return null;");
if (bot) {
  await tp(bot.x, bot.z + 1.3, Math.PI);
  await page.waitForTimeout(600);
  if (await vis("#w-talk-bot")) {
    await page.click("#w-talk-bot");
    await must("#talk", "Dialogfenster");
    for (let i = 0; i < 4 && (await vis("#talk-opt-0")); i++) {
      await page.click("#talk-opt-0");
      await page.waitForTimeout(250);
    }
    await shot("f3-gespraech");
    await must("#talk-done", "Gespräch-beenden-Knopf");
    await page.click("#talk-done").catch(() => {});
  } else errors.push("Kein Gesprächs-Knopf beim Mitspieler");
} else errors.push("Kein sichtbarer Mitspieler");
await saved("Object.keys(s.today || {}).some((k) => k.startsWith('talk_'))", "Gespräch wurde nicht gezählt");

step("Live-Pressekonferenz");
await tp(-58, 35.3, Math.PI);
await must("#w-press", "Pressekonferenz-Knopf");
await page.click("#w-press");
await must("#press-start", "Pressekonferenz-Start");
await page.click("#press-start");
for (let i = 0; i < 4; i++) {
  await page.waitForSelector("#press-a-s", { timeout: 8000 }).catch(() => {});
  if (i === 1) await shot("f4-presse");
  await page.click("#press-a-s").catch(() => {});
  await page.waitForTimeout(1300);
}
await must("#press-headline", "Schlagzeile");
const headline = (await page.textContent("#press-headline").catch(() => "")).trim();
await page.click("#press-done").catch(() => {});
await page.waitForFunction((h) => (JSON.parse(localStorage.getItem("praesim-save-v3")).news || []).some((n) => n.text === h), headline, { timeout: 8000 }).catch(() => errors.push("Schlagzeile der Pressekonferenz fehlt in den News: " + headline));
if (!(await save()).today?.presse_konferenz) errors.push("Pressekonferenz nicht gezählt");

step("Wahlkampf auf dem Marktplatz");
await tp(-58, 56, 0);
await must("#w-panel-building", "Marktplatz-Panel");
await page.click("#w-enter");
await must("#rally-setup", "Rednerpult-Knopf");
await page.click("#rally-setup");
await must("#rally-gift-wurst", "Wahlgeschenke");
await page.click("#rally-gift-wurst");
for (const k of ["miete", "freibad", "buerokratie"]) {
  await page.click(`#rally-topic-${k}`);
  await page.waitForTimeout(500);
}
await must("#rally-react", "Reaktion der Menge");
const crowd = await W("return w.fx.rallyPeople.length");
if (!(crowd > 5)) errors.push(`Kein Publikum in 3D (${crowd})`);
await shot("f5-kundgebung");
await page.click("#rally-finish");
await must("#rally-close", "Rede-Ergebnis");
await page.click("#rally-close");

step("Gesetzesfolgen und Wetter in 3D");
await run("d.nation.est = 38; d.nation.bgSatz = 480; d.laws.sicherheit = { active: true }; d.laws.klima = { active: true }; d.nation.zufriedenheit = 22; d.weather = { type: 'regen', day: d.day, admin: true, until: d.day + 2 };");
await page.waitForTimeout(900);
const fx = await W("return { demo: w.fx.demoPeople.length, police: w.fx.patrols.length, ev: w.fx.layers.ev?.children.length || 0, litter: w.fx.layers.litter?.children.length || 0, rain: !!w.fx.rain }");
if (!(fx.demo > 5 && fx.police > 0 && fx.ev > 0 && fx.litter > 0 && fx.rain)) errors.push("Gesetzesfolgen/Wetter fehlen: " + JSON.stringify(fx));
await tp(18, -2, Math.PI);
await page.waitForTimeout(700);
await shot("f6-demo-regen");

step("Renovierung mit Minispiel");
await run("d.player.housing = 'sanierung'; d.player.reno = { strom: 0, heizung: 0, waende: 0, boden: 0, material: {}, workers: [], moebel: [], farbe: 'salbei', started: null, diy: 0 }; d.player.props.push({ id: 'r1', type: 'sanierung', name: 'Lindenweg 7', value: 29900, loan: 0, rate: 0, selbst: true, miete: 0 }); d.player.energie = 100;");
await page.waitForTimeout(700);
const site = await W("return w.city.homeHousing");
if (site !== "sanierung") errors.push("Baustelle wird außen nicht gezeigt");
// Außen messbar: Teile des Hauses, Container-Kollision, Fassadenfarbe
const ext = () => W("const g = w.city.home.grp; let n = 0; g.traverse(() => n++); return { n, container: w.city.colliders.some((c) => c.id === 'container'), net: g.children.some((c) => c.material && c.material.opacity === 0.28) };");
const ext0 = await ext();
if (!ext0.container || !ext0.net) errors.push("Baustelle ohne Container oder Gerüstnetz: " + JSON.stringify(ext0));
await tp(-18, 35.8, Math.PI);
await shot("f7-baustelle");
await must("#w-enter", "Haustür");
await page.click("#w-enter");
await page.waitForFunction(() => document.querySelector("#world3d")?.dataset.mode === "interior", null, { timeout: 10000 });
await page.waitForTimeout(500);
const pt = await W("const p = w.room.points.find((x) => x.id === 'sicherung'); return p && { x: p.x, z: p.z };");
if (!pt) errors.push("Kein Sicherungskasten im Innenraum");
else {
  await W("w.player.position.set(a.x, 0, a.z); w.snapCamera();", pt);
  await must("#w-point-nav", "Sicherungskasten-Knopf");
  // unter Last kann das Panel noch wechseln, während geklickt wird: einmal nachfassen
  await page.waitForTimeout(400);
  await page.click("#w-point-nav");
  if (!(await page.waitForSelector("#reno-diy-strom", { timeout: 8000 }).then(() => true).catch(() => false))) {
    await page.click("#w-point-nav").catch(() => {});
  }
  await must("#reno-diy-strom", "Selbst-machen-Knopf");
  await page.click("#reno-diy-strom");
  await must("#mini-start", "Minispiel Kabel");
  await page.click("#mini-start");
  await page.waitForTimeout(700);
  await shot("f8-minispiel-kabel");
  await page.evaluate(() => window.__praesimMini.finish(100));
  await page.click("#mini-ok");
  await saved("s.player.reno.strom >= 60", "Elektrik-Fortschritt fehlt");
  await closeModal();
  await page.waitForTimeout(500);
  const label = await W("return w.room.points.find((x) => x.id === 'sicherung').label");
  if (!/63/.test(label)) errors.push("Innenraum zeigt neuen Fortschritt nicht: " + label);
  await shot("f9-innenraum");
  // Innen messbar: Licht gedimmt solange Elektrik fehlt, Wandfarbe, Dielenboden
  const in0 = await W("return { dim: w.room.dim ?? 1, wall: '#' + w.room.walls[0].mesh.material.color.getHexString(), meshes: w.room.group.children.length }");
  if (!(in0.dim < 1)) errors.push("Baustelle innen nicht gedimmt (Elektrik unfertig)");
  // Handwerker erledigen den Rest (wie nach Ablauf ihrer Frist)
  await run("Object.assign(d.player.reno, { strom: 100, heizung: 100, waende: 100, boden: 100 }); d.player.money = 50000;");
  await page.waitForTimeout(900);
  const in1 = await W("return { dim: w.room.dim ?? 1, wall: '#' + w.room.walls[0].mesh.material.color.getHexString(), hasWood: w.room.group.children.some((m) => m.material && m.material.map && m.geometry.parameters && m.geometry.parameters.width > 5 && m.position.y > 0.005 && m.position.y < 0.02) }");
  if (in1.dim !== 1) errors.push("Licht nach fertiger Elektrik nicht hell");
  const near = (a, b) => [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 3);
  if (!near(in1.wall, "#b9c9a8") || near(in0.wall, "#b9c9a8")) errors.push(`Wandfarbe ändert sich nicht zu Salbeigrün (${in0.wall} → ${in1.wall})`);
  if (!in1.hasWood) errors.push("Dielenboden fehlt nach fertigem Boden");
  const ext1 = await ext();
  if (ext1.container || ext1.net || !(ext1.n < ext0.n)) errors.push("Außen verschwindet die Baustelle nicht: " + JSON.stringify(ext1));
  // Möbel kaufen und einziehen über den Renovierungsplaner
  const mp = await W("const p = w.room.points.find((x) => x.id === 'moebel'); return p && { x: p.x, z: p.z };");
  await W("w.player.position.set(a.x, 0, a.z); w.snapCamera();", mp);
  await must("#w-point-nav", "Möbelkatalog-Knopf");
  await page.click("#w-point-nav");
  await must("#reno-buy-bett", "Möbelhaus");
  for (const k of ["bett", "kueche", "sofa", "tv", "pflanze"]) {
    await page.click(`#reno-buy-${k}`);
    await page.waitForTimeout(250);
  }
  await page.click("#reno-movein");
  await saved("s.player.housing === 'eigenheim' && s.player.props.some((x) => x.type === 'eigenheim' && x.value === 92000)", "Einziehen ins Eigenheim fehlgeschlagen");
  await closeModal();
  await page.waitForTimeout(900);
  const in2 = await W("return { label: w.room.label, bett: w.room.points.find((x) => x.id === 'bett')?.label, tasks: w.room.points.some((x) => x.id === 'sicherung') }");
  if (!/Eigenheim/.test(in2.label) || in2.bett !== "Bett" || in2.tasks) errors.push("Eigenheim innen nicht eingerichtet: " + JSON.stringify(in2));
  await shot("f9b-eigenheim-innen");
}
await page.click("#w-exit");
await page.waitForTimeout(800);
if ((await W("return w.city.homeHousing")) !== "eigenheim") errors.push("Außen kein Eigenheim nach dem Einzug");
await tp(-18, 37.5, Math.PI);
await page.waitForTimeout(500);
await shot("f9c-eigenheim-aussen");

// Die Schicht im Getränkemarkt läuft jetzt vor Ort (tools/shift-ui.mjs); das Minispiel
// gibt es weiter beim Lagerjob von LogiTrans (kein Gebäude in der Stadt)
step("Nebenjob mit Minispiel (Lagerhilfe bei LogiTrans)");
await run("d.player.rank = 1; d.nation.praesidentId = 'b0'; d.player.flags.schichten = []; d.player.energie = 100; d.clock = 10; d.today.mj = 0;");
await page.waitForTimeout(400);
await page.click("#btn-phone");
await page.waitForTimeout(400);
await page.click("#nav-amt").catch(() => {});
await page.waitForTimeout(600);
await page.locator("button.action-main", { hasText: "Lagerhilfe" }).first().click().catch(() => errors.push("Lagerjob-Knopf fehlt"));
await must("#mini-start", "Minispiel Pakete");
await page.click("#mini-start");
await page.waitForTimeout(600);
await shot("f10-minispiel-pakete");
await page.evaluate(() => window.__praesimMini.finish(90));
await page.click("#mini-ok");
await saved("s.player.flags.miniCount >= 1 && s.today.mj >= 1", "Lagerjob nach Minispiel nicht erledigt");
await page.click("#phone-close").catch(() => {});

step("Live-Admin: Login und zehn Werkzeuge");
await page.click("#btn-menu");
await page.click("#menu-admin");
await page.fill("#admin-pw", "nidirab23");
await page.click("#admin-submit");
await must("#admin-tab-live", "Admin-Tab Live");
await page.click("#admin-tab-live");
await page.click("#admin-open-live");
await must("#live-admin", "Live-Leiste");
await page.waitForFunction(() => window.__praesimWorld?.time > 0.3, null, { timeout: 30000 });
// 1 Ghost
await page.click("#live-tab-ghost");
await page.click("#live-ghost");
if (!(await W("return w.ghost"))) errors.push("Ghost-Modus wirkt nicht");
// 2 Breaking News
await page.click("#live-tab-news");
await page.fill("#live-news", "Testmeldung: Rathaus evakuiert");
await page.click("#live-news-send");
await must("#breaking-news", "Breaking-News-Laufband");
// 3 Admin-Polizei
await page.click("#live-tab-police");
await must("#live-radar", "Live-Radar");
await page.click("#live-p-b2");
await page.click("#live-freeze");
await page.waitForTimeout(500);
if (!(await W("return w.frozenNpc.has('b2')"))) errors.push("Freeze wirkt nicht auf den Mitspieler");
await page.click("#live-warn");
await page.click("#live-p-b3");
await page.click("#live-kick");
await page.waitForTimeout(400);
if (!(await W("return w.hiddenNpc.has('b3')"))) errors.push("Kick entfernt den Mitspieler nicht");
await shot("f11-admin-radar");
await page.click("#live-p-b2");
await page.click("#live-spectate");
await must("#spectate-bar", "Zuschauer-Leiste");
await page.click("#spectate-end");
await must("#live-admin", "Live-Leiste nach dem Zuschauen");
// 4 Belohnungen
const m0 = (await save()).player.money;
await page.click("#live-tab-reward");
await page.fill("#reward-money", "777");
await page.click("#reward-send");
await saved(`Math.round(s.player.money - ${m0}) === 777`, "Belohnung kommt nicht an");
// 5 Teleport
await page.click("#live-tab-teleport");
await page.click("#tp-rathaus");
await page.waitForTimeout(300);
const pz = await W("return w.player.position.z");
if (Math.abs(pz - 4) > 3) errors.push("Teleport zum Rathaus klappt nicht (" + pz + ")");
// 6 Anti-Cheat
await run("d.bots[1].money += 900000;");
await page.waitForTimeout(4600);
await run("d.bots[1].money += 900000;");
await page.waitForTimeout(4600);
await page.click("#live-tab-ac");
await must("#ac-row", "Anti-Cheat-Markierung", 6000);
// 7 Wetter & Events
await page.click("#live-tab-weather");
await page.click("#w-gewitter");
await page.click("#ev-stadtfest");
await page.waitForTimeout(700);
const wx = await W("return { w: w.fx.weather, fest: (w.fx.layers.fest?.children.length || 0) > 0 }");
if (wx.w !== "gewitter" || !wx.fest) errors.push("Wetter/Stadtfest nicht sichtbar " + JSON.stringify(wx));
// 8 Klipp
await page.click("#live-tab-klipp");
await page.fill("#trend-tag", "#kesselbachtest");
await page.click("#trend-push");
await saved("s.adminTrends && s.adminTrends.some((t) => t.tag === '#kesselbachtest')", "Trend nicht gesetzt");
// 9 Support
await page.click("#live-tab-support");
await must("#support-reply", "Support-Tickets");
await page.fill("#support-reply", "Wir kümmern uns!");
await page.click("#support-send");
await page.waitForTimeout(400);
// 10 Wartung
await page.click("#live-tab-maint");
await page.fill("#maint-min", "0");
await page.click("#maint-start");
await must("#server-lock", "Wartungssperre");
await shot("f12-wartung");
await page.click("#lock-admin-end");
await page.waitForTimeout(400);
if (await vis("#server-lock")) errors.push("Wartung lässt sich nicht beenden");
await page.click("#live-close");

step("Generationswechsel");
await run("d.player.kinder = 1; d.player.money = 250000;");
await page.keyboard.press("m");
await page.waitForSelector("#phone", { timeout: 5000 });
if (await vis("#phone-back")) await page.click("#phone-back");
await page.click("#app-familie");
await page.click("#btn-dynasty");
await must("#dynasty", "Dynastie-Fenster");
await shot("f13-dynastie");
await page.click("#dynasty-take");
await saved("s.player.dynasty && s.player.dynasty.gen === 2 && s.player.dynasty.ancestors.length === 1", "Generationswechsel fehlgeschlagen");
await dismiss();

} catch (e) {
  errors.push("ABBRUCH: " + e.message.split("\n")[0]);
  await shot("zz-fui-fail");
}
await browser.close();
if (errors.length) {
  console.log("FEHLER:\n" + [...new Set(errors)].join("\n"));
  process.exit(1);
}
console.log("Funktions-Test im Browser bestanden.");
