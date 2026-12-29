// =====================================================================
//  Cockpit: echter Innenraum für das eigene Auto (Fahrersitz links)
//  Armaturenbrett mit digitalem Kombiinstrument (Tacho, Drehzahl, Gang,
//  Blinker, Warnlampen), Mittelbildschirm (Navi-Karte, Radio, Uhrzeit),
//  Lenkrad mit Händen, Wählhebel, Start-Knopf, Warnblinker, Pedale,
//  Sitze, Türverkleidungen, Dachhimmel, Innenspiegel, Sonnenblenden,
//  Ambientebeleuchtung. Alles aus eigenen Formen, keine fremden Marken.
//  Koordinaten wie carmodel.js: Front bei +z, Fahrer bei +x.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, MeshStandardMaterial, MeshBasicMaterial, BoxGeometry, CylinderGeometry, TorusGeometry, SphereGeometry, PlaneGeometry, CapsuleGeometry, Shape, ExtrudeGeometry, BufferGeometry, Float32BufferAttribute, CanvasTexture, SRGBColorSpace, AdditiveBlending, Vector3, DoubleSide } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { headBeamTexture } from "./textures.js";
import * as L from "./layout.js";
import { gearLabel, kmh } from "./drive.js";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Lage aller Teile aus den Karosseriemaßen
export function cockpitLayout(d, cab) {
  const zW = cab.zW;
  const floorY = d.ground + 0.08;
  const yW = cab.base(zW);
  const yT = Math.max(yW + 0.03, d.belt + 0.06);
  const zDash = zW - 0.6;
  const eyeZ = zW - 1.42;
  const eyeY = Math.min(d.belt + (d.roofH - d.belt) * 0.52, cab.roof(eyeZ) - 0.17);
  const drvX = Math.min(0.39, cab.wb(eyeZ) * 0.48);
  const seatY = Math.max(floorY + 0.14, eyeY - 0.72);
  return { zW, floorY, yW, yT, zDash, eyeZ, eyeY, drvX, seatY, wheel: { x: drvX, y: yT - 0.1, z: zDash - 0.2, tilt: -0.38 } };
}

const M = {};
function mats(style) {
  const key = style;
  if (M[key]) return M[key];
  const lux = style === "staat";
  const sport = style === "sport";
  const std = (color, roughness, metalness = 0, extra = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...extra });
  M[key] = {
    dash: std("#202226", 0.72),
    dashTop: std("#151618", 0.92),
    soft: std(lux ? "#5a4636" : "#2a2c30", 0.65),
    seat: std(lux ? "#cbbd9f" : sport ? "#18181a" : "#2c2e33", lux ? 0.55 : 0.7),
    seatIn: std(lux ? "#b9aa8b" : sport ? "#8c1d1d" : "#3a3d43", 0.8),
    piano: std("#08090a", 0.12, 0.35),
    alu: std("#b7bcc2", 0.28, 0.9),
    liner: std(lux ? "#d8d0bf" : "#b9b5ad", 0.95),
    pillar: std(lux ? "#cfc6b4" : "#55575b", 0.88),
    carpet: std("#18191b", 1),
    wood: std("#5b3a22", 0.35, 0.05),
    glove: std("#1c1b1d", 0.55),
    sleeve: std("#1f2532", 0.82),
    cuff: std("#e9eaec", 0.7),
    mirror: std("#9aa3ad", 0.04, 1),
    ambient: new MeshBasicMaterial({ color: "#3d8bff", toneMapped: false, transparent: true, opacity: 0.0 }),
    startRing: new MeshBasicMaterial({ color: "#ff3b30", toneMapped: false }),
    hazard: new MeshStandardMaterial({ color: "#7a1010", roughness: 0.4, emissive: "#ff2a1a", emissiveIntensity: 0 }),
  };
  return M[key];
}

function mesh(geo, mat, shadows, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = shadows;
  return m;
}
const rbox = (w, h, d, r = 0.02, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));

// Fläche aus Querschnitten (Liste von Punktreihen) – Normalen zeigen zur Seite `inward`
function loft(rows, inward) {
  const pos = [], nor = [];
  const I = rows.length, J = rows[0].length;
  const P = rows;
  const normal = (i, j) => {
    const a = P[Math.min(I - 1, i + 1)][j], b = P[Math.max(0, i - 1)][j];
    const c = P[i][Math.min(J - 1, j + 1)], e = P[i][Math.max(0, j - 1)];
    const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - e[0], c[1] - e[1], c[2] - e[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((q) => q / l);
    if (n[0] * inward[0] + n[1] * inward[1] + n[2] * inward[2] < 0) n = n.map((q) => -q);
    return n;
  };
  const N = P.map((r, i) => r.map((_, j) => normal(i, j)));
  for (let i = 0; i < I - 1; i++)
    for (let j = 0; j < J - 1; j++) {
      const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        let tri = t.map((k) => quad[k]);
        const A = P[tri[0][0]][tri[0][1]], B = P[tri[1][0]][tri[1][1]], C = P[tri[2][0]][tri[2][1]];
        const cr = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
        const n0 = N[tri[0][0]][tri[0][1]];
        if (cr[0] * n0[0] + cr[1] * n0[1] + cr[2] * n0[2] < 0) tri = [tri[0], tri[2], tri[1]];
        for (const [a, b] of tri) {
          pos.push(...P[a][b]);
          nor.push(...N[a][b]);
        }
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  return g;
}

// Sitz (Ursprung = Sitzfläche hinten Mitte, Blick nach +z)
function seat(m, w, shadows, lux) {
  const g = new Group();
  const cushion = mesh(rbox(w, 0.11, 0.5, 0.04, 3), m.seat, shadows, 0, 0.055, 0.25);
  const insert = mesh(rbox(w * 0.6, 0.02, 0.4, 0.008), m.seatIn, shadows, 0, 0.112, 0.25);
  g.add(cushion, insert);
  for (const sx of [1, -1]) g.add(mesh(rbox(0.075, 0.075, 0.46, 0.03, 3), m.seat, shadows, sx * (w / 2 - 0.04), 0.13, 0.25));
  const back = new Group();
  back.position.set(0, 0.07, 0.02);
  back.rotation.x = -0.24;
  back.add(mesh(rbox(w, 0.62, 0.12, 0.045, 3), m.seat, shadows, 0, 0.33, -0.03));
  back.add(mesh(rbox(w * 0.6, 0.48, 0.02, 0.008), m.seatIn, shadows, 0, 0.3, 0.035));
  for (const sx of [1, -1]) {
    const b = mesh(rbox(0.085, 0.5, 0.17, 0.035, 3), m.seat, shadows, sx * (w / 2 - 0.045), 0.31, 0.0);
    b.rotation.y = sx * 0.18;
    back.add(b);
    back.add(mesh(new CylinderGeometry(0.007, 0.007, 0.08, 6), m.alu, false, sx * 0.07, 0.68, -0.03));
  }
  back.add(mesh(rbox(lux ? 0.3 : 0.27, 0.19, 0.11, 0.045, 3), m.seat, shadows, 0, 0.77, -0.03));
  g.add(back);
  return g;
}

// Hand im Handschuh am Lenkradkranz (lokal: y = Kranz-Richtung, -z = zum Fahrer)
function hand(m) {
  const g = new Group();
  const palm = mesh(rbox(0.07, 0.09, 0.035, 0.014), m.glove, false, 0, 0, -0.03);
  const fingers = mesh(new CapsuleGeometry(0.019, 0.06, 4, 8), m.glove, false, 0.012, 0, 0.014);
  const knuckles = mesh(new CapsuleGeometry(0.02, 0.055, 4, 8), m.glove, false, 0.03, 0, -0.012);
  const thumb = mesh(new CapsuleGeometry(0.012, 0.04, 3, 6), m.glove, false, -0.022, 0.038, -0.004);
  thumb.rotation.z = 0.9;
  g.add(palm, fingers, knuckles, thumb);
  return g;
}

// ---------------- Anzeigen (Canvas) ----------------
function canvasTex(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return { c, x: c.getContext("2d"), t };
}

function gauge(x, cx, cy, r, val, max, step, label, unit, red = null) {
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  x.lineCap = "round";
  x.strokeStyle = "rgba(255,255,255,0.12)";
  x.lineWidth = 9;
  x.beginPath();
  x.arc(cx, cy, r, a0, a1);
  x.stroke();
  const f = clamp(val / max, 0, 1);
  const grd = x.createLinearGradient(cx - r, cy, cx + r, cy);
  grd.addColorStop(0, "#2f7bff");
  grd.addColorStop(1, "#66d0ff");
  x.strokeStyle = grd;
  x.beginPath();
  x.arc(cx, cy, r, a0, a0 + (a1 - a0) * f);
  x.stroke();
  if (red != null) {
    x.strokeStyle = "rgba(255,60,50,0.85)";
    x.lineWidth = 4;
    x.beginPath();
    x.arc(cx, cy, r + 9, a0 + (a1 - a0) * (red / max), a1);
    x.stroke();
  }
  x.fillStyle = "rgba(255,255,255,0.75)";
  x.font = "600 15px Arial, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  for (let v = 0; v <= max + 1e-6; v += step) {
    const a = a0 + (a1 - a0) * (v / max);
    x.fillText(String(Math.round(v / (unit === "x1000" ? 1000 : 1))), cx + Math.cos(a) * (r - 22), cy + Math.sin(a) * (r - 22));
  }
  // Zeiger
  const a = a0 + (a1 - a0) * f;
  x.strokeStyle = "#ff4b3a";
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(cx + Math.cos(a) * 14, cy + Math.sin(a) * 14);
  x.lineTo(cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4));
  x.stroke();
  x.fillStyle = "#11161d";
  x.beginPath();
  x.arc(cx, cy, 14, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#ffffff";
  x.font = "700 30px Arial, sans-serif";
  x.fillText(label, cx, cy + r * 0.55);
  x.fillStyle = "rgba(255,255,255,0.55)";
  x.font = "500 13px Arial, sans-serif";
  x.fillText(unit === "x1000" ? "U/min x1000" : unit, cx, cy + r * 0.55 + 24);
}

function arrow(x, cx, cy, dir, on) {
  x.fillStyle = on ? "#34e05a" : "rgba(255,255,255,0.1)";
  x.beginPath();
  x.moveTo(cx + dir * 16, cy);
  x.lineTo(cx, cy - 12);
  x.lineTo(cx, cy - 5);
  x.lineTo(cx - dir * 12, cy - 5);
  x.lineTo(cx - dir * 12, cy + 5);
  x.lineTo(cx, cy + 5);
  x.lineTo(cx, cy + 12);
  x.closePath();
  x.fill();
}

function drawCluster(D, s) {
  const { x, c } = D;
  const w = c.width, h = c.height;
  const bg = x.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#05070a");
  bg.addColorStop(1, "#0d141d");
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);
  if (!s.engine && !s.ignition) {
    x.fillStyle = "rgba(255,255,255,0.18)";
    x.font = "600 22px Arial, sans-serif";
    x.textAlign = "center";
    x.fillText("Motor aus · START drücken", w / 2, h / 2);
    return;
  }
  const maxK = Math.max(60, Math.ceil((s.vmax * 3.6 * 1.2) / 20) * 20);
  gauge(x, 112, 104, 78, s.kmh, maxK, 20, String(s.kmh), "km/h");
  if (s.ev) gauge(x, w - 112, 104, 78, s.power, 100, 20, String(Math.round(s.power)), "% Leistung");
  else gauge(x, w - 112, 104, 78, s.rpm, 8000, 1000, String(Math.round(s.rpm / 100) / 10), "x1000", 6400);
  // Mitte: Gang, Uhrzeit, Kilometer
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "#ffffff";
  x.font = "800 52px Arial, sans-serif";
  x.fillText(s.gear[0], w / 2 - (s.gear.length > 1 ? 10 : 0), 100);
  if (s.gear.length > 1) {
    x.font = "700 24px Arial, sans-serif";
    x.fillText(s.gear.slice(1), w / 2 + 22, 112);
  }
  x.font = "600 16px Arial, sans-serif";
  x.fillStyle = "rgba(255,255,255,0.7)";
  x.fillText(s.clock, w / 2, 152);
  x.fillText(`${s.odo.toFixed(1)} km`, w / 2, 174);
  // Leuchten oben
  const blinkOn = s.blinkPhase;
  arrow(x, w / 2 - 54, 30, -1, blinkOn && (s.ind < 0 || s.hazard));
  arrow(x, w / 2 + 54, 30, 1, blinkOn && (s.ind > 0 || s.hazard));
  x.font = "700 13px Arial, sans-serif";
  if (s.lights === 1) {
    x.fillStyle = "#34e05a";
    x.fillText("LICHT", w / 2, 30);
  } else if (s.lights === 2) {
    x.fillStyle = "#3d8bff";
    x.fillText("FERNLICHT", w / 2, 30);
  }
  let wx = w / 2 - 70;
  const warn = (txt, col) => {
    x.fillStyle = col;
    x.fillText(txt, wx, 56);
    wx += 70;
  };
  if (!s.belt) warn("GURT!", "#ff3b30");
  else wx += 70;
  if (s.handbrake) warn("(P)", "#ff3b30");
  else wx += 70;
  if (s.wipers) warn("WISCHER", "#ffffff");
  // Tankanzeige (nur wenn das Auto einen echten Tankstand hat)
  if (s.fuel != null) {
    x.fillStyle = "rgba(255,255,255,0.15)";
    x.fillRect(w / 2 - 50, h - 14, 100, 5);
    x.fillStyle = s.fuel < 0.15 ? "#ffb21e" : "#ffffff";
    x.fillRect(w / 2 - 50, h - 14, 100 * clamp(s.fuel, 0, 1), 5);
  }
}

function drawScreen(D, s) {
  const { x, c } = D;
  const w = c.width, h = c.height;
  x.fillStyle = "#0b0f15";
  x.fillRect(0, 0, w, h);
  if (!s.engine && !s.ignition) {
    x.fillStyle = "rgba(255,255,255,0.08)";
    x.fillRect(0, 0, w, h);
    return;
  }
  // Karte (Norden oben ist verwirrend im Auto – Fahrtrichtung oben)
  const top = 34, mh = h - top - 40;
  x.save();
  x.beginPath();
  x.rect(0, top, w, mh);
  x.clip();
  x.fillStyle = "#1b2a1f";
  x.fillRect(0, top, w, mh);
  const k = 2.6; // Pixel je Meter
  x.translate(w / 2, top + mh * 0.68);
  x.rotate(s.ry + Math.PI);
  x.scale(k, k);
  x.translate(-s.x, -s.z);
  x.fillStyle = "#2b5e86";
  x.beginPath();
  x.arc(L.LAKE.x, L.LAKE.z, L.LAKE.r, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = "#59606b";
  for (const z of L.ROADS_Z) x.fillRect(-L.HALF, z - L.ROAD_W / 2, L.HALF * 2, L.ROAD_W);
  for (const r of L.ROADS_X) x.fillRect(r.x - L.ROAD_W / 2, r.from, L.ROAD_W, r.to - r.from);
  x.fillStyle = "rgba(255,255,255,0.35)";
  for (const z of L.ROADS_Z) x.fillRect(-L.HALF, z - 0.12, L.HALF * 2, 0.24);
  for (const r of L.ROADS_X) x.fillRect(r.x - 0.12, r.from, 0.24, r.to - r.from);
  for (const b of s.colliders || []) {
    x.fillStyle = b.id === "home" ? "#b89b45" : "#3a4048";
    x.fillRect(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ);
  }
  if (s.target) {
    x.strokeStyle = "#ffd36b";
    x.lineWidth = 1.2;
    x.setLineDash([2.5, 2]);
    x.beginPath();
    x.moveTo(s.x, s.z);
    x.lineTo(s.target.x, s.target.z);
    x.stroke();
    x.setLineDash([]);
    x.fillStyle = "#ffd36b";
    x.beginPath();
    x.arc(s.target.x, s.target.z, 2.6, 0, Math.PI * 2);
    x.fill();
  }
  x.restore();
  // eigenes Auto (Pfeil, fest in der Mitte)
  x.save();
  x.translate(w / 2, top + mh * 0.68);
  x.fillStyle = "#3d8bff";
  x.strokeStyle = "#ffffff";
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, -13);
  x.lineTo(9, 10);
  x.lineTo(0, 5);
  x.lineTo(-9, 10);
  x.closePath();
  x.fill();
  x.stroke();
  x.restore();
  // Kopfzeile
  x.fillStyle = "#121923";
  x.fillRect(0, 0, w, top);
  x.fillStyle = "#ffffff";
  x.font = "700 18px Arial, sans-serif";
  x.textBaseline = "middle";
  x.textAlign = "left";
  x.fillText(s.clock, 14, top / 2);
  x.textAlign = "right";
  x.fillStyle = "rgba(255,255,255,0.75)";
  x.font = "500 15px Arial, sans-serif";
  x.fillText(`${s.temp} °C`, w - 14, top / 2);
  x.textAlign = "center";
  x.fillText(s.target ? `Ziel: ${s.target.name} · ${s.target.dist} m` : "Kein Ziel gesetzt", w / 2, top / 2);
  // Fußzeile: Radio
  x.fillStyle = "#121923";
  x.fillRect(0, h - 40, w, 40);
  x.textAlign = "left";
  x.fillStyle = s.radio ? "#66d0ff" : "rgba(255,255,255,0.45)";
  x.font = "700 16px Arial, sans-serif";
  x.fillText(s.radio ? `♪  ${s.radio}` : "Radio aus", 14, h - 20);
  x.textAlign = "right";
  x.fillStyle = "rgba(255,255,255,0.6)";
  x.font = "500 14px Arial, sans-serif";
  x.fillText(`${s.kmh} km/h`, w - 14, h - 20);
}

function drawGear(D, gear) {
  const { x, c } = D;
  x.fillStyle = "#07080a";
  x.fillRect(0, 0, c.width, c.height);
  x.font = "800 26px Arial, sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  ["P", "R", "N", "D"].forEach((g, i) => {
    x.fillStyle = g === gear ? "#ffffff" : "rgba(255,255,255,0.25)";
    x.fillText(g, c.width / 2, 20 + i * 30);
  });
}

// ---------------- Aufbau ----------------
// d = Maße (carDims), cab = carParts(...).cabin
export function buildCockpit(style, d, cab, { shadows = true, lod = "hi" } = {}) {
  const m = mats(style);
  const lay = cockpitLayout(d, cab);
  const { zW, floorY, yT, zDash, eyeZ, eyeY, drvX, seatY } = lay;
  const root = new Group();
  root.name = "cockpit";
  const zR = cab.zR + 0.03;
  const hwIn = (z) => cab.hw(z) - 0.088;
  const lux = style === "staat";

  // Türverkleidungen links/rechts (mit Armlehne und Ablage)
  for (const sx of [1, -1]) {
    const zs = [];
    const n = lod === "lo" ? 6 : 12;
    for (let i = 0; i <= n; i++) zs.push(zR + ((zW - 0.02 - zR) * i) / n);
    const rows = zs.map((z) => {
      const x0 = hwIn(z), yb = cab.base(z);
      const pts = [
        [x0 - 0.0, floorY],
        [x0 - 0.005, d.belt - 0.36],
        [x0 - 0.07, d.belt - 0.27],
        [x0 - 0.075, d.belt - 0.2],
        [x0 - 0.02, d.belt - 0.19],
        [x0 + 0.0, yb - 0.04],
        [x0 + 0.015, yb + 0.012],
        [x0 + 0.04, yb + 0.024],
        [cab.wb(z) - 0.004, yb + 0.024],
      ];
      return pts.map(([x, y]) => [sx * x, y, z]);
    });
    const g = loft(rows, [-sx, 0, 0]);
    root.add(mesh(g, m.dash, shadows));
    // Lederstreifen und Griff
    const zMid = (zDash + eyeZ) / 2 - 0.1;
    const strip = mesh(rbox(0.012, 0.11, 0.62, 0.005), m.soft, shadows, sx * (hwIn(zMid) - 0.012), d.belt - 0.1, zMid);
    root.add(strip);
    root.add(mesh(rbox(0.02, 0.025, 0.12, 0.008), m.alu, false, sx * (hwIn(eyeZ + 0.35) - 0.03), d.belt - 0.06, eyeZ + 0.35));
    // Lautsprecher unten vorn
    const spk = mesh(new CylinderGeometry(0.075, 0.075, 0.012, 20), m.piano, false, sx * (hwIn(zDash) - 0.005), floorY + 0.17, zDash - 0.05);
    spk.rotation.z = Math.PI / 2;
    root.add(spk);
  }

  // Boden mit Teppich, Mitteltunnel
  const fw = (cab.hw(0) - 0.1) * 2;
  const floor = new PlaneGeometry(fw, zW - zR);
  floor.rotateX(-Math.PI / 2);
  root.add(mesh(floor, m.carpet, shadows, 0, floorY, (zW + zR) / 2));
  // Rückwand und Hutablage
  const yShelf = cab.base(zR) - 0.01;
  const back = new PlaneGeometry(fw, yShelf - floorY);
  root.add(mesh(back, m.carpet, shadows, 0, (yShelf + floorY) / 2, zR + 0.01));
  const shelf = new PlaneGeometry(fw, 0.32);
  shelf.rotateX(-Math.PI / 2);
  root.add(mesh(shelf, m.carpet, shadows, 0, yShelf, zR + 0.16));

  // Armaturenbrett: Querschnitt (z, y) über die ganze Breite
  const dashW = cab.hw(zDash + 0.3) - 0.085;
  const sh = new Shape();
  const pts = [
    [zW + 0.04, lay.yW - 0.03],
    [zW - 0.1, yT - 0.006],
    [zW - 0.46, yT],
    [zW - 0.54, yT - 0.012],
    [zW - 0.59, yT - 0.045],
    [zW - 0.6, yT - 0.2],
    [zW - 0.52, yT - 0.33],
    [zW - 0.3, floorY + 0.26],
    [zW - 0.06, floorY + 0.08],
    [zW + 0.04, floorY + 0.08],
  ];
  sh.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) sh.lineTo(p[0], p[1]);
  sh.closePath();
  const dg = new ExtrudeGeometry(sh, { depth: dashW * 2, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
  dg.rotateY(-Math.PI / 2);
  dg.translate(dashW, 0, 0);
  dg.computeVertexNormals();
  root.add(mesh(dg, m.dash, shadows));
  // dunkle, matte Oberseite gegen Spiegelungen in der Scheibe
  const topG = new PlaneGeometry(dashW * 2, 0.42);
  topG.rotateX(-Math.PI / 2);
  root.add(mesh(topG, m.dashTop, shadows, 0, yT + 0.017, zW - 0.28));
  // Zierleiste (Holz in der Staatskarosse, sonst Alu) und Ambientebeleuchtung
  root.add(mesh(rbox(dashW * 2 - 0.06, 0.035, 0.012, 0.005), lux ? m.wood : m.alu, false, 0, yT - 0.115, zDash - 0.012));
  const amb = mesh(new BoxGeometry(dashW * 2 - 0.1, 0.004, 0.004), m.ambient, false, 0, yT - 0.137, zDash - 0.02);
  root.add(amb);
  // Lüftungsdüsen
  for (const vx of [0.08, -0.08, dashW - 0.1, -(dashW - 0.1)]) {
    const v = new Group();
    v.position.set(vx, yT - 0.07, zDash - 0.006);
    v.add(mesh(rbox(0.1, 0.04, 0.012, 0.006), m.piano, false));
    for (let k = -1; k <= 1; k++) v.add(mesh(new BoxGeometry(0.088, 0.003, 0.004), m.alu, false, 0, k * 0.011, -0.007));
    root.add(v);
  }
  // Warnblinker-Taste
  const hz = mesh(new CylinderGeometry(0.012, 0.012, 0.008, 3), m.hazard, false, 0, yT - 0.165, zDash + 0.01);
  hz.rotation.x = Math.PI / 2;
  root.add(hz);

  // Kombiinstrument hinter dem Lenkrad mit Blende
  const cl = canvasTex(512, 192);
  const clMat = new MeshBasicMaterial({ map: cl.t, toneMapped: false });
  const clMesh = new Mesh(new PlaneGeometry(0.3, 0.1125), clMat);
  clMesh.position.set(drvX, yT - 0.035, zDash - 0.008);
  clMesh.rotation.set(0.12, Math.PI, 0);
  root.add(clMesh);
  root.add(mesh(rbox(0.36, 0.028, 0.13, 0.012), m.dash, shadows, drvX, yT + 0.03, zDash + 0.03));
  for (const sx of [1, -1]) root.add(mesh(rbox(0.022, 0.09, 0.12, 0.008), m.dash, shadows, drvX + sx * 0.175, yT - 0.01, zDash + 0.03));

  // Mittelbildschirm (frei stehend auf dem Armaturenbrett)
  const sc = canvasTex(480, 300);
  const scMat = new MeshBasicMaterial({ map: sc.t, toneMapped: false });
  const scr = new Group();
  scr.position.set(0, yT + 0.085, zDash + 0.06);
  scr.rotation.x = 0.2;
  const scMesh = new Mesh(new PlaneGeometry(0.256, 0.16), scMat);
  scMesh.rotation.y = Math.PI;
  scMesh.position.z = -0.008;
  scr.add(scMesh, mesh(rbox(0.272, 0.176, 0.014, 0.008), m.piano, false));
  root.add(scr);

  // Lenkrad (dreht um seine Achse), Lenksäule
  const W0 = lay.wheel;
  const wheelG = new Group();
  wheelG.position.set(W0.x, W0.y, W0.z);
  wheelG.rotation.x = W0.tilt;
  const spin = new Group();
  wheelG.add(spin);
  spin.add(mesh(new TorusGeometry(0.185, 0.0175, 12, 48), m.soft, false));
  for (const sx of [1, -1]) spin.add(mesh(rbox(0.12, 0.034, 0.022, 0.01), m.dash, false, sx * 0.112, -0.01, -0.008));
  spin.add(mesh(rbox(0.036, 0.11, 0.022, 0.01), m.dash, false, 0, -0.12, -0.008));
  for (const sx of [1, -1]) spin.add(mesh(rbox(0.05, 0.022, 0.006, 0.004), m.alu, false, sx * 0.1, -0.008, -0.021));
  const hub = mesh(new CylinderGeometry(0.066, 0.07, 0.05, 28), m.dash, false, 0, -0.01, -0.02);
  hub.rotation.x = Math.PI / 2;
  spin.add(hub);
  spin.add(mesh(new CylinderGeometry(0.03, 0.03, 0.004, 20), m.alu, false, 0, -0.01, -0.046).rotateX(Math.PI / 2));
  // Hände um 10 und 2 Uhr
  const hands = [];
  for (const sx of [1, -1]) {
    // Fahrer-links = +x; Hand-y zeigt am Kranz entlang, Daumen jeweils nach oben
    const a = sx > 0 ? Math.PI / 6 : Math.PI - Math.PI / 6;
    const h = hand(m);
    h.position.set(Math.cos(a) * 0.185, Math.sin(a) * 0.185, 0);
    h.rotation.z = a;
    h.scale.y = sx;
    spin.add(h);
    hands.push(h);
  }
  const column = mesh(new CylinderGeometry(0.034, 0.042, 0.26, 14), m.dash, false, 0, 0, 0.13);
  column.rotation.x = Math.PI / 2;
  wheelG.add(column);
  // Blinker- und Wischerhebel
  for (const sx of [1, -1]) {
    const lever = mesh(new CylinderGeometry(0.006, 0.008, 0.12, 8), m.dash, false, sx * 0.08, 0.0, 0.06);
    lever.rotation.z = Math.PI / 2;
    wheelG.add(lever);
  }
  root.add(wheelG);
  // Unterarme (werden jedes Bild zwischen Ellbogen und Handgelenk ausgerichtet)
  const arms = [];
  for (const sx of [1, -1]) {
    const arm = new Group();
    const sleeve = mesh(new CylinderGeometry(0.036, 0.03, 1, 14), m.sleeve, false);
    const cuff = mesh(new CylinderGeometry(0.029, 0.029, 0.025, 14), m.cuff, false, 0, 0.5, 0);
    arm.add(sleeve, cuff);
    root.add(arm);
    arms.push({ g: arm, sleeve, cuff, elbow: new Vector3(drvX + sx * 0.3, W0.y - 0.3, W0.z - 0.26) });
  }

  // Mittelkonsole mit Wählhebel, Start-Knopf, Ablagen, Armlehne
  const cz0 = zDash - 0.0, cz1 = eyeZ - 0.15;
  const consH = Math.max(0.2, seatY + 0.14 - floorY);
  root.add(mesh(rbox(0.2, consH, cz0 - cz1, 0.03, 3), m.dash, shadows, 0, floorY + consH / 2, (cz0 + cz1) / 2));
  root.add(mesh(rbox(0.17, 0.012, 0.3, 0.005), m.piano, false, 0, floorY + consH + 0.002, eyeZ + 0.42));
  const lever = new Group();
  lever.position.set(0.0, floorY + consH, eyeZ + 0.38);
  lever.add(mesh(new CylinderGeometry(0.012, 0.016, 0.08, 10), m.alu, false, 0, 0.04, 0));
  lever.add(mesh(rbox(0.045, 0.06, 0.07, 0.02), m.soft, false, 0, 0.09, 0));
  root.add(lever);
  const gr = canvasTex(64, 128);
  const grMesh = new Mesh(new PlaneGeometry(0.03, 0.06), new MeshBasicMaterial({ map: gr.t, toneMapped: false }));
  grMesh.rotation.x = -Math.PI / 2;
  grMesh.position.set(0.055, floorY + consH + 0.01, eyeZ + 0.38);
  grMesh.rotation.z = Math.PI;
  root.add(grMesh);
  const startBtn = new Group();
  startBtn.position.set(-0.05, floorY + consH + 0.01, eyeZ + 0.52);
  startBtn.add(mesh(new CylinderGeometry(0.019, 0.019, 0.01, 20), m.piano, false));
  const ring = mesh(new TorusGeometry(0.019, 0.003, 6, 24), m.startRing, false, 0, 0.006, 0);
  ring.rotation.x = Math.PI / 2;
  startBtn.add(ring);
  root.add(startBtn);
  for (const cx of [-0.045, 0.045]) root.add(mesh(new CylinderGeometry(0.035, 0.035, 0.004, 16), m.piano, false, cx, floorY + consH + 0.004, eyeZ + 0.22));
  root.add(mesh(rbox(0.19, 0.06, 0.32, 0.025, 3), m.soft, shadows, 0, floorY + consH + 0.03, eyeZ - 0.02));

  // Pedale
  const pedals = {};
  for (const [k, px, w, h] of [["brake", drvX - 0.02, 0.09, 0.07], ["gas", drvX - 0.13, 0.05, 0.13]]) {
    const p = new Group();
    p.position.set(px, floorY + 0.24, zW - 0.33);
    const pad = mesh(rbox(w, h, 0.012, 0.004), m.alu, false, 0, -0.12, 0);
    p.add(pad, mesh(new BoxGeometry(0.012, 0.12, 0.012), m.dash, false, 0, -0.06, 0));
    root.add(p);
    pedals[k] = p;
  }
  // Beine des Fahrers (nur in der Fahrersicht sichtbar)
  const legs = new Group();
  for (const [lx, fz, footX] of [[drvX + 0.1, zW - 0.4, drvX + 0.06], [drvX - 0.1, zW - 0.36, drvX - 0.16]]) {
    const hip = new Vector3(lx, seatY + 0.17, eyeZ - 0.02);
    const knee = new Vector3(lx - 0.01, seatY + 0.26, eyeZ + 0.42);
    const foot = new Vector3(footX, floorY + 0.12, fz);
    for (const [a, b, r] of [[hip, knee, 0.068], [knee, foot, 0.05]]) {
      const dir = b.clone().sub(a);
      const seg = mesh(new CapsuleGeometry(r, dir.length(), 4, 10), m.sleeve, false);
      seg.position.copy(a).addScaledVector(dir, 0.5);
      seg.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
      legs.add(seg);
    }
    legs.add(mesh(rbox(0.1, 0.08, 0.26, 0.03), m.piano, false, footX, floorY + 0.06, fz + 0.05));
  }
  legs.visible = false;
  root.add(legs);

  // Sitze
  const sw = Math.min(0.52, drvX * 2 - 0.2);
  let driverSeat = null;
  for (const sx of [1, -1]) {
    const s = seat(m, sw, shadows, lux);
    s.position.set(sx * drvX, seatY, eyeZ - 0.12);
    root.add(s);
    if (sx > 0) driverSeat = s;
  }
  if (d.doors === 4) {
    const rz = eyeZ - (lux ? 1.25 : 0.92);
    if (rz - 0.1 > zR) {
      const bench = seat(m, Math.min(1.3, (cab.hw(rz) - 0.12) * 2), shadows, lux);
      bench.position.set(0, seatY - 0.02, rz - 0.15);
      bench.scale.z = 0.95;
      root.add(bench);
    }
  }

  // Innenspiegel, Sonnenblenden
  const zM = cab.zRoofF + 0.05;
  const yM = cab.roof(zM) - 0.1;
  root.add(mesh(new CylinderGeometry(0.008, 0.008, 0.07, 6), m.dash, false, 0, yM + 0.05, zM + 0.01));
  root.add(mesh(rbox(0.25, 0.068, 0.03, 0.012), m.dash, false, 0, yM, zM));
  const mir = new Mesh(new PlaneGeometry(0.235, 0.055), m.mirror);
  mir.position.set(0, yM, zM - 0.016);
  mir.rotation.y = Math.PI;
  root.add(mir);
  for (const sx of [1, -1]) {
    const zv = cab.zRoofF - 0.08;
    const v = mesh(rbox(0.34, 0.014, 0.16, 0.006), m.liner, false, sx * 0.36, cab.roof(zv) - 0.045, zv);
    root.add(v);
  }

  // Scheinwerfer-Lichtkegel auf der Straße und Lichtstrahlen
  const pool = new Mesh(new PlaneGeometry(3.4, 11), new MeshBasicMaterial({ color: "#fff1cf", map: headBeamTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.06, d.L / 2 + 5.2);
  pool.renderOrder = 2;
  pool.visible = false;

  const displays = { cluster: cl, screen: sc, gear: gr, sig: { cluster: "", screen: "", gear: "" }, tCluster: 0, tScreen: 0 };
  // Streulicht im Innenraum: Tageslicht fällt durch die Scheiben und hellt alles auf.
  // Ohne echte Lichtberechnung wäre der Innenraum fast schwarz – deshalb leichtes Eigenleuchten.
  const fillMats = [m.dash, m.dashTop, m.soft, m.seat, m.seatIn, m.liner, m.pillar, m.carpet, m.wood, m.glove, m.sleeve, m.cuff];
  for (const fm of fillMats) {
    fm.emissive.copy(fm.color);
    fm.emissiveIntensity = 0;
  }
  root.userData = { lay, driverSeat, wheel: spin, wheelG, hands, arms, legs, pedals, lever, startRing: m.startRing, hazardMat: m.hazard, ambient: m.ambient, displays, pool, fillMats, fillK: -1 };
  return root;
}

const _v = new Vector3(), _w = new Vector3(), _up = new Vector3(0, 1, 0);
// Jedes Bild: Lenkrad, Hände, Pedale, Leuchten, Anzeigen
// st = Fahrzustand (drive.js), info = { clock, temp, odo, fuel, x, z, ry, colliders, target, radio, blinkPhase, night, input, view }
export function updateCockpit(root, st, info, dt) {
  const u = root.userData;
  if (!u) return;
  const steerRad = st.steer * 15; // Lenkübersetzung 1:15
  u.wheel.rotation.z = steerRad;
  const showHands = info.view === "cockpit" && info.seated;
  for (const h of u.hands) h.visible = showHands;
  for (const a of u.arms) a.g.visible = showHands;
  u.legs.visible = showHands;
  // eigener Sitz: in der Fahrersicht sitzt man darauf (sonst stünde die Lehne im Bild)
  if (u.driverSeat) u.driverSeat.visible = !(info.view === "cockpit" && info.seated);
  if (showHands) {
    root.updateMatrixWorld(true);
    u.hands.forEach((h, i) => {
      const a = u.arms[i];
      h.getWorldPosition(_v);
      root.worldToLocal(_v);
      // Handgelenk ein Stück zum Fahrer hin
      _v.z -= 0.05;
      _v.y -= 0.01;
      _w.copy(_v).sub(a.elbow);
      const len = _w.length();
      a.g.position.copy(a.elbow).addScaledVector(_w, 0.5);
      a.sleeve.scale.y = len;
      a.cuff.position.y = len / 2 - 0.02;
      a.g.quaternion.setFromUnitVectors(_up, _w.normalize());
    });
  }
  // Streulicht: tagsüber in der Fahrersicht deutlich, nachts kaum (dann leuchten nur die Anzeigen)
  const nt = typeof info.night === "number" ? info.night : info.night ? 1 : 0;
  const fill = Math.round((info.view === "cockpit" && info.seated ? 0.34 - 0.3 * nt : 0.1 - 0.09 * nt) * 100) / 100;
  if (u.fillK !== fill) {
    u.fillK = fill;
    for (const fm of u.fillMats) fm.emissiveIntensity = fill;
  }
  const inp = info.input || {};
  u.pedals.gas.rotation.x = -(inp.gas || 0) * 0.35;
  u.pedals.brake.rotation.x = -(inp.brake || 0) * 0.35;
  u.lever.rotation.x = { P: 0.25, R: 0.1, N: 0, D: -0.18 }[st.gear] || 0;
  // Start-Knopf: rot pulsierend, solange der Motor aus ist
  u.startRing.color.set(st.engine ? "#e8f0ff" : "#ff3b30");
  u.startRing.opacity = 1;
  u.hazardMat.emissiveIntensity = st.hazard && info.blinkPhase ? 2.2 : 0;
  u.ambient.opacity = st.engine ? 0.25 + info.night * 0.75 : 0;
  // Anzeigen: Kombiinstrument ~20×/s, Bildschirm ~4×/s, nur bei Änderung neu zeichnen
  const D = u.displays;
  D.tCluster -= dt;
  D.tScreen -= dt;
  const s = {
    engine: st.engine,
    ignition: info.seated,
    kmh: kmh(st),
    rpm: st.rpm,
    power: clamp(((inp.gas || 0) * 100 * (1 - Math.abs(st.speed) / (st.vmax * 1.2))) || 0, 0, 100),
    vmax: st.vmax,
    ev: st.ev,
    gear: gearLabel(st),
    clock: info.clock || "",
    odo: info.odo || 0,
    ind: st.ind,
    hazard: st.hazard,
    blinkPhase: info.blinkPhase,
    lights: st.lights,
    belt: st.belt,
    handbrake: st.handbrake,
    wipers: st.wipers,
    fuel: info.fuel ?? null,
  };
  if (D.tCluster <= 0) {
    D.tCluster = 0.05;
    const sig = [s.engine, s.ignition, s.kmh, Math.round(s.rpm / 60), Math.round(s.power), s.gear, s.clock, s.odo.toFixed(1), s.ind, s.hazard, s.blinkPhase, s.lights, s.belt, s.handbrake, s.wipers, Math.round(s.fuel * 100)].join("|");
    if (sig !== D.sig.cluster) {
      D.sig.cluster = sig;
      drawCluster(D.cluster, s);
      D.cluster.t.needsUpdate = true;
    }
  }
  if (D.tScreen <= 0) {
    D.tScreen = 0.25;
    const sc = { engine: st.engine, ignition: info.seated, x: info.x, z: info.z, ry: info.ry, colliders: info.colliders, target: info.target, clock: info.clock, temp: info.temp ?? 18, radio: info.radio, kmh: s.kmh };
    const sig = [sc.engine, sc.ignition, sc.x.toFixed(1), sc.z.toFixed(1), sc.ry.toFixed(2), sc.target?.name, sc.target?.dist, sc.clock, sc.temp, sc.radio, sc.kmh].join("|");
    if (sig !== D.sig.screen) {
      D.sig.screen = sig;
      drawScreen(D.screen, sc);
      D.screen.t.needsUpdate = true;
    }
    if (D.sig.gear !== st.gear) {
      D.sig.gear = st.gear;
      drawGear(D.gear, st.gear);
      D.gear.t.needsUpdate = true;
    }
  }
}

export function disposeCockpit(root) {
  const D = root?.userData?.displays;
  if (!D) return;
  for (const k of ["cluster", "screen", "gear"]) D[k].t.dispose();
}
