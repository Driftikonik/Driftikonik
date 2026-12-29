// Headless-Test 2.3 „Rund ums Auto“: Tank, Tanken/Laden, Pannendienst, Schmutz und
// Waschanlage, Tuning, Blitzer mit Bußgeld/Punkten/Fahrverbot, Taxi (KesselRide),
// Lage der Tankstelle und der Blitzer im Stadtplan.
import * as D from "../src/data.js";
import * as E from "../src/engine.js";
import * as C from "../src/cars.js";
import * as K from "../src/carlife.js";
import * as L from "../src/world/layout.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) {
    fails++;
    console.log("✗", msg);
  } else console.log("✓", msg);
};
const fresh = (model = "kompakt") => {
  const g = E.newGame({ vorname: "Test", nachname: "Kessel", alter: 34, bgId: D.BACKGROUNDS ? Object.keys(D.BACKGROUNDS)[0] : "normal", diffId: "normal" });
  g.player.money = 200000;
  g.player.licenses = { B: true };
  g.pending = [];
  if (model) {
    if (C.CARS[model].minRank) E.setRank(g, g.player, C.CARS[model].minRank, { force: true });
    const r = C.buyCar(g, model);
    if (r.error) throw new Error(r.error);
  }
  return g;
};

// --- Tank und Verbrauch ---
{
  const g = fresh("kompakt");
  const car = C.activeCar(g.player);
  ok(car.tank === 1 && car.dirt === 0, "Neuwagen kommt vollgetankt und sauber");
  const T = K.tankInfo(car);
  ok(T.size === 50 && T.unit === "l" && T.rangeKm > 600 && T.rangeKm < 1000, `Reichweite realistisch (${T.rangeKm} km bei ${K.consumption(C.CARS.kompakt)} l/100 km)`);
  ok(K.consumption(C.CARS.kompakt) > 4 && K.consumption(C.CARS.kompakt) < 9, "Verbrauch Kompaktwagen 4–9 l/100 km");
  ok(K.consumption(C.CARS.gt) > K.consumption(C.CARS.kompakt), "Sportwagen verbraucht mehr");
  K.driveKm(g, 2); // 2 Spiel-km = 20 echte km
  ok(car.tank < 1 && car.tank > 0.95, `Fahren leert den Tank (${(car.tank * 100).toFixed(1)} %)`);
  ok(car.km === 2 && g.player.carKmToday === 2, "Kilometerzähler läuft mit");
  ok(car.dirt > 0, "Fahren macht das Auto schmutzig");
  // alte Spielstände ohne Tank: fast voll
  const old = { model: "kombi", km: 3 };
  ok(K.tankOf(old) === 0.85, "Alter Spielstand bekommt 85 % Tank");
  // leer fahren
  car.tank = 0.002;
  const leer = K.driveKm(g, 1);
  ok(leer === "leer" && car.tank === 0, "Tank wird leer (Meldung „leer“)");
  ok(K.tankInfo(car).empty, "tankInfo meldet leer");
  // Pannendienst
  const m0 = g.player.money;
  const p = K.breakdownHelp(g);
  ok(!p.error && g.player.money === m0 - 79 && car.tank > 0.15, "Pannendienst bringt 10 l für 79 €");
  ok(K.breakdownHelp(g).error, "Pannendienst nur bei leerem Tank");
  // Tanken
  const m1 = g.player.money;
  const r = K.refuel(g);
  ok(!r.error && car.tank === 1, "Volltanken");
  ok(Math.abs(m1 - g.player.money - r.cost) < 0.02 && Math.abs(r.cost - r.litres * K.PRICE.benzin) < 0.02, `Preis = Liter × ${K.PRICE.benzin} € (${r.litres} l = ${r.cost} €)`);
  ok(K.refuel(g).error, "Voller Tank: nichts zu tanken");
  car.tank = 0.2;
  const r20 = K.refuel(g, { amount: 20 });
  ok(!r20.error && Math.abs(r20.cost - 20) < 0.05 && car.tank < 1, "Für 20 € tanken");
  // Geld knapp
  car.tank = 0;
  g.player.money = -480;
  const knapp = K.refuel(g);
  ok(!knapp.error && g.player.money >= -500.01 && car.tank < 0.3, "Mit wenig Geld nur bis zum Dispo-Limit tanken");
  g.player.money = -600;
  ok(K.refuel(g).error, "Ohne Geld kein Sprit");
  // keine täglichen Spritkosten mehr (wird an der Säule bezahlt)
  g.player.money = 1000;
  g.player.carKmToday = 5;
  C.CARS.kompakt.panne = 0;
  C.carDaily(g);
  ok(Math.abs(1000 - g.player.money - C.CARS.kompakt.perDay) < 0.01, "Tagesabrechnung nur noch Steuer + Versicherung");
  C.CARS.kompakt.panne = 0.025;
}

// --- E-Auto laden, Klima-Programm ---
{
  const g = fresh("estadt");
  const car = C.activeCar(g.player);
  const T = K.tankInfo(car);
  ok(T.ev && T.unit === "kWh" && T.size === 64, "E-Auto: Akku 64 kWh");
  ok(K.consumption(C.CARS.estadt) === 16, "E-Auto: 16 kWh/100 km");
  car.tank = 0.5;
  const r = K.refuel(g);
  ok(!r.error && Math.abs(r.cost - 32 * K.PRICE.strom) < 0.05, `Laden: 32 kWh × ${K.PRICE.strom} €`);
  g.laws.klima = { active: true };
  car.tank = 0.5;
  const r2 = K.refuel(g);
  ok(r2.cost < r.cost, "Klimaschutz-Programm: Laden 20 % günstiger");
  ok(r.msg.includes("kWh"), "Meldung in kWh");
}

// --- Dienstwagen ---
{
  const g = fresh(null);
  E.setRank(g, g.player, 9, { force: true });
  C.buyCar(g, "staat");
  const car = C.activeCar(g.player);
  ok(!K.needsFuel(C.CARS.staat) && K.tankInfo(car) === null, "Staatskarosse tankt die Fahrbereitschaft");
  ok(K.refuel(g).error && K.tuneReq(g, "chip") !== true, "Staatskarosse: kein Tanken, kein Tuning");
  ok(K.driveKm(g, 3) === null && car.km === 3, "Staatskarosse fährt ohne Tankanzeige");
}

// --- Schmutz und Waschanlage ---
{
  const g = fresh("kombi");
  const car = C.activeCar(g.player);
  ok(K.washCar(g).error, "Sauberes Auto muss nicht gewaschen werden");
  car.dirt = 0.7;
  const m0 = g.player.money;
  const w = K.washCar(g, "basis");
  ok(!w.error && car.dirt === 0 && g.player.money === m0 - 8, "Waschstraße Basis 8 €");
  car.dirt = 0.4;
  K.washCar(g, "premium");
  ok(car.dirt === 0 && car.wax === 7, "Premium mit Wachs (7 Tage)");
  g.weather = { type: "regen" };
  const d0 = K.dirtOf(car);
  K.carLifeDaily(g, true);
  ok(K.dirtOf(car) > d0 && car.wax === 6, "Täglich: Regen macht schmutzig, Wachs lässt nach");
  const a = { model: "kombi", dirt: 0 };
  K.addDirt(a, 1, false);
  const b = { model: "kombi", dirt: 0 };
  K.addDirt(b, 1, true);
  ok(b.dirt > a.dirt, "Bei Regen wird das Auto schneller schmutzig");
}

// --- Tuning ---
{
  const g = fresh("kompakt");
  const car = C.activeCar(g.player);
  const v0 = car.value;
  ok(K.tuneReq(g, "felgen", "lila") !== true, "Unbekannte Felgenfarbe abgelehnt");
  const r = K.buyTune(g, "felgen", "gold");
  ok(!r.error && K.tuneOf(car).felgen === "gold", "Goldfelgen eingebaut");
  ok(car.value > v0, "Tuning erhöht den Wert");
  ok(K.tuneReq(g, "felgen", "gold") !== true, "Gleiche Felgen nicht doppelt");
  ok(!K.buyTune(g, "folie", "#2f5fa8").error && K.carColor(car) === "#2f5fa8", "Folierung ändert die Farbe");
  ok(!K.buyTune(g, "chip").error, "Leistungssteigerung");
  const s = K.tunedSpec(car, { speed: 15, accel: 7 });
  ok(s.speed > 15 && s.accel > 7, "Chip: mehr Kraft und Spitze");
  ok(!K.buyTune(g, "tiefer").error && K.tunedSpec(car, { speed: 15, accel: 7 }).grip > 1, "Tieferlegung: mehr Kurvenhalt");
  ok(!K.buyTune(g, "auspuff").error && !K.buyTune(g, "toenung").error, "Sportauspuff und Tönung");
  g.player.money = 100;
  const h = fresh("estadt");
  ok(/Elektro/.test(K.tuneReq(h, "auspuff")), "E-Auto: kein Auspuff");
  h.player.money = 100;
  ok(/Zu wenig Geld/.test(K.tuneReq(h, "chip")), "Tuning nur mit genug Geld");
}

// --- Blitzer ---
{
  const f = (o) => K.fineFor(o);
  ok(f(0) === null && f(5).amount === 30 && f(18).amount === 70, "Bußgeld-Katalog: bis 20 km/h ohne Punkte");
  ok(f(24).points === 1 && f(31).points === 2 && f(31).ban === 7, "Ab 21 km/h Punkt, ab 31 km/h Fahrverbot");
  const g = fresh("kompakt");
  const cam = K.CAMERAS[0];
  ok(K.speedTicket(g, cam, 52) === null, "52 km/h: innerhalb der Toleranz");
  const bills0 = E.openBills(g).length;
  const t = K.speedTicket(g, cam, 70);
  ok(t && t.over === 17 && t.amount === 70 && E.openBills(g).length === bills0 + 1, "70 km/h: 17 zu schnell, 70 € Rechnung");
  ok(g.mail.some((m) => /Anhörung/.test(m.subject)), "Anhörungsbogen per Post");
  const t2 = K.speedTicket(g, cam, 90);
  ok(t2.ban === 7 && K.banned(g) && g.player.punkte === 2, "90 km/h: 2 Punkte, 7 Tage Fahrverbot");
  ok(K.taxiReq(g) !== true, "Mit Fahrverbot keine Taxifahrten");
  g.day += 7;
  K.carLifeDaily(g, false);
  ok(!K.banned(g) && !g.player.fahrverbot, "Fahrverbot läuft ab");
  g.player.punkte = 7;
  K.speedTicket(g, cam, 80);
  ok(!g.player.licenses.B && g.player.punkte === 0, "8 Punkte: Führerschein weg");
  ok(C.canDriveCar(g, C.activeCar(g.player)) !== true, "Ohne Führerschein darf man nicht mehr fahren");
}

// --- Taxi (KesselRide) ---
{
  const y = fresh("kompakt");
  y.player.alter = 19;
  ok(/21/.test(K.taxiReq(y)), "Taxi erst ab 21");
  const g = fresh("kombi");
  const r = K.newRide(g, null, 12345);
  ok(!r.error && g.player.taxi.stage === "pickup" && r.ride.from !== r.ride.to, `Neue Fahrt: ${L.byId[r.ride.from].name} → ${L.byId[r.ride.to].name}`);
  ok(L.byId[r.ride.from] && L.byId[r.ride.to] && r.ride.fare > 4, `Fahrpreis ${r.ride.fare} €`);
  const s = K.rideStep(g, 1000);
  ok(s && g.player.taxi.stage === "drive" && g.player.taxi.t0 === 1000, "Fahrgast steigt ein");
  const m0 = g.player.money;
  const fare = g.player.taxi.fare;
  const f = K.rideFinish(g, { secs: 20, bumps: 0, flashed: false });
  ok(f.stars === 5 && f.tip > 0 && Math.abs(g.player.money - m0 - fare - f.tip) < 0.02, "Schnell und sicher: 5 Sterne + Trinkgeld");
  ok(!g.player.taxi && g.player.taxiStats.rides === 1, "Fahrt beendet, Statistik geführt");
  K.newRide(g, "rathaus", 999);
  ok(g.player.taxi.from === "rathaus", "Abholung am aktuellen Ort möglich");
  K.rideStep(g);
  const f2 = K.rideFinish(g, { secs: 999, bumps: 2, flashed: true });
  ok(f2.stars === 1 && f2.tip === 0, "Langsam, Unfälle, geblitzt: 1 Stern, kein Trinkgeld");
  K.newRide(g, null, 3);
  ok(K.rideCancel(g) && !g.player.taxi, "Fahrt abbrechen");
  ok(K.rideFinish(g).error, "Ohne Fahrt nichts abzurechnen");
}

// --- Tankstelle und Blitzer im Stadtplan ---
{
  const S = K.STATION;
  const R = S.rect;
  const hit = (b) => !(b.x + b.w / 2 < R.x0 || b.x - b.w / 2 > R.x1 || b.z + b.d / 2 < R.z0 || b.z - b.d / 2 > R.z1);
  ok(!L.BUILDINGS.filter((b) => !b.spot).some(hit), "Tankstelle überdeckt kein Gebäude");
  ok(R.x0 >= 36 + L.ROAD_W / 2 && R.x1 <= L.HALF && R.z1 <= L.HALF, "Tankstelle in der Stadt, neben der Oststraße");
  ok(!L.ROADS_Z.some((z) => z > R.z0 - L.ROAD_W / 2 && z < R.z1 + L.ROAD_W / 2), "Keine Straße quer durch die Tankstelle");
  ok(L.byId.tankstelle && L.byId.tankstelle.spot && L.byId.tankstelle.nav.station, "Ort „Tankstelle“ im Stadtplan (Navi, Schnellreise)");
  ok(S.pumps.every((p) => K.pumpAt(p.x, p.z - 2.2)) && S.lanes.length === 3, "Zapfsäulen von den Fahrspuren erreichbar");
  ok(K.pumpAt(S.chargers[0].x, S.chargers[0].z + S.bayDz, true) && !K.pumpAt(S.chargers[0].x, S.chargers[0].z + S.bayDz, false), "Ladeplatz nur für E-Autos");
  // Durchfahrt zwischen Waschhalle und Shop breit genug für ein Auto (≥ 3 m), Ladeplätze nicht in der Halle
  ok(S.shop.z0 - S.hall.z1 >= 3, "Durchfahrt zu den Ladesäulen frei");
  ok(S.chargers.every((c) => c.z + S.bayDz - 2.4 > S.hall.z1 && c.x - 1.2 > S.shop.x1), "Ladeplätze blockieren weder Waschhalle noch Shop");
  ok(Math.abs(S.wash.z - S.lanes[0]) < 0.5, "Waschhalle geradeaus von der nördlichen Spur erreichbar");
  ok(K.nearWash(S.wash.x, S.wash.z) && !K.nearWash(S.wash.x - 8, S.wash.z), "Waschplatz unter dem Portal");
  ok(S.wash.x > S.hall.x0 && S.wash.x < S.hall.x1 && S.wash.z > S.hall.z0 && S.wash.z < S.hall.z1, "Portal steht in der Waschhalle");
  for (const cam of K.CAMERAS) {
    const near = L.BUILDINGS.some((b) => !b.spot && Math.abs(b.x - cam.x) < b.w / 2 + 0.5 && Math.abs(b.z - cam.z) < b.d / 2 + 0.5);
    const onRoad = cam.axis === "z" ? L.ROADS_X.some((r) => Math.abs(r.x - cam.x) < L.ROAD_W / 2 + 2) : L.ROADS_Z.some((z) => Math.abs(z - cam.z) < L.ROAD_W / 2 + 2);
    const onLane = cam.axis === "z" ? L.ROADS_X.some((r) => Math.abs(r.x - cam.x) < L.ROAD_W / 2) : L.ROADS_Z.some((z) => Math.abs(z - cam.z) < L.ROAD_W / 2);
    ok(!near && onRoad && !onLane, `${cam.name}: am Straßenrand, nicht auf der Fahrbahn`);
  }
}

console.log(`\n${n - fails}/${n} Prüfungen bestanden`);
if (fails) process.exit(1);
