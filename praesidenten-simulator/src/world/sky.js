// =====================================================================
//  3D-Stadt · Himmel und Tageszeit
//  Himmelskuppel (Shader), Sonne, Sterne, Licht- und Nebelfarben je Uhrzeit.
// =====================================================================
import { Mesh, SphereGeometry, ShaderMaterial, BackSide, Color, Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, Vector3, Sprite, SpriteMaterial, CanvasTexture, SRGBColorSpace, Group } from "three";
import { rng } from "./textures.js";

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

export class Sky {
  constructor(scene) {
    this.top = new Color();
    this.bottom = new Color();
    this.skyLight = new Color();
    this.groundLight = new Color();
    this.sunDir = new Vector3(0.4, 0.8, 0.3).normalize();
    this.mat = new ShaderMaterial({
      uniforms: { top: { value: this.top }, bottom: { value: this.bottom }, sunDir: { value: this.sunDir }, sunStrength: { value: 1 } },
      vertexShader: `varying vec3 vDir; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform float sunStrength; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(bottom, top, pow(h, 0.55));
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
  }
  // Wolken: weiche Sprites, ziehen langsam mit dem Wind über die Stadt
  buildClouds(scene) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 128;
    const x = c.getContext("2d");
    const R = rng(31);
    for (let i = 0; i < 26; i++) {
      const cx = 40 + R() * 176, cy = 52 + R() * 40, r = 18 + R() * 34;
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, "rgba(255,255,255,0.9)");
      gr.addColorStop(0.55, "rgba(255,255,255,0.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.beginPath();
      x.arc(cx, cy, r, 0, Math.PI * 2);
      x.fill();
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    this.cloudMat = new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.92 });
    this.clouds = new Group();
    this.cloudData = [];
    for (let i = 0; i < 22; i++) {
      const sp = new Sprite(this.cloudMat);
      const a = R() * Math.PI * 2, d = 40 + R() * 220;
      const base = { x: Math.cos(a) * d, z: Math.sin(a) * d, y: 70 + R() * 50, s: 60 + R() * 90 };
      sp.scale.set(base.s, base.s * (0.38 + R() * 0.2), 1);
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
    this.sunDir.set(Math.cos(ang), Math.max(0.06, Math.sin(ang)) * 0.95, 0.35).normalize();
    this.mat.uniforms.sunStrength.value = Math.min(1, sun / 1.2);
    this.starsMat.opacity = Math.max(0, night - 0.3) * 1.2;
    if (this.cloudMat) {
      // tagsüber weiß, abends rosa-orange, nachts dunkelblau und durchscheinender
      this.cloudMat.color.copy(this.white).lerp(this.bottom, 0.35 + night * 0.4).multiplyScalar(0.45 + Math.min(1, hemi / 2.2) * 0.6);
      this.cloudMat.opacity = 0.92 - night * 0.45;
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
