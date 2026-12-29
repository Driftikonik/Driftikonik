// =====================================================================
//  3D-Stadt Kesselbach · Stadtplan
//  Einheiten = Meter. x nach rechts (Osten), z nach unten (Süden).
//  Spieleentwickler: Niyadim
// =====================================================================

export const HALF = 80; // Stadtgrenze: -80 … +80
export const ROAD_W = 8;
// Straßen: waagerechte (entlang x) bei z = …, senkrechte (entlang z) bei x = …
export const ROADS_Z = [40, 0, -36];
export const ROADS_X = [
  { x: -36, from: -80, to: 80 },
  { x: 0, from: -40, to: 44 },
  { x: 36, from: -80, to: 80 },
];
export const LAKE = { x: 0, z: 63, r: 13 };

// face: +1 = Eingang auf der Südseite (+z), -1 = Nordseite (-z)
// actions: Spielaktionen, die direkt vor dem Gebäude ausgeführt werden können
// nav: wohin „Betreten“ führt (tab/sub/form/sleep)
export const BUILDINGS = [
  { id: "jobcenter", name: "Jobcenter Kesselbach", sign: "JOBCENTER", x: -18, z: 11, w: 16, d: 12, h: 9, color: "#8e9db3", roof: "#5a6576", face: -1, desc: "Bürgergeld, Termine, Minijob-Suche", actions: [["jc_termin"], ["bg_nachreichen"], ["minijob_suchen"], ["bewerbung"], ["essen", "kantine"]], nav: { label: "Bürgergeld-Antrag", form: true }, nav2: { label: "Jobcenter-Bereich", tab: "amt" } },
  { id: "rathaus", name: "Rathaus Kesselbach", sign: "RATHAUS", x: 18, z: 12, w: 18, d: 12, h: 11, color: "#d9c49d", roof: "#8c5b3f", face: -1, desc: "Praktikum, Stadtrat, Stadtoberhaupt", actions: [["schuelerpraktikum"], ["rente_beantragen"], ["testament"], ["sr_sprechstunde"], ["bm_versammlung"], ["pr_kaffee"], ["essen", "kantine"]], nav: { label: "Amtsbereich öffnen", tab: "amt" } },
  { id: "getraenke", name: "Getränkemarkt Kessel-Quelle", sign: "KESSEL-QUELLE", x: -58, z: 10, w: 14, d: 10, h: 5, color: "#e3b24f", roof: "#7a5a22", face: -1, desc: "Minijob mit festen Schichten", actions: [["nebenjob"], ["schicht"], ["extraschicht"], ["minijob_suchen"]], nav: { label: "Schichtplan", tab: "amt" } },
  { id: "markt", name: "Discounter und Tafel", sign: "DISCOUNTER · TAFEL", x: 58, z: 10, w: 16, d: 10, h: 5, color: "#77b673", roof: "#3c5f3a", face: -1, desc: "Einkaufen, Tafel dienstags und freitags", actions: [["essen", "einkauf"], ["essen", "tafel"], ["essen", "bioeinkauf"]], nav: { label: "Essen und Vorrat", tab: "leben", sub: "essen" } },
  { id: "sparkasse", name: "Sparkasse Kesselbach", sign: "SPARKASSE", x: -18, z: -11, w: 12, d: 10, h: 8, color: "#d0645a", roof: "#6e2a25", face: 1, desc: "Konto, Rechnungen, Kredite, Börse", actions: [["kredit_aufnehmen", 1000], ["kredit_aufnehmen", 5000], ["kredit_tilgen"], ["lotto"]], nav: { label: "Finanzen öffnen", tab: "leben", sub: "finanzen" }, nav2: { label: "Börse", tab: "leben", sub: "boerse" } },
  { id: "vhs", name: "Schule & Volkshochschule", sign: "SCHULE · VHS", x: 18, z: -11, w: 14, d: 10, h: 9, color: "#b8a6d8", roof: "#5a4a78", face: 1, desc: "Kita, Schule, Ausbildung, Studium und Kurse", actions: [["kita_tag"], ["schultag"], ["klassenarbeit"], ["abschlusspruefung"], ["ausbildung_tag"], ["studium_tag"], ["kurs_besuchen"], ["handwerker_auftrag"]], nav: { label: "Kurse ansehen", tab: "amt" } },
  { id: "partei", name: "Parteihaus", sign: "PARTEIHAUS", x: -58, z: -11, w: 12, d: 10, h: 10, color: "#8191b4", roof: "#3d4866", face: 1, desc: "Ortsverein und Wahlkampf", actions: [["partei_versammlung"], ["partei_flyer"]], nav: { label: "Partei und Wahlkampf", tab: "amt" } },
  { id: "kneipe", name: "Gasthaus Goldener Hirsch", sign: "GOLDENER HIRSCH", x: 58, z: -11, w: 10, d: 8, h: 6, color: "#ece0c4", roof: "#4e2d18", face: 1, desc: "Kneipenabend oder Kellnern", actions: [["essen", "restaurant"], ["essen", "imbiss"], ["akt", "kneipe"], ["mj_kellnern"], ["akt", "freunde"], ["vip_party"]], nav: { label: "Freizeit", tab: "leben", sub: "freizeit" } },
  { id: "home", name: "Dein Zuhause", sign: "ZUHAUSE", x: -18, z: 29, w: 12, d: 10, h: 12, color: "#b98f6b", roof: "#5a3d2b", face: 1, desc: "Schlafen beendet den Tag", actions: [["laufen_lernen"], ["sprechen_lernen"], ["hausaufgaben"], ["schul_lernen"], ["memoiren"], ["essen", "kochen"], ["akt", "meditation"], ["hobby", "gaming"]], nav: { label: "Schlafen · Tag beenden", sleep: true }, nav2: { label: "Wohnung verwalten", tab: "leben", sub: "wohnen" } },
  { id: "arzt", name: "Ärztehaus am Park", sign: "ÄRZTEHAUS", x: 18, z: 29, w: 14, d: 10, h: 8, color: "#e9eef2", roof: "#8aa0b0", face: 1, desc: "Hausarzt und Psychotherapie", actions: [["arztcheck"], ["notaufnahme"], ["akt", "arzt"], ["akt", "therapie"], ["therapie_suchen"]], nav: { label: "Gesundheit", tab: "leben", sub: "freizeit" } },
  { id: "presse", name: "Redaktion Tagesblatt", sign: "TAGESBLATT", x: -58, z: 29, w: 12, d: 10, h: 7, color: "#66768a", roof: "#2f3946", face: 1, desc: "Presse und Medienspiegel", actions: [["pressemitteilung"], ["social_post", "sachlich"]], nav: { label: "Medienspiegel", tab: "welt", sub: "medien" } },
  { id: "bundestag", name: "Bundestag", sign: "BUNDESTAG", x: 0, z: -58, w: 30, d: 18, h: 12, color: "#e6e1d4", roof: "#9b9583", face: 1, desc: "Plenum und Gesetzgebung", actions: [["mdb_rede"], ["mdb_ausschuss"], ["essen", "kantine"]], nav: { label: "Gesetze", tab: "staat", sub: "gesetze" } },
  { id: "ministerien", name: "Ministerien", sign: "MINISTERIEN", x: -58, z: -58, w: 16, d: 14, h: 14, color: "#a9b3bd", roof: "#55606b", face: 1, desc: "Kabinett und Ressorts", actions: [["mi_kabinett"], ["mi_bewerben"], ["essen", "kantine"]], nav: { label: "Amtsbereich öffnen", tab: "amt" } },
  { id: "praesidialamt", name: "Präsidialamt", sign: "PRÄSIDIALAMT", x: 58, z: -58, w: 22, d: 14, h: 10, color: "#f3f0e8", roof: "#a39c88", face: 1, desc: "Sitz des Staatsoberhaupts", actions: [["pr_rede"], ["pr_staatsbesuch"], ["essen", "kantine"]], nav: { label: "Lage der Republik", tab: "staat", sub: "lage" } },
  { id: "autohaus", name: "Autohaus Kesselbach", sign: "AUTOHAUS", x: 58, z: 57, w: 18, d: 11, h: 6.5, color: "#dfe4ea", roof: "#3c4652", face: -1, desc: "Gebrauchtwagen bis Staatskarosse · Fahrschule Kesselbach", actions: [], nav: { label: "Autohaus betreten", autohaus: true }, nav2: { label: "Fahrschule", fahrschule: true } },
  { id: "kiosk", name: "Kiosk am Park", sign: "KIOSK", x: 22, z: 51, w: 6, d: 5, h: 3.6, color: "#d9b36a", roof: "#7a4b2a", face: -1, desc: "Zeitschriften, Snacks, Getränke, Rubbellose, Tabak", actions: [["essen", "imbiss"], ["pause", "brezel"], ["pause", "cappuccino"]], nav: { label: "Einkaufen", shop: "kiosk" } },
  { id: "tankstelle", name: "Tankstelle Kessel-Tank", sign: null, x: 57.9, z: 76.3, spot: true, desc: "Tanken, E-Auto laden, Waschanlage, Shop mit Kaffee und Snacks (24 h)", actions: [["pause", "cappuccino"], ["essen", "imbiss"]], nav: { label: "Tanken & Waschen", station: true } },
  { id: "marktplatz", name: "Marktplatz Kesselbach", sign: null, x: -58, z: 58, spot: true, desc: "Wahlkampf-Bühne, Stadtfest, Kundgebungen", actions: [], nav: { label: "Wahlkampf-Bühne", rally: true } },
  { id: "baeckerei", name: "Bäckerei-Stand Kesselkorn", sign: null, x: -51.4, z: 52.5, spot: true, desc: "Brötchen, Brezeln, Kaffee – schnelle Pause auf dem Marktplatz", actions: [["pause", "broetchen"], ["pause", "brezel"], ["pause", "cappuccino"], ["essen", "imbiss"]], nav: { label: "Pause machen", more: true } },
  { id: "park", name: "Bürgerpark am Kesselsee", sign: null, x: 0, z: 47.5, spot: true, desc: "Joggen, Angeln, durchatmen", actions: [["spielen"], ["pause", "nickerchen"], ["gassi"], ["akt", "joggen"], ["hobby", "angeln"], ["hobby", "laufen"]], nav: { label: "Freizeit", tab: "leben", sub: "freizeit" } },
];
export const byId = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

// Eingangspunkt (auf dem Gehweg vor der Tür)
export function door(b) {
  if (b.spot) return { x: b.x, z: b.z };
  return { x: b.x, z: b.z + b.face * (b.d / 2 + 1.0) };
}
export function nearestRoadZ(z) {
  return ROADS_Z.reduce((a, r) => (Math.abs(r - z) < Math.abs(a - z) ? r : a), ROADS_Z[0]);
}

// Aussehen des Zuhauses je nach Wohnung im Spiel
export const HOME_STYLE = {
  notunterkunft: { h: 4.5, w: 14, color: "#8b9096", roof: "#4d5257", sign: "NOTUNTERKUNFT", facade: "classic" },
  eltern: { h: 7, w: 11, color: "#d8c5a5", roof: "#7a4b32", sign: "ELTERNHAUS", facade: "old" },
  wg: { h: 12, w: 12, color: "#b98f6b", roof: "#5a3d2b", sign: "WG", facade: "classic" },
  einzimmer: { h: 15, w: 12, color: "#a8b5c0", roof: "#56626d", sign: "APARTMENTS", facade: "classic" },
  zweizimmer: { h: 11, w: 12, color: "#c8b38b", roof: "#6b4a32", sign: "WOHNHAUS", facade: "old" },
  altbau: { h: 14, w: 12, color: "#e3d3b1", roof: "#8c5b3f", sign: "ALTBAU", facade: "old" },
  penthouse: { h: 26, w: 12, color: "#9fb4c9", roof: "#405569", sign: "PENTHOUSE", facade: "glass" },
  etw: { h: 14, w: 12, color: "#cfd8dc", roof: "#5d6a70", sign: "EIGENTUM", facade: "glass" },
  villa: { h: 6.5, w: 16, color: "#f1ede3", roof: "#6f6a5c", sign: "VILLA", facade: "classic" },
  sanierung: { h: 7.5, w: 12, color: "#8f877c", roof: "#5b4c42", sign: "LINDENWEG 7", facade: "old" },
  eigenheim: { h: 7.5, w: 12, color: "#ece2cf", roof: "#8a3f2e", sign: "LINDENWEG 7", facade: "old" },
};
// Stellplatz des eigenen Autos neben dem Haus (Front Richtung Straße)
export const HOME_PARK = { x: -7.6, z: 31.2, ry: 0 };
// Plätze ohne Bäume und Stadtmöbel
export const PLAZAS = [
  { x: -58, z: 59, w: 24, d: 18 },
  { x: -7.6, z: 27.5, w: 4.4, d: 15 },
  { x: 58, z: 47.5, w: 20, d: 5 },
  { x: -48.6, z: 52.5, w: 7, d: 6 },
  { x: -8.5, z: 45.6, w: 6, d: 3.4 },
  { x: 44.5, z: 45.6, w: 6, d: 3.4 },
];
export const RALLY = { x: -58, z: 64.5, crowdZ: 57 };

// Wohin die Mitspieler je nach Rang gehen
export const BOT_PLACES = {
  0: ["jobcenter", "markt", "getraenke", "park"],
  1: ["getraenke", "jobcenter", "markt"],
  2: ["rathaus", "partei", "vhs"],
  3: ["jobcenter", "sparkasse", "kneipe"],
  4: ["rathaus", "partei", "presse"],
  5: ["rathaus", "presse", "sparkasse"],
  6: ["bundestag", "partei", "presse"],
  7: ["ministerien", "bundestag"],
  8: ["bundestag", "praesidialamt", "ministerien"],
  9: ["praesidialamt", "bundestag"],
};

export function zoneName(x, z) {
  if (z > 44 && x < -44) return "Marktplatz";
  if (z > 44 && x > 44) return "Autohaus am Park";
  if (z > 44) return "Bürgerpark";
  if (z < -40) return "Regierungsviertel";
  if (z < -4) return "Innenstadt Süd";
  if (z < 36) return "Innenstadt Nord";
  return "Parkallee";
}

// Ampelphasen (Sekunden): Straßen entlang x und entlang z wechseln sich ab
export const LIGHT_CYCLE = 20;
export function lightState(axis, t) {
  const c = ((t % LIGHT_CYCLE) + LIGHT_CYCLE) % LIGHT_CYCLE;
  if (axis === "x") return c < 8 ? "green" : c < 10 ? "yellow" : "red";
  return c < 10 ? "red" : c < 18 ? "green" : "yellow";
}
export const CROSSINGS = [];
for (const r of ROADS_X) for (const z of ROADS_Z) if (z >= r.from && z <= r.to) CROSSINGS.push({ x: r.x, z });
// Parkplatz hinter dem Discounter
export const PARKING = { x: 58, z: 25, w: 16, d: 9 };
export const BUS_STOPS = [
  { x: -29.6, z: 5.25, name: "Jobcenter" },
  { x: 29.8, z: 5.25, name: "Rathaus" },
  { x: 8, z: -41.6, name: "Bundestag", face: 1 },
  { x: -8.5, z: 45.3, name: "Bürgerpark" },
  { x: 44.5, z: 45.3, name: "Autohaus / Kiosk" },
];
// Snack- und Kaffeeautomat neben jeder Haltestelle (lokale x-Verschiebung)
export const STOP_RADIUS = 3.2;
// Stationen auf der Straße: direkt in der Stadt bedienen statt am Handy
// kind: atm (Geldautomat), post (gelber Briefkasten), pfand (Mülleimer), bank (Parkbank)
export const STREET_SPOTS = [
  // Positionen: Geldautomat links neben der Tür (Fassade), Briefkasten wie in details.js
  { id: "atm-sparkasse", kind: "atm", x: -23.2, z: -5.4, name: "Geldautomat Sparkasse", face: 1 },
  { id: "atm-rathaus", kind: "atm", x: 10.4, z: 5.4, name: "Geldautomat am Rathaus", face: -1 },
  { id: "post-rathaus", kind: "post", x: 18 + 18 * 0.33, z: 5 - 0.5, name: "Briefkasten am Rathaus" },
  { id: "post-sparkasse", kind: "post", x: -18 + 12 * 0.33, z: -5 + 0.5, name: "Briefkasten an der Sparkasse" },
  { id: "pfand-park", kind: "pfand", x: 6, z: 45.6, name: "Mülleimer am Bürgerpark" },
  { id: "pfand-markt", kind: "pfand", x: -54, z: 46, name: "Mülleimer am Marktplatz" },
  // vor einer der Ufer-Bänke (Bank 8 bei x = 5, z = 47,6), nicht auf dem Park-Eingangsring
  { id: "bank-see", kind: "bank", x: 13.1, z: 53.5, name: "Parkbank am Kesselsee" },
];
export const SPOT_RADIUS = 1.8;
