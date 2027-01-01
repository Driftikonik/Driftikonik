// =====================================================================
//  3D-Stadt · Straßendetails
//  Gullydeckel, Hydranten, Briefkästen, Straßenschilder, Leuchtreklame,
//  geparkte Fahrräder an Bügeln. Instanziert, wo es viele gleiche gibt.
//  Spieleentwickler: Niyadim
// =====================================================================
import { InstancedMesh, Object3D, Mesh, Group, CylinderGeometry, LatheGeometry, TorusGeometry, BoxGeometry, SphereGeometry, PlaneGeometry, Vector2, Color, CanvasTexture, SRGBColorSpace, MeshBasicMaterial, DoubleSide } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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

export function buildStreetDetails(group, q, { isFree, lampPts = [], nightMats = null }) {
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

  // --- Briefkästen an Gebäuden (seit 2.8): Kasten mit abgerundeten Kanten und gewölbtem Dach,
  // Einwurfklappe mit Regenlippe, Aufschrift „BRIEFE“ mit Umschlag-Zeichen (frei erfunden),
  // weißes Leerungsschild, Schloss; auf einem Vierkantpfosten mit Fußplatte und Halteblech ---
  const mail = [];
  for (const id of ["rathaus", "sparkasse", "presse", "arzt", "markt", "vhs"]) {
    const b = L.byId[id];
    const d = L.door(b);
    mail.push([d.x + b.w * 0.33, d.z + (b.face || 1) * 0.5, b.face > 0 ? 0 : Math.PI]);
  }
  const yb = 0.8, hb = 0.54, wb = 0.44, db = 0.3;
  const mailBody = merge([
    new RoundedBoxGeometry(wb, hb, db, 3, 0.03).translate(0, yb + hb / 2, 0),
    new CylinderGeometry(db / 2, db / 2, wb - 0.01, 22, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, yb + hb - 0.002, 0),
    // Regenlippe über dem Einwurf
    new BoxGeometry(wb - 0.06, 0.028, 0.05).translate(0, yb + hb - 0.075, db / 2 + 0.015),
  ]);
  const mailDark = merge([
    new BoxGeometry(wb - 0.1, 0.03, 0.02).translate(0, yb + hb - 0.108, db / 2 + 0.004),
    new CylinderGeometry(0.018, 0.018, 0.02, 12).rotateX(Math.PI / 2).translate(wb / 2 - 0.07, yb + 0.08, db / 2 + 0.006),
  ]);
  const mailPost = merge([
    new BoxGeometry(0.07, yb + 0.05, 0.07).translate(0, (yb + 0.05) / 2, -0.02),
    new BoxGeometry(0.2, 0.012, 0.2).translate(0, 0.006, -0.02),
    new BoxGeometry(0.16, 0.24, 0.012).translate(0, yb + 0.02, -db / 2 - 0.006),
  ]);
  placeInst(group, mailBody, paint("#f0bf2a"), mail, { cast });
  placeInst(group, mailDark, surface("#17181a", { roughness: 0.5 }), mail, { cast: false });
  placeInst(group, mailPost, metal("#6d737a", { roughness: 0.45 }), mail, { cast });
  placeInst(group, new PlaneGeometry(wb - 0.06, hb - 0.16).translate(0, yb + (hb - 0.16) / 2 + 0.04, db / 2 + 0.002), surface("#ffffff", { map: mailFrontTexture(), transparent: true, alphaTest: 0.4, roughness: 0.5 }), mail, { cast: false });

  // --- Geldautomaten (seit 2.8): freistehende Außensäule aus Anthrazit und gebürstetem Stahl,
  // Leuchtkopf „GELDAUTOMAT“, Sichtschutz-Blenden und Dach über dem leicht geneigten Bildschirm
  // mit Softkeys, geneigtes PIN-Feld mit Farbtasten unter einer Abdeckung, Kartenschlitz mit grünem
  // Licht, Belegausgabe, Geldausgabe mit Verschluss, Kamera, Sockel. Bildschirm und Kopf leuchten nachts. ---
  for (const sp of L.STREET_SPOTS.filter((x) => x.kind === "atm")) {
    const g = atmUnit(cast, nightMats);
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

// Geldautomat als Gruppe (Ursprung am Boden, Front zeigt nach +z); auch in der SB-Zone der Sparkasse.
// nightMats: Kopf leuchtet nachts (draußen); ohne nightMats bleibt er unbeleuchtet.
let ATMTEX = null;
export function atmUnit(cast, nightMats = null) {
  ATMTEX ||= { screen: atmScreenTexture(), pad: atmPadTexture(), head: textTexture("GELDAUTOMAT", { w: 512, h: 96, size: 56, bg: "#c8261d", fg: "#ffffff", radius: 0, font: "Barlow Condensed" }) };
  const body = metal("#3a3f46", { roughness: 0.4, metalness: 0.75 });
  const steel = metal("#b7bcc2", { roughness: 0.28, metalness: 0.9 });
  const dark = surface("#141619", { roughness: 0.45 });
  const headMat = surface("#ffffff", { map: ATMTEX.head, emissive: "#ffffff", emissiveMap: ATMTEX.head, emissiveIntensity: 0, roughness: 0.4 });
  const redMat = surface("#c8261d", { roughness: 0.45, emissive: "#c8261d", emissiveIntensity: 0 });
  nightMats?.push(headMat, redMat);
  const screenMat = new MeshBasicMaterial({ map: ATMTEX.screen, color: "#c9d2dc" });
  const padMat = surface("#ffffff", { map: ATMTEX.pad, roughness: 0.35, metalness: 0.4 });
  const green = new MeshBasicMaterial({ color: "#3dff8a" });
  const g = new Group();
  const part = (geo, mat, x, y, z, sh = false) => {
    const m = new Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = sh && cast;
    m.receiveShadow = cast;
    g.add(m);
    return m;
  };
  part(new BoxGeometry(0.8, 0.1, 0.56), dark, 0, 0.05, 0);
  part(new RoundedBoxGeometry(0.72, 1.5, 0.5, 2, 0.025), body, 0, 0.85, 0, true);
  // Frontplatte aus gebürstetem Stahl
  part(new BoxGeometry(0.62, 1.02, 0.03), steel, 0, 1.06, 0.262);
  // Kopf mit Schrift vorn und seitlich rot
  part(new BoxGeometry(0.74, 0.2, 0.52), redMat, 0, 1.7, 0, true);
  part(new PlaneGeometry(0.7, 0.16), headMat, 0, 1.7, 0.2605);
  // Dach und Sichtschutz am Bildschirm
  part(new BoxGeometry(0.66, 0.035, 0.2), body, 0, 1.585, 0.36, true);
  for (const sx of [-1, 1]) part(new BoxGeometry(0.025, 0.56, 0.2), body, sx * 0.318, 1.31, 0.36, true);
  // Bildschirm im Rahmen, leicht nach hinten geneigt, links und rechts je vier Softkeys
  const bez = part(new BoxGeometry(0.42, 0.33, 0.02), dark, 0, 1.33, 0.285);
  bez.rotation.x = -0.12;
  const scr = part(new PlaneGeometry(0.3, 0.225), screenMat, 0, 1.333, 0.2965);
  scr.rotation.x = -0.12;
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
    const k = part(new BoxGeometry(0.03, 0.022, 0.012), steel, sx * 0.183, 1.42 - i * 0.055, 0.299 - (1.42 - i * 0.055 - 1.33) * 0.12);
    k.rotation.x = -0.12;
  }
  // Kamera über dem Bildschirm
  part(new SphereGeometry(0.012, 10, 8), dark, 0, 1.53, 0.282);
  // geneigtes Tastenfeld mit Abdeckung
  const shelf = part(new BoxGeometry(0.5, 0.03, 0.2), steel, 0, 1.0, 0.36);
  shelf.rotation.x = 0.42;
  const pad = part(new PlaneGeometry(0.2, 0.16), padMat, -0.05, 1.018, 0.365);
  pad.rotation.x = -Math.PI / 2 + 0.42;
  const hood = part(new BoxGeometry(0.26, 0.012, 0.11), body, -0.05, 1.1, 0.32);
  hood.rotation.x = 0.2;
  // Kartenschlitz mit grünem Licht, Belegausgabe
  part(new BoxGeometry(0.11, 0.05, 0.03), dark, 0.19, 1.1, 0.285);
  part(new BoxGeometry(0.09, 0.01, 0.005), green, 0.19, 1.118, 0.301);
  part(new BoxGeometry(0.1, 0.012, 0.004), dark, -0.19, 1.13, 0.2795);
  // Geldausgabe mit Verschluss
  part(new BoxGeometry(0.36, 0.08, 0.03), dark, 0, 0.82, 0.282);
  part(new BoxGeometry(0.32, 0.03, 0.006), steel, 0, 0.82, 0.299);
  // Sockelblende
  part(new BoxGeometry(0.64, 0.12, 0.012), dark, 0, 0.2, 0.256);
  return g;
}
// Briefkasten-Vorderseite: „BRIEFE“, Umschlag-Zeichen im Kreis (frei erfunden), weißes Leerungsschild
let MAILTEX = null;
function mailFrontTexture() {
  if (MAILTEX) return MAILTEX;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#1c1c1c";
  g.font = "700 40px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("BRIEFE", 128, 150);
  // Umschlag im Kreis
  g.lineWidth = 7;
  g.strokeStyle = "#1c1c1c";
  g.beginPath();
  g.arc(128, 88, 40, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 5;
  g.strokeRect(100, 70, 56, 38);
  g.beginPath();
  g.moveTo(100, 70);
  g.lineTo(128, 94);
  g.lineTo(156, 70);
  g.stroke();
  // Leerungsschild
  g.fillStyle = "#f7f7f2";
  g.fillRect(44, 182, 168, 66);
  g.strokeStyle = "#8a8a84";
  g.lineWidth = 2;
  g.strokeRect(44, 182, 168, 66);
  g.fillStyle = "#2a2a2a";
  g.font = "700 17px Arial, sans-serif";
  g.fillText("Leerung", 128, 198);
  g.font = "15px Arial, sans-serif";
  g.fillText("Mo–Fr 17:30", 128, 218);
  g.fillText("Sa 12:00", 128, 236);
  MAILTEX = new CanvasTexture(c);
  MAILTEX.colorSpace = SRGBColorSpace;
  return MAILTEX;
}
// Geldautomat: Startbildschirm und PIN-Feld
function atmScreenTexture() {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 240;
  const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 240);
  gr.addColorStop(0, "#1d4f8f");
  gr.addColorStop(1, "#0d2a52");
  g.fillStyle = gr;
  g.fillRect(0, 0, 320, 240);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.font = "700 34px Arial, sans-serif";
  g.fillText("Willkommen", 160, 66);
  g.font = "20px Arial, sans-serif";
  g.fillText("Bitte stecken Sie Ihre Karte ein", 160, 104);
  // Karte mit Pfeil
  g.fillStyle = "#e9eef5";
  g.fillRect(118, 130, 84, 54);
  g.fillStyle = "#d8a640";
  g.fillRect(130, 146, 18, 14);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.moveTo(230, 150);
  g.lineTo(258, 157);
  g.lineTo(230, 164);
  g.fill();
  g.font = "15px Arial, sans-serif";
  g.fillStyle = "#b9cbe3";
  g.fillText("Deutsch · English · Türkçe", 160, 218);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
function atmPadTexture() {
  const c = document.createElement("canvas");
  c.width = 200;
  c.height = 160;
  const g = c.getContext("2d");
  g.fillStyle = "#5b6066";
  g.fillRect(0, 0, 200, 160);
  const keys = ["1", "2", "3", "", "4", "5", "6", "", "7", "8", "9", "", "", "0", "", ""];
  const fn = [null, null, null, "#c62828", null, null, null, "#e0b020", null, null, null, "#2e8b3c", null, null, null, null];
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "700 20px Arial, sans-serif";
  for (let i = 0; i < 16; i++) {
    const x = 8 + (i % 4) * 47, y = 6 + Math.floor(i / 4) * 38;
    if (i >= 12 && i !== 13) continue;
    g.fillStyle = fn[i] || "#d5d9de";
    g.fillRect(x, y, 41, 32);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(x, y + 29, 41, 3);
    if (keys[i]) {
      g.fillStyle = "#222";
      g.fillText(keys[i], x + 20, y + 16);
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
