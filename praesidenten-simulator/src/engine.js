// =====================================================================
//  Präsidenten-Simulator · Simulations-Engine
//  Spieleentwickler: Niyadim
// =====================================================================
import { extrasDaily, extrasMonthly, extraMonthItems } from "./extras.js";
import { HUNGER_PER_DAY, motivated } from "./needs.js";
import * as D from "./data.js";
import { socialDay } from "./social.js";
import { renoDaily } from "./renovation.js";
import { carDaily } from "./cars.js";
import { carLifeDaily } from "./carlife.js";
import { networkDaily, resolveFavor } from "./network.js";
import { weatherDaily } from "./effects.js";
import { dynastyDaily } from "./dynasty.js";
import { MAX_AGE, genderOf, startEdu, eduN, ensureYear, EDU, FAECHER, stageOf, BIOS } from "./life.js";
import { inSchool, ensureSchule, schuleVon } from "./school.js";
import { jobSalary, jobLabel, isWorkday, currentJob } from "./jobs.js";
import { romanceDaily } from "./romance.js";
import {
  rnd, rint, chance, pick, clamp, round2, wpick, uid, fmtEUR, fmtNum, fmtDate, fmtDay, dateOf, weekday, isWeekend,
  nextWeekday, lastDayOfMonth, makeIBAN, makeSteuerId, makeAusweisNr, validIBAN, validSteuerId, cleanIBAN, norm, num, MONTHS, plural } from "./util.js";

// ---------------------------------------------------------------------
// Grundlagen
// ---------------------------------------------------------------------
export const fullName = (p) => (p ? `${p.titel ? p.titel + " " : ""}${p.vorname} ${p.nachname}` : "—");
export const plainName = (p) => `${p.vorname} ${p.nachname}`;
export const person = (g, id) => (id === "p" ? g.player : g.bots.find((b) => b.id === id));
export const everyone = (g) => [g.player, ...g.bots];
export const lawActive = (g, id) => !!g.laws[id]?.active;
export const crisisActive = (g, type) => g.crises.some((c) => c.type === type);
export const diff = (g) => D.DIFFS[g.diff] || D.DIFFS.normal;
// Minderjährige bekommen keinen Überziehungskredit (Jugendkonto nur auf Guthabenbasis)
// Dispo: nach Rang, mit festem Job (Jobbörse) etwa zwei Monatsnetto (Bericht T1-03)
export const dispo = (p) => ((p.alter ?? 30) < 18 ? 0 : Math.max(D.DISPO[p.rank] || 800, p.job && p.rank < 2 ? Math.round((jobSalary(p) * 0.65 * 2) / 100) * 100 : 0));
export const gauss = () => {
  const u = Math.random() || 1e-9, v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
// Minderjährige haben keinen „Rang“: Sie sind Kleinkind, Kita-Kind, Schulkind oder Jugendliche/r
export function kidTitle(p) {
  const a = p.alter ?? 30;
  if (a >= 18) return null;
  const s = stageOf(a);
  if (s.id === "jugend") return p.gender === "w" ? "Jugendliche" : "Jugendlicher";
  if (s.id === "schule" || s.id === "grund") return p.gender === "w" ? "Schülerin" : "Schüler";
  return s.name;
}
// Name der Karriere-App: für Kinder „Zukunft“ statt „Jobcenter“
export const amtName = (p) => ((p.alter ?? 30) < 18 && p.rank === 0 ? "Zukunft" : D.RANKS[p.rank].amt);
// Geschlecht einer Person: gespeichert (Spieler/in, Kinder, Kolleg/innen) oder aus dem Vornamen (KI-Mitspieler)
export const genderOfP = (p) => (p?.gender === "w" || p?.gender === "m" ? p.gender : genderOf(p?.vorname || ""));
export function rankTitle(g, p) {
  if (p.rank === 0 && (p.alter ?? 30) < 18) return kidTitle(p);
  // Mit festem Beruf ist man nicht mehr „arbeitslos“: dann zählt die Berufsbezeichnung
  if (p.rank === 0 && p.job && jobLabel(p)) return jobLabel(p);
  const w = genderOfP(p) === "w";
  if (p.rank === 7) return p.ressort && D.RESSORTS[p.ressort] ? `${w ? "Ministerin" : "Minister"} für ${D.RESSORTS[p.ressort]}` : `${w ? "Ministerin" : "Minister"} ohne Geschäftsbereich`;
  if (p.rank === 5) return `${w ? "Bürgermeisterin" : "Bürgermeister"} von ${p.id === g.nation.buergermeisterId ? "Kesselbach" : p.ort === ORT_K ? "Bad Kesselbrunn" : p.ort}`;
  if (p.rank === 9 && p.id !== g.nation.praesidentId) return w ? "Präsidentin a. D." : "Präsident a. D.";
  if (p.rank === 8 && p.id !== g.nation.kanzlerId) return w ? "Kanzlerin a. D." : "Kanzler a. D.";
  return D.rankName(p.rank, w ? "w" : "m");
}
const ORT_K = D.ORT;

const KEYMAP = {
  geld: "money", money: "money", gesundheit: "health", health: "health", energie: "energie", stress: "stress", psyche: "psyche",
  hunger: "hunger", ansehen: "ansehen", beliebtheit: "beliebtheit", netzwerk: "netzwerk", bildung: "bildung", erfahrung: "erfahrung",
  loyalitaet: "loyalitaet", schufa: "schufa", familie: "familie", vorrat: "vorrat", followers: "followers",
};
const GAINS = ["ansehen", "beliebtheit", "netzwerk", "bildung", "erfahrung"];

// Werte verändern und die tatsächlichen Änderungen protokollieren
export function fx(p, eff, out, g) {
  if (!eff) return out;
  for (const [k, v0] of Object.entries(eff)) {
    let v = Number(v0);
    if (!v || isNaN(v)) continue;
    if (p.isPlayer && g && v > 0 && GAINS.includes(k)) v *= diff(g).gain;
    if (k === "beliebtheit" && v > 0 && p.bgId === "strasse") v *= 1.4;
    if (k === "stress" && v > 0 && p.partner?.job === "lehramt" && p.partner.level > 40) v *= 0.85;
    if (D.HIDDEN_KEYS.includes(k)) {
      const b = p.hidden[k] || 0;
      p.hidden[k] = k === "schwarzgeld" ? Math.max(0, round2(b + v)) : clamp(b + v, k === "karma" ? -100 : 0, 100);
      out && out.push([k, p.hidden[k] - b]);
      continue;
    }
    const f = KEYMAP[k];
    if (!f) continue;
    const b = p[f] ?? 0;
    if (f === "money") p.money = round2(b + v);
    else if (f === "erfahrung" || f === "followers") p[f] = Math.max(0, Math.round((b + v) * 10) / 10);
    else if (f === "vorrat") p.vorrat = Math.max(0, Math.min(40, Math.round(b + v)));
    else p[f] = clamp(b + v);
    out && out.push([k, p[f] - b]);
  }
  return out;
}

export function log(g, cat, text, tone = "neutral") {
  g.log.unshift({ id: uid(), day: g.day, cat, text, tone });
  if (g.log.length > 500) g.log.length = 500;
}
export function addMail(g, m) {
  g.mail.unshift({ id: uid(), day: g.day, read: false, kind: "brief", ...m });
  if (g.mail.length > 150) g.mail.length = 150;
}
export function addNews(g, text, src = "tagesblatt", tone = "neutral", about = null) {
  g.news.unshift({ id: uid(), day: g.day, text, src, tone, about });
  if (g.news.length > 90) g.news.length = 90;
}
export function pushPending(g, item) {
  g.pending.push({ id: uid(), day: g.day, ...item });
}
function info(g, title, text, tone = "neutral", deltas = null) {
  pushPending(g, { type: "info", title, text, tone, deltas });
  log(g, "ereignis", `${title}: ${text}`, tone);
}
function choice(g, ev, title, text, options, data = {}) {
  pushPending(g, { type: "choice", ev, title, text, options, data });
}
export const makeAZ = (pre = "BG") => `${pre}-${rint(100, 999)}-${rint(10000, 99999)}/27`;

// ---------------------------------------------------------------------
// Personen
// ---------------------------------------------------------------------
// Alte Spielstände: Ein Kind mit eigenem Bürgergeld-Verfahren gibt es nicht – das Jobcenter stellt es ein
// load: beim Laden eines alten Spielstands auch Rechnungen und Minus bereinigen
// Nur EINE bezahlte Vollzeitstelle: Praktikum, Sachbearbeitung und alle Ämter (Rang ≥ 2)
// lassen einen Beruf aus der Jobbörse ruhen – wie bei Mandatsträgern (§ 2 AbgG):
// Fällt man unter Rang 2 zurück, geht es im alten Job weiter. Vorher wurden auf Rang 2–3
// beide Gehälter gezahlt und ab Rang 4 lief der Job unbezahlt weiter (Bericht V-02).
export function oneFullTimeJob(g, p, old = p.rank) {
  if (!p) return;
  if (p.rank >= 2 && p.job) {
    p.jobRuht = p.job;
    p.job = null;
    const t = jobLabel({ ...p, job: p.jobRuht });
    if (g?.log) {
      addMail(g, { from: "Personalabteilung", subject: "Dein Arbeitsverhältnis ruht", body: `Guten Tag ${plainName(p)},\n\nfür deine neue Aufgabe (${D.rankName(p.rank, p.gender)}) stellen wir dich frei. Deine Stelle als ${t} ruht so lange – du bekommst in dieser Zeit kein Gehalt von uns. Endet deine neue Aufgabe, kannst du zu uns zurückkommen.\n\nViel Erfolg!` });
      log(g, "karriere", `Dein Job als ${t} ruht, solange du ${D.rankName(p.rank, p.gender)} bist. Es gibt nur ein Gehalt.`, "neutral");
    }
  } else if (p.rank < 2 && old >= 2 && p.jobRuht && !p.job) {
    p.job = { ...p.jobRuht, monthDays: 0, lastWork: g?.day ?? p.jobRuht.lastWork, since: g?.day ?? p.jobRuht.since };
    p.jobRuht = null;
    if (g?.log) log(g, "karriere", `Du kehrst in deinen alten Job zurück: ${jobLabel(p)}.`, "good");
  }
}

export function fixMinor(g, load = false) {
  const p = g?.player;
  // alte Spielstände: Job und Amt (Rang ≥ 2) gleichzeitig → Job ruht; Bundestag ohne festes Wahlergebnis
  if (load && p && p.rank >= 2 && p.job) oneFullTimeJob(g, p);
  if (load && g?.nation?.polls && !g.nation.sitze) g.nation.sitze = pollSeats(g);
  if (!p || (p.alter ?? 30) >= 18) return false;
  let fixed = false;
  // Offene Rechnungen (Handy, Krankenkasse, Zahnarzt …) übernehmen die Eltern
  const offen = load ? (g.bills || []).filter((b) => !b.paid) : [];
  if (offen.length) {
    for (const b of offen) {
      b.paid = true;
      b.paidDay = g.day;
      b.byParents = true;
    }
    addMail(g, { from: "Mama & Papa", subject: "Wir haben das geregelt", body: `Die ${offen.length === 1 ? "Rechnung" : `${offen.length} Rechnungen`} an dich haben wir bezahlt. Solange du ein Kind bist, kümmern wir uns um Krankenkasse, Handy und Arzt. Du bist familienversichert!` });
    fixed = true;
  }
  if (load && p.money < 0) {
    p.money = 0;
    fixed = true;
  }
  if (!p.bg || p.bg.status === "none") return fixed;
  p.bg = emptyBG();
  addMail(g, { from: "Jobcenter Kesselbach", subject: "Ihr Antrag auf Bürgergeld", body: "Ein eigener Antrag auf Bürgergeld ist erst ab 18 Jahren möglich. Minderjährige gehören zur Bedarfsgemeinschaft ihrer Eltern (§ 7 Abs. 3 SGB II). Das Verfahren wurde eingestellt – deine Eltern sorgen für Wohnung, Essen und Kleidung." });
  return true;
}
export function emptyBG() {
  return {
    status: "none", az: null, filedDay: null, checkDay: null, decisionDay: null, deadline: null, errors: [], form: null,
    amount: 0, breakdown: null, sanktion: 0, sanktionUntil: 0, sanktionGrund: null, termin: null, bewerbungenMonat: 0,
    belehrt: false, needsVM: false, vmSince: null, ueberzahlung: 0, lie: 0, routine: null, reason: null, gutschein: false,
    received: 0, since: null, bis: null, wba: null, widerspruch: null, lastBescheid: null, meldeEinkommen: false, nachfCount: 0, history: [],
  };
}
function basePerson(o) {
  return {
    id: o.id, isPlayer: !!o.isPlayer, vorname: o.vorname, nachname: o.nachname, titel: o.titel || "", alter: o.alter,
    bgId: o.bgId || null, beruf: o.beruf || "", ort: o.ort || D.ORT, color: o.color || "#e6c14f",
    rank: o.rank || 0, daysInRank: o.daysInRank ?? 0, money: o.money ?? 0, health: o.health ?? 70, stress: o.stress ?? 40,
    psyche: o.psyche ?? 60, hunger: o.hunger ?? 72, ansehen: o.ansehen ?? 10, beliebtheit: o.beliebtheit ?? 10, netzwerk: o.netzwerk ?? 10,
    bildung: o.bildung ?? 20, erfahrung: o.erfahrung || 0, energie: 100, loyalitaet: o.loyalitaet ?? 50, schufa: o.schufa ?? 85,
    familie: o.familie ?? 55, vorrat: o.vorrat ?? 4, followers: o.followers ?? rint(40, 300),
    party: o.party || null, ressort: o.ressort || null, quals: [...(o.quals || [])], housing: o.housing || "einzimmer", mietFaktor: 1,
    course: null, bg: emptyBG(), minijobMonat: 0, schwarzMonat: 0, partner: null, kinder: o.kinder || 0, hobbies: {}, portfolio: {},
    props: [], kredit: null, therapie: null, lastschrift: {}, gym: false,
    hidden: { korruption: 0, verdacht: 0, karma: 0, schwarzgeld: 0, sucht: 0, geheimnis: "", kompromat: [], fakeDiplom: false, ...(o.hidden || {}) },
    strategy: o.strategy || null, traits: o.traits || null, relation: 0, ally: false, mood: "neutral",
    current: "", history: [], warnedUntil: 0, warnings: 0, blockedUntil: 0, blockReason: "", flags: {}, cd: {}, lowPopDays: 0,
    stats: { gesetze: 0, skandale: 0, wahlen: 0, akten: 0, aktenFehler: 0 },
  };
}
const BOT_HOUSING = ["wg", "einzimmer", "wg", "zweizimmer", "zweizimmer", "villa", "altbau", "altbau", "penthouse", "villa"];

function addressFor(p, hid) {
  if (hid === "notunterkunft") return "Hafenweg 3";
  if (hid === "eltern") return p.docs?.elternStrasse || "Gartenweg 12";
  return `${pick(D.STREETS)} ${rint(1, 98)}`;
}
function makeDocs(p, alter, B) {
  const pad = (n) => String(n).padStart(2, "0");
  const year = 2026 - alter;
  const docs = {
    geburtsdatum: `${pad(rint(1, 28))}.${pad(rint(2, 12))}.${year}`,
    steuerId: makeSteuerId(),
    iban: makeIBAN("37050299", String(rint(100000000, 9999999999))),
    bank: "Sparkasse Kesselbach",
    ausweisNr: makeAusweisNr(),
    familienstand: B.familienstand,
    staatsangehoerigkeit: "deutsch",
    elternStrasse: `${pick(D.STREETS)} ${rint(1, 80)}`,
    plz: D.PLZ,
    ort: D.ORT,
    vermieter: pick(["Kesselbacher Wohnbau GmbH", "Hausverwaltung Brandt & Söhne", "Privat: E. Schulte", "Ardeck Immobilien KG"]),
  };
  docs.strasse = addressFor({ docs }, B.housing);
  return docs;
}

function initBotBG(g, b, status) {
  const s = b.bg;
  if (!status) return;
  s.status = status;
  s.az = makeAZ();
  s.filedDay = -rint(2, 9);
  if (status === "pruefung") {
    s.decisionDay = rint(3, 7);
    s.errors = [];
  }
  if (status === "bewilligt") {
    s.amount = 563 + 410;
    s.since = -40;
    s.bis = rint(80, 150);
    s.termin = { day: nextWeekday(rint(3, 10)), zeit: "10:15", raum: "1.08", sb: "N. Vogt" };
  }
}

// ---------------------------------------------------------------------
// Neues Spiel
// ---------------------------------------------------------------------
export function newGame({ vorname, nachname, alter, bgId, diffId, look, gender, edu, fach, bio }) {
  alter = Math.max(0, Math.min(MAX_AGE, Math.round(alter ?? 29)));
  const child = alter < 18;
  if (child) bgId = "kind";
  const B = D.BACKGROUNDS[bgId] || D.BACKGROUNDS.strasse;
  const Df = D.DIFFS[diffId] || D.DIFFS.normal;
  const s = { ...B.stats };
  s.money = Math.round(s.money < 0 ? s.money * (2 - Df.moneyMul) : s.money * Df.moneyMul + Df.moneyAdd);
  if (child) {
    s.money = alter >= 6 ? 5 * Math.min(alter, 12) : 0; // Sparschwein / Taschengeld
    s.bildung = Math.min(40, 2 + alter * 2);
  } else if (alter > 45) {
    s.health -= Math.round((alter - 45) * 0.5);
    s.ansehen += 4;
    s.netzwerk += 4;
  }
  if (!child && alter < 23) {
    s.health = Math.min(95, s.health + 5);
    s.ansehen = Math.max(0, s.ansehen - 3);
  }
  const p = basePerson({ id: "p", isPlayer: true, vorname, nachname, alter, bgId, ...s, rank: 0, daysInRank: 0, housing: B.housing, quals: B.quals, kinder: B.kinder || 0, vorrat: B.vorrat, color: "#e2bd5a", followers: rint(60, 240) });
  p.docs = makeDocs(p, alter, B);
  const laptopPw = "Kesselbach" + p.docs.geburtsdatum.slice(-4);
  p.look = look && typeof look === "object" ? { skin: look.skin, hair: look.hair, top: look.top, style: look.style | 0 } : null;
  // gewähltes Gesicht der echten 3D-Figur (nur ein Dateiname, nichts anderes durchlassen)
  if (p.look && typeof look.figur === "string" && /^[A-Za-z0-9_]{1,40}$/.test(look.figur)) p.look.figur = look.figur;
  // Leben: Geschlecht, Bildung, Führerscheine, Jahres-Missionen
  p.gender = gender === "w" ? "w" : gender === "m" ? "m" : genderOf(vorname);
  p.edu = startEdu({ alter, edu, fach });
  p.bildung = Math.max(p.bildung, [0, 8, 18, 28, 38, 48, 58, 68, 78][eduN(p.edu.level)]);
  p.licenses = {};
  // Führerschein nur, wenn er zur Biografie passt (vorher bekam ihn jede/r ab 20 geschenkt, Bericht T1-07):
  // Vorlagen mit „lic“ (Kfz-Mechatroniker, Fachärztin) oder eigener Text mit Führerschein/Auto/PKW.
  const preset = BIOS.find((x) => x.text === bio);
  const bioB = preset ? !!preset.lic : /führerschein|\bpkw\b|\bauto\b|\bautos\b|\bkfz/i.test(String(bio || ""));
  if (!child && alter >= 18 && bgId !== "strasse" && bioB) p.licenses.B = true;
  p.bio = bio ? String(bio).slice(0, 240) : "";
  ensureYear(p);
  if (B.anerkennung) p.flags.anerkennung = true;
  p.flags.beurteilung = 50;
  p.flags.akten = { ok: 0, fehl: 0 };

  const bots = D.BOT_TEMPLATES.map((t, i) => {
    const b = basePerson({ ...t, id: "b" + i, daysInRank: rint(18, 60) });
    b.relation = rint(-8, 12);
    b.housing = BOT_HOUSING[b.rank];
    b.vorrat = 10;
    b.hiddenSavings = t.hiddenSavings || 0;
    b.jobcenter = !!t.jobcenter;
    b.current = pick(D.BOT_ACTIONS[b.rank]).t;
    b.followers = Math.round(200 + b.beliebtheit * b.rank * 120 + rint(0, 900));
    return b;
  });

  const g = {
    v: 3, day: 1, diff: diffId in D.DIFFS ? diffId : "normal", player: p, bots,
    nation: {
      est: 30, mwst: 19, ust: 25, bgSatz: 563, mindestlohn: 13.9, staatskasse: 18, schulden: 2480, saldo: 0, einnahmen: 0, ausgaben: 0,
      arbeitslosigkeit: 6.1, wachstum: 0.7, inflation: 2.4, zufriedenheit: 48, sicherheit: 60, umwelt: 45, bildung: 55, spannung: 28, bereitschaft: 55,
      shock: { zufriedenheit: 0, wachstum: 0, arbeitslosigkeit: 0, inflation: 0, sicherheit: 0, spannung: 0 },
      polls: { SU: 24, VdM: 27, OL: 15, LR: 11, NB: 19 },
      praesidentId: "b0", kanzlerId: "b1", buergermeisterId: "b4",
      cabinet: { finanzen: null, arbeit: "b2", inneres: null, wirtschaft: null, gesundheit: null, bildung: null, verteidigung: null },
      coalition: ["VdM", "SU"], stability: 62, lastReformDay: -99, lastBudgetDay: -99, neuwahlDay: null, kuerzung: 1,
    },
    budget: Object.fromEntries(Object.entries(D.BUDGET).map(([k, v]) => [k, v.base])),
    city: { kasse: 6.5, hebesatz: 400, projects: {}, antraege: {} },
    market: { stocks: {} },
    clock: 7, prolog: false, tutorial: { step: 0 }, laptop: { password: laptopPw, logins: 0, remember: false }, weather: { type: "klar", day: 1 }, cityEvent: null, laws: {}, votes: [], crises: [], election: { reg: null, campaign: 0, tv: false, kanzlerKandidat: false },
    pending: [], alerts: [], log: [], mail: [], news: [], hist: [], live: [], bills: [], akten: [], tasks: [], tops: [], adminLog: [],
    today: {}, over: null, terms: 0, victory: false, opts: { autoEat: true }, startedAt: Date.now(),
  };
  bots.forEach((b) => initBotBG(g, b, D.BOT_TEMPLATES[Number(b.id.slice(1))].bgStatus));

  for (const [sym, s0] of Object.entries(D.STOCKS)) {
    const hist = [];
    let price = s0.price;
    for (let i = 0; i < 40; i++) {
      price = Math.max(0.5, price * Math.exp(s0.drift + gauss() * s0.vol));
      hist.push(round2(price));
    }
    g.market.stocks[sym] = { price: round2(price), prev: hist[hist.length - 2], hist, shock: 0 };
  }

  addMail(g, {
    from: "Stadt Kesselbach · Bürgeramt", subject: "Meldebestätigung", az: `MB-${rint(10000, 99999)}`,
    body: `Guten Tag ${vorname} ${nachname},\n\nhiermit bestätigen wir Ihre Anmeldung unter folgender Adresse:\n${p.docs.strasse}, ${D.PLZ} ${D.ORT}.\n\nBitte bewahren Sie diese Bestätigung für Behördengänge auf.\n\nMit freundlichen Grüßen\nIhr Bürgeramt`,
  });
  if (!child) addMail(g, {
    from: "Jobcenter Kesselbach", subject: "Hinweis: Leistungen nur auf Antrag", important: true,
    body: `Guten Tag ${vorname} ${nachname},\n\nBürgergeld wird nur auf Antrag gewährt (§ 37 SGB II). Leistungen werden ab dem Monat der Antragstellung erbracht.\n\nBitte reichen Sie den Hauptantrag mit den Anlagen KdU, VM und EK vollständig und unterschrieben ein. Persönliche Abgabe: Montag bis Freitag, Haus A, Erdgeschoss.\n\nBenötigte Nachweise: Personalausweis, Mietvertrag, Nebenkostenabrechnung, Kontoauszüge der letzten drei Monate, ggf. Einkommensnachweise.\n\nIhr Jobcenter Kesselbach`,
  });
  if (D.HOUSING[p.housing].kalt) {
    issueBill(g, p, { from: "Stadtwerke Kesselbach", title: "Stromabschlag Januar", amount: stromAbschlag(p), key: "strom", dueIn: 10 });
  }
  if (!child) issueBill(g, p, { from: "KesselNet Mobilfunk", title: "Handyrechnung Dezember", amount: 19.99, key: "handy", dueIn: 12 });
  if (child) {
    // Kinder bekommen das gesprochene Kinder-Tutorial (ohne Laptop-Passwort)
    g.tutorial = { step: 0, kid: true };
    addMail(g, { from: "Mama & Papa", subject: "Willkommen auf der Welt!", body: `Liebe/r ${vorname},\n\nwir freuen uns so sehr über dich. Kesselbach ist eine kleine Stadt mit großem Herzen – wir zeigen dir alles. Oben in der Mitte steht, was du dieses Lebensjahr lernen darfst. Wenn alles erledigt ist, wirst du mit „+1 Jahr“ älter.\n\nIn Liebe\nDeine Eltern` });
  }
  if (bgId === "gruender") issueBill(g, p, { from: "Inkasso Treuhand Nord", title: "Restforderung Büroleasing", amount: 640, key: null, dueIn: 21 });

  log(g, "system", `${vorname} ${nachname} beginnt ein neues Leben in Kesselbach (${plural(alter, "Jahr", "Jahre")}${p.edu.level !== "keine" ? ", " + EDU[p.edu.level].name : ""}${p.edu.fach ? " " + FAECHER[p.edu.fach] : ""}). Schwierigkeit: ${D.DIFFS[g.diff].name}.`, "good");
  addNews(g, "Präsidentin Demir: „Die Republik steht vor großen Aufgaben.“", "kanalk");
  addNews(g, "Kesselbach: Freibad bleibt auch diesen Sommer geschlossen", "tagesblatt", "bad");
  addNews(g, "Jobcenter meldet Rekord bei Wartezeiten – Personal fehlt", "beobachter", "bad");
  g.nation.sitze = pollSeats(g); // Ergebnis der letzten Bundestagswahl
  snapshot(g);
  refreshBudget(g);
  return g;
}

// ---------------------------------------------------------------------
// Rechnen: Einkommen, Miete, Bürgergeld
// ---------------------------------------------------------------------
export function gehaltBrutto(g, p) {
  const R = D.RANKS[p.rank];
  let b = R.gehalt;
  if (p.rank >= 6 && lawActive(g, "diaeten")) b *= 1.12;
  return Math.round(b);
}
export function netto(brutto, g) {
  if (brutto <= 603) return brutto;
  const soz = Math.min(brutto, 7550) * 0.205;
  const zvE = Math.max(0, brutto - 1050);
  const prog = 0.45 + 0.55 * Math.min(1, brutto / 12000);
  const steuer = zvE * (g.nation.est / 100) * prog * 1.15;
  return Math.round(brutto - soz - steuer);
}
// Monatliches Netto aus allen Quellen: Rang-Gehalt bzw. Minijob, Beruf aus der Jobbörse, Rente.
// Vermieter, Bank (Kredit) und Dispo rechnen damit – vorher kannten sie nur den Rang,
// ein Softwareentwickler auf Rang 0 galt als einkommenslos (Bericht T1-03).
export function monatsNetto(g, p) {
  let n = p.rank === 1 ? 603 : p.rank >= 2 ? netto(gehaltBrutto(g, p), g) : 0;
  if (p.job && p.rank < 2) n += netto(jobSalary(p), g);
  if (p.rente) n += p.rente;
  return Math.round(n);
}
export function rentParts(g, p) {
  const H = D.HOUSING[p.housing];
  if (H.buy) return { kalt: 0, nk: 0, warm: 0, hausgeld: H.hausgeld, kostgeld: 0 };
  let f = p.mietFaktor * (lawActive(g, "mietbremse") ? 0.9 : 1) * (g.city.projects.sozialwohnungen?.done ? 0.95 : 1);
  const kalt = Math.round(H.kalt * f);
  // Kinder zahlen kein Kostgeld – das Kinderzimmer bezahlen die Eltern
  return { kalt, nk: H.nk, warm: kalt + H.nk, kostgeld: (p.alter ?? 30) < 18 ? 0 : H.kostgeld || 0, hausgeld: 0 };
}
export function stromAbschlag(p) {
  return { einzimmer: 38, zweizimmer: 52, altbau: 74, penthouse: 120, etw: 85, villa: 240, sanierung: 45, eigenheim: 68 }[p.housing] || 0;
}
export const kindergeld = (g) => (lawActive(g, "kindergrundsicherung") ? 330 : 255);
export function anrechnung(income) {
  if (income <= 100) return 0;
  let frei = 100 + Math.min(Math.max(income - 100, 0), 420) * 0.2 + Math.min(Math.max(income - 520, 0), 480) * 0.3;
  return round2(Math.max(0, income - frei));
}
export function freibetrag(g, p) {
  return (lawActive(g, "grundsicherung") ? 15000 : 40000) + 15000 * (p.kinder || 0);
}
export function portfolioValue(g, p) {
  let v = 0;
  for (const [sym, h] of Object.entries(p.portfolio || {})) v += (g.market.stocks[sym]?.price || 0) * h.qty;
  return round2(v);
}
export function propsValue(p) {
  return (p.props || []).reduce((s, x) => s + x.value - x.loan, 0);
}
export function wealth(g, p) {
  return round2(p.money + portfolioValue(g, p) + propsValue(p) + (p.hidden.schwarzgeld || 0) - (p.kredit?.rest || 0));
}
export function bgIncome(p) {
  // Minijob (Rang 1 / Nebenjobs) UND ein Beruf aus der Jobbörse zählen als Einkommen.
  // Vorher fehlte der Jobbörsen-Lohn: volles Bürgergeld neben Vollzeitjob (Bericht V-02).
  return (p.rank === 1 ? 603 : p.minijobMonat || 0) + (p.job && currentJob(p) ? jobSalary(p) : 0);
}
export function bgCalc(g, p, incomeOverride) {
  const n = g.nation;
  const satz = n.bgSatz;
  const mehr = p.kinder ? round2(satz * 0.36) : 0;
  const kind = p.kinder ? 390 * p.kinder : 0;
  const kg = p.kinder ? kindergeld(g) * p.kinder : 0;
  const { warm } = rentParts(g, p);
  const grenze = 650 + (p.kinder ? 130 : 0);
  const kdu = D.HOUSING[p.housing].kostgeld || p.housing === "notunterkunft" ? 0 : Math.min(warm, grenze);
  const grund = lawActive(g, "grundeinkommen") ? 150 : 0;
  const income = incomeOverride ?? bgIncome(p);
  const anr = p.bg.meldeEinkommen || p.isPlayer === false ? anrechnung(income) : 0;
  const sank = round2((satz * (p.bg.sanktion || 0)) / 100);
  const total = Math.max(0, round2(satz + mehr + kind - kg + kdu + grund - anr - sank));
  return { satz, mehr, kind, kg, warm, kdu, grenze, grund, income, anr, sank, total, anrTheor: anrechnung(income) };
}

// ---------------------------------------------------------------------
// Rechnungen
// ---------------------------------------------------------------------
export function issueBill(g, p, { from, title, amount, key = null, dueIn = 14 }) {
  const bill = { id: uid(), from, title, amount: round2(amount), issued: g.day, due: g.day + dueIn, stage: 0, fees: 0, paid: false, key };
  if (key && p.lastschrift[key]) {
    if (p.money - amount >= -dispo(p)) {
      p.money = round2(p.money - amount);
      bill.paid = true;
      bill.paidDay = g.day;
      bill.auto = true;
    } else {
      bill.fees += 3.5;
      bill.note = "Rücklastschrift mangels Deckung";
    }
  }
  g.bills.unshift(bill);
  const paid = g.bills.filter((b) => b.paid);
  if (paid.length > 60) g.bills = g.bills.filter((b) => !b.paid || paid.indexOf(b) < 60);
  if (!bill.paid) {
    addMail(g, {
      from, subject: `Rechnung: ${title}`, kind: "rechnung", billId: bill.id, az: `RE-${rint(100000, 999999)}`,
      body: `Guten Tag ${plainName(p)},\n\nfür „${title}“ stellen wir Ihnen ${fmtEUR(amount, true)} in Rechnung.\n\nZahlbar bis ${fmtDate(bill.due)} auf das angegebene Konto.${bill.note ? `\n\nHinweis: ${bill.note}. Gebühr 3,50 €.` : ""}\n\nMit freundlichen Grüßen\n${from}`,
    });
  }
  return bill;
}
export const billTotal = (b) => round2(b.amount + b.fees);
export const openBills = (g) => g.bills.filter((b) => !b.paid);
export function payBill(g, id) {
  const p = g.player;
  const b = g.bills.find((x) => x.id === id);
  if (!b || b.paid) return { error: "Rechnung nicht gefunden" };
  const t = billTotal(b);
  if (p.money - t < -dispo(p)) return { error: `Nicht genug Geld (${fmtEUR(t, true)} nötig, Dispo ausgeschöpft)` };
  p.money = round2(p.money - t);
  b.paid = true;
  b.paidDay = g.day;
  if (b.onPay === "rueckforderung") p.bg.ueberzahlung = 0;
  log(g, "finanzen", `Rechnung bezahlt: ${b.title} (${fmtEUR(t, true)})`, "neutral");
  return { msg: `${b.title} bezahlt: ${fmtEUR(t, true)}`, deltas: [["geld", -t]] };
}
function billsTick(g) {
  const p = g.player;
  for (const b of g.bills) {
    if (b.paid || g.day <= b.due) continue;
    b.stage++;
    if (b.stage === 1) {
      b.fees += 5;
      b.due = g.day + 10;
      addMail(g, { from: b.from, subject: `1. Mahnung: ${b.title}`, kind: "mahnung", billId: b.id, important: true, body: `Guten Tag ${plainName(p)},\n\nsicher haben Sie übersehen, dass „${b.title}“ noch offen ist. Bitte überweisen Sie ${fmtEUR(billTotal(b), true)} (inkl. 5,00 € Mahngebühr) bis ${fmtDate(b.due)}.\n\n${b.from}` });
      fx(p, { stress: 2 });
    } else if (b.stage === 2) {
      b.fees += 10;
      b.due = g.day + 10;
      addMail(g, { from: b.from, subject: `2. Mahnung: ${b.title}`, kind: "mahnung", billId: b.id, important: true, body: `Guten Tag ${plainName(p)},\n\ntrotz Erinnerung ist „${b.title}“ weiterhin unbezahlt. Offener Betrag: ${fmtEUR(billTotal(b), true)}.\n\nSollte bis ${fmtDate(b.due)} kein Zahlungseingang erfolgen, übergeben wir die Forderung an ein Inkassounternehmen. Dies wird der Schufa gemeldet.\n\n${b.from}` });
      fx(p, { stress: 4 });
    } else if (b.stage === 3) {
      b.fees += 65;
      b.due = g.day + 21;
      b.from = "Inkasso Treuhand Nord (im Auftrag)";
      fx(p, { schufa: -15, stress: 6, psyche: -2 });
      addMail(g, { from: "Inkasso Treuhand Nord", subject: `Inkasso-Forderung: ${b.title}`, kind: "mahnung", billId: b.id, important: true, body: `Guten Tag ${plainName(p)},\n\nwir wurden mit dem Einzug der Forderung „${b.title}“ beauftragt. Gesamtforderung inkl. Inkassokosten: ${fmtEUR(billTotal(b), true)}.\n\nZahlen Sie bis ${fmtDate(b.due)}, um gerichtliche Schritte zu vermeiden. Ein Negativeintrag bei der Schufa ist erfolgt.\n\nInkasso Treuhand Nord` });
      log(g, "finanzen", `Inkasso! „${b.title}“ – Schufa-Eintrag.`, "bad");
    } else {
      const t = billTotal(b);
      if (p.money >= t) {
        p.money = round2(p.money - t - 40);
        b.paid = true;
        b.paidDay = g.day;
        info(g, "Kontopfändung", `Der Gerichtsvollzieher hat ${fmtEUR(t + 40, true)} von deinem Konto gepfändet („${b.title}“, inkl. 40 € Vollstreckungskosten).`, "bad");
      } else {
        b.due = g.day + 30;
        fx(p, { schufa: -12, stress: 10, psyche: -4 });
        info(g, "Vollstreckungsbescheid", `Wegen „${b.title}“ (${fmtEUR(t, true)}) wurdest du zur Vermögensauskunft geladen. Deine Schufa ist im Keller.`, "bad");
      }
    }
  }
}

// ---------------------------------------------------------------------
// Monatsposten
// ---------------------------------------------------------------------
export function monthItems(g, p, final = false) {
  const items = [];
  const R = D.RANKS[p.rank];
  if (p.rank === 1) {
    const soll = Math.max(1, p.flags.schichtSoll || 0);
    const ratio = final ? Math.min(1, (p.flags.schichtIst || 0) / soll) : 1;
    items.push({ label: "Minijob Kessel-Quelle (603-€-Basis)", amount: Math.round(603 * ratio), hint: final ? `${p.flags.schichtIst || 0} von ${plural(soll, "Schicht", "Schichten")}` : "bei allen Schichten" });
  } else if (R.gehalt) {
    const br = gehaltBrutto(g, p);
    items.push({ label: `Gehalt ${R.name} (netto)`, amount: netto(br, g), hint: `brutto ${fmtEUR(br)}` });
  }
  // Beruf aus der Jobbörse (Politik-Ämter zahlen über den Rang)
  if (p.job && p.rank < 4) {
    const br = jobSalary(p);
    const ratio = final ? Math.min(1, (p.job.monthDays || 0) / 14) : 1;
    items.push({ label: `Gehalt ${jobLabel(p)} (netto)`, amount: Math.round(netto(br, g) * ratio), hint: final ? `${p.job.monthDays || 0} Arbeitstage · brutto ${fmtEUR(br)}` : `brutto ${fmtEUR(br)}` });
  }
  if (p.rente) items.push({ label: "Altersrente (Rentenversicherung)", amount: p.rente });
  if ((p.alter ?? 30) < 18 && (p.alter ?? 30) >= 6) items.push({ label: "Taschengeld von den Eltern", amount: 15 + (p.alter - 6) * 4 });
  if (p.flags.nebenjob) items.push({ label: p.flags.nebenjob.name, amount: p.flags.nebenjob.amount, hint: "Nebeneinkunft" });
  if (p.bg.status === "bewilligt") items.push({ label: "Bürgergeld (Jobcenter)", amount: bgCalc(g, p).total, hint: p.bg.sanktion ? `Minderung ${p.bg.sanktion} %` : "Regelbedarf + KdU" });
  if (p.kinder) items.push({ label: "Kindergeld", amount: kindergeld(g) * p.kinder });
  const H = D.HOUSING[p.housing];
  const rp = rentParts(g, p);
  if (H.buy) items.push({ label: "Hausgeld Eigentum", amount: -H.hausgeld });
  else if (rp.kostgeld && (p.alter ?? 30) < 18) {
    /* Kinder zahlen kein Kostgeld */
  } else if (rp.kostgeld) items.push({ label: "Kostgeld an die Eltern", amount: -rp.kostgeld });
  else if (rp.warm) {
    items.push({ label: `Warmmiete (Dauerauftrag ${p.docs?.vermieter || "Vermieter"})`, amount: -rp.warm });
    if (p.partner?.zusammen) items.push({ label: `Mietanteil von ${p.partner.name}`, amount: Math.round(rp.warm * 0.4) });
  }
  if (crisisActive(g, "energie") && (rp.warm || H.buy)) items.push({ label: "Energiekrise: Nebenkostenaufschlag", amount: -60 });
  if (p.kinder) items.push({ label: "Kosten Kind (Kita, Kleidung, Schule)", amount: -240 * p.kinder });
  if (p.party) items.push(p.rank >= 4 ? { label: "Mandatsträgerabgabe an die Partei", amount: -Math.round(gehaltBrutto(g, p) * 0.04) } : { label: "Parteibeitrag", amount: -8 });
  for (const [hid, h] of Object.entries(p.hobbies || {})) if (D.HOBBIES[hid]?.beitrag && h.aktiv !== false) items.push({ label: `Beitrag: ${D.HOBBIES[hid].name}`, amount: -D.HOBBIES[hid].beitrag });
  if (p.kredit) items.push({ label: "Ratenkredit (Sparkasse)", amount: -p.kredit.rate });
  for (const pr of p.props || []) {
    if (pr.loan > 0) items.push({ label: `Baufinanzierung: ${pr.name}`, amount: -pr.rate });
    if (!pr.selbst) items.push({ label: `Mieteinnahmen: ${pr.name}`, amount: Math.round(pr.miete * 0.85 * (lawActive(g, "mietbremse") ? 0.9 : 1)), hint: "nach 15 % Instandhaltung" });
  }
  if (p.money < 0) items.push({ label: "Dispozinsen (13,2 % p. a.)", amount: -Math.round(-p.money * 0.011) });
  const w = wealth(g, p);
  if (lawActive(g, "vermoegen") && w > 2e6) items.push({ label: "Vermögensteuer", amount: -Math.round(((w - 2e6) * 0.01) / 12) });
  if (p.therapie?.status === "aktiv") items.push({ label: "Psychotherapie (Krankenkasse)", amount: 0, hint: "übernommen" });
  items.push(...extraMonthItems(g, p));
  return items;
}
// Familienversicherung über die Eltern (§ 10 SGB V): bis 23 ohne eigenen Job, bis 25 in Schule, Ausbildung oder Studium
export function familienversichert(p) {
  const a = p.alter ?? 30;
  if (a < 18) return true;
  if (p.job || p.rank > 0) return false;
  return a < 23 || (a < 25 && (inSchool(p) || !!p.edu?.lernt));
}
export function expectedBills(g, p) {
  // Kinder: familienversichert, Handy und Rundfunkbeitrag laufen über die Eltern. Nur ein eigenes Fitness-Abo (ab 16) zahlen sie selbst.
  if ((p.alter ?? 30) < 18) return p.gym ? [{ label: "Fitnessstudio", amount: 29, key: "gym" }] : [];
  const list = [];
  const s = stromAbschlag(p);
  if (s) list.push({ label: "Stromabschlag (Stadtwerke)", amount: s, key: "strom" });
  list.push({ label: "Handy (KesselNet)", amount: p.rank >= 5 ? 49.99 : 19.99, key: "handy" });
  if (!p.flags.rundfunkBefreit) list.push({ label: "Rundfunkbeitrag (quartalsweise 55,08 €)", amount: 18.36, key: "rundfunk" });
  if (p.rank === 0 && p.bg.status !== "bewilligt" && !familienversichert(p)) list.push({ label: "Freiwillige Krankenversicherung", amount: 224, key: "kv" });
  if (p.gym) list.push({ label: "Fitnessstudio", amount: 29, key: "gym" });
  if (p.flags.haftpflicht) list.push({ label: "Haftpflichtversicherung", amount: 5.9, key: "haft" });
  return list;
}
export function livingCost(g, p) {
  if ((p.alter ?? 30) < 18 && p.housing === "eltern") return 0; // Hygiene, Kleidung, Fahrten zahlen die Eltern
  let c = D.LIVING[p.rank];
  if (p.kinder) c += 3;
  return c;
}

// ---------------------------------------------------------------------
// Ränge
// ---------------------------------------------------------------------
export function reqStatus(g, p, rank) {
  const r = D.REQS[rank];
  if (!r) return [];
  const f = diff(g).req;
  const out = [];
  const add = (key, label, need, have) => out.push({ key, label, need, have, ok: have >= need });
  // Altersgrenzen: Minijob ab 15, Rathaus-Laufbahn und Politik erst als Volljährige/r, Präsidentenamt ab 40
  const minAge = rank <= 1 ? 15 : rank >= 9 ? D.PRAESIDENT_MIN_ALTER : 18;
  if ((p.alter ?? 30) < minAge) add("alter", "Mindestalter", minAge, p.alter ?? 0);
  if (r.gesundheit) add("gesundheit", "Gesundheit", Math.round(r.gesundheit * f), Math.round(p.health));
  if (r.bildung) add("bildung", "Bildung", Math.round(r.bildung * f), Math.round(p.bildung));
  if (r.daysInRank) add("daysInRank", "Tage im aktuellen Rang", r.daysInRank, p.daysInRank);
  for (const k of ["ansehen", "beliebtheit", "netzwerk", "erfahrung", "loyalitaet"]) if (r[k]) add(k, D.STAT_LABEL[k], Math.round(r[k] * f), Math.round(p[k]));
  if (r.party) out.push({ key: "party", label: "Parteimitglied", need: "ja", have: p.party ? "ja" : "nein", ok: !!p.party });
  for (const q of r.quals || []) out.push({ key: "q_" + q, label: `Kurs: ${D.COURSES[q].name}`, need: "✓", have: p.quals.includes(q) ? "✓" : "–", ok: p.quals.includes(q) });
  if (r.qualAny) {
    const ok = r.qualAny.some((q) => p.quals.includes(q));
    out.push({ key: "qa", label: `Kurs: ${r.qualAny.map((q) => D.COURSES[q].name).join(" oder ")}`, need: "✓", have: ok ? "✓" : "–", ok });
  }
  return out;
}
export const reqsMet = (g, p, rank) => reqStatus(g, p, rank).every((x) => x.ok);

function freeRessorts(g) {
  return Object.keys(D.RESSORTS).filter((r) => !g.nation.cabinet[r] || !person(g, g.nation.cabinet[r]) || person(g, g.nation.cabinet[r]).rank !== 7);
}

export function setRank(g, who, rank, opts = {}) {
  const old = who.rank;
  if (old === rank && !opts.force) return;
  const n = g.nation;
  // alte Ämter räumen
  if (old === 7 && who.ressort && n.cabinet[who.ressort] === who.id) n.cabinet[who.ressort] = null;
  if (rank !== 7) who.ressort = null;
  who.rank = rank;
  who.daysInRank = 0;
  who.lowPopDays = 0;
  if (rank === 7) {
    const r = opts.ressort || freeRessorts(g)[0] || null;
    who.ressort = r;
    if (r) n.cabinet[r] = who.id;
  }
  if (rank === 9) {
    const prev = n.praesidentId && n.praesidentId !== who.id ? person(g, n.praesidentId) : null;
    n.praesidentId = who.id;
    if (prev && prev.rank === 9) setRank(g, prev, 6, { quiet: true });
  } else if (n.praesidentId === who.id) {
    n.praesidentId = null;
  }
  if (rank === 8) {
    const prev = n.kanzlerId && n.kanzlerId !== who.id ? person(g, n.kanzlerId) : null;
    n.kanzlerId = who.id;
    if (prev && prev.rank === 8) setRank(g, prev, 6, { quiet: true });
  } else if (n.kanzlerId === who.id) {
    n.kanzlerId = null;
  }
  if (rank === 5 && opts.kesselbach) {
    const prev = n.buergermeisterId && n.buergermeisterId !== who.id ? person(g, n.buergermeisterId) : null;
    n.buergermeisterId = who.id;
    who.ort = D.ORT;
    if (prev && prev.rank === 5) setRank(g, prev, 4, { quiet: true });
  } else if (rank !== 5 && n.buergermeisterId === who.id) {
    n.buergermeisterId = null;
  }
  if (rank === 5 && !opts.kesselbach && !who.isPlayer && n.buergermeisterId !== who.id) who.ort = pick(["Bad Kesselbrunn", "Altdorf", "Talheim"]);
  if (rank === 5 && who.isPlayer && !opts.kesselbach) {
    n.buergermeisterId = "p";
  }
  // Vakanzen auffüllen
  if (!n.praesidentId) {
    const c = g.bots.filter((b) => b.rank >= 7 && b.id !== who.id).sort((a, b) => b.ansehen - a.ansehen)[0];
    if (c && rank !== 9) {
      n.praesidentId = c.id;
      c.rank = 9;
      c.daysInRank = 0;
      if (c.ressort) {
        n.cabinet[c.ressort] = null;
        c.ressort = null;
      }
      log(g, "politik", `${fullName(c)} übernimmt kommissarisch das Präsidentenamt.`);
    }
  }
  if (!n.kanzlerId) {
    const c = g.bots.filter((b) => b.rank >= 6 && b.rank < 9 && b.id !== who.id && n.coalition.includes(b.party)).sort((a, b) => b.ansehen - a.ansehen)[0];
    if (c && rank !== 8) {
      if (c.ressort) {
        n.cabinet[c.ressort] = null;
        c.ressort = null;
      }
      n.kanzlerId = c.id;
      c.rank = 8;
      c.daysInRank = 0;
      log(g, "politik", `${fullName(c)} wird neue Regierungschefin bzw. neuer Regierungschef.`);
    }
  }
  if (!n.buergermeisterId) {
    const c = g.bots.find((b) => b.rank === 5) || g.bots.filter((b) => b.rank === 4).sort((a, b) => b.ansehen - a.ansehen)[0];
    if (c && !(who.isPlayer && rank === 5)) {
      n.buergermeisterId = c.id;
      if (c.rank !== 5) {
        c.rank = 5;
        c.daysInRank = 0;
      }
      c.ort = D.ORT;
    }
  }
  // Folgen für den Spieler
  if (who.isPlayer) {
    const p = who;
    oneFullTimeJob(g, p, old);
    if (rank > old) p.stats.wahlen += opts.election ? 1 : 0;
    if (p.bg.status === "bewilligt" && rank >= 1 && old < rank) {
      if (!p.bg.needsVM) {
        p.bg.needsVM = true;
        p.bg.vmSince = g.day;
        p.bg.meldeEinkommen = false;
      }
    }
    if (rank === 1) {
      p.flags.schichten = [1, 3, 5];
      p.flags.abmahnungen = 0;
      p.flags.schichtSoll = 0;
      p.flags.schichtIst = 0;
    }
    if (rank === 3) g.akten = [];
    if (rank === 2) g.tasks = [];
    if (rank === 4) refillTops(g);
    if (rank >= 2) p.hunger = Math.max(p.hunger, 40);
    if (!opts.quiet) {
      const up = rank > old;
      log(g, "karriere", up ? `Beförderung! Du bist jetzt ${rankTitle(g, p)}.` : `Abstieg: Du bist jetzt ${rankTitle(g, p)}.`, up ? "good" : "bad");
      addMail(g, {
        from: rank >= 6 ? "Bundesverwaltung" : "Personalamt Stadt Kesselbach", subject: up ? `Ernennung: ${D.rankName(rank, genderOfP(p))}` : `Mitteilung: ${D.rankName(rank, genderOfP(p))}`, important: true,
        body: up ? `Guten Tag ${plainName(p)},\n\nmit Wirkung vom ${fmtDate(g.day)} sind Sie ${rankTitle(g, p)}.\nMonatliches Grundgehalt: ${fmtEUR(gehaltBrutto(g, p))} brutto.\n\nWir gratulieren und wünschen viel Erfolg.` : `Guten Tag ${plainName(p)},\n\nmit Wirkung vom ${fmtDate(g.day)} endet Ihr bisheriges Amt. Sie sind nun ${rankTitle(g, p)}.`,
      });
      if (up && rank >= 5) addNews(g, `${fullName(p)} ist neu ${rankTitle(g, p)}`, rank >= 8 ? "kanalk" : "tagesblatt", "good", "p");
      if (up) pushPending(g, { type: "rankup", rank, title: rankTitle(g, p) });
    }
  } else if (!opts.quiet) {
    log(g, "mitspieler", `${fullName(who)} ist jetzt ${rankTitle(g, who)}.`, rank > old ? "good" : "bad");
    if (rank >= 5) addNews(g, `${fullName(who)} wird ${rankTitle(g, who)}`, rank >= 8 ? "kanalk" : "tagesblatt");
  }
}

// ---------------------------------------------------------------------
// Wahltermine
// ---------------------------------------------------------------------
export const isKommunal = (d) => d > 0 && d % 14 === 0;
export const nextKommunal = (d) => (d % 14 === 0 ? d : (Math.floor(d / 14) + 1) * 14);
export const isBundestag = (g, d) => (d >= 56 && (d - 56) % 42 === 0) || g.nation.neuwahlDay === d;
export const nextBundestag = (g, d) => {
  const reg = d <= 56 ? 56 : 56 + Math.ceil((d - 56) / 42) * 42;
  return g.nation.neuwahlDay && g.nation.neuwahlDay >= d ? Math.min(reg, g.nation.neuwahlDay) : reg;
};
export const isPraesident = (d) => d >= 84 && (d - 84) % 56 === 0;
export const nextPraesident = (d) => (d <= 84 ? 84 : 84 + Math.ceil((d - 84) / 56) * 56);
export function electionFor(g, tier) {
  if (tier === "stadtrat" || tier === "buergermeister") return nextKommunal(g.day);
  if (tier === "bundestag") return nextBundestag(g, g.day);
  if (tier === "praesident") return nextPraesident(g.day);
  return null;
}
export function tierForRank(rank) {
  return { 3: "stadtrat", 4: "buergermeister", 5: "bundestag", 7: "praesident", 8: "praesident" }[rank] || null;
}
export const TIER_LABEL = { stadtrat: "Kommunalwahl: Stadtrat", buergermeister: "Kommunalwahl: Stadtoberhaupt", bundestag: "Bundestagswahl: Wahlkreis 147", praesident: "Präsidentenwahl" };
export const TIER_MULT = { stadtrat: 1, buergermeister: 3, bundestag: 7, praesident: 14 };

export function electionScore(g, p, campaign = 0, noise = true) {
  const poll = p.party ? g.nation.polls[p.party] : 6;
  let s = p.beliebtheit * 0.42 + p.ansehen * 0.22 + p.netzwerk * 0.12 + poll * 0.6 + campaign;
  if (p.hidden.verdacht > 60) s -= 6;
  if (p.quals.includes("rhetorik")) s += 2;
  if (p.isPlayer) {
    const allies = g.bots.filter((b) => b.ally).length;
    s += allies * 1.5 + (p.flags.botFollower ? 4 : 0);
  }
  if (noise) s += rnd(-7, 7);
  return s;
}

// ---------------------------------------------------------------------
// Parlament
// ---------------------------------------------------------------------
// Sitzverteilung des Bundestags: wird bei der Bundestagswahl festgeschrieben (nation.sitze) und gilt
// bis zur nächsten Wahl. Vorher wurde sie bei jeder Abstimmung aus den aktuellen Umfragen berechnet –
// abgestimmt hat ein Parlament, das nie gewählt wurde (Bericht T2-04).
export function seats(g) {
  const s = g.nation.sitze;
  return s && Object.keys(s).length ? { ...s } : pollSeats(g);
}
export function pollSeats(g) {
  const polls = g.nation.polls;
  const ok = Object.keys(polls).filter((k) => polls[k] >= 5);
  const sum = ok.reduce((s, k) => s + polls[k], 0);
  const out = {};
  let total = 0;
  for (const k of ok) {
    out[k] = Math.round((630 * polls[k]) / sum);
    total += out[k];
  }
  if (ok.length) out[ok[0]] += 630 - total;
  return out;
}
const REFORM_PREF = {
  est: { SU: 1, VdM: -1, OL: 0, LR: -2, NB: -1 },
  mwst: { SU: -1, VdM: 0, OL: 0, LR: 0, NB: -2 },
  ust: { SU: 1, VdM: -1, OL: 1, LR: -2, NB: 0 },
  bgSatz: { SU: 2, VdM: -1, OL: 1, LR: -2, NB: 0 },
  mindestlohn: { SU: 2, VdM: -1, OL: 1, LR: -2, NB: 1 },
  soziales: { SU: 2, OL: 1, VdM: -1, LR: -2, NB: 0 },
  rente: { SU: 1, VdM: 1, NB: 2, OL: 0, LR: -2 },
  gesundheit: { SU: 1, OL: 1, VdM: 0, LR: -1, NB: 1 },
  bildung: { SU: 1, OL: 1, VdM: 1, LR: 1, NB: 0 },
  polizei: { VdM: 1, NB: 2, OL: -1, SU: 0, LR: 0 },
  verteidigung: { VdM: 2, NB: 1, OL: -2, SU: -1, LR: 1 },
  infrastruktur: { SU: 1, OL: 1, VdM: 1, LR: 2, NB: 1 },
  umwelt: { OL: 2, SU: 1, VdM: -1, LR: -1, NB: -2 },
  verwaltung: { LR: 1, SU: 0, OL: 0, VdM: 0, NB: -1 },
  wirtschaft: { LR: 2, VdM: 1, SU: 0, OL: 0, NB: 0 },
};
export function reformAlign(changes) {
  const align = { SU: 0, VdM: 0, OL: 0, LR: 0, NB: 0 };
  for (const [k, d] of Object.entries(changes)) {
    if (!d || !REFORM_PREF[k]) continue;
    const mag = Math.min(2, Math.abs(d) / ({ est: 2, mwst: 2, ust: 3, bgSatz: 40, mindestlohn: 1 }[k] || 0.6));
    for (const party of Object.keys(align)) align[party] += Math.sign(d) * REFORM_PREF[k][party] * mag;
  }
  for (const k of Object.keys(align)) align[k] = clamp(Math.round(align[k]), -2, 2);
  return align;
}
function partyYes(g, party, bill, proposer) {
  const a = bill.align?.[party] ?? 0;
  let pYes = { 2: 0.95, 1: 0.8, 0: 0.5, "-1": 0.2, "-2": 0.05 }[String(a)] ?? 0.5;
  const coal = g.nation.coalition;
  const gov = proposer ? proposer.rank >= 7 : true;
  if (gov && coal.includes(party)) pYes = Math.min(0.97, pYes + 0.38 * (g.nation.stability / 100));
  if (gov && !coal.includes(party)) pYes -= 0.1;
  if (proposer) pYes += (proposer.ansehen - 50) / 400 + (proposer.netzwerk - 50) / 500 + (proposer.quals?.includes("vwl") ? 0.04 : 0);
  if (proposer?.isPlayer && proposer.party === party) pYes += (proposer.loyalitaet - 50) / 300;
  pYes -= (bill.controversy || 0) / 400;
  return clamp(pYes, 0.02, 0.98);
}
export function voteForecast(g, bill, proposer) {
  const S = seats(g);
  const parties = Object.keys(S);
  const ps = parties.map((k) => partyYes(g, k, bill, proposer));
  let chanceSum = 0, expYes = 0;
  const n = parties.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    let prob = 1, yes = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        prob *= ps[i];
        yes += S[parties[i]];
      } else prob *= 1 - ps[i];
    }
    if (yes > 315) chanceSum += prob;
  }
  parties.forEach((k, i) => (expYes += S[k] * ps[i]));
  return { chance: Math.round(chanceSum * 100), expYes: Math.round(expYes), detail: parties.map((k, i) => ({ party: k, seats: S[k], pYes: ps[i] })) };
}
function rollVote(g, bill, proposer) {
  const S = seats(g);
  let yes = 0;
  const detail = [];
  for (const k of Object.keys(S)) {
    const y = chance(partyYes(g, k, bill, proposer));
    if (y) yes += S[k];
    detail.push({ party: k, seats: S[k], yes: y });
  }
  return { passed: yes > 315, yes, no: 630 - yes, detail };
}
export function startVote(g, v) {
  const proposer = person(g, v.by);
  const bill = v.kind === "law" || v.kind === "repeal" ? { align: v.kind === "repeal" ? invertAlign(D.LAWS[v.lawId].align) : D.LAWS[v.lawId].align, controversy: D.LAWS[v.lawId].controversy } : { align: v.align, controversy: v.controversy || 20 };
  const vote = { id: uid(), day: g.day + (v.delay ?? 4), started: g.day, ...v, align: bill.align, controversy: bill.controversy, playerVote: null };
  vote.forecast = voteForecast(g, bill, proposer).chance;
  g.votes.push(vote);
  return vote;
}
const invertAlign = (a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, -v]));

function votesTick(g) {
  const due = g.votes.filter((v) => v.day <= g.day);
  g.votes = g.votes.filter((v) => v.day > g.day);
  for (const v of due) resolveVote(g, v);
}
function resolveVote(g, v) {
  const p = g.player;
  const proposer = person(g, v.by);
  if (v.vetoed) {
    log(g, "politik", `„${v.title}“ wurde per Präsidenten-Veto gestoppt.`, "bad");
    return;
  }
  const r = rollVote(g, { align: v.align, controversy: v.controversy }, proposer);
  const res = `${r.yes} Ja · ${r.no} Nein`;
  if (r.passed) {
    if (v.kind === "law") passLaw(g, v.lawId, proposer);
    else if (v.kind === "repeal") repealLaw(g, v.lawId, proposer);
    else if (v.kind === "reform") applyReform(g, v.values, proposer);
    else if (v.kind === "budget") applyBudget(g, v.values, proposer);
    log(g, "politik", `Bundestag beschließt „${v.title}“ (${res}).`, "good");
    addNews(g, `Bundestag beschließt ${v.title}`, "kanalk", "neutral");
    if (proposer?.isPlayer) {
      fx(p, { ansehen: 4, erfahrung: 6, stress: -3 }, null, g);
      pushPending(g, { type: "info", title: "Abstimmung gewonnen", text: `Der Bundestag hat „${v.title}“ angenommen (${res}).`, tone: "good" });
    }
  } else {
    log(g, "politik", `Bundestag lehnt „${v.title}“ ab (${res}).`, "bad");
    addNews(g, `Niederlage im Parlament: ${v.title} gescheitert`, "beobachter", "bad");
    if (proposer?.isPlayer) {
      fx(p, { ansehen: -3, stress: 6 }, null, g);
      if (p.rank >= 7) g.nation.stability = clamp(g.nation.stability - 4);
      pushPending(g, { type: "info", title: "Abstimmung verloren", text: `Der Bundestag hat „${v.title}“ abgelehnt (${res}).`, tone: "bad" });
    }
  }
  if (v.playerVote && p.rank >= 6) {
    const line = fraktionsLinie(g, p, v);
    if (v.playerVote === line) fx(p, { loyalitaet: 2 }, null, g);
    else if (v.playerVote !== "enthaltung") fx(p, { loyalitaet: -8, ansehen: 1 }, null, g);
  }
}
export function fraktionsLinie(g, p, v) {
  if (!p.party) return "enthaltung";
  const a = v.align?.[p.party] ?? 0;
  if (a >= 1) return "ja";
  if (a <= -1) return "nein";
  return g.nation.coalition.includes(p.party) ? "ja" : "nein";
}

export function passLaw(g, id, by) {
  const L = D.LAWS[id];
  const p = g.player;
  g.laws[id] = { active: true, since: g.day, by: by?.id || null };
  const n = g.nation;
  if (L.once) {
    if (L.once.staatskasse) n.staatskasse += L.once.staatskasse;
    if (L.once.schulden) n.schulden += L.once.schulden;
  }
  if (L.stocks) applyStockShock(g, L.stocks);
  for (const [party, a] of Object.entries(L.align)) n.polls[party] = clamp(n.polls[party] + a * 0.25, 1, 60);
  if (by) {
    fx(by, { beliebtheit: L.pop || 0, ansehen: L.ansehen || 1, erfahrung: 4 }, null, g);
    by.stats.gesetze++;
    if (by.party) fx(by, { loyalitaet: (L.align[by.party] || 0) * 5 }, null, g);
    if (by.isPlayer) insiderCheck(g, L);
  }
  if (id === "mietbremse") p.mietFaktor = Math.min(p.mietFaktor, 1);
  addMail(g, { from: "Bundesgesetzblatt", subject: `Verkündet: ${L.name}`, body: `${L.name}\n\n${L.desc}\n\nDas Gesetz tritt am Tag nach der Verkündung in Kraft (${fmtDate(g.day + 1)}).` });
  botReactLaw(g, id, +1);
}
export function repealLaw(g, id, by) {
  if (!g.laws[id]) return;
  g.laws[id].active = false;
  const L = D.LAWS[id];
  for (const [party, a] of Object.entries(L.align)) g.nation.polls[party] = clamp(g.nation.polls[party] - a * 0.2, 1, 60);
  if (by) fx(by, { beliebtheit: -(L.pop || 0) * 0.6 }, null, g);
  log(g, "politik", `Aufgehoben: ${L.name}.`);
  botReactLaw(g, id, -1);
}
function insiderCheck(g, L) {
  const p = g.player;
  if (!L.stocks) return;
  for (const [sym, v] of Object.entries(L.stocks)) {
    const h = p.portfolio[sym];
    if (h && v > 0 && h.lastBuy >= g.day - 6) {
      fx(p, { korruption: 6, verdacht: 9 }, null, g);
      log(g, "geheim", `Insiderhandel: ${D.STOCKS[sym].name} kurz vor Gesetzesbeschluss gekauft.`, "bad");
    }
  }
}

export const REFORM_FIELDS = {
  est: { label: "Einkommensteuer (Spitzenanteil)", unit: "%", min: 15, max: 50, step: 1 },
  mwst: { label: "Mehrwertsteuer", unit: "%", min: 5, max: 25, step: 1 },
  ust: { label: "Unternehmensteuer", unit: "%", min: 10, max: 40, step: 1 },
  bgSatz: { label: "Bürgergeld-Regelsatz", unit: "€", min: 350, max: 1000, step: 5 },
  mindestlohn: { label: "Mindestlohn", unit: "€/h", min: 10, max: 22, step: 0.1 },
};
export function reformPop(n, values) {
  const d = (k) => (values[k] ?? n[k]) - n[k];
  return round2(-d("est") * 1.2 - d("mwst") * 1.5 - d("ust") * 0.15 + d("bgSatz") / 25 + d("mindestlohn") * 1.2);
}
export function applyReform(g, values, by) {
  const n = g.nation;
  const delta = {};
  for (const k of Object.keys(REFORM_FIELDS)) if (values[k] != null && values[k] !== n[k]) delta[k] = values[k] - n[k];
  const pop = reformPop(n, values);
  for (const [k, d] of Object.entries(delta)) n[k] = round2(n[k] + d);
  n.lastReformDay = g.day;
  if (by) {
    fx(by, { beliebtheit: pop, ansehen: (delta.ust || 0) < 0 || (delta.est || 0) < 0 ? 2 : 0 }, null, g);
    if (by.isPlayer) by.stats.gesetze++;
  }
  n.shock.zufriedenheit += pop * 0.6;
  const txt = Object.entries(delta).map(([k, dd]) => `${REFORM_FIELDS[k].label} ${dd > 0 ? "+" : "−"}${fmtNum(Math.abs(dd), k === "mindestlohn" ? 2 : 0)} ${REFORM_FIELDS[k].unit}`).join(", ");
  log(g, "politik", `Steuer- und Sozialreform: ${txt}.`, pop >= 0 ? "good" : "bad");
  addNews(g, `Reform beschlossen: ${txt}`, "kanalk");
  botReactReform(g, delta);
}
export function applyBudget(g, values, by) {
  for (const [k, v] of Object.entries(values)) if (g.budget[k] != null) g.budget[k] = round2(clamp(v, D.BUDGET[k].min, D.BUDGET[k].max));
  g.nation.lastBudgetDay = g.day;
  log(g, "politik", "Neuer Bundeshaushalt in Kraft.", "good");
  addNews(g, "Haushalt verabschiedet: Neue Prioritäten der Regierung", "kanalk");
  if (by?.isPlayer) fx(by, { erfahrung: 6, ansehen: 2 }, null, g);
  refreshBudget(g);
}

// ---------------------------------------------------------------------
// Staatshaushalt
// ---------------------------------------------------------------------
export function bgEmpfaenger(g) {
  const n = g.nation;
  return Math.max(2, 5.4 + (n.arbeitslosigkeit - 6) * 0.55 + (n.bgSatz - 563) / 180 + (lawActive(g, "grundsicherung") ? -0.3 : 0));
}
export function budgetCalc(g) {
  const n = g.nation;
  const wf = 1 + n.wachstum * 0.03;
  const ein = [
    { k: "est", label: "Einkommensteuer", v: n.est * 0.92 * wf },
    { k: "mwst", label: "Mehrwertsteuer", v: n.mwst * 1.08 * wf },
    { k: "ust", label: "Unternehmensteuer", v: n.ust * 0.34 * wf },
  ];
  const aus = Object.entries(D.BUDGET).map(([k, b]) => ({ k, label: b.name, v: g.budget[k] * (n.kuerzung || 1) }));
  aus.push({ k: "bg", label: "Bürgergeld (Regelsatz + KdU)", v: (bgEmpfaenger(g) * (n.bgSatz + 410 + (lawActive(g, "grundeinkommen") ? 150 : 0))) / 1000 });
  aus.push({ k: "zinsen", label: "Zinsen auf Staatsschulden", v: n.schulden * 0.0012 });
  aus.push({ k: "sonst", label: "Pensionen, EU-Beiträge, Sonstiges", v: 1.5 });
  for (const id of Object.keys(g.laws)) {
    if (!g.laws[id].active) continue;
    const c = D.LAWS[id].kosten;
    if (c > 0) aus.push({ k: "law_" + id, label: `Gesetz: ${D.LAWS[id].name}`, v: c });
    if (c < 0) ein.push({ k: "law_" + id, label: `Gesetz: ${D.LAWS[id].name}`, v: -c });
  }
  const sumE = ein.reduce((s, x) => s + x.v, 0);
  const sumA = aus.reduce((s, x) => s + x.v, 0);
  return { ein, aus, sumE: round2(sumE), sumA: round2(sumA), saldo: round2(sumE - sumA) };
}
export function refreshBudget(g) {
  const b = budgetCalc(g);
  g.nation.einnahmen = b.sumE;
  g.nation.ausgaben = b.sumA;
  g.nation.saldo = b.saldo;
}

// ---------------------------------------------------------------------
// Bürgergeld
// ---------------------------------------------------------------------
export function bgDuration(g, p) {
  const parts = [{ label: "Grundbearbeitung", v: "9–14 Tage" }];
  // fest für diesen Tag statt bei jeder Anzeige neu gewürfelt (die Zeit „sprang“, Bericht V-05)
  let d = 9 + ((g.day * 7 + String(p.vorname || "").length * 3 + String(p.nachname || "").length) % 6);
  const add = (label, v) => {
    if (!v) return;
    d += v;
    parts.push({ label, v: (v > 0 ? "+" : "") + v + " Tage" });
  };
  if (lawActive(g, "digital")) add("Digitale Verwaltung", -5);
  if (g.city.projects.buergeramt?.done) add("Digitales Bürgeramt Kesselbach", -3);
  if (crisisActive(g, "cyber")) add("Hackerangriff auf Behörden-IT", 7);
  add("Verwaltungsbudget", Math.round((1 - g.budget.verwaltung / D.BUDGET.verwaltung.base) * 6));
  add("Schwierigkeitsgrad", Math.round((diff(g).bureau - 1) * 4));
  const nv = g.bots.find((b) => b.jobcenter && b.rank === 3);
  if (nv) {
    if (nv.stress > 75) add(`${fullName(nv)} ist überlastet`, 3);
    if (nv.relation > 30) add(`${fullName(nv)} mag dich`, -2);
    if (nv.relation < -30) add(`${fullName(nv)} kann dich nicht leiden`, 3);
    if (nv.blockedUntil > g.day) add(`${fullName(nv)} ist krank`, 4);
  }
  return { days: Math.max(3, d), parts };
}
export function bgRequiredDocs(g, p, f) {
  const req = { anl_ausweis: "Kopie des Personalausweises", anl_kontoauszuege: lawActive(g, "buerokratie") ? "Kontoauszüge des letzten Monats" : "Kontoauszüge der letzten drei Monate" };
  if (["miete", "untermiete"].includes(D.HOUSING[p.housing].wohnart)) {
    req.anl_mietvertrag = "Mietvertrag";
    req.anl_nk = "Nebenkostenabrechnung";
  }
  if (num(f?.einkommen) > 0 || bgIncome(p) > 0) req.anl_einkommen = "Einkommensnachweis (Lohnabrechnung)";
  return req;
}
export function validateBG(g, p, f, live = false) {
  const errors = [];
  const E = (field, ziffer, msg) => errors.push({ field, ziffer, msg });
  const d = p.docs;
  const full = `${p.vorname} ${p.nachname}`;
  if (!live) {
    if (!f.wahrheit) return { fatal: "Seite 5, Punkt 6: Das Häkchen „Ich versichere, dass meine Angaben richtig und vollständig sind“ fehlt. Ohne diese Versicherung ist der Antrag unwirksam.", field: "wahrheit", errors };
    if (!String(f.unterschrift || "").trim()) return { fatal: "Seite 5, letztes Feld: Die Unterschrift fehlt. Trag deinen vollständigen Namen ein.", field: "unterschrift", errors };
  }
  if (norm(f.nachname) !== norm(p.nachname)) E("nachname", "1.1", "Familienname stimmt nicht mit dem Personalausweis überein.");
  if (norm(f.vorname) !== norm(p.vorname)) E("vorname", "1.2", "Vorname stimmt nicht mit dem Personalausweis überein.");
  if (!/^\d{2}\.\d{2}\.\d{4}$/.test(String(f.geburtsdatum || "").trim())) E("geburtsdatum", "1.3", "Geburtsdatum fehlt oder hat nicht das Format TT.MM.JJJJ.");
  else if (String(f.geburtsdatum).trim() !== d.geburtsdatum) E("geburtsdatum", "1.3", "Geburtsdatum weicht vom Personalausweis ab.");
  if (norm(f.strasse) !== norm(d.strasse)) E("strasse", "1.4", "Straße und Hausnummer entsprechen nicht der Meldeadresse.");
  if (String(f.plz || "").trim() !== d.plz) E("plz", "1.4", "Postleitzahl falsch.");
  if (norm(f.ort) !== norm(d.ort)) E("ort", "1.4", "Wohnort falsch.");
  if (f.familienstand !== d.familienstand) E("familienstand", "1.5", "Familienstand stimmt nicht mit dem Melderegister überein.");
  const sid = String(f.steuerId || "").replace(/\s+/g, "");
  if (!validSteuerId(sid)) E("steuerId", "1.7", "Steuer-ID ungültig (11 Ziffern, Prüfziffer stimmt nicht).");
  else if (sid !== d.steuerId) E("steuerId", "1.7", "Steuer-ID gehört nicht zu Ihrer Person.");
  const H = D.HOUSING[p.housing];
  if (f.wohnart !== H.wohnart) E("wohnart", "2.1", "Angegebene Wohnsituation passt nicht zu den Unterlagen.");
  if (["miete", "untermiete"].includes(H.wohnart)) {
    const rp = rentParts(g, p);
    if (Math.abs(num(f.kaltmiete) - rp.kalt) > 1 || isNaN(num(f.kaltmiete))) E("kaltmiete", "2.2", "Kaltmiete weicht vom Mietvertrag ab.");
    if (Math.abs(num(f.nebenkosten) - rp.nk) > 1 || isNaN(num(f.nebenkosten))) E("nebenkosten", "2.3", "Nebenkosten weichen vom Mietvertrag ab.");
  }
  const iban = cleanIBAN(f.iban);
  if (!validIBAN(iban)) E("iban", "4.2", "IBAN ungültig (Prüfsumme stimmt nicht).");
  else if (iban !== d.iban) E("iban", "4.2", "Das angegebene Konto läuft nicht auf Ihren Namen.");
  if (norm(f.kontoinhaber) !== norm(full)) E("kontoinhaber", "4.3", "Kontoinhaber muss die antragstellende Person sein.");
  let lie = { vermoegen: 0, einkommen: 0 };
  let caught = false;
  if (!live) {
    const actualMoney = Math.round(p.money);
    const decl = num(f.kontostand);
    if (isNaN(decl)) E("kontostand", "3.1", "Kontostand nicht angegeben.");
    else if (decl > actualMoney + 50) E("kontostand", "3.1", "Angegebener Kontostand weicht von den Kontoauszügen ab.");
    else if (decl < actualMoney - 50) {
      lie.vermoegen += actualMoney - decl;
      if (f.anl_kontoauszuege && chance(0.75)) {
        caught = true;
        E("kontostand", "3.1", "Kontoauszüge zeigen einen höheren Kontostand als angegeben.");
      }
    }
    const pv = Math.round(portfolioValue(g, p) + propsValue(p));
    const declV = num(f.vermoegen) || 0;
    if (declV < pv - 100) {
      lie.vermoegen += pv - declV;
      if (chance(0.35)) {
        caught = true;
        E("vermoegen", "3.2", "Depot oder Immobilienbesitz nicht angegeben (Datenabgleich).");
      }
    }
    const inc = bgIncome(p);
    const declI = num(f.einkommen) || 0;
    if (declI > inc + 20) E("einkommen", "4.1", "Angegebenes Einkommen passt nicht zu den Nachweisen.");
    else if (declI < inc - 20) {
      lie.einkommen = inc - declI;
      if (chance(0.6)) {
        caught = true;
        E("einkommen", "4.1", "Lohneingänge auf dem Kontoauszug wurden nicht angegeben.");
      }
    }
    const req = bgRequiredDocs(g, p, f);
    for (const [k, label] of Object.entries(req)) if (!f[k]) E(k, "5", `Nachweis fehlt: ${label}.`);
    if (!f.erwerbsfaehig) E("erwerbsfaehig", "5.6", "Erklärung zur Erwerbsfähigkeit fehlt.");
    if (norm(f.unterschrift) !== norm(full)) E("unterschrift", "6.2", "Unterschrift weicht vom Namen ab.");
    const od = String(f.ortDatum || "");
    if (!norm(od).includes(norm(D.ORT)) || !od.includes(fmtDate(g.day))) E("ortDatum", "6.2", `Ort und Datum fehlen oder sind falsch (erwartet: ${D.ORT}, ${fmtDate(g.day)}).`);
  }
  return { fatal: null, errors, lie, caught };
}
export function submitBG(g, form) {
  const p = g.player;
  const b = p.bg;
  const correction = b.status === "nachforderung" && !b.routine;
  // Minderjährige stellen keinen eigenen Antrag: Sie gehören zur Bedarfsgemeinschaft der Eltern (§ 7 Abs. 3 SGB II)
  if ((p.alter ?? 30) < 18) return { error: "Bürgergeld kannst du erst ab 18 selbst beantragen. Bis dahin gehörst du zur Bedarfsgemeinschaft deiner Eltern – sie sorgen für Wohnung, Essen und Kleidung." };
  if (!correction && !["none", "abgelehnt", "beendet", "aufgehoben"].includes(b.status)) return { error: "Es läuft bereits ein Verfahren." };
  const online = lawActive(g, "digital");
  if (!online && isWeekend(g.day)) return { error: "Das Jobcenter hat am Wochenende geschlossen. Online-Anträge gibt es erst mit dem Digitale-Verwaltung-Gesetz." };
  const e = 20;
  if (p.energie < e) return { error: `Zu wenig Energie (${e} nötig).` };
  if (p.blockedUntil > g.day) return { error: p.blockReason };
  const v = validateBG(g, p, form);
  // Am Schalter sofort zurückgegeben (fehlende Unterschrift/Versicherung): kurzer Weg, nur 5 Energie
  // statt der vollen 20 – vorher kostete jeder Fehlversuch 20 Energie (Bericht V-05).
  if (v.fatal) {
    p.energie -= 5;
    log(g, "jobcenter", `Antrag zurückgegeben: ${v.fatal}`, "bad");
    fx(p, { stress: 3 }, null, g);
    return { fatal: v.fatal, field: v.field };
  }
  p.energie -= e;
  b.form = { ...form };
  b.errors = v.errors;
  if (v.caught) fx(p, { verdacht: 8 }, null, g);
  b.lie = v.caught ? 0 : v.lie.vermoegen + v.lie.einkommen * 6;
  if (correction) {
    if (v.errors.length) {
      b.nachfCount++;
      addMail(g, bgLetterNachf(g, p, v.errors, true));
      log(g, "jobcenter", `Korrektur eingereicht – es fehlen weiterhin ${v.errors.length} Angaben.`, "bad");
      fx(p, { stress: 5 }, null, g);
      return { msg: `Korrektur eingegangen. Leider sind noch ${plural(v.errors.length, "Punkt", "Punkte")} offen.`, tone: "bad" };
    }
    b.status = "pruefung";
    b.decisionDay = g.day + Math.max(2, Math.round(bgDuration(g, p).days * 0.45));
    log(g, "jobcenter", "Fehlende Unterlagen nachgereicht. Der Antrag ist wieder in Prüfung.", "good");
    return { msg: "Korrektur vollständig. Der Antrag ist wieder in Prüfung.", tone: "good" };
  }
  const fresh = emptyBG();
  Object.assign(fresh, { gutschein: b.gutschein, history: b.history, belehrt: false });
  Object.assign(b, fresh);
  b.form = { ...form };
  b.errors = v.errors;
  b.lie = v.caught ? 0 : v.lie.vermoegen + v.lie.einkommen * 6;
  b.status = "eingereicht";
  b.az = makeAZ();
  b.filedDay = g.day;
  b.checkDay = g.day + rint(2, 4);
  b.decisionDay = g.day + bgDuration(g, p).days;
  b.meldeEinkommen = num(form.einkommen) > 0;
  b.history.unshift({ day: g.day, text: "Hauptantrag eingereicht" });
  addMail(g, {
    from: "Jobcenter Kesselbach", subject: "Eingangsbestätigung Ihres Antrags", az: b.az,
    body: `Guten Tag ${plainName(p)},\n\nIhr Antrag auf Leistungen zur Sicherung des Lebensunterhalts ist am ${fmtDate(g.day)} bei uns eingegangen.\n\nAktenzeichen: ${b.az}\nBitte geben Sie dieses Aktenzeichen bei allen Rückfragen an.\n\nDie Bearbeitung dauert derzeit etwa ${bgDuration(g, p).days} Tage.\n\nIhr Jobcenter Kesselbach`,
  });
  log(g, "jobcenter", `Bürgergeld-Antrag ${online ? "online" : "persönlich"} eingereicht (Az. ${b.az}).`, "good");
  return { msg: `Antrag eingereicht. Aktenzeichen ${b.az}.`, tone: "good" };
}
function bgLetterNachf(g, p, errors, again = false) {
  const b = p.bg;
  return {
    from: "Jobcenter Kesselbach", subject: again ? "Erneute Mitwirkungsaufforderung" : "Mitwirkungsaufforderung nach § 60 SGB I", az: b.az, important: true,
    body: `Guten Tag ${plainName(p)},\n\nbei der Prüfung Ihres Antrags sind folgende Punkte aufgefallen:\n\n${errors.map((e) => `• Ziffer ${e.ziffer}: ${e.msg}`).join("\n")}\n\nBitte reichen Sie die fehlenden Angaben und Nachweise bis zum ${fmtDate(b.deadline)} nach. Kommen Sie Ihrer Mitwirkungspflicht nicht nach, können die Leistungen nach § 66 SGB I ganz versagt werden.\n\nSachbearbeitung: N. Vogt, Zimmer 1.08`,
  };
}
export function bgDecide(g, p, force = false) {
  const b = p.bg;
  const w = wealth(g, p) - (p.hidden.schwarzgeld || 0);
  const fb = freibetrag(g, p);
  if (!force && w > fb) return bgReject(g, p, `Ihr Vermögen (${fmtEUR(w)}) übersteigt den Freibetrag von ${fmtEUR(fb)}. Es besteht keine Hilfebedürftigkeit.`, "vermoegen");
  if (!force && p.rank >= 2) return bgReject(g, p, "Ihr Erwerbseinkommen deckt Ihren Bedarf. Es besteht keine Hilfebedürftigkeit.", "einkommen");
  b.status = "bewilligt";
  b.meldeEinkommen = b.meldeEinkommen || p.rank === 0;
  const c = bgCalc(g, p);
  b.amount = c.total;
  b.breakdown = c;
  b.since = b.filedDay;
  b.bis = g.day + 180;
  const days = lastDayOfMonth(g.day) - b.filedDay + 1;
  const nachz = round2((c.total * Math.max(1, days)) / 30);
  p.money = round2(p.money + nachz);
  b.received += nachz;
  b.termin = { day: nextWeekday(g.day + rint(3, 5)), zeit: pick(["08:30", "09:15", "10:00", "11:30", "13:45"]), raum: pick(["1.08", "2.14", "2.03"]), sb: pick(["N. Vogt", "B. Kowalski", "R. Engels"]), done: false };
  b.history.unshift({ day: g.day, text: `Bewilligt: ${fmtEUR(c.total, true)} monatlich` });
  b.lastBescheid = g.day;
  p.flags.bgEver = true;
  addMail(g, {
    from: "Jobcenter Kesselbach", subject: "Bewilligungsbescheid", az: b.az, important: true, kind: "bescheid",
    body: `Guten Tag ${plainName(p)},\n\nauf Ihren Antrag vom ${fmtDate(b.filedDay)} werden Ihnen Leistungen für den Zeitraum ${fmtDate(g.day)} bis ${fmtDate(b.bis)} bewilligt.\n\nBerechnung (monatlich):\n  Regelbedarf ........................ ${fmtEUR(c.satz, true)}\n${c.mehr ? `  Mehrbedarf Alleinerziehung ......... ${fmtEUR(c.mehr, true)}\n  Regelbedarf Kind ................... ${fmtEUR(c.kind, true)}\n  Kindergeld (angerechnet) ........... −${fmtEUR(c.kg, true)}\n` : ""}  Kosten der Unterkunft (anerkannt) .. ${fmtEUR(c.kdu, true)}${c.warm > c.grenze ? `\n    (tatsächlich ${fmtEUR(c.warm, true)}, Angemessenheitsgrenze ${fmtEUR(c.grenze, true)})` : ""}\n${c.grund ? `  Grundeinkommen-Pilot ............... ${fmtEUR(c.grund, true)}\n` : ""}${c.anr ? `  Einkommen (angerechnet) ............ −${fmtEUR(c.anr, true)}\n` : ""}  ─────────────────────────────────────\n  Gesamt ............................. ${fmtEUR(c.total, true)}\n\nNachzahlung ab Antragstellung: ${fmtEUR(nachz, true)} (bereits überwiesen).\n\nIhr Erstgespräch: ${fmtDay(b.termin.day)}, ${b.termin.zeit} Uhr, Zimmer ${b.termin.raum}.\nÄnderungen Ihrer Verhältnisse sind unverzüglich mitzuteilen (§ 60 SGB I).\n\nRechtsbehelfsbelehrung: Gegen diesen Bescheid kann innerhalb eines Monats nach Bekanntgabe Widerspruch erhoben werden.`,
  });
  log(g, "jobcenter", `Bürgergeld bewilligt: ${fmtEUR(c.total, true)} im Monat, Nachzahlung ${fmtEUR(nachz, true)}.`, "good");
  pushPending(g, { type: "info", title: "Bürgergeld bewilligt", text: `Dein Antrag wurde bewilligt: ${fmtEUR(c.total, true)} pro Monat. Nachzahlung: ${fmtEUR(nachz, true)}. Erstgespräch am ${fmtDay(b.termin.day)} um ${b.termin.zeit} Uhr.`, tone: "good", deltas: [["geld", nachz]] });
  fx(p, { stress: -12, psyche: 5 }, null, g);
}
export function bgReject(g, p, reason, kind) {
  const b = p.bg;
  b.status = "abgelehnt";
  b.reason = reason;
  b.rejectKind = kind;
  b.lastBescheid = g.day;
  b.history.unshift({ day: g.day, text: "Abgelehnt" });
  addMail(g, { from: "Jobcenter Kesselbach", subject: "Ablehnungsbescheid", az: b.az, important: true, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nIhr Antrag vom ${fmtDate(b.filedDay)} wird abgelehnt.\n\nBegründung: ${reason}\n\nRechtsbehelfsbelehrung: Gegen diesen Bescheid kann innerhalb eines Monats nach Bekanntgabe Widerspruch erhoben werden.` });
  log(g, "jobcenter", `Bürgergeld abgelehnt: ${reason}`, "bad");
  pushPending(g, { type: "info", title: "Ablehnungsbescheid", text: reason, tone: "bad" });
  fx(p, { stress: 10, psyche: -4 }, null, g);
}
function bgTick(g) {
  const p = g.player;
  const b = p.bg;
  const d = g.day;
  const bureau = diff(g).bureau;
  if (b.status === "eingereicht" && d >= b.checkDay) {
    if (b.errors.length) {
      b.status = "nachforderung";
      b.routine = null;
      b.deadline = d + 14;
      b.nachfCount++;
      addMail(g, bgLetterNachf(g, p, b.errors));
      log(g, "jobcenter", `Mitwirkungsaufforderung: ${b.errors.length === 1 ? "1 Punkt fehlt" : `${b.errors.length} Punkte fehlen`}. Frist bis ${fmtDate(b.deadline)}.`, "bad");
      fx(p, { stress: 6 }, null, g);
    } else if (chance(0.22 * bureau * (lawActive(g, "buerokratie") ? 0.5 : 1))) {
      b.status = "nachforderung";
      b.routine = pick(D.ROUTINE_DOCS);
      b.deadline = d + 14;
      b.nachfCount++;
      addMail(g, { from: "Jobcenter Kesselbach", subject: "Anforderung von Unterlagen", az: b.az, important: true, body: `Guten Tag ${plainName(p)},\n\nzur abschließenden Bearbeitung benötigen wir noch ${b.routine}.\n\nBitte reichen Sie die Unterlagen bis zum ${fmtDate(b.deadline)} ein.\n\nIhr Jobcenter Kesselbach` });
      log(g, "jobcenter", `Das Jobcenter fordert noch ${b.routine} an.`, "bad");
    } else {
      b.status = "pruefung";
    }
  }
  if (b.status === "pruefung" && d >= b.decisionDay) bgDecide(g, p);
  if (b.status === "nachforderung" && d > b.deadline) {
    bgReject(g, p, "Versagung wegen fehlender Mitwirkung (§ 66 SGB I). Sie haben die angeforderten Unterlagen nicht fristgerecht eingereicht.", "mitwirkung");
  }
  if (b.widerspruch && d >= b.widerspruch.resultDay) widerspruchResult(g, p);
  if (b.wba && d >= b.wba.day) {
    if (b.wba.nachf) {
      /* wartet auf Nachreichung */
    } else {
      b.bis += 180;
      b.wba = null;
      addMail(g, { from: "Jobcenter Kesselbach", subject: "Weiterbewilligungsbescheid", az: b.az, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nIhre Leistungen werden bis zum ${fmtDate(b.bis)} weiterbewilligt.` });
      log(g, "jobcenter", `Weiterbewilligung bis ${fmtDate(b.bis)}.`, "good");
    }
  }
  if (b.status === "bewilligt") {
    if (b.sanktion && d > b.sanktionUntil) {
      b.sanktion = 0;
      log(g, "jobcenter", "Die Leistungsminderung ist abgelaufen.", "good");
    }
    if (b.bis && d === b.bis - 30 && !b.wba) addMail(g, { from: "Jobcenter Kesselbach", subject: "Ihr Bewilligungszeitraum endet bald", az: b.az, important: true, body: `Guten Tag ${plainName(p)},\n\nIhr Bewilligungszeitraum endet am ${fmtDate(b.bis)}. Bitte stellen Sie rechtzeitig einen Weiterbewilligungsantrag (WBA), sonst enden die Zahlungen.` });
    if (b.bis && d > b.bis) {
      b.status = "beendet";
      b.history.unshift({ day: d, text: "Bewilligungszeitraum abgelaufen" });
      addMail(g, { from: "Jobcenter Kesselbach", subject: "Ende des Leistungsbezugs", az: b.az, important: true, body: `Guten Tag ${plainName(p)},\n\nIhr Bewilligungszeitraum ist am ${fmtDate(b.bis)} abgelaufen. Ein Weiterbewilligungsantrag liegt nicht vor. Die Zahlungen wurden eingestellt.` });
      log(g, "jobcenter", "Bürgergeld eingestellt: Kein Weiterbewilligungsantrag gestellt.", "bad");
    }
    if (b.needsVM && d - b.vmSince > 20 && chance(0.05)) {
      const over = round2(b.ueberzahlung);
      b.status = "aufgehoben";
      b.needsVM = false;
      const bill = issueBill(g, p, { from: "Jobcenter Kesselbach", title: `Rückforderung überzahltes Bürgergeld (Az. ${b.az})`, amount: Math.max(over, 120) + 150, dueIn: 30 });
      bill.onPay = "rueckforderung";
      fx(p, { verdacht: 15, ansehen: -4, stress: 12 }, null, g);
      info(g, "Datenabgleich (§ 52 SGB II)", `Das Jobcenter hat festgestellt, dass du eine Beschäftigung nicht gemeldet hast. Rückforderung: ${fmtEUR(Math.max(over, 120), true)} plus 150 € Bußgeld. Die Leistungen wurden aufgehoben.`, "bad");
    }
    if (b.lie > 100 && chance(0.012 * bureau * (lawActive(g, "trojaner") ? 2 : 1))) {
      const back = round2(b.received);
      b.status = "aufgehoben";
      b.lie = 0;
      issueBill(g, p, { from: "Jobcenter Kesselbach", title: `Rückforderung wegen falscher Angaben (Az. ${b.az})`, amount: back + 300, dueIn: 30 });
      fx(p, { verdacht: 25, ansehen: -8, stress: 15, karma: -5 }, null, g);
      info(g, "Leistungsbetrug aufgedeckt", `Beim automatisierten Datenabgleich wurden verschwiegenes Vermögen oder Einkommen entdeckt. Rückforderung aller Leistungen (${fmtEUR(back, true)}) plus 300 € Bußgeld. Ein Strafverfahren wurde eingeleitet.`, "bad");
    }
  }
}
function widerspruchResult(g, p) {
  const b = p.bg;
  const w = b.widerspruch;
  b.widerspruch = null;
  const ok = chance(w.chance / 100);
  if (ok) {
    if (w.target === "sanktion") {
      b.sanktion = 0;
      const back = round2(g.nation.bgSatz * 0.1);
      p.money += back;
      addMail(g, { from: "Jobcenter Kesselbach · Widerspruchsstelle", subject: "Abhilfebescheid", az: b.az, kind: "bescheid", body: `Ihrem Widerspruch wird stattgegeben. Die Leistungsminderung wird aufgehoben. Einbehaltene Beträge (${fmtEUR(back, true)}) werden erstattet.` });
    } else if (w.target === "ablehnung") {
      b.status = "pruefung";
      b.decisionDay = g.day + 2;
      b.errors = [];
      addMail(g, { from: "Jobcenter Kesselbach · Widerspruchsstelle", subject: "Abhilfebescheid", az: b.az, kind: "bescheid", body: "Ihrem Widerspruch wird stattgegeben. Ihr Antrag wird erneut geprüft und kurzfristig beschieden." });
    } else if (w.target === "rueckforderung") {
      const bill = g.bills.find((x) => x.id === w.billId);
      if (bill && !bill.paid) {
        bill.paid = true;
        bill.storniert = true;
      }
      addMail(g, { from: "Jobcenter Kesselbach · Widerspruchsstelle", subject: "Abhilfebescheid", az: b.az, kind: "bescheid", body: "Ihrem Widerspruch wird stattgegeben. Die Rückforderung wird aufgehoben." });
    }
    log(g, "jobcenter", "Widerspruch erfolgreich!", "good");
    pushPending(g, { type: "info", title: "Widerspruch erfolgreich", text: "Die Widerspruchsstelle gibt dir recht.", tone: "good" });
    fx(p, { stress: -6, psyche: 3 }, null, g);
  } else {
    addMail(g, { from: "Jobcenter Kesselbach · Widerspruchsstelle", subject: "Widerspruchsbescheid", az: b.az, kind: "bescheid", body: "Ihr Widerspruch wird als unbegründet zurückgewiesen. Gegen diesen Bescheid können Sie innerhalb eines Monats Klage beim Sozialgericht erheben." });
    log(g, "jobcenter", "Widerspruch zurückgewiesen.", "bad");
    fx(p, { stress: 5 }, null, g);
  }
}
export function widerspruchChance(g, p, target) {
  const b = p.bg;
  if (target === "ablehnung") {
    if (b.rejectKind === "vermoegen") return wealth(g, p) <= freibetrag(g, p) ? 55 : 5;
    if (b.rejectKind === "mitwirkung") return 25;
    return 15;
  }
  if (target === "sanktion") return b.sanktionGrund === "termin_krank" ? 90 : b.sanktionGrund === "termin" ? 18 : 32;
  if (target === "rueckforderung") return 70;
  return 10;
}

// ---------------------------------------------------------------------
// Sachbearbeitung: Akten
// ---------------------------------------------------------------------
function kontoLines(saldo) {
  const lines = [
    { t: "Miete Hausverwaltung", v: -rint(380, 690) },
    { t: "Discounter Kesselbach", v: -round2(rnd(18, 64)) },
    { t: "KesselNet Mobilfunk", v: -19.99 },
    { t: "Pfandrückgabe", v: round2(rnd(1, 6)) },
  ];
  return { lines, saldo };
}
export function makeAkte(g) {
  const cands = g.bots.filter((b) => ["eingereicht", "pruefung", "nachforderung"].includes(b.bg.status) && !b.bg.reviewed && b.rank <= 1);
  let who;
  if (cands.length && chance(0.6)) {
    const b = pick(cands);
    who = { botId: b.id, vorname: b.vorname, nachname: b.nachname, alter: b.alter };
  } else who = { vorname: pick(D.FIRST), nachname: pick(D.LAST), alter: rint(19, 63) };
  const bot = who.botId ? person(g, who.botId) : null;
  let issue = bot?.hiddenSavings > 0 ? "tagesgeld" : wpick(["clean", "iban", "vermoegen", "einkommen", "mietvertrag", "unterschrift", "tagesgeld"], (x) => ({ clean: 3, iban: 1.2, vermoegen: 0.8, einkommen: 1, mietvertrag: 1, unterschrift: 0.8, tagesgeld: 0.6 })[x]);
  const kalt = rint(280, 690), nk = rint(80, 180);
  const angabe = rint(20, 900);
  const k = kontoLines(angabe);
  let iban = makeIBAN("37050299", String(rint(100000000, 9999999999)));
  const anlagen = ["Personalausweis", "Mietvertrag", "Nebenkostenabrechnung", "Kontoauszüge (3 Monate)"];
  let unterschrift = true;
  if (issue === "iban") iban = iban.slice(0, 20) + String((Number(iban[20]) + rint(1, 8)) % 10) + iban.slice(21);
  if (issue === "vermoegen") {
    k.lines.push({ t: "Gutschrift Notariat – Erbschaft", v: 48000 });
    k.saldo = angabe + 48000 + rint(300, 4000);
  }
  if (issue === "einkommen") k.lines.push({ t: "LOHN Getränkemarkt Kessel-Quelle", v: 520 });
  if (issue === "tagesgeld") k.lines.push({ t: "Umbuchung auf Tagesgeld DE27 …8814", v: -(bot?.hiddenSavings || rint(3000, 9000)) });
  if (issue === "mietvertrag") anlagen.splice(1, 1);
  if (issue === "unterschrift") unterschrift = false;
  const correct = issue === "clean" ? "bewilligen" : issue === "vermoegen" ? "ablehnen" : "nachfordern";
  return { id: uid(), ...who, issue, correct, iban, kalt, nk, angabe, konto: k, anlagen, unterschrift, einkommenAngabe: 0, eingang: g.day - rint(0, 6) };
}
function refillAkten(g) {
  if (isWeekend(g.day)) return;
  while (g.akten.length < 4) g.akten.push(makeAkte(g));
}
function refillTasks(g) {
  if (isWeekend(g.day)) return;
  while (g.tasks.length < 3) {
    const t = pick(D.PRAKTIKUM_TASKS);
    g.tasks.push({ id: uid(), ...t, due: g.day + rint(0, 2) });
  }
}
export function refillTops(g) {
  const p = g.player;
  const pool = [...D.RAT_TOPS].sort(() => Math.random() - 0.5).slice(0, 3);
  g.tops = pool.map((t) => ({ id: uid(), ...t, line: chance(0.6) ? (t.popYes >= t.popNo ? "ja" : "nein") : pick(["ja", "nein"]), voted: null, party: p.party }));
}

// ---------------------------------------------------------------------
// Börse
// ---------------------------------------------------------------------
export function applyStockShock(g, map) {
  for (const [sym, v] of Object.entries(map)) {
    const list = sym === "ALL" ? Object.keys(g.market.stocks) : [sym];
    for (const s of list) {
      const m = g.market.stocks[s];
      if (!m) continue;
      m.price = round2(Math.max(0.5, m.price * (1 + v * 0.6)));
      m.shock = (m.shock || 0) + v * 0.08;
    }
  }
}
function marketTick(g) {
  const n = g.nation;
  const macro = (n.wachstum - 0.7) * 0.0004 - Math.max(0, n.inflation - 3) * 0.0003 - (n.spannung - 30) * 0.00004;
  for (const [sym, s] of Object.entries(D.STOCKS)) {
    const m = g.market.stocks[sym];
    let r = s.drift + macro + gauss() * s.vol + (m.shock || 0);
    if (sym === "WEHR") r += (n.bereitschaft - 55) * 0.00008 + (n.spannung - 30) * 0.0001;
    if (sym === "KESS" && crisisActive(g, "energie")) r += 0.002;
    if (sym === "NOVA" && crisisActive(g, "virus")) r += 0.002;
    m.shock = (m.shock || 0) * 0.6;
    m.prev = m.price;
    m.price = round2(Math.max(0.5, m.price * Math.exp(r)));
    m.hist.push(m.price);
    if (m.hist.length > 60) m.hist.shift();
  }
}

// ---------------------------------------------------------------------
// Krisen
// ---------------------------------------------------------------------
export function crisisDecider(g, c) {
  const C = D.CRISES[c.type];
  if (C.scope === "lokal") return g.nation.buergermeisterId === "p" ? "p" : g.nation.buergermeisterId;
  if (g.nation.praesidentId === "p" || g.nation.kanzlerId === "p") return "p";
  return g.nation.kanzlerId || g.nation.praesidentId;
}
export function spawnCrisis(g, type) {
  const C = D.CRISES[type];
  if (!C || crisisActive(g, type)) return null;
  const c = { id: uid(), type, start: g.day, deadline: g.day + 7, botDay: g.day + rint(2, 4), recommend: null };
  g.crises.push(c);
  const p = g.player;
  if (C.stocks) applyStockShock(g, C.stocks);
  if (type === "hochwasser" && !g.city.projects.hochwasserschutz?.done && !["notunterkunft", "eltern", "penthouse"].includes(p.housing) && chance(0.4)) {
    issueBill(g, p, { from: "Hausratversicherung (Selbstbeteiligung)", title: "Wasserschaden im Kellerabteil", amount: 300, dueIn: 21 });
  }
  log(g, "krise", `KRISE: ${C.name}. ${C.desc}`, "bad");
  addNews(g, `Eilmeldung: ${C.name}`, "kanalk", "bad");
  if (crisisDecider(g, c) === "p") {
    pushPending(g, { type: "info", title: `Krise: ${C.name}`, text: `${C.desc}\n\nDu musst innerhalb von 7 Tagen entscheiden (Bereich „Staat“ → Krisen). Ohne Entscheidung tritt die schlechteste Option ein.`, tone: "bad" });
  }
  return c;
}
export function resolveCrisis(g, cid, idx, byPlayer) {
  const c = g.crises.find((x) => x.id === cid);
  if (!c) return null;
  const C = D.CRISES[c.type];
  const o = C.options[idx];
  const n = g.nation;
  const p = g.player;
  g.crises = g.crises.filter((x) => x.id !== cid);
  const ne = { ...(o.nation || {}) };
  if (c.type === "grenze" && idx === 0 && byPlayer && p.quals.includes("diplomatie")) ne.spannung = (ne.spannung || 0) - 8;
  if (o.military && n.bereitschaft > 60) ne.spannung = (ne.spannung || 0) - 6;
  for (const [k, v] of Object.entries(ne)) {
    if (["zufriedenheit", "wachstum", "arbeitslosigkeit", "inflation", "sicherheit", "spannung"].includes(k)) n.shock[k] += v;
    else if (k === "staatskasse" || k === "schulden") n[k] = round2(n[k] + v);
    else if (k === "umwelt") n.umwelt = clamp(n.umwelt + v);
    else if (k === "est") n.est = clamp(n.est + v, 10, 60);
    else if (k === "kuerzen") n.kuerzung = round2((n.kuerzung || 1) * v);
  }
  if (C.scope === "lokal" && o.stadtkasse) g.city.kasse = round2(g.city.kasse + o.stadtkasse);
  const decider = byPlayer ? p : person(g, crisisDecider(g, c));
  if (byPlayer) {
    const out = fx(p, o.eff, [], g);
    if (p.quals.includes("krise")) fx(p, { beliebtheit: 2, ansehen: 1 }, out, g);
    fx(p, { erfahrung: 6 }, out, g);
    log(g, "krise", `Du hast entschieden: ${o.label}.`, "neutral");
    addNews(g, `${C.name}: ${rankTitle(g, p)} ${fullName(p)} setzt auf „${o.label}“`, "kanalk", (o.eff?.beliebtheit || 0) >= 0 ? "good" : "bad", "p");
    return out;
  }
  if (decider) fx(decider, o.eff, null, g);
  log(g, "krise", `${decider ? fullName(decider) : "Die Regierung"} entscheidet in der Krise „${C.name}“: ${o.label}.`);
  addNews(g, `${C.name}: Regierung entscheidet sich für „${o.label}“`, "kanalk");
  if (c.recommend != null && c.recommend === idx && p.rank === 7) {
    fx(p, { ansehen: 4, erfahrung: 4 }, null, g);
    log(g, "politik", "Deine Empfehlung wurde übernommen. Das stärkt deine Position im Kabinett.", "good");
  }
  return null;
}
function crisesTick(g) {
  for (const c of [...g.crises]) {
    const dec = crisisDecider(g, c);
    if (dec === "p") {
      if (g.day > c.deadline) {
        const C = D.CRISES[c.type];
        resolveCrisis(g, c.id, C.worst, true);
        fx(g.player, { beliebtheit: -6, ansehen: -6 }, null, g);
        info(g, "Krise ausgesessen", `Du hast in der Krise „${C.name}“ nicht entschieden. Es trat die schlechteste Option ein und die Presse spricht von Führungsversagen.`, "bad");
      }
    } else if (g.day >= c.botDay) {
      let idx;
      if (c.recommend != null && chance(0.45 + g.player.ansehen / 200)) idx = c.recommend;
      else idx = wpick([0, 1, 2], (i) => [0.5, 0.35, 0.15][i]);
      resolveCrisis(g, c.id, idx, false);
    }
  }
}
function maybeCrisis(g) {
  const n = g.nation;
  const bad = diff(g).bad;
  const nat = g.crises.filter((c) => D.CRISES[c.type].scope === "national");
  if (nat.length < 2) {
    if (n.zufriedenheit < 30 && chance(0.05)) spawnCrisis(g, "proteste");
    else if (n.staatskasse < -5 && chance(0.08)) spawnCrisis(g, "haushalt");
    else if (n.wachstum < -0.3 && chance(0.04)) spawnCrisis(g, "rezession");
    else if (n.spannung > 55 && chance(0.04)) spawnCrisis(g, "grenze");
    else if (chance(0.014 * bad)) spawnCrisis(g, pick(["energie", "bank", "virus", "streik", "cyber", "duerre", "grenze"]));
  }
  if (!crisisActive(g, "hochwasser") && chance(0.005 * bad * (g.city.projects.hochwasserschutz?.done ? 0.3 : 1))) spawnCrisis(g, "hochwasser");
}

// ---------------------------------------------------------------------
// Stadt
// ---------------------------------------------------------------------
function cityTick(g) {
  const c = g.city;
  for (const [id, pr] of Object.entries(c.projects)) {
    const P = D.STADTPROJEKTE[id];
    if (!pr.done && g.day >= pr.start + P.dauer) {
      pr.done = true;
      pr.doneDay = g.day;
      const byPlayer = pr.by === "p";
      if (byPlayer) {
        fx(g.player, P.eff, null, g);
        info(g, "Einweihung", `${P.name} ist fertig! Du schneidest das rote Band durch. ${P.desc}`, "good");
      }
      addNews(g, `Kesselbach: ${P.name} eröffnet`, "tagesblatt", "good");
    }
  }
  if (g.nation.buergermeisterId !== "p" && chance(0.02)) {
    const free = Object.keys(D.STADTPROJEKTE).filter((id) => !c.projects[id] && D.STADTPROJEKTE[id].kosten <= c.kasse);
    if (free.length) {
      const id = pick(free);
      c.projects[id] = { start: g.day, by: g.nation.buergermeisterId };
      c.kasse = round2(c.kasse - D.STADTPROJEKTE[id].kosten);
      const bm = person(g, g.nation.buergermeisterId);
      if (bm) fx(bm, { beliebtheit: 2 });
      log(g, "mitspieler", `${bm ? fullName(bm) : "Die Stadt"} startet das Projekt „${D.STADTPROJEKTE[id].name}“.`);
    }
  }
}

// ---------------------------------------------------------------------
// Monatswechsel
// ---------------------------------------------------------------------
function monthly(g) {
  const p = g.player;
  const m = dateOf(g.day).getMonth();
  extrasMonthly(g);
  const items = monthItems(g, p, true);
  let sum = 0;
  for (const it of items) sum += it.amount;
  // Überzahlung bei nicht gemeldeter Arbeit
  if (p.bg.status === "bewilligt" && p.bg.needsVM) {
    const full = bgCalc(g, p, 0).total;
    p.bg.ueberzahlung = round2(p.bg.ueberzahlung + (p.rank >= 2 ? full : Math.min(full, anrechnung(bgIncome(p)))));
  }
  if (p.bg.status === "bewilligt") p.bg.received = round2(p.bg.received + bgCalc(g, p).total);
  p.money = round2(p.money + sum);
  if (p.job) p.job.monthDays = 0;
  const rp = rentParts(g, p);
  if (rp.warm && p.money < -dispo(p)) {
    p.flags.mietRueckstand = (p.flags.mietRueckstand || 0) + 1;
    addMail(g, { from: p.docs.vermieter, subject: "Mietrückstand", important: true, body: `Guten Tag ${plainName(p)},\n\nIhre Miete für ${MONTHS[m]} konnte nicht vollständig eingezogen werden. Bei zwei Monatsmieten Rückstand sind wir zur fristlosen Kündigung berechtigt (§ 543 BGB).` });
    if (p.flags.mietRueckstand >= 2) {
      p.flags.mietRueckstand = 0;
      const to = p.familie > 50 ? "eltern" : "notunterkunft";
      moveTo(g, p, to);
      fx(p, { stress: 18, psyche: -10, schufa: -10, ansehen: -4 }, null, g);
      info(g, "Fristlose Kündigung", `Wegen Mietrückständen wurde dir gekündigt. Du lebst jetzt: ${D.HOUSING[to].name}.`, "bad");
    }
  } else p.flags.mietRueckstand = 0;
  // Kredit
  if (p.kredit) {
    const zins = round2(p.kredit.rest * 0.006);
    p.kredit.rest = round2(p.kredit.rest - (p.kredit.rate - zins));
    if (p.kredit.rest <= 0) {
      p.money = round2(p.money - p.kredit.rest);
      p.kredit = null;
      log(g, "finanzen", "Ratenkredit vollständig getilgt.", "good");
    }
  }
  for (const pr of p.props) {
    if (pr.loan > 0) {
      const zins = pr.loan * 0.0032;
      pr.loan = Math.max(0, round2(pr.loan - (pr.rate - zins)));
    }
    pr.value = Math.round(pr.value * (1 + g.nation.wachstum * 0.0012 + rnd(-0.004, 0.006)));
  }
  // Dividenden quartalsweise
  if ([3, 6, 9, 0].includes(m)) {
    let div = 0;
    for (const [sym, h] of Object.entries(p.portfolio)) div += (D.STOCKS[sym].div * g.market.stocks[sym].price * h.qty) / 4;
    if (div > 1) {
      div = round2(div * 0.73625);
      p.money += div;
      items.push({ label: "Dividenden (nach Abgeltungsteuer)", amount: div });
    }
  }
  // Kontoauszug
  addMail(g, {
    from: "Sparkasse Kesselbach", subject: `Kontoauszug ${MONTHS[(m + 11) % 12]} / Buchungen zum 1. ${MONTHS[m]}`, kind: "konto",
    body: `Buchungen zum Monatswechsel:\n\n${items.map((i) => `${i.amount >= 0 ? "+" : "−"}${fmtEUR(Math.abs(i.amount), true).padStart(12)}  ${i.label}`).join("\n")}\n\nNeuer Kontostand: ${fmtEUR(p.money, true)}\nDispositionsrahmen: ${fmtEUR(dispo(p))}`,
  });
  // Rechnungen
  for (const eb of expectedBills(g, p)) {
    if (eb.key === "rundfunk") {
      if ([0, 3, 6, 9].includes(m)) issueBill(g, p, { from: "Beitragsservice Rundfunk", title: `Rundfunkbeitrag Quartal ${Math.floor(m / 3) + 1}`, amount: 55.08, key: "rundfunk" });
      continue;
    }
    const from = { strom: "Stadtwerke Kesselbach", handy: "KesselNet Mobilfunk", kv: "Kesselbacher Krankenkasse", gym: "FitPoint Kesselbach", haft: "Hanse Haftpflicht" }[eb.key] || "Rechnungssteller";
    const title = { strom: `Stromabschlag ${MONTHS[m]}`, handy: `Handyrechnung ${MONTHS[(m + 11) % 12]}`, kv: `Beitrag freiwillige Versicherung ${MONTHS[m]}`, gym: `Mitgliedsbeitrag ${MONTHS[m]}`, haft: `Haftpflicht ${MONTHS[m]}` }[eb.key] || eb.label;
    issueBill(g, p, { from, title, amount: eb.amount, key: eb.key });
  }
  if (!openBills(g).some((b) => b.stage > 0)) fx(p, { schufa: 1 });
  // Jobcenter: Kooperationsplan
  const b = p.bg;
  if (b.status === "bewilligt" && p.rank === 0 && g.day - (b.lastBescheid || 0) > 20) {
    if (b.bewerbungenMonat < 2) {
      if (!b.belehrt) {
        b.belehrt = true;
        addMail(g, { from: "Jobcenter Kesselbach", subject: "Belehrung über Ihre Pflichten", az: b.az, important: true, body: `Guten Tag ${plainName(p)},\n\nim Kooperationsplan haben wir mindestens zwei Bewerbungen pro Monat vereinbart. Im letzten Monat haben Sie ${b.bewerbungenMonat} Bewerbung(en) nachgewiesen.\n\nBei einer erneuten Pflichtverletzung wird Ihr Regelbedarf gemindert.` });
      } else if (!lawActive(g, "moratorium")) {
        b.sanktion = lawActive(g, "grundsicherung") ? 30 : 10;
        b.sanktionUntil = g.day + 30;
        b.sanktionGrund = "pflicht";
        b.lastSanktionDay = g.day;
        addMail(g, { from: "Jobcenter Kesselbach", subject: "Bescheid über eine Leistungsminderung", az: b.az, important: true, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nwegen einer Pflichtverletzung (fehlende Eigenbemühungen) wird Ihr Regelbedarf für einen Monat um ${b.sanktion} % gemindert.\n\nRechtsbehelfsbelehrung: Widerspruch innerhalb eines Monats möglich.` });
        log(g, "jobcenter", `Leistungsminderung ${b.sanktion} %: zu wenige Bewerbungen.`, "bad");
        fx(p, { stress: 8 }, null, g);
      }
    }
  }
  b.bewerbungenMonat = 0;
  p.minijobMonat = 0;
  p.schwarzMonat = 0;
  p.flags.schichtSoll = 0;
  p.flags.schichtIst = 0;
  p.flags.mjLetter = false;
  // Hobbys: Vereinsbeiträge sind in den Posten enthalten
  // Insolvenz
  if (p.money < -dispo(p) - 4000) {
    p.money = 0;
    for (const sym of Object.keys(p.portfolio)) delete p.portfolio[sym];
    p.kredit = null;
    p.props = p.props.filter((x) => x.selbst && x.loan === 0);
    if (!D.HOUSING[p.housing].buy && D.RENT_ORDER.indexOf(p.housing) > 3) moveTo(g, p, "einzimmer");
    fx(p, { schufa: -40, ansehen: -15, stress: 20, psyche: -12 }, null, g);
    p.flags.insolvenz = g.day;
    info(g, "Privatinsolvenz", "Deine Schulden sind nicht mehr tragbar. Das Insolvenzgericht hat das Verfahren eröffnet: Depot und Kredite werden abgewickelt, die Schufa ist ruiniert.", "bad");
  }
  // Staat & Stadt
  refreshBudget(g);
  g.nation.staatskasse = round2(g.nation.staatskasse + g.nation.saldo);
  applyOverrides(g);
  if (g.nation.staatskasse < -40) {
    g.nation.schulden = round2(g.nation.schulden + 20);
    g.nation.staatskasse += 20;
  }
  const c = g.city;
  c.kasse = round2(c.kasse + 0.45 + (c.projects.gewerbe?.done ? 0.35 : 0) + ((c.hebesatz - 400) / 100) * 0.2);
  // Mitspieler
  for (const bot of g.bots) botMonthly(g, bot);
}

export function moveTo(g, p, hid) {
  p.housing = hid;
  p.mietFaktor = 1;
  if (p.docs) p.docs.strasse = addressFor(p, hid);
  if (p.partner?.zusammen && ["notunterkunft", "eltern", "wg"].includes(hid)) p.partner.zusammen = false;
}

// ---------------------------------------------------------------------
// Tagesablauf Spieler
// ---------------------------------------------------------------------
function dailyPlayer(g) {
  const p = g.player;
  const H = D.HOUSING[p.housing];
  const Df = diff(g);
  p.daysInRank++;
  // Familie: Geburt nach der Schwangerschaft
  const fam = romanceDaily(g);
  if (fam?.born) {
    const k = fam.born;
    addMail(g, { from: "Kreißsaal Kesselbach", subject: `Willkommen, ${k.vorname}!`, important: true, body: `Herzlichen Glückwunsch! ${k.vorname} ist gesund auf die Welt gekommen – ${k.gender === "w" ? "ein Mädchen" : "ein Junge"}.\n\nKindergeld wird ab sofort gezahlt. Zeit mit dem Kind findest du in der Leben-App unter „Beziehungen“.` });
    log(g, "leben", `${k.vorname} ist geboren! Ihr seid jetzt eine Familie mit ${p.kids.length} Kind${p.kids.length > 1 ? "ern" : ""}.`, "good");
    fx(p, { psyche: 15, stress: 6 }, null, g);
  }
  // Hunger
  if (p.rank >= 8) p.hunger = Math.max(p.hunger - 10, 72);
  // Kinder bei den Eltern bekommen Frühstück und Abendbrot
  else if ((p.alter ?? 30) < 18 && p.housing === "eltern") p.hunger = Math.max(p.hunger - 14, 70);
  else p.hunger = clamp(p.hunger - HUNGER_PER_DAY * Df.hunger);
  let eaten = 0;
  while (g.opts.autoEat && p.hunger < 55 && p.vorrat > 0 && eaten < 2) {
    p.vorrat--;
    p.hunger = clamp(p.hunger + 42);
    eaten++;
  }
  let hungerPen = 0;
  if (p.hunger < 20) {
    fx(p, { gesundheit: -3, stress: 4, psyche: -1 });
    hungerPen = 22;
    if (!g.today.hungerMsg) log(g, "leben", "Du hast seit Tagen kaum gegessen. Gesundheit und Energie leiden.", "bad");
    g.today.hungerMsg = true;
  } else if (p.hunger < 40) {
    fx(p, { gesundheit: -1 });
    hungerPen = 8;
  }
  // Energie
  let reg = H.regen - Math.max(0, p.stress - 60) * 0.5 - (p.health < 35 ? 15 : 0) - (p.kinder ? 8 : 0) - (p.psyche < 25 ? 15 : 0) - hungerPen + (p.gym ? 3 : 0);
  if (lawActive(g, "viertage") && p.rank >= 2 && p.rank <= 5) reg += 6;
  if (p.hidden.sucht > 30) reg -= 10;
  // Motivationsbonus: wer gut drauf ist, schläft erholsamer
  if (motivated(p)) reg += 6;
  p.energie = clamp(Math.round(reg));
  // Stress
  let st = D.RANK_STRESS[p.rank] + (H.stressDay || 0) - 2.2;
  if (p.money < 0) st += 1.5;
  if (["eingereicht", "pruefung", "nachforderung"].includes(p.bg.status)) st += 0.8;
  if (openBills(g).some((b) => b.stage > 0)) st += 1.5;
  if (p.rank >= 7 && g.crises.length) st += 1.5;
  if (p.partner && p.partner.level > 50) st -= 1.5;
  for (const [hid, h] of Object.entries(p.hobbies)) if (h.lvl >= 3 && ["angeln", "gaming", "gitarre", "garten"].includes(hid)) st -= 0.15 * h.lvl;
  fx(p, { stress: st });
  // Psyche
  let ps = 0;
  if (p.stress > 70) ps -= 0.8;
  else if (p.stress < 40) ps += 0.5;
  if (p.partner?.level > 60) ps += 0.3;
  if (p.familie > 60) ps += 0.2;
  if (p.familie < 20) ps -= 0.3;
  if (!p.partner && p.netzwerk < 15) ps -= 0.2;
  if (p.hobbies.gitarre?.lvl) ps += 0.05 * p.hobbies.gitarre.lvl;
  if (p.money < -500) ps -= 0.3;
  fx(p, { psyche: ps });
  // Gesundheit
  let hd = (H.healthDay || 0) + (p.stress > 75 ? -1.2 : 0) + (p.stress < 35 ? 0.5 : 0.15);
  if (lawActive(g, "pflege")) hd += 0.3;
  hd += (g.budget.gesundheit / D.BUDGET.gesundheit.base - 1) * 0.6;
  if (p.partner?.job === "medizin" && p.partner.level > 40) hd += 0.4;
  if (p.hidden.sucht > 40) hd -= 1;
  if (p.alter > 55) hd -= 0.2;
  if (p.hobbies.laufen?.lvl) hd += 0.06 * p.hobbies.laufen.lvl;
  if (crisisActive(g, "virus") && chance(0.04)) {
    hd -= 10;
    log(g, "leben", "Du hast dich angesteckt. Fieber, Husten, Gliederschmerzen.", "bad");
  }
  fx(p, { gesundheit: hd });
  p.hidden.sucht = Math.max(0, p.hidden.sucht - 0.5);
  // Erfahrung, Ansehen
  p.erfahrung = round2(p.erfahrung + D.EXP_PER_DAY[p.rank]);
  if (p.rank >= 4) fx(p, { beliebtheit: -0.12, ansehen: -0.08 });
  if (p.rank >= 7) p.beliebtheit = clamp(p.beliebtheit + (g.nation.zufriedenheit - p.beliebtheit) * 0.025);
  if (p.rank >= 5 && ["notunterkunft", "eltern", "wg"].includes(p.housing)) fx(p, { ansehen: -0.3, beliebtheit: 0.1 });
  p.followers = Math.round(p.followers + p.beliebtheit * 0.25 * (p.rank + 1) + (p.hobbies.foto?.lvl || 0) * 2);
  p.hidden.verdacht = clamp(p.hidden.verdacht - 0.25);
  p.familie = clamp(p.familie - 0.15);
  if (p.partner) {
    p.partner.level = clamp(p.partner.level - (p.stress > 70 ? 1.6 : 0.8));
    p.partner.days++;
    if (p.partner.level < 8) {
      const name = p.partner.name;
      p.partner = null;
      fx(p, { psyche: -10, stress: 8 }, null, g);
      info(g, "Trennung", `${name} hat Schluss gemacht. „Du hattest nie Zeit für uns.“`, "bad");
      if (p.rank >= 5) addNews(g, `Liebes-Aus bei ${fullName(p)}`, "blitz", "bad", "p");
    }
  }
  for (const [hid, h] of Object.entries(p.hobbies)) {
    if (hid === "garten" && h.lvl >= 2 && chance(0.15)) p.vorrat = Math.min(40, p.vorrat + 1);
  }
  // Therapie
  if (p.therapie?.status === "wartet" && g.day >= p.therapie.ab) {
    p.therapie.status = "aktiv";
    info(g, "Therapieplatz gefunden", "Nach langer Suche hast du einen Platz bei einer Psychotherapeutin. Sitzungen sind jetzt unter „Leben → Freizeit“ möglich.", "good");
  }
  // Schwere Folgen
  if (p.stress >= 100 && p.blockedUntil <= g.day) {
    p.blockedUntil = g.day + 5;
    p.blockReason = "Burnout: Du bist krankgeschrieben";
    p.stress = 55;
    fx(p, { ansehen: -5, psyche: -8 }, null, g);
    if (p.rank >= 7) fx(p, { beliebtheit: -6 }, null, g);
    info(g, "Burnout", "Dein Körper zieht die Notbremse. Fünf Tage Krankschreibung, keine Aktionen möglich.", "bad");
  }
  if (p.health <= 0 && p.blockedUntil <= g.day) {
    p.blockedUntil = g.day + 4;
    p.blockReason = "Krankenhausaufenthalt";
    p.health = 45;
    p.hunger = 70;
    // Kinder und Jugendliche sind von der Zuzahlung befreit (§ 39 Abs. 4 SGB V)
    if ((p.alter ?? 30) >= 18) issueBill(g, p, { from: "Klinikum Kesselbach", title: "Zuzahlung stationärer Aufenthalt", amount: 40, dueIn: 21 });
    fx(p, { stress: 5, psyche: -6 }, null, g);
    info(g, "Zusammenbruch", "Du bist zusammengebrochen und liegst vier Tage im Klinikum Kesselbach.", "bad");
  }
  if (p.rank === 9 || p.rank === 8) {
    if (p.beliebtheit < 18) p.lowPopDays++;
    else p.lowPopDays = 0;
    if (p.lowPopDays >= 10) {
      const wasPres = p.rank === 9;
      setRank(g, p, 6, { quiet: true });
      fx(p, { ansehen: -20, stress: 20, psyche: -10 }, null, g);
      info(g, wasPres ? "Amtsenthebung" : "Misstrauensvotum verloren", wasPres ? "Mit einer Zweidrittelmehrheit hat das Parlament dich aus dem Amt entfernt. Du bist nur noch Abgeordneter." : "Das Parlament hat eine neue Regierungsspitze gewählt. Du sitzt wieder als Abgeordneter im Plenum.", "bad");
      addNews(g, `${fullName(p)} gestürzt`, "kanalk", "bad", "p");
    }
  }
}

// Beruf: unentschuldigt gefehlt → Leistung sinkt, bei Dauer-Fehlen Kündigung.
// Läuft am ENDE des Tages (vor g.day++ und g.today = {}), sonst sieht die
// Prüfung den neuen, leeren Tag und zählt jeden Arbeitstag als Fehltag.
function checkJobMissed(g) {
  const p = g.player;
  if (!p.job || p.rank >= 4) return;
  if ((p.job.since ?? -1) >= g.day) return; // heute erst angefangen
  if (!isWorkday(currentJob(p), g.day) || g.today.job_arbeiten || p.blockedUntil > g.day) return;
  p.job.perf = clamp(p.job.perf - 2.5);
  p.job.missed = (p.job.missed || 0) + 1;
  if (p.job.missed >= 12 && p.job.perf < 25) {
    addMail(g, { from: `${p.job.team?.[0]?.vorname || "Die"} ${p.job.team?.[0]?.nachname || "Personalabteilung"}`, subject: "Kündigung des Arbeitsverhältnisses", important: true, body: `Guten Tag ${plainName(p)},\n\nwegen wiederholten unentschuldigten Fehlens kündigen wir das Arbeitsverhältnis fristgerecht.\n\nMit freundlichen Grüßen` });
    log(g, "leben", "Kündigung: Du hast zu oft bei der Arbeit gefehlt.", "bad");
    p.job = null;
  }
}

function checkMissed(g) {
  const p = g.player;
  const b = p.bg;
  const blocked = p.blockedUntil > g.day;
  if (b.status === "bewilligt" && b.termin && b.termin.day === g.day && !b.termin.done) {
    if (blocked) {
      log(g, "jobcenter", "Termin verpasst, aber die Krankschreibung entschuldigt dich.", "neutral");
    } else if (!lawActive(g, "moratorium")) {
      b.sanktion = Math.max(b.sanktion, 10);
      b.sanktionUntil = g.day + 30;
      b.sanktionGrund = "termin";
      b.lastSanktionDay = g.day;
      addMail(g, { from: "Jobcenter Kesselbach", subject: "Bescheid: Meldeversäumnis (§ 32 SGB II)", az: b.az, important: true, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nSie sind am ${fmtDate(g.day)} ohne wichtigen Grund nicht zum Termin erschienen. Ihr Regelbedarf wird für einen Monat um 10 % gemindert.\n\nRechtsbehelfsbelehrung: Widerspruch innerhalb eines Monats möglich.` });
      log(g, "jobcenter", "Jobcenter-Termin verpasst! 10 % Leistungsminderung.", "bad");
      fx(p, { stress: 8 }, null, g);
    }
    b.termin = { ...b.termin, day: nextWeekday(g.day + 14), done: false };
  }
  // Schulpflicht: an Schultagen (Mo–Fr) in die Schule – sonst gibt es einen Fehltag
  if (inSchool(p) && !isWeekend(g.day) && !g.today.life_schultag && !g.today.life_klassenarbeit && !g.today.life_abschlusspruefung) {
    const S = ensureSchule(p);
    if (blocked || (p.health ?? 100) < 30) S.entschuldigt = (S.entschuldigt || 0) + 1;
    else {
      S.fehltage = (S.fehltage || 0) + 1;
      const schule = schuleVon(p);
      const brief = { 3: ["Unentschuldigtes Fehlen", `Liebe Erziehungsberechtigte,\n\n${p.vorname} hat in diesem Schuljahr bereits an 3 Tagen unentschuldigt im Unterricht gefehlt. Bitte sorgen Sie dafür, dass ${p.vorname} regelmäßig zur Schule kommt. Bei Krankheit genügt eine Entschuldigung.\n\nMit freundlichen Grüßen\nKlassenleitung, ${schule}`], 6: ["Einladung zum Gespräch mit der Schulleitung", `Liebe Erziehungsberechtigte,\n\n${p.vorname} hat inzwischen an 6 Tagen unentschuldigt gefehlt. Wir laden Sie zu einem Gespräch mit der Schulleitung ein. Weitere Fehltage stehen im Zeugnis und gefährden die Versetzung.\n\nSchulleitung, ${schule}`], 10: ["Schulpflichtverletzung – Meldung an das Schulamt", `Liebe Erziehungsberechtigte,\n\nwegen 10 unentschuldigter Fehltage haben wir das Schulamt informiert. Es droht ein Bußgeldverfahren wegen Verletzung der Schulpflicht.\n\nSchulleitung, ${schule}`] }[S.fehltage];
      if (brief) {
        addMail(g, { from: schule, subject: brief[0], important: true, body: brief[1] });
        log(g, "leben", `Schule geschwänzt – ${S.fehltage} unentschuldigte Fehltage. Die Schule hat geschrieben.`, "bad");
        fx(p, { stress: 4, psyche: -3 }, null, g);
      } else log(g, "leben", `Nicht in der Schule gewesen – Fehltag ${S.fehltage}.`, "bad");
    }
  }
  if (p.rank === 1 && p.flags.schichten?.includes(weekday(g.day))) {
    p.flags.schichtSoll = (p.flags.schichtSoll || 0) + 1;
    if (!g.today.schicht && !blocked) {
      p.flags.abmahnungen = (p.flags.abmahnungen || 0) + 1;
      addMail(g, { from: "Getränkemarkt Kessel-Quelle", subject: `Abmahnung (${p.flags.abmahnungen}/3)`, important: true, body: `${plainName(p)},\n\nSie sind heute unentschuldigt nicht zur Schicht erschienen. Bei der dritten Abmahnung erfolgt die Kündigung.\n\nMarktleitung` });
      log(g, "arbeit", `Schicht verpasst – Abmahnung ${p.flags.abmahnungen}/3.`, "bad");
      if (p.flags.abmahnungen >= 3) {
        setRank(g, p, 0, { quiet: true });
        info(g, "Gekündigt", "Nach drei Abmahnungen hat dir der Getränkemarkt gekündigt. Du bist wieder arbeitslos.", "bad");
      }
    } else if (blocked) p.flags.schichtIst = (p.flags.schichtIst || 0) + 1;
  }
  if (p.rank === 2 && !isWeekend(g.day) && !blocked) {
    for (const t of g.tasks.filter((x) => x.due <= g.day)) {
      p.flags.beurteilung = clamp((p.flags.beurteilung || 50) - 6);
      fx(p, { ansehen: -1 }, null, g);
      log(g, "arbeit", `Aufgabe liegen geblieben: ${t.t}.`, "bad");
    }
    g.tasks = g.tasks.filter((x) => x.due > g.day);
  }
}

function lottoDraw(g) {
  const p = g.player;
  if (!p.flags.lotto) return;
  const n = p.flags.lotto;
  p.flags.lotto = 0;
  let win = 0, best = 0;
  for (let i = 0; i < n * 2; i++) {
    const r = Math.random();
    if (r < 1 / 140000) {
      win += 2400000;
      best = 6;
    } else if (r < 1 / 2800) {
      win += 4200;
      best = Math.max(best, 5);
    } else if (r < 1 / 190) {
      win += 46;
      best = Math.max(best, 4);
    } else if (r < 1 / 52) {
      win += 11;
      best = Math.max(best, 3);
    }
  }
  if (win > 0) {
    p.money = round2(p.money + win);
    if (best >= 5) {
      info(g, best === 6 ? "JACKPOT!" : "Lottogewinn", `${best} Richtige! Du gewinnst ${fmtEUR(win)}.`, "good", [["geld", win]]);
      if (best === 6) addNews(g, "Kesselbacher Lottomillionär gesucht – Gewinner meldet sich", "blitz", "good");
    } else log(g, "finanzen", `Lotto: ${best} Richtige, ${fmtEUR(win)} Gewinn.`, "good");
  } else log(g, "finanzen", "Lotto: Leider keine Gewinnklasse.");
}

// ---------------------------------------------------------------------
// Mitspieler
// ---------------------------------------------------------------------
function pushBotHist(g, b, t) {
  b.history.unshift({ day: g.day, t });
  if (b.history.length > 12) b.history.length = 12;
}
function botDay(g, b) {
  b.daysInRank++;
  b.erfahrung = round2(b.erfahrung + D.EXP_PER_DAY[b.rank]);
  if (b.blockedUntil > g.day) {
    b.current = b.blockReason;
    b.stress = clamp(b.stress - 6);
    b.health = clamp(b.health + 1);
    return;
  }
  let pool = D.BOT_ACTIONS[b.rank];
  if (b.rank >= 4 && b.traits.ehrlichkeit < 45 && chance(0.25)) pool = D.BOT_ACTIONS.korrupt;
  if (b.hidden.schwarzgeld > 0 && b.rank === 0 && chance(0.3)) pool = D.BOT_ACTIONS.schwarz;
  let a = pick(pool);
  if (b.stress > 76 && chance(0.65)) a = { t: pick(["nimmt sich einen ruhigen Tag", "geht im Kesselsee-Park joggen", "verbringt den Abend mit der Familie", "macht einen Wellness-Tag"]), e: { stress: -14, psyche: 3 } };
  fx(b, a.e);
  if (a.e.money && b.rank <= 1 && !a.e.schwarzgeld) b.minijobMonat += a.e.money;
  if (a.bew) b.bg.bewerbungenMonat++;
  b.current = a.t;
  pushBotHist(g, b, a.t);
  b.stress = clamp(b.stress + D.RANK_STRESS[b.rank] * 0.6 - 1.6 + rnd(-1.5, 1.5));
  b.health = clamp(b.health + (b.stress > 75 ? -1 : 0.3));
  b.psyche = clamp(b.psyche + (b.stress > 70 ? -0.5 : 0.3));
  b.hidden.verdacht = clamp(b.hidden.verdacht - 0.2);
  b.energie = clamp(70 + rnd(-20, 25));
  b.hunger = clamp(55 + rnd(-15, 30));
  if (b.rank >= 7) b.beliebtheit = clamp(b.beliebtheit + (g.nation.zufriedenheit - b.beliebtheit) * 0.02 + rnd(-0.5, 0.5));
  b.relation = round2(b.relation * 0.996);
  b.followers = Math.round(b.followers + b.beliebtheit * 0.2 * (b.rank + 1));
  b.mood = b.stress > 75 ? "gestresst" : b.money < 0 ? "pleite" : b.relation > 30 ? "freundlich" : b.relation < -30 ? "feindselig" : "neutral";
  if (b.rank <= 1) botBG(g, b);
  // Karriere ohne Wahl
  const e = b.traits.ehrgeiz / 100;
  if (b.rank === 0 && b.strategy !== "buergergeld" && chance(0.01 * e)) setRank(g, b, 1);
  else if (b.rank === 1 && b.bildung >= 20 && chance(0.008 * e)) setRank(g, b, 2);
  else if (b.rank === 2 && b.bildung >= 32 && b.daysInRank > 10 && chance(0.008 * e)) {
    b.quals.includes("verwaltung") || b.quals.push("verwaltung");
    setRank(g, b, 3);
  } else if (b.rank === 6 && b.ansehen >= 55 && b.daysInRank >= 14 && chance(0.015) && freeRessorts(g).length && b.party && g.nation.coalition.includes(b.party) && g.nation.kanzlerId !== "p") {
    setRank(g, b, 7, { ressort: pick(freeRessorts(g)) });
  }
  // Politik
  if (b.id === g.nation.kanzlerId && chance(0.035)) botProposeLaw(g, b);
  if (b.rank === 7 && chance(0.012)) botProposeLaw(g, b, b.ressort);
  if (b.id === g.nation.praesidentId && g.nation.kanzlerId === "p" && chance(0.01)) {
    log(g, "politik", `${fullName(b)} mahnt die Regierung zu mehr Tempo.`);
  }
  // Skandal
  if (b.rank >= 4 && b.hidden.korruption > 45 && b.hidden.verdacht > 45 && chance(0.012 * (lawActive(g, "lobby") ? 2 : 1))) botScandal(g, b);
  if (b.hidden.schwarzgeld > 0 && chance(0.002 * (lawActive(g, "steuerfahndung") ? 3 : 1))) {
    const fine = Math.round(b.hidden.schwarzgeld * 0.5);
    b.money -= fine;
    b.hidden.schwarzgeld = 0;
    b.hidden.verdacht = clamp(b.hidden.verdacht + 20);
    log(g, "mitspieler", `Steuerfahndung bei ${fullName(b)}: ${fmtEUR(fine)} Nachzahlung.`, "bad");
    addNews(g, `Steuerrazzia bei ${fullName(b)}`, "blitz", "bad", b.id);
  }
  if (b.stress >= 97) {
    b.blockedUntil = g.day + 4;
    b.blockReason = "ist mit Burnout krankgeschrieben";
    b.stress = 65;
    log(g, "mitspieler", `${fullName(b)} ist mit Burnout krankgeschrieben.`, "bad");
  }
  if (chance(0.0012)) {
    const w = rint(5000, 80000);
    b.money += w;
    log(g, "mitspieler", `${fullName(b)} hat ${fmtEUR(w)} im Lotto gewonnen.`, "good");
  }
  // Aktionen gegenüber dem Spieler
  if (b.relation < -30 && chance(0.02)) {
    fx(g.player, { ansehen: -3 }, null, g);
    log(g, "mitspieler", `${fullName(b)} lästert öffentlich über dich. (−3 Ansehen)`, "bad");
  }
}
function botMonthly(g, b) {
  const R = D.RANKS[b.rank];
  let inc = b.rank === 1 ? 603 : R.gehalt ? netto(R.gehalt, g) : 0;
  if (b.bg.status === "bewilligt") inc += b.bg.amount || 0;
  b.money = round2(b.money + inc - D.LIVING[b.rank] * 30 - rentParts(g, b).warm - 250 + rnd(-80, 80));
  b.minijobMonat = 0;
  b.bg.bewerbungenMonat = 0;
}
function botBG(g, b) {
  const s = b.bg;
  const d = g.day;
  if (["none", "beendet"].includes(s.status) && (b.rank === 0 || b.money < 300) && chance(0.2)) {
    s.status = "eingereicht";
    s.az = makeAZ();
    s.filedDay = d;
    s.checkDay = d + 3;
    s.decisionDay = d + bgDuration(g, b).days;
    s.errorsPlanned = chance(0.65 - b.bildung / 150);
    s.reviewed = false;
    b.current = "stellt einen Bürgergeld-Antrag (Hauptantrag + 3 Anlagen)";
    log(g, "mitspieler", `${fullName(b)} stellt einen Bürgergeld-Antrag (Az. ${s.az}).`);
  } else if (s.status === "eingereicht" && d >= s.checkDay) {
    if (s.errorsPlanned) {
      s.status = "nachforderung";
      s.deadline = d + 14;
      s.fixDay = d + rint(2, 9);
      s.errors = [pick(["Ziffer 4.2: IBAN-Prüfsumme ungültig", "Anlage KdU: Mietvertrag fehlt", "Ziffer 6.2: Unterschrift fehlt", "Ziffer 3.1: Kontoauszüge unvollständig", "Ziffer 1.7: Steuer-ID falsch"])];
    } else s.status = "pruefung";
  } else if (s.status === "nachforderung" && d >= (s.fixDay || d + 1)) {
    if (chance(0.85)) {
      s.status = "pruefung";
      s.decisionDay = d + rint(3, 6);
      s.errors = [];
      b.current = "reicht fehlende Unterlagen beim Jobcenter nach";
    } else {
      s.status = "abgelehnt";
      s.reason = "Versagung wegen fehlender Mitwirkung";
      fx(b, { stress: 10 });
      log(g, "mitspieler", `${fullName(b)}: Bürgergeld wegen fehlender Mitwirkung versagt.`, "bad");
    }
  } else if (s.status === "pruefung" && d >= s.decisionDay) {
    s.status = "bewilligt";
    s.amount = g.nation.bgSatz + 410 - (b.rank === 1 ? anrechnung(603) : 0);
    s.since = d;
    s.bis = d + 180;
    s.termin = { day: nextWeekday(d + 4), zeit: "10:00", raum: "1.08", sb: "N. Vogt" };
    log(g, "mitspieler", `${fullName(b)} bekommt Bürgergeld bewilligt (${fmtEUR(s.amount)}).`, "good");
  } else if (s.status === "abgelehnt" && chance(0.08)) s.status = "none";
  else if (s.status === "bewilligt" && s.termin && d >= s.termin.day) {
    if (chance(0.88)) b.current = "sitzt beim Jobcenter-Termin (Zimmer 1.08)";
    else if (!lawActive(g, "moratorium")) {
      s.sanktion = 10;
      s.sanktionUntil = d + 30;
      log(g, "mitspieler", `${fullName(b)} hat einen Jobcenter-Termin verpasst (10 % Minderung).`, "bad");
    }
    s.termin.day = nextWeekday(d + 14);
  }
  if (s.status === "bewilligt" && b.hiddenSavings > 0 && chance(0.003)) {
    s.status = "aufgehoben";
    b.hidden.verdacht = clamp(b.hidden.verdacht + 20);
    b.hidden.geheimnis = "Tagesgeldkonto wurde beim Datenabgleich entdeckt.";
    b.hiddenSavings = 0;
    log(g, "mitspieler", `Datenabgleich: ${fullName(b)} hatte ein verschwiegenes Tagesgeldkonto. Rückforderung!`, "bad");
  }
}
function botProposeLaw(g, b, ressort) {
  const cands = Object.keys(D.LAWS).filter((id) => !lawActive(g, id) && !g.votes.some((v) => v.lawId === id) && (!ressort || D.LAWS[id].ressort === ressort) && (D.LAWS[id].align[b.party] ?? 0) >= 0);
  if (!cands.length) return;
  const id = wpick(cands, (x) => 1 + (D.LAWS[x].align[b.party] || 0));
  if (g.nation.praesidentId === "p" || g.nation.kanzlerId === "p") {
    if (b.id === g.nation.kanzlerId && g.nation.praesidentId === "p") {
      choice(g, "gesetzentwurf", "Gesetz zur Ausfertigung", `${fullName(b)} legt dir „${D.LAWS[id].name}“ zur Unterschrift vor.\n\n${D.LAWS[id].desc}`, [
        { key: "sign", label: "Unterzeichnen", hint: "Gesetz tritt in Kraft" },
        { key: "veto", label: "Veto einlegen", hint: "Beziehung leidet" },
      ], { lawId: id, botId: b.id });
      return;
    }
    if (b.rank === 7 && g.nation.kanzlerId === "p") {
      choice(g, "gesetzentwurf_kabinett", "Gesetzentwurf aus dem Kabinett", `${fullName(b)} (${D.RESSORTS[b.ressort] || "Ministerium"}) möchte „${D.LAWS[id].name}“ ins Parlament einbringen.\n\n${D.LAWS[id].desc}`, [
        { key: "ok", label: "Zustimmen", hint: "Abstimmung in 4 Tagen" },
        { key: "no", label: "Blockieren", hint: "Beziehung und Koalition leiden" },
      ], { lawId: id, botId: b.id });
      return;
    }
  }
  startVote(g, { kind: "law", lawId: id, by: b.id, title: D.LAWS[id].name });
  log(g, "politik", `${fullName(b)} bringt „${D.LAWS[id].name}“ in den Bundestag ein. Abstimmung in 4 Tagen.`);
}
function botScandal(g, b) {
  b.stats.skandale++;
  fx(b, { beliebtheit: -12, ansehen: -10, stress: 15 });
  b.hidden.verdacht = clamp(b.hidden.verdacht - 25);
  addNews(g, `Skandal um ${fullName(b)}: ${b.hidden.geheimnis || "Vorwürfe der Vorteilsnahme"}`, "beobachter", "bad", b.id);
  log(g, "mitspieler", `Skandal! ${fullName(b)} gerät unter Druck: ${b.hidden.geheimnis}`, "bad");
  if (chance(0.45)) {
    const nr = Math.max(0, b.rank - 2);
    log(g, "mitspieler", `${fullName(b)} tritt zurück.`, "bad");
    setRank(g, b, nr, { quiet: true });
  }
  b.hidden.geheimnis = "Bereits aufgeflogen: " + (b.hidden.geheimnis || "Vorteilsnahme");
}
const QUOTES = {
  happy: ["Endlich denkt mal jemand an uns!", "Das hilft wirklich.", "So geht gute Politik.", "Damit kann ich arbeiten."],
  angry: ["Das ist ein Skandal!", "Die da oben haben keine Ahnung.", "Das werden wir uns merken.", "So ruiniert man das Land."],
};
function botSay(g, b, happy) {
  log(g, "reaktion", `${fullName(b)}: „${pick(happy ? QUOTES.happy : QUOTES.angry)}“`, happy ? "good" : "bad");
}
function botReactLaw(g, id, dir) {
  const L = D.LAWS[id];
  const p = g.player;
  const byPlayer = g.laws[id]?.by === "p" || dir < 0;
  for (const b of g.bots) {
    let r = (b.party ? L.align[b.party] || 0 : 0) * 3 * dir;
    if (b.rank <= 1 && ["grundeinkommen", "moratorium", "kindergrundsicherung", "ticket", "mietbremse"].includes(id)) r += 7 * dir;
    if (b.rank <= 1 && id === "grundsicherung") r -= 10 * dir;
    if (b.hidden.korruption > 30 && ["lobby", "transparenz", "steuerfahndung", "trojaner"].includes(id)) {
      r -= 8 * dir;
      fx(b, { stress: 5 });
    }
    if (b.money > 500000 && ["vermoegen", "erbschaft"].includes(id)) r -= 10 * dir;
    if (b.id === "b4" && id === "mietbremse") r -= 10 * dir;
    if (byPlayer && p.rank >= 6) b.relation = clamp(b.relation + r, -100, 100);
    if (r !== 0) fx(b, { stress: r < 0 ? 2 : -1 });
  }
  if (byPlayer && p.rank >= 6) {
    const loud = [...g.bots].sort(() => Math.random() - 0.5).slice(0, 2);
    for (const b of loud) {
      let r = (b.party ? L.align[b.party] || 0 : 0) * dir;
      if (b.rank <= 1 && ["grundeinkommen", "moratorium", "kindergrundsicherung", "ticket"].includes(id)) r += 2 * dir;
      if (r !== 0) botSay(g, b, r > 0);
    }
  }
}
function botReactReform(g, delta) {
  for (const b of g.bots) {
    let r = 0;
    if (delta.bgSatz) r += b.rank <= 1 ? delta.bgSatz / 8 : b.money > 100000 ? -delta.bgSatz / 25 : 0;
    if (delta.est) r += b.money > 100000 ? -delta.est * 3 : -delta.est;
    if (delta.mwst) r -= delta.mwst * 1.5;
    if (delta.mindestlohn) r += b.rank <= 1 ? delta.mindestlohn * 4 : b.id === "b4" ? -delta.mindestlohn * 5 : 0;
    if (delta.ust) r += b.id === "b4" || b.id === "b1" ? -delta.ust * 3 : 0;
    b.relation = clamp(b.relation + r, -100, 100);
    if (b.bg.status === "bewilligt" && delta.bgSatz) b.bg.amount = round2(b.bg.amount + delta.bgSatz);
  }
  const loud = [...g.bots].sort((a, b) => Math.abs(b.relation) - Math.abs(a.relation)).slice(0, 2);
  for (const b of loud) botSay(g, b, b.relation > 0);
}

// Echtzeit-Aktivität (alle paar Sekunden)
export function liveTick(g) {
  const awake = g.bots.filter((b) => b.blockedUntil <= g.day);
  if (!awake.length) return;
  const b = pick(awake);
  const a = pick(D.BOT_ACTIONS[b.rank]);
  b.current = a.t;
  b.energie = clamp(b.energie - rint(1, 4));
  b.stress = clamp(b.stress + rnd(-1, 1.5));
  g.live.unshift({ t: Date.now(), id: b.id, text: a.t });
  if (g.live.length > 18) g.live.length = 18;
}

// ---------------------------------------------------------------------
// Wahlen
// ---------------------------------------------------------------------
function share(rows) {
  const sum = rows.reduce((s, r) => s + Math.max(1, r.score) ** 1.6, 0);
  rows.forEach((r) => (r.pct = Math.round(((Math.max(1, r.score) ** 1.6 / sum) * 1000)) / 10));
  return rows;
}
function runKommunal(g) {
  const p = g.player;
  const reg = g.election.reg;
  const races = [];
  const f = diff(g).req;
  // Stadtrat
  const sr = g.bots.filter((b) => b.rank === 3 && b.party && b.netzwerk >= 18 && b.daysInRank >= 7 && chance(0.6));
  const srRows = sr.map((b) => ({ id: b.id, name: fullName(b), party: b.party, score: electionScore(g, b, rnd(3, 10)) }));
  if (reg?.tier === "stadtrat") srRows.push({ id: "p", name: fullName(p), party: p.party, score: electionScore(g, p, g.election.campaign), me: true });
  if (srRows.length) {
    srRows.push({ id: "x1", name: `${pick(D.FIRST)} ${pick(D.LAST)}`, party: pick(Object.keys(D.PARTIES)), score: rnd(28, 46) });
    srRows.push({ id: "x2", name: `${pick(D.FIRST)} ${pick(D.LAST)}`, party: pick(Object.keys(D.PARTIES)), score: rnd(25, 44) });
    for (const r of srRows) r.won = r.score >= 40 * f;
    share(srRows);
    for (const r of srRows) if (r.won && r.id[0] === "b") setRank(g, person(g, r.id), 4);
    races.push({ title: "Stadtrat Kesselbach (Persönlichkeitswahl)", rows: srRows, note: `Einzug ab ${Math.round(40 * f)} Punkten Wahlergebnis.` });
  }
  // Stadtoberhaupt
  const incId = g.nation.buergermeisterId;
  const inc = incId ? person(g, incId) : null;
  const challengers = g.bots.filter((b) => b.rank === 4 && b.id !== incId && b.ansehen >= 36 && b.beliebtheit >= 36 && b.daysInRank >= 10 && chance(b.traits.ehrgeiz / 160));
  const bmRows = [];
  if (reg?.tier === "buergermeister") bmRows.push({ id: "p", name: fullName(p), party: p.party, score: electionScore(g, p, g.election.campaign), me: true });
  for (const c of challengers.slice(0, 1)) bmRows.push({ id: c.id, name: fullName(c), party: c.party, score: electionScore(g, c, rnd(5, 14)) });
  if (bmRows.length) {
    if (inc) bmRows.push({ id: inc.id, name: fullName(inc) + " (Amtsinhaber)", party: inc.party, score: electionScore(g, inc, inc.isPlayer ? g.election.campaign : rnd(6, 14)) + 4, me: inc.isPlayer });
    share(bmRows);
    const win = [...bmRows].sort((a, b) => b.score - a.score)[0];
    win.won = true;
    if (!inc || win.id !== inc.id) {
      setRank(g, person(g, win.id), 5, { kesselbach: true, election: true, force: true });
      if (inc?.isPlayer) info(g, "Abgewählt", "Du hast die Wahl zum Stadtoberhaupt verloren und sitzt wieder im Stadtrat.", "bad");
    } else if (inc.isPlayer) fx(p, { ansehen: 3 }, null, g);
    races.push({ title: "Wahl des Stadtoberhaupts von Kesselbach", rows: bmRows });
  }
  addNews(g, "Kommunalwahl in Kesselbach: Die Ergebnisse", "tagesblatt");
  if (races.some((r) => r.rows.some((x) => x.me))) {
    const me = races.flatMap((r) => r.rows).find((x) => x.me);
    if (me.won && reg?.tier === "stadtrat") setRank(g, p, 4, { election: true });
    pushPending(g, { type: "wahl", title: "Wahlabend: Kommunalwahl", races, won: !!me.won });
    fx(p, me.won ? { stress: -10, psyche: 6 } : { stress: 8, psyche: -6 }, null, g);
  }
  if (reg && (reg.tier === "stadtrat" || reg.tier === "buergermeister")) g.election = { reg: null, campaign: 0, tv: false, kanzlerKandidat: g.election.kanzlerKandidat };
}
function runBundestag(g) {
  const p = g.player;
  const n = g.nation;
  const reg = g.election.reg;
  const races = [];
  const f = diff(g).req;
  n.neuwahlDay = null;
  // Umfragen leicht durchschütteln
  for (const k of Object.keys(n.polls)) n.polls[k] = clamp(n.polls[k] + rnd(-1.5, 1.5), 2, 60);
  normalizePolls(g);
  n.sitze = pollSeats(g);
  n.sitzeTag = g.day;
  const S = seats(g);
  races.push({ title: "Bundestag: Sitzverteilung (630 Sitze)", rows: Object.entries(n.polls).map(([k, v]) => ({ id: k, name: D.PARTIES[k].name, party: k, pct: Math.round(v * 10) / 10, score: v, won: (S[k] || 0) > 0, seats: S[k] || 0 })), note: "Parteien unter 5 % ziehen nicht ein." });
  // Wahlkreis 147
  const wk = [];
  const playerRuns = reg?.tier === "bundestag" || p.rank === 6 || p.rank === 7;
  if (playerRuns) wk.push({ id: "p", name: fullName(p), party: p.party, score: electionScore(g, p, reg?.tier === "bundestag" ? g.election.campaign : 6), me: true });
  const rehm = g.bots.find((b) => b.ort === D.ORT && b.rank === 6);
  if (rehm) wk.push({ id: rehm.id, name: fullName(rehm), party: rehm.party, score: electionScore(g, rehm, rnd(5, 12)) + 3 });
  wk.push({ id: "x", name: `${pick(D.FIRST)} ${pick(D.LAST)}`, party: pick(Object.keys(D.PARTIES)), score: rnd(25, 45) });
  share(wk);
  const winner = [...wk].sort((a, b) => b.score - a.score)[0];
  winner.won = true;
  // Spieler
  if (playerRuns) {
    const me = wk.find((x) => x.me);
    const listOk = p.party && n.polls[p.party] >= 5 && me.score >= 46 * f;
    me.won = me.won || listOk;
    if (me.won && p.rank < 6) setRank(g, p, 6, { election: true });
    if (!me.won && p.rank >= 6 && p.rank <= 7) {
      setRank(g, p, 4, { quiet: true });
      info(g, "Mandat verloren", "Du hast den Wiedereinzug in den Bundestag verpasst und bist zurück in der Kommunalpolitik.", "bad");
    }
    races.push({ title: "Wahlkreis 147 Kesselbach (Direktmandat oder Landesliste)", rows: wk, note: listOk && winner.id !== "p" ? "Kein Direktmandat, aber Einzug über die Landesliste." : "" });
  }
  // Mitspieler
  for (const b of g.bots) {
    if (b.rank === 5 && b.daysInRank >= 10 && b.ansehen >= 40 && chance(0.35)) setRank(g, b, 6);
    if (b.rank === 6 && b.party && n.polls[b.party] < 5) setRank(g, b, 4);
  }
  if (rehm && winner.id !== rehm.id && rehm.rank === 6 && chance(0.5)) setRank(g, rehm, 4);
  // Koalition und Kanzlerwahl
  const coal = formCoalition(g);
  n.coalition = coal;
  n.stability = 65;
  races.push({ title: "Koalition", rows: coal.map((k) => ({ id: k, name: D.PARTIES[k].name, party: k, pct: Math.round(n.polls[k] * 10) / 10, score: n.polls[k], won: true })), note: `Regierungsmehrheit: ${coal.reduce((s, k) => s + (S[k] || 0), 0)} von 630 Sitzen.` });
  const kz = runKanzlerwahl(g, coal);
  if (kz) races.push(kz);
  // Kabinett: Minister außerhalb der Koalition verlieren ihr Amt
  for (const x of everyone(g)) if (x.rank === 7 && (!x.party || !coal.includes(x.party))) setRank(g, x, 6, { quiet: !x.isPlayer });
  addNews(g, `Bundestagswahl: ${coal.map((k) => D.PARTIES[k].short).join("-")}-Koalition`, "kanalk");
  if (playerRuns || reg?.tier === "bundestag" || g.election.kanzlerKandidat || p.rank >= 8) pushPending(g, { type: "wahl", title: "Wahlabend: Bundestagswahl", races, won: !!races.flatMap((r) => r.rows).find((x) => x.me)?.won });
  if (reg?.tier === "bundestag") g.election = { reg: null, campaign: 0, tv: false, kanzlerKandidat: false };
  g.election.kanzlerKandidat = false;
}
function normalizePolls(g) {
  const P = g.nation.polls;
  const sum = Object.values(P).reduce((s, v) => s + v, 0);
  for (const k of Object.keys(P)) P[k] = round2((P[k] / sum) * 96);
}
export function formCoalition(g) {
  const S = seats(g);
  const order = Object.keys(S).sort((a, b) => S[b] - S[a]);
  const lead = order[0];
  if (S[lead] > 315) return [lead];
  const partners = order.slice(1).sort((a, b) => D.PARTY_DIST[lead][a] - D.PARTY_DIST[lead][b] || S[b] - S[a]);
  for (const x of partners) if (S[lead] + S[x] > 315) return [lead, x];
  for (let i = 0; i < partners.length; i++) for (let j = i + 1; j < partners.length; j++) if (S[lead] + S[partners[i]] + S[partners[j]] > 315) return [lead, partners[i], partners[j]];
  return [lead, ...partners.slice(0, 2)];
}
function standing(p) {
  return p.ansehen * 0.4 + p.netzwerk * 0.3 + p.loyalitaet * 0.2 + p.beliebtheit * 0.3;
}
function runKanzlerwahl(g, coal) {
  const p = g.player;
  const lead = coal[0];
  const cands = g.bots.filter((b) => b.party === lead && b.rank >= 6 && b.rank <= 8);
  const rows = cands.map((b) => ({ id: b.id, name: fullName(b), party: b.party, score: standing(b) + (b.id === g.nation.kanzlerId ? 6 : 0) + rnd(-4, 4) }));
  const playerIn = p.party === lead && p.rank >= 6 && p.rank <= 8 && (g.election.kanzlerKandidat || p.rank === 8) && reqsMet(g, p, 8);
  if (playerIn) rows.push({ id: "p", name: fullName(p), party: p.party, score: standing(p) + (p.rank === 8 ? 6 : 0) + rnd(-4, 4), me: true });
  else if (p.rank === 8) {
    setRank(g, p, 6, { quiet: true });
    info(g, "Kanzleramt verloren", "Deine Partei führt die neue Regierung nicht an. Du bist wieder Abgeordneter.", "bad");
  }
  if (!rows.length) return null;
  share(rows);
  const win = [...rows].sort((a, b) => b.score - a.score)[0];
  win.won = true;
  if (win.id === "p") {
    if (p.rank !== 8) setRank(g, p, 8, { election: true });
  } else {
    const w = person(g, win.id);
    if (w.rank !== 8 || g.nation.kanzlerId !== w.id) setRank(g, w, 8, { force: true });
    if (p.rank === 8) {
      setRank(g, p, 6, { quiet: true });
      info(g, "Kanzleramt verloren", "Die Fraktion hat sich für eine andere Person entschieden.", "bad");
    }
  }
  return { title: `Kanzlerwahl (Fraktion ${D.PARTIES[lead].short})`, rows, note: "Die stärkste Koalitionspartei stellt die Regierungsspitze." };
}
function runPraesident(g) {
  const p = g.player;
  const n = g.nation;
  const reg = g.election.reg;
  const rows = [];
  const inc = n.praesidentId ? person(g, n.praesidentId) : null;
  const playerRuns = reg?.tier === "praesident" || inc?.isPlayer;
  if (playerRuns) rows.push({ id: "p", name: fullName(p) + (inc?.isPlayer ? " (Amtsinhaber)" : ""), party: p.party, score: electionScore(g, p, g.election.campaign + (g.election.tv ? g.election.tvBonus || 0 : 0)) + (inc?.isPlayer ? 4 : 0), me: true });
  if (inc && !inc.isPlayer) rows.push({ id: inc.id, name: fullName(inc) + " (Amtsinhaberin/Amtsinhaber)", party: inc.party, score: electionScore(g, inc, rnd(8, 18)) + 4 });
  const ch = g.bots.filter((b) => b.rank >= 7 && b.rank <= 8 && b.id !== inc?.id && b.ansehen >= 55).sort((a, b) => standing(b) - standing(a)).slice(0, playerRuns ? 1 : 2);
  for (const c of ch) rows.push({ id: c.id, name: fullName(c), party: c.party, score: electionScore(g, c, rnd(6, 16)) });
  if (rows.length < 2) return;
  share(rows);
  const win = [...rows].sort((a, b) => b.score - a.score)[0];
  win.won = true;
  if (win.id === "p") {
    g.terms++;
    if (p.rank !== 9) {
      if (p.rank === 8) {
        const succ = g.bots.filter((b) => b.rank >= 6 && b.rank <= 7 && n.coalition.includes(b.party)).sort((a, b) => standing(b) - standing(a))[0];
        setRank(g, p, 9, { election: true });
        if (succ) setRank(g, succ, 8);
      } else setRank(g, p, 9, { election: true });
    } else {
      fx(p, { ansehen: 6, stress: -10 }, null, g);
      log(g, "politik", "Wiederwahl gewonnen! Zweite Amtszeit.", "good");
    }
    if (g.terms >= 2 && !g.victory) {
      g.victory = true;
      pushPending(g, { type: "victory" });
    }
  } else {
    const w = person(g, win.id);
    if (w.rank !== 9) setRank(g, w, 9);
    if (inc?.isPlayer) {
      setRank(g, p, 6, { quiet: true });
      info(g, "Abgewählt", "Das Volk hat dich abgewählt. Du kehrst als Abgeordneter ins Parlament zurück.", "bad");
    }
  }
  addNews(g, `Präsidentenwahl: ${win.name.replace(/ \(.*\)/, "")} gewinnt mit ${win.pct} %`, "kanalk", "neutral");
  if (playerRuns) pushPending(g, { type: "wahl", title: "Wahlabend: Präsidentenwahl", races: [{ title: "Direktwahl des Präsidenten", rows }], won: win.id === "p" });
  if (reg?.tier === "praesident") g.election = { reg: null, campaign: 0, tv: false, kanzlerKandidat: false };
}

// ---------------------------------------------------------------------
// Staat: täglich
// ---------------------------------------------------------------------
function nationDaily(g) {
  const n = g.nation;
  const B = g.budget;
  const rel = (k) => (B[k] * (n.kuerzung || 1)) / D.BUDGET[k].base - 1;
  const act = Object.keys(g.laws).filter((id) => g.laws[id].active);
  const lt = (k) => act.reduce((s, id) => s + (D.LAWS[id].target?.[k] || 0), 0);
  const nat = g.crises.filter((c) => D.CRISES[c.type].scope === "national").length;
  const tAlq = 6.0 + (n.mindestlohn - 13.9) * 0.35 + (n.ust - 25) * 0.07 - (n.wachstum - 0.7) * 0.5 - rel("wirtschaft") * 0.8 + lt("arbeitslosigkeit");
  const tWa = 0.7 - (n.est - 30) * 0.05 - (n.ust - 25) * 0.06 - (n.mwst - 19) * 0.06 + rel("infrastruktur") * 0.6 + rel("wirtschaft") * 0.4 + rel("bildung") * 0.2 + lt("wachstum") - (n.spannung - 30) * 0.01;
  const tIn = 2.3 + (n.mwst - 19) * 0.18 + (n.mindestlohn - 13.9) * 0.08 + (n.saldo < -3 ? 0.3 : 0) + (crisisActive(g, "energie") ? 1.2 : 0) + (crisisActive(g, "duerre") ? 0.6 : 0);
  const tSi = 60 + rel("polizei") * 25 + lt("sicherheit");
  const tUm = 45 + rel("umwelt") * 25 + lt("umwelt");
  const tBi = 55 + rel("bildung") * 20 + lt("bildung");
  const tBe = 55 + rel("verteidigung") * 60 + (lawActive(g, "wehrdienst") ? 12 : 0);
  const tZu = 50 + (n.bgSatz - 563) / 22 - (n.est - 30) * 0.9 - (n.mwst - 19) * 1.1 + (n.mindestlohn - 13.9) * 1.4 - (n.arbeitslosigkeit - 6) * 2.5 - (n.inflation - 2) * 2.2 + (n.wachstum - 0.7) * 2 + lt("zufriedenheit") + (n.sicherheit - 60) * 0.1 + (n.umwelt - 45) * 0.06 + rel("soziales") * 10 + rel("rente") * 12 + rel("gesundheit") * 6 - nat * 4 - Math.max(0, n.spannung - 50) * 0.2;
  const S = n.shock;
  const ap = (cur, t, k = 0.06) => cur + (t - cur) * k;
  n.arbeitslosigkeit = round2(clamp(ap(n.arbeitslosigkeit, tAlq + S.arbeitslosigkeit), 1.5, 25));
  n.wachstum = round2(clamp(ap(n.wachstum, tWa + S.wachstum), -6, 6));
  n.inflation = round2(clamp(ap(n.inflation, tIn + S.inflation), -2, 15));
  n.sicherheit = round2(clamp(ap(n.sicherheit, tSi + S.sicherheit, 0.04)));
  n.umwelt = round2(clamp(ap(n.umwelt, tUm, 0.03)));
  n.bildung = round2(clamp(ap(n.bildung, tBi, 0.02)));
  n.bereitschaft = round2(clamp(ap(n.bereitschaft, tBe, 0.04)));
  n.spannung = round2(clamp(ap(n.spannung, 28 + S.spannung, 0.03) + rnd(-0.4, 0.5)));
  n.zufriedenheit = round2(clamp(ap(n.zufriedenheit, tZu + S.zufriedenheit)));
  for (const k of Object.keys(S)) S[k] = round2(S[k] * 0.965);
  // Koalition
  n.stability = round2(clamp(n.stability + (60 - n.stability) * 0.02 - nat * 0.4 + rnd(-0.6, 0.6)));
  if (n.kanzlerId === "p" && n.stability < 12) {
    n.stability = 40;
    n.neuwahlDay = g.day + 14 + ((7 - weekday(g.day + 14)) % 7);
    info(g, "Koalitionsbruch", `Der Koalitionspartner hat die Regierung verlassen. Neuwahlen am ${fmtDay(n.neuwahlDay)}.`, "bad");
    addNews(g, "Koalition zerbrochen – Neuwahlen!", "kanalk", "bad");
  }
  // Umfragen
  const govK = n.coalition;
  const p = g.player;
  for (const k of Object.keys(n.polls)) {
    let d = rnd(-0.12, 0.12);
    if (govK.includes(k)) d += (n.zufriedenheit - 48) * 0.004;
    if (p.party === k && p.rank >= 4) d += (p.beliebtheit - 40) * 0.003;
    n.polls[k] = clamp(n.polls[k] + d, 1.5, 60);
  }
  normalizePolls(g);
  refreshBudget(g);
  applyOverrides(g);
}

// ---------------------------------------------------------------------
// Zufallsereignisse
// ---------------------------------------------------------------------
export const EVENTS = [
  { id: "waschmaschine", bad: true, w: (g, p) => (["notunterkunft", "eltern"].includes(p.housing) ? 0 : 1.6), run: (g, p) => {
      const c = rint(240, 420);
      issueBill(g, p, { from: "Elektro Wagner", title: "Reparatur Waschmaschine", amount: c, dueIn: 14 });
      info(g, "Waschmaschine kaputt", `Ein lauter Knall, dann Stille. Die Reparatur kostet ${fmtEUR(c)} (Rechnung im Postfach).`, "bad");
    } },
  { id: "erkaeltung", bad: true, w: (g) => 2 + (crisisActive(g, "virus") ? 4 : 0), run: (g, p) => {
      const out = fx(p, { gesundheit: -8, energie: -25, stress: 3 }, [], g);
      info(g, "Erkältung", "Halsschmerzen, Schnupfen, Kopfweh. Heute geht wenig.", "bad", out);
    } },
  { id: "erbschaft", w: () => 0.25, run: (g, p) => {
      const v = rint(2500, 12000);
      p.money += v;
      info(g, "Erbschaft", `Eine Großtante, die du kaum kanntest, hinterlässt dir ${fmtEUR(v)}.`, "good", [["geld", v]]);
    } },
  { id: "radio", w: () => 0.5, run: (g, p) => {
      const v = rint(100, 500);
      p.money += v;
      info(g, "Radio-Gewinnspiel", `Du rufst bei Radio Kessel an und gewinnst ${fmtEUR(v)}.`, "good", [["geld", v]]);
    } },
  // nur wer in den letzten 7 Tagen ein Los gekauft hat – vorher gab es 1.000 € oder 25.000 € geschenkt
  { id: "rubbellos", w: (g, p) => ((p.hidden?.losDay ?? -99) >= g.day - 7 ? 0.2 : 0), run: (g, p) => {
      const big = chance(0.04);
      const v = big ? 5000 : rint(50, 250);
      p.money += v;
      info(g, big ? "Lottogewinn!" : "Rubbellos-Glück", `Ein Rubbellos vom Kiosk bringt ${fmtEUR(v)}!`, "good", [["geld", v]]);
    } },
  { id: "mieterhoehung", bad: true, w: (g, p) => (D.HOUSING[p.housing].kalt && !lawActive(g, "mietbremse") ? 0.7 : 0), run: (g, p) => {
      p.mietFaktor = round2(p.mietFaktor * 1.06);
      addMail(g, { from: p.docs.vermieter, subject: "Mieterhöhung nach § 558 BGB", important: true, body: `Guten Tag ${plainName(p)},\n\nunter Verweis auf den Mietspiegel erhöhen wir die Kaltmiete ab dem nächsten Monat auf ${fmtEUR(rentParts(g, p).kalt)}.` });
      info(g, "Mieterhöhung", `Die Kaltmiete steigt auf ${fmtEUR(rentParts(g, p).kalt)}. Denk daran: Beim Bürgergeld zählt der aktuelle Mietvertrag.`, "bad");
    } },
  { id: "nachbarn", bad: true, w: (g, p) => (["wg", "notunterkunft"].includes(p.housing) ? 2.4 : 1), run: (g, p) => {
      const out = fx(p, { stress: 6, energie: -10 }, [], g);
      info(g, "Laute Nacht", "Bis drei Uhr dröhnt Techno durch die Wand.", "bad", out);
    } },
  { id: "dankesbrief", w: (g, p) => (p.hidden.karma > 15 ? 1 : 0), run: (g, p) => {
      const out = fx(p, { beliebtheit: 3, psyche: 3 }, [], g);
      info(g, "Dankesbrief", "Eine Seniorin bedankt sich im Tagesblatt öffentlich für deine Hilfe.", "good", out);
    } },
  { id: "zahnarzt", bad: true, w: () => 0.6, run: (g, p) => {
      if (lawActive(g, "pflege")) return info(g, "Zahnarzt", "Eine Füllung musste neu gemacht werden. Dank Praxisreform ohne Zuzahlung.", "neutral");
      issueBill(g, p, { from: "Zahnarztpraxis Dr. Hahn", title: "Eigenanteil Füllung", amount: 180 });
      info(g, "Zahnarzt", "Eine Füllung ist herausgefallen. Eigenanteil: 180 €.", "bad");
    } },
  { id: "wasserschaden", bad: true, w: (g, p) => (D.HOUSING[p.housing].kalt ? 0.35 : 0), run: (g, p) => {
      if (p.flags.haftpflicht) return info(g, "Wasserschaden", "Deine Waschmaschine hat die Wohnung unter dir geflutet. Die Haftpflicht zahlt alles.", "neutral");
      issueBill(g, p, { from: "Hausverwaltung (Schadensersatz)", title: "Wasserschaden Nachbarwohnung", amount: 850, dueIn: 21 });
      info(g, "Wasserschaden", "Ein Schlauch ist geplatzt, die Wohnung unter dir ist nass. Ohne Haftpflicht zahlst du 850 €.", "bad");
    } },
  { id: "steuerpruefung", bad: true, w: (g, p) => (p.rank >= 3 ? 0.6 : 0.15) + (p.hidden.schwarzgeld > 0 ? 1.2 : 0) + p.hidden.verdacht / 60 + (lawActive(g, "steuerfahndung") ? 0.6 : 0), run: (g, p) => {
      if (p.hidden.schwarzgeld > 0 && !(p.flags.auslandskonto && chance(0.6))) {
        const back = Math.round(p.hidden.schwarzgeld * 0.5 + 500);
        issueBill(g, p, { from: "Finanzamt Kesselbach", title: "Steuernachzahlung und Hinterziehungszinsen", amount: back, dueIn: 30 });
        p.hidden.schwarzgeld = 0;
        const out = fx(p, { verdacht: 12, ansehen: -6, stress: 12 }, [], g);
        if (p.rank >= 4) addNews(g, `Steuerprüfung bei ${fullName(p)}: Nachzahlung fällig`, "blitz", "bad", "p");
        p.stats.skandale++;
        info(g, "Steuerprüfung", `Das Finanzamt findet unversteuerte Einnahmen. Nachzahlung: ${fmtEUR(back)}.`, "bad", out);
      } else if (p.hidden.verdacht > 50) {
        issueBill(g, p, { from: "Finanzamt Kesselbach", title: "Steuernachforderung", amount: 600, dueIn: 30 });
        info(g, "Steuerprüfung", "Einige Belege fehlen. Das Finanzamt fordert 600 € nach.", "bad");
      } else {
        const out = fx(p, { ansehen: 2 }, [], g);
        info(g, "Steuerprüfung", "Das Finanzamt prüft deine Unterlagen: ohne Beanstandung.", "good", out);
      }
    } },
  { id: "depression", bad: true, w: (g, p) => (p.psyche < 25 ? 2 : 0), run: (g, p) => {
      const out = fx(p, { energie: -30, stress: 5 }, [], g);
      info(g, "Dunkle Tage", "Du kommst kaum aus dem Bett. Vielleicht wäre es Zeit, einen Therapieplatz zu suchen (Leben → Freizeit).", "bad", out);
    } },
  { id: "medienlob", w: (g, p) => (p.rank >= 4 && p.beliebtheit > 55 ? 0.8 : 0), run: (g, p) => {
      const out = fx(p, { ansehen: 3, followers: 1200 }, [], g);
      addNews(g, `Porträt: Wie ${fullName(p)} die Politik verändert`, "beobachter", "good", "p");
      info(g, "Großes Porträt", "Der Beobachter widmet dir eine Titelgeschichte.", "good", out);
    } },
  { id: "partnerstreit", bad: true, w: (g, p) => (p.partner && p.partner.level < 40 ? 1 : 0), run: (g, p) => {
      p.partner.level = clamp(p.partner.level - 10);
      const out = fx(p, { stress: 8, psyche: -3 }, [], g);
      info(g, "Streit", `${p.partner.name} wirft dir vor, nie da zu sein.`, "bad", out);
    } },
  { id: "leak", bad: true, w: (g, p) => (p.partner?.job === "presse" && p.partner.level < 30 && p.rank >= 4 ? 1.2 : 0), run: (g, p) => {
      const out = fx(p, { beliebtheit: -8, ansehen: -6 }, [], g);
      p.stats.skandale++;
      addNews(g, `Interna aus dem Privatleben von ${fullName(p)} durchgesickert`, "blitz", "bad", "p");
      info(g, "Indiskretion", "Private Details aus deinem Leben stehen in der Blitz-Zeitung. Die Quelle sitzt offenbar sehr nah.", "bad", out);
    } },
  { id: "kindkrank", bad: true, w: (g, p) => (p.kinder ? 0.9 : 0), run: (g, p) => {
      const out = fx(p, { energie: -25, stress: 6 }, [], g);
      info(g, "Mia hat Fieber", "Die Kita ruft an: Mia muss abgeholt werden.", "bad", out);
    } },
  { id: "elternbesuch", w: (g, p) => (p.familie > 50 ? 0.6 : 0), run: (g, p) => {
      const out = fx(p, { vorrat: 4, psyche: 4, stress: -3 }, [], g);
      info(g, "Besuch von den Eltern", "Mama bringt Tupperdosen mit Essen vorbei.", "good", out);
    } },
  { id: "freundrueck", w: (g, p) => (p.flags.tobiDay && g.day >= p.flags.tobiDay ? 50 : 0), run: (g, p) => {
      p.flags.tobiDay = null;
      p.money += 200;
      fx(p, { karma: 2, netzwerk: 1 });
      info(g, "Geld zurück", "Tobi gibt dir die geliehenen 200 € zurück – mit einer Flasche Wein als Dank.", "good", [["geld", 200]]);
    } },
  { id: "viral", w: (g, p) => (p.rank >= 2 && p.followers > 500 ? 0.4 : 0), run: (g, p) => {
      p.followers = Math.round(p.followers * 1.3);
      const out = fx(p, { beliebtheit: 3 }, [], g);
      info(g, "Viral!", "Ein Video von dir geht viral. Tausende neue Follower.", "good", out);
    } },
  { id: "zeugnisauf", bad: true, w: (g, p) => (p.flags.zeugnis && p.rank >= 2 && p.rank <= 3 ? 0.3 : 0), run: (g, p) => {
      p.flags.zeugnis = false;
      setRank(g, p, 0, { quiet: true });
      const out = fx(p, { ansehen: -10, stress: 15, karma: -3 }, [], g);
      info(g, "Fristlose Kündigung", "Die Personalabteilung hat dein gefälschtes Arbeitszeugnis entdeckt. Du bist entlassen.", "bad", out);
    } },
  { id: "parteifreund", w: (g, p) => (p.party && p.loyalitaet > 70 ? 0.5 : 0), run: (g, p) => {
      const out = fx(p, { netzwerk: 4 }, [], g);
      info(g, "Parteifreunde", "Beim Sommerfest der Partei stellt dich der Landesvorstand wichtigen Leuten vor.", "good", out);
    } },
  { id: "razzia", bad: true, w: (g, p) => (p.flags.smUsed && p.hidden.verdacht > 30 ? (p.hidden.verdacht / 40) * (g.budget.polizei / D.BUDGET.polizei.base) * (lawActive(g, "trojaner") ? 1.8 : 1) : 0), run: (g, p) => {
      p.flags.smUsed = false;
      const fine = Math.round(800 + p.rank * 1500);
      issueBill(g, p, { from: "Amtsgericht Kesselbach", title: "Geldstrafe (Strafbefehl)", amount: fine, dueIn: 30 });
      const out = fx(p, { ansehen: -10, beliebtheit: -6, stress: 18, verdacht: 10 }, [], g);
      p.stats.skandale++;
      if (p.rank >= 2) addNews(g, `Polizei durchsucht Wohnung von ${fullName(p)}`, "blitz", "bad", "p");
      info(g, "Hausdurchsuchung", `Um 6 Uhr klingelt die Polizei. Ermittlungen wegen Schwarzmarktgeschäften. Strafbefehl: ${fmtEUR(fine)}.`, "bad", out);
    } },
  { id: "botsweg", bad: true, w: (g, p) => (p.flags.botFollower ? 0.4 : 0), run: (g, p) => {
      p.flags.botFollower = false;
      p.followers = Math.max(0, p.followers - 8000);
      const out = fx(p, { beliebtheit: -5, ansehen: -4 }, [], g);
      addNews(g, `Plattform löscht tausende Fake-Follower von ${fullName(p)}`, "social", "bad", "p");
      info(g, "Fake-Follower aufgeflogen", "Die Plattform hat deine gekauften Follower gelöscht – öffentlich.", "bad", out);
    } },
  { id: "geldboerse", ch: true, w: () => 1, run: (g, p) => choice(g, "geldboerse", "Fundstück", "Auf dem Gehweg liegt eine Geldbörse: 80 € und ein Personalausweis.", [{ key: "abgeben", label: "Beim Fundbüro abgeben", hint: "Ehrlich währt am längsten" }, { key: "behalten", label: "Geld behalten", hint: "+80 €" }]) },
  { id: "phishing", ch: true, bad: true, w: () => 0.7, run: (g, p) => choice(g, "phishing", "E-Mail von der „Sparkasse“", "„Ihr Konto wurde gesperrt. Bitte bestätigen Sie Ihre Daten unter sparkasse-kesselbach-sicherheit.co“", [{ key: "klick", label: "Link öffnen und Daten eingeben", hint: "Sicher ist sicher?" }, { key: "loeschen", label: "Löschen", hint: "Verdächtig" }]) },
  { id: "freund", ch: true, w: (g, p) => (p.money > 250 && !p.flags.tobiDay ? 0.7 : 0), run: (g, p) => choice(g, "freund", "Alter Schulfreund", "Tobi ruft an: Er braucht 200 € für die Miete, sonst fliegt er raus.", [{ key: "leihen", label: "200 € leihen", hint: "Vertrauen" }, { key: "nein", label: "Ablehnen", hint: "Selbst knapp" }]) },
  { id: "elternkrank", ch: true, bad: true, w: (g, p) => (p.familie > 10 ? 0.25 : 0), run: (g, p) => choice(g, "elternkrank", "Anruf aus dem Krankenhaus", "Dein Vater ist gestürzt und liegt im Krankenhaus in Talheim.", [{ key: "hin", label: "Sofort hinfahren", hint: "−40 Energie, −60 €" }, { key: "anruf", label: "Nur anrufen", hint: "Familie leidet" }]) },
  { id: "jahrestag", ch: true, w: (g, p) => (p.partner && p.partner.level >= 50 && p.partner.days > 20 ? 0.5 : 0), run: (g, p) => choice(g, "jahrestag", "Jahrestag", `Heute ist euer Jahrestag. ${p.partner.name} schaut dich erwartungsvoll an.`, [{ key: "feiern", label: "Schick essen gehen (90 €)", hint: "Beziehung +" }, { key: "vergessen", label: "Ach, das war heute?", hint: "Beziehung −" }]) },
  { id: "bestechung", ch: true, bad: true, w: (g, p) => (p.rank >= 4 ? 1.1 : 0), run: (g, p) => {
      const sum = [0, 0, 0, 0, 3000, 15000, 30000, 60000, 150000, 250000][p.rank];
      choice(g, "bestechung", "Ein diskretes Angebot", `Ein Bauunternehmer schiebt dir einen Umschlag mit ${fmtEUR(sum)} zu. „Nur eine kleine Gefälligkeit beim nächsten Auftrag.“`, [{ key: "an", label: "Annehmen", hint: `+${fmtEUR(sum)} (schwarz)` }, { key: "ab", label: "Ablehnen", hint: "Sauber bleiben" }, { key: "anzeige", label: "Anzeigen", hint: "Öffentlichkeit" }], { sum });
    } },
  { id: "interview", ch: true, w: (g, p) => (p.rank >= 2 ? 0.9 : 0), run: (g, p) => choice(g, "interview", "Interviewanfrage", `${p.rank >= 6 ? "Kanal K" : "Das Kesselbacher Tagesblatt"} möchte ein Interview mit dir.`, [{ key: "ja", label: "Zusagen", hint: "−20 Energie, Chance auf Beliebtheit" }, { key: "nein", label: "Absagen" }]) },
  { id: "aufsichtsrat", ch: true, w: (g, p) => (p.rank >= 5 && p.rank <= 8 && !p.flags.nebenjob ? 0.4 : 0), run: (g, p) => choice(g, "aufsichtsrat", "Aufsichtsratsmandat", "Die KesselEnergie AG bietet dir einen Sitz im Aufsichtsrat an: 4.500 € im Monat.", [{ key: "an", label: "Annehmen", hint: "+4.500 €/Monat" }, { key: "ab", label: "Ablehnen" }]) },
  { id: "lobbyvertrag", ch: true, w: (g, p) => (p.rank === 6 && !p.flags.nebenjob ? 0.5 : 0), run: (g, p) => choice(g, "lobbyvertrag", "Beratervertrag", "Eine Glücksspielfirma bietet dir einen „Beratervertrag“ über 6.000 € im Monat.", [{ key: "an", label: "Unterschreiben", hint: "+6.000 €/Monat" }, { key: "ab", label: "Ablehnen" }]) },
  { id: "shitstorm", ch: true, bad: true, w: (g, p) => (p.rank >= 4 ? 0.9 : 0), run: (g, p) => {
      fx(p, { beliebtheit: -6 }, null, g);
      choice(g, "shitstorm", "Shitstorm", "Ein aus dem Zusammenhang gerissenes Zitat von dir geht viral. Tausende wütende Kommentare.", [{ key: "sorry", label: "Öffentlich entschuldigen" }, { key: "angriff", label: "Zum Gegenangriff blasen" }, { key: "ignore", label: "Ignorieren" }]);
    } },
  { id: "skandal", ch: true, bad: true, w: (g, p) => (p.rank >= 4 && p.hidden.korruption > 20 ? p.hidden.korruption / 30 : 0), run: (g, p) => choice(g, "skandal", "Recherche des Beobachters", "Der Beobachter recherchiert zu deinen Kontakten mit Lobbyisten und bittet um Stellungnahme.", [{ key: "leugnen", label: "Alles abstreiten" }, { key: "transparenz", label: "Transparenz-Offensive" }, { key: "ruecktritt", label: "Rücktritt anbieten" }]) },
  { id: "ermittlung", ch: true, bad: true, w: (g, p) => (p.hidden.verdacht > 65 ? 1.5 * (lawActive(g, "lobby") ? 2 : 1) : 0), run: (g, p) => choice(g, "ermittlung", "Staatsanwaltschaft ermittelt", "Gegen dich wird wegen Vorteilsnahme und Steuerhinterziehung ermittelt.", [{ key: "anwalt", label: "Starke Anwaltskanzlei nehmen", hint: `Kosten: ${fmtEUR([1500, 1500, 2000, 3000, 5000, 12000, 25000, 40000, 60000, 80000][p.rank])}` }, { key: "kooperieren", label: "Kooperieren und gestehen" }]) },
  { id: "plagiat", ch: true, bad: true, w: (g, p) => (p.hidden.fakeDiplom && p.rank >= 4 ? 0.6 : 0), run: (g, p) => choice(g, "plagiat", "Plagiatsjäger", "Eine Plattform behauptet: Dein Hochschuldiplom stammt von einer Firma, die gar keine Hochschule ist.", [{ key: "leugnen", label: "Abstreiten" }, { key: "gestehen", label: "Eingestehen" }]) },
  { id: "smkontakt", ch: true, w: (g, p) => (!p.flags.schwarzmarkt && (p.money < 100 || p.hidden.karma < 0) ? 0.5 : 0), run: (g, p) => choice(g, "smkontakt", "Ein Mann im Hinterhof", "„Du siehst aus, als bräuchtest du Möglichkeiten. Ich kann dir Dinge besorgen. Papiere, Pillen, Kontakte.“", [{ key: "ja", label: "Nummer annehmen", hint: "Schaltet den Schwarzmarkt frei" }, { key: "nein", label: "Weitergehen" }]) },
  { id: "buendnis", ch: true, w: (g, p) => (p.rank >= 2 && g.bots.some((b) => b.relation > 35 && !b.ally) ? 0.7 : 0), run: (g, p) => {
      const b = pick(g.bots.filter((x) => x.relation > 35 && !x.ally));
      choice(g, "buendnis", "Politisches Bündnis", `${fullName(b)} schlägt dir ein Bündnis vor: gegenseitige Unterstützung bei Wahlen und Abstimmungen.`, [{ key: "ja", label: "Bündnis eingehen" }, { key: "nein", label: "Ablehnen" }], { botId: b.id });
    } },
  { id: "spende", ch: true, w: (g, p) => (g.election.reg ? 0.8 : 0), run: (g, p) => {
      const b = g.bots.find((x) => x.strategy === "lobbyist") || g.bots[4];
      const sum = 1500 * (TIER_MULT[g.election.reg.tier] || 1);
      choice(g, "spende", "Wahlkampfspende", `${fullName(b)} bietet dir ${fmtEUR(sum)} für deinen Wahlkampf an. „Man hilft sich doch.“`, [{ key: "ja", label: "Annehmen", hint: "+Geld, +Wahlkampf" }, { key: "nein", label: "Ablehnen" }], { botId: b.id, sum });
    } },
  { id: "jcfehler", ch: true, bad: true, w: (g, p) => (p.bg.status === "bewilligt" ? 0.6 : 0), run: (g, p) => {
      const bill = issueBill(g, p, { from: "Jobcenter Kesselbach", title: "Rückforderung KdU (angeblich überzahlt)", amount: 147.5, dueIn: 30 });
      choice(g, "jcfehler", "Rückforderungsbescheid", "Das Jobcenter fordert 147,50 € zurück: angeblich zu viel gezahlte Unterkunftskosten. Du bist sicher, dass das falsch ist.", [{ key: "widerspruch", label: "Widerspruch einlegen", hint: "Chance 70 %" }, { key: "zahlen", label: "Zähneknirschend zahlen" }], { billId: bill.id });
    } },
  { id: "nachwuchs", w: (g, p) => (p.partner?.verheiratet && p.partner.level > 70 && p.kinder < 3 ? 0.25 : 0), run: (g, p) => {
      p.kinder++;
      const out = fx(p, { psyche: 10, stress: 6, beliebtheit: 3 }, [], g);
      info(g, "Nachwuchs!", `${p.partner.name} und du werdet Eltern. Willkommen, kleines Familienmitglied!`, "good", out);
    } },
];

const CHOICES = {
  netz_gefallen: (g, p, k, d) => resolveFavor(g, { data: d }, k),
  geldboerse: (g, p, k) => (k === "abgeben" ? (fx(p, { karma: 5, ansehen: 2, geld: 8 }, null, g), "Du gibst die Geldbörse ab. Der Besitzer schickt 8 € Finderlohn.") : (fx(p, { geld: 80, karma: -6 }, null, g), "Du steckst die 80 € ein. Fühlt sich nicht gut an.")),
  phishing: (g, p, k) => {
    if (k === "klick") {
      const loss = p.money > 300 ? rint(300, Math.min(1200, Math.round(p.money))) : 0;
      fx(p, { geld: -loss, stress: 10, psyche: -3 }, null, g);
      return loss ? `Betrüger haben ${fmtEUR(loss)} abgebucht.` : "Zum Glück war nichts zu holen.";
    }
    return "Gut erkannt: Das war Phishing.";
  },
  freund: (g, p, k) => {
    if (k === "leihen") {
      fx(p, { geld: -200, karma: 4 }, null, g);
      if (chance(0.65)) p.flags.tobiDay = g.day + rint(10, 25);
      return "Tobi ist erleichtert.";
    }
    fx(p, { stress: 2 }, null, g);
    return "Tobi legt enttäuscht auf.";
  },
  elternkrank: (g, p, k) => (k === "hin" ? (fx(p, { energie: -40, geld: -60, familie: 15, psyche: 2 }, null, g), "Dein Vater freut sich riesig über den Besuch.") : (fx(p, { familie: -6, psyche: -2 }, null, g), "Am Telefon klingt er traurig.")),
  jahrestag: (g, p, k) => (k === "feiern" ? (fx(p, { geld: -90, stress: -8, psyche: 4 }, null, g), (p.partner.level = clamp(p.partner.level + 12)), "Ein wunderschöner Abend.") : ((p.partner.level = clamp(p.partner.level - 15)), fx(p, { stress: 4 }, null, g), "Eisiges Schweigen.")),
  bestechung: (g, p, k, d) => {
    if (k === "an") {
      fx(p, { geld: d.sum, schwarzgeld: d.sum, korruption: 12, verdacht: lawActive(g, "lobby") ? 20 : 10, karma: -8 }, null, g);
      return "Der Umschlag wandert in deine Innentasche.";
    }
    if (k === "anzeige") {
      fx(p, { ansehen: 6, beliebtheit: 3, karma: 5, stress: 4 }, null, g);
      addNews(g, `${fullName(p)} zeigt Bestechungsversuch an`, "tagesblatt", "good", "p");
      return "Die Staatsanwaltschaft ermittelt gegen den Unternehmer.";
    }
    fx(p, { karma: 3 }, null, g);
    return "Du lehnst höflich, aber bestimmt ab.";
  },
  interview: (g, p, k) => {
    if (k !== "ja") return "Du sagst ab.";
    fx(p, { energie: -20 }, null, g);
    const c = 0.55 + (p.quals.includes("rhetorik") ? 0.25 : 0) + (p.partner?.job === "presse" ? 0.1 : 0);
    if (chance(c)) {
      fx(p, { beliebtheit: 5, ansehen: 2, followers: 300 }, null, g);
      addNews(g, `Interview: ${fullName(p)} überzeugt`, p.rank >= 6 ? "kanalk" : "tagesblatt", "good", "p");
      return "Das Interview läuft hervorragend.";
    }
    fx(p, { beliebtheit: -4, stress: 5 }, null, g);
    addNews(g, `Holpriger Auftritt von ${fullName(p)}`, p.rank >= 6 ? "kanalk" : "tagesblatt", "bad", "p");
    return "Du verhaspelst dich bei einer einfachen Frage.";
  },
  aufsichtsrat: (g, p, k) => (k === "an" ? ((p.flags.nebenjob = { name: "Aufsichtsrat KesselEnergie AG", amount: 4500 }), fx(p, { korruption: 10, ansehen: 3, beliebtheit: -5 }, null, g), "Willkommen im Aufsichtsrat.") : (fx(p, { karma: 2 }, null, g), "Du bleibst unabhängig.")),
  lobbyvertrag: (g, p, k) => (k === "an" ? ((p.flags.nebenjob = { name: "Beratervertrag Glücksspiel GmbH", amount: 6000 }), fx(p, { korruption: 14, verdacht: lawActive(g, "transparenz") ? 18 : 8 }, null, g), "Der Vertrag ist unterschrieben.") : (fx(p, { karma: 2 }, null, g), "Du lehnst ab.")),
  shitstorm: (g, p, k) => {
    if (k === "sorry") return fx(p, { ansehen: -2, beliebtheit: 3 }, null, g), "Die Entschuldigung beruhigt die Lage.";
    if (k === "angriff") return chance(0.5) ? (fx(p, { beliebtheit: 4, stress: 5 }, null, g), "Deine Anhänger feiern dich.") : (fx(p, { beliebtheit: -6, stress: 8 }, null, g), "Es wird noch schlimmer.");
    fx(p, { beliebtheit: -2, stress: 2 }, null, g);
    return "Nach drei Tagen ist der Sturm vorbei.";
  },
  skandal: (g, p, k) => {
    p.stats.skandale++;
    if (k === "leugnen") {
      if (p.hidden.verdacht > 50 && chance(0.5)) {
        fx(p, { beliebtheit: -15, ansehen: -12, stress: 15 }, null, g);
        addNews(g, `Belege aufgetaucht: ${fullName(p)} hat gelogen`, "beobachter", "bad", "p");
        return "Der Beobachter veröffentlicht Belege. Katastrophe.";
      }
      fx(p, { karma: -3 }, null, g);
      return "Die Geschichte verläuft im Sand.";
    }
    if (k === "transparenz") {
      fx(p, { beliebtheit: -4, ansehen: 4, korruption: -10, verdacht: -20 }, null, g);
      return "Du legst alle Termine offen. Respekt in der Presse.";
    }
    if (p.rank > 0) setRank(g, p, p.rank - 1, { quiet: true });
    fx(p, { verdacht: -30, korruption: -20, ansehen: 2, stress: -5 }, null, g);
    return "Du trittst von deinem Amt zurück.";
  },
  ermittlung: (g, p, k) => {
    const cost = [1500, 1500, 2000, 3000, 5000, 12000, 25000, 40000, 60000, 80000][p.rank];
    if (k === "anwalt") {
      fx(p, { geld: -cost }, null, g);
      if (chance((70 - p.hidden.korruption * 0.5) / 100)) {
        fx(p, { verdacht: -40, stress: -5 }, null, g);
        return "Das Verfahren wird gegen Geldauflage eingestellt.";
      }
      if (p.hidden.korruption >= 55 && p.rank >= 5) {
        g.over = { title: "Verurteilt", text: `Das Landgericht verurteilt ${fullName(p)} wegen Bestechlichkeit und Steuerhinterziehung zu vier Jahren Haft. Die politische Karriere ist beendet.` };
        pushPending(g, { type: "gameover", ...g.over });
        return "Schuldig.";
      }
      setRank(g, p, Math.max(0, p.rank - 2), { quiet: true });
      p.hidden.schwarzgeld = 0;
      fx(p, { ansehen: -20, beliebtheit: -15, verdacht: -60, korruption: -30 }, null, g);
      return "Bewährungsstrafe. Deine Ämter bist du los.";
    }
    setRank(g, p, Math.max(0, p.rank - 2), { quiet: true });
    issueBill(g, p, { from: "Staatsanwaltschaft Kesselbach", title: "Geldauflage und Einziehung", amount: Math.round(p.hidden.schwarzgeld + 2000), dueIn: 30 });
    p.hidden.schwarzgeld = 0;
    fx(p, { verdacht: -100, korruption: -100, karma: 10, ansehen: -10 }, null, g);
    return "Dein Geständnis bringt dir Milde ein, aber deine Ämter sind weg.";
  },
  plagiat: (g, p, k) => {
    p.hidden.fakeDiplom = false;
    p.stats.skandale++;
    if (k === "gestehen") {
      fx(p, { bildung: -15, ansehen: -10, beliebtheit: -6 }, null, g);
      return "Du gestehst. Das Diplom ist wertlos, aber man rechnet dir die Ehrlichkeit an.";
    }
    fx(p, { bildung: -15, ansehen: -18, beliebtheit: -12 }, null, g);
    addNews(g, `Fake-Diplom: ${fullName(p)} unter Druck`, "beobachter", "bad", "p");
    if (p.rank >= 5) setRank(g, p, p.rank - 1, { quiet: true });
    return "Die Beweise sind erdrückend. Du verlierst dein Amt.";
  },
  smkontakt: (g, p, k) => (k === "ja" ? ((p.flags.schwarzmarkt = true), fx(p, { karma: -1 }, null, g), "Neue Nummer im Handy: „K.“ – Schwarzmarkt unter Leben → Finanzen.") : "Du gehst schnell weiter."),
  buendnis: (g, p, k, d) => {
    const b = person(g, d.botId);
    if (k === "ja") {
      b.ally = true;
      fx(p, { netzwerk: 6 }, null, g);
      return `Bündnis mit ${fullName(b)} geschlossen.`;
    }
    b.relation -= 10;
    return `${fullName(b)} ist beleidigt.`;
  },
  spende: (g, p, k, d) => {
    if (k === "ja") {
      fx(p, { geld: d.sum, korruption: 6, verdacht: 6 }, null, g);
      g.election.campaign = Math.min(45, g.election.campaign + 4);
      return "Das Geld fließt in Plakate und Anzeigen.";
    }
    return "Du lehnst ab.";
  },
  jcfehler: (g, p, k, d) => {
    if (k === "widerspruch") {
      p.bg.widerspruch = { target: "rueckforderung", day: g.day, resultDay: g.day + rint(10, 18), chance: 70, billId: d.billId };
      fx(p, { energie: -10 }, null, g);
      return "Widerspruch ist raus. Die Rechnung ruht nicht automatisch – Mahnfristen laufen weiter.";
    }
    const bill = g.bills.find((x) => x.id === d.billId);
    if (bill && !bill.paid) payBill(g, bill.id);
    return "Bezahlt.";
  },
  gesetzentwurf: (g, p, k, d) => {
    const b = person(g, d.botId);
    if (k === "sign") {
      passLaw(g, d.lawId, b);
      b.relation += 10;
      return `${D.LAWS[d.lawId].name} ist in Kraft.`;
    }
    b.relation -= 15;
    fx(p, { ansehen: 1, stress: 3 }, null, g);
    g.nation.stability = clamp(g.nation.stability - 6);
    return `Veto! ${fullName(b)} ist verärgert.`;
  },
  gesetzentwurf_kabinett: (g, p, k, d) => {
    const b = person(g, d.botId);
    if (k === "ok") {
      startVote(g, { kind: "law", lawId: d.lawId, by: b.id, title: D.LAWS[d.lawId].name });
      b.relation += 6;
      return "Der Entwurf geht ins Parlament.";
    }
    b.relation -= 12;
    g.nation.stability = clamp(g.nation.stability - 5);
    return "Du blockierst den Entwurf.";
  },
  minijob: (g, p, k) => (k === "ja" ? (setRank(g, p, 1), "Arbeitsvertrag unterschrieben!") : "Du lehnst ab."),
  praktikum: (g, p, k) => (k === "ja" ? (setRank(g, p, 2), "Willkommen im Rathaus!") : "Du lehnst das Praktikum ab."),
  ressort: (g, p, k) => {
    setRank(g, p, 7, { ressort: k });
    return `Du bist jetzt ${rankTitle(g, p)}.`;
  },
  date: (g, p, k, d) => {
    if (k === "ja") {
      p.partner = { name: d.name, alter: d.alter, job: d.job, level: 25, days: 0, zusammen: false, verheiratet: false };
      fx(p, { psyche: 4, stress: -3 }, null, g);
      return `Du triffst dich mit ${d.name}. Es funkt!`;
    }
    return "Weiterwischen.";
  },
};

// Was Kindern passieren kann (keine Rechnungen, Steuerprüfung, Rubbellose, Mietprobleme …)
const KID_EVENTS = new Set(["erkaeltung", "dankesbrief", "depression", "geldboerse", "nachbarn"]);
function maybeEvent(g) {
  const p = g.player;
  if (g.over) return;
  if (!chance(0.24)) return;
  const bad = diff(g).bad;
  const kind = (p.alter ?? 30) < 18;
  const ev = wpick(EVENTS, (e) => {
    if (kind && !KID_EVENTS.has(e.id)) return 0;
    const w = e.w(g, p);
    return e.bad ? w * bad : w;
  });
  if (ev) ev.run(g, p);
}
export function triggerEvent(g, id) {
  const e = EVENTS.find((x) => x.id === id);
  if (e) e.run(g, g.player);
}
export const EVENT_IDS = EVENTS.map((e) => e.id);

export function resolvePending(g, id, key) {
  const it = g.pending.find((x) => x.id === id);
  if (!it) return null;
  g.pending = g.pending.filter((x) => x.id !== id);
  if (it.type === "choice") {
    const h = CHOICES[it.ev];
    const p = g.player;
    const before = { money: p.money, ansehen: p.ansehen, beliebtheit: p.beliebtheit, stress: p.stress };
    const text = h ? h(g, p, key, it.data || {}) : "";
    const deltas = [["geld", p.money - before.money], ["ansehen", p.ansehen - before.ansehen], ["beliebtheit", p.beliebtheit - before.beliebtheit], ["stress", p.stress - before.stress]].filter(([, v]) => Math.abs(v) > 0.05);
    if (text) log(g, "ereignis", `${it.title}: ${text}`);
    return { msg: text, deltas, title: it.title };
  }
  return null;
}

// ---------------------------------------------------------------------
// Bewerbungen
// ---------------------------------------------------------------------
export function bewerbungChance(g, p) {
  return clamp(8 + p.bildung * 0.5 + p.ansehen * 0.4 + p.netzwerk * 0.2 + (p.quals.includes("bewerbung") ? 18 : 0) + (p.flags.zeugnis ? 20 : 0) + (p.flags.bewerbungsBonus || 0) - (p.health < 40 ? 10 : 0), 5, 88);
}
function bewerbungTick(g) {
  const p = g.player;
  const list = p.flags.bewerbungen || [];
  const due = list.filter((x) => x.day <= g.day);
  p.flags.bewerbungen = list.filter((x) => x.day > g.day);
  for (const b of due) {
    if (b.kind === "praktikum") {
      if (b.ok && p.rank <= 1) {
        addMail(g, { from: b.ziel, subject: "Zusage: Praktikum", important: true, body: `Guten Tag ${plainName(p)},\n\nwir freuen uns, Ihnen einen Praktikumsplatz im Rathaus Kesselbach anbieten zu können. Vergütung: 1.150 € brutto im Monat.\n\nBitte teilen Sie uns kurzfristig mit, ob Sie annehmen.` });
        choice(g, "praktikum", "Zusage!", `${b.ziel} bietet dir ein bezahltes Praktikum an (1.150 € brutto). Annehmen?`, [{ key: "ja", label: "Annehmen", hint: p.job ? `Rang: Praktikant · dein Job als ${jobLabel(p)} ruht dann` : "Rang: Praktikant" }, { key: "nein", label: "Ablehnen" }]);
      } else {
        addMail(g, { from: b.ziel, subject: "Ihre Bewerbung", body: `Guten Tag ${plainName(p)},\n\nvielen Dank für Ihr Interesse. Leider haben wir uns für eine andere Person entschieden.${p.bildung < 20 * diff(g).req ? "\n\nHinweis: Uns fehlten Nachweise über eine ausreichende Qualifikation (Bildung)." : ""}\n\nWir wünschen Ihnen alles Gute.` });
        log(g, "karriere", `Absage von ${b.ziel}.`, "bad");
        fx(p, { stress: 3, psyche: -1 }, null, g);
      }
    }
    if (b.kind === "sachbearbeiter") {
      if (p.rank === 2) {
        const qs = [...D.AUSWAHL_FRAGEN].sort(() => Math.random() - 0.5).slice(0, 3);
        pushPending(g, { type: "quiz", title: "Auswahlgespräch im Jobcenter", text: "Die Personalabteilung und die Teamleitung stellen dir drei Fachfragen. Mindestens zwei müssen sitzen.", questions: qs });
      }
    }
  }
}
export function resolveQuiz(g, id, answers) {
  const it = g.pending.find((x) => x.id === id);
  if (!it) return null;
  g.pending = g.pending.filter((x) => x.id !== id);
  const p = g.player;
  const right = it.questions.reduce((s, q, i) => s + (answers[i] === q.a ? 1 : 0), 0);
  const bonus = (p.flags.beurteilung || 50) >= 60 ? 1 : 0;
  if (right + bonus >= 2 && reqsMet(g, p, 3)) {
    setRank(g, p, 3);
    return { msg: `${right} von 3 richtig. Eingestellt als Sachbearbeiter!`, tone: "good" };
  }
  fx(p, { stress: 6, psyche: -2 }, null, g);
  log(g, "karriere", `Auswahlgespräch: nur ${right} von 3 richtig. Absage.`, "bad");
  return { msg: `Nur ${right} von 3 richtig. Leider eine Absage. Versuch es in einigen Tagen erneut.`, tone: "bad" };
}

// ---------------------------------------------------------------------
// Nachrichten, Verlauf, Ende
// ---------------------------------------------------------------------
const HEADLINES = [
  (g) => `Arbeitsmarkt: Quote liegt bei ${fmtNum(g.nation.arbeitslosigkeit, 1)} %`,
  (g) => `Inflation: Preise steigen um ${fmtNum(g.nation.inflation, 1)} %`,
  (g) => `Umfrage: ${fmtNum(g.nation.zufriedenheit, 0)} % mit der Regierung zufrieden`,
  (g) => `Konjunktur: Wachstum bei ${fmtNum(g.nation.wachstum, 1)} %`,
  (g) => `Haushalt: Staatskasse ${g.nation.staatskasse >= 0 ? "mit" : "im"} ${fmtNum(Math.abs(g.nation.staatskasse), 1)} Mrd. € ${g.nation.staatskasse >= 0 ? "Rücklage" : "Minus"}`,
  (g) => `Kesselbach: Wartezeit im Jobcenter bei ${bgDuration(g, g.player).days} Tagen`,
  (g) => `Börse: Weltindex-ETF ${g.market.stocks.WELT.price >= g.market.stocks.WELT.hist[0] ? "im Plus" : "im Minus"}`,
  (g) => {
    const b = pick(g.bots.filter((x) => x.rank >= 4));
    return b ? `${fullName(b)}: „${pick(["Wir müssen mehr investieren.", "Die Bürokratie erstickt uns.", "Kesselbach verdient Besseres.", "Ich stehe für Klartext."])}“` : "Kesselbach: Ruhiger Tag im Rathaus";
  },
  (g) => `Internationale Lage: Spannung mit Ostravien ${g.nation.spannung > 45 ? "steigt" : "entspannt sich"}`,
];
function dailyNews(g) {
  if (chance(0.7)) addNews(g, pick(HEADLINES)(g), pick(["tagesblatt", "kanalk", "beobachter"]));
}
function snapshot(g) {
  const p = g.player;
  g.hist.push({ d: g.day, money: Math.round(p.money), w: Math.round(wealth(g, p)), bel: Math.round(p.beliebtheit), ans: Math.round(p.ansehen), stress: Math.round(p.stress), zufr: Math.round(g.nation.zufriedenheit), alq: g.nation.arbeitslosigkeit, kasse: round2(g.nation.staatskasse), infl: g.nation.inflation, wachs: g.nation.wachstum, schuld: Math.round(g.nation.schulden), saldo: g.nation.saldo });
  if (g.hist.length > 150) g.hist.shift();
}

// ---------------------------------------------------------------------
// Haupt-Tagesschleife
// ---------------------------------------------------------------------
export function endDay(g) {
  if (g.over) return;
  const p = g.player;
  const today = g.day;
  checkMissed(g);
  checkJobMissed(g);
  if (weekday(today) === 6) lottoDraw(g);
  if (isKommunal(today)) runKommunal(g);
  if (isBundestag(g, today)) runBundestag(g);
  if (isPraesident(today)) runPraesident(g);
  p.money = round2(p.money - livingCost(g, p));
  g.day++;
  g.today = {};
  g.clock = 7; // neuer Tag beginnt um 7 Uhr
  if (dateOf(g.day).getDate() === 1) monthly(g);
  dailyPlayer(g);
  fixMinor(g);
  bgTick(g);
  bewerbungTick(g);
  billsTick(g);
  votesTick(g);
  crisesTick(g);
  cityTick(g);
  marketTick(g);
  socialDay(g);
  renoDaily(g);
  carDaily(g);
  carLifeDaily(g, ["regen", "gewitter", "schnee"].includes(g.weather?.type));
  networkDaily(g);
  weatherDaily(g);
  dynastyDaily(g);
  extrasDaily(g);
  for (const b of g.bots) botDay(g, b);
  nationDaily(g);
  if (p.rank === 3) refillAkten(g);
  if (p.rank === 2) refillTasks(g);
  if (p.rank === 4 && weekday(g.day) === 1) refillTops(g);
  if (p.rank >= 9 || p.rank === 8) {
    // Amtsinhaber werden automatisch zur Wiederwahl angemeldet
    if (p.rank === 9 && !g.election.reg && nextPraesident(g.day) - g.day <= 21) g.election.reg = { tier: "praesident", day: nextPraesident(g.day), auto: true };
  }
  maybeEvent(g);
  maybeCrisis(g);
  dailyNews(g);
  snapshot(g);
}
export function skipDays(g, n) {
  for (let i = 0; i < n; i++) {
    endDay(g);
    if (g.over || g.pending.some((x) => x.type !== "info") || g.alerts.length) break;
  }
}

// ---------------------------------------------------------------------
// Admin-Überschreibungen: fixierte Staatswerte (gesetzt in src/admin/)
// ---------------------------------------------------------------------
export function applyOverrides(g) {
  const L = g.adminLocks;
  if (!L) return;
  for (const [k, v] of Object.entries(L)) if (typeof v === "number" && k in g.nation) g.nation[k] = v;
}
