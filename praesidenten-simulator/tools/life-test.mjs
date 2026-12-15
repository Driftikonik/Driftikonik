// Headless-Test: Lebensspanne, Biografien, Alters-Missionen, 50 Berufe, Kollegen,
// Altersgrenzen. Aufruf: node tools/life-test.mjs
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as LF from "../src/life.js";
import * as J from "../src/jobs.js";
import { mainMission, dailyGoals as dailyGoalsOf } from "../src/missions.js";
import { isWeekend, plural } from "../src/util.js";
import * as RO from "../src/romance.js";
import * as T from "../src/dialogs.js";
import * as Y from "../src/dynasty.js";
import * as SH from "../src/shop.js";
import * as L from "../src/world/layout.js";
import * as FS from "../src/fahrschule.js";
import * as NE from "../src/needs.js";
import { actionHours } from "../src/time.js";
import * as SC from "../src/school.js";
import * as CH from "../src/world/characters.js";
import * as AG from "../src/agegate.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
// Werktag sicherstellen (Montag) und Tageszähler zurücksetzen
const workday = (g) => {
  while (isWeekend(g.day)) g.day++;
  g.today = {};
};
const nextDay = (g) => {
  g.day++;
  workday(g);
  g.player.energie = 100;
};

// --- Biografie-Text auswerten ---
{
  const b = LF.parseBio("Lea Koch, 29 Jahre alt, war auf der Hochschule, hat Psychologie-Abschluss");
  ok(b.vorname === "Lea" && b.nachname === "Koch", "Biografie: Name erkannt");
  ok(b.alter === 29, "Biografie: Alter 29 erkannt");
  ok(b.edu === "master" && b.fach === "psychologie", "Biografie: Psychologie-Hochschulabschluss erkannt");
  ok(LF.parseBio("Tom, 17 Jahre, Realschule").edu === "realschule", "Biografie: Realschule erkannt");
  ok(LF.parseBio("Mehmet, 34 Jahre, gelernter Kfz-Mechaniker").edu === "ausbildung", "Biografie: Ausbildung erkannt");
  ok(LF.BIOS.length >= 6 && LF.BIOS[0].alter === 0, "Biografie-Vorlagen inkl. Start bei 0 Jahren");
}

// --- Start mit Biografie: Alter, Abschluss, Berufe sofort freigeschaltet ---
{
  const g = E.newGame({ vorname: "Lea", nachname: "Koch", alter: 29, bgId: "beruf", diffId: "normal", gender: "w", edu: "master", fach: "psychologie" });
  const p = g.player;
  ok(p.alter === 29 && p.gender === "w", "Start mit 29 Jahren als Frau");
  ok(p.edu.level === "master" && p.edu.fach === "psychologie", "Start mit Psychologie-Master");
  ok(J.jobReq(J.JOB.psychologe, p) === true, "Beruf Psychologin sofort freigeschaltet");
  ok(J.jobReq(J.JOB.arzt, p) !== true, "Ärztin ohne Medizinstudium gesperrt");
  ok(J.unlockedJobs(p).some((j) => j.id === "psychologe"), "Vorschau: Psychologin unter den freigeschalteten Berufen");
}

// --- 50 Berufe mit 5 Stufen ---
{
  ok(J.JOBS.length === 50, `Genau 50 Berufe (${J.JOBS.length})`);
  ok(J.JOBS.every((j) => j.lv.length === 5), "Jeder Beruf hat 5 Karrierestufen");
  ok(J.JOBS.every((j) => J.jobBrutto(j, 4) > J.jobBrutto(j, 0)), "Gehalt steigt mit der Stufe");
  for (const id of ["psychologe", "arzt", "software", "polizei", "lehrer", "mechaniker", "koch", "bank", "journalist", "bau", "anwalt", "influencer", "lokalpolitik", "minister", "kanzler", "praesident"]) ok(!!J.JOB[id], "Beruf vorhanden: " + id);
}

// --- Bewerben, arbeiten, Beförderung, Kollegen ---
{
  const g = E.newGame({ vorname: "Tim", nachname: "Berger", alter: 27, bgId: "beruf", diffId: "normal", gender: "m", edu: "bachelor", fach: "informatik" });
  const p = g.player;
  workday(g);
  p.bildung = 90;
  let r;
  for (let i = 0; i < 20 && !p.job; i++) {
    p.cd = {};
    p.energie = 100;
    r = A.doAction(g, "job_bewerben", "software");
  }
  ok(p.job?.id === "software" && p.job.level >= 1, "Bewerbung als Softwareentwickler erfolgreich (Einstieg mindestens Junior)");
  ok(p.job.team.length === 4 && p.job.team[0].boss, "Team mit Chef/in und drei Kollegen");
  const lvl0 = p.job.level;
  for (let d = 0; d < 40; d++) {
    nextDay(g);
    g.clock = 9; // Arbeitsbeginn Softwareentwicklung: 9 Uhr
    A.doAction(g, "job_arbeiten");
  }
  ok(p.job.days >= 30, `Arbeitstage gezählt (${p.job.days})`);
  p.job.team[0].rel = 40;
  r = A.doAction(g, "job_befoerderung");
  ok(!r.error && p.job.level === lvl0 + 1, "Beförderung auf die nächste Stufe");
  const k = p.job.team[1];
  const rel0 = k.rel;
  workday(g);
  r = A.doAction(g, "kollege_reden", [k.id, "kaffee"]);
  ok(!r.error && k.rel > rel0, "Kollegen Kaffee ausgeben verbessert das Verhältnis");
  ok(r.say && r.say.text, "Kollege antwortet mit Sprachausgabe-Text");
  const k2 = p.job.team[2];
  const rel2 = k2.rel;
  r = A.doAction(g, "kollege_reden", [k2.id, "laestern"]);
  ok(!r.error && k2.rel < rel2, "Lästern macht Rivalen");
  const items = E.monthItems(g, p);
  ok(items.some((it) => /Gehalt/.test(it.label) && it.amount > 0), "Gehalt erscheint in der Monatsabrechnung");
  r = A.doAction(g, "job_kuendigen");
  ok(!r.error && !p.job, "Kündigen möglich");
}

// --- Arbeitszeiten je Beruf: Zeitfenster, Verspätung, Dauer bis Feierabend, Fehltage ---
{
  const { weekday } = await import("../src/util.js");
  const { isOpen } = await import("../src/time.js");
  const Z = J.JOBS.filter((j) => !j.politik).map((j) => [j, J.jobZeit(j)]);
  ok(Z.every(([, z]) => z.von >= 8 && z.bis > z.von + 4 && z.tage.length >= 3 && z.tage.length <= 6), "Jeder Beruf hat Arbeitstage und Arbeitszeiten (Beginn ab 8 Uhr)");
  ok(Z.every(([, z]) => z.proWoche >= 30 && z.proWoche <= 46), "Wochenarbeitszeit realistisch (30–46 Std.)");
  ok(J.zeitText(J.JOB.bank) === "Mo–Fr 8:30–17:00 Uhr · 40 Std./Woche", "Anzeige Arbeitszeit: " + J.zeitText(J.JOB.bank));
  ok(J.zeitText(J.JOB.kellner, true) === "Mi–So 16:00–0:00 Uhr", "Gastronomie arbeitet abends und am Wochenende: " + J.zeitText(J.JOB.kellner, true));
  const g = E.newGame({ vorname: "Mia", nachname: "Roth", alter: 26, bgId: "beruf", diffId: "normal", gender: "w", edu: "ausbildung", fach: "bank" });
  const p = g.player;
  p.rank = 0;
  p.bg.status = "none";
  ok(mainMission(g).steps.some((s) => s.id === "bg") && dailyGoalsOf(g).some((d) => d.id === "bg"), "Ohne Job: Mission und Tagesziel „Bürgergeld beantragen“");
  p.job = J.newJob(J.JOB.bank, p, g.day);
  ok(!mainMission(g).steps.some((s) => s.id === "bg") && !dailyGoalsOf(g).some((d) => d.id === "bg"), "Mit festem Job: kein „Bürgergeld beantragen“ mehr");
  while (weekday(g.day) !== 2) g.day++; // Dienstag
  g.today = {};
  p.energie = 100;
  g.clock = 7;
  let r = A.doAction(g, "job_arbeiten");
  ok(r.error && /Arbeitsbeginn 8:30/.test(r.error), "Zu früh: Arbeit erst ab 1 Stunde vor Beginn (" + r.error + ")");
  g.clock = 8.4;
  const perf0 = p.job.perf;
  r = A.doAction(g, "job_arbeiten");
  ok(!r.error && /bis 17:00 Uhr/.test(r.msg) && !/zu spät/.test(r.msg), "Pünktlich: Arbeitstag bis Feierabend");
  ok(p.job.perf > perf0, "Pünktliche Arbeit hebt die Leistung");
  ok(actionHours("job_arbeiten", null, 8.4, g) === 8.6 && actionHours("job_arbeiten", null, 7.6, g) === 9.4, "Arbeitstag dauert bis Feierabend (8,6 Std. ab 8:24 Uhr) statt 1 Stunde");
  g.day++;
  g.today = {};
  p.energie = 100;
  g.clock = 9.6;
  const perf1 = p.job.perf;
  const rel1 = p.job.team[0].rel;
  r = A.doAction(g, "job_arbeiten");
  ok(!r.error && /66 Minuten zu spät/.test(r.msg) && p.job.team[0].rel < rel1, "Verspätung wird bemerkt: " + (r.msg || r.error).slice(0, 60));
  ok(p.job.perf < perf1 + 6 - 2, "Verspätung kostet Leistung");
  g.day++;
  g.today = {};
  g.clock = 10.7;
  r = A.doAction(g, "job_arbeiten");
  ok(r.error && /Zu spät/.test(r.error), "Mehr als 2 Stunden zu spät: Arbeit verpasst (" + r.error + ")");
  while (weekday(g.day) !== 6) g.day++; // Samstag
  g.today = {};
  g.clock = 9;
  r = A.doAction(g, "job_arbeiten");
  ok(r.error && /Heute frei/.test(r.error), "Am Wochenende frei bei Mo–Fr-Beruf");
  // Kellnerin: Mi–So abends; Mitarbeiterzugang vor Öffnung der Gaststätte
  p.job = J.newJob(J.JOB.kellner, p, g.day);
  ok(isOpen(g, "kneipe", 15.5).open && isOpen(g, "kneipe", 15.5).staff, "Mitarbeiterzugang am eigenen Arbeitsort vor Öffnung");
  ok(!isOpen(g, "kneipe", 13).open, "Ohne Schicht bleibt die Gaststätte vor 16 Uhr zu");
  ok(J.isWorkday(J.JOB.kellner, g.day) && !J.isWorkday(J.JOB.kellner, g.day + 2), "Kellnerin arbeitet samstags, montags frei");
  ok(/Arbeit heute 16:00–0:00 Uhr im Gasthaus/.test(JSON.stringify(dailyGoalsOf(g))), "Tagesziel zeigt Arbeitszeit und Ort");
}

// --- Freie Wahl: Bürgergeld statt Job ---
{
  const g = E.newGame({ vorname: "Alex", nachname: "Weber", alter: 29, bgId: "strasse", diffId: "normal" });
  const L = LF.lifeStatus(g);
  ok(L.steps.some((s) => /Bürgergeld/.test(s.text)), "Lebensjahr-Mission: Arbeiten ODER Bürgergeld (frei wählbar)");
  // Bürgergeld-Weg erfüllt die Arbeits-Mission über Jobcenter-Pflichten
  g.player.bg.status = "bewilligt";
  LF.lifeMark(g, "jobcenter");
  ok(LF.lifeStatus(g).steps.find((s) => s.id === "life-karriere").done, "Bürgergeld + Jobcenter-Termin erfüllt die Arbeits-Mission");
}

// --- Start bei Geburt, Alters-Missionen, +1 Jahr ---
{
  const g = E.newGame({ vorname: "Mila", nachname: "Kaya", alter: 0, bgId: "kind", diffId: "normal", gender: "w" });
  const p = g.player;
  ok(p.alter === 0 && p.housing === "eltern", "Start bei 0 Jahren im Elternhaus");
  ok(!g.bills.some((b) => /Handy/.test(b.title)), "Baby bekommt keine Handyrechnung");
  ok(mainMission(g).life, "Kindheit: Hauptmission sind die Lebensjahr-Missionen");
  ok(LF.ageUp(g).error, "+1 Jahr gesperrt, solange Missionen offen sind");
  workday(g);
  ok(A.canDo(g, "bg_nachreichen") === "Ab 18 Jahren", "Jobcenter-Aktionen erst ab 18");
  ok(J.jobReq(J.JOB.software, p) === "Ab 20 Jahren", "Berufe mit Altersgrenze");
  // Missionen des 0. Lebensjahres erledigen
  for (let i = 0; i < 2; i++) {
    nextDay(g);
    ok(!A.doAction(g, "laufen_lernen").error, `Laufen üben (${i + 1})`);
  }
  ok(!A.doAction(g, "sprechen_lernen").error, "Erstes Wort");
  ok(LF.lifeStatus(g).canAge, "Alle Missionen erledigt → +1 Jahr möglich");
  const r = LF.ageUp(g);
  ok(!r.error && p.alter === 1, "Ein Jahr älter: 1 Jahr");
  ok(LF.lifeStatus(g).steps.every((s) => !s.done), "Neues Lebensjahr mit neuen Missionen");
  // Altersgrenzen der Aktionen
  ok(A.canDo(g, "schultag") === "Ab 6 Jahren", "Schule erst ab 6");
  ok(A.canDo(g, "laufen_lernen") !== "Nur bis 2 Jahre", "Laufen lernen mit 1 Jahr möglich");
}

// --- Schule, Prüfungen, Abschluss, Ausbildung/Studium ---
{
  const g = E.newGame({ vorname: "Jonas", nachname: "Klein", alter: 16, bgId: "kind", diffId: "normal", gender: "m", edu: "grundschule" });
  const p = g.player;
  workday(g);
  p.bildung = 95;
  let passed = false;
  for (let i = 0; i < 12 && !passed; i++) {
    nextDay(g);
    passed = !A.doAction(g, "abschlusspruefung").error && p.edu.level === "realschule";
  }
  ok(passed, "Mittlere Reife mit 16 bestanden");
  nextDay(g);
  ok(!A.doAction(g, "nebenjob").error && p.money > 0, "Schülerjob bringt Taschengeld");
  p.alter = 18;
  p.edu.level = "abitur";
  for (let i = 0; i < 30; i++) {
    nextDay(g);
    A.doAction(g, "studium_tag", "jura");
  }
  ok(p.edu.level === "bachelor" && p.edu.fach === "jura", "Studium Jura → Bachelor");
}


// --- Echte Schule: Aufgaben je Klasse, Noten, Zeugnis, Sitzenbleiben, Fehltage, Abschlüsse ---
{
  // Aufgaben: für jede Klasse und jedes Fach lösbar, Antworten werden richtig geprüft
  let bad = 0;
  for (let k = 1; k <= 13; k++) for (const f of SC.faecherFor(k)) for (const q of SC.makeQuestions(f, k, 4)) if (!SC.checkAnswer(q, q.type === "num" ? String(q.answer).replace(".", ",") : q.answer) || (q.type === "mc" && !q.options.includes(q.answer))) bad++;
  ok(bad === 0, "Aufgaben für Klasse 1–13 in allen Fächern sind lösbar und werden richtig geprüft");
  const k1 = SC.makeQuestions("mathe", 1, 20);
  ok(k1.every((q) => q.type === "num" && q.answer <= 20 && q.answer >= 0), "Klasse 1 rechnet im Zahlenraum bis 20");
  ok(SC.makeQuestions("mathe", 9, 30).some((q) => /Hypotenuse|√|binomische|hoch|x \+ y/.test(q.q + q.solution)), "Klasse 9: Pythagoras, Wurzeln, Potenzen");
  ok(SC.checkAnswer({ type: "num", answer: 2.5 }, "2,5") && SC.checkAnswer({ type: "num", answer: -6 }, "−6") && !SC.checkAnswer({ type: "num", answer: 4 }, "5"), "Zahlen mit Komma und Minus werden erkannt");
  ok(SC.noteFor(6, 6) === 1 && SC.noteFor(3, 6) === 4 && SC.noteFor(1, 6) === 6 && SC.noteFor(4, 5, true) === 2, "Notenschlüssel: alles richtig = 1, Hälfte = 4");

  // 7-jähriges Schulkind in Klasse 2
  const g = E.newGame({ vorname: "Ida", nachname: "Brandt", alter: 7, bgId: "kind", diffId: "normal", gender: "w" });
  const p = g.player;
  workday(g);
  ok(SC.inSchool(p) && SC.klasseOf(p) === 2, "7 Jahre = 2. Klasse, schulpflichtig");
  ok(LF.ageMissions(p).some((m) => m.act === "schultag" && /Klasse 2/.test(m.text)), "Missionen nennen die Klasse");
  // Unterricht mit Ergebnis aus dem Aufgabenblatt
  let r = A.doAction(g, "schultag", { schule: { correct: 5, total: 5, fach: "mathe", klasse: 2, byFach: { mathe: [5, 5] } } });
  ok(!r.error && p.schule.noten.mathe?.[0]?.n === 1 && /mündliche Note 1/.test(r.msg), "Unterricht: 5/5 richtig = mündlich 1 im Notenheft");
  r = A.doAction(g, "klassenarbeit", { schule: { correct: 1, total: 6, fach: "deutsch", klasse: 2, byFach: { deutsch: [1, 6] } } });
  ok(!r.error && p.schule.noten.deutsch?.[0]?.n === 6 && p.life.done.klassenarbeit === 1, "Klassenarbeit 1/6 = Note 6 (zählt trotzdem als geschrieben)");
  // Schwänzen: Werktag ohne Schule = Fehltag
  nextDay(g);
  const mails = g.mail.length;
  for (let i = 0; i < 3; i++) {
    E.endDay(g);
    g.pending = [];
    workday(g);
  }
  ok(p.schule.fehltage === 3 && g.mail.length > mails && g.mail.some((m) => /Unentschuldigtes Fehlen/.test(m.subject)), "3 Schultage geschwänzt = 3 Fehltage und Brief der Schule");
  // Zeugnis: Klasse 1 und 2 werden immer versetzt
  p.life.done = { schultag: 3, hausaufgaben: 2, klassenarbeit: 1 };
  p.life.year = p.alter;
  const up = LF.ageUp(g);
  ok(!up.error && up.zeugnis && up.zeugnis.versetzt && p.schule.klasse === 3 && p.alter === 8, "Zeugnis Klasse 2: versetzt in Klasse 3");
  ok(up.zeugnis.fehltage === 3 && p.schule.fehltage === 0 && Object.keys(p.schule.noten).length === 0, "Fehltage stehen im Zeugnis, neues Schuljahr beginnt leer");
  // Sitzenbleiben ab Klasse 3: zwei Sechsen
  SC.recordGrade(p, "mathe", 6, "arbeit");
  SC.recordGrade(p, "deutsch", 6, "arbeit");
  p.life.done = { schultag: 3, hausaufgaben: 2, klassenarbeit: 1 };
  const up2 = LF.ageUp(g);
  ok(!up2.error && !up2.zeugnis.versetzt && p.schule.klasse === 3 && p.alter === 9, "Zwei Sechsen: nicht versetzt, Klasse 3 wird wiederholt");
  // Wiederholung: beim zweiten Mal auf Probe versetzt
  SC.recordGrade(p, "mathe", 6, "arbeit");
  SC.recordGrade(p, "deutsch", 6, "arbeit");
  p.life.done = { schultag: 3, hausaufgaben: 2, klassenarbeit: 1 };
  const up3 = LF.ageUp(g);
  ok(up3.zeugnis.versetzt && up3.zeugnis.probe && p.schule.klasse === 4, "Wiederholte Klasse: Versetzung auf Probe");
  ok(A.canDo(g, "abschlusspruefung") !== true, "Abschlussprüfung erst in Klasse 10");
  // Ende der Grundschule: Schulempfehlung und Wahl der weiterführenden Schule
  p.bildung = 90;
  SC.recordGrade(p, "mathe", 1, "arbeit");
  SC.recordGrade(p, "deutsch", 2, "arbeit");
  for (const m of LF.ageMissions(p)) if (m.act) p.life.done[m.act] = m.need || 1;
  const upE = LF.ageUp(g);
  ok(!upE.error && upE.zeugnis.wahl && upE.zeugnis.empfehlung === "gymnasium" && upE.zeugnis.abschluss === "grundschule" && p.schule.klasse === 5, "Zeugnis Klasse 4: Empfehlung fürs Gymnasium");
  ok(p.schule.form === "gymnasium" && SC.schuleVon(p) === "Gymnasium Kesselbach", "Ohne eigene Wahl gilt die Empfehlung: Gymnasium Kesselbach");
  ok(SC.faecherFor(6, "gymnasium").includes("franz") && !SC.faecherFor(6, "gesamtschule").includes("franz") && !SC.faecherFor(5, "gymnasium").includes("franz"), "Gymnasium: Französisch ab Klasse 6");
  ok(SC.makeQuestions("franz", 8, 6).every((q) => q.type === "mc" && q.options.includes(q.answer)), "Französisch-Aufgaben sind lösbar");
  ok(SC.empfehlung(2.3) === "gymnasium" && SC.empfehlung(2.8) === "realschule" && SC.empfehlung(3.4) === "gesamtschule", "Empfehlung nach Notendurchschnitt");
  // Blauer Brief, wenn die Versetzung gefährdet ist
  nextDay(g);
  SC.recordGrade(p, "mathe", 5, "arbeit");
  r = A.doAction(g, "klassenarbeit", { schule: { correct: 1, total: 6, fach: "deutsch", klasse: 5, byFach: { deutsch: [1, 6] } } });
  ok(!r.error && p.schule.blauerBrief && g.mail.some((m) => /Versetzung gefährdet/.test(m.subject)) && /blauen Brief/.test(r.msg), "Mathe 5 und Deutsch 6: blauer Brief an die Eltern");
  const briefe = g.mail.filter((m) => /Versetzung gefährdet/.test(m.subject)).length;
  nextDay(g);
  A.doAction(g, "klassenarbeit", { schule: { correct: 0, total: 6, fach: "mathe", klasse: 5, byFach: { mathe: [0, 6] } } });
  ok(g.mail.filter((m) => /Versetzung gefährdet/.test(m.subject)).length === briefe, "Der blaue Brief kommt nur einmal pro Schuljahr");
  // Für die Arbeit lernen (Übungsblatt ohne Note)
  const notenVorher = JSON.stringify(p.schule.noten);
  r = A.doAction(g, "schul_lernen", { schule: { correct: 4, total: 4, fach: "mathe", klasse: 5, byFach: { mathe: [4, 4] } } });
  ok(!r.error && p.schule.gelernt === g.day && /gut vorbereitet/.test(r.msg) && JSON.stringify(p.schule.noten) === notenVorher, "Lernen: Übungsblatt ohne Note, merkt sich die Vorbereitung");
  ok(A.canDo(g, "schul_lernen") !== true, "Lernen nur einmal am Tag");
  // Klasse 10: Mittlere Reife, danach Oberstufe und Abitur
  p.alter = 15;
  p.schule.klasse = 10;
  p.schule.noten = {};
  p.life = { year: 15, done: {} };
  ok(LF.ageMissions(p).some((m) => m.act === "abschlusspruefung"), "Klasse 10: Mission Prüfung zur Mittleren Reife");
  nextDay(g);
  r = A.doAction(g, "abschlusspruefung", { schule: { correct: 4, total: 9, fach: "mathe", klasse: 10, byFach: { mathe: [2, 4], deutsch: [1, 3], englisch: [1, 2] } } });
  ok(r.fail && p.edu.level !== "realschule", "4/9 Punkte = Note 5: Prüfung nicht bestanden");
  nextDay(g);
  r = A.doAction(g, "abschlusspruefung", { schule: { correct: 8, total: 9, fach: "mathe", klasse: 10, byFach: { mathe: [4, 4], deutsch: [2, 3], englisch: [2, 2] } } });
  ok(!r.error && !r.fail && p.edu.level === "realschule", "Nachtermin bestanden: Mittlere Reife");
  ok(SC.inSchool(p) && A.canDo(g, "abschlusspruefung") !== true, "Bis zum Ende des Schuljahres bleibt man in Klasse 10");
  p.life.done = { schultag: 3, hausaufgaben: 2, abschlusspruefung: 1, schuelerpraktikum: 1, fahrschule: 1 };
  p.licenses = { ...(p.licenses || {}), AM: true };
  const up4 = LF.ageUp(g);
  ok(!up4.error && up4.zeugnis.abschluss === "realschule" && p.schule.klasse === 11 && SC.inOberstufe(p) && !SC.inSchool(p), "Abschlusszeugnis: Mittlere Reife, weiter in Jahrgang 11");
  p.alter = 18;
  p.schule.klasse = 13;
  nextDay(g);
  r = A.doAction(g, "abschlusspruefung", { schule: { correct: 9, total: 9, fach: "mathe", klasse: 13, byFach: { mathe: [4, 4], deutsch: [3, 3], englisch: [2, 2] } } });
  ok(!r.error && p.edu.level === "abitur", "Jahrgang 13: Abitur bestanden");
  // Realschule: Oberstufe nur mit Qualifikation (Durchschnitt bis 3,0)
  const rs = { alter: 16, bildung: 20, edu: { level: "realschule" }, schule: { klasse: 10, form: "realschule", noten: { mathe: [{ n: 4, art: "arbeit" }], deutsch: [{ n: 4, art: "arbeit" }] }, zeugnisse: [] } };
  const zr = SC.closeSchoolYear(rs);
  ok(zr.versetzt && zr.abschluss === "realschule" && zr.ohneQuali && rs.schule.abgang && !SC.inOberstufe(rs), "Realschule mit Ø 4: Mittlere Reife, aber keine Oberstufe");
  const rs2 = { alter: 16, bildung: 90, edu: { level: "realschule" }, schule: { klasse: 10, form: "realschule", noten: { mathe: [{ n: 2, art: "arbeit" }], deutsch: [{ n: 2, art: "arbeit" }] }, zeugnisse: [] } };
  const zr2 = SC.closeSchoolYear(rs2);
  ok(!zr2.ohneQuali && rs2.schule.klasse === 11 && SC.schulName(11, "realschule") === "Gymnasiale Oberstufe Kesselbach", "Realschule mit Ø 2: weiter in die gymnasiale Oberstufe");
}
// --- Einschulung mit 6 ---
{
  const g = E.newGame({ vorname: "Mia", nachname: "Lenz", alter: 5, bgId: "kind", diffId: "normal", gender: "w" });
  const p = g.player;
  for (const m of LF.ageMissions(p)) if (m.act) p.life.done[m.act] = m.need || 1;
  const up = LF.ageUp(g);
  ok(!up.error && p.alter === 6 && /Klasse 1/.test(up.einschulung || "") && p.schule?.klasse === 1 && SC.inSchool(p), "6. Geburtstag: Einschulung in Klasse 1");
}

// --- Hohes Alter: Rente, Gesundheit, Maximalalter ---
{
  const g = E.newGame({ vorname: "Helga", nachname: "Schulz", alter: 67, bgId: "beruf", diffId: "normal", gender: "w", edu: "ausbildung" });
  const p = g.player;
  workday(g);
  ok(!A.doAction(g, "rente_beantragen").error && p.rente > 0, "Rente beantragt");
  ok(E.monthItems(g, p).some((it) => /Rente/.test(it.label)), "Rente in der Monatsabrechnung");
  p.alter = 150;
  ok(LF.lifeStatus(g).max && LF.ageUp(g).error, "Maximalalter 150 Jahre");
  ok(LF.bodyScale(4) < 0.7 && LF.bodyScale(30) === 1, "3D-Figur: Kinder kleiner");
}

// --- Passanten, Dating, Hochzeit, Kinder, Weiterspielen als Kind ---
{
  const g = E.newGame({ vorname: "Lena", nachname: "Weber", alter: 28, bgId: "beruf", diffId: "normal", gender: "w", edu: "master", fach: "jura" });
  const p = g.player;
  p.money = 50000;
  p.housing = "zweizimmer";
  workday(g);
  // passenden Passanten (erwachsen, ähnliches Alter) suchen
  let i = 0;
  while (!RO.canRomance(p, RO.citizenProfile(i)) && i < 400) i++;
  const prof = RO.citizenProfile(i);
  ok(prof.name && ["m", "w"].includes(prof.gender), "Passant mit fester Identität (Name, Geschlecht, Alter)");
  const sc = T.talkScript(g, { kind: "buerger", i });
  const labels = sc.nodes.start.options.map((o) => o.label).join(" | ");
  for (const k of ["Smalltalk", "Kompliment", "Flirten", "Geschenk", "Weg", "Politik"]) ok(labels.includes(k), "Gesprächsoption: " + k);
  ok(sc.voice && sc.voice.gender === prof.gender, "Gespräch hat eine Stimme passend zur Figur");
  T.talkApply(g, { kind: "buerger", i }, { contact: { rel: 30, flirt: 40 } });
  const c = p.contacts[prof.cid];
  ok(c && c.rel === 30 && c.flirt === 40, "Bekanntschaft mit Sympathie und Flirt gespeichert");
  for (const spot of ["cafe", "restaurant", "park", "kino"]) {
    g.today = {};
    p.energie = 100;
    ok(!A.doAction(g, "kontakt_date", [c.cid, spot]).error, "Date: " + RO.DATE_SPOTS[spot].name);
  }
  ok(c.flirt >= 60 && c.rel >= 50, `Dates heben Flirt und Sympathie (${c.flirt}/${c.rel})`);
  let r;
  for (let t = 0; t < 30 && !p.partner; t++) {
    g.today = {};
    c.flirt = 80;
    r = A.doAction(g, "kontakt_partner", c.cid);
  }
  ok(p.partner?.cid === c.cid, "Beziehung mit der Bekanntschaft");
  p.partner.level = 90;
  p.partner.days = 40;
  ok(!A.doAction(g, "partner_zusammen").error && p.partner.zusammen, "Zusammenziehen ins eigene Zuhause");
  for (let t = 0; t < 30 && !p.partner.verlobt; t++) {
    p.partner.level = 99;
    A.doAction(g, "partner_antrag");
  }
  ok(p.partner.verlobt, "Heiratsantrag angenommen (verlobt)");
  g.today = {};
  p.energie = 100;
  r = A.doAction(g, "hochzeit", "klein");
  ok(!r.error && p.partner.verheiratet && p.docs.familienstand === "verheiratet", "Hochzeit gefeiert");
  g.today = {};
  r = A.doAction(g, "kinderwunsch");
  ok(!r.error && p.partner.baby, "Kinderwunsch: Baby unterwegs");
  g.day = p.partner.baby.due;
  const born = RO.romanceDaily(g)?.born;
  ok(born && p.kids.length === 1 && p.kinder === 1, "Geburt: " + (born?.vorname || "–"));
  ok(E.monthItems(g, p).some((it) => /Kindergeld/.test(it.label)), "Kindergeld für das Kind");
  g.today = {};
  p.energie = 100;
  ok(!A.doAction(g, "kind_zeit").error, "Zeit mit dem Kind (großziehen)");
  // Kind altert mit
  p.kids[0].alter = 7;
  const h = Y.heirs(g);
  ok(h[0].vorname === born.vorname && h[0].alter === 7, "Kind steht als Erbe bereit");
  Y.succession(g, 0, "freiwillig");
  ok(p.vorname === born.vorname && p.alter === 7 && p.rank === 0, "Weiterspielen als eigenes Kind (7 Jahre)");
  ok(mainMission(g).life, "Erbe als Kind: Lebensjahr-Missionen");
}

// --- Supermarkt & Kiosk mit Alterskontrolle ---
{
  ok(!!L.byId.kiosk && !!L.byId.markt, "Supermarkt und Kiosk in der Stadt");
  for (const c of ["frisch", "snacks", "getraenke", "haushalt", "zeitschriften", "lose", "tabak", "alkohol"]) ok(SH.ITEMS.some((x) => x.cat === c), "Sortiment: " + c);
  ok(SH.ITEMS.filter((x) => ["tabak", "alkohol", "lose"].includes(x.cat)).every((x) => x.age === 18), "Zigaretten, Alkohol, Rubbellose ab 18");
  const g = E.newGame({ vorname: "Jonas", nachname: "Klein", alter: 16, bgId: "kind", diffId: "normal", gender: "m" });
  const p = g.player;
  p.money = 100;
  const v0 = p.vorrat;
  let r = SH.checkout(g, "kiosk", { bier: 1, zigaretten: 1, chips: 2 });
  ok(r.refused.length === 2 && r.say === SH.REFUSE_TEXT, "Unter 18: Kasse verweigert Bier und Zigaretten mit Warnung");
  ok(r.sold === 2 && Math.abs(p.money - (100 - 3.98)) < 0.01, "Chips trotzdem verkauft");
  r = SH.checkout(g, "markt", { brot: 1, obst: 1 });
  ok(p.vorrat === v0 + 5, "Lebensmittel füllen den Vorrat");
  ok(SH.checkout(g, "markt", {}).error, "Leerer Warenkorb");
  p.alter = 18;
  p.money = 100;
  r = SH.checkout(g, "kiosk", { bier: 1, rubbellos: 3 });
  ok(!r.refused.length && r.sold === 4, "Ab 18: Bier und Rubbellose verkauft");
  ok(SH.checkout(g, "kiosk", { schnaps: 50 }).error, "Nicht genug Geld");
}

// --- Fahrschule 2026 ---
{
  ok(FS.CLASS_IDS.join(",") === "AM,A1,A,B,C,D", "Klassen AM, A1, A, B, C, D");
  const ages = { AM: 15, A1: 16, A: 18, B: 17, C: 21, D: 24 };
  ok(FS.CLASS_IDS.every((c) => FS.CLASSES[c].minAge === ages[c]), "Mindestalter AM 15, A1 16, A 18, B 17, C 21, D 24");
  for (const c of FS.CLASS_IDS) {
    const sh = FS.examSheet(c);
    ok(sh.length === 30 && new Set(sh.map((q) => q.q)).size === 30, `Klasse ${c}: Bogen mit 30 verschiedenen Fragen`);
    ok(sh.every((q) => q.a.length >= 2 && q.ok >= 0 && q.ok < q.a.length && q.pts >= 2 && q.pts <= 5), `Klasse ${c}: Antworten und Fehlerpunkte gültig`);
  }
  ok(FS.QUESTION_COUNT >= 80, `Fragenkatalog: ${FS.QUESTION_COUNT} Fragen`);
  // Bewertung wie in der echten Prüfung
  const sheet = FS.examSheet("B");
  const right = sheet.map((q) => q.ok);
  ok(FS.gradeExam("B", right).passed && FS.gradeExam("B", right).punkte === 0, "Alles richtig: bestanden mit 0 Fehlerpunkten");
  const five = sheet.map((q, i) => i).filter((i) => sheet[i].pts === 5);
  const wrongAt = (idx) => right.map((v, i) => (idx.includes(i) ? (v + 1) % sheet[i].a.length : v));
  ok(five.length >= 2 && !FS.gradeExam("B", wrongAt(five.slice(0, 2))).passed, "Zwei 5-Punkte-Fehler: durchgefallen (trotz nur 10 Punkten)");
  const small = sheet.map((q, i) => i).filter((i) => sheet[i].pts <= 3);
  const r1 = FS.gradeExam("B", wrongAt(small.slice(0, 3)));
  ok(r1.punkte <= 10 && r1.passed, `Drei kleine Fehler (${r1.punkte} Pkt.): bestanden`);
  const many = FS.gradeExam("B", wrongAt(sheet.map((q, i) => i).slice(0, 6)));
  ok(many.punkte > 10 && !many.passed, "Über 10 Fehlerpunkte: durchgefallen");
  // Altersgrenzen und Ablauf
  const g = E.newGame({ vorname: "Mia", nachname: "Lang", alter: 14, bgId: "kind", diffId: "normal", gender: "w" });
  const p = g.player;
  p.money = 20000;
  ok(FS.register(g, "AM").error, "Mit 14 keine Anmeldung für AM");
  p.alter = 15;
  ok(FS.register(g, "B").error && FS.register(g, "A1").error, "Mit 15 kein B und kein A1");
  ok(FS.register(g, "AM").ok && p.money === 20000 - 600, "Mit 15: Anmeldung AM (600 €)");
  ok(FS.classStatus(p, "AM").step === "theorie", "Danach: Theorie");
  ok(FS.practiceTheory(g, "AM").ok && LF.lifeStatus(g).steps.find((x) => x.id === "life-fs_am")?.done, "Theorie üben erfüllt die Mission mit 15");
  ok(!FS.submitTheory(g, "AM", FS.examSheet("AM").map(() => 99)).passed, "Falsche Antworten: Theorie nicht bestanden");
  ok(FS.submitTheory(g, "AM", FS.examSheet("AM", FS.fsOf(p, "AM").bogen).map((q) => q.ok)).passed && FS.classStatus(p, "AM").step === "stunde", "Theorie bestanden, jetzt Fahrstunden (mit dem aktuellen Bogen)");
  for (let k = 0; k < FS.CLASSES.AM.stunden; k++) FS.finishDrive(g, "AM", false, { completed: true, faults: [] });
  ok(FS.classStatus(p, "AM").step === "pruefung", "Nach den Pflichtstunden: Praxisprüfung");
  let r = FS.finishDrive(g, "AM", true, { completed: true, faults: [{ text: "Rote Ampel überfahren", serious: true }] });
  ok(!r.passed && !p.licenses.AM, "Rote Ampel: Praxisprüfung nicht bestanden");
  r = FS.finishDrive(g, "AM", true, { completed: true, faults: [{ text: "Zu schnell", serious: false }] });
  ok(r.passed && p.licenses.AM && FS.classStatus(p, "AM").done, "Praxisprüfung bestanden: Führerschein AM");
  p.alter = 20;
  ok(FS.register(g, "C").error === "Ab 21 Jahren", "LKW erst ab 21");
  p.alter = 21;
  ok(FS.register(g, "C").error === "Erst Klasse B", "LKW erst mit Klasse B");
  p.licenses.B = true;
  ok(FS.register(g, "C").ok, "Mit 21 und Klasse B: LKW-Anmeldung");
  // Fahrstrecke: Anweisungen der Fahrlehrerin
  ok(FS.ROUTES.lesson.length >= 4 && FS.ROUTES.exam.length >= 6, "Strecken für Fahrstunde und Prüfung");
  const ins = FS.ROUTES.exam.map((_, i) => FS.instruction(FS.ROUTES.exam, i));
  ok(ins.some((t) => /rechts abbiegen/.test(t)) && ins.some((t) => /links abbiegen/.test(t)) && ins.some((t) => /Ampel/.test(t)), "Ansagen: rechts, links, Ampel");
  ok(FS.ROUTES.exam.every(([x, z]) => L.ROADS_Z.includes(z) || L.ROADS_X.some((q) => q.x === x)), "Prüfstrecke liegt auf Straßen");
  ok(!!L.byId.autohaus.nav2?.fahrschule, "Fahrschule am Autohaus erreichbar");
}

// --- Faire Bedürfnisse, Pausen, Schnellreise ---
{
  const g = E.newGame({ vorname: "Tom", nachname: "Berg", alter: 30, bgId: "buerger", diffId: "normal", gender: "m" });
  const p = g.player;
  workday(g);
  p.money = 100;
  p.hunger = 80;
  p.housing = "wg";
  p.vorrat = 0;
  g.opts.autoEat = false;
  const h0 = p.hunger;
  E.endDay(g);
  g.pending = [];
  ok(h0 - p.hunger <= 27 && h0 - p.hunger >= 20, `Hunger sinkt fair (${Math.round(h0 - p.hunger)} pro Tag statt 38)`);
  const kid = E.newGame({ vorname: "Ida", nachname: "Berg", alter: 8, bgId: "kind", diffId: "normal", gender: "w" });
  kid.player.hunger = 50;
  E.endDay(kid);
  ok(kid.player.hunger >= 70, "Kinder versorgen die Eltern (Sättigung ≥ 70)");
  // Motivationsbonus
  p.psyche = 80;
  p.energie = 100;
  ok(NE.motivated(p) && NE.energyCost(p, 20) === 17, "Motiviert (>75 %): 15 % weniger Energie");
  const info = A.actionInfo(g, "akt", "joggen");
  p.psyche = 50;
  const info2 = A.actionInfo(g, "akt", "joggen");
  ok(info.energie < info2.energie, `Aktion kostet motiviert weniger Energie (${info.energie} statt ${info2.energie})`);
  // Pausen unterwegs
  for (const k of ["automat_riegel", "automat_kaffee", "nickerchen", "broetchen", "brezel", "cappuccino"]) ok(!!NE.PAUSE[k], "Pause: " + NE.PAUSE[k]?.name);
  p.energie = 40;
  p.hunger = 40;
  p.money = 100;
  g.today = {};
  let r = A.doAction(g, "pause", "automat_kaffee");
  ok(!r.error && p.energie >= 48 && Math.abs(p.money - (100 - 1.8)) < 0.01, "Kaffeeautomat: +Energie für 1,80 €");
  r = A.doAction(g, "pause", "broetchen");
  ok(!r.error && p.hunger >= 65, "Brötchen macht satt");
  p.energie = 30;
  ok(!A.doAction(g, "pause", "nickerchen").error && !A.doAction(g, "pause", "nickerchen").error, "Zwei Powernaps pro Tag");
  ok(A.doAction(g, "pause", "nickerchen").error, "Dritter Powernap am selben Tag nicht möglich");
  ok(actionHours("pause", "nickerchen") === 0.4 && actionHours("pause", "automat_kaffee") <= 0.1, "Pausen kosten kaum Zeit");
  ok(L.BUS_STOPS.length >= 5 && L.byId.baeckerei?.spot && L.byId.kiosk.actions.some(([a]) => a === "pause") && L.byId.park.actions.some(([a, b]) => a === "pause" && b === "nickerchen"), "Automaten an Haltestellen, Bäckerei-Stand, Kiosk, Parkbank");
  // Schnellreise
  const from = { x: -29.6, z: 5.25 };
  const bus = NE.travelCost("bus", from, "autohaus"), taxi = NE.travelCost("taxi", from, "autohaus");
  ok(bus.geld === 2.9 && taxi.geld > bus.geld && taxi.hours < bus.hours, `Bus 2,90 €, Taxi ${taxi.geld} € (schneller)`);
  p.money = 50;
  r = A.doAction(g, "reisen", { mode: "bus", to: "autohaus", from });
  ok(!r.error && r.travel === "autohaus" && Math.abs(p.money - 47.1) < 0.01, "Busfahrt bezahlt, Ziel Autohaus");
  ok(A.doAction(g, "reisen", { mode: "taxi", to: "jobcenter", from: { x: -18, z: 18 } }).error, "Kein Taxi für 20 Meter");
  ok(actionHours("reisen", { mode: "bus", to: "autohaus", from }) > 0.2, "Busfahrt kostet Spielzeit");
  ok(E.newGame({ vorname: "A", nachname: "B", alter: 30, bgId: "buerger", diffId: "normal" }).prolog === false, "Neues Spiel startet mit Prolog-Kameraflug");
}

// ---------------- Altersgrenzen wie im echten Leben ----------------
{
  console.log("\n— Altersgrenzen: kein Bürgergeld, keine Party, kein Mietvertrag für Kinder —");
  const imports = await import("../src/missions.js");
  const CA = await import("../src/cars.js");
  const SO = await import("../src/social.js");
  const XT = await import("../src/extras.js");
  const kid = (alter) => {
    const g = E.newGame({ vorname: "Mia", nachname: "Lenz", alter, bgId: "kind", diffId: "normal", gender: "w" });
    workday(g);
    g.clock = 10;
    g.player.money = 5000;
    g.player.energie = 100;
    return g;
  };
  const baby = kid(0);
  const bp = baby.player;
  ok(!imports.dailyGoals(baby).some((d) => d.id === "bg"), "Neugeborenes: kein Tagesziel „Bürgergeld beantragen“");
  ok(!imports.dailyGoals(baby).some((d) => d.id === "post"), "Neugeborenes: Briefe lesen Mama und Papa");
  ok(E.rankTitle(baby, bp) === "Kleinkind" && E.amtName(bp) === "Zukunft", `Titel „${E.rankTitle(baby, bp)}“ statt „Arbeitsloser Bürger“, App „${E.amtName(bp)}“`);
  const sb = E.submitBG(baby, {});
  ok(!!sb.error && /ab 18/.test(sb.error) && bp.bg.status === "none", "Bürgergeld-Antrag mit 0 Jahren abgelehnt (Bedarfsgemeinschaft der Eltern)");
  const banned = ["date_app", "vip_party", "gym_abo", "therapie_suchen", "social_post", "familie_geld", "familie_anruf", "bank_sitzen", "lotto", "minijob_suchen", "bewerbung", "partei_eintritt", "aktie_kaufen", "kredit_aufnehmen", "haftpflicht"];
  const allowed = banned.filter((id) => {
    try {
      return A.canDo(baby, id, id === "partei_eintritt" ? Object.keys(D.PARTIES)[0] : id === "aktie_kaufen" ? Object.keys(D.STOCKS || {})[0] : undefined) === true;
    } catch {
      return false;
    }
  });
  ok(allowed.length === 0, `Mit 0 Jahren gesperrt: Dating-App, Party, Fitnessstudio, Therapie, Posten, Lotto, Jobcenter, Partei, Börse, Kredit${allowed.length ? " – offen: " + allowed.join(", ") : ""}`);
  ok(A.canDo(baby, "wohnung_mieten", "einzimmer") !== true && /ab 18/.test(A.canDo(baby, "wohnung_mieten", "einzimmer")), "Mietvertrag erst ab 18");
  ok(A.canDo(baby, "reisen", { mode: "bus", to: "autohaus", from: { x: -29.6, z: 5.25 } }) !== true, "Allein Bus fahren erst ab 6");
  ok(A.canDo(baby, "akt", "urlaub") !== true && A.canDo(baby, "akt", "kneipe") !== true && A.canDo(baby, "hobby", "garten") !== true, "Kein Urlaub allein, keine Kneipe, kein Schrebergarten");
  ok(A.canDo(baby, "essen", "tafel") !== true && A.canDo(baby, "essen", "einkauf") !== true, "Tafel und Wocheneinkauf machen die Eltern");
  ok(A.canDo(baby, "familie_besuch") === true && /Zeit mit den Eltern/.test(A.actionInfo(baby, "familie_besuch").label), "Bei den Eltern wohnen: „Zeit mit den Eltern verbringen“ statt „Eltern besuchen“");
  ok(/Kinderarzt/.test(A.actionInfo(baby, "arztcheck").label), "Kinder: Vorsorge beim Kinderarzt statt Gesundheits-Check");
  ok(typeof CA.carReq(baby, Object.keys(CA.CARS)[0]) === "string" && /18/.test(CA.carReq(baby, Object.keys(CA.CARS)[0])), "Autokauf erst ab 18");
  ok(SO.canPost(baby, { len: Object.keys(SO.LENGTHS || { kurz: 1 })[0] }) !== true, "Klipp erst ab 13");
  // 7 Jahre: Schule, Extra-Taschengeld in kleinen Beträgen
  const k7 = kid(7);
  const m0 = k7.player.money;
  const r7 = A.doAction(k7, "familie_geld");
  ok(!r7.error && k7.player.money - m0 > 0 && k7.player.money - m0 <= 24, `7 Jahre: Extra-Taschengeld ${(k7.player.money - m0).toFixed(0)} € statt Hunderter`);
  ok(E.rankTitle(k7, k7.player) === "Schülerin", "7 Jahre: Titel „Schülerin“");
  ok(A.canDo(k7, "akt", "kino") === true && A.canDo(k7, "hobby", "fussball") === true, "7 Jahre: Kino und Fußballverein erlaubt");
  // Gespräche passend zum Alter
  const lbl = (sc) => sc.nodes.start.options.map((o) => o.label).join(" | ");
  const bsc = T.talkScript(baby, { kind: "buerger", i: 3 });
  ok(/Anlächeln/.test(lbl(bsc)) && !/Politik|Weg/.test(lbl(bsc)), "Baby: lächeln und brabbeln statt über Politik diskutieren");
  const polBot = k7.bots.find((x) => x.rank >= 4);
  const ksc = T.talkScript(k7, { kind: "bot", id: polBot.id });
  ok(/Autogramm|Wunsch/.test(lbl(ksc)) && !/Gegenleistung|Gegenfrage|Unterstützung zusagen|werben/.test(lbl(ksc)), "Kind trifft Politiker: Fragen und Autogramm statt Stimmen-Deals");
  let kidNpcI = 0;
  while (RO.citizenProfile(kidNpcI).alter >= 14 && kidNpcI < 400) kidNpcI++;
  const csc = T.talkScript(k7, { kind: "buerger", i: kidNpcI });
  ok(!/Politik/.test(lbl(csc)) && !/Geschenk|Flirten/.test(lbl(csc)), "Kind und Kind: kein Politik-Streit, kein Flirten, kein Geschenk für 15 €");
  ok(E.rentParts(baby, baby.player).kostgeld === 0 && E.rentParts(kid(17), kid(17).player).kostgeld === 0, "Kinder zahlen kein Kostgeld fürs Kinderzimmer");
  const k6 = kid(6);
  ok(A.canDo(k6, "schultag") === true && A.canDo(k6, "kita_tag") !== true && A.canDo(kid(5), "kita_tag") === true, "Mit 6 eingeschult: Schule statt Kita (Kita bis 5)");
  // 13: Klipp und Schülerjob, aber keine Werbeverträge, kein Gewerbe
  const k13 = kid(13);
  ok(A.canDo(k13, "social_post", "sachlich") === true && A.canDo(k13, "nebenjob") === true, "13 Jahre: posten und Schülerjob erlaubt");
  ok(!!SO.registerGewerbe(k13).error && !!SO.goLive(k13).error, "13 Jahre: kein Gewerbe, kein Live-Stream");
  ok(!!XT.arcadeSpielen(k13, "flipper", 50).error, "Spielhalle erst ab 18 (Jugendschutzgesetz)");
  // 16: Fitnessstudio, Kurse, aber kein Mietvertrag
  const k16 = kid(16);
  ok(A.canDo(k16, "gym_abo") === true && A.canDo(k16, "kurs_anmelden", "erstehilfe") === true && A.canDo(k16, "kurs_anmelden", "stapler") !== true, "16 Jahre: Fitnessstudio und VHS-Kurs, Staplerschein erst ab 18");
  ok(A.canDo(k16, "date_app") !== true && A.canDo(k16, "wohnung_mieten", "einzimmer") !== true, "16 Jahre: noch keine Dating-App, kein eigener Mietvertrag");
  // Alte Spielstände: Kind mit laufendem Antrag wird bereinigt
  const old = kid(5);
  old.player.bg.status = "pruefung";
  ok(E.fixMinor(old) && old.player.bg.status === "none" && old.mail.some((m) => /erst ab 18/.test(m.body)), "Alter Spielstand: Bürgergeld-Verfahren eines Kindes wird eingestellt");
  // Geld: Kinder zahlen keine Rechnungen, keine Lebenshaltung und haben keinen Dispo
  const sim = E.newGame({ vorname: "Ben", nachname: "Ott", alter: 0, bgId: "kind", diffId: "normal", gender: "m" });
  for (let i = 0; i < 90; i++) E.endDay(sim);
  ok(sim.player.money >= 0 && !E.openBills(sim).length && E.dispo(sim.player) === 0 && E.livingCost(sim, sim.player) === 0, `Baby nach 90 Tagen: ${sim.player.money} €, keine Rechnungen, kein Dispo, keine Lebenshaltungskosten`);
  ok(!sim.mail.some((m) => /Krankenkasse|Mobilfunk|Inkasso|Mahnung|Finanzamt/.test(m.from + m.subject)), "Keine Post von Krankenkasse, Handyanbieter, Inkasso oder Finanzamt an ein Baby");
  const sim8 = E.newGame({ vorname: "Ida", nachname: "Ott", alter: 8, bgId: "kind", diffId: "normal", gender: "w" });
  for (let i = 0; i < 65; i++) E.endDay(sim8);
  ok(sim8.player.money > 0 && !E.openBills(sim8).length, `8 Jahre nach 65 Tagen: ${Math.round(sim8.player.money)} € Taschengeld gespart, keine Rechnungen`);
  ok(A.canDo(sim8, "akt", "kino") !== true || sim8.player.money >= 14, "Ohne Dispo: Kinokarte nur mit Taschengeld");
  // Alter Spielstand: Rechnungen und Minus eines Kindes übernehmen die Eltern
  const oldBills = kid(9);
  E.issueBill(oldBills, oldBills.player, { from: "KesselNet Mobilfunk", title: "Handyrechnung Januar", amount: 19.99, key: "handy" });
  oldBills.player.money = -120;
  ok(E.fixMinor(oldBills, true) && !E.openBills(oldBills).length && oldBills.player.money === 0 && oldBills.mail.some((m) => m.from === "Mama & Papa" && /familienversichert/.test(m.body)), "Alter Spielstand: Eltern zahlen die Rechnungen eines Kindes");
  // Familienversicherung bis 23 (in Ausbildung bis 25)
  const fv = (alter, extra = {}) => {
    const g = E.newGame({ vorname: "Kai", nachname: "Ott", alter, bgId: "arbeitslos", diffId: "normal" });
    Object.assign(g.player, extra);
    return { fam: E.familienversichert(g.player), kv: E.expectedBills(g, g.player).some((b) => b.key === "kv") };
  };
  const f18 = fv(18), f24 = fv(24), f24s = fv(24, { edu: { level: "abitur", lernt: { art: "studium", fach: "bwl", tage: 3, ziel: 30 } } }), f30 = fv(30);
  ok(f18.fam && !f18.kv && !f24.fam && f24.kv && f24s.fam && !f24s.kv && !f30.fam && f30.kv, "Familienversichert mit 18 (bis 23), im Studium bis 25, mit 30 eigene Krankenversicherung");
  // Mit 18 geht alles los
  const a18 = E.newGame({ vorname: "Tom", nachname: "Berg", alter: 18, bgId: "arbeitslos", diffId: "normal" });
  ok(imports.dailyGoals(a18).some((d) => d.id === "bg") && E.amtName(a18.player) === "Jobcenter", "Mit 18: Bürgergeld-Ziel und Jobcenter-App");
}

// ---------- Passanten: gemischt, eine Identität, passende Berufe (1.8.2) ----------
{
  console.log("\n· Passanten");
  const ps = Array.from({ length: 14 }, (_, i) => RO.citizenProfile(i));
  const w = ps.filter((c) => c.gender === "w").length;
  ok(w >= 3 && w <= 11, `Stadt gemischt: ${w} Frauen und ${14 - w} Männer unter 14 Passanten (vorher alle weiblich)`);
  ok(new Set(ps.map((c) => c.alter)).size >= 8, "Passanten unterschiedlich alt (vorher alle 23 bzw. alle Senioren)");
  const g = E.newGame({ vorname: "Eva", nachname: "Lind", alter: 30, bgId: "arbeitslos", diffId: "normal" });
  ok(ps.every((c, i) => { const o = T.citizenOf(g, i); return o.name === c.name && o.job === c.job; }), "Panel über der Figur zeigt dieselbe Person wie das Gespräch");
  const femJob = /(in|frau|Köchin)$/;
  ok(ps.every((c) => c.gender === "w" ? femJob.test(c.job) || c.job === "Pflegerin" : !/(in|frau)$/.test(c.job) || c.job === "Student"), "Berufe passen zum Geschlecht (kein „Kevin · Lehrerin“)");
  // alter Spielstand: Kontakt mit alter Identität wird angepasst, Beziehung bleibt; Partner/in bleibt unverändert
  g.player.contacts = { c3: { cid: "c3", i: 3, name: "Alt Schwarz", vorname: "Alt", gender: "w", alter: 23, job: "Ingenieurin", rel: 42, flirt: 2, dates: 1 }, c5: { cid: "c5", i: 5, name: "Liebling Schwarz", vorname: "Liebling", gender: "w", alter: 23, job: "Ingenieurin", rel: 90, partner: true } };
  ok(RO.syncContacts(g) && g.player.contacts.c3.name === ps[3].name && g.player.contacts.c3.rel === 42 && g.player.contacts.c3.dates === 1, "Alter Spielstand: Kontakt bekommt die passende Identität, Beziehung bleibt");
  ok(g.player.contacts.c5.name === "Liebling Schwarz", "Alter Spielstand: feste Partnerschaft bleibt unverändert");
  // Aussehen: keine grauen Haare bei jungen Zufallsfiguren, Spielfigur startet nie zufällig grau
  const looks = Array.from({ length: 400 }, (_, i) => CH.lookFor("c" + i));
  ok(looks.every((l) => l.alter >= 45 || l.hair !== CH.GREY_HAIR), "Passanten unter 45 haben keine grauen Haare (vorher 40 von 400)");
  ok(looks.some((l) => l.alter >= 45 && l.hair === CH.GREY_HAIR), "Ältere Passanten können grau sein");
  ok(!CH.NATURAL_HAIRS.includes(CH.GREY_HAIR) && CH.HAIRS.includes(CH.GREY_HAIR), "Grau bleibt im Editor wählbar, aber nicht als Zufallsstart");
}

// ---------- Amtsbezeichnungen passend zum Geschlecht (1.8.3) ----------
{
  console.log("\n· Amtsbezeichnungen");
  const gw = E.newGame({ vorname: "Marie", nachname: "Schulz", alter: 29, bgId: "arbeitslos", diffId: "normal", gender: "w" });
  const gm = E.newGame({ vorname: "Tim", nachname: "Schulz", alter: 29, bgId: "arbeitslos", diffId: "normal", gender: "m" });
  ok(E.rankTitle(gw, gw.player) === "Arbeitslose Bürgerin", `Spielerin: „${E.rankTitle(gw, gw.player)}“ (vorher „Arbeitsloser Bürger“)`);
  ok(E.rankTitle(gm, gm.player) === "Arbeitsloser Bürger", "Spieler: „Arbeitsloser Bürger“ bleibt");
  {
    const pj = structuredClone(gw.player);
    pj.job = J.newJob(J.JOB.bank, pj, gw.day);
    ok(E.rankTitle(gw, pj) === J.jobLabel(pj) && !/Arbeitslos/.test(E.rankTitle(gw, pj)), `Mit Job heißt es „${E.rankTitle(gw, pj)}“ statt „Arbeitslose Bürgerin“`);
  }
  const t = (g, rank, extra = {}) => { Object.assign(g.player, { rank }, extra); return E.rankTitle(g, g.player); };
  ok(t(gw, 6) === "Abgeordnete" && t(gm, 6) === "Abgeordneter", "Abgeordnete / Abgeordneter");
  gw.nation.kanzlerId = gw.player.id;
  ok(t(gw, 8) === "Bundeskanzlerin", "Bundeskanzlerin im Amt");
  gw.nation.kanzlerId = "x";
  ok(t(gw, 8) === "Kanzlerin a. D.", "Kanzlerin a. D. nach dem Amt");
  const res = Object.keys(D.RESSORTS)[0];
  ok(t(gw, 7, { ressort: res }) === `Ministerin für ${D.RESSORTS[res]}`, "Ministerin für …");
  gw.nation.buergermeisterId = gw.player.id;
  ok(t(gw, 5) === "Bürgermeisterin von Kesselbach", "Bürgermeisterin von Kesselbach");
  ok(D.RANK_NAMES_W.length === D.RANKS.length && D.RANKS.every((r, i) => D.rankName(i, "m") === r.name && D.rankName(i, "w") !== r.name), "alle zehn Stufen haben eine weibliche Form");
  ok(E.rankTitle(gw, { ...gw.player, gender: undefined, vorname: "Anna", rank: 9, id: gw.nation.praesidentId }) === "Präsidentin", "ohne gespeichertes Geschlecht: aus dem Vornamen (KI-Mitspielerin)");
  ok(D.rankShort(4, "w") === "Stadträtin" && D.rankShort(8, "w") === "Kanzlerin" && D.rankShort(8, "m") === "Kanzler" && D.RANK_SHORT_W.length === 10, "Kurzformen der Leiste im Amt: Stadträtin, Kanzlerin …");
}

// ---------- Einzahl/Mehrzahl (1.8.3) ----------
{
  console.log("\n· Einzahl und Mehrzahl");
  ok(plural(1, "Mahlzeit", "Mahlzeiten") === "1 Mahlzeit" && plural(2, "Mahlzeit", "Mahlzeiten") === "2 Mahlzeiten" && plural(0, "Tag", "Tage") === "0 Tage", "„1 Mahlzeit“, „2 Mahlzeiten“, „0 Tage“");
  const g1 = E.newGame({ vorname: "Ben", nachname: "Lang", alter: 1, bgId: "arbeitslos", diffId: "normal", gender: "m" });
  ok(g1.log.some((l) => /\(1 Jahr[,)]/.test(l.text)) && !g1.log.some((l) => /\b1 Jahre\b/.test(l.text)), "Neues Leben mit 1: „(1 Jahr …)“ statt „1 Jahre“");
}

// ---------- Play-Store-Fassung 1.8.9: Fehler aus dem Test von 1.8.8 ----------
{
  console.log("\n· Altersgrenzen für Apps, Präsidentenamt ab 40, Mindestlohn");
  const baby = { alter: 0 };
  ok(["bank", "boerse", "klipp", "kontakte", "fahrschule", "garage", "action", "maerkte", "imperium"].every((id) => !AG.appErlaubt(baby, id)), "Baby: keine Bank, Börse, Klipp, Beziehung, Fahrschule, Garage, Action, Märkte, Imperium");
  ok(AG.appErlaubt(baby, "status") && AG.appErlaubt(baby, "missionen") && AG.appErlaubt(baby, "karriere"), "Baby: Status, Missionen und Zukunft bleiben");
  ok(AG.lebenGesperrt(baby, "finanzen") === 7 && AG.lebenGesperrt(baby, "boerse") === 18 && AG.lebenGesperrt(baby, "uebersicht") == null, "Leben-Bereich: Finanzen ab 7, Börse ab 18, Übersicht immer");
  ok(AG.tabGesperrt({ alter: 10 }, "klipp") === 13 && AG.tabGesperrt({ alter: 13 }, "klipp") == null, "Klipp erst ab 13");
  ok(AG.appErlaubt({ alter: 16 }, "garage") && !AG.appErlaubt({ alter: 16 }, "boerse") && AG.appErlaubt({ alter: 18 }, "boerse") && AG.appErlaubt({ alter: 18 }, "imperium"), "16: Garage ja, Börse nein · 18: Börse und Imperium");
  ok(AG.appErlaubt({}, "bank") && AG.appErlaubt({ alter: 30 }, "imperium"), "Erwachsene: alle Apps");

  const gp = E.newGame({ vorname: "Lena", nachname: "Jung", alter: 25, bgId: "arbeitslos", diffId: "normal", gender: "w" });
  gp.player.rank = 8;
  const jung = A.canDo(gp, "wahl_anmelden", "praesident");
  ok(jung !== true && /40/.test(String(jung)), "Kanzlerin mit 25: Präsidentenwahl gesperrt (ab 40)");
  ok(E.reqStatus(gp, gp.player, 9).some((r) => r.key === "alter" && r.need === 40), "Karriereleiter nennt Mindestalter 40 fürs Präsidentenamt");
  gp.player.alter = 40;
  ok(!/40 Jahre/.test(String(A.canDo(gp, "wahl_anmelden", "praesident"))) && !E.reqStatus(gp, gp.player, 9).some((r) => r.key === "alter"), "Mit 40: keine Altersgrenze mehr");

  const stunden = (j) => J.jobZeit(j).proWoche * (13 / 3);
  const unter = J.JOBS.flatMap((j) => [0, 1, 2, 3, 4].filter((l) => J.jobBrutto(j, l) / stunden(j) < J.SPIEL_MINDESTLOHN).map((l) => `${j.id}/${l}`));
  ok(unter.length === 0, "Alle 50 Berufe auf allen Stufen ≥ 13,90 €/Std" + (unter.length ? ": " + unter.join(", ") : ""));
  ok(J.JOBS.every((j) => [1, 2, 3, 4].every((l) => J.jobBrutto(j, l) > J.jobBrutto(j, l - 1))), "Jede Beförderung bringt mehr Geld");
  ok(J.jobBrutto(J.JOB.kellner, 0) >= 2259 && J.jobBrutto(J.JOB.verkauf, 0) >= 2410, "Kellner (37,5 Std.) und Verkauf (40 Std.) im Einstieg über Mindestlohn");
  const mj = Object.entries(D.MINIJOBS).filter(([, m]) => !m.frei && !m.schwarz).map(([id, m]) => [id, (Array.isArray(m.lohn) ? m.lohn[0] : m.lohn) / actionHours("mj_" + id)]);
  ok(mj.every(([, w]) => w >= 13.9), "Nebenjobs ≥ 13,90 €/Std: " + mj.map(([id, w]) => `${id} ${w.toFixed(2)}`).join(", "));
  ok(603 / (actionHours("schicht") * 3 * (13 / 3)) >= 13.9 && 46 / actionHours("extraschicht") >= 13.9, "Minijob im Getränkemarkt (603 €) und Zusatzschicht ≥ 13,90 €/Std");
}

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
