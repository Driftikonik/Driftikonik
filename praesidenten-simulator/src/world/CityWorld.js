// =====================================================================
//  3D-Stadt Kesselbach · Three.js-Szene
//  Eigene Figur, KI-Mitspieler auf dem Straßennetz, Kollision, Kamera.
//  Für Multiplayer vorbereitet: upsertRemote / remoteState / removeRemote.
//  Spieleentwickler: Niyatim
// =====================================================================
import {
  Scene, PerspectiveCamera, WebGLRenderer, Color, Fog, HemisphereLight, DirectionalLight, Mesh, Group, BoxGeometry,
  CylinderGeometry, SphereGeometry, CapsuleGeometry, PlaneGeometry, CircleGeometry, RingGeometry, IcosahedronGeometry,
  MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, Sprite, SpriteMaterial, InstancedMesh, Object3D, SRGBColorSpace,
  RepeatWrapping, DoubleSide,
} from "three";
import * as L from "./layout.js";

const SKIN = ["#f1d1b5", "#e0b48f", "#c68e62", "#8d5a3b", "#f6dcc6"];
const WALK = 4.5;
const RUN = 7.8;
const R_CHAR = 0.45;

const lambert = (color, extra = {}) => new MeshLambertMaterial({ color, ...extra });
const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};

function roundRect(x, X, Y, w, h, r) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
}
function textTexture(text, { w = 512, h = 128, bg = "#141c2b", fg = "#ffffff", size = 58, radius = 18, stroke = null } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.clearRect(0, 0, w, h);
  if (bg) {
    x.fillStyle = bg;
    roundRect(x, 2, 2, w - 4, h - 4, radius);
    x.fill();
    if (stroke) {
      x.strokeStyle = stroke;
      x.lineWidth = 4;
      x.stroke();
    }
  }
  x.fillStyle = fg;
  x.font = `700 ${size}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(text, w / 2, h / 2 + 3, w - 28);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
function windowTexture(wm, hm, floors) {
  const px = 18;
  const c = document.createElement("canvas");
  c.width = Math.max(32, Math.round(wm * px));
  c.height = Math.max(32, Math.round(hm * px));
  const x = c.getContext("2d");
  x.fillStyle = "#ffffff";
  x.fillRect(0, 0, c.width, c.height);
  const fh = c.height / floors;
  const cols = Math.max(1, Math.floor(wm / 2.6));
  const cw = c.width / cols;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const lit = (i * 7 + f * 3) % 5 === 0;
      x.fillStyle = lit ? "#c9d8e6" : "#3b4656";
      x.fillRect(i * cw + cw * 0.22, f * fh + fh * 0.28, cw * 0.56, fh * 0.46);
    }
  }
  x.fillStyle = "rgba(0,0,0,0.12)";
  x.fillRect(0, c.height - fh * 0.12, c.width, fh * 0.12);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export class CityWorld {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: dpr < 1.6, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(dpr, 1.75));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.scene = new Scene();
    this.scene.background = new Color("#a9cbe8");
    this.scene.fog = new Fog("#a9cbe8", 70, 175);
    this.camera = new PerspectiveCamera(58, 1, 0.1, 400);
    this.colliders = [];
    this.markers = [];
    this.npcs = new Map();
    this.remotes = new Map();
    this.time = 0;
    this.yaw = opts.start?.yaw ?? 0;
    this.pitch = 0.42;
    this.dist = 9;

    this.buildLights();
    this.buildGround();
    this.buildRoads();
    for (const b of L.BUILDINGS) if (b.id !== "home" && !b.spot) this.buildBuilding(b);
    this.homeHousing = null;
    this.setHome(opts.housing || "wg");
    this.buildLake();
    this.buildTrees();
    this.buildMarkers();

    const start = opts.start && Number.isFinite(opts.start.x) ? opts.start : { ...L.door(L.byId.home), ry: Math.PI };
    this.player = this.makeCharacter(opts.color || "#e2bd5a", "Du", "player");
    this.player.position.set(start.x, 0, start.z + (opts.start ? 0 : 1.5));
    this.player.rotation.y = start.ry ?? Math.PI;
    this.scene.add(this.player);
    this.moving = false;
    this.camera.position.set(this.player.position.x, 6, this.player.position.z + 10);
    this.resize();
  }

  // ---------------- Aufbau ----------------
  buildLights() {
    this.scene.add(new HemisphereLight("#e4f0ff", "#56663f", 2.2));
    const sun = new DirectionalLight("#fff1d6", 2.4);
    sun.position.set(40, 90, 30);
    this.scene.add(sun);
  }
  buildGround() {
    const ground = new Mesh(new PlaneGeometry(L.HALF * 2 + 60, L.HALF * 2 + 60), lambert("#5f7f4c"));
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
    // gepflasterte Plätze vor Regierungsgebäuden und dem Rathaus
    for (const [x, z, w, d] of [[0, -44, 34, 8], [58, -46, 24, 6], [-58, -46, 18, 6], [18, 3.5, 20, 3]]) {
      const p = new Mesh(new PlaneGeometry(w, d), lambert("#a5a196"));
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.015, z);
      this.scene.add(p);
    }
  }
  buildRoads() {
    const road = lambert("#3a3e45");
    const walk = lambert("#8d8f90");
    for (const z of L.ROADS_Z) {
      const s = new Mesh(new PlaneGeometry(L.HALF * 2, L.ROAD_W + 3), walk);
      s.rotation.x = -Math.PI / 2;
      s.position.set(0, 0.01, z);
      const m = new Mesh(new PlaneGeometry(L.HALF * 2, L.ROAD_W), road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.03, z);
      this.scene.add(s, m);
    }
    for (const r of L.ROADS_X) {
      const len = r.to - r.from;
      const s = new Mesh(new PlaneGeometry(L.ROAD_W + 3, len), walk);
      s.rotation.x = -Math.PI / 2;
      s.position.set(r.x, 0.012, (r.from + r.to) / 2);
      const m = new Mesh(new PlaneGeometry(L.ROAD_W, len), road);
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.x, 0.035, (r.from + r.to) / 2);
      this.scene.add(s, m);
    }
    // Mittelstreifen (gestrichelt)
    const dashes = [];
    const nearCross = (x, z) => L.ROADS_X.some((r) => Math.abs(x - r.x) < 6 && z >= r.from - 2 && z <= r.to + 2) && L.ROADS_Z.some((rz) => Math.abs(z - rz) < 6);
    for (const z of L.ROADS_Z) for (let x = -L.HALF + 3; x < L.HALF; x += 6) if (!nearCross(x, z)) dashes.push([x, z, 0]);
    for (const r of L.ROADS_X) for (let z = r.from + 3; z < r.to; z += 6) if (!nearCross(r.x, z)) dashes.push([r.x, z, Math.PI / 2]);
    const dm = new InstancedMesh(new PlaneGeometry(2.2, 0.22), new MeshBasicMaterial({ color: "#e8e3cf" }), dashes.length);
    const o = new Object3D();
    dashes.forEach(([x, z, rot], i) => {
      o.position.set(x, 0.045, z);
      o.rotation.set(-Math.PI / 2, 0, rot);
      o.updateMatrix();
      dm.setMatrixAt(i, o.matrix);
    });
    this.scene.add(dm);
  }
  buildBuilding(b, style) {
    const w = style?.w ?? b.w, h = style?.h ?? b.h, d = b.d;
    const color = style?.color ?? b.color, roofC = style?.roof ?? b.roof;
    const grp = new Group();
    grp.position.set(b.x, 0, b.z);
    const floors = Math.max(1, Math.round(h / 3.2));
    const front = windowTexture(w, h, floors);
    const side = windowTexture(d, h, floors);
    const mf = lambert(color, { map: front });
    const ms = lambert(color, { map: side });
    const mt = lambert(roofC);
    // Reihenfolge: +x, -x, +y, -y, +z, -z
    const body = new Mesh(new BoxGeometry(w, h, d), [ms, ms, mt, mt, mf, mf]);
    body.position.y = h / 2;
    grp.add(body);
    const roof = new Mesh(new BoxGeometry(w + 0.6, 0.5, d + 0.6), mt);
    roof.position.y = h + 0.25;
    grp.add(roof);
    const f = b.face;
    const doorM = new Mesh(new BoxGeometry(2.4, 3, 0.3), lambert("#2b2620"));
    doorM.position.set(0, 1.5, f * (d / 2 + 0.05));
    grp.add(doorM);
    const sign = new Mesh(new PlaneGeometry(Math.min(w - 1.5, 9), 1.5), new MeshBasicMaterial({ map: textTexture(style?.sign ?? b.sign), transparent: true }));
    sign.position.set(0, Math.min(h - 1.2, 4.6), f * (d / 2 + 0.06));
    sign.rotation.y = f > 0 ? 0 : Math.PI;
    grp.add(sign);
    if (b.id === "rathaus") {
      const tower = new Mesh(new BoxGeometry(4, 9, 4), lambert(color));
      tower.position.set(0, h + 4.5, 0);
      const cap = new Mesh(new CylinderGeometry(0, 3.2, 3.5, 4), mt);
      cap.position.set(0, h + 10.7, 0);
      cap.rotation.y = Math.PI / 4;
      const clock = new Mesh(new CircleGeometry(1.2, 24), lambert("#f6f1e2"));
      clock.position.set(0, h + 6.5, f * 2.02);
      clock.rotation.y = f > 0 ? 0 : Math.PI;
      grp.add(tower, cap, clock);
    }
    if (b.id === "bundestag") {
      const dome = new Mesh(new SphereGeometry(7, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), lambert("#b9d6e6", { transparent: true, opacity: 0.85 }));
      dome.position.y = h + 0.5;
      grp.add(dome);
    }
    if (b.id === "praesidialamt" || b.id === "bundestag") {
      const n = b.id === "bundestag" ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const col = new Mesh(new CylinderGeometry(0.35, 0.4, Math.min(h - 1, 8), 10), lambert("#f7f4ec"));
        col.position.set(-w / 2 + 2 + (i * (w - 4)) / (n - 1), Math.min(h - 1, 8) / 2, f * (d / 2 + 1.4));
        grp.add(col);
      }
      const pole = new Mesh(new CylinderGeometry(0.08, 0.08, 9, 8), lambert("#d9d9d9"));
      pole.position.set(w / 2 - 1, h + 4.5, 0);
      const flag = new Mesh(new PlaneGeometry(2.6, 1.6), lambert("#e7c463", { side: DoubleSide }));
      flag.position.set(w / 2 + 0.3, h + 8, 0);
      grp.add(pole, flag);
      this.flags = [...(this.flags || []), flag];
    }
    if (style?.pool) {
      const pool = new Mesh(new PlaneGeometry(6, 3), lambert("#5fb3d9"));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(-w / 2 - 4, 0.05, 0);
      grp.add(pool);
    }
    this.scene.add(grp);
    const col = { id: b.id, minX: b.x - w / 2, maxX: b.x + w / 2, minZ: b.z - d / 2, maxZ: b.z + d / 2 };
    this.colliders.push(col);
    return { grp, col };
  }
  setHome(housing) {
    if (housing === this.homeHousing) return;
    const b = L.byId.home;
    if (this.home) {
      this.scene.remove(this.home.grp);
      this.disposeTree(this.home.grp);
      this.colliders = this.colliders.filter((c) => c !== this.home.col);
    }
    const style = { ...(L.HOME_STYLE[housing] || L.HOME_STYLE.wg), pool: housing === "villa" };
    this.home = this.buildBuilding(b, style);
    this.homeHousing = housing;
  }
  buildLake() {
    const shore = new Mesh(new CircleGeometry(L.LAKE.r + 1.4, 48), lambert("#cdb98f"));
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(L.LAKE.x, 0.02, L.LAKE.z);
    this.water = new Mesh(new CircleGeometry(L.LAKE.r, 48), lambert("#3f80b0"));
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(L.LAKE.x, 0.04, L.LAKE.z);
    this.scene.add(shore, this.water);
  }
  buildTrees() {
    const R = rng(4711);
    const pts = [];
    const blocked = (x, z) =>
      this.colliders.some((c) => x > c.minX - 3 && x < c.maxX + 3 && z > c.minZ - 3 && z < c.maxZ + 3) ||
      L.ROADS_Z.some((rz) => Math.abs(z - rz) < L.ROAD_W / 2 + 2.5) ||
      L.ROADS_X.some((r) => Math.abs(x - r.x) < L.ROAD_W / 2 + 2.5 && z > r.from - 3 && z < r.to + 3) ||
      Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 3 ||
      (z < -40 && Math.abs(x) < 18 && z > -49);
    for (let i = 0; i < 900 && pts.length < 150; i++) {
      const park = i % 3 !== 0;
      const x = (R() * 2 - 1) * (L.HALF - 3);
      const z = park ? 46 + R() * 32 : (R() * 2 - 1) * (L.HALF - 3);
      if (!blocked(x, z) && !pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4)) pts.push([x, z, 0.8 + R() * 0.6]);
    }
    const trunks = new InstancedMesh(new CylinderGeometry(0.16, 0.24, 1.6, 6), lambert("#6b4a2e"), pts.length);
    const crowns = new InstancedMesh(new IcosahedronGeometry(1.5, 0), lambert("#3f7a3a", { flatShading: true }), pts.length);
    const o = new Object3D();
    pts.forEach(([x, z, s], i) => {
      o.position.set(x, 0.8 * s, z);
      o.scale.set(s, s, s);
      o.rotation.set(0, 0, 0);
      o.updateMatrix();
      trunks.setMatrixAt(i, o.matrix);
      o.position.set(x, 2.4 * s, z);
      o.rotation.set(0, i, 0);
      o.updateMatrix();
      crowns.setMatrixAt(i, o.matrix);
    });
    this.treePts = pts;
    this.scene.add(trunks, crowns);
  }
  buildMarkers() {
    for (const b of L.BUILDINGS) {
      const dp = L.door(b);
      const ring = new Mesh(new RingGeometry(0.9, 1.25, 32), new MeshBasicMaterial({ color: "#e7c463", transparent: true, opacity: 0.7, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(dp.x, 0.06, dp.z);
      this.scene.add(ring);
      this.markers.push(ring);
    }
  }
  makeCharacter(color, name, id, opts = {}) {
    const g = new Group();
    const skin = SKIN[hash(id) % SKIN.length];
    const body = new Mesh(new CapsuleGeometry(0.34, 0.78, 4, 10), lambert(color));
    body.position.y = 0.78;
    const legs = new Mesh(new BoxGeometry(0.5, 0.36, 0.3), lambert("#2c3340"));
    legs.position.y = 0.2;
    const head = new Mesh(new SphereGeometry(0.27, 14, 10), lambert(skin));
    head.position.y = 1.58;
    const hair = new Mesh(new SphereGeometry(0.285, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), lambert(["#2a1f18", "#5b3a22", "#a07a45", "#1b1b1b", "#8a8a8a"][hash(id + "h") % 5]));
    hair.position.y = 1.6;
    const nose = new Mesh(new BoxGeometry(0.08, 0.08, 0.1), lambert(skin));
    nose.position.set(0, 1.56, 0.27);
    const shadow = new Mesh(new CircleGeometry(0.5, 18), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.25, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    const tag = new Sprite(new SpriteMaterial({ map: textTexture(name, { w: 320, h: 72, size: 40, bg: id === "player" ? "rgba(231,196,99,0.92)" : "rgba(12,16,26,0.78)", fg: id === "player" ? "#171204" : "#ffffff", radius: 30 }), depthTest: false, transparent: true }));
    if (id === "player") tag.scale.set(1.3, 0.3, 1);
    else tag.scale.set(1.9, 0.43, 1);
    tag.position.y = 2.2;
    tag.renderOrder = 10;
    g.add(legs, body, head, hair, nose, shadow, tag);
    g.userData = { body, head, hair, tag, phase: R_CHAR + (hash(id) % 10), anim: "idle", ...opts };
    return g;
  }

  // ---------------- Mitspieler (KI) ----------------
  syncBots(bots, day) {
    const seen = new Set();
    for (const b of bots) {
      seen.add(b.id);
      let n = this.npcs.get(b.id);
      if (!n) {
        const mesh = this.makeCharacter(b.color, `${b.vorname} ${b.nachname}`, b.id);
        const places = L.BOT_PLACES[b.rank] || L.BOT_PLACES[0];
        const start = L.door(L.byId[places[hash(b.id) % places.length]]);
        mesh.position.set(start.x + ((hash(b.id) % 5) - 2), 0, start.z);
        this.scene.add(mesh);
        n = { id: b.id, mesh, path: [], wait: 1 + (hash(b.id) % 5), speed: 1.5 + (hash(b.id) % 7) / 10, rank: b.rank };
        this.npcs.set(b.id, n);
      }
      n.rank = b.rank;
      n.sick = b.blockedUntil > day;
    }
    for (const [id, n] of this.npcs) if (!seen.has(id)) {
      this.scene.remove(n.mesh);
      this.npcs.delete(id);
    }
  }
  planPath(n) {
    const places = L.BOT_PLACES[n.rank] || L.BOT_PLACES[0];
    const goal = L.byId[places[Math.floor(Math.random() * places.length)]];
    const from = { x: n.mesh.position.x, z: n.mesh.position.z };
    const to = L.door(goal);
    const zA = L.nearestRoadZ(from.z), zB = L.nearestRoadZ(to.z);
    const lane = (Math.random() - 0.5) * 3;
    const pts = [{ x: from.x, z: zA + lane }];
    if (zA !== zB) {
      const vx = L.ROADS_X.reduce((best, r) => (Math.abs(from.x - r.x) + Math.abs(to.x - r.x) < Math.abs(from.x - best) + Math.abs(to.x - best) ? r.x : best), L.ROADS_X[0].x);
      pts.push({ x: vx + lane, z: zA + lane }, { x: vx + lane, z: zB + lane });
    }
    pts.push({ x: to.x + (Math.random() - 0.5) * 4, z: zB + lane }, { x: to.x + (Math.random() - 0.5) * 4, z: to.z - (to.z - zB) * 0.1 });
    n.path = pts;
  }
  updateNpcs(dt) {
    for (const n of this.npcs.values()) {
      const m = n.mesh;
      let moving = false;
      if (n.sick) n.wait = Math.max(n.wait, 2);
      if (n.wait > 0) n.wait -= dt;
      else if (!n.path.length) {
        this.planPath(n);
      } else {
        const t = n.path[0];
        const dx = t.x - m.position.x, dz = t.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.35) {
          n.path.shift();
          if (!n.path.length) n.wait = 3 + Math.random() * 7;
        } else {
          const step = Math.min(dist, n.speed * dt);
          m.position.x += (dx / dist) * step;
          m.position.z += (dz / dist) * step;
          m.rotation.y = angleLerp(m.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
          moving = true;
        }
      }
      this.animate(m, moving, dt);
    }
  }

  // ---------------- Online-Spieler (für den Multiplayer vorbereitet) ----------------
  upsertRemote(id, name, color) {
    if (this.remotes.has(id)) return;
    const mesh = this.makeCharacter(color || "#79a3f3", name || "Gast", id);
    this.scene.add(mesh);
    this.remotes.set(id, { mesh, buf: [] });
  }
  remoteState(id, x, z, ry, anim) {
    const r = this.remotes.get(id);
    if (!r) return;
    r.buf.push({ t: performance.now(), x, z, ry, anim });
    if (r.buf.length > 20) r.buf.shift();
  }
  removeRemote(id) {
    const r = this.remotes.get(id);
    if (!r) return;
    this.scene.remove(r.mesh);
    this.disposeTree(r.mesh);
    this.remotes.delete(id);
  }
  updateRemotes(dt) {
    const rt = performance.now() - 100;
    for (const r of this.remotes.values()) {
      const b = r.buf;
      const i = b.findIndex((s) => s.t > rt);
      if (i > 0) {
        const a = b[i - 1], c = b[i], k = (rt - a.t) / Math.max(1, c.t - a.t);
        r.mesh.position.set(a.x + (c.x - a.x) * k, 0, a.z + (c.z - a.z) * k);
        r.mesh.rotation.y = angleLerp(a.ry, c.ry, k);
      } else if (b.length) {
        const s = b[b.length - 1];
        r.mesh.position.set(s.x, 0, s.z);
      }
      this.animate(r.mesh, b.length && b[b.length - 1].anim === "walk", dt);
    }
  }

  // ---------------- Spieler & Kamera ----------------
  setPlayerColor(color) {
    this.player.userData.body.material.color.set(color);
  }
  collide(x, z) {
    for (const c of this.colliders) {
      if (x > c.minX - R_CHAR && x < c.maxX + R_CHAR && z > c.minZ - R_CHAR && z < c.maxZ + R_CHAR) return true;
    }
    return Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 0.2;
  }
  update(dt, input) {
    this.time += dt;
    this.yaw -= input.yawDelta;
    this.pitch = Math.max(0.12, Math.min(1.15, this.pitch + input.pitchDelta));
    this.dist = Math.max(4, Math.min(18, this.dist + input.zoomDelta));
    input.yawDelta = input.pitchDelta = input.zoomDelta = 0;

    const ix = input.kx || input.jx || 0;
    const iy = input.ky || input.jy || 0;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = -fz, rz = fx;
    let mx = rx * ix + fx * iy, mz = rz * ix + fz * iy;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const p = this.player.position;
    this.moving = len > 0.08;
    this.running = input.run || input.jrun;
    if (this.moving) {
      const sp = (this.running ? RUN : WALK) * dt;
      const nx = Math.max(-L.HALF + 1, Math.min(L.HALF - 1, p.x + mx * sp));
      const nz = Math.max(-L.HALF + 1, Math.min(L.HALF - 1, p.z + mz * sp));
      if (!this.collide(nx, p.z)) p.x = nx;
      if (!this.collide(p.x, nz)) p.z = nz;
      this.player.rotation.y = angleLerp(this.player.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 12));
    }
    this.animate(this.player, this.moving, dt, this.running ? 1.6 : 1);
    this.updateNpcs(dt);
    this.updateRemotes(dt);

    const pulse = 0.45 + Math.sin(this.time * 3) * 0.25;
    for (const m of this.markers) m.material.opacity = pulse;
    for (const f of this.flags || []) f.rotation.y = Math.sin(this.time * 2) * 0.25;

    const tx = p.x, ty = 1.3, tz = p.z;
    const cx = tx + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist;
    const cy = ty + Math.sin(this.pitch) * this.dist;
    const cz = tz + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist;
    const k = 1 - Math.exp(-dt * 10);
    this.camera.position.x += (cx - this.camera.position.x) * k;
    this.camera.position.y += (cy - this.camera.position.y) * k;
    this.camera.position.z += (cz - this.camera.position.z) * k;
    this.camera.lookAt(tx, ty, tz);
  }
  animate(m, moving, dt, speed = 1) {
    const u = m.userData;
    if (moving) {
      u.phase += dt * 11 * speed;
      u.body.position.y = 0.78 + Math.abs(Math.sin(u.phase)) * 0.07;
      u.body.rotation.z = Math.sin(u.phase) * 0.06;
    } else {
      u.body.position.y += (0.78 - u.body.position.y) * Math.min(1, dt * 8);
      u.body.rotation.z *= 0.8;
    }
    u.head.position.y = u.body.position.y + 0.8;
    u.hair.position.y = u.head.position.y + 0.02;
  }
  render() {
    this.renderer.render(this.scene, this.camera);
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  nearby() {
    const p = this.player.position;
    let near = null, nd = 4.5;
    for (const b of L.BUILDINGS) {
      const dp = L.door(b);
      const d = Math.hypot(dp.x - p.x, dp.z - p.z);
      if (d < nd) {
        nd = d;
        near = b.id;
      }
    }
    let npc = null, bd = 2.8;
    for (const [id, n] of this.npcs) {
      const d = Math.hypot(n.mesh.position.x - p.x, n.mesh.position.z - p.z);
      if (d < bd) {
        bd = d;
        npc = id;
      }
    }
    return { near, npc, zone: L.zoneName(p.x, p.z) };
  }
  pose() {
    const p = this.player.position;
    return { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, ry: this.player.rotation.y, yaw: this.yaw };
  }
  disposeTree(root) {
    root.traverse((o) => {
      o.geometry?.dispose();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        m.map?.dispose();
        m.dispose();
      }
    });
  }
  dispose() {
    this.disposeTree(this.scene);
    this.renderer.dispose();
  }
}
