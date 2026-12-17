// Rathausplatz: Rathaus (Saeulen, Kuppel), nasser Steinplatz mit Spiegelung, Baeume, Laternen, Haeuser.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { Tree } from "../vendor/ez-tree.es.js";
import { pbr, loadGLTF, QUALITY } from "./core.js";

// ---------- Hilfen ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Box-Projektion: UV in Metern / Massstab, je nach Flaechenrichtung
function worldUV(geo, scale) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

class Builder {
  constructor() { this.parts = new Map(); }
  add(key, geo) {
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(geo);
  }
  box(key, w, h, d, x, y, z, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    this.add(key, g);
  }
  build(materials, uvScale, parent, { cast = true, receive = true } = {}) {
    for (const [key, list] of this.parts) {
      const geos = list.map((g) => {
        let gg = g.index ? g.toNonIndexed() : g;
        if (!gg.attributes.normal) gg.computeVertexNormals();
        for (const k of Object.keys(gg.attributes)) if (!["position", "normal", "uv"].includes(k)) gg.deleteAttribute(k);
        if (uvScale[key] !== null) gg = worldUV(gg, uvScale[key] ?? 3);
        return gg;
      });
      const merged = mergeGeometries(geos, false);
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.castShadow = cast; mesh.receiveShadow = receive;
      mesh.name = key;
      parent.add(mesh);
    }
  }
}

function textTexture(text, { w = 2048, h = 160, color = "#d9b56a", font = "600 112px Georgia, 'Times New Roman', serif", spacing = 28 } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  x.clearRect(0, 0, w, h);
  x.font = font;
  x.textAlign = "center"; x.textBaseline = "middle";
  x.letterSpacing = spacing + "px";
  x.fillStyle = "rgba(0,0,0,0.35)";
  x.fillText(text, w / 2 + 3, h / 2 + 5);
  x.fillStyle = color;
  x.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function interiorTexture() {
  // Blick in ein beleuchtetes Zimmer: warmes Licht, Vorhaenge, Fensterkreuz
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#ffe2a8"); g.addColorStop(0.55, "#ffc777"); g.addColorStop(1, "#a8642c");
  x.fillStyle = g; x.fillRect(0, 0, 128, 256);
  const cg = x.createLinearGradient(0, 0, 30, 0);
  cg.addColorStop(0, "#7a3b1f"); cg.addColorStop(1, "rgba(122,59,31,0)");
  x.fillStyle = cg; x.fillRect(0, 0, 34, 256);
  x.save(); x.translate(128, 0); x.scale(-1, 1); x.fillStyle = cg; x.fillRect(0, 0, 34, 256); x.restore();
  x.fillStyle = "#3a2a1c"; x.fillRect(60, 0, 8, 256); x.fillRect(0, 96, 128, 7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- Nasser Boden mit Spiegelung ----------
function makeWetGround(size, reflectRes, wetness) {
  const mat = pbr("large_grey_tiles", "2k", [size / 4.2, size / 4.2], { color: new THREE.Color(0.93, 0.92, 0.9) });
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = "boden";

  let reflector = null;
  const reflMatrix = new THREE.Matrix4();
  if (reflectRes > 0) {
    reflector = new Reflector(new THREE.PlaneGeometry(size, size), {
      textureWidth: Math.round(innerWidth * reflectRes), textureHeight: Math.round(innerHeight * reflectRes), clipBias: 0.003,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0.0;
    reflector.material.colorWrite = false;
    reflector.material.depthWrite = false;
    reflector.renderOrder = -1;
    const rt = reflector.getRenderTarget();
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    const tm = reflector.material.uniforms.textureMatrix.value;
    reflector.onAfterRender = () => {
      reflector.updateMatrixWorld();
      reflMatrix.copy(tm).multiply(reflector.matrixWorld.clone().invert());
    };
  }
  const uniforms = { uWet: { value: wetness }, tRefl: { value: reflector ? reflector.getRenderTarget().texture : null }, reflMatrix: { value: reflMatrix }, uHasRefl: { value: reflector ? 1 : 0 } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vWPos;
uniform float uWet; uniform sampler2D tRefl; uniform mat4 reflMatrix; uniform float uHasRefl;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
float gPuddle;`)
      .replace("#include <map_fragment>", `#include <map_fragment>
gPuddle = smoothstep(0.50, 0.62, fbm(vWPos.xz*0.09 + 3.0)) * uWet;
float damp = uWet * 0.8;
diffuseColor.rgb *= mix(1.0, 0.62, max(damp, gPuddle));`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, roughnessFactor*0.45, uWet);
roughnessFactor = mix(roughnessFactor, 0.03, gPuddle);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
normal = normalize(mix(normal, normalize(vNormal), gPuddle*0.9));`)
      .replace("#include <opaque_fragment>", `
if (uHasRefl > 0.5) {
  vec4 rp = reflMatrix * vec4(vWPos, 1.0);
  vec2 ruv = rp.xy / rp.w;
  vec3 V = normalize(cameraPosition - vWPos);
  vec3 N = normal; // Sichtraum
  ruv += (N.xz) * 0.012 * (1.0 - gPuddle);
  float lod = mix(4.5, 0.4, gPuddle) * (1.0 - uWet*0.35);
  vec3 rc = textureLod(tRefl, ruv, lod).rgb;
  float cosv = clamp(V.y, 0.0, 1.0);
  float fres = 0.03 + 0.97 * pow(1.0 - cosv, 5.0);
  float k = clamp(mix(uWet*0.35, 1.0, gPuddle) * mix(0.25, 1.0, fres), 0.0, 1.0);
  outgoingLight = mix(outgoingLight, outgoingLight*0.55 + rc, k);
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "wetground";
  return { mesh, reflector, uniforms };
}

// ---------- Rathaus ----------
function buildRathaus(parent, mats, night) {
  const B = new Builder();
  const g = new THREE.Group();
  g.name = "rathaus";
  const FZ = -40; // Vorderkante Fassade
  const W = 58, D = 24, PL = 1.8, H = 15.5; // Breite, Tiefe, Sockel, Hoehe ueber Sockel
  const cz = FZ - D / 2;
  // Sockel (dunkler, mit Fugen) und Hauptkoerper
  B.box("sockel", W + 0.6, PL, D + 0.6, 0, 0, cz);
  B.box("wand", W, H, D, 0, PL, cz);
  // Eck-Risalite
  for (const sx of [-1, 1]) {
    B.box("wand", 9, H + 1.2, 1.2, sx * (W / 2 - 4.5), PL, FZ + 0.6 - 0.01);
    B.box("stuck", 9.6, 0.7, 1.8, sx * (W / 2 - 4.5), PL + H + 1.2, FZ + 0.6);
    // Pilaster am Risalit
    for (const px of [-4.2, 4.2]) B.box("stuck", 0.8, H + 1.2, 0.35, sx * (W / 2 - 4.5) + px, PL, FZ + 1.3);
  }
  // Mittelrisalit hinter den Saeulen
  B.box("wand", 24, H, 1.5, 0, PL, FZ + 0.75 - 0.01);
  // Gesimse
  B.box("stuck", W + 1.2, 0.5, D + 1.2, 0, PL - 0.05, cz);
  B.box("stuck", W + 0.5, 0.35, 0.5, 0, PL + 6.6, FZ + 0.2);
  B.box("stuck", W + 1.6, 0.9, D + 1.6, 0, PL + H, cz);
  B.box("stuck", W + 2.0, 0.35, D + 2.0, 0, PL + H + 0.9, cz);
  // Attika mit Balustrade
  B.box("wand", W - 2, 1.4, D - 2, 0, PL + H + 1.25, cz);
  const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.0, 10);
  for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 0.6) {
    if (Math.abs(x) < 12.5) continue;
    const p = postGeo.clone(); p.translate(x, PL + H + 1.25 + 0.5, FZ - 0.4); B.add("stuck", p);
  }
  B.box("stuck", W - 1.6, 0.22, 0.6, 0, PL + H + 2.25, FZ - 0.4);

  // Saeulenvorhalle: Stufen, 6 Saeulen, Gebaelk, Giebel
  const PX = 22, steps = 9, stepH = PL / steps;
  for (let i = 0; i < steps; i++) B.box("sockel", PX + 6 - i * 0.2, stepH, 0.42, 0, i * stepH, FZ + 7.4 - i * 0.42);
  B.box("sockel", PX + 4, PL, 6.6, 0, 0, FZ + 3.0);
  const colH = 11.2, colR = 0.62;
  const prof = [];
  prof.push(new THREE.Vector2(0, 0), new THREE.Vector2(colR * 1.35, 0), new THREE.Vector2(colR * 1.35, 0.25), new THREE.Vector2(colR * 1.22, 0.32), new THREE.Vector2(colR * 1.18, 0.5), new THREE.Vector2(colR * 1.05, 0.62));
  for (let i = 0; i <= 12; i++) { const t = i / 12; prof.push(new THREE.Vector2(colR * (1 - 0.13 * t * t), 0.7 + t * (colH - 1.9))); }
  prof.push(new THREE.Vector2(colR * 0.95, colH - 1.1), new THREE.Vector2(colR * 1.25, colH - 0.7), new THREE.Vector2(colR * 1.5, colH - 0.45), new THREE.Vector2(colR * 1.55, colH - 0.3), new THREE.Vector2(0, colH - 0.3));
  const colGeo = new THREE.LatheGeometry(prof, 28);
  // Kannelierung ueber Normalen (feine Rillen)
  {
    const p = colGeo.attributes.position, n = colGeo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y < 0.75 || y > colH - 1.2) continue;
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const r = Math.hypot(p.getX(i), p.getZ(i));
      const k = 1 - 0.035 * Math.max(0, Math.cos(a * 20));
      p.setX(i, Math.cos(a) * r * k); p.setZ(i, Math.sin(a) * r * k);
    }
    colGeo.computeVertexNormals();
    void n;
  }
  const capGeo = new THREE.BoxGeometry(colR * 3.3, 0.32, colR * 3.3);
  const colZ = FZ + 4.6;
  const colXs = [-10, -6, -2, 2, 6, 10];
  for (const x of colXs) {
    const c = colGeo.clone(); c.translate(x, PL, colZ); B.add("saeule", c);
    const cap = capGeo.clone(); cap.translate(x, PL + colH - 0.3 + 0.16, colZ); B.add("stuck", cap);
    const base = new THREE.BoxGeometry(colR * 3, 0.3, colR * 3); base.translate(x, PL + 0.15, colZ); B.add("sockel", base);
  }
  const entY = PL + colH - 0.14;
  B.box("stuck", PX + 1.6, 0.6, 6.2, 0, entY, FZ + 2.6);
  B.box("wand", PX + 1.2, 1.3, 5.9, 0, entY + 0.6, FZ + 2.6);
  B.box("stuck", PX + 2.2, 0.45, 6.6, 0, entY + 1.9, FZ + 2.6);
  // Giebel (Dreieck)
  const tri = new THREE.Shape();
  tri.moveTo(-(PX + 2.2) / 2, 0); tri.lineTo((PX + 2.2) / 2, 0); tri.lineTo(0, 4.2); tri.lineTo(-(PX + 2.2) / 2, 0);
  const ped = new THREE.ExtrudeGeometry(tri, { depth: 6.4, bevelEnabled: false });
  ped.translate(0, entY + 2.35, FZ - 0.6);
  B.add("wand", ped);
  // Giebel-Rahmen
  const len = Math.hypot((PX + 2.2) / 2, 4.2), ang = Math.atan2(4.2, (PX + 2.2) / 2);
  for (const s of [-1, 1]) {
    const r = new THREE.BoxGeometry(len + 0.5, 0.42, 0.6);
    r.rotateZ(s * ang); r.translate(-s * (PX + 2.2) / 4, entY + 2.35 + 2.1, FZ + 5.95);
    B.add("stuck", r);
    const rr = new THREE.BoxGeometry(len + 0.5, 0.3, 6.8);
    rr.rotateZ(s * ang); rr.translate(-s * (PX + 2.2) / 4, entY + 2.55 + 2.1, FZ + 2.6);
    B.add("dach", rr);
  }
  // Dachflaeche
  B.box("dach", W - 3, 0.25, D - 3, 0, PL + H + 2.5, cz);

  // Kuppel: Tambour mit Saeulen + Kupferkuppel + Laterne
  const dz = cz - 1, dy = PL + H + 2.75;
  const drum = new THREE.CylinderGeometry(7, 7, 5.2, 48, 1, true); drum.translate(0, dy + 2.6, dz); B.add("wand", drum);
  const drumTop = new THREE.CylinderGeometry(7.6, 7.6, 0.7, 48); drumTop.translate(0, dy + 5.55, dz); B.add("stuck", drumTop);
  const drumBase = new THREE.CylinderGeometry(7.6, 7.8, 0.8, 48); drumBase.translate(0, dy + 0.4, dz); B.add("stuck", drumBase);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const c = new THREE.CylinderGeometry(0.28, 0.3, 4.4, 12);
    c.translate(Math.cos(a) * 7.35, dy + 3.0, dz + Math.sin(a) * 7.35);
    B.add("stuck", c);
  }
  const domeGeo = new THREE.SphereGeometry(7.3, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  domeGeo.scale(1, 1.08, 1);
  // Rippen auf der Kuppel
  {
    const p = domeGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.012 * Math.pow(Math.max(0, Math.cos(a * 16)), 24);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    domeGeo.computeVertexNormals();
  }
  domeGeo.translate(0, dy + 5.9, dz);
  B.add("kupfer", domeGeo);
  const lan = new THREE.CylinderGeometry(1.25, 1.35, 2.6, 24); lan.translate(0, dy + 5.9 + 7.6 + 1.3, dz); B.add("stuck", lan);
  const lanDome = new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); lanDome.translate(0, dy + 5.9 + 7.6 + 2.6, dz); B.add("kupfer", lanDome);
  const pole = new THREE.CylinderGeometry(0.06, 0.08, 6, 8); pole.translate(0, dy + 5.9 + 7.6 + 4.0 + 3, dz); B.add("metall", pole);

  // Fenster: Nische, Rahmen, Verdachung, Brett; Glas getrennt (Tag: spiegelnd, Nacht: beleuchtet)
  const winSpots = [];
  const floors = [{ y: PL + 1.4, h: 3.6 }, { y: PL + 8.0, h: 3.9 }];
  for (const f of floors) {
    for (let x = -W / 2 + 2.6; x <= W / 2 - 2.6; x += 3.4) {
      if (Math.abs(x) < 12.2) continue;
      const corner = Math.abs(Math.abs(x) - (W / 2 - 4.5)) < 4.3;
      const z = corner ? FZ + 1.2 : FZ;
      winSpots.push({ x, y: f.y, h: f.h, z, w: 1.65 });
    }
    for (const x of [-7.8, -3.9, 0, 3.9, 7.8]) winSpots.push({ x, y: f.y, h: f.h, z: FZ + 1.5, w: 1.65, mid: true });
  }
  // Seitenfenster (sichtbar bei schraegem Blick)
  for (const sx of [-1, 1]) for (const f of floors) for (let z = FZ - 3; z > FZ - D + 2; z -= 3.6) winSpots.push({ side: sx, x: sx * W / 2, y: f.y, h: f.h, z, w: 1.6 });
  for (const s of winSpots) {
    if (s.side) {
      B.box("stuck", 0.3, 0.28, s.w + 0.7, s.x + s.side * 0.12, s.y + s.h + 0.05, s.z);
      B.box("stuck", 0.35, 0.16, s.w + 0.4, s.x + s.side * 0.12, s.y - 0.16, s.z);
    } else {
      B.box("stuck", s.w + 0.5, 0.18, 0.3, s.x, s.y + s.h, s.z + 0.12); // Sturz
      B.box("stuck", s.w + 0.9, 0.3, 0.45, s.x, s.y + s.h + 0.18, s.z + 0.15); // Verdachung
      B.box("stuck", s.w + 0.4, 0.16, 0.38, s.x, s.y - 0.16, s.z + 0.15); // Fensterbrett
      B.box("stuck", 0.18, s.h, 0.22, s.x - s.w / 2 - 0.09, s.y, s.z + 0.08);
      B.box("stuck", 0.18, s.h, 0.22, s.x + s.w / 2 + 0.09, s.y, s.z + 0.08);
    }
  }
  // Pilaster zwischen den Fenstern
  for (let x = -W / 2 + 0.9; x <= W / 2 - 0.9; x += 3.4) {
    if (Math.abs(x) < 12.8 || Math.abs(Math.abs(x) - (W / 2 - 4.5)) < 5) continue;
    B.box("stuck", 0.55, H - 0.2, 0.22, x + 1.7, PL + 0.1, FZ + 0.1);
  }
  // Hauptportal
  B.box("stuck", 4.4, 0.6, 0.5, 0, PL + 5.6, FZ + 1.6);
  B.box("stuck", 0.5, 5.6, 0.45, -2.2, PL, FZ + 1.6);
  B.box("stuck", 0.5, 5.6, 0.45, 2.2, PL, FZ + 1.6);

  B.build(mats, { wand: 3.2, sockel: 2.4, stuck: 1.6, saeule: null, kupfer: 4, dach: 3, metall: null }, g);

  // Glas
  const glassGeo = new THREE.PlaneGeometry(1, 1);
  const lit = [], dark = [];
  const r = rng(7);
  for (const s of winSpots) {
    const m = new THREE.Matrix4();
    if (s.side) m.compose(new THREE.Vector3(s.x + s.side * 0.02, s.y + s.h / 2, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.side * Math.PI / 2, 0)), new THREE.Vector3(s.w, s.h, 1));
    else m.compose(new THREE.Vector3(s.x, s.y + s.h / 2, s.z + 0.02), new THREE.Quaternion(), new THREE.Vector3(s.w, s.h, 1));
    (night > 0 && r() < 0.78 ? lit : dark).push({ m, k: 0.55 + r() * 0.7 });
  }
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1b2430, roughness: 0.06, metalness: 0.0, envMapIntensity: 1.4, ior: 1.5, specularIntensity: 1 });
  const darkMesh = new THREE.InstancedMesh(glassGeo, glassMat, Math.max(1, dark.length));
  dark.forEach((d, i) => darkMesh.setMatrixAt(i, d.m));
  darkMesh.count = dark.length;
  g.add(darkMesh);
  if (lit.length) {
    const litMat = new THREE.MeshBasicMaterial({ map: interiorTexture(), color: new THREE.Color(1, 1, 1) });
    const litMesh = new THREE.InstancedMesh(glassGeo, litMat, lit.length);
    lit.forEach((d, i) => { litMesh.setMatrixAt(i, d.m); litMesh.setColorAt(i, new THREE.Color(1.6, 1.35, 1.0).multiplyScalar(d.k * night)); });
    g.add(litMesh);
  }
  // Portal-Tuer (warm beleuchtet bei Nacht)
  const doorMat = night > 0
    ? new THREE.MeshBasicMaterial({ map: interiorTexture(), color: new THREE.Color(1.9, 1.5, 1.05).multiplyScalar(night) })
    : new THREE.MeshPhysicalMaterial({ color: 0x2a1d14, roughness: 0.35, clearcoat: 0.4 });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 5.5), doorMat);
  door.position.set(0, PL + 2.75, FZ + 1.52);
  g.add(door);

  // Inschrift im Fries
  const insTex = textTexture("RATHAUS", { h: 200, color: night > 0 ? "#f0cf7f" : "#6e4c1c", font: "700 150px Georgia, 'Times New Roman', serif", spacing: 46 });
  const ins = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.76), new THREE.MeshStandardMaterial({ map: insTex, transparent: true, alphaTest: 0.05, metalness: 0.55, roughness: 0.32, color: 0xffffff, emissive: new THREE.Color(night > 0 ? 0xb07a2a : 0x000000), emissiveMap: insTex, emissiveIntensity: night > 0 ? 0.9 : 0 }));
  ins.position.set(0, entY + 1.25, FZ + 5.57);
  g.add(ins);
  // Uhr im Giebel
  const clockTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d");
    x.fillStyle = "#f4eedf"; x.beginPath(); x.arc(256, 256, 250, 0, 7); x.fill();
    x.strokeStyle = "#b8913f"; x.lineWidth = 22; x.beginPath(); x.arc(256, 256, 238, 0, 7); x.stroke();
    x.fillStyle = "#2b2620"; x.font = "600 54px Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle";
    ["XII", "III", "VI", "IX"].forEach((t, i) => { const a = i * Math.PI / 2 - Math.PI / 2; x.fillText(t, 256 + Math.cos(a) * 180, 256 + Math.sin(a) * 180); });
    x.lineCap = "round"; x.strokeStyle = "#2b2620";
    x.lineWidth = 16; x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + 110 * Math.cos(-2.2), 256 + 110 * Math.sin(-2.2)); x.stroke();
    x.lineWidth = 10; x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + 170 * Math.cos(-0.75), 256 + 170 * Math.sin(-0.75)); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.4, emissive: night > 0 ? 0xffe9c0 : 0x000000, emissiveMap: clockTex, emissiveIntensity: night > 0 ? 0.32 * night : 0 }));
  clock.position.set(0, entY + 2.35 + 1.55, FZ + 5.81);
  g.add(clock);

  // Fahnen
  const flagTex = (cols) => { const c = document.createElement("canvas"); c.width = 300; c.height = 180; const x = c.getContext("2d"); cols.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, i * 60, 300, 60); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const flagGeo = new THREE.PlaneGeometry(3.0, 1.8, 24, 8);
  {
    const p = flagGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 1.5) / 3; p.setZ(i, Math.sin(u * 7.5) * 0.18 * u); p.setY(i, p.getY(i) - u * u * 0.25); }
    flagGeo.computeVertexNormals();
    flagGeo.translate(1.5, 0, 0);
  }
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex(["#111111", "#c8102e", "#f2c200"]), side: THREE.DoubleSide, roughness: 0.8 });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.05, dy + 5.9 + 7.6 + 4 + 5.1, dz);
  flag.rotation.y = -0.5;
  flag.castShadow = true;
  g.add(flag);
  // Stadtflagge (frei erfunden): Dunkelblau mit goldenem Stern
  const cityFlag = (() => {
    const c = document.createElement("canvas"); c.width = 300; c.height = 180; const x = c.getContext("2d");
    x.fillStyle = "#14254d"; x.fillRect(0, 0, 300, 180);
    x.fillStyle = "#d9b25a"; x.fillRect(0, 150, 300, 12);
    x.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 26 : 62, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(150 + Math.cos(a) * r, 78 + Math.sin(a) * r); }
    x.closePath(); x.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  for (const sx of [-1, 1]) {
    const pp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 8), mats.metall);
    pp.position.set(sx * (W / 2 - 4.5), PL + H + 1.9 + 2.1, FZ + 0.3);
    g.add(pp);
    const f2 = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ map: cityFlag, side: THREE.DoubleSide, roughness: 0.8 }));
    f2.scale.setScalar(0.6);
    f2.position.set(sx * (W / 2 - 4.5) + 0.04, PL + H + 1.9 + 3.6, FZ + 0.3);
    f2.rotation.y = -0.6;
    g.add(f2);
  }
  parent.add(g);
  return { group: g, frontZ: FZ, colZ, colXs, PL, entY, domeY: dy };
}

// ---------- Haeuserzeilen ----------
function buildHouses(parent, mats, night, seed) {
  const B = new Builder();
  const g = new THREE.Group();
  const r = rng(seed);
  const lit = [], dark = [], shops = [];
  const rows = [
    { x: -34, face: 1, z0: -78, z1: 38 },
    { x: 34, face: -1, z0: -78, z1: 38 },
  ];
  const palette = [0xe9dcc4, 0xd9c7a8, 0xc9b79c, 0xe4d6c2, 0xd4b89a, 0xbfc3c4, 0xe0cfb2];
  const wallMats = new Map();
  for (const row of rows) {
    let z = row.z0;
    while (z < row.z1) {
      const w = 11 + Math.floor(r() * 3) * 2;
      const floors = 4 + Math.floor(r() * 2);
      const fh = 3.4;
      const h = 4.4 + floors * fh;
      const d = 14;
      const cx = row.x - row.face * d / 2;
      const zc = z + w / 2;
      const key = "haus" + Math.floor(r() * palette.length);
      if (!wallMats.has(key)) wallMats.set(key, palette[+key.slice(4)]);
      B.add(key, Object.assign(new THREE.BoxGeometry(d, h, w - 0.1).translate(cx, h / 2, zc)));
      // Gesims, Sockel
      B.add("stuck", new THREE.BoxGeometry(0.7, 0.45, w).translate(row.x + row.face * 0.25, h - 0.45, zc));
      B.add("stuck", new THREE.BoxGeometry(0.35, 0.3, w).translate(row.x + row.face * 0.12, 4.3, zc));
      B.add("sockel", new THREE.BoxGeometry(0.3, 0.6, w).translate(row.x + row.face * 0.1, 0.3, zc));
      // Dach
      const roof = new THREE.BoxGeometry(d - 1, 2.6, w - 0.1);
      { const p = roof.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.25); roof.computeVertexNormals(); }
      roof.translate(cx, h + 1.3, zc);
      B.add("dach", roof);
      // Fenster
      const nwin = Math.floor((w - 2) / 2.6);
      const sp = (w - 2) / nwin;
      for (let f = 0; f < floors; f++) {
        const y = 4.4 + f * fh + 0.9;
        for (let i = 0; i < nwin; i++) {
          const wz = z + 1 + sp * (i + 0.5);
          B.add("stuck", new THREE.BoxGeometry(0.2, 0.14, 1.6).translate(row.x + row.face * 0.08, y - 0.1, wz));
          B.add("stuck", new THREE.BoxGeometry(0.16, 0.22, 1.5).translate(row.x + row.face * 0.06, y + 1.75, wz));
          const m = new THREE.Matrix4().compose(new THREE.Vector3(row.x + row.face * 0.02, y + 0.85, wz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, row.face * Math.PI / 2, 0)), new THREE.Vector3(1.2, 1.7, 1));
          (night > 0 && r() < 0.55 ? lit : dark).push({ m, k: 0.4 + r() * 0.8, warm: r() });
        }
      }
      // Laden im Erdgeschoss
      const m = new THREE.Matrix4().compose(new THREE.Vector3(row.x + row.face * 0.03, 2.0, zc), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, row.face * Math.PI / 2, 0)), new THREE.Vector3(w - 2.4, 2.9, 1));
      shops.push({ m, k: 0.7 + r() * 0.5 });
      B.add("metall", new THREE.BoxGeometry(1.2, 0.12, w - 2).translate(row.x + row.face * 0.6, 3.75, zc));
      z += w;
    }
  }
  for (const [k, col] of wallMats) {
    const m = mats.wand.clone();
    m.color = new THREE.Color(col).multiplyScalar(1.0);
    mats[k] = m;
  }
  const uv = { stuck: 1.6, sockel: 2.4, dach: 3, metall: null };
  for (const k of wallMats.keys()) uv[k] = 3;
  B.build(mats, uv, g);
  const glassGeo = new THREE.PlaneGeometry(1, 1);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x1d2630, roughness: 0.08, envMapIntensity: 1.3 });
  const dm = new THREE.InstancedMesh(glassGeo, glassMat, dark.length || 1);
  dark.forEach((d, i) => dm.setMatrixAt(i, d.m)); dm.count = dark.length; g.add(dm);
  if (lit.length) {
    const lm = new THREE.InstancedMesh(glassGeo, new THREE.MeshBasicMaterial({ map: interiorTexture() }), lit.length);
    lit.forEach((d, i) => { lm.setMatrixAt(i, d.m); lm.setColorAt(i, new THREE.Color(1.5, d.warm > 0.7 ? 1.45 : 1.15, d.warm > 0.7 ? 1.3 : 0.8).multiplyScalar(d.k * night)); });
    g.add(lm);
  }
  const shopMat = night > 0
    ? new THREE.MeshBasicMaterial({ map: interiorTexture(), color: new THREE.Color(1.7, 1.45, 1.1).multiplyScalar(night) })
    : new THREE.MeshPhysicalMaterial({ color: 0x27313a, roughness: 0.05, envMapIntensity: 1.5 });
  const sm = new THREE.InstancedMesh(glassGeo, shopMat, shops.length);
  shops.forEach((d, i) => sm.setMatrixAt(i, d.m));
  g.add(sm);
  parent.add(g);
}

// ---------- Baeume (EZ-Tree, MIT) ----------
async function makeTrees(count) {
  const presets = ["Ash Medium", "Oak Medium", "Aspen Medium"];
  const out = [];
  for (let i = 0; i < count; i++) {
    const t = new Tree();
    t.loadPreset(presets[i % presets.length]);
    t.options.seed = 1234 + i * 97;
    t.options.leaves.count = QUALITY === "hoch" ? t.options.leaves.count : Math.round(t.options.leaves.count * 0.6);
    t.generate();
    t.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const bb = new THREE.Box3().setFromObject(t);
    const s = 8.5 / (bb.max.y - bb.min.y);
    t.scale.setScalar(s);
    out.push(t);
  }
  return out;
}

// ---------- Platz zusammenbauen ----------
export async function buildCity(scene, { time = "abend" } = {}) {
  const night = time === "nacht" ? 1 : time === "abend" ? 0.85 : 0;
  const wet = time === "tag" ? 0.12 : time === "abend" ? 0.75 : 0.85;
  const root = new THREE.Group();
  scene.add(root);

  const mats = {
    wand: pbr("marble_01", "2k", [1, 1], { color: new THREE.Color(1.0, 0.97, 0.92) }),
    sockel: pbr("marble_01", "2k", [1, 1], { color: new THREE.Color(0.72, 0.69, 0.64) }),
    stuck: pbr("white_stucco", "1k", [1, 1], { color: new THREE.Color(0.98, 0.95, 0.88) }),
    saeule: pbr("white_stucco", "1k", [3, 6], { color: new THREE.Color(0.97, 0.94, 0.88) }),
    kupfer: pbr("green_metal_rust", "1k", [1, 1], { color: new THREE.Color(0.75, 1.0, 0.92), metalness: 0.6 }),
    dach: pbr("grey_roof_tiles_02", "1k", [1, 1], { color: new THREE.Color(0.7, 0.68, 0.68) }),
    metall: new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.85, roughness: 0.35 }),
  };
  mats.wand.normalScale = new THREE.Vector2(0.6, 0.6);

  // Boden
  const reflRes = QUALITY === "hoch" ? 0.5 : QUALITY === "mittel" ? 0.35 : 0;
  const ground = makeWetGround(240, reflRes, wet);
  root.add(ground.mesh);
  if (ground.reflector) root.add(ground.reflector);

  // Strassen links/rechts
  const asphalt = pbr("clean_asphalt", "1k", [4, 60], { color: new THREE.Color(0.8, 0.8, 0.8) });
  for (const sx of [-1, 1]) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(10, 240).rotateX(-Math.PI / 2), asphalt);
    road.position.set(sx * 23.6, 0.015, 0);
    road.receiveShadow = true;
    root.add(road);
    // Bordstein
    const curb = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 240), mats.sockel);
    curb.position.set(sx * 18.45, 0.07, 0); curb.receiveShadow = true; curb.castShadow = true;
    root.add(curb);
    const curb2 = curb.clone(); curb2.position.x = sx * 28.75; root.add(curb2);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(5.3, 240).rotateX(-Math.PI / 2), pbr("herringbone_pavement", "1k", [2.5, 110], { color: new THREE.Color(0.85, 0.83, 0.8) }));
    walk.position.set(sx * 31.4, 0.02, 0); walk.receiveShadow = true; root.add(walk);
  }

  const rat = buildRathaus(root, mats, night);
  buildHouses(root, { ...mats }, night, 11);

  // Laternen (Poly Haven, CC0)
  const lampG = await loadGLTF("assets/models/street_lamp_01/street_lamp_01_1k.gltf");
  const lampProto = lampG.scene;
  lampProto.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const lampPos = [];
  for (let z = -30; z <= 26; z += 8) for (const sx of [-1, 1]) lampPos.push([sx * 7.2, z]);
  for (let z = -60; z <= 34; z += 14) for (const sx of [-1, 1]) lampPos.push([sx * 19.4, z]);
  const lights = [];
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.55).multiplyScalar(night > 0 ? 9 * night : 0.6) });
  for (const [x, z] of lampPos) {
    const l = lampProto.clone();
    l.position.set(x, 0, z);
    root.add(l);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), bulbMat);
    bulb.position.set(x, 3.42, z);
    root.add(bulb);
    lights.push(new THREE.Vector3(x, 3.35, z));
  }

  // Baeume in Reihen mit Baumscheiben
  const variants = await makeTrees(3);
  const treeSpots = [];
  for (let z = -26; z <= 30; z += 8) for (const sx of [-1, 1]) treeSpots.push([sx * 12.5, z + 4]);
  for (let z = -60; z <= 30; z += 14) for (const sx of [-1, 1]) treeSpots.push([sx * 21.2 + sx * 7.4, z + 7]);
  const grate = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.9 }));
  treeSpots.forEach(([x, z], i) => {
    const t = variants[i % variants.length].clone();
    t.position.set(x, 0, z);
    t.rotation.y = i * 1.7;
    root.add(t);
    const gr = grate.clone(); gr.position.set(x, 0.03, z); gr.receiveShadow = true; root.add(gr);
  });

  // Baenke (Poly Haven, CC0) zwischen den Baeumen
  const benchG = await loadGLTF("assets/models/bench/modular_street_seating_1k.gltf");
  const bench = new THREE.Group();
  for (const o of [...benchG.scene.children]) {
    if (/^connector|seat_bench|suspended_support_02/.test(o.name)) continue;
    bench.add(o.clone());
  }
  bench.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  for (let z = -22; z <= 26; z += 16) for (const sx of [-1, 1]) {
    const b = bench.clone();
    b.position.set(sx * 10.0 + 1.16 * -sx, 0, z);
    b.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    root.add(b);
  }
  // Pflanzkuebel mit Straeuchern vor dem Rathaus
  const shrubG = await loadGLTF("assets/models/shrub_04/shrub_04_1k.gltf");
  const shrub = shrubG.scene;
  const planterMat = mats.sockel;
  for (const sx of [-1, 1]) for (const k of [0, 1]) {
    const x = sx * (16 + k * 6), z = rat.frontZ + 9;
    const p = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.7, 2.2), planterMat);
    p.position.set(x, 0.35, z); p.castShadow = true; p.receiveShadow = true; root.add(p);
    const soil = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.05, 1.9), new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 1 }));
    soil.position.set(x, 0.7, z); root.add(soil);
    for (let i = 0; i < 4; i++) {
      const s = shrub.clone(); s.scale.setScalar(4.2); s.position.set(x - 1.6 + i * 1.05, 0.68, z + (i % 2) * 0.3 - 0.15); s.rotation.y = i;
      s.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      root.add(s);
    }
  }

  return { root, rathaus: rat, lights, ground, mats, night, wet };
}
