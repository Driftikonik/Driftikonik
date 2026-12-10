// =====================================================================
//  Ruf- und Netzwerk-System
//  Kontakte zu Journalisten, Richtern und Unternehmern pflegen. Wer gute
//  Beziehungen hat, bekommt Aktientipps, Parteispenden oder lässt
//  Skandale verschwinden – mit Risiko, dass alles herauskommt.
//  Spieleentwickler: Niyatim
// =====================================================================
import * as D from "./data.js";
import { fx, log, addMail, addNews, lawActive, applyStockShock } from "./engine.js";
import { chance, rint, pick, clamp, uid, fmtEUR } from "./util.js";

export const CONTACT_TYPES = {
  journalist: { name: "Journalismus", icon: "megaphone" },
  richter: { name: "Justiz", icon: "gavel" },
  unternehmer: { name: "Wirtschaft", icon: "briefcase" },
};
const START = [
  { type: "journalist", name: "Miriam Krüger", org: "Kesselbacher Tagesblatt", desc: "Lokalredaktion, kennt jeden im Rathaus." },
  { type: "journalist", name: "Sinan Aydin", org: "Der Beobachter", desc: "Investigativ. Gefährlich als Gegner." },
  { type: "journalist", name: "Jana Weber", org: "Kessel-TV", desc: "Moderiert die Abendnachrichten." },
  { type: "richter", name: "Dr. Hartmut Lenz", org: "Amtsgericht Kesselbach", desc: "Strafrichter, Golfclub-Mitglied." },
  { type: "richter", name: "Dr. Petra Oswald", org: "Landgericht", desc: "Wirtschaftsstrafkammer." },
  { type: "unternehmer", name: "Konrad Ardeck", org: "Ardeck Bau SE", desc: "Baulöwe. Will das Gewerbegebiet Nord.", stock: "ARDB" },
  { type: "unternehmer", name: "Lea Brenner", org: "Digitalis Software", desc: "Gründerin, Börsenliebling.", stock: "DIGI" },
  { type: "unternehmer", name: "Friedrich Vogt", org: "LogiTrans Logistik", desc: "Größter Arbeitgeber der Region.", stock: "LOGI" },
];
export const MEETINGS = {
  kaffee: { name: "Kaffee", cost: 12, rel: 6, hours: 1, energie: 6 },
  essen: { name: "Abendessen", cost: 85, rel: 12, hours: 2.5, energie: 10 },
  empfang: { name: "Empfang / Golf", cost: 0, rel: 10, hours: 3, energie: 14, minRank: 4 },
};

export function ensureNetwork(g) {
  if (!g.network) g.network = { contacts: START.map((c) => ({ id: uid(), ...c, rel: c.type === "journalist" ? 15 : 5, met: 0, last: -9 })), tips: [], leaks: [], favors: [], log: [] };
  return g.network;
}
const contact = (g, id) => ensureNetwork(g).contacts.find((c) => c.id === id);
const note = (g, text, tone = "neutral") => {
  const N = ensureNetwork(g);
  N.log.unshift({ day: g.day, text, tone });
  N.log.length = Math.min(N.log.length, 40);
};

export function meet(g, id, kind) {
  const c = contact(g, id);
  const M = MEETINGS[kind];
  const p = g.player;
  if (!c || !M) return { error: "Unbekannt" };
  if (c.last === g.day) return { error: `${c.name} hast du heute schon getroffen` };
  if (M.minRank && p.rank < M.minRank) return { error: `Ab Rang ${D.rankName(M.minRank, p.gender)}` };
  if (p.energie < M.energie) return { error: "Zu wenig Energie" };
  if (M.cost && p.money - M.cost < -500) return { error: "Zu wenig Geld" };
  // Höherer Rang öffnet Türen
  const gain = Math.round(M.rel * (0.7 + p.rank * 0.06 + p.netzwerk / 200));
  const out = [];
  fx(p, { geld: -M.cost, energie: -M.energie, netzwerk: 0.8, psyche: 1 }, out, g);
  c.rel = clamp(c.rel + gain, 0, 100);
  c.met++;
  c.last = g.day;
  note(g, `${M.name} mit ${c.name} (+${gain}).`, "good");
  return { msg: `${M.name} mit ${c.name}: Beziehung +${gain} (jetzt ${Math.round(c.rel)}).`, tone: "good", title: "Netzwerk", deltas: out, hours: M.hours };
}

export function stockTip(g, id) {
  const c = contact(g, id);
  const p = g.player;
  const N = ensureNetwork(g);
  if (!c || c.type !== "unternehmer") return { error: "Nur Unternehmer geben Aktientipps" };
  if (c.rel < 45) return { error: `Beziehung zu schwach (45 nötig, ${Math.round(c.rel)})` };
  if (N.tips.some((t) => t.by === c.id && t.day >= g.day)) return { error: "Es läuft schon ein Tipp" };
  const up = chance(0.82);
  const pct = up ? 0.12 + Math.random() * 0.14 : -(0.08 + Math.random() * 0.08);
  const day = g.day + rint(2, 4);
  N.tips.push({ id: uid(), by: c.id, sym: c.stock, day, pct, insider: true });
  c.rel = clamp(c.rel - 6, 0, 100);
  fx(p, { verdacht: lawActive(g, "steuerfahndung") ? 8 : 5, karma: -3 }, null, g);
  note(g, `Aktientipp von ${c.name} zu ${D.STOCKS[c.stock].name}.`, "neutral");
  return { msg: `„Unter uns: Bei ${D.STOCKS[c.stock].name} passiert in den nächsten Tagen etwas Großes. ${up ? "Kaufen." : "Lieber raus."}“ (Insiderhandel ist strafbar.)`, tone: "neutral", title: "Aktientipp" };
}

export function donation(g, id, mode) {
  const c = contact(g, id);
  const p = g.player;
  if (!c || c.type !== "unternehmer") return { error: "Nur Unternehmer spenden" };
  if (!p.party) return { error: "Nur mit Parteimitgliedschaft" };
  if (c.rel < 40) return { error: `Beziehung zu schwach (40 nötig, ${Math.round(c.rel)})` };
  if (g.today["spende_" + c.id]) return { error: "Heute schon gefragt" };
  g.today["spende_" + c.id] = true;
  const sum = Math.round((2000 + c.rel * 120 + p.rank * 1500) / 100) * 100;
  const out = [];
  const N = ensureNetwork(g);
  if (mode === "offiziell") {
    g.nation.polls[p.party] = clamp(g.nation.polls[p.party] + 0.2, 1, 60);
    if (g.election) g.election.campaign = Math.min(100, (g.election.campaign || 0) + Math.round(sum / 1500));
    fx(p, { loyalitaet: 6, ansehen: sum > 10000 ? -1 : 0 }, out, g);
    if (sum > 10000) addNews(g, `${c.org} spendet ${fmtEUR(sum)} an die ${D.PARTIES[p.party].name}`, "beobachter", "neutral", "p");
    note(g, `Offizielle Parteispende von ${c.org}: ${fmtEUR(sum)}.`, "good");
  } else {
    fx(p, { geld: sum, schwarzgeld: sum, korruption: 12, verdacht: lawActive(g, "lobby") ? 18 : 10, karma: -10 }, out, g);
    if (chance(0.3 + (lawActive(g, "transparenz") ? 0.2 : 0))) N.leaks.push({ id: uid(), day: g.day + rint(6, 25), text: `Verdeckte Spende: ${fmtEUR(sum)} von ${c.org}` });
    note(g, `Verdeckte Zahlung von ${c.org}: ${fmtEUR(sum)}.`, "bad");
  }
  N.favors.push({ id: uid(), by: c.id, day: g.day + rint(8, 16), ask: pick(["das Gewerbegebiet Nord zu genehmigen", "eine Ausschreibung „passend“ zu formulieren", "bei der nächsten Abstimmung wohlwollend zu sein"]) });
  return { msg: mode === "offiziell" ? `${c.org} spendet ${fmtEUR(sum)} an deine Partei (veröffentlicht im Rechenschaftsbericht).` : `${fmtEUR(sum)} bar im Umschlag. Niemand weiß davon … hoffentlich.`, tone: mode === "offiziell" ? "good" : "bad", title: "Parteispende", deltas: out, sfx: "coin" };
}

export function scandalTargets(g) {
  return g.pending.filter((x) => x.type === "choice" && ["skandal", "ermittlung", "steuerpruefung"].includes(x.ev));
}
export function coverUp(g, id) {
  const c = contact(g, id);
  const p = g.player;
  const N = ensureNetwork(g);
  if (!c || c.type === "unternehmer") return { error: "Nur Presse oder Justiz können helfen" };
  const need = c.type === "journalist" ? 60 : 65;
  if (c.rel < need) return { error: `Beziehung zu schwach (${need} nötig, ${Math.round(c.rel)})` };
  const target = scandalTargets(g)[0];
  if (!target && p.hidden.verdacht < 15) return { error: "Gerade gibt es nichts zu vertuschen" };
  const out = [];
  if (target) g.pending = g.pending.filter((x) => x !== target);
  fx(p, { verdacht: -(c.type === "richter" ? 35 : 25), korruption: c.type === "richter" ? 15 : 6, karma: -12 }, out, g);
  c.rel = clamp(c.rel - 20, 0, 100);
  const risk = c.type === "richter" ? 0.25 : 0.18;
  if (chance(risk)) N.leaks.push({ id: uid(), day: g.day + rint(5, 20), text: `${c.name} (${c.org}) hat ${target ? `den Fall „${target.title}“` : "Ermittlungen"} unter den Teppich gekehrt` });
  note(g, `${c.name} kümmert sich um ${target ? target.title : "die Gerüchte"}.`, "bad");
  return { msg: target ? `„${target.title}“ ist vom Tisch. ${c.name} schuldet dir nichts mehr.` : `${c.name} sorgt dafür, dass die Gerüchte verstummen.`, tone: "neutral", title: "Vertuscht", deltas: out };
}

// Täglich: Tipps treten ein, Lecks fliegen auf, Gefallen werden eingefordert, Kontakte kühlen ab
export function networkDaily(g) {
  if (!g.network) return;
  const N = g.network;
  const p = g.player;
  for (const t of N.tips.filter((x) => x.day === g.day)) {
    applyStockShock(g, { [t.sym]: t.pct });
    if ((p.portfolio?.[t.sym]?.qty || 0) > 0 && chance(lawActive(g, "steuerfahndung") ? 0.25 : 0.12)) {
      const fine = Math.round(Math.max(2000, p.money * 0.1));
      p.money -= fine;
      p.stats.skandale++;
      fx(p, { ansehen: -8, beliebtheit: -6, verdacht: 15 }, null, g);
      addMail(g, { from: "Finanzaufsicht", subject: "Bußgeld wegen Insiderhandels", body: `Auffällige Käufe vor einer Kursbewegung bei ${D.STOCKS[t.sym].name}. Bußgeld: ${fmtEUR(fine)}.` });
      addNews(g, `Insider-Verdacht: Finanzaufsicht verhängt Bußgeld gegen ${p.vorname} ${p.nachname}`, "beobachter", "bad", "p");
    }
  }
  N.tips = N.tips.filter((x) => x.day >= g.day);
  for (const l of N.leaks.filter((x) => x.day <= g.day)) {
    p.stats.skandale++;
    fx(p, { ansehen: -15, beliebtheit: -10, verdacht: 30 }, null, g);
    addNews(g, `Enthüllung im Beobachter: ${l.text}`, "beobachter", "bad", "p");
    addMail(g, { from: "Der Beobachter · Investigativ", subject: "Bitte um Stellungnahme", body: `Uns liegen Dokumente vor: ${l.text}. Wir veröffentlichen morgen.` });
    note(g, `Aufgeflogen: ${l.text}`, "bad");
  }
  N.leaks = N.leaks.filter((x) => x.day > g.day);
  for (const f of N.favors.filter((x) => x.day <= g.day)) {
    const c = N.contacts.find((x) => x.id === f.by);
    if (c) g.pending.push({ id: uid(), day: g.day, type: "choice", ev: "netz_gefallen", title: `${c.name} bittet um einen Gefallen`, text: `„Sie erinnern sich an meine Unterstützung? Ich bitte Sie, ${f.ask}.“`, options: [{ key: "ja", label: "Gefallen erweisen" }, { key: "nein", label: "Ablehnen" }], data: { by: c.id } });
  }
  N.favors = N.favors.filter((x) => x.day > g.day);
  if (g.day % 7 === 0) for (const c of N.contacts) if (g.day - c.last > 10) c.rel = clamp(c.rel - 2, 0, 100);
}
export function resolveFavor(g, item, key) {
  const N = ensureNetwork(g);
  const c = N.contacts.find((x) => x.id === item.data?.by);
  const p = g.player;
  if (key === "ja") {
    fx(p, { korruption: 10, verdacht: 6, karma: -6, netzwerk: 3 }, null, g);
    if (c) c.rel = clamp(c.rel + 15, 0, 100);
    return "Der Gefallen ist erwiesen. Die Beziehung ist enger – und gefährlicher.";
  }
  fx(p, { karma: 4, ansehen: 1 }, null, g);
  if (c) c.rel = clamp(c.rel - 25, 0, 100);
  return `${c?.name || "Der Kontakt"} ist verärgert, aber du bleibst sauber.`;
}
