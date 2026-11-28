// =====================================================================
//  3D-Stadt · Fahrzeugmodelle
//  Geschwungene Karosserie aus einem Seitenprofil mit Radläufen
//  (ExtrudeGeometry mit Fase), schmalere Fahrgastzelle aus getöntem Glas
//  mit Säulen und Dach, Innenraum (Sitze, Lenkrad, Armaturenbrett),
//  Kühlergrill, Scheinwerfer, Rücklichter, Spiegel, Türgriffe,
//  Kennzeichen, Reifen mit Profil und Speichenfelgen.
//  Ergebnis: Geometrien je Material (Lack, dunkel, Glas, Metall, Licht
//  vorn/hinten, Kennzeichen) – ideal für InstancedMesh im Verkehr.
//  Spieleentwickler: Niyatim
// =====================================================================
import { Shape, ExtrudeGeometry, BoxGeometry, CylinderGeometry, CapsuleGeometry, LatheGeometry, TorusGeometry, SphereGeometry, PlaneGeometry, Vector2 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Karosserieformen (Maße in Metern, Front bei +z)
const STYLES = {
  kompakt: { L: 3.95, W: 1.74, belt: 0.92, roofH: 1.42, hood: 0.85, trunk: 0.35, ws: 0.62, rear: 0.4, ground: 0.3, wheel: 0.33, wb: 2.45, hatch: true },
  sedan: { L: 4.55, W: 1.82, belt: 0.95, roofH: 1.43, hood: 1.15, trunk: 0.85, ws: 0.72, rear: 0.62, ground: 0.3, wheel: 0.35, wb: 2.75 },
  kombi: { L: 4.6, W: 1.8, belt: 0.95, roofH: 1.47, hood: 1.05, trunk: 0.2, ws: 0.7, rear: 0.12, ground: 0.31, wheel: 0.35, wb: 2.75, hatch: true },
  suv: { L: 4.7, W: 1.92, belt: 1.12, roofH: 1.74, hood: 1.05, trunk: 0.2, ws: 0.6, rear: 0.2, ground: 0.42, wheel: 0.4, wb: 2.85, hatch: true },
  sport: { L: 4.45, W: 1.9, belt: 0.82, roofH: 1.22, hood: 1.45, trunk: 0.6, ws: 0.95, rear: 0.75, ground: 0.24, wheel: 0.35, wb: 2.6 },
  staat: { L: 5.6, W: 1.95, belt: 1.0, roofH: 1.5, hood: 1.35, trunk: 1.0, ws: 0.72, rear: 0.62, ground: 0.32, wheel: 0.38, wb: 3.6 },
  police: { L: 4.6, W: 1.82, belt: 0.95, roofH: 1.44, hood: 1.1, trunk: 0.8, ws: 0.72, rear: 0.6, ground: 0.3, wheel: 0.35, wb: 2.75 },
  van: { L: 5.0, W: 1.98, belt: 1.12, roofH: 2.0, hood: 0.75, trunk: 0.1, ws: 0.55, rear: 0.05, ground: 0.36, wheel: 0.38, wb: 3.1, hatch: true },
};
export const CAR_STYLES = Object.keys(STYLES);
export const carDims = (style) => STYLES[style] || STYLES.sedan;

const ni = (g) => (g.index ? g.toNonIndexed() : g);
function merge(list) {
  const parts = list.filter(Boolean).map((g) => {
    const c = ni(g);
    for (const k of Object.keys(c.attributes)) if (!["position", "normal"].includes(k)) c.deleteAttribute(k);
    return c;
  });
  return parts.length ? mergeGeometries(parts) : null;
}
// Seitenprofil extrudieren (Profil in z/y, Breite entlang x), mit runder Fase
function extrudeSide(shape, width, bevel, segs) {
  const g = new ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: 10 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // Profil-x → Fahrzeug-z (vorn +z), Tiefe → Breite x
  return g;
}

// Unterbau: Motorhaube, Kotflügel, Türen, Heck – mit Radläufen
function lowerShape(d) {
  const L2 = d.L / 2, g = d.ground, b = d.belt, r = d.wheel + 0.06;
  const fx = d.wb / 2, rx = -d.wb / 2;
  const s = new Shape();
  s.moveTo(-L2 + 0.12, g);
  // hinterer Radlauf
  s.lineTo(rx - r, g);
  s.absarc(rx, g, r, Math.PI, 0, true);
  // Schweller bis vorderer Radlauf
  s.lineTo(fx - r, g);
  s.absarc(fx, g, r, Math.PI, 0, true);
  // Frontschürze und Nase
  s.lineTo(L2 - 0.1, g);
  s.quadraticCurveTo(L2 + 0.02, g + 0.05, L2, g + 0.25);
  s.quadraticCurveTo(L2 - 0.02, b - 0.08, L2 - 0.2, b - 0.04);
  // Motorhaube leicht gewölbt bis zur Frontscheibe
  s.quadraticCurveTo(L2 - d.hood * 0.5, b + 0.02, L2 - d.hood, b + 0.02);
  // Kabinenbereich (Brüstung)
  s.lineTo(-L2 + d.trunk, b + 0.02);
  // Kofferraumdeckel / Heck
  if (d.hatch) s.quadraticCurveTo(-L2 + 0.02, b + 0.02, -L2, b - 0.12);
  else s.quadraticCurveTo(-L2 + d.trunk * 0.3, b, -L2 + 0.02, b - 0.08);
  s.quadraticCurveTo(-L2 - 0.04, g + 0.2, -L2 + 0.12, g);
  return s;
}
// Fahrgastzelle (Glas): Frontscheibe, Dach, Heckscheibe
function cabinShape(d, inset = 0) {
  const L2 = d.L / 2, b = d.belt + 0.02;
  const front = L2 - d.hood - inset, back = -L2 + d.trunk + inset;
  const roofF = front - d.ws, roofB = back + d.rear;
  const s = new Shape();
  s.moveTo(back, b);
  s.lineTo(front, b);
  s.quadraticCurveTo(front - d.ws * 0.55, d.roofH - 0.06 - inset, roofF, d.roofH - inset);
  s.lineTo(roofB, d.roofH - inset);
  s.quadraticCurveTo(back + d.rear * 0.25, d.roofH - 0.08 - inset, back, b);
  return s;
}

// Dach als gewölbte Schale mit runden Kanten (folgt Frontscheibe und Heckscheibe)
function roofShape(d) {
  const L2 = d.L / 2;
  const front = L2 - d.hood, back = -L2 + d.trunk;
  const roofF = front - d.ws, roofB = back + d.rear;
  const y0 = d.roofH - 0.075, y1 = d.roofH + 0.025;
  const s = new Shape();
  s.moveTo(roofB - d.rear * 0.1, y0);
  s.lineTo(roofF + d.ws * 0.1, y0);
  s.quadraticCurveTo(roofF + d.ws * 0.04, y1, roofF - 0.08, y1);
  s.lineTo(roofB + 0.08, y1);
  s.quadraticCurveTo(roofB - d.rear * 0.04, y1, roofB - d.rear * 0.1, y0);
  return s;
}
// runde Säule (abgeflachte Kapsel) entlang y
function pillar(len, rx, rz) {
  const g = new CapsuleGeometry(0.04, Math.max(0.05, len - 0.08), 2, 8);
  g.scale(rx / 0.04, 1, rz / 0.04);
  return g;
}

// Reifen mit Profilblöcken (Achse entlang x)
function tire(r, w, seg) {
  const pts = [[r * 0.66, -w / 2], [r * 0.9, -w / 2], [r * 0.98, -w * 0.44], [r, -w * 0.3], [r, w * 0.3], [r * 0.98, w * 0.44], [r * 0.9, w / 2], [r * 0.66, w / 2]].map(([a, b]) => new Vector2(a, b));
  const g = new LatheGeometry(pts, seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr > r * 0.97) {
      const a = Math.atan2(z, x);
      const block = Math.floor(((a + Math.PI) / (Math.PI * 2)) * seg) % 2 === 0;
      const k = (block ? 1.012 : 0.992) * (Math.abs(y) < w * 0.05 ? 0.99 : 1);
      p.setXYZ(i, x * k, y, z * k);
    }
  }
  g.computeVertexNormals();
  g.rotateZ(Math.PI / 2);
  return g;
}
// Felge: Ring, Nabe, fünf Speichen
function rim(r, w, spokes, seg) {
  const parts = [];
  const ring = new TorusGeometry(r * 0.66, r * 0.06, 6, seg);
  ring.rotateY(Math.PI / 2);
  parts.push(ring);
  const hub = new CylinderGeometry(r * 0.16, r * 0.18, w * 0.55, 12);
  hub.rotateZ(Math.PI / 2);
  parts.push(hub);
  for (let i = 0; i < spokes; i++) {
    const sp = new BoxGeometry(w * 0.18, r * 0.5, r * 0.11);
    sp.translate(0, r * 0.38, 0);
    sp.rotateX((i / spokes) * Math.PI * 2);
    parts.push(sp);
  }
  return merge(parts);
}

const cache = {};
// lod: "hi" | "mid" | "lo"
export function carParts(style = "sedan", lod = "hi") {
  const key = style + ":" + lod;
  if (cache[key]) return cache[key];
  const d = carDims(style);
  const L2 = d.L / 2, W2 = d.W / 2;
  const segs = lod === "hi" ? 4 : lod === "mid" ? 2 : 0;
  const bevel = lod === "lo" ? 0 : 0.07;
  const wseg = lod === "hi" ? 28 : lod === "mid" ? 20 : 12;
  // Lack: Unterbau + Dach + Säulen + Spiegelkappen
  const lower = extrudeSide(lowerShape(d), d.W, bevel, segs);
  const cabW = d.W - 0.24;
  const glassG = extrudeSide(cabinShape(d, 0.02), cabW - 0.02, lod === "lo" ? 0 : 0.03, segs ? 2 : 0);
  // Dach als dünne Schale über dem Glas
  const roofLen = d.L - d.hood - d.trunk - d.ws - d.rear + 0.1;
  let roof;
  if (lod === "lo") {
    roof = new BoxGeometry(cabW + 0.02, 0.06, Math.max(0.4, roofLen));
    roof.translate(0, d.roofH + 0.005, (L2 - d.hood - d.ws + (-L2 + d.trunk + d.rear)) / 2);
  } else roof = extrudeSide(roofShape(d), cabW + 0.02, 0.03, segs);
  const pillars = [];
  if (lod !== "lo") {
    const front = L2 - d.hood, back = -L2 + d.trunk;
    for (const sx of [-1, 1]) {
      // A-Säule (schräg), B-Säule, C-Säule
      const a = pillar(Math.hypot(d.ws, d.roofH - d.belt) + 0.04, 0.035, 0.045);
      a.rotateX(-Math.atan2(d.ws, d.roofH - d.belt));
      a.translate(sx * (cabW / 2 - 0.01), (d.belt + d.roofH) / 2, front - d.ws / 2);
      const bz = (front - d.ws + back + d.rear) / 2 + 0.05;
      const bp = pillar(d.roofH - d.belt, 0.03, 0.055);
      bp.translate(sx * (cabW / 2 + 0.005), (d.belt + d.roofH) / 2, bz);
      const c = pillar(Math.hypot(d.rear, d.roofH - d.belt) + 0.04, 0.035, d.hatch ? 0.09 : 0.06);
      c.rotateX(Math.atan2(d.rear, d.roofH - d.belt));
      c.translate(sx * (cabW / 2 - 0.01), (d.belt + d.roofH) / 2, back + d.rear / 2);
      pillars.push(a, bp, c);
      // Spiegel
      const m = new SphereGeometry(0.085, 10, 8);
      m.scale(0.55, 0.65, 1.05);
      m.translate(sx * (W2 + 0.06), d.belt + 0.1, front - 0.12);
      pillars.push(m);
    }
  }
  const paint = merge([lower, roof, ...pillars]);

  // Dunkle Teile: Reifen, Kühlergrill, Spiegelglas, Unterboden, Innenraum
  const dark = [];
  const wheelPos = [[-1, d.wb / 2], [1, d.wb / 2], [-1, -d.wb / 2], [1, -d.wb / 2]];
  const tw = d.wheel * 0.68;
  for (const [sx, wz] of wheelPos) {
    const t = tire(d.wheel, tw, wseg);
    t.translate(sx * (W2 - tw / 2 - 0.02), d.wheel, wz);
    dark.push(t);
  }
  const grille = new BoxGeometry(d.W * 0.48, (d.belt - d.ground) * 0.34, 0.06);
  grille.translate(0, d.ground + (d.belt - d.ground) * 0.42, L2 - 0.005);
  dark.push(grille);
  const under = new BoxGeometry(d.W - 0.3, 0.06, d.L - 0.5);
  under.translate(0, d.ground + 0.02, 0);
  dark.push(under);
  // Innenraum (durch die Scheiben sichtbar)
  if (lod !== "lo") {
    const front = L2 - d.hood, back = -L2 + d.trunk;
    const dash = new BoxGeometry(cabW - 0.1, 0.16, 0.32);
    dash.translate(0, d.belt + 0.02, front - 0.2);
    dark.push(dash);
    const seatZ = [front - d.ws - 0.15];
    if (back + d.rear < seatZ[0] - 1.0) seatZ.push(seatZ[0] - 0.9);
    for (const sz of seatZ)
      for (const sx of [-0.38, 0.38]) {
        const cush = new BoxGeometry(0.46, 0.12, 0.48);
        cush.translate(sx, d.belt - 0.2, sz);
        const back2 = new BoxGeometry(0.46, 0.55, 0.12);
        back2.rotateX(-0.22);
        back2.translate(sx, d.belt + 0.08, sz - 0.26);
        const head = new BoxGeometry(0.26, 0.16, 0.1);
        head.translate(sx, d.belt + 0.42, sz - 0.33);
        dark.push(cush, back2, head);
      }
    const wheelG = new TorusGeometry(0.17, 0.022, 6, 18);
    wheelG.rotateX(-0.45);
    wheelG.translate(-0.38, d.belt + 0.2, front - 0.42);
    dark.push(wheelG);
    for (const sx of [-1, 1]) {
      const mg = new BoxGeometry(0.02, 0.09, 0.16);
      mg.translate(sx * (W2 + 0.105), d.belt + 0.1, front - 0.12);
      dark.push(mg);
    }
  }
  // Metall: Felgen, Grillrahmen, Türgriffe
  const metal = [];
  for (const [sx, wz] of wheelPos) {
    const rm = rim(d.wheel, tw, lod === "lo" ? 3 : 5, wseg);
    rm.translate(sx * (W2 - tw / 2 - 0.02 + sx * 0.012), d.wheel, wz);
    metal.push(rm);
  }
  if (lod !== "lo") {
    const frame = new TorusGeometry(1, 0.025, 4, 4);
    frame.scale(d.W * 0.25, (d.belt - d.ground) * 0.17, 1);
    frame.rotateZ(Math.PI / 4);
    frame.scale(1, 1, 1);
    frame.translate(0, d.ground + (d.belt - d.ground) * 0.42, L2 + 0.012);
    metal.push(frame);
    for (let i = 0; i < 3; i++) {
      const slat = new BoxGeometry(d.W * 0.44, 0.015, 0.02);
      slat.translate(0, d.ground + (d.belt - d.ground) * (0.34 + i * 0.08), L2 + 0.02);
      metal.push(slat);
    }
    const doorZ = [L2 - d.hood - 0.45, -0.25];
    for (const sx of [-1, 1])
      for (const z of doorZ) {
        const h = new BoxGeometry(0.03, 0.03, 0.16);
        h.translate(sx * (W2 + 0.012), d.belt - 0.1, z);
        metal.push(h);
      }
  }
  // Scheinwerfer (Glas mit Leuchtkörper), Rücklichter, Kennzeichen
  const heads = [], tails = [], plates = [];
  for (const sx of [-1, 1]) {
    const hl = new SphereGeometry(0.16, lod === "lo" ? 6 : 12, lod === "lo" ? 4 : 8);
    hl.scale(1.35, 0.45, 0.35);
    hl.translate(sx * (W2 - 0.3), d.belt - 0.16, L2 - 0.06);
    heads.push(hl);
    const tl = new BoxGeometry(0.42, 0.11, 0.06);
    tl.translate(sx * (W2 - 0.3), d.belt - 0.1, -L2 + 0.02);
    tails.push(tl);
  }
  if (style !== "sport") {
    const tbar = new BoxGeometry(d.W * 0.36, 0.035, 0.05);
    tbar.translate(0, d.belt - 0.1, -L2 + 0.015);
    tails.push(tbar);
  }
  for (const z of [L2 + 0.015, -L2 - 0.01]) {
    const pl = new BoxGeometry(0.52, 0.12, 0.02);
    pl.translate(0, d.ground + 0.17, z);
    plates.push(pl);
  }
  const beam = new PlaneGeometry(2.6, 7);
  beam.rotateX(-Math.PI / 2);
  beam.translate(0, 0.07, L2 + 3.5);
  const shadow = new PlaneGeometry(d.W + 0.5, d.L + 0.5);
  shadow.rotateX(-Math.PI / 2);
  shadow.translate(0, 0.025, 0);
  const res = { dims: d, paint, glass: merge([glassG]), dark: merge(dark), metal: merge(metal), heads: merge(heads), tails: merge(tails), plates: merge(plates), beam, shadow, len: L2, wid: W2 };
  cache[key] = res;
  return res;
}
