// =====================================================================
//  3D-Stadt · eigene Fahrzeuge: Modelle je Klasse (aus carmodel.js),
//  Polizeimotorräder, Begleitfahrzeug mit Blaulicht (Eskorte)
//  Spieleentwickler: Niyatim
// =====================================================================
import { Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, CapsuleGeometry, TorusGeometry, DoubleSide } from "three";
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
    plate: surface("#f2f2ec", { roughness: 0.5 }),
    shadow: new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.6, color: "#000000" }),
  };
  SHARED[t].shadow.map = blobTexture();
  SHARED[t].shadow.color.set("#ffffff");
  return SHARED[t];
}

let POLICE = null;
export function makeCar({ style = "kompakt", color = "#b8462e", shadows = true, blue = false, flags = false }) {
  const P = carParts(style, lodOf());
  const M = carMats();
  const root = new Group();
  const body = new Group();
  root.add(body);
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
  add(P.paint, pm);
  add(P.dark, M.dark);
  add(P.metal, M.metal);
  add(P.glass, M.glass, false);
  add(P.heads, M.head, false);
  add(P.tails, M.tail, false);
  add(P.plates, M.plate, false);
  const sh = new Mesh(P.shadow, M.shadow);
  sh.userData.sharedGeo = true;
  sh.renderOrder = 1;
  body.add(sh);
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
  root.userData = { lights, head: M.head, len: P.len, wid: P.wid, ownMats: own };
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
