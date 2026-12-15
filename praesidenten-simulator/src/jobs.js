// =====================================================================
//  50 Berufe mit Karrierestufen, Gehalt, Voraussetzungen und Kollegen
//  Stufen: Azubi/Praktikum → Junior → Fachkraft → Abteilungsleitung → Direktion
//  Politik-Berufe laufen über Partei und Wahlen (bestehende Laufbahn).
//  Spieleentwickler: Niyadim
// =====================================================================
import { eduN, EDU, FAECHER } from "./life.js";
import { rint, pick, clamp, weekday } from "./util.js";
import * as D from "./data.js";

const LV = ["Azubi / Praktikum", "Junior", "Fachkraft", "Abteilungsleitung", "Direktion"];
// [id, Titel männlich, Titel weiblich, Bereich, Grundgehalt (Fachkraft, brutto), Mindestabschluss, Fächer (eines nötig), Arbeitsort, Mindestalter, Extras]
const RAW = [
  // Gesundheit & Soziales
  ["psychologe", "Psychologe", "Psychologin", "Gesundheit", 4700, "master", ["psychologie"], "arzt", 23, { lv: ["Praktikum Klinik", "Psychologe i. A.", "Psychologische/r Psychotherapeut/in", "Leitende/r Psycholog/in", "Chefpsycholog/in"] }],
  ["arzt", "Arzt", "Ärztin", "Gesundheit", 6200, "master", ["medizin"], "arzt", 24, { lv: ["Famulatur", "Assistenzarzt/-ärztin", "Facharzt/-ärztin", "Oberarzt/-ärztin", "Chefarzt/-ärztin"] }],
  ["pflege", "Pflegefachmann", "Pflegefachfrau", "Gesundheit", 3600, "ausbildung", ["pflege"], "arzt", 18],
  ["physio", "Physiotherapeut", "Physiotherapeutin", "Gesundheit", 3100, "ausbildung", ["pflege", "medizin"], "arzt", 18],
  ["erzieher", "Erzieher", "Erzieherin", "Bildung & Soziales", 3300, "ausbildung", ["sozial", "lehramt"], "vhs", 18],
  ["sozialarbeit", "Sozialarbeiter", "Sozialarbeiterin", "Bildung & Soziales", 3700, "bachelor", ["sozial", "psychologie"], "jobcenter", 21],
  ["lehrer", "Lehrer", "Lehrerin", "Bildung & Soziales", 4800, "master", ["lehramt"], "vhs", 23, { lv: ["Referendariat", "Lehrkraft (Probezeit)", "Studienrat/-rätin", "Fachbereichsleitung", "Schulleitung"] }],
  ["professor", "Professor", "Professorin", "Bildung & Soziales", 6800, "promotion", null, "vhs", 27, { lv: ["Lehrbeauftragte/r", "Juniorprofessur", "Professur W2", "Lehrstuhl W3", "Präsident/in der Hochschule"] }],
  // Recht & Verwaltung
  ["anwalt", "Anwalt", "Anwältin", "Recht & Verwaltung", 5600, "master", ["jura"], "rathaus", 24, { lv: ["Referendariat", "Junior-Anwalt/-Anwältin", "Rechtsanwalt/-anwältin", "Partner/in", "Managing Partner/in"] }],
  ["richter", "Richter", "Richterin", "Recht & Verwaltung", 5900, "master", ["jura"], "rathaus", 26],
  ["verwaltung", "Verwaltungsfachangestellter", "Verwaltungsfachangestellte", "Recht & Verwaltung", 3300, "ausbildung", ["verwaltung", "bwl"], "rathaus", 18],
  ["steuer", "Steuerberater", "Steuerberaterin", "Recht & Verwaltung", 5300, "master", ["bwl", "jura"], "sparkasse", 25],
  ["sachbearbeitung", "Sachbearbeiter im Jobcenter", "Sachbearbeiterin im Jobcenter", "Recht & Verwaltung", 3450, "realschule", null, "jobcenter", 18],
  // Sicherheit
  ["polizei", "Polizist", "Polizistin", "Sicherheit", 3600, "ausbildung", ["polizei"], "rathaus", 18, { lv: ["Polizeianwärter/in", "Polizeimeister/in", "Polizeikommissar/in", "Polizeihauptkommissar/in", "Polizeidirektor/in"] }],
  ["feuerwehr", "Feuerwehrmann", "Feuerwehrfrau", "Sicherheit", 3400, "ausbildung", null, "rathaus", 18],
  ["soldat", "Soldat", "Soldatin", "Sicherheit", 3200, "realschule", null, "ministerien", 18, { lv: ["Rekrut/in", "Gefreite/r", "Feldwebel", "Hauptmann/-frau", "Oberst/in"] }],
  // Technik & IT
  ["software", "Softwareentwickler", "Softwareentwicklerin", "Technik & IT", 5200, "bachelor", ["informatik"], "presse", 20, { lv: ["Werkstudent/in", "Junior Developer", "Software Engineer", "Teamlead", "CTO"] }],
  ["itadmin", "IT-Administrator", "IT-Administratorin", "Technik & IT", 4100, "ausbildung", ["informatik", "elektro"], "sparkasse", 18],
  ["ingenieur", "Ingenieur", "Ingenieurin", "Technik & IT", 5000, "bachelor", ["maschinenbau", "elektro"], "autohaus", 21],
  ["architekt", "Architekt", "Architektin", "Technik & IT", 4600, "master", ["architektur"], "rathaus", 23],
  ["elektriker", "Elektriker", "Elektrikerin", "Technik & IT", 3400, "ausbildung", ["elektro"], "autohaus", 18],
  // Handwerk
  ["mechaniker", "Kfz-Mechatroniker", "Kfz-Mechatronikerin", "Handwerk", 3200, "ausbildung", ["kfz"], "autohaus", 18, { lv: ["Azubi", "Geselle/Gesellin", "Mechatroniker/in", "Werkstattmeister/in", "Werkstattleitung"] }],
  ["bau", "Bauarbeiter", "Bauarbeiterin", "Handwerk", 3000, "keine", null, "rathaus", 18],
  ["tischler", "Tischler", "Tischlerin", "Handwerk", 3100, "ausbildung", ["handwerk"], "autohaus", 18],
  ["maurer", "Maurer", "Maurerin", "Handwerk", 3200, "ausbildung", ["handwerk"], "rathaus", 18],
  ["installateur", "Anlagenmechaniker (SHK)", "Anlagenmechanikerin (SHK)", "Handwerk", 3300, "ausbildung", ["handwerk", "elektro"], "autohaus", 18],
  ["friseur", "Friseur", "Friseurin", "Handwerk", 2400, "ausbildung", null, "markt", 18],
  // Gastronomie & Handel
  ["koch", "Koch", "Köchin", "Gastronomie & Handel", 2700, "ausbildung", ["koch"], "kneipe", 18, { lv: ["Azubi", "Jungkoch/-köchin", "Koch/Köchin", "Küchenchef/in", "Gastronom/in"] }],
  ["kellner", "Kellner", "Kellnerin", "Gastronomie & Handel", 2300, "keine", null, "kneipe", 16],
  ["baecker", "Bäcker", "Bäckerin", "Gastronomie & Handel", 2500, "ausbildung", ["koch"], "markt", 18],
  ["verkauf", "Verkäufer", "Verkäuferin", "Gastronomie & Handel", 2500, "keine", null, "markt", 16],
  ["kasse", "Kassierer", "Kassiererin", "Gastronomie & Handel", 2300, "keine", null, "markt", 16],
  ["lager", "Lagerist", "Lageristin", "Gastronomie & Handel", 2600, "keine", null, "getraenke", 16],
  ["lkw", "Berufskraftfahrer (LKW)", "Berufskraftfahrerin (LKW)", "Gastronomie & Handel", 3100, "keine", null, "getraenke", 21, { license: "C" }],
  ["bus", "Busfahrer", "Busfahrerin", "Gastronomie & Handel", 3000, "keine", null, "rathaus", 24, { license: "D" }],
  ["taxi", "Taxifahrer", "Taxifahrerin", "Gastronomie & Handel", 2400, "keine", null, "autohaus", 21, { license: "B" }],
  // Wirtschaft & Finanzen
  ["bank", "Bankkaufmann", "Bankkauffrau", "Wirtschaft & Finanzen", 3700, "ausbildung", ["bank", "bwl"], "sparkasse", 18, { lv: ["Azubi", "Kundenberater/in", "Firmenkundenberater/in", "Filialleitung", "Vorstand"] }],
  ["berater", "Unternehmensberater", "Unternehmensberaterin", "Wirtschaft & Finanzen", 6000, "master", ["bwl", "maschinenbau", "informatik"], "sparkasse", 23],
  ["makler", "Immobilienmakler", "Immobilienmaklerin", "Wirtschaft & Finanzen", 3900, "realschule", null, "sparkasse", 18],
  ["versicherung", "Versicherungskaufmann", "Versicherungskauffrau", "Wirtschaft & Finanzen", 3500, "ausbildung", ["bank", "bwl"], "sparkasse", 18],
  ["buchhaltung", "Buchhalter", "Buchhalterin", "Wirtschaft & Finanzen", 3400, "ausbildung", ["bwl", "bank"], "jobcenter", 18],
  // Medien & Kreatives
  ["journalist", "Journalist", "Journalistin", "Medien & Kreatives", 4000, "bachelor", ["journalismus", "politik"], "presse", 21, { lv: ["Volontariat", "Redakteur/in", "Ressortredakteur/in", "Ressortleitung", "Chefredaktion"] }],
  ["fotograf", "Fotograf", "Fotografin", "Medien & Kreatives", 2900, "realschule", ["kunst", "journalismus"], "presse", 18],
  ["grafik", "Grafikdesigner", "Grafikdesignerin", "Medien & Kreatives", 3400, "bachelor", ["kunst", "informatik"], "presse", 20],
  ["influencer", "Influencer", "Influencerin", "Medien & Kreatives", 2800, "keine", null, "presse", 16, { followers: 2500, lv: ["Newcomer", "Content Creator", "Influencer/in", "Star", "Medienmarke"] }],
  // Politik (über Partei und Wahl, nutzt die bestehende Laufbahn)
  ["lokalpolitik", "Lokalpolitiker", "Lokalpolitikerin", "Politik", 4100, "realschule", null, "rathaus", 18, { politik: 4, lv: ["Ratsmitglied", "Stadtrat/-rätin", "Fraktionsvorsitz", "Bürgermeister/in", "Bürgermeister/in"] }],
  ["abgeordnet", "Bundestagsabgeordneter", "Bundestagsabgeordnete", "Politik", 11800, "realschule", null, "bundestag", 18, { politik: 6 }],
  ["minister", "Minister", "Ministerin", "Politik", 17900, "realschule", null, "ministerien", 25, { politik: 7 }],
  ["kanzler", "Bundeskanzler", "Bundeskanzlerin", "Politik", 24000, "realschule", null, "bundestag", 30, { politik: 8 }],
  ["praesident", "Präsident", "Präsidentin", "Politik", 29500, "realschule", null, "praesidialamt", 40, { politik: 9 }],
];
export const JOBS = RAW.map(([id, tm, tw, cat, base, minEdu, faecher, place, minAge, x = {}]) => ({ id, tm, tw, cat, base, minEdu, faecher, place, minAge, lv: x.lv || LV, license: x.license || null, followers: x.followers || 0, politik: x.politik || null }));
export const JOB = Object.fromEntries(JOBS.map((j) => [j.id, j]));
// ---------------------------------------------------------------------
// Arbeitszeiten: [Beginn, Feierabend, Arbeitstage (0 = So … 6 = Sa)]
// Der Spieltag beginnt um 7 Uhr zu Hause – frühester Arbeitsbeginn ist 8 Uhr.
// Pause: ab 6 Stunden 30 Minuten, ab 9 Stunden 45 Minuten (Arbeitszeitgesetz).
// ---------------------------------------------------------------------
const MO_FR = [1, 2, 3, 4, 5];
const DI_SA = [2, 3, 4, 5, 6];
const MI_SO = [3, 4, 5, 6, 0];
const ZEIT_CAT = {
  Gesundheit: [8, 16.5, MO_FR],
  "Bildung & Soziales": [8, 16.5, MO_FR],
  "Recht & Verwaltung": [8, 16.5, MO_FR],
  Sicherheit: [8, 16, MO_FR],
  "Technik & IT": [9, 17.5, MO_FR],
  Handwerk: [8, 16.5, MO_FR],
  "Gastronomie & Handel": [8, 16.5, DI_SA],
  "Wirtschaft & Finanzen": [8.5, 17, MO_FR],
  "Medien & Kreatives": [10, 18.5, MO_FR],
  Politik: [8, 18, MO_FR],
};
const ZEIT_ID = {
  arzt: [8, 17.5, MO_FR],
  pflege: [8, 16.5, [1, 2, 4, 5, 6]],
  lehrer: [8, 14.5, MO_FR],
  professor: [9, 17, MO_FR],
  anwalt: [9, 18, MO_FR],
  richter: [8.5, 16.5, MO_FR],
  feuerwehr: [8, 20, [1, 3, 5]],
  polizei: [8, 16, MI_SO],
  koch: [15, 23.5, MI_SO],
  kellner: [16, 24, MI_SO],
  baecker: [8, 14, [1, 2, 3, 4, 5, 6]],
  kasse: [13, 21, DI_SA],
  lager: [8, 16.5, MO_FR],
  lkw: [8, 17.5, MO_FR],
  bus: [8, 16, [1, 2, 3, 4, 6]],
  taxi: [16, 24, MI_SO],
  friseur: [9, 18, DI_SA],
  influencer: [11, 17, MO_FR],
  fotograf: [10, 18.5, [2, 3, 4, 5, 6]],
};
const TAGE = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
export const fmtHour = (h) => `${Math.floor(h % 24)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
const pauseOf = (len) => (len > 9 ? 0.75 : len > 6 ? 0.5 : 0);
export function jobZeit(j) {
  if (!j) return null;
  const [von, bis, tage] = ZEIT_ID[j.id] || ZEIT_CAT[j.cat] || [8, 16.5, MO_FR];
  const len = bis - von;
  const netto = len - pauseOf(len);
  return { von, bis, tage, len, pause: pauseOf(len), proWoche: Math.round(netto * tage.length * 2) / 2 };
}
// „Mo–Fr“, „Di–Sa“, „Mi–So“ oder einzelne Tage („Mo, Mi, Fr“)
export function tageText(tage) {
  const order = [1, 2, 3, 4, 5, 6, 0];
  const idx = tage.map((t) => order.indexOf(t)).sort((a, b) => a - b);
  const run = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return run && idx.length > 2 ? `${TAGE[order[idx[0]]]}–${TAGE[order[idx[idx.length - 1]]]}` : idx.map((i) => TAGE[order[i]]).join(", ");
}
export function zeitText(j, short = false) {
  const z = jobZeit(j);
  if (!z) return "";
  const s = `${tageText(z.tage)} ${fmtHour(z.von)}–${fmtHour(z.bis)} Uhr`;
  return short ? s : `${s} · ${String(z.proWoche).replace(".", ",")} Std./Woche`;
}
// Heute Arbeitstag im eigenen Beruf?
export const isWorkday = (j, day) => !!j && jobZeit(j).tage.includes(weekday(day));
// Darf man jetzt zur Arbeit? Frühestens 1 Stunde vor Beginn, spätestens 2 Stunden nach Beginn
export function workWindow(j, day, hours) {
  const z = jobZeit(j);
  if (!z.tage.includes(weekday(day))) return { ok: false, why: `Heute frei (Arbeitstage: ${tageText(z.tage)})` };
  if (hours < z.von - 1) return { ok: false, why: `Arbeitsbeginn ${fmtHour(z.von)} Uhr – komm ab ${fmtHour(z.von - 1)} Uhr` };
  if (hours > z.von + 2) return { ok: false, why: `Zu spät: Arbeitsbeginn war ${fmtHour(z.von)} Uhr` };
  return { ok: true, late: Math.max(0, Math.round((hours - z.von) * 60)), z };
}

export const JOB_CATS = [...new Set(JOBS.map((j) => j.cat))];
// Gehaltsfaktor je Stufe (Fachkraft = 1)
export const LEVEL_PAY = [0.42, 0.78, 1, 1.38, 1.9];
// Tage auf einer Stufe, bevor eine Beförderung möglich ist
export const LEVEL_DAYS = [12, 18, 26, 34];

export const jobTitle = (j, gender, level = 2) => {
  const t = gender === "w" ? j.tw : j.tm;
  if (level === 2 || !j.lv) return t;
  const l = j.lv[level];
  // Einstiegsstufe ohne eigenen Titel: Beruf nennen („Kellner (Azubi/Praktikum)“ statt nur „Azubi / Praktikum“, T1-23)
  if (l === LV[0]) return `${t} (Azubi/Praktikum)`;
  return l.includes("/") || l.length > 22 ? l : `${l} · ${t}`;
};
// Spiel-Mindestlohn: kein Beruf und keine Stufe zahlt weniger (Bericht 1.8.8, T1-11).
// Monat = 13/3 Wochen. Untere Stufen bekommen den Mindestlohn plus einen kleinen Stufen-Aufschlag,
// damit jede Beförderung trotzdem mehr Geld bringt.
export const SPIEL_MINDESTLOHN = 13.9;
const MIN_STUFE = [1, 1.05, 1.1, 1.15, 1.2];
export const mindestBrutto = (j, level = 0) => Math.ceil(SPIEL_MINDESTLOHN * jobZeit(j).proWoche * (13 / 3) * MIN_STUFE[level]);
export const jobBrutto = (j, level) => Math.max(Math.round(j.base * LEVEL_PAY[level]), mindestBrutto(j, level));

// Voraussetzungen prüfen: true oder Grund als Text
export function jobReq(j, p) {
  if ((p.alter ?? 30) < j.minAge) return `Ab ${j.minAge} Jahren`;
  const lvl = p.edu?.level || "keine";
  if (eduN(lvl) < eduN(j.minEdu) && !(j.minEdu === "ausbildung" && p.edu?.lernt?.art === "ausbildung")) return `Abschluss nötig: ${EDU[j.minEdu].name}`;
  if (j.faecher && eduN(j.minEdu) >= 5 && !j.faecher.includes(p.edu?.fach)) return `Fach nötig: ${j.faecher.map((f) => FAECHER[f]).join(" oder ")}`;
  if (j.license && !p.licenses?.[j.license]) return `Führerschein Klasse ${j.license} nötig`;
  if (j.followers && (p.followers || 0) < j.followers) return `Mindestens ${j.followers.toLocaleString("de-DE")} Follower auf Klipp`;
  if (j.politik) return "Über Partei und Wahl (Karriere-App)";
  return true;
}
// Für die Vorschau im Charakter-Editor: Berufe, die man sofort annehmen kann
export function unlockedJobs(p) {
  return JOBS.filter((j) => !j.politik && jobReq(j, { followers: 0, licenses: { B: (p.alter ?? 0) >= 20 }, ...p }) === true).sort((a, b) => b.base - a.base);
}
// Einstiegsstufe: mit passendem Abschluss Junior, mit Berufserfahrung (Alter) Fachkraft
export function startLevel(j, p) {
  const fit = j.faecher ? j.faecher.includes(p.edu?.fach) : true;
  if (eduN(j.minEdu) >= 5 && fit) return (p.alter ?? 20) >= 30 ? 2 : 1;
  return eduN(p.edu?.level) >= 4 ? 1 : 0;
}

// Kollegen und Vorgesetzte (sichtbar am Arbeitsplatz, ansprechbar)
const NAMES_W = ["Anna", "Julia", "Sandra", "Melanie", "Petra", "Laura", "Elif", "Katharina", "Svenja", "Nina"];
const NAMES_M = ["Thomas", "Michael", "Stefan", "Daniel", "Markus", "Kevin", "Emre", "Florian", "Sebastian", "Lukas"];
export function makeTeam(j) {
  const mk = (boss) => {
    const gender = Math.random() < 0.5 ? "w" : "m";
    return {
      id: "k" + Math.random().toString(36).slice(2, 7),
      vorname: pick(gender === "w" ? NAMES_W : NAMES_M), nachname: pick(D.LAST), gender, alter: boss ? rint(42, 61) : rint(22, 55),
      boss, rel: boss ? rint(-5, 10) : rint(-10, 20), mood: pick(["freundlich", "ehrgeizig", "entspannt", "launisch", "hilfsbereit"]),
      rolle: boss ? j.lv[Math.min(4, 3)] : pick(["Kollege/Kollegin", "Teamkollege/-kollegin", "Schichtpartner/in"]),
    };
  };
  return [mk(true), mk(false), mk(false), mk(false)];
}
export function newJob(j, p, day) {
  return { id: j.id, level: startLevel(j, p), since: day, days: 0, levelDays: 0, perf: 55, missed: 0, lastWork: day, team: makeTeam(j), raise: 0 };
}
export const currentJob = (p) => (p.job ? JOB[p.job.id] : null);
export const jobSalary = (p) => {
  const j = currentJob(p);
  return j ? Math.round(jobBrutto(j, p.job.level) * (1 + (p.job.raise || 0) / 100)) : 0;
};
export const jobLabel = (p) => {
  const j = currentJob(p);
  return j ? jobTitle(j, p.gender, p.job.level) : null;
};
// Beförderung möglich?
export function promoStatus(p) {
  const j = currentJob(p);
  if (!j || p.job.level >= 4) return { ok: false, why: "Höchste Stufe erreicht" };
  const need = LEVEL_DAYS[p.job.level];
  if (p.job.levelDays < need) return { ok: false, why: `${p.job.levelDays}/${need} Arbeitstage auf dieser Stufe` };
  if (p.job.perf < 62) return { ok: false, why: `Leistung ${Math.round(p.job.perf)}/62` };
  if (p.job.level >= 2 && eduN(p.edu?.level) < Math.min(7, eduN(j.minEdu) + (p.job.level >= 3 ? 1 : 0)) && eduN(j.minEdu) >= 4) return { ok: false, why: "Weiterbildung nötig (höherer Abschluss)" };
  return { ok: true };
}
export const clampRel = (v) => clamp(v, -100, 100);
