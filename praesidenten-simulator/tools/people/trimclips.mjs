// Lange Bewegungen kürzen (max. MAX s) und die Schleife weich schließen:
// die letzten BL s laufen sanft in die Anfangshaltung zurück.
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";
import path from "node:path";
const [IN, OUT] = process.argv.slice(2);
const LIMIT = {
  cheer: 9, angry: 9, talk: 10, sit: 12, trolley: 8, work: 11, clap: 8, idle2: 12, idle: 11.7,
  // Version 2.0: Abwechslungen
  idle_look: 12, idle_wait: 12, idle_breathe: 12, idle_scratch: 12, idle_hair: 12, phone: 12,
  talk2: 10, talk3: 10, listen: 10, listen2: 10, cheer2: 9, cheer3: 9, clap2: 8, sit2: 12, sit3: 12,
  dance: 16, dance2: 16, laugh: 8, shrug: 6,
};
const BL = 0.7;
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const man = JSON.parse(fs.readFileSync(path.join(IN, "people.json"), "utf8"));
for (const key of Object.keys(man.clips)) {
  const kind = key.slice(2);
  const MAX = LIMIT[kind];
  const src = path.join(IN, "anim_" + key + ".glb");
  const dst = path.join(OUT, "anim_" + key + ".glb");
  if (!MAX || man.clips[key].dur <= MAX + 0.05) {
    fs.copyFileSync(src, dst);
    continue;
  }
  const doc = await io.read(src);
  const anim = doc.getRoot().listAnimations()[0];
  // Zeitachsen werden oft von mehreren Spuren geteilt: Original einmal merken, zum Schluss einmal setzen
  const orig = new Map();
  for (const s of anim.listSamplers()) if (!orig.has(s.getInput())) orig.set(s.getInput(), Array.from(s.getInput().getArray()));
  for (const s of anim.listSamplers()) {
    const inp = s.getInput(), out = s.getOutput();
    const T = orig.get(inp);
    const n = out.getElementSize();
    const V = out.getArray();
    let k = T.findIndex((t) => t > MAX);
    if (k < 0) k = T.length;
    const times = T.slice(0, k);
    const vals = [];
    for (let i = 0; i < k; i++) vals.push(Array.from(V.slice(i * n, i * n + n)));
    const v0 = vals[0];
    for (let i = 0; i < k; i++) {
      const w0 = (times[i] - (MAX - BL)) / BL;
      if (w0 <= 0) continue;
      const w = w0 * w0 * (3 - 2 * w0);
      let v = vals[i];
      if (n === 4) {
        // kürzester Weg bei Drehungen
        const d = v[0] * v0[0] + v[1] * v0[1] + v[2] * v0[2] + v[3] * v0[3];
        const s0 = d < 0 ? -1 : 1;
        v = v.map((x, j) => x * (1 - w) + s0 * v0[j] * w);
        const l = Math.hypot(...v);
        v = v.map((x) => x / l);
      } else v = v.map((x, j) => x * (1 - w) + v0[j] * w);
      vals[i] = v;
    }
    if (times[times.length - 1] < MAX - 1e-4) {
      times.push(MAX);
      vals.push(v0.slice());
    } else vals[vals.length - 1] = v0.slice();
    out.setArray(new Float32Array(vals.flat()));
    s.userData = times;
  }
  for (const s of anim.listSamplers()) s.getInput().setArray(new Float32Array(s.userData));
  for (const s of anim.listSamplers()) if (s.getInput().getCount() !== s.getOutput().getCount()) throw new Error("Zeit/Werte passen nicht: " + key);
  await io.write(dst, doc);
  const kb = Math.round(fs.statSync(dst).size / 1024);
  console.log(key, man.clips[key].dur, "->", MAX, "s,", man.clips[key].kb, "->", kb, "KB");
  man.clips[key].dur = MAX;
  man.clips[key].kb = kb;
}
for (const f of fs.readdirSync(IN)) if (!f.startsWith("anim_") && f.endsWith(".glb")) fs.copyFileSync(path.join(IN, f), path.join(OUT, f));
fs.writeFileSync(path.join(OUT, "people.json"), JSON.stringify(man, null, 1));
