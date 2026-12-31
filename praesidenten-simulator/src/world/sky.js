// =====================================================================
//  3D-Stadt · Himmel und Tageszeit
//  Himmelskuppel (Shader), Sonne, Sterne, Licht- und Nebelfarben je Uhrzeit.
// =====================================================================
import { Mesh, SphereGeometry, ShaderMaterial, BackSide, Color, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, Vector2, Vector3, Vector4, Sprite, SpriteMaterial, CanvasTexture, SRGBColorSpace, Group, TextureLoader, LinearFilter, HalfFloatType, LinearSRGBColorSpace } from "three";
import { rng } from "./textures.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { ultraHas, ultraJSON, ultraURL, ultraList, onUltraChange } from "./ultra.js";

// Stützstellen: Stunde → Farben und Lichtstärken
const KEYS = [
  { h: 0, top: "#050a1a", bottom: "#121c33", sun: 0, hemi: 0.6, sky: "#3a4a78", ground: "#1a2018", night: 1 },
  { h: 5, top: "#0b1430", bottom: "#24304d", sun: 0, hemi: 0.5, sky: "#44558a", ground: "#1d241b", night: 1 },
  { h: 6.2, top: "#3a4f86", bottom: "#f0a56a", sun: 0.6, hemi: 1.0, sky: "#c9b7c8", ground: "#5e4e3a", night: 0.45 },
  { h: 8, top: "#5f97d4", bottom: "#cfe4f5", sun: 2.3, hemi: 2.0, sky: "#e2efff", ground: "#7a6a50", night: 0 },
  { h: 13, top: "#4a8ad0", bottom: "#d3e8f8", sun: 2.6, hemi: 2.2, sky: "#e6f2ff", ground: "#806e52", night: 0 },
  { h: 17.5, top: "#5d8fc9", bottom: "#e6d6c0", sun: 2.1, hemi: 1.9, sky: "#ffe9cf", ground: "#7c6648", night: 0 },
  { h: 19.3, top: "#3c4d86", bottom: "#ff9a5c", sun: 1.0, hemi: 1.2, sky: "#f0b49a", ground: "#5a4636", night: 0.35 },
  { h: 20.6, top: "#141d42", bottom: "#5a4a7a", sun: 0.05, hemi: 0.65, sky: "#5c5f96", ground: "#222820", night: 0.85 },
  { h: 22, top: "#060b1c", bottom: "#141e38", sun: 0, hemi: 0.6, sky: "#3a4a78", ground: "#1a2018", night: 1 },
  { h: 24, top: "#050a1a", bottom: "#121c33", sun: 0, hemi: 0.6, sky: "#3a4a78", ground: "#1a2018", night: 1 },
];
const cA = new Color(), cB = new Color();
function lerpColor(out, a, b, k) {
  cA.set(a);
  cB.set(b);
  return out.copy(cA).lerp(cB, k);
}

// ---- Fotohimmel (Poly Haven, CC0; tools/sky/make_sky.py) ----
// Tagsüber ein echter Wolkenhimmel, morgens/abends ein Dämmerungshimmel. Beide sind
// so gedreht, dass das Licht in den Wolken zur Sonne im Spiel passt (Tag: Süden,
// Abend: Westen; morgens wird der Abendhimmel nach Osten gespiegelt). Die
// Sonnenscheibe ist herausgerechnet – das Spiel zeichnet seine eigene.
// Gemeinsamer Shader-Baustein für Himmelskuppel und Spiegelungs-Umgebung.
export const SKY_HDR_GLSL = `
uniform sampler2D skyDay; uniform sampler2D skyDusk;
uniform vec4 skyW;   // x Tag·Helligkeit, y Dämmerung·Helligkeit, z morgens gespiegelt, w Anteil Fotohimmel
uniform vec3 skyOv;  // x Entsättigung (Wolken/Regen), y Abdunklung, z graue Wolkendecke
vec3 skyHdr(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0));
  // Bild reicht vom Zenit bis 6 Grad unter den Horizont (96 Grad)
  float v = clamp(1.0 - (1.5707963 - el) / 1.6755161, 0.002, 0.998);
  vec3 c = vec3(0.0);
  if (skyW.x > 0.0) c += texture2D(skyDay, vec2(atan(d.z, d.x) * 0.15915494 + 0.5, v)).rgb * skyW.x;
  if (skyW.y > 0.0) c += texture2D(skyDusk, vec2(atan(d.z, skyW.z > 0.5 ? -d.x : d.x) * 0.15915494 + 0.5, v)).rgb * skyW.y;
  // Geschlossene Wolkendecke (Regen, Gewitter, Nebel, Schnee; seit 2.7): Das Schönwetterfoto hat
  // blaue Lücken und sonnenhelle Haufenwolken – bei Regen gibt es beides nicht. Mit zunehmender
  // Bewölkung geht es darum in eine gleichmäßig graue Decke über, die wie ein echter bedeckter
  // Himmel zum Zenit hin heller ist; vom Foto bleibt nur eine schwache, verwaschene Struktur.
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mid = 0.0818 * skyW.x + 0.1582 * skyW.y;
  float deckK = skyOv.z;
  vec3 deck = vec3(mid * (0.95 + 0.6 * max(d.y, 0.0)) * (0.9 + 0.2 * clamp(lum / max(mid, 1e-4) - 1.0, -1.0, 1.0)));
  c = mix(c, deck, deckK);
  c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), skyOv.x) * skyOv.y;
  return c;
}`;
// Vector4() beginnt mit w = 1 – das hieße „100 % Fotohimmel“, auch wenn gar kein Foto geladen ist
// (Stufe „Niedrig“, Einzeldatei, Ladefehler): Der Himmel wäre schwarz. Darum ausdrücklich 0.
const skyUniforms = () => ({ skyDay: { value: null }, skyDusk: { value: null }, skyW: { value: new Vector4(0, 0, 0, 0) }, skyOv: { value: new Vector3(0, 1, 0) } });
// Helligkeit je Bild (gleicht die unterschiedliche Belichtung der Fotos aus)
const GAIN_DAY = 2.7, GAIN_DUSK = 1.35;
const sm = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Anteile je Uhrzeit: [Tag, Dämmerung, gespiegelt]. Das Dämmerungsfoto nur zu 60 %:
// der gezeichnete Verlauf bringt das kräftige Abendrot am Horizont mit.
const DUSK_MIX = 0.6;
function hdrWeights(h) {
  if (h < 5.2 || h > 20.9) return [0, 0, 0];
  if (h < 8) {
    const up = sm(5.2, 6.4, h), day = sm(6.6, 8, h);
    return [day, up * (1 - day) * DUSK_MIX, 1];
  }
  if (h < 17.6) return [1, 0, 0];
  const dusk = sm(17.6, 19.2, h), down = 1 - sm(19.6, 20.9, h);
  return [1 - dusk, dusk * down * DUSK_MIX, 0];
}
// ---- Ultra: jeden Spieltag ein anderer echter Himmel (HDR aus dem Ultra-Paket) ----
// tools/sky/make_ultra_skies.py: 59 Poly-Haven-Himmel (CC0), Tag/Abend/Nacht, trüb oder nicht.
// Helligkeit je Bild auf die eingebauten Bilder abgeglichen (mittlere Himmelshelligkeit 30–60°).
const MID_DAY = 0.0818, MID_DUSK = 0.1582, GAIN_NIGHT = 0.16;
const TRUEB = new Set(["regen", "gewitter", "nebel", "schnee"]);
let ultraListP = null;
// Seit 2.7 kann ein Himmel-Paket aus mehreren Teilen bestehen (je Teil unter 500 MB):
// Teil 1 bringt sky/skies.json, weitere Teile sky/skies-2.json usw. Alle Listen werden
// zusammengelegt (jeder Himmel einmal; die Liste weiterer Teile zuerst, also 4K vor 2K).
export function ultraSkyList() {
  if (!ultraListP) {
    const lists = ultraList("sky/").filter((p) => /^sky\/skies(-[a-z0-9]+)?\.json$/.test(p)).sort();
    ultraListP = lists.length
      ? Promise.all(lists.map((p) => ultraJSON(p).then((j) => j?.skies || []).catch(() => []))).then((all) => {
          const seen = new Set(), out = [];
          for (const e of all.flat()) if (e?.id && e.file && !seen.has(e.id)) seen.add(e.id), out.push(e);
          return out.length ? out : null;
        })
      : Promise.resolve(null);
  }
  return ultraListP;
}
export const resetUltraSkies = () => (ultraListP = null);
// Paket eingelesen oder entfernt: Liste beim nächsten Spieltag neu lesen (sonst gälte bis zum
// Neustart der App, was beim ersten Spiel da war)
onUltraChange(resetUltraSkies);
// größte Bildbreite, die die Grafikkarte annimmt (CityWorld setzt sie; das 4K-Paket hat 4096 px)
let MAX_TEX = 16384;
export const setSkyMaxTexture = (n) => (MAX_TEX = n || MAX_TEX);
function loadHdr(e) {
  const url = ultraURL(e.file);
  if (!url) return Promise.resolve(null);
  if ((e.w || 0) > MAX_TEX) {
    console.warn("Ultra-Himmel zu groß für dieses Gerät:", e.id, e.w, ">", MAX_TEX);
    return Promise.resolve(null);
  }
  return new RGBELoader()
    .setDataType(HalfFloatType)
    .loadAsync(url)
    .then((t) => {
      t.generateMipmaps = false;
      t.minFilter = LinearFilter;
      t.magFilter = LinearFilter;
      t.colorSpace = LinearSRGBColorSpace;
      return t;
    })
    .catch((err) => {
      console.warn("Ultra-Himmel nicht lesbar:", e.id, err?.message || err);
      return null;
    });
}
// Tag für Tag reihum durch eine fest gemischte Liste: Ein Himmel kommt erst wieder, wenn alle
// anderen dran waren (vorher per Zufallszahl: in 6 Tagen oft nur 4 verschiedene)
const pickOf = (list, day, salt) => {
  if (!list.length) return null;
  const R = rng(salt), order = list.map((e, i) => [R(), i]).sort((a, b) => a[0] - b[0]);
  return list[order[((day % list.length) + list.length) % list.length][1]];
};
let skyTexP = null;
// lädt beide Himmelsbilder einmal (Fehler → weiter mit gezeichnetem Himmel)
export function loadSkyMaps(base = "assets/sky/") {
  if (skyTexP) return skyTexP;
  if (typeof location !== "undefined" && location.protocol === "file:") return (skyTexP = Promise.resolve(null));
  const L = new TextureLoader();
  const one = (n) =>
    L.loadAsync(base + n).then((t) => {
      t.colorSpace = SRGBColorSpace;
      // ohne Mipmaps: sonst Naht an der Stelle, wo der Winkel von 1 auf 0 springt
      t.generateMipmaps = false;
      t.minFilter = LinearFilter;
      t.magFilter = LinearFilter;
      return t;
    });
  // ?v=: neue Bilder → Zahl erhöhen (der Offline-Speicher hält /assets/ sonst ewig)
  skyTexP = Promise.all([one("tag.jpg?v=1"), one("abend.jpg?v=1")])
    .then(([day, dusk]) => ({ day, dusk }))
    .catch((e) => {
      console.warn("Himmelsbilder fehlen:", e?.message || e);
      return null;
    });
  return skyTexP;
}

// warmer Widerschein der Stadtbeleuchtung an der Wolkenunterseite
const cSkyglow = new Color("#4a3c3a"), _grey = new Color();
export class Sky {
  constructor(scene, { photo = false } = {}) {
    this.top = new Color();
    this.bottom = new Color();
    this.skyLight = new Color();
    this.groundLight = new Color();
    this.sunDir = new Vector3(0.4, 0.8, 0.3).normalize();
    this.mat = new ShaderMaterial({
      uniforms: { top: { value: this.top }, bottom: { value: this.bottom }, sunDir: { value: this.sunDir }, sunStrength: { value: 1 }, ...skyUniforms() },
      vertexShader: `varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float sunStrength; varying vec3 vDir;
        ${SKY_HDR_GLSL}
        void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(bottom, top, pow(h, 0.55));
          if (skyW.w > 0.0) col = col * (1.0 - skyW.w) + skyHdr(d);
          // Horizont in Dunstfarbe: Das Foto zeigt unten seine eigene (dunkle) Landschaft. Von oben
          // gesehen lag sie als grauer Streifen über den Hügeln – jetzt geht der Himmel dort in
          // denselben Dunst über wie Stadt und Hügel.
          col = mix(col, bottom, (1.0 - smoothstep(-0.02, 0.12, d.y)) * 0.85);
          float s = max(dot(d, normalize(sunDir)), 0.0);
          col += vec3(1.0, 0.86, 0.6) * (pow(s, 900.0) * 3.0 + pow(s, 10.0) * 0.18) * sunStrength;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
      side: BackSide,
      depthWrite: false,
      fog: false,
    });
    this.dome = new Mesh(new SphereGeometry(320, 32, 16), this.mat);
    this.dome.renderOrder = -1;
    scene.add(this.dome);
    const R = rng(77);
    const pos = [];
    for (let i = 0; i < 600; i++) {
      const th = R() * Math.PI * 2, ph = Math.acos(R() * 0.92);
      pos.push(Math.sin(ph) * Math.cos(th) * 300, Math.cos(ph) * 300, Math.sin(ph) * Math.sin(th) * 300);
    }
    const sg = new BufferGeometry();
    sg.setAttribute("position", new Float32BufferAttribute(pos, 3));
    this.starsMat = new PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new Points(sg, this.starsMat);
    scene.add(this.stars);
    this.buildClouds(scene);
    this.u = this.mat.uniforms;
    this.photo = 0; // Anteil Fotohimmel (0 = nur gezeichnet)
    this.overcast = 0;
    if (photo)
      loadSkyMaps().then((m) => {
        if (!m || this.disposed) return;
        this.u.skyDay.value = m.day;
        this.u.skyDusk.value = m.dusk;
        this.hasPhoto = true;
        this.lastH = null; // beim nächsten update neu rechnen
      });
  }
  // Ultra: Himmel für diesen Spieltag wählen (Wetter klar/Wolken → Sonnenhimmel,
  // Regen/Gewitter/Nebel/Schnee → trüber Himmel) und laden; bis dahin bleibt der alte.
  async ultraDay(day, weather) {
    const list = await ultraSkyList();
    if (!list?.length || this.disposed) return;
    const key = day + "|" + (TRUEB.has(weather) ? "t" : "k");
    if (this.ultraKey === key) return;
    this.ultraKey = key;
    const tag = list.filter((e) => e.kind === "tag"), abend = list.filter((e) => e.kind === "abend"), nacht = list.filter((e) => e.kind === "nacht");
    // Regentag: auch Morgen und Abend trüb (kein Sonnenuntergang mit klarer Sonne)
    const dayPool = tag.filter((e) => e.trueb === TRUEB.has(weather)), duskPool = abend.filter((e) => e.trueb === TRUEB.has(weather));
    const want = { day: pickOf(dayPool.length ? dayPool : tag, day, 11), dusk: pickOf(duskPool.length ? duskPool : abend, day, 23), night: pickOf(nacht, day, 37) };
    const U = (this.ultra ||= { tex: {}, id: {} });
    for (const slot of ["day", "dusk", "night"]) {
      const e = want[slot];
      if (!e || U.id[slot] === e.id) continue;
      const t = await loadHdr(e);
      if (!t || this.disposed || this.ultraKey !== key) {
        t?.dispose();
        return;
      }
      const old = U.tex[slot];
      U.tex[slot] = t;
      U.id[slot] = e.id;
      U[slot + "Gain"] = slot === "day" ? Math.min(8, Math.max(0.4, (GAIN_DAY * MID_DAY) / e.mid)) : slot === "dusk" ? Math.min(6, Math.max(0.3, (GAIN_DUSK * MID_DUSK) / e.mid)) : GAIN_NIGHT;
      if (old && old !== t) setTimeout(() => old.dispose(), 1500); // nach dem Wechsel freigeben
    }
    this.hasPhoto = true;
    this.lastH = null;
    this.ultraTrueb = TRUEB.has(weather) && dayPool.length > 0;
    this.ultraReady = key; // alle Bilder dieses Spieltags geladen
  }
  // Wetter: 0 klar … 1 dicht bewölkt/Regen (grauer, dunkler Fotohimmel)
  // (Eingang 1 − Sonnenfaktor: Wolken 0,2, Regen 0,45, Gewitter 0,65 → hier auf 0…1 gestreckt)
  setOvercast(k) {
    this.overcast = Math.min(1, Math.max(0, k / 0.65));
    // graue Decke ab Regenstärke; ein echtes Foto eines trüben Himmels (Ultra) behält seine Wolken
    const t = Math.min(1, Math.max(0, (this.overcast - 0.3) / 0.32)), deck = t * t * (3 - 2 * t);
    this.u.skyOv.value.set(this.overcast * 0.9, 1 - this.overcast * 0.28, deck * (this.ultraTrueb ? 0.3 : 1));
  }
  // Wolken: weiche Sprites, ziehen langsam mit dem Wind über die Stadt
  buildClouds(scene) {
    const R = rng(31);
    // Haufenwolken (Cumulus): flache Unterseite, aufgetürmte Quellungen, oben sonnenhell,
    // unten bläulich-grau verschattet – drei Varianten statt einer weißen Ellipse
    const cloudTex = (seed) => {
      const Rc = rng(seed);
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const x = c.getContext("2d");
      const base = 178;
      const puffs = [];
      const n = 9 + Math.floor(Rc() * 5);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const cx = 70 + t * 372 + (Rc() - 0.5) * 30;
        const mid = 1 - Math.abs(t - 0.5) * 1.7; // in der Mitte höher
        const r = 34 + mid * 46 + Rc() * 20;
        puffs.push([cx, base - r * (0.35 + mid * 0.45), r]);
      }
      // kleinere Quellungen obenauf
      for (let i = 0; i < 7; i++) {
        const p = puffs[1 + Math.floor(Rc() * (puffs.length - 2))];
        puffs.push([p[0] + (Rc() - 0.5) * p[2], p[1] - p[2] * (0.45 + Rc() * 0.3), p[2] * (0.4 + Rc() * 0.25)]);
      }
      for (const [cx, cy, r] of puffs) {
        const gr = x.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r);
        gr.addColorStop(0, "rgba(255,255,255,1)");
        gr.addColorStop(0.7, "rgba(250,251,253,0.92)");
        gr.addColorStop(1, "rgba(245,247,250,0)");
        x.fillStyle = gr;
        x.beginPath();
        x.arc(cx, cy, r, 0, Math.PI * 2);
        x.fill();
      }
      // Eigenschatten: nach unten grau-blau
      x.globalCompositeOperation = "source-atop";
      const sh = x.createLinearGradient(0, 40, 0, base + 10);
      sh.addColorStop(0, "rgba(255,255,255,0)");
      sh.addColorStop(0.55, "rgba(196,205,220,0.35)");
      sh.addColorStop(1, "rgba(128,140,162,0.75)");
      x.fillStyle = sh;
      x.fillRect(0, 0, 512, 256);
      // flache, weich auslaufende Unterseite
      x.globalCompositeOperation = "destination-out";
      const cut = x.createLinearGradient(0, base - 6, 0, base + 22);
      cut.addColorStop(0, "rgba(0,0,0,0)");
      cut.addColorStop(1, "rgba(0,0,0,1)");
      x.fillStyle = cut;
      x.fillRect(0, base - 6, 512, 256 - base + 6);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      return tex;
    };
    this.cloudMats = [11, 47, 83].map((seed) => new SpriteMaterial({ map: cloudTex(seed), transparent: true, depthWrite: false, fog: false, opacity: 0.95 }));
    this.cloudMat = this.cloudMats[0];
    this.clouds = new Group();
    this.cloudData = [];
    for (let i = 0; i < 22; i++) {
      const sp = new Sprite(this.cloudMats[i % 3]);
      const a = R() * Math.PI * 2, d = 40 + R() * 220;
      const base = { x: Math.cos(a) * d, z: Math.sin(a) * d, y: 70 + R() * 50, s: 70 + R() * 90 };
      sp.scale.set(base.s, base.s * (0.46 + R() * 0.12), 1);
      sp.position.set(base.x, base.y, base.z);
      sp.renderOrder = -0.5;
      this.clouds.add(sp);
      this.cloudData.push({ sp, ...base, v: 1.2 + R() * 1.6 });
    }
    scene.add(this.clouds);
    this.white = new Color("#ffffff");
  }
  moveClouds() {
    const t = performance.now() / 1000;
    for (const c of this.cloudData) {
      let x = c.x + t * c.v;
      x = ((x + 300) % 600) - 300; // am Rand wieder hereinziehen
      c.sp.position.x = x;
    }
  }
  // hours: 0–24; liefert Lichtwerte für die Szene
  update(hours, camPos) {
    let i = 0;
    while (i < KEYS.length - 2 && hours > KEYS[i + 1].h) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const k = Math.min(1, Math.max(0, (hours - a.h) / (b.h - a.h)));
    lerpColor(this.top, a.top, b.top, k);
    lerpColor(this.bottom, a.bottom, b.bottom, k);
    lerpColor(this.skyLight, a.sky, b.sky, k);
    lerpColor(this.groundLight, a.ground, b.ground, k);
    const sun = a.sun + (b.sun - a.sun) * k;
    const hemi = a.hemi + (b.hemi - a.hemi) * k;
    const night = a.night + (b.night - a.night) * k;
    // Sonnenbahn: Aufgang 6 Uhr im Osten (+x), Untergang 20 Uhr im Westen
    const t = (hours - 6) / 14;
    const ang = Math.PI * Math.min(1, Math.max(0, t));
    // etwas tiefere Sonnenbahn (höchstens ~60°): längere, sichtbare Schatten
    this.sunDir.set(Math.cos(ang), Math.max(0.06, Math.sin(ang)) * 0.62, 0.35).normalize();
    this.mat.uniforms.sunStrength.value = Math.min(1, sun / 1.2);
    // geschlossene Wolkendecke (Regen usw.): gezeichneter Verlauf und Himmelslicht grau statt blau,
    // nachts mit dem warmen Stadtschein an der Wolkenunterseite; keine Sterne
    const dk = this.u.skyOv.value.z;
    if (dk > 0) {
      for (const c of [this.top, this.bottom, this.skyLight]) {
        const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
        _grey.setRGB(l, l, l);
        if (c !== this.skyLight) _grey.lerp(cSkyglow, night * 0.45);
        c.lerp(_grey, dk * (c === this.skyLight ? 0.6 : 0.85));
      }
    }
    this.starsMat.opacity = Math.max(0, night - 0.3) * 1.2 * (1 - dk);
    // Fotohimmel: Anteile je Uhrzeit, Helligkeit folgt dem Himmelslicht
    if (this.hasPhoto) {
      let [wd, wk, flip] = hdrWeights(hours);
      const b = Math.min(1.15, hemi / 2.2);
      const U = this.ultra;
      let gd = GAIN_DAY, gk = GAIN_DUSK * Math.max(b, 0.3);
      if (U?.tex.day) {
        this.u.skyDay.value = U.tex.day;
        gd = U.dayGain;
      }
      if (U?.tex.dusk) {
        this.u.skyDusk.value = U.tex.dusk;
        gk = U.duskGain * Math.max(b, 0.3);
      }
      // Ultra-Nachthimmel im Platz des Dämmerungsbildes (die beiden kommen sich nie in die Quere)
      if (U?.tex.night && (hours > 20.9 || hours < 5.2)) {
        const n = hours > 12 ? sm(20.9, 21.8, hours) : 1 - sm(4.3, 5.2, hours);
        this.u.skyDusk.value = U.tex.night;
        wk = n;
        gk = U.nightGain;
        flip = 0;
      }
      this.photo = Math.min(1, wd + wk);
      this.u.skyW.value.set(wd * gd * b, wk * gk, flip, this.photo);
    }
    if (this.cloudMat) {
      // tagsüber weiß, abends rosa-orange, nachts dunkelblau und durchscheinender
      // (nachts kaum heller als der Himmel – nur ein Hauch Stadtschein von unten, sonst leuchten
      // sie wie graue Watte vor dem Sternenhimmel)
      this.cloudMat.color.copy(this.white).lerp(this.bottom, 0.25 + night * 0.6).multiplyScalar((0.45 + Math.min(1, hemi / 2.2) * 0.6) * (1 - night * 0.5));
      if (night > 0) this.cloudMat.color.lerp(cSkyglow, night * 0.18);
      // tagsüber zeigt der Fotohimmel echte Wolken: die gezeichneten dann ausblenden
      this.cloudMat.opacity = (0.95 - night * 0.5) * (1 - this.photo) * (1 - this.u.skyOv.value.z);
      for (const m of this.cloudMats || []) if (m !== this.cloudMat) {
        m.color.copy(this.cloudMat.color);
        m.opacity = this.cloudMat.opacity;
      }
      this.moveClouds();
    }
    if (camPos) {
      this.dome.position.copy(camPos);
      this.stars.position.copy(camPos);
    }
    return { sun, hemi, night, fog: this.bottom };
  }
}

export function fmtClock(hours) {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
