// Menschen: Microsoft-Rocketbox-Figuren (MIT-Lizenz) mit echten Bewegungsaufnahmen.
import * as THREE from "three";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { loadGLTF } from "./core.js";

const avatarCache = new Map();
const clipCache = new Map();

export const AVATARS = {
  Business_Male_02: { sex: "m", label: "Klassisch" },
  Business_Male_01: { sex: "m", label: "Elegant" },
  Business_Male_03: { sex: "m", label: "Modern" },
  Business_Female_01: { sex: "f", label: "Klassisch" },
  Business_Female_02: { sex: "f", label: "Elegant" },
  Male_Adult_08: { sex: "m" },
  Female_Adult_01: { sex: "f" },
  Male_Adult_12: { sex: "m" },
  Police_Male_01: { sex: "m" },
};

async function loadAvatar(name) {
  if (!avatarCache.has(name)) avatarCache.set(name, loadGLTF(`assets/people/${name}.glb`));
  return avatarCache.get(name);
}

// Bewegung laden; bei Laufbewegungen die Vorwaertsbewegung entfernen (die Figur bewegt das Spiel selbst)
export async function loadClip(name) {
  if (clipCache.has(name)) return clipCache.get(name);
  const p = loadGLTF(`assets/people/anim_${name}.glb`).then((g) => {
    const clip = g.animations[0];
    clip.name = name;
    clip.tracks = clip.tracks.filter((t) => !t.name.startsWith("MotionExtractionHelper"));
    for (const tr of clip.tracks) {
      if (tr.name === "Bip01.position") {
        // Vorwaerts-Achse = groesste Netto-Strecke; diese auf die Mitte der Schrittbewegung festhalten
        const v = tr.values, n = v.length / 3;
        let ax = 0, best = 0;
        for (let a = 0; a < 3; a++) {
          const d = Math.abs(v[(n - 1) * 3 + a] - v[a]);
          if (d > best) { best = d; ax = a; }
        }
        clip.userData = { forwardAxis: ax, travel: best };
        if (best > 0.2) {
          for (let i = 0; i < n; i++) v[i * 3 + ax] = v[ax];
        }
      }
    }
    return clip;
  });
  clipCache.set(name, p);
  return p;
}

function tuneMaterials(root, { hero = false } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    o.frustumCulled = false;
    const m = o.material;
    const n = m.name || "";
    const phys = new THREE.MeshPhysicalMaterial({
      name: n,
      map: m.map,
      normalMap: m.normalMap,
      normalScale: new THREE.Vector2(1, 1),
      roughness: n.endsWith("_head") ? 0.52 : 0.7,
      metalness: 0,
      alphaTest: m.alphaTest,
      transparent: false,
      side: m.side,
      envMapIntensity: 0.9,
    });
    if (n.endsWith("_body")) {
      // Stoff: weicher Glanz an den Kanten
      phys.sheen = 0.6;
      phys.sheenRoughness = 0.55;
      phys.sheenColor = new THREE.Color(0.35, 0.35, 0.4);
    }
    if (n.endsWith("_head")) {
      // Haut: leichter Glanz, warme Streuung
      phys.sheen = 0.25;
      phys.sheenColor = new THREE.Color(0.9, 0.45, 0.35);
      phys.sheenRoughness = 0.4;
      phys.clearcoat = hero ? 0.06 : 0;
      phys.clearcoatRoughness = 0.5;
    }
    if (m.alphaTest > 0) {
      phys.alphaTest = 0.4;
      phys.alphaToCoverage = true;
      phys.roughness = 0.6;
    }
    o.material = phys;
  });
}

export class Person {
  constructor(root, name) {
    this.root = new THREE.Group();
    this.model = root;
    this.name = name;
    this.root.add(root);
    this.mixer = new THREE.AnimationMixer(root);
    this.action = null;
    this.walking = false;
    this.speed = 0;
  }
  async play(clipName, { time = 0, fade = 0.3, timeScale = 1 } = {}) {
    const clip = await loadClip(clipName);
    const a = this.mixer.clipAction(clip);
    a.reset();
    a.timeScale = timeScale;
    a.time = time % clip.duration;
    a.play();
    if (this.action && this.action !== a) {
      a.crossFadeFrom(this.action, fade, false);
    }
    this.action = a;
    this.mixer.update(0);
    return a;
  }
  update(dt) {
    this.mixer.update(dt);
  }
}

export async function createPerson(name, opts = {}) {
  const g = await loadAvatar(name);
  const root = SkeletonUtils.clone(g.scene);
  tuneMaterials(root, opts);
  const p = new Person(root, name);
  return p;
}

export function headOf(person) {
  let head = null;
  person.model.traverse((o) => { if (o.name === "Bip01_Head") head = o; });
  return head;
}

// Passende Bewegungen je Figur (Frauen und Maenner haben eigene Aufnahmen)
export function clipsFor(name) {
  const f = AVATARS[name]?.sex === "f";
  return f
    ? { idle: "f_idle_neutral_02", walk: "f_walk_neutral_01", wave: "f_wave_01" }
    : { idle: "m_idle_neutral_01", walk: "m_walk_neutral_01", wave: "m_wave_01" };
}
