// Headless-Simulation: spielt viele Spieltage mit zufälligen Aktionen auf allen Rängen und prüft Invarianten.
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as A from "../src/actions.js";
import * as ADM from "../src/admin/adminApi.js";
import { fmtDate } from "../src/util.js";

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rint = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const ids = Object.keys(A.ACTIONS);
const botId = (g) => pick(g.bots).id;
function argFor(id, g) {
  const p = g.player;
  switch (id) {
    case "essen": return pick(Object.keys(D.FOOD));
    case "akt": return pick(Object.keys(D.ACTIVITIES).filter((x) => !["urlaub", "wochenende"].includes(x) || Math.random() < 0.05));
    case "hobby": return pick(Object.keys(D.HOBBIES));
    case "kurs_anmelden": return pick(Object.keys(D.COURSES));
    case "partei_eintritt": return pick(Object.keys(D.PARTIES));
    case "wohnung_mieten": return pick(D.RENT_ORDER.filter((x) => !D.HOUSING[x].buy));
    case "wohnung_kaufen": return { id: pick(["etw", "villa"]), mode: pick(["bar", "kredit"]) };
    case "immo_kaufen": return { id: pick(Object.keys(D.INVEST_PROPS)), mode: pick(["bar", "kredit"]) };
    case "immo_verkaufen": return p.props[0]?.id;
    case "aktie_kaufen": case "aktie_verkaufen": return { sym: pick(Object.keys(D.STOCKS)), qty: rint(1, 20) };
    case "bill_pay": return E.openBills(g)[0]?.id;
    case "lastschrift": return pick(["strom", "handy", "rundfunk", "kv", "gym", "haft"]);
    case "task": return g.tasks[0]?.id;
    case "akte": return { id: g.akten[0]?.id, decision: pick(["bewilligen", "nachfordern", "ablehnen"]) };
    case "rat_vote": return { id: g.tops[0]?.id, vote: pick(["ja", "nein"]) };
    case "sr_antrag": return pick(Object.keys(D.STADTRAT_ANTRAEGE));
    case "bm_projekt": return pick(Object.keys(D.STADTPROJEKTE));
    case "bm_hebesatz": return pick([350, 420, 480]);
    case "mdb_vote": return { id: g.votes[0]?.id, vote: pick(["ja", "nein", "enthaltung"]) };
    case "mdb_anfrage": case "bot_kontakt": case "bot_kritik": case "bot_hilfe": case "pol_ermittlung": case "pr_begnadigung": case "ka_entlassen": return botId(g);
    case "mdb_gesetz": case "mi_gesetz": case "ka_gesetz": case "ka_aufheben": case "pr_dekret": return pick(Object.keys(D.LAWS));
    case "mi_reform": return p.ressort === "finanzen" ? { est: 32 } : { bgSatz: 600 };
    case "ka_reform": case "pr_reform": return { bgSatz: rint(450, 750), est: rint(25, 35) };
    case "ka_haushalt": case "pr_haushalt": return { ...g.budget, polizei: 3.2, soziales: 10 };
    case "ka_minister": return { botId: botId(g), ressort: pick(Object.keys(D.RESSORTS)) };
    case "krise_entscheiden": case "mi_krise": return { cid: g.crises[0]?.id, idx: rint(0, 2) };
    case "pr_veto": return g.votes[0]?.id;
    case "sm_kaufen": return { item: pick(Object.keys(D.BLACKMARKET)), target: botId(g) };
    case "kompromat_nutzen": return { botId: p.hidden.kompromat?.[0], mode: pick(["erpressen", "veroeffentlichen"]) };
    case "wahl_anmelden": return E.tierForRank(p.rank);
    case "partner_date": return pick(Object.keys(A.DATES));
    case "social_post": return pick(["sachlich", "provokant", "emotional"]);
    case "kredit_aufnehmen": return pick([1000, 3000]);
    case "jc_widerspruch": return pick(["ablehnung", "sanktion"]);
    default: return undefined;
  }
}
function goodForm(g) {
  const p = g.player, d = p.docs, H = D.HOUSING[p.housing], rp = E.rentParts(g, p);
  return {
    nachname: p.nachname, vorname: p.vorname, geburtsdatum: d.geburtsdatum, strasse: d.strasse, plz: d.plz, ort: d.ort, familienstand: d.familienstand, staatsangehoerigkeit: "deutsch", steuerId: d.steuerId,
    wohnart: H.wohnart, kaltmiete: String(rp.kalt), nebenkosten: String(rp.nk), kontostand: String(Math.round(p.money)), vermoegen: String(Math.round(E.portfolioValue(g, p) + E.propsValue(p))), einkommen: String(E.bgIncome(p)),
    iban: d.iban, kontoinhaber: `${p.vorname} ${p.nachname}`, anl_ausweis: true, anl_kontoauszuege: true, anl_mietvertrag: true, anl_nk: true, anl_einkommen: true, erwerbsfaehig: true, wahrheit: true,
    ortDatum: `Kesselbach, ${fmtDate(g.day)}`, unterschrift: `${p.vorname} ${p.nachname}`,
  };
}
function checkNaN(obj, path, seen = new Set()) {
  if (obj && typeof obj === "object") {
    if (seen.has(obj)) return;
    seen.add(obj);
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "number" && !Number.isFinite(v)) throw new Error(`NaN/Inf bei ${path}.${k} = ${v}`);
      if (v && typeof v === "object") checkNaN(v, `${path}.${k}`, seen);
    }
  }
}
const stats = { actions: 0, ok: 0, ranksSeen: new Set(), maxDay: 0, bewilligt: 0, elections: 0, laws: 0 };
const RUNS = Number(process.argv[2] || 8), DAYS = Number(process.argv[3] || 320);
for (let run = 0; run < RUNS; run++) {
  const g = E.newGame({ vorname: "Test", nachname: "Person", alter: rint(18, 65), bgId: pick(Object.keys(D.BACKGROUNDS)), diffId: pick(Object.keys(D.DIFFS)) });
  // Formular-Validierung mit korrekten Daten muss fehlerfrei sein
  const v = E.validateBG(g, g.player, goodForm(g));
  if (v.fatal || v.errors.length) throw new Error("Korrektes Formular hat Fehler: " + JSON.stringify(v.errors));
  for (let d = 0; d < DAYS; d++) {
    try {
      if (["none", "abgelehnt", "beendet", "aufgehoben"].includes(g.player.bg.status) && g.player.rank <= 1 && Math.random() < 0.3) E.submitBG(g, goodForm(g));
      for (let k = 0; k < 10; k++) {
        const id = pick(ids);
        const arg = argFor(id, g);
        stats.actions++;
        const r = A.doAction(g, id, arg);
        if (!r.error) stats.ok++;
        A.actionInfo(g, id, arg);
      }
      let guard = 0;
      while (g.pending.length && guard++ < 50) {
        const it = g.pending[0];
        if (it.type === "wahl") stats.elections++;
        if (it.type === "choice") E.resolvePending(g, it.id, pick(it.options).key);
        else if (it.type === "quiz") E.resolveQuiz(g, it.id, { 0: it.questions[0].a, 1: it.questions[1].a, 2: 0 });
        else E.resolvePending(g, it.id);
      }
      g.alerts = [];
      if (d % 29 === 7) ADM.adminRank(g, "p", rint(0, 9));
      if (d % 41 === 3) ADM.adminWarn(g, "all", "Test", 10, 3);
      if (d % 53 === 5) ADM.adminCrisis(g, pick(Object.keys(D.CRISES)));
      if (d % 31 === 9) ADM.adminBG(g, pick(["p", botId(g)]), pick(["bewilligen", "ablehnen", "nachforderung", "sanktion", "reset", "beschleunigen"]));
      if (d % 23 === 11) {
        ADM.adminNation(g, "zufriedenheit", 77);
        ADM.adminLock(g, "zufriedenheit", true);
        E.endDay(g);
        if (g.nation.zufriedenheit !== 77) throw new Error("Fixierung greift nicht: " + g.nation.zufriedenheit);
        ADM.adminLock(g, "zufriedenheit", false);
        ADM.adminNation(g, "inflation", 4.5);
        ADM.adminSet(g, "p", "money", 12345);
        if (g.player.money !== 12345) throw new Error("Geld setzen fehlgeschlagen");
      }
      E.liveTick(g);
      E.monthItems(g, g.player);
      E.budgetCalc(g);
      ADM.adminProbabilities(g);
      for (const v2 of g.votes) E.voteForecast(g, { align: v2.align, controversy: v2.controversy }, E.person(g, v2.by));
      E.endDay(g);
      stats.ranksSeen.add(g.player.rank);
      if (g.player.bg.status === "bewilligt") stats.bewilligt++;
      checkNaN(g, "g");
      if (g.over) break;
    } catch (e) {
      console.error(`Lauf ${run}, Tag ${g.day}, Rang ${g.player.rank}:`, e.stack);
      process.exit(1);
    }
  }
  stats.maxDay = Math.max(stats.maxDay, g.day);
  stats.laws += Object.values(g.laws).filter((l) => l.active).length;
  const n = g.nation;
  console.log(`Lauf ${run}: Tag ${g.day} · Rang ${g.player.rank} · Geld ${Math.round(g.player.money)} · Zufr ${n.zufriedenheit} · ALQ ${n.arbeitslosigkeit} · Kasse ${n.staatskasse} · Präs ${E.fullName(E.person(g, n.praesidentId))} · Kanzler ${E.fullName(E.person(g, n.kanzlerId))} · Koal ${n.coalition.join("+")} · Gesetze ${Object.values(g.laws).filter((l) => l.active).length} · JSON ${Math.round(JSON.stringify(g).length / 1024)} KB`);
}
console.log(`OK · ${stats.actions} Aktionen (${stats.ok} ausgeführt) · Ränge ${[...stats.ranksSeen].sort().join(",")} · Wahlabende ${stats.elections}`);
