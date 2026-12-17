// Läuft im Browser (von make_models.mjs gestartet): macht aus den freien Vorlagen
// (Poly Haven, CC0; ez-tree, MIT) leichte GLB-Modelle fürs Spiel.
// - weniger Dreiecke (meshoptimizer), Texturen auf 512 px verkleinert
// - je Material ein Netz mit sprechendem Namen, damit das Spiel sie instanzieren kann
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { MeshoptSimplifier } from "/meshopt/meshopt_simplifier.module.js";
import { Tree } from "/probe/vendor/ez-tree.es.js";

await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

const KEEP = ["position", "normal", "uv"];
function clean(g) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
  g.morphAttributes = {};
  return g;
}

// Netz vereinfachen: Position zählt, Normale und UV werden mitgewichtet (keine Textur-Risse)
function simplify(geo, ratio, maxErr = 0.02) {
  let g = mergeVertices(clean(geo), 1e-5);
  if (ratio >= 1) return g;
  const pos = new Float32Array(g.attributes.position.array);
  const nor = g.attributes.normal.array, uv = g.attributes.uv.array;
  const n = g.attributes.position.count;
  const attr = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) attr.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], uv[i * 2], uv[i * 2 + 1]], i * 5);
  const idx = new Uint32Array(g.index.array);
  const target = Math.max(3, Math.floor((idx.length * ratio) / 3) * 3);
  const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, attr, 5, [0.3, 0.3, 0.3, 0.6, 0.6], null, target, maxErr, []);
  // unbenutzte Ecken entfernen (compactMesh schreibt die neuen Nummern direkt in out)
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

// Textur verkleinern (JPG ohne, PNG mit Transparenz)
const SHRUNK = new Map();
async function shrink(tex, size, alpha = false) {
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
  c.getContext("2d").drawImage(img, 0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = tex.colorSpace;
  t.flipY = tex.flipY;
  t.wrapS = tex.wrapS;
  t.wrapT = tex.wrapT;
  t.userData.mimeType = alpha ? "image/png" : "image/jpeg";
  return t;
}
async function stdMat(src, name, size, { alpha = false, keepArm = true } = {}) {
  const m = new THREE.MeshStandardMaterial({ name });
  m.color.copy(src.color || new THREE.Color(1, 1, 1));
  m.map = await shrink(src.map, size, alpha);
  m.normalMap = await shrink(src.normalMap, size);
  if (keepArm && src.roughnessMap) {
    const arm = await shrink(src.roughnessMap, size);
    m.roughnessMap = m.metalnessMap = arm;
    m.metalness = src.metalness ?? 1;
    m.roughness = src.roughness ?? 1;
  } else {
    m.metalness = 0;
    m.roughness = src.roughness ?? 0.9;
  }
  if (alpha) {
    m.alphaTest = src.alphaTest || 0.5;
    m.side = THREE.DoubleSide;
  }
  return m;
}

async function exportGLB(meshes) {
  const scene = new THREE.Scene();
  for (const m of meshes) scene.add(m);
  const buf = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
  let s = "";
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

const loader = new GLTFLoader();
// Alle Teile einer Vorlage nach Material sammeln (Weltlage eingerechnet)
async function byMaterial(url, skip = /$^/) {
  const g = await loader.loadAsync(url);
  g.scene.updateMatrixWorld(true);
  const groups = new Map();
  g.scene.traverse((o) => {
    if (!o.isMesh || skip.test(o.name) || skip.test(o.parent?.name || "")) return;
    const geo = clean(o.geometry).applyMatrix4(o.matrixWorld);
    const key = o.material.name;
    if (!groups.has(key)) groups.set(key, { mat: o.material, geos: [] });
    groups.get(key).geos.push(geo);
  });
  return groups;
}

const report = {};
const out = {};

// ---------- Laterne ----------
{
  const gr = await byMaterial("/probe/assets/models/street_lamp_01/street_lamp_01_1k.gltf");
  const meshes = [];
  for (const [name, { mat, geos }] of gr) {
    const role = /glass/.test(name) ? "glas" : /bulb/.test(name) ? "birne" : "mast";
    const ratio = role === "mast" ? 0.03 : role === "glas" ? 0.6 : 0.3;
    const geo = simplify(mergeGeometries(geos), ratio, 0.01);
    const m = new THREE.Mesh(geo, await stdMat(mat, role, role === "mast" ? 512 : 128));
    m.name = role;
    meshes.push(m);
    report["laterne/" + role] = tris(geo);
  }
  out.laterne = await exportGLB(meshes);
}

// ---------- Bank (wie in der Grafik-Probe zusammengesetzt) ----------
{
  const gr = await byMaterial("/probe/assets/models/bench/modular_street_seating_1k.gltf", /^connector|seat_bench|suspended_support_02/);
  const meshes = [];
  const seen = new Map();
  for (const [name, { mat, geos }] of gr) {
    const role = /timber/.test(name) ? "holz" : /support/.test(name) ? "gestell" : "lehne";
    if (seen.has(role)) seen.get(role).push(...geos);
    else seen.set(role, [mat, ...geos]);
  }
  for (const [role, [mat, ...geos]] of seen) {
    let geo = mergeGeometries(geos);
    geo = simplify(geo, role === "holz" ? 0.5 : 0.12, 0.004);
    geo.translate(1.16, 0, 0); // Mitte der Bank auf 0
    const m = new THREE.Mesh(geo, await stdMat(mat, role, 256));
    m.name = role;
    meshes.push(m);
    report["bank/" + role] = tris(geo);
  }
  out.bank = await exportGLB(meshes);
}

// ---------- Bäume (ez-tree) ----------
// weniger, dafür größere Blätter. Höhe wird auf H Meter gebracht.
// Zwei Stufen aus demselben Baum (gleiche Äste): volle für „Hoch“, leichte (_lo) für „Mittel“.
const TREES = [
  { id: "eiche", preset: "Oak Medium", seed: 2207, H: 7.6, leaves: 0.3, leafSize: 1.75, bark: 0.35 },
  { id: "esche", preset: "Ash Medium", seed: 3109, H: 8.4, leaves: 0.3, leafSize: 1.75, bark: 0.25 },
  { id: "pappel", preset: "Aspen Medium", seed: 1428, H: 8.8, leaves: 1, leafSize: 1.45, bark: 0.3, tint: [0.55, 0.9, 0.42] },
  { id: "kiefer", preset: "Pine Medium", seed: 1525, H: 8.2, leaves: 0.42, leafSize: 1.75, bark: 0.25 },
];
const LO = { leaves: 0.55, leafSize: 1.3, bark: 0.45 };
const waitImg = async (t) => {
  const im = t?.image;
  if (im && "decode" in im) await im.decode().catch(() => {});
};
function makeTree(d, k = 1, ks = 1) {
  const t = new Tree();
  t.loadPreset(d.preset);
  t.options.seed = d.seed;
  t.options.leaves.count = Math.max(2, Math.round(t.options.leaves.count * d.leaves * k));
  t.options.leaves.size *= d.leafSize * ks;
  t.generate();
  t.updateMatrixWorld(true);
  const parts = { bark: null, leaf: null };
  t.traverse((o) => {
    if (o.isMesh) parts[o.material.alphaTest > 0 || o.material.side === THREE.DoubleSide ? "leaf" : "bark"] = o;
  });
  return parts;
}
{
  const meshes = [];
  for (const d of TREES) {
    const hi = makeTree(d), lo = makeTree(d, LO.leaves, LO.leafSize);
    const bb = new THREE.Box3().setFromObject(hi.bark.parent);
    const s = d.H / (bb.max.y - bb.min.y);
    const place = (o) => clean(o.geometry).applyMatrix4(o.matrixWorld).translate(0, -bb.min.y, 0).scale(s, s, s);
    for (const o of [hi.bark, hi.leaf]) {
      await waitImg(o.material.map);
      await waitImg(o.material.normalMap);
    }
    const barkMat = await stdMat(hi.bark.material, d.id + "_rinde", 256, { keepArm: false });
    barkMat.color.copy(hi.bark.material.color);
    const leafMat = await stdMat(hi.leaf.material, d.id + "_laub", 512, { alpha: true, keepArm: false });
    leafMat.color.copy(hi.leaf.material.color);
    if (d.tint) leafMat.color.multiply(new THREE.Color(...d.tint));
    const bark = place(hi.bark);
    const list = [
      [d.id + "_rinde", simplify(bark, d.bark, 0.01), barkMat],
      [d.id + "_laub", mergeVertices(place(hi.leaf), 1e-5), leafMat],
      [d.id + "_rinde_lo", simplify(bark, d.bark * LO.bark, 0.02), barkMat],
      [d.id + "_laub_lo", mergeVertices(place(lo.leaf), 1e-5), leafMat],
    ];
    for (const [name, geo, mat] of list) {
      const m = new THREE.Mesh(geo, mat);
      m.name = name;
      meshes.push(m);
      report["baeume/" + name] = tris(geo);
    }
  }
  out.baeume = await exportGLB(meshes);
}

window.__done = { report, out };
