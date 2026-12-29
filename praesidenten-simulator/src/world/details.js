// =====================================================================
//  3D-Stadt · Straßendetails
//  Gullydeckel, Hydranten, Briefkästen, Straßenschilder, Leuchtreklame,
//  geparkte Fahrräder an Bügeln. Instanziert, wo es viele gleiche gibt.
//  Spieleentwickler: Niyadim
// =====================================================================
import { InstancedMesh, Object3D, Mesh, Group, CylinderGeometry, LatheGeometry, TorusGeometry, BoxGeometry, SphereGeometry, PlaneGeometry, Vector2, Color, CanvasTexture, SRGBColorSpace, MeshBasicMaterial, DoubleSide } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, paint } from "./materials.js";
import { rng, textTexture } from "./textures.js";
import * as L from "./layout.js";
import { hasProp, placeProps } from "./props.js";

const merge = (list) => mergeGeometries(list.map((g) => {
  const c = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(c.attributes)) if (!["position", "normal"].includes(k)) c.deleteAttribute(k);
  return c;
}));
function placeInst(group, geo, mat, list, { cast = true, y = 0 } = {}) {
  if (!list.length) return null;
  const m = new InstancedMesh(geo, mat, list.length);
  const o = new Object3D();
  list.forEach(([x, z, ry = 0, s = 1], i) => {
    o.position.set(x, y, z);
    o.rotation.set(0, ry, 0);
    o.scale.setScalar(s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.castShadow = cast;
  m.receiveShadow = true;
  group.add(m);
  return m;
}
// Gussdeckel mit Rillenmuster
let MANHOLE = null;
function manholeTexture() {
  if (MANHOLE) return MANHOLE;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#3a3c40";
  x.beginPath();
  x.arc(64, 64, 63, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = "#55585e";
  x.lineWidth = 3;
  for (let r = 14; r < 60; r += 10) {
    x.beginPath();
    x.arc(64, 64, r, 0, Math.PI * 2);
    x.stroke();
  }
  for (let a = 0; a < 8; a++) {
    x.beginPath();
    x.moveTo(64, 64);
    x.lineTo(64 + Math.cos((a * Math.PI) / 4) * 60, 64 + Math.sin((a * Math.PI) / 4) * 60);
    x.stroke();
  }
  x.fillStyle = "#6a6d72";
  x.font = "bold 16px sans-serif";
  x.textAlign = "center";
  x.fillText("KESSELBACH", 64, 69);
  MANHOLE = new CanvasTexture(c);
  MANHOLE.colorSpace = SRGBColorSpace;
  return MANHOLE;
}

export function buildStreetDetails(group, q, { isFree, lampPts = [] }) {
  const cast = q.shadows;
  const R = rng(2468);
  const off = L.ROAD_W / 2;
  // --- Gullydeckel auf den Fahrbahnen ---
  const holes = [];
  for (const z of L.ROADS_Z) for (let x = -70; x <= 70; x += 23) holes.push([x + 4, z + (holes.length % 2 ? 1.6 : -1.6)]);
  for (const r of L.ROADS_X) for (let z = r.from + 10; z < r.to; z += 21) holes.push([r.x + (holes.length % 2 ? 1.6 : -1.6), z]);
  const mh = new CylinderGeometry(0.36, 0.36, 0.025, 20);
  placeInst(group, mh, metal("#ffffff", { map: manholeTexture(), roughness: 0.6, metalness: 0.7 }), holes, { cast: false, y: 0.04 });
  // Straßenabläufe (Gitter) am Bordstein
  const drains = [];
  for (const z of L.ROADS_Z) for (let x = -66; x <= 66; x += 18) for (const s of [-1, 1]) drains.push([x, z + s * (off - 0.25), 0]);
  placeInst(group, new BoxGeometry(0.7, 0.02, 0.32), metal("#2a2c30", { roughness: 0.5 }), drains, { cast: false, y: 0.04 });

  // --- Hydranten (rot, Drehkörper mit Abgängen) ---
  const hyd = merge([
    new LatheGeometry([[0.0, 0], [0.13, 0], [0.13, 0.06], [0.1, 0.08], [0.1, 0.62], [0.12, 0.66], [0.11, 0.72], [0.07, 0.8], [0.03, 0.84], [0, 0.85]].map(([a, b]) => new Vector2(a, b)), 14),
    new CylinderGeometry(0.045, 0.045, 0.34, 10).rotateZ(Math.PI / 2).translate(0, 0.5, 0),
    new CylinderGeometry(0.055, 0.055, 0.1, 10).rotateX(Math.PI / 2).translate(0, 0.46, 0.12),
  ]);
  const hydPts = [];
  for (const z of L.ROADS_Z) for (let x = -62; x <= 62; x += 31) {
    const zz = z + (hydPts.length % 2 ? 1 : -1) * (off + 0.55);
    if (isFree(x + 3, zz, 0.3)) hydPts.push([x + 3, zz, R() * 6]);
  }
  // ab „Mittel“: echter Hydrant (Poly Haven, CC0), sonst der gedrehte Ersatz
  if (hasProp("hydrant")) placeProps(group, "hydrant", hydPts, { cast });
  else placeInst(group, hyd, paint("#c0261d"), hydPts, { cast });

  // --- Briefkästen (gelb) an Gebäuden ---
  const box = merge([
    new BoxGeometry(0.42, 0.5, 0.3).translate(0, 1.0, 0),
    new CylinderGeometry(0.21, 0.21, 0.42, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(0, 1.25, 0),
    new CylinderGeometry(0.035, 0.035, 0.8, 8).translate(0, 0.4, -0.05),
  ]);
  const mail = [];
  for (const id of ["rathaus", "sparkasse", "presse", "arzt", "markt", "vhs"]) {
    const b = L.byId[id];
    const d = L.door(b);
    mail.push([d.x + b.w * 0.33, d.z + (b.face || 1) * 0.5, b.face > 0 ? 0 : Math.PI]);
  }
  placeInst(group, box, paint("#f2c230"), mail, { cast });

  // --- Geldautomaten (Stationen auf der Straße): Säule mit Bildschirm, Tastenfeld, rotem Kopf ---
  for (const sp of L.STREET_SPOTS.filter((x) => x.kind === "atm")) {
    const g = new Group();
    const body = new Mesh(new BoxGeometry(0.7, 1.55, 0.42), metal("#4a5058", { roughness: 0.35, metalness: 0.7 }));
    body.position.y = 0.775;
    body.castShadow = cast;
    const head = new Mesh(new BoxGeometry(0.72, 0.18, 0.44), surface("#d0261d", { roughness: 0.5 }));
    head.position.y = 1.64;
    const scr = new Mesh(new PlaneGeometry(0.4, 0.3), new MeshBasicMaterial({ color: "#bcdcff" }));
    scr.position.set(0, 1.25, 0.215);
    const pad = new Mesh(new BoxGeometry(0.34, 0.05, 0.16), metal("#2a2e33"));
    pad.position.set(0, 0.98, 0.27);
    const logo = new Mesh(new PlaneGeometry(0.6, 0.12), surface("#ffffff", { map: textTexture("GELDAUTOMAT", { w: 256, h: 52, size: 30, bg: "#d0261d", radius: 4 }) }));
    logo.position.set(0, 1.64, 0.225);
    g.add(body, head, scr, pad, logo);
    g.position.set(sp.x, 0.12, sp.z - (sp.face || 1) * 0.3);
    g.rotation.y = (sp.face || 1) > 0 ? 0 : Math.PI;
    group.add(g);
  }

  // --- Fahrräder an Bügeln ---
  const wheel = new TorusGeometry(0.33, 0.028, 6, 22).rotateY(Math.PI / 2);
  const bikeWheels = merge([wheel.clone().translate(0, 0.36, 0.52), wheel.clone().translate(0, 0.36, -0.52), new CylinderGeometry(0.012, 0.012, 0.62, 4).rotateX(Math.PI / 2).translate(0, 0.36, 0.52), new CylinderGeometry(0.012, 0.012, 0.62, 4).rotateX(Math.PI / 2).translate(0, 0.36, -0.52)]);
  const bikeFrame = merge([
    new CylinderGeometry(0.018, 0.018, 0.62, 6).rotateX(Math.PI / 2 - 0.3).translate(0, 0.62, 0.05),
    new CylinderGeometry(0.018, 0.018, 0.55, 6).rotateX(0.55).translate(0, 0.5, -0.24),
    new CylinderGeometry(0.018, 0.018, 0.5, 6).rotateX(-0.42).translate(0, 0.55, 0.32),
    new CylinderGeometry(0.016, 0.016, 0.52, 6).rotateX(Math.PI / 2 + 0.1).translate(0, 0.38, -0.27),
    new CylinderGeometry(0.014, 0.014, 0.5, 6).rotateZ(Math.PI / 2).translate(0, 0.98, 0.42),
    new BoxGeometry(0.11, 0.05, 0.24).translate(0, 0.9, -0.2),
  ]);
  const rack = merge([new TorusGeometry(0.4, 0.025, 6, 14, Math.PI).translate(0, 0.4, 0)]);
  const bikes = [], racks = [];
  for (const id of ["vhs", "jobcenter", "sparkasse", "kneipe", "arzt"]) {
    const b = L.byId[id];
    const base = L.door(b);
    for (let i = 0; i < 3; i++) {
      const x = base.x - b.w * 0.42 + i * 0.75, z = base.z + (b.face || 1) * 0.9;
      racks.push([x, z, 0]);
      if (R() < 0.75) bikes.push([x + 0.05, z, 0]);
    }
  }
  const bikeColors = ["#1f5fa8", "#c0392b", "#2c2c2c", "#3e8f5a"];
  const bm = placeInst(group, bikeFrame, metal("#ffffff", { roughness: 0.4, metalness: 0.6 }), bikes, { cast });
  bikes.forEach((_, i) => bm?.setColorAt(i, new Color(bikeColors[i % bikeColors.length])));
  placeInst(group, bikeWheels, surface("#1b1c1f", { roughness: 0.8 }), bikes, { cast });
  placeInst(group, rack, metal("#9aa0a8", { roughness: 0.35 }), racks, { cast });

  // --- Straßenschilder an Kreuzungen ---
  const NAMES = ["Hauptstraße", "Rathausplatz", "Parkallee", "Bahnhofstraße", "Lindenweg", "Kesselring", "Schulstraße", "Marktgasse", "Am See", "Goethestraße"];
  const signs = new Group();
  let n = 0;
  for (const k of L.CROSSINGS) {
    const x = k.x + off + 1.1, z = k.z + off + 1.1;
    const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 3.0, 8), metal("#7c8188", { roughness: 0.4 }));
    pole.position.set(x, 1.5, z);
    pole.castShadow = cast;
    signs.add(pole);
    for (let s = 0; s < 2; s++) {
      const name = NAMES[n++ % NAMES.length];
      const tex = textTexture(name, { w: 384, h: 80, size: 42, bg: "#1f4f9c", fg: "#ffffff", radius: 8 });
      const plate = new Mesh(new BoxGeometry(1.3, 0.27, 0.03), [metal("#1f4f9c"), metal("#1f4f9c"), metal("#1f4f9c"), metal("#1f4f9c"), surface("#ffffff", { map: tex, roughness: 0.4 }), surface("#ffffff", { map: tex, roughness: 0.4 })]);
      plate.position.set(x, 2.75 - s * 0.32, z);
      plate.rotation.y = s ? Math.PI / 2 : 0;
      signs.add(plate);
    }
  }
  group.add(signs);
}

// Leuchtreklame (Neonschrift) als Ausleger-Schild: dunkler Kasten mit Halter,
// Schrift auf beiden Seiten (nicht gespiegelt); nachts hell, tags blass
export function buildNeon(group, list) {
  const out = [];
  const boxMat = metal("#1b1d22", { roughness: 0.5, metalness: 0.6 });
  for (const { text, color, x, y, z, ry, w = 2.6 } of list) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const g = c.getContext("2d");
    g.font = "700 72px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.strokeRect(10, 10, 492, 108);
    g.shadowColor = color;
    g.shadowBlur = 20;
    g.fillStyle = color;
    g.fillText(text, 256, 66);
    g.shadowBlur = 0;
    g.fillStyle = "#ffffff";
    g.globalAlpha = 0.8;
    g.fillText(text, 256, 66);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: true });
    const h = w / 4;
    const sign = new Group();
    const box = new Mesh(new BoxGeometry(w * 1.02, h * 1.06, 0.08), boxMat);
    sign.add(box);
    for (const s of [1, -1]) {
      const m = new Mesh(new PlaneGeometry(w, h), mat);
      m.position.z = s * 0.045;
      if (s < 0) m.rotation.y = Math.PI;
      m.renderOrder = 3;
      sign.add(m);
    }
    // Halterung zur Wand
    // lokales +x zeigt zur Wand (ry = face · 90°)
    for (const yy of [h / 2 - 0.04, -h / 2 + 0.04]) {
      const arm = new Mesh(new CylinderGeometry(0.022, 0.022, 0.5, 6).rotateZ(Math.PI / 2), boxMat);
      arm.position.set(w / 2 + 0.24, yy, 0);
      sign.add(arm);
    }
    sign.position.set(x, y, z);
    sign.rotation.y = ry;
    group.add(sign);
    out.push(mat);
  }
  return out;
}
