// =====================================================================
//  3D-Stadt · Säulen nach klassischem Vorbild (toskanisch, mit Kanneluren)
//  Statt glatter Röhre zwischen zwei Kästen:
//  • quadratische Plinthe, darüber die Basis mit großem Wulst, Kehle und kleinem Wulst
//  • Schaft mit Entasis: im unteren Drittel gerade, darüber leicht verjüngt
//  • Kanneluren (senkrechte Rillen mit schmalen Stegen), oben und unten gerundet auslaufend
//  • Kapitell: Halsring, Hals, ausladender Wulst (Echinus) und quadratische Deckplatte
//  Eine einzige Geometrie je Säulenart; Höhe h ab Unterkante, Radius r unten am Schaft.
//  Dazu das Gebälk eines Portikus (porticoTopGeometry): Architrav mit zwei Faszien, Fries für die
//  Inschrift, Zahnschnitt, auskragendes Kranzgesims und ein Giebel mit Schräggesimsen.
//  Spieleentwickler: Niyadim
// =====================================================================
import { BufferGeometry, BoxGeometry, Float32BufferAttribute, Shape, ExtrudeGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Drehkörper aus einem Profil [radius, y]; mod(t, winkel) verformt den Radius (Kanneluren).
// Ohne Naht: die letzte Spalte nutzt die Punkte der ersten, so bleiben die Normalen glatt.
function revolve(profile, segs, mod) {
  const pos = [], idx = [];
  for (let j = 0; j < profile.length; j++) {
    const [r, y, t] = profile[j];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const rr = mod && t != null ? r * mod(t, a) : r;
      pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
    }
  }
  for (let j = 0; j < profile.length - 1; j++)
    for (let i = 0; i < segs; i++) {
      const a = j * segs + i, b = j * segs + ((i + 1) % segs), c = a + segs, d = b + segs;
      idx.push(a, c, b, b, c, d);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

const cache = new Map();
export function columnGeometry(h, r, q) {
  const fine = q.name !== "niedrig";
  const key = [h, r, fine].join("|");
  if (cache.has(key)) return cache.get(key);
  const p = 0.065 * h; // Plinthe
  const abH = 0.045 * h; // Deckplatte
  const prof = [];
  // Basis: großer Wulst, Kehle, kleiner Wulst, Anlauf in den Schaft
  const arc = (cx, cy, rad, a0, a1, n) => {
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      prof.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
  };
  prof.push([r * 1.02, p]);
  arc(r * 1.12, p + 0.022 * h, 0.022 * h, -Math.PI / 2, Math.PI / 2, fine ? 6 : 3);
  prof.push([r * 1.06, p + 0.05 * h]);
  arc(r * 1.07, p + 0.062 * h, 0.012 * h, -Math.PI / 2, Math.PI / 2, fine ? 4 : 2);
  prof.push([r * 1.03, p + 0.078 * h]);
  prof.push([r, p + 0.09 * h]);
  // Schaft mit Entasis
  const ys = p + 0.09 * h, capH = 0.13 * h, ye = h - capH;
  const n = fine ? 14 : 6;
  for (let k = 0; k <= n; k++) {
    const t = k / n, y = ys + (ye - ys) * t;
    const dim = t < 1 / 3 ? 0 : Math.pow((t - 1 / 3) / (2 / 3), 1.25);
    prof.push([r * (1 - 0.15 * dim), y, t]);
  }
  const rt = r * 0.85;
  // Kapitell: Halsring (Astragal), Hals, Echinus
  arc(rt * 1.02, ye + 0.012 * h, 0.012 * h, -Math.PI / 2, Math.PI / 2, fine ? 4 : 2);
  prof.push([rt * 0.98, ye + 0.026 * h]);
  prof.push([rt * 0.98, ye + 0.056 * h]);
  prof.push([rt * 1.04, ye + 0.062 * h]);
  for (let k = 0; k <= (fine ? 6 : 3); k++) {
    const a = (k / (fine ? 6 : 3)) * (Math.PI / 2);
    prof.push([rt * 1.04 + Math.sin(a) * r * 0.36, ye + 0.062 * h + (1 - Math.cos(a)) * 0.024 * h]);
  }
  prof.push([rt * 1.04 + r * 0.36, h - abH]);
  prof.push([0.001, h - abH]);
  // Kanneluren: 20 Rillen mit Stegen, laufen oben und unten rund aus
  const N = 20;
  const flute = fine
    ? (t, a) => {
        const ph = ((a / (Math.PI * 2)) * N) % 1;
        const depth = ph > 0.08 && ph < 0.92 ? Math.sin((Math.PI * (ph - 0.08)) / 0.84) : 0;
        const ends = Math.min(1, t / 0.035, (1 - t) / 0.035);
        return 1 - 0.05 * depth * Math.max(0, ends);
      }
    : null;
  const body = revolve(prof, fine ? N * 6 : 12, flute);
  // Plinthe und Deckplatte (quadratisch)
  const plinth = new BoxGeometry(r * 2.5, p, r * 2.5).translate(0, p / 2, 0).toNonIndexed();
  const abacus = new BoxGeometry(r * 2.55, abH, r * 2.55).translate(0, h - abH / 2, 0).toNonIndexed();
  for (const g of [plinth, abacus]) g.deleteAttribute("uv");
  const g = mergeGeometries([plinth, body, abacus]);
  cache.set(key, g);
  return g;
}

// Gebälk und Giebel eines Portikus, lokal: Vorderseite +z, Wand bei z = 0, Unterkante y = 0 (Oberkante der Säulen),
// Mitte x = 0. w: Breite des Architravs, dep: Tiefe bis zur Vorderkante des Architravs.
// Gibt die Geometrie zurück und die Höhe der Inschrift (Fries) für die Goldbuchstaben.
export function porticoTopGeometry(w, dep, q, ped = 0.5, s = 1, attic = 0) {
  const fine = q.name !== "niedrig";
  const parts = [];
  // Maße gelten für Säulen von gut 3 m; s skaliert alle Höhen und Überstände (große Säulenhallen)
  const B = (bw, y0, y1, d) => parts.push(new BoxGeometry(bw, (y1 - y0) * s, d).translate(0, ((y0 + y1) / 2) * s, d / 2));
  const o = (v) => v * s;
  // Architrav: zwei Faszien, die obere springt etwas vor, darüber ein schmales Band
  B(w, 0, 0.1, dep - o(0.02));
  B(w + o(0.04), 0.1, 0.19, dep);
  B(w + o(0.12), 0.19, 0.22, dep + o(0.04));
  // Fries (Inschrift)
  const frieze = [o(0.22), o(0.52)];
  B(w, 0.22, 0.52, dep - o(0.02));
  // Bettgesims, Zahnschnitt, Kranzgesims, Sima
  const e = 0.52;
  B(w + o(0.16), e, e + 0.04, dep + o(0.06));
  const dy0 = o(e + 0.04), dy1 = o(e + 0.1);
  if (fine) {
    const dw = o(0.07), step = o(0.15), half = (w + o(0.3)) / 2;
    const n = Math.floor((2 * half - dw) / step), x0 = -(n * step) / 2;
    for (let i = 0; i <= n; i++) parts.push(new BoxGeometry(dw, dy1 - dy0, dw).translate(x0 + i * step, (dy0 + dy1) / 2, dep + o(0.06) + dw / 2));
    for (const sx of [-1, 1]) for (let z = o(0.12); z < dep + o(0.06); z += step) parts.push(new BoxGeometry(dw, dy1 - dy0, dw).translate(sx * (half - dw / 2), (dy0 + dy1) / 2, z));
  }
  B(w + o(0.24), e + 0.04, e + 0.1, dep + o(0.04));
  B(w + o(0.5), e + 0.1, e + 0.2, dep + o(0.25));
  B(w + o(0.56), e + 0.2, e + 0.24, dep + o(0.28));
  const top = o(e + 0.24);
  if (ped > 0) {
    // Giebel: zurückgesetztes Giebelfeld, darauf zwei Schräggesimse mit Überstand
    const gw = w + o(0.36);
    const tri = new Shape();
    tri.moveTo(-gw / 2, 0);
    tri.lineTo(gw / 2, 0);
    tri.lineTo(0, ped);
    tri.closePath();
    const tym = new ExtrudeGeometry(tri, { depth: dep + o(0.04), bevelEnabled: false }).translate(0, top, 0);
    tym.clearGroups();
    parts.push(tym);
    // Schräggesimse laufen parallel zur Giebelkante vom Ende des Kranzgesimses bis zum First
    const half = (w + o(0.56)) / 2, a = Math.atan2(ped, gw / 2), L = half / Math.cos(a) + o(0.04);
    for (const sx of [-1, 1])
      for (const [t, off, d] of [[o(0.14), o(0.07), dep + o(0.25)], [o(0.04), o(0.16), dep + o(0.29)]]) {
        const g = new BoxGeometry(L, t, d).translate(0, off, d / 2);
        g.rotateZ(-sx * a);
        g.translate((sx * half) / 2, top + ped - (half / 2) * Math.tan(a), 0);
        parts.push(g);
      }
  } else if (attic > 0) {
    // ohne Giebel (lange Säulenhalle): niedrige Attika über dem Kranzgesims mit Abdeckplatte
    parts.push(new BoxGeometry(w + o(0.2), attic, dep).translate(0, top + attic / 2, dep / 2));
    parts.push(new BoxGeometry(w + o(0.32), o(0.06), dep + o(0.06)).translate(0, top + attic + o(0.03), (dep + o(0.06)) / 2));
  }
  for (const g of parts) {
    g.deleteAttribute("uv");
    if (g.index) parts[parts.indexOf(g)] = g.toNonIndexed();
  }
  return { geometry: mergeGeometries(parts), frieze, top: top + (ped > 0 ? ped : attic > 0 ? attic + o(0.06) : 0) };
}
