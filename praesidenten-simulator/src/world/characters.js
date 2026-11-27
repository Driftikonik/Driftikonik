// =====================================================================
//  3D-Stadt · Spielfiguren
//  Humanoide mit runden Gliedmaßen, Gesicht (Augen, Brauen, Mund, Ohren),
//  Lauf-, Renn-, Sitz- und Winkanimation.
//  Kleidung wechselt mit dem Rang: Kapuzenpulli → Arbeitsweste → Hemd →
//  Lanyard → Sakko → Amtskette → Anzug → Präsidentenschärpe.
//  Leistung: Jede Figur besteht aus nur 5 Grafikobjekten (Rumpf+Kopf,
//  2 Beine, 2 Arme), die Teile werden mit Vertex-Farben zusammengefügt.
// =====================================================================
import { Group, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry, CircleGeometry, TorusGeometry, MeshLambertMaterial, MeshBasicMaterial, Sprite, SpriteMaterial, Matrix4, Euler, Quaternion, Vector3, Color, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { textTexture, hash } from "./textures.js";

export const SKINS = ["#f3d4bc", "#e6b996", "#c98f63", "#9a6440", "#6b432a"];
export const HAIRS = ["#231a14", "#5a3a22", "#a47a46", "#d8c28a", "#7d7d7d", "#8a2f1c"];
export const TOPS = ["#6c7a89", "#3f6fb3", "#b5443b", "#3e8f5a", "#d29b2c", "#7a4fa3", "#2f2f35", "#e8e2d6"];

// Rangkleidung: bottom = Hose, jacket = Oberteil/Sakko, tie = Krawatte
const RANK_WEAR = [
  { jacket: null, bottom: "#3b4452", hood: true },
  { jacket: null, bottom: "#2f3a4a", vest: "#f07c1f" },
  { jacket: "#9fc2e4", bottom: "#34404f", collar: true },
  { jacket: "#e4e9ef", bottom: "#2b3440", collar: true, lanyard: true },
  { jacket: "#4a5b78", bottom: "#2b3440", tie: true },
  { jacket: "#2f3b52", bottom: "#232a36", tie: true, chain: true },
  { jacket: "#2a2f3a", bottom: "#1f242d", tie: true },
  { jacket: "#20252e", bottom: "#181c23", tie: true, pin: true },
  { jacket: "#1c2028", bottom: "#15181e", tie: true, pin: true },
  { jacket: "#161a21", bottom: "#111419", tie: true, sash: true },
];

// geteilte Grundformen (werden beim Zusammenfügen kopiert)
const GEO = {};
function geo(key, make) {
  if (!GEO[key]) GEO[key] = make();
  return GEO[key];
}
const MAT = new MeshLambertMaterial({ vertexColors: true });
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler(), _s = new Vector3(), _p = new Vector3(), _c = new Color();

// Teil vorbereiten: Kopie der Grundform, verschoben/gedreht/skaliert, eingefärbt
function piece(g, color, [x, y, z], { rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const c = g.index ? g.clone() : g.clone();
  _q.setFromEuler(_e.set(rot[0], rot[1], rot[2]));
  _m.compose(_p.set(x, y, z), _q, _s.set(scale[0], scale[1], scale[2]));
  c.applyMatrix4(_m);
  _c.set(color);
  const n = c.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _c.r;
    arr[i * 3 + 1] = _c.g;
    arr[i * 3 + 2] = _c.b;
  }
  c.setAttribute("color", new Float32BufferAttribute(arr, 3));
  // alle Teile brauchen dieselben Attribute
  for (const k of Object.keys(c.attributes)) if (!["position", "normal", "uv", "color"].includes(k)) c.deleteAttribute(k);
  return c;
}
function merged(parts, shadows) {
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const m = new Mesh(g, MAT);
  m.castShadow = shadows;
  return m;
}

export function lookFor(id) {
  const h = hash(id);
  return { skin: SKINS[h % SKINS.length], hair: HAIRS[(h >>> 3) % HAIRS.length], top: TOPS[(h >>> 6) % TOPS.length], style: (h >>> 9) % 3 };
}

const G = {
  leg: () => new CapsuleGeometry(0.083, 0.66, 4, 10),
  shoe: () => new CapsuleGeometry(0.068, 0.15, 3, 8),
  hips: () => new CylinderGeometry(0.192, 0.198, 0.2, 14),
  torso: () => new CylinderGeometry(0.25, 0.205, 0.62, 16),
  shoulder: () => new SphereGeometry(0.25, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  arm: () => new CapsuleGeometry(0.063, 0.44, 4, 10),
  hand: () => new SphereGeometry(0.068, 10, 8),
  neck: () => new CylinderGeometry(0.058, 0.068, 0.12, 10),
  head: () => new SphereGeometry(0.19, 20, 16),
  ear: () => new SphereGeometry(0.038, 8, 6),
  eyeW: () => new SphereGeometry(0.03, 10, 8),
  pupil: () => new SphereGeometry(0.017, 8, 6),
  brow: () => new BoxGeometry(0.07, 0.014, 0.014),
  mouth: () => new BoxGeometry(0.065, 0.013, 0.012),
  nose: () => new SphereGeometry(0.03, 8, 6),
  hair0: () => new SphereGeometry(0.2, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2.8),
  hair1: () => new SphereGeometry(0.202, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.35),
  hair2: () => new SphereGeometry(0.212, 18, 12, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0.25, Math.PI * 0.62),
  hood: () => new SphereGeometry(0.17, 12, 8),
  collar: () => new CylinderGeometry(0.1, 0.125, 0.06, 14, 1, true),
  shirt: () => new BoxGeometry(0.15, 0.48, 0.02),
  tie: () => new BoxGeometry(0.06, 0.4, 0.02),
  vest: () => new CylinderGeometry(0.262, 0.222, 0.5, 16),
  stripe: () => new CylinderGeometry(0.266, 0.255, 0.05, 16),
  lany: () => new BoxGeometry(0.02, 0.32, 0.02),
  card: () => new BoxGeometry(0.1, 0.13, 0.015),
  chain: () => new TorusGeometry(0.17, 0.022, 6, 18, Math.PI),
  medal: () => new CylinderGeometry(0.06, 0.06, 0.02, 14),
  sash: () => new BoxGeometry(0.64, 0.09, 0.3),
  pin: () => new SphereGeometry(0.025, 8, 6),
};
const gg = (k) => geo(k, G[k]);

export function makeHumanoid({ id, name, look, rank = 0, accent = "#e7c463", tag = "dark", shadows = true, scale = 1 }) {
  const L = look || lookFor(id);
  const W = RANK_WEAR[Math.max(0, Math.min(9, rank))];
  const top = W.jacket || L.top;
  const shoeC = rank >= 4 ? "#141414" : "#3a2c22";
  const root = new Group();
  const body = new Group();
  root.add(body);

  // Beine (Hüftgelenk als Drehpunkt)
  const mkLeg = (side) => {
    const leg = new Group();
    leg.position.set(side * 0.11, 0.92, 0);
    leg.add(merged([piece(gg("leg"), W.bottom, [0, -0.42, 0]), piece(gg("shoe"), shoeC, [0, -0.86, 0.045], { rot: [Math.PI / 2, 0, 0] })], shadows));
    body.add(leg);
    return leg;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // Arme (Schultergelenk als Drehpunkt)
  const sleeve = W.vest ? L.top : top;
  const mkArm = (side) => {
    const arm = new Group();
    arm.position.set(side * 0.3, 1.5, 0);
    arm.add(merged([piece(gg("arm"), sleeve, [0, -0.27, 0], { rot: [0, 0, side * 0.06] }), piece(gg("hand"), L.skin, [side * 0.02, -0.58, 0.01], { scale: [0.9, 1.1, 0.8] })], shadows));
    body.add(arm);
    return arm;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // Rumpf, Kopf und Gesicht als ein Objekt
  const P = [];
  P.push(piece(gg("hips"), W.bottom, [0, 0.9, 0], { scale: [1, 1, 0.62] }));
  P.push(piece(gg("torso"), top, [0, 1.24, 0], { scale: [1, 1, 0.6] }));
  P.push(piece(gg("shoulder"), top, [0, 1.53, 0], { scale: [1, 0.34, 0.6] }));
  P.push(piece(gg("neck"), L.skin, [0, 1.62, 0]));
  P.push(piece(gg("head"), L.skin, [0, 1.81, 0.005], { scale: [0.94, 1.07, 1] }));
  for (const s of [-1, 1]) {
    P.push(piece(gg("ear"), L.skin, [s * 0.178, 1.8, -0.005], { scale: [0.55, 1, 0.8] }));
    P.push(piece(gg("eyeW"), "#f4f1ea", [s * 0.064, 1.825, 0.166], { scale: [1, 0.85, 0.6] }));
    P.push(piece(gg("pupil"), "#1d1712", [s * 0.064, 1.823, 0.177], { scale: [1, 1, 0.7] }));
    P.push(piece(gg("brow"), L.hair, [s * 0.064, 1.868, 0.17], { rot: [-0.25, 0, s * -0.12] }));
  }
  P.push(piece(gg("nose"), L.skin, [0, 1.79, 0.18], { scale: [0.62, 0.95, 0.75] }));
  P.push(piece(gg("mouth"), "#8a4a44", [0, 1.735, 0.176], { rot: [-0.35, 0, 0] }));
  // Frisur: 0 = kurz, 1 = mittel, 2 = lang (Hinterkopf bis zum Nacken, Gesicht frei)
  P.push(piece(gg(L.style === 1 ? "hair1" : "hair0"), L.hair, [0, 1.825, -0.006], { scale: [0.96, 1.05, 1.02] }));
  if (L.style === 2) P.push(piece(gg("hair2"), L.hair, [0, 1.815, -0.014], { scale: [0.98, 1.2, 1] }));
  // Kleidung je Rang
  if (W.jacket && W.tie) {
    P.push(piece(gg("shirt"), "#f2f2f0", [0, 1.3, 0.142]));
    P.push(piece(gg("tie"), accent, [0, 1.27, 0.152]));
  }
  if (W.collar) P.push(piece(gg("collar"), "#ffffff", [0, 1.57, 0], { scale: [1, 1, 0.75] }));
  if (W.hood) P.push(piece(gg("hood"), top, [0, 1.56, -0.12], { scale: [1.25, 0.62, 0.7] }));
  if (W.vest) {
    P.push(piece(gg("vest"), W.vest, [0, 1.21, 0], { scale: [1, 1, 0.62] }));
    P.push(piece(gg("stripe"), "#e8e8e8", [0, 1.13, 0], { scale: [1, 1, 0.64] }));
  }
  if (W.lanyard) {
    P.push(piece(gg("lany"), accent, [0, 1.38, 0.145]));
    P.push(piece(gg("card"), "#ffffff", [0, 1.18, 0.15]));
  }
  if (W.chain) {
    P.push(piece(gg("chain"), "#e2b33c", [0, 1.5, 0.08], { rot: [Math.PI / 2 + 0.35, 0, Math.PI] }));
    P.push(piece(gg("medal"), "#e2b33c", [0, 1.3, 0.15], { rot: [Math.PI / 2, 0, 0] }));
  }
  if (W.sash) P.push(piece(gg("sash"), "#c9a23a", [0, 1.25, 0], { rot: [0, 0, -0.75] }));
  if (W.pin) P.push(piece(gg("pin"), "#e2b33c", [-0.13, 1.43, 0.14]));
  const torso = merged(P, shadows);
  body.add(torso);

  // Schatten-Fleck (wenn keine echten Schatten)
  if (!shadows) {
    const blob = new Mesh(geo("blob", () => new CircleGeometry(0.42, 18)), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.25, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.04;
    blob.userData.ownMat = true;
    root.add(blob);
  }
  // Namensschild
  let tagSprite = null;
  if (name) {
    const player = tag === "player";
    tagSprite = new Sprite(new SpriteMaterial({ map: textTexture(name, { w: 320, h: 72, size: 40, bg: player ? "rgba(231,196,99,0.94)" : "rgba(12,16,26,0.78)", fg: player ? "#171204" : "#ffffff", radius: 30 }), depthTest: false, transparent: true }));
    if (player) tagSprite.scale.set(1.2, 0.27, 1);
    else tagSprite.scale.set(1.8, 0.4, 1);
    tagSprite.position.y = 2.32;
    tagSprite.renderOrder = 10;
    root.add(tagSprite);
  }
  root.scale.setScalar(scale);
  root.userData = { body, legL, legR, armL, armR, torso, tag: tagSprite, phase: hash(id) % 10, amp: 0, wave: 0, sit: false, t: 0, own: [torso, legL.children[0], legR.children[0], armL.children[0], armR.children[0]] };
  return root;
}

// mode: 0 = stehen, 1 = gehen, 2 = rennen
export function animateHumanoid(m, mode, dt) {
  const u = m.userData;
  u.t += dt;
  const target = mode === 2 ? 0.95 : mode === 1 ? 0.6 : 0;
  u.amp += (target - u.amp) * Math.min(1, dt * 10);
  if (mode) u.phase += dt * (mode === 2 ? 13 : 8.5);
  if (u.sit) {
    u.legL.rotation.x = u.legR.rotation.x = -1.45;
    u.armL.rotation.x = u.armR.rotation.x = -0.55;
    u.body.position.y = -0.42;
  } else {
    const s = Math.sin(u.phase) * u.amp;
    u.legL.rotation.x = s;
    u.legR.rotation.x = -s;
    u.armL.rotation.x = -s * 0.85;
    u.armR.rotation.x = s * 0.85;
    // leichtes Wippen und Atmen
    u.body.position.y = Math.abs(Math.cos(u.phase)) * 0.05 * u.amp + (mode ? 0 : Math.sin(u.t * 2.2) * 0.004);
    u.body.rotation.x = mode === 2 ? 0.12 : 0;
    u.body.rotation.y = Math.sin(u.phase) * 0.06 * u.amp;
  }
  if (u.wave > 0) {
    u.wave -= dt;
    u.armR.rotation.x = 0;
    u.armR.rotation.z = 2.7 + Math.sin(u.t * 14) * 0.35;
  } else u.armR.rotation.z += (0 - u.armR.rotation.z) * Math.min(1, dt * 10);
}

export function disposeHumanoid(m) {
  // Zusammengefügte Geometrien gehören der Figur; das Material ist geteilt
  for (const o of m.userData?.own || []) o.geometry?.dispose();
  const t = m.userData?.tag;
  if (t) {
    t.material.map?.dispose();
    t.material.dispose();
  }
  m.traverse?.((o) => {
    if (o.userData?.ownMat) o.material.dispose();
  });
}
