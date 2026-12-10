// =====================================================================
//  3D-Stadt · Fahrzeugmodelle
//  Geschwungene Karosserie aus einem Seitenprofil mit Radläufen
//  (ExtrudeGeometry mit Fase), schmalere Fahrgastzelle aus getöntem Glas
//  mit Säulen und Dach, Innenraum (Sitze, Lenkrad, Armaturenbrett),
//  Kühlergrill, Scheinwerfer, Rücklichter, Spiegel, Türgriffe,
//  Kennzeichen, Reifen mit Profil und Speichenfelgen.
//  Ergebnis: Geometrien je Material (Lack, dunkel, Glas, Metall, Licht
//  vorn/hinten, Kennzeichen) – ideal für InstancedMesh im Verkehr.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Shape, ExtrudeGeometry, BoxGeometry, CylinderGeometry, CapsuleGeometry, LatheGeometry, TorusGeometry, SphereGeometry, PlaneGeometry, Vector2 } from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

// Karosserieformen (Maße in Metern, Front bei +z)
const STYLES = {
  // moderne Proportionen: flach geneigte Frontscheibe, fließendes Heck, kurze Überhänge
  kompakt: { L: 4.05, W: 1.78, belt: 0.95, roofH: 1.46, hood: 0.82, trunk: 0.32, ws: 0.86, rear: 0.5, ground: 0.29, wheel: 0.34, wb: 2.6, hatch: true },
  sedan: { L: 4.75, W: 1.85, belt: 0.98, roofH: 1.44, hood: 1.05, trunk: 0.62, ws: 1.02, rear: 0.86, ground: 0.29, wheel: 0.36, wb: 2.88 },
  kombi: { L: 4.75, W: 1.83, belt: 0.98, roofH: 1.48, hood: 1.0, trunk: 0.2, ws: 0.95, rear: 0.2, ground: 0.3, wheel: 0.36, wb: 2.88, hatch: true },
  suv: { L: 4.8, W: 1.95, belt: 1.12, roofH: 1.72, hood: 1.05, trunk: 0.2, ws: 0.82, rear: 0.32, ground: 0.4, wheel: 0.41, wb: 2.92, hatch: true },
  sport: { L: 4.5, W: 1.94, belt: 0.82, roofH: 1.2, hood: 1.4, trunk: 0.55, ws: 1.08, rear: 0.95, ground: 0.22, wheel: 0.36, wb: 2.65 },
  staat: { L: 5.75, W: 1.98, belt: 1.02, roofH: 1.53, hood: 1.28, trunk: 0.78, ws: 0.98, rear: 0.9, ground: 0.31, wheel: 0.39, wb: 3.65 },
  police: { L: 4.75, W: 1.85, belt: 0.98, roofH: 1.45, hood: 1.05, trunk: 0.6, ws: 1.0, rear: 0.82, ground: 0.29, wheel: 0.36, wb: 2.88 },
  van: { L: 5.0, W: 1.98, belt: 1.12, roofH: 2.0, hood: 0.78, trunk: 0.1, ws: 0.62, rear: 0.05, ground: 0.36, wheel: 0.38, wb: 3.1, hatch: true },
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
function extrudeSide(shape, width, bevel, segs, steps = 1) {
  const g = new ExtrudeGeometry(shape, { depth: width - bevel * 2, steps, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: 10 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2); // Profil-x → Fahrzeug-z (vorn +z), Tiefe → Breite x
  return g;
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Karosserie-Formung als stetige Raumverformung (alle Teile verformen sich gleich und
// bleiben deshalb passgenau): runde Ecken in der Draufsicht vorn und hinten, gewölbte
// Haube, gewölbtes Dach und nach oben eingezogene Fahrgastzelle („Tumblehome“).
// Die Seitenflächen bleiben eben (kein Streifen-Schattieren auf dem Klarlack).
function warp(g, d) {
  const p = g.attributes.position;
  const L2 = d.L / 2, W2 = d.W / 2;
  const fl = Math.min(0.95, d.L * 0.18), rl = Math.min(0.75, d.L * 0.14);
  const hR = Math.max(0.2, d.roofH - d.belt);
  const tumble = d.roofH > 1.8 ? 0.05 : 0.1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const u = Math.min(1, Math.abs(x) / W2), u2 = u * u;
    let nz = z;
    if (z > L2 - fl) {
      const t = (z - L2 + fl) / fl;
      nz -= 0.15 * u2 * t * t;
    } else if (z < -L2 + rl) {
      const t = (-L2 + rl - z) / rl;
      nz += 0.12 * u2 * t * t;
    }
    const crown = (1 - u2) * (0.028 * smooth(d.belt - 0.35, d.belt, y) + 0.03 * smooth(d.belt + 0.1, d.roofH, y));
    const sx = 1 - tumble * Math.min(1, Math.max(0, (y - d.belt) / hR));
    p.setXYZ(i, x * sx, y + crown, nz);
  }
  return g;
}
// verformen und Normalen neu berechnen: gekrümmte Flächen glatt, echte Kanten scharf
function shaped(g, d, crease = false) {
  if (!g) return g;
  warp(g, d);
  if (crease) {
    if (g.attributes.uv) g.deleteAttribute("uv");
    return toCreasedNormals(g, 0.7);
  }
  g.computeVertexNormals();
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
  const steps = lod === "hi" ? 8 : lod === "mid" ? 4 : 1;
  const form = lod !== "lo";
  // Teile durch die Karosserie-Formung schicken (auf „niedrig“ unverändert)
  const W = (g, crease = false) => (form ? shaped(g, d, crease) : g);
  const lowerRaw = extrudeSide(lowerShape(d), d.W, bevel, segs, steps);
  // Front und Heck abtasten (vor der Formung): Lichter, Grill und Kennzeichen sitzen
  // auf dem Blech statt in der durch die Kantenrundung gewachsenen Karosserie zu verschwinden
  const LP = lowerRaw.attributes.position.array.slice();
  const tolX = Math.max(0.13, ((d.W - bevel * 2) / steps) * 0.55);
  // nur die gesuchte Wagenhälfte; Suchfenster in der Höhe wächst, bis Stützpunkte da sind
  const surf = (x, y, dir) => {
    for (const win of [0.05, 0.1, 0.16]) {
      let best = -Infinity;
      for (let i = 0; i < LP.length; i += 3) {
        const z = LP[i + 2] * dir;
        if (z <= 0 || Math.abs(LP[i] - x) > tolX || Math.abs(LP[i + 1] - y) > win) continue;
        best = Math.max(best, z);
      }
      if (Number.isFinite(best)) return best * dir;
    }
    return dir * L2;
  };
  const lower = W(lowerRaw, true);
  const cabW = d.W - 0.24;
  const glassG = W(extrudeSide(cabinShape(d, 0.02), cabW - 0.02, lod === "lo" ? 0 : 0.03, segs ? 2 : 0, form ? 4 : 1), true);
  // Dach als dünne Schale über dem Glas
  const roofLen = d.L - d.hood - d.trunk - d.ws - d.rear + 0.1;
  let roof;
  if (lod === "lo") {
    roof = new BoxGeometry(cabW + 0.02, 0.06, Math.max(0.4, roofLen));
    roof.translate(0, d.roofH + 0.005, (L2 - d.hood - d.ws + (-L2 + d.trunk + d.rear)) / 2);
  } else roof = W(extrudeSide(roofShape(d), cabW + 0.02, 0.03, segs, steps), true);
  const pillars = [];
  if (lod !== "lo") {
    const front = L2 - d.hood, back = -L2 + d.trunk;
    for (const sx of [-1, 1]) {
      // (A-, B-, C-Säulen als flacher Fensterrahmen, siehe frames unten – keine abstehenden Stäbe)
      // Spiegel
      const m = new SphereGeometry(0.085, 10, 8);
      m.scale(0.55, 0.65, 1.05);
      m.translate(sx * (W2 + 0.06), d.belt + 0.1, front - 0.12);
      pillars.push(m);
    }
  }
  const paint = merge([lower, roof, ...pillars.map((g) => W(g))]);

  // Dunkle Teile: Reifen, Kühlergrill, Spiegelglas, Unterboden, Innenraum
  const dark = [];
  const wheelPos = [[-1, d.wb / 2], [1, d.wb / 2], [-1, -d.wb / 2], [1, -d.wb / 2]];
  // Fensterrahmen (schwarz, bündig auf dem Glas): Umriss der Seitenscheiben mit A- und C-Säule
  // und eine B-Säule – folgt exakt der Glasform, weil er aus derselben Kontur entsteht
  const frames = [];
  if (lod !== "lo") {
    const outerS = cabinShape(d, 0.02);
    outerS.holes.push(cabinShape(d, 0.085));
    const t = 0.03, gx = (cabW - 0.02) / 2;
    const front = L2 - d.hood, back = -L2 + d.trunk;
    const bz = (front - d.ws + back + d.rear) / 2 + 0.05;
    for (const sx of [-1, 1]) {
      const fr = new ExtrudeGeometry(outerS, { depth: t, bevelEnabled: false, curveSegments: 10 });
      fr.rotateY(-Math.PI / 2); // Profil-x → Fahrzeug-z, Tiefe → −x
      fr.translate(sx * (gx + 0.004) + t / 2, 0, 0);
      frames.push(fr);
      const bp = new BoxGeometry(t, d.roofH - d.belt - 0.06, 0.1);
      bp.translate(sx * (gx + 0.004), (d.belt + d.roofH) / 2 - 0.02, bz);
      frames.push(bp);
    }
  }
  const tw = d.wheel * 0.68;
  for (const [sx, wz] of wheelPos) {
    const t = tire(d.wheel, tw, wseg);
    t.translate(sx * (W2 - tw / 2 - 0.02), d.wheel, wz);
    dark.push(t);
  }
  const gy = d.ground + (d.belt - d.ground) * 0.42, gz = surf(0, gy, 1);
  const grille = new BoxGeometry(d.W * 0.48, (d.belt - d.ground) * 0.34, 0.1);
  grille.translate(0, gy, gz - 0.045);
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
    // Türfugen: vorn hinter dem Radlauf, an der B-Säule, hinten vor dem Radlauf
    const rr = d.wheel + 0.06;
    const fz = d.wb / 2 - rr - 0.05, bz2 = (front - d.ws + back + d.rear) / 2 + 0.05, rz = -d.wb / 2 + rr + 0.05;
    const seams = d.roofH > 1.8 ? [fz, bz2] : fz - bz2 > 0.5 && bz2 - rz > 0.5 ? [fz, bz2, rz] : [fz, bz2];
    const sh = d.belt - d.ground - 0.12;
    for (const sx of [-1, 1])
      for (const z of seams) {
        const seam = new BoxGeometry(0.012, sh, 0.009);
        seam.translate(sx * (W2 + 0.001), d.ground + 0.08 + sh / 2, z);
        dark.push(seam);
      }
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
    // Chromrahmen um den Grill (vier Leisten)
    const gw = d.W * 0.48, gh = (d.belt - d.ground) * 0.34;
    for (const [w, h, x, y] of [[gw + 0.04, 0.022, 0, gh / 2], [gw + 0.04, 0.022, 0, -gh / 2], [0.022, gh, gw / 2, 0], [0.022, gh, -gw / 2, 0]]) {
      const f = new BoxGeometry(w, h, 0.03);
      f.translate(x, gy + y, gz + 0.006);
      metal.push(f);
    }
    for (let i = 0; i < 3; i++) {
      const slat = new BoxGeometry(d.W * 0.44, 0.015, 0.02);
      slat.translate(0, d.ground + (d.belt - d.ground) * (0.34 + i * 0.08), gz + 0.012);
      metal.push(slat);
    }
    // Chromleiste entlang der Fensterlinie
    {
      const front = L2 - d.hood, back = -L2 + d.trunk;
      const len = front - back - 0.12;
      for (const sx of [-1, 1]) {
        const strip = new BoxGeometry(0.022, 0.018, len);
        // die Kantenrundung hebt die Schulter um die Fasenbreite: Leiste sitzt darauf
        strip.translate(sx * (cabW / 2 + 0.003), d.belt + 0.02 + bevel + 0.004, (front + back) / 2);
        metal.push(strip);
      }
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
    hl.scale(1.45, 0.36, 0.33);
    hl.rotateZ(sx * 0.07); // außen leicht ansteigend
    const hx = sx * (W2 - 0.3), hy = d.belt - 0.15;
    hl.translate(hx, hy, surf(hx, hy, 1) - 0.03);
    heads.push(hl);
    if (lod !== "lo") {
      // LED-Tagfahrlicht als schmaler Streifen unter dem Scheinwerfer
      const dy = hy - 0.085;
      const drl = new BoxGeometry(0.36, 0.018, 0.03);
      drl.rotateZ(sx * 0.07);
      drl.translate(hx - sx * 0.02, dy, surf(hx, dy, 1) - 0.006);
      heads.push(drl);
    }
    const tl = new BoxGeometry(0.42, 0.11, 0.06);
    const tx = sx * (W2 - 0.3), ty = d.belt - 0.1;
    tl.translate(tx, ty, surf(tx, ty, -1) + 0.02);
    tails.push(tl);
  }
  if (style !== "sport") {
    const tbar = new BoxGeometry(d.W * 0.36, 0.035, 0.05);
    tbar.translate(0, d.belt - 0.1, surf(0, d.belt - 0.1, -1) + 0.017);
    tails.push(tbar);
  }
  for (const dir of [1, -1]) {
    const py = d.ground + 0.17;
    const pl = new BoxGeometry(0.52, 0.12, 0.02);
    pl.translate(0, py, surf(0, py, dir) + dir * 0.006);
    plates.push(pl);
  }
  const beam = new PlaneGeometry(2.6, 7);
  beam.rotateX(-Math.PI / 2);
  beam.translate(0, 0.07, L2 + 3.5);
  const shadow = new PlaneGeometry(d.W + 0.5, d.L + 0.5);
  shadow.rotateX(-Math.PI / 2);
  shadow.translate(0, 0.025, 0);
  // Reifen und Felgen sind die ersten vier Teile ihrer Listen und bleiben rund
  dark.push(...frames);
  const keepRound = (list) => list.map((g, i) => (i < 4 ? g : W(g)));
  const res = { dims: d, paint, glass: merge([glassG]), dark: merge(keepRound(dark)), metal: merge(keepRound(metal)), heads: merge(heads.map((g) => W(g))), tails: merge(tails.map((g) => W(g))), plates: merge(plates.map((g) => W(g))), beam, shadow, len: L2, wid: W2 };
  cache[key] = res;
  return res;
}
