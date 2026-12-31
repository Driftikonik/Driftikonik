// =====================================================================
//  3D-Stadt · sichtbare Folgen und Atmosphäre
//  Demos mit Schildern, Müll auf den Gehwegen, Polizeistreifen,
//  E-Ladesäulen, Stadtfest-Buden und Lichterketten, Wetter (Regen,
//  Gewitter, Schnee, Nebel) und die Wahlkampf-Bühne mit Publikum.
//  Spieleentwickler: Niyadim
// =====================================================================
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, ConeGeometry, InstancedMesh, Object3D, Color,
  MeshLambertMaterial, MeshBasicMaterial, BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, LineSegments, LineBasicMaterial, DoubleSide,
} from "three";
import { surface, metal, paint, glass } from "./materials.js";
import * as L from "./layout.js";
import { makeHumanoid, animateHumanoid, disposeHumanoid, lookFor } from "./characters.js";
import { REAL, ensureRole, hasRole } from "./realpeople.js";
import { textTexture, rng } from "./textures.js";
import { makeCar, flashLights } from "./vehicles.js";

const lam = (c, x = {}) => surface(c, x);
function dispose(root) {
  // Figuren teilen sich Materialien, Autos teilen sich Geometrien: nur Eigenes freigeben
  const skip = new Set();
  root.traverse((o) => {
    if (o.userData?.own) {
      disposeHumanoid(o);
      o.traverse((c) => skip.add(c));
    }
  });
  root.traverse((o) => {
    if (skip.has(o)) return;
    if (!o.userData?.sharedGeo) o.geometry?.dispose?.();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      m.map?.dispose?.();
      m.dispose?.();
    }
  });
}
// Orte der Demonstrationen (vor dem Eingang, etwas abseits)
const DEMO_AT = { rathaus: { x: 18, z: 3.2, ry: Math.PI }, jobcenter: { x: -18, z: 3.2, ry: Math.PI }, bundestag: { x: 0, z: -45.5, ry: Math.PI }, parkplatz: { x: 58, z: 19, ry: 0 } };
// Streifenroute: Rechteck über die Hauptstraßen (Rechtsverkehr)
const PATROL = [[-34, 2], [34, 2], [34, 38], [-34, 38]];

export class CityFX {
  constructor(scene, q) {
    this.scene = scene;
    this.q = q;
    this.root = new Group();
    scene.add(this.root);
    this.layers = {};
    this.key = {};
    this.demoPeople = [];
    this.patrols = [];
    this.rallyPeople = [];
    this.weather = "klar";
    this.flash = 0;
    this.nextFlash = 4;
    this.R = rng(321);
  }
  layer(name) {
    if (this.layers[name]) {
      dispose(this.layers[name]);
      this.root.remove(this.layers[name]);
    }
    const g = new Group();
    this.layers[name] = g;
    this.root.add(g);
    return g;
  }
  person(i, x, z, ry, group, rank = 0, top = null, role = null) {
    const look = lookFor("fx" + i);
    if (top) look.top = top;
    // echte Figuren: Berufskleidung (z. B. Polizei-Uniform) statt nur Farbe
    if (role) {
      look.role = role;
      look.alter = Math.max(22, Math.min(58, look.alter));
      // Streifenpolizei: die Uniform gibt es nur für Männer
      if (role === "polizei") look.gender = "m";
    }
    const m = makeHumanoid({ id: "fx" + i, look, rank, shadows: false, detail: false });
    m.position.set(x, 0, z);
    m.rotation.y = ry;
    group.add(m);
    return m;
  }

  // ---------------- Wirkungen der Politik ----------------
  setEffects(e) {
    const k = (n, v) => {
      const s = JSON.stringify(v);
      if (this.key[n] === s) return false;
      this.key[n] = s;
      return true;
    };
    if (k("demos", e.demos)) this.buildDemos(e.demos);
    if (k("litter", e.litter)) this.buildLitter(e.litter);
    if (k("police", e.police)) this.buildPolice(e.police);
    if (k("ev", e.evCount)) this.buildEV(e.ev ? e.evCount : 0);
    if (k("fest", e.festival)) this.buildFestival(e.festival);
    if (k("beach", !!e.beach)) this.buildBeach(!!e.beach);
    this.blackout = !!e.blackout;
    if (k("weather", e.weather)) this.setWeather(e.weather);
  }
  buildDemos(list) {
    const g = this.layer("demos");
    this.demoPeople = [];
    let id = 0;
    for (const d of list || []) {
      const at = DEMO_AT[d.at] || DEMO_AT.rathaus;
      const sign = textTexture(d.topic.toUpperCase(), { bg: "#f4f1e8", fg: "#1a1a1a", size: 46, w: 384, h: 128 });
      const n = Math.min(d.size, this.q.name === "niedrig" ? 8 : 16);
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / 6), col = i % 6;
        const x = at.x - 6 + col * 2.2 + (row % 2) * 1.1;
        const z = at.z - row * 1.5;
        const m = this.person(1000 + id++, x, z, at.ry + (this.R() - 0.5) * 0.5, g, this.R() < 0.3 ? 2 : 0);
        if (i % 2 === 0) {
          const stick = new Mesh(new CylinderGeometry(0.03, 0.03, 1.4, 5), lam("#8b6a43"));
          stick.position.set(0.32, 1.7, 0.1);
          // Schild von beiden Seiten lesbar
          const mat = new MeshBasicMaterial({ map: sign });
          const board = new Mesh(new PlaneGeometry(1.1, 0.38), mat);
          board.position.set(0.32, 2.45, 0.11);
          const back = new Mesh(board.geometry, mat);
          back.position.set(0.32, 2.45, 0.09);
          back.rotation.y = Math.PI;
          m.add(stick, board, back);
        }
        this.demoPeople.push({ m, ph: this.R() * 6, color: d.color });
      }
      // Transparent der Demo
      const ban = new Mesh(new PlaneGeometry(5, 0.9), new MeshBasicMaterial({ map: textTexture(d.topic, { bg: d.color, fg: "#ffffff", size: 54 }), side: DoubleSide }));
      ban.position.set(at.x, 2.1, at.z + 1.3);
      ban.rotation.y = at.ry;
      const p1 = new Mesh(new CylinderGeometry(0.04, 0.04, 2.6, 5), lam("#6b5a44"));
      p1.position.set(at.x - 2.5, 1.3, at.z + 1.3);
      const p2 = p1.clone();
      p2.position.x = at.x + 2.5;
      g.add(ban, p1, p2);
      // Bereitschaftspolizei sichert die Demo (je eine Beamtin/ein Beamter links und rechts)
      const back = at.ry === 0 ? -1 : 1;
      for (const [k, dx] of [[0, -8.2], [1, 8.2]]) {
        const m = this.person(1900 + id++, at.x + dx, at.z + back * 0.6, at.ry + Math.PI, g, 3, "#1b2433", "einsatz");
        this.demoPeople.push({ m, ph: k, still: true });
      }
    }
    if (list?.length) this.withRole("einsatz", "demos", () => this.buildDemos(list));
  }
  // Besondere Kleidung (Bereitschaftspolizei, Badekleidung) erst laden, wenn sie gebraucht
  // wird, und die Gruppe danach mit den passenden Figuren neu aufbauen
  withRole(cat, key, rebuild) {
    if (!REAL.ready || hasRole(cat)) return;
    const was = this.key[key];
    ensureRole(cat).then((ok) => {
      if (ok && this.key[key] === was && !this.gone) rebuild();
    });
  }
  // An sonnigen Sommertagen: Badegäste am Ufer des Kesselsees
  buildBeach(on) {
    const g = this.layer("beach");
    this.beachPeople = [];
    if (!on) return;
    const n = this.q.name === "niedrig" ? 3 : 6;
    for (let i = 0; i < n; i++) {
      // Westufer, gegenüber der Parkbank
      const a = Math.PI * (1.08 + i * 0.09);
      const x = L.LAKE.x + Math.sin(a) * (L.LAKE.r + 1.2), z = L.LAKE.z + Math.cos(a) * (L.LAKE.r + 1.2);
      const m = this.person(5000 + i, x, z, a + Math.PI + (this.R() - 0.5) * 0.8, g, 0, null, "strand");
      if (i % 3 === 1) m.userData.talk = true;
      this.beachPeople.push(m);
    }
    this.withRole("strand", "beach", () => this.buildBeach(on));
  }
  buildLitter(level) {
    const g = this.layer("litter");
    const n = Math.round(level * (this.q.name === "niedrig" ? 70 : 160));
    if (!n) return;
    const R = rng(77);
    const items = new InstancedMesh(new BoxGeometry(0.22, 0.06, 0.16), lam("#ffffff"), n);
    const cans = new InstancedMesh(new CylinderGeometry(0.05, 0.05, 0.16, 6), lam("#c7ccd2"), Math.ceil(n / 3));
    const o = new Object3D();
    const c = new Color();
    const off = L.ROAD_W / 2 + 0.9;
    const colors = ["#e9e6dc", "#d8c39a", "#8fb3d9", "#e0685c", "#f2f2f2"];
    let ci = 0;
    for (let i = 0; i < n; i++) {
      const alongX = R() < 0.6;
      let x, z;
      if (alongX) {
        z = L.ROADS_Z[Math.floor(R() * L.ROADS_Z.length)] + (R() < 0.5 ? -1 : 1) * (off + R() * 1.3);
        x = (R() * 2 - 1) * (L.HALF - 4);
      } else {
        const r = L.ROADS_X[Math.floor(R() * L.ROADS_X.length)];
        x = r.x + (R() < 0.5 ? -1 : 1) * (off + R() * 1.3);
        z = r.from + R() * (r.to - r.from);
      }
      o.position.set(x, 0.07, z);
      o.rotation.set(0, R() * 6.3, 0);
      o.updateMatrix();
      items.setMatrixAt(i, o.matrix);
      items.setColorAt(i, c.set(colors[i % colors.length]));
      if (i % 3 === 0 && ci < cans.count) {
        o.position.set(x + 0.4, 0.05, z + 0.2);
        o.rotation.set(Math.PI / 2, 0, R() * 6);
        o.updateMatrix();
        cans.setMatrixAt(ci++, o.matrix);
      }
    }
    // überquellende Mülleimer-Säcke
    const bags = new InstancedMesh(new SphereGeometry(0.3, 7, 5), lam("#1f2226"), Math.ceil(n / 12));
    bags.castShadow = true;
    for (let i = 0; i < bags.count; i++) {
      o.position.set((R() * 2 - 1) * 70, 0.22, L.ROADS_Z[i % 3] + (i % 2 ? 1 : -1) * (off + 0.2));
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 0.8, 1);
      o.updateMatrix();
      bags.setMatrixAt(i, o.matrix);
    }
    o.scale.set(1, 1, 1);
    g.add(items, cans, bags);
  }
  buildPolice(n) {
    const g = this.layer("police");
    this.patrols = [];
    for (let i = 0; i < Math.min(n, 3); i++) {
      const car = makeCar({ style: "police", color: "#f1f3f5", shadows: this.q.shadows, blue: true });
      g.add(car);
      this.patrols.push({ car, s: i * 70, speed: 7.5 });
    }
    // Beamte zu Fuß an Rathaus und Park
    for (let i = 0; i < Math.min(n * 2, 6); i++) {
      const spots = [[24, 4], [-12, 4], [4, 44.5], [-4, 44.5], [30, -40], [-30, -40]];
      const [x, z] = spots[i];
      const m = this.person(2000 + i, x, z, Math.PI * (i % 2), g, 3, "#1f3a64", "polizei");
      // gebaute Figur: Mütze dazu (echte Polizei-Figuren tragen ihre Uniform schon)
      if (!m.userData.real) {
        const cap = new Mesh(new CylinderGeometry(0.17, 0.19, 0.1, 10), lam("#1b2c4c"));
        cap.position.y = 1.86;
        m.add(cap);
      }
      this.demoPeople.push({ m, ph: i, still: true });
    }
  }
  buildEV(n) {
    const g = this.layer("ev");
    const spots = [[50.5, 20.6], [53, 20.6], [55.5, 20.6], [8.5, 4.4], [27.5, 4.4], [-29, 34.6], [-9, -6.2]];
    for (let i = 0; i < Math.min(n, spots.length); i++) {
      const [x, z] = spots[i];
      const post = new Mesh(new BoxGeometry(0.45, 1.5, 0.3), lam("#e8eef2"));
      post.position.set(x, 0.75, z);
      post.castShadow = this.q.shadows;
      const screen = new Mesh(new PlaneGeometry(0.3, 0.22), new MeshBasicMaterial({ color: "#47e08a" }));
      screen.position.set(x, 1.15, z + 0.16);
      const top = new Mesh(new BoxGeometry(0.5, 0.12, 0.36), lam("#3fbcac"));
      top.position.set(x, 1.56, z);
      const cable = new Mesh(new CylinderGeometry(0.025, 0.025, 0.9, 5), lam("#222222"));
      cable.position.set(x + 0.24, 0.8, z + 0.1);
      cable.rotation.z = 0.5;
      g.add(post, screen, top, cable);
    }
    if (n > 0) {
      const sign = new Mesh(new PlaneGeometry(2.4, 0.6), new MeshBasicMaterial({ map: textTexture("⚡ E-LADEPARK", { bg: "#3fbcac", fg: "#ffffff", size: 54 }), side: DoubleSide }));
      sign.position.set(53, 2.4, 20.4);
      const pole = new Mesh(new CylinderGeometry(0.05, 0.05, 2.2, 6), lam("#7b7f86"));
      pole.position.set(53, 1.1, 20.4);
      g.add(sign, pole);
    }
  }
  buildFestival(on) {
    const g = this.layer("fest");
    this.bulbs = null;
    this.festPeople = [];
    if (!on) return;
    const M = L.byId.marktplatz;
    const R = rng(55);
    const stripes = ["#e0685c", "#6f95e8", "#56b97a", "#e6c14f"];
    for (let i = 0; i < 6; i++) {
      const x = M.x - 10 + (i % 3) * 10, z = M.z - 6 + Math.floor(i / 3) * 12;
      const stall = new Mesh(new BoxGeometry(3, 1.1, 1.8), lam("#9b7650"));
      stall.position.set(x, 0.55, z);
      stall.castShadow = this.q.shadows;
      const roof = new Mesh(new ConeGeometry(2.3, 1.2, 4), lam(stripes[i % 4]));
      roof.position.set(x, 2.6, z);
      roof.rotation.y = Math.PI / 4;
      for (const dx of [-1.4, 1.4]) {
        const post = new Mesh(new CylinderGeometry(0.05, 0.05, 2, 5), lam("#6b5a44"));
        post.position.set(x + dx, 1.5, z + 0.8);
        g.add(post);
      }
      g.add(stall, roof);
    }
    // Lichterketten über dem Platz
    const pts = [];
    for (let line = 0; line < 4; line++) {
      const z = M.z - 8 + line * 5.3;
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        pts.push(M.x - 12 + t * 24, 4.2 - Math.sin(t * Math.PI) * 0.9, z);
      }
    }
    const geom = new BufferGeometry();
    geom.setAttribute("position", new Float32BufferAttribute(pts, 3));
    this.bulbs = new Points(geom, new PointsMaterial({ color: "#ffd98a", size: 0.28, sizeAttenuation: true }));
    g.add(this.bulbs);
    // Besucher: eine Gruppe tanzt in der Mitte, andere stehen an den Buden und unterhalten sich
    const n = this.q.name === "niedrig" ? 8 : 16;
    for (let i = 0; i < n; i++) {
      let x, z, ry, kind;
      if (i < n / 2) {
        // in der Platzmitte zwischen den Budenreihen (während einer Wahlkampfrede pausiert die Musik)
        const a = (i / (n / 2)) * Math.PI * 2, cx = M.x, cz = M.z;
        x = cx + Math.sin(a) * 2.2;
        z = cz + Math.cos(a) * 2.2;
        ry = Math.atan2(cx - x, cz - z);
        kind = "dance";
      } else {
        const st = (i - n / 2) % 6;
        x = M.x - 10 + (st % 3) * 10 + (this.R() - 0.5) * 2;
        z = M.z - 6 + Math.floor(st / 3) * 12 + (st < 3 ? 1.6 : -1.6);
        ry = st < 3 ? Math.PI : 0;
        kind = i % 2 ? "talk" : "idle";
      }
      const m = this.person(4000 + i, x, z, ry, g, 0);
      if (kind === "dance") {
        m.userData.dance = true;
        m.userData.dancer = true;
      }
      if (kind === "talk") m.userData.talk = true;
      this.festPeople.push(m);
    }
    for (const [x, z] of [[M.x - 12, M.z - 8], [M.x + 12, M.z - 8], [M.x - 12, M.z + 8], [M.x + 12, M.z + 8]]) {
      const pole = new Mesh(new CylinderGeometry(0.07, 0.07, 4.4, 6), lam("#6b5a44"));
      pole.position.set(x, 2.2, z);
      g.add(pole);
    }
    const sign = new Mesh(new PlaneGeometry(6, 1.2), new MeshBasicMaterial({ map: textTexture("STADTFEST KESSELBACH", { bg: "#b5392f", fg: "#fff3c4", size: 56 }), side: DoubleSide }));
    sign.position.set(M.x, 5, M.z - 9.2);
    g.add(sign);
  }

  // ---------------- Wetter ----------------
  setWeather(type) {
    this.weather = type;
    const g = this.layer("weather");
    this.rain = this.snow = null;
    const n = this.q.name === "hoch" ? 2600 : this.q.name === "mittel" ? 1500 : 700;
    if (type === "regen" || type === "gewitter") {
      const pos = new Float32Array(n * 6);
      for (let i = 0; i < n; i++) {
        const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60;
        pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6);
      }
      const geom = new BufferGeometry();
      geom.setAttribute("position", new Float32BufferAttribute(pos, 3));
      this.rain = new LineSegments(geom, new LineBasicMaterial({ color: "#aac4dc", transparent: true, opacity: 0.55 }));
      this.rain.frustumCulled = false;
      g.add(this.rain);
    }
    if (type === "schnee") {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 60, Math.random() * 30, (Math.random() - 0.5) * 60], i * 3);
      const geom = new BufferGeometry();
      geom.setAttribute("position", new Float32BufferAttribute(pos, 3));
      this.snow = new Points(geom, new PointsMaterial({ color: "#ffffff", size: 0.16, transparent: true, opacity: 0.9 }));
      this.snow.frustumCulled = false;
      g.add(this.snow);
    }
  }
  // Licht- und Nebelfaktoren für CityWorld.applyLight
  lightMod() {
    const w = this.weather;
    return {
      // direkte Sonne: Bei Regen, Gewitter, Nebel und Schnee ist die Wolkendecke geschlossen – kaum
      // direktes Licht und keine harten Schatten (bis 2.7 waren es 0,55 bei Regen: Sonnenschatten im Regen).
      // Das fehlende Licht kommt als weiches Himmelslicht von überall (CityWorld.applyLight).
      sun: w === "gewitter" ? 0.08 : w === "regen" ? 0.13 : w === "nebel" ? 0.2 : w === "wolken" ? 0.8 : w === "schnee" ? 0.3 : 1,
      // Bewölkung für den Himmel (0 klar … 0,65 Gewitter)
      cloud: w === "gewitter" ? 0.65 : w === "regen" ? 0.45 : w === "nebel" ? 0.4 : w === "wolken" ? 0.2 : w === "schnee" ? 0.4 : 0,
      fogNear: w === "nebel" ? 8 : w === "regen" || w === "gewitter" ? 35 : w === "schnee" ? 30 : 70,
      // klare Sicht: weiter als früher (hinter der Stadt liegen Vorstadt, Felder und Hügel)
      fogFar: w === "nebel" ? 70 : w === "regen" || w === "gewitter" ? 150 : w === "schnee" ? 140 : w === "wolken" ? 280 : 330,
      flash: this.flash,
      snow: w === "schnee",
    };
  }

  // ---------------- Wahlkampf-Bühne ----------------
  setRally(r) {
    const s = JSON.stringify(r || null);
    if (this.key.rally === s) return;
    this.key.rally = s;
    const g = this.layer("rally");
    this.rallyPeople = [];
    if (!r?.podium) return;
    const P = L.RALLY;
    const stage = new Mesh(new BoxGeometry(5, 0.7, 3), lam("#3a3f47"));
    stage.position.set(P.x, 0.35, P.z);
    stage.castShadow = this.q.shadows;
    const pult = new Mesh(new BoxGeometry(0.9, 1.15, 0.5), lam(r.color || "#e7c463"));
    pult.position.set(P.x, 1.27, P.z - 0.7);
    const ban = new Mesh(new PlaneGeometry(5.4, 1.4), new MeshBasicMaterial({ map: textTexture(r.slogan || "Kesselbach kann mehr!", { bg: r.color || "#e7c463", fg: "#ffffff", size: 54 }), side: DoubleSide }));
    ban.position.set(P.x, 3.6, P.z + 1.4);
    ban.rotation.y = Math.PI;
    for (const dx of [-2.7, 2.7]) {
      const post = new Mesh(new CylinderGeometry(0.06, 0.06, 4.3, 6), lam("#6b5a44"));
      post.position.set(P.x + dx, 2.15, P.z + 1.4);
      const spk = new Mesh(new BoxGeometry(0.7, 1.2, 0.6), lam("#18191c"));
      spk.position.set(P.x + dx * 1.15, 1.3, P.z - 0.6);
      g.add(post, spk);
    }
    g.add(stage, pult, ban);
    const n = Math.min(r.crowd || 8, this.q.name === "niedrig" ? 14 : 28);
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / 7), col = i % 7;
      const x = P.x - 7 + col * 2.3 + (row % 2) * 1.1 + (this.R() - 0.5) * 0.6;
      const z = P.crowdZ + 2 - row * 1.7;
      const m = this.person(3000 + i, x, z, Math.atan2(P.x - x, P.z - z), g, this.R() < 0.2 ? 3 : 0);
      // hört der Rede zu (echte Figuren: Zuhör-Bewegung, nicken)
      m.userData.listen = true;
      this.rallyPeople.push({ m, ph: this.R() * 6, base: m.rotation.y });
    }
  }
  react(kind) {
    this.reaction = { kind, t: 3.2 };
  }

  // ---------------- Animation pro Bild ----------------
  update(dt, t, camera, night) {
    // Rede auf der Bühne: die Tanzgruppe macht Platz für die Zuhörer
    const speech = this.rallyPeople.length > 0;
    for (const m of this.festPeople || []) {
      if (m.userData.dancer) m.visible = !speech;
      if (m.visible) animateHumanoid(m, 0, dt);
    }
    // nachts liegt niemand am See
    if (this.layers.beach) this.layers.beach.visible = !night;
    if (!night) for (const m of this.beachPeople || []) animateHumanoid(m, 0, dt);
    for (const d of this.demoPeople) {
      animateHumanoid(d.m, 0, dt);
      if (!d.still && Math.sin(t * 1.4 + d.ph) > 0.6) d.m.userData.wave = 0.4;
      if (!d.still) d.m.position.y = Math.max(0, Math.sin(t * 5 + d.ph)) * 0.05;
    }
    for (const p of this.patrols) {
      p.s += p.speed * dt;
      const per = PATROL.reduce((s, a, i) => s + Math.hypot(PATROL[(i + 1) % 4][0] - a[0], PATROL[(i + 1) % 4][1] - a[1]), 0);
      let s = p.s % per;
      for (let i = 0; i < 4; i++) {
        const a = PATROL[i], b = PATROL[(i + 1) % 4];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (s <= len) {
          const k = s / len;
          p.car.position.set(a[0] + (b[0] - a[0]) * k, 0.02, a[1] + (b[1] - a[1]) * k);
          p.car.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
          break;
        }
        s -= len;
      }
      flashLights(p.car, t, night);
    }
    const R = this.reaction;
    if (R) R.t -= dt;
    for (const c of this.rallyPeople) {
      const m = c.m;
      animateHumanoid(m, 0, dt);
      if (R && R.t > 0) {
        // echte Figuren spielen Jubel/Buh als Bewegung ab (react), gebaute heben die Arme
        m.userData.react = R.kind === "jubel" ? "jubel" : R.kind === "buh" ? "buh" : "murmeln";
        if (R.kind === "jubel") {
          m.userData.wave = 0.3;
          m.userData.armL.rotation.z = -2.4;
          m.position.y = m.userData.real ? 0 : Math.max(0, Math.sin(t * 9 + c.ph)) * 0.25;
          m.rotation.y = c.base;
        } else if (R.kind === "buh") {
          m.position.y = 0;
          m.rotation.y = c.base + Math.sin(t * 7 + c.ph) * (m.userData.real ? 0.15 : 0.5);
          m.userData.armL.rotation.z = 0;
          m.userData.armR.rotation.x = -1.2;
        } else {
          m.rotation.y = c.base + Math.sin(t * 2 + c.ph) * 0.15;
        }
      } else {
        m.userData.react = null;
        m.position.y = 0;
        m.userData.armL.rotation.z = 0;
        m.rotation.y = c.base;
      }
    }
    if (this.bulbs) this.bulbs.material.color.setRGB(1, 0.75 + Math.sin(t * 3) * 0.15, 0.45);
    // Wetter folgt der Kamera
    const cx = camera.position.x, cz = camera.position.z;
    if (this.rain) {
      this.rain.position.set(cx, 0, cz);
      const a = this.rain.geometry.attributes.position;
      const arr = a.array;
      const v = 24 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= v;
        arr[i + 4] -= v;
        if (arr[i + 4] < 0) {
          const y = 26 + Math.random() * 6;
          arr[i + 1] = y;
          arr[i + 4] = y - 0.7;
        }
      }
      a.needsUpdate = true;
    }
    if (this.snow) {
      this.snow.position.set(cx, 0, cz);
      const a = this.snow.geometry.attributes.position;
      const arr = a.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 1.6 * dt;
        arr[i] += Math.sin(t + i) * 0.4 * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 28 + Math.random() * 3;
      }
      a.needsUpdate = true;
    }
    // Blitze beim Gewitter
    this.flash = Math.max(0, this.flash - dt * 3);
    if (this.weather === "gewitter") {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 1;
        this.nextFlash = 5 + Math.random() * 9;
        this.onThunder?.();
      }
    }
  }
  dispose() {
    this.gone = true;
    dispose(this.root);
    this.scene.remove(this.root);
  }
}
