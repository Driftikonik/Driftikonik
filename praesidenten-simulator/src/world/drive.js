// =====================================================================
//  Fahrphysik für das eigene Auto (ohne three.js, damit sie testbar ist)
//  Motor mit Drehzahl, 6-Gang-Automatik, Bremsen, Handbremse, Lenkwinkel
//  mit Einschlag-Grenze, Einspurmodell (Kurvenradius aus Radstand),
//  Wanken und Nicken der Karosserie. Einheiten: Meter, Sekunden, Radiant.
//  Spieleentwickler: Niyadim
// =====================================================================

export const GEARS = ["P", "R", "N", "D"];
const IDLE = 800, RED = 6400;
// Anteil der Höchstgeschwindigkeit, bei dem der jeweilige Gang die Drehzahlgrenze erreicht
const GEAR_TOP = [0.26, 0.42, 0.58, 0.74, 0.88, 1.02];
// Zugkraft je Gang (kurze Gänge ziehen stärker)
const GEAR_PULL = [1.3, 1.15, 1.0, 0.88, 0.78, 0.7];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function newDrive(spec = {}, dims = {}) {
  return {
    engine: false,
    rpm: 0,
    gear: "P",
    auto: 1, // eingelegter Gang der Automatik (1–6)
    shiftT: 0, // Schaltpause (Zugkraft kurz unterbrochen)
    speed: 0, // m/s entlang der Fahrtrichtung, negativ = rückwärts
    steer: 0, // Lenkwinkel der Vorderräder (rad), positiv = rechts
    wheelRot: 0, // Drehung der Räder (rad)
    handbrake: true,
    brakeOn: false,
    lights: 0, // 0 aus, 1 Abblendlicht, 2 Fernlicht
    ind: 0, // Blinker: -1 links, 1 rechts
    hazard: false,
    wipers: 0, // 0 aus, 1 Intervall, 2 schnell
    belt: false,
    radio: -1, // Sender-Index oder -1 = aus
    roll: 0,
    pitch: 0,
    rollV: 0,
    pitchV: 0,
    holdT: 0, // wie lange im Stand gebremst wird (Rückwärts-Automatik)
    aLong: 0,
    aLat: 0,
    wb: dims.wb || 2.7,
    wheelR: dims.wheel || 0.34,
    vmax: spec.speed || 18,
    accel: spec.accel || 8,
    grip: spec.grip || 1, // Tieferlegung (Tuning): etwas mehr Kurvenhalt
    ev: !!spec.ev,
  };
}

// Höchster Lenkwinkel: im Stand 34°, bei Tempo so, dass die Querbeschleunigung
// nicht über ~1,2 g geht (sonst fährt das Auto wie auf Schienen um jede Ecke)
export function maxSteer(st, v) {
  const lat = 11.5 * (st.grip || 1);
  return Math.min(0.6, Math.atan((st.wb * lat) / Math.max(1, v * v)));
}

export function rpmFor(st) {
  if (!st.engine) return 0;
  const v = Math.abs(st.speed);
  if (st.ev) return clamp((v / st.vmax) * 9000, 0, 9000);
  if (st.gear === "D") return clamp(IDLE + ((RED - IDLE) * v) / (st.vmax * GEAR_TOP[st.auto - 1]), IDLE, RED);
  if (st.gear === "R") return clamp(IDLE + ((RED - IDLE) * v) / 6, IDLE, RED);
  return IDLE;
}

// Gangwahl von außen (Knopf am Wählhebel). Liefert eine Meldung, wenn es nicht geht.
export function selectGear(st, g) {
  if (!GEARS.includes(g) || g === st.gear) return null;
  const v = Math.abs(st.speed);
  if (g === "P" && v > 0.8) return "Erst anhalten, dann P einlegen.";
  if ((g === "R" && st.speed > 0.8) || (g === "D" && st.speed < -0.8)) return "Erst anhalten, dann die Richtung wechseln.";
  st.gear = g;
  if (g === "D") st.auto = 1;
  if (g === "P") st.speed = 0;
  return null;
}

// input: { gas 0..1, brake 0..1, steer -1..1, handbrake bool }
// Rückgabe: zurückgelegte Strecke (m) und Drehung (rad, positiv = nach links wie bisher ry)
export function stepDrive(st, input, dt) {
  dt = Math.min(dt, 0.05);
  const gas = clamp(input.gas || 0, 0, 1);
  let brake = clamp(input.brake || 0, 0, 1);
  const hb = !!input.handbrake || st.handbrake;
  let v = st.speed;
  const av = Math.abs(v);

  // Bequeme Automatik wie in Fahrspielen: im Stand Bremse halten → Rückwärtsgang,
  // im Rückwärtsgang Gas im Stand → wieder D
  let throttle = 0; // wirkt in Gang-Richtung
  if (st.engine && st.gear === "D") {
    if (brake > 0.2 && av < 0.3 && gas < 0.1) {
      st.holdT += dt;
      if (st.holdT > 0.35) {
        st.gear = "R";
        st.holdT = 0;
      }
    } else st.holdT = 0;
    throttle = gas;
  } else if (st.engine && st.gear === "R") {
    if (gas > 0.2 && av < 0.3 && brake < 0.1) {
      st.holdT += dt;
      if (st.holdT > 0.25) {
        st.gear = "D";
        st.auto = 1;
        st.holdT = 0;
      }
    } else st.holdT = 0;
    // im Rückwärtsgang ist die Bremstaste das „Gas nach hinten“, Gas bremst
    throttle = brake;
    brake = gas;
  } else st.holdT = 0;

  let a = 0;
  // Antrieb
  if (st.engine && throttle > 0 && !st.handbrake) {
    if (st.gear === "D") {
      const top = st.vmax;
      // 0,78: Werte aus cars.js waren für das alte Fahrmodell gedacht (ohne Gänge)
      const pull = st.ev ? 0.95 : GEAR_PULL[st.auto - 1] * (st.shiftT > 0 ? 0.25 : 1);
      a += throttle * st.accel * 0.78 * pull * Math.max(0, 1 - (Math.max(0, v) / top) ** 2);
    } else if (st.gear === "R") {
      a -= throttle * st.accel * 0.55 * Math.max(0, 1 - (Math.max(0, -v) / 6) ** 2);
    }
  }
  // Kriechen der Automatik (wenige km/h ohne Gas)
  if (st.engine && !hb && throttle === 0 && brake < 0.05) {
    if (st.gear === "D" && v < 0.9) a += 1.2;
    if (st.gear === "R" && v > -0.7) a -= 1.0;
  }
  // Rollwiderstand, Luft, Motorbremse
  const res = 0.2 + 0.0019 * av * av + (st.engine && (st.gear === "D" || st.gear === "R") && throttle === 0 ? 0.55 : 0);
  // Bremsen (bis ~0,95 g), Handbremse
  const brakeA = brake * 9.3 + (hb ? 4.5 : 0);
  st.brakeOn = brake > 0.05 && (st.gear === "D" || st.gear === "R" || av > 0.2);
  const stop = res + brakeA;
  const before = v;
  v += a * dt;
  if (v > 0) v = Math.max(0, v - stop * dt);
  else if (v < 0) v = Math.min(0, v + stop * dt);
  // nicht durch Bremsen die Richtung wechseln
  if (before > 0 && v < 0 && a >= 0) v = 0;
  if (before < 0 && v > 0 && a <= 0) v = 0;
  if (st.gear === "P") v = 0;
  st.aLong = (v - before) / dt;
  st.speed = v;

  // Automatik schalten
  if (!st.ev && st.gear === "D") {
    st.shiftT = Math.max(0, st.shiftT - dt);
    const r = IDLE + ((RED - IDLE) * Math.max(0, v)) / (st.vmax * GEAR_TOP[st.auto - 1]);
    const upAt = 2600 + 3200 * gas;
    if (r > upAt && st.auto < 6) {
      st.auto++;
      st.shiftT = 0.22;
    } else if (st.auto > 1) {
      const lower = IDLE + ((RED - IDLE) * Math.max(0, v)) / (st.vmax * GEAR_TOP[st.auto - 2]);
      if (lower < upAt * 0.62 || r < 1250) st.auto--;
    }
  }
  // im Leerlauf (P/N) dreht der Motor beim Gasgeben hoch; ohne Motor bleibt die Nadel auf 0
  const target = st.engine ? rpmFor(st) + (st.gear === "P" || st.gear === "N" ? gas * 4200 : 0) : 0;
  st.rpm += (target - st.rpm) * Math.min(1, dt * 9);

  // Lenkung: Vorderräder drehen mit begrenzter Geschwindigkeit zum Ziel
  const want = clamp(input.steer || 0, -1, 1) * maxSteer(st, Math.abs(v)) * (hb && Math.abs(v) > 3 ? 1.6 : 1);
  const rate = 2.6;
  st.steer += clamp(want - st.steer, -rate * dt, rate * dt);
  const dist = v * dt;
  // Einspurmodell: Gierrate = v · tan(δ) / Radstand
  let yaw = (v * Math.tan(st.steer)) / st.wb;
  // Handbremse in voller Fahrt: Heck kommt (Drift)
  if (hb && Math.abs(v) > 4) yaw *= 1.35;
  st.aLat = v * yaw;
  st.wheelRot += dist / st.wheelR;
  // Karosserie: Feder-Dämpfer für Wanken (Kurve) und Nicken (Bremsen/Gas)
  const k = 60, c = 11;
  const rollT = clamp(-st.aLat * 0.0042, -0.07, 0.07);
  const pitchT = clamp(-st.aLong * 0.0055, -0.05, 0.05);
  st.rollV += (k * (rollT - st.roll) - c * st.rollV) * dt;
  st.pitchV += (k * (pitchT - st.pitch) - c * st.pitchV) * dt;
  st.roll += st.rollV * dt;
  st.pitch += st.pitchV * dt;
  return { dist, turn: -yaw * dt };
}

// Anzeige-Hilfen
export const kmh = (st) => Math.round(Math.abs(st.speed) * 3.6);
export const gearLabel = (st) => (st.gear === "D" ? (st.ev ? "D" : "D" + st.auto) : st.gear);
