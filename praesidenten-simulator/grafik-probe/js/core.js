// Grundgeruest: Renderer, Nachbearbeitung (Umgebungsverdeckung, Leuchten, Kantenglaettung), Himmel, Lader.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";

export const params = new URLSearchParams(location.search);
export const QUALITY = params.get("q") || (matchMedia("(pointer: coarse)").matches ? "mittel" : "hoch");

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  const dpr = Math.min(window.devicePixelRatio || 1, QUALITY === "hoch" ? 2 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createComposer(renderer, scene, camera, { ao = true, bloom = [0.35, 0.55, 0.9], dof = null } = {}) {
  const w = innerWidth, h = innerHeight;
  const target = new THREE.WebGLRenderTarget(w * renderer.getPixelRatio(), h * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  let gtao = null;
  if (ao && QUALITY !== "niedrig") {
    gtao = new GTAOPass(scene, camera, w, h);
    gtao.output = GTAOPass.OUTPUT.Default;
    gtao.blendIntensity = 0.9;
    gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 12 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    composer.addPass(gtao);
  }
  let bokeh = null;
  if (dof) {
    bokeh = new BokehPass(scene, camera, { focus: dof.focus, aperture: dof.aperture, maxblur: dof.maxblur });
    composer.addPass(bokeh);
  }
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), bloom[0], bloom[1], bloom[2]);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  composer.addPass(new SMAAPass());
  composer.setPixelRatio(renderer.getPixelRatio());
  addEventListener("resize", () => {
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  return { composer, gtao, bloom: bloomPass, bokeh };
}

const gltfLoader = new GLTFLoader();
export const loadGLTF = (url) => gltfLoader.loadAsync(url);

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
export function tex(url, { srgb = false, repeat = [1, 1], aniso = 8 } = {}) {
  const key = url + repeat.join(",");
  if (texCache.has(key)) return texCache.get(key);
  const t = texLoader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}

// Poly-Haven-Oberflaeche: diff (Farbe), nor_gl (Relief), arm (AO/Rauheit/Metall)
export function pbr(name, res, repeat, extra = {}) {
  const base = `assets/tex/${name}/${name}_`;
  const m = new THREE.MeshStandardMaterial({
    map: tex(`${base}diff_${res}.jpg`, { srgb: true, repeat }),
    normalMap: tex(`${base}nor_gl_${res}.jpg`, { repeat }),
    roughnessMap: tex(`${base}arm_${res}.jpg`, { repeat }),
    metalnessMap: tex(`${base}arm_${res}.jpg`, { repeat }),
    aoMap: tex(`${base}arm_${res}.jpg`, { repeat }),
    roughness: 1,
    metalness: 1,
    ...extra,
  });
  return m;
}

export async function loadSky(renderer, url) {
  const hdr = await new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync(url);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  // hellsten Punkt finden = Sonne/Mond-Richtung
  const { data, width, height } = hdr.image;
  let best = -1, bi = 0;
  const f16 = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < height / 2; y++) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      const l = f16(data[i]) * 0.2126 + f16(data[i + 1]) * 0.7152 + f16(data[i + 2]) * 0.0722;
      if (l > best) { best = l; bi = y * width + x; }
    }
  }
  const u = (bi % width) / width, v = Math.floor(bi / width) / height;
  const phi = u * Math.PI * 2, theta = v * Math.PI;
  const sunDir = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), -Math.sin(phi) * Math.sin(theta)).normalize();
  // Fuer das Umgebungslicht die Sonnenscheibe herausnehmen: sonst hellt sie jede Schattenseite auf
  // und die echten Schatten der Sonnenlampe verschwinden. Der sichtbare Himmel bleibt unveraendert.
  const lums = [];
  for (let i = 0; i < data.length; i += 4 * 97) lums.push(f16(data[i]) * 0.2126 + f16(data[i + 1]) * 0.7152 + f16(data[i + 2]) * 0.0722);
  lums.sort((a, b) => a - b);
  const cap = lums[Math.floor(lums.length * 0.995)] * 1.5;
  const clamped = new Uint16Array(data.length);
  const t16 = THREE.DataUtils.toHalfFloat;
  let cut = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = f16(data[i]), g = f16(data[i + 1]), b = f16(data[i + 2]);
    const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
    if (l > cap) {
      const k = cap / l; cut++;
      clamped[i] = t16(r * k); clamped[i + 1] = t16(g * k); clamped[i + 2] = t16(b * k);
    } else { clamped[i] = data[i]; clamped[i + 1] = data[i + 1]; clamped[i + 2] = data[i + 2]; }
    clamped[i + 3] = data[i + 3];
  }
  const envSrc = new THREE.DataTexture(clamped, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  envSrc.mapping = THREE.EquirectangularReflectionMapping;
  envSrc.colorSpace = hdr.colorSpace;
  envSrc.minFilter = envSrc.magFilter = THREE.LinearFilter;
  envSrc.generateMipmaps = false;
  envSrc.flipY = hdr.flipY;
  envSrc.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(envSrc).texture;
  pmrem.dispose();
  envSrc.dispose();
  return { background: hdr, env, sunDir, peak: best, cap, cut };
}

export function waitFrames(n = 2) {
  return new Promise((res) => {
    const step = () => (n-- <= 0 ? res() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });
}

export function setStatus(text) {
  const el = document.getElementById("laden");
  if (!el) return;
  if (text == null) el.classList.add("weg");
  else el.querySelector("span").textContent = text;
}
