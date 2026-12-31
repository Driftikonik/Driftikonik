// =====================================================================
//  3D-Stadt · echte Gegenstände draußen (Poly Haven, CC0)
//  Strom- und Verteilerkästen an den Kreuzungen, Pflanzkästen vor den
//  Läden, Café-Tische vor Kneipe, Kiosk und Bäckerei, Betonsperren vor
//  dem Regierungsviertel, Picknicktische, Felsen und Farne im Park,
//  Mülltonnen, Kisten, Klimageräte und Reifen in den Hinterhöfen.
//  Nur ab „Mittel“ (dann sind die Modelle geladen). Alles instanziert:
//  ein Draw-Call je Material und Gegenstand, egal wie oft er steht.
//  Spieleentwickler: Niyadim
// =====================================================================
import * as L from "./layout.js";
import { rng } from "./textures.js";
import { CY } from "./courtyards.js";
import { inStation } from "../carlife.js";
import { MODELS } from "./models.js";
import { hasProp, propParts, placeProps, propSize } from "./props.js";

// Abgewandelte Fassung eines Modells (z. B. liegender Reifen), teilt das Material
function variant(key, name, fn) {
  const parts = propParts(key);
  if (!parts || MODELS.props[name]) return;
  MODELS.props[name] = parts.map((p) => ({ geometry: fn(p.geometry.clone()), material: p.material }));
}

export function buildStreetProps(city) {
  if (!MODELS.props || !hasProp("tonne")) return null;
  const R = rng(5531);
  const q = city.q;
  const cast = q.shadows;
  const W = L.ROAD_W;
  const sets = {}; // key → [[x, z, ry, s, y], …]
  const used = []; // [x, z, r] für Abstände untereinander
  const add = (key, x, z, ry = 0, s = 1, y = 0, r = 0.5) => {
    if (!hasProp(key)) return false;
    (sets[key] ||= []).push([x, z, ry, s, y]);
    used.push([x, z, r]);
    return true;
  };
  // kleines Hindernis (Figur läuft drumherum; auf der Minikarte nicht eingezeichnet)
  const block = (x, z, w, d, ry = 0, h = 1) => {
    const turned = Math.abs(Math.sin(ry)) > 0.7;
    const hw = (turned ? d : w) / 2, hd = (turned ? w : d) / 2;
    city.colliders.push({ id: "gegenstand", small: true, h, minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  };
  const near = (x, z, r) => used.some(([ux, uz, ur]) => Math.hypot(ux - x, uz - z) < ur + r);
  const trees = (x, z, r) => (city.treePts || []).some(([tx, tz]) => Math.hypot(tx - x, tz - z) < r);
  const doors = (x, z, r) => L.BUILDINGS.some((b) => {
    const d = L.door(b);
    return Math.hypot(d.x - x, d.z - z) < r;
  });
  const inCol = (x, z, pad) => city.colliders.some((c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad);
  const homeLot = (x, z) => x > -34 && x < -2 && z > 20.5 && z < 37.5;

  // ---------- Strom- und Verteilerkästen am hinteren Gehwegrand ----------
  const back = W / 2 + 2.4 - 0.3;
  for (const k of L.CROSSINGS) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      if (R() > 0.7) continue;
      const key = R() < 0.6 ? "stromkasten" : "stromkasten2";
      const along = 8.6 + R() * 3;
      // abwechselnd an der Straße entlang x und an der entlang z
      const onX = R() < 0.5;
      const x = onX ? k.x + sx * along : k.x + sx * back;
      const z = onX ? k.z + sz * back : k.z + sz * along;
      if (Math.abs(x) > L.HALF - 2 || Math.abs(z) > L.HALF - 2) continue;
      // nicht vor Eingängen und Freitreppen (Rathaus, Bundestag …)
      if (!city.propFree(x, z, 0.45) || near(x, z, 1.2) || doors(x, z, 6.5)) continue;
      // Vorderseite (Türen) zur Fahrbahn
      const ry = onX ? (sz > 0 ? Math.PI : 0) : -sx * (Math.PI / 2);
      add(key, x, z, ry, 1, 0, 0.8);
      block(x, z, key === "stromkasten" ? 0.56 : 0.96, 0.46, ry, 1.15);
    }
  }

  // ---------- Café-Tische: Kneipe, Kiosk, Bäckerei ----------
  const cafe = (x, z, ry) => {
    if (inCol(x, z, 0.3) || near(x, z, 1) || trees(x, z, 1.2)) return;
    if (add("cafe", x, z, ry, 1, 0, 1)) block(x, z, 0.8, 1.75, ry, 0.9);
  };
  {
    const b = L.byId.kneipe;
    const z = b.z + b.face * (b.d / 2 + 0.95);
    for (const x of [b.x + 2.9, b.x + 4.6]) cafe(x, z, Math.PI / 2);
  }
  {
    const b = L.byId.kiosk;
    for (const sx of [-1, 1]) cafe(b.x + sx * (b.w / 2 + 1.6), b.z - 0.8, 0.3 * sx);
  }
  {
    const b = L.byId.baeckerei;
    for (const dz of [-2.6, 2.6]) cafe(b.x - 3.4, b.z + dz, Math.PI / 2);
  }

  // ---------- Pflanzkästen mit Farn vor Läden und Ämtern ----------
  for (const id of ["markt", "getraenke", "kneipe", "presse", "arzt", "sparkasse", "jobcenter", "partei", "vhs"]) {
    const b = L.byId[id];
    const f = b.face || 1;
    const d = L.door(b);
    for (const side of [-1, 1]) {
      for (const dx of [2.7, 3.5, 4.3]) {
        const x = d.x + side * dx, z = b.z + f * (b.d / 2 + 0.42);
        if (Math.abs(x - b.x) > b.w / 2 - 0.6) continue;
        if (inCol(x, z, 0.08) || doors(x, z, 2.5) || near(x, z, 0.9) || !city.propFree(x, z, 0.05)) continue;
        const key = (id.length + side) % 2 ? "pflanzkasten" : "pflanzkasten2";
        add(key, x, z, f > 0 ? 0 : Math.PI, 1, 0, 0.9);
        // Bepflanzung: Farn, blühende Gazanien (Mittagsgold) oder Immergrün
        const plant = R();
        if (plant < 0.5 && add("blumen1", x, z, f > 0 ? 0 : Math.PI, key === "pflanzkasten" ? 0.56 : 0.76, 0.37, 0)) { /* Blumen */ }
        else if (plant > 0.78 && hasProp("immergruen")) {
          // Immergrün (seit 2.5): zwei Büsche nebeneinander im Kasten
          for (const o of [-0.22, 0.22]) add("immergruen", x + o * (key === "pflanzkasten" ? 0.8 : 1.1), z, R() * 6.28, key === "pflanzkasten" ? 0.75 : 0.9, 0.36, 0);
        } else add("farn", x, z, R() * 6, key === "pflanzkasten" ? 0.4 : 0.5, 0.36, 0);
        block(x, z, key === "pflanzkasten" ? 0.92 : 1.26, 0.46, 0, 0.45);
        break;
      }
    }
  }

  // ---------- Betonsperren vor Bundestag, Ministerien, Präsidialamt ----------
  for (const id of ["bundestag", "ministerien", "praesidialamt"]) {
    const b = L.byId[id];
    const z = L.nearestRoadZ(b.z) - (W / 2 + 2.4 + 0.55);
    let run = null;
    const flush = () => {
      if (run && run.n) block((run.x0 + run.x1) / 2, z, run.x1 - run.x0 + 1.55, 0.66, 0, 0.85);
      run = null;
    };
    for (let x = b.x - b.w / 2 + 1; x <= b.x + b.w / 2 - 1; x += 1.75) {
      const free = Math.abs(x - b.x) > 2.8 && !L.BUS_STOPS.some((s) => Math.abs(s.x - x) < 5.2 && Math.abs(s.z - z) < 4) && !inCol(x, z, 0.4) && city.propFree(x, z, 0.1);
      if (!free) {
        flush();
        continue;
      }
      add("barriere", x, z, 0, 1, 0, 0.7);
      run = run ? { ...run, x1: x, n: run.n + 1 } : { x0: x, x1: x, n: 1 };
    }
    flush();
  }

  // ---------- Kameras an Bank und Regierungsgebäuden ----------
  for (const id of ["sparkasse", "bundestag", "praesidialamt", "ministerien", "rathaus"]) {
    const b = L.byId[id];
    const f = b.face || 1;
    for (const sx of [-1, 1]) {
      const x = b.x + sx * (b.w / 2 - 0.6), z = b.z + f * (b.d / 2 + 0.28);
      add("kamera", x, z, f > 0 ? 0 : Math.PI, 1.1, Math.min(b.h - 1, 3.6), 0);
    }
  }

  // ---------- Park: Picknicktische, Felsen am Ufer, Farne ----------
  const lakeD = (x, z) => Math.hypot(x - L.LAKE.x, z - L.LAKE.z);
  for (const [x, z, ry] of [[-21, 52, 0.4], [21, 75, -0.3], [-19, 76, 0.2], [25, 61, 1.2], [-25, 66, -1.1]]) {
    if (lakeD(x, z) < L.LAKE.r + 5 || trees(x, z, 2.6) || near(x, z, 2) || !city.grassFree(x, z) || inCol(x, z, 1.5)) continue;
    if (add("picknick", x, z, ry, 1, 0, 2)) block(x, z, 2.2, 3.0, ry, 0.8);
  }
  const jettyA = -Math.PI / 6;
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + i * 0.68 + R() * 0.25;
    if (Math.abs(((a - jettyA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.45) continue;
    const rr = L.LAKE.r + 0.5 + R() * 0.7;
    const x = L.LAKE.x + Math.cos(a) * rr, z = L.LAKE.z + Math.sin(a) * rr;
    if (near(x, z, 0.8)) continue;
    const s = 0.42 + R() * 0.4;
    add("felsen", x, z, R() * 6.28, s, -0.08 * s, 0.9 * s);
    if (R() < 0.6) add("farn", x + Math.cos(a) * 1.1, z + Math.sin(a) * 1.1, R() * 6, 0.45 + R() * 0.2, 0, 0);
  }
  // Farne unter Parkbäumen (nur auf Wiese, nicht auf Wegen)
  let ferns = 0;
  for (const [tx, tz] of city.treePts || []) {
    if (ferns >= 16 || tz < 44 || Math.abs(tx) > 30) continue;
    const a = R() * 6.28, x = tx + Math.cos(a) * 1.3, z = tz + Math.sin(a) * 1.3;
    if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 2.5 || near(x, z, 1)) continue;
    add("farn", x, z, R() * 6, 0.5 + R() * 0.35, 0, 0.8);
    ferns++;
  }
  // Blumen am Parkrand und am Ufer: Gazanien, Ursinien, Heliophila, Löwenzahn auf der Wiese
  let flowers = 0;
  for (let i = 0; i < 60 && flowers < 22; i++) {
    const x = (R() - 0.5) * 56, z = 46 + R() * 34;
    const ld = lakeD(x, z);
    if (ld < L.LAKE.r + 1.6 || !city.grassFree(x, z) || trees(x, z, 1.2) || near(x, z, 1.6) || inCol(x, z, 1)) continue;
    const key = ["blumen1", "blumen2", "blumen3", "loewenzahn", "blumen1", "blumen3"][flowers % 6];
    // Wiesenblumen im hohen Parkgras etwas höher, damit sie über die Halme ragen
    add(key, x, z, R() * 6.28, key === "loewenzahn" ? 1.3 : 1.5 + R() * 0.5, 0, 0);
    flowers++;
  }
  // Rettungsring am Steg: hängt außen am Geländer, kurz vor dem Ufer (Steg wie city.buildJetty)
  {
    const rr = L.LAKE.r - 1.1 + 1.2, ox = Math.sin(jettyA), oz = -Math.cos(jettyA);
    const x = L.LAKE.x + Math.cos(jettyA) * rr + ox * 0.8, z = L.LAKE.z + Math.sin(jettyA) * rr + oz * 0.8;
    add("rettungsring", x, z, Math.PI - jettyA, 1, 0.14, 0);
  }

  // ---------- Hinterhöfe: Rückseiten der Häuser ----------
  const roadDist = (x, z) => Math.min(...L.ROADS_Z.map((rz) => Math.abs(z - rz)), ...L.ROADS_X.map((r) => (z > r.from - 4 && z < r.to + 4 ? Math.abs(x - r.x) : 99)));
  const yardOk = (x, z, r) => {
    if (Math.abs(x) > L.HALF - 1.5 || Math.abs(z) > L.HALF - 1.5) return false;
    const cell = city.courtyardAt(x, z);
    if (cell !== CY.PAVED && cell !== CY.LAWN) return false;
    if (inCol(x, z, r) || homeLot(x, z) || inStation(x, z, 1.5) || city.onLot(x, z, 0.6) || doors(x, z, 3.2)) return false;
    if (L.PLAZAS.some((p) => Math.abs(x - p.x) < p.w / 2 + 1 && Math.abs(z - p.z) < p.d / 2 + 1)) return false;
    if (Math.abs(x - L.PARKING.x) < L.PARKING.w / 2 + 1 && Math.abs(z - L.PARKING.z) < L.PARKING.d / 2 + 1) return false;
    return !trees(x, z, r + 0.6) && !near(x, z, r) && roadDist(x, z) > W / 2 + 2.6;
  };
  // Seite eines Hauses, die am weitesten von jeder Straße weg liegt (Hof)
  const backSide = (c) => {
    const sides = [
      { nx: 0, nz: -1, x: (c.minX + c.maxX) / 2, z: c.minZ, len: c.maxX - c.minX },
      { nx: 0, nz: 1, x: (c.minX + c.maxX) / 2, z: c.maxZ, len: c.maxX - c.minX },
      { nx: -1, nz: 0, x: c.minX, z: (c.minZ + c.maxZ) / 2, len: c.maxZ - c.minZ },
      { nx: 1, nz: 0, x: c.maxX, z: (c.minZ + c.maxZ) / 2, len: c.maxZ - c.minZ },
    ];
    return sides.sort((a, b) => roadDist(b.x + b.nx * 2, b.z + b.nz * 2) - roadDist(a.x + a.nx * 2, a.z + a.nz * 2));
  };
  variant("reifen", "reifen_liegend", (g) => g.rotateX(Math.PI / 2).translate(0, 0.08, -0.3));
  const houses = city.colliders.filter((c) => c.id === "haus" || L.byId[c.id]);
  let clusters = 0, aircons = 0;
  for (const c of houses) {
    const sides = backSide(c);
    const sd = sides[0];
    // Wandrichtung (entlang der Seite) und Blick vom Haus weg
    const tx = -sd.nz, tz = sd.nx;
    const out = Math.atan2(sd.nx, sd.nz);
    // Klimagerät an der Rückwand (hängt, Ablaufschlauch nach unten)
    if (aircons < 22 && R() < 0.4) {
      const u = (R() - 0.5) * sd.len * 0.5;
      const x = sd.x + tx * u + sd.nx * 0.26, z = sd.z + tz * u + sd.nz * 0.26;
      if (yardOk(x + sd.nx * 0.4, z + sd.nz * 0.4, 0.3)) {
        add("klima", x, z, out, 1, 1.75 + R() * 0.6, 0.6);
        aircons++;
      }
    }
    if (clusters >= 30 || R() > 0.55) continue;
    // Gruppe an der Rückwand: Mülltonnen, Kisten oder Reifen
    const u0 = (R() < 0.5 ? -1 : 1) * sd.len * (0.18 + R() * 0.15);
    const bx = sd.x + tx * u0 + sd.nx * 0.55, bz = sd.z + tz * u0 + sd.nz * 0.55;
    if (!yardOk(bx, bz, 0.5) || !yardOk(bx + tx * 0.9, bz + tz * 0.9, 0.45)) continue;
    const kind = R();
    const at = (u, v) => [bx + tx * u + sd.nx * v, bz + tz * u + sd.nz * v];
    if (kind < 0.45) {
      // zwei Tonnen nebeneinander, oft ein Müllsack davor
      const [x1, z1] = at(0, 0), [x2, z2] = at(0.85, 0);
      add(R() < 0.7 ? "tonne" : "tonne_rost", x1, z1, out + (R() - 0.5) * 0.6, 1, 0, 0.45);
      add(R() < 0.5 ? "tonne" : "tonne_rost", x2, z2, out + (R() - 0.5) * 0.6, 1, 0, 0.45);
      block((x1 + x2) / 2, (z1 + z2) / 2, Math.abs(tx) * 1.6 + 0.6, Math.abs(tz) * 1.6 + 0.6, 0, 0.9);
      if (R() < 0.6) {
        const [x3, z3] = at(0.4, 0.75);
        if (yardOk(x3, z3, 0.3)) add("muellsack", x3, z3, R() * 6, 0.9 + R() * 0.2, 0, 0.35);
      }
    } else if (kind < 0.75) {
      // Holzkiste, darauf ein Karton, daneben noch einer
      const [x1, z1] = at(0, 0);
      add("kiste", x1, z1, out, 1, 0, 0.5);
      add("karton", x1, z1, out + (R() - 0.5) * 0.5, 0.9, 0.35, 0);
      const [x2, z2] = at(0.85, 0.05);
      add("karton", x2, z2, out + R(), 1, 0, 0.35);
      block(x1, z1, 0.85, 0.45, out, 0.7);
    } else {
      // Reifenstapel und ein stehender Reifen an der Wand
      const [x1, z1] = at(0, 0.05);
      const n = 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) add("reifen_liegend", x1, z1, R() * 6, 1, i * 0.16, i ? 0 : 0.4);
      const [x2, z2] = at(0.75, -0.25);
      add("reifen", x2, z2, out + Math.PI / 2 + (R() - 0.5) * 0.3, 1, 0, 0.3);
      block(x1, z1, 0.62, 0.62, 0, 0.5);
    }
    clusters++;
  }

  // ---------- Werkstatt-Ecke am Autohaus: Fässer, Reifen, Kiste ----------
  {
    const b = L.byId.autohaus;
    const x0 = b.x + b.w / 2 + 0.7;
    for (let i = 0; i < 3; i++) {
      const x = x0 + (i % 2) * 0.62, z = b.z - 1.6 + i * 0.6;
      if (!inCol(x, z, 0.3) && !near(x, z, 0.3)) add("fass", x, z, R() * 6, 1, 0, 0.32);
    }
    if (!inCol(x0 + 0.2, b.z + 1.2, 0.35)) for (let i = 0; i < 4; i++) add("reifen_liegend", x0 + 0.2, b.z + 1.2, R() * 6, 1, i * 0.16, i ? 0 : 0.35);
    if (sets.fass?.length) block(x0 + 0.35, b.z - 0.1, 1.2, 3.4, 0, 0.9);
  }

  // ---------- abgedeckte Autos in zwei großen Höfen ----------
  let covered = 0;
  for (let i = 0; i < 400 && covered < 2; i++) {
    const x = (R() * 2 - 1) * (L.HALF - 8), z = (R() * 2 - 1) * (L.HALF - 8);
    const ry = R() < 0.5 ? 0 : Math.PI / 2;
    const ax = ry ? 2.4 : 1.0, az = ry ? 1.0 : 2.4;
    const pts = [[x, z], [x + ax, z + az], [x - ax, z - az], [x + az * 0.9, z - ax * 0.9], [x - az * 0.9, z + ax * 0.9]];
    if (!pts.every(([px, pz]) => yardOk(px, pz, 0.6))) continue;
    add("abdeckung", x, z, ry + (R() - 0.5) * 0.2, 1, 0, 2.6);
    block(x, z, 1.85, 4.45, ry, 1.4);
    covered++;
  }

  // ---------- Gartenstühle und Gartenzwerge auf den Hofwiesen ----------
  let chairs = 0;
  for (let i = 0; i < 600 && chairs < 7; i++) {
    const x = (R() * 2 - 1) * (L.HALF - 4), z = (R() * 2 - 1) * (L.HALF - 4);
    if (city.courtyardAt(x, z) !== CY.LAWN || !yardOk(x, z, 1.2) || !yardOk(x + 1.1, z, 0.5)) continue;
    const ry = R() * 6.28;
    add("gartenstuhl", x, z, ry, 1, 0, 1.2);
    add("gartenstuhl", x + Math.sin(ry + 1.4) * 0.9, z + Math.cos(ry + 1.4) * 0.9, ry + 0.5, 1, 0, 0);
    if (R() < 0.6) add("zwerg", x + Math.sin(ry) * 1.5, z + Math.cos(ry) * 1.5, ry + Math.PI, 1, 0, 0);
    block(x + 0.45, z, 1.6, 1.6, 0, 0.9);
    chairs++;
  }

  // ---------- seit 2.5: Kaffeewagen und Sitzbänke am Marktplatz ----------
  {
    const M = L.PLAZAS[0];
    const spots = [[M.x + M.w / 2 - 2.2, M.z - M.d / 2 + 2.0, -Math.PI / 2], [M.x - M.w / 2 + 2.6, M.z - M.d / 2 + 2.0, Math.PI / 2]];
    for (const [x, z, ry] of spots) {
      if (inCol(x, z, 1.3) || near(x, z, 1.6) || trees(x, z, 1.6) || !city.propFree(x, z, 1.1)) continue;
      if (add("kaffeewagen", x, z, ry, 1, 0, 1.8)) block(x, z, 2.2, 1.1, ry, 1.6);
      break;
    }
    // Sitzbänke an der Platzkante, mit dem Rücken zur Kante
    for (const [x, z, ry] of [[M.x - 6, M.z - M.d / 2 + 0.9, 0], [M.x + 6, M.z - M.d / 2 + 0.9, 0], [M.x - M.w / 2 + 0.9, M.z + 2, Math.PI / 2]]) {
      if (inCol(x, z, 0.5) || near(x, z, 1.4) || trees(x, z, 1.4) || doors(x, z, 3) || !city.propFree(x, z, 0.5)) continue;
      if (add("platzbank", x, z, ry, 1, 0, 1.3)) block(x, z, 2.45, 0.67, ry, 0.5);
    }
  }
  // kleine Plätze am Park: je eine Sitzbank
  for (const P of L.PLAZAS.slice(4)) {
    const x = P.x, z = P.z - P.d / 2 + 0.6;
    if (inCol(x, z, 0.5) || near(x, z, 1.4) || trees(x, z, 1.4) || !city.propFree(x, z, 0.5)) continue;
    if (add("platzbank", x, z, 0, 1, 0, 1.3)) block(x, z, 2.45, 0.67, 0, 0.5);
  }

  // ---------- Park: umgestürzte Stämme, Waldboden unter den Bäumen, junge Tannen ----------
  let logs = 0;
  for (let i = 0; i < 80 && logs < 3; i++) {
    const x = (R() - 0.5) * 56, z = 46 + R() * 32, ry = R() * 6.28;
    const ex = Math.cos(ry) * 1.6, ez = -Math.sin(ry) * 1.6;
    if ([[x, z], [x + ex, z + ez], [x - ex, z - ez]].some(([px, pz]) => !city.grassFree(px, pz) || lakeD(px, pz) < L.LAKE.r + 2.5 || inCol(px, pz, 0.8) || near(px, pz, 1))) continue;
    if (!trees(x, z, 6)) continue; // nur in der Nähe von Bäumen, nicht mitten auf der Wiese
    add("baumstamm", x, z, ry, 0.9 + R() * 0.25, -0.03, 1.8);
    if (R() < 0.7) add("brennnessel_hoch", x + ex * 1.1 + 0.3, z + ez * 1.1, R() * 6, 2 + R() * 0.5, 0, 0);
    block(x, z, 3, 0.4, ry, 0.35);
    logs++;
  }
  // Brennnesseln in Gruppen am Fuß der Parkbäume
  let ground = 0;
  for (const [tx, tz] of city.treePts || []) {
    if (ground >= 26 || tz < 44 || Math.abs(tx) > 32 || R() < 0.35) continue;
    const kind = R();
    const n = 2 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, d = 0.7 + R() * 0.9, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
      if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 2 || near(x, z, 0.35)) continue;
      if (kind < 0.5) add(R() < 0.5 ? "brennnessel" : "brennnessel_hoch", x, z, R() * 6.28, 1.7 + R() * 0.8, 0, 0.3);
    }
    ground++;
  }
  // junge Tannen am Parkrand und auf großen Hofwiesen
  let firs = 0;
  for (let i = 0; i < 400 && firs < 12; i++) {
    const park = firs < 6 && i < 150;
    const x = park ? (R() - 0.5) * 60 : (R() * 2 - 1) * (L.HALF - 4), z = park ? 44 + R() * 36 : (R() * 2 - 1) * (L.HALF - 4);
    if (park ? !city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 3 || inCol(x, z, 1) || near(x, z, 1.4) || trees(x, z, 2) : city.courtyardAt(x, z) !== CY.LAWN || !yardOk(x, z, 0.9)) continue;
    add("tanne_jung", x, z, R() * 6.28, 0.9 + R() * 0.6, 0, 0.9);
    firs++;
    // frisch gepflanzt: Erdsäcke neben der jungen Tanne im Hof (allein mitten im Rasen sähen sie wie Müll aus)
    if (!park) {
      const a = R() * 6.28, ex = x + Math.cos(a) * 1.45, ez = z + Math.sin(a) * 1.45;
      if (city.courtyardAt(ex, ez) === CY.LAWN && yardOk(ex, ez, 0.5) && !near(ex, ez, 0.45) && add("erdsaecke", ex, ez, a + Math.PI / 2, 1, 0, 0.5)) block(ex, ez, 0.9, 0.9, 0, 0.3);
    }
  }

  // ---------- Getränkemarkt: Kistenstapel neben der Tür, Sackkarre ----------
  {
    const b = L.byId.getraenke;
    const f = b.face || 1, d = L.door(b);
    for (const side of [-1, 1]) {
      // links und rechts der Tür ragen Schaufenster 0,95 m vor: Stapel an die freie Hausecke daneben
      const x = b.x + side * (b.w / 2 - 0.4), z = b.z + f * (b.d / 2 + 0.35);
      if (Math.abs(x - b.x) > b.w / 2 - 0.4 || inCol(x, z, 0.05) || near(x, z, 0.3) || !city.propFree(x, z, 0.05)) continue;
      const n = 3 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) add("getraenkekiste", x + (R() - 0.5) * 0.03, z, (f > 0 ? 0 : Math.PI) + (R() - 0.5) * 0.12, 1, i * 0.25, i ? 0 : 0.3);
      block(x, z, 0.55, 0.45, 0, 0.3 + n * 0.25);
      if (!sets.sackkarre?.length && add("sackkarre", x - 0.05, z + f * 0.7, (f > 0 ? 0 : Math.PI) + 0.35, 1, 0, 0.2)) block(x - 0.05, z + f * 0.7, 0.6, 0.6, 0, 1.3);
    }
  }
  // ---------- Kneipe: Weinfässer als Stehtische vor der Tür ----------
  {
    const b = L.byId.kneipe;
    const f = b.face || 1, d = L.door(b);
    // vor den Schaufenstern (die 0,95 m vorragen) auf dem Gehweg; links der Tür stehen die Fahrradbügel (details.js)
    for (const dx of [2.6, 3.95]) {
      const x = d.x + dx, z = b.z + f * (b.d / 2 + 1.55);
      if (inCol(x, z, 0.1) || near(x, z, 0.25) || doors(x, z, 1.2) || !city.propFree(x, z, 0.1)) continue;
      if (add("weinfass", x, z, R() * 6.28, 1, 0, 0.45)) block(x, z, 0.74, 0.74, 0, 0.9);
    }
  }
  // ---------- Werkstatt am Autohaus: Gasflaschen und Kanister ----------
  {
    const b = L.byId.autohaus;
    const x0 = b.x + b.w / 2 + 0.55, z0 = b.z + 2.4;
    if (!inCol(x0, z0, 0.2) && !near(x0, z0, 0.3)) {
      add("gasflasche", x0, z0, R() * 6, 1, 0, 0.3);
      add("gasflasche", x0 + 0.38, z0 + 0.1, R() * 6, 1, 0, 0);
      add("kanister", x0 + 0.1, z0 + 0.55, -Math.PI / 2, 1, 0, 0.3);
      add("kanister", x0 + 0.32, z0 + 0.58, -Math.PI / 2 + 0.2, 1, 0, 0);
      block(x0 + 0.2, z0 + 0.3, 0.8, 1.0, 0, 0.6);
    }
  }
  // ---------- Hofwiesen: ein Fußball im Gras ----------
  let garden = 0;
  for (let i = 0; i < 600 && garden < 4; i++) {
    const x = (R() * 2 - 1) * (L.HALF - 4), z = (R() * 2 - 1) * (L.HALF - 4);
    if (city.courtyardAt(x, z) !== CY.LAWN || !yardOk(x, z, 0.8)) continue;
    add("fussball", x, z, R() * 6.28, 1, 0, 0.4);
    garden++;
  }
  // Fußball auf der Parkwiese
  for (let i = 0; i < 40; i++) {
    const x = (R() - 0.5) * 40, z = 48 + R() * 30;
    if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 4 || near(x, z, 2) || trees(x, z, 2)) continue;
    add("fussball", x, z, R() * 6.28, 1, 0, 0.4);
    break;
  }

  // ======== seit 2.6 (am Ende, damit alle älteren Plätze gleich bleiben) ========
  // ---------- Kanaldeckel in den Fahrspuren (bündig, nicht an Kreuzungen und Zebrastreifen) ----------
  if (hasProp("kanaldeckel")) {
    const y0 = 0.012 - propSize("kanaldeckel").h; // nur der Rand steht gut 1 cm über dem Asphalt
    const atCross = (x, z) => L.CROSSINGS.some((c) => Math.abs(c.x - x) < W / 2 + 6 && Math.abs(c.z - z) < W / 2 + 6);
    for (const rz of L.ROADS_Z)
      for (let x = -L.HALF + 8, k = 0; x < L.HALF - 8; x += 19 + R() * 8, k++) {
        const z = rz + (k % 2 ? 1.9 : -1.9);
        if (!atCross(x, z)) add("kanaldeckel", x, z, R() * 6.28, 1, 0.03 + y0, 0);
      }
    for (const r0 of L.ROADS_X)
      for (let z = Math.max(r0.from, -L.HALF) + 8, k = 0; z < Math.min(r0.to, L.HALF) - 8; z += 19 + R() * 8, k++) {
        const x = r0.x + (k % 2 ? 1.9 : -1.9);
        if (!atCross(x, z)) add("kanaldeckel", x, z, R() * 6.28, 1, 0.035 + y0, 0);
      }
  }
  // ---------- kleine Hof-Baustelle: Zementsäcke, Stromerzeuger, Baustrahler, Kanister ----------
  if (hasProp("zementsack")) {
    let sites = 0;
    for (let i = 0; i < 800 && sites < 2; i++) {
      const x = (R() * 2 - 1) * (L.HALF - 6), z = (R() * 2 - 1) * (L.HALF - 6);
      const ry = R() * 6.28, c = Math.cos(ry), sn = Math.sin(ry);
      const at = (u, v) => [x + u * c + v * sn, z - u * sn + v * c];
      if (city.courtyardAt(x, z) !== CY.PAVED || ![[0, 0], [1.3, 0.2], [-1.3, 0.5], [0, 0.9], [-0.8, 1.0], [0.4, 1.0]].every(([u, v]) => yardOk(...at(u, v), 0.6))) continue;
      const sh = propSize("zementsack").h;
      for (let k = 0; k < 5; k++) add("zementsack", ...at(k < 3 ? (k - 1) * 0.44 : (k - 3.5) * 0.44, 0), ry + (R() - 0.5) * 0.12, 1, k < 3 ? 0 : sh * 0.92, k ? 0 : 0.9);
      add("generator", ...at(1.3, 0.2), ry + Math.PI / 2 + (R() - 0.5) * 0.3, 1, 0, 0.6);
      add("flutlicht", ...at(-1.3, 0.5), ry + 0.4, 1, 0, 0.5);
      add(sites ? "kanister_gruen" : "kanister_rot", ...at(1.0, 0.85), ry + R(), 1, 0, 0.25); // je Baustelle ein Kanister, erste rot, zweite grün
      add("kiste2", ...at(-0.2, 0.95), ry + Math.PI / 2, 1, 0, 0.5); // Werkzeugkiste
      block(...at(0, 0.3), 3.4, 1.6, ry, 1);
      sites++;
    }
  }
  // ---------- Werkstatt am Autohaus: Werkzeugwagen und weitere Kanister ----------
  {
    const b = L.byId.autohaus;
    const x0 = b.x + b.w / 2 + 0.55, z0 = b.z + 3.6;
    if (!inCol(x0 + 0.3, z0, 0.15) && !near(x0 + 0.3, z0, 0.25) && add("werkzeugwagen", x0 + 0.3, z0, -Math.PI / 2, 1, 0, 0.45)) block(x0 + 0.3, z0, 0.6, 0.9, 0, 1);
    for (const [dx, dz, key] of [[0.05, 0.85, "kanister_gruen"], [0.1, -0.75, "kanister_rot"]]) {
      const x = x0 + dx, z = z0 + dz;
      if (!inCol(x, z, 0.05) && !near(x, z, 0.12)) add(key, x, z, -Math.PI / 2 + (R() - 0.5) * 0.3, 1, 0, 0.2);
    }
  }
  // ---------- Gärten: Katze aus Beton, Holzeimer beim Gartenzwerg ----------
  let cats = 0;
  for (let i = 0; i < 600 && cats < 3; i++) {
    const x = (R() * 2 - 1) * (L.HALF - 4), z = (R() * 2 - 1) * (L.HALF - 4);
    if (city.courtyardAt(x, z) !== CY.LAWN || !yardOk(x, z, 0.6)) continue;
    add("katze", x, z, R() * 6.28, 1, 0, 0.4);
    cats++;
  }
  for (const [zx, zz, zry] of (sets.zwerg || []).slice(0, 4)) {
    const x = zx + Math.cos(zry) * 0.55, z = zz - Math.sin(zry) * 0.55;
    if (city.courtyardAt(x, z) === CY.LAWN && !near(x, z, 0.2)) add("holzeimer", x, z, R() * 6.28, 1, 0, 0.25);
  }
  // ---------- kleine Plätze: Pflanzkübel mit junger Tanne neben der Bank ----------
  for (const P of L.PLAZAS.slice(4)) {
    const x = [P.x + 2.2, P.x - 2.2].find((x) => !inCol(x, P.z - P.d / 2 + 0.7, 0.4) && !near(x, P.z - P.d / 2 + 0.7, 0.6) && !trees(x, P.z - P.d / 2 + 0.7, 0.9));
    const z = P.z - P.d / 2 + 0.7;
    if (x === undefined) continue;
    if (add("pflanzkasten3", x, z, 0, 1, 0, 0.6)) {
      const ph = propSize("pflanzkasten3").h;
      add("tanne_jung", x, z, R() * 6.28, 0.75, ph * 0.85, 0);
      block(x, z, 0.8, 0.8, 0, 0.6);
    }
  }
  // ---------- Park: Feuerstelle, Findlinge, Moos und Grasbüschel ----------
  for (let i = 0; i < 300; i++) {
    const x = (R() - 0.5) * 56, z = 46 + R() * 32;
    if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 3 || near(x, z, 1.8) || trees(x, z, 2.2) || inCol(x, z, 1.2)) continue;
    if (add("feuerstelle", x, z, R() * 6.28, 1, 0, 1.2)) block(x, z, 1.3, 1.3, 0, 0.4);
    // Baumstamm als Sitzbank daneben
    const a = R() * 6.28, bx = x + Math.cos(a) * 2, bz = z + Math.sin(a) * 2;
    if (city.grassFree(bx, bz) && !near(bx, bz, 0.8) && add("baumstamm", bx, bz, -a + Math.PI / 2, 0.75, -0.03, 1.2)) block(bx, bz, 2.4, 0.4, -a + Math.PI / 2, 0.35);
    break;
  }
  let boulders = 0;
  for (let i = 0; i < 200 && boulders < 4; i++) {
    const x = (R() - 0.5) * 56, z = 46 + R() * 32;
    if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 2.5 || near(x, z, 1.6) || trees(x, z, 1.5) || inCol(x, z, 1)) continue;
    const s = 0.5 + R() * 0.4;
    if (add("findling", x, z, R() * 6.28, s, -0.06, 1.1 * s)) block(x, z, 1.1 * s, 1.1 * s, 0, 0.7 * s);
    boulders++;
  }
  // Grasbüschel am Fuß der Parkbäume
  let tufts = 0;
  for (const [tx, tz] of city.treePts || []) {
    if (tufts >= 70) break;
    if (tz < 44 || Math.abs(tx) > 34 || R() < 0.3) continue;
    for (let k = 0; k < 3; k++) {
      const a = R() * 6.28, d = 0.6 + R() * 1.4, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d;
      if (!city.grassFree(x, z) || lakeD(x, z) < L.LAKE.r + 1.5 || near(x, z, 0.25)) continue;
      add(R() < 0.5 ? "gras1" : "gras2", x, z, R() * 6.28, 0.9 + R() * 0.5, 0, 0);
      tufts++;
    }
  }

  // alles auf einmal einsetzen
  const meshes = [];
  for (const [key, pts] of Object.entries(sets)) {
    // durchbrochene Blätter und flache Kleinteile werfen keinen eigenen Schatten (spart Rechenzeit)
    const small = key === "farn" || key === "karton" || key === "kamera" || key === "zwerg" || key.startsWith("blumen") || key === "loewenzahn" || key.startsWith("brennnessel") || key === "immergruen" || key === "fussball" || key === "kanaldeckel" || key.startsWith("gras");
    meshes.push(...placeProps(city.group, key, pts, { cast: cast && !small, receive: q.shadows }));
  }
  return { sets, meshes, count: Object.values(sets).reduce((a, p) => a + p.length, 0) };
}
