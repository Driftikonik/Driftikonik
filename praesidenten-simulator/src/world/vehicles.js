// =====================================================================
//  3D-Stadt · eigene Fahrzeuge: Modelle je Klasse, Polizeimotorräder,
//  Begleitfahrzeug mit Blaulicht (Eskorte der Präsidenten-Limousine)
//  Spieleentwickler: Niyatim
// =====================================================================
import { Group, Mesh, MeshLambertMaterial, MeshBasicMaterial, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, DoubleSide } from "three";
import { carGeometries } from "./traffic.js";

let G = null;
const geo = () => (G ||= carGeometries());
const STYLE = {
  kompakt: { sx: 0.95, sy: 0.98, sz: 0.88 },
  kombi: { sx: 1, sy: 1.03, sz: 1.08 },
  sedan: { sx: 1.03, sy: 0.96, sz: 1.12 },
  suv: { sx: 1.1, sy: 1.24, sz: 1.06 },
  sport: { sx: 1.06, sy: 0.78, sz: 1.05 },
  staat: { sx: 1.1, sy: 1.06, sz: 1.38 },
  police: { sx: 1, sy: 1, sz: 1.02 },
  van: { sx: 1.1, sy: 1.32, sz: 1.2 },
};
const lam = (c, x = {}) => new MeshLambertMaterial({ color: c, ...x });

export function makeCar({ style = "kompakt", color = "#b8462e", shadows = true, blue = false, flags = false }) {
  const g = geo();
  const S = STYLE[style] || STYLE.kompakt;
  const root = new Group();
  const body = new Group();
  body.scale.set(S.sx, S.sy, S.sz);
  root.add(body);
  const own = [];
  const add = (geom, mat, cast = true) => {
    const m = new Mesh(geom, mat);
    m.castShadow = cast && shadows;
    m.userData.sharedGeo = true;
    body.add(m);
    own.push(mat);
    return m;
  };
  add(g.body, lam(color));
  add(g.dark, lam("#161c25"));
  add(g.rims, lam(style === "staat" ? "#d6d9de" : "#c9ced6"));
  const head = new MeshBasicMaterial({ color: "#fff4d0" });
  add(g.heads, head, false);
  add(g.tails, new MeshBasicMaterial({ color: "#c0392b" }), false);
  const lights = [];
  if (blue) {
    const bar = new Mesh(new BoxGeometry(1.1, 0.12, 0.3), lam("#22252b"));
    bar.position.set(0, 1.5, -0.1);
    body.add(bar);
    for (const x of [-0.35, 0.35]) {
      const l = new Mesh(new BoxGeometry(0.34, 0.14, 0.28), new MeshBasicMaterial({ color: "#2f6bff" }));
      l.position.set(x, 1.6, -0.1);
      body.add(l);
      lights.push(l);
    }
  }
  if (flags) {
    // Standarten auf den vorderen Kotflügeln
    for (const x of [-0.78, 0.78]) {
      const pole = new Mesh(new CylinderGeometry(0.015, 0.015, 0.5, 5), lam("#d0d0d0"));
      pole.position.set(x, 1.05, 1.75);
      const fl = new Mesh(new PlaneGeometry(0.34, 0.22), lam("#e7c463", { side: DoubleSide }));
      fl.position.set(x + (x > 0 ? 0.17 : -0.17), 1.2, 1.75);
      fl.rotation.y = Math.PI / 2;
      const st = new Mesh(new PlaneGeometry(0.34, 0.07), lam("#2c4f9e", { side: DoubleSide }));
      st.position.copy(fl.position);
      st.position.y -= 0.02;
      st.position.x += x > 0 ? 0.001 : -0.001;
      st.rotation.y = Math.PI / 2;
      body.add(pole, fl, st);
    }
  }
  root.userData = { lights, head, len: 2.05 * S.sz, wid: 0.9 * S.sx };
  return root;
}

export function makeBike(shadows = true) {
  const root = new Group();
  const dark = lam("#1b1d22");
  const white = lam("#f1f3f5");
  const blue = lam("#2b55a8");
  for (const z of [-0.62, 0.62]) {
    const w = new Mesh(new CylinderGeometry(0.32, 0.32, 0.12, 14), dark);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.32, z);
    w.castShadow = shadows;
    root.add(w);
  }
  const frame = new Mesh(new BoxGeometry(0.36, 0.42, 1.25), white);
  frame.position.set(0, 0.72, 0);
  frame.castShadow = shadows;
  const stripe = new Mesh(new BoxGeometry(0.37, 0.1, 1.26), blue);
  stripe.position.set(0, 0.66, 0);
  const shield = new Mesh(new BoxGeometry(0.5, 0.36, 0.05), lam("#9fc4e6", { transparent: true, opacity: 0.6 }));
  shield.position.set(0, 1.08, 0.55);
  shield.rotation.x = -0.35;
  // Fahrer mit Helm
  const torso = new Mesh(new CylinderGeometry(0.2, 0.24, 0.62, 10), lam("#2d3e5c"));
  torso.position.set(0, 1.28, -0.12);
  torso.rotation.x = 0.25;
  torso.castShadow = shadows;
  const vest = new Mesh(new CylinderGeometry(0.215, 0.245, 0.3, 10), lam("#d8ff3a"));
  vest.position.set(0, 1.3, -0.12);
  vest.rotation.x = 0.25;
  const helmet = new Mesh(new SphereGeometry(0.18, 12, 10), white);
  helmet.position.set(0, 1.72, -0.02);
  helmet.castShadow = shadows;
  root.add(frame, stripe, shield, torso, vest, helmet);
  const lights = [];
  for (const x of [-0.12, 0.12]) {
    const l = new Mesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial({ color: "#2f6bff" }));
    l.position.set(x, 1.32, 0.62);
    root.add(l);
    lights.push(l);
  }
  root.userData = { lights, len: 0.9, wid: 0.35 };
  return root;
}

// Blaulicht blinken lassen
export function flashLights(obj, t, night) {
  const L = obj?.userData?.lights;
  if (!L) return;
  L.forEach((l, i) => {
    const on = Math.sin(t * 16 + i * Math.PI) > 0;
    l.material.color.setRGB(on ? 0.2 : 0.05, on ? 0.45 : 0.08, on ? 1 : 0.25 + night * 0.1);
  });
}
