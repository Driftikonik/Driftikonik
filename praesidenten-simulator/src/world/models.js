// Freie 3D-Modelle für die Stadt (Laterne, Bank, Gegenstände: Poly Haven, CC0; Bäume: ez-tree, MIT),
// vorbereitet mit tools/models/make_models.mjs. Ab „Mittel“ geladen; fehlen sie
// (Niedrig, Einzeldatei, kein Netz), bauen city.js und nature.js die gemalten Modelle.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Color } from "three";

// gefüllt, sobald geladen: MODELS.lamp.mast = { geometry, material } usw.
export const MODELS = {};
let modelsP = null;

// Echte Gegenstände (props.js): Straße und Innenräume, auf „Ultra“ die feinere Fassung
// (doppelte Dreiecke, Texturen bis 1024 px). Je Gegenstand eine Liste von Teilen.
const PROP_PACKS = ["props-strasse", "props-innen"];
const GRAS_TON = new Color(0.8, 0.72, 0.6);
export function loadModels(tier, base = "assets/models/", ultra = false) {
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
  const props = (name) =>
    L.loadAsync(`${base}${name}${ultra ? "-ultra" : ""}.glb?v=1`).then((g) => {
      const by = {};
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const key = o.name.split("|")[0];
        // Grasbüschel: Das Foto ist für Stadtrasen zu grell → gedämpftes Oliv wie der Rasen darunter
        if (key.startsWith("gras") && o.material?.color && !o.material.userData.gedaempft) {
          o.material.color.multiply(GRAS_TON);
          o.material.userData.gedaempft = true;
        }
        (by[key] ||= []).push({ geometry: o.geometry, material: o.material });
      });
      return by;
    });
  // Fehlen nur die Gegenstände, bleiben Laterne, Bank und Bäume trotzdem echt
  const allProps = Promise.all(PROP_PACKS.map(props))
    .then((list) => Object.assign({}, ...list))
    .catch((e) => {
      console.warn("Gegenstände fehlen:", e?.message || e);
      return null;
    });
  modelsP = Promise.all([one("laterne"), one("bank"), one("baeume"), allProps])
    .then(([lamp, bench, trees, props]) => {
      MODELS.lamp = lamp;
      MODELS.bench = bench;
      MODELS.trees = trees;
      if (props) MODELS.props = props;
      return true;
    })
    .catch((e) => {
      console.warn("Stadtmodelle fehlen:", e?.message || e);
      for (const k of Object.keys(MODELS)) delete MODELS[k];
      return false;
    });
  return modelsP;
}
