// =====================================================================
//  Echte 3D-Gegenstände (Poly Haven, CC0): Straßenmöbel, Hinterhöfe,
//  Möbel und Deko in Innenräumen. Gebaut mit tools/models/make_props.mjs,
//  geladen in models.js (ab „Mittel“; „Ultra“ nimmt die feinere Fassung).
//  Fehlen die Dateien (Niedrig, Einzeldatei, kein Netz), bauen die
//  Aufrufer weiter ihre gemalten Ersatzformen.
//  Spieleentwickler: Niyadim
// =====================================================================
import { InstancedMesh, Object3D, Group, Mesh, Box3 } from "three";
import { MODELS } from "./models.js";

export const hasProp = (key) => !!MODELS.props?.[key]?.length;
export const propParts = (key) => MODELS.props?.[key] || null;

// Maße des Modells (Boden bei y = 0, Mitte bei x = z = 0): { w, h, d }
const SIZES = new Map();
export function propSize(key) {
  if (SIZES.has(key)) return SIZES.get(key);
  const parts = propParts(key);
  if (!parts) return null;
  const bb = new Box3();
  for (const p of parts) {
    if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
    bb.union(p.geometry.boundingBox);
  }
  const s = { w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, d: bb.max.z - bb.min.z, minZ: bb.min.z, maxZ: bb.max.z };
  SIZES.set(key, s);
  return s;
}

// Viele gleiche Gegenstände als Instanzen (ein Draw-Call je Material)
// pts: [x, z, drehung = 0, größe = 1, höhe = 0]
export function placeProps(group, key, pts, { cast = true, receive = true } = {}) {
  const parts = propParts(key);
  if (!parts || !pts.length) return [];
  const o = new Object3D();
  const out = [];
  for (const part of parts) {
    const m = new InstancedMesh(part.geometry, part.material, pts.length);
    pts.forEach(([x, z, ry = 0, s = 1, y = 0], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, ry, 0);
      o.scale.setScalar(s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.computeBoundingSphere();
    // durchsichtige oder ausgestanzte Teile (Glas, Blätter) werfen keinen Schatten aus Kästen
    m.castShadow = cast && !part.material.transparent;
    m.receiveShadow = receive;
    m.userData.prop = key;
    m.userData.sharedGeo = m.userData.sharedMat = true;
    group.add(m);
    out.push(m);
  }
  return out;
}

// Ein einzelner Gegenstand als Gruppe (teilt Geometrie und Material mit allen anderen)
export function propObject(key, { cast = true, receive = true, scale = 1 } = {}) {
  const parts = propParts(key);
  if (!parts) return null;
  const g = new Group();
  for (const part of parts) {
    const m = new Mesh(part.geometry, part.material);
    m.castShadow = cast && !part.material.transparent;
    m.receiveShadow = receive;
    m.userData.sharedGeo = m.userData.sharedMat = true;
    g.add(m);
  }
  g.scale.setScalar(scale);
  g.userData.prop = key;
  return g;
}
