// =====================================================================
//  Dynastie und Vererbung
//  Wird die Figur alt, abgewählt oder verurteilt, kann ein Kind (oder
//  Neffe/Nichte) übernehmen: Haus, Autos, Vermögen (nach Erbschaftsteuer)
//  und ein Teil des politischen Rufs gehen über.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { fx, log, addMail, addNews, pushPending, emptyBG, setRank, lawActive, portfolioValue, propsValue, fullName } from "./engine.js";
import { pick, rint, round2, fmtEUR, plural} from "./util.js";

const KIDS = ["Mia", "Leon", "Emilia", "Noah", "Lina", "Paul", "Ella", "Ben", "Clara", "Jakob", "Ida", "Matteo"];

export function ensureDynasty(p) {
  if (!p.dynasty) p.dynasty = { gen: 1, ancestors: [], kids: [] };
  const d = p.dynasty;
  // echte Kinder (Geburt im Spiel) haben Vorrang
  if (p.kids?.length) d.kids = p.kids.map((k) => ({ vorname: k.vorname, gender: k.gender, alter: k.alter, born: 2026 - k.alter }));
  while (d.kids.length < (p.kinder || 0)) d.kids.push({ vorname: KIDS[(d.kids.length * 5 + (p.vorname?.length || 3)) % KIDS.length], born: 2026 - Math.max(0, (p.alter || 30) - 26 - d.kids.length * 2) });
  return d;
}
// Erbschaftsteuer (vereinfacht nach Steuerklassen I und II)
export function inheritanceTax(g, estate, child) {
  const frei = child ? 400000 : 20000;
  const base = Math.max(0, estate - frei);
  const steps = child ? [[75000, 7], [300000, 11], [600000, 15], [6e6, 19], [13e6, 23], [26e6, 27], [Infinity, 30]] : [[75000, 15], [300000, 20], [600000, 25], [6e6, 30], [13e6, 35], [26e6, 40], [Infinity, 43]];
  let rate = steps.find(([lim]) => base <= lim)[1];
  if (lawActive(g, "erbschaft")) rate += 5;
  return { frei, base, rate, tax: round2((base * rate) / 100) };
}
export function heirs(g) {
  const p = g.player;
  const d = ensureDynasty(p);
  const list = d.kids.map((k, i) => ({ idx: i, vorname: k.vorname, gender: k.gender, alter: k.alter, child: true, label: k.alter != null ? `Kind, ${plural(k.alter, "Jahr", "Jahre")}` : "Kind" }));
  if (!list.length) list.push({ idx: -1, vorname: pick(KIDS), child: false, label: "Neffe/Nichte" });
  return list;
}
export function estateOf(g) {
  const p = g.player;
  const cars = (p.garage || []).reduce((s, c) => s + (c.value || 0), 0);
  return round2(Math.max(0, p.money) + portfolioValue(g, p) + propsValue(p) + cars);
}
export function successionPreview(g, heir) {
  const p = g.player;
  const estate = estateOf(g);
  const t = inheritanceTax(g, estate, heir.child);
  const share = heir.child ? 1 : 0.7;
  return {
    estate, ...t,
    ansehen: Math.round(10 + p.ansehen * 0.5 * share),
    beliebtheit: Math.round(8 + p.beliebtheit * 0.35 * share),
    netzwerk: Math.round(10 + p.netzwerk * 0.45 * share),
    followers: Math.round(p.followers * 0.4 * share),
    startRank: p.rank >= 4 ? 2 : 0,
  };
}

// reason: "alter" | "abwahl" | "urteil" | "tod" | "freiwillig"
export function succession(g, heirIdx, reason = "freiwillig") {
  const p = g.player;
  const d = ensureDynasty(p);
  const heir = heirs(g).find((h) => h.idx === heirIdx) || heirs(g)[0];
  const pv = successionPreview(g, heir);
  const years = Math.max(0, 22 - Math.max(0, (p.alter || 40) - 26 - (heir.idx >= 0 ? heir.idx * 2 : 0)));
  const ancestor = { name: fullName(p), alter: p.alter, rank: p.rank, title: D.rankName(p.rank, p.gender), reason, day: g.day, wealth: pv.estate, gesetze: p.stats.gesetze, skandale: p.stats.skandale };
  // Steuer vom Barvermögen (notfalls ins Minus)
  p.money = round2(p.money - pv.tax);
  const old = { ...p };
  const nv = heir.vorname;
  p.vorname = nv;
  // Weiterspielen als eigenes Kind: mit dessen Alter (auch als Kind oder Jugendliche/r)
  p.alter = heir.alter != null ? heir.alter : 22 + rint(0, 6);
  if (heir.gender) p.gender = heir.gender;
  p.kids = [];
  p.job = null;
  p.rente = 0;
  p.contacts = {};
  p.licenses = p.alter >= 18 ? { B: true } : {};
  p.edu = { level: p.alter >= 19 ? "abitur" : p.alter >= 16 ? "realschule" : p.alter >= 10 ? "grundschule" : "keine", fach: null };
  p.life = null;
  p.health = 86;
  p.stress = 25;
  p.psyche = 70;
  p.energie = 100;
  p.hunger = 80;
  p.bildung = Math.round(35 + old.bildung * 0.3);
  p.erfahrung = Math.round(old.erfahrung * 0.15);
  p.ansehen = pv.ansehen;
  p.beliebtheit = pv.beliebtheit;
  p.netzwerk = pv.netzwerk;
  p.followers = pv.followers;
  p.loyalitaet = 50;
  p.familie = 60;
  p.partner = null;
  p.kinder = 0;
  p.course = null;
  p.therapie = null;
  p.bg = emptyBG();
  p.minijobMonat = 0;
  p.schwarzMonat = 0;
  p.hidden = { korruption: 0, verdacht: Math.round((old.hidden.verdacht || 0) * 0.3), karma: Math.round((old.hidden.karma || 0) * 0.3), schwarzgeld: 0, sucht: 0, geheimnis: "", kompromat: [], fakeDiplom: false };
  p.stats = { gesetze: 0, skandale: 0, wahlen: 0, akten: 0, aktenFehler: 0 };
  p.flags = { beurteilung: 50, akten: { ok: 0, fehl: 0 }, anerkennung: true, dynastyBonus: true };
  p.cd = {};
  p.blockedUntil = 0;
  p.blockReason = "";
  p.warnings = 0;
  p.warnedUntil = 0;
  p.history = [];
  p.lowPopDays = 0;
  p.carKmToday = 0;
  if (p.docs) {
    const y = 2026 - p.alter;
    p.docs.geburtsdatum = `${String(rint(1, 28)).padStart(2, "0")}.${String(rint(1, 12)).padStart(2, "0")}.${y}`;
    p.docs.familienstand = "ledig";
  }
  setRank(g, p, p.alter < 18 ? 0 : pv.startRank, { force: true, quiet: true });
  p.daysInRank = 0;
  d.ancestors.unshift(ancestor);
  d.gen++;
  d.kids = [];
  d.lastYears = years;
  g.over = null;
  g.pending = g.pending.filter((x) => x.type !== "gameover" && x.type !== "dynasty");
  g.alerts = [];
  g.election.reg = null;
  g.laptop = { password: "Kesselbach" + p.docs.geburtsdatum.slice(-4), logins: 0, remember: false };
  g.clock = 7;
  const reasonText = { alter: "geht in den Ruhestand", abwahl: "zieht sich nach der Wahlniederlage zurück", urteil: "muss ins Gefängnis", tod: "ist verstorben", freiwillig: "übergibt an die nächste Generation" }[reason];
  addNews(g, `${ancestor.name} ${reasonText} – ${nv} ${p.nachname} übernimmt das Familienerbe`, "tagesblatt", "neutral", "p");
  addMail(g, {
    from: "Notariat Dr. Kessler & Partner",
    subject: "Testamentseröffnung und Erbschein",
    body: `Sehr geehrte/r ${nv} ${p.nachname},\n\nim Nachlass von ${ancestor.name} wurde Ihnen als ${heir.label === "Kind" ? "Kind" : "Neffe/Nichte"} das gesamte Vermögen vermacht.\n\nNachlasswert: ${fmtEUR(pv.estate)}\nFreibetrag: ${fmtEUR(pv.frei)}\nErbschaftsteuer (${pv.rate} %): ${fmtEUR(pv.tax)}\n\nZum Erbe gehören die Wohnung bzw. das Haus (${D.HOUSING[p.housing]?.name}), ${(p.garage || []).length} Fahrzeug(e) und alle Wertpapiere. Kredite gehen ebenfalls über.\n\nMit freundlichen Grüßen\nNotariat Dr. Kessler & Partner`,
  });
  log(g, "leben", `Generation ${d.gen}: ${nv} ${p.nachname} übernimmt (${reasonText}). Erbschaftsteuer ${fmtEUR(pv.tax)}.`, "neutral");
  pushPending(g, { type: "info", title: years > 0 ? `${plural(years, "Jahr", "Jahre")} später …` : "Ein neues Kapitel", text: `${ancestor.name} ${reasonText}. Du spielst jetzt als ${nv} ${p.nachname} (${plural(p.alter, "Jahr", "Jahre")}) weiter – mit dem Haus, ${fmtEUR(Math.max(0, p.money))} auf dem Konto und dem guten (oder schlechten) Namen der Familie.`, tone: "neutral" });
  return { msg: `${nv} ${p.nachname} übernimmt.`, tone: "good", title: "Generationswechsel", sfx: "levelup" };
}

// Täglich: Geburtstage, Rente ab 67, Tod im hohen Alter, Wahlniederlagen
export function dynastyDaily(g) {
  const p = g.player;
  ensureDynasty(p);
  const f = p.flags;
  // Älter wird man über „+1 Jahr“ (Lebensjahr-Missionen), nicht automatisch
  const offer = (reason, title, text, forced = false) => {
    if (g.pending.some((x) => x.type === "dynasty")) return;
    pushPending(g, { type: "dynasty", reason, title, text, forced });
  };
  // Abwahl/Absturz aus einem höheren Amt erkennen
  if ((f.lastRank ?? p.rank) >= 4 && p.rank < (f.lastRank ?? 0) && !f.dynastyAsked) {
    f.dynastyAsked = g.day;
    offer("abwahl", "Ende einer Ära?", `Du hast dein Amt als ${D.rankName(f.lastRank, p.gender)} verloren. Willst du weitermachen oder übernimmt die nächste Generation der Familie?`);
  }
  f.lastRank = p.rank;
  if (p.alter >= 67 && (!f.renteAsk || g.day - f.renteAsk > 180)) {
    f.renteAsk = g.day;
    offer("alter", "Zeit für den Ruhestand?", `Mit ${p.alter} Jahren könntest du in Rente gehen. Dein Erbe würde übernehmen.`);
  }
  if (p.alter >= 90 && p.health < 15 && Math.random() < 0.02) offer("tod", "Abschied", `${p.vorname} ${p.nachname} ist friedlich eingeschlafen. Die Familie trauert – und das Erbe geht weiter.`, true);
}
