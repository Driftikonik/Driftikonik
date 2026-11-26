// =====================================================================
//  3D-Stadt · Spielfiguren
//  Humanoide mit Armen/Beinen, Lauf- und Rennanimation, Sitzen, Winken.
//  Kleidung wechselt mit dem Rang: Kapuzenpulli → Arbeitsweste → Hemd →
//  Lanyard → Sakko → Amtskette → Anzug → Präsidentenschärpe.
// =====================================================================
import { Group, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, CircleGeometry, TorusGeometry, MeshLambertMaterial, MeshBasicMaterial, Sprite, SpriteMaterial } from "three";
import { textTexture, hash } from "./textures.js";

export const SKINS = ["#f3d4bc", "#e6b996", "#c98f63", "#9a6440", "#6b432a"];
export const HAIRS = ["#231a14", "#5a3a22", "#a47a46", "#d8c28a", "#7d7d7d", "#8a2f1c"];
export const TOPS = ["#6c7a89", "#3f6fb3", "#b5443b", "#3e8f5a", "#d29b2c", "#7a4fa3", "#2f2f35", "#e8e2d6"];

// Rangkleidung: bottom = Hose, jacket = Oberteil/Sakko, tie = Krawatte (null = keine)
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

const matCache = new Map();
function lam(color) {
  if (!matCache.has(color)) matCache.set(color, new MeshLambertMaterial({ color }));
  return matCache.get(color);
}
const GEO = {};
function geo(key, make) {
  if (!GEO[key]) GEO[key] = make();
  return GEO[key];
}

function part(g, mesh, x, y, z, shadow = true) {
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  g.add(mesh);
  return mesh;
}

export function lookFor(id) {
  const h = hash(id);
  return { skin: SKINS[h % SKINS.length], hair: HAIRS[(h >>> 3) % HAIRS.length], top: TOPS[(h >>> 6) % TOPS.length], style: (h >>> 9) % 3 };
}

export function makeHumanoid({ id, name, look, rank = 0, accent = "#e7c463", tag = "dark", shadows = true, scale = 1 }) {
  const L = look || lookFor(id);
  const W = RANK_WEAR[Math.max(0, Math.min(9, rank))];
  const torsoColor = W.jacket || L.top;
  const root = new Group();
  const body = new Group();
  root.add(body);

  // Beine mit Hüftgelenk
  const mkLeg = (side) => {
    const leg = new Group();
    leg.position.set(side * 0.11, 0.92, 0);
    part(leg, new Mesh(geo("leg", () => new BoxGeometry(0.17, 0.84, 0.2)), lam(W.bottom)), 0, -0.42, 0, shadows);
    part(leg, new Mesh(geo("shoe", () => new BoxGeometry(0.19, 0.1, 0.3)), lam(rank >= 4 ? "#141414" : "#3a2c22")), 0, -0.87, 0.04, shadows);
    body.add(leg);
    return leg;
  };
  const legL = mkLeg(-1), legR = mkLeg(1);

  // Rumpf
  const torso = part(body, new Mesh(geo("torso", () => new BoxGeometry(0.48, 0.64, 0.27)), lam(torsoColor)), 0, 1.24, 0, shadows);
  part(body, new Mesh(geo("hips", () => new BoxGeometry(0.44, 0.16, 0.25)), lam(W.bottom)), 0, 0.92, 0, shadows);
  if (W.jacket && W.tie) {
    part(body, new Mesh(geo("shirt", () => new BoxGeometry(0.15, 0.5, 0.02)), lam("#f2f2f0")), 0, 1.3, 0.141, false);
    part(body, new Mesh(geo("tie", () => new BoxGeometry(0.06, 0.4, 0.02)), lam(accent)), 0, 1.27, 0.152, false);
  }
  if (W.collar) part(body, new Mesh(geo("collar", () => new BoxGeometry(0.3, 0.06, 0.29)), lam("#ffffff")), 0, 1.55, 0, false);
  if (W.hood) part(body, new Mesh(geo("hood", () => new BoxGeometry(0.4, 0.14, 0.12)), lam(torsoColor)), 0, 1.53, -0.17, false);
  if (W.vest) {
    part(body, new Mesh(geo("vest", () => new BoxGeometry(0.5, 0.5, 0.29)), lam(W.vest)), 0, 1.2, 0, false);
    part(body, new Mesh(geo("stripe", () => new BoxGeometry(0.51, 0.05, 0.3)), lam("#e8e8e8")), 0, 1.12, 0, false);
  }
  if (W.lanyard) {
    part(body, new Mesh(geo("lany", () => new BoxGeometry(0.02, 0.32, 0.02)), lam(accent)), 0, 1.38, 0.145, false);
    part(body, new Mesh(geo("card", () => new BoxGeometry(0.1, 0.13, 0.015)), lam("#ffffff")), 0, 1.18, 0.15, false);
  }
  if (W.chain) {
    const ch = part(body, new Mesh(geo("chain", () => new TorusGeometry(0.17, 0.022, 6, 18, Math.PI)), lam("#e2b33c")), 0, 1.5, 0.08, false);
    ch.rotation.set(Math.PI / 2 + 0.35, 0, Math.PI);
    part(body, new Mesh(geo("medal", () => new CylinderGeometry(0.06, 0.06, 0.02, 14)), lam("#e2b33c")), 0, 1.3, 0.15, false).rotation.x = Math.PI / 2;
  }
  if (W.sash) {
    const s = part(body, new Mesh(geo("sash", () => new BoxGeometry(0.62, 0.09, 0.29)), lam("#c9a23a")), 0, 1.25, 0, false);
    s.rotation.z = -0.75;
  }
  if (W.pin) part(body, new Mesh(geo("pin", () => new SphereGeometry(0.025, 8, 6)), lam("#e2b33c")), -0.13, 1.43, 0.14, false);

  // Arme mit Schultergelenk
  const mkArm = (side) => {
    const arm = new Group();
    arm.position.set(side * 0.31, 1.5, 0);
    part(arm, new Mesh(geo("arm", () => new BoxGeometry(0.13, 0.58, 0.15)), lam(W.vest ? L.top : torsoColor)), 0, -0.28, 0, shadows);
    part(arm, new Mesh(geo("hand", () => new SphereGeometry(0.068, 10, 8)), lam(L.skin)), 0, -0.6, 0, shadows);
    body.add(arm);
    return arm;
  };
  const armL = mkArm(-1), armR = mkArm(1);

  // Kopf
  part(body, new Mesh(geo("neck", () => new CylinderGeometry(0.06, 0.07, 0.1, 10)), lam(L.skin)), 0, 1.61, 0, false);
  const head = part(body, new Mesh(geo("head", () => new SphereGeometry(0.19, 18, 14)), lam(L.skin)), 0, 1.8, 0, shadows);
  // Frisuren: 0 = kurz, 1 = mittel, 2 = lang (Oberkopf + Hinterkopf bis zum Nacken, Gesicht frei)
  const capGeo = L.style === 1 ? geo("hair1", () => new SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.35)) : geo("hair0", () => new SphereGeometry(0.198, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.8));
  part(body, new Mesh(capGeo, lam(L.hair)), 0, 1.81, -0.005, false);
  if (L.style === 2) {
    const back = part(body, new Mesh(geo("hair2", () => new SphereGeometry(0.21, 16, 12, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0.25, Math.PI * 0.62)), lam(L.hair)), 0, 1.8, -0.012, false);
    back.scale.set(1, 1.18, 1);
  }
  const eyeM = lam("#1b1b1b");
  part(body, new Mesh(geo("eye", () => new SphereGeometry(0.022, 8, 6)), eyeM), -0.065, 1.82, 0.172, false);
  part(body, new Mesh(geo("eye", () => new SphereGeometry(0.022, 8, 6)), eyeM), 0.065, 1.82, 0.172, false);
  part(body, new Mesh(geo("nose", () => new BoxGeometry(0.04, 0.06, 0.05)), lam(L.skin)), 0, 1.77, 0.19, false);

  // Schatten-Fleck (wenn keine echten Schatten)
  if (!shadows) {
    const blob = new Mesh(geo("blob", () => new CircleGeometry(0.42, 18)), new MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.25, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.04;
    root.add(blob);
  }
  // Namensschild
  let tagSprite = null;
  if (name) {
    const player = tag === "player";
    tagSprite = new Sprite(new SpriteMaterial({ map: textTexture(name, { w: 320, h: 72, size: 40, bg: player ? "rgba(231,196,99,0.94)" : "rgba(12,16,26,0.78)", fg: player ? "#171204" : "#ffffff", radius: 30 }), depthTest: false, transparent: true }));
    if (player) tagSprite.scale.set(1.2, 0.27, 1);
    else tagSprite.scale.set(1.8, 0.4, 1);
    tagSprite.position.y = 2.3;
    tagSprite.renderOrder = 10;
    root.add(tagSprite);
  }
  root.scale.setScalar(scale);
  root.userData = { body, legL, legR, armL, armR, torso, head, tag: tagSprite, phase: hash(id) % 10, amp: 0, wave: 0, sit: false, t: 0 };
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
    u.body.position.y = Math.abs(Math.cos(u.phase)) * 0.05 * u.amp;
    u.body.rotation.x = mode === 2 ? 0.12 : 0;
  }
  u.torso.scale.y = 1 + Math.sin(u.t * 2.2) * 0.012;
  if (u.wave > 0) {
    u.wave -= dt;
    u.armR.rotation.x = 0;
    u.armR.rotation.z = 2.7 + Math.sin(u.t * 14) * 0.35;
  } else u.armR.rotation.z += (0 - u.armR.rotation.z) * Math.min(1, dt * 10);
}

export function disposeHumanoid(m) {
  // Geometrien und Materialien sind geteilt; nur das Namensschild gehört der Figur.
  const t = m.userData?.tag;
  if (t) {
    t.material.map?.dispose();
    t.material.dispose();
  }
}
