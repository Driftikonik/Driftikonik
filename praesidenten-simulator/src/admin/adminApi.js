// =====================================================================
//  Admin-API: alle Eingriffe in den Spielzustand an einer Stelle.
//  Wird nur von der Admin-Konsole (src/admin/) benutzt, nie vom Spielfeld.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "../data.js";
import { clamp, round2, pick, uid, fmtEUR, fmtNum, nextWeekday } from "../util.js";
import {
  person, everyone, fullName, fx, log, setRank, makeAZ, emptyBG, bgDecide, bgReject, spawnCrisis, EVENTS, triggerEvent,
  diff, bgDuration, tierForRank, electionScore, bewerbungChance, voteForecast, refreshBudget, applyOverrides,
  genderOfP,
} from "../engine.js";

// Werte, die der Inspektor für jede Person anzeigt
export const ADMIN_FIELDS = [
  ["money", "Kontostand", -100000, 5000000],
  ["health", "Gesundheit", 0, 100],
  ["stress", "Stress", 0, 100],
  ["psyche", "Psyche", 0, 100],
  ["hunger", "Sättigung", 0, 100],
  ["energie", "Energie", 0, 100],
  ["ansehen", "Ansehen", 0, 100],
  ["beliebtheit", "Beliebtheit", 0, 100],
  ["netzwerk", "Netzwerk", 0, 100],
  ["bildung", "Bildung", 0, 100],
  ["erfahrung", "Erfahrung", 0, 500],
  ["loyalitaet", "Parteiloyalität", 0, 100],
  ["schufa", "Schufa", 0, 100],
  ["relation", "Beziehung zu dir", -100, 100],
  ["h:korruption", "Korruption (geheim)", 0, 100],
  ["h:verdacht", "Verdacht (geheim)", 0, 100],
  ["h:karma", "Karma (geheim)", -100, 100],
  ["h:sucht", "Abhängigkeit (geheim)", 0, 100],
  ["h:schwarzgeld", "Schwarzgeld (geheim)", 0, 5000000],
];

// Schnellsteuerung: eigene Werte
export const PLAYER_QUICK = [
  { key: "money", label: "Eigenes Geld", unit: "€", min: -50000, max: 1000000, step: 100, digits: 0 },
  { key: "energie", label: "Energie", unit: "", min: 0, max: 100, step: 1 },
  { key: "health", label: "Gesundheit", unit: "", min: 0, max: 100, step: 1 },
  { key: "stress", label: "Stress", unit: "", min: 0, max: 100, step: 1 },
  { key: "hunger", label: "Sättigung", unit: "", min: 0, max: 100, step: 1 },
  { key: "psyche", label: "Psyche", unit: "", min: 0, max: 100, step: 1 },
  { key: "ansehen", label: "Ansehen", unit: "", min: 0, max: 100, step: 1 },
  { key: "beliebtheit", label: "Beliebtheit", unit: "", min: 0, max: 100, step: 1 },
];

// Schnellsteuerung: Staatswerte (fixierbar)
export const NATION_FIELDS = [
  { key: "staatskasse", label: "Staatskasse", unit: "Mrd. €", min: -200, max: 300, step: 1, digits: 1 },
  { key: "zufriedenheit", label: "Zufriedenheit", unit: "%", min: 0, max: 100, step: 1, digits: 0 },
  { key: "arbeitslosigkeit", label: "Arbeitslosigkeit", unit: "%", min: 1.5, max: 25, step: 0.1, digits: 1 },
  { key: "inflation", label: "Inflation", unit: "%", min: -2, max: 15, step: 0.1, digits: 1 },
  { key: "wachstum", label: "Wirtschaftswachstum", unit: "%", min: -6, max: 6, step: 0.1, digits: 1 },
  { key: "schulden", label: "Staatsschulden", unit: "Mrd. €", min: 0, max: 6000, step: 10, digits: 0 },
  { key: "bgSatz", label: "Bürgergeld-Satz", unit: "€", min: 350, max: 1000, step: 5, digits: 0 },
  { key: "sicherheit", label: "Innere Sicherheit", unit: "%", min: 0, max: 100, step: 1, digits: 0 },
  { key: "spannung", label: "Internationale Spannung", unit: "%", min: 0, max: 100, step: 1, digits: 0 },
  { key: "stability", label: "Koalitionsstabilität", unit: "%", min: 0, max: 100, step: 1, digits: 0 },
];

export function adminLog(g, text) {
  g.adminLog = g.adminLog || [];
  g.adminLog.unshift({ id: uid(), t: Date.now(), day: g.day, text });
  if (g.adminLog.length > 120) g.adminLog.length = 120;
}

export function adminSet(g, id, key, value) {
  const x = person(g, id);
  const v = Number(value);
  if (!x || !Number.isFinite(v)) return;
  if (key.startsWith("h:")) {
    const k = key.slice(2);
    x.hidden[k] = k === "schwarzgeld" ? Math.max(0, v) : clamp(v, k === "karma" ? -100 : 0, 100);
  } else if (key === "money") x.money = round2(v);
  else if (key === "erfahrung") x.erfahrung = Math.max(0, v);
  else if (key === "relation") x.relation = clamp(v, -100, 100);
  else x[key] = clamp(v);
  adminLog(g, `${fullName(x)}: ${key} → ${fmtNum(v, Math.abs(v) < 100 && v % 1 ? 1 : 0)}`);
}

export function adminMoney(g, id, delta) {
  const x = person(g, id);
  if (!x) return;
  x.money = round2(x.money + delta);
  adminLog(g, `${fullName(x)}: Geld ${delta >= 0 ? "+" : "−"}${fmtEUR(Math.abs(delta))}`);
}

export function adminRank(g, id, rank) {
  const x = person(g, id);
  if (!x) return;
  setRank(g, x, Number(rank), { kesselbach: Number(rank) === 5, force: true });
  // Eingriffe der Admin-Konsole sind keine Abwahl (kein Generationswechsel-Angebot)
  if (x.isPlayer) x.flags.lastRank = Number(rank);
  adminLog(g, `${fullName(x)}: Rang → ${D.rankName(rank, genderOfP(x))}`);
}

export function adminBG(g, id, op) {
  const x = person(g, id);
  if (!x) return;
  const b = x.bg;
  if (op === "bewilligen") {
    if (x.isPlayer) {
      if (b.status === "none" || !b.az) {
        b.az = makeAZ();
        b.filedDay = g.day;
      }
      b.status = "pruefung";
      b.errors = [];
      bgDecide(g, x, true);
    } else {
      Object.assign(b, { status: "bewilligt", amount: g.nation.bgSatz + 410, az: b.az || makeAZ(), since: g.day, bis: g.day + 180, termin: { day: nextWeekday(g.day + 4), zeit: "10:00", raum: "1.08", sb: "N. Vogt" } });
    }
  } else if (op === "ablehnen") {
    if (x.isPlayer) bgReject(g, x, "Ablehnung durch Systemeingriff.", "admin");
    else b.status = "abgelehnt";
  } else if (op === "nachforderung") {
    Object.assign(b, { status: "nachforderung", az: b.az || makeAZ(), routine: x.isPlayer ? pick(D.ROUTINE_DOCS) : null, deadline: g.day + 14, fixDay: g.day + 3 });
  } else if (op === "sanktion") {
    Object.assign(b, { sanktion: 30, sanktionUntil: g.day + 30, sanktionGrund: "admin" });
  } else if (op === "sanktion_weg") {
    b.sanktion = 0;
  } else if (op === "beschleunigen") {
    if (b.decisionDay) b.decisionDay = g.day + 1;
    if (b.checkDay) b.checkDay = g.day + 1;
  } else if (op === "reset") {
    x.bg = emptyBG();
  }
  adminLog(g, `${fullName(x)}: Bürgergeld-Antrag → ${op}`);
}

export function adminWarn(g, target, text, stress, ansehen) {
  const ids = target === "all" ? everyone(g).map((x) => x.id) : [target];
  for (const id of ids) {
    const x = person(g, id);
    if (!x) continue;
    fx(x, { stress, ansehen: -ansehen, psyche: -Math.round(stress / 4) });
    x.warnings++;
    x.warnedUntil = g.day + 3;
    if (x.isPlayer) {
      g.alerts.push({ id: uid(), text, stress, ansehen, day: g.day });
      log(g, "system", `ADMIN-WARNUNG empfangen: „${text}“`, "bad");
    } else {
      if (x.hidden.verdacht > 30) {
        x.hidden.verdacht = clamp(x.hidden.verdacht - 10);
        x.current = "löscht panisch Chatverläufe und Dateien";
      } else if (x.stress > 88) {
        x.blockedUntil = g.day + 1;
        x.blockReason = "liegt nach einer Panikattacke im Bett";
        x.current = x.blockReason;
      } else x.current = pick(["starrt fassungslos auf die rote Systemwarnung", "ruft panisch die Hotline an", "durchsucht hektisch die eigenen Unterlagen"]);
      g.live.unshift({ t: Date.now(), id: x.id, text: x.current, alarm: true });
      log(g, "mitspieler", `${fullName(x)} hat eine rote Systemwarnung erhalten und reagiert: ${x.current}.`, "bad");
    }
  }
  if (g.live.length > 18) g.live.length = 18;
  adminLog(g, `Warnung an ${target === "all" ? "ALLE" : fullName(person(g, target))}: „${text}“ (Stress +${stress}, Ansehen −${ansehen})`);
}

export function adminCrisis(g, type) {
  const c = spawnCrisis(g, type);
  adminLog(g, c ? `Krise ausgelöst: ${D.CRISES[type].name}` : `Krise läuft bereits: ${D.CRISES[type].name}`);
}
export function adminEndCrisis(g, cid) {
  const c = g.crises.find((x) => x.id === cid);
  g.crises = g.crises.filter((x) => x.id !== cid);
  if (c) adminLog(g, `Krise beendet (ohne Folgen): ${D.CRISES[c.type].name}`);
}

export function adminEvent(g, id) {
  if (id === "random") {
    const e = pick(EVENTS.filter((x) => x.w(g, g.player) > 0));
    if (e) e.run(g, g.player);
    adminLog(g, `Zufallsereignis: ${e?.id}`);
  } else {
    triggerEvent(g, id);
    adminLog(g, `Ereignis ausgelöst: ${id}`);
  }
}

export function adminNation(g, key, value) {
  const f = NATION_FIELDS.find((x) => x.key === key);
  let v = Number(value);
  if (!Number.isFinite(v)) return;
  if (f && key !== "staatskasse" && key !== "schulden") v = clamp(v, f.min, f.max);
  g.nation[key] = round2(v);
  if (key === "bgSatz") for (const b of g.bots) if (b.bg.status === "bewilligt") b.bg.amount = round2(g.nation.bgSatz + 410);
  if (g.adminLocks && key in g.adminLocks) g.adminLocks[key] = g.nation[key];
  refreshBudget(g);
  applyOverrides(g);
  adminLog(g, `Staat: ${f?.label || key} → ${fmtNum(g.nation[key], f?.digits ?? 1)}`);
}

export function adminLock(g, key, on) {
  g.adminLocks = g.adminLocks || {};
  if (on) g.adminLocks[key] = g.nation[key];
  else delete g.adminLocks[key];
  const f = NATION_FIELDS.find((x) => x.key === key);
  adminLog(g, `${f?.label || key} ${on ? `fixiert auf ${fmtNum(g.nation[key], f?.digits ?? 1)}` : "wieder frei"}`);
}

export function adminCityCash(g, value) {
  g.city.kasse = round2(Math.max(0, Number(value) || 0));
  adminLog(g, `Stadtkasse → ${fmtNum(g.city.kasse, 1)} Mio. €`);
}

export function adminProbabilities(g) {
  const p = g.player;
  const evTotal = EVENTS.reduce((s, e) => s + e.w(g, p) * (e.bad ? diff(g).bad : 1), 0);
  const top = EVENTS.map((e) => ({ id: e.id, w: e.w(g, p) * (e.bad ? diff(g).bad : 1) })).filter((e) => e.w > 0).sort((a, b) => b.w - a.w).slice(0, 8);
  const raidW = EVENTS.find((e) => e.id === "razzia").w(g, p) * diff(g).bad;
  return {
    eventChance: 24,
    events: top.map((e) => ({ id: e.id, pct: Math.round((e.w / Math.max(0.01, evTotal)) * 24 * 10) / 10 })),
    bewerbung: bewerbungChance(g, p),
    bgDays: bgDuration(g, p),
    raid: Math.round((raidW / Math.max(0.01, evTotal)) * 24 * 10) / 10,
    crisis: Math.round(1.4 * diff(g).bad * 10) / 10,
    tier: g.election.reg?.tier || tierForRank(p.rank),
    myScore: Math.round(electionScore(g, p, g.election.campaign, false)),
    winThreshold: Math.round(40 * diff(g).req),
    votes: g.votes.map((v) => ({ title: v.title, chance: voteForecast(g, { align: v.align, controversy: v.controversy }, person(g, v.by)).chance, day: v.day })),
  };
}

export const EVENT_IDS = EVENTS.map((e) => e.id);
