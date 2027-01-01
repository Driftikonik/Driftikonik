// =====================================================================
//  3D-Stadt · Tankstelle „Kessel-Tank“ (2.3)
//  Betonfläche, großes Tankdach mit Leuchtband und Downlights, vier
//  Zapfsäulen auf zwei Inseln, zwei Schnellladesäulen unter einem
//  Solardach, Preis-Pylon, Shop mit Glasfront und eine Waschstraße mit
//  drehenden Bürsten. Name und Logo sind frei erfunden.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, BoxGeometry, CylinderGeometry, PlaneGeometry, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector3, CanvasTexture, SRGBColorSpace, MeshBasicMaterial, DoubleSide, Color, RepeatWrapping } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, glass } from "./materials.js";
import { STATION, PRICE, CAMERAS, SPEED_LIMIT, WASH } from "../carlife.js";

const RED = "#c8262c", DARK = "#1d2126", WHITE = "#f4f5f2";

// Leuchtschrift auf Canvas (Logo: rote Welle + Schriftzug)
function logoTexture(w = 1024, h = 160, { sub = null } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = WHITE;
  x.fillRect(0, 0, w, h);
  x.fillStyle = RED;
  x.fillRect(0, h * 0.78, w, h * 0.22);
  // Logo-Welle
  x.beginPath();
  const cx = h * 0.62, cy = h * 0.42, r = h * 0.3;
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = WHITE;
  x.beginPath();
  x.moveTo(cx - r * 0.7, cy + r * 0.15);
  x.quadraticCurveTo(cx - r * 0.2, cy - r * 0.55, cx + r * 0.15, cy);
  x.quadraticCurveTo(cx + r * 0.45, cy + r * 0.45, cx + r * 0.75, cy - r * 0.2);
  x.lineTo(cx + r * 0.75, cy + r * 0.12);
  x.quadraticCurveTo(cx + r * 0.42, cy + r * 0.75, cx + r * 0.08, cy + r * 0.3);
  x.quadraticCurveTo(cx - r * 0.2, cy - r * 0.15, cx - r * 0.7, cy + r * 0.45);
  x.fill();
  x.fillStyle = "#20262c";
  x.font = `800 ${Math.round(h * 0.5)}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  x.textBaseline = "middle";
  x.fillText(sub || "KESSEL-TANK", h * 1.15, h * 0.42, w - h * 1.3);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// Preistafel: Super E10, Diesel, Strom (Ziffern wie echte LED-Anzeigen)
function priceTexture() {
  const w = 256, h = 640;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = "#16191d";
  x.fillRect(0, 0, w, h);
  x.fillStyle = WHITE;
  x.fillRect(0, 0, w, 170);
  x.fillStyle = RED;
  x.beginPath();
  x.arc(w / 2, 78, 54, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = WHITE;
  x.font = `800 58px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("KT", w / 2, 80);
  x.fillStyle = "#20262c";
  x.font = `700 30px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  x.fillText("KESSEL-TANK", w / 2, 150);
  const rows = [["SUPER E10", PRICE.benzin], ["SUPER E5", PRICE.benzin + 0.06], ["DIESEL", PRICE.benzin - 0.1], ["STROM kWh", PRICE.strom]];
  rows.forEach(([name, v], i) => {
    const y = 210 + i * 108;
    x.fillStyle = "#c9cdd2";
    x.font = `700 26px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
    x.textAlign = "left";
    x.fillText(name, 18, y);
    x.fillStyle = name.startsWith("STROM") ? "#38e08a" : "#ffb21e";
    x.font = `700 62px "Courier New", monospace`;
    x.textAlign = "right";
    const s = v.toFixed(2).replace(".", ",");
    x.fillText(s, w - 40, y + 46);
    x.font = `700 34px "Courier New", monospace`;
    x.fillText("9", w - 12, y + 34);
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
// Display an der Zapfsäule
function pumpScreen(n, ev) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const x = c.getContext("2d");
  x.fillStyle = "#0d1a12";
  x.fillRect(0, 0, 128, 96);
  x.fillStyle = ev ? "#38e08a" : "#9effc0";
  x.font = `700 20px "Courier New", monospace`;
  x.fillText(ev ? "LADEN" : "EURO", 8, 24);
  x.fillText(ev ? "150 kW" : "0,00", 8, 52);
  x.fillStyle = "#ffffff";
  x.font = `700 26px "Barlow Condensed", Arial, sans-serif`;
  x.fillText(ev ? `⚡${n}` : String(n), 92, 84);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const canvasT = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const LED = (x, txt, px, X, Y, col = "#f4f4f0") => {
  x.fillStyle = col;
  x.font = `700 ${px}px "Courier New", monospace`;
  x.textAlign = "right";
  x.fillText(txt, X, Y);
};
// Zapfsäulen-Anzeige: Betrag, Liter, Preis je Liter (Ruhezustand: 0,00)
function pumpFaceTexture() {
  return canvasT(256, 200, (x) => {
    x.fillStyle = "#0b0c0e";
    x.fillRect(0, 0, 256, 200);
    const rows = [["EURO", "0,00", 58], ["LITER", "0,00", 44], ["EURO/L", "1,799", 30]];
    let y = 14;
    rows.forEach(([n, v, px]) => {
      x.fillStyle = "#1c2024";
      x.fillRect(10, y, 236, px + 10);
      x.fillStyle = "#8d959d";
      x.font = `700 15px Arial, sans-serif`;
      x.textAlign = "left";
      x.fillText(n, 16, y + 18);
      LED(x, v, px, 238, y + px + 2);
      y += px + 20;
    });
  });
}
function pumpHeadTexture(grades) {
  return canvasT(512, 154, (x) => {
    x.fillStyle = RED;
    x.fillRect(0, 0, 512, 154);
    x.fillStyle = WHITE;
    x.fillRect(0, 0, 512, 30);
    x.fillStyle = "#20262c";
    x.font = `800 24px "Barlow Condensed", Arial, sans-serif`;
    x.textAlign = "center";
    x.fillText("KESSEL-TANK", 256, 23);
    grades.forEach(([n, v], j) => {
      const X = 12 + j * 166;
      x.fillStyle = "#16191d";
      x.fillRect(X, 40, 156, 104);
      x.fillStyle = "#c9cdd2";
      x.font = `700 20px "Barlow Condensed", Arial, sans-serif`;
      x.textAlign = "center";
      x.fillText(n, X + 78, 62);
      LED(x, v.toFixed(2).replace(".", ","), 44, X + 128, 124, "#ffb21e");
      LED(x, "9", 26, X + 148, 108, "#ffb21e");
    });
  });
}
function grilleTexture() {
  return canvasT(128, 48, (x) => {
    x.fillStyle = "#e9ebea";
    x.fillRect(0, 0, 128, 48);
    x.fillStyle = "#4b5157";
    for (let i = 0; i < 9; i++) x.fillRect(6, 4 + i * 4.8, 116, 2.2);
  });
}
function terminalTexture() {
  return canvasT(80, 144, (x) => {
    x.fillStyle = "#2a2f35";
    x.fillRect(0, 0, 80, 144);
    x.fillStyle = "#123a5c";
    x.fillRect(8, 8, 64, 44);
    x.fillStyle = "#d9e6f2";
    x.font = `700 10px Arial, sans-serif`;
    x.textAlign = "center";
    x.fillText("Karte", 40, 26);
    x.fillText("oder Kasse", 40, 40);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
      x.fillStyle = r === 3 ? ["#c62828", "#cfd4d9", "#2e8b3c"][c] : "#cfd4d9";
      x.fillRect(12 + c * 20, 60 + r * 15, 16, 11);
    }
    x.fillStyle = "#0d0f11";
    x.fillRect(14, 126, 52, 6);
    x.fillStyle = "#3dff8a";
    x.fillRect(14, 133, 52, 2);
  });
}
function gradeLabel(n, k) {
  const col = { b: "#1d5fbf", s: "#2f9a5f", d: "#202326" }[k];
  return canvasT(160, 48, (x) => {
    x.fillStyle = col;
    x.fillRect(0, 0, 160, 48);
    x.fillStyle = "#ffffff";
    x.font = `700 28px "Barlow Condensed", Arial, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(n, 80, 26);
  });
}
function pumpNumber(n) {
  return canvasT(96, 96, (x) => {
    x.fillStyle = WHITE;
    x.beginPath();
    x.arc(48, 48, 44, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#20262c";
    x.font = `800 60px "Barlow Condensed", Arial, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(String(n), 48, 52);
  });
}
function hazardTexture() {
  const t = canvasT(256, 32, (x) => {
    x.fillStyle = "#f2c230";
    x.fillRect(0, 0, 256, 32);
    x.fillStyle = "#1b1c1e";
    for (let i = -2; i < 12; i++) {
      x.beginPath();
      x.moveTo(i * 32, 32);
      x.lineTo(i * 32 + 16, 32);
      x.lineTo(i * 32 + 48, 0);
      x.lineTo(i * 32 + 32, 0);
      x.fill();
    }
  });
  t.wrapS = RepeatWrapping;
  t.repeat.set(2, 1);
  return t;
}

// Paneeldecke unter dem Tankdach: schmale Metallpaneele mit dunklen Fugen, alle 2,4 m ein Querstoß
function ceilingTexture() {
  const t = canvasT(256, 256, (x) => {
    x.fillStyle = "#e6e7e5";
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 16; i++) {
      const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
      g.addColorStop(0, "#f1f2f0");
      g.addColorStop(1, "#dcdddb");
      x.fillStyle = g;
      x.fillRect(i * 16, 0, 16, 256);
      x.fillStyle = "#a9acae";
      x.fillRect(i * 16, 0, 1.5, 256);
    }
    x.fillStyle = "#9a9da0";
    x.fillRect(0, 0, 256, 2);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Feuerlöscher-Kasten: rotes Blech mit weißem Piktogramm und Schrift
function extinguisherTexture() {
  return canvasT(96, 176, (x) => {
    x.fillStyle = "#c21f24";
    x.fillRect(0, 0, 96, 176);
    x.strokeStyle = "#8f1418";
    x.lineWidth = 3;
    x.strokeRect(3, 3, 90, 170);
    x.fillStyle = "#ffffff";
    x.fillRect(14, 16, 68, 80);
    x.fillStyle = "#c21f24";
    x.beginPath();
    x.roundRect ? x.roundRect(36, 34, 24, 54, 8) : x.rect(36, 34, 24, 54);
    x.fill();
    x.fillRect(42, 24, 12, 12);
    x.fillRect(52, 26, 18, 5);
    x.fillStyle = "#ffffff";
    x.textAlign = "center";
    x.font = "700 13px Arial, sans-serif";
    x.fillText("FEUER-", 48, 122);
    x.fillText("LÖSCHER", 48, 138);
    x.fillStyle = "#ffffff";
    x.fillRect(30, 152, 36, 8);
  });
}
// Sicherheitsschild an der Zapfinsel: Rauchverbot, Handyverbot, Motor aus (eigene einfache Piktogramme)
function safetyTexture() {
  return canvasT(320, 128, (x) => {
    x.fillStyle = "#f7f7f4";
    x.fillRect(0, 0, 320, 128);
    const ban = (cx, draw) => {
      x.fillStyle = "#ffffff";
      x.beginPath();
      x.arc(cx, 52, 34, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = "#1c1c1c";
      draw(cx);
      x.strokeStyle = "#cc1f26";
      x.lineWidth = 8;
      x.beginPath();
      x.arc(cx, 52, 32, 0, Math.PI * 2);
      x.stroke();
      x.beginPath();
      x.moveTo(cx - 22, 30);
      x.lineTo(cx + 22, 74);
      x.stroke();
    };
    ban(54, (cx) => {
      x.fillRect(cx - 20, 50, 34, 8);
      x.fillStyle = "#e0702a";
      x.fillRect(cx + 14, 50, 5, 8);
      x.fillStyle = "#777";
      x.fillRect(cx + 10, 38, 3, 9);
    });
    ban(160, (cx) => {
      x.beginPath();
      x.roundRect ? x.roundRect(cx - 10, 32, 20, 40, 4) : x.rect(cx - 10, 32, 20, 40);
      x.fill();
      x.fillStyle = "#ffffff";
      x.fillRect(cx - 7, 37, 14, 26);
    });
    x.fillStyle = "#1f5fae";
    x.beginPath();
    x.arc(266, 52, 34, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#ffffff";
    x.textAlign = "center";
    x.font = "700 17px Arial, sans-serif";
    x.fillText("MOTOR", 266, 50);
    x.fillText("AUS", 266, 68);
    x.fillStyle = "#1c1c1c";
    x.font = "700 14px Arial, sans-serif";
    x.fillText("Rauchen, offenes Feuer und Handy verboten", 160, 112);
  });
}
// Not-Aus-Schalter: gelbes Gehäuse mit Aufschrift
function emergencyTexture() {
  return canvasT(96, 128, (x) => {
    x.fillStyle = "#f2c230";
    x.fillRect(0, 0, 96, 128);
    x.fillStyle = "#1b1c1e";
    x.textAlign = "center";
    x.font = "700 15px Arial, sans-serif";
    x.fillText("NOT-AUS", 48, 22);
    x.font = "11px Arial, sans-serif";
    x.fillText("Zapfanlage", 48, 116);
    x.strokeStyle = "#1b1c1e";
    x.lineWidth = 2;
    x.beginPath();
    x.arc(48, 66, 30, 0, Math.PI * 2);
    x.stroke();
  });
}

// ---------------- Waschanlage (seit 2.8) ----------------
// kleiner Zufallsgenerator mit festem Startwert: jedes Mal dasselbe Bild
const seeded = (n) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
// Sandwichpaneele außen: waagerechte Fugen alle 1 m, eine Stoßfuge je Kachel
function panelTexture() {
  const t = canvasT(256, 256, (x) => {
    for (let i = 0; i < 4; i++) {
      const g = x.createLinearGradient(0, i * 64, 0, i * 64 + 64);
      g.addColorStop(0, "#e4e7ea");
      g.addColorStop(1, "#d6dadd");
      x.fillStyle = g;
      x.fillRect(0, i * 64, 256, 64);
      x.fillStyle = "#a9afb5";
      x.fillRect(0, i * 64, 256, 2);
      x.fillStyle = "#f3f5f6";
      x.fillRect(0, i * 64 + 2, 256, 1);
    }
    x.fillStyle = "#b9bfc4";
    x.fillRect(0, 0, 2, 256);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Wandfliesen innen: 20 x 20 cm, eine Kachel = 1,2 m
function tileTexture() {
  const r = seeded(7);
  const t = canvasT(256, 256, (x) => {
    x.fillStyle = "#aab0b4";
    x.fillRect(0, 0, 256, 256);
    const s = 256 / 6;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      const v = 236 + Math.floor(r() * 12);
      x.fillStyle = `rgb(${v},${v + 2},${v + 3})`;
      x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Nasser Hallenboden: Beton mit Flecken und Kalkrändern
function washFloorTexture() {
  const r = seeded(11);
  const t = canvasT(256, 256, (x) => {
    x.fillStyle = "#7d8186";
    x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const v = 95 + Math.floor(r() * 60);
      x.fillStyle = `rgba(${v},${v + 3},${v + 6},0.18)`;
      x.beginPath();
      x.arc(r() * 256, r() * 256, 4 + r() * 22, 0, Math.PI * 2);
      x.fill();
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Abflussrinne: Gitterstäbe quer
function grateTexture() {
  const t = canvasT(64, 64, (x) => {
    x.fillStyle = "#1b1d20";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "#6b7177";
    for (let i = 0; i < 4; i++) x.fillRect(i * 16 + 3, 0, 8, 64);
    x.fillStyle = "#8c9298";
    for (let i = 0; i < 4; i++) x.fillRect(i * 16 + 3, 0, 2, 64);
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Textilbürste: viele schmale Lamellen in Blautönen, einzelne helle Streifen, dunkle Spalten
function brushTexture() {
  const r = seeded(23);
  const t = canvasT(256, 64, (x) => {
    x.fillStyle = "#123474";
    x.fillRect(0, 0, 256, 64);
    const cols = ["#2f6fe0", "#3f82f0", "#2459c2", "#5a98f5", "#1d4aa8"];
    for (let px = 0; px < 256; ) {
      const w = 3 + Math.floor(r() * 5);
      x.fillStyle = r() < 0.1 ? "#dfe8f3" : cols[Math.floor(r() * cols.length)];
      x.fillRect(px, 0, w - 1, 64);
      px += w;
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}
// Bürste mit unruhiger Oberfläche (Lamellen stehen unterschiedlich weit ab), Enden leicht eingezogen
function brushGeometry(r, h) {
  const g = new CylinderGeometry(r, r, h, 48, 12, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const e = Math.abs(y) / (h / 2);
    const k = (1 + 0.07 * Math.sin(a * 17 + y * 2.1) + 0.045 * Math.sin(a * 31 - y * 3.7)) * (1 - 0.14 * Math.pow(e, 6));
    p.setX(i, x * k);
    p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
// Laufschrift am Portal (LED-Matrix)
function washDisplayTexture(txt, col) {
  return canvasT(512, 96, (x) => {
    x.fillStyle = "#050607";
    x.fillRect(0, 0, 512, 96);
    x.fillStyle = col;
    x.font = '700 52px "Courier New", monospace';
    x.textAlign = "center";
    x.fillText(txt, 256, 66);
    x.fillStyle = "rgba(0,0,0,0.5)";
    for (let i = 0; i < 512; i += 4) x.fillRect(i, 0, 1, 96);
    for (let j = 0; j < 96; j += 4) x.fillRect(0, j, 512, 1);
  });
}
// Bedienterminal an der Einfahrt: Programme und Preise wie im Spiel (WASH)
function washTerminalTexture() {
  return canvasT(256, 200, (x) => {
    x.fillStyle = "#0f2742";
    x.fillRect(0, 0, 256, 200);
    x.fillStyle = "#ffffff";
    x.textAlign = "left";
    x.font = "700 24px Arial, sans-serif";
    x.fillText("WASCHANLAGE", 16, 36);
    x.font = "16px Arial, sans-serif";
    x.fillStyle = "#9fb6cf";
    x.fillText("Bitte Programm wählen", 16, 60);
    [["Basis", WASH.basis.price], ["Premium + Wachs", WASH.premium.price]].forEach(([n, pr], i) => {
      const y = 82 + i * 52;
      x.fillStyle = i ? "#c9a227" : "#2f6fe0";
      x.fillRect(12, y, 232, 42);
      x.fillStyle = "#ffffff";
      x.font = "700 18px Arial, sans-serif";
      x.fillText(n, 22, y + 27);
      x.textAlign = "right";
      x.fillText(`${pr} €`, 236, y + 27);
      x.textAlign = "left";
    });
  });
}

export function buildStation(city) {
  const S = STATION;
  const q = city.q;
  const grp = new Group();
  grp.name = "tankstelle";
  const shadows = q.shadows;
  const add = (m, cast = true, receive = true) => {
    m.castShadow = cast && shadows;
    m.receiveShadow = receive && shadows;
    grp.add(m);
    return m;
  };
  const box = (w, h, d, mat, x, y, z, cast = true) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return add(m, cast);
  };
  const col = (id, minX, maxX, minZ, maxZ, h = 2) => city.colliders.push({ id, h, minX, maxX, minZ, maxZ });
  const R = S.rect;

  // Betonfläche mit Fugen, Zufahrten über den abgesenkten Bordstein
  const pad = new Mesh(new PlaneGeometry(R.x1 - R.x0, R.z1 - R.z0), city.pmat("concrete", (R.x1 - R.x0) / 3, (R.z1 - R.z0) / 3, { color: "#d9d7d0" }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set((R.x0 + R.x1) / 2, 0.055, (R.z0 + R.z1) / 2);
  add(pad, false, true);
  // Fahrspur-Pfeile und Haltelinien (weiß) an den Zapfsäulen
  const lineMat = surface("#f1f0ea", { roughness: 0.6 });
  const lines = [];
  for (const z of [S.lanes[0], S.lanes[1], S.lanes[2]]) {
    const g = new PlaneGeometry(0.6, 0.12);
    g.rotateX(-Math.PI / 2);
    for (const x of [45.2, 57.4]) lines.push(g.clone().translate(x, 0.065, z));
  }
  // Stellplätze an der Ladesäule (grün markiert)
  const evMat = surface("#2f9a5f", { roughness: 0.7 });
  for (const c of S.chargers) {
    const g = new PlaneGeometry(2.4, 4.8);
    g.rotateX(-Math.PI / 2);
    const m = new Mesh(g, evMat);
    m.position.set(c.x, 0.062, c.z + S.bayDz);
    add(m, false, true);
  }
  if (lines.length) add(new Mesh(mergeGeometries(lines), lineMat), false, true);

  // ---------------- Tankdach ----------------
  const C = S.canopy;
  const cw = C.x1 - C.x0, cd = C.z1 - C.z0, cx = (C.x0 + C.x1) / 2, cz = (C.z0 + C.z1) / 2;
  const roofMat = surface("#e9eaea", { roughness: 0.5 });
  box(cw, 0.75, cd, roofMat, cx, C.y + 0.375, cz);
  // Leuchtband rundum (Logo vorn zur Straße, rote Kante)
  const logo = logoTexture();
  const fasc = surface("#ffffff", { map: logo, emissive: "#ffffff", emissiveMap: logo, emissiveIntensity: 0.15, roughness: 0.4 });
  city.nightMats.push(fasc);
  const plain = surface(WHITE, { emissive: "#ffffff", emissiveIntensity: 0.1, roughness: 0.4 });
  city.nightMats.push(plain);
  const redBand = surface(RED, { emissive: RED, emissiveIntensity: 0.15, roughness: 0.45 });
  city.nightMats.push(redBand);
  const band = new Mesh(new BoxGeometry(cw + 0.12, 0.9, cd + 0.12), [fasc, fasc, plain, plain, plain, plain]);
  band.position.set(cx, C.y + 0.45, cz);
  add(band, true, false);
  // rote Unterkante (nur der Rand – die Unterseite bleibt weiß mit Downlights)
  for (const sz2 of [-1, 1]) box(cw + 0.16, 0.12, 0.1, redBand, cx, C.y + 0.02, cz + sz2 * (cd / 2 + 0.03), false);
  for (const sx2 of [-1, 1]) box(0.1, 0.12, cd + 0.16, redBand, cx + sx2 * (cw / 2 + 0.03), C.y + 0.02, cz, false);
  // Unterseite (seit 2.8): Paneeldecke aus schmalen Metallpaneelen statt einer glatten weißen Fläche
  const ceilTex = ceilingTexture();
  ceilTex.repeat.set(cw / 2.4, cd / 2.4);
  // nachts hellt das von den LED-Leuchten und vom hellen Beton zurückgeworfene Licht die Decke auf
  const ceilMat = surface("#ffffff", { map: ceilTex, emissive: "#a39d90", emissiveMap: ceilTex, emissiveIntensity: 0, roughness: 0.5, metalness: 0.15 });
  city.nightMats.push(ceilMat);
  const ceil = new Mesh(new PlaneGeometry(cw, cd), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, C.y - 0.004, cz);
  add(ceil, false, true);
  // Leuchten: quadratische LED-Einbaupaneele mit Metallrahmen (leuchten nachts hell)
  const dl = surface("#fffdf4", { emissive: "#fff6dc", emissiveIntensity: 0.2, roughness: 0.2 });
  city.nightMats.push(dl);
  const dls = [], frames = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const lx = C.x0 + 1.8 + i * ((cw - 3.6) / 3), lz = C.z0 + 2 + j * ((cd - 4) / 2);
      dls.push(new BoxGeometry(0.56, 0.02, 0.56).translate(lx, C.y - 0.03, lz));
      frames.push(new BoxGeometry(0.66, 0.04, 0.66).translate(lx, C.y - 0.018, lz));
    }
  add(new Mesh(mergeGeometries(dls), dl), false, false);
  add(new Mesh(mergeGeometries(frames), metal("#c4c8cc", { roughness: 0.35 })), false, false);
  // Lichtpfützen unter dem Dach (nur nachts sichtbar)
  const poolTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,246,220,0.9)");
    gr.addColorStop(1, "rgba(255,246,220,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  })();
  const poolMat = new MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false });
  const pool = new Mesh(new PlaneGeometry(cw + 3, cd + 3), poolMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(cx, 0.075, cz);
  pool.renderOrder = 2;
  grp.add(pool);

  // ---------------- Zapfinseln, Säulen, Zapfsäulen ----------------
  const curb = surface("#c3c1ba", { roughness: 0.8 });
  const yellow = surface("#f2c230", { roughness: 0.6 });
  const steel = metal("#b8bec6", { roughness: 0.35 });
  const colMat = surface("#e2e4e4", { roughness: 0.42, metalness: 0.15 }), colRed = surface(RED, { roughness: 0.45 });
  const colCap = metal("#aeb3b8", { roughness: 0.4 }), colJoint = surface("#8d9295", { roughness: 0.8 });
  const extM = surface("#b81d22", { roughness: 0.4 }), extLabel = surface("#ffffff", { map: extinguisherTexture(), roughness: 0.45 });
  const emM = surface("#f2c230", { roughness: 0.5 }), emLabel = surface("#ffffff", { map: emergencyTexture(), roughness: 0.5 });
  const emBtn = surface("#d0231f", { roughness: 0.35 }), safetyM = surface("#ffffff", { map: safetyTexture(), roughness: 0.5 });
  const pumpBody = surface(WHITE, { roughness: 0.35 });
  const pumpRed = surface(RED, { roughness: 0.4 });
  const hoseMat = surface("#15171a", { roughness: 0.6 });
  const nozzle = { b: surface("#1d5fbf", { roughness: 0.4 }), d: surface("#202326", { roughness: 0.4 }), s: surface("#2f9a5f", { roughness: 0.4 }) };
  S.islands.forEach((isl, k) => {
    const iw = isl.x1 - isl.x0;
    box(iw, 0.18, 1.3, curb, (isl.x0 + isl.x1) / 2, 0.09, isl.z);
    // gelbe Prellbügel an den Enden
    for (const ex of [isl.x0 + 0.25, isl.x1 - 0.25]) {
      const bump = new Mesh(new TorusGeometry(0.42, 0.05, 6, 14, Math.PI), yellow);
      bump.position.set(ex, 0.18, isl.z);
      bump.rotation.y = Math.PI / 2;
      add(bump);
    }
    // Dachstützen auf der Insel (seit 2.8): pulverbeschichtete Verkleidung mit Fuge, rotes Band und
    // Kopfplatte unter dem Dach; an der Außenseite Feuerlöscher-Kasten bzw. Not-Aus mit Sicherheitsschild
    const midX = (isl.x0 + isl.x1) / 2;
    for (const px of isl.posts) {
      const colH = C.y - 0.18;
      box(0.42, colH, 0.42, colMat, px, 0.18 + colH / 2, isl.z);
      box(0.44, 0.34, 0.44, colRed, px, C.y - 0.62, isl.z, false);
      box(0.68, 0.05, 0.68, colCap, px, C.y - 0.045, isl.z, false);
      box(0.012, colH - 0.5, 0.43, colJoint, px, 0.18 + colH / 2 - 0.2, isl.z, false);
      const out = px < midX ? -1 : 1, fx = px + out * 0.215, ry = out * Math.PI / 2;
      const mount = (w, h, d, mat, y, z = 0) => {
        const m = box(w, h, d, mat, fx + out * (d / 2), y, isl.z + z, false);
        m.rotation.y = ry;
        return m;
      };
      if (px < midX) {
        mount(0.34, 0.6, 0.2, extM, 1.35);
        const lab = new Mesh(new PlaneGeometry(0.32, 0.58), extLabel);
        lab.position.set(fx + out * 0.202, 1.35, isl.z);
        lab.rotation.y = ry;
        add(lab, false, false);
      } else {
        mount(0.2, 0.26, 0.1, emM, 1.32);
        const lab = new Mesh(new PlaneGeometry(0.18, 0.24), emLabel);
        lab.position.set(fx + out * 0.102, 1.32, isl.z);
        lab.rotation.y = ry;
        add(lab, false, false);
        const btn = new Mesh(new CylinderGeometry(0.045, 0.05, 0.05, 16).rotateZ(Math.PI / 2), emBtn);
        btn.position.set(fx + out * 0.125, 1.325, isl.z);
        add(btn, false, false);
      }
      const sign = new Mesh(new PlaneGeometry(0.62, 0.25), safetyM);
      sign.position.set(fx + out * 0.004, 2.15, isl.z);
      sign.rotation.y = ry;
      add(sign, false, false);
      // Anfahrschutz: runde Stahlmanschette mit gelb-schwarzem Warnband
      const sl = new Mesh(new CylinderGeometry(0.31, 0.31, 0.9, 20), metal("#9aa1a9", { roughness: 0.4 }));
      sl.position.set(px, 0.63, isl.z);
      add(sl);
      const band = new Mesh(new CylinderGeometry(0.315, 0.315, 0.22, 20, 1, true), surface("#ffffff", { map: hazardTexture(), roughness: 0.55 }));
      band.position.set(px, 0.9, isl.z);
      add(band, false);
    }
    col("tank-insel", isl.x0, isl.x1, isl.z - 0.65, isl.z + 0.65, 1.8);
  });
  // Zapfsäulen (seit 2.8): Sockel mit Edelstahl-Blende, Unterschrank mit Lüftungsgitter und Tür-Fuge,
  // je Seite eine dunkle Anzeige (Betrag, Liter, Preis je Liter) mit Bezahlterminal darunter, drei
  // Zapfpistolen (Griff in Sortenfarbe, Auslauf, Bügel) in Haltern mit Sortenschild, Schläuche hängen
  // im Bogen vom Kopf herab; Kopf mit Sortenpreisen (wie am Preis-Pylon) und der Säulennummer an den Enden.
  const grades = [["SUPER E10", PRICE.benzin, "b"], ["SUPER E5", PRICE.benzin + 0.06, "s"], ["DIESEL", PRICE.benzin - 0.1, "d"]];
  const faceMat = new MeshBasicMaterial({ map: pumpFaceTexture(), toneMapped: false, color: "#d8d8d8" });
  const headMat = surface("#ffffff", { map: pumpHeadTexture(grades), roughness: 0.4 });
  const grille = surface("#ffffff", { map: grilleTexture(), roughness: 0.5 });
  const darkPanel = surface("#1a1d21", { roughness: 0.25, metalness: 0.2 });
  const termMat = surface("#ffffff", { map: terminalTexture(), roughness: 0.35 });
  const pumpDark = surface("#2b3036", { roughness: 0.6 });
  const label = {};
  for (const [n, , k] of grades) label[k] = new MeshBasicMaterial({ map: gradeLabel(n, k), toneMapped: false, color: "#e6e6e6" });
  S.pumps.forEach((pu, i) => {
    const g = new Group();
    g.position.set(pu.x, 0.18, pu.z);
    const part = (geo, mat, x, y, z) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    part(new BoxGeometry(1.12, 0.2, 0.64), pumpDark, 0, 0.1, 0);
    for (const s2 of [-1, 1]) part(new BoxGeometry(1.0, 0.16, 0.01), steel, 0, 0.12, s2 * 0.322);
    // Unterschrank, Mittelteil, Kopf
    part(new BoxGeometry(0.98, 0.98, 0.5), pumpBody, 0, 0.69, 0);
    part(new BoxGeometry(0.94, 0.62, 0.46), pumpBody, 0, 1.49, 0);
    part(new BoxGeometry(1.06, 0.34, 0.56), pumpRed, 0, 1.97, 0);
    part(new BoxGeometry(1.06, 0.04, 0.56), pumpBody, 0, 2.16, 0);
    for (const s2 of [-1, 1]) {
      const f = s2; // Seite: +z oder −z
      const rot = f > 0 ? 0 : Math.PI;
      // Lüftungsgitter und Türfuge am Unterschrank
      const gr = part(new PlaneGeometry(0.84, 0.3), grille, 0, 0.42, f * 0.2515);
      gr.rotation.y = rot;
      part(new BoxGeometry(0.004, 0.86, 0.004), pumpDark, 0.16, 0.69, f * 0.251);
      // Anzeige im dunklen Glasfeld, mittig
      part(new BoxGeometry(0.5, 0.5, 0.02), darkPanel, 0, 1.53, f * 0.235);
      const face = part(new PlaneGeometry(0.44, 0.44), faceMat, 0, 1.53, f * 0.2465);
      face.rotation.y = rot;
      // Kopf: Sortenpreise
      const hp = part(new PlaneGeometry(1.0, 0.3), headMat, 0, 1.97, f * 0.2805);
      hp.rotation.y = rot;
      // Bezahlterminal (Bildschirm, Tasten, Kartenschlitz) am Unterschrank zwischen den Pistolen
      const term = part(new PlaneGeometry(0.18, 0.32), termMat, f * 0.06, 0.98, f * 0.2515);
      term.rotation.y = rot;
      // Zapfpistolen an den Seiten (von vorn gesehen links E10 und E5, rechts Diesel) in Haltern mit
      // Sortenschild; die Schläuche kommen oben an den Ecken heraus und hängen seitlich im Bogen herab
      // (nicht vor der Anzeige)
      grades.forEach(([, , k], j) => {
        const x = [-0.39, -0.23, 0.36][j];
        const xs = x * f;
        const lab = part(new PlaneGeometry(0.14, 0.05), label[k], xs, 1.22, f * 0.2515);
        lab.rotation.y = rot;
        part(new BoxGeometry(0.12, 0.2, 0.06), pumpDark, xs, 0.99, f * 0.28);
        const gripMat = nozzle[k];
        // Griff (schräg), Auslauf nach unten in den Halter, Bügel
        const grip = part(new BoxGeometry(0.05, 0.17, 0.06), gripMat, xs, 1.09, f * 0.325);
        grip.rotation.x = f * 0.35;
        const spout = part(new CylinderGeometry(0.012, 0.014, 0.18, 8), steel, xs, 0.98, f * 0.298);
        spout.rotation.x = f * -0.4;
        const guard = part(new TorusGeometry(0.045, 0.008, 5, 10, Math.PI), pumpDark, xs, 1.04, f * 0.355);
        guard.rotation.set(0, Math.PI / 2, Math.PI / 2 + 0.4);
        const ex = Math.sign(xs) * 0.52;
        const h0 = new Vector3(ex, 1.8, f * (0.16 + j * 0.03)), h1 = new Vector3(ex * 1.04, 1.25, f * 0.34), hb = new Vector3((ex + xs) / 2 + Math.sign(xs) * 0.06, 0.6, f * 0.44), h2 = new Vector3(xs, 1.16, f * 0.34);
        const hose = new Mesh(new TubeGeometry(new CatmullRomCurve3([h0, h1, hb, h2]), 24, 0.016, 6, false), hoseMat);
        g.add(hose);
      });
    }
    // Säulennummer an beiden Enden
    const numMat = new MeshBasicMaterial({ map: pumpNumber(i + 1), toneMapped: false, color: "#e8e8e8" });
    for (const sx of [-1, 1]) {
      const nm = part(new PlaneGeometry(0.3, 0.3), numMat, sx * 0.531, 1.97, 0);
      nm.rotation.y = sx * Math.PI / 2;
    }
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = shadows;
        o.receiveShadow = shadows;
      }
    });
    grp.add(g);
  });

  // ---------------- Schnellladesäulen mit Solardach ----------------
  const evBody = surface("#f2f4f3", { roughness: 0.35 });
  const evGreen = surface("#2fd17f", { emissive: "#2fd17f", emissiveIntensity: 0.4, roughness: 0.3 });
  city.nightMats.push(evGreen);
  S.chargers.forEach((ch, i) => {
    box(0.6, 1.9, 0.38, evBody, ch.x, 0.95, ch.z);
    box(0.08, 1.5, 0.4, evGreen, ch.x + 0.27, 1.0, ch.z, false);
    const sm = new MeshBasicMaterial({ map: pumpScreen(i + 1, true), toneMapped: false });
    // Display und Kabel zum Stellplatz hin (Norden)
    const screen = new Mesh(new PlaneGeometry(0.42, 0.32), sm);
    screen.position.set(ch.x, 1.45, ch.z - 0.2);
    screen.rotation.y = Math.PI;
    grp.add(screen);
    const cable = new Mesh(new TorusGeometry(0.3, 0.03, 5, 12, Math.PI * 1.2), hoseMat);
    cable.position.set(ch.x - 0.2, 0.9, ch.z - 0.24);
    cable.rotation.z = Math.PI / 2;
    add(cable);
    col("ladesaeule", ch.x - 0.35, ch.x + 0.35, ch.z - 0.25, ch.z + 0.25, 2);
  });
  const SR = S.solar;
  const solarTex = (() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#1b2a44";
    x.fillRect(0, 0, 256, 128);
    x.strokeStyle = "#9fb1c9";
    x.lineWidth = 2;
    for (let i = 0; i <= 8; i++) x.strokeRect(i * 32, 0, 32, 128);
    for (let j = 0; j <= 4; j++) x.strokeRect(0, j * 32, 256, 32);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  })();
  const panel = surface("#ffffff", { map: solarTex, roughness: 0.15, metalness: 0.4 });
  const sp = new Mesh(new BoxGeometry(SR.x1 - SR.x0, 0.12, SR.z1 - SR.z0), [steel, steel, panel, steel, steel, steel]);
  sp.position.set((SR.x0 + SR.x1) / 2, SR.y, (SR.z0 + SR.z1) / 2);
  sp.rotation.x = 0.08;
  add(sp);
  for (const px of [SR.x0 + 0.3, SR.x1 - 0.3]) box(0.16, SR.y, 0.16, steel, px, SR.y / 2, SR.z1 - 0.3);

  // ---------------- Preis-Pylon an der Straße ----------------
  const P = S.pylon;
  const pt = priceTexture();
  const pf = surface("#ffffff", { map: pt, emissive: "#ffffff", emissiveMap: pt, emissiveIntensity: 0.2, roughness: 0.4 });
  city.nightMats.push(pf);
  const pyl = new Mesh(new BoxGeometry(0.5, 6.2, 1.5), [plain, plain, plain, plain, pf, pf]);
  pyl.position.set(P.x, 3.1, P.z);
  pyl.rotation.y = Math.PI / 2;
  add(pyl);
  box(0.7, 0.3, 1.7, surface("#5a5f66", { roughness: 0.8 }), P.x, 0.15, P.z);
  col("preistafel", P.x - 0.8, P.x + 0.8, P.z - 0.35, P.z + 0.35, 6);

  // ---------------- Shop mit Glasfront ----------------
  const SH = S.shop;
  const sw = SH.x1 - SH.x0, sd = SH.z1 - SH.z0, sx = (SH.x0 + SH.x1) / 2, sz = (SH.z0 + SH.z1) / 2;
  const wall = surface("#e6e4de", { roughness: 0.75 });
  const shopBox = new Mesh(new BoxGeometry(sw, SH.h, sd), [wall, wall, wall, wall, wall, wall]);
  shopBox.position.set(sx, SH.h / 2, sz);
  add(shopBox);
  box(sw + 0.3, 0.35, sd + 0.3, surface("#2b3036", { roughness: 0.6 }), sx, SH.h + 0.17, sz);
  // Glasfront (Westseite) mit warm erleuchtetem Laden dahinter
  const inner = surface("#fff2d8", { emissive: "#ffe9c0", emissiveIntensity: 0.25, roughness: 0.9 });
  city.nightMats.push(inner);
  const back = new Mesh(new PlaneGeometry(sd - 0.8, SH.h - 0.9), inner);
  back.position.set(SH.x0 + 0.5, (SH.h - 0.9) / 2 + 0.2, sz);
  back.rotation.y = -Math.PI / 2;
  grp.add(back);
  // Regale als Silhouetten hinter dem Glas
  const shelf = surface("#8a6f52", { roughness: 0.8 });
  for (let i = 0; i < 2; i++) box(0.4, 1.5, 1.6, shelf, SH.x0 + 1.4, 0.75, SH.z0 + 1.5 + i * 2.4, false);
  const gl = glass("#9ab3c4", { opacity: 0.38 });
  const front = new Mesh(new PlaneGeometry(sd - 0.4, SH.h - 0.6), gl);
  front.position.set(SH.x0 - 0.02, (SH.h - 0.6) / 2 + 0.1, sz);
  front.rotation.y = -Math.PI / 2;
  grp.add(front);
  // Rahmen und Tür
  for (let i = 0; i <= 4; i++) box(0.08, SH.h - 0.6, 0.08, steel, SH.x0 - 0.04, (SH.h - 0.6) / 2 + 0.1, SH.z0 + 0.2 + i * ((sd - 0.4) / 4), false);
  box(0.06, 2.3, 1.6, surface("#3c4249", { roughness: 0.4, metalness: 0.5 }), SH.x0 - 0.06, 1.15, S.door.z, false);
  const shopSign = logoTexture(1024, 160, { sub: "SHOP · CAFÉ · 24h" });
  const ss = surface("#ffffff", { map: shopSign, emissive: "#ffffff", emissiveMap: shopSign, emissiveIntensity: 0.15, roughness: 0.4 });
  city.nightMats.push(ss);
  const sign = new Mesh(new PlaneGeometry(sd - 1.2, (sd - 1.2) * 0.16), ss);
  sign.position.set(SH.x0 - 0.2, SH.h + 0.55, sz);
  sign.rotation.y = -Math.PI / 2;
  grp.add(sign);
  col("tank-shop", SH.x0, SH.x1, SH.z0, SH.z1, SH.h);

  // Luft & Staubsauger (Säule mit Schlauch)
  const V = S.vac;
  box(0.7, 1.7, 0.5, surface("#2b6fd1", { roughness: 0.4 }), V.x, 0.85, V.z);
  box(0.74, 0.3, 0.54, pumpBody, V.x, 1.85, V.z);
  const vh = new Mesh(new TorusGeometry(0.35, 0.04, 6, 14, Math.PI * 1.3), hoseMat);
  vh.position.set(V.x, 1.25, V.z - 0.3);
  add(vh);
  col("staubsauger", V.x - 0.4, V.x + 0.4, V.z - 0.3, V.z + 0.3, 2);

  // ---------------- Waschstraße ----------------
  // Halle aus Sandwichpaneelen mit dunklem Sockel; innen gefliest, nasser Boden mit Abflussrinne,
  // Fahrschienen für das Portal, Radführung, LED-Leuchtbänder unter der Decke, Chemie-Schrank
  const W = S.hall;
  const ww = W.x1 - W.x0, wd = W.z1 - W.z0, wx = (W.x0 + W.x1) / 2, wz = (W.z0 + W.z1) / 2;
  const pTex = panelTexture();
  pTex.repeat.set(2, W.h / 4);
  const hallWall = surface("#ffffff", { map: pTex, roughness: 0.55, metalness: 0.1 });
  const blueBand = surface("#1f6fd1", { emissive: "#1f6fd1", emissiveIntensity: 0.15, roughness: 0.5 });
  city.nightMats.push(blueBand);
  const plinth = surface("#5b6168", { roughness: 0.7 });
  for (const [z, o] of [[W.z0 + 0.15, -1], [W.z1 - 0.15, 1]]) {
    box(ww, W.h, 0.3, hallWall, wx, W.h / 2, z);
    box(ww, 0.4, 0.34, blueBand, wx, W.h - 0.35, z);
    box(ww, 0.45, 0.04, plinth, wx, 0.225, z + o * 0.17, false);
  }
  box(ww + 0.4, 0.3, wd + 0.4, surface("#40464d", { roughness: 0.6 }), wx, W.h + 0.15, wz);
  // Rückwand (Portalanlage: einfahren, waschen, rückwärts wieder raus)
  box(0.3, W.h, wd, hallWall, W.x1 - 0.15, W.h / 2, wz);
  box(0.04, 0.45, wd, plinth, W.x1 + 0.02, 0.225, wz, false);
  col("waschhalle-n", W.x0, W.x1, W.z0, W.z0 + 0.3, W.h);
  col("waschhalle-s", W.x0, W.x1, W.z1 - 0.3, W.z1, W.h);
  col("waschhalle-o", W.x1 - 0.3, W.x1, W.z0, W.z1, W.h);
  // Innen: Fliesen bis 3 m, nachts vom Licht der Leuchtbänder aufgehellt
  const tTex = tileTexture();
  const tiles = (len) => {
    const t = tTex.clone();
    t.repeat.set(len / 1.2, 3 / 1.2);
    t.needsUpdate = true;
    const m = surface("#ffffff", { map: t, emissive: "#4a4e52", emissiveMap: t, emissiveIntensity: 0, roughness: 0.2, metalness: 0.05 });
    city.nightMats.push(m);
    return m;
  };
  const inLen = ww - 0.3;
  for (const [z, ry] of [[W.z0 + 0.302, 0], [W.z1 - 0.302, Math.PI]]) {
    const tw = new Mesh(new PlaneGeometry(inLen, 3), tiles(inLen));
    tw.position.set(W.x0 + inLen / 2, 1.5, z);
    tw.rotation.y = ry;
    add(tw, false, true);
  }
  const tb = new Mesh(new PlaneGeometry(wd - 0.6, 3), tiles(wd - 0.6));
  tb.position.set(W.x1 - 0.302, 1.5, wz);
  tb.rotation.y = -Math.PI / 2;
  add(tb, false, true);
  // nasser Boden und Rinne
  const fTex = washFloorTexture();
  fTex.repeat.set(inLen / 3, (wd - 0.6) / 3);
  const floorM = surface("#ffffff", { map: fTex, emissive: "#2a2c2f", emissiveMap: fTex, emissiveIntensity: 0, roughness: 0.18, metalness: 0.05 });
  city.nightMats.push(floorM);
  const wf = new Mesh(new PlaneGeometry(inLen, wd - 0.6), floorM);
  wf.rotation.x = -Math.PI / 2;
  wf.position.set(W.x0 + inLen / 2, 0.062, wz);
  add(wf, false, true);
  const gLen = ww - 2.4;
  const gTex = grateTexture();
  gTex.repeat.set(gLen / 0.4, 1);
  const grate = new Mesh(new PlaneGeometry(gLen, 0.26), surface("#ffffff", { map: gTex, roughness: 0.5, metalness: 0.6 }));
  grate.rotation.x = -Math.PI / 2;
  grate.position.set(W.x0 + 1.0 + gLen / 2, 0.068, wz + 1.55);
  add(grate, false, true);
  // Fahrschienen des Portals (Fuß, Steg, Kopf) entlang beider Wände
  const steelM = metal("#8d949b", { roughness: 0.45, metalness: 0.75 });
  const railLen = ww - 1.2;
  const railG = [];
  for (const s of [-1, 1]) {
    const rz = wz + s * (wd / 2 - 0.6);
    railG.push(new BoxGeometry(railLen, 0.02, 0.16).translate(0, 0.07, rz), new BoxGeometry(railLen, 0.08, 0.035).translate(0, 0.12, rz), new BoxGeometry(railLen, 0.035, 0.075).translate(0, 0.175, rz));
  }
  // Radführung links (verzinkte Rohre, vorn aufgeweitet)
  const guideM = metal("#b7bcc1", { roughness: 0.4, metalness: 0.8 });
  const gLn = 4.6;
  for (const dz of [-0.55, -1.05]) railG.push(new CylinderGeometry(0.04, 0.04, gLn, 10).rotateZ(Math.PI / 2).translate(0, 0.11, S.wash.z + dz));
  const rails = new Mesh(mergeGeometries(railG.slice(0, 6)), steelM);
  rails.position.x = W.x0 + 0.4 + railLen / 2;
  add(rails, false, true);
  const guide = new Mesh(mergeGeometries(railG.slice(6)), guideM);
  guide.position.x = S.wash.x - 1.2;
  add(guide, false, true);
  for (const dz of [-0.55, -1.05]) {
    const flare = new Mesh(new CylinderGeometry(0.04, 0.04, 0.9, 10), guideM);
    flare.rotation.z = Math.PI / 2;
    flare.rotation.y = dz > -0.8 ? 0.35 : -0.35;
    flare.position.set(S.wash.x - 1.2 - gLn / 2 - 0.42, 0.11, S.wash.z + dz + (dz > -0.8 ? 0.15 : -0.15));
    add(flare, false, true);
  }
  // LED-Leuchtbänder unter der Decke
  const ledM = surface("#eef2f5", { emissive: "#ffffff", emissiveIntensity: 0, roughness: 0.3 });
  city.nightMats.push(ledM);
  for (const s of [-1, 1]) box(ww - 1.6, 0.05, 0.14, ledM, wx - 0.3, W.h - 0.03, wz + s * 1.6, false);
  // Chemie-Schrank und Kanister an der Rückwand
  box(0.5, 1.7, 1.2, surface("#c9cdd1", { roughness: 0.45, metalness: 0.3 }), W.x1 - 0.55, 0.9, W.z1 - 1.1);
  box(0.02, 0.25, 0.5, surface("#e8b21c", { roughness: 0.5 }), W.x1 - 0.81, 1.4, W.z1 - 1.1, false);
  ["#2f6fe0", "#e8b21c", "#c8262c"].forEach((c, i) => {
    const can = new Mesh(new CylinderGeometry(0.17, 0.17, 0.52, 14), surface(c, { roughness: 0.55 }));
    can.position.set(W.x1 - 0.55, 0.32, W.z0 + 0.65 + i * 0.42);
    add(can);
  });
  // Schild über der Einfahrt auf einem Stahlsturz
  box(0.2, 1.0, wd, surface("#40464d", { roughness: 0.55 }), W.x0 + 0.1, W.h - 0.55, wz);
  const washTex = logoTexture(1024, 160, { sub: "WASCHANLAGE" });
  const ws = surface("#ffffff", { map: washTex, emissive: "#ffffff", emissiveMap: washTex, emissiveIntensity: 0.15, roughness: 0.4 });
  city.nightMats.push(ws);
  const wsign = new Mesh(new PlaneGeometry(wd - 0.8, (wd - 0.8) * 0.16), ws);
  wsign.position.set(W.x0 - 0.05, W.h - 0.6, wz);
  wsign.rotation.y = -Math.PI / 2;
  grp.add(wsign);
  // Portal: Edelstahl-Seitenständer auf Fahrwerken, Querträger mit Anzeige, zwei senkrechte und eine
  // waagerechte Textilbürste, Sprühbogen mit Düsen, Trocknerdüse – fährt beim Waschen über das Auto
  const gantry = new Group();
  gantry.position.set(S.wash.x, 0, S.wash.z);
  const frame = metal("#c3c9cf", { roughness: 0.32, metalness: 0.75 });
  const dark = surface("#33383e", { roughness: 0.6 });
  const stripe = surface("#1f6fd1", { roughness: 0.45 });
  const gBox = (w, h, d, m, x, y, z) => {
    const o = new Mesh(new BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    gantry.add(o);
    return o;
  };
  const side = wd / 2 - 0.6;
  for (const s of [-1, 1]) {
    gBox(0.75, 0.24, 0.3, dark, 0, 0.31, s * side);
    gBox(0.45, 3.05, 0.3, frame, 0, 1.95, s * side);
    gBox(0.02, 2.6, 0.18, stripe, -0.235, 1.8, s * side);
  }
  gBox(0.7, 0.5, wd - 0.9, frame, 0, 3.6, 0);
  gBox(0.02, 0.5, wd - 0.9, stripe, 0.36, 3.6, 0);
  // Anzeige zur Einfahrt hin
  const dispIdle = washDisplayTexture("EINFAHRT FREI", "#3dff7a");
  const dispBusy = washDisplayTexture("PROGRAMM LÄUFT", "#ffb020");
  const dispMat = new MeshBasicMaterial({ map: dispIdle, color: "#d8d8d8" });
  const disp = new Mesh(new PlaneGeometry(2.2, 0.41), dispMat);
  disp.position.set(-0.356, 3.6, 0);
  disp.rotation.y = -Math.PI / 2;
  gantry.add(disp);
  const brushMat = surface("#ffffff", { map: brushTexture(), roughness: 0.95, side: DoubleSide });
  brushMat.map.repeat.set(3, 1);
  const hubM = surface("#1d2a44", { roughness: 0.6 });
  const brushes = [];
  const makeBrush = (r, h) => {
    const b = new Mesh(brushGeometry(r, h), brushMat);
    for (const e of [-1, 1]) {
      const hub = new Mesh(new CylinderGeometry(r * 0.9, r * 0.9, 0.05, 24), hubM);
      hub.position.y = e * (h / 2 - 0.03);
      b.add(hub);
    }
    return b;
  };
  for (const s of [-1, 1]) {
    const b = makeBrush(0.5, 2.3);
    b.position.set(0.75, 1.35, s * 2.2);
    const shaft = new Mesh(new CylinderGeometry(0.05, 0.05, 0.85, 10), frame);
    shaft.position.y = 1.15 + 0.42;
    const motor = new Mesh(new CylinderGeometry(0.14, 0.14, 0.3, 16), dark);
    motor.position.y = 1.15 + 0.7;
    b.add(shaft, motor);
    gantry.add(b);
    brushes.push(b);
    gBox(0.7, 0.3, 0.4, frame, 0.65, 3.5, s * 2.2);
  }
  const hb = makeBrush(0.42, wd - 1.8);
  hb.rotation.x = Math.PI / 2;
  hb.position.set(-0.6, 2.35, 0);
  for (const e of [-1, 1]) {
    const stub = new Mesh(new CylinderGeometry(0.05, 0.05, 0.22, 10), frame);
    stub.position.y = e * ((wd - 1.8) / 2 + 0.1);
    hb.add(stub);
    gBox(0.08, 1.05, 0.08, frame, -0.6, 2.87, e * ((wd - 1.8) / 2 + 0.2));
    gBox(0.35, 0.08, 0.08, frame, -0.45, 3.38, e * ((wd - 1.8) / 2 + 0.2));
  }
  gantry.add(hb);
  brushes.push(hb);
  // Trocknerdüse (Haube mit dunklem Luftschlitz) vor dem Querträger
  gBox(0.45, 0.3, 3.6, frame, -0.6, 3.1, 0);
  gBox(0.28, 0.02, 3.4, dark, -0.6, 2.945, 0);
  gBox(0.35, 0.12, 3.6, frame, -0.45, 3.31, 0);
  // Sprühbogen mit Düsen hinter den Ständern
  const sprayG = [];
  const zs = 2.55;
  for (const s of [-1, 1]) {
    sprayG.push(new CylinderGeometry(0.025, 0.025, 2.9, 8).translate(0.3, 1.85, s * zs));
    for (let y = 0.6; y < 3.2; y += 0.42) sprayG.push(new BoxGeometry(0.04, 0.04, 0.07).translate(0.3, y, s * (zs - 0.05)));
  }
  sprayG.push(new CylinderGeometry(0.025, 0.025, zs * 2, 8).rotateX(Math.PI / 2).translate(0.3, 3.3, 0));
  for (let z = -2.1; z <= 2.11; z += 0.6) sprayG.push(new BoxGeometry(0.04, 0.07, 0.04).translate(0.3, 3.25, z));
  gantry.add(new Mesh(mergeGeometries(sprayG), metal("#aab1b8", { roughness: 0.35 })));
  gantry.traverse((o) => o.isMesh && o !== disp && (o.castShadow = shadows));
  grp.add(gantry);
  // Bedienterminal links vor der Einfahrt (Fahrerseite) auf einer kleinen Insel mit Anfahrschutz
  const T = { x: W.x0 - 1.3, z: S.wash.z - 1.55 };
  box(0.7, 0.12, 0.6, surface("#c8c6bf", { roughness: 0.8 }), T.x, 0.11, T.z, false);
  const termBody = surface("#2b2f35", { roughness: 0.45, metalness: 0.3 });
  box(0.42, 1.3, 0.3, termBody, T.x, 0.82, T.z);
  box(0.46, 0.08, 0.36, surface("#1f6fd1", { roughness: 0.45 }), T.x, 1.51, T.z);
  const tTx = washTerminalTexture();
  const termScreen = new Mesh(new PlaneGeometry(0.3, 0.234), new MeshBasicMaterial({ map: tTx, color: "#cfcfcf" }));
  termScreen.position.set(T.x, 1.22, T.z + 0.151);
  grp.add(termScreen);
  box(0.16, 0.05, 0.02, surface("#111316", { roughness: 0.3 }), T.x, 0.98, T.z + 0.155, false);
  const bollard = new Mesh(new CylinderGeometry(0.06, 0.06, 0.9, 12), surface("#e8b21c", { roughness: 0.5 }));
  bollard.position.set(T.x - 0.45, 0.5, T.z);
  add(bollard);
  col("waschterminal", T.x - 0.5, T.x + 0.25, T.z - 0.25, T.z + 0.25, 1.5);
  // Ampel an der Einfahrt (grün = frei)
  const lampGreen = new MeshBasicMaterial({ color: "#2fd17f", toneMapped: false });
  const lampRed = new MeshBasicMaterial({ color: "#3a1210", toneMapped: false });
  const tl = new Group();
  tl.position.set(W.x0 + 0.3, 2.7, W.z0 + 0.5);
  const tlb = new Mesh(new BoxGeometry(0.2, 0.6, 0.3), surface(DARK));
  tl.add(tlb);
  const lr = new Mesh(new CylinderGeometry(0.09, 0.09, 0.04, 12), lampRed);
  lr.rotation.z = Math.PI / 2;
  lr.position.set(-0.11, 0.14, 0);
  const lg = new Mesh(new CylinderGeometry(0.09, 0.09, 0.04, 12), lampGreen);
  lg.rotation.z = Math.PI / 2;
  lg.position.set(-0.11, -0.14, 0);
  tl.add(lr, lg);
  grp.add(tl);
  // Wasserdampf beim Waschen (leicht durchsichtige Fläche)
  const spray = new Mesh(new PlaneGeometry(2.6, 3.2), new MeshBasicMaterial({ color: "#dcecff", transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }));
  spray.position.set(S.wash.x + 0.2, 1.7, S.wash.z);
  spray.rotation.y = Math.PI / 2;
  grp.add(spray);

  // ---------------- Blitzersäulen mit Tempo-50-Schild ----------------
  const camBody = metal("#a7aeb6", { roughness: 0.45, metalness: 0.7 });
  const camGlass = surface("#14181c", { roughness: 0.1, metalness: 0.6 });
  const limit = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    x.fillStyle = "#ffffff";
    x.beginPath();
    x.arc(64, 64, 62, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = "#d0202a";
    x.lineWidth = 14;
    x.beginPath();
    x.arc(64, 64, 54, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = "#111";
    x.font = `700 60px "Barlow Condensed", Arial, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(String(SPEED_LIMIT), 64, 68);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  })();
  const limitMat = new MeshBasicMaterial({ map: limit, transparent: true });
  const backMat = surface("#9aa0a6", { roughness: 0.6 });
  const flashes = {};
  for (const cam of CAMERAS) {
    const cg = new Group();
    cg.position.set(cam.x, 0, cam.z);
    // Säule quer zur Fahrbahn: Messfenster in beide Fahrtrichtungen
    const along = cam.axis === "z";
    const col3 = new Mesh(new BoxGeometry(0.55, 3.4, 0.55), camBody);
    col3.position.y = 1.7;
    cg.add(col3);
    for (const sgn of [-1, 1]) {
      const win = new Mesh(new PlaneGeometry(0.36, 0.5), camGlass);
      win.position.set(along ? 0 : sgn * 0.28, 2.6, along ? sgn * 0.28 : 0);
      win.rotation.y = along ? (sgn > 0 ? 0 : Math.PI) : sgn * (Math.PI / 2);
      cg.add(win);
      const fl = new Mesh(new PlaneGeometry(0.3, 0.2), new MeshBasicMaterial({ color: "#2a1010", toneMapped: false }));
      fl.position.set(along ? 0 : sgn * 0.281, 1.95, along ? sgn * 0.281 : 0);
      fl.rotation.y = win.rotation.y;
      cg.add(fl);
      (flashes[cam.id] ||= []).push(fl.material);
    }
    // weiß-rote Warnbanderole
    const band = new Mesh(new BoxGeometry(0.57, 0.18, 0.57), redBand);
    band.position.y = 0.9;
    cg.add(band);
    // Tempo-50-Schild 6 m vor der Säule, zum ankommenden Verkehr gedreht (Rechtsverkehr)
    const sign50 = new Group();
    sign50.position.set(along ? 0 : cam.dir * 6, 0, along ? cam.dir * 6 : 0);
    const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 2.5, 8), steel);
    pole.position.y = 1.25;
    const disc = new Mesh(new PlaneGeometry(0.62, 0.62), limitMat);
    disc.position.y = 2.3;
    disc.rotation.y = along ? (cam.dir > 0 ? 0 : Math.PI) : cam.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const back = new Mesh(new PlaneGeometry(0.62, 0.62), backMat);
    back.position.y = 2.3;
    back.rotation.y = disc.rotation.y + Math.PI;
    back.position.x = along ? 0 : -cam.dir * 0.01;
    back.position.z = along ? -cam.dir * 0.01 : 0;
    sign50.add(pole, disc, back);
    cg.add(sign50);
    cg.traverse((o) => o.isMesh && (o.castShadow = shadows));
    grp.add(cg);
    col("blitzer", cam.x - 0.3, cam.x + 0.3, cam.z - 0.3, cam.z + 0.3, 3.4);
  }
  let flashT = 0, flashId = null;

  city.group.add(grp);
  let washT = 0;
  return {
    group: grp,
    // nachts: Lichtpfütze unter dem Dach
    setNight(lit) {
      poolMat.opacity = lit * 0.45;
    },
    // Waschgang: Bürsten drehen sich, Ampel rot, Gischt
    startWash(sec = 6) {
      washT = sec;
    },
    get washing() {
      return washT > 0;
    },
    // Blitzer löst aus: zwei kurze rote Blitze an der Säule
    flashCam(id) {
      flashId = id;
      flashT = 0.6;
    },
    update(dt) {
      if (flashT > 0) {
        flashT = Math.max(0, flashT - dt);
        const on = flashT > 0 && Math.floor(flashT * 10) % 3 === 0;
        for (const m of flashes[flashId] || []) m.color.set(on ? "#ff2a1a" : "#2a1010");
      }
      if (washT <= 0) return;
      washT = Math.max(0, washT - dt);
      for (const b of brushes) b.rotation.y += dt * 9;
      dispMat.map = washT > 0 ? dispBusy : dispIdle;
      gantry.position.x = S.wash.x + Math.sin(washT * 1.4) * 1.6;
      spray.material.opacity = washT > 0 ? 0.18 + Math.sin(washT * 12) * 0.05 : 0;
      lampRed.color.set(washT > 0 ? "#ff3020" : "#3a1210");
      lampGreen.color.set(washT > 0 ? "#0e3a20" : "#2fd17f");
      if (washT === 0) {
        gantry.position.x = S.wash.x;
        spray.material.opacity = 0;
      }
    },
    dispose() {},
  };
}
