// =====================================================================
//  Schule in Kesselbach: Klassen 1–13, Stundenplan, echte Aufgaben je
//  Klassenstufe (Mathe immer neu berechnet, dazu Fragen in Deutsch,
//  Englisch, Sachkunde, Biologie, Geschichte, Erdkunde, Physik, Chemie
//  und Politik), Noten 1–6, Zeugnis, Versetzung und Fehltage.
//  Spieleentwickler: Niyadim
// =====================================================================
import { weekday } from "./util.js";

export const FACH = {
  mathe: { name: "Mathematik", short: "Mathe", icon: "activity" },
  deutsch: { name: "Deutsch", short: "Deutsch", icon: "file" },
  sachkunde: { name: "Sachunterricht", short: "Sachkunde", icon: "globe" },
  englisch: { name: "Englisch", short: "Englisch", icon: "chat" },
  bio: { name: "Biologie", short: "Bio", icon: "heart" },
  geschichte: { name: "Geschichte", short: "Geschichte", icon: "award" },
  erdkunde: { name: "Erdkunde", short: "Erdkunde", icon: "globe" },
  physik: { name: "Physik", short: "Physik", icon: "zap" },
  chemie: { name: "Chemie", short: "Chemie", icon: "activity" },
  politik: { name: "Politik", short: "Politik", icon: "vote" },
  franz: { name: "Französisch", short: "Franz.", icon: "chat" },
};
// Weiterführende Schulen nach der Grundschule (Wahl nach dem Zeugnis der 4. Klasse)
export const FORM = {
  gymnasium: { name: "Gymnasium", schule: "Gymnasium Kesselbach", desc: "Abitur nach Jahrgang 13 · ab Klasse 6 Französisch · mehr Lernstoff" },
  realschule: { name: "Realschule", schule: "Realschule am Markt", desc: "Mittlere Reife nach Klasse 10 · Oberstufe nur mit Ø bis 3,0" },
  gesamtschule: { name: "Gesamtschule", schule: "Gesamtschule Kesselbach", desc: "Alle Abschlüsse an einer Schule · Oberstufe nach der Mittleren Reife" },
};
// Empfehlung der Grundschule nach dem Durchschnitt der 4. Klasse
export const empfehlung = (schnitt) => (schnitt <= 2.3 ? "gymnasium" : schnitt <= 3 ? "realschule" : "gesamtschule");
export const NOTE_WORT = ["", "sehr gut", "gut", "befriedigend", "ausreichend", "mangelhaft", "ungenügend"];

// ---------------- Klasse und Fächer ----------------
// Bildungsstufe ohne Import aus life.js (sonst Kreis-Import)
const EDU_N = { keine: 0, grundschule: 1, hauptschule: 2, realschule: 3, abitur: 4, ausbildung: 5, bachelor: 6, master: 7, promotion: 8 };
const eduLvl = (p) => EDU_N[p?.edu?.level] ?? 0;
// Klasse 1 mit 6 Jahren; wer sitzen bleibt, ist eine Klasse „hinter“ dem Alter.
// Ohne Schulakte (ältere Spielstände, Biografie-Start) aus Alter und Abschluss geschätzt.
export function klasseOf(p) {
  if (p?.schule?.klasse) return p.schule.klasse;
  const a = p?.alter ?? 6;
  if (eduLvl(p) >= 3) return Math.max(11, Math.min(13, a - 5));
  return Math.max(1, Math.min(10, a - 5));
}
// Schulpflicht: Klasse 1–10 (bis zur Mittleren Reife bzw. höchstens bis 18)
export function inSchool(p) {
  const a = p?.alter ?? 30;
  return a >= 6 && a < 19 && klasseOf(p) <= 10 && !p?.schule?.abgang;
}
// Gymnasiale Oberstufe (Klasse 11–13) nach der Mittleren Reife, solange keine Ausbildung läuft
export function inOberstufe(p) {
  const a = p?.alter ?? 30;
  return a >= 15 && a < 21 && eduLvl(p) === 3 && klasseOf(p) >= 11 && !p?.edu?.lernt && !p?.schule?.abgang;
}
// Schulform ab Klasse 5 (ältere Spielstände ohne Wahl: Gesamtschule)
export const formOf = (p) => (klasseOf(p) <= 4 ? null : p?.schule?.form || "gesamtschule");
export const schulName = (k, form) => (k <= 4 ? "Grundschule am Kesselsee" : k <= 10 ? (FORM[form] || FORM.gesamtschule).schule : form === "gymnasium" ? "Gymnasium Kesselbach · Oberstufe" : "Gymnasiale Oberstufe Kesselbach");
export const schuleVon = (p) => schulName(klasseOf(p), formOf(p));
export const klassenName = (k) => (k >= 11 ? `Jahrgang ${k}` : `Klasse ${k}${"abc"[(k * 7) % 3]}`);
export function faecherFor(k, form) {
  if (k <= 2) return ["mathe", "deutsch", "sachkunde"];
  if (k <= 4) return ["mathe", "deutsch", "sachkunde", "englisch"];
  // Am Gymnasium ab Klasse 6 die zweite Fremdsprache
  const fr = form === "gymnasium" && k >= 6 ? ["franz"] : [];
  if (k <= 6) return ["mathe", "deutsch", "englisch", ...fr, "bio", "erdkunde", "geschichte"];
  if (k <= 7) return ["mathe", "deutsch", "englisch", ...fr, "bio", "erdkunde", "geschichte", "physik"];
  return ["mathe", "deutsch", "englisch", ...fr, "bio", "geschichte", "erdkunde", "physik", "chemie", "politik"];
}
// Stundenplan: Mo Mathe, Di Deutsch, Mi–Fr wechseln die übrigen Fächer (Do in jeder 2. Woche wieder Mathe)
export function fachHeute(day, k, form) {
  const wd = weekday(day); // 0 = So … 6 = Sa
  const list = faecherFor(k, form);
  if (wd === 1) return "mathe";
  if (wd === 2) return "deutsch";
  const rest = list.filter((f) => f !== "mathe" && f !== "deutsch");
  const week = Math.floor(day / 7);
  if (wd === 4 && week % 2) return "mathe";
  return rest[(week * 3 + Math.max(0, wd - 3)) % rest.length] || "mathe";
}
// Stundenplan der Woche (für die Übersicht im Handy)
export function stundenplan(day, k, form) {
  const wd = weekday(day);
  const monday = day - ((wd + 6) % 7);
  return ["Mo", "Di", "Mi", "Do", "Fr"].map((n, i) => ({ tag: n, day: monday + i, fach: fachHeute(monday + i, k, form) }));
}
// Klassenarbeiten wechseln zwischen den Hauptfächern (ab Klasse 3 auch Englisch)
export function arbeitFach(day, k, form) {
  const list = k >= 3 ? ["mathe", "deutsch", "englisch", "mathe", "deutsch", faecherFor(k, form)[3] || "sachkunde"] : ["mathe", "deutsch", "mathe", "sachkunde"];
  return list[Math.floor(day / 3) % list.length];
}
// Was die Lehrkraft heute erklärt (Anzeige im Unterricht)
export function themaFor(fach, k) {
  const T = {
    mathe: k <= 1 ? "Plus und Minus bis 20" : k <= 2 ? "Rechnen bis 100, Einmaleins mit 2, 5 und 10" : k <= 3 ? "Das kleine Einmaleins" : k <= 4 ? "Schriftliches Rechnen, Geld und Längen" : k <= 5 ? "Punkt vor Strich, Flächen, Brüche" : k <= 6 ? "Dezimalzahlen, Prozente, Brüche addieren" : k <= 7 ? "Negative Zahlen, Gleichungen, Dreisatz" : k <= 8 ? "Terme, Gleichungen, Volumen, Zinsen" : k <= 9 ? "Satz des Pythagoras, Wurzeln, Potenzen" : k <= 10 ? "Lineare Funktionen, Wahrscheinlichkeit" : "Ableitungen, Integrale, Logarithmus",
    deutsch: k <= 2 ? "Artikel, Mehrzahl, Rechtschreibung" : k <= 4 ? "Wortarten und Zeitformen" : k <= 7 ? "Satzglieder, Kommas, das/dass" : "Stilmittel, Erörterung, indirekte Rede",
    englisch: k <= 5 ? "Vocabulary: colours, animals, family" : k <= 7 ? "Simple Past and Simple Present" : "If-clauses and Present Perfect",
    sachkunde: "Natur, Jahreszeiten und Verkehr", bio: "Zellen, Organe und Ökosysteme", geschichte: "Von den Römern bis zur Wiedervereinigung",
    erdkunde: "Kontinente, Klima und Deutschland", physik: "Kraft, Strom und Energie", chemie: "Elemente, Atome und Reaktionen", politik: "Demokratie und Grundgesetz",
    franz: k <= 6 ? "Bonjour! Begrüßen, Zahlen, erste Vokabeln" : k <= 8 ? "avoir, être und das Passé composé" : "Passé composé mit être, Pluralformen",
  };
  return T[fach] || "Wiederholung";
}

// ---------------- Noten ----------------
// Notenschlüssel wie in einer Klassenarbeit (Anteil richtiger Antworten);
// mild: für den Unterricht (mündliche Mitarbeit), dort gibt es keine 6
export function noteFor(correct, total, mild = false) {
  const q = total ? correct / total : 0;
  if (mild) return q >= 0.99 ? 1 : q >= 0.74 ? 2 : q >= 0.49 ? 3 : q >= 0.24 ? 4 : 5;
  return q >= 0.92 ? 1 : q >= 0.81 ? 2 : q >= 0.67 ? 3 : q >= 0.5 ? 4 : q >= 0.3 ? 5 : 6;
}
export function ensureSchule(p) {
  p.schule ||= { klasse: klasseOf(p), noten: {}, fehltage: 0, zeugnisse: [] };
  p.schule.noten ||= {};
  p.schule.zeugnisse ||= [];
  return p.schule;
}
// art: muendlich (Unterricht), haus (Hausaufgabe), arbeit (Klassenarbeit/Prüfung)
export function recordGrade(p, fach, note, art) {
  const S = ensureSchule(p);
  (S.noten[fach] ||= []).push({ n: note, art });
  if (S.noten[fach].length > 30) S.noten[fach].shift();
  return S;
}
const WEIGHT = { muendlich: 1, haus: 0.5, arbeit: 2 };
export function fachSchnitt(list) {
  if (!list?.length) return null;
  let s = 0, w = 0;
  for (const x of list) {
    s += x.n * (WEIGHT[x.art] || 1);
    w += WEIGHT[x.art] || 1;
  }
  return s / w;
}
// Zeugnis am Ende des Schuljahres (beim Geburtstag)
export function makeZeugnis(p) {
  const S = ensureSchule(p);
  const k = S.klasse;
  const form = k >= 5 ? S.form || "gesamtschule" : null;
  const faecher = faecherFor(k, form);
  const known = faecher.map((f) => fachSchnitt(S.noten[f])).filter((x) => x != null);
  // Fächer ohne Note: Mischung aus dem bisherigen Schnitt und dem allgemeinen Wissen (Bildung)
  const b = p.bildung || 0;
  const wissen = b >= 75 ? 2 : b >= 50 ? 2.6 : b >= 30 ? 3.2 : 3.8;
  const base = known.length ? (known.reduce((a, x) => a + x, 0) / known.length + wissen) / 2 : wissen;
  const noten = {};
  for (const f of faecher) {
    const s = fachSchnitt(S.noten[f]);
    noten[f] = Math.max(1, Math.min(6, Math.round(s ?? base)));
  }
  const vals = Object.values(noten);
  const schnitt = Math.round((vals.reduce((a, x) => a + x, 0) / vals.length) * 10) / 10;
  const fuenf = vals.filter((n) => n === 5).length, sechs = vals.filter((n) => n === 6).length;
  // In Klasse 1 und 2 wird immer versetzt; sonst: keine 6 und höchstens eine 5
  const versetzt = k <= 2 || (sechs === 0 && fuenf <= 1);
  const fehl = S.fehltage || 0;
  const verhalten = fehl >= 8 ? 4 : fehl >= 4 ? 3 : fehl >= 1 ? 2 : schnitt <= 2.5 ? 1 : 2;
  return { klasse: k, klassenName: klassenName(k), schule: schulName(k, form), form, alter: p.alter, noten, schnitt, versetzt, fehltage: fehl, entschuldigt: S.entschuldigt || 0, verhalten, abschluss: null };
}
// Zwischenstand (für den „blauen Brief“): Fächer, die gerade auf 5 oder 6 stehen
export function gefaehrdeteFaecher(p) {
  const S = ensureSchule(p);
  return Object.entries(S.noten)
    .map(([f, l]) => [f, Math.round(fachSchnitt(l) ?? 0)])
    .filter(([, n]) => n >= 5);
}
export function versetzungGefaehrdet(p) {
  const S = ensureSchule(p);
  if (S.klasse <= 2) return false;
  const g = gefaehrdeteFaecher(p);
  return g.some(([, n]) => n >= 6) || g.length >= 2;
}
// Schuljahr abschließen: Zeugnis, Versetzung oder Wiederholung, neues Notenheft
export function closeSchoolYear(p) {
  const S = ensureSchule(p);
  const z = makeZeugnis(p);
  const lvl = eduLvl(p);
  if (z.klasse === 10 && lvl >= 3) {
    z.versetzt = true;
    z.abschluss = "realschule";
  }
  // Wer eine Klasse schon wiederholt, wird beim zweiten Mal „auf Probe“ versetzt
  if (!z.versetzt && S.wiederholt === z.klasse) {
    z.versetzt = true;
    z.probe = true;
  }
  if (z.versetzt && z.klasse === 4) {
    z.abschluss = "grundschule";
    // Schulempfehlung; gewählt wird im Zeugnis (ohne Wahl gilt die Empfehlung)
    z.empfehlung = empfehlung(z.schnitt);
    z.wahl = true;
    S.form = z.empfehlung;
  }
  if (z.versetzt && z.klasse === 9) z.abschluss = "hauptschule";
  if (z.klasse >= 13 && lvl >= 4) z.abschluss = "abitur";
  if (z.versetzt) {
    if (z.klasse >= 13 || (z.klasse === 10 && lvl < 3)) S.abgang = true;
    else S.klasse = z.klasse + 1;
  } else S.wiederholt = z.klasse;
  if (z.klasse === 10 && lvl >= 3) {
    // Realschule: in die Oberstufe nur mit Qualifikation (Durchschnitt bis 3,0)
    if (z.form === "realschule" && z.schnitt > 3) {
      S.abgang = true;
      S.klasse = 10;
      z.ohneQuali = true;
    } else S.klasse = 11;
  }
  if (lvl >= 4) S.abgang = true;
  S.zeugnisse.unshift(z);
  if (S.zeugnisse.length > 14) S.zeugnisse.length = 14;
  S.noten = {};
  S.fehltage = 0;
  S.entschuldigt = 0;
  S.briefe = 0;
  S.blauerBrief = false;
  return z;
}

// ---------------- Aufgaben ----------------
let rand = Math.random;
const R = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pickR = (arr) => arr[Math.floor(rand() * arr.length)];
const shuffle = (a) => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
const de = (v) => String(Math.round(v * 100) / 100).replace(".", ",");
// Zahlenaufgabe
const num = (q, answer, solution, unit = "") => ({ type: "num", q, answer, solution: solution || `${q.replace(/ = \?$|\?$/, "")} = ${de(answer)}${unit ? " " + unit : ""}`, unit });
// Auswahlaufgabe (richtige Antwort + falsche)
const mc = (q, right, wrong, solution) => ({ type: "mc", q, answer: right, options: shuffle([right, ...[...new Set(wrong.map(String))].filter((w) => w !== right).slice(0, 3)]), solution: solution || `Richtig: ${right}` });
// eindeutige falsche Zahlen nahe der richtigen
const near = (v, n = 3, step = 1) => {
  const out = new Set();
  let k = 1;
  while (out.size < n && k < 40) {
    const c = v + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step * (1 + (k > 4 ? 1 : 0));
    if (c !== v && c >= 0) out.add(c);
    k++;
  }
  return [...out].map(String);
};

const DINGE = [["🍎", "Äpfel"], ["🐟", "Fische"], ["⭐", "Sterne"], ["🎈", "Luftballons"], ["🐞", "Marienkäfer"], ["🚗", "Autos"]];
function mathe(k) {
  const g = [];
  if (k <= 0) {
    // Kita: zählen und vergleichen
    g.push(() => { const [e, n] = pickR(DINGE), c = R(1, 6); return num(`Wie viele ${n} siehst du? ${e.repeat(c)}`, c, `Gezählt: ${c} ${n}`); });
    g.push(() => { const [e, n] = pickR(DINGE), a = R(1, 3), b = R(1, 3); return num(`${e.repeat(a)} und ${e.repeat(b)} – wie viele ${n} sind das zusammen?`, a + b, `${a} und ${b} sind ${a + b}`); });
    g.push(() => { const a = R(1, 5), b = R(1, 5); if (a === b) return mc("Welche Zahl kommt nach 3?", "4", ["2", "5", "3"]); return mc(`Was ist mehr: ${a} oder ${b}?`, String(Math.max(a, b)), [String(Math.min(a, b))], `${Math.max(a, b)} ist mehr als ${Math.min(a, b)}`); });
    g.push(() => mc("Welche Farbe hat eine Banane?", "Gelb", ["Blau", "Rot", "Lila"]));
  } else if (k === 1) {
    g.push(() => { const a = R(1, 6), b = R(1, 10 - a); return num(`${a} + ${b} = ?`, a + b); });
    g.push(() => { const a = R(3, 10), b = R(1, a); return num(`${a} − ${b} = ?`, a - b); });
    g.push(() => { const a = R(5, 12), b = R(2, 20 - a); return num(`${a} + ${b} = ?`, a + b); });
    g.push(() => { const a = R(2, 9); return num(`Lisa hat ${a} Äpfel und bekommt noch 2 dazu. Wie viele hat sie jetzt?`, a + 2, `${a} + 2 = ${a + 2}`); });
    g.push(() => { const a = R(1, 9); return num(`Das Doppelte von ${a} = ?`, a * 2, `${a} + ${a} = ${a * 2}`); });
  } else if (k === 2) {
    g.push(() => { const a = R(11, 70), b = R(3, 29); return num(`${a} + ${b} = ?`, a + b); });
    g.push(() => { const a = R(30, 99), b = R(4, 28); return num(`${a} − ${b} = ?`, a - b); });
    g.push(() => { const a = pickR([2, 5, 10]), b = R(1, 10); return num(`${a} · ${b} = ?`, a * b); });
    g.push(() => { const t = R(2, 9) * 10; return num(`Wie viele Cent sind ${t} Cent und 50 Cent zusammen?`, t + 50, `${t} + 50 = ${t + 50} Cent`); });
    g.push(() => { const a = R(10, 45); return num(`Das Doppelte von ${a} = ?`, a * 2); });
  } else if (k === 3) {
    g.push(() => { const a = R(2, 10), b = R(2, 10); return num(`${a} · ${b} = ?`, a * b); });
    g.push(() => { const b = R(2, 10), c = R(2, 10); return num(`${b * c} : ${b} = ?`, c); });
    g.push(() => { const a = R(120, 600), b = R(110, 390); return num(`${a} + ${b} = ?`, a + b); });
    g.push(() => { const a = R(400, 999), b = R(110, 390); return num(`${a} − ${b} = ?`, a - b); });
    g.push(() => { const h = R(2, 5); return num(`Wie viele Minuten haben ${h} Stunden?`, h * 60, `${h} · 60 = ${h * 60} Minuten`); });
  } else if (k === 4) {
    g.push(() => { const a = R(12, 98), b = R(3, 9); return num(`${a} · ${b} = ?`, a * b); });
    g.push(() => { const b = R(3, 9), c = R(12, 99); return num(`${b * c} : ${b} = ?`, c); });
    g.push(() => { const a = R(1200, 5800), b = R(1100, 3900); return num(`${a} + ${b} = ?`, a + b); });
    g.push(() => { const n = R(2, 6), p = pickR([1.2, 1.5, 0.8, 2.5]); return num(`Ein Heft kostet ${de(p)} €. Was kosten ${n} Hefte? (in €)`, Math.round(n * p * 100) / 100, `${n} · ${de(p)} € = ${de(n * p)} €`, "€"); });
    g.push(() => { const m = R(2, 9); return num(`Wie viele Zentimeter sind ${m} Meter?`, m * 100, `${m} m = ${m * 100} cm`); });
  } else if (k === 5) {
    g.push(() => { const a = R(2, 20), b = R(2, 9), c = R(2, 9); return num(`${a} + ${b} · ${c} = ?`, a + b * c, `Punkt vor Strich: ${b} · ${c} = ${b * c}, dann ${a} + ${b * c} = ${a + b * c}`); });
    g.push(() => { const a = R(3, 12), b = R(2, 9); return num(`Ein Rechteck ist ${a} cm lang und ${b} cm breit. Wie groß ist die Fläche in cm²?`, a * b, `A = a · b = ${a} · ${b} = ${a * b} cm²`, "cm²"); });
    g.push(() => { const d = pickR([2, 3, 4, 5]), x = R(2, 12) * d; return num(`Wie viel ist 1/${d} von ${x}?`, x / d, `${x} : ${d} = ${x / d}`); });
    g.push(() => { const a = R(2, 12), b = R(2, 9); return num(`Umfang eines Rechtecks mit ${a} cm und ${b} cm (in cm)?`, 2 * (a + b), `U = 2 · (${a} + ${b}) = ${2 * (a + b)} cm`, "cm"); });
    g.push(() => { const kg = R(2, 9); return num(`Wie viele Gramm sind ${kg} kg?`, kg * 1000, `${kg} kg = ${kg * 1000} g`); });
  } else if (k === 6) {
    g.push(() => { const a = R(1, 9) + pickR([0.5, 0.25, 0.75]), b = R(1, 5) + pickR([0.5, 0.25]); return num(`${de(a)} + ${de(b)} = ?`, a + b); });
    g.push(() => { const p = pickR([10, 25, 50]), x = R(2, 20) * 20; return num(`${p} % von ${x} = ?`, (x * p) / 100, `${x} · ${p} / 100 = ${(x * p) / 100}`); });
    g.push(() => { const d = R(5, 9), a = R(1, d - 3), b = R(1, d - a - 1); return mc(`${a}/${d} + ${b}/${d} = ?`, `${a + b}/${d}`, [`${a + b}/${2 * d}`, `${a * b}/${d}`, `${a + b + 1}/${d}`], `Gleichnamige Brüche: Zähler addieren, Nenner bleibt → ${a + b}/${d}`); });
    g.push(() => { const a = R(2, 9), b = R(2, 9); return num(`Kleinstes gemeinsames Vielfaches von ${a} und ${b}?`, lcm(a, b)); });
    g.push(() => { const a = R(11, 49) / 10, b = R(2, 5); return num(`${de(a)} · ${b} = ?`, Math.round(a * b * 100) / 100); });
  } else if (k === 7) {
    g.push(() => { const p = pickR([5, 15, 20, 30, 75]), x = R(2, 20) * 20; return num(`${p} % von ${x} = ?`, (x * p) / 100, `${x} · ${p} / 100 = ${de((x * p) / 100)}`); });
    g.push(() => { const a = -R(2, 15), b = R(2, 20); return num(`(${a}) + ${b} = ?`, a + b); });
    g.push(() => { const a = -R(2, 9), b = R(2, 9); return num(`(${a}) · ${b} = ?`, a * b, `Minus mal Plus ergibt Minus: ${a * b}`); });
    g.push(() => { const x = R(2, 30), a = R(3, 25); return num(`x + ${a} = ${x + a}. Wie groß ist x?`, x, `x = ${x + a} − ${a} = ${x}`); });
    g.push(() => { const n = R(2, 5), p = n * pickR([0.4, 0.5, 0.6]), m = R(6, 10); return num(`${n} Brötchen kosten ${de(p)} €. Was kosten ${m} Brötchen? (Dreisatz, in €)`, Math.round((p / n) * m * 100) / 100, `1 Brötchen: ${de(p / n)} € → ${m} Brötchen: ${de((p / n) * m)} €`, "€"); });
  } else if (k === 8) {
    g.push(() => { const a = R(2, 7), x = R(2, 12), b = R(1, 15); return num(`${a}x + ${b} = ${a * x + b}. x = ?`, x, `${a}x = ${a * x} → x = ${x}`); });
    g.push(() => { const a = R(2, 9), b = R(2, 9); return mc(`Vereinfache: ${a}x + ${b}x`, `${a + b}x`, [`${a * b}x`, `${a + b}x²`, `${a}x²`], `${a}x + ${b}x = ${a + b}x`); });
    g.push(() => { const a = R(2, 9), b = R(2, 9), c = R(2, 9); return num(`Volumen eines Quaders ${a} cm × ${b} cm × ${c} cm (in cm³)?`, a * b * c, `V = ${a} · ${b} · ${c} = ${a * b * c} cm³`, "cm³"); });
    g.push(() => { const k0 = R(2, 10) * 100, z = pickR([2, 3, 4, 5]); return num(`${k0} € werden ein Jahr lang zu ${z} % verzinst. Wie viele Euro Zinsen gibt es?`, (k0 * z) / 100, `${k0} · ${z} / 100 = ${(k0 * z) / 100} €`, "€"); });
    g.push(() => { const g1 = R(4, 16), h = R(2, 10) * 2; return num(`Dreieck: Grundseite ${g1} cm, Höhe ${h} cm. Fläche in cm²?`, (g1 * h) / 2, `A = g · h / 2 = ${(g1 * h) / 2} cm²`, "cm²"); });
  } else if (k === 9) {
    g.push(() => { const [a, b, c] = pickR([[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15]]); return num(`Rechtwinkliges Dreieck: Katheten ${a} cm und ${b} cm. Wie lang ist die Hypotenuse?`, c, `c² = ${a}² + ${b}² = ${c * c} → c = ${c} cm`, "cm"); });
    g.push(() => { const r = R(4, 15); return num(`√${r * r} = ?`, r); });
    g.push(() => mc("(a + b)² = ?", "a² + 2ab + b²", ["a² + b²", "2a + 2b", "a² + ab + b²"], "1. binomische Formel: (a + b)² = a² + 2ab + b²"));
    g.push(() => { const n = R(3, 10); return num(`2 hoch ${n} = ?`, 2 ** n); });
    g.push(() => { const x = R(2, 9), y = R(1, x - 1); return num(`x + y = ${x + y} und x − y = ${x - y}. Wie groß ist x?`, x, `Addieren: 2x = ${2 * x} → x = ${x}`); });
  } else if (k === 10) {
    g.push(() => { const m = R(2, 6), b = R(-5, 9), x = R(1, 6); return num(`f(x) = ${m}x ${b < 0 ? "− " + -b : "+ " + b}. Wie groß ist f(${x})?`, m * x + b, `f(${x}) = ${m} · ${x} ${b < 0 ? "− " + -b : "+ " + b} = ${m * x + b}`); });
    g.push(() => { const x1 = R(0, 4), m = R(1, 5), y1 = R(0, 6), dx = R(1, 4); return num(`Gerade durch (${x1}|${y1}) und (${x1 + dx}|${y1 + m * dx}). Steigung m = ?`, m, `m = (${m * dx}) / (${dx}) = ${m}`); });
    g.push(() => { const r = R(3, 12); return num(`x² = ${r * r}. Positive Lösung x = ?`, r); });
    g.push(() => mc("Wie groß ist die Wahrscheinlichkeit, mit einem Würfel eine gerade Zahl zu würfeln?", "50 %", ["33 %", "16,7 %", "66 %"], "3 von 6 Zahlen sind gerade → 3/6 = 50 %"));
    g.push(() => mc("sin(30°) = ?", "0,5", ["1", "0,87", "0,3"], "sin(30°) = 1/2 = 0,5"));
  } else {
    g.push(() => { const n = R(2, 6); return mc(`f(x) = x${sup(n)}. Ableitung f'(x) = ?`, `${n}x${n - 1 > 1 ? sup(n - 1) : ""}`, [`x${sup(n - 1)}`, `${n}x${sup(n)}`, `${n - 1}x${sup(n)}`], `Potenzregel: f'(x) = ${n}x${n - 1 > 1 ? sup(n - 1) : ""}`); });
    g.push(() => { const e = R(2, 5); return num(`log₁₀(${10 ** e}) = ?`, e); });
    g.push(() => { const [a, b, c] = pickR([[3, 4, 5], [6, 8, 10], [5, 12, 13]]); return num(`Länge des Vektors (${a} | ${b})?`, c, `√(${a}² + ${b}²) = ${c}`); });
    g.push(() => mc("Integral von 2x dx = ?", "x² + C", ["2x² + C", "x + C", "2 + C"], "Stammfunktion von 2x ist x² + C"));
    g.push(() => { const a = R(2, 9); return num(`e^0 · ${a} = ?`, a, `e^0 = 1 → ${a}`); });
  }
  return pickR(g)();
}
const sup = (n) => String(n).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a * b) / gcd(a, b);

// --- Deutsch ---
const ARTIKEL = [["Hund", "der"], ["Katze", "die"], ["Haus", "das"], ["Baum", "der"], ["Blume", "die"], ["Auto", "das"], ["Tisch", "der"], ["Schule", "die"], ["Buch", "das"], ["Mond", "der"], ["Sonne", "die"], ["Fahrrad", "das"], ["Apfel", "der"], ["Tür", "die"], ["Fenster", "das"]];
const PLURAL = [["der Hund", "die Hunde"], ["das Kind", "die Kinder"], ["die Maus", "die Mäuse"], ["der Baum", "die Bäume"], ["das Buch", "die Bücher"], ["die Stadt", "die Städte"], ["der Apfel", "die Äpfel"], ["das Haus", "die Häuser"]];
const SCHREIB = [["Fahrrad", ["Farrad", "Fahrad", "Fahrrat"]], ["Straße", ["Strase", "Strasse", "Strahse"]], ["Fenster", ["Venster", "Fennster", "Fennsta"]], ["Rhythmus", ["Rytmus", "Rhytmus", "Rythmus"]], ["Vater", ["Fater", "Vatter", "Vahter"]], ["Schiff", ["Schif", "Shiff", "Schieff"]], ["Ziel", ["Zil", "Ziehl", "Zihl"]], ["Mädchen", ["Medchen", "Mädschen", "Mätchen"]], ["Paket", ["Packet", "Pakett", "Pahket"]], ["Maschine", ["Maschiene", "Mashine", "Machine"]]];
const WORTART = [["Hund", "Nomen"], ["laufen", "Verb"], ["schnell", "Adjektiv"], ["Tisch", "Nomen"], ["singen", "Verb"], ["groß", "Adjektiv"], ["schreiben", "Verb"], ["bunt", "Adjektiv"], ["Freundin", "Nomen"], ["leise", "Adjektiv"]];
const PRAET = [["gehen", "ging"], ["laufen", "lief"], ["schreiben", "schrieb"], ["essen", "aß"], ["sehen", "sah"], ["fahren", "fuhr"], ["singen", "sang"], ["trinken", "trank"], ["nehmen", "nahm"], ["kommen", "kam"]];
const DASS = [["Ich hoffe, ___ du morgen kommst.", "dass"], ["Das Buch, ___ auf dem Tisch liegt, gehört mir.", "das"], ["Er sagt, ___ es regnet.", "dass"], ["___ Haus ist sehr alt.", "Das"], ["Weißt du, ___ wir heute frei haben?", "dass"], ["Das Kind, ___ dort spielt, ist mein Bruder.", "das"]];
const STIL = [["„Er hat ein Herz aus Stein.“", "Metapher", ["Alliteration", "Personifikation", "Vergleich"]], ["„Milch macht müde Männer munter.“", "Alliteration", ["Metapher", "Hyperbel", "Anapher"]], ["„Die Sonne lacht.“", "Personifikation", ["Vergleich", "Alliteration", "Ironie"]], ["„Stark wie ein Bär.“", "Vergleich", ["Metapher", "Personifikation", "Hyperbel"]], ["„Ich habe dir das schon tausendmal gesagt!“", "Hyperbel", ["Ironie", "Vergleich", "Alliteration"]]];
function deutsch(k) {
  const g = [];
  if (k <= 2) {
    g.push(() => { const [w, a] = pickR(ARTIKEL); return mc(`Welcher Artikel passt? ___ ${w}`, a, ["der", "die", "das"].filter((x) => x !== a), `${a} ${w}`); });
    g.push(() => { const [w, f] = pickR(SCHREIB.slice(0, 6)); return mc("Welches Wort ist richtig geschrieben?", w, f); });
    g.push(() => { const [s, p] = pickR(PLURAL); return mc(`Mehrzahl von „${s}“?`, p, PLURAL.filter((x) => x[1] !== p).map((x) => x[1]).slice(0, 3)); });
    g.push(() => mc("Welches Wort schreibt man groß?", "Hund", ["laufen", "schnell", "und"], "Nomen (Namenwörter) schreibt man groß: der Hund"));
  } else if (k <= 4) {
    g.push(() => { const [w, t] = pickR(WORTART); return mc(`Welche Wortart ist „${w}“?`, t, ["Nomen", "Verb", "Adjektiv"].filter((x) => x !== t).concat("Artikel")); });
    g.push(() => { const [i, p] = pickR(PRAET); return mc(`Präteritum (Vergangenheit) von „${i}“: ich ___`, p, PRAET.filter((x) => x[1] !== p).map((x) => x[1]).slice(0, 3), `${i} → ich ${p}`); });
    g.push(() => { const [w, f] = pickR(SCHREIB); return mc("Welches Wort ist richtig geschrieben?", w, f); });
    g.push(() => mc("Welcher Satz ist eine Frage?", "Kommst du heute mit?", ["Ich komme heute mit.", "Komm heute mit!", "Er kommt heute mit."], "Fragesätze enden mit einem Fragezeichen."));
  } else if (k <= 7) {
    g.push(() => { const [s, a] = pickR(DASS); return mc(`Setze ein: ${s}`, a, a === "dass" ? ["das", "daß", "was"] : a === "Das" ? ["Dass", "Was", "Des"] : ["dass", "was", "der"], `„dass“ leitet einen Nebensatz ein; „das“ ist Artikel oder Relativpronomen (ersetzbar durch „welches“).`); });
    g.push(() => mc("Wo fehlt ein Komma? „Ich gehe nach Hause weil es regnet.“", "vor „weil“", ["nach „Ich“", "vor „Hause“", "es fehlt keins"], "Vor Nebensätzen mit „weil“ steht ein Komma."));
    g.push(() => mc("Was ist das Subjekt? „Der kleine Hund bellt laut.“", "Der kleine Hund", ["bellt", "laut", "kleine"], "Wer oder was bellt? → Der kleine Hund"));
    g.push(() => { const [w, f] = pickR(SCHREIB.slice(3)); return mc("Welches Wort ist richtig geschrieben?", w, f); });
    g.push(() => mc("Welche Zeitform ist „Ich habe gelesen“?", "Perfekt", ["Präteritum", "Plusquamperfekt", "Futur I"]));
  } else {
    g.push(() => { const [s, r, w] = pickR(STIL); return mc(`Welches Stilmittel? ${s}`, r, w); });
    g.push(() => mc("Konjunktiv I von „er ist“ (indirekte Rede)?", "er sei", ["er wäre", "er war", "er ist gewesen"], "Indirekte Rede: Er sagt, er sei krank."));
    g.push(() => mc("Welche Textsorte informiert sachlich über ein aktuelles Ereignis?", "Bericht", ["Erörterung", "Gedicht", "Kommentar"]));
    g.push(() => mc("Was gehört in die Einleitung einer Erörterung?", "Hinführung zum Thema", ["Ausführliche Argumente", "Persönliches Fazit", "Literaturliste"]));
    g.push(() => mc("Was ist ein Relativsatz? „Der Film, den wir sahen, war spannend.“", "den wir sahen", ["Der Film", "war spannend", "wir"]));
  }
  return pickR(g)();
}
// --- Englisch ---
const VOC1 = [["Hund", "dog"], ["Katze", "cat"], ["rot", "red"], ["Haus", "house"], ["Schule", "school"], ["Buch", "book"], ["Wasser", "water"], ["Apfel", "apple"], ["Mutter", "mother"], ["grün", "green"]];
const VOC2 = [["Freund", "friend"], ["Woche", "week"], ["Stadt", "city"], ["Wetter", "weather"], ["Frühstück", "breakfast"], ["Bahnhof", "station"], ["teuer", "expensive"], ["ehrlich", "honest"]];
function englisch(k) {
  const g = [];
  const vo = k <= 5 ? VOC1 : VOC1.concat(VOC2);
  g.push(() => { const [d, e] = pickR(vo); return mc(`Was heißt „${d}“ auf Englisch?`, e, shuffle(vo.filter((x) => x[1] !== e)).slice(0, 3).map((x) => x[1]), `${d} = ${e}`); });
  if (k >= 5) {
    g.push(() => mc("Simple Past von „go“?", "went", ["goed", "gone", "going"]));
    g.push(() => mc("He ___ football every Saturday.", "plays", ["play", "playing", "played"], "3. Person Singular im Simple Present: plays"));
    g.push(() => mc("Plural von „child“?", "children", ["childs", "childes", "child"]));
  }
  if (k >= 8) {
    g.push(() => mc("If it rains tomorrow, I ___ at home.", "will stay", ["would stay", "stayed", "stay"], "If-Satz Typ 1: will + Grundform"));
    g.push(() => mc("I ___ in Kesselbach since 2020.", "have lived", ["live", "lived", "am living"], "Present Perfect mit „since“"));
  }
  return pickR(g)();
}
// --- Französisch (Gymnasium ab Klasse 6) ---
const FR1 = [["Guten Tag", "bonjour"], ["danke", "merci"], ["ja", "oui"], ["nein", "non"], ["der Hund", "le chien"], ["die Katze", "le chat"], ["das Haus", "la maison"], ["die Schule", "l’école"], ["das Brot", "le pain"], ["rot", "rouge"], ["der Freund", "l’ami"], ["das Wasser", "l’eau"]];
const FR2 = [["die Stadt", "la ville"], ["der Bahnhof", "la gare"], ["das Wetter", "le temps"], ["die Woche", "la semaine"], ["teuer", "cher"], ["das Frühstück", "le petit-déjeuner"]];
function franz(k) {
  const g = [];
  const vo = k <= 7 ? FR1 : FR1.concat(FR2);
  g.push(() => { const [d, f] = pickR(vo); return mc(`Was heißt „${d}“ auf Französisch?`, f, shuffle(vo.filter((x) => x[1] !== f)).slice(0, 3).map((x) => x[1]), `${d} = ${f}`); });
  g.push(() => mc("Wie zählt man weiter? un, deux, ___", "trois", ["quatre", "cinq", "dix"], "un, deux, trois"));
  g.push(() => mc("Was heißt „ich bin“?", "je suis", ["j’ai", "tu es", "il est"]));
  g.push(() => mc("Bestimmter Artikel: ___ maison (das Haus)", "la", ["le", "les", "l’"], "la maison – maison ist weiblich"));
  if (k >= 7) {
    g.push(() => mc("Nous ___ un chien. (avoir)", "avons", ["avez", "ont", "as"], "nous avons"));
    g.push(() => mc("Passé composé: J’___ mangé une pomme.", "ai", ["suis", "as", "est"], "manger bildet das Passé composé mit avoir: j’ai mangé"));
    g.push(() => mc("Wie fragt man „Wie geht es dir?“", "Ça va ?", ["Où habites-tu ?", "Quel âge as-tu ?", "Tu t’appelles comment ?"]));
  }
  if (k >= 8) {
    g.push(() => mc("Je ___ allé au cinéma. (Passé composé mit être)", "suis", ["ai", "es", "sont"], "aller bildet das Passé composé mit être: je suis allé"));
    g.push(() => mc("Plural von „le cheval“?", "les chevaux", ["les chevals", "les chevauxs", "le chevaux"]));
  }
  return pickR(g)();
}
// --- Wissensfächer: [Frage, richtig, [falsch…]] ---
const BANK = {
  sachkunde: [
    ["Wie viele Jahreszeiten gibt es?", "4", ["3", "5", "12"]], ["Welcher Monat kommt nach März?", "April", ["Mai", "Februar", "Juni"]], ["Bei welcher Ampelfarbe darfst du über die Straße gehen?", "Grün", ["Rot", "Gelb", "Blau"]],
    ["Welches Tier ist ein Säugetier?", "Wal", ["Hai", "Huhn", "Frosch"]], ["Bei wie viel Grad gefriert Wasser?", "0 °C", ["10 °C", "100 °C", "−20 °C"]], ["Wie viele Beine hat eine Spinne?", "8", ["6", "4", "10"]],
    ["In welche Tonne gehört eine Bananenschale?", "Biotonne", ["Gelbe Tonne", "Papiertonne", "Glascontainer"]], ["Wo geht die Sonne auf?", "Im Osten", ["Im Westen", "Im Norden", "Im Süden"]], ["Was brauchen Pflanzen zum Wachsen?", "Licht und Wasser", ["Nur Erde", "Dunkelheit", "Salz"]],
    ["Wie viele Tage hat eine Woche?", "7", ["5", "6", "10"]], ["Welches Organ pumpt das Blut?", "Herz", ["Lunge", "Magen", "Leber"]], ["Was macht eine Raupe, bevor sie ein Schmetterling wird?", "Sie verpuppt sich", ["Sie legt Eier", "Sie schläft im Winter", "Sie häutet sich zum Vogel"]],
  ],
  bio: [
    ["Wo findet die Photosynthese statt?", "In den Chloroplasten", ["In den Wurzeln", "Im Zellkern", "In den Mitochondrien"]], ["Was ist die kleinste Einheit des Lebens?", "Die Zelle", ["Das Atom", "Das Organ", "Das Gewebe"]],
    ["Welche Wirbeltierklasse atmet mit Kiemen?", "Fische", ["Vögel", "Reptilien", "Säugetiere"]], ["Welches Gas nehmen wir beim Einatmen auf?", "Sauerstoff", ["Kohlenstoffdioxid", "Stickstoff", "Helium"]],
    ["Wo wird die Erbinformation gespeichert?", "In der DNA", ["Im Blutplasma", "In den Haaren", "Im Magen"]], ["Welche Blutgefäße führen das Blut vom Herzen weg?", "Arterien", ["Venen", "Kapillaren", "Nerven"]],
    ["Was produzieren Pflanzen bei der Photosynthese?", "Sauerstoff und Traubenzucker", ["Kohlenstoffdioxid", "Eiweiß und Fett", "Stickstoff"]], ["Wie viele Chromosomen hat eine menschliche Körperzelle?", "46", ["23", "48", "92"]],
    ["Was ist ein Produzent im Ökosystem?", "Eine grüne Pflanze", ["Ein Fuchs", "Ein Pilz", "Ein Regenwurm"]],
  ],
  geschichte: [
    ["Wer erfand um 1450 den Buchdruck mit beweglichen Lettern?", "Johannes Gutenberg", ["Martin Luther", "Karl der Große", "Isaac Newton"]], ["In welchem Jahr begann die Französische Revolution?", "1789", ["1492", "1848", "1914"]],
    ["Wann fiel die Berliner Mauer?", "1989", ["1961", "1990", "1975"]], ["Wann trat das Grundgesetz in Kraft?", "1949", ["1945", "1919", "1990"]],
    ["Welches Reich baute den Limes?", "Das Römische Reich", ["Die Wikinger", "Die Ägypter", "Die Griechen"]], ["Wann begann der Erste Weltkrieg?", "1914", ["1918", "1939", "1871"]],
    ["Wie heißt die Zeit zwischen Antike und Neuzeit?", "Mittelalter", ["Steinzeit", "Moderne", "Barock"]], ["Was begann im 18. Jahrhundert in England mit Dampfmaschinen?", "Die Industrialisierung", ["Die Reformation", "Die Renaissance", "Die Eiszeit"]],
    ["Wann wurde Deutschland wiedervereinigt?", "1990", ["1989", "1949", "2000"]],
  ],
  erdkunde: [
    ["Wie viele Kontinente gibt es?", "7", ["5", "6", "9"]], ["Welcher ist der größte Ozean?", "Pazifik", ["Atlantik", "Indischer Ozean", "Nordpolarmeer"]], ["Wie heißt der höchste Berg der Erde?", "Mount Everest", ["Zugspitze", "Mont Blanc", "Kilimandscharo"]],
    ["Hauptstadt von Frankreich?", "Paris", ["Lyon", "Marseille", "Nizza"]], ["Wie heißt die gedachte Linie, die die Erde in Nord- und Südhalbkugel teilt?", "Äquator", ["Nullmeridian", "Wendekreis", "Polarkreis"]],
    ["Wie viele Bundesländer hat Deutschland?", "16", ["12", "15", "20"]], ["Warum gibt es Jahreszeiten?", "Die Erdachse ist geneigt", ["Die Erde ist mal näher an der Sonne", "Der Mond verdeckt die Sonne", "Wegen der Gezeiten"]],
    ["In welcher Klimazone liegt Deutschland?", "Gemäßigte Zone", ["Tropen", "Polarzone", "Subtropen"]], ["Welcher Fluss fließt durch Köln?", "Rhein", ["Elbe", "Donau", "Main"]],
  ],
  physik: [
    ["In welcher Einheit misst man Kraft?", "Newton", ["Watt", "Joule", "Volt"]], ["Wie schnell ist Schall in Luft ungefähr?", "343 m/s", ["30 m/s", "3.000 m/s", "300.000 km/s"]],
    ["Was beschreibt das ohmsche Gesetz?", "U = R · I", ["E = m · c²", "F = m · a", "P = U · I"]], ["Welche Energieform hat ein gespannter Bogen?", "Spannenergie", ["Wärmeenergie", "Lichtenergie", "Kernenergie"]],
    ["Was passiert mit Metall beim Erwärmen?", "Es dehnt sich aus", ["Es zieht sich zusammen", "Es wird magnetisch", "Nichts"]], ["Welche Farbe hat Licht mit der größten Wellenlänge (sichtbar)?", "Rot", ["Blau", "Violett", "Grün"]],
  ],
  chemie: [
    ["Wofür steht H₂O?", "Wasser", ["Wasserstoffperoxid", "Sauerstoff", "Salzsäure"]], ["Welches Element hat das Symbol Fe?", "Eisen", ["Fluor", "Gold", "Phosphor"]],
    ["Welchen pH-Wert hat reines Wasser?", "7", ["0", "14", "3"]], ["Welche Teilchen sind im Atomkern?", "Protonen und Neutronen", ["Elektronen", "Nur Protonen", "Ionen"]],
    ["Was entsteht, wenn Kohlenstoff verbrennt?", "Kohlenstoffdioxid", ["Wasser", "Stickstoff", "Salz"]], ["Welches Gas ist ein Edelgas?", "Helium", ["Sauerstoff", "Wasserstoff", "Chlor"]],
    ["Welches Symbol hat Gold?", "Au", ["Go", "Gd", "Ag"]],
  ],
  politik: [
    ["In wie viele Gewalten ist der Staat geteilt?", "3", ["2", "4", "5"]], ["Ab welchem Alter darf man in Deutschland bei der Bundestagswahl wählen?", "18", ["16", "21", "14"]],
    ["Welche Gewalt beschließt die Gesetze?", "Legislative", ["Exekutive", "Judikative", "Presse"]], ["Was garantiert Artikel 1 des Grundgesetzes?", "Die Würde des Menschen", ["Das Wahlrecht", "Die Religionsfreiheit", "Das Recht auf Arbeit"]],
    ["Was bedeutet „Demokratie“?", "Herrschaft des Volkes", ["Herrschaft eines Einzelnen", "Herrschaft der Reichen", "Herrschaft des Militärs"]], ["Wer kontrolliert in der Demokratie die Regierung unter anderem?", "Parlament und Presse", ["Nur die Polizei", "Die Kirche", "Niemand"]],
  ],
};
function bank(f) {
  const [q, r, w] = pickR(BANK[f]);
  return mc(q, r, w);
}
// n Aufgaben für ein Fach und eine Klasse (ohne doppelte Fragen)
export function makeQuestions(fach, k, n = 4, rng = Math.random) {
  rand = rng;
  const make = fach === "kita" ? () => mathe(0) : fach === "mathe" ? () => mathe(k) : fach === "deutsch" ? () => deutsch(k) : fach === "englisch" ? () => englisch(k) : fach === "franz" ? () => franz(k) : BANK[fach] ? () => bank(fach) : () => mathe(k);
  const out = [], seen = new Set();
  for (let t = 0; out.length < n && t < n * 12; t++) {
    const q = make();
    if (seen.has(q.q)) continue;
    seen.add(q.q);
    out.push({ ...q, fach });
  }
  rand = Math.random;
  return out;
}
// Ohne Aufgabenblatt (ohne 3D-Welt, automatische Tests): Ergebnis nach Wissen simulieren
export function simulateQuiz(p, fach, k, n, art) {
  const hw = p.life?.done?.hausaufgaben || 0;
  const chance = Math.max(0.3, Math.min(0.96, 0.45 + (p.bildung || 0) / 160 + hw * 0.06));
  let c = 0;
  for (let i = 0; i < n; i++) if (Math.random() < chance) c++;
  return { correct: c, total: n, fach, klasse: k, art, byFach: { [fach]: [c, n] }, sim: true };
}
// Antwort prüfen (Zahlen mit Komma oder Punkt; kleine Rundungsfehler erlaubt)
export function checkAnswer(q, given) {
  if (q.type === "mc") return given === q.answer;
  const v = Number(String(given ?? "").trim().replace(/\s/g, "").replace("−", "-").replace(",", "."));
  return Number.isFinite(v) && Math.abs(v - q.answer) < 0.011;
}
