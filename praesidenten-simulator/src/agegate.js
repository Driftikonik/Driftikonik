// =====================================================================
//  Altersgrenzen für Apps (Handy und Laptop)
//  Bericht 1.8.8, T1-08: Ein Baby hatte Bank, Börse, Garage, Fahrschule,
//  Imperium, Action … im Handy. Jetzt sieht man diese Apps erst ab dem Alter,
//  ab dem man sie im Spiel auch benutzen darf. Die Grenzen folgen den Regeln,
//  die es im Spiel schon gibt (Aktien ab 18, Klipp ab 13, Dating ab 16,
//  Roller-Führerschein ab 15, Gewerbe/Pfandhaus ab 18 …).
// =====================================================================
import { CLASSES as FS_CLASSES } from "./fahrschule.js";

const FAHRSCHULE_AB = Math.min(...Object.values(FS_CLASSES).map((c) => c.minAge));

// Apps nach id (Handy-Startbildschirm, Reiter und Laptop)
export const APP_MIN_ALTER = {
  bank: 7, // eigenes Taschengeldkonto (beschränkt geschäftsfähig ab 7)
  boerse: 18, // Aktien kaufen ab 18 (Kategorie „finanzen“)
  klipp: 13, // Nutzungsbedingungen von Klipp
  kontakte: 16, // Beziehungen/Dating (romance.js: ab 16)
  fahrschule: FAHRSCHULE_AB, // Klasse AM ab 15
  garage: 16, // Fahrzeuge erst mit Führerschein-Alter
  action: 14, // Polizei, Strafen, JVA (Strafmündigkeit ab 14)
  maerkte: 14, // Flohmarkt; Pfandhaus und Bieten ab 18 (extras.js)
  imperium: 18, // Firmen und Immobilien (Gewerbe ab 18)
};

// Unter-Reiter im Bereich „Leben“ → App-Grenze
const LEBEN_SUB = { finanzen: "bank", boerse: "boerse", beziehung: "kontakte", fahrschule: "fahrschule" };
// Reiter (Handy) → App-Grenze
const TAB_APP = { klipp: "klipp", garage: "garage", imperium: "imperium", maerkte: "maerkte", action: "action" };

const alterOf = (p) => p?.alter ?? 30;

// Mindestalter einer App (oder null, wenn frei)
export function appMinAlter(id) {
  return APP_MIN_ALTER[id] ?? null;
}
// Darf die Figur die App benutzen?
export function appErlaubt(p, id) {
  const min = appMinAlter(id);
  return min == null || alterOf(p) >= min;
}
// Für Reiter und Unter-Reiter: Mindestalter, wenn gesperrt, sonst null
export function tabGesperrt(p, tab) {
  const id = TAB_APP[tab];
  return id && !appErlaubt(p, id) ? appMinAlter(id) : null;
}
export function lebenGesperrt(p, sub) {
  const id = LEBEN_SUB[sub];
  return id && !appErlaubt(p, id) ? appMinAlter(id) : null;
}
export const sperrText = (min) => `Diese App gibt es für dich erst ab ${min} Jahren.`;
