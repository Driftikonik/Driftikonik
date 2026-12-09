// =====================================================================
//  Schicht vor Ort: Arbeit ist kein Knopfdruck mehr. Wer eine Schicht
//  beginnt, erledigt im Gebäude echte Aufgaben – hinlaufen, anpacken,
//  Ware tragen. Die Uhr läuft weiter; wer vorher geht, bricht ab und
//  bekommt keinen Lohn. Das Tempo bestimmt die Leistungsprämie.
//  Spieleentwickler: Niyatim
// =====================================================================
import { useSyncExternalStore } from "react";
import { currentJob } from "../jobs.js";
import { klasseOf, klassenName, inSchool, inOberstufe, fachHeute, arbeitFach, themaFor, makeQuestions, formOf, FACH } from "../school.js";

// Aufgaben je Arbeitsort. pt = Punkt im Raum (Kasse, Theke …) oder at = [x, z] im Raum.
// carry: erst anpacken, dann zum Ziel (toPt / to) tragen. hold = Sekunden Arbeit.
const SHELVES = { a: [-5, -1.25], b: [-0.8, -1.25], c: [3.4, -1.25] };
const PLACES = {
  getraenke: {
    title: "Schicht im Getränkemarkt",
    tasks: [
      { label: "Leergut am Pfandautomaten einsammeln", pt: "pfand", hold: 1.6, carry: "Leergutkisten ins Lager bringen (hinten rechts)", to: [6.2, -4.6] },
      { label: "Wasserkästen ins Regal räumen", at: SHELVES.a, hold: 3 },
      { label: "Saftregal auffüllen", at: SHELVES.b, hold: 3 },
      { label: "Kunden an der Kasse abkassieren", at: [2.3, 3.2], hold: 4 },
      { label: "Palette mit Bierkästen holen", at: SHELVES.c, hold: 1.6, carry: "Palette im Lager abstellen", to: [6.2, -4.6] },
    ],
  },
  markt: {
    title: "Schicht im Discounter",
    tasks: [
      { label: "Obst und Gemüse im Frischeregal auffüllen", at: SHELVES.a, hold: 3 },
      { label: "Snacks und Getränke einräumen", at: SHELVES.b, hold: 3 },
      { label: "Kunden an der Kasse abkassieren", at: [2.3, 3.2], hold: 4 },
      { label: "Leere Kartons einsammeln", at: SHELVES.c, hold: 1.6, carry: "Kartons in die Presse bringen (hinten rechts)", to: [7.2, -4.8] },
      { label: "Tafel-Kisten vorbereiten", pt: "tafel", hold: 3 },
    ],
  },
  kneipe: {
    title: "Spätschicht im Goldenen Hirsch",
    tasks: [
      { label: "Bestellung am Stammtisch aufnehmen", pt: "stammtisch", hold: 2 },
      { label: "Bier an der Theke zapfen", pt: "theke", hold: 3, carry: "Bier zum Stammtisch bringen", toPt: "stammtisch" },
      { label: "Leere Gläser vom Tisch abräumen", at: [3, 1.4], hold: 1.6, carry: "Gläser zur Theke bringen", toPt: "theke" },
      { label: "Gläser spülen", pt: "theke", hold: 3 },
    ],
  },
  jobcenter: {
    title: "Arbeitstag im Jobcenter",
    tasks: [
      { label: "Akten am Schreibtisch bearbeiten", pt: "schreibtisch", hold: 4 },
      { label: "Akte am Schreibtisch holen", pt: "schreibtisch", hold: 1.4, carry: "Akte zur Antragsannahme bringen", toPt: "schalter1" },
      { label: "Kunden an Schalter 2 beraten", pt: "schalter2", hold: 3 },
      { label: "Stellenaushang aktualisieren", pt: "aushang", hold: 2.5 },
      { label: "Wartenummern-Automat nachfüllen", pt: "nummer", hold: 2 },
    ],
  },
  rathaus: {
    title: "Arbeitstag im Rathaus",
    tasks: [
      { label: "Unterlagen im Büro des Stadtoberhaupts holen", pt: "buero", hold: 1.6, carry: "Unterlagen in den Ratssaal bringen", toPt: "rat" },
      { label: "Ratssaal für die Sitzung vorbereiten", pt: "rat", hold: 3 },
      { label: "Protokoll am Arbeitsplatz schreiben", pt: "praktikum", hold: 4 },
      { label: "Post im Büro abgeben", pt: "praktikum", hold: 1.4, carry: "Post ins Büro bringen", toPt: "buero" },
    ],
  },
  sparkasse: {
    title: "Arbeitstag in der Sparkasse",
    tasks: [
      { label: "Kunden am Service-Schalter beraten", pt: "service", hold: 3 },
      { label: "Geldkassette im Tresorraum holen", at: [0, -4.3], hold: 1.6, carry: "Geldautomat befüllen", toPt: "automat" },
      { label: "Kreditgespräch führen", pt: "kredit", hold: 4 },
      { label: "Kurse am Börsenterminal prüfen", pt: "boerse", hold: 2 },
    ],
  },
  arzt: {
    title: "Arbeitstag in der Praxis",
    tasks: [
      { label: "Patientin an der Anmeldung aufnehmen", pt: "anmeldung", hold: 3 },
      { label: "Patientenakte holen", pt: "anmeldung", hold: 1.4, carry: "Akte ins Behandlungszimmer bringen", toPt: "therapie" },
      { label: "Untersuchung durchführen", pt: "therapie", hold: 4 },
      { label: "Wartezimmer aufräumen", at: [-2.8, 2.2], hold: 2 },
    ],
  },
};
// Unterricht (Schule & VHS, Raum 16 × 12 m): Plätze an den Tischen, Tafel vorn, Kursleitung.
// sit: an diesem Platz sitzt die Figur (Blickrichtung ry) statt anzupacken.
const SEAT = (row, col) => [-4 + col * 4, -0.2 + row * 2.2];
const LESSON = (exam) => ({
  kind: "unterricht",
  title: exam ? "Prüfung in der Schule" : "Unterricht",
  tasks: exam
    ? [
        { label: "Am Prüfungsplatz setzen", at: SEAT(1, 1), hold: 1.5, sit: true, ry: Math.PI },
        { label: "Aufgaben lösen – ruhig sitzen bleiben", at: SEAT(1, 1), hold: 7, sit: true, ry: Math.PI },
        { label: "Prüfungsbogen holen", at: SEAT(1, 1), hold: 1, carry: "Prüfung bei der Lehrkraft abgeben", to: [2.6, -4.4] },
      ]
    : [
        { label: "An deinen Platz setzen", at: SEAT(0, 0), hold: 1.5, sit: true, ry: Math.PI },
        { label: "Zuhören und mitschreiben", at: SEAT(0, 0), hold: 5, sit: true, ry: Math.PI },
        { label: "An der Tafel eine Aufgabe vorrechnen", at: [-0.8, -4.9], hold: 3.5, ry: Math.PI },
        { label: "Arbeitsblatt am Platz holen", at: SEAT(0, 0), hold: 1, carry: "Arbeitsblatt bei der Lehrkraft abgeben", to: [2.6, -4.4] },
      ],
});
// Arztbesuch: Anmeldung, Wartezimmer, Behandlung
const DOCTOR = {
  kind: "termin",
  title: "Arzttermin",
  tasks: [
    { label: "An der Anmeldung melden und Karte vorzeigen", pt: "anmeldung", hold: 2.5 },
    { label: "Im Wartezimmer Platz nehmen", at: [-2.8, 3], hold: 4, sit: true, ry: Math.PI },
    { label: "Ins Behandlungszimmer zur Untersuchung", pt: "therapie", hold: 4 },
  ],
};
// Behördengang im Jobcenter: Nummer ziehen, warten bis zum Aufruf, an den richtigen Schalter
const OFFICE_DESK = { jc_termin: ["zimmer", "Zimmer 1.08"], bg_nachreichen: ["schalter1", "Schalter 1"], jc_wba_nachreichen: ["schalter1", "Schalter 1"], jc_vm: ["schalter1", "Schalter 1"], jc_wba: ["schalter2", "Schalter 2"], jc_widerspruch: ["schalter2", "Schalter 2"], jc_rundfunk: ["schalter2", "Schalter 2"] };
function officePlan(g, id) {
  const [pt, name] = OFFICE_DESK[id];
  const nr = 100 + ((g.day * 7 + 11 + id.length * 13) % 80);
  return {
    id,
    place: "jobcenter",
    kind: "termin",
    title: id === "jc_termin" ? "Termin im Jobcenter" : "Behördengang im Jobcenter",
    tasks: [
      { label: "Wartenummer am Automaten ziehen", pt: "nummer", hold: 1.2, doneMsg: `Deine Nummer: ${nr}. Bitte im Wartebereich Platz nehmen.` },
      { label: `Im Wartebereich sitzen, bis Nummer ${nr} aufgerufen wird`, at: [-6.6, 2.6], hold: 6, sit: true, ry: Math.PI, doneMsg: `„Die Nummer ${nr} bitte zu ${name}.“` },
      { label: `Zu ${name} gehen und das Anliegen vortragen`, pt, hold: 3.5 },
    ],
  };
}
// ---------------- Schule: echte Aufgaben im Heft, an der Tafel und in der Klassenarbeit ----------------
// quiz: an diesem Platz öffnet sich das Aufgabenblatt; die Aufgabe ist erledigt, sobald es abgegeben ist.
const PULT = [2.6, -4.4];
const TAFEL = [-0.8, -4.9];
export const schoolAge = (p) => inSchool(p) || inOberstufe(p);
function schoolPlan(g, id) {
  const p = g.player;
  const k = klasseOf(p);
  const kn = klassenName(k);
  const seat = SEAT(0, 0);
  const sitAt = (label, hold, extra = {}) => ({ label, at: seat, hold, sit: true, ry: Math.PI, ...extra });
  if (id === "kita_tag") {
    const qs = makeQuestions("kita", 0, 3);
    return {
      id, place: "vhs", kind: "unterricht", title: "Kita-Tag in den „Kesselkindern“",
      tasks: [
        { label: "Im Morgenkreis Platz nehmen", at: SEAT(1, 1), hold: 1.2, sit: true, ry: Math.PI },
        { label: "Lieder singen und Wetter besprechen", at: SEAT(1, 1), hold: 3, sit: true, ry: Math.PI },
        { label: "Zählen im Morgenkreis", at: SEAT(1, 1), hold: 0.3, sit: true, ry: Math.PI, quiz: { title: "Zählen im Morgenkreis", sub: "Kita „Kesselkinder“", look: "kita", fach: "kita", klasse: 0, art: "kita", grade: false, questions: qs, doneText: "Die Erzieherin lobt dich: „Toll gezählt!“" } },
        { label: "Basteln am Maltisch", at: [6.2, 3.8], hold: 3.5 },
      ],
    };
  }
  if (id === "schultag") {
    const fach = fachHeute(g.day, k, formOf(p));
    const F = FACH[fach];
    const qs = makeQuestions(fach, k, 5);
    const rechnen = fach === "mathe";
    return {
      id, place: "vhs", kind: "unterricht", title: `${F.name} · ${kn}`, schule: { fach, klasse: k },
      tasks: [
        sitAt("An deinen Platz setzen", 1.2),
        sitAt(`Zuhören: ${themaFor(fach, k)}`, 4, { doneMsg: rechnen ? "„Schlagt bitte eure Hefte auf – vier Aufgaben, dann rechnet jemand an der Tafel.“" : "„Holt eure Hefte raus – vier Aufgaben, eine besprechen wir an der Tafel.“" }),
        sitAt("Aufgaben im Heft lösen", 0.3, { quiz: { title: `Heft · ${F.name}`, sub: `${kn} · ${themaFor(fach, k)}`, look: "heft", fach, klasse: k, art: "muendlich", grade: false, questions: qs.slice(0, 4) } }),
        { label: rechnen ? "An der Tafel eine Aufgabe vorrechnen" : "An der Tafel eine Frage beantworten", at: TAFEL, hold: 0.3, ry: Math.PI, quiz: { title: rechnen ? "Vorrechnen an der Tafel" : "An der Tafel", sub: `${F.name} · die ganze Klasse schaut zu`, look: "tafel", fach, klasse: k, art: "muendlich", grade: false, questions: qs.slice(4, 5) } },
        { label: "Heft am Platz holen", at: seat, hold: 0.8, carry: "Heft bei der Lehrkraft abgeben", to: PULT },
      ],
    };
  }
  if (id === "klassenarbeit") {
    const fach = arbeitFach(g.day, k, formOf(p));
    const F = FACH[fach];
    const n = k <= 2 ? 5 : 6;
    const nr = 1 + ((p.schule?.arbeiten || 0) % 4);
    return {
      id, place: "vhs", kind: "unterricht", title: `${k === 4 ? "Abschlussarbeit" : `${nr}. Klassenarbeit`} · ${F.name}`, schule: { fach, klasse: k },
      tasks: [
        sitAt("Am Prüfungsplatz setzen – Handy aus, Stifte raus", 1.2, { doneMsg: "„Ihr habt 45 Minuten. Viel Erfolg!“" }),
        sitAt(`Klassenarbeit in ${F.name} schreiben`, 0.3, { quiz: { title: `${k === 4 ? "Abschlussarbeit der Grundschule" : `${nr}. Klassenarbeit`} · ${F.name}`, sub: `${kn} · ${n} Aufgaben · ohne Hilfsmittel`, look: "arbeit", fach, klasse: k, art: "arbeit", questions: makeQuestions(fach, k, n) } }),
        { label: "Arbeit vom Tisch nehmen", at: seat, hold: 0.8, carry: "Arbeit bei der Lehrkraft abgeben", to: PULT },
      ],
    };
  }
  if (id === "abschlusspruefung") {
    const abi = k >= 11;
    const kk = abi ? 13 : 10;
    const qs = [...makeQuestions("mathe", kk, 4), ...makeQuestions("deutsch", kk, 3), ...makeQuestions("englisch", kk, 2)];
    const name = abi ? "Abiturprüfung" : "Prüfung zur Mittleren Reife";
    return {
      id, place: "vhs", kind: "unterricht", title: name, schule: { fach: "mathe", klasse: k },
      tasks: [
        sitAt("Am Prüfungsplatz setzen – Ausweis auf den Tisch", 1.2, { doneMsg: "„Die Prüfung beginnt jetzt. Mathematik, Deutsch, Englisch.“" }),
        sitAt(`${name} schreiben`, 0.3, { quiz: { title: name, sub: "Mathematik · Deutsch · Englisch · 9 Aufgaben", look: "pruefung", fach: "mathe", klasse: kk, art: "pruefung", mixed: true, questions: qs, doneText: "Bestanden ist, wer mindestens die Note 4 erreicht." } }),
        { label: "Prüfungsbogen nehmen", at: seat, hold: 0.8, carry: "Prüfungsbogen bei der Aufsicht abgeben", to: PULT },
      ],
    };
  }
  return null;
}
// Hausaufgaben zu Hause: drei Aufgaben zum Fach von heute (ohne Laufweg);
// lernen = Übungsblatt für die nächste Klassenarbeit (vier Aufgaben, ohne Note)
export function homeworkSpec(g, lernen = false) {
  const p = g?.player;
  if (!p || !schoolAge(p)) return null;
  const k = klasseOf(p);
  if (lernen) {
    const f = arbeitFach(g.day, k, formOf(p));
    return { title: `Lernen · ${FACH[f].name}`, sub: `${klassenName(k)} · Übungsblatt für die nächste Klassenarbeit`, look: "haus", fach: f, klasse: k, art: "haus", grade: false, questions: makeQuestions(f, k, 4), doneText: "Gut geübt – in der nächsten Arbeit bist du ruhiger." };
  }
  const fach = fachHeute(g.day, k, formOf(p));
  return { title: `Hausaufgaben · ${FACH[fach].name}`, sub: `${klassenName(k)} · am Schreibtisch zu Hause`, look: "haus", fach, klasse: k, art: "haus", questions: makeQuestions(fach, k, 3), doneText: "Morgen kontrolliert die Lehrkraft die Hausaufgaben." };
}
const LESSON_IDS = new Set(["kurs_besuchen", "schultag", "kita_tag", "ausbildung_tag", "studium_tag", "klassenarbeit", "abschlusspruefung"]);

// Welche Aktion an welchem Ort als Schicht läuft (Beruf: Arbeitsort des Jobs)
const ACTION_PLACE = { schicht: "getraenke", extraschicht: "getraenke", mj_kellnern: "kneipe", sb_beratung: "jobcenter", sb_ueberstunden: "jobcenter" };
// Orte ohne eigene Liste, aber mit Innenraum: Aufgaben an den Plätzen des Raums
const GENERIC = new Set(["vhs", "presse", "ministerien", "praesidialamt", "bundestag", "partei", "kiosk"]);

// Tagesabhängig 4 Aufgaben (Reihenfolge wechselt, damit nicht jeder Tag gleich ist)
function pickTasks(list, seed, n = 4) {
  const a = list.slice();
  let s = seed * 9301 + 49297;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(n, a.length));
}

// Plan für eine Arbeitsaktion – oder null (dann läuft die Aktion wie bisher)
export function shiftPlan(g, id, arg) {
  if (!g) return null;
  if (LESSON_IDS.has(id)) {
    const sp = ["schultag", "klassenarbeit", "abschlusspruefung"].includes(id) && schoolAge(g.player) ? schoolPlan(g, id) : id === "kita_tag" ? schoolPlan(g, id) : null;
    if (sp) return sp;
    const L = LESSON(id === "klassenarbeit" || id === "abschlusspruefung");
    return { id, place: "vhs", ...L, title: id === "kurs_besuchen" ? "Kurstermin an der VHS" : id === "kita_tag" ? "Kita-Tag" : L.title, tasks: L.tasks.map((t) => ({ ...t })) };
  }
  if (OFFICE_DESK[id]) return officePlan(g, id);
  if ((id === "akt" && arg === "arzt") || id === "arztcheck") return { id, place: "arzt", ...DOCTOR, tasks: DOCTOR.tasks.map((t) => ({ ...t })) };
  let place = ACTION_PLACE[id];
  if (id === "job_arbeiten") place = currentJob(g.player)?.place;
  if (!place) return null;
  const P = PLACES[place];
  if (!P && !GENERIC.has(place)) return null;
  const tasks = P ? pickTasks(P.tasks, g.day + id.length) : [];
  return { id, place, kind: "arbeit", title: P?.title || "Arbeitstag", tasks, generic: !P };
}

// ---------------- Zustand (für HUD und Welt) ----------------
let state = null;
let resolveFn = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());
export const shiftStore = {
  get: () => state,
  sub(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
  // Schicht beginnen; das Versprechen liefert { score } oder null (abgebrochen)
  start(plan) {
    if (state) return Promise.resolve(null);
    state = { ...plan, i: 0, n: plan.tasks.length || 4, prog: 0, carrying: false, label: plan.tasks[0]?.label || "", t0: Date.now(), state: "go" };
    emit();
    return new Promise((r) => (resolveFn = r));
  },
  update(patch) {
    if (!state) return;
    state = { ...state, ...patch };
    emit();
  },
  finish(ok, extra) {
    if (!state) return;
    const s = state;
    state = null;
    emit();
    const r = resolveFn;
    resolveFn = null;
    if (!r) return;
    if (!ok) return r(null);
    // Tempo: pro Aufgabe ~9 s Laufweg + Arbeitszeit sind „Soll“; schneller = mehr Punkte
    const par = (s.tasks.reduce((a, t) => a + (t.hold || 2) + (t.carry ? 7 : 0) + (t.quiz ? t.quiz.questions.length * 12 : 0), 0) || 10) + s.n * 9;
    const sec = (Date.now() - s.t0) / 1000;
    r({ score: Math.round(Math.max(45, Math.min(100, 100 - Math.max(0, sec - par) * 1.5))), ...(extra || {}) });
  },
};
export const useShift = () => useSyncExternalStore(shiftStore.sub, shiftStore.get, shiftStore.get);
