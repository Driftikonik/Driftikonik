// =====================================================================
//  Passanten, Bekanntschaften, Dating, Hochzeit, Kinder
//  Jeder Passant in Kesselbach hat eine feste Identität (passend zur
//  3D-Figur: Geschlecht, Alter). Aus Gesprächen werden Kontakte mit
//  Sympathie (rel) und Flirt (flirt); daraus Beziehung, Ehe, Familie.
//  Spieleentwickler: Niyatim
// =====================================================================
import * as D from "./data.js";
import { clamp, pick, rint, mixHash } from "./util.js";
import { FIRST_W, FIRST_M } from "./life.js";

const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
// Berufe als [männlich, weiblich] – passend zum Geschlecht der Figur statt „Lehrer/in“
const JOBS_ADULT = [["Busfahrer", "Busfahrerin"], ["Pfleger", "Pflegerin"], ["Bäcker", "Bäckerin"], ["Lagerist", "Lageristin"], ["Lehrer", "Lehrerin"], ["Handwerker", "Handwerkerin"], ["Erzieher", "Erzieherin"], ["Taxifahrer", "Taxifahrerin"], ["Grafikdesigner", "Grafikdesignerin"], ["Bankkaufmann", "Bankkauffrau"], ["Student", "Studentin"], ["Koch", "Köchin"], ["Ingenieur", "Ingenieurin"], ["Verkäufer", "Verkäuferin"]];

// Feste Identität eines Passanten (gleiche Formel wie die 3D-Figur „buerger<i>“)
export function citizenProfile(i) {
  const id = "buerger" + i;
  // gleicher Wert wie lookFor() der 3D-Figur – Name, Geschlecht und Alter passen zur Figur
  const h = mixHash(hash(id));
  const gender = (h >>> 16) & 1 ? "w" : "m";
  const r = (h >>> 18) % 20;
  const alter = r === 0 ? 9 + ((h >>> 23) % 6) : r < 4 ? 66 + ((h >>> 23) % 18) : 19 + ((h >>> 23) % 44);
  const vorname = (gender === "w" ? FIRST_W : FIRST_M)[h % 20];
  const nachname = D.LAST[(h >>> 5) % D.LAST.length];
  const w = gender === "w" ? 1 : 0;
  const job = alter < 16 ? ["Schüler", "Schülerin"][w] : alter >= 66 ? ["Rentner", "Rentnerin"][w] : JOBS_ADULT[(h >>> 9) % JOBS_ADULT.length][w];
  return { cid: "c" + i, i, vorname, nachname, name: `${vorname} ${nachname}`, gender, alter, job, seed: h };
}

export const contactOf = (g, cid) => g.player.contacts?.[cid] || null;
// Alte Spielstände (bis 1.8.1): Passanten-Identitäten wurden mit einem schlecht gemischten Hash
// berechnet (alle gleich alt, gleiches Geschlecht). Bekannte Kontakte bekommen beim Laden die neue,
// zur 3D-Figur passende Identität – Beziehung, Flirts und Dates bleiben. Die feste Partnerschaft
// bleibt unverändert (sonst hieße die Partnerin plötzlich anders).
export function syncContacts(g) {
  const cs = g?.player?.contacts;
  if (!cs) return false;
  let changed = false;
  for (const ct of Object.values(cs)) {
    if (!ct || ct.partner || !Number.isInteger(ct.i) || ct.cid !== "c" + ct.i || g.player.partner?.cid === ct.cid) continue;
    const pr = citizenProfile(ct.i);
    if (ct.name === pr.name && ct.gender === pr.gender) continue;
    Object.assign(ct, { name: pr.name, vorname: pr.vorname, gender: pr.gender, alter: pr.alter, job: pr.job });
    changed = true;
  }
  return changed;
}
export function meet(g, prof) {
  const p = g.player;
  p.contacts ||= {};
  if (!p.contacts[prof.cid]) p.contacts[prof.cid] = { cid: prof.cid, i: prof.i, name: prof.name, vorname: prof.vorname, gender: prof.gender, alter: prof.alter, job: prof.job, rel: 0, flirt: 0, dates: 0, met: g.day };
  return p.contacts[prof.cid];
}
// Romantisch möglich? Beide mindestens 16, Volljährige nur mit Volljährigen, Altersabstand höchstens 12 Jahre
export function canRomance(p, c) {
  const a = p.alter ?? 30, b = c.alter;
  if (a < 16 || b < 16) return false;
  if ((a >= 18) !== (b >= 18)) return false;
  return Math.abs(a - b) <= 12;
}
export function relWord(c) {
  if (c.partner) return "Beziehung";
  if (c.flirt >= 60) return "verliebt";
  if (c.rel >= 60) return "gute Freundschaft";
  if (c.rel >= 25) return "befreundet";
  if (c.rel <= -25) return "abgeneigt";
  return "Bekanntschaft";
}

// Dates mit Bekanntschaft oder Partner/in: Café, Restaurant, Park, Kino
export const DATE_SPOTS = {
  cafe: { name: "Café am Rathausplatz", geld: 9, energie: 8, rel: 8, flirt: 10, say: ["Der Kuchen hier ist der beste in ganz Kesselbach!", "Ich könnte stundenlang mit dir reden."] },
  restaurant: { name: "Abendessen im Restaurant", geld: 55, energie: 12, rel: 12, flirt: 16, hunger: 50, say: ["Was für ein schöner Abend. Danke!", "Das sollten wir wiederholen."] },
  park: { name: "Spaziergang im Bürgerpark", geld: 0, energie: 10, rel: 7, flirt: 9, say: ["Schau mal, die Enten! Herrlich hier.", "Am See fühlt sich alles leichter an."] },
  kino: { name: "Kinoabend", geld: 26, energie: 10, rel: 9, flirt: 13, say: ["Popcorn teilen ist ein Liebesbeweis.", "Das Ende hat mich echt erwischt!"] },
};

// Hochzeit und Kinder
const KID_W = ["Mia", "Emilia", "Lina", "Ella", "Clara", "Ida", "Frieda", "Lotta"];
const KID_M = ["Leon", "Noah", "Paul", "Ben", "Jakob", "Matteo", "Emil", "Theo"];
export function birth(g) {
  const p = g.player;
  const gender = Math.random() < 0.5 ? "w" : "m";
  const vorname = pick(gender === "w" ? KID_W : KID_M);
  p.kids ||= [];
  const kid = { vorname, gender, alter: 0, born: g.day, rel: 70 };
  p.kids.push(kid);
  p.kinder = p.kids.length;
  return kid;
}
// täglich: Geburt nach der Schwangerschaft, Beziehung braucht Pflege
export function romanceDaily(g) {
  const p = g.player;
  const P = p.partner;
  if (P?.baby && g.day >= P.baby.due) {
    const kid = birth(g);
    P.baby = null;
    return { born: kid };
  }
  return null;
}
export const kidsOf = (p) => p.kids || [];
export const clampRel = (v) => clamp(v, -100, 100);
export const rollChance = (x) => Math.random() < x;
export { rint };
