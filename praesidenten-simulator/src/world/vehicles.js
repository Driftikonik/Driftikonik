// =====================================================================
//  3D-Stadt · eigene Fahrzeuge: Modelle je Klasse (aus carmodel.js),
//  Polizeimotorräder, Begleitfahrzeug mit Blaulicht (Eskorte)
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, Color, MeshBasicMaterial, MeshStandardMaterial, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, CapsuleGeometry, TorusGeometry, CircleGeometry, LatheGeometry, TubeGeometry, CatmullRomCurve3, Vector2, Vector3, DoubleSide, CanvasTexture, SRGBColorSpace, Shape, ExtrudeGeometry } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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
// Leinwand-Textur (Bus-Teile)
const busCanvas = (w, h, draw, { srgb = true } = {}) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
// Stahlfelge (22,5 Zoll) von außen: zehn Handlöcher, Nabe mit zehn Radmuttern, Radkappe
function busRimTexture() {
  return busCanvas(256, 256, (x) => {
    const g = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    g.addColorStop(0, "#e4e7ea");
    g.addColorStop(0.55, "#c3c8ce");
    g.addColorStop(0.86, "#9aa0a7");
    g.addColorStop(0.9, "#5d6268");
    g.addColorStop(0.94, "#b9bec4");
    g.addColorStop(1, "#7c8187");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      x.save();
      x.translate(128 + Math.cos(a) * 80, 128 + Math.sin(a) * 80);
      x.rotate(a);
      x.fillStyle = "#15171a";
      x.beginPath();
      x.ellipse(0, 0, 11, 17, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }
    x.fillStyle = "#a9aeb4";
    x.beginPath();
    x.arc(128, 128, 56, 0, Math.PI * 2);
    x.fill();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.31;
      x.fillStyle = "#6b7076";
      x.beginPath();
      x.arc(128 + Math.cos(a) * 43, 128 + Math.sin(a) * 43, 7.5, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#d9dde1";
      x.beginPath();
      x.arc(128 + Math.cos(a) * 43 - 1.5, 128 + Math.sin(a) * 43 - 1.5, 3.5, 0, Math.PI * 2);
      x.fill();
    }
    const cap = x.createRadialGradient(120, 120, 2, 128, 128, 30);
    cap.addColorStop(0, "#f2f4f6");
    cap.addColorStop(1, "#80868c");
    x.fillStyle = cap;
    x.beginPath();
    x.arc(128, 128, 28, 0, Math.PI * 2);
    x.fill();
  });
}
// Schriftzug auf dem Lack (freier Name), transparenter Grund
function busLettering(text, w, h, { color = "#2a2e33", weight = 700, size = 0.62 } = {}) {
  return busCanvas(w, h, (x) => {
    x.fillStyle = color;
    x.font = `${weight} ${Math.round(h * size)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    x.textBaseline = "middle";
    x.fillText(text, 4, h * 0.55, w - 8);
  });
}
// Lüftungsgitter der Motorklappe (Lamellen)
function busLouvreTexture() {
  return busCanvas(256, 96, (x) => {
    x.fillStyle = "#1b1d20";
    x.fillRect(0, 0, 256, 96);
    for (let i = 0; i < 12; i++) {
      const y = 4 + i * 7.6;
      const g = x.createLinearGradient(0, y, 0, y + 5);
      g.addColorStop(0, "#5b6066");
      g.addColorStop(1, "#2a2d31");
      x.fillStyle = g;
      x.fillRect(4, y, 248, 4.6);
    }
  });
}
// Rollstuhl-Piktogramm (öffentliches Hinweiszeichen) an der Mitteltür
function busAccessTexture() {
  return busCanvas(96, 96, (x) => {
    x.fillStyle = "#1f5fae";
    x.fillRect(0, 0, 96, 96);
    x.strokeStyle = "#ffffff";
    x.fillStyle = "#ffffff";
    x.lineWidth = 7;
    x.lineCap = "round";
    x.beginPath();
    x.arc(44, 18, 8, 0, Math.PI * 2);
    x.fill();
    x.beginPath();
    x.moveTo(42, 30);
    x.lineTo(40, 56);
    x.lineTo(64, 56);
    x.lineTo(72, 76);
    x.stroke();
    x.beginPath();
    x.moveTo(41, 42);
    x.lineTo(58, 42);
    x.stroke();
    x.lineWidth = 5;
    x.beginPath();
    x.arc(44, 62, 20, -0.35 * Math.PI, 1.05 * Math.PI);
    x.stroke();
  });
}
function busDisplay(text, num = "42", w = 512, h = 64) {
  return busCanvas(w, h, (x) => {
    x.fillStyle = "#0e0a05";
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#ffae2e";
    x.font = `700 ${Math.round(h * 0.72)}px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif`;
    x.textBaseline = "middle";
    x.fillText(num, h * 0.2, h * 0.55);
    if (text) {
      x.textAlign = "center";
      x.fillText(text, w * 0.58, h * 0.55, w * 0.78);
    }
    // LED-Raster: feine dunkle Linien
    x.fillStyle = "rgba(0,0,0,0.35)";
    for (let i = 0; i < w; i += 4) x.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 1);
  });
}
// Blick durch die Frontscheibe (Perspektive vom Gehweg aus): Armaturenbrett, Fahrer links in
// Fahrtrichtung (von vorn gesehen rechts) mit Lenkrad und Trennscheibe, Gang mit Lichtbändern,
// Sitzreihen, gelben Haltestangen, Fahrgästen und hinten die Heckscheibe
function busFrontTexture() {
  return busCanvas(512, 400, (x, w, h) => {
    let sd = 777;
    const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const k = 232, vx = 256, vy = 236, d0 = 6;
    const P = (X, Y, D) => {
      const s = d0 / (d0 + D);
      return [vx + X * s * k, vy - (Y - 1.6) * s * k];
    };
    const quad = (pts, fill) => {
      x.fillStyle = fill;
      x.beginPath();
      pts.forEach(([X, Y, D], i) => {
        const [a, b] = P(X, Y, D);
        i ? x.lineTo(a, b) : x.moveTo(a, b);
      });
      x.closePath();
      x.fill();
    };
    const DEP = 11;
    x.fillStyle = "#2b3139";
    x.fillRect(0, 0, w, h);
    // Decke, Boden, Seitenwände mit Fensterband
    quad([[-1.25, 2.45, 0], [1.25, 2.45, 0], [1.25, 2.45, DEP], [-1.25, 2.45, DEP]], "#b9bcc0");
    quad([[-1.25, 0.34, 0], [1.25, 0.34, 0], [1.25, 0.34, DEP], [-1.25, 0.34, DEP]], "#3c4046");
    quad([[-0.3, 0.341, 0], [0.3, 0.341, 0], [0.3, 0.341, DEP], [-0.3, 0.341, DEP]], "#4a4f56");
    for (const sx of [-1, 1]) {
      quad([[sx * 1.25, 0.34, 0], [sx * 1.25, 2.45, 0], [sx * 1.25, 2.45, DEP], [sx * 1.25, 0.34, DEP]], "#59636d");
      quad([[sx * 1.25, 1.12, 0], [sx * 1.25, 2.3, 0], [sx * 1.25, 2.3, DEP], [sx * 1.25, 1.12, DEP]], "#8fa3b3");
      for (let D = 0.6; D < DEP; D += 1.5) quad([[sx * 1.249, 1.12, D], [sx * 1.249, 2.3, D], [sx * 1.249, 2.3, D + 0.12], [sx * 1.249, 1.12, D + 0.12]], "#1c2228");
      // Lichtband an der Decke
      quad([[sx * 0.62, 2.449, 0], [sx * 0.48, 2.449, 0], [sx * 0.48, 2.449, DEP], [sx * 0.62, 2.449, DEP]], "#fff4da");
      // Gepäckablage / Werbeleiste über den Fenstern
      quad([[sx * 1.25, 2.3, 0], [sx * 1.05, 2.36, 0], [sx * 1.05, 2.36, DEP], [sx * 1.25, 2.3, DEP]], "#d7d9dc");
    }
    // Heckscheibe am Ende
    quad([[-1.0, 1.35, DEP], [1.0, 1.35, DEP], [1.0, 2.3, DEP], [-1.0, 2.3, DEP]], "#a9bccb");
    // Sitzreihen von hinten nach vorn (Rückenlehnen zum Betrachter sind Sitzflächen-Vorderseiten)
    const hair = ["#2a1c14", "#14110f", "#6a4a2a", "#b08a52", "#8a8a8a"], skin = ["#e0b89a", "#c99a78", "#8a5a3a", "#f0cdb0"];
    const head = (X, Y, D) => {
      const [a, b] = P(X, Y, D);
      const s = d0 / (d0 + D);
      x.fillStyle = skin[(R() * skin.length) | 0];
      x.beginPath();
      x.ellipse(a, b, 0.1 * s * k, 0.12 * s * k, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = hair[(R() * hair.length) | 0];
      x.beginPath();
      x.ellipse(a, b - 0.04 * s * k, 0.105 * s * k, 0.085 * s * k, 0, Math.PI, 0);
      x.fill();
    };
    for (let D = 10.2; D > 2.2; D -= 0.82) {
      for (const sx of [-1, 1]) {
        const x0 = sx * 0.32, x1 = sx * 1.2;
        quad([[x0, 0.78, D], [x1, 0.78, D], [x1, 1.32, D], [x0, 1.32, D]], "#26386a");
        quad([[x0, 1.26, D], [x1, 1.26, D], [x1, 1.32, D], [x0, 1.32, D]], "#3a4f8a");
        if (R() < 0.35) head(sx * (0.5 + R() * 0.5), 1.45, D + 0.3);
      }
    }
    // stehende Fahrgäste im Gang
    for (const D of [4.5, 7.5]) {
      if (R() < 0.7) {
        const X = (R() - 0.5) * 0.4;
        quad([[X - 0.2, 0.34, D], [X + 0.2, 0.34, D], [X + 0.18, 1.5, D], [X - 0.18, 1.5, D]], ["#2a3a5a", "#5a2a2a", "#3a4a3a", "#6a6a70"][(R() * 4) | 0]);
        head(X, 1.66, D);
      }
    }
    // gelbe Haltestangen
    for (const D of [1.6, 3.2, 5.4, 7.6]) for (const sx of [-1, 1]) {
      const s = d0 / (d0 + D);
      const [a, b0] = P(sx * 0.36, 0.34, D), [, b1] = P(sx * 0.36, 2.45, D);
      x.fillStyle = "#e3b23a";
      x.fillRect(a - 0.025 * s * k, b1, 0.05 * s * k, b0 - b1);
    }
    // Trennscheibe hinter dem Fahrer, Fahrersitz, Fahrer, Lenkrad
    quad([[0.32, 0.34, 1.3], [1.25, 0.34, 1.3], [1.25, 2.0, 1.3], [0.32, 2.0, 1.3]], "rgba(70,80,92,0.55)");
    quad([[0.55, 0.9, 1.05], [1.15, 0.9, 1.05], [1.12, 1.75, 1.1], [0.58, 1.75, 1.1]], "#1e2126");
    quad([[0.56, 1.0, 0.85], [1.14, 1.0, 0.85], [1.08, 1.46, 0.85], [0.62, 1.46, 0.85]], "#7f9fc2");
    quad([[0.78, 1.42, 0.86], [0.92, 1.42, 0.86], [0.92, 1.52, 0.86], [0.78, 1.52, 0.86]], "#c99a78");
    {
      const [a, b] = P(0.85, 1.64, 0.86);
      const s = d0 / (d0 + 0.86);
      x.fillStyle = "#c99a78";
      x.beginPath();
      x.ellipse(a, b, 0.1 * s * k, 0.125 * s * k, 0, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#2a1c14";
      x.beginPath();
      x.ellipse(a, b - 0.05 * s * k, 0.105 * s * k, 0.08 * s * k, 0, Math.PI, 0);
      x.fill();
      const [c, e] = P(0.85, 1.18, 0.45);
      const s2 = d0 / (d0 + 0.45);
      x.strokeStyle = "#101214";
      x.lineWidth = 0.045 * s2 * k;
      x.beginPath();
      x.ellipse(c, e, 0.22 * s2 * k, 0.07 * s2 * k, 0, 0, Math.PI * 2);
      x.stroke();
    }
    // Armaturenbrett quer vor der Scheibe, Fahrscheindrucker links
    quad([[-1.25, 0.34, 0.05], [1.25, 0.34, 0.05], [1.25, 1.12, 0.35], [-1.25, 1.06, 0.35]], "#1d2024");
    quad([[-1.25, 1.03, 0.3], [1.25, 1.09, 0.3], [1.25, 1.12, 0.35], [-1.25, 1.06, 0.35]], "#383d44");
    quad([[-0.75, 1.06, 0.4], [-0.45, 1.06, 0.4], [-0.45, 1.3, 0.42], [-0.75, 1.3, 0.42]], "#5b6168");
    quad([[0.62, 1.1, 0.34], [1.08, 1.12, 0.34], [1.08, 1.2, 0.36], [0.62, 1.18, 0.36]], "#0f2a3a");
    // Licht von oben, leichte Spiegelung oben auf der Scheibe
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,248,230,0.16)");
    g.addColorStop(0.6, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.25)");
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
}
// Stadtbus (12 m, seit 2.8): Karosserie mit gerundeten Dachkanten und ausgeschnittenen Radläufen
// (dunkles Radhaus dahinter), echte Busräder (Reifen mit Flanke, Stahlfelge mit Handlöchern und
// Radmuttern), tiefes Fensterband wie beim Niederflurbus mit Fahrerfenster, Front mit schwarz
// eingefasster Scheibe, LED-Zielanzeige, Scheinwerfern mit Tagfahrlicht, Blinkern, Wischern und
// Spiegeln an geschwungenen Armen, zwei Doppeltüren mit Rahmen, Mitteldichtung, Türknopf und
// Rollstuhl-Zeichen, Seitenzielanzeige, Schriftzug der (frei erfundenen) Verkehrsbetriebe,
// Rammschutzleisten und Seitenmarkierungsleuchten, Heck mit Motorklappe, Lüftungsgitter,
// Rückleuchten-Säulen, Liniennummer und Kennzeichen, Klimaanlage und Dachluken.
let BUS = null;
export function makeBusVehicle(shadows = true) {
  if (!BUS) {
    const L = 11.5, W = 2.5, H = 2.95, y0 = 0.32, r = 0.42;
    const AXF = 2.95, AXR = -2.9, WC = 0.49, AR = 0.64; // Achsen, Radmitte, Radlauf-Radius
    const aa = Math.asin((WC - y0) / AR);
    // Seitenprofil (z entlang der Länge, y hoch), extrudiert über die Breite; Unterkante mit Radläufen
    const sh = new Shape();
    sh.moveTo(-L / 2, y0);
    for (const zc of [AXR, AXF]) sh.absarc(zc, WC, AR, Math.PI + aa, -aa, true);
    sh.lineTo(L / 2 - 0.05, y0);
    sh.lineTo(L / 2, y0 + 0.5);
    sh.lineTo(L / 2 - 0.08, y0 + H - r);
    sh.quadraticCurveTo(L / 2 - 0.12, y0 + H, L / 2 - r - 0.1, y0 + H);
    sh.lineTo(-L / 2 + r, y0 + H);
    sh.quadraticCurveTo(-L / 2, y0 + H, -L / 2, y0 + H - r);
    sh.lineTo(-L / 2, y0);
    const bevel = 0.06;
    const body = new ExtrudeGeometry(sh, { depth: W - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
    body.translate(0, 0, -(W - bevel * 2) / 2);
    body.rotateY(-Math.PI / 2);
    const XS = W / 2; // Außenseite der Flanken
    // Front- und Heckfläche liegen wegen der Fase 6 cm weiter außen als das Profil
    const fz = (y) => (y < y0 + 0.5 ? L / 2 - 0.05 + (0.05 * (y - y0)) / 0.5 : L / 2 - (0.08 * (y - y0 - 0.5)) / (H - r - 0.5)) + bevel;
    const RZ = -L / 2 - bevel;
    // Fensterband (Seiten) tief wie beim Niederflurbus, Fahrerfenster links, Frontscheibe, Heckscheibe
    const winY = y0 + 0.8, winH = 1.52, bandL = L - 2.4, bandZ = -0.55;
    const glassParts = [new BoxGeometry(W + 0.05, winH, bandL).translate(0, winY + winH / 2, bandZ)];
    glassParts.push(new BoxGeometry(0.05, winH + 0.12, 1.3).translate(XS + 0.005, winY + (winH - 0.12) / 2, L / 2 - 1.08));
    glassParts.push(new BoxGeometry(W - 0.3, 1.72, 0.05).rotateX(-0.04).translate(0, 1.84, fz(1.84) + 0.008));
    glassParts.push(new BoxGeometry(W - 0.6, 0.86, 0.05).translate(0, 2.2, RZ - 0.02));
    // schwarze Einfassung der Scheiben (Siebdruckrand, Fensterpfosten), Türrahmen, Wischer, Spiegelarme
    const black = [];
    black.push(new BoxGeometry(W - 0.16, 2.12, 0.04).rotateX(-0.04).translate(0, 2.01, fz(2.01) - 0.004));
    black.push(new BoxGeometry(W - 0.46, 1.06, 0.04).translate(0, 2.22, RZ - 0.012));
    for (let i = 0; i <= 6; i++) {
      const z = bandZ - bandL / 2 + i * (bandL / 6);
      for (const sx of [-1, 1]) black.push(new BoxGeometry(0.03, winH + 0.02, i === 0 || i === 6 ? 0.08 : 0.12).translate(sx * (XS + 0.03), winY + winH / 2, z));
    }
    for (const sx of [-1, 1]) black.push(new BoxGeometry(0.035, 0.05, bandL + 0.04).translate(sx * (XS + 0.03), winY - 0.01, bandZ));
    black.push(new BoxGeometry(0.035, winH + 0.16, 0.08).translate(XS + 0.03, winY + (winH - 0.12) / 2, L / 2 - 0.42));
    // Türen rechts (in Fahrtrichtung rechts = −x): vorn und Mitte, je zwei Glasflügel mit Rahmen und Mitteldichtung
    const doors = [];
    const DOORS = [L / 2 - 1.05, 0.2];
    const dTop = 2.6, dBot = y0 + 0.06, dH = dTop - dBot, dY = (dTop + dBot) / 2;
    for (const dz of DOORS) {
      for (const s of [-1, 1]) doors.push(new BoxGeometry(0.03, dH - 0.06, 0.62).translate(-XS - 0.03, dY, dz + s * 0.325));
      black.push(new BoxGeometry(0.05, dH, 0.06).translate(-XS - 0.035, dY, dz - 0.65));
      black.push(new BoxGeometry(0.05, dH, 0.06).translate(-XS - 0.035, dY, dz + 0.65));
      black.push(new BoxGeometry(0.05, 0.06, 1.36).translate(-XS - 0.035, dTop, dz));
      black.push(new BoxGeometry(0.05, dH, 0.05).translate(-XS - 0.045, dY, dz)); // Mitteldichtung
      for (const s of [-1, 1]) {
        const cz = dz + s * 0.32;
        black.push(new BoxGeometry(0.045, 0.05, 0.56).translate(-XS - 0.04, dBot + 0.06, cz));
        black.push(new BoxGeometry(0.045, 0.05, 0.56).translate(-XS - 0.04, dTop - 0.06, cz));
        black.push(new BoxGeometry(0.045, 0.045, 0.56).translate(-XS - 0.04, 1.2, cz)); // Sprosse
        for (const e of [-1, 1]) black.push(new BoxGeometry(0.045, dH - 0.1, 0.045).translate(-XS - 0.04, dY, cz + e * 0.27));
      }
    }
    // Wischer (in Ruhestellung unten), Spiegel an geschwungenen Armen
    for (const sx of [-1, 1]) black.push(new BoxGeometry(0.9, 0.025, 0.03).rotateZ(sx * 0.16).translate(sx * 0.5, 1.12, fz(1.12) + 0.064));
    const mirrors = [];
    for (const sx of [-1, 1]) {
      const arm = new CatmullRomCurve3([new Vector3(sx * (XS - 0.08), 2.98, L / 2 - 0.2), new Vector3(sx * (XS + 0.1), 3.12, L / 2 + 0.11), new Vector3(sx * (XS + 0.2), 3.0, L / 2 + 0.36), new Vector3(sx * (XS + 0.21), 2.72, L / 2 + 0.4)]);
      black.push(new TubeGeometry(arm, 20, 0.024, 6, false));
      mirrors.push(new BoxGeometry(0.22, 0.44, 0.07).rotateY(sx * 0.18).translate(sx * (XS + 0.22), 2.48, L / 2 + 0.41));
    }
    // dunkle Teile: Stoßfänger vorn und hinten, Rammschutzleisten, Unterkante, Radhäuser (innen)
    const dark = [];
    dark.push(new BoxGeometry(W - 0.06, 0.36, 0.14).translate(0, y0 + 0.12, fz(y0 + 0.12) + 0.02));
    dark.push(new BoxGeometry(W - 0.06, 0.32, 0.14).translate(0, y0 + 0.1, RZ - 0.02));
    const archFree = (z0, z1, sx) => {
      // Abschnitte der Flanke zwischen Radläufen (und Türen auf der rechten Seite)
      const cuts = [[AXR - AR, AXR + AR], [AXF - AR, AXF + AR]];
      if (sx < 0) for (const dz of DOORS) cuts.push([dz - 0.68, dz + 0.68]);
      cuts.sort((a, b) => a[0] - b[0]);
      const out = [];
      let z = z0;
      for (const [a, b] of cuts) {
        if (a > z + 0.1) out.push([z, Math.min(a, z1)]);
        z = Math.max(z, b);
      }
      if (z1 > z + 0.1) out.push([z, z1]);
      return out;
    };
    for (const sx of [-1, 1])
      for (const [a, b] of archFree(-L / 2 + 0.08, L / 2 - 0.1, sx)) {
        dark.push(new BoxGeometry(0.03, 0.11, b - a).translate(sx * (XS + 0.012), 0.6, (a + b) / 2));
        dark.push(new BoxGeometry(0.02, 0.1, b - a).translate(sx * (XS + 0.004), y0 + 0.02, (a + b) / 2));
      }
    for (const zc of [AXR, AXF]) for (const sx of [-1, 1]) dark.push(new BoxGeometry(0.03, AR + WC - y0 + 0.1, AR * 2 + 0.1).translate(sx * 0.78, (y0 + WC + AR) / 2, zc));
    const liners = [];
    for (const zc of [AXR, AXF]) liners.push(new CylinderGeometry(AR - 0.065, AR - 0.065, W - 0.1, 24, 1, true, -aa - 0.14, Math.PI + 2 * aa + 0.28).rotateZ(Math.PI / 2).translate(0, WC, zc));
    const roofParts = [new RoundedBoxGeometry(1.7, 0.32, 3.4, 2, 0.07).translate(0, y0 + H + bevel + 0.12, -1.2), new RoundedBoxGeometry(1.1, 0.16, 1.2, 2, 0.05).translate(0, y0 + H + bevel + 0.04, 3.1), new BoxGeometry(0.8, 0.08, 0.8).translate(0, y0 + H + bevel + 0.02, 1.4)];
    // Lichter: Scheinwerfer (zwei runde LED-Linsen je Seite), Tagfahrlicht-Leiste, Blinker, Rückleuchten-Säulen
    const heads = [], tails = [], ambers = [], housings = [], reverse = [];
    for (const sx of [-1, 1]) {
      housings.push(new BoxGeometry(0.56, 0.24, 0.06).translate(sx * (XS - 0.38), 0.72, fz(0.72) + 0.02));
      for (const k of [0, 1]) heads.push(new CylinderGeometry(0.06, 0.06, 0.03, 16).rotateX(Math.PI / 2).translate(sx * (XS - 0.22 - k * 0.17), 0.75, fz(0.72) + 0.06));
      heads.push(new BoxGeometry(0.42, 0.028, 0.02).translate(sx * (XS - 0.36), 0.64, fz(0.72) + 0.06));
      ambers.push(new BoxGeometry(0.08, 0.16, 0.02).translate(sx * (XS - 0.06), 0.72, fz(0.72) + 0.06));
      housings.push(new BoxGeometry(0.24, 1.08, 0.06).translate(sx * (XS - 0.16), 1.0, RZ - 0.02));
      tails.push(new BoxGeometry(0.18, 0.42, 0.02).translate(sx * (XS - 0.16), 1.27, RZ - 0.055));
      ambers.push(new BoxGeometry(0.18, 0.2, 0.02).translate(sx * (XS - 0.16), 0.93, RZ - 0.055));
      reverse.push(new BoxGeometry(0.18, 0.14, 0.02).translate(sx * (XS - 0.16), 0.66, RZ - 0.055));
      // Seitenmarkierungsleuchten (orange) entlang der Unterkante
      for (const z of [-4.9, -1.2, 1.35, 4.9]) if (!(sx < 0 && DOORS.some((dz) => Math.abs(z - dz) < 0.75))) ambers.push(new BoxGeometry(0.02, 0.045, 0.1).translate(sx * (XS + 0.02), 0.44, z));
    }
    // Front: Zielanzeige hinter der Scheibe oben, Heck: Liniennummer, Seite: Anzeige hinter der Fronttür
    const signF = new PlaneGeometry(1.9, 0.26).rotateX(-0.04).translate(0, 2.86, fz(2.86) + 0.02);
    const signS = new PlaneGeometry(1.05, 0.2).rotateY(-Math.PI / 2).translate(-(W + 0.05) / 2 - 0.009, winY + winH - 0.2, 3.35);
    const signR = new PlaneGeometry(0.46, 0.22).rotateY(Math.PI).translate(0, 2.84, RZ - 0.003);
    const ni = (g) => (g.index ? g.toNonIndexed() : g);
    const mg = (list, keepUv = false) => mergeGeometries(list.map((g) => {
      const n = ni(g);
      if (!keepUv && n.attributes.uv) n.deleteAttribute("uv");
      return n;
    }));
    // Innenraum-Bild auf beiden Seiten knapp vor dem Fensterband (Türflügel liegen davor)
    const sideR = new PlaneGeometry(bandL, winH).rotateY(-Math.PI / 2).translate(-(W + 0.05) / 2 - 0.004, winY + winH / 2, bandZ);
    const sideL = new PlaneGeometry(bandL, winH).rotateY(Math.PI / 2).translate((W + 0.05) / 2 + 0.004, winY + winH / 2, bandZ);
    // Blick durch die Frontscheibe: Fahrer, Armaturenbrett, Gang mit Sitzreihen bis zur Heckscheibe
    const front = new PlaneGeometry(W - 0.3, 1.72).rotateX(-0.04).translate(0, 1.84, fz(1.84) + 0.036);
    // Schriftzüge auf dem Lack: Verkehrsbetriebe (frei erfunden), Wagennummer
    const letL = new PlaneGeometry(3.6, 0.3).rotateY(Math.PI / 2).translate(XS + 0.004, 0.93, -0.05);
    const letR = new PlaneGeometry(1.7, 0.26).rotateY(-Math.PI / 2).translate(-XS - 0.004, 0.93, -1.33);
    const numL = new PlaneGeometry(0.5, 0.2).rotateY(Math.PI / 2).translate(XS + 0.004, 0.84, 4.95);
    const numR = new PlaneGeometry(0.5, 0.2).rotateY(-Math.PI / 2).translate(-XS - 0.004, 0.93, -4.6);
    const numF = new PlaneGeometry(0.5, 0.2).translate(0, 0.8, fz(0.8) + 0.004);
    const louvre = new PlaneGeometry(1.7, 0.6).rotateY(Math.PI).translate(0, 0.95, RZ - 0.004);
    const lid = [new BoxGeometry(1.9, 0.025, 0.02).translate(0, 1.42, RZ - 0.005), new BoxGeometry(0.025, 0.95, 0.02).translate(-0.95, 0.96, RZ - 0.005), new BoxGeometry(0.025, 0.95, 0.02).translate(0.95, 0.96, RZ - 0.005)];
    const plate = new PlaneGeometry(0.52, 0.115).rotateY(Math.PI).translate(0, 0.42, RZ - 0.095);
    const access = new PlaneGeometry(0.2, 0.2).rotateY(-Math.PI / 2).translate(-XS - 0.05, 1.42, DOORS[1] + 0.32);
    const buttons = DOORS.map((dz) => new CylinderGeometry(0.035, 0.035, 0.02, 14).rotateZ(Math.PI / 2).translate(-XS - 0.01, 1.2, dz + 0.78));
    // Räder: Reifen (Drehprofil mit runder Flanke), Felgenschüssel, Felge
    const RT = 0.28, RR = 0.3;
    const prof = [[RR, -RT / 2 + 0.02], [RR + 0.03, -RT / 2], [WC - 0.06, -RT / 2], [WC - 0.015, -RT / 2 + 0.035], [WC, -RT / 2 + 0.08], [WC, RT / 2 - 0.08], [WC - 0.015, RT / 2 - 0.035], [WC - 0.06, RT / 2], [RR + 0.03, RT / 2], [RR, RT / 2 - 0.02]];
    const tire = new LatheGeometry(prof.map(([a, b]) => new Vector2(a, b)), 32).rotateZ(-Math.PI / 2);
    const rimFace = new CircleGeometry(RR, 28).rotateY(Math.PI / 2).translate(RT / 2 - 0.045, 0, 0);
    const rimBarrel = new CylinderGeometry(RR, RR, 0.05, 28, 1, true).rotateZ(Math.PI / 2).translate(RT / 2 - 0.02, 0, 0);
    BUS = {
      side: mergeGeometries([sideR, sideL]),
      sideTex: busInteriorTexture(),
      front,
      frontTex: busFrontTexture(),
      body,
      glass: mg(glassParts),
      black: mg(black),
      mirrors: mg(mirrors),
      doors: mg(doors),
      dark: mg(dark),
      liners: mg(liners),
      roof: mg(roofParts),
      heads: mg(heads),
      tails: mg(tails),
      ambers: mg(ambers),
      reverse: mg(reverse),
      housings: mg(housings),
      signF,
      signS,
      signR,
      letL,
      letR,
      nums: mergeGeometries([numL, numR, numF].map(ni)),
      louvre,
      lid: mg(lid),
      plate,
      access,
      buttons: mg(buttons),
      tire,
      rimFace,
      rimBarrel,
      wheelAt: [AXF, AXR].flatMap((z) => [-1, 1].map((sx) => [sx * (XS - 0.16), WC, z, sx])),
      tex: busDisplay("Rathaus · Park"),
      texS: busDisplay("Rathaus · Park", "42", 384, 64),
      texR: busDisplay("", "42", 128, 64),
      rimTex: busRimTexture(),
      letTexL: busLettering("Verkehrsbetriebe Kesselbach", 1024, 86),
      letTexR: busLettering("VB Kesselbach", 512, 78),
      numTex: busLettering("Wagen 17", 160, 64, { weight: 600, size: 0.56 }),
      louvreTex: busLouvreTexture(),
      accessTex: busAccessTexture(),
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
  const frontMat = sideMat.clone();
  frontMat.map = frontMat.emissiveMap = B.frontTex;
  frontMat.color.set("#7d8892");
  frontMat.userData.nightK = 0.6;
  add(B.front, frontMat);
  const blackMat = new MeshStandardMaterial({ color: "#0f1113", roughness: 0.35, metalness: 0.1 });
  add(B.black, blackMat, true);
  add(B.mirrors, new MeshStandardMaterial({ color: "#16181b", roughness: 0.3, metalness: 0.2 }), true);
  const doorMat = glass("#22313c", { opacity: 0.95, transparent: false, emissive: "#ffe2a8", emissiveIntensity: 0 });
  doorMat.userData.nightK = 0.12;
  add(B.doors, doorMat, true);
  add(B.dark, lam("#2b2e33", { roughness: 0.75 }), true);
  add(B.liners, lam("#111214", { roughness: 0.95, side: DoubleSide }));
  add(B.roof, metal("#d9dde2", { roughness: 0.45 }), true);
  add(B.housings, new MeshStandardMaterial({ color: "#0c0d0f", roughness: 0.15, metalness: 0.5 }));
  add(B.heads, new MeshStandardMaterial({ color: "#fffaf0", emissive: "#fff4d6", emissiveIntensity: 0.7, roughness: 0.1 }));
  add(B.tails, new MeshStandardMaterial({ color: "#7a0c0c", emissive: "#ff2a1a", emissiveIntensity: 0.45, roughness: 0.2 }));
  add(B.ambers, new MeshStandardMaterial({ color: "#a85a0a", emissive: "#ff9a1e", emissiveIntensity: 0.25, roughness: 0.2 }));
  add(B.reverse, new MeshStandardMaterial({ color: "#e8e8e4", roughness: 0.15, metalness: 0.2 }));
  add(B.signF, new MeshBasicMaterial({ map: B.tex, toneMapped: false }));
  add(B.signS, new MeshBasicMaterial({ map: B.texS, toneMapped: false }));
  add(B.signR, new MeshBasicMaterial({ map: B.texR, toneMapped: false }));
  const decal = (map) => new MeshStandardMaterial({ map, transparent: true, roughness: 0.35, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  add(B.letL, decal(B.letTexL));
  add(B.letR, decal(B.letTexR));
  add(B.nums, decal(B.numTex));
  add(B.louvre, lam("#ffffff", { map: B.louvreTex, roughness: 0.6 }));
  add(B.lid, lam("#8f7a1e", { roughness: 0.5 }));
  add(B.plate, lam("#ffffff", { map: plateTexture(), roughness: 0.45 }));
  add(B.access, new MeshStandardMaterial({ map: B.accessTex, roughness: 0.3 }));
  add(B.buttons, new MeshStandardMaterial({ color: "#2f9a5f", emissive: "#2fd17f", emissiveIntensity: 0.25, roughness: 0.3 }));
  const tireMat = lam("#1c1d20", { roughness: 0.88, side: DoubleSide });
  const rimMat = metal("#ffffff", { map: B.rimTex, roughness: 0.38 });
  const barrelMat = metal("#8d9298", { roughness: 0.5, side: DoubleSide });
  for (const [x, y, z, sx] of B.wheelAt) {
    const w = new Group();
    w.position.set(x, y, z);
    if (sx < 0) w.rotation.y = Math.PI;
    for (const [geo, mat] of [[B.tire, tireMat], [B.rimFace, rimMat], [B.rimBarrel, barrelMat]]) {
      const m = new Mesh(geo, mat);
      m.castShadow = shadows;
      m.receiveShadow = shadows;
      m.userData.sharedGeo = true;
      w.add(m);
    }
    root.add(w);
  }
  const g2 = new Group();
  g2.add(root);
  g2.userData = { len: 5.75, wid: 1.3, lights: [], interior: [winMat, sideMat, frontMat, doorMat] };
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
