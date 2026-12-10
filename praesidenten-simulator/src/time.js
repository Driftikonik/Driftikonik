// =====================================================================
//  Uhrzeit als Ressource: Dauer von Aktionen, Öffnungszeiten, Nachtruhe
//  Ein Spieltag beginnt um 7:00 Uhr. Laufen in der Stadt kostet Zeit
//  (1 Spielstunde = 30 Sekunden), jede Aktion kostet zusätzlich Stunden.
//  Spieleentwickler: Niyadim
// =====================================================================
import { ACTIONS } from "./actions.js";
import { weekday } from "./util.js";
import { PAUSE, travelCost } from "./needs.js";
import { currentJob, jobZeit, JOB } from "./jobs.js";

export const DAY_START = 7;
export const LATE = 23; // Warnung
export const COLLAPSE = 25.5; // 1:30 Uhr: man schläft erschöpft ein

const BY_CAT = { jobcenter: 1.5, karriere: 2, arbeit: 4, bildung: 3, politik: 2, geheim: 1.5, krise: 1, leben: 1, finanzen: 0.25, mitspieler: 0.5 };
const BY_ID = {
  schicht: 6, extraschicht: 4, mj_zeitung: 2.5, mj_kellnern: 5, mj_lager: 5, mj_liefern: 4, mj_nachhilfe: 2, mj_schwarz: 5, mj_flaschen: 2,
  task: 2, pr_kaffee: 0.5, akte: 1, sb_beratung: 1.5, sb_ueberstunden: 3, kurs_anmelden: 0.5, kurs_besuchen: 3, jc_termin: 2, jc_vm: 0.5,
  bewerbung: 2, bewerbung_sb: 2, minijob_suchen: 1.5, social_post: 0.3, lotto: 0.2, bill_pay: 0.1, lastschrift: 0.1, aktie_kaufen: 0.1, aktie_verkaufen: 0.1,
  date_app: 0.5, partner_date: 3, partner_zusammen: 1, partner_antrag: 2, familie_besuch: 4, familie_anruf: 0.5, kind_zeit: 2, therapie_suchen: 0.5,
  notaufnahme: 3, gassi: 0.75, handwerker_auftrag: 4, vip_party: 4, geheimdienst: 1, ausschuss: 3, wk_tvduell: 3, mdb_rede: 2, pr_staatsbesuch: 8, mi_dienstreise: 8, mi_talkshow: 3, rat_vote: 1, mdb_vote: 0.5,
};
const ESSEN = { einkauf: 1, bioeinkauf: 1, kochen: 1, imbiss: 0.5, liefer: 0.3, restaurant: 2, kantine: 0.5, tafel: 1.5, catering: 0.5 };
const AKT = { joggen: 1, gym: 1.5, kino: 3, kneipe: 3, ehrenamt: 4, meditation: 0.5, freunde: 3, arzt: 2, wochenende: 1, urlaub: 1, therapie: 1.5 };

// now/g (optional): Arbeitstag im Beruf dauert bis Feierabend (mindestens 1 Stunde)
export function actionHours(id, arg, now, g) {
  if (id === "job_arbeiten" && g?.player?.job && currentJob(g.player)) {
    // wer bis zu 1 Stunde früher kommt, wartet auf den Arbeitsbeginn – Ende ist immer der Feierabend
    const z = jobZeit(currentJob(g.player));
    return Math.round(Math.max(1, z.bis - (Number.isFinite(now) ? now : z.von)) * 100) / 100;
  }
  if (id === "essen") return ESSEN[arg] ?? 1;
  if (id === "pause") return PAUSE[arg]?.hours ?? 0.1;
  if (id === "reisen") return travelCost(arg?.mode, arg?.from, arg?.to)?.hours ?? 0.3;
  if (id === "akt") return AKT[arg] ?? 1.5;
  if (id === "hobby") return 1.5;
  if (BY_ID[id] != null) return BY_ID[id];
  return BY_CAT[ACTIONS[id]?.cat] ?? 1;
}

// Öffnungszeiten (Stunden; über 24 = nach Mitternacht)
const WK = [1, 2, 3, 4, 5];
const ALL = [0, 1, 2, 3, 4, 5, 6];
export const OPEN = {
  jobcenter: { days: WK, from: 7.5, to: 16, label: "Mo–Fr 7:30–16 Uhr", staff: (r) => r === 3 },
  sparkasse: { days: WK, from: 9, to: 17, label: "Mo–Fr 9–17 Uhr (Geldautomat 24 h)" },
  markt: { days: [1, 2, 3, 4, 5, 6], from: 7, to: 21, label: "Mo–Sa 7–21 Uhr" },
  kiosk: { days: ALL, from: 6, to: 23, label: "täglich 6–23 Uhr" },
  getraenke: { days: [1, 2, 3, 4, 5, 6], from: 8, to: 20, label: "Mo–Sa 8–20 Uhr", staff: (r) => r === 1 },
  vhs: { days: WK, from: 8, to: 21, label: "Mo–Fr 8–21 Uhr" },
  arzt: { days: WK, from: 7.5, to: 18, label: "Mo–Fr 7:30–18 Uhr" },
  rathaus: { days: WK, from: 7, to: 18, label: "Mo–Fr 7–18 Uhr", staff: (r) => r >= 2 && r <= 5 },
  partei: { days: ALL, from: 9, to: 22, label: "täglich 9–22 Uhr" },
  kneipe: { days: ALL, from: 16, to: 26, label: "täglich 16–2 Uhr" },
  presse: { days: ALL, from: 7, to: 23, label: "täglich 7–23 Uhr" },
  bundestag: { days: WK, from: 7, to: 20, label: "Mo–Fr 7–20 Uhr (Besucherdienst)", staff: (r) => r >= 6 },
  ministerien: { days: WK, from: 7, to: 20, label: "Mo–Fr 7–20 Uhr", staff: (r) => r >= 7 },
  praesidialamt: { days: WK, from: 8, to: 18, label: "Mo–Fr 8–18 Uhr", staff: (r) => r >= 8 },
};

export function isOpen(g, id, hours) {
  const o = OPEN[id];
  if (!o) return { open: true };
  const h = hours ?? g.clock ?? DAY_START;
  const r = g.player.rank;
  if (o.staff?.(r)) return { open: true, staff: true, label: "Mitarbeiterzugang" };
  const job = g.player.job && JOB[g.player.job.id];
  if (job && job.place === id && h >= jobZeit(job).von - 1 && h < jobZeit(job).bis + 0.5) return { open: true, staff: true, label: "Mitarbeiterzugang" };
  const wd = weekday(g.day);
  // nach Mitternacht zählt noch der Vortag (Kneipe bis 2 Uhr)
  const ok = o.days.includes(wd) && h >= o.from && h < o.to;
  return { open: ok, label: o.label, opensAt: o.from };
}

export function clockOf(g) {
  return Number.isFinite(g.clock) ? g.clock : DAY_START;
}
