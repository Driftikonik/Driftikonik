// =====================================================================
//  Ultra: Gegenstände in Kameranähe mit Originalbildern (bis 2048 Pixel)
//
//  Die echten Gegenstände (props.js: Hydranten, Café-Tische, Sofas,
//  Schulbänke …) haben im Spiel verkleinerte Bilder. Mit dem Ultra-Paket
//  „Gegenstände in Originalgröße“ bekommen die Gegenstände, die gerade nah
//  an der Kamera stehen, die Bilder aus den 2k-Vorlagen (Farbe, Relief,
//  Rauheit/Metall/Verdeckung). Wer sich entfernt, bekommt wieder die
//  kleinen Bilder – so bleibt der Grafikspeicher klein.
//  Die Bilder liegen im Paket unter props/index.json und
//  props/<Material>_<color|normal|arm|ao|emissive>.webp.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Vector3 } from "three";
import { MODELS } from "./models.js";
import { ultraHas, ultraJSON, ultraBitmap } from "./ultra.js";

const _p = new Vector3();
const nextFrame = () => new Promise((ok) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => ok()) : setTimeout(ok, 16)));
export const hasUltraProps = () => ultraHas("props/index.json");

export class UltraProps {
  constructor(world) {
    this.w = world;
    const touch = !!world.q?.touch;
    this.max = touch ? 1024 : 2048; // Handy: höchstens 1024er Bilder
    this.slots = touch ? 4 : 10; // so viele verschiedene Gegenstände gleichzeitig scharf
    this.range = 14; // Meter: nur was man aus der Nähe wirklich sieht
    this.on = new Map(); // Schlüssel -> { maps: [{ tex, old, bm }] }
    this.busy = false;
    this.wait = 0.7;
    this.gone = false;
    this.index = null;
    this.aniso = Math.min(8, world.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    this.stats = { up: 0, down: 0 };
    ultraJSON("props/index.json")
      .then((j) => (this.index = j?.mats || {}))
      .catch(() => (this.index = {}));
  }

  update(dt) {
    if (this.gone || this.busy || !this.index) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.8;
    this.busy = true;
    this.tick()
      .catch((e) => console.warn("Ultra-Gegenstände:", e?.message || e))
      .finally(() => (this.busy = false));
  }

  // Welche Gegenstände stehen nah an der Kamera? Abstand je Schlüssel (nächstes Exemplar zählt)
  wanted() {
    const cam = this.w.camera?.position;
    const scene = this.w.mode === "interior" && this.w.iscene ? this.w.iscene : this.w.scene;
    if (!cam || !scene) return [];
    const near = new Map();
    const note = (key, d) => {
      if (d <= this.range && (!near.has(key) || near.get(key) > d)) near.set(key, d);
    };
    scene.traverseVisible((o) => {
      const key = o.userData?.prop;
      if (!key) return;
      if (o.isInstancedMesh) {
        const a = o.instanceMatrix.array;
        for (let i = 0; i < o.count; i++) {
          _p.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]).applyMatrix4(o.matrixWorld);
          note(key, _p.distanceTo(cam));
        }
      } else {
        o.getWorldPosition(_p);
        note(key, _p.distanceTo(cam));
      }
    });
    return [...near.entries()].filter(([k]) => this.hasKey(k)).sort((a, b) => a[1] - b[1]);
  }

  hasKey(key) {
    const parts = MODELS.props?.[key];
    return !!parts && parts.some((p) => this.index?.[p.material.name]);
  }

  async tick() {
    const list = this.wanted();
    const keep = new Set(list.slice(0, this.slots).map(([k]) => k));
    const hold = new Set(list.slice(0, this.slots + 2).map(([k]) => k));
    for (const k of [...this.on.keys()]) {
      if (!hold.has(k) || (!keep.has(k) && this.on.size > this.slots)) this.down(k);
    }
    for (const k of keep) {
      if (this.gone) return;
      if (this.on.has(k) || this.on.size >= this.slots) continue;
      await this.up(k);
    }
  }

  async up(key) {
    const parts = MODELS.props?.[key];
    if (!parts) return;
    const st = { maps: [] };
    this.on.set(key, st);
    const done = new Set(); // ein Bild, das mehrere Teile teilen, nur einmal tauschen
    for (const part of parts) {
      const m = part.material;
      const kinds = this.index[m.name];
      if (!kinds) continue;
      const slots = {
        color: [m.map],
        normal: [m.normalMap],
        // Verdeckung steckt meist im roten Kanal derselben ARM-Karte; sonst eigenes Bild
        arm: [m.roughnessMap, m.metalnessMap, m.aoMap === m.roughnessMap ? m.aoMap : null],
        ao: [m.aoMap !== m.roughnessMap ? m.aoMap : null],
        emissive: [m.emissiveMap],
      };
      for (const [kind, texs] of Object.entries(slots)) {
        const list = [...new Set(texs.filter(Boolean))].filter((t) => !done.has(t));
        if (!kinds[kind] || !list.length) continue;
        const size = kind === "color" || kind === "normal" ? this.max : this.max / 2;
        const bm = await ultraBitmap(`props/${m.name}_${kind}.webp`, size).catch(() => null);
        if (!bm) continue;
        if (this.gone || this.on.get(key) !== st) {
          bm.close?.();
          return;
        }
        for (const tex of list) {
          done.add(tex);
          st.maps.push({ tex, old: tex.image, oldAniso: tex.anisotropy, bm });
          tex.image = bm;
          tex.anisotropy = this.aniso;
          tex.needsUpdate = true;
        }
        await nextFrame(); // je Bild ein Bild Pause: kein Ruckeln
      }
    }
    this.stats.up++;
  }

  down(key) {
    const st = this.on.get(key);
    if (!st) return;
    this.on.delete(key);
    const closed = new Set();
    // rückwärts, falls ein Bild mehrfach getauscht wurde: zuerst das Letzte zurück
    for (const { tex, old, oldAniso, bm } of st.maps.slice().reverse()) {
      tex.image = old;
      tex.anisotropy = oldAniso;
      tex.needsUpdate = true;
      if (!closed.has(bm)) {
        closed.add(bm);
        bm.close?.();
      }
    }
    this.stats.down++;
  }

  dispose() {
    this.gone = true;
    for (const k of [...this.on.keys()]) this.down(k);
  }
}
