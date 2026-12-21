// =====================================================================
//  Sichtbare Folgen in Kesselbach: Gesetze, Haushalt, Stimmung, Wetter
//  Steuererhöhungen und Sozialkürzungen → Demos und Müll, Sicherheits-
//  gesetze → Polizeistreifen, Klimagesetze → Ladesäulen. Dazu Wetter
//  (Regen, Gewitter, Schnee, Nebel) und Stadtereignisse (Stadtfest, Krise).
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { lawActive, crisisActive, addNews, fx } from "./engine.js";
import { dateOf } from "./util.js";

export const WEATHER = {
  klar: { name: "Sonnig", icon: "☀️" },
  wolken: { name: "Bewölkt", icon: "⛅" },
  regen: { name: "Regen", icon: "🌧️" },
  gewitter: { name: "Gewitter", icon: "⛈️" },
  schnee: { name: "Schnee", icon: "🌨️" },
  nebel: { name: "Nebel", icon: "🌫️" },
};
export const CITY_EVENTS = {
  stadtfest: { name: "Stadtfest Kesselbach", desc: "Buden, Lichterketten und Musik auf dem Marktplatz." },
  krise: { name: "Wirtschaftskrise", desc: "Geschäfte schließen, Proteste in der Innenstadt." },
  demo: { name: "Großdemonstration", desc: "Tausende ziehen vor das Rathaus." },
  stromausfall: { name: "Stromausfall", desc: "Straßenlaternen und Ampeln fallen aus." },
};

export function weatherOf(g) {
  return g.weather?.type || "klar";
}
// Wetter für den neuen Tag (Admin-Vorgaben bleiben bis zum Ablauf bestehen)
export function weatherDaily(g) {
  if (g.weather?.admin && (g.weather.until ?? 0) >= g.day) return;
  const m = dateOf(g.day).getMonth() + 1;
  const winter = m === 12 || m <= 2;
  const summer = m >= 6 && m <= 8;
  const r = ((g.day * 2654435761) >>> 0) / 4294967296;
  let type = "klar";
  if (winter) type = r < 0.28 ? "schnee" : r < 0.45 ? "regen" : r < 0.6 ? "nebel" : r < 0.8 ? "wolken" : "klar";
  else if (summer) type = r < 0.1 ? "gewitter" : r < 0.22 ? "regen" : r < 0.4 ? "wolken" : "klar";
  else type = r < 0.25 ? "regen" : r < 0.35 ? "nebel" : r < 0.4 ? "gewitter" : r < 0.62 ? "wolken" : "klar";
  g.weather = { type, day: g.day };
  // Ereignisse: Stadtfest im Sommer an Monatsmitte
  if (g.cityEvent && (g.cityEvent.until ?? 0) < g.day) g.cityEvent = null;
  const dt = dateOf(g.day);
  if (!g.cityEvent && summer && dt.getDate() === 15) {
    g.cityEvent = { type: "stadtfest", until: g.day + 2 };
    addNews(g, "Stadtfest auf dem Marktplatz: Buden, Bühne und Lichterketten bis Sonntag", "tagesblatt", "good");
  }
  if (g.cityEvent?.type === "stadtfest") fx(g.player, { psyche: 2, stress: -1 }, null, g);
}

const n0 = { est: 30, mwst: 19, bgSatz: 563, hebesatz: 400 };
// Welche Effekte sind in der Stadt zu sehen?
export function cityEffects(g) {
  const n = g.nation;
  const b = g.budget || {};
  const demos = [];
  const tax = Math.max(0, n.est - n0.est) * 1.5 + Math.max(0, n.mwst - n0.mwst) * 2.5 + Math.max(0, (g.city?.hebesatz || 400) - n0.hebesatz) / 25 + (lawActive(g, "vermoegen") ? 1 : 0);
  if (tax >= 2) demos.push({ at: "rathaus", size: Math.min(16, Math.round(4 + tax * 1.6)), topic: "Steuern runter!", color: "#e6c14f" });
  const cuts = Math.max(0, n0.bgSatz - n.bgSatz) / 12 + (lawActive(g, "grundsicherung") ? 3 : 0) + Math.max(0, (D.BUDGET.soziales.base - (b.soziales ?? D.BUDGET.soziales.base)) * 1.4) + ((n.kuerzung ?? 1) < 1 ? 2 : 0);
  if (cuts >= 2) demos.push({ at: "jobcenter", size: Math.min(16, Math.round(4 + cuts * 1.5)), topic: "Hände weg vom Bürgergeld!", color: "#e0685c" });
  if (lawActive(g, "diaeten")) demos.push({ at: "bundestag", size: 8, topic: "Diäten runter!", color: "#a97ee0" });
  if (lawActive(g, "tempolimit")) demos.push({ at: "parkplatz", size: 5, topic: "Freie Fahrt!", color: "#6f95e8" });
  if (crisisActive(g, "proteste") || crisisActive(g, "streik") || g.cityEvent?.type === "demo" || g.cityEvent?.type === "krise") demos.push({ at: "rathaus", size: 14, topic: crisisActive(g, "streik") ? "Streik!" : "Wir sind das Volk!", color: "#e0685c" });
  const litter = Math.max(0, Math.min(1, (55 - n.zufriedenheit) / 35 + (n.arbeitslosigkeit - 7) / 12 + cuts / 14 + (g.cityEvent?.type === "stadtfest" ? 0.25 : 0)));
  const police = (lawActive(g, "sicherheit") ? 2 : 0) + (lawActive(g, "trojaner") ? 1 : 0) + ((b.polizei ?? D.BUDGET.polizei.base) > D.BUDGET.polizei.base + 0.6 ? 1 : 0) + (demos.length ? 1 : 0);
  const ev = lawActive(g, "klima") || lawActive(g, "tempolimit") || lawActive(g, "ticket") || (b.umwelt ?? 0) > D.BUDGET.umwelt.base + 1;
  return {
    demos,
    litter: Math.round(litter * 20) / 20,
    police: Math.min(4, police),
    ev,
    evCount: (lawActive(g, "klima") ? 4 : 0) + (lawActive(g, "tempolimit") ? 1 : 0) + (lawActive(g, "ticket") ? 1 : 0) + (ev ? 1 : 0),
    festival: g.cityEvent?.type === "stadtfest",
    blackout: g.cityEvent?.type === "stromausfall" || crisisActive(g, "energie"),
    crisis: g.cityEvent?.type === "krise",
    weather: weatherOf(g),
    day: g.day,
    // Sommer, Sonne: Badegäste am Kesselsee
    beach: weatherOf(g) === "klar" && [6, 7, 8].includes(dateOf(g.day).getMonth() + 1),
  };
}
export const effectsKey = (e) => JSON.stringify(e);
