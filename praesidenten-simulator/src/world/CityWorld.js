// =====================================================================
//  3D-Stadt Kesselbach · Szene
//  Stadt, Himmel mit Tageszeit, Sonne mit Schatten, Verkehr, Passanten,
//  KI-Mitspieler, begehbare Innenräume und Kamera mit Kollision.
//  Für Multiplayer vorbereitet: upsertRemote / remoteState / removeRemote.
//  Spieleentwickler: Niyatim
// =====================================================================
import { Scene, PerspectiveCamera, WebGLRenderer, Color, Fog, HemisphereLight, DirectionalLight, PCFSoftShadowMap, PCFShadowMap, SRGBColorSpace, Vector3, Group, Mesh, CylinderGeometry, ConeGeometry, MeshBasicMaterial, AdditiveBlending, DoubleSide } from "three";
import * as L from "./layout.js";
import { City } from "./city.js";
import { Sky } from "./sky.js";
import { Traffic } from "./traffic.js";
import { makeHumanoid, animateHumanoid, disposeHumanoid, lookFor } from "./characters.js";
import { buildInterior, HAS_INTERIOR } from "./interiors.js";
import { hash, rng } from "./textures.js";

export const QUALITY = {
  hoch: { pr: 2, shadows: true, shadowSize: 2048, cars: 14, trees: 160, crowd: 14, aa: true, tex: 512 },
  mittel: { pr: 1.5, shadows: true, shadowSize: 1024, cars: 10, trees: 120, crowd: 8, aa: true, tex: 256 },
  niedrig: { pr: 1, shadows: false, shadowSize: 0, cars: 6, trees: 80, crowd: 4, aa: false, tex: 192 },
};
export const QUALITY_LABEL = { auto: "Automatisch", hoch: "Hoch", mittel: "Mittel", niedrig: "Niedrig (Akku sparen)" };
export function resolveQuality(name, touch) {
  const n = QUALITY[name] ? name : touch ? "mittel" : "hoch";
  return { name: n, ...QUALITY[n] };
}
// Einmal prüfen und den Test-Kontext sofort wieder freigeben.
// (Jeder nicht freigegebene Kontext zählt beim Browser mit; ab ca. 16 wird der
// älteste verworfen – das wäre die 3D-Stadt und das Bild würde weiß.)
let glChecked = null;
export function webglAvailable() {
  if (glChecked !== null) return glChecked;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    glChecked = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    glChecked = false;
  }
  return glChecked;
}

const WALK = 4.3;
const RUN = 7.6;
const R_CHAR = 0.42;
const WALK_OFF = L.ROAD_W / 2 + 0.3; // Laufweg der Passanten: Gehweg direkt an der Bordsteinkante
const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const cWarm = new Color("#ffb27a"), cDay = new Color("#fff3dc"), cMoon = new Color("#9fb4ff");

// Rekursiv aufräumen, aber geteilte Figuren-Geometrien nicht anfassen
function disposeTree(root) {
  const walk = (o) => {
    if (o.userData?.body && o.userData?.legL) {
      disposeHumanoid(o);
      return;
    }
    o.geometry?.dispose();
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
}

export class CityWorld {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.q = opts.quality || resolveQuality("auto", false);
    this.showcase = !!opts.showcase;
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: "high-performance", alpha: false });
    this.renderer.setPixelRatio(Math.min(dpr, this.q.pr));
    this.renderer.outputColorSpace = SRGBColorSpace;
    if (this.q.shadows) {
      this.renderer.shadowMap.enabled = true;
      // weiche Schattenkanten: gefiltert mit Radius (Hoch weicher als Mittel)
      this.renderer.shadowMap.type = PCFShadowMap;
    }
    this.scene = new Scene();
    this.scene.fog = new Fog("#cfe4f5", 70, 230);
    this.camera = new PerspectiveCamera(58, 1, 0.1, 800);

    // Licht: Himmel/Boden + Sonne (wirft Schatten)
    this.hemi = new HemisphereLight("#e2efff", "#56663f", 2);
    this.sun = new DirectionalLight("#fff1d6", 2.3);
    if (this.q.shadows) {
      const s = this.sun.shadow;
      s.mapSize.set(this.q.shadowSize, this.q.shadowSize);
      const ext = this.showcase ? 95 : 44;
      Object.assign(s.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 320 });
      s.camera.updateProjectionMatrix();
      s.bias = -0.0006;
      s.normalBias = 0.035;
      s.radius = this.q.name === "hoch" ? 3.5 : 2.2;
      s.blurSamples = this.q.name === "hoch" ? 12 : 8;
      this.sun.castShadow = true;
      this.shadowExt = ext;
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sky = new Sky(this.scene);
    this.city = new City(this.scene, { quality: this.q, housing: opts.housing || "wg" });
    this.traffic = new Traffic(this.scene, this.showcase ? this.q.cars + 4 : this.q.cars, this.q.shadows, this.city.parkedCars || []);

    this.npcs = new Map();
    this.remotes = new Map();
    this.crowd = [];
    this.mode = "city";
    this.room = null;
    this.roomId = null;
    this.time = 0;
    this.hours = opts.clock ?? 8;
    this.clockRate = this.showcase ? 1 / 5 : 1 / 30; // Spielstunden pro Sekunde
    this.yaw = opts.start?.yaw ?? 0;
    this.pitch = 0.42;
    this.dist = 9;
    this.camDist = 9;
    this.R = rng(hash("crowd"));

    for (let i = 0; i < (this.showcase ? this.q.crowd * 2 : this.q.crowd); i++) this.addCitizen(i);

    if (!this.showcase) {
      this.playerOpts = { name: opts.name || "Du", look: opts.look || lookFor(opts.name || "spieler"), rank: opts.rank || 0, accent: opts.accent || "#e7c463" };
      this.player = this.makePlayer();
      const st = opts.start && Number.isFinite(opts.start.x) ? opts.start : null;
      const home = L.door(L.byId.home);
      this.player.position.set(st ? st.x : home.x, 0, st ? st.z : home.z + 1.6);
      // Neues Spiel: auf dem Gehweg vor dem Zuhause, Blick die Straße entlang Richtung Innenstadt
      this.player.rotation.y = st?.ry ?? Math.PI / 2;
      if (!st) this.yaw = -Math.PI / 2 + 0.35;
      this.scene.add(this.player);
      if (this.collideCity(this.player.position.x, this.player.position.z)) this.player.position.set(home.x, 0, home.z + 1.6);
      this.camera.position.set(this.player.position.x, 6, this.player.position.z + 10);
    } else {
      this.orbit = 0.6;
      this.camera.position.set(60, 40, 60);
    }
    this.camTarget = new Vector3();
    this.buildWaypoint();
    this.applyLight();
    this.resize();
  }

  get colliders() {
    return this.city.colliders;
  }

  // ---------------- Figuren ----------------
  makePlayer() {
    const o = this.playerOpts;
    const m = makeHumanoid({ id: "player", name: o.name, look: o.look, rank: o.rank, accent: o.accent, tag: "player", shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    // Das eigene Namensschild braucht man in der Verfolgerkamera nicht (verdeckt sonst das Bild)
    if (m.userData.tag) m.userData.tag.visible = false;
    return m;
  }
  setPlayer({ rank, look, accent, name } = {}) {
    if (!this.player) return;
    const o = this.playerOpts;
    const next = { name: name ?? o.name, look: look || o.look, rank: rank ?? o.rank, accent: accent || o.accent };
    if (JSON.stringify(next) === JSON.stringify(o)) return;
    this.playerOpts = next;
    const old = this.player;
    const m = this.makePlayer();
    m.position.copy(old.position);
    m.rotation.y = old.rotation.y;
    const parent = old.parent;
    parent?.remove(old);
    disposeHumanoid(old);
    parent?.add(m);
    this.player = m;
  }
  addCitizen(i) {
    const id = "buerger" + i;
    const mesh = makeHumanoid({ id, look: lookFor(id), rank: [0, 1, 1, 2, 2, 3, 4][i % 7], shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    const b = L.BUILDINGS[(i * 5) % L.BUILDINGS.length];
    const d = L.door(b);
    mesh.position.set(d.x + ((i % 5) - 2), 0, d.z);
    this.scene.add(mesh);
    this.crowd.push({ id, mesh, path: [], wait: (i % 4) * 0.8, speed: 1.3 + (hash(id) % 8) / 10, places: null });
  }

  // ---------------- KI-Mitspieler ----------------
  syncBots(bots, day) {
    const seen = new Set();
    for (const b of bots) {
      seen.add(b.id);
      let n = this.npcs.get(b.id);
      if (n && n.rank !== b.rank) {
        // Beförderung: neue Kleidung
        const m = makeHumanoid({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: b.rank, accent: b.color, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
        m.position.copy(n.mesh.position);
        m.rotation.y = n.mesh.rotation.y;
        this.scene.remove(n.mesh);
        disposeHumanoid(n.mesh);
        this.scene.add(m);
        n.mesh = m;
        n.rank = b.rank;
        n.path = [];
      }
      if (!n) {
        const mesh = makeHumanoid({ id: b.id, name: `${b.vorname} ${b.nachname}`, rank: b.rank, accent: b.color, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
        const places = L.BOT_PLACES[b.rank] || L.BOT_PLACES[0];
        const start = L.door(L.byId[places[hash(b.id) % places.length]]);
        mesh.position.set(start.x + ((hash(b.id) % 5) - 2), 0, start.z);
        this.scene.add(mesh);
        n = { id: b.id, mesh, path: [], wait: 1 + (hash(b.id) % 5), speed: 1.5 + (hash(b.id) % 7) / 10, rank: b.rank };
        this.npcs.set(b.id, n);
      }
      n.places = L.BOT_PLACES[b.rank] || L.BOT_PLACES[0];
      n.sick = b.blockedUntil > day;
    }
    for (const [id, n] of this.npcs)
      if (!seen.has(id)) {
        this.scene.remove(n.mesh);
        disposeHumanoid(n.mesh);
        this.npcs.delete(id);
      }
  }
  // Weg über die Gehwege: Bordstein entlang, an der Querstraße abbiegen, zur Tür
  planPath(n) {
    const R = this.R;
    const places = n.places || L.BUILDINGS.map((b) => b.id);
    const goal = L.byId[places[Math.floor(R() * places.length)]];
    const from = { x: n.mesh.position.x, z: n.mesh.position.z };
    const to = L.door(goal);
    const zA = L.nearestRoadZ(from.z), zB = L.nearestRoadZ(to.z);
    const sA = from.z >= zA ? WALK_OFF : -WALK_OFF;
    const sB = to.z >= zB ? WALK_OFF : -WALK_OFF;
    const pts = [{ x: from.x, z: zA + sA }];
    if (zA !== zB) {
      const vx = L.ROADS_X.reduce((best, r) => (Math.abs(from.x - r.x) + Math.abs(to.x - r.x) < Math.abs(from.x - best) + Math.abs(to.x - best) ? r.x : best), L.ROADS_X[0].x);
      const vs = (from.x + to.x) / 2 >= vx ? WALK_OFF : -WALK_OFF;
      pts.push({ x: vx + vs, z: zA + sA }, { x: vx + vs, z: zB + sB });
    } else if (sA !== sB) pts.push({ x: to.x, z: zA + sA });
    const jitter = (R() - 0.5) * 3;
    pts.push({ x: to.x + jitter, z: zB + sB }, { x: to.x + jitter, z: to.z });
    n.path = pts;
  }
  stepWalker(n, dt) {
    const m = n.mesh;
    let moving = false;
    if (n.sick) {
      m.visible = false;
      return;
    }
    if (n.wait > 0) {
      n.wait -= dt;
      if (n.wait <= 0) m.visible = true;
    } else if (!n.path.length) this.planPath(n);
    else {
      const t = n.path[0];
      const dx = t.x - m.position.x, dz = t.z - m.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.3) {
        n.path.shift();
        if (!n.path.length) {
          n.wait = 3 + this.R() * 8;
          // manchmal gehen sie hinein und kommen später wieder heraus
          if (this.R() < 0.45) m.visible = false;
        }
      } else {
        // nicht in Autos laufen: kurz warten, wenn eins kommt
        const nx = m.position.x + (dx / dist) * 0.9, nz = m.position.z + (dz / dist) * 0.9;
        if (!this.traffic.blocks(nx, nz, 0.6)) {
          const step = Math.min(dist, n.speed * dt);
          m.position.x += (dx / dist) * step;
          m.position.z += (dz / dist) * step;
          m.rotation.y = angleLerp(m.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
          moving = true;
        }
      }
    }
    animateHumanoid(m, moving ? 1 : 0, dt);
  }

  // ---------------- Online-Spieler (für den Multiplayer vorbereitet) ----------------
  upsertRemote(id, name, look, rank = 0) {
    if (this.remotes.has(id)) return;
    const mesh = makeHumanoid({ id, name: name || "Gast", look: typeof look === "object" ? look : lookFor(id), rank, accent: "#79a3f3", shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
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
    r.mesh.parent?.remove(r.mesh);
    disposeHumanoid(r.mesh);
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
      const an = b.length ? b[b.length - 1].anim : "idle";
      animateHumanoid(r.mesh, an === "run" ? 2 : an === "walk" ? 1 : 0, dt);
    }
  }

  // ---------------- Wegmarkierung (Missionsziel) ----------------
  buildWaypoint() {
    this.wpBeamMat = new MeshBasicMaterial({ color: "#ffd36b", transparent: true, opacity: 0.2, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false });
    this.wpArrowGeo = new ConeGeometry(0.55, 1.2, 4);
    this.wpArrowMat = new MeshBasicMaterial({ color: "#ffd36b", fog: false });
    const beam = new Mesh(new CylinderGeometry(1.15, 1.15, 80, 24, 1, true), this.wpBeamMat);
    beam.position.y = 40;
    beam.renderOrder = 5;
    this.wpArrow = new Mesh(this.wpArrowGeo, this.wpArrowMat);
    this.wpArrow.rotation.x = Math.PI;
    this.wpGroup = new Group();
    this.wpGroup.add(beam, this.wpArrow);
    this.wpGroup.visible = false;
    this.scene.add(this.wpGroup);
    this.wp = null;
  }
  setWaypoint(wp) {
    this.wp = wp && wp.target && L.byId[wp.target] ? { target: wp.target, point: wp.point || null } : null;
    this.placeWaypoint();
  }
  placeWaypoint() {
    if (!this.wpGroup) return;
    if (!this.wp) {
      this.wpGroup.visible = false;
      if (this.iArrow) this.iArrow.visible = false;
      return;
    }
    const d = L.door(L.byId[this.wp.target]);
    this.wpGroup.position.set(d.x, 0, d.z);
    this.wpGroup.visible = this.mode === "city";
    if (this.room && this.iArrow) {
      const pt = this.wp.target === this.roomId && this.wp.point ? this.room.points.find((x) => x.id === this.wp.point) : null;
      this.iArrow.visible = !!pt;
      if (pt) this.iArrow.position.set(pt.x, 2.2, pt.z);
    }
  }
  // Entfernung und Richtung zum Ziel (rel = Drehung des Bildschirmpfeils im Uhrzeigersinn)
  waypointInfo() {
    if (!this.wp || !this.player) return null;
    const p = this.player.position;
    if (this.mode === "interior") {
      if (this.roomId !== this.wp.target) return { leave: true };
      const pt = this.wp.point && this.room.points.find((x) => x.id === this.wp.point);
      if (!pt) return { here: true, dist: 0 };
      const dir = Math.atan2(pt.x - p.x, pt.z - p.z);
      return { here: true, dist: Math.hypot(pt.x - p.x, pt.z - p.z), rel: this.yaw + Math.PI - dir };
    }
    const d = L.door(L.byId[this.wp.target]);
    const dir = Math.atan2(d.x - p.x, d.z - p.z);
    return { dist: Math.hypot(d.x - p.x, d.z - p.z), rel: this.yaw + Math.PI - dir };
  }
  animateWaypoint() {
    const t = this.time;
    if (this.wpGroup?.visible) {
      this.wpArrow.position.y = 5.2 + Math.sin(t * 3) * 0.45;
      this.wpArrow.rotation.y = t * 1.6;
      this.wpBeamMat.opacity = 0.16 + Math.sin(t * 2.2) * 0.05;
    }
    if (this.iArrow?.visible) {
      this.iArrow.position.y = 2.3 + Math.sin(t * 3) * 0.2;
      this.iArrow.rotation.y = t * 1.6;
    }
  }

  // ---------------- Innenräume ----------------
  canEnter(id) {
    return HAS_INTERIOR.has(id);
  }
  enter(id, ctx) {
    if (!this.player || !HAS_INTERIOR.has(id) || this.mode === "interior") return false;
    const room = buildInterior(id, { ...ctx, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    const sc = new Scene();
    sc.background = new Color("#0d1118");
    const hemi = new HemisphereLight("#fff6e6", "#5d5248", 2.3);
    const key = new DirectionalLight("#fff0d8", 1.35);
    key.position.set(room.w * 0.25, 14, room.d * 0.35);
    if (this.q.shadows) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      const e = Math.max(room.w, room.d) / 2 + 2;
      Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 40 });
      key.shadow.camera.updateProjectionMatrix();
      key.shadow.bias = -0.0008;
      key.shadow.normalBias = 0.02;
    }
    sc.add(hemi, key, key.target, room.group);
    this.cityPose = { x: this.player.position.x, z: this.player.position.z, ry: this.player.rotation.y, yaw: this.yaw };
    this.iscene = sc;
    this.room = room;
    this.roomId = id;
    this.mode = "interior";
    sc.add(this.player);
    this.iArrow = new Mesh(this.wpArrowGeo, this.wpArrowMat);
    this.iArrow.rotation.x = Math.PI;
    this.iArrow.scale.setScalar(0.7);
    sc.add(this.iArrow);
    this.placeWaypoint();
    this.player.position.set(room.spawn.x, 0, room.spawn.z);
    this.player.rotation.y = room.spawn.ry;
    this.player.userData.sit = false;
    this.yaw = 0;
    this.pitch = 0.78;
    this.dist = Math.min(8.5, Math.max(6, room.d * 0.45));
    this.snapCamera();
    return true;
  }
  exit() {
    if (this.mode !== "interior") return;
    const b = L.byId[this.roomId];
    const dp = L.door(b);
    this.scene.add(this.player);
    // Aus der Tür treten: Blick zur Straße, Kamera auf der Straßenseite
    this.player.position.set(dp.x, 0, dp.z + (b.face || 1) * 1.4);
    this.player.rotation.y = (b.face || 1) > 0 ? 0 : Math.PI;
    this.yaw = (b.face || 1) > 0 ? 0 : Math.PI;
    this.pitch = 0.5;
    this.dist = 9;
    disposeTree(this.room.group);
    this.iscene = null;
    this.iArrow = null;
    this.room = null;
    this.roomId = null;
    this.mode = "city";
    this.placeWaypoint();
    this.snapCamera();
  }
  // Nachts abgedunkelte Räume wirken unnatürlich: drinnen bleibt es hell

  // ---------------- Kollision ----------------
  collideCity(x, z, cars = true) {
    if (Math.abs(x) > L.HALF - 1 || Math.abs(z) > L.HALF - 1) return true;
    for (const c of this.city.colliders) if (x > c.minX - R_CHAR && x < c.maxX + R_CHAR && z > c.minZ - R_CHAR && z < c.maxZ + R_CHAR) return true;
    if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 0.2) return true;
    for (const t of this.city.treePts || []) if (Math.abs(t[0] - x) < 0.8 && Math.abs(t[1] - z) < 0.8 && Math.hypot(t[0] - x, t[1] - z) < 0.35 * t[2] + R_CHAR) return true;
    return cars && this.traffic.blocks(x, z, R_CHAR);
  }
  collideRoom(x, z) {
    const r = this.room;
    if (Math.abs(x) > r.w / 2 - R_CHAR || Math.abs(z) > r.d / 2 - R_CHAR) return true;
    for (const c of r.colliders) if (x > c.minX - R_CHAR && x < c.maxX + R_CHAR && z > c.minZ - R_CHAR && z < c.maxZ + R_CHAR) return true;
    return false;
  }
  camBlocked(x, y, z) {
    if (y < 0.3) return true;
    for (const c of this.city.colliders) if (y < (c.h || 10) + 0.4 && x > c.minX - 0.35 && x < c.maxX + 0.35 && z > c.minZ - 0.35 && z < c.maxZ + 0.35) return true;
    return false;
  }

  // ---------------- Hauptschleife ----------------
  update(dt, input) {
    this.time += dt;
    // in der Stadt läuft die Uhr bis in die Nacht weiter (kein Sprung auf 0 Uhr), im Titelbild endlos
    this.hours = this.showcase ? (this.hours + dt * this.clockRate) % 24 : Math.min(30, this.hours + dt * this.clockRate);
    if (this.showcase) {
      this.updateShowcase(dt);
      return;
    }
    const inside = this.mode === "interior";
    this.yaw -= input.yawDelta;
    this.pitch = Math.max(inside ? 0.35 : 0.1, Math.min(inside ? 1.3 : 1.2, this.pitch + input.pitchDelta));
    this.dist = Math.max(inside ? 3.5 : 3.5, Math.min(inside ? 11 : 20, this.dist + input.zoomDelta));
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
    this.running = !!(input.run || input.jrun);
    if (this.moving) {
      this.player.userData.sit = false;
      const sp = (this.running ? RUN : WALK) * (inside ? 0.7 : 1) * Math.min(1, len) * dt;
      const hit = inside ? (x, z) => this.collideRoom(x, z) : (() => {
        const stuck = this.traffic.blocks(p.x, p.z, R_CHAR);
        return (x, z) => this.collideCity(x, z, !stuck);
      })();
      const nx = p.x + mx * sp, nz = p.z + mz * sp;
      if (!hit(nx, p.z)) p.x = nx;
      if (!hit(p.x, nz)) p.z = nz;
      this.player.rotation.y = angleLerp(this.player.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 12));
    }
    animateHumanoid(this.player, this.moving ? (this.running ? 2 : 1) : 0, dt);

    // Welt läuft auch weiter, während man drinnen ist
    for (const n of this.npcs.values()) this.stepWalker(n, dt);
    for (const n of this.crowd) this.stepWalker(n, dt);
    this.updateRemotes(dt);
    const peds = inside ? [] : [p];
    for (const n of this.npcs.values()) if (n.mesh.visible) peds.push(n.mesh.position);
    for (const n of this.crowd) if (n.mesh.visible) peds.push(n.mesh.position);
    this.light = this.applyLight();
    this.traffic.update(dt, peds, this.light.night, this.time);
    this.city.update(dt, this.time, this.light.night, this.sky);

    if (inside) this.updateRoom(dt);
    this.animateWaypoint();
    this.updateCamera(dt);
  }
  updateRoom(dt) {
    const p = this.player.position;
    for (const n of this.room.npcs) {
      const m = n.mesh;
      const d = Math.hypot(m.position.x - p.x, m.position.z - p.z);
      if (d < 3 && !m.userData.sit) m.rotation.y = angleLerp(m.rotation.y, Math.atan2(p.x - m.position.x, p.z - m.position.z), Math.min(1, dt * 4));
      animateHumanoid(m, 0, dt);
    }
    const pulse = 0.45 + Math.sin(this.time * 3) * 0.25;
    for (const r of this.room.markers) r.material.opacity = pulse;
  }
  snapCamera() {
    this.camSnap = true;
  }
  updateCamera(dt) {
    const p = this.player.position;
    const tx = p.x, ty = this.mode === "interior" ? 1.1 : 1.45, tz = p.z;
    const dir = new Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    let want = this.dist;
    if (this.mode === "city") {
      for (let s = 0.6; s <= this.dist; s += 0.35) {
        if (this.camBlocked(tx + dir.x * s, ty + dir.y * s, tz + dir.z * s)) {
          want = Math.max(1.4, s - 0.45);
          break;
        }
      }
    }
    // Hineinzoomen sofort (sonst steckt die Kamera in der Wand), herauszoomen weich
    this.camDist = want < this.camDist || this.camSnap ? want : this.camDist + (want - this.camDist) * Math.min(1, dt * 3);
    const cx = tx + dir.x * this.camDist, cy = ty + dir.y * this.camDist, cz = tz + dir.z * this.camDist;
    const k = this.camSnap ? 1 : 1 - Math.exp(-dt * 12);
    this.camSnap = false;
    this.camera.position.x += (cx - this.camera.position.x) * k;
    this.camera.position.y += (cy - this.camera.position.y) * k;
    this.camera.position.z += (cz - this.camera.position.z) * k;
    this.camTarget.set(tx, ty, tz);
    this.camera.lookAt(this.camTarget);
    if (this.mode === "interior") {
      // Puppenhaus-Ansicht: Wände zwischen Kamera und Figur ausblenden
      const c = this.camera.position;
      for (const w of this.room.walls) {
        const outside = (c.x - w.x) * w.nx + (c.z - w.z) * w.nz < 0;
        w.mesh.visible = !outside;
        if (w.trim) w.trim.visible = !outside;
        if (w.extra) w.extra.visible = !outside;
      }
    }
  }
  updateShowcase(dt) {
    this.orbit += dt * 0.045;
    const r = 78;
    this.camera.position.set(Math.cos(this.orbit) * r, 34 + Math.sin(this.orbit * 0.7) * 6, Math.sin(this.orbit) * r - 6);
    this.camera.lookAt(0, 6, -8);
    for (const n of this.crowd) this.stepWalker(n, dt);
    const peds = this.crowd.filter((n) => n.mesh.visible).map((n) => n.mesh.position);
    this.light = this.applyLight();
    this.traffic.update(dt, peds, this.light.night, this.time);
    this.city.update(dt, this.time, this.light.night, this.sky);
  }
  applyLight() {
    const res = this.sky.update(this.hours, this.camera.position);
    this.hemi.intensity = res.hemi;
    this.hemi.color.copy(this.sky.skyLight);
    this.hemi.groundColor.copy(this.sky.groundLight);
    const sd = this.sky.sunDir;
    const moon = res.sun < 0.35;
    const center = this.player && this.mode === "city" ? this.player.position : { x: 0, z: -6 };
    // Schatten-Kamera am Texelraster ausrichten (weniger Flimmern)
    const step = this.shadowExt ? (this.shadowExt * 2) / this.q.shadowSize : 1;
    const cxs = Math.round(center.x / step) * step, czs = Math.round(center.z / step) * step;
    if (moon) {
      this.sun.position.set(cxs - 60, 110, czs + 40);
      this.sun.intensity = Math.max(res.sun, res.night * 0.5);
      this.sun.color.copy(cMoon);
    } else {
      this.sun.position.set(cxs + sd.x * 140, sd.y * 140, czs + sd.z * 140);
      this.sun.intensity = res.sun;
      this.sun.color.copy(cWarm).lerp(cDay, Math.min(1, sd.y * 2.2));
    }
    this.sun.target.position.set(cxs, 0, czs);
    this.scene.fog.color.copy(res.fog);
    return res;
  }

  // ---------------- Abfragen ----------------
  nearby() {
    const p = this.player.position;
    if (this.mode === "interior") {
      let point = null, pd = 1.45;
      for (const pt of this.room.points) {
        const d = Math.hypot(pt.x - p.x, pt.z - p.z);
        if (d < pd) {
          pd = d;
          point = pt.id;
        }
      }
      let npc = null, guest = null, nd = 2.0;
      this.room.npcs.forEach((n, i) => {
        const d = Math.hypot(n.mesh.position.x - p.x, n.mesh.position.z - p.z);
        if (d < nd) {
          nd = d;
          npc = n.botId;
          guest = n.botId ? null : i;
        }
      });
      if (point && pd < nd - 0.3) {
        npc = null;
        guest = null;
      }
      return { mode: "interior", room: this.roomId, point, npc, guest, near: null, zone: this.room.label || L.byId[this.roomId]?.name || "" };
    }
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
      if (!n.mesh.visible) continue;
      const d = Math.hypot(n.mesh.position.x - p.x, n.mesh.position.z - p.z);
      if (d < bd) {
        bd = d;
        npc = id;
      }
    }
    // Wer direkt auf dem goldenen Eingangsring steht, will hinein – nicht mit Passanten reden
    if (near && nd < 2.2) npc = null;
    return { mode: "city", near, npc, point: null, guest: null, room: null, zone: L.zoneName(p.x, p.z) };
  }
  roomPoint(id) {
    return this.room?.points.find((x) => x.id === id) || null;
  }
  roomGuest(i) {
    return this.room?.npcs[i] || null;
  }
  waveAt(botId) {
    const n = this.npcs.get(botId) || this.room?.npcs.find((x) => x.botId === botId);
    if (n) n.mesh.userData.wave = 1.6;
    this.player.userData.wave = 1.2;
  }
  sitDown() {
    this.player.userData.sit = true;
  }
  setClock(h) {
    this.hours = h;
  }
  pose() {
    const src = this.mode === "interior" && this.cityPose ? this.cityPose : { x: this.player.position.x, z: this.player.position.z, ry: this.player.rotation.y, yaw: this.yaw };
    return { x: Math.round(src.x * 100) / 100, z: Math.round(src.z * 100) / 100, ry: src.ry, yaw: src.yaw };
  }
  setHome(housing) {
    this.city.setHome(housing);
  }
  render() {
    this.renderer.render(this.mode === "interior" && this.iscene ? this.iscene : this.scene, this.camera);
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.room) disposeTree(this.room.group);
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
