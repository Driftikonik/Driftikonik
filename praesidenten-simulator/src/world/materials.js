// =====================================================================
//  3D-Stadt · Materialien je Grafikstufe
//  Hoch/Mittel: physikalisch basiert (MeshStandard/MeshPhysical) mit
//  Umgebungs-Spiegelungen. Niedrig: Lambert (spart Akku auf Handys).
//  Spieleentwickler: Niyatim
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
    if (m.envMap !== env) {
      if (!m.envMap !== !env) m.needsUpdate = true;
      m.envMap = env;
    }
    m.envMapIntensity = intensity;
  }
}
// Glas (Fenster, Autoscheiben): spiegelt die Umgebung, leicht getönt
export function glass(color = "#20303c", extra = {}) {
  if (!pbr()) return new MeshLambertMaterial({ color, transparent: true, opacity: 0.55, ...lambertOnly(extra) });
  return new MeshStandardMaterial({ color, roughness: 0.04, metalness: 0.9, transparent: true, opacity: 0.62, envMapIntensity: 1.4, ...extra });
}
