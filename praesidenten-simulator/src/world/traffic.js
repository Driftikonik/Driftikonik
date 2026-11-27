// =====================================================================
//  3D-Stadt · Straßenverkehr
//  Rechtsverkehr auf allen Straßen, Abstand halten, Vorfahrt an Kreuzungen,
//  Bremsen vor Fußgängern. Gezeichnet als InstancedMesh (wenige Draw-Calls).
// =====================================================================
import { InstancedMesh, BoxGeometry, CylinderGeometry, MeshLambertMaterial, MeshBasicMaterial, Object3D, Color } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as L from "./layout.js";
import { lightState } from "./layout.js";
import { rng } from "./textures.js";

const COLORS = ["#c0392b", "#2c3e50", "#ecf0f1", "#2980b9", "#16a085", "#f39c12", "#7f8c8d", "#1b1b1b", "#8e44ad", "#d35400"];

function lanes() {
  const out = [];
  for (const z of L.ROADS_Z) {
    out.push({ axis: "x", line: z + 2, dir: 1, from: -L.HALF, to: L.HALF });
    out.push({ axis: "x", line: z - 2, dir: -1, from: -L.HALF, to: L.HALF });
  }
  for (const r of L.ROADS_X) {
    out.push({ axis: "z", line: r.x - 2, dir: 1, from: r.from, to: r.to });
    out.push({ axis: "z", line: r.x + 2, dir: -1, from: r.from, to: r.to });
  }
  return out;
}
const CROSS = [];
for (const r of L.ROADS_X) for (const z of L.ROADS_Z) if (z >= r.from && z <= r.to) CROSS.push({ x: r.x, z });

export class Traffic {
  constructor(scene, count, shadows, parked = []) {
    const R = rng(99);
    const L2 = lanes();
    this.cars = [];
    for (let i = 0; i < count; i++) {
      const lane = L2[i % L2.length];
      const pos = lane.from + R() * (lane.to - lane.from);
      this.cars.push({ lane, pos, speed: 6 + R() * 4, max: 7 + R() * 5, color: COLORS[Math.floor(R() * COLORS.length)] });
    }
    const body = new BoxGeometry(1.8, 0.6, 4.1);
    body.translate(0, 0.62, 0);
    const cabin = new BoxGeometry(1.6, 0.55, 2.1);
    cabin.translate(0, 1.18, -0.25);
    this.bodies = new InstancedMesh(body, new MeshLambertMaterial({ color: "#ffffff" }), count);
    const wheelGeos = [];
    for (const [x, z] of [[-0.85, 1.3], [0.85, 1.3], [-0.85, -1.3], [0.85, -1.3]]) {
      const w = new CylinderGeometry(0.34, 0.34, 0.24, 12);
      w.rotateZ(Math.PI / 2);
      w.translate(x, 0.34, z);
      wheelGeos.push(w);
    }
    const glass = cabin.clone();
    glass.scale(1.02, 0.86, 1.02);
    glass.translate(0, 0.17, 0);
    this.darks = new InstancedMesh(mergeGeometries([...wheelGeos, glass]), new MeshLambertMaterial({ color: "#1d2430" }), count);
    const lightsFront = [];
    for (const x of [-0.6, 0.6]) {
      const g = new BoxGeometry(0.32, 0.16, 0.06);
      g.translate(x, 0.72, 2.06);
      lightsFront.push(g);
    }
    const lightsBack = [];
    for (const x of [-0.6, 0.6]) {
      const g = new BoxGeometry(0.32, 0.14, 0.06);
      g.translate(x, 0.74, -2.06);
      lightsBack.push(g);
    }
    this.headMat = new MeshBasicMaterial({ color: "#fff4d0" });
    this.tailMat = new MeshBasicMaterial({ color: "#c0392b" });
    this.heads = new InstancedMesh(mergeGeometries(lightsFront), this.headMat, count);
    this.tails = new InstancedMesh(mergeGeometries(lightsBack), this.tailMat, count);
    const c = new Color();
    this.cars.forEach((car, i) => this.bodies.setColorAt(i, c.set(car.color)));
    this.bodies.castShadow = shadows;
    this.darks.castShadow = shadows;
    scene.add(this.bodies, this.darks, this.heads, this.tails);
    this.o = new Object3D();
    // parkende Autos (stehen still, sind aber Hindernisse)
    this.parked = parked;
    if (parked.length) {
      const pb = new InstancedMesh(body, this.bodies.material, parked.length);
      const pd = new InstancedMesh(this.darks.geometry, this.darks.material, parked.length);
      parked.forEach((pc, i) => {
        this.o.position.set(pc.x, 0.02, pc.z);
        this.o.rotation.set(0, pc.rot, 0);
        this.o.updateMatrix();
        pb.setMatrixAt(i, this.o.matrix);
        pd.setMatrixAt(i, this.o.matrix);
        pb.setColorAt(i, c.set(pc.color));
      });
      pb.castShadow = pd.castShadow = shadows;
      scene.add(pb, pd);
    }
    this.t = 0;
    this.update(0, []);
  }
  xz(car) {
    return car.lane.axis === "x" ? [car.pos, car.lane.line] : [car.lane.line, car.pos];
  }
  // pedestrians: Liste von {x, z} (Spieler und Figuren)
  update(dt, pedestrians, night = 0, t = this.t + dt) {
    this.t = t;
    const cars = this.cars;
    for (const car of cars) {
      const [x, z] = this.xz(car);
      let target = car.max;
      // Abstand zum Vordermann auf derselben Spur
      for (const o of cars) {
        if (o === car || o.lane !== car.lane) continue;
        const gap = (o.pos - car.pos) * car.lane.dir;
        if (gap > 0 && gap < 9) target = Math.min(target, (gap - 5) * 1.5);
      }
      // Fußgänger vor dem Auto
      for (const p of pedestrians) {
        const along = car.lane.axis === "x" ? (p.x - x) * car.lane.dir : (p.z - z) * car.lane.dir;
        const across = car.lane.axis === "x" ? Math.abs(p.z - z) : Math.abs(p.x - x);
        if (along > 0 && along < 8 && across < 1.6) target = Math.min(target, (along - 3.2) * 2);
      }
      // Vorfahrt: Kreuzung belegt durch Querverkehr → warten
      for (const k of CROSS) {
        const ahead = car.lane.axis === "x" ? (k.x - x) * car.lane.dir : (k.z - z) * car.lane.dir;
        const onLine = car.lane.axis === "x" ? Math.abs(k.z - z) < 5 : Math.abs(k.x - x) < 5;
        if (!onLine || ahead < 4 || ahead > 12) continue;
        const busy = cars.some((o) => {
          if (o.lane.axis === car.lane.axis) return false;
          const [ox, oz] = this.xz(o);
          return Math.abs(ox - k.x) < 5.5 && Math.abs(oz - k.z) < 5.5;
        });
        if (busy) target = Math.min(target, (ahead - 6) * 1.5);
        // Ampel: bei Rot oder Gelb vor der Haltelinie stehen bleiben
        if (lightState(car.lane.axis, t) !== "green" && ahead > 4.6) target = Math.min(target, (ahead - 6.4) * 1.6);
      }
      target = Math.max(0, target);
      car.speed += (target - car.speed) * Math.min(1, dt * 2.5);
      car.pos += car.speed * dt * car.lane.dir;
      if (car.lane.dir > 0 && car.pos > car.lane.to + 3) car.pos = car.lane.from - 3;
      if (car.lane.dir < 0 && car.pos < car.lane.from - 3) car.pos = car.lane.to + 3;
    }
    const o = this.o;
    cars.forEach((car, i) => {
      const [x, z] = this.xz(car);
      o.position.set(x, 0.02, z);
      o.rotation.set(0, car.lane.axis === "x" ? (car.lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : car.lane.dir > 0 ? 0 : Math.PI, 0);
      o.updateMatrix();
      this.bodies.setMatrixAt(i, o.matrix);
      this.darks.setMatrixAt(i, o.matrix);
      this.heads.setMatrixAt(i, o.matrix);
      this.tails.setMatrixAt(i, o.matrix);
    });
    for (const m of [this.bodies, this.darks, this.heads, this.tails]) m.instanceMatrix.needsUpdate = true;
    this.headMat.color.setRGB(0.55 + night * 0.45, 0.55 + night * 0.42, 0.5 + night * 0.3);
  }
  // Autos als Hindernis für den Spieler
  blocks(x, z, r = 0.5) {
    for (const pc of this.parked) {
      const along = Math.abs(Math.cos(pc.rot)) > 0.5;
      const hx = along ? 0.95 : 2.1, hz = along ? 2.1 : 0.95;
      if (Math.abs(x - pc.x) < hx + r && Math.abs(z - pc.z) < hz + r) return true;
    }
    for (const car of this.cars) {
      const [cx, cz] = this.xz(car);
      const hx = car.lane.axis === "x" ? 2.1 : 0.95, hz = car.lane.axis === "x" ? 0.95 : 2.1;
      if (Math.abs(x - cx) < hx + r && Math.abs(z - cz) < hz + r) return true;
    }
    return false;
  }
}
