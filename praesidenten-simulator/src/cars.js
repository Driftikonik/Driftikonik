// =====================================================================
//  Autos: Autohaus Kesselbach, eigener Fuhrpark, laufende Kosten
//  Vom Gebrauchtwagen bis zur gepanzerten Präsidenten-Limousine mit Eskorte.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as D from "./data.js";
import { fx, addMail, log, lawActive } from "./engine.js";
import { chance, round2, uid, fmtEUR } from "./util.js";

// style: Form in 3D · speed: Höchstgeschwindigkeit (m/s im Spiel) · perDay: Steuer + Versicherung
export const CARS = {
  kompakt: { name: "Kessel Kompakt", sub: "Gebraucht · 14 Jahre · 186.000 km", price: 2900, style: "kompakt", speed: 15, accel: 7, perDay: 2.4, fuel: 0.11, panne: 0.025, colors: ["#b8462e", "#5d7f9e", "#c9c4b6"], desc: "Läuft. Meistens. TÜV noch 7 Monate." },
  kombi: { name: "Familien-Kombi Tourer", sub: "Gebraucht · 5 Jahre · 74.000 km", price: 9800, style: "kombi", speed: 17, accel: 8, perDay: 3.1, fuel: 0.12, panne: 0.008, colors: ["#2f4b6e", "#6b6f74", "#e8e6df"], desc: "Viel Platz für Kinder, Einkauf und Wahlplakate." },
  estadt: { name: "Stadtflitzer E", sub: "Neuwagen · elektrisch · 410 km Reichweite", price: 27900, style: "kompakt", speed: 18, accel: 11, perDay: 2.1, fuel: 0.05, ev: true, colors: ["#3fbcac", "#f2f2f0", "#e7c463"], desc: "Leise, sauber, Laden an den Säulen in der Stadt." },
  linea: { name: "Nordstern Linea", sub: "Neuwagen · Kompaktklasse · 163 PS", price: 36500, style: "premium", speed: 20, accel: 10, perDay: 4.1, fuel: 0.1, minRank: 3, colors: ["#e9e9e7", "#1d2733", "#8a1c22", "#9aa1a8"], desc: "Edler Kompaktwagen mit großem Bildschirm-Cockpit und Ambientelicht." },
  volta: { name: "Volta Pfeil E", sub: "Neuwagen · elektrisch · 520 km Reichweite", price: 47900, style: "ev", speed: 24, accel: 13, perDay: 3.0, fuel: 0.05, ev: true, minRank: 4, colors: ["#f2f2f0", "#16181c", "#2f5fa8", "#b3261e"], desc: "Elektro-Limousine mit Glasdach, Lichtband und fast ohne Knöpfe. Leise und sehr schnell." },
  limousine: { name: "Business-Limousine 5", sub: "Neuwagen · Diesel-Hybrid", price: 54000, style: "sedan", speed: 21, accel: 10, perDay: 5.8, fuel: 0.09, minRank: 4, colors: ["#1b1f26", "#4b5361", "#e6e6e6"], desc: "Seriöser Auftritt vor dem Rathaus." },
  suv: { name: "Premium-SUV X7", sub: "Neuwagen · Allrad", price: 86000, style: "suv", speed: 20, accel: 10, perDay: 7.9, fuel: 0.16, minRank: 5, colors: ["#0f1114", "#8a929c", "#7a1f24"], desc: "Groß, schwer, umstritten. Die Klima-Fraktion schaut kritisch." },
  gt: { name: "Sportwagen GT", sub: "Neuwagen · 520 PS", price: 168000, style: "sport", speed: 27, accel: 15, perDay: 12.5, fuel: 0.2, minRank: 6, colors: ["#d63b2f", "#f0c419", "#1d1d1d"], desc: "Schnell. Sehr schnell. Die Presse liebt solche Fotos." },
  wahlkampf: { name: "Wahlkampf-Truck", sub: "Plakatwände · Lautsprecheranlage · Bühne", price: 38000, style: "van", speed: 16, accel: 6, perDay: 6.5, fuel: 0.15, minRank: 3, campaign: true, colors: ["#e7c463", "#c0392b", "#2f5fa8"], desc: "Fahrende Wahlwerbung: Reden auf dem Marktplatz bringen deutlich mehr Stimmen." },
  dienst: { name: "Dienstwagen (Fahrbereitschaft)", sub: "Leasing durch den Bund · gepanzert B4", price: 0, lease: true, style: "sedan", speed: 21, accel: 10, perDay: 0, fuel: 0, minRank: 7, colors: ["#111317"], desc: "Gestellt vom Ministerium, solange du im Amt bist." },
  staat: { name: "Gepanzerte Präsidenten-Limousine", sub: "Staatskarosse · Panzerung VR10 · mit Eskorte", price: 0, lease: true, style: "staat", speed: 19, accel: 8, perDay: 0, fuel: 0, minRank: 8, escort: true, colors: ["#07080a"], desc: "Zwei Polizeimotorräder und ein Begleitfahrzeug fahren mit. Parkt vor deinem Haus." },
};
export const CAR_ORDER = ["kompakt", "kombi", "estadt", "linea", "volta", "limousine", "suv", "gt", "wahlkampf", "dienst", "staat"];

export function garage(p) {
  return p.garage || [];
}
export function activeCar(p) {
  const list = garage(p);
  return list.find((c) => c.id === p.carActive) || list[0] || null;
}
export function carReq(g, model) {
  const C = CARS[model];
  const p = g.player;
  if (!C) return "Unbekanntes Modell";
  if ((p.alter ?? 30) < 18) return "Einen Kaufvertrag fürs Auto kannst du erst ab 18 unterschreiben";
  if (C.minRank != null && p.rank < C.minRank) return `Ab Rang ${D.rankName(C.minRank, p.gender)}`;
  if (!C.lease && !hasB(p)) return "Erst den Führerschein Klasse B machen – ohne verkauft dir das Autohaus kein Auto";
  if (garage(p).some((c) => c.model === model)) return "Steht schon in deiner Garage";
  if (garage(p).length >= 3) return "Garage voll (max. 3 Autos)";
  const price = carPrice(g, model);
  if (price > 0 && p.money - price < -500) return `Zu wenig Geld (${fmtEUR(price)})`;
  return true;
}
// Führerschein (Bericht T1-06/T2-03): Kaufen und Fahren nur mit Klasse B.
// Dienstwagen und Staatskarosse kommen mit Fahrer/Fahrbereitschaft – dafür braucht es keinen.
export const hasB = (p) => !!p?.licenses?.B;
export function canDriveCar(g, car) {
  const C = car && CARS[car.model];
  if (!C) return "Kein Auto";
  if (C.lease) return true;
  if (!hasB(g.player)) return "Ohne Führerschein Klasse B darfst du nicht fahren. Melde dich in der Fahrschule an (Handy → Fahrschule).";
  return true;
}
// Klimaschutz-Programm: Kaufprämie für E-Autos
export function carPrice(g, model) {
  const C = CARS[model];
  if (!C) return 0;
  return C.ev && lawActive(g, "klima") ? C.price - 4000 : C.price;
}
export function buyCar(g, model, color) {
  const ok = carReq(g, model);
  if (ok !== true) return { error: ok };
  const C = CARS[model];
  const p = g.player;
  const out = [];
  const price = carPrice(g, model);
  if (price) fx(p, { geld: -price, psyche: 3 }, out, g);
  if (model === "gt" || model === "suv") fx(p, { beliebtheit: -1.5, ansehen: 1 }, out, g);
  if (C.ev) fx(p, { beliebtheit: 0.5 }, out, g);
  p.garage = [...garage(p), { id: uid(), model, color: C.colors.includes(color) ? color : C.colors[0], km: 0, value: price, bought: g.day }];
  p.carActive = p.garage[p.garage.length - 1].id;
  log(g, "leben", `${C.lease ? "Übernommen" : "Gekauft"}: ${C.name}${price ? ` für ${fmtEUR(price)}` : ""}.`, "good");
  addMail(g, { from: C.lease ? "Fahrbereitschaft des Bundes" : "Autohaus Kesselbach", subject: C.lease ? `Übergabe: ${C.name}` : `Kaufvertrag ${C.name}`, body: C.lease ? `Das Fahrzeug „${C.name}“ steht ab sofort vor Ihrem Wohnsitz bereit.${C.escort ? " Die Eskorte (zwei Polizeimotorräder, ein Begleitfahrzeug) begleitet jede Fahrt." : ""}\n\nFahrbereitschaft` : `Vielen Dank für Ihren Kauf!\n\nFahrzeug: ${C.name} (${C.sub})\nPreis: ${fmtEUR(price)}\nZulassung: KB-${String(p.nachname || "X").slice(0, 2).toUpperCase()} ${100 + (g.day % 899)}\n\nDas Auto parkt vor Ihrem Haus. Gute Fahrt!\nIhr Autohaus Kesselbach` });
  return { msg: `${C.name} steht vor deinem Haus. Steig ein und fahr los!`, tone: "good", title: C.lease ? "Fahrzeug übernommen" : "Autokauf", deltas: out, sfx: "success" };
}
export function sellCar(g, id) {
  const p = g.player;
  const car = garage(p).find((c) => c.id === id);
  if (!car) return { error: "Kein solches Auto" };
  const C = CARS[car.model];
  const out = [];
  const back = C.lease ? 0 : Math.round(car.value * 0.82);
  if (back) fx(p, { geld: back }, out, g);
  p.garage = garage(p).filter((c) => c.id !== id);
  if (p.carActive === id) p.carActive = p.garage[0]?.id || null;
  return { msg: C.lease ? `${C.name} an die Fahrbereitschaft zurückgegeben.` : `${C.name} für ${fmtEUR(back)} in Zahlung gegeben.`, tone: "neutral", title: "Autohaus", deltas: out, sfx: "coin" };
}
export function setActiveCar(g, id) {
  const p = g.player;
  if (!garage(p).some((c) => c.id === id)) return { error: "Kein solches Auto" };
  p.carActive = id;
  return { msg: "Dieses Auto parkt jetzt vor deinem Haus.", tone: "neutral" };
}
// Gefahrene Kilometer aus der 3D-Welt
export function addKm(g, km) {
  const car = activeCar(g.player);
  if (!car || !(km > 0)) return;
  car.km = round2((car.km || 0) + km);
  g.player.carKmToday = round2((g.player.carKmToday || 0) + km);
}
// Täglich: Steuer/Versicherung, Sprit/Strom, Wertverlust, Pannen; Dienstwagen nur im Amt
export function carDaily(g) {
  const p = g.player;
  if (!garage(p).length) return;
  for (const car of [...garage(p)]) {
    const C = CARS[car.model];
    if (C.lease && p.rank < C.minRank) {
      p.garage = garage(p).filter((c) => c !== car);
      addMail(g, { from: "Fahrbereitschaft des Bundes", subject: `Rückgabe: ${C.name}`, body: "Mit dem Ende Ihrer Amtszeit wurde das Dienstfahrzeug abgeholt." });
      continue;
    }
    if (C.perDay) p.money = round2(p.money - C.perDay);
    car.value = round2(car.value * 0.9993);
  }
  const car = activeCar(p);
  if (car) {
    const C = CARS[car.model];
    const km = p.carKmToday || 0;
    // Spielwelt-Kilometer zählen zehnfach (die Stadt ist klein, der Alltag nicht)
    const cost = round2(km * 10 * C.fuel * (C.ev && lawActive(g, "klima") ? 0.8 : 1));
    if (cost > 0) {
      p.money = round2(p.money - cost);
      log(g, "finanzen", `${C.ev ? "Strom" : "Sprit"} für ${round2(km * 10)} km: ${fmtEUR(cost, true)}.`, "neutral");
    }
    if (C.panne && km > 0.3 && chance(C.panne)) {
      p.money = round2(p.money - 380);
      fx(p, { stress: 6 }, null, g);
      addMail(g, { from: "Kfz-Werkstatt Hinrichs", subject: "Rechnung: Reparatur Lichtmaschine", body: `Ihr ${C.name} hatte eine Panne. Reparatur inkl. Abschleppen: 380,00 €. Wurde vom Konto abgebucht.` });
    }
  }
  if (!p.carActive && garage(p)[0]) p.carActive = garage(p)[0].id;
  p.carKmToday = 0;
}
export const carValue = (p) => garage(p).reduce((s, c) => s + (CARS[c.model].lease ? 0 : c.value), 0);
