// =====================================================================
//  3D-Stadt · Architektur
//  Echte 3D-Fassaden statt aufgemalter Fenster:
//  • Fenster: Rahmen (stehen vor der Wand → tiefe Laibung), Sprossen,
//    Fensterbank, spiegelndes Glas, dunkler Raum dahinter, nachts zum
//    Teil beleuchtet; Altbau mit Schlussstein, Wohnhäuser mit Balkonen
//  • Glasbauten: Glasbänder je Geschoss mit Pfosten und Brüstungen
//  • Dächer: Satteldach mit Ziegeln, Ortgang, Regenrinnen, Fallrohren;
//    Flachdach mit Attika
//  • Ladenlokale: vorgebaute, beleuchtete Schaufenster mit Regalen
//  Alle Fenster einer Stadt sind wenige InstancedMeshes (schnell).
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, InstancedMesh, Object3D, BoxGeometry, PlaneGeometry, CylinderGeometry, LatheGeometry, Vector2, Shape, ExtrudeGeometry, MeshBasicMaterial, Color, CanvasTexture, SRGBColorSpace, DoubleSide, RepeatWrapping, Float32BufferAttribute, BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, glass, paint, materialTier, weathered } from "./materials.js";
import { carParts } from "./carmodel.js";
import { pbrSet, pbrRepeat } from "./pbr.js";
import { rng } from "./textures.js";
import { atmUnit } from "./details.js";
import { CARS } from "../cars.js";

const ni = (g) => {
  const c = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(c.attributes)) if (!["position", "normal", "uv"].includes(k)) c.deleteAttribute(k);
  return c;
};
const merge = (list) => mergeGeometries(list.map(ni));
const box = (w, h, d, x = 0, y = 0, z = 0) => new BoxGeometry(w, h, d).translate(x, y, z);

// Innenseiten einer Fensterlaibung abdunkeln (Vertexfarben): Sturz-Unterseite am dunkelsten,
// seitliche Laibungen mittel, Fensterbank-Seite hell (sie sieht den Himmel)
function revealShade(g) {
  const p = g.attributes.position, n = g.attributes.normal;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    let k = 1;
    if (Math.abs(nz) < 0.5 && nx * p.getX(i) + ny * p.getY(i) < 0) k = ny < -0.5 ? 0.42 : ny > 0.5 ? 0.82 : 0.56;
    else if (nz < -0.5) k = 0.5;
    else if (Math.abs(nz) < 0.5) k = 0.9;
    c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
  }
  g.setAttribute("color", new Float32BufferAttribute(c, 3));
  return g;
}
// Fensterflügel (seit 2.8): Rahmen rund um jede Scheibe, Mittelpfosten (zwei Flügel treffen sich),
// bei Altbauten ein Kämpfer mit Oberlicht darüber. Zwischen Rahmen und Glas eine schwarze Dichtung.
// Der Rahmen liegt 13 cm hinter der Vorderkante der Faschen; seine Innenkanten sind abgedunkelt.
// Farbe je Haus über die Instanzfarbe (weiß, cremeweiß, anthrazit, Holzbraun, Tannengrün).
function sashGeometry(transom) {
  const X = 0.455, Y = 0.455, sx = 0.06, st = 0.05, sb = 0.068, z0 = 0.02, z1 = 0.075, dz = z1 - z0, zc = (z0 + z1) / 2;
  const y0 = -Y + sb, y1 = Y - st, xi = X - sx, mw = 0.075, ty = 0.2, th = 0.05;
  const top = transom ? ty - th / 2 : y1;
  const parts = [
    box(2 * X, st, dz, 0, Y - st / 2, zc),
    box(2 * X, sb, dz, 0, -Y + sb / 2, zc),
    box(sx, 2 * Y, dz, -X + sx / 2, 0, zc),
    box(sx, 2 * Y, dz, X - sx / 2, 0, zc),
    box(mw, top - y0, dz, 0, (top + y0) / 2, zc),
  ];
  if (transom) parts.push(box(2 * xi, th, dz, 0, ty, zc));
  const ops = [[-xi, -mw / 2, y0, top], [mw / 2, xi, y0, top]];
  if (transom) ops.push([-xi, xi, ty + th / 2, y1]);
  const g = 0.012, gz = 0.05, seals = [];
  for (const [a, b, c, d] of ops)
    seals.push(
      new PlaneGeometry(b - a, g).translate((a + b) / 2, d - g / 2, gz),
      new PlaneGeometry(b - a, g).translate((a + b) / 2, c + g / 2, gz),
      new PlaneGeometry(g, d - c - 2 * g).translate(a + g / 2, (c + d) / 2, gz),
      new PlaneGeometry(g, d - c - 2 * g).translate(b - g / 2, (c + d) / 2, gz)
    );
  const geo = merge([...parts, ...seals]);
  const nBody = parts.length * 36;
  const n = geo.attributes.normal, col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const nz = n.getZ(i);
    const k = i >= nBody ? 0.12 : nz > 0.5 ? 1 : nz < -0.5 ? 0.5 : 0.7;
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  geo.setAttribute("color", new Float32BufferAttribute(col, 3));
  return geo;
}
// Rahmenfarben je Bauart mit Anteil
const SASH_COLORS = {
  old: [["#ecebe6", 0.5], ["#e4dac4", 0.15], ["#6b4a33", 0.25], ["#3d5144", 0.1]],
  classic: [["#ecebe6", 0.6], ["#e4dac4", 0.15], ["#4b4f55", 0.25]],
};
function sashColor(style, group) {
  const list = SASH_COLORS[style];
  if (!list || group == null) return null;
  let h = 2166136261;
  for (const ch of String(group)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  let r = (Math.imul(h ^ (h >>> 15), 2246822507) >>> 0) / 4294967296;
  for (const [c, p] of list) if ((r -= p) < 0) return new Color(c);
  return new Color(list[0][0]);
}
// Einheitsfenster (1 × 1, Blick nach +z, Wandfläche bei z = 0)
const UNIT = {
  // Faschen/Laibung 20 cm tief: die Scheibe liegt sichtbar in der Wand statt wie ein Aufkleber
  // darauf. Die Innenseiten sind über Vertexfarben abgedunkelt (dort kommt kaum Himmelslicht hin –
  // oben am Sturz am wenigsten), so wirkt das Fenster auch auf der Schattenseite eingetieft.
  frame: () => revealShade(merge([box(1.1, 0.09, 0.2, 0, 0.5, 0.1), box(1.1, 0.09, 0.2, 0, -0.5, 0.1), box(0.09, 1.0, 0.2, -0.5, 0, 0.1), box(0.09, 1.0, 0.2, 0.5, 0, 0.1)])),
  sashO: () => sashGeometry(true),
  sashC: () => sashGeometry(false),
  sill: () => box(1.22, 0.06, 0.28, 0, -0.56, 0.14),
  glass: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.03),
  back: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.006),
  lit: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.012),
  // Gardinen/Rollos (seit 2.7) zwischen dunklem Raum und Scheibe
  drape: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.009),
  // Regenspuren unter der Fensterbank (seit 2.7), knapp vor der Wand
  stain: () => new PlaneGeometry(1.16, 0.8).translate(0, -0.59 - 0.4, 0.004),
  key: () => box(0.16, 0.2, 0.08, 0, 0.6, 0.04),
  balcony: () =>
    merge([
      box(1.9, 0.12, 1.0, 0, -0.62, 0.5),
      ...[-0.9, 0.9].map((x) => box(0.04, 0.95, 0.04, x, -0.1, 0.98)),
      box(1.84, 0.05, 0.05, 0, 0.36, 0.98),
      ...Array.from({ length: 9 }, (_, i) => box(0.02, 0.86, 0.02, -0.8 + i * 0.2, -0.13, 0.98)),
      ...[-1, 1].map((s) => box(0.04, 0.95, 0.96, s * 0.93, -0.1, 0.5).scale(1, 1, 1)),
    ]),
  mullV: () => box(0.07, 1, 0.08, 0, 0, 0.05),
  band: () => box(1, 1, 0.14, 0, 0, 0.07),
};
let UGEO = null;
const ugeo = () => {
  if (UGEO) return UGEO;
  UGEO = Object.fromEntries(Object.entries(UNIT).map(([k, f]) => [k, f()]));
  // Balkon-Seitengitter: nur dünne Stäbe statt Platte
  UGEO.balcony = merge([box(1.9, 0.12, 1.0, 0, -0.62, 0.5), box(1.84, 0.05, 0.05, 0, 0.36, 0.98), ...Array.from({ length: 10 }, (_, i) => box(0.022, 0.9, 0.022, -0.86 + i * 0.19, -0.12, 0.98)), ...[-1, 1].flatMap((s) => [box(0.04, 0.05, 0.96, s * 0.93, 0.36, 0.5), ...Array.from({ length: 5 }, (_, i) => box(0.022, 0.9, 0.022, s * 0.93, -0.12, 0.1 + i * 0.2))])]);
  return UGEO;
};

// Regenspuren unter Fensterbänken (seit 2.7): Wasser läuft an den Enden der Bank und in der Mitte
// ab und hinterlässt graue Schlieren. Vier Varianten (eine fast sauber) in einem Bild mit Alphakanal.
let STAINTEX = null;
function stainTexture() {
  if (STAINTEX) return STAINTEX;
  const W = 64, H = 128;
  const c = document.createElement("canvas");
  c.width = W * 4;
  c.height = H;
  const x = c.getContext("2d");
  const R = rng(57);
  const k = [1, 0.8, 0.55, 0.2];
  for (let v = 0; v < 4; v++) {
    const ox = v * W;
    // leichter Schmutzsaum direkt unter der Bank
    const top = x.createLinearGradient(0, 0, 0, 14);
    top.addColorStop(0, `rgba(58,52,44,${0.5 * k[v]})`);
    top.addColorStop(1, "rgba(58,52,44,0)");
    x.fillStyle = top;
    x.fillRect(ox + 2, 0, W - 4, 14);
    // Schlieren: meist an den Bankenden, einige in der Mitte
    const n = 4 + ((R() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const end = R() < 0.6;
      const sx = end ? (R() < 0.5 ? 4 + R() * 7 : W - 11 + R() * 7) : 12 + R() * (W - 24);
      const len = H * (0.35 + R() * 0.65), wid = 1.5 + R() * 4;
      const a = (0.32 + R() * 0.5) * k[v];
      const g = x.createLinearGradient(0, 0, 0, len);
      g.addColorStop(0, `rgba(52,47,40,${a})`);
      g.addColorStop(0.6, `rgba(52,47,40,${a * 0.45})`);
      g.addColorStop(1, "rgba(52,47,40,0)");
      x.fillStyle = g;
      let px = ox + sx;
      for (let yy = 0; yy < len; yy += 2) {
        px += (R() - 0.5) * 0.6;
        const ww = wid * (1 - (yy / len) * 0.5);
        x.fillRect(px - ww / 2, yy, ww, 2);
      }
    }
  }
  STAINTEX = new CanvasTexture(c);
  STAINTEX.colorSpace = SRGBColorSpace;
  return STAINTEX;
}

// Raumtiefe hinter der Scheibe (seit 2.7, „Interior Mapping“): Der Blickstrahl wird im Fragment-Shader
// mit einem gedachten Raumkasten hinter dem Fenster geschnitten (Rückwand, Seitenwände, Boden, Decke),
// so verschiebt sich das Innere beim Vorbeigehen wie ein echter Raum – ohne zusätzliche Geometrie.
//   mode 0 (Wohnungen): Rückwand = Zimmerbild; Seitenwände, Boden und Decke verlängern dessen Ränder.
//   mode 1 (Läden/Büros): Das Ladenbild ist in Zentralperspektive gemalt; jede Fläche liest ihr Trapez
//   aus dem Bild (Rückwand-Rechteck 112–400 × 118–316 von 512), von vorn sieht es aus wie bisher.
// box: Raumgrenzen in Fenster-Einheiten (Fenster = ±0,47): Zimmer sind breiter und höher als ihr Fenster
// (Boden unter der Brüstung, Decke über dem Sturz); Läden genau so groß wie das gemalte Bild.
function interiorMapping(mat, cells, mode, depth, box = [-0.47, 0.47, -0.47, 0.47]) {
  const n = (v) => v.toFixed(5);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIL;\nvarying vec3 vIC;\nvarying vec2 vIUv;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vIL = transformed;
        vIUv = uv;
        #ifdef USE_INSTANCING
          mat4 iM = modelMatrix * instanceMatrix;
        #else
          mat4 iM = modelMatrix;
        #endif
        vIC = (inverse(iM) * vec4(cameraPosition, 1.0)).xyz;`
      );
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vIL;\nvarying vec3 vIC;\nvarying vec2 vIUv;").replace(
      "#include <map_fragment>",
      `{
        const float CELLS = ${n(cells)}, DEPTH = ${n(depth)};
        const float X0 = ${n(box[0])}, X1 = ${n(box[1])}, Y0 = ${n(box[2])}, Y1 = ${n(box[3])};
        vec3 rd = vIL - vIC;
        float cell = floor(vIUv.x * CELLS);
        vec2 iuv = vec2(vIUv.x * CELLS - cell, vIUv.y);
        float shade = 1.0;
        if (rd.z < -1e-4) {
          vec3 o = vIL;
          float tx = ((rd.x > 0.0 ? X1 : X0) - o.x) / (abs(rd.x) > 1e-6 ? rd.x : 1e-6);
          float ty = ((rd.y > 0.0 ? Y1 : Y0) - o.y) / (abs(rd.y) > 1e-6 ? rd.y : 1e-6);
          float tz = -DEPTH / rd.z;
          float t = min(min(tx, ty), tz);
          vec3 hp = o + rd * t;
          float X = clamp((hp.x - X0) / (X1 - X0), 0.0, 1.0), Y = clamp((hp.y - Y0) / (Y1 - Y0), 0.0, 1.0);
          float T = clamp((o.z - hp.z) / DEPTH, 0.0, 1.0);
          ${
            mode === 1
              ? `float g = (1.0 - 1.0 / (1.0 + T * 0.778)) / (1.0 - 1.0 / 1.778);
          vec2 b0 = vec2(0.21875, 0.23047), b1 = vec2(0.78125, 0.61719);
          vec2 ic;
          if (t == tz) ic = vec2(mix(b0.x, b1.x, X), mix(b0.y, b1.y, 1.0 - Y));
          else if (t == tx) { float iy = 1.0 - Y; ic = vec2(rd.x > 0.0 ? mix(1.0, b1.x, g) : mix(0.0, b0.x, g), mix(iy, mix(b0.y, b1.y, iy), g)); }
          else ic = vec2(mix(X, mix(b0.x, b1.x, X), g), rd.y > 0.0 ? mix(0.0, b0.y, g) : mix(1.0, b1.y, g));
          iuv = vec2(ic.x, 1.0 - ic.y);`
              : `float edge;
          if (t == tz) { iuv = vec2(X, Y); edge = min(min(X, 1.0 - X), min(Y, 1.0 - Y)); }
          else if (t == tx) { iuv = vec2(rd.x > 0.0 ? 0.99 : 0.01, Y); shade = 0.8 - 0.14 * T; edge = min(min(Y, 1.0 - Y), 1.0 - T); }
          else if (rd.y < 0.0) { iuv = vec2(X, 0.02); shade = 0.7; edge = min(min(X, 1.0 - X), 1.0 - T); }
          else { iuv = vec2(X, 0.98); shade = 0.95; edge = min(min(X, 1.0 - X), 1.0 - T); }
          // Raumecken leicht verschattet
          shade *= mix(0.72, 1.0, smoothstep(0.0, 0.07, edge));`
          }
        }
        iuv.x = clamp(iuv.x, 0.004, 0.996);
        vec2 su = vec2((cell + iuv.x) / CELLS, iuv.y);
        vec4 sampledDiffuseColor = textureGrad(map, su, dFdx(vIUv), dFdy(vIUv));
        diffuseColor *= vec4(sampledDiffuseColor.rgb * shade, sampledDiffuseColor.a);
      }`
    );
  };
  mat.customProgramCacheKey = () => "innenraum-" + mode;
}

// Hinter dem Glas (seit 2.7): vier Arten in einem Bild, Durchsicht über Alpha-Test
// 0 helle Seitenschals mit Raffung · 1 Scheibengardine unten mit Bogenkante ·
// 2 halb heruntergelassenes Rollo · 3 dunklere Vorhänge (Samt, Blaugrau, Weinrot)
let DRAPETEX = null;
function drapeTexture() {
  if (DRAPETEX) return DRAPETEX;
  const N = 256;
  const c = document.createElement("canvas");
  c.width = N * 4;
  c.height = N;
  const x = c.getContext("2d");
  const R = rng(31);
  const panel = (ox, side, cw, col, tie) => {
    const o = side ? ox + N : ox, sg = side ? -1 : 1;
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(o, 0);
    x.lineTo(o + sg * cw, 0);
    if (tie) {
      x.quadraticCurveTo(o + sg * cw * 0.55, N * 0.42, o + sg * cw * 0.5, N * 0.6);
      x.quadraticCurveTo(o + sg * cw * 0.62, N * 0.8, o + sg * cw * 0.74, N);
    } else x.lineTo(o + sg * cw, N);
    x.lineTo(o, N);
    x.fill();
    // Falten: helle und dunkle Streifen, oben enger
    for (let k = 3; k < cw * 0.75; k += 6) {
      const g = x.createLinearGradient(0, 0, 0, N);
      g.addColorStop(0, "rgba(0,0,0,0.2)");
      g.addColorStop(1, "rgba(0,0,0,0.08)");
      x.fillStyle = g;
      x.fillRect(o + sg * k - (side ? 3 : 0), 0, 3, N * (tie ? 0.58 : 1));
      x.fillStyle = "rgba(255,255,255,0.12)";
      x.fillRect(o + sg * (k + 3) - (side ? 2 : 0), 0, 2, N * (tie ? 0.58 : 1));
    }
  };
  // 0: helle Schals
  panel(0, 0, N * 0.26, "#ece4d4", true);
  panel(0, 1, N * 0.26, "#ece4d4", true);
  // 1: Scheibengardine (untere 45 %) mit Bogenkante und Lochmuster
  {
    const ox = N, top = N * 0.55;
    x.fillStyle = "#f1eee8";
    x.beginPath();
    x.moveTo(ox, N);
    x.lineTo(ox, top);
    for (let i = 0; i < 8; i++) x.quadraticCurveTo(ox + (i + 0.5) * (N / 8), top + 14, ox + (i + 1) * (N / 8), top);
    x.lineTo(ox + N, N);
    x.fill();
    x.fillStyle = "rgba(120,110,95,0.25)";
    for (let yy = top + 18; yy < N; yy += 9) for (let xx = ox + 4 + ((yy / 9) % 2) * 4; xx < ox + N; xx += 8) x.fillRect(xx, yy, 2, 2);
  }
  // 2: Rollo, gut ein Drittel herunter, mit Zugleiste
  {
    const ox = N * 2, bh = N * (0.32 + R() * 0.12);
    x.fillStyle = "#ddd5c6";
    x.fillRect(ox, 0, N, bh);
    x.fillStyle = "rgba(0,0,0,0.08)";
    for (let k = 6; k < bh; k += 7) x.fillRect(ox, k, N, 1);
    x.fillStyle = "#9c9282";
    x.fillRect(ox, bh - 5, N, 5);
  }
  // 3: dunklere, schwere Vorhänge
  panel(N * 3, 0, N * 0.22, "#5d6b78", false);
  panel(N * 3, 1, N * 0.22, "#5d6b78", false);
  DRAPETEX = new CanvasTexture(c);
  DRAPETEX.colorSpace = SRGBColorSpace;
  DRAPETEX.anisotropy = 4;
  return DRAPETEX;
}

// Raum hinter einem beleuchteten Fenster: vier Zimmer (Wohnzimmer, Küche, Fernsehzimmer, Arbeitszimmer)
// mit Deckenlampe, Bild an der Wand, Möbeln und Vorhängen mit Falten. Seit 2.4 128 statt 64 Pixel je Zimmer:
// das alte Bild (Verlauf + ein dunkles Rechteck) wirkte auf großen Fenstern aus der Nähe wie eine flache Lichtfläche.
let ROOMTEX = null;
function roomTexture() {
  if (ROOMTEX) return ROOMTEX;
  const N = 128;
  const c = document.createElement("canvas");
  c.width = N * 4;
  c.height = N;
  const x = c.getContext("2d");
  const R = rng(9);
  const moods = [["#fff1cf", "#c98b46"], ["#ffe6b8", "#a8692e"], ["#eaf2ff", "#6f86a8"], ["#fff6e0", "#b07a3c"]];
  const sil = "rgba(40,22,10,0.5)", sil2 = "rgba(40,22,10,0.32)";
  for (let i = 0; i < 4; i++) {
    x.save();
    x.translate(i * N, 0);
    // Wand, von der Deckenlampe beleuchtet
    const g = x.createRadialGradient(64, 26, 4, 64, 60, 92);
    g.addColorStop(0, moods[i][0]);
    g.addColorStop(1, moods[i][1]);
    x.fillStyle = g;
    x.fillRect(0, 0, N, N);
    // Decke etwas heller, Fußleiste/Boden unten dunkler
    x.fillStyle = "rgba(255,255,255,0.12)";
    x.fillRect(0, 0, N, 12);
    x.fillStyle = "rgba(30,18,8,0.28)";
    x.fillRect(0, 112, N, 16);
    if (i === 0) {
      // Wohnzimmer: Bild, Stehlampe, Sofalehne
      x.fillStyle = sil2;
      x.fillRect(44, 34, 30, 22);
      x.fillStyle = "rgba(255,255,255,0.18)";
      x.fillRect(47, 37, 24, 16);
      // eine gemeinsame Fläche je Silhouette (überlappende Teile sonst dunkler)
      x.fillStyle = sil;
      x.beginPath();
      x.rect(30, 84, 66, 28);
      x.rect(26, 76, 10, 36);
      x.rect(90, 76, 10, 36);
      x.rect(104, 40, 2, 72);
      x.moveTo(96, 40);
      x.lineTo(114, 40);
      x.lineTo(110, 28);
      x.lineTo(100, 28);
      x.closePath();
      x.fill();
    } else if (i === 1) {
      // Küche: Hängeschränke, Pendelleuchte, Arbeitsplatte
      x.fillStyle = sil2;
      x.fillRect(16, 22, 96, 26);
      x.fillStyle = "rgba(255,255,255,0.16)";
      for (let k = 0; k < 4; k++) x.fillRect(19 + k * 24, 25, 20, 20);
      x.fillStyle = sil;
      x.beginPath();
      x.rect(16, 86, 96, 26);
      x.rect(12, 82, 104, 5);
      x.rect(63, 0, 2, 56);
      x.fill();
      x.beginPath();
      x.ellipse(64, 60, 11, 6, 0, Math.PI, 0);
      x.fill();
    } else if (i === 2) {
      // Fernsehzimmer: bläuliches Licht, Fernseher auf Lowboard, Pflanze
      x.fillStyle = "rgba(20,26,40,0.7)";
      x.fillRect(38, 46, 52, 30);
      x.fillStyle = "rgba(180,215,255,0.55)";
      x.fillRect(41, 49, 46, 24);
      x.fillStyle = sil;
      x.beginPath();
      x.rect(26, 92, 76, 20);
      x.rect(105, 96, 10, 16);
      x.fill();
      x.beginPath();
      for (let k = 0; k < 5; k++) {
        const px = 110 + (R() - 0.5) * 10, py = 90 - R() * 14, pr = 5 + R() * 3;
        x.moveTo(px + pr, py);
        x.arc(px, py, pr, 0, Math.PI * 2);
      }
      x.fillStyle = "rgba(30,44,24,0.5)";
      x.fill();
    } else {
      // Arbeitszimmer: Bücherregal mit Büchern, Schreibtischlampe
      x.fillStyle = sil2;
      x.fillRect(18, 24, 44, 88);
      for (let r = 0; r < 4; r++) {
        let bx = 21;
        while (bx < 58) {
          const w = 2 + R() * 3, h = 12 + R() * 7;
          x.fillStyle = `rgba(${(60 + R() * 120) | 0},${(30 + R() * 60) | 0},${(20 + R() * 40) | 0},0.55)`;
          x.fillRect(bx, 26 + r * 22 + (20 - h), Math.min(w, 59 - bx), h);
          bx += w + 0.8;
        }
      }
      x.fillStyle = sil;
      x.beginPath();
      x.rect(70, 84, 44, 5);
      x.rect(74, 89, 4, 23);
      x.rect(106, 89, 4, 23);
      x.rect(98, 66, 2, 18);
      x.moveTo(92, 66);
      x.lineTo(106, 66);
      x.lineTo(102, 58);
      x.lineTo(96, 58);
      x.fill();
    }
    // Deckenlampe (heller Fleck) und Vorhänge mit Falten an beiden Seiten
    const l = x.createRadialGradient(64, 8, 1, 64, 8, 20);
    l.addColorStop(0, "rgba(255,252,240,0.9)");
    l.addColorStop(1, "rgba(255,252,240,0)");
    x.fillStyle = l;
    x.fillRect(40, 0, 48, 30);
    const cw = 14 + R() * 6, ca = 0.16 + R() * 0.18;
    for (const side of [0, 1]) {
      const cx0 = side ? N - cw - 2 : 2;
      for (let k = 0; k < cw; k++) {
        const f = 0.6 + 0.4 * Math.sin((k / cw) * Math.PI * 3);
        x.fillStyle = `rgba(255,255,255,${(ca * f).toFixed(3)})`;
        x.fillRect(cx0 + k, 0, 1, N);
      }
    }
    x.restore();
  }
  ROOMTEX = new CanvasTexture(c);
  ROOMTEX.colorSpace = SRGBColorSpace;
  return ROOMTEX;
}

// Ladeninneres hinter den Schaufenstern der Häuserzeilen, in Zentralperspektive (Decke mit Strahlern,
// Seitenwände, Rückwand, Boden mit Fluchtlinien). Vier Ladenarten: 0 Theke (Bäcker, Café, Imbiss),
// 1 Regale (Spätkauf, Drogerie, Bücher …), 2 Mode (Kleiderstangen, Spiegel, Puppe), 3 Büro (Schreibtische,
// Plakate). Vorher lag dort das kleine Zimmer-Bild der Wohnungsfenster – auf 3 m breiten Scheiben
// wurde es nachts zu einer flachen, hellblauen Lichtfläche ohne Inhalt.
// Dazu zwei Büros für die Glasbänder der modernen Bauten: 4 Großraumbüro, 5 Besprechungsraum.
export const SHOP_CELLS = 6;
let SHOPTEX = null;
function shopTexture(cell) {
  if (SHOPTEX) return SHOPTEX;
  const c = document.createElement("canvas");
  c.width = cell * SHOP_CELLS;
  c.height = cell;
  const x = c.getContext("2d");
  const R = rng(77);
  for (let k = 0; k < SHOP_CELLS; k++) {
    x.save();
    x.translate(k * cell, 0);
    x.scale(cell / 512, cell / 512);
    x.beginPath();
    x.rect(0, 0, 512, 512);
    x.clip();
    drawShopInterior(x, k, R);
    x.restore();
  }
  SHOPTEX = new CanvasTexture(c);
  SHOPTEX.colorSpace = SRGBColorSpace;
  SHOPTEX.anisotropy = 4;
  return SHOPTEX;
}
function drawShopInterior(x, kind, R) {
  // Rückwand und Fluchtpunkt (Augenhöhe etwas über der Mitte)
  const BX0 = 112, BX1 = 400, BY0 = 118, BY1 = 316, VX = 256, VY = 222;
  const poly = (pts, fill) => {
    x.beginPath();
    pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
    x.fillStyle = fill;
    x.fill();
  };
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  // Punkt auf einer Seitenwand: t = 0 vorn (Bildrand), 1 hinten (Rückwand); v = 0 Decke, 1 Boden
  const side = (left, t, v) => {
    const xN = left ? 0 : 512, xF = left ? BX0 : BX1;
    const px = xN + (xF - xN) * t;
    const yTop = 0 + (BY0 - 0) * t, yBot = 512 + (BY1 - 512) * t;
    return [px, yTop + (yBot - yTop) * v];
  };
  const P = [
    { wall: "#eadcc0", floor: "#a0603e", ceil: "#efe8dc", tile: true },
    { wall: "#e9ecee", floor: "#8e9398", ceil: "#f3f3f1", tile: true },
    { wall: "#ddd5ca", floor: "#b98c5e", ceil: "#ede7df", tile: false },
    { wall: "#dfe6ea", floor: "#5f6873", ceil: "#eef1f3", tile: false },
    { wall: "#e4e7e8", floor: "#6b7076", ceil: "#f1f2f2", tile: false },
    { wall: "#e2ddd5", floor: "#7a6a58", ceil: "#efece7", tile: false },
  ][kind];
  // Decke, Seitenwände, Rückwand, Boden
  poly([[0, 0], [512, 0], [BX1, BY0], [BX0, BY0]], P.ceil);
  poly([[0, 0], [BX0, BY0], [BX0, BY1], [0, 512]], shade(P.wall, 0.82));
  poly([[512, 0], [BX1, BY0], [BX1, BY1], [512, 512]], shade(P.wall, 0.9));
  poly([[BX0, BY0], [BX1, BY0], [BX1, BY1], [BX0, BY1]], P.wall);
  poly([[0, 512], [BX0, BY1], [BX1, BY1], [512, 512]], P.floor);
  // Bodenfugen zum Fluchtpunkt und quer (Fliesen oder Dielen), nur auf dem Boden
  x.save();
  x.beginPath();
  x.moveTo(0, 512);
  x.lineTo(BX0, BY1);
  x.lineTo(BX1, BY1);
  x.lineTo(512, 512);
  x.closePath();
  x.clip();
  x.strokeStyle = shade(P.floor, 0.78);
  x.lineWidth = 1.5;
  const toBottom = (bx) => VX + ((bx - VX) * (512 - VY)) / (BY1 - VY);
  for (let i = 0; i <= 12; i++) {
    const bx = BX0 + ((BX1 - BX0) * i) / 12;
    x.beginPath();
    x.moveTo(bx, BY1);
    x.lineTo(toBottom(bx), 512);
    x.stroke();
  }
  if (P.tile)
    for (const t of [0.82, 0.66, 0.53, 0.43, 0.36]) {
      const y = VY + (BY1 - VY) / t;
      const xl = VX - ((VX - BX0) * (y - VY)) / (BY1 - VY), xr = VX + ((BX1 - VX) * (y - VY)) / (BY1 - VY);
      x.beginPath();
      x.moveTo(xl, y);
      x.lineTo(xr, y);
      x.stroke();
    }
  x.restore();
  // Sockelleisten
  x.strokeStyle = shade(P.wall, 0.55);
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, 512);
  x.lineTo(BX0, BY1);
  x.lineTo(BX1, BY1);
  x.lineTo(512, 512);
  x.stroke();
  // Deckenstrahler mit Lichtkegeln auf dem Boden
  const spots = [[0.25, 0.32], [0.5, 0.32], [0.75, 0.32], [0.3, 0.68], [0.7, 0.68]];
  for (const [u, t] of spots) {
    const sx = BX0 + (BX1 - BX0) * u + (1 - t) * (u - 0.5) * 300, sy = BY0 * t + 4;
    const g = x.createRadialGradient(sx, sy, 1, sx, sy, 22 - t * 10);
    g.addColorStop(0, "rgba(255,250,235,1)");
    g.addColorStop(1, "rgba(255,240,210,0)");
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(sx, sy, 22 - t * 10, 8 - t * 3, 0, 0, Math.PI * 2);
    x.fill();
    const fy = BY1 + (512 - BY1) * (1 - t) * 0.9, fx = VX + (sx - VX) * (fy - VY) / (BY1 - VY) * 0.85;
    const f = x.createRadialGradient(fx, fy, 2, fx, fy, 90 - t * 40);
    f.addColorStop(0, "rgba(255,244,220,0.32)");
    f.addColorStop(1, "rgba(255,244,220,0)");
    x.fillStyle = f;
    x.fillRect(fx - 100, fy - 60, 200, 120);
  }
  // Waren wie in echten Läden (seit 2.7.x): gedämpfte Verpackungsfarben, viele helle Packungen, jede Sorte
  // mehrfach nebeneinander (Facings), mit Etikett-Band, Lichtkante oben und Schatten unter dem Regalboden
  // darüber. Vorher waren es einzelne knallbunte Klötzchen in Zufallsfarben – das sah nach Spielzeug aus.
  const PACK = ["#b8483f", "#35608f", "#c9a447", "#467a56", "#ebe6dc", "#f1eee8", "#6a5486", "#c87a3c", "#3a8583", "#94405e", "#4d5a66", "#e4dccb", "#2a3440", "#8c9a52", "#d9d4ca", "#a8673a"];
  const mixHex = (hex, to, k) => {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const f = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
    return `rgb(${f(16)},${f(8)},${f(0)})`;
  };
  // eine Sorte: Grundfarbe und Etikett (helle Packungen bekommen ein farbiges Band)
  const sort = (goods) => {
    if (goods) {
      const c = goods(R);
      return { c, l: null };
    }
    const c = PACK[(R() * PACK.length) | 0];
    const light = parseInt(c.slice(1, 3), 16) > 200;
    return { c, l: light ? PACK[(R() * 4) | 0] : mixHex(c, "#ffffff", 0.55 + R() * 0.25) };
  };
  const lerp2 = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  // Schatten unter dem Regalboden: von oben dunkel nach halber Fachhöhe hell
  const shelfShadow = (pts, yTop, yMid) => {
    const g = x.createLinearGradient(0, yTop, 0, yMid);
    g.addColorStop(0, "rgba(0,0,0,0.42)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    poly(pts, g);
  };
  // Regal an einer Seitenwand: Böden und Waren in Perspektive
  const wallShelf = (left, rows, t0, t1, v0, v1, goods) => {
    for (let r = 0; r <= rows; r++) {
      const v = v0 + ((v1 - v0) * r) / rows;
      const a = side(left, t0, v), b = side(left, t1, v);
      if (r < rows) {
        const n = 10;
        let s = sort(goods), run = 0, hgt = 0.55 + R() * 0.35;
        for (let i = 0; i < n; i++) {
          if (run-- <= 0) {
            s = sort(goods);
            run = 1 + ((R() * 3) | 0);
            hgt = 0.5 + R() * 0.4;
          }
          const ta = t0 + ((t1 - t0) * (i + 0.06)) / n, tb = t0 + ((t1 - t0) * (i + 0.94)) / n;
          const vb = v + (v1 - v0) / rows, vt = vb - ((v1 - v0) / rows) * hgt;
          const p0 = side(left, ta, vb), p1 = side(left, tb, vb), p2 = side(left, tb, vt), p3 = side(left, ta, vt);
          poly([p0, p1, p2, p3], s.c);
          if (s.l) poly([lerp2(p3, p0, 0.38), lerp2(p2, p1, 0.38), lerp2(p2, p1, 0.66), lerp2(p3, p0, 0.66)], s.l);
          poly([p3, p2, lerp2(p2, p1, 0.08), lerp2(p3, p0, 0.08)], "rgba(255,255,255,0.16)");
        }
        // in Scheiben entlang der Tiefe, damit der Verlauf der Perspektive folgt
        const vm = v + ((v1 - v0) / rows) * 0.5;
        for (let j = 0; j < 6; j++) {
          const ta = t0 + ((t1 - t0) * j) / 6, tb = t0 + ((t1 - t0) * (j + 1)) / 6, tm = (ta + tb) / 2;
          shelfShadow([side(left, ta, v), side(left, tb, v), side(left, tb, vm), side(left, ta, vm)], side(left, tm, v)[1], side(left, tm, vm)[1]);
        }
      }
      poly([a, b, [b[0], b[1] + 4 - 2 * t1], [a[0], a[1] + 6 - 3 * t0]], shade("#c9c2b6", 0.9));
      // Preisschilder an der Regalkante
      if (r > 0)
        for (let i = 0; i < 5; i++) {
          const ta = t0 + ((t1 - t0) * (i + 0.3)) / 5, tb = ta + (t1 - t0) * 0.05;
          const q0 = side(left, ta, v), q1 = side(left, tb, v);
          poly([q0, q1, [q1[0], q1[1] + 3.5 - 1.5 * tb], [q0[0], q0[1] + 4 - 1.5 * ta]], "#f4f1e6");
        }
    }
  };
  // Regal an der Rückwand
  const backShelf = (x0, x1, y0, y1, rows, goods) => {
    x.fillStyle = shade(P.wall, 0.7);
    x.fillRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6);
    for (let r = 0; r < rows; r++) {
      const ya = y0 + ((y1 - y0) * r) / rows, yb = ya + (y1 - y0) / rows;
      x.fillStyle = shade(P.wall, 0.5);
      x.fillRect(x0, ya, x1 - x0, yb - ya);
      let cx = x0 + 2;
      while (cx < x1 - 6) {
        const s = sort(goods), w = 5 + R() * 7, h = (yb - ya - 4) * (0.5 + R() * 0.42), n = 2 + ((R() * 4) | 0);
        for (let k = 0; k < n && cx < x1 - 4; k++) {
          const ww = Math.min(w, x1 - 2 - cx), top = yb - 2 - h;
          x.fillStyle = s.c;
          x.fillRect(cx, top, ww, h);
          if (s.l) {
            x.fillStyle = s.l;
            x.fillRect(cx, top + h * 0.38, ww, h * 0.28);
          }
          x.fillStyle = "rgba(255,255,255,0.18)";
          x.fillRect(cx, top, ww, 1.2);
          x.fillStyle = "rgba(0,0,0,0.22)";
          x.fillRect(cx + ww - 0.8, top, 0.8, h);
          cx += w + 0.8;
        }
        cx += 1.2;
      }
      shelfShadow([[x0, ya], [x1, ya], [x1, ya + (yb - ya) * 0.55], [x0, ya + (yb - ya) * 0.55]], ya, ya + (yb - ya) * 0.55);
      x.fillStyle = "#cfc8bc";
      x.fillRect(x0, yb - 2, x1 - x0, 3);
      x.fillStyle = "#f6f3ea";
      for (let px = x0 + 6; px < x1 - 6; px += 22 + R() * 10) x.fillRect(px, yb - 1.5, 5, 2.4);
    }
  };
  if (kind === 0) {
    // Bäcker/Café: Brotregal und Tafeln an der Rückwand, Glastheke vorn, Hängelampen
    const bread = (R) => ["#b5773a", "#c98b45", "#9a5f2a", "#d9a560"][(R() * 4) | 0];
    backShelf(BX0 + 14, BX0 + 150, BY0 + 70, BY1 - 30, 3, bread);
    for (let i = 0; i < 3; i++) {
      const mx = BX0 + 165 + i * 40;
      x.fillStyle = "#2b2622";
      x.fillRect(mx, BY0 + 14, 34, 46);
      x.fillStyle = "rgba(240,232,214,0.85)";
      for (let l = 0; l < 6; l++) x.fillRect(mx + 4, BY0 + 20 + l * 6.5, 14 + R() * 12, 2);
    }
    x.fillStyle = "#9aa1a8";
    x.fillRect(BX1 - 92, BY0 + 92, 46, 40);
    x.fillStyle = "#3a3f45";
    x.fillRect(BX1 - 86, BY0 + 100, 34, 18);
    wallShelf(true, 3, 0.35, 0.95, 0.3, 0.62, bread);
    // Theke: Front aus Holz, Glasaufsatz mit Gebäck
    poly([[40, 352], [472, 352], [472, 470], [40, 470]], "#6b4a32");
    poly([[40, 352], [472, 352], [452, 330], [60, 330]], "#d9d2c5");
    x.fillStyle = "rgba(220,235,240,0.55)";
    x.fillRect(64, 292, 384, 40);
    for (let i = 0; i < 26; i++) {
      x.fillStyle = ["#c98b45", "#e8c27a", "#d46a7a", "#f2ead8", "#8a5a2a"][(R() * 5) | 0];
      x.beginPath();
      x.ellipse(76 + i * 14.5, 324 - R() * 6, 6, 4, 0, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = "#4a3324";
    for (let i = 0; i < 6; i++) x.fillRect(52 + i * 72, 380, 60, 4);
    // Hängelampen
    for (const lx of [150, 256, 362]) {
      x.strokeStyle = "#2b2b2b";
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(lx, 30);
      x.lineTo(lx, 150);
      x.stroke();
      const g = x.createRadialGradient(lx, 160, 2, lx, 166, 58);
      g.addColorStop(0, "rgba(255,226,170,0.95)");
      g.addColorStop(1, "rgba(255,210,140,0)");
      x.fillStyle = g;
      x.fillRect(lx - 64, 100, 128, 132);
      x.fillStyle = "#2f3a34";
      x.beginPath();
      x.ellipse(lx, 158, 26, 14, 0, Math.PI, 0);
      x.fill();
    }
  } else if (kind === 1) {
    // Laden mit Regalen an beiden Seiten, an der Rückwand und einem Mittelregal
    wallShelf(true, 5, 0.05, 0.98, 0.12, 0.88);
    wallShelf(false, 5, 0.05, 0.98, 0.12, 0.88);
    backShelf(BX0 + 10, BX1 - 10, BY0 + 30, BY1 - 12, 5);
    poly([[176, 292], [336, 292], [350, 300], [162, 300]], "#d8d2c6");
    x.fillStyle = shade(P.wall, 0.45);
    x.fillRect(162, 300, 188, 92);
    for (let r = 0; r < 3; r++) {
      let cx = 166;
      while (cx < 344) {
        const s = sort(), w = 7 + R() * 8, h = 18 + R() * 8, n = 1 + ((R() * 3) | 0);
        for (let k = 0; k < n && cx < 344; k++) {
          const ww = Math.min(w, 346 - cx), top = 300 + r * 30 + (28 - h);
          x.fillStyle = s.c;
          x.fillRect(cx, top, ww, h);
          x.fillStyle = s.l;
          x.fillRect(cx, top + h * 0.4, ww, h * 0.26);
          x.fillStyle = "rgba(0,0,0,0.22)";
          x.fillRect(cx + ww - 1, top, 1, h);
          cx += w + 1;
        }
        cx += 1.5;
      }
      const g = x.createLinearGradient(0, 300 + r * 30, 0, 316 + r * 30);
      g.addColorStop(0, "rgba(0,0,0,0.38)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g;
      x.fillRect(162, 300 + r * 30, 188, 16);
    }
    // Kasse vorn rechts
    poly([[410, 352], [512, 336], [512, 346], [410, 360]], "#c9c4ba");
    poly([[410, 360], [512, 346], [512, 480], [410, 470]], "#6a737c");
    x.fillStyle = "#1c2026";
    x.fillRect(430, 318, 34, 26);
    x.fillStyle = "#7fc3e8";
    x.fillRect(433, 321, 28, 18);
  } else if (kind === 2) {
    // Mode: Kleiderstangen an den Seitenwänden, Spiegel und Fächer an der Rückwand, Puppe, Tisch
    const cloth = ["#1f2a44", "#8a2f3a", "#d8cfc0", "#3f5a3a", "#b06a3a", "#2c2c2c", "#c9b49a", "#5a6f8a", "#e2dcd2"];
    for (const left of [true, false]) {
      const a = side(left, 0.1, 0.36), b = side(left, 0.9, 0.36);
      x.strokeStyle = "#b8bcc2";
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(a[0], a[1]);
      x.lineTo(b[0], b[1]);
      x.stroke();
      for (let i = 0; i < 14; i++) {
        const t = 0.12 + i * 0.056, tb = t + 0.045;
        const len = 0.24 + R() * 0.12;
        const p0 = side(left, t, 0.37), p1 = side(left, tb, 0.37), p2 = side(left, tb, 0.37 + len), p3 = side(left, t, 0.37 + len);
        poly([p0, p1, p2, p3], cloth[(R() * cloth.length) | 0]);
      }
    }
    x.fillStyle = "#c9ccd0";
    x.fillRect(BX0 + 104, BY0 + 18, 80, 150);
    const mg = x.createLinearGradient(BX0 + 108, BY0 + 22, BX0 + 180, BY0 + 164);
    mg.addColorStop(0, "#e8eef3");
    mg.addColorStop(0.5, "#aab6c0");
    mg.addColorStop(1, "#d6dee4");
    x.fillStyle = mg;
    x.fillRect(BX0 + 108, BY0 + 22, 72, 142);
    backShelf(BX0 + 12, BX0 + 92, BY0 + 26, BY1 - 40, 4, (R) => cloth[(R() * cloth.length) | 0]);
    backShelf(BX1 - 92, BX1 - 12, BY0 + 26, BY1 - 40, 4, (R) => cloth[(R() * cloth.length) | 0]);
    // Tisch mit Stapeln
    poly([[200, 330], [312, 330], [330, 346], [182, 346]], "#e9e2d6");
    x.fillStyle = "#8b7b68";
    x.fillRect(186, 346, 140, 40);
    for (let i = 0; i < 5; i++) {
      x.fillStyle = cloth[(R() * cloth.length) | 0];
      x.fillRect(196 + i * 24, 318 - R() * 6, 18, 14);
    }
    // Schaufensterpuppe vorn links
    x.fillStyle = "#e6e2dc";
    x.beginPath();
    x.arc(108, 228, 14, 0, Math.PI * 2);
    x.fill();
    poly([[92, 248], [124, 248], [138, 370], [78, 370]], "#7a2f3a");
    x.fillStyle = "#2c2c2c";
    x.fillRect(104, 370, 8, 70);
    x.fillRect(84, 438, 48, 6);
  } else if (kind >= 4) {
    // Räume hinter den Glasbändern: Punkt im Raum (u quer 0–1, v Höhe 0 Decke – 1 Boden, t Tiefe 0 vorn – 1 Rückwand)
    const pt = (u, v, t) => {
      const x0 = BX0 * t, x1 = 512 + (BX1 - 512) * t, y0 = BY0 * t, y1 = 512 + (BY1 - 512) * t;
      return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v];
    };
    const slab = (u0, u1, v, t0, t1, fill) => poly([pt(u0, v, t0), pt(u1, v, t0), pt(u1, v, t1), pt(u0, v, t1)], fill);
    const face = (u0, u1, v0, v1, t, fill) => poly([pt(u0, v0, t), pt(u1, v0, t), pt(u1, v1, t), pt(u0, v1, t)], fill);
    // Deckenleuchten (Lichtfelder) in Reihen
    for (const t of [0.12, 0.42, 0.72])
      for (const [u0, u1] of [[0.18, 0.4], [0.6, 0.82]]) {
        slab(u0, u1, 0.004, t, t + 0.12, "#fffaf0");
        slab(u0 - 0.02, u1 + 0.02, 0.006, t - 0.015, t + 0.135, "rgba(255,250,235,0.35)");
      }
    const VD = 0.72, VM = 0.55;
    if (kind === 4) {
      // Großraumbüro: Whiteboard und Uhr an der Rückwand, drei Reihen Schreibtische mit Bildschirmen und Stühlen
      x.fillStyle = "#f4f6f7";
      x.fillRect(BX0 + 70, BY0 + 40, 150, 70);
      x.strokeStyle = "#8a9098";
      x.lineWidth = 2;
      x.strokeRect(BX0 + 70, BY0 + 40, 150, 70);
      x.strokeStyle = "#3a6ab0";
      for (let l = 0; l < 4; l++) {
        x.beginPath();
        x.moveTo(BX0 + 82, BY0 + 54 + l * 13);
        x.lineTo(BX0 + 120 + R() * 80, BY0 + 54 + l * 13);
        x.stroke();
      }
      x.fillStyle = "#f4f4f2";
      x.beginPath();
      x.arc(BX1 - 50, BY0 + 56, 14, 0, Math.PI * 2);
      x.fill();
      x.strokeStyle = "#30343a";
      x.stroke();
      for (const t of [0.78, 0.5, 0.24])
        for (const [u0, u1] of [[0.1, 0.42], [0.58, 0.9]]) {
          // Tischplatte mit Kante und Beinen, zwei Bildschirme, Bürostühle davor
          slab(u0, u1, VD, t, t + 0.07, "#e3ded4");
          face(u0, u1, VD, VD + 0.02, t, "#b9b2a6");
          face(u0 + 0.01, u0 + 0.02, VD + 0.02, 1, t + 0.004, "#8a8378");
          face(u1 - 0.02, u1 - 0.01, VD + 0.02, 1, t + 0.004, "#8a8378");
          for (const um of [u0 + 0.06, u1 - 0.14]) {
            face(um, um + 0.08, VM + 0.05, VD - 0.005, t + 0.045, "#1c2026");
            face(um + 0.005, um + 0.075, VM + 0.056, VD - 0.012, t + 0.044, ["#86c4ea", "#a6d8f0", "#dfe8ee"][(R() * 3) | 0]);
          }
          for (const uc of [u0 + 0.07, u1 - 0.13]) {
            face(uc, uc + 0.06, VD - 0.07, VD + 0.05, t - 0.05, "#3a4048");
            face(uc + 0.026, uc + 0.034, VD + 0.05, VD + 0.16, t - 0.05, "#2b3138");
          }
        }
    } else {
      // Besprechungsraum: Bildschirm an der Rückwand, langer Tisch mit Stühlen, Pflanze in der Ecke
      x.fillStyle = "#1c2026";
      x.fillRect(BX0 + 90, BY0 + 36, 110, 64);
      const sg = x.createLinearGradient(0, BY0 + 40, 0, BY0 + 96);
      sg.addColorStop(0, "#5a8ad0");
      sg.addColorStop(1, "#2a4a8a");
      x.fillStyle = sg;
      x.fillRect(BX0 + 94, BY0 + 40, 102, 56);
      x.fillStyle = "rgba(255,255,255,0.8)";
      x.fillRect(BX0 + 104, BY0 + 52, 50, 5);
      x.fillRect(BX0 + 104, BY0 + 64, 70, 3);
      x.fillRect(BX0 + 104, BY0 + 72, 60, 3);
      // Stühle an beiden Längsseiten (Rückenlehnen ragen über die Tischkante)
      for (const t of [0.8, 0.66, 0.52, 0.38]) {
        face(0.25, 0.3, VD - 0.1, VD + 0.04, t, "#4a5058");
        face(0.7, 0.75, VD - 0.1, VD + 0.04, t, "#4a5058");
      }
      slab(0.3, 0.7, VD, 0.26, 0.86, "#d8cfc0");
      face(0.3, 0.7, VD, VD + 0.025, 0.26, "#9a8e7c");
      face(0.48, 0.52, VD + 0.025, 1, 0.34, "#6a6258");
      face(0.42, 0.47, VD - 0.1, VD + 0.06, 0.2, "#4a5058");
      face(0.53, 0.58, VD - 0.1, VD + 0.06, 0.2, "#4a5058");
      // Pflanze vorn rechts
      x.fillStyle = "#5a4a3a";
      x.fillRect(452, 420, 40, 56);
      x.beginPath();
      for (let i = 0; i < 9; i++) {
        const px = 472 + (R() - 0.5) * 46, py = 400 - R() * 70, pr = 14 + R() * 8;
        x.moveTo(px + pr, py);
        x.arc(px, py, pr, 0, Math.PI * 2);
      }
      x.fillStyle = "#3f7a3a";
      x.fill();
    }
  } else {
    // Büro (Reisebüro, Versicherung …): Plakate, zwei Schreibtische mit Bildschirm, Pflanze
    const posters = [["#5fa8e0", "#2d79b8", "#e8d2a0"], ["#f0b060", "#c04a3a", "#3a5a8a"], ["#6fc0a8", "#2f7a6a", "#f2e6c8"]];
    posters.forEach(([a, b, c], i) => {
      const px = BX0 + 22 + i * 94;
      const g = x.createLinearGradient(0, BY0 + 26, 0, BY0 + 120);
      g.addColorStop(0, a);
      g.addColorStop(0.6, b);
      g.addColorStop(1, c);
      x.fillStyle = "#f4f4f2";
      x.fillRect(px - 3, BY0 + 23, 76, 100);
      x.fillStyle = g;
      x.fillRect(px, BY0 + 26, 70, 94);
    });
    x.fillStyle = "#2a4a7a";
    x.fillRect(BX0 + 30, BY0 + 140, BX1 - BX0 - 60, 14);
    for (const [dx, w] of [[96, 150], [286, 150]]) {
      poly([[dx, 330], [dx + w, 330], [dx + w + 14, 346], [dx - 14, 346]], "#d9d4ca");
      x.fillStyle = "#b9b2a6";
      x.fillRect(dx - 14, 346, w + 28, 12);
      x.fillStyle = "#6a6258";
      x.fillRect(dx - 8, 358, 8, 70);
      x.fillRect(dx + w, 358, 8, 70);
      x.fillStyle = "#1c2026";
      x.fillRect(dx + w / 2 - 30, 280, 60, 40);
      x.fillStyle = "#86c4ea";
      x.fillRect(dx + w / 2 - 27, 283, 54, 32);
      x.fillStyle = "#1c2026";
      x.fillRect(dx + w / 2 - 4, 320, 8, 10);
      x.fillStyle = "#2b3138";
      x.fillRect(dx + w / 2 - 22, 372, 44, 40);
      x.fillRect(dx + w / 2 - 18, 340, 36, 34);
    }
    x.fillStyle = "#6a4a3a";
    x.fillRect(462, 410, 34, 50);
    for (let i = 0; i < 9; i++) {
      x.fillStyle = ["#3f7a3a", "#2f6a34", "#5a9a4a"][i % 3];
      x.beginPath();
      x.arc(479 + (R() - 0.5) * 40, 380 - R() * 60, 14 + R() * 8, 0, Math.PI * 2);
      x.fill();
    }
  }
  // Licht von oben, zu den Rändern dunkler (wirkt wie ein echter, ausgeleuchteter Raum)
  const v = x.createRadialGradient(256, 200, 80, 256, 260, 400);
  v.addColorStop(0, "rgba(255,248,232,0.08)");
  v.addColorStop(1, "rgba(20,16,12,0.42)");
  x.fillStyle = v;
  x.fillRect(0, 0, 512, 512);
}

// Sammelt Fensterteile und baut daraus InstancedMeshes
export class WindowBatch {
  constructor(q) {
    this.q = q;
    this.items = {};
    this.o = new Object3D();
    this.R = rng(42);
    this.RD = rng(4242); // eigene Folge für Gardinen (die erleuchteten Fenster bleiben dieselben)
    this.RS = rng(777); // und für die Regenspuren
  }
  push(kind, x, y, z, ry, sx, sy, sz = 1, tint = null) {
    (this.items[kind] ||= []).push({ x, y, z, ry, sx, sy, sz, tint });
  }
  // Fenster an Weltposition (Mitte der Öffnung), Blickrichtung ry
  // shop: Ladenart 0–3 (Schaufenster mit Ladeninnerem, immer beleuchtet), sonst Wohnungsfenster
  // group: Kennung des Hauses (alle Fenster eines Hauses bekommen dieselbe Rahmenfarbe)
  window(x, y, z, ry, w, h, { lit = 0.4, style = "classic", balcony = false, shop = -1, group = null } = {}) {
    for (const k of ["frame", "glass", "back"]) this.push(k, x, y, z, ry, w, h);
    if (this.q.name !== "niedrig") this.push(style === "old" ? "sashO" : "sashC", x, y, z, ry, w, h, 1, sashColor(style, group));
    this.push("sill", x, y, z, ry, w, h);
    // Regenspuren unter der Bank (nicht auf „Niedrig“, nicht unter Schaufenstern)
    if (this.q.name !== "niedrig" && shop < 0) this.push("stain", x, y, z, ry, w, h, 1, (this.RS() * 4) | 0);
    if (style === "old" && this.q.name !== "niedrig") this.push("key", x, y, z, ry, w, h);
    if (balcony && this.q.name !== "niedrig") this.push("balcony", x, y, z, ry, Math.max(1, w * 0.9), Math.max(1, h * 0.75));
    // Zufallsfolge wie bisher (gleiche erleuchtete Wohnungen wie vor den Ladenbildern)
    if (this.R() < lit) {
      const t = (this.R() * 4) | 0;
      if (shop >= 0) this.push("shop", x, y, z, ry, w, h, 1, shop);
      else this.push("lit", x, y, z, ry, w, h, 1, t);
    } else if (shop >= 0) this.push("shop", x, y, z, ry, w, h, 1, shop);
    // Wohnungen ohne Licht: meist Gardinen, Scheibengardinen oder ein Rollo (nicht auf „Niedrig“)
    else if (this.q.name !== "niedrig" && this.RD() < 0.7) this.push("drape", x, y, z, ry, w, h, 1, [0, 0, 1, 2, 3, 0, 2][(this.RD() * 7) | 0]);
  }
  build(parent, shadows) {
    const U = ugeo();
    // helle, spiegelnde Scheiben (zeigen den Himmel), dahinter dunkler Raum
    // etwas dunkler als früher: echte Scheiben wirken tagsüber dunkel und spiegeln nur den Himmel
    // seit 2.7 etwas durchsichtiger (0,82 → 0,7): Gardinen und Rollos dahinter sind zu sehen
    const G = glass("#8496a6", { opacity: 0.7, roughness: 0.04, metalness: 0.92, envMapIntensity: 1.25 });
    const mats = {
      frame: surface("#e9e6df", { roughness: 0.62, vertexColors: true }),
      sashO: null,
      sashC: null,
      sill: surface("#d7d2c8", { roughness: 0.7 }),
      key: surface("#d9cfbd", { roughness: 0.8 }),
      glass: G,
      back: surface("#262c34", { roughness: 0.9 }),
      // tagsüber vom Fensterlicht angestrahlt (Eigenleuchten über dasselbe Bild), nachts dunkel
      drape: surface("#ffffff", { map: drapeTexture(), alphaTest: 0.5, roughness: 0.95, emissive: "#ffffff", emissiveMap: drapeTexture(), emissiveIntensity: 0.32 }),
      // Regenspuren: durchscheinend, wie die Wand beleuchtet und beschattet; knapp vor der Wand gezeichnet
      stain: this.q.name === "niedrig" ? null : surface("#ffffff", { map: stainTexture(), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
      lit: new MeshBasicMaterial({ map: roomTexture(), color: new Color(0, 0, 0) }),
      // Felder: 512 px (Hoch/Ultra), 384 px (Mittel, Handy), 256 px (Niedrig)
      shop: new MeshBasicMaterial({ map: shopTexture(this.q.name === "niedrig" ? 256 : this.q.name === "mittel" ? 384 : 512), color: new Color(0, 0, 0) }),
      balcony: metal("#3a3f46", { roughness: 0.55, metalness: 0.6 }),
      mullV: metal("#59616b", { roughness: 0.4, metalness: 0.7 }),
      band: surface("#cfd4d8", { roughness: 0.6 }),
    };
    mats.sashO = mats.sashC = surface("#ffffff", { roughness: 0.48, vertexColors: true });
    // Raumtiefe hinter der Scheibe (nicht auf „Niedrig“)
    if (this.q.name !== "niedrig") {
      interiorMapping(mats.lit, 4, 0, 3.6, [-1.0, 1.0, -1.1, 0.72]);
      interiorMapping(mats.shop, SHOP_CELLS, 1, 4.5);
    }
    this.meshes = {};
    for (const [k, list] of Object.entries(this.items)) {
      if (!list.length) continue;
      let geom = U[k];
      if (k === "lit" || k === "shop" || k === "drape" || k === "stain") {
        // mehrere Räume (bzw. Ladenarten) aus einer Textur: UV-Versatz je Gruppe über eigene Geometrien
        const cells = k === "shop" ? SHOP_CELLS : 4;
        const groups = Array.from({ length: cells }, (_, t) => list.filter((it) => (it.tint | 0) === t));
        groups.forEach((gl, t) => {
          if (!gl.length) return;
          const g = (k === "drape" || k === "stain" ? U[k] : U.lit).clone();
          const uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + t) / cells);
          this.instanced(k + t, g, mats[k], gl, parent, false, (k === "drape" || k === "stain") && shadows);
        });
        continue;
      }
      this.instanced(k, geom, mats[k], list, parent, shadows && ["frame", "sill", "balcony", "band"].includes(k), shadows && k !== "lit");
    }
    this.litMat = mats.lit;
    this.drapeMat = this.items.drape?.length ? mats.drape : null;
    this.shopMat = this.items.shop?.length ? mats.shop : null;
    if (!this.shopMat) mats.shop.dispose();
    this.glassMat = G;
    this.glassBase = G.opacity;
    this.parent = parent;
    return this;
  }
  instanced(key, geom, mat, list, parent, cast, receive) {
    const m = new InstancedMesh(geom, mat, list.length);
    const o = this.o;
    list.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.rotation.set(0, it.ry, 0);
      o.scale.set(it.sx, it.sy, it.sz);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    // Fensterrahmen: Farbe je Haus (ohne Angabe gebrochenes Weiß)
    if (key === "sashO" || key === "sashC") {
      const w = new Color("#e9e6df");
      list.forEach((it, i) => m.setColorAt(i, it.tint || w));
    }
    // Scheiben leicht unterschiedlich getönt (Spiegelung wirkt lebendiger)
    if (key === "glass") {
      const c = new Color();
      list.forEach((it, i) => m.setColorAt(i, c.setRGB(1, 1, 1).multiplyScalar(0.78 + this.R() * 0.3).lerp(new Color(0.8, 0.9, 1), this.R() * 0.25)));
    }
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.userData.sharedGeo = !/^(lit|shop|drape|stain)\d$/.test(key);
    parent.add(m);
    this.meshes[key] = m;
  }
  // nachts beleuchtete Fenster (Bloom auf „Hoch“)
  setNight(lit) {
    if (!this.litMat) return;
    // tagsüber schwach sichtbare Räume hinter der Scheibe, nachts hell erleuchtet
    // Glas spiegelt nur ~8 %: tagsüber überstrahlt der helle Himmel den Raum dahinter, nachts
    // spiegelt die dunkle Straße kaum – erleuchtete Zimmer sind dann klar durch die Scheibe zu sehen
    const k = 0.14 + lit * (this.q.post ? 1.12 : 0.9);
    this.litMat.color.setRGB(k, k, k);
    // Läden sind auch tagsüber beleuchtet (gedämpft durch die spiegelnde Scheibe), nachts heller
    const ks = 0.34 + lit * (this.q.post ? 0.56 : 0.5);
    if (this.shopMat) this.shopMat.color.setRGB(ks, ks, ks);
    if (this.glassMat) this.glassMat.opacity = this.glassBase * (1 - lit * 0.55);
    if (this.drapeMat) this.drapeMat.emissiveIntensity = 0.32 * (1 - lit);
  }
}

// Wandmaterial je Fassadenstil (mit Normal- und Rauheitskarte)
// photo: Fassadenfoto (fbrick, fklinker, fsand, fbeton) statt der Art aus dem Stil; color tönt es nur
export function wallMaterial(q, style, color, w, h, photo = null) {
  const kind = photo || (style === "old" ? "stone" : style === "shop" ? "brick" : style === "glass" ? "concrete" : "plaster");
  // Backstein behält seine Farbe, die Hausfarbe tönt nur leicht
  if (kind === "brick") color = new Color(color).lerp(new Color("#c98a6a"), 0.78);
  const size = q.tex >= 512 ? 512 : q.tex >= 256 ? 256 : 128;
  const tile = photo ? 1 : kind === "stone" ? 2.6 : kind === "brick" ? 3.2 : 4;
  const set = pbrRepeat(pbrSet(kind, size), photo ? w : Math.max(1, w / tile), photo ? h : Math.max(1, h / tile));
  if (q.name === "niedrig") return surface(color, { map: set.map });
  return weathered(surface(color, { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1 }), kind === "brick" || kind === "fbrick" || kind === "fklinker" ? { grime: 0.18, mottle: 0.06 } : undefined);
}

// Fenster auf allen vier Seiten eines Quaders verteilen
// b: Gebäude {x, z, face}, dims {w, h, d}, style, opts {skipFront: [x0, x1], shopFront, residential}
export function placeWindows(batch, b, { w, h, d }, style, opts = {}) {
  const base = 0.9;
  const floors = Math.max(1, Math.round((h - base) / 3.2));
  const fh = (h - base) / floors;
  const sides = [
    { nx: 0, nz: 1, len: w, off: d / 2 },
    { nx: 0, nz: -1, len: w, off: d / 2 },
    { nx: 1, nz: 0, len: d, off: w / 2 },
    { nx: -1, nz: 0, len: d, off: w / 2 },
  ];
  const front = b.face || 1;
  for (const s of sides) {
    const ry = Math.atan2(s.nx, s.nz);
    const isFront = s.nz === front && s.nx === 0;
    if (style === "glass") {
      // Glasbänder je Geschoss mit Pfosten
      for (let f = 0; f < floors; f++) {
        if (isFront && f === 0) continue;
        const cy = base + f * fh + fh * 0.52;
        const gw = s.len - 0.7, gh = fh - 0.75;
        const cx = b.x + s.nx * s.off, cz = b.z + s.nz * s.off;
        batch.push("glass", cx, cy, cz, ry, gw, gh);
        batch.push("back", cx, cy, cz, ry, gw, gh);
        const n = Math.max(2, Math.round(gw / 1.5));
        for (let i = 0; i <= n; i++) {
          const t = -gw / 2 + (i * gw) / n;
          batch.push("mullV", cx + Math.cos(ry) * t, cy, cz - Math.sin(ry) * t, ry, 1, gh + 0.1);
        }
        // Büros zwischen den Pfosten: je Feld ein eigener Raum, gut die Hälfte erleuchtet. Früher lag ein
        // einziges Zimmer-Bild über dem ganzen Band (bis 8 m breit) – nachts eine flache weiße Fläche.
        const sw = gw / n;
        for (let i = 0; i < n; i++) {
          if (batch.R() > 0.55) continue;
          const t = -gw / 2 + (i + 0.5) * sw;
          const r = batch.R();
          batch.push("shop", cx + Math.cos(ry) * t, cy, cz - Math.sin(ry) * t, ry, sw - 0.08, gh, 1, r < 0.5 ? 4 : r < 0.8 ? 5 : 3);
        }
        // Brüstungsband unter dem Glas
        batch.push("band", cx, base + f * fh + 0.18, cz, ry, s.len - 0.3, 0.36);
      }
      continue;
    }
    const cols = Math.max(1, Math.floor((s.len - 1.2) / 2.55));
    const span = s.len - 1.4;
    for (let f = 0; f < floors; f++) {
      if (isFront && f === 0 && opts.shopFront) continue;
      for (let i = 0; i < cols; i++) {
        const t = cols === 1 ? 0 : -span / 2 + (i + 0.5) * (span / cols);
        if (isFront && f === 0 && Math.abs(t) < 1.9) continue; // Eingang frei lassen
        // hinter dem Leuchtschild keine Fenster
        if (isFront && opts.sign && Math.abs(base + f * fh + fh * 0.5 - opts.sign.y) < 1.5 && Math.abs(t) < opts.sign.w / 2 + 0.7) continue;
        const ww = style === "old" ? 1.15 : 1.3, wh = style === "old" ? Math.min(1.95, fh * 0.6) : Math.min(1.6, fh * 0.52);
        const cy = base + f * fh + fh * 0.5;
        const px = b.x + s.nx * s.off + Math.cos(ry) * t;
        const pz = b.z + s.nz * s.off - Math.sin(ry) * t;
        batch.window(px, cy, pz, ry, ww, wh, { style, lit: 0.4, balcony: opts.residential && f > 0 && isFront && i % 2 === 0, group: b.id ?? `${b.x},${b.z}` });
      }
    }
  }
  return { floors, fh };
}

// Satteldach mit Ziegeln, Ortgang, Regenrinnen und Fallrohren (lokale Koordinaten des Gebäudes)
export function gableRoof(q, grp, { w, h, d, color }, shadows) {
  const rh = Math.min(4.2, Math.max(1.6, Math.min(w, d) * 0.42));
  const over = 0.45;
  const sh = new Shape();
  sh.moveTo(-w / 2 - over, 0);
  sh.lineTo(0, rh);
  sh.lineTo(w / 2 + over, 0);
  sh.lineTo(w / 2 + over, -0.18);
  sh.lineTo(0, rh - 0.18);
  sh.lineTo(-w / 2 - over, -0.18);
  sh.closePath();
  const roofG = new ExtrudeGeometry(sh, { depth: d + over * 2, bevelEnabled: false });
  roofG.translate(0, h + 0.05, -(d + over * 2) / 2);
  const size = q.tex >= 512 ? 512 : 256;
  const set = pbrRepeat(pbrSet("roof", size), (d + 1) / 1.6, Math.hypot(w / 2, rh) / 1.2);
  const mat = q.name === "niedrig" ? surface(color) : surface(color, { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1 });
  // UV entlang der Dachflächen (für die Ziegelreihen)
  const pos = roofG.attributes.position, uv = roofG.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getZ(i) + d / 2 + over) / (d + 2 * over), (h + rh - pos.getY(i)) / rh);
  const roof = new Mesh(roofG, mat);
  roof.castShadow = roof.receiveShadow = shadows;
  grp.add(roof);
  // Giebelwände (Dreiecke in Wandfarbe)
  const gs = new Shape();
  gs.moveTo(-w / 2, 0);
  gs.lineTo(0, rh - 0.12);
  gs.lineTo(w / 2, 0);
  gs.closePath();
  const gable = new ExtrudeGeometry(gs, { depth: d - 0.02, bevelEnabled: false });
  gable.translate(0, h + 0.02, -(d - 0.02) / 2);
  return { roof, gable, rh };
}
// Walmdach (Hip roof) für ältere Hauptgebäude: vier geneigte Flächen mit Ziegeln, Dachüberstand
// mit Untersicht und Traufbrett, Gauben mit Fenstern auf den Längsseiten, Schornsteine.
// So sehen Rathaus, Schule oder Sparkasse aus wie in einer echten Altstadt statt wie Kartons.
// Gibt die Glasmaterialien der Gauben zurück (nachts teils erleuchtet).
export function hipRoof(q, grp, { w, h, d, color, pitch = 38, dormers = false, chimneys = 1, seed = 1 }, shadows) {
  const o = 0.5, W = w + 2 * o, D = d + 2 * o;
  const alongX = W >= D;
  const L = alongX ? W : D, S = alongX ? D : W; // lange und kurze Seite
  const t = Math.tan((pitch * Math.PI) / 180);
  const rh = (S / 2) * t, half = (L - S) / 2; // Firsthöhe, halbe Firstlänge
  const y0 = h + 0.06;
  // Eckpunkte im Dach-Koordinatensystem (u entlang der langen Seite, v quer), dann nach x/z
  const P = (u, v, y) => (alongX ? [u, y, v] : [v, y, u]);
  const pos = [], uv = [], nrm = [];
  const tri = (a, b, c, ua, ub, uc) => {
    // Flächennormale (nach außen/oben)
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    if (n[1] < 0) {
      [b, c] = [c, b];
      [ub, uc] = [uc, ub];
      n = n.map((x) => -x);
    }
    const l = Math.hypot(...n) || 1;
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) {
      pos.push(...p);
      uv.push(...u);
      nrm.push(n[0] / l, n[1] / l, n[2] / l);
    }
  };
  const slope = Math.hypot(S / 2, rh); // Länge der Dachfläche von Traufe bis First
  const TU = 1.6, TV = 1.2; // Ziegel-Kachel in Metern
  // Längsseiten (Trapeze): Traufe bei v = ±S/2, First bei v = 0
  for (const sv of [-1, 1]) {
    const e0 = P(-L / 2, (sv * S) / 2, y0), e1 = P(L / 2, (sv * S) / 2, y0), r0 = P(-half, 0, y0 + rh), r1 = P(half, 0, y0 + rh);
    const ue0 = [-L / 2 / TU, 0], ue1 = [L / 2 / TU, 0], ur0 = [-half / TU, slope / TV], ur1 = [half / TU, slope / TV];
    tri(e0, e1, r1, ue0, ue1, ur1);
    tri(e0, r1, r0, ue0, ur1, ur0);
  }
  // Walmflächen (Dreiecke) an den Schmalseiten
  const hipSlope = Math.hypot((L - 2 * half) / 2, rh);
  for (const su of [-1, 1]) {
    const e0 = P((su * L) / 2, -S / 2, y0), e1 = P((su * L) / 2, S / 2, y0), r = P(su * half, 0, y0 + rh);
    tri(e0, e1, r, [-S / 2 / TU, 0], [S / 2 / TU, 0], [0, hipSlope / TV]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  const size = q.tex >= 512 ? 512 : 256;
  const set = q.name === "niedrig" ? null : pbrRepeat(pbrSet("roof", size), 1, 1);
  const mat = set ? surface(color, { map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap, roughness: 1, side: DoubleSide }) : surface(color, { side: DoubleSide });
  const roof = new Mesh(g, mat);
  roof.castShadow = roof.receiveShadow = shadows;
  grp.add(roof);
  // Traufbrett rundum und dunkle Untersicht des Überstands
  const fasc = surface(new Color(color).multiplyScalar(0.55), { roughness: 0.8 });
  const fg = mergeGeometries([box(W, 0.2, 0.06, 0, y0 - 0.08, D / 2), box(W, 0.2, 0.06, 0, y0 - 0.08, -D / 2), box(0.06, 0.2, D, W / 2, y0 - 0.08, 0), box(0.06, 0.2, D, -W / 2, y0 - 0.08, 0)]);
  const fm = new Mesh(fg, fasc);
  fm.castShadow = shadows;
  grp.add(fm);
  const soffit = new Mesh(new BoxGeometry(W, 0.04, D), surface("#3b3631", { roughness: 0.9 }));
  soffit.position.y = y0 - 0.17;
  soffit.receiveShadow = shadows;
  grp.add(soffit);
  // Gauben auf beiden Längsseiten
  const panes = [];
  const R = rng(seed);
  if (dormers && rh > 2.2 && half > 1.5) {
    const n = Math.max(1, Math.min(5, Math.floor((2 * half + 2) / 4.2)));
    const dw = 1.5, dh = 1.5;
    const dz = 0.42; // Lage auf der Dachfläche (Anteil von Traufe zum First)
    const vEdge = (S / 2) * (1 - dz), yBase = y0 + rh * dz;
    const wallM = surface(new Color(color).lerp(new Color("#e9e4da"), 0.75), { roughness: 0.8 });
    const glassM = glass("#3a4652", { opacity: 0.92, roughness: 0.06, metalness: 0.7, emissive: "#ffcf8a", emissiveIntensity: 0 });
    panes.push(glassM);
    const parts = [], cheeks = [], panesG = [];
    for (const sv of [-1, 1])
      for (let i = 0; i < n; i++) {
        const u = n === 1 ? 0 : -half + 0.5 + (i * (2 * half - 1)) / (n - 1);
        // Gaubenkörper: vorne senkrecht, reicht nach hinten bis in die Dachfläche
        const depth = (dh + 0.2) / t + 0.3;
        const cv = sv * (vEdge - depth / 2 + 0.05);
        const bx = alongX ? box(dw, dh, depth, u, yBase + dh / 2, cv) : box(depth, dh, dw, cv, yBase + dh / 2, u);
        cheeks.push(bx);
        // Fenster vorne
        const fv = sv * (vEdge + 0.06);
        panesG.push(alongX ? box(dw - 0.36, dh - 0.4, 0.04, u, yBase + dh / 2 + 0.02, fv) : box(0.04, dh - 0.4, dw - 0.36, fv, yBase + dh / 2 + 0.02, u));
        // kleines Satteldach der Gaube (zwei Platten)
        const rw = dw / 2 + 0.18, rr = 0.55;
        for (const sx of [-1, 1]) {
          const plate = new BoxGeometry(Math.hypot(rw, rr), 0.08, depth + 0.25);
          plate.rotateZ(sx * Math.atan2(rr, rw) * -1);
          plate.translate((sx * rw) / 2, yBase + dh + rr / 2, 0);
          if (!alongX) plate.rotateY(Math.PI / 2);
          plate.translate(alongX ? u : cv + sv * 0.1, 0, alongX ? cv + sv * 0.1 : u);
          parts.push(plate);
        }
      }
    const cm = new Mesh(mergeGeometries(cheeks), wallM);
    cm.castShadow = cm.receiveShadow = shadows;
    const pm = new Mesh(mergeGeometries(panesG), glassM);
    const rm = new Mesh(mergeGeometries(parts), mat);
    rm.castShadow = shadows;
    grp.add(cm, pm, rm);
  }
  // Schornsteine aus Backstein mit Abdeckplatte
  if (chimneys > 0) {
    const brick = surface("#8a4b3a", { roughness: 0.9 });
    const cg = [];
    for (let i = 0; i < chimneys; i++) {
      const u = (R() - 0.5) * Math.max(0.5, 2 * half - 1), v = (R() < 0.5 ? -1 : 1) * (0.6 + R() * (S / 2 - 2.2) * 0.5);
      const yRoof = y0 + rh * (1 - Math.abs(v) / (S / 2));
      const top = y0 + rh + 0.7;
      const hh = top - yRoof + 0.3;
      const [cx, cz] = alongX ? [u, v] : [v, u];
      cg.push(box(0.7, hh + 0.9, 0.55, cx, yRoof - 1.2 + (hh + 0.9) / 2, cz), box(0.86, 0.1, 0.7, cx, top + 0.05, cz));
    }
    const cm = new Mesh(mergeGeometries(cg), brick);
    cm.castShadow = shadows;
    grp.add(cm);
  }
  return { roof, rh, panes };
}
export function gutters(grp, { w, h, d }, shadows) {
  const m = metal("#8c8f93", { roughness: 0.45, metalness: 0.8 });
  const parts = [];
  for (const s of [-1, 1]) {
    const gt = new CylinderGeometry(0.07, 0.07, d + 0.9, 8);
    gt.rotateX(Math.PI / 2);
    gt.translate(s * (w / 2 + 0.5), h + 0.0, 0);
    parts.push(gt);
    for (const zz of [-1, 1]) {
      const dp = new CylinderGeometry(0.05, 0.05, h + 0.05, 8);
      dp.translate(s * (w / 2 + 0.12), h / 2, zz * (d / 2 + 0.12));
      parts.push(dp);
    }
  }
  const mesh = new Mesh(merge(parts), m);
  mesh.castShadow = shadows;
  grp.add(mesh);
}
// Attika (Dachbrüstung) für Flachdächer
export function parapet(grp, { w, h, d, color }, shadows) {
  const t = 0.25, ph = 0.55;
  const g = merge([box(w + 0.2, ph, t, 0, h + ph / 2, d / 2 - t / 2 + 0.1), box(w + 0.2, ph, t, 0, h + ph / 2, -d / 2 + t / 2 - 0.1), box(t, ph, d, w / 2 - t / 2 + 0.1, h + ph / 2, 0), box(t, ph, d, -w / 2 + t / 2 - 0.1, h + ph / 2, 0), box(w + 0.32, 0.08, 0.36, 0, h + ph + 0.04, d / 2 + 0.05), box(w + 0.32, 0.08, 0.36, 0, h + ph + 0.04, -d / 2 - 0.05)]);
  const mesh = new Mesh(g, surface(new Color(color).multiplyScalar(0.92), { roughness: 0.85 }));
  mesh.castShadow = mesh.receiveShadow = shadows;
  grp.add(mesh);
}

// Dachhaut von Flachdächern (seit 2.7): Bitumenbahnen mit Überlappungsnähten, ausgeblichenen
// Flecken, getrockneten Pfützenrändern und Flicken – oder eine Kiesschüttung mit einzelnen Steinen.
// Muster aus der Weltlage, daher für alle Dächer ein Programm; size = Innenmaß zwischen der Attika
// (für den Schmutzrand an der Brüstung; 0 = ohne).
export function roofDeckMaterial(q, kind = "bitumen", size = [0, 0], extra = {}) {
  const m = surface(kind === "kies" ? "#8f8b83" : "#55575a", { roughness: kind === "kies" ? 1 : 0.86, ...extra });
  if (q.name === "niedrig") return m;
  const kies = kind === "kies" ? 1 : 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDeckSize = { value: new Vector2(size[0], size[1]) };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDkP;\nvarying vec2 vDkUv;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vDkP = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vDkUv = uv;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vDkP;
        varying vec2 vDkUv;
        uniform vec2 uDeckSize;
        float dkH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float dkN(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(dkH(i), dkH(i + vec2(1.0, 0.0)), f.x), mix(dkH(i + vec2(0.0, 1.0)), dkH(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float dkLine(float d, float w) { float aa = fwidth(d) + 1e-4; return (1.0 - smoothstep(w - aa, w + aa, abs(d))) * clamp(w / aa, 0.0, 1.0); }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec2 p = vDkP.xz;
          float big = dkN(p * 0.18) * 0.6 + dkN(p * 0.55) * 0.4;
          float tone = 0.8 + 0.34 * big;
          float fine = dkN(p * 9.0) * 0.5 + dkN(p * 23.0) * 0.5;
          // getrocknete Pfützen: dunkle Mulden mit hellerem Kalkrand
          float pud = dkN(p * 0.32 + 7.3);
          float wet = smoothstep(0.6, 0.78, pud + (dkN(p * 3.1) - 0.5) * 0.08);
          float rim = smoothstep(0.035, 0.0, abs(pud - 0.6 + (dkN(p * 4.3) - 0.5) * 0.05)) * (0.4 + 0.6 * dkN(p * 2.2));
          ${kies ? `
          // Kies: Steine in drei Größen, einige dunkler, einige heller
          float st = dkN(p * 38.0), st2 = dkN(p * 61.0 + 3.1);
          float peb = 0.78 + 0.34 * st * st2 + 0.18 * step(0.8, dkH(floor(p * 38.0)));
          diffuseColor.rgb *= tone * peb * (1.0 - 0.2 * wet);
          ` : `
          // Bitumenbahnen (1 m breit) mit hellerer Überlappung und Schattenkante darunter
          float s = fract(p.y + dkN(vec2(p.x * 0.4, floor(p.y))) * 0.04);
          float lap = dkLine(s - 0.04, 0.035), sh = dkLine(s - 0.085, 0.012);
          // Querstöße alle 5–8 m
          float row = floor(p.y);
          float cut = dkLine(fract(p.x / (5.0 + 3.0 * dkH(vec2(row, 3.0)))) - 0.5, 0.01) * step(0.12, s);
          // Flicken: dunkle, frische Bahnstücke
          vec2 pc = floor(p / vec2(3.0, 2.0));
          float hp = dkH(pc + 11.0);
          vec2 pl = fract(p / vec2(3.0, 2.0)) - 0.5;
          float flick = step(0.88, hp) * (1.0 - smoothstep(0.26, 0.28, max(abs(pl.x), abs(pl.y)) + (dkH(pc) - 0.5) * 0.1));
          diffuseColor.rgb *= tone * (0.93 + 0.12 * fine) * (1.0 + 0.1 * lap) * (1.0 - 0.32 * sh) * (1.0 - 0.25 * cut) * (1.0 - 0.28 * flick) * (1.0 - 0.3 * wet);
          `}
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.015, rim * 0.35);
          // Schmutz und etwas Moos an der Attika (wo Wasser und Laub liegen bleiben)
          if (uDeckSize.x > 0.0) {
            vec2 lp = vDkUv * uDeckSize;
            float e = min(min(lp.x, uDeckSize.x - lp.x), min(lp.y, uDeckSize.y - lp.y));
            float dirt = (1.0 - smoothstep(0.0, 0.55 + 0.35 * big, e)) * (0.6 + 0.4 * fine);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.66, 0.52), dirt * 0.75);
          }
        }`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        roughnessFactor *= 1.0 - 0.15 * smoothstep(0.62, 0.8, dkN(vDkP.xz * 0.32 + 7.3));`
      );
  };
  m.customProgramCacheKey = () => "dachhaut-" + kind;
  return m;
}

// Technik auf dem Flachdach (seit 2.7): Klimageräte mit Lüftergitter, Lüftungsrohre mit Hut,
// Dachluke, Lichtkuppel und manchmal eine Antenne. Je Gebäude drei Teile (Metall, Gitter, Glas).
let FANTEX = null;
function fanTexture() {
  if (FANTEX) return FANTEX;
  const n = 128, c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d");
  x.fillStyle = "#9aa0a6";
  x.fillRect(0, 0, n, n);
  x.fillStyle = "#16181b";
  x.beginPath();
  x.arc(n / 2, n / 2, n * 0.44, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = "#7d838a";
  x.lineWidth = 2;
  for (let r = 8; r < n * 0.44; r += 7) {
    x.beginPath();
    x.arc(n / 2, n / 2, r, 0, Math.PI * 2);
    x.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    x.beginPath();
    x.moveTo(n / 2, n / 2);
    x.lineTo(n / 2 + Math.cos(a) * n * 0.44, n / 2 + Math.sin(a) * n * 0.44);
    x.stroke();
  }
  x.fillStyle = "#5c6167";
  x.beginPath();
  x.arc(n / 2, n / 2, 9, 0, Math.PI * 2);
  x.fill();
  FANTEX = new CanvasTexture(c);
  FANTEX.colorSpace = SRGBColorSpace;
  return FANTEX;
}
let ROOFTECH = null;
export function roofTech(grp, { w, d, y, avoid = 0 }, R, shadows) {
  if (!ROOFTECH) ROOFTECH = { metal: metal("#a7acb2", { roughness: 0.45, metalness: 0.65 }), fan: surface("#ffffff", { map: fanTexture(), roughness: 0.6 }), glass: glass("#9fb6c4", { roughness: 0.15 }) };
  const M = [], F = [], G = [];
  const iw = w - 1.6, id = d - 1.6;
  // avoid: Radius um die Dachmitte, der frei bleibt (Glaskuppel des Bundestags)
  const at = (k) => {
    let px = (R() - 0.5) * iw * k, pz = (R() - 0.5) * id * k;
    const r = Math.hypot(px, pz);
    if (avoid && r < avoid) {
      const a = r > 0.01 ? Math.atan2(pz, px) : R() * Math.PI * 2, rr = avoid + 0.6;
      px = Math.max(-iw / 2 + 0.6, Math.min(iw / 2 - 0.6, Math.cos(a) * rr));
      pz = Math.max(-id / 2 + 0.6, Math.min(id / 2 - 0.6, Math.sin(a) * rr));
    }
    return [px, pz];
  };
  // Klimageräte: Gehäuse auf Füßen, oben ein runder Lüfter
  const nAc = 1 + Math.floor(R() * 2.2);
  for (let i = 0; i < nAc; i++) {
    const [px, pz] = at(0.8);
    const bw = 1.1 + R() * 0.5, bd = 0.8 + R() * 0.3, bh = 0.7 + R() * 0.3;
    M.push(box(bw, bh, bd, px, y + 0.12 + bh / 2, pz), box(bw * 0.95, 0.1, 0.08, px, y + 0.06, pz - bd * 0.38), box(bw * 0.95, 0.1, 0.08, px, y + 0.06, pz + bd * 0.38));
    F.push(new PlaneGeometry(Math.min(bw, bd) * 0.86, Math.min(bw, bd) * 0.86).rotateX(-Math.PI / 2).translate(px, y + 0.12 + bh + 0.005, pz));
  }
  // Lüftungsrohre mit Regenhut
  const nV = 2 + Math.floor(R() * 4);
  for (let i = 0; i < nV; i++) {
    const [px, pz] = at(0.9);
    const r = 0.06 + R() * 0.07, hh = 0.45 + R() * 0.5;
    M.push(new CylinderGeometry(r, r, hh, 10).translate(px, y + hh / 2, pz), new CylinderGeometry(0.01, r * 2.1, r * 1.3, 12).translate(px, y + hh + r * 0.75, pz));
  }
  // Dachluke (Blechdeckel mit Rahmen) und Lichtkuppel
  if (R() < 0.7) {
    const [px, pz] = at(0.7);
    M.push(box(1.0, 0.32, 1.0, px, y + 0.16, pz), box(0.92, 0.05, 0.92, px, y + 0.345, pz));
  }
  if (R() < 0.6 && iw > 5 && id > 5) {
    const [px, pz] = at(0.6);
    M.push(box(1.5, 0.28, 1.5, px, y + 0.14, pz));
    G.push(new CylinderGeometry(0.0, 0.92, 0.42, 4, 1).rotateY(Math.PI / 4).translate(px, y + 0.28 + 0.21, pz));
  }
  // Antenne mit zwei Querstreben
  if (R() < 0.4) {
    const [px, pz] = at(0.8);
    M.push(new CylinderGeometry(0.025, 0.035, 2.8, 6).translate(px, y + 1.4, pz), box(1.0, 0.025, 0.025, px, y + 2.2, pz), box(0.7, 0.025, 0.025, px, y + 2.55, pz), box(0.4, 0.06, 0.4, px, y + 0.03, pz));
  }
  for (const [list, mat] of [[M, ROOFTECH.metal], [F, ROOFTECH.fan], [G, ROOFTECH.glass]]) {
    if (!list.length) continue;
    const mesh = new Mesh(merge(list), mat);
    mesh.castShadow = shadows && mat !== ROOFTECH.fan;
    mesh.receiveShadow = shadows;
    grp.add(mesh);
  }
}

// Ladenbeleuchtung nachts: Waren und Regale leuchten in ihrer eigenen Farbe
// (wie von den Deckenstrahlern angestrahlt), ohne teure Punktlichter
export const shopGlow = { value: 0 };
function shopLit(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uShopGlow = shopGlow;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uShopGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uShopGlow;");
  };
  mat.customProgramCacheKey = () => "ladenlicht";
  return mat;
}
// Vorgebautes Schaufenster mit Regalen und Waren (lokal, Front bei z = +d/2 · f)
const PRODUCT = ["#e0685c", "#e6c14f", "#56b97a", "#6f95e8", "#f2f2f0", "#a97ee0", "#e3913b", "#3fbcac"];
// Ware im Schaufenster: Flasche (Hals, Etikett), Dose (Silberdeckel), Packung (hellere Oberseite).
// Jede Form bekommt Vertexfarben; alles wird zu einem Teil zusammengeführt.
const BOTTLE_GLASS = ["#2f5a2c", "#5a3a1e", "#b9d3dc", "#2f5a2c", "#7a4a22"];
let BOTTLE = null, CAN = null;
function bottleGeo() {
  if (BOTTLE) return BOTTLE;
  const P = [[0, 0], [0.034, 0], [0.036, 0.008], [0.036, 0.06], [0.036, 0.062], [0.036, 0.13], [0.036, 0.132], [0.036, 0.16], [0.029, 0.19], [0.013, 0.215], [0.012, 0.255], [0.014, 0.26], [0, 0.262]];
  BOTTLE = ni(new LatheGeometry(P.map(([r, y]) => new Vector2(r, y)), 8));
  BOTTLE.deleteAttribute("uv");
  return BOTTLE;
}
function canGeo() {
  if (CAN) return CAN;
  CAN = ni(new CylinderGeometry(0.033, 0.033, 0.122, 10));
  CAN.translate(0, 0.061, 0);
  CAN.deleteAttribute("uv");
  return CAN;
}
function colored(g, fn) {
  const c = g.clone();
  const p = c.attributes.position, arr = new Float32Array(p.count * 3), col = new Color();
  for (let i = 0; i < p.count; i++) {
    fn(col, p.getX(i), p.getY(i), p.getZ(i), i);
    arr[i * 3] = col.r;
    arr[i * 3 + 1] = col.g;
    arr[i * 3 + 2] = col.b;
  }
  c.setAttribute("color", new (p.constructor)(arr, 3));
  return c;
}
function product(kind, R, x, y, z) {
  const roll = R();
  const label = new Color(PRODUCT[(R() * PRODUCT.length) | 0]);
  const drinks = kind === "getraenke";
  if (roll < (drinks ? 0.6 : 0.2)) {
    const glassC = new Color(BOTTLE_GLASS[(R() * BOTTLE_GLASS.length) | 0]);
    const k = 0.9 + R() * 0.25;
    const g = colored(bottleGeo(), (c, vx, vy) => {
      if (vy > 0.061 && vy < 0.131) c.copy(label);
      else if (vy > 0.25) c.set("#c9a227");
      else c.copy(glassC);
    });
    g.scale(k, k, k);
    g.translate(x, y, z);
    return g;
  }
  if (roll < (drinks ? 0.85 : 0.4)) {
    const g = colored(canGeo(), (c, vx, vy) => (vy > 0.118 || vy < 0.004 ? c.set("#c7ccd2") : c.copy(label)));
    g.translate(x, y, z);
    return g;
  }
  // Packung (Müsli, Nudeln, Kekse): Oberseite heller, Seiten etwas dunkler
  const ph = 0.16 + R() * 0.2, pw = 0.1 + R() * 0.07;
  const g = colored(ni(new BoxGeometry(pw, ph, 0.12)), (c, vx, vy, vz, i) => {
    const face = (i / 6) | 0; // 0/1 Seiten, 2 oben, 3 unten, 4/5 vorn/hinten
    c.copy(label).multiplyScalar(face === 2 ? 1.18 : face < 2 ? 0.82 : 1);
  });
  g.deleteAttribute("uv");
  g.translate(x, y + ph / 2, z);
  return g;
}
// Rückwand eines beleuchteten Ladens: tiefer liegende Regalreihen, Lichtband unter der Decke
let _storeBack = null;
function storeBackTexture() {
  if (_storeBack) return _storeBack;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#fffaf0");
  g.addColorStop(0.12, "#f3ead8");
  g.addColorStop(1, "#d9cdb6");
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 128);
  const R = rng(77);
  for (let row = 0; row < 3; row++) {
    const y = 34 + row * 30;
    x.fillStyle = "rgba(120,100,80,0.35)";
    x.fillRect(0, y + 14, 256, 2);
    for (let px = 2; px < 256; px += 5 + R() * 4) {
      x.fillStyle = PRODUCT[(R() * PRODUCT.length) | 0];
      x.globalAlpha = 0.28;
      const h = 6 + R() * 8;
      x.fillRect(px, y + 14 - h, 3 + R() * 2, h);
    }
    x.globalAlpha = 1;
  }
  _storeBack = new CanvasTexture(c);
  _storeBack.colorSpace = SRGBColorSpace;
  return _storeBack;
}
// kleine Leinwand-Textur für Schaufenster-Inhalte (Zeitungsseiten, Plakate)
// weicher, länglicher Schatten (Alphamaske) – einmal erzeugt, von allen Ausstellungswagen geteilt
let CONTACT_TEX = null;
function contactShadowTex() {
  if (CONTACT_TEX) return CONTACT_TEX;
  const c = document.createElement("canvas");
  // Plane: Breite = x (Wagenbreite), Höhe = Länge
  c.width = 64;
  c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#000";
  x.fillRect(0, 0, 64, 128);
  x.filter = "blur(7px)";
  x.fillStyle = "#fff";
  x.beginPath();
  x.roundRect ? x.roundRect(12, 16, 40, 96, 16) : x.rect(12, 16, 40, 96);
  x.fill();
  CONTACT_TEX = new CanvasTexture(c);
  return CONTACT_TEX;
}
function canvasTex(wd, ht, draw) {
  const c = document.createElement("canvas");
  c.width = wd;
  c.height = ht;
  draw(c.getContext("2d"));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
// Showroom (seit 2.8): Rückwand mit grafitgrauem Markenband, Schriftzug und einem Wandbildschirm
function showroomWallTexture() {
  // Band und Schriftzug oben (die Ausstellungswagen verdecken den unteren Teil der Wand)
  return canvasTex(512, 256, (x) => {
    x.fillStyle = "#eeeeec";
    x.fillRect(0, 0, 512, 256);
    x.fillStyle = "#2b2f35";
    x.fillRect(0, 0, 512, 60);
    x.fillStyle = "#c9a45a";
    x.fillRect(0, 60, 512, 3);
    x.fillStyle = "#f1f1ef";
    x.textAlign = "left";
    x.font = "700 28px Arial, sans-serif";
    x.fillText("AUTOHAUS", 22, 40);
    const gap = 22 + x.measureText("AUTOHAUS").width + 16;
    x.font = "300 21px Arial, sans-serif";
    x.fillText("KESSELBACH", gap, 40);
    // Wandbildschirm mit Fahrzeug-Silhouette unter dem Band
    x.fillStyle = "#15181c";
    x.fillRect(318, 76, 172, 96);
    const g = x.createLinearGradient(0, 80, 0, 168);
    g.addColorStop(0, "#3b5673");
    g.addColorStop(1, "#1b2633");
    x.fillStyle = g;
    x.fillRect(323, 81, 162, 86);
    x.fillStyle = "#d9dee4";
    x.beginPath();
    x.moveTo(338, 150);
    x.lineTo(352, 135);
    x.quadraticCurveTo(386, 115, 424, 124);
    x.lineTo(462, 139);
    x.lineTo(468, 150);
    x.closePath();
    x.fill();
    x.fillStyle = "#15181c";
    for (const wx of [362, 442]) {
      x.beginPath();
      x.arc(wx, 151, 7, 0, Math.PI * 2);
      x.fill();
    }
  });
}
// Großformatige Bodenfliesen (60 x 60 cm) mit feinen Fugen
function showroomFloorTexture() {
  const t = canvasTex(128, 128, (x) => {
    x.fillStyle = "#d6d8da";
    x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      x.fillStyle = (i + j) % 2 ? "#d2d4d6" : "#d9dbdd";
      x.fillRect(i * 64 + 1, j * 64 + 1, 62, 62);
    }
    x.fillStyle = "#a7abaf";
    x.fillRect(0, 0, 128, 1);
    x.fillRect(0, 64, 128, 1);
    x.fillRect(0, 0, 1, 128);
    x.fillRect(64, 0, 1, 128);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Preisschild am Ausstellungswagen: Modellname und Preis direkt aus dem Autohaus-Katalog des Spiels
function priceCardTexture(car) {
  const euro = String(car.price).replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " €";
  return canvasTex(256, 180, (x) => {
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 256, 180);
    x.fillStyle = "#2b2f35";
    x.fillRect(0, 0, 256, 34);
    x.fillStyle = "#ffffff";
    x.textAlign = "center";
    x.font = "700 17px Arial, sans-serif";
    x.fillText("AUSSTELLUNGSWAGEN", 128, 23);
    x.fillStyle = "#1c1f23";
    x.font = "700 22px Arial, sans-serif";
    x.fillText(car.name, 128, 72);
    x.font = "15px Arial, sans-serif";
    x.fillStyle = "#555a60";
    x.fillText(car.sub.split(" · ").slice(1).join(" · ") || car.sub, 128, 96);
    x.fillStyle = "#b3261e";
    x.font = "700 34px Arial, sans-serif";
    x.fillText(euro, 128, 146);
  });
}
// Titelseite einer (fiktiven) Zeitung: Kopf, Schlagzeile, Foto, Textspalten
// Prospektständer der SB-Zone: drei Fächer mit Faltblättern (Konto, Sparen, Vorsorge)
function flyerTexture() {
  return canvasTex(72, 144, (x) => {
    x.fillStyle = "#c4c9cf";
    x.fillRect(0, 0, 72, 144);
    const cols = [["#d0261d", "Konto"], ["#1f5fa8", "Sparen"], ["#2f8a4c", "Vorsorge"]];
    x.textAlign = "center";
    cols.forEach(([c, t], i) => {
      const y = 6 + i * 46;
      x.fillStyle = "#f4f4f2";
      x.fillRect(8, y, 56, 40);
      x.fillStyle = c;
      x.fillRect(8, y, 56, 14);
      x.fillStyle = "#fff";
      x.font = "700 10px Arial, sans-serif";
      x.fillText(t, 36, y + 11);
      x.fillStyle = "#9a9a9a";
      for (let k = 0; k < 3; k++) x.fillRect(14, y + 20 + k * 6, 44 - k * 8, 2);
      x.fillStyle = "rgba(0,0,0,0.35)";
      x.fillRect(4, y + 38, 64, 4);
    });
  });
}
function frontPage(seed) {
  const R = rng(seed);
  const heads = ["Haushalt beschlossen", "Neuer Bürgermeister", "Stadtfest am See", "Bus fährt öfter", "Rekord im Rathaus"];
  return canvasTex(192, 256, (x) => {
    x.fillStyle = "#f4f1e8";
    x.fillRect(0, 0, 192, 256);
    x.fillStyle = "#111";
    x.font = "700 26px Georgia, serif";
    x.textAlign = "center";
    x.fillText("TAGESBLATT", 96, 30);
    x.fillRect(10, 38, 172, 2);
    x.font = "700 17px Arial, sans-serif";
    x.fillText(heads[seed % heads.length], 96, 62);
    x.fillStyle = ["#7b8fa6", "#a4876a", "#6f8f6a"][seed % 3];
    x.fillRect(12, 72, 104, 70);
    x.fillStyle = "#9a978f";
    for (let col = 0; col < 2; col++) for (let i = 0; i < 16; i++) x.fillRect(col ? 124 : 12, (col ? 74 : 150) + i * 6.2, (col ? 56 : 168) * (0.7 + R() * 0.3), 2.4);
  });
}
export function shopWindow(grp, { w, d, f }, kind, shadows) {
  // Autohaus: tiefer Showroom, in dem je ein Ausstellungswagen steht
  const depth = kind === "autohaus" ? 2.2 : 0.85, sw = Math.min(w - 4.4, 9), sh = 2.2, y0 = 0.9;
  const z0 = f * (d / 2), z1 = f * (d / 2 + depth);
  const R = rng(kind.length * 31 + Math.round(w * 10));
  let frameMats = null;
  for (const side of [-1, 1]) {
    const cx = side * (sw / 4 + 1.15);
    const ww = sw / 2 - 0.3;
    const zc = (z0 + z1) / 2;
    if (kind === "autohaus") {
      // Showroom-Kubus: rundum verglast, schlanke Pfosten und Kanten, heller Betonsockel, Glasdach-Kante
      const zf = z1, zb = z0;
      const posts = [];
      for (const px of [cx - ww / 2 - 0.04, cx + ww / 2 + 0.04]) for (const pz of [zf, zb + f * 0.04]) posts.push(box(0.08, sh, 0.08, px, y0 + sh / 2, pz));
      posts.push(box(ww + 0.16, 0.12, depth, cx, y0 + sh + 0.06, zc));
      const fm = new Mesh(merge(posts), metal("#2c3138", { roughness: 0.4, metalness: 0.75 }));
      fm.castShadow = shadows;
      const plinth = new Mesh(box(ww + 0.16, 0.9, depth, cx, y0 - 0.45, zc), surface("#c9c7c0", { roughness: 0.8 }));
      plinth.receiveShadow = shadows;
      grp.add(fm, plinth);
      for (const px of [cx - ww / 2 - 0.04, cx + ww / 2 + 0.04]) {
        const sideG = new Mesh(new PlaneGeometry(depth, sh), glass("#cfe2ec", { opacity: 0.2, roughness: 0.02, side: DoubleSide }));
        sideG.rotation.y = Math.PI / 2;
        sideG.position.set(px, y0 + sh / 2, zc);
        grp.add(sideG);
      }
    } else {
      // Rahmen (seit 2.8): schlanke Pfosten und Sturz in Anthrazit mit Abdeckblech, Glasleisten rund um die
      // Scheibe, Sockel mit polierten Natursteinplatten und einer Sohlbank aus Edelstahl – vorher ein
      // schwarzer Metallkasten, der die Auslage wie einen dicken Bilderrahmen wirken ließ
      // (Materialien je Laden neu: sie hängen von der Grafikstufe ab)
      const M = frameMats || (frameMats = {
        alu: metal("#4a5058", { roughness: 0.5, metalness: 0.45 }),
        cap: metal("#5d636b", { roughness: 0.4, metalness: 0.55 }),
        stone: surface("#7b7873", { roughness: 0.32, metalness: 0.02 }),
        joint: surface("#3e3c39", { roughness: 0.9 }),
        steel: metal("#c3c8ce", { roughness: 0.28, metalness: 0.9 }),
      });
      const zF = z1 - f * 0.001;
      const alu = [
        box(ww + 0.14, 0.18, depth, cx, y0 + sh + 0.09, zc),
        box(0.07, sh, depth, cx - ww / 2 - 0.035, y0 + sh / 2, zc),
        box(0.07, sh, depth, cx + ww / 2 + 0.035, y0 + sh / 2, zc),
        // Glasleisten (4 cm) vor der Scheibe
        box(ww, 0.045, 0.035, cx, y0 + 0.0225, zF),
        box(ww, 0.045, 0.035, cx, y0 + sh - 0.0225, zF),
        box(0.045, sh, 0.035, cx - ww / 2 + 0.0225, y0 + sh / 2, zF),
        box(0.045, sh, 0.035, cx + ww / 2 - 0.0225, y0 + sh / 2, zF),
      ];
      const fm = new Mesh(merge(alu), M.alu);
      fm.castShadow = shadows;
      const cap = new Mesh(box(ww + 0.2, 0.03, depth + 0.04, cx, y0 + sh + 0.195, zc + f * 0.02), M.cap);
      cap.castShadow = shadows;
      // Sockel: zwei Natursteinplatten mit Fuge, Sohlbank steht 4 cm vor
      const stone = new Mesh(box(ww + 0.14, 0.55, depth, cx, y0 - 0.275, zc), M.stone);
      stone.receiveShadow = shadows;
      const joint = new Mesh(merge([box(0.012, 0.5, 0.012, cx, y0 - 0.3, z1 + f * 0.001), box(ww + 0.15, 0.012, 0.012, cx, y0 - 0.55, z1 + f * 0.001)]), M.joint);
      const sill = new Mesh(box(ww + 0.18, 0.03, 0.1, cx, y0 - 0.015, z1 + f * 0.03), M.steel);
      sill.castShadow = shadows;
      grp.add(fm, cap, stone, joint, sill);
    }
    // Rückwand hell (beleuchteter Laden) und Boden. Seit 2.7 fällt das Licht der Deckenleuchten
    // nach unten und zu den Seiten hin ab (Vertexfarben), und tagsüber ist der Laden dunkler als die
    // Straße in der Sonne (city.js: shopWall) – so wirkt das Fenster nicht mehr wie ein Leuchtkasten.
    const backG = new PlaneGeometry(ww, sh, 6, 4);
    {
      const p = backG.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / ww + 0.5, v = p.getY(i) / sh + 0.5;
        const k = (0.7 + 0.3 * v) * (0.8 + 0.2 * Math.sin(Math.PI * u));
        c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
      }
      backG.setAttribute("color", new Float32BufferAttribute(c, 3));
    }
    const back = new Mesh(backG, new MeshBasicMaterial({ color: "#f3ead8", vertexColors: true }));
    back.position.set(cx, y0 + sh / 2, z0 + f * 0.01);
    back.rotation.y = f > 0 ? 0 : Math.PI;
    back.userData.shopLight = true;
    back.userData.shopWall = true;
    grp.add(back);
    if (kind !== "autohaus") {
      // Innenraum der Auslage (seit 2.8): helle Seitenwände, Decke mit Einbauleuchten und ein Boden,
      // statt der dunklen Metall-Innenseiten des Rahmens (wirkten wie ein schwarzer Kasten)
      const zc2 = (z0 + z1) / 2, inner = shopLit(surface(kind === "kneipe" ? "#c9a77c" : "#d9d5cc", { roughness: 0.85 }));
      for (const sx of [-1, 1]) {
        const wall = new Mesh(new PlaneGeometry(depth, sh), inner);
        wall.rotation.y = -sx * Math.PI / 2;
        wall.position.set(cx + sx * (ww / 2 - 0.002), y0 + sh / 2, zc2);
        grp.add(wall);
      }
      const ceil = new Mesh(new PlaneGeometry(ww, depth), shopLit(surface("#e9e6e0", { roughness: 0.9 })));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(cx, y0 + sh - 0.002, zc2);
      grp.add(ceil);
      const floorM = kind === "kneipe" ? surface("#7a5535", { roughness: 0.55 }) : surface("#bfbab1", { roughness: 0.35, metalness: 0.05 });
      const floor = new Mesh(new PlaneGeometry(ww, depth), shopLit(floorM));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, y0 + 0.004, zc2);
      floor.userData.noAO = true;
      grp.add(floor);
      for (const lx of [-ww / 3, 0, ww / 3]) {
        const dl = new Mesh(new CylinderGeometry(0.07, 0.07, 0.012, 14), new MeshBasicMaterial({ color: "#fff6e3" }));
        dl.position.set(cx + lx, y0 + sh - 0.008, z0 + f * depth * 0.55);
        dl.userData.shopLight = true;
        grp.add(dl);
      }
    }
    if (kind === "autohaus") {
      // Showroom: heller Fliesenboden, Ausstellungswagen quer zur Scheibe, Spots unter der Decke
      back.material.color.set("#ffffff");
      back.material.map = showroomWallTexture();
      const tiles = showroomFloorTexture();
      tiles.repeat.set(ww / 1.2, depth / 1.2);
      const floor = new Mesh(new PlaneGeometry(ww, depth), shopLit(surface("#ffffff", { map: tiles, roughness: 0.22, metalness: 0.1 })));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, y0 + 0.005, (z0 + z1) / 2);
      floor.userData.noAO = true;
      grp.add(floor);
      const style = side < 0 ? "sport" : "suv";
      // Preisständer vorn an der Scheibe (Modell und Preis wie im Autohaus-Menü)
      const model = Object.values(CARS).find((c) => c.style === style && !c.lease);
      if (model) {
        const standM = metal("#3a3f46", { roughness: 0.4 });
        const sx = cx - side * (ww / 2 - 0.45), sz = z1 - f * 0.45;
        const stand = new Mesh(merge([new CylinderGeometry(0.16, 0.16, 0.02, 20).translate(0, 0.01, 0), new CylinderGeometry(0.015, 0.015, 0.95, 8).translate(0, 0.49, 0)]), standM);
        stand.position.set(sx, y0, sz);
        grp.add(stand);
        const card = new Group();
        const board = new Mesh(new BoxGeometry(0.46, 0.33, 0.015), standM);
        const face = new Mesh(new PlaneGeometry(0.44, 0.31), shopLit(surface("#ffffff", { map: priceCardTexture(model), roughness: 0.5 })));
        face.position.z = 0.0085;
        card.add(board, face);
        card.rotation.order = "YXZ";
        card.rotation.y = f > 0 ? 0 : Math.PI;
        card.rotation.x = -0.45;
        card.position.set(sx, y0 + 1.05, sz);
        grp.add(card);
      }
      const P = carParts(style, materialTier() === "hoch" ? "hi" : materialTier() === "mittel" ? "mid" : "lo");
      const car = new Group();
      const parts = [[P.paint, paint(side < 0 ? "#b0121b" : "#1e3f72")], [P.glass, glass("#5f7586", { opacity: 0.56, metalness: 0.88 })], [P.dark, surface("#17191d", { roughness: 0.82 })], [P.metal, metal("#c9ced6", { roughness: 0.28 })], [P.heads, surface("#fffaf0", { roughness: 0.1 })], [P.tails, surface("#7a0c0c", { roughness: 0.2 })], [P.plates, surface("#f2f2ec", { roughness: 0.5 })], [P.trim, surface("#0c0d0f", { roughness: 0.3 })], [P.housing, metal("#d4d8de", { roughness: 0.1 })]];
      for (const [g, m] of parts) if (g) {
        const mesh = new Mesh(g, m);
        mesh.castShadow = shadows;
        mesh.userData.sharedGeo = true;
        mesh.userData.noAO = true;
        car.add(mesh);
      }
      const sc = Math.min(0.92, (ww - 0.3) / P.dims.L);
      car.scale.setScalar(sc);
      // weicher Kontaktschatten unter dem Ausstellungswagen (Showroom zählt nicht zur Umgebungsverdeckung)
      const shadow = new Mesh(new PlaneGeometry((P.dims.W || 1.9) * 1.2, P.dims.L * 1.08), new MeshBasicMaterial({ color: "#000000", alphaMap: contactShadowTex(), transparent: true, opacity: 0.62, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.01 / sc;
      car.add(shadow);
      car.rotation.y = side * Math.PI / 2 + 0.25 * side; // leicht schräg ausgestellt
      car.position.set(cx, y0 + 0.01, (z0 + z1) / 2 + f * 0.05);
      grp.add(car);
      for (const sx of [-ww / 3, 0, ww / 3]) {
        const spot = new Mesh(new CylinderGeometry(0.06, 0.08, 0.06, 10), new MeshBasicMaterial({ color: "#fff6e0" }));
        spot.position.set(cx + sx, y0 + sh - 0.04, (z0 + z1) / 2);
        spot.userData.shopLight = true;
        grp.add(spot);
      }
      const gl = new Mesh(new PlaneGeometry(ww, sh), glass("#cfe2ec", { opacity: 0.2, roughness: 0.02 }));
      gl.position.set(cx, y0 + sh / 2, z1);
      gl.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(gl);
      continue;
    }
    if (kind === "sparkasse") {
      // SB-Zone: zwei Geldautomaten, rotes Markenband, Werbeplakat
      back.material.color.set("#f6f6f4");
      const band = new Mesh(new BoxGeometry(ww, 0.26, 0.03), new MeshBasicMaterial({ color: "#d0261d" }));
      band.position.set(cx, y0 + sh - 0.32, z0 + f * 0.03);
      grp.add(band);
      // zwei echte Geldautomaten (wie draußen), dazwischen ein Prospektständer
      for (const ax of [-ww / 4 - 0.12, ww / 4 + 0.12]) {
        const atm = atmUnit(shadows);
        atm.position.set(cx + ax, y0, z0 + f * 0.3);
        atm.rotation.y = f > 0 ? 0 : Math.PI;
        atm.traverse((o) => o.isMesh && (o.userData.noAO = true));
        grp.add(atm);
      }
      const rack = new Mesh(box(0.42, 1.25, 0.06, cx, y0 + 0.625, z0 + f * 0.07), shopLit(metal("#9aa1a9", { roughness: 0.35 })));
      grp.add(rack);
      const flyers = new Mesh(new PlaneGeometry(0.36, 0.72), new MeshBasicMaterial({ map: flyerTexture() }));
      flyers.position.set(cx, y0 + 0.55, z0 + f * 0.102);
      flyers.rotation.y = f > 0 ? 0 : Math.PI;
      flyers.userData.shopLight = true;
      grp.add(flyers);
      const poster = new Mesh(
        new PlaneGeometry(0.7, 0.95),
        new MeshBasicMaterial({
          map: canvasTex(140, 190, (x) => {
            x.fillStyle = "#d0261d";
            x.fillRect(0, 0, 140, 190);
            x.fillStyle = "#fff";
            x.textAlign = "center";
            x.font = "700 20px Arial, sans-serif";
            x.fillText("Ihr Zuhause", 70, 70);
            x.font = "700 30px Arial, sans-serif";
            x.fillText("3,9 %", 70, 112);
            x.font = "14px Arial, sans-serif";
            x.fillText("Baufinanzierung", 70, 140);
          }),
        })
      );
      poster.position.set(cx, y0 + 1.49, z0 + f * 0.025);
      poster.scale.setScalar(0.55);
      poster.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(poster);
    } else if (kind === "presse") {
      // Redaktion: aufgehängte Titelseiten und ein Ständer mit Zeitungsstapeln
      back.material.color.set("#e9e6df");
      const n = Math.max(2, Math.floor(ww / 0.85));
      for (let i = 0; i < n; i++) {
        const pg = new Mesh(new PlaneGeometry(0.62, 0.83), new MeshBasicMaterial({ map: frontPage(i + side * 7 + 9) }));
        pg.position.set(cx - ww / 2 + (i + 0.5) * (ww / n), y0 + 1.35, z0 + f * 0.025);
        pg.rotation.y = f > 0 ? 0 : Math.PI;
        pg.userData.shopLight = true;
        grp.add(pg);
      }
      const rack = [box(ww - 0.3, 0.04, 0.38, cx, y0 + 0.55, z0 + f * 0.3), box(ww - 0.3, 0.04, 0.38, cx, y0 + 0.18, z0 + f * 0.3)];
      grp.add(new Mesh(merge(rack), shopLit(surface("#8a6a48", { roughness: 0.7 }))));
      const stacks = [];
      for (let i = 0; i < Math.floor(ww / 0.45); i++) stacks.push(box(0.34, 0.08 + (i % 3) * 0.03, 0.26, cx - ww / 2 + 0.35 + i * 0.45, y0 + 0.6 + (0.04 + (i % 3) * 0.015), z0 + f * 0.3));
      grp.add(new Mesh(merge(stacks), shopLit(surface("#efece4", { roughness: 0.9 }))));
    }
    if (kind === "sparkasse" || kind === "presse") {
      const gl = new Mesh(new PlaneGeometry(ww, sh), glass("#cfe2ec", { opacity: 0.24, roughness: 0.02 }));
      gl.position.set(cx, y0 + sh / 2, z1);
      gl.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(gl);
      const strip = new Mesh(new BoxGeometry(ww - 0.2, 0.04, 0.08), new MeshBasicMaterial({ color: "#fff3d6" }));
      strip.position.set(cx, y0 + sh - 0.05, (z0 + z1) / 2);
      strip.userData.shopLight = true;
      grp.add(strip);
      continue;
    }
    if (kind === "kneipe") {
      // Gaststube: Holzvertäfelung, Tische mit Stühlen, warme Hängelampen
      back.material.color.set("#e8c89a");
      const wood = [], lamps = [];
      wood.push(box(ww, 0.85, 0.03, cx, y0 + 0.425, z0 + f * 0.03));
      for (const tx of [-ww / 4, ww / 4]) {
        const tz = z0 + f * depth * 0.45;
        wood.push(box(0.62, 0.05, 0.42, cx + tx, y0 + 0.74, tz), box(0.06, 0.72, 0.06, cx + tx, y0 + 0.36, tz));
        for (const sdx of [-1, 1]) wood.push(box(0.3, 0.04, 0.3, cx + tx + sdx * 0.45, y0 + 0.45, tz), box(0.04, 0.45, 0.3, cx + tx + sdx * 0.6, y0 + 0.66, tz));
        lamps.push(box(0.012, 0.55, 0.012, cx + tx, y0 + sh - 0.28, tz));
        const shade = new Mesh(new CylinderGeometry(0.08, 0.17, 0.14, 12, 1, true), new MeshBasicMaterial({ color: "#ffd59a", side: DoubleSide }));
        shade.position.set(cx + tx, y0 + sh - 0.6, tz);
        shade.userData.shopLight = true;
        grp.add(shade);
      }
      grp.add(new Mesh(merge(wood), shopLit(surface("#6b4528", { roughness: 0.7 }))), new Mesh(merge(lamps), surface("#222222")));
      const gl = new Mesh(new PlaneGeometry(ww, sh), glass("#e7d6bd", { opacity: 0.22, roughness: 0.02 }));
      gl.position.set(cx, y0 + sh / 2, z1);
      gl.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(gl);
      // Sprossen wie im Altbau
      const bars = merge([box(0.05, sh, 0.05, cx, y0 + sh / 2, z1), box(ww, 0.05, 0.05, cx, y0 + sh * 0.68, z1)]);
      grp.add(new Mesh(bars, metal("#2c3138", { roughness: 0.5 })));
      continue;
    }
    // Regalböden mit Waren
    const items = [];
    for (let s = 0; s < 3; s++) {
      const sy = y0 + 0.25 + s * 0.62;
      items.push(box(ww - 0.1, 0.04, depth * 0.7, cx, sy, z0 + f * depth * 0.4));
    }
    const shelf = new Mesh(merge(items), shopLit(surface("#c9b28c", { roughness: 0.7 })));
    grp.add(shelf);
    const prods = [];
    const cols = [];
    const fancy = materialTier() !== "niedrig";
    if (fancy) {
      // Flaschen, Dosen und Packungen in Reihen (Getränkemarkt: vor allem Flaschen)
      for (let s = 0; s < 3; s++)
        for (let k = 0; k < Math.floor(ww / 0.11); k++) {
          if (R() < 0.12) continue; // Lücken im Regal
          const px = cx - ww / 2 + 0.08 + k * 0.11 + (R() - 0.5) * 0.02;
          prods.push(product(kind, R, px, y0 + 0.27 + s * 0.62, z0 + f * (depth * 0.25 + R() * 0.25)));
        }
      back.material.map = storeBackTexture();
      back.material.needsUpdate = true;
    }
    for (let s = 0; s < 3 && !fancy; s++)
      for (let k = 0; k < Math.floor(ww / 0.22); k++) {
        const ph = 0.16 + R() * 0.22, pw = 0.1 + R() * 0.08;
        const px = cx - ww / 2 + 0.12 + k * 0.22;
        prods.push(box(pw, ph, 0.14, px, y0 + 0.27 + s * 0.62 + ph / 2, z0 + f * (depth * 0.25 + R() * 0.3)));
        cols.push(PRODUCT[(R() * PRODUCT.length) | 0]);
      }
    // Waren mit Farben (Vertex-Farben)
    const geos = fancy ? prods : prods.map((g, i) => {
      const c = ni(g);
      const col = new Color(cols[i]);
      const arr = new Float32Array(c.attributes.position.count * 3);
      for (let j = 0; j < arr.length; j += 3) {
        arr[j] = col.r;
        arr[j + 1] = col.g;
        arr[j + 2] = col.b;
      }
      c.setAttribute("color", new (c.attributes.position.constructor)(arr, 3));
      c.deleteAttribute("uv");
      return c;
    });
    const pm = new Mesh(mergeGeometries(geos), shopLit(surface("#ffffff", { vertexColors: true, roughness: 0.5 })));
    grp.add(pm);
    // Glasfront und Lichtleiste
    const gl = new Mesh(new PlaneGeometry(ww, sh), glass("#cfe2ec", { opacity: 0.28, roughness: 0.02 }));
    gl.position.set(cx, y0 + sh / 2, z1);
    gl.rotation.y = f > 0 ? 0 : Math.PI;
    grp.add(gl);
    const strip = new Mesh(new BoxGeometry(ww - 0.2, 0.04, 0.08), new MeshBasicMaterial({ color: "#fff3d6" }));
    strip.position.set(cx, y0 + sh - 0.05, (z0 + z1) / 2);
    strip.userData.shopLight = true;
    grp.add(strip);
  }
  return { depth, sw };
}
