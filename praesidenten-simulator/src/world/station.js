// =====================================================================
//  3D-Stadt · Tankstelle „Kessel-Tank“ (2.3)
//  Betonfläche, großes Tankdach mit Leuchtband und Downlights, vier
//  Zapfsäulen auf zwei Inseln, zwei Schnellladesäulen unter einem
//  Solardach, Preis-Pylon, Shop mit Glasfront und eine Waschstraße mit
//  drehenden Bürsten. Name und Logo sind frei erfunden.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, Mesh, BoxGeometry, CylinderGeometry, PlaneGeometry, TorusGeometry, CanvasTexture, SRGBColorSpace, MeshBasicMaterial, DoubleSide, Color } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface, metal, glass } from "./materials.js";
import { STATION, PRICE, CAMERAS, SPEED_LIMIT } from "../carlife.js";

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
  // Downlights unter dem Dach (leuchten nachts hell)
  const dl = surface("#fffdf4", { emissive: "#fff6dc", emissiveIntensity: 0.2, roughness: 0.2 });
  city.nightMats.push(dl);
  const dls = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++) {
      const g = new CylinderGeometry(0.34, 0.34, 0.05, 16);
      dls.push(g.translate(C.x0 + 1.8 + i * ((cw - 3.6) / 3), C.y - 0.01, C.z0 + 2 + j * ((cd - 4) / 2)));
    }
  add(new Mesh(mergeGeometries(dls), dl), false, false);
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
    // Dachstützen auf der Insel
    for (const px of isl.posts) {
      box(0.42, C.y, 0.42, steel, px, C.y / 2 + 0.18, isl.z);
      box(0.5, 0.9, 0.5, pumpRed, px, 0.63, isl.z); // Anfahrschutz-Manschette
    }
    col("tank-insel", isl.x0, isl.x1, isl.z - 0.65, isl.z + 0.65, 1.8);
  });
  S.pumps.forEach((pu, i) => {
    const g = new Group();
    g.position.set(pu.x, 0.18, pu.z);
    // Säulenkörper, Sockel, Kopf mit Display auf beiden Seiten
    const base = new Mesh(new BoxGeometry(1.1, 0.25, 0.62), surface("#3a3f45", { roughness: 0.7 }));
    base.position.y = 0.125;
    g.add(base);
    const body = new Mesh(new BoxGeometry(1.0, 1.6, 0.5), pumpBody);
    body.position.y = 1.05;
    g.add(body);
    const head = new Mesh(new BoxGeometry(1.04, 0.36, 0.54), pumpRed);
    head.position.y = 2.03;
    g.add(head);
    const scr = pumpScreen(i + 1, false);
    const sm = new MeshBasicMaterial({ map: scr, toneMapped: false });
    for (const s of [-1, 1]) {
      const screen = new Mesh(new PlaneGeometry(0.5, 0.36), sm);
      screen.position.set(0, 1.5, s * 0.255);
      if (s < 0) screen.rotation.y = Math.PI;
      g.add(screen);
      // drei Zapfpistolen je Seite (blau = Super, schwarz = Diesel, grün = E5)
      ["b", "d", "s"].forEach((k, j) => {
        const holster = new Mesh(new BoxGeometry(0.12, 0.22, 0.1), nozzle[k]);
        holster.position.set(-0.32 + j * 0.32, 1.05, s * 0.3);
        g.add(holster);
        // Schlauch in einem Bogen vom Kopf zur Pistole
        const hose = new Mesh(new TorusGeometry(0.28, 0.018, 5, 12, Math.PI), hoseMat);
        hose.position.set(-0.32 + j * 0.32, 1.42, s * 0.32);
        hose.rotation.set(0, Math.PI / 2, Math.PI / 2);
        g.add(hose);
      });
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
  const W = S.hall;
  const ww = W.x1 - W.x0, wd = W.z1 - W.z0, wx = (W.x0 + W.x1) / 2, wz = (W.z0 + W.z1) / 2;
  const hallWall = surface("#dfe3e6", { roughness: 0.6 });
  const blueBand = surface("#1f6fd1", { emissive: "#1f6fd1", emissiveIntensity: 0.15, roughness: 0.5 });
  city.nightMats.push(blueBand);
  for (const z of [W.z0 + 0.15, W.z1 - 0.15]) {
    box(ww, W.h, 0.3, hallWall, wx, W.h / 2, z);
    box(ww, 0.4, 0.34, blueBand, wx, W.h - 0.35, z);
  }
  box(ww + 0.4, 0.3, wd + 0.4, surface("#40464d", { roughness: 0.6 }), wx, W.h + 0.15, wz);
  // Rückwand (Portalanlage: einfahren, waschen, rückwärts wieder raus)
  box(0.3, W.h, wd, hallWall, W.x1 - 0.15, W.h / 2, wz);
  col("waschhalle-n", W.x0, W.x1, W.z0, W.z0 + 0.3, W.h);
  col("waschhalle-s", W.x0, W.x1, W.z1 - 0.3, W.z1, W.h);
  col("waschhalle-o", W.x1 - 0.3, W.x1, W.z0, W.z1, W.h);
  // Schild über der Einfahrt
  const washTex = logoTexture(1024, 160, { sub: "WASCHANLAGE" });
  const ws = surface("#ffffff", { map: washTex, emissive: "#ffffff", emissiveMap: washTex, emissiveIntensity: 0.15, roughness: 0.4 });
  city.nightMats.push(ws);
  const wsign = new Mesh(new PlaneGeometry(wd - 0.8, (wd - 0.8) * 0.16), ws);
  wsign.position.set(W.x0 - 0.05, W.h - 0.6, wz);
  wsign.rotation.y = -Math.PI / 2;
  grp.add(wsign);
  // Portal mit drei Bürsten (zwei senkrecht, eine waagerecht) – fährt beim Waschen über das Auto
  const gantry = new Group();
  gantry.position.set(S.wash.x, 0, S.wash.z);
  const frame = metal("#9aa3ad", { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const leg = new Mesh(new BoxGeometry(0.25, 3.4, 0.25), frame);
    leg.position.set(0, 1.7, s * (wd / 2 - 0.6));
    gantry.add(leg);
  }
  const top = new Mesh(new BoxGeometry(0.4, 0.3, wd - 1.0), frame);
  top.position.y = 3.45;
  gantry.add(top);
  const brushMat = surface("#2f6fe0", { roughness: 0.95 });
  const brushes = [];
  for (const s of [-1, 1]) {
    const b = new Mesh(new CylinderGeometry(0.5, 0.5, 2.3, 14, 1), brushMat);
    b.position.set(0.55, 1.35, s * 2.2);
    gantry.add(b);
    brushes.push(b);
  }
  const hb = new Mesh(new CylinderGeometry(0.42, 0.42, wd - 1.8, 14, 1), brushMat);
  hb.rotation.x = Math.PI / 2;
  hb.position.set(-0.6, 2.35, 0);
  gantry.add(hb);
  brushes.push(hb);
  gantry.traverse((o) => o.isMesh && (o.castShadow = shadows));
  grp.add(gantry);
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
