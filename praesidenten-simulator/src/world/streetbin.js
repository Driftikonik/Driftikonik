// =====================================================================
//  3D-Stadt · Abfallbehälter am Gehweg
//  Wie die Behälter in deutschen Städten: verzinkter Pfosten, daran ein
//  dunkelgrüner Blechbehälter mit gerolltem Rand und senkrechten Sicken,
//  darüber ein Regendach mit dunklem Einwurfspalt, unten ein Boden.
//  Ein einziges Modell mit Vertexfarben, für alle Standorte instanziert
//  (zwei Zeichenaufrufe gesamt). Vorher: grüner Zylinder mit Deckel.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferAttribute, BoxGeometry, CylinderGeometry, LatheGeometry, TorusGeometry, Vector2, Color } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const tint = (g, hex) => {
  const c = new Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = c.r;
    a[i * 3 + 1] = c.g;
    a[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
};

// Behälter blickt nach +z (zur Straße), Pfosten dahinter bei z = −0,25. Boden bei y = 0.
export function streetBinGeometry() {
  const GREEN = "#2d5a3d", DARK = "#16191c", ZINC = "#9aa1a6", ZINC_D = "#7b8287";
  const parts = [];
  // Behälter: Mantel mit leichter Konik und Wulst unten, 24 Segmente
  const body = new LatheGeometry(
    [new Vector2(0.17, 0.3), new Vector2(0.19, 0.31), new Vector2(0.195, 0.34), new Vector2(0.205, 0.6), new Vector2(0.212, 0.9), new Vector2(0.218, 0.92)],
    24
  );
  parts.push(tint(body, GREEN));
  // senkrechte Sicken (schmale Leisten außen) – fangen Licht und Schatten wie echtes Blech
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const s = new BoxGeometry(0.018, 0.5, 0.012).translate(0, 0.63, 0.211).rotateY(a);
    parts.push(tint(s, "#2a5539"));
  }
  // Boden
  parts.push(tint(new CylinderGeometry(0.17, 0.17, 0.012, 20).translate(0, 0.306, 0), "#22452f"));
  // gerollter Rand oben
  parts.push(tint(new TorusGeometry(0.218, 0.013, 6, 28).rotateX(Math.PI / 2).translate(0, 0.925, 0), "#24493a"));
  // Einwurf: dunkler Ring zwischen Rand und Dach (Blick ins Innere)
  parts.push(tint(new CylinderGeometry(0.2, 0.2, 0.08, 24, 1, true).translate(0, 0.965, 0), DARK));
  // Regendach: flache Kuppel mit Krempe
  const roof = new LatheGeometry([new Vector2(0.0, 1.11), new Vector2(0.08, 1.1), new Vector2(0.17, 1.065), new Vector2(0.235, 1.02), new Vector2(0.24, 1.005), new Vector2(0.232, 1.0)], 24);
  parts.push(tint(roof, GREEN));
  parts.push(tint(new CylinderGeometry(0.232, 0.232, 0.004, 24).translate(0, 1.0, 0), "#1f3a2a"));
  // Pfosten (verzinkt) mit Kappe und zwei Schellen
  parts.push(tint(new CylinderGeometry(0.03, 0.032, 1.18, 10).translate(0, 0.59, -0.25), ZINC));
  parts.push(tint(new CylinderGeometry(0.036, 0.03, 0.03, 10).translate(0, 1.195, -0.25), ZINC_D));
  for (const y of [0.45, 0.85]) parts.push(tint(new BoxGeometry(0.05, 0.05, 0.08).translate(0, y, -0.205), ZINC_D));
  // Fuß im Gehweg
  parts.push(tint(new CylinderGeometry(0.06, 0.07, 0.03, 10).translate(0, 0.015, -0.25), "#6d7378"));
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k);
  return mergeGeometries(parts);
}
