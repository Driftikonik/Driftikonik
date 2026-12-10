// =====================================================================
//  Wahlkampf auf dem Marktplatz: Rednerpult aufbauen, Wahlgeschenke
//  verteilen, Reden halten. Die Menge jubelt oder buht – je nach Thema,
//  Lage im Land, eigener Partei und Glaubwürdigkeit.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { fx, log, addNews, lawActive } from "./engine.js";
import { clamp, rnd, fmtEUR } from "./util.js";

export const GIFTS = {
  kulis: { name: "Kugelschreiber (200 Stück)", price: 59, mood: 0.12, crowd: 3 },
  jute: { name: "Jutebeutel mit Logo (150 Stück)", price: 290, mood: 0.22, crowd: 5 },
  wurst: { name: "Bratwurst für alle (250 Portionen)", price: 420, mood: 0.32, crowd: 8 },
  bier: { name: "Freibier (umstritten)", price: 380, mood: 0.4, crowd: 9, ansehen: -2 },
};
// Themen: Grundstimmung hängt von der Lage ab, Parteilinie wirkt auf die Glaubwürdigkeit
export const TOPICS = {
  miete: { name: "Mieten deckeln", party: { SU: 1, OL: 0.5, NB: 0.5, VdM: -0.3, LR: -1 } },
  steuern: { name: "Steuern senken", party: { LR: 1, VdM: 0.6, NB: 0.6, SU: -0.6, OL: -0.5 } },
  polizei: { name: "Mehr Polizei auf die Straße", party: { VdM: 1, NB: 0.8, LR: 0.2, SU: 0, OL: -0.4 } },
  klima: { name: "Klimaschutz jetzt", party: { OL: 1, SU: 0.4, LR: -0.2, VdM: -0.2, NB: -1 } },
  buergergeld: { name: "Bürgergeld erhöhen", party: { SU: 1, OL: 0.4, NB: -0.2, VdM: -0.8, LR: -1 } },
  buerokratie: { name: "Bürokratie abbauen", party: { LR: 1, VdM: 0.7, NB: 0.5, OL: 0, SU: 0 } },
  freibad: { name: "Freibad wieder öffnen", party: {} },
  angriff: { name: "Den politischen Gegner angreifen", party: { NB: 0.6 } },
};
export function topicAppeal(g, k) {
  const n = g.nation;
  switch (k) {
    case "miete": return lawActive(g, "mietbremse") ? 0.05 : 0.5;
    case "steuern": return (n.est - 28) / 8 + (n.mwst - 19) / 4;
    case "polizei": return (58 - n.sicherheit) / 22;
    case "klima": return (50 - n.umwelt) / 30 - (n.arbeitslosigkeit - 7) / 10;
    case "buergergeld": return (n.arbeitslosigkeit - 5.5) / 6 - (n.inflation > 3 ? -0.15 : 0.1);
    case "buerokratie": return lawActive(g, "buerokratie") ? 0.05 : 0.35;
    case "freibad": return g.city.projects?.freibad?.done ? -0.2 : 0.55;
    case "angriff": return rnd(-0.5, 0.6);
    default: return 0;
  }
}
export function rallyOf(g) {
  const r = g.rally;
  return r && r.day === g.day ? r : null;
}
export function canRally(g) {
  const p = g.player;
  if (!p.party && p.rank < 4 && !g.election?.reg) return "Erst einer Partei beitreten oder kandidieren";
  return true;
}
export function rallySetup(g) {
  const ok = canRally(g);
  if (ok !== true) return { error: ok };
  const p = g.player;
  if (rallyOf(g)?.podium) return { error: "Das Rednerpult steht schon" };
  if (p.money - 350 < -500) return { error: "Bühne und Lautsprecher kosten 350 €" };
  if (p.energie < 10) return { error: "Zu wenig Energie" };
  const out = [];
  fx(p, { geld: -350, energie: -10 }, out, g);
  g.rally = { day: g.day, podium: true, crowd: 6 + Math.round(p.beliebtheit / 8), mood: 0, gifts: [], speeches: 0, reactions: [] };
  log(g, "politik", "Rednerpult auf dem Marktplatz aufgebaut.", "neutral");
  return { msg: "Rednerpult, Lautsprecher und Banner stehen. Die ersten Leute bleiben neugierig stehen.", tone: "good", title: "Marktplatz", deltas: out };
}
export function rallyGift(g, k) {
  const r = rallyOf(g);
  const G = GIFTS[k];
  const p = g.player;
  if (!r?.podium) return { error: "Zuerst das Rednerpult aufbauen" };
  if (!G) return { error: "Unbekannt" };
  if (r.gifts.includes(k)) return { error: "Schon verteilt" };
  if (p.money - G.price < -500) return { error: `Kostet ${fmtEUR(G.price)}` };
  const out = [];
  fx(p, { geld: -G.price, energie: -5, ansehen: G.ansehen || 0 }, out, g);
  r.gifts.push(k);
  r.mood = clamp(r.mood + G.mood, -1, 1);
  r.crowd = Math.min(40, r.crowd + G.crowd);
  return { msg: `${G.name} verteilt. Die Menge wächst auf ${r.crowd} Leute.`, tone: "good", title: "Wahlgeschenke", deltas: out, sfx: "coin" };
}
// Reaktion auf ein Redethema: >0.25 Jubel, <-0.15 Buhrufe
export function speechReaction(g, k) {
  const r = rallyOf(g);
  const p = g.player;
  const T = TOPICS[k];
  const fit = p.party ? T.party[p.party] ?? 0 : 0;
  const cred = (p.ansehen - 30) / 120 + (p.bildung - 40) / 200;
  const used = r?.reactions?.some((x) => x.k === k) ? -0.35 : 0;
  const v = topicAppeal(g, k) * 0.7 + fit * 0.25 + cred + (r?.mood || 0) * 0.5 + used + rnd(-0.22, 0.22) + (g.cityEvent?.type === "stadtfest" ? 0.1 : 0);
  return clamp(v, -1, 1);
}
export function rallySpeechTopic(g, k) {
  const r = rallyOf(g);
  if (!r?.podium) return { error: "Zuerst das Rednerpult aufbauen" };
  const v = speechReaction(g, k);
  r.reactions.push({ k, v });
  r.mood = clamp(r.mood * 0.6 + v * 0.4, -1, 1);
  r.crowd = Math.max(3, Math.min(40, Math.round(r.crowd + v * 4)));
  return { v, reaction: v > 0.25 ? "jubel" : v < -0.15 ? "buh" : "murmeln" };
}
export function rallyFinish(g) {
  const r = rallyOf(g);
  const p = g.player;
  if (!r?.reactions?.length) return { error: "Keine Rede gehalten" };
  const vals = r.reactions.slice(-3);
  const avg = vals.reduce((s, x) => s + x.v, 0) / vals.length;
  // Wahlkampf-Truck in der Garage (+35 %) und Tracht auf dem Marktplatz (+15 %)
  const truck = (p.garage || []).some((c) => c.model === "wahlkampf") ? 1.35 : 1;
  const tracht = p.outfit === "tracht" ? 1.15 : 1;
  const scale = (0.6 + r.crowd / 25) * truck * tracht;
  const out = [];
  fx(p, { beliebtheit: avg * 6 * scale, ansehen: avg * 2, energie: -22, stress: avg < 0 ? 6 : 2, followers: Math.max(0, Math.round(r.crowd * 6 * (avg + 0.6))), erfahrung: 0.6 }, out, g);
  if (p.party) g.nation.polls[p.party] = clamp(g.nation.polls[p.party] + avg * 0.35 * scale, 1, 60);
  if (g.election?.reg) g.election.campaign = Math.min(100, (g.election.campaign || 0) + Math.max(0, 4 + avg * 10));
  r.speeches++;
  r.reactions = [];
  r.done = true;
  const name = `${p.vorname} ${p.nachname}`;
  addNews(g, avg > 0.25 ? `Jubel auf dem Marktplatz: ${name} begeistert ${r.crowd * 25} Menschen` : avg < -0.15 ? `Buhrufe und Pfiffe für ${name} auf dem Marktplatz` : `${name} spricht auf dem Marktplatz – verhaltene Reaktionen`, "tagesblatt", avg > 0.25 ? "good" : avg < -0.15 ? "bad" : "neutral", "p");
  log(g, "politik", `Wahlkampfrede auf dem Marktplatz (${avg > 0.25 ? "Jubel" : avg < -0.15 ? "Buhrufe" : "gemischt"}).`, avg > 0 ? "good" : "bad");
  return { avg, msg: avg > 0.25 ? "Die Menge jubelt! Deine Umfragewerte steigen." : avg < -0.15 ? "Buhrufe und Pfiffe. Das wird morgen in der Zeitung stehen." : "Höflicher Applaus. Ausbaufähig.", tone: avg > 0.25 ? "good" : avg < -0.15 ? "bad" : "neutral", title: "Wahlkampfrede", deltas: out, sfx: avg > 0.25 ? "success" : avg < -0.15 ? "fail" : "tap" };
}
