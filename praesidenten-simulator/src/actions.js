// =====================================================================
//  Präsidenten-Simulator · Aktionen des Spielers
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { newReno } from "./renovation.js";
import { lifeMark, eduN, EDU, FAECHER, isChild } from "./life.js";
import { klasseOf, klassenName, inSchool, inOberstufe, fachHeute, arbeitFach, noteFor, recordGrade, ensureSchule, simulateQuiz, formOf, schuleVon, versetzungGefaehrdet, gefaehrdeteFaecher, NOTE_WORT, FACH } from "./school.js";
import { DATE_SPOTS as DATE_SPOTS_A, canRomance as canRomanceA } from "./romance.js";
import { PAUSE, energyCost, travelCost, koffeinEff, KOFFEIN_MAX } from "./needs.js";
import { inJail, wearing, handwerkerAuftrag, vipParty, petCare, ausschussAussagen, geheimdienst } from "./extras.js";
import * as LY from "./world/layout.js";
import { JOB, jobReq, newJob, jobTitle, jobBrutto, jobSalary, jobLabel, currentJob, promoStatus, clampRel, LEVEL_PAY, zeitText, workWindow, jobZeit, fmtHour } from "./jobs.js";
import { rnd, rint, chance, pick, clamp, round2, uid, fmtEUR, fmtDay, fmtDate, weekday, isWeekend, nextWeekday, plural} from "./util.js";
import {
  fx, log, addMail, addNews, pushPending, person, fullName, plainName, lawActive, crisisActive, diff, dispo, rentParts, reqsMet,
  setRank, electionFor, tierForRank, TIER_MULT, TIER_LABEL, startVote, reformAlign, applyReform, applyBudget, passLaw, voteForecast,
  resolveCrisis, crisisDecider, moveTo, bgDuration, bewerbungChance, widerspruchChance, issueBill, payBill, portfolioValue, openBills, billTotal,
  refillTops, rankTitle, anrechnung, bgCalc, wealth, freibetrag, makeAZ, monatsNetto,
} from "./engine.js";

const A = {};
const def = (id, o) => (A[id] = { id, ...o });
export const PRAESIDENT_MIN_ALTER = D.PRAESIDENT_MIN_ALTER;
const ADULT_CATS = new Set(["jobcenter", "politik", "karriere", "finanzen", "geheim", "arbeit", "krise"]);
// Welche Handlungen zählen für die Lebensjahr-Missionen?
const LIFE_HOOK = { akt: "akt", partner_date: "beziehung", familie_besuch: "beziehung", familie_anruf: "beziehung", kind_zeit: "beziehung", date_app: "beziehung", schicht: "nebenjob", extraschicht: "nebenjob", jc_termin: "jobcenter", bewerbung: "jobcenter", bewerbung_sb: "jobcenter", minijob_suchen: "jobcenter", bg_nachreichen: "jobcenter" };
export const ACTIONS = A;

const today = (g, k) => !!g.today[k];
const JAIL_OK = new Set(["essen", "akt", "familie_anruf", "bill_pay", "lastschrift"]);
const mark = (g, k) => (g.today[k] = true);
const streik = (g) => (crisisActive(g, "streik") ? 5 : 0) - (lawActive(g, "ticket") ? 3 : 0);

// ---------------------------------------------------------------------
// Prüfen & Ausführen
// ---------------------------------------------------------------------
function val(x, g, p, arg) {
  return typeof x === "function" ? x(g, p, arg) : x || 0;
}
export function canDo(g, id, arg) {
  const a = A[id];
  const p = g.player;
  if (!a) return "Unbekannte Aktion";
  if (g.over) return "Das Spiel ist beendet";
  if (!a.free && p.blockedUntil > g.day) return `${p.blockReason} (bis ${fmtDay(p.blockedUntil)})`;
  if (!a.free && g.pending.some((x) => x.type === "choice" || x.type === "quiz")) return "Erst die offene Entscheidung treffen";
  // Altersgrenzen: eigene Angaben oder Erwachsenen-Bereiche (Ämter, Politik, Finanzen, Arbeit) ab 18
  const age = p.alter ?? 30;
  const minAge = a.minAge ?? (ADULT_CATS.has(a.cat) ? 18 : null);
  if (minAge != null && age < minAge) return `Ab ${minAge} Jahren`;
  if (a.maxAge != null && age > a.maxAge) return `Nur bis ${a.maxAge} Jahre`;
  if (a.minRank != null && p.rank < a.minRank) return `Ab Rang ${D.rankName(a.minRank, p.gender)}`;
  if (a.maxRank != null && p.rank > a.maxRank) return "In deinem Rang nicht mehr möglich";
  if (a.ranks && !a.ranks.includes(p.rank)) return `Nur als ${a.ranks.map((r) => D.rankName(r, p.gender)).join(" / ")}`;
  if (inJail(g) && !JAIL_OK.has(id)) return "Du sitzt in der JVA Kesselbach (Kaution im Handy unter „Action“)";
  if (val(a.weekday, g, p, arg) && isWeekend(g.day)) return "Nur werktags (Mo–Fr)";
  const e = energyCost(p, val(a.energie, g, p, arg));
  if (e > p.energie) return `Zu wenig Energie (${e} nötig)`;
  const c = val(a.geld, g, p, arg);
  if (c > 0 && p.money - c < -dispo(p)) return `Zu wenig Geld (${fmtEUR(c)} nötig)`;
  if (a.cd && (p.cd[id] || 0) > g.day) return `Wieder möglich ab ${fmtDay(p.cd[id])}`;
  if (a.req) {
    const r = a.req(g, p, arg);
    if (r !== true) return r || "Nicht möglich";
  }
  return true;
}
export function actionInfo(g, id, arg) {
  const a = A[id];
  const p = g.player;
  if (!a) return null;
  return { id, label: val(a.label, g, p, arg) || id, desc: val(a.desc, g, p, arg) || "", energie: energyCost(p, val(a.energie, g, p, arg)), geld: val(a.geld, g, p, arg), ok: canDo(g, id, arg) };
}
export function doAction(g, id, arg) {
  const ok = canDo(g, id, arg);
  if (ok !== true) return { error: ok };
  const a = A[id];
  const p = g.player;
  const out = [];
  const e = energyCost(p, val(a.energie, g, p, arg));
  const c = val(a.geld, g, p, arg);
  if (e) fx(p, { energie: -e }, out, g);
  if (c) fx(p, { geld: -c }, out, g);
  if (a.cd) p.cd[id] = g.day + val(a.cd, g, p, arg);
  const r = a.run(g, p, arg, out) || {};
  if (r.msg && !r.nolog) log(g, r.cat || a.cat || "leben", r.msg, r.tone || "neutral");
  if (!r.fail) {
    if (LIFE_HOOK[id]) lifeMark(g, LIFE_HOOK[id]);
    if (["arbeit", "karriere", "politik"].includes(a.cat) || id.startsWith("mj_")) lifeMark(g, "arbeiten");
    if (id.startsWith("mj_")) lifeMark(g, "nebenjob");
  }
  return { msg: r.msg, tone: r.tone || "neutral", deltas: out.filter(([k, v]) => !D.HIDDEN_KEYS.includes(k) && Math.abs(v) >= 0.05), title: r.title || val(a.label, g, p, arg), sfx: r.sfx, say: r.say, travel: r.travel, fail: r.fail || undefined };
}

// ---------------------------------------------------------------------
// Jobcenter & Bürgergeld
// ---------------------------------------------------------------------
const bgWeekday = (g) => !lawActive(g, "digital");
def("bg_nachreichen", {
  label: "Unterlagen nachreichen", cat: "jobcenter", energie: 10, weekday: bgWeekday,
  desc: (g, p) => `Angefordert: ${p.bg.routine || "Unterlagen"}`,
  req: (g, p) => (p.bg.status === "nachforderung" && p.bg.routine ? true : "Keine Unterlagen angefordert"),
  run: (g, p, _, out) => {
    p.bg.status = "pruefung";
    p.bg.routine = null;
    p.bg.decisionDay = g.day + Math.max(2, Math.round(bgDuration(g, p).days * 0.4));
    p.bg.history.unshift({ day: g.day, text: "Unterlagen nachgereicht" });
    fx(p, { stress: -2 }, out, g);
    return { msg: "Unterlagen am Schalter abgegeben – mit Eingangsstempel auf deiner Kopie.", tone: "good" };
  },
});
def("jc_termin", {
  label: "Jobcenter-Termin wahrnehmen", cat: "jobcenter", energie: 15, weekday: true,
  desc: (g, p) => (p.bg.termin ? `${fmtDay(p.bg.termin.day)}, ${p.bg.termin.zeit} Uhr, Zimmer ${p.bg.termin.raum} (${p.bg.termin.sb})` : "Kein Termin"),
  req: (g, p) => (p.bg.status === "bewilligt" && p.bg.termin && p.bg.termin.day === g.day && !p.bg.termin.done ? true : p.bg.termin ? `Nächster Termin: ${fmtDay(p.bg.termin.day)}` : "Kein Termin"),
  run: (g, p, _, out) => {
    const b = p.bg;
    const r = Math.random();
    let msg;
    if (!b.gutschein && r < 0.45) {
      b.gutschein = true;
      msg = "Du bekommst einen Bildungsgutschein: Bewerbungstraining, Staplerschein, Verwaltungsfachkurs oder Anerkennung kostenlos.";
    } else if (r < 0.75) {
      msg = "Kooperationsplan aktualisiert: mindestens zwei Bewerbungen pro Monat nachweisen.";
    } else {
      p.flags.lagerBonus = g.day + 7;
      msg = "Vermittlungsvorschlag: LogiTrans sucht Aushilfen. Lagerjobs bringen dir diese Woche 15 € extra.";
    }
    fx(p, { stress: 3, ansehen: 1 }, out, g);
    b.termin = { ...b.termin, day: nextWeekday(g.day + 14), done: false };
    const nv = g.bots.find((x) => x.jobcenter);
    if (nv && b.termin.sb === "N. Vogt") nv.relation = clamp(nv.relation + 4, -100, 100);
    return { msg, tone: "good" };
  },
});
def("jc_vm", {
  label: "Veränderungsmitteilung abgeben", cat: "jobcenter", energie: 6,
  desc: "Arbeitsaufnahme melden (§ 60 SGB I). Unterlassen = Überzahlung + Bußgeld.",
  req: (g, p) => (p.bg.needsVM ? true : "Nichts zu melden"),
  run: (g, p) => {
    const b = p.bg;
    b.needsVM = false;
    b.meldeEinkommen = true;
    if (b.ueberzahlung > 0) {
      const bill = issueBill(g, p, { from: "Jobcenter Kesselbach", title: `Erstattung überzahlter Leistungen (Az. ${b.az})`, amount: b.ueberzahlung, dueIn: 30 });
      bill.onPay = "rueckforderung";
    }
    // Ein Vollzeitjob deckt den Bedarf meist ganz: dann endet das Bürgergeld statt „aufzustocken“
    if (p.rank >= 2 || (p.job && bgCalc(g, p).total <= 0)) {
      b.status = "beendet";
      b.history.unshift({ day: g.day, text: "Leistungen wegen Arbeitsaufnahme beendet" });
      addMail(g, { from: "Jobcenter Kesselbach", subject: "Aufhebungsbescheid", az: b.az, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nwegen Ihrer Arbeitsaufnahme wird die Bewilligung mit Wirkung zum ${fmtDate(g.day)} aufgehoben.${b.ueberzahlung ? `\n\nBereits gezahlte ${fmtEUR(b.ueberzahlung, true)} sind zu erstatten.` : ""}\n\nWir wünschen Ihnen viel Erfolg im neuen Job.` });
      return { msg: "Arbeitsaufnahme gemeldet. Das Bürgergeld endet sauber – keine Strafe.", tone: "good" };
    }
    addMail(g, { from: "Jobcenter Kesselbach", subject: "Änderungsbescheid", az: b.az, kind: "bescheid", body: `Guten Tag ${plainName(p)},\n\nIhr Einkommen aus ${p.job ? `Ihrer Beschäftigung als ${jobLabel(p)}` : "dem Minijob"} wird ab sofort angerechnet. Neuer Zahlbetrag: ${fmtEUR(bgCalc(g, p).total, true)} (Freibetrag ${fmtEUR(bgCalc(g, p).income - bgCalc(g, p).anr, true)}).` });
    if (p.job) return { msg: `Job gemeldet. Dein Lohn wird angerechnet – du bekommst jetzt aufstockend ${fmtEUR(bgCalc(g, p).total, true)} im Monat.`, tone: "good" };
    return { msg: `Minijob gemeldet. Du bekommst jetzt aufstockend ${fmtEUR(bgCalc(g, p).total, true)} im Monat.`, tone: "good" };
  },
});
def("jc_widerspruch", {
  label: (g, p, t) => `Widerspruch gegen ${{ ablehnung: "die Ablehnung", sanktion: "die Leistungsminderung" }[t] || "den Bescheid"}`,
  cat: "jobcenter", energie: 12,
  desc: (g, p, t) => `Erfolgsaussicht: ca. ${widerspruchChance(g, p, t)} %. Entscheidung in 10–18 Tagen.`,
  req: (g, p, t) => {
    const b = p.bg;
    if (b.widerspruch) return "Ein Widerspruch läuft bereits";
    if (t === "ablehnung") return b.status === "abgelehnt" && g.day - (b.lastBescheid || 0) <= 30 ? true : "Keine anfechtbare Ablehnung (Frist: 1 Monat)";
    if (t === "sanktion") return b.sanktion > 0 && g.day - (b.lastSanktionDay || 0) <= 30 ? true : "Keine anfechtbare Minderung";
    return "Nicht möglich";
  },
  run: (g, p, t) => {
    p.bg.widerspruch = { target: t, day: g.day, resultDay: g.day + rint(10, 18), chance: widerspruchChance(g, p, t) };
    return { msg: "Widerspruch fristgerecht eingelegt. Die Widerspruchsstelle prüft.", tone: "neutral" };
  },
});
def("jc_wba", {
  label: "Weiterbewilligungsantrag stellen", cat: "jobcenter", energie: 12, weekday: bgWeekday,
  desc: (g, p) => (p.bg.bis ? `Bewilligt bis ${fmtDate(p.bg.bis)}` : ""),
  req: (g, p) => (p.bg.status === "bewilligt" && p.bg.bis - g.day <= 35 && !p.bg.wba ? true : p.bg.wba ? "WBA läuft" : "Erst 35 Tage vor Ablauf möglich"),
  run: (g, p) => {
    p.bg.wba = { day: g.day + rint(4, 8), nachf: chance(0.2 * diff(g).bureau) };
    return { msg: p.bg.wba.nachf ? "WBA abgegeben. Das Jobcenter will noch aktuelle Kontoauszüge sehen." : "Weiterbewilligungsantrag abgegeben.", tone: "neutral" };
  },
});
def("jc_wba_nachreichen", {
  label: "Kontoauszüge für den WBA nachreichen", cat: "jobcenter", energie: 8, weekday: bgWeekday,
  req: (g, p) => (p.bg.wba?.nachf ? true : "Nichts nachzureichen"),
  run: (g, p) => {
    p.bg.wba.nachf = false;
    p.bg.wba.day = g.day + 3;
    return { msg: "Kontoauszüge nachgereicht.", tone: "good" };
  },
});
def("jc_rundfunk", {
  label: "Befreiung vom Rundfunkbeitrag beantragen", cat: "jobcenter", energie: 8,
  desc: "Mit Bürgergeld-Bescheid möglich. Spart 55,08 € pro Quartal.",
  req: (g, p) => (p.flags.rundfunkBefreit ? "Bereits befreit" : p.bg.status === "bewilligt" ? true : "Nur mit Bürgergeld-Bescheid"),
  run: (g, p) => {
    p.flags.rundfunkBefreit = true;
    return { msg: "Befreiung bewilligt. Keine Rundfunkbeiträge mehr.", tone: "good" };
  },
});
def("minijob_suchen", {
  label: "Minijob suchen", cat: "karriere", energie: 15, ranks: [0],
  desc: "Getränkemarkt Kessel-Quelle sucht Aushilfen (603 €, Mo/Mi/Fr).",
  req: (g, p) => (p.health >= 25 * diff(g).req ? (g.pending.some((x) => x.ev === "minijob") ? "Angebot liegt bereits vor" : true) : "Gesundheit zu niedrig"),
  run: (g, p, _, out) => {
    p.bg.bewerbungenMonat++;
    if (chance(0.45 + (p.quals.includes("bewerbung") ? 0.15 : 0) + (p.flags.zeugnis ? 0.1 : 0))) {
      pushPending(g, { type: "choice", ev: "minijob", title: "Minijob-Angebot", text: "Die Marktleitung von Kessel-Quelle bietet dir einen festen Minijob an: 603 € im Monat, Schichten Montag, Mittwoch und Freitag. Achtung: Beim Bürgergeld musst du das melden.", options: [{ key: "ja", label: "Vertrag unterschreiben", hint: "Rang: Minijobber" }, { key: "nein", label: "Ablehnen" }] });
      return { msg: "Vorstellungsgespräch lief gut – ein Angebot liegt vor.", tone: "good" };
    }
    fx(p, { stress: 2 }, out, g);
    return { msg: "Heute nichts Passendes gefunden.", tone: "bad" };
  },
});
def("bewerbung", {
  label: "Bewerbung für ein Praktikum", cat: "karriere", energie: 18, geld: 2, maxRank: 1,
  desc: (g, p) => `Chance auf Zusage: ca. ${Math.round(bewerbungChance(g, p))} %. Antwort nach 2–5 Tagen.`,
  req: (g, p) => ((p.flags.bewerbungen || []).filter((x) => x.kind === "praktikum").length >= 3 ? "Maximal drei offene Bewerbungen" : true),
  run: (g, p, _, out) => {
    const ok = p.bildung >= 20 * diff(g).req && p.health >= 30 * diff(g).req && chance(bewerbungChance(g, p) / 100);
    const ziel = pick(D.BEWERBUNG_ZIELE);
    p.flags.bewerbungen = [...(p.flags.bewerbungen || []), { kind: "praktikum", day: g.day + rint(2, 5), ok, ziel: ziel.replace(/^(das|die|der) /, "").replace(/^\w/, (c) => c.toUpperCase()) }];
    p.bg.bewerbungenMonat++;
    fx(p, { stress: 2 }, out, g);
    return { msg: `Bewerbung an ${ziel} verschickt.`, cat: "karriere" };
  },
});
def("bewerbung_sb", {
  label: "Auf Sachbearbeiter-Stelle bewerben", cat: "karriere", energie: 20, ranks: [2], cd: 5,
  desc: "Jobcenter Kesselbach, Entgeltgruppe 8. Danach Auswahlgespräch mit drei Fachfragen.",
  req: (g, p) => (reqsMet(g, p, 3) ? true : "Voraussetzungen noch nicht erfüllt (siehe Karriereleiter)"),
  run: (g, p) => {
    p.flags.bewerbungen = [...(p.flags.bewerbungen || []), { kind: "sachbearbeiter", day: g.day + rint(2, 4) }];
    return { msg: "Bewerbung abgegeben. Die Einladung zum Auswahlgespräch kommt in wenigen Tagen.", tone: "good" };
  },
});

// Minijobs
for (const [id, J] of Object.entries(D.MINIJOBS)) {
  def("mj_" + id, {
    label: J.name, cat: "arbeit", group: "minijob", maxRank: 2,
    energie: (g) => J.energie + streik(g),
    desc: (g, p) => `${J.desc} ${Array.isArray(J.lohn) ? `${J.lohn[0]}–${J.lohn[1]} €` : `${J.lohn} €`}${J.tip ? " + Trinkgeld" : ""}${id === "lager" && p.quals.includes("stapler") ? " (+25 € Staplerschein)" : ""}${J.schwarz && p.flags.schwarzBoost > g.day ? " · doppelter Lohn" : ""}`,
    req: (g, p) => {
      const n = g.today.mj || 0;
      if (J.minBildung && p.bildung < J.minBildung) return `Bildung ${J.minBildung} nötig`;
      if (p.rank === 2 && !isWeekend(g.day)) return "Als Praktikant nur am Wochenende";
      if (p.rank >= 1 && n >= 1) return "Neben dem Job schaffst du nur einen Nebenjob am Tag";
      if (n >= 2) return "Maximal zwei Jobs pro Tag";
      return true;
    },
    run: (g, p, _, out) => {
      let lohn = Array.isArray(J.lohn) ? rint(J.lohn[0], J.lohn[1]) : J.lohn;
      if (id === "lager" && p.quals.includes("stapler")) lohn += 25;
      if (id === "lager" && p.flags.lagerBonus > g.day) lohn += 15;
      if (J.schwarz && p.flags.schwarzBoost > g.day) lohn *= 2;
      const tip = J.tip ? rint(J.tip[0], J.tip[1]) : 0;
      fx(p, { geld: lohn + tip, ...J.eff }, out, g);
      g.today.mj = (g.today.mj || 0) + 1;
      if (J.schwarz) {
        p.schwarzMonat += lohn;
        fx(p, { schwarzgeld: lohn }, null, g);
      } else if (!J.frei) {
        p.minijobMonat += lohn + tip;
        if (p.minijobMonat > 603 && !p.flags.mjLetter) {
          p.flags.mjLetter = true;
          addMail(g, { from: "Minijob-Zentrale", subject: "Verdienstgrenze überschritten", body: `Ihr Verdienst in diesem Monat liegt über 603 €. Das Arbeitsverhältnis wird sozialversicherungspflichtig.${p.bg.status === "bewilligt" ? " Bitte informieren Sie auch das Jobcenter." : ""}` });
        }
        if (p.bg.status === "bewilligt" && p.rank === 0 && !p.bg.meldeEinkommen) {
          p.bg.needsVM = true;
          p.bg.vmSince = p.bg.vmSince || g.day;
        }
      }
      if (J.risk && chance(J.risk)) {
        fx(p, { gesundheit: -15, energie: -20, stress: 6 }, out, g);
        return { msg: `Unfall! Ein Auto hat dich beim Abbiegen übersehen. ${lohn + tip} € verdient, aber verletzt.`, tone: "bad", cat: "arbeit" };
      }
      return { msg: `${J.name}: ${fmtEUR(lohn + tip)} verdient${tip ? ` (davon ${tip} € Trinkgeld)` : ""}.`, tone: "good", cat: "arbeit", sfx: "coin" };
    },
  });
}
def("schicht", {
  label: "Schicht im Getränkemarkt", cat: "arbeit", ranks: [1],
  energie: (g) => 35 + streik(g),
  desc: (g, p) => `Feste Schichttage: ${(p.flags.schichten || []).map((d) => ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"][d]).join(", ")}. Verpasste Schicht = Abmahnung.`,
  req: (g, p) => (today(g, "schicht") ? "Heute schon gearbeitet" : (p.flags.schichten || []).includes(weekday(g.day)) ? true : "Heute ist kein Schichttag"),
  run: (g, p, _, out) => {
    mark(g, "schicht");
    p.flags.schichtIst = (p.flags.schichtIst || 0) + 1;
    fx(p, { stress: 3, erfahrung: 0.4, gesundheit: -0.5 }, out, g);
    return { msg: "Leergut sortiert, Kasse gemacht, Paletten gezogen. Schicht erledigt.", tone: "good", cat: "arbeit" };
  },
});
def("extraschicht", {
  label: "Zusatzschicht übernehmen", cat: "arbeit", ranks: [1], energie: (g) => 35 + streik(g),
  desc: "46 € extra. Achtung: Über 603 € im Monat wird es sozialversicherungspflichtig.",
  req: (g, p) => (today(g, "schicht") || (p.flags.schichten || []).includes(weekday(g.day)) ? "Nur an freien Tagen" : true),
  run: (g, p, _, out) => {
    mark(g, "schicht");
    fx(p, { geld: 46, stress: 4 }, out, g);
    p.minijobMonat += 46;
    return { msg: "Zusatzschicht: 46 € verdient.", tone: "good", cat: "arbeit", sfx: "coin" };
  },
});

// ---------------------------------------------------------------------
// Bildung & Partei
// ---------------------------------------------------------------------
const courseCost = (g, p, id) => {
  const C = D.COURSES[id];
  if (!C) return 0;
  if (C.gutschein && p.bg.gutschein) return 0;
  return Math.round(C.kosten * (lawActive(g, "bildung") ? 0.5 : 1));
};
const courseTermine = (g, id) => Math.max(1, D.COURSES[id].termine - (lawActive(g, "bildung") ? 1 : 0));
export { courseCost, courseTermine };
def("kurs_anmelden", {
  label: (g, p, id) => `Anmelden: ${D.COURSES[id]?.name}`, cat: "bildung",
  geld: (g, p, id) => courseCost(g, p, id),
  req: (g, p, id) => {
    const C = D.COURSES[id];
    if (!C) return "Unbekannter Kurs";
    if (p.course) return `Du besuchst schon: ${D.COURSES[p.course.id].name}`;
    if (p.quals.includes(id)) return "Bereits abgeschlossen";
    if (C.only && !p.flags[C.only]) return "Für dich nicht nötig";
    if ((p.alter ?? 30) < (C.minAge || 16)) return `Kurs ab ${C.minAge || 16} Jahren`;
    return true;
  },
  run: (g, p, id) => {
    const free = D.COURSES[id].gutschein && p.bg.gutschein;
    if (free) p.bg.gutschein = false;
    p.course = { id, done: 0 };
    return { msg: `Angemeldet: ${D.COURSES[id].name}${free ? " (mit Bildungsgutschein)" : ""}.`, tone: "good", cat: "bildung" };
  },
});
def("kurs_besuchen", {
  label: (g, p) => (p.course ? `Kurstermin: ${D.COURSES[p.course.id].name}` : "Kurstermin"), cat: "bildung", weekday: true,
  energie: (g) => 28 + streik(g),
  desc: (g, p) => (p.course ? `Termin ${p.course.done + 1} von ${courseTermine(g, p.course.id)}` : ""),
  req: (g, p) => (!p.course ? "Kein Kurs gebucht" : today(g, "kurs") ? "Heute schon im Kurs gewesen" : true),
  run: (g, p, _, out) => {
    mark(g, "kurs");
    const C = D.COURSES[p.course.id];
    p.course.done++;
    fx(p, { bildung: 1, stress: 2 }, out, g);
    if (p.course.done >= courseTermine(g, p.course.id)) {
      const id = p.course.id;
      p.quals.push(id);
      p.course = null;
      fx(p, { bildung: C.bildung, ansehen: C.ansehen || 1, psyche: 3 }, out, g);
      if (id === "anerkennung") p.flags.anerkennung = false;
      return { msg: `Abgeschlossen: ${C.name}! Zertifikat erhalten.`, tone: "good", cat: "bildung", sfx: "success" };
    }
    return { msg: `${C.name}: Termin ${p.course.done} von ${courseTermine(g, p.course.id)} geschafft.`, tone: "neutral", cat: "bildung" };
  },
});
def("partei_eintritt", {
  label: (g, p, id) => `Eintreten: ${D.PARTIES[id]?.name}`, cat: "politik",
  req: (g, p, id) => (p.party ? "Du bist schon Mitglied" : D.PARTIES[id] ? true : "Unbekannte Partei"),
  run: (g, p, id) => {
    p.party = id;
    p.loyalitaet = 50;
    return { msg: `Du bist jetzt Mitglied der ${D.PARTIES[id].name}. Beitrag: 8 € im Monat.`, tone: "good", cat: "politik" };
  },
});
def("partei_austritt", {
  label: "Aus der Partei austreten", cat: "politik", maxRank: 6,
  req: (g, p) => (p.party ? true : "Kein Mitglied"),
  run: (g, p, _, out) => {
    const old = D.PARTIES[p.party].name;
    p.party = null;
    p.loyalitaet = 0;
    fx(p, { ansehen: -3, netzwerk: -4 }, out, g);
    if (p.rank >= 4) addNews(g, `${fullName(p)} verlässt die ${old}`, "tagesblatt", "bad", "p");
    return { msg: `Austritt aus der ${old}.`, tone: "bad", cat: "politik" };
  },
});
def("partei_versammlung", {
  label: "Parteiversammlung besuchen", cat: "politik", energie: 20,
  desc: "Ortsverein, Antragsberatung, Bier danach. Netzwerk und Loyalität.",
  req: (g, p) => (!p.party ? "Erst einer Partei beitreten" : today(g, "versammlung") ? "Heute schon da gewesen" : true),
  run: (g, p, _, out) => {
    mark(g, "versammlung");
    fx(p, { netzwerk: 3, loyalitaet: 5, stress: 1, erfahrung: 1 }, out, g);
    return { msg: "Du sitzt bis 22 Uhr in der Ortsvereinssitzung und hältst einen kurzen Redebeitrag.", tone: "good", cat: "politik" };
  },
});
def("partei_flyer", {
  label: "Infostand in der Fußgängerzone", cat: "politik", energie: 25, maxRank: 5,
  req: (g, p) => (p.party ? true : "Erst einer Partei beitreten"),
  run: (g, p, _, out) => {
    fx(p, { beliebtheit: 2, netzwerk: 1, loyalitaet: 2, stress: 2 }, out, g);
    return { msg: "200 Flyer verteilt, drei Diskussionen geführt, ein Kugelschreiber verschenkt.", tone: "good", cat: "politik" };
  },
});

// ---------------------------------------------------------------------
// Praktikum, Sachbearbeitung
// ---------------------------------------------------------------------
def("task", {
  label: (g, p, id) => g.tasks.find((t) => t.id === id)?.t || "Aufgabe", cat: "arbeit", ranks: [2], weekday: true,
  energie: (g, p, id) => g.tasks.find((t) => t.id === id)?.e || 0,
  req: (g, p, id) => (g.tasks.find((t) => t.id === id) ? true : "Aufgabe nicht gefunden"),
  run: (g, p, id, out) => {
    const t = g.tasks.find((x) => x.id === id);
    g.tasks = g.tasks.filter((x) => x.id !== id);
    fx(p, { erfahrung: t.x, ansehen: t.a, netzwerk: t.n, stress: 2 }, out, g);
    p.flags.beurteilung = clamp((p.flags.beurteilung || 50) + 4);
    return { msg: `Erledigt: ${t.t}. Die Büroleitung nickt anerkennend.`, tone: "good", cat: "arbeit" };
  },
});
def("pr_kaffee", {
  label: "Mittagspause mit Kolleginnen und Kollegen", cat: "arbeit", ranks: [2, 3], energie: 8,
  req: (g) => (today(g, "kaffee") ? "Heute schon" : true),
  run: (g, p, _, out) => {
    mark(g, "kaffee");
    fx(p, { netzwerk: 1.5, stress: -3, psyche: 1 }, out, g);
    return { msg: "Flurfunk-Update: Du weißt jetzt, wer mit wem nicht kann.", tone: "good" };
  },
});
def("akte", {
  label: "Akte entscheiden", cat: "arbeit", ranks: [3], energie: 12, weekday: true,
  req: (g, p, a) => (g.akten.find((x) => x.id === a?.id) ? true : "Akte nicht gefunden"),
  run: (g, p, a, out) => {
    const akte = g.akten.find((x) => x.id === a.id);
    g.akten = g.akten.filter((x) => x.id !== a.id);
    const right = akte.correct === a.decision;
    const bot = akte.botId ? person(g, akte.botId) : null;
    p.stats.akten++;
    if (right) {
      p.flags.akten.ok++;
      fx(p, { erfahrung: 3, ansehen: 1.2, stress: 1 }, out, g);
    } else {
      p.flags.akten.fehl++;
      p.stats.aktenFehler++;
      fx(p, { ansehen: -1.5, stress: 3, erfahrung: 1 }, out, g);
    }
    if (bot) {
      bot.bg.reviewed = true;
      if (a.decision === "bewilligen") {
        bot.bg.status = "pruefung";
        bot.bg.decisionDay = g.day + 1;
        bot.relation = clamp(bot.relation + 12, -100, 100);
      } else if (a.decision === "nachfordern") {
        bot.bg.status = "nachforderung";
        bot.bg.fixDay = g.day + rint(3, 8);
        bot.bg.deadline = g.day + 14;
        bot.relation = clamp(bot.relation - 6, -100, 100);
        if (akte.issue === "tagesgeld" && bot.hiddenSavings) {
          bot.hiddenSavings = 0;
          bot.hidden.geheimnis = "Tagesgeldkonto vom Jobcenter entdeckt (durch dich).";
          bot.hidden.verdacht = clamp(bot.hidden.verdacht + 15);
          bot.relation = clamp(bot.relation - 20, -100, 100);
          fx(p, { ansehen: 2 }, out, g);
          log(g, "mitspieler", `${fullName(bot)} muss das verschwiegene Tagesgeldkonto offenlegen – entdeckt durch deine Prüfung.`, "neutral");
        }
      } else {
        bot.bg.status = "abgelehnt";
        bot.relation = clamp(bot.relation - 22, -100, 100);
        fx(bot, { stress: 15 });
      }
    }
    const label = { bewilligen: "bewilligt", nachfordern: "Mitwirkungsaufforderung verschickt", ablehnen: "abgelehnt" }[a.decision];
    const hint = { clean: "Die Akte war vollständig.", iban: "Die IBAN-Prüfsumme war falsch.", vermoegen: "Das Vermögen lag über dem Freibetrag.", einkommen: "Ein Lohneingang war nicht angegeben.", mietvertrag: "Der Mietvertrag fehlte.", unterschrift: "Die Unterschrift fehlte.", tagesgeld: "Eine Umbuchung auf ein Tagesgeldkonto war nicht angegeben." }[akte.issue];
    return { msg: `Akte ${akte.vorname} ${akte.nachname}: ${label}. ${right ? "Richtig entschieden." : `Falsch – ${hint}`}`, tone: right ? "good" : "bad", cat: "arbeit" };
  },
});
def("sb_beratung", {
  label: "Beratungsgespräche führen", cat: "arbeit", ranks: [3], energie: 20, weekday: true,
  run: (g, p, _, out) => {
    fx(p, { ansehen: 1.5, karma: 1, stress: 3, erfahrung: 1.5 }, out, g);
    return { msg: "Sechs Gespräche, zwei Tränen, eine Bewerbung, die du gemeinsam schreibst.", tone: "good", cat: "arbeit" };
  },
});
def("sb_ueberstunden", {
  label: "Überstunden machen", cat: "arbeit", ranks: [3], energie: 30, weekday: true,
  run: (g, p, _, out) => {
    fx(p, { geld: 68, stress: 6, erfahrung: 2 }, out, g);
    return { msg: "Drei Überstunden: 68 € netto mehr.", tone: "neutral", cat: "arbeit", sfx: "coin" };
  },
});

// ---------------------------------------------------------------------
// Wahlen & Wahlkampf
// ---------------------------------------------------------------------
def("wahl_anmelden", {
  label: (g, p, t) => `Kandidatur anmelden: ${TIER_LABEL[t]}`, cat: "politik",
  desc: (g, p, t) => `Wahltag: ${fmtDay(electionFor(g, t))}`,
  req: (g, p, t) => {
    if (g.election.reg) return "Du bist bereits angemeldet";
    if (tierForRank(p.rank) !== t) return "Passt nicht zu deinem Rang";
    // Wie beim Bundespräsidenten (Art. 54 GG): wählbar erst ab 40 Jahren
    if (t === "praesident" && (p.alter ?? 30) < PRAESIDENT_MIN_ALTER) return `Für das Präsidentenamt musst du mindestens ${PRAESIDENT_MIN_ALTER} Jahre alt sein`;
    const need = { stadtrat: 4, buergermeister: 5, bundestag: 6, praesident: 9 }[t];
    if (!reqsMet(g, p, need)) return "Voraussetzungen noch nicht erfüllt";
    if (electionFor(g, t) - g.day < 1) return "Anmeldeschluss vorbei – nächster Termin abwarten";
    return true;
  },
  run: (g, p, t) => {
    g.election = { reg: { tier: t, day: electionFor(g, t) }, campaign: 0, tv: false, kanzlerKandidat: g.election.kanzlerKandidat };
    return { msg: `Kandidatur angemeldet: ${TIER_LABEL[t]} am ${fmtDay(g.election.reg.day)}.`, tone: "good", cat: "politik", sfx: "success" };
  },
});
const wk = (id, o) =>
  def(id, {
    cat: "politik", ...o,
    geld: (g, p) => (o.baseGeld || 0) * (TIER_MULT[g.election.reg?.tier] || 1),
    req: (g, p, arg) => (!g.election.reg ? "Erst eine Kandidatur anmelden" : g.election.campaign >= 45 ? "Wahlkampf ausgereizt" : o.req ? o.req(g, p, arg) : true),
  });
wk("wk_plakate", { label: "Plakate drucken und hängen", energie: 10, baseGeld: 250, desc: "Laternenmasten in der ganzen Stadt.", run: (g) => ((g.election.campaign += 4), { msg: "Plakate hängen. Wahlkampf +4.", tone: "good" }) });
wk("wk_haustuer", { label: "Haustürwahlkampf", energie: 35, baseGeld: 0, desc: "Klingeln, zuhören, überzeugen.", run: (g, p, _, out) => ((g.election.campaign += 3), fx(p, { beliebtheit: 1, stress: 3 }, out, g), { msg: "80 Türen, 12 Gespräche. Wahlkampf +3.", tone: "good" }) });
wk("wk_social", { label: "Social-Media-Kampagne", energie: 15, baseGeld: 400, desc: "Bezahlte Reichweite, Wirkung schwankt.", run: (g, p, _, out) => {
    const v = rint(2, 8);
    g.election.campaign += v;
    fx(p, { followers: v * 120 }, out, g);
    return { msg: `Kampagne gestartet. Wahlkampf +${v}.`, tone: "good" };
  } });
wk("wk_kundgebung", { label: "Wahlkampfveranstaltung", energie: 40, baseGeld: 900, desc: "Bühne, Musik, große Rede.", run: (g, p, _, out) => ((g.election.campaign += 7), fx(p, { beliebtheit: 2, stress: 5 }, out, g), { msg: "Volle Halle! Wahlkampf +7.", tone: "good" }) });
// Spenden finanzieren den Wahlkampf (Plakate, Kundgebung, Social Media) – vorher ohne Grenze
// spammbar: +27.104 € in drei Klicks als Präsidentin (Bericht T2-01). Jetzt 1× pro Tag, 3× pro Kandidatur.
const SPENDEN_MAX = 3;
wk("wk_spenden", { label: "Spenden sammeln", energie: 20, baseGeld: 0,
  desc: (g) => `Spendendinner mit Unternehmerinnen und Unternehmern · ${Math.min(g.election.spenden || 0, SPENDEN_MAX)}/${SPENDEN_MAX} in diesem Wahlkampf`,
  req: (g) => (today(g, "wk_spenden") ? "Heute schon ein Spendendinner" : (g.election.spenden || 0) >= SPENDEN_MAX ? `Spenden ausgeschöpft (${SPENDEN_MAX} Dinner pro Wahlkampf)` : true),
  run: (g, p, _, out) => {
    mark(g, "wk_spenden");
    g.election.spenden = (g.election.spenden || 0) + 1;
    g.election.campaign += 1;
    const m = TIER_MULT[g.election.reg.tier] || 1;
    const v = rint(300, 900) * m;
    fx(p, { geld: v, netzwerk: 1 }, out, g);
    if (chance(0.25)) fx(p, { korruption: 4, verdacht: 3 }, null, g);
    return { msg: `${fmtEUR(v)} Spenden für den Wahlkampf eingesammelt (${g.election.spenden}/${SPENDEN_MAX}). Wahlkampf +1.`, tone: "good", sfx: "coin" };
  } });
wk("wk_tvduell", { label: "TV-Duell", energie: 30, baseGeld: 0, desc: "Mit Rhetorik-Training deutlich bessere Chancen.", req: (g) => (g.election.reg.tier !== "praesident" ? "Nur bei der Präsidentenwahl" : g.election.tv ? "Das Duell ist gelaufen" : true), run: (g, p, _, out) => {
    g.election.tv = true;
    const c = 0.45 + (p.quals.includes("rhetorik") ? 0.25 : 0) + p.ansehen / 500;
    if (chance(c)) {
      g.election.tvBonus = 10;
      fx(p, { beliebtheit: 4 }, out, g);
      return { msg: "Du gewinnst das TV-Duell klar. Blitzumfrage: 61 % sehen dich vorn.", tone: "good" };
    }
    g.election.tvBonus = -6;
    fx(p, { beliebtheit: -3, stress: 8 }, out, g);
    return { msg: "Das TV-Duell geht daneben. Ein Versprecher wird zum Meme.", tone: "bad" };
  } });

// ---------------------------------------------------------------------
// Stadtrat
// ---------------------------------------------------------------------
def("rat_vote", {
  label: "Im Rat abstimmen", cat: "politik", ranks: [4], energie: 6, weekday: true,
  req: (g, p, a) => {
    const t = g.tops.find((x) => x.id === a?.id);
    return !t ? "TOP nicht gefunden" : t.voted ? "Schon abgestimmt" : true;
  },
  run: (g, p, a, out) => {
    const t = g.tops.find((x) => x.id === a.id);
    t.voted = a.vote;
    const withLine = a.vote === t.line;
    fx(p, { erfahrung: 1.5, loyalitaet: withLine ? 3 : -6, ansehen: withLine ? 0 : 1, beliebtheit: (a.vote === "ja" ? t.popYes : t.popNo) * 0.6 }, out, g);
    return { msg: `Abstimmung „${t.t}“: ${a.vote === "ja" ? "Ja" : "Nein"}${withLine ? " (mit der Fraktion)" : " (gegen die Fraktionslinie!)"}.`, tone: withLine ? "neutral" : "bad", cat: "politik" };
  },
});
def("sr_antrag", {
  label: (g, p, id) => `Antrag: ${D.STADTRAT_ANTRAEGE[id]?.name}`, cat: "politik", ranks: [4], energie: 25, weekday: true,
  desc: (g, p, id) => `Erfolgsaussicht ca. ${Math.round(clamp(D.STADTRAT_ANTRAEGE[id].base + p.netzwerk * 0.3 + p.ansehen * 0.2 - 15, 5, 95))} %`,
  req: (g, p, id) => (g.city.antraege[id] ? "Bereits behandelt" : true),
  run: (g, p, id, out) => {
    const A0 = D.STADTRAT_ANTRAEGE[id];
    const c = clamp(A0.base + p.netzwerk * 0.3 + p.ansehen * 0.2 - 15, 5, 95);
    const ok = chance(c / 100);
    g.city.antraege[id] = ok ? "angenommen" : "abgelehnt";
    if (ok) {
      fx(p, { ...A0.eff, erfahrung: 4 }, out, g);
      addNews(g, `Stadtrat beschließt: ${A0.name}`, "tagesblatt", "good", "p");
    } else fx(p, { ansehen: -1, stress: 4, erfahrung: 2 }, out, g);
    return { msg: `Antrag „${A0.name}“ ${ok ? "angenommen!" : "abgelehnt."}`, tone: ok ? "good" : "bad", cat: "politik" };
  },
});
def("sr_sprechstunde", { label: "Bürgersprechstunde", cat: "politik", ranks: [4, 5], energie: 25, run: (g, p, _, out) => (fx(p, { beliebtheit: 3, stress: 5, karma: 1 }, out, g), { msg: "Kaputte Laternen, Hundekot, Parkplatzstreit: Du hörst geduldig zu.", tone: "good", cat: "politik" }) });
def("sr_presse", { label: "Mit der Lokalpresse sprechen", cat: "politik", ranks: [4, 5], energie: 15, run: (g, p, _, out) => {
    if (chance(0.62 + (p.quals.includes("rhetorik") ? 0.2 : 0))) {
      fx(p, { beliebtheit: 3, ansehen: 1 }, out, g);
      addNews(g, `${fullName(p)}: „Kesselbach kann mehr“`, "tagesblatt", "good", "p");
      return { msg: "Gutes Gespräch, freundlicher Artikel.", tone: "good" };
    }
    fx(p, { beliebtheit: -2 }, out, g);
    return { msg: "Der Artikel zitiert dich unglücklich.", tone: "bad" };
  } });
def("sr_netzwerk", { label: "Empfang der Stadtwerke", cat: "politik", ranks: [4, 5], energie: 20, geld: 40, run: (g, p, _, out) => (fx(p, { netzwerk: 4, stress: 1 }, out, g), { msg: "Sekt, Häppchen, Visitenkarten.", tone: "good" }) });
def("sr_lobby", { label: "Abendessen mit dem Immobilienverband", cat: "geheim", ranks: [4, 5], energie: 15, cd: 3, desc: "Diskrete Zuwendungen. Gut für das Konto, schlecht fürs Gewissen.", run: (g, p, _, out) => {
    const v = rint(400, 900) * (p.rank === 5 ? 3 : 1);
    fx(p, { geld: v, schwarzgeld: v, korruption: 6, verdacht: lawActive(g, "lobby") ? 10 : 5, karma: -3 }, out, g);
    return { msg: `Nach dem Dessert liegt ein Kuvert mit ${fmtEUR(v)} auf dem Tisch.`, tone: "neutral", sfx: "coin" };
  } });

// ---------------------------------------------------------------------
// Bürgermeister
// ---------------------------------------------------------------------
def("bm_projekt", {
  label: (g, p, id) => `Projekt starten: ${D.STADTPROJEKTE[id]?.name}`, cat: "politik", ranks: [5], energie: 20,
  desc: (g, p, id) => `${D.STADTPROJEKTE[id].desc} Kosten ${D.STADTPROJEKTE[id].kosten.toLocaleString("de-DE")} Mio. €, Dauer ${D.STADTPROJEKTE[id].dauer} Tage.`,
  req: (g, p, id) => (g.nation.buergermeisterId !== "p" ? "Nur als Stadtoberhaupt von Kesselbach" : g.city.projects[id] ? "Läuft bereits oder fertig" : g.city.kasse < D.STADTPROJEKTE[id].kosten ? "Stadtkasse reicht nicht" : true),
  run: (g, p, id, out) => {
    g.city.projects[id] = { start: g.day, by: "p" };
    g.city.kasse = round2(g.city.kasse - D.STADTPROJEKTE[id].kosten);
    fx(p, { erfahrung: 3, ansehen: 1 }, out, g);
    addNews(g, `Kesselbach startet: ${D.STADTPROJEKTE[id].name}`, "tagesblatt", "good", "p");
    return { msg: `Spatenstich: ${D.STADTPROJEKTE[id].name}. Fertig in ${D.STADTPROJEKTE[id].dauer} Tagen.`, tone: "good", cat: "politik" };
  },
});
def("bm_versammlung", { label: "Bürgerversammlung leiten", cat: "politik", ranks: [5], energie: 30, run: (g, p, _, out) => (fx(p, { beliebtheit: 4, stress: 6, erfahrung: 2 }, out, g), { msg: "Turnhalle voll, Stimmung gemischt, am Ende Applaus.", tone: "good" }) });
def("bm_einweihung", { label: "Rotes Band durchschneiden", cat: "politik", ranks: [5], energie: 15, cd: 3, run: (g, p, _, out) => (fx(p, { beliebtheit: 2 }, out, g), { msg: "Neuer Kreisverkehr eröffnet. Fotos im Tagesblatt.", tone: "good" }) });
def("bm_investor", { label: "Investorengespräch", cat: "politik", ranks: [5], energie: 25, cd: 4, run: (g, p, _, out) => {
    fx(p, { ansehen: 2, netzwerk: 2 }, out, g);
    if (chance(0.4)) {
      g.city.kasse = round2(g.city.kasse + 0.3);
      return { msg: "Ein Mittelständler siedelt sich an: +0,3 Mio. € Gewerbesteuer.", tone: "good" };
    }
    if (chance(0.3)) {
      fx(p, { korruption: 4, geld: 2000, schwarzgeld: 2000 }, null, g);
      return { msg: "Der Investor bedankt sich „persönlich“ für die Baugenehmigung.", tone: "neutral" };
    }
    return { msg: "Gutes Gespräch, noch keine Entscheidung.", tone: "neutral" };
  } });
def("bm_hebesatz", {
  label: (g, p, v) => `Gewerbesteuer-Hebesatz auf ${v} %`, cat: "politik", ranks: [5], energie: 10, cd: 14,
  req: (g, p, v) => (g.nation.buergermeisterId !== "p" ? "Nur als Stadtoberhaupt von Kesselbach" : v === g.city.hebesatz ? "Unverändert" : v < 300 || v > 550 ? "Zwischen 300 und 550 %" : true),
  run: (g, p, v, out) => {
    const d = v - g.city.hebesatz;
    g.city.hebesatz = v;
    fx(p, { ansehen: -d / 25, beliebtheit: d > 0 ? -1 : 1 }, out, g);
    return { msg: `Hebesatz jetzt ${v} %. ${d > 0 ? "Mehr Einnahmen, die Wirtschaft murrt." : "Die Betriebe freuen sich."}`, tone: "neutral" };
  },
});
def("bm_verwaltung", { label: "Verwaltung modernisieren", cat: "politik", ranks: [5], energie: 20, cd: 10, req: (g) => (g.city.kasse >= 0.2 ? true : "Stadtkasse leer"), run: (g, p, _, out) => ((g.city.kasse = round2(g.city.kasse - 0.2)), fx(p, { ansehen: 2, erfahrung: 2 }, out, g), { msg: "Neue Software, kürzere Wartezeiten im Bürgeramt.", tone: "good" }) });

// ---------------------------------------------------------------------
// Abgeordneter
// ---------------------------------------------------------------------
def("mdb_vote", {
  label: "Im Plenum abstimmen", cat: "politik", minRank: 6, energie: 5,
  req: (g, p, a) => {
    const v = g.votes.find((x) => x.id === a?.id);
    return !v ? "Abstimmung nicht gefunden" : v.playerVote ? "Bereits abgestimmt" : true;
  },
  run: (g, p, a) => {
    const v = g.votes.find((x) => x.id === a.id);
    v.playerVote = a.vote;
    return { msg: `Deine Stimme zu „${v.title}“: ${{ ja: "Ja", nein: "Nein", enthaltung: "Enthaltung" }[a.vote]}.`, tone: "neutral", cat: "politik" };
  },
});
def("mdb_rede", { label: "Rede im Plenum halten", cat: "politik", minRank: 6, energie: 25, weekday: true, cd: 2, run: (g, p, _, out) => {
    if (chance(0.55 + (p.quals.includes("rhetorik") ? 0.25 : 0))) {
      fx(p, { beliebtheit: 4, ansehen: 2, followers: 800 }, out, g);
      addNews(g, `Starke Rede von ${fullName(p)} im Bundestag`, "kanalk", "good", "p");
      return { msg: "Stehende Ovationen aus der eigenen Fraktion. Clip geht viral.", tone: "good" };
    }
    fx(p, { ansehen: -2, stress: 5 }, out, g);
    return { msg: "Zwischenrufe bringen dich aus dem Konzept.", tone: "bad" };
  } });
def("mdb_ausschuss", { label: "Ausschusssitzung", cat: "politik", minRank: 6, maxRank: 7, energie: 25, weekday: true, run: (g, p, _, out) => (fx(p, { erfahrung: 4, netzwerk: 2, stress: 2 }, out, g), { msg: "Vier Stunden Anhörung zur Haushaltsordnung.", tone: "good" }) });
def("mdb_wahlkreis", { label: "Wahlkreisarbeit in Kesselbach", cat: "politik", minRank: 6, energie: 25, run: (g, p, _, out) => (fx(p, { beliebtheit: 3, stress: 2 }, out, g), { msg: "Bürgerbüro, Vereinsfest, Bäckerei: Präsenz zeigen.", tone: "good" }) });
def("mdb_anfrage", {
  label: (g, p, id) => `Kleine Anfrage zu ${fullName(person(g, id))}`, cat: "politik", minRank: 6, energie: 20, cd: 5,
  req: (g, p, id) => (person(g, id) && id !== "p" ? true : "Ziel wählen"),
  run: (g, p, id, out) => {
    const b = person(g, id);
    const c = 0.3 + b.hidden.korruption / 150 + b.hidden.verdacht / 200;
    b.relation = clamp(b.relation - 12, -100, 100);
    if (chance(c)) {
      b.hidden.verdacht = clamp(b.hidden.verdacht + 20);
      fx(b, { beliebtheit: -6, ansehen: -5, stress: 10 });
      fx(p, { ansehen: 3, beliebtheit: 2 }, out, g);
      addNews(g, `Kleine Anfrage bringt ${fullName(b)} in Erklärungsnot`, "beobachter", "bad", b.id);
      return { msg: `Treffer! Die Antwort der Regierung belastet ${fullName(b)}.`, tone: "good" };
    }
    return { msg: "Die Antwort der Regierung ist nichtssagend.", tone: "neutral" };
  },
});
def("mdb_gesetz", {
  label: (g, p, id) => `Gesetzentwurf aus der Mitte des Bundestags: ${D.LAWS[id]?.name}`, cat: "politik", ranks: [6], energie: 35, cd: 10,
  req: (g, p, id) => (lawActive(g, id) ? "Bereits in Kraft" : g.votes.some((v) => v.lawId === id) ? "Wird bereits beraten" : true),
  run: (g, p, id) => {
    const v = startVote(g, { kind: "law", lawId: id, by: "p", title: D.LAWS[id].name });
    return { msg: `Gruppenantrag eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("ka_kandidatur", {
  label: "Als Kanzlerkandidat antreten", cat: "politik", ranks: [6, 7], energie: 20,
  desc: (g) => `Kanzlerwahl nach der Bundestagswahl am ${fmtDay(electionFor(g, "bundestag"))}.`,
  req: (g, p) => (g.election.kanzlerKandidat ? "Bereits angemeldet" : !reqsMet(g, p, 8) ? "Voraussetzungen für das Kanzleramt fehlen" : true),
  run: (g) => {
    g.election.kanzlerKandidat = true;
    return { msg: "Deine Partei nominiert dich als Kanzlerkandidat. Jetzt muss sie die Wahl gewinnen.", tone: "good", sfx: "success" };
  },
});
def("ka_misstrauen", {
  label: "Konstruktives Misstrauensvotum", cat: "politik", ranks: [6, 7], energie: 40, cd: 21,
  desc: (g) => `Koalitionsstabilität: ${Math.round(g.nation.stability)} %. Nur unter 45 % möglich.`,
  req: (g, p) => (!reqsMet(g, p, 8) ? "Voraussetzungen für das Kanzleramt fehlen" : g.nation.stability >= 45 ? "Die Koalition ist zu stabil" : !p.party || !g.nation.coalition.includes(p.party) ? "Deine Partei muss in der Koalition sein" : true),
  run: (g, p, _, out) => {
    const c = 0.3 + (p.ansehen - 60) / 100 + (45 - g.nation.stability) / 100;
    if (chance(c)) {
      setRank(g, p, 8, { election: true });
      g.nation.stability = 55;
      return { msg: "Das Misstrauensvotum ist erfolgreich. Du bist Regierungschef!", tone: "good", sfx: "levelup" };
    }
    fx(p, { loyalitaet: -20, ansehen: -8, stress: 10 }, out, g);
    return { msg: "Das Misstrauensvotum scheitert. Die Fraktion ist sauer.", tone: "bad" };
  },
});

// ---------------------------------------------------------------------
// Minister
// ---------------------------------------------------------------------
def("mi_bewerben", {
  label: "Bei der Regierungsspitze um ein Ministerium werben", cat: "politik", ranks: [6], energie: 25, cd: 5,
  desc: (g) => `Freie Ressorts: ${Object.keys(D.RESSORTS).filter((r) => !g.nation.cabinet[r] || person(g, g.nation.cabinet[r])?.rank !== 7).map((r) => D.RESSORTS[r]).join(", ") || "keine"}`,
  req: (g, p) => (!reqsMet(g, p, 7) ? "Voraussetzungen fehlen" : !p.party || !g.nation.coalition.includes(p.party) ? "Deine Partei muss der Regierung angehören" : g.nation.kanzlerId === "p" ? "Du bist selbst Regierungschef" : true),
  run: (g, p, _, out) => {
    const k = person(g, g.nation.kanzlerId);
    const c = 0.25 + (p.ansehen - 55) / 60 + (p.netzwerk - 50) / 100 + p.loyalitaet / 300 + ((k?.relation || 0) / 200);
    const free = Object.keys(D.RESSORTS).filter((r) => !g.nation.cabinet[r] || person(g, g.nation.cabinet[r])?.rank !== 7);
    if (free.length && chance(c)) {
      pushPending(g, { type: "choice", ev: "ressort", title: "Ein Ministerium für dich", text: `${k ? fullName(k) : "Die Regierungsspitze"} bietet dir ein Ressort an. Welches übernimmst du?`, options: free.map((r) => ({ key: r, label: D.RESSORTS[r] })) });
      return { msg: "Das Gespräch im Kanzleramt lief hervorragend.", tone: "good" };
    }
    fx(p, { stress: 6 }, out, g);
    if (k) k.relation = clamp(k.relation + 3, -100, 100);
    return { msg: "„Im Moment nicht, aber wir behalten dich im Blick.“", tone: "bad" };
  },
});
def("mi_kabinett", { label: "Kabinettssitzung", cat: "politik", ranks: [7], energie: 25, weekday: true, run: (g, p, _, out) => (fx(p, { erfahrung: 5, ansehen: 2, stress: 2 }, out, g), { msg: "Kabinettsvorlage durchgebracht. Die Regierungsspitze nickt.", tone: "good" }) });
def("mi_talkshow", { label: "Talkshow-Auftritt", cat: "politik", minRank: 6, energie: 30, cd: 3, run: (g, p, _, out) => {
    const c = 0.5 + (p.quals.includes("rhetorik") ? 0.25 : 0) + (p.partner?.job === "presse" ? 0.05 : 0);
    if (chance(c)) {
      fx(p, { beliebtheit: 6, ansehen: 2, followers: 2500 }, out, g);
      addNews(g, `Talkshow: ${fullName(p)} punktet`, "kanalk", "good", "p");
      return { msg: "Du dominierst die Runde.", tone: "good" };
    }
    fx(p, { beliebtheit: -5, stress: 6 }, out, g);
    addNews(g, `Talkshow-Debakel für ${fullName(p)}`, "blitz", "bad", "p");
    return { msg: "Eine Gästin zerlegt deine Argumente live.", tone: "bad" };
  } });
def("mi_gesetz", {
  label: (g, p, id) => `Gesetzentwurf einbringen: ${D.LAWS[id]?.name}`, cat: "politik", ranks: [7], energie: 35, cd: 6,
  req: (g, p, id) => (lawActive(g, id) ? "Bereits in Kraft" : g.votes.some((v) => v.lawId === id) ? "Wird bereits beraten" : p.ressort && D.LAWS[id].ressort !== p.ressort ? `Nicht dein Ressort (${D.RESSORTS[D.LAWS[id].ressort]})` : true),
  run: (g, p, id) => {
    const v = startVote(g, { kind: "law", lawId: id, by: "p", title: D.LAWS[id].name });
    return { msg: `Gesetzentwurf eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("mi_reform", {
  label: "Reform vorschlagen (Parlament)", cat: "politik", ranks: [7], energie: 30, cd: 14,
  req: (g, p, vals) => {
    const allowed = { finanzen: ["est", "mwst", "ust"], arbeit: ["bgSatz", "mindestlohn"] }[p.ressort];
    if (!allowed) return "Nur Finanzen oder Arbeit und Soziales";
    const ch = Object.keys(vals || {}).filter((k) => vals[k] !== g.nation[k]);
    if (!ch.length) return "Keine Änderung";
    if (ch.some((k) => !allowed.includes(k))) return "Außerhalb deines Ressorts";
    return true;
  },
  run: (g, p, vals) => {
    const delta = Object.fromEntries(Object.keys(vals).map((k) => [k, vals[k] - g.nation[k]]));
    const v = startVote(g, { kind: "reform", values: vals, align: reformAlign(delta), controversy: 20, by: "p", title: "Steuer- und Sozialreform" });
    return { msg: `Reform eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("mi_lobby", { label: "Lobbytermin im Hinterzimmer", cat: "geheim", minRank: 6, maxRank: 7, energie: 15, cd: 4, run: (g, p, _, out) => {
    const v = rint(2000, 6000);
    fx(p, { geld: v, schwarzgeld: v, korruption: 8, verdacht: lawActive(g, "lobby") ? 14 : 7, karma: -4 }, out, g);
    return { msg: `„Für Ihre Unterstützung.“ ${fmtEUR(v)} wechseln den Besitzer.`, tone: "neutral", sfx: "coin" };
  } });
def("mi_dienstreise", { label: "Dienstreise nach Brüssel", cat: "politik", minRank: 7, energie: 40, cd: 5, run: (g, p, _, out) => (fx(p, { ansehen: 4, netzwerk: 3, stress: 2 }, out, g), { msg: "Verhandlungen bis 2 Uhr nachts – mit Erfolg.", tone: "good" }) });
def("mi_krise", {
  label: "Empfehlung im Krisenstab", cat: "politik", ranks: [7], energie: 10,
  req: (g, p, a) => {
    const c = g.crises.find((x) => x.id === a?.cid);
    return !c ? "Krise nicht gefunden" : crisisDecider(g, c) === "p" ? "Du entscheidest selbst" : c.recommend != null ? "Schon empfohlen" : true;
  },
  run: (g, p, a) => {
    const c = g.crises.find((x) => x.id === a.cid);
    c.recommend = a.idx;
    return { msg: `Deine Empfehlung: „${D.CRISES[c.type].options[a.idx].label}“.`, tone: "neutral" };
  },
});
def("pressemitteilung", { label: "Pressemitteilung herausgeben", cat: "politik", minRank: 4, energie: 12, req: (g) => (today(g, "pm") ? "Heute schon" : true), run: (g, p, _, out) => (mark(g, "pm"), fx(p, { ansehen: 1, beliebtheit: 1 }, out, g), { msg: "Pressemitteilung verschickt.", tone: "neutral" }) });

// ---------------------------------------------------------------------
// Kanzler & Präsident
// ---------------------------------------------------------------------
def("ka_erklaerung", { label: "Regierungserklärung abgeben", cat: "politik", minRank: 8, energie: 30, cd: 10, run: (g, p, _, out) => (fx(p, { beliebtheit: 4 + (p.quals.includes("rhetorik") ? 2 : 0), ansehen: 2, erfahrung: 4 }, out, g), { msg: "Du skizzierst deine Vision. Die Opposition tobt, das Land hört zu.", tone: "good" }) });
def("ka_koalition", { label: "Koalitionsausschuss einberufen", cat: "politik", minRank: 8, energie: 25, cd: 5, run: (g, p, _, out) => ((g.nation.stability = clamp(g.nation.stability + 12)), fx(p, { stress: 4, erfahrung: 2 }, out, g), { msg: `Kompromiss gefunden. Koalitionsstabilität jetzt ${Math.round(g.nation.stability)} %.`, tone: "good" }) });
def("ka_gesetz", {
  label: (g, p, id) => `Regierungsentwurf: ${D.LAWS[id]?.name}`, cat: "politik", minRank: 8, energie: 30, cd: 3,
  req: (g, p, id) => (lawActive(g, id) ? "Bereits in Kraft" : g.votes.some((v) => v.lawId === id) ? "Wird bereits beraten" : true),
  run: (g, p, id) => {
    const v = startVote(g, { kind: "law", lawId: id, by: "p", title: D.LAWS[id].name });
    return { msg: `Regierungsentwurf eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("ka_aufheben", {
  label: (g, p, id) => `Aufhebung beantragen: ${D.LAWS[id]?.name}`, cat: "politik", minRank: 8, energie: 25, cd: 3,
  req: (g, p, id) => (!lawActive(g, id) ? "Nicht in Kraft" : g.votes.some((v) => v.lawId === id) ? "Wird bereits beraten" : true),
  run: (g, p, id) => {
    const v = startVote(g, { kind: "repeal", lawId: id, by: "p", title: `Aufhebung: ${D.LAWS[id].name}` });
    return { msg: `Aufhebung beantragt. Abstimmung am ${fmtDay(v.day)}.`, tone: "neutral", cat: "politik" };
  },
});
def("ka_reform", {
  label: "Steuer- und Sozialreform einbringen", cat: "politik", ranks: [8], energie: 30, cd: 14,
  req: (g, p, vals) => (Object.keys(vals || {}).some((k) => vals[k] !== g.nation[k]) ? true : "Keine Änderung"),
  run: (g, p, vals) => {
    const delta = Object.fromEntries(Object.keys(vals).map((k) => [k, vals[k] - g.nation[k]]));
    const v = startVote(g, { kind: "reform", values: vals, align: reformAlign(delta), controversy: 18, by: "p", title: "Steuer- und Sozialreform" });
    return { msg: `Reform eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("ka_haushalt", {
  label: "Haushaltsentwurf einbringen", cat: "politik", ranks: [8], energie: 30, cd: 14,
  req: (g, p, vals) => (Object.keys(vals || {}).some((k) => Math.abs(vals[k] - g.budget[k]) > 0.01) ? true : "Keine Änderung"),
  run: (g, p, vals) => {
    const delta = Object.fromEntries(Object.keys(vals).map((k) => [k, vals[k] - g.budget[k]]));
    const v = startVote(g, { kind: "budget", values: vals, align: reformAlign(delta), controversy: 12, by: "p", title: "Bundeshaushalt" });
    return { msg: `Haushalt eingebracht. Abstimmung am ${fmtDay(v.day)} (Prognose ${v.forecast} %).`, tone: "neutral", cat: "politik" };
  },
});
def("ka_minister", {
  label: (g, p, a) => `${fullName(person(g, a?.botId))} zum Minister für ${D.RESSORTS[a?.ressort]} ernennen`, cat: "politik", minRank: 8, energie: 15,
  req: (g, p, a) => {
    const b = person(g, a?.botId);
    if (!b || b.isPlayer) return "Person wählen";
    if (b.rank !== 6 && b.rank !== 7) return "Nur Abgeordnete oder Minister";
    if (!b.party || !g.nation.coalition.includes(b.party)) return "Nur Koalitionsabgeordnete";
    const cur = g.nation.cabinet[a.ressort];
    if (cur && person(g, cur)?.rank === 7 && cur !== b.id) return "Ressort ist besetzt – erst entlassen";
    return true;
  },
  run: (g, p, a) => {
    const b = person(g, a.botId);
    if (b.rank === 7 && b.ressort) g.nation.cabinet[b.ressort] = null;
    if (b.rank === 7) {
      b.ressort = a.ressort;
      g.nation.cabinet[a.ressort] = b.id;
    } else setRank(g, b, 7, { ressort: a.ressort });
    b.relation = clamp(b.relation + 18, -100, 100);
    return { msg: `${fullName(b)} ist jetzt Minister für ${D.RESSORTS[a.ressort]}.`, tone: "good", cat: "politik" };
  },
});
def("ka_entlassen", {
  label: (g, p, id) => `${fullName(person(g, id))} entlassen`, cat: "politik", minRank: 8, energie: 15,
  req: (g, p, id) => (person(g, id)?.rank === 7 && !person(g, id).isPlayer ? true : "Nur amtierende Ministerinnen und Minister"),
  run: (g, p, id, out) => {
    const b = person(g, id);
    setRank(g, b, 6);
    b.relation = clamp(b.relation - 40, -100, 100);
    g.nation.stability = clamp(g.nation.stability - 5);
    fx(p, { ansehen: 1, stress: 3 }, out, g);
    addNews(g, `${fullName(p)} entlässt ${fullName(b)}`, "kanalk", "neutral", "p");
    return { msg: `${fullName(b)} ist entlassen.`, tone: "neutral" };
  },
});
def("ka_vertrauensfrage", { label: "Vertrauensfrage stellen", cat: "politik", ranks: [8], energie: 30, cd: 20, run: (g, p, _, out) => {
    if (chance((g.nation.stability + 25) / 100)) {
      g.nation.stability = clamp(g.nation.stability + 30);
      fx(p, { ansehen: 4 }, out, g);
      return { msg: "Das Parlament spricht dir das Vertrauen aus.", tone: "good" };
    }
    g.nation.neuwahlDay = g.day + 14 + ((7 - weekday(g.day + 14)) % 7);
    fx(p, { ansehen: -6, stress: 10 }, out, g);
    return { msg: `Vertrauensfrage verloren. Neuwahl am ${fmtDay(g.nation.neuwahlDay)}.`, tone: "bad" };
  } });
def("krise_entscheiden", {
  label: (g, p, a) => D.CRISES[g.crises.find((c) => c.id === a?.cid)?.type]?.options[a?.idx]?.label || "Entscheiden", cat: "krise", energie: 10,
  req: (g, p, a) => {
    const c = g.crises.find((x) => x.id === a?.cid);
    return !c ? "Krise nicht gefunden" : crisisDecider(g, c) !== "p" ? "Nicht deine Entscheidung" : true;
  },
  run: (g, p, a, out) => {
    const res = resolveCrisis(g, a.cid, a.idx, true);
    if (res) out.push(...res);
    return { msg: "Entscheidung getroffen.", tone: "neutral", nolog: true };
  },
});
// Innere Sicherheit
def("pol_razzia", { label: "Großrazzia gegen Schwarzarbeit", cat: "politik", minRank: 8, energie: 20, cd: 14, desc: "Zoll und Polizei durchkämmen Baustellen und Hinterhöfe.", run: (g, p, _, out) => {
    const caught = g.bots.filter((b) => b.hidden.schwarzgeld > 0 && chance(0.6));
    for (const b of caught) {
      const fine = Math.round(b.hidden.schwarzgeld * 0.6);
      b.money -= fine;
      b.hidden.schwarzgeld = 0;
      b.hidden.verdacht = clamp(b.hidden.verdacht + 25);
      b.relation = clamp(b.relation - 15, -100, 100);
      fx(b, { stress: 15 });
      log(g, "mitspieler", `Razzia: ${fullName(b)} erwischt (${fmtEUR(fine)} Strafe).`, "bad");
    }
    g.nation.shock.sicherheit += 3;
    fx(p, { beliebtheit: 2, ansehen: 1 }, out, g);
    if (p.hidden.schwarzgeld > 0 && chance(0.25)) {
      fx(p, { verdacht: 20, ansehen: -6 }, out, g);
      addNews(g, `Ironie: Spur der Razzia führt zu ${fullName(p)}`, "beobachter", "bad", "p");
      return { msg: `Peinlich: Bei der Razzia tauchen Spuren zu dir auf. ${caught.length} weitere Fälle aufgedeckt.`, tone: "bad" };
    }
    addNews(g, "Großrazzia gegen Schwarzarbeit", "kanalk", "good");
    return { msg: `Großrazzia: ${caught.length} Mitspieler erwischt, Hunderte Verfahren eingeleitet.`, tone: "good" };
  } });
def("pol_praesenz", { label: "Polizeipräsenz erhöhen", cat: "politik", minRank: 8, energie: 15, cd: 7, run: (g, p, _, out) => ((g.nation.shock.sicherheit += 5), (g.nation.shock.zufriedenheit += chance(0.5) ? 1 : -1), fx(p, { ansehen: 1 }, out, g), { msg: "Mehr Streifen in den Innenstädten.", tone: "neutral" }) });
def("pol_ermittlung", {
  label: (g, p, id) => `Ermittlungen gegen ${fullName(person(g, id))} anordnen`, cat: "geheim", minRank: 8, energie: 20, cd: 10,
  desc: "Machtmissbrauch. Wirksam, aber gefährlich, falls es herauskommt.",
  req: (g, p, id) => (person(g, id) && id !== "p" ? true : "Ziel wählen"),
  run: (g, p, id, out) => {
    const b = person(g, id);
    b.hidden.verdacht = clamp(b.hidden.verdacht + 35);
    b.relation = clamp(b.relation - 30, -100, 100);
    fx(b, { stress: 15, ansehen: -6 });
    fx(p, { korruption: 12, verdacht: 10, karma: -10 }, out, g);
    addNews(g, `Ermittlungen gegen ${fullName(b)} – Zeitpunkt wirft Fragen auf`, "beobachter", "bad", b.id);
    return { msg: `Die Staatsanwaltschaft nimmt ${fullName(b)} ins Visier.`, tone: "neutral" };
  },
});
// Militär (Präsident)
def("mil_bereitschaft", { label: "Einsatzbereitschaft erhöhen", cat: "politik", ranks: [9], energie: 15, cd: 7, run: (g, p, _, out) => ((g.nation.bereitschaft = clamp(g.nation.bereitschaft + 6)), (g.nation.shock.spannung -= 4), (g.nation.staatskasse -= 0.8), fx(p, { ansehen: 2 }, out, g), { msg: "Übungen, Ersatzteile, Bereitschaftsdienst: Die Streitkräfte sind wachsamer.", tone: "good" }) });
def("mil_hilfe", {
  label: "Streitkräfte zur Katastrophenhilfe", cat: "politik", ranks: [9], energie: 15, cd: 5,
  req: (g) => (g.crises.some((c) => ["hochwasser", "duerre"].includes(c.type)) ? true : "Keine Naturkatastrophe aktiv"),
  run: (g, p, _, out) => {
    const c = g.crises.find((x) => ["hochwasser", "duerre"].includes(x.type));
    g.crises = g.crises.filter((x) => x.id !== c.id);
    g.nation.shock.zufriedenheit += 4;
    g.nation.staatskasse -= 0.6;
    fx(p, { beliebtheit: 6, ansehen: 3 }, out, g);
    addNews(g, `Soldatinnen und Soldaten helfen bei: ${D.CRISES[c.type].name}`, "kanalk", "good", "p");
    return { msg: `Hilfseinsatz beendet die Krise „${D.CRISES[c.type].name}“.`, tone: "good" };
  },
});
def("mil_mission", { label: "Friedensmission der Vereinten Nationen unterstützen", cat: "politik", ranks: [9], energie: 30, cd: 20, run: (g, p, _, out) => {
    g.nation.staatskasse -= 2;
    g.nation.shock.zufriedenheit -= 2;
    g.nation.shock.spannung -= 3;
    fx(p, { ansehen: 7 }, out, g);
    if (chance(0.15)) {
      fx(p, { beliebtheit: -6, stress: 10 }, out, g);
      return { msg: "Die Mission gerät in Schwierigkeiten. Kritische Fragen im Parlament.", tone: "bad" };
    }
    return { msg: "Die Weltgemeinschaft dankt. Internationales Ansehen steigt.", tone: "good" };
  } });
def("mil_manoever", { label: "Großmanöver ansetzen", cat: "politik", ranks: [9], energie: 20, cd: 10, run: (g, p, _, out) => ((g.nation.bereitschaft = clamp(g.nation.bereitschaft + 4)), (g.nation.shock.spannung += 5), fx(p, { ansehen: 2 }, out, g), { msg: "Panzerkolonnen auf der Autobahn. Ostravien protestiert.", tone: "neutral" }) });
def("mil_abruesten", { label: "Abrüstungsinitiative", cat: "politik", ranks: [9], energie: 25, cd: 20, run: (g, p, _, out) => ((g.nation.shock.spannung -= 6), (g.nation.bereitschaft = clamp(g.nation.bereitschaft - 4)), fx(p, { ansehen: 3, beliebtheit: 2 }, out, g), { msg: "Du schlägst gegenseitige Truppenreduzierung vor.", tone: "good" }) });
// Präsident
def("pr_rede", { label: "Rede an die Nation", cat: "politik", ranks: [9], energie: 30, cd: 7, run: (g, p, _, out) => (fx(p, { beliebtheit: 5 + (p.quals.includes("rhetorik") ? 3 : 0), ansehen: 2 }, out, g), (g.nation.shock.zufriedenheit += 1), { msg: "Zur besten Sendezeit sprichst du zu allen Bürgerinnen und Bürgern.", tone: "good" }) });
def("pr_staatsbesuch", { label: "Staatsbesuch", cat: "politik", ranks: [8, 9], energie: 45, cd: 5, run: (g, p, _, out) => {
    fx(p, { ansehen: 5 + (p.quals.includes("diplomatie") ? 3 : 0), stress: 5, netzwerk: 2 }, out, g);
    g.nation.shock.spannung -= p.quals.includes("diplomatie") ? 6 : 3;
    return { msg: "Roter Teppich, Ehrenformation, Wirtschaftsabkommen unterzeichnet.", tone: "good" };
  } });
def("pr_dekret", {
  label: (g, p, id) => `Per Dekret erlassen: ${D.LAWS[id]?.name}`, cat: "politik", ranks: [9], energie: 25, cd: 5,
  desc: "Sofort in Kraft, ohne Parlament. Kostet Ansehen und Koalitionsstabilität.",
  req: (g, p, id) => (lawActive(g, id) ? "Bereits in Kraft" : true),
  run: (g, p, id, out) => {
    passLaw(g, id, p);
    fx(p, { ansehen: -5, korruption: 2 }, out, g);
    g.nation.stability = clamp(g.nation.stability - 4);
    addNews(g, `Präsidialdekret: ${D.LAWS[id].name}`, "kanalk", "neutral", "p");
    return { msg: `${D.LAWS[id].name} per Dekret in Kraft gesetzt.`, tone: "good", sfx: "success" };
  },
});
def("pr_veto", {
  label: "Veto einlegen", cat: "politik", ranks: [9], energie: 15,
  req: (g, p, id) => {
    const v = g.votes.find((x) => x.id === id);
    return !v ? "Abstimmung nicht gefunden" : v.by === "p" ? "Eigener Entwurf" : v.vetoed ? "Schon gestoppt" : true;
  },
  run: (g, p, id, out) => {
    const v = g.votes.find((x) => x.id === id);
    v.vetoed = true;
    const b = person(g, v.by);
    if (b) b.relation = clamp(b.relation - 15, -100, 100);
    g.nation.stability = clamp(g.nation.stability - 3);
    fx(p, { ansehen: 1 }, out, g);
    return { msg: `Veto gegen „${v.title}“.`, tone: "neutral" };
  },
});
def("pr_notstand", {
  label: "Nationalen Notstand ausrufen", cat: "politik", ranks: [9], energie: 30, cd: 30,
  desc: "Beendet die schwerste Krise sofort mit der besten Option. Sehr umstritten.",
  req: (g) => (g.crises.some((c) => D.CRISES[c.type].scope === "national") ? true : "Keine nationale Krise"),
  run: (g, p, _, out) => {
    const c = g.crises.find((x) => D.CRISES[x.type].scope === "national");
    resolveCrisis(g, c.id, 0, true);
    fx(p, { ansehen: -6, korruption: 3, beliebtheit: -2 }, out, g);
    addNews(g, `Notstand ausgerufen: ${D.CRISES[c.type].name}`, "kanalk", "bad", "p");
    return { msg: `Notstand: Die Krise „${D.CRISES[c.type].name}“ ist unter Kontrolle.`, tone: "neutral" };
  },
});
def("pr_begnadigung", {
  label: (g, p, id) => `${fullName(person(g, id))} begnadigen`, cat: "politik", ranks: [9], energie: 15, cd: 20,
  req: (g, p, id) => (person(g, id)?.stats.skandale > 0 || person(g, id)?.hidden.verdacht > 30 ? true : "Nur Personen mit Skandal oder Ermittlungen"),
  run: (g, p, id, out) => {
    const b = person(g, id);
    b.hidden.verdacht = clamp(b.hidden.verdacht - 40);
    b.relation = clamp(b.relation + 30, -100, 100);
    fx(p, { beliebtheit: -4, korruption: 3 }, out, g);
    addNews(g, `Präsidiale Begnadigung für ${fullName(b)} sorgt für Empörung`, "beobachter", "bad", "p");
    return { msg: `${fullName(b)} ist begnadigt – und dir etwas schuldig.`, tone: "neutral" };
  },
});
def("pr_aufloesen", { label: "Bundestag auflösen (Neuwahl)", cat: "politik", ranks: [9], energie: 30, cd: 60, run: (g, p, _, out) => {
    g.nation.neuwahlDay = g.day + 14 + ((7 - weekday(g.day + 14)) % 7);
    fx(p, { ansehen: -2, stress: 5 }, out, g);
    addNews(g, `Präsident löst Bundestag auf – Neuwahl am ${fmtDay(g.nation.neuwahlDay)}`, "kanalk", "neutral", "p");
    return { msg: `Neuwahl am ${fmtDay(g.nation.neuwahlDay)}.`, tone: "neutral" };
  } });
def("pr_reform", {
  label: "Reform per Verordnung (sofort)", cat: "politik", ranks: [9], energie: 30, cd: 14,
  req: (g, p, vals) => (Object.keys(vals || {}).some((k) => vals[k] !== g.nation[k]) ? true : "Keine Änderung"),
  run: (g, p, vals) => {
    applyReform(g, vals, p);
    fx(p, { ansehen: -2 }, null, g);
    return { msg: "Reform per Verordnung in Kraft.", tone: "good", sfx: "success" };
  },
});
def("pr_haushalt", {
  label: "Haushaltsnotverordnung (sofort)", cat: "politik", ranks: [9], energie: 30, cd: 14,
  req: (g, p, vals) => (Object.keys(vals || {}).some((k) => Math.abs(vals[k] - g.budget[k]) > 0.01) ? true : "Keine Änderung"),
  run: (g, p, vals, out) => {
    applyBudget(g, vals, p);
    fx(p, { ansehen: -3 }, out, g);
    g.nation.stability = clamp(g.nation.stability - 3);
    return { msg: "Neuer Haushalt per Notverordnung in Kraft.", tone: "good", sfx: "success" };
  },
});

// ---------------------------------------------------------------------
// Leben
// ---------------------------------------------------------------------
const foodPrice = (g, f) => round2(f.geld * (crisisActive(g, "duerre") && f.vorrat ? 1.3 : 1));
// Modul 8: Aktionen an Orten in der Stadt
const wrapX = (fn) => (g, p, arg, out) => {
  const r = fn(g, arg);
  if (r.error) return { msg: r.error, tone: "bad", fail: true };
  if (r.deltas) out.push(...r.deltas);
  return { msg: r.msg || "Erledigt.", tone: r.cleared === false || r.win === false ? "bad" : "good" };
};
def("gassi", { label: (g, p) => (p.pet?.kind === "hund" ? `Gassi gehen mit ${p.pet.name}` : "Gassi gehen"), cat: "leben", minAge: 6, req: (g, p) => (p.pet?.kind === "hund" ? true : "Kein Hund"), run: wrapX((g) => petCare(g, "gassi")) });
def("handwerker_auftrag", { label: "Handwerker-Auftrag annehmen", cat: "leben", minAge: 18, desc: "Mit deinen Talenten (Handwerk) Geld verdienen.", req: (g, p) => (Object.values(p.skills || {}).reduce((s, v) => s + v, 0) >= 2 ? true : "Erst zwei Handwerk-Talentstufen lernen"), run: wrapX((g) => handwerkerAuftrag(g)) });
def("vip_party", { label: "VIP-Party besuchen", cat: "leben", minAge: 18, desc: "Dresscode: Smoking/Abendkleid oder Designer-Outfit.", run: wrapX((g) => vipParty(g)) });
def("geheimdienst", { label: "Geheimdienst-Briefing", cat: "politik", req: (g, p) => (p.rank >= 7 ? true : "Nur mit Regierungsamt"), run: wrapX((g) => geheimdienst(g)) });
def("ausschuss", { label: "Vor dem Untersuchungsausschuss aussagen", cat: "politik", req: (g, p) => (p.ausschuss ? true : "Kein Ausschuss"), run: wrapX((g) => ausschussAussagen(g)) });
// Krankenhaus Kesselbach (Notaufnahme im Ärztehaus): Zuzahlung 10 € pro Tag
def("notaufnahme", {
  label: "Krankenhaus: Notaufnahme", cat: "leben", geld: 10, cd: 2,
  desc: "Untersuchung, Infusion, eine Nacht Beobachtung. Zuzahlung 10 €.",
  req: (g, p) => (p.health < 60 ? true : "Dir fehlt nichts Ernstes"),
  run: (g, p, _, out) => {
    fx(p, { gesundheit: 25, stress: -2, energie: 10 }, out, g);
    return { msg: "Die Ärztin ist zufrieden: viel trinken, Ruhe gönnen. Es geht bergauf.", tone: "good" };
  },
});
// Pausen unterwegs: Snackautomat, Bäckerei, Powernap auf der Bank
def("pause", {
  label: (g, p, id) => PAUSE[id]?.name, cat: "leben",
  geld: (g, p, id) => PAUSE[id]?.geld || 0,
  desc: (g, p, id) => {
    const P = PAUSE[id];
    if (!P) return "";
    const n = g.today.koffein || 0;
    const t = Object.entries(koffeinEff(P, n)).map(([k, v]) => `${v > 0 ? "+" : ""}${v} ${D.STAT_LABEL?.[k] || k}`).join(" · ");
    return P.koffein && n >= 2 ? `${t} · ${n}. Kaffee heute – wirkt kaum noch` : t;
  },
  req: (g, p, id) => {
    const P = PAUSE[id];
    if (!P) return "Unbekannt";
    if (P.perDay && (g.today.naps || 0) >= P.perDay) return "Heute schon genug Nickerchen";
    if (P.koffein && (g.today.koffein || 0) >= KOFFEIN_MAX) return "Genug Kaffee für heute – dein Herz rast schon";
    if (id === "nickerchen" && p.energie >= 92) return "Du bist hellwach";
    if (P.eff.hunger && !P.eff.energie && p.hunger >= 96) return "Du bist satt";
    return true;
  },
  run: (g, p, id, out) => {
    const P = PAUSE[id];
    if (P.perDay) g.today.naps = (g.today.naps || 0) + 1;
    const n = g.today.koffein || 0;
    if (P.koffein) g.today.koffein = n + 1;
    fx(p, koffeinEff(P, n), out, g);
    if (P.koffein && n >= 3) return { msg: `${P.name}. Zu viel Koffein – du wirst nur noch zittrig, nicht wacher.`, tone: "bad" };
    return { msg: id === "nickerchen" ? "Augen zu, zwanzig Minuten durchatmen. Frisch geht es weiter." : P.koffein && n === 2 ? `${P.name}. Der dritte Kaffee wirkt nur noch halb.` : `${P.name}. Das tut gut!`, tone: "good" };
  },
});
// ---------- Stationen auf der Straße ----------
// Geldautomat: Kontoauszug drucken und offene Rechnungen direkt am Automaten überweisen
def("atm_auszug", {
  label: "Kontoauszug drucken", cat: "finanzen", free: true,
  desc: (g, p) => `Kontostand ${fmtEUR(p.money)} · ${openBills(g).length} offene Rechnung(en).`,
  req: () => true,
  run: (g, p) => ({ msg: `Kontostand: ${fmtEUR(p.money)}. Offene Rechnungen: ${openBills(g).length}${p.kredit ? `, Kredit-Rest ${fmtEUR(p.kredit.rest)}` : ""}.`, tone: "neutral", nolog: true }),
});
def("atm_ueberweisen", {
  // payBill bucht selbst ab – daher kein „geld“-Feld (sonst doppelt), Summe steht in der Beschreibung
  label: "Alle offenen Rechnungen überweisen", cat: "finanzen", free: true,
  desc: (g) => `${openBills(g).length} Rechnung(en), zusammen ${fmtEUR(round2(openBills(g).reduce((s, b) => s + billTotal(b), 0)), true)} – spart Mahngebühren.`,
  req: (g, p) => {
    const list = openBills(g);
    if (!list.length) return "Keine offenen Rechnungen";
    const sum = list.reduce((s, b) => s + billTotal(b), 0);
    return p.money < sum ? "Nicht genug Guthaben für alle" : true;
  },
  run: (g, p, _, out) => {
    let n = 0;
    for (const b of openBills(g)) {
      const r = payBill(g, b.id);
      if (!r.error) {
        n++;
        out.push(...r.deltas);
      }
    }
    return { msg: `${n} Rechnung(en) überwiesen.`, tone: "good", sfx: "coin" };
  },
});
// Briefkasten: Bewerbungsmappe oder Widerspruch per Post (wirkt wie am Laptop, nur ohne Porto-Freiheit)
def("post_einwerfen", {
  label: "Brief einwerfen (Bewerbung per Post)", cat: "karriere", energie: 4, geld: 0.95,
  desc: () => "Eine Bewerbungsmappe per Post – manche Arbeitgeber mögen das. 0,95 € Porto.",
  req: (g, p) => ((p.alter ?? 30) < 15 ? "Bewerben ab 15 Jahren" : today(g, "post") ? "Heute schon einen Brief eingeworfen" : true),
  run: (g, p, _, out) => {
    mark(g, "post");
    fx(p, { erfahrung: 1, stress: -1 }, out, g);
    p.flags.bewerbungsBonus = Math.min(15, (p.flags.bewerbungsBonus || 0) + 5);
    return { msg: "Brief eingeworfen. Deine nächste Bewerbung hat etwas bessere Chancen.", tone: "good" };
  },
});
// Mülleimer: Pfand sammeln (kurz, wenig Geld, kostet etwas Ansehen)
def("pfand_sammeln", {
  label: "Pfandflaschen aus dem Mülleimer holen", cat: "arbeit", energie: 6,
  desc: () => "Ein paar Flaschen, 0,25 € pro Stück. Nicht jeder findet das gut.",
  req: (g, p) => ((g.today.pfand || 0) >= 3 ? "Hier ist heute nichts mehr zu holen" : true),
  run: (g, p, _, out) => {
    g.today.pfand = (g.today.pfand || 0) + 1;
    const n = rint(1, 6);
    fx(p, { geld: n * 0.25, ansehen: -0.3 }, out, g);
    return { msg: `${n} Pfandflasche${n > 1 ? "n" : ""} gefunden: ${(n * 0.25).toFixed(2).replace(".", ",")} €.`, tone: "neutral", sfx: "coin" };
  },
});
// Parkbank: hinsetzen, die Enten beobachten
def("bank_sitzen", {
  label: "Auf die Bank setzen und durchatmen", cat: "leben", minAge: 3,
  desc: () => "Stress −4, Psyche +2. Eine Viertelstunde Ruhe am See.",
  req: (g, p) => ((g.today.bank || 0) >= 2 ? "Genug gesessen für heute" : true),
  run: (g, p, _, out) => {
    g.today.bank = (g.today.bank || 0) + 1;
    fx(p, { stress: -4, psyche: 2 }, out, g);
    return { msg: "Die Enten ziehen ihre Kreise. Das tut gut.", tone: "good", sit: true };
  },
});
// Schnellreise: Bus ab der Haltestelle oder Taxi; arg = { mode, to, from }
def("reisen", {
  label: (g, p, a) => (a?.mode === "bus" ? "Bus fahren" : "Taxi rufen") + (LY.byId[a?.to] ? ` · ${LY.byId[a.to].name}` : ""), cat: "leben",
  geld: (g, p, a) => travelCost(a?.mode, a?.from, a?.to)?.geld || 0,
  req: (g, p, a) => {
    if (!a || !LY.byId[a.to]) return "Ziel unbekannt";
    if (a.mode === "taxi" && (p.alter ?? 30) < 12) return "Allein Taxi fahren ab 12 Jahren";
    if ((p.alter ?? 30) < 6) return "Allein Bus fahren ab 6 Jahren – bis dahin bringen dich Mama und Papa";
    if (a.from && Math.hypot(LY.byId[a.to].x - a.from.x, LY.byId[a.to].z - a.from.z) < 12) return "Das Ziel ist gleich um die Ecke";
    return true;
  },
  run: (g, p, a) => {
    if (a.mode === "bus") {
      lifeMark(g, "bus");
      p.x ||= {};
      p.x.busTotal = (p.x.busTotal || 0) + 1;
    }
    return { msg: `${a.mode === "bus" ? "Mit dem Bus" : "Mit dem Taxi"} zu: ${LY.byId[a.to].name}.`, tone: "good", travel: a.to, nolog: true };
  },
});
def("essen", {
  label: (g, p, id) => D.FOOD[id]?.name, cat: "leben",
  energie: (g, p, id) => D.FOOD[id]?.energie || 0,
  geld: (g, p, id) => foodPrice(g, D.FOOD[id] || { geld: 0 }),
  weekday: (g, p, id) => !!D.FOOD[id]?.weekday,
  desc: (g, p, id) => D.FOOD[id]?.desc,
  req: (g, p, id) => {
    const f = D.FOOD[id];
    if (!f) return "Unbekannt";
    if (f.minAge && (p.alter ?? 30) < f.minAge) return f.tafel ? "Die Tafel-Berechtigung bekommen Erwachsene – Kinder versorgen die Eltern" : `Ab ${f.minAge} Jahren`;
    if (f.minRank != null && p.rank < f.minRank) return `Ab Rang ${D.rankName(f.minRank, p.gender)}`;
    if (f.maxRank != null && p.rank > f.maxRank) return "Nicht mehr für dich";
    if (f.needVorrat && p.vorrat < 1) return "Kein Vorrat – erst einkaufen";
    if (f.tafel && ![2, 5].includes(weekday(g.day))) return "Ausgabe nur dienstags und freitags";
    if (f.tafel && today(g, "tafel")) return "Heute schon da gewesen";
    if (f.hunger && p.hunger >= 95) return "Du bist satt";
    return true;
  },
  run: (g, p, id, out) => {
    const f = D.FOOD[id];
    if (f.tafel) mark(g, "tafel");
    if (f.needVorrat) p.vorrat -= f.needVorrat;
    fx(p, { hunger: f.hunger || 0, vorrat: f.vorrat || 0, gesundheit: f.gesundheit || 0, stress: f.stress || 0, psyche: f.psyche || 0 }, out, g);
    return { msg: f.vorrat ? `${f.name}: ${plural(f.vorrat, "Mahlzeit", "Mahlzeiten")} im Vorrat.` : `${f.name}. Satt!`, tone: "good" };
  },
});
const canRent = (g, p, hid) => {
  const H = D.HOUSING[hid];
  if (hid === "eltern") return p.familie >= 30 ? true : "Die Beziehung zu den Eltern ist zu schlecht";
  if (hid === "notunterkunft") return true;
  if (p.schufa < H.schufa) return `Vermieter verlangt Schufa ≥ ${H.schufa} (du: ${Math.round(p.schufa)})`;
  const income = monatsNetto(g, p);
  const bgOk = p.bg.status === "bewilligt" && H.kalt + H.nk <= 650 + (p.kinder ? 130 : 0);
  if (!bgOk && income < H.kalt * 3) return `Einkommensnachweis: mindestens ${fmtEUR(H.kalt * 3)} netto nötig${p.bg.status === "bewilligt" ? " (oder Miete innerhalb der Jobcenter-Grenze)" : ""}`;
  return true;
};
export { canRent };
def("wohnung_mieten", {
  label: (g, p, hid) => `Einziehen: ${D.HOUSING[hid]?.name}`, cat: "leben", energie: 30,
  geld: (g, p, hid) => (["eltern", "notunterkunft"].includes(hid) ? 0 : D.HOUSING[hid].kalt * 3 + 250),
  desc: (g, p, hid) => (["eltern", "notunterkunft"].includes(hid) ? "Kein Mietvertrag, keine Kaution." : `Kaution ${fmtEUR(D.HOUSING[hid].kalt * 3)} + Umzug 250 €. Die alte Kaution kommt zurück.`),
  req: (g, p, hid) => (p.housing === hid ? "Du wohnst schon hier" : (p.alter ?? 30) < 18 && hid !== "eltern" ? "Einen Mietvertrag kannst du erst ab 18 unterschreiben" : D.HOUSING[hid]?.buy ? "Kaufobjekt" : canRent(g, p, hid)),
  run: (g, p, hid, out) => {
    const refund = p.flags.kaution || 0;
    const sold = D.HOUSING[p.housing].buy;
    if (refund) fx(p, { geld: refund }, out, g);
    p.flags.kaution = ["eltern", "notunterkunft"].includes(hid) ? 0 : D.HOUSING[hid].kalt * 3;
    moveTo(g, p, hid);
    fx(p, { stress: 6 }, out, g);
    if (p.bg.status === "bewilligt") addMail(g, { from: "Jobcenter Kesselbach", subject: "Umzug: Neue Kosten der Unterkunft", az: p.bg.az, body: `Ihre neue Anschrift: ${p.docs.strasse}. Die Kosten der Unterkunft werden ab dem nächsten Monat angepasst (${fmtEUR(bgCalc(g, p).kdu, true)} anerkannt).` });
    return { msg: `Umzug geschafft. Neue Adresse: ${p.docs.strasse}.${refund ? ` Alte Kaution ${fmtEUR(refund)} zurück.` : ""}${sold ? " Hinweis: Deine Eigentumswohnung steht jetzt leer." : ""}`, tone: "good" };
  },
});
function financing(g, p, price, full) {
  const nk = price * 0.1;
  if (full) return { need: price + nk, loan: 0, rate: 0 };
  const ek = price * 0.2 + nk;
  const loan = price - price * 0.2;
  return { need: ek, loan, rate: Math.round(loan * 0.0052) };
}
export { financing };
const buyReq = (g, p, price, mode) => {
  const f = financing(g, p, price, mode === "bar");
  if (p.money < f.need) return `Benötigt: ${fmtEUR(f.need)} ${mode === "bar" ? "(Kaufpreis + 10 % Nebenkosten)" : "Eigenkapital (20 % + 10 % Nebenkosten)"}`;
  if (mode !== "bar") {
    if (p.schufa < 60) return "Die Bank lehnt ab: Schufa unter 60";
    if (p.rank < 3) return "Die Bank verlangt ein festes Einkommen (ab Sachbearbeiter)";
    if (f.rate > D.RANKS[p.rank].gehalt * 0.45) return `Rate ${fmtEUR(f.rate)} zu hoch für dein Einkommen`;
    if (p.flags.insolvenz && g.day - p.flags.insolvenz < 120) return "Nach der Insolvenz gibt dir keine Bank Kredit";
  }
  return true;
};
def("wohnung_kaufen", {
  label: (g, p, a) => `Kaufen: ${D.HOUSING[a?.id]?.name}`, cat: "finanzen", energie: 30,
  req: (g, p, a) => (D.HOUSING[a?.id]?.buy ? (p.props.some((x) => x.type === a.id && x.selbst) ? "Gehört dir schon" : buyReq(g, p, D.HOUSING[a.id].price, a.mode)) : "Nicht kaufbar"),
  run: (g, p, a, out) => {
    const H = D.HOUSING[a.id];
    const f = financing(g, p, H.price, a.mode === "bar");
    fx(p, { geld: -f.need, stress: 8, ansehen: 3 }, out, g);
    p.props.push({ id: uid(), type: a.id, name: H.name, value: H.price, loan: f.loan, rate: f.rate, selbst: true, miete: 0 });
    if (p.flags.kaution) {
      fx(p, { geld: p.flags.kaution }, out, g);
      p.flags.kaution = 0;
    }
    moveTo(g, p, a.id);
    if (H.renovate) p.reno = newReno();
    return { msg: `Notartermin erledigt: ${H.name} gehört dir.${f.loan ? ` Kredit ${fmtEUR(f.loan)}, Rate ${fmtEUR(f.rate)}/Monat.` : ""}`, tone: "good", sfx: "success" };
  },
});
def("immo_kaufen", {
  label: (g, p, a) => `Kapitalanlage kaufen: ${D.INVEST_PROPS[a?.id]?.name}`, cat: "finanzen", energie: 20,
  req: (g, p, a) => (D.INVEST_PROPS[a?.id] ? buyReq(g, p, D.INVEST_PROPS[a.id].price, a.mode) : "Unbekannt"),
  run: (g, p, a, out) => {
    const I = D.INVEST_PROPS[a.id];
    const f = financing(g, p, I.price, a.mode === "bar");
    fx(p, { geld: -f.need, stress: 4 }, out, g);
    p.props.push({ id: uid(), type: a.id, name: I.name, value: I.price, loan: f.loan, rate: f.rate, selbst: false, miete: I.miete });
    return { msg: `${I.name} gekauft. Mieteinnahmen ${fmtEUR(I.miete)}/Monat${f.loan ? `, Rate ${fmtEUR(f.rate)}` : ""}.`, tone: "good", sfx: "coin" };
  },
});
def("immo_verkaufen", {
  label: (g, p, id) => `Verkaufen: ${p.props.find((x) => x.id === id)?.name}`, cat: "finanzen", energie: 15,
  req: (g, p, id) => (p.props.find((x) => x.id === id) ? true : "Nicht gefunden"),
  run: (g, p, id, out) => {
    const pr = p.props.find((x) => x.id === id);
    const erloes = Math.round(pr.value * 0.94 - pr.loan);
    p.props = p.props.filter((x) => x.id !== id);
    fx(p, { geld: erloes }, out, g);
    if (pr.selbst && p.housing === pr.type) moveTo(g, p, "einzimmer");
    return { msg: `${pr.name} verkauft. Erlös nach Kredit und Maklerkosten: ${fmtEUR(erloes)}.${pr.selbst ? " Du ziehst in ein 1-Zimmer-Apartment." : ""}`, tone: "neutral", sfx: "coin" };
  },
});
// Beziehungen
def("date_app", {
  label: "Dating-App öffnen", cat: "leben", minAge: 18, energie: 12, geld: 5,
  req: (g, p) => (p.partner ? "Du bist vergeben" : g.pending.some((x) => x.ev === "date") ? "Ein Match wartet schon" : true),
  run: (g, p) => {
    if (!chance(0.5 + p.beliebtheit / 300)) return { msg: "Viele Profile, kein Match. Morgen vielleicht.", tone: "neutral" };
    const job = pick(D.PARTNER_JOBS);
    const name = `${pick(D.FIRST)} ${pick(D.LAST)}`;
    const alter = clamp(p.alter + rint(-6, 6), 19, 75);
    pushPending(g, { type: "choice", ev: "date", title: "Match!", text: `${name}, ${alter}, Beruf: ${job.label}.\n„${pick(["Ich suche jemanden, der mich zum Lachen bringt.", "Kaffee oder Wein?", "Hunde > Katzen. Diskussion erwünscht.", "Erst Wandern, dann Pizza."])}“\n\n${job.desc}`, options: [{ key: "ja", label: "Date vereinbaren" }, { key: "nein", label: "Weiterwischen" }], data: { name, alter, job: job.id } });
    return { msg: "Ein Match!", tone: "good" };
  },
});
const DATES = { spaziergang: { name: "Spaziergang am Kesselsee", geld: 0, energie: 12, level: 5 }, kino: { name: "Kinoabend", geld: 28, energie: 12, level: 8 }, restaurant: { name: "Essen gehen", geld: 65, energie: 15, level: 12, hunger: 55 }, wochenende: { name: "Wochenende zu zweit", geld: 320, energie: 25, level: 22 } };
export { DATES };
def("partner_date", {
  label: (g, p, k) => DATES[k]?.name, cat: "leben", energie: (g, p, k) => DATES[k]?.energie || 0, geld: (g, p, k) => DATES[k]?.geld || 0,
  req: (g, p) => (!p.partner ? "Kein Partner" : today(g, "date") ? "Heute schon Zeit zusammen verbracht" : true),
  run: (g, p, k, out) => {
    mark(g, "date");
    const d = DATES[k];
    p.partner.level = clamp(p.partner.level + d.level);
    fx(p, { stress: -6, psyche: 4, hunger: d.hunger || 0 }, out, g);
    return { msg: `${d.name} mit ${p.partner.name}. Beziehung jetzt ${Math.round(p.partner.level)} %.`, tone: "good" };
  },
});
def("partner_zusammen", {
  label: "Zusammenziehen", cat: "leben", minAge: 18, energie: 20,
  req: (g, p) => (!p.partner ? "Kein Partner" : p.partner.zusammen ? "Wohnt schon bei dir" : p.partner.level < 60 ? "Beziehung mindestens 60 %" : ["notunterkunft", "eltern", "wg"].includes(p.housing) ? "Deine Wohnung ist zu klein" : true),
  run: (g, p, _, out) => {
    p.partner.zusammen = true;
    p.partner.level = clamp(p.partner.level + 10);
    fx(p, { psyche: 6, stress: 2 }, out, g);
    return { msg: `${p.partner.name} zieht ein und übernimmt 40 % der Miete.${p.bg.status === "bewilligt" ? " Achtung: Das Jobcenter prüft jetzt eine Bedarfsgemeinschaft." : ""}`, tone: "good" };
  },
});
def("partner_antrag", {
  label: "Heiratsantrag (Ring 1.500 €)", cat: "leben", energie: 20, geld: 1500,
  minAge: 18,
  req: (g, p) => (!p.partner ? "Kein Partner" : p.partner.verheiratet ? "Ihr seid verheiratet" : p.partner.verlobt ? "Ihr seid schon verlobt – jetzt Hochzeit feiern" : p.partner.level < 80 ? "Beziehung mindestens 80 %" : p.partner.days < 20 ? "Ihr kennt euch noch keine 20 Tage" : true),
  run: (g, p, _, out) => {
    if (chance(p.partner.level / 100)) {
      p.partner.verlobt = g.day;
      fx(p, { psyche: 12, stress: -6 }, out, g);
      return { msg: `${p.partner.name} sagt JA! Ihr seid verlobt – die Hochzeit feiert ihr im Standesamt (Rathaus).`, tone: "good", sfx: "success", say: { text: "Ja! Ja, ich will dich heiraten!", gender: p.partner.gender || "w", alter: p.partner.alter } };
    }
    p.partner.level = clamp(p.partner.level - 20);
    fx(p, { psyche: -8, stress: 8 }, out, g);
    return { msg: `${p.partner.name} braucht noch Zeit. Peinliche Stille.`, tone: "bad" };
  },
});
def("partner_trennen", {
  label: "Beziehung beenden", cat: "leben",
  req: (g, p) => (p.partner ? true : "Kein Partner"),
  run: (g, p, _, out) => {
    const n = p.partner.name;
    if (p.partner.verheiratet) {
      p.docs.familienstand = "geschieden";
      issueBill(g, p, { from: "Kanzlei Stein & Partner", title: "Scheidungskosten", amount: 2800, dueIn: 30 });
    }
    p.partner = null;
    fx(p, { psyche: -8, stress: 6 }, out, g);
    if (p.rank >= 5) addNews(g, `Trennung bei ${fullName(p)}`, "blitz", "neutral", "p");
    return { msg: `Du trennst dich von ${n}.`, tone: "bad" };
  },
});
const daheim = (p) => p.housing === "eltern";
const ZEIT_ELTERN = (a) => (a < 3 ? "Kuscheln, Fläschchen, Gute-Nacht-Lied – Mama und Papa sind ganz verliebt in dich." : a < 6 ? "Bilderbuch vorlesen, zusammen Pfannkuchen backen, Toben im Wohnzimmer." : a < 13 ? "Spieleabend mit der Familie – Papa verliert beim Mensch-ärgere-dich-nicht." : a < 18 ? "Abendessen mit der Familie. Ihr redet über Schule, Freunde und Zukunftspläne." : "Ein ruhiger Abend mit den Eltern. Kaffee, Kuchen, gut gemeinte Ratschläge.");
def("familie_besuch", {
  label: (g, p) => (daheim(p) ? "Zeit mit den Eltern verbringen" : "Eltern besuchen"), cat: "leben", energie: (g, p) => (daheim(p) ? 8 : 15),
  req: (g) => (today(g, "familie") ? "Heute schon" : true),
  run: (g, p, _, out) => (mark(g, "familie"), fx(p, { familie: 8, psyche: 5, stress: -6, hunger: daheim(p) ? 0 : 30 }, out, g), { msg: daheim(p) ? ZEIT_ELTERN(p.alter ?? 30) : "Kaffee, Kuchen, gut gemeinte Ratschläge.", tone: "good" }),
});
def("familie_anruf", { label: "Eltern anrufen", cat: "leben", minAge: 6, energie: 3, req: (g, p) => (daheim(p) ? "Du wohnst doch bei deinen Eltern" : today(g, "anruf") ? "Heute schon" : true), run: (g, p, _, out) => (mark(g, "anruf"), fx(p, { familie: 3, psyche: 1 }, out, g), { msg: "„Isst du auch genug?“", tone: "neutral" }) });
def("familie_geld", {
  label: (g, p) => ((p.alter ?? 30) < 18 ? "Eltern um etwas Extra-Taschengeld bitten" : "Eltern um Geld bitten"), cat: "leben", minAge: 6, energie: 5, cd: 30,
  req: (g, p) => (p.familie < 50 ? "Dafür ist das Verhältnis zu schlecht" : true),
  run: (g, p, _, out) => {
    const a = p.alter ?? 30;
    if (a < 18) {
      const t = rint(5, 10 + a * 2);
      fx(p, { geld: t, familie: -3 }, out, g);
      return { msg: `Mama steckt dir ${fmtEUR(t)} zu. „Aber nicht alles für Süßigkeiten ausgeben!“`, tone: "good", sfx: "coin" };
    }
    const v = rint(150, 500);
    fx(p, { geld: v, familie: -8, psyche: -2 }, out, g);
    return { msg: `Deine Eltern überweisen ${fmtEUR(v)}. „Aber nur dieses eine Mal.“`, tone: "good", sfx: "coin" };
  },
});
def("kind_zeit", {
  label: (g, p) => (p.kids?.length ? `Zeit mit ${p.kids.length === 1 ? p.kids[0].vorname : "den Kindern"}` : "Zeit mit dem Kind"), cat: "leben", energie: 20,
  req: (g, p) => (!p.kinder && !p.kids?.length ? "Kein Kind" : today(g, "kind") ? "Heute schon" : true),
  run: (g, p, _, out) => {
    mark(g, "kind");
    fx(p, { psyche: 6, stress: -4, familie: 2 }, out, g);
    lifeMark(g, "beziehung");
    const k = p.kids?.length ? pick(p.kids) : null;
    if (!k) return { msg: "Spielplatz, Eis, Gutenachtgeschichte.", tone: "good" };
    k.rel = clamp((k.rel || 60) + 6, 0, 100);
    const what = k.alter < 2 ? "Füttern, wickeln, in den Schlaf wiegen" : k.alter < 6 ? "Sandkasten, Bilderbuch, Gutenachtgeschichte" : k.alter < 13 ? "Hausaufgaben helfen und Fußball im Park" : k.alter < 18 ? "Langes Gespräch und die erste Fahrstunde auf dem Parkplatz" : "Kaffee zusammen und Pläne fürs Leben";
    return { msg: `${what} mit ${k.vorname} (${k.alter}).`, tone: "good", say: k.alter >= 2 ? { text: k.alter < 13 ? "Das war so schön! Nochmal!" : "Danke, dass du immer für mich da bist.", gender: k.gender, alter: k.alter } : null };
  },
});
// Freizeit
def("akt", {
  label: (g, p, id) => D.ACTIVITIES[id]?.name, cat: "leben",
  energie: (g, p, id) => D.ACTIVITIES[id]?.energie || 0,
  geld: (g, p, id) => (id === "arzt" && (lawActive(g, "pflege") || (p.alter ?? 30) < 18) ? 0 : D.ACTIVITIES[id]?.geld || 0),
  desc: (g, p, id) => D.ACTIVITIES[id]?.desc,
  req: (g, p, id) => {
    const a = D.ACTIVITIES[id];
    if (!a) return "Unbekannt";
    if (a.minAge && (p.alter ?? 30) < a.minAge) return a.days ? "Allein verreisen ab 18 Jahren" : `Ab ${a.minAge} Jahren`;
    if (a.needGym && !p.gym) return "Erst Mitglied werden";
    if (["kneipe", "casino", "party"].includes(id) && (p.alter ?? 30) < 18) return "Ab 18 Jahren";
    if (a.needTherapie && p.therapie?.status !== "aktiv") return p.therapie?.status === "wartet" ? `Therapieplatz ab ${fmtDay(p.therapie.ab)}` : "Erst einen Therapieplatz suchen";
    if (today(g, "akt_" + id)) return "Heute schon gemacht";
    return true;
  },
  run: (g, p, id, out) => {
    const a = D.ACTIVITIES[id];
    mark(g, "akt_" + id);
    fx(p, a.eff, out, g);
    let extra = "";
    if (a.days) {
      p.blockedUntil = g.day + a.days;
      p.blockReason = id === "urlaub" ? "Im Urlaub" : "Auf Kurzurlaub";
      if (p.rank >= 7 && g.crises.length) {
        fx(p, { beliebtheit: -15, ansehen: -6 }, out, g);
        addNews(g, `Urlaub mitten in der Krise: ${fullName(p)} am Strand fotografiert`, "blitz", "bad", "p");
        extra = " Die Presse zerreißt dich: Urlaub mitten in der Krise!";
      }
    }
    if (id === "kneipe" && p.rank >= 4 && chance(0.08)) {
      fx(p, { beliebtheit: -5, ansehen: -4 }, out, g);
      p.stats.skandale++;
      addNews(g, `Peinliche Fotos: ${fullName(p)} nach dem Kneipenabend`, "blitz", "bad", "p");
      extra = " Am nächsten Morgen kursieren peinliche Fotos.";
    }
    if (id === "arzt" && p.blockedUntil <= g.day && p.health < 40) {
      extra = " Krankschreibung für zwei Tage.";
      p.blockedUntil = g.day + 2;
      p.blockReason = "Krankgeschrieben";
    }
    const name = id === "arzt" && (p.alter ?? 30) < 15 ? "Mit Mama oder Papa bei der Kinderärztin" : a.name;
    return { msg: `${name}.${extra}`, tone: extra ? "bad" : "good" };
  },
});
def("gym_abo", { label: (g, p) => (p.gym ? "Fitnessstudio kündigen" : "Mitglied im Fitnessstudio werden (29 €/Monat)"), cat: "leben", minAge: 16, free: true, run: (g, p) => ((p.gym = !p.gym), { title: p.gym ? "Fitnessstudio: Mitglied" : "Fitnessstudio gekündigt", msg: p.gym ? "Willkommen bei FitPoint Kesselbach! 29 € im Monat, Training ab jetzt im Studio." : "Mitgliedschaft gekündigt.", tone: "neutral" }) });
def("haftpflicht", { label: (g, p) => (p.flags.haftpflicht ? "Haftpflicht kündigen" : "Haftpflichtversicherung abschließen (5,90 €/Monat)"), cat: "finanzen", free: true, run: (g, p) => ((p.flags.haftpflicht = !p.flags.haftpflicht), { msg: p.flags.haftpflicht ? "Haftpflicht abgeschlossen." : "Haftpflicht gekündigt.", tone: "neutral" }) });
def("therapie_suchen", {
  label: "Psychotherapieplatz suchen", cat: "leben", minAge: 15, energie: 10,
  desc: (g) => `Wartezeit derzeit etwa ${lawActive(g, "pflege") ? "1–2" : "3–6"} Wochen.`,
  req: (g, p) => (p.therapie ? "Bereits gesucht" : true),
  run: (g, p) => {
    const w = lawActive(g, "pflege") ? rint(7, 14) : rint(20, 42);
    p.therapie = { status: "wartet", ab: g.day + w };
    return { msg: `Nach 23 Anrufen: Erstgespräch am ${fmtDay(g.day + w)}.`, tone: "neutral" };
  },
});
def("hobby", {
  label: (g, p, id) => D.HOBBIES[id]?.name, cat: "leben",
  energie: (g, p, id) => D.HOBBIES[id]?.energie || 0, geld: (g, p, id) => D.HOBBIES[id]?.geld || 0,
  desc: (g, p, id) => `${D.HOBBIES[id].desc} Passiv: ${D.HOBBIES[id].passiv}.${D.HOBBIES[id].beitrag ? ` Beitrag ${D.HOBBIES[id].beitrag} €/Monat.` : ""}`,
  req: (g, p, id) => (!D.HOBBIES[id] ? "Unbekannt" : (p.alter ?? 30) < (D.HOBBIES[id].minAge || 0) ? (id === "garten" ? "Einen Schrebergarten pachten kannst du erst ab 18" : `Ab ${D.HOBBIES[id].minAge} Jahren`) : today(g, "hobby_" + id) ? "Heute schon geübt" : true),
  run: (g, p, id, out) => {
    mark(g, "hobby_" + id);
    const H = D.HOBBIES[id];
    const h = (p.hobbies[id] = p.hobbies[id] || { lvl: 0, xp: 0 });
    h.xp++;
    let up = false;
    if (h.xp >= 4 + h.lvl && h.lvl < 10) {
      h.xp = 0;
      h.lvl++;
      up = true;
    }
    const f = 1 + h.lvl * 0.08;
    const eff = Object.fromEntries(Object.entries(H.eff).map(([k, v]) => [k, v * f]));
    fx(p, eff, out, g);
    return { msg: `${H.name}${up ? ` – Stufe ${h.lvl} erreicht!` : ""}`, tone: "good", sfx: up ? "levelup" : undefined };
  },
});
def("lotto", {
  label: "Lottoschein 6 aus 49 (2 Felder)", cat: "finanzen", geld: 3.1,
  desc: "Ziehung jeden Samstag. Jackpot-Chance 1 : 140.000 pro Feld.",
  req: (g, p) => ((p.flags.lotto || 0) >= 5 ? "Maximal fünf Scheine pro Woche" : true),
  run: (g, p) => {
    p.flags.lotto = (p.flags.lotto || 0) + 1;
    return { msg: `Lottoschein abgegeben (${p.flags.lotto} diese Woche).`, tone: "neutral" };
  },
});
def("social_post", {
  label: (g, p, t) => ({ sachlich: "Sachlicher Post", provokant: "Provokanter Post", emotional: "Emotionaler Post" })[t], cat: "leben", minAge: 13, energie: 8,
  req: (g) => (today(g, "post") ? "Heute schon gepostet" : true),
  run: (g, p, t, out) => {
    mark(g, "post");
    const s = Math.max(1, p.rank) * 40;
    if (t === "sachlich") fx(p, { ansehen: 1, beliebtheit: 0.5, followers: s }, out, g);
    else if (t === "emotional") fx(p, { beliebtheit: 2, followers: s * 2 }, out, g);
    else if (chance(0.5)) fx(p, { beliebtheit: 4, followers: s * 6 }, out, g);
    else {
      fx(p, { beliebtheit: -5, ansehen: -2, followers: s }, out, g);
      return { msg: "Der Post geht nach hinten los. Shitstorm.", tone: "bad" };
    }
    return { msg: "Post abgesetzt.", tone: "good" };
  },
});

// ---------------------------------------------------------------------
// Finanzen
// ---------------------------------------------------------------------
def("bill_pay", { label: "Rechnung bezahlen", cat: "finanzen", free: true, req: (g, p, id) => (g.bills.find((b) => b.id === id && !b.paid) ? true : "Bereits bezahlt"), run: (g, p, id, out) => {
    const r = payBill(g, id);
    if (r.error) return { msg: r.error, tone: "bad", nolog: true };
    out.push(...r.deltas);
    return { msg: r.msg, tone: "good", nolog: true, sfx: "coin" };
  } });
def("lastschrift", { label: (g, p, k) => (p.lastschrift[k] ? "Lastschrift widerrufen" : "Lastschrift erteilen"), cat: "finanzen", free: true, run: (g, p, k) => ((p.lastschrift[k] = !p.lastschrift[k]), { msg: p.lastschrift[k] ? "Lastschriftmandat erteilt: künftige Rechnungen werden automatisch abgebucht." : "Lastschrift widerrufen.", tone: "neutral" }) });
def("aktie_kaufen", {
  label: (g, p, a) => `${a?.qty}× ${D.STOCKS[a?.sym]?.name} kaufen`, cat: "finanzen",
  geld: (g, p, a) => round2((g.market.stocks[a?.sym]?.price || 0) * (a?.qty || 0) + D.ORDER_FEE),
  req: (g, p, a) => {
    if (!a || !D.STOCKS[a.sym] || !(a.qty > 0)) return "Ungültige Order";
    const cost = g.market.stocks[a.sym].price * a.qty + D.ORDER_FEE;
    if (p.money < cost) return "Aktien nur vom Guthaben, nicht aus dem Dispo";
    if (isWeekend(g.day)) return "Börse am Wochenende geschlossen";
    return true;
  },
  run: (g, p, a) => {
    const price = g.market.stocks[a.sym].price;
    const h = (p.portfolio[a.sym] = p.portfolio[a.sym] || { qty: 0, avg: 0, lastBuy: 0 });
    h.avg = round2((h.avg * h.qty + price * a.qty) / (h.qty + a.qty));
    h.qty += a.qty;
    h.lastBuy = g.day;
    if (p.rank >= 7 && g.votes.some((v) => v.by === "p" && D.LAWS[v.lawId]?.stocks?.[a.sym] > 0)) fx(p, { verdacht: 4 }, null, g);
    return { msg: `Order ausgeführt: ${a.qty} × ${D.STOCKS[a.sym].name} zu ${fmtEUR(price, true)}.`, tone: "neutral", cat: "finanzen" };
  },
});
def("aktie_verkaufen", {
  label: (g, p, a) => `${a?.qty}× ${D.STOCKS[a?.sym]?.name} verkaufen`, cat: "finanzen",
  req: (g, p, a) => (!a || !p.portfolio[a.sym] || p.portfolio[a.sym].qty < a.qty || !(a.qty > 0) ? "So viele Anteile hast du nicht" : isWeekend(g.day) ? "Börse am Wochenende geschlossen" : true),
  run: (g, p, a, out) => {
    const h = p.portfolio[a.sym];
    const price = g.market.stocks[a.sym].price;
    const gain = (price - h.avg) * a.qty;
    const frei = Math.max(0, 1000 - (p.flags.sparerFrei || 0));
    const taxable = Math.max(0, gain - frei);
    if (gain > 0) p.flags.sparerFrei = (p.flags.sparerFrei || 0) + Math.min(gain, frei);
    const tax = round2(taxable * 0.26375);
    const net = round2(price * a.qty - D.ORDER_FEE - tax);
    h.qty -= a.qty;
    if (h.qty <= 0) delete p.portfolio[a.sym];
    fx(p, { geld: net }, out, g);
    return { msg: `Verkauft: ${a.qty} × ${D.STOCKS[a.sym].name}. ${gain >= 0 ? "Gewinn" : "Verlust"} ${fmtEUR(gain, true)}${tax ? `, Abgeltungsteuer ${fmtEUR(tax, true)}` : ""}.`, tone: gain >= 0 ? "good" : "bad", cat: "finanzen", sfx: "coin" };
  },
});
// Kreditrahmen: nach Rang ODER nach echtem Netto (etwa 8 Monatsnetto), je nachdem was höher ist
export const kreditLimit = (g, p) => Math.max([1500, 3000, 6000, 15000, 20000, 40000, 60000, 80000, 100000, 120000][p.rank] || 0, Math.floor((monatsNetto(g, p) * 8) / 1000) * 1000);
def("kredit_aufnehmen", {
  label: (g, p, amt) => `Ratenkredit über ${fmtEUR(amt)}`, cat: "finanzen", energie: 5,
  desc: (g, p, amt) => `Rate ${fmtEUR(Math.round(amt * 0.0448))}/Monat (7,2 % effektiv, ca. 24 Monate).`,
  req: (g, p, amt) => (p.kredit ? "Erst den laufenden Kredit tilgen" : p.schufa < 50 ? "Abgelehnt: Schufa unter 50" : monatsNetto(g, p) < 400 && p.bg.status !== "bewilligt" ? "Abgelehnt: kein regelmäßiges Einkommen" : p.flags.insolvenz && g.day - p.flags.insolvenz < 120 ? "Abgelehnt: Insolvenz" : amt > kreditLimit(g, p) ? `Betrag zu hoch für dein Einkommen (bis ${fmtEUR(kreditLimit(g, p))})` : true),
  run: (g, p, amt, out) => {
    p.kredit = { rest: amt, rate: Math.round(amt * 0.0448), start: g.day };
    fx(p, { geld: amt, schufa: -3 }, out, g);
    return { msg: `Kredit ausgezahlt: ${fmtEUR(amt)}.`, tone: "neutral", sfx: "coin" };
  },
});
def("kredit_tilgen", {
  label: "Kredit vollständig tilgen", cat: "finanzen",
  geld: (g, p) => (p.kredit ? Math.round(p.kredit.rest) : 0),
  req: (g, p) => (!p.kredit ? "Kein Kredit" : p.money < p.kredit.rest ? "Nicht genug Guthaben" : true),
  run: (g, p, _, out) => {
    p.kredit = null;
    fx(p, { schufa: 4 }, out, g);
    return { msg: "Kredit getilgt. Schufa verbessert sich.", tone: "good" };
  },
});
def("sm_kaufen", {
  label: (g, p, a) => `Kaufen: ${D.BLACKMARKET[a?.item]?.name}`, cat: "geheim",
  geld: (g, p, a) => D.BLACKMARKET[a?.item]?.geld || 0,
  desc: (g, p, a) => D.BLACKMARKET[a?.item]?.desc,
  req: (g, p, a) => {
    if (!p.flags.schwarzmarkt) return "Kein Kontakt zum Schwarzmarkt";
    const it = D.BLACKMARKET[a?.item];
    if (!it) return "Unbekannt";
    if (p.money < it.geld) return "Nur gegen Bargeld";
    if (a.item === "kompromat" && !a.target) return "Ziel wählen";
    if (a.item === "diplom" && p.hidden.fakeDiplom) return "Hast du schon";
    if (a.item === "konto" && p.flags.auslandskonto) return "Hast du schon";
    return true;
  },
  run: (g, p, a, out) => {
    const it = D.BLACKMARKET[a.item];
    p.flags.smUsed = true;
    fx(p, it.eff, out, g);
    if (a.item === "zeugnis") p.flags.zeugnis = true;
    if (a.item === "diplom") p.hidden.fakeDiplom = true;
    if (a.item === "vermittlung") p.flags.schwarzBoost = g.day + 7;
    if (a.item === "follower") {
      p.followers += 8000;
      p.flags.botFollower = true;
      if (g.election.reg) g.election.campaign = Math.min(45, g.election.campaign + 5);
    }
    if (a.item === "kompromat") p.hidden.kompromat = [...new Set([...(p.hidden.kompromat || []), a.target])];
    if (a.item === "konto") p.flags.auslandskonto = true;
    if (a.item === "pillen" && p.hidden.sucht > 60) fx(p, { gesundheit: -10, psyche: -8 }, out, g);
    return { msg: `„K.“ übergibt dir: ${it.name}. Niemand hat etwas gesehen.`, tone: "neutral" };
  },
});
def("kompromat_nutzen", {
  label: (g, p, a) => `${a?.mode === "erpressen" ? "Unter Druck setzen" : "Veröffentlichen"}: ${fullName(person(g, a?.botId))}`, cat: "geheim", energie: 15,
  req: (g, p, a) => (p.hidden.kompromat?.includes(a?.botId) ? true : "Kein Material"),
  run: (g, p, a, out) => {
    const b = person(g, a.botId);
    p.hidden.kompromat = p.hidden.kompromat.filter((x) => x !== a.botId);
    if (a.mode === "erpressen") {
      const v = Math.round(Math.min(Math.max(b.money * 0.08, 500), 50000));
      b.money -= v;
      b.relation = clamp(b.relation - 50, -100, 100);
      fx(p, { geld: v, schwarzgeld: v, korruption: 10, verdacht: 10, karma: -12 }, out, g);
      return { msg: `${fullName(b)} zahlt ${fmtEUR(v)} für dein Schweigen.`, tone: "neutral" };
    }
    fx(b, { beliebtheit: -12, ansehen: -10, stress: 20 });
    b.stats.skandale++;
    b.relation = clamp(b.relation - 60, -100, 100);
    fx(p, { verdacht: 5, karma: -5 }, out, g);
    addNews(g, `Enthüllung: ${b.hidden.geheimnis || "Vorwürfe gegen " + fullName(b)}`, "beobachter", "bad", b.id);
    if (b.rank >= 4 && chance(0.4)) setRank(g, b, b.rank - 1);
    return { msg: `Das Material über ${fullName(b)} ist öffentlich.`, tone: "neutral" };
  },
});

// ---------------------------------------------------------------------
// Mitspieler
// ---------------------------------------------------------------------
def("bot_kontakt", {
  label: (g, p, id) => `Kontakt pflegen: ${fullName(person(g, id))}`, cat: "mitspieler", minAge: 14, energie: 12,
  req: (g, p, id) => (today(g, "kontakt_" + id) ? "Heute schon" : person(g, id) ? true : "Unbekannt"),
  run: (g, p, id, out) => {
    mark(g, "kontakt_" + id);
    const b = person(g, id);
    const d = rint(3, 9) + (b.rank <= p.rank ? 2 : 0);
    b.relation = clamp(b.relation + d, -100, 100);
    fx(p, { netzwerk: 0.6 + b.rank * 0.15, psyche: 1 }, out, g);
    return { msg: `Gespräch mit ${fullName(b)} (Beziehung +${d}).`, tone: "good" };
  },
});
def("bot_kritik", {
  label: (g, p, id) => `Öffentlich kritisieren: ${fullName(person(g, id))}`, cat: "mitspieler", minAge: 16, energie: 15,
  req: (g, p, id) => (today(g, "kritik_" + id) ? "Heute schon" : true),
  run: (g, p, id, out) => {
    mark(g, "kritik_" + id);
    const b = person(g, id);
    fx(b, { beliebtheit: -4, stress: 4 });
    b.relation = clamp(b.relation - 15, -100, 100);
    fx(p, { ansehen: -1, beliebtheit: 1 }, out, g);
    return { msg: `Du kritisierst ${fullName(b)} scharf. Das gibt Schlagzeilen.`, tone: "neutral" };
  },
});
def("bot_hilfe", {
  label: (g, p, id) => `${fullName(person(g, id))} beim Antrag helfen`, cat: "mitspieler", minAge: 18, energie: 18,
  req: (g, p, id) => (p.rank < 2 ? "Dafür fehlt dir noch das Wissen" : person(g, id)?.bg.status === "nachforderung" ? true : "Kein offener Antrag mit Nachforderung"),
  run: (g, p, id, out) => {
    const b = person(g, id);
    b.bg.status = "pruefung";
    b.bg.decisionDay = g.day + rint(2, 5);
    b.bg.errors = [];
    b.relation = clamp(b.relation + 20, -100, 100);
    fx(p, { karma: 3, beliebtheit: 1 }, out, g);
    return { msg: `Ihr füllt gemeinsam die fehlenden Felder aus. ${fullName(b)} ist dir sehr dankbar.`, tone: "good" };
  },
});

// ---------------------------------------------------------------------
// Lebensjahre: Kindheit, Schule, Ausbildung, Studium, Alter
// Jede Handlung zählt für die Pflicht-Missionen des Lebensjahres.
// ---------------------------------------------------------------------
const once = (key) => (g) => (today(g, key) ? "Heute schon gemacht" : true);
const lifeDef = (id, o) =>
  def(id, {
    cat: "leben", ...o,
    req: (g, p, arg) => {
      const r = once("life_" + id)(g);
      if (r !== true) return r;
      return o.req2 ? o.req2(g, p, arg) : true;
    },
    run: (g, p, arg, out) => {
      mark(g, "life_" + id);
      const r = o.run2(g, p, arg, out) || {};
      if (!r.fail) lifeMark(g, id);
      return r;
    },
  });
lifeDef("laufen_lernen", {
  label: "Laufen üben", maxAge: 2, energie: 8, desc: "Erst krabbeln, dann an der Hand, dann ganz allein ein paar Schritte.",
  run2: (g, p, _, out) => {
    fx(p, { health: 2, psyche: 2 }, out, g);
    const n = (p.life?.done?.laufen_lernen || 0) + 1;
    return { msg: n >= 2 ? "Geschafft! Die ersten eigenen Schritte – Mama und Papa jubeln." : "Wackelig, aber tapfer: Du ziehst dich am Sofa hoch und machst zwei Schritte.", tone: "good", sfx: "coin" };
  },
});
lifeDef("sprechen_lernen", {
  label: "Wörter lernen", maxAge: 4, energie: 6, desc: "Mama, Papa, Ball, Hund – jedes neue Wort ist ein kleines Fest.",
  run2: (g, p, _, out) => {
    fx(p, { bildung: 2, psyche: 1 }, out, g);
    return { msg: pick(["„Mama!“ – das erste Wort. Alle sind gerührt.", "„Ball!“ – und gleich noch „Hund!“ hinterher.", "Du sprichst schon kleine Sätze: „Ich auch Eis!“"]), tone: "good" };
  },
});
lifeDef("spielen", {
  label: "Spielen im Park", maxAge: 11, energie: 10, desc: "Schaukeln, Sandkasten, Fangen spielen mit anderen Kindern.",
  run2: (g, p, _, out) => {
    fx(p, { psyche: 4, health: 2, stress: -4, beliebtheit: 1 }, out, g);
    return { msg: "Du tobst über den Spielplatz am Kesselsee und findest neue Spielkameraden.", tone: "good" };
  },
});
lifeDef("kita_tag", {
  label: "Kita-Tag", minAge: 2, maxAge: 5, energie: 12, weekday: true, desc: "Morgenkreis, Zählen, Basteln in der Kita „Kesselkinder“.",
  run2: (g, p, arg, out) => {
    fx(p, { bildung: 2, psyche: 2, beliebtheit: 1 }, out, g);
    const r = arg?.schule;
    if (r) return { msg: `Kita-Tag geschafft! Im Morgenkreis hast du ${r.correct} von ${r.total} Aufgaben richtig gezählt.`, tone: "good" };
    return { msg: pick(["In der Kita gebastelt: ein Laternen-Igel für zu Hause.", "Morgenkreis, Lieder, Matschhose – ein voller Kita-Tag.", "Du hast heute mit Emil die größte Sandburg der Kita gebaut."]), tone: "good" };
  },
});
// Schule: Ergebnis vom Aufgabenblatt (Unterricht, Klassenarbeit, Prüfung) – ohne 3D-Welt nach Wissen simuliert
const schulKind = (p) => inSchool(p) || inOberstufe(p);
function schulErgebnis(g, p, arg, art, n, fach) {
  const k = klasseOf(p);
  return arg?.schule || simulateQuiz(p, fach || (art === "arbeit" ? arbeitFach(g.day, k, formOf(p)) : fachHeute(g.day, k, formOf(p))), k, n, art);
}
const noteTone = (n) => (n <= 2 ? "good" : n <= 4 ? "neutral" : "bad");
lifeDef("schultag", {
  label: (g, p) => (p.alter < 10 ? "Grundschule besuchen" : inOberstufe(p) ? "Oberstufe besuchen" : p.alter < 16 || inSchool(p) ? "Schulunterricht besuchen" : "Oberstufe / Berufsschule"), minAge: 6, maxAge: 20, energie: 15, weekday: true,
  desc: (g, p) => (schulKind(p) ? `Heute ${FACH[fachHeute(g.day, klasseOf(p), formOf(p))].name} in ${klassenName(klasseOf(p))}: zuhören, Aufgaben im Heft, an der Tafel vorrechnen.` : "Mathe, Deutsch, Sachkunde – Hausaufgaben inklusive."),
  run2: (g, p, arg, out) => {
    if (!schulKind(p)) {
      fx(p, { bildung: 2, stress: 2, beliebtheit: 1 }, out, g);
      return { msg: pick(["Ein Schultag mit Mathe und Sport. In der Pause gab es Streit um den Fußball.", "Deutsch-Diktat überstanden, Bio war spannend.", "Heute Projekttag: Klimaschutz in Kesselbach."]), tone: "neutral" };
    }
    const r = schulErgebnis(g, p, arg, "muendlich", 5);
    const note = noteFor(r.correct, r.total, true);
    recordGrade(p, r.fach, note, "muendlich");
    fx(p, { bildung: note <= 2 ? 3 : note <= 4 ? 2 : 1, stress: 2, psyche: note <= 2 ? 2 : note >= 5 ? -2 : 0, beliebtheit: 1 }, out, g);
    const pause = pick(["In der Pause gab es Streit um den Fußball.", "In der Pause hast du dein Pausenbrot geteilt.", "Die große Pause war viel zu kurz.", "Nach der Stunde: Sport in der Turnhalle."]);
    return { title: `${FACH[r.fach]?.name || "Unterricht"} · ${klassenName(klasseOf(p))}`, msg: `${r.correct} von ${r.total} Aufgaben richtig – mündliche Note ${note} (${NOTE_WORT[note]}). ${pause}`, tone: noteTone(note) };
  },
});
lifeDef("hausaufgaben", {
  label: "Hausaufgaben machen", minAge: 6, maxAge: 20, energie: 8, desc: (g, p) => (schulKind(p) ? `Drei Aufgaben in ${FACH[fachHeute(g.day, klasseOf(p), formOf(p))].name} am Schreibtisch zu Hause.` : "Am Schreibtisch zu Hause, gern auch mit Laptop."),
  run2: (g, p, arg, out) => {
    if (!schulKind(p)) {
      fx(p, { bildung: 2, stress: 1 }, out, g);
      return { msg: "Hausaufgaben erledigt. Die nächste Klassenarbeit kann kommen.", tone: "good" };
    }
    const r = schulErgebnis(g, p, arg, "haus", 3);
    const note = noteFor(r.correct, r.total, true);
    recordGrade(p, r.fach, note, "haus");
    fx(p, { bildung: r.correct >= 2 ? 2 : 1, stress: 1 }, out, g);
    return { title: "Hausaufgaben erledigt", msg: `${FACH[r.fach]?.name || "Hausaufgaben"}: ${r.correct} von ${r.total} richtig. ${r.correct === r.total ? "Die Lehrkraft wird zufrieden sein." : "Morgen wird verglichen – aus Fehlern lernt man."}`, tone: r.correct >= 2 ? "good" : "neutral" };
  },
});
lifeDef("schul_lernen", {
  label: (g, p) => (inSchool(p) || inOberstufe(p) ? `Für die Arbeit lernen (${FACH[arbeitFach(g.day, klasseOf(p), formOf(p))].short})` : "Für die Schule lernen"), minAge: 7, maxAge: 20, energie: 8,
  desc: (g, p) => (inSchool(p) || inOberstufe(p) ? `Übungsblatt mit vier Aufgaben in ${FACH[arbeitFach(g.day, klasseOf(p), formOf(p))].name} – ohne Note, aber mit Lösungen. Wer gelernt hat, geht ruhiger in die nächste Klassenarbeit.` : "Am Schreibtisch üben."),
  req2: (g, p) => (inSchool(p) || inOberstufe(p) ? true : "Nur während der Schulzeit"),
  run2: (g, p, arg, out) => {
    const S = ensureSchule(p);
    const k = klasseOf(p);
    const r = arg?.schule || simulateQuiz(p, arbeitFach(g.day, k, formOf(p)), k, 4, "haus");
    S.gelernt = g.day;
    fx(p, { bildung: r.correct >= 3 ? 2 : 1, stress: -1 }, out, g);
    const f = FACH[r.fach]?.name || "Übung";
    return { title: `Gelernt · ${f}`, msg: `Übungsblatt: ${r.correct} von ${r.total} richtig. ${r.correct === r.total ? "Du fühlst dich gut vorbereitet." : "Die Lösungen hast du dir genau angeschaut – beim nächsten Mal sitzt es."}`, tone: r.correct >= 3 ? "good" : "neutral" };
  },
});
lifeDef("klassenarbeit", {
  label: (g, p) => (klasseOf(p) === 4 && inSchool(p) ? "Abschlussarbeit der Grundschule" : "Klassenarbeit schreiben"), minAge: 6, maxAge: 20, energie: 14, weekday: true,
  desc: (g, p) => (schulKind(p) ? `${FACH[arbeitFach(g.day, klasseOf(p), formOf(p))].name}, ${klasseOf(p) <= 2 ? 5 : 6} Aufgaben, Note 1–6. Hausaufgaben und Unterricht helfen.` : `Erfolgschance ${Math.round(examChance(p) * 100)} % (Bildung und Hausaufgaben helfen)`),
  run2: (g, p, arg, out) => {
    if (!schulKind(p)) {
      if (Math.random() > examChance(p)) {
        fx(p, { stress: 6, psyche: -3 }, out, g);
        return { msg: "Nicht bestanden – eine Fünf. Mehr lernen und morgen nachschreiben.", tone: "bad", fail: true };
      }
      fx(p, { bildung: 3, psyche: 3 }, out, g);
      return { msg: `Bestanden mit Note ${pick(["1", "2", "2", "3", "3"])}!`, tone: "good", sfx: "levelup" };
    }
    const k = klasseOf(p);
    const r = schulErgebnis(g, p, arg, "arbeit", k <= 2 ? 5 : 6);
    const note = noteFor(r.correct, r.total);
    const S = recordGrade(p, r.fach, note, "arbeit");
    S.arbeiten = (S.arbeiten || 0) + 1;
    // Wer vorher gelernt hat, geht ruhiger in die Arbeit
    const gelernt = S.gelernt != null && g.day - S.gelernt <= 2;
    if (gelernt) S.gelernt = null;
    fx(p, note <= 2 ? { bildung: 4, psyche: 4 } : note <= 4 ? { bildung: 2, psyche: 1, stress: gelernt ? 0 : 2 } : { bildung: 1, psyche: -4, stress: gelernt ? 2 : 5 }, out, g);
    let tip = note <= 2 ? `Super – das gibt Lob von der Lehrkraft.${gelernt ? " Das Lernen hat sich gelohnt!" : ""}` : note <= 4 ? "Bestanden. Mit Hausaufgaben und Lernen wird es besser." : "Das war nichts. Mehr üben, sonst ist die Versetzung in Gefahr.";
    // „Blauer Brief“: Die Schule warnt die Eltern, wenn die Versetzung gefährdet ist (einmal pro Schuljahr)
    if (inSchool(p) && note >= 5 && !S.blauerBrief && versetzungGefaehrdet(p)) {
      S.blauerBrief = true;
      const liste = gefaehrdeteFaecher(p).map(([f, n]) => `${FACH[f]?.name || f}: ${n === 6 ? "ungenügend" : "mangelhaft"}`).join("\n");
      addMail(g, { from: schuleVon(p), subject: "Mitteilung: Versetzung gefährdet", important: true, kind: "blauerbrief", body: `Liebe Erziehungsberechtigte,\n\nwir müssen Ihnen mitteilen, dass die Versetzung von ${p.vorname} in die nächste Klasse gefährdet ist. Derzeitiger Leistungsstand:\n\n${liste}\n\nMit regelmäßigen Hausaufgaben, Mitarbeit im Unterricht und gezieltem Lernen vor den Klassenarbeiten ist eine Verbesserung bis zum Zeugnis noch möglich. Gern stehen wir für ein Gespräch zur Verfügung.\n\nMit freundlichen Grüßen\nKlassenleitung, ${klassenName(klasseOf(p))}` });
      log(g, "leben", "Blauer Brief von der Schule: Die Versetzung ist gefährdet.", "bad");
      fx(p, { stress: 4, psyche: -2 }, out, g);
      tip += " Die Schule hat einen blauen Brief nach Hause geschickt!";
    }
    return { title: `Klassenarbeit · ${FACH[r.fach]?.name || ""}`, msg: `${r.correct} von ${r.total} Punkten – Note ${note} (${NOTE_WORT[note]}). ${tip}`, tone: noteTone(note), sfx: note <= 2 ? "levelup" : note >= 5 ? "fail" : "tap" };
  },
});
function examChance(p) {
  const hw = p.life?.done?.hausaufgaben || 0;
  return clamp(0.45 + (p.bildung || 0) / 160 + hw * 0.08, 0.35, 0.95);
}
lifeDef("abschlusspruefung", {
  label: (g, p) => (eduN(p.edu?.level) < 3 ? "Prüfung zur Mittleren Reife" : "Abiturprüfung"), minAge: 15, maxAge: 25, energie: 20, weekday: true,
  desc: () => "Mathematik, Deutsch, Englisch – 9 Aufgaben. Bestanden ab Note 4.",
  req2: (g, p) => {
    const n = eduN(p.edu?.level);
    if (n >= 4) return "Abitur oder Ausbildung schon erreicht";
    if (n === 3 && klasseOf(p) <= 10) return "Mittlere Reife schon bestanden";
    if (n < 3 && klasseOf(p) < 10) return `Erst in Klasse 10 (du bist in ${klassenName(klasseOf(p))})`;
    if (n === 3 && klasseOf(p) < 12 && p.alter < 18) return "Das Abitur gibt es erst am Ende der Oberstufe (Jahrgang 12/13)";
    return true;
  },
  run2: (g, p, arg, out) => {
    p.edu ||= { level: "keine", fach: null };
    const abi = eduN(p.edu.level) >= 3;
    const r = arg?.schule || simulateQuiz(p, "mathe", klasseOf(p), 9, "pruefung");
    const note = noteFor(r.correct, r.total);
    for (const [f, [c, t]] of Object.entries(r.byFach || {})) if (t) recordGrade(p, f, noteFor(c, t), "arbeit");
    if (note >= 5) {
      fx(p, { stress: 8, psyche: -4 }, out, g);
      return { title: "Prüfung nicht bestanden", msg: `${r.correct} von ${r.total} Punkten – Note ${note}. Nicht aufgeben: An einem anderen Tag gibt es einen Nachtermin.`, tone: "bad", fail: true, sfx: "fail" };
    }
    const lvl = abi ? "abitur" : "realschule";
    if (eduN(p.edu.level) < eduN(lvl)) p.edu.level = lvl;
    fx(p, { bildung: 6, psyche: 5, ansehen: 2 }, out, g);
    return { title: "Prüfung bestanden!", msg: `${r.correct} von ${r.total} Punkten – Note ${note} (${NOTE_WORT[note]}). Neuer Abschluss: ${EDU[p.edu.level].name}.`, tone: "good", sfx: "levelup" };
  },
});
lifeDef("schuelerpraktikum", {
  label: "Schülerpraktikum im Rathaus", minAge: 13, maxAge: 17, energie: 16, weekday: true, desc: "Zwei Wochen Verwaltung schnuppern – Kopierer inklusive.",
  run2: (g, p, _, out) => {
    fx(p, { bildung: 3, netzwerk: 2, erfahrung: 2 }, out, g);
    return { msg: "Praktikum im Rathaus: Du durftest sogar bei einer Ratssitzung zuschauen.", tone: "good" };
  },
});
lifeDef("nebenjob", {
  label: "Schülerjob: Regale einräumen", minAge: 13, maxAge: 17, energie: 18, desc: "Zwei Stunden im Getränkemarkt, 14 € pro Stunde (Jugendarbeitsschutz beachtet).",
  run2: (g, p, _, out) => {
    fx(p, { geld: 28, stress: 3, erfahrung: 1 }, out, g);
    return { msg: "Zwei Stunden Leergut sortiert und Regale eingeräumt: +28 € Taschengeld.", tone: "good", sfx: "coin" };
  },
});
lifeDef("ausbildung_tag", {
  label: (g, p) => (p.edu?.lernt ? `Ausbildung: ${FAECHER[p.edu.lernt.fach] || "Beruf"} (${p.edu.lernt.tage}/${p.edu.lernt.ziel} Tage)` : "Ausbildung beginnen"), minAge: 16, energie: 18, weekday: true,
  desc: "Berufsschule und Betrieb. Nach der Ausbildung: Abschluss und passende Berufe.",
  req2: (g, p) => (p.edu?.lernt && p.edu.lernt.art !== "ausbildung" ? "Du studierst gerade" : eduN(p.edu?.level) >= 5 && !p.edu?.lernt ? "Schon eine abgeschlossene Ausbildung oder höher" : true),
  run2: (g, p, fach, out) => studyDay(g, p, "ausbildung", fach, out),
});
lifeDef("studium_tag", {
  label: (g, p) => (p.edu?.lernt ? `Studium: ${FAECHER[p.edu.lernt.fach] || "Fach"} (${p.edu.lernt.tage}/${p.edu.lernt.ziel} Tage)` : "Studium beginnen"), minAge: 17, energie: 18, weekday: true,
  desc: "Vorlesungen, Seminare, Prüfungen. Bachelor → Master → Promotion.",
  req2: (g, p) => (eduN(p.edu?.level) < 4 ? "Erst das Abitur machen" : p.edu?.lernt && p.edu.lernt.art === "ausbildung" ? "Du machst gerade eine Ausbildung" : eduN(p.edu?.level) >= 8 ? "Höchster Abschluss erreicht" : true),
  run2: (g, p, fach, out) => studyDay(g, p, "studium", fach, out),
});
function studyDay(g, p, art, fach, out) {
  p.edu ||= { level: "keine", fach: null };
  if (!p.edu.lernt) {
    const f = fach && FAECHER[fach] ? fach : p.edu.fach || (art === "ausbildung" ? "verwaltung" : "bwl");
    const next = art === "ausbildung" ? "ausbildung" : eduN(p.edu.level) < 6 ? "bachelor" : eduN(p.edu.level) < 7 ? "master" : "promotion";
    p.edu.lernt = { art, fach: f, ziel: { ausbildung: 24, bachelor: 30, master: 20, promotion: 24 }[next], tage: 0, abschluss: next };
  }
  const L = p.edu.lernt;
  L.tage += 1;
  fx(p, { bildung: 1, stress: 2, erfahrung: 1 }, out, g);
  if (L.tage >= L.ziel) {
    p.edu.level = L.abschluss;
    p.edu.fach = L.fach;
    p.edu.lernt = null;
    fx(p, { bildung: 8, ansehen: 4, psyche: 6 }, out, g);
    return { msg: `Abschluss geschafft: ${EDU[p.edu.level].name} in ${FAECHER[p.edu.fach]}! Passende Berufe sind jetzt freigeschaltet.`, tone: "good", sfx: "levelup" };
  }
  return { msg: `${art === "ausbildung" ? "Ausbildungstag" : "Studientag"} ${L.tage}/${L.ziel} in ${FAECHER[L.fach]}.`, tone: "neutral" };
}
lifeDef("arztcheck", {
  label: (g, p) => ((p.alter ?? 30) < 15 ? "Vorsorge beim Kinderarzt (U-Untersuchung)" : "Gesundheits-Check beim Hausarzt"), energie: 8,
  desc: (g, p) => ((p.alter ?? 30) < 15 ? "Mit Mama oder Papa zur Kinderärztin: wiegen, messen, abhören, Impfpass prüfen." : "Blutdruck, Blutwerte, ein ehrliches Gespräch. Von der Krankenkasse bezahlt."),
  run2: (g, p, _, out) => {
    fx(p, { health: 5, stress: -2 }, out, g);
    if ((p.alter ?? 30) < 15) return { msg: "Die Kinderärztin ist zufrieden: „Kerngesund und gut gewachsen – weiter so!“ Zur Belohnung gibt es einen Aufkleber.", tone: "good" };
    return { msg: p.alter >= 70 ? "Die Ärztin ist zufrieden: „Weiter so – Bewegung und Gesellschaft halten jung.“" : "Check-up ohne Befund. Gut, dass du hingegangen bist.", tone: "good" };
  },
});
lifeDef("rente_beantragen", {
  label: "Rente beantragen", minAge: 63, energie: 10, desc: "Antrag bei der Rentenversicherung (Bürgeramt im Rathaus).",
  req2: (g, p) => (p.rente ? "Rente läuft bereits" : true),
  run2: (g, p, _, out) => {
    p.rente = Math.round(clamp(900 + (p.erfahrung || 0) * 4 + eduN(p.edu?.level) * 90, 900, 3400));
    fx(p, { stress: -10, psyche: 5 }, out, g);
    return { msg: `Rentenbescheid: ${fmtEUR(p.rente)} pro Monat. Zeit für das, was wirklich zählt.`, tone: "good", sfx: "coin" };
  },
});
lifeDef("testament", {
  label: "Testament beim Notar", minAge: 18, energie: 10, geld: 120, desc: "Nachlass regeln, Erben bestimmen – die Dynastie geht weiter.",
  run2: (g, p, _, out) => {
    p.flags.testament = g.day;
    fx(p, { stress: -4 }, out, g);
    return { msg: "Testament beim Notar hinterlegt. Dein Erbe ist geregelt.", tone: "good" };
  },
});
lifeDef("memoiren", {
  label: "Lebenserinnerungen schreiben", minAge: 50, energie: 10, desc: "Ein Kapitel deines Lebens für Kinder und Enkel.",
  run2: (g, p, _, out) => {
    fx(p, { psyche: 4, stress: -3 }, out, g);
    return { msg: "Ein neues Kapitel deiner Memoiren: „Wie alles in Kesselbach begann …“", tone: "good" };
  },
});

// ---------------------------------------------------------------------
// Beruf: bewerben, arbeiten, Beförderung, Gehalt, Kollegen, kündigen
// (frei wählbar – alternativ Bürgergeld beim Jobcenter beantragen)
// ---------------------------------------------------------------------
const jobOf = (p) => currentJob(p);
def("job_bewerben", {
  label: (g, p, id) => `Bewerben: ${JOB[id] ? jobTitle(JOB[id], p.gender) : "Beruf"}`, cat: "beruf", energie: 10,
  desc: (g, p, id) => (JOB[id] ? `Einstieg ${fmtEUR(jobBrutto(JOB[id], 0))}–${fmtEUR(jobBrutto(JOB[id], 4))} brutto · Chance ${Math.round(applyChance(p, JOB[id]) * 100)} %` : ""),
  req: (g, p, id) => {
    const j = JOB[id];
    if (!j) return "Unbekannter Beruf";
    if (p.job?.id === id) return "Du arbeitest schon in diesem Beruf";
    // Praktikum, Sachbearbeitung und Ämter sind schon eine Vollzeitstelle (nur ein Gehalt)
    if (p.rank >= 2) return `Du bist schon ${rankTitle(g, p)} – eine zweite Vollzeitstelle geht nicht`;
    if ((p.cd["bew_" + id] || 0) > g.day) return `Neue Bewerbung ab ${fmtDay(p.cd["bew_" + id])}`;
    return jobReq(j, p);
  },
  run: (g, p, id, out) => {
    const j = JOB[id];
    if (Math.random() > applyChance(p, j)) {
      p.cd["bew_" + id] = g.day + 3;
      fx(p, { stress: 3, psyche: -2 }, out, g);
      return { msg: `Absage für ${jobTitle(j, p.gender)}: „Leider haben wir uns für eine/n andere/n Bewerber/in entschieden.“ In drei Tagen kannst du es erneut versuchen.`, tone: "bad", fail: true };
    }
    const old = jobOf(p);
    p.job = newJob(j, p, g.day);
    if (p.bg?.status === "bewilligt") p.bg.needsVM = true;
    fx(p, { psyche: 6, stress: -3, ansehen: 2 }, out, g);
    lifeMark(g, "arbeit");
    const boss = p.job.team[0];
    return { msg: `Zusage! ${old ? `Du kündigst als ${jobTitle(old, p.gender)} und ` : "Du "}startest als ${jobLabel(p)} (${fmtEUR(jobSalary(p))} brutto). Chef/in: ${boss.vorname} ${boss.nachname}.`, tone: "good", sfx: "levelup" };
  },
});
export function applyChance(p, j) {
  const fit = j.faecher ? (j.faecher.includes(p.edu?.fach) ? 0.18 : 0) : 0.08;
  return clamp(0.42 + (p.bildung || 0) / 260 + (p.ansehen || 0) / 400 + fit + (p.quals?.includes("bewerbung") ? 0.1 : 0) + (wearing(p, "business") || wearing(p, "luxus") ? 0.08 : 0) - (p.health < 35 ? 0.1 : 0), 0.2, 0.95);
}
def("job_arbeiten", {
  label: (g, p) => (jobOf(p) ? `Arbeiten: ${jobLabel(p)}` : "Arbeiten"), cat: "beruf", energie: 24,
  desc: (g, p) => (p.job ? `${zeitText(jobOf(p), true)} · Leistung ${Math.round(p.job.perf)} % · ${plural(p.job.levelDays, "Tag", "Tage")} auf dieser Stufe` : ""),
  req: (g, p) => {
    if (!jobOf(p)) return "Kein Job";
    if (today(g, "job_arbeiten")) return "Heute schon gearbeitet";
    const w = workWindow(jobOf(p), g.day, Number.isFinite(g.clock) ? g.clock : 7);
    return w.ok ? true : w.why;
  },
  run: (g, p, _, out) => {
    mark(g, "job_arbeiten");
    const j = jobOf(p);
    const J = p.job;
    const w = workWindow(j, g.day, Number.isFinite(g.clock) ? g.clock : 7);
    const late = w.ok && w.late > 10 ? w.late : 0;
    J.days += 1;
    J.levelDays += 1;
    J.monthDays = (J.monthDays || 0) + 1;
    J.lastWork = g.day;
    const team = J.team.reduce((a, k) => a + k.rel, 0) / J.team.length;
    J.perf = clamp(J.perf + rint(2, 6) + (p.stress > 75 ? -3 : 0) + (team > 30 ? 1 : 0) - (late ? Math.min(8, 2 + Math.round(late / 20)) : 0), 0, 100);
    if (late) J.team[0].rel = clamp(J.team[0].rel - (late > 45 ? 4 : 2), -100, 100);
    fx(p, { stress: 4, erfahrung: 1, bildung: 0.3 }, out, g);
    lifeMark(g, "arbeiten");
    const k = pick(J.team.slice(1));
    const ps = promoStatus(p);
    const z = jobZeit(j);
    const lateTxt = late ? `${late} Minuten zu spät – ${J.team[0].vorname} ${J.team[0].nachname} hat es bemerkt (Leistung sinkt). ` : "";
    return { msg: `${lateTxt}Arbeitstag als ${jobLabel(p)} bis ${fmtHour(z.bis)} Uhr. ${pick([`${k.vorname} bringt dir einen Kaffee mit.`, `Viel zu tun, aber ${k.vorname} hilft dir.`, `Besprechung mit ${J.team[0].vorname} – du hast einen guten Eindruck gemacht.`, "Ruhiger Tag, du kommst gut voran."])}${ps.ok ? " Du könntest jetzt nach einer Beförderung fragen!" : ""}`, tone: "neutral" };
  },
});
def("job_befoerderung", {
  label: "Beförderung ansprechen", cat: "beruf", energie: 8,
  desc: (g, p) => (jobOf(p) ? (promoStatus(p).ok ? `Nächste Stufe: ${jobOf(p).lv[p.job.level + 1]}` : promoStatus(p).why) : ""),
  req: (g, p) => (!jobOf(p) ? "Kein Job" : promoStatus(p).ok ? true : promoStatus(p).why),
  run: (g, p, _, out) => {
    const J = p.job;
    const boss = J.team[0];
    if (boss.rel < -20 && chance(0.6)) {
      J.perf = clamp(J.perf - 6, 0, 100);
      return { msg: `${boss.vorname} ${boss.nachname} lehnt ab: „Arbeiten Sie erst an Ihrer Einstellung.“ (Verhältnis zur Chefin/zum Chef verbessern!)`, tone: "bad", fail: true };
    }
    J.level += 1;
    J.levelDays = 0;
    J.perf = clamp(J.perf - 8, 0, 100);
    fx(p, { ansehen: 4, psyche: 6, stress: 3 }, out, g);
    return { msg: `Befördert! Du bist jetzt ${jobLabel(p)} – ${fmtEUR(jobSalary(p))} brutto im Monat.`, tone: "good", sfx: "levelup" };
  },
});
def("job_gehalt", {
  label: "Gehaltserhöhung verhandeln", cat: "beruf", energie: 6, cd: 30,
  desc: (g, p) => (p.job ? `Bisher +${p.job.raise || 0} % · Chance steigt mit Leistung und gutem Draht zum Chef` : ""),
  req: (g, p) => (!jobOf(p) ? "Kein Job" : p.job.levelDays < 5 ? "Erst ein paar Tage arbeiten" : true),
  run: (g, p, _, out) => {
    const J = p.job;
    const c = clamp(0.2 + J.perf / 160 + J.team[0].rel / 200, 0.05, 0.85);
    if (Math.random() > c) {
      fx(p, { stress: 3 }, out, g);
      return { msg: `${J.team[0].vorname}: „Dieses Jahr ist leider kein Budget da.“`, tone: "bad", fail: true };
    }
    const r = rint(3, 8);
    J.raise = (J.raise || 0) + r;
    fx(p, { psyche: 4 }, out, g);
    return { msg: `Gehaltserhöhung: +${r} %! Neues Gehalt ${fmtEUR(jobSalary(p))} brutto.`, tone: "good", sfx: "coin" };
  },
});
def("job_kuendigen", {
  label: "Kündigen", cat: "beruf", energie: 0,
  req: (g, p) => (jobOf(p) ? true : "Kein Job"),
  run: (g, p, _, out) => {
    const t = jobLabel(p);
    p.job = null;
    fx(p, { stress: -6, psyche: -2 }, out, g);
    return { msg: `Gekündigt: Du bist nicht mehr ${t}. Neue Stelle suchen oder Bürgergeld beantragen.`, tone: "neutral" };
  },
});
// Kollegen und Vorgesetzte: [kollegeId, art]
const TALK = {
  smalltalk: { n: "Smalltalk", rel: [3, 8], e: 3, say: ["Na, wie war dein Wochenende?", "Hast du das Spiel gestern gesehen?", "Puh, Montag. Kaffee?"] },
  kaffee: { n: "Kaffee ausgeben", rel: [6, 12], e: 2, geld: 3, say: ["Oh, danke! Das hab ich gebraucht.", "Du bist die Beste! Ähm, der Beste.", "Nächstes Mal geht er auf mich."] },
  lob: { n: "Loben", rel: [4, 10], e: 2, say: ["Danke, das freut mich wirklich.", "Echt? Das hat bisher niemand bemerkt.", "Schön, dass das jemand sieht."] },
  hilfe: { n: "Bei der Arbeit helfen", rel: [5, 10], e: 8, perf: 2, say: ["Super, mit dir geht's doppelt so schnell.", "Danke, ich schulde dir was!", "Du hast mir den Tag gerettet."] },
  laestern: { n: "Über andere lästern", rel: [-14, -6], e: 2, perf: -1, say: ["Hm. Das sag ich lieber niemandem weiter …", "So redest du also über Kollegen?", "Na ja, ganz unrecht hast du nicht."] },
};
export const TALK_KINDS = TALK;
def("kollege_reden", {
  label: (g, p, arg) => {
    const [kid, art] = arg || [];
    const k = p.job?.team.find((x) => x.id === kid);
    return `${TALK[art]?.n || "Reden"}${k ? " mit " + k.vorname : ""}`;
  },
  cat: "beruf", energie: (g, p, arg) => TALK[arg?.[1]]?.e || 3, geld: (g, p, arg) => TALK[arg?.[1]]?.geld || 0,
  req: (g, p, arg) => {
    const [kid, art] = arg || [];
    if (!p.job?.team.some((x) => x.id === kid)) return "Kein Kollege";
    if (!TALK[art]) return "Unbekannt";
    if (today(g, "talk_" + kid)) return "Heute schon gesprochen";
    return true;
  },
  run: (g, p, arg, out) => {
    const [kid, art] = arg;
    mark(g, "talk_" + kid);
    const k = p.job.team.find((x) => x.id === kid);
    const T = TALK[art];
    const d = rint(T.rel[0], T.rel[1]) * (k.mood === "launisch" ? 0.7 : 1);
    k.rel = clampRel(k.rel + Math.round(d));
    if (T.perf) p.job.perf = clamp(p.job.perf + T.perf, 0, 100);
    if (art === "laestern") {
      // Rivalität: Die Person, über die gelästert wird, erfährt es manchmal
      const other = pick(p.job.team.filter((x) => x.id !== kid));
      if (other && chance(0.4)) other.rel = clampRel(other.rel - 12);
    }
    fx(p, { stress: art === "laestern" ? 1 : -2, netzwerk: d > 0 ? 0.5 : 0 }, out, g);
    lifeMark(g, "freunde");
    const status = k.rel >= 60 ? "Freundschaft" : k.rel <= -40 ? "Rivalität" : k.rel >= 25 ? "gutes Verhältnis" : k.rel <= -10 ? "angespannt" : "neutral";
    return { msg: `${k.vorname} ${k.nachname}: „${pick(T.say)}“ (${status})`, tone: d >= 0 ? "good" : "bad", say: { text: pick(T.say), gender: k.gender, alter: k.alter } };
  },
});

// ---------------------------------------------------------------------
// Hochzeit, Kinder, Bekanntschaften (Passanten)
// ---------------------------------------------------------------------
def("hochzeit", {
  label: (g, p, k) => (k === "gross" ? "Große Hochzeitsfeier (8.000 €)" : "Standesamtliche Hochzeit (600 €)"), cat: "leben", minAge: 18, energie: 30,
  geld: (g, p, k) => (k === "gross" ? 8000 : 600),
  desc: "Standesamt im Rathaus, Familie und Freunde – der schönste Tag.",
  req: (g, p) => (!p.partner ? "Kein Partner" : p.partner.verheiratet ? "Ihr seid schon verheiratet" : !p.partner.verlobt ? "Erst ein Heiratsantrag" : true),
  run: (g, p, k, out) => {
    p.partner.verheiratet = true;
    p.partner.level = clamp(p.partner.level + 15);
    p.docs.familienstand = "verheiratet";
    fx(p, { psyche: k === "gross" ? 18 : 12, stress: -12, beliebtheit: k === "gross" ? 6 : 3, ansehen: 2, familie: 10 }, out, g);
    lifeMark(g, "beziehung");
    if (p.rank >= 4) addNews(g, `Hochzeitsglocken bei ${fullName(p)}`, "blitz", "good", "p");
    return { msg: `Ihr habt geheiratet! ${k === "gross" ? "Mit Band, Torte und 80 Gästen am Kesselsee." : "Im Standesamt Kesselbach, danach Kaffee und Kuchen."} Familienstand: verheiratet.`, tone: "good", sfx: "levelup", say: { text: "Ja, ich will!", gender: p.partner.gender || "w", alter: p.partner.alter } };
  },
});
def("kinderwunsch", {
  label: "Ein Kind bekommen", cat: "leben", minAge: 18, maxAge: 55, energie: 10,
  desc: "Nach etwa drei Wochen ist das Baby da. Kosten: Kita, Kleidung, Schule.",
  req: (g, p) => (!p.partner ? "Erst eine Beziehung" : !p.partner.zusammen ? "Erst zusammenziehen" : p.partner.level < 65 ? "Beziehung mindestens 65 %" : p.partner.baby ? "Das Baby ist schon unterwegs" : (p.kids?.length || p.kinder || 0) >= 5 ? "Fünf Kinder sind genug" : true),
  run: (g, p, _, out) => {
    p.partner.baby = { due: g.day + 21 };
    fx(p, { psyche: 8, stress: 4 }, out, g);
    lifeMark(g, "beziehung");
    return { msg: `Ihr erwartet ein Baby! Geburtstermin: ${fmtDay(g.day + 21)}.`, tone: "good", sfx: "success" };
  },
});
def("kontakt_date", {
  label: (g, p, arg) => {
    const c = p.contacts?.[arg?.[0]];
    return `${DATE_SPOTS_A[arg?.[1]]?.name || "Date"}${c ? " mit " + c.vorname : ""}`;
  },
  cat: "leben", energie: (g, p, arg) => DATE_SPOTS_A[arg?.[1]]?.energie || 8, geld: (g, p, arg) => DATE_SPOTS_A[arg?.[1]]?.geld || 0,
  req: (g, p, arg) => {
    const c = p.contacts?.[arg?.[0]];
    if (!c) return "Unbekannt";
    if (!DATE_SPOTS_A[arg?.[1]]) return "Unbekannt";
    if ((p.alter ?? 30) < 6) return "Verabreden kannst du dich ab 6 Jahren";
    if (arg[1] === "restaurant" && (p.alter ?? 30) < 14) return "Abendessen zu zweit ab 14 Jahren";
    if (today(g, "kdate_" + c.cid)) return "Heute schon getroffen";
    if (c.rel < 15) return "Erst besser kennenlernen";
    return true;
  },
  run: (g, p, arg, out) => {
    const c = p.contacts[arg[0]];
    const d = DATE_SPOTS_A[arg[1]];
    mark(g, "kdate_" + c.cid);
    const romantic = canRomanceA(p, c);
    c.rel = clamp(c.rel + d.rel, -100, 100);
    if (romantic) c.flirt = clamp(c.flirt + d.flirt, 0, 100);
    c.dates = (c.dates || 0) + 1;
    if (p.partner?.cid === c.cid) p.partner.level = clamp(p.partner.level + d.rel);
    fx(p, { stress: -5, psyche: 4, hunger: d.hunger || 0 }, out, g);
    lifeMark(g, romantic ? "beziehung" : "freunde");
    return { msg: `${d.name} mit ${c.vorname}. ${romantic ? `Flirt ${Math.round(c.flirt)} %` : `Freundschaft ${Math.round(c.rel)}`}`, tone: "good", say: { text: pick(d.say), gender: c.gender, alter: c.alter } };
  },
});
def("kontakt_partner", {
  label: (g, p, cid) => `${p.contacts?.[cid]?.vorname || "Kontakt"} fragen, ob ihr zusammen sein wollt`, cat: "leben", energie: 6,
  req: (g, p, cid) => {
    const c = p.contacts?.[cid];
    if (!c) return "Unbekannt";
    if (p.partner) return "Du bist schon vergeben";
    if (!canRomanceA(p, c)) return "Nur Freundschaft möglich";
    if (c.flirt < 60 || c.rel < 50) return `Erst mehr Dates (Flirt ${Math.round(c.flirt)}/60, Sympathie ${Math.round(c.rel)}/50)`;
    return true;
  },
  run: (g, p, cid, out) => {
    const c = p.contacts[cid];
    if (!chance(0.55 + c.flirt / 250)) {
      c.flirt = clamp(c.flirt - 8, 0, 100);
      return { msg: `${c.vorname} braucht noch Zeit.`, tone: "bad", fail: true, say: { text: "Ich mag dich … aber lass uns nichts überstürzen.", gender: c.gender, alter: c.alter } };
    }
    c.partner = true;
    p.partner = { name: c.name, alter: c.alter, gender: c.gender, job: D.PARTNER_JOBS[c.name.length % D.PARTNER_JOBS.length].id, level: 55, days: 0, cid: c.cid };
    fx(p, { psyche: 10, stress: -6 }, out, g);
    lifeMark(g, "beziehung");
    return { msg: `Ihr seid jetzt ein Paar: ${c.name}!`, tone: "good", sfx: "success", say: { text: "Ja! Ich bin so glücklich.", gender: c.gender, alter: c.alter } };
  },
});
