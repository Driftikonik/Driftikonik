// Test der Fahrphysik (src/world/drive.js): Anfahren, Schalten, Höchstgeschwindigkeit,
// Bremsen, Rückwärts, Lenkung, Handbremse, Parkstellung
import { newDrive, stepDrive, selectGear, gearLabel, kmh, maxSteer } from "../src/world/drive.js";

let fails = 0, n = 0;
const ok = (cond, msg) => {
  n++;
  if (!cond) fails++;
  console.log(cond ? "✓" : "✗", msg);
};
const car = (spec = { speed: 21, accel: 10 }) => {
  const st = newDrive(spec, { wb: 2.8, wheel: 0.34 });
  st.engine = true;
  st.handbrake = false;
  selectGear(st, "D");
  return st;
};
const run = (st, input, sec) => {
  let dist = 0, turn = 0;
  for (let t = 0; t < sec; t += 1 / 60) {
    const r = stepDrive(st, input, 1 / 60);
    dist += r.dist;
    turn += r.turn;
  }
  return { dist, turn };
};

// Anfahren und Gänge
let st = car();
run(st, { gas: 1 }, 2);
ok(kmh(st) > 30 && kmh(st) < 70, `0 → ${kmh(st)} km/h in 2 s`);
ok(st.auto >= 2, `Automatik schaltet hoch (Gang ${gearLabel(st)})`);
ok(st.rpm > 1500 && st.rpm <= 6400, `Drehzahl ${Math.round(st.rpm)}`);
run(st, { gas: 1 }, 20);
ok(kmh(st) > 66 && kmh(st) <= 76, `Höchstgeschwindigkeit ${kmh(st)} km/h (Auto: 75,6)`);
ok(st.auto >= 5, `hoher Gang bei Vollgas (${gearLabel(st)})`);
// Bremsen
let t = 0;
while (st.speed > 0.01 && t < 10) {
  stepDrive(st, { brake: 1 }, 1 / 60);
  t += 1 / 60;
}
ok(t > 1 && t < 3.5, `Vollbremsung bis Stillstand in ${t.toFixed(1)} s`);
ok(st.speed >= 0, "Bremse fährt nicht rückwärts los");
ok(st.pitch < 0.06, "Karosserie nickt höchstens leicht");
// Bremse halten im Stand → Rückwärtsgang, dann rückwärts fahren
run(st, { brake: 1 }, 0.6);
ok(st.gear === "R", `Bremse halten im Stand legt R ein (${st.gear})`);
run(st, { brake: 1 }, 2);
ok(st.speed < -1.5 && st.speed > -7, `rückwärts ${st.speed.toFixed(1)} m/s`);
ok(selectGear(st, "D") !== null, "D während der Rückwärtsfahrt wird abgelehnt");
run(st, { gas: 1 }, 1.5);
ok(Math.abs(st.speed) < 0.5 || st.gear === "D", "Gas im Rückwärtsgang bremst / wechselt auf D");
// Lenkung: Kurvenradius
st = car();
run(st, { gas: 0.6 }, 3);
const v0 = st.speed;
const c1 = run(st, { gas: 0.35, steer: 1 }, 2);
ok(c1.turn < -0.4, `Rechts lenken dreht nach rechts (${c1.turn.toFixed(2)} rad)`);
ok(Math.abs(st.roll) > 0.005 && Math.abs(st.roll) <= 0.07, `Wanken in der Kurve ${st.roll.toFixed(3)}`);
ok(maxSteer(st, 25) < maxSteer(st, 3), "Lenkeinschlag wird bei Tempo kleiner");
const r = Math.abs(st.speed) / Math.abs((st.speed * Math.tan(st.steer)) / st.wb);
ok(r > 8, `Kurvenradius bei ${Math.round(v0 * 3.6)} km/h: ${r.toFixed(1)} m (kein Kreisel)`);
// Parkstellung und Handbremse
st = car();
selectGear(st, "P");
run(st, { gas: 1 }, 1);
ok(st.speed === 0, "In P bewegt sich das Auto nicht");
st = car();
st.handbrake = true;
run(st, { gas: 1 }, 1);
ok(st.speed < 0.3, "Mit angezogener Handbremse fährt es nicht los");
st = car();
run(st, { gas: 1 }, 2);
ok(selectGear(st, "P") !== null, "P bei voller Fahrt wird abgelehnt");
// Motor aus: kein Antrieb
st = car();
st.engine = false;
run(st, { gas: 1 }, 1);
ok(st.speed === 0 && st.rpm === 0, "Ohne Motor kein Antrieb");
// Elektroauto: keine Gänge, starker Antritt
st = car({ speed: 24, accel: 12, ev: true });
run(st, { gas: 1 }, 2);
ok(gearLabel(st) === "D" && kmh(st) > 40, `Elektroauto ${kmh(st)} km/h in 2 s, ${gearLabel(st)}`);
// Kriechen: ohne Gas langsam los
st = car();
run(st, {}, 3);
ok(kmh(st) > 1 && kmh(st) < 6, `Automatik kriecht mit ${kmh(st)} km/h`);

console.log(`\n${n - fails}/${n} Fahrphysik-Prüfungen bestanden`);
if (fails) process.exit(1);
