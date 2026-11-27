// =====================================================================
//  3D-Stadt · Spielfiguren
//  Humanoide mit runden Gliedmaßen, Gesicht (Augen, Brauen, Mund, Ohren),
//  Lauf-, Renn-, Sitz- und Winkanimation.
//  Kleidung wechselt mit dem Rang: Kapuzenpulli → Arbeitsweste → Hemd →
//  Lanyard → Sakko → Amtskette → Anzug → Präsidentenschärpe.
//  Leistung: Jede Figur besteht aus nur 5 Grafikobjekten (Rumpf+Kopf,
//  2 Beine, 2 Arme), die Teile werden mit Vertex-Farben zusammengefügt.
// =====================================================================
import { Group, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, CapsuleGeometry, CircleGeometry, TorusGeometry, LatheGeometry, MeshLambertMaterial, MeshBasicMaterial, Sprite, SpriteMaterial, Matrix4, Euler, Quaternion, Vector3, Vector2, Color, Float32BufferAttribute } from "three";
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

const lathe = (pts, seg = 18) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
const G = {
  // natürliche Körperform als Drehkörper (Becken – Taille – Brust – Schultern)
  torsoL: () => lathe([[0, 0.98], [0.188, 0.99], [0.182, 1.07], [0.196, 1.2], [0.232, 1.35], [0.244, 1.45], [0.215, 1.52], [0.13, 1.585], [0, 1.6]]),
  pelvisL: () => lathe([[0, 0.83], [0.165, 0.835], [0.198, 0.9], [0.196, 1.02], [0, 1.03]]),
  vestL: () => lathe([[0, 0.99], [0.2, 1.0], [0.206, 1.2], [0.24, 1.35], [0.25, 1.45], [0, 1.46]]),
  thigh: () => new CapsuleGeometry(0.088, 0.3, 4, 12),
  shin: () => new CapsuleGeometry(0.072, 0.32, 4, 12),
  upper: () => new CapsuleGeometry(0.066, 0.2, 4, 12),
  fore: () => new CapsuleGeometry(0.056, 0.2, 4, 12),
  thumb: () => new CapsuleGeometry(0.018, 0.035, 3, 6),
  chin: () => new SphereGeometry(0.09, 14, 10),
  lip: () => new CapsuleGeometry(0.011, 0.045, 3, 6),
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

export function makeHumanoid({ id, name, look, rank = 0, accent = "#e7c463", tag = "dark", shadows = true, scale = 1, detail = true }) {
  const L = look || lookFor(id);
  const W = RANK_WEAR[Math.max(0, Math.min(9, rank))];
  const top = W.jacket || L.top;
  const shoeC = rank >= 4 ? "#141414" : "#3a2c22";
  const root = new Group();
  const body = new Group();
  root.add(body);

  // Beine: Hüfte → Knie (bei niedriger Grafikstufe ein Stück)
  const mkLeg = (side) => {
    const hip = new Group();
    hip.position.set(side * 0.105, 0.92, 0);
    const knee = new Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);
    const thigh = piece(gg("thigh"), W.bottom, [0, -0.2, 0]);
    const shin = [piece(gg("shin"), W.bottom, [0, -0.19, 0]), piece(gg("shoe"), shoeC, [0, -0.43, 0.05], { rot: [Math.PI / 2, 0, 0], scale: [1.05, 1, 0.78] })];
    if (detail) {
      hip.add(merged([thigh], shadows));
      knee.add(merged(shin, shadows));
    } else {
      for (const p of shin) p.translate(0, -0.43, 0);
      hip.add(merged([thigh, ...shin], shadows));
    }
    body.add(hip);
    return { hip, knee };
  };
  const lL = mkLeg(-1), lR = mkLeg(1);

  // Arme: Schulter → Ellbogen → Hand
  const sleeve = W.vest ? L.top : top;
  const mkArm = (side) => {
    const sh = new Group();
    sh.position.set(side * 0.29, 1.49, 0);
    sh.rotation.z = side * 0.07;
    const elbow = new Group();
    elbow.position.set(0, -0.3, 0);
    sh.add(elbow);
    const upper = piece(gg("upper"), sleeve, [0, -0.14, 0]);
    const fore = [piece(gg("fore"), sleeve, [0, -0.13, 0]), piece(gg("hand"), L.skin, [0, -0.3, 0.008], { scale: [0.85, 1.12, 0.7] }), piece(gg("thumb"), L.skin, [side * -0.04, -0.27, 0.035], { rot: [0.5, 0, side * 0.5] })];
    if (detail) {
      sh.add(merged([upper], shadows));
      elbow.add(merged(fore, shadows));
    } else {
      for (const p of fore) p.translate(0, -0.3, 0);
      sh.add(merged([upper, ...fore], shadows));
    }
    body.add(sh);
    return { sh, elbow };
  };
  const aL = mkArm(-1), aR = mkArm(1);

  // Kopf als eigenes Objekt (kann sich umschauen); Drehpunkt im Nacken
  const head = new Group();
  head.position.set(0, 1.62, 0);
  body.add(head);
  const H = [];
  const hy = (y) => y - 1.62;
  H.push(piece(gg("neck"), L.skin, [0, 0, 0]));
  H.push(piece(gg("head"), L.skin, [0, hy(1.815), 0.005], { scale: [0.92, 1.06, 0.98] }));
  H.push(piece(gg("chin"), L.skin, [0, hy(1.735), 0.075], { scale: [1.05, 0.78, 0.95] }));
  for (const sd of [-1, 1]) {
    H.push(piece(gg("ear"), L.skin, [sd * 0.172, hy(1.8), -0.005], { scale: [0.55, 1, 0.8] }));
    H.push(piece(gg("eyeW"), "#f4f1ea", [sd * 0.062, hy(1.828), 0.163], { scale: [1, 0.82, 0.6] }));
    H.push(piece(gg("pupil"), "#2a1d14", [sd * 0.062, hy(1.826), 0.174], { scale: [1, 1, 0.7] }));
    H.push(piece(gg("brow"), L.hair, [sd * 0.062, hy(1.87), 0.167], { rot: [-0.25, 0, sd * -0.12] }));
  }
  H.push(piece(gg("nose"), L.skin, [0, hy(1.792), 0.178], { scale: [0.6, 1.0, 0.75] }));
  H.push(piece(gg("lip"), "#a0574e", [0, hy(1.742), 0.163], { rot: [0, 0, Math.PI / 2] }));
  H.push(piece(gg("lip"), "#8d4a43", [0, hy(1.73), 0.158], { rot: [0, 0, Math.PI / 2], scale: [0.9, 0.85, 1] }));
  // Frisur: 0 = kurz, 1 = mittel, 2 = lang (Hinterkopf bis zum Nacken, Gesicht frei)
  H.push(piece(gg(L.style === 1 ? "hair1" : "hair0"), L.hair, [0, hy(1.828), -0.006], { scale: [0.95, 1.05, 1.02] }));
  if (L.style === 2) H.push(piece(gg("hair2"), L.hair, [0, hy(1.818), -0.014], { scale: [0.97, 1.2, 1] }));
  const headMesh = merged(H, shadows);
  head.add(headMesh);

  // Rumpf mit Kleidung
  const P = [];
  P.push(piece(gg("pelvisL"), W.bottom, [0, 0, 0], { scale: [1, 1, 0.66] }));
  P.push(piece(gg("torsoL"), top, [0, 0, 0], { scale: [1, 1, 0.6] }));
  // Kleidung je Rang
  if (W.jacket && W.tie) {
    P.push(piece(gg("shirt"), "#f2f2f0", [0, 1.3, 0.13]));
    P.push(piece(gg("tie"), accent, [0, 1.27, 0.14]));
  }
  if (W.collar) P.push(piece(gg("collar"), "#ffffff", [0, 1.57, 0], { scale: [1, 1, 0.75] }));
  if (W.hood) P.push(piece(gg("hood"), top, [0, 1.55, -0.11], { scale: [1.25, 0.62, 0.7] }));
  if (W.vest) {
    P.push(piece(gg("vestL"), W.vest, [0, 0, 0], { scale: [1, 1, 0.63] }));
    P.push(piece(gg("stripe"), "#e8e8e8", [0, 1.13, 0], { scale: [0.98, 1, 0.64] }));
  }
  if (W.lanyard) {
    P.push(piece(gg("lany"), accent, [0, 1.38, 0.14]));
    P.push(piece(gg("card"), "#ffffff", [0, 1.18, 0.135]));
  }
  if (W.chain) {
    P.push(piece(gg("chain"), "#e2b33c", [0, 1.5, 0.07], { rot: [Math.PI / 2 + 0.35, 0, Math.PI] }));
    P.push(piece(gg("medal"), "#e2b33c", [0, 1.3, 0.14], { rot: [Math.PI / 2, 0, 0] }));
  }
  if (W.sash) P.push(piece(gg("sash"), "#c9a23a", [0, 1.25, 0], { rot: [0, 0, -0.75], scale: [1, 1, 0.92] }));
  if (W.pin) P.push(piece(gg("pin"), "#e2b33c", [-0.12, 1.43, 0.135]));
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
  const own = [];
  root.traverse((o) => o.isMesh && o.material === MAT && own.push(o));
  root.userData = { body, legL: lL.hip, legR: lR.hip, kneeL: lL.knee, kneeR: lR.knee, armL: aL.sh, armR: aR.sh, elbowL: aL.elbow, elbowR: aR.elbow, head, torso, tag: tagSprite, phase: hash(id) % 10, amp: 0, wave: 0, sit: false, t: (hash(id) % 100) / 10, look: 0, own };
  return root;
}

// mode: 0 = stehen, 1 = gehen, 2 = rennen
export function animateHumanoid(m, mode, dt) {
  const u = m.userData;
  u.t += dt;
  const target = mode === 2 ? 0.95 : mode === 1 ? 0.62 : 0;
  u.amp += (target - u.amp) * Math.min(1, dt * 10);
  if (mode) u.phase += dt * (mode === 2 ? 12.5 : 8.2);
  const k = Math.min(1, dt * 10);
  if (u.sit) {
    u.legL.rotation.x = u.legR.rotation.x = -1.45;
    u.kneeL.rotation.x = u.kneeR.rotation.x = 1.45;
    u.armL.rotation.x = u.armR.rotation.x = -0.35;
    u.elbowL.rotation.x = u.elbowR.rotation.x = -0.7;
    u.body.position.y = -0.42;
    u.body.position.x = 0;
    u.head.rotation.y = Math.sin(u.t * 0.35) * 0.25;
    return;
  }
  const s = Math.sin(u.phase) * u.amp;
  const c = Math.cos(u.phase);
  // Beine: Oberschenkel pendeln, Knie beugen sich in der Schwungphase
  u.legL.rotation.x = s;
  u.legR.rotation.x = -s;
  u.kneeL.rotation.x = Math.max(0, c) * u.amp * 1.25 + 0.04;
  u.kneeR.rotation.x = Math.max(0, -c) * u.amp * 1.25 + 0.04;
  // Arme gegengleich, Ellbogen leicht gebeugt (beim Rennen stärker)
  u.armL.rotation.x = -s * 0.8;
  u.armR.rotation.x = s * 0.8;
  const eb = mode === 2 ? -1.1 : -0.18 - u.amp * 0.35;
  u.elbowL.rotation.x += (eb - Math.max(0, s) * 0.3 - u.elbowL.rotation.x) * k;
  u.elbowR.rotation.x += (eb - Math.max(0, -s) * 0.3 - u.elbowR.rotation.x) * k;
  // Körper: Wippen beim Gehen, im Stand Atmen und Gewicht verlagern
  const idle = 1 - Math.min(1, u.amp * 3);
  u.body.position.y = Math.abs(c) * 0.045 * u.amp + Math.sin(u.t * 2.1) * 0.004 * idle;
  u.body.position.x = Math.sin(u.t * 0.55) * 0.018 * idle;
  u.body.rotation.z = Math.sin(u.t * 0.55) * 0.022 * idle;
  u.body.rotation.x = mode === 2 ? 0.14 : 0;
  u.body.rotation.y = Math.sin(u.phase) * 0.07 * u.amp;
  // Kopf: beim Gehen ruhig nach vorn, im Stand gelegentlich umschauen
  const lookY = idle * (Math.sin(u.t * 0.31) * 0.45 + Math.sin(u.t * 0.83) * 0.12);
  u.head.rotation.y += (lookY - u.head.rotation.y) * Math.min(1, dt * 3);
  u.head.rotation.x = mode === 2 ? -0.12 : Math.sin(u.t * 0.47) * 0.05 * idle;
  if (u.wave > 0) {
    u.wave -= dt;
    u.armR.rotation.x = 0;
    u.armR.rotation.z = 2.6;
    u.elbowR.rotation.x = -0.5 + Math.sin(u.t * 14) * 0.35;
  } else u.armR.rotation.z += (0.07 - u.armR.rotation.z) * Math.min(1, dt * 10);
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
