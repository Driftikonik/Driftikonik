// =====================================================================
//  Echte Menschen: Microsoft-Rocketbox-Figuren (MIT-Lizenz) mit echten
//  Bewegungsaufnahmen. Ersetzt die gebauten Figuren, sobald die Dateien
//  geladen sind – fehlen sie (z. B. in der Einzeldatei-Version), bleiben
//  die alten Figuren. Gleiche Schnittstelle wie makeHumanoid:
//  userData.sit / wave / push / carry / work / react / tag / blob.
//  Gesichtstausch: Spielfigur und Mitspieler behalten ihr Gesicht, auch
//  wenn Rang oder Kleidung einen anderen Körper verlangen. Hände und Hals
//  bekommen dabei den Hautton des Gesichts.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Group, SkinnedMesh, Skeleton, AnimationMixer, LoopRepeat, BufferGeometry, BufferAttribute, DoubleSide, Vector3, Quaternion, Color, MeshPhysicalMaterial, MeshStandardMaterial, Mesh, CylinderGeometry, SphereGeometry, BoxGeometry, Object3D, Sphere, LatheGeometry, TorusGeometry, Vector2, Matrix4 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";

export const REAL = { ready: false, failed: false, loading: null, tier: null, manifest: null, cam: null, rain: false };
const AV = new Map(); // Name -> geladene Figur
// alle lebenden Figuren (für das Nachladen schärferer Bilder auf „Ultra“)
export const LIVE = new Set();
export const avatarOf = (n) => AV.get(n);
const CLIPS = new Map(); // Name -> AnimationClip (+ Ruhe-Hüfthöhe der Aufnahme)
let HELP = { tag: null, blob: null };
export const setRealHelpers = (h) => (HELP = { ...HELP, ...h });

const FACE_BONE = /Jaw|Mouth|Caninus|Nose|Eyebrow|Cheek|Lip|Masseter|Eye|Tongue/;
const BODYISH = /Spine|Clavicle|Pelvis|UpperArm|^Bip01$/;
const ARM_BONE = /Clavicle|UpperArm|Forearm|Hand|Finger/;

// Grundbewegungen laden vor dem Start; alle übrigen sind Abwechslung und kommen danach
const BASE_CLIPS = new Set(["idle", "idle2", "walk", "walk_slow", "run", "sit", "trolley", "work", "cheer", "clap", "wave", "talk", "angry"]);
const isVariant = (k) => !BASE_CLIPS.has(k.slice(2));
const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const srgbLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linTone = (rgb) => rgb.map(srgbLin);

// ---------------------------------------------------------------------
// Auswahl je Grafikstufe: auf schwachen Handys weniger verschiedene Figuren
// (jede Figur kostet Grafikspeicher). Reihenfolge = Wichtigkeit.
// ---------------------------------------------------------------------
const CORE = [
  "Male_Child_01", "Female_Child_01", "Male_Child_02", "Female_Child_02",
  "Business_Male_02", "Business_Female_04", "Male_Adult_08", "Female_Adult_01", "Male_Adult_20", "Female_Adult_12",
  "Construction_Male_07", "Construction_Female_01", "Police_Male_01", "Sports_Female_02", "Sports_Male_04",
  "Male_Adult_07", "Female_Adult_15", "Business_Male_06", "Female_Adult_13", "Male_Adult_03",
  "Female_Adult_09", "Male_Adult_12", "Business_Female_01", "Business_Male_05", "Female_Party_02",
  "Medical_Female_02", "Police_Male_03", "Chef_Female_01", "Male_Adult_17", "Female_Adult_03",
];
const LIMIT = { niedrig: 14, mittel: 30, hoch: 70 };
// Berufskleidung, die man nur an bestimmten Orten sieht: nicht im Grundbestand, sondern
// nachgeladen, wenn die Spielfigur dort arbeitet (Kolleginnen und Kollegen)
// (Badekleidung nur am See, Bereitschaftspolizei nur bei Demonstrationen)
const SPECIAL = ["feuerwehr", "militaer", "pilot", "werkstatt", "strand", "einsatz"];
// Beruf der Spielfigur -> Kleidung der Kollegen
export const JOB_ROLE = { arzt: "arzt", psychologe: "arzt", pflege: "pflege", physio: "pflege", polizei: "polizei", feuerwehr: "feuerwehr", soldat: "militaer", bau: "arbeit", maurer: "arbeit", tischler: "arbeit", installateur: "arbeit", elektriker: "arbeit", mechaniker: "werkstatt", koch: "koch", baecker: "koch", lager: "lieferung", lkw: "lieferung", bus: "fahrer", taxi: "fahrer" };
const roleNames = (manifest, cat, n = 6) => Object.keys(manifest.avatars).filter((k) => manifest.avatars[k].cats.includes(cat)).slice(0, n);

export function poolFor(manifest, tier, extra = [], touch = false, roles = []) {
  const all = Object.keys(manifest.avatars).filter((n) => !manifest.avatars[n].cats.some((c) => SPECIAL.includes(c)));
  const order = [...CORE.filter((n) => all.includes(n)), ...all.filter((n) => !CORE.includes(n))];
  // Handys: weniger verschiedene Figuren (Grafikspeicher), auf „hoch“ immer noch reichlich Abwechslung
  const n = Math.min(LIMIT[tier] ?? LIMIT.mittel, touch ? (tier === "hoch" ? 40 : 20) : 99);
  const pool = new Set(order.slice(0, n));
  for (const e of extra) if (e && manifest.avatars[e]) pool.add(e);
  for (const r of roles) if (r) for (const e of roleNames(manifest, r, touch ? 4 : 6)) pool.add(e);
  return [...pool];
}
// Ist für diese Kleidung schon eine Figur geladen?
export const hasRole = (cat) => [...AV.values()].some((a) => a.info.cats.includes(cat));
// Kollegen-Kleidung für einen neuen Beruf im Hintergrund nachladen
export function ensureRole(cat) {
  const m = REAL.manifest;
  if (!cat || !m || REAL.failed) return Promise.resolve(false);
  return Promise.all(roleNames(m, cat, REAL.touch ? 4 : 6).map((n) => ensureAvatar(n))).then((r) => r.some(Boolean));
}

// ---------------------------------------------------------------------
// Laden
// ---------------------------------------------------------------------
function loader() {
  const l = new GLTFLoader();
  l.setMeshoptDecoder(MeshoptDecoder);
  return l;
}
const ver = (e) => (e?.h ? "?h=" + e.h : "");
const loadGLB = (l, url) => new Promise((ok, no) => l.load(url, ok, undefined, no));

function prepAvatar(name, info, gltf, tier) {
  const scene = gltf.scene;
  const parts = {};
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const key = (o.material.name || "").split("_").pop();
    parts[key] = o;
  });
  const hi = tier === "hoch";
  for (const [key, o] of Object.entries(parts)) {
    const m = o.material;
    if (tier === "niedrig" && m.normalMap) {
      m.normalMap.dispose();
      m.normalMap = null;
    }
    const p = new MeshPhysicalMaterial({
      name: m.name,
      map: m.map,
      normalMap: m.normalMap,
      roughness: key === "head" ? 0.55 : 0.72,
      metalness: 0,
      alphaTest: key === "opacity" ? 0.4 : 0,
      side: m.side,
      envMapIntensity: 0.85,
    });
    if (hi && key === "body") {
      p.sheen = 0.5;
      p.sheenRoughness = 0.6;
      p.sheenColor = new Color(0.32, 0.32, 0.36);
    }
    if (hi && key === "head") {
      p.sheen = 0.22;
      p.sheenRoughness = 0.45;
      p.sheenColor = new Color(0.85, 0.45, 0.35);
    }
    m.dispose();
    o.material = p;
    o.frustumCulled = true;
  }
  // Grenzkugel einmal berechnen (in Ruhehaltung, Arme seitlich) und allen Kopien mitgeben
  const sphere = new Sphere(new Vector3(0, 0.9, 0), Math.max(1.05, info.height * 0.62));
  const bones = {};
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
  });
  return { name, info, scene, parts, sphere, bones, face: null, neck: null, skinLin: linTone(info.skin) };
}

// Grafikspeicher sparen: auf „mittel“ Gesichter höchstens 512 Pixel, auf „niedrig“
// Kleidung 256 und Gesichter 512 (eine Figur braucht dann ~2 statt ~6,5 MB)
async function shrinkTextures(A, tier) {
  // PC auf „Hoch“: volle Bilder. Handy auch auf „Hoch“ höchstens 512er Bilder (Grafikspeicher;
  // auf dem kleinen Bildschirm kaum zu sehen)
  if ((tier === "hoch" && !REAL.touch) || typeof createImageBitmap !== "function") return;
  const seen = new Set();
  const jobs = [];
  for (const [key, o] of Object.entries(A.parts)) {
    for (const t of [o.material.map, o.material.normalMap]) {
      const img = t?.image;
      if (!img || seen.has(t) || !img.width) continue;
      seen.add(t);
      const max = tier === "niedrig" ? (key === "head" ? 512 : 256) : 512;
      if (img.width <= max) continue;
      jobs.push(
        createImageBitmap(img, { resizeWidth: max, resizeHeight: Math.round((img.height * max) / img.width), resizeQuality: "high", premultiplyAlpha: "none" })
          .then((bm) => {
            img.close?.();
            t.image = bm;
            t.needsUpdate = true;
          })
          .catch(() => {})
      );
    }
  }
  await Promise.all(jobs);
}

// Nur die Liste der Figuren (klein): reicht der Charaktererstellung für die Gesichtskarten,
// während die Figuren selbst noch laden
export function peopleManifest(base = "assets/people/") {
  if (REAL.manifestP) return REAL.manifestP;
  REAL.base = base;
  // Als Einzeldatei geöffnet (file://) kann der Browser nichts nachladen
  if (typeof location !== "undefined" && location.protocol === "file:") return (REAL.manifestP = Promise.resolve(null));
  REAL.manifestP = fetch(base + "people.json", { cache: "no-cache" })
    .then((res) => {
      if (!res.ok) throw new Error("people.json " + res.status);
      return res.json();
    })
    .then((m) => (REAL.manifest = m))
    .catch((e) => {
      console.warn("Figurenliste nicht verfügbar:", e?.message || e);
      return null;
    });
  return REAL.manifestP;
}

export function loadPeople({ base = "assets/people/", tier = "mittel", touch = false, extra = [], roles = [] } = {}) {
  if (REAL.loading) return REAL.loading;
  REAL.tier = tier;
  REAL.touch = touch;
  REAL.loading = (async () => {
    // Als Einzeldatei geöffnet (file://) kann der Browser nichts nachladen:
    // gleich die gezeichneten Figuren nehmen, ohne Fehlermeldung.
    if (typeof location !== "undefined" && location.protocol === "file:") return false;
    try {
      const manifest = await peopleManifest(base);
      if (!manifest) throw new Error("people.json fehlt");
      const l = loader();
      const names = poolFor(manifest, tier, extra, touch, roles);
      REAL.pool = names;
      const jobs = [
        ...names.map((n) => async () => {
          // ?h= Inhalts-Kennung: neue Fassung = neue Adresse (der Offline-Speicher hält Dateien sonst ewig)
          const g = await loadGLB(l, `${base}${n}.glb${ver(manifest.avatars[n])}`);
          const A = prepAvatar(n, manifest.avatars[n], g, tier);
          await shrinkTextures(A, tier);
          AV.set(n, A);
        }),
        ...Object.keys(manifest.clips).filter((k) => !isVariant(k)).map((k) => () => loadClip(l, base, manifest, k)),
      ];
      // höchstens 4 Dateien gleichzeitig (schwache Handys)
      let i = 0;
      let bad = 0;
      const worker = async () => {
        while (i < jobs.length) {
          const job = jobs[i++];
          // eine kaputte Datei darf nicht alles abbrechen
          await job().catch((e) => {
            bad++;
            if (bad < 4) console.warn("Figur-Datei fehlt:", e?.message || e);
          });
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (!CLIPS.has("m_idle") || !CLIPS.has("m_walk") || !AV.size) throw new Error("unvollständig");
      REAL.ready = true;
      // Abwechslungs-Bewegungen danach im Hintergrund (bis dahin die Grundbewegung)
      const vars = Object.keys(manifest.clips).filter(isVariant);
      REAL.variants = (async () => {
        for (const k of vars) await loadClip(l, base, manifest, k).catch(() => {});
      })();
    } catch (e) {
      console.warn("Echte Figuren nicht verfügbar – alte Figuren bleiben.", e);
      REAL.failed = true;
    }
    return REAL.ready;
  })();
  return REAL.loading;
}
const LEAD_IN = { phone: 2 };
async function loadClip(l, base, manifest, k) {
  const g = await loadGLB(l, `${base}anim_${k}.glb${ver(manifest.clips[k])}`);
  const clip = g.animations[0];
  // kaputte Bewegungsdaten nie abspielen (könnten den Mixer blockieren)
  if (!clip || !clip.validate()) throw new Error("Bewegung ungültig: " + k);
  clip.name = k;
  // Handy-Aufnahmen beginnen mit dem Herausholen aus der Tasche: ohne diesen Teil
  // springt die Hand bei jeder Wiederholung zurück zur Hüfte
  const cut = LEAD_IN[k.slice(2)];
  if (cut && clip.duration > cut + 4) {
    for (const tr of clip.tracks) tr.trim(cut, clip.duration).shift(-cut);
    clip.duration -= cut;
  }
  const rest = g.scene.getObjectByName("Bip01");
  CLIPS.set(k, { clip, hip: rest ? rest.position.y : 0.9, speed: manifest.clips[k].speed || 0 });
}
// Eine Figur nachladen, die nicht im Grundbestand ist (gewähltes Gesicht der Spielfigur)
const EXTRA = new Map();
export function ensureAvatar(name) {
  if (!name || AV.has(name)) return Promise.resolve(AV.has(name));
  const info = REAL.manifest?.avatars?.[name];
  if (!info || REAL.failed) return Promise.resolve(false);
  // gehört zum Grundbestand, der gerade lädt: darauf warten statt doppelt zu laden
  if (REAL.pool?.includes(name) && REAL.loading && !REAL.ready) return REAL.loading.then(() => AV.has(name));
  if (!EXTRA.has(name))
    EXTRA.set(
      name,
      (async () => {
        try {
          const tier = REAL.tier || "mittel";
          const g = await loadGLB(loader(), `${REAL.base}${name}.glb${ver(info)}`);
          const A = prepAvatar(name, info, g, tier);
          await shrinkTextures(A, tier);
          AV.set(name, A);
          return true;
        } catch (e) {
          console.warn("Figur-Datei fehlt:", name, e?.message || e);
          EXTRA.delete(name);
          return false;
        }
      })()
    );
  return EXTRA.get(name);
}
// Wählbare Gesichter aus der Figurenliste (auch solche, die noch nicht geladen sind)
export function faceList(sex) {
  const a = REAL.manifest?.avatars;
  if (!a) return [];
  return Object.keys(a).filter((n) => a[n].hd && !a[n].kid && a[n].sex === sex);
}
export const faceTone = (n) => REAL.manifest?.avatars?.[n]?.tone || null;
// Für Tests und Ladebildschirm
export const realStats = () => ({ ready: REAL.ready, avatars: AV.size, clips: CLIPS.size, tier: REAL.tier });
export const hasAvatar = (n) => AV.has(n);
export const avatarNames = () => [...AV.keys()];

// ---------------------------------------------------------------------
// Wer bekommt welche Figur?
// ---------------------------------------------------------------------
const OUTFIT_CAT = { casual: "freizeit", sport: "sport", sommer: "sommer", business: "buero", tracht: "tracht", abend: "abend", luxus: "luxus" };
const ROLE_CAT = { arzt: "arzt", pflege: "pflege", polizei: "polizei", sicherheit: "sicherheit", koch: "koch", arbeit: "arbeit", buero: "buero", hemd: "hemd", senior: "senior", freizeit: "freizeit", feuerwehr: "feuerwehr", militaer: "militaer", fahrer: "fahrer", lieferung: "lieferung", garten: "garten", sport: "sport", einsatz: "einsatz", strand: "strand", werkstatt: "werkstatt", rettung: "rettung" };
function rankCat(rank, age) {
  if (rank >= 4) return "buero";
  if (rank >= 2) return "hemd";
  if (rank === 1) return "arbeit";
  return age < 30 ? "kapuze" : "freizeit";
}
const SKINS_OLD = ["#f3d4bc", "#e6b996", "#c98f63", "#9a6440", "#6b432a"];
const toneOfOld = (hex) => {
  const i = SKINS_OLD.indexOf(hex);
  return i < 0 ? "hell" : i < 2 ? "hell" : i < 4 ? "mittel" : "dunkel";
};
const TONES = ["hell", "mittel", "dunkel"];
const toneDist = (a, b) => Math.abs(TONES.indexOf(a) - TONES.indexOf(b));

const UNIFORM = ["arzt", "sicherheit", "arbeit", "pflege", "polizei", "koch", "feuerwehr", "militaer", "fahrer", "lieferung", "garten", "werkstatt", "einsatz", "rettung"];
// Fehlt eine Kleidung (nicht geladen oder nur für ein Geschlecht): ähnliche nehmen
const FALLBACK = { polizei: ["sicherheit", "hemd"], einsatz: ["polizei", "sicherheit"], militaer: ["sicherheit", "arbeit"], strand: ["sport", "sommer"], fahrer: ["hemd"], rettung: ["pflege"], sicherheit: ["hemd"] };
function withFallback(cat, find) {
  let list = find(cat);
  for (const c of FALLBACK[cat] || (UNIFORM.includes(cat) ? ["arbeit"] : [])) {
    if (list.length) break;
    list = find(c);
  }
  return list;
}
function candidates({ sex, cat, kid = false, exclude = null }) {
  const out = [];
  for (const [n, a] of AV) {
    if (a.info.sex !== sex || a.info.kid !== kid || n === exclude) continue;
    if (cat && !a.info.cats.includes(cat)) continue;
    out.push(n);
  }
  return out;
}
const pickBy = (list, seed) => (list.length ? list[seed % list.length] : null);

// Gesichter, die als Spielfigur wählbar sind (scharfe Gesichtstextur)
export function faceChoices(sex) {
  return [...AV.values()].filter((a) => a.info.hd && !a.info.kid && a.info.sex === sex).map((a) => a.name);
}
// Alte Spielstände: Gesicht aus Geschlecht und Hautfarbe ableiten (immer dasselbe)
export function defaultFace(look, seed = 0) {
  const sex = look?.gender === "w" ? "w" : "m";
  const tone = toneOfOld(look?.skin);
  const list = faceChoices(sex);
  if (!list.length) return null;
  const same = list.filter((n) => AV.get(n).info.tone === tone);
  return pickBy(same.length ? same : list, seed);
}

// Körpergröße nach Alter (Kinder werden aus Kinderfiguren skaliert)
function kidHeight(age, female) {
  const t = [[5, 1.1], [7, 1.22], [9, 1.33], [11, 1.44], [13, 1.56], [14, female ? 1.6 : 1.63]];
  for (let i = 1; i < t.length; i++) if (age <= t[i][0]) return t[i - 1][1] + ((age - t[i - 1][0]) / (t[i][0] - t[i - 1][0])) * (t[i][1] - t[i - 1][1]);
  return t[t.length - 1][1];
}

// Ergebnis: { face, body, scale } oder null (dann alte Figur)
export function chooseFigure({ id, look = {}, rank = 0 }) {
  if (!REAL.ready) return null;
  const age = look.alter ?? 30;
  const sex = look.gender === "w" ? "w" : "m";
  const seed = hash(id || "x");
  if (age < 5) return null; // Kleinkinder: noch keine passende Figur
  if (age < 14) {
    let list = candidates({ sex, cat: "kind", kid: true });
    // Spielfigur/Familie: Hautton muss zum gewählten Gesicht passen, sonst lieber die alte Figur
    const wantTone = look.figur && AV.get(look.figur) ? AV.get(look.figur).info.tone : look.skin && (look.ident || look.figur) ? toneOfOld(look.skin) : null;
    if (wantTone) list = list.filter((n) => AV.get(n).info.tone === wantTone);
    // Kopftuch nur bei Fremden, nie automatisch bei der Spielfigur
    if (look.ident || look.figur) list = list.filter((n) => n !== "Female_Child_02");
    const body = pickBy(list, seed);
    if (!body) return null;
    return { face: body, body, scale: kidHeight(age, sex === "w") / AV.get(body).info.height };
  }
  const teen = age < 18 ? 0.92 + (age - 14) * 0.02 : 1;
  const cat = (look.outfit && OUTFIT_CAT[look.outfit]) || ROLE_CAT[look.role] || rankCat(rank, age);
  // Spielfigur und benannte Mitspieler: festes Gesicht, Körper nach Rang/Kleidung
  if (look.figur || look.ident) {
    let face = look.figur && AV.has(look.figur) ? look.figur : null;
    if (!face) {
      const faces = faceChoices(sex).filter((n) => n !== REAL.playerFace);
      face = look.figur ? defaultFace(look, seed) : pickBy(faces, seed);
    }
    if (!face) return null;
    const ft = AV.get(face).info.tone;
    // Körper älterer Passanten nur für ältere Gesichter
    const oldOk = (n) => age >= 60 || !AV.get(n).info.cats.includes("senior") || UNIFORM.includes(cat);
    // und umgekehrt: Kapuzenpulli-Körper der Jugend nicht für Ältere
    const ageOk = (n) => oldOk(n) && (age < 40 || !AV.get(n).info.cats.includes("jung"));
    const okBody = (n) => ageOk(n) && !AV.get(n).info.solo;
    // Berufskleidung, die es nur für ein Geschlecht gibt (z. B. Paketbote): ähnliche Kleidung
    let bodies = withFallback(cat, (c) => candidates({ sex, cat: c }).filter(okBody));
    // Werkstatt: nicht alle Kollegen im Schweißerhelm – gemischt mit Arbeitskleidung
    if (bodies.length && bodies.length < 3 && cat === "werkstatt") bodies = [...bodies, ...candidates({ sex, cat: "arbeit" }).filter(okBody)];
    if (!bodies.length) bodies = candidates({ sex, cat: rank >= 4 ? "buero" : "freizeit" }).filter(okBody);
    if (!bodies.length) bodies = candidates({ sex, cat: rank >= 4 ? "buero" : "freizeit" }).filter((n) => oldOk(n) && !AV.get(n).info.solo);
    if (bodies.includes(face)) return { face, body: face, scale: teen };
    // Körper mit möglichst gleichem Hautton (Hände!), dann fest nach Person gewählt
    const best = Math.min(...bodies.map((b) => toneDist(AV.get(b).info.tone, ft)));
    const body = pickBy(bodies.filter((b) => toneDist(AV.get(b).info.tone, ft) === best), seed >>> 3);
    return body ? { face, body, scale: teen } : null;
  }
  // Passanten: eine Figur aus der passenden Gruppe; Ältere sehen auch älter aus
  let list = age >= 64 && !look.outfit && !look.role ? candidates({ sex, cat: "senior" }) : [];
  if (!list.length) list = withFallback(cat, (c) => candidates({ sex, cat: c }));
  if (!list.length) list = candidates({ sex, cat: "freizeit" });
  if (age >= 40 && list.some((n) => !AV.get(n).info.cats.includes("jung"))) list = list.filter((n) => !AV.get(n).info.cats.includes("jung"));
  const body = pickBy(list, seed);
  return body ? { face: body, body, scale: teen } : null;
}

// ---------------------------------------------------------------------
// Gesichtstausch: Dreiecke nach Knochengewicht trennen (einmal je Figur)
// ---------------------------------------------------------------------
function headness(mesh) {
  const g = mesh.geometry;
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bodyish = mesh.skeleton.bones.map((b) => BODYISH.test(b.name));
  const h = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) {
    let s = 0;
    for (let k = 0; k < 4; k++) if (bodyish[si.getComponent(i, k)]) s += sw.getComponent(i, k);
    h[i] = 1 - s;
  }
  return h;
}
function subGeometry(src, keep) {
  const g = new BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  const idx = src.index.array, out = [];
  for (let t = 0; t < idx.length; t += 3) if (keep(idx[t], idx[t + 1], idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  g.setIndex(out);
  g.boundingSphere = src.boundingSphere?.clone() || null;
  return g;
}
// Gesicht (Spender): alles ab dem Hals, ohne mitgelieferte Kragen/Kleidung
function faceGeometry(A) {
  if (A.face) return A.face;
  const m = A.parts.head;
  const h = headness(m);
  const skin = m.geometry.attributes._skin;
  A.face = subGeometry(m.geometry, (a, b, c) => {
    const hh = (h[a] + h[b] + h[c]) / 3;
    if (hh < 0.5) return false;
    if (hh > 0.9 || !skin) return true;
    return (skin.getX(a) + skin.getX(b) + skin.getX(c)) / 3 > 0.5; // unterer Hals: nur Haut
  });
  // Übergang zum Hals des Körpers: unten am Hals weich ausblenden statt einer Zackenkante entlang der Dreiecke
  const fade = new Float32Array(h.length);
  for (let i = 0; i < h.length; i++) {
    const t = Math.min(1, Math.max(0, (h[i] - 0.5) / 0.32));
    fade[i] = t * t * (3 - 2 * t);
  }
  A.face.setAttribute("_fade", new BufferAttribute(fade, 1));
  return A.face;
}
// Gesichts-Material mit weichem Rand (einmal je Spender; Bilder/Name bleiben gleich, Ultra tauscht sie mit)
function fadedFace(A, mat) {
  if (A.faceMat) return A.faceMat;
  const m = mat.clone();
  m.transparent = true;
  m.depthWrite = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float _fade;\nvarying float vFade;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvFade = _fade;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <alphamap_fragment>", "#include <alphamap_fragment>\ndiffuseColor.a = vFade;");
    // (nur der Hals-Rand ist durchsichtig – nicht Stellen, die im Gesichtsbild selbst halb durchsichtig gespeichert sind)
  };
  m.customProgramCacheKey = () => "gesichtsrand";
  A.faceMat = m;
  return m;
}
// Hals-Unterteil (Körper-Spender): füllt Kragen/Ausschnitt, liegt hinter dem Gesichts-Hals
function neckGeometry(B) {
  if (B.neck) return B.neck;
  const m = B.parts.head;
  const h = headness(m);
  B.neck = subGeometry(m.geometry, (a, b, c) => (h[a] + h[b] + h[c]) / 3 < 0.9);
  return B.neck;
}

// Hautton angleichen: Shader färbt nur Ecken mit Haut-Markierung (_skin)
function tinted(mat, tint, back = false) {
  const m = mat.clone();
  m.userData.ownMat = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = { value: tint };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float _skin;\nvarying float vSkin;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSkin = _skin;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uTint;\nvarying float vSkin;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), uTint, vSkin);");
  };
  m.customProgramCacheKey = () => "hautton";
  if (back) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = 2;
    m.polygonOffsetUnits = 2;
  }
  return m;
}
// Graue Haare ab etwa 55 (nur Haarsträhnen-Material)
function greyed(mat, k) {
  const m = mat.clone();
  m.userData.ownMat = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrey = { value: k };
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uGrey;").replace("#include <map_fragment>", "#include <map_fragment>\nfloat greyL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42 + greyL * 0.5), uGrey);");
  };
  m.customProgramCacheKey = () => "grau";
  return m;
}

// ---------------------------------------------------------------------
// Figur bauen
// ---------------------------------------------------------------------
const _v = new Vector3();
function bonesByName(root) {
  const b = {};
  root.traverse((o) => {
    if (o.isBone) b[o.name] = o;
  });
  return b;
}

// ---------------------------------------------------------------------
// Rang-Abzeichen wie bei den alten Figuren: Amtskette (Rang 5), Anstecknadel
// (7–8), Schärpe (9). Sie folgen der Brust (Knochen Spine2) und liegen auf der
// Vorderseite des jeweiligen Körpers (aus der Form gemessen, nicht geraten).
// ---------------------------------------------------------------------
const RANK_ACC = { 5: { chain: true }, 7: { pin: true }, 8: { pin: true }, 9: { sash: true } };
let GOLD = null, SASH = null;
const ACC_GEO = {};
// Vorderseite des Körpers: Raster (2 cm) über Brust und Bauch, je Zelle das größte z;
// Abfrage nimmt die Nachbarzellen mit (dünn besetzte Stellen, Knöpfe, Revers)
function chestFront(A) {
  if (A.front) return A.front;
  const body = A.parts.body;
  const H = A.info.height;
  const C = 0.02, X0 = -0.32, NX = 32, Y0 = 0.45 * H, NY = Math.ceil((0.45 * H) / C);
  const grid = new Float32Array(NX * NY).fill(-9);
  if (body) {
    // Die Eckpunkte sind gepackt gespeichert (Werte −1…1); die echten Maße entstehen erst
    // über das Skelett. Deshalb jede Ecke so berechnen, wie sie gezeichnet wird.
    A.scene.updateMatrixWorld(true);
    body.skeleton.update();
    const pos = body.geometry.attributes.position;
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld);
      const gx = Math.floor((v.x - X0) / C), gy = Math.floor((v.y - Y0) / C);
      if (gx < 0 || gx >= NX || gy < 0 || gy >= NY) continue;
      const k = gy * NX + gx;
      if (v.z > grid[k]) grid[k] = v.z;
    }
  }
  A.front = (x, y) => {
    const gx = Math.floor((x - X0) / C), gy = Math.floor((y - Y0) / C);
    for (const r of [1, 2, 3]) {
      let z = -9;
      for (let j = gy - r; j <= gy + r; j++) for (let i = gx - r; i <= gx + r; i++) if (i >= 0 && i < NX && j >= 0 && j < NY) z = Math.max(z, grid[j * NX + i]);
      if (z > -9) return z;
    }
    return 0.12;
  };
  return A.front;
}
// Band (Kette/Schärpe) als glatter Streifen, der der Brust folgt: je Stützpunkt die
// Vorderseite messen, Dellen glätten, ein Stück davor legen
function ribbon(acc, front, path, width, mat, own, lift = 0.008) {
  const P = [];
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1];
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.025));
    for (let k = i ? 1 : 0; k <= n; k++) P.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  const N = P.length;
  const side = [], Z = [];
  for (let i = 0; i < N; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[Math.min(N - 1, i + 1)];
    let dx = p1[0] - p0[0], dy = p1[1] - p0[1];
    const l = Math.hypot(dx, dy) || 1;
    // quer zur Laufrichtung, in der Brustebene
    side.push([(-dy / l) * (width / 2), (dx / l) * (width / 2)]);
    const [x, y] = P[i], [sx, sy] = side[i];
    Z.push(Math.max(front(x, y), front(x + sx, y + sy), front(x - sx, y - sy)));
  }
  // Dellen füllen (Band spannt sich über Falten und Knöpfe)
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < N - 1; i++) Z[i] = Math.max(Z[i], (Z[i - 1] + Z[i + 1]) / 2);
  const pos = new Float32Array(N * 6);
  const idx = [];
  for (let i = 0; i < N; i++) {
    const [x, y] = P[i], [sx, sy] = side[i], z = Z[i] + lift;
    pos.set([x + sx, y + sy, z, x - sx, y - sy, z], i * 6);
    if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  own.push(geo);
  const m = new Mesh(geo, mat);
  acc.add(m);
  return m;
}
function rankAccessories(A, model, bones, rank, look) {
  const W = { ...(RANK_ACC[rank] || {}), ...(look.wear || {}) };
  if (!W.chain && !W.pin && !W.sash) return null;
  const spine = bones.Bip01_Spine2 || bones.Bip01_Spine1;
  if (!spine) return null;
  GOLD ||= new MeshStandardMaterial({ color: "#d9ad3c", metalness: 0.85, roughness: 0.32, side: DoubleSide });
  // Schärpe aus Seidenstoff: kräftiges Gold-Gelb, leicht glänzend
  SASH ||= new MeshStandardMaterial({ color: "#c99a26", metalness: 0.15, roughness: 0.48, side: DoubleSide });
  const front = chestFront(A);
  const H = A.info.height;
  const acc = new Group();
  acc.name = "rangabzeichen";
  const own = [];
  if (W.chain) {
    // Kette als V vom Kragen zur Medaille, Medaille flach auf der Brust
    const top = 0.815 * H, low = 0.735 * H;
    for (const sg of [-1, 1]) ribbon(acc, front, [[sg * 0.085, top], [sg * 0.05, (top + low) / 2 + 0.01], [0, low + 0.03]], 0.016, GOLD, own, 0.006);
    ACC_GEO.medal ||= new CylinderGeometry(0.045, 0.045, 0.008, 24).rotateX(Math.PI / 2);
    const med = new Mesh(ACC_GEO.medal, GOLD);
    med.position.set(0, low, front(0, low) + 0.012);
    acc.add(med);
  }
  if (W.pin) {
    ACC_GEO.pin ||= new SphereGeometry(0.012, 10, 8);
    const y = 0.78 * H;
    const pin = new Mesh(ACC_GEO.pin, GOLD);
    pin.position.set(0.1, y, front(0.1, y) + 0.006);
    acc.add(pin);
  }
  if (W.sash) {
    // Schärpe von der rechten Schulter zur linken Hüfte, glatt über die Brust gespannt
    ribbon(acc, front, [[-0.15, 0.805 * H], [0.16, 0.555 * H]], 0.085, SASH, own, 0.01);
  }
  acc.userData.ownGeo = own;
  // in Ruhehaltung anbringen, dann hängt alles am Brustknochen
  model.updateMatrixWorld(true);
  spine.attach(acc);
  return acc;
}

export function makeRealHuman({ id, name, look = {}, rank = 0, tag = "dark", shadows = true, scale = 1 }) {
  const pick = chooseFigure({ id, look, rank });
  if (!pick) return null;
  const F = AV.get(pick.face), B = AV.get(pick.body);
  if (tag === "player") REAL.playerFace = pick.face;
  const model = SkeletonUtils.clone(B.scene);
  const bones = bonesByName(model);
  const parts = {};
  model.traverse((o) => {
    if (o.isSkinnedMesh) parts[(o.material.name || "").split("_").pop()] = o;
  });
  const age = look.alter ?? 30;
  if (F !== B) {
    // Gesichtsknochen des Spenders übernehmen (Augen, Kiefer … sitzen sonst falsch)
    for (const [n, b] of Object.entries(F.bones)) {
      if (FACE_BONE.test(n) && bones[n]) {
        bones[n].position.copy(b.position);
        bones[n].quaternion.copy(b.quaternion);
      }
    }
    const tint = new Vector3(...F.skinLin.map((c, i) => c / Math.max(0.02, B.skinLin[i])));
    // Körper: Hände/Arme im Hautton des Gesichts
    if (parts.body) parts.body.material = tinted(parts.body.material, tint);
    // Hals/Kragen des Körpers bleibt (hinten liegend), Haut darin ebenfalls angeglichen
    const holder = parts.head?.parent || model;
    if (parts.head) {
      parts.head.geometry = neckGeometry(B);
      parts.head.material = tinted(parts.head.material, tint, true);
    }
    if (parts.opacity) parts.opacity.parent.remove(parts.opacity);
    // Gesicht + Haare des Spenders an das Skelett des Körpers hängen
    for (const key of ["head", "opacity"]) {
      const src = F.parts[key];
      if (!src) continue;
      const geo = key === "head" ? faceGeometry(F) : src.geometry;
      const m = new SkinnedMesh(geo, key === "head" ? fadedFace(F, src.material) : src.material);
      m.name = "gesicht_" + key;
      // weicher Rand: vor anderen durchsichtigen Dingen zeichnen (der Körper-Hals dahinter ist schon da)
      if (key === "head") {
        m.renderOrder = -1;
        m.userData.aoKeep = true;
      }
      m.position.copy(src.position);
      m.quaternion.copy(src.quaternion);
      m.scale.copy(src.scale);
      holder.add(m);
      const sk = new Skeleton(src.skeleton.bones.map((b) => bones[b.name] || b), src.skeleton.boneInverses);
      m.bind(sk, src.bindMatrix);
      parts["f_" + key] = m;
    }
  }
  const acc = age >= 14 ? rankAccessories(B, model, bones, rank, look) : null;
  // Graue Haare im Alter (nur feste Personen, Passanten-Senioren sind schon grau)
  const hair = parts.f_opacity || parts.opacity;
  if (hair && age >= 55 && (look.figur || look.ident)) hair.material = greyed(hair.material, Math.min(0.85, (age - 50) / 30));
  // Grenzkugel (Maße der stehenden Figur, y nach oben) in das eigene Koordinatensystem jedes Teils
  // umrechnen: Die Teile liegen im Modell gekippt (z nach oben). Vorher galt die Kugel unverändert im
  // gekippten System – sie lag dann flach am Boden fast einen Meter neben der Figur, und bei naher
  // Kamera fiel die ganze Figur aus dem Bild (nur die Schärpe blieb, sie hat eine eigene Kugel).
  model.updateMatrixWorld(true);
  const toLocal = new Matrix4();
  const modelInv = new Matrix4().copy(model.matrixWorld).invert();
  model.traverse((o) => {
    // Geometrien und Bilder gehören dem Zwischenspeicher der Figur (alle Kopien teilen sie, Gesicht und
    // Hals teilen sich sogar die Eckpunkt-Puffer): allgemeine Aufräum-Rundgänge dürfen sie nicht freigeben
    if (o.isMesh) {
      o.userData.sharedGeo = true;
      if (!o.material?.userData?.ownMat) o.userData.sharedMat = true;
    }
    if (!o.isSkinnedMesh) return;
    o.castShadow = shadows;
    o.receiveShadow = shadows && REAL.tier === "hoch";
    o.boundingSphere = B.sphere.clone().applyMatrix4(toLocal.multiplyMatrices(modelInv, o.matrixWorld).invert());
  });
  const root = new Group();
  root.add(model);
  LIVE.add(root);
  // Kontaktschatten und Namensschild wie bei den alten Figuren
  const blob = HELP.blob ? HELP.blob() : null;
  if (blob) root.add(blob);
  let tagSprite = null;
  const height = B.info.height;
  if (name && HELP.tag) {
    tagSprite = HELP.tag(name, tag === "player");
    tagSprite.position.y = height + 0.36;
    root.add(tagSprite);
  }
  root.scale.setScalar(scale * pick.scale);
  const mixer = new AnimationMixer(model);
  const female = B.info.sex === "w";
  const hip = model.getObjectByName("Bip01");
  root.userData = {
    real: true,
    figure: pick,
    model,
    mixer,
    bones,
    hip,
    hipRest: hip ? hip.position.y : 0.9,
    pre: female ? "f_" : "m_",
    senior: age >= 67,
    cur: null,
    curKey: "",
    acts: {},
    tag: tagSprite,
    blob,
    sit: false,
    wave: 0,
    push: false,
    carry: false,
    work: false,
    react: null,
    t: (hash(id) % 100) / 10,
    vseed: hash(id) >>> 5,
    vturn: 0,
    state: "",
    plain: tag === "player",
    // bei Regen spannen gut sechs von zehn erwachsenen Passanten einen Schirm auf (feste Auswahl je Person)
    umbOK: tag !== "player" && age >= 12 && hash(id + "schirm") % 100 < 62,
    umbCol: hash(id + "farbe") % UMB_COLORS.length,
    pace: 0,
    speed: 0,
    last: null,
    skip: 0,
    acc: 0,
    // alte Schnittstelle (Kundgebung setzt Armwinkel) – hier ohne Wirkung
    armL: new Object3D(),
    armR: new Object3D(),
    body: new Object3D(),
    height,
  };
  play(root.userData, "idle", 0);
  root.userData.cur.time = root.userData.t % (root.userData.cur.getClip().duration || 1);
  return root;
}

// ---------------------------------------------------------------------
// Bewegungen
// ---------------------------------------------------------------------
// Abwechslung: jede Person bekommt fest eine Variante; kommt sie wieder in denselben
// Zustand (z. B. nach dem Gehen wieder stehen), nimmt sie die nächste. Spielfigur und
// Vorschau bleiben bei der Grundbewegung (u.plain).
const VARS = {
  idle: ["idle", "idle2", "idle_look", "idle_wait", "idle_breathe", "idle_scratch", "idle_hair", "phone"],
  walk: ["walk", "walk2", "stroll", "walk_fast"],
  walk_slow: ["walk_slow", "stroll"],
  run: ["run", "run2"],
  talk: ["talk", "talk2", "talk3"],
  cheer: ["cheer", "cheer2", "cheer3"],
  clap: ["clap", "clap2"],
  sit: ["sit", "sit2", "sit3"],
  listen: ["listen", "listen2"],
  dance: ["dance", "dance2"],
};
// Gehen: nur Aufnahmen, deren Schritttempo zur Person passt (sonst Trippeln/Schweben)
function fits(u, k) {
  const C = CLIPS.get(k);
  if (!C || !/walk|stroll|run/.test(k)) return !!C;
  if (!u.pace && /stroll|fast/.test(k)) return false;
  const pace = u.pace || 1.4;
  const r = (C.speed || pace) / (/run/.test(k) ? Math.max(pace, 2.6) : pace);
  return r > 0.68 && r < 1.5;
}
function clipKey(u, state) {
  const p = u.pre;
  const k = { idle: "idle", walk: u.senior ? "walk_slow" : "walk", run: "run", sit: "sit", wave: "wave", work: "work", cheer: "cheer", buh: "angry", clap: "clap", talk: "talk", listen: "listen", dance: "dance", phone: "phone", laugh: "laugh", shrug: "shrug" }[state] || "idle";
  const list = !u.plain && VARS[k];
  if (list) {
    const ok = list.filter((v) => fits(u, p + v));
    if (ok.length) return p + ok[(u.vseed + u.vturn) % ok.length];
  }
  if (CLIPS.has(p + k)) return p + k;
  if (CLIPS.has("m_" + k)) return "m_" + k;
  // neue Bewegungen laden erst nach dem Start: bis dahin die nächste passende
  const near = { listen: "idle", dance: "cheer", phone: "idle", laugh: "talk", shrug: "talk" }[k];
  if (near && CLIPS.has(p + near)) return p + near;
  return p + "idle";
}
// Handy in der rechten Hand, solange eine Handy-Bewegung läuft
let PHONE_GEO = null, PHONE_MAT = null;
function phoneProp(u, on) {
  if (!on && !u.phoneProp) return;
  if (!u.phoneProp) {
    const hand = u.bones.Bip01_R_Hand;
    if (!hand) return;
    PHONE_GEO ||= new BoxGeometry(0.072, 0.148, 0.009);
    PHONE_MAT ||= new MeshStandardMaterial({ color: "#16181c", roughness: 0.28, metalness: 0.4 });
    const ph = new Mesh(PHONE_GEO, PHONE_MAT);
    ph.name = "handy";
    ph.position.set(0.085, 0.012, 0.035);
    ph.rotation.set(0, 0, Math.PI / 2);
    hand.add(ph);
    u.phoneProp = ph;
  }
  u.phoneProp.visible = on;
}
function play(u, state, fade = 0.25) {
  const key = clipKey(u, state);
  if (u.curKey === key) return u.cur;
  const C = CLIPS.get(key) || CLIPS.get("m_idle");
  let a = u.acts[key];
  if (!a) {
    a = u.acts[key] = u.mixer.clipAction(C.clip);
    a.setLoop(LoopRepeat, Infinity);
  }
  a.reset();
  a.enabled = true;
  a.setEffectiveWeight(1);
  a.play();
  // Handy heben/senken nicht ruckartig
  if (fade > 0 && (key.endsWith("_phone") || u.curKey?.endsWith("_phone"))) fade = Math.max(fade, 0.55);
  if (u.cur && fade > 0) a.crossFadeFrom(u.cur, fade, false);
  else if (u.cur) u.cur.stop();
  u.cur = a;
  u.curKey = key;
  phoneProp(u, key.endsWith("_phone"));
  // Sitz-Aufnahmen haben die Sitzhaltung als Ruhelage: zum Angleichen die Stehhöhe derselben Person nehmen
  u.clipHip = /sit/.test(key) ? (CLIPS.get(key.slice(0, 2) + "idle") || C).hip : C.hip;
  u.clipSpeed = C.speed;
  return a;
}
// Nur für Prüfbilder: eine Aufnahme zu einem festen Zeitpunkt zeigen
export function _probeClip(m, key, t) {
  const u = m.userData;
  const C = CLIPS.get(key);
  if (!C) return false;
  u.mixer.stopAllAction();
  const a = u.mixer.clipAction(C.clip);
  a.reset().play();
  u.mixer.setTime(t);
  if (u.hip) u.hip.position.y *= u.hipRest / (/sit/.test(key) ? (CLIPS.get(key.slice(0, 2) + "idle") || C).hip : C.hip);
  return true;
}
// Arm-Haltung aus einer Aufnahme für Gehen + Schieben/Tragen: ein fester Augenblick
// aus der Arbeits-Aufnahme (Arme vorn in Hüfthöhe = Einkaufswagen, an der Brust = Kiste)
const POSES = new Map();
const ARM_AT = { push: ["m_work", 8.3], carry: ["m_work", 7.5] };
function armPose(kind) {
  if (POSES.has(kind)) return POSES.get(kind);
  const [key, t] = ARM_AT[kind];
  const C = CLIPS.get(key);
  if (!C) return null;
  const pose = [];
  for (const tr of C.clip.tracks) {
    const [bone, prop] = tr.name.split(".");
    if (prop !== "quaternion" || !ARM_BONE.test(bone)) continue;
    const v = tr.createInterpolant().evaluate(t);
    pose.push([bone, new Quaternion(v[0], v[1], v[2], v[3]).normalize()]);
  }
  POSES.set(kind, pose);
  return pose;
}
// Regenschirm: rechter Arm angewinkelt, Hand vor der Brust (Augenblick aus der Handy-Aufnahme,
// in der das Handy vor dem Körper gehalten wird); der linke Arm schwingt weiter mit
const UMB_ARM = /_R_(Clavicle|UpperArm|Forearm|Hand|Finger)/;
function umbPose(pre) {
  const kind = "schirm_" + pre;
  if (POSES.has(kind)) return POSES.get(kind);
  const C = CLIPS.get(pre + "phone") || CLIPS.get("m_phone");
  if (!C) return null;
  const pose = [];
  for (const tr of C.clip.tracks) {
    const [bone, prop] = tr.name.split(".");
    if (prop !== "quaternion" || !UMB_ARM.test(bone)) continue;
    const v = tr.createInterpolant().evaluate(Math.min(1.2, C.clip.duration * 0.3));
    pose.push([bone, new Quaternion(v[0], v[1], v[2], v[3]).normalize()]);
  }
  POSES.set(kind, pose);
  return pose;
}
// Schirm: achtteilige, leicht gewölbte Bespannung mit Spitze, Stock und Rundgriff
const UMB_COLORS = ["#15171b", "#1d2a44", "#3a1418", "#22362a", "#4a4d52", "#6b1f1f", "#2b2f6b", "#7a6a4f"];
let UMB = null;
function umbParts() {
  if (UMB) return UMB;
  const R = 0.52, H = 0.2;
  const prof = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    prof.push(new Vector2(R * t, H * (1 - Math.pow(t, 1.6))));
  }
  const canopy = new LatheGeometry(prof, 8);
  canopy.translate(0, 0.74, 0);
  const stick = new CylinderGeometry(0.008, 0.008, 0.86, 6).translate(0, 0.52, 0);
  const tip = new CylinderGeometry(0.004, 0.008, 0.08, 6).translate(0, 0.98, 0);
  const grip = new CylinderGeometry(0.016, 0.016, 0.12, 8).translate(0, 0.08, 0);
  const hook = new TorusGeometry(0.035, 0.012, 6, 10, Math.PI).rotateZ(Math.PI).translate(0.035, 0.02, 0);
  const ribs = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    // Speichen-Enden ragen ein wenig unter der Bespannung hervor
    ribs.push(new CylinderGeometry(0.004, 0.004, 0.05, 4).translate(Math.cos(a) * R, 0.72, Math.sin(a) * R));
  }
  const ni = (g) => (g.index ? g.toNonIndexed() : g);
  UMB = {
    canopy,
    metal: mergeGeometries([stick, tip, ...ribs].map(ni)),
    grip: mergeGeometries([grip, hook].map(ni)),
    mats: UMB_COLORS.map((c) => new MeshStandardMaterial({ color: c, roughness: 0.55, side: DoubleSide })),
    metalMat: new MeshStandardMaterial({ color: "#8d9198", roughness: 0.35, metalness: 0.8 }),
    gripMat: new MeshStandardMaterial({ color: "#1b1410", roughness: 0.6 }),
  };
  return UMB;
}
function umbrellaProp(root, u) {
  if (!u.umb) {
    const P = umbParts();
    const g = new Group();
    g.name = "regenschirm";
    g.add(new Mesh(P.canopy, P.mats[u.umbCol || 0]), new Mesh(P.metal, P.metalMat), new Mesh(P.grip, P.gripMat));
    root.add(g);
    u.umb = g;
  }
  return u.umb;
}
const _hw = new Vector3();
function applyArms(u, kind, k) {
  const pose = kind === "schirm" ? umbPose(u.pre) : armPose(kind);
  if (!pose) return;
  for (const [bn, q] of pose) {
    const b = u.bones[bn];
    if (!b) continue;
    if (!u.armRaw) u.armRaw = new Map();
    if (!u.armRaw.has(b)) u.armRaw.set(b, b.quaternion.clone());
    else u.armRaw.get(b).copy(b.quaternion);
    b.quaternion.slerp(q, k);
  }
}
const _w = new Vector3();
export function animateReal(m, mode, dt) {
  const u = m.userData;
  u.t += dt;
  // tatsächliche Geschwindigkeit (für passende Schrittlänge)
  m.getWorldPosition(_w);
  if (u.last && dt > 0) {
    const v = Math.hypot(_w.x - u.last.x, _w.z - u.last.z) / dt;
    u.speed += (Math.min(v, 9) - u.speed) * Math.min(1, dt * 6);
  } else u.last = new Vector3();
  u.last.copy(_w);
  let state = mode === 2 ? "run" : mode === 1 ? "walk" : "idle";
  if (u.sit) state = "sit";
  else if (u.react === "jubel") state = "cheer";
  else if (u.react === "buh") state = "buh";
  else if (u.react === "klatsch") state = "clap";
  else if (u.react === "murmeln") state = "talk";
  else if (u.react === "lachen") state = "laugh";
  else if (u.react === "schulter") state = "shrug";
  else if (!mode && u.wave > 0) state = "wave";
  else if (!mode && u.work) state = "work";
  else if (!mode && u.talk) state = "talk";
  else if (!mode && u.phone) state = "phone";
  else if (!mode && u.dance) state = "dance";
  else if (!mode && u.listen) state = "listen";
  if (state !== u.state) {
    u.state = state;
    u.vturn++;
  }
  if (u.wave > 0) u.wave -= dt;
  const a = play(u, state);
  if (state === "walk" || state === "run") {
    const s = (u.clipSpeed || 1) * (m.scale.x || 1);
    a.timeScale = Math.max(0.55, Math.min(2.2, (u.speed || s) / s));
  } else a.timeScale = 1;
  // weit weg oder unsichtbar: seltener rechnen (spart Akku)
  u.acc += dt;
  let every = 1;
  if (REAL.cam) {
    const d2 = REAL.cam.position.distanceToSquared(_w);
    every = d2 > 1600 ? 4 : d2 > 400 ? 2 : 1;
  }
  if (!m.visible) every = 8;
  if (++u.skip < every) return;
  u.skip = 0;
  // Der Mixer schreibt nur geänderte Werte zurück: eigene Änderungen (Hüfthöhe, Arme)
  // vorher rückgängig machen, sonst wachsen sie bei ruhigen Aufnahmen jedes Bild weiter
  if (u.hip && u.hipRaw != null) u.hip.position.y = u.hipRaw;
  if (u.armRaw) {
    for (const [b, q] of u.armRaw) b.quaternion.copy(q);
    u.armRaw = null;
  }
  u.mixer.update(u.acc);
  u.acc = 0;
  // Hüfthöhe der Aufnahme an die Figur anpassen (Kinder, kleine/große Menschen)
  if (u.hip && u.clipHip) {
    u.hipRaw = u.hip.position.y;
    u.hip.position.y *= u.hipRest / u.clipHip;
  }
  if (u.push && !u.sit) applyArms(u, "push", 1);
  else if (u.carry && !u.sit) applyArms(u, "carry", 1);
  // Regenschirm (nur wenn die Hand frei ist)
  const umb = REAL.rain && u.umbOK && !u.sit && !u.push && !u.carry && (state === "walk" || state === "run" || state === "idle" || state === "talk" || state === "listen");
  if (umb) {
    applyArms(u, "schirm", 1);
    const hand = u.bones.Bip01_R_Hand;
    if (hand) {
      const g = umbrellaProp(m, u);
      hand.updateWorldMatrix(true, false);
      hand.getWorldPosition(_hw);
      m.worldToLocal(_hw);
      g.position.copy(_hw);
      // etwas nach vorn geneigt, in den Regen hinein (beim Gehen mehr)
      g.rotation.set(state === "walk" || state === "run" ? 0.16 : 0.07, 0, 0);
      g.visible = true;
    }
  } else if (u.umb) u.umb.visible = false;
  if (u.blob) u.blob.visible = !u.sit;
}

export function disposeReal(m) {
  LIVE.delete(m);
  m.traverse((o) => {
    if (o.isSkinnedMesh) o.skeleton?.dispose?.();
    if (o.material?.userData?.ownMat) o.material.dispose();
    for (const g of o.userData?.ownGeo || []) g.dispose();
  });
  const t = m.userData?.tag;
  if (t) {
    t.material.map?.dispose();
    t.material.dispose();
  }
  m.userData?.mixer?.stopAllAction();
}
