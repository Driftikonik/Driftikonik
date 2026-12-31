// =====================================================================
//  3D-Stadt · prozedurale PBR-Texturen (Farbe + Normal- + Rauheitskarte)
//  Putz, Sandstein, Backstein, Dachziegel, Beton, Asphalt mit Rissen,
//  Gehwegplatten mit Fugen, Gras, Holz, gebürstetes Metall.
//  Die Höhenkarte wird per Sobel-Filter in eine Normalenkarte umgerechnet.
//  Spieleentwickler: Niyadim
// =====================================================================
import { CanvasTexture, SRGBColorSpace, NoColorSpace, RepeatWrapping, LinearMipmapLinearFilter, TextureLoader, LoadingManager, REVISION } from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { rng } from "./textures.js";
import { ultraInit, ultraHas, ultraBuffer, onUltraChange } from "./ultra.js";

const cache = {};
function canvas(n) {
  const c = document.createElement("canvas");
  c.width = c.height = n;
  return c;
}
function tex(c, srgb) {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.anisotropy = 4;
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}
// Höhenkarte → Normalenkarte (OpenGL-Konvention, Y nach oben)
function normalFromHeight(hc, strength) {
  const n = hc.width;
  const src = hc.getContext("2d").getImageData(0, 0, n, n).data;
  const out = canvas(n);
  const ox = out.getContext("2d");
  const img = ox.createImageData(n, n);
  const H = (x, y) => src[(((y + n) % n) * n + ((x + n) % n)) * 4] / 255;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * n + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ox.putImageData(img, 0, 0);
  return out;
}
function speckle(x, n, R, count, colors, size) {
  for (let i = 0; i < count; i++) {
    x.fillStyle = colors[(R() * colors.length) | 0];
    const s = size * (0.5 + R());
    x.fillRect(R() * n, R() * n, s, s);
  }
}
function blotches(x, n, R, count, alpha, dark = true) {
  for (let i = 0; i < count; i++) {
    const cx = R() * n, cy = R() * n, r = n * (0.05 + R() * 0.15);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${dark ? "0,0,0" : "255,255,255"},${alpha * R()})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
}
function crack(x, n, R, w, color) {
  x.strokeStyle = color;
  x.lineWidth = w;
  x.beginPath();
  let px = R() * n, py = R() * n;
  x.moveTo(px, py);
  for (let k = 0; k < 14; k++) {
    px += (R() - 0.5) * n * 0.12;
    py += (R() - 0.3) * n * 0.1;
    x.lineTo(px, py);
  }
  x.stroke();
}

// Zeichnet Farbe (c), Höhe (h), Rauheit (r) für eine Materialart
const DRAW = {
  // Außenputz: feine Körnung, leichte Wolken (wird mit der Hausfarbe eingefärbt)
  plaster(c, h, r, n, R) {
    c.fillStyle = "#f2f0ec";
    c.fillRect(0, 0, n, n);
    blotches(c, n, R, 18, 0.06);
    speckle(c, n, R, n * 14, ["rgba(0,0,0,0.05)", "rgba(255,255,255,0.25)"], n / 256);
    h.fillStyle = "#808080";
    h.fillRect(0, 0, n, n);
    speckle(h, n, R, n * 40, ["#6e6e6e", "#949494", "#7a7a7a", "#8a8a8a"], n / 220);
    r.fillStyle = "#dcdcdc";
    r.fillRect(0, 0, n, n);
    speckle(r, n, R, n * 6, ["#c8c8c8", "#eeeeee"], n / 128);
  },
  // Sandsteinquader mit Fugen
  stone(c, h, r, n, R) {
    c.fillStyle = "#ebe4d6";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#9a9a9a";
    h.fillRect(0, 0, n, n);
    const rows = 4, bh = n / rows;
    for (let row = 0; row < rows; row++) {
      const cols = 2, bw = n / cols, off = row % 2 ? bw / 2 : 0;
      for (let k = -1; k < cols; k++) {
        const x0 = k * bw + off;
        const t = 0.9 + R() * 0.18;
        c.fillStyle = `rgba(${(235 * t) | 0},${(226 * t) | 0},${(208 * t) | 0},1)`;
        c.fillRect(x0 + 2, row * bh + 2, bw - 4, bh - 4);
        const g = h.createLinearGradient(0, row * bh, 0, row * bh + bh);
        g.addColorStop(0, "#b0b0b0");
        g.addColorStop(0.5, "#a4a4a4");
        g.addColorStop(1, "#949494");
        h.fillStyle = g;
        h.fillRect(x0 + 3, row * bh + 3, bw - 6, bh - 6);
      }
    }
    speckle(c, n, R, n * 10, ["rgba(0,0,0,0.06)", "rgba(255,255,255,0.2)"], n / 200);
    speckle(h, n, R, n * 20, ["#8a8a8a", "#b4b4b4"], n / 200);
    blotches(c, n, R, 10, 0.08);
    r.fillStyle = "#e0e0e0";
    r.fillRect(0, 0, n, n);
  },
  // Backstein im Läuferverband
  brick(c, h, r, n, R) {
    c.fillStyle = "#cfc8bd";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#505050";
    h.fillRect(0, 0, n, n);
    const rows = 16, bh = n / rows, bw = n / 4;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let k = -1; k < 4; k++) {
        const t = 0.78 + R() * 0.3;
        c.fillStyle = `rgb(${(255 * t) | 0},${(236 * t * (0.92 + R() * 0.1)) | 0},${(222 * t * 0.95) | 0})`;
        c.fillRect(k * bw + off + 1.5, row * bh + 1.5, bw - 3, bh - 3);
        h.fillStyle = `rgb(${(170 + R() * 30) | 0},${(170 + R() * 30) | 0},${(170 + R() * 30) | 0})`;
        h.fillRect(k * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    speckle(c, n, R, n * 8, ["rgba(0,0,0,0.08)", "rgba(255,255,255,0.12)"], n / 220);
    r.fillStyle = "#e6e6e6";
    r.fillRect(0, 0, n, n);
  },
  // Dachziegel (Biberschwanz-Reihen)
  roof(c, h, r, n, R) {
    c.fillStyle = "#c8c0b8";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#303030";
    h.fillRect(0, 0, n, n);
    const rows = 8, th = n / rows, cols = 8, tw = n / cols;
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? tw / 2 : 0;
      for (let k = -1; k <= cols; k++) {
        const x0 = k * tw + off, y0 = row * th;
        const t = 0.82 + R() * 0.26;
        c.fillStyle = `rgb(${(240 * t) | 0},${(226 * t) | 0},${(214 * t) | 0})`;
        c.beginPath();
        c.moveTo(x0 + 1, y0);
        c.lineTo(x0 + tw - 1, y0);
        c.lineTo(x0 + tw - 1, y0 + th * 0.8);
        c.quadraticCurveTo(x0 + tw / 2, y0 + th * 1.05, x0 + 1, y0 + th * 0.8);
        c.fill();
        const g = h.createLinearGradient(0, y0, 0, y0 + th);
        g.addColorStop(0, "#404040");
        g.addColorStop(1, "#d8d8d8");
        h.fillStyle = g;
        h.fillRect(x0 + 1, y0, tw - 2, th * 0.95);
      }
    }
    r.fillStyle = "#c8c8c8";
    r.fillRect(0, 0, n, n);
  },
  // Sichtbeton / Gesims
  concrete(c, h, r, n, R) {
    c.fillStyle = "#e4e4e2";
    c.fillRect(0, 0, n, n);
    blotches(c, n, R, 22, 0.07);
    speckle(c, n, R, n * 10, ["rgba(0,0,0,0.07)", "rgba(255,255,255,0.18)"], n / 220);
    h.fillStyle = "#808080";
    h.fillRect(0, 0, n, n);
    speckle(h, n, R, n * 30, ["#727272", "#8e8e8e"], n / 256);
    for (let i = 0; i < 18; i++) {
      h.fillStyle = "#606060";
      h.beginPath();
      h.arc(R() * n, R() * n, 1 + R() * 2, 0, Math.PI * 2);
      h.fill();
    }
    r.fillStyle = "#d0d0d0";
    r.fillRect(0, 0, n, n);
  },
  // Asphalt: Körnung, Flicken, feine Risse
  asphalt(c, h, r, n, R) {
    c.fillStyle = "#3f4247";
    c.fillRect(0, 0, n, n);
    blotches(c, n, R, 16, 0.18);
    blotches(c, n, R, 8, 0.05, false);
    speckle(c, n, R, n * 60, ["#3a3d42", "#4c4f54", "#55585d", "#43464b", "#5e6166"], n / 300);
    h.fillStyle = "#808080";
    h.fillRect(0, 0, n, n);
    speckle(h, n, R, n * 90, ["#6a6a6a", "#9a9a9a", "#747474", "#8c8c8c", "#a8a8a8"], n / 260);
    // wenige, feine Risse (in der Farbe dezent, im Relief sichtbar)
    for (let i = 0; i < 3; i++) {
      crack(c, n, R, n / 420, "rgba(28,28,30,0.32)");
      crack(h, n, R, n / 300, "#404040");
    }
    r.fillStyle = "#d8d8d8";
    r.fillRect(0, 0, n, n);
    speckle(r, n, R, n * 20, ["#b0b0b0", "#f0f0f0"], n / 200);
  },
  // Gehwegplatten mit Fugen
  paving(c, h, r, n, R) {
    c.fillStyle = "#a3a29c";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#3a3a3a";
    h.fillRect(0, 0, n, n);
    const k = 4, s = n / k;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k; j++) {
        const t = 0.9 + R() * 0.14;
        c.fillStyle = `rgb(${(168 * t) | 0},${(167 * t) | 0},${(160 * t) | 0})`;
        c.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
        h.fillStyle = `rgb(${(165 + R() * 20) | 0},${(165 + R() * 20) | 0},${(165 + R() * 20) | 0})`;
        h.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      }
    speckle(c, n, R, n * 20, ["rgba(0,0,0,0.08)", "rgba(255,255,255,0.15)"], n / 220);
    speckle(h, n, R, n * 30, ["#9a9a9a", "#b4b4b4"], n / 256);
    blotches(c, n, R, 6, 0.08);
    r.fillStyle = "#d4d4d4";
    r.fillRect(0, 0, n, n);
  },
  // Rasen: viele Halme in Grüntönen
  grass(c, h, r, n, R) {
    c.fillStyle = "#5d8a3e";
    c.fillRect(0, 0, n, n);
    blotches(c, n, R, 20, 0.15);
    blotches(c, n, R, 14, 0.08, false);
    h.fillStyle = "#606060";
    h.fillRect(0, 0, n, n);
    const cols = ["#4f7a33", "#6a9a45", "#7aa852", "#5a8638", "#8db35e", "#466e2c"];
    for (let i = 0; i < n * 22; i++) {
      const x = R() * n, y = R() * n, l = (2 + R() * 5) * (n / 256);
      c.strokeStyle = cols[(R() * cols.length) | 0];
      c.lineWidth = Math.max(1, n / 300);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (R() - 0.5) * l, y - l);
      c.stroke();
      h.strokeStyle = R() < 0.5 ? "#9c9c9c" : "#3c3c3c";
      h.beginPath();
      h.moveTo(x, y);
      h.lineTo(x + (R() - 0.5) * l, y - l);
      h.stroke();
    }
    r.fillStyle = "#f0f0f0";
    r.fillRect(0, 0, n, n);
  },
  // Holz (Bänke, Dielen, Türen)
  wood(c, h, r, n, R) {
    c.fillStyle = "#b98a5a";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#808080";
    h.fillRect(0, 0, n, n);
    for (let i = 0; i < n * 1.4; i++) {
      const y = R() * n;
      const a = 0.05 + R() * 0.12;
      c.strokeStyle = `rgba(${R() < 0.5 ? "60,35,15" : "255,230,190"},${a})`;
      c.lineWidth = 1 + R() * 2;
      c.beginPath();
      c.moveTo(0, y);
      for (let x = 0; x <= n; x += n / 8) c.lineTo(x, y + Math.sin(x * 0.05 + i) * 2);
      c.stroke();
      h.strokeStyle = R() < 0.5 ? "#707070" : "#909090";
      h.beginPath();
      h.moveTo(0, y);
      h.lineTo(n, y);
      h.stroke();
    }
    r.fillStyle = "#b4b4b4";
    r.fillRect(0, 0, n, n);
  },
  // gebürstetes Metall
  metal(c, h, r, n, R) {
    c.fillStyle = "#c4c8ce";
    c.fillRect(0, 0, n, n);
    h.fillStyle = "#808080";
    h.fillRect(0, 0, n, n);
    for (let i = 0; i < n * 3; i++) {
      const y = R() * n;
      c.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.05})`;
      c.fillRect(0, y, n, 1);
      h.fillStyle = R() < 0.5 ? "#7a7a7a" : "#868686";
      h.fillRect(0, y, n, 1);
    }
    r.fillStyle = "#6a6a6a";
    r.fillRect(0, 0, n, n);
    speckle(r, n, R, n * 8, ["#5a5a5a", "#7a7a7a"], n / 128);
  },
};
const STRENGTH = { plaster: 2.2, stone: 4, brick: 5, roof: 6, concrete: 2, asphalt: 3.2, paving: 5, grass: 3, wood: 2, metal: 1.2 };

// ---- Oberflächenfotos (Poly Haven, CC0; tools/tex/make_tex.py) ----
// Ab „Mittel“ ersetzen Fotos die gemalten Karten für Asphalt, Gehwegplatten, Putz,
// Sandstein und Dachziegel. Die Farbe der Fotos ist auf die der gemalten Karten
// abgeglichen; die Hausfarbe tönt sie wie bisher.
const PHOTO = {};
// Wie viele Fotos auf eine gemalte Kachel kommen (Fotos zeigen 2–2,5 m, die gemalten
// Kacheln sind je Art verschieden groß)
const PHOTO_SCALE = { asphalt: [2.4, 2.4], paving: [1, 1], plaster: [2, 2], stone: [1.1, 1.1], roof: [0.67, 0.5] };
// Fassadenfotos der Häuserzeilen (tools/tex/make_facades.py). Diese Arten werden mit
// Weltkoordinaten in Metern belegt: „scale“ ist hier die Wiederholung je Meter
// (1 / Breite des Fotos in Metern). Ohne Fotos (Stufe Niedrig, file://) springt die
// gemalte Verwandte ein, mit deren eigener Kachelgröße.
const FACADE = { fbrick: [1.2, "brick", 3.2], fklinker: [1.1, "brick", 3.2], fsand: [2.2, "stone", 2.6], fbeton: [3.6, "concrete", 4] };
for (const [k, [m]] of Object.entries(FACADE)) PHOTO_SCALE[k] = [1 / m, 1 / m];
// Innenraum-Böden (seit 2.7, tools/tex/make_tex.py): Fotos von Holzdielen, Parkett und Fliesen.
// Breite des Fotos in Metern; die Räume legen sie in Metern aus (floorMaps in interiors.js).
// Sie gehören nicht zum Ultra-Paket „Schärfere Oberflächen“ und kommen immer als JPG.
// Fotos ohne Ultra-Gegenstück: Böden und (seit 2.7) Stoffe für Betten; Zahl = Meter je Bildkachel
const FLOOR_M = { boden_eiche: 1.5, boden_dielen: 1.4, boden_parkett: 2.0, boden_bohlen: 2.0, fliese_schach: 2.0, stoff_leinen: 0.35, stoff_samt: 0.5, stoff_strick: 0.4 };
const FLOOR_SCALE = Object.fromEntries(Object.entries(FLOOR_M).map(([k, m]) => [k, [1 / m, 1 / m]]));
// Rasen (seit 2.7, Foto statt gemalter Halme): Die Wiesen rechnen in Kacheln der gemalten
// Karte (4,5 m); das Foto deckt 3 m ab → 1,5-fach wiederholen
FLOOR_SCALE.grass = [1.5, 1.5];
// Fotoset einer Art, falls geladen (sonst null: dann bleibt die gemalte Karte)
export const photoSet = (kind) => PHOTO[kind] || null;
let photoP = null;
// Welche Bilder gerade gelten: "ultra-2048" (Ultra-Paket), "jpg-1024", "jpg-512" oder "" (gemalt)
export const PHOTO_INFO = { source: "", format: "" };

// ---- Ultra-Paket „Schärfere Oberflächen“ (tools/tex/make_ultra_tex.py) ----
// Dieselben Fotos in 2048 Pixeln (Rauheit 1024) als KTX2/UASTC. Die werden auf dem Gerät in das
// gepackte Format der Grafikkarte umgesetzt (ASTC am Handy, BC7 am Computer, sonst ETC2/BC3) und
// brauchen dort nur ein Viertel des Speichers eines JPGs gleicher Größe (alle 27 Karten ≈ 115 MB).
// Kann die Grafikkarte keines dieser Formate, bleiben die JPGs (ungepackt wären es ≈ 450 MB).
const ULTRA_TAGS = ["c", "n", "r"];
const GPU_FORMATS = ["WEBGL_compressed_texture_astc", "EXT_texture_compression_bptc", "WEBGL_compressed_texture_etc", "WEBGL_compressed_texture_s3tc"];
// Prüft auf einer kurzen Probe-Leinwand, welche gepackten Formate die Grafikkarte kann
function gpuSupport(loader) {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    const ok = GPU_FORMATS.some((n) => gl.getExtension(n));
    if (ok) loader.detectSupport({ extensions: { has: (n) => !!gl.getExtension(n), get: (n) => gl.getExtension(n) } });
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch {
    return false;
  }
}
async function loadUltraPhotos(base) {
  await ultraInit();
  const kinds = Object.keys(PHOTO_SCALE);
  if (!ultraSurfaces()) return false;
  // Umsetzer (basis_transcoder.js/.wasm) liegt im Spiel unter assets/basis/; ?v= hält ihn passend zur three-Version
  const manager = new LoadingManager();
  manager.setURLModifier((u) => (u.includes("basis_transcoder") ? u + "?v=" + REVISION : u));
  const L = new KTX2Loader(manager).setTranscoderPath(base.replace(/tex\/$/, "basis/"));
  if (!gpuSupport(L)) {
    console.warn("Ultra-Oberflächen: Grafikkarte kann keine gepackten Texturen – es bleiben die normalen Fotos.");
    return false;
  }
  const made = [];
  try {
    const one = async (kind, tag) => {
      const buf = await ultraBuffer(`tex/${kind}_${tag}.ktx2`);
      const t = await new Promise((ok, no) => L.parse(buf, ok, no));
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = tag === "c" ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = 4;
      made.push(t);
      return t;
    };
    const sets = {};
    for (const kind of kinds) {
      const [map, normalMap, roughnessMap] = await Promise.all(ULTRA_TAGS.map((t) => one(kind, t)));
      sets[kind] = { map, normalMap, roughnessMap };
    }
    return { sets, source: "ultra-2048", format: made[0]?.format ?? "" };
  } catch (e) {
    console.warn("Ultra-Oberflächen nicht lesbar:", e?.message || e);
    made.forEach((t) => t.dispose());
    return false;
  } finally {
    L.dispose();
  }
}

async function loadJpgPhotos(base, n, kinds = Object.keys(PHOTO_SCALE)) {
  const L = new TextureLoader();
  const one = (kind, tag) =>
    L.loadAsync(`${base}${kind}_${tag}_${n}.jpg?v=1`).then((t) => {
      t.wrapS = t.wrapT = RepeatWrapping;
      t.colorSpace = tag === "c" ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = 4;
      return t;
    });
  const sets = {};
  await Promise.all(
    kinds.map((kind) =>
      Promise.all([one(kind, "c"), one(kind, "n"), one(kind, "r")]).then(([map, normalMap, roughnessMap]) => {
        sets[kind] = { map, normalMap, roughnessMap };
      })
    )
  );
  return { sets, source: "jpg-" + n, format: "" };
}
const ultraSurfaces = () => Object.keys(PHOTO_SCALE).every((k) => ULTRA_TAGS.every((t) => ultraHas(`tex/${k}_${t}.ktx2`)));
// Geladen wird beim Start der Welt. Gleiche Stufe → dieselben Bilder wie beim letzten Mal.
// Andere Stufe, oder das Oberflächen-Paket kam dazu bzw. wurde entfernt → neu laden
// (vorher blieben bis zum Neustart der App die Bilder der ersten Welt, auch auf „Niedrig“).
let photoKey = "", photoGen = 0, photoDone = false;
onUltraChange(() => {
  if (photoDone && photoKey.endsWith("|1") && ultraSurfaces() !== (PHOTO_INFO.source === "ultra-2048")) photoP = null;
});
export function loadPhotoTextures(tier, base = "assets/tex/", touch = false, ultra = false) {
  const key = `${tier}|${touch ? 1 : 0}|${ultra ? 1 : 0}`;
  if (photoP && key === photoKey) return photoP;
  const gen = ++photoGen;
  photoKey = key;
  photoDone = false;
  const use = (res) => {
    if (gen !== photoGen) return false;
    for (const k of Object.keys(PHOTO)) delete PHOTO[k];
    PHOTO_INFO.source = res?.source || "";
    PHOTO_INFO.format = res?.format || "";
    if (!res) return false;
    for (const [kind, set] of Object.entries(res.sets)) {
      Object.defineProperty(set, "scale", { value: PHOTO_SCALE[kind] || FLOOR_SCALE[kind], enumerable: false });
      PHOTO[kind] = set;
    }
    return true;
  };
  // Handy: auch auf „Hoch“ 512er Bilder (auf dem kleinen Bildschirm kaum Unterschied, spart ~60 MB Grafikspeicher)
  const n = tier === "hoch" && !touch ? 1024 : 512;
  let job;
  if (tier === "niedrig" || (typeof location !== "undefined" && location.protocol === "file:")) job = Promise.resolve(null);
  else
    job = (ultra ? loadUltraPhotos(base).catch(() => false) : Promise.resolve(false))
      .then((r) => r || loadJpgPhotos(base, n))
      // Böden dazu; fehlen sie, bleiben die Fotos der Stadt trotzdem
      .then((res) =>
        loadJpgPhotos(base, n, Object.keys(FLOOR_SCALE))
          .then((f) => (Object.assign(res.sets, f.sets), res))
          .catch((e) => (console.warn("Bodenfotos fehlen:", e?.message || e), res))
      )
      .catch((e) => {
        console.warn("Oberflächenfotos fehlen:", e?.message || e);
        return null;
      });
  photoP = job.then(use).finally(() => gen === photoGen && (photoDone = true));
  return photoP;
}

// Liefert { map, normalMap, roughnessMap } (geteilt, je Art und Größe)
export function pbrSet(kind, size = 512) {
  if (PHOTO[kind]) return PHOTO[kind];
  if (FACADE[kind]) {
    const [, alias, tile] = FACADE[kind];
    const key = kind + size;
    if (!cache[key]) {
      cache[key] = { ...pbrSet(alias, size) };
      Object.defineProperty(cache[key], "scale", { value: [1 / tile, 1 / tile], enumerable: false });
    }
    return cache[key];
  }
  const key = kind + size;
  if (cache[key]) return cache[key];
  const R = rng(kind.length * 977 + size);
  const cc = canvas(size), hc = canvas(size), rc = canvas(size);
  DRAW[kind](cc.getContext("2d"), hc.getContext("2d"), rc.getContext("2d"), size, R);
  const set = { map: tex(cc, true), normalMap: tex(normalFromHeight(hc, STRENGTH[kind] || 2), false), roughnessMap: tex(rc, false) };
  cache[key] = set;
  return set;
}
// Kopie mit eigener Wiederholung (Bild bleibt geteilt)
export function pbrRepeat(set, rx, ry) {
  const out = {};
  const [sx, sy] = set.scale || [1, 1];
  for (const [k, t] of Object.entries(set)) {
    const c = t.clone();
    c.repeat.set(rx * sx, ry * sy);
    c.needsUpdate = true;
    out[k] = c;
  }
  return out;
}
