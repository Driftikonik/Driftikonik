// =====================================================================
//  3D-Vorschau der eigenen Figur (Charaktererstellung, Beförderung)
//  Studiolicht, Marmorpodest mit Goldring. Sobald die echten Menschen
//  (bzw. das gewählte Gesicht) geladen sind, wird die gebaute Ersatzfigur
//  von selbst gegen die echte Figur getauscht.
// =====================================================================
import { Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Mesh, CylinderGeometry, CircleGeometry, TorusGeometry, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, ACESFilmicToneMapping, PMREMGenerator } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { makeHumanoid, animateHumanoid, disposeHumanoid } from "./characters.js";
import { REAL, hasAvatar } from "./realpeople.js";

// heller Marmor mit feinen grauen Adern (einmal gezeichnet)
function marbleTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#ece6dc";
  g.fillRect(0, 0, 256, 256);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = `rgba(120,112,104,${0.08 + rnd() * 0.16})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    g.beginPath();
    let x = rnd() * 256, y = rnd() * 256;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      const nx = x + (rnd() - 0.3) * 90, ny = y + (rnd() - 0.5) * 70;
      g.quadraticCurveTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 60, nx, ny);
      x = nx;
      y = ny;
    }
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
// weicher Kontaktschatten unter den Füßen
function blobTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, "rgba(0,0,0,0.55)");
  r.addColorStop(0.6, "rgba(0,0,0,0.18)");
  r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

export class AvatarPreview {
  constructor(canvas, { look, rank = 0, name }) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new Scene();
    // Studio-Umgebung für glaubwürdige Haut, Stoffe und das Gold
    const pm = new PMREMGenerator(this.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.55;
    this.camera = new PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 1.18, 4.5);
    this.camera.lookAt(0, 0.92, 0);
    this.scene.add(new HemisphereLight("#eef2ff", "#4a4036", 0.7));
    const key = new DirectionalLight("#fff0dc", 2.3);
    key.position.set(-2.2, 3.6, 3.2);
    const rim = new DirectionalLight("#b9d2ff", 1.7);
    rim.position.set(2.6, 2.6, -2.6);
    const fill = new DirectionalLight("#ffe6cc", 0.45);
    fill.position.set(2.5, 1.2, 2.5);
    this.scene.add(key, rim, fill);
    // Podest: dunkler Sockel, Marmorplatte, Goldring, Kontaktschatten
    this.own = [];
    const add = (geo, mat, y, rx = 0) => {
      const m = new Mesh(geo, mat);
      m.position.y = y;
      m.rotation.x = rx;
      this.own.push(geo, mat);
      this.scene.add(m);
      return m;
    };
    add(new CylinderGeometry(0.96, 1.02, 0.14, 64), new MeshStandardMaterial({ color: "#232833", roughness: 0.45, metalness: 0.25 }), -0.085);
    this.marble = marbleTexture();
    add(new CylinderGeometry(0.9, 0.9, 0.018, 64), new MeshStandardMaterial({ color: "#ffffff", map: this.marble, roughness: 0.3, metalness: 0 }), -0.009);
    add(new TorusGeometry(0.905, 0.017, 12, 96), new MeshStandardMaterial({ color: "#d9b25a", roughness: 0.28, metalness: 1 }), -0.01, -Math.PI / 2);
    this.blob = blobTexture();
    add(new CircleGeometry(0.5, 32), new MeshBasicMaterial({ map: this.blob, transparent: true, depthWrite: false }), 0.002, -Math.PI / 2);
    this.rot = -0.45;
    this.t = 0;
    this.check = 0;
    this.set(look, rank, name);
    this.resize();
  }
  // Kann die echte Figur schon gezeigt werden? (alle Menschen geladen und das gewählte Gesicht da)
  realState(look) {
    if (!REAL.ready) return false;
    return !look?.figur || look.figur === "auto" || hasAvatar(look.figur);
  }
  set(look, rank = 0, name) {
    this.look = look;
    this.rank = rank;
    this.name = name;
    const real = this.realState(look);
    const key = JSON.stringify([look, rank, real]);
    if (key === this.key) return;
    this.key = key;
    this.real = real;
    if (this.fig) {
      this.scene.remove(this.fig);
      disposeHumanoid(this.fig);
    }
    this.fig = makeHumanoid({ id: name || "vorschau", look, rank, shadows: false });
    // Vorschau: immer die ruhige Grundbewegung (keine zufälligen Abwechslungen)
    this.fig.userData.plain = true;
    this.fig.rotation.y = this.rot;
    this.scene.add(this.fig);
    this.fig.userData.wave = 1.1;
  }
  spin(dx) {
    this.rot += dx;
    this.idle = 2.5;
  }
  update(dt) {
    this.t += dt;
    // zweimal pro Sekunde prüfen, ob die echte Figur inzwischen bereitsteht
    this.check -= dt;
    if (this.check <= 0) {
      this.check = 0.5;
      if (this.realState(this.look) !== this.real) this.set(this.look, this.rank, this.name);
    }
    if (this.idle > 0) this.idle -= dt;
    else {
      // von selbst nicht ganz herumdrehen (sonst sieht man das gewählte Gesicht oft von hinten):
      // sanft zur Vorderseite zurück und leicht hin und her schwenken
      const two = Math.PI * 2;
      let d = Math.sin(this.t * 0.5) * 0.55 - this.rot;
      d = ((((d + Math.PI) % two) + two) % two) - Math.PI;
      this.rot += d * Math.min(1, dt * 1.6);
    }
    this.fig.rotation.y = this.rot;
    animateHumanoid(this.fig, 0, dt);
    this.renderer.render(this.scene, this.camera);
  }
  resize() {
    const w = this.canvas.clientWidth || 200, h = this.canvas.clientHeight || 240;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // schmale Vorschau: etwas weiter weg, damit Kopf und Füße drin bleiben
    this.camera.position.z = w / h < 0.75 ? 5.3 : 4.5;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.fig) disposeHumanoid(this.fig);
    for (const o of this.own) o.dispose();
    this.marble.dispose();
    this.blob.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
