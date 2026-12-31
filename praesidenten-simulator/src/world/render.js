// =====================================================================
//  3D-Stadt · Kino-Bildpipeline
//  • Prozedurale Umgebungs-Map (PMREM) aus dem aktuellen Himmel: Glas,
//    Lack, Metall und Wasser spiegeln Himmel und Horizont
//  • Post-Processing (Stufe Hoch): RenderPass → UnrealBloom (Laternen,
//    Scheinwerfer, Fenster bei Nacht) → OutputPass (ACES-Filmic, sRGB)
//  Spieleentwickler: Niyadim
// =====================================================================
import { PMREMGenerator, Scene, Mesh, SphereGeometry, ShaderMaterial, BackSide, Color, Vector2, Vector3, Vector4, HalfFloatType, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { SKY_HDR_GLSL } from "./sky.js";

// Himmel für die Spiegelungen: Verlauf, Sonne, warmer Boden
export class SkyEnvironment {
  constructor(renderer) {
    this.renderer = renderer;
    this.pmrem = new PMREMGenerator(renderer);
    this.scene = new Scene();
    this.mat = new ShaderMaterial({
      uniforms: { top: { value: new Color() }, horizon: { value: new Color() }, ground: { value: new Color() }, sunDir: { value: new Vector3(0, 1, 0) }, sun: { value: 1 }, skyDay: { value: null }, skyDusk: { value: null }, skyW: { value: new Vector4(0, 0, 0, 0) }, skyOv: { value: new Vector3(0, 1, 0) } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform float sun; varying vec3 vDir;
        ${SKY_HDR_GLSL}
        void main(){ vec3 d = normalize(vDir);
          vec3 sky = mix(horizon, top, pow(max(d.y, 0.0), 0.5));
          if (skyW.w > 0.0) sky = sky * (1.0 - skyW.w) + skyHdr(vec3(d.x, max(d.y, 0.02), d.z));
          vec3 col = d.y > 0.0 ? sky : mix(horizon * 0.85, ground, pow(-d.y, 0.35));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          // Nur ein breiter Schein, keine Sonnenscheibe: die hellte sonst als Rundum-Licht jede
          // Schattenseite auf, und die Schatten der Sonne würden blass (die Sonne selbst ist
          // ein eigenes Richtungslicht mit Glanzpunkten).
          col += vec3(1.0, 0.9, 0.72) * pow(s, 8.0) * 0.35 * sun;
          gl_FragColor = vec4(col, 1.0); }`,
      side: BackSide,
      depthWrite: false,
    });
    this.scene.add(new Mesh(new SphereGeometry(10, 32, 16), this.mat));
    this.rt = null;
    this.last = -99;
  }
  update(sky, ground, force = false) {
    const u = this.mat.uniforms;
    u.top.value.copy(sky.top);
    u.horizon.value.copy(sky.bottom);
    u.ground.value.copy(ground);
    u.sunDir.value.copy(sky.sunDir);
    u.sun.value = sky.mat?.uniforms?.sunStrength?.value ?? 1;
    const su = sky.mat?.uniforms;
    if (su?.skyW) {
      u.skyDay.value = su.skyDay.value;
      u.skyDusk.value = su.skyDusk.value;
      u.skyW.value.copy(su.skyW.value);
      u.skyOv.value.copy(su.skyOv.value);
    }
    const old = this.rt;
    this.rt = this.pmrem.fromScene(this.scene, 0.02);
    old?.dispose();
    return this.rt.texture;
  }
  dispose() {
    this.rt?.dispose();
    this.pmrem.dispose();
    this.mat.dispose();
  }
}

// Innenräume: neutrale Studio-Spiegelung
let roomEnv = null;
export function roomEnvironment(renderer) {
  if (roomEnv) return roomEnv;
  const pm = new PMREMGenerator(renderer);
  roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  return roomEnv;
}
export function resetRoomEnvironment() {
  roomEnv?.dispose();
  roomEnv = null;
}

// Post-Processing nur auf „Hoch“: Bloom + Filmic-Tonemapping
// Umgebungsverdeckung (GTAO) in halber Auflösung: Kontaktschatten in Ecken, an
// Hauswänden, unter Bänken und Autos. Durchsichtiges, Alpha-Laub und unbeleuchtete
// Effektflächen zählen nicht mit (sonst eckige Flecken um Blattkarten).
class CityAO extends GTAOPass {
  setSize(w, h) {
    super.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }
  overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      cache.set(o, o.visible);
      const m = o.material;
      // noAO: hell erleuchtete Schaufenster-Innenräume (sonst graue Rauschflecken auf weißem Boden)
      // aoKeep: fast undurchsichtig (Gesicht mit weichem Hals-Rand) – zählt mit, sonst schimmern Haare dahinter durch
      if (o.isPoints || o.isLine || o.isSprite || o.userData.noAO || (!o.userData.aoKeep && m && !Array.isArray(m) && (m.transparent || m.alphaTest > 0 || m.isMeshBasicMaterial || m.isShaderMaterial))) o.visible = false;
    });
  }
}

export class PostFX {
  constructor(renderer, scene, camera, { samples = 4, ao = false } = {}) {
    const size = renderer.getDrawingBufferSize(new Vector2());
    const rt = new WebGLRenderTarget(size.x, size.y, { type: HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, camera);
    this.bloom = new UnrealBloomPass(new Vector2(size.x / 2, size.y / 2), 0.45, 0.55, 0.92);
    this.output = new OutputPass();
    this.composer.addPass(this.renderPass);
    if (ao) {
      this.ao = new CityAO(scene, camera, size.x >> 1, size.y >> 1, {}, { radius: 1.6, distanceExponent: 1.0, thickness: 2.0, scale: 1.45, samples: 12, distanceFallOff: 1.0, screenSpaceRadius: false }, { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, samples: 12 });
      this.ao.blendIntensity = 1.0;
      this.composer.addPass(this.ao);
    }
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.output);
  }
  disableAO() {
    if (!this.ao) return;
    this.composer.removePass(this.ao);
    this.ao.dispose?.();
    this.ao = null;
  }
  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }
  // Nachts stärker (Laternen, Fenster, Scheinwerfer), tagsüber nur ein Hauch
  // Innenräume (interior): helle Böden und Wände unter Raumlicht liegen über 1 – dort nur
  // wirklich leuchtende Dinge (Bildschirme, Lampen) aufblühen lassen, sonst wird alles milchig
  render(scene, camera, night = 0, dt = 0.016, interior = false) {
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    if (this.ao) {
      this.ao.scene = scene;
      this.ao.camera = camera;
    }
    this.bloom.strength = interior ? 0.14 : 0.16 + night * 0.38;
    // Nachts leuchten nur echte Lichtquellen (Laternen, Scheinwerfer, Schaufenster) nach –
    // angestrahlte helle Flächen wie Zebrastreifen oder Fassaden bleiben ohne Glühen
    this.bloom.threshold = interior ? 1.7 : 0.92 + night * 0.18;
    this.composer.render(dt);
  }
  dispose() {
    this.composer.renderTarget1?.dispose();
    this.composer.renderTarget2?.dispose();
    this.bloom.dispose?.();
    this.ao?.dispose?.();
    this.output.dispose?.();
  }
}
