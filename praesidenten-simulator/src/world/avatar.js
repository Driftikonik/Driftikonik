// =====================================================================
//  3D-Vorschau der eigenen Figur (Charaktererstellung)
// =====================================================================
import { Scene, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight, Mesh, CylinderGeometry, CircleGeometry, MeshLambertMaterial, MeshBasicMaterial, SRGBColorSpace } from "three";
import { makeHumanoid, animateHumanoid, disposeHumanoid } from "./characters.js";

export class AvatarPreview {
  constructor(canvas, { look, rank = 0, name }) {
    this.canvas = canvas;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(34, 1, 0.1, 50);
    this.camera.position.set(0, 1.35, 4.4);
    this.camera.lookAt(0, 1.0, 0);
    this.scene.add(new HemisphereLight("#f4f1ff", "#3a3428", 2.4));
    const key = new DirectionalLight("#fff1d6", 2.2);
    key.position.set(2.5, 4, 3);
    const rim = new DirectionalLight("#9fc2ff", 1.4);
    rim.position.set(-3, 2.5, -2.5);
    this.scene.add(key, rim);
    this.podium = new Mesh(new CylinderGeometry(0.85, 0.95, 0.16, 40), new MeshLambertMaterial({ color: "#2a3142" }));
    this.podium.position.y = -0.08;
    const ring = new Mesh(new CircleGeometry(0.86, 40), new MeshBasicMaterial({ color: "#e7c463", transparent: true, opacity: 0.18 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.005;
    this.scene.add(this.podium, ring);
    this.rot = -0.5;
    this.t = 0;
    this.set(look, rank, name);
    this.resize();
  }
  set(look, rank = 0, name) {
    const key = JSON.stringify([look, rank]);
    if (key === this.key) return;
    this.key = key;
    if (this.fig) {
      this.scene.remove(this.fig);
      disposeHumanoid(this.fig);
    }
    this.fig = makeHumanoid({ id: name || "vorschau", look, rank, shadows: false });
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
    if (this.idle > 0) this.idle -= dt;
    else this.rot += dt * 0.5;
    this.fig.rotation.y = this.rot;
    animateHumanoid(this.fig, 0, dt);
    this.renderer.render(this.scene, this.camera);
  }
  resize() {
    const w = this.canvas.clientWidth || 200, h = this.canvas.clientHeight || 240;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.fig) disposeHumanoid(this.fig);
    this.podium.geometry.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
