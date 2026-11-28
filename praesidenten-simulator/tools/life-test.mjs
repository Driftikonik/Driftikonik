// Headless-Test: Lebensspanne, Biografien, Alters-Missionen, 50 Berufe, Kollegen,
// Altersgrenzen. Aufruf: node tools/life-test.mjs
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as LF from "../src/life.js";
import * as J from "../src/jobs.js";
import { mainMission } from "../src/missions.js";
import { isWeekend } from "../src/util.js";
import * as RO from "../src/romance.js";
import * as T from "../src/dialogs.js";
import * as Y from "../src/dynasty.js";
import * as SH from "../src/shop.js";
import * as L from "../src/world/layout.js";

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

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
