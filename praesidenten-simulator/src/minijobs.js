// =====================================================================
//  Nebenjobs mit 10-Sekunden-Minispiel
//  Vor bestimmten Arbeitsaktionen läuft ein kurzes Minispiel. Das Ergebnis
//  bringt Leistungsprämie/Trinkgeld, Erfahrung und eine bessere Beurteilung.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx } from "./engine.js";

// Aktion → Minispiel und Prämie (Euro bei 100 Punkten)
export const MINI_ACTIONS = {
  schicht: { game: "pakete", title: "Leergut sortieren", sub: "Getränkemarkt Kessel-Quelle · Schicht", bonus: 14 },
  extraschicht: { game: "regale", title: "Regal einräumen", sub: "Getränkemarkt Kessel-Quelle · Zusatzschicht", bonus: 16 },
  mj_lager: { game: "pakete", title: "Pakete sortieren", sub: "LogiTrans · Kommissionierung", bonus: 22 },
  mj_kellnern: { game: "regale", title: "Tresen auffüllen", sub: "Goldener Hirsch · Spätschicht", bonus: 18 },
};

export function miniBonus(g, id, score) {
  const M = MINI_ACTIONS[id];
  const p = g.player;
  if (!M || score == null) return [];
  const out = [];
  const s = Math.max(0, Math.min(100, score));
  const euro = Math.round((M.bonus * s) / 100);
  fx(p, { geld: euro, erfahrung: s >= 65 ? 0.3 : 0.1, psyche: s >= 90 ? 2 : s < 30 ? -1 : 0, stress: s < 30 ? 2 : 0 }, out, g);
  if (id === "schicht" || id === "extraschicht") p.flags.beurteilung = Math.max(0, Math.min(100, (p.flags.beurteilung ?? 50) + (s - 50) / 20));
  if (euro && (id === "schicht" || id === "extraschicht" || id === "mj_lager" || id === "mj_kellnern")) p.minijobMonat = (p.minijobMonat || 0) + euro;
  p.flags.miniBest = Math.max(p.flags.miniBest || 0, s);
  p.flags.miniCount = (p.flags.miniCount || 0) + 1;
  return out;
}
