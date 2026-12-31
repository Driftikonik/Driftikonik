// =====================================================================
//  3D-Stadt · Innenräume
//  Jobcenter, Zuhause, Rathaus, Bundestag, Läden, VHS, Sparkasse, Kneipe,
//  Ärztehaus, Büros. Jeder Raum liefert Kollisionen, Wände (für die
//  Kamera-Ausblendung), Interaktionspunkte und Personen.
// =====================================================================
import { Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, RingGeometry, MeshLambertMaterial, MeshBasicMaterial, DoubleSide } from "three";
import { surface, metal, paint, glass } from "./materials.js";
import { textTexture, screenTexture, woodFloorTexture, tileFloorTexture, carpetTexture, posterTexture, rng, hash } from "./textures.js";
import { makeHumanoid, lookFor } from "./characters.js";
import { PARTIES, HOUSING } from "../data.js";
import { WALL_COLORS, RENO_TASKS, missingForMoveIn } from "../renovation.js";
import { Color, CanvasTexture, SRGBColorSpace, Float32BufferAttribute, RepeatWrapping, TextureLoader, BufferGeometry, CustomBlending, AddEquation, DstColorFactor, OneFactor } from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { pbrSet, pbrRepeat, photoSet } from "./pbr.js";
import { JOB, zeitText } from "../jobs.js";
import { klasseOf, klassenName, schuleVon, formOf, fachHeute, themaFor, inSchool, inOberstufe, FACH } from "../school.js";
import { bodyScale, genderOf } from "../life.js";
// Berufskleidung der Kollegen (echte Figuren): Ärztin im Kittel, Bauarbeiter mit Weste …
import { JOB_ROLE } from "./realpeople.js";
import { plural } from "../util.js";
import { hasProp, propObject, propSize, propParts } from "./props.js";

// Katze (bzw. Hund) wartet zu Hause auf dem Teppich
function makeCat(color = "#8a8580") {
  const g = new Group();
  const fur = surface(color, { roughness: 0.9 });
  const body = new Mesh(new SphereGeometry(0.17, 14, 10), fur);
  body.scale.set(1, 0.75, 1.55);
  body.position.y = 0.15;
  const head = new Mesh(new SphereGeometry(0.11, 12, 10), fur);
  head.position.set(0, 0.27, 0.25);
  const ears = [-1, 1].map((sd) => {
    const e = new Mesh(new CylinderGeometry(0, 0.045, 0.08, 4), fur);
    e.position.set(sd * 0.06, 0.37, 0.25);
    return e;
  });
  const eyes = [-1, 1].map((sd) => {
    const e = new Mesh(new SphereGeometry(0.018, 6, 5), new MeshBasicMaterial({ color: "#9bd35a" }));
    e.position.set(sd * 0.042, 0.29, 0.345);
    return e;
  });
  const tail = new Mesh(new CylinderGeometry(0.022, 0.03, 0.38, 6), fur);
  tail.position.set(0.1, 0.12, -0.3);
  tail.rotation.set(1.2, 0, 0.6);
  g.add(body, head, ...ears, ...eyes, tail);
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}
function petAtHome(r, p, x, z) {
  if (p.pet?.kind !== "katze") return;
  const cat = makeCat();
  cat.position.set(x, 0, z);
  cat.rotation.y = Math.PI * 0.8;
  r.group.add(cat);
  r.point("katze", `${p.pet.name} (Katze)`, "Füttern, kuscheln – im Handy unter „Haustier“", x + 0.6, z - 0.4, [], { nav: { label: "Haustier-App", tab: "haustier" } });
}

// Partner/in zu Hause: Geschlecht und Alter aus dem Spielstand (vorher aus dem Namen
// erraten – eine „Clara“ konnte als Mann erscheinen)
function partnerLook(pt) {
  return { ...lookFor("partner" + pt.name), gender: pt.gender === "w" || pt.gender === "m" ? pt.gender : genderOf(pt.name), alter: pt.alter ?? 30, ident: true };
}
// Kind zu Hause: echte Kinderproportionen über das Alter (vorher ein auf 62 % verkleinerter
// Erwachsener – je nach Zufall sogar ein grauhaariger Senior)
function kidLook(p, gender = null) {
  const base = lookFor("kind" + p.vorname);
  // Hautton wie die Spielfigur (echte Kinderfigur nur, wenn sie dazu passt)
  return { ...base, gender: gender || base.gender, alter: Math.max(2, Math.min(10, (p.alter ?? 30) - 22)), skin: p.look?.skin || base.skin, ident: true };
}

const lam = (c, x = {}) => surface(c, x);

// Fliesenspiegel der Küche: weiße Metro-Fliesen 15 × 7,5 cm im Halbverband mit heller Fuge
// (das Bild deckt 30 × 30 cm ab und wird wiederholt)
let SUBWAY = null;
function subwayTiles() {
  if (SUBWAY) return SUBWAY;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#c9c4bb";
  x.fillRect(0, 0, 256, 256);
  const R = rng(5);
  for (let row = 0; row < 4; row++)
    for (let col = -1; col < 2; col++) {
      const ox = col * 128 + (row % 2) * 64, oy = row * 64, v = 238 + Math.floor(R() * 10);
      const gr = x.createLinearGradient(0, oy, 0, oy + 64);
      gr.addColorStop(0, `rgb(${v + 6},${v + 6},${v + 4})`);
      gr.addColorStop(0.2, `rgb(${v},${v},${v - 2})`);
      gr.addColorStop(1, `rgb(${v - 16},${v - 16},${v - 20})`);
      x.fillStyle = gr;
      x.fillRect(ox + 4, oy + 4, 120, 56);
    }
  SUBWAY = new CanvasTexture(c);
  SUBWAY.colorSpace = SRGBColorSpace;
  SUBWAY.wrapS = SUBWAY.wrapT = RepeatWrapping;
  SUBWAY.anisotropy = 4;
  return SUBWAY;
}

// Echte Fotos für Fensterblick und Bilderrahmen (seit 2.7; tools/tex/make_views.py schneidet
// sie aus Poly-Haven-Rundumfotos, CC0). Geladen beim Start der Welt ab „Mittel“; solange sie
// fehlen (Niedrig, Offline-Datei, Ladefehler), bleiben die gemalten Bilder.
const VIEWS = ["fenster_backstein", "fenster_villen", "fenster_hof", "fenster_gruen", "fenster_wiese"];
const ARTS = ["bild_see", "bild_abendfeld", "bild_morgennebel", "bild_sonnenblumen", "bild_bach", "bild_wald", "bild_tafelberg"];
const ROOM_PHOTO = {};
let roomPhotoP = null;
export function loadRoomPhotos(tier, base = "assets/img/") {
  if (tier === "niedrig" || (typeof location !== "undefined" && location.protocol === "file:")) return Promise.resolve(false);
  if (roomPhotoP) return roomPhotoP;
  const L = new TextureLoader();
  roomPhotoP = Promise.all(
    [...VIEWS, ...ARTS].map((n) =>
      L.loadAsync(`${base}${n}.jpg?v=1`)
        .then((t) => {
          t.colorSpace = SRGBColorSpace;
          t.anisotropy = 4;
          ROOM_PHOTO[n] = t;
        })
        .catch(() => null)
    )
  ).then(() => Object.keys(ROOM_PHOTO).length > 0);
  return roomPhotoP;
}
export const roomPhotoCount = () => Object.keys(ROOM_PHOTO).length;
// Fensterblick je Raum: Altbau und WG zur Backsteinzeile, Villen zu den Stadtvillen,
// Neubau zum Wohnhof, Eigenheim am Stadtrand zur Wiese, Ämter und Läden ins Grüne
function viewFor(id, hid) {
  if (id === "home") {
    if (["villa", "penthouse", "etw"].includes(hid)) return "fenster_villen";
    if (["eigenheim", "sanierung"].includes(hid)) return "fenster_wiese";
    if (["zweizimmer", "notunterkunft", "einzimmer"].includes(hid)) return "fenster_hof";
    return "fenster_backstein";
  }
  return ["rathaus", "bundestag", "praesidialamt", "ministerien", "sparkasse"].includes(id) ? "fenster_villen" : ["vhs", "arzt", "kiosk", "kneipe"].includes(id) ? "fenster_gruen" : "fenster_backstein";
}

// Ausblick durchs Fenster: Himmelsverlauf, Dächer und Baumkronen der Nachbarschaft
let VIEW = null;
function windowView() {
  if (VIEW) return VIEW;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#8fbde6");
  g.addColorStop(0.65, "#dcebf6");
  g.addColorStop(1, "#eef3f6");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const R = rng(4711);
  // Dächer gegenüber
  x.fillStyle = "#9aa6b0";
  for (let px = -10; px < 128; ) {
    const bw = 22 + R() * 30, bh = 18 + R() * 26;
    x.fillRect(px, 128 - bh, bw, bh);
    x.fillStyle = R() > 0.5 ? "#a6b0b8" : "#8f9ba6";
    px += bw + 2;
  }
  // Baumkronen davor
  x.fillStyle = "#7f9a86";
  for (let i = 0; i < 7; i++) {
    x.beginPath();
    x.arc(R() * 128, 128 - R() * 10, 10 + R() * 12, 0, Math.PI * 2);
    x.fill();
  }
  VIEW = new CanvasTexture(c);
  VIEW.colorSpace = SRGBColorSpace;
  return VIEW;
}

// Gemälde: Landschaft mit Himmel, Sonne und Hügeln (je Bild andere Farben)
function artTexture(seed) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const x = c.getContext("2d");
  const R = rng(seed);
  const skies = [["#f6c89a", "#f9e5c4"], ["#8fb8de", "#dbe9f3"], ["#c9a6d4", "#f3d9c6"], ["#9cc9c0", "#eef0dc"]];
  const sky = skies[Math.floor(R() * skies.length)];
  const g = x.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, sky[0]);
  g.addColorStop(1, sky[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 96);
  x.fillStyle = "rgba(255,240,200,0.9)";
  x.beginPath();
  x.arc(20 + R() * 88, 18 + R() * 20, 7 + R() * 5, 0, Math.PI * 2);
  x.fill();
  const hills = ["#6f8f5a", "#4f7346", "#8aa06a", "#3d5b3a"];
  for (let i = 0; i < 3; i++) {
    x.fillStyle = hills[(i + Math.floor(R() * 4)) % 4];
    x.beginPath();
    x.moveTo(0, 96);
    const base = 52 + i * 14;
    for (let px = 0; px <= 128; px += 8) x.lineTo(px, base - Math.sin(px * 0.05 + R() * 6 + i) * (6 + R() * 6));
    x.lineTo(128, 96);
    x.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

// Verlauf für das Selbstleuchten der Decke (oben im Bild = Türseite, unten = Fensterwand):
// zur Fensterwand heller, zu den Wänden weich dunkler (wie Umgebungsverdeckung in der Kehle)
let CEIL = null;
// Kopfkissen: Kasten, in der Mitte aufgeplustert, an den Rändern flach (glatt schattiert)
function pillowGeometry(w, h, d, seg = 1) {
  let geo = new BoxGeometry(w, h, d, Math.round(14 * seg), 3, Math.round(10 * seg));
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / (w / 2), nz = p.getZ(i) / (d / 2);
    const f = Math.max(0, (1 - nx * nx) * (1 - nz * nz));
    p.setY(i, p.getY(i) * (0.18 + 0.82 * Math.sqrt(f)));
    // Ecken etwas eingezogen wie bei einem echten Kissen
    const pinch = 1 - 0.06 * (nx * nx * nz * nz);
    p.setX(i, p.getX(i) * pinch);
    p.setZ(i, p.getZ(i) * pinch);
  }
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  geo = mergeVertices(geo, 1e-4);
  const q = geo.attributes.position, uv = new Float32Array(q.count * 2);
  for (let i = 0; i < q.count; i++) (uv[i * 2] = q.getX(i) / 0.35 + 0.5), (uv[i * 2 + 1] = q.getZ(i) / 0.35 + 0.5);
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
// Bettdecke als Stofffläche: oben leicht gewölbt mit weichen Falten, an beiden Seiten und am
// Fußende über eine runde Kante nach unten hängend (hang Meter), am Kopfende umgeschlagen.
// Breite w = Matratze, von z0 (Kopfseite) bis z1 (Fußende), Oberkante der Matratze bei top.
// foot = false: Fußende liegt flach (für die quer gelegte Strickdecke).
function duvetGeometry(w, L, top, z0, z1, hang, seg = 1, seed = 1, { foot = true, head = 0.05, thick = 0.05, rr = 0.07 } = {}) {
  const R = rng(seed), ph = [R() * 6.3, R() * 6.3, R() * 6.3, R() * 6.3, R() * 6.3];
  const arc = (rr * Math.PI) / 2;
  const sxMax = w / 2 + arc + hang, szFoot = foot ? arc + hang : 0, szHead = head;
  const nx = Math.round(40 * seg), nz = Math.round(44 * seg);
  // Bogenlänge → (Versatz nach außen, Absinken) über die runde Kante
  const bend = (s) => {
    if (s <= 0) return [s, 0, 0];
    if (s <= arc) { const t = s / rr; return [rr * Math.sin(t), rr * (1 - Math.cos(t)), t / (Math.PI / 2)]; }
    return [rr + 0.012 * (s - arc), rr + (s - arc), 1];
  };
  const len = z1 - z0;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nz; j++) {
    // Längsrichtung: Kopf-Umschlag | Fläche | Fußende hängt
    const sz = -szHead + (j / nz) * (szHead + len + szFoot);
    for (let i = 0; i <= nx; i++) {
      const sx = -sxMax + (i / nx) * sxMax * 2;
      const [ox, dx, hx] = bend(Math.abs(sx) - w / 2);
      let zz, dz, hz;
      if (sz < 0) { const [o, d2, h2] = bend(-sz); zz = z0 - o; dz = d2; hz = h2; }
      else if (sz > len) { const [o, d2, h2] = bend(sz - len); zz = z1 + o; dz = d2; hz = h2; }
      else { zz = z0 + sz; dz = 0; hz = 0; }
      const xx = Math.sign(sx) * (Math.min(Math.abs(sx), w / 2) + Math.max(0, ox));
      // Wölbung oben (Füllung) und weiche Falten; hängende Teile schlagen Wellen
      const fx = Math.min(1, Math.abs(sx) / (w / 2)), fz = Math.min(1, Math.max(0, sz / len));
      const puff = thick * (1 - fx * fx * fx * fx) * (sz < 0 ? 0.4 : 1);
      const wr = 0.008 * Math.sin(zz * 9 + ph[0] + xx * 3) * Math.sin(xx * 7 + ph[1]) + 0.006 * Math.sin(zz * 17 + xx * 11 + ph[2]) * fz;
      // hängender Stoff: unregelmäßige, nach unten breiter werdende Wellen
      const hangAmt = Math.max(hx, hz), along = hx > hz ? zz : xx, down = Math.max(dx, dz);
      const wave = hangAmt * (0.006 + 0.03 * down) * (Math.sin(along * 11 + ph[3]) + 0.6 * Math.sin(along * 23 + ph[4]) + 0.4 * Math.sin(along * 5.3 + ph[0]));
      // Ecken: hängen etwas tiefer als die Seiten, aber nicht bis zum Boden
      const drop = Math.max(dx, dz) + 0.18 * Math.min(dx, dz);
      const y = Math.max(0.05, top + puff + wr - drop);
      pos.push(xx + (hx > hz ? Math.sign(sx) * wave : 0), y, zz + (hz >= hx ? wave * (sz > len ? 1 : 0) : 0));
      uv.push((sx + sxMax) / (2 * sxMax), (sz + szHead) / (szHead + len + szFoot));
    }
  }
  const row = nx + 1;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.userData = { u: sxMax * 2, v: szHead + len + szFoot };
  return geo;
}
// ---- Sonnenfleck: Maske in Fensterform (Rahmen, Mittelsprosse, Kämpfer), weiche Kanten ----
const SUN_COLOR = new Color("#ffe1b3");
let sunMask = null;
function sunPatchMaterial() {
  if (!sunMask && typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#000";
    x.fillRect(0, 0, 128, 128);
    x.filter = "blur(1.4px)";
    x.fillStyle = "#fff";
    // Glas zwischen Rahmen (6 %), Mittelsprosse (3,6 %) und Kämpfer (bei 68 % Höhe, 3,3 %)
    const fx = 8, fy = 8, mx = 64, my = Math.round(128 * (1 - 0.68)), ms = 2.5;
    for (const [x0, x1] of [[fx, mx - ms], [mx + ms, 128 - fx]]) for (const [y0, y1] of [[fy, my - ms], [my + ms, 128 - fy]]) x.fillRect(x0, y0, x1 - x0, y1 - y0);
    sunMask = new CanvasTexture(c);
  }
  // Mischung: Ziel × (1 + Quelle) – heller Boden wird viel heller, dunkler bleibt dunkel
  return new MeshBasicMaterial({ color: "#000000", map: sunMask, transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: DstColorFactor, blendDst: OneFactor, fog: false });
}
function sunPatchGeometry() {
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(new Float32Array(12), 3));
  geo.setAttribute("uv", new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  return geo;
}
// ---- Teppich (seit 2.7): Muster mit Bordüre und Fransen, Flor aus dem Samt-Foto ----
const rugCache = new Map();
function rugTexture(color, classic, aspect) {
  const key = `${color}|${classic}|${aspect.toFixed(2)}`;
  if (rugCache.has(key)) return rugCache.get(key);
  if (typeof document === "undefined") return null;
  const W = 512, H = Math.max(128, Math.min(1024, Math.round(512 / aspect)));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const base = new Color(color), dark = base.clone().multiplyScalar(0.55), light = base.clone().lerp(new Color("#efe6d6"), 0.7), mid = base.clone().lerp(new Color("#c9a46a"), 0.45);
  const css = (k) => k.getStyle();
  x.fillStyle = css(base);
  x.fillRect(0, 0, W, H);
  const b = Math.round(W * 0.07);
  // Bordüre: dunkles Band, darin ein Zickzack, innen und außen helle Zierlinien
  x.fillStyle = css(dark);
  x.fillRect(0, 0, W, b); x.fillRect(0, H - b, W, b); x.fillRect(0, 0, b, H); x.fillRect(W - b, 0, b, H);
  x.strokeStyle = css(classic ? mid : light);
  x.lineWidth = 3;
  x.strokeRect(b * 0.18, b * 0.18, W - b * 0.36, H - b * 0.36);
  x.strokeRect(b + 4, b + 4, W - 2 * b - 8, H - 2 * b - 8);
  if (classic) {
    x.lineWidth = 2;
    x.beginPath();
    const z = b * 0.32, step = b * 0.6;
    for (const [x0, y0, x1, y1] of [[b * 0.5, b * 0.5, W - b * 0.5, b * 0.5], [b * 0.5, H - b * 0.5, W - b * 0.5, H - b * 0.5]]) {
      for (let t = x0; t < x1; t += step) { x.moveTo(t, y0 - z / 2); x.lineTo(t + step / 2, y0 + z / 2); x.lineTo(t + step, y0 - z / 2); }
    }
    for (const xx of [b * 0.5, W - b * 0.5]) for (let t = b * 0.5; t < H - b * 0.5; t += step) { x.moveTo(xx - z / 2, t); x.lineTo(xx + z / 2, t + step / 2); x.lineTo(xx - z / 2, t + step); }
    x.stroke();
    // Mittelfeld: Medaillon (Raute mit Ringen) und Eckstücke
    const cx = W / 2, cy = H / 2, rx = W * 0.2, ry = H * 0.22;
    const diamond = (r1, r2, fill) => { x.beginPath(); x.moveTo(cx, cy - r2); x.lineTo(cx + r1, cy); x.lineTo(cx, cy + r2); x.lineTo(cx - r1, cy); x.closePath(); x.fillStyle = fill; x.fill(); };
    diamond(rx, ry, css(dark));
    diamond(rx * 0.75, ry * 0.75, css(mid));
    diamond(rx * 0.45, ry * 0.45, css(base));
    diamond(rx * 0.18, ry * 0.18, css(light));
    x.fillStyle = css(dark);
    for (const [ex, ey] of [[b + 6, b + 6], [W - b - 6, b + 6], [b + 6, H - b - 6], [W - b - 6, H - b - 6]]) {
      x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex + (ex < cx ? W * 0.14 : -W * 0.14), ey); x.lineTo(ex, ey + (ey < cy ? H * 0.16 : -H * 0.16)); x.closePath(); x.fill();
    }
  } else {
    // modern: zwei feine Streifen quer
    x.fillStyle = css(light);
    for (const f of [0.3, 0.33, 0.67, 0.7]) x.fillRect(b + 10, H * f, W - 2 * b - 20, 3);
  }
  // Abnutzung und Wolligkeit: leichte Flecken
  const R = rng(hash(key));
  for (let i = 0; i < 2200; i++) {
    x.fillStyle = R() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)";
    x.fillRect(R() * W, R() * H, 2, 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  rugCache.set(key, t);
  return t;
}
let fringeTex = null;
function fringeTexture() {
  if (fringeTex || typeof document === "undefined") return fringeTex;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 16;
  const x = c.getContext("2d");
  const R = rng(5);
  for (let i = 0; i < 256; i += 2) {
    const len = 11 + R() * 5;
    x.fillStyle = `rgba(236,228,212,${0.75 + R() * 0.25})`;
    x.fillRect(i + R() * 0.6, 0, 1.2, len);
  }
  fringeTex = new CanvasTexture(c);
  fringeTex.colorSpace = SRGBColorSpace;
  return fringeTex;
}
function ceilingGlow() {
  if (CEIL) return CEIL;
  const n = 64, c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d"), img = x.createImageData(n, n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / n;
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const kehle = Math.min(1, edge / 0.07);
      const k = (0.62 + 0.38 * v) * (0.55 + 0.45 * kehle * kehle * (3 - 2 * kehle));
      const g = Math.round(255 * Math.max(0, Math.min(1, k)));
      const o = (j * n + i) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = g;
      img.data[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  CEIL = new CanvasTexture(c);
  CEIL.colorSpace = SRGBColorSpace;
  return CEIL;
}
// Fotoboden (Holz, Parkett, Fliesen; ab „Mittel“) in Metern ausgelegt, sonst die gemalte Karte
function floorMaps(kind, w, d, fallback) {
  const set = photoSet(kind);
  return set ? { ...pbrRepeat(set, w, d), roughness: 1 } : fallback;
}

class Room {
  constructor({ w, d, h = 3.6, floorTex, wall = "#e9e5dc", name, shadows, detail = true, curtains = null, wainscot = null, view = null }) {
    this.detail = detail;
    this.w = w;
    this.d = d;
    this.h = h;
    this.name = name;
    this.shadows = shadows;
    this.group = new Group();
    this.colliders = [];
    this.walls = [];
    this.points = [];
    this.npcs = [];
    this.markers = [];
    // Boden: gemalte Karte (Textur) oder Fotoset aus floorMaps (Farbe, Normalen, Rauheit)
    const { color: floorColor = "#ffffff", ...floorExtra } = floorTex?.isTexture ? { map: floorTex } : floorTex || {};
    const floor = new Mesh(new PlaneGeometry(w, d), lam(floorColor, floorExtra));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = shadows;
    this.group.add(floor);
    const t = 0.3;
    // Wände mit Putzstruktur (Normal-/Rauheitskarte); Niedrig: glatt
    const plaster = detail ? pbrRepeat(pbrSet("plaster", 256), Math.max(1, w / 3), Math.max(1, h / 3)) : null;
    const wm = plaster ? lam(wall, { normalMap: plaster.normalMap, roughnessMap: plaster.roughnessMap, roughness: 1 }) : lam(wall);
    // Umgebung des Schnitts: gedämpfter Boden rundum (kein schwarzes Loch, wenn eine
    // Wand für die Sicht ausgeblendet ist) und ein Flur vor dem Eingang
    const around = new Mesh(new PlaneGeometry(w + 24, d + 24), lam("#3b3833"));
    around.rotation.x = -Math.PI / 2;
    around.position.y = -0.03;
    this.group.add(around);
    const hall = new Mesh(new PlaneGeometry(w + 2 * t, 4), lam("#ffffff", { map: tileFloorTexture([(w + 2 * t) / 2, 2], "#a9a39a", "#9a948b") }));
    hall.rotation.x = -Math.PI / 2;
    hall.position.set(0, -0.015, d / 2 + t + 2);
    hall.receiveShadow = shadows;
    this.group.add(hall);
    // Schnittkante: niedriger Wandsockel mit dunkler Oberkante bleibt immer sichtbar
    const stubMat = lam(new Color(wall).multiplyScalar(0.78).getStyle());
    const capMat = lam("#2b2926");
    const mk = (ww, dd, x, z, nx, nz) => {
      const m = new Mesh(new BoxGeometry(ww, h, dd), wm.clone());
      m.position.set(x, h / 2, z);
      m.receiveShadow = shadows;
      this.group.add(m);
      // Südwand (mit Ausgang): Sockel links und rechts der Tür, Türöffnung frei
      const segs = nz === -1 ? [[x - ww / 2, x - 1.05], [x + 1.05, x + ww / 2]] : [[x - ww / 2, x + ww / 2]];
      for (const [a, b] of segs) {
        const sw = nz === -1 ? b - a : ww;
        const sx = nz === -1 ? (a + b) / 2 : x;
        const stub = new Mesh(new BoxGeometry(sw, 0.5, dd), stubMat);
        stub.position.set(sx, 0.25, z);
        const cap = new Mesh(new BoxGeometry(sw, 0.03, dd), capMat);
        cap.position.set(sx, 0.515, z);
        this.group.add(stub, cap);
      }
      this.walls.push({ mesh: m, x, z, nx, nz });
      this.colliders.push({ minX: x - ww / 2, maxX: x + ww / 2, minZ: z - dd / 2, maxZ: z + dd / 2 });
      // Fußleiste
      const b = new Mesh(new BoxGeometry(Math.max(ww - 0.02, 0.1), 0.14, Math.max(dd - 0.02, 0.1)), lam("#5b5650"));
      b.position.set(x + nx * 0.02, 0.07, z + nz * 0.02);
      this.group.add(b);
      this.walls[this.walls.length - 1].trim = b;
      // Wandgliederung (nicht auf Niedrig): Lambris mit Füllungsrahmen bis 1 m, Abschlussleiste,
      // Deckenstuck – je Wand zu einem Teil zusammengefasst, wird mit der Wand ausgeblendet
      if (detail) {
        const len = nz !== 0 ? ww - 2 * t : dd;
        const face = nz !== 0 ? z + nz * (dd / 2) : x + nx * (ww / 2);
        const along = (u, y, off, bw, bh, bd) => {
          const g = new BoxGeometry(nz !== 0 ? bw : bd, bh, nz !== 0 ? bd : bw);
          g.translate(nz !== 0 ? x + u : face + nx * off, y, nz !== 0 ? face + nz * off : z + u);
          return g;
        };
        const spans = nz === -1 ? [[-len / 2, -1.1], [1.1, len / 2]] : [[-len / 2, len / 2]];
        const panel = [], rails = [];
        for (const [a, b2] of spans) {
          const sl = b2 - a;
          if (sl < 0.3) continue;
          const c = (a + b2) / 2;
          panel.push(along(c, 0.5, 0.012, sl, 0.86, 0.024));
          rails.push(along(c, 0.95, 0.03, sl, 0.06, 0.05), along(c, h - 0.07, 0.04, sl, 0.14, 0.08), along(c, h - 0.16, 0.022, sl, 0.04, 0.044));
          // Füllungen: Rahmenleisten je ≈1,1 m
          const n = Math.max(1, Math.round(sl / 1.1));
          for (let k = 0; k < n; k++) {
            const u0 = a + (sl * k) / n + 0.08, u1 = a + (sl * (k + 1)) / n - 0.08, uc = (u0 + u1) / 2, uw = u1 - u0;
            if (uw < 0.25) continue;
            panel.push(along(uc, 0.78, 0.03, uw, 0.03, 0.016), along(uc, 0.24, 0.03, uw, 0.03, 0.016), along(u0, 0.51, 0.03, 0.03, 0.57, 0.016), along(u1, 0.51, 0.03, 0.03, 0.57, 0.016));
          }
        }
        if (panel.length) {
          const dec = new Group();
          const pm = new Mesh(mergeGeometries(panel), this.wainMat || (this.wainMat = lam(wainscot || new Color(wall).multiplyScalar(0.86).getStyle(), { roughness: wainscot ? 0.6 : 0.8 })));
          const rm = new Mesh(mergeGeometries(rails), this.railMat || (this.railMat = lam(wainscot ? new Color(wainscot).multiplyScalar(0.85).getStyle() : new Color(wall).lerp(new Color("#ffffff"), 0.5).getStyle(), { roughness: 0.55 })));
          pm.receiveShadow = rm.receiveShadow = shadows;
          dec.add(pm, rm);
          this.group.add(dec);
          this.walls[this.walls.length - 1].deco = dec;
        }
      }
    };
    // weiche Verschattung am Übergang Boden/Wand (Ambient Occlusion)
    const ao = new MeshBasicMaterial({ color: "#000000", map: aoTexture(), transparent: true, depthWrite: false, opacity: 0.8 });
    for (const [len, x, z, ry] of [[w, 0, -d / 2 + 0.45, 0], [w, 0, d / 2 - 0.45, Math.PI], [d, -w / 2 + 0.45, 0, Math.PI / 2], [d, w / 2 - 0.45, 0, -Math.PI / 2]]) {
      const strip = new Mesh(new PlaneGeometry(len, 0.9), ao);
      strip.rotation.set(-Math.PI / 2, 0, ry);
      strip.position.set(x, 0.006, z);
      strip.renderOrder = 1;
      this.group.add(strip);
    }
    mk(w + t * 2, t, 0, -d / 2 - t / 2, 0, 1);
    mk(w + t * 2, t, 0, d / 2 + t / 2, 0, -1);
    mk(t, d, -w / 2 - t / 2, 0, 1, 0);
    mk(t, d, w / 2 + t / 2, 0, -1, 0);
    // Decke: zeigt nach unten und ist darum nur von unten sichtbar – schaut die Kamera von
    // oben in den Raum, bleibt sie offen; auf Augenhöhe sieht man eine helle Putzdecke statt
    // Schwarz. Das Hauptlicht kommt von oben und erreicht sie nicht: Ein weicher Verlauf im
    // Selbstleuchten steht für das von Boden und Wänden zurückgeworfene Licht (am Fenster
    // heller, zur Tür und in den Ecken dunkler). CityWorld stellt ihn nach der Tageszeit ein.
    {
      const cg = new PlaneGeometry(w, d);
      const cp = detail ? pbrRepeat(pbrSet("plaster", 256), Math.max(1, w / 3), Math.max(1, d / 3)) : null;
      this.ceilMat = lam("#f3f0ea", { ...(cp ? { normalMap: cp.normalMap } : {}), roughness: 1, emissive: "#ffffff", emissiveMap: ceilingGlow(), emissiveIntensity: 0.55 });
      const ceil = new Mesh(cg, this.ceilMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.y = h;
      ceil.name = "decke";
      this.group.add(ceil);
    }
    // Fenster in der Rückwand: Rahmen, Sprosse, Fensterbank; das Glas zeigt tagsüber
    // hellen Himmel, nachts tiefes Blau (Farbe stellt CityWorld nach der Uhrzeit ein)
    if (detail && h >= 3.2) {
      this.winMat = new MeshBasicMaterial({ color: "#ffffff", map: (view && ROOM_PHOTO[view]) || windowView() });
      const frameM = lam("#f4f2ee", { roughness: 0.5 });
      const sillM = lam("#cfc8bb", { roughness: 0.6 });
      const n = Math.max(1, Math.floor((w - 1.5) / 3.4));
      const ww = 1.25, wh = 1.35, wy = h >= 4.5 ? 2.6 : 2.05, z0 = -d / 2;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + ((i + 0.5) * w) / n;
        const pane = new Mesh(new PlaneGeometry(ww, wh), this.winMat);
        pane.position.set(x, wy, z0 + 0.012);
        this.group.add(pane);
        const win = { x, w: ww + 0.4, y0: wy - wh / 2 - 0.12, y1: wy + wh / 2 + 0.4, bottom: wy - wh / 2, parts: [pane], curtains: [] };
        (this.windows ||= []).push(win);
        const before = this.group.children.length;
        for (const [bw, bh, bx, by] of [[ww + 0.12, 0.07, 0, wh / 2 + 0.03], [ww + 0.12, 0.07, 0, -wh / 2 - 0.03], [0.07, wh, -ww / 2 - 0.03, 0], [0.07, wh, ww / 2 + 0.03, 0], [0.045, wh, 0, 0], [ww, 0.045, 0, wh * 0.18]]) {
          const f = new Mesh(new BoxGeometry(bw, bh, 0.06), frameM);
          f.position.set(x + bx, wy + by, z0 + 0.03);
          this.group.add(f);
        }
        const sill = new Mesh(new BoxGeometry(ww + 0.3, 0.05, 0.2), sillM);
        sill.position.set(x, wy - wh / 2 - 0.085, z0 + 0.1);
        sill.castShadow = shadows;
        this.group.add(sill);
        win.sill = sill;
        if (curtains) {
          // Vorhänge links und rechts mit Faltenwurf (leicht gewellte Stoffbahn) und Stange
          const cm = this.curtainMat || (this.curtainMat = lam(curtains, { roughness: 0.95, side: DoubleSide }));
          for (const sd of [-1, 1]) {
            const cg = new PlaneGeometry(0.42, wh + 0.75, 8, 1);
            const pa = cg.attributes.position;
            for (let k = 0; k < pa.count; k++) pa.setZ(k, Math.sin(pa.getX(k) * 34) * 0.03);
            cg.computeVertexNormals();
            const cur = new Mesh(cg, cm);
            cur.position.set(x + sd * (ww / 2 + 0.2), wy + 0.02, z0 + 0.09);
            cur.castShadow = shadows;
            this.group.add(cur);
            win.curtains.push(cur);
          }
          const rod = new Mesh(new CylinderGeometry(0.015, 0.015, ww + 1.0, 8), lam("#3a3632"));
          rod.rotation.z = Math.PI / 2;
          rod.position.set(x, wy + wh / 2 + 0.36, z0 + 0.1);
          this.group.add(rod);
        }
        win.parts.push(...this.group.children.slice(before));
        // Sonnenfleck auf dem Boden (Form des Fensters mit Kreuz); CityWorld stellt ihn
        // mit updateSun() nach Sonnenstand und Wolken ein
        const sp = new Mesh(sunPatchGeometry(), this.sunMat || (this.sunMat = sunPatchMaterial()));
        sp.renderOrder = 2;
        sp.visible = false;
        sp.frustumCulled = false;
        this.group.add(sp);
        (this.sunPatches ||= []).push({ mesh: sp, x, y0: wy - wh / 2, y1: wy + wh / 2, ww, z0 });
        win.parts.push(sp);
      }
    }
    // Ausgang in der Südwand
    const door = new Mesh(new BoxGeometry(2, 2.6, 0.12), lam("#3b4a5c", { emissive: "#9fc7ff", emissiveIntensity: 0.25 }));
    door.position.set(0, 1.3, d / 2 - 0.02);
    this.group.add(door);
    this.walls[1].extra = door; // Südwand: wird mit der Tür ausgeblendet
    this.spawn = { x: 0, z: d / 2 - 1.6, ry: Math.PI };
    this.point("exit", "Ausgang", "Zurück auf die Straße", 0, d / 2 - 0.7, [], { exit: true });
  }
  // Sonnenlicht durchs Fenster (seit 2.7): dir = Sonnenrichtung (Welt, zur Sonne hin),
  // k = Stärke 0…1 (Tag, Sonnenhöhe, Wolken). Das Licht fällt durch die Fenster der Rückwand
  // (−z) in den Raum; wo es den Boden trifft, wird dieser heller (Boden × (1 + Licht)).
  // Steht die Sonne so tief, dass der Fleck durch die Vorderwand ginge, bleibt er an ihr.
  updateSun(dir, k) {
    const list = this.sunPatches;
    if (!list?.length) return;
    const on = k > 0.01;
    for (const p of list) p.mesh.visible = on;
    if (!on) return;
    this.sunMat.color.copy(SUN_COLOR).multiplyScalar(2.8 * k);
    // waagrecht: seitlich wie die Sonne (morgens von Osten), immer ins Zimmer hinein
    let hx = -dir.x * 0.85, hz = 0.75;
    const hl = Math.hypot(hx, hz);
    hx /= hl; hz /= hl;
    const top = Math.max(...list.map((p) => p.y1));
    const minElev = Math.atan(top / Math.max(1, this.d - 0.5));
    const elev = Math.max(minElev, Math.asin(Math.min(1, Math.max(0, dir.y))));
    const cot = 1 / Math.tan(elev);
    for (const p of list) {
      const pa = p.mesh.geometry.attributes.position;
      const pts = [[p.x - p.ww / 2, p.y0], [p.x + p.ww / 2, p.y0], [p.x - p.ww / 2, p.y1], [p.x + p.ww / 2, p.y1]];
      pts.forEach(([wx, wy], i) => pa.setXYZ(i, wx + hx * wy * cot, 0.02, p.z0 + hz * wy * cot));
      pa.needsUpdate = true;
    }
  }
  // Teppich w × d (Meter) mit Muster, Flor und Fransen an den kurzen Seiten
  rug(w, d, x, z, color, { classic = false, rot = 0 } = {}) {
    const g = new Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    const pile = photoSet("stoff_samt");
    const map = rugTexture(color, classic, w / d);
    const nm = pile ? pile.normalMap.clone() : null;
    if (nm) (nm.repeat.set(w / 0.25, d / 0.25), (nm.needsUpdate = true));
    const mat = lam(map ? "#ffffff" : color, { ...(map ? { map } : {}), ...(nm ? { normalMap: nm } : {}), roughness: 1 });
    const m = new Mesh(new RoundedBoxGeometry(w, 0.014, d, 2, 0.006), mat);
    m.position.y = 0.007;
    m.receiveShadow = this.shadows;
    g.add(m);
    const ft = fringeTexture();
    if (ft && this.detail) {
      const fm = new MeshBasicMaterial({ map: ft, transparent: true, alphaTest: 0.3, color: "#d8d0c0", side: DoubleSide });
      for (const sd of [-1, 1]) {
        const f = new Mesh(new PlaneGeometry(d * 0.94, 0.06), fm);
        // Fäden hängen am Teppichrand (obere Bildkante) und enden ungleich nach außen
        f.rotation.set(-Math.PI / 2, 0, sd > 0 ? Math.PI / 2 : -Math.PI / 2);
        f.position.set(sd * (w / 2 + 0.028), 0.004, 0);
        g.add(f);
      }
    }
    this.group.add(g);
    return g;
  }
  box(w, h, d, color, x, y, z, { collide = false, rot = 0, cast = true, mat } = {}) {
    const m = new Mesh(new BoxGeometry(w, h, d), mat || lam(color));
    m.position.set(x, y, z);
    m.rotation.y = rot;
    m.castShadow = cast && this.shadows;
    m.receiveShadow = this.shadows;
    this.group.add(m);
    if (collide) {
      const sw = Math.abs(Math.sin(rot)) > 0.5;
      const hw = (sw ? d : w) / 2, hd = (sw ? w : d) / 2;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
    }
    return m;
  }
  // Flachbildfernseher, 55 Zoll (1,23 × 0,71 m) auf Standfuß, y = Oberkante des Möbels. Der
  // ausgeschaltete Bildschirm ist tiefschwarz und glänzt (spiegelt Fenster und Lampen).
  tv(x, y, z, rot = 0) {
    const g = new Group();
    g.position.set(x, y, z);
    g.rotation.y = rot;
    const bm = this.tvBody || (this.tvBody = lam("#1b1c1f", { roughness: 0.45, metalness: 0.2 }));
    const sm = this.tvScreen || (this.tvScreen = lam("#030304", { roughness: 0.07, metalness: 0 }));
    const add = (geo, mat, px, py, pz) => {
      const m = new Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = this.shadows;
      g.add(m);
      return m;
    };
    const lift = 0.085, cy = lift + 0.358;
    add(new BoxGeometry(1.236, 0.716, 0.026), bm, 0, cy, 0);
    add(new BoxGeometry(0.82, 0.46, 0.045), bm, 0, cy - 0.04, -0.032); // Rückseite mit Technik
    add(new PlaneGeometry(1.222, 0.702), sm, 0, cy, 0.0135).castShadow = false;
    add(new BoxGeometry(0.07, lift, 0.035), bm, 0, lift / 2, -0.02); // Hals
    add(new BoxGeometry(0.38, 0.012, 0.22), bm, 0, 0.006, 0); // Fuß
    this.group.add(g);
    return g;
  }
  // Möbelkorpus statt Kiste: überstehende Platte, zurückgesetzter Sockel, Füllungen auf der
  // Vorderseite (lokal −z; mit rot drehen). Ein Teil mit Vertexfarben (ein Draw-Call).
  counter(w, h, d, color, x, z, { rot = 0, top = null, panels = true, plinth = true } = {}) {
    (this.counters ||= []).push({ w, h, d, x, z, rot });
    if (!this.detail) return this.box(w, h, d, color, x, h / 2, z, { collide: true, rot });
    const parts = [];
    const C = new Color(color), T = new Color(top || color), P = C.clone().multiplyScalar(0.32), F = C.clone().multiplyScalar(1.08);
    const part = (bw, bh, bd, px, py, pz, col) => {
      const g = new BoxGeometry(bw, bh, bd).toNonIndexed();
      g.translate(px, py, pz);
      g.deleteAttribute("uv");
      const n = g.attributes.position.count, ca = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) ca.set([col.r, col.g, col.b], i * 3);
      g.setAttribute("color", new Float32BufferAttribute(ca, 3));
      parts.push(g);
    };
    const tp = 0.045, pl = plinth ? 0.08 : 0;
    part(w + 0.06, tp, d + 0.06, 0, h - tp / 2, 0, T);
    part(w, h - tp - pl, d - 0.04, 0, pl + (h - tp - pl) / 2, 0, C);
    if (plinth) part(w - 0.08, pl, d - 0.14, 0, pl / 2, 0, P);
    if (panels) {
      const n = Math.max(1, Math.round(w / 0.9)), bh = (h - tp - pl) * 0.62, gap = 0.07;
      const pw = (w - gap * (n + 1)) / n;
      for (let k = 0; k < n; k++) part(pw, bh, 0.014, -w / 2 + gap + pw / 2 + k * (pw + gap), pl + (h - tp - pl) / 2, -(d - 0.04) / 2 - 0.007, F);
    }
    const m = new Mesh(mergeGeometries(parts), this.furnMat || (this.furnMat = lam("#ffffff", { vertexColors: true, roughness: 0.6 })));
    m.position.set(x, 0, z);
    m.rotation.y = rot;
    m.castShadow = m.receiveShadow = this.shadows;
    this.group.add(m);
    const sw = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (sw ? d : w) / 2, hd = (sw ? w : d) / 2;
    this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
    return m;
  }
  // Einbauküche an der Nordwand (seit 2.6, vorher ein heller Block): Sockel, Korpus, Fronten mit
  // Fugen und Stangengriffen, Schubladen, Spüle mit Becken und Armatur, Ceranfeld mit Backofen,
  // Hängeschränke mit Lichtleiste (nie vor einem Fenster) und Fliesenspiegel. Front zeigt nach +z.
  // Liefert die Mitte von Kochfeld und Spüle (für Töpfe und Geschirr). Niedrig: Block wie früher.
  kitchen(cx, len, { front = "#ebe8e1", top = "#3b3936", wood = false, sinkAt = 2, hobAt = 3 } = {}) {
    const zw = -this.d / 2, D = 0.6, H = 0.94, x0 = cx - len / 2, n = Math.max(1, Math.floor(len / 0.6));
    const uc = (i) => x0 + 0.3 + i * 0.6;
    const out = { top: H, hob: hobAt < n ? { x: uc(hobAt), z: zw + 0.3 } : null, sink: sinkAt < n ? { x: uc(sinkAt), z: zw + 0.32 } : null };
    this.colliders.push({ minX: x0, maxX: x0 + len, minZ: zw, maxZ: zw + D + 0.02 });
    if (!this.detail) {
      this.box(len, 0.9, D, front, cx, 0.45, zw + D / 2);
      this.box(len, 0.04, D + 0.02, top, cx, 0.92, zw + D / 2, { cast: false });
      return out;
    }
    const F = new Color(front), Cc = F.clone().multiplyScalar(0.5), P = new Color("#2a2a2a");
    const wood_ = [], steel = [], glassP = [], basin = [];
    const part = (list, bw, bh, bd, px, py, pz, col) => {
      const g = new BoxGeometry(bw, bh, bd).toNonIndexed();
      g.translate(px, py, pz);
      if (col) {
        g.deleteAttribute("uv");
        const k = g.attributes.position.count, ca = new Float32Array(k * 3);
        for (let i = 0; i < k; i++) ca.set([col.r, col.g, col.b], i * 3);
        g.setAttribute("color", new Float32BufferAttribute(ca, 3));
      }
      list.push(g);
    };
    const cyl = (list, r, h, px, py, pz, rx = 0, seg = 12) => {
      const g = new CylinderGeometry(r, r, h, seg).toNonIndexed();
      if (rx) g.rotateX(rx);
      g.translate(px, py, pz);
      list.push(g);
    };
    const fz = zw + D - 0.02; // Vorderkante Korpus
    const fr = (w, h, x, y) => part(wood_, w, h, 0.019, x, y, fz + 0.0095, F); // Front
    const bar = (w, x, y) => {
      part(steel, w, 0.012, 0.012, x, y, fz + 0.045);
      for (const s of [-1, 1]) part(steel, 0.01, 0.01, 0.028, x + s * (w / 2 - 0.02), y, fz + 0.03);
    };
    // Sockel (zurückgesetzt), Korpus (dunkler: Fugen wirken als Schattenlinien), Seitenwangen
    part(wood_, len - 0.02, 0.1, D - 0.1, cx, 0.05, zw + (D - 0.1) / 2 + 0.01, P);
    part(wood_, len, 0.8, D - 0.04, cx, 0.5, zw + (D - 0.04) / 2 + 0.01, Cc);
    for (const s of [-1, 1]) part(wood_, 0.019, 0.9, D, cx + s * (len / 2 - 0.0095), 0.45, zw + D / 2, F);
    const gp = 0.006, y0 = 0.1, y1 = 0.9;
    for (let i = 0; i < n; i++) {
      const x = uc(i), w = 0.6 - gp;
      if (i === hobAt) {
        // Backofen: Bedienleiste mit Knebeln, schwarze Glastür mit Griff, Schublade darunter
        part(steel, w, 0.09, 0.02, x, 0.85, fz + 0.01);
        for (const k of [-0.2, -0.12, 0.12, 0.2]) cyl(steel, 0.017, 0.02, x + k, 0.85, fz + 0.03, Math.PI / 2);
        part(glassP, w, 0.48, 0.02, x, 0.555, fz + 0.01);
        bar(w - 0.12, x, 0.765);
        fr(w, 0.19, x, y0 + 0.1);
        bar(0.32, x, y0 + 0.165);
      } else if (i === 0 && sinkAt !== 0) {
        // Schubladenschrank: drei Auszüge
        let yy = y1;
        for (const h of [0.18, 0.27, 0.35]) {
          const hh = h - gp;
          fr(w, hh, x, yy - h / 2);
          bar(0.32, x, yy - 0.05);
          yy -= h;
        }
      } else {
        fr(w, y1 - y0 - gp, x, (y0 + y1) / 2);
        bar(0.32, x, y1 - 0.06);
      }
    }
    // Passblende rechts
    const rest = len - n * 0.6;
    if (rest > 0.03) fr(rest - gp - 0.019, y1 - y0 - gp, x0 + n * 0.6 + (rest - 0.019) / 2, (y0 + y1) / 2);
    // Arbeitsplatte, an der Spüle ausgeschnitten
    const tops = [], tz = zw + (D + 0.02) / 2, td = D + 0.02, th = 0.04;
    const sk = out.sink;
    const seg = (a, b, za, zb) => b - a > 0.005 && zb - za > 0.005 && tops.push([b - a, za, zb, (a + b) / 2]);
    if (sk) {
      const a = sk.x - 0.24, b = sk.x + 0.24, za = zw + 0.12, zb = zw + 0.52;
      seg(x0, a, zw, zw + td);
      seg(b, x0 + len, zw, zw + td);
      seg(a, b, zw, za);
      seg(a, b, zb, zw + td);
      // Becken aus Edelstahl mit Rand und Ablauf, Armatur dahinter
      const by = H - 0.19, bw = 0.48, bd = 0.4, bz = (za + zb) / 2;
      part(basin, bw, 0.008, bd, sk.x, by, bz);
      for (const s of [-1, 1]) {
        part(basin, 0.008, 0.19, bd, sk.x + s * (bw / 2 - 0.004), by + 0.095, bz);
        part(basin, bw, 0.19, 0.008, sk.x, by + 0.095, bz + s * (bd / 2 - 0.004));
        part(steel, bw + 0.04, 0.004, 0.02, sk.x, H + 0.002, bz + s * (bd / 2 + 0.01));
        part(steel, 0.02, 0.004, bd + 0.04, sk.x + s * (bw / 2 + 0.01), H + 0.002, bz);
      }
      cyl(glassP, 0.03, 0.006, sk.x, by + 0.007, bz, 0, 16);
      const fx = sk.x, fz2 = zw + 0.07;
      cyl(steel, 0.026, 0.05, fx, H + 0.025, fz2, 0, 16);
      cyl(steel, 0.014, 0.3, fx, H + 0.2, fz2, 0, 12);
      cyl(steel, 0.013, 0.22, fx, H + 0.35, fz2 + 0.1, Math.PI / 2, 12);
      cyl(steel, 0.017, 0.05, fx, H + 0.33, fz2 + 0.2, 0, 12);
      part(steel, 0.012, 0.012, 0.09, fx + 0.035, H + 0.07, fz2 + 0.02);
    } else seg(x0, x0 + len, zw, zw + td);
    const topMat = this.kTop?.[top + wood] || ((this.kTop ||= {})[top + wood] = wood ? (() => {
      const t = pbrRepeat(pbrSet("wood", 256), len / 1.2, 0.5);
      return lam(top, { map: t.map, normalMap: t.normalMap, roughness: 0.5 });
    })() : lam(top, { roughness: 0.3 }));
    const tg = tops.map(([w, za, zb, x]) => new BoxGeometry(w, th, zb - za).translate(x, H - th / 2, (za + zb) / 2).toNonIndexed());
    const topMesh = new Mesh(mergeGeometries(tg), topMat);
    // Kochfeld: schwarzes Glas mit vier Kochzonen
    const hb = out.hob;
    if (hb) {
      part(glassP, 0.58, 0.006, 0.51, hb.x, H + 0.003, hb.z);
      const rings = [];
      for (const [dx, dz, r] of [[-0.14, 0.11, 0.1], [0.14, -0.11, 0.1], [-0.14, -0.11, 0.075], [0.14, 0.11, 0.075]]) {
        const g = new RingGeometry(r - 0.006, r, 32);
        g.rotateX(-Math.PI / 2);
        g.translate(hb.x + dx, H + 0.0065, hb.z + dz);
        rings.push(g);
      }
      const rm = new Mesh(mergeGeometries(rings), this.ringMat || (this.ringMat = new MeshBasicMaterial({ color: "#6d6a66" })));
      this.group.add(rm);
    }
    // Fenster über der Küche: Fliesen bis an den Rahmen, keine Fensterbank über der Arbeitsplatte
    // (dort stieß sonst die Armatur an), Vorhänge enden über dem Fenster-Unterrand
    const over = (this.windows || []).filter((w) => !w.gone && x0 < w.x + w.w / 2 + 0.25 && x0 + len > w.x - w.w / 2 - 0.25);
    let tileTop = 1.5;
    for (const w of over) {
      tileTop = Math.min(tileTop, w.bottom);
      if (w.sill) w.sill.visible = false;
      for (const c of w.curtains) {
        const g = c.geometry.parameters, top = c.position.y + g.height / 2, lo = w.bottom + 0.05;
        c.scale.y = (top - lo) / g.height;
        c.position.y = (top + lo) / 2;
      }
    }
    // Hängeschränke (Unterkante 1,5 m) mit Lichtleiste; über dem Kochfeld mit Dunstabzug
    const win = (a, b) => over.some((w) => a < w.x + w.w / 2 + 0.25 && b > w.x - w.w / 2 - 0.25);
    const tiles = [], light = [];
    const wy0 = 1.5, wh = 0.72, wd = 0.34;
    for (let i = 0; i <= n; i++) {
      const a = i < n ? x0 + i * 0.6 : x0 + n * 0.6, b = i < n ? a + 0.6 : x0 + len;
      if (b - a < 0.03) continue;
      const cab = !win(a, b) && i < n;
      // Fliesenspiegel bis unter die Schränke, sonst auf einer Linie mit dem Fenster-Unterrand
      tiles.push([a, b, cab ? wy0 : tileTop]);
      if (!cab) continue;
      const x = (a + b) / 2;
      part(wood_, 0.6, wh, wd - 0.02, x, wy0 + wh / 2, zw + (wd - 0.02) / 2, F.clone().multiplyScalar(0.8));
      part(wood_, 0.6 - gp, wh - gp, 0.019, x, wy0 + wh / 2, zw + wd - 0.0105, F);
      part(steel, 0.32, 0.012, 0.012, x, wy0 + 0.06, zw + wd + 0.025);
      for (const s of [-1, 1]) part(steel, 0.01, 0.01, 0.028, x + s * 0.14, wy0 + 0.06, zw + wd + 0.01);
      if (i === hobAt) part(steel, 0.6, 0.05, 0.42, x, wy0 - 0.025, zw + 0.21);
      else part(light, 0.5, 0.012, 0.03, x, wy0 - 0.006, zw + wd - 0.06);
    }
    const tileGeo = tiles.map(([a, b, yt]) => {
      const g = new PlaneGeometry(b - a, yt - H);
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * ((b - a) / 0.3), uv.getY(k) * ((yt - H) / 0.3));
      return g.translate((a + b) / 2, (H + yt) / 2, zw + 0.004);
    });
    const tileMesh = new Mesh(mergeGeometries(tileGeo), this.tileMat || (this.tileMat = lam("#ffffff", { map: subwayTiles(), roughness: 0.22 })));
    const meshes = [
      [wood_, this.furnMat || (this.furnMat = lam("#ffffff", { vertexColors: true, roughness: 0.6 }))],
      [steel, this.steelMat || (this.steelMat = metal("#c8cbce", { roughness: 0.3, metalness: 0.9 }))],
      [glassP, this.blackGlass || (this.blackGlass = lam("#0b0c0e", { roughness: 0.08, metalness: 0.2 }))],
      // Becken: gebürsteter, matterer Stahl (spiegelt sonst den hellen Himmel und wirkt weiß)
      [basin, this.basinMat || (this.basinMat = metal("#7d8186", { roughness: 0.55, metalness: 0.8 }))],
      [light, this.ledMat || (this.ledMat = new MeshBasicMaterial({ color: "#fff1d6" }))],
    ];
    for (const [list, mat] of meshes) {
      if (!list.length) continue;
      const m = new Mesh(mergeGeometries(list), mat);
      m.castShadow = m.receiveShadow = this.shadows;
      this.group.add(m);
    }
    topMesh.castShadow = topMesh.receiveShadow = this.shadows;
    tileMesh.receiveShadow = this.shadows;
    this.group.add(topMesh, tileMesh);
    // an der Wand belegt: keine Uhr und kein Bild in die Hängeschränke
    (this.wallItems ||= []).push({ x: cx, y: (H + wy0 + wh) / 2, w: len, h: wy0 + wh - H });
    return out;
  }
  // Kühlschrank mit Gefrierfach (seit 2.6): Edelstahltüren mit Stangengriffen, Fuge, Anzeige.
  // Front zeigt nach lokal +z (mit rot drehen).
  fridge(x, z, rot = 0, { w = 0.7, d = 0.68, h = 1.9 } = {}) {
    const sw = Math.abs(Math.sin(rot)) > 0.5;
    this.colliders.push({ minX: x - (sw ? d : w) / 2, maxX: x + (sw ? d : w) / 2, minZ: z - (sw ? w : d) / 2, maxZ: z + (sw ? w : d) / 2 });
    if (!this.detail) return this.box(sw ? d : w, h, sw ? w : d, "#dfe5ea", x, h / 2, z);
    const grp = new Group();
    const add = (geo, mat, px, py, pz) => {
      const m = new Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = m.receiveShadow = this.shadows;
      grp.add(m);
      return m;
    };
    const body = this.fridgeBody || (this.fridgeBody = metal("#9da1a5", { roughness: 0.45, metalness: 0.7 }));
    const door = this.fridgeDoor || (this.fridgeDoor = metal("#c3c6c9", { roughness: 0.32, metalness: 0.85 }));
    const steel = this.steelMat || (this.steelMat = metal("#c8cbce", { roughness: 0.3, metalness: 0.9 }));
    add(new BoxGeometry(w - 0.04, 0.06, d - 0.08), lam("#222222"), 0, 0.03, -0.02);
    add(new BoxGeometry(w, h - 0.06, d - 0.05), body, 0, 0.06 + (h - 0.06) / 2, -0.025);
    const fz = d / 2 - 0.025, lower = 0.68, gap = 0.012;
    add(new BoxGeometry(w - 0.006, lower - gap, 0.05), door, 0, 0.06 + (lower - gap) / 2, fz);
    const up = h - 0.06 - lower;
    add(new BoxGeometry(w - 0.006, up - 0.004, 0.05), door, 0, 0.06 + lower + (up - 0.004) / 2, fz);
    // Griffe links (Tür schlägt rechts an), oben lang nach unten, unten kurz nach oben
    for (const [hy, hl] of [[0.06 + lower + 0.32, 0.55], [0.06 + lower - 0.2, 0.3]]) {
      add(new CylinderGeometry(0.012, 0.012, hl, 10), steel, -w / 2 + 0.06, hy, fz + 0.06);
      for (const s of [-1, 1]) add(new BoxGeometry(0.014, 0.014, 0.04), steel, -w / 2 + 0.06, hy + s * (hl / 2 - 0.02), fz + 0.04);
    }
    // kleine Anzeige in der oberen Tür
    add(new BoxGeometry(0.12, 0.05, 0.004), this.blackGlass || (this.blackGlass = lam("#0b0c0e", { roughness: 0.08, metalness: 0.2 })), 0.12, 0.06 + lower + up * 0.78, fz + 0.027);
    add(new BoxGeometry(0.05, 0.022, 0.002), new MeshBasicMaterial({ color: "#7fd3ff" }), 0.12, 0.06 + lower + up * 0.78, fz + 0.03);
    grp.position.set(x, 0, z);
    grp.rotation.y = rot;
    this.group.add(grp);
    return grp;
  }
  // Trennwand: Aluminiumrahmen, unten geschlossen, oben Milchglas
  partition(len, h, x, z, { rot = 0, color = "#dfe6e8" } = {}) {
    if (!this.detail) return this.box(0.12, h, len, color, x, h / 2, z, { collide: true, rot });
    const grp = new Group();
    const fm = this.alu || (this.alu = metal("#b9c0c6", { roughness: 0.35, metalness: 0.8 }));
    const add = (m, px, py, pz) => {
      m.position.set(px, py, pz);
      m.castShadow = m.receiveShadow = this.shadows;
      grp.add(m);
    };
    add(new Mesh(new BoxGeometry(0.1, 1.0, len), lam(color, { roughness: 0.7 })), 0, 0.5, 0);
    const gm = this.frost || (this.frost = glass("#eef4f6", { opacity: 0.55, roughness: 0.35, metalness: 0.1, envMapIntensity: 0.6 }));
    const pane = new Mesh(new BoxGeometry(0.02, h - 1.06, len - 0.08), gm);
    pane.position.set(0, 1.0 + (h - 1.06) / 2, 0);
    grp.add(pane);
    for (const py of [1.0, h - 0.03]) add(new Mesh(new BoxGeometry(0.08, 0.06, len), fm), 0, py, 0);
    const posts = Math.max(2, Math.round(len / 1.3) + 1);
    for (let k = 0; k < posts; k++) add(new Mesh(new BoxGeometry(0.08, h, 0.06), fm), 0, h / 2, -len / 2 + 0.03 + ((len - 0.06) * k) / (posts - 1));
    grp.position.set(x, 0, z);
    grp.rotation.y = rot;
    this.group.add(grp);
    const sw = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (sw ? len : 0.12) / 2, hd = (sw ? 0.12 : len) / 2;
    this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
    return grp;
  }
  cyl(r, h, color, x, y, z, { collide = false, seg = 14 } = {}) {
    const m = new Mesh(new CylinderGeometry(r, r, h, seg), lam(color));
    m.position.set(x, y, z);
    m.castShadow = this.shadows;
    this.group.add(m);
    if (collide) this.colliders.push({ minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r });
    return m;
  }
  plane(tex, w, h, x, y, z, rot = 0, basic = true) {
    // Schilder und Tafeln an der Rückwand merken (dort hängt später keine Uhr)
    if (Math.abs(z + this.d / 2) < 0.2) (this.wallItems ||= []).push({ x, y, w, h });
    const m = new Mesh(new PlaneGeometry(w, h), basic ? new MeshBasicMaterial({ map: tex }) : lam("#ffffff", { map: tex }));
    m.position.set(x, y, z);
    m.rotation.y = rot;
    this.group.add(m);
    return m;
  }
  // Schild an der Nordwand
  sign(text, x, y = 2.7, w = 4) {
    // Fenster hinter dem Schild entfallen (sonst schauen Rahmen durch die Schrift)
    const h = w / 4;
    for (const win of this.windows || []) {
      if (win.gone || Math.abs(win.x - x) > (w + win.w) / 2 || win.y1 < y - h / 2 || win.y0 > y + h / 2) continue;
      win.gone = true;
      for (const m of win.parts) m.removeFromParent();
    }
    return this.plane(textTexture(text, { size: 52 }), w, h, x, y, -this.d / 2 + 0.02);
  }
  point(id, label, desc, x, z, actions = [], extra = {}) {
    this.points.push({ id, label, desc, x, z, actions, ...extra });
    const ring = new Mesh(new RingGeometry(0.55, 0.78, 28), new MeshBasicMaterial({ color: extra.exit ? "#9fc7ff" : "#e7c463", transparent: true, opacity: 0.7, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.03, z);
    this.group.add(ring);
    this.markers.push(ring);
  }
  person({ id, name, look, rank = 0, accent, x, z, ry = 0, sit = false, botId = null, scale = 1, info = null, bot = null }) {
    // Mitspieler drinnen wie draußen: Geschlecht und Alter aus den Spieldaten, festes Gesicht
    if (bot && !look) look = { ...lookFor(bot.id), gender: genderOf(bot.vorname), alter: bot.alter, ident: true };
    const m = makeHumanoid({ id: id || name, name, look: look || lookFor(id || name), rank, accent, shadows: this.shadows, scale, detail: this.detail });
    if (m.userData.tag) m.userData.tag.scale.multiplyScalar(0.62 / scale);
    m.position.set(x, 0, z);
    m.rotation.y = ry;
    m.userData.sit = sit;
    this.group.add(m);
    this.npcs.push({ mesh: m, botId, name, info });
    this.colliders.push({ minX: x - 0.35, maxX: x + 0.35, minZ: z - 0.35, maxZ: z + 0.35 });
    return m;
  }
  // Echtes Möbelstück (props.js, Poly Haven, CC0). fit = [Breite, Tiefe, Höhe] in Metern vor
  // dem Drehen; fehlende Maße wachsen wie das erste angegebene. Ohne Modelle (Niedrig): null.
  model(key, x, z, rot = 0, { fit = null, scale = 1, y = 0, collide = false } = {}) {
    if (!this.detail || !hasProp(key)) return null;
    const o = propObject(key, { cast: this.shadows, receive: this.shadows });
    const sz = propSize(key);
    if (fit) {
      const [fw, fd, fh] = fit;
      const k = fw ? fw / sz.w : fd ? fd / sz.d : fh / sz.h;
      o.scale.set(fw ? fw / sz.w : k, fh ? fh / sz.h : k, fd ? fd / sz.d : k);
    } else o.scale.setScalar(scale);
    o.position.set(x, y, z);
    o.rotation.y = rot;
    this.group.add(o);
    if (collide) {
      const turned = Math.abs(Math.sin(rot)) > 0.5;
      const w = sz.w * o.scale.x, d = sz.d * o.scale.z;
      const hw = (turned ? d : w) / 2, hd = (turned ? w : d) / 2;
      this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
    }
    return o;
  }
  // Möbel
  desk(x, z, rot = 0, color = "#b08458") {
    (this.desks ||= []).push({ x, z, rot });
    const c = Math.cos(rot), s = Math.sin(rot);
    // Klassenzimmer: zwei Schulbänke nebeneinander; sonst ein Büroschreibtisch aus Stahlblech
    if (this.deskKind === "schulbank" && this.detail && hasProp("schulbank")) {
      for (const dx of [-0.38, 0.38]) this.model("schulbank", x + dx * c, z - dx * s, rot, { fit: [0.74, 0.62, 0.77] });
      const sw = Math.abs(s) > 0.5;
      this.colliders.push({ minX: x - (sw ? 0.4 : 0.8), maxX: x + (sw ? 0.4 : 0.8), minZ: z - (sw ? 0.8 : 0.4), maxZ: z + (sw ? 0.8 : 0.4) });
      return;
    }
    if (this.model("buerotisch", x, z, rot, { fit: [1.6, 0.8, 0.78], collide: true })) return;
    this.box(1.6, 0.06, 0.8, color, x, 0.76, z, { collide: true, rot });
    for (const [dx, dz] of [[-0.72, -0.34], [0.72, -0.34], [-0.72, 0.34], [0.72, 0.34]]) {
      this.box(0.06, 0.74, 0.06, "#4a4a4a", x + dx * c + dz * s, 0.37, z - dx * s + dz * c, { cast: false });
    }
  }
  monitor(x, z, rot = 0) {
    this.box(0.6, 0.38, 0.05, "#1e2633", x, 1.05, z, { rot });
    this.box(0.08, 0.2, 0.08, "#333333", x, 0.86, z, { rot, cast: false });
  }
  chair(x, z, rot = 0, color = "#3b5b8a") {
    // echter Stuhl: Polsterstuhl, in Ämtern und Schule der Kunststoff-Schalenstuhl
    const kind = this.chairKind || "stuhl";
    if (this.model(kind, x, z, rot, { scale: kind === "schulstuhl" ? 0.92 : 1 })) return;
    this.box(0.46, 0.08, 0.46, color, x, 0.46, z, { rot });
    const bx = x - Math.sin(rot) * 0.21, bz = z - Math.cos(rot) * 0.21;
    this.box(0.46, 0.5, 0.06, color, bx, 0.74, bz, { rot });
    this.box(0.08, 0.44, 0.08, "#333333", x, 0.22, z, { cast: false });
  }
  // Zimmerpflanze: Topf, Erde und einzelne, schräg abstehende Blätter (keine grüne Kugel)
  plant(x, z, size = 1) {
    // echte Zimmerpflanze (Calathea, Anthurie oder Glückskastanie) im Tontopf
    if (this.detail && hasProp("topf") && hasProp("pflanze3")) {
      const R = rng(Math.round(x * 100 + z * 7) + 99);
      const ps = 1.75 * size;
      this.model("topf", x, z, R() * 6.28, { scale: ps });
      const kind = ["pflanze1", "pflanze2", "pflanze3", "pflanze3"][Math.floor(R() * 4)];
      const sc = { pflanze1: 1.9, pflanze2: 1.15, pflanze3: 1.75 }[kind] * size;
      this.model(kind, x, z, R() * 6.28, { scale: sc, y: propSize("topf").h * ps * 0.8 });
      this.colliders.push({ minX: x - 0.26, maxX: x + 0.26, minZ: z - 0.26, maxZ: z + 0.26 });
      return;
    }
    const pot = new Mesh(new CylinderGeometry(0.24 * size, 0.18 * size, 0.46 * size, 16), lam("#b4694a", { roughness: 0.8 }));
    pot.position.set(x, 0.23 * size, z);
    pot.castShadow = this.shadows;
    const soil = new Mesh(new CylinderGeometry(0.22 * size, 0.22 * size, 0.02, 16), lam("#3b2b20"));
    soil.position.set(x, 0.45 * size, z);
    this.group.add(pot, soil);
    this.colliders.push({ minX: x - 0.26, maxX: x + 0.26, minZ: z - 0.26, maxZ: z + 0.26 });
    const leafM = this.leafMat || (this.leafMat = lam("#3f7a3a", { roughness: 0.7 }));
    const R = rng(Math.round(x * 100 + z * 7));
    const n = this.detail ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.5, tilt = 0.35 + R() * 0.75, len = (0.38 + R() * 0.3) * size;
      const leaf = new Mesh(new SphereGeometry(0.5, 8, 6), leafM);
      leaf.scale.set(0.11 * size, len * 0.5, 0.025 * size);
      // Stiel im Topf, Blatt kippt nach außen
      leaf.position.set(x + Math.sin(a) * Math.sin(tilt) * len * 0.5, 0.46 * size + Math.cos(tilt) * len * 0.5, z + Math.cos(a) * Math.sin(tilt) * len * 0.5);
      leaf.rotation.set(tilt, a, 0, "YXZ"); // erst zur Seite a drehen, dann nach außen kippen
      leaf.castShadow = this.shadows;
      this.group.add(leaf);
    }
  }
  // gerahmtes Bild an einer Wand (nx: Wandnormale in x, 0 = Rückwand)
  picture(x, y, z, rotY, w = 0.9, h = 0.68, seed = 1) {
    const frame = new Mesh(new BoxGeometry(w + 0.08, h + 0.08, 0.04), lam("#3b2a1e", { roughness: 0.6 }));
    frame.position.set(x, y, z);
    frame.rotation.y = rotY;
    // Fotodruck hinter Glas (leicht glänzend) oder gemaltes Bild
    const photo = ROOM_PHOTO[ARTS[Math.abs(Math.round(seed)) % ARTS.length]];
    const art = new Mesh(new PlaneGeometry(w, h), lam("#ffffff", photo ? { map: photo, roughness: 0.35 } : { map: artTexture(seed), roughness: 0.85 }));
    art.position.set(x + Math.sin(rotY) * 0.021, y, z + Math.cos(rotY) * 0.021);
    art.rotation.y = rotY;
    this.group.add(frame, art);
  }
  // Stehlampe: leuchtet nachts (Schirm von innen), CityWorld stellt die Helligkeit ein
  floorLamp(x, z) {
    this.cyl(0.16, 0.03, "#2b2b2b", x, 0.015, z);
    this.cyl(0.018, 1.5, "#2b2b2b", x, 0.77, z);
    const shadeM = lam("#f1e6cf", { emissive: "#ffcf8a", emissiveIntensity: 0, side: DoubleSide });
    const shade = new Mesh(new CylinderGeometry(0.17, 0.24, 0.3, 18, 1, true), shadeM);
    shade.position.set(x, 1.62, z);
    this.group.add(shade);
    (this.lampMats ||= []).push(shadeM);
    this.colliders.push({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2 });
  }
  // Ladenregal (Gondel): Sockel, Rückwand, Seitenwangen, vier Böden je Seite mit Preisleisten
  // und gemischter Ware (Kartons, Flaschen, Dosen) – Ware als ein Mesh mit Vertex-Farben
  shelf(x, z, w, rot = 0, seed = 1) {
    const R = rng(seed);
    const g = new Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    const D = 0.62;
    const frameM = this.shelfFrame || (this.shelfFrame = metal("#d8dcdf", { roughness: 0.45, metalness: 0.35 }));
    const frame = [
      new BoxGeometry(w, 0.12, D).translate(0, 0.06, 0),
      new BoxGeometry(w, 1.92, 0.04).translate(0, 1.08, 0),
      new BoxGeometry(0.05, 2.04, D).translate(-w / 2, 1.02, 0),
      new BoxGeometry(0.05, 2.04, D).translate(w / 2, 1.02, 0),
      new BoxGeometry(w + 0.04, 0.05, D + 0.02).translate(0, 2.04, 0),
    ];
    const levels = [0.14, 0.6, 1.06, 1.52];
    const strips = [];
    for (const sd of [-1, 1])
      for (const ly of levels) {
        frame.push(new BoxGeometry(w - 0.06, 0.025, 0.28).translate(0, ly, sd * 0.165));
        strips.push(new BoxGeometry(w - 0.06, 0.05, 0.012).translate(0, ly - 0.012, sd * 0.31));
      }
    const fm = new Mesh(mergeGeometries(frame), frameM);
    fm.castShadow = this.shadows;
    fm.receiveShadow = this.shadows;
    const sm = new Mesh(mergeGeometries(strips), this.shelfStrip || (this.shelfStrip = lam("#f4d33a", { roughness: 0.5 })));
    g.add(fm, sm);
    // Ware: Reihen je Boden, mit Lücken; Farben aus einer Ladenpalette
    // gedämpfte Verpackungsfarben (vorher grelle UI-Farben: wirkte wie Farbrauschen)
    const pal = ["#b5483d", "#c9a23a", "#4f8a5b", "#3f6f9e", "#d9cfbd", "#8a5a3c", "#c47a3a", "#6b4f7a", "#e3ddd0", "#3e5266", "#9a3b3b", "#5f7d4a", "#c9b48a", "#7d8f99"];
    // Kartons: Oberseite heller, Seiten dunkler (liest sich als Körper statt Farbfleck)
    const shadeBox = (geo) => {
      const c = geo.attributes.color;
      for (let i = 0; i < c.count; i++) {
        const f = (i / 6) | 0, k = f === 2 ? 1.18 : f < 2 ? 0.78 : f === 3 ? 0.6 : 1;
        c.setXYZ(i, Math.min(1, c.getX(i) * k), Math.min(1, c.getY(i) * k), Math.min(1, c.getZ(i) * k));
      }
      return geo;
    };
    const items = [];
    const col = new Color();
    const tint = (geo, c) => {
      const n = geo.attributes.position.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        a[i * 3] = c.r;
        a[i * 3 + 1] = c.g;
        a[i * 3 + 2] = c.b;
      }
      geo.setAttribute("color", new Float32BufferAttribute(a, 3));
      if (geo.attributes.uv) geo.deleteAttribute("uv");
      return geo.index ? geo.toNonIndexed() : geo;
    };
    const lo = !this.detail;
    for (const sd of [-1, 1])
      for (const ly of levels) {
        let px = -w / 2 + 0.08;
        const kind = Math.floor(R() * 3); // je Boden eine Warengruppe: 0 Kartons, 1 Flaschen, 2 Dosen
        const base = pal[Math.floor(R() * pal.length)];
        while (px < w / 2 - 0.12) {
          if (R() < 0.08) {
            px += 0.14; // Lücke (schon verkauft)
            continue;
          }
          col.set(R() < 0.7 ? base : pal[Math.floor(R() * pal.length)]).multiplyScalar(0.82 + R() * 0.18);
          const zc = sd * (0.17 + (R() - 0.5) * 0.04);
          if (kind === 0) {
            const bw = 0.12 + R() * 0.08, bh = 0.18 + R() * 0.14;
            items.push(shadeBox(tint(new BoxGeometry(bw, bh, 0.2).translate(px + bw / 2, ly + 0.013 + bh / 2, zc), col)));
            px += bw + 0.015;
          } else if (kind === 1) {
            const bh = 0.24 + R() * 0.06;
            const body = new CylinderGeometry(0.038, 0.04, bh * 0.72, lo ? 6 : 10).translate(px + 0.04, ly + 0.013 + bh * 0.36, zc);
            const neck = new CylinderGeometry(0.014, 0.034, bh * 0.28, lo ? 5 : 8).translate(px + 0.04, ly + 0.013 + bh * 0.86, zc);
            items.push(tint(body, col), tint(neck, col.clone().multiplyScalar(0.7)));
            px += 0.095;
          } else {
            for (let k = 0; k < 2; k++) {
              const can = new CylinderGeometry(0.033, 0.033, 0.115, lo ? 6 : 10).translate(px + 0.035, ly + 0.013 + 0.058 + k * 0.118, zc);
              items.push(tint(can, col));
            }
            px += 0.078;
          }
        }
      }
    if (items.length) {
      const pm = new Mesh(mergeGeometries(items), this.wareMat || (this.wareMat = lam("#ffffff", { vertexColors: true, roughness: 0.55 })));
      pm.receiveShadow = this.shadows;
      g.add(pm);
    }
    this.group.add(g);
    const swp = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (swp ? D : w) / 2, hd = (swp ? w : D) / 2;
    this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  }
  // Bett wie echt (seit 2.7): Holzrahmen auf Füßen, gepolstertes Kopfteil, Matratze mit runden
  // Kanten, Bettdecke mit Falten, die über Seiten und Fußende hängt, aufgeplusterte Kissen und
  // eine Strickdecke am Fußende. Stoffe: Gewebefotos (Leinen, Samt, Strick) in der Bettfarbe.
  // Kopfende zeigt (bei rot = 0) nach −z, wie bisher.
  bed(x, z, rot = 0, color = "#5c7fb0", wide = 1.4) {
    const L = 2.1, W = wide, seg = this.detail ? 1 : 0.5;
    const g = new Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    const fab = (kind, c, rx, ry, extra = {}) => {
      const set = photoSet(kind);
      return lam(c, { ...(set ? pbrRepeat(set, rx, ry) : {}), roughness: 1, ...extra });
    };
    const add = (geo, mat, px, py, pz, cast = true) => {
      const m = new Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.castShadow = cast && this.shadows;
      m.receiveShadow = this.shadows;
      g.add(m);
      return m;
    };
    const legH = 0.07, frameH = 0.26, matH = 0.22;
    const frameTop = legH + frameH, top = frameTop + matH;
    // Rahmen und Füße
    const wood = photoSet("boden_eiche");
    const woodMat = lam(wood ? "#b7a089" : "#7a5a3a", { ...(wood ? pbrRepeat(wood, (W + 0.08) / 1.5, L / 1.5) : {}), roughness: 1 });
    add(new RoundedBoxGeometry(W + 0.08, frameH, L, 2, 0.025), woodMat, 0, legH + frameH / 2, 0.02);
    const legMat = lam("#2a2522", { roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new CylinderGeometry(0.025, 0.02, legH, 8), legMat, sx * (W / 2 - 0.02), legH / 2, 0.02 + sz * (L / 2 - 0.05), false);
    // Kopfteil: Samt, gepolstert
    const head = new Color(color).lerp(new Color("#8c867e"), 0.65).getStyle();
    add(new RoundedBoxGeometry(W + 0.14, 1.0, 0.1, 3, 0.045), fab("stoff_samt", head, (W + 0.14) / 0.5 / 2, 1 / 0.5 / 2), 0, 0.55, -L / 2 - 0.03);
    // Matratze mit Laken
    add(new RoundedBoxGeometry(W - 0.04, matH, L - 0.06, 3, 0.06), fab("stoff_leinen", "#f2efe9", 1, 1), 0, frameTop + matH / 2, 0.02, false);
    // Kissen (zwei ab 1,3 m Breite), leicht ans Kopfteil gelehnt
    const pillowMat = fab("stoff_leinen", "#fbfaf7", 1, 1);
    const pn = W >= 1.3 ? 2 : 1, pw = Math.min(0.66, (W - 0.12) / pn - 0.04);
    for (let i = 0; i < pn; i++) {
      const pm = add(pillowGeometry(pw, 0.17, 0.44, seg), pillowMat, (i - (pn - 1) / 2) * (pw + 0.05), top + 0.075, -L / 2 + 0.3);
      pm.rotation.x = 0.32;
      pm.rotation.z = (i - (pn - 1) / 2) * 0.05;
    }
    // Bettdecke
    const duvet = duvetGeometry(W - 0.02, L, top, -L / 2 + 0.6, L / 2 + 0.02, Math.min(0.32, top - 0.2), seg, hash(Math.round(x * 7 + z * 13)));
    add(duvet, fab("stoff_leinen", color, duvet.userData.u / 0.35, duvet.userData.v / 0.35, { side: DoubleSide }), 0, 0, 0.02);
    // Strickdecke quer am Fußende
    const throwC = new Color(color).lerp(new Color("#e8dfd2"), 0.55).getStyle();
    const thr = duvetGeometry(W + 0.1, L, top + 0.058, L / 2 - 0.68, L / 2 - 0.22, 0.2, seg * 0.6, hash(Math.round(x * 5 - z * 3)), { foot: false, head: 0.02, thick: 0.012, rr: 0.05 });
    add(thr, fab("stoff_strick", throwC, thr.userData.u / 0.4, thr.userData.v / 0.4, { side: DoubleSide }), 0, 0, 0.02, false);
    this.group.add(g);
    const sw = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (sw ? L : W + 0.2) / 2, hd = (sw ? W + 0.2 : L) / 2;
    this.colliders.push({ minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd });
  }
  sofa(x, z, rot = 0, color = "#6b7a8f") {
    (this.sofas ||= []).push({ x, z, rot });
    // echtes Sofa: Chesterfield-Leder, in Altbau und Villa das helle Stilsofa
    if (this.model(this.sofaKind || "sofa2", x, z, rot, { fit: [2.1] })) {
      const sw = Math.abs(Math.sin(rot)) > 0.5;
      this.colliders.push({ minX: x - (sw ? 0.48 : 1.1), maxX: x + (sw ? 0.48 : 1.1), minZ: z - (sw ? 1.1 : 0.48), maxZ: z + (sw ? 1.1 : 0.48) });
      return;
    }
    this.box(2.2, 0.45, 0.9, color, x, 0.25, z, { collide: true, rot });
    this.box(2.2, 0.55, 0.22, color, x - Math.sin(rot) * 0.4, 0.7, z - Math.cos(rot) * 0.4, { rot });
  }
}

// Gemeinsame Interaktions-Helfer
const A = (id, arg) => (arg === undefined ? [id] : [id, arg]);

function jobcenter(r, ctx) {
  const { g } = ctx;
  r.sign("JOBCENTER KESSELBACH · EMPFANG", -4, 3.0, 6);
  // Nummernanzeige
  r.plane(screenTexture(["AUFRUF  117", "→ SCHALTER 2"], { size: 52 }), 3, 1.5, 6, 2.6, -r.d / 2 + 0.03);
  // Wartebereich
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) r.chair(-9 + i * 1.2, 1 + row * 1.6, Math.PI, "#3b5b8a");
  // Schalter
  for (let i = 0; i < 3; i++) {
    const x = 1 + i * 4;
    r.counter(3, 1.1, 0.7, "#d8dde3", x, -4, { top: "#9aa4ad", rot: Math.PI });
    r.box(3, 0.6, 0.06, "#bcd6ea", x, 1.45, -4.3, { mat: lam("#bcd6ea", { transparent: true, opacity: 0.45 }) });
    r.monitor(x, -4.25, 0);
    r.chair(x, -5.2, 0, "#555555");
    r.plane(textTexture(`SCHALTER ${i + 1}`, { size: 56 }), 1.6, 0.4, x, 2.1, -4.32);
  }
  r.box(0.7, 1.4, 0.5, "#e0e4e8", -3.5, 0.7, 5.6, { collide: true });
  r.plane(screenTexture(["NUMMER", "ZIEHEN"], { size: 48, bg: "#123a2a", fg: "#8ff0b5" }), 0.5, 0.3, -3.5, 1.15, 5.86);
  r.box(0.2, 2.6, 2.2, "#7a8696", r.w / 2 - 0.2, 1.3, -3, { cast: false });
  r.plane(textTexture("ZIMMER 1.08", { size: 50 }), 1.4, 0.35, r.w / 2 - 0.32, 2.4, -3, -Math.PI / 2);
  r.plane(posterTexture("Rechte und Pflichten", "§ 60 SGB I", "#3f63a8"), 1.2, 1.7, -r.w / 2 + 0.03, 1.8, -2, Math.PI / 2, false);
  r.plane(posterTexture("Stellen­angebote", "Aushang", "#e3b24f"), 1.2, 1.7, -r.w / 2 + 0.03, 1.8, 2.4, Math.PI / 2, false);
  r.plant(-r.w / 2 + 0.8, -r.d / 2 + 0.8);
  r.plant(r.w / 2 - 0.8, r.d / 2 - 2);
  // Personal: Nadine Vogt, wenn sie Sachbearbeiterin ist
  const nv = g.bots.find((b) => b.jobcenter && b.rank === 3 && b.blockedUntil <= g.day);
  if (nv) r.person({ id: nv.id, name: `${nv.vorname} ${nv.nachname}`, rank: 3, accent: nv.color, x: 1, z: -5.2, ry: 0, sit: true, botId: nv.id, bot: nv });
  else r.person({ id: "sb1", name: "Sachbearbeitung", rank: 3, x: 1, z: -5.2, ry: 0, sit: true, info: "Bitte ziehen Sie eine Nummer." });
  r.person({ id: "sb2", name: "Leistungsabteilung", rank: 3, x: 5, z: -5.2, ry: 0, sit: true, info: "Weiterbewilligung und Widersprüche hier." });
  // Wartende Mitspieler
  ctx.waiting.slice(0, 4).forEach((b, i) => r.person({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: b.rank, accent: b.color, x: -9 + (i % 3) * 2.4, z: 1 + Math.floor(i / 3) * 1.6, ry: Math.PI, sit: true, botId: b.id, bot: b }));
  if (g.player.rank === 3) {
    r.desk(9, 3, 0);
    r.monitor(9, 2.8);
    r.point("schreibtisch", "Dein Schreibtisch", "Aktenstapel und Beratung", 9, 4.2, [A("sb_beratung"), A("sb_ueberstunden")], { nav: { label: "Aktenstapel öffnen", tab: "amt" } });
  }
  r.point("nummer", "Wartenummer ziehen", "Ohne Nummer geht hier gar nichts.", -3.5, 4.6, [], { kind: "ticket" });
  r.point("schalter1", "Schalter 1 · Antragsannahme", "Anträge abgeben, Unterlagen nachreichen", 1, -2.9, [A("bg_nachreichen"), A("jc_wba_nachreichen"), A("jc_vm")], { nav: { label: "Bürgergeld-Antrag ausfüllen", form: true } });
  r.point("schalter2", "Schalter 2 · Leistungsabteilung", "Weiterbewilligung, Widerspruch, Befreiungen", 5, -2.9, [A("jc_wba"), A("jc_widerspruch", "ablehnung"), A("jc_widerspruch", "sanktion"), A("jc_rundfunk")], { nav: { label: "Jobcenter-Bereich", tab: "amt" } });
  r.point("zimmer", "Zimmer 1.08 · Termin", "Hier finden deine Jobcenter-Termine statt.", r.w / 2 - 1.3, -3, [A("jc_termin")]);
  r.point("aushang", "Stellenaushang", "Minijobs, Praktika, Stellen im Jobcenter", -r.w / 2 + 1.2, 2.4, [A("minijob_suchen"), A("bewerbung"), A("bewerbung_sb")]);
}

// freie Fläche für ein Objekt (w × d) suchen: keine Möbel, keine Ringe, Türgasse frei
function freeRect(r, w, d, cands) {
  const m = 0.45;
  for (const [x, z] of cands) {
    if (Math.abs(x) + w / 2 > r.w / 2 - 0.3 || Math.abs(z) + d / 2 > r.d / 2 - 0.3) continue;
    if (Math.abs(x) < w / 2 + 0.9 && z > r.d / 2 - 2.6) continue; // Türgasse
    const hit = r.colliders.some((c) => x + w / 2 + m > c.minX && x - w / 2 - m < c.maxX && z + d / 2 + m > c.minZ && z - d / 2 - m < c.maxZ);
    const near = r.points.some((q) => Math.hypot(q.x - x, q.z - z) < Math.max(w, d) / 2 + 0.9);
    if (!hit && !near) return [x, z];
  }
  return null;
}
function climbCorner(r) {
  const W = 1.5, D = 1.2;
  const cands = [];
  for (let gx = -r.w / 2 + 1.2; gx <= r.w / 2 - 1.2; gx += 0.5) for (let gz = -r.d / 2 + 1.2; gz <= r.d / 2 - 1.2; gz += 0.5) cands.push([gx, gz]);
  cands.sort((a, b) => Math.hypot(a[0], a[1] - 0.5) - Math.hypot(b[0], b[1] - 0.5));
  const pos = freeRect(r, W, D, cands);
  if (!pos) return;
  const [x, z] = pos;
  // Spielmatte, Treppe aus Schaumstoffblöcken, kleine Rutsche, Bogen
  r.box(W + 0.4, 0.04, D + 0.4, "#5aa6d6", x, 0.02, z, { cast: false });
  const C = ["#f2c14e", "#e2584f", "#4fb38a", "#7a6ad8"];
  [[0.42, 0.18], [0.42, 0.36], [0.42, 0.54]].forEach(([s, h], i) => r.box(s, h, 0.5, C[i], x - 0.45 + i * 0.36, h / 2, z - 0.25));
  const slide = r.box(0.46, 0.05, 1.0, C[3], x + 0.62, 0.3, z + 0.05, {});
  slide.rotation.x = -0.52;
  r.box(0.5, 0.56, 0.5, C[0], x + 0.62, 0.28, z - 0.62);
  r.point("klettern", "Kletter-Parcours", "Laufen und klettern üben – Schritt für Schritt", x, z + D / 2 + 0.45, [A("laufen_lernen"), A("sprechen_lernen"), A("spielen")]);
}
function home(r, ctx) {
  const { g } = ctx;
  const p = g.player;
  const hid = p.housing;
  const label = HOUSING[hid]?.name || "Zuhause";
  const big = ["altbau", "penthouse", "villa", "etw"].includes(hid);
  if (hid === "notunterkunft") {
    for (let i = 0; i < 3; i++) {
      const x = -r.w / 2 + 1.6 + i * 2.6;
      r.bed(x, -r.d / 2 + 1.4, 0, "#6d7a6a", 1);
      r.box(1, 0.08, 2, "#6b6b6b", x, 1.6, -r.d / 2 + 1.4, { cast: false });
      r.box(0.9, 0.16, 1.9, "#7c8a77", x, 1.72, -r.d / 2 + 1.4, { cast: false });
      // Stahlrohr-Gestell: vier Eckpfosten, Absturzsicherung oben, Leiter am Fußende
      for (const [px, pz] of [[-0.48, -1.0], [0.48, -1.0], [-0.48, 1.0], [0.48, 1.0]]) r.box(0.05, 1.95, 0.05, "#5d6066", x + px, 0.975, -r.d / 2 + 1.4 + pz, { cast: false });
      r.box(0.04, 0.04, 1.3, "#5d6066", x + 0.48, 2.0, -r.d / 2 + 1.1, { cast: false });
      for (let k = 0; k < 4; k++) r.box(0.36, 0.03, 0.03, "#5d6066", x + 0.2, 0.55 + k * 0.34, -r.d / 2 + 2.42, { cast: false });
    }
    for (let i = 0; i < 4; i++) r.box(0.6, 1.9, 0.5, "#8b97a3", r.w / 2 - 0.5, 0.95, -2 + i * 0.65, { collide: true });
    r.person({ id: "bewohner1", name: "Mitbewohner", x: 2, z: 0.5, ry: -1, info: "„Pass auf deine Sachen auf.“" });
    r.person({ id: "sozial", name: "Sozialarbeit", rank: 2, x: -2.5, z: 1.6, ry: 2.5, info: "„Hast du schon Bürgergeld beantragt? Das Jobcenter ist zwei Straßen weiter.“" });
    r.point("bett", "Dein Bett", "Schlafen beendet den Tag", -r.w / 2 + 1.6, -r.d / 2 + 2.9, [], { nav: { label: "Schlafen · Tag beenden", sleep: true } });
    r.point("spind", "Spind", "Deine Habseligkeiten", r.w / 2 - 1.5, -1, [A("essen", "kochen"), A("akt", "meditation")], { nav: { label: "Leben verwalten", tab: "leben" } });
    // Gemeinschafts-PC mit eigenem Benutzerkonto
    // Sitzseite des Tisches zeigt nach −x (dort steht der Stuhl)
    r.desk(3.3, 2.6, -Math.PI / 2, "#9a8c78");
    r.box(0.5, 0.03, 0.36, "#2b2f36", 3.3, 0.81, 2.6, { cast: false });
    r.plane(screenTexture(["Anmelden", "••••••••"], { size: 40 }), 0.46, 0.28, 3.15, 0.98, 2.6, -Math.PI / 2);
    r.chair(2.5, 2.6, Math.PI / 2, "#444444");
    r.point("laptop", "Gemeinschafts-PC", "Dein Konto: E-Mails, Online-Banking, Jobcenter-Portal, Klipp", 2.2, 2.6, [A("bewerbung")], { nav: { label: "Laptop öffnen", laptop: true } });
  } else {
    r.bed(-r.w / 2 + 1.6, -r.d / 2 + 1.5, 0, big ? "#8a3b4a" : "#5c7fb0", big ? 1.8 : 1.4);
    // Nachttisch mit Wecker (seit 2.5 echtes Modell; ohne Modelle ein Holzkasten)
    const nx = -r.w / 2 + 0.4 + (big ? 2.9 : 2.6);
    if (r.model("nachttisch", nx, -r.d / 2 + 0.3, 0, { fit: [0.5, 0, 0], collide: true })) {
      const ny = propSize("nachttisch").h * (0.5 / propSize("nachttisch").w);
      r.model("wecker", nx - 0.08, -r.d / 2 + 0.3, 0.35, { y: ny });
      r.model("bilderrahmen", nx + 0.13, -r.d / 2 + 0.24, Math.PI / 2 - 0.35, { scale: 0.9, y: ny });
    } else r.box(0.5, 0.5, 0.45, "#7a5a3a", nx, 0.25, -r.d / 2 + 0.5, { collide: true });
    // Einbauküche mit Kühlschrank (seit 2.6 mit Fronten, Spüle, Kochfeld, Hängeschränken;
    // große Wohnungen: dunkle Fronten und Holzplatte)
    const kit = r.kitchen(r.w / 2 - 1.6, 2.6, big ? { front: "#3f4a55", top: "#b98d5f", wood: true } : {});
    r.fridge(r.w / 2 - 0.45, -r.d / 2 + 1.4, -Math.PI / 2);
    // Arbeitsplatte (seit 2.5): Schneidebrett mit Zwiebel, Holzschüssel mit Äpfeln, Kochtopf (auf dem Kochfeld)
    {
      const ky = kit.top, kz = -r.d / 2 + 0.4;
      if (r.model("schneidebrett", r.w / 2 - 2.45, kz + 0.04, 0.12, { y: ky })) r.model("zwiebel", r.w / 2 - 2.35, kz + 0.06, 1, { y: ky + 0.02 });
      if (r.model("schuessel", r.w / 2 - 1.85, kz - 0.02, 0, { y: ky }))
        for (const [ax, az] of [[-0.05, -0.03], [0.05, -0.02], [0, 0.05]]) r.model("apfel", r.w / 2 - 1.85 + ax, kz - 0.02 + az, ax * 30, { scale: 0.9, y: ky + 0.03 });
      if (kit.hob) r.model("kochtopf", kit.hob.x - 0.14, kit.hob.z + 0.11, 0.5, { y: ky + 0.006 });
      // seit 2.6: Wasserkocher hinten links auf der Platte, Mikrowelle oben auf dem Kühlschrank
      r.model("wasserkocher", r.w / 2 - 2.76, -r.d / 2 + 0.17, 0.5, { y: ky });
      r.model("mikrowelle", r.w / 2 - 0.47, -r.d / 2 + 1.4, -Math.PI / 2, { fit: [0.5], y: 1.9 });
    }
    // Schreibtisch mit Laptop
    r.desk(-r.w / 2 + 1.2, 0.8, Math.PI / 2);
    r.box(0.5, 0.03, 0.36, "#2b2f36", -r.w / 2 + 1.2, 0.81, 0.8, { cast: false });
    r.plane(screenTexture(["Online-Banking", "Bewerbungen"], { size: 36 }), 0.46, 0.28, -r.w / 2 + 1.07, 0.98, 0.8, Math.PI / 2);
    r.chair(-r.w / 2 + 2, 0.8, -Math.PI / 2, "#444444");
    // Sofa und Fernseher
    // Sofa und Fernseher seitlich (die Gasse von der Tür in den Raum bleibt frei)
    r.sofa(1.75, r.d / 2 - 2.2, Math.PI, big ? "#7b5ea7" : "#6b7a8f");
    // Lowboard (Fronten zum Sofa) mit 55-Zoll-Fernseher darauf
    r.counter(1.9, 0.5, 0.45, "#4c3b2d", 1.75, -0.2, { rot: Math.PI, top: "#3a2d22" });
    r.tv(1.75, 0.5, -0.24);
    // Spielkonsole und Controller auf dem Fernsehtisch (seit 2.5; passt zum „Zocken“ am Sofa)
    if (r.model("konsole", 2.32, -0.16, 0, { scale: 0.75, y: 0.5 })) r.model("controller", 1.15, -0.12, 0.4, { scale: 0.45, y: 0.5 });
    if (big) {
      r.rug(4, 2.6, 1, r.d / 2 - 3.6, "#7a3b3b", { classic: true });
      r.plant(r.w / 2 - 0.8, r.d / 2 - 1.5);
      if (hid === "villa") {
        r.box(2.2, 1.2, 0.6, "#8a8070", -r.w / 2 + 0.35, 0.6, r.d / 2 - 3, { collide: true });
        r.box(1.4, 0.5, 0.2, "#ff9a3c", -r.w / 2 + 0.66, 0.4, r.d / 2 - 3, { mat: lam("#ff9a3c", { emissive: "#ff7a1c", emissiveIntensity: 0.8 }) });
      }
    }
    // Post-Ablage neben der Tür: Beistelltischchen mit Briefen (ohne Modelle: roter Briefkasten)
    if (r.model("beistell", -1.6, r.d / 2 - 0.3, Math.PI, { collide: true })) {
      const ty = propSize("beistell").h;
      ["#f4f1e8", "#e3ebf3", "#f1e2c8"].forEach((c, i) => r.box(0.24, 0.006, 0.16, c, -1.6 + (i - 1) * 0.04, ty + 0.004 + i * 0.007, r.d / 2 - 0.3 + (i - 1) * 0.02, { cast: false, rot: (i - 1) * 0.35 }));
    } else r.box(0.5, 0.9, 0.3, "#c0392b", -1.6, 0.45, r.d / 2 - 0.35, { collide: true });
    // Wohnlichkeit: Teppich in der Sofa-Ecke, Pflanze, Bilder, Stehlampe
    if (!big && r.detail) r.rug(3.0, 2.3, 1.75, r.d / 2 - 3.25, "#7d6f5f");
    if (r.detail) {
      r.plant(r.w / 2 - 0.5, 0.9);
      r.floorLamp(3.15, r.d / 2 - 2.5);
      r.picture(-r.w / 2 + 0.02, 1.85, 0.8, Math.PI / 2, 0.9, 0.68, 11);
      r.picture(r.w / 2 - 0.02, 1.8, r.d / 2 - 2.4, -Math.PI / 2, 1.1, 0.75, 23);
    }
    r.point("bett", "Bett", "Schlafen beendet den Tag", -r.w / 2 + 1.6, -r.d / 2 + 3.1, [], { nav: { label: "Schlafen · Tag beenden", sleep: true } });
    r.point("kueche", `Küche · ${plural(p.vorrat, "Mahlzeit", "Mahlzeiten")} im Vorrat`, "Kochen oder bestellen", r.w / 2 - 1.6, -r.d / 2 + 1.6, [A("essen", "kochen"), A("essen", "liefer")], { nav: { label: "Essen und Vorrat", tab: "leben", sub: "essen" } });
    r.point("laptop", "Laptop", "E-Mails, Online-Banking, Jobcenter-Portal, Klipp Studio", -r.w / 2 + 2.4, 0.8, [A("bewerbung"), A("social_post", "sachlich"), A("lotto")], { nav: { label: "Laptop öffnen", laptop: true } });
    r.point("sofa", "Sofa", "Abschalten", 1.75, r.d / 2 - 3.5, [A("hobby", "gaming"), A("akt", "meditation"), A("hobby", "gitarre")]);
  }
  // Kleinkinder: Kletter-Parcours aus Schaumstoff auf freier Fläche (Lebensaufgabe „laufen und klettern“)
  if ((p.alter ?? 30) < 6) climbCorner(r);
  const unread = g.mail.filter((m) => !m.read).length;
  r.point("post", `Briefkasten · ${unread} ungelesen`, "Behördenbriefe, Rechnungen, Bescheide", -1.6, r.d / 2 - 1.1, [], { nav: { label: "Post öffnen", tab: "post" } });
  if (p.partner?.zusammen) r.person({ id: "partner", name: p.partner.name, look: partnerLook(p.partner), x: 2.2, z: r.d / 2 - 2.4, ry: Math.PI, sit: true, info: "partner" });
  if (p.kinder) r.person({ id: "kind", name: p.bgId === "eltern" ? "Mia" : "Kind", look: kidLook(p, p.bgId === "eltern" ? "w" : null), x: -0.5, z: 1.2, ry: 0.6, info: "kind" });
  petAtHome(r, p, 0.2, r.d / 2 - 2.2);
  r.label = label;
}

function rathaus(r, ctx) {
  const { g } = ctx;
  r.sign("RATSSAAL DER STADT KESSELBACH", 0, 3.0, 7);
  // Hufeisen-Tische
  for (let i = -3; i <= 3; i++) {
    r.counter(1.4, 0.75, 0.7, "#8a6a4a", i * 1.5, 0, { top: "#5e4128" });
    r.chair(i * 1.5, 0.9, Math.PI, "#7a2e2e");
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    r.counter(1.4, 0.75, 0.7, "#8a6a4a", s * 6, -2 - i * 1.5, { top: "#5e4128", rot: s * Math.PI / 2 });
    r.chair(s * 6.9, -2 - i * 1.5, s > 0 ? -Math.PI / 2 : Math.PI / 2, "#7a2e2e");
  }
  // Pult des Stadtoberhaupts
  r.counter(3.2, 1, 0.8, "#6b4e33", 0, -r.d / 2 + 1.6, { top: "#4a3220", rot: Math.PI });
  r.box(0.06, 2.4, 0.06, "#d9d9d9", -2.4, 1.2, -r.d / 2 + 1);
  r.plane(textTexture("Kesselbach", { size: 40, bg: "#e7c463", fg: "#171204" }), 0.9, 0.55, -2.0, 2.1, -r.d / 2 + 1, 0, true);
  const bmId = g.nation.buergermeisterId;
  const bm = bmId && bmId !== "p" ? g.bots.find((b) => b.id === bmId) : null;
  if (bm) r.person({ id: bm.id, name: `${bm.titel ? bm.titel + " " : ""}${bm.vorname} ${bm.nachname}`, rank: 5, accent: bm.color, x: 0, z: -r.d / 2 + 0.8, ry: 0, botId: bm.id, bot: bm });
  ctx.byRank(4).slice(0, 4).forEach((b, i) => r.person({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: 4, accent: b.color, x: -6.9 + (i % 2) * 13.8, z: -2 - Math.floor(i / 2) * 1.5, ry: i % 2 ? -Math.PI / 2 : Math.PI / 2, sit: true, botId: b.id, bot: b }));
  r.plant(-r.w / 2 + 0.8, r.d / 2 - 1.2);
  r.plant(r.w / 2 - 0.8, r.d / 2 - 1.2);
  r.point("rat", "Ratssitzung", "Tagesordnung und Abstimmungen", 0, 1.8, [A("sr_sprechstunde"), A("sr_presse")], { nav: { label: "Tagesordnung öffnen", tab: "amt" } });
  r.point("buero", "Büro des Stadtoberhaupts", "Stadtkasse, Projekte, Bürgerversammlung", 2.6, -r.d / 2 + 2.6, [A("bm_versammlung"), A("bm_einweihung"), A("bm_investor")], { nav: { label: "Rathaus-Cockpit", tab: "amt" } });
  r.point("praktikum", "Praktikantenplatz", "Aufgaben der Büroleitung", -8, 4, [A("pr_kaffee")], { nav: { label: "Aufgabenboard", tab: "amt" } });
  r.desk(-8, 2.6, 0);
  r.monitor(-8, 2.4);
}

function plenum(r, ctx) {
  const { g, seats } = ctx;
  r.sign("DEUTSCHER BUNDESTAG · PLENARSAAL", 0, 3.4, 8);
  // Halbrund mit Sitzen in Parteifarben (nach Sitzverteilung)
  const order = Object.keys(seats).sort((a, b) => ["NB", "LR", "VdM", "OL", "SU"].indexOf(a) - ["NB", "LR", "VdM", "OL", "SU"].indexOf(b));
  const total = order.reduce((s, k) => s + seats[k], 0) || 1;
  const rows = 5, perRow = [12, 15, 18, 21, 24];
  const all = perRow.reduce((s, n) => s + n, 0);
  const colorAt = (k) => {
    let acc = 0;
    for (const p of order) {
      acc += seats[p] / total;
      if (k <= acc) return PARTIES[p].color;
    }
    return "#888888";
  };
  let idx = 0;
  for (let row = 0; row < rows; row++) {
    const rad = 4 + row * 1.5;
    for (let i = 0; i < perRow[row]; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / (perRow[row] - 1));
      const sx = -Math.cos(a) * rad, sz = -2 + Math.sin(a) * rad * 0.62;
      const color = colorAt((idx + 0.5) / all);
      idx++;
      // ansteigende Sitzreihen, Sitze zum Rednerpult gedreht
      const rot = Math.atan2(-sx, -2 - sz - 6);
      const base = row * 0.26;
      if (row) r.box(0.95, base, 1.05, "#2c3546", sx, base / 2, sz, { cast: false, rot });
      r.box(0.56, 0.4, 0.5, color, sx, base + 0.2, sz, { cast: false, rot });
      r.box(0.56, 0.52, 0.1, color, sx - Math.sin(rot) * 0.26, base + 0.62, sz - Math.cos(rot) * 0.26, { cast: false, rot });
    }
  }
  r.colliders.push({ minX: -10.6, maxX: 10.6, minZ: -1.8, maxZ: 4.8 });
  // Präsidium und Rednerpult
  r.counter(6, 1.3, 1, "#6b4e33", 0, -r.d / 2 + 1.4, { top: "#4a3220", rot: Math.PI });
  r.box(1.1, 1.2, 0.7, "#4b3a2a", 0, 0.6, -r.d / 2 + 3.2, { collide: true });
  r.plane(textTexture("Bundestag", { size: 44, bg: "#1d2a44" }), 1, 0.3, 0, 1.1, -r.d / 2 + 3.56);
  r.box(0.1, 4, 6, "#e7c463", -r.w / 2 + 0.25, 2, -4, { cast: false });
  r.person({ id: "praesidium", name: "Sitzungsleitung", rank: 6, x: 0, z: -r.d / 2 + 0.7, ry: 0, info: "„Das Wort hat die nächste Rednerin bzw. der nächste Redner.“" });
  ctx.byRank(6, 8).slice(0, 5).forEach((b, i) => {
    // Abgeordnete hinter dem Halbrund: auf eigenen Stühlen (nicht in der Luft)
    r.chair(-5 + i * 2.5, 5 + (i % 2) * 1.2, Math.PI, "#2c3546");
    r.person({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: b.rank, accent: b.color, x: -5 + i * 2.5, z: 5 + (i % 2) * 1.2, ry: Math.PI, sit: true, botId: b.id, bot: b });
  });
  r.point("pult", "Rednerpult", "Eine Rede halten", 0, -r.d / 2 + 4.4, [A("mdb_rede"), A("ka_erklaerung"), A("pr_rede")], { nav: { label: "Abstimmungen", tab: "staat", sub: "gesetze" } });
  r.point("tribuene", g.player.rank >= 6 ? "Dein Platz im Plenum" : "Besuchertribüne", g.player.rank >= 6 ? "Abstimmen, Ausschussarbeit" : "Hier siehst du der Demokratie bei der Arbeit zu.", -r.w / 2 + 2, r.d / 2 - 3.5, [A("mdb_ausschuss")], { nav: { label: "Gesetze und Abstimmungen", tab: "staat", sub: "gesetze" } });
  r.spawn = { x: 0, z: r.d / 2 - 1.6, ry: Math.PI };
}

function shop(r, ctx, kind) {
  const isMarkt = kind === "markt";
  r.sign(isMarkt ? "DISCOUNTER KESSELBACH" : "KESSEL-QUELLE GETRÄNKE", 0, 3.0, 6);
  for (let i = 0; i < 3; i++) r.shelf(-5 + i * 4.2, -2.2, 3.6, 0, i + (isMarkt ? 3 : 9));
  r.shelf(-r.w / 2 + 0.3, 0, 5, Math.PI / 2, 21);
  // Kassentisch: Unterbau, Förderband mit Rollen, Warentrenner, Kassenlade, Kartenterminal
  r.box(2.2, 0.86, 0.8, "#cfd3d6", 4, 0.43, 4, { collide: true });
  r.box(2.24, 0.04, 0.84, "#9aa1a8", 4, 0.88, 4, { cast: false, mat: metal("#b7bec5", { roughness: 0.35, metalness: 0.6 }) });
  if (r.detail) {
    r.box(1.45, 0.025, 0.42, "#1d1f22", 3.45, 0.915, 4.12, { cast: false, mat: lam("#1d1f22", { roughness: 0.85 }) });
    for (const ex of [2.72, 4.18]) r.cyl(0.03, 0.44, "#7d858c", ex, 0.91, 4.12).rotation.x = Math.PI / 2;
    r.box(0.38, 0.03, 0.05, "#d0261d", 3.2, 0.95, 4.12, { cast: false });
    r.box(0.42, 0.14, 0.36, "#2b2f35", 4.75, 0.97, 3.95, { cast: false });
    r.box(0.08, 0.13, 0.05, "#2b2f35", 4.98, 0.97, 4.25, { cast: false });
    r.plane(screenTexture(["", "Karte"], { size: 30, bg: "#0e2a3a", fg: "#9fe0ff" }), 0.06, 0.05, 4.98, 1.0, 4.276, 0);
  }
  r.monitor(4, 3.8);
  r.person({ id: kind + "kasse", name: "Kasse", rank: 1, look: { ...lookFor(kind + "k"), alter: Math.max(19, Math.min(60, lookFor(kind + "k").alter)), role: "hemd" }, x: 4, z: 3.1, ry: 0, info: isMarkt ? "„Haben Sie eine Payback-Karte?“" : "„Leergut bitte am Automaten.“" });
  if (isMarkt) {
    r.box(2.4, 0.85, 1, "#8a6a4a", -5, 0.43, 4.3, { collide: true });
    // Tafel-Ausgabe: Holzkisten mit Obst und Gemüse (Kugeln statt bunter Klötze)
    const fruit = [["#c0392b", 0.055], ["#f39c12", 0.05], ["#27ae60", 0.06], ["#e8c34a", 0.045]];
    for (let i = 0; i < 4; i++) {
      const cx = -5.9 + i * 0.6;
      r.box(0.52, 0.04, 0.42, "#a4794d", cx, 0.87, 4.3, { cast: false });
      for (const [bw, bd, bx, bz] of [[0.52, 0.03, 0, -0.195], [0.52, 0.03, 0, 0.195], [0.03, 0.42, -0.245, 0], [0.03, 0.42, 0.245, 0]]) r.box(bw, 0.16, bd, "#b08456", cx + bx, 0.95, 4.3 + bz, { cast: false });
      // echtes Obst (Äpfel, Zitronen, Limetten, Bananen); ohne Modelle bunte Kugeln
      const kind = ["apfel", "zitrone", "limette", "bananen"][i];
      if (r.detail && hasProp(kind)) {
        const FR = rng(77 + i);
        const n = kind === "bananen" ? [[-0.12, -0.07], [0.12, -0.07], [-0.12, 0.09], [0.12, 0.09]] : [];
        if (!n.length) for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) n.push([-0.18 + a * 0.12, -0.12 + b * 0.12]);
        n.forEach(([fx, fz], k) => r.model(kind, cx + fx + (FR() - 0.5) * 0.02, 4.3 + fz + (FR() - 0.5) * 0.02, FR() * 6.28, { scale: kind === "bananen" ? 1 : 0.95 + FR() * 0.12, y: 0.89 + (kind !== "bananen" && k % 2 ? 0.012 : 0) }));
        if (kind !== "bananen") for (let k = 0; k < 4; k++) r.model(kind, cx - 0.12 + (k % 2) * 0.12 + (FR() - 0.5) * 0.03, 4.3 - 0.06 + Math.floor(k / 2) * 0.12, FR() * 6.28, { y: 0.95 });
        continue;
      }
      const [fc, fr] = fruit[i];
      const fm = lam(fc, { roughness: 0.6 });
      for (let k = 0; k < (r.detail ? 9 : 4); k++) {
        const ball = new Mesh(new SphereGeometry(fr, r.detail ? 10 : 6, r.detail ? 8 : 5), fm);
        ball.position.set(cx - 0.16 + (k % 3) * 0.16, 0.94 + Math.floor(k / 3) * 0.02 + (k % 2) * 0.03, 4.3 - 0.12 + Math.floor(k / 3) * 0.12);
        r.group.add(ball);
      }
    }
    r.plane(textTexture("TAFEL · DI + FR", { size: 50, bg: "#3e8f5a" }), 2.2, 0.55, -5, 2.4, r.d / 2 - 0.05, Math.PI);
    // Wocheneinkauf vor Ort: an den Regalen in den Einkaufswagen, vorn an der Kasse bezahlen
    const shelfNav = (cats, title) => ({ label: "Ins Regal greifen", shop: { kind: "markt", mode: "regal", cats, title } });
    r.point("regal-frisch", "Regal · Frische Lebensmittel", "Obst, Gemüse, Brot, Milch, Käse, Nudeln, Tiefkühl", -5, -1.05, [A("essen", "einkauf"), A("essen", "bioeinkauf")], { nav: shelfNav(["frisch"], "Frische Lebensmittel") });
    r.point("regal-snacks", "Regal · Snacks & Getränke", "Chips, Schokolade, Wasser, Saft, Kaffee", -0.8, -1.05, [], { nav: shelfNav(["snacks", "getraenke"], "Snacks & Getränke") });
    r.point("regal-haushalt", "Regal · Haushalt & Zeitschriften", "Waschmittel, Toilettenpapier, Zeitung, Rätselhefte", 3.4, -1.05, [], { nav: shelfNav(["haushalt", "zeitschriften"], "Haushalt & Zeitschriften") });
    r.point("kasse", "Kasse", "Einkaufswagen bezahlen – Alkohol, Tabak und Lose erst ab 18", 4, 5, [], { nav: { label: "Bezahlen", shop: { kind: "markt", mode: "kasse" } } });
    r.point("tafel", "Tafel-Ausgabe", "Lebensmittel gegen 2 € Spende (Di + Fr)", -5, 3.1, [A("essen", "tafel")]);
  } else {
    r.box(1, 1.8, 0.7, "#2c7a4b", r.w / 2 - 0.6, 0.9, 2, { collide: true });
    r.plane(screenTexture(["PFAND", "0,25 €"], { size: 46, bg: "#0f2a1c", fg: "#8ff0b5" }), 0.6, 0.35, r.w / 2 - 0.96, 1.3, 2, -Math.PI / 2);
    if (r.detail) {
      // Pfandautomat: Flascheneinwurf (rund, beleuchteter Rand), Kisten-Schacht, Bonknopf, Leuchtband oben
      const px = r.w / 2 - 1.105;
      const ring = new Mesh(new RingGeometry(0.09, 0.13, 24), new MeshBasicMaterial({ color: "#c9f7da" }));
      ring.position.set(px - 0.001, 0.95, 1.85);
      ring.rotation.y = -Math.PI / 2;
      const hole = new Mesh(new RingGeometry(0.0, 0.09, 24), lam("#0b0d0c"));
      hole.position.set(px, 0.95, 1.85);
      hole.rotation.y = -Math.PI / 2;
      r.group.add(ring, hole);
      r.box(0.04, 0.32, 0.5, "#0f1411", px + 0.01, 0.35, 2.05, { cast: false });
      r.box(0.03, 0.06, 0.08, "#e7c463", px, 0.95, 2.22, { cast: false });
      r.box(1.02, 0.08, 0.72, "#8ff0b5", r.w / 2 - 0.6, 1.84, 2, { cast: false, mat: new MeshBasicMaterial({ color: "#8ff0b5" }) });
    }
    r.point("kasse", "Kasse · Dein Arbeitsplatz", "Schicht oder Zusatzschicht", 4, 5, [A("schicht"), A("extraschicht"), A("minijob_suchen")], { nav: { label: "Schichtplan", tab: "amt" } });
    r.point("pfand", "Pfandautomat", "Pfandflaschen abgeben", r.w / 2 - 1.6, 2, [A("mj_flaschen")]);
  }
}

// Kiosk: Tresen, Zeitschriftenwand, Getränkekühlschrank, Tabakregal hinter der Kasse
function kiosk(r) {
  r.sign("KIOSK AM PARK", 0, 2.7, 4);
  r.counter(3.2, 1.05, 0.7, "#8a6a4a", 0, -0.6, { top: "#5e4128", rot: Math.PI });
  r.shelf(-r.w / 2 + 0.3, 0.4, 3.2, Math.PI / 2, 7);
  r.shelf(0, -r.d / 2 + 0.35, 3.4, 0, 15);
  r.box(1, 1.9, 0.7, "#dfe8ee", r.w / 2 - 0.6, 0.95, 0.6, { collide: true });
  r.plane(screenTexture(["KALTE GETRÄNKE"], { size: 40, bg: "#1b4f8a", fg: "#ffffff" }), 0.9, 0.3, r.w / 2 - 0.96, 1.7, 0.6, -Math.PI / 2);
  r.plane(textTexture("Abgabe von Tabak und Alkohol nur ab 18 Jahren", { size: 30, bg: "#7a1f1f" }), 2.2, 0.4, 0, 2.05, -r.d / 2 + 0.05);
  r.person({ id: "kioskmann", name: "Herr Yılmaz", look: { ...lookFor("kioskmann"), gender: "m", alter: 57, role: "freizeit" }, rank: 1, x: 0, z: -1.4, ry: 0, info: "„Was darf's sein?“" });
  r.point("tresen", "Tresen", "Zeitschriften, Snacks, Getränke, Rubbellose, Tabak", 0, 0.6, [], { nav: { label: "Einkaufen", shop: "kiosk" } });
}

function classroom(r, ctx) {
  const p = ctx?.g?.player;
  const a = p?.alter ?? 30;
  // Schulkind: echte Klasse mit Mitschülern, Lehrkraft und dem Fach des Tages an der Tafel
  const school = p && (inSchool(p) || inOberstufe(p));
  const kita = p && a >= 2 && a < 6;
  const k = school ? klasseOf(p) : 0;
  const fach = school ? fachHeute(ctx.g.day, k, formOf(p)) : null;
  r.sign(kita ? "KITA KESSELKINDER · GRUPPE SONNE" : school ? `${schuleVon(p).toUpperCase()} · ${klassenName(k).toUpperCase()}` : "VOLKSHOCHSCHULE · RAUM 3", 0, 3.0, 5);
  r.box(4.5, 1.4, 0.06, school ? "#2a4a3e" : "#f6f6f2", 0, 1.8, -r.d / 2 + 0.05, { cast: false });
  const board = kita ? ["Heute: Morgenkreis", "Zählen · Singen · Basteln"] : school ? [`${FACH[fach].name} · ${klassenName(k)}`, themaFor(fach, k)] : ["Heute: Weiterbildung", "Beginn 9:00 Uhr"];
  r.plane(screenTexture(board, { size: 34, bg: school ? "#2a4a3e" : "#f6f6f2", fg: school ? "#f1efe4" : "#1b3b6f" }), 4.2, 1.2, 0, 1.8, -r.d / 2 + 0.1);
  if (school) r.box(4.7, 0.06, 0.12, "#7a5434", 0, 1.06, -r.d / 2 + 0.1, { cast: false }); // Kreideablage
  // Chemie, Biologie, Physik: Versuchskasten bzw. Mikroskop auf den Tischen der ersten Reihe (seit 2.6)
  if (school && ["chemie", "bio", "physik"].includes(fach)) {
    const key = fach === "bio" ? "mikroskop" : "chemiekasten";
    const top = hasProp("schulbank") ? 0.77 : 0.785; // Schulbank (auf 77 cm gebracht) oder Bürotisch
    for (const x of [0, 4]) r.model(key, x + 0.25, -1.05, 0.15 + x * 0.05, { scale: key === "chemiekasten" ? 0.6 : 1, y: top });
  }
  // Grundschule und Kita: kleinere Tische und Stühle (Sitzhöhe passend zur Körpergröße)
  const fs = kita || (school && k <= 4) ? Math.max(0.6, Math.min(1, bodyScale(a) + 0.04)) : 1;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
    const x = -4 + i * 4, zd = -1 + row * 2.2, zc = -0.2 + row * 2.2;
    if (fs === 1) {
      r.desk(x, zd, 0, "#c9b28c");
      r.chair(x, zc, Math.PI, "#4f7a5a");
      continue;
    }
    const top = kita ? ["#f2c14e", "#7cc4e8", "#f08a7e"][(row + i) % 3] : "#c9b28c";
    r.box(1.4, 0.05, 0.7, top, x, 0.76 * fs, zd, { collide: true });
    for (const [dx, dz] of [[-0.62, -0.29], [0.62, -0.29], [-0.62, 0.29], [0.62, 0.29]]) r.box(0.05, 0.74 * fs, 0.05, "#5a5a5a", x + dx, 0.37 * fs, zd + dz, { cast: false });
    const seat = kita ? ["#e0553f", "#3f8fe0", "#4caf6a"][(row * 3 + i) % 3] : "#4f7a5a";
    r.box(0.42, 0.06, 0.4, seat, x, 0.46 * fs, zc);
    r.box(0.42, 0.42 * fs + 0.04, 0.05, seat, x, 0.46 * fs + 0.24 * fs, zc + 0.19);
    r.box(0.06, 0.44 * fs, 0.06, "#333333", x, 0.22 * fs, zc, { cast: false });
  }
  if (school || kita) {
    // Mitschüler: gleiches Alter, sitzen an den übrigen Plätzen (dein Platz vorn links bleibt frei)
    const names = ["Emil", "Lina", "Can", "Mia", "Finn", "Elif", "Ben", "Ida"];
    const seats = [[0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]];
    seats.forEach(([row, col], i) => {
      const id = "schueler" + i;
      const n = names[(i + k) % names.length];
      r.person({ id, name: n, look: { ...lookFor(id + n), gender: i % 2 ? "w" : "m", alter: Math.max(3, a + ((i % 3) - 1) * 0.4) }, x: -4 + col * 4, z: -0.2 + row * 2.2, ry: Math.PI, sit: true, info: pick3(i, ["„Hast du die Hausaufgaben?“", "„Psst – was kommt in der Arbeit dran?“", "„Gleich ist Pause!“"]) });
    });
    r.person({ id: "lehrkraft", name: kita ? "Erzieherin Frau Sommer" : k <= 4 ? "Klassenlehrerin Frau Brandt" : "Herr Okafor (Lehrer)", look: { ...lookFor("lehrkraft" + k), gender: kita || k <= 4 ? "w" : "m", alter: 44 }, rank: 4, x: 2.8, z: -r.d / 2 + 1.2, ry: 0.4, info: kita ? "„Kommt, wir setzen uns in den Kreis!“" : "„Setz dich bitte, wir fangen an.“" });
    r.point("kurs", kita ? "Kita-Gruppe" : "Klassenzimmer", kita ? "Kita-Tag mitmachen" : `Heute: ${FACH[fach].name}`, 6.6, 1, kita ? [A("kita_tag")] : [A("schultag"), A("klassenarbeit"), A("abschlusspruefung")]);
    return;
  }
  r.person({ id: "dozent", name: "Kursleitung", rank: 4, x: 2.8, z: -r.d / 2 + 1.2, ry: 0.4, info: "„Schön, dass Sie da sind. Wir fangen gleich an.“" });
  r.point("kurs", "Kursraum", "Am heutigen Kurstermin teilnehmen", 6.6, 1, [A("kurs_besuchen")], { nav: { label: "Kursprogramm", tab: "amt" } });
}
const pick3 = (i, arr) => arr[i % arr.length];

function bank(r) {
  r.sign("SPARKASSE KESSELBACH", 0, 3.0, 5);
  for (let i = 0; i < 2; i++) {
    r.counter(3, 1.1, 0.8, "#d0645a", -2 + i * 4.5, -3, { top: "#e9e4dc", rot: Math.PI });
    r.monitor(-2 + i * 4.5, -3.25);
    r.person({ id: "bank" + i, name: i ? "Kreditberatung" : "Service", rank: 4, x: -2 + i * 4.5, z: -4.2, ry: 0, info: i ? "„Ihre Schufa entscheidet über die Konditionen.“" : "„Was kann ich für Sie tun?“" });
  }
  for (let i = 0; i < 2; i++) {
    r.box(0.8, 1.7, 0.5, "#9aa5b1", -r.w / 2 + 0.4, 0.85, 1 + i * 1.3, { collide: true });
    r.plane(screenTexture(["GELD", "AUTOMAT"], { size: 40 }), 0.5, 0.36, -r.w / 2 + 0.66, 1.25, 1 + i * 1.3, Math.PI / 2);
  }
  r.box(1.2, 1.1, 0.6, "#2b3442", r.w / 2 - 0.5, 0.55, 2, { collide: true });
  r.plane(screenTexture(["BÖRSE", "LIVE ▲▼"], { size: 40, bg: "#0b1d33", fg: "#ffd36b" }), 1, 0.5, r.w / 2 - 0.82, 1.4, 2, -Math.PI / 2);
  r.plant(r.w / 2 - 0.8, -r.d / 2 + 0.8);
  r.point("automat", "Geldautomat", "Kontostand, Rechnungen, Lastschriften", -r.w / 2 + 1.4, 1.6, [], { nav: { label: "Konto öffnen", tab: "leben", sub: "finanzen" } });
  r.point("service", "Service-Schalter", "Lotto, Überweisungen", -2, -1.8, [A("lotto")], { nav: { label: "Rechnungen", tab: "leben", sub: "finanzen" } });
  r.point("kredit", "Kreditberatung", "Ratenkredit über 1.000 €", 2.5, -1.8, [A("kredit_aufnehmen", 1000), A("kredit_tilgen")], { nav: { label: "Kredite und Immobilien", tab: "leben", sub: "finanzen" } });
  r.point("boerse", "Börsenterminal", "Aktien kaufen und verkaufen", r.w / 2 - 1.6, 2, [], { nav: { label: "Börse öffnen", tab: "leben", sub: "boerse" } });
}

function bar(r, ctx) {
  r.sign("GASTHAUS GOLDENER HIRSCH", 0, 2.9, 5);
  r.counter(5, 1.1, 0.7, "#6b3f22", -1, -r.d / 2 + 1.6, { top: "#3e2414", rot: Math.PI });
  r.box(5, 2.2, 0.4, "#4e2d18", -1, 1.6, -r.d / 2 + 0.2, { cast: false });
  // Flaschenbord hinter der Theke: echte Weinflaschen auf einem Brett (sonst bunte Klötze)
  if (r.detail && hasProp("wein")) {
    r.box(4.6, 0.04, 0.22, "#3e2414", -1, 1.18, -r.d / 2 + 0.5, { cast: false });
    r.box(4.6, 0.04, 0.22, "#3e2414", -1, 1.68, -r.d / 2 + 0.5, { cast: false });
    for (const [x, y] of [[-2.7, 1.2], [-1.4, 1.2], [0.3, 1.2], [-2.1, 1.7], [-0.4, 1.7], [0.9, 1.7]]) r.model("wein", x, -r.d / 2 + 0.5, x > 0 ? 0.04 : -0.03, { y });
  } else for (let i = 0; i < 6; i++) r.box(0.12, 0.3, 0.12, ["#2e7d32", "#c62828", "#f9a825"][i % 3], -3 + i * 0.8, 1.35, -r.d / 2 + 0.45, { cast: false });
  // Barhocker an der Theke (echtes Modell; sonst gedrehte Säulen)
  for (let i = 0; i < 4; i++) if (!r.model("barhocker", -3 + i * 1.3, -r.d / 2 + 2.4, i * 0.7, { scale: 1.02 })) r.cyl(0.2, 0.75, "#3b2a1a", -3 + i * 1.3, 0.38, -r.d / 2 + 2.4, { collide: false });
  // runde Holztische (seit 2.6 echte Modelle mit Stühlen und Windlicht; die Plätze der Gäste
  // und der Stammtisch-Punkt bleiben frei)
  const seats = { "3,0": [[-0.8, 0], [0, -0.8]], "3,2.6": [[-0.8, 0], [0.8, 0]], "-3,2": [[-0.8, 0], [0.8, 0], [0, -0.8]] };
  for (const [x, z] of [[3, 0], [3, 2.6], [-3, 2]]) {
    if (r.model("kneipentisch", x, z, 0.3, { fit: [1.1], collide: true })) {
      const th = propSize("kneipentisch").h * (1.1 / propSize("kneipentisch").w);
      r.model("laterne", x + 0.12, z - 0.1, 0.5, { scale: 0.7, y: th });
      for (const [dx, dz] of seats[x + "," + z]) r.model("stuhl", x + dx, z + dz, Math.atan2(-dx, -dz));
      continue;
    }
    r.cyl(0.6, 0.06, "#8a5a34", x, 0.75, z, { collide: true });
    r.cyl(0.08, 0.72, "#3a2a1a", x, 0.37, z);
  }
  // Dartscheibe an der Seitenwand (Mitte auf 1,73 m, wie vorgeschrieben)
  if (!r.model("dart", r.w / 2 - 0.03, -1, -Math.PI / 2, { y: 1.73 - 0.225 })) r.cyl(0.35, 0.04, "#2c2c2c", r.w / 2 - 0.05, 1.7, -1).rotation.z = Math.PI / 2;
  r.person({ id: "wirt", name: "Wirtin", look: { ...lookFor("wirt"), gender: "w", alter: 45, role: "koch" }, rank: 1, x: -1, z: -r.d / 2 + 0.9, ry: 0, info: "„Was darf's sein?“" });
  ctx.byRank(3, 5).slice(0, 2).forEach((b, i) => r.person({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: b.rank, accent: b.color, x: 3 + (i ? 0 : 0.9), z: i ? 2.6 + 0.9 : 0, ry: i ? Math.PI : -Math.PI / 2, botId: b.id, bot: b }));
  r.point("theke", "Theke", "Ein Feierabendbier oder Kellnern", -1, -r.d / 2 + 2.8, [A("akt", "kneipe"), A("mj_kellnern")]);
  r.point("stammtisch", "Stammtisch", "Mit Freunden quatschen", -3, 3.4, [A("akt", "freunde")]);
}

function clinic(r) {
  r.sign("ÄRZTEHAUS AM PARK · PRAXIS", 0, 3.0, 6);
  r.counter(3, 1.1, 0.8, "#e9eef2", -3, -2, { top: "#c9a77e", rot: Math.PI });
  r.monitor(-3, -2.25);
  r.person({ id: "empfang", name: "Empfang", look: { ...lookFor("empfang"), gender: "w", alter: 34, role: "pflege" }, rank: 2, x: -3, z: -3, ry: 0, info: "„Haben Sie Ihre Versichertenkarte dabei?“" });
  for (let i = 0; i < 5; i++) r.chair(-5 + i * 1.1, 3, Math.PI, "#4f8f8a");
  r.partition(4, 2.6, 3, -1, { color: "#c7d6d9" });
  r.counter(2, 0.75, 0.8, "#eef0f0", 5.2, -2.5, { top: "#d6d2ca", rot: Math.PI, plinth: false });
  r.plane(textTexture("PSYCHOTHERAPIE", { size: 46 }), 2.2, 0.5, 5.2, 2.6, -r.d / 2 + 0.03);
  r.person({ id: "aerztin", name: "Praxis Dr. Hahn", look: { ...lookFor("aerztin"), gender: "w", alter: 48, role: "arzt" }, rank: 4, x: 5.2, z: -1.2, ry: Math.PI, info: "„Wo drückt der Schuh?“" });
  r.point("anmeldung", "Anmeldung", "Hausarzt und Krankschreibung", -3, -0.6, [A("akt", "arzt")]);
  r.point("therapie", "Psychotherapie", "Erstgespräch und Sitzungen", 5.2, 0.2, [A("therapie_suchen"), A("akt", "therapie")]);
}

function office(r, ctx, kind) {
  const { g } = ctx;
  const T = { partei: "PARTEIHAUS · ORTSVEREIN", presse: "REDAKTION TAGESBLATT", ministerien: "KABINETTSSAAL", praesidialamt: "AMTSZIMMER DES PRÄSIDENTEN" }[kind];
  r.sign(T, 0, 3.0, 6);
  if (kind === "praesidialamt" || kind === "ministerien") {
    r.rug(6, 4, 0, 0, kind === "praesidialamt" ? "#6b2f3a" : "#2f4a6b", { classic: true });
    r.box(5, 0.78, 1.6, "#5a3a22", 0, 0.39, -1, { collide: true });
    for (let i = -2; i <= 2; i++) {
      r.chair(i * 1, 0.1, Math.PI, "#3a2a1a");
      r.chair(i * 1, -2.1, 0, "#3a2a1a");
    }
    r.box(0.06, 2.8, 0.06, "#d9d9d9", -r.w / 2 + 1, 1.4, -r.d / 2 + 1);
    r.plane(textTexture("", { bg: "#e7c463" }), 1, 0.65, -r.w / 2 + 1.55, 2.4, -r.d / 2 + 1, 0);
  } else {
    for (let i = 0; i < 4; i++) {
      r.desk(-5 + (i % 2) * 4, -2 + Math.floor(i / 2) * 3, 0);
      r.monitor(-5 + (i % 2) * 4, -2.2 + Math.floor(i / 2) * 3);
      r.chair(-5 + (i % 2) * 4, -1.2 + Math.floor(i / 2) * 3, Math.PI, "#444444");
    }
    r.box(3, 0.75, 1.4, "#c9b28c", 4.5, 0.38, 0, { collide: true });
  }
  const parties = Object.keys(PARTIES);
  if (kind === "partei") {
    parties.forEach((p, i) => r.plane(posterTexture(PARTIES[p].name, "Mitmachen!", PARTIES[p].color), 1.1, 1.55, -r.w / 2 + 0.04, 1.8, -4 + i * 1.8, Math.PI / 2, false));
    r.point("ortsverein", "Ortsverein", "Parteiversammlung und Netzwerk", 4.5, 1.6, [A("partei_versammlung"), A("partei_flyer")], { nav: { label: "Partei und Wahlkampf", tab: "amt" } });
    r.point("wahlkampf", "Wahlkampfbüro", "Plakate, Haustürwahlkampf, Spenden", -5, 2.6, [A("wk_plakate"), A("wk_haustuer"), A("wk_spenden")], { nav: { label: "Wahlen", tab: "staat", sub: "wahlen" } });
  }
  if (kind === "presse") {
    r.plane(screenTexture(["+++ EILMELDUNG +++", "Kesselbach aktuell"], { size: 36, bg: "#2a0b0b", fg: "#ffb3b3" }), 3, 1.2, 4.5, 2.3, -r.d / 2 + 0.04);
    r.person({ id: "chefred", name: "Chefredaktion", rank: 5, x: 4.5, z: -1.2, ry: Math.PI, info: "„Haben Sie ein Statement für uns?“" });
    r.point("redaktion", "Redaktion", "Pressemitteilung oder Post", 4.5, 1.6, [A("pressemitteilung"), A("social_post", "sachlich"), A("social_post", "emotional")], { nav: { label: "Medienspiegel", tab: "welt", sub: "medien" } });
  }
  if (kind === "ministerien") {
    ctx.byRank(7, 7).slice(0, 4).forEach((b, i) => r.person({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: 7, accent: b.color, x: [-2, -1, 1, 2][i], z: 0.1, ry: Math.PI, sit: true, botId: b.id, bot: b }));
    r.point("kabinett", "Kabinettstisch", "Kabinettssitzung, Ressorts", 0, 1.8, [A("mi_kabinett"), A("mi_bewerben"), A("mi_dienstreise")], { nav: { label: "Ministerium", tab: "amt" } });
  }
  if (kind === "praesidialamt") {
    const pid = g.nation.praesidentId;
    const pr = pid && pid !== "p" ? g.bots.find((b) => b.id === pid) : null;
    if (pr) r.person({ id: pr.id, name: `${pr.vorname} ${pr.nachname}`, rank: 9, accent: pr.color, x: 0, z: -2.1, ry: 0, sit: true, botId: pr.id, bot: pr });
    r.person({ id: "protokoll", name: "Protokoll", rank: 6, x: r.w / 2 - 1.5, z: 2, ry: -Math.PI / 2, info: "„Bitte warten Sie, bis Sie aufgerufen werden.“" });
    r.point("amtszimmer", "Amtszimmer", "Reden, Staatsbesuche, Dekrete", 0, 1.8, [A("pr_rede"), A("pr_staatsbesuch"), A("pr_notstand")], { nav: { label: "Lage der Republik", tab: "staat", sub: "lage" } });
  }
}

const SIZES = {
  jobcenter: [24, 16], rathaus: [20, 16], bundestag: [30, 24], getraenke: [16, 12], markt: [18, 13], vhs: [16, 12],
  sparkasse: [16, 12], kneipe: [13, 11], arzt: [16, 12], kiosk: [8, 7], partei: [16, 12], presse: [16, 12], ministerien: [16, 12], praesidialamt: [16, 12],
};
const HOME_SIZE = { sanierung: [11, 9], eigenheim: [11, 9], notunterkunft: [10, 8], eltern: [9, 8], wg: [9, 8], einzimmer: [10, 8], zweizimmer: [12, 9], altbau: [14, 11], penthouse: [16, 12], etw: [14, 11], villa: [18, 13] };

// Sanierungsobjekt / Eigenheim Lindenweg 7: Fortschritt sichtbar im Raum
function renoHome(r, ctx) {
  const { g } = ctx;
  const p = g.player;
  const R = p.reno;
  const site = p.housing === "sanierung";
  const W = r.w, Dp = r.d;
  const has = (k) => R.moebel.includes(k);
  const nav = (task, label) => ({ label, reno: task });
  // Boden: Dielen wachsen von links nach rechts über den Estrich
  const fb = site ? Math.min(1, (R.boden || 0) / 100) : 1;
  if (site && fb > 0) {
    const { color: wc = "#ffffff", ...wood } = floorMaps("boden_eiche", W * fb, Dp, { map: woodFloorTexture([(W * fb) / 3, Dp / 3], "#b98a5a") });
    r.box(W * fb, 0.02, Dp, "#ffffff", -W / 2 + (W * fb) / 2, 0.011, 0, { cast: false, mat: lam(wc, wood) });
  }
  // Elektrik: lose Kabel und Baustrahler oder fertige Deckenlampe
  const strom = site ? R.strom || 0 : 100;
  if (strom < 100) {
    for (let i = 0; i < 4; i++) r.box(0.03, 0.9 - i * 0.12, 0.03, ["#c0392b", "#2980b9", "#f1c40f", "#7f8c8d"][i], -1 + i * 0.7, r.h - 0.45 - i * 0.06, -0.5 + i * 0.3, { cast: false });
    r.cyl(0.05, 1.5, "#333333", W / 2 - 1.2, 0.75, Dp / 2 - 1.4);
    r.box(0.5, 0.35, 0.2, "#e8a33a", W / 2 - 1.2, 1.6, Dp / 2 - 1.4, { mat: lam("#ffd27a", { emissive: "#ffb340", emissiveIntensity: 1.2 }) });
    r.dim = 0.55 + (strom / 100) * 0.3;
  } else {
    r.cyl(0.02, 0.7, "#222222", 0, r.h - 0.35, 0.3);
    r.box(0.7, 0.25, 0.7, "#f6f1e2", 0, r.h - 0.8, 0.3, { cast: false, mat: lam("#fff6dc", { emissive: "#ffe9b8", emissiveIntensity: 0.9 }) });
  }
  // Sicherungskasten
  r.box(0.7, 0.9, 0.18, strom < 100 ? "#7d8288" : "#e6e8ea", -W / 2 + 0.2, 1.5, 2.6, { rot: Math.PI / 2 });
  // Heizung: rostiger Kessel / neuer Heizkörper
  const hz = site ? R.heizung || 0 : 100;
  r.box(0.8, 1.6, 0.7, hz < 100 ? "#7a4b2e" : "#f2f2ee", W / 2 - 0.55, 0.8, -Dp / 2 + 0.55, { collide: true });
  // Heizkörper unter dem linken Fenster (bis 2.5 hinter der Küchenzeile; stand seit 2.6 im Spülbecken)
  r.box(1.6, 0.6, 0.12, hz < 100 ? "#8a6a52" : "#ffffff", -2.75, 0.55, -Dp / 2 + 0.2);
  // Wände: Farbeimer und Leiter, solange gestrichen wird
  const wa = site ? R.waende || 0 : 100;
  if (wa < 100) {
    r.cyl(0.18, 0.3, "#e7e3da", -2.2, 0.15, -Dp / 2 + 0.6);
    r.cyl(0.18, 0.3, WALL_COLORS[R.farbe]?.[1] || "#efe3cc", -1.7, 0.15, -Dp / 2 + 0.55);
    r.box(0.08, 2.4, 0.5, "#b0b4b8", -3.2, 1.2, -Dp / 2 + 0.5);
    r.box(0.5, 0.08, 0.5, "#b0b4b8", -3.2, 2.1, -Dp / 2 + 0.5);
  }
  // Schutt und Kartons, bis alles fertig ist
  const done = (R.strom + R.heizung + R.waende + R.boden) / 4;
  if (site && done < 100) {
    const rr = rng(7 + Math.round(done));
    const n = Math.round(6 * (1 - done / 100)) + 1;
    for (let i = 0; i < n; i++) r.box(0.5 + rr() * 0.4, 0.35 + rr() * 0.3, 0.5 + rr() * 0.3, ["#a78a62", "#8c8578", "#b59a72"][i % 3], -W / 2 + 1.5 + rr() * (W - 3), 0.2, -0.5 + rr() * (Dp / 2), { rot: rr() * 3 });
  }
  // Möbel
  if (has("bett")) r.bed(-W / 2 + 1.6, -Dp / 2 + 1.5, 0, "#5c7fb0", 1.6);
  else r.box(0.8, 0.06, 1.9, "#3f6d5a", -W / 2 + 1.4, 0.03, -Dp / 2 + 1.6, { cast: false });
  if (has("kueche")) {
    // Einbauküche wie in der Wohnung, Kühlschrank links daneben an der Wand (nicht vor dem Fenster)
    const kit = r.kitchen(2.2, 2.8, { front: "#e9e4d8", top: "#a77d52", wood: true });
    r.fridge(2.2 - 1.4 - 0.37, -Dp / 2 + 0.36, 0);
    r.model("wasserkocher", 2.2 - 1.4 + 0.2, -Dp / 2 + 0.17, 0.5, { y: kit.top });
    r.model("mikrowelle", 2.2 - 1.4 - 0.37, -Dp / 2 + 0.34, 0, { fit: [0.5], y: 1.9 });
    if (kit.hob) r.model("kochtopf", kit.hob.x - 0.14, kit.hob.z + 0.11, 0.5, { y: kit.top + 0.006 });
  }
  if (has("sofa")) r.sofa(0.8, Dp / 2 - 2.2, Math.PI, "#7b8f6b");
  if (has("tv")) {
    r.counter(1.9, 0.5, 0.45, "#4c3b2d", 0.8, -0.4, { rot: Math.PI, top: "#3a2d22" });
    r.tv(0.8, 0.5, -0.44);
  }
  if (has("tisch")) {
    r.box(1.6, 0.06, 0.9, "#8a6a4a", 3.2, 0.75, 1.4);
    r.chair(3.2, 2.2, Math.PI, "#6b4a30");
    r.chair(3.2, 0.6, 0, "#6b4a30");
  }
  if (has("schreibtisch")) {
    r.desk(-W / 2 + 1.2, 0.9, Math.PI / 2);
    r.box(0.5, 0.03, 0.36, "#2b2f36", -W / 2 + 1.2, 0.81, 0.9, { cast: false });
    r.plane(screenTexture(["Lindenweg 7", "Renovierung"], { size: 36 }), 0.46, 0.28, -W / 2 + 1.07, 0.98, 0.9, Math.PI / 2);
  } else r.box(0.7, 0.5, 0.5, "#a78a62", -W / 2 + 1.1, 0.25, 0.9);
  if (has("regal")) r.shelf(-W / 2 + 0.3, 3, 1.6, Math.PI / 2, 3);
  if (has("teppich")) r.rug(3, 2, 0.8, Dp / 2 - 3.2, "#6b2f3a");
  if (has("pflanze")) r.plant(W / 2 - 0.8, Dp / 2 - 1.5);
  if (has("lampe")) {
    r.cyl(0.03, 1.6, "#333333", -W / 2 + 0.8, 0.8, Dp / 2 - 1.3);
    r.box(0.4, 0.3, 0.4, "#fff3d6", -W / 2 + 0.8, 1.7, Dp / 2 - 1.3, { mat: lam("#fff3d6", { emissive: "#ffd98a", emissiveIntensity: 0.9 }) });
  }
  // Interaktionspunkte
  if (site) {
    const pc = (k) => `${RENO_TASKS[k].name} · ${Math.round(R[k])} %`;
    r.point("sicherung", pc("strom"), R.strom >= 100 ? "Fertig" : "Kabel verbinden (Minispiel) oder Elektriker rufen", -W / 2 + 1.1, 2.6, [], { nav: nav("strom", "Elektrik erneuern") });
    r.point("kessel", pc("heizung"), R.heizung >= 100 ? "Fertig" : "Rohre verbinden oder Installateur rufen", W / 2 - 1.5, -Dp / 2 + 1.6, [], { nav: nav("heizung", "Heizung reparieren") });
    r.point("wand", pc("waende"), R.waende >= 100 ? "Fertig" : "Wand streichen (Minispiel) oder Maler beauftragen", -2.2, -Dp / 2 + 1.6, [], { nav: nav("waende", "Wände streichen") });
    r.point("boden", pc("boden"), R.boden >= 100 ? "Fertig" : "Dielen verlegen oder Parkettleger rufen", 1.2, 0.8, [], { nav: nav("boden", "Boden verlegen") });
    const miss = missingForMoveIn(p);
    r.point("einziehen", miss.length ? `Einziehen · noch ${miss.length} offen` : "Einziehen!", miss.length ? miss.slice(0, 2).join(", ") : "Alles fertig – jetzt offiziell einziehen", -1.4, Dp / 2 - 2.6, [], { nav: { label: "Renovierungsplan", reno: "einziehen" } });
  }
  r.point("moebel", "Möbelkatalog", `${R.moebel.length} von 10 Möbeln`, 3.4, Dp / 2 - 1.6, [], { nav: { label: "Möbel kaufen", reno: "moebel" } });
  r.point("bett", has("bett") ? "Bett" : "Isomatte", "Schlafen beendet den Tag", -W / 2 + 1.6, -Dp / 2 + 3.1, [], { nav: { label: "Schlafen · Tag beenden", sleep: true } });
  r.point("laptop", "Laptop", "E-Mails, Online-Banking, Jobcenter-Portal, Klipp Studio", -W / 2 + 2.3, 0.9, [A("bewerbung"), A("social_post", "sachlich")], { nav: { label: "Laptop öffnen", laptop: true } });
  const unread = g.mail.filter((m) => !m.read).length;
  r.point("post", `Briefkasten · ${unread} ungelesen`, "Behördenbriefe, Rechnungen, Bescheide", -1.6, Dp / 2 - 1.1, [], { nav: { label: "Post öffnen", tab: "post" } });
  if (p.partner?.zusammen) r.person({ id: "partner", name: p.partner.name, look: partnerLook(p.partner), x: 2.2, z: Dp / 2 - 2.6, ry: Math.PI, sit: has("sofa"), info: "partner" });
  if (p.kinder) r.person({ id: "kind", name: "Kind", look: kidLook(p), x: -0.5, z: 1.2, ry: 0.6, info: "kind" });
  if ((p.alter ?? 30) < 6) climbCorner(r);
  petAtHome(r, p, 0.2, Dp / 2 - 2.4);
  r.label = site ? `Baustelle Lindenweg 7 · ${Math.round(done)} %` : "Eigenheim Lindenweg 7";
}

// Verlauf für die Boden-Verschattung: dunkel an der Wand, nach innen auslaufend
let AO = null;
function aoTexture() {
  if (AO) return AO;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 64;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 64);
  // oben (v = 1) liegt an der Wand
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.25)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 64);
  AO = new CanvasTexture(c);
  return AO;
}
export function buildInterior(id, ctx) {
  const shadows = ctx.shadows;
  const hid = ctx.g.player.housing;
  const [w, d] = id === "home" ? HOME_SIZE[hid] || [10, 8] : SIZES[id] || [16, 12];
  const floors = {
    jobcenter: tileFloorTexture([w / 2, d / 2], "#cfd6dc", "#bfc8cf"),
    rathaus: floorMaps("boden_parkett", w, d, woodFloorTexture([w / 3, d / 3], "#8a6040")),
    bundestag: carpetTexture([w / 3, d / 3], "#2d4d7a"),
    getraenke: tileFloorTexture([w / 2, d / 2], "#e1dccf", "#d3cdbe"),
    markt: tileFloorTexture([w / 2, d / 2], "#e8e8e2", "#d9d9d2"),
    vhs: floorMaps("boden_dielen", w, d, woodFloorTexture([w / 3, d / 3], "#b8946a")),
    sparkasse: floorMaps("fliese_schach", w, d, tileFloorTexture([w / 2, d / 2], "#e9e4de", "#d6d0c8")),
    kneipe: floorMaps("boden_bohlen", w, d, woodFloorTexture([w / 3, d / 3], "#6e4a2c")),
    praesidialamt: floorMaps("boden_parkett", w, d, woodFloorTexture([w / 3, d / 3])),
    ministerien: floorMaps("boden_parkett", w, d, woodFloorTexture([w / 3, d / 3])),
    partei: floorMaps("boden_dielen", w, d, woodFloorTexture([w / 3, d / 3])),
    presse: floorMaps("boden_eiche", w, d, woodFloorTexture([w / 3, d / 3])),
    kiosk: floorMaps("boden_dielen", w, d, woodFloorTexture([w / 3, d / 3])),
    arzt: tileFloorTexture([w / 2, d / 2], "#dfe6e8", "#d2dbde"),
    home: hid === "notunterkunft" ? tileFloorTexture([w / 2, d / 2], "#b8b8b0", "#a9a9a0") : hid === "sanierung" ? tileFloorTexture([w / 1.5, d / 1.5], "#8d8b86", "#83817b") : floorMaps(["penthouse", "villa", "etw"].includes(hid) ? "boden_parkett" : ["altbau", "wg", "eltern"].includes(hid) ? "boden_dielen" : "boden_eiche", w, d, woodFloorTexture([w / 3, d / 3], hid === "eigenheim" ? "#b98a5a" : ["penthouse", "villa"].includes(hid) ? "#c9a57a" : "#a77b52")),
  };
  const reno = ctx.g.player.reno;
  // Wandfarbe: alte Tapete → gewählte Farbe, je nach Fortschritt beim Streichen
  const renoWall = reno ? "#" + new Color("#9c9284").lerp(new Color(WALL_COLORS[reno.farbe]?.[1] || "#efe3cc"), hid === "eigenheim" ? 1 : Math.min(1, (reno.waende || 0) / 100)).getHexString() : null;
  const walls = { bundestag: "#e9e6de", kneipe: "#c9a77c", home: hid === "notunterkunft" ? "#d7d8d2" : renoWall && (hid === "sanierung" || hid === "eigenheim") ? renoWall : "#efe8dc", praesidialamt: "#f2ecdf", rathaus: "#efe6d3" };
  const curtains = id === "home" && hid !== "notunterkunft" ? (["penthouse", "villa"].includes(hid) ? "#c8b89a" : "#8f6f62") : id === "kneipe" ? "#6b2f2f" : null;
  // Lambris (untere Wandverkleidung): Holz in Amtsräumen und Gasthaus, abwaschbar hell in Praxis und Behörde
  const wainscots = { rathaus: "#6e4b30", kneipe: "#4f331f", praesidialamt: "#d8cdb8", bundestag: "#5d4129", ministerien: "#6a4a32", arzt: "#c7d6d9", jobcenter: "#c3cacf", vhs: "#a98a62", sparkasse: "#cfc5b6", partei: "#6e4b30" };
  const r = new Room({ detail: ctx.detail !== false, w, d, h: id === "bundestag" ? 5 : 3.6, floorTex: floors[id] || woodFloorTexture([w / 3, d / 3]), wall: walls[id] || "#e4dfd5", shadows, curtains, wainscot: id === "home" ? null : wainscots[id] || null, view: viewFor(id, hid) });
  const helpers = {
    ...ctx,
    waiting: ctx.g.bots.filter((b) => b.rank <= 1 && ["eingereicht", "pruefung", "nachforderung"].includes(b.bg.status)).concat(ctx.g.bots.filter((b) => b.rank === 0)).filter((b, i, a) => a.indexOf(b) === i),
    byRank: (min, max = min) => ctx.g.bots.filter((b) => b.rank >= min && b.rank <= max && b.blockedUntil <= ctx.g.day),
  };
  // Möbelarten je Raum: Kunststoff-Schalenstühle in Amt, Schule und Praxis; Schulbänke im Klassenzimmer
  r.chairKind = ["jobcenter", "vhs", "arzt"].includes(id) ? "schulstuhl" : "stuhl";
  if (id === "vhs") r.deskKind = "schulbank";
  r.sofaKind = ["altbau", "villa", "penthouse", "etw"].includes(hid) ? "sofa" : ["wg", "eltern"].includes(hid) && hasProp("sofa3") ? "sofa3" : "sofa2";
  if (id === "jobcenter") jobcenter(r, helpers);
  else if (id === "home" && (hid === "sanierung" || hid === "eigenheim") && ctx.g.player.reno) renoHome(r, helpers);
  else if (id === "home") home(r, helpers);
  else if (id === "rathaus") rathaus(r, helpers);
  else if (id === "bundestag") plenum(r, helpers);
  else if (id === "getraenke" || id === "markt") shop(r, helpers, id);
  else if (id === "vhs") classroom(r, helpers);
  else if (id === "sparkasse") bank(r, helpers);
  else if (id === "kneipe") bar(r, helpers);
  else if (id === "arzt") clinic(r, helpers);
  else if (id === "kiosk") kiosk(r, helpers);
  else office(r, helpers, id);
  decorate(r, id, hid);
  // Arbeitsplatz: Kollegen und Vorgesetzte stehen im Raum und sind ansprechbar
  const job = ctx.g.player.job;
  if (job && JOB[job.id]?.place === id) {
    job.team.forEach((k, i) => {
      const side = i % 2 ? 1 : -1;
      const x = side * (w / 2 - 1.1);
      const z = -d / 2 + 2.2 + Math.floor(i / 2) * 2.2;
      r.person({ id: k.id, name: `${k.vorname} ${k.nachname}${k.boss ? " (Chef/in)" : ""}`, look: { ...lookFor(k.id), gender: k.gender, alter: k.alter, ident: true, role: k.boss ? null : JOB_ROLE[job.id] }, rank: k.boss ? 5 : 2, x, z, ry: side > 0 ? -Math.PI / 2 : Math.PI / 2, info: { colleague: k.id } });
    });
    // Eigener, markierter Arbeitsplatz gleich hinter dem Eingang: Hier beginnt der Arbeitstag
    // (vorher ging „Arbeiten“ nur übers Handy oder beim Ansprechen eines Kollegen – schwer zu finden).
    if (!r.points.some((pt) => pt.actions.some(([a]) => a === "job_arbeiten"))) {
      const j = JOB[job.id];
      const spot = freeSpot(r, [1.8, r.d / 2 - 2.6]);
      if (spot) r.point("arbeitsplatz", `Dein Arbeitsplatz · ${ctx.g.player.gender === "w" ? j.tw : j.tm}`, `Arbeitszeit ${zeitText(j, true)}`, spot[0], spot[1], [A("job_arbeiten")]);
    }
  }
  return r;
}

// Ausstattung mit echten Gegenständen (props.js): Schreibtischlampen, Wanduhr, Bücherregal,
// Büsten im Amt, Kasse im Laden, Couchtisch vor dem Sofa. Nur wo Platz ist (keine Möbel,
// keine Interaktionspunkte, keine Personen) – fehlen die Modelle (Niedrig), bleibt alles wie bisher.
const BOOK_ROOMS = new Set(["home", "partei", "presse", "ministerien", "praesidialamt", "rathaus", "vhs", "arzt"]);
const BUST_ROOMS = new Set(["rathaus", "praesidialamt", "ministerien", "bundestag", "partei"]);
const LAMP_ROOMS = new Set(["home", "partei", "presse", "rathaus", "jobcenter", "sparkasse", "arzt", "ministerien", "praesidialamt"]);
// Böden eines Regalmodells (Höhen mit vielen nach oben zeigenden Flächen), einmal je Modell
const LEVELS = new Map();
function shelfLevels(key) {
  if (LEVELS.has(key)) return LEVELS.get(key);
  const hist = new Map();
  for (const { geometry: g } of propParts(key) || []) {
    const pos = g.attributes.position, nor = g.attributes.normal;
    if (!nor) continue;
    for (let i = 0; i < pos.count; i++) if (nor.getY(i) > 0.92) {
      const y = Math.round(pos.getY(i) * 50) / 50;
      hist.set(y, (hist.get(y) || 0) + 1);
    }
  }
  const sz = propSize(key);
  const lv = [...hist.entries()].filter(([y, n]) => n >= 6 && y > 0.15 && y < sz.h - 0.25).map(([y]) => y).sort((a, b) => a - b);
  // dicht beieinander liegende Höhen (Brettober- und -unterkante) zusammenfassen
  const out = [];
  for (const y of lv) if (!out.length || y - out[out.length - 1] > 0.18) out.push(y);
  LEVELS.set(key, out);
  return out;
}
function decorate(r, id, hid) {
  if (!r.detail || !hasProp("uhr")) return;
  const R = rng(hash(id + (hid || "")) + 5);
  const W = r.w / 2, D = r.d / 2;
  const free = (x, z, hw, hd, padPt = 0.9) =>
    x - hw > -W + 0.02 && x + hw < W - 0.02 && z - hd > -D + 0.01 && z + hd < D - 1.2 &&
    !r.colliders.some((c) => x + hw > c.minX + 0.02 && x - hw < c.maxX - 0.02 && z + hd > c.minZ + 0.02 && z - hd < c.maxZ - 0.02) &&
    !r.points.some((p) => Math.abs(p.x - x) < hw + padPt && Math.abs(p.z - z) < hd + padPt) &&
    !r.npcs.some((n) => Math.abs(n.mesh.position.x - x) < hw + 0.5 && Math.abs(n.mesh.position.z - z) < hd + 0.5);
  const wallFree = (x, y, w, h) => !(r.wallItems || []).some((it) => Math.abs(it.x - x) < (it.w + w) / 2 + 0.25 && Math.abs(it.y - y) < (it.h + h) / 2 + 0.15);
  // Schreibtischlampe auf jedem zweiten Schreibtisch (hinten rechts, Schirm zur Sitzseite)
  if (LAMP_ROOMS.has(id) && !r.deskKind)
    (r.desks || []).forEach((dk, i) => {
      if (i % 2 && id !== "home") return;
      const c = Math.cos(dk.rot), s = Math.sin(dk.rot), lx = 0.6, lz = -0.2;
      r.model("schreibtischlampe", dk.x + lx * c + lz * s, dk.z - lx * s + lz * c, dk.rot + 0.5, { scale: 0.62, y: 0.785 });
      if (R() < 0.6) r.model("ordner", dk.x - 0.45 * c + 0.05 * s, dk.z + 0.45 * s + 0.05 * c, dk.rot + (R() - 0.5) * 0.5, { scale: 0.75, y: 0.785 });
    });
  // Schreibtisch-Kleinkram (seit 2.5): Stiftebecher, Notizblock oder Klemmbrett, Tacker;
  // bei der Zeitung eine Kamera, im Parteibüro ein Megafon
  if (LAMP_ROOMS.has(id) && !r.deskKind && hasProp("stifte"))
    (r.desks || []).forEach((dk, i) => {
      const c = Math.cos(dk.rot), s = Math.sin(dk.rot);
      const at = (lx, lz) => [dk.x + lx * c + lz * s, dk.z - lx * s + lz * c];
      if (R() < 0.65) r.model("stifte", ...at(-0.6, -0.27), dk.rot + (R() - 0.5) * 0.6, { scale: 0.85, y: 0.785 });
      const pick = R();
      if (pick < 0.45) r.model("notizen", ...at(0.22, 0.12), dk.rot + (R() - 0.5) * 0.5, { scale: 0.7, y: 0.785 });
      else if (pick < 0.7) r.model("klemmbrett", ...at(0.25, 0.12), dk.rot + (R() - 0.5) * 0.5, { scale: 0.9, y: 0.785 });
      else if (pick < 0.85) r.model("tacker", ...at(0.3, 0.14), dk.rot + 0.3, { y: 0.785 });
      if (i === 0 && id === "presse") r.model("fotokamera", ...at(-0.15, 0.15), dk.rot + 0.6, { y: 0.785 });
      if (i === 0 && id === "partei") r.model("megafon", ...at(-0.2, 0.1), dk.rot + 1.2, { scale: 0.85, y: 0.785 });
    });
  // Arztpraxis: Klemmbrett auf dem Empfangstresen
  if (id === "arzt" && hasProp("klemmbrett"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = ct.w / 2 - 0.45;
      r.model("klemmbrett", ct.x + lx * c, ct.z - lx * s, ct.rot + 0.3, { y: ct.h });
    }
  // Kiosk: Torte, Croissants und Brötchen auf dem Tresen
  if (id === "kiosk" && hasProp("croissant"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot);
      const on = (lx, lz) => [ct.x + lx * c + lz * s, ct.z - lx * s + lz * c];
      const L0 = -(ct.w / 2 - 0.3);
      r.model("torte", ...on(L0, 0.05), R() * 6.28, { y: ct.h });
      for (let k = 0; k < 4; k++) r.model("croissant", ...on(L0 + 0.32 + (k % 2) * 0.12, -0.08 + Math.floor(k / 2) * 0.13), ct.rot + 0.4 + (R() - 0.5) * 0.5, { y: ct.h });
      for (let k = 0; k < 3; k++) r.model("broetchen", ...on(L0 + 0.62 + k * 0.11, 0.02 + (k % 2) * 0.06), R() * 6.28, { y: ct.h });
      r.model("kuchen", ...on(0.3, 0.06), R() * 6.28, { y: ct.h });
    }
  // Supermarkt: zweiter Obst- und Gemüsetisch mit Avocados, Kiwis, Granatäpfeln, Zwiebeln, Süßkartoffeln
  if (id === "markt" && hasProp("avocado")) {
    const tw = 3.1, td = 0.9;
    for (const [x, z] of [[W - 2.2, -0.2], [W - 2.2, 1.2]]) {
      if (!free(x, z, tw / 2 + 0.1, td / 2 + 0.1, 0.8)) continue;
      r.box(tw, 0.85, td, "#8a6a4a", x, 0.43, z, { collide: true });
      ["avocado", "kiwi", "granatapfel", "zwiebel", "suesskartoffel"].forEach((kind, i) => {
        const cx = x - tw / 2 + 0.31 + i * 0.62;
        r.box(0.56, 0.04, 0.7, "#a4794d", cx, 0.87, z, { cast: false });
        for (const [bw, bd, bx, bz] of [[0.56, 0.03, 0, -0.335], [0.56, 0.03, 0, 0.335], [0.03, 0.7, -0.265, 0], [0.03, 0.7, 0.265, 0]]) r.box(bw, 0.14, bd, "#b08456", cx + bx, 0.94, z + bz, { cast: false });
        // 3 × 3 Stück je Kiste und zwei obenauf (sparsam: jedes Stück ist ein eigenes Modell)
        for (let a = 0; a < 3; a++)
          for (let b = 0; b < 3; b++) r.model(kind, cx - 0.15 + a * 0.15 + (R() - 0.5) * 0.02, z - 0.2 + b * 0.2 + (R() - 0.5) * 0.03, R() * 6.28, { scale: 0.92 + R() * 0.16, y: 0.89 });
        for (const b of [-0.1, 0.1]) r.model(kind, cx + (R() - 0.5) * 0.08, z + b, R() * 6.28, { y: 0.89 + (kind === "granatapfel" ? 0.09 : 0.06) });
      });
      // Rückwand des Tisches mit Schild
      r.box(tw, 0.7, 0.04, "#7a5a3a", x, 1.2, z - td / 2 + 0.02, { cast: false });
      r.plane(textTexture("OBST & GEMÜSE", { size: 46, bg: "#2f8f46" }), 1.6, 0.36, x, 1.3, z - td / 2 + 0.045, 0);
      break;
    }
  }
  // Wanduhr an der Rückwand, wo kein Schild hängt
  const uy = Math.min(r.h - 0.7, 2.95);
  for (const x of [W - 1.4, -W + 1.4, W * 0.45, -W * 0.45, 0]) {
    if (!wallFree(x, uy, 0.34, 0.34)) continue;
    r.model("uhr", x, -D + 0.03, 0, { scale: 1.05, y: uy - 0.17 });
    (r.wallItems ||= []).push({ x, y: uy, w: 0.34, h: 0.34 });
    break;
  }
  // Bücherregal an der Rückwand, mit Büchern auf den Böden
  if (BOOK_ROOMS.has(id) && hasProp("buecherregal")) {
    const sz = propSize("buecherregal");
    for (const x of [-W + 1.0, W - 1.0, -W + 2.6, W - 2.6, -W * 0.4, W * 0.4]) {
      const z = -D + sz.d / 2 + 0.03;
      if (!free(x, z, sz.w / 2 + 0.05, sz.d / 2, 0.6) || !wallFree(x, sz.h / 2, sz.w, sz.h)) continue;
      r.model("buecherregal", x, z, 0, { collide: true });
      (r.wallItems ||= []).push({ x, y: sz.h / 2, w: sz.w, h: sz.h });
      const lv = shelfLevels("buecherregal");
      lv.forEach((y, k) => {
        if (k % 3 === 2) return; // nicht jedes Fach voll
        for (const dx of [-0.32, 0.3]) if (R() < 0.8) r.model("buecher", x + dx, z + 0.02, (R() - 0.5) * 0.06, { scale: 0.95, y });
      });
      break;
    }
  }
  // Büsten auf Beistelltischen in den hinteren Ecken der Amtsräume
  if (BUST_ROOMS.has(id) && hasProp("buste") && hasProp("beistell"))
    for (const sx of [-1, 1]) {
      const x = sx * (W - 0.55), z = -D + 0.5;
      if (!free(x, z, 0.3, 0.25, 0.6)) continue;
      r.model("beistell", x, z, 0, { collide: true });
      r.model("buste", x, z, sx > 0 ? -0.35 : 0.35, { scale: 1.1, y: propSize("beistell").h });
    }
  // Kasse auf der Ladentheke (Tasten zur Kassiererin hinter der Theke)
  if (["markt", "getraenke", "kiosk"].includes(id) && hasProp("kasse"))
    for (const ct of (r.counters || []).slice(0, id === "markt" ? 2 : 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = ct.w / 2 - 0.45;
      r.model("kasse", ct.x + lx * c, ct.z - lx * s, ct.rot, { scale: 0.8, y: ct.h });
    }
  // Kronleuchter über dem Kabinetts- bzw. Amtstisch
  if ((id === "praesidialamt" || id === "ministerien") && hasProp("kronleuchter")) r.model("kronleuchter", 0, -1, 0, { scale: 1.15, y: r.h - 0.8 * 1.15 - 0.02 });
  // Standuhr im Rathaus und im Amtszimmer: in einer freien Ecke an der Rückwand
  if ((id === "rathaus" || id === "praesidialamt") && hasProp("standuhr")) {
    const sz = propSize("standuhr");
    for (const x of [W - 2.2, -W + 2.2, W - 3.4, -W + 3.4]) {
      const z = -D + sz.d / 2 + 0.03;
      if (!free(x, z, sz.w / 2, sz.d / 2, 0.5) || !wallFree(x, sz.h / 2, sz.w, sz.h)) continue;
      r.model("standuhr", x, z, 0, { collide: true });
      (r.wallItems ||= []).push({ x, y: sz.h / 2, w: sz.w, h: sz.h });
      break;
    }
  }
  // Hängelampen aus Industrieglas über den runden Kneipentischen
  if (id === "kneipe" && hasProp("haengelampe")) for (const [x, z] of [[3, 0], [3, 2.6], [-3, 2]]) r.model("haengelampe", x, z, 0, { y: r.h - propSize("haengelampe").h });
  // Deckenventilatoren: Wartebereich im Jobcenter, Praxis, Kiosk
  if (hasProp("ventilator"))
    for (const [x, z] of { jobcenter: [[-6.6, 2.6], [5, 0.5]], arzt: [[-3, 1.5]], kiosk: [[0, 0.8]] }[id] || []) r.model("ventilator", x, z, R() * 6.28, { y: r.h - propSize("ventilator").h - 0.01 });
  // Vase am Ende des Empfangstresens
  if (["arzt", "sparkasse"].includes(id) && hasProp("vase"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = -(ct.w / 2 - 0.3);
      r.model("vase", ct.x + lx * c, ct.z - lx * s, 0, { scale: 0.9, y: ct.h });
    }
  // seit 2.5: zweite Vase (Keramik) im Rathaus und auf dem Kabinettstisch, Radio am Ende der Theke im Gasthaus
  if (id === "rathaus" && hasProp("vase2")) r.model("vase2", 1.3, -r.d / 2 + 1.6, 0.4, { y: 1.0 }); // auf dem Pult des Stadtoberhaupts
  if (id === "jobcenter" && hasProp("vase2"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = -(ct.w / 2 - 0.3);
      r.model("vase2", ct.x + lx * c, ct.z - lx * s, 0, { scale: 0.9, y: ct.h });
    }
  if ((id === "praesidialamt" || id === "ministerien") && hasProp("vase2")) r.model("vase2", 0, -1, 0, { y: 0.78 });
  if (id === "kneipe" && hasProp("radio"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = -(ct.w / 2 - 0.4), lz = 0.1;
      r.model("radio", ct.x + lx * c + lz * s, ct.z - lx * s + lz * c, ct.rot + Math.PI, { scale: 0.55, y: ct.h });
    }
  // ---------- seit 2.6 ----------
  // Thermoskanne auf manchem Bürotisch, Videokamera bei der Zeitung
  if (LAMP_ROOMS.has(id) && id !== "home" && !r.deskKind && hasProp("thermoskanne"))
    (r.desks || []).forEach((dk, i) => {
      const c = Math.cos(dk.rot), s = Math.sin(dk.rot);
      const at = (lx, lz) => [dk.x + lx * c + lz * s, dk.z - lx * s + lz * c];
      if (i % 3 === 1) r.model("thermoskanne", ...at(-0.32, -0.3), R() * 6.28, { y: 0.785 });
      if (i === 1 && id === "presse") r.model("videokamera", ...at(-0.2, 0.08), dk.rot + 0.5, { y: 0.785 });
    });
  // Praxis: Mikroskop auf dem Tresen, eine Handbreit neben der Vase
  if (id === "arzt" && hasProp("mikroskop"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = -(ct.w / 2 - 0.75);
      r.model("mikroskop", ct.x + lx * c, ct.z - lx * s, ct.rot + Math.PI + 0.3, { y: ct.h });
    }
  // Kiosk: Postkarten zwischen Gebäck und Kuchen
  if (id === "kiosk" && hasProp("postkarten"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = -0.05, lz = 0.08;
      r.model("postkarten", ct.x + lx * c + lz * s, ct.z - lx * s + lz * c, ct.rot + Math.PI + 0.2, { y: ct.h }); // Bildseite zur Kundschaft
    }
  // Gasthaus: Krug auf der Theke
  if (id === "kneipe" && hasProp("krug"))
    for (const ct of (r.counters || []).slice(0, 1)) {
      const c = Math.cos(ct.rot), s = Math.sin(ct.rot), lx = 0.9, lz = 0.1;
      r.model("krug", ct.x + lx * c + lz * s, ct.z - lx * s + lz * c, R() * 6.28, { y: ct.h });
    }
  // Kaminuhr auf dem Pult des Stadtoberhaupts
  if (id === "rathaus" && hasProp("kaminuhr")) r.model("kaminuhr", -1.1, -r.d / 2 + 1.75, -0.2, { y: 1.0 }); // Zifferblatt zu den Besuchern
  // Rathaus und Amtssitz: goldgerahmtes Gemälde an der Rückwand
  if ((id === "rathaus" || id === "praesidialamt") && hasProp("goldrahmen")) {
    const sz = propSize("goldrahmen"), gy = 1.75;
    for (const x of [-W * 0.55, W * 0.55, -W + 1.6, W - 1.6]) {
      if (!wallFree(x, gy, sz.w, sz.h)) continue;
      r.model("goldrahmen", x, -D + sz.d / 2 + 0.03, 0, { y: gy - sz.h / 2 });
      (r.wallItems ||= []).push({ x, y: gy, w: sz.w, h: sz.h });
      break;
    }
  }
  // große Wohnungen: Spiegel mit Goldrahmen an der Ostwand
  if (id === "home" && ["altbau", "villa", "penthouse", "etw"].includes(hid) && hasProp("spiegel")) {
    const sz = propSize("spiegel");
    r.model("spiegel", W - sz.d * 0.7 - 0.03, -1.8, -Math.PI / 2, { scale: 1.4, y: 1.55 - sz.h * 0.7 });
  }
  // Ukulele am Sofa (Hobby Gitarre)
  if (id === "home" && hasProp("ukulele"))
    for (const sf of (r.sofas || []).slice(0, 1)) {
      const ax = Math.cos(sf.rot), az = -Math.sin(sf.rot);
      r.model("ukulele", sf.x + ax * 1.22, sf.z + az * 1.22, sf.rot + 0.3, {});
    }
  // Getränkemarkt: Stahlregal als Lager in einer hinteren Ecke
  if (id === "getraenke" && hasProp("stahlregal")) {
    const sz = propSize("stahlregal");
    for (const x of [W - sz.w / 2 - 0.1, -W + sz.w / 2 + 0.1]) {
      const z = -D + sz.d / 2 + 0.05;
      if (!free(x, z, sz.w / 2, sz.d / 2, 0.5)) continue;
      r.model("stahlregal", x, z, 0, { collide: true });
      // Leergut-Kisten auf den unteren drei Böden (Bodenhöhen aus dem Modell gemessen: 0,13 / 0,63 / 1,13 m)
      if (hasProp("getraenkekiste")) {
        const k = sz.w / 1.1;
        [[0.13, -1], [0.13, 1], [0.63, -1], [0.63, 1], [1.13, -1]].forEach(([y, sx], i) => r.model("getraenkekiste", x + sx * 0.255 * k, z + 0.01, (i % 2 ? 0.04 : -0.03), { scale: 0.95, y: y * (sz.h / 2.14) }));
      }
      break;
    }
  }
  // Supermarkt: Weidenkörbe mit Äpfeln und Zitronen am Obsttisch
  if (id === "markt" && hasProp("korb2")) {
    const fruits = ["apfel", "zitrone"];
    for (const [x, z] of [[-3.45, 4.3], [-3.45, 3.65], [W - 2.2, 2.3], [W - 1.5, 2.3]]) {
      if (!fruits.length) break;
      if (!free(x, z, 0.25, 0.25, 0.2)) continue;
      const k = "korb2", fruit = fruits.shift();
      if (!r.model(k, x, z, R() * 6.28, { collide: true })) continue;
      const kh = propSize(k).h;
      for (let n = 0; n < 4; n++) r.model(fruit, x + (n % 2 - 0.5) * 0.1, z + (Math.floor(n / 2) - 0.5) * 0.1, R() * 6.28, { y: kh * 0.6 });
    }
  }
  // Couchtisch vor dem Sofa, Kissen darauf
  for (const sf of r.sofas || []) {
    const fx = Math.sin(sf.rot), fz = Math.cos(sf.rot);
    if (hasProp("kissen")) r.model("kissen", sf.x - fx * 0.12, sf.z - fz * 0.12, sf.rot, { scale: 0.62, y: 0.42 });
    const x = sf.x + fx * 1.05, z = sf.z + fz * 1.05;
    const ctKind = r.sofaKind === "sofa3" && hasProp("couchtisch_rund") ? "couchtisch_rund" : "couchtisch2";
    if (ctKind === "couchtisch_rund" && free(x, z, 0.5, 0.5, 0.3) && r.model(ctKind, x, z, 0, { fit: [0.95], collide: true })) {
      const th = propSize(ctKind).h * (0.95 / propSize(ctKind).w);
      r.model("teekanne", x + 0.15, z - 0.1, sf.rot + 2.4, { y: th });
    } else if (free(x, z, 0.62, 0.32, 0.3) && r.model("couchtisch2", x, z, sf.rot + Math.PI / 2, { collide: true })) {
      // Schachbrett und Teekanne auf dem Couchtisch (Tisch liegt quer vor dem Sofa)
      const th = propSize("couchtisch2").h, ax = Math.cos(sf.rot), az = -Math.sin(sf.rot);
      r.model("schach", x - ax * 0.28, z - az * 0.28, sf.rot + 0.1, { scale: 0.92, y: th });
      r.model("teekanne", x + ax * 0.36, z + az * 0.36, sf.rot + 2.4, { y: th });
    }
    // seit 2.6: hoher Beistelltisch mit Keramikvase an der Sofa-Seite, wo Platz ist
    if (hasProp("beistell2")) {
      const ax0 = Math.cos(sf.rot), az0 = -Math.sin(sf.rot);
      for (const side of [-1, 1]) {
        const bx = sf.x + ax0 * side * 1.35 - fx * 0.15, bz = sf.z + az0 * side * 1.35 - fz * 0.15;
        if (!free(bx, bz, 0.22, 0.22, 0.2)) continue;
        r.model("beistell2", bx, bz, sf.rot, { collide: true });
        r.model("vase3", bx, bz, R() * 6.28, { scale: 0.75, y: propSize("beistell2").h });
        break;
      }
    }
    // Sessel schräg neben dem Sofa, zum Couchtisch gedreht
    const ax = Math.cos(sf.rot), az = -Math.sin(sf.rot);
    for (const side of [1, -1]) {
      const sx = sf.x + ax * side * 1.65 + fx * 0.95, sz = sf.z + az * side * 1.65 + fz * 0.95;
      if (!free(sx, sz, 0.46, 0.46, 0.4)) continue;
      r.model(r.sofaKind === "sofa" ? "sessel" : "sessel2", sx, sz, sf.rot - side * 1.1, { collide: true });
      break;
    }
  }
}

// Freie Stelle im Raum: nicht in Möbeln (Kollisionsboxen + 0,6 m), mind. 1,8 m von anderen Punkten
// und Personen entfernt; unter den freien die, die am nächsten am Wunschort liegt.
function freeSpot(r, [px, pz]) {
  let best = null;
  let bestScore = -Infinity;
  const others = [...r.points.map((p) => [p.x, p.z]), ...r.npcs.map((n) => [n.mesh.position.x, n.mesh.position.z])];
  for (let x = -r.w / 2 + 1.6; x <= r.w / 2 - 1.6; x += 0.4) {
    for (let z = -r.d / 2 + 1.6; z <= r.d / 2 - 1.5; z += 0.4) {
      if (r.colliders.some((c) => x > c.minX - 0.6 && x < c.maxX + 0.6 && z > c.minZ - 0.6 && z < c.maxZ + 0.6)) continue;
      const near = Math.min(9, ...others.map(([ox, oz]) => Math.hypot(ox - x, oz - z)));
      if (near < 1.8) continue;
      const score = Math.min(near, 3) - Math.hypot(x - px, z - pz) * 0.3;
      if (score > bestScore) {
        bestScore = score;
        best = [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
      }
    }
  }
  return best;
}

export const HAS_INTERIOR = new Set(["kiosk", "jobcenter", "home", "rathaus", "bundestag", "getraenke", "markt", "vhs", "sparkasse", "kneipe", "arzt", "partei", "presse", "ministerien", "praesidialamt"]);
