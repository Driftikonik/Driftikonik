// Headless-Test der neuen Systeme: Renovierung, Minijobs, Autos, Gespräche,
// Pressekonferenz, Dynastie, Gesetzesfolgen/Wetter, Wahlkampf, Netzwerk, Live-Admin.
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as R from "../src/renovation.js";
import * as M from "../src/minijobs.js";
import * as C from "../src/cars.js";
import * as T from "../src/dialogs.js";
import * as P from "../src/press.js";
import * as Y from "../src/dynasty.js";
import * as F from "../src/effects.js";
import * as W from "../src/rally.js";
import * as N from "../src/network.js";
import * as LV from "../src/admin/live.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
const fresh = () => {
  const g = E.newGame({ vorname: "Test", nachname: "Kessel", alter: 34, bgId: D.BACKGROUNDS ? Object.keys(D.BACKGROUNDS)[0] : "normal", diffId: "normal" });
  g.player.money = 200000;
  g.pending = [];
  return g;
};

// --- Renovierung ---
{
  const g = fresh();
  const r = A.doAction(g, "wohnung_kaufen", { id: "sanierung", mode: "bar" });
  ok(!r.error && g.player.housing === "sanierung" && g.player.reno, "Sanierungsobjekt kaufen");
  ok(R.renoDIY(g, "heizung", 80).error, "Heizung erst nach Elektrik");
  g.player.energie = 100;
  const a = R.renoDIY(g, "strom", 100);
  ok(!a.error && g.player.reno.strom === 63, "Elektrik selbst gemacht (+63 %)");
  ok(!R.renoHire(g, "heizung").error && g.player.reno.workers.length === 1, "Heizungsbauer beauftragt");
  for (let i = 0; i < 4; i++) E.endDay(g);
  ok(g.player.reno.heizung === 100, "Handwerker nach Frist fertig");
  for (const k of ["strom", "waende", "boden"]) while (g.player.reno[k] < 100) {
    g.player.energie = 100;
    R.renoDIY(g, k, 100);
  }
  ok(R.moveIn(g).error, "Einziehen ohne Möbel gesperrt");
  for (const k of ["bett", "kueche", "sofa"]) R.buyFurniture(g, k);
  const mi = R.moveIn(g);
  ok(!mi.error && g.player.housing === "eigenheim" && g.player.props.some((x) => x.type === "eigenheim" && x.value === R.RENO_VALUE), "Eingezogen, Eigenheim 92.000 € wert");
  g.player.flags.baumaterial = 5000;
  const g2 = fresh();
  A.doAction(g2, "wohnung_kaufen", { id: "sanierung", mode: "bar" });
  g2.player.flags.baumaterial = 500;
  const m0 = g2.player.money;
  g2.player.energie = 100;
  R.renoDIY(g2, "strom", 50);
  ok(g2.player.money === m0 && g2.player.flags.baumaterial === 80, "Baumaterial-Gutschrift wird verbraucht");
}
// --- Minijob-Bonus ---
{
  const g = fresh();
  const m0 = g.player.money;
  M.miniBonus(g, "schicht", 100);
  ok(g.player.money - m0 === M.MINI_ACTIONS.schicht.bonus, "Minispiel-Prämie für Schicht");
}
// --- Autos ---
{
  const g = fresh();
  ok(C.carReq(g, "staat") !== true, "Staatskarosse nur für Staatsspitze");
  g.player.licenses = {};
  ok(/Führerschein/.test(C.carReq(g, "kompakt")), "Ohne Führerschein B verkauft das Autohaus kein Auto");
  g.player.licenses = { B: true };
  ok(!C.buyCar(g, "kompakt").error && C.activeCar(g.player)?.model === "kompakt", "Gebrauchtwagen gekauft");
  C.addKm(g, 2.5);
  const m0 = g.player.money;
  // nur die Autokosten (endDay enthält zufällige Ereignisse mit Geldgewinnen)
  C.carDaily(g);
  ok(g.player.money < m0 && g.player.carKmToday === 0, "Sprit und Steuer abgerechnet");
  E.setRank(g, g.player, 9, { force: true });
  ok(!C.buyCar(g, "staat").error && C.CARS.staat.escort, "Präsidenten-Limousine mit Eskorte übernommen");
  E.setRank(g, g.player, 4, { force: true });
  E.endDay(g);
  ok(!C.garage(g.player).some((c) => c.model === "staat"), "Dienstwagen nach Amtsende zurückgegeben");
  ok(!C.sellCar(g, C.garage(g.player)[0].id).error, "Auto verkauft");
}
// --- Gespräche ---
{
  const g = fresh();
  const b = g.bots.find((x) => x.rank >= 4);
  const s = T.talkScript(g, { kind: "bot", id: b.id });
  ok(s && s.nodes.start.options.length >= 3, "Dialog mit Abgeordnetem hat Antworten");
  const rel0 = b.relation;
  T.talkApply(g, { kind: "bot", id: b.id }, s.nodes.start.options[0].eff);
  ok(b.relation !== rel0, "Antwort verändert Beziehung");
  T.talkEnd(g, { kind: "bot", id: b.id }, s, 1);
  ok(T.canTalk(g, { kind: "bot", id: b.id }) !== true, "Nur ein Gespräch pro Tag");
  const c = T.talkScript(g, { kind: "buerger", i: 3 });
  ok(c && c.nodes.start.say.length > 10, "Bürger-Dialog erzeugt");
}
// --- Pressekonferenz ---
{
  const g = fresh();
  ok(P.canPress(g) !== true, "Pressekonferenz erst ab Stadtrat");
  E.setRank(g, g.player, 5, { force: true });
  g.player.energie = 100;
  const qs = P.pressSetup(g, 4);
  ok(qs.length === 4 && qs.every((q) => q.styles.length === 4), "Vier Fragen mit vier Antworten");
  const r = P.pressFinish(g, qs, qs.map((q) => q.styles[0]));
  ok(r.headline && g.news[0].text === r.headline, "Schlagzeile erscheint in den News");
}
// --- Dynastie ---
{
  const g = fresh();
  g.player.kinder = 2;
  g.player.money = 900000;
  E.setRank(g, g.player, 6, { force: true });
  g.player.ansehen = 80;
  const h = Y.heirs(g);
  ok(h.length === 2 && h[0].child, "Zwei Kinder als Erben");
  const pv = Y.successionPreview(g, h[0]);
  ok(pv.tax > 0 && pv.rate === 15, "Erbschaftsteuer berechnet (15 %)");
  const name = h[1].vorname;
  Y.succession(g, 1, "alter");
  ok(g.player.vorname === name && g.player.rank === 2 && g.player.dynasty.gen === 2 && g.player.dynasty.ancestors.length === 1, "Kind übernimmt (Generation 2, Praktikum)");
  ok(g.player.ansehen === Math.round(10 + 80 * 0.5), "Politischer Ruf teilweise geerbt");
  const g2 = fresh();
  E.setRank(g2, g2.player, 6, { force: true });
  E.endDay(g2);
  E.setRank(g2, g2.player, 4, { force: true });
  E.endDay(g2);
  ok(g2.pending.some((x) => x.type === "dynasty" && x.reason === "abwahl"), "Abwahl bietet Generationswechsel an");
}
// --- Gesetzesfolgen und Wetter ---
{
  const g = fresh();
  g.nation.est = 36;
  g.nation.bgSatz = 500;
  g.laws.sicherheit = { active: true };
  g.laws.klima = { active: true };
  const e = F.cityEffects(g);
  ok(e.demos.some((d) => d.at === "rathaus") && e.demos.some((d) => d.at === "jobcenter"), "Demos bei Steuererhöhung und Kürzung");
  ok(e.police >= 2 && e.ev && e.evCount >= 4, "Polizeistreifen und Ladesäulen");
  g.nation.zufriedenheit = 20;
  ok(F.cityEffects(g).litter > 0.5, "Müll bei Unzufriedenheit");
  for (let i = 0; i < 30; i++) E.endDay(g);
  ok(F.WEATHER[g.weather.type], "Wetter wechselt täglich");
}
// --- Wahlkampf ---
{
  const g = fresh();
  ok(W.canRally(g) !== true, "Ohne Partei kein Wahlkampf");
  g.player.party = "SU";
  ok(!W.rallySetup(g).error && W.rallyOf(g).podium, "Rednerpult aufgebaut");
  ok(!W.rallyGift(g, "wurst").error && W.rallyOf(g).crowd > 6, "Bratwurst lockt Publikum");
  for (const k of ["miete", "buergergeld", "freibad"]) ok(["jubel", "buh", "murmeln"].includes(W.rallySpeechTopic(g, k).reaction), `Reaktion auf „${W.TOPICS[k].name}“`);
  const r = W.rallyFinish(g);
  ok(!r.error && g.news[0].about === "p", "Rede beendet, Bericht in den News");
}
// --- Netzwerk ---
{
  const g = fresh();
  const Nw = N.ensureNetwork(g);
  const u = Nw.contacts.find((c) => c.type === "unternehmer");
  ok(N.stockTip(g, u.id).error, "Aktientipp erst bei guter Beziehung");
  g.player.energie = 100;
  ok(!N.meet(g, u.id, "essen").error && u.rel > 5, "Abendessen stärkt Beziehung");
  u.rel = 70;
  ok(!N.stockTip(g, u.id).error && Nw.tips.length === 1, "Aktientipp erhalten");
  g.player.party = "VdM";
  ok(!N.donation(g, u.id, "verdeckt").error && g.player.hidden.schwarzgeld > 0, "Verdeckte Spende = Schwarzgeld");
  const j = Nw.contacts.find((c) => c.type === "journalist");
  j.rel = 80;
  g.player.hidden.verdacht = 60;
  ok(!N.coverUp(g, j.id).error && g.player.hidden.verdacht < 60, "Skandal vertuscht");
  for (let i = 0; i < 20; i++) E.endDay(g);
  ok(Nw.tips.length === 0, "Aktientipp eingetreten");
}
// --- Live-Admin ---
{
  const g = fresh();
  const b = g.bots[2];
  LV.applyAdminEvent(g, { type: "reward", target: "all", payload: { money: 1000, followers: 50, material: 300 } });
  ok(g.player.flags.baumaterial === 300, "Konjunkturpaket mit Baumaterial");
  LV.applyAdminEvent(g, { type: "freeze", target: b.id });
  LV.applyAdminEvent(g, { type: "kick", target: g.bots[3].id });
  LV.applyAdminEvent(g, { type: "ban", target: g.bots[4].id, payload: { reason: "Test" } });
  ok(g.server.frozen[b.id] && g.server.kicked[g.bots[3].id] === g.day && g.server.banned[g.bots[4].id], "Freeze, Kick, Bann");
  const a0 = g.alerts.length;
  LV.applyAdminEvent(g, { type: "warn", target: "p", payload: { reason: "Test" } });
  ok(g.alerts.length === a0 + 1 && g.server.warnCount.p === 1, "Rote Warnung mit Zähler");
  LV.applyAdminEvent(g, { type: "weather", target: "all", payload: { type: "gewitter" } });
  E.endDay(g);
  ok(g.weather.type === "gewitter", "Admin-Wetter bleibt bestehen");
  LV.applyAdminEvent(g, { type: "event", target: "all", payload: { type: "stadtfest" } });
  ok(F.cityEffects(g).festival, "Stadtfest sichtbar");
  LV.applyAdminEvent(g, { type: "trend", target: "all", payload: { tag: "#testtrend", topic: "tanz" } });
  const S = await import("../src/social.js");
  ok(S.trends(g).hashtag === "#testtrend" && S.trends(g).topics[0] === "tanz", "Hashtag in den Trends");
  LV.applyAdminEvent(g, { type: "maintenance", target: "all", payload: { minutes: 1, msg: "Test" } });
  ok(g.server.maintenance && g.server.maintenance.at > Date.now(), "Wartung angekündigt");
  LV.applyAdminEvent(g, { type: "news", target: "all", payload: { text: "Eilmeldung Test" } });
  ok(g.server.news.text === "Eilmeldung Test" && g.news[0].text.includes("EILMELDUNG"), "Breaking News");
  g.bots[1].money += 500000;
  LV.acSnapshot(g);
  g.bots[1].money += 500000;
  LV.acSnapshot(g);
  ok(LV.isSuspicious(g, g.bots[1].id), "Anti-Cheat markiert Geldsprung");
  ok(JSON.stringify(g).length < 2e6, "Spielstand bleibt klein");
}
console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
process.exit(fails ? 1 : 0);
