// =====================================================================
//  Renovierung: Sanierungsobjekt Lindenweg 7
//  Gewerke selbst erledigen (Minispiel, Material, Zeit) oder Handwerker
//  beauftragen (teuer, fertig nach einigen Tagen). Danach einziehen.
//  Spieleentwickler: Niyadim
// =====================================================================
import { fx, addMail, log, moveTo } from "./engine.js";
import { round2 } from "./util.js";
import { renoDiscount } from "./extras.js";

export const RENO_TASKS = {
  strom: { name: "Elektrik erneuern", icon: "zap", game: "kabel", material: 420, hours: 3, energie: 22, worker: { name: "Elektro Brandt GmbH", cost: 2800, days: 2 }, tip: "Zuerst: Ohne Strom kein Licht und kein Werkzeug." },
  heizung: { name: "Heizung reparieren", icon: "activity", game: "rohre", material: 1150, hours: 3, energie: 24, worker: { name: "Heizung & Sanitär Kowalski", cost: 4300, days: 3 }, tip: "Ohne Heizung wird es im Winter ungemütlich (Gesundheit)." },
  waende: { name: "Wände streichen", icon: "home", game: "streichen", material: 180, hours: 3, energie: 20, worker: { name: "Malerbetrieb Farbenfroh", cost: 1450, days: 2 }, tip: "Wandfarbe vorher auswählen." },
  boden: { name: "Boden verlegen", icon: "file", game: "dielen", material: 960, hours: 4, energie: 24, worker: { name: "Parkett Schneider", cost: 2300, days: 2 }, tip: "Eichendielen, schwimmend verlegt." },
};
export const FURNITURE = {
  bett: { name: "Bett mit Matratze", price: 399, need: true },
  kueche: { name: "Einbauküche", price: 2490, need: true },
  sofa: { name: "Sofa", price: 649, need: true },
  tisch: { name: "Esstisch mit Stühlen", price: 289 },
  tv: { name: "Fernseher", price: 549 },
  schreibtisch: { name: "Schreibtisch", price: 199 },
  regal: { name: "Bücherregal", price: 159 },
  teppich: { name: "Teppich", price: 129 },
  pflanze: { name: "Zimmerpflanze", price: 39 },
  lampe: { name: "Stehlampe", price: 79 },
};
export const WALL_COLORS = { creme: ["Creme", "#efe3cc"], salbei: ["Salbeigrün", "#b9c9a8"], taube: ["Taubengrau", "#c9c4bd"], himmel: ["Himmelblau", "#bcd3e6"], terrakotta: ["Terrakotta", "#d8a07a"] };
export const RENO_VALUE = 92000; // Marktwert nach der Sanierung

export function newReno() {
  return { strom: 0, heizung: 0, waende: 0, boden: 0, material: {}, workers: [], moebel: [], farbe: "creme", started: null, diy: 0 };
}
export function isReno(p) {
  return p.housing === "sanierung" || p.housing === "eigenheim";
}
export function renoProgress(r) {
  if (!r) return 0;
  return (r.strom + r.heizung + r.waende + r.boden) / 400;
}
export function missingForMoveIn(p) {
  const r = p.reno;
  if (!r) return ["Kein Sanierungsobjekt"];
  const miss = [];
  for (const [k, t] of Object.entries(RENO_TASKS)) if (r[k] < 100) miss.push(`${t.name} (${Math.round(r[k])} %)`);
  for (const [k, f] of Object.entries(FURNITURE)) if (f.need && !r.moebel.includes(k)) miss.push(f.name);
  return miss;
}

// Selbst machen: Ergebnis des Minispiels (0–100) bestimmt den Fortschritt
export function renoDIY(g, task, score) {
  const p = g.player;
  const r = p.reno;
  const T = RENO_TASKS[task];
  if (!r || p.housing !== "sanierung") return { error: "Kein Sanierungsobjekt" };
  if (r[task] >= 100) return { error: "Schon erledigt" };
  if (r.workers.some((w) => w.task === task)) return { error: "Ein Handwerker arbeitet bereits daran" };
  if (p.energie < T.energie) return { error: "Zu wenig Energie" };
  if (task !== "strom" && r.strom < 100 && (task === "heizung" || task === "boden")) return { error: "Zuerst die Elektrik erneuern (Werkzeug braucht Strom)" };
  const out = [];
  if (!r.material[task]) {
    // Baumaterial-Gutschrift (z. B. Konjunkturpaket der Admins) wird zuerst verbraucht
    // Handwerker-Talente senken die Materialkosten (bis 40 %)
    const mat = Math.round(T.material * (1 - renoDiscount(p)));
    const credit = Math.min(p.flags.baumaterial || 0, mat);
    const cost = mat - credit;
    if (cost > 0 && p.money - cost < -500) return { error: `Material kostet ${cost} € – nicht genug Geld` };
    if (credit) p.flags.baumaterial = round2(p.flags.baumaterial - credit);
    if (cost) fx(p, { geld: -cost }, out, g);
    r.material[task] = true;
  }
  fx(p, { energie: -T.energie, stress: score < 40 ? 6 : 2, psyche: score >= 65 ? 2 : 0 }, out, g);
  const gain = Math.round(score * 0.55 + 8);
  r[task] = Math.min(100, r[task] + gain);
  r.diy++;
  r.started ??= g.day;
  log(g, "leben", `Renovierung: ${T.name} selbst gemacht (+${gain} %, jetzt ${r[task]} %).`, "good");
  return { msg: r[task] >= 100 ? `${T.name}: fertig!` : `${T.name}: +${gain} % (jetzt ${r[task]} %). Noch einmal ran!`, tone: "good", title: "Renovierung", deltas: out, sfx: r[task] >= 100 ? "success" : "tap" };
}

export function renoHire(g, task) {
  const p = g.player;
  const r = p.reno;
  const T = RENO_TASKS[task];
  if (!r || p.housing !== "sanierung") return { error: "Kein Sanierungsobjekt" };
  if (r[task] >= 100) return { error: "Schon erledigt" };
  if (r.workers.some((w) => w.task === task)) return { error: "Bereits beauftragt" };
  if (p.money - T.worker.cost < -500) return { error: `${T.worker.name} verlangt ${T.worker.cost} € – nicht genug Geld` };
  const out = [];
  fx(p, { geld: -T.worker.cost }, out, g);
  r.workers.push({ task, until: g.day + T.worker.days, name: T.worker.name });
  r.started ??= g.day;
  return { msg: `${T.worker.name} ist beauftragt und in ${T.worker.days} Tagen fertig.`, tone: "good", title: "Handwerker", deltas: out };
}

export function setWallColor(g, key) {
  const r = g.player.reno;
  if (!r || !WALL_COLORS[key]) return { error: "Unbekannte Farbe" };
  r.farbe = key;
  return { msg: `Wandfarbe: ${WALL_COLORS[key][0]}.`, tone: "neutral", title: "Renovierung" };
}

export function buyFurniture(g, id) {
  const p = g.player;
  const r = p.reno;
  const F = FURNITURE[id];
  if (!r || !isReno(p)) return { error: "Kein eigenes Haus" };
  if (!F || r.moebel.includes(id)) return { error: "Schon vorhanden" };
  if (p.money - F.price < -500) return { error: "Nicht genug Geld" };
  const out = [];
  fx(p, { geld: -F.price, psyche: 1 }, out, g);
  r.moebel.push(id);
  return { msg: `${F.name} geliefert und aufgebaut.`, tone: "good", title: "Möbelhaus", deltas: out, sfx: "coin" };
}

export function moveIn(g) {
  const p = g.player;
  const miss = missingForMoveIn(p);
  if (p.housing !== "sanierung") return { error: "Nichts zum Einziehen" };
  if (miss.length) return { error: "Noch nicht fertig: " + miss.join(", ") };
  const out = [];
  moveTo(g, p, "eigenheim");
  const prop = p.props.find((x) => x.type === "sanierung");
  if (prop) {
    prop.type = "eigenheim";
    prop.name = "Eigenheim Lindenweg 7 (saniert)";
    prop.value = RENO_VALUE;
  }
  fx(p, { psyche: 10, stress: -12, ansehen: 4, familie: 6 }, out, g);
  addMail(g, { from: "Stadt Kesselbach · Bauaufsicht", subject: "Abnahme Ihrer Sanierung", body: `Die Sanierung des Hauses Lindenweg 7 ist abgenommen. Marktwert laut Gutachten: ${RENO_VALUE.toLocaleString("de-DE")} €. Willkommen im Eigenheim!` });
  log(g, "leben", "Eingezogen: Eigenheim Lindenweg 7.", "good");
  return { msg: "Du bist eingezogen! Das Haus ist jetzt ca. 92.000 € wert.", tone: "good", title: "Eigenheim", deltas: out, sfx: "levelup" };
}

// Täglich: Handwerker werden fertig, Leben auf der Baustelle ist anstrengend
export function renoDaily(g) {
  const p = g.player;
  const r = p.reno;
  if (!r) return;
  for (const w of [...r.workers]) {
    if (w.until <= g.day) {
      r[w.task] = 100;
      r.workers = r.workers.filter((x) => x !== w);
      addMail(g, { from: w.name, subject: `Fertig: ${RENO_TASKS[w.task].name}`, body: `Guten Tag,\n\ndie Arbeiten „${RENO_TASKS[w.task].name}“ im Lindenweg 7 sind abgeschlossen. Die Rechnung wurde bereits beglichen.\n\nMit freundlichen Grüßen\n${w.name}` });
    }
  }
  if (p.housing === "sanierung") {
    if (r.heizung < 100) fx(p, { gesundheit: -0.6, stress: 1 }, null, g);
    if (r.strom < 100) fx(p, { psyche: -0.6 }, null, g);
  }
}
export const renoCostSummary = (r) => round2(Object.entries(RENO_TASKS).reduce((s, [k, t]) => s + (r?.material?.[k] ? t.material : 0), 0));
