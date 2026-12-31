// =====================================================================
//  3D-Stadt · Haustüren für alte und klassische Häuser
//  Statt einer dunklen, spiegelnden Platte: eine Holz-Kassettentür (zwei Flügel,
//  je drei erhabene Füllungen mit Fase, Holzmaserung, Messinggriffe), darüber
//  ein Oberlicht aus Glas (nachts von innen erleuchtet), ringsum ein Steingewände.
//  Die Füllungen haben eine echte Normalenkarte: Licht und Schatten an den Kanten
//  ändern sich mit dem Sonnenstand.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, BoxGeometry, SphereGeometry, CanvasTexture, SRGBColorSpace, Color } from "three";
import { surface, metal } from "./materials.js";
import { rng, lobbyTexture } from "./textures.js";

const W = 256, H = 274; // Seitenverhältnis der Tür 2,1 × 2,25 m
const TEX = new Map();

// Füllungen je Flügel (in Pixeln, Flügel 128 breit): oben hoch, Mitte klein, unten mittel
const PANELS = [
  [16, 16, 112, 128],
  [16, 142, 112, 178],
  [16, 192, 112, 248],
];

function doorTextures(hex) {
  if (TEX.has(hex)) return TEX.get(hex);
  const R = rng(hex.length * 7 + parseInt(hex.slice(1), 16) % 997);
  const base = new Color(hex);
  // Farbbild
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = hex;
  x.fillRect(0, 0, W, H);
  // Maserung: feine senkrechte Linien, leicht wellig, heller und dunkler
  for (let i = 0; i < 260; i++) {
    const px = R() * W, dark = R() < 0.6;
    x.strokeStyle = dark ? `rgba(0,0,0,${0.05 + R() * 0.1})` : `rgba(255,235,200,${0.03 + R() * 0.06})`;
    x.lineWidth = 0.6 + R() * 1.2;
    x.beginPath();
    const ph = R() * 6, amp = 0.6 + R() * 1.6;
    for (let y = 0; y <= H; y += 6) x.lineTo(px + Math.sin(y * 0.05 + ph) * amp, y);
    x.stroke();
  }
  // Höhenbild für die Normalenkarte
  const hc = document.createElement("canvas");
  hc.width = W;
  hc.height = H;
  const hx = hc.getContext("2d");
  hx.fillStyle = "rgb(150,150,150)";
  hx.fillRect(0, 0, W, H);
  for (const ox of [0, 128])
    for (const [a, b, cx, d] of PANELS) {
      const x0 = ox + a, y0 = b, x1 = ox + cx, y1 = d, bev = 9;
      // Vertiefung am Rand der Füllung, dann ansteigende Fase, oben das flache Feld
      hx.fillStyle = "rgb(95,95,95)";
      hx.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let k = 0; k < bev; k++) {
        const v = 100 + ((k + 1) / bev) * 110;
        hx.fillStyle = `rgb(${v},${v},${v})`;
        hx.fillRect(x0 + 2 + k, y0 + 2 + k, x1 - x0 - 4 - 2 * k, y1 - y0 - 4 - 2 * k);
      }
      // im Farbbild: Fase oben/links heller, unten/rechts dunkler, Fugenschatten
      x.fillStyle = "rgba(0,0,0,0.35)";
      x.fillRect(x0, y0, x1 - x0, 2);
      x.fillRect(x0, y0, 2, y1 - y0);
      x.fillStyle = "rgba(255,240,215,0.1)";
      x.fillRect(x0, y1 - 2, x1 - x0, 2);
      x.fillRect(x1 - 2, y0, 2, y1 - y0);
      x.fillStyle = "rgba(255,240,215,0.12)";
      x.fillRect(x0 + 2, y0 + 2, x1 - x0 - 4, bev);
      x.fillRect(x0 + 2, y0 + 2, bev, y1 - y0 - 4);
      x.fillStyle = "rgba(0,0,0,0.2)";
      x.fillRect(x1 - 2 - bev, y0 + 2, bev, y1 - y0 - 4);
      x.fillStyle = "rgba(0,0,0,0.2)";
      x.fillRect(x0 + 2, y1 - 2 - bev, x1 - x0 - 4, bev);
    }
  // Fuge zwischen den Flügeln
  x.fillStyle = "rgba(0,0,0,0.6)";
  x.fillRect(127, 0, 2, H);
  hx.fillStyle = "rgb(40,40,40)";
  hx.fillRect(127, 0, 2, H);
  // Messing: Griffschilder neben der Fuge, Briefschlitz unten links, Trittblech
  x.fillStyle = "#a88a4c";
  for (const gx of [116, 133]) x.fillRect(gx, 128, 7, 30);
  x.fillRect(48, 214, 34, 6);
  x.fillStyle = "rgba(0,0,0,0.5)";
  x.fillRect(51, 216, 28, 2);
  // unten Spritzwasser und Abrieb
  const g = x.createLinearGradient(0, H - 30, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(30,24,18,0.35)");
  x.fillStyle = g;
  x.fillRect(0, H - 30, W, 30);
  // Normalenkarte aus dem Höhenbild
  const src = hx.getImageData(0, 0, W, H).data;
  const nc = document.createElement("canvas");
  nc.width = W;
  nc.height = H;
  const nx = nc.getContext("2d"), out = nx.createImageData(W, H);
  const hgt = (px, py) => src[(Math.min(H - 1, Math.max(0, py)) * W + Math.min(W - 1, Math.max(0, px))) * 4] / 255;
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const dx = (hgt(px + 1, py) - hgt(px - 1, py)) * 3.2, dy = (hgt(px, py + 1) - hgt(px, py - 1)) * 3.2;
      const l = Math.hypot(dx, dy, 1), i = (py * W + px) * 4;
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  nx.putImageData(out, 0, 0);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const normalMap = new CanvasTexture(nc);
  const t = { map, normalMap, base };
  TEX.set(hex, t);
  return t;
}

// Holzfarben: Eiche dunkel, Tannengrün, Ochsenblut, Taubenblau, Nussbaum
export const DOOR_WOODS = ["#634430", "#2f4a3b", "#5b2b25", "#2c3b4f", "#76502f"];

// Baut Gewände, Türflügel, Kämpfer, Oberlicht und Griffe; z: Außenkante der Wand, f: Blickrichtung (±1).
// Der Sockel steht 0,2 m vor der Wand: Gewände reichen von der Wand bis davor, die Tür sitzt darin zurückgesetzt.
// Gibt { group, fanMat } zurück; fanMat leuchtet nachts (in nightMats eintragen).
export function woodDoor(q, { f, z, wood, stone = "#cfc6b4", cast }) {
  const grp = new Group();
  const t = doorTextures(wood);
  const fine = q.name !== "niedrig";
  const Z = (o) => f * (z + o);
  const stoneMat = surface(stone, { roughness: 0.85 });
  // Steingewände: zwei Pfosten und ein Sturz
  const jambs = [];
  for (const sx of [-1, 1]) {
    const j = new Mesh(new BoxGeometry(0.22, 3.0, 0.34), stoneMat);
    j.position.set(sx * 1.21, 0.3 + 1.5, Z(0.17));
    jambs.push(j);
  }
  const lintel = new Mesh(new BoxGeometry(2.66, 0.24, 0.36), stoneMat);
  lintel.position.set(0, 3.24, Z(0.18));
  // Türblatt mit Kassetten (nur die Vorderseite ist zu sehen; Kanten in Holzfarbe)
  const leafMat = surface("#ffffff", { map: t.map, ...(fine ? { normalMap: t.normalMap } : {}), roughness: 0.55 });
  const edgeMat = surface(t.base.clone().multiplyScalar(0.8), { roughness: 0.6 });
  const leaf = new Mesh(new BoxGeometry(2.14, 2.3, 0.05), [edgeMat, edgeMat, edgeMat, edgeMat, leafMat, edgeMat]);
  leaf.position.set(0, 0.3 + 1.15, Z(0.245));
  if (f < 0) leaf.rotation.y = Math.PI;
  // Kämpfer (Querholz) und Oberlicht mit zwei Sprossen
  const transom = new Mesh(new BoxGeometry(2.2, 0.08, 0.08), edgeMat);
  transom.position.set(0, 0.3 + 2.34, Z(0.25));
  const fanMat = surface("#56646f", { emissive: "#ffffff", emissiveMap: lobbyTexture(), emissiveIntensity: 0, roughness: 0.06, metalness: 0.85, envMapIntensity: 1.4 });
  const fan = new Mesh(new BoxGeometry(2.2, 0.44, 0.03), fanMat);
  fan.position.set(0, 0.3 + 2.6, Z(0.24));
  const bars = [];
  for (const bx of [-0.37, 0.37]) {
    const b = new Mesh(new BoxGeometry(0.05, 0.44, 0.06), edgeMat);
    b.position.set(bx, 0.3 + 2.6, Z(0.25));
    bars.push(b);
  }
  // Messinggriffe als kleine Knäufe
  const brass = metal("#b8964f", { roughness: 0.3, metalness: 0.95 });
  const knobs = [];
  for (const kx of [-0.13, 0.13]) {
    const k = new Mesh(new SphereGeometry(0.035, 10, 8), brass);
    k.position.set(kx, 0.3 + 1.05, Z(0.3));
    knobs.push(k);
  }
  grp.add(...jambs, lintel, leaf, transom, fan, ...bars, ...knobs);
  for (const m of [...jambs, lintel, leaf]) m.castShadow = m.receiveShadow = cast;
  return { group: grp, fanMat };
}
