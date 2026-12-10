// Headless-Test Modul 8: Kleidung, Haustiere, Flohmarkt & Pfandhaus,
// Unternehmen, Handwerk, Luxus, Tresor, Offshore, Polizei & Gefängnis,
// Auktionen, Erzrivale, Spielhalle, VIP, Anmelde-Serie, Medien, Politik,
// Krankenhaus, Erfolge. Aufruf: node tools/extras-test.mjs
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as X from "../src/extras.js";
import * as L from "../src/world/layout.js";
import { CARS } from "../src/cars.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
const adult = (o = {}) => {
  const g = E.newGame({ vorname: "Nina", nachname: "Wolf", alter: 30, bgId: "buerger", diffId: "normal", gender: "w", ...o });
  g.player.money = 500000;
  g.player.energie = 100;
  g.pending = [];
  return g;
};

// --- Kleidung ---
{
  const g = adult();
  const p = g.player;
  ok(Object.keys(X.OUTFITS).length >= 8, `${Object.keys(X.OUTFITS).length} Outfits im Kleiderschrank`);
  ok(!X.buyOutfit(g, "business").error && p.outfit === "business", "Business-Anzug gekauft und angezogen");
  ok(X.buyOutfit(g, "business").error, "Doppelt kaufen nicht möglich");
  const look = X.outfitLook(p, { top: "#000", gender: "w" });
  ok(look.wear?.suit === true && look.wear.tie === true, "3D-Figur bekommt Anzug und Krawatte");
  ok(!X.wearOutfit(g, "rang").error && X.outfitLook(p, { top: "#000" }).wear === undefined, "Zurück zur Dienstkleidung");
  const kid = E.newGame({ vorname: "Tim", nachname: "Wolf", alter: 12, bgId: "kind", diffId: "normal", gender: "m" });
  kid.player.money = 10000;
  ok(X.buyOutfit(kid, "luxus").error, "Designer-Anzug erst ab 18");
  X.wearOutfit(g, "business");
  const j = { faecher: null };
  const c1 = A.applyChance(p, j);
  X.wearOutfit(g, "rang");
  ok(c1 > A.applyChance(p, j), "Business-Outfit verbessert Bewerbungschancen");
}

// --- Haustiere ---
{
  const g = adult();
  const p = g.player;
  ok(!X.adoptPet(g, "hund", "Bello").error && p.pet.name === "Bello", "Hund Bello adoptiert");
  ok(X.adoptPet(g, "katze").error, "Nur ein Haustier");
  ok(!X.petCare(g, "gassi").error && !X.petCare(g, "gassi").error && X.petCare(g, "gassi").error, "Zweimal Gassi pro Tag");
  ok(!X.petCare(g, "fuettern").error && p.pet.satt === 100, "Füttern macht satt");
  const items = E.monthItems(g, p);
  ok(items.some((x) => /Haustier/.test(x.label) && x.amount < 0), "Monatliche Kosten fürs Haustier");
  ok(L.byId.park.actions.some(([a]) => a === "gassi"), "Gassi gehen im Bürgerpark");
  const kid = E.newGame({ vorname: "Ida", nachname: "Wolf", alter: 7, bgId: "kind", diffId: "normal" });
  kid.player.money = 1000;
  ok(X.adoptPet(kid, "katze").error, "Haustier erst ab 10 Jahren");
}

// --- Flohmarkt, Pfandhaus, Auktionen ---
{
  const g = adult();
  const p = g.player;
  while (!X.isFlohmarkt(g)) g.day++;
  const offers = X.flohmarktAngebote(g);
  ok(offers.length === 3 && offers.every((o) => o.price < X.VALUABLES[o.item].value), "Flohmarkt: drei Schnäppchen unter Wert");
  ok(!X.flohmarktKaufen(g, offers[0].lot).error && X.itemsOf(p).length === 1, "Schnäppchen gekauft");
  ok(X.flohmarktKaufen(g, offers[0].lot).error, "Gleiches Angebot nicht zweimal");
  const it = X.itemsOf(p)[0];
  const m0 = p.money;
  const r = X.verpfaenden(g, it.uid);
  ok(!r.error && p.money - m0 === Math.round(it.value * 0.5), "Pfandhaus zahlt 50 % vom Wert");
  ok(!X.ausloesen(g, it.uid).error && !it.pawned, "Ausgelöst (+10 %)");
  X.verpfaenden(g, it.uid);
  g.day += 31;
  X.extrasDaily(g);
  ok(X.itemsOf(p).length === 0, "Frist verpasst: Pfand verfällt");
  g.day = 300;
  const lots = X.auktionen(g);
  ok(lots.length >= 4 && lots.some((x) => x.kind === "immo"), "Auktionen inkl. Zwangsversteigerung");
  const immo = lots.find((x) => x.kind === "immo");
  ok(X.bieten(g, immo.lot, 10).error, "Mindestgebot geprüft");
  ok(!X.bieten(g, immo.lot, immo.value).error, "Gebot abgegeben");
  const props0 = (p.props || []).length;
  g.day++;
  X.extrasDaily(g);
  ok((p.props || []).length === props0 + 1, "Zuschlag: Wohnung gehört dir (Gebot zum vollen Wert)");
}

// --- Unternehmen, Handwerk, Luxus ---
{
  const g = adult();
  const p = g.player;
  ok(Object.keys(X.FIRMS).length >= 6, "Mindestens sechs Unternehmensarten");
  ok(!X.firmaGruenden(g, "imbiss").error && X.firmsOf(p).length === 1, "Imbiss gekauft");
  const f = X.firmsOf(p)[0];
  ok(!X.firmaAusbauen(g, f.id).error && f.level === 2, "Ausbau auf Stufe 2");
  ok(X.firmProfit(g, f, 0.5) > X.FIRMS.imbiss.base, "Ausbau steigert Gewinn");
  ok(E.monthItems(g, p).some((x) => /Gewinn: Imbiss/.test(x.label)), "Firmengewinn in der Monatsabrechnung");
  ok(X.skillLernen(g, "elektrik").error, "Talentbaum: Elektrik braucht Vorstufe");
  for (let i = 0; i < 2; i++) X.skillLernen(g, "maler");
  ok(X.skillLevel(p, "maler") === 2 && !X.skillLernen(g, "tischler").error, "Maler Stufe 2 schaltet Tischlerei frei");
  ok(X.renoDiscount(p) > 0.1, `Renovierung ${Math.round(X.renoDiscount(p) * 100)} % günstiger`);
  ok(!A.doAction(g, "handwerker_auftrag").error, "Handwerker-Auftrag bringt Geld");
  ok(X.luxusKaufen(g, "pool").error, "Luxus nur im eigenen Zuhause");
  p.housing = "villa";
  ok(!X.luxusKaufen(g, "pool").error && p.luxury.includes("pool"), "Pool eingebaut");
  ok(!X.firmaVerkaufen(g, f.id).error && !X.firmsOf(p).length, "Firma verkauft");
}

// --- Tresor, Offshore, Polizei, Gefängnis ---
{
  const g = adult();
  const p = g.player;
  const m0 = p.money;
  ok(!X.tresor(g, "einzahlen", 1000).error && X.safeOf(p).cash === 1000 && p.money === m0 - 1000, "Bargeld in den Tresor");
  ok(!X.tresor(g, "gold_kaufen", 100).error && X.safeOf(p).gold === 100, "100 g Gold gekauft");
  ok(!X.tresor(g, "coin_kaufen", 0.5).error && X.safeOf(p).coin === 0.5, "KesselCoin gekauft");
  for (let i = 0; i < 10; i++) X.extrasDaily(g);
  ok(X.marketOf(g).coinHist.length >= 10 && X.safeValue(g, p) > 1000, "Kurse schwanken täglich");
  ok(X.tresor(g, "abheben", 99999).error, "Nicht mehr abheben als drin ist");
  ok(!X.offshore(g, "einzahlen", 50000).error && p.offshore > 0 && p.hidden.verdacht > 0, "Offshore-Konto weckt Verdacht");
  X.addWanted(g, 4, "Test");
  ok(X.wanted(p) === 4, "Fahndungsstufe 4");
  ok(!X.stellen(g).error && X.wanted(p) === 0 && X.inJail(g), "Gestellt: kurze Haft statt Flucht");
  ok(/JVA/.test(String(A.canDo(g, "job_bewerben", "lagerist"))), "In Haft keine Bewerbung");
  ok(!X.kaution(g).error && !X.inJail(g), "Kaution bezahlt, frei");
  const kid = E.newGame({ vorname: "Ben", nachname: "Wolf", alter: 15, bgId: "kind", diffId: "normal" });
  kid.player.money = 1000;
  ok(X.offshore(kid, "einzahlen", 100).error, "Offshore erst ab 18");
}

// --- Rivale, Spielhalle, VIP, Serie, Medien, Politik, Krankenhaus ---
{
  const g = adult();
  const p = g.player;
  const R = X.rivalOf(g);
  ok(!!R.name && R.money > 0, `KI-Erzrivale: ${R.name}`);
  const r = X.konterRivale(g, "presse");
  ok(!r.error && typeof r.win === "boolean" && X.konterRivale(g, "presse").error, "Rivale kontern (einmal täglich)");
  ok(!X.arcadeSpielen(g, "flipper", 90).error, "Spielhalle: Flipper");
  const kid = E.newGame({ vorname: "Lia", nachname: "Wolf", alter: 13, bgId: "kind", diffId: "normal" });
  kid.player.money = 100;
  ok(X.arcadeSpielen(kid, "flipper", 50).error && X.arcadeSpielen(kid, "automat").error && X.konterRivale(kid, "presse").error, "Spielhalle ab 18 (JuSchG), Rivale kontern ab 16");
  ok(X.vipParty(g).error, "VIP-Party nur mit Einladung und Dresscode");
  p.rank = 6;
  X.buyOutfit(g, "abend");
  ok(!X.vipParty(g).error, "VIP-Party im Smoking/Abendkleid");
  const d1 = new Date(2026, 10, 27), d2 = new Date(2026, 10, 28), d4 = new Date(2026, 10, 30);
  ok(X.loginStreak(g, d1).n === 1 && X.loginStreak(g, d2).n === 2 && X.loginStreak(g, d2) === null && X.loginStreak(g, d4).n === 1, "Anmelde-Serie: Folgetag zählt, Lücke setzt zurück");
  const z = X.zeitung(g);
  ok(z.title === "Kesselbacher Bote" && z.heads.length >= 2, "Kesselbacher Bote mit Schlagzeilen");
  ok(X.RADIO.length >= 3 && /Kesselbach FM/.test(X.radioNews(g)), "Kesselbach FM mit Nachrichten");
  ok(!X.parteiGruenden(g, "Kessel-Union").error && p.ownParty.members > 0, "Eigene Partei gegründet");
  p.rank = 8;
  ok(!X.geheimdienst(g).error, "Geheimdienst-Briefing");
  ok(!X.leibwaechter(g, true).error && p.bodyguards, "Leibwächter angefordert");
  ok(E.monthItems(g, p).some((x) => /Personenschutz/.test(x.label)), "Personenschutz kostet monatlich");
  p.ausschuss = { since: g.day };
  ok(!X.ausschussAussagen(g).error && !p.ausschuss, "Aussage vor dem Untersuchungsausschuss");
  ok(!!CARS.wahlkampf?.campaign, "Wahlkampf-Truck im Autohaus");
  p.health = 5;
  X.extrasDaily(g);
  ok(p.health >= 40, "Zusammenbruch: Klinikum behandelt");
  p.health = 40;
  ok(!A.doAction(g, "notaufnahme").error && p.health >= 64, "Notaufnahme im Ärztehaus");
}

// --- Erfolge ---
{
  const g = adult();
  ok(X.ACHIEVEMENTS.length >= 50, `${X.ACHIEVEMENTS.length} Erfolge (mindestens 50)`);
  ok(new Set(X.ACHIEVEMENTS.map((a) => a.id)).size === X.ACHIEVEMENTS.length, "Erfolg-IDs eindeutig");
  const fresh = X.checkAchievements(g);
  ok(fresh.some((a) => a.id === "start") && fresh.some((a) => a.id === "alter18") && fresh.some((a) => a.id === "geld100k"), "Erste Erfolge freigeschaltet");
  ok(X.checkAchievements(g).length === 0, "Erfolge nur einmal");
  X.adoptPet(g, "hund");
  ok(X.checkAchievements(g).some((a) => a.id === "hund"), "Erfolg „Bester Freund“");
  for (let i = 0; i < 40; i++) E.endDay(g);
  ok(!g.over, "40 Spieltage mit allen Systemen ohne Fehler");
}

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
