// =====================================================================
//  3D-Stadt Kesselbach · Szene
//  Stadt, Himmel mit Tageszeit, Sonne mit Schatten, Verkehr, Passanten,
//  KI-Mitspieler, begehbare Innenräume und Kamera mit Kollision.
//  Für Multiplayer vorbereitet: upsertRemote / remoteState / removeRemote.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Scene, PerspectiveCamera, WebGLRenderer, Color, FogExp2, HemisphereLight, DirectionalLight, PointLight, SpotLight, PCFSoftShadowMap, SRGBColorSpace, ACESFilmicToneMapping, Vector3, Group, Mesh, CylinderGeometry, ConeGeometry, MeshBasicMaterial, AdditiveBlending, DoubleSide, RingGeometry, MeshStandardMaterial, Shape, ExtrudeGeometry, BoxGeometry, Float32BufferAttribute, ShaderChunk, CubeCamera, WebGLCubeRenderTarget, HalfFloatType } from "three";
import { setMaterialTier, paintReflections, setNearFade } from "./materials.js";
import { SkyEnvironment, PostFX, roomEnvironment } from "./render.js";
import * as L from "./layout.js";
import { genderOf } from "../life.js";
import { City } from "./city.js";
import { Sky, setSkyMaxTexture } from "./sky.js";
import { Traffic } from "./traffic.js";
import { makeHumanoid, animateHumanoid, disposeHumanoid, lookFor } from "./characters.js";
import { REAL } from "./realpeople.js";
import { buildInterior, HAS_INTERIOR } from "./interiors.js";
import { hash, rng } from "./textures.js";
import { CityFX } from "./fx3d.js";
import { UltraPeople } from "./ultrapeople.js";
import { UltraProps, hasUltraProps } from "./ultraprops.js";
import { buildPigeons } from "./pigeons.js";
import { ULTRA } from "./ultra.js";
import { PHOTO_INFO } from "./pbr.js";
import { makeCar, makeBike, flashLights, makeSchoolVehicle, makeDog, carMats } from "./vehicles.js";
import { metal, glass } from "./materials.js";
import { CAMERAS, SPEED_LIMIT, pumpAt, nearWash } from "../carlife.js";
import { CLASSES, ROUTES, instruction } from "../fahrschule.js";
import { newDrive, stepDrive, selectGear, gearLabel } from "./drive.js";
import { buildCockpit, updateCockpit, disposeCockpit } from "./cockpit.js";
import { fmtClock } from "./sky.js";
import { RADIO_STATIONS } from "../sound.js";

const _lampDir = new Vector3(), _lampWhite = new Color(1, 1, 1), _lampFade = new Color();
export const QUALITY = {
  hoch: { pr: 2, shadows: true, shadowSize: 4096, cars: 14, trees: 160, crowd: 14, aa: true, tex: 512, post: true, env: true, ao: true, lampLights: 8 },
  mittel: { pr: 1.5, shadows: true, shadowSize: 2048, cars: 10, trees: 120, crowd: 8, aa: true, tex: 256, env: true, lampLights: 4 },
  niedrig: { pr: 1, shadows: false, shadowSize: 0, cars: 6, trees: 80, crowd: 4, aa: false, tex: 192 },
};
const DIRT_COLOR = new Color("#6e5c46");
const RIM_COLOR = { silber: "#c9ced6", schwarz: "#17181b", gold: "#c9a24a", chrom: "#eef2f5" };
export const QUALITY_LABEL = { auto: "Automatisch", ultra: "Ultra (sehr starke Geräte)", hoch: "Hoch", mittel: "Mittel", niedrig: "Niedrig (Akku sparen)" };
// Ultra (2.1): alles von „Hoch“, dazu volle Auflösung, große weiche Schatten, Umgebungsverdeckung
// auch am Handy, schärfere Bodentexturen, mehr Verkehr, Bäume, Menschen und echte Laternenlichter.
// Ultra-Pakete (Originaltexturen, HDR-Himmel) kommen – wenn vorhanden – noch obendrauf.
const ULTRA_EXTRA = { pr: 2, maxPr: 2, shadowSize: 4096, cars: 20, trees: 240, crowd: 20, lampLights: 12, ao: true, aniso: 16, softShadows: true };
export function resolveQuality(name, touch) {
  // Ultra = alles wie „Hoch“ plus die Inhalte der Ultra-Pakete (Originaltexturen,
  // HDR-Himmel …). Darum heißt die Stufe intern weiter „hoch“ (alle Hoch-Wege gelten).
  const ultra = name === "ultra";
  const n = ultra ? "hoch" : QUALITY[name] ? name : touch ? "mittel" : "hoch";
  const q = { name: n, ...QUALITY[n], touch: !!touch, ultra };
  if (ultra) return Object.assign(q, ULTRA_EXTRA);
  // Handy/Tablet: leichtere Schatten und weniger Statisten für flüssige 60 FPS
  if (touch) {
    q.shadowSize = Math.min(q.shadowSize, n === "hoch" ? 2048 : 1024);
    q.crowd = Math.min(q.crowd, n === "hoch" ? 10 : 6);
    q.cars = Math.min(q.cars, n === "hoch" ? 10 : 8);
    q.trees = Math.min(q.trees, n === "hoch" ? 130 : 100);
    q.ao = false; // Umgebungsverdeckung (SSAO) ist auf Handys der teuerste Effekt
    q.lampLights = Math.min(q.lampLights || 0, n === "hoch" ? 6 : 3);
  }
  return q;
}
// Höchstens 1,25-fache Pixeldichte: scharf genug, aber spürbar schneller auf Retina-/OLED-Displays
export const MAX_PR = 1.25;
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
const R_CHAR = 0.35; // Kollisionsradius der Figur (schlank, damit man durch Zimmer passt)
const WALK_OFF = L.ROAD_W / 2 + 0.3; // Laufweg der Passanten: Gehweg direkt an der Bordsteinkante
const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const _shadowFwd = new Vector3();
// Dunst wie in echter Luft (Luftperspektive): nah wie bisher (exp²), in der Ferne aber begrenzt,
// damit Vorstadt, Wälder und Hügel als blasse Landschaft sichtbar bleiben statt als weiße Wand.
// Bei Nebel, Regen und Schnee (höhere Dichte) geht die Grenze gegen 1 – dann verschwindet alles.
ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogK = fogDensity * vFogDepth;
    float fogMax = clamp(0.6 + (fogDensity - 0.0047) * 45.0, 0.6, 1.0);
    float fogFactor = fogMax * (1.0 - exp(-fogK * fogK / fogMax));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`;
const cWarm = new Color("#ffb27a"), cDay = new Color("#fff3dc"), cMoon = new Color("#b2bfe6"), cGrey = new Color("#8d949c");

// Rekursiv aufräumen, aber geteilte Figuren-Geometrien nicht anfassen. Echte Menschen (realpeople.js)
// haben kein legL: früher lief der Rundgang in sie hinein und gab die Kopf-Geometrien frei, die sich
// alle Figuren mit demselben Gesicht teilen – danach fehlte z. B. der Spielfigur der Kopf.
function disposeTree(root) {
  const walk = (o) => {
    if (o.userData?.real || (o.userData?.body && o.userData?.legL)) {
      disposeHumanoid(o);
      return;
    }
    // geteilte Fahrzeug-Geometrien (Zwischenspeicher) nicht freigeben
    if (!o.userData?.sharedGeo) o.geometry?.dispose();
    // echte Gegenstände (props.js) teilen ihre Materialien mit jedem weiteren Raum
    const ms = o.userData?.sharedMat ? [] : Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) {
      m.map?.dispose();
      m.emissiveMap?.dispose();
      m.dispose();
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
}

const cNightSky = new Color("#7d8ab4"), cLampBounce = new Color("#8a6a3e");
// Innenräume: Fensterglas und Raumlicht bei Tag und Nacht
const cWinDay = new Color("#ffffff"), cWinNight = new Color("#1c2644"), cRoomDay = new Color("#fff6e6"), cRoomNight = new Color("#ffe2bd"), cKeyDay = new Color("#fff0d8"), cKeyNight = new Color("#ffd9a8"), cCeilDay = new Color("#ffffff"), cCeilNight = new Color("#ffd6a0");
export class CityWorld {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.q = opts.quality || resolveQuality("auto", false);
    this.showcase = !!opts.showcase;
    setMaterialTier(this.q.name);
    const dpr = window.devicePixelRatio || 1;
    this.renderer = new WebGLRenderer({ canvas, antialias: this.q.aa, powerPreference: "high-performance", alpha: false });
    // Grundauflösung; sinkt die Bildrate, regelt die dynamische Auflösung nach (bis 60 %)
    this.prBase = Math.min(dpr, this.q.pr, this.q.maxPr || MAX_PR);
    this.renderer.setPixelRatio(this.prBase);
    this.renderer.outputColorSpace = SRGBColorSpace;
    // ACES-Tonemapping: mehr Kontrast zwischen Sonne und Schatten als AgX (siehe render())
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    if (this.q.shadows) {
      this.renderer.shadowMap.enabled = true;
      // Weich gefilterte Schatten auf allen Stufen mit Schatten (Karte: Hoch/Ultra 4096, Mittel 2048).
      // Der andere Filter (PCF mit gedrehtem Abtastmuster) zeichnete auf „Mittel“ und am Handy auf
      // „Hoch“ unter Fensterbänken und Gesimsen ein schräges Rautenmuster statt eines Schattens –
      // bei fast gleichem Rechenaufwand (16 statt 17 Abtastungen je Bildpunkt).
      this.renderer.shadowMap.type = PCFSoftShadowMap;
    }
    this.scene = new Scene();
    // Tiefennebel: exponentiell, schluckt den Horizont weich
    this.scene.fog = new FogExp2("#cfe4f5", 0.0068);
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
      // Kleiner Tiefen-Versatz: bei -0.0006 (≈ 19 cm bei 320 m Tiefe) fehlte der Schatten dicht
      // unter Fensterbänken, Gesimsen und Balkonen, an seinem Rand blieben schräge helle
      // Treppenstreifen. Gegen Schatten-Akne an Wänden und Boden reicht der Versatz entlang der Normalen.
      s.bias = -0.0002;
      s.normalBias = 0.035;
      s.radius = this.q.name === "hoch" ? 3.5 : 2.2;
      s.blurSamples = this.q.name === "hoch" ? 12 : 8;
      this.sun.castShadow = true;
      this.shadowExt = ext;
    }
    this.scene.add(this.hemi, this.sun, this.sun.target);
    // Aufhelllicht für die eigene Figur: nachts weich von der Kameraseite (wie die Augen-
    // anpassung), tagsüber aus. Nicht auf „niedrig“ (dort zählt jede Lichtquelle)
    if (this.q.name !== "niedrig") {
      this.fill = new PointLight("#ffe7cc", 0, 6.5, 1.4);
      this.scene.add(this.fill);
    }
    // Echte Laternenlichter (Hoch/Mittel): Die Laternen um den Blickpunkt beleuchten Asphalt,
    // Zebrastreifen, Fassaden, Figuren und Autos physikalisch (Licht × Materialfarbe, Abfall mit
    // dem Abstand) statt eines aufgeklebten Lichtkreises. Feste Anzahl, damit kein Shader neu
    // übersetzt wird; ein- und ausgeschaltet nur zusammen mit dem Aufhelllicht (Dämmerung).
    this.lampLights = [];
    for (let i = 0; i < (this.q.lampLights || 0); i++) {
      const s = new SpotLight("#ffd29a", 0, 18, 1.18, 0.9, 2);
      s.visible = false;
      this.scene.add(s, s.target);
      this.lampLights.push(s);
    }
    // Fotohimmel ab „Mittel“ (niedrig: gezeichneter Himmel, spart Speicher)
    setSkyMaxTexture(this.renderer.capabilities.maxTextureSize);
    this.sky = new Sky(this.scene, { photo: this.q.name !== "niedrig" });
    // Umgebungs-Spiegelungen (Glas, Lack, Metall, Wasser) aus dem aktuellen Himmel
    this.envGen = this.q.env ? new SkyEnvironment(this.renderer) : null;
    this.envAt = -99;
    this.groundTint = new Color("#6b6250");
    this.city = new City(this.scene, { quality: this.q, housing: opts.housing || "wg", showcase: this.showcase });
    this.traffic = new Traffic(this.scene, this.showcase ? this.q.cars + 4 : this.q.cars, this.q.shadows, this.city.parkedCars || []);

    this.npcs = new Map();
    this.remotes = new Map();
    this.fx = this.showcase ? null : new CityFX(this.scene, this.q);
    // Ultra-Stufe mit eingelesenem Paket: Menschen in Kameranähe in Originalschärfe
    this.ultraPeople = this.q.ultra && !this.showcase && [...ULTRA.files.keys()].some((k) => k.startsWith("people/")) ? new UltraPeople(this) : null;
    this.ultraProps = this.q.ultra && !this.showcase && hasUltraProps() ? new UltraProps(this) : null;
    // Stadttauben auf dem Marktplatz (fliegen auf, wenn jemand zu nahe kommt)
    this.pigeons = this.showcase ? null : buildPigeons(this.city, this.q);
    // welche Oberflächenfotos gelten ("ultra-2048" aus dem Ultra-Paket, "jpg-1024", "jpg-512" oder "" gemalt)
    this.photoInfo = PHOTO_INFO;
    if (this.fx) this.fx.onThunder = () => this.onEvent?.("thunder");
    // Regentropfen leuchten im Schein der nächsten Laternen (dieselben, die sich auf der nassen Straße spiegeln)
    if (this.fx && this.city.lampGlintP && this.city.lampGlintK) this.fx.lamps = { p: this.city.lampGlintP, k: this.city.lampGlintK };
    if (this.fx) this.fx.hemi = this.hemi;
    this.car = null;
    this.driving = false;
    this.ghost = false;
    this.spectating = null;
    this.hiddenNpc = new Set();
    this.frozenNpc = new Set();
    this.manualCam = 0;
    this.carKm = 0;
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
    // Post-Processing (Bloom + ACES) nur auf „Hoch“
    // Ultra: schärfere Böden und Fassaden auch im flachen Blickwinkel (anisotrope Filterung)
    if (this.q.aniso) this.boostAniso(this.scene);
    this.post = this.q.post ? new PostFX(this.renderer, this.scene, this.camera, { samples: this.q.aa && !this.q.touch ? 4 : 0, ao: !!this.q.ao && !this.showcase }) : null;
    this.fpsAvg = 60;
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
    const look = lookFor(id);
    // jeder Elfte joggt (in Sportkleidung, im Laufschritt)
    const jog = i % 11 === 5;
    if (jog) {
      look.outfit = "sport";
      look.alter = 19 + (hash(id) % 27);
    }
    const mesh = makeHumanoid({ id, look, rank: [0, 1, 1, 2, 2, 3, 4][i % 7], shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    const b = L.BUILDINGS[(i * 5) % L.BUILDINGS.length];
    const d = L.door(b);
    mesh.position.set(d.x + ((i % 5) - 2), 0, d.z);
    this.scene.add(mesh);
    // Ältere gehen gemächlicher (passende Geh-Aufnahme: langsamer Schritt, Schlendern)
    const speed = jog ? 2.7 + (hash(id) % 6) / 10 : look.alter >= 67 ? 0.85 + (hash(id) % 4) / 10 : 1.3 + (hash(id) % 8) / 10;
    // Schritttempo für die passende Geh-Aufnahme
    mesh.userData.pace = speed;
    this.crowd.push({ id, mesh, path: [], wait: (i % 4) * 0.8, speed, jog, places: null });
  }

  // ---------------- KI-Mitspieler ----------------
  syncBots(bots, day) {
    const seen = new Set();
    for (const b of bots) {
      seen.add(b.id);
      let n = this.npcs.get(b.id);
      if (n && n.rank !== b.rank) {
        // Beförderung: neue Kleidung
        const m = makeHumanoid({ id: b.id, name: `${b.vorname} ${b.nachname}`, look: { ...lookFor(b.id), gender: genderOf(b.vorname), alter: b.alter, ident: true }, rank: b.rank, accent: b.color, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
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
        const mesh = makeHumanoid({ id: b.id, name: `${b.vorname} ${b.nachname}`, look: { ...lookFor(b.id), gender: genderOf(b.vorname), alter: b.alter, ident: true }, rank: b.rank, accent: b.color, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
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
    // kein Wegpunkt in einem Mülleimer, Pflanzkasten, Baum oder an einer Laterne
    for (const p of pts) {
      if (!this.pedBlocked(p.x, p.z)) continue;
      const f = this.freeSpot(p.x, p.z, (x, z) => this.pedBlocked(x, z), 1.5);
      if (f) [p.x, p.z] = f;
    }
    n.path = pts;
  }
  // Kleine Hindernisse auf dem Gehweg für Passanten (Gegenstände aus streetprops.js, Baumstämme,
  // Laternen) in einem 2-m-Raster; neu aufgebaut, wenn Gegenstände dazukommen (Modelle laden später)
  pedGrid() {
    const C = this.city, key = C.colliders.length + "|" + (C.treePts?.length || 0) + "|" + (C.lampPts?.length || 0);
    if (this._pedGrid?.key === key) return this._pedGrid.cells;
    const cells = new Map();
    const put = (x, z, hx, hz) => {
      const b = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
      for (let ix = Math.floor(b.minX / 2); ix <= Math.floor(b.maxX / 2); ix++)
        for (let iz = Math.floor(b.minZ / 2); iz <= Math.floor(b.maxZ / 2); iz++) {
          const k = ix * 4096 + iz;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(b);
        }
    };
    for (const c of C.colliders) if (c.small) put((c.minX + c.maxX) / 2, (c.minZ + c.maxZ) / 2, (c.maxX - c.minX) / 2, (c.maxZ - c.minZ) / 2);
    for (const t of C.treePts || []) put(t[0], t[1], 0.3 * (t[2] || 1), 0.3 * (t[2] || 1));
    for (const l of C.lampPts || []) put(l[0], l[1], 0.14, 0.14);
    this._pedGrid = { key, cells };
    return cells;
  }
  pedBlocked(x, z, pad = 0.3) {
    const cells = this.pedGrid();
    for (let ix = Math.floor((x - pad) / 2); ix <= Math.floor((x + pad) / 2); ix++)
      for (let iz = Math.floor((z - pad) / 2); iz <= Math.floor((z + pad) / 2); iz++) {
        const list = cells.get(ix * 4096 + iz);
        if (list) for (const b of list) if (x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad) return true;
      }
    return false;
  }
  stepWalker(n, dt) {
    const m = n.mesh;
    let moving = false;
    if (n.sick || this.hiddenNpc.has(n.id)) {
      m.visible = false;
      return;
    }
    if (this.frozenNpc.has(n.id)) {
      m.visible = true;
      animateHumanoid(m, 0, dt);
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
      // Wegpunkt liegt (noch) in einem Hindernis: nah genug gilt als erreicht
      if (dist < 0.3 || (dist < 0.9 && this.pedBlocked(t.x, t.z))) {
        n.path.shift();
        if (!n.path.length) {
          n.wait = 3 + this.R() * 8;
          // manchmal gehen sie hinein und kommen später wieder heraus
          if (this.R() < 0.45) m.visible = false;
        }
      } else {
        // um Mülleimer, Pflanzkästen, Bäume und Laternen herumgehen: steht 0,55 m voraus etwas,
        // seitlich ausweichen (immer zur selben Seite, damit niemand hin und her pendelt)
        let ux = dx / dist, uz = dz / dist;
        const px = m.position.x, pz = m.position.z;
        if (this.pedBlocked(px + ux * 0.55, pz + uz * 0.55) && !this.pedBlocked(px, pz, 0.12)) {
          const sd = n.side || (n.side = this.R() < 0.5 ? 1 : -1);
          for (const a of [0.6, 1.0, 1.4, 1.8, -0.6, -1.0, -1.4]) {
            const c = Math.cos(a * sd), sn = Math.sin(a * sd);
            const vx = ux * c - uz * sn, vz = ux * sn + uz * c;
            if (!this.pedBlocked(px + vx * 0.55, pz + vz * 0.55)) {
              ux = vx;
              uz = vz;
              break;
            }
          }
        }
        // anderen Passanten und der Spielfigur ausweichen (sonst laufen Gruppen ineinander):
        // wer näher als 0,9 m ist, schiebt weg; wer vorn steht, lässt einen zur eigenen Seite ausweichen
        let rx = 0, rz = 0;
        const side = n.side || (n.side = this.R() < 0.5 ? 1 : -1);
        const push = (o) => {
          if (o === m || !o.visible) return;
          const ex = px - o.position.x, ez = pz - o.position.z, d2 = ex * ex + ez * ez;
          if (d2 > 0.81 || d2 < 1e-6) return;
          const d = Math.sqrt(d2), f = (0.9 - d) / 0.9;
          rx += (ex / d) * f;
          rz += (ez / d) * f;
          if (-(ex * ux + ez * uz) / d > 0.3) {
            rx -= uz * side * f;
            rz += ux * side * f;
          }
        };
        for (const o of this.crowd) push(o.mesh);
        for (const o of this.npcs.values()) push(o.mesh);
        if (this.player && !this.driving && this.mode === "city") push(this.player);
        if (rx || rz) {
          let vx = ux + rx * 1.6, vz = uz + rz * 1.6;
          const l = Math.hypot(vx, vz);
          if (l > 1e-3 && !this.pedBlocked(px + (vx / l) * 0.55, pz + (vz / l) * 0.55)) {
            ux = vx / l;
            uz = vz / l;
          }
        }
        // nicht in Autos laufen: kurz warten, wenn eins kommt
        const nx = px + ux * 0.9, nz = pz + uz * 0.9;
        if (!this.traffic.blocks(nx, nz, 0.6)) {
          const step = Math.min(dist, n.speed * dt);
          m.position.x += ux * step;
          m.position.z += uz * step;
          m.rotation.y = angleLerp(m.rotation.y, Math.atan2(ux, uz), Math.min(1, dt * 8));
          moving = true;
        }
      }
    }
    animateHumanoid(m, moving ? (n.jog ? 2 : 1) : 0, dt);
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
    this.wpBeamMat = new MeshBasicMaterial({ color: "#ffd36b", transparent: true, opacity: 0.2, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false, vertexColors: true });
    this.wpArrowGeo = new ConeGeometry(0.55, 1.2, 4);
    this.wpArrowMat = new MeshBasicMaterial({ color: "#ffd36b", fog: false });
    // Lichtschein statt fester Säule: unten hell, nach oben weich auslaufend (additiv: Schwarz = unsichtbar)
    const beamGeo = new CylinderGeometry(1.15, 1.15, 80, 24, 8, true);
    const bp = beamGeo.attributes.position, bc = [];
    for (let i = 0; i < bp.count; i++) {
      const k = (bp.getY(i) + 40) / 80, f = Math.pow(1 - k, 1.8);
      bc.push(f, f, f);
    }
    beamGeo.setAttribute("color", new Float32BufferAttribute(bc, 3));
    const beam = new Mesh(beamGeo, this.wpBeamMat);
    beam.position.y = 40;
    beam.renderOrder = 5;
    this.wpArrow = new Mesh(this.wpArrowGeo, this.wpArrowMat);
    this.wpArrow.rotation.x = Math.PI;
    // leuchtender Zielkreis am Boden
    this.wpRingMat = new MeshBasicMaterial({ color: "#ffd36b", transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false });
    this.wpRing = new Mesh(new RingGeometry(1.5, 2.05, 40), this.wpRingMat);
    this.wpRing.rotation.x = -Math.PI / 2;
    this.wpRing.position.y = 0.06;
    this.wpRing.renderOrder = 4;
    this.wpGroup = new Group();
    this.wpGroup.add(beam, this.wpArrow, this.wpRing);
    // goldener 3D-Navigationspfeil: flacher, abgeschrägter Pfeil knapp über dem
    // Boden vor der Figur (verdeckt weder Gesicht noch Kamera), zeigt zum Ziel
    const navMat = new MeshStandardMaterial({ color: "#f2c64f", emissive: "#b07a12", emissiveIntensity: 0.75, metalness: 0.7, roughness: 0.25 });
    const sh = new Shape();
    sh.moveTo(0, 0.62);
    sh.lineTo(0.42, 0.12);
    sh.lineTo(0.15, 0.12);
    sh.lineTo(0.15, -0.38);
    sh.lineTo(-0.15, -0.38);
    sh.lineTo(-0.15, 0.12);
    sh.lineTo(-0.42, 0.12);
    sh.closePath();
    const navGeo = new ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.022, bevelSegments: 2 });
    navGeo.translate(0, 0, -0.025);
    const arrow = new Mesh(navGeo, navMat);
    arrow.rotation.x = -Math.PI / 2; // flach legen, Spitze zeigt nach +z
    arrow.castShadow = !!this.q.shadows;
    this.navArrow = new Group();
    this.navArrow.add(arrow);
    this.navArrow.visible = false;
    this.navArrowMat = navMat;
    this.scene.add(this.navArrow);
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
    return { target: this.wp.target, dist: Math.hypot(d.x - p.x, d.z - p.z), rel: this.yaw + Math.PI - dir };
  }
  animateWaypoint() {
    const t = this.time;
    if (this.wpGroup?.visible) {
      this.wpArrow.position.y = 5.2 + Math.sin(t * 3) * 0.45;
      this.wpArrow.rotation.y = t * 1.6;
      this.wpBeamMat.opacity = 0.16 + Math.sin(t * 2.2) * 0.05;
      const k = 1 + ((t * 0.8) % 1) * 0.35;
      this.wpRing.scale.set(k, k, 1);
      this.wpRingMat.opacity = 0.6 * (1 - ((t * 0.8) % 1) * 0.7);
    }
    // Navigationspfeil über dem Kopf (bzw. über dem Auto) in Zielrichtung
    if (this.navArrow) {
      const info = this.wp && this.mode === "city" && !this.fly && !this.lesson && !this.selfie && !this.debugCam ? this.waypointInfo() : null;
      // nicht in Nahansichten (Kamera dicht an der Figur)
      const show = !!info && info.dist > 6 && this.camDist > 2.4;
      this.navArrow.visible = show;
      if (show) {
        const p = this.player.position;
        const d = L.door(L.byId[this.wp.target]);
        const a = Math.atan2(d.x - p.x, d.z - p.z);
        const k = this.player.scale?.y || 1;
        const off = this.driving ? 4.6 : 1.25 * Math.max(0.6, k);
        this.navArrow.position.set(p.x + Math.sin(a) * off, (this.driving ? 0.45 : 0.28) + Math.sin(t * 3.2) * 0.05, p.z + Math.cos(a) * off);
        this.navArrow.rotation.y = a;
        this.navArrow.scale.setScalar((this.driving ? 2 : 1) * Math.max(0.7, k));
        this.navArrowMat.emissiveIntensity = 0.6 + Math.sin(t * 4) * 0.2;
      }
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
    if (!this.player || !HAS_INTERIOR.has(id) || this.mode === "interior" || this.driving) return false;
    const room = buildInterior(id, { ...ctx, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    const sc = new Scene();
    sc.background = new Color("#0d1118");
    // weniger gleichmäßiges Grundlicht, dafür ein Hauptlicht schräg von links (wie durch eine
    // Fensterfront): Möbel und Figuren bekommen Licht- und Schattenseiten statt flacher Ausleuchtung
    const hemi = new HemisphereLight("#fff6e6", "#4a4038", 2.3);
    const key = new DirectionalLight("#fff0d8", 1.35);
    key.position.set(-room.w * 0.42, 11, room.d * 0.22);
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
    if (this.q.env) {
      sc.environment = roomEnvironment(this.renderer);
      sc.environmentIntensity = 0.45;
    }
    this.iHemi = hemi;
    this.iKey = key;
    this.cityPose = { x: this.player.position.x, z: this.player.position.z, ry: this.player.rotation.y, yaw: this.yaw };
    this.iscene = sc;
    this.room = room;
    this.roomId = id;
    this.mode = "interior";
    this.applyRoomLight();
    sc.add(this.player);
    this.iArrow = new Mesh(this.wpArrowGeo, this.wpArrowMat);
    this.iArrow.rotation.x = Math.PI;
    this.iArrow.scale.setScalar(0.7);
    sc.add(this.iArrow);
    this.placeWaypoint();
    const sp = this.freeSpot(room.spawn.x, room.spawn.z, (x, z) => this.collideRoom(x, z)) || [room.spawn.x, room.spawn.z];
    this.player.position.set(sp[0], 0, sp[1]);
    this.player.rotation.y = room.spawn.ry;
    this.player.userData.sit = false;
    this.yaw = 0;
    this.pitch = 0.78;
    this.dist = Math.min(8.5, Math.max(6, room.d * 0.45));
    this.snapCamera();
    return true;
  }
  exit() {
    this.setCartItems(0);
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

  // ---------------- Eigenes Auto ----------------
  boxHit(mesh, x, z, r) {
    const ry = mesh.rotation.y, s = Math.sin(ry), c = Math.cos(ry);
    const dx = x - mesh.position.x, dz = z - mesh.position.z;
    const along = dx * s + dz * c, across = dx * c - dz * s;
    const u = mesh.userData;
    return Math.abs(along) < (u.len || 2) + r && Math.abs(across) < (u.wid || 0.9) + r;
  }
  // spec: { id, model, style, color, speed, accel, escort } · pose: { x, z, ry }
  setCar(spec, pose) {
    const same = this.car && spec && this.car.spec.id === spec.id && this.car.spec.color === spec.color && (this.car.spec.look || "") === (spec.look || "");
    if (same) {
      // Schmutz, Wachs und Tank ändern sich laufend – dafür kein Neubau
      const c = this.car;
      if (c.spec.dirt !== spec.dirt || c.spec.wax !== spec.wax) {
        c.spec.dirt = spec.dirt;
        c.spec.wax = spec.wax;
        this.carLook(c);
      }
      c.spec.fuelPerM = spec.fuelPerM;
      if (spec.tank != null) this.syncFuel(spec.tank);
      return;
    }
    if (this.driving) this.exitCar();
    if (this.car) {
      disposeCockpit(this.car.cockpit);
      for (const v of [this.car, ...this.car.escort]) {
        this.scene.remove(v.mesh);
        disposeTree(v.mesh);
      }
      this.car = null;
    }
    if (!spec || this.showcase) return;
    const mesh = makeCar({ style: spec.style, color: spec.color, shadows: this.q.shadows, flags: spec.style === "staat", open: true });
    const P = pose && Number.isFinite(pose.x) ? pose : L.HOME_PARK;
    const car = { spec, mesh, x: P.x, z: P.z, ry: P.ry || 0, speed: 0, odo: 0, trail: [], escort: [] };
    this.equipCar(car);
    car.fuel = spec.tank ?? null;
    this.carLook(car);
    if (spec.escort) {
      car.escort.push({ mesh: makeBike(this.q.shadows), back: 5.4, off: -0.95 }, { mesh: makeBike(this.q.shadows), back: 5.4, off: 0.95 }, { mesh: makeCar({ style: "van", color: "#16181d", shadows: this.q.shadows, blue: true }), back: 11.2, off: 0 });
    }
    this.scene.add(mesh, ...car.escort.map((e) => e.mesh));
    this.car = car;
    this.resetTrail();
    this.placeCar();
  }
  // Tuning und Pflegezustand am 3D-Auto (2.3): Felgen, Tieferlegung, Tönung, Schmutz, Wachs
  carLook(car) {
    const u = car.mesh.userData, s = car.spec;
    const pm = u.ownMats?.[0];
    if (pm) {
      pm.userData.base ||= { color: pm.color.clone(), rough: pm.roughness ?? 0.5, cc: pm.clearcoat ?? 0 };
      const b = pm.userData.base, d = Math.max(0, Math.min(1, s.dirt || 0)), wax = s.wax ? 1 : 0;
      pm.color.copy(b.color).lerp(DIRT_COLOR, d * 0.42);
      if ("roughness" in pm) pm.roughness = Math.max(0.04, Math.min(1, b.rough + d * 0.45 - wax * 0.1));
      if ("clearcoat" in pm) pm.clearcoat = Math.min(1, b.cc * (1 - d * 0.8) + wax * 0.15);
    }
    if (car.tuned === s.look) return;
    car.tuned = s.look;
    const M = carMats();
    const t = s.tune || {};
    if (t.felgen && u.wheels) {
      const rim = metal(RIM_COLOR[t.felgen] || "#c9ced6", { roughness: t.felgen === "chrom" ? 0.06 : t.felgen === "schwarz" ? 0.22 : 0.28, metalness: t.felgen === "schwarz" ? 0.6 : 0.95 });
      (u.ownMats ||= []).push(rim);
      for (const w of u.wheels) w.steer.traverse((o) => o.isMesh && o.material === M.metal && (o.material = rim));
    }
    if (t.tiefer && u.body) u.body.position.y = -0.035;
    if (t.toenung && u.body) {
      const tint = glass("#14191e", { opacity: 0.86, metalness: 0.9 });
      (u.ownMats ||= []).push(tint);
      u.body.traverse((o) => o.isMesh && o.material === M.glass && (o.material = tint));
    }
  }
  // Tankstand aus dem Spielstand (abzüglich der noch nicht gespeicherten Strecke)
  syncFuel(frac) {
    const c = this.car;
    if (!c) return;
    c.fuel = Math.max(0, frac - this.carKm * 1000 * (c.spec.fuelPerM || 0));
    if (c.fuel > 0.001) this.fuelEmpty = false;
  }
  // Wo steht das Auto gerade? (Zapfsäule, Ladesäule, Waschanlage)
  carSpot() {
    const c = this.car;
    if (!c || !this.driving || Math.abs(c.speed) > 0.8) return null;
    if (nearWash(c.x, c.z)) return "wash";
    if (pumpAt(c.x, c.z, !!c.spec.ev)) return c.spec.ev ? "charger" : "pump";
    if (pumpAt(c.x, c.z, !c.spec.ev)) return c.spec.ev ? "pump-ev" : "charger-fuel";
    return null;
  }
  // Innenraum, Fahrphysik und Lichtkegel für ein selbst gefahrenes Auto
  equipCar(car) {
    const u = car.mesh.userData;
    car.drive = newDrive(car.spec, u.dims || {});
    if (u.cabin && u.body) {
      car.cockpit = buildCockpit(u.style, u.dims, u.cabin, { shadows: this.q.shadows, lod: u.lod });
      u.body.add(car.cockpit);
      // Dachhimmel und Säulen des Autos hellen mit dem übrigen Innenraum auf
      for (const im of u.innerMats || []) {
        im.emissive.copy(im.color);
        im.emissiveIntensity = 0;
        car.cockpit.userData.fillMats.push(im);
      }
      const pool = car.cockpit.userData.pool;
      car.mesh.add(pool);
    }
    car.blinkT = 0;
    car.wipeT = 0;
    car.beltT = 0;
  }
  resetTrail() {
    const c = this.car;
    c.trail = [{ x: c.x, z: c.z, ry: c.ry, s: c.odo }];
  }
  placeCar() {
    const c = this.car;
    c.mesh.position.set(c.x, 0.02, c.z);
    c.mesh.rotation.y = c.ry;
    for (const e of c.escort) {
      const want = c.odo - e.back;
      const tr = c.trail;
      let pt = null;
      for (let i = tr.length - 1; i > 0; i--) {
        if (tr[i - 1].s <= want) {
          const a = tr[i - 1], b = tr[i], k = (want - a.s) / Math.max(0.001, b.s - a.s);
          pt = { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, ry: angleLerp(a.ry, b.ry, k) };
          break;
        }
      }
      if (!pt) {
        const a = tr[0], back = a.s - want;
        pt = { x: a.x - Math.sin(a.ry) * back, z: a.z - Math.cos(a.ry) * back, ry: a.ry };
      }
      e.mesh.position.set(pt.x + Math.cos(pt.ry) * e.off, 0.02, pt.z - Math.sin(pt.ry) * e.off);
      e.mesh.rotation.y = pt.ry;
    }
  }
  carNear() {
    if (!this.car || this.driving || this.mode !== "city") return false;
    const p = this.player.position;
    return Math.hypot(p.x - this.car.x, p.z - this.car.z) < 3.4;
  }
  enterCar() {
    if (!this.carNear()) return false;
    this.driving = true;
    this.player.visible = false;
    this.car.speed = 0;
    this.dist = 10.5;
    this.pitch = 0.34;
    this.yaw = this.car.ry + Math.PI;
    this.lookYaw = this.lookPitch = 0;
    // Motor springt beim Einsteigen an (Start-Knopf schaltet ihn aus und wieder an)
    const st = this.car.drive;
    if (st) {
      st.engine = true;
      st.gear = "P";
      st.handbrake = true;
      st.belt = false;
      this.car.beltT = 0;
    }
    this.onEvent?.("start");
    return true;
  }
  // Bedienung im Auto (Knöpfe im HUD und Tasten). Liefert eine kurze Meldung oder null.
  carCmd(cmd, arg) {
    const c = this.car;
    const st = c?.drive;
    if (!this.driving || !st) return null;
    let msg = null;
    switch (cmd) {
      case "engine":
        if (st.engine && Math.abs(st.speed) > 1) return "Erst anhalten, dann den Motor ausschalten.";
        st.engine = !st.engine;
        if (!st.engine) {
          st.gear = "P";
          st.handbrake = true;
          st.speed = 0;
        }
        this.onEvent?.(st.engine ? "start" : "engineOff");
        break;
      case "lights":
        st.lights = (st.lights + 1) % 3;
        msg = ["Licht aus", "Abblendlicht an", "Fernlicht an"][st.lights];
        break;
      case "ind":
        st.ind = st.ind === arg ? 0 : arg;
        break;
      case "hazard":
        st.hazard = !st.hazard;
        break;
      case "wipers":
        st.wipers = (st.wipers + 1) % 3;
        msg = ["Scheibenwischer aus", "Scheibenwischer langsam", "Scheibenwischer schnell"][st.wipers];
        break;
      case "belt":
        st.belt = !st.belt;
        msg = st.belt ? "Angeschnallt" : "Gurt gelöst";
        break;
      case "gear":
        msg = selectGear(st, arg);
        if (!msg && arg !== "P") st.handbrake = false;
        break;
      case "handbrake":
        st.handbrake = !st.handbrake;
        break;
      case "radio": {
        const n = RADIO_STATIONS.length;
        st.radio = arg === "off" ? -1 : st.radio + 1 >= n ? -1 : st.radio + 1;
        this.onEvent?.("radio", st.radio);
        msg = st.radio < 0 ? "Radio aus" : RADIO_STATIONS[st.radio].name;
        break;
      }
      case "cam": {
        const modes = c.cockpit ? ["chase", "cockpit", "hood"] : ["chase", "hood"];
        this.camMode = modes[(modes.indexOf(this.camMode || "chase") + 1) % modes.length];
        this.lookYaw = this.lookPitch = 0;
        msg = { chase: "Kamera: hinter dem Auto", cockpit: "Kamera: Fahrersitz", hood: "Kamera: Motorhaube" }[this.camMode];
        break;
      }
      default:
        return null;
    }
    if (cmd !== "engine" && cmd !== "radio") this.onEvent?.("click");
    this.hudDirty = true;
    return msg;
  }
  carState() {
    const st = this.car?.drive;
    if (!st) return null;
    return { engine: st.engine, gear: gearLabel(st), lights: st.lights, ind: st.ind, hazard: st.hazard, wipers: st.wipers, belt: st.belt, radio: st.radio, handbrake: st.handbrake, cam: this.camMode || "chase", cockpit: !!this.car.cockpit };
  }
  exitCar() {
    if (!this.driving) return;
    // Aussteigen während Fahrstunde/Prüfung = Abbruch
    if (this.lesson) return this.endLesson(false);
    const c = this.car;
    this.driving = false;
    c.speed = 0;
    this.carParked(c);
    const s = Math.sin(c.ry), co = Math.cos(c.ry);
    const w = (c.mesh.userData.wid || 0.9) + 0.9;
    let spot = null;
    for (const [a, b] of [[0, -w], [0, w], [-(c.mesh.userData.len + 1), 0], [c.mesh.userData.len + 1, 0]]) {
      const x = c.x + s * a + co * b, z = c.z + co * a - s * b;
      if (!this.collideCity(x, z, true)) {
        spot = { x, z };
        break;
      }
    }
    spot ||= { x: c.x + co * -w, z: c.z - s * -w };
    this.player.position.set(spot.x, 0, spot.z);
    this.player.rotation.y = c.ry;
    this.player.visible = !this.ghostHidden;
    this.dist = 9;
    this.pitch = 0.42;
  }
  // Beim Aussteigen: P, Handbremse, Motor und Licht aus, Radio aus (wie bei echten Autos)
  carParked(c) {
    const st = c?.drive;
    if (st) {
      Object.assign(st, { speed: 0, gear: "P", handbrake: true, engine: false, lights: 0, ind: 0, wipers: 0, steer: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0, rpm: 0 });
      if (st.radio >= 0) {
        st.radio = -1;
        this.onEvent?.("radio", -1);
      }
      this.applyCarVisuals(c, 0, {});
    }
    this.setCockpitCam(false);
  }
  // ---------------- Fahrschule: Fahrstunde und Praxisprüfung ----------------
  startDrive(cls, exam = false) {
    const C = CLASSES[cls];
    if (!C || !this.player || this.mode !== "city" || this.showcase || this.lesson) return false;
    if (this.driving) this.exitCar();
    this.savedCar = this.car;
    const mesh = makeSchoolVehicle(C.model, this.q.shadows);
    const S = ROUTES.start;
    const car = { spec: { id: "fahrschule", style: C.model, color: "#ffffff", speed: C.speed, accel: C.accel }, mesh, x: S.x, z: S.z, ry: S.ry, speed: 0, odo: 0, trail: [], escort: [] };
    this.equipCar(car);
    car.drive.engine = true;
    this.lookYaw = this.lookPitch = 0;
    this.scene.add(mesh);
    this.car = car;
    this.resetTrail();
    this.placeCar();
    this.driving = true;
    this.player.visible = false;
    this.dist = C.model === "bus" || C.model === "lkw" ? 16 : C.model === "pkw" ? 10.5 : 7.5;
    this.pitch = 0.34;
    this.yaw = car.ry + Math.PI;
    const route = exam ? ROUTES.exam : ROUTES.lesson;
    this.lesson = { cls, exam, route, idx: 0, faults: [], speedT: 0, inCross: null, t0: this.time, hitT: -99, pedT: -99, beltFault: false };
    // goldener Ring am nächsten Kontrollpunkt
    const ring = new Mesh(new CylinderGeometry(3.2, 3.2, 3, 32, 1, true), new MeshBasicMaterial({ color: "#e7c463", transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide, blending: AdditiveBlending }));
    ring.position.set(route[0][0], 1.5, route[0][1]);
    this.scene.add(ring);
    this.lessonMark = ring;
    this.onLesson?.({ type: "start", cls, exam, total: route.length, text: instruction(route, 0) });
    return true;
  }
  lessonFault(text, serious) {
    const Ls = this.lesson;
    Ls.faults.push({ text, serious, t: Math.round(this.time - Ls.t0) });
    this.onLesson?.({ type: "fault", text, serious, faults: Ls.faults.length });
  }
  updateLesson(dt) {
    const Ls = this.lesson;
    const c = this.car;
    if (!Ls || !c) return;
    const cp = Ls.route[Ls.idx];
    if (cp && Math.hypot(c.x - cp[0], c.z - cp[1]) < 6.5) {
      Ls.idx++;
      if (Ls.idx >= Ls.route.length) return this.endLesson(true);
      const n = Ls.route[Ls.idx];
      this.lessonMark.position.set(n[0], 1.5, n[1]);
      this.onLesson?.({ type: "step", idx: Ls.idx, total: Ls.route.length, text: instruction(Ls.route, Ls.idx) });
    }
    // rote Ampel: beim Einfahren in die Kreuzung
    const k = L.CROSSINGS.find((q) => Math.abs(c.x - q.x) < L.ROAD_W / 2 + 0.5 && Math.abs(c.z - q.z) < L.ROAD_W / 2 + 0.5);
    if (k && Ls.inCross !== k) {
      Ls.inCross = k;
      const axis = Math.abs(Math.sin(c.ry)) > 0.7 ? "x" : "z";
      if (L.lightState(axis, this.time) === "red" && Math.abs(c.speed) > 2.5) this.lessonFault("Rote Ampel überfahren", true);
    } else if (!k) Ls.inCross = null;
    // Tempo 50 innerorts (5 km/h Toleranz)
    const kmh = Math.abs(c.speed) * 3.6;
    if (kmh > 55) {
      Ls.speedT += dt;
      if (Ls.speedT > 1.5) {
        this.lessonFault(`Zu schnell: ${Math.round(kmh)} km/h statt 50`, false);
        Ls.speedT = -5;
      }
    } else if (Ls.speedT > 0) Ls.speedT = 0;
    else Ls.speedT = Math.min(0, Ls.speedT + dt);
    // Zusammenstöße und gefährdete Fußgänger
    if (c.lastHit && c.lastHit !== "ped" && this.time - Ls.hitT > 2.5) {
      Ls.hitT = this.time;
      this.lessonFault("Zusammenstoß", true);
    }
    if (c.lastHit === "ped" && this.time - Ls.pedT > 4) {
      Ls.pedT = this.time;
      this.lessonFault("Fußgänger zu spät bemerkt", false);
    }
    // ohne Gurt losgefahren (nur Auto-Klassen, einmal je Fahrt)
    if (!Ls.beltFault && c.drive && c.cockpit && !c.drive.belt && Math.abs(c.speed) * 3.6 > 10) {
      Ls.beltFault = true;
      this.lessonFault("Nicht angeschnallt losgefahren", false);
    }
    if (Ls.exam && this.time - Ls.t0 > 300) this.endLesson(false);
  }
  endLesson(completed) {
    const Ls = this.lesson;
    if (!Ls) return null;
    this.lesson = null;
    const c = this.car;
    if (this.lessonMark) {
      this.scene.remove(this.lessonMark);
      this.lessonMark.geometry.dispose();
      this.lessonMark.material.dispose();
      this.lessonMark = null;
    }
    // Fahrschulfahrzeug weg, eigenes Auto wieder zuweisen, Figur neben das Fahrzeug
    this.driving = false;
    const s = Math.sin(c.ry), co = Math.cos(c.ry);
    const w = (c.mesh.userData.wid || 0.9) + 1;
    this.player.position.set(c.x - co * w, 0, c.z + s * w);
    this.player.rotation.y = c.ry;
    this.player.visible = !this.ghostHidden;
    this.carParked(c);
    disposeCockpit(c.cockpit);
    this.scene.remove(c.mesh);
    disposeTree(c.mesh);
    this.car = this.savedCar || null;
    this.savedCar = null;
    this.dist = 9;
    this.pitch = 0.42;
    const result = { cls: Ls.cls, exam: Ls.exam, completed, faults: Ls.faults, time: Math.round(this.time - Ls.t0) };
    this.onLesson?.({ type: "end", result });
    return result;
  }
  parkHome() {
    if (!this.car || this.lesson) return;
    const was = this.driving;
    Object.assign(this.car, { x: L.HOME_PARK.x, z: L.HOME_PARK.z, ry: L.HOME_PARK.ry, speed: 0 });
    this.resetTrail();
    this.placeCar();
    if (was) this.exitCar();
  }
  carPose() {
    // während der Fahrstunde zählt das eigene (geparkte) Auto
    const c = this.lesson ? this.savedCar : this.car;
    return c ? { x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, ry: Math.round(c.ry * 100) / 100 } : null;
  }
  carBlocked(x, z, ry) {
    const c = this.car;
    const s = Math.sin(ry), co = Math.cos(ry);
    const Ln = c.mesh.userData.len - 0.15, W = c.mesh.userData.wid - 0.1;
    for (const [a, b] of [[Ln, W], [Ln, -W], [-Ln, W], [-Ln, -W], [Ln, 0], [-Ln, 0], [0, W], [0, -W]]) {
      const px = x + s * a + co * b, pz = z + co * a - s * b;
      if (this.collideCity(px, pz, false, true)) return "wall";
      if (this.traffic.blocks(px, pz, 0.1)) return "wall";
    }
    // Fußgänger: anhalten statt überfahren
    const fx = x + s * (Ln + 0.8), fz = z + co * (Ln + 0.8);
    const bx = x - s * (Ln + 0.8), bz = z - co * (Ln + 0.8);
    const hitP = (m) => m.visible && (Math.hypot(m.position.x - fx, m.position.z - fz) < 1.2 || Math.hypot(m.position.x - bx, m.position.z - bz) < 1.2);
    for (const n of this.npcs.values()) if (hitP(n.mesh)) return "ped";
    for (const n of this.crowd) if (hitP(n.mesh)) return "ped";
    return false;
  }
  updateCar(dt, input) {
    const c = this.car;
    const st = c.drive;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    // Pedale (Handy), Tasten W/S, oder Joystick hoch/runter als Ersatz
    const ky = input.ky || 0, jy = input.jy || 0;
    const usePedals = (input.pgas || 0) > 0 || (input.pbrake || 0) > 0;
    const gas = clamp(Math.max(input.pgas || 0, ky > 0 ? ky : 0, !usePedals && jy > 0.12 ? (jy - 0.12) / 0.88 : 0), 0, 1);
    const brake = clamp(Math.max(input.pbrake || 0, ky < 0 ? -ky : 0, !usePedals && jy < -0.12 ? (-jy - 0.12) / 0.88 : 0), 0, 1);
    const steer = clamp(input.kx || input.jx || 0, -1, 1);
    if (st.engine) {
      // Wählhebel in P: Gas legt D ein, längeres Bremsen R – die elektrische Parkbremse löst sich selbst
      if (st.gear === "P" || st.gear === "N") {
        if (gas > 0.1) {
          st.gear = "D";
          st.auto = 1;
          st.handbrake = false;
          this.hudDirty = true;
        } else if (brake > 0.2) {
          st.pHold = (st.pHold || 0) + dt;
          if (st.pHold > 0.45) {
            st.gear = "R";
            st.handbrake = false;
            st.pHold = 0;
            this.hudDirty = true;
          }
        } else st.pHold = 0;
      } else if (st.handbrake && (gas > 0.1 || brake > 0.1)) st.handbrake = false;
    }
    const gearBefore = st.gear;
    // Tank leer: kein Vortrieb mehr, das Auto rollt aus
    const dry = c.fuel != null && c.fuel <= 0 && !this.lesson;
    if (dry && !this.fuelEmpty) {
      this.fuelEmpty = true;
      this.hudDirty = true;
      this.onEvent?.("fuelEmpty");
    }
    const r = stepDrive(st, { gas: dry ? 0 : gas, brake, steer, handbrake: !!input.handbrake }, dt);
    if (st.gear !== gearBefore) this.hudDirty = true;
    c.speed = st.speed;
    const nry = c.ry + r.turn;
    const nx = c.x + Math.sin(nry) * r.dist, nz = c.z + Math.cos(nry) * r.dist;
    const hit = r.dist !== 0 ? this.carBlocked(nx, nz, nry) : false;
    c.lastHit = hit;
    if (hit === "ped") {
      // vor Fußgängern sanft anhalten
      st.speed = c.speed = 0;
    } else if (hit) {
      if (Math.abs(st.speed) > 7) this.onEvent?.("crash");
      st.speed = c.speed = -st.speed * 0.2;
    } else if (r.dist !== 0) {
      const d = Math.abs(r.dist);
      c.x = nx;
      c.z = nz;
      c.ry = nry;
      c.odo += d;
      if (!this.lesson) {
        this.carKm += d / 1000;
        if (c.fuel != null) c.fuel = Math.max(0, c.fuel - d * (c.spec.fuelPerM || 0));
      }
      const last = c.trail[c.trail.length - 1];
      if (c.odo - last.s > 0.5) {
        c.trail.push({ x: c.x, z: c.z, ry: c.ry, s: c.odo });
        if (c.trail.length > 120) c.trail.shift();
      }
    } else if (r.turn && Math.abs(st.speed) > 0.01) c.ry = nry;
    // Gurtwarnung: ab 15 km/h ohne Gurt alle 2 s ein Gong, höchstens 30 s lang
    if (st.engine && !st.belt && Math.abs(st.speed) * 3.6 > 15 && c.cockpit) {
      c.beltT += dt;
      if (c.beltT < 30 && Math.floor(c.beltT / 2) !== Math.floor((c.beltT - dt) / 2)) this.onEvent?.("chime");
    } else if (st.belt) c.beltT = 0;
    this.checkCameras(c, st);
    this.placeCar();
    this.applyCarVisuals(c, dt, { gas, brake });
    this.player.position.set(c.x, 0, c.z);
    this.player.rotation.y = c.ry;
    // Kamera hinter dem Auto, solange nicht von Hand gedreht wird
    if (this.manualCam <= 0) this.yaw = angleLerp(this.yaw, c.ry + Math.PI, Math.min(1, dt * 2.4));
  }
  // Blitzer: einmal je Vorbeifahrt messen, über Tempo 50 (+3 km/h Toleranz) blitzt es
  checkCameras(c, st) {
    if (this.lesson || c.spec.lease) return;
    const hit = (c.camHit ||= {});
    for (const cam of CAMERAS) {
      const d = Math.hypot(cam.x - c.x, cam.z - c.z);
      if (d < 8 && !hit[cam.id]) {
        hit[cam.id] = true;
        const kmh = Math.abs(st.speed) * 3.6;
        if (kmh > SPEED_LIMIT + 3) {
          this.city.station?.flashCam?.(cam.id);
          this.onEvent?.("blitz", { cam, kmh });
        }
      } else if (d > 16 && hit[cam.id]) hit[cam.id] = false;
    }
  }
  // Räder, Karosserie, Lichter, Blinker, Wischer, Lenkrad und Anzeigen
  applyCarVisuals(c, dt, inp) {
    const st = c.drive, u = c.mesh.userData;
    if (!st) return;
    for (const w of u.wheels || []) {
      w.spin.rotation.x = st.wheelRot;
      if (w.front) w.steer.rotation.y = -st.steer;
    }
    if (u.body) {
      u.body.rotation.z = st.roll;
      u.body.rotation.x = st.pitch;
    }
    const night = this.light?.night || 0;
    // Blinker: 1,5 Hz mit Relais-Ticken
    c.blinkT = (c.blinkT || 0) + dt;
    const blinking = st.ind !== 0 || st.hazard;
    const phase = blinking && c.blinkT % 0.7 < 0.37;
    if (blinking && phase !== c.lastPhase && this.driving) this.onEvent?.("blink");
    c.lastPhase = phase;
    if (!blinking) c.blinkT = 0;
    for (const b of u.blink?.l || []) b.visible = phase && (st.ind > 0 || st.hazard);
    for (const b of u.blink?.r || []) b.visible = phase && (st.ind < 0 || st.hazard);
    // Brems-, Rück- und Scheinwerfer
    if (u.tail?.emissiveIntensity !== undefined) u.tail.emissiveIntensity = st.brakeOn && st.engine ? 3.2 : st.lights ? 1.1 : 0.2;
    if (u.head?.emissiveIntensity !== undefined) u.head.emissiveIntensity = st.lights === 2 ? 3.6 : st.lights ? 2.6 : st.engine ? 0.9 : 0.12;
    for (const rv of u.reverse || []) rv.visible = st.engine && st.gear === "R";
    const pool = c.cockpit?.userData.pool;
    if (pool) {
      const on = st.engine && st.lights > 0 && night > 0.08;
      pool.visible = on;
      if (on) {
        pool.material.opacity = (st.lights === 2 ? 0.62 : 0.42) * Math.min(1, night * 1.4);
        pool.scale.set(1, st.lights === 2 ? 1.35 : 1, 1);
        pool.position.z = (u.len || 2.3) + (st.lights === 2 ? 6.6 : 5.2);
      }
    }
    // Scheibenwischer: hin und her, schnell oder mit Pause
    if (u.wipers?.length) {
      let a = 0;
      if (st.wipers && st.engine) {
        c.wipeT += dt * (st.wipers === 2 ? 1.6 : 0.9);
        const cyc = c.wipeT % (st.wipers === 2 ? 1 : 2.2);
        a = cyc < 1 ? Math.sin(Math.PI * cyc) * 1.45 : 0;
      } else c.wipeT = 0;
      for (const w of u.wipers) w.rotation.y = 0.06 + a;
    }
    if (c.cockpit) {
      const wp = this.wp && L.byId[this.wp.target];
      let target = null;
      if (wp) {
        const dd = L.door(wp);
        target = { x: dd.x, z: dd.z, name: wp.name, dist: Math.round(Math.hypot(dd.x - c.x, dd.z - c.z) / 10) * 10 };
      }
      updateCockpit(c.cockpit, st, {
        clock: fmtClock(this.hours || 0),
        temp: this.fx?.weather === "schnee" ? -2 : this.fx?.weather === "regen" || this.fx?.weather === "gewitter" ? 11 : 19,
        odo: (c.spec.km || 0) + c.odo / 1000,
        fuel: c.fuel,
        x: c.x,
        z: c.z,
        ry: c.ry,
        colliders: this.colliders,
        target,
        radio: st.radio >= 0 ? RADIO_STATIONS[st.radio].name : null,
        blinkPhase: phase,
        night,
        input: inp,
        view: this.camMode || "chase",
        seated: this.driving && this.car === c,
      }, dt);
    }
  }
  // ---------------- Admin: Ghost, Zuschauen, Teleport, Freeze ----------------
  setGhost(on) {
    on = !!on;
    if (on === this.ghost || !this.player) return;
    this.ghost = on;
    this.player.traverse((o) => {
      if (!o.isMesh && !o.isSprite) return;
      if (on) {
        o.userData.ghostOrig = o.material;
        const m = Array.isArray(o.material) ? o.material.map((x) => x.clone()) : o.material.clone();
        for (const x of Array.isArray(m) ? m : [m]) {
          x.transparent = true;
          x.opacity = 0.32;
          x.depthWrite = false;
        }
        o.material = m;
      } else if (o.userData.ghostOrig) {
        for (const x of Array.isArray(o.material) ? o.material : [o.material]) x.dispose();
        o.material = o.userData.ghostOrig;
        delete o.userData.ghostOrig;
      }
    });
  }
  spectate(id) {
    this.spectating = id || null;
    this.snapCamera();
  }
  spectateMesh() {
    if (!this.spectating) return null;
    return this.npcs.get(this.spectating)?.mesh || this.remotes.get(this.spectating)?.mesh || null;
  }
  teleport(x, z, ry) {
    if (this.mode === "interior") this.exit();
    if (this.driving && this.car) {
      Object.assign(this.car, { x, z, speed: 0, ry: ry ?? this.car.ry });
      this.resetTrail();
      this.placeCar();
    }
    let px = x, pz = z;
    if (!this.ghost && this.collideCity(px, pz)) {
      outer: for (let r = 1; r < 8; r += 1) for (let a = 0; a < 8; a++) {
        const tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r;
        if (!this.collideCity(tx, tz)) {
          px = tx;
          pz = tz;
          break outer;
        }
      }
    }
    this.player.position.set(px, 0, pz);
    if (ry != null) {
      this.player.rotation.y = ry;
      this.yaw = ry + Math.PI;
    }
    this.snapCamera();
  }
  setNpcFlags({ hidden = [], frozen = [] } = {}) {
    this.hiddenNpc = new Set(hidden);
    this.frozenNpc = new Set(frozen);
  }
  setEffects(e) {
    this.fx?.setEffects(e);
    // Ultra: jeden Spieltag ein anderer echter Himmel, passend zum Wetter
    if (this.q.ultra) this.sky.ultraDay?.(e.day ?? 0, e.weather || "klar");
    if (this.city.groundMat) this.city.groundMat.color.set(e.weather === "schnee" ? "#eef2f5" : "#ffffff");
    this.city.blackout = !!e.blackout;
    this.city.wetTarget = e.weather === "regen" || e.weather === "gewitter" ? 1 : 0;
    REAL.rain = !!this.city.wetTarget; // Passanten spannen Schirme auf
  }
  setRally(r) {
    this.fx?.setRally(r);
  }
  rallyReact(kind) {
    this.fx?.react(kind);
  }

  // ---------------- Kollision ----------------
  collideCity(x, z, cars = true, ignoreCar = false) {
    if (Math.abs(x) > L.HALF - 1 || Math.abs(z) > L.HALF - 1) return true;
    for (const c of this.city.colliders) if (x > c.minX - R_CHAR && x < c.maxX + R_CHAR && z > c.minZ - R_CHAR && z < c.maxZ + R_CHAR) return true;
    const st = this.fx?.colliderRally;
    if (st && this.fx.layers.rally?.children.length && x > st.minX - R_CHAR && x < st.maxX + R_CHAR && z > st.minZ - R_CHAR && z < st.maxZ + R_CHAR) return true;
    if (!ignoreCar && this.car && !this.driving) for (const v of [this.car, ...(this.car.escort || [])]) if (this.boxHit(v.mesh, x, z, R_CHAR)) return true;
    if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 0.2) return true;
    // Hecken und Zäune an den Gehwegen (courtyards.js) – mit Lücken als Durchgang
    for (const c of this.city.hedgeBoxes || []) if (x > c.minX - R_CHAR && x < c.maxX + R_CHAR && z > c.minZ - R_CHAR && z < c.maxZ + R_CHAR) return true;
    for (const t of this.city.treePts || []) if (Math.abs(t[0] - x) < 0.8 && Math.abs(t[1] - z) < 0.8 && Math.hypot(t[0] - x, t[1] - z) < 0.35 * t[2] + R_CHAR) return true;
    return cars && this.traffic.blocks(x, z, R_CHAR);
  }
  // nächste freie Stelle in Ringen um (x, z) suchen (bevorzugt nahe am Ausgangspunkt)
  freeSpot(x, z, blocked, maxR = 4) {
    if (!blocked(x, z)) return [x, z];
    for (let r = 0.15; r <= maxR; r += 0.15) {
      const n = Math.max(8, Math.round(r * 14));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
        if (!blocked(px, pz)) return [px, pz];
      }
    }
    return null;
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
    this.lastDt = dt;
    if (dt > 0) this.fpsAvg += (Math.min(120, 1 / dt) - this.fpsAvg) * 0.03;
    this.adaptResolution(dt);
    // in der Stadt läuft die Uhr bis in die Nacht weiter (kein Sprung auf 0 Uhr), im Titelbild endlos
    this.hours = this.showcase ? (this.hours + dt * this.clockRate) % 24 : Math.min(30, this.hours + dt * this.clockRate);
    if (this.showcase) {
      this.updateShowcase(dt);
      return;
    }
    const inside = this.mode === "interior";
    if (input.yawDelta || input.pitchDelta) this.manualCam = 2;
    this.manualCam -= dt;
    if (this.driving && this.camMode && this.camMode !== "chase") {
      // im Auto: Kopf drehen (umschauen), lässt man los, schaut man wieder nach vorn
      this.lookYaw = Math.max(-1.9, Math.min(1.9, (this.lookYaw || 0) - input.yawDelta));
      this.lookPitch = Math.max(-0.75, Math.min(0.5, (this.lookPitch || 0) - input.pitchDelta));
      if (this.manualCam <= 0) {
        const k = Math.exp(-dt * 2.6);
        this.lookYaw *= k;
        this.lookPitch *= k;
      }
    } else {
      this.yaw -= input.yawDelta;
      this.pitch = Math.max(inside ? 0.35 : 0.1, Math.min(inside ? 1.3 : 1.2, this.pitch + input.pitchDelta));
      this.dist = Math.max(this.driving ? 5 : 1.6, Math.min(inside ? 11 : 20, this.dist + input.zoomDelta));
    }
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
    this.moving = !this.driving && len > 0.08;
    this.running = !!(input.run || input.jrun);
    if (this.driving) this.updateCar(dt, input);
    if (this.lesson) this.updateLesson(dt);
    // Sicherheitsnetz: steht die Figur in einem Hindernis (Möbel, Teleport, Raumwechsel),
    // wird sie sofort auf die nächste freie Bodenfläche gesetzt – nie mehr festsitzen
    const onStage = !inside && this.fx?.layers.rally?.children.length && Math.abs(p.x - L.RALLY.x) < 2.6 && Math.abs(p.z - L.RALLY.z) < 1.6;
    if (!this.driving && !(this.ghost && !inside) && !onStage) {
      const blocked = inside ? (x, z) => this.collideRoom(x, z) : (x, z) => this.collideCity(x, z, false, false);
      if (blocked(p.x, p.z)) {
        const f = this.freeSpot(p.x, p.z, blocked);
        if (f) p.set(f[0], p.y, f[1]);
      }
    }
    if (!this.driving && !this.lesson && this.moving) {
      this.player.userData.sit = false;
      const sp = (this.running ? RUN : WALK) * (inside ? 0.7 : 1) * Math.min(1, len) * dt;
      const hit = this.ghost && !inside ? () => false : inside ? (x, z) => this.collideRoom(x, z) : (() => {
        const stuck = this.traffic.blocks(p.x, p.z, R_CHAR);
        return (x, z) => this.collideCity(x, z, !stuck);
      })();
      const nx = p.x + mx * sp, nz = p.z + mz * sp;
      const ox = p.x, oz = p.z;
      if (!hit(nx, p.z)) p.x = nx;
      if (!hit(p.x, nz)) p.z = nz;
      this.stepDist = (this.stepDist || 0) + Math.hypot(p.x - ox, p.z - oz);
      const stride = (this.running ? 0.95 : 0.68) * (this.player.scale?.y || 1);
      if (this.stepDist > stride) {
        this.stepDist = 0;
        this.onEvent?.(inside ? "stepWood" : "step");
      }
      this.player.rotation.y = angleLerp(this.player.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 12));
    }
    // Handy offen: die eigene Figur schaut im Stehen aufs Handy
    this.phoneT = (this.phoneT || 0) - dt;
    if (this.phoneT <= 0) {
      this.phoneT = 0.3;
      this.player.userData.phone = typeof document !== "undefined" && !!document.getElementById("phone");
    }
    if (!this.driving) animateHumanoid(this.player, this.moving ? (this.running ? 2 : 1) : 0, dt);
    // Wahlkampf-Bühne ist begehbar (0,7 m hoch)
    if (!inside && !this.driving) {
      const st = L.RALLY;
      const onStage = this.fx?.layers.rally?.children.length && Math.abs(p.x - st.x) < 2.5 && Math.abs(p.z - st.z) < 1.5;
      p.y = onStage ? 0.7 : 0;
    } else if (inside) p.y = 0;

    // Welt läuft auch weiter, während man drinnen ist
    for (const n of this.npcs.values()) this.stepWalker(n, dt);
    for (const n of this.crowd) this.stepWalker(n, dt);
    this.updateRemotes(dt);
    const peds = inside ? [] : this.driving ? [] : [p];
    // Die KI-Autos bremsen auch vor dem eigenen Auto (vorne und hinten)
    if (this.car && !inside) {
      const c = this.car, s = Math.sin(c.ry), co = Math.cos(c.ry), l = c.mesh.userData.len;
      peds.push({ x: c.x + s * l, z: c.z + co * l }, { x: c.x, z: c.z }, { x: c.x - s * l, z: c.z - co * l });
    }
    for (const n of this.npcs.values()) if (n.mesh.visible) peds.push(n.mesh.position);
    for (const n of this.crowd) if (n.mesh.visible) peds.push(n.mesh.position);
    this.light = this.applyLight();
    if (inside) this.roomDaylight(this.light.night);
    this.traffic.update(dt, peds, this.light.night, this.time);
    this.city.hours = this.hours; // Fassadenuhren zeigen die Spielzeit
    this.city.camPos = this.camera.position; // für die Spiegelungen der Laternen auf nasser Fahrbahn
    this.city.update(dt, this.time, this.light.night, this.sky);
    this.pigeons?.update(dt, peds, this.light.night);
    if (this.fx && !inside) this.fx.update(dt, this.time, this.camera, this.light.night);
    this.ultraPeople?.update(dt);
    this.ultraProps?.update(dt);
    if (this.car) for (const e of this.car.escort) flashLights(e.mesh, this.time, this.light.night);

    if (inside) this.updateRoom(dt);
    if (this.shift) this.updateShift(dt);
    this.updateCompanions(dt);
    this.animateWaypoint();
    this.updateCamera(dt);
  }
  // ---------------- Schicht vor Ort ----------------
  // Aufgaben an echten Plätzen im Raum: hinlaufen, Aktion drücken, kurz anpacken (die Figur
  // arbeitet sichtbar), bei Trage-Aufgaben eine Kiste vor der Brust zum Ziel bringen.
  // Bewegt man sich während der Arbeit, beginnt die Aufgabe von vorn.
  startShift(plan, cb) {
    if (this.mode !== "interior" || !this.room || !this.player) return false;
    const pts = this.room.points;
    const ptPos = (id) => {
      const q = pts.find((x) => x.id === id);
      return q ? [q.x, q.z] : null;
    };
    let tasks = plan.tasks.map((t) => ({ ...t }));
    if (!tasks.length) {
      const verbs = ["Arbeitsplatz vorbereiten", "Unterlagen sortieren", "Besprechung", "Aufgabe erledigen"];
      tasks = pts.filter((q) => !q.exit && q.kind !== "ticket").slice(0, 4).map((q, k) => ({ label: `${verbs[k % 4]} · ${q.label}`, pt: q.id, hold: 3 }));
    }
    const blocked = (x, z) => this.collideRoom(x, z);
    const spot = (pt, at) => {
      const raw = (pt && ptPos(pt)) || at || [0, 0];
      return this.freeSpot(raw[0], raw[1], blocked) || raw;
    };
    this.shift = { tasks: tasks.map((t) => ({ ...t, a: spot(t.pt, t.at), b: t.carry ? spot(t.toPt, t.to) : null })), i: 0, stage: 0, prog: 0, working: false, near: false, cb, tick: 0 };
    if (!this.shiftMark) {
      const g = new Group();
      const ring = new Mesh(new RingGeometry(0.42, 0.56, 40), new MeshBasicMaterial({ color: "#7cf0b0", transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      const beam = new Mesh(new CylinderGeometry(0.05, 0.05, 1.6, 10, 1, true), new MeshBasicMaterial({ color: "#7cf0b0", transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending }));
      beam.position.y = 0.8;
      g.add(ring, beam);
      g.userData.ring = ring;
      this.shiftMark = g;
    }
    (this.iscene || this.scene).add(this.shiftMark);
    this.shiftReport(true);
    return true;
  }
  shiftTarget() {
    const S = this.shift;
    const t = S.tasks[S.i];
    return S.stage ? t.b : t.a;
  }
  // Aktion-Knopf während der Schicht: am Ziel anpacken
  shiftAction() {
    const S = this.shift;
    if (!S || S.working) return !!S;
    const [x, z] = this.shiftTarget();
    const p = this.player.position;
    if (Math.hypot(p.x - x, p.z - z) > 1.35) return false;
    S.working = true;
    S.prog = 0;
    const t = S.tasks[S.i];
    if (t.sit && !S.stage) {
      // Platz nehmen: genau auf den Stuhl, Blick zur Tafel bzw. nach vorn
      p.set(x, 0, z);
      this.player.rotation.y = t.ry ?? this.player.rotation.y;
      this.player.userData.sit = true;
    } else this.player.rotation.y = t.ry ?? (Math.atan2(x - p.x, z - p.z) || this.player.rotation.y);
    // Aufgabenblatt (Schule): erst nach dem Abgeben geht es weiter
    if (t.quiz && !S.stage) {
      S.waitQuiz = true;
      S.cb?.({ quiz: t.quiz, i: S.i });
    }
    this.shiftReport(true);
    return true;
  }
  // Ergebnis des Aufgabenblatts übernehmen (zählt für die ganze Stunde)
  shiftQuizDone(res) {
    const S = this.shift;
    if (!S || !S.waitQuiz) return;
    S.waitQuiz = false;
    if (res) {
      const a = S.quizRes;
      if (!a) S.quizRes = { ...res, byFach: { ...(res.byFach || {}) } };
      else {
        a.correct += res.correct;
        a.total += res.total;
        for (const [f, [c, n]] of Object.entries(res.byFach || {})) {
          const o = a.byFach[f] || [0, 0];
          a.byFach[f] = [o[0] + c, o[1] + n];
        }
      }
    }
    S.prog = 1;
  }
  cancelShift() {
    if (!this.shift) return;
    this.shift = null;
    this.shiftMark?.removeFromParent();
    this.setShiftCarry(false);
    if (this.player) {
      this.player.userData.work = false;
      this.player.userData.sit = false;
    }
  }
  // Kiste vor der Brust (Trage-Aufgaben)
  setShiftCarry(on) {
    const u = this.player?.userData;
    if (!u) return;
    u.carry = on;
    if (on && !this.carryBox) {
      const box = new Mesh(new BoxGeometry(0.42, 0.26, 0.3), new MeshStandardMaterial({ color: "#b38a5a", roughness: 0.85 }));
      box.castShadow = this.q.shadows;
      this.carryBox = box;
    }
    if (on) {
      this.carryBox.position.set(0, 1.02, 0.32);
      this.player.add(this.carryBox);
    } else this.carryBox?.removeFromParent();
  }
  updateShift(dt) {
    const S = this.shift;
    if (this.mode !== "interior") return;
    const t = S.tasks[S.i];
    const [x, z] = this.shiftTarget();
    const p = this.player.position;
    S.near = Math.hypot(p.x - x, p.z - z) < 1.35;
    if (S.working && S.waitQuiz) {
      // Aufgabenblatt ist offen: Figur bleibt am Platz
    } else if (S.working) {
      if (this.moving || !S.near) {
        S.working = false;
        S.prog = 0;
        this.player.userData.sit = false;
      } else {
        S.prog += dt / (S.stage ? 1.2 : t.hold || 2);
        if (S.prog >= 1) {
          if (t.doneMsg && !(t.carry && S.stage === 0)) S.cb?.({ msg: t.doneMsg });
          if (t.carry && S.stage === 0) {
            S.stage = 1;
            this.setShiftCarry(true);
          } else {
            if (S.stage === 1) this.setShiftCarry(false);
            S.stage = 0;
            S.i++;
          }
          S.prog = 0;
          S.working = false;
          // sitzen bleiben, wenn die nächste Aufgabe am selben Platz ist (mitschreiben, Prüfung)
          const nx = S.tasks[S.i];
          if (!(nx && nx.sit && t.sit && nx.a[0] === t.a[0] && nx.a[1] === t.a[1])) this.player.userData.sit = false;
          this.onEvent?.("coin");
          if (S.i >= S.tasks.length) {
            const cb = S.cb;
            const quiz = S.quizRes || null;
            this.cancelShift();
            cb?.({ done: true, quiz });
            return;
          }
          this.shiftReport(true);
        }
      }
    }
    this.player.userData.work = S.working && !this.player.userData.sit;
    const [mx2, mz2] = this.shiftTarget();
    this.shiftMark.position.set(mx2, 0, mz2);
    const pulse = 1 + Math.sin(this.time * 4) * 0.08;
    this.shiftMark.userData.ring.scale.setScalar(S.near ? 1.15 : pulse);
    S.tick += dt;
    if (S.tick > 0.12) this.shiftReport();
  }
  shiftReport(force) {
    const S = this.shift;
    if (!S) return;
    S.tick = 0;
    const t = S.tasks[S.i];
    S.cb?.({ i: S.i, n: S.tasks.length, label: S.stage ? t.carry : t.label, stage: S.stage, prog: S.prog, working: S.working, near: S.near, carrying: S.stage === 1, force });
  }
  // ---------------- Begleiter: Hund und Leibwächter folgen der Figur ----------------
  // Einkaufswagen vor der Figur (im Laden, solange Ware darin liegt); n = Anzahl Artikel
  setCartItems(n) {
    const want = n > 0 && this.mode === "interior";
    if (!want) {
      if (this.cartMesh) {
        this.player.userData.push = false;
        this.cartMesh.removeFromParent();
        this.cartMesh.traverse((o) => o.geometry?.dispose());
        this.cartMesh = null;
      }
      return;
    }
    if (!this.cartMesh) {
      const g = new Group();
      const steel = new MeshStandardMaterial({ color: "#b9c0c8", metalness: 0.85, roughness: 0.3 });
      const grip = new MeshStandardMaterial({ color: "#c8352b", roughness: 0.6 });
      const dark = new MeshStandardMaterial({ color: "#222428", roughness: 0.7 });
      const bar = (len, x, y, z, rx = 0, rz = 0) => {
        const m = new Mesh(new CylinderGeometry(0.012, 0.012, len, 6), steel);
        m.position.set(x, y, z);
        m.rotation.set(rx, 0, rz);
        g.add(m);
      };
      // Korb: Drahtrahmen (Kanten und Streben), leicht trapezförmig
      const W = 0.5, D = 0.8, H = 0.42, y0 = 0.42;
      for (const sx of [-1, 1]) {
        bar(D, (sx * W) / 2, y0, 0, Math.PI / 2);
        bar(D, (sx * W) / 2, y0 + H, 0, Math.PI / 2);
        for (let i = 0; i <= 4; i++) bar(H, (sx * W) / 2, y0 + H / 2, -D / 2 + (i * D) / 4);
      }
      for (const sz of [-1, 1]) {
        bar(W, 0, y0, (sz * D) / 2, 0, Math.PI / 2);
        bar(W, 0, y0 + H, (sz * D) / 2, 0, Math.PI / 2);
        for (let i = 1; i < 4; i++) bar(H, -W / 2 + (i * W) / 4, y0 + H / 2, (sz * D) / 2);
      }
      // Griff (rot) zur Figur hin, Gestell und vier Rollen
      const handle = new Mesh(new CylinderGeometry(0.02, 0.02, W + 0.04, 8), grip);
      handle.rotation.z = Math.PI / 2;
      handle.position.set(0, y0 + H + 0.12, -D / 2 - 0.12);
      g.add(handle);
      bar(0.2, -W / 2, y0 + H + 0.05, -D / 2 - 0.06, -0.9);
      bar(0.2, W / 2, y0 + H + 0.05, -D / 2 - 0.06, -0.9);
      for (const sx of [-1, 1]) {
        bar(y0, (sx * W) / 2.4, y0 / 2, -D / 2 + 0.05);
        bar(y0, (sx * W) / 2.4, y0 / 2, D / 2 - 0.05);
        for (const sz of [-1, 1]) {
          const wh = new Mesh(new CylinderGeometry(0.045, 0.045, 0.03, 10), dark);
          wh.rotation.z = Math.PI / 2;
          wh.position.set((sx * W) / 2.4, 0.045, (sz * (D / 2 - 0.05)));
          g.add(wh);
        }
      }
      // Waren im Korb (bunte Packungen), je nach Anzahl sichtbar
      const colors = ["#c0392b", "#27ae60", "#f1c40f", "#2980b9", "#e67e22", "#ecf0f1", "#8e44ad", "#d35400"];
      g.userData.items = [];
      for (let i = 0; i < 12; i++) {
        const it = new Mesh(new CylinderGeometry(0.05, 0.05, 0.16, 6), new MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.6 }));
        if (i % 3 === 1) it.scale.set(1.6, 0.8, 1.1);
        it.position.set(-0.15 + (i % 3) * 0.15, y0 + 0.1 + Math.floor(i / 6) * 0.15, -0.25 + (Math.floor(i / 3) % 2) * 0.3 + (i >= 6 ? 0.12 : 0));
        it.rotation.y = i * 0.7;
        it.visible = false;
        g.add(it);
        g.userData.items.push(it);
      }
      // Griff in Handhöhe direkt vor der Figur (die Arme greifen ihn beim Schieben)
      g.position.set(0, 0, 0.78);
      this.player.add(g);
      this.cartMesh = g;
      this.player.userData.push = true;
    }
    this.cartMesh.userData.items.forEach((it, i) => (it.visible = i < Math.min(12, n)));
  }
  setCompanions({ pet = null, guards = false } = {}) {
    if (!this.player || this.showcase) return;
    const want = pet ? pet.kind : null;
    if ((this.dog?.kind || null) !== want) {
      if (this.dog) {
        this.scene.remove(this.dog.mesh);
        disposeTree(this.dog.mesh);
        this.dog = null;
      }
      if (want === "hund") {
        const mesh = makeDog(this.q.shadows);
        const p = this.player.position;
        mesh.position.set(p.x - 1, 0, p.z - 1);
        this.scene.add(mesh);
        this.dog = { kind: "hund", mesh, phase: 0 };
      }
    }
    if (!!this.guards !== !!guards) {
      for (const gd of this.guards || []) {
        this.scene.remove(gd.mesh);
        disposeHumanoid(gd.mesh);
      }
      this.guards = null;
      if (guards) {
        this.guards = [-1, 1].map((side, i) => {
          const mesh = makeHumanoid({ id: "leibwache" + i, look: { ...lookFor("leibwache" + (i + 3)), gender: "m", alter: 36 + i * 5 }, rank: 6, accent: "#79a3f3", shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
          const p = this.player.position;
          mesh.position.set(p.x + side * 1.4, 0, p.z - 1.6);
          this.scene.add(mesh);
          return { mesh, side, back: 1.7 };
        });
      }
    }
  }
  updateCompanions(dt) {
    const inside = this.mode === "interior";
    const p = this.player.position, ry = this.player.rotation.y;
    const s = Math.sin(ry), c = Math.cos(ry);
    const follow = (mesh, ox, back, speedMax) => {
      const tx = p.x - s * back + c * ox, tz = p.z - c * back - s * ox;
      const dx = tx - mesh.position.x, dz = tz - mesh.position.z;
      const d = Math.hypot(dx, dz);
      // zu weit weg (Schnellreise, Fahrt): direkt neben die Figur setzen
      if (d > 18) {
        mesh.position.set(tx, 0, tz);
        return 0;
      }
      const v = d > 0.35 ? Math.min(speedMax, d * 2.6) : 0;
      if (v > 0) {
        mesh.position.x += (dx / d) * v * dt;
        mesh.position.z += (dz / d) * v * dt;
        mesh.rotation.y = angleLerp(mesh.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 8));
      } else mesh.rotation.y = angleLerp(mesh.rotation.y, ry, Math.min(1, dt * 3));
      return v;
    };
    if (this.dog) {
      const D = this.dog;
      D.mesh.visible = !inside && !this.driving && !this.fly;
      if (D.mesh.visible) {
        const v = follow(D.mesh, 0.75, 1.1, 7.5);
        D.phase += dt * (4 + v * 2.2);
        const sw = v > 0.2 ? Math.sin(D.phase) * 0.55 : 0;
        const L = D.mesh.userData.legs;
        L[0].rotation.x = sw;
        L[1].rotation.x = -sw;
        L[2].rotation.x = -sw;
        L[3].rotation.x = sw;
        D.mesh.userData.tail.rotation.z = Math.sin(this.time * (v > 0.2 ? 8 : 12)) * 0.5;
        D.mesh.userData.body.position.y = 0.42 + (v > 0.2 ? Math.abs(Math.sin(D.phase)) * 0.03 : 0);
      }
    }
    for (const gd of this.guards || []) {
      gd.mesh.visible = !inside && !this.driving && !this.fly;
      if (!gd.mesh.visible) continue;
      const v = follow(gd.mesh, gd.side * 1.25, gd.back, 7);
      animateHumanoid(gd.mesh, v > 3.5 ? 2 : v > 0.3 ? 1 : 0, dt);
    }
  }
  // ---------------- Selfie-Modus: Kamera vor dem Gesicht ----------------
  setSelfie(on) {
    if (on && (this.mode !== "city" || this.driving || !this.player)) return false;
    this.selfie = on ? { yaw0: this.yaw } : null;
    if (!on) this.camSnap = true;
    return true;
  }
  updateSelfie() {
    const p = this.player.position;
    const a = this.player.rotation.y + (this.yaw - this.selfie.yaw0) * 0.8;
    const h = 1.5 * (this.player.scale?.y || 1);
    this.camera.position.set(p.x + Math.sin(a) * 1.75, h + 0.12, p.z + Math.cos(a) * 1.75);
    this.camera.lookAt(p.x, h - 0.05, p.z);
  }
  snapshot(type = "image/jpeg") {
    this.render();
    try {
      return this.renderer.domElement.toDataURL(type, 0.9);
    } catch {
      return null;
    }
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
  // Prolog: Kameraflug über Kesselbach, endet hinter der eigenen Figur
  startFlyover(dur = 11) {
    if (this.showcase || !this.player) return false;
    this.fly = { t: 0, dur, a0: Math.atan2(this.player.position.z, this.player.position.x) + 2.2 };
    return true;
  }
  skipFlyover() {
    if (!this.fly) return;
    this.fly.t = this.fly.dur;
  }
  updateFly(dt) {
    const F = this.fly;
    F.t += dt;
    const u = Math.min(1, F.t / F.dur);
    const p = this.player.position;
    const orbit = (v) => {
      const a = F.a0 + v * 2.6;
      const r = 92 - v * 34;
      return new Vector3(Math.cos(a) * r, 54 - v * 22, Math.sin(a) * r);
    };
    const cut = 0.7;
    if (u < cut) {
      this.camera.position.copy(orbit(u));
      this.camera.lookAt(p.x * u * 0.6, 3, p.z * u * 0.6);
    } else {
      const v = (u - cut) / (1 - cut);
      const e = v * v * (3 - 2 * v);
      const a = orbit(cut);
      const dir = new Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
      const b = new Vector3(p.x + dir.x * this.dist, 1.45 + dir.y * this.dist, p.z + dir.z * this.dist);
      this.camera.position.lerpVectors(a, b, e);
      const la = new Vector3(p.x * cut * 0.6, 3, p.z * cut * 0.6).lerp(new Vector3(p.x, 1.45, p.z), e);
      this.camera.lookAt(la);
    }
    if (u >= 1) {
      this.fly = null;
      this.camSnap = true;
      this.camDist = this.dist;
      this.onFlyEnd?.();
    }
  }
  // Kamera im Auto: Fahrersitz (Augenhöhe, Kopf drehbar) oder über der Motorhaube.
  // Hängt an der Karosserie und macht deren Wanken und Nicken mit.
  setCockpitCam(on, fov = 66) {
    const near = on ? 0.03 : 0.1;
    const f = on ? fov : 58;
    if (this.camera.near !== near || this.camera.fov !== f) {
      this.camera.near = near;
      this.camera.fov = f;
      this.camera.updateProjectionMatrix();
    }
  }
  updateCarCam() {
    const c = this.car, u = c.mesh.userData, body = u.body || c.mesh;
    const cockpit = this.camMode === "cockpit" && c.cockpit;
    this.setCockpitCam(true, cockpit ? 66 : 62);
    const eye = new Vector3();
    if (cockpit) {
      const lay = c.cockpit.userData.lay;
      eye.set(lay.drvX, lay.eyeY, lay.eyeZ);
    } else if (u.cabin) eye.set(0, u.cabin.top(u.cabin.zW + 0.2) + 0.3, u.cabin.zW + 0.2);
    else eye.set(0, 1.6, 0.6);
    body.updateWorldMatrix(true, false);
    body.localToWorld(eye);
    const ly = this.lookYaw || 0, lp = (this.lookPitch || 0) + (cockpit ? -0.07 : -0.05);
    const dir = new Vector3(Math.sin(ly) * Math.cos(lp), Math.sin(lp), Math.cos(ly) * Math.cos(lp));
    dir.transformDirection(body.matrixWorld);
    this.camera.position.copy(eye);
    this.camTarget.copy(eye).addScaledVector(dir, 6);
    this.camera.lookAt(this.camTarget);
    this.camDist = this.dist;
    setNearFade(0, 0.01);
  }
  updateCamera(dt) {
    // Selfie, Prolog-Flug oder feste Prüfkamera: eine wegen „Rücken zur Wand“ ausgeblendete Figur
    // wieder zeigen (sonst fehlte sie z. B. auf dem Selfie, wenn man mit dem Rücken an einer Wand stand)
    if (this.camHidPlayer && (((this.fly || this.selfie) && this.mode === "city") || this.debugCam)) {
      this.camHidPlayer = false;
      if (this.mode === "city" && !this.driving && !this.ghostHidden) this.player.visible = true;
    }
    if (this.fly && this.mode === "city") return this.updateFly(dt);
    if (this.selfie && this.mode === "city") return this.updateSelfie();
    // feste Kamera (nur für Grafik-Prüfungen)
    if (this.debugCam) {
      this.camera.position.set(...this.debugCam.pos);
      this.camera.lookAt(...this.debugCam.at);
      return;
    }
    if (this.driving && this.mode === "city" && this.car?.drive && (this.camMode === "cockpit" || this.camMode === "hood")) return this.updateCarCam();
    this.setCockpitCam(false);
    const sm = this.mode === "city" ? this.spectateMesh() : null;
    const p = sm ? sm.position : this.player.position;
    const tx = p.x, ty = (this.mode === "interior" ? 1.1 : this.driving ? 1.7 : 1.45) + (sm ? 0 : p.y || 0), tz = p.z;
    const dir = new Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    let want = this.dist;
    if (this.mode === "city") {
      // Wand hinter der Figur: die Kamera darf bis an die Figur heran. Vorher galt mindestens 1,4 m –
      // stand man mit dem Rücken näher an einer Hauswand, steckte die Kamera im Haus.
      for (let s = 0.3; s <= this.dist; s += 0.25) {
        if (this.camBlocked(tx + dir.x * s, ty + dir.y * s, tz + dir.z * s)) {
          want = Math.max(0.35, s - 0.4);
          break;
        }
      }
    }
    // Hineinzoomen sofort (sonst steckt die Kamera in der Wand), herauszoomen weich
    this.camDist = want < this.camDist || this.camSnap ? want : this.camDist + (want - this.camDist) * Math.min(1, dt * 3);
    const cx = tx + dir.x * this.camDist, cy = ty + dir.y * this.camDist, cz = tz + dir.z * this.camDist;
    // Kamera ganz nah an der Figur (Rücken an der Wand): Figur ausblenden statt in ihren Hinterkopf zu
    // schauen – wie eine kurze Ich-Sicht. Nur zu Fuß in der Stadt; Auto/Admin-Geist regeln das selbst.
    const camEligible = this.mode === "city" && !this.driving && !sm && !this.ghostHidden;
    const camClose = camEligible && this.camDist < (this.camHidPlayer ? 1.0 : 0.85);
    if (camClose !== !!this.camHidPlayer) {
      if (camEligible) this.player.visible = !camClose;
      this.camHidPlayer = camClose;
    }
    const k = this.camSnap ? 1 : 1 - Math.exp(-dt * 12);
    this.camSnap = false;
    this.camera.position.x += (cx - this.camera.position.x) * k;
    this.camera.position.y += (cy - this.camera.position.y) * k;
    this.camera.position.z += (cz - this.camera.position.z) * k;
    this.camTarget.set(tx, ty, tz);
    this.camera.lookAt(this.camTarget);
    if (this.mode === "city") {
      // Laternen zwischen Kamera und Figur weich auflösen – Band wandert mit dem Kamera-Abstand,
      // damit beim Hineinzoomen keine Laterne neben der Figur verschwindet
      const h = Math.hypot(this.camTarget.x - this.camera.position.x, this.camTarget.z - this.camera.position.z);
      const far = Math.min(5.6, h - 2.2);
      setNearFade(far - 1, far);
      this.city.hideLampsNear?.(this.camera.position, this.camTarget);
    }
    if (this.mode === "interior") {
      // Puppenhaus-Ansicht: Wände zwischen Kamera und Figur ausblenden
      const c = this.camera.position;
      for (const w of this.room.walls) {
        const outside = (c.x - w.x) * w.nx + (c.z - w.z) * w.nz < 0;
        w.mesh.visible = !outside;
        if (w.trim) w.trim.visible = !outside;
        if (w.extra) w.extra.visible = !outside;
        if (w.deco) w.deco.visible = !outside;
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
    this.city.camPos = this.camera.position; // für die Spiegelungen der Laternen auf nasser Fahrbahn
    this.city.update(dt, this.time, this.light.night, this.sky);
  }
  applyLight() {
    const res = this.sky.update(this.hours, this.camera.position);
    this.hemi.intensity = res.hemi;
    this.hemi.color.copy(this.sky.skyLight);
    this.hemi.groundColor.copy(this.sky.groundLight);
    const sd = this.sky.sunDir;
    const moon = res.sun < 0.35;
    // Schatten-Bereich nach vorn in Blickrichtung schieben: dort, wo man hinschaut, werfen auch
    // weiter entfernte Häuser noch Schatten (sonst wirkt die Ferne flach und ausgeleuchtet)
    const base = this.debugCam ? this.camera.position : this.player && this.mode === "city" ? this.player.position : { x: 0, z: -6 };
    let center = base;
    if (this.mode === "city" && this.shadowExt && !this.showcase) {
      this.camera.getWorldDirection(_shadowFwd);
      const fl = Math.hypot(_shadowFwd.x, _shadowFwd.z) || 1;
      const off = this.shadowExt * 0.55;
      center = { x: base.x + (_shadowFwd.x / fl) * off, z: base.z + (_shadowFwd.z / fl) * off };
    }
    // Schatten-Kamera am Texelraster ausrichten (weniger Flimmern)
    const step = this.shadowExt ? (this.shadowExt * 2) / this.q.shadowSize : 1;
    const cxs = Math.round(center.x / step) * step, czs = Math.round(center.z / step) * step;
    if (moon) {
      this.sun.position.set(cxs - 60, 110, czs + 40);
      this.sun.intensity = Math.max(res.sun, res.night * 0.78);
      this.sun.color.copy(cMoon);
    } else {
      this.sun.position.set(cxs + sd.x * 140, sd.y * 140, czs + sd.z * 140);
      this.sun.intensity = res.sun;
      this.sun.color.copy(cWarm).lerp(cDay, Math.min(1, sd.y * 2.2));
    }
    this.sun.target.position.set(cxs, 0, czs);
    // Mit Schatten: tagsüber kräftigere Sonne und weniger Rundum-Licht, damit die
    // Schatten klar zu sehen sind (Grafik-Probe). Nachts und ohne Schatten wie bisher.
    const day = this.q.shadows ? 1 - res.night : 0;
    // Schattenseite deutlich dunkler als die Sonnenseite (vorher kaum Unterschied: alles wirkte
    // gleich hell und damit flach wie ein Foto auf Pappe). Gemessen: Himmels- und Umgebungslicht
    // zusammen waren fast so stark wie die Sonne auf einer Hauswand.
    if (!moon) this.sun.intensity *= 1 + 0.7 * day;
    this.hemi.intensity *= 1 - 0.61 * day;
    this.scene.fog.color.copy(res.fog);
    // klarere Sicht als früher: hinter der Stadt liegen jetzt Vorstadt, Felder und Hügel
    this.scene.fog.density = 0.0036;
    if (this.fx) {
      const m = this.fx.lightMod();
      this.sun.intensity *= m.sun;
      // geschlossene Wolkendecke: das Sonnenlicht wird gestreut und kommt weich von überall
      this.hemi.intensity = this.hemi.intensity * (1 + (1 - m.sun) * (0.5 + 2.1 * day)) + m.flash * 2.2;
      this.scene.fog.density = 1.55 / m.fogFar;
      if (m.cloud > 0) this.scene.fog.color.lerp(cGrey, m.cloud * 0.7);
      this.sky.setOvercast(m.cloud);
    }
    // Dunst ist für Augenhöhe abgestimmt. Von oben (Prolog-Anflug, Übersicht) blickt die Kamera
    // 100–150 m weit – dort verschluckte er 40–65 % des Bildes („Milchglas“). Mit der Höhe
    // nimmt die Dichte daher ab; auf Straßenniveau (bis 8 m) bleibt alles wie bisher.
    if (this.mode === "city") this.scene.fog.density /= 1 + Math.max(0, this.camera.position.y - 8) / 18;
    // Umgebungs-Map regelmäßig an Himmel und Wetter anpassen
    if (this.envGen && (Math.abs(this.hours - this.envAt) > 0.15 || this.envWeather !== this.fx?.weather || this.envPhoto !== !!this.sky.hasPhoto)) {
      this.envAt = this.hours;
      this.envWeather = this.fx?.weather;
      this.envPhoto = !!this.sky.hasPhoto;
      this.scene.environment = this.envGen.update(this.sky, this.groundTint.copy(this.sky.groundLight).multiplyScalar(0.8));
    }
    this.scene.environmentIntensity = (0.18 + Math.min(1, res.sun / 2.2) * 0.42) * (1 - 0.52 * day);
    // unter Wolken spiegelt sich der helle, gleichmäßige Himmel stärker (nasse Straßen, Autolack, Glas)
    if (this.fx) this.scene.environmentIntensity *= 1 + (this.fx.lightMod().cloud / 0.65) * 0.7 * (1 - res.night);
    // ohne Nachbearbeitung (mittel) fehlt die Belichtungsanpassung: Lack dort nachts stärker spiegeln lassen
    if (this.scene.environment) paintReflections(this.scene.environment, this.scene.environmentIntensity * (1 + res.night * (this.q.post ? 4 : 9)));
    // Die Umgebungs-Map liefert schon indirektes Licht: Halbkugellicht etwas zurücknehmen
    if (this.envGen) this.hemi.intensity *= 0.62;
    // Nachts: etwas Mond-Aufhellung und Augen-Anpassung (Belichtung), damit Figuren lesbar bleiben
    // (bläuliches Mondlicht von oben, warmer Widerschein der Laternen vom Boden)
    this.hemi.intensity += res.night * 0.3;
    if (res.night > 0.05) {
      this.hemi.color.lerp(cNightSky, res.night * 0.55);
      this.hemi.groundColor.lerp(cLampBounce, res.night * 0.5);
    }
    this.cityExposure = (1.08 + res.night * 0.34) * 0.92;
    if (this.fill && this.player) {
      // zwischen Figur und Kamera, leicht erhöht
      const p = this.player.position, c = this.camera.position;
      const dx = c.x - p.x, dz = c.z - p.z, l = Math.hypot(dx, dz) || 1;
      this.fill.position.set(p.x + (dx / l) * 1.6, (p.y || 0) + 2.1, p.z + (dz / l) * 1.6);
      this.fill.intensity = res.night * 2.6;
      this.fill.visible = res.night > 0.02;
    }
    if (this.lampLights.length) this.updateLampLights(res.night);
    return res;
  }
  // Die K nächsten Laternen (vor der Kamera) bekommen ein echtes Spotlicht. Gewicht je Laterne
  // w = (Abstand der ersten nicht gewählten − eigener Abstand) / Band: Wechselt eine Laterne in
  // die Auswahl oder heraus, steht ihr Gewicht gerade bei 0 – kein Aufpoppen. Der aufgemalte
  // Lichtkreis derselben Laterne blendet gegenläufig (1 − w) über die Instanzfarbe aus.
  updateLampLights(night) {
    const c = this.city, heads = c.lampHeads, pools = c.lampPools;
    if (!heads || !pools) return;
    const on = night > 0.02;
    const lit = this.mode === "city" && !c.blackout ? night : 0;
    for (const s of this.lampLights) s.visible = on;
    const K = this.lampLights.length;
    // Lichthöhe je Laternenmodell; tiefer hängendes Licht entsprechend schwächer (gleiche Helligkeit am Boden)
    const ly = c.lampY || 4.6, lk = (ly / 4.6) ** 2;
    const cam = this.camera.position;
    this.camera.getWorldDirection(_lampDir);
    const fl = Math.hypot(_lampDir.x, _lampDir.z) || 1;
    const fx = cam.x + (_lampDir.x / fl) * 8, fz = cam.z + (_lampDir.z / fl) * 8;
    const d = this._lampD || (this._lampD = new Float32Array(heads.length));
    const idx = this._lampIdx || (this._lampIdx = heads.map((_, i) => i));
    for (let i = 0; i < heads.length; i++) d[i] = Math.hypot(heads[i][0] - fx, heads[i][1] - fz);
    idx.sort((a, b) => d[a] - d[b]);
    const cut = d[idx[Math.min(K, idx.length - 1)]];
    // Kreise der zuletzt gewählten Laternen wieder voll zeigen
    const prev = this._lampSel || [];
    for (const i of prev) pools.setColorAt(i, _lampWhite);
    const sel = [];
    for (let k = 0; k < K; k++) {
      const s = this.lampLights[k], i = idx[k];
      if (i == null) {
        s.intensity = 0;
        continue;
      }
      const w = Math.min(1, Math.max(0, (cut - d[i]) / 5));
      const [hx, hz, dx, dz] = heads[i];
      s.position.set(hx, ly, hz);
      s.target.position.set(hx + dx * 0.7, 0, hz + dz * 0.7);
      s.target.updateMatrixWorld();
      s.intensity = lit * w * 105 * lk;
      pools.setColorAt(i, _lampFade.setScalar(1 - w));
      sel.push(i);
    }
    this._lampSel = sel;
    pools.instanceColor.needsUpdate = true;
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
    if (this.driving) {
      const c = this.car;
      const home = Math.hypot(c.x - L.HOME_PARK.x, c.z - L.HOME_PARK.z) < 16;
      const cs = this.carState();
      return { mode: "drive", near: null, npc: null, point: null, guest: null, room: null, car: false, citizen: null, speed: Math.round(Math.abs(c.speed) * 3.6), nearHome: home, zone: L.zoneName(p.x, p.z), drive: cs ? Object.values(cs).join("|") : "" };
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
    const car = this.carNear();
    let citizen = null;
    if (!npc && !(near && nd < 2.2) && !car) {
      let cd = 2.2;
      this.crowd.forEach((n, i) => {
        if (!n.mesh.visible) return;
        const d = Math.hypot(n.mesh.position.x - p.x, n.mesh.position.z - p.z);
        if (d < cd) {
          cd = d;
          citizen = i;
        }
      });
    }
    // Bushaltestelle (Automat, Bank, Bus) – nur wenn kein Eingang direkt davor liegt
    let stop = null;
    if (!(near && nd < 2.2) && !car) {
      let sd = L.STOP_RADIUS;
      L.BUS_STOPS.forEach((b, i) => {
        const d = Math.hypot(b.x - p.x, b.z - p.z);
        if (d < sd) {
          sd = d;
          stop = i;
        }
      });
    }
    // Stationen auf der Straße (Geldautomat, Briefkasten, Mülleimer, Parkbank)
    let spot = null;
    if (!(near && nd < 2.2) && !car && stop == null) {
      let sd = L.SPOT_RADIUS;
      for (const sp of L.STREET_SPOTS) {
        const d = Math.hypot(sp.x - p.x, sp.z - p.z);
        if (d < sd) {
          sd = d;
          spot = sp.id;
        }
      }
    }
    return { mode: "city", near: car ? null : near, npc, point: null, guest: null, room: null, car, citizen: spot ? null : citizen, stop, spot, zone: L.zoneName(p.x, p.z) };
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
  setHome(housing, reno) {
    this.city.setHome(housing, reno);
  }
  // Innenraum neu aufbauen (z. B. Renovierungsfortschritt), Figur bleibt stehen
  refreshRoom(ctx) {
    if (this.mode !== "interior" || !this.room) return;
    const pos = { x: this.player.position.x, z: this.player.position.z, ry: this.player.rotation.y };
    const room = buildInterior(this.roomId, { ...ctx, shadows: this.q.shadows, detail: this.q.name !== "niedrig" });
    this.iscene.remove(this.room.group);
    disposeTree(this.room.group);
    this.iscene.add(room.group);
    this.room = room;
    this.applyRoomLight();
    const x = Math.max(-room.w / 2 + 0.6, Math.min(room.w / 2 - 0.6, pos.x)), z = Math.max(-room.d / 2 + 0.6, Math.min(room.d / 2 - 0.6, pos.z));
    this.player.position.set(x, 0, z);
    this.player.rotation.y = pos.ry;
    this.placeWaypoint();
  }
  // Innenraum nach Tageszeit: Fensterglas Himmel/Nacht, Raumlicht nachts wärmer (Lampen)
  roomDaylight(night) {
    if (this.room?.winMat) this.room.winMat.color.lerpColors(cWinDay, cWinNight, night);
    for (const m of this.room?.lampMats || []) m.emissiveIntensity = 0.15 + night * 1.6;
    if (this.iHemi) this.iHemi.color.lerpColors(cRoomDay, cRoomNight, night);
    if (this.iKey) this.iKey.color.lerpColors(cKeyDay, cKeyNight, night);
    // Decke: zurückgeworfenes Tageslicht, nachts wärmer und etwas dunkler (Lampenlicht)
    // Sonnenflecken unter den Fenstern: nur bei Sonne über dem Horizont und wenig Wolken
    if (this.room?.sunPatches) {
      const sd = this.sky?.sunDir, ov = this.sky?.overcast ?? 0;
      const up = sd ? Math.min(1, Math.max(0, (sd.y - 0.08) / 0.12)) : 0;
      this.room.updateSun(sd || { x: 0, y: 0.5 }, up * (1 - night) * Math.max(0, 1 - ov * 1.15) * (this.room.dim ?? 1));
    }
    const cm = this.room?.ceilMat;
    if (cm) {
      cm.emissive.lerpColors(cCeilDay, cCeilNight, night);
      cm.emissiveIntensity = (0.55 - 0.17 * night) * (this.room.dim ?? 1);
    }
  }
  applyRoomLight() {
    const dim = this.room?.dim ?? 1;
    if (this.iHemi) this.iHemi.intensity = 1.5 * dim;
    if (this.iKey) this.iKey.intensity = 2.0 * dim;
  }
  waveCitizen(i) {
    const n = this.crowd[i];
    if (!n) return;
    n.wait = Math.max(n.wait, 6);
    n.mesh.userData.wave = 1.4;
    const p = this.player.position;
    n.mesh.rotation.y = Math.atan2(p.x - n.mesh.position.x, p.z - n.mesh.position.z);
    this.player.userData.wave = 1.2;
  }
  // Alle Shader der Szene parallel kompilieren (KHR_parallel_shader_compile), ohne den
  // Hauptthread zu blockieren; ohne Erweiterung wird synchron kompiliert
  // Eigene Warteschleife statt renderer.compileAsync: dessen Timer fragt nach einem Neuaufbau
  // (Größe/Grafikstufe geändert, Welt verworfen) noch Programme ab, die es nicht mehr gibt,
  // und wirft dann „isReady of undefined“ außerhalb jedes try (Absturz V-01)
  precompile() {
    const r = this.renderer;
    if (!r.compile || !r.properties) return Promise.resolve();
    let mats;
    try {
      mats = r.compile(this.scene, this.camera);
    } catch {
      return Promise.resolve();
    }
    if (!mats || typeof mats.forEach !== "function") return Promise.resolve();
    const t0 = performance.now();
    return new Promise((resolve) => {
      const check = () => {
        if (this.disposed || performance.now() - t0 > 8000) return resolve();
        try {
          mats.forEach((m) => {
            const prog = r.properties.get(m)?.currentProgram;
            if (!prog || typeof prog.isReady !== "function" || prog.isReady()) mats.delete(m);
          });
        } catch {
          return resolve();
        }
        if (mats.size === 0) resolve();
        else setTimeout(check, 10);
      };
      check();
    });
  }
  // Dynamische Auflösung gegen Ruckeln auf Handys: unter 38 fps schrittweise
  // weniger Pixel, über 55 fps wieder zurück zur vollen Schärfe
  adaptResolution(dt) {
    if (this.fixedRes || this.showcase) return;
    this.prTimer = (this.prTimer || 0) + dt;
    if (this.prTimer < 1.2) return;
    this.prTimer = 0;
    const cur = this.renderer.getPixelRatio();
    let pr = cur;
    // schnell runter (bis 50 %), langsam wieder hoch – kein Pumpen
    if (this.fpsAvg < 38) pr = Math.max(this.prBase * 0.5, cur - (this.fpsAvg < 24 ? 0.25 : 0.12));
    else if (this.fpsAvg > 55) pr = Math.min(this.prBase, cur + 0.08);
    if (Math.abs(pr - cur) > 0.001) {
      this.renderer.setPixelRatio(pr);
      this.resize();
    }
    // reicht selbst die kleinste Auflösung nicht: teure Umgebungsverdeckung abschalten
    if (pr <= this.prBase * 0.5 + 0.001 && this.fpsAvg < 30) this.slowTicks = (this.slowTicks || 0) + 1;
    else this.slowTicks = 0;
    if (this.slowTicks >= 4 && this.post?.ao) this.post.disableAO();
  }
  // Ultra: echte Spiegelungen im Lack des eigenen Autos. Eine kleine Würfelkamera am Auto
  // fotografiert die Umgebung (Häuser, Himmel, Bäume, Laternen) und dient als Umgebungsbild
  // für Lack, Felgen und getönte Scheiben – beim Fahren 5× pro Sekunde, im Stand selten.
  updateReflections(dt) {
    const c = this.car;
    if (!this.q.ultra || this.showcase || this.mode !== "city" || !c?.mesh) return;
    const cam = this.camera.position;
    if (Math.hypot(cam.x - c.x, cam.z - c.z) > 45) return;
    const R = (this.reflect ||= (() => {
      const rt = new WebGLCubeRenderTarget(this.q.reflectRes || 128, { type: HalfFloatType });
      const cc = new CubeCamera(0.4, 420, rt); // weit genug für die Himmelskuppel (320 m)
      return { rt, cc, t: 99, mats: null };
    })());
    R.t += dt;
    const every = this.driving && Math.abs(c.speed) > 0.5 ? 0.2 : 1.5;
    if (R.t < every) return;
    R.t = 0;
    const u = c.mesh.userData;
    if (R.mats !== u.ownMats || R.n !== (u.ownMats?.length || 0)) {
      R.mats = u.ownMats;
      R.n = u.ownMats?.length || 0;
      for (const m of u.ownMats || []) if (m.isMeshStandardMaterial) {
        m.userData.liveEnv = R.rt.texture;
        m.userData.liveInt = m.metalness > 0.5 ? 1.15 : 1.0;
        m.envMap = R.rt.texture;
        m.envMapIntensity = m.userData.liveInt;
        m.needsUpdate = true;
      }
    }
    R.cc.position.set(c.mesh.position.x, 0.9, c.mesh.position.z);
    const r = this.renderer, auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    c.mesh.visible = false;
    const pv = this.player.visible;
    this.player.visible = false;
    R.cc.update(r, this.scene);
    c.mesh.visible = true;
    this.player.visible = pv;
    r.shadowMap.autoUpdate = auto;
  }
  render() {
    const sc = this.mode === "interior" && this.iscene ? this.iscene : this.scene;
    if (sc === this.scene) this.updateReflections(this.lastDt || 0.016);
    REAL.cam = this.camera; // echte Figuren: ferne seltener bewegen
    // Statistik über alle Durchgänge eines Bildes (Schatten, Szene, Post)
    this.renderer.toneMappingExposure = this.mode === "interior" ? 1.08 : this.cityExposure || 1.08;
    // Drinnen und draußen ACES: kräftigere Kontraste und Farben als AgX (das ließ die Stadt
    // grau und flach wirken). cityTM bleibt als Prüf-Schalter für Vergleichsfotos.
    this.renderer.toneMapping = this.mode === "interior" ? ACESFilmicToneMapping : this.cityTM || ACESFilmicToneMapping;
    const info = this.renderer.info;
    info.autoReset = false;
    info.reset();
    if (this.post) this.post.render(sc, this.camera, this.mode === "interior" ? 0 : this.light?.night || 0, undefined, this.mode === "interior");
    else this.renderer.render(sc, this.camera);
    this.frameInfo = { calls: info.render.calls, triangles: info.render.triangles };
  }
  boostAniso(root) {
    const a = Math.min(this.renderer.capabilities.getMaxAnisotropy?.() || 1, this.q.aniso || 1);
    if (a <= 4) return;
    const seen = new Set();
    root.traverse((o) => {
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms)
        for (const k of ["map", "normalMap", "roughnessMap", "aoMap", "bumpMap"]) {
          const t = m[k];
          if (!t || seen.has(t) || t.anisotropy >= a) continue;
          seen.add(t);
          t.anisotropy = a;
          t.needsUpdate = true;
        }
    });
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h, this.renderer.getPixelRatio());
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    this.disposed = true;
    if (this.room) disposeTree(this.room.group);
    this.fx?.dispose();
    this.ultraPeople?.dispose();
    this.ultraProps?.dispose();
    this.post?.dispose();
    this.reflect?.rt.dispose();
    this.envGen?.dispose();
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
