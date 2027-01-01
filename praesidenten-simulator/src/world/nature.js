// =====================================================================
//  3D-Stadt · Natur: Bäume, Büsche, Gras, See-Ufer, Enten
//  • Laubbäume (Eiche, Linde, Birke) mit Stamm, Wurzelansatz, Ästen und
//    vielen unregelmäßigen Blattballen; Nadelbäume mit gezackten Etagen
//  • Wind: Kronen und Grashalme wiegen sich (Vertex-Shader)
//  • 3D-Gras: instanzierte Grasbüschel mit Halm-Textur
//  • See: Schilfbestände (gebogene Blätter, Rohrkolben), Ufersteine, Stockenten mit Ring und Spiegel
//  Alles instanziert: wenige Zeichenaufrufe für hunderte Objekte.
//  Spieleentwickler: Niyadim
// =====================================================================
import { InstancedMesh, Object3D, Mesh, Group, RepeatWrapping, BufferGeometry, MeshDepthMaterial, RGBADepthPacking, IcosahedronGeometry, CylinderGeometry, ConeGeometry, LatheGeometry, SphereGeometry, CapsuleGeometry, PlaneGeometry, BoxGeometry, Vector2, Vector3, Euler, Quaternion, Color, Float32BufferAttribute, CanvasTexture, SRGBColorSpace, DoubleSide } from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { surface } from "./materials.js";
import { pbrSet } from "./pbr.js";
import { rng, coverageMips } from "./textures.js";
import { MODELS } from "./models.js";
import { hasProp, placeProps } from "./props.js";

export const wind = { value: 0 };
const _c = new Color();
function colorize(g, fn) {
  const p = g.attributes.position;
  const arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    fn(_c, p.getX(i), p.getY(i), p.getZ(i), i);
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute("color", new Float32BufferAttribute(arr, 3));
  return g;
}
const strip = (g) => {
  const c = g.index ? g : g;
  for (const k of Object.keys(c.attributes)) if (!["position", "normal", "color", "aC"].includes(k)) c.deleteAttribute(k);
  return c.index ? c.toNonIndexed() : c;
};
const merge = (list) => mergeGeometries(list.map(strip));
// weiche, unregelmäßige Kugel (Blattballen, Stein, Busch)
function lump(r, detail, R, amount = 0.22) {
  let g = new IcosahedronGeometry(r, detail);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g);
  const p = g.attributes.position;
  const a = R() * 10, b = R() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + amount * (Math.sin(x * 3.1 / r + a) * Math.sin(y * 2.7 / r + b) * 0.6 + Math.sin(z * 4.3 / r + a + b) * 0.4 + (R() - 0.5) * 0.35);
    p.setXYZ(i, x * n, y * n, z * n);
  }
  g.computeVertexNormals();
  return g;
}
function trunkGeo(h, r0, r1, seg, flare = 1.5) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const r = r0 + (r1 - r0) * t + (t < 0.12 ? (0.12 - t) * r0 * flare * 4 : 0);
    pts.push(new Vector2(r, t * h));
  }
  pts.push(new Vector2(0.001, h));
  return new LatheGeometry(pts, seg);
}
function branch(len, r, x, y, z, rx, rz, seg) {
  const g = new CylinderGeometry(r * 0.55, r, len, seg);
  g.translate(0, len / 2, 0);
  g.rotateX(rx);
  g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

// Laubtextur: viele einzelne Blätter mit Mittelrippe auf transparentem Grund,
// hell gezeichnet – der Farbton kommt aus den Vertex-Farben der Baumart
let LEAVES = null;
function leafTexture() {
  if (LEAVES) return LEAVES;
  const n = 256;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d");
  const R = rng(4242);
  const tones = ["#f4f8ea", "#e4edd2", "#d3e0bd", "#c3d3ab", "#eef3dc", "#b5c79c"];
  for (let i = 0; i < 90; i++) {
    // Blätter häufen sich zur Mitte, Ecken bleiben frei (keine eckigen Karten)
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * n * 0.42;
    const px = n / 2 + Math.cos(a) * rr, py = n / 2 + Math.sin(a) * rr;
    const len = 22 + R() * 20, wid = len * (0.36 + R() * 0.14);
    x.save();
    x.translate(px, py);
    x.rotate(R() * Math.PI * 2);
    x.fillStyle = tones[(R() * tones.length) | 0];
    x.beginPath();
    x.moveTo(-len / 2, 0);
    x.quadraticCurveTo(0, -wid, len / 2, 0);
    x.quadraticCurveTo(0, wid, -len / 2, 0);
    x.fill();
    x.strokeStyle = "rgba(90,110,60,0.55)";
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(-len / 2 - 3, 0);
    x.lineTo(len / 2 - 2, 0);
    x.stroke();
    x.restore();
  }
  LEAVES = new CanvasTexture(c);
  LEAVES.mipmaps = coverageMips(c, 0.5); // Blätter verschwinden in der Ferne nicht
  LEAVES.generateMipmaps = false;
  LEAVES.colorSpace = SRGBColorSpace;
  LEAVES.anisotropy = 4;
  return LEAVES;
}
// Blattkarten um einen Blattballen: zufällig gedreht, Normalen zeigen kugelförmig
// nach außen (wirkt wie ein voluminöses Blätterdach statt flacher Karten)
const _v = new Vector3(), _q = new Quaternion(), _e = new Euler();
function leafCards(center, rad, count, size, base, R, heightTint) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const g = new PlaneGeometry(size * (0.8 + R() * 0.4), size * (0.8 + R() * 0.4));
    g.applyQuaternion(_q.setFromEuler(_e.set(R() * Math.PI, R() * Math.PI * 2, R() * Math.PI)));
    // auf der Oberfläche des Ballens (oben häufiger)
    _v.set(R() * 2 - 1, R() * 1.6 - 0.5, R() * 2 - 1).normalize().multiplyScalar(rad * (0.78 + R() * 0.36));
    g.translate(center.x + _v.x, center.y + _v.y * 0.85, center.z + _v.z);
    const p = g.attributes.position, nrm = g.attributes.normal;
    const tint = 0.9 + (R() - 0.5) * 0.18;
    for (let j = 0; j < p.count; j++) {
      _v.set(p.getX(j) - center.x, p.getY(j) - center.y + rad * 0.3, p.getZ(j) - center.z).normalize();
      nrm.setXYZ(j, _v.x, _v.y, _v.z);
    }
    parts.push(colorize(g, (col, x, y) => col.copy(base).multiplyScalar(tint * heightTint(y))));
  }
  return parts;
}
// Blattkarten als geschlossene Hülle um einen Ballen (Ziersträucher): jede Karte liegt fast tangential
// zur Oberfläche und zeigt nach außen (nur leicht verkippt), so decken viele kleine Karten den Ballen
// lückenlos ab – zufällig gedrehte Karten stünden oft hochkant und ließen die glatte Kugel durchscheinen
const _n = new Vector3(), _up = new Vector3(0, 0, 1);
function shellCards(center, rad, count, size, base, R, heightTint) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const g = new PlaneGeometry(size * (0.75 + R() * 0.5), size * (0.75 + R() * 0.5));
    g.rotateZ(R() * Math.PI * 2);
    // Richtung gleichmäßig auf der Kugel, unten (Boden) ausgelassen
    const y = -0.35 + R() * 1.35, a = R() * Math.PI * 2, rr = Math.sqrt(Math.max(0, 1 - y * y));
    _n.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
    _v.copy(_n).add(new Vector3(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(0.9)).normalize();
    g.applyQuaternion(_q.setFromUnitVectors(_up, _v));
    const d = rad * (0.9 + R() * 0.18);
    g.translate(center.x + _n.x * d, center.y + _n.y * d * 0.85, center.z + _n.z * d);
    const p = g.attributes.position, nrm = g.attributes.normal;
    const tint = 0.88 + (R() - 0.5) * 0.24;
    for (let j = 0; j < p.count; j++) {
      _v.set(p.getX(j) - center.x, p.getY(j) - center.y + rad * 0.3, p.getZ(j) - center.z).normalize();
      nrm.setXYZ(j, _v.x, _v.y, _v.z);
    }
    parts.push(colorize(g, (col, x, yy) => col.copy(base).multiplyScalar(tint * heightTint(yy))));
  }
  return parts;
}
// Nadelzweig-Textur: Mittelzweig, beidseitig dichte Nadeln, zur Spitze schmaler
let NEEDLES = null;
function needleTexture() {
  if (NEEDLES) return NEEDLES;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const x = c.getContext("2d");
  const R = rng(777);
  const tones = ["#e9f1de", "#d6e4c6", "#c4d6b2", "#f2f6ea"];
  const twig = (x0, y0, x1, y1, w) => {
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    for (let t = 0; t < len; t += 2.2) {
      const k = 1 - t / len;
      const px = x0 + ux * t, py = y0 + uy * t;
      for (const sd of [-1, 1]) {
        const nl = (6 + R() * 6) * (0.45 + k * 0.7) * w;
        const ang = Math.atan2(uy, ux) + sd * (0.75 + R() * 0.3);
        x.strokeStyle = tones[(R() * tones.length) | 0];
        x.lineWidth = 1.3;
        x.beginPath();
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(ang) * nl, py + Math.sin(ang) * nl);
        x.stroke();
      }
    }
    x.strokeStyle = "#8a7a5a";
    x.lineWidth = 2 * w;
    x.beginPath();
    x.moveTo(x0, y0);
    x.lineTo(x1, y1);
    x.stroke();
  };
  twig(64, 254, 64, 8, 1.2);
  for (let i = 0; i < 6; i++) {
    const y0 = 220 - i * 34, sd = i % 2 ? 1 : -1;
    twig(64, y0, 64 + sd * (34 - i * 3), y0 - 40, 0.8);
  }
  NEEDLES = new CanvasTexture(c);
  NEEDLES.colorSpace = SRGBColorSpace;
  NEEDLES.anisotropy = 4;
  return NEEDLES;
}
// Ballen-Mittelpunkt je Vertex (für den aufgeblasenen Schatten)
function centerAttr(g, fn) {
  const p = g.attributes.position;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i));
    a[i * 3] = c[0];
    a[i * 3 + 1] = c[1];
    a[i * 3 + 2] = c[2];
  }
  g.setAttribute("aC", new Float32BufferAttribute(a, 3));
  return g;
}
// Schatten der Krone: die (kleineren, sichtbaren) Blattballen werden nur im
// Schatten-Durchgang um ihren Mittelpunkt vergrößert – so entspricht der Schatten
// der ganzen Krone samt Blattkarten, ohne dass die teuren Karten Schatten werfen
const DEPTH = {};
function crownDepth(k) {
  if (DEPTH[k]) return DEPTH[k];
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aC;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\ntransformed = aC + (transformed - aC) * ${k.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => "krone" + k;
  return (DEPTH[k] = m);
}
const keepUV = (g) => {
  for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color", "uv"].includes(k)) g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};

// Baumvarianten je Detailstufe: { bark, leaves } in Baum-Einheiten (Höhe ~6 m)
const TREES = {};
function treeVariants(lod) {
  if (TREES[lod]) return TREES[lod];
  const seg = lod === "hi" ? 9 : lod === "mid" ? 7 : 5;
  // Blattballen grob (Volumen und Schatten), die Blattkarten geben die Kontur
  const det = 1;
  const nCards = lod === "hi" ? 22 : lod === "mid" ? 12 : 0;
  const out = [];
  const kinds = [
    { name: "eiche", h: 2.6, r0: 0.24, r1: 0.16, bark: "#5b4330", leaf: ["#3f6e2e", "#4f7f35", "#5d8c3c"], clusters: 11, spread: 1.9, top: 5.2, rad: [0.9, 1.35] },
    { name: "linde", h: 2.3, r0: 0.2, r1: 0.14, bark: "#665041", leaf: ["#4c8a3a", "#5c9a44", "#6aa84c"], clusters: 9, spread: 1.5, top: 5.6, rad: [1.0, 1.4] },
    { name: "birke", h: 3.4, r0: 0.13, r1: 0.08, bark: "#e6e2d8", leaf: ["#7aa84e", "#8cb85a", "#6d9a44"], clusters: 8, spread: 1.05, top: 6.2, rad: [0.6, 0.95] },
  ];
  kinds.forEach((k, vi) => {
    const R = rng(77 + vi * 13);
    const bark = [];
    const t = trunkGeo(k.h + 0.6, k.r0, k.r1, seg);
    bark.push(colorize(t, (c, x, y) => (k.name === "birke" && Math.sin(y * 9 + x * 20) > 0.75 ? c.set("#2c2a26") : c.set(k.bark).multiplyScalar(0.85 + (y / 6) * 0.3))));
    // Hauptäste
    const nb = lod === "lo" ? 2 : 4;
    const tips = [];
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + R();
      const len = 1.6 + R() * 0.8, rx = Math.sin(a) * 0.7, rz = Math.cos(a) * 0.7;
      const bg = branch(len, k.r1 * (k.name === "birke" ? 0.6 : 0.9), 0, k.h * 0.85, 0, rx, rz, Math.max(4, seg - 3));
      bark.push(colorize(bg, (c) => c.set(k.bark)));
      // Astspitze (für einen Blattballen, damit kein Ast kahl herausragt)
      tips.push(new Vector3(0, len * 0.92, 0).applyEuler(_e.set(rx, 0, 0)).applyEuler(new Euler(0, 0, rz)).add(new Vector3(0, k.h * 0.85, 0)));
    }
    const leaves = [], cards = [];
    const hT = (yy) => 0.7 + Math.max(0, Math.min(1, (yy - k.h) / (k.top - k.h + 1))) * 0.55;
    for (let i = 0; i < k.clusters + tips.length; i++) {
      let a = R() * Math.PI * 2, rr = R() * k.spread;
      let y = k.h + 0.8 + R() * (k.top - k.h - 0.8);
      const rad = k.rad[0] + R() * (k.rad[1] - k.rad[0]);
      if (i >= k.clusters) {
        const tp = tips[i - k.clusters];
        a = Math.atan2(tp.z, tp.x);
        rr = Math.hypot(tp.x, tp.z);
        y = tp.y + rad * 0.2;
      }
      // mit Blattkarten etwas kleiner und dunkler (Innenschatten der Krone)
      const g = lump(rad * (nCards ? 0.7 : 1), det, R, 0.28);
      g.scale(1, 0.82, 1);
      g.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
      const cc = [Math.cos(a) * rr, y, Math.sin(a) * rr];
      centerAttr(g, () => cc);
      const base = new Color(k.leaf[i % k.leaf.length]);
      const inner = nCards ? 0.62 : 1;
      leaves.push(colorize(g, (c, x, yy) => c.copy(base).multiplyScalar((hT(yy) + (R() - 0.5) * 0.08) * inner)));
      if (nCards) cards.push(...leafCards(new Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr), rad, nCards, rad * 1.05, base, R, hT));
    }
    out.push({ bark: merge(bark), leaves: merge(leaves), cards: cards.length ? mergeGeometries(cards.map(keepUV)) : null, grow: nCards ? 1.38 : 1 });
  });
  // Nadelbaum: gezackte Etagen
  {
    const R = rng(991);
    const bark = [colorize(trunkGeo(2.2, 0.2, 0.08, seg, 0.8), (c) => c.set("#4e3a28"))];
    const leaves = [], cards = [];
    const nTw = lod === "hi" ? 16 : lod === "mid" ? 10 : 0;
    for (let i = 0; i < 5; i++) {
      const rad = (1.7 - i * 0.3) * (nTw ? 0.86 : 1), hh = 1.6 - i * 0.12;
      const cone = new ConeGeometry(rad, hh, lod === "lo" ? 8 : 14, 2, true);
      const p = cone.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j), z = p.getZ(j), y = p.getY(j);
        const ang = Math.atan2(z, x);
        const k = y < -hh / 2 + 0.01 ? 1 + 0.14 * Math.sin(ang * 7 + i) : 1;
        p.setXYZ(j, x * k, y - (y < -hh / 2 + 0.01 ? 0.12 * Math.abs(Math.sin(ang * 3.5)) : 0), z * k);
      }
      cone.computeVertexNormals();
      cone.translate(0, 1.7 + i * 0.95 + hh / 2, 0);
      centerAttr(cone, (x, y) => [0, y, 0]);
      leaves.push(colorize(cone, (c, x, y) => c.set("#2d5c38").multiplyScalar((0.75 + ((y - 1.5) / 6) * 0.45 + (R() - 0.5) * 0.06) * (nTw ? 0.6 : 1))));
      // hängende Nadelzweige rund um die Etage
      const Lr = rad / 0.86 * 1.02;
      for (let j = 0; j < nTw; j++) {
        const tw = new PlaneGeometry(Lr * 0.55, Lr);
        tw.rotateX(-Math.PI / 2);
        tw.translate(0, 0, -Lr / 2);
        tw.rotateX(-0.32 - R() * 0.25);
        tw.rotateY((j / nTw) * Math.PI * 2 + i * 0.7 + R() * 0.3);
        const ty = 1.7 + i * 0.95 + hh * (0.25 + R() * 0.35);
        tw.translate(0, ty, 0);
        const tint = 0.85 + R() * 0.2;
        const p = tw.attributes.position, nrm = tw.attributes.normal;
        for (let q2 = 0; q2 < p.count; q2++) {
          _v.set(p.getX(q2), 0.8, p.getZ(q2)).normalize();
          nrm.setXYZ(q2, _v.x, _v.y, _v.z);
        }
        cards.push(colorize(tw, (c, x, y) => c.set("#3a6b40").multiplyScalar(tint * (0.8 + ((y - 1.5) / 6) * 0.4))));
      }
    }
    out.push({ bark: merge(bark), leaves: merge(leaves), cards: cards.length ? mergeGeometries(cards.map(keepUV)) : null, needles: true, grow: nTw ? 1.18 : 1 });
  }
  TREES[lod] = out;
  return out;
}

// Wind im Vertex-Shader: Kronen/Halme schwingen, Stamm bleibt fest
function windy(mat, startY, amount) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float wk = max(0.0, position.y - ${startY.toFixed(2)}) * ${amount.toFixed(3)};
        transformed.x += sin(uWind * 1.3 + ip.x * 0.21 + ip.z * 0.13) * wk;
        transformed.z += cos(uWind * 1.1 + ip.x * 0.17) * wk * 0.7;`
      );
  };
  mat.customProgramCacheKey = () => "wind" + startY + amount;
  return mat;
}

// Blattballen ohne Kugel-Look: Helligkeit und Normalen im Shader mit Rauschen in
// Blattgröße aufbrechen – das Innere der Krone wirkt wie dichtes Laub statt glatter Bälle
function foliage(mat, scale = 7) {
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : "";
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFolP;").replace("#include <project_vertex>", `#include <project_vertex>\nvFolP = transformed * ${scale.toFixed(1)};`);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vFolP;
        float folH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float folN(vec3 p) {
          vec3 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(folH(i), folH(i + vec3(1, 0, 0)), f.x), mix(folH(i + vec3(0, 1, 0)), folH(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(folH(i + vec3(0, 0, 1)), folH(i + vec3(1, 0, 1)), f.x), mix(folH(i + vec3(0, 1, 1)), folH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float fo = folN(vFolP) * 0.6 + folN(vFolP * 2.3 + 5.0) * 0.4;
        diffuseColor.rgb *= 0.5 + fo * 0.85;`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        vec3 fd = vec3(folN(vFolP * 1.7 + 3.1), folN(vFolP * 1.7 + 7.7), folN(vFolP * 1.7 + 1.3)) - 0.5;
        normal = normalize(normal + fd * 1.1);`
      );
  };
  mat.customProgramCacheKey = () => key + "-laub" + scale;
  return mat;
}

// pts: [x, z, scale, rand]
export function buildForest(group, pts, q) {
  if (MODELS.trees && q.name !== "niedrig") return buildModelForest(group, pts, q);
  paintedForest(group, pts, q, q.name === "hoch" ? "hi" : q.name === "mittel" ? "mid" : "lo", q.shadows);
}
// Gebaute Bäume (Stamm, Äste, Blattballen und Blattkarten). Auch für den Stadtrand (seit 2.7):
// dort ohne Schatten und mit eigenen Materialien, die outskirts.js nachts abdunkelt.
export function paintedTreeMats(q) {
  const barkMat = surface("#ffffff", { vertexColors: true, roughness: 0.95, ...(q.name !== "niedrig" ? { normalMap: pbrSet("wood", 256).normalMap } : {}) });
  const leafMat = surface("#ffffff", { vertexColors: true, roughness: 0.82 });
  if (q.name !== "niedrig") foliage(windy(leafMat, 2.0, 0.035));
  const cardMat = surface("#ffffff", { vertexColors: true, map: leafTexture(), alphaTest: 0.5, side: DoubleSide, roughness: 0.75 });
  if (q.name !== "niedrig") windy(cardMat, 2.0, 0.035);
  const needleMat = surface("#ffffff", { vertexColors: true, map: needleTexture(), alphaTest: 0.45, side: DoubleSide, roughness: 0.8 });
  if (q.name !== "niedrig") windy(needleMat, 2.0, 0.02);
  return { barkMat, leafMat, cardMat, needleMat };
}
export function paintedForest(group, pts, q, lod, shadows, mats = paintedTreeMats(q), tag = null) {
  const V = treeVariants(lod);
  const { barkMat, leafMat, cardMat, needleMat } = mats;
  const made = [];
  const groups = V.map(() => []);
  for (const p of pts) groups[p[3] < 0.22 ? 3 : Math.floor((p[3] - 0.22) / 0.26) % 3].push(p);
  const o = new Object3D();
  groups.forEach((list, vi) => {
    if (!list.length) return;
    for (const [geo, mat] of [[V[vi].bark, barkMat], [V[vi].leaves, leafMat], [V[vi].cards, V[vi].needles ? needleMat : cardMat]]) {
      if (!geo) continue;
      const m = new InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, s, r], i) => {
        o.position.set(x, 0, z);
        o.rotation.set(0, r * 40, 0);
        o.scale.set(s, s * (0.92 + (r * 7) % 0.2), s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      // Karten werfen keine Schatten (teuer); die Ballen übernehmen das, vergrößert
      m.castShadow = shadows && geo !== V[vi].cards;
      m.receiveShadow = shadows && mat !== barkMat;
      if (shadows && geo === V[vi].leaves && V[vi].grow > 1) m.customDepthMaterial = crownDepth(V[vi].grow);
      m.computeBoundingSphere();
      if (tag) m.userData.outskirts = tag;
      group.add(m);
      made.push(m);
    }
  });
  return made;
}

// Echte Bäume (ez-tree, MIT; vorbereitet mit tools/models/make_models.mjs): Eiche, Esche,
// Pappel und Kiefer mit Rinden- und Blatttextur. „Mittel“ nimmt die leichtere Stufe (_lo).
const MODEL_TREES = ["eiche", "esche", "pappel", "kiefer"];
let modelTreeMats = null;
function treeMats() {
  if (modelTreeMats) return modelTreeMats;
  modelTreeMats = {};
  for (const id of MODEL_TREES) {
    const bark = MODELS.trees[id + "_rinde"].material, leaf = MODELS.trees[id + "_laub"].material;
    bark.roughness = 0.92;
    bark.metalness = 0;
    leaf.roughness = 0.78;
    leaf.metalness = 0;
    leaf.side = DoubleSide;
    leaf.alphaTest = 0.5;
    windy(leaf, 2.2, 0.03);
    modelTreeMats[id] = { bark, leaf };
  }
  return modelTreeMats;
}
// Die Stadt wird in Felder (40 m) geteilt: Bäume außerhalb des Blickfelds (und des
// Schattenbereichs) zeichnet die Grafikkarte dann gar nicht erst.
const TREE_CELL = 40;
function buildModelForest(group, pts, q) {
  const lo = q.name === "hoch" ? "" : "_lo";
  const M = treeMats();
  // gleiche Aufteilung wie bei den gebauten Bäumen: p[3] < 0.22 Nadelbaum, sonst drei Laubbäume
  const cells = new Map();
  for (const p of pts) {
    const vi = p[3] < 0.22 ? 3 : Math.floor((p[3] - 0.22) / 0.26) % 3;
    const key = vi + ":" + Math.floor(p[0] / TREE_CELL) + ":" + Math.floor(p[1] / TREE_CELL);
    if (!cells.has(key)) cells.set(key, { vi, list: [] });
    cells.get(key).list.push(p);
  }
  const o = new Object3D();
  for (const { vi, list } of cells.values()) {
    const id = MODEL_TREES[vi];
    for (const part of ["rinde", "laub"]) {
      const src = MODELS.trees[id + "_" + part + lo];
      const m = new InstancedMesh(src.geometry, part === "laub" ? M[id].leaf : M[id].bark, list.length);
      list.forEach(([x, z, s, r], i) => {
        const k = s * 0.85;
        o.position.set(x, 0, z);
        o.rotation.set(0, r * 40, 0);
        o.scale.set(k, k * (0.92 + (r * 7) % 0.2), k);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.computeBoundingSphere();
      // Kronen werfen Schatten; Stämme nur auf „Hoch“ (spart auf Handys viel)
      m.castShadow = q.shadows && (part === "laub" || q.name === "hoch");
      m.receiveShadow = q.shadows;
      group.add(m);
    }
  }
}

// Büsche aus mehreren Blattballen
export function buildBushField(group, pts, q) {
  const lod = q.name === "niedrig" ? 1 : 2;
  const R = rng(5150);
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const g = lump(0.42 + R() * 0.22, lod, R, 0.3);
    g.translate((R() - 0.5) * 0.9, 0.35 + R() * 0.2, (R() - 0.5) * 0.9);
    const base = new Color(["#3d6e33", "#477c3a", "#35622d"][i % 3]);
    parts.push(colorize(g, (c, x, y) => c.copy(base).multiplyScalar(0.72 + y * 0.45)));
  }
  const meshes = [];
  // Blattkarten auf den Ballen (Hoch/Mittel); die Ballen werden dann dunkler (Innenschatten).
  // Seit 2.8 dicht belaubt: früher saßen nur 6–10 große Karten auf jedem Ballen, dazwischen sah man
  // die glatte grüne Kugel. Jetzt bedecken viele kleinere Blattbüschel die ganze Oberfläche und stehen
  // etwas über den Rand hinaus, die Ballen dahinter sind fast schwarz-grün wie das Innere eines Strauchs.
  if (q.name !== "niedrig") {
    const R2 = rng(5151);
    const cards = [];
    const hi = q.name === "hoch";
    parts.forEach((g, i) => {
      g.computeBoundingSphere();
      const bs = g.boundingSphere;
      const base = new Color(["#4a7d3b", "#558a42", "#40702f"][i % 3]);
      // äußere Hülle: viele kleine Blattbüschel, fast anliegend; darüber wenige abstehende Triebe
      cards.push(...shellCards(bs.center.clone(), bs.radius, hi ? 70 : 36, bs.radius * 0.5, base, R2, (y) => 0.74 + y * 0.42));
      cards.push(...leafCards(bs.center.clone(), bs.radius * 0.95, hi ? 8 : 4, bs.radius * 0.6, base, R2, (y) => 0.8 + y * 0.35));
      const col = g.attributes.color;
      for (let j = 0; j < col.count; j++) col.setXYZ(j, col.getX(j) * 0.42, col.getY(j) * 0.42, col.getZ(j) * 0.42);
    });
    const cmat = windy(surface("#ffffff", { vertexColors: true, map: leafTexture(), alphaTest: 0.5, side: DoubleSide, roughness: 0.75 }), 0.4, 0.03);
    meshes.push(new InstancedMesh(mergeGeometries(cards.map(keepUV)), cmat, pts.length));
  }
  const mat = surface("#ffffff", { vertexColors: true, roughness: 0.85 });
  if (q.name !== "niedrig") foliage(windy(mat, 0.4, 0.03), 16);
  meshes.push(new InstancedMesh(merge(parts), mat, pts.length));
  const o = new Object3D();
  pts.forEach(([x, z, s], i) => {
    o.position.set(x, 0, z);
    o.scale.set(1.3 * s, 0.95 * s, 1.3 * s);
    o.rotation.set(0, i * 1.7, 0);
    o.updateMatrix();
    for (const m of meshes) m.setMatrixAt(i, o.matrix);
  });
  meshes.forEach((m, i) => {
    m.castShadow = q.shadows && i === meshes.length - 1;
    m.receiveShadow = q.shadows;
    group.add(m);
  });
}

// 3D-Gras: Büschel aus gekreuzten Halm-Karten
let BLADES = null;
function bladeTexture() {
  if (BLADES) return BLADES;
  // seit 2.7: 256 px, dünne gebogene Halme, gedämpftes Grün wie der Rasen, einzelne trockene Spitzen
  const N = 256;
  const c = document.createElement("canvas");
  c.width = N;
  c.height = N;
  const x = c.getContext("2d");
  const R = rng(3);
  const tips = ["#6f8c47", "#7b9450", "#5f7f3d", "#86995a", "#688a43", "#9a9a62"];
  // seit E40: Büschel als Kuppel (Mitte hoch, Rand kurz und nach außen geneigt) statt gerader Kamm;
  // Grundfarbe nah am Rasen darunter, damit der Büschel aus dem Rasen wächst statt dunkel darauf zu stehen
  for (let i = 0; i < 190; i++) {
    // hinten (zuerst gemalt) etwas dunkler, vorne heller: Tiefe im Büschel
    const back = i < 70, u = R() * 2 - 1, bx = N / 2 + u * (N / 2 - 12), dome = Math.sqrt(1 - u * u);
    const h = (0.14 + 0.8 * dome * (0.5 + R() * 0.5)) * N, lean = (u * 0.42 + (R() - 0.5) * 0.3) * h, w = 1.2 + R() * 1.3;
    const g = x.createLinearGradient(0, N, 0, N - h);
    g.addColorStop(0, back ? "#34492a" : "#415a2f");
    g.addColorStop(0.45, back ? "#4d6a33" : "#5e7c3b");
    g.addColorStop(1, R() < 0.12 ? tips[5] : tips[(R() * 5) | 0]);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(bx - w, N);
    x.quadraticCurveTo(bx + lean * 0.25 - w * 0.6, N - h * 0.55, bx + lean, N - h);
    x.quadraticCurveTo(bx + lean * 0.25 + w * 0.6, N - h * 0.55, bx + w, N);
    x.fill();
  }
  BLADES = new CanvasTexture(c);
  BLADES.mipmaps = coverageMips(c, 0.4);
  BLADES.generateMipmaps = false;
  BLADES.colorSpace = SRGBColorSpace;
  BLADES.anisotropy = 4;
  return BLADES;
}
export function buildGrass(group, q, isFree) {
  const count = q.name === "hoch" ? 5600 : q.name === "mittel" ? 2400 : 0;
  if (!count) return null;
  const R = rng(808);
  const planes = [];
  for (let i = 0; i < 3; i++) {
    // Vorder- und Rückseite als eigene Flächen: beide mit fast senkrecht nach oben zeigenden
    // Normalen, damit der Büschel wie der Rasen beleuchtet wird (keine schwarzen Seiten im Gegenlicht)
    for (const side of [1, -1]) {
      const p = new PlaneGeometry(0.6, 0.42);
      // 3 cm im Boden: keine gerade Unterkante, die Halme wachsen aus dem Rasen
      p.translate(0, 0.18, 0);
      if (side < 0) p.rotateY(Math.PI);
      p.rotateY((i / 3) * Math.PI);
      const n = p.attributes.normal;
      for (let k = 0; k < n.count; k++) {
        const v = new Vector3(n.getX(k) * 0.35, 1, n.getZ(k) * 0.35).normalize();
        n.setXYZ(k, v.x, v.y, v.z);
      }
      planes.push(p);
    }
  }
  const geo = mergeGeometries(planes);
  // mit Normalen nach oben bekommen die Halme volles Sonnenlicht: etwas gedämpft, damit sie zum Rasen passen
  const mat = surface("#e3e3e3", { map: bladeTexture(), alphaTest: 0.4, roughness: 0.9 });
  // mit Kantenglättung weiche Halmränder statt Treppenstufen
  if (q.aa) mat.alphaToCoverage = true;
  windy(mat, 0.05, 0.12);
  const pts = [];
  for (let tries = 0; pts.length < count && tries < count * 6; tries++) {
    const park = tries % 3 !== 0;
    const x = (R() * 2 - 1) * 78, z = park ? 44 + R() * 34 : (R() * 2 - 1) * 78;
    if (isFree(x, z)) pts.push([x, z]);
  }
  const m = new InstancedMesh(geo, mat, pts.length);
  const o = new Object3D();
  pts.forEach(([x, z], i) => {
    const s = 0.7 + R() * 0.7;
    o.position.set(x, 0.0, z);
    o.rotation.set(0, R() * 6.3, 0);
    o.scale.set(s, s * (0.8 + R() * 0.5), s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.receiveShadow = q.shadows;
  group.add(m);
  return m;
}

// Ein Schilfblatt als gebogenes, spitz zulaufendes Band (wie Rohrkolben-Blätter):
// steigt fast senkrecht auf und neigt sich oben nach außen, leicht verdreht.
function reedLeaf(R, h, segs, dry) {
  const phi = R() * Math.PI * 2, tilt = 0.04 + R() * 0.12, curl = 0.1 + R() * 0.45 * (dry ? 1.8 : 1);
  const w0 = 0.018 + R() * 0.014, twist = (R() - 0.5) * 1.4;
  const ox = (R() - 0.5) * 0.22, oz = (R() - 0.5) * 0.22;
  const out = [Math.cos(phi), Math.sin(phi)];
  const yellow = !dry && R() < 0.35;
  const cBase = new Color(dry ? "#7d6b45" : "#2f4a22"), cMid = new Color(dry ? "#a8925f" : "#56753a"), cTip = new Color(dry ? "#c6b07c" : yellow ? "#a7a05a" : "#7d9450");
  const pts = [], cols = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const reach = (tilt * t + curl * t * t) * h;
    const y = h * t * (1 - 0.32 * curl * t * t);
    const cx = ox + out[0] * reach, cz = oz + out[1] * reach;
    const w = w0 * Math.pow(1 - t, 0.75) + 0.0015;
    const a = phi + Math.PI / 2 + twist * t;
    const sx = Math.cos(a) * w, sz = Math.sin(a) * w;
    pts.push([cx - sx, y, cz - sz], [cx + sx, y, cz + sz]);
    const c = t < 0.5 ? cBase.clone().lerp(cMid, t * 2) : cMid.clone().lerp(cTip, (t - 0.5) * 2);
    const v = 0.88 + R() * 0.18;
    cols.push(c.clone().multiplyScalar(v * 0.9), c.clone().multiplyScalar(v));
  }
  const pos = [], col = [];
  const tri = (i, j, k) => {
    for (const n of [i, j, k]) {
      pos.push(...pts[n]);
      col.push(cols[n].r, cols[n].g, cols[n].b);
    }
  };
  for (let k = 0; k < segs; k++) {
    const a = k * 2, b = a + 1, c = a + 2, d = a + 3;
    tri(a, c, b);
    tri(b, c, d);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
// Rohrkolben: dünner Stängel, samtbrauner Kolben genau darauf, darüber die dünne Spitze
function reedSpike(R, h, sides) {
  const parts = [];
  const st = new CylinderGeometry(0.0045, 0.008, h, sides);
  st.translate(0, h / 2, 0);
  parts.push(colorize(st, (c, x, y) => c.set("#4d6a30").lerp(new Color("#8f9a5a"), y / h)));
  const hl = 0.15 + R() * 0.07, hr = 0.016 + R() * 0.006;
  const head = new CapsuleGeometry(hr, hl, 2, sides + 2);
  head.translate(0, h - 0.16 - hl / 2, 0);
  const brown = new Color(R() < 0.3 ? "#5b3a22" : "#4a2e1b");
  parts.push(colorize(head, (c, x, y, z) => c.copy(brown).multiplyScalar(0.82 + 0.3 * Math.abs(Math.sin(y * 90 + x * 40 + z * 31)))));
  const tip = new CylinderGeometry(0.0012, 0.0028, 0.15, 3);
  tip.translate(0, h - 0.16 + hr * 0.6 + 0.075, 0);
  parts.push(colorize(tip, (c) => c.set("#7a6a48")));
  const g = merge(parts);
  const lean = (R() - 0.5) * 0.12;
  g.rotateZ(lean);
  g.rotateY(R() * 6.3);
  g.translate((R() - 0.5) * 0.18, 0, (R() - 0.5) * 0.18);
  return g;
}

// Ufer: Schilf in dichten Beständen, Steine
export function buildShore(group, q, lake) {
  const R = rng(1212);
  const lod = q.name === "niedrig" ? 0 : 1;
  // ein Horst: viele gebogene Blätter, einige trockene vom Vorjahr, zwei bis drei Kolben
  const reedParts = [];
  const nLeaf = lod ? 15 : 6, segs = lod ? 6 : 3;
  for (let i = 0; i < nLeaf; i++) reedParts.push(reedLeaf(R, 1.05 + R() * 0.85, segs, i % 5 === 4));
  for (let i = 0; i < (lod ? 2 : 1); i++) reedParts.push(reedSpike(R, 1.35 + R() * 0.55, lod ? 5 : 3));
  const reedGeo = merge(reedParts);
  const reedMat = surface("#ffffff", { vertexColors: true, roughness: 0.8, side: DoubleSide });
  if (q.name !== "niedrig") windy(reedMat, 0.35, 0.05);
  // Schilf wächst in Beständen: dichte Gruppen im flachen Wasser, dazwischen freies Ufer
  const reedPts = [];
  const patches = lod ? 12 : 7;
  for (let p = 0, tries = 0; p < patches && tries < 80; tries++) {
    const a0 = R() * Math.PI * 2;
    if (Math.sin(a0 * 3) < -0.3) continue; // Lücken für den Steg / freie Ufer
    p++;
    const n = (lod ? 4 : 3) + Math.floor(R() * (lod ? 6 : 3)), spread = 0.06 + R() * 0.09;
    for (let k = 0; k < n; k++) {
      const a = a0 + (R() - 0.5) * 2 * spread;
      const r = lake.r - 0.9 + R() * 1.3;
      reedPts.push([lake.x + Math.cos(a) * r, lake.z + Math.sin(a) * r]);
    }
  }
  const reeds = new InstancedMesh(reedGeo, reedMat, reedPts.length);
  const o = new Object3D();
  reedPts.forEach(([x, z], i) => {
    o.position.set(x, 0.02, z);
    o.rotation.set(0, R() * 6.3, 0);
    const s = 0.75 + R() * 0.45;
    o.scale.set(s, s * (0.9 + R() * 0.2), s);
    o.updateMatrix();
    reeds.setMatrixAt(i, o.matrix);
  });
  reeds.castShadow = q.shadows;
  group.add(reeds);
  // Ufersteine: ab „Mittel“ der echte Felsen (Fotoscan, Poly Haven, CC0) in vielen Größen
  if (hasProp("felsen")) {
    const pts = [];
    for (let i = 0; i < 70; i++) {
      const a = R() * Math.PI * 2, r = lake.r + 0.2 + R() * 1.3;
      const s = (0.4 + R() * 0.9) * 0.32;
      pts.push([lake.x + Math.cos(a) * r, lake.z + Math.sin(a) * r, R() * 6.28, s, 0.04 - s * 0.18]);
    }
    placeProps(group, "felsen", pts, { cast: q.shadows, receive: q.shadows });
    return;
  }
  const stoneGeo = lump(0.35, lod ? 2 : 1, R, 0.35);
  const stones = new InstancedMesh(stoneGeo, surface("#8c877d", { roughness: 0.9, ...(q.name !== "niedrig" ? { normalMap: pbrSet("concrete", 256).normalMap } : {}) }), 70);
  for (let i = 0; i < 70; i++) {
    const a = R() * Math.PI * 2, r = lake.r + 0.2 + R() * 1.3;
    const s = 0.4 + R() * 0.9;
    o.position.set(lake.x + Math.cos(a) * r, 0.04, lake.z + Math.sin(a) * r);
    o.rotation.set(R(), R() * 6, R());
    o.scale.set(s, s * 0.55, s * (0.8 + R() * 0.4));
    o.updateMatrix();
    stones.setMatrixAt(i, o.matrix);
  }
  stones.castShadow = stones.receiveShadow = q.shadows;
  group.add(stones);
}

// Stockente: eigene Datei (duck.js) mit geformtem Körper und Gefieder
export { makeDuck } from "./duck.js";

// Waldrand am Horizont: zwei Ringbänder, deren Oberkante die Kronen-Silhouette
// als Geometrie formt (undurchsichtig, kein Alpha-Test – günstig für Handys).
// Das äußere Band ist heller und bläulicher (Luftperspektive), Nebel tut den Rest.
// Waldrand am Horizont: einzelne Laubkronen (aus vielen Laubballen, Licht von oben links) und
// vereinzelte Nadelbäume als ausgeschnittene Silhouette (alphaTest) statt einer gezackten
// Pappkante. Ferne Reihe heller und bläulicher (Luftperspektive). Nahtlos wiederholbar.
function treelineTexture(seed, far) {
  const W = 1024, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const R = rng(seed);
  const pal = far
    ? { dark: [92, 116, 104], mid: [118, 142, 124], lite: [150, 170, 148], fir: [84, 108, 100] }
    : { dark: [40, 64, 38], mid: [62, 94, 52], lite: [92, 124, 72], fir: [34, 58, 40] };
  const col = (a, k, j = 0) => `rgb(${a.map((v) => Math.max(0, Math.min(255, Math.round(v * k + j)))).join(",")})`;
  // wrap: Formen an der Naht doppelt zeichnen
  const blob = (cx, cy, rx, ry, fill) => {
    x.fillStyle = fill;
    for (const off of [-W, 0, W]) {
      x.beginPath();
      x.ellipse(cx + off, cy, rx, ry, 0, 0, Math.PI * 2);
      x.fill();
    }
  };
  // Unterholz/Stammzone als dunkler Sockel
  x.fillStyle = col(pal.dark, 0.62);
  x.fillRect(0, H * 0.62, W, H);
  // Bäume von hinten (klein, hoch) nach vorn
  const trees = [];
  for (let px = 0; px < W; px += 14 + R() * 26) trees.push({ px, fir: R() < 0.16, top: 0.08 + R() * 0.4, k: 0.85 + R() * 0.3 });
  trees.sort((a, b) => a.top - b.top);
  for (const t of trees) {
    const top = t.top * H;
    if (t.fir) {
      // Nadelbaum: schlanke, gestufte Spitze
      const w = 22 + R() * 14;
      x.fillStyle = col(pal.fir, t.k);
      for (const off of [-W, 0, W]) {
        x.beginPath();
        x.moveTo(t.px + off, top);
        for (let s = 1; s <= 6; s++) {
          const y = top + (s / 6) * (H * 0.7 - top);
          const hw = (s / 6) * w;
          x.lineTo(t.px + off + hw, y);
          x.lineTo(t.px + off + hw * 0.55, y);
        }
        for (let s = 6; s >= 1; s--) {
          const y = top + (s / 6) * (H * 0.7 - top);
          const hw = (s / 6) * w;
          x.lineTo(t.px + off - hw * 0.55, y);
          x.lineTo(t.px + off - hw, y);
        }
        x.closePath();
        x.fill();
      }
      continue;
    }
    // Laubkrone: Grundform + Laubballen am Rand (gewellte Kontur), danach Licht und Schatten
    const rw = 26 + R() * 30, rh = Math.max(30, (H * 0.66 - top) * 0.62);
    const cx = t.px, cy = top + rh;
    blob(cx, cy, rw, rh, col(pal.mid, t.k * 0.86));
    for (const off of [-W, 0, W]) x.fillRect(cx + off - rw * 0.9, cy, rw * 1.8, H - cy);
    for (let i = 0; i < 16; i++) {
      const a = Math.PI * (1.05 + R() * 0.9);
      const rr = rw * (0.22 + R() * 0.22);
      blob(cx + Math.cos(a) * rw * 0.82, cy + Math.sin(a) * rh * 0.86, rr, rr * 0.9, col(pal.mid, t.k * (0.8 + R() * 0.15)));
    }
    // Licht von oben links, Eigenschatten unten rechts – viele kleine, halbdurchsichtige
    // Laubbüschel, damit ein weicher Verlauf entsteht statt einzelner Flecken
    x.globalAlpha = 0.3;
    for (let i = 0; i < 70; i++) {
      const a = Math.PI * (1.0 + R() * 0.75);
      const d = Math.sqrt(R()) * 0.85;
      const rr = rw * (0.06 + R() * 0.09);
      blob(cx + Math.cos(a) * rw * d, cy + Math.sin(a) * rh * d, rr, rr * 0.85, col(pal.lite, t.k * (0.88 + R() * 0.16)));
    }
    for (let i = 0; i < 40; i++) {
      const rr = rw * (0.07 + R() * 0.1);
      blob(cx + (R() * 1.1 - 0.2) * rw, cy + (0.1 + R() * 0.8) * rh, rr, rr * 0.8, col(pal.dark, t.k * (0.85 + R() * 0.2)));
    }
    x.globalAlpha = 1;
  }
  // feine Blattstruktur (Sprenkel), nur wo schon Laub ist
  x.globalCompositeOperation = "source-atop";
  for (let i = 0; i < 5000; i++) {
    const v = R();
    x.fillStyle = v < 0.5 ? "rgba(10,25,10,0.18)" : "rgba(255,250,215,0.10)";
    const px = R() * W, py = R() * H;
    x.fillRect(px, py, 2 + R() * 2, 2);
  }
  // unten dunkler (Stämme, Schatten im Unterholz); ferne Reihe zusätzlich im Dunst
  const sh = x.createLinearGradient(0, H, 0, H * 0.45);
  sh.addColorStop(0, "rgba(8,16,8,0.55)");
  sh.addColorStop(1, "rgba(8,16,8,0)");
  x.fillStyle = sh;
  x.fillRect(0, H * 0.45, W, H * 0.55);
  if (far) {
    x.fillStyle = "rgba(170,190,200,0.18)";
    x.fillRect(0, 0, W, H);
  }
  x.globalCompositeOperation = "source-over";
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// gerader Ring in voller Höhe – die Kronenkontur kommt aus der Textur (ausgeschnitten)
function treelineGeometry(r, h, seg) {
  const pos = [], uv = [], idx = [];
  // Wiederholungen so, dass Kronen rund bleiben (Pixel je Meter waagrecht ≈ senkrecht)
  const rep = Math.max(4, Math.round((2 * Math.PI * r) / (h * 4)));
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    pos.push(cx, -0.3, cz, cx, h - 0.3, cz);
    uv.push((i / seg) * rep, 0, (i / seg) * rep, 1);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2, b = a + 1, c2 = a + 2, d = a + 3;
    idx.push(a, c2, b, b, c2, d);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
export function buildTreeline(group, { radius = 112, height = 13 } = {}) {
  for (const [r, h, far] of [[radius + 9, height * 1.12, true], [radius, height, false]]) {
    const geo = treelineGeometry(r, h * 1.12, 240);
    const m = new Mesh(geo, surface("#ffffff", { map: treelineTexture(far ? 31 : 17, far), side: DoubleSide, roughness: 0.95, alphaTest: 0.5 }));
    group.add(m);
  }
}
