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
