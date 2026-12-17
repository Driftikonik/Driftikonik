// =====================================================================
//  3D-Stadt · Spielfiguren (Skinned Mesh mit Knochengerüst)
//  Realistisch proportionierte Menschen: weich modellierte Gliedmaßen
//  (Drehkörper mit Muskelform), Gesicht mit Augen (Lederhaut, Iris,
//  Pupille, Lider), Brauen, Nase, Lippen, Ohren; vier Frisuren, Bart;
//  Hände mit fünf Fingern; Schuhe mit Sohle; Kleidung je Rang (Kapuzen-
//  pulli → Warnweste → Hemd → Lanyard → Sakko mit Revers und Krawatte →
//  Amtskette → Präsidentenschärpe), Faltenwurf per Shader.
//  Leistung: eine Figur = ein Zeichenaufruf (alle Teile in einem Mesh,
//  11 Knochen). Auf „Niedrig“ gröbere Geometrie ohne Finger und Lider.
//  Die Animation (gehen, rennen, sitzen, winken, atmen) bewegt die Knochen.
// =====================================================================
import { Shape, ExtrudeGeometry, BufferGeometry, Group, LOD, Mesh, Bone, Skeleton, SkinnedMesh, BoxGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry, PlaneGeometry, TorusGeometry, LatheGeometry, MeshBasicMaterial, Sprite, SpriteMaterial, Matrix4, Euler, Quaternion, Vector3, Vector2, Color, Float32BufferAttribute, Uint16BufferAttribute } from "three";
import { surface, materialTier } from "./materials.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { textTexture, hash, blobTexture } from "./textures.js";
import { bodyScale } from "../life.js";
import { mixHash } from "../util.js";
import { REAL, makeRealHuman, animateReal, disposeReal, setRealHelpers } from "./realpeople.js";

export const SKINS = ["#f3d4bc", "#e6b996", "#c98f63", "#9a6440", "#6b432a"];
export const HAIRS = ["#231a14", "#5a3a22", "#a47a46", "#d8c28a", "#7d7d7d", "#8a2f1c"];
// Grau nur, wenn man es selbst wählt oder die Figur alt genug ist – nicht als Zufallsfarbe für junge Leute
export const GREY_HAIR = "#7d7d7d";
export const NATURAL_HAIRS = HAIRS.filter((c) => c !== GREY_HAIR);
const autoHair = (seed, age) => (age < 45 ? NATURAL_HAIRS[(seed >>> 3) % NATURAL_HAIRS.length] : HAIRS[(seed >>> 3) % HAIRS.length]);
export const TOPS = ["#6c7a89", "#3f6fb3", "#b5443b", "#3e8f5a", "#d29b2c", "#7a4fa3", "#2f2f35", "#e8e2d6"];
const EYES = ["#5a3a1e", "#3b2a1a", "#3f6a8a", "#5d7a4a", "#6b5a3a"];

// Rangkleidung: bottom = Hose, jacket = Oberteil/Sakko, tie = Krawatte
const RANK_WEAR = [
  { jacket: null, bottom: "#3b4452", hood: true },
  { jacket: null, bottom: "#2f3a4a", vest: "#f07c1f" },
  { jacket: "#9fc2e4", bottom: "#34404f", collar: true },
  { jacket: "#e4e9ef", bottom: "#2b3440", collar: true, lanyard: true },
  { jacket: "#4a5b78", bottom: "#2b3440", tie: true, suit: true },
  { jacket: "#2f3b52", bottom: "#232a36", tie: true, chain: true, suit: true },
  { jacket: "#2a2f3a", bottom: "#1f242d", tie: true, suit: true },
  { jacket: "#20252e", bottom: "#181c23", tie: true, pin: true, suit: true },
  { jacket: "#1c2028", bottom: "#15181e", tie: true, pin: true, suit: true },
  { jacket: "#161a21", bottom: "#111419", tie: true, sash: true, suit: true },
];

// Knochen (Index = Reihenfolge im Skelett)
const BONE = { body: 0, chest: 1, head: 2, legL: 3, kneeL: 4, legR: 5, kneeR: 6, armL: 7, elbowL: 8, armR: 9, elbowR: 10 };
// Ruhelage im Modellraum (alle Drehungen 0)
const HIP_Y = 0.93, KNEE_Y = 0.5, CHEST_Y = 1.0, SHOULDER_Y = 1.455, ELBOW_Y = 1.16, NECK_Y = 1.565, LEG_X = 0.098, ARM_X = 0.205;

// ---------------- Material mit Faltenwurf ----------------
const MATS = {};
function mat() {
  const t = materialTier();
  if (MATS[t]) return MATS[t];
  const m = surface("#ffffff", { vertexColors: true, roughness: 0.72 });
  if (t !== "niedrig") {
    // Stoff-Falten: Normalen auf Kleidungsflächen leicht wellen (Ärmel, Hosenbeine, Rumpf)
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float aCloth;\nvarying float vCloth;\nvarying vec3 vObj;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCloth = aCloth;\nvObj = position;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vCloth;\nvarying vec3 vObj;")
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          // Haut leicht glänzend, Stoff matt, Haar seidig
          roughnessFactor = vCloth < -0.5 ? 0.42 : vCloth > 0.01 ? 0.86 : 0.58;`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          if (vCloth < -0.5) {
            vec3 hc = vObj - vec3(0.0, 1.70, 0.0);
            float a2 = atan(hc.z, hc.x);
            diffuseColor.rgb *= 0.92 + 0.08 * sin(a2 * 220.0 + sin(hc.y * 60.0) * 2.5) + 0.04 * sin(a2 * 47.0 + hc.y * 25.0);
          }`
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          if (vCloth < -0.5) {
            // Haar: Strähnen laufen vom Scheitel nach unten (Längengrade um die Kopfmitte)
            vec3 hd = vObj - vec3(0.0, 1.70, 0.0);
            float ang = atan(hd.z, hd.x);
            float st = sin(ang * 220.0 + sin(hd.y * 60.0) * 2.5) * 0.6 + sin(ang * 61.0 - hd.y * 30.0) * 0.4;
            vec3 tang = normalize(vec3(-sin(ang), 0.0, cos(ang)));
            normal = normalize(normal + (viewMatrix * vec4(tang, 0.0)).xyz * st * 0.22);
          } else if (vCloth > 0.01) {
            float f1 = sin(vObj.y * 58.0 + sin(vObj.x * 23.0 + vObj.z * 17.0) * 2.2);
            float f2 = sin(vObj.y * 21.0 - vObj.x * 9.0 + vObj.z * 31.0);
            vec3 pert = vec3(f1 * 0.6 + f2 * 0.4, (f2 - f1) * 0.25, f2 * 0.5 - f1 * 0.3);
            normal = normalize(normal + vCloth * 0.11 * pert);
          }`
        );
    };
    m.customProgramCacheKey = () => "figur-stoff";
  }
  MATS[t] = m;
  return m;
}
let BLOB = null;
const blobMat = () => (BLOB ||= new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.55 }));
const blobGeo = new PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
// Kontaktschatten und Namensschild – auch für die echten Figuren (realpeople.js)
function contactBlob() {
  const blob = new Mesh(blobGeo, blobMat());
  blob.position.y = 0.018;
  blob.renderOrder = 1;
  return blob;
}
// Namensschild (400 × 90 px: auf dem Handy etwa 1:1 – scharfe Buchstaben). Voll deckender
// Grund: auf „Hoch“ wird im linearen HDR-Puffer gemischt – schon 10 % Durchsicht auf hellen
// Innenraumböden (Helligkeit über 1) ließen das dunkle Schild grau und blass wirken.
function nameTag(name, player) {
  const s = new Sprite(new SpriteMaterial({ map: textTexture(name, { w: 400, h: 90, size: 52, bg: player ? "#e7c463" : "#101521", fg: player ? "#171204" : "#ffffff", radius: 38 }), depthTest: true, depthWrite: false, transparent: true, toneMapped: false }));
  if (player) s.scale.set(1.2, 0.27, 1);
  else s.scale.set(1.8, 0.4, 1);
  s.renderOrder = 10;
  return s;
}
setRealHelpers({ tag: nameTag, blob: contactBlob });

// ---------------- Teile vorbereiten ----------------
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3(), _p = new Vector3(), _c = new Color(), _v = new Vector3(), _hi = new Color();
// g: Grundform · color · bone · weight(fn(x,y,z) → [bone2, w2]) · cloth 0–1
function piece(g, color, bone, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], blend = null, cloth = 0, shape = null, tint = null, post = null } = {}) {
  const c = g.clone();
  for (const k of Object.keys(c.attributes)) if (!["position", "normal"].includes(k)) c.deleteAttribute(k);
  if (shape) {
    const a = c.attributes.position;
    for (let i = 0; i < a.count; i++) {
      _v.fromBufferAttribute(a, i);
      shape(_v);
      a.setXYZ(i, _v.x, _v.y, _v.z);
    }
    c.computeVertexNormals();
  }
  const orig = tint ? c.attributes.position.array.slice() : null;
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
  _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
  c.applyMatrix4(_m);
  // post: Teil nach dem Platzieren an eine Fläche anschmiegen (z. B. Krawatte aufs Hemd);
  // bekommt die Position im Körperraum und die ursprüngliche lokale Position
  if (post) {
    const a = c.attributes.position, src = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      _v.fromBufferAttribute(a, i);
      post(_v, src.getX(i), src.getY(i), src.getZ(i));
      a.setXYZ(i, _v.x, _v.y, _v.z);
    }
    c.computeVertexNormals();
  }
  const n = c.attributes.position.count;
  const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cl = new Float32Array(n);
  _c.set(color);
  const pa = c.attributes.position;
  const base = _c.clone();
  for (let i = 0; i < n; i++) {
    if (tint) {
      _c.copy(base);
      tint(orig[i * 3], orig[i * 3 + 1], orig[i * 3 + 2], _c);
    }
    col[i * 3] = _c.r;
    col[i * 3 + 1] = _c.g;
    col[i * 3 + 2] = _c.b;
    si[i * 4] = bone;
    sw[i * 4] = 1;
    cl[i] = cloth;
    if (blend) {
      const [b2, w2] = blend(pa.getX(i), pa.getY(i), pa.getZ(i));
      if (w2 > 0) {
        si[i * 4 + 1] = b2;
        sw[i * 4] = 1 - w2;
        sw[i * 4 + 1] = w2;
      }
    }
  }
  c.setAttribute("color", new Float32BufferAttribute(col, 3));
  c.setAttribute("skinIndex", new Uint16BufferAttribute(si, 4));
  c.setAttribute("skinWeight", new Float32BufferAttribute(sw, 4));
  c.setAttribute("aCloth", new Float32BufferAttribute(cl, 1));
  return c;
}
const ramp = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));

// Drehkörper aus Radien (oben → unten), mit runden Enden
function limb(rTop, rMid, rBot, len, radial, rings = 8) {
  const pts = [];
  const capT = Math.max(rings <= 4 ? 2 : 3, rings >> 2), capB = capT;
  // unteres Ende (Halbkugel)
  for (let i = 0; i <= capB; i++) {
    const a = -Math.PI / 2 + (i / capB) * (Math.PI / 2);
    pts.push(new Vector2(Math.cos(a) * rBot, -len + Math.sin(a) * rBot));
  }
  // Schaft mit Muskelbauch im oberen Drittel
  for (let i = 1; i < rings; i++) {
    const t = i / rings; // 0 unten → 1 oben
    const r = t < 0.65 ? rBot + (rMid - rBot) * Math.sin((t / 0.65) * Math.PI * 0.5) : rMid + (rTop - rMid) * ((t - 0.65) / 0.35);
    pts.push(new Vector2(r, -len + t * len));
  }
  for (let i = 0; i <= capT; i++) {
    const a = (i / capT) * (Math.PI / 2);
    pts.push(new Vector2(Math.cos(a) * rTop, Math.sin(a) * rTop));
  }
  return new LatheGeometry(pts, radial);
}
const lathe = (pts, seg) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);

// Sakko-Profil (Radius, Höhe) – auch für das Anschmiegen von Krawatte und Knöpfen
const JACKET = [[0, 0.9], [0.17, 0.905], [0.168, 0.98], [0.164, 1.07], [0.17, 1.15], [0.188, 1.24], [0.205, 1.33], [0.21, 1.4], [0.205, 1.445], [0.178, 1.478], [0.13, 1.505], [0.085, 1.535], [0, 1.548]];
function profileR(P, y) {
  if (y <= P[0][1]) return P[0][0];
  for (let i = 1; i < P.length; i++)
    if (y <= P[i][1]) {
      const [r0, y0] = P[i - 1], [r1, y1] = P[i];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0 || 1);
    }
  return 0;
}
// Sakko ohne Naht: vorn (Revers, Hemd-V) fein unterteilt, hinten grob; Ringe im Brustbereich dicht.
// Je Ring liegen feste Spalten genau auf der V-Kante und der Revers-Außenkante, damit die Kanten
// als gerade Linien verlaufen statt als Treppe über das Raster (vb: Höhe der V-Spitze).
const SUIT = {};
function suitJacket(lod, vb) {
  const key = lod + vb;
  if (SUIT[key]) return SUIT[key];
  const hi = lod === "hi";
  const ys = [];
  for (let i = 0; i < JACKET.length; i++) {
    const [r0, y0] = JACKET[i];
    ys.push([r0, y0]);
    const nx = JACKET[i + 1];
    if (!nx) break;
    const step = y0 >= 1.18 && y0 < 1.56 ? (hi ? 0.008 : 0.016) : 0.05;
    const n = Math.floor(Math.abs(nx[1] - y0) / step);
    for (let k = 1; k < n; k++) ys.push([r0 + ((nx[0] - r0) * k) / n, y0 + ((nx[1] - y0) * k) / n]);
  }
  // Spalten je Seite: 0 = Mitte, kA = knapp innerhalb der V-Kante, kE = V-Kante, kL = Revers-Außenkante
  const [K, kA, kE, kL] = hi ? [34, 3, 4, 12] : [16, 1, 2, 6];
  const bs = hi ? 0.2 : 0.3;
  const backL = [], backR = [];
  for (let a = -Math.PI; a < -1.05 - 1e-6; a += bs) backL.push(a);
  for (let a = 1.05 + bs; a < Math.PI - bs * 0.5; a += bs) backR.push(a);
  const frontPhis = (r, y) => {
    const e = vEdge(y, vb), w = lapelW(y, vb);
    const xmax = r * Math.sin(0.95);
    const xA = Math.min(Math.max(0, e - 0.003), xmax), xE = Math.min(e, xmax), xL = Math.min(e + w, xmax);
    const as = (x) => (r > 1e-4 ? Math.asin(Math.min(1, x / r)) : 0);
    const phL = as(xL), out = [];
    for (let k = 0; k <= K; k++) {
      let x;
      if (k <= kA) x = xA * (k / kA);
      else if (k <= kE) x = xA + (xE - xA) * ((k - kA) / (kE - kA));
      else if (k <= kL) x = xE + (xL - xE) * ((k - kE) / (kL - kE));
      out.push(k <= kL ? as(x) : phL + (1.05 - phL) * ((k - kL) / (K - kL)));
    }
    return out;
  };
  const pos = [], idx = [];
  let N = 0;
  for (const [r, y] of ys) {
    const f = frontPhis(r, y);
    const ring = [...backL, ...f.slice(1).reverse().map((a) => -a), 0, ...f.slice(1), ...backR];
    N = ring.length;
    for (const a of ring) pos.push(Math.sin(a) * r, y, Math.cos(a) * r);
  }
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < N; i++) {
      // Umlaufsinn nach außen (sonst sieht man von vorn die Innenseite des Rückens)
      const a = j * N + i, b = j * N + ((i + 1) % N), c = a + N, d = b + N;
      idx.push(a, b, c, b, d, c);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return (SUIT[key] = g);
}
// Revers und Hemd-V auf dem Sakko (lokale Sakko-Koordinaten, vorn = +z)
const V_TOP = 1.5, V_HALF = 0.064;
const vEdge = (y, vb) => V_HALF * Math.min(1, Math.max(0, (y - vb) / (V_TOP - vb)));
// Reversbreite: unten spitz, an der Kerbe (≈1,43 m) am breitesten, zum Kragen schmaler
const lapelW = (y, vb) => (y < vb ? 0 : y < 1.43 ? 0.008 + 0.04 * ((y - vb) / (1.43 - vb)) : Math.max(0.018, 0.048 - (y - 1.43) * 0.42));
const smooth = (a, b, t) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

// Grundformen je Detailstufe (geteilt, werden pro Figur kopiert)
const CACHE = {};
// Frisur als Kugel, deren Teil unterhalb des Haaransatzes in den Kopf gezogen wird:
// Stirn frei (Ansatz hoch vorn), Ohren frei, Koteletten, hinten bis in den Nacken.
// level 0 = kurz, 1 = mittel (tiefer, voller)
function hairCap(seg, rings, level) {
  const r = 0.118;
  const g = new SphereGeometry(r, seg, rings);
  const p = g.attributes.position;
  const [A, B, C] = level ? [0.08, 0.6, -0.1] : [0.25, 0.56, -0.19];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ny = y / r;
    const phi = Math.atan2(x, z); // 0 = vorn
    const c = Math.cos(phi);
    let b = A + B * c + C * c * c;
    b -= (level ? 0.18 : 0.26) * Math.exp(-((Math.abs(phi) - 1.2) ** 2) / 0.025); // Koteletten
    const t = ramp(ny, b - 0.1, b + 0.06);
    const t2 = t * t * (3 - 2 * t);
    // oben voller als an den Seiten, dazu leichte Strähnen-Wellen
    const vol = 1 + (level ? 0.07 : 0.03) + 0.035 * Math.max(0, ny) + 0.012 * Math.sin(phi * 11 + ny * 6) * t2;
    const k = 0.62 + (vol - 0.62) * t2;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}
function shapes(lod) {
  if (CACHE[lod]) return CACHE[lod];
  const R = lod === "hi" ? 18 : lod === "mid" ? 14 : 8; // Segmente rundherum
  const ring = lod === "lo" ? 4 : 8;
  const lo = lod === "lo";
  const S = {
    thigh: limb(0.082, 0.086, 0.06, 0.43, R, ring),
    shin: limb(0.062, 0.066, 0.042, 0.42, R, ring),
    upper: limb(0.054, 0.058, 0.044, 0.27, R, ring),
    fore: limb(0.046, 0.049, 0.034, 0.25, R, ring),
    // Becken, Rumpf (Taille, Brust, Schultern), Hals
    pelvis: lathe([[0, 0.84], [0.12, 0.845], [0.152, 0.87], [0.162, 0.93], [0.158, 0.99], [0.152, 1.02], [0, 1.03]], R),
    torso: lathe([[0, 0.98], [0.158, 0.985], [0.152, 1.06], [0.158, 1.14], [0.178, 1.24], [0.196, 1.33], [0.2, 1.4], [0.195, 1.44], [0.17, 1.47], [0.125, 1.495], [0.08, 1.522], [0, 1.535]], R),
    jacket: lathe(JACKET, R),
    vest: lathe([[0, 1.0], [0.168, 1.005], [0.165, 1.12], [0.19, 1.25], [0.208, 1.35], [0.21, 1.42], [0, 1.43]], R),
    // Hals mit breiterem Ansatz (Kopfnicker- und Trapezmuskel), oben etwas schmaler
    neck: lathe(lo ? [[0, 1.49], [0.068, 1.49], [0.06, 1.52], [0.055, 1.56], [0.053, 1.62], [0, 1.63]] : [[0, 1.49], [0.068, 1.49], [0.06, 1.52], [0.058, 1.53], [0.0565, 1.54], [0.0558, 1.55], [0.0553, 1.56], [0.0545, 1.575], [0.053, 1.62], [0, 1.63]], Math.max(8, R - 4)),
    deltoid: new SphereGeometry(0.054, R, lo ? 4 : Math.max(6, R >> 1)),
    head: new SphereGeometry(0.112, lod === "hi" ? 32 : lod === "mid" ? 22 : 11, lod === "hi" ? 24 : lod === "mid" ? 16 : 8),
    ear: new SphereGeometry(0.028, lo ? 5 : 8, lo ? 4 : 6),
    eye: new SphereGeometry(0.0168, 14, 10),
    iris: new SphereGeometry(0.0093, 12, 9),
    pupil: new SphereGeometry(0.0042, lo ? 5 : 8, lo ? 4 : 6),
    lid: new SphereGeometry(0.0172, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.3),
    brow: new CapsuleGeometry(0.0042, 0.026, 2, 6),
    noseBridge: new CapsuleGeometry(0.0085, 0.028, 3, 8),
    noseTip: new SphereGeometry(0.0125, lo ? 6 : 10, lo ? 4 : 8),
    lip: new CapsuleGeometry(0.0055, 0.026, 3, 8),
    lipUp: lipGeo(0.028, 0.0052, 9),
    lips: new SphereGeometry(1, 18, 12),
    lipLow: lipGeo(0.024, 0.0062, 7),
    mouthLine: lipGeo(0.032, 0.0022, 10),
    tuft: new SphereGeometry(0.05, lod === "hi" ? 12 : 8, lod === "hi" ? 9 : 6),
    strand: new CapsuleGeometry(0.018, 0.16, 3, lod === "hi" ? 10 : 6),
    fringe: new CapsuleGeometry(0.02, 0.085, 3, lod === "hi" ? 10 : 6),
    hairShort: new SphereGeometry(0.119, lo ? 11 : R + 6, lo ? 5 : 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hairCap0: hairCap(lo ? 12 : lod === "hi" ? 40 : 28, lo ? 9 : lod === "hi" ? 30 : 22, 0),
    hairCap1: hairCap(lo ? 12 : lod === "hi" ? 40 : 28, lo ? 9 : lod === "hi" ? 30 : 22, 1),
    trap: new CapsuleGeometry(0.046, 0.12, lo ? 2 : 4, lo ? 6 : R),
    hairMid: new SphereGeometry(0.121, lo ? 11 : R + 6, lo ? 6 : 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairBack: new SphereGeometry(0.124, lo ? 10 : R + 6, lo ? 6 : 12, Math.PI * 0.62, Math.PI * 1.76, Math.PI * 0.2, Math.PI * 0.62),
    // lange Haare nur hinten und seitlich (vorn offen: Gesicht und Wangen frei)
    hairLong: new LatheGeometry([[0.0, -0.16], [0.075, -0.155], [0.105, -0.1], [0.118, -0.02], [0.12, 0.04], [0.0, 0.05]].map(([r, y]) => new Vector2(r, y)), R, Math.PI * 0.34, Math.PI * 1.32),
    bun: new SphereGeometry(0.048, lo ? 7 : 12, lo ? 5 : 9),
    beard: new SphereGeometry(0.117, R, lo ? 4 : 10, Math.PI * 0.05, Math.PI * 0.9, Math.PI * 0.55, Math.PI * 0.32),
    palm: new CapsuleGeometry(0.028, 0.04, 3, 8),
    finger: new CapsuleGeometry(0.0078, 0.048, 2, 6),
    thumb: new CapsuleGeometry(0.0092, 0.036, 2, 6),
    mitten: new CapsuleGeometry(0.032, 0.07, lo ? 2 : 3, lo ? 6 : 8),
    shoe: new CapsuleGeometry(0.048, 0.17, lo ? 2 : 4, R),
    sole: new BoxGeometry(0.098, 0.022, 0.27),
    collar: new TorusGeometry(0.062, 0.014, lo ? 4 : 6, lo ? 8 : R + 4, Math.PI * 1.5),
    lapel: new BoxGeometry(0.06, 0.2, 0.012),
    shirtV: lathe([[0, -0.11], [0.034, 0.08], [0.034, 0.09], [0, 0.091]], 3),
    tie: lathe([[0, -0.2], [0.022, -0.175], [0.018, -0.02], [0.011, 0.0], [0, 0.012]], 4),
    belt: new TorusGeometry(0.164, 0.012, 5, R + 6),
    buckle: new BoxGeometry(0.036, 0.026, 0.01),
    button: new CylinderGeometry(0.007, 0.007, 0.006, 8),
    hood: new TorusGeometry(0.075, 0.032, lo ? 5 : 8, lo ? 8 : 14, Math.PI * 1.2),
    stripe: new CylinderGeometry(0.212, 0.21, 0.03, R, 1, true),
    lany: new BoxGeometry(0.014, 0.26, 0.006),
    card: new BoxGeometry(0.07, 0.095, 0.008),
    chain: new TorusGeometry(0.12, 0.012, lo ? 4 : 6, lo ? 10 : 20, Math.PI),
    medal: new CylinderGeometry(0.038, 0.038, 0.012, 16),
    sash: new CylinderGeometry(0.212, 0.212, 0.075, lo ? R : R + 6, 1, true),
    pin: new SphereGeometry(0.012, 8, 6),
    bust: new SphereGeometry(0.056, lo ? 8 : R, lo ? 5 : Math.max(6, R >> 1)),
  };
  CACHE[lod] = S;
  return S;
}

export function lookFor(id) {
  const h = mixHash(hash(id));
  const gender = (h >>> 16) & 1 ? "w" : "m";
  // Passanten: meist Erwachsene, einige Senioren, ab und zu ein Kind
  const r = (h >>> 18) % 20;
  const alter = r === 0 ? 9 + ((h >>> 23) % 6) : r < 4 ? 66 + ((h >>> 23) % 18) : 19 + ((h >>> 23) % 44);
  // auto: Zufallsaussehen – makeHumanoid passt Haarfarbe und Frisur an, falls Geschlecht/Alter später überschrieben werden
  return { skin: SKINS[h % SKINS.length], hair: autoHair(h, alter), top: TOPS[(h >>> 6) % TOPS.length], style: gender === "w" ? 1 + ((h >>> 9) % 2) : (h >>> 9) % 2, gender, alter, auto: h };
}

// Stoff: Seiten und Taille etwas dunkler, leichte senkrechte Falten, Brust heller
function clothTint(x, y, z, c) {
  const r = Math.hypot(x, z) || 1;
  const front = z / r;
  const side = Math.abs(x) / r;
  const fold = Math.sin(Math.atan2(x, z) * 9 + y * 3) * 0.5 + Math.sin(Math.atan2(x, z) * 23 - y * 7) * 0.25;
  let k = 0.93 + front * 0.07 - side * 0.05 + fold * 0.035;
  if (y < 1.12) k -= (1.12 - y) * 0.25; // Taille im Schatten der Brust
  if (y > 1.36 && front > 0.3) k += 0.04; // Brustpartie fängt Licht
  c.multiplyScalar(Math.max(0.7, k));
  // sehr dunkle Stoffe bekommen einen Hauch Glanz, damit die Form lesbar bleibt
  const l = c.r + c.g + c.b;
  if (l < 0.25) c.offsetHSL(0, 0, (0.25 - l) * 0.12 * (0.6 + front * 0.4));
}
// Hosenbeine und Ärmel: Vorderseite heller, Seiten dunkler, Knitterfalten an den Enden
function limbTint(x, y, z, c) {
  const r = Math.hypot(x, z) || 1;
  const a = Math.atan2(x, z);
  const front = z / r;
  const ends = Math.exp(-((y + 0.05) ** 2) / 0.004) + Math.exp(-((y + 0.4) ** 2) / 0.003);
  const crease = Math.sin(a * 6 + y * 26) * ends * 0.05 + Math.sin(a * 2) * 0.015;
  c.multiplyScalar(Math.max(0.72, 0.93 + front * 0.06 - Math.abs(x / r) * 0.04 + crease));
  const l = c.r + c.g + c.b;
  if (l < 0.25) c.offsetHSL(0, 0, (0.25 - l) * 0.1 * (0.6 + front * 0.4));
}
// Haare: feine Strähnen (helle und dunkle Bahnen) und ein Glanzlicht oben
function hairTint(x, y, z, c) {
  const phi = Math.atan2(x, z);
  const ny = y / 0.118;
  const strand = Math.sin(phi * 37 + ny * 9) * 0.5 + Math.sin(phi * 83 - ny * 21) * 0.3 + Math.sin(phi * 151 + ny * 4) * 0.2;
  c.multiplyScalar(0.9 + strand * 0.09);
  const sheen = Math.exp(-((ny - 0.62) ** 2) / 0.02) * Math.max(0, Math.cos(phi));
  c.lerp(_hi.set(c).offsetHSL(0, -0.05, 0.16), sheen * 0.45);
  if (ny < 0.1) c.multiplyScalar(Math.max(0.72, 0.88 + ny * 0.4));
}
// Kopfform: Kiefer schmaler, Kinn etwas vor, Hinterkopf voller
// Menschlicher Kopf statt Ei: runder Schädel mit vollem Hinterkopf, flaches
// Gesicht, senkrechte Stirn, Schläfen, Wangenknochen, schmale Kieferpartie
// mit Kinn, leichte Augenhöhlen
function headShape(v) {
  const r = 0.112;
  let x = v.x / r, y = v.y / r, z = v.z / r;
  if (z < 0) z *= 1.1; // Hinterkopf
  // Gesicht vorn abflachen (sonst wirkt der Kopf wie ein Ei)
  if (z > 0.5 && y > -0.6) z = 0.5 + (z - 0.5) * 0.5;
  // Kieferpartie: nach unten schmaler, Kinn etwas vor, Kinnboden flacher
  if (y < -0.12) {
    const k = ramp(-y, 0.12, 1);
    x *= 1 - 0.36 * k * k;
    if (z > 0) z *= 1 + 0.12 * k;
    if (y < -0.86) y = -0.86 + (y + 0.86) * 0.45;
  }
  // Wangenknochen leicht betont, Schläfen leicht eingezogen
  const cheek = Math.exp(-((y + 0.05) ** 2) / 0.03) * ramp(z, 0.1, 0.6);
  x *= 1 + 0.05 * cheek;
  const temple = Math.exp(-((y - 0.28) ** 2) / 0.02) * ramp(Math.abs(x), 0.55, 0.9) * ramp(z, -0.2, 0.4);
  x *= 1 - 0.06 * temple;
  // Augenhöhlen und Nasenwurzel
  if (z > 0.35) {
    for (const sx of [-0.36, 0.36]) z -= 0.045 * Math.exp(-((x - sx) ** 2) / 0.018 - ((y - 0.12) ** 2) / 0.01);
    z += 0.02 * Math.exp(-(x * x) / 0.006 - ((y - 0.05) ** 2) / 0.02);
  }
  v.set(x * r, y * r, z * r);
}
// gebogene Lippe (Mundwinkel leicht nach oben = freundlich)
function lipGeo(len, rad, curve) {
  const g = new CapsuleGeometry(rad, len, 3, 10);
  g.rotateZ(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + curve * p.getX(i) * p.getX(i));
  g.computeVertexNormals();
  return g;
}

export function makeHumanoid({ id, name, look, rank = 0, accent = "#e7c463", tag = "dark", shadows = true, scale = 1, detail = true }) {
  const L0 = look || lookFor(id);
  // Echte Menschen, sobald geladen (sonst – oder für Kleinkinder – die gebaute Figur)
  if (REAL.ready && !L0.gebaut) {
    const r = makeRealHuman({ id, name, look: L0, rank, tag, shadows, scale });
    if (r) return r;
  }
  // Geschlecht und Alter: Körperbau, Größe, Frisur, ergrauende Haare
  const female = L0.gender === "w";
  const age = L0.alter ?? 30;
  const kid = age < 14;
  const L = { ...L0 };
  if (L0.style == null && female) L.style = 2;
  if (L0.auto != null) {
    // Zufallsfiguren: keine grauen Haare unter 45, Frisur passend zum (evtl. überschriebenen) Geschlecht
    L.hair = autoHair(L0.auto, age);
    L.style = female ? 1 + ((L0.auto >>> 9) % 2) : (L0.auto >>> 9) % 2;
  }
  if (age >= 55) L.hair = new Color(L.hair).lerp(new Color("#d8d6d0"), Math.min(0.85, (age - 52) / 30)).getStyle();
  const armX = female ? ARM_X * 0.93 : ARM_X;
  // Outfit aus dem Kleiderschrank überschreibt die Rang-Kleidung
  const W = { ...RANK_WEAR[kid ? 0 : Math.max(0, Math.min(9, rank))], ...(L0.wear || {}) };
  const h = hash(id || name || "x");
  const lod = !detail ? "lo" : materialTier() === "hoch" ? "hi" : "mid";
  const top = W.jacket || L.top;
  const sleeve = W.vest ? L.top : top;
  const shoeC = rank >= 4 ? "#121212" : ["#3a2c22", "#2b2f36", "#5a4634", "#1c1c1c"][h % 4];
  const soleC = rank >= 4 ? "#0a0a0a" : "#d8d2c4";
  const lipC = new Color(L.skin).multiplyScalar(0.86).lerp(new Color("#b0645a"), female ? 0.42 : 0.28).getStyle();
  const eyeC = EYES[(h >>> 4) % EYES.length];
  // Bart nur bei erwachsenen Männern (nie bei Frauen oder Kindern)
  const beard = !female && age >= 20 && rank !== 9 && ((h >>> 12) & 7) === 0;
  const style = L.style === 2 && ((h >>> 14) & 1) ? 3 : L.style; // 3 = Dutt
  // Teile je Detailstufe; fern stehende Figuren nutzen die einfache Stufe
  const build = (lod) => {
  const S = shapes(lod);
  const P = [];
  const add = (g, color, bone, o) => P.push(piece(g, color, bone, o));

  // ---------- Beine ----------
  for (const [side, hip, knee] of [[-1, BONE.legL, BONE.kneeL], [1, BONE.legR, BONE.kneeR]]) {
    const x = side * LEG_X;
    add(S.thigh, W.bottom, hip, { pos: [x, HIP_Y, 0], cloth: 1, tint: limbTint, blend: (vx, vy) => [knee, ramp(KNEE_Y + 0.06 - vy, 0, 0.08) * 0.5] });
    add(S.shin, W.bottom, knee, { pos: [x, KNEE_Y, 0.005], cloth: 0.8, tint: limbTint, blend: (vx, vy) => [hip, ramp(vy - (KNEE_Y - 0.04), 0, 0.06) * 0.45] });
    add(S.shoe, shoeC, knee, { pos: [x, 0.058, 0.035], rot: [Math.PI / 2, 0, 0], scale: [1.02, 1, 0.82] });
    add(S.sole, soleC, knee, { pos: [x, 0.012, 0.035] });
  }
  // ---------- Becken, Rumpf, Hals ----------
  // unter dem Sakko etwas schmaler, sonst drückt die Hüfte vorn wie eine Gürteltasche durch
  const pk = W.suit ? 0.9 : 1;
  add(S.pelvis, W.bottom, BONE.body, { scale: female ? [1.08 * (W.suit ? 0.96 : 1), 1, 0.7 * pk] : [W.suit ? 0.96 : 1, 1, 0.68 * pk], cloth: 0.6, blend: (vx, vy) => [vx < 0 ? BONE.legL : BONE.legR, ramp(HIP_Y - vy, 0, 0.09) * 0.4] });
  // Frauen: Brust als weiche Wölbung des Rumpfes selbst (getrennte Kugeln wirkten wie aufgeklebte Knöpfe)
  const bustShape = female && age >= 13 ? (v) => {
    if (v.z <= 0) return;
    const w = Math.exp(-(((Math.abs(v.x) - 0.068) / 0.06) ** 2) - (((v.y - 1.3) / 0.07) ** 2));
    v.z += 0.055 * w * Math.min(1, v.z / 0.12);
  } : null;
  // Sakko (nah): Revers und Hemd-V sind Teil der Sakko-Oberfläche – das Hemd liegt etwas tiefer,
  // die Revers stehen leicht vor und haben eine dunklere Außenkante. Nichts schwebt davor.
  const fine = lod !== "lo";
  const jsx = female ? 0.93 : 1, jsz = female ? 0.66 : 0.64, vb = female ? 1.25 : 1.27;
  const lapC = new Color(top).getHSL({}).l < 0.25 ? new Color(top).lerp(new Color("#ffffff"), 0.05).getStyle() : new Color(top).multiplyScalar(0.88).getStyle();
  const suitShape = (v) => {
    bustShape?.(v);
    const r = Math.hypot(v.x, v.z) || 1;
    if (v.z <= 0 || v.z / r < 0.35) return;
    const a = Math.abs(v.x), e = vEdge(v.y, vb);
    // (Toleranz: die Kantenspalte liegt genau auf e und gehört zum Revers)
    if (v.y > vb && a < e - 1e-4) v.z -= 0.008 * smooth(0, 0.003, e - a);
    else {
      const w = lapelW(v.y, vb), d = a - e;
      if (w > 0 && d < w) v.z += 0.0042 * (1 - smooth(w * 0.75, w, d));
    }
  };
  const _shirt = new Color("#f2f2f0"), _lap = new Color(lapC);
  const suitTint = (x, y, z, c) => {
    clothTint(x, y, z, c);
    const r = Math.hypot(x, z) || 1;
    if (z <= 0 || z / r < 0.35) return;
    const a = Math.abs(x), e = vEdge(y, vb);
    if (y > vb && a < e - 1e-4) {
      // Hemd, am Reversrand im Schatten
      c.copy(_shirt).multiplyScalar(0.78 + 0.22 * smooth(0, 0.016, e - a));
      return;
    }
    const w = lapelW(y, vb), d = a - e;
    if (w > 0 && d < w) {
      // Revers: Rollkante innen heller, Außenkante dunkel abgesetzt
      c.copy(_lap).multiplyScalar((0.94 + 0.06 * (z / r)) * (1.06 - 0.06 * smooth(0, 0.01, d)) * (1 - 0.3 * smooth(w * 0.78, w, d)));
    } else if (y < vb && a < 0.004) c.multiplyScalar(0.8); // Knopfleiste
  };
  const suitFine = W.suit && fine;
  add(W.suit ? (suitFine ? suitJacket(lod, vb) : S.jacket) : S.torso, top, BONE.chest, { scale: [jsx, 1, jsz], cloth: 1, tint: suitFine ? suitTint : clothTint, shape: suitFine ? suitShape : bustShape, blend: (vx, vy) => [BONE.body, ramp(1.1 - vy, 0, 0.12) * 0.7] });
  // Vorderfläche des Sakkos im Körperraum (für Krawatte, Knöpfe, Anstecker)
  const frontZ = (x, y) => {
    const r = profileR(JACKET, y), xl = x / jsx;
    let zl = Math.sqrt(Math.max(0, r * r - xl * xl));
    if (bustShape) zl += 0.055 * Math.exp(-(((Math.abs(xl) - 0.068) / 0.06) ** 2) - (((y - 1.3) / 0.07) ** 2)) * Math.min(1, zl / 0.12);
    return jsz * zl;
  };
  const shirtZ = (x, y) => frontZ(x, y) - jsz * 0.008;
  const onto = (surf, off, zc) => (v) => {
    v.z = surf(v.x, v.y) + off + (v.z - zc);
  };
  add(S.neck, L.skin, BONE.head, { scale: female || age < 13 ? [0.86, 1, 0.84] : [1, 1, 0.92], blend: (vx, vy) => [BONE.chest, ramp(1.55 - vy, 0, 0.05)] });
  // Schulterschräge (Trapezmuskel) vom Hals zum Arm – keine Kugelschultern
  // flach und tief angesetzt, damit kein Wulst über der Schulter entsteht (Daunenjacken-Effekt)
  for (const side of [-1, 1]) add(S.trap, sleeve, BONE.chest, { pos: [side * 0.118, 1.472, -0.012], rot: [0, 0, side * (Math.PI / 2 - 0.3)], scale: [0.6, 1, 1.0], cloth: 0.8, blend: () => [side < 0 ? BONE.armL : BONE.armR, 0.25] });
  // Schultern rund (Deltamuskel unter dem Stoff)
  for (const side of [-1, 1]) add(S.deltoid, sleeve, side < 0 ? BONE.armL : BONE.armR, { pos: [side * (armX - 0.032), SHOULDER_Y - 0.03, 0], scale: [0.8, 0.58, 0.94], cloth: 0.9, blend: () => [BONE.chest, 0.45] });

  // ---------- Arme mit Händen ----------
  for (const [side, sh, el] of [[-1, BONE.armL, BONE.elbowL], [1, BONE.armR, BONE.elbowR]]) {
    const x = side * armX;
    add(S.upper, sleeve, sh, { pos: [x, SHOULDER_Y - 0.02, 0], cloth: 1, tint: limbTint, blend: (vx, vy) => [el, ramp(ELBOW_Y + 0.05 - vy, 0, 0.07) * 0.5] });
    add(S.fore, sleeve, el, { pos: [x, ELBOW_Y, 0], cloth: 0.85, tint: limbTint, blend: (vx, vy) => [sh, ramp(vy - (ELBOW_Y - 0.03), 0, 0.05) * 0.45] });
    // Manschette / Handgelenk
    const wristY = ELBOW_Y - 0.25 - 0.034;
    if (lod === "lo") {
      add(S.mitten, L.skin, el, { pos: [x, wristY - 0.05, 0.005], scale: [0.62, 1, 1] });
    } else {
      // Handfläche (zum Körper gedreht) mit vier Fingern und Daumen
      add(S.palm, L.skin, el, { pos: [x, wristY - 0.045, 0.004], scale: [0.55, 1, 1.05] });
      const fingers = [[0.024, 0.052], [0.008, 0.056], [-0.008, 0.053], [-0.023, 0.045]];
      // Finger setzen im breiten Teil der Handfläche an (nicht an der runden Kapselspitze),
      // sonst klafft unter der Hand eine Lücke
      for (const [fz, fl] of fingers) add(S.finger, L.skin, el, { pos: [x + side * 0.004, wristY - 0.078 - fl * 0.5, fz * 0.92], rot: [0, 0, side * 0.1], scale: [1, (fl * 1.12) / 0.056, 1] });
      add(S.thumb, L.skin, el, { pos: [x - side * 0.012, wristY - 0.06, 0.03], rot: [0.55, 0, -side * 0.35] });
    }
    // Hemdmanschette unter dem Sakko
    if (W.suit && lod !== "lo") add(S.button, "#f2f2f0", el, { pos: [x, wristY + 0.012, 0], scale: [5.6, 1.6, 5.6] });
  }

  // ---------- Kopf ----------
  const HC = [0, NECK_Y + 0.13, 0.008]; // Kopfmitte
  const hb = BONE.head;
  // Haut mit Wangenröte, etwas Schatten unter dem Kinn
  const blush = new Color("#d0705f");
  add(S.head, L.skin, hb, {
    pos: HC, scale: [0.84, 1.06, 0.98], shape: headShape,
    tint: (x, y, z, c) => {
      const nx = x / 0.112, ny = y / 0.112, nz = z / 0.112;
      const front = ramp(nz, 0.35, 0.75);
      const ax = Math.abs(nx);
      const cheek = Math.exp(-((ax - 0.45) ** 2) / 0.03 - ((ny + 0.2) ** 2) / 0.04) * front;
      c.lerp(blush, cheek * 0.16);
      // Augenhöhlen etwas dunkler (gibt dem Blick Tiefe), Brauenbogen und Wangenknochen heller
      const socket = Math.exp(-((ax - 0.36) ** 2) / 0.016 - ((ny - 0.1) ** 2) / 0.012) * front;
      c.multiplyScalar(1 - socket * 0.16);
      const ridge = Math.exp(-((ax - 0.3) ** 2) / 0.05 - ((ny - 0.33) ** 2) / 0.006) * front;
      const bone = Math.exp(-((ax - 0.55) ** 2) / 0.02 - ((ny + 0.06) ** 2) / 0.01) * front;
      c.lerp(_hi.set(c).offsetHSL(0, -0.04, 0.08), (ridge + bone) * 0.5);
      // Nasenflanken und Nasolabialfalte leicht schattiert
      const side = Math.exp(-((ax - 0.16) ** 2) / 0.004 - ((ny + 0.18) ** 2) / 0.02) * front;
      const fold = Math.exp(-((ax - 0.24) ** 2) / 0.005 - ((ny + 0.42) ** 2) / 0.015) * front;
      c.multiplyScalar(1 - side * 0.1 - fold * 0.07);
      // Kinn und Unterkiefer
      if (ny < -0.55) c.multiplyScalar(1 - (Math.min(1, (-0.55 - ny) / 0.4)) * 0.12);
    },
  });
  for (const sd of [-1, 1]) {
    // lange Haare fallen über die Ohren (sonst stechen sie als helle Zipfel durch die Strähnen)
    if (style !== 2) add(S.ear, L.skin, hb, { pos: [HC[0] + sd * 0.094, HC[1] - 0.004, HC[2] - 0.006], scale: [0.38, 1, 0.75], rot: [0, sd * 0.25, 0] });
    if (lod !== "lo") {
      add(S.eye, "#e4ddd4", hb, { pos: [sd * 0.0365, HC[1] + 0.0135, HC[2] + 0.0845], scale: [1.12, 0.66, 0.7] });
      add(S.iris, eyeC, hb, { pos: [sd * 0.0365, HC[1] + 0.0128, HC[2] + 0.0928], scale: [0.98, 0.98, 0.42] });
      add(S.pupil, "#0a0806", hb, { pos: [sd * 0.0365, HC[1] + 0.0128, HC[2] + 0.0962], scale: [1, 1, 0.4] });
      // Oberlid deckt nur den oberen Irisrand ab (wacher Blick statt Schlafzimmerblick)
      add(S.lid, new Color(L.skin).multiplyScalar(0.93).getStyle(), hb, { pos: [sd * 0.0365, HC[1] + 0.0184, HC[2] + 0.0832], rot: [0.3, 0, 0], scale: [1.2, 0.95, 0.86] });
      // Wimpernlinie (bei Frauen kräftiger) und weiches Unterlid
      add(S.brow, female ? "#1b1410" : "#3a2c24", hb, { pos: [sd * 0.0365, HC[1] + 0.0236, HC[2] + 0.0932], rot: [0, 0, Math.PI / 2 - sd * 0.05], scale: [female ? 0.6 : 0.36, 1.0, 0.4] });
      add(S.brow, new Color(L.skin).multiplyScalar(0.9).getStyle(), hb, { pos: [sd * 0.0365, HC[1] + 0.0024, HC[2] + 0.0918], rot: [0, 0, Math.PI / 2], scale: [0.42, 0.85, 0.38] });
      // Glanzpunkt im Auge (lebendiger Blick)
      add(S.pupil, "#ffffff", hb, { pos: [sd * 0.0365 - 0.003, HC[1] + 0.0155, HC[2] + 0.0976], scale: [0.36, 0.36, 0.3] });
      // geschwungene Augenbraue: inneres und äußeres Stück
      const browC = new Color(L.hair).multiplyScalar(0.8).lerp(new Color(L.skin), 0.22).getStyle();
      add(S.brow, browC, hb, { pos: [sd * 0.026, HC[1] + 0.0355, HC[2] + 0.0895], rot: [0, 0, Math.PI / 2 + sd * 0.05], scale: [female ? 0.62 : 0.85, 0.5, 0.6] });
      add(S.brow, browC, hb, { pos: [sd * 0.046, HC[1] + 0.0372, HC[2] + 0.0825], rot: [0, sd * -0.5, Math.PI / 2 - sd * 0.3], scale: [female ? 0.52 : 0.72, 0.44, 0.55] });
    } else {
      add(S.pupil, "#141010", hb, { pos: [sd * 0.035, HC[1] + 0.013, HC[2] + 0.094], scale: [2.2, 2.4, 1] });
    }
  }
  // Nase und Lippen (aus der Ferne nur die Nasenspitze)
  if (lod !== "lo") {
    add(S.noseBridge, L.skin, hb, { pos: [0, HC[1] - 0.009, HC[2] + 0.0905], rot: [-0.36, 0, 0], scale: [0.82, 0.78, 0.72] });
    // Mund aus einem Stück: Ober- und Unterlippe mit lächelnder Mundlinie
    const lipLo = new Color(lipC).lerp(new Color(L.skin), 0.12);
    const lipDark = new Color(lipC).multiplyScalar(0.5);
    add(S.lips, lipC, hb, {
      pos: [0, HC[1] - 0.0585, HC[2] + 0.0868], scale: [female ? 0.0172 : 0.0178, female ? 0.0082 : 0.0068, 0.0062],
      tint: (x, y, z, c) => {
        const smile = y - 0.32 * x * x + 0.05; // Mundwinkel leicht nach oben
        if (Math.abs(smile) < 0.13) c.lerp(lipDark, 1 - Math.abs(smile) / 0.13);
        else if (smile < 0) c.copy(lipLo);
        if (Math.abs(x) > 0.82) c.lerp(new Color(L.skin), (Math.abs(x) - 0.82) / 0.18);
      },
    });
  }
  add(S.noseTip, L.skin, hb, { pos: [0, HC[1] - 0.027, HC[2] + 0.0958], scale: [0.72, 0.64, 0.68] });
  if (lod !== "lo") {
    for (const sd of [-1, 1]) {
      add(S.noseTip, new Color(L.skin).multiplyScalar(0.96).getStyle(), hb, { pos: [sd * 0.0098, HC[1] - 0.0302, HC[2] + 0.0895], scale: [0.46, 0.44, 0.5] });
      add(S.pupil, new Color(L.skin).multiplyScalar(0.62).getStyle(), hb, { pos: [sd * 0.0058, HC[1] - 0.0345, HC[2] + 0.0945], scale: [0.55, 0.32, 0.45] });
    }

  }
  // Frisuren: 0 kurz, 1 mittel, 2 lang, 3 Dutt
  const hp = [HC[0], HC[1] + 0.006, HC[2] - 0.006];
  // Oberkopf mit Haaransatz über der Stirn (Gesicht bleibt frei)
  // Frisur mit Haaransatz (kurz bzw. mittel/lang voller und tiefer)
  add(style === 0 ? S.hairCap0 : S.hairCap1, L.hair, hb, { pos: hp, scale: [0.9, 1.07, 1.0], cloth: -1, tint: hairTint });
  if (lod !== "lo") {
    // Volumen oben: Haarbüschel rund um den Scheitel
    const tufts = style === 0 ? 7 : 6;
    for (let i = 0; i < tufts; i++) {
      const a = (i / tufts) * Math.PI * 2 + (h % 7) * 0.2;
      const rr = style === 0 ? 0.052 : 0.06;
      add(S.tuft, L.hair, hb, { pos: [hp[0] + Math.sin(a) * rr, hp[1] + 0.082 + (Math.cos(a) > 0 ? 0.004 : -0.004), hp[2] + Math.cos(a) * rr * 0.92 - 0.012], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], scale: style === 0 ? [0.78, 0.38, 0.78] : [0.85, 0.42, 0.85], cloth: -1, tint: hairTint });
    }
    // Pony bzw. Stirnlocke (seitlich gekämmt)
    const side = h & 1 ? 1 : -1;
    if (style === 0) add(S.fringe, L.hair, hb, { pos: [hp[0] + side * 0.018, hp[1] + 0.07, hp[2] + 0.078], rot: [0.35, 0, Math.PI / 2 + side * 0.35], scale: [1, 1, 0.5], cloth: -1, tint: hairTint });
    else {
      add(S.fringe, L.hair, hb, { pos: [hp[0] + side * 0.02, hp[1] + 0.058, hp[2] + 0.084], rot: [0.5, 0, Math.PI / 2 + side * 0.42], scale: [1.1, 1, 0.42], cloth: -1, tint: hairTint });
    }
    // lange Haare: zwei Strähnen rahmen das Gesicht bis zur Schulter
    if (style === 2) for (const sd of [-1, 1]) add(S.strand, L.hair, hb, { pos: [hp[0] + sd * 0.088, hp[1] - 0.1, hp[2] + 0.012], rot: [0.08, 0, sd * 0.06], scale: [1, 1, 0.62], cloth: -1, tint: hairTint, blend: (vx, vy) => [BONE.chest, ramp(NECK_Y - vy, 0, 0.1) * 0.6] });
  }
  if (style === 2) add(S.hairLong, L.hair, hb, { pos: [hp[0], hp[1] - 0.02, hp[2] - 0.035], scale: [0.95, 1.05, 0.75], cloth: -1, tint: hairTint, blend: (vx, vy) => [BONE.chest, ramp(NECK_Y - vy, 0, 0.08) * 0.6] });
  if (style === 3) add(S.bun, L.hair, hb, { pos: [hp[0], hp[1] + 0.06, hp[2] - 0.1], cloth: -1 });
  // Bart mit Mundöffnung: um die Lippen tritt der Bart zurück (Schnurrbart darüber bleibt)
  const mouthGap = (v) => {
    const q = (v.x / 0.03) ** 2 + ((v.y + 0.057) / 0.0135) ** 2;
    if (q < 1 && v.z > 0) v.multiplyScalar(1 - 0.26 * (1 - q) ** 0.5);
  };
  if (beard) add(S.beard, L.hair, hb, { pos: [HC[0], HC[1] + 0.002, HC[2] + 0.006], scale: [0.84, 1.08, 0.99], cloth: -1, shape: mouthGap });

  // ---------- Kleidung je Rang ----------
  const chestZ = 0.128;
  if (W.suit && !fine) {
    // Fernstufe: Hemd-V und Revers als einfache Teile
    add(S.shirtV, "#f2f2f0", BONE.chest, { pos: [0, 1.405, chestZ - 0.002], rot: [0, Math.PI / 6, 0], scale: [1, 1, 0.25] });
    if (W.tie) add(S.tie, accent, BONE.chest, { pos: [0, 1.48, chestZ + 0.008], scale: [1, 1, 0.35] });
    for (const sd of [-1, 1]) add(S.lapel, lapC, BONE.chest, { pos: [sd * 0.045, 1.395, chestZ + 0.004], rot: [0, sd * -0.3, sd * 0.36], scale: [0.8, 1, 1] });
  } else if (W.suit) {
    // Krawatte liegt auf dem Hemd im V, Knöpfe sitzen auf dem Stoff
    if (W.tie) add(S.tie, accent, BONE.chest, { pos: [0, 1.48, chestZ + 0.008], scale: [1, 1, 0.35], post: onto(shirtZ, 0.0085, chestZ + 0.008) });
    for (const by of [1.2, 1.12]) add(S.button, "#1a1a1a", BONE.chest, { pos: [0.012, by, chestZ + 0.006], rot: [Math.PI / 2, 0, 0], post: onto(frontZ, 0.0032, chestZ + 0.006) });
  }
  if ((W.collar || W.suit) && !fine) add(S.collar, W.suit ? "#f2f2f0" : "#ffffff", BONE.chest, { pos: [0, 1.53, 0.01], rot: [Math.PI / 2 + 0.25, 0, Math.PI * 0.75], scale: [1, 1.05, 1] });
  else if (W.collar || W.suit) {
    // Hemdkragen als Band eng um den Hals: hinten höher, vorn tiefer (Naht hinten)
    const cg = new LatheGeometry([[0.0625, 1.49], [0.062, 1.52], [0.0612, 1.545], [0.0606, 1.572]].map(([r, y]) => new Vector2(r, y)), Math.max(12, (lod === "hi" ? 18 : 14) + 6), Math.PI, Math.PI * 2);
    const collarTop = (x, z) => 1.572 - 0.032 * ((1 + Math.cos(Math.atan2(x, z))) / 2);
    add(cg, W.suit ? "#f2f2f0" : "#ffffff", BONE.chest, {
      scale: female || age < 13 ? [0.86, 1, 0.84] : [1, 1, 0.92],
      shape: (v) => {
        v.y = Math.min(v.y, collarTop(v.x, v.z));
      },
      // Kragenspitzen vorn etwas heller, Unterkante im Schatten
      tint: (x, y, z, c) => c.multiplyScalar(0.86 + 0.14 * smooth(1.5, 1.54, y)),
    });
  }
  if (!W.suit && lod !== "lo") {
    add(S.belt, "#2a1e16", BONE.body, { pos: [0, 0.995, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.7, 1] });
    add(S.buckle, "#b8b2a2", BONE.body, { pos: [0, 0.995, 0.118] });
  }
  if (W.hood) add(S.hood, top, BONE.chest, { pos: [0, 1.5, -0.075], rot: [0.5, 0, -Math.PI * 0.1], scale: [1.25, 1, 1.2], cloth: 1 });
  if (W.vest) {
    add(S.vest, W.vest, BONE.chest, { scale: [1.03, 1, 0.68], cloth: 0.6, blend: (vx, vy) => [BONE.body, ramp(1.1 - vy, 0, 0.12) * 0.7] });
    add(S.stripe, "#e8e8e8", BONE.chest, { pos: [0, 1.15, 0], scale: [1.0, 1, 0.68] });
    add(S.stripe, "#e8e8e8", BONE.chest, { pos: [0, 1.06, 0], scale: [0.97, 1, 0.68] });
  }
  if (W.lanyard) {
    add(S.lany, accent, BONE.chest, { pos: [0, 1.36, chestZ + 0.006] });
    add(S.card, "#ffffff", BONE.chest, { pos: [0, 1.2, chestZ + 0.01] });
  }
  if (W.chain) {
    add(S.chain, "#e2b33c", BONE.chest, { pos: [0, 1.47, 0.05], rot: [Math.PI / 2 + 0.42, 0, Math.PI] });
    add(S.medal, "#e2b33c", BONE.chest, { pos: [0, 1.3, chestZ + 0.012], rot: [Math.PI / 2, 0, 0], post: W.suit && fine ? onto(shirtZ, 0.016, chestZ + 0.012) : null });
  }
  // Schärpe als Band schräg um den Oberkörper
  if (W.sash) add(S.sash, "#c9a23a", BONE.chest, { pos: [0, 1.27, 0.004], rot: [0, 0, -0.72], scale: [1.02, 1, 0.7], cloth: 0.5 });
  if (W.pin) add(S.pin, "#e2b33c", BONE.chest, { pos: [-0.1, 1.41, chestZ + 0.01], post: W.suit && fine ? onto(frontZ, 0.009, chestZ + 0.01) : null });

  const g = mergeGeometries(P, false);
  for (const p of P) p.dispose();
  return g;
  };

  // ---------- Skelett ----------
  const bones = [];
  const mk = (parent, x, y, z) => {
    const b = new Bone();
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    bones.push(b);
    return b;
  };
  const body = mk(null, 0, 0, 0);
  const chest = mk(body, 0, CHEST_Y, 0);
  const head = mk(chest, 0, NECK_Y - CHEST_Y, 0);
  const legL = mk(body, -LEG_X, HIP_Y, 0);
  const kneeL = mk(legL, 0, KNEE_Y - HIP_Y, 0);
  const legR = mk(body, LEG_X, HIP_Y, 0);
  const kneeR = mk(legR, 0, KNEE_Y - HIP_Y, 0);
  const armL = mk(chest, -armX, SHOULDER_Y - CHEST_Y, 0);
  const elbowL = mk(armL, 0, ELBOW_Y - SHOULDER_Y, 0);
  const armR = mk(chest, armX, SHOULDER_Y - CHEST_Y, 0);
  const elbowR = mk(armR, 0, ELBOW_Y - SHOULDER_Y, 0);
  const mesh = new SkinnedMesh(build(lod), mat());
  mesh.add(body);
  mesh.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  mesh.bind(skeleton);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows && lod === "hi";
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius *= 1.35;
  const own = [mesh];
  // Entfernungsstufen: nah volle Details (Finger, Gesicht), fern einfache Form (gleiches Skelett)
  let shape = mesh;
  if (lod !== "lo") {
    const far = new SkinnedMesh(build("lo"), mesh.material);
    far.bind(skeleton, mesh.bindMatrix);
    far.castShadow = shadows;
    far.boundingSphere = mesh.boundingSphere.clone();
    shape = new LOD();
    shape.addLevel(mesh, 0);
    shape.addLevel(far, lod === "hi" ? 17 : 12, 0.1);
    own.push(far);
  }
  // Ruhehaltung: Arme leicht vom Körper, Ellbogen locker
  armL.rotation.z = -0.07;
  armR.rotation.z = 0.07;
  elbowL.rotation.x = elbowR.rotation.x = -0.12;
  const root = new Group();
  root.add(shape);
  // Kontaktschatten unter den Füßen (nichts schwebt, auch ohne Schattenkarte)
  const blob = contactBlob();
  root.add(blob);

  let tagSprite = null;
  if (name) {
    tagSprite = nameTag(name, tag === "player");
    tagSprite.position.y = 2.18;
    root.add(tagSprite);
  }
  // Kinder: kleiner, Kopf im Verhältnis größer
  const bs = bodyScale(age);
  root.scale.setScalar(scale * bs);
  if (bs < 1) head.scale.setScalar(1 + (1 - bs) * 0.62);
  root.userData = { body, chest, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR, head, torso: mesh, tag: tagSprite, blob, phase: hash(id) % 10, amp: 0, wave: 0, sit: false, t: (hash(id) % 100) / 10, look: 0, own, gait: gaitFor(age, female) };
  return root;
}

// Gangbild je Alter und Geschlecht
const GAITS = {
  // Kleinkind: kurze, schnelle Tippelschritte, Arme zum Ausbalancieren seitlich, Watscheln
  toddler: { cadence: 1.35, stride: 0.55, knee: 0.75, arm: 0.2, armOut: 0.5, sway: 0.1, bob: 1.7, hunch: 0.04 },
  // Kind: federnd, schneller, kräftiger Armschwung
  kid: { cadence: 1.15, stride: 0.95, knee: 1.1, arm: 1.05, armOut: 0.04, sway: 0.025, bob: 1.35, hunch: 0 },
  adult: { cadence: 1, stride: 1, knee: 1, arm: 0.8, armOut: 0, sway: 0, bob: 1, hunch: 0 },
  // Senior/in: langsamer, kleinere Schritte, leicht gebeugt, wenig Armschwung
  senior: { cadence: 0.8, stride: 0.68, knee: 0.72, arm: 0.42, armOut: 0.04, sway: 0.015, bob: 0.55, hunch: 0.13 },
};
export function gaitFor(age = 30, female = false) {
  const base = age < 3 ? GAITS.toddler : age < 14 ? GAITS.kid : age >= 67 ? GAITS.senior : GAITS.adult;
  // Frauen: Hüftschwung, Arme etwas näher am Körper
  return female && age >= 14 ? { ...base, hip: 0.045, arm: base.arm * 0.85, armOut: base.armOut - 0.02 } : { ...base, hip: 0 };
}
// mode: 0 = stehen, 1 = gehen, 2 = rennen
export function animateHumanoid(m, mode, dt) {
  if (m.userData.real) return animateReal(m, mode, dt);
  const u = m.userData;
  const G = u.gait || GAITS.adult;
  u.t += dt;
  const target = mode === 2 ? 0.95 : mode === 1 ? 0.62 : 0;
  u.amp += (target - u.amp) * Math.min(1, dt * 10);
  if (mode) u.phase += dt * (mode === 2 ? 12.5 : 8.2) * G.cadence;
  const k = Math.min(1, dt * 10);
  // Atmen: Brustkorb hebt und weitet sich leicht
  const br = Math.sin(u.t * (mode === 2 ? 4.2 : 1.7));
  if (u.chest) u.chest.scale.set(1 + br * 0.012, 1 + br * 0.006, 1 + br * 0.02);
  if (u.sit) {
    u.legL.rotation.x = u.legR.rotation.x = -1.45;
    u.kneeL.rotation.x = u.kneeR.rotation.x = 1.45;
    u.armL.rotation.x = u.armR.rotation.x = -0.35;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.7;
    u.body.position.y = -0.42;
    u.body.position.x = 0;
    u.head.rotation.y = Math.sin(u.t * 0.35) * 0.25;
    if (u.blob) u.blob.visible = false;
    return;
  }
  if (u.blob) u.blob.visible = true;
  const s = Math.sin(u.phase) * u.amp * G.stride;
  const c = Math.cos(u.phase);
  // Beine: Oberschenkel pendeln, Knie beugen sich in der Schwungphase
  u.legL.rotation.x = s;
  u.legR.rotation.x = -s;
  u.kneeL.rotation.x = (Math.max(0, c) * u.amp * 1.25 + 0.04) * G.knee + G.hunch * 0.3;
  u.kneeR.rotation.x = (Math.max(0, -c) * u.amp * 1.25 + 0.04) * G.knee + G.hunch * 0.3;
  // Arme gegengleich, Ellbogen leicht gebeugt (beim Rennen stärker)
  // im Stand: Arme hängen locker leicht vor dem Körper und schwingen mit dem Atem minimal mit
  const idleA = 1 - Math.min(1, u.amp * 3);
  u.armL.rotation.x = -s * G.arm + idleA * (-0.05 + Math.sin(u.t * 1.7 + 0.6) * 0.04);
  u.armR.rotation.x = s * G.arm + idleA * (-0.05 + Math.sin(u.t * 1.7 + 1.9) * 0.04);
  u.armL.rotation.z += (-(0.07 + G.armOut) - u.armL.rotation.z) * Math.min(1, dt * 8);
  const eb = mode === 2 ? -1.1 : -0.14 - u.amp * 0.35;
  u.elbowL.rotation.x += (eb - Math.max(0, s) * 0.3 - u.elbowL.rotation.x) * k;
  u.elbowR.rotation.x += (eb - Math.max(0, -s) * 0.3 - u.elbowR.rotation.x) * k;
  // Körper: Wippen beim Gehen, im Stand Gewicht verlagern; Becken und Brust drehen gegeneinander
  const idle = 1 - Math.min(1, u.amp * 3);
  u.body.position.y = Math.abs(c) * 0.04 * u.amp * G.bob + Math.sin(u.t * 2.1) * 0.003 * idle;
  u.body.position.x = Math.sin(u.t * 0.55) * 0.016 * idle + Math.sin(u.phase) * u.amp * G.sway * 0.4;
  // Watscheln (Kleinkind) bzw. Hüftschwung
  u.body.rotation.z = Math.sin(u.t * 0.55) * 0.02 * idle + s * 0.03 + Math.sin(u.phase) * u.amp * (G.sway + G.hip);
  u.body.rotation.x = mode === 2 ? 0.14 : G.hunch;
  if (u.chest) u.chest.rotation.x = G.hunch * 0.6;
  u.body.rotation.y = Math.sin(u.phase) * 0.08 * u.amp;
  if (u.chest) u.chest.rotation.y = -Math.sin(u.phase) * 0.13 * u.amp;
  // Kopf: beim Gehen ruhig nach vorn, im Stand gelegentlich umschauen
  const lookY = idle * (Math.sin(u.t * 0.31) * 0.45 + Math.sin(u.t * 0.83) * 0.12);
  u.head.rotation.y += (lookY - u.head.rotation.y) * Math.min(1, dt * 3);
  u.head.rotation.x = mode === 2 ? -0.12 : Math.sin(u.t * 0.47) * 0.05 * idle;
  if (u.wave > 0) {
    u.wave -= dt;
    u.armR.rotation.x = 0;
    u.armR.rotation.z = 2.6;
    u.elbowR.rotation.x = -0.5 + Math.sin(u.t * 14) * 0.35;
  } else u.armR.rotation.z += (0.07 + G.armOut - u.armR.rotation.z) * Math.min(1, dt * 10);
  // Einkaufswagen schieben: beide Arme nach vorn an den Griff, Ellbogen leicht gebeugt
  if (u.push) {
    u.armL.rotation.x = u.armR.rotation.x = -0.95;
    u.armL.rotation.z = -0.12;
    u.armR.rotation.z = 0.12;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.35;
  }
  // Schicht: Kiste vor der Brust tragen (Unterarme waagerecht unter der Kiste)
  if (u.carry) {
    u.armL.rotation.x = u.armR.rotation.x = -0.55;
    u.armL.rotation.z = -0.2;
    u.armR.rotation.z = 0.2;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -1.05;
  }
  // Schicht: anpacken – leicht vorgebeugt, Hände arbeiten abwechselnd, Blick nach unten
  if (u.work && !mode) {
    const w1 = Math.sin(u.t * 6.5), w2 = Math.sin(u.t * 6.5 + 2.2);
    u.armL.rotation.x = -0.85 + w1 * 0.18;
    u.armR.rotation.x = -0.85 + w2 * 0.18;
    u.armL.rotation.z = -0.15;
    u.armR.rotation.z = 0.15;
    u.elbowL.rotation.x = -0.75 + w2 * 0.25;
    u.elbowR.rotation.x = -0.75 + w1 * 0.25;
    u.body.rotation.x = 0.14;
    u.head.rotation.x = 0.3;
  }
  // Senioren schauen beim Gehen etwas mehr nach vorn (Kopf gleicht die Beugung aus)
  if (G.hunch) u.head.rotation.x -= G.hunch * 0.7;
}

export function disposeHumanoid(m) {
  if (m.userData?.real) return disposeReal(m);
  // Geometrie und Skelett gehören der Figur; Material und Schattenfleck sind geteilt
  for (const o of m.userData?.own || []) {
    o.geometry?.dispose();
    o.skeleton?.dispose();
  }
  const t = m.userData?.tag;
  if (t) {
    t.material.map?.dispose();
    t.material.dispose();
  }
  m.traverse?.((o) => {
    if (o.userData?.ownMat) o.material.dispose();
  });
}
