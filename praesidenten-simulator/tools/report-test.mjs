// Regressionstests zum großen Testbericht 1.8.7 (20 Läufe, Fehler-IDs T1-xx, T2-xx, V-xx).
// Jede Prüfung trägt die Nummer aus dem Bericht. Aufruf: node tools/report-test.mjs
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as J from "../src/jobs.js";
import * as SH from "../src/shop.js";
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
  const full = E.bgCalc(g2, q, 0).total;
  for (let i = 0; i < 40 && !(q.bg.ueberzahlung > 0); i++) {
    q.energie = 100;
    q.blockedUntil = 0;
    g2.pending = [];
    g2.today.job_arbeiten = true; // sie geht arbeiten, meldet es aber nicht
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

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
