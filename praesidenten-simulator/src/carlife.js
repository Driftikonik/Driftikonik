// =====================================================================
//  Rund ums Auto (2.3): echter Tank, Tankstelle und Ladesäule,
//  Schmutz und Waschanlage, Tuning in der Werkstatt, Blitzer mit
//  Bußgeld und Punkten, Fahrverbot und Taxifahrten mit Bewertung.
//  Alle Namen (Kessel-Tank, KesselRide …) sind erfunden.
//  Spieleentwickler: Niyadim
// =====================================================================
import { CARS, activeCar, garage, hasB, addKm } from "./cars.js";
import { fx, log, addMail, issueBill, lawActive } from "./engine.js";
import { round2, fmtEUR, uid } from "./util.js";
import * as L from "./world/layout.js";

// ---------------- Tank ----------------
export const PRICE = { benzin: 1.79, strom: 0.49 }; // € je Liter / je kWh an der Säule
export const tankSize = (C) => (C?.ev ? 64 : C?.style === "suv" || C?.style === "van" ? 70 : C?.style === "sport" ? 66 : 50);
// Verbrauch je echtem km: Benziner aus den Spritkosten (≈ 5–11 l/100 km), E-Autos 16 kWh/100 km
const perKm = (C) => (C?.ev ? 0.16 : (C?.fuel || 0) / PRICE.benzin);
// Anteil des Tanks je gefahrenem Meter in der 3D-Welt
export const fuelPerMeter = (C) => (needsFuel(C) ? (KM_SCALE * perKm(C)) / tankSize(C) / 1000 : 0);
export const consumption = (C) => Math.round(perKm(C) * 1000) / 10; // je 100 km
// Spielwelt-Kilometer zählen zehnfach (die Stadt ist klein, der Alltag nicht)
export const KM_SCALE = 10;
export const needsFuel = (C) => !!C && !C.lease && (C.fuel || 0) > 0;

export function tankOf(car) {
  if (!car) return null;
  if (car.tank == null || !Number.isFinite(car.tank)) car.tank = 0.85; // alte Spielstände: fast voll
  return car.tank;
}
// Liter (kWh) im Tank und Reichweite in echten km
export function tankInfo(car) {
  const C = car && CARS[car.model];
  if (!needsFuel(C)) return null;
  const t = tankOf(car);
  const size = tankSize(C);
  const left = t * size;
  return { ev: !!C.ev, frac: t, liter: round2(left), size, rangeKm: Math.round(left / Math.max(1e-6, perKm(C))), unit: C.ev ? "kWh" : "l", empty: t <= 0.001, low: t < 0.15 };
}
// Verbrauch beim Fahren (km = Spielwelt-Kilometer). Liefert true, wenn der Tank gerade leer wurde.
export function burnFuel(car, km) {
  const C = car && CARS[car.model];
  if (!needsFuel(C) || !(km > 0)) return false;
  const before = tankOf(car);
  car.tank = Math.max(0, before - (km * KM_SCALE * perKm(C)) / tankSize(C));
  return before > 0 && car.tank <= 0;
}
// Tanken / Laden an der Säule. amount = Euro-Grenze (optional, sonst voll)
export function refuel(g, { amount = null } = {}) {
  const p = g.player;
  const car = activeCar(p);
  const C = car && CARS[car.model];
  if (!needsFuel(C)) return { error: "Dieses Auto musst du nicht selbst tanken." };
  const size = tankSize(C);
  const price = C.ev ? round2(PRICE.strom * (lawActive(g, "klima") ? 0.8 : 1)) : PRICE.benzin;
  const space = (1 - tankOf(car)) * size;
  if (space < 0.5) return { error: C.ev ? "Der Akku ist schon voll." : "Der Tank ist schon voll." };
  let litres = space;
  if (amount != null) litres = Math.min(space, amount / price);
  const affordable = Math.max(0, (p.money + 500) / price); // Dispo bis −500 € an der Kasse
  litres = Math.min(litres, affordable);
  if (litres < 0.5) return { error: "Zu wenig Geld zum Tanken." };
  const cost = round2(litres * price);
  const out = [];
  fx(p, { geld: -cost }, out, g);
  car.tank = Math.min(1, tankOf(car) + litres / size);
  p.flags.getankt = (p.flags.getankt || 0) + 1;
  log(g, "finanzen", `${C.ev ? "Geladen" : "Getankt"}: ${round2(litres)} ${C.ev ? "kWh" : "Liter"} für ${fmtEUR(cost, true)} (Kessel-Tank).`, "neutral");
  return { msg: `${round2(litres).toLocaleString("de-DE")} ${C.ev ? "kWh geladen" : "Liter getankt"} für ${fmtEUR(cost, true)}. ${car.tank >= 0.99 ? (C.ev ? "Akku voll." : "Tank voll.") : ""}`.trim(), title: C.ev ? "Ladesäule" : "Tankstelle", tone: "good", deltas: out, sfx: "coin", litres: round2(litres), cost };
}
// Gefahrene Strecke aus der 3D-Welt: Kilometerzähler, Tank und Schmutz
export function driveKm(g, km) {
  if (!(km > 0)) return null;
  addKm(g, km);
  const car = activeCar(g.player);
  if (!car) return null;
  addDirt(car, km, ["regen", "gewitter", "schnee"].includes(g.weather?.type));
  return burnFuel(car, km) ? "leer" : null;
}
// Pannendienst bei leerem Tank: bringt 10 Liter (oder lädt 15 kWh) für 79 €
export function breakdownHelp(g) {
  const p = g.player;
  const car = activeCar(p);
  const C = car && CARS[car.model];
  if (!needsFuel(C)) return { error: "Kein Auto mit leerem Tank." };
  if (tankOf(car) > 0.05) return { error: "Der Tank ist nicht leer." };
  const out = [];
  fx(p, { geld: -79, stress: 4 }, out, g);
  car.tank = Math.min(1, tankOf(car) + (C.ev ? 15 : 10) / tankSize(C));
  log(g, "finanzen", "Kessel-Pannendienst: Notfall-Sprit gebracht (79 €).", "bad");
  return { msg: C.ev ? "Der Pannendienst hat deinen Akku für die Fahrt zur Ladesäule nachgeladen (79 €)." : "Der Pannendienst hat 10 Liter gebracht (79 €). Fahr zur Tankstelle!", title: "Pannendienst", tone: "neutral", deltas: out, sfx: "coin" };
}

// ---------------- Schmutz und Waschanlage ----------------
export const WASH = { basis: { name: "Waschstraße Basis", price: 8 }, premium: { name: "Waschstraße Premium mit Wachs", price: 15, shine: true } };
export const dirtOf = (car) => Math.max(0, Math.min(1, car?.dirt || 0));
export function addDirt(car, km, rain = false) {
  if (!car || !(km > 0)) return;
  car.dirt = Math.min(1, dirtOf(car) + km * (rain ? 0.09 : 0.035));
}
// täglich ein wenig Staub, bei Regen mehr
export function dirtDaily(car, rain) {
  if (car) car.dirt = Math.min(1, dirtOf(car) + (rain ? 0.05 : 0.015));
}
export function washCar(g, kind = "basis") {
  const p = g.player;
  const car = activeCar(p);
  const W = WASH[kind];
  if (!car || !W) return { error: "Kein Auto zum Waschen." };
  if (dirtOf(car) < 0.05 && !(W.shine && !car.wax)) return { error: "Dein Auto ist schon blitzsauber." };
  const out = [];
  fx(p, { geld: -W.price, psyche: 2 }, out, g);
  car.dirt = 0;
  if (W.shine) car.wax = 7; // Wachs glänzt eine Woche lang
  log(g, "leben", `${W.name}: Auto gewaschen (${fmtEUR(W.price)}).`, "neutral");
  return { msg: W.shine ? "Frisch gewaschen und gewachst – der Lack glänzt wie neu!" : "Frisch gewaschen – sauber und glänzend.", title: "Waschanlage", tone: "good", deltas: out, sfx: "success" };
}

// ---------------- Tuning (Werkstatt im Autohaus) ----------------
export const TUNE = {
  folie: { name: "Folierung (neue Farbe)", price: 1200, desc: "Dein Auto in einer neuen Farbe – Lack bleibt geschützt." },
  felgen: { name: "Sportfelgen", price: 900, opts: { silber: "Silber", schwarz: "Schwarz glänzend", gold: "Gold", chrom: "Chrom" }, desc: "Größere Felgen in deiner Lieblingsfarbe." },
  tiefer: { name: "Tieferlegung", price: 650, desc: "3 cm tiefer – sportlicher Auftritt, Kurven etwas stabiler." },
  chip: { name: "Leistungssteigerung", price: 1500, desc: "Mehr Kraft: schneller beschleunigen, etwas höhere Spitze. Verbraucht etwas mehr." },
  auspuff: { name: "Sportauspuff", price: 700, desc: "Kräftigerer Motorsound. Nicht bei Elektroautos." },
  toenung: { name: "Scheibentönung", price: 300, desc: "Dunklere hintere Scheiben." },
};
export const TUNE_COLORS = ["#e9e9e7", "#16181c", "#b3261e", "#2f5fa8", "#1f6b4a", "#e7c463", "#ff7a1a", "#7a3fa8", "#9aa1a8", "#3fbcac"];
export function tuneOf(car) {
  return car?.tune || {};
}
export function tuneReq(g, part, val) {
  const p = g.player;
  const car = activeCar(p);
  const C = car && CARS[car.model];
  const T = TUNE[part];
  if (!car || !T) return "Kein Auto oder unbekanntes Teil";
  if (C.lease) return "Dienst- und Staatsfahrzeuge dürfen nicht verändert werden";
  if (part === "auspuff" && C.ev) return "Elektroautos haben keinen Auspuff";
  if (part === "folie" && !TUNE_COLORS.includes(val)) return "Diese Farbe gibt es nicht";
  if (part === "felgen" && !T.opts[val]) return "Diese Felgen gibt es nicht";
  const t = tuneOf(car);
  if (part === "folie" ? (t.folie || car.color) === val : part === "felgen" ? t.felgen === val : !!t[part]) return "Schon eingebaut";
  if (p.money - T.price < -500) return `Zu wenig Geld (${fmtEUR(T.price)})`;
  return true;
}
export function buyTune(g, part, val = true) {
  const ok = tuneReq(g, part, val);
  if (ok !== true) return { error: ok };
  const car = activeCar(g.player);
  const T = TUNE[part];
  const out = [];
  fx(g.player, { geld: -T.price, psyche: 2 }, out, g);
  car.tune = { ...tuneOf(car), [part]: val };
  car.value = round2((car.value || 0) + T.price * 0.3);
  log(g, "leben", `Werkstatt: ${T.name}${part === "felgen" ? ` (${T.opts[val]})` : ""} für ${fmtEUR(T.price)}.`, "neutral");
  return { msg: `${T.name} ist eingebaut. Steig ein und probier es aus!`, title: "Werkstatt", tone: "good", deltas: out, sfx: "success" };
}
// Fahrwerte mit Tuning (für die Fahrphysik)
export function tunedSpec(car, spec) {
  const t = tuneOf(car);
  const s = { ...spec };
  if (t.chip) {
    s.accel = (s.accel || 8) * 1.14;
    s.speed = (s.speed || 18) * 1.06;
  }
  if (t.tiefer) s.grip = 1.08;
  return s;
}
export const carColor = (car) => tuneOf(car).folie || car?.color;

// ---------------- Blitzer ----------------
// Feste Blitzer an den Hauptstraßen (Tempo 50). x/z = Standort, axis = Fahrtrichtung der Straße
export const SPEED_LIMIT = 50;
export const CAMERAS = [
  // dir: von welcher Seite der Verkehr ankommt (Rechtsverkehr; dort steht das Tempo-50-Schild)
  { id: "b-ost", x: 36 - L.ROAD_W / 2 - 1.2, z: 20, axis: "z", dir: -1, name: "Blitzer Oststraße" },
  { id: "b-mitte", x: -6, z: -(L.ROAD_W / 2 + 1.2), axis: "x", dir: 1, name: "Blitzer Hauptstraße" },
  { id: "b-west", x: -36 + L.ROAD_W / 2 + 1.2, z: -18, axis: "z", dir: 1, name: "Blitzer Weststraße" },
];
// Bußgeld innerorts (angelehnt an den echten Katalog, vereinfacht)
export function fineFor(over) {
  if (over <= 0) return null;
  if (over <= 10) return { amount: 30, points: 0, ban: 0 };
  if (over <= 15) return { amount: 50, points: 0, ban: 0 };
  if (over <= 20) return { amount: 70, points: 0, ban: 0 };
  if (over <= 25) return { amount: 115, points: 1, ban: 0 };
  if (over <= 30) return { amount: 180, points: 1, ban: 0 };
  return { amount: 260, points: 2, ban: 7 };
}
// Gemessen: kmh = Tempo beim Vorbeifahren. Toleranz 3 km/h wie bei echten Messungen.
export function speedTicket(g, cam, kmh) {
  const p = g.player;
  const over = Math.floor(kmh - 3 - SPEED_LIMIT);
  const f = fineFor(over);
  if (!f) return null;
  p.flags.blitz = (p.flags.blitz || 0) + 1;
  p.punkte = (p.punkte || 0) + f.points;
  const az = `BG-${100000 + ((g.day * 7919 + p.flags.blitz * 104729) % 899999)}`;
  issueBill(g, p, { from: "Bußgeldstelle Kesselbach", title: `Bußgeld: ${over} km/h zu schnell (${cam.name})`, amount: f.amount, dueIn: 14 });
  let banMsg = "";
  if (f.ban) {
    p.fahrverbot = Math.max(p.fahrverbot || 0, g.day + f.ban);
    banMsg = ` Dazu ${f.ban} Tage Fahrverbot.`;
  }
  if ((p.punkte || 0) >= 8 && p.licenses?.B) {
    delete p.licenses.B;
    p.punkte = 0;
    addMail(g, { from: "Fahrerlaubnisbehörde Kesselbach", subject: "Entzug der Fahrerlaubnis", body: "Sie haben 8 Punkte im Fahreignungsregister erreicht. Ihre Fahrerlaubnis Klasse B wird entzogen. Eine neue Prüfung ist in der Fahrschule möglich." });
    banMsg += " Mit 8 Punkten ist der Führerschein weg!";
  }
  fx(p, { stress: 3, ansehen: p.rank >= 4 ? -0.6 : 0 }, null, g);
  addMail(g, { from: "Bußgeldstelle Kesselbach", subject: `Anhörung ${az}: Geschwindigkeitsverstoß`, body: `Am ${cam.name} wurden Sie mit ${Math.round(kmh)} km/h gemessen (erlaubt: ${SPEED_LIMIT} km/h, abzüglich Toleranz: ${over} km/h zu schnell).\n\nBußgeld: ${fmtEUR(f.amount)}${f.points ? `\nPunkte in Flensburg: ${f.points} (jetzt ${p.punkte ?? 0})` : ""}${f.ban ? `\nFahrverbot: ${f.ban} Tage` : ""}\n\nDie Rechnung liegt bei.` });
  log(g, "leben", `Geblitzt: ${over} km/h zu schnell – ${fmtEUR(f.amount)}${f.points ? `, ${f.points} Punkt(e)` : ""}.`, "bad");
  return { over, ...f, msg: `${over} km/h zu schnell: ${fmtEUR(f.amount)} Bußgeld${f.points ? ` und ${f.points} Punkt${f.points > 1 ? "e" : ""} in Flensburg` : ""}.${banMsg}` };
}
export const banned = (g) => (g.player.fahrverbot || 0) > g.day;

// ---------------- Taxi (Fahrdienst-App „KesselRide“) ----------------
const RIDE_SPOTS = ["jobcenter", "rathaus", "getraenke", "markt", "sparkasse", "vhs", "partei", "kneipe", "arzt", "presse", "bundestag", "ministerien", "praesidialamt", "autohaus", "kiosk", "marktplatz", "park", "home"];
const PAX = ["Frau Becker", "Herr Yıldız", "Familie Schmitt", "Herr Okonkwo", "Frau Lange", "Opa Heinz", "Frau Petrović", "Herr Nguyen", "eine Studentin", "zwei Touristen"];
export function taxiReq(g) {
  const p = g.player;
  if ((p.alter ?? 30) < 21) return "Fahrgäste fahren darf man erst ab 21 (mit Personenbeförderungsschein)";
  if (!hasB(p)) return "Ohne Führerschein Klasse B geht es nicht";
  if (banned(g)) return "Du hast gerade Fahrverbot";
  const car = activeCar(p);
  if (!car) return "Du brauchst ein Auto";
  if (CARS[car.model].lease) return "Mit dem Dienstwagen fährst du keine Fahrgäste";
  return true;
}
// neue Fahrt: from = Abholort (in der Nähe), to = Ziel (anderswo)
export function newRide(g, near = null, seed = Date.now()) {
  const ok = taxiReq(g);
  if (ok !== true) return { error: ok };
  const r = (n) => Math.abs(Math.floor(Math.sin(seed * 9.13 + n * 77.7) * 1e6)) % RIDE_SPOTS.length;
  let from = RIDE_SPOTS[r(1)];
  if (near && L.byId[near]) from = near;
  let to = RIDE_SPOTS[r(2)];
  for (let k = 3; to === from && k < 12; k++) to = RIDE_SPOTS[r(k)];
  if (to === from) to = from === "rathaus" ? "markt" : "rathaus";
  const a = L.door(L.byId[from]), b = L.door(L.byId[to]);
  const dist = Math.hypot(a.x - b.x, a.z - b.z) / 1000; // Spiel-km (Luftlinie)
  const ride = { id: uid(), from, to, pax: PAX[r(4) % PAX.length], stage: "pickup", dist: round2(dist), fare: round2(4.2 + dist * KM_SCALE * 1.4 * 2.2), t0: null };
  g.player.taxi = ride;
  return { ride, msg: `Neue Fahrt: ${ride.pax} wartet ${L.byId[from].name.replace(/ Kesselbach$/, "")}. Ziel: ${L.byId[to].name.replace(/ Kesselbach$/, "")}.` };
}
export function rideStep(g, now = Date.now()) {
  const R = g.player.taxi;
  if (!R) return null;
  if (R.stage === "pickup") {
    R.stage = "drive";
    R.t0 = now;
    return { stage: "drive", msg: `${R.pax} steigt ein. „Zum ${L.byId[R.to].name.replace(/ Kesselbach$/, "")}, bitte!“` };
  }
  return null;
}
// Ankunft am Ziel: Bezahlung und Sterne (schnell, aber ohne Blitzer/Unfall)
export function rideFinish(g, { secs = 60, bumps = 0, flashed = false } = {}) {
  const p = g.player;
  const R = p.taxi;
  if (!R || R.stage !== "drive") return { error: "Keine laufende Fahrt" };
  const expect = 25 + R.dist * 1000 * 0.12; // Sekunden für eine flotte, sichere Fahrt
  let stars = 5;
  if (secs > expect * 1.6) stars--;
  if (secs > expect * 2.4) stars--;
  stars -= Math.min(2, bumps);
  if (flashed) stars--;
  stars = Math.max(1, Math.min(5, stars));
  const tip = stars === 5 ? round2(R.fare * 0.15) : stars === 4 ? round2(R.fare * 0.05) : 0;
  const out = [];
  fx(p, { geld: R.fare + tip, erfahrung: 0.3, stress: 1 }, out, g);
  const T = (p.taxiStats ||= { rides: 0, earned: 0, stars: 0 });
  T.rides++;
  T.earned = round2(T.earned + R.fare + tip);
  T.stars += stars;
  p.taxi = null;
  log(g, "finanzen", `Taxifahrt mit ${R.pax}: ${fmtEUR(R.fare + tip, true)} (${stars} ★).`, "good");
  return { stars, fare: R.fare, tip, deltas: out, msg: `${R.pax} zahlt ${fmtEUR(R.fare, true)}${tip ? ` + ${fmtEUR(tip, true)} Trinkgeld` : ""}. Bewertung: ${"★".repeat(stars)}${"☆".repeat(5 - stars)}` };
}
export function rideCancel(g) {
  const R = g.player.taxi;
  if (!R) return null;
  g.player.taxi = null;
  return { msg: R.stage === "drive" ? `${R.pax} steigt verärgert aus.` : "Fahrt abgelehnt." };
}

// ---------------- Tankstelle in der Stadt ----------------
// Kessel-Tank südlich vom Autohaus, Zufahrt von der Oststraße (x = 36).
// Zwei Zapfinseln unter dem Dach, Ladesäulen mit Solardach, Shop, Portal-Waschanlage.
export const STATION = {
  id: "tankstelle",
  name: "Kessel-Tank",
  rect: { x0: 42.4, x1: 78, z0: 63.6, z1: 79.2 },
  canopy: { x0: 44.2, x1: 58.2, z0: 65.2, z1: 78.2, y: 5.0 },
  islands: [{ z: 69.2, x0: 46.4, x1: 56.0, posts: [47.0, 55.4] }, { z: 74.2, x0: 46.4, x1: 56.0, posts: [47.0, 55.4] }],
  lanes: [66.9, 71.7, 76.6],
  pumps: [{ x: 48.9, z: 69.2 }, { x: 53.5, z: 69.2 }, { x: 48.9, z: 74.2 }, { x: 53.5, z: 74.2 }],
  // Ladesäulen am Südrand, Stellplatz davor (bayDz: Abstand Säule → Mitte des Stellplatzs)
  chargers: [{ x: 67.0, z: 78.5 }, { x: 70.0, z: 78.5 }],
  bayDz: -2.7,
  solar: { x0: 65.4, x1: 71.8, z0: 73.4, z1: 79.0, y: 3.1 },
  pylon: { x: 43.4, z: 64.4 },
  shop: { x0: 59.0, x1: 64.4, z0: 73.6, z1: 79.0, h: 3.9 },
  door: { x: 57.9, z: 76.3 },
  // Waschhalle hinten links, Durchfahrt zu den Ladesäulen zwischen Halle und Shop
  hall: { x0: 65.2, x1: 77.6, z0: 63.8, z1: 70.2, h: 4.3 },
  wash: { x: 71.4, z: 67.0 },
  vac: { x: 75.8, z: 77.4 },
};
// Auto steht an einer Zapfsäule (Benzin) oder Ladesäule (E-Auto)?
export function pumpAt(x, z, ev = false) {
  const list = ev ? STATION.chargers.map((c) => ({ x: c.x, z: c.z + STATION.bayDz })) : STATION.pumps;
  return list.some((q) => Math.hypot(q.x - x, q.z - z) < (ev ? 2.6 : 3.6));
}
export const nearPump = (x, z) => pumpAt(x, z, false) || pumpAt(x, z, true);
export const nearWash = (x, z) => Math.hypot(STATION.wash.x - x, STATION.wash.z - z) < 3.2;
export const inStation = (x, z, pad = 0) => x > STATION.rect.x0 - pad && x < STATION.rect.x1 + pad && z > STATION.rect.z0 - pad && z < STATION.rect.z1 + pad;

// Täglich: Schmutz, Wachs nutzt sich ab, Fahrverbot läuft ab
export function carLifeDaily(g, rain = false) {
  const p = g.player;
  for (const car of garage(p)) {
    dirtDaily(car, rain);
    if (car.wax) car.wax = Math.max(0, car.wax - 1);
  }
  if (p.fahrverbot && p.fahrverbot <= g.day) {
    p.fahrverbot = 0;
    addMail(g, { from: "Bußgeldstelle Kesselbach", subject: "Fahrverbot beendet", body: "Ihr Fahrverbot ist abgelaufen. Sie dürfen wieder fahren – bitte an die Geschwindigkeit denken." });
  }
}
