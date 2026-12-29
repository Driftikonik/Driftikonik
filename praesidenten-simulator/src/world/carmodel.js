// =====================================================================
//  3D-Stadt · Fahrzeugmodelle (ab Version 2.0)
//  Die Karosserie entsteht wie bei einem Designmodell aus vielen
//  Querschnitten entlang der Wagenlänge („Loft“): gewölbte Flanken mit
//  Sickenlinie, runde Schultern, gewölbte Haube, Radläufe mit Lippe,
//  rund auslaufende Front und Heck. Darüber die Fahrgastzelle mit
//  Frontscheibe, Seitenfenstern, A-/B-/C-Säulen, Dach und Heckscheibe.
//  Scheinwerfer und Rückleuchten liegen als Flächen direkt auf dem Blech
//  und laufen um die Ecken. Räder: Reifen mit Flanke und Profil, Alufelge
//  mit Speichen, Bremsscheibe und Bremssattel.
//  Ergebnis: Geometrien je Material – ideal für InstancedMesh im Verkehr.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, Float32BufferAttribute, Shape, Path, ExtrudeGeometry, BoxGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, PlaneGeometry, CircleGeometry, TorusGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Karosserieformen (Maße in Metern, Front bei +z)
// belt = Fensterlinie, hood/trunk = Länge von Haube/Kofferraum, ws/rear = waagrechte Länge
// von Front-/Heckscheibe, ground = Schwellerhöhe, wheel = Radhalbmesser, wb = Radstand
const STYLES = {
  kompakt: { L: 4.08, W: 1.79, belt: 0.96, roofH: 1.47, hood: 0.86, trunk: 0.24, ws: 0.88, rear: 0.42, ground: 0.24, wheel: 0.33, wb: 2.6, hatch: true, doors: 4, tumble: 0.13, nose: 0.21 },
  sedan: { L: 4.78, W: 1.85, belt: 0.98, roofH: 1.45, hood: 1.08, trunk: 0.62, ws: 1.0, rear: 0.78, ground: 0.24, wheel: 0.35, wb: 2.88, doors: 4, tumble: 0.14, nose: 0.23 },
  kombi: { L: 4.78, W: 1.84, belt: 0.98, roofH: 1.49, hood: 1.02, trunk: 0.16, ws: 0.96, rear: 0.3, ground: 0.25, wheel: 0.35, wb: 2.88, hatch: true, doors: 4, tumble: 0.12, nose: 0.23, rails: true },
  suv: { L: 4.82, W: 1.94, belt: 1.13, roofH: 1.72, hood: 1.08, trunk: 0.18, ws: 0.86, rear: 0.3, ground: 0.36, wheel: 0.4, wb: 2.92, hatch: true, doors: 4, tumble: 0.11, nose: 0.19, rails: true, clad: true },
  sport: { L: 4.52, W: 1.95, belt: 0.84, roofH: 1.22, hood: 1.42, trunk: 0.5, ws: 1.08, rear: 0.98, ground: 0.18, wheel: 0.33, wb: 2.66, doors: 2, tumble: 0.17, nose: 0.24, spoiler: true },
  staat: { L: 5.75, W: 1.98, belt: 1.03, roofH: 1.53, hood: 1.3, trunk: 0.8, ws: 1.0, rear: 0.86, ground: 0.26, wheel: 0.38, wb: 3.65, doors: 4, tumble: 0.13, nose: 0.17, chrome: true },
  police: { L: 4.78, W: 1.85, belt: 0.98, roofH: 1.45, hood: 1.08, trunk: 0.62, ws: 1.0, rear: 0.78, ground: 0.24, wheel: 0.35, wb: 2.88, doors: 4, tumble: 0.14, nose: 0.23 },
  // edler Kompakt-Fünftürer (Proportionen wie die bekannten Premium-Kompakten): lange Haube, flache Heckklappe
  premium: { L: 4.42, W: 1.8, belt: 0.93, roofH: 1.43, hood: 1.06, trunk: 0.14, ws: 1.02, rear: 0.8, ground: 0.22, wheel: 0.34, wb: 2.73, hatch: true, doors: 4, tumble: 0.16, nose: 0.25, wedge: 0.075, roofDrop: 0.1, solidC: true },
  // Elektro-Limousine mit Fließheck: kurze Haube ohne Kühlergrill, flache Frontscheibe,
  // Glasdach, durchgehendes Lichtband hinten, bündige Türgriffe
  ev: { L: 4.72, W: 1.85, belt: 0.94, roofH: 1.44, hood: 0.88, trunk: 0.26, ws: 1.2, rear: 1.2, ground: 0.22, wheel: 0.355, wb: 2.88, doors: 4, tumble: 0.17, nose: 0.3, ev: true, glassRoof: true, wedge: 0.055, roofDrop: 0.035 },
  van: { L: 5.0, W: 1.98, belt: 1.12, roofH: 2.0, hood: 0.8, trunk: 0.08, ws: 0.62, rear: 0.06, ground: 0.3, wheel: 0.37, wb: 3.1, hatch: true, doors: 4, tumble: 0.07, nose: 0.16 },
};
export const CAR_STYLES = Object.keys(STYLES);
export const carDims = (style) => STYLES[style] || STYLES.sedan;

// Detailstufen: Querschnitte entlang der Länge, Punkte je Querschnitt, Radsegmente
const LODS = {
  hi: { seg: [12, 12, 12, 12, 14], part: [3, 3, 10, 5, 7], gh: [8, 9, 7], ghPart: [4, 4, 5], wseg: 28, spokes: 7, holePts: 4, details: true },
  mid: { seg: [6, 7, 6, 7, 7], part: [2, 2, 6, 4, 4], gh: [5, 5, 4], ghPart: [3, 3, 3], wseg: 20, spokes: 5, holePts: 4, details: true },
  lo: { seg: [3, 4, 3, 4, 3], part: [1, 1, 3, 2, 2], gh: [2, 3, 2], ghPart: [2, 2, 2], wseg: 12, spokes: 0, holePts: 0, details: false },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Front- und Heckscheibe: steil unten, rund in das Dach übergehend
const glassCurve = (v) => -0.85 * v * v * v + 0.7 * v * v + 1.15 * v;

// ---------------------------------------------------------------------
// Sammler: Dreiecke je Material, mit eigenen Normalen
// ---------------------------------------------------------------------
class Bin {
  constructor() {
    this.p = [];
    this.n = [];
  }
  tri(a, b, c, na, nb, nc) {
    // degenerierte Dreiecke weglassen (zusammengeklappte Punkte an den Radläufen)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    const area = Math.hypot(cx, cy, cz);
    if (area < 1e-9) return;
    // Umlaufsinn so wählen, dass die Fläche nach außen zeigt (wie die Normalen)
    const sx = na[0] + nb[0] + nc[0], sy = na[1] + nb[1] + nc[1], sz = na[2] + nb[2] + nc[2];
    if (cx * sx + cy * sy + cz * sz < 0) {
      [b, c] = [c, b];
      [nb, nc] = [nc, nb];
    }
    this.p.push(...a, ...b, ...c);
    this.n.push(...na, ...nb, ...nc);
  }
  geo() {
    if (!this.p.length) return null;
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    return g;
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
// Normalen eines Gitters P[i][j] (i entlang z, j um den Querschnitt) aus den Nachbarpunkten;
// out(i, j) liefert eine grobe Außenrichtung zum Ausrichten
function gridNormals(P, closed, out) {
  const N = [];
  const I = P.length, J = P[0].length;
  for (let i = 0; i < I; i++) {
    const row = [];
    for (let j = 0; j < J; j++) {
      let du = sub(P[Math.min(I - 1, i + 1)][j], P[Math.max(0, i - 1)][j]);
      const jn = closed ? (j + 1) % J : Math.min(J - 1, j + 1), jp = closed ? (j - 1 + J) % J : Math.max(0, j - 1);
      let dv = sub(P[i][jn], P[i][jp]);
      // zusammengeklappte Nachbarn (Radlauf, Scheibenenden): weiter suchen
      for (let k = 2; Math.hypot(...du) < 1e-6 && k < 4; k++) du = sub(P[Math.min(I - 1, i + k)][j], P[Math.max(0, i - k)][j]);
      for (let k = 2; Math.hypot(...dv) < 1e-6 && k < 5; k++) dv = sub(P[i][closed ? (j + k) % J : Math.min(J - 1, j + k)], P[i][closed ? (j - k + J * 2) % J : Math.max(0, j - k)]);
      let n = norm(cross(du, dv));
      const o = out(i, j);
      if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = [-n[0], -n[1], -n[2]];
      if (!Number.isFinite(n[0]) || Math.hypot(...n) < 0.5) n = norm(o);
      row.push(n);
    }
    N.push(row);
  }
  return N;
}
// Gitter in Dreiecke zerlegen; cat(i, j) wählt das Material des Vierecks (i..i+1, j..j+1)
function emitGrid(P, N, closed, cat, bins) {
  const I = P.length, J = P[0].length;
  for (let i = 0; i < I - 1; i++)
    for (let j = 0; j < (closed ? J : J - 1); j++) {
      const k = cat(i, j);
      if (!k) continue;
      const b = bins[k];
      const j1 = (j + 1) % J;
      b.tri(P[i][j], P[i + 1][j], P[i + 1][j1], N[i][j], N[i + 1][j], N[i + 1][j1]);
      b.tri(P[i][j], P[i + 1][j1], P[i][j1], N[i][j], N[i + 1][j1], N[i][j1]);
    }
}
// verteilt n Werte von a bis b; ease > 1 verdichtet zum Ende, < 1 zum Anfang
function spread(a, b, n, ease = 1) {
  const r = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const e = ease === "cos" ? (1 - Math.cos(Math.PI * t)) / 2 : ease >= 1 ? 1 - Math.pow(1 - t, ease) : Math.pow(t, 1 / ease);
    r.push(a + (b - a) * e);
  }
  return r;
}

// ---------------------------------------------------------------------
// Karosserie-Beschreibung als Funktionen der Länge z
// ---------------------------------------------------------------------
function profile(d) {
  const L2 = d.L / 2, HW = d.W / 2;
  const zW = L2 - d.hood, zR = -L2 + d.trunk; // Fuß der Front- und Heckscheibe
  const fr = Math.min(0.78, d.L * 0.165), rr = Math.min(0.55, d.L * 0.115); // Rundung der Ecken in der Draufsicht
  const endF = 0.64, endR = 0.76, eTip = 0.1;
  const g = (u, p) => Math.pow(1 - Math.pow(clamp(u, 0, 1), p), 1 / p);
  const hw = (z) => {
    if (z > L2 - fr) return HW * (endF + (1 - endF) * g((z - L2 + fr) / fr, 2.3));
    if (z < -L2 + rr) return HW * (endR + (1 - endR) * g((-L2 + rr - z) / rr, 2.3));
    return HW;
  };
  // runde Kante an der Spitze (Haube → Front, Heckdeckel → Heck)
  const tip = (z) => {
    const e = z > 0 ? L2 - z : z + L2;
    const s = clamp(1 - e / eTip, 0, 1);
    return 1 - Math.sqrt(1 - s * s);
  };
  const yNose = d.belt - d.nose, yHood = d.belt + 0.02;
  const top = (z) => {
    let y;
    if (z >= zW) {
      const v = (z - zW) / (L2 - zW);
      y = yHood + (yNose - yHood) * Math.pow(v, 2.1);
    } else if (z >= zR) y = d.belt + 0.02 + (d.wedge ?? 0.035) * (zW - z) / (zW - zR); // Fensterlinie steigt nach hinten
    else {
      const w = (zR - z) / Math.max(0.05, zR + L2);
      const yD = d.belt + (d.hatch ? 0.05 : 0.06), yE = d.belt - (d.hatch ? 0.08 : 0.02);
      y = yD + (yE - yD) * w * w;
    }
    return y - 0.07 * tip(z);
  };
  const sill = d.ground;
  // Unterkante: an den Überhängen leicht ansteigend (Böschungswinkel)
  const fA = d.wb / 2, rA = -d.wb / 2, ra = d.wheel + 0.045;
  const bottom = (z) => {
    let y = sill;
    if (z > fA + ra) y += 0.035 * Math.pow((z - fA - ra) / Math.max(0.1, L2 - fA - ra), 2);
    if (z < rA - ra) y += 0.05 * Math.pow((rA - ra - z) / Math.max(0.1, rA - ra + L2), 2);
    return y + 0.03 * tip(z);
  };
  const arch = (z, wz) => d.wheel + Math.sqrt(Math.max(0, ra * ra - (z - wz) * (z - wz)));
  const shoulder = (z) => Math.min(0.1, 0.3 * (top(z) - sill));
  // Flanke: am breitesten knapp unter der Mitte, unten eingezogen, oben leicht nach innen,
  // dazu eine feine Sickenlinie (fängt das Licht wie eine echte Karosseriekante)
  const crease = d.belt - 0.13;
  const flankX = (z, y) => {
    const tp = top(z), mid = sill + (tp - sill) * 0.42;
    let x = hw(z);
    if (y < mid) x -= 0.034 * Math.pow((mid - y) / Math.max(0.05, mid - sill), 2);
    else x -= 0.03 * Math.pow((y - mid) / Math.max(0.05, tp - mid), 2);
    x += 0.006 * Math.exp(-Math.pow((y - crease) / 0.018, 2)) * (hw(z) / HW);
    return x;
  };
  return { L2, HW, zW, zR, fr, rr, hw, top, bottom, sill, arch, ra, fA, rA, shoulder, flankX, tip };
}

// rechte Hälfte eines Unterbau-Querschnitts (von unten Mitte bis oben Mitte)
function lowerHalf(F, z, b, part) {
  const [nb, nbc, nf, ns, nt] = part;
  const tp = F.top(z), rs = F.shoulder(z), rb = 0.035;
  const y1 = tp - rs;
  const pts = [];
  // Flanke auf festen Höhenstufen (unabhängig vom Radlauf, damit die Abschnitte nahtlos passen);
  // Stufen unter der Unterkante klappen auf die Unterkante zusammen
  const flank = [];
  for (let k = 0; k <= nf; k++) {
    const y = F.sill + rb + (y1 - F.sill - rb) * (k / nf);
    const yy = Math.max(y, b + rb);
    flank.push([F.flankX(z, Math.min(yy, y1)), Math.min(yy, y1)]);
  }
  const fx0 = flank[0][0], fy0 = flank[0][1];
  const yb = Math.min(b, fy0 - rb * 0.5);
  // Boden
  for (let k = 0; k < nb; k++) pts.push([(fx0 - rb) * (k / nb), yb]);
  // untere Ecke
  for (let k = 0; k < nbc; k++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (k / nbc);
    pts.push([fx0 - rb + rb * Math.cos(a), fy0 + (fy0 - yb) * Math.sin(a)]);
  }
  pts.push(...flank);
  // Schulter
  const [fx1] = flank[nf];
  const cx = fx1 - rs;
  for (let k = 1; k <= ns; k++) {
    const a = (Math.PI / 2) * (k / ns);
    pts.push([cx + rs * Math.cos(a), y1 + rs * Math.sin(a)]);
  }
  // Oberseite mit Wölbung quer
  const crown = 0.03;
  for (let k = 1; k <= nt; k++) {
    const x = cx * (1 - k / nt);
    pts.push([x, tp + crown * (1 - (x / Math.max(0.1, cx)) ** 2)]);
  }
  return pts;
}
// Oberseite des Unterbaus an der Stelle (x, z) – für Fugen und Anbauteile
function topY(F, z, x) {
  const tp = F.top(z), rs = F.shoulder(z);
  const cx = F.flankX(z, tp - rs) - rs;
  if (Math.abs(x) <= cx) return tp + 0.03 * (1 - (x / Math.max(0.1, cx)) ** 2);
  const dx = Math.min(rs, Math.abs(x) - cx);
  return tp - rs + Math.sqrt(Math.max(0, rs * rs - dx * dx));
}
const ring = (half) => {
  // volle Runde: rechte Hälfte hoch, linke Hälfte gespiegelt wieder herunter
  const M = half.length - 1;
  const r = half.map(([x, y]) => [x, y]);
  for (let k = M - 1; k >= 1; k--) r.push([-half[k][0], half[k][1]]);
  return r;
};

// ---------------------------------------------------------------------
// Unterbau: fünf Abschnitte (Heck, Radlauf hinten, Mitte, Radlauf vorn, Front)
// ---------------------------------------------------------------------
function buildLower(d, F, Q, bins, opts) {
  const { L2, fA, rA, ra } = F;
  const segs = [
    { z: spread(-L2, rA - ra, Q.seg[0], 0.45), b: (z) => F.bottom(z) },
    { z: spread(rA - ra, rA + ra, Q.seg[1], "cos"), b: (z) => F.arch(z, rA) },
    { z: spread(rA + ra, fA - ra, Q.seg[2], 1), b: (z) => F.bottom(z) },
    { z: spread(fA - ra, fA + ra, Q.seg[3], "cos"), b: (z) => F.arch(z, fA) },
    { z: spread(fA + ra, L2, Q.seg[4], 2.2), b: (z) => F.bottom(z) },
  ];
  const M = Q.part.reduce((a, b) => a + b, 0) + 1 - 0; // Punkte je Hälfte (inkl. Mitte oben)
  const half0 = Q.part[0] + Q.part[1]; // Index der ersten Flankenstufe
  const topStart = half0 + Q.part[2] + 1 + Q.part[3]; // Index ab dem die Oberseite beginnt
  const rings = [];
  for (const s of segs) {
    const P = s.z.map((z) => ring(lowerHalf(F, z, s.b(z), Q.part)).map(([x, y]) => [x, y, z]));
    const J = P[0].length;
    const N = gridNormals(P, true, (i, j) => [P[i][j][0], P[i][j][1] - (d.belt + d.ground) / 2, P[i][j][2] * 0.25]);
    // Kategorie: Lack; SUV-Beplankung unten dunkel; geöffnete Kabine fürs Cockpit
    const jr = (j) => (j < M ? j : J - j);
    emitGrid(P, N, true, (i, j) => {
      const r = Math.min(jr(j), jr(j + 1));
      const z = (P[i][j][2] + P[i + 1][j][2]) / 2;
      if (opts.open && r >= topStart + 1 && z > F.zR - 0.02 && z < F.zW + 0.06) return null;
      if (r < half0) return "dark";
      if (d.clad && r < half0 + 2) return "dark";
      return "paint";
    }, bins);
    rings.push(P);
  }
  // Stirnwände an den Radlauf-Kanten (dunkel, verdecken den Blick ins Innere)
  for (let k = 0; k < 4; k++) {
    const A = rings[k], B = rings[k + 1];
    const ra2 = A[A.length - 1], rb2 = B[0]; // gleiche z-Position, verschiedene Unterkante
    const z = ra2[0][2];
    const lowRing = k % 2 === 0 ? ra2 : rb2; // Abschnitt ohne Radlauf
    const archRing = k % 2 === 0 ? rb2 : ra2;
    const yTop = archRing[0][1];
    const sideN = k % 2 === 0 ? [0, 0, -1] : [0, 0, 1];
    const n2 = k % 2 === 0 ? [0, 0, 1] : [0, 0, -1];
    const poly = lowRing.filter((p) => p[1] <= yTop + 1e-4);
    if (poly.length < 3) continue;
    const c = [0, yTop, z];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) continue;
      bins.dark.tri(c, a, b, sideN, sideN, sideN);
      bins.dark.tri(c, b, a, n2, n2, n2);
    }
  }
  // Front- und Heckfläche: Ring zur Mitte hin geschlossen, leicht nach außen gewölbt
  for (const [P, dir] of [[rings[4], 1], [rings[0], -1]]) {
    const R = dir > 0 ? P[P.length - 1] : P[0];
    const cy = R.reduce((s, p) => s + p[1], 0) / R.length;
    const K = 3, bulge = 0.025;
    const rowsC = [];
    for (let k = 0; k <= K; k++) {
      const f = 1 - k / K;
      rowsC.push(R.map((p) => [p[0] * f, cy + (p[1] - cy) * f, p[2] + dir * bulge * (1 - f * f)]));
    }
    const Nn = rowsC.map((row, k) => row.map((p) => norm([p[0] * 0.25 * (k / K), (p[1] - cy) * 0.25 * (k / K), dir])));
    emitGrid(rowsC, Nn, true, () => "paint", bins);
  }
  return rings;
}

// ---------------------------------------------------------------------
// Fahrgastzelle: Säulen, Fenster, Dach
// ---------------------------------------------------------------------
function cabinGeom(d, F) {
  const zRoofF = F.zW - d.ws, zRoofB = F.zR + d.rear;
  const zB = (zRoofF + zRoofB) / 2 + 0.06;
  const zC = F.zR + d.rear * (d.solidC ? 0.62 : d.hatch ? 0.25 : 0.5);
  const base = (z) => F.top(z) - 0.012;
  const span = Math.max(0.1, zRoofF - zRoofB);
  const roofMid = (z) => d.roofH - (d.roofDrop ?? 0.02) * clamp((zRoofF - z) / span, 0, 1) + 0.012 * Math.sin(Math.PI * clamp((zRoofF - z) / span, 0, 1));
  const roof = (z) => {
    if (z >= zRoofF) return base(z) + (roofMid(zRoofF) - base(z)) * glassCurve(clamp((F.zW - z) / d.ws, 0, 1));
    if (z <= zRoofB) return base(z) + (roofMid(zRoofB) - base(z)) * glassCurve(clamp((z - F.zR) / Math.max(0.05, d.rear), 0, 1));
    return roofMid(z);
  };
  const wb = (z) => F.hw(z) - 0.088; // halbe Breite am Fensterfuß (Absatz auf der Schulter)
  const wt = (z) => wb(z) - d.tumble; // halbe Breite am Dach
  return { zRoofF, zRoofB, zB, zC, base, roof, wb, wt };
}
function cabinHalf(d, C, z, part) {
  const [nS, nC, nT] = part;
  const yb = C.base(z), yr = C.roof(z), h = Math.max(0, yr - yb);
  const rc = Math.min(d.roofH > 1.8 ? 0.08 : 0.13, h * 0.55);
  const xb = C.wb(z), xt = C.wt(z);
  const pts = [];
  // Seite: erste Stufe = Fensterdichtung (2,5 cm), dann gleichmäßig bis zum Eckbogen
  const ys = yr - rc;
  const sideY = [yb, Math.min(ys, yb + 0.025)];
  for (let k = 1; k < nS; k++) sideY.push(sideY[1] + (ys - sideY[1]) * (k / (nS - 1)));
  const sx = (y) => {
    const t = h > 1e-4 ? clamp((y - yb) / h, 0, 1) : 0;
    return xb + (xt + rc * 0.25 - xb) * t + 0.012 * Math.sin(Math.PI * t);
  };
  for (const y of sideY) pts.push([sx(y), y]);
  // Eckbogen zum Dach
  const x1 = sx(ys), cx = x1 - rc;
  for (let k = 1; k <= nC; k++) {
    const a = (Math.PI / 2) * (k / nC);
    pts.push([cx + rc * Math.cos(a), ys + rc * Math.sin(a)]);
  }
  // Dach / Scheibe quer gewölbt
  for (let k = 1; k <= nT; k++) {
    const x = cx * (1 - k / nT);
    pts.push([x, yr + 0.028 * (1 - (x / Math.max(0.1, cx)) ** 2) * Math.min(1, h / 0.2)]);
  }
  return pts;
}
function buildCabin(d, F, Q, bins, opts) {
  const C = cabinGeom(d, F);
  const [nWs, nRoof, nRear] = Q.gh;
  const zs = new Set([...spread(F.zR, C.zRoofB, nRear, 0.6), ...spread(C.zRoofB, C.zRoofF, nRoof, 1), ...spread(C.zRoofF, F.zW, nWs, 1)]);
  // Säulenkanten exakt als Querschnitte, damit die Fenstergrenzen gerade sind
  for (const z of [C.zB - 0.055, C.zB + 0.055, C.zC, F.zW - 0.035, F.zR + 0.03]) zs.add(z);
  const Z = [...zs].sort((a, b) => a - b).filter((z, i, a) => i === 0 || z - a[i - 1] > 0.004);
  const ringOpen = (half) => {
    const r = half.map(([x, y]) => [x, y]);
    for (let k = half.length - 2; k >= 0; k--) r.push([-half[k][0], half[k][1]]);
    return r;
  };
  const P = Z.map((z) => ringOpen(cabinHalf(d, C, z, Q.ghPart)).map(([x, y]) => [x, y, z]));
  const J = P[0].length;
  const M = Q.ghPart.reduce((a, b) => a + b, 0) + 1;
  const N = gridNormals(P, false, (i, j) => [P[i][j][0], P[i][j][1] - d.belt, (P[i][j][2] - (C.zRoofF + C.zRoofB) / 2) * 0.6]);
  const nS = Q.ghPart[0], nC = Q.ghPart[1];
  const jr = (j) => (j < M ? j : J - 1 - j);
  const twoDoor = d.doors === 2;
  emitGrid(P, N, false, (i, j) => {
    const r = Math.min(jr(j), jr(j + 1));
    const z = (P[i][j][2] + P[i + 1][j][2]) / 2;
    const side = r < nS;
    const corner = !side && r < nS + nC;
    if (side) {
      if (r === 0) return d.chrome ? "metal" : "trim"; // Fensterdichtung / Chromleiste
      if (z > F.zW - 0.035) return "trim";
      if (!twoDoor && z > C.zB - 0.055 && z < C.zB + 0.055) return "trim"; // B-Säule
      if (z < C.zC) return d.hatch && !d.solidC ? (z < F.zR + 0.03 ? "trim" : "glass") : "paint"; // C-Säule
      return "glass";
    }
    if (corner) return r === nS ? "trim" : opts.blackRoof ? "trim" : "paint";
    // Oberseite: Frontscheibe, Dach, Heckscheibe (mit Rahmen am Rand)
    if (z > C.zRoofF + 0.01) return z > F.zW - 0.035 ? "trim" : "glass";
    if (z < C.zRoofB - 0.01) return z < F.zR + 0.03 ? "trim" : "glass";
    return opts.blackRoof ? "trim" : "paint";
  }, bins);
  // Cockpit: Innenseite der Kabine (Dachhimmel und Säulenverkleidung), 2 cm nach innen versetzt,
  // nur wo außen keine Scheibe ist – von innen bleiben die Fenster frei
  if (opts.inner) {
    const Pi = P.map((row, i) => row.map((p, j) => {
      const n = N[i][j], l = Math.hypot(n[0], n[1], n[2]) || 1;
      return [p[0] - (n[0] / l) * 0.022, p[1] - (n[1] / l) * 0.022, p[2] - (n[2] / l) * 0.022];
    }));
    const Ni = N.map((row) => row.map((n) => [-n[0], -n[1], -n[2]]));
    emitGrid(Pi, Ni, false, (i, j) => {
      const r = Math.min(jr(j), jr(j + 1));
      const z = (P[i][j][2] + P[i + 1][j][2]) / 2;
      if (r === 0) return null;
      const side = r < nS;
      if (side) {
        if (z > F.zW - 0.035) return "pillar";
        if (!twoDoor && z > C.zB - 0.055 && z < C.zB + 0.055) return "pillar";
        if (z < C.zC) return d.hatch && z >= F.zR + 0.03 ? null : "pillar";
        return null;
      }
      if (z > C.zRoofF + 0.01) return z > F.zW - 0.035 ? "pillar" : null;
      if (z < C.zRoofB - 0.01) return z < F.zR + 0.03 ? "pillar" : null;
      return "liner";
    }, bins);
  }
  return C;
}

// ---------------------------------------------------------------------
// Flächen auf dem Blech: Scheinwerfer, Rückleuchten, Fugen
// ---------------------------------------------------------------------
// Punkt auf der Außenhaut (rechte Seite) bei z und Höhe y (Flanke oder Schulter)
function skinX(F, z, y) {
  const tp = F.top(z), rs = F.shoulder(z), y1 = tp - rs;
  if (y <= y1) return F.flankX(z, y);
  const x1 = F.flankX(z, y1), cx = x1 - rs;
  const dy = Math.min(rs, y - y1);
  return cx + Math.sqrt(Math.max(0, rs * rs - dy * dy));
}
// Fläche über (u: z0→z1, v: y0(z)→y1(z)) auf beiden Seiten; off = Abstand nach außen
// z-Werte so verteilen, dass sie in der Draufsicht gleich weit auseinander liegen (Ecken!)
function arcZ(F, z0, z1, n, yAt) {
  const K = 160, zs = [], acc = [0];
  for (let k = 0; k <= K; k++) zs.push(z0 + (z1 - z0) * (k / K));
  for (let k = 1; k <= K; k++) {
    const za = zs[k - 1], zb = zs[k];
    acc.push(acc[k - 1] + Math.hypot(skinX(F, zb, yAt(zb)) - skinX(F, za, yAt(za)), zb - za));
  }
  const out = [];
  for (let a = 0; a <= n; a++) {
    const target = (acc[K] * a) / n;
    let k = 1;
    while (k < K && acc[k] < target) k++;
    const t = (target - acc[k - 1]) / Math.max(1e-9, acc[k] - acc[k - 1]);
    out.push(zs[k - 1] + (zs[k] - zs[k - 1]) * t);
  }
  return out;
}
function skinPatch(F, bin, z0, z1, y0, y1, nu, nv, off, catFn = null, bins = null) {
  const zl = arcZ(F, z0, z1, nu, (z) => (y0(z) + y1(z)) / 2);
  for (const sx of [1, -1]) {
    const P = [];
    for (let a = 0; a <= nu; a++) {
      const z = zl[a];
      const row = [];
      for (let b = 0; b <= nv; b++) {
        const y = y0(z) + (y1(z) - y0(z)) * (b / nv);
        row.push([skinX(F, z, y) * sx, y, z]);
      }
      P.push(row);
    }
    const N = gridNormals(P, false, (i, j) => [P[i][j][0], 0.2, P[i][j][2] * 0.3]);
    const Po = P.map((row, i) => row.map((p, j) => [p[0] + N[i][j][0] * off, p[1] + N[i][j][1] * off, p[2] + N[i][j][2] * off]));
    if (catFn) emitGrid(Po, N, false, catFn, bins);
    else emitGrid(Po, N, false, () => "x", { x: bin });
  }
}
function facePatch(F, bins, dir, x0, x1, y0, y1, nu, nv, cat) {
  const xe = F.hw(dir * F.L2), zc = dir * F.L2;
  for (const sx of [1, -1]) {
    const P = [];
    for (let a = 0; a <= nu; a++) {
      const x = x0 + (x1 - x0) * (a / nu);
      const row = [];
      for (let b = 0; b <= nv; b++) {
        const y = y0 + (y1 - y0) * (b / nv);
        row.push([x * sx, y, zc + dir * (0.006 + 0.025 * (1 - (x / xe) ** 2))]);
      }
      P.push(row);
    }
    const N = P.map((row) => row.map(() => [0, 0, dir]));
    emitGrid(P, N, false, cat, bins);
  }
}
// senkrechte Fuge auf der Flanke (Türspalt)
function seam(F, bin, z, y0, y1, w = 0.006) {
  for (const sx of [1, -1]) {
    const P = [];
    for (const dz of [-w / 2, w / 2]) {
      const row = [];
      for (let k = 0; k <= 6; k++) {
        const y = y0 + (y1 - y0) * (k / 6);
        row.push([(skinX(F, z + dz, y) + 0.0016) * sx, y, z + dz]);
      }
      P.push(row);
    }
    const N = P.map((row) => row.map((p) => norm([p[0], 0, 0])));
    emitGrid(P, N, false, () => "x", { x: bin });
  }
}
// Fuge längs auf der Oberseite (Haube/Kofferraum)
function topSeam(F, bin, x, z0, z1, w = 0.006) {
  for (const sx of [1, -1]) {
    const P = [];
    for (const dx of [-w / 2, w / 2]) {
      const row = [];
      for (let k = 0; k <= 8; k++) {
        const z = z0 + (z1 - z0) * (k / 8);
        const xx = (x + dx) * sx;
        row.push([xx, topY(F, z, xx) + 0.0016, z]);
      }
      P.push(row);
    }
    const N = P.map((row) => row.map(() => [0, 1, 0]));
    emitGrid(P, N, false, () => "x", { x: bin });
  }
}

// ---------------------------------------------------------------------
// Räder
// ---------------------------------------------------------------------
function tire(r, w, seg) {
  const ri = r * 0.7;
  const pts = [[ri, -w / 2 + 0.01], [r * 0.8, -w / 2], [r * 0.9, -w * 0.5], [r * 0.965, -w * 0.45], [r, -w * 0.34], [r, w * 0.34], [r * 0.965, w * 0.45], [r * 0.9, w * 0.5], [r * 0.8, w / 2], [ri, w / 2 - 0.01]].map(([a, b]) => new Vector2(a, b));
  const g = new LatheGeometry(pts, seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr > r * 0.985) {
      const a = Math.atan2(z, x);
      const block = Math.floor(((a + Math.PI) / (Math.PI * 2)) * seg) % 2 === 0;
      const k = (block ? 1.008 : 0.994) * (Math.abs(y) < w * 0.06 ? 0.992 : 1);
      p.setXYZ(i, x * k, y, z * k);
    }
  }
  g.computeVertexNormals();
  g.deleteAttribute("uv");
  g.rotateZ(-Math.PI / 2); // Achse entlang x, Lathe-y → +x (außen)
  return g;
}
// Felgenstern als Fläche mit Speichen-Fenstern, nach innen gewölbt (Nabe tiefer)
function rimFace(R, spokes, holePts, seg) {
  const s = new Shape();
  s.absarc(0, 0, R, 0, Math.PI * 2, false);
  const rin = R * 0.32, rout = R * 0.84;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i / spokes) * Math.PI * 2, a1 = ((i + 1) / spokes) * Math.PI * 2;
    const hwIn = 0.032 / (rin * 1.3), hwOut = 0.024 / rout; // halbe Speichenbreite als Winkel
    const pts = [];
    for (let k = 0; k <= holePts; k++) {
      const a = a0 + hwOut + (a1 - a0 - 2 * hwOut) * (k / holePts);
      pts.push(new Vector2(Math.cos(a) * rout, Math.sin(a) * rout));
    }
    // innen ein Bogen (klassische Speichenfelge)
    const ri = rin * 1.3;
    for (let k = holePts; k >= 0; k--) {
      const a = a0 + hwIn + (a1 - a0 - 2 * hwIn) * (k / holePts);
      pts.push(new Vector2(Math.cos(a) * ri, Math.sin(a) * ri));
    }
    s.holes.push(new Path(pts.reverse()));
  }
  const g = new ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 1, curveSegments: Math.max(8, seg) });
  g.deleteAttribute("uv");
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, y) / R;
    p.setZ(i, z - 0.045 * (1 - r) * (1 - r));
  }
  g.computeVertexNormals();
  g.rotateY(Math.PI / 2); // Fläche schaut nach +x
  return g;
}
// alle Radteile um den Radmittelpunkt; Außenseite bei +x
function wheelParts(d, Q) {
  const r = d.wheel, w = r * 0.66, R = r * 0.66, seg = Q.wseg;
  const dark = [tire(r, w, seg)];
  const metalP = [], trimP = [];
  if (Q.spokes) {
    const face = rimFace(R, Q.spokes, Q.holePts, seg);
    face.translate(w * 0.36, 0, 0);
    metalP.push(face);
    const lip = new CylinderGeometry(R * 1.01, R * 1.01, 0.02, seg, 1, true);
    lip.rotateZ(Math.PI / 2);
    lip.translate(w * 0.4, 0, 0);
    metalP.push(lip);
    const barrel = new CylinderGeometry(R * 0.97, R * 0.97, w * 0.8, seg, 1, true);
    barrel.rotateZ(Math.PI / 2);
    trimP.push(barrel);
    const disc = new CylinderGeometry(R * 0.78, R * 0.78, 0.026, seg);
    disc.rotateZ(Math.PI / 2);
    disc.translate(w * 0.08, 0, 0);
    trimP.push(disc);
    const cap = new CylinderGeometry(R * 0.15, R * 0.17, 0.03, 16);
    cap.rotateZ(Math.PI / 2);
    cap.translate(w * 0.36 + 0.004, 0, 0);
    metalP.push(cap);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const nut = new CylinderGeometry(0.011, 0.011, 0.02, 6);
      nut.rotateZ(Math.PI / 2);
      nut.translate(w * 0.36 - 0.004, Math.cos(a) * R * 0.24, Math.sin(a) * R * 0.24);
      metalP.push(nut);
    }
  } else {
    const hub = new CylinderGeometry(R * 0.9, R * 0.9, w * 0.9, seg);
    hub.rotateZ(Math.PI / 2);
    metalP.push(hub);
  }
  // Bremssattel hinten oben (bleibt beim Drehen stehen)
  const caliper = Q.spokes ? new BoxGeometry(0.05, R * 0.42, 0.1) : null;
  if (caliper) {
    caliper.translate(w * 0.17, R * 0.52, 0);
    caliper.rotateX(0.7);
  }
  return { r, w, dark: merge(dark), metal: merge(metalP), trim: merge(trimP), caliper };
}

// ---------------------------------------------------------------------
// Zusammensetzen
// ---------------------------------------------------------------------
const ni = (g) => (g.index ? g.toNonIndexed() : g);
function merge(list, keepUv = false) {
  const parts = list.filter(Boolean).map((g) => {
    const c = ni(g);
    for (const k of Object.keys(c.attributes)) if (!["position", "normal", ...(keepUv ? ["uv"] : [])].includes(k)) c.deleteAttribute(k);
    return c;
  });
  return parts.length ? mergeGeometries(parts) : null;
}
// Dreiecke umdrehen (Innenseite sichtbar machen)
function flip(g) {
  const c = ni(g);
  const p = c.attributes.position.array, n = c.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9)
    for (let k = 0; k < 3; k++) {
      const t = p[i + 3 + k];
      p[i + 3 + k] = p[i + 6 + k];
      p[i + 6 + k] = t;
      const u = n[i + 3 + k];
      n[i + 3 + k] = n[i + 6 + k];
      n[i + 6 + k] = u;
    }
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  return c;
}
const at = (g, x, y, z) => {
  g.translate(x, y, z);
  return g;
};

const cache = {};
// lod: "hi" | "mid" | "lo"; opts.open: Kabine oben offen (Cockpit), opts.loose: Räder nicht einbacken
export function carParts(style = "sedan", lod = "hi", opts = {}) {
  const key = style + ":" + lod + (opts.open ? ":open" : "") + (opts.loose ? ":loose" : "");
  if (cache[key]) return cache[key];
  const d = carDims(style);
  const Q = LODS[lod] || LODS.hi;
  const F = profile(d);
  const { L2, HW } = F;
  const bins = { paint: new Bin(), dark: new Bin(), trim: new Bin(), glass: new Bin(), metal: new Bin(), heads: new Bin(), tails: new Bin(), housing: new Bin(), liner: new Bin(), pillar: new Bin() };
  const blackRoof = style === "sport" || !!d.glassRoof;
  buildLower(d, F, Q, bins, opts);
  const C = buildCabin(d, F, Q, bins, { blackRoof, inner: !!opts.open });
  const extra = { paint: [], dark: [], trim: [], metal: [], glass: [], heads: [], tails: [], housing: [] };
  let wipers = null;

  // Scheinwerfer: Fläche auf der vorderen Ecke, läuft um die Ecke bis auf die Front
  const hlLen = Math.min(0.42, F.fr * 0.6);
  const zh0 = L2 - hlLen, zh1 = L2 - 0.012;
  const hTop = (z) => F.top(z) - 0.03 - 0.02 * F.tip(z);
  const hk = d.ev ? 0.55 : 1; // Elektroauto: schmale Leuchtenschlitze
  const hBot = (z) => hTop(z) - hk * (0.06 + 0.06 * Math.pow(clamp((z - zh0) / hlLen, 0, 1), 0.7));
  const nu = Q.details ? 9 : 3, nv = Q.details ? 4 : 1;
  const hous = d.ev ? "trim" : "housing"; // Elektroauto: schwarz hinterlegte LED-Schlitze statt Chromreflektor
  skinPatch(F, null, zh0, zh1, hBot, hTop, nu, nv, 0.004, (i, j) => (j === nv - 1 && Q.details ? "heads" : hous), bins);
  {
    const zf = L2 - 0.012, yt = hTop(zf), yb = hBot(zf), h = yt - yb;
    const xe = F.hw(zf), x0 = F.hw(L2) * 0.42;
    facePatch(F, bins, 1, x0, xe, yb, yt, Q.details ? 4 : 1, Q.details ? 4 : 1, (i, j) => (j === (Q.details ? 3 : 9) ? "heads" : hous));
    if (Q.details)
      for (const sx of [1, -1]) {
        const lx = x0 + (xe - x0) * 0.55, ly = (yt + yb) / 2 - 0.01, lz = L2 + 0.006 + 0.025 * (1 - (lx / F.hw(L2)) ** 2) + 0.004;
        const rl = Math.min(0.034, h * 0.3);
        extra.trim.push(at(new CircleGeometry(rl + 0.01, 18), sx * lx, ly, lz));
        extra.heads.push(at(new CircleGeometry(rl, 18), sx * lx, ly, lz + 0.001));
      }
  }
  // Rückleuchten: um die hinteren Ecken, dazu ein Leuchtband über das Heck
  const tlLen = Math.min(0.36, F.rr * 0.7);
  const tTop = (z) => F.top(z) - 0.035 - 0.03 * F.tip(z);
  const tBot = (z) => tTop(z) - 0.12;
  skinPatch(F, bins.tails, -L2 + 0.012, -L2 + tlLen, tBot, tTop, Q.details ? 7 : 2, Q.details ? 2 : 1, 0.004);
  const zEndR = -L2 - 0.025, zEndF = L2 + 0.025;
  {
    const zt = -L2 + 0.012, yt = tTop(zt), yb = tBot(zt);
    const xe = F.hw(zt), x0 = F.hw(-L2) * 0.5;
    facePatch(F, bins, -1, x0, xe, yb, yt, Q.details ? 3 : 1, 1, () => "tails");
    if (Q.details && style !== "van") extra.tails.push(at(new BoxGeometry(d.ev ? xe * 2 - 0.04 : x0 * 2, d.ev ? 0.034 : 0.026, 0.012), 0, yt - 0.03, -L2 - 0.031));
  }
  // Front: Kühlergrill, Lufteinlass, Kennzeichen; Heck: Diffusor, Kennzeichen, Endrohre
  const fh = F.top(L2) - F.bottom(L2);
  const yF = F.bottom(L2);
  const gw = d.chrome ? 0.56 : style === "suv" ? 0.7 : style === "sport" ? 0.5 : 0.62;
  const gh = d.chrome ? 0.42 * fh : 0.24 * fh;
  const gy = yF + fh * (d.chrome ? 0.55 : 0.58);
  const rrect = (w, h, r) => {
    const s = new Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  };
  const slab = (w, h, r, depth, bevel = 0.006) => {
    const g = new ExtrudeGeometry(rrect(w, h, r), { depth, bevelEnabled: Q.details, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
    g.deleteAttribute("uv");
    return g;
  };
  const gW = F.hw(L2) * 2 * gw;
  if (!d.ev) extra.trim.push(at(slab(gW, gh, Math.min(0.05, gh * 0.3), 0.02), 0, gy, zEndF - 0.012));
  if (Q.details && d.ev) {
    // Elektroauto: glatte Front, nur ein schmaler Lufteinlass unten und der Sensor in der Mitte
    extra.trim.push(at(slab(F.hw(L2) * 2 * 0.62, fh * 0.11, 0.025, 0.02), 0, yF + fh * 0.16, zEndF - 0.022));
    extra.dark.push(at(slab(0.09, 0.05, 0.012, 0.01, 0.002), 0, yF + fh * 0.36, zEndF - 0.003));
  } else if (Q.details) {
    // Lamellen und Rahmen
    const nSl = d.chrome ? 7 : 4;
    for (let k = 0; k < nSl; k++) extra[d.chrome ? "metal" : "dark"].push(at(new BoxGeometry(gW * 0.92, 0.012, 0.012), 0, gy - gh * 0.4 + (gh * 0.8 * k) / (nSl - 1), zEndF + 0.016));
    if (d.chrome) for (let k = 0; k < 9; k++) extra.metal.push(at(new BoxGeometry(0.012, gh * 0.9, 0.012), -gW * 0.42 + (gW * 0.84 * k) / 8, gy, zEndF + 0.018));
    const fr = slab(gW + 0.03, gh + 0.03, Math.min(0.06, gh * 0.32), 0.008, 0.004);
    extra[d.chrome ? "metal" : "trim"].push(at(fr, 0, gy, zEndF - 0.004));
    // unterer Lufteinlass
    extra.trim.push(at(slab(F.hw(L2) * 2 * 0.78, fh * 0.16, 0.03, 0.02), 0, yF + fh * 0.17, zEndF - 0.022));
  }
  const plateY = yF + fh * (d.chrome ? 0.18 : 0.33);
  const plates = [];
  {
    const pf = new PlaneGeometry(0.52, 0.115);
    plates.push(at(pf, 0, plateY, zEndF + 0.022));
    const pr = new PlaneGeometry(0.52, 0.115);
    pr.rotateY(Math.PI);
    const yRear = F.bottom(-L2) + (F.top(-L2) - F.bottom(-L2)) * 0.4;
    plates.push(at(pr, 0, yRear, zEndR - 0.022));
    if (Q.details) extra.trim.push(at(slab(0.58, 0.15, 0.015, 0.008, 0.002), 0, yRear, zEndR - 0.004 - 0.01));
  }
  // Markenzeichen (eigenes, erfundenes Logo: Ring mit „N“) vorn und hinten
  if (Q.details && style !== "police") {
    const badge = (r) => {
      const ring = new TorusGeometry(r, r * 0.13, 6, 28);
      const t = r * 0.16, hh = r * 1.05;
      const l = new BoxGeometry(t, hh, t);
      l.translate(-r * 0.36, 0, 0);
      const rr = new BoxGeometry(t, hh, t);
      rr.translate(r * 0.36, 0, 0);
      const dg = new BoxGeometry(t, hh * 1.18, t);
      dg.rotateZ(Math.atan2(r * 0.72, hh));
      const g = merge([ring, l, rr, dg]);
      return g;
    };
    const yFront = d.ev ? yF + fh * 0.6 : gy;
    const zFront = d.ev ? L2 + 0.032 : zEndF + 0.026;
    extra.metal.push(at(badge(d.chrome ? 0.05 : 0.038), 0, yFront, zFront));
    extra.dark.push(at(new CircleGeometry(d.chrome ? 0.046 : 0.035, 20), 0, yFront, zFront - 0.003));
    const yRearB = F.bottom(-L2) + (F.top(-L2) - F.bottom(-L2)) * 0.4 + 0.15;
    const rb = badge(0.034);
    rb.rotateY(Math.PI);
    extra.metal.push(at(rb, 0, yRearB, zEndR - 0.012));
  }
  if (Q.details) {
    const yB = F.bottom(-L2);
    extra.trim.push(at(slab(F.hw(-L2) * 2 * 0.8, 0.055, 0.02, 0.02), 0, yB + 0.04, zEndR - 0.01));
    for (const sx of d.ev ? [] : style === "sport" || d.chrome ? [-1, 1] : [-1]) {
      const ex = new CylinderGeometry(0.035, 0.035, 0.16, 12, 1, true);
      ex.rotateX(Math.PI / 2);
      extra.metal.push(at(ex, sx * F.hw(-L2) * 0.55, yB + 0.035, -L2 + 0.02));
    }
  }

  // Türfugen, Haube, Kofferraum, Türgriffe, Spiegel, Scheibenwischer, Antenne
  if (Q.details) {
    const zF = F.fA + F.ra + 0.05, zRd = F.rA + F.ra + 0.04;
    const yS0 = F.sill + 0.05;
    const doorTop = (z) => F.top(z) - 0.012;
    const seamZ = d.doors === 2 ? [zF, C.zB + 0.25] : [zF, C.zB, zRd];
    for (const z of seamZ) seam(F, bins.dark, z, yS0, doorTop(z));
    // Haubenfugen längs auf den Kotflügeln und quer vor der Frontscheibe
    const hx = F.hw(F.zW) - 0.16;
    topSeam(F, bins.dark, hx, F.zW + 0.06, L2 - 0.1);
    if (!d.hatch) topSeam(F, bins.dark, F.hw(F.zR) - 0.16, -L2 + 0.12, F.zR - 0.05);
    // Türgriffe (flach, knapp unter der Fensterlinie)
    const handleZ = d.doors === 2 ? [C.zB + 0.05] : [C.zB + 0.12, zRd + 0.12];
    for (const z of handleZ)
      for (const sx of [1, -1]) {
        const y = d.belt - 0.11;
        const h = new BoxGeometry(d.ev ? 0.005 : 0.012, d.ev ? 0.018 : 0.022, 0.15);
        extra[d.chrome ? "metal" : d.ev ? "trim" : "paint"].push(at(h, sx * (skinX(F, z, y) + (d.ev ? 0.0012 : 0.004)), y, z));
        if (d.ev) continue; // bündige Griffe: keine Griffmulde
        const rec = new BoxGeometry(0.004, 0.034, 0.17);
        extra.dark.push(at(rec, sx * (skinX(F, z, y) + 0.0012), y, z));
      }
    // Außenspiegel: Gehäuse in Wagenfarbe auf einem Fuß, Spiegelglas nach hinten
    const zm = F.zW - 0.16, ym = F.top(zm) + 0.11;
    for (const sx of [1, -1]) {
      const xm = C.wb(zm) + 0.15;
      const prof = [[0, 0.1], [0.045, 0.092], [0.075, 0.07], [0.092, 0.035], [0.096, 0.0]].map(([a, b]) => new Vector2(a, b));
      const hs = new LatheGeometry(prof, 14);
      hs.deleteAttribute("uv");
      hs.rotateX(Math.PI / 2);
      hs.scale(0.62, 0.68, 1);
      extra.paint.push(at(hs, sx * xm, ym, zm - 0.07));
      const foot = new BoxGeometry(0.12, 0.035, 0.07);
      extra.trim.push(at(foot, sx * (xm - 0.08), ym - 0.05, zm - 0.03));
      const mg = new CircleGeometry(0.09, 14);
      mg.scale(0.62, 0.68, 1);
      mg.rotateY(Math.PI);
      extra.metal.push(at(mg, sx * xm, ym, zm - 0.072));
      // Blinker im Spiegel
      const bl = new BoxGeometry(0.07, 0.012, 0.02);
      extra.heads.push(at(bl, sx * (xm + 0.02), ym - 0.035, zm - 0.06));
    }
    // Scheibenwischer (beim eigenen Auto einzeln, damit sie wischen können)
    if (!opts.open)
      for (const sx of [-0.3, 0.28]) {
        const wi = new BoxGeometry(0.62, 0.012, 0.018);
        wi.rotateY(0.12);
        wi.rotateX(-0.45);
        extra.trim.push(at(wi, sx, F.top(F.zW - 0.04) + 0.03, F.zW - 0.06));
      }
    else {
      const blade = new BoxGeometry(0.6, 0.014, 0.02);
      blade.translate(0.31, 0.006, 0);
      const arm = new BoxGeometry(0.5, 0.01, 0.008);
      arm.translate(0.26, 0.016, -0.008);
      const hub = new CylinderGeometry(0.018, 0.018, 0.03, 10);
      wipers = {
        geo: merge([blade, arm, hub]),
        tilt: Math.atan2(C.roof(C.zRoofF) - C.base(F.zW), d.ws),
        pivots: [-0.3, 0.28].map((cx) => [cx - 0.31, F.top(F.zW - 0.04) + 0.025, F.zW - 0.07]),
      };
    }
    // Haifischflossen-Antenne
    {
      const s = new Shape();
      s.moveTo(0, 0);
      s.lineTo(0.17, 0);
      s.quadraticCurveTo(0.05, 0.02, 0.0, 0.065);
      s.lineTo(0, 0);
      const fin = new ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: 6 });
      fin.deleteAttribute("uv");
      fin.translate(0, 0, -0.02);
      fin.rotateY(-Math.PI / 2);
      extra.trim.push(at(fin, 0, C.roof(C.zRoofB + 0.12) + 0.015, C.zRoofB + 0.2));
    }
    // Dachreling
    if (d.rails)
      for (const sx of [1, -1]) {
        const len = C.zRoofF - C.zRoofB + 0.15;
        const rail = new BoxGeometry(0.03, 0.025, len);
        extra.metal.push(at(rail, sx * (C.wt((C.zRoofF + C.zRoofB) / 2) - 0.12), d.roofH + 0.05, (C.zRoofF + C.zRoofB) / 2));
        for (const zz of [C.zRoofF - 0.02, C.zRoofB + 0.05]) extra.trim.push(at(new BoxGeometry(0.035, 0.05, 0.05), sx * (C.wt(zz) - 0.12), d.roofH + 0.025, zz));
      }
    // Heckspoiler (Sportwagen)
    if (d.spoiler) {
      const sp = slab(F.hw(-L2 + 0.2) * 2 * 0.86, 0.035, 0.012, 0.12, 0.004);
      sp.rotateX(0.1);
      extra.trim.push(at(sp, 0, F.top(-L2 + 0.15) + 0.012, -L2 + 0.05));
    }
    // Radlauf-Verbreiterung (SUV)
    if (d.clad)
      for (const wz of [F.fA, F.rA])
        for (const sx of [1, -1]) {
          const P = [];
          for (const rr of [F.ra, F.ra + 0.05]) {
            const row = [];
            for (let k = 0; k <= 12; k++) {
              const a = Math.PI * (k / 12);
              const z = wz + Math.cos(a) * rr, y = d.wheel + Math.sin(a) * rr;
              row.push([(F.flankX(z, Math.max(y, F.sill + 0.04)) + 0.012) * sx, y, z]);
            }
            P.push(row);
          }
          const N = P.map((row) => row.map((p) => norm([p[0], 0, 0])));
          emitGrid(P, N, false, () => "dark", bins);
        }
  }
  // Radhäuser innen (dunkel), damit man nicht durch den Radlauf in den Wagen schaut
  for (const wz of [F.fA, F.rA])
    for (const sx of [1, -1]) {
      const xin = F.HW - 0.36;
      const liner = new CylinderGeometry(F.ra, F.ra, F.HW - xin - 0.02, Q.details ? 16 : 8, 1, true, 0, Math.PI);
      liner.rotateZ(Math.PI / 2);
      extra.dark.push(at(flip(liner), sx * (xin + (F.HW - xin) / 2 - 0.01), d.wheel, wz));
      const wall = new CircleGeometry(F.ra, Q.details ? 16 : 8, 0, Math.PI);
      wall.rotateY(Math.PI / 2 * sx);
      extra.dark.push(at(wall, sx * xin, d.wheel, wz));
    }
  // Unterboden
  extra.dark.push(at(new BoxGeometry(d.W - 0.34, 0.05, d.L - 0.55), 0, F.sill + 0.02, 0));
  // Innenraum (durch die Scheiben sichtbar) – beim Cockpit-Wagen baut cockpit.js einen echten
  if (!opts.open && Q.details) {
    const front = F.zW, cw = C.wb(0) - 0.06;
    extra.dark.push(at(new BoxGeometry(cw * 2 - 0.05, 0.2, 0.42), 0, d.belt + 0.0, front - 0.32));
    const seatZ = [C.zRoofF - 0.18];
    if (d.doors === 4 && C.zRoofB + 0.4 < seatZ[0] - 0.85) seatZ.push(seatZ[0] - 0.92);
    for (const sz of seatZ)
      for (const sx of [-0.4, 0.4]) {
        const hh = d.roofH - d.belt;
        const back2 = new BoxGeometry(0.48, 0.3 + hh * 0.5, 0.12);
        back2.rotateX(-0.2);
        extra.dark.push(at(back2, sx, d.belt + hh * 0.25 - 0.15, sz - 0.24));
        extra.dark.push(at(new BoxGeometry(0.26, 0.14, 0.11), sx, d.belt + hh * 0.62, sz - 0.3));
      }
    const sw = new CylinderGeometry(0.18, 0.18, 0.03, 14, 1, true);
    sw.rotateX(Math.PI / 2 - 0.42);
    extra.dark.push(at(sw, 0.4, d.belt + 0.2, front - 0.6));
    // Innenspiegel
    extra.trim.push(at(new BoxGeometry(0.24, 0.07, 0.03), 0, C.roof(C.zRoofF + 0.05) - 0.1, C.zRoofF + 0.02));
  }

  // Form-Feinschliff für alles außer den Rädern: Frontfläche oben nach hinten geneigt,
  // Front und Heck in der Draufsicht gebogen (Mitte vorn), wie bei echten Stoßfängern
  // Merkpunkte für Blinker, Rückfahrlicht und Scheinwerfer (rechte Seite)
  const marks = {};
  {
    const zI = L2 - hlLen * 0.55, yI = hBot(zI) - 0.02;
    marks.indF = [skinX(F, zI, yI) + 0.008, yI, zI];
    const zJ = -L2 + tlLen * 0.55, yJ = tBot(zJ) - 0.022;
    marks.indR = [skinX(F, zJ, yJ) + 0.008, yJ, zJ];
    if (Q.details) {
      const zm = F.zW - 0.16;
      marks.mirror = [C.wb(zm) + 0.17, F.top(zm) + 0.075, zm - 0.06];
    }
    marks.rev = [F.hw(-L2) * 0.42, tBot(-L2 + 0.012) - 0.045, -L2 - 0.035];
    marks.head = [F.hw(L2) * 0.62, (hTop(L2 - 0.012) + hBot(L2 - 0.012)) / 2, L2 + 0.03];
  }
  // Form-Feinschliff für alles außer den Rädern: Frontfläche oben nach hinten geneigt,
  // Front und Heck in der Draufsicht gebogen (Mitte vorn), wie bei echten Stoßfängern
  {
    const yLo = F.bottom(L2), yHi = F.top(L2) + 0.08, yLoR = F.bottom(-L2) + 0.1, yHiR = F.top(-L2) + 0.1;
    const rake = d.roofH > 1.8 ? 0.06 : 0.17, rakeR = d.hatch ? 0.04 : 0.09, bowF = 0.1, bowR = 0.07;
    const warpZ = (x, y, z) => {
      const u = clamp(Math.abs(x) / HW, 0, 1);
      const kf = smooth(L2 - 0.55, L2, z), kr = smooth(-L2 + 0.45, -L2, z);
      return z - kf * (rake * Math.pow(clamp((y - yLo) / (yHi - yLo), 0, 1), 1.6) + bowF * u * u) + kr * (bowR * u * u + rakeR * Math.pow(clamp((y - yLoR) / (yHiR - yLoR), 0, 1), 1.6));
    };
    const warp = (g) => {
      if (!g) return;
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, warpZ(p.getX(i), p.getY(i), p.getZ(i)));
    };
    for (const k of Object.keys(bins)) {
      const b = bins[k];
      for (let i = 0; i < b.p.length; i += 3) b.p[i + 2] = warpZ(b.p[i], b.p[i + 1], b.p[i + 2]);
    }
    for (const k of Object.keys(extra)) extra[k].forEach(warp);
    plates.forEach(warp);
    for (const k of Object.keys(marks)) marks[k][2] = warpZ(...marks[k]);
  }
  // Räder (eingebacken oder einzeln für das eigene Auto)
  const W = wheelParts(d, Q);
  const wheelPos = [[1, F.fA], [-1, F.fA], [1, F.rA], [-1, F.rA]];
  const track = HW - W.w / 2 - 0.035;
  if (!opts.loose)
    for (const [sx, wz] of wheelPos) {
      const place = (g) => {
        if (!g) return null;
        const c = g.clone();
        if (sx < 0) c.rotateY(Math.PI);
        return at(c, sx * track, d.wheel, wz);
      };
      extra.dark.push(place(W.dark));
      extra.metal.push(place(W.metal));
      extra.trim.push(place(W.trim));
      if (W.caliper) extra.trim.push(place(W.caliper));
    }

  // Lichtkegel auf der Straße und weicher Schatten unter dem Wagen
  const beam = new PlaneGeometry(2.6, 7);
  beam.rotateX(-Math.PI / 2);
  beam.translate(0, 0.07, L2 + 3.5);
  const shadow = new PlaneGeometry(d.W + 0.5, d.L + 0.5);
  shadow.rotateX(-Math.PI / 2);
  shadow.translate(0, 0.025, 0);

  const out = (k) => merge([bins[k].geo(), ...extra[k]]);
  const res = {
    dims: d,
    paint: out("paint"),
    glass: out("glass"),
    dark: out("dark"),
    trim: out("trim"),
    liner: bins.liner.geo(),
    pillar: bins.pillar.geo(),
    metal: out("metal"),
    heads: out("heads"),
    tails: out("tails"),
    housing: out("housing"),
    plates: merge(plates, true),
    beam,
    shadow,
    len: L2,
    wid: HW,
    wheels: opts.loose ? { parts: W, pos: wheelPos.map(([sx, wz]) => [sx * track, d.wheel, wz, sx]) } : null,
    marks,
    wipers,
    cabin: { zW: F.zW, zR: F.zR, zRoofF: C.zRoofF, zRoofB: C.zRoofB, zB: C.zB, base: C.base, roof: C.roof, wb: C.wb, top: F.top, hw: F.hw },
  };
  cache[key] = res;
  return res;
}
