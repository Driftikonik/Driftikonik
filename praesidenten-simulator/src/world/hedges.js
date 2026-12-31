// =====================================================================
//  Hecken wie echt (seit 2.7)
//
//  Bisher waren Hecken grüne Kästen mit scharfen Kanten. Jetzt:
//  • Kern: Kasten mit runden Kanten, unregelmäßig ausgebeult, mit einem
//    Bild dichter, dunkler Blätter (das sieht man in den Lücken)
//  • Laub: viele kleine Blätterbüschel (Karten mit durchsichtigem Rand)
//    auf der Oberfläche, schräg abstehend; ihre Normalen folgen der
//    Heckenform, darum ist die Hecke weich schattiert wie ein Busch.
//    Unten dunkler (wenig Licht), oben heller und frischer.
//  Stufe „Niedrig“: nur der Kern. „Mittel“ weniger Büschel als „Hoch“.
//
//  hedgeMesh(runs, quality, seed, opt) → Group; runs: [{ x0, z0, x1, z1, h, col }]
//  (achsenparallele Grundfläche in Metern, Höhe h)
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, BoxGeometry, BufferGeometry, Float32BufferAttribute, CanvasTexture, SRGBColorSpace, DoubleSide, Color, Vector3, RepeatWrapping } from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { surface } from "./materials.js";
import { rng, coverageMips } from "./textures.js";

const RAD = 0.16; // Rundung der Kanten
// glatte Wertrauschen-Funktion (für Beulen), nur von der Lage abhängig
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  let out = 0;
  for (let dz = 0; dz < 2; dz++) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const k = (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    out += k * hash3(xi + dx, yi + dy, zi + dz);
  }
  return out;
}
const bump = (x, y, z) => noise3(x * 2.2, y * 2.2, z * 2.2) * 0.65 + noise3(x * 5.5, y * 5.5, z * 5.5) * 0.35 - 0.5;

// Punkt auf die gerundete, ausgebeulte Hecke legen: p (Welt) innerhalb der Box → Oberfläche + Normale
function shape(p, b, out, nrm) {
  const ix = Math.min(Math.max(p.x, b.x0 + RAD), b.x1 - RAD);
  const iy = Math.min(Math.max(p.y, -1), b.h - RAD); // unten nicht gerundet (steht auf dem Boden)
  const iz = Math.min(Math.max(p.z, b.z0 + RAD), b.z1 - RAD);
  nrm.set(p.x - ix, p.y - iy, p.z - iz);
  const l = nrm.length();
  if (l < 1e-6) nrm.set(0, 1, 0);
  else nrm.multiplyScalar(1 / l);
  out.set(ix, iy, iz).addScaledVector(nrm, RAD);
  // Beulen nach außen/innen, unten weniger (Stämme), oben stärker
  const amp = 0.035 + 0.05 * Math.min(1, Math.max(0, out.y / b.h));
  out.addScaledVector(nrm, bump(out.x, out.y, out.z) * amp * 2);
  // Fuß eingezogen wie bei geschnittenen Hecken (unten kommt wenig Licht hin, dort wächst weniger)
  const foot = Math.max(0, 1 - out.y / 0.3);
  if (foot > 0 && Math.abs(nrm.y) < 0.9) {
    const hl = Math.hypot(nrm.x, nrm.z) || 1;
    out.x -= (nrm.x / hl) * foot * foot * 0.09;
    out.z -= (nrm.z / hl) * foot * foot * 0.09;
  }
  if (out.y < 0) out.y = 0;
  return out;
}

// ---- Bilder: Blätterbüschel (mit Durchsicht) und dichtes Laub für den Kern ----
let leafTex = null, coreTex = null;
function drawLeaves(x, W, H, n, R, light) {
  for (let i = 0; i < n; i++) {
    const cx = W * (0.1 + R() * 0.8), cy = H * (0.1 + R() * 0.8);
    const len = 18 + R() * 16, wid = len * (0.42 + R() * 0.12), ang = R() * Math.PI * 2;
    const hue = 86 + R() * 28, sat = 30 + R() * 22, lit = (light ? 24 : 14) + R() * (light ? 22 : 14);
    x.save();
    x.translate(cx, cy);
    x.rotate(ang);
    const g = x.createLinearGradient(-wid / 2, 0, wid / 2, 0);
    g.addColorStop(0, `hsl(${hue},${sat}%,${lit * 0.75}%)`);
    g.addColorStop(0.55, `hsl(${hue},${sat}%,${lit}%)`);
    g.addColorStop(1, `hsl(${hue + 6},${sat + 6}%,${lit * 1.25}%)`);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, -len / 2);
    x.quadraticCurveTo(wid * 0.75, -len * 0.1, 0, len / 2);
    x.quadraticCurveTo(-wid * 0.75, -len * 0.1, 0, -len / 2);
    x.fill();
    // Mittelrippe
    x.strokeStyle = `hsla(${hue},${sat}%,${lit * 1.5}%,0.45)`;
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(0, -len * 0.42);
    x.lineTo(0, len * 0.42);
    x.stroke();
    x.restore();
  }
}
function textures() {
  if (leafTex || typeof document === "undefined") return { leafTex, coreTex };
  const R = rng(77);
  const a = document.createElement("canvas");
  a.width = a.height = 256;
  const xa = a.getContext("2d");
  // Büschel: Blätter zur Mitte hin dichter, Rand frei (weiche, unregelmäßige Kontur)
  drawLeaves(xa, 256, 256, 26, R, false);
  drawLeaves(xa, 256, 256, 48, R, true);
  leafTex = new CanvasTexture(a);
  leafTex.mipmaps = coverageMips(a, 0.5); // Laub bleibt auch in der Ferne dicht
  leafTex.generateMipmaps = false;
  leafTex.colorSpace = SRGBColorSpace;
  leafTex.anisotropy = 4;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const xc = c.getContext("2d");
  xc.fillStyle = "#26381b";
  xc.fillRect(0, 0, 256, 256);
  drawLeaves(xc, 256, 256, 120, R, false);
  drawLeaves(xc, 256, 256, 60, R, true);
  coreTex = new CanvasTexture(c);
  coreTex.colorSpace = SRGBColorSpace;
  coreTex.wrapS = coreTex.wrapT = RepeatWrapping;
  return { leafTex, coreTex };
}

// Kern einer Hecke: unterteilter Kasten, auf die runde, beulige Form gelegt
function coreGeometry(b, seg = 0.18, hseg = 5) {
  const L = b.x1 - b.x0, D = b.z1 - b.z0;
  let g = new BoxGeometry(L, b.h, D, Math.max(2, Math.round(L / seg)), hseg, Math.max(2, Math.round(D / seg)));
  g.translate((b.x0 + b.x1) / 2, b.h / 2, (b.z0 + b.z1) / 2);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, v = new Vector3(), o = new Vector3(), n = new Vector3();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), p.getY(i), p.getZ(i));
    shape(v, b, o, n);
    p.setXYZ(i, o.x, o.y, o.z);
    // Bild in Metern, je nach Seite passend ausgerichtet
    const side = Math.abs(n.x) > Math.abs(n.z) ? o.z : o.x;
    uv[i * 2] = (Math.abs(n.y) > 0.7 ? o.x + o.z * 0.3 : side) / 0.6;
    uv[i * 2 + 1] = (Math.abs(n.y) > 0.7 ? o.z : o.y) / 0.6;
  }
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = (0.72 + 0.4 * Math.min(1, y / b.h)) * (y < 0.2 ? 0.7 + 1.5 * y : 1);
    col[i * 3] = b.col.r * k; col[i * 3 + 1] = b.col.g * k; col[i * 3 + 2] = b.col.b * k;
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}

// Blätterbüschel auf der Oberfläche verteilen
function leafCards(b, perM2, R, P, N, U, C) {
  const L = b.x1 - b.x0, D = b.z1 - b.z0, H = b.h;
  const faces = [
    // [Fläche, Punkt aus (s,t)]
    [L * D, (s, t) => [b.x0 + s * L, H, b.z0 + t * D]],
    [L * H, (s, t) => [b.x0 + s * L, t * H, b.z0]],
    [L * H, (s, t) => [b.x0 + s * L, t * H, b.z1]],
    [D * H, (s, t) => [b.x0, t * H, b.z0 + s * D]],
    [D * H, (s, t) => [b.x1, t * H, b.z0 + s * D]],
  ];
  const total = faces.reduce((a, f) => a + f[0], 0);
  const count = Math.round(total * perM2);
  const v = new Vector3(), o = new Vector3(), n = new Vector3(), t1 = new Vector3(), t2 = new Vector3(), up = new Vector3(0, 1, 0), ax = new Vector3(1, 0, 0);
  for (let i = 0; i < count; i++) {
    let r = R() * total, f = faces[0];
    for (const ff of faces) { if (r < ff[0]) { f = ff; break; } r -= ff[0]; }
    // oben etwas dichter, aber bis fast zum Boden belaubt
    const [px, py, pz] = f[1](R(), Math.pow(R(), 0.75));
    v.set(px, Math.max(0.04, py), pz);
    shape(v, b, o, n);
    if (o.y < 0.1) continue;
    const s = 0.24 + R() * 0.16;
    // Kartenebene: senkrecht zur Normalen, zufällig gedreht und gekippt (steht etwas ab)
    t1.crossVectors(n, Math.abs(n.y) > 0.9 ? ax : up).normalize();
    t2.crossVectors(n, t1).normalize();
    const a = R() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const e1 = t1.clone().multiplyScalar(ca).addScaledVector(t2, sa);
    const e2 = t1.clone().multiplyScalar(-sa).addScaledVector(t2, ca);
    const tilt = 0.25 + R() * 0.55;
    e2.multiplyScalar(Math.cos(tilt)).addScaledVector(n, Math.sin(tilt));
    const c0 = o.clone().addScaledVector(n, 0.015 + R() * 0.03);
    const quad = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => c0.clone().addScaledVector(e1, (u * s) / 2).addScaledVector(e2, (w * s) / 2));
    // Normale: Heckenform, leicht nach oben (Licht von oben fällt weich darauf)
    const nn = n.clone().multiplyScalar(0.8).addScaledVector(up, 0.35).normalize();
    // Farbe: oben heller und frischer, unten dunkel; je Büschel etwas anders
    const hk = Math.min(1, o.y / H), k = 0.62 + 0.5 * hk + (R() - 0.5) * 0.18;
    const cr = b.col.r * k * (0.95 + R() * 0.12), cg = b.col.g * k * (1 + hk * 0.12), cb = b.col.b * k * 0.95;
    // ganzes Büschelbild, jede zweite Karte gespiegelt (weniger Wiederholung)
    const uvs = R() < 0.5 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]];
    for (const idx of [0, 1, 2, 0, 2, 3]) {
      P.push(quad[idx].x, quad[idx].y, quad[idx].z);
      N.push(nn.x, nn.y, nn.z);
      U.push(uvs[idx][0], uvs[idx][1]);
      C.push(cr, cg, cb);
    }
  }
}

// opt.seg / opt.hseg: Netzweite des Kerns (Meter) / Stufen in der Höhe; opt.leaves: Anteil der Büschel.
// Am Stadtrand (nur von weitem zu sehen, mehrere Kilometer Hecke) grob und mit wenig Laub.
export function hedgeMesh(runs, q, seed = 1, opt = {}) {
  const group = new Group();
  if (!runs.length) return group;
  const { leafTex: lt, coreTex: ct } = textures();
  const R = rng(seed);
  // „Niedrig“ (schwache Handys): halb so feines Netz
  const lowQ = q.name === "niedrig", seg = (opt.seg ?? 0.18) * (lowQ ? 2 : 1), hseg = lowQ ? Math.ceil((opt.hseg ?? 5) / 2) : opt.hseg;
  const cores = runs.map((b) => coreGeometry(b, seg, hseg));
  const coreMat = surface("#ffffff", { vertexColors: true, roughness: 0.95, ...(ct ? { map: ct } : {}) });
  const core = new Mesh(mergeGeometries(cores), coreMat);
  core.castShadow = core.receiveShadow = !!q.shadows;
  core.userData.hedge = "kern";
  group.add(core);
  const perM2 = (q.name === "niedrig" || !lt ? 0 : q.name === "mittel" ? 24 : 42) * (opt.leaves ?? 1);
  if (perM2) {
    const P = [], N = [], U = [], C = [];
    for (const b of runs) leafCards(b, perM2, R, P, N, U, C);
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new Float32BufferAttribute(U, 2));
    g.setAttribute("color", new Float32BufferAttribute(C, 3));
    g.computeBoundingSphere();
    const leafMat = surface("#ffffff", { vertexColors: true, roughness: 0.8, map: lt, alphaTest: 0.5, side: DoubleSide });
    // mit Kantenglättung (MSAA) weiche statt flimmernder Blattränder
    if (q.aa) leafMat.alphaToCoverage = true;
    const leaves = new Mesh(g, leafMat);
    leaves.castShadow = leaves.receiveShadow = !!q.shadows;
    leaves.userData.hedge = "laub";
    group.add(leaves);
  }
  return group;
}

// Tönung je Hecke (das Grün steckt im Blätterbild): neutral, etwas gelblicher, etwas kühler
export const HEDGE_COLORS = [new Color("#ffffff"), new Color("#fff4dc"), new Color("#e8f4ea")];
