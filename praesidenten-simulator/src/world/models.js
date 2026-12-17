// Freie 3D-Modelle für die Stadt (Laterne, Bank: Poly Haven, CC0; Bäume: ez-tree, MIT),
// vorbereitet mit tools/models/make_models.mjs. Ab „Mittel“ geladen; fehlen sie
// (Niedrig, Einzeldatei, kein Netz), bauen city.js und nature.js die gemalten Modelle.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// gefüllt, sobald geladen: MODELS.lamp.mast = { geometry, material } usw.
export const MODELS = {};
let modelsP = null;

export function loadModels(tier, base = "assets/models/") {
  if (modelsP) return modelsP;
  if (tier === "niedrig" || (typeof location !== "undefined" && location.protocol === "file:")) return (modelsP = Promise.resolve(false));
  const L = new GLTFLoader();
  const one = (name) =>
    L.loadAsync(`${base}${name}.glb?v=1`).then((g) => {
      const parts = {};
      g.scene.traverse((o) => {
        if (o.isMesh) parts[o.name] = { geometry: o.geometry, material: o.material };
      });
      return parts;
    });
  modelsP = Promise.all([one("laterne"), one("bank"), one("baeume")])
    .then(([lamp, bench, trees]) => {
      MODELS.lamp = lamp;
      MODELS.bench = bench;
      MODELS.trees = trees;
      return true;
    })
    .catch((e) => {
      console.warn("Stadtmodelle fehlen:", e?.message || e);
      for (const k of Object.keys(MODELS)) delete MODELS[k];
      return false;
    });
  return modelsP;
}
