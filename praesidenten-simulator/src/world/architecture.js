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
import { Group, Mesh, InstancedMesh, Object3D, BoxGeometry, PlaneGeometry, CylinderGeometry, LatheGeometry, Vector2, Shape, ExtrudeGeometry, MeshBasicMaterial, Color, CanvasTexture, SRGBColorSpace, DoubleSide, Float32BufferAttribute, BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, glass, paint, materialTier, weathered } from "./materials.js";
import { carParts } from "./carmodel.js";
import { pbrSet, pbrRepeat } from "./pbr.js";
import { rng } from "./textures.js";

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
// Einheitsfenster (1 × 1, Blick nach +z, Wandfläche bei z = 0)
const UNIT = {
  // Faschen/Laibung 20 cm tief: die Scheibe liegt sichtbar in der Wand statt wie ein Aufkleber
  // darauf. Die Innenseiten sind über Vertexfarben abgedunkelt (dort kommt kaum Himmelslicht hin –
  // oben am Sturz am wenigsten), so wirkt das Fenster auch auf der Schattenseite eingetieft.
  frame: () => revealShade(merge([box(1.1, 0.09, 0.2, 0, 0.5, 0.1), box(1.1, 0.09, 0.2, 0, -0.5, 0.1), box(0.09, 1.0, 0.2, -0.5, 0, 0.1), box(0.09, 1.0, 0.2, 0.5, 0, 0.1)])),
  mullion: () => merge([box(0.035, 0.94, 0.04, 0, 0, 0.045), box(0.94, 0.035, 0.04, 0, 0.18, 0.045)]),
  sill: () => box(1.22, 0.06, 0.28, 0, -0.56, 0.14),
  glass: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.03),
  back: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.006),
  lit: () => new PlaneGeometry(0.94, 0.94).translate(0, 0, 0.012),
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

// Raum hinter einem beleuchteten Fenster (Vorhang, Lampe, Möbel-Silhouette)
let ROOMTEX = null;
function roomTexture() {
  if (ROOMTEX) return ROOMTEX;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const x = c.getContext("2d");
  const R = rng(9);
  for (let i = 0; i < 4; i++) {
    const x0 = i * 64;
    const g = x.createRadialGradient(x0 + 32, 14, 2, x0 + 32, 30, 44);
    const warm = [["#fff1cf", "#c98b46"], ["#ffe6b8", "#a8692e"], ["#eaf2ff", "#6f86a8"], ["#fff6e0", "#b07a3c"]][i];
    g.addColorStop(0, warm[0]);
    g.addColorStop(1, warm[1]);
    x.fillStyle = g;
    x.fillRect(x0, 0, 64, 64);
    x.fillStyle = "rgba(40,22,10,0.45)";
    if (i % 2) x.fillRect(x0 + 6, 38, 26, 26);
    else x.fillRect(x0 + 34, 30, 22, 34);
    x.fillStyle = `rgba(255,255,255,${0.15 + R() * 0.2})`;
    x.fillRect(x0 + 2, 0, 9, 64);
    x.fillRect(x0 + 53, 0, 9, 64);
  }
  ROOMTEX = new CanvasTexture(c);
  ROOMTEX.colorSpace = SRGBColorSpace;
  return ROOMTEX;
}

// Sammelt Fensterteile und baut daraus InstancedMeshes
export class WindowBatch {
  constructor(q) {
    this.q = q;
    this.items = {};
    this.o = new Object3D();
    this.R = rng(42);
  }
  push(kind, x, y, z, ry, sx, sy, sz = 1, tint = null) {
    (this.items[kind] ||= []).push({ x, y, z, ry, sx, sy, sz, tint });
  }
  // Fenster an Weltposition (Mitte der Öffnung), Blickrichtung ry
  window(x, y, z, ry, w, h, { lit = 0.4, style = "classic", balcony = false } = {}) {
    for (const k of ["frame", "glass", "back"]) this.push(k, x, y, z, ry, w, h);
    if (this.q.name !== "niedrig") this.push("mullion", x, y, z, ry, w, h);
    this.push("sill", x, y, z, ry, w, h);
    if (style === "old" && this.q.name !== "niedrig") this.push("key", x, y, z, ry, w, h);
    if (balcony && this.q.name !== "niedrig") this.push("balcony", x, y, z, ry, Math.max(1, w * 0.9), Math.max(1, h * 0.75));
    if (this.R() < lit) this.push("lit", x, y, z, ry, w, h, 1, (this.R() * 4) | 0);
  }
  build(parent, shadows) {
    const U = ugeo();
    // helle, spiegelnde Scheiben (zeigen den Himmel), dahinter dunkler Raum
    // etwas dunkler als früher: echte Scheiben wirken tagsüber dunkel und spiegeln nur den Himmel
    const G = glass("#8496a6", { opacity: 0.82, roughness: 0.04, metalness: 0.92, envMapIntensity: 1.25 });
    const mats = {
      frame: surface("#e9e6df", { roughness: 0.62, vertexColors: true }),
      mullion: surface("#e9e6df", { roughness: 0.5 }),
      sill: surface("#d7d2c8", { roughness: 0.7 }),
      key: surface("#d9cfbd", { roughness: 0.8 }),
      glass: G,
      back: surface("#262c34", { roughness: 0.9 }),
      lit: new MeshBasicMaterial({ map: roomTexture(), color: new Color(0, 0, 0) }),
      balcony: metal("#3a3f46", { roughness: 0.55, metalness: 0.6 }),
      mullV: metal("#59616b", { roughness: 0.4, metalness: 0.7 }),
      band: surface("#cfd4d8", { roughness: 0.6 }),
    };
    this.meshes = {};
    for (const [k, list] of Object.entries(this.items)) {
      if (!list.length) continue;
      let geom = U[k];
      if (k === "lit") {
        // vier verschiedene Räume aus einer Textur: UV-Versatz je Instanz über eigene Geometrien
        const groups = [0, 1, 2, 3].map((t) => list.filter((it) => (it.tint | 0) === t));
        groups.forEach((gl, t) => {
          if (!gl.length) return;
          const g = U.lit.clone();
          const uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + t) / 4);
          this.instanced("lit" + t, g, mats.lit, gl, parent, false, false);
        });
        continue;
      }
      this.instanced(k, geom, mats[k], list, parent, shadows && ["frame", "sill", "balcony", "band"].includes(k), shadows && k !== "lit");
    }
    this.litMat = mats.lit;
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
    // Scheiben leicht unterschiedlich getönt (Spiegelung wirkt lebendiger)
    if (key === "glass") {
      const c = new Color();
      list.forEach((it, i) => m.setColorAt(i, c.setRGB(1, 1, 1).multiplyScalar(0.78 + this.R() * 0.3).lerp(new Color(0.8, 0.9, 1), this.R() * 0.25)));
    }
    m.castShadow = cast;
    m.receiveShadow = receive;
    m.userData.sharedGeo = key !== "lit0" && key !== "lit1" && key !== "lit2" && key !== "lit3";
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
    if (this.glassMat) this.glassMat.opacity = this.glassBase * (1 - lit * 0.55);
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
        if (batch.R() < 0.35) batch.push("lit", cx, cy, cz, ry, gw, gh, 1, (batch.R() * 4) | 0);
        const n = Math.max(2, Math.round(gw / 1.5));
        for (let i = 0; i <= n; i++) {
          const t = -gw / 2 + (i * gw) / n;
          batch.push("mullV", cx + Math.cos(ry) * t, cy, cz - Math.sin(ry) * t, ry, 1, gh + 0.1);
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
        batch.window(px, cy, pz, ry, ww, wh, { style, lit: 0.4, balcony: opts.residential && f > 0 && isFront && i % 2 === 0 });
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
// Titelseite einer (fiktiven) Zeitung: Kopf, Schlagzeile, Foto, Textspalten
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
      // Rahmen (Sockel, Sturz, Seiten) in Metall
      const frame = merge([box(ww + 0.16, 0.55, depth, cx, y0 + 0.275 - 0.55, zc), box(ww + 0.16, 0.22, depth, cx, y0 + sh + 0.11, zc), box(0.08, sh, depth, cx - ww / 2 - 0.04, y0 + sh / 2, zc), box(0.08, sh, depth, cx + ww / 2 + 0.04, y0 + sh / 2, zc)]);
      const fm = new Mesh(frame, metal("#2c3138", { roughness: 0.4, metalness: 0.75 }));
      fm.castShadow = shadows;
      grp.add(fm);
    }
    // Rückwand hell (beleuchteter Laden) und Boden
    const back = new Mesh(new PlaneGeometry(ww, sh), new MeshBasicMaterial({ color: "#f3ead8" }));
    back.position.set(cx, y0 + sh / 2, z0 + f * 0.01);
    back.rotation.y = f > 0 ? 0 : Math.PI;
    back.userData.shopLight = true;
    grp.add(back);
    if (kind === "autohaus") {
      // Showroom: heller Fliesenboden, Ausstellungswagen quer zur Scheibe, Spots unter der Decke
      back.material.color.set("#f4f4f1");
      const floor = new Mesh(new PlaneGeometry(ww, depth), shopLit(surface("#d9dcdf", { roughness: 0.25, metalness: 0.1 })));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(cx, y0 + 0.005, (z0 + z1) / 2);
      floor.userData.noAO = true;
      grp.add(floor);
      const style = side < 0 ? "sport" : "suv";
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
      const atmM = metal("#4a5058", { roughness: 0.35, metalness: 0.7 });
      for (const ax of [-ww / 4, ww / 4]) {
        const atm = new Mesh(new BoxGeometry(0.62, 1.45, 0.42), atmM);
        atm.position.set(cx + ax, y0 + 0.725, z0 + f * 0.24);
        atm.castShadow = shadows;
        const scr = new Mesh(new PlaneGeometry(0.34, 0.26), new MeshBasicMaterial({ color: "#bcdcff" }));
        scr.position.set(cx + ax, y0 + 1.18, z0 + f * 0.452);
        scr.rotation.y = f > 0 ? 0 : Math.PI;
        scr.userData.shopLight = true;
        const pad = new Mesh(new BoxGeometry(0.28, 0.04, 0.16), metal("#2a2e33"));
        pad.position.set(cx + ax, y0 + 0.92, z0 + f * 0.5);
        const logo = new Mesh(new BoxGeometry(0.62, 0.14, 0.43), new MeshBasicMaterial({ color: "#d0261d" }));
        logo.position.set(cx + ax, y0 + 1.52, z0 + f * 0.24);
        grp.add(atm, scr, pad, logo);
      }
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
      poster.position.set(cx, y0 + 1.15, z0 + f * 0.025);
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
