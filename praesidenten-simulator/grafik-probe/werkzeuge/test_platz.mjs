import { createRequire } from "module";
const { chromium } = createRequire(import.meta.url)("playwright");
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 780, height: 360 } });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e)));
p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const base = process.argv[3] || "http://127.0.0.1:8095/index.html";
// 1) Editor: Auswahl treffen und starten
await p.goto(base + "?q=niedrig&zeit=abend");
await p.waitForSelector("#laden.weg", { state: "attached", timeout: 280000 });
await p.click('#figuren .karte[data-id="Business_Female_02"]');
await p.waitForFunction(() => !document.querySelector(".karte.laedt"), null, { timeout: 60000 });
const nameNachFigur = await p.inputValue("#name");
await p.fill("#name", "Mara Test");
await p.click('#farben .farbe[data-id="lila"]');
await p.click('#staerken .chip[data-id="volk"]');
const hinweis = await p.textContent("#staerke-text");
await p.click("#links"); await p.click("#rechts");
await Promise.all([p.waitForNavigation(), p.click("#los")]);
const url = p.url();
await p.waitForFunction(() => window.__spiel, null, { timeout: 280000 });
const hud = await p.evaluate(() => ({ name: document.getElementById("hud-name").textContent, geld: document.getElementById("geld").textContent, beliebt: document.getElementById("beliebt").textContent, partei: getComputedStyle(document.documentElement).getPropertyValue("--partei"), ziel: document.getElementById("auftrag-ziel").textContent }));
// 2) Sprechen ohne jemanden in der Naehe
await p.click("#sprechen");
const m1 = await p.textContent("#meldung");
// 3) neben eine Person stellen und sprechen
await p.evaluate(() => { const { hero, people } = window.__spiel; const o = people.find((x) => x.name === "Business_Male_01"); hero.root.position.set(o.root.position.x - 1.5, 0, o.root.position.z); });
await p.click("#sprechen");
await p.waitForTimeout(300);
const m2 = await p.textContent("#meldung"); const b2 = await p.textContent("#beliebt");
await p.click("#sprechen");
const m3 = await p.textContent("#meldung");
// 4) Rathaus betreten: zu weit, dann am Eingang
await p.click("#betreten");
const m4 = await p.textContent("#meldung");
await p.evaluate(() => { window.__spiel.hero.root.position.set(0.5, 0, -30); });
await p.waitForTimeout(600);
const z5 = await p.textContent("#auftrag-ziel");
await p.click("#betreten");
const m5 = await p.textContent("#meldung");
const t5 = await p.textContent("#auftrag-titel"); const b5 = await p.textContent("#beliebt");
await p.screenshot({ path: process.argv[2] });
console.log(JSON.stringify({ nameNachFigur, hinweis, url, hud, m1, m2, b2, m3, m4, z5, m5, t5, b5, errs }, null, 1));
await b.close();
