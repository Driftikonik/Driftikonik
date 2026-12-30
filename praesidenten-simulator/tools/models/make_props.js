// Läuft im Browser (von make_props.mjs gestartet): macht aus freien Poly-Haven-Modellen (CC0)
// leichte GLB-Pakete fürs Spiel.
// - Teile je Material zusammengefasst (Lage eingerechnet), weniger Dreiecke (meshoptimizer)
// - Bilder verkleinert (Farbe, Normalen, ARM = Verdeckung/Rauheit/Metall)
// - Boden des Modells auf y = 0, Mitte auf x = z = 0
// - Netze heißen „schlüssel|n“, damit das Spiel sie je Modell wiederfindet
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "/meshopt/meshopt_simplifier.module.js";
import { PACKS } from "/tool/props-list.js";

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

const KEEP = ["position", "normal", "uv"];
function clean(g) {
  g = g.index ? g.toNonIndexed() : g.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
  // gltf darf Ganzzahl-UVs/normalisierte Werte haben: für das Zusammenfassen alles als Float
  for (const k of KEEP) {
    const a = g.attributes[k];
    if (!(a.array instanceof Float32Array) || a.normalized) {
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(k, new THREE.BufferAttribute(f, a.itemSize));
    }
  }
  g.morphAttributes = {};
  return g;
}

// Netz vereinfachen: Position zählt, Normale und UV werden mitgewichtet (keine Textur-Risse)
function simplify(geo, ratio, maxErr, smooth = false) {
  // „smooth“: Normalen neu (weich) berechnen, damit Fotoscans mit harten Kanten an jedem
  // Dreieck (Felsen) zusammenwachsen und sich vereinfachen lassen
  let g;
  if (smooth) {
    const h = geo.clone();
    h.deleteAttribute("normal");
    g = mergeVertices(h, 1e-4);
    g.computeVertexNormals();
  } else g = mergeVertices(geo, 1e-6);
  const n = g.attributes.position.count;
  const idx = new Uint32Array(g.index.array);
  if (ratio >= 1) return g;
  const pos = new Float32Array(g.attributes.position.array);
  const nor = g.attributes.normal.array, uv = g.attributes.uv.array;
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attr.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  const target = Math.max(3, Math.floor((idx.length * ratio) / 3) * 3);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.3, 0.3, 0.3, 0.8, 0.8], null, target, maxErr, []);
  const [remap, unique] = MeshoptSimplifier.compactMesh(out);
  const res = new THREE.BufferGeometry();
  for (const k of KEEP) {
    const a = g.attributes[k], sz = a.itemSize, arr = new Float32Array(unique * sz);
    for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < sz; c++) arr[remap[i] * sz + c] = a.array[i * sz + c];
    res.setAttribute(k, new THREE.BufferAttribute(arr, sz));
  }
  res.setIndex(new THREE.BufferAttribute(unique > 65535 ? out : new Uint16Array(out), 1));
  return res;
}
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

// Bild verkleinern (JPG, mit Transparenz PNG)
const SHRUNK = new Map();
function shrink(tex, size, alpha = false) {
  if (!tex) return null;
  const key = tex.uuid + "|" + size + "|" + alpha;
  if (!SHRUNK.has(key)) SHRUNK.set(key, shrink0(tex, size, alpha));
  return SHRUNK.get(key);
}
async function shrink0(tex, size, alpha) {
  const img = tex.image;
  if (img && "decode" in img && !img.complete) await img.decode().catch(() => {});
  const c = document.createElement("canvas");
  const w = Math.min(size, img.width || size), h = Math.min(size, img.height || size);
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = tex.colorSpace;
  t.flipY = tex.flipY;
  t.wrapS = tex.wrapS;
  t.wrapT = tex.wrapT;
  t.userData.mimeType = alpha ? "image/png" : "image/jpeg";
  return t;
}
async function convMat(src, name, size) {
  // Blätter: ausgestanzt (MASK); Glas: durchsichtig (BLEND)
  // Blüten und Blätter, die als BLEND gespeichert sind, werden ebenfalls ausgestanzt (sauberere Ränder,
  // keine Sortierfehler); echtes Glas bleibt durchsichtig
  const cutout = !!src.transparent && !!src.map && !(src.transmission > 0) && !/glass|glas/i.test(src.name || "");
  const alpha = !!(src.alphaTest > 0) || cutout;
  // Glas mit Lichtdurchlass (KHR_materials_transmission, z. B. Weinflaschen) kann das Spiel
  // nicht teuer brechen: es wird halbdurchsichtig, die Farbe kommt aus der Glas-Textur
  const glass = !alpha && (src.transmission || 0) > 0;
  const blend = !alpha && (!!src.transparent || glass);
  const m = new THREE.MeshStandardMaterial({ name });
  m.color.copy(src.color || new THREE.Color(1, 1, 1));
  m.map = await shrink(src.map, size, alpha);
  m.normalMap = await shrink(src.normalMap, size);
  if (src.normalScale) m.normalScale.copy(src.normalScale);
  const arm = src.roughnessMap || src.metalnessMap;
  if (arm) {
    m.roughnessMap = m.metalnessMap = await shrink(arm, Math.min(size, 512));
    m.metalness = src.metalness ?? 1;
    m.roughness = src.roughness ?? 1;
  } else {
    m.metalness = src.metalness ?? 0;
    m.roughness = src.roughness ?? 0.9;
  }
  // Verdeckung (AO) steckt im roten Kanal derselben ARM-Karte
  if (src.aoMap) m.aoMap = src.aoMap === arm ? m.roughnessMap : await shrink(src.aoMap, Math.min(size, 512));
  if (src.emissiveMap || (src.emissive && src.emissive.getHex() !== 0)) {
    m.emissive.copy(src.emissive);
    m.emissiveMap = await shrink(src.emissiveMap, Math.min(size, 256));
    m.emissiveIntensity = src.emissiveIntensity ?? 1;
  }
  if (alpha) {
    m.alphaTest = src.alphaTest > 0 ? src.alphaTest : 0.5;
    m.side = THREE.DoubleSide;
  }
  if (blend) {
    m.transparent = true;
    // Glas fast klar, Flüssigkeit darin (Wein) kräftig
    m.opacity = glass ? (/glass/i.test(src.name || "") ? 1 - 0.6 * src.transmission : 0.88) : src.opacity ?? 0.3;
    m.depthWrite = false;
  }
  if (src.side === THREE.DoubleSide) m.side = THREE.DoubleSide;
  return m;
}

async function exportGLB(meshes) {
  const scene = new THREE.Scene();
  for (const m of meshes) scene.add(m);
  return new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
}

const loader = new GLTFLoader();
async function convert(p, k) {
  const g = await loader.loadAsync(`/src/${p.src}/1k/${p.src}_1k.gltf`);
  g.scene.updateMatrixWorld(true);
  const groups = new Map();
  const only = p.only ? new RegExp(p.only) : null;
  g.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (only && !only.test(o.name) && !only.test(o.parent?.name || "")) return;
    const geo = clean(o.geometry).applyMatrix4(o.matrixWorld);
    if (o.matrixWorld.determinant() < 0) {
      // gespiegelte Teile: Dreiecke umdrehen, sonst zeigen die Flächen nach innen
      const a = geo.attributes.position.array;
      for (let i = 0; i < a.length; i += 9) for (let c = 0; c < 3; c++) [a[i + 3 + c], a[i + 6 + c]] = [a[i + 6 + c], a[i + 3 + c]];
      for (const name of ["normal", "uv"]) {
        const b = geo.attributes[name].array, s = geo.attributes[name].itemSize;
        for (let i = 0; i < b.length; i += 3 * s) for (let c = 0; c < s; c++) [b[i + s + c], b[i + 2 * s + c]] = [b[i + 2 * s + c], b[i + s + c]];
      }
    }
    const key = o.material.uuid;
    if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [] });
    groups.get(key).geos.push(geo);
  });
  const merged = [...groups.values()].map((x) => ({ mat: x.mat, geo: mergeGeometries(x.geos) }));
  // falsch gespeicherte Größe der Vorlage (z. B. in Dezimetern): scale rechnet auf Meter um
  if (p.scale) for (const x of merged) x.geo.scale(p.scale, p.scale, p.scale);
  // Boden auf 0, Mitte auf 0
  const bb = new THREE.Box3();
  for (const x of merged) {
    x.geo.computeBoundingBox();
    bb.union(x.geo.boundingBox);
  }
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  for (const x of merged) x.geo.translate(-cx, -bb.min.y, -cz);
  const total = merged.reduce((s, x) => s + tris(x.geo), 0);
  const budget = p.tris * k.trisMul;
  const ratio = Math.min(1, budget / total);
  const meshes = [];
  let i = 0, after = 0;
  for (const x of merged) {
    // erst mit kleinem Fehler versuchen; reicht das nicht fürs Budget, Fehler schrittweise erlauben
    const want = tris(x.geo) * ratio * 1.25;
    let geo = null;
    for (const err of [k.err, 0.04, 0.08, 0.15, 0.3]) {
      geo = simplify(x.geo, ratio, err);
      if (tris(geo) <= want || ratio >= 1) break;
    }
    if (tris(geo) > want * 2 && ratio < 1) {
      const g2 = simplify(x.geo, ratio, 0.05, true);
      if (tris(g2) < tris(geo)) geo = g2;
    }
    after += tris(geo);
    const mesh = new THREE.Mesh(geo, await convMat(x.mat, `${p.key}_${i}_${(x.mat.name || "").replace(/[^A-Za-z0-9_]/g, "")}`, Math.min(1024, p.tex * k.texMul)));
    mesh.name = `${p.key}|${i++}`;
    meshes.push(mesh);
  }
  const size = bb.getSize(new THREE.Vector3());
  return { meshes, info: { src: p.src, vorher: total, nachher: after, b: +size.x.toFixed(2), h: +size.y.toFixed(2), t: +size.z.toFixed(2) } };
}

// ---------------------------------------------------------------------
// Ultra-Paket „Gegenstände in Originalgröße“ (?paket=1): keine GLB, sondern
// die Bilder der 2k-Vorlagen, je Material des Spiels benannt (gleiche Namen
// wie in props-*.glb). Das Spiel (ultraprops.js) tauscht sie in Kameranähe ein.
// ---------------------------------------------------------------------
function matOrder(g, p) {
  const only = p.only ? new RegExp(p.only) : null;
  const mats = [], seen = new Set();
  g.scene.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (only && !only.test(o.name) && !only.test(o.parent?.name || "")) return;
    if (seen.has(o.material.uuid)) return;
    seen.add(o.material.uuid);
    mats.push(o.material);
  });
  return mats;
}
async function saveWebp(tex, size, file) {
  const img = tex.image;
  if (img && "decode" in img && !img.complete) await img.decode().catch(() => {});
  const c = document.createElement("canvas");
  c.width = Math.min(size, img.width || size);
  c.height = Math.min(size, img.height || size);
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/webp", 0.9));
  await fetch("/save-tex/" + file, { method: "POST", body: blob });
  return c.width;
}
async function packTextures(p) {
  const [g1, g2] = await Promise.all([loader.loadAsync(`/src/${p.src}/1k/${p.src}_1k.gltf`), loader.loadAsync(`/src/${p.src}/2k/${p.src}_2k.gltf`)]);
  const m1 = matOrder(g1, p), m2 = matOrder(g2, p);
  if (m1.length !== m2.length || m1.some((m, i) => (m.name || "") !== (m2[i].name || ""))) throw new Error("2k-Vorlage anders aufgebaut als 1k");
  const big = Math.min(2048, p.tex * 4), small = Math.min(1024, p.tex * 4);
  const mats = {};
  for (let i = 0; i < m1.length; i++) {
    const name = `${p.key}_${i}_${(m1[i].name || "").replace(/[^A-Za-z0-9_]/g, "")}`;
    const src = m2[i], kinds = {};
    if (src.map) kinds.color = await saveWebp(src.map, big, name + "_color.webp");
    if (src.normalMap) kinds.normal = await saveWebp(src.normalMap, big, name + "_normal.webp");
    const arm = src.roughnessMap || src.metalnessMap;
    if (arm) kinds.arm = await saveWebp(arm, small, name + "_arm.webp");
    if (src.aoMap && src.aoMap !== arm) kinds.ao = await saveWebp(src.aoMap, small, name + "_ao.webp");
    if (src.emissiveMap) kinds.emissive = await saveWebp(src.emissiveMap, small, name + "_emissive.webp");
    if (Object.keys(kinds).length) mats[name] = kinds;
  }
  return mats;
}
if (new URLSearchParams(location.search).get("paket")) {
  const mats = {}, report = {};
  for (const [pack, list] of Object.entries(PACKS)) {
    for (const p of list) {
      try {
        const r = await packTextures(p);
        Object.assign(mats, r);
        report[pack + "/" + p.key] = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v]));
      } catch (e) {
        report[pack + "/" + p.key] = { fehler: String(e?.message || e) };
      }
    }
  }
  await fetch("/save-tex/index.json", { method: "POST", body: JSON.stringify({ format: 1, mats }) });
  window.__done = { report, out: {} }; // die GLB-Schleife unten läuft dann nicht mehr
}

const report = {};
const out = {};
const KINDS = [
  { suffix: "", trisMul: 1, texMul: 1, err: 0.02 },
  { suffix: "-ultra", trisMul: 2, texMul: 2, err: 0.01 },
];
const only = new URLSearchParams(location.search).get("only");
for (const [pack, list] of Object.entries(window.__done ? {} : PACKS)) {
  if (only && only !== pack) continue;
  for (const k of KINDS) {
    const meshes = [];
    for (const p of list) {
      try {
        console.info("Modell " + pack + "/" + p.key + k.suffix);
        const r = await convert(p, k);
        meshes.push(...r.meshes);
        if (!k.suffix) report[pack + "/" + p.key] = r.info;
      } catch (e) {
        report[pack + "/" + p.key] = { fehler: String(e?.message || e) };
      }
    }
    const name = "props-" + pack + k.suffix;
    const buf = await exportGLB(meshes);
    await fetch("/save/" + name, { method: "POST", body: buf });
    out[name] = buf.byteLength;
    SHRUNK.clear();
  }
}
if (!window.__done) window.__done = { report, out };
