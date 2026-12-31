// =====================================================================
//  3D-Stadt · Höfe statt Rasenwüste
//  Zwischen den Häusern lag überall dieselbe Wiese – das wirkte wie ein
//  Modell auf grüner Platte. Hier entstehen: gepflasterte Vorplätze und
//  Wege zu den Türen, Pflasterstreifen rund um die Häuser, Hof-Parkplätze
//  mit parkenden Autos und Hecken bzw. Zäune entlang der Gehwege.
//  Alles auf einem 0,5-m-Raster geplant, damit nichts in Straßen, Plätze,
//  Park, See oder das Zuhause ragt.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, Float32BufferAttribute, Mesh, Color } from "three";
import * as L from "./layout.js";
import { surface } from "./materials.js";
import { rng } from "./textures.js";
import { hedgeMesh, HEDGE_COLORS } from "./hedges.js";

const CELL = 0.5, N = Math.round((L.HALF * 2) / CELL);
const WALK = L.ROAD_W / 2 + 2.4; // Außenkante des Gehwegs (Abstand zur Straßenmitte)
// Zellarten
const LAWN = 0, STREET = 1, HOUSE = 2, KEEP = 3, PAVED = 4, LOT = 5, HEDGE = 6;
export const CY = { LAWN, STREET, HOUSE, KEEP, PAVED, LOT, HEDGE };

export function planCourtyards(colliders, pavedRects, seed = 905) {
  const R = rng(seed);
  const g = new Uint8Array(N * N);
  const ix = (x) => Math.floor((x + L.HALF) / CELL), cx = (i) => -L.HALF + (i + 0.5) * CELL;
  const at = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? KEEP : g[j * N + i]);
  const set = (i, j, v) => {
    if (i >= 0 && j >= 0 && i < N && j < N) g[j * N + i] = v;
  };
  const rect = (x0, z0, x1, z1, v, only = null) => {
    for (let j = Math.max(0, ix(z0)); j <= Math.min(N - 1, ix(z1 - 1e-6)); j++)
      for (let i = Math.max(0, ix(x0)); i <= Math.min(N - 1, ix(x1 - 1e-6)); i++) if (only === null || g[j * N + i] === only) g[j * N + i] = v;
  };
  // Straßen samt Gehwegen
  for (const rz of L.ROADS_Z) rect(-L.HALF, rz - WALK, L.HALF, rz + WALK, STREET);
  for (const r of L.ROADS_X) rect(r.x - WALK, r.from - WALK, r.x + WALK, r.to + WALK, STREET);
  // Freizuhaltendes
  const keep = (x0, z0, x1, z1) => rect(x0, z0, x1, z1, KEEP, LAWN);
  for (const [x, z, w, d] of pavedRects) keep(x - w / 2 - 0.5, z - d / 2 - 0.5, x + w / 2 + 0.5, z + d / 2 + 0.5);
  for (const q of L.PLAZAS) keep(q.x - q.w / 2 - 1, q.z - q.d / 2 - 1, q.x + q.w / 2 + 1, q.z + q.d / 2 + 1);
  keep(-31, 43, 31, 90); // Park mit See
  keep(-34, 20.5, -2, 37.5); // Grundstück des Zuhauses (Garten, Pool, Baustelle)
  keep(L.HOME_PARK.x - 3.5, L.HOME_PARK.z - 4.5, L.HOME_PARK.x + 3.5, L.HOME_PARK.z + 4.5);
  keep(L.PARKING.x - L.PARKING.w / 2 - 2, L.PARKING.z - L.PARKING.d / 2 - 2, L.PARKING.x + L.PARKING.w / 2 + 2, L.PARKING.z + L.PARKING.d / 2 + 2);
  keep(-21, -51, 21, -39); // Vorplatz des Regierungsviertels
  for (const b of L.BUS_STOPS) keep(b.x - 4, b.z - 3, b.x + 4, b.z + 3);
  for (const s of L.STREET_SPOTS || []) keep(s.x - 2.5, s.z - 2.5, s.x + 2.5, s.z + 2.5);
  // Häuser
  for (const c of colliders) rect(c.minX, c.minZ, c.maxX, c.maxZ, HOUSE);
  // Pflaster rund um die Häuser (Traufstreifen, Terrassen)
  for (const c of colliders) {
    const pad = c.id === "haus" ? 1.1 : 1.6;
    rect(c.minX - pad, c.minZ - pad, c.maxX + pad, c.maxZ + pad, PAVED, LAWN);
  }
  // Vorplätze großer Häuser bis zum Gehweg und Wege zu allen Türen
  const doors = [];
  for (const b of L.BUILDINGS) {
    if (b.id === "home" || b.spot || !b.w) continue;
    const f = b.face || 1, front = b.z + (f * b.d) / 2;
    const road = L.ROADS_Z.filter((rz) => (rz - front) * f > 0).sort((a, c) => Math.abs(a - front) - Math.abs(c - front))[0];
    if (road !== undefined) {
      const edge = road - f * WALK, gap = (edge - front) * f;
      if (gap > 0.2 && gap < 16) rect(b.x - b.w / 2 - 1, Math.min(front, edge), b.x + b.w / 2 + 1, Math.max(front, edge), PAVED, LAWN);
    }
    const d = L.door(b);
    doors.push(d);
    // Weg geradeaus zum nächsten Gehweg (in Blickrichtung der Tür)
    const toRoad = L.ROADS_Z.filter((rz) => (rz - d.z) * f > 0).sort((a, c) => Math.abs(a - d.z) - Math.abs(c - d.z))[0];
    if (toRoad !== undefined && Math.abs(toRoad - d.z) < 30) rect(d.x - 1.3, Math.min(d.z, toRoad - f * WALK), d.x + 1.3, Math.max(d.z, toRoad - f * WALK), PAVED, LAWN);
    rect(d.x - 1.6, d.z - 1.6, d.x + 1.6, d.z + 1.6, PAVED, LAWN);
  }
  // Hof-Parkplätze direkt am Gehweg: 5 Stellplätze à 2,5 m, 5,4 m tief
  const lots = [];
  const crossNear = (x, z) => L.CROSSINGS.some((k) => Math.abs(k.x - x) < 10 && Math.abs(k.z - z) < 10);
  const clearRect = (x0, z0, x1, z1) => {
    for (let j = ix(z0); j <= ix(z1 - 1e-6); j++) for (let i = ix(x0); i <= ix(x1 - 1e-6); i++) if (at(i, j) !== LAWN) return false;
    return true;
  };
  const sides = [];
  for (const rz of L.ROADS_Z) for (const s of [-1, 1]) sides.push({ axis: "x", line: rz, s, a: -L.HALF + 4, b: L.HALF - 4, from: -L.HALF, to: L.HALF });
  for (const r of L.ROADS_X) for (const s of [-1, 1]) sides.push({ axis: "z", line: r.x, s, a: r.from + 4, b: r.to - 4, from: Math.max(-L.HALF, r.from - WALK), to: Math.min(L.HALF, r.to + WALK) });
  // Hof-Parkplatz hinter oder zwischen den Häusern: 4 Stellplätze (2,5 m) + 3,2 m Zufahrt bis zum Gehweg
  const okDrive = (x0, z0, x1, z1) => {
    for (let j = ix(z0); j <= ix(z1 - 1e-6); j++) for (let i = ix(x0); i <= ix(x1 - 1e-6); i++) { const v = at(i, j); if (v !== LAWN && v !== PAVED) return false; }
    return true;
  };
  const LEN = 7.5, AISLE = 3.2, DEP = 5.4;
  for (const sd of sides) {
    let made = 0;
    for (let t = sd.a; t < sd.b - LEN - AISLE && made < 2 && lots.length < 14; t += 1) {
      for (let o = WALK + 0.2; o < WALK + 26 && made < 2; o += 1) {
        // Stellplätze von t+AISLE bis t+AISLE+LEN, Zufahrt t..t+AISLE vom Gehweg bis zur Hof-Rückseite
        const n0 = sd.line + sd.s * o, n1 = sd.line + sd.s * (o + DEP), w0 = sd.line + sd.s * WALK;
        const lo = Math.min(n0, n1), hi = Math.max(n0, n1), dlo = Math.min(w0, n1), dhi = Math.max(w0, n1);
        const [x0, x1, z0, z1] = sd.axis === "x" ? [t + AISLE, t + AISLE + LEN, lo, hi] : [lo, hi, t + AISLE, t + AISLE + LEN];
        const [dx0, dx1, dz0, dz1] = sd.axis === "x" ? [t, t + AISLE, dlo, dhi] : [dlo, dhi, t, t + AISLE];
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        if (crossNear((dx0 + dx1) / 2, (dz0 + dz1) / 2) || doors.some((d) => Math.abs(d.x - mx) < 5 && Math.abs(d.z - mz) < 5)) continue;
        const m = 0.25;
        // Stellplätze auf Rasen oder Hofpflaster (nicht auf Häusern, Plätzen, Straßen); höchstens die Hälfte Pflaster
        if (!okDrive(x0 - m, z0 - m, x1 + m, z1 + m) || !okDrive(...(sd.axis === "x" ? [dx0 - 0.3, dz0 + (sd.s > 0 ? 0.5 : 0), dx1 + 0.3, dz1 - (sd.s > 0 ? 0 : 0.5)] : [dx0 + (sd.s > 0 ? 0.5 : 0), dz0 - 0.3, dx1 - (sd.s > 0 ? 0 : 0.5), dz1 + 0.3])) || !clearRect(x0 + LEN * 0.25, z0, x1 - LEN * 0.25, z1)) continue;
        rect(x0, z0, x1, z1, LOT);
        rect(dx0, dz0, dx1, dz1, LOT);
        lots.push({ x0, z0, x1, z1, drive: [dx0, dz0, dx1, dz1], axis: sd.axis, s: sd.s, t0: t + AISLE, n: sd.line + sd.s * (o + DEP / 2), line: sd.line });
        made++;
        t += LEN + AISLE + 18;
        break;
      }
    }
  }
  // Hecken und Zäune an der Gehwegkante, mit Lücken als Durchgang
  const hedges = [];
  for (const sd of sides) {
    let run = null;
    const flush = () => {
      if (run && run.b - run.a >= 2) hedges.push({ ...run, kind: run.kind });
      run = null;
    };
    const kind = R() < 0.72 ? "hedge" : "fence";
    let sinceGap = 0, gapLeft = 0, nextGap = 9 + R() * 5;
    for (let t = sd.from; t < sd.to; t += CELL) {
      const n = sd.line + sd.s * (WALK + 0.45);
      const [x, z] = sd.axis === "x" ? [t + CELL / 2, n] : [n, t + CELL / 2];
      const i = ix(x), j = ix(z);
      // nur dort, wo auf beiden Seiten der Hecke Rasen liegt und innen kein Weg anschließt
      const n2 = sd.line + sd.s * (WALK + 1.2);
      const [x2, z2] = sd.axis === "x" ? [x, n2] : [n2, z];
      const ok = at(i, j) === LAWN && at(ix(x2), ix(z2)) === LAWN && !crossNear(x, z);
      if (gapLeft > 0) {
        gapLeft -= CELL;
        flush();
        continue;
      }
      if (!ok) {
        flush();
        sinceGap = 0;
        continue;
      }
      if (!run) run = { axis: sd.axis, line: sd.line, s: sd.s, a: t, b: t + CELL, kind };
      else run.b = t + CELL;
      sinceGap += CELL;
      if (sinceGap >= nextGap) {
        flush();
        sinceGap = 0;
        gapLeft = 1.6;
        nextGap = 9 + R() * 5;
      }
    }
    flush();
  }
  for (const h of hedges) {
    const n0 = h.line + h.s * (WALK + 0.15), n1 = h.line + h.s * (WALK + 0.8);
    if (h.axis === "x") rect(h.a, Math.min(n0, n1), h.b, Math.max(n0, n1), HEDGE, LAWN);
    else rect(Math.min(n0, n1), h.a, Math.max(n0, n1), h.b, HEDGE, LAWN);
  }
  // Gepflasterte Zellen zu Rechtecken zusammenfassen (Zeilenläufe, dann gleiche Läufe stapeln)
  const paved = [];
  const used = new Uint8Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      if (g[j * N + i] !== PAVED || used[j * N + i]) continue;
      let i1 = i;
      while (i1 + 1 < N && g[j * N + i1 + 1] === PAVED && !used[j * N + i1 + 1]) i1++;
      let j1 = j;
      outer: while (j1 + 1 < N) {
        for (let k = i; k <= i1; k++) if (g[(j1 + 1) * N + k] !== PAVED || used[(j1 + 1) * N + k]) break outer;
        j1++;
      }
      for (let jj = j; jj <= j1; jj++) for (let k = i; k <= i1; k++) used[jj * N + k] = 1;
      paved.push([cx(i) - CELL / 2, cx(j) - CELL / 2, cx(i1) + CELL / 2, cx(j1) + CELL / 2]);
    }
  return { paved, lots, hedges, grid: g, at: (x, z) => at(ix(x), ix(z)) };
}

class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
  }
  quad(a, b, c, d, n, uv, col) {
    for (const [P, U] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) {
      this.p.push(...P);
      this.n.push(...n);
      this.u.push(...U);
      this.c.push(col.r, col.g, col.b);
    }
  }
  // Quader mit Welt-UVs in Metern
  box(x0, y0, z0, x1, y1, z1, col, topCol = col) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[x1, y0], [x0, y0], [x0, y1], [x1, y1]], col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], [[z1, y0], [z0, y0], [z0, y1], [z1, y1]], col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], topCol);
    return { w, h, d };
  }
  flat(x0, z0, x1, z1, y, col) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], col);
  }
  geometry(uvScale = 1) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.u.map((v) => v * uvScale), 2));
    g.setAttribute("color", new Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  get empty() {
    return !this.p.length;
  }
}

export function buildCourtyards(city) {
  const q = city.q;
  const plan = planCourtyards(city.colliders, city.pavedRects);
  const white = new Color("#ffffff");
  // Pflasterflächen (etwas wärmer als die Plätze) mit Randsteinen zur Wiese hin
  const pave = new Buf(), curb = new Buf(), lotB = new Buf(), lines = new Buf(), hedge = new Buf(), fence = new Buf();
  for (const [x0, z0, x1, z1] of plan.paved) pave.flat(x0, z0, x1, z1, 0.05, white);
  const curbC = new Color("#cfcbc2");
  // Randsteine: wo eine Pflasterzelle an Rasen grenzt (zusammenhängende Läufe je Kante)
  const g = plan.grid, cs = CELL, O = -L.HALF;
  const lawnAt = (i, j) => i >= 0 && j >= 0 && i < N && j < N && g[j * N + i] === LAWN;
  for (const dx of [1, -1])
    for (let i = 0; i < N; i++) {
      let run = -1;
      for (let j = 0; j <= N; j++) {
        const ok = j < N && g[j * N + i] === PAVED && lawnAt(i + dx, j);
        if (ok && run < 0) run = j;
        if (!ok && run >= 0) {
          const xa = dx > 0 ? O + (i + 1) * cs - 0.12 : O + i * cs;
          curb.box(xa, 0, O + run * cs, xa + 0.12, 0.1, O + j * cs, curbC);
          run = -1;
        }
      }
    }
  for (const dz of [1, -1])
    for (let j = 0; j < N; j++) {
      let run = -1;
      for (let i = 0; i <= N; i++) {
        const ok = i < N && g[j * N + i] === PAVED && lawnAt(i, j + dz);
        if (ok && run < 0) run = i;
        if (!ok && run >= 0) {
          const za = dz > 0 ? O + (j + 1) * cs - 0.12 : O + j * cs;
          curb.box(O + run * cs, 0, za, O + i * cs, 0.1, za + 0.12, curbC);
          run = -1;
        }
      }
    }
  // Hof-Parkplätze: Asphalt, weiße Stellplatzlinien, parkende Autos
  const R = rng(311);
  const colors = ["#c0392b", "#2c3e50", "#ecf0f1", "#7f8c8d", "#1b1b1b", "#2980b9", "#16a085", "#8e44ad", "#d0d3d4", "#6e2c00"];
  const lineC = new Color("#ecebe4");
  city.lots = plan.lots;
  let ci = 0;
  city.parkedCars ||= [];
  for (const l of plan.lots) {
    lotB.flat(l.x0, l.z0, l.x1, l.z1, 0.055, white);
    lotB.flat(l.drive[0], l.drive[1], l.drive[2], l.drive[3], 0.055, white);
    for (let k = 0; k <= 3; k++) {
      const t = l.t0 + k * 2.5;
      if (l.axis === "x") lines.flat(t - 0.06, l.z0 + 0.3, t + 0.06, l.z1 - 0.2, 0.062, lineC);
      else lines.flat(l.x0 + 0.3, t - 0.06, l.x1 - 0.2, t + 0.06, 0.062, lineC);
    }
    for (let k = 0; k < 3; k++) {
      if (R() > 0.78) continue;
      const t = l.t0 + 1.25 + k * 2.5;
      const n = l.n;
      // Autos stehen quer zur Straße, mal vorwärts, mal rückwärts eingeparkt
      const rot = l.axis === "x" ? (R() < 0.5 ? 0 : Math.PI) : R() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
      ci = (ci + 1 + ((R() * (colors.length - 1)) | 0)) % colors.length;
      city.parkedCars.push({ x: l.axis === "x" ? t : n, z: l.axis === "x" ? n : t, rot, color: colors[ci] });
    }
  }
  // Hecken (mit leicht welliger Oberkante) und Holz-/Metallzäune
  const hedgeBoxes = [], hedgeRuns = [];
  for (const [hi, h] of plan.hedges.entries()) {
    const n0 = h.line + h.s * (WALK + 0.15), n1 = h.line + h.s * (WALK + 0.8);
    const lo = Math.min(n0, n1), hi2 = Math.max(n0, n1);
    if (h.kind === "hedge") {
      // seit 2.7: echte Hecke aus Kern und Blätterbüscheln (hedges.js)
      const hh = 0.84 + Math.sin(h.a * 1.7 + hi) * 0.06;
      const col = HEDGE_COLORS[((hi % 3) + 3) % 3];
      hedgeRuns.push(h.axis === "x" ? { x0: h.a, x1: h.b, z0: lo, z1: hi2, h: hh, col } : { x0: lo, x1: hi2, z0: h.a, z1: h.b, h: hh, col });
    } else {
      const fc = new Color(hi % 2 ? "#5d4632" : "#3b3f44");
      const mid = (lo + hi2) / 2;
      for (const y of [0.42, 0.86]) {
        if (h.axis === "x") fence.box(h.a, y, mid - 0.03, h.b, y + 0.07, mid + 0.03, fc);
        else fence.box(mid - 0.03, y, h.a, mid + 0.03, y + 0.07, h.b, fc);
      }
      for (let t = h.a; t <= h.b + 1e-3; t += 1.5) {
        if (h.axis === "x") fence.box(t - 0.04, 0, mid - 0.04, t + 0.04, 1.0, mid + 0.04, fc);
        else fence.box(mid - 0.04, 0, t - 0.04, mid + 0.04, 1.0, t + 0.04, fc);
      }
    }
    hedgeBoxes.push(h.axis === "x" ? { minX: h.a, maxX: h.b, minZ: lo, maxZ: hi2 } : { minX: lo, maxX: hi2, minZ: h.a, maxZ: h.b });
  }
  city.hedgeBoxes = hedgeBoxes;
  if (hedgeRuns.length) {
    const hg = hedgeMesh(hedgeRuns, q, 905);
    hg.userData.courtyards = "hedge";
    city.group.add(hg);
  }
  // Materialien
  const mats = {
    pave: city.pmat("paving", 1, 1, { color: "#ddd6c9" }),
    curb: city.pmat("concrete", 1, 1, { color: "#d4d0c7" }),
    lot: city.pmat("asphalt", 1, 1, { color: "#d8d8d8" }),
    lines: surface("#ffffff", { vertexColors: true, roughness: 0.7 }),
    hedge: city.pmat("grass", 1, 1, { color: "#ffffff", vertexColors: true }),
    fence: surface("#ffffff", { vertexColors: true, roughness: 0.6, metalness: 0.2 }),
  };
  // UV-Maßstab: Pflaster 1 Kachel je 2,4 m, Asphalt je 6 m, Hecke fein
  const scale = { pave: 1 / 2.4, curb: 1, lot: 1 / 6, lines: 1, hedge: 1 / 1.2, fence: 1 };
  const out = [];
  for (const [k, b] of [["pave", pave], ["curb", curb], ["lot", lotB], ["lines", lines], ["hedge", hedge], ["fence", fence]]) {
    if (b.empty) continue;
    const m = new Mesh(b.geometry(scale[k]), mats[k]);
    m.receiveShadow = q.shadows;
    m.castShadow = q.shadows && (k === "hedge" || k === "fence");
    m.userData.courtyards = k;
    city.group.add(m);
    out.push(m);
  }
  // Gras, Bäume und Stadtmöbel fragen das Raster direkt ab (city.grassFree/blocked/propFree)
  return { plan, meshes: out };
}
