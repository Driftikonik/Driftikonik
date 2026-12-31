// =====================================================================
//  3D-Stadt · Waren hinter Glas: Snackautomat und Kiosk-Auslage
//  Gemalte Packungen wie im echten Leben: Chipstüten mit gefalztem Rand,
//  Schokoriegel, Flaschen mit Deckel und Etikett, Dosen, Zeitschriften.
//  Gedämpfte Verpackungsfarben, jede Sorte mehrfach nebeneinander, Licht
//  von oben und Schatten unter jedem Fach. Vorher waren es bunte Quadrate
//  in Grundfarben – das wirkte wie Spielzeug.
//  Spieleentwickler: Niyadim
// =====================================================================
import { CanvasTexture, SRGBColorSpace } from "three";
import { rng } from "./textures.js";

// Verpackungsfarben: kräftig, aber nicht grell; dazu viele helle und dunkle Packungen
const PACK = ["#b8483f", "#35608f", "#c9a447", "#467a56", "#ebe6dc", "#6a5486", "#c87a3c", "#3a8583", "#94405e", "#2a3440", "#8c9a52", "#d9d4ca", "#a8673a", "#5d2f2a"];
const mix = (hex, to, k) => {
  const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
  const f = (s) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return `rgb(${f(16)},${f(8)},${f(0)})`;
};
const pick = (R) => PACK[(R() * PACK.length) | 0];

// senkrechter Glanz über einer Form (Folie, Glas, Blech)
function sheen(x, x0, y0, w, h, k = 0.22) {
  const g = x.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, `rgba(0,0,0,${k * 0.9})`);
  g.addColorStop(0.28, `rgba(255,255,255,${k})`);
  g.addColorStop(0.5, "rgba(255,255,255,0)");
  g.addColorStop(1, `rgba(0,0,0,${k * 1.1})`);
  x.fillStyle = g;
  x.fillRect(x0, y0, w, h);
}
function rrect(x, x0, y0, w, h, r) {
  x.beginPath();
  x.moveTo(x0 + r, y0);
  x.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
  x.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
  x.arcTo(x0, y0 + h, x0, y0, r);
  x.arcTo(x0, y0, x0 + w, y0, r);
  x.closePath();
}
// Chipstüte: Folie mit gezacktem Falz oben und unten, Fenster/Logo in der Mitte
function bag(x, cx, by, w, h, c, l) {
  const x0 = cx - w / 2, y0 = by - h;
  x.fillStyle = c;
  x.beginPath();
  x.moveTo(x0 + 1, y0 + 3);
  x.quadraticCurveTo(cx, y0 - 1, x0 + w - 1, y0 + 3);
  x.lineTo(x0 + w, by - 2);
  x.quadraticCurveTo(cx, by + 1, x0, by - 2);
  x.closePath();
  x.fill();
  x.fillStyle = "rgba(0,0,0,0.25)";
  for (let i = 0; i < w; i += 2) {
    x.fillRect(x0 + i, y0 + 2, 1, 2);
    x.fillRect(x0 + i, by - 3, 1, 2);
  }
  x.fillStyle = l;
  x.beginPath();
  x.ellipse(cx, y0 + h * 0.5, w * 0.32, h * 0.2, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.75)";
  x.fillRect(x0 + w * 0.2, y0 + h * 0.2, w * 0.6, 2);
  sheen(x, x0, y0 + 2, w, h - 4, 0.2);
}
// Schokoriegel/Schachtel: flache Packung mit Querband
function bar(x, cx, by, w, h, c, l) {
  const x0 = cx - w / 2, y0 = by - h;
  x.fillStyle = c;
  x.fillRect(x0, y0, w, h);
  x.fillStyle = l;
  x.fillRect(x0, y0 + h * 0.36, w, h * 0.3);
  x.fillStyle = "rgba(255,255,255,0.7)";
  x.fillRect(x0 + w * 0.18, y0 + h * 0.47, w * 0.64, 1.5);
  sheen(x, x0, y0, w, h, 0.14);
}
// Flasche: Körper mit Schulter, Hals, Deckel, Etikett
function bottle(x, cx, by, w, h, c, l, cap) {
  const x0 = cx - w / 2, neck = w * 0.36, sh = h * 0.34;
  x.fillStyle = c;
  rrect(x, x0, by - h + sh, w, h - sh, w * 0.18);
  x.fill();
  x.beginPath();
  x.moveTo(x0, by - h + sh + 2);
  x.quadraticCurveTo(x0 + 1, by - h + sh * 0.45, cx - neck / 2, by - h + sh * 0.3);
  x.lineTo(cx + neck / 2, by - h + sh * 0.3);
  x.quadraticCurveTo(x0 + w - 1, by - h + sh * 0.45, x0 + w, by - h + sh + 2);
  x.closePath();
  x.fill();
  x.fillRect(cx - neck / 2, by - h + 3, neck, sh * 0.32);
  x.fillStyle = cap;
  x.fillRect(cx - neck / 2 - 0.5, by - h, neck + 1, 3.5);
  x.fillStyle = l;
  x.fillRect(x0, by - h * 0.5, w, h * 0.26);
  sheen(x, x0, by - h + sh * 0.3, w, h - sh * 0.3, 0.26);
}
// Dose: Zylinder mit hellem Rand oben und unten
function can(x, cx, by, w, h, c, l) {
  const x0 = cx - w / 2;
  x.fillStyle = c;
  x.fillRect(x0, by - h, w, h);
  x.fillStyle = "#c4c8cc";
  x.fillRect(x0, by - h, w, 2);
  x.fillRect(x0, by - 1.5, w, 1.5);
  x.fillStyle = l;
  x.fillRect(x0, by - h * 0.62, w, h * 0.22);
  sheen(x, x0, by - h, w, h, 0.3);
}
// Schatten des Fachs darüber
function shelfShadow(x, x0, y0, w, h) {
  const g = x.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, "rgba(0,0,0,0.5)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(x0, y0, w, h);
}

// Snackautomat (Blick durch die Glasfront): Leuchtkopf, fünf Fächer mit Spiralen
export function vendingTexture() {
  const W = 192, H = 336;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const R = rng(4242);
  // Innenraum: dunkel, nach oben heller (Leuchte hinter dem Kopf)
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#3a4250");
  bg.addColorStop(1, "#141a24");
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#f1dc8a";
  x.fillRect(0, 0, W, 38);
  x.fillStyle = "rgba(0,0,0,0.12)";
  x.fillRect(0, 34, W, 4);
  x.fillStyle = "#8f2226";
  x.font = "700 28px 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
  x.textAlign = "center";
  x.fillText("SNACKS", W / 2, 28);
  const kinds = ["bag", "bag", "bar", "bottle", "can"];
  for (let row = 0; row < 5; row++) {
    const y = 46 + row * 56, by = y + 46;
    const kind = kinds[row];
    // Rückwand des Fachs, etwas heller in der Mitte
    x.fillStyle = "rgba(255,255,255,0.04)";
    x.fillRect(4, y, W - 8, 50);
    const n = kind === "bar" ? 5 : 4, slot = (W - 12) / n;
    for (let i = 0; i < n; i++) {
      const col = pick(R), lab = R() < 0.5 ? mix(col, "#ffffff", 0.6) : pick(R);
      const cx = 6 + slot * (i + 0.5);
      // zwei Packungen hintereinander: hintere etwas kleiner und dunkler sichtbar
      if (kind === "bag") {
        bag(x, cx + 2, by - 3, slot * 0.66, 36, mix(col, "#000000", 0.35), mix(lab, "#000000", 0.35));
        bag(x, cx, by, slot * 0.74, 40, col, lab);
      } else if (kind === "bar") {
        for (let k = 0; k < 3; k++) bar(x, cx, by - k * 9, slot * 0.72, 8, k ? mix(col, "#000000", 0.15 * k) : col, lab);
      } else if (kind === "bottle") {
        const glass = R() < 0.4;
        bottle(x, cx, by, slot * 0.46, 42, glass ? "#6f9a86" : col, lab, pick(R));
      } else {
        can(x, cx, by, slot * 0.5, 30, col, lab);
      }
      // Spirale vor der Ware
      x.strokeStyle = "rgba(205,212,220,0.75)";
      x.lineWidth = 1.4;
      x.beginPath();
      for (let k = 0; k < 6; k++) x.arc(cx, by + 1, slot * 0.22, Math.PI * (k % 2), Math.PI * (k % 2) + Math.PI);
      x.stroke();
      // Preisschild
      x.fillStyle = "#e9ecef";
      x.fillRect(cx - 7, by + 4, 14, 5);
      x.fillStyle = "#2a2f36";
      x.fillRect(cx - 4, by + 5.5, 8, 1.6);
    }
    shelfShadow(x, 4, y, W - 8, 14);
    x.fillStyle = "#9aa3ad";
    x.fillRect(4, by + 3, W - 8, 2);
  }
  // Spiegelung der Glasscheibe: breiter Streifen schräg
  x.fillStyle = "rgba(255,255,255,0.1)";
  x.beginPath();
  x.moveTo(0, 38);
  x.lineTo(70, 38);
  x.lineTo(0, 190);
  x.fill();
  x.fillStyle = "rgba(255,255,255,0.05)";
  x.beginPath();
  x.moveTo(W, 140);
  x.lineTo(W, 200);
  x.lineTo(W - 120, H);
  x.lineTo(W - 150, H);
  x.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Kiosk-Auslage hinter dem Verkaufsfenster: Getränke oben, Süßes in der Mitte, Zeitschriften unten
export function kioskTexture() {
  const W = 288, H = 210;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const R = rng(5151);
  const bg = x.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#e9dcc0");
  bg.addColorStop(1, "#b8a888");
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  const rows = [
    { by: 62, kind: "bottle" },
    { by: 122, kind: "bar" },
    { by: 196, kind: "mag" },
  ];
  let top = 4;
  for (const r of rows) {
    x.fillStyle = "rgba(60,44,30,0.18)";
    x.fillRect(4, top, W - 8, r.by - top);
    if (r.kind === "bottle") {
      let cx = 12;
      while (cx < W - 10) {
        const col = pick(R), lab = mix(col, "#ffffff", 0.6), cap = pick(R), n = 2 + ((R() * 3) | 0), glass = R() < 0.3;
        for (let k = 0; k < n && cx < W - 10; k++) {
          bottle(x, cx, r.by, 12, 46, glass ? "#6f9a86" : col, lab, cap);
          cx += 14;
        }
        cx += 3;
      }
    } else if (r.kind === "bar") {
      let cx = 12;
      while (cx < W - 12) {
        const col = pick(R), lab = R() < 0.5 ? mix(col, "#ffffff", 0.6) : pick(R), w = 14 + R() * 8;
        for (let k = 0; k < 4; k++) bar(x, cx + w / 2, r.by - k * 10, w, 9, k ? mix(col, "#000000", 0.1 * k) : col, lab);
        cx += w + 3;
      }
    } else {
      // Zeitschriften schräg im Ständer, Titel-Band oben, Bildfläche darunter
      let cx = 8;
      while (cx < W - 30) {
        const w = 30 + R() * 6, h = 54 + R() * 8, col = pick(R);
        x.save();
        x.translate(cx + w / 2, r.by);
        x.rotate((R() - 0.5) * 0.06);
        x.fillStyle = "#f2efe6";
        x.fillRect(-w / 2, -h, w, h);
        x.fillStyle = col;
        x.fillRect(-w / 2, -h, w, h * 0.22);
        x.fillStyle = mix(pick(R), "#ffffff", 0.25);
        x.fillRect(-w / 2 + 3, -h * 0.72, w - 6, h * 0.46);
        x.fillStyle = "rgba(40,40,40,0.55)";
        for (let l = 0; l < 3; l++) x.fillRect(-w / 2 + 3, -h * 0.2 + l * 4, (w - 6) * (0.5 + R() * 0.5), 1.6);
        x.fillStyle = "rgba(255,255,255,0.85)";
        x.fillRect(-w / 2 + 3, -h + h * 0.07, w * 0.6, 3);
        x.restore();
        cx += w + 4;
      }
    }
    shelfShadow(x, 4, top, W - 8, 16);
    x.fillStyle = "#7a5a3c";
    x.fillRect(0, r.by, W, 4);
    x.fillStyle = "#f4f1e6";
    for (let px = 14; px < W - 10; px += 34 + R() * 12) x.fillRect(px, r.by + 0.5, 8, 3);
    top = r.by + 4;
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
