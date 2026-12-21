// =====================================================================
//  Ultra: Menschen in Kameranähe mit Originalbildern (bis 2048 Pixel)
//
//  Die normalen Figuren haben verkleinerte Bilder. Mit Ultra-Paket bekommen
//  die Figuren, die gerade nah an der Kamera sind, ihre Originalbilder
//  (Farbe, Oberflächenrelief) und eine eigene Rauheitskarte (matte Haut,
//  glänzende Lippen und Augen, Stoff, Leder …). Wer sich entfernt, bekommt
//  wieder die kleinen Bilder – so bleibt der Grafikspeicher klein.
//  Die Bilder liegen im Ultra-Paket unter people/<Figur>.json und
//  people/<Figur>/<Material>_<color|normal|rough>.webp.
//  Spieleentwickler: Niyadim
// =====================================================================
import { Texture, Vector3 } from "three";
import { LIVE, avatarOf } from "./realpeople.js";
import { ultraHas, ultraJSON, ultraBitmap } from "./ultra.js";

const _p = new Vector3();
const nextFrame = () => new Promise((ok) => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => ok()) : setTimeout(ok, 16)));

export class UltraPeople {
  constructor(world) {
    this.w = world;
    const touch = !!world.q?.touch;
    this.max = touch ? 1024 : 2048; // Handy: höchstens 1024er Bilder
    this.slots = touch ? 3 : 6; // so viele verschiedene Figuren gleichzeitig scharf
    this.range = 32; // Meter
    this.on = new Map(); // Name -> { maps: [{tex, old, bm}], rough: [{mat, tex}] }
    this.busy = false;
    this.wait = 0.5;
    this.gone = false;
    this.aniso = Math.min(8, world.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    this.stats = { up: 0, down: 0 };
  }

  update(dt) {
    if (this.gone || this.busy) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.8;
    this.busy = true;
    this.tick()
      .catch((e) => console.warn("Ultra-Figuren:", e?.message || e))
      .finally(() => (this.busy = false));
  }

  // Wer ist nah? Abstand je Figurenname (Körper und Gesicht zählen beide)
  wanted() {
    const cam = this.w.camera?.position;
    if (!cam) return [];
    const near = new Map();
    for (const m of LIVE) {
      let top = m;
      while (top.parent) top = top.parent;
      if (!top.isScene) {
        LIVE.delete(m); // nicht mehr in der Welt
        continue;
      }
      if (!m.visible) continue;
      m.getWorldPosition(_p);
      let d = _p.distanceTo(cam);
      if (m.userData.tag === "player" || m === this.w.player) d *= 0.25; // die Spielfigur zuerst
      if (d > this.range) continue;
      const f = m.userData.figure;
      for (const n of [f?.body, f?.face]) if (n && (!near.has(n) || near.get(n) > d)) near.set(n, d);
    }
    return [...near.entries()].filter(([n]) => ultraHas(`people/${n}.json`)).sort((a, b) => a[1] - b[1]);
  }

  async tick() {
    const list = this.wanted();
    const keep = new Set(list.slice(0, this.slots).map(([n]) => n));
    // etwas Spielraum, damit nicht ständig hin und her getauscht wird
    const hold = new Set(list.slice(0, this.slots + 2).map(([n]) => n));
    for (const n of [...this.on.keys()]) {
      if (!hold.has(n) || (!keep.has(n) && this.on.size > this.slots)) this.down(n);
    }
    for (const n of keep) {
      if (this.gone) return;
      if (this.on.has(n) || this.on.size >= this.slots) continue;
      await this.up(n);
    }
  }

  async up(name) {
    const A = avatarOf(name);
    if (!A) return;
    const info = await ultraJSON(`people/${name}.json`).catch(() => null);
    if (!info?.mats || this.gone) return;
    const st = { maps: [], rough: [] };
    this.on.set(name, st);
    for (const [mat, kinds] of Object.entries(info.mats)) {
      const part = A.parts[mat.split("_").pop()];
      const m = part?.material;
      if (!m) continue;
      for (const [kind, tex] of [["color", m.map], ["normal", m.normalMap]]) {
        if (!kinds[kind] || !tex) continue;
        const bm = await ultraBitmap(`people/${name}/${mat}_${kind}.webp`, this.max).catch(() => null);
        if (!bm) continue;
        if (this.gone || this.on.get(name) !== st) {
          bm.close?.();
          return;
        }
        st.maps.push({ tex, old: tex.image, oldAniso: tex.anisotropy, bm });
        tex.image = bm;
        tex.anisotropy = this.aniso;
        tex.needsUpdate = true;
        await nextFrame(); // je Bild ein Bild Pause: kein Ruckeln
      }
      if (kinds.rough) {
        const bm = await ultraBitmap(`people/${name}/${mat}_rough.webp`, this.max / 2).catch(() => null);
        if (!bm) continue;
        if (this.gone || this.on.get(name) !== st) {
          bm.close?.();
          return;
        }
        const t = new Texture(bm);
        t.flipY = false; // wie die glTF-Bilder
        t.needsUpdate = true;
        // Vorlage und alle eingefärbten Kopien dieser Figur
        for (const target of this.materialsOf(name, m)) {
          st.rough.push({ mat: target, tex: t, r: target.roughness });
          target.roughnessMap = t;
          target.roughness = 1;
          target.needsUpdate = true;
        }
        st.bm = st.bm || [];
        st.bm.push(bm);
      }
    }
    this.stats.up++;
  }

  // die Vorlage plus Kopien (Einfärbungen) in den lebenden Figuren
  materialsOf(name, tmpl) {
    const out = new Set([tmpl]);
    for (const m of LIVE) {
      const f = m.userData.figure;
      if (f?.body !== name && f?.face !== name) continue;
      m.traverse((o) => {
        if (o.isMesh && o.material && o.material.name === tmpl.name) out.add(o.material);
      });
    }
    return out;
  }

  down(name) {
    const st = this.on.get(name);
    if (!st) return;
    this.on.delete(name);
    for (const { tex, old, oldAniso, bm } of st.maps) {
      tex.image = old;
      tex.anisotropy = oldAniso;
      tex.needsUpdate = true;
      bm.close?.();
    }
    const seen = new Map(); // Rauheitsbild -> Rauheit der Vorlage vorher
    for (const { mat, tex, r } of st.rough) {
      if (mat.roughnessMap === tex) {
        mat.roughnessMap = null;
        mat.roughness = r;
        mat.needsUpdate = true;
      }
      if (!seen.has(tex)) seen.set(tex, r);
    }
    // auch Kopien, die erst nach dem Hochladen entstanden sind
    for (const m of LIVE) {
      m.traverse((o) => {
        const mt = o.material;
        if (mt?.roughnessMap && seen.has(mt.roughnessMap)) {
          mt.roughness = seen.get(mt.roughnessMap);
          mt.roughnessMap = null;
          mt.needsUpdate = true;
        }
      });
    }
    for (const t of seen.keys()) t.dispose();
    for (const bm of st.bm || []) bm.close?.();
    this.stats.down++;
  }

  dispose() {
    this.gone = true;
    for (const n of [...this.on.keys()]) this.down(n);
  }
}
