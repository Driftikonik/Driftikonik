// =====================================================================
//  Erweiterte Spielsysteme (Modul 8)
//  Kleiderschrank & Outfits · Haustiere · Flohmarkt & Pfandhaus ·
//  Unternehmen · Handwerker-Talentbaum · Luxus-Upgrades · Tresor (Gold,
//  Krypto) · Offshore · Polizei & Gefängnis · Auktionshaus mit
//  Zwangsversteigerungen · KI-Erzrivale · Spielhalle · VIP-Partys ·
//  Anmelde-Serie · Kesselbacher Bote · Kesselbach FM · eigene Partei ·
//  Geheimdienst · Leibwächter · Untersuchungsausschuss · Erfolge.
//  Alle Funktionen arbeiten auf dem Spielstand (g) und sind ohne
//  Oberfläche testbar.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, log, addMail } from "./engine.js";
import { clamp, round2, pick, rint, uid, dateOf, weekday, plural} from "./util.js";
import { lifeMark } from "./life.js";

const euro = (v) => Math.round(v).toLocaleString("de-DE") + " €";
const age = (p) => p.alter ?? 30;
// deterministischer Zufall je Tag (gleiche Angebote den ganzen Tag)
const dayRng = (g, salt = 0) => {
  let s = (g.day * 2654435761 + salt * 97 + 12345) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};
const X = (g) => (g.player.x ||= {});

// ---------------------------------------------------------------------
// Kleiderschrank & Outfits (3D-Figur trägt das Outfit)
// ---------------------------------------------------------------------
export const OUTFITS = {
  rang: { name: "Dienstkleidung (passend zum Amt)", price: 0, desc: "Was dein aktueller Rang erwarten lässt." },
  casual: { name: "Jeans & Shirt", price: 59, top: "#c8453a", wear: { jacket: null, bottom: "#36577f", hood: false, vest: null, collar: false, tie: false, suit: false, lanyard: false, chain: false, pin: false, sash: false }, desc: "Locker für Freizeit und Dates (+Flirt)." },
  sport: { name: "Sportanzug", price: 89, top: "#2f8f5b", wear: { jacket: null, bottom: "#1f2329", hood: true, vest: null, tie: false, suit: false, collar: false }, desc: "Joggen und Gym bringen mehr Gesundheit." },
  sommer: { name: "Sommer-Look", price: 69, top: "#f2d06b", wear: { jacket: null, bottom: "#c8b48a", hood: false, vest: null, tie: false, suit: false, collar: true }, desc: "Leicht und freundlich (+Psyche)." },
  business: { name: "Business-Anzug", price: 420, wear: { jacket: "#3c4a63", bottom: "#2b3440", tie: true, suit: true, hood: false, vest: null }, desc: "Bewerbungen und Gehaltsverhandlungen gelingen öfter." },
  tracht: { name: "Tracht fürs Stadtfest", price: 260, top: "#efe8d8", wear: { jacket: "#4f6b3a", bottom: "#5a3e26", collar: true, tie: false, suit: false, hood: false, vest: null }, desc: "Volksnah: Wahlkampf auf dem Marktplatz wirkt stärker." },
  abend: { name: "Smoking / Abendkleid", price: 980, minAge: 16, wear: { jacket: "#0f1115", bottom: "#0c0e11", tie: true, suit: true, pin: true, hood: false, vest: null }, desc: "Pflicht für VIP-Partys und Staatsbankette." },
  luxus: { name: "Designer-Anzug", price: 4900, minAge: 18, wear: { jacket: "#e8e2d2", bottom: "#d6cfbd", chain: true, suit: true, tie: false, hood: false, vest: null }, desc: "Jeden Tag ein wenig mehr Ansehen – und Neid." },
};
export function buyOutfit(g, id) {
  const p = g.player;
  const O = OUTFITS[id];
  if (!O) return { error: "Unbekannt" };
  p.wardrobe ||= ["rang"];
  if (p.wardrobe.includes(id)) return { error: "Hast du schon." };
  if (O.minAge && age(p) < O.minAge) return { error: `Ab ${O.minAge} Jahren` };
  if (p.money < O.price) return { error: `Zu wenig Geld (${euro(O.price)})` };
  fx(p, { geld: -O.price, psyche: 2 }, null, g);
  p.wardrobe.push(id);
  p.outfit = id;
  log(g, "leben", `Neues Outfit gekauft: ${O.name} (${euro(O.price)}).`, "neutral");
  return { ok: true };
}
export function wearOutfit(g, id) {
  const p = g.player;
  if (!(p.wardrobe || ["rang"]).includes(id)) return { error: "Nicht im Kleiderschrank." };
  p.outfit = id;
  return { ok: true };
}
// Aussehen für die 3D-Figur
export function outfitLook(p, look) {
  const O = OUTFITS[p.outfit || "rang"];
  if (!O || !O.wear) return look;
  return { ...look, wear: O.wear, top: O.top || look.top, outfit: p.outfit };
}
export const wearing = (p, id) => (p.outfit || "rang") === id;

// ---------------------------------------------------------------------
// Haustiere: Hund folgt dir durch die Stadt, Katze wartet zu Hause
// ---------------------------------------------------------------------
export const PETS = {
  hund: { name: "Hund", gebuehr: 280, monat: 65, desc: "Folgt dir überall hin. Gassi gehen hält fit und macht glücklich." },
  katze: { name: "Katze", gebuehr: 140, monat: 38, desc: "Schnurrt zu Hause, senkt Stress." },
};
export const PET_NAMES = { hund: ["Bello", "Luna", "Rocky", "Emma", "Balu", "Nala"], katze: ["Minka", "Felix", "Mia", "Leo", "Kiki", "Tiger"] };
export function adoptPet(g, kind, name) {
  const p = g.player;
  const P = PETS[kind];
  if (!P) return { error: "Unbekannt" };
  if (p.pet) return { error: `Du hast schon ${p.pet.name}.` };
  if (age(p) < 10) return { error: "Ein Haustier gibt es ab 10 Jahren (mit Erlaubnis der Eltern)." };
  if (p.money < P.gebuehr) return { error: `Schutzgebühr ${euro(P.gebuehr)} – zu wenig Geld.` };
  fx(p, { geld: -P.gebuehr, psyche: 6, stress: -4 }, null, g);
  p.pet = { kind, name: (name || pick(PET_NAMES[kind])).slice(0, 18), bond: 40, satt: 80, since: g.day };
  log(g, "leben", `${p.pet.name} (${P.name}) aus dem Tierheim Kesselbach adoptiert.`, "good");
  return { ok: true, pet: p.pet };
}
export function petCare(g, what) {
  const p = g.player;
  const T = p.pet;
  if (!T) return { error: "Kein Haustier." };
  const out = [];
  if (what === "fuettern") {
    if (p.money < 4) return { error: "Zu wenig Geld für Futter." };
    T.satt = 100;
    T.bond = clamp(T.bond + 3, 0, 100);
    fx(p, { geld: -4, psyche: 1 }, out, g);
    return { ok: true, msg: `${T.name} frisst glücklich.`, deltas: out };
  }
  if (what === "gassi") {
    if (T.kind !== "hund") return { error: "Katzen gehen nicht Gassi." };
    if ((g.today.gassi || 0) >= 2) return { error: "Heute schon zweimal draußen gewesen." };
    if (p.energie < 6) return { error: "Zu müde." };
    g.today.gassi = (g.today.gassi || 0) + 1;
    T.bond = clamp(T.bond + 6, 0, 100);
    fx(p, { energie: -6, gesundheit: 1.2, stress: -5, psyche: 3 }, out, g);
    return { ok: true, msg: `Runde mit ${T.name} durch den Bürgerpark.`, deltas: out };
  }
  if (what === "kuscheln") {
    if (g.today.kuscheln) return { error: "Genug gekuschelt für heute." };
    g.today.kuscheln = true;
    T.bond = clamp(T.bond + 4, 0, 100);
    fx(p, { stress: -4, psyche: 2 }, out, g);
    return { ok: true, msg: `${T.name} schnurrt/wedelt zufrieden.`, deltas: out };
  }
  return { error: "Unbekannt" };
}
function petDaily(g) {
  const p = g.player;
  const T = p.pet;
  if (!T) return;
  T.satt = clamp(T.satt - 35, 0, 100);
  if (T.satt <= 0) T.bond = clamp(T.bond - 6, 0, 100);
  else T.bond = clamp(T.bond - 0.6, 0, 100);
  if (T.bond >= 50) fx(p, { stress: -1, psyche: 0.4 }, null, g);
  if (T.bond <= 3 && T.satt <= 0) {
    log(g, "leben", `Das Veterinäramt hat ${T.name} ins Tierheim zurückgebracht – zu lange vernachlässigt.`, "bad");
    p.pet = null;
  }
}

// ---------------------------------------------------------------------
// Wertsachen: Flohmarkt (samstags) und Pfandhaus
// ---------------------------------------------------------------------
export const VALUABLES = {
  uhr: { name: "Armbanduhr (Automatik)", value: 1200 },
  kette: { name: "Goldkette", value: 900 },
  konsole: { name: "Spielkonsole", value: 420 },
  gemaelde: { name: "Ölgemälde „Kesselsee im Herbst“", value: 2600 },
  gitarre: { name: "E-Gitarre", value: 650 },
  kamera: { name: "Systemkamera", value: 980 },
  tasche: { name: "Designer-Handtasche", value: 1800 },
  rad: { name: "E-Bike", value: 2100 },
  vinyl: { name: "Schallplatten-Sammlung", value: 540 },
  ring: { name: "Diamantring", value: 4200 },
};
export const itemsOf = (p) => (p.items ||= []);
export function flohmarktAngebote(g) {
  const R = dayRng(g, 7);
  const keys = Object.keys(VALUABLES);
  return [0, 1, 2].map((i) => {
    const k = keys[Math.floor(R() * keys.length)];
    const price = Math.round(VALUABLES[k].value * (0.38 + R() * 0.3));
    return { lot: `${g.day}-${i}`, item: k, price };
  });
}
export const isFlohmarkt = (g) => weekday(g.day) === 6;
export function flohmarktKaufen(g, lot) {
  const p = g.player;
  if (!isFlohmarkt(g)) return { error: "Flohmarkt ist nur samstags auf dem Marktplatz." };
  const o = flohmarktAngebote(g).find((x) => x.lot === lot);
  if (!o) return { error: "Angebot weg." };
  if ((g.today.floh || []).includes(lot)) return { error: "Schon gekauft." };
  if (p.money < o.price) return { error: "Zu wenig Geld." };
  fx(p, { geld: -o.price }, null, g);
  itemsOf(p).push({ uid: uid(), item: o.item, value: VALUABLES[o.item].value, paid: o.price });
  (g.today.floh ||= []).push(lot);
  return { ok: true, msg: `Schnäppchen: ${VALUABLES[o.item].name} für ${euro(o.price)}.` };
}
export function flohmarktVerkaufen(g, id) {
  const p = g.player;
  if (!isFlohmarkt(g)) return { error: "Flohmarkt ist nur samstags auf dem Marktplatz." };
  const it = itemsOf(p).find((x) => x.uid === id);
  if (!it || it.pawned) return { error: "Nicht verfügbar." };
  const R = dayRng(g, id.length + it.value);
  const price = Math.round(it.value * (0.58 + R() * 0.27));
  p.items = itemsOf(p).filter((x) => x !== it);
  fx(p, { geld: price }, null, g);
  return { ok: true, price, msg: `${VALUABLES[it.item].name} verkauft für ${euro(price)}.` };
}
export function verpfaenden(g, id) {
  const p = g.player;
  if (age(p) < 18) return { error: "Pfandhaus ab 18 Jahren." };
  const it = itemsOf(p).find((x) => x.uid === id);
  if (!it || it.pawned) return { error: "Nicht verfügbar." };
  const loan = Math.round(it.value * 0.5);
  it.pawned = { loan, due: g.day + 30 };
  fx(p, { geld: loan, stress: 1 }, null, g);
  log(g, "finanzen", `Pfandhaus: ${VALUABLES[it.item].name} beliehen für ${euro(loan)} (Auslösung bis in 30 Tagen, +10 %).`, "neutral");
  return { ok: true, loan };
}
export function ausloesen(g, id) {
  const p = g.player;
  const it = itemsOf(p).find((x) => x.uid === id);
  if (!it?.pawned) return { error: "Nicht verpfändet." };
  const cost = Math.round(it.pawned.loan * 1.1);
  if (p.money < cost) return { error: `Auslösung kostet ${euro(cost)}.` };
  fx(p, { geld: -cost }, null, g);
  it.pawned = null;
  return { ok: true, cost };
}
function pawnDaily(g) {
  const p = g.player;
  for (const it of itemsOf(p)) if (it.pawned && g.day > it.pawned.due) {
    log(g, "finanzen", `Pfandhaus: Frist verpasst – ${VALUABLES[it.item].name} wird versteigert.`, "bad");
    it.lost = true;
  }
  p.items = itemsOf(p).filter((x) => !x.lost);
}

// ---------------------------------------------------------------------
// Unternehmen (Monatsgewinn) – zusammen mit den Mietimmobilien das Imperium
// ---------------------------------------------------------------------
export const FIRMS = {
  kiosk: { name: "Kiosk-Franchise", price: 22000, base: 900, risk: 0.25 },
  imbiss: { name: "Imbiss „Kessel-Döner“", price: 38000, base: 1500, risk: 0.3 },
  waschsalon: { name: "Waschsalon", price: 52000, base: 1700, risk: 0.15 },
  werkstatt: { name: "Kfz-Werkstatt", price: 85000, base: 2900, risk: 0.25, skill: "elektrik" },
  handwerk: { name: "Handwerksbetrieb", price: 64000, base: 2300, risk: 0.25, skill: "maler" },
  fitness: { name: "Fitnessstudio", price: 140000, base: 4300, risk: 0.3 },
  bar: { name: "Cocktailbar", price: 110000, base: 3800, risk: 0.4 },
  startup: { name: "Tech-Start-up", price: 60000, base: 2600, risk: 1.2 },
};
export const firmsOf = (p) => (p.firms ||= []);
export function firmProfit(g, f, roll = Math.random()) {
  const F = FIRMS[f.type];
  const lvl = 1 + (f.level - 1) * 0.55;
  const skill = F.skill ? 1 + (skillLevel(g.player, F.skill) || 0) * 0.06 : 1;
  const r = 1 + (roll * 2 - 1) * F.risk;
  return Math.round(F.base * lvl * skill * r);
}
export function firmaGruenden(g, type) {
  const p = g.player;
  const F = FIRMS[type];
  if (!F) return { error: "Unbekannt" };
  if (age(p) < 18) return { error: "Ab 18 Jahren." };
  if (firmsOf(p).some((x) => x.type === type)) return { error: "Gibt es schon." };
  if (p.money < F.price) return { error: `Startkapital ${euro(F.price)} nötig.` };
  fx(p, { geld: -F.price, stress: 4, ansehen: 2 }, null, g);
  firmsOf(p).push({ id: uid(), type, level: 1, since: g.day, last: 0 });
  log(g, "finanzen", `Unternehmen übernommen: ${F.name} (${euro(F.price)}).`, "good");
  lifeMark(g, "firma");
  return { ok: true };
}
export const upgradeCost = (f) => Math.round(FIRMS[f.type].price * 0.6 * f.level);
export function firmaAusbauen(g, id) {
  const p = g.player;
  const f = firmsOf(p).find((x) => x.id === id);
  if (!f) return { error: "Unbekannt" };
  if (f.level >= 5) return { error: "Höchste Ausbaustufe." };
  const c = upgradeCost(f);
  if (p.money < c) return { error: `Ausbau kostet ${euro(c)}.` };
  fx(p, { geld: -c }, null, g);
  f.level++;
  return { ok: true, level: f.level };
}
export function firmaVerkaufen(g, id) {
  const p = g.player;
  const f = firmsOf(p).find((x) => x.id === id);
  if (!f) return { error: "Unbekannt" };
  const v = Math.round(FIRMS[f.type].price * (0.7 + 0.35 * (f.level - 1)));
  p.firms = firmsOf(p).filter((x) => x !== f);
  fx(p, { geld: v }, null, g);
  return { ok: true, price: v };
}

// ---------------------------------------------------------------------
// Handwerker-Talentbaum (senkt Renovierungskosten, Aufträge bringen Geld)
// ---------------------------------------------------------------------
export const SKILLS = {
  maler: { name: "Maler & Lackierer", needs: null, icon: "hammer" },
  tischler: { name: "Tischlerei", needs: ["maler", 2], icon: "hammer" },
  fliesen: { name: "Fliesenleger", needs: ["maler", 2], icon: "hammer" },
  sanitaer: { name: "Sanitär & Heizung", needs: ["fliesen", 1], icon: "hammer" },
  elektrik: { name: "Elektrik", needs: ["tischler", 1], icon: "zap" },
  smarthome: { name: "Smart-Home-Technik", needs: ["elektrik", 3], icon: "zap" },
};
export const skillLevel = (p, id) => p.skills?.[id] || 0;
export const skillCost = (p, id) => 120 + skillLevel(p, id) * 180;
export function skillLernen(g, id) {
  const p = g.player;
  const S = SKILLS[id];
  if (!S) return { error: "Unbekannt" };
  const lv = skillLevel(p, id);
  if (lv >= 5) return { error: "Meisterstufe erreicht." };
  if (age(p) < 14) return { error: "Handwerkskurse ab 14 Jahren." };
  if (S.needs && skillLevel(p, S.needs[0]) < S.needs[1]) return { error: `Erst ${SKILLS[S.needs[0]].name} Stufe ${S.needs[1]}.` };
  const c = skillCost(p, id);
  if (p.money < c) return { error: `Kurs kostet ${euro(c)}.` };
  if (p.energie < 15) return { error: "Zu müde für den Kurs." };
  fx(p, { geld: -c, energie: -15, bildung: 1, erfahrung: 1 }, null, g);
  (p.skills ||= {})[id] = lv + 1;
  return { ok: true, level: lv + 1 };
}
export const skillPoints = (p) => Object.values(p.skills || {}).reduce((s, v) => s + v, 0);
// Rabatt auf Renovierungen: 4 % je Talentstufe, höchstens 40 %
export const renoDiscount = (p) => Math.min(0.4, skillPoints(p) * 0.04);
export function handwerkerAuftrag(g) {
  const p = g.player;
  const pts = skillPoints(p);
  if (pts < 2) return { error: "Erst zwei Talentstufen lernen." };
  if (g.today.auftrag) return { error: "Heute schon einen Auftrag erledigt." };
  if (p.energie < 20) return { error: "Zu müde." };
  g.today.auftrag = true;
  const pay = 60 + pts * 28;
  fx(p, { geld: pay, energie: -20, erfahrung: 0.5 }, null, g);
  lifeMark(g, "arbeiten");
  return { ok: true, pay, msg: `Handwerker-Auftrag erledigt: ${euro(pay)}.` };
}

// ---------------------------------------------------------------------
// Luxus-Upgrades für das eigene Zuhause
// ---------------------------------------------------------------------
export const LUXURY = {
  heimkino: { name: "Heimkino", price: 9000, eff: { stress: -0.6, psyche: 0.2 } },
  sauna: { name: "Sauna", price: 14000, eff: { gesundheit: 0.2, stress: -0.6 } },
  weinkeller: { name: "Weinkeller", price: 18000, eff: { ansehen: 0.03, psyche: 0.1 } },
  smarthome: { name: "Smart Home", price: 11000, eff: { stress: -0.4 }, skill: "smarthome" },
  pool: { name: "Pool im Garten", price: 42000, eff: { gesundheit: 0.3, psyche: 0.3 } },
  tresorraum: { name: "Tresorraum", price: 25000, eff: {} },
};
const ownHome = (p) => (p.props || []).some((x) => x.selbst) || ["eigenheim", "villa", "penthouse", "etw"].includes(p.housing);
export function luxusKaufen(g, id) {
  const p = g.player;
  const U = LUXURY[id];
  if (!U) return { error: "Unbekannt" };
  if (!ownHome(p)) return { error: "Nur im eigenen Haus oder der eigenen Wohnung." };
  p.luxury ||= [];
  if (p.luxury.includes(id)) return { error: "Schon eingebaut." };
  const price = U.skill && skillLevel(p, U.skill) >= 2 ? Math.round(U.price * 0.6) : U.price;
  if (p.money < price) return { error: `Kostet ${euro(price)}.` };
  fx(p, { geld: -price, psyche: 4 }, null, g);
  p.luxury.push(id);
  return { ok: true, price };
}

// ---------------------------------------------------------------------
// Tresor: Bargeld, Gold (€/g) und KesselCoin (stark schwankend)
// ---------------------------------------------------------------------
export function marketOf(g) {
  return (g.mx ||= { gold: 78, coin: 31000, goldHist: [78], coinHist: [31000] });
}
function marketDaily(g) {
  const M = marketOf(g);
  M.gold = round2(clamp(M.gold * (1 + (Math.random() - 0.48) * 0.018), 40, 160));
  M.coin = Math.round(clamp(M.coin * (1 + (Math.random() - 0.48) * 0.12), 2000, 250000));
  M.goldHist = [...M.goldHist, M.gold].slice(-30);
  M.coinHist = [...M.coinHist, M.coin].slice(-30);
}
export const safeOf = (p) => (p.safe ||= { cash: 0, gold: 0, coin: 0 });
export function tresor(g, op, amount) {
  const p = g.player;
  const S = safeOf(p);
  const M = marketOf(g);
  const a = Math.max(0, Number(amount) || 0);
  if (age(p) < 16 && op !== "einzahlen" && op !== "abheben") return { error: "Anlagen ab 16 Jahren." };
  if (op === "einzahlen") {
    if (a <= 0 || p.money < a) return { error: "Nicht genug Geld." };
    p.money = round2(p.money - a);
    S.cash = round2(S.cash + a);
  } else if (op === "abheben") {
    if (a <= 0 || S.cash < a) return { error: "So viel liegt nicht im Tresor." };
    S.cash = round2(S.cash - a);
    p.money = round2(p.money + a);
  } else if (op === "gold_kaufen") {
    const c = round2(a * M.gold);
    if (a <= 0 || p.money < c) return { error: "Nicht genug Geld." };
    p.money = round2(p.money - c);
    S.gold = round2(S.gold + a);
  } else if (op === "gold_verkaufen") {
    if (a <= 0 || S.gold < a) return { error: "So viel Gold hast du nicht." };
    S.gold = round2(S.gold - a);
    p.money = round2(p.money + a * M.gold * 0.98);
  } else if (op === "coin_kaufen") {
    const c = round2(a * M.coin);
    if (a <= 0 || p.money < c) return { error: "Nicht genug Geld." };
    p.money = round2(p.money - c);
    S.coin = round2(S.coin + a);
  } else if (op === "coin_verkaufen") {
    if (a <= 0 || S.coin < a) return { error: "So viele KesselCoins hast du nicht." };
    S.coin = round2(S.coin - a);
    p.money = round2(p.money + a * M.coin * 0.985);
  } else return { error: "Unbekannt" };
  return { ok: true };
}
export const safeValue = (g, p) => round2(safeOf(p).cash + safeOf(p).gold * marketOf(g).gold + safeOf(p).coin * marketOf(g).coin);

// ---------------------------------------------------------------------
// Offshore-Konto: Zinsen, aber Entdeckungsrisiko → Polizei
// ---------------------------------------------------------------------
export function offshore(g, op, amount) {
  const p = g.player;
  const a = Math.max(0, Number(amount) || 0);
  if (age(p) < 18) return { error: "Ab 18 Jahren." };
  p.offshore ||= 0;
  if (op === "einzahlen") {
    if (a <= 0 || p.money < a) return { error: "Nicht genug Geld." };
    p.money = round2(p.money - a);
    p.offshore = round2(p.offshore + a * 0.97);
    p.hidden.verdacht = clamp((p.hidden.verdacht || 0) + Math.min(12, a / 5000), 0, 100);
  } else if (op === "abheben") {
    if (a <= 0 || p.offshore < a) return { error: "So viel liegt nicht auf den Kaimaninseln." };
    p.offshore = round2(p.offshore - a);
    p.money = round2(p.money + a);
    p.hidden.verdacht = clamp((p.hidden.verdacht || 0) + Math.min(8, a / 8000), 0, 100);
  } else return { error: "Unbekannt" };
  return { ok: true };
}

// ---------------------------------------------------------------------
// Polizei: Fahndungsstufe (0–5) und Gefängnis
// ---------------------------------------------------------------------
export const wanted = (p) => p.wanted || 0;
export function addWanted(g, n, why) {
  const p = g.player;
  p.wanted = clamp((p.wanted || 0) + n, 0, 5);
  if (why) log(g, "leben", `Polizei Kesselbach: ${why} (Fahndungsstufe ${p.wanted}).`, "bad");
}
export const inJail = (g) => !!(g.player.jail && g.day < g.player.jail.until);
function arrest(g, days) {
  const p = g.player;
  p.jail = { until: g.day + days, since: g.day, kaution: Math.round(2000 * days) };
  p.wanted = 0;
  fx(p, { psyche: -12, ansehen: -8, beliebtheit: -10, stress: 12 }, null, g);
  if (p.job) p.job.perf = Math.max(0, p.job.perf - 25);
  addMail(g, { from: "Amtsgericht Kesselbach", subject: "Haftbefehl vollstreckt", important: true, body: `Sie befinden sich bis ${days === 1 ? "morgen" : `in ${days} Tagen`} in der JVA Kesselbach. Eine Kaution von ${euro(p.jail.kaution)} ist möglich.` });
  log(g, "leben", `Festnahme! ${plural(days, "Tag", "Tage")} JVA Kesselbach.`, "bad");
}
export function kaution(g) {
  const p = g.player;
  if (!inJail(g)) return { error: "Du bist frei." };
  if (p.money < p.jail.kaution) return { error: `Kaution ${euro(p.jail.kaution)} – zu wenig Geld.` };
  fx(p, { geld: -p.jail.kaution }, null, g);
  p.jail = null;
  return { ok: true };
}
export function stellen(g) {
  const p = g.player;
  if (!wanted(p)) return { error: "Nach dir wird nicht gefahndet." };
  const days = Math.max(1, wanted(p) - 1);
  const fine = 300 * wanted(p);
  p.wanted = 0;
  fx(p, { geld: -fine, ansehen: -2 }, null, g);
  if (days > 1) arrest(g, days - 1);
  return { ok: true, fine };
}
function policeDaily(g) {
  const p = g.player;
  if (p.jail && g.day >= p.jail.until) {
    p.jail = null;
    log(g, "leben", "Entlassen aus der JVA Kesselbach. Ein neuer Anfang.", "neutral");
  }
  // Offshore-Geld fällt auf
  if ((p.offshore || 0) > 0 && Math.random() < Math.min(0.06, (p.hidden.verdacht || 0) / 1600)) addWanted(g, 2, "Steuerfahndung ermittelt wegen Offshore-Konten");
  // Schwarzarbeit / Verdacht
  if ((p.hidden.verdacht || 0) > 70 && Math.random() < 0.04) addWanted(g, 1, "Ermittlungen wegen Unregelmäßigkeiten");
  if (wanted(p) >= 3 && Math.random() < 0.12 * wanted(p)) arrest(g, wanted(p));
  else if (wanted(p) > 0 && Math.random() < 0.15) p.wanted = Math.max(0, wanted(p) - 1);
}

// ---------------------------------------------------------------------
// Auktionshaus mit Zwangsversteigerungen (Gebote werden abends entschieden)
// ---------------------------------------------------------------------
export function auktionen(g) {
  const R = dayRng(g, 3);
  const keys = Object.keys(VALUABLES);
  const lots = [0, 1, 2].map((i) => {
    const k = keys[Math.floor(R() * keys.length)];
    return { lot: `a${g.day}-${i}`, kind: "item", item: k, name: VALUABLES[k].name, value: VALUABLES[k].value, start: Math.round(VALUABLES[k].value * 0.3) };
  });
  // Zwangsversteigerung: Wohnung mit Mieteinnahme (alle paar Tage)
  if (g.day % 3 === 0) {
    const v = 90000 + Math.round(R() * 80000);
    lots.push({ lot: `z${g.day}`, kind: "immo", name: `Zwangsversteigerung: ${pick(["2-Zimmer-Wohnung Lindenweg", "Altbauwohnung am Rathausplatz", "Reihenhaus Parkallee", "Gewerbeeinheit Hafenweg"])}`, value: v, start: Math.round(v * 0.5), miete: Math.round(v * 0.0045) });
  }
  return lots;
}
export function bieten(g, lot, amount) {
  const p = g.player;
  const L = auktionen(g).find((x) => x.lot === lot);
  if (!L) return { error: "Los nicht gefunden." };
  if (age(p) < 18) return { error: "Bieten ab 18 Jahren." };
  const a = Math.round(Number(amount) || 0);
  if (a < L.start) return { error: `Mindestgebot ${euro(L.start)}.` };
  if (p.money < a) return { error: "Gebot nicht gedeckt." };
  X(g).bids ||= {};
  X(g).bids[lot] = { lot, amount: a, day: g.day, L };
  return { ok: true };
}
function auctionDaily(g) {
  const p = g.player;
  const bids = X(g).bids || {};
  for (const b of Object.values(bids)) {
    if (b.day >= g.day) continue;
    delete bids[b.lot];
    // KI-Bieter: höchstes Gegengebot zwischen 45 % und 95 % des Werts
    const rival = Math.round(b.L.value * (0.45 + Math.random() * 0.5));
    if (b.amount > rival && p.money >= b.amount) {
      fx(p, { geld: -b.amount }, null, g);
      if (b.L.kind === "immo") (p.props ||= []).push({ id: uid(), type: "auktion", name: b.L.name.replace("Zwangsversteigerung: ", ""), value: b.L.value, loan: 0, rate: 0, selbst: false, miete: b.L.miete });
      else itemsOf(p).push({ uid: uid(), item: b.L.item, value: b.L.value, paid: b.amount });
      log(g, "finanzen", `Auktion gewonnen: ${b.L.name} für ${euro(b.amount)}.`, "good");
      lifeMark(g, "auktion");
    } else log(g, "finanzen", `Auktion verloren: ${b.L.name} (Höchstgebot ${euro(rival)}).`, "neutral");
  }
}

// ---------------------------------------------------------------------
// KI-Erzrivale: wächst mit, startet Kampagnen gegen dich
// ---------------------------------------------------------------------
export function rivalOf(g) {
  if (!g.rival) {
    const w = g.player.gender === "w";
    g.rival = { name: w ? "Viktoria von Hagen" : "Konstantin Graf", gender: w ? "w" : "m", money: 2500, followers: 120, ruf: 20, wins: 0, losses: 0, last: null };
  }
  return g.rival;
}
function rivalDaily(g) {
  const R = rivalOf(g);
  const p = g.player;
  R.money = Math.round(R.money * 1.004 + 40 + p.rank * 30);
  R.followers = Math.round(R.followers * 1.006 + 5 + p.rank * 4);
  R.ruf = clamp(R.ruf + (Math.random() - 0.45) * 2, 0, 100);
  if (age(p) >= 16 && Math.random() < 0.05) {
    const hit = pick(["streut Gerüchte über dich", "kauft dir eine Werbefläche vor der Nase weg", "zieht über dich in der Presse her", "wirbt deine Unterstützer ab"]);
    fx(p, { ansehen: -1.5, beliebtheit: -1 }, null, g);
    p.followers = Math.max(0, Math.round((p.followers || 0) * 0.98));
    R.last = { day: g.day, text: hit };
    log(g, "leben", `Erzrivale ${R.name} ${hit}.`, "bad");
  }
}
export function konterRivale(g, art) {
  const p = g.player;
  const R = rivalOf(g);
  if (age(p) < 16) return { error: "Öffentliche Auftritte gegen deinen Rivalen ab 16 Jahren." };
  if (g.today.rivalKonter) return { error: "Heute schon gekontert." };
  const cost = { presse: 0, spende: 500, debatte: 0 }[art];
  if (cost == null) return { error: "Unbekannt" };
  if (p.money < cost) return { error: "Zu wenig Geld." };
  if (p.energie < 12) return { error: "Zu müde." };
  g.today.rivalKonter = true;
  const power = (p.ansehen || 0) * 0.4 + (p.beliebtheit || 0) * 0.3 + (art === "spende" ? 15 : 0) + Math.random() * 30;
  const theirs = R.ruf * 0.6 + Math.random() * 30;
  const win = power >= theirs;
  fx(p, { geld: -cost, energie: -12, ansehen: win ? 2 : -1, beliebtheit: win ? 1.5 : -0.5 }, null, g);
  if (win) {
    R.ruf = clamp(R.ruf - 6, 0, 100);
    R.losses++;
  } else R.wins++;
  return { ok: true, win, msg: win ? `${R.name} steht blamiert da!` : `${R.name} hat diesmal die Nase vorn.` };
}

// ---------------------------------------------------------------------
// Spielhalle (Geschicklichkeit ab 12, Spielautomaten ab 18), VIP-Partys
// ---------------------------------------------------------------------
// Spielhallen sind nach dem Jugendschutzgesetz (§ 6) erst ab 18 – auch Flipper und Rennsimulator
export const ARCADE = { flipper: { name: "Flipper", cost: 2, minAge: 18 }, racer: { name: "Rennsimulator", cost: 3, minAge: 18 }, automat: { name: "Spielautomat", cost: 5, minAge: 18 } };
export function arcadeSpielen(g, id, score = Math.random() * 100) {
  const p = g.player;
  const A = ARCADE[id];
  if (!A) return { error: "Unbekannt" };
  if (age(p) < A.minAge) return { error: `Spielhalle ab ${A.minAge} Jahren (Jugendschutzgesetz).` };
  if (p.money < A.cost) return { error: "Zu wenig Geld." };
  fx(p, { geld: -A.cost, psyche: 1, stress: -1 }, null, g);
  let win = 0;
  if (id === "automat") win = Math.random() < 0.08 ? A.cost * 6 : Math.random() < 0.2 ? A.cost * 2 : 0;
  else if (score >= 80) win = A.cost * 2;
  if (win) fx(p, { geld: win }, null, g);
  if (id === "automat") p.hidden.sucht = clamp((p.hidden.sucht || 0) + 1, 0, 100);
  X(g).arcade = (X(g).arcade || 0) + 1;
  return { ok: true, win, score: Math.round(score) };
}
export function vipParty(g) {
  const p = g.player;
  if (age(p) < 18) return { error: "Ab 18 Jahren." };
  if (!(p.rank >= 5 || p.money >= 100000 || (p.followers || 0) >= 50000)) return { error: "Keine Einladung: Ab Rang 6, 100.000 € oder 50.000 Followern." };
  if (!wearing(p, "abend") && !wearing(p, "luxus")) return { error: "Dresscode: Smoking/Abendkleid oder Designer-Outfit." };
  if (g.today.vip) return { error: "Heute schon gefeiert." };
  if (p.money < 250) return { error: "Zu wenig Geld (250 €)." };
  g.today.vip = true;
  fx(p, { geld: -250, energie: -18, netzwerk: 5, ansehen: 2, psyche: 4, stress: -3 }, null, g);
  X(g).vip = (X(g).vip || 0) + 1;
  return { ok: true, msg: pick(["Champagner mit der Bürgermeisterin auf der Dachterrasse.", "Ein Investor gibt dir seine Karte.", "Fotos mit Promis – Klipp wird explodieren."]) };
}

// ---------------------------------------------------------------------
// Anmelde-Serie (echte Kalendertage)
// ---------------------------------------------------------------------
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function loginStreak(g, now = new Date()) {
  const S = (g.streak ||= { last: null, n: 0, best: 0 });
  const t = ymd(now);
  if (S.last === t) return null;
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  S.n = S.last === ymd(y) ? S.n + 1 : 1;
  S.best = Math.max(S.best, S.n);
  S.last = t;
  const reward = Math.min(7, S.n) * 25;
  fx(g.player, { geld: reward, psyche: 1 }, null, g);
  return { n: S.n, reward };
}

// ---------------------------------------------------------------------
// Medien: Kesselbacher Bote (Tageszeitung) und Radio Kesselbach FM
// ---------------------------------------------------------------------
export function zeitung(g) {
  const p = g.player;
  const recent = (g.log || []).slice(0, 40);
  const mine = recent.filter((e) => e.tone === "good" || e.tone === "bad").slice(0, 3);
  const N = g.nation || {};
  const heads = [];
  if (g.crises?.length) heads.push({ t: `Krise: ${g.crises[0].name || g.crises[0].title || "Ausnahmezustand"}`, s: "Die Stadt hält den Atem an." });
  if (g.cityEvent) heads.push({ t: "Stadtfest auf dem Marktplatz", s: "Musik, Bratwurst und Politik zum Anfassen." });
  if (wanted(p) >= 2) heads.push({ t: `Polizei sucht ${p.vorname} ${p.nachname}`, s: `Fahndungsstufe ${wanted(p)} – Hinweise an jede Dienststelle.` });
  if (g.rival?.last && g.day - g.rival.last.day < 3) heads.push({ t: `${g.rival.name} gegen ${p.vorname} ${p.nachname}`, s: `Der Erzrivale ${g.rival.last.text}.` });
  for (const e of mine) heads.push({ t: e.text.length > 70 ? e.text.slice(0, 68) + "…" : e.text, s: e.tone === "good" ? "Kesselbach staunt." : "Kritik aus der Bürgerschaft." });
  heads.push({ t: pick(["Kesselsee: Enten-Population auf Rekordhoch", "Busse fahren jetzt alle zehn Minuten", "Bäckerei Kesselkorn gewinnt Brezel-Preis", "Neuer Spielplatz im Bürgerpark eröffnet"]), s: "Lokales" });
  return { title: "Kesselbacher Bote", date: dateOf(g.day).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric" }), heads: heads.slice(0, 6), wetter: g.weather?.type || "klar", zufriedenheit: Math.round(N.zufriedenheit ?? 50) };
}
export const RADIO = [
  { id: "pop", name: "Kesselbach FM · Pop", music: "city" },
  { id: "chill", name: "Kesselbach FM · Chill", music: "menu" },
  { id: "news", name: "Kesselbach FM · Nachrichten", news: true },
];
export function radioNews(g) {
  const z = zeitung(g);
  return `Kesselbach FM, die Nachrichten. ${z.heads.slice(0, 3).map((h) => h.t).join(". ")}. Das Wetter: ${z.wetter}. Und jetzt weiter mit Musik.`;
}

// ---------------------------------------------------------------------
// Politik vertieft: eigene Partei, Geheimdienst, Leibwächter, Ausschuss
// ---------------------------------------------------------------------
export function parteiGruenden(g, name, color = "#e7c463") {
  const p = g.player;
  if (age(p) < 18) return { error: "Ab 18 Jahren." };
  if (p.ownParty) return { error: "Du hast schon eine Partei." };
  if (p.rank < 2) return { error: "Erst Erfahrung sammeln (ab Rang 3)." };
  if (p.money < 5000) return { error: "Gründungskosten 5.000 €." };
  const n = String(name || "").trim().slice(0, 32);
  if (n.length < 3) return { error: "Name zu kurz." };
  fx(p, { geld: -5000, ansehen: 3, stress: 5 }, null, g);
  p.ownParty = { name: n, color, members: 7, umfrage: 0.5, since: g.day };
  log(g, "politik", `Neue Partei gegründet: „${n}“.`, "good");
  return { ok: true };
}
function partyDaily(g) {
  const P = g.player.ownParty;
  if (!P) return;
  const p = g.player;
  P.members = Math.round(P.members * (1 + 0.002 + (p.beliebtheit || 0) / 20000) + (Math.random() < 0.3 ? 1 : 0));
  P.umfrage = round2(clamp(P.umfrage + ((p.beliebtheit || 0) - 40) / 2500 + (Math.random() - 0.5) * 0.1, 0.1, 45));
}
export function geheimdienst(g) {
  const p = g.player;
  if (p.rank < 7) return { error: "Nur mit Regierungsamt (ab Minister/in)." };
  if (g.today.bnd) return { error: "Heute schon gebrieft." };
  g.today.bnd = true;
  const R = rivalOf(g);
  R.ruf = clamp(R.ruf - 4, 0, 100);
  fx(p, { stress: 2, ansehen: 0.5 }, null, g);
  return { ok: true, msg: pick([`Lagebericht: ${R.name} trifft sich heimlich mit Lobbyisten.`, "Warnung vor Cyberangriff auf das Rathausnetz – abgewehrt.", "Ausländischer Staatsgast plant Zugeständnisse beim Handel.", "Hinweis: Eine Krise bahnt sich an – Vorräte prüfen."]) };
}
export function leibwaechter(g, on) {
  const p = g.player;
  if (on && p.rank < 5) return { error: "Personenschutz ab Rang 6 (Landtag/Bundestag)." };
  p.bodyguards = !!on;
  return { ok: true };
}
export function ausschussAussagen(g) {
  const p = g.player;
  const U = p.ausschuss;
  if (!U) return { error: "Kein Untersuchungsausschuss." };
  if (p.energie < 20) return { error: "Zu müde." };
  const ok = Math.random() * 100 + (p.ansehen || 0) * 0.5 > 55 + (p.hidden.verdacht || 0) * 0.4;
  fx(p, { energie: -20, stress: 6, ansehen: ok ? 3 : -5, beliebtheit: ok ? 2 : -4 }, null, g);
  if (!ok) p.hidden.verdacht = clamp((p.hidden.verdacht || 0) + 5, 0, 100);
  p.ausschuss = null;
  return { ok: true, cleared: ok, msg: ok ? "Der Ausschuss entlastet dich." : "Der Ausschuss rügt dich scharf." };
}
function politicsDaily(g) {
  const p = g.player;
  if (!p.ausschuss && p.rank >= 6 && (p.hidden.verdacht || 0) > 55 && Math.random() < 0.03) {
    p.ausschuss = { since: g.day };
    log(g, "politik", "Der Bundestag setzt einen Untersuchungsausschuss zu deiner Amtsführung ein.", "bad");
  }
  if (p.bodyguards && p.rank < 5) p.bodyguards = false;
}

// ---------------------------------------------------------------------
// Monatliche Posten (Firmengewinne, Haustier, Leibwächter, Offshore-Zinsen)
// ---------------------------------------------------------------------
export function extraMonthItems(g, p) {
  const items = [];
  for (const f of firmsOf(p)) items.push({ label: `Gewinn: ${FIRMS[f.type].name} (Stufe ${f.level})`, amount: f.last || firmProfit(g, f, 0.5), hint: "Monatsergebnis" });
  if (p.pet) items.push({ label: `Haustier ${p.pet.name}: Futter, Tierarzt, Versicherung`, amount: -PETS[p.pet.kind].monat });
  if (p.bodyguards) items.push({ label: "Personenschutz (Eigenanteil)", amount: -450 });
  return items;
}
export function extrasMonthly(g) {
  const p = g.player;
  for (const f of firmsOf(p)) f.last = firmProfit(g, f);
  if ((p.offshore || 0) > 0) p.offshore = round2(p.offshore * 1.02);
}

// ---------------------------------------------------------------------
// Erfolge (55 Trophäen)
// ---------------------------------------------------------------------
const A = (id, name, desc, tier, check) => ({ id, name, desc, tier, check });
const lic = (p) => Object.keys(p.licenses || {}).length;
export const ACHIEVEMENTS = [
  A("start", "Willkommen in Kesselbach", "Ein neues Leben beginnt.", 0, () => true),
  A("alter10", "Zweistellig", "Werde 10 Jahre alt.", 0, (g, p) => age(p) >= 10),
  A("alter18", "Volljährig", "Werde 18 Jahre alt.", 0, (g, p) => age(p) >= 18),
  A("alter30", "Dreißig!", "Werde 30 Jahre alt.", 1, (g, p) => age(p) >= 30),
  A("alter67", "Rentenreif", "Werde 67 Jahre alt.", 1, (g, p) => age(p) >= 67),
  A("alter100", "Hundert Kerzen", "Werde 100 Jahre alt.", 3, (g, p) => age(p) >= 100),
  A("abschluss", "Schulabschluss", "Erreiche einen Schulabschluss.", 0, (g, p) => !!p.edu && !["keine"].includes(p.edu.level)),
  A("studium", "Akademiker/in", "Schließe ein Studium ab.", 2, (g, p) => ["bachelor", "master", "promotion"].includes(p.edu?.level)),
  A("job", "Erster Job", "Nimm einen Beruf an.", 0, (g, p) => !!p.job),
  A("chef", "Chefsessel", "Erreiche die höchste Stufe in deinem Beruf.", 2, (g, p) => p.job?.level >= 4),
  A("fs_am", "Roller-Freiheit", "Führerschein Klasse AM.", 0, (g, p) => !!p.licenses?.AM),
  A("fs_b", "Ab auf die Straße", "Führerschein Klasse B.", 1, (g, p) => !!p.licenses?.B),
  A("fs_all", "Fahrschul-Legende", "Fünf Führerscheinklassen.", 2, (g, p) => lic(p) >= 5),
  A("auto", "Eigene vier Räder", "Kaufe ein Auto.", 1, (g, p) => (p.garage || []).length > 0),
  A("garage3", "Fuhrpark", "Besitze drei Autos.", 2, (g, p) => (p.garage || []).length >= 3),
  A("geld10k", "Fünfstellig", "10.000 € auf dem Konto.", 1, (g, p) => p.money >= 10000),
  A("geld100k", "Sechsstellig", "100.000 € auf dem Konto.", 2, (g, p) => p.money >= 100000),
  A("million", "Millionär/in", "1.000.000 € auf dem Konto.", 3, (g, p) => p.money >= 1000000),
  A("pleite", "Ganz unten", "Rutsche ins Minus.", 0, (g, p) => p.money < 0),
  A("immo", "Vermieter/in", "Besitze eine Mietimmobilie.", 2, (g, p) => (p.props || []).some((x) => !x.selbst)),
  A("immo5", "Mietimperium", "Fünf Mietimmobilien.", 3, (g, p) => (p.props || []).filter((x) => !x.selbst).length >= 5),
  A("firma", "Unternehmer/in", "Gründe oder kaufe ein Unternehmen.", 2, (g, p) => firmsOf(p).length > 0),
  A("firma3", "Konzern", "Drei Unternehmen.", 3, (g, p) => firmsOf(p).length >= 3),
  A("gold", "Goldreserve", "Mindestens 100 g Gold im Tresor.", 2, (g, p) => (p.safe?.gold || 0) >= 100),
  A("coin", "Krypto-Pionier", "Besitze KesselCoins.", 1, (g, p) => (p.safe?.coin || 0) > 0),
  A("offshore", "Kaimaninseln", "Eröffne ein Offshore-Konto.", 1, (g, p) => (p.offshore || 0) > 0),
  A("pfand", "Pfandleihe", "Verpfände eine Wertsache.", 0, (g, p) => itemsOf(p).some((x) => x.pawned)),
  A("auktion", "Zuschlag!", "Gewinne eine Auktion.", 1, (g, p) => (p.life?.done?.auktion || 0) > 0 || itemsOf(p).some((x) => x.paid && x.paid < x.value * 0.6)),
  A("outfit", "Modebewusst", "Kaufe ein neues Outfit.", 0, (g, p) => (p.wardrobe || []).length > 1),
  A("outfit5", "Kleiderschrank voll", "Fünf Outfits.", 1, (g, p) => (p.wardrobe || []).length >= 5),
  A("hund", "Bester Freund", "Adoptiere einen Hund.", 1, (g, p) => p.pet?.kind === "hund"),
  A("katze", "Samtpfote", "Adoptiere eine Katze.", 1, (g, p) => p.pet?.kind === "katze"),
  A("petbond", "Unzertrennlich", "Bindung zum Haustier über 90 %.", 2, (g, p) => (p.pet?.bond || 0) >= 90),
  A("handwerk", "Heimwerker/in", "Lerne drei Talentstufen.", 1, (g, p) => skillPoints(p) >= 3),
  A("meister", "Meister/in", "Eine Handwerk-Fähigkeit auf Stufe 5.", 2, (g, p) => Object.values(p.skills || {}).some((v) => v >= 5)),
  A("luxus", "Luxusleben", "Baue ein Luxus-Upgrade ein.", 2, (g, p) => (p.luxury || []).length > 0),
  A("pool", "Ab in den Pool", "Eigener Pool.", 3, (g, p) => (p.luxury || []).includes("pool")),
  A("partner", "Verliebt", "Gehe eine Beziehung ein.", 1, (g, p) => !!p.partner),
  A("hochzeit", "Ja, ich will!", "Heirate.", 2, (g, p) => !!p.partner?.verheiratet || !!p.partner?.married),
  A("kind", "Eltern", "Bekomme ein Kind.", 2, (g, p) => (p.kids || []).length > 0),
  A("freunde10", "Beliebt", "Zehn Bekanntschaften.", 1, (g, p) => Object.keys(p.contacts || {}).length >= 10),
  A("klipp1k", "Creator", "1.000 Follower.", 1, (g, p) => (p.followers || 0) >= 1000),
  A("klipp100k", "Influencer/in", "100.000 Follower.", 3, (g, p) => (p.followers || 0) >= 100000),
  A("partei", "Parteigründer/in", "Gründe eine eigene Partei.", 2, (g, p) => !!p.ownParty),
  A("stadtrat", "Stadtrat", "Erreiche ein politisches Amt (Rang 5).", 2, (g, p) => p.rank >= 4),
  A("minister", "Kabinett", "Werde Minister/in.", 3, (g, p) => p.rank >= 7),
  A("praesident", "Staatsoberhaupt", "Werde Präsident/in.", 3, (g, p) => p.rank >= 9),
  A("vip", "VIP", "Besuche eine VIP-Party.", 2, (g) => (g.player.x?.vip || 0) > 0),
  A("arcade", "Zocker/in", "Zehn Runden in der Spielhalle.", 0, (g) => (g.player.x?.arcade || 0) >= 10),
  A("streak7", "Treue Seele", "Sieben Tage in Folge gespielt.", 1, (g) => (g.streak?.best || 0) >= 7),
  A("knast", "Hinter Gittern", "Lande im Gefängnis.", 1, (g, p) => !!p.jail),
  A("weisseweste", "Weiße Weste", "100 Tage ohne Fahndung.", 1, (g, p) => g.day >= 100 && !wanted(p) && !p.jail),
  A("rivale", "Rivalen bezwungen", "Kontere den Erzrivalen fünfmal.", 2, (g) => (g.rival?.losses || 0) >= 5),
  A("dynastie", "Dynastie", "Spiele als dein Kind weiter.", 3, (g) => (g.dynasty?.gen || g.dynasty?.generation || 1) > 1),
  A("bus", "Öffi-Fan", "Fahre zehnmal Bus.", 0, (g, p) => (g.player.x?.busTotal || 0) >= 10),
];
// nur lesen: Gibt es neue Erfolge? (ohne den Spielstand zu verändern)
export function pendingAchievements(g) {
  const got = g.trophies || {};
  return ACHIEVEMENTS.some((a) => {
    if (got[a.id]) return false;
    try {
      return !!a.check(g, g.player);
    } catch {
      return false;
    }
  });
}
// silent: beim Spielstart – was die Biografie schon mitbringt (volljährig, Abschluss …) gilt als
// erreicht, wird aber nicht gefeiert (Bericht T1-29: Erfolge-Feuerwerk an Tag 1)
export function checkAchievements(g, { silent = false } = {}) {
  const p = g.player;
  const got = (g.trophies ||= {});
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (got[a.id]) continue;
    let ok = false;
    try {
      ok = !!a.check(g, p);
    } catch {
      ok = false;
    }
    if (ok) {
      got[a.id] = g.day || 1;
      fresh.push(a);
    }
  }
  if (silent) return [];
  if (fresh.length) for (const a of fresh) log(g, "leben", `Erfolg freigeschaltet: ${a.name} – ${a.desc}`, "good");
  return fresh;
}

// ---------------------------------------------------------------------
// Täglicher Takt (aus endDay)
// ---------------------------------------------------------------------
function hospitalDaily(g) {
  const p = g.player;
  if ((p.health ?? 100) < 8) {
    p.health = 42;
    // Kinder und Jugendliche zahlen keine Zuzahlung (§ 39 Abs. 4 SGB V); der Brief geht an die Eltern
    const kind = age(p) < 18;
    fx(p, { geld: kind ? 0 : -30, stress: 6, energie: -20 }, null, g);
    if (kind) addMail(g, { from: "Kinderklinik Kesselbach", subject: "Entlassungsbrief", body: `Liebe Eltern,\n\n${p.vorname} wurde mit Erschöpfung und Kreislaufproblemen aufgenommen und drei Tage bei uns behandelt. Für Kinder und Jugendliche fällt keine Zuzahlung an.\n\nBitte achten Sie auf genug Schlaf, regelmäßige Mahlzeiten und Pausen.` });
    else addMail(g, { from: "Klinikum Kesselbach", subject: "Entlassungsbrief", body: "Sie wurden mit Erschöpfung und Kreislaufproblemen eingeliefert und drei Tage stationär behandelt. Zuzahlung: 30 € (10 € pro Tag). Bitte schonen Sie sich." });
    log(g, "leben", kind ? "Zusammenbruch – drei Tage in der Kinderklinik. Mama und Papa waren die ganze Zeit da." : "Zusammenbruch – drei Tage im Klinikum Kesselbach.", "bad");
  }
}
export function extrasDaily(g) {
  hospitalDaily(g);
  petDaily(g);
  pawnDaily(g);
  marketDaily(g);
  policeDaily(g);
  auctionDaily(g);
  rivalDaily(g);
  partyDaily(g);
  politicsDaily(g);
  if (g.player.outfit === "luxus") fx(g.player, { ansehen: 0.05 }, null, g);
  for (const id of g.player.luxury || []) fx(g.player, LUXURY[id].eff, null, g);
  checkAchievements(g);
}
