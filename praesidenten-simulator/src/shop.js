// =====================================================================
//  Supermarkt & Kiosk: Regale, Warenkorb, Kasse mit Alterskontrolle
//  Zigaretten, Alkohol und Rubbellose gibt es strikt erst ab 18 Jahren –
//  sonst verweigert die Kasse den Verkauf (mit gesprochener Warnung).
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, log } from "./engine.js";
import { clamp, round2, rint, pick } from "./util.js";
import { lifeMark } from "./life.js";

export const SHOPS = {
  markt: { name: "Discounter Kesselbach", kassierer: { gender: "w", alter: 38, name: "Frau Brandt" } },
  kiosk: { name: "Kiosk am Park", kassierer: { gender: "m", alter: 57, name: "Herr Yılmaz" } },
};
export const CATS = [
  ["frisch", "Frische Lebensmittel"],
  ["snacks", "Snacks"],
  ["getraenke", "Getränke"],
  ["haushalt", "Haushaltswaren"],
  ["zeitschriften", "Zeitschriften"],
  ["lose", "Rubbellose"],
  ["tabak", "Zigaretten"],
  ["alkohol", "Alkohol"],
];
// eff: sofortige Wirkung je Stück; vorrat: Mahlzeiten für zu Hause; age: Mindestalter
const I = (id, name, price, cat, shops, eff = {}, extra = {}) => ({ id, name, price, cat, shops, eff, ...extra });
const BOTH = ["markt", "kiosk"], MARKT = ["markt"];
export const ITEMS = [
  I("brot", "Vollkornbrot", 2.49, "frisch", MARKT, {}, { vorrat: 2 }),
  I("obst", "Obst & Gemüse (Wochenkorb)", 6.99, "frisch", MARKT, { health: 1 }, { vorrat: 3 }),
  I("milch", "Milch & Joghurt", 2.19, "frisch", MARKT, {}, { vorrat: 1 }),
  I("kaese", "Käse & Aufschnitt", 4.49, "frisch", MARKT, {}, { vorrat: 2 }),
  I("nudeln", "Nudeln & Tomatensoße", 2.79, "frisch", MARKT, {}, { vorrat: 3 }),
  I("tiefkuehl", "Tiefkühlpizza (2 Stück)", 3.99, "frisch", MARKT, {}, { vorrat: 2 }),
  I("sandwich", "Belegtes Brötchen", 2.99, "snacks", BOTH, { hunger: 28 }),
  I("chips", "Chips", 1.99, "snacks", BOTH, { hunger: 12, psyche: 1, health: -0.3 }),
  I("schoko", "Schokolade", 1.29, "snacks", BOTH, { hunger: 8, psyche: 2 }),
  I("riegel", "Müsliriegel", 0.89, "snacks", BOTH, { hunger: 10, energie: 3 }),
  I("wasser", "Mineralwasser 1,5 l", 0.89, "getraenke", BOTH, { health: 0.5 }),
  I("cola", "Cola", 1.49, "getraenke", BOTH, { energie: 4 }),
  I("kaffee", "Kaffee to go", 2.2, "getraenke", BOTH, { energie: 10, stress: -1 }),
  I("energy", "Energydrink", 1.99, "getraenke", BOTH, { energie: 14, health: -0.5 }),
  I("saft", "Orangensaft", 1.79, "getraenke", BOTH, { health: 0.5, energie: 2 }),
  I("waschmittel", "Waschmittel", 5.99, "haushalt", MARKT, { psyche: 1 }),
  I("klopapier", "Toilettenpapier (8 Rollen)", 3.49, "haushalt", MARKT, { psyche: 0.5 }),
  I("spuelmittel", "Spülmittel", 1.29, "haushalt", BOTH, {}),
  I("batterien", "Batterien", 3.99, "haushalt", BOTH, {}),
  I("bote", "Kesselbacher Bote (Tageszeitung)", 1.8, "zeitschriften", BOTH, { bildung: 0.5 }, { news: true }),
  I("automag", "Auto-Magazin", 4.5, "zeitschriften", BOTH, { psyche: 1 }),
  I("raetsel", "Rätselheft", 2.99, "zeitschriften", BOTH, { stress: -2 }),
  I("comic", "Comic-Heft", 3.5, "zeitschriften", BOTH, { psyche: 2 }),
  I("rubbellos", "Rubbellos „Kessel-Glück“", 2, "lose", BOTH, {}, { age: 18, los: true }),
  I("rubbellos5", "Rubbellos „Goldregen“", 5, "lose", BOTH, {}, { age: 18, los: true, big: true }),
  I("zigaretten", "Zigaretten (Schachtel)", 8.5, "tabak", BOTH, { stress: -4, health: -1.5 }, { age: 18, sucht: 3 }),
  I("tabak", "Drehtabak", 6.9, "tabak", ["kiosk"], { stress: -3, health: -1.2 }, { age: 18, sucht: 2 }),
  I("bier", "Bier (Sixpack)", 5.49, "alkohol", BOTH, { stress: -3, psyche: 1, health: -0.8 }, { age: 18, sucht: 2 }),
  I("wein", "Rotwein", 4.99, "alkohol", BOTH, { stress: -3, psyche: 1, health: -0.6 }, { age: 18, sucht: 2 }),
  I("schnaps", "Spirituosen (Korn 0,7 l)", 11.99, "alkohol", BOTH, { stress: -5, health: -2 }, { age: 18, sucht: 4 }),
];
export const ITEM = Object.fromEntries(ITEMS.map((x) => [x.id, x]));
export const itemsFor = (shop) => ITEMS.filter((x) => x.shops.includes(shop));
export const REFUSE_TEXT = "Tut mir leid, das darf ich erst ab 18 Jahren verkaufen!";

// Rubbellos: meist Niete, manchmal Gewinn. Wie echte Lose zahlt es im Schnitt gut die Hälfte
// des Einsatzes zurück (Erwartungswert 2-€-Los ≈ 1,08 €, 5-€-Los ≈ 2,73 €).
// Vorher brachte das 5-€-Los im Schnitt 71,70 € – eine Geldmaschine (Bericht V-02).
export const SCRATCH = {
  klein: [[0.18, 2], [0.07, 5], [0.009, 20], [0.0009, 100], [0.0001, 1000]],
  gross: [[0.18, 5], [0.06, 10], [0.015, 25], [0.003, 100], [0.0003, 1000], [0.00001, 25000]],
};
export const scratchEV = (big) => SCRATCH[big ? "gross" : "klein"].reduce((s, [w, v]) => s + w * v, 0);
function scratch(big) {
  let r = Math.random();
  for (const [w, v] of SCRATCH[big ? "gross" : "klein"]) {
    if (r < w) return v;
    r -= w;
  }
  return 0;
}

// Kasse: cart = { itemId: menge }
export function checkout(g, shop, cart) {
  const p = g.player;
  const age = p.alter ?? 30;
  const lines = Object.entries(cart || {}).filter(([id, n]) => ITEM[id] && n > 0 && ITEM[id].shops.includes(shop));
  const refused = lines.filter(([id]) => (ITEM[id].age || 0) > age);
  const ok = lines.filter(([id]) => (ITEM[id].age || 0) <= age);
  const total = round2(ok.reduce((s, [id, n]) => s + ITEM[id].price * n, 0));
  if (!lines.length) return { error: "Der Warenkorb ist leer." };
  if (ok.length && p.money < total) return { error: `Zu wenig Geld: ${total.toFixed(2).replace(".", ",")} € nötig.` };
  const out = [];
  let vorrat = 0, wins = 0, sucht = 0;
  for (const [id, n] of ok) {
    const it = ITEM[id];
    for (let k = 0; k < n; k++) {
      if (it.eff && Object.keys(it.eff).length) fx(p, it.eff, out, g);
      if (it.vorrat) vorrat += it.vorrat;
      if (it.los) wins += scratch(it.big);
      if (it.sucht) sucht += it.sucht;
    }
  }
  if (total) fx(p, { geld: -total }, out, g);
  if (vorrat) p.vorrat = (p.vorrat || 0) + vorrat;
  if (wins) fx(p, { geld: wins }, out, g);
  if (sucht) p.hidden.sucht = clamp((p.hidden.sucht || 0) + sucht, 0, 100);
  if (ok.length) lifeMark(g, "einkauf");
  if (ok.some(([id]) => ITEM[id].los)) p.hidden.losDay = g.day;
  const sold = ok.reduce((s, [, n]) => s + n, 0);
  if (sold) log(g, "leben", `Einkauf im ${SHOPS[shop].name}: ${sold} Artikel für ${total.toFixed(2).replace(".", ",")} €${wins ? `, Rubbellos-Gewinn ${wins} €` : ""}.`, wins ? "good" : "neutral");
  const losCount = ok.filter(([id]) => ITEM[id].los).reduce((s, [, n]) => s + n, 0);
  return {
    sold, total, vorrat, wins, losCount, deltas: out,
    refused: refused.map(([id, n]) => ({ id, name: ITEM[id].name, n })),
    say: refused.length ? REFUSE_TEXT : pick(["Danke für Ihren Einkauf, schönen Tag noch!", "Das macht dann … passt so. Danke!", "Brauchen Sie eine Tüte? Schönen Tag!"]),
    kassierer: SHOPS[shop].kassierer,
  };
}
export { rint };
