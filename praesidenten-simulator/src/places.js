// =====================================================================
//  Vor Ort statt am Handy: Diese Aktionen gehen nur, wenn du wirklich
//  am Ort bist – im Gebäude oder direkt davor (am Eingang). Das Handy
//  zeigt dann „Nur vor Ort“ und führt dich mit der Lichtsäule hin.
//  Online-Banking, Post, Nachrichten, Lieferdienst bleiben am Handy.
//  Spieleentwickler: Niyatim
// =====================================================================

import { currentJob } from "./jobs.js";

// Schlüssel: Aktions-ID oder „ID:Argument“ → erlaubte Orte (Gebäude-IDs, „home“ = eigene Wohnung)
export const ONSITE = {
  // Essen
  "essen:einkauf": ["markt"],
  "essen:bioeinkauf": ["markt"],
  "essen:tafel": ["markt"],
  "essen:kochen": ["home"],
  "essen:restaurant": ["kneipe"],
  "essen:imbiss": ["kiosk", "baeckerei", "kneipe"],
  "essen:kantine": ["rathaus", "ministerien", "bundestag", "praesidialamt", "jobcenter"],
  // Gesundheit
  arztcheck: ["arzt"],
  therapie_suchen: ["arzt"],
  "akt:arzt": ["arzt"],
  "akt:therapie": ["arzt"],
  // Geld
  kredit_aufnehmen: ["sparkasse"],
  // Kita, Schule, Ausbildung, Kurse
  kita_tag: ["vhs"],
  schultag: ["vhs"],
  klassenarbeit: ["vhs"],
  abschlusspruefung: ["vhs"],
  ausbildung_tag: ["vhs"],
  studium_tag: ["vhs"],
  kurs_besuchen: ["vhs"],
  hausaufgaben: ["home"],
  schul_lernen: ["home"],
  // Behörde, Arbeit vor Ort
  jc_termin: ["jobcenter"],
  // Behördengänge: Unterlagen, Weiterbewilligung, Widerspruch persönlich am Schalter
  bg_nachreichen: ["jobcenter"],
  jc_wba: ["jobcenter"],
  jc_wba_nachreichen: ["jobcenter"],
  jc_widerspruch: ["jobcenter"],
  sb_beratung: ["jobcenter"],
  sb_ueberstunden: ["jobcenter"],
  mj_kellnern: ["kneipe"],
  schicht: ["getraenke"],
  extraschicht: ["getraenke"],
  // Freizeit
  "akt:kneipe": ["kneipe"],
  "akt:joggen": ["park"],
  "hobby:angeln": ["park"],
  spielen: ["park", "home"],
  gassi: ["park"],
  // Politik: Reden und Sitzungen finden im Gebäude statt
  partei_versammlung: ["partei"],
  sr_sprechstunde: ["rathaus"],
  bm_versammlung: ["rathaus"],
  mdb_rede: ["bundestag"],
  mdb_ausschuss: ["bundestag"],
  mi_kabinett: ["ministerien"],
  pr_rede: ["praesidialamt"],
};

// Ortsnamen für Hinweise („Das geht nur …“)
export const PLACE = {
  markt: "im Discounter",
  home: "zu Hause",
  kneipe: "im Gasthaus Goldener Hirsch",
  kiosk: "am Kiosk",
  baeckerei: "an der Bäckerei",
  rathaus: "im Rathaus",
  ministerien: "in den Ministerien",
  bundestag: "im Bundestag",
  praesidialamt: "im Präsidialamt",
  jobcenter: "im Jobcenter",
  arzt: "in der Arztpraxis",
  sparkasse: "in der Sparkasse",
  vhs: "in der Schule & VHS",
  getraenke: "im Getränkemarkt",
  park: "im Bürgerpark",
  partei: "im Parteihaus",
  autohaus: "im Autohaus",
  presse: "in der Redaktion",
};

// erlaubte Orte einer Aktion (oder null = überall, auch am Handy)
// g (optional): Beruf „Arbeiten“ geht nur am eigenen Arbeitsort
export function onsite(id, arg, g) {
  if (id === "job_arbeiten" && g?.player?.job) {
    const place = currentJob(g.player)?.place;
    return place ? [place] : null;
  }
  const key = arg != null && typeof arg !== "object" ? `${id}:${arg}` : null;
  return (key && ONSITE[key]) || ONSITE[id] || null;
}
// ws: Weltstatus ({ room, near }) – im Gebäude (room) oder direkt davor (near)
export const isHere = (places, ws) => !places || (!!ws && (places.includes(ws.room) || places.includes(ws.near)));
export const placeText = (places) => (places ? places.map((p) => PLACE[p] || p).join(" oder ") : "");
