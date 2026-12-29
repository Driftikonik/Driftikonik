// Hauptaufträge (2.2): Freischaltung, Schritte, Gespräche, Ankunft, Schnell-Bonus, Belohnung
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as S from "../src/story.js";
import * as T from "../src/dialogs.js";
import { mainMission } from "../src/missions.js";
import * as L from "../src/world/layout.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
const fresh = () => {
  const g = E.newGame({ vorname: "Test", nachname: "Kessel", alter: 34, bgId: Object.keys(D.BACKGROUNDS)[0], diffId: "normal" });
  g.pending = [];
  return g;
};

// Inhalt: 10 Kapitel × 2 Aufträge, alle Orte gibt es in der Stadt, jedes Gespräch hat Antworten
ok(S.STORY.length === 10 && S.STORY.every((c) => c.length === 2), "10 Kapitel mit je 2 Hauptaufträgen");
const ids = S.STORY.flat().map((m) => m.id);
ok(new Set(ids).size === ids.length, "Jeder Auftrag hat eine eigene ID");
const bad = [];
for (const m of S.STORY.flat())
  for (const s of m.stages) {
    if (!L.byId[s.target]) bad.push(`${m.id}: Ort ${s.target}`);
    if (s.k === "talk" && (!s.who?.name || !s.say || !(s.opts?.length >= 2))) bad.push(`${m.id}: Gespräch unvollständig`);
    if (!["go", "talk"].includes(s.k)) bad.push(`${m.id}: Schritt-Art ${s.k}`);
  }
ok(!bad.length, "Alle Ziele existieren, alle Gespräche haben Text und mind. 2 Antworten" + (bad.length ? ": " + bad.join(", ") : ""));
ok(S.STORY.flat().some((m) => m.stages.some((s) => s.fast)), "Es gibt Fahr-Schritte mit Schnell-Bonus");

// Ganz unten: erst nach dem Bürgergeld-Antrag (oder mit Job)
{
  const g = fresh();
  g.player.bg.status = "none";
  ok(!S.storyOpen(g) && !mainMission(g).steps.some((s) => s.story), "Ganz unten ohne Antrag: noch kein Hauptauftrag (Bürgergeld zuerst)");
  ok(mainMission(g).current?.id === "bg", "Erster Schritt bleibt „Bürgergeld beantragen“");
  g.player.bg.status = "beantragt";
  const m = mainMission(g);
  const st = m.steps.find((s) => s.story);
  ok(st && st.id === "story-neuanfang" && st.target === "markt" && st.story.k === "go", "Nach dem Antrag: Hauptauftrag „Ein Neuanfang“ – zur Tafel");
  ok(m.current?.id === "story-neuanfang", "Der Hauptauftrag ist das aktuelle Ziel");
  ok(m.steps.filter((s) => s.story).length === 1, "Der zweite Auftrag ist noch gesperrt");
}

// Kinder bekommen keine Hauptaufträge
{
  const g = fresh();
  g.player.alter = 12;
  ok(!S.storyOpen(g) && !S.storySteps(g).length, "Kinder: keine Hauptaufträge");
}

// Ankunft erkennen: Eingang, im Gebäude, im Auto über die Wegmarke
{
  const step = { id: "x", target: "kiosk", story: { k: "go", mid: "neuanfang" } };
  ok(S.storyArrived(step, { near: "kiosk" }, false), "Ankunft am Eingang");
  ok(S.storyArrived(step, { room: "kiosk" }, false), "Ankunft im Gebäude");
  ok(S.storyArrived(step, { mode: "drive", wp: { target: "kiosk", dist: 9 } }, true), "Ankunft im Auto (Wegmarke 9 m entfernt)");
  ok(!S.storyArrived(step, { mode: "drive", wp: { target: "kiosk", dist: 40 } }, true), "Im Auto 40 m entfernt: noch nicht da");
  ok(!S.storyArrived(step, { mode: "drive", wp: { target: "rathaus", dist: 3 } }, true), "Wegmarke zu einem anderen Ziel zählt nicht");
  ok(!S.storyArrived({ ...step, story: { k: "talk" } }, { near: "kiosk" }, true), "Gesprächs-Schritte gehen nicht durch bloßes Ankommen weiter");
}

// Einen Auftrag komplett spielen: hingehen, Gespräch (Antwort wählen), Kiste bringen (schnell)
{
  const g = fresh();
  const p = g.player;
  p.bg.status = "beantragt";
  const money0 = p.money, net0 = p.netzwerk;
  let r = S.storyAdvance(g, "neuanfang");
  ok(r && !r.finished && /Renate/.test(r.next), "Schritt 1 erledigt, weiter: Gespräch mit Renate");
  ok(mainMission(g).steps.find((s) => s.story)?.story.k === "talk", "Jetzt ist ein Gespräch dran");
  const who = { kind: "story", mid: "neuanfang" };
  ok(T.canTalk(g, who) === true, "Gespräch ist möglich (kein Tageslimit)");
  const sc = T.talkScript(g, who);
  ok(sc && sc.name === "Renate Vogel" && sc.nodes.start.options.length === 2, "Gesprächsfenster: Renate Vogel mit zwei Antworten");
  const o = sc.nodes.start.options[0];
  T.talkApply(g, who, o.eff);
  ok(p.netzwerk > net0, "Antwort „Ich helfe gern mit“: Netzwerk steigt");
  r = T.talkEnd(g, who, sc, 1);
  ok(r && !r.finished && /Kiosk/.test(r.next), "Nach dem Gespräch: Kiste zum Kiosk bringen");
  const st = mainMission(g).steps.find((s) => s.story);
  ok(st.story.fast === 150 && /Bonus/.test(st.hint), "Fahr-Schritt zeigt den Schnell-Bonus an");
  ok(S.storyStageStart(p, "neuanfang") != null, "Startzeit des Schritts ist bekannt");
  const m1 = p.money;
  r = S.storyAdvance(g, "neuanfang", { fast: true });
  ok(r.finished && r.bonus, "Auftrag erledigt – mit Schnell-Bonus");
  ok(p.money > m1 + 20, `Belohnung + Bonus ausgezahlt (${Math.round(p.money - m1)} €)`);
  ok(p.story.done.neuanfang === g.day, "Auftrag als erledigt gespeichert");
  ok(g.log.some((l) => /Hauptauftrag erledigt: Ein Neuanfang/.test(l.text)), "Eintrag im Tagebuch");
  ok(S.storyAdvance(g, "neuanfang") === null, "Ein erledigter Auftrag zählt nicht doppelt");
  const m = mainMission(g);
  ok(m.steps.some((s) => s.id === "story-neuanfang" && s.done) && m.steps.some((s) => s.id === "story-beratung" && !s.done), "Danach: erster Auftrag abgehakt, zweiter freigeschaltet");
  ok(money0 < p.money, "Mehr Geld als vorher");
}

// Ohne Eile kein Bonus
{
  const g = fresh();
  g.player.rank = 2;
  S.storyAdvance(g, "akte");
  const m0 = g.player.money;
  const r = S.storyAdvance(g, "akte", { fast: false });
  ok(r && !r.bonus && g.player.money === m0, "Zu langsam: kein Bonus");
}

// Alle Kapitel von vorn bis hinten durchspielen (nur das aktuelle Kapitel zeigt seine Aufträge)
{
  const g = fresh();
  const p = g.player;
  p.bg.status = "beantragt";
  let all = 0, newsBefore = g.news.length;
  for (let rank = 0; rank <= 9; rank++) {
    p.rank = rank;
    for (let guard = 0; guard < 40; guard++) {
      const st = S.storySteps(g).find((s) => !s.done);
      if (!st) break;
      if (st.story.k === "talk") {
        const who = { kind: "story", mid: st.story.mid };
        const sc = T.talkScript(g, who);
        if (!sc) break;
        T.talkApply(g, who, sc.nodes.start.options.at(-1).eff);
        T.talkEnd(g, who, sc, 0);
      } else S.storyAdvance(g, st.story.mid);
    }
    all += S.STORY[rank].filter((m) => p.story.done[m.id] != null).length;
  }
  ok(all === 20, `Alle 20 Hauptaufträge lassen sich durchspielen (${all}/20)`);
  ok(g.news.length > newsBefore, "Große Aufträge erscheinen in den Nachrichten");
  ok(Number.isFinite(p.money) && p.ansehen >= 0 && p.ansehen <= 100, "Werte bleiben im gültigen Bereich");
}

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
