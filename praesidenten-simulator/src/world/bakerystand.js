// Bäckerei-Stand „Kesselkorn“ auf dem Marktplatz (seit E41): ein echter Verkaufsstand statt
// brauner Kiste. Holztheke aus senkrechten Brettern mit Sockel und Schild, helle Arbeitsplatte,
// Brottheke mit schräger Glasscheibe und Weidenkörben voller Brötchen, Brezeln, Laugenstangen
// und Laibe, Kuchen auf der Glasablage, Brotregal hinten, Kaffeemaschine, Baguettekorb,
// Holzgestell mit gestreifter Stoffmarkise (leicht durchhängend) und gezacktem Volant,
// Kopfschild, Lichterkette (nachts an) und Kundenstopper mit den Preisen aus dem Spiel.
// Alles nach Material zusammengefasst: wenige Zeichenaufrufe.
import { Group, Mesh, BoxGeometry, PlaneGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry, CircleGeometry, TubeGeometry, CatmullRomCurve3, Vector3, Color, CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, glass } from "./materials.js";
import { rng } from "./textures.js";
import { PAUSE } from "../needs.js";

const FONT = `"Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
const SERIF = `Georgia, "Times New Roman", serif`;

function tex(w, h, draw, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

// Theke: senkrechte geölte Eichenbretter mit Fugen, Maserung, Ästen, unten Spritzschmutz
function plankTexture() {
  return tex(512, 256, (x, w, h) => {
    const R = rng(71);
    const n = 14, pw = w / n;
    for (let i = 0; i < n; i++) {
      const v = 0.86 + R() * 0.24;
      x.fillStyle = `rgb(${(162 * v) | 0},${(112 * v) | 0},${(68 * v) | 0})`;
      x.fillRect(i * pw, 0, pw + 1, h);
      for (let k = 0; k < 9; k++) {
        x.strokeStyle = `rgba(70,40,18,${0.1 + R() * 0.14})`;
        x.lineWidth = 0.6 + R() * 1.1;
        const gx = i * pw + 3 + R() * (pw - 6), ph = R() * 6;
        x.beginPath();
        for (let y = 0; y <= h; y += 16) x.lineTo(gx + Math.sin(y * 0.03 + ph) * 1.6, y);
        x.stroke();
      }
      if (R() < 0.35) {
        x.fillStyle = "rgba(60,34,14,0.55)";
        x.beginPath();
        x.ellipse(i * pw + pw / 2 + (R() - 0.5) * 10, R() * h, 2.5, 5, 0, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = "#2c1b0e";
      x.fillRect(i * pw, 0, 2, h);
      x.fillStyle = "rgba(255,226,180,0.22)";
      x.fillRect(i * pw + 2, 0, 1, h);
    }
    let g = x.createLinearGradient(0, h, 0, h - 60);
    g.addColorStop(0, "rgba(40,26,12,0.45)");
    g.addColorStop(1, "rgba(40,26,12,0)");
    x.fillStyle = g;
    x.fillRect(0, h - 60, w, 60);
    g = x.createLinearGradient(0, 0, 0, 16);
    g.addColorStop(0, "rgba(0,0,0,0.4)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, w, 16);
  });
}
// Arbeitsplatte: helle Eiche, lange Maserung
function oakTexture() {
  return tex(512, 128, (x, w, h) => {
    const R = rng(72);
    x.fillStyle = "#c79f6b";
    x.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) {
      x.strokeStyle = `rgba(${R() < 0.5 ? "120,80,40" : "230,200,150"},${0.08 + R() * 0.12})`;
      x.lineWidth = 0.6 + R() * 1.4;
      const y0 = R() * h, ph = R() * 6;
      x.beginPath();
      for (let xx = 0; xx <= w; xx += 16) x.lineTo(xx, y0 + Math.sin(xx * 0.012 + ph) * 3);
      x.stroke();
    }
  });
}
// Weidengeflecht: waagerechte Stränge, abwechselnd vor und hinter den Staken
function wickerTexture() {
  return tex(128, 64, (x, w, h) => {
    x.fillStyle = "#5e4021";
    x.fillRect(0, 0, w, h);
    for (let r = 0; r < h / 8; r++) {
      for (let c = 0; c < w / 16; c++) {
        const front = (r + c) % 2 === 0;
        const g = x.createLinearGradient(0, r * 8, 0, r * 8 + 8);
        g.addColorStop(0, front ? "#e0bb7e" : "#a57a44");
        g.addColorStop(0.5, front ? "#c79a5c" : "#8e6536");
        g.addColorStop(1, front ? "#8e6536" : "#6a4a26");
        x.fillStyle = g;
        x.beginPath();
        x.ellipse(c * 16 + 8, r * 8 + 4, front ? 8.5 : 6.5, 3.4, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
  }, true);
}
// Markisenstoff: 9 Bahnen rot/creme, Webstruktur, Nähte, zu den Rändern etwas verschmutzt
const STRIPES = 9;
function stripeBase(x, w, h, R) {
  const sw = w / STRIPES;
  for (let i = 0; i < STRIPES; i++) {
    x.fillStyle = i % 2 ? "#ece3cf" : "#b3302a";
    x.fillRect(i * sw, 0, sw + 1, h);
    x.fillStyle = "rgba(0,0,0,0.18)";
    x.fillRect(i * sw, 0, 1.5, h);
  }
  for (let k = 0; k < 900; k++) {
    x.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.04})`;
    x.fillRect(R() * w, R() * h, 1 + R() * 10, 1);
  }
}
function clothTexture() {
  return tex(512, 256, (x, w, h) => {
    const R = rng(73);
    stripeBase(x, w, h, R);
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(50,40,30,0.22)");
    g.addColorStop(0.2, "rgba(50,40,30,0)");
    g.addColorStop(0.85, "rgba(50,40,30,0)");
    g.addColorStop(1, "rgba(50,40,30,0.18)");
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  });
}
// Volant: gleiche Bahnen, unten je Bahn ein Bogen (Alpha), oben eine Saumnaht
function valanceTexture() {
  return tex(512, 64, (x, w, h) => {
    const R = rng(74);
    stripeBase(x, w, h, R);
    x.fillStyle = "rgba(0,0,0,0.25)";
    x.fillRect(0, 5, w, 1.5);
    // Alpha Pixel für Pixel: oben 40 px voller Stoff, darunter je Bahn ein Halbbogen
    const sw = w / STRIPES;
    const img = x.getImageData(0, 0, w, h);
    for (let yy = 40; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const cx = Math.floor(xx / sw) * sw + sw / 2;
        const u = (xx - cx) / (sw / 2), v = (yy - 40) / 22;
        if (u * u + v * v > 1) img.data[(yy * w + xx) * 4 + 3] = 0;
      }
    }
    x.putImageData(img, 0, 0);
  });
}
// Ähre als kleine Verzierung auf Schildern
function wheat(x, cx, cy, s, col, flip = 1) {
  x.strokeStyle = col;
  x.fillStyle = col;
  x.lineWidth = 2 * s;
  x.beginPath();
  x.moveTo(cx, cy + 26 * s);
  x.quadraticCurveTo(cx + 4 * s * flip, cy, cx + 2 * s * flip, cy - 26 * s);
  x.stroke();
  for (let k = 0; k < 5; k++) {
    for (const sd of [-1, 1]) {
      x.beginPath();
      x.ellipse(cx + (2.4 + sd * 4.5) * s * flip - k * 0.2 * s, cy - 20 * s + k * 8 * s, 2.6 * s, 5.5 * s, sd * 0.5, 0, Math.PI * 2);
      x.fill();
    }
  }
}
function signTexture(text) {
  return tex(1024, 100, (x, w, h) => {
    const R = rng(75);
    x.fillStyle = "#213c2b";
    x.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) {
      x.strokeStyle = `rgba(0,0,0,${0.06 + R() * 0.08})`;
      x.lineWidth = 1;
      const y = R() * h;
      x.beginPath();
      x.moveTo(0, y);
      x.lineTo(w, y + (R() - 0.5) * 4);
      x.stroke();
    }
    x.strokeStyle = "#c9a95e";
    x.lineWidth = 3;
    x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = "#f0dca6";
    x.font = `700 56px ${SERIF}`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.shadowColor = "rgba(0,0,0,0.55)";
    x.shadowOffsetY = 2;
    x.shadowBlur = 3;
    x.fillText(text, w / 2, h / 2 + 3);
    x.shadowColor = "transparent";
    wheat(x, 70, 50, 1.1, "#d6b66a", 1);
    wheat(x, w - 70, 50, 1.1, "#d6b66a", -1);
  });
}
// Ovales Schild an der Theke
function plaqueTexture() {
  return tex(512, 192, (x, w, h) => {
    x.fillStyle = "#4a2c14";
    x.beginPath();
    x.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#efe3c4";
    x.beginPath();
    x.ellipse(w / 2, h / 2, w / 2 - 12, h / 2 - 12, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#4a2c14";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = `italic 700 66px ${SERIF}`;
    x.fillText("Kesselkorn", w / 2, h / 2 - 14);
    x.font = `600 28px ${FONT}`;
    x.fillText("BÄCKEREI · KONDITOREI", w / 2, h / 2 + 42);
    wheat(x, 74, h / 2, 1.2, "#b08a45", 1);
    wheat(x, w - 74, h / 2, 1.2, "#b08a45", -1);
  });
}
// Kreidetafel mit den echten Spielpreisen
function chalkTexture() {
  return tex(256, 400, (x, w, h) => {
    const R = rng(76);
    x.fillStyle = "#262c2b";
    x.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) {
      x.fillStyle = `rgba(255,255,255,${0.02 + R() * 0.03})`;
      x.beginPath();
      x.ellipse(R() * w, R() * h, 10 + R() * 30, 3 + R() * 8, R() * 3, 0, Math.PI * 2);
      x.fill();
    }
    const chalk = (t, y, size, col, align = "center", xx = w / 2, weight = 600) => {
      x.font = `italic ${weight} ${size}px ${FONT}`;
      x.textAlign = align;
      x.fillStyle = col;
      x.globalAlpha = 0.45;
      x.fillText(t, xx + 0.8, y + 0.6);
      x.globalAlpha = 0.92;
      x.fillText(t, xx, y);
      x.globalAlpha = 1;
    };
    chalk("Heute frisch!", 56, 40, "#f4d77a", "center", w / 2, 700);
    x.strokeStyle = "rgba(244,215,122,0.8)";
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(44, 70);
    x.bezierCurveTo(100, 80, 160, 62, 214, 72);
    x.stroke();
    const eur = (v) => v.toFixed(2).replace(".", ",") + " €";
    [["Belegtes Brötchen", PAUSE.broetchen?.geld], ["Laugenbrezel", PAUSE.brezel?.geld], ["Cappuccino", PAUSE.cappuccino?.geld]].forEach(([n, v], k) => {
      const y = 128 + k * 62;
      chalk(n, y, 27, "#f2f0ea", "left", 18);
      if (v) chalk(eur(v), y + 28, 27, "#f2f0ea", "right", w - 18, 700);
    });
    // Brezel in Kreide
    x.strokeStyle = "rgba(242,240,234,0.85)";
    x.lineWidth = 4;
    x.beginPath();
    const cx = w / 2, cy = 340;
    x.moveTo(cx - 22, cy + 10);
    x.bezierCurveTo(cx - 10, cy - 10, cx + 30, cy - 40, cx + 40, cy - 14);
    x.bezierCurveTo(cx + 48, cy + 8, cx + 24, cy + 30, cx, cy + 30);
    x.bezierCurveTo(cx - 24, cy + 30, cx - 48, cy + 8, cx - 40, cy - 14);
    x.bezierCurveTo(cx - 30, cy - 40, cx + 10, cy - 10, cx + 22, cy + 10);
    x.stroke();
  });
}

// Farbe je Ecke (Backwaren, Becher, Tüten): Kruste oben dunkler, unten heller
function colorize(g, fn) {
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const c = new Color();
  for (let i = 0; i < p.count; i++) {
    fn(c, p.getX(i), p.getY(i), p.getZ(i), i);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}
const C = (h) => new Color(h);
const mix = (c, a, b, t) => c.copy(a).lerp(b, Math.min(1, Math.max(0, t)));
const CRUST = { top: C("#9c5a26"), side: C("#c98a45"), bottom: C("#dcae6c"), cut: C("#e8c58f"), flour: C("#e6d3ad"), lye: C("#5a2b0e"), lye2: C("#7b4016"), salt: C("#f4f1ea"), rye: C("#5e3a20"), seed: C("#3a2a1a") };

function rollGeo(R, seeded) {
  const g = new SphereGeometry(0.042, 12, 8);
  colorize(g, (c, x, y, z) => {
    const t = (y / 0.042) * 0.5 + 0.5;
    mix(c, CRUST.bottom, t > 0.5 ? CRUST.top : CRUST.side, t > 0.5 ? (t - 0.5) * 2 : t * 2);
    if (seeded) {
      if (t > 0.45 && R() < 0.35) c.copy(R() < 0.5 ? CRUST.seed : CRUST.flour);
    } else if (y > 0.012 && Math.abs(z + x * 0.2) < 0.007) c.copy(CRUST.cut);
  });
  g.scale(1.22, 0.68, 1);
  return g;
}
function loafGeo(R, dark) {
  const g = new SphereGeometry(0.1, 16, 10);
  colorize(g, (c, x, y, z) => {
    const t = (y / 0.1) * 0.5 + 0.5;
    mix(c, CRUST.bottom, dark ? CRUST.rye : CRUST.top, t);
    if (dark && t > 0.55 && R() < 0.3) c.lerp(CRUST.flour, 0.7);
    if (!dark && y > 0.03) {
      const f = (((x + z * 0.7) / 0.055) % 1 + 1) % 1;
      if (f < 0.2) c.copy(CRUST.cut);
    }
  });
  g.scale(1.55, 0.62, 1);
  return g;
}
// Brezel: Bauch unten, zwei Arme verschlungen, Enden auf dem Bauch (flach in x/z)
const PRETZEL = [[-0.05, -0.024], [-0.012, 0.016], [0.032, 0.046], [0.07, 0.032], [0.082, -0.008], [0.062, -0.046], [0, -0.062], [-0.062, -0.046], [-0.082, -0.008], [-0.07, 0.032], [-0.032, 0.046], [0.012, 0.016], [0.05, -0.024]];
function pretzelGeo(R) {
  const pts = PRETZEL.map(([x, z], i) => new Vector3(x, 0.011 + (i === 11 ? 0.012 : 0), z));
  const g = new TubeGeometry(new CatmullRomCurve3(pts), 64, 0.0105, 7, false);
  colorize(g, (c, x, y) => {
    mix(c, CRUST.lye2, CRUST.lye, y / 0.03);
    if (y > 0.014 && R() < 0.1) c.copy(CRUST.salt);
  });
  return g;
}
function stickGeo(R) {
  const g = new CapsuleGeometry(0.018, 0.14, 4, 8);
  colorize(g, (c, x) => {
    mix(c, CRUST.lye2, CRUST.lye, x / 0.02 + 0.5);
    if (x > 0.008 && R() < 0.12) c.copy(CRUST.salt);
  });
  g.rotateZ(Math.PI / 2);
  return g;
}
function baguetteGeo() {
  const g = new CapsuleGeometry(0.03, 0.56, 4, 10);
  colorize(g, (c, x, y, z) => {
    mix(c, CRUST.bottom, CRUST.top, x / 0.06 + 0.5);
    if (x > 0.018) {
      const f = (((y - z * 0.8) / 0.1) % 1 + 1) % 1;
      if (f < 0.22) c.copy(CRUST.cut);
    }
  });
  return g;
}

export function buildBakeryStand(city, B) {
  const q = city.q;
  const R = rng(4242);
  const grp = new Group();
  grp.position.set(B.x + 2.8, 0, B.z);
  grp.rotation.y = -Math.PI / 2; // Kundenseite (lokal +z) zeigt nach -x zur Platzmitte
  const clothTex = clothTexture();
  const valTex = valanceTexture();
  const valSideTex = valTex.clone();
  valSideTex.wrapS = RepeatWrapping;
  valSideTex.repeat.set(2.5 / 3.72, 1);
  valSideTex.needsUpdate = true;
  const signTex = signTexture("BÄCKEREI KESSELKORN");
  const backTex = signTexture("KESSELKORN · BACKWAREN");
  const M = {
    wood: surface("#5a3b23", { roughness: 0.72 }),
    planks: surface("#ffffff", { map: plankTexture(), roughness: 0.78 }),
    top: surface("#ffffff", { map: oakTexture(), roughness: 0.45 }),
    steel: metal("#c6cbd1", { roughness: 0.3 }),
    // Vitrinenglas als echtes Glas (kaum Metallanteil): spiegelt schwach, ohne grelle Lichtpunkte der Laternen
    glass: glass("#e4f2f6", { opacity: 0.18, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.0, depthWrite: false }),
    goods: surface("#ffffff", { vertexColors: true, roughness: 0.62 }),
    wicker: surface("#ffffff", { map: wickerTexture(), roughness: 0.85, side: DoubleSide }),
    // Markisenstoff scheint etwas durch (Sonne von oben): leicht selbstleuchtend mit dem Streifenmuster,
    // sonst wäre die Unterseite, die man vom Platz aus sieht, fast schwarz
    cloth: surface("#ffffff", { map: clothTex, emissive: "#ffffff", emissiveMap: clothTex, emissiveIntensity: 0.16, roughness: 0.92, side: DoubleSide }),
    valance: surface("#ffffff", { map: valTex, emissive: "#ffffff", emissiveMap: valTex, emissiveIntensity: 0.1, alphaTest: 0.5, roughness: 0.92, side: DoubleSide }),
    valSide: surface("#ffffff", { map: valSideTex, emissive: "#ffffff", emissiveMap: valSideTex, emissiveIntensity: 0.1, alphaTest: 0.5, roughness: 0.92, side: DoubleSide }),
    sign: surface("#ffffff", { map: signTex, emissive: "#8a7a58", emissiveMap: signTex, emissiveIntensity: 0, roughness: 0.55 }),
    backSign: surface("#ffffff", { map: backTex, emissive: "#8a7a58", emissiveMap: backTex, emissiveIntensity: 0, roughness: 0.55 }),
    plaque: surface("#ffffff", { map: plaqueTexture(), alphaTest: 0.5, roughness: 0.6 }),
    dark: surface("#1c1e21", { roughness: 0.45 }),
    bulb: surface("#fff4d6", { emissive: "#ffc36b", emissiveIntensity: 0, roughness: 0.3 }),
    led: surface("#fff8e8", { emissive: "#ffe2b0", emissiveIntensity: 0, roughness: 0.4 }),
  };
  city.nightMats.push(M.sign, M.backSign, M.bulb, M.led);
  const parts = {};
  const put = (key, g) => ((parts[key] ||= []).push(g), g);
  const box = (key, w, h, d, x, y, z, fn) => {
    const g = new BoxGeometry(w, h, d);
    if (fn) colorize(g, fn);
    g.translate(x, y, z);
    return put(key, g);
  };
  const plane = (key, w, h, x, y, z, ry = 0) => {
    const g = new PlaneGeometry(w, h);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return put(key, g);
  };

  // ---------- Theke ----------
  box("wood", 3.36, 0.1, 1.06, 0, 0.05, 0);
  box("planks", 3.4, 0.85, 1.1, 0, 0.525, 0);
  plane("plaque", 0.9, 0.34, 0, 0.56, 0.552);
  box("top", 3.5, 0.05, 1.2, 0, 0.975, 0);
  const TOP = 1.0;

  // ---------- Brottheke (vordere Hälfte der Platte) ----------
  box("steel", 2.7, 0.02, 0.52, 0, TOP + 0.01, 0.29);
  for (const sx of [-1, 1]) {
    box("glass", 0.01, 0.42, 0.5, sx * 1.35, TOP + 0.23, 0.29);
    box("steel", 0.02, 0.44, 0.02, sx * 1.355, TOP + 0.22, 0.545);
    box("steel", 0.02, 0.44, 0.02, sx * 1.355, TOP + 0.22, 0.04);
  }
  {
    const L = Math.hypot(0.25, 0.42), a = Math.atan2(0.25, 0.42);
    const g = new BoxGeometry(2.7, L, 0.008);
    g.rotateX(-a);
    g.translate(0, TOP + 0.23, 0.425);
    put("glass", g);
  }
  box("glass", 2.7, 0.01, 0.38, 0, TOP + 0.445, 0.12);
  box("steel", 2.72, 0.02, 0.02, 0, TOP + 0.445, 0.31);
  box("steel", 2.72, 0.02, 0.02, 0, TOP + 0.02, 0.55);
  box("led", 2.6, 0.008, 0.02, 0, TOP + 0.435, 0.1);

  // Weidenkörbe mit Backwaren
  const heap = (cx, cz, n, make, yRaise = 0) => {
    const pts = [];
    for (let t = 0; pts.length < n && t < n * 40; t++) {
      const u = R() * 2 - 1, v = R() * 2 - 1;
      if (u * u + v * v > 1) continue;
      const px = cx + u * 0.17, pz = cz + v * 0.095;
      if (pts.some(([ax, az]) => Math.hypot(ax - px, az - pz) < 0.075)) continue;
      pts.push([px, pz]);
      const g = make();
      g.rotateY(R() * Math.PI * 2);
      g.translate(px, TOP + 0.04 + yRaise + 0.025 * (1 - u * u - v * v), pz);
      put("goods", g);
    }
  };
  [-1.04, -0.52, 0, 0.52, 1.04].forEach((bxp, k) => {
    const rim = new CylinderGeometry(0.16, 0.13, 0.075, 24, 1, true);
    rim.scale(1.45, 1, 1);
    rim.translate(bxp, TOP + 0.02 + 0.0375, 0.29);
    put("wicker", rim);
    const bot = new CircleGeometry(0.13, 20);
    bot.rotateX(-Math.PI / 2);
    bot.scale(1.45, 1, 1);
    bot.translate(bxp, TOP + 0.022, 0.29);
    put("wicker", bot);
    if (k === 0) heap(bxp, 0.29, 10, () => rollGeo(R, false));
    if (k === 1) {
      for (let i = 0; i < 5; i++) {
        const g = pretzelGeo(R);
        g.rotateX((R() - 0.5) * 0.5);
        g.rotateY(R() * Math.PI * 2);
        g.translate(bxp + (i - 2) * 0.07, TOP + 0.035 + (i % 2) * 0.02, 0.29 + (R() - 0.5) * 0.1);
        put("goods", g);
      }
    }
    if (k === 2) {
      for (const dz of [-0.055, 0.055]) {
        const g = loafGeo(R, dz > 0);
        g.scale(0.9, 0.9, 0.62);
        g.translate(bxp, TOP + 0.075, 0.29 + dz);
        put("goods", g);
      }
    }
    if (k === 3) heap(bxp, 0.29, 10, () => rollGeo(R, true));
    if (k === 4) {
      for (let i = 0; i < 7; i++) {
        const g = stickGeo(R);
        g.rotateY((R() - 0.5) * 0.5);
        g.translate(bxp + (R() - 0.5) * 0.06, TOP + 0.045 + (i % 3) * 0.022, 0.29 + (i - 3) * 0.032);
        put("goods", g);
      }
    }
  });
  // Kuchen auf der Glasablage (Streusel und Kirsch)
  for (const [tx, cherry] of [[-0.62, false], [0.62, true]]) {
    box("steel", 0.5, 0.01, 0.3, tx, TOP + 0.456, 0.12);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      box("goods", 0.1, 0.045, 0.1, tx - 0.11 + i * 0.11, TOP + 0.484, 0.065 + j * 0.11, (c, x, y) => {
        if (y < 0.008) c.copy(CRUST.bottom).lerp(C("#f0d08a"), 0.3);
        else if (cherry) c.copy(R() < 0.25 ? C("#e2c089") : R() < 0.5 ? C("#5e0d14") : C("#8a1a22"));
        else c.copy(R() < 0.5 ? C("#ead49e") : C("#c9974f"));
      });
    }
  }

  // ---------- hintere Hälfte: Kaffeemaschine, Kartenterminal, Tüten, Baguettekorb ----------
  box("steel", 0.52, 0.36, 0.42, 1.05, TOP + 0.18, -0.3);
  box("dark", 0.53, 0.05, 0.43, 1.05, TOP + 0.385, -0.3);
  box("dark", 0.44, 0.025, 0.14, 1.05, TOP + 0.013, -0.02);
  for (const gx of [0.93, 1.17]) {
    const gh = new CylinderGeometry(0.036, 0.036, 0.06, 14);
    gh.translate(gx, TOP + 0.26, -0.07);
    put("steel", gh);
    box("dark", 0.025, 0.022, 0.12, gx, TOP + 0.225, 0.0);
  }
  for (let i = 0; i < 6; i++) {
    const cup = new CylinderGeometry(0.032, 0.024, 0.08, 12);
    colorize(cup, (c, x, y) => c.set(y > 0.03 ? "#d9d4c8" : "#f5f3ee"));
    cup.translate(0.88 + (i % 3) * 0.08, TOP + 0.45 + Math.floor(i / 3) * 0.0, -0.36 + Math.floor(i / 3) * 0.12);
    put("goods", cup);
  }
  {
    const g = new BoxGeometry(0.085, 0.03, 0.15);
    g.rotateX(-0.45);
    g.translate(-1.12, TOP + 0.05, -0.12);
    put("dark", g);
  }
  box("goods", 0.22, 0.06, 0.13, -0.62, TOP + 0.03, -0.3, (c, x, y) => c.set(Math.abs(y) < 0.008 ? "#8a5a2e" : "#c9a574"));
  box("goods", 0.2, 0.05, 0.12, -0.62, TOP + 0.085, -0.3, (c, x, y) => c.set(Math.abs(y) < 0.007 ? "#8a5a2e" : "#d1af80"));
  {
    const rim = new CylinderGeometry(0.1, 0.085, 0.22, 18, 1, true);
    rim.translate(-1.45, TOP + 0.11, -0.36);
    put("wicker", rim);
    for (let i = 0; i < 6; i++) {
      const g = baguetteGeo();
      const a = (i / 6) * Math.PI * 2;
      g.rotateZ(0.14 * Math.cos(a));
      g.rotateX(0.14 * Math.sin(a));
      g.translate(-1.45 + Math.cos(a) * 0.04, TOP + 0.33, -0.36 + Math.sin(a) * 0.04);
      put("goods", g);
    }
  }

  // ---------- Brotregal hinten ----------
  const SZ = -1.23;
  for (const sx of [-1, 1]) box("wood", 0.035, 1.9, 0.3, sx * 1.55, 0.95, SZ);
  box("planks", 3.13, 1.9, 0.02, 0, 0.95, SZ - 0.15);
  [0.55, 0.95, 1.35, 1.75].forEach((sy, k) => {
    const sh = new BoxGeometry(3.08, 0.025, 0.3);
    sh.rotateX(0.16);
    sh.translate(0, sy, SZ);
    put("wood", sh);
    box("wood", 3.08, 0.05, 0.015, 0, sy + 0.01, SZ + 0.15);
    for (let i = 0; i < 8; i++) {
      const dark = (i + k) % 3 === 0, round = (i + k) % 3 === 1;
      const g = loafGeo(R, dark);
      if (round) g.scale(0.72, 1.05, 1.15);
      g.rotateX(0.16);
      g.translate(-1.34 + i * 0.383, sy + 0.068, SZ + 0.01);
      put("goods", g);
    }
  });

  // ---------- Holzgestell ----------
  const ZF = 0.66, ZB = -1.45, HF = 2.45, HB = 2.8;
  for (const sx of [-1, 1]) {
    box("wood", 0.07, HF, 0.07, sx * 1.75, HF / 2, ZF);
    box("wood", 0.07, HB, 0.07, sx * 1.75, HB / 2, ZB);
    const len = Math.hypot(ZF - ZB, HB - HF);
    const rail = new BoxGeometry(0.05, 0.06, len);
    rail.rotateX(Math.atan2(HB - HF, ZF - ZB));
    rail.translate(sx * 1.75, (HF + HB) / 2, (ZF + ZB) / 2);
    put("wood", rail);
  }
  box("wood", 3.57, 0.08, 0.07, 0, HF - 0.04, ZF);
  box("wood", 3.57, 0.08, 0.07, 0, HB - 0.04, ZB);

  // ---------- Stoffmarkise mit Volant ----------
  const zb = -1.5, zf = 1.0, yb = 2.84, yf = 2.5;
  const roofY = (z) => {
    let y = yb + ((z - zb) / (zf - zb)) * (yf - yb);
    if (z > ZB && z < ZF) y -= 0.045 * Math.sin((Math.PI * (z - ZB)) / (ZF - ZB));
    if (z >= ZF) y -= 0.02 * ((z - ZF) / (zf - ZF)) ** 2;
    return y;
  };
  {
    const g = new PlaneGeometry(3.72, 1, 9, 16);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = zb + (p.getY(i) + 0.5) * (zf - zb);
      p.setXYZ(i, p.getX(i), roofY(z), z);
    }
    g.computeVertexNormals();
    put("cloth", g);
    const front = new PlaneGeometry(3.72, 0.24);
    front.translate(0, roofY(zf) - 0.12, zf);
    put("valance", front);
    for (const sx of [-1, 1]) {
      const s = new PlaneGeometry(2.5, 0.2, 16, 1);
      const sp = s.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const z = zb + ((sp.getX(i) + 1.25) / 2.5) * (zf - zb);
        sp.setXYZ(i, sx * 1.86, roofY(z) + (sp.getY(i) > 0 ? 0 : -0.2), z);
      }
      s.computeVertexNormals();
      put("valSide", s);
    }
  }
  // Kopfschild vorn an den Pfosten, Schild hinten zur Straße
  box("wood", 3.12, 0.32, 0.03, 0, 2.07, ZF + 0.05);
  plane("sign", 3.04, 0.27, 0, 2.07, ZF + 0.067);
  box("wood", 2.72, 0.42, 0.03, 0, 2.48, ZB - 0.05);
  plane("backSign", 2.64, 0.35, 0, 2.48, ZB - 0.067, Math.PI);

  // ---------- Lichterkette unter dem vorderen Balken ----------
  {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const x = -1.7 + (i / 16) * 3.4;
      pts.push(new Vector3(x, HF - 0.1 - 0.1 * (1 - (x / 1.7) ** 2), ZF + 0.05));
    }
    put("dark", new TubeGeometry(new CatmullRomCurve3(pts), 40, 0.003, 4, false));
    for (let i = 1; i < 12; i++) {
      const x = -1.7 + (i / 12) * 3.4;
      const b = new SphereGeometry(0.022, 10, 8);
      b.scale(1, 1.25, 1);
      b.translate(x, HF - 0.13 - 0.1 * (1 - (x / 1.7) ** 2), ZF + 0.05);
      put("bulb", b);
    }
  }

  // ---------- Zusammenfassen ----------
  const noShadow = new Set(["glass", "led", "bulb", "sign", "backSign", "plaque"]);
  for (const [key, list] of Object.entries(parts)) {
    const m = new Mesh(mergeGeometries(list), M[key]);
    m.castShadow = q.shadows && !noShadow.has(key);
    m.receiveShadow = q.shadows && key !== "glass";
    if (key === "glass") m.renderOrder = 2;
    grp.add(m);
  }

  // ---------- Kundenstopper mit Kreidetafel ----------
  const ab = new Group();
  ab.position.set(2.05, 0, 1.45);
  ab.rotation.y = -0.5;
  const chalkMat = surface("#ffffff", { map: chalkTexture(), roughness: 0.95 });
  for (const s of [1, -1]) {
    const fr = new BoxGeometry(0.56, 0.88, 0.025);
    fr.translate(0, -0.44, 0);
    fr.rotateX(-s * 0.2);
    fr.translate(0, 0.9, 0);
    const fm = new Mesh(fr, M.wood);
    fm.castShadow = fm.receiveShadow = q.shadows;
    const pl = new PlaneGeometry(0.48, 0.78);
    if (s < 0) pl.rotateY(Math.PI);
    pl.translate(0, -0.44, s * 0.0135);
    pl.rotateX(-s * 0.2);
    pl.translate(0, 0.9, 0);
    ab.add(fm, new Mesh(pl, chalkMat));
  }
  grp.add(ab);
  city.group.add(grp);

  // Theke mit Regal und Gestell ist fest; der Kundenstopper auch
  const gx = B.x + 2.8, gz = B.z;
  city.colliders.push({ id: "baeckerei", h: 1.2, minX: gx - ZF, maxX: gx - ZB, minZ: gz - 1.8, maxZ: gz + 1.8 });
  city.colliders.push({ id: "kundenstopper", h: 0.95, minX: gx - 1.45 - 0.3, maxX: gx - 1.45 + 0.3, minZ: gz + 2.05 - 0.3, maxZ: gz + 2.05 + 0.3 });
  return grp;
}
