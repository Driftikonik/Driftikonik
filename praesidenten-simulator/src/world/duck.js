// =====================================================================
//  3D-Stadt · Stockente (Erpel und Weibchen)
//  Statt Kugeln, Kasten-Schnabel und Kegel-Schwanz jetzt:
//  • geformter Körper: breite Brust, schmal zulaufendes, leicht gehobenes Heck,
//    flacher Bauch; liegt mit etwa einem Drittel im Wasser
//  • Gefieder als Textur: beim Weibchen braune Schuppenfedern mit hellem Rand,
//    beim Erpel feine graue Wellenlinien an den Flanken
//  • angelegte Flügel mit blauem Spiegel und weißen Rändern
//  • Erpel: grün schillernder Kopf, weißer Halsring, kastanienbraune Brust,
//    schwarzes Heck mit weißem Schwanz und Ringellocke
//  • Weibchen: dunkler Scheitel und Augenstreif, orangefarbener Schnabel mit dunklem Sattel
//  • Schnabel flach und vorn breiter, mit dunklem Nagel an der Spitze
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, SphereGeometry, CylinderGeometry, TorusGeometry, Color, CanvasTexture, SRGBColorSpace, RepeatWrapping, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface } from "./materials.js";
import { rng } from "./textures.js";

const _c = new Color();
const C = (h) => new Color(h);

// Farben je Ecke setzen: fn(farbe, x, y, z) mit Koordinaten der unverformten Form
function paint(g, fn) {
  const p = g.attributes.position, arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    fn(_c, p.getX(i), p.getY(i), p.getZ(i), i);
    arr.set([_c.r, _c.g, _c.b], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(arr, 3));
  return g;
}
// Normalen an der Naht der Kugel angleichen (sonst sieht man einen Strich an der Flanke)
function smoothSeam(g) {
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    (map.get(k) || map.set(k, []).get(k)).push(i);
  }
  for (const ids of map.values()) {
    if (ids.length < 2) continue;
    let x = 0, y = 0, z = 0;
    for (const i of ids) (x += n.getX(i)), (y += n.getY(i)), (z += n.getZ(i));
    const l = Math.hypot(x, y, z) || 1;
    for (const i of ids) n.setXYZ(i, x / l, y / l, z / l);
  }
  return g;
}
const only = (g, keep) => {
  for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k);
  return g.index ? g.toNonIndexed() : g;
};

// Gefieder-Texturen (Graustufen, werden mit den Eckfarben multipliziert)
const TEX = {};
function featherTexture(kind) {
  if (TEX[kind]) return TEX[kind];
  const W = 256, H = 128, c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d"), R = rng(kind === "scale" ? 71 : 72);
  x.fillStyle = "#d4d4d4";
  x.fillRect(0, 0, W, H);
  if (kind === "scale") {
    // Schuppenfedern: dunkle Mitte, heller Saum, in versetzten Reihen (Weibchen)
    const fw = 40, fh = 30;
    for (let row = -1; row * fh * 0.62 < H + fh; row++)
      for (let col = -1; col * fw < W + fw; col++) {
        const sz = 0.8 + R() * 0.45, cx = col * fw + (row % 2 ? fw / 2 : 0) + (R() - 0.5) * 12, cy = row * fh * 0.62 + (R() - 0.5) * 6;
        x.fillStyle = `rgb(${226 + R() * 20 | 0},${226 + R() * 20 | 0},${226 + R() * 20 | 0})`;
        x.beginPath();
        x.ellipse(cx, cy, fw * 0.56 * sz, fh * 0.62 * sz, (R() - 0.5) * 0.5, 0, Math.PI * 2);
        x.fill();
        const d = 128 + R() * 40 | 0;
        x.fillStyle = `rgb(${d},${d},${d})`;
        x.beginPath();
        x.ellipse(cx, cy - 2, fw * 0.3 * sz, fh * 0.42 * sz, (R() - 0.5) * 0.5, 0, Math.PI * 2);
        x.fill();
        // Schaft: dünne dunkle Mittellinie
        x.strokeStyle = "rgba(40,40,40,0.5)";
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(cx, cy - fh * 0.5);
        x.lineTo(cx, cy + fh * 0.2);
        x.stroke();
      }
  } else {
    // feine Wellenlinien (Erpel-Flanken)
    x.fillStyle = "#e4e4e4";
    x.fillRect(0, 0, W, H);
    x.strokeStyle = "rgba(70,70,70,0.42)";
    x.lineWidth = 0.9;
    for (let y = 1; y < H; y += 2.6) {
      x.beginPath();
      const ph = R() * 6;
      for (let px = 0; px <= W; px += 4) x.lineTo(px, y + Math.sin(px * 0.21 + ph) * 0.9 + (R() - 0.5) * 0.4);
      x.stroke();
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return (TEX[kind] = t);
}

// Körper aus einer Kugel geformt; u/v für das Gefieder werden aus der Form berechnet
function bodyGeometry(male, seg) {
  const g = new SphereGeometry(1, seg, Math.round(seg * 0.65));
  const p = g.attributes.position, uv = g.attributes.uv;
  const L = 0.29, W = 0.13, H = 0.105;
  const col = new Float32Array(p.count * 3);
  const breast = C("#5c321e"), flank = C("#bdb9b0"), belly = C("#d2cec5"), back = C("#6c6457"), black = C("#1b1b1b"), white = C("#e6e4de");
  const fBase = C("#8c6a44"), fBack = C("#664a30"), fBelly = C("#a8875c"), fTail = C("#7a5a39");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const fz = z > 0 ? 1 - 0.12 * z * z : 1 - 0.5 * z * z;
    let X = x * W * fz, Y = y * H * (y < 0 ? 0.74 : 1 - 0.12 * z * z), Z = z * L;
    if (z < -0.35) {
      const k = (-z - 0.35) / 0.65;
      Y += k * k * 0.075;
      X *= 1 - 0.35 * k;
    }
    if (z > 0.35 && y > -0.3) Y += (z - 0.35) * 0.03;
    p.setXYZ(i, X, Y - 0.02, Z);
    uv.setXY(i, (Math.atan2(x, z) / (Math.PI * 2) + 0.5) * 5, (y * 0.5 + 0.5) * 2.4);
    // Farbzonen
    if (male) {
      if (z < -0.8) _c.copy(black);
      else if (z < -0.66) _c.copy(white).lerp(black, y > 0.3 ? 0.6 : 0);
      else if (z < -0.5 && y > -0.1) _c.copy(black);
      else if (z > 0.5) _c.copy(breast).lerp(flank, Math.max(0, Math.min(1, (0.62 - z) / 0.12)));
      else if (y > 0.55) _c.copy(back);
      else _c.copy(flank).lerp(belly, Math.max(0, -y));
    } else {
      if (z < -0.7) _c.copy(fTail);
      else if (y > 0.55) _c.copy(fBack);
      else _c.copy(fBase).lerp(fBelly, Math.max(0, -y * 0.8));
    }
    col.set([_c.r, _c.g, _c.b], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return smoothSeam(g);
}

// angelegter Flügel mit Spiegel (blau, weiß gesäumt)
function wingGeometry(male, s, seg) {
  const g = new SphereGeometry(1, seg, Math.round(seg * 0.6));
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  const base = C(male ? "#8b857a" : "#755838"), tip = C(male ? "#4b463e" : "#5a4229"), blue = C("#2f45a6"), white = C("#ecebe6");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const out = x * s > -0.2;
    if (out && z < -0.18 && z > -0.62 && y < 0.1 && y > -0.75) _c.copy(z < -0.55 || z > -0.24 ? white : blue);
    else _c.copy(base).lerp(tip, Math.max(0, Math.min(1, (-z - 0.45) / 0.5)));
    col.set([_c.r, _c.g, _c.b], i * 3);
    uv.setXY(i, (z * 0.5 + 0.5) * 2.2, (y * 0.5 + 0.5) * 1.2);
    p.setXYZ(i, x * 0.032, y * 0.05, z * 0.165);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  smoothSeam(g);
  g.rotateX(-0.14);
  g.rotateY(s * 0.1);
  g.translate(s * 0.094, 0.045, -0.07);
  return g;
}

// Schwanzfedern (flach, leicht gehoben)
function tailGeometry(male, seg) {
  const g = new SphereGeometry(1, seg, 6);
  const p = g.attributes.position, uv = g.attributes.uv, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    _c.set(male ? (Math.abs(x) > 0.55 ? "#e9e7e1" : "#3b3a38") : "#6f5234");
    col.set([_c.r, _c.g, _c.b], i * 3);
    uv.setXY(i, x + 0.5, z + 0.5);
    p.setXYZ(i, x * 0.046, y * 0.01, z * 0.06);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.rotateX(0.32); // hinteres Ende nach oben
  g.translate(0, 0.046, -0.255);
  return g;
}

// Hals, Kopf, Schnabel, Augen (ohne Gefiederbild, Erpelkopf glänzt)
function headParts(male, seg) {
  const parts = [];
  const neck = new CylinderGeometry(0.046, 0.076, 0.075, seg, 4, true);
  paint(neck, (c, x, y) => {
    const k = (y + 0.0375) / 0.075; // 0 unten, 1 oben
    if (male) c.copy(k > 0.55 && k < 0.72 ? C("#f0efea") : k >= 0.72 ? C("#1d5a37") : C("#5a311d"));
    else c.set("#8c6c47").lerp(C("#a9895f"), k * 0.6);
  });
  neck.rotateX(0.42);
  neck.translate(0, 0.092, 0.196);
  parts.push(neck);
  const head = new SphereGeometry(0.066, seg + 2, seg);
  paint(head, (c, x, y, z) => {
    const ny = y / 0.066, nx = x / 0.066;
    if (male) c.set("#1a5636").lerp(C("#2d7a4a"), Math.max(0, ny * 0.6)).multiplyScalar(0.85 + 0.25 * Math.abs(nx));
    else if (ny > 0.55) c.set("#4d3826");
    else if (Math.abs(nx) > 0.55 && ny > 0.02 && ny < 0.24) c.set("#4a3424");
    else c.set("#9a7a52").lerp(C("#b8996c"), Math.max(0, -ny));
  });
  head.scale(0.78, 0.82, 1.28);
  head.rotateX(-0.1);
  head.translate(0, 0.153, 0.232);
  parts.push(head);
  // Schnabel: flach, zur Spitze breiter, Spitze leicht nach unten
  const bill = new SphereGeometry(1, 12, 8);
  const bp = bill.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i);
    bp.setXYZ(i, x * 0.024 * (1 + 0.28 * z), y * 0.0105 * (1 - 0.25 * z), z * 0.056);
  }
  paint(bill, (c, x, y, z) => {
    if (z > 0.051) c.set("#252220"); // Nagel
    else if (male) c.set("#cdbb35").multiplyScalar(0.9 + 6 * y);
    else c.set(Math.abs(x) < 0.012 && y > 0.002 && z > -0.03 ? "#5b3b20" : "#cf7f2c");
  });
  bill.computeVertexNormals();
  bill.rotateX(0.22);
  bill.translate(0, 0.142, 0.326);
  parts.push(bill);
  for (const s of [-1, 1]) {
    const eye = new SphereGeometry(0.0085, 8, 6);
    paint(eye, (c) => c.set("#0a0a0a"));
    eye.translate(s * 0.046, 0.165, 0.258);
    parts.push(eye);
  }
  if (male) {
    // Ringellocke am Heck
    const curl = new TorusGeometry(0.011, 0.0035, 4, 8, Math.PI * 1.25);
    paint(curl, (c) => c.set("#151515"));
    curl.rotateY(Math.PI / 2);
    curl.rotateX(0.6);
    curl.translate(0, 0.07, -0.235);
    parts.push(curl);
  }
  return mergeGeometries(parts.map((g) => only(g, ["position", "normal", "color"])));
}

export function makeDuck(male, q) {
  const seg = q.name === "niedrig" ? 12 : 26;
  const feathered = mergeGeometries([bodyGeometry(male, seg), wingGeometry(male, -1, seg - 6), wingGeometry(male, 1, seg - 6), tailGeometry(male, 10)].map((g) => only(g, ["position", "normal", "color", "uv"])));
  const body = new Mesh(feathered, surface("#ffffff", { vertexColors: true, map: featherTexture(male ? "fine" : "scale"), roughness: 0.78 }));
  const head = new Mesh(headParts(male, seg > 12 ? 16 : 8), surface("#ffffff", { vertexColors: true, roughness: male ? 0.42 : 0.7 }));
  const g = new Group();
  g.add(body, head);
  body.castShadow = head.castShadow = q.shadows;
  return g;
}
