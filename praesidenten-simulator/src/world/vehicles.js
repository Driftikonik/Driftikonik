// =====================================================================
//  3D-Stadt · eigene Fahrzeuge: Modelle je Klasse (aus carmodel.js),
//  Polizeimotorräder, Begleitfahrzeug mit Blaulicht (Eskorte)
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, Color, MeshBasicMaterial, MeshStandardMaterial, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, CapsuleGeometry, TorusGeometry, DoubleSide, CanvasTexture, SRGBColorSpace, Shape, ExtrudeGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, paint, glass, materialTier } from "./materials.js";
import { carParts } from "./carmodel.js";
import { blobTexture, textTexture } from "./textures.js";

const lam = (c, x = {}) => surface(c, x);
const lodOf = () => (materialTier() === "hoch" ? "hi" : materialTier() === "mittel" ? "mid" : "lo");
// geteilte Materialien je Grafikstufe
const SHARED = {};
export function carMats() {
  const t = materialTier();
  if (SHARED[t]) return SHARED[t];
  const pbr = t !== "niedrig";
  SHARED[t] = {
    glass: glass("#5f7586", { opacity: pbr ? 0.56 : 0.7, metalness: 0.88 }),
    dark: surface("#17191d", { roughness: 0.82 }),
    metal: metal("#c9ced6", { roughness: 0.28 }),
    head: pbr ? new MeshStandardMaterial({ color: "#fffaf0", emissive: "#fff4d6", emissiveIntensity: 0.4, roughness: 0.08, metalness: 0.2 }) : new MeshBasicMaterial({ color: "#fff4d0" }),
    tail: pbr ? new MeshStandardMaterial({ color: "#7a0c0c", emissive: "#ff2a1a", emissiveIntensity: 0.25, roughness: 0.2 }) : new MeshBasicMaterial({ color: "#c0392b" }),
    plate: surface("#ffffff", { roughness: 0.45, map: plateTexture() }),
    trim: pbr ? new MeshStandardMaterial({ color: "#0c0d0f", roughness: 0.3, metalness: 0.25 }) : surface("#111214"),
    liner: surface("#b9b5ad", { roughness: 0.95 }),
    pillar: surface("#55575b", { roughness: 0.88 }),
    housing: pbr ? new MeshStandardMaterial({ color: "#d4d8de", roughness: 0.1, metalness: 1, emissive: "#fff4d6", emissiveIntensity: 0 }) : new MeshBasicMaterial({ color: "#dfe3e8" }),
    shadow: new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.6, color: "#000000" }),
  };
  SHARED[t].shadow.map = blobTexture();
  SHARED[t].shadow.color.set("#ffffff");
  return SHARED[t];
}

// Kennzeichen (frei erfunden): weißes Schild mit blauem Länderfeld
let PLATE = null;
function plateTexture() {
  if (PLATE) return PLATE;
  const c = document.createElement("canvas");
  c.width = 260;
  c.height = 58;
  const x = c.getContext("2d");
  x.fillStyle = "#f7f7f2";
  x.fillRect(0, 0, 260, 58);
  x.strokeStyle = "#1a1a1a";
  x.lineWidth = 4;
  x.strokeRect(2, 2, 256, 54);
  x.fillStyle = "#1f43a6";
  x.fillRect(4, 4, 26, 50);
  x.fillStyle = "#ffffff";
  x.font = "bold 18px Arial, sans-serif";
  x.textAlign = "center";
  x.fillText("D", 17, 47);
  x.fillStyle = "#151515";
  x.font = "bold 38px Arial, sans-serif";
  x.fillText("NY·D 2026", 146, 43);
  PLATE = new CanvasTexture(c);
  PLATE.colorSpace = SRGBColorSpace;
  PLATE.anisotropy = 4;
  return PLATE;
}

let POLICE = null;
// Auto mit einzelnen Rädern (drehen sich, vordere lenken) und eigener Karosserie-Gruppe
// (kann beim Bremsen/Kurvenfahren nicken und rollen). Eigene Licht-Materialien, damit
// Bremslicht, Blinker und Scheinwerfer nur an diesem Wagen schalten.
export function makeCar({ style = "kompakt", color = "#b8462e", shadows = true, blue = false, flags = false, open = false }) {
  // eigenes Auto (open): mindestens mittlere Detailstufe, damit Wischer & Co. vorhanden sind
  const lod = open && lodOf() === "lo" ? "mid" : lodOf();
  const P = carParts(style, lod, { loose: true, open });
  const M = carMats();
  const root = new Group();
  const body = new Group();
  root.add(body);
  const headM = M.head.clone(), tailM = M.tail.clone();
  const own = [];
  const add = (geom, material, cast = true) => {
    if (!geom) return null;
    const m = new Mesh(geom, material);
    m.castShadow = cast && shadows;
    m.receiveShadow = shadows;
    m.userData.sharedGeo = true;
    body.add(m);
    return m;
  };
  const pm = paint(color);
  own.push(pm);
  own.push(headM, tailM);
  add(P.paint, pm);
  add(P.dark, M.dark);
  add(P.trim, M.trim);
  add(P.metal, M.metal);
  add(P.glass, M.glass, false);
  add(P.heads, headM, false);
  add(P.tails, tailM, false);
  add(P.housing, M.housing, false);
  // Innenverkleidung je Auto (die Fahrersicht hellt sie bei Tag auf, siehe cockpit.js)
  const inner = [];
  if (P.liner) {
    const lm = style === "staat" ? surface("#d8d0bf", { roughness: 0.95 }) : M.liner.clone();
    own.push(lm);
    inner.push(lm);
    add(P.liner, lm, false);
  }
  if (P.pillar) {
    const pl = M.pillar.clone();
    own.push(pl);
    inner.push(pl);
    add(P.pillar, pl, false);
  }
  add(P.plates, M.plate, false);
  const sh = new Mesh(P.shadow, M.shadow);
  sh.userData.sharedGeo = true;
  sh.renderOrder = 1;
  root.add(sh);
  // Räder: Lenk-Gruppe (vorn drehbar) → Dreh-Gruppe (rollt) → Reifen, Felge, Bremsscheibe
  const wheels = [];
  const WP = P.wheels;
  if (WP) {
    for (const [x, y, z, sx] of WP.pos) {
      const steer = new Group();
      steer.position.set(x, y, z);
      const spin = new Group();
      steer.add(spin);
      const side = new Group();
      if (sx < 0) side.rotation.y = Math.PI;
      spin.add(side);
      for (const [g, m] of [[WP.parts.dark, M.dark], [WP.parts.metal, M.metal], [WP.parts.trim, M.trim]]) {
        if (!g) continue;
        const mesh = new Mesh(g, m);
        mesh.castShadow = shadows;
        mesh.userData.sharedGeo = true;
        side.add(mesh);
      }
      if (WP.parts.caliper) {
        const cal = new Mesh(WP.parts.caliper, M.trim);
        cal.userData.sharedGeo = true;
        if (sx < 0) cal.rotation.y = Math.PI;
        steer.add(cal);
      }
      root.add(steer);
      wheels.push({ steer, spin, front: z > 0, r: y });
    }
  }
  // Blinker (gelb) vorn, hinten und im Spiegel – nur sichtbar, wenn sie leuchten
  const blink = { l: [], r: [] };
  const amber = new MeshBasicMaterial({ color: "#ffb21e", toneMapped: false });
  own.push(amber);
  const mk = P.marks;
  if (mk)
    for (const sx of [1, -1])
      for (const [pos, size] of [[mk.indF, [0.06, 0.035, 0.07]], [mk.indR, [0.06, 0.04, 0.06]], [mk.mirror, [0.05, 0.016, 0.05]]]) {
        if (!pos) continue;
        const b = new Mesh(new BoxGeometry(...size), amber);
        b.position.set(pos[0] * sx, pos[1], pos[2]);
        b.visible = false;
        body.add(b);
        blink[sx > 0 ? "r" : "l"].push(b);
      }
  const lights = [];
  const d = P.dims;
  // Polizei: blaues Seitenband und Schriftzug auf beiden Flanken (flache Karosserieseiten)
  if (style === "police") {
    if (!POLICE) {
      POLICE = {
        band: surface("#1f4fa8", { roughness: 0.35, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }),
        text: surface("#ffffff", { map: textTexture("POLIZEI", { w: 256, h: 64, size: 46, bg: null, fg: "#1f4fa8" }), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }),
      };
    }
    for (const sd of [-1, 1]) {
      const band = new Mesh(new PlaneGeometry(d.L * 0.6, 0.15), POLICE.band);
      band.position.set(sd * (d.W / 2 + 0.006), d.belt - 0.17, 0);
      band.rotation.y = sd * (Math.PI / 2);
      const txt = new Mesh(new PlaneGeometry(0.95, 0.24), POLICE.text);
      txt.position.set(sd * (d.W / 2 + 0.007), d.belt - 0.38, 0.2);
      txt.rotation.y = sd * (Math.PI / 2);
      body.add(band, txt);
    }
  }
  if (blue) {
    const bar = new Mesh(new BoxGeometry(1.1, 0.1, 0.28), lam("#22252b"));
    bar.position.set(0, d.roofH + 0.08, -0.1);
    body.add(bar);
    for (const x of [-0.35, 0.35]) {
      const l = new Mesh(new BoxGeometry(0.34, 0.12, 0.26), new MeshBasicMaterial({ color: "#2f6bff", toneMapped: false }));
      l.position.set(x, d.roofH + 0.16, -0.1);
      body.add(l);
      lights.push(l);
    }
  }
  if (flags) {
    // Standarten auf den vorderen Kotflügeln
    for (const x of [-(d.W / 2 - 0.12), d.W / 2 - 0.12]) {
      const pole = new Mesh(new CylinderGeometry(0.012, 0.012, 0.45, 6), metal("#d0d0d0"));
      pole.position.set(x, d.belt + 0.22, d.L / 2 - 0.35);
      const fl = new Mesh(new PlaneGeometry(0.34, 0.22), lam("#e7c463", { side: DoubleSide }));
      fl.position.set(x + (x > 0 ? 0.17 : -0.17), d.belt + 0.36, d.L / 2 - 0.35);
      fl.rotation.y = Math.PI / 2;
      const st = new Mesh(new PlaneGeometry(0.34, 0.07), lam("#2c4f9e", { side: DoubleSide }));
      st.position.copy(fl.position);
      st.position.y -= 0.02;
      st.position.x += x > 0 ? 0.001 : -0.001;
      st.rotation.y = Math.PI / 2;
      body.add(pole, fl, st);
    }
  }
  // Scheibenwischer (nur eigenes Auto): Drehpunkt unten, wischen in der Scheibenebene
  const wipers = [];
  if (P.wipers)
    for (const [x, y, z] of P.wipers.pivots) {
      const piv = new Group();
      piv.position.set(x, y, z);
      piv.rotation.x = P.wipers.tilt;
      const arm = new Mesh(P.wipers.geo, M.trim);
      arm.userData.sharedGeo = true;
      arm.rotation.y = 0.06;
      piv.add(arm);
      body.add(piv);
      wipers.push(arm);
    }
  // Rückfahrlicht (weiß, nur im Rückwärtsgang)
  const reverse = [];
  if (open && P.marks?.rev) {
    const rm = new MeshBasicMaterial({ color: "#f4f7ff", toneMapped: false });
    own.push(rm);
    for (const sx of [1, -1]) {
      const r = new Mesh(new BoxGeometry(0.1, 0.035, 0.012), rm);
      r.position.set(P.marks.rev[0] * sx, P.marks.rev[1], P.marks.rev[2]);
      r.visible = false;
      body.add(r);
      reverse.push(r);
    }
  }
  root.userData = { lights, head: headM, tail: tailM, len: P.len, wid: P.wid, ownMats: own, innerMats: inner, body, wheels, blink, wipers, reverse, dims: P.dims, cabin: P.cabin, style, lod };
  return root;
}

export function makeBike(shadows = true) {
  const root = new Group();
  const dark = lam("#1b1d22");
  const white = paint("#f1f3f5");
  const blue = lam("#2b55a8");
  for (const z of [-0.62, 0.62]) {
    const w = new Mesh(new TorusGeometry(0.27, 0.07, 8, 20), dark);
    w.rotation.y = Math.PI / 2;
    w.position.set(0, 0.34, z);
    w.castShadow = shadows;
    const hub = new Mesh(new CylinderGeometry(0.12, 0.12, 0.08, 12), metal("#c9ced6"));
    hub.rotation.z = Math.PI / 2;
    hub.position.copy(w.position);
    root.add(w, hub);
  }
  const frame = new Mesh(new CapsuleGeometry(0.17, 0.95, 4, 10), white);
  frame.rotation.x = Math.PI / 2;
  frame.scale.set(1, 1, 1.15);
  frame.position.set(0, 0.72, 0);
  frame.castShadow = shadows;
  const stripe = new Mesh(new BoxGeometry(0.36, 0.08, 1.0), blue);
  stripe.position.set(0, 0.66, 0);
  const shield = new Mesh(new BoxGeometry(0.5, 0.36, 0.03), glass("#9fc4e6"));
  shield.position.set(0, 1.08, 0.55);
  shield.rotation.x = -0.35;
  const torso = new Mesh(new CapsuleGeometry(0.19, 0.42, 4, 12), lam("#2d3e5c"));
  torso.position.set(0, 1.3, -0.12);
  torso.rotation.x = 0.25;
  torso.castShadow = shadows;
  const vest = new Mesh(new CylinderGeometry(0.2, 0.22, 0.3, 14), lam("#d8ff3a"));
  vest.position.set(0, 1.3, -0.12);
  vest.rotation.x = 0.25;
  const helmet = new Mesh(new SphereGeometry(0.17, 16, 12), paint("#ffffff"));
  helmet.position.set(0, 1.72, -0.02);
  helmet.castShadow = shadows;
  const visor = new Mesh(new SphereGeometry(0.172, 16, 8, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.35, Math.PI * 0.3), glass("#20303c"));
  visor.position.copy(helmet.position);
  root.add(frame, stripe, shield, torso, vest, helmet, visor);
  const lights = [];
  for (const x of [-0.12, 0.12]) {
    const l = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial({ color: "#2f6bff", toneMapped: false }));
    l.position.set(x, 1.32, 0.62);
    root.add(l);
    lights.push(l);
  }
  const sh = new Mesh(new PlaneGeometry(0.9, 1.9).rotateX(-Math.PI / 2), carMats().shadow);
  sh.position.y = 0.025;
  root.add(sh);
  root.userData = { lights, len: 0.9, wid: 0.35 };
  return root;
}

// Blaulicht blinken lassen
export function flashLights(obj, t, night) {
  const L = obj?.userData?.lights;
  if (!L) return;
  L.forEach((l, i) => {
    const on = Math.sin(t * 16 + i * Math.PI) > 0;
    l.material.color.setRGB(on ? 0.3 : 0.05, on ? 0.55 : 0.08, on ? 2.2 : 0.25 + night * 0.1);
  });
}

// ---------------------------------------------------------------------
// Fahrschul-Fahrzeuge: Roller, Motorrad, PKW (mit Dachschild), LKW, Bus
// userData.len / wid = halbe Länge / Breite (Kollision)
// ---------------------------------------------------------------------
function rider(root, shadows, jacket = "#2d3e5c", helmetC = "#e9eef3") {
  const torso = new Mesh(new CapsuleGeometry(0.19, 0.42, 4, 12), lam(jacket));
  torso.position.set(0, 1.25, -0.12);
  torso.rotation.x = 0.25;
  torso.castShadow = shadows;
  const helmet = new Mesh(new SphereGeometry(0.17, 16, 12), paint(helmetC));
  helmet.position.set(0, 1.68, -0.02);
  helmet.castShadow = shadows;
  const visor = new Mesh(new SphereGeometry(0.172, 16, 8, Math.PI * 0.2, Math.PI * 0.6, Math.PI * 0.35, Math.PI * 0.3), glass("#20303c"));
  visor.position.copy(helmet.position);
  for (const sx of [-0.12, 0.12]) {
    const leg = new Mesh(new CapsuleGeometry(0.07, 0.4, 3, 8), lam("#22262e"));
    leg.position.set(sx, 0.78, 0.05);
    leg.rotation.x = 1.1;
    root.add(leg);
  }
  root.add(torso, helmet, visor);
}
function wheel(r, w, shadows) {
  const g = new Group();
  const t = new Mesh(new TorusGeometry(r, w, 8, 20), lam("#1b1d22"));
  t.rotation.y = Math.PI / 2;
  t.castShadow = shadows;
  const hub = new Mesh(new CylinderGeometry(r * 0.45, r * 0.45, w * 1.1, 12), metal("#c9ced6"));
  hub.rotation.z = Math.PI / 2;
  g.add(t, hub);
  return g;
}
export function makeScooter(shadows = true, color = "#3fbcac") {
  const root = new Group();
  for (const z of [-0.5, 0.55]) {
    const w = wheel(0.2, 0.06, shadows);
    w.position.set(0, 0.26, z);
    root.add(w);
  }
  const body = paint(color);
  const floor = new Mesh(new BoxGeometry(0.34, 0.1, 0.8), body);
  floor.position.set(0, 0.36, 0);
  const rear = new Mesh(new CapsuleGeometry(0.2, 0.4, 4, 10), body);
  rear.rotation.x = Math.PI / 2;
  rear.scale.set(1, 1, 0.8);
  rear.position.set(0, 0.6, -0.36);
  rear.castShadow = shadows;
  const seat = new Mesh(new BoxGeometry(0.3, 0.08, 0.5), lam("#1b1d22"));
  seat.position.set(0, 0.8, -0.3);
  const front = new Mesh(new BoxGeometry(0.36, 0.7, 0.12), body);
  front.position.set(0, 0.7, 0.42);
  front.rotation.x = -0.25;
  front.castShadow = shadows;
  const bar = new Mesh(new CylinderGeometry(0.02, 0.02, 0.6, 6), metal("#2a2e35"));
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.1, 0.5);
  const lamp = new Mesh(new SphereGeometry(0.07, 10, 8), new MeshBasicMaterial({ color: "#fff6d8" }));
  lamp.position.set(0, 0.95, 0.56);
  root.add(floor, rear, seat, front, bar, lamp);
  rider(root, shadows, "#3a3f47", "#f2c230");
  root.userData = { len: 0.85, wid: 0.4, lights: [] };
  return root;
}
export function makeMotorbike(shadows = true, color = "#c0392b") {
  const root = new Group();
  for (const z of [-0.68, 0.68]) {
    const w = wheel(0.3, 0.08, shadows);
    w.position.set(0, 0.36, z);
    root.add(w);
  }
  const tank = new Mesh(new CapsuleGeometry(0.17, 0.5, 4, 10), paint(color));
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 0.82, 0.12);
  tank.castShadow = shadows;
  const engine = new Mesh(new BoxGeometry(0.32, 0.32, 0.5), metal("#5a6068"));
  engine.position.set(0, 0.5, 0.05);
  const seat = new Mesh(new BoxGeometry(0.28, 0.08, 0.55), lam("#141414"));
  seat.position.set(0, 0.86, -0.36);
  const fork = new Mesh(new CylinderGeometry(0.03, 0.03, 0.8, 6), metal("#c9ced6"));
  fork.rotation.x = -0.4;
  fork.position.set(0, 0.7, 0.6);
  const bar = new Mesh(new CylinderGeometry(0.02, 0.02, 0.66, 6), metal("#2a2e35"));
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.08, 0.5);
  const lamp = new Mesh(new SphereGeometry(0.08, 10, 8), new MeshBasicMaterial({ color: "#fff6d8" }));
  lamp.position.set(0, 0.95, 0.72);
  root.add(tank, engine, seat, fork, bar, lamp);
  rider(root, shadows, "#1d1d1f", "#d0d4da");
  root.userData = { len: 1.05, wid: 0.45, lights: [] };
  return root;
}
export function makeSchoolCar(shadows = true) {
  const car = makeCar({ style: "kompakt", color: "#f2f2f0", shadows });
  const d = car.userData;
  const tex = schoolSign();
  const sign = new Mesh(new BoxGeometry(0.9, 0.24, 0.18), [lam("#e9a23b"), lam("#e9a23b"), lam("#e9a23b"), lam("#e9a23b"), new MeshBasicMaterial({ map: tex }), new MeshBasicMaterial({ map: tex })]);
  sign.rotation.y = Math.PI / 2;
  sign.position.set(0, 1.56, -0.1);
  car.children[0].add(sign);
  car.userData = d;
  return car;
}
let SCHOOL_TEX = null;
function schoolSign() {
  if (SCHOOL_TEX) return SCHOOL_TEX;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#e9a23b";
  x.fillRect(0, 0, 256, 64);
  x.fillStyle = "#111";
  x.font = "800 40px 'Barlow Condensed', Arial, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("FAHRSCHULE", 128, 34);
  SCHOOL_TEX = new CanvasTexture(c);
  SCHOOL_TEX.colorSpace = SRGBColorSpace;
  return SCHOOL_TEX;
}
export function makeTruck(shadows = true) {
  const root = new Group();
  const body = paint("#d8dde3");
  const cab = new Mesh(new BoxGeometry(2.4, 2.4, 2.0), paint("#e9a23b"));
  cab.position.set(0, 1.85, 3.4);
  cab.castShadow = shadows;
  const wind = new Mesh(new PlaneGeometry(2.1, 1.0), glass("#20303c"));
  wind.position.set(0, 2.45, 4.41);
  const box = new Mesh(new BoxGeometry(2.5, 2.8, 6.2), body);
  box.position.set(0, 2.05, -0.75);
  box.castShadow = shadows;
  box.receiveShadow = shadows;
  const chassis = new Mesh(new BoxGeometry(2.2, 0.35, 9.0), lam("#2a2e35"));
  chassis.position.set(0, 0.62, 0);
  root.add(cab, wind, box, chassis);
  for (const z of [3.2, -1.8, -3.2])
    for (const sx of [-1, 1]) {
      const w = wheel(0.48, 0.18, shadows);
      w.position.set(sx * 1.05, 0.5, z);
      root.add(w);
    }
  for (const sx of [-0.8, 0.8]) {
    const hl = new Mesh(new BoxGeometry(0.4, 0.18, 0.05), new MeshBasicMaterial({ color: "#fff6d8" }));
    hl.position.set(sx, 1.0, 4.42);
    root.add(hl);
  }
  const g2 = new Group();
  g2.add(root);
  g2.userData = { len: 4.6, wid: 1.3, lights: [] };
  return g2;
}
// Blick durch die Seitenfenster in den Bus (9 m Fensterband, 1,15 m hoch): Deckenlicht, gelbe Haltestangen
// und Haltegriffe, die Fenster der anderen Seite, Kopfstützen und Köpfe sitzender sowie stehende Fahrgäste.
// Vorher waren die Scheiben tagsüber schwarz und nachts eine flache cremefarbene Fläche.
function busInteriorTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const x = c.getContext("2d");
  let s = 4242;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // gegenüberliegende Fensterreihe (dunkel), Wandverkleidung darunter, Decke mit Lichtband
  const far = x.createLinearGradient(0, 10, 0, 104);
  far.addColorStop(0, "#3d4a58");
  far.addColorStop(1, "#26303b");
  x.fillStyle = far;
  x.fillRect(0, 0, 1024, 128);
  x.fillStyle = "#59636d";
  x.fillRect(0, 100, 1024, 28);
  for (let px = 40; px < 1024; px += 114) {
    x.fillStyle = "#1c2228";
    x.fillRect(px, 10, 7, 92);
  }
  x.fillStyle = "#d9dcdf";
  x.fillRect(0, 0, 1024, 10);
  x.fillStyle = "#fff6e0";
  x.fillRect(0, 3, 1024, 4);
  // Haltestange oben mit Griffen, senkrechte Stangen
  x.fillStyle = "#e3b23a";
  x.fillRect(0, 13, 1024, 3);
  for (let px = 18; px < 1024; px += 38) {
    x.fillStyle = "#2b2b2b";
    x.fillRect(px, 16, 2, 9);
    x.fillRect(px - 3, 25, 8, 5);
  }
  // Fahrgäste: stehend (Kopf, Hals, Oberkörper) oder sitzend (nur Kopf über der Kopfstütze)
  const hair = ["#2a1c14", "#14110f", "#6a4a2a", "#b08a52", "#8a8a8a"], skin = ["#e0b89a", "#c99a78", "#8a5a3a", "#f0cdb0"];
  const cloth = ["#2a3a5a", "#5a2a2a", "#3a4a3a", "#6a6a70", "#c8b89a", "#1f1f24"];
  const person = (px, headY, standing) => {
    const sk = skin[(R() * skin.length) | 0];
    if (standing) {
      x.fillStyle = cloth[(R() * cloth.length) | 0];
      x.beginPath();
      x.moveTo(px - 18, 128);
      x.lineTo(px - 15, headY + 20);
      x.quadraticCurveTo(px, headY + 12, px + 15, headY + 20);
      x.lineTo(px + 18, 128);
      x.fill();
      x.fillStyle = sk;
      x.fillRect(px - 4, headY + 6, 8, 10);
    }
    x.fillStyle = sk;
    x.beginPath();
    x.ellipse(px, headY, 9, 11, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = hair[(R() * hair.length) | 0];
    x.beginPath();
    x.ellipse(px, headY - 4, 10, 8, 0, Math.PI, 0);
    x.fill();
  };
  // Sitzreihen: Kopfstützen ragen unten ins Bild, auf manchen sitzt jemand
  for (let px = 30; px < 1000; px += 86) {
    const taken = R() < 0.45;
    x.fillStyle = "#26386a";
    x.beginPath();
    x.moveTo(px - 13, 128);
    x.lineTo(px - 12, 114);
    x.quadraticCurveTo(px, 106, px + 12, 114);
    x.lineTo(px + 13, 128);
    x.fill();
    x.fillStyle = "rgba(255,255,255,0.12)";
    x.fillRect(px - 9, 116, 18, 2);
    if (taken) person(px + 6, 112, false);
  }
  for (const px of [150, 470, 520, 800]) if (R() < 0.8) person(px + (R() - 0.5) * 30, 44 + R() * 8, true);
  // senkrechte Stangen vor den Fahrgästen
  for (let px = 92; px < 1024; px += 172) {
    x.fillStyle = "#e3b23a";
    x.fillRect(px, 13, 5, 115);
    x.fillStyle = "rgba(255,255,255,0.35)";
    x.fillRect(px + 1, 13, 1, 115);
  }
  // Licht von oben
  const l = x.createLinearGradient(0, 0, 0, 128);
  l.addColorStop(0, "rgba(255,248,230,0.18)");
  l.addColorStop(1, "rgba(0,0,0,0.18)");
  x.fillStyle = l;
  x.fillRect(0, 0, 1024, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Stadtbus (12 m): Karosserie mit gerundeten Dachkanten, Fensterband mit Pfosten, große
// Frontscheibe, zwei Doppeltüren rechts, Zielanzeige, Klimaanlage, Radläufe, Lichter
let BUS = null;
export function makeBusVehicle(shadows = true) {
  if (!BUS) {
    const L = 11.5, W = 2.5, H = 2.95, y0 = 0.32, r = 0.42;
    // Seitenprofil (z entlang der Länge, y hoch), extrudiert über die Breite
    const sh = new Shape();
    sh.moveTo(-L / 2, y0);
    sh.lineTo(L / 2 - 0.05, y0);
    sh.lineTo(L / 2, y0 + 0.5);
    sh.lineTo(L / 2 - 0.08, y0 + H - r);
    sh.quadraticCurveTo(L / 2 - 0.12, y0 + H, L / 2 - r - 0.1, y0 + H);
    sh.lineTo(-L / 2 + r, y0 + H);
    sh.quadraticCurveTo(-L / 2, y0 + H, -L / 2, y0 + H - r);
    sh.lineTo(-L / 2, y0);
    const bevel = 0.06;
    const body = new ExtrudeGeometry(sh, { depth: W - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
    body.translate(0, 0, -(W - bevel * 2) / 2);
    body.rotateY(-Math.PI / 2);
    // Fensterband (Seiten) mit Pfosten, Frontscheibe, Heckscheibe
    const winY = y0 + 1.45, winH = 1.15;
    const glassParts = [new BoxGeometry(W + 0.05, winH, L - 2.4).translate(0, winY + winH / 2, -0.55)];
    glassParts.push(new BoxGeometry(W - 0.25, H - 1.0, 0.06).rotateX(-0.06).translate(0, y0 + 0.75 + (H - 1.0) / 2, L / 2 - 0.02));
    glassParts.push(new BoxGeometry(W - 0.5, 0.9, 0.06).translate(0, winY + 0.55, -L / 2 + 0.01));
    const posts = [];
    for (let i = 0; i <= 8; i++) {
      const z = -L / 2 + 1.25 + i * ((L - 2.4) / 8) - 0.55 + 0.55;
      for (const sx of [-1, 1]) posts.push(new BoxGeometry(0.04, winH + 0.02, 0.09).translate(sx * (W / 2 + 0.035), winY + winH / 2, z - 0.55));
    }
    // Türen rechts (in Fahrtrichtung rechts = −x): vorn und Mitte, je zwei Glasflügel mit Rahmen
    const doors = [];
    const doorFrames = [];
    for (const dz of [L / 2 - 1.05, 0.2]) {
      doors.push(new BoxGeometry(0.03, 2.2, 1.25).translate(-W / 2 - 0.03, y0 + 1.15, dz));
      doorFrames.push(new BoxGeometry(0.05, 2.28, 0.06).translate(-W / 2 - 0.04, y0 + 1.15, dz));
      doorFrames.push(new BoxGeometry(0.05, 0.05, 1.3).translate(-W / 2 - 0.04, y0 + 2.27, dz));
    }
    // dunkle Teile: Schürze/Stoßfänger, Radläufe, Klimaanlage-Gitter
    const dark = [new BoxGeometry(W + 0.04, 0.28, L + 0.04).translate(0, y0 + 0.14, 0)];
    // Vorderachse hinter der Fronttür (langer Frontüberhang wie beim Stadtbus)
    for (const z of [2.95, -2.9]) for (const sx of [-1, 1]) dark.push(new BoxGeometry(0.06, 0.62, 1.25).translate(sx * (W / 2 + 0.01), y0 + 0.3, z));
    const roofParts = [new BoxGeometry(1.6, 0.32, 3.2).translate(0, y0 + H + 0.16, -1.2), new BoxGeometry(1.2, 0.18, 1.4).translate(0, y0 + H + 0.09, 3.0)];
    // Lichter
    const heads = [], tails = [];
    for (const sx of [-1, 1]) {
      heads.push(new BoxGeometry(0.42, 0.16, 0.05).translate(sx * (W / 2 - 0.35), y0 + 0.55, L / 2 + 0.01));
      tails.push(new BoxGeometry(0.16, 0.6, 0.05).translate(sx * (W / 2 - 0.15), y0 + 0.9, -L / 2 - 0.01));
    }
    // Zielanzeige (LED, orange) vorn und an der Seite
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 40;
    const x = c.getContext("2d");
    x.fillStyle = "#120b04";
    x.fillRect(0, 0, 256, 40);
    x.fillStyle = "#ffae2e";
    x.font = "700 28px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
    x.fillText("42", 10, 30);
    x.textAlign = "center";
    x.fillText("Rathaus · Park", 150, 30);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const sign = new PlaneGeometry(1.8, 0.28).translate(0, y0 + H - 0.28, L / 2 + 0.035);
    const ni = (g) => (g.index ? g.toNonIndexed() : g);
    const mg = (list) => mergeGeometries(list.map((g) => {
      const n = ni(g);
      if (n.attributes.uv) n.deleteAttribute("uv");
      return n;
    }));
    // Innenraum-Bild auf beiden Seiten knapp vor dem Fensterband (Türflügel liegen davor)
    const bandL = L - 2.4;
    const sideR = new PlaneGeometry(bandL, winH).rotateY(-Math.PI / 2).translate(-(W + 0.05) / 2 - 0.004, winY + winH / 2, -0.55);
    const sideL = new PlaneGeometry(bandL, winH).rotateY(Math.PI / 2).translate((W + 0.05) / 2 + 0.004, winY + winH / 2, -0.55);
    BUS = {
      side: mergeGeometries([sideR, sideL]),
      sideTex: busInteriorTexture(),
      body,
      glass: mg(glassParts),
      posts: mg([...posts, ...doorFrames]),
      doors: mg(doors),
      dark: mg(dark),
      roof: mg(roofParts),
      heads: mg(heads),
      tails: mg(tails),
      sign,
      tex,
    };
  }
  const B = BUS;
  const root = new Group();
  const add = (geo, mat, cast = false) => {
    const m = new Mesh(geo, mat);
    m.castShadow = cast && shadows;
    m.receiveShadow = shadows;
    m.userData.sharedGeo = true;
    root.add(m);
    return m;
  };
  add(B.body, paint("#f2c230"), true);
  // Scheiben liegen etwas vor dem Lack und sind fast deckend dunkel getönt (sonst scheint Gelb durch)
  // nachts innen beleuchtet: die Scheiben leuchten warm (Traffic stellt die Stärke ein)
  const winMat = glass("#16212b", { opacity: 0.96, transparent: false, emissive: "#ffe2a8", emissiveIntensity: 0 });
  add(B.glass, winMat, true);
  // getönte Seitenscheiben mit Blick ins Innere: tagsüber gedämpft hinter Spiegelungen, nachts beleuchtet
  const sideMat = new MeshStandardMaterial({ map: B.sideTex, color: "#6e7a86", roughness: 0.08, metalness: 0.45, envMapIntensity: 1.2, emissive: "#ffffff", emissiveMap: B.sideTex, emissiveIntensity: 0 });
  sideMat.userData.nightK = 0.85;
  add(B.side, sideMat);
  add(B.posts, lam("#1a1c20"), true);
  add(B.doors, glass("#22313c", { opacity: 0.95, transparent: false, emissive: "#ffe2a8", emissiveIntensity: 0 }), true);
  add(B.dark, lam("#2b2e33", { roughness: 0.8 }), true);
  add(B.roof, metal("#d9dde2", { roughness: 0.5 }), true);
  add(B.heads, new MeshStandardMaterial({ color: "#fffaf0", emissive: "#fff4d6", emissiveIntensity: 0.6 }), true);
  add(B.tails, new MeshStandardMaterial({ color: "#7a0c0c", emissive: "#ff2a1a", emissiveIntensity: 0.4 }), true);
  add(B.sign, new MeshBasicMaterial({ map: B.tex, toneMapped: false }));
  for (const z of [2.95, -2.9])
    for (const sx of [-1, 1]) {
      const w = wheel(0.5, 0.2, shadows);
      w.position.set(sx * 1.08, 0.52, z);
      root.add(w);
    }
  const g2 = new Group();
  g2.add(root);
  g2.userData = { len: 5.75, wid: 1.3, lights: [], interior: [winMat, sideMat, root.children[4].material] };
  return g2;
}
export function makeSchoolVehicle(model, shadows = true) {
  if (model === "roller") return makeScooter(shadows);
  if (model === "motorrad") return makeMotorbike(shadows);
  if (model === "lkw") return makeTruck(shadows);
  if (model === "bus") return makeBusVehicle(shadows);
  return makeSchoolCar(shadows);
}

// ---------------- Hund (folgt der Figur) ----------------
export function makeDog(shadows = true, color = "#9a6a3c") {
  // Mittelgroßer Hund aus runden Formen (vorher Kästen): Rumpf mit Brustkorb und Keulen, schräger Hals,
  // Kopf mit Stirn, sich verjüngender Schnauze, Nase und Schlappohren, Beine aus Ober- und Unterschenkel
  // mit Pfoten, gebogener Schwanz. Schnauze, Brust und Pfoten heller wie bei vielen echten Hunden.
  const root = new Group();
  const base = new Color(color);
  const fur = new MeshStandardMaterial({ color: base, roughness: 0.92 });
  const light = new MeshStandardMaterial({ color: base.clone().lerp(new Color("#f1e3c8"), 0.55), roughness: 0.92 });
  const snout = new MeshStandardMaterial({ color: base.clone().lerp(new Color("#e8d4b4"), 0.28), roughness: 0.9 });
  const dark = new MeshStandardMaterial({ color: base.clone().multiplyScalar(0.55), roughness: 0.9 });
  const nose = new MeshStandardMaterial({ color: "#1b1512", roughness: 0.35 });
  const M = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    return m;
  };
  const body = new Group();
  body.position.y = 0.42;
  const torso = M(new CapsuleGeometry(0.12, 0.34, 6, 14), fur, 0, 0.02, -0.01, 1, 1.08, 1);
  torso.rotation.x = Math.PI / 2;
  const chest = M(new SphereGeometry(0.145, 16, 12), fur, 0, 0.0, 0.19, 0.95, 1.12, 1);
  const brisket = M(new SphereGeometry(0.1, 12, 10), light, 0, -0.06, 0.25, 0.85, 1, 0.8);
  const haunch = M(new SphereGeometry(0.13, 14, 10), fur, 0, 0.03, -0.21, 1, 1.05, 1);
  // Hals schräg nach vorn (vom Brustkorb zum Kopf), nicht senkrecht
  const neck = M(new CapsuleGeometry(0.068, 0.1, 4, 12), fur, 0, 0.125, 0.335);
  neck.rotation.x = 0.94;
  const collar = M(new TorusGeometry(0.072, 0.013, 6, 18), new MeshStandardMaterial({ color: "#b8322a", roughness: 0.5 }), 0, 0.095, 0.3);
  collar.rotation.x = Math.PI / 2 + 0.94;
  // Kopf: Schädel, Schnauze (verjüngt nach vorn), Nase, Augen, Ohren
  const head = new Group();
  head.position.set(0, 0.2, 0.43);
  head.rotation.x = 0.12;
  const skull = M(new SphereGeometry(0.09, 16, 12), fur, 0, 0, 0, 0.92, 0.88, 1.05);
  const muzzle = M(new CylinderGeometry(0.036, 0.056, 0.115, 14), snout, 0, -0.034, 0.1);
  muzzle.rotation.x = Math.PI / 2;
  const jaw = M(new SphereGeometry(0.04, 10, 8), light, 0, -0.06, 0.1, 0.9, 0.5, 1.3);
  const nosetip = M(new SphereGeometry(0.022, 10, 8), nose, 0, -0.02, 0.16, 1.2, 0.9, 0.9);
  const eyes = [-1, 1].map((sd) => M(new SphereGeometry(0.014, 8, 6), nose, sd * 0.042, 0.022, 0.072));
  const ears = [-1, 1].map((sd) => {
    const e = M(new SphereGeometry(0.05, 10, 8), dark, sd * 0.074, -0.01, -0.01, 0.32, 1.15, 0.78);
    e.rotation.z = sd * 0.28;
    return e;
  });
  head.add(skull, muzzle, jaw, nosetip, ...eyes, ...ears);
  // Schwanz: Wedel-Gruppe (z) mit schräg nach oben gebogenem Schwanz
  const tail = new Group();
  tail.position.set(0, 0.08, -0.31);
  const tilt = new Group();
  tilt.rotation.x = -0.75;
  const t1 = M(new CapsuleGeometry(0.026, 0.12, 4, 8), fur, 0, 0.08, 0);
  const t2 = M(new CapsuleGeometry(0.02, 0.1, 4, 8), fur, 0, 0.2, -0.025);
  t2.rotation.x = -0.35;
  tilt.add(t1, t2);
  tail.add(tilt);
  body.add(torso, chest, brisket, haunch, neck, collar, head, tail);
  // Beine: Gelenk oben (Schulter/Hüfte), Ober- und Unterschenkel, Pfote
  const legs = [
    [-0.075, 0.2, false],
    [0.075, 0.2, false],
    [-0.08, -0.21, true],
    [0.08, -0.21, true],
  ].map(([x, z, rear]) => {
    const g = new Group();
    g.position.set(x, 0.37, z);
    const upper = M(new CapsuleGeometry(rear ? 0.052 : 0.042, 0.1, 4, 10), fur, 0, -0.08, rear ? -0.01 : 0);
    const lower = M(new CylinderGeometry(0.03, rear ? 0.04 : 0.036, 0.2, 10), fur, 0, -0.235, rear ? 0.012 : 0.004);
    const paw = M(new SphereGeometry(0.036, 10, 8), light, 0, -0.345, 0.018, 1, 0.62, 1.35);
    g.add(upper, lower, paw);
    root.add(g);
    return g;
  });
  root.add(body);
  root.userData = { legs, tail, body, len: 0.4, wid: 0.2 };
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = shadows;
      o.receiveShadow = false;
    }
  });
  return root;
}
