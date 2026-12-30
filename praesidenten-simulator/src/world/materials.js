// =====================================================================
//  3D-Stadt · Materialien je Grafikstufe
//  Hoch/Mittel: physikalisch basiert (MeshStandard/MeshPhysical) mit
//  Umgebungs-Spiegelungen. Niedrig: Lambert (spart Akku auf Handys).
//  Spieleentwickler: Niyadim
// =====================================================================
import { MeshLambertMaterial, MeshStandardMaterial, MeshPhysicalMaterial } from "three";

let tier = "hoch";
export function setMaterialTier(name) {
  tier = name || "hoch";
}
export const materialTier = () => tier;
export const pbr = () => tier !== "niedrig";

const LAMBERT_OK = new Set(["map", "emissive", "emissiveMap", "emissiveIntensity", "normalMap", "normalScale", "bumpMap", "bumpScale", "transparent", "opacity", "side", "depthWrite", "flatShading", "vertexColors", "alphaTest", "fog", "polygonOffset", "polygonOffsetFactor", "polygonOffsetUnits"]);
const lambertOnly = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => LAMBERT_OK.has(k)));

// Matte Oberfläche (Putz, Stein, Holz, Stoff)
export function surface(color, extra = {}) {
  if (!pbr()) return new MeshLambertMaterial({ color, ...lambertOnly(extra) });
  const { roughness = 0.86, metalness = 0, ...rest } = extra;
  return new MeshStandardMaterial({ color, roughness, metalness, ...rest });
}
// Metall (Laternen, Geländer, Felgen)
export function metal(color, extra = {}) {
  if (!pbr()) return new MeshLambertMaterial({ color, ...lambertOnly(extra) });
  const { roughness = 0.38, metalness = 0.9, ...rest } = extra;
  return new MeshStandardMaterial({ color, roughness, metalness, ...rest });
}
// Nahe der Kamera weich auflösen statt hart verschwinden (gerastertes Ausblenden, wie in
// großen Spielen bei Masten/Bäumen vor der Linse). Maßstab: waagerechter Abstand der Kamera
// zum Fußpunkt der Instanz – so blendet der ganze Mast gleichmäßig aus, nicht nur sein oberes
// Stück (die Kamera hängt hoch). Unter `near` unsichtbar, ab `far` voll sichtbar. Die Grenzen
// sind gemeinsame Uniforms: CityWorld setzt sie je Bild passend zum Kamera-Abstand (setNearFade),
// damit beim Hineinzoomen keine Laterne neben der Figur verschwindet.
const NF = { near: { value: 4.6 }, far: { value: 5.6 } };
export function setNearFade(near, far) {
  NF.near.value = near;
  NF.far.value = Math.max(far, near + 0.01);
}
export const nearFadeRange = () => [NF.near.value, NF.far.value];
export function nearFade(mat) {
  // Nur einmal je Material: Das Laternen-Modell (MODELS.lamp) bleibt über mehrere Runden im
  // Speicher. Vorher hängte jede neue Welt den Zusatz noch einmal an – ab der zweiten Runde ohne
  // Neustart (Neues Leben, Titelbild → Spielen) stand er doppelt im Shader, der ließ sich nicht
  // mehr übersetzen, und die Laternenmasten fehlten.
  if (mat.userData.nearFade) return mat;
  mat.userData.nearFade = true;
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : "";
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.nfNear = NF.near;
    sh.uniforms.nfFar = NF.far;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vNfO;").replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vNfO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vNfO = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #endif`
    );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vNfO;
        uniform float nfNear, nfFar;
        float nfBayer(vec2 p) {
          float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
          return (m[int(p.x) + int(p.y) * 4] + 0.5) / 16.0;
        }`
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        {
          float nfA = smoothstep(nfNear, nfFar, length(vNfO.xz - cameraPosition.xz));
          if (nfA < 0.999 && nfA <= nfBayer(mod(floor(gl_FragCoord.xy), 4.0))) discard;
        }`
      );
  };
  mat.customProgramCacheKey = () => key + "|nf";
  return mat;
}
// Lack mit Klarlack (Autos)
const PAINTS = new Set();
export function paint(color, extra = {}) {
  if (!pbr()) return new MeshLambertMaterial({ color, ...lambertOnly(extra) });
  // Mittel (ohne Klarlack-Schicht): weniger Metallanteil und glatter, damit die Spiegelung
  // ungefärbt bleibt wie bei Klarlack – sonst verschluckt schwarzer Lack nachts jedes Licht
  const m = tier === "mittel" ? new MeshStandardMaterial({ color, roughness: 0.24, metalness: 0.3, ...extra }) : new MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.55, clearcoat: 1.0, clearcoatRoughness: 0.06, ...extra });
  PAINTS.add(m);
  m.addEventListener("dispose", () => PAINTS.delete(m));
  return m;
}
// Lack-Spiegelungen eigens steuern: nachts spiegelt der Klarlack Himmel und
// Stadtlicht kräftiger, damit auch schwarze Wagen ihre Form zeigen
export function paintReflections(env, intensity) {
  for (const m of PAINTS) {
    // Ultra: das eigene Auto spiegelt seine echte Umgebung (Würfelkamera) – das bleibt
    const live = m.userData.liveEnv;
    const e = live || env;
    if (m.envMap !== e) {
      if (!m.envMap !== !e) m.needsUpdate = true;
      m.envMap = e;
    }
    m.envMapIntensity = live ? m.userData.liveInt || 1 : intensity;
  }
}
// Glas (Fenster, Autoscheiben): spiegelt die Umgebung, leicht getönt
export function glass(color = "#20303c", extra = {}) {
  if (!pbr()) return new MeshLambertMaterial({ color, transparent: true, opacity: 0.55, ...lambertOnly(extra) });
  return new MeshStandardMaterial({ color, roughness: 0.04, metalness: 0.9, transparent: true, opacity: 0.62, envMapIntensity: 1.4, ...extra });
}

// Verwitterung für Hauswände: unten am Sockel dunkler (Spritzwasser, Straßenschmutz,
// weniger Himmelslicht nah am Boden), großflächig leicht fleckig und feine senkrechte
// Regenspuren. Echte Fassaden sind nie gleichmäßig hell – genau das ließ die Häuser
// wie flache Pappaufsteller wirken. Nur senkrechte Flächen; Dächer und Simse bleiben.
// Kostet fast nichts (ein paar Rechenschritte je Bildpunkt, keine Textur).
export function weathered(mat, { base = 0, grime = 0.26, mottle = 0.09, streak = 0.06 } = {}) {
  if (!pbr() || mat.userData.weathered) return mat;
  mat.userData.weathered = true;
  const prev = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey() : "";
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.weBase = { value: base };
    sh.uniforms.weK = { value: [grime, mottle, streak] };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWeP;\nvarying vec3 vWeN;").replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        mat4 weM = modelMatrix;
        #ifdef USE_INSTANCING
          weM = modelMatrix * instanceMatrix;
        #endif
        vWeP = (weM * vec4(transformed, 1.0)).xyz;
        vWeN = normalize(mat3(weM) * objectNormal);
      }`
    );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWeP;
        varying vec3 vWeN;
        uniform float weBase;
        uniform float weK[3];
        float weH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float weNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(weH(i), weH(i + vec2(1.0, 0.0)), f.x), mix(weH(i + vec2(0.0, 1.0)), weH(i + vec2(1.0, 1.0)), f.x), f.y);
        }`
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          float weV = 1.0 - smoothstep(0.45, 0.75, abs(vWeN.y));
          if (weV > 0.0) {
            float u = dot(vWeP.xz, vec2(-vWeN.z, vWeN.x));
            float hy = vWeP.y - weBase;
            float g = 1.0 - weK[0] * (1.0 - smoothstep(0.0, 1.9, hy)) * (0.75 + 0.25 * weNoise(vec2(u * 1.3, 0.5)));
            float m = 1.0 - weK[1] * weNoise(vec2(u, vWeP.y) * 0.32 + vWeP.x * 0.013);
            float s = 1.0 - weK[2] * smoothstep(0.55, 1.0, weNoise(vec2(u * 2.6, vWeP.y * 0.09))) * smoothstep(0.0, 4.0, hy);
            diffuseColor.rgb *= mix(1.0, g * m * s, weV);
          }
        }`
      );
  };
  mat.customProgramCacheKey = () => key + "|we";
  return mat;
}
