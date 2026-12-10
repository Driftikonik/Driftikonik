// =====================================================================
//  Faire Bedürfnisse: Snacks, Kaffee und Powernaps unterwegs,
//  Motivationsbonus (über 75 % Psyche), Schnellreise mit Bus und Taxi.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as L from "./world/layout.js";

// Pausen unterwegs: an Automaten (Bushaltestellen), Bäckerei-Stand, Kiosk und Bänken
export const PAUSE = {
  automat_riegel: { name: "Snackautomat: Schokoriegel", where: ["stop"], geld: 1.5, hours: 0.05, eff: { hunger: 12, energie: 3, psyche: 0.5 } },
  automat_kaffee: { name: "Kaffeeautomat: Kaffee", where: ["stop"], geld: 1.8, hours: 0.05, koffein: true, eff: { energie: 9, stress: -1 } },
  automat_wasser: { name: "Getränkeautomat: Wasser", where: ["stop"], geld: 1.2, hours: 0.05, eff: { energie: 2, gesundheit: 0.4 } },
  broetchen: { name: "Bäckerei: belegtes Brötchen", where: ["baeckerei"], geld: 2.9, hours: 0.15, eff: { hunger: 26, energie: 2 } },
  brezel: { name: "Bäckerei: Laugenbrezel", where: ["baeckerei", "kiosk"], geld: 1.1, hours: 0.1, eff: { hunger: 14 } },
  cappuccino: { name: "Bäckerei: Cappuccino", where: ["baeckerei", "kiosk"], geld: 2.6, hours: 0.15, koffein: true, eff: { energie: 11, stress: -2, psyche: 1 } },
  nickerchen: { name: "Powernap auf der Bank (20 Minuten)", where: ["stop", "park"], geld: 0, hours: 0.4, perDay: 2, eff: { energie: 16, stress: -3 } },
};
// Koffein wirkt nicht unbegrenzt: 1.–2. Kaffee voll, 3. halb, ab dem 4. nur noch zittrig (mehr Stress).
// Vorher machten 10 Cappuccino für 26 € die Energie von 10 auf 100 (Bericht T2-02).
export const KOFFEIN_MAX = 5;
export function koffeinEff(P, n) {
  if (!P.koffein) return P.eff;
  const f = n < 2 ? 1 : n < 3 ? 0.5 : 0;
  if (!f) return { stress: 3, gesundheit: -0.5 };
  return Object.fromEntries(Object.entries(P.eff).map(([k, v]) => [k, k === "energie" ? Math.round(v * f) : v]));
}
export const PAUSE_AT = (where) => Object.keys(PAUSE).filter((k) => PAUSE[k].where.includes(where));

// Motivation: wer gut drauf ist (Psyche über 75 %), braucht weniger Energie
export const MOTIV_LEVEL = 75;
export const motivated = (p) => (p?.psyche ?? 0) > MOTIV_LEVEL;
export const energyCost = (p, e) => (e > 0 && motivated(p) ? Math.max(1, Math.round(e * 0.85)) : e);

// Hunger pro Nacht (fairer als früher: 26 statt 38), Kinder versorgen die Eltern
export const HUNGER_PER_DAY = 26;

// Schnellreise: Bus ab Haltestelle (Ticket) oder Taxi von überall
export const BUS_TICKET = 2.9;
export const travelTargets = () => L.BUILDINGS.filter((b) => b.id !== "home" || true).map((b) => ({ id: b.id, name: b.name, x: b.x, z: b.z }));
export function travelCost(mode, from, to) {
  const b = L.byId[to];
  if (!b) return null;
  const d = from ? Math.hypot(b.x - from.x, b.z - from.z) : 60;
  if (mode === "bus") return { geld: BUS_TICKET, hours: Math.round((0.2 + d / 260) * 100) / 100, dist: Math.round(d) };
  return { geld: Math.round((4.2 + d * 0.06) * 10) / 10, hours: Math.round((0.1 + d / 420) * 100) / 100, dist: Math.round(d) };
}
