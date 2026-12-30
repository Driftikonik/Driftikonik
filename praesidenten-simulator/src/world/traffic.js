// =====================================================================
//  3D-Stadt · Straßenverkehr
//  Rechtsverkehr auf allen Straßen, Abstand halten, Vorfahrt an Kreuzungen,
//  Bremsen vor Fußgängern. Gezeichnet als InstancedMesh (wenige Draw-Calls).
// =====================================================================
import { InstancedMesh, BoxGeometry, CylinderGeometry, MeshLambertMaterial, MeshBasicMaterial, Object3D, Color, Shape, ExtrudeGeometry, PlaneGeometry, AdditiveBlending } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as L from "./layout.js";
import { lightState } from "./layout.js";
import { rng, headBeamTexture } from "./textures.js";
import { carParts } from "./carmodel.js";
import { carMats, makeBusVehicle } from "./vehicles.js";
import { paint, materialTier } from "./materials.js";

const COLORS = ["#c0392b", "#2c3e50", "#ecf0f1", "#2980b9", "#16a085", "#f39c12", "#7f8c8d", "#1b1b1b", "#8e44ad", "#d35400"];

// Straßen, die am Stadtrand enden, laufen als Landstraße weiter (outskirts.js): Autos fahren
// dort hinaus und kommen von dort herein, statt am Rand plötzlich zu verschwinden
export const LANE_OUT = 46;
function lanes() {
  const out = [];
  const E = L.HALF + LANE_OUT;
  for (const z of L.ROADS_Z) {
    out.push({ axis: "x", line: z + 2, dir: 1, from: -E, to: E });
    out.push({ axis: "x", line: z - 2, dir: -1, from: -E, to: E });
  }
  for (const r of L.ROADS_X) {
    const from = r.from <= -L.HALF + 1 ? -E : r.from, to = r.to >= L.HALF - 1 ? E : r.to;
    out.push({ axis: "z", line: r.x - 2, dir: 1, from, to });
    out.push({ axis: "z", line: r.x + 2, dir: -1, from, to });
  }
  return out;
}
const CROSS = [];
for (const r of L.ROADS_X) for (const z of L.ROADS_Z) if (z >= r.from && z <= r.to) CROSS.push({ x: r.x, z });

// Auto aus Seitenprofilen: Karosserie unten + Dach (Wagenfarbe), Glaskabine und Reifen (dunkel), Felgen
function extrude(points, width, bevel = 0.06) {
  const sh = new Shape();
  points.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  const g = new ExtrudeGeometry(sh, { depth: width, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  g.translate(0, 0, -width / 2);
  g.rotateY(-Math.PI / 2); // Länge entlang z, Front bei +z
  g.deleteAttribute("uv");
  return g;
}
export function carGeometries() {
  const lower = extrude([[-2.0, 0.3], [-2.04, 0.68], [-1.9, 0.86], [-1.3, 0.92], [1.25, 0.9], [1.9, 0.8], [2.04, 0.6], [2.0, 0.3]], 1.6, 0.09);
  const roof = extrude([[-0.78, 1.33], [0.48, 1.33], [0.5, 1.42], [-0.76, 1.42]], 1.46, 0.05);
  const cabin = extrude([[-1.32, 0.88], [-0.82, 1.38], [0.5, 1.38], [1.2, 0.88]], 1.5, 0.05);
  const wheels = [], rims = [];
  for (const [x, z] of [[-0.83, 1.32], [0.83, 1.32], [-0.83, -1.32], [0.83, -1.32]]) {
    const w = new CylinderGeometry(0.34, 0.34, 0.26, 16);
    w.rotateZ(Math.PI / 2);
    w.translate(x, 0.34, z);
    w.deleteAttribute("uv");
    wheels.push(w);
    const r = new CylinderGeometry(0.2, 0.2, 0.28, 12);
    r.rotateZ(Math.PI / 2);
    r.translate(x * 1.01, 0.34, z);
    r.deleteAttribute("uv");
    rims.push(r);
  }
  const lamp = (x, y, z, w, h) => {
    const g = new BoxGeometry(w, h, 0.06);
    g.translate(x, y, z);
    g.deleteAttribute("uv");
    return g;
  };
  const beam = new PlaneGeometry(2.6, 7);
  beam.rotateX(-Math.PI / 2);
  beam.translate(0, 0.07, 5.6);
  return {
    body: mergeGeometries([lower, roof]),
    dark: mergeGeometries([cabin, ...wheels.map((w) => w.toNonIndexed())]),
    rims: mergeGeometries(rims),
    heads: mergeGeometries([lamp(-0.58, 0.68, 2.08, 0.36, 0.14), lamp(0.58, 0.68, 2.08, 0.36, 0.14)]),
    tails: mergeGeometries([lamp(-0.62, 0.74, -2.08, 0.34, 0.13), lamp(0.62, 0.74, -2.08, 0.34, 0.13)]),
    beam,
  };
}

export class Traffic {
  constructor(scene, count, shadows, parked = []) {
    this.o = new Object3D();
    const R = rng(99);
    const L2 = lanes();
    const lod = materialTier() === "hoch" ? "hi" : materialTier() === "mittel" ? "mid" : "lo";
    // Karosserieformen im Verkehr (auf „Niedrig“ nur eine)
    const styles = lod === "lo" ? ["sedan"] : ["sedan", "kompakt", "premium", "kombi", "suv", "ev"];
    this.cars = [];
    for (let i = 0; i < count; i++) {
      const lane = L2[i % L2.length];
      const pos = lane.from + R() * (lane.to - lane.from);
      this.cars.push({ lane, pos, speed: 6 + R() * 4, max: 7 + R() * 5, color: COLORS[Math.floor(R() * COLORS.length)], style: styles[i % styles.length] });
    }
    parked.forEach((pc, i) => (pc.style = styles[(i * 3 + 1) % styles.length]));
    const M = carMats();
    this.mats = M;
    // Lack mit Klarlack (Farbe je Instanz)
    this.paintMat = paint("#ffffff");
    this.sets = {};
    this.meshes = [];
    const c = new Color();
    for (const st of styles) {
      const P = carParts(st, lod);
      const moving = this.cars.filter((x) => x.style === st);
      const still = parked.filter((x) => x.style === st);
      const n = moving.length + still.length;
      if (!n) continue;
      const mk = (geom, mat, cast) => {
        if (!geom) return null;
        const m = new InstancedMesh(geom, mat, n);
        m.castShadow = cast && shadows;
        m.receiveShadow = shadows;
        m.frustumCulled = false;
        scene.add(m);
        this.meshes.push(m);
        return m;
      };
      const set = { P, n, parts: [mk(P.paint, this.paintMat, true), mk(P.dark, M.dark, true), mk(P.trim, M.trim, lod === "hi"), mk(P.metal, M.metal, shadows && lod === "hi"), mk(P.glass, M.glass, false), mk(P.heads, M.head, false), mk(P.tails, M.tail, false), mk(P.housing, M.housing, false), mk(P.plates, M.plate, false), mk(P.shadow, M.shadow, false)].filter(Boolean) };
      set.paint = set.parts[0];
      set.beams = mk(P.beam, null, false);
      moving.forEach((car, i) => {
        car.set = set;
        car.slot = i;
        set.paint.setColorAt(i, c.set(car.color));
      });
      still.forEach((pc, j) => {
        const i = moving.length + j;
        this.o.position.set(pc.x, 0.02, pc.z);
        this.o.rotation.set(0, pc.rot, 0);
        this.o.updateMatrix();
        for (const m of set.parts) m.setMatrixAt(i, this.o.matrix);
        set.paint.setColorAt(i, c.set(pc.color));
        // geparkte Autos: keine Lichtkegel
        this.o.scale.set(0, 0, 0);
        this.o.updateMatrix();
        set.beams?.setMatrixAt(i, this.o.matrix);
        this.o.scale.set(1, 1, 1);
      });
      this.sets[st] = set;
    }
    // Scheinwerferkegel auf der Fahrbahn (nur nachts sichtbar)
    // Linienbusse (gelb) auf der Hauptstraße und der Parkallee, halten an den Haltestellen
    this.buses = [2, 0].map((li, i) => {
      const lane = L2[li];
      const mesh = makeBusVehicle(shadows);
      scene.add(mesh);
      return { lane, pos: lane.from + 20 + i * 60, speed: 5, max: 8, bus: true, mesh, wait: 0, lastStop: null };
    });
    this.cars.push(...this.buses);
    this.beamMat = new MeshBasicMaterial({ color: "#ffe9b0", map: headBeamTexture(), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
    for (const st of Object.values(this.sets)) if (st.beams) st.beams.material = this.beamMat;
    this.parked = parked;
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
        const need = o.bus || car.bus ? 8.5 : 5;
        if (gap > 0 && gap < need + 4) target = Math.min(target, (gap - need) * 1.5);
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
      // Bus: an jeder Haltestelle auf seiner Seite kurz halten
      if (car.bus) {
        if (car.wait > 0) {
          car.wait -= dt;
          target = 0;
        } else {
          for (const st of L.BUS_STOPS) {
            const along = car.lane.axis === "x" ? (st.x - x) * car.lane.dir : (st.z - z) * car.lane.dir;
            const across = car.lane.axis === "x" ? Math.abs(st.z - z) : Math.abs(st.x - x);
            if (across < 4.2 && along > 0 && along < 9 && car.lastStop !== st) target = Math.min(target, Math.max(0, along - 0.5) * 1.2);
            if (across < 4.2 && Math.abs(along) < 0.8 && car.lastStop !== st) {
              car.wait = 4;
              car.lastStop = st;
              target = 0;
            }
          }
        }
      }
      target = Math.max(0, target);
      car.speed += (target - car.speed) * Math.min(1, dt * 2.5);
      car.pos += car.speed * dt * car.lane.dir;
      if (car.lane.dir > 0 && car.pos > car.lane.to + 3) car.pos = car.lane.from - 3;
      if (car.lane.dir < 0 && car.pos < car.lane.from - 3) car.pos = car.lane.to + 3;
    }
    const o = this.o;
    for (const car of cars) {
      const [x, z] = this.xz(car);
      const ry = car.lane.axis === "x" ? (car.lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : car.lane.dir > 0 ? 0 : Math.PI;
      if (car.bus) {
        car.mesh.position.set(x, 0.02, z);
        car.mesh.rotation.y = ry;
        continue;
      }
      o.position.set(x, 0.02, z);
      o.rotation.set(0, ry, 0);
      o.updateMatrix();
      for (const m of car.set.parts) m.setMatrixAt(car.slot, o.matrix);
      car.set.beams?.setMatrixAt(car.slot, o.matrix);
    }
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
    for (const st of Object.values(this.sets)) if (st.beams) st.beams.visible = night > 0.15;
    this.beamMat.opacity = night * 0.22;
    // Scheinwerfer und Rücklichter nachts heller (Bloom auf „Hoch“)
    if (this.mats.head.emissiveIntensity !== undefined) {
      this.mats.head.emissiveIntensity = 0.4 + night * 2.6;
      this.mats.tail.emissiveIntensity = 0.25 + night * 1.6;
      if (this.mats.housing?.emissiveIntensity !== undefined) this.mats.housing.emissiveIntensity = night * 0.9;
    }
    // Linienbusse: Innenraum nachts beleuchtet
    for (const b of this.buses || []) for (const m of b.mesh.userData.interior || []) if (m.emissiveIntensity !== undefined) m.emissiveIntensity = night * (m.userData.nightK ?? 0.28);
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
      const hl = car.bus ? 5.75 : car.set?.P.len || 2.1, hw = car.bus ? 1.3 : car.set?.P.wid || 0.95;
      const hx = car.lane.axis === "x" ? hl : hw, hz = car.lane.axis === "x" ? hw : hl;
      if (Math.abs(x - cx) < hx + r && Math.abs(z - cz) < hz + r) return true;
    }
    return false;
  }
}
