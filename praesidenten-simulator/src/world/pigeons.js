// =====================================================================
//  3D-Stadt · Stadttauben auf dem Marktplatz (seit 2.8)
//  Ein kleiner Schwarm Straßentauben: blaugrau mit schillerndem Hals (grün und violett),
//  zwei schwarzen Flügelbinden, dunklem Schwanzende, rosa Füßen und dunklem Schnabel mit
//  weißer Wachshaut.
//  • sie laufen mit nickendem Kopf, bleiben stehen und picken nach Krümeln (gern vor dem
//    Bäckerei-Stand)
//  • kommt jemand näher als gut zwei Meter, fliegen sie mit schlagenden Flügeln auf; die
//    Nachbarn fliegen mit, im Gleitflug geht es über den Platz, gebremst wird mit steilen
//    Flügeln und sie landen ein Stück weiter wieder
//  • nachts schlafen sie (dann sind sie nicht zu sehen)
//  Gezeichnet mit vier InstancedMeshes (Körper, Kopf, linker und rechter Flügel): wenige
//  Draw-Calls, egal wie viele Tauben.
//  Spieleentwickler: Niyadim
// =====================================================================
import { InstancedMesh, SphereGeometry, ConeGeometry, BoxGeometry, CylinderGeometry, Object3D, Matrix4, Color, Float32BufferAttribute, DynamicDrawUsage, DoubleSide } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { surface } from "./materials.js";
import * as L from "./layout.js";

const GROUND = 0.065; // Oberkante des Pflasters auf dem Marktplatz
const _c = new Color();

// Ecken einfärben: fn(farbe, x, y, z) in den Koordinaten des fertigen Teils
function paint(g, fn) {
  const h = g.index ? g.toNonIndexed() : g;
  const p = h.attributes.position, arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    fn(_c, p.getX(i), p.getY(i), p.getZ(i));
    arr.set([_c.r, _c.g, _c.b], i * 3);
  }
  h.setAttribute("color", new Float32BufferAttribute(arr, 3));
  h.deleteAttribute("uv");
  return h;
}
const col = (hex) => (c) => c.set(hex);

// Körper (lokal: Blick nach +z, Füße im Ursprung) mit Hals, Schwanz und Beinen
function bodyGeometry(seg) {
  const body = new SphereGeometry(1, seg, Math.round(seg * 0.65));
  body.scale(0.075, 0.068, 0.135);
  body.rotateX(-0.28);
  body.translate(0, 0.118, 0);
  const grey = new Color("#9aa1ac"), dark = new Color("#7d848f"), belly = new Color("#a9afb8");
  const parts = [
    paint(body, (c, x, y, z) => {
      c.copy(y > 0.14 ? dark : y < 0.09 ? belly : grey);
      if (z < -0.08) c.lerp(new Color("#6f7681"), 0.5); // Bürzel und Unterschwanz dunkler
      if (z > 0.06 && y > 0.12) c.lerp(new Color("#7f7194"), 0.35); // Brust mit violettem Schimmer
    }),
  ];
  const neck = new CylinderGeometry(0.03, 0.046, 0.085, seg, 2);
  neck.rotateX(0.5);
  neck.translate(0, 0.19, 0.085);
  parts.push(
    paint(neck, (c, x, y, z) => {
      const a = Math.atan2(x, z);
      c.set(Math.sin(a * 3 + y * 60) > 0 ? "#4f8a72" : "#7d5e8e"); // schillernd grün und violett
    }),
  );
  const tail = new BoxGeometry(0.072, 0.014, 0.12, 1, 1, 3);
  tail.rotateX(0.18);
  tail.translate(0, 0.108, -0.175);
  parts.push(paint(tail, (c, x, y, z) => c.set(z < -0.215 ? "#2d3138" : "#858c97")));
  for (const s of [-1, 1]) {
    const leg = new CylinderGeometry(0.0055, 0.0055, 0.065, 5);
    leg.translate(s * 0.022, 0.034, 0.012);
    parts.push(paint(leg, col("#c86a6e")));
    const foot = new BoxGeometry(0.014, 0.005, 0.042);
    foot.translate(s * 0.022, 0.0025, 0.022);
    parts.push(paint(foot, col("#b75c62")));
  }
  return mergeGeometries(parts);
}
// Kopf (Ursprung am Halsansatz) mit Schnabel, Wachshaut und orangefarbenen Augen
function headGeometry(seg) {
  const head = new SphereGeometry(0.034, seg, Math.round(seg * 0.7));
  head.scale(1, 0.95, 1.1);
  head.translate(0, 0.012, 0.012);
  const parts = [paint(head, col("#6f7783"))];
  const beak = new ConeGeometry(0.0075, 0.03, 6);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, 0.004, 0.058);
  parts.push(paint(beak, col("#34363a")));
  const cere = new SphereGeometry(0.0075, 6, 4);
  cere.scale(1, 0.7, 1.2);
  cere.translate(0, 0.011, 0.044);
  parts.push(paint(cere, col("#e9e6df")));
  for (const s of [-1, 1]) {
    const eye = new SphereGeometry(0.0062, 6, 4);
    eye.translate(s * 0.026, 0.02, 0.026);
    parts.push(paint(eye, col("#e0792a")));
    const pupil = new SphereGeometry(0.003, 5, 3);
    pupil.translate(s * 0.031, 0.02, 0.028);
    parts.push(paint(pupil, col("#111111")));
  }
  return mergeGeometries(parts);
}
// Flügel, ausgebreitet nach +x (Ursprung an der Schulter); zwei schwarze Binden, dunkle Handschwingen
function wingGeometry(seg, side) {
  const w = new SphereGeometry(1, seg, 6);
  w.scale(0.135, 0.011, 0.058);
  w.translate(0.135, 0, -0.012);
  const g = paint(w, (c, x, y, z) => {
    c.set("#9aa1ac");
    if (x > 0.2) c.set("#5f656e"); // Handschwingen
    else if (z < 0.0 && ((x > 0.05 && x < 0.07) || (x > 0.095 && x < 0.115))) c.set("#24272c"); // Flügelbinden
  });
  if (side < 0) g.scale(-1, 1, 1);
  return g;
}

export function buildPigeons(city, q) {
  const M = L.PLAZAS[0];
  const B = L.byId?.baeckerei;
  const seg = q.name === "niedrig" ? 8 : 12;
  const N = q.name === "niedrig" ? 8 : 14;
  const mat = surface("#ffffff", { vertexColors: true, roughness: 0.72 });
  const wingMat = surface("#ffffff", { vertexColors: true, roughness: 0.75, side: DoubleSide });
  const mk = (g, m) => {
    const im = new InstancedMesh(g, m, N);
    im.instanceMatrix.setUsage(DynamicDrawUsage);
    im.frustumCulled = false; // die Tauben bewegen sich, eine feste Hülle würde nicht passen
    city.group.add(im);
    return im;
  };
  const bodies = mk(bodyGeometry(seg), mat);
  const heads = mk(headGeometry(seg), mat);
  const wingR = mk(wingGeometry(seg, 1), wingMat);
  const wingL = mk(wingGeometry(seg, -1), wingMat);
  bodies.castShadow = q.shadows;
  const meshes = [bodies, heads, wingR, wingL];

  // freie Stelle auf dem Platz (nicht in Ständen, Bänken, Laternen, Mülleimern)
  const x0 = M.x - M.w / 2 + 1, x1 = M.x + M.w / 2 - 1, z0 = M.z - M.d / 2 + 1, z1 = M.z + M.d / 2 - 1;
  const free = (x, z) => x > x0 && x < x1 && z > z0 && z < z1 && city.propFree(x, z, 0.3);
  let seed = 913;
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const spot = (nearBakery) => {
    for (let k = 0; k < 40; k++) {
      const x = nearBakery && B ? B.x - 0.6 + (R() - 0.5) * 4.5 : x0 + R() * (x1 - x0);
      const z = nearBakery && B ? B.z + (R() - 0.5) * 5 : z0 + R() * (z1 - z0);
      if (free(x, z)) return [x, z];
    }
    return [M.x, M.z - 3];
  };
  const birds = [];
  for (let i = 0; i < N; i++) {
    const [x, z] = spot(i % 2 === 0);
    birds.push({ x, z, y: GROUND, yaw: R() * 6.28, state: "walk", t: R() * 2, phase: R() * 6, pitch: 0, fly: null });
  }

  const o = new Object3D(), mb = new Matrix4(), mp = new Matrix4();
  const SH = 0.055, HEAD = [0, 0.222, 0.108];
  const place = (i, b, flap, fold) => {
    o.position.set(b.x, b.y, b.z);
    o.rotation.set(b.pitch, b.yaw, 0, "YXZ");
    o.scale.setScalar(1);
    o.updateMatrix();
    mb.copy(o.matrix);
    bodies.setMatrixAt(i, mb);
    // Kopf: nickt beim Laufen vor und zurück, beim Picken zusätzlich nach unten
    const nod = b.state === "walk" ? Math.max(0, Math.sin(b.phase)) * 0.018 : 0;
    o.position.set(HEAD[0], HEAD[1], HEAD[2] + nod);
    o.rotation.set(b.state === "peck" ? 0.5 : 0, 0, 0);
    o.updateMatrix();
    heads.setMatrixAt(i, mp.multiplyMatrices(mb, o.matrix));
    // angelegt: Flügel kürzer, hochkant an die Flanke gedreht; im Flug flach ausgebreitet
    const folded = b.state !== "fly";
    for (const [s, im] of [[1, wingR], [-1, wingL]]) {
      o.position.set(s * (folded ? 0.058 : SH), folded ? 0.138 : 0.15, 0.045);
      o.rotation.set(folded ? 1.05 : 0, s * fold, s * flap, "YXZ");
      o.scale.set(folded ? 0.78 : 1, 1, 1);
      o.updateMatrix();
      im.setMatrixAt(i, mp.multiplyMatrices(mb, o.matrix));
    }
    o.scale.set(1, 1, 1);
  };

  const startFly = (b, fx, fz) => {
    // weg von der Störung (fx/fz: Richtung weg), 6–12 m weiter, freie Landestelle
    let tx = b.x, tz = b.z;
    for (let k = 0; k < 20; k++) {
      const a = Math.atan2(fx, fz) + (R() - 0.5) * 1.6, d = 6 + R() * 6;
      const x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d;
      if (free(x, z)) {
        tx = x;
        tz = z;
        break;
      }
      if (k === 19) [tx, tz] = spot(false);
    }
    const dist = Math.hypot(tx - b.x, tz - b.z);
    b.state = "fly";
    b.fly = { fx: b.x, fz: b.z, tx, tz, t: 0, dur: dist / 4.2 + 0.9, h: 2.5 + R() * 2.5 };
    b.yaw = Math.atan2(tx - b.x, tz - b.z);
  };

  let visible = true;
  return {
    meshes,
    get birds() {
      return birds;
    },
    update(dt, peds = [], night = 0) {
      const show = night < 0.45;
      if (show !== visible) {
        visible = show;
        for (const m of meshes) m.visible = show;
      }
      if (!show) return;
      dt = Math.min(dt, 0.1);
      // aufschrecken: jemand ist zu nahe
      for (const b of birds) {
        if (b.state === "fly") continue;
        for (const p of peds) {
          const dx = b.x - p.x, dz = b.z - p.z;
          if (dx * dx + dz * dz < 2.2 * 2.2) {
            startFly(b, dx, dz);
            // die Nachbarn fliegen mit
            for (const n of birds) if (n !== b && n.state !== "fly" && Math.hypot(n.x - b.x, n.z - b.z) < 3.5 && R() < 0.8) startFly(n, n.x - p.x, n.z - p.z);
            break;
          }
        }
      }
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        let flap = -0.18, fold = 1.48;
        if (b.state === "fly") {
          const F = b.fly;
          F.t += dt;
          const u = Math.min(1, F.t / F.dur);
          b.x = F.fx + (F.tx - F.fx) * u;
          b.z = F.fz + (F.tz - F.fz) * u;
          b.y = GROUND + F.h * 4 * u * (1 - u);
          b.phase += dt * (u < 0.35 || u > 0.82 ? 26 : 14);
          const glide = u > 0.45 && u < 0.72;
          flap = glide ? 0.12 : Math.sin(b.phase) * 0.95;
          fold = u > 0.85 ? 0.35 : 0.12; // beim Landen steil und leicht angewinkelt bremsen
          b.pitch = u < 0.3 ? -0.35 : u > 0.82 ? -0.5 : -0.05;
          if (u >= 1) {
            b.state = "idle";
            b.t = 0.6 + R() * 1.5;
            b.y = GROUND;
            b.pitch = 0;
            b.fly = null;
          }
        } else {
          b.t -= dt;
          if (b.state === "walk") {
            b.phase += dt * 10;
            const sp = 0.22 * dt, nx = b.x + Math.sin(b.yaw) * sp, nz = b.z + Math.cos(b.yaw) * sp;
            if (free(nx, nz)) {
              b.x = nx;
              b.z = nz;
            } else b.yaw += Math.PI * (0.6 + R() * 0.8);
            b.pitch = 0;
          } else if (b.state === "peck") {
            b.phase += dt * 11;
            b.pitch = Math.max(0, Math.sin(b.phase)) * 0.6;
          } else b.pitch *= 0.8;
          if (b.t <= 0) {
            const r = R();
            if (r < 0.42) {
              b.state = "peck";
              b.t = 0.6 + R() * 1.2;
            } else if (r < 0.62) {
              b.state = "idle";
              b.t = 0.8 + R() * 2;
            } else {
              b.state = "walk";
              b.t = 1 + R() * 2.5;
              b.yaw += (R() - 0.5) * 2;
            }
          }
        }
        place(i, b, flap, fold);
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    },
  };
}
