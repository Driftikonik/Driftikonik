// =====================================================================
//  3D-Stadt · Stadtbau
//  Gebäude, Straßen, Gehwege, Laternen, Bänke, Brunnen, Plakate, Bäume, See.
// =====================================================================
import { buildTownhouses } from "./townhouses.js";
import { buildCourtyards, CY } from "./courtyards.js";
import { buildStation } from "./station.js";
import { STATION, inStation } from "../carlife.js";
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, CircleGeometry, RingGeometry, IcosahedronGeometry, ConeGeometry,
  CapsuleGeometry, TubeGeometry, Shape, ShapeGeometry, QuadraticBezierCurve3, CatmullRomCurve3, LatheGeometry, Vector2, Vector3, TorusGeometry, Matrix4, BufferGeometry, Float32BufferAttribute,
  MeshLambertMaterial, MeshBasicMaterial, InstancedMesh, Object3D, Color, DoubleSide, FrontSide, AdditiveBlending, CanvasTexture, SRGBColorSpace, RepeatWrapping,
} from "three";
import { surface, metal, paint, glass, nearFade, weathered } from "./materials.js";
import { columnGeometry, porticoTopGeometry } from "./columns.js";
import { woodDoor, DOOR_WOODS } from "./doors.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import * as L from "./layout.js";
import { facade, textTexture, posterTexture, rng, hash, glowTexture, beamTexture, washTexture, lampPoolTexture, lobbyTexture, paintWearTexture, mirrorConeTexture } from "./textures.js";
import { makeWaterMaterial, updateWater, makeWaterPBR, updateWaterPBR, makeFountainWater, updateFountainWater } from "./water.js";
import { pbrSet, pbrRepeat } from "./pbr.js";
import { MODELS } from "./models.js";
import { wind, buildForest, buildBushField, buildGrass, buildShore, makeDuck } from "./nature.js";
import { buildOutskirts } from "./outskirts.js";
import { vendingTexture, kioskTexture } from "./goods.js";
import { PAUSE } from "../needs.js";
import { streetBinGeometry } from "./streetbin.js";
import { buildStreetDetails, buildNeon } from "./details.js";
import { buildStreetProps } from "./streetprops.js";
import { WindowBatch, wallMaterial, placeWindows, gableRoof, hipRoof, gutters, parapet, shopWindow, shopGlow, roofDeckMaterial, roofTech } from "./architecture.js";

const lam = (c, x = {}) => surface(c, x);
// Regierungsbauten: Goldschrift auf Naturstein statt Leuchtkasten
const GOV = new Set(["bundestag", "praesidialamt", "rathaus", "ministerien"]);
const darker = (c, k) => "#" + new Color(c).multiplyScalar(k).getHexString();
const cWhite = new Color(1, 1, 1);

// Ladenlokale mit Schaufenstern im Erdgeschoss
const SHOPS = new Set(["getraenke", "markt", "kneipe", "autohaus", "sparkasse", "presse"]);
// Bauten mit großer Säulenhalle vor der Fassade und die Höhe ihres Unterbaus (drei Stufen à 0,22 m)
const COLONNADE = new Set(["bundestag", "praesidialamt"]);
const STYLOBATE = 0.66;
export const BUILDING_STYLE = {
  jobcenter: "glass", rathaus: "old", getraenke: "shop", markt: "shop", sparkasse: "glass", vhs: "classic", partei: "classic",
  kneipe: "classic", arzt: "classic", kiosk: "shop", presse: "glass", bundestag: "classic", ministerien: "glass", praesidialamt: "old", autohaus: "glass",
};
// Echte Fassaden (Fotoscans, Poly Haven CC0) und gedeckte Farben statt Pastell:
// [Fassadenart, Tönung]; Fenster, Gesimse und Dächer bleiben wie im Stil vorgesehen
const FACADE = {
  jobcenter: ["fbeton", "#e6e6e2"], sparkasse: ["fklinker", "#ffffff"], presse: ["fbeton", "#d8dadb"], ministerien: ["fsand", "#f4efe6"],
  autohaus: ["fbeton", "#f0f0ee"], vhs: ["fbrick", "#ffffff"], rathaus: ["fsand", "#ffffff"], bundestag: ["fsand", "#f6f2ea"],
  markt: ["fbrick", "#efe6e0"], getraenke: ["fbeton", "#ece6d4"],
};
const MUTED = { partei: "#d6ccb8", arzt: "#ebe7df", kiosk: "#dccaa6", praesidialamt: "#efebe2" };
// Walmdächer mit Gauben für die älteren Hauptgebäude (vorher alle flach wie Kartons)
const HIP = {
  rathaus: { pitch: 46, color: "#8c4f38", dormers: true, chimneys: 2 },
  praesidialamt: { pitch: 30, color: "#5f6368", dormers: true, chimneys: 2 },
  partei: { pitch: 40, color: "#545a62", dormers: true, chimneys: 1 },
  vhs: { pitch: 38, color: "#97503a", dormers: true, chimneys: 1 },
  arzt: { pitch: 34, color: "#7c4535", dormers: false, chimneys: 1 },
  sparkasse: { pitch: 34, color: "#6a2f27", dormers: false, chimneys: 1 },
};
const PITCHED = new Set(["kneipe", "home:eltern", "home:altbau", "home:villa", "home:zweizimmer", "home:sanierung", "home:eigenheim"]);

// Sandring um den See (liegt flach, y nach oben). Radien dicht am Wasser eng gesetzt,
// damit der nasse Streifen scharf genug ist. Farben werden mit der Sandtextur multipliziert.
function shoreRing(r, seg) {
  const RS = [-0.6, 0, 0.15, 0.32, 0.5, 0.75, 1.0, 1.3, 1.55, 1.8];
  const OUT = RS[RS.length - 1], R0 = r + 1.6;
  const pos = [], uv = [], col = [], idx = [];
  const wet = new Color(0.38, 0.36, 0.34), damp = new Color(0.68, 0.65, 0.62), dry = new Color(1, 1, 1), grass = new Color(0.7, 0.8, 0.55);
  const c = new Color();
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const edge = 0.45 * Math.sin(a * 5 + 1.3) + 0.25 * Math.sin(a * 11 + 0.4) + 0.14 * Math.sin(a * 23 + 2.1);
    const wetW = 0.5 + 0.16 * Math.sin(a * 7 + 0.5) + 0.07 * Math.sin(a * 19);
    for (const d0 of RS) {
      // nur der äußere Teil wird verschoben: Uferlinie am Wasser bleibt, der Graswand-Rand franst aus
      const d = d0 <= 0.5 ? d0 : 0.5 + (d0 - 0.5) * (1 + edge / (OUT - 0.5));
      const rr = r + d, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      pos.push(x, 0, z);
      uv.push((x / R0 + 1) / 2, (-z / R0 + 1) / 2);
      const k = d0 / OUT;
      if (d <= wetW) c.copy(wet);
      else if (d <= wetW + 0.3) c.copy(wet).lerp(damp, (d - wetW) / 0.3);
      else if (k < 0.72) c.copy(damp).lerp(dry, Math.min(1, (d - wetW - 0.3) / 0.35));
      else c.copy(dry).lerp(grass, (k - 0.72) / 0.28);
      c.multiplyScalar(0.94 + 0.08 * Math.sin(a * 37 + d0 * 9));
      col.push(c.r, c.g, c.b);
    }
  }
  const n = RS.length;
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < n - 1; j++) {
      const p0 = i * n + j, p1 = p0 + 1, q0 = p0 + n, q1 = q0 + 1;
      idx.push(p0, q0, p1, p1, q0, q1); // gegen den Uhrzeigersinn von oben: Normale zeigt nach oben
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Haltestellenschild: gelbe Scheibe, grüner Rand, grünes H
let HSIGN = null;
function haltestelleTexture() {
  if (HSIGN) return HSIGN;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#13873e";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#f2c618";
  g.beginPath();
  g.arc(128, 128, 112, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#13873e";
  g.font = "bold 170px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("H", 128, 136);
  HSIGN = new CanvasTexture(c);
  HSIGN.colorSpace = SRGBColorSpace;
  return HSIGN;
}
// Fahnenmotive (frei erfunden, keine echten Hoheitszeichen):
//  stadt      – Stadt Kesselbach: Gold über Rot, in der Mitte ein Wappenschild mit schwarzem Kessel über blauen Wellen
//  republik   – Bundestag/Ministerien: Gold mit breitem blauem Mittelstreifen, weiß abgesetzt
//  praesident – Standarte des Präsidialamts: Blau mit goldenem Rand und goldenem Stern
const FLAGS = new Map();
function flagTexture(kind) {
  if (FLAGS.has(kind)) return FLAGS.get(kind);
  const W = 512, H = 308;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  const shield = (cx, cy, s) => {
    g.save();
    g.translate(cx, cy);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(-50, -60);
    g.lineTo(50, -60);
    g.lineTo(50, 5);
    g.quadraticCurveTo(50, 50, 0, 68);
    g.quadraticCurveTo(-50, 50, -50, 5);
    g.closePath();
    g.fillStyle = "#f4f1e8";
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = "#2a2a2a";
    g.stroke();
    g.clip();
    // Kessel: bauchiger Topf mit Rand, Henkelbügel und drei Füßen
    g.fillStyle = "#1e1e1e";
    g.beginPath();
    g.ellipse(0, -8, 30, 24, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(-34, -34, 68, 8);
    for (const fx of [-18, 0, 18]) g.fillRect(fx - 3, 12, 6, 12);
    g.lineWidth = 5;
    g.strokeStyle = "#1e1e1e";
    g.beginPath();
    g.arc(0, -34, 26, Math.PI, 0);
    g.stroke();
    // Bach: zwei blaue Wellenlinien
    g.strokeStyle = "#2c5fa8";
    g.lineWidth = 7;
    for (const wy of [38, 52]) {
      g.beginPath();
      for (let xx = -56; xx <= 56; xx += 2) {
        const yy = wy + Math.sin(xx * 0.16) * 4;
        if (xx === -56) g.moveTo(xx, yy);
        else g.lineTo(xx, yy);
      }
      g.stroke();
    }
    g.restore();
  };
  if (kind === "stadt") {
    g.fillStyle = "#d9a934";
    g.fillRect(0, 0, W, H / 2);
    g.fillStyle = "#a3262a";
    g.fillRect(0, H / 2, W, H / 2);
    shield(W / 2, H / 2 - 4, 1.55);
  } else if (kind === "praesident") {
    g.fillStyle = "#d6b24a";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#24427f";
    g.fillRect(22, 22, W - 44, H - 44);
    g.fillStyle = "#e3bf55";
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 30 : 74;
      g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + 6 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  } else {
    g.fillStyle = "#deb13c";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#f4f1e8";
    g.fillRect(0, H * 0.3, W, H * 0.4);
    g.fillStyle = "#22427c";
    g.fillRect(0, H * 0.34, W, H * 0.32);
  }
  // Stoffstruktur: feine Webfäden und leichte Helligkeitsschwankung
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const n = ((x % 3 === 0 ? -7 : 0) + (y % 3 === 0 ? -5 : 0) + (Math.sin(x * 0.05 + y * 0.013) * 4)) | 0;
      d[i] = Math.max(0, d[i] + n);
      d[i + 1] = Math.max(0, d[i + 1] + n);
      d[i + 2] = Math.max(0, d[i + 2] + n);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  FLAGS.set(kind, tex);
  return tex;
}

// Ampel (lokal: Signalgeber schaut nach +z, Mast im Ursprung). Teile für getrennte Materialien:
// pole (Stahl), head (schwarz: Kammern, Schuten, Tafel, Schellen), rim (weißer Tafelrand),
// lens (ein Glas, je Lampe instanziert) und lampY (Höhen der drei Gläser: rot, gelb, grün)
function trafficLightGeometry(q) {
  const seg = q.name === "niedrig" ? 8 : 14;
  const clean = (g) => {
    const h = g.index ? g.toNonIndexed() : g;
    h.deleteAttribute("uv");
    return h;
  };
  const pole = [];
  const shaft = new CylinderGeometry(0.055, 0.065, 3.6, seg);
  shaft.translate(0, 1.8, 0);
  pole.push(shaft);
  const foot = new CylinderGeometry(0.095, 0.11, 0.28, seg);
  foot.translate(0, 0.14, 0);
  pole.push(foot);
  const cap = new CylinderGeometry(0.03, 0.065, 0.06, seg);
  cap.translate(0, 3.63, 0);
  pole.push(cap);
  const mw = 0.3, mh = 0.3, md = 0.2, zc = 0.2, y0 = 2.62;
  const lampY = [0, 1, 2].map((j) => y0 + (2.5 - j) * mh);
  const head = [];
  for (let j = 0; j < 3; j++) {
    const yc = lampY[j];
    const box = new BoxGeometry(mw, mh - 0.012, md);
    box.translate(0, yc, zc);
    head.push(box);
    // Blende vorne mit runder Öffnung: Ring um das Glas
    const ring = new RingGeometry(0.1, 0.135, seg);
    ring.translate(0, yc, zc + md / 2 + 0.002);
    head.push(ring);
    // Schute: halbe Röhre über dem oberen Glasrand, nach vorne offen
    const visor = new CylinderGeometry(0.128, 0.128, 0.17, seg, 1, true, -Math.PI / 2, Math.PI);
    visor.rotateX(-Math.PI / 2);
    visor.translate(0, yc, zc + md / 2 + 0.085);
    head.push(visor);
  }
  // Kontrasttafel hinter den Kammern, zwei Schellen zum Mast
  const pw = 0.5, ph = 3 * mh + 0.2, pz = zc - md / 2 - 0.012;
  const plate = new BoxGeometry(pw, ph, 0.014);
  plate.translate(0, y0 + 1.5 * mh, pz);
  head.push(plate);
  for (const yy of [y0 + 0.35 * mh, y0 + 2.65 * mh]) {
    const arm = new BoxGeometry(0.06, 0.05, pz - 0.05);
    arm.translate(0, yy, (pz + 0.05) / 2);
    head.push(arm);
    const clamp = new CylinderGeometry(0.07, 0.07, 0.05, seg, 1, true);
    clamp.translate(0, yy, 0);
    head.push(clamp);
  }
  // weißer Rand der Tafel (vier Leisten, knapp vor der Tafel)
  const rim = [];
  const b = 0.035, rz = pz + 0.009;
  for (const s of [-1, 1]) {
    const v = new BoxGeometry(b, ph, 0.004);
    v.translate(s * (pw / 2 - b / 2), y0 + 1.5 * mh, rz);
    rim.push(v);
    const hb = new BoxGeometry(pw - 2 * b, b, 0.004);
    hb.translate(0, y0 + 1.5 * mh + s * (ph / 2 - b / 2), rz);
    rim.push(hb);
  }
  const lens = new CircleGeometry(0.1, seg);
  lens.translate(0, 0, zc + md / 2 + 0.001);
  return {
    pole: mergeGeometries(pole.map(clean)),
    head: mergeGeometries(head.map(clean)),
    rim: mergeGeometries(rim.map(clean)),
    lens,
    lampY,
  };
}

// Fußgängerampel (seit 2.8; lokal: schaut nach +z, Mast im Ursprung): zwei quadratische Kammern
// (oben rot, unten grün) mit U-Schuten und zwei Schellen, unter der Autoampel. Dazu der gelbe
// Anforderungstaster in Griffhöhe (eigene Geometrie, ebenfalls lokal nach +z).
function pedLightGeometry(q) {
  const seg = q.name === "niedrig" ? 8 : 12;
  const clean = (g) => {
    const h = g.index ? g.toNonIndexed() : g;
    h.deleteAttribute("uv");
    return h;
  };
  const mw = 0.24, mh = 0.24, md = 0.15, zc = 0.18;
  const lampY = [2.33, 2.08];
  const head = [];
  for (const yc of lampY) {
    head.push(new BoxGeometry(mw, mh - 0.01, md).translate(0, yc, zc));
    head.push(new BoxGeometry(mw - 0.02, 0.008, 0.09).translate(0, yc + mh / 2 - 0.02, zc + md / 2 + 0.045));
    for (const s of [-1, 1]) head.push(new BoxGeometry(0.008, mh * 0.55, 0.09).translate(s * (mw / 2 - 0.015), yc + mh * 0.2, zc + md / 2 + 0.045));
  }
  for (const yy of [2.0, 2.41]) {
    head.push(new BoxGeometry(0.05, 0.04, zc - md / 2 - 0.05).translate(0, yy, (zc - md / 2 + 0.05) / 2));
    head.push(new CylinderGeometry(0.068, 0.068, 0.04, seg, 1, true).translate(0, yy, 0));
  }
  const lens = new PlaneGeometry(0.19, 0.19).translate(0, 0, zc + md / 2 + 0.002);
  const btn = [new BoxGeometry(0.13, 0.27, 0.09).translate(0, 1.05, 0.11)];
  for (const yy of [0.96, 1.14]) btn.push(new CylinderGeometry(0.068, 0.068, 0.035, seg, 1, true).translate(0, yy, 0));
  const btnFace = new PlaneGeometry(0.1, 0.23).translate(0, 1.05, 0.157);
  return { head: mergeGeometries(head.map(clean)), lens, lampY, btn: mergeGeometries(btn.map(clean)), btnFace };
}
// Sinnbild im Glas: stehende Figur (rot) oder gehende Figur (grün) auf schwarzem Grund
function pedSignTexture(walk, col) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#0a0b0c";
  x.fillRect(0, 0, 128, 128);
  x.fillStyle = col;
  x.strokeStyle = col;
  x.lineCap = "round";
  x.lineJoin = "round";
  x.beginPath();
  x.arc(walk ? 66 : 64, 22, 11, 0, Math.PI * 2);
  x.fill();
  const line = (w, pts) => {
    x.lineWidth = w;
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.stroke();
  };
  if (!walk) {
    line(18, [[64, 44], [64, 76]]);
    line(9, [[53, 44], [47, 78]]);
    line(9, [[75, 44], [81, 78]]);
    line(10, [[58, 80], [57, 116]]);
    line(10, [[70, 80], [71, 116]]);
  } else {
    line(16, [[64, 42], [60, 74]]);
    line(8, [[61, 46], [46, 62], [40, 78]]);
    line(8, [[64, 46], [78, 60], [86, 74]]);
    line(9, [[60, 76], [46, 96], [36, 114]]);
    line(9, [[60, 76], [72, 96], [86, 112]]);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
// Vorderseite des Anforderungstasters: Feld „Signal kommt“ (aus), Drucktaste, Pfeil zum Überweg
function pedButtonTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 148;
  const x = c.getContext("2d");
  x.fillStyle = "#f2c200";
  x.fillRect(0, 0, 64, 148);
  x.fillStyle = "#161718";
  x.fillRect(6, 8, 52, 40);
  x.fillStyle = "#5c4f1c";
  x.font = "700 11px Arial, sans-serif";
  x.textAlign = "center";
  x.fillText("SIGNAL", 32, 25);
  x.fillText("KOMMT", 32, 40);
  x.fillStyle = "#2a2b2d";
  x.beginPath();
  x.arc(32, 80, 15, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#d9dadc";
  x.beginPath();
  x.arc(32, 80, 11, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#1a1b1c";
  x.beginPath();
  x.moveTo(14, 124);
  x.lineTo(40, 124);
  x.lineTo(40, 116);
  x.lineTo(52, 128);
  x.lineTo(40, 140);
  x.lineTo(40, 132);
  x.lineTo(14, 132);
  x.closePath();
  x.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// Bodenstrahler vor den Regierungsbauten: Erdspieß mit Grundplatte, U-Bügel mit Stellschrauben und ein
// rundes Strahlergehäuse mit Kühlrippen, das schräg nach oben zur Fassade zeigt (lokal Richtung -z).
// Zwei Materialgruppen: 0 = Gehäuse, 1 = Glas
function floodlightGeometry(q) {
  const seg = q.name === "hoch" || q.name === "ultra" ? 16 : 10;
  const body = [];
  const plate = new CylinderGeometry(0.09, 0.1, 0.025, seg);
  plate.translate(0, 0.0125, 0);
  body.push(plate);
  const post = new CylinderGeometry(0.018, 0.018, 0.09, 8);
  post.translate(0, 0.07, 0);
  body.push(post);
  // U-Bügel: Quersteg und zwei Wangen
  const yoke = new BoxGeometry(0.2, 0.014, 0.04);
  yoke.translate(0, 0.115, 0);
  body.push(yoke);
  for (const s of [-1, 1]) {
    const cheek = new BoxGeometry(0.012, 0.12, 0.04);
    cheek.translate(s * 0.094, 0.175, 0);
    body.push(cheek);
    const knob = new CylinderGeometry(0.016, 0.016, 0.02, 10);
    knob.rotateZ(Math.PI / 2);
    knob.translate(s * 0.11, 0.2, 0);
    body.push(knob);
  }
  // Gehäuse entlang der Strahlrichtung: hinten Kühlrippen, vorne ein leicht überstehender Blendring
  const len = 0.2, r = 0.075;
  const head = [];
  const can = new CylinderGeometry(r, r * 0.92, len, seg, 1, true);
  head.push(can);
  const back = new CylinderGeometry(r * 0.92, r * 0.92, 0.01, seg);
  back.translate(0, -len / 2, 0);
  head.push(back);
  for (let k = 0; k < 4; k++) {
    const fin = new CylinderGeometry(r * 1.12, r * 1.12, 0.008, seg);
    fin.translate(0, -len / 2 + 0.02 + k * 0.022, 0);
    head.push(fin);
  }
  const bezel = new CylinderGeometry(r * 1.1, r * 1.06, 0.022, seg, 1, true);
  bezel.translate(0, len / 2 - 0.004, 0);
  head.push(bezel);
  const lip = new RingGeometry(r * 0.86, r * 1.1, seg);
  lip.rotateX(-Math.PI / 2);
  lip.translate(0, len / 2 + 0.007, 0);
  head.push(lip);
  const lens = new CircleGeometry(r * 0.86, seg);
  lens.rotateX(-Math.PI / 2);
  lens.translate(0, len / 2 + 0.002, 0);
  // Kopf um 35° aus der Senkrechten zur Fassade (-z) neigen, Drehpunkt zwischen den Wangen
  const tilt = (g) => {
    g.rotateX(-0.62);
    g.translate(0, 0.2, 0);
    return g;
  };
  const strip = (g) => (g.index ? g.toNonIndexed() : g);
  const housing = mergeGeometries([...body, ...head.map(tilt)].map((g) => {
    const h = strip(g);
    h.deleteAttribute("uv");
    return h;
  }));
  const glassPart = strip(tilt(lens));
  glassPart.deleteAttribute("uv");
  return mergeGeometries([housing, glassPart], true);
}

export class City {
  constructor(scene, { quality, housing, showcase = false }) {
    this.scene = scene;
    this.q = quality;
    this.colliders = [];
    this.markers = [];
    this.flags = [];
    this.nightMats = [];
    this.ducks = [];
    this.group = new Group();
    scene.add(this.group);
    this.windows = new WindowBatch(quality);
    this.shopLights = [];
    this.buildGround();
    this.buildRoads();
    for (const b of L.BUILDINGS) if (b.id !== "home" && !b.spot) this.buildBuilding(b);
    // Tankstelle Kessel-Tank (vor den Häuserzeilen, damit dort kein Haus und kein Hof entsteht)
    const SR = STATION.rect;
    this.pavedRects.push([(SR.x0 + SR.x1) / 2, (SR.z0 + SR.z1) / 2, SR.x1 - SR.x0, SR.z1 - SR.z0]);
    this.station = buildStation(this);
    // Häuserzeilen an den Straßen (vor den Fenstern, damit sie im selben Satz landen)
    this.townhouses = buildTownhouses(this);
    // Höfe: Vorplätze, Wege, Hof-Parkplätze, Hecken statt durchgehender Wiese
    this.courtyards = buildCourtyards(this);
    this.windows.build(this.group, quality.shadows);
    this.homeHousing = null;
    this.setHome(housing);
    this.buildLake();
    this.buildFountains();
    this.buildTrees();
    this.buildLamps();
    this.buildBenches();
    this.buildMarkers();
    this.buildPosters();
    this.buildTrafficLights();
    this.buildBusStops();
    this.buildBins();
    this.buildParking();
    this.buildBushes();
    this.buildJetty();
    // Stadtrand: Vorstadt, Landstraßen, Felder und Hügel statt eines runden Waldrings (Insel-Eindruck)
    this.outskirts = buildOutskirts(this, { showcase });
    // Straßendetails dürfen auf Gehwege, aber nicht in Häuser, Kreuzungen oder Laternen
    buildStreetDetails(this.group, this.q, { isFree: (x, z, pad) => this.propFree(x, z, pad), nightMats: this.nightMats });
    // echte Gegenstände (ab „Mittel“): Kästen, Pflanzkästen, Café-Tische, Höfe, Park
    this.streetProps = showcase ? null : buildStreetProps(this);
    this.neonMats = buildNeon(this.group, this.neonList());
    // 3D-Gras zuletzt, wenn alle Hindernisse bekannt sind
    // (in der Titel-Kulisse aus 34 m Höhe unsichtbar – dort weglassen)
    this.grass = showcase ? null : buildGrass(this.group, this.q, (x, z) => this.grassFree(x, z));
    this.castAll();
  }
  // Stadtmöbel, Brunnen, Poller, Schilder …: alles Undurchsichtige über ~0,5 m wirft Schatten
  // (nur Stufe hoch; „mittel“ behält die bisherige Auswahl). Ausgenommen: Waldring am Horizont.
  castAll() {
    if (!this.q.shadows || this.q.name !== "hoch") return;
    this.group.traverse((o) => {
      if (!o.isMesh || o.castShadow) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial || m.alphaTest > 0 || m.blending !== 1) return;
      const t = o.geometry.type;
      if (t === "PlaneGeometry" || t === "CircleGeometry" || t === "RingGeometry") return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      const sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
      if (sy < 0.3 || Math.max(sx, sz) > 60 || Math.max(sx, sy, sz) < 0.5) return;
      o.castShadow = true;
    });
  }
  // PBR-Material aus prozeduralen Karten (Niedrig: nur Farbkarte, Lambert)
  pmat(kind, rx, ry, extra = {}) {
    const size = this.q.tex >= 512 ? 512 : this.q.tex >= 256 ? 256 : 128;
    const set = pbrRepeat(pbrSet(kind, size), rx, ry);
    const { color = "#ffffff", ...rest } = extra;
    const m = this.q.name === "niedrig" ? surface(color, { map: set.map }) : surface(color, { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, ...rest });
    // Straßenbeläge werden bei Regen nass: dunkler und spiegelnd
    if (["asphalt", "paving", "concrete"].includes(kind)) (this.wetMats ||= []).push({ m, base: m.color.clone() });
    return m;
  }
  // Fahrbahn-Verschleiß im Shader: dunklere Reifenspuren, Ölstreifen in Spurmitte,
  // heller Staub am Bordstein, Flickstellen (ohne zusätzliche Geometrie).
  // Seit 2.7: Flicken mit unregelmäßigem Rand und Teernaht, geteerte Risse (Mittelnaht, Querrisse,
  // auf „Mittel“/„Hoch“ auch feine Rissnetze), Schmutz in der Rinne, großflächige Tönung;
  // abgefahrene Reifenspuren glänzen etwas mehr (Teer nicht: er sähe in der Sonne sonst wie eine weiße Linie aus).
  roadWear(m, axis, edge) {
    const W = L.ROAD_W.toFixed(1);
    const fine = this.q.name !== "niedrig";
    const wetU = (this.wetU ||= { value: 0 });
    // Laternen, die sich nachts auf der nassen Fahrbahn spiegeln (update() wählt die nächsten)
    const glintP = (this.lampGlintP ||= { value: Array.from({ length: 8 }, () => new Vector3(0, -100, 0)) });
    const glintK = (this.lampGlintK ||= { value: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uRoadEdge = { value: edge };
      sh.uniforms.uWet = wetU;
      sh.uniforms.uRainT = wind;
      sh.uniforms.uLampP = glintP;
      sh.uniforms.uLampK = glintK;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vRP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRP = (modelMatrix * vec4(transformed, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
        varying vec2 vRP;
        uniform float uRoadEdge;
        uniform float uWet;
        uniform float uRainT;
        uniform vec3 uLampP[8];
        uniform float uLampK;
        float rdH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float rdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rdH(i), rdH(i + vec2(1.0, 0.0)), f.x), mix(rdH(i + vec2(0.0, 1.0)), rdH(i + vec2(1.0, 1.0)), f.x), f.y); }
        // Linie der Breite w um d = 0, geglättet; in der Ferne (Linie schmaler als ein Pixel) blendet sie aus statt zu flimmern
        float rdLine(float d, float w) { float aa = fwidth(d) + 1e-5; return clamp((w - abs(d)) / aa + 0.5, 0.0, 1.0) * clamp(2.0 * w / aa, 0.0, 1.0); }`
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
        float acr = ${axis === "x" ? "vRP.y" : "vRP.x"} - uRoadEdge;
        float alg = ${axis === "x" ? "vRP.x" : "vRP.y"};
        float tr = exp(-pow((acr - 1.2) / 0.3, 2.0)) + exp(-pow((acr - 2.8) / 0.3, 2.0)) + exp(-pow((acr - 5.2) / 0.3, 2.0)) + exp(-pow((acr - 6.8) / 0.3, 2.0));
        float oil = exp(-pow((acr - 2.0) / 0.22, 2.0)) + exp(-pow((acr - 6.0) / 0.22, 2.0));
        float rim = min(acr, ${W} - acr);
        float edg = 1.0 - smoothstep(0.0, 0.7, rim);
        float wv = 0.5 + 0.5 * sin(alg * 0.37 + acr * 0.9) * sin(alg * 0.11);
        // großflächig: ältere (hellere) und neuere (dunklere) Abschnitte
        diffuseColor.rgb *= 0.92 + 0.16 * (rdN(vRP * 0.035) * 0.6 + rdN(vRP * 0.11) * 0.4);
        diffuseColor.rgb *= 1.0 - 0.09 * clamp(tr, 0.0, 1.0) * (0.7 + 0.3 * wv);
        diffuseColor.rgb *= 1.0 - 0.06 * clamp(oil, 0.0, 1.0) * wv;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.1, 1.04), edg * 0.55);
        // Rinne am Bordstein: Schmutz, Sand und Laubreste, streifig
        float dirt = (1.0 - smoothstep(0.04, 0.32, rim)) * (0.45 + 0.55 * rdN(vec2(alg * 1.3, acr * 6.0)));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.75, 0.68), dirt * 0.75);
        // Flickstellen: 5 × 2 m-Felder, jedes zehnte geflickt, Rand gewellt, ringsum Teernaht
        vec2 cell = vec2(floor(alg / 5.0), floor(acr / 2.0));
        float h = rdH(cell);
        vec2 lp = vec2(fract(alg / 5.0) * 5.0, fract(acr / 2.0) * 2.0);
        vec2 pc = vec2(2.5 + (rdH(cell + 3.1) - 0.5) * 1.2, 1.0 + (rdH(cell + 5.7) - 0.5) * 0.3);
        vec2 hs = vec2(1.1 + rdH(cell + 1.9) * 0.9, 0.55 + rdH(cell + 8.3) * 0.3);
        vec2 qd = abs(lp - pc) - hs;
        float sd = max(qd.x, qd.y) + (rdN(vRP * 2.3) - 0.5) * 0.12;
        float isP = step(0.9, h);
        float patchM = isP * (1.0 - smoothstep(-0.01, 0.01, sd));
        diffuseColor.rgb *= 1.0 + patchM * (fract(h * 7.13) < 0.5 ? -0.17 : 0.06);
        float seal = isP * rdLine(sd, 0.035);
        // Mittelnaht zwischen den Fahrstreifen, stellenweise mit Teer vergossen
        seal = max(seal, rdLine(acr - ${W} * 0.5 + (rdN(vec2(alg * 0.6, 3.1)) - 0.5) * 0.18, 0.022) * step(0.42, rdN(vec2(alg * 0.04, 7.0))));
        // Querrisse etwa alle 9 m, nicht überall und nicht über die ganze Breite
        float tc = floor(alg / 9.0), th = rdH(vec2(tc, 5.3));
        float tx = alg - (tc * 9.0 + 1.0 + th * 7.0) + (rdN(vec2(acr * 0.9, tc)) - 0.5) * 0.35;
        seal = max(seal, rdLine(tx, 0.02) * step(0.55, th) * step(0.25, rim) * step(rdN(vec2(acr * 0.35, tc * 2.0)), 0.72));
        ${fine ? `// feine Risse in einzelnen Zonen: Höhenlinien eines längs gestreckten Rauschens (laufen meist
        // längs der Fahrbahn), mit feiner Zacken-Oktave statt glatter Schleifen
        vec2 cp = vec2(alg * 0.32, acr * 1.15);
        float iso = rdN(cp) * 0.55 + rdN(cp * 2.3 + 4.1) * 0.27 + rdN(vRP * 6.1) * 0.18 - 0.5;
        seal = max(seal, rdLine(iso, 0.011) * smoothstep(0.64, 0.76, rdN(vRP * 0.07 + 17.0)) * step(0.35, rim) * 0.85);` : ""}
        diffuseColor.rgb *= 1.0 - 0.5 * seal;
        // Pfützen bei Regen (seit 2.7): in Mulden, an der Rinne und in den Spurrinnen; je nasser,
        // desto größer. Darin steht Wasser: dunkler, spiegelglatt, mit Regenringen.
        float pudd = 0.0;
        if (uWet > 0.01) {
          float pk = rdN(vRP * 0.21) * 0.6 + rdN(vRP * 0.63 + 9.0) * 0.4 + 0.26 * (1.0 - smoothstep(0.05, 0.7, rim)) + 0.07 * clamp(tr, 0.0, 1.0);
          float thr = 0.93 - 0.19 * uWet;
          pudd = smoothstep(thr, thr + 0.025, pk) * smoothstep(0.0, 0.5, uWet);
          // vollgesogener, dunklerer Rand um jede Pfütze
          float soak = smoothstep(thr - 0.07, thr, pk) * (1.0 - pudd) * smoothstep(0.0, 0.5, uWet);
          diffuseColor.rgb *= (1.0 - 0.45 * pudd) * (1.0 - 0.18 * soak);
        }`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
        roughnessFactor *= 1.0 - 0.14 * clamp(tr, 0.0, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.035, pudd);`
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
        if (pudd > 0.0) {
          // Wasser ist glatt (keine Asphaltkörnung), Tropfen schlagen Ringe
          vec2 g = vec2(0.0);
          for (int i = 0; i < 2; i++) {
            // zwei versetzte Raster, damit sich Ringe überlappen dürfen
            vec2 rp = vRP * 2.2 + float(i) * vec2(0.5, 0.37);
            vec2 rc = floor(rp);
            float hh = rdH(rc + 0.37 + float(i) * 5.1);
            float tt = uRainT * (0.7 + 0.5 * hh) + hh * 13.1;
            // jeder Tropfen fällt an eine neue Stelle der Zelle, ist verschieden groß, und nicht in jedem Takt fällt einer
            float hc = rdH(rc + floor(tt) * 1.618 + 2.7);
            vec2 ctr = rc + 0.2 + 0.6 * vec2(hc, fract(hc * 7.31));
            float ph = fract(tt), rad = ph * (0.3 + 0.35 * fract(hc * 3.7));
            vec2 dv = rp - ctr;
            float dd = length(dv);
            float ring = sin((dd - rad) * 46.0) * (1.0 - ph) * (1.0 - smoothstep(0.0, 0.1, abs(dd - rad))) * step(0.3, fract(hc * 11.3));
            g += dv / max(dd, 1e-3) * ring;
          }
          vec3 nw = (viewMatrix * vec4(g.x * 0.26, 0.0, g.y * 0.26, 0.0)).xyz;
          normal = normalize(mix(normal, nonPerturbedNormal, pudd) + nw * pudd);
        }`
        )
        .replace(
          "#include <lights_fragment_maps>",
          `#include <lights_fragment_maps>
        // stehendes Wasser spiegelt den Himmel wie ein Spiegel (Asphalt nur matt)
        #if defined( RE_IndirectSpecular )
        radiance *= 1.0 + 2.2 * pudd;
        #endif`
        )
        .replace(
          "#include <opaque_fragment>",
          `// Nachts im Regen spiegeln sich die Laternen als Lichtstreifen: quer zur Blickrichtung schmal,
        // zum Betrachter hin lang gezogen (nasser, rauer Asphalt); in Pfützen kurz und scharf wie im Spiegel.
        if (uLampK * uWet > 0.01) {
          vec3 rP = vec3(vRP.x, 0.0, vRP.y);
          vec3 rI = normalize(rP - cameraPosition);
          vec2 rh = normalize(rI.xz);
          float re = -rI.y;
          float gl = 0.0;
          for (int i = 0; i < 8; i++) {
            vec3 ld = uLampP[i] - rP;
            float dl = length(ld);
            vec3 ln = ld / dl;
            float side = pow(max(dot(rh, normalize(ln.xz)), 0.0), mix(2600.0, 9000.0, pudd));
            float de = re - ln.y;
            gl += side * exp(-de * de / mix(0.13, 0.014, pudd)) / (1.0 + dl * dl * 0.012);
          }
          outgoingLight += vec3(1.0, 0.78, 0.45) * gl * uLampK * uWet * mix(1.0, 2.2, pudd);
        }
        #include <opaque_fragment>`
        );
    };
    m.customProgramCacheKey = () => "strasse4-" + axis + (fine ? "-fein" : "");
    return m;
  }
  propFree(x, z, pad = 0.4) {
    if (inStation(x, z, pad + 0.6)) return false;
    if (this.colliders.some((c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad)) return false;
    if (this.courtyardAt(x, z) >= CY.LOT || this.onLot(x, z, pad + 0.3)) return false;
    if (L.CROSSINGS.some((k) => Math.abs(k.x - x) < 7 && Math.abs(k.z - z) < 7)) return false;
    if (L.BUILDINGS.some((b) => { const d = L.door(b); return Math.hypot(d.x - x, d.z - z) < 2.4; })) return false;
    if ((this.lampPts || []).some(([lx, lz]) => Math.hypot(lx - x, lz - z) < 1.2)) return false;
    if ((this.binPts || []).some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 1.2)) return false;
    return !L.BUS_STOPS.some((b) => Math.hypot(b.x - x, b.z - z) < 4);
  }
  grassFree(x, z) {
    if (this.courtyardAt(x, z) >= CY.PAVED) return false;
    if (this.blocked(x, z, 0.7)) return false;
    // Vor jeder Eingangstür frei: Die Stufen ragen weiter als 0,7 m aus der Wand, sonst wuchsen
    // Halme durch die Stufen (z. B. am Kiosk im Park, dessen Tür auf den Rasen geht)
    if (L.BUILDINGS.some((b) => { if (b.spot || !b.face) return false; const t = (z - (b.z + (b.face * b.d) / 2)) * b.face; return Math.abs(x - b.x) < 1.9 && t > -0.2 && t < 2.4; })) return false;
    // Grundstück des Zuhauses (Garten, Pool, Baustelle wechseln je Wohnung)
    if (Math.abs(x + 18) < 16 && Math.abs(z - 29) < 8.5) return false;
    if (Math.abs(x - L.HOME_PARK.x) < 3 && Math.abs(z - L.HOME_PARK.z) < 4) return false;
    return !this.pavedRects.some(([px, pz, w, d]) => Math.abs(x - px) < w / 2 + 0.4 && Math.abs(z - pz) < d / 2 + 0.4);
  }
  // Leuchtreklame als Ausleger-Schilder an den Ladenecken
  neonList() {
    const blade = (id, text, color, side = 1) => {
      const b = L.byId[id];
      return { text, color, x: b.x + side * (b.w / 2 - 0.25), y: Math.min(b.h - 1.2, 3.9), z: b.z + b.face * (b.d / 2 + 1.45), ry: b.face * (Math.PI / 2), w: 2.0 };
    };
    return [
      blade("kneipe", "BIER", "#ff6a2a", -1),
      blade("getraenke", "GETRÄNKE", "#38b6ff", 1),
      blade("markt", "OFFEN", "#3dff86", -1),
      blade("arzt", "+ APOTHEKE", "#2cff6a", 1),
      blade("presse", "NEWS", "#ff3d5e", -1),
      blade("autohaus", "ANGEBOTE", "#36e6ff", 1),
      blade("sparkasse", "24h GELD", "#ff4040", 1),
    ];
  }
  add(o, { cast = false, receive = false } = {}) {
    o.castShadow = cast && this.q.shadows;
    o.receiveShadow = receive && this.q.shadows;
    this.group.add(o);
    return o;
  }

  // ---------------- Boden & Straßen ----------------
  buildGround() {
    // reicht bis unter die Hügel am Horizont (Stadtrand, siehe outskirts.js)
    const size = 1700;
    // Rasen: PBR-Karte, zweite verdrehte Abtastung gegen Kachelmuster, großflächige Farbflecken
    const gm = this.pmat("grass", size / 4.5, size / 4.5);
    this.groundNight = { value: 0 };
    gm.onBeforeCompile = (sh) => {
      sh.uniforms.uGroundNight = this.groundNight;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vGW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vGW;\nuniform float uGroundNight;").replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        // zweite Abtastung gedreht und in gleicher Größe (seit 2.7 Rasenfoto: vergrößert gäbe es Riesenhalme)
        vec3 g2 = texture2D(map, mat2(0.8, -0.6, 0.6, 0.8) * vGW * vec2(0.31, 0.29) + vec2(0.37, 0.11)).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, g2, 0.45);
        float mn = sin(vGW.x * 0.071) * sin(vGW.y * 0.093 + 1.3) + 0.5 * sin(vGW.x * 0.23 + vGW.y * 0.17);
        diffuseColor.rgb *= 0.9 + 0.1 * mn;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 1.06, 0.78), smoothstep(0.5, 1.3, mn) * 0.55);
        // echter Rasen ist gedämpfter als Spielzeug-Grün: etwas entsättigt und dunkler
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.86) * 0.93;
        // Hinter der Vorstadt: Felder in Streifen (Weizen, Acker mit Furchen, Raps, junges Getreide,
        // Wiese) mit dunkleren Feldrainen – wie eine Landschaft von oben statt endloser Rasen
        float fdC = max(abs(vGW.x), abs(vGW.y));
        float fK = smoothstep(236.0, 262.0, fdC);
        if (fK > 0.0) {
          vec2 fq = mat2(0.955, -0.296, 0.296, 0.955) * vGW;
          vec2 fcs = vec2(74.0, 118.0);
          vec2 fcell = floor(fq / fcs), ff = fract(fq / fcs);
          float fh = fract(sin(dot(fcell, vec2(41.3, 289.1))) * 43758.5453);
          float fur = 0.5 + 0.5 * sin((fh > 0.5 ? ff.x * fcs.x : ff.y * fcs.y) * 4.2);
          float det = clamp(dot(g2, vec3(0.333)) * 4.0, 0.7, 1.3);
          vec3 fc = diffuseColor.rgb * vec3(1.02, 1.0, 0.9);
          if (fh > 0.3 && fh < 0.52) fc = mix(vec3(0.5, 0.4, 0.17), vec3(0.62, 0.52, 0.25), fur) * det;
          else if (fh >= 0.52 && fh < 0.7) fc = mix(vec3(0.2, 0.14, 0.085), vec3(0.29, 0.21, 0.13), fur) * det;
          else if (fh >= 0.7 && fh < 0.78) fc = mix(vec3(0.58, 0.54, 0.1), vec3(0.68, 0.62, 0.14), fur * 0.5) * det;
          else if (fh >= 0.78) fc = mix(vec3(0.15, 0.24, 0.08), vec3(0.2, 0.3, 0.11), fur) * det;
          float fe = min(min(ff.x, 1.0 - ff.x) * fcs.x, min(ff.y, 1.0 - ff.y) * fcs.y);
          fc = mix(diffuseColor.rgb * 0.7, fc, smoothstep(1.0, 2.6, fe));
          diffuseColor.rgb = mix(diffuseColor.rgb, fc, fK);
        }
        // nachts liegt das Land außerhalb der Stadt im Dunkeln (keine Laternen)
        diffuseColor.rgb *= 1.0 - uGroundNight * 0.55 * smoothstep(82.0, 120.0, fdC);`
      );
    };
    gm.customProgramCacheKey = () => "rasen";
    const g = new Mesh(new PlaneGeometry(size, size), gm);
    this.groundMat = g.material;
    g.rotation.x = -Math.PI / 2;
    this.add(g, { receive: true });
    this.pavedRects = [[0, -44.5, 36, 9], [58, -46, 26, 6], [-58, -46, 20, 6], [18, 5, 20, 2], [-58, 59, 24, 18], [-7.6, 27.5, 4.2, 15], [58, 47.5, 20, 5]];
    for (const [x, z, w, d] of this.pavedRects) {
      const p = new Mesh(new PlaneGeometry(w, d), this.pmat("paving", w / 2.4, d / 2.4, { color: "#e8e2d6" }));
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.06, z);
      this.add(p, { receive: true });
    }
  }
  buildRoads() {
    // Relief (Bump-Maps) nur bei mittlerer und hoher Grafikstufe
    const W = L.ROAD_W;
    const half = L.HALF;
    const asph = (len) => this.pmat("asphalt", len / 6, W / 6, { color: "#dedede" });
    // Texturkoordinaten der Gehweg- und Bordsteinstücke in Metern (siehe strip): ein Material für alle
    const walkMat = this.pmat("paving", 1, 1);
    const curbMat = this.pmat("concrete", 1, 1, { color: "#c9c7c0" });
    // Gehwege und Bordsteine enden an den Einmündungen (sonst lägen sie als Platte quer
    // über der Fahrbahn und verdeckten die Zebrastreifen). Teilstücke behalten die
    // Texturkoordinaten der ganzen Straße, damit das Pflaster durchläuft.
    const cut = (from, to, holes) => {
      const out = [];
      let cur = from;
      for (const [a, b] of holes.sort((p, q) => p[0] - q[0])) {
        if (a > cur) out.push([cur, Math.min(a, to)]);
        cur = Math.max(cur, b);
      }
      if (cur < to) out.push([cur, to]);
      return out.filter(([a, b]) => b - a > 0.05);
    };
    // Längskoordinate in Metern / Kachelgröße; welche UV-Achse längs läuft, hängt von der Fläche ab
    const strip = (axis, a, b, tile, h, wid) => {
      const len = b - a;
      const g = axis === "x" ? new BoxGeometry(len, h, wid) : new BoxGeometry(wid, h, len);
      const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const t = ((axis === "x" ? pos.getX(i) : pos.getZ(i)) + (a + b) / 2) / tile;
        if (axis === "x") {
          if (Math.abs(nor.getX(i)) < 0.5) uv.setX(i, t);
        } else if (Math.abs(nor.getY(i)) > 0.5) uv.setY(i, t);
        else if (Math.abs(nor.getX(i)) > 0.5) uv.setX(i, t);
      }
      return g;
    };
    // waagerechte Straßen
    for (const z of L.ROADS_Z) {
      const m = new Mesh(new PlaneGeometry(half * 2, W), this.roadWear(asph(half * 2), "x", z - W / 2));
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.03, z);
      this.add(m, { receive: true });
      for (const s of [-1, 1]) {
        const band = z + s * (W / 2 + 1.2);
        const holes = L.ROADS_X.filter((r) => band > r.from - 0.5 && band < r.to + 0.5).map((r) => [r.x - W / 2, r.x + W / 2]);
        for (const [a, b] of cut(-half, half, holes)) {
          const sw = new Mesh(strip("x", a, b, 2.4, 0.12, 2.4), walkMat);
          sw.position.set((a + b) / 2, 0.06, band);
          this.add(sw, { receive: true });
          const c = new Mesh(strip("x", a, b, 3, 0.16, 0.18), curbMat);
          c.position.set((a + b) / 2, 0.08, z + s * (W / 2 + 0.05));
          this.add(c, { receive: true });
        }
      }
    }
    // senkrechte Straßen
    for (const r of L.ROADS_X) {
      const len = r.to - r.from, cz = (r.from + r.to) / 2;
      const m = new Mesh(new PlaneGeometry(W, len), this.roadWear(this.pmat("asphalt", W / 6, len / 6, { color: "#dedede" }), "z", r.x - W / 2));
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.x, 0.035, cz);
      this.add(m, { receive: true });
      const holes = L.ROADS_Z.filter((z) => z > r.from - W && z < r.to + W).map((z) => [z - W / 2, z + W / 2]);
      for (const s of [-1, 1])
        for (const [a, b] of cut(r.from, r.to, holes)) {
          const sw = new Mesh(strip("z", a, b, 2.4, 0.12, 2.4), walkMat);
          sw.position.set(r.x + s * (W / 2 + 1.2), 0.061, (a + b) / 2);
          this.add(sw, { receive: true });
          const c = new Mesh(strip("z", a, b, 3, 0.16, 0.18), curbMat);
          c.position.set(r.x + s * (W / 2 + 0.05), 0.081, (a + b) / 2);
          this.add(c, { receive: true });
        }
    }
    // Mittelstreifen und Zebrastreifen
    const dashes = [];
    const zebras = [];
    const isCross = (x, z, pad = 6) => L.ROADS_X.some((r) => Math.abs(x - r.x) < pad && z >= r.from - 2 && z <= r.to + 2) && L.ROADS_Z.some((rz) => Math.abs(z - rz) < pad);
    for (const z of L.ROADS_Z) for (let x = -half + 3; x < half; x += 6) if (!isCross(x, z)) dashes.push([x, z, 0]);
    for (const r of L.ROADS_X) for (let z = r.from + 3; z < r.to; z += 6) if (!isCross(r.x, z)) dashes.push([r.x, z, Math.PI / 2]);
    for (const r of L.ROADS_X)
      for (const z of L.ROADS_Z) {
        if (z < r.from - 1 || z > r.to + 1) continue;
        // Überwege nur dort, wo die Querstraße wirklich weiterführt (nicht hinter einer Einmündung)
        for (let i = -3; i <= 3; i++) {
          if (z - W / 2 - 1.3 > r.from) zebras.push([r.x + i * 1.05, z - W / 2 - 1.3, Math.PI / 2]);
          if (z + W / 2 + 1.3 < r.to) zebras.push([r.x + i * 1.05, z + W / 2 + 1.3, Math.PI / 2]);
          zebras.push([r.x - W / 2 - 1.3, z + i * 1.05, 0]);
          zebras.push([r.x + W / 2 + 1.3, z + i * 1.05, 0]);
        }
      }
    const inst = (list, geo, mat, y) => {
      const im = new InstancedMesh(geo, mat, list.length);
      const o = new Object3D();
      list.forEach(([x, z, rot], i) => {
        o.position.set(x, y, z);
        o.rotation.set(-Math.PI / 2, 0, rot);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.receiveShadow = this.q.shadows;
      this.group.add(im);
    };
    // Fahrbahnfarbe mit Abrieb (statt reinweißer Aufkleber): leicht grau, körnig, ausgefranst
    const wear = paintWearTexture(11);
    inst(dashes, new PlaneGeometry(2.2, 0.2), lam("#dedacb", { map: wear, roughness: 0.82 }), 0.045);
    inst(zebras, new PlaneGeometry(2.4, 0.55), lam("#e2e0d8", { map: wear, roughness: 0.82 }), 0.046);
  }

  // ---------------- Gebäude ----------------
  buildBuilding(b, homeStyle) {
    const w = homeStyle?.w ?? b.w, h = homeStyle?.h ?? b.h, d = b.d;
    const fac = homeStyle ? null : FACADE[b.id];
    const color = homeStyle?.color ?? fac?.[1] ?? MUTED[b.id] ?? b.color, roofC = homeStyle?.roof ?? b.roof;
    const style = homeStyle?.facade ?? BUILDING_STYLE[b.id] ?? "classic";
    const key = homeStyle ? `home:${homeStyle.key}` : b.id;
    const grp = new Group();
    grp.position.set(b.x, 0, b.z);
    const f = b.face;
    const cast = this.q.shadows;
    const shop = SHOPS.has(b.id);
    // Sockel aus Naturstein
    const plinth = new Mesh(new BoxGeometry(w + 0.4, 0.9, d + 0.4), this.stoneMat || (this.stoneMat = wallMaterial(this.q, "old", "#8d8678", w, 1)));
    plinth.position.y = 0.45;
    plinth.castShadow = plinth.receiveShadow = cast;
    grp.add(plinth);
    // Baukörper: Wand mit Putz/Stein/Backstein/Beton (Normal- und Rauheitskarte)
    const mf = wallMaterial(this.q, style, color, w, h - 0.9, fac?.[0]), ms = wallMaterial(this.q, style, color, d, h - 0.9, fac?.[0]);
    // Flachdächer: graue Dachhaut (Bitumen) statt bunter Fläche
    const mt = lam(PITCHED.has(key) ? darker(roofC, 1.1) : "#5b5d61");
    const body = new Mesh(new BoxGeometry(w, h - 0.9, d), [ms, ms, mt, mt, mf, mf]);
    body.position.y = 0.9 + (h - 0.9) / 2;
    body.castShadow = body.receiveShadow = cast;
    grp.add(body);
    // Fenster (3D, instanziert): beim Zuhause im eigenen Satz, sonst stadtweit
    const batch = homeStyle ? new WindowBatch(this.q) : this.windows;
    const at = homeStyle ? { x: 0, z: 0, face: f } : { x: b.x, z: b.z, face: f };
    const signText0 = homeStyle?.sign ?? b.sign;
    placeWindows(batch, at, { w, h, d }, style, { shopFront: shop, residential: !!homeStyle && !["notunterkunft", "penthouse", "etw"].includes(homeStyle.key), sign: signText0 && !homeStyle ? (b.id === "kneipe" ? { y: 3.86, w: 4.2 } : { y: Math.min(h - 1.4, 5.3), w: Math.min(w - 1.2, 9) }) : null });
    // Geschossgesims (Altbau) bzw. Traufgesims
    // Oberseite: bei Flachdächern die graue Dachhaut (sonst leuchtete das ganze Dach weiß wie das Gesims)
    const cm = lam(darker(color, 0.86), { roughness: 0.8 });
    const cornice = new Mesh(new BoxGeometry(w + 0.6, 0.34, d + 0.6), PITCHED.has(key) ? cm : [cm, cm, mt, cm, cm, cm]);
    cornice.position.y = h + 0.1;
    cornice.castShadow = cast;
    grp.add(cornice);
    if (style === "old") {
      const band = new Mesh(new BoxGeometry(w + 0.16, 0.18, d + 0.16), lam(darker(color, 0.9), { roughness: 0.8 }));
      band.position.y = 0.9 + Math.max(3, (h - 0.9) / Math.max(1, Math.round((h - 0.9) / 3.2))) - 0.05;
      grp.add(band);
    }
    if (PITCHED.has(key)) {
      // Satteldach mit Ziegeln, Giebeln, Regenrinnen und Fallrohren
      const r = gableRoof(this.q, grp, { w, h: h + 0.2, d, color: roofC }, cast);
      const gab = new Mesh(r.gable, ms);
      gab.castShadow = cast;
      grp.add(gab);
      gutters(grp, { w, h: h + 0.22, d }, cast);
      // rundes Giebelfenster (Ochsenauge) mit Steinrahmen; nachts teils erleuchtet
      if (b.id !== "kneipe") {
        const rh = Math.min(4.2, Math.max(1.6, Math.min(w, d) * 0.42));
        const gy = h + 0.25 + rh * 0.36, gz = f * (d / 2 + 0.02);
        const ring = new Mesh(new TorusGeometry(0.42, 0.07, 8, 24), this.stoneMat);
        ring.position.set(0, gy, gz + f * 0.02);
        const pane = new Mesh(new CircleGeometry(0.42, 24), lam("#2a3440", { roughness: 0.08, metalness: 0.6, emissive: "#ffcf8a", emissiveIntensity: 0 }));
        pane.position.set(0, gy, gz + f * 0.005);
        pane.rotation.y = f > 0 ? 0 : Math.PI;
        if (hash(key) % 3 === 0) this.nightMats.push(pane.material);
        const cross = new Mesh(new BoxGeometry(0.84, 0.04, 0.03), this.stoneMat);
        cross.position.copy(ring.position);
        const cross2 = cross.clone();
        cross2.rotation.z = Math.PI / 2;
        grp.add(ring, pane, cross, cross2);
      }
    } else if (HIP[key] && !homeStyle) {
      const hr = hipRoof(this.q, grp, { w, h: h + 0.27, d, ...HIP[key], seed: hash(key) }, cast);
      for (const m of hr.panes) this.nightMats.push(m);
    } else {
      // Flachdach mit Attika und Technik
      parapet(grp, { w, h: h + 0.27, d, color }, cast);
      const R = rng(hash(key));
      if (this.q.name !== "niedrig") {
        // seit 2.7: echte Dachhaut (Bitumen oder Kies) und Dachtechnik
        const iw = w - 0.3, id = d - 0.3;
        const deck = new Mesh(new PlaneGeometry(iw, id).rotateX(-Math.PI / 2), roofDeckMaterial(this.q, R() < 0.35 ? "kies" : "bitumen", [iw, id], { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
        deck.position.y = h + 0.275;
        deck.receiveShadow = cast;
        grp.add(deck);
        roofTech(grp, { w: iw, d: id, y: h + 0.27, avoid: b.id === "bundestag" ? 7.6 : 0 }, R, cast);
      }
      const n = this.q.name !== "niedrig" ? 0 : 1 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const u = new Mesh(new BoxGeometry(1.2 + R() * 1.4, 0.8 + R() * 0.6, 1 + R() * 1.2), metal("#8a8f96", { roughness: 0.5, metalness: 0.6 }));
        u.position.set((R() - 0.5) * (w - 3), h + 0.7, (R() - 0.5) * (d - 3));
        u.castShadow = cast;
        grp.add(u);
      }
    }
    // Eingang: Türrahmen, Glastür (nachts erleuchtet), Stufen, Vordach.
    // Alte und klassische Häuser (nicht der Bundestag) bekommen eine Holz-Kassettentür mit Steingewände und Oberlicht.
    const wooden = (style === "old" || style === "classic") && b.id !== "bundestag";
    // Bauten mit Säulenhalle stehen auf einem Unterbau (Stylobat, 0,66 m hoch, siehe Stufen unten):
    // Türen beginnen auf dessen Oberkante statt auf den zwei kleinen Eingangsstufen
    const colonnade = !homeStyle && COLONNADE.has(b.id);
    const lift = colonnade ? STYLOBATE - 0.3 : 0;
    if (wooden) {
      const wi = [...key].reduce((a, ch) => a + ch.charCodeAt(0), 0) % DOOR_WOODS.length;
      const wd = woodDoor(this.q, { f, z: d / 2, wood: DOOR_WOODS[wi], stone: style === "old" ? "#cdc4b1" : "#d9d3c6", cast });
      this.nightMats.push(wd.fanMat);
      wd.group.position.y = lift;
      grp.add(wd.group);
    } else if (b.id === "bundestag" && !homeStyle) {
      this.parliamentPortal(grp, { d, f, cast, y0: STYLOBATE });
    } else if (b.id === "kiosk" && !homeStyle) {
      // Kiosk: schmale Personaltür neben dem Verkaufsfenster (kioskFront), keine große Glastür
    } else {
      const doorFrame = new Mesh(new BoxGeometry(2.5, 3.0, 0.2), metal("#2b3038", { roughness: 0.45, metalness: 0.7 }));
      doorFrame.position.set(0, 0.9 + 1.5 - 0.6, f * (d / 2 + 0.06));
      grp.add(doorFrame);
      // Glas-Doppeltür: spiegelt tagsüber den Himmel, nachts von innen beleuchtet
      // (nachts sieht man den erleuchteten Eingangsbereich dahinter statt einer flachen Lichtfläche)
      // tagsüber sieht man die Eingangshalle gedämpft hinter der Spiegelung, nachts leuchtet sie
      const door = new Mesh(new BoxGeometry(2.1, 2.7, 0.08), lam("#aeb7bf", { map: lobbyTexture(), emissive: "#ffffff", emissiveMap: lobbyTexture(), emissiveIntensity: 0, roughness: 0.05, metalness: 0.3, envMapIntensity: 1.3 }));
      door.position.set(0, 0.9 + 1.35 - 0.6, f * (d / 2 + 0.17));
      this.nightMats.push(door.material);
      grp.add(door);
      if (!this.doorParts) {
        // Profile der zwei Flügel (Rahmen, Mittelstoß, Sockel, Kämpfer zum Oberlicht), Stoßgriffe mit Haltern,
        // Glasmarkierung in Augenhöhe, Sauberlaufmatte auf der oberen Stufe
        const fm = metal("#2b3038", { roughness: 0.4, metalness: 0.75 }), hm = metal("#c9ccd1", { roughness: 0.22, metalness: 0.95 });
        const prof = [];
        for (const x of [-1.01, -0.045, 0.045, 1.01]) prof.push(new BoxGeometry(0.085, 2.3, 0.06).translate(x, 1.45, 0));
        prof.push(new BoxGeometry(2.1, 0.2, 0.06).translate(0, 0.4, 0));
        prof.push(new BoxGeometry(2.1, 0.09, 0.06).translate(0, 2.6, 0));
        prof.push(new BoxGeometry(2.1, 0.06, 0.06).translate(0, 2.97, 0));
        for (const x of [-1.01, 1.01]) prof.push(new BoxGeometry(0.085, 0.4, 0.06).translate(x, 2.8, 0));
        const bars = [];
        for (const sx of [-0.15, 0.15]) {
          bars.push(new CylinderGeometry(0.017, 0.017, 1.25, 10).translate(sx, 1.25, 0.075));
          for (const y of [0.78, 1.72]) bars.push(new CylinderGeometry(0.01, 0.01, 0.07, 6).rotateX(Math.PI / 2).translate(sx, y, 0.04));
        }
        const ni = (g) => (g.index ? g.toNonIndexed() : g);
        const mg = (list) => mergeGeometries(list.map((g) => {
          const n = ni(g);
          n.deleteAttribute("uv");
          return n;
        }));
        const markM = lam("#ffffff", { transparent: true, opacity: 0.55, roughness: 0.6 });
        const matM = lam("#2e3033", { roughness: 0.95 });
        this.doorParts = { fm, hm, prof: mg(prof), bars: mg(bars), mark: new PlaneGeometry(1.9, 0.07), markM, mat: new PlaneGeometry(1.9, 0.3), matM };
      }
      const DP = this.doorParts;
      const dz = f * (d / 2 + 0.23);
      const prof = new Mesh(DP.prof, DP.fm);
      prof.position.set(0, 0, dz);
      prof.rotation.y = f > 0 ? 0 : Math.PI;
      const bars = new Mesh(DP.bars, DP.hm);
      bars.position.set(0, 0, dz);
      bars.rotation.y = f > 0 ? 0 : Math.PI;
      const mark = new Mesh(DP.mark, DP.markM);
      mark.position.set(0, 1.5, f * (d / 2 + 0.215));
      mark.rotation.y = f > 0 ? 0 : Math.PI;
      const mat = new Mesh(DP.mat, DP.matM);
      mat.rotation.x = -Math.PI / 2;
      mat.position.set(0, 0.302, f * (d / 2 + 0.36));
      mat.receiveShadow = cast;
      grp.add(prof, bars, mark, mat);
      for (const m of [prof, bars, mark, mat]) m.userData.sharedGeo = true;
    }
    for (let i = 0; i < (colonnade || (b.id === "kiosk" && !homeStyle) ? 0 : 2); i++) {
      const st = new Mesh(new BoxGeometry(3.2 - i * 0.4, 0.15, 0.55), this.stoneMat);
      st.position.set(0, 0.075 + i * 0.15, f * (d / 2 + 0.55 - i * 0.3));
      st.receiveShadow = cast;
      grp.add(st);
    }
    // Vordach (das Rathaus bekommt stattdessen einen Säulenportikus, siehe extras; Bundestag und
    // Präsidialamt haben eine Säulenhalle, unter der ein Vordach nur als graue Platte wirkte)
    if (homeStyle || !["rathaus", "bundestag", "praesidialamt", "kiosk"].includes(b.id)) this.entranceCanopy(grp, { d, f, cast });
    // Ladenlokale: vorgebaute, beleuchtete Schaufenster mit Regalen
    if (shop) {
      const sw = shopWindow(grp, { w, d, f }, b.id, cast);
      for (const side of [-1, 1]) {
        const cx = b.x + side * (sw.sw / 4 + 1.15), half = sw.sw / 4;
        this.colliders.push({ id: b.id + "-schaufenster", h: 3.4, minX: cx - half, maxX: cx + half, minZ: f > 0 ? b.z + d / 2 : b.z - d / 2 - sw.depth - 0.1, maxZ: f > 0 ? b.z + d / 2 + sw.depth + 0.1 : b.z - d / 2 });
      }
      grp.traverse((o) => o.userData.shopLight && this.shopLights.push(o));
      // Lichtschein der Schaufenster auf dem Gehweg (nachts)
      if (!this.shopPoolMat) this.shopPoolMat = new MeshBasicMaterial({ color: "#ffdcaa", map: lampPoolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
      for (const side of [-1, 1]) {
        // weicher Lichtabfall vor dem Schaufenster (etwas größer, da der Rand ganz ausläuft)
        const pool = new Mesh(new PlaneGeometry(sw.sw / 2 + 2.6, 4.2), this.shopPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(side * (sw.sw / 4 + 1.15), 0.14, f * (d / 2 + sw.depth + 1.2));
        pool.renderOrder = 2;
        grp.add(pool);
      }
    }
    // Leuchtschild als 3D-Kasten (nachts beleuchtet)
    const signText = homeStyle?.sign ?? b.sign;
    const gov = !homeStyle && GOV.has(b.id);
    // Bauten mit Säulenhalle tragen die Inschrift im Gebälk (siehe extras)
    if (signText && (b.id === "vhs" || b.id === "partei") && !homeStyle) {
      // Edelstahl-Lettern direkt auf der Fassade statt Leuchtkasten
      const sw = Math.min(w - 4, 7.4), sh = 0.95, y = Math.min(h - 1.4, 5.3);
      // Schule: helle Tafel nachts hinterleuchtet (dunkle Schrift bleibt lesbar)
      const backMat = b.id === "partei" ? lam("#2c3a5e", { roughness: 0.7 }) : lam("#e8e4f2", { roughness: 0.7, emissive: "#fff4dc", emissiveIntensity: 0 });
      if (b.id !== "partei") this.nightMats.push(backMat);
      const back = new Mesh(new BoxGeometry(sw + 0.5, sh + 0.3, 0.05), backMat);
      back.position.set(0, y, f * (d / 2 + 0.03));
      const let_ = new Mesh(new PlaneGeometry(sw, sh), this.letters(signText, sw, sh, b.id === "partei" ? { fg: "#ffffff", shadow: "rgba(0,0,0,0.6)" } : { fg: "#3d3a52", shadow: "rgba(255,255,255,0.4)", glow: "#000000" }));
      let_.position.set(0, y, f * (d / 2 + 0.06));
      let_.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(back, let_);
      if (b.id === "vhs") this.facadeClock(grp, sw / 2 + 0.95, y, f * (d / 2), f);
    } else if (signText && b.id === "arzt" && !homeStyle) {
      // Ärztehaus: weißer Leuchtkasten mit blauer Schrift und grünem Kreuz statt schwarzem Kasten
      const sw = Math.min(w - 1.2, 7.2), sh = 1.1;
      const th = Math.round((1024 * sh) / sw);
      const c = document.createElement("canvas");
      c.width = 1024;
      c.height = th;
      const x = c.getContext("2d");
      x.fillStyle = "#f7f9fb";
      x.fillRect(0, 0, 1024, th);
      x.fillStyle = "#1f8f4e";
      const cs = th * 0.62, cx0 = th * 0.55, cy0 = th / 2;
      x.fillRect(cx0 - cs / 2, cy0 - cs / 6, cs, cs / 3);
      x.fillRect(cx0 - cs / 6, cy0 - cs / 2, cs / 3, cs);
      x.fillStyle = "#1f4f9c";
      x.font = `700 ${Math.round(th * 0.5)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
      x.textBaseline = "middle";
      x.fillText(signText, th * 1.1, th / 2 + 3, 1024 - th * 1.3);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      const face = lam("#ffffff", { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.35 });
      this.nightMats.push(face);
      const edge = metal("#c9ced6", { roughness: 0.35 });
      const sign = new Mesh(new BoxGeometry(sw, sh, 0.16), [edge, edge, edge, edge, f > 0 ? face : edge, f > 0 ? edge : face]);
      sign.position.set(0, Math.min(h - 1.4, 5.3), f * (d / 2 + 0.24));
      grp.add(sign);
      // Praxisschilder neben der Tür (Messing/Acryl)
      const plates = [["Dr. med. A. Keller", "Allgemeinmedizin"], ["Dr. S. Brandt", "Zahnmedizin"], ["Praxis Wolff", "Psychotherapie"]];
      plates.forEach(([n1, n2], i) => {
        const pc = document.createElement("canvas");
        pc.width = 256;
        pc.height = 96;
        const px = pc.getContext("2d");
        const gr = px.createLinearGradient(0, 0, 256, 96);
        gr.addColorStop(0, "#e8d08a");
        gr.addColorStop(1, "#b8963f");
        px.fillStyle = gr;
        px.fillRect(0, 0, 256, 96);
        px.fillStyle = "#2a2418";
        px.textAlign = "center";
        px.font = "700 30px Georgia, serif";
        px.fillText(n1, 128, 40, 236);
        px.font = "22px Georgia, serif";
        px.fillText(n2, 128, 74, 236);
        const pt = new CanvasTexture(pc);
        pt.colorSpace = SRGBColorSpace;
        const plate = new Mesh(new BoxGeometry(0.56, 0.21, 0.02), [metal("#b8963f"), metal("#b8963f"), metal("#b8963f"), metal("#b8963f"), metal("#ffffff", { map: pt, roughness: 0.3, metalness: 0.7 }), metal("#ffffff", { map: pt, roughness: 0.3, metalness: 0.7 })]);
        plate.position.set(1.57, 2.25 - i * 0.27, f * (d / 2 + 0.02));
        plate.rotation.y = f > 0 ? 0 : Math.PI;
        grp.add(plate);
      });
    } else if (signText && b.id === "kiosk" && !homeStyle) {
      // Kiosk: Leuchtbuchstaben-Kasten auf dem Dach statt Schild vor der Tür
      const sw = w * 0.78, sh = 0.62;
      const tex = textTexture(signText, { w: 512, h: Math.round((512 * sh) / sw), size: 46, radius: 8, bg: "#1f4f9c" });
      const face = lam("#ffffff", { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.35 });
      this.nightMats.push(face);
      const edge = metal("#20242a", { roughness: 0.4 });
      const sign = new Mesh(new BoxGeometry(sw, sh, 0.18), [edge, edge, edge, edge, f > 0 ? face : edge, f > 0 ? edge : face]);
      // auf der Attika (Oberkante ca. 0,9 m über dem Dach) an der Vorderkante, mit zwei Haltern
      const top = h + 0.27 + 0.63;
      sign.position.set(0, top + 0.14 + sh / 2, f * (d / 2 - 0.02));
      for (const sx of [-sw / 3, sw / 3]) {
        const post = new Mesh(new BoxGeometry(0.06, 0.16, 0.06), edge);
        post.position.set(sx, top + 0.07, f * (d / 2 - 0.02));
        grp.add(post);
      }
      grp.add(sign);
    } else if (signText && b.id === "kneipe" && !homeStyle) {
      // Wirtshausschild: dunkles Holzbrett mit vergoldeter Schrift über der Gaststube
      const board = new Mesh(new BoxGeometry(4.4, 0.72, 0.08), lam("#3a2616", { roughness: 0.75 }));
      board.position.set(0, 3.86, f * (d / 2 + 0.1));
      const letters = new Mesh(new PlaneGeometry(4.0, 0.56), this.goldLetters(signText, 4.0, 0.56));
      letters.position.set(0, 3.86, f * (d / 2 + 0.145));
      letters.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(board, letters);
    } else if (signText && gov && !["rathaus", "bundestag", "praesidialamt"].includes(b.id)) {
      // Regierungsbau: vergoldete Antiqua-Lettern auf einer Natursteintafel statt Leuchtkasten
      const sw = Math.min(w - 1.2, 8.5), sh = 1.0;
      const plaque = new Mesh(new BoxGeometry(sw + 0.4, sh + 0.24, 0.12), lam("#ece4d2", { roughness: 0.75 }));
      plaque.position.set(0, Math.min(h - 1.4, 5.3), f * (d / 2 + 0.07));
      const letters = new Mesh(new PlaneGeometry(sw, sh), this.goldLetters(signText, sw, sh));
      letters.position.set(0, plaque.position.y, f * (d / 2 + 0.135));
      letters.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(plaque, letters);
    } else if (signText && homeStyle) {
      // Wohnhaus: blaues Emaille-Hausschild neben der Tür statt Leuchtreklame
      const tex = textTexture(signText, { w: 512, h: 160, size: 70, bg: "#1f4f9c", fg: "#ffffff", radius: 22, stroke: "#ffffff" });
      const plate = new Mesh(new BoxGeometry(0.9, 0.28, 0.03), [lam("#1f4f9c"), lam("#1f4f9c"), lam("#1f4f9c"), lam("#1f4f9c"), lam("#ffffff", { map: tex, roughness: 0.25 }), lam("#ffffff", { map: tex, roughness: 0.25 })]);
      plate.position.set(1.95, 2.35, f * (d / 2 + 0.03));
      plate.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(plate);
    } else if (signText && !gov) {
      const sw = Math.min(w - 1.2, 9);
      // Läden (niedrige Häuser): schmaleres Schild über Schaufenstern und Vordach
      const sh = shop ? 1.0 : 1.4;
      const tex = textTexture(signText, { w: 1024, h: Math.max(96, Math.round((1024 * sh) / sw)), size: Math.round(Math.max(96, (1024 * sh) / sw) * 0.52), radius: 10 });
      const face = lam("#ffffff", { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.35 });
      this.nightMats.push(face);
      const edge = metal("#20242a", { roughness: 0.4 });
      const sign = new Mesh(new BoxGeometry(sw, sh, 0.16), [edge, edge, edge, edge, f > 0 ? face : edge, f > 0 ? edge : face]);
      sign.position.set(0, shop ? h - 0.82 : Math.min(h - 1.4, 5.3), f * (d / 2 + 0.24));
      grp.add(sign);
    }
    // Stufen vor Regierungsgebäuden
    if (["bundestag", "praesidialamt", "rathaus", "ministerien"].includes(b.id)) {
      // heller Naturstein (vorher der dunkle Sockelstein, wirkte wie schwarze Kästen); wird bei Regen nass
      const sm = this.govStepMat || (this.govStepMat = this.pmat("concrete", 5, 0.3, { color: "#d6cfc1" }));
      if (colonnade) {
        // Säulenhalle: durchgehender Unterbau unter allen Säulen (vorher standen die Säulen auf 0,9 m
        // Höhe über einer schmaleren, niedrigeren Treppe und schwebten), davor zwei Stufen über die ganze Breite
        const pw = w - 2.6, pd = 2.0;
        const plat = new Mesh(new BoxGeometry(pw, STYLOBATE, pd), sm);
        plat.position.set(0, STYLOBATE / 2, f * (d / 2 + pd / 2));
        plat.receiveShadow = plat.castShadow = cast;
        grp.add(plat);
        for (let i = 0; i < 2; i++) {
          const st = new Mesh(new BoxGeometry(pw - 0.3 - i * 0.3, STYLOBATE / 3, 0.42 * (2 - i)), sm);
          st.position.set(0, (STYLOBATE / 3) * (i + 0.5), f * (d / 2 + pd + 0.21 * (2 - i)));
          st.receiveShadow = cast;
          grp.add(st);
        }
      }
      for (let i = 0; i < (colonnade ? 0 : 3); i++) {
        const st = new Mesh(new BoxGeometry(Math.min(w - 2, 14) - i * 0.8, 0.22, 0.6), sm);
        st.position.set(0, 0.11 + i * 0.22, f * (d / 2 + 2.1 - i * 0.55));
        st.receiveShadow = cast;
        grp.add(st);
      }
    }
    if (homeStyle) {
      batch.build(grp, cast);
      grp.userData.batch = batch;
    }
    this.extras(b, grp, { w, h, d, f, color, roofC, homeStyle });
    // Alles Undurchsichtige am Gebäude wirft Schatten: Schilder, Türrahmen, Vordächer, Säulen,
    // Fahnenmasten … (auf „mittel“ nur, was größer als ein Meter ist – spart Schatten-Zeichenaufrufe)
    if (cast) {
      const hi = this.q.name === "hoch";
      grp.traverse((o) => {
        if (!o.isMesh || o.castShadow) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m || m.transparent || m.isMeshBasicMaterial || m.alphaTest > 0 || m.blending !== 1) return;
        if (o.geometry.type === "PlaneGeometry" || o.geometry.type === "CircleGeometry") return;
        if (!hi) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          const bb = o.geometry.boundingBox;
          if (Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z) < 1) return;
        }
        o.castShadow = true;
      });
    }
    this.group.add(grp);
    const col = { id: b.id, h: h + (b.id === "rathaus" ? 14 : b.id === "bundestag" ? 7 : 1), minX: b.x - w / 2 - 0.2, maxX: b.x + w / 2 + 0.2, minZ: b.z - d / 2 - 0.2, maxZ: b.z + d / 2 + 0.2 };
    this.colliders.push(col);
    return { grp, col };
  }
  // vergoldete Lettern (Antiqua mit Schlagschatten); nachts von Strahlern angeleuchtet
  goldLetters(text, sw, sh) {
    return this.letters(text, sw, sh, { fg: "#e0bb62", shadow: "rgba(48,32,10,0.55)", font: "Georgia, 'Times New Roman', serif", glow: "#ffd48a" });
  }
  // Einzelbuchstaben auf der Fassade (Metall mit Schlagschatten), nachts hinterleuchtet
  letters(text, sw, sh, { fg = "#e9edf2", shadow = "rgba(0,0,0,0.5)", font = "Barlow Condensed", glow = "#ffffff" } = {}) {
    const th = Math.max(96, Math.round((1024 * sh) / sw));
    const tex = textTexture(text, { w: 1024, h: th, size: Math.round(th * 0.7), bg: null, fg, shadow, font });
    const m = metal("#ffffff", { map: tex, transparent: true, alphaTest: 0.3, roughness: 0.3, metalness: 0.75, emissive: glow, emissiveMap: tex, emissiveIntensity: 0, depthWrite: false });
    this.nightMats.push(m);
    return m;
  }
  // Fassadenuhr: weißes Zifferblatt mit Stundenstrichen, Stunden- und Minutenzeiger (Spielzeit)
  facadeClock(grp, x, y, z, f, r = 0.55) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#f7f5ef";
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#1d1f22";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineWidth = i % 3 ? 5 : 11;
      g.beginPath();
      g.moveTo(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92);
      g.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114);
      g.stroke();
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const face = new Mesh(new CircleGeometry(r, 32), lam("#ffffff", { map: tex, emissive: "#fff6dc", emissiveMap: tex, emissiveIntensity: 0, roughness: 0.4 }));
    this.nightMats.push(face.material);
    face.position.set(x, y, z + f * 0.06);
    face.rotation.y = f > 0 ? 0 : Math.PI;
    const rim = new Mesh(new TorusGeometry(r, 0.045, 8, 32), metal("#2b2f35", { roughness: 0.4 }));
    rim.position.set(x, y, z + f * 0.06);
    const handM = lam("#141518");
    const mk = (len, wid) => {
      const geo = new BoxGeometry(wid, len, 0.02).translate(0, len / 2 - 0.04, 0);
      const m = new Mesh(geo, handM);
      m.position.set(x, y, z + f * 0.08);
      m.rotation.y = f > 0 ? 0 : Math.PI;
      return m;
    };
    const hh = mk(r * 0.55, 0.05), mm = mk(r * 0.82, 0.035);
    grp.add(face, rim, hh, mm);
    (this.clocks ||= []).push({ hh, mm, f });
  }
  // Fahnenmast am Boden (vor dem Eingang) mit wehender Fahne
  groundFlag(grp, x, z, color, stripe = null) {
    const pole = new Mesh(new CylinderGeometry(0.05, 0.07, 7, 10), metal("#d9dde2", { roughness: 0.3 }));
    pole.position.set(x, 3.5, z);
    pole.castShadow = this.q.shadows;
    const knob = new Mesh(new SphereGeometry(0.09, 10, 8), metal("#d8b84f", { roughness: 0.3 }));
    knob.position.set(x, 7.05, z);
    const flag = new Mesh(new PlaneGeometry(1.8, 1.1, 12, 6), lam(color, { side: DoubleSide, roughness: 0.92 }));
    flag.position.set(x + 0.92, 6.4, z);
    flag.userData.base = flag.geometry.attributes.position.array.slice();
    grp.add(pole, knob, flag);
    this.flags.push(flag);
    if (stripe) {
      const st = new Mesh(new PlaneGeometry(1.8, 0.28, 12, 2), lam(stripe, { side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.92 }));
      st.position.copy(flag.position);
      st.position.z += 0.002;
      st.userData.base = st.geometry.attributes.position.array.slice();
      grp.add(st);
      this.flags.push(st);
    }
  }
  extras(b, grp, { w, h, d, f, color, roofC, homeStyle }) {
    const cast = this.q.shadows;
    if (b.id === "rathaus") {
      // Säulenportikus über dem Eingang: zwei Säulen, Gebälk mit Goldschrift, Dreiecksgiebel
      // heller Kalkstein, unten etwas angeschmutzt, mit feinen Regenspuren
      const stone = weathered(lam("#ece4d1", { roughness: 0.74 }), { grime: 0.16, mottle: 0.08, streak: 0.06 });
      const pz = f * (d / 2 + 1.5);
      // Säulen mit Basis, verjüngtem und kanneliertem Schaft und Kapitell (columns.js)
      const cg = columnGeometry(3.06, 0.27, this.q);
      for (const sx of [-1, 1]) {
        const col = new Mesh(cg, stone);
        col.position.set(sx * 2.0, 0.44, pz);
        col.userData.sharedGeo = true;
        col.castShadow = cast;
        col.receiveShadow = cast;
        grp.add(col);
        // Säulen sind Hindernisse (die Tür in der Mitte bleibt frei)
        const cx = b.x + sx * 2.0, cz = b.z + pz;
        this.colliders.push({ id: "rathaus-saeule", h: 4, minX: cx - 0.34, maxX: cx + 0.34, minZ: cz - 0.34, maxZ: cz + 0.34 });
      }
      // Gebälk wie an einem echten Portikus (columns.js): Architrav, Fries mit Inschrift, Zahnschnitt,
      // Kranzgesims und Giebel mit Schräggesimsen (vorher ein glatter Balken mit Dreieck)
      const top = porticoTopGeometry(4.8, 1.9, this.q);
      const ent = new Mesh(top.geometry, stone);
      ent.position.set(0, 3.5, f * (d / 2));
      ent.rotation.y = f > 0 ? 0 : Math.PI;
      ent.castShadow = ent.receiveShadow = cast;
      const lh = (top.frieze[1] - top.frieze[0]) * 0.92;
      const letters = new Mesh(new PlaneGeometry(lh * 10, lh), this.goldLetters(b.sign || "RATHAUS", lh * 10, lh));
      letters.position.set(0, 3.5 + (top.frieze[0] + top.frieze[1]) / 2, f * (d / 2 + 1.885));
      letters.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(ent, letters);
      // Turm aus demselben Sandstein wie das Rathaus (vorher glatt und grellweiß)
      const tower = new Mesh(new BoxGeometry(4, 10, 4), wallMaterial(this.q, BUILDING_STYLE[b.id] ?? "classic", color, 4, 10, FACADE[b.id]?.[0]));
      tower.receiveShadow = cast;
      tower.position.set(0, h + 5, 0);
      tower.castShadow = cast;
      const cap = new Mesh(new CylinderGeometry(0.01, 3.3, 4.2, 4), lam(roofC));
      cap.position.set(0, h + 12.1, 0);
      cap.rotation.y = Math.PI / 4;
      cap.castShadow = cast;
      const clock = new Mesh(new CircleGeometry(1.25, 28), lam("#f6f1e2", { emissive: "#fff4c2", emissiveIntensity: 0 }));
      clock.position.set(0, h + 7.5, f * 2.02);
      clock.rotation.y = f > 0 ? 0 : Math.PI;
      this.nightMats.push(clock.material);
      const hand = new Mesh(new BoxGeometry(0.08, 0.9, 0.02), lam("#222222"));
      hand.position.set(0, h + 7.75, f * 2.05);
      grp.add(tower, cap, clock, hand);
      this.clockHand = hand;
    }
    if (b.id === "bundestag") {
      // Glaskuppel: getöntes Glas auf gebogenen Stahlrippen, innen der Spiegelkegel.
      // Nachts leuchtet der Kegel warm durch das Glas – die Kuppel selbst bleibt Glas
      // (früher glühte die ganze Halbkugel als flache weiße Scheibe).
      const R = 7, y0 = h + 0.5;
      const dome = new Mesh(new SphereGeometry(R, 36, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass("#7f9fb4", { opacity: 0.42, roughness: 0.08, metalness: 0.55, depthWrite: false }));
      dome.position.y = y0;
      dome.renderOrder = 2;
      const steel = metal("#8f9ba4", { roughness: 0.45, metalness: 0.8 });
      const ribGeos = [];
      for (let i = 0; i < 12; i++) {
        const g = new TorusGeometry(R + 0.02, 0.07, 5, 28, Math.PI);
        g.rotateY((i / 12) * Math.PI);
        ribGeos.push(g);
      }
      for (const lat of [0.04, 0.3, 0.58, 0.86]) {
        const g = new TorusGeometry(R * Math.cos(lat) + 0.02, 0.06, 5, 48);
        g.rotateX(Math.PI / 2);
        g.translate(0, R * Math.sin(lat), 0);
        ribGeos.push(g);
      }
      const ribs = new Mesh(mergeGeometries(ribGeos), steel);
      ribs.position.y = y0;
      // Spiegelkegel in der Mitte (von oben nach unten schmaler) mit Aussichtsplattform
      const mt = mirrorConeTexture();
      const coneMat = lam("#d6d8d4", { map: mt, roughness: 0.22, metalness: 0.55, emissive: "#ffcf86", emissiveMap: mt, emissiveIntensity: 0, flatShading: true });
      const cone = new Mesh(new CylinderGeometry(2.3, 0.35, 5.2, 24, 1, true), coneMat);
      cone.position.y = y0 + 3.4;
      this.nightMats.push(coneMat);
      const deck = new Mesh(new CylinderGeometry(R * 0.82, R * 0.82, 0.12, 36), steel);
      deck.position.y = y0 + 0.9;
      grp.add(deck, cone, ribs, dome);
    }
    if (b.id === "praesidialamt" || b.id === "bundestag") {
      const n = b.id === "bundestag" ? 8 : 6;
      // Gebälk wie beim Rathaus-Portikus (columns.js), passend zur Säulenhöhe größer und ohne Giebel.
      // Oberkante wie bei der früheren flachen Platte (Säulen + 0,6 m), damit die oberste Fensterreihe
      // frei bleibt: die Säulen werden um das höhere Gebälk kürzer (Verhältnis gut 9:1 wie ionische Säulen)
      const es = b.id === "bundestag" ? 1.35 : 1.3;
      const ent = porticoTopGeometry(w - 2, 2.2, this.q, 0, es);
      // Säulen stehen auf dem Unterbau (Stylobat) statt in 0,9 m Höhe in der Luft
      const ch = Math.min(h - 1, 8) + 0.6 - ent.top + (0.9 - STYLOBATE);
      for (let i = 0; i < n; i++) {
        const cm = this.colMat || (this.colMat = weathered(lam("#f2eee5", { roughness: 0.7 }), { grime: 0.14, mottle: 0.07, streak: 0.06 }));
        // Säule mit Basis, Kanneluren und Kapitell (columns.js)
        const col = new Mesh(columnGeometry(ch, 0.4, this.q), cm);
        const cx = -w / 2 + 2 + (i * (w - 4)) / (n - 1);
        col.position.set(cx, STYLOBATE, f * (d / 2 + 1.4));
        col.userData.sharedGeo = true;
        col.castShadow = col.receiveShadow = cast;
        grp.add(col);
      }
      const em = this.entMat || (this.entMat = weathered(lam("#ebe6da", { roughness: 0.72 }), { grime: 0.15, mottle: 0.07, streak: 0.08 }));
      const arch = new Mesh(ent.geometry, em);
      arch.position.set(0, STYLOBATE + ch, f * (d / 2));
      arch.rotation.y = f > 0 ? 0 : Math.PI;
      arch.castShadow = arch.receiveShadow = cast;
      grp.add(arch);
      // Inschrift im Fries über den Säulen: dunkle Bronzebuchstaben – der Fries liegt mittags im Schatten
      // des Kranzgesimses, helles Gold auf hellem Stein war dort kaum zu lesen
      // (die Fläche darf etwas höher als der Fries sein: die Buchstaben füllen nur gut die Hälfte davon)
      const lh = (ent.frieze[1] - ent.frieze[0]) * 1.1;
      const lw = Math.min(w - 6, lh * 19);
      const bronze = this.letters(b.sign, lw, lh, { fg: "#5e4520", shadow: "rgba(18,12,4,0.55)", font: "Georgia, 'Times New Roman', serif", glow: "#ffd48a" });
      const letters = new Mesh(new PlaneGeometry(lw, lh), bronze);
      letters.position.set(0, STYLOBATE + ch + (ent.frieze[0] + ent.frieze[1]) / 2, f * (d / 2 + 2.2 - 0.02 * es + 0.012));
      letters.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(letters);
      this.flagPole(grp, w / 2 - 1, h, b.id === "bundestag" ? "republik" : "praesident");
    }
    if (b.id === "rathaus" || b.id === "ministerien") this.flagPole(grp, -w / 2 + 1, h, b.id === "rathaus" ? "stadt" : "republik");
    if (b.id === "kneipe") this.fachwerk(grp, { w, h, d, f });
    if (b.id === "kiosk" && !homeStyle) this.kioskFront(grp, { w, h, d, f, b });
    if (b.id === "jobcenter") this.jobcenterFront(grp, { w, h, d, f });
    if (b.id === "partei") {
      // drei Fahnen vor dem Eingang, senkrechtes Banner an der Fassade
      this.groundFlag(grp, -w / 2 + 0.9, f * (d / 2 + 1.6), "#c8352b");
      this.groundFlag(grp, -w / 2 + 2.3, f * (d / 2 + 1.6), "#f2f2f0", "#2c5aa0");
      this.groundFlag(grp, w / 2 - 2.0, f * (d / 2 + 1.6), "#2c5aa0");
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 512;
      const x = c.getContext("2d");
      x.fillStyle = "#c8352b";
      x.fillRect(0, 0, 128, 512);
      x.fillStyle = "#ffffff";
      x.font = "700 52px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
      x.textAlign = "center";
      x.save();
      x.translate(64, 256);
      x.rotate(-Math.PI / 2);
      x.fillText("ZUKUNFT KESSELBACH", 0, 18, 480);
      x.restore();
      const bannerTex = new CanvasTexture(c);
      bannerTex.colorSpace = SRGBColorSpace;
      // zwischen äußerem Fenster und Hauskante (Fenster bei ±(w−1,4)/2·¾)
      const banner = new Mesh(new PlaneGeometry(0.55, 3.2), lam("#ffffff", { map: bannerTex, roughness: 0.8, side: DoubleSide }));
      banner.position.set(w / 2 - 0.36, h - 2.6, f * (d / 2 + 0.05));
      banner.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(banner);
    }
    // Regierungsbauten werden nachts angestrahlt: Bodenstrahler mit warmem Lichtkegel auf der Fassade
    if (GOV.has(b.id) && this.q.name !== "niedrig") this.floodlights(grp, { w, h, d, f });
    if (b.id === "markt" || b.id === "getraenke") {
      // Werbeschild am Mast
      const pole = new Mesh(new CylinderGeometry(0.12, 0.12, 7, 8), lam("#7b7f86"));
      pole.position.set(w / 2 + 2, 3.5, f * (d / 2 + 2));
      // Werbetafel mit Angebotsplakat auf beiden Seiten (nachts hinterleuchtet)
      const markt = b.id === "markt";
      const c = document.createElement("canvas");
      c.width = 260;
      c.height = 160;
      const x = c.getContext("2d");
      x.fillStyle = markt ? "#2f8f46" : "#e3a92f";
      x.fillRect(0, 0, 260, 160);
      x.fillStyle = "#ffffff";
      x.fillRect(8, 8, 244, 40);
      x.fillStyle = markt ? "#2f8f46" : "#b0741a";
      x.font = "700 30px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
      x.textAlign = "center";
      x.fillText(markt ? "DISCOUNTER" : "KESSEL-QUELLE", 130, 39);
      x.fillStyle = "#ffffff";
      x.font = "700 24px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
      x.fillText(markt ? "Angebote der Woche" : "Kasten Wasser", 130, 80);
      // Preis-Störer
      x.fillStyle = "#d0261d";
      x.beginPath();
      x.arc(130, 122, 30, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#ffffff";
      x.font = "700 24px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
      x.fillText(markt ? "−30 %" : "3,99", 130, 131);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      const face = lam("#ffffff", { map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0 });
      this.nightMats.push(face);
      const edge = metal("#3a3f47", { roughness: 0.5 });
      const board = new Mesh(new BoxGeometry(2.6, 1.6, 0.3), [edge, edge, edge, edge, face, face]);
      board.position.set(w / 2 + 2, 7.4, f * (d / 2 + 2));
      board.castShadow = this.q.shadows;
      grp.add(pole, board);
    }
  }
  // Fachwerk am Gasthaus: Obergeschoss und Giebel mit dunklen Eichenbalken (Schwelle, Rähm,
  // Pfosten, Riegel, Streben, Andreaskreuze), Erdgeschoss verputzt auf Natursteinsockel
  fachwerk(grp, { w, h, d, f }) {
    const parts = [];
    const T = 0.16, dep = 0.07;
    const beam = (x0, y0, x1, y1, side) => {
      // side: "front" (Ebene z = f·d/2) oder ±1 (Seitenwand x = ±w/2); x0/x1 laufen entlang der Wand
      const len = Math.hypot(x1 - x0, y1 - y0);
      const g = new BoxGeometry(len + T * 0.5, T, dep);
      g.rotateZ(Math.atan2(y1 - y0, x1 - x0));
      if (side === "front") g.translate((x0 + x1) / 2, (y0 + y1) / 2, f * (d / 2 + dep / 2));
      else {
        g.rotateY(Math.PI / 2);
        g.translate(side * (w / 2 + dep / 2), (y0 + y1) / 2, (x0 + x1) / 2);
      }
      parts.push(g);
    };
    const y0 = 3.4, yR = h - 0.04, yS = 5.62;
    // Vorderseite Obergeschoss (Fenster bei x = ±2,3 … ±3,45)
    const W2 = w / 2 - 0.08;
    beam(-W2, y0, W2, y0, "front");
    beam(-W2, yR, W2, yR, "front");
    beam(-W2, yS, -3.65, yS, "front");
    beam(3.65, yS, W2, yS, "front");
    beam(-2.1, yS, 2.1, yS, "front");
    for (const x of [-W2, -3.65, -2.1, 0, 2.1, 3.65, W2]) beam(x, y0, x, yR, "front");
    for (const sd of [-1, 1]) {
      beam(sd * 3.65, y0, sd * W2, yR, "front"); // Strebe im Eckfeld („Mann“)
      beam(sd * 2.1, yS, sd * 3.65, yR, "front");
      beam(0, 4.3, sd * 2.1, yS, "front"); // Andreaskreuz über dem Schild
      beam(0, yS, sd * 2.1, 4.3, "front");
      beam(sd * 2.1, 2.3 + 2.0, sd * 3.65, 2.3 + 2.0, "front");
    }
    // Giebeldreieck
    const rh = Math.min(4.2, Math.max(1.6, Math.min(w, d) * 0.42));
    const gy = h + 0.05, cy = gy + rh * 0.48, cw = (w / 2) * (1 - 0.48);
    beam(-cw, cy, cw, cy, "front");
    beam(0, gy, 0, gy + rh - 0.12, "front");
    for (const sd of [-1, 1]) {
      beam(sd * (w / 2 - 0.3), gy, sd * cw * 0.55, cy, "front");
      beam(sd * cw * 0.95, gy, sd * cw * 0.95, cy, "front");
    }
    // Seitenwände Obergeschoss (Fenster bei z = ±1,08 … ±2,23)
    const D2 = d / 2 - 0.08;
    for (const sd of [-1, 1]) {
      beam(-D2, y0, D2, y0, sd);
      beam(-D2, yR, D2, yR, sd);
      for (const z of [-D2, -2.45, -0.85, 0.85, 2.45, D2]) beam(z, y0, z, yR, sd);
      beam(-0.85, y0, 0.85, yR, sd);
      beam(-0.85, yR, 0.85, y0, sd);
      beam(-D2, y0, -2.45, yR, sd);
      beam(D2, y0, 2.45, yR, sd);
    }
    const m = new Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), lam("#3b2717", { roughness: 0.82 }));
    m.castShadow = this.q.shadows;
    m.receiveShadow = this.q.shadows;
    grp.add(m);
  }
  // Büdchen: Verkaufsfenster mit Theke und Markise, Zeitungsständer, Eis-Aufsteller
  // Vordach (seit 2.8): Stahlrahmen mit Verbundglas statt einer dunklen Platte – Stirnblende, Seitenträger,
  // Wandprofil, zwei Querträger unter dem Glas, zwei schräge Konsolen zur Wand, zwei Einbauleuchten (nachts an)
  entranceCanopy(grp, { d, f, cast }) {
    if (!this.canopyParts) {
      const frame = [];
      frame.push(new BoxGeometry(3.8, 0.16, 0.05).translate(0, 3.46, 1.475));
      for (const sx of [-1, 1]) frame.push(new BoxGeometry(0.05, 0.16, 1.45).translate(sx * 1.875, 3.46, 0.75));
      frame.push(new BoxGeometry(3.8, 0.12, 0.08).translate(0, 3.47, 0.04));
      for (const sx of [-1, 1]) frame.push(new BoxGeometry(0.04, 0.09, 1.42).translate(sx * 0.63, 3.43, 0.75));
      const a = Math.atan2(0.54, 1.17), len = Math.hypot(0.54, 1.17);
      for (const sx of [-1, 1]) {
        frame.push(new BoxGeometry(0.05, 0.05, len).rotateX(-a).translate(sx * 1.84, 2.85 + 0.27, 0.03 + 0.585));
        frame.push(new BoxGeometry(0.12, 0.22, 0.02).translate(sx * 1.84, 2.85, 0.01));
      }
      const ni = (g) => (g.index ? g.toNonIndexed() : g);
      const mg = (list) => mergeGeometries(list.map((g) => {
        const n = ni(g);
        n.deleteAttribute("uv");
        return n;
      }));
      const lights = mg([-0.63, 0.63].map((x) => new CylinderGeometry(0.07, 0.07, 0.02, 16).translate(x, 3.375, 0.8)));
      const lightM = lam("#fff6e6", { emissive: "#ffe6c0", emissiveIntensity: 0, roughness: 0.3 });
      this.nightMats.push(lightM);
      this.canopyParts = {
        frame: mg(frame),
        glass: new BoxGeometry(3.72, 0.022, 1.42).translate(0, 3.55, 0.76),
        lights,
        frameM: metal("#3a3f46", { roughness: 0.4, metalness: 0.7 }),
        // leicht satiniertes Verbundglas mit wenig Metallanteil: spiegelt nachts nicht den Taghimmel
        glassM: glass("#93a6a1", { opacity: 0.45, roughness: 0.5, metalness: 0, envMapIntensity: 0.06 }),
        lightM,
      };
    }
    const C = this.canopyParts;
    for (const [geo, mat, sh] of [[C.frame, C.frameM, true], [C.glass, C.glassM, false], [C.lights, C.lightM, false]]) {
      const m = new Mesh(geo, mat);
      m.position.set(0, 0, f * (d / 2));
      m.rotation.y = f > 0 ? 0 : Math.PI;
      m.castShadow = sh && cast;
      m.receiveShadow = cast;
      m.userData.sharedGeo = true;
      grp.add(m);
    }
  }
  // Kiosk (seit 2.8): vorgebautes Verkaufsfenster mit Edelstahl-Theke und Schiebefenster (eine Hälfte
  // offen), Auslage mit Seitenwänden, Decke und Lichtleiste; gestreifte Markise mit Volant, Seitenteilen
  // und Fallstange; schmale Personaltür mit Glaseinsatz und Stufe; Zeitungsständer mit erfundenen Titeln;
  // Tafel mit den Preisen aus dem Spiel (needs.js). Der gelbe Ring vor der Mitte liegt jetzt vor der Theke.
  kioskFront(grp, { w, h, d, f, b }) {
    const z0 = f * (d / 2);
    const cast = this.q.shadows;
    const rot = f > 0 ? 0 : Math.PI;
    const put = (m, x, y, dz, c = false) => {
      m.position.set(x, y, z0 + f * dz);
      m.castShadow = c && cast;
      m.receiveShadow = cast;
      grp.add(m);
      return m;
    };
    const box = (bw, bh, bd, mat, x, y, dz, c = false) => put(new Mesh(new BoxGeometry(bw, bh, bd), mat), x, y, dz, c);
    const plane = (pw, ph, mat, x, y, dz) => {
      const m = put(new Mesh(new PlaneGeometry(pw, ph), mat), x, y, dz);
      m.rotation.y = rot;
      return m;
    };
    const cvs = (cw, ch, draw) => {
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      draw(c.getContext("2d"));
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const frameM = metal("#2b3038", { roughness: 0.45, metalness: 0.7 });
    const steel = metal("#c9ced6", { roughness: 0.28, metalness: 0.9 });
    // ---------------- Verkaufsfenster als Vorbau ----------------
    const cx = -0.2, bw = 2.6, bd = 0.45, yb = 0.98, yt = 2.32;
    box(bw, yb - 0.1, bd, lam("#35433d", { roughness: 0.6 }), cx, (yb + 0.1) / 2, bd / 2, true);
    const panel = lam("#44554d", { roughness: 0.5 });
    for (const sx of [-1, 1]) plane(bw / 2 - 0.22, yb - 0.4, panel, cx + (sx * bw) / 4, (yb + 0.1) / 2 + 0.02, bd + 0.003);
    box(bw + 0.2, 0.05, bd + 0.24, steel, cx, yb + 0.025, bd / 2 + 0.1, true);
    box(bw + 0.08, 0.12, bd + 0.06, frameM, cx, yt + 0.06, bd / 2 + 0.01, true);
    for (const sx of [-1, 1]) box(0.06, yt - yb, bd, frameM, cx + sx * (bw / 2 - 0.03), (yb + yt) / 2, bd / 2, true);
    // Auslage: Regalwand (zweimal nebeneinander), helle Seitenwände, Decke mit Lichtleiste
    const kt = kioskTexture();
    const backM = lam("#ffffff", { map: kt, emissive: "#ffe2b0", emissiveMap: kt, emissiveIntensity: 0, roughness: 0.7 });
    this.nightMats.push(backM);
    for (const sx of [-1, 1]) plane(bw / 2 - 0.06, yt - yb - 0.04, backM, cx + sx * (bw / 4 - 0.03), (yb + yt) / 2, 0.012);
    const inner = lam("#e6e0d4", { roughness: 0.8 });
    for (const sx of [-1, 1]) {
      const sw = put(new Mesh(new PlaneGeometry(bd - 0.02, yt - yb), inner), cx + sx * (bw / 2 - 0.062), (yb + yt) / 2, bd / 2);
      sw.rotation.y = -sx * (Math.PI / 2);
    }
    const ceil = put(new Mesh(new PlaneGeometry(bw - 0.12, bd), inner), cx, yt - 0.004, bd / 2);
    ceil.rotation.x = Math.PI / 2;
    const stripM = lam("#fff6e2", { emissive: "#ffe9c4", emissiveIntensity: 0.25, roughness: 0.4 });
    this.nightMats.push(stripM);
    box(bw - 0.5, 0.025, 0.07, stripM, cx, yt - 0.02, bd * 0.55);
    // Schiebefenster: Laufschienen, zwei Flügel auf der einen Hälfte (die andere ist offen)
    box(bw - 0.08, 0.035, 0.08, frameM, cx, yb + 0.068, bd - 0.045);
    box(bw - 0.08, 0.035, 0.08, frameM, cx, yt - 0.018, bd - 0.045);
    const gl = glass("#a9bcc6", { opacity: 0.22, roughness: 0.04 });
    const paneW = bw / 2 - 0.06, paneH = yt - yb - 0.1, pcx = cx - bw / 4 + 0.015;
    for (const [k, dz] of [[0, bd - 0.025], [1, bd - 0.065]]) {
      plane(paneW - 0.04, paneH - 0.04, gl, pcx + k * 0.03, (yb + yt) / 2 + 0.018, dz);
      for (const sx of [-1, 1]) box(0.03, paneH, 0.02, frameM, pcx + k * 0.03 + sx * (paneW / 2 - 0.015), (yb + yt) / 2 + 0.018, dz);
      for (const sy of [-1, 1]) box(paneW, 0.03, 0.02, frameM, pcx + k * 0.03, (yb + yt) / 2 + 0.018 + sy * (paneH / 2 - 0.015), dz);
    }
    box(0.025, 0.22, 0.03, steel, pcx + paneW / 2 - 0.07, 1.62, bd);
    // Aufkleber und „Geöffnet“-Schild am geschlossenen Flügel
    const sticker = lam("#ffffff", { map: textTexture("Kartenzahlung", { w: 256, h: 80, size: 30, bg: "#f4f6f8", fg: "#1f3b66", radius: 14 }), roughness: 0.5 });
    plane(0.26, 0.08, sticker, pcx - paneW / 2 + 0.2, 1.24, bd - 0.013);
    const open = lam("#ffffff", { map: textTexture("GEÖFFNET", { w: 256, h: 80, size: 40, bg: "#2e7d4f", fg: "#ffffff", radius: 10 }), roughness: 0.5 });
    plane(0.32, 0.1, open, pcx, 2.08, bd - 0.013);
    // Dinge auf der Theke: Kartenterminal, Kaugummi-Aufsteller
    const term = box(0.08, 0.035, 0.15, lam("#1d2024", { roughness: 0.4 }), cx + 0.5, yb + 0.068, bd + 0.06);
    term.rotation.x = f * 0.25;
    const candy = cvs(128, 48, (x) => {
      const cols = ["#d63b3b", "#f2c230", "#3a8ed6", "#46a85a", "#e07a2e", "#9a4ad6"];
      x.fillStyle = "#f2efe8";
      x.fillRect(0, 0, 128, 48);
      for (let i = 0; i < 8; i++) {
        x.fillStyle = cols[i % cols.length];
        x.fillRect(4 + i * 15, 8, 12, 34);
        x.fillStyle = "rgba(255,255,255,0.5)";
        x.fillRect(6 + i * 15, 12, 3, 24);
      }
    });
    box(0.32, 0.1, 0.14, lam("#ffffff", { map: candy, roughness: 0.5 }), cx + 0.95, yb + 0.1, bd + 0.02);
    // ---------------- Markise mit Volant, Seitenteilen und Fallstange ----------------
    const aw0 = 2.95, aw1 = 2.45, ad = 1.25, aww = 3.0;
    if (!this.awningMat) {
      // scharfe Streifen in Stoffstruktur (feines Gewebe, Nähte), zur Vorderkante hin etwas ausgeblichen
      const stripes = (x, ch) => {
        for (let i = 0; i < 8; i++) {
          x.fillStyle = i % 2 ? "#ece6da" : "#b8322a";
          x.fillRect(i * 32, 0, 32, ch);
          x.fillStyle = "rgba(0,0,0,0.18)";
          x.fillRect(i * 32, 0, 1, ch);
        }
        const R = rng(31);
        for (let y = 0; y < ch; y += 2) {
          x.fillStyle = `rgba(0,0,0,${(0.03 + R() * 0.04).toFixed(3)})`;
          x.fillRect(0, y, 256, 1);
        }
      };
      const t = cvs(256, 64, (x) => {
        stripes(x, 64);
        const g = x.createLinearGradient(0, 0, 0, 64);
        g.addColorStop(0, "rgba(0,0,0,0.12)");
        g.addColorStop(0.7, "rgba(255,255,255,0)");
        g.addColorStop(1, "rgba(255,255,255,0.08)");
        x.fillStyle = g;
        x.fillRect(0, 0, 256, 64);
      });
      this.awningMat = lam("#ffffff", { map: t, side: DoubleSide, roughness: 0.8 });
      // Volant: dieselben Streifen, unten bogenförmig ausgeschnitten
      const v = cvs(256, 48, (x) => {
        stripes(x, 48);
        x.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 8; i++) {
          x.beginPath();
          x.arc(i * 32 + 32, 48, 16, Math.PI, 0);
          x.fill();
        }
      });
      this.valanceMat = lam("#ffffff", { map: v, side: DoubleSide, roughness: 0.8, alphaTest: 0.5 });
    }
    const slope = Math.hypot(ad, aw0 - aw1), tilt = Math.PI / 2 - Math.atan2(aw0 - aw1, ad);
    const aw = put(new Mesh(new PlaneGeometry(aww, slope), this.awningMat), cx, (aw0 + aw1) / 2, ad / 2, true);
    aw.rotation.set(-f * tilt, rot, 0);
    const val = plane(aww, 0.24, this.valanceMat, cx, aw1 - 0.12, ad);
    val.castShadow = cast;
    const cheekM = lam("#b8322a", { side: DoubleSide, roughness: 0.8 });
    const cheek = new Shape();
    cheek.moveTo(0, aw0);
    cheek.lineTo(f * ad, aw1);
    cheek.lineTo(f * ad, aw1 - 0.06);
    cheek.lineTo(0, aw1 + 0.02);
    const cg = new ShapeGeometry(cheek);
    cg.rotateY(-Math.PI / 2);
    for (const sx of [-1, 1]) {
      const m = new Mesh(cg, cheekM);
      m.position.set(cx + (sx * aww) / 2, 0, z0);
      m.castShadow = cast;
      grp.add(m);
    }
    const bar = box(aww + 0.04, 0.045, 0.045, frameM, cx, aw1, ad - 0.01);
    bar.castShadow = false;
    box(aww + 0.06, 0.08, 0.1, frameM, cx, aw0 + 0.02, 0.05);
    // ---------------- Personaltür ----------------
    // Der Steinsockel steht 0,2 m vor der Wand: Tür davor, Zarge füllt die Laibung bis zur Wand
    const dx = 2.15, dw = 0.9, dh = 2.12, dd = 0.2;
    box(0.07, dh + 0.08, dd + 0.06, frameM, dx - dw / 2 - 0.035, 0.14 + dh / 2, (dd + 0.06) / 2, true);
    box(0.07, dh + 0.08, dd + 0.06, frameM, dx + dw / 2 + 0.035, 0.14 + dh / 2, (dd + 0.06) / 2, true);
    box(dw + 0.14, 0.07, dd + 0.06, frameM, dx, 0.14 + dh + 0.035, (dd + 0.06) / 2, true);
    box(dw, dh, 0.045, lam("#2f4a3c", { roughness: 0.5 }), dx, 0.14 + dh / 2, dd + 0.022, true);
    plane(0.5, 0.62, glass("#22303a", { opacity: 0.9, transparent: false }), dx, 1.66, dd + 0.046);
    for (const sy of [-1, 1]) box(0.56, 0.035, 0.02, frameM, dx, 1.66 + sy * 0.325, dd + 0.05);
    for (const sx of [-1, 1]) box(0.035, 0.68, 0.02, frameM, dx + sx * 0.265, 1.66, dd + 0.05);
    plane(dw - 0.06, 0.22, steel, dx, 0.27, dd + 0.046);
    const hx = dx - dw / 2 + 0.1;
    box(0.05, 0.17, 0.02, steel, hx, 1.02, dd + 0.052);
    box(0.15, 0.025, 0.025, steel, hx + 0.06, 1.06, dd + 0.077);
    const priv = lam("#ffffff", { map: textTexture("PRIVAT", { w: 160, h: 60, size: 34, bg: "#f4f4f0", fg: "#222222", radius: 6 }), roughness: 0.45 });
    plane(0.22, 0.08, priv, dx, 1.24, dd + 0.046);
    box(1.15, 0.13, 0.42, this.stoneMat || lam("#b9b4aa"), dx, 0.065, dd + 0.21);
    // Wandleuchte über der Tür (nachts an)
    box(0.18, 0.1, 0.16, frameM, dx, 2.5, 0.1);
    const lampM = lam("#fff3da", { emissive: "#ffd9a0", emissiveIntensity: 0, roughness: 0.3 });
    this.nightMats.push(lampM);
    box(0.15, 0.02, 0.13, lampM, dx, 2.44, 0.1);
    // ---------------- Zeitungsständer (erfundene Titel) ----------------
    const rx = -(w / 2 - 0.75);
    const titles = [["KESSELBOTE", "#f4f1e8", "#1f3b66"], ["SPORT", "#1f4f9c", "#ffffff"], ["RÄTSEL", "#f2c230", "#222222"], ["MOTOR", "#c8262c", "#ffffff"], ["GARTEN", "#3f7d46", "#ffffff"], ["KOCHEN", "#f4f1e8", "#b8322a"], ["REISEN", "#2a8fb0", "#ffffff"], ["WOHNEN", "#e9dfcf", "#5a4634"], ["STADTBLATT", "#f4f1e8", "#222222"]];
    const cover = ([name, bg, fg], i) => cvs(128, 168, (x) => {
      const R = rng(700 + i);
      x.fillStyle = bg;
      x.fillRect(0, 0, 128, 168);
      x.fillStyle = fg;
      x.font = `800 ${name.length > 7 ? 20 : 26}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
      x.textAlign = "center";
      x.fillText(name, 64, 26, 120);
      x.fillRect(8, 32, 112, 2);
      const g = x.createLinearGradient(0, 40, 0, 120);
      const hue = Math.floor(R() * 360);
      g.addColorStop(0, `hsl(${hue},35%,62%)`);
      g.addColorStop(1, `hsl(${(hue + 40) % 360},30%,38%)`);
      x.fillStyle = g;
      x.fillRect(8, 40, 112, 74);
      x.fillStyle = bg === "#f4f1e8" || bg === "#e9dfcf" || bg === "#f2c230" ? "#222222" : "#ffffff";
      for (let k = 0; k < 4; k++) x.fillRect(8, 122 + k * 11, 40 + R() * 70, k ? 5 : 8);
    });
    const post = metal("#8d939a", { roughness: 0.4, metalness: 0.8 });
    for (const sx of [-1, 1]) for (const dz of [0.28, 0.58]) box(0.022, 1.42, 0.022, post, rx + sx * 0.47, 0.71, dz);
    for (let t = 0; t < 3; t++) {
      const yB = 0.36 + t * 0.37, dzT = 0.56 - t * 0.09;
      box(0.94, 0.022, 0.2, post, rx, yB, dzT - 0.06);
      box(0.94, 0.05, 0.015, post, rx, yB + 0.03, dzT + 0.04);
      for (let j = 0; j < 3; j++) {
        const i = t * 3 + j;
        const m = put(new Mesh(new PlaneGeometry(0.26, 0.34), lam("#ffffff", { map: cover(titles[i], i), roughness: 0.75 })), rx - 0.3 + j * 0.3, yB + 0.18, dzT - 0.02);
        m.rotation.set(-f * 0.32, rot, 0);
      }
    }
    const rackSign = lam("#ffffff", { map: textTexture("ZEITUNGEN · ZEITSCHRIFTEN", { w: 512, h: 64, size: 30, bg: "#1f4f9c", fg: "#ffffff", radius: 6 }), roughness: 0.5 });
    plane(0.94, 0.12, rackSign, rx, 1.5, 0.59);
    // ---------------- Preistafel an der Wand (Preise aus dem Spiel) ----------------
    const eur = (v) => v.toFixed(2).replace(".", ",") + " €";
    const menu = cvs(256, 184, (x) => {
      x.fillStyle = "#23282a";
      x.fillRect(0, 0, 256, 184);
      x.fillStyle = "rgba(255,255,255,0.05)";
      for (let k = 0; k < 40; k++) x.fillRect((k * 53) % 256, (k * 37) % 184, 30, 2);
      x.fillStyle = "#f4efe2";
      x.font = `700 26px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
      x.textAlign = "center";
      x.fillText("KAFFEE & SNACKS", 128, 32);
      x.font = `500 21px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
      [["Cappuccino", PAUSE.cappuccino?.geld], ["Laugenbrezel", PAUSE.brezel?.geld]].forEach(([n, v], k) => {
        x.textAlign = "left";
        x.fillText(n, 18, 76 + k * 34);
        x.textAlign = "right";
        if (v) x.fillText(eur(v), 238, 76 + k * 34);
      });
      x.textAlign = "center";
      x.fillStyle = "#f2c230";
      x.fillText("Kalte Getränke · Zeitungen", 128, 160);
    });
    box(0.86, 0.64, 0.04, lam("#6b4a2e", { roughness: 0.7 }), rx, 2.1, 0.02);
    plane(0.78, 0.56, lam("#ffffff", { map: menu, roughness: 0.85 }), rx, 2.1, 0.042);
    // Vorbau und Theke sind fest (die Figur läuft nicht hinein)
    this.colliders.push({ id: "kiosk-theke", h: 2.4, minX: b.x + cx - bw / 2 - 0.1, maxX: b.x + cx + bw / 2 + 0.1, minZ: f > 0 ? b.z + d / 2 : b.z - d / 2 - bd - 0.15, maxZ: f > 0 ? b.z + d / 2 + bd + 0.15 : b.z - d / 2 });
  }
  // Jobcenter: Öffnungszeiten-Tafel neben der Tür, Infostele mit Lageplan an der Fassade
  jobcenterFront(grp, { w, h, d, f }) {
    const z0 = f * (d / 2);
    const steel = metal("#c9ced6", { roughness: 0.3, metalness: 0.85 });
    // Öffnungszeiten neben der Tür
    const c = document.createElement("canvas");
    c.width = 192;
    c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = "#f4f6f8";
    x.fillRect(0, 0, 192, 256);
    x.fillStyle = "#2c3e5a";
    x.fillRect(0, 0, 192, 44);
    x.fillStyle = "#ffffff";
    x.font = "700 26px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
    x.textAlign = "center";
    x.fillText("ÖFFNUNGSZEITEN", 96, 31);
    x.fillStyle = "#1d2330";
    x.font = "22px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
    ["Mo–Fr", "7:30 – 16:00 Uhr", "", "Termine nur mit", "Wartenummer"].forEach((t, i) => x.fillText(t, 96, 84 + i * 32));
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const plate = new Mesh(new PlaneGeometry(0.48, 0.64), lam("#ffffff", { map: tex, roughness: 0.4 }));
    plate.position.set(-1.75, 1.75, z0 + f * 0.03);
    plate.rotation.y = f > 0 ? 0 : Math.PI;
    grp.add(plate);
    // Infostele mit Lageplan
    const stele = new Mesh(new BoxGeometry(0.62, 1.8, 0.12), metal("#2c3e5a", { roughness: 0.45, metalness: 0.5 }));
    stele.position.set(-w / 2 + 1.4, 0.9 + 0.12, z0 + f * 0.08);
    stele.castShadow = this.q.shadows;
    const mc = document.createElement("canvas");
    mc.width = 128;
    mc.height = 192;
    const m = mc.getContext("2d");
    m.fillStyle = "#e9eef2";
    m.fillRect(0, 0, 128, 192);
    m.fillStyle = "#c9d3db";
    for (let i = 0; i < 6; i++) m.fillRect(10 + (i % 2) * 58, 40 + Math.floor(i / 2) * 46, 50, 36);
    m.fillStyle = "#d0261d";
    m.beginPath();
    m.arc(64, 120, 8, 0, Math.PI * 2);
    m.fill();
    m.fillStyle = "#2c3e5a";
    m.font = "700 18px 'Barlow Condensed', Arial, sans-serif";
    m.textAlign = "center";
    m.fillText("SIE SIND HIER", 64, 26);
    const mt = new CanvasTexture(mc);
    mt.colorSpace = SRGBColorSpace;
    const map = new Mesh(new PlaneGeometry(0.5, 0.75), lam("#ffffff", { map: mt, roughness: 0.4 }));
    map.position.set(-w / 2 + 1.4, 1.35, z0 + f * 0.145);
    map.rotation.y = f > 0 ? 0 : Math.PI;
    grp.add(stele, map);
  }
  // Hauptportal des Bundestags: hohe Doppeltür aus Bronze und Glas mit Oberlicht, in einem profilierten
  // Steingewände mit Verdachung. Der Sockel steht 0,2 m vor der Wand; das Gewände reicht von der Wand bis
  // 0,12 m vor den Sockel, die Tür sitzt darin zurückgesetzt (Laibung). Nachts leuchtet die Halle dahinter.
  parliamentPortal(grp, { d, f, cast, y0 = 0.3 }) {
    const sm = this.portalStone || (this.portalStone = weathered(lam("#e6e1d5", { roughness: 0.74 }), { grime: 0.12, mottle: 0.06, streak: 0.05 }));
    if (!this.portalMats) {
      const lobby = lam("#55616b", { emissive: "#ffffff", emissiveMap: lobbyTexture(), emissiveIntensity: 0, roughness: 0.05, metalness: 0.85, envMapIntensity: 1.5 });
      this.nightMats.push(lobby);
      this.portalMats = { bronze: metal("#5b4630", { roughness: 0.36, metalness: 0.85 }), brass: metal("#b5925a", { roughness: 0.22, metalness: 0.95 }), lobby };
    }
    const { bronze, brass, lobby } = this.portalMats;
    const W = 2.6, H = 3.6, wall = d / 2, depth = 0.32, recess = 0.2;
    const add = (geo, mat, x, y, z0, dz) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, f * (wall + z0 + dz / 2));
      m.castShadow = cast;
      m.receiveShadow = cast;
      grp.add(m);
      return m;
    };
    // Gewände: breite Faschen außen, darin eine glatte Laibung bis zur Tür
    for (const s of [-1, 1]) {
      add(new BoxGeometry(0.38, H + 0.12, depth), sm, s * (W / 2 + 0.19), y0 + (H + 0.12) / 2, 0, depth);
      add(new BoxGeometry(0.05, H + 0.12, 0.04), sm, s * (W / 2 + 0.4), y0 + (H + 0.12) / 2, 0, depth + 0.04);
    }
    const top = y0 + H + 0.12;
    add(new BoxGeometry(W + 0.76, 0.5, depth), sm, 0, top + 0.25, 0, depth);
    // Verdachung: Gesims mit Unterkante und Abdeckplatte
    add(new BoxGeometry(W + 1.0, 0.08, depth + 0.1), sm, 0, top + 0.54, 0, depth + 0.1);
    add(new BoxGeometry(W + 1.12, 0.12, depth + 0.18), sm, 0, top + 0.64, 0, depth + 0.18);
    // Türblatt-Ebene (zurückgesetzt): Glas, Bronzerahmen, Kämpfer, Oberlicht mit Sprossen
    const zg = recess, gw = W - 0.16, dh = 2.8;
    add(new BoxGeometry(gw, H - 0.06, 0.04), lobby, 0, y0 + (H - 0.06) / 2, zg, 0.04);
    const fz = zg + 0.02, fd = 0.07;
    for (const s of [-1, 1]) add(new BoxGeometry(0.1, H, fd), bronze, s * (W / 2 - 0.05), y0 + H / 2, fz, fd);
    add(new BoxGeometry(W, 0.1, fd), bronze, 0, y0 + H - 0.05, fz, fd);
    add(new BoxGeometry(W, 0.16, fd + 0.02), bronze, 0, y0 + dh + 0.08, fz, fd + 0.02);
    add(new BoxGeometry(0.12, dh, fd), bronze, 0, y0 + dh / 2, fz, fd);
    for (const s of [-1, 1]) {
      // Sockelblech und Querriegel je Flügel
      add(new BoxGeometry(gw / 2 - 0.06, 0.32, fd - 0.01), bronze, s * (gw / 4 + 0.03), y0 + 0.16, fz, fd - 0.01);
      add(new BoxGeometry(gw / 2 - 0.06, 0.06, fd - 0.02), bronze, s * (gw / 4 + 0.03), y0 + 1.05, fz, fd - 0.02);
      // lange Stoßgriffe aus Messing am Mittelpfosten
      add(new BoxGeometry(0.035, 1.3, 0.035), brass, s * 0.2, y0 + 1.25, fz + fd + 0.05, 0.035);
      for (const yy of [0.62, 1.88]) add(new BoxGeometry(0.02, 0.02, 0.06), brass, s * 0.2, y0 + yy, fz + fd, 0.06);
    }
    const th = H - dh - 0.26, ty = y0 + dh + 0.16 + th / 2;
    for (let k = 1; k < 6; k++) add(new BoxGeometry(0.035, th, 0.04), bronze, -gw / 2 + (k * gw) / 6, ty, fz, 0.04);
  }
  floodlights(grp, { w, h, d, f }) {
    if (!this.washMat) this.washMat = new MeshBasicMaterial({ color: "#ffd9a0", map: washTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false, side: DoubleSide });
    const n = Math.max(2, Math.round(w / 5));
    const fixture = this.floodGeo || (this.floodGeo = floodlightGeometry(this.q));
    if (!this.floodFixMats) {
      // Gehäuse aus dunkelgrauem, pulverbeschichtetem Alu; Glas mit hellem Reflektor dahinter, nachts leuchtend
      const lens = surface("#d9d4c8", { roughness: 0.18, metalness: 0.3, emissive: "#ffd9a0", emissiveIntensity: 0 });
      this.nightMats.push(lens);
      this.floodFixMats = [metal("#33373c", { roughness: 0.55, metalness: 0.6 }), lens];
    }
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const fx = new Mesh(fixture, this.floodFixMats);
      // auf der Oberkante des Sockels (der 0,2 m vor der Wand endet), nicht davor in der Luft
      fx.position.set(x, 0.9, f * (d / 2 + 0.12));
      fx.rotation.y = f > 0 ? 0 : Math.PI;
      fx.userData.sharedGeo = true;
      fx.userData.sharedMat = true;
      const wash = new Mesh(new PlaneGeometry(Math.min(5.5, (w / n) * 1.25), h - 0.6), this.washMat);
      wash.position.set(x, 0.9 + (h - 0.6) / 2, f * (d / 2 + 0.04));
      wash.rotation.y = f > 0 ? 0 : Math.PI;
      wash.renderOrder = 2;
      grp.add(fx, wash);
    }
  }
  // Fahnenmast auf dem Dach: schlanker Aluminiummast mit vergoldetem Knauf, daran eine Stofffahne
  // mit eigenem Motiv (flagTexture) statt einer einfarbigen Fläche; sie bauscht sich im Wind (Animation
  // mit neu berechneten Normalen, damit die Falten Licht und Schatten bekommen)
  flagPole(grp, x, h, kind) {
    const pole = new Mesh(new CylinderGeometry(0.045, 0.075, 8, 12), metal("#dfe2e6", { roughness: 0.32, metalness: 0.8 }));
    pole.position.set(x, h + 4, 0);
    const knob = new Mesh(new SphereGeometry(0.11, 12, 8), metal("#d6b553", { roughness: 0.28, metalness: 0.95 }));
    knob.position.set(x, h + 8.08, 0);
    const flag = new Mesh(new PlaneGeometry(2.6, 1.56, 16, 8), lam("#ffffff", { map: flagTexture(kind), side: DoubleSide, roughness: 0.92 }));
    flag.position.set(x + 1.35, h + 7.12, 0);
    flag.userData.base = flag.geometry.attributes.position.array.slice();
    grp.add(pole, knob, flag);
    this.flags.push(flag);
  }
  setHome(housing, reno = null) {
    const rkey = housing === "sanierung" && reno ? [reno.strom, reno.heizung, reno.waende, reno.boden].map((v) => Math.floor((v || 0) / 25)).join("") : "";
    if (housing === this.homeHousing && rkey === this.homeReno) return;
    const b = L.byId.home;
    if (this.home) {
      this.group.remove(this.home.grp);
      this.home.grp.traverse((o) => {
        // geteilte Einheitsformen und Materialien (Fenster, Sockelstein) nicht freigeben
        if (!o.userData?.sharedGeo) o.geometry?.dispose();
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) {
          if (m === this.stoneMat || m === this.doorParts?.fm || m === this.doorParts?.hm) continue;
          this.nightMats = this.nightMats.filter((x) => x !== m);
          m.map?.dispose();
          m.emissiveMap?.dispose();
          m.dispose();
        }
      });
      this.colliders = this.colliders.filter((c) => c !== this.home.col && c.id !== "container");
    }
    let hs = L.HOME_STYLE[housing] || L.HOME_STYLE.wg;
    // Sanierung: Fassade wird mit dem Fortschritt heller
    if (housing === "sanierung" && reno) hs = { ...hs, color: "#" + new Color("#857c70").lerp(new Color("#e2d7c2"), Math.min(1, (reno.waende || 0) / 100)).getHexString() };
    this.home = this.buildBuilding(b, { ...hs, key: housing });
    this.homeHousing = housing;
    this.homeReno = rkey;
    if (housing === "villa") {
      const pool = new Mesh(new BoxGeometry(6, 0.1, 3.2), lam("#5fb3d9", { emissive: "#5fb3d9", emissiveIntensity: 0.15 }));
      pool.position.set(-hs.w / 2 - 4.2, 0.08, 0);
      this.home.grp.add(pool);
    }
    if (housing === "sanierung") this.buildSite(this.home.grp, hs, reno || {});
    if (housing === "eigenheim") this.buildGarden(this.home.grp, hs);
  }
  // Baustelle: Gerüst, vernagelte Fenster, Container, Bauzaun – verschwinden mit dem Fortschritt
  buildSite(grp, hs, r) {
    const cast = this.q.shadows;
    const w = hs.w, h = hs.h, d = L.byId.home.d;
    const f = 1;
    const pipe = lam("#9aa3ad");
    const plank = lam("#8b6a43");
    if ((r.waende || 0) < 100) {
      // Gerüst vor der Fassade
      const fz = f * (d / 2 + 1.1);
      for (let i = 0; i <= 4; i++) {
        const x = -w / 2 + 0.4 + (i * (w - 0.8)) / 4;
        const post = new Mesh(new CylinderGeometry(0.06, 0.06, h + 0.6, 6), pipe);
        post.position.set(x, (h + 0.6) / 2, fz);
        post.castShadow = cast;
        grp.add(post);
      }
      for (let lv = 1; lv <= 3; lv++) {
        const y = (lv * h) / 3.3;
        const deck = new Mesh(new BoxGeometry(w - 0.4, 0.08, 0.9), plank);
        deck.position.set(0, y, fz - 0.1);
        deck.castShadow = cast;
        const rail = new Mesh(new BoxGeometry(w - 0.4, 0.05, 0.05), pipe);
        rail.position.set(0, y + 0.9, fz + 0.35);
        grp.add(deck, rail);
      }
      const net = new Mesh(new PlaneGeometry(w - 1, h * 0.8), new MeshBasicMaterial({ color: "#3f7d4a", transparent: true, opacity: 0.28, side: DoubleSide, depthWrite: false }));
      net.position.set(0, h * 0.5, fz + 0.42);
      grp.add(net);
    }
    // Vernagelte Fenster: weniger, je weiter Elektrik und Heizung sind
    const boards = Math.round(6 * (1 - ((r.strom || 0) + (r.heizung || 0)) / 200));
    for (let i = 0; i < boards; i++) {
      const bx = -w / 2 + 2 + (i % 3) * ((w - 4) / 2);
      const by = 2.4 + Math.floor(i / 3) * 2.6;
      const bd = new Mesh(new BoxGeometry(1.3, 1.1, 0.06), plank);
      bd.position.set(bx, by, f * (d / 2 + 0.05));
      bd.rotation.z = ((i * 37) % 10) / 60 - 0.08;
      grp.add(bd);
    }
    if ((r.boden || 0) < 100) {
      // Bauschuttcontainer mit Schutt
      const cont = new Mesh(new BoxGeometry(2.6, 1.2, 1.5), lam("#d3741f"));
      cont.position.set(w / 2 + 2.2, 0.6, 2.6);
      cont.castShadow = cast;
      const rubble = new Mesh(new IcosahedronGeometry(0.9, 0), lam("#8c8578", { flatShading: true }));
      rubble.scale.set(1.2, 0.5, 0.7);
      rubble.position.set(w / 2 + 2.2, 1.25, 2.6);
      grp.add(cont, rubble);
      this.colliders.push({ id: "container", h: 1.5, minX: L.byId.home.x + w / 2 + 0.8, maxX: L.byId.home.x + w / 2 + 3.6, minZ: L.byId.home.z + 1.7, maxZ: L.byId.home.z + 3.5 });
    }
    if (((r.strom || 0) + (r.heizung || 0) + (r.waende || 0) + (r.boden || 0)) / 4 < 100) {
      // Bauzaun und Schild
      const fence = lam("#c7ccd1", { transparent: true, opacity: 0.85 });
      for (const x of [-w / 2 - 0.4, w / 2 + 0.4]) {
        const fe = new Mesh(new BoxGeometry(0.05, 1.8, 3.2), fence);
        fe.position.set(x, 0.9, f * (d / 2 + 1.8));
        grp.add(fe);
      }
      const sign = new Mesh(new PlaneGeometry(2.4, 0.9), new MeshBasicMaterial({ map: textTexture("BAUSTELLE · BETRETEN AUF EIGENE GEFAHR", { bg: "#f2c230", fg: "#1a1a1a", size: 30 }), transparent: true }));
      sign.position.set(-w / 2 - 0.36, 1.2, f * (d / 2 + 1.8));
      sign.rotation.y = -Math.PI / 2;
      grp.add(sign);
    }
  }
  // Eigenheim: Gartenzaun, Blumenbeete, Briefkasten
  buildGarden(grp, hs) {
    const w = hs.w, d = L.byId.home.d;
    const white = lam("#f4f1ea");
    for (let i = 0; i < 9; i++) {
      const x = -w / 2 + (i * w) / 8;
      if (Math.abs(x) < 1.4) continue;
      const post = new Mesh(new BoxGeometry(0.1, 0.8, 0.1), white);
      post.position.set(x, 0.4, d / 2 + 2.3);
      grp.add(post);
    }
    const rail = new Mesh(new BoxGeometry(w, 0.08, 0.06), white);
    rail.position.set(0, 0.65, d / 2 + 2.3);
    grp.add(rail);
    for (const x of [-w / 2 + 2, w / 2 - 2]) {
      const bed = new Mesh(new BoxGeometry(2.6, 0.25, 0.9), lam("#5b3f28"));
      bed.position.set(x, 0.12, d / 2 + 1.6);
      grp.add(bed);
      for (let k = 0; k < 5; k++) {
        const fl = new Mesh(new SphereGeometry(0.16, 8, 6), lam(["#e0685c", "#e6c14f", "#c86fd1", "#ffffff", "#ff9a3c"][k]));
        fl.position.set(x - 1 + k * 0.5, 0.42, d / 2 + 1.6);
        grp.add(fl);
      }
    }
  }

  // ---------------- Natur & Stadtmöbel ----------------
  buildLake() {
    // Sandufer: am Wasser ein dunkler, nasser Streifen, dann feuchter und trockener Sand;
    // der äußere Rand ist unregelmäßig und geht ins Gras über (statt eines exakten Kreises)
    const shoreMat = this.pmat("concrete", 6, 6, { color: "#d9c79c" });
    shoreMat.vertexColors = true;
    const shore = new Mesh(shoreRing(L.LAKE.r, this.q.name === "niedrig" ? 64 : 160), shoreMat);
    shore.position.set(L.LAKE.x, 0.04, L.LAKE.z);
    this.add(shore, { receive: true });
    // Wasser mit Wellen, Himmelsspiegelung, Sonnenglitzern und Ringen um die Enten
    // Hoch/Mittel: PBR-Wasser mit echter Umgebungsspiegelung, Niedrig: einfacher Shader
    this.waterPBR = this.q.name !== "niedrig";
    const lakeGeo = new CircleGeometry(L.LAKE.r, 64);
    // Hoch am Desktop: echte Spiegelung (Reflector, halbe Auflösung, einmal je Bild)
    if (this.q.name === "hoch" && !this.q.touch) {
      this.water = new Reflector(lakeGeo, { textureWidth: 640, textureHeight: 640, clipBias: 0.003, multisample: 0 });
      const tm = this.water.material.uniforms.textureMatrix.value;
      this.water.material.dispose();
      this.waterMat = makeWaterPBR(1, { texture: this.water.getRenderTarget().texture, matrix: tm });
      this.water.material = this.waterMat;
      const once = this.water.onBeforeRender;
      // nur im Hauptdurchgang spiegeln (nicht erneut im AO-Pass) und nur, wenn der See zu sehen ist
      this.water.onBeforeRender = (r, sc, cam, ...rest) => {
        if (this.reflFrame === this.frameNo) return;
        this.reflFrame = this.frameNo;
        once(r, sc, cam, ...rest);
      };
    } else {
      this.waterMat = this.waterPBR ? makeWaterPBR(this.q.name === "hoch" ? 1 : 0) : makeWaterMaterial(0);
      this.water = new Mesh(lakeGeo, this.waterMat);
    }
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(L.LAKE.x, 0.07, L.LAKE.z);
    this.add(this.water, { receive: true });
    buildShore(this.group, this.q, L.LAKE);
    for (let i = 0; i < 4; i++) {
      const duck = makeDuck(i % 2 === 0, this.q);
      duck.position.y = 0.11;
      this.group.add(duck);
      this.ducks.push({ g: duck, r: 4 + i * 2.2, a: i * 1.7, s: 0.12 + i * 0.03 });
    }
  }
  // Brunnen vor dem Bundestag (seit 2.8): rundes Natursteinbecken mit Sockelstufe, Fußprofil und
  // überstehendem, gerundetem Beckenrand; in der Mitte ein gedrechselter Schaft mit flacher Schale.
  // Aus der Spitze steigt ein Strahl und fällt als Schirm aus zehn Bögen in die Schale; über den
  // Schalenrand läuft ein Wasservorhang in das Becken. Stein unter Wasser und im Spritzbereich ist nass
  // und dunkler. Brunnenwasser: Lichtnetz am Grund, Wellenringe, Schaum, nachts Unterwasserlicht.
  buildFountains() {
    const W0 = 0.62, BOWL = 1.83, lite = this.q.name === "niedrig";
    const seg = lite ? 28 : 56;
    const V = (pts) => pts.map(([r, y]) => new Vector2(r, y));
    // Stein nass färben: unter der Wasserlinie dunkel und leicht grünlich, im Spritzbereich etwas dunkler
    const wetColors = (geo, fn) => {
      const p = geo.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const k = fn(Math.hypot(p.getX(i), p.getZ(i)), p.getY(i));
        c[i * 3] = k[0];
        c[i * 3 + 1] = k[1];
        c[i * 3 + 2] = k[2];
      }
      geo.setAttribute("color", new Float32BufferAttribute(c, 3));
      return geo;
    };
    const dry = [1, 1, 1], damp = [0.78, 0.78, 0.76], under = [0.42, 0.5, 0.46];
    const basinGeo = wetColors(
      new LatheGeometry(V([[2.86, 0], [2.86, 0.13], [2.84, 0.15], [2.6, 0.15], [2.6, 0.2], [2.64, 0.23], [2.64, 0.29], [2.56, 0.33], [2.52, 0.36],
        [2.5, 0.56], [2.6, 0.58], [2.67, 0.61], [2.69, 0.66], [2.67, 0.72], [2.6, 0.76], [2.3, 0.78], [2.17, 0.765], [2.13, 0.73],
        [2.12, 0.66], [2.1, 0.24], [2.06, 0.2], [1.5, 0.19], [0.5, 0.19], [0, 0.19]]), seg),
      (r, y) => (r < 2.14 && y < W0 + 0.01 ? under : r < 2.2 && y < W0 + 0.1 ? damp : dry),
    );
    const pedGeo = wetColors(
      mergeGeometries([
        new LatheGeometry(V([[0.62, 0.19], [0.62, 0.3], [0.56, 0.34], [0.46, 0.37], [0.4, 0.42], [0.31, 0.5], [0.25, 0.68], [0.24, 0.8], [0.27, 0.94],
          [0.35, 1.04], [0.37, 1.1], [0.33, 1.17], [0.24, 1.24], [0.19, 1.32], [0.2, 1.38], [0.28, 1.43], [0.55, 1.5], [0.86, 1.58], [1.1, 1.67],
          [1.22, 1.74], [1.27, 1.79], [1.27, 1.86], [1.23, 1.89], [1.18, 1.88], [1.12, 1.8], [0.8, 1.74], [0.35, 1.71], [0, 1.71]]), seg),
        // Aufsatz in der Schalenmitte mit Düse
        new LatheGeometry(V([[0.2, 1.7], [0.2, 1.8], [0.15, 1.86], [0.12, 1.98], [0.16, 2.08], [0.17, 2.14], [0.12, 2.22], [0.07, 2.3], [0.045, 2.36], [0.045, 2.4], [0, 2.4]]), lite ? 14 : 24),
      ]),
      (r, y) => (y < W0 ? under : y < BOWL + 0.01 && r < 1.2 && y > 1.69 ? under : r > 1.0 && y > 1.55 ? damp : y < 1.5 ? damp : dry),
    );
    const stoneA = this.pmat("concrete", 10, 2.2, { color: "#ddd4c2" });
    const stoneB = this.pmat("concrete", 4, 2.5, { color: "#e2d9c8" });
    stoneA.vertexColors = stoneB.vertexColors = true;
    // fließendes Wasser: Strähnen mit Lücken und Tropfen (Vorhang, Strahl) und Tropfenketten (Bögen)
    const stripes = (w, h, draw) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#000";
      g.fillRect(0, 0, w, h);
      draw(g, rng(91));
      const t = new CanvasTexture(c);
      t.wrapS = t.wrapT = RepeatWrapping;
      return t;
    };
    // dünner Wasserfilm als Grund, darauf feine Strähnen, die nach unten in Tropfen zerreißen
    const strands = stripes(256, 256, (g, R) => {
      g.fillStyle = "rgba(255,255,255,0.2)";
      g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 2 + R() * 3) {
        const w = 0.8 + R() * 1.6;
        for (let y = -40; y < 256; ) {
          const len = 30 + R() * 110, a = 0.25 + R() * 0.5;
          g.fillStyle = `rgba(255,255,255,${a})`;
          g.fillRect(x, y, w, len);
          if (y + len > 256) g.fillRect(x, y - 256, w, len);
          y += len + 2 + R() * 14;
        }
      }
    });
    strands.repeat.set(12, 1.4);
    const drops = stripes(256, 32, (g, R) => {
      for (let x = 0; x < 256; ) {
        const len = 8 + R() * 26;
        g.fillStyle = `rgba(255,255,255,${0.5 + R() * 0.5})`;
        g.fillRect(x, 0, len, 32);
        x += len + 3 + R() * 10;
      }
    });
    drops.repeat.set(2, 1);
    const wet = (map, o) => surface("#eaf5fb", { alphaMap: map, transparent: true, opacity: o, roughness: 0.06, metalness: 0, envMapIntensity: 1.6, side: DoubleSide, depthWrite: false, emissive: "#fff0d2", emissiveIntensity: 0 });
    const curtainMat = wet(strands, 0.78), arcMat = wet(drops, 0.9);
    // Vorhang: vom Schalenrand erst leicht nach außen, dann fast senkrecht bis ins Becken
    const curtainGeo = new LatheGeometry(V([[1.285, 1.87], [1.31, 1.84], [1.35, 1.74], [1.38, 1.56], [1.4, 1.3], [1.415, 1.0], [1.42, W0 + 0.01]]), seg);
    // Strahl aus der Düse und zehn Bögen (Wurfparabeln) zurück in die Schale
    const TOP = 3.22;
    const jetGeo = new CylinderGeometry(0.032, 0.045, TOP - 2.4, 10, 1, true).translate(0, (TOP + 2.4) / 2, 0);
    const arcs = [];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + 0.2;
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const s = i / 10, r = 0.93 * s;
        pts.push(new Vector3(Math.cos(a) * r, TOP + 0.16 * s - 1.55 * s * s, Math.sin(a) * r));
      }
      arcs.push(new TubeGeometry(new CatmullRomCurve3(pts), lite ? 10 : 18, 0.016, 5, false));
    }
    const arcGeo = mergeGeometries(arcs);
    this.fountainFx = { maps: [strands, drops], mats: [curtainMat, arcMat], waters: [] };
    for (const x of [-12, 12]) {
      const z = -44;
      const grp = new Group();
      grp.position.set(x, 0, z);
      const basin = new Mesh(basinGeo, stoneA);
      basin.castShadow = basin.receiveShadow = this.q.shadows;
      const ped = new Mesh(pedGeo, stoneB);
      ped.castShadow = ped.receiveShadow = this.q.shadows;
      const waterA = makeFountainWater(1.42, 2.12, lite ? 0 : 1), waterB = makeFountainWater(0.93, 1.2, lite ? 0 : 1);
      this.fountainFx.waters.push(waterA, waterB);
      const pool = new Mesh(new CircleGeometry(2.12, seg), waterA);
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = W0;
      pool.receiveShadow = this.q.shadows;
      const bowl = new Mesh(new CircleGeometry(1.2, seg), waterB);
      bowl.rotation.x = -Math.PI / 2;
      bowl.position.y = BOWL;
      bowl.receiveShadow = this.q.shadows;
      const curtain = new Mesh(curtainGeo, curtainMat);
      const jet = new Mesh(jetGeo, curtainMat);
      const arc = new Mesh(arcGeo, arcMat);
      curtain.renderOrder = jet.renderOrder = arc.renderOrder = 3;
      grp.add(basin, ped, pool, bowl, curtain, jet, arc);
      this.group.add(grp);
      this.colliders.push({ id: "brunnen", h: 2, minX: x - 2.9, maxX: x + 2.9, minZ: z - 2.9, maxZ: z + 2.9 });
    }
  }
  blocked(x, z, pad = 3) {
    return (
      this.colliders.some((c) => x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) ||
      L.ROADS_Z.some((rz) => Math.abs(z - rz) < L.ROAD_W / 2 + 3) ||
      L.ROADS_X.some((r) => Math.abs(x - r.x) < L.ROAD_W / 2 + 3 && z > r.from - 3 && z < r.to + 3) ||
      Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 3 ||
      (z < -40 && z > -50 && Math.abs(x) < 20) ||
      (Math.abs(x - L.PARKING.x) < L.PARKING.w / 2 + pad && Math.abs(z - L.PARKING.z) < L.PARKING.d / 2 + pad) ||
      L.PLAZAS.some((q) => Math.abs(x - q.x) < q.w / 2 + 1 && Math.abs(z - q.z) < q.d / 2 + 1) ||
      this.courtyardAt(x, z) >= CY.LOT ||
      inStation(x, z, 1)
    );
  }
  // Zellart der Höfe (courtyards.js): Pflaster, Hof-Parkplatz, Hecke … (O(1) über das Raster)
  courtyardAt(x, z) {
    return this.courtyards ? this.courtyards.plan.at(x, z) : CY.LAWN;
  }
  // Hof-Parkplätze (courtyards.js): dort keine Bäume, Bänke oder Gras
  onLot(x, z, pad = 0.5) {
    return (this.lots || []).some((l) => x > l.x0 - pad && x < l.x1 + pad && z > l.z0 - pad && z < l.z1 + pad);
  }
  buildTrees() {
    const R = rng(4711);
    const pts = [];
    for (let i = 0; i < 2400 && pts.length < this.q.trees; i++) {
      const park = i % 3 !== 0;
      const x = (R() * 2 - 1) * (L.HALF - 3);
      const z = park ? 46 + R() * 32 : (R() * 2 - 1) * (L.HALF - 3);
      if (!this.blocked(x, z) && !pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4)) pts.push([x, z, 0.8 + R() * 0.6, R()]);
    }
    // mehrteilige Laub- und Nadelbäume (Stamm, Äste, Blattballen), instanziert
    buildForest(this.group, pts, this.q);
    this.treePts = pts;
  }
  // Kamera direkt hinter einer Laterne: Der Mast lief als breiter schwarzer Balken durchs Bild
  // (gemessen: 2,6 m vor der Linse, Kamera auf Höhe des Leuchtenkopfs). Wie in Third-Person-Spielen
  // üblich wird eine Laterne ausgeblendet, solange sie im Blickfeld näher als 3 m an der Kamera steht
  // oder genau auf der Sichtlinie zur Figur; sie erscheint erst ab 3,4 m wieder (kein Flackern).
  hideLampsNear(cam, target) {
    if (!this.lampPoleMesh) return;
    const hide = new Set();
    const vx = target.x - cam.x, vz = target.z - cam.z, len2 = vx * vx + vz * vz || 1, len = Math.sqrt(len2);
    for (let i = 0; i < this.lampPts.length && hide.size < 3; i++) {
      const [x, z] = this.lampPts[i], hd = this.lampHeads[i];
      if (Math.abs(x - cam.x) > 8 || Math.abs(z - cam.z) > 8) continue;
      // nie weiter als bis kurz vor die Figur (beim Hineinzoomen bleibt die Laterne neben ihr stehen)
      const lim = Math.min(this.lampHidden.has(i) ? 3.4 : 3.0, len - 2.2);
      const d = Math.min(Math.hypot(x - cam.x, z - cam.z), Math.hypot(hd[0] - cam.x, hd[1] - cam.z));
      // vor der Kamera: Mast oder Leuchtenkopf liegt in Blickrichtung (nicht hinter der Linse)
      const ahead = Math.max((x - cam.x) * vx + (z - cam.z) * vz, (hd[0] - cam.x) * vx + (hd[1] - cam.z) * vz) / len > -0.3;
      // Abstand des Masts zur Sichtlinie Kamera → Figur (nur zwischen beiden, nicht hinter der Figur)
      const t = ((x - cam.x) * vx + (z - cam.z) * vz) / len2;
      const onLine = t > 0 && t < 0.85 && Math.hypot(cam.x + vx * t - x, cam.z + vz * t - z) < 0.45 && cam.y < 5.2;
      if ((d < lim && ahead) || onLine) hide.add(i);
    }
    if (hide.size === this.lampHidden.size && [...hide].every((i) => this.lampHidden.has(i))) return;
    const zero = this._zeroMat || (this._zeroMat = new Matrix4().makeScale(0, 0, 0));
    for (const m of this.lampMeshes) {
      for (const i of this.lampHidden) if (!hide.has(i)) m.setMatrixAt(i, this.lampMats[i]);
      for (const i of hide) m.setMatrixAt(i, zero);
      m.instanceMatrix.needsUpdate = true;
    }
    this.lampHidden = hide;
  }
  buildLamps() {
    const pts = [];
    const doorNear = (x, z) => L.BUILDINGS.some((b) => {
      const dp = L.door(b);
      return Math.hypot(dp.x - x, dp.z - z) < 4;
    }) || L.PLAZAS.some((q) => Math.abs(x - q.x) < q.w / 2 + 2 && Math.abs(z - q.z) < q.d / 2 + 2);
    const off = L.ROAD_W / 2 + 0.6;
    for (const z of L.ROADS_Z)
      for (let x = -L.HALF + 8; x < L.HALF; x += 16)
        for (const s of [-1, 1]) {
          const lz = z + s * off;
          if (L.ROADS_X.some((r) => Math.abs(x - r.x) < 7 && lz >= r.from && lz <= r.to) || doorNear(x, lz)) continue;
          pts.push([x, lz, s > 0 ? Math.PI : 0, "z"]);
        }
    for (const r of L.ROADS_X)
      for (let z = r.from + 8; z < r.to; z += 16)
        for (const s of [-1, 1]) {
          const lx = r.x + s * off;
          if (L.ROADS_Z.some((rz) => Math.abs(z - rz) < 7) || doorNear(lx, z)) continue;
          pts.push([lx, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, "x"]);
        }
    this.lampPts = pts;
    const n = pts.length;
    // ab „Mittel“: echte gusseiserne Laterne (Poly Haven, CC0). Licht kommt aus der Laterne
    // direkt über dem Mast (3,3 m), nicht aus einem Ausleger über der Straße.
    const LM = this.q.name !== "niedrig" ? MODELS.lamp : null;
    this.lampY = LM ? 3.3 : 4.6;
    const reach = LM ? 0 : 1.0;
    let poles, heads;
    const extra = [];
    if (LM) {
      const mm = LM.mast.material;
      mm.side = FrontSide;
      poles = new InstancedMesh(LM.mast.geometry, nearFade(mm), n);
      // Glas und Glühbirne leuchten nachts (Stärke steuert update() über lampMat)
      this.lampMat = nearFade(lam("#d8d2c2", { roughness: 0.2, emissive: "#ffd98c", emissiveIntensity: 0 }));
      heads = new InstancedMesh(LM.glas.geometry, this.lampMat, n);
      extra.push(new InstancedMesh(LM.birne.geometry, this.lampMat, n));
    } else {
      // moderne LED-Mastleuchte: Mastfuß, konischer Mast, gebogener Ausleger, flache Leuchte
      // (ein Modell, Ausleger zeigt in +z; je Laterne zur Straße gedreht)
      const seg = this.q.name === "niedrig" ? 7 : 12;
      const parts = [];
      const foot = new CylinderGeometry(0.15, 0.18, 0.5, seg);
      foot.translate(0, 0.25, 0);
      const shaft = new CylinderGeometry(0.06, 0.1, 4.45, seg);
      shaft.translate(0, 2.25, 0);
      parts.push(foot, shaft);
      if (this.q.name !== "niedrig") {
        const curve = new QuadraticBezierCurve3(new Vector3(0, 4.3, 0), new Vector3(0, 4.78, 0.02), new Vector3(0, 4.72, 0.78));
        parts.push(new TubeGeometry(curve, 10, 0.045, 8));
      } else {
        const arm = new BoxGeometry(0.08, 0.08, 0.8);
        arm.translate(0, 4.6, 0.4);
        parts.push(arm);
      }
      const housing = new CapsuleGeometry(0.17, 0.36, 4, 12);
      housing.rotateX(Math.PI / 2);
      housing.scale(1, 0.32, 1);
      housing.rotateX(-0.06);
      housing.translate(0, 4.7, 1.0);
      parts.push(housing);
      const postGeo = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
      // Mast und Leuchtfläche lösen sich nahe der Kamera weich auf (nearFade), statt das Bild zu verdecken
      poles = new InstancedMesh(postGeo, nearFade(metal("#3a3f47", { roughness: 0.55, metalness: 0.6 })), n);
      this.lampMat = nearFade(lam("#f6edd2", { emissive: "#ffd98c", emissiveIntensity: 0 }));
      // nur die Lichtfläche unter dem Gehäuse leuchtet
      const panel = new PlaneGeometry(0.26, 0.54);
      panel.rotateX(Math.PI / 2);
      panel.rotateX(-0.06);
      panel.translate(0, 4.643, 1.0);
      heads = new InstancedMesh(panel, this.lampMat, n);
    }
    // weicher Lichtkreis (Lichtabfall einer Punktlichtquelle, entlang der Straße gestreckt).
    // Auf Hoch/Mittel ersetzen echte Spotlichter den Kreis bei den nahen Laternen
    // (CityWorld blendet je Laterne über die Instanzfarbe aus); fern bleibt der Kreis.
    this.poolMat = new MeshBasicMaterial({ color: "#ffcf73", map: lampPoolTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, fog: false });
    const pools = new InstancedMesh(new CircleGeometry(4.2, 24), this.poolMat, n);
    this.lampPools = pools;
    // Leuchtenkopf (Lichtaustritt) und Fußpunkt je Laterne – für die echten Laternenlichter
    this.lampHeads = [];
    this.lampMats = [];
    this.lampPoleMesh = poles;
    this.lampHeadMesh = heads;
    // alle Teile einer Laterne (zum Ausblenden vor der Kamera)
    this.lampMeshes = [poles, heads, ...extra];
    this.lampHidden = new Set();
    const o = new Object3D();
    pts.forEach(([x, z, rot, axis], i) => {
      // Ausleger zeigt zur Straße
      const dx = axis === "x" ? (rot < 0 ? -1 : 1) : 0;
      const dz = axis === "z" ? (rot === 0 ? 1 : -1) : 0;
      o.scale.set(1, 1, 1);
      o.rotation.set(0, Math.atan2(dx, dz), 0);
      o.position.set(x, 0, z);
      o.updateMatrix();
      for (const m of this.lampMeshes) m.setMatrixAt(i, o.matrix);
      this.lampMats.push(o.matrix.clone());
      o.rotation.set(-Math.PI / 2, 0, 0);
      o.position.set(x + dx * 1.4 * reach, 0.135, z + dz * 1.4 * reach);
      // LED-Straßenleuchten werfen breit entlang der Fahrbahn, schmal quer dazu
      // (die Laterne leuchtet rundum: runder, kleinerer Kreis)
      if (LM) o.scale.set(0.82, 0.82, 1);
      else o.scale.set(axis === "z" ? 1.3 : 0.8, axis === "z" ? 0.8 : 1.3, 1);
      o.updateMatrix();
      pools.setMatrixAt(i, o.matrix);
      pools.setColorAt(i, cWhite);
      // Lichtaustritt [x, z] und Richtung, in die das Licht fällt (Laterne: senkrecht nach unten)
      this.lampHeads.push([x + dx * reach, z + dz * reach, dx * reach, dz * reach]);
    });
    poles.castShadow = this.q.shadows;
    this.group.add(...this.lampMeshes, pools);
    // Lichtkegel der Laternen (nur nachts, nicht auf der niedrigsten Grafikstufe)
    if (this.q.name !== "niedrig") {
      const ch = this.lampY - 0.3;
      const cg = new ConeGeometry(LM ? 1.7 : 2.2, ch, 18, 1, true);
      cg.translate(0, -ch / 2, 0); // Spitze am Lampenkopf
      this.coneMat = new MeshBasicMaterial({ color: "#ffc56b", map: beamTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
      this.cones = new InstancedMesh(cg, this.coneMat, n);
      pts.forEach(([x, z, rot, axis], i) => {
        const dx = axis === "x" ? (rot < 0 ? -1 : 1) : 0;
        const dz = axis === "z" ? (rot === 0 ? 1 : -1) : 0;
        o.rotation.set(0, 0, 0);
        o.position.set(x + dx * reach, this.lampY + 0.02, z + dz * reach);
        o.updateMatrix();
        this.cones.setMatrixAt(i, o.matrix);
      });
      this.cones.visible = false;
      this.cones.renderOrder = 2;
      this.group.add(this.cones);
    }
  }
  buildBenches() {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([L.LAKE.x + Math.cos(a) * (L.LAKE.r + 3.2), L.LAKE.z + Math.sin(a) * (L.LAKE.r + 3.2), -a + Math.PI / 2]);
    }
    for (const x of [-7, 7]) pts.push([x, -47, 0]);
    // ab „Mittel“: echte Parkbank (Poly Haven, CC0): Holzlatten, Gussgestell, Armlehnen
    const BM = this.q.name !== "niedrig" ? MODELS.bench : null;
    if (BM) {
      const o = new Object3D();
      for (const part of Object.values(BM)) {
        const m = new InstancedMesh(part.geometry, part.material, pts.length);
        pts.forEach(([x, z, r], i) => {
          o.rotation.set(0, r, 0);
          o.position.set(x, 0, z);
          o.scale.setScalar(0.9);
          o.updateMatrix();
          m.setMatrixAt(i, o.matrix);
        });
        m.castShadow = this.q.shadows;
        m.receiveShadow = this.q.shadows;
        this.group.add(m);
      }
      return;
    }
    // Parkbank: Holzlatten (Sitz und geneigte Lehne), gusseiserne Seitenwangen mit Armlehne
    const part = (w, h, d, x, y, z, rx = 0) => {
      const g = new BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx);
      g.translate(x, y, z);
      return g.toNonIndexed();
    };
    const wood = [];
    for (let i = 0; i < 4; i++) wood.push(part(1.8, 0.035, 0.1, 0, 0.45, -0.17 + i * 0.115));
    for (let i = 0; i < 3; i++) wood.push(part(1.8, 0.085, 0.03, 0, 0.6 + i * 0.12, -0.27 - i * 0.025, -0.2));
    const iron = [];
    for (const sx of [-0.8, 0.8]) {
      iron.push(part(0.05, 0.44, 0.05, sx, 0.22, 0.17));
      iron.push(part(0.05, 0.9, 0.05, sx, 0.45, -0.25, -0.12));
      iron.push(part(0.05, 0.05, 0.46, sx, 0.42, -0.04));
      iron.push(part(0.055, 0.04, 0.48, sx, 0.66, -0.02));
      iron.push(part(0.05, 0.22, 0.05, sx, 0.55, 0.18));
    }
    const strip = (g) => {
      for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
      return g;
    };
    const woodGeo = mergeGeometries(wood.map(strip));
    const ironGeo = mergeGeometries(iron.map(strip));
    const seats = new InstancedMesh(woodGeo, this.pmat("wood", 1, 0.2, { color: "#b07a4c" }), pts.length);
    const frames = new InstancedMesh(ironGeo, metal("#2b2f35", { roughness: 0.55, metalness: 0.6 }), pts.length);
    const o = new Object3D();
    pts.forEach(([x, z, r], i) => {
      o.rotation.set(0, r, 0);
      o.position.set(x, 0, z);
      o.updateMatrix();
      seats.setMatrixAt(i, o.matrix);
      frames.setMatrixAt(i, o.matrix);
    });
    for (const m of [seats, frames]) {
      m.castShadow = this.q.shadows;
      m.receiveShadow = this.q.shadows;
      this.group.add(m);
    }
  }
  buildMarkers() {
    for (const b of L.BUILDINGS) {
      const dp = L.door(b);
      const ring = new Mesh(new RingGeometry(0.9, 1.25, 32), new MeshBasicMaterial({ color: "#e7c463", transparent: true, opacity: 0.7, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(dp.x, 0.14, dp.z);
      this.group.add(ring);
      this.markers.push(ring);
    }
  }
  buildPosters() {
    // Plakate an jeder dritten Laterne
    this.posters = [];
    const pts = (this.lampPts || []).filter((_, i) => i % 3 === 1).slice(0, 18);
    // beleuchtetes Material (nachts nur im Laternenschein sichtbar) mit Rahmen und Rückwand
    // Plakattafel am Mast: Rahmen, beidseitig beklebt
    const frameMat = metal("#8a9098", { roughness: 0.45 });
    const frameGeo = new BoxGeometry(0.93, 1.28, 0.05);
    // an der gusseisernen Laterne unter der Querstange (2,75 m), sonst wie bisher
    const py = this.lampY === 4.6 ? 2.4 : 1.95;
    pts.forEach(([x, z, rot, axis], i) => {
      const nx = axis === "x" ? (rot < 0 ? 1 : -1) : 0;
      const nz = axis === "z" ? (rot === 0 ? -1 : 1) : 0;
      const ry = Math.atan2(nx, nz);
      const fr = new Mesh(frameGeo, frameMat);
      fr.position.set(x + nx * 0.14, py, z + nz * 0.14);
      fr.rotation.y = ry;
      fr.castShadow = this.q.shadows;
      this.group.add(fr);
      for (const sd of [1, -1]) {
        const m = new Mesh(new PlaneGeometry(0.85, 1.2), surface("#ffffff", { roughness: 0.55 }));
        m.position.set(x + nx * (0.14 + sd * 0.027), py, z + nz * (0.14 + sd * 0.027));
        m.rotation.y = sd > 0 ? ry : ry + Math.PI;
        this.group.add(m);
        this.posters.push(m);
      }
    });
  }
  setPosters(list) {
    // list: [{title, sub, color}]
    const key = JSON.stringify(list);
    if (key === this.posterKey || !list.length) return;
    this.posterKey = key;
    const texes = list.map((p) => posterTexture(p.title, p.sub, p.color));
    this.posters.forEach((m, i) => {
      const old = m.material.map;
      m.material.map = texes[i % texes.length];
      m.material.needsUpdate = true;
      if (old && !texes.includes(old)) old.dispose();
    });
  }

  // ---------------- Animation ----------------
  // ---------------- Ampeln, Haltestellen, Stadtmöbel ----------------
  buildTrafficLights() {
    const off = L.ROAD_W / 2 + 0.55;
    const heads = [];
    for (const k of L.CROSSINGS) {
      // je Ecke ein Mast; zwei Ecken zeigen die Phase der x-Straße, zwei die der z-Straße
      heads.push({ x: k.x + off, z: k.z + off, axis: "x", rot: Math.PI / 2 });
      heads.push({ x: k.x - off, z: k.z - off, axis: "x", rot: -Math.PI / 2 });
      heads.push({ x: k.x + off, z: k.z - off, axis: "z", rot: Math.PI });
      heads.push({ x: k.x - off, z: k.z + off, axis: "z", rot: 0 });
    }
    const n = heads.length;
    // Seit 2.8 wie echte Ampeln: grauer Stahlmast mit Fußmanschette und Kappe; davor an zwei Schellen
    // der Signalgeber aus drei Kammern mit Schuten (Blendschutz) über den Gläsern und einer schwarzen
    // Kontrasttafel mit weißem Rand. Die Gläser sind auch aus getönt (rot, gelb, grün erkennbar).
    const T = trafficLightGeometry(this.q);
    const poles = new InstancedMesh(T.pole, metal("#5d636b", { roughness: 0.5, metalness: 0.55 }), n);
    // beidseitig: die Schuten sind offene Halbröhren, von unten sieht man ihre Innenseite
    const boxes = new InstancedMesh(T.head, lam("#16181b", { roughness: 0.55, side: DoubleSide }), n);
    const rims = new InstancedMesh(T.rim, lam("#e9e9e4", { roughness: 0.6 }), n);
    this.lightMat = new MeshBasicMaterial({ color: "#ffffff" });
    const lamps = new InstancedMesh(T.lens, this.lightMat, n * 3);
    const o = new Object3D();
    heads.forEach((h, i) => {
      o.rotation.set(0, h.rot, 0);
      o.position.set(h.x, 0, h.z);
      o.updateMatrix();
      poles.setMatrixAt(i, o.matrix);
      boxes.setMatrixAt(i, o.matrix);
      rims.setMatrixAt(i, o.matrix);
      for (let j = 0; j < 3; j++) {
        o.position.set(h.x, T.lampY[j], h.z);
        o.updateMatrix();
        lamps.setMatrixAt(i * 3 + j, o.matrix);
      }
    });
    poles.castShadow = boxes.castShadow = this.q.shadows;
    this.group.add(poles, boxes, rims, lamps);
    // Fußgängerampeln: je Ecke eine für jeden angrenzenden Überweg, schaut zur Ecke gegenüber.
    // Grün, solange der Verkehr in Gehrichtung Grün hat; bei Gelb und Rot steht das rote Männchen.
    // Der gelbe Taster hängt an der Seite, an der man vor dem Überweg wartet.
    const W = L.ROAD_W;
    const peds = [], btns = [];
    for (const k of L.CROSSINGS) {
      const r = L.ROADS_X.find((rr) => rr.x === k.x && k.z >= rr.from && k.z <= rr.to);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const x = k.x + sx * off, z = k.z + sz * off;
          peds.push({ x, z, rot: sz > 0 ? Math.PI : 0, axis: "z" });
          btns.push({ x, z, rot: (sx * Math.PI) / 2 });
          const cont = !r || (sz < 0 ? k.z - W / 2 - 1.3 > r.from : k.z + W / 2 + 1.3 < r.to);
          if (cont) {
            peds.push({ x, z, rot: (-sx * Math.PI) / 2, axis: "x" });
            btns.push({ x, z, rot: sz > 0 ? 0 : Math.PI });
          }
        }
    }
    const P = pedLightGeometry(this.q);
    const pn = peds.length;
    const pedBox = new InstancedMesh(P.head, boxes.material, pn);
    this.pedRed = new InstancedMesh(P.lens, new MeshBasicMaterial({ color: "#ffffff", map: pedSignTexture(false, "#ff3b30") }), pn);
    this.pedGreen = new InstancedMesh(P.lens, new MeshBasicMaterial({ color: "#ffffff", map: pedSignTexture(true, "#2fe07a") }), pn);
    peds.forEach((h, i) => {
      o.rotation.set(0, h.rot, 0);
      o.position.set(h.x, 0, h.z);
      o.updateMatrix();
      pedBox.setMatrixAt(i, o.matrix);
      o.position.set(h.x, P.lampY[0], h.z);
      o.updateMatrix();
      this.pedRed.setMatrixAt(i, o.matrix);
      o.position.set(h.x, P.lampY[1], h.z);
      o.updateMatrix();
      this.pedGreen.setMatrixAt(i, o.matrix);
    });
    const btnBox = new InstancedMesh(P.btn, lam("#f2c200", { roughness: 0.5 }), btns.length);
    const btnFace = new InstancedMesh(P.btnFace, lam("#ffffff", { map: pedButtonTexture(), roughness: 0.5 }), btns.length);
    btns.forEach((b, i) => {
      o.rotation.set(0, b.rot, 0);
      o.position.set(b.x, 0, b.z);
      o.updateMatrix();
      btnBox.setMatrixAt(i, o.matrix);
      btnFace.setMatrixAt(i, o.matrix);
    });
    pedBox.castShadow = btnBox.castShadow = this.q.shadows;
    this.group.add(pedBox, this.pedRed, this.pedGreen, btnBox, btnFace);
    this.pedHeads = peds;
    this.tlHeads = heads;
    this.tlLamps = lamps;
    this.tlKey = "";
    this.tlColors = {
      red: new Color("#ff3b30"), yellow: new Color("#ffc21a"), green: new Color("#2fe07a"),
      // ausgeschaltete Gläser: dunkel, aber in ihrer Farbe getönt
      offRed: new Color("#3b1512"), offYellow: new Color("#3a2c0c"), offGreen: new Color("#0f2e1d"),
      pedOn: new Color("#ffffff"), pedOff: new Color("#2b2b2b"),
    };
    this.updateLights(0);
  }
  updateLights(t) {
    const sx = L.lightState("x", t), sz = L.lightState("z", t);
    const key = sx + sz;
    if (key === this.tlKey) return;
    this.tlKey = key;
    const C = this.tlColors;
    this.tlHeads.forEach((h, i) => {
      const st = h.axis === "x" ? sx : sz;
      this.tlLamps.setColorAt(i * 3, st === "red" ? C.red : C.offRed);
      this.tlLamps.setColorAt(i * 3 + 1, st === "yellow" ? C.yellow : C.offYellow);
      this.tlLamps.setColorAt(i * 3 + 2, st === "green" ? C.green : C.offGreen);
    });
    this.tlLamps.instanceColor.needsUpdate = true;
    this.pedHeads.forEach((p, i) => {
      const go = (p.axis === "x" ? sx : sz) === "green";
      this.pedRed.setColorAt(i, go ? C.pedOff : C.pedOn);
      this.pedGreen.setColorAt(i, go ? C.pedOn : C.pedOff);
    });
    this.pedRed.instanceColor.needsUpdate = true;
    this.pedGreen.instanceColor.needsUpdate = true;
  }
  buildBusStops() {
    for (const b of L.BUS_STOPS) {
      const grp = new Group();
      grp.position.set(b.x, 0.12, b.z);
      const f = b.face || -1; // Wartende schauen zur Straße
      grp.rotation.y = f > 0 ? Math.PI : 0;
      this.busShelter(grp, b);
      // Snack- und Kaffeeautomat neben dem Wartehäuschen (leuchtende Front)
      const vend = new Group();
      vend.position.set(2.55, 0, 0.42);
      const body = new Mesh(new BoxGeometry(0.95, 1.9, 0.72), paint("#b3262a"));
      body.position.y = 0.95;
      body.castShadow = this.q.shadows;
      if (!this.vendTex) {
        // Blick durch die Glasfront: Chipstüten, Riegel, Flaschen und Dosen in fünf Fächern (goods.js)
        this.vendTex = vendingTexture();
        this.vendMat = lam("#ffffff", { map: this.vendTex, emissive: "#ffffff", emissiveMap: this.vendTex, emissiveIntensity: 0.25, roughness: 0.15 });
        this.nightMats.push(this.vendMat);
      }
      const front = new Mesh(new PlaneGeometry(0.62, 1.3), this.vendMat);
      front.position.set(0.1, 1.12, -0.365);
      front.rotation.y = Math.PI;
      // Bedienfeld rechts (in Blickrichtung links): Tastenfeld, Münzschlitz, Display
      const panel = new Mesh(new BoxGeometry(0.2, 0.6, 0.03), lam("#20242a"));
      panel.position.set(-0.35, 1.25, -0.37);
      const disp = new Mesh(new PlaneGeometry(0.14, 0.06), new MeshBasicMaterial({ color: "#7dffb0" }));
      disp.position.set(-0.35, 1.46, -0.388);
      disp.rotation.y = Math.PI;
      const keys = new Mesh(new BoxGeometry(0.14, 0.18, 0.02), metal("#b9c0c8", { roughness: 0.3 }));
      keys.position.set(-0.35, 1.25, -0.39);
      const slot = new Mesh(new BoxGeometry(0.5, 0.16, 0.05), lam("#14171c"));
      slot.position.set(0, 0.3, -0.37);
      vend.add(body, front, panel, disp, keys, slot);
      grp.add(vend);
      const wx = b.x + (f > 0 ? -2.55 : 2.55), wz = b.z + (f > 0 ? -0.42 : 0.42) + 0.12;
      this.colliders.push({ id: "automat", h: 1.9, minX: wx - 0.5, maxX: wx + 0.5, minZ: wz - 0.4, maxZ: wz + 0.4 });
      this.group.add(grp);
    }
    this.buildBakery();
  }
  // Wartehäuschen (seit 2.8): Stahlrahmen aus Vierkantprofilen, Rückwand und eine Seitenwand aus Glas mit
  // Vogelschutz-Punkten, leicht geneigtes Glasdach mit dunkler Blende und dem Haltestellennamen, Werbevitrine
  // im Alurahmen, Metallbank mit Lochblech-Sitz auf zwei Beinen, Fahrplankasten und das H-Schild mit
  // Namensschild. Lokal: Straße auf −z, Rückwand bei z = 0,72. Nachts leuchtet ein Lichtband unter dem Dach.
  busShelter(grp, b) {
    const cast = this.q.shadows;
    if (!this.shelterMats) {
      const glassM = surface("#d6e6ee", { transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.1, depthWrite: false, side: DoubleSide });
      // Punktraster (Vogelschutz) als Streifen auf dem Glas
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 32;
      const g = c.getContext("2d");
      g.fillStyle = "#ffffff";
      for (let x = 4; x < 256; x += 10) for (let y = 4; y < 32; y += 10) {
        g.beginPath();
        g.arc(x + ((y / 10) % 2) * 5, y, 2.6, 0, Math.PI * 2);
        g.fill();
      }
      const dots = new CanvasTexture(c);
      dots.colorSpace = SRGBColorSpace;
      // Lochblech für den Sitz
      const c2 = document.createElement("canvas");
      c2.width = c2.height = 64;
      const g2 = c2.getContext("2d");
      g2.fillStyle = "#8d949c";
      g2.fillRect(0, 0, 64, 64);
      g2.fillStyle = "#2a2e33";
      for (let x = 4; x < 64; x += 8) for (let y = 4; y < 64; y += 8) {
        g2.beginPath();
        g2.arc(x, y, 2.2, 0, Math.PI * 2);
        g2.fill();
      }
      const holes = new CanvasTexture(c2);
      holes.colorSpace = SRGBColorSpace;
      holes.wrapS = holes.wrapT = RepeatWrapping;
      holes.repeat.set(16, 4);
      const light = new MeshBasicMaterial({ color: "#fff3dc", transparent: true, opacity: 0 });
      this.shelterLight = light;
      this.shelterMats = {
        steel: metal("#4b525b", { roughness: 0.45, metalness: 0.7 }),
        alu: metal("#c3c8ce", { roughness: 0.3, metalness: 0.9 }),
        glass: glassM,
        dots: new MeshBasicMaterial({ map: dots, transparent: true, opacity: 0.7, depthWrite: false, side: DoubleSide }),
        seat: metal("#ffffff", { map: holes, roughness: 0.4, metalness: 0.6 }),
        fascia: lam("#2d333b", { roughness: 0.6 }),
        light,
      };
    }
    const M = this.shelterMats;
    // Werbevitrine: tags vom Licht beschienen, nachts hinterleuchtet (statt immer voll leuchtend – überstrahlte nachts)
    if (!this.stopAdMat) {
      const t = posterTexture("Klipp", "Werde Creator!", "#ff3b6b");
      this.stopAdMat = lam("#ffffff", { map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0, roughness: 0.3 });
      this.nightMats.push(this.stopAdMat);
    }
    const add = (geo, mat, x, y, z, shadow = true) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      if (shadow) m.castShadow = cast;
      m.receiveShadow = cast;
      grp.add(m);
      return m;
    };
    const W = 3.4, zb = 0.72, zf = -0.62, H = 2.42;
    // Pfosten: hinten an beiden Enden, dazu einer vorne an der Seitenwand
    for (const x of [-W / 2, W / 2]) add(new BoxGeometry(0.08, H, 0.08), M.steel, x, H / 2, zb);
    add(new BoxGeometry(0.08, H - 0.05, 0.08), M.steel, -W / 2, (H - 0.05) / 2, zf + 0.25);
    // Dach: Kragträger, Randprofile, Glasfläche (vorne etwas tiefer), Blende mit Namen, Lichtband
    const tilt = 0.06;
    for (const x of [-W / 2, W / 2]) {
      const beam = add(new BoxGeometry(0.08, 0.12, zb - zf + 0.1), M.steel, x, H + 0.02, (zb + zf) / 2);
      beam.rotation.x = -tilt;
    }
    const roofG = add(new BoxGeometry(W + 0.1, 0.025, zb - zf + 0.12), M.glass, 0, H + 0.1, (zb + zf) / 2, false);
    roofG.rotation.x = -tilt;
    const backRail = add(new BoxGeometry(W + 0.1, 0.1, 0.08), M.steel, 0, H + 0.1 + ((zb - zf) / 2) * tilt, zb + 0.02);
    backRail.rotation.x = -tilt;
    const fy = H + 0.08 - ((zb - zf) / 2) * tilt;
    add(new BoxGeometry(W + 0.16, 0.22, 0.05), M.fascia, 0, fy, zf - 0.04);
    if (!this.shelterName) this.shelterName = new Map();
    let nameMat = this.shelterName.get(b.name);
    if (!nameMat) {
      nameMat = new MeshBasicMaterial({ map: textTexture(b.name, { w: 1024, h: 64, bg: null, fg: "#f2f4f6", size: 44, font: "Barlow Condensed" }), transparent: true, alphaTest: 0.3 });
      this.shelterName.set(b.name, nameMat);
    }
    const label = add(new PlaneGeometry(3.2, 0.2), nameMat, 0, fy, zf - 0.068, false);
    label.rotation.y = Math.PI;
    const strip = add(new PlaneGeometry(W - 0.4, 0.06), M.light, 0, H - 0.005, (zb + zf) / 2, false);
    strip.rotation.x = Math.PI / 2;
    // Rückwand links aus Glas (rechts sitzt die Vitrine), Seitenwand links; unten und oben Profile
    const gw = W - 1.3, gx = -W / 2 + gw / 2 + 0.04;
    add(new BoxGeometry(gw, H - 0.35, 0.012), M.glass, gx, 0.2 + (H - 0.35) / 2, zb, false);
    const dotsB = add(new PlaneGeometry(gw - 0.06, 0.16), M.dots, gx, 1.45, zb - 0.01, false);
    dotsB.rotation.y = Math.PI;
    const sideD = zb - zf - 0.3;
    add(new BoxGeometry(0.012, H - 0.35, sideD), M.glass, -W / 2, 0.2 + (H - 0.35) / 2, zb - sideD / 2, false);
    const dotsS = add(new PlaneGeometry(sideD - 0.06, 0.16), M.dots, -W / 2 + 0.01, 1.45, zb - sideD / 2, false);
    dotsS.rotation.y = Math.PI / 2;
    for (const y of [0.18, H - 0.13]) {
      add(new BoxGeometry(gw + 0.04, 0.05, 0.06), M.steel, gx, y, zb);
      add(new BoxGeometry(0.06, 0.05, sideD), M.steel, -W / 2, y, zb - sideD / 2);
    }
    // Werbevitrine: Alukasten, beleuchtetes Plakat zur Straße
    const vx = W / 2 - 0.62;
    add(new BoxGeometry(1.22, 1.86, 0.12), M.alu, vx, 0.18 + 0.93 + 0.05, zb);
    const ad = add(new PlaneGeometry(1.1, 1.6), this.stopAdMat, vx, 1.16, zb - 0.062, false);
    ad.rotation.y = Math.PI;
    for (const x of [vx - 0.5, vx + 0.5]) add(new BoxGeometry(0.06, 0.18, 0.06), M.alu, x, 0.09, zb);
    // Bank: Lochblech-Sitz, Rückenlehne am Glas, zwei Beine
    const bx = -0.55;
    add(new BoxGeometry(1.7, 0.035, 0.4), M.seat, bx, 0.47, zb - 0.28);
    add(new BoxGeometry(1.7, 0.03, 0.42), M.steel, bx, 0.445, zb - 0.27);
    for (const x of [bx - 0.7, bx + 0.7]) {
      add(new BoxGeometry(0.05, 0.44, 0.05), M.steel, x, 0.22, zb - 0.38);
      add(new BoxGeometry(0.05, 0.05, 0.36), M.steel, x, 0.42, zb - 0.22);
    }
    // Fahrplankasten am vorderen Pfosten
    if (!this.timetableMat) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 192;
      const g = c.getContext("2d");
      g.fillStyle = "#f7f7f4";
      g.fillRect(0, 0, 128, 192);
      g.fillStyle = "#13873e";
      g.fillRect(0, 0, 128, 22);
      g.fillStyle = "#3b3f45";
      for (let y = 34; y < 184; y += 9) g.fillRect(10, y, 20 + ((y * 7) % 60), 3);
      for (let y = 34; y < 184; y += 9) g.fillRect(86, y, 30, 3);
      const t = new CanvasTexture(c);
      t.colorSpace = SRGBColorSpace;
      this.timetableMat = lam("#ffffff", { map: t, roughness: 0.35 });
    }
    add(new BoxGeometry(0.4, 0.58, 0.04), M.alu, -W / 2 - 0.0, 1.45, zf + 0.25 - 0.06);
    const tt = add(new PlaneGeometry(0.34, 0.5), this.timetableMat, -W / 2, 1.45, zf + 0.25 - 0.082, false);
    tt.rotation.y = Math.PI;
    // Haltestellenschild: gelbe Scheibe mit grünem H und grünem Rand, darunter das Namensschild
    add(new CylinderGeometry(0.04, 0.045, 2.95, 10), M.alu, -2.1, 1.475, -0.2);
    if (!this.hSignMat) this.hSignMat = new MeshBasicMaterial({ map: haltestelleTexture() });
    const rim = add(new CylinderGeometry(0.335, 0.335, 0.02, 32, 1, true), M.alu, -2.1, 2.7, -0.2, false);
    rim.rotation.x = Math.PI / 2;
    add(new BoxGeometry(0.62, 0.18, 0.02), M.alu, -2.1, 2.27, -0.2, false);
    for (const s of [-1, 1]) {
      // beide Seiten lesbar (nicht gespiegelt): je eine Scheibe und ein Namensschild pro Seite
      const disc = add(new CircleGeometry(0.33, 32), this.hSignMat, -2.1, 2.7, -0.2 + s * 0.011, false);
      disc.rotation.y = s > 0 ? 0 : Math.PI;
      const np = add(new PlaneGeometry(0.58, 0.14), this.signNameMat(b.name), -2.1, 2.27, -0.2 + s * 0.011, false);
      np.rotation.y = s > 0 ? 0 : Math.PI;
    }
  }
  signNameMat(name) {
    if (!this.signNames) this.signNames = new Map();
    if (!this.signNames.has(name)) this.signNames.set(name, new MeshBasicMaterial({ map: textTexture(name, { w: 512, h: 128, bg: "#f2f2ee", fg: "#13873e", size: 64, radius: 6, font: "Barlow Condensed" }) }));
    return this.signNames.get(name);
  }
  // Bäckerei-Stand „Kesselkorn“ auf dem Marktplatz (Theke Richtung Platz)
  buildBakery() {
    const B = L.byId.baeckerei;
    if (!B) return;
    const grp = new Group();
    grp.position.set(B.x + 2.8, 0, B.z);
    grp.rotation.y = -Math.PI / 2; // Front zeigt nach -x
    const counter = new Mesh(new BoxGeometry(3.4, 1.05, 1.1), surface("#b98a5a", { roughness: 0.7 }));
    counter.position.set(0, 0.53, 0);
    counter.castShadow = counter.receiveShadow = this.q.shadows;
    const top = new Mesh(new BoxGeometry(3.5, 0.06, 1.2), surface("#efe6d6", { roughness: 0.5 }));
    top.position.set(0, 1.08, 0);
    const glassBox = new Mesh(new BoxGeometry(2.6, 0.42, 0.7), glass("#cfe6f2", { opacity: 0.35 }));
    glassBox.position.set(0, 1.32, 0.05);
    grp.add(counter, top, glassBox);
    // Brote und Brezeln in der Auslage
    const bread = lam("#b5763a");
    for (let i = 0; i < 6; i++) {
      const loaf = new Mesh(new SphereGeometry(0.13, 10, 8), bread);
      loaf.scale.set(1.5, 0.75, 1);
      loaf.position.set(-1.0 + i * 0.4, 1.2, 0.05);
      grp.add(loaf);
    }
    for (const x of [-1.65, 1.65]) {
      const post = new Mesh(new CylinderGeometry(0.05, 0.05, 2.6, 8), metal("#6d7480"));
      post.position.set(x, 1.3, 0.55);
      grp.add(post);
    }
    // gestreifte Markise
    for (let i = 0; i < 8; i++) {
      const st = new Mesh(new BoxGeometry(0.44, 0.04, 1.6), lam(i % 2 ? "#f3efe6" : "#c0392b"));
      st.position.set(-1.54 + i * 0.44, 2.62, -0.05);
      st.rotation.x = 0.18;
      st.castShadow = this.q.shadows;
      grp.add(st);
    }
    const sign = new Mesh(new PlaneGeometry(2.6, 0.5), new MeshBasicMaterial({ map: textTexture("BÄCKEREI KESSELKORN", { w: 512, h: 96, bg: "#5a3a1e", fg: "#ffe2a8", size: 44 }) }));
    sign.position.set(0, 2.95, -0.86);
    sign.rotation.y = Math.PI;
    grp.add(sign);
    this.group.add(grp);
    this.colliders.push({ id: "baeckerei", h: 1.2, minX: B.x + 2.1, maxX: B.x + 3.5, minZ: B.z - 1.8, maxZ: B.z + 1.8 });
  }
  buildBins() {
    const pts = [];
    const off = L.ROAD_W / 2 + 0.42;
    const free = (x, z) => !L.CROSSINGS.some((k) => Math.abs(k.x - x) < 7 && Math.abs(k.z - z) < 7) && !L.BUILDINGS.some((b) => {
      const d = L.door(b);
      return Math.hypot(d.x - x, d.z - z) < 3.5;
    }) && !L.BUS_STOPS.some((b) => Math.hypot(b.x - x, b.z - z) < 4);
    const side = [];
    for (const z of L.ROADS_Z) for (let x = -L.HALF + 12; x < L.HALF; x += 22) for (const s of [-1, 1]) if (free(x, z + s * off)) {
      pts.push([x, z + s * off]);
      side.push(s);
    }
    this.binPts = pts;
    // echter Abfallbehälter am Pfosten (streetbin.js), Einwurf zur Straße, Pfosten zum Haus hin
    const bins = new InstancedMesh(streetBinGeometry(), surface("#ffffff", { vertexColors: true, roughness: 0.62, metalness: 0.15 }), pts.length);
    const o = new Object3D();
    pts.forEach(([x, z], i) => {
      o.position.set(x, 0.12, z);
      o.rotation.y = side[i] > 0 ? Math.PI : 0;
      o.updateMatrix();
      bins.setMatrixAt(i, o.matrix);
    });
    bins.castShadow = this.q.shadows;
    bins.receiveShadow = this.q.shadows;
    this.group.add(bins);
  }
  buildParking() {
    const P = L.PARKING;
    const lot = new Mesh(new PlaneGeometry(P.w, P.d), this.pmat("asphalt", P.w / 6, P.d / 6));
    lot.rotation.x = -Math.PI / 2;
    lot.position.set(P.x, 0.05, P.z);
    this.add(lot, { receive: true });
    const lines = [];
    for (let i = 0; i <= 6; i++) lines.push(P.x - P.w / 2 + 1.2 + i * 2.25);
    const lm = new InstancedMesh(new PlaneGeometry(0.12, 4.6), lam("#ecebe4"), lines.length);
    const o = new Object3D();
    lines.forEach((x, i) => {
      o.position.set(x, 0.06, P.z - P.d / 2 + 2.6);
      o.rotation.set(-Math.PI / 2, 0, 0);
      o.updateMatrix();
      lm.setMatrixAt(i, o.matrix);
    });
    this.group.add(lm);
    const sign = new Mesh(new PlaneGeometry(1.2, 1.2), new MeshBasicMaterial({ map: textTexture("P", { w: 128, h: 128, bg: "#1f5fbf", fg: "#ffffff", size: 100, radius: 14 }) }));
    sign.position.set(P.x - P.w / 2 - 0.4, 2.4, P.z + P.d / 2);
    const sp = new Mesh(new CylinderGeometry(0.05, 0.05, 2.4, 6), lam("#9aa0a6"));
    sp.position.set(P.x - P.w / 2 - 0.4, 1.2, P.z + P.d / 2 - 0.05);
    this.group.add(sign, sp);
    // Stellplätze für parkende Autos (werden vom Verkehr gezeichnet)
    const R = rng(8);
    const colors = ["#c0392b", "#2c3e50", "#ecf0f1", "#7f8c8d", "#1b1b1b", "#2980b9"];
    // Hof-Parkplätze (courtyards.js) haben ihre Autos schon eingetragen
    this.parkedCars = [...(this.parkedCars || []), ...lines.slice(0, -1).filter(() => R() < 0.75).map((x, i) => ({ x: x + 1.12, z: P.z - P.d / 2 + 2.6, rot: 0, color: colors[i % colors.length] }))];
  }
  buildBushes() {
    const R = rng(2024);
    const pts = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + R() * 0.1;
      const x = L.LAKE.x + Math.cos(a) * (L.LAKE.r + 5.6), z = L.LAKE.z + Math.sin(a) * (L.LAKE.r + 5.6);
      // nicht auf Gehweg oder Fahrbahn der Parkallee
      if (L.ROADS_Z.some((rz) => Math.abs(z - rz) < L.ROAD_W / 2 + 3.2)) continue;
      pts.push([x, z, 0.7 + R() * 0.5]);
    }
    for (const b of ["bundestag", "praesidialamt", "ministerien", "rathaus"]) {
      const B = L.byId[b];
      for (const s of [-1, 1]) pts.push([B.x + s * (B.w / 2 - 1), B.z + B.face * (B.d / 2 + 0.9), 0.75]);
    }
    buildBushField(this.group, pts, this.q);
  }
  // Holzsteg am Nordostufer (Angeln)
  buildJetty() {
    const a = -Math.PI / 6;
    const g = new Group();
    const wood = this.pmat("wood", 1, 3, { color: "#9b7a55" });
    const deck = new Mesh(new BoxGeometry(1.6, 0.1, 4.6), wood);
    deck.position.set(0, 0.32, 0);
    deck.castShadow = deck.receiveShadow = this.q.shadows;
    g.add(deck);
    const postGeo = new CylinderGeometry(0.07, 0.08, 0.9, 8);
    const postMat = surface("#5e4630", { roughness: 0.95 });
    for (const sx of [-0.72, 0.72]) for (const sz of [-2.1, -0.7, 0.7, 2.1]) {
      const p = new Mesh(postGeo, postMat);
      p.position.set(sx, 0.05, sz);
      p.castShadow = this.q.shadows;
      g.add(p);
    }
    for (const sx of [-0.74, 0.74]) {
      const rail = new Mesh(new BoxGeometry(0.06, 0.06, 4.4), postMat);
      rail.position.set(sx, 0.95, -0.1);
      g.add(rail);
      for (const sz of [-2.1, 0, 2.0]) {
        const p = new Mesh(new BoxGeometry(0.06, 0.62, 0.06), postMat);
        p.position.set(sx, 0.66, sz);
        g.add(p);
      }
    }
    const r = L.LAKE.r - 1.1;
    g.position.set(L.LAKE.x + Math.cos(a) * r, 0, L.LAKE.z + Math.sin(a) * r);
    g.rotation.y = Math.PI / 2 - a;
    this.group.add(g);
  }

  // Nässe 0–1 (Regen): Beläge dunkler, glatter und mit mehr Spiegelung
  applyWet(dt) {
    const target = this.wetTarget || 0;
    const w0 = this.wet || 0;
    const w = w0 + (target - w0) * Math.min(1, dt * 0.25);
    this.wet = Math.abs(target - w) < 0.002 ? target : w;
    if (this.wetU) this.wetU.value = this.q.name === "niedrig" ? 0 : this.wet;
    if (Math.abs(this.wet - (this.wetApplied ?? -1)) < 0.01) return;
    this.wetApplied = this.wet;
    for (const { m, base } of this.wetMats || []) {
      m.color.copy(base).multiplyScalar(1 - this.wet * 0.38);
      if ("roughness" in m) {
        m.roughness = 1 - this.wet * 0.62;
        m.envMapIntensity = 1 + this.wet * 1.4;
      }
    }
  }
  update(dt, t, night, sky) {
    this.frameNo = (this.frameNo || 0) + 1; // für die Seespiegelung (einmal je Bild)
    this.applyWet(dt);
    // Stadtrand nachts dunkler: dort fällt kein Laternenlicht, nur etwas Mond (sonst leuchteten
    // Vorstadt und Hügel wie am Tag, weil sie außerhalb der Schattenkarte liegen)
    if (this.outskirts?.dim) this.outskirts.dim(night);
    if (this.groundNight) this.groundNight.value = night;
    if (this.tlLamps) this.updateLights(t);
    wind.value = t;
    if (this.waterMat) this.waterPBR ? updateWaterPBR(this.waterMat, { t, ducks: this.ducks, night }) : updateWater(this.waterMat, { t, sky, night, ducks: this.ducks });
    if (this.coneMat) {
      this.cones.visible = night > 0.12 && !this.blackout;
      // auf „Hoch“ übernimmt der Bloom den Lichtschein, die Kegel bleiben aus
      this.cones.visible = this.cones.visible && !this.q.post;
      this.coneMat.opacity = night * 0.07;
    }
    // Stromausfall: Fenster und Laternen bleiben dunkel
    const lit = this.blackout ? 0 : night;
    // mit Bloom (Hoch) dezenter, sonst etwas kräftiger
    for (const m of this.nightMats) m.emissiveIntensity = lit * (this.q.post ? 0.62 : this.q.tex >= 256 ? 1.1 : 1.0);
    if (this.station) {
      this.station.setNight(lit);
      this.station.update(dt);
    }
    this.lampMat.emissiveIntensity = lit * (this.q.post ? 2.4 : 1.6);
    this.windows.setNight(lit);
    this.home?.grp.userData.batch?.setNight(lit);
    // Rückwände der Läden: tagsüber gedämpft (drinnen ist es dunkler als in der Sonne), nachts hell
    for (const m of this.shopLights) m.material.color.setScalar(m.userData.shopWall ? 0.5 + lit * (this.q.post ? 0.64 : 0.62) : 0.82 + lit * (this.q.post ? 0.32 : 0.3));
    if (this.shopPoolMat) this.shopPoolMat.opacity = lit * 0.38;
    shopGlow.value = lit * 0.75;
    for (const m of this.neonMats) {
      m.color.setScalar(0.55 + lit * (this.q.post ? 1.9 : 0.6));
      m.opacity = 0.5 + lit * 0.5;
    }
    // mit echten Laternenlichtern (Hoch/Mittel) sind nur noch die fernen Kreise sichtbar – dezenter
    this.poolMat.opacity = (this.blackout ? 0 : night) * (this.q.name === "niedrig" ? 0.36 : 0.24);
    // Spiegelungen der Laternen auf nasser Fahrbahn: die nächsten an der Straße, auf der die Kamera steht
    // (Laternen in Nachbarstraßen lägen hinter Häusern und spiegelten sich nicht)
    if (this.lampGlintK) {
      this.lampGlintK.value = this.blackout ? 0 : night;
      if (this.camPos && this.lampHeads && this.frameNo % 4 === 0) {
        const c = this.camPos, near = [];
        if ((this.wet || 0) > 0.01 && night > 0.05)
          for (const h of this.lampHeads) {
            const dx = h[0] - c.x, dz = h[1] - c.z, d2 = dx * dx + dz * dz;
            if ((Math.abs(dx) < 11 || Math.abs(dz) < 11) && d2 < 2500) near.push([d2, h]);
          }
        near.sort((a, b) => a[0] - b[0]);
        this.lampGlintP.value.forEach((v, i) => (near[i] ? v.set(near[i][1][0], this.lampY - 0.2, near[i][1][1]) : v.set(0, -100, 0)));
      }
    }
    if (this.washMat) this.washMat.opacity = (this.blackout ? 0 : Math.max(0, night - 0.15)) * 0.62;
    if (this.shelterLight) this.shelterLight.opacity = this.blackout ? 0 : Math.min(1, Math.max(0, night - 0.1) * 1.6);
    for (const m of this.markers) m.material.opacity = 0.42 + Math.sin(t * 3) * 0.24;
    for (const f of this.flags) {
      const p = f.geometry.attributes.position;
      const base = f.userData.base;
      // Wellen laufen vom Mast zum freien Ende und werden dorthin größer; eine zweite, schräg laufende
      // Welle wirft Falten, das freie Ende hängt etwas durch
      const x0 = f.geometry.parameters.width / 2;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], k = x + x0;
        p.array[i * 3 + 2] = Math.sin(t * 4 + x * 2.2) * 0.1 * k + Math.sin(t * 2.7 + x * 3.6 + y * 2.1) * 0.035 * k;
        p.array[i * 3 + 1] = y - 0.018 * k * k;
      }
      p.needsUpdate = true;
      f.geometry.computeVertexNormals();
    }
    for (const d of this.ducks) {
      d.a += dt * d.s;
      d.g.position.set(L.LAKE.x + Math.cos(d.a) * d.r, 0.11 + Math.sin(t * 2 + d.r) * 0.012, L.LAKE.z + Math.sin(d.a) * d.r);
      // Blick in Schwimmrichtung (Tangente der Kreisbahn)
      d.g.rotation.y = -d.a;
      d.g.rotation.z = Math.sin(t * 2.3 + d.r) * 0.04;
    }
    if (this.fountainFx) {
      // Wasser fließt: Vorhang nach unten, Strahl nach oben, Tropfenketten die Bögen entlang
      const F = this.fountainFx, fl = this.blackout ? 0 : night;
      F.maps[0].offset.y = -t * 0.9;
      F.maps[1].offset.x = -t * 1.4;
      for (const m of F.mats) m.emissiveIntensity = fl * 0.55;
      for (const w of F.waters) updateFountainWater(w, t, fl);
    }
    if (this.clockHand) this.clockHand.rotation.z = -t * 0.05;
    if (this.clocks) {
      const hrs = Number.isFinite(this.hours) ? this.hours : 12;
      for (const c of this.clocks) {
        c.hh.rotation.z = -c.f * ((hrs % 12) / 12) * Math.PI * 2;
        c.mm.rotation.z = -c.f * (hrs % 1) * Math.PI * 2;
      }
    }
  }
}
