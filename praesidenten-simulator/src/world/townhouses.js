// =====================================================================
//  3D-Stadt Kesselbach · Häuserzeilen
//  Geschlossene Bebauung an den Straßen wie in einer echten deutschen
//  Kleinstadt: Altbauten mit Putz oder Sandstein, Backstein- und
//  Klinkerhäuser, Nachkriegsbauten und Geschäftshäuser mit Läden im
//  Erdgeschoss. Die Fassaden tragen Fotos echter Wände (Poly Haven, CC0).
//  Alles wird je Material zu einem Teil zusammengefasst (wenige Draw-Calls);
//  die Fenster kommen in den stadtweiten, instanzierten Fenster-Satz.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, Float32BufferAttribute, Mesh, Color, CanvasTexture, SRGBColorSpace } from "three";
import * as L from "./layout.js";
import { surface, metal, weathered } from "./materials.js";
import { pbrSet, pbrRepeat } from "./pbr.js";
import { roofDeckMaterial } from "./architecture.js";
import { rng } from "./textures.js";
import { townDoorMaterial } from "./doors.js";

// Bauflucht: Hausfront direkt hinter dem Gehweg (Gehweg endet 6,4 m neben der Straßenmitte)
export const FRONT = 6.45;
const EDGE = 78; // äußerste Häuser bleiben innerhalb der Stadtgrenze
const MIN_W = 5.6, MIN_D = 6.5;
const hit = (a, b, pad = 0) => a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minZ < b.maxZ + pad && a.maxZ > b.minZ - pad;

// ---------------- Bauplan: wo Häuser stehen dürfen ----------------
// Flächen, die frei bleiben: Spielgebäude mit Abstand, Grundstück des Zuhauses, Plätze,
// Parkplatz, Bürgerpark mit See, Regierungsvorplatz, Stationen auf der Straße
function keepOut(paved) {
  const K = [];
  const rect = (x, z, w, d, pad = 0) => K.push({ minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad });
  for (const b of L.BUILDINGS) if (!b.spot) rect(b.x, b.z, b.w, b.d, 2.2);
  // Zuhause: Garten, Pool, Baustelle und Stellplatz wechseln je Wohnung
  K.push({ minX: -34, maxX: -2, minZ: 20.5, maxZ: 37.5 });
  for (const q of L.PLAZAS) rect(q.x, q.z, q.w, q.d, 1);
  for (const [x, z, w, d] of paved) rect(x, z, w, d, 1);
  const P = L.PARKING;
  rect(P.x, P.z, P.w, P.d, 3);
  K.push({ minX: -30, maxX: 30, minZ: 44, maxZ: 90 }); // Bürgerpark mit Kesselsee
  K.push({ minX: -21, maxX: 21, minZ: -51, maxZ: -39 }); // Vorplatz des Bundestags
  for (const s of L.STREET_SPOTS) rect(s.x, s.z, 3, 3);
  for (const s of L.BUS_STOPS) rect(s.x, s.z, 5, 2.6);
  return K;
}

// Straßenfronten: je Straßenseite eine Bauflucht; an Kreuzungen frei
function frontages() {
  const F = [];
  for (const zr of L.ROADS_Z)
    for (const back of [-1, 1]) {
      const line = zr + back * FRONT;
      const z0 = Math.min(line, line + back * 12), z1 = Math.max(line, line + back * 12);
      const cuts = L.ROADS_X.filter((r) => r.to > z0 && r.from < z1).map((r) => [r.x - FRONT, r.x + FRONT]);
      F.push({ axis: "x", line, back, from: -EDGE, to: EDGE, cuts });
    }
  for (const r of L.ROADS_X)
    for (const back of [-1, 1])
      F.push({ axis: "z", line: r.x + back * FRONT, back, from: Math.max(-EDGE, r.from), to: Math.min(EDGE, r.to), cuts: L.ROADS_Z.map((zr) => [zr - FRONT, zr + FRONT]) });
  // Marktplatz: Häuser rahmen den Platz an der Nord- und Westseite
  const M = L.PLAZAS[0];
  F.push({ axis: "x", line: M.z + M.d / 2 + 1.2, back: 1, from: M.x - M.w / 2 - 9, to: M.x + M.w / 2 + 4, cuts: [], markt: true });
  F.push({ axis: "z", line: M.x - M.w / 2 - 1.2, back: -1, from: M.z - M.d / 2 - 2, to: M.z + M.d / 2 + 1.2, cuts: [], markt: true });
  return F;
}
function intervals(f) {
  let parts = [[f.from, f.to]];
  for (const [c0, c1] of f.cuts) parts = parts.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [[a, c0], [c1, b]].filter(([x, y]) => y - x >= MIN_W)));
  return parts;
}
function rectOf(f, a0, a1, d) {
  const b0 = f.line, b1 = f.line + f.back * d;
  return f.axis === "x" ? { minX: a0, maxX: a1, minZ: Math.min(b0, b1), maxZ: Math.max(b0, b1) } : { minZ: a0, maxZ: a1, minX: Math.min(b0, b1), maxX: Math.max(b0, b1) };
}

// Hausarten: Geschosse, Höhen, Fenster, Dach
const TYPES = {
  altbau: { floors: [3, 4], fh: 3.3, gf: 3.7, win: [1.15, 1.95, "old"], step: 2.3, pitch: [42, 50] },
  backstein: { floors: [2, 3], fh: 3.0, gf: 3.2, win: [1.2, 1.5, "classic"], step: 2.4, pitch: [45, 52] },
  nachkrieg: { floors: [3, 4], fh: 2.9, gf: 3.0, win: [1.35, 1.35, "classic"], step: 2.2, pitch: [30, 37] },
  geschaeft: { floors: [4, 5], fh: 3.2, gf: 4.2, win: [1.9, 1.55, "classic"], step: 2.2, pitch: null },
};
const MIX = {
  mitte: [["altbau", 4], ["backstein", 2], ["nachkrieg", 2], ["geschaeft", 2]],
  rand: [["altbau", 2], ["backstein", 4], ["nachkrieg", 3]],
  amt: [["altbau", 3], ["geschaeft", 2]],
  markt: [["altbau", 5], ["backstein", 2]],
};
// gedeckte, echte Hausfarben (Putz) statt Pastell
const PLASTER = ["#efe7d6", "#e9dcbc", "#ddc9a3", "#e2c4a6", "#d7d9d2", "#c4c9bd", "#e5d3c3", "#cbbca6", "#f2efe9", "#d9c7a7", "#b9aa92", "#aeb8bb", "#e8d8a8", "#d3b8a0"];
const TINT = { fbrick: ["#ffffff", "#efe6e0", "#e2d6cf"], fklinker: ["#ffffff", "#ece4e0", "#dcd2cc"], fsand: ["#ffffff", "#efe6d6", "#e0d6c4"], fbeton: ["#ffffff", "#e8e8e4", "#d6d9d9"] };
const ROOF_RED = ["#a8503a", "#9a4c3c", "#8a5a48", "#7d4535", "#6a3e32"];
const ROOF_GREY = ["#56585c", "#4a4c52", "#5e6266", "#3f4246"];
const DOORS = ["#3b2a20", "#2f3a33", "#3a3f46", "#5a2e2a", "#e8e4da", "#4b3526", "#283548"];
const AWNING = ["#7a2a2a", "#2f5a3a", "#2a3d5c", "#c9b48a", "#5a5a5a", "#8a4a2a", "#3a4a3a"];
// Läden (frei erfundene Namen, keine Marken)
const SHOPS = [
  ["BÄCKEREI", "#f3e6c8", "#6b3e1f", 1], ["FRISEUR", "#1d1f24", "#f1f1f1", 0], ["BLUMEN", "#2f5a3a", "#f4efe2", 1], ["OPTIK", "#f4f4f2", "#1d3d6b", 0],
  ["CAFÉ", "#3b2a20", "#f0d9a8", 1], ["BUCHHANDLUNG", "#26344d", "#efe6cf", 1], ["SCHUHE", "#f2f0ea", "#222222", 0], ["ELEKTRO", "#c8312b", "#ffffff", 0],
  ["DÖNER · PIZZA", "#e2b53a", "#3a1d10", 0], ["EISCAFÉ", "#e9f2f4", "#b0304a", 1], ["METZGEREI", "#7a1f1f", "#f4eadb", 1], ["REISEBÜRO", "#1f6fa8", "#ffffff", 0],
  ["FAHRRÄDER", "#2b2b2b", "#e8c02c", 0], ["SPÄTKAUF", "#2a2f3a", "#7fe0a0", 0], ["PIZZERIA", "#2f5a2f", "#f4e9d0", 1], ["HANDY-REPARATUR", "#f2f2f2", "#1c5fa8", 0],
  ["BIOLADEN", "#5d7a3a", "#f6f1e0", 0], ["MODE", "#111111", "#e8e2d4", 1], ["SPIELWAREN", "#f0c419", "#1d3d8a", 0], ["SCHREIBWAREN", "#e9e3d3", "#3a2c1c", 1],
  ["WEINHANDEL", "#4a1f2a", "#e8d3a0", 1], ["ASIA-IMBISS", "#a8231f", "#f3d36b", 0], ["NAGELSTUDIO", "#f3e3e8", "#8a3a5a", 0], ["SCHLÜSSELDIENST", "#f3d23a", "#1b1b1b", 0],
  ["VERSICHERUNG", "#f4f4f4", "#2a4a7a", 0], ["IMMOBILIEN", "#24303a", "#d8c08a", 1], ["DROGERIE", "#ffffff", "#c2304a", 0], ["TEESTUBE", "#3c4a2e", "#efe3c2", 1],
  ["PHYSIOTHERAPIE", "#f4f6f6", "#2b7a78", 0], ["STEUERBERATUNG", "#ecebe6", "#30343a", 1], ["WÄSCHEREI", "#d9eef6", "#1f4f7a", 0], ["GOLDSCHMIED", "#1e1e1e", "#d4b46a", 1],
];

// Ladenart je Schild (Bild hinter dem Schaufenster): 0 Theke, 1 Regale, 2 Mode, 3 Büro
const SHOP_KIND = [0, 2, 1, 2, 0, 1, 2, 1, 0, 0, 0, 3, 1, 1, 0, 3, 1, 2, 1, 1, 1, 0, 2, 3, 3, 3, 1, 0, 3, 3, 3, 2];

const pick = (R, list) => list[Math.floor(R() * list.length)];
function weighted(R, list) {
  let t = R() * list.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of list) if ((t -= w) <= 0) return k;
  return list[0][0];
}
function zoneOf(h, f) {
  const cx = (h.minX + h.maxX) / 2, cz = (h.minZ + h.maxZ) / 2;
  if (f.markt || (cx < -40 && cz > 44)) return "markt";
  if (cz < -40) return "amt";
  if (Math.abs(cx) < 44 && cz > -40 && cz < 44) return "mitte";
  return "rand";
}

// Grundstücke entlang aller Straßenfronten verteilen und jedem Haus Art, Farbe und Höhe geben
// colliders: vorhandene Hindernisse der Stadt; paved: Platzbeläge [x, z, w, d]
export function planHouses(colliders, paved, seed = 1871) {
  const R = rng(seed);
  const K = keepOut(paved);
  const houses = [];
  const free = (r) =>
    r.minX >= -EDGE && r.maxX <= EDGE && r.minZ >= -EDGE && r.maxZ <= EDGE && !K.some((k) => hit(r, k)) && !colliders.some((c) => hit(r, c, 0.4)) && !houses.some((o) => hit(r, o, -0.02));
  for (const f of frontages())
    for (const [lo, hi] of intervals(f)) {
      let a = lo;
      while (hi - a >= MIN_W) {
        if (!free(rectOf(f, a, a + MIN_W, MIN_D))) {
          a += 0.5;
          continue;
        }
        let w = 6.5 + R() * 3.8;
        if (hi - a - w < MIN_W) w = hi - a <= 11 ? hi - a : (hi - a) / 2;
        const want = 9 + R() * 2.5;
        let got = null;
        for (let ww = w; ww >= MIN_W - 1e-6 && !got; ww -= 0.5)
          for (let d = want; d >= MIN_D - 1e-6 && !got; d -= 0.5) {
            const r = rectOf(f, a, a + ww, d);
            if (free(r)) got = { ...r, f, a0: a, a1: a + ww, w: ww, d };
          }
        if (!got) {
          a += 0.5;
          continue;
        }
        houses.push(got);
        a = got.a1;
      }
    }
  // Art, Höhe, Farben
  let prevType = null;
  houses.forEach((h, i) => {
    const zone = zoneOf(h, h.f);
    let type = weighted(R, MIX[zone]);
    if (type === prevType && R() < 0.6) type = weighted(R, MIX[zone]);
    prevType = type;
    const T = TYPES[type];
    const floors = zone === "rand" && type === "altbau" ? 2 + Math.floor(R() * 2) : T.floors[0] + Math.floor(R() * (T.floors[1] - T.floors[0] + 1));
    const shop = type === "geschaeft" ? zone !== "amt" : zone === "mitte" || zone === "markt" ? R() < 0.55 : zone === "rand" ? R() < 0.15 : false;
    const gf = shop ? Math.max(T.gf, 3.9) : T.gf;
    const gable = !!T.pitch;
    const H = gf + (floors - 1) * T.fh + (gable ? 0.45 : 0.2);
    let wallKind, wallHex;
    if (type === "altbau") wallKind = R() < (zone === "amt" ? 0.6 : 0.25) ? "fsand" : "plaster";
    else if (type === "backstein") wallKind = R() < 0.55 ? "fbrick" : "fklinker";
    else if (type === "nachkrieg") wallKind = "plaster";
    else wallKind = R() < 0.5 ? "fbeton" : "plaster";
    wallHex = wallKind === "plaster" ? pick(R, PLASTER) : pick(R, TINT[wallKind]);
    const pitch = gable ? (T.pitch[0] + R() * (T.pitch[1] - T.pitch[0])) * (Math.PI / 180) : 0;
    Object.assign(h, {
      i, zone, type, floors, gf, fh: T.fh, H, gable, pitch, shop,
      wallKind, wallHex,
      roofHex: type === "backstein" || R() < 0.55 ? pick(R, ROOF_RED) : pick(R, ROOF_GREY),
      doorHex: pick(R, DOORS),
      sign: shop ? Math.floor(R() * SHOPS.length) : -1,
      awning: shop && R() < 0.6 ? pick(R, AWNING) : null,
      doorLeft: R() < 0.5,
      balcony: (type === "altbau" && R() < 0.3) || (type === "nachkrieg" && R() < 0.5),
      dormers: gable && type !== "altbau" && R() < 0.55,
      chimney: gable && R() < 0.8,
      seed: Math.floor(R() * 1e9),
    });
    h.top = gable ? H + Math.tan(pitch) * (h.d / 2) : H + 0.75;
  });
  // freie Seitenwände (Ecke, Lücke): bekommen Fenster und einen Dachüberstand
  for (const h of houses) {
    const F = frameOf(h);
    const strip = (a0, a1) => F.rect(a0, a1, 0.6, h.d - 0.6);
    h.openL = !houses.some((o) => o !== h && hit(strip(-0.3, 0), o, -0.02));
    h.openR = !houses.some((o) => o !== h && hit(strip(h.w, h.w + 0.3), o, -0.02));
  }
  return houses;
}

// Lokales Hauskoordinatensystem: a entlang der Straße (0 … w), y nach oben,
// b von der Front (0) nach hinten (d). Rechtshändig wie die Welt.
function frameOf(h) {
  const f = h.f;
  const B = f.axis === "x" ? [0, f.back] : [f.back, 0]; // [x, z]
  const T = [B[1], -B[0]];
  const O = f.axis === "x" ? [T[0] > 0 ? h.a0 : h.a1, f.line] : [f.line, T[1] > 0 ? h.a0 : h.a1];
  const W = (a, y, b) => [O[0] + a * T[0] + b * B[0], y, O[1] + a * T[1] + b * B[1]];
  return {
    T, B, W,
    // Weltrichtung zu lokaler Richtung (a, b)
    dir: (da, db) => [da * T[0] + db * B[0], da * T[1] + db * B[1]],
    rect(a0, a1, b0, b1) {
      const p = W(a0, 0, b0), q = W(a1, 0, b1);
      return { minX: Math.min(p[0], q[0]), maxX: Math.max(p[0], q[0]), minZ: Math.min(p[2], q[2]), maxZ: Math.max(p[2], q[2]) };
    },
  };
}

// ---------------- Geometrie-Sammler (ein Teil je Material) ----------------
class Buf {
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
  }
  // Vieleck (gegen den Uhrzeigersinn von außen), uv: Liste oder null = Wand-UV in Metern
  poly(pts, col, uv = null) {
    const [p0, p1, p2] = pts;
    const ax = p1[0] - p0[0], ay = p1[1] - p0[1], az = p1[2] - p0[2];
    const bx = p2[0] - p0[0], by = p2[1] - p0[1], bz = p2[2] - p0[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const uvs = uv || pts.map((p) => wallUV(p, nx, ny, nz));
    for (let i = 1; i < pts.length - 1; i++)
      for (const k of [0, i, i + 1]) {
        this.p.push(...pts[k]);
        this.n.push(nx, ny, nz);
        this.u.push(...uvs[k]);
        this.c.push(col.r, col.g, col.b);
      }
  }
  // Quader in Weltkoordinaten; skip: Seiten, die wegfallen (Bits: 1 +x, 2 -x, 4 +y, 8 -y, 16 +z, 32 -z)
  box(x0, x1, y0, y1, z0, z1, col, skip = 8) {
    if (!(skip & 16)) this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], col);
    if (!(skip & 32)) this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], col);
    if (!(skip & 1)) this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], col);
    if (!(skip & 2)) this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], col);
    if (!(skip & 4)) this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], col);
    if (!(skip & 8)) this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], col);
  }
  get empty() {
    return !this.p.length;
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
}
// Wand-UV in Metern: u läuft von außen gesehen nach rechts, v nach oben
function wallUV(p, nx, ny, nz) {
  if (Math.abs(ny) > 0.7) return [p[0], p[2]];
  if (Math.abs(nz) >= Math.abs(nx)) return [nz > 0 ? p[0] : -p[0], p[1]];
  return [nx > 0 ? -p[2] : p[2], p[1]];
}

// Ladenschilder: eine gemeinsame Bildtafel (2 × 16 Felder), nachts beleuchtet
let ATLAS = null;
function signAtlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const x = c.getContext("2d");
  SHOPS.forEach(([text, bg, fg, serif], i) => {
    const cx = (i % 2) * 512, cy = (i >> 1) * 64;
    x.fillStyle = bg;
    x.fillRect(cx, cy, 512, 64);
    x.strokeStyle = fg;
    x.globalAlpha = 0.35;
    x.lineWidth = 2;
    x.strokeRect(cx + 6, cy + 6, 500, 52);
    x.globalAlpha = 1;
    x.fillStyle = fg;
    x.font = serif ? 'italic 600 38px Georgia, "Times New Roman", serif' : '600 42px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
    x.textAlign = "center";
    x.textBaseline = "middle";
    const tw = x.measureText(text).width, k = Math.min(1, 470 / tw);
    x.save();
    x.translate(cx + 256, cy + 34);
    x.scale(k, 1);
    x.fillText(text, 0, 0);
    x.restore();
  });
  ATLAS = new CanvasTexture(c);
  ATLAS.colorSpace = SRGBColorSpace;
  ATLAS.anisotropy = 4;
  return ATLAS;
}
function signUV(i) {
  const u0 = (i % 2) * 0.5, row = i >> 1;
  const v1 = 1 - row / 16, v0 = 1 - (row + 1) / 16;
  return [[u0 + 0.004, v0 + 0.003], [u0 + 0.496, v0 + 0.003], [u0 + 0.496, v1 - 0.003], [u0 + 0.004, v1 - 0.003]];
}

// ---------------- Bauen ----------------
// city: die Stadt (Gruppe, Fenster-Satz, Kollisionen, Nachtmaterialien)
export function buildTownhouses(city) {
  const q = city.q;
  const houses = planHouses(city.colliders, city.pavedRects || []);
  const bufs = {};
  const buf = (k) => (bufs[k] ||= new Buf());
  const col = (hex, k = 1) => new Color(hex).multiplyScalar(k);
  for (const h of houses) buildHouse(h, buf, col, city.windows, q);
  // Materialien: Fotos echter Wände, Hausfarbe über Vertexfarben
  const size = q.tex >= 512 ? 512 : q.tex >= 256 ? 256 : 128;
  const low = q.name === "niedrig";
  const texMat = (kind, ru, rv = ru) => {
    const s = pbrRepeat(pbrSet(kind, size), ru, rv);
    return low ? surface("#ffffff", { map: s.map, vertexColors: true }) : surface("#ffffff", { map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, vertexColors: true });
  };
  const MATS = {
    plaster: () => weathered(texMat("plaster", 1 / 4)),
    fbrick: () => weathered(texMat("fbrick", 1), { grime: 0.18, mottle: 0.06 }),
    fklinker: () => weathered(texMat("fklinker", 1), { grime: 0.18, mottle: 0.06 }),
    fsand: () => weathered(texMat("fsand", 1)),
    fbeton: () => weathered(texMat("fbeton", 1), { streak: 0.09 }),
    stone: () => weathered(texMat("stone", 1 / 2.6), { grime: 0.2 }),
    roof: () => texMat("roof", 1 / 1.6, 1 / 1.2),
    plain: () => surface("#ffffff", { vertexColors: true, roughness: 0.78 }),
    door: () => townDoorMaterial(q),
    deck: () => roofDeckMaterial(q, "bitumen", [0, 0], { vertexColors: true, color: "#ffffff" }),
    deckKies: () => roofDeckMaterial(q, "kies", [0, 0], { vertexColors: true, color: "#ffffff" }),
    metal: () => metal("#ffffff", { vertexColors: true, roughness: 0.42, metalness: 0.7 }),
    sign: () => {
      const t = signAtlas();
      const m = surface("#ffffff", { map: t, emissive: "#ffffff", emissiveMap: t, emissiveIntensity: 0, roughness: 0.5, vertexColors: true });
      city.nightMats.push(m);
      return m;
    },
  };
  const meshes = [];
  for (const [k, b] of Object.entries(bufs)) {
    if (b.empty) continue;
    const m = new Mesh(b.geometry(), MATS[k]());
    m.castShadow = q.shadows && k !== "sign";
    m.receiveShadow = q.shadows;
    m.userData.townhouses = k;
    city.group.add(m);
    meshes.push(m);
  }
  for (const h of houses) city.colliders.push({ id: "haus", h: h.top, minX: h.minX, maxX: h.maxX, minZ: h.minZ, maxZ: h.maxZ });
  return { houses, meshes };
}

function buildHouse(h, buf, col, windows, q) {
  const F = frameOf(h);
  const R = rng(h.seed);
  const { w, d, H, gf, fh, floors } = h;
  const T = TYPES[h.type];
  // lokaler Quader → Weltquader; skip in lokalen Seiten: front, back, left, right, top, bottom
  const bit = (dx, dz) => (dx > 0.5 ? 1 : dx < -0.5 ? 2 : dz > 0.5 ? 16 : 32);
  const sideBits = { front: bit(...F.dir(0, -1)), back: bit(...F.dir(0, 1)), left: bit(...F.dir(-1, 0)), right: bit(...F.dir(1, 0)), top: 4, bottom: 8 };
  const lbox = (k, a0, a1, y0, y1, b0, b1, c, skip = ["bottom"]) => {
    const r = F.rect(a0, a1, b0, b1);
    buf(k).box(r.minX, r.maxX, y0, y1, r.minZ, r.maxZ, c, skip.reduce((s, n) => s | sideBits[n], 0));
  };
  const lpoly = (k, pts, c, uv = null) => buf(k).poly(pts.map(([a, y, b]) => F.W(a, y, b)), c, uv);
  const jit = 0.95 + R() * 0.08;
  const wallC = col(h.wallHex, jit);
  const wk = h.wallKind;
  const brickHouse = wk === "fbrick" || wk === "fklinker";
  const trimC = wk === "plaster" ? col(h.wallHex, 0.86) : col("#d8d0c2");
  const trimK = wk === "plaster" ? "plaster" : "stone";
  const stoneC = col("#9d968a");

  // Baukörper: Erdgeschoss (bei Läden mit Natursteinverkleidung) und Obergeschosse
  if (h.shop) lbox("stone", 0, w, 0, gf, 0, d, col(R() < 0.5 ? "#8f8a82" : "#d6cfc0"), ["bottom", "top"]);
  else lbox(wk, 0, w, 0, gf, 0, d, wallC, ["bottom", "top"]);
  lbox(wk, 0, w, gf, H, 0, d, wallC, ["bottom", ...(h.gable ? ["top"] : [])]);

  // Fensterachsen der Straßenseite
  const cols = Math.max(1, Math.floor((w - 0.8) / T.step));
  const xs = Array.from({ length: cols }, (_, i) => (w * (i + 0.5)) / cols);
  const doorI = h.doorLeft ? 0 : cols - 1;
  const [ww, wh, style] = T.win;
  const win = (a, y, b, nA, nB, wWidth, wHeight, opts = {}) => {
    const p = F.W(a, y, b);
    const [nx, nz] = F.dir(nA, nB);
    windows.window(p[0], y, p[2], Math.atan2(nx, nz), wWidth, wHeight, { style, lit: 0.4, group: h.seed, ...opts });
  };
  const upperY = (f) => gf + (f - 1) * fh + fh * 0.52;
  const groundY = Math.min(gf - 0.45 - wh / 2, 1.05 + wh / 2);

  // Sockel (Naturstein), an der Haustür ausgespart
  const doorA = xs[doorI];
  if (!h.shop) {
    const pl = 0.62;
    if (doorA - 0.75 > 0) lbox("stone", 0, doorA - 0.75, 0, pl, -0.05, 0, stoneC, ["bottom", "back"]);
    if (doorA + 0.75 < w) lbox("stone", doorA + 0.75, w, 0, pl, -0.05, 0, stoneC, ["bottom", "back"]);
    lbox("stone", 0, w, 0, pl, d, d + 0.05, stoneC, ["bottom", "front"]);
  }
  // Haustür mit Steinrahmen und Stufe
  const door = (a) => {
    lbox(trimK, a - 0.72, a - 0.56, 0, 2.62, -0.1, 0, trimC, ["bottom", "back"]);
    lbox(trimK, a + 0.56, a + 0.72, 0, 2.62, -0.1, 0, trimC, ["bottom", "back"]);
    lbox(trimK, a - 0.72, a + 0.72, 2.46, 2.72, -0.12, 0, trimC, ["bottom", "back"]);
    // Türblatt: Kanten einfarbig, Vorderseite mit sechs Füllungen (Holzbild in der Türfarbe)
    lbox("plain", a - 0.56, a + 0.56, 0.16, 2.46, -0.04, 0, col(h.doorHex), ["bottom", "back", "front"]);
    lpoly("door", [[a + 0.56, 0.16, -0.04], [a - 0.56, 0.16, -0.04], [a - 0.56, 2.46, -0.04], [a + 0.56, 2.46, -0.04]], col(h.doorHex), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    // Oberlicht und Türgriff
    lbox("metal", a + 0.32, a + 0.38, 1.0, 1.3, -0.08, -0.04, col("#c9ccd1"), ["bottom", "back"]);
    lbox("stone", a - 0.8, a + 0.8, 0, 0.16, -0.45, 0, stoneC, ["bottom", "back"]);
  };

  if (h.shop) {
    // Laden: Glastür, große Schaufenster, Schild, oft eine Markise; Hauseingang daneben
    const houseDoor = cols >= 3 ? xs[h.doorLeft ? cols - 1 : 0] : null;
    if (houseDoor != null) door(houseDoor);
    const shop = SHOP_KIND[h.sign] ?? 1;
    win(doorA, 1.28, 0, 0, -1, 1.2, 2.4, { lit: 0.95, shop });
    const busy = [[doorA - 0.75, doorA + 0.75], ...(houseDoor != null ? [[houseDoor - 0.8, houseDoor + 0.8]] : [])].sort((p, s) => p[0] - s[0]);
    let cur = 0.35, best = [0.4, w - 0.4];
    for (const [b0, b1] of [...busy, [w - 0.35, w]]) {
      if (b0 - cur >= 1.3) {
        const span = b0 - cur - 0.15;
        const n = Math.max(1, Math.round(span / 3.2));
        for (let i = 0; i < n; i++) win(cur + 0.075 + (span * (i + 0.5)) / n, 1.72, 0, 0, -1, span / n - 0.12, 2.35, { lit: 0.95, shop });
        if (span > best[1] - best[0] || best[1] - best[0] > w - 1) best = [cur + 0.075, cur + 0.075 + span];
      }
      cur = Math.max(cur, b1);
    }
    // Ladenschild über den Schaufenstern (Tafel mit Leuchtschrift)
    const sw = Math.max(1.6, Math.min(best[1] - best[0], 4.6)), sa = (best[0] + best[1]) / 2;
    const sy0 = gf - 0.78, sy1 = gf - 0.2, s0 = sa - sw / 2, s1 = sa + sw / 2;
    lbox("plain", s0, s1, sy0, sy1, -0.08, 0, col("#2b2d31"), ["bottom", "back"]);
    lpoly("sign", [[s1 - 0.04, sy0 + 0.04, -0.085], [s0 + 0.04, sy0 + 0.04, -0.085], [s0 + 0.04, sy1 - 0.04, -0.085], [s1 - 0.04, sy1 - 0.04, -0.085]], col("#ffffff"), signUV(h.sign));
    if (h.awning) {
      // Markise: schräges Tuch mit Volant
      const aw = Math.min(sw + 0.4, w - 0.4), aa = Math.min(Math.max(sa, aw / 2 + 0.2), w - aw / 2 - 0.2);
      const y0 = sy0 - 0.12, y1 = y0 - 0.55, out = 1.45;
      const c = col(h.awning);
      lpoly("plain", [[aa - aw / 2, y1, -out], [aa + aw / 2, y1, -out], [aa + aw / 2, y0, -0.05], [aa - aw / 2, y0, -0.05]], c);
      lpoly("plain", [[aa + aw / 2, y1, -out], [aa - aw / 2, y1, -out], [aa - aw / 2, y0, -0.05], [aa + aw / 2, y0, -0.05]], col(h.awning, 0.6));
      lbox("plain", aa - aw / 2, aa + aw / 2, y1 - 0.24, y1, -out - 0.02, -out, c, ["back"]);
    }
  } else {
    door(doorA);
    xs.forEach((a, i) => i !== doorI && win(a, groundY, 0, 0, -1, ww, wh));
  }
  // Obergeschosse vorn und hinten, Balkone bei manchen Häusern
  for (let f = 1; f < floors; f++)
    xs.forEach((a, i) => {
      win(a, upperY(f), 0, 0, -1, ww, wh, { balcony: h.balcony && i % 2 === 1 && T.step >= 2.2 });
      win(a, upperY(f), d, 0, 1, ww, wh, { balcony: h.type === "nachkrieg" && i % 2 === 0 });
    });
  xs.forEach((a) => win(a, groundY, d, 0, 1, ww, Math.min(wh, 1.5)));
  // freie Seitenwände (Eckhaus, Baulücke): Fenster auch seitlich
  const sideCols = Math.max(1, Math.floor((d - 1.4) / 2.6));
  for (const [open, aSide, nA] of [[h.openL, 0, -1], [h.openR, w, 1]]) {
    if (!open) continue;
    for (let i = 0; i < sideCols; i++) {
      const b = (d * (i + 0.5)) / sideCols;
      for (let f = 0; f < floors; f++) if (f > 0 || !h.shop) win(aSide, f === 0 ? groundY : upperY(f), b, nA, 0, ww, wh);
    }
  }

  // Gesimse: Traufgesims vorn und hinten, beim Altbau Gurtgesims über dem Erdgeschoss
  lbox(trimK, 0, w, H - 0.34, H, -0.26, 0, trimC, ["back"]);
  lbox(trimK, 0, w, H - 0.34, H, d, d + 0.26, trimC, ["front"]);
  lbox(trimK, 0, w, H - 0.38, H - 0.34, -0.12, 0, trimC, ["back"]);
  if (h.type === "altbau" || (h.shop && !brickHouse)) lbox(trimK, 0, w, gf - 0.12, gf + 0.1, -0.08, 0, trimC, ["back"]);
  if (h.type === "altbau" && floors >= 3) lbox(trimK, 0, w, upperY(floors - 1) - wh / 2 - 0.28, upperY(floors - 1) - wh / 2 - 0.16, -0.06, 0, trimC, ["back"]);

  // Fallrohre an der Hauskante
  const pipeA = h.doorLeft ? w - 0.18 : 0.18;
  lbox("metal", pipeA - 0.05, pipeA + 0.05, 0, H - 0.1, -0.16, -0.06, col("#8c8f93"), ["back", "bottom"]);
  lbox("metal", pipeA - 0.05, pipeA + 0.05, 0, H - 0.1, d + 0.06, d + 0.16, col("#8c8f93"), ["front", "bottom"]);

  if (!h.gable) {
    // Flachdach: Dachhaut, Attika mit Blechabdeckung, Technik
    // seit 2.7: echte Dachhaut (Bitumenbahnen oder Kies, siehe roofDeckMaterial) und kleine Lüfter
    const low = q.name === "niedrig", kies = !low && R() < 0.3;
    lbox(low ? "plain" : kies ? "deckKies" : "deck", 0, w, H - 0.01, H + 0.04, 0, d, col(low ? "#4b4d50" : kies ? "#8f8b83" : "#55575a"), ["bottom"]);
    if (!low) {
      const nv = 2 + Math.floor(R() * 3);
      for (let i = 0; i < nv; i++) {
        const a = 0.8 + R() * (w - 1.6), b = 0.8 + R() * (d - 1.6), vh = 0.35 + R() * 0.4;
        lbox("metal", a - 0.09, a + 0.09, H + 0.04, H + 0.04 + vh, b - 0.09, b + 0.09, col("#9a9fa5"));
        lbox("metal", a - 0.15, a + 0.15, H + 0.04 + vh, H + 0.08 + vh, b - 0.15, b + 0.15, col("#8a8f95"));
      }
      if (R() < 0.6) {
        const a = 1 + R() * (w - 2.4), b = 1 + R() * (d - 2.4);
        lbox("metal", a, a + 0.9, H + 0.04, H + 0.36, b, b + 0.9, col("#b0b4b8"));
      }
    }
    const pa = 0.62, t = 0.24;
    lbox(wk, 0, w, H, H + pa, 0, t, wallC, ["bottom"]);
    lbox(wk, 0, w, H, H + pa, d - t, d, wallC, ["bottom"]);
    lbox(wk, 0, t, H, H + pa, t, d - t, wallC, ["bottom"]);
    lbox(wk, w - t, w, H, H + pa, t, d - t, wallC, ["bottom"]);
    lbox("metal", -0.02, w + 0.02, H + pa, H + pa + 0.06, -0.06, t + 0.03, col("#a3a6aa"), ["bottom"]);
    lbox("metal", -0.02, w + 0.02, H + pa, H + pa + 0.06, d - t - 0.03, d + 0.06, col("#a3a6aa"), ["bottom"]);
    if (R() < 0.7) {
      const a = 1.2 + R() * (w - 3.4), b = 1.5 + R() * (d - 4);
      lbox("metal", a, a + 1.2 + R() * 0.8, H, H + 0.9 + R() * 0.5, b, b + 1.1, col("#8a8f96"));
    }
    return;
  }

  // Satteldach (First parallel zur Straße) mit Dachziegeln, Unterseite, Traufbrett, Rinne
  const k = Math.tan(h.pitch), rh = k * (d / 2), ov = 0.42, th = 0.16;
  const ogL = h.openL ? 0.28 : 0, ogR = h.openR ? 0.28 : 0;
  const A0 = -ogL, A1 = w + ogR, eaveY = H - ov * k, ridge = H + rh;
  const slope = Math.hypot(d / 2 + ov, rh + ov * k);
  const along = (a) => {
    const p = F.W(a, 0, 0);
    return h.f.axis === "x" ? p[0] : p[2];
  };
  const uA0 = along(A0), uA1 = along(A1);
  const roofC = col(h.roofHex, 0.95 + R() * 0.1);
  // vorn
  lpoly("roof", [[A0, eaveY, -ov], [A1, eaveY, -ov], [A1, ridge, d / 2], [A0, ridge, d / 2]], roofC, [[uA0, slope], [uA1, slope], [uA1, 0], [uA0, 0]]);
  // hinten
  lpoly("roof", [[A0, eaveY, d + ov], [A1, eaveY, d + ov], [A1, ridge, d / 2], [A0, ridge, d / 2]], roofC, [[uA0, slope], [uA1, slope], [uA1, 0], [uA0, 0]]);
  // Unterseite (Dachüberstand von unten) und Traufbretter
  const soffit = col(R() < 0.5 ? "#e9e4da" : "#5a4636");
  lpoly("plain", [[A1, eaveY - th, -ov], [A0, eaveY - th, -ov], [A0, ridge - th, d / 2], [A1, ridge - th, d / 2]], soffit);
  lpoly("plain", [[A1, eaveY - th, d + ov], [A0, eaveY - th, d + ov], [A0, ridge - th, d / 2], [A1, ridge - th, d / 2]], soffit);
  lpoly("plain", [[A1, eaveY - th, -ov], [A0, eaveY - th, -ov], [A0, eaveY, -ov], [A1, eaveY, -ov]], col("#3a3b3d"));
  lpoly("plain", [[A0, eaveY - th, d + ov], [A1, eaveY - th, d + ov], [A1, eaveY, d + ov], [A0, eaveY, d + ov]], col("#3a3b3d"));
  // Ortgang (Seitenkante des Daches) an freien Giebeln
  const edge = col(h.roofHex, 0.55);
  if (h.openL) {
    lpoly("plain", [[A0, eaveY - th, -ov], [A0, ridge - th, d / 2], [A0, ridge, d / 2], [A0, eaveY, -ov]], edge);
    lpoly("plain", [[A0, ridge - th, d / 2], [A0, eaveY - th, d + ov], [A0, eaveY, d + ov], [A0, ridge, d / 2]], edge);
  }
  if (h.openR) {
    lpoly("plain", [[A1, eaveY, -ov], [A1, ridge, d / 2], [A1, ridge - th, d / 2], [A1, eaveY - th, -ov]], edge);
    lpoly("plain", [[A1, ridge, d / 2], [A1, eaveY, d + ov], [A1, eaveY - th, d + ov], [A1, ridge - th, d / 2]], edge);
  }
  // Giebeldreiecke (Wandmaterial)
  lpoly(wk, [[0, H, 0], [0, H, d], [0, ridge - 0.06, d / 2]], wallC);
  lpoly(wk, [[w, H, d], [w, H, 0], [w, ridge - 0.06, d / 2]], wallC);
  // Giebelfenster an freien Giebeln
  for (const [open, aSide, nA] of [[h.openL, 0, -1], [h.openR, w, 1]]) if (open && rh > 2.6) win(aSide, H + rh * 0.38, d / 2, nA, 0, 0.8, 0.95, { lit: 0.3 });
  // Dachrinnen
  const gut = col("#9a9da0");
  lbox("metal", A0, A1, eaveY - 0.2, eaveY - 0.06, -ov - 0.16, -ov, gut, ["bottom"]);
  lbox("metal", A0, A1, eaveY - 0.2, eaveY - 0.06, d + ov, d + ov + 0.16, gut, ["bottom"]);
  // Fallrohr bis zur Rinne verlängern
  lbox("metal", pipeA - 0.05, pipeA + 0.05, H - 0.12, eaveY - 0.1, -ov - 0.1, -ov + 0.0, gut, ["bottom"]);

  const roofY = (b) => ridge - Math.abs(b - d / 2) * k;
  // Gauben (Schleppgauben) auf der Straßenseite
  if (h.dormers && rh > 2.8 && w > 6) {
    const n = w > 8.5 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = (w * (i + 0.5)) / n, b0 = 1.0, y0 = roofY(b0) - 0.15, yT = Math.min(ridge - 0.7, y0 + 1.55);
      const b1 = d / 2 - (ridge - yT) / k + 0.05;
      if (b1 <= b0 + 0.4) continue;
      lbox(wk, a - 0.85, a + 0.85, y0, yT, b0, b1, wallC, ["bottom", "back", "top"]);
      lbox("plain", a - 0.98, a + 0.98, yT, yT + 0.12, b0 - 0.14, b1 + 0.2, col("#4a4c50"), ["bottom"]);
      win(a, (y0 + yT) / 2 + 0.05, b0, 0, -1, 1.0, Math.min(1.05, yT - y0 - 0.35), { lit: 0.35 });
    }
  } else if (rh > 2.4 && h.type !== "nachkrieg") {
    // Dachflächenfenster
    const n = w > 8 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = (w * (i + 0.5)) / n, s0 = 1.4, s1 = 2.5; // Abstand vom First (entlang der Dachfläche)
      const bAt = (s) => d / 2 - (s * (d / 2 + ov)) / slope, lift = 0.035;
      const p = (aa, s) => [aa, roofY(bAt(s)) + lift, bAt(s)];
      lpoly("plain", [p(a - 0.45, s1 + 0.06), p(a + 0.45, s1 + 0.06), p(a + 0.45, s0 - 0.06), p(a - 0.45, s0 - 0.06)], col("#3d4045"));
      const g = (aa, s) => [aa, roofY(bAt(s)) + lift + 0.012, bAt(s)];
      lpoly("plain", [g(a - 0.37, s1 - 0.02), g(a + 0.37, s1 - 0.02), g(a + 0.37, s0 + 0.02), g(a - 0.37, s0 + 0.02)], col("#26303a"));
    }
  }
  // Schornstein aus Klinker
  if (h.chimney) {
    const a = 0.9 + R() * (w - 1.8), b = d / 2 + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.8);
    const y0 = roofY(b) - 0.6, y1 = ridge + 0.7 + R() * 0.4;
    lbox("fklinker", a - 0.3, a + 0.3, y0, y1, b - 0.36, b + 0.36, col(brickHouse ? "#e6dcd6" : "#ffffff"), ["bottom"]);
    lbox("plain", a - 0.36, a + 0.36, y1, y1 + 0.08, b - 0.42, b + 0.42, col("#55575a"), ["bottom"]);
  }
}
