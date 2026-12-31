// =====================================================================
//  3D-Stadt · Stadtrand: Vorstadt, Landstraßen, Felder, Wäldchen, Hügel
//  Ersetzt den runden Waldring, der die Stadt wie eine Insel aussehen
//  ließ. Reine Kulisse: begehbar bleibt die Stadt bis ±79 m.
//  Alles in wenigen Zeichenaufrufen (zusammengeführte Geometrie,
//  instanzierte Bäume, keine Schatten), damit Handys flüssig bleiben.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, Float32BufferAttribute, Mesh, InstancedMesh, Object3D, Color, CanvasTexture, SRGBColorSpace, RepeatWrapping, CylinderGeometry, IcosahedronGeometry, ConeGeometry, DoubleSide } from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import * as L from "./layout.js";
import { surface, weathered } from "./materials.js";
import { pbrSet, pbrRepeat } from "./pbr.js";
import { rng } from "./textures.js";
import { hedgeMesh, HEDGE_COLORS } from "./hedges.js";
import { paintedForest, paintedTreeMats } from "./nature.js";

const CITY = L.HALF; // 80: Rand der begehbaren Stadt
export const BAND = 240; // bis hierhin Vorstadt, danach Felder
const HILLS_IN = 390, HILLS_OUT = 770;
const ROAD_END = HILLS_IN + 60;

// Landstraßen: Verlängerung der Stadtstraßen, die am Rand enden
export function outerRoads() {
  const out = [];
  for (const z of L.ROADS_Z) for (const s of [-1, 1]) out.push({ axis: "x", line: z, a: s > 0 ? CITY : -ROAD_END, b: s > 0 ? ROAD_END : -CITY, w: L.ROAD_W, major: true });
  for (const r of L.ROADS_X) {
    if (r.to >= CITY - 1) out.push({ axis: "z", line: r.x, a: CITY, b: ROAD_END, w: L.ROAD_W, major: true });
    if (r.from <= -CITY + 1) out.push({ axis: "z", line: r.x, a: -ROAD_END, b: -CITY, w: L.ROAD_W, major: true });
  }
  // Wohnstraßen der Vorstadt (Raster passend zur Stadt)
  const lim = BAND - 4;
  for (const x of [124, 172, 220]) for (const s of [-1, 1]) out.push({ axis: "z", line: s * x, a: -lim, b: lim, w: 6 });
  for (const z of [128, 176, 222]) for (const s of [-1, 1]) out.push({ axis: "x", line: s * z, a: -lim, b: lim, w: 6 });
  return out;
}
const cheb = (x, z) => Math.max(Math.abs(x), Math.abs(z));

// ---------------- Geometrie-Sammler (nicht indiziert) ----------------
class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
  }
  tri(a, b, c, ua, ub, uc, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const [P, U] of [[a, ua], [b, ub], [c, uc]]) {
      this.p.push(P[0], P[1], P[2]);
      this.n.push(nx, ny, nz);
      this.u.push(U[0], U[1]);
      this.c.push(col.r, col.g, col.b);
    }
  }
  // Viereck a-b-c-d gegen den Uhrzeigersinn (von vorn gesehen)
  quad(a, b, c, d, ua, ub, uc, ud, col) {
    this.tri(a, b, c, ua, ub, uc, col);
    this.tri(a, c, d, ua, uc, ud, col);
  }
  geometry() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.u, 2));
    g.setAttribute("color", new Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  get empty() {
    return !this.p.length;
  }
}

// ---------------- Fassadenbild der Vorstadthäuser ----------------
// 4 Fensterachsen × 2 Geschosse (12 m × 5,6 m), oben ein Streifen glatter Putz für die Giebel.
// Zweites Bild mit denselben Maßen: nachts erleuchtete Fenster (Leuchtkarte).
const TEX_W = 12, FLOOR_H = 2.8;
let FAC = null;
function facadeTextures() {
  if (FAC) return FAC;
  const W = 512, H = 320, fl = 128; // 2 Geschosse à 128 px, 64 px glatter Putz oben
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    return c;
  };
  const a = mk(), e = mk(), r = mk();
  const x = a.getContext("2d"), y = e.getContext("2d"), z = r.getContext("2d");
  // Rauheit (seit 2.7): Putz matt, Glas glatt → spiegelt den echten Himmel (Umgebungsbild)
  z.fillStyle = "#ececec";
  z.fillRect(0, 0, W, H);
  const R = rng(77);
  x.fillStyle = "#dcd7ce";
  x.fillRect(0, 0, W, H);
  // feine Putzstruktur
  for (let i = 0; i < 2600; i++) {
    const v = 200 + R() * 55;
    x.fillStyle = `rgba(${v},${v},${v - 6},0.25)`;
    x.fillRect(R() * W, R() * H, 2, 2);
  }
  y.fillStyle = "#000";
  y.fillRect(0, 0, W, H);
  // Sockel (unterste 0,4 m)
  const py = H - Math.round((0.4 / FLOOR_H) * fl);
  x.fillStyle = "#a59d90";
  x.fillRect(0, py, W, H - py);
  const bay = W / 4;
  for (let f = 0; f < 2; f++) {
    const top = H - (f + 1) * fl; // Oberkante des Geschosses im Bild
    for (let b = 0; b < 4; b++) {
      const door = f === 0 && b === 1;
      const ww = door ? 0.36 : 0.42, wh = door ? 0.74 : 0.5;
      const wx = b * bay + bay * (0.5 - ww / 2), wy = door ? top + fl * 0.24 : top + fl * 0.22;
      const w = bay * ww, h = fl * wh;
      // Rahmen hell, Glas dunkel mit Himmelsschimmer, Fensterbank
      x.fillStyle = "#f6f4ef";
      x.fillRect(wx - 4, wy - 4, w + 8, h + 8);
      z.fillStyle = door ? "#b4b4b4" : "#9a9a9a";
      z.fillRect(wx - 4, wy - 4, w + 8, h + 8);
      if (door) {
        x.fillStyle = ["#4a3324", "#2f3b45", "#5a2d26"][(R() * 3) | 0];
        x.fillRect(wx, wy, w, h);
        x.fillStyle = "rgba(255,255,255,0.18)";
        x.fillRect(wx + w * 0.2, wy + h * 0.1, w * 0.6, h * 0.25);
      } else {
        const g = x.createLinearGradient(0, wy, 0, wy + h);
        g.addColorStop(0, "#5d6f80");
        g.addColorStop(1, "#1f2830");
        x.fillStyle = g;
        x.fillRect(wx, wy, w, h);
        z.fillStyle = "#1e1e1e";
        z.fillRect(wx, wy, w, h);
        // hinter dem Glas (seit 2.7): Gardinen mit Falten, manchmal ein halb heruntergelassenes Rollo
        // feste Mischung, damit jedes Haus belebt aussieht: meist Gardinen, zwei Rollos, eins leer
        const kind = ["vorhang", "", "rollo", "vorhang", "rollo", "vorhang", "leer", "vorhang"][f * 4 + b];
        if (kind === "vorhang") {
          const cc = ["#ece4d3", "#e0d5c0", "#d3dade", "#e9dccb", "#dccfbe"][(R() * 5) | 0];
          for (const side of [0, 1]) {
            // oben breit, in 60 % Höhe gerafft, unten wieder etwas breiter
            const cw = w * (0.24 + R() * 0.08), o = side ? wx + w : wx, sg = side ? -1 : 1;
            x.fillStyle = cc;
            x.globalAlpha = 0.9;
            x.beginPath();
            x.moveTo(o, wy);
            x.lineTo(o + sg * cw, wy);
            x.quadraticCurveTo(o + sg * cw * 0.5, wy + h * 0.45, o + sg * cw * 0.5, wy + h * 0.62);
            x.quadraticCurveTo(o + sg * cw * 0.62, wy + h * 0.8, o + sg * cw * 0.72, wy + h);
            x.lineTo(o, wy + h);
            x.fill();
            x.globalAlpha = 1;
            // Falten
            for (let k = 2; k < cw * 0.7; k += 3) {
              x.fillStyle = (k / 3) % 2 < 1 ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.1)";
              x.fillRect(o + sg * k - (side ? 1.5 : 0), wy, 1.5, h * 0.55);
            }
          }
        } else if (kind === "rollo") {
          const bh = h * (0.2 + R() * 0.3);
          x.fillStyle = ["#e4ddd0", "#d6d0c4", "#cfc3ae"][(R() * 3) | 0];
          x.fillRect(wx, wy, w, bh);
          x.fillStyle = "rgba(0,0,0,0.12)";
          for (let k = 3; k < bh; k += 4) x.fillRect(wx, wy + k, w, 1);
          x.fillStyle = "rgba(0,0,0,0.3)";
          x.fillRect(wx, wy + bh, w, 2);
        }
        // Spiegelung: schräger heller Streifen und heller oberer Rand (Himmel)
        x.save();
        x.beginPath();
        x.rect(wx, wy, w, h);
        x.clip();
        x.fillStyle = "rgba(220,232,245,0.13)";
        const sx = wx + R() * w * 0.6;
        x.beginPath();
        x.moveTo(sx, wy + h);
        x.lineTo(sx + w * 0.22, wy + h);
        x.lineTo(sx + w * 0.62, wy);
        x.lineTo(sx + w * 0.4, wy);
        x.fill();
        x.restore();
        x.fillStyle = "#f6f4ef";
        x.fillRect(wx + w / 2 - 2, wy, 4, h);
        x.fillRect(wx, wy + h * 0.32, w, 3);
        x.fillStyle = "#b8b2a6";
        x.fillRect(wx - 7, wy + h + 4, w + 14, 6);
        // Laibungsschatten oben und links
        x.fillStyle = "rgba(0,0,0,0.28)";
        x.fillRect(wx, wy, w, 5);
        x.fillRect(wx, wy, 4, h);
        if (R() < 0.5) {
          y.fillStyle = ["#ffcf86", "#ffe2a8", "#fff0d0", "#ffc070"][(R() * 4) | 0];
          y.fillRect(wx, wy, w, h);
          y.fillStyle = "rgba(0,0,0,0.5)";
          y.fillRect(wx + w / 2 - 2, wy, 4, h);
        }
      }
    }
  }
  const tex = (c, srgb) => {
    const t = new CanvasTexture(c);
    if (srgb) t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };
  FAC = { map: tex(a, true), emissive: tex(e, true), rough: tex(r, false), vFloors: (2 * fl) / H, vPlain: 1 - 32 / H };
  return FAC;
}

const PLASTER = ["#efe8da", "#e8dcc2", "#ded2bc", "#f1ede6", "#d9d4c8", "#e6d3bd", "#cfc6b4", "#eadfca", "#d6c8b0", "#c9cdc4"];
const ROOFS = ["#9a4a36", "#8a4434", "#a85c3e", "#5a5c60", "#45474c", "#7b3f30", "#6b3a2e", "#3d3f44"];

// Einfamilienhaus mit Satteldach. Lokal: Front zeigt nach +z, First parallel zu x.
function buildHouse(B, h, F) {
  const { x: cx, z: cz, ry, w, d, floors, pitch, wall, roof } = h;
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const P = (x, y, z) => [cx + x * cos + z * sin, y, cz - x * sin + z * cos];
  const H = h.H ?? floors * FLOOR_H + 0.15, rise = (d / 2) * Math.tan(pitch), R = H + rise;
  const vy = (y) => (y / (2 * FLOOR_H)) * F.vFloors;
  const wc = new Color(wall), rc = new Color(roof);
  const u0 = h.seed * 0.37;
  // Wände: Vorder- und Rückseite, dann die Giebelseiten (Scheunen bringen eigene Wände mit)
  for (const s of h.noWalls ? [] : [1, -1]) {
    const z = (s * d) / 2;
    const xa = -s * (w / 2), xb = s * (w / 2);
    const ua = u0 + (s > 0 ? 0 : w) / TEX_W, ub = u0 + (s > 0 ? w : 0) / TEX_W;
    B.wall.quad(P(xa, 0, z), P(xb, 0, z), P(xb, H, z), P(xa, H, z), [ua, 0], [ub, 0], [ub, vy(H)], [ua, vy(H)], wc);
  }
  for (const s of [1, -1]) {
    const x = (s * w) / 2;
    const za = s * (d / 2), zb = -s * (d / 2);
    const ua = u0 + 0.5, ub = u0 + 0.5 + d / TEX_W;
    if (!h.noWalls) B.wall.quad(P(x, 0, za), P(x, 0, zb), P(x, H, zb), P(x, H, za), [ua, 0], [ub, 0], [ub, vy(H)], [ua, vy(H)], wc);
    // Giebeldreieck: glatter Putz
    B.wall.tri(P(x, H, za), P(x, H, zb), P(x, R, 0), [ua, F.vPlain], [ub, F.vPlain], [(ua + ub) / 2, 0.99], wc);
  }
  // Dach mit Überstand
  const o = 0.45, ox = 0.32;
  const ye = H - o * Math.tan(pitch);
  const slope = Math.hypot(d / 2 + o, rise + o * Math.tan(pitch));
  for (const s of [1, -1]) {
    const ze = s * (d / 2 + o);
    const a = P(-s * (w / 2 + ox), ye, ze), b = P(s * (w / 2 + ox), ye, ze), c = P(s * (w / 2 + ox), R, 0), dd = P(-s * (w / 2 + ox), R, 0);
    const uw = (w + 2 * ox) / 1.6, vs = slope / 1.2;
    B.roof.quad(a, b, c, dd, [0, 0], [uw, 0], [uw, vs], [0, vs], rc);
  }
  // Schornstein (manche Häuser)
  if (h.chimney) {
    const cxl = w * 0.22, czl = -d * 0.12, cw = 0.32, top = R + 0.9;
    const base = H + (d / 2 - Math.abs(czl)) * Math.tan(pitch) - 0.3;
    const cc = new Color("#8a5544");
    for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) {
      B.plain.quad(P(cxl + ax * cw, base, czl + az * cw), P(cxl + bx * cw, base, czl + bz * cw), P(cxl + bx * cw, top, czl + bz * cw), P(cxl + ax * cw, top, czl + az * cw), [0, 0], [1, 0], [1, 1], [0, 1], cc);
    }
    B.plain.quad(P(cxl - cw, top, czl + cw), P(cxl + cw, top, czl + cw), P(cxl + cw, top, czl - cw), P(cxl - cw, top, czl - cw), [0, 0], [1, 0], [1, 1], [0, 1], cc.clone().multiplyScalar(0.5));
  }
}

// Quader (Hecken, Scheunen-Sockel …) in einen Sammler
function box(B, cx, cz, ry, w, hgt, d, col, y0 = 0) {
  const cos = Math.cos(ry), sin = Math.sin(ry);
  const P = (x, y, z) => [cx + x * cos + z * sin, y, cz - x * sin + z * cos];
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2, y1 = y0 + hgt;
  const top = col.clone().multiplyScalar(1.08);
  B.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0], [w, 0], [w, hgt], [0, hgt], col);
  B.quad(P(x1, y0, z0), P(x0, y0, z0), P(x0, y1, z0), P(x1, y1, z0), [0, 0], [w, 0], [w, hgt], [0, hgt], col);
  B.quad(P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), [0, 0], [d, 0], [d, hgt], [0, hgt], col);
  B.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [0, 0], [d, 0], [d, hgt], [0, hgt], col);
  B.quad(P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), [0, 0], [w, 0], [w, d], [0, d], top);
}

// ---------------- Planung: Häuser, Gärten, Bäume ----------------
export function planOutskirts(seed = 4711, dense = 1) {
  const R = rng(seed);
  const roads = outerRoads();
  const houses = [], hedges = [], trees = [], barns = [];
  // Raster für schnelle Überlappungsprüfung (8-m-Zellen)
  const grid = new Map();
  const key = (i, j) => i * 4096 + j;
  const cellsOf = (x0, z0, x1, z1) => {
    const out = [];
    for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(z0 / 8); j <= Math.floor(z1 / 8); j++) out.push(key(i, j));
    return out;
  };
  const free = (x0, z0, x1, z1) => {
    for (const k of cellsOf(x0, z0, x1, z1)) for (const r of grid.get(k) || []) if (x0 < r[2] && x1 > r[0] && z0 < r[3] && z1 > r[1]) return false;
    return true;
  };
  const take = (x0, z0, x1, z1) => {
    const r = [x0, z0, x1, z1];
    for (const k of cellsOf(x0, z0, x1, z1)) (grid.get(k) || grid.set(k, []).get(k)).push(r);
  };
  const onRoad = (x0, z0, x1, z1, skip) =>
    roads.some((r) => {
      if (r === skip) return false;
      const m = r.w / 2 + 1.2;
      return r.axis === "x" ? z0 < r.line + m && z1 > r.line - m && x1 > r.a && x0 < r.b : x0 < r.line + m && x1 > r.line - m && z1 > r.a && z0 < r.b;
    });
  // Häuser entlang aller Straßen in der Vorstadt
  for (const r of roads) {
    for (const s of [-1, 1]) {
      let t = r.a + 4 + R() * 6;
      while (t < r.b - 4) {
        const w = 8 + R() * 3.2, d = 8 + R() * 2.2, yard = 4.5 + R() * 3;
        const gap = 4 + R() * 6;
        const tc = t + w / 2;
        const off = r.w / 2 + yard + d / 2;
        const cx = r.axis === "x" ? tc : r.line + s * off;
        const cz = r.axis === "x" ? r.line + s * off : tc;
        const hx = r.axis === "x" ? w / 2 : d / 2, hz = r.axis === "x" ? d / 2 : w / 2;
        const x0 = cx - hx - 1, x1 = cx + hx + 1, z0 = cz - hz - 1, z1 = cz + hz + 1;
        const inBand = cheb(x0, z0) <= BAND && cheb(x1, z1) <= BAND && cheb(x0, z1) <= BAND && cheb(x1, z0) <= BAND;
        const outCity = !(Math.abs(cx) < CITY + 6 + hx && Math.abs(cz) < CITY + 6 + hz);
        if (inBand && outCity && R() < 0.93 * dense && !onRoad(x0, z0, x1, z1, r) && free(x0, z0, x1, z1)) {
          take(x0, z0, x1, z1);
          // Front zeigt zur Straße
          const ry = r.axis === "x" ? (s > 0 ? Math.PI : 0) : s > 0 ? -Math.PI / 2 : Math.PI / 2;
          const floors = R() < 0.72 ? 2 : 1;
          houses.push({
            x: cx, z: cz, ry: ry + (R() - 0.5) * 0.04, w, d, floors,
            pitch: ((floors === 1 ? 38 : 32) + R() * 12) * (Math.PI / 180),
            wall: PLASTER[(R() * PLASTER.length) | 0], roof: ROOFS[(R() * ROOFS.length) | 0],
            chimney: R() < 0.55, seed: (R() * 8) | 0,
          });
          // Hecke oder Zaun vorn am Grundstück (mit Lücke für den Weg)
          const fz = r.w / 2 + 0.9, plot = w + gap * 0.8;
          const hedgeCol = R() < 0.7 ? "hedge" : "fence";
          for (const part of [[-plot / 2, -0.9], [0.9, plot / 2]]) {
            const len = part[1] - part[0];
            if (len < 0.6) continue;
            const mid = tc + (part[0] + part[1]) / 2;
            hedges.push({ x: r.axis === "x" ? mid : r.line + s * fz, z: r.axis === "x" ? r.line + s * fz : mid, ry: r.axis === "x" ? 0 : Math.PI / 2, len, kind: hedgeCol });
          }
          // Gartenbäume hinter dem Haus
          const nt = R() < 0.75 ? 1 + ((R() * 2) | 0) : 0;
          for (let i = 0; i < nt; i++) {
            const bo = off + d / 2 + 3 + R() * 4, lat = (R() - 0.5) * w;
            const tx = r.axis === "x" ? tc + lat : r.line + s * bo, tz = r.axis === "x" ? r.line + s * bo : tc + lat;
            if (!onRoad(tx - 2, tz - 2, tx + 2, tz + 2) && cheb(tx, tz) > CITY + 8) trees.push([tx, tz, 0.75 + R() * 0.5, R(), R() < 0.2]);
          }
        }
        t += w + gap;
      }
    }
  }
  // Alleebäume an den Landstraßen außerhalb der Vorstadt
  for (const r of roads) {
    if (!r.major) continue;
    for (let t = r.a; t < r.b; t += 13 + R() * 4) {
      if (Math.abs(t) < BAND + 6) continue;
      for (const s of [-1, 1]) {
        const o = r.w / 2 + 2.6;
        trees.push([r.axis === "x" ? t : r.line + s * o, r.axis === "x" ? r.line + s * o : t, 0.85 + R() * 0.3, R(), false]);
      }
    }
  }
  // Wäldchen und Höfe zwischen den Feldern
  const clear = (x, z, m) => !onRoad(x - m, z - m, x + m, z + m) && cheb(x, z) > BAND + 10 && Math.hypot(x, z) < HILLS_IN + 20;
  for (let k = 0; k < 16 * dense; k++) {
    const a = R() * Math.PI * 2, rr = BAND + 30 + R() * (HILLS_IN - BAND - 20);
    const wx = Math.cos(a) * rr, wz = Math.sin(a) * rr;
    const n = 14 + ((R() * 26) | 0), sp = 9 + R() * 14;
    for (let i = 0; i < n; i++) {
      const x = wx + (R() - 0.5) * sp * 2.4, z = wz + (R() - 0.5) * sp * 1.6;
      if (clear(x, z, 3)) trees.push([x, z, 0.9 + R() * 0.6, R(), R() < 0.45]);
    }
  }
  for (let k = 0; k < 9; k++) {
    const a = R() * Math.PI * 2, rr = BAND + 40 + R() * 110;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    if (!clear(x, z, 16)) continue;
    const ry = Math.round(R() * 4) * (Math.PI / 2) + (R() - 0.5) * 0.3;
    houses.push({ x, z, ry, w: 11, d: 9, floors: 2, pitch: 0.75, wall: PLASTER[(R() * PLASTER.length) | 0], roof: ROOFS[(R() * 3) | 0], chimney: true, seed: 3 });
    const bx = x + Math.cos(ry) * 17, bz = z - Math.sin(ry) * 17;
    barns.push({ x: bx, z: bz, ry, w: 22, d: 12, wall: R() < 0.5 ? "#8d4b3a" : "#9b958a", roof: R() < 0.5 ? "#55575b" : "#7a3f30" });
    for (let i = 0; i < 5; i++) trees.push([x + (R() - 0.5) * 30, z + (R() - 0.5) * 30, 1 + R() * 0.4, R(), false]);
  }
  return { roads, houses, hedges, trees, barns };
}

// ---------------- Bäume (instanziert, niedrige Polygonzahl) ----------------
function treeGeos() {
  // Laubballen: Ikosaeder, je Eckpunkt etwas ein- oder ausgebeult. Der Versatz hängt nur von der
  // Lage des Punkts ab (doppelte Eckpunkte bekommen denselben, sonst entstünden Risse); danach
  // zusammengeführt, damit die Krone weich schattiert wird statt kantig.
  const blob = (r, x, y, z, seed, det = 1) => {
    const g = new IcosahedronGeometry(r, det);
    g.deleteAttribute("uv");
    g.deleteAttribute("normal");
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const hsh = Math.abs(Math.sin(px * 12.9898 + py * 78.233 + pz * 37.719 + seed * 4.1) * 43758.5453) % 1;
      const k = 0.82 + hsh * 0.3;
      p.setXYZ(i, px * k + x, py * k * 0.92 + y, pz * k + z);
    }
    return mergeVertices(g, 1e-4);
  };
  // nur der große Ballen fein, die kleinen grob: 140 statt 320 Dreiecke je Baum (aus 100–400 m
  // Entfernung nicht zu unterscheiden, auf dem Handy aber deutlich schneller)
  const crown = mergeGeometries([blob(2.3, 0, 4.6, 0, 1), blob(1.7, 1.1, 3.9, 0.5, 2, 0), blob(1.8, -0.9, 4.1, -0.6, 3, 0), blob(1.4, 0.2, 5.9, -0.2, 4, 0)]);
  crown.computeVertexNormals();
  const trunk = new CylinderGeometry(0.14, 0.24, 3.6, 5);
  trunk.translate(0, 1.8, 0);
  trunk.deleteAttribute("uv");
  const firC = mergeGeometries([new ConeGeometry(2.0, 4.2, 7).translate(0, 3.6, 0), new ConeGeometry(1.6, 3.6, 7).translate(0, 5.6, 0), new ConeGeometry(1.1, 3.0, 7).translate(0, 7.4, 0)].map((g) => (g.deleteAttribute("uv"), g)));
  return { crown, trunk, firC };
}

// ---------------- Aufbau ----------------
export function buildOutskirts(city, { showcase = false } = {}) {
  const q = city.q;
  const low = q.name === "niedrig";
  const plan = planOutskirts(4711, low ? 0.55 : 1);
  const group = city.group;
  const F = facadeTextures();
  const B = { wall: new Buf(), roof: new Buf(), plain: new Buf(), road: new Buf(), mark: new Buf() };
  for (const h of plan.houses) buildHouse(B, h, F);
  // Scheunen: hoher Quader mit flachem Satteldach
  for (const b of plan.barns) {
    box(B.plain, b.x, b.z, b.ry, b.w, 6, b.d, new Color(b.wall));
    buildHouse(B, { x: b.x, z: b.z, ry: b.ry, w: b.w, d: b.d, H: 6, noWalls: true, pitch: 0.42, wall: b.wall, roof: b.roof, seed: 0 }, F);
  }
  // Hecken und Zäune vorn an den Gärten
  // seit 2.7: echte Hecken (hedges.js); am Stadtrand grobes Netz und wenig Laub (Kilometer Hecke, nur von weitem)
  const hedgeRuns = [];
  for (const [i, h] of plan.hedges.entries()) {
    if (h.kind === "hedge") {
      const ax = Math.abs(Math.sin(h.ry)) < 0.5, hl = h.len / 2;
      hedgeRuns.push({ x0: h.x - (ax ? hl : 0.35), x1: h.x + (ax ? hl : 0.35), z0: h.z - (ax ? 0.35 : hl), z1: h.z + (ax ? 0.35 : hl), h: 0.95, col: HEDGE_COLORS[i % 3] });
    } else {
      const fc = new Color(i % 2 ? "#e9e6df" : "#6b4f3a");
      box(B.plain, h.x, h.z, h.ry, h.len, 0.08, 0.06, fc, 0.85);
      box(B.plain, h.x, h.z, h.ry, h.len, 0.08, 0.06, fc, 0.4);
      for (let t = -h.len / 2; t <= h.len / 2 + 0.01; t += 1.6) {
        const c = Math.cos(h.ry), s = Math.sin(h.ry);
        box(B.plain, h.x + t * c, h.z - t * s, h.ry, 0.08, 1.0, 0.08, fc);
      }
    }
  }
  // Landstraßen: Asphalt, Seitenstreifen, Mittel- und Randlinien
  const ac = new Color("#ffffff"), sc = new Color("#a9a49a"), wc = new Color("#e8e8e4");
  const strip = (Bf, r, off, wid, y, col, dash = 0) => {
    const along = r.axis === "x";
    const seg = dash ? [] : [[r.a, r.b]];
    if (dash) for (let t = r.a + 1; t < r.b - dash; t += dash * 2) seg.push([t, t + dash]);
    for (const [a, b] of seg) {
      const c0 = r.line + off - wid / 2, c1 = r.line + off + wid / 2;
      const p = along ? [[a, y, c1], [b, y, c1], [b, y, c0], [a, y, c0]] : [[c0, y, a], [c0, y, b], [c1, y, b], [c1, y, a]];
      const uv = along ? [[a / 6, c1 / 6], [b / 6, c1 / 6], [b / 6, c0 / 6], [a / 6, c0 / 6]] : [[c0 / 6, a / 6], [c0 / 6, b / 6], [c1 / 6, b / 6], [c1 / 6, a / 6]];
      Bf.quad(p[0], p[1], p[2], p[3], uv[0], uv[1], uv[2], uv[3], col);
    }
  };
  plan.roads.forEach((r, i) => {
    const y = r.major ? 0.03 : 0.022 + (i % 4) * 0.001;
    strip(B.plain, r, 0, r.w + 2.2, y - 0.006, sc);
    strip(B.road, r, 0, r.w, y, ac);
    if (r.major) {
      strip(B.mark, r, 0, 0.14, y + 0.004, wc, 3);
      for (const s of [-1, 1]) strip(B.mark, r, s * (r.w / 2 - 0.35), 0.14, y + 0.004, wc);
    }
  });
  // Materialien
  const size = q.tex >= 512 ? 512 : q.tex >= 256 ? 256 : 128;
  const wallMat = surface("#ffffff", { map: F.map, vertexColors: true, roughness: low ? 0.92 : 1, ...(low ? {} : { roughnessMap: F.rough, emissive: "#ffffff", emissiveMap: F.emissive, emissiveIntensity: 0 }) });
  // wie in der Stadt: Sockel schmutziger, Putz leicht fleckig, feine Regenspuren
  weathered(wallMat, { grime: 0.24, mottle: 0.1, streak: 0.07 });
  if (!low) city.nightMats.push(wallMat);
  const rs = pbrRepeat(pbrSet("roof", size), 1, 1);
  const roofMat = low ? surface("#ffffff", { map: rs.map, vertexColors: true, side: DoubleSide }) : surface("#ffffff", { map: rs.map, normalMap: rs.normalMap, roughness: 0.85, vertexColors: true, side: DoubleSide });
  const plainMat = surface("#ffffff", { vertexColors: true, roughness: 0.9 });
  const roadMat = city.pmat("asphalt", 1, 1, { color: "#d0d0d0" });
  const markMat = surface("#ffffff", { vertexColors: true, roughness: 0.6 });
  const meshes = [];
  for (const [k, m] of [["wall", wallMat], ["roof", roofMat], ["plain", plainMat], ["road", roadMat], ["mark", markMat]]) {
    if (B[k].empty) continue;
    const mesh = new Mesh(B[k].geometry(), m);
    mesh.receiveShadow = q.shadows && (k === "road" || k === "mark" || k === "plain");
    mesh.userData.outskirts = k;
    group.add(mesh);
    meshes.push(mesh);
  }
  // nah an der Stadt (dort läuft und fährt man vorbei) fein und belaubt, weiter draußen grob
  const nearCity = (r) => Math.hypot((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) < 170;
  for (const [runs, opt, seed] of [
    [hedgeRuns.filter(nearCity), { seg: 0.3, hseg: 3, leaves: 0.5 }, 4711],
    [hedgeRuns.filter((r) => !nearCity(r)), { seg: 0.7, hseg: 2, leaves: 0.12 }, 4712],
  ]) {
    if (!runs.length) continue;
    const hg = hedgeMesh(runs, q, seed, opt);
    hg.userData.outskirts = "hedge";
    group.add(hg);
  }
  // Bäume
  const T = treeGeos();
  const leaf = surface("#ffffff", { roughness: 0.92 }), bark = surface("#5a4434", { roughness: 0.95 });
  // seit 2.7: Bäume, die man von der Stadt aus gut sieht (bis 200 m vom Mittelpunkt), sind echte
  // gebaute Bäume mit Ästen und Blattkarten statt runder Laubballen; nur die fernen bleiben grob.
  const NEAR = 200;
  const isNear = (t) => !low && Math.max(Math.abs(t[0]), Math.abs(t[1])) < NEAR;
  const nearTrees = plan.trees.filter(isNear);
  const farTrees = plan.trees.filter((t) => !isNear(t));
  const decid = farTrees.filter((t) => !t[4]), firs = farTrees.filter((t) => t[4]);
  const o = new Object3D(), c = new Color();
  // je Himmelsrichtung ein eigener Satz: was hinter der Kamera liegt, wird gar nicht gezeichnet
  const SECT = 4;
  const inst = (geo, mat, all, colorFn) => {
    for (let k = 0; k < SECT; k++) {
      const list = all.filter(([x, z]) => Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * SECT) % SECT === k);
      if (!list.length) continue;
      const m = new InstancedMesh(geo, mat, list.length);
      list.forEach(([x, z, s, r], i) => {
        o.position.set(x, 0, z);
        o.rotation.set(0, r * 40, 0);
        o.scale.set(s, s * (0.9 + r * 0.25), s);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        if (colorFn) m.setColorAt(i, colorFn(r, c));
      });
      m.computeBoundingSphere();
      m.userData.outskirts = "trees";
      group.add(m);
      meshes.push(m);
    }
  };
  inst(T.trunk, bark, farTrees);
  const ptMats = nearTrees.length ? paintedTreeMats(q) : null;
  if (ptMats) {
    // gleiche Aufteilung nach Himmelsrichtung; Nadel- oder Laubbaum wie im Plan (r < 0.22 heißt bei den gebauten Bäumen Nadelbaum)
    for (let k = 0; k < 4; k++) {
      const list = nearTrees
        .filter(([x, z]) => Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 4) % 4 === k)
        // etwas größer als die Stadtbäume: am Stadtrand stehen alte, ausgewachsene Bäume
        .map(([x, z, s, r, fir]) => [x, z, s * (fir ? 1.3 : 1.4), fir ? r * 0.21 : 0.22 + r * 0.77]);
      if (list.length) meshes.push(...paintedForest(group, list, q, "mid", false, ptMats, "trees"));
    }
  }
  inst(T.crown, leaf, decid, (r, cc) => cc.setRGB(0.2 + r * 0.08, 0.34 + r * 0.1, 0.12 + r * 0.05));
  inst(T.firC, leaf, firs, (r, cc) => cc.setRGB(0.1 + r * 0.04, 0.2 + r * 0.06, 0.12 + r * 0.04));
  // Hügel am Horizont
  const hills = buildHills(group, q);
  meshes.push(hills);
  // nachts: Wände, Dächer, Bäume und Hügel abdunkeln (Fenster leuchten über die Leuchtkarte weiter)
  const dimMats = [wallMat, roofMat, plainMat, leaf, bark, hills.material, ...(ptMats ? Object.values(ptMats) : [])];
  const base = dimMats.map((m) => m.color.clone());
  let last = -1;
  const dim = (night) => {
    const k = Math.round(night * 50) / 50;
    if (k === last) return;
    last = k;
    dimMats.forEach((m, i) => m.color.copy(base[i]).multiplyScalar(1 - k * (m === hills.material ? 0.78 : 0.6)));
  };
  return { meshes, plan, dim };
}

// Ring aus sanften Hügeln: unten Wiesen und Felder, oben Wald. Der Dunst darf sie nicht ganz
// verschlucken (eigene, schwächere Nebeldichte), sonst stünde wieder eine flache Wand am Rand.
function buildHills(group, q) {
  const segA = q.name === "niedrig" ? 96 : 180, segR = 10;
  const pos = [], col = [], idx = [];
  const R = rng(99);
  const ph = Array.from({ length: 6 }, () => R() * Math.PI * 2);
  const heightAt = (a, t) => {
    const n = 0.55 + 0.25 * Math.sin(a * 3 + ph[0]) + 0.15 * Math.sin(a * 7 + ph[1]) + 0.1 * Math.sin(a * 13 + ph[2]) + 0.06 * Math.sin(a * 29 + ph[3]);
    const prof = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) ** 1.6 * (1 - 0.35 * Math.max(0, t - 0.8) / 0.2);
    return Math.max(0, n) * prof * (34 + 46 * (0.5 + 0.5 * Math.sin(a * 2 + ph[4])));
  };
  const cLow = new Color("#6f7f45"), cMid = new Color("#4f6234"), cFor = new Color("#2f4426"), tmp = new Color();
  for (let i = 0; i <= segA; i++) {
    const a = (i / segA) * Math.PI * 2;
    for (let j = 0; j <= segR; j++) {
      const t = j / segR;
      const r = HILLS_IN + (HILLS_OUT - HILLS_IN) * t;
      const h = heightAt(a, t) - 0.4;
      pos.push(Math.cos(a) * r, h, Math.sin(a) * r);
      const f = Math.min(1, Math.max(0, (h - 8) / 26)) * (0.75 + 0.25 * Math.sin(a * 17 + j));
      tmp.copy(cLow).lerp(cMid, Math.min(1, t * 2)).lerp(cFor, f);
      col.push(tmp.r, tmp.g, tmp.b);
    }
  }
  for (let i = 0; i < segA; i++)
    for (let j = 0; j < segR; j++) {
      const a = i * (segR + 1) + j, b = a + segR + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = surface("#ffffff", { vertexColors: true, roughness: 0.95 });
  const mesh = new Mesh(g, m);
  mesh.userData.outskirts = "hills";
  group.add(mesh);
  return mesh;
}
