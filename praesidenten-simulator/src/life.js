// =====================================================================
//  Lebensspanne 0–150 Jahre: Bildung, Biografien, Alters-Missionen
//  Man wird erst ein Jahr älter, wenn die Pflicht-Missionen des aktuellen
//  Lebensjahres erledigt sind (Knopf „+1 Jahr älter werden“).
//  Spieleentwickler: Niyadim
// =====================================================================
import { clamp, rint, pick } from "./util.js";
import { inSchool, klasseOf, klassenName, closeSchoolYear, inOberstufe, ensureSchule } from "./school.js";

export const MAX_AGE = 150;

// ---------------- Geschlecht ----------------
const FEMALE_NAMES = new Set("Lea Nele Emma Mila Sophie Ida Marie Hanna Jule Aylin Sabine Karin Nadine Petra Anna Laura Lena Sarah Julia Lisa Katharina Mia Clara Frieda Greta Ella Leonie Johanna Elif Zeynep Fatma Svenja Melanie Andrea Monika Ursula Helga Ingrid Renate Birgit Claudia Nina Jana Paula Charlotte Amelie Luisa".split(" "));
export const FIRST_W = ["Lea", "Emma", "Mila", "Sophie", "Ida", "Marie", "Hanna", "Jule", "Nele", "Laura", "Lena", "Sarah", "Julia", "Mia", "Clara", "Greta", "Elif", "Paula", "Charlotte", "Johanna"];
export const FIRST_M = ["Noah", "Jan", "Ben", "Elias", "Paul", "Can", "Luca", "Finn", "Leon", "Felix", "Jonas", "Lukas", "Tim", "Max", "David", "Emir", "Moritz", "Erik", "Anton", "Malte"];
// Geschlecht aus dem Vornamen (unbekannte/neutrale Namen → Vorgabe)
// Häufige Vornamen für die Erkennung in der eigenen Biografie (nur Erkennung, nicht für Zufallsnamen)
const MORE_W = new Set("Anja Annika Antonia Ayse Barbara Bettina Carina Carolin Christina Christine Daniela Diana Doris Elena Elisabeth Emilia Emine Eva Fatima Franziska Gabriele Gisela Hannah Heike Helena Ines Irina Isabel Jasmin Jennifer Jessica Josephine Judith Karla Kerstin Kim Lara Lina Lotta Luise Maja Mareike Maria Marina Marlene Martina Maya Merve Miriam Nadja Natalie Nicole Olga Pia Rebecca Rosa Ronja Sandra Selin Silke Simone Sofia Sonja Stefanie Susanne Tanja Theresa Ulrike Vanessa Vera Verena Yasemin Yvonne".split(" "));
const MORE_M = new Set("Ahmed Ali Alexander Alexej Arne Benjamin Bernd Björn Burak Carl Christian Christoph Daniel Dennis Dieter Dirk Dominik Emil Emre Fabian Florian Frank Georg Gerhard Günter Hakan Hamza Hannes Harald Heinz Helmut Henrik Henry Hugo Igor Ibrahim Jakob Jens Johann Johannes Jörg Josef Julian Jürgen Kai Karl Kevin Kerem Lars Lennard Linus Louis Ludwig Maik Manfred Marcel Marco Mario Martin Matthias Mats Maximilian Mohammed Muhammad Murat Mustafa Nico Niklas Nils Ole Oliver Omar Oskar Patrick Philipp Rafael Ralf Rainer René Robert Robin Rolf Sami Samuel Sascha Sebastian Simon Stephan Sven Theo Thorsten Till Tom Torsten Volker Walter Werner Wolfgang Yusuf".split(" "));
export function genderOf(vorname, fallback = "m") {
  const n = String(vorname || "").split(/[\s-]/)[0];
  if (FEMALE_NAMES.has(n) || MORE_W.has(n)) return "w";
  if (FIRST_M.includes(n) || MORE_M.has(n) || /^(Uwe|Konrad|Tobias|Friedrich|Jonas|Mehmet|Klaus|Peter|Hans|Thomas|Michael|Stefan|Markus|Andreas)$/.test(n)) return "m";
  return fallback;
}

// ---------------- Bildung ----------------
export const EDU = {
  keine: { n: 0, name: "Kein Abschluss" },
  grundschule: { n: 1, name: "Grundschule" },
  hauptschule: { n: 2, name: "Hauptschulabschluss" },
  realschule: { n: 3, name: "Mittlere Reife" },
  abitur: { n: 4, name: "Abitur" },
  ausbildung: { n: 5, name: "Abgeschlossene Ausbildung" },
  bachelor: { n: 6, name: "Bachelor" },
  master: { n: 7, name: "Master / Staatsexamen" },
  promotion: { n: 8, name: "Promotion" },
};
export const eduN = (lvl) => EDU[lvl]?.n ?? 0;
export const FAECHER = {
  psychologie: "Psychologie", medizin: "Medizin", informatik: "Informatik", jura: "Rechtswissenschaft", bwl: "BWL / Wirtschaft",
  lehramt: "Lehramt", maschinenbau: "Maschinenbau", pflege: "Pflege", journalismus: "Journalismus / Medien", politik: "Politikwissenschaft",
  architektur: "Architektur", kfz: "Kfz-Mechatronik", koch: "Koch / Gastronomie", bank: "Bankkaufmann/-frau", elektro: "Elektrotechnik",
  handwerk: "Handwerk (Tischler/Maurer)", polizei: "Polizeivollzug", verwaltung: "Verwaltung", sozial: "Soziale Arbeit", kunst: "Kunst / Design",
};

// ---------------- Biografien (Schnellstart) ----------------
export const BIOS = [
  { id: "geburt", name: "Neues Leben ab Geburt", text: "Klassisch bei 0 Jahren starten: laufen lernen, Kita, Schule – alles selbst erleben.", alter: 0, edu: "keine", fach: null, bgId: "kind" },
  { id: "schueler", name: "Jonas Klein, 16", text: "Schüler der Realschule Kesselbach, Mittlere Reife steht kurz bevor. Erster Nebenjob und Führerschein locken.", vorname: "Jonas", nachname: "Klein", gender: "m", alter: 16, edu: "grundschule", fach: null, bgId: "kind" },
  { id: "abi", name: "Mia Hartmann, 19", text: "Frisches Abitur in der Tasche, sucht Ausbildung oder Studienplatz.", vorname: "Mia", nachname: "Hartmann", gender: "w", alter: 19, edu: "abitur", fach: null, bgId: "student" },
  { id: "psych", name: "Lea Koch, 29", text: "War auf der Hochschule und hat einen Psychologie-Abschluss (Master). Will als Psychologin arbeiten.", vorname: "Lea", nachname: "Koch", gender: "w", alter: 29, edu: "master", fach: "psychologie", bgId: "beruf" },
  { id: "kfz", lic: true, name: "Mehmet Kaya, 34", text: "Gelernter Kfz-Mechatroniker, zehn Jahre Werkstatterfahrung.", vorname: "Mehmet", nachname: "Kaya", gender: "m", alter: 34, edu: "ausbildung", fach: "kfz", bgId: "handwerk" },
  { id: "aerztin", lic: true, name: "Sarah Wolf, 42", text: "Medizinstudium, Staatsexamen, Fachärztin für Allgemeinmedizin.", vorname: "Sarah", nachname: "Wolf", gender: "w", alter: 42, edu: "master", fach: "medizin", bgId: "beruf" },
  { id: "dev", name: "Tim Berger, 27", text: "Bachelor in Informatik, programmiert seit der Schulzeit.", vorname: "Tim", nachname: "Berger", gender: "m", alter: 27, edu: "bachelor", fach: "informatik", bgId: "beruf" },
  { id: "unten", name: "Ganz unten, 29", text: "Kein Abschluss, Notunterkunft am Hafenweg – der Weg führt erst einmal zum Jobcenter.", alter: 29, edu: "hauptschule", fach: null, bgId: "strasse" },
];

// Freie Biografie auswerten, z. B. „Lea Koch, 29 Jahre alt, war auf der Hochschule, hat Psychologie-Abschluss“
const FACH_WORDS = [
  [/psycholog/i, "psychologie"], [/medizin|ärzt|arzt\b|mediziner/i, "medizin"], [/informatik|softwar|programm|it-/i, "informatik"], [/jura|rechtswiss|jurist|anwalt|anwält/i, "jura"],
  [/bwl|betriebswirt|wirtschaft/i, "bwl"], [/lehramt|lehrer/i, "lehramt"], [/maschinenbau|ingenieur/i, "maschinenbau"], [/pflege|krankenpfleg/i, "pflege"],
  [/journalis|medien/i, "journalismus"], [/politikwiss|politolog/i, "politik"], [/architekt/i, "architektur"], [/kfz|mechatron|mechaniker/i, "kfz"],
  [/koch|köchin|gastronom/i, "koch"], [/bank/i, "bank"], [/elektr/i, "elektro"], [/tischler|maurer|handwerk|schreiner/i, "handwerk"], [/polizei/i, "polizei"],
  [/verwaltung/i, "verwaltung"], [/sozialarbeit|soziale arbeit|sozialpäd/i, "sozial"], [/kunst|design/i, "kunst"],
];
export function parseBio(text = "") {
  const t = String(text);
  const out = {};
  const name = t.match(/^\s*([A-ZÄÖÜ][a-zäöüß]+)(?:\s+([A-ZÄÖÜ][a-zäöüß]+(?:-[A-ZÄÖÜ][a-zäöüß]+)?))?/);
  if (name) {
    out.vorname = name[1];
    if (name[2]) out.nachname = name[2];
  }
  const age = t.match(/(\d{1,3})\s*(?:jahre|jahr|j\.)/i) || t.match(/,\s*(\d{1,3})\s*(?:,|$)/);
  if (age) out.alter = clamp(Number(age[1]), 0, MAX_AGE);
  // Abschluss: vom höchsten zum niedrigsten
  if (/promo|doktor|dr\./i.test(t)) out.edu = "promotion";
  else if (/master|staatsexamen|diplom/i.test(t)) out.edu = "master";
  else if (/bachelor|hochschule|universität|\buni\b|studium|studiert|abschluss/i.test(t) && !/realschul|hauptschul|schulabschluss/i.test(t)) out.edu = /bachelor/i.test(t) ? "bachelor" : "master";
  else if (/ausbildung|gelernt|geselle|meister/i.test(t)) out.edu = "ausbildung";
  else if (/abitur|abi\b|gymnasium/i.test(t)) out.edu = "abitur";
  else if (/realschul|mittlere reife/i.test(t)) out.edu = "realschule";
  else if (/hauptschul/i.test(t)) out.edu = "hauptschule";
  for (const [re, f] of FACH_WORDS)
    if (re.test(t)) {
      out.fach = f;
      break;
    }
  // „Psychologie-Abschluss“ ohne Hochschulwort → Master
  if (out.fach && !out.edu && /abschluss/i.test(t)) out.edu = ["kfz", "koch", "bank", "elektro", "handwerk", "pflege"].includes(out.fach) ? "ausbildung" : "master";
  if (/\b(sie|frau|psychologin|ärztin|lehrerin|anwältin|studentin|schülerin)\b/i.test(t)) out.gender = "w";
  else if (/\b(er|herr|psychologe|lehrer|anwalt|student|schüler)\b/i.test(t)) out.gender = "m";
  // Kein Wort zum Geschlecht im Text: am Vornamen erkennen (unbekannter Name → offen lassen)
  else if (out.vorname) {
    const g = genderOf(out.vorname, null);
    if (g) {
      out.gender = g;
      out.genderVon = "name";
    }
  }
  // Mindestalter passend zum Abschluss
  const minAge = { promotion: 27, master: 23, bachelor: 21, ausbildung: 19, abitur: 18, realschule: 16, hauptschule: 15 }[out.edu];
  if (minAge && out.alter != null && out.alter < minAge) out.alter = minAge;
  return out;
}
// Abschluss, den man mit einem Alter ohne Biografie hätte (Start ohne Angabe)
export function eduForAge(alter) {
  if (alter >= 19) return "realschule";
  if (alter >= 16) return "realschule";
  if (alter >= 10) return "grundschule";
  return "keine";
}

// ---------------- Lebensphasen ----------------
export function stageOf(alter) {
  if (alter < 3) return { id: "baby", name: "Kleinkind" };
  if (alter < 6) return { id: "kita", name: "Kita-Kind" };
  if (alter < 10) return { id: "grund", name: "Grundschulkind" };
  if (alter < 16) return { id: "schule", name: "Schulkind" };
  if (alter < 18) return { id: "jugend", name: "Jugendliche/r" };
  if (alter < 26) return { id: "jung", name: "Junge/r Erwachsene/r" };
  if (alter < 46) return { id: "erw", name: "Erwachsene/r" };
  if (alter < 67) return { id: "mitte", name: "Lebensmitte" };
  if (alter < 91) return { id: "rente", name: "Ruhestand" };
  return { id: "hoch", name: "Hohes Alter" };
}
export const isChild = (p) => (p?.alter ?? 30) < 18;
export const isMinor = isChild;

// Freie Wahl: Wer Bürgergeld bezieht, erfüllt die Mission über die Jobcenter-Pflichten
const bgDuty = (g, p) => p.rank >= 4 || (p.bg?.status === "bewilligt" && (p.life?.done?.jobcenter || 0) >= 1) || (p.bg?.status && p.bg.status !== "none" && (p.life?.done?.jobcenter || 0) >= 2);
// Mission: { id, text, need, act? (Aktions-ID zum Zählen), check?(g,p), target, point, tab, sub }
const M = (id, text, o = {}) => ({ id, text, need: 1, ...o });
export function ageMissions(p) {
  const a = p.alter;
  const L = [];
  if (a === 0) {
    L.push(M("laufen", "Laufen lernen: erste Schritte üben", { need: 2, act: "laufen_lernen", target: "home", point: "klettern" }));
    L.push(M("sprechen", "Das erste Wort sprechen", { act: "sprechen_lernen", target: "home", point: "kueche" }));
  } else if (a < 3) {
    L.push(M("laufen", "Sicher laufen und klettern üben", { act: "laufen_lernen", target: "home", point: "klettern" }));
    L.push(M("spielen", "Im Bürgerpark spielen", { need: 2, act: "spielen", target: "park" }));
    L.push(M("sprechen", "Neue Wörter lernen", { act: "sprechen_lernen", target: "home", point: "kueche" }));
  } else if (a < 6) {
    L.push(M("kita", "In die Kita gehen", { need: 3, act: "kita_tag", target: "vhs" }));
    L.push(M("freunde", "Freundschaften schließen (jemanden ansprechen)", { act: "freunde", tab: null }));
    L.push(M("spielen", "Im Park spielen", { act: "spielen", target: "park" }));
  } else if (inSchool(p)) {
    // Schulpflicht: die Missionen richten sich nach der Klasse (wer sitzen bleibt, wiederholt sie)
    const k = klasseOf(p);
    L.push(M("schule", k <= 4 ? `Zur Grundschule gehen (${klassenName(k)})` : `Zur Schule gehen (${klassenName(k)})`, { need: 3, act: "schultag", target: "vhs" }));
    L.push(M("hausaufgaben", "Hausaufgaben machen", { need: 2, act: "hausaufgaben", target: "home", point: "laptop" }));
    if (k >= 10) L.push(M("pruefung", "Abschlussprüfung zur Mittleren Reife bestehen", { act: "abschlusspruefung", target: "vhs" }));
    else L.push(M("pruefung", k === 4 ? "Abschlussarbeit der Grundschule schreiben" : "Klassenarbeit schreiben", { act: "klassenarbeit", target: "vhs" }));
    if (a === 14 || a === 15) L.push(M("praktikum", "Schülerpraktikum machen", { act: "schuelerpraktikum", target: "rathaus" }));
    else if (a >= 10 && a < 14) L.push(M("sport", "Sport treiben (Joggen im Park)", { act: "akt", target: "park" }));
    if (a === 15) L.push(M("fs_am", "Fahrschule: Theorie für den Roller-Führerschein (AM) üben", { act: "fahrschule", check: (g, p) => !!p.licenses?.AM, target: "autohaus", tab: "leben", sub: "fahrschule" }));
    if (a >= 16) L.push(M("nebenjob", "Nebenjob: eine Schicht arbeiten", { act: "nebenjob", target: "getraenke" }));
  } else if (a < 18) {
    const ober = inOberstufe(p);
    L.push(M("schule", ober ? `Oberstufe besuchen (${klassenName(klasseOf(p))}) oder Ausbildung` : "Schule oder Ausbildung besuchen", { act: "schultag", need: 3, check: (g, p) => (p.life?.done?.schultag || 0) + (p.life?.done?.ausbildung_tag || 0) >= 3, target: "vhs" }));
    L.push(M("nebenjob", "Nebenjob: eine Schicht arbeiten", { act: "nebenjob", target: "getraenke" }));
    if (a === 17) L.push(M("fuehrerschein", "Fahrschule: für den Führerschein (B17 oder A1) lernen oder ihn machen", { need: 2, act: "fahrschule", check: (g, p) => !!(p.licenses?.B || p.licenses?.A1), target: "autohaus", tab: "leben", sub: "fahrschule" }));
  } else if (a < 26) {
    if (eduN(p.edu?.level) < 4 && a < 20) L.push(M("abi", "Abitur oder Berufsausbildung beginnen", { act: "abschlusspruefung", target: "vhs" }));
    L.push(M("arbeit", "Arbeiten oder Bürgergeld beantragen (frei wählbar)", { check: (g, p) => !!p.job || p.rank >= 1 || p.bg?.status !== "none" || (p.life?.done?.ausbildung_tag || 0) + (p.life?.done?.studium_tag || 0) >= 3, tab: "leben", sub: "jobs" }));
    L.push(M("freunde", "Kontakte knüpfen (Gespräche führen)", { need: 2, act: "freunde" }));
    if (a >= 20) L.push(M("wohnung", "Eigene Wohnung haben (nicht bei den Eltern)", { check: (g, p) => p.housing !== "eltern", tab: "leben", sub: "wohnen" }));
  } else if (a < 46) {
    L.push(M("karriere", "Arbeiten (5 Tage) oder Bürgergeld-Pflichten beim Jobcenter erfüllen", { need: 5, act: "arbeiten", check: bgDuty, tab: "leben", sub: "jobs" }));
    L.push(M("beziehung", "Beziehung pflegen (Date oder Familie besuchen)", { act: "beziehung", tab: "leben", sub: "beziehung" }));
    L.push(M("sparen", "Rücklage bilden: mindestens 1.000 € auf dem Konto", { check: (g, p) => p.money >= 1000, tab: "leben", sub: "finanzen" }));
  } else if (a < 67) {
    L.push(M("karriere", "Im Beruf bleiben (5 Arbeitstage) oder Jobcenter-Pflichten erfüllen", { need: 5, act: "arbeiten", check: bgDuty, tab: "leben", sub: "jobs" }));
    L.push(M("vorsorge", "Gesundheits-Check beim Arzt", { act: "arztcheck", target: "arzt" }));
    L.push(M("familie", "Zeit mit Familie oder Freunden", { act: "beziehung", tab: "leben", sub: "beziehung" }));
  } else if (a < 91) {
    if (a === 67) L.push(M("rente", "Rente beantragen", { act: "rente_beantragen", target: "sparkasse" }));
    L.push(M("vorsorge", "Gesundheit pflegen: Arzt-Check", { act: "arztcheck", target: "arzt" }));
    L.push(M("familie", "Familie und Enkel besuchen", { act: "beziehung", tab: "leben", sub: "beziehung" }));
    L.push(M("hobby", "Ein Hobby pflegen (Spaziergang im Park)", { act: "akt", target: "park" }));
  } else {
    L.push(M("vorsorge", "Arzt-Check im hohen Alter", { act: "arztcheck", target: "arzt" }));
    L.push(M("dynastie", "Nachlass regeln: Testament machen", { act: "testament", target: "rathaus" }));
    L.push(M("erinnerung", "Lebenserinnerungen aufschreiben", { act: "memoiren", target: "home", point: "laptop" }));
  }
  return L;
}

// ---------------- Jahresstand ----------------
export function ensureYear(p) {
  if (!p.life || p.life.year !== p.alter) p.life = { year: p.alter, done: {}, started: Date.now() };
  return p.life;
}
// Eine erledigte Handlung zählen (aus Aktionen aufgerufen)
export function lifeMark(g, act, n = 1) {
  const p = g.player;
  const L = ensureYear(p);
  L.done[act] = (L.done[act] || 0) + n;
}
export function lifeStatus(g) {
  const p = g.player;
  const L = ensureYear(p);
  const steps = ageMissions(p).map((m) => {
    const have = m.act ? L.done[m.act] || 0 : 0;
    const done = (m.check && m.check(g, p)) || (m.act ? have >= m.need : false);
    const text = m.need > 1 && m.act ? `${m.text} (${Math.min(have, m.need)}/${m.need})` : m.text;
    return { ...m, id: "life-" + m.id, text, done, have };
  });
  const open = steps.filter((s) => !s.done);
  return { alter: p.alter, stage: stageOf(p.alter), steps, current: open[0] || null, canAge: !open.length && p.alter < MAX_AGE, max: p.alter >= MAX_AGE };
}

// Ein Jahr älter werden: Werte entwickeln sich, neue Missionen
export function ageUp(g) {
  const p = g.player;
  const st = lifeStatus(g);
  if (!st.canAge) return { error: st.max ? "Mit 150 Jahren ist das höchste Alter erreicht." : "Erst die Missionen dieses Lebensjahres erledigen." };
  // Ende des Schuljahres: Zeugnis, Versetzung oder Wiederholung
  const zeugnis = inSchool(p) || inOberstufe(p) ? closeSchoolYear(p) : null;
  p.alter += 1;
  const a = p.alter;
  const out = [];
  // Änderungen für die Anzeige sammeln (gleiche Werte zusammenfassen; „health“ heißt dort „gesundheit“)
  const add = (k, v) => {
    p[k] = clamp((p[k] ?? 0) + v, 0, 100);
    const key = k === "health" ? "gesundheit" : k;
    const o = out.find((x) => x[0] === key);
    if (o) o[1] += v;
    else out.push([key, v]);
  };
  if (a <= 18) {
    add("bildung", 3);
    add("health", 1);
  } else if (a > 60) {
    add("health", -Math.round(1 + (a - 60) / 12));
  }
  if (a >= 90) add("health", -rint(2, 5));
  // Kinder und Partner/in altern mit
  for (const k of p.kids || []) k.alter += 1;
  if (p.partner) p.partner.alter += 1;
  // Bildungsabschlüsse durch das Älterwerden in der Schulzeit
  p.edu ||= { level: "keine", fach: null };
  if (zeugnis) {
    if (zeugnis.abschluss && eduN(p.edu.level) < eduN(zeugnis.abschluss)) p.edu.level = zeugnis.abschluss;
    // Gute Zeugnisse freuen die Familie (Oma legt für jede Eins und Zwei etwas dazu)
    const gute = Object.values(zeugnis.noten).filter((n) => n <= 2).length;
    const eins = Object.values(zeugnis.noten).filter((n) => n === 1).length;
    if (zeugnis.versetzt) add("psyche", zeugnis.schnitt <= 2.5 ? 6 : 2);
    else add("psyche", -8);
    if (zeugnis.schnitt <= 2.5) add("bildung", 2);
    const geld = eins * 5 + (gute - eins) * 2;
    if (geld > 0 && zeugnis.versetzt) {
      p.money = Math.round(((p.money || 0) + geld) * 100) / 100;
      zeugnis.lob = `Oma ist stolz: ${geld} € für ${eins ? `${eins}× „sehr gut“` : ""}${eins && gute - eins ? " und " : ""}${gute - eins ? `${gute - eins}× „gut“` : ""}.`;
      out.push(["geld", geld]);
    } else if (!zeugnis.versetzt) zeugnis.lob = "Kopf hoch – nächstes Jahr mit mehr Hausaufgaben und Mitarbeit klappt es.";
  } else if (a === 10 && eduN(p.edu.level) < 1) p.edu.level = "grundschule";
  let einschulung = null;
  if (a === 6) {
    p.flags.schulkind = true;
    ensureSchule(p).klasse = 1;
    add("psyche", 4);
    einschulung = `${klassenName(1)} der Grundschule am Kesselsee`;
  }
  // Kindergeld/Taschengeld fällt mit 18 weg, ab 18 volljährig
  if (a === 18) {
    p.flags.volljaehrig = true;
    if (!p.docs) p.docs = {};
  }
  ensureYear(p);
  return { alter: a, deltas: out, stage: stageOf(a), zeugnis, einschulung };
}

// Höhe der 3D-Figur nach Alter (Kopf relativ größer bei Kindern)
export function bodyScale(alter) {
  if (alter >= 18) return 1;
  if (alter <= 1) return 0.46;
  return clamp(0.46 + (alter - 1) * 0.032, 0.46, 1);
}

// Startwerte für ein neues Leben mit Alter und Abschluss
export function startEdu({ alter, edu, fach }) {
  const level = edu && EDU[edu] ? edu : eduForAge(alter);
  return { level, fach: fach && FAECHER[fach] ? fach : null };
}
export const randomBioName = (gender) => (gender === "w" ? pick(FIRST_W) : pick(FIRST_M));
