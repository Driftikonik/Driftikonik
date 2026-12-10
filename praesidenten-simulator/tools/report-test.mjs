// Regressionstests zum großen Testbericht 1.8.7 (20 Läufe, Fehler-IDs T1-xx, T2-xx, V-xx).
// Jede Prüfung trägt die Nummer aus dem Bericht. Aufruf: node tools/report-test.mjs
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as J from "../src/jobs.js";
import * as SH from "../src/shop.js";
import * as C from "../src/cars.js";
import * as L from "../src/life.js";
import * as M from "../src/missions.js";
import * as FS from "../src/fahrschule.js";
import * as X from "../src/extras.js";
import { isWeekend, weekday } from "../src/util.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
const game = (extra = {}) => E.newGame({ vorname: "Test", nachname: "Lauf", alter: 30, bgId: "arbeitslos", diffId: "normal", gender: "w", ...extra });

// ---------- T1-01: Arbeitstage zählen nicht mehr als Fehltage ----------
{
  console.log("\n· T1-01 Fehltage");
  const g = game({ alter: 27, edu: "bachelor", fach: "informatik" });
  const p = g.player;
  const jid = J.JOB.softwareentwickler ? "softwareentwickler" : J.JOBS.find((j) => j.minEdu === "bachelor")?.id || J.JOBS[0].id;
  p.job = J.newJob(J.JOB[jid], p, g.day);
  E.endDay(g); // Annahme-Tag zählt nie
  let worked = 0;
  for (let i = 0; i < 14; i++) {
    g.pending = []; // zufällige Ereignis-Entscheidungen würden das Arbeiten blockieren (Testartefakt)
    p.energie = 100;
    p.hunger = 90;
    p.stress = 10;
    if (J.isWorkday(J.currentJob(p), g.day)) {
      g.clock = J.jobZeit(J.currentJob(p)).von;
      const r = A.doAction(g, "job_arbeiten");
      if (r?.error) console.log("  Arbeiten ging nicht:", r.error);
      else worked++;
    }
    E.endDay(g);
    if (!p.job) break;
  }
  ok(worked >= 8 && p.job && p.job.missed === 0, `14 Tage jeden Arbeitstag gearbeitet (${worked}×) → Fehltage ${p.job?.missed} (soll 0)`);
  // Gegenprobe: einen Arbeitstag schwänzen → genau 1 Fehltag
  while (!J.isWorkday(J.currentJob(p), g.day)) E.endDay(g);
  E.endDay(g);
  ok(p.job.missed === 1, `Einen Arbeitstag nicht gearbeitet → Fehltage ${p.job.missed} (soll 1)`);
}

// ---------- V-02: Rubbellos ist keine Geldmaschine mehr ----------
{
  console.log("\n· V-02 Rubbellos");
  ok(SH.scratchEV(false) < 2 && SH.scratchEV(true) < 5, `Erwartungswert 2-€-Los ${SH.scratchEV(false).toFixed(2)} €, 5-€-Los ${SH.scratchEV(true).toFixed(2)} € (vorher 8,26 € / 71,70 €)`);
  const g = game();
  g.player.money = 1e6;
  let einsatz = 0, gewinn = 0;
  for (let i = 0; i < 4000; i++) {
    const r = SH.checkout(g, "kiosk", { rubbellos5: 10 });
    einsatz += r.total;
    gewinn += r.wins;
  }
  ok(gewinn < einsatz, `40.000 Lose à 5 €: Einsatz ${einsatz.toFixed(0)} €, Gewinne ${gewinn.toFixed(0)} € (Quote ${Math.round((gewinn / einsatz) * 100)} %)`);
}

// ---------- T2-02: Kaffee macht Energie nicht mehr wertlos ----------
{
  console.log("\n· T2-02 Kaffee");
  const g = game();
  const p = g.player;
  p.energie = 10;
  p.money = 500;
  let n = 0;
  for (let i = 0; i < 10; i++) if (!A.doAction(g, "pause", "cappuccino").error) n++;
  ok(n === 5 && p.energie < 40, `10× Cappuccino versucht: ${n} verkauft, Energie 10 → ${Math.round(p.energie)} (vorher 10 → 100)`);
  E.endDay(g);
  g.pending = [];
  p.energie = 50;
  A.doAction(g, "pause", "cappuccino");
  ok(p.energie === 61, `Am nächsten Tag wirkt der erste Kaffee wieder voll (+11 → ${p.energie})`);
}

// ---------- T2-01: Wahlkampf-Spenden begrenzt ----------
{
  console.log("\n· T2-01 Spenden");
  const g = game({ alter: 40 });
  const p = g.player;
  Object.assign(p, { rank: 9, energie: 100, money: 0 });
  g.election = { reg: { tier: "praesident", day: g.day + 30 }, campaign: 0, tv: false };
  g.pending = [];
  const r1 = A.doAction(g, "wk_spenden");
  const r2 = A.doAction(g, "wk_spenden");
  ok(!r1.error && /Heute schon/.test(r2.error || ""), `Zweites Spendendinner am selben Tag gesperrt („${r2.error}“)`);
  for (let i = 0; i < 5; i++) {
    E.endDay(g);
    g.pending = [];
    p.energie = 100;
    A.doAction(g, "wk_spenden");
  }
  ok(g.election.spenden === 3 && g.election.campaign >= 3, `Höchstens 3 Dinner pro Wahlkampf (${g.election.spenden}), jedes bringt Wahlkampf +1 (${g.election.campaign})`);
}

// ---------- V-02: Bürgergeld neben Vollzeitjob, nur ein Gehalt ----------
{
  console.log("\n· V-02 Bürgergeld + Job, Doppelgehalt");
  const g = game({ alter: 30 });
  const p = g.player;
  p.bg.status = "bewilligt";
  p.bg.az = "BG-1";
  p.bg.meldeEinkommen = false;
  const voll = E.bgCalc(g, p).total;
  p.job = J.newJob(J.JOB[J.JOBS.find((j) => j.base > 3000)?.id || J.JOBS[0].id], p, g.day);
  p.bg.needsVM = true;
  p.energie = 100;
  ok(E.bgIncome(p) >= J.jobSalary(p), `Jobbörsen-Lohn zählt als Einkommen (${E.bgIncome(p)} €)`);
  const r = A.doAction(g, "jc_vm");
  ok(!r.error && p.bg.status === "beendet", `Vollzeitjob gemeldet → Bürgergeld endet (Status ${p.bg.status}, vorher ${voll.toFixed(0)} € weiter)`);
  // nicht gemeldet: die Überzahlung wächst um die volle Leistung (höchstens)
  const g2 = game({ alter: 30 });
  const q = g2.player;
  q.bg.status = "bewilligt";
  q.job = J.newJob(J.JOB[J.JOBS.find((j) => j.base > 3000)?.id || J.JOBS[0].id], q, g2.day);
  q.bg.needsVM = true;
  q.bg.vmSince = g2.day + 60; // Datenabgleich (Zufall) soll im Test nicht vorher zuschlagen
  q.bg.bis = g2.day + 180;
  // volle Leistung am Tag vor dem Monatswechsel (Zufallsereignisse können Miete/Mehrbedarf ändern)
  let full = E.bgCalc(g2, q, 0).total;
  for (let i = 0; i < 40 && !(q.bg.ueberzahlung > 0); i++) {
    q.energie = 100;
    q.blockedUntil = 0;
    g2.pending = [];
    g2.today.job_arbeiten = true; // sie geht arbeiten, meldet es aber nicht
    full = E.bgCalc(g2, q, 0).total;
    E.endDay(g2);
  }
  ok(q.bg.ueberzahlung > 100 && q.bg.ueberzahlung <= full + 0.01, `Nicht gemeldeter Job: Überzahlung ${q.bg.ueberzahlung.toFixed(0)} € (volle Leistung ${full.toFixed(0)} €, vorher nur der Minijob-Anteil)`);

  // Doppelgehalt: Praktikum/Amt lässt den Job ruhen, Rückkehr danach
  const g3 = game({ alter: 30 });
  const s = g3.player;
  s.job = J.newJob(J.JOBS[0], s, g3.day);
  const jid = s.job.id;
  E.setRank(g3, s, 2);
  const lines = E.monthItems(g3, s).filter((x) => /^Gehalt/.test(x.label));
  ok(!s.job && s.jobRuht?.id === jid && lines.length === 1, `Praktikum: Job ruht, nur noch ein Gehalt (${lines.map((x) => x.label).join(", ")})`);
  ok(/zweite Vollzeitstelle/.test(A.canDo(g3, "job_bewerben", J.JOBS[1].id)), "Als Praktikant/in keine zweite Bewerbung über die Jobbörse");
  E.setRank(g3, s, 4);
  ok(!s.job && E.monthItems(g3, s).filter((x) => /^Gehalt/.test(x.label)).length === 1, "Stadtrat: genau ein Gehalt, kein unbezahlter Job im Hintergrund");
  E.setRank(g3, s, 0, { quiet: true });
  ok(s.job?.id === jid && !s.jobRuht, "Amt verloren → zurück im alten Job");
  // Minijob (Rang 1) darf neben dem Job laufen
  E.setRank(g3, s, 1);
  ok(s.job?.id === jid, "Minijob neben dem Hauptjob bleibt erlaubt");
  // alter Spielstand mit Job + Amt wird beim Laden repariert
  const g4 = game({ alter: 30 });
  g4.player.job = J.newJob(J.JOBS[0], g4.player, g4.day);
  g4.player.rank = 5;
  E.fixMinor(g4, true);
  ok(!g4.player.job && g4.player.jobRuht, "Alter Spielstand (Bürgermeister + Job) wird beim Laden repariert");
}

// ---------- T1-06/T2-03, T1-07: Führerschein ----------
{
  console.log("\n· T1-06/T2-03/T1-07 Führerschein");
  const g = game({ alter: 30 });
  const p = g.player;
  p.money = 200000;
  p.licenses = {};
  ok(/Führerschein/.test(C.carReq(g, "kompakt")) && C.buyCar(g, "kompakt").error, "Ohne Klasse B: kein Autokauf");
  p.licenses = { B: true };
  ok(!C.buyCar(g, "kompakt").error, "Mit Klasse B: Autokauf geht");
  p.licenses = {};
  ok(/Führerschein/.test(C.canDriveCar(g, C.activeCar(p))), "Auto in der Garage, Führerschein weg: Einsteigen gesperrt");
  E.setRank(g, p, 9, { force: true });
  C.buyCar(g, "staat");
  ok(C.canDriveCar(g, C.garage(p).find((c) => c.model === "staat")) === true, "Staatskarosse mit Fahrer: kein eigener Führerschein nötig");
  const lic = (b) => E.newGame({ vorname: b.vorname || "Hanna", nachname: b.nachname || "R", alter: b.alter, bgId: b.bgId, diffId: "normal", gender: b.gender, edu: b.edu, fach: b.fach, bio: b.text }).player.licenses.B;
  const by = Object.fromEntries(L.BIOS.filter((b) => b.alter >= 18).map((b) => [b.id, !!lic(b)]));
  ok(!by.dev && !by.psych && !by.abi && !by.unten && by.kfz && by.aerztin, `Startführerschein passt zur Biografie: ${JSON.stringify(by)} (vorher alle ab 20)`);
}

// ---------- T1-03: Vermieter, Bank, Dispo kennen den Job ----------
{
  console.log("\n· T1-03 Einkommen mit Job");
  const g = game({ alter: 27, edu: "bachelor", fach: "informatik" });
  const p = g.player;
  p.schufa = 80; // nur das Einkommen soll entscheiden
  ok(A.canRent(g, p, "zweizimmer") !== true && /kein regelmäßiges/.test(A.canDo(g, "kredit_aufnehmen", 8000)), "Ohne Einkommen: keine Wohnung, kein Kredit");
  p.job = J.newJob(J.JOB.software, p, g.day);
  ok(E.monatsNetto(g, p) > 2000, `Softwareentwickler: ${E.monatsNetto(g, p)} € netto erkannt (vorher 0 €)`);
  ok(A.canRent(g, p, "zweizimmer") === true && A.canDo(g, "kredit_aufnehmen", 8000) === true && E.dispo(p) > 800, `Wohnung, Kredit 8.000 € und Dispo ${E.dispo(p)} € mit Job`);
}

// ---------- T1-02: Kapitel kennt den Beruf ----------
{
  console.log("\n· T1-02 Kapitel");
  const g = game({ alter: 27, edu: "bachelor", fach: "informatik" });
  const p = g.player;
  let m = M.mainMission(g);
  ok(m.current?.id === "jobsuche", `Arbeitslos mit Bachelor: erster Schritt „${m.current?.text}“`);
  p.job = J.newJob(J.JOB.software, p, g.day);
  m = M.mainMission(g);
  ok(m.title === "Im Beruf" && m.current?.id === "beruf" && !m.steps.some((s) => s.id === "bg"), `Mit Job: Kapitel „${m.title}“, Schritt „${m.current?.text}“ (vorher „Ganz unten – Einen Minijob finden“)`);
}

// ---------- V-05: Antrag ----------
{
  console.log("\n· V-05 Bürgergeld-Antrag");
  const g = game({ alter: 30 });
  const p = g.player;
  while (isWeekend(g.day)) g.day++;
  const d1 = E.bgDuration(g, p).days, d2 = E.bgDuration(g, p).days, d3 = E.bgDuration(g, p).days;
  ok(d1 === d2 && d2 === d3, `Bearbeitungszeit springt nicht mehr (${d1}/${d2}/${d3} Tage)`);
  p.energie = 100;
  const r = E.submitBG(g, { wahrheit: true, unterschrift: "" });
  ok(r.fatal && r.field === "unterschrift" && p.energie === 95, `Ohne Unterschrift: klare Meldung („${r.fatal}“), nur 5 Energie (Energie ${p.energie})`);
}

// ---------- T2-04: Bundestagssitze aus der Wahl, nicht aus Umfragen ----------
{
  console.log("\n· T2-04 Bundestagssitze");
  const g = game();
  const s0 = E.seats(g);
  const sum = Object.values(s0).reduce((a, b) => a + b, 0);
  ok(g.nation.sitze && sum >= 620 && sum <= 640, `Spielstart legt Sitze fest (${sum} Sitze)`);
  g.nation.polls.SU += 14;
  g.nation.polls.VdM -= 14;
  const s1 = E.seats(g), sp = E.pollSeats(g);
  ok(JSON.stringify(s0) === JSON.stringify(s1) && sp.SU !== s0.SU, `Umfrage-Sprung ändert die Sitze nicht (SU bleibt ${s1.SU}, nach Umfrage wären es ${sp.SU})`);
}

// ---------- T2-11: Eigene Biografie erkennt das Geschlecht ----------
{
  console.log("\n· T2-11 Geschlecht aus eigener Biografie");
  const cases = [
    ["Omar Yilmaz, 38 Jahre, Bachelor BWL", "m"],
    ["Ben Krüger, 24, gescheitertes Start-up", "m"],
    ["Felix Braun, 22 Jahre, Abitur", "m"],
    ["Greta Sommer, 88, Master Lehramt", "w"],
    ["Alex Weber, sie ist 30 Jahre, Abitur", "w"],
  ];
  for (const [t, want] of cases) ok(L.parseBio(t).gender === want, `„${t.split(",")[0]}“ → ${want === "m" ? "männlich" : "weiblich"} (${L.parseBio(t).gender || "offen"})`);
  ok(!L.parseBio("Xandor Quell, 30 Jahre, Abitur").gender, "Unbekannter Vorname ohne er/sie bleibt offen (Spiel fragt nach)");
}

// ---------- T1-27 / V-08: Theoriebogen gemischt ----------
{
  console.log("\n· T1-27 Theorieprüfung");
  const pos = [0, 0, 0];
  const firstQ = new Set();
  for (let b = 1; b <= 200; b++) {
    const sh = FS.examSheet("B", b * 7919);
    for (const q of sh) pos[q.ok]++;
    firstQ.add(sh[0].q);
  }
  const share = pos[0] / (pos[0] + pos[1] + pos[2]);
  ok(share > 0.28 && share < 0.39, `Richtige Antwort oben nur noch in ${Math.round(share * 100)} % (vorher 25 von 30 = 83 %)`);
  ok(firstQ.size > 15, `Bögen unterscheiden sich (${firstQ.size} verschiedene erste Fragen in 200 Bögen)`);
  const sh = FS.examSheet("B", 4242);
  ok(sh.length === 30 && new Set(sh.map((q) => q.q)).size === 30 && sh.every((q) => q.a.length === 3 && q.ok >= 0), "Bogen: 30 verschiedene Fragen, Antworten gültig");
  const g = game({ alter: 20 });
  const p = g.player;
  p.money = 9000;
  FS.register(g, "B");
  const b1 = FS.fsOf(p, "B").bogen;
  const r1 = FS.submitTheory(g, "B", FS.examSheet("B", 1).map((q) => q.ok));
  const b2 = FS.fsOf(p, "B").bogen;
  ok(b1 !== b2, "Nach jedem Versuch ein neuer Bogen");
  ok(FS.submitTheory(g, "B", FS.examSheet("B", b2).map((q) => q.ok)).passed, `Mit dem angezeigten Bogen bestanden (ein fremder Bogen: ${r1.punkte} Fehlerpunkte)`);
  ok(/^An der nächsten Kreuzung (rechts|links) abbiegen/.test(FS.instruction([[0, 0], [10, 0], [10, 10]], 1)), `Fahrlehrerin: „${FS.instruction([[0, 0], [10, 0], [10, 10]], 1)}“`);
}

// ---------- Texte: T1-22, T1-23, T1-29 ----------
{
  console.log("\n· Texte und Start-Erfolge");
  ok(J.jobTitle(J.JOB.kellner, "m", 0) === "Kellner (Azubi/Praktikum)", `T1-23: Einstiegsstufe nennt den Beruf („${J.jobTitle(J.JOB.kellner, "m", 0)}“)`);
  const g = game({ alter: 30 });
  g.pending = [];
  const r = A.doAction(g, "gym_abo");
  ok(r.title === "Fitnessstudio: Mitglied" && /Willkommen/.test(r.msg), `T1-22: Beitritt heißt „${r.title}“ (vorher „Fitnessstudio kündigen“)`);
  const g2 = game({ alter: 38, edu: "bachelor", fach: "bwl" });
  X.checkAchievements(g2, { silent: true });
  const fresh = X.checkAchievements(g2);
  ok(g2.trophies.alter18 && !fresh.some((a) => a.id === "alter18"), `T1-29: „Volljährig“ zählt beim Start still, kein Feuerwerk an Tag 1 (${fresh.length} neue)`);
}

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
