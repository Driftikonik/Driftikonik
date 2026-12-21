// =====================================================================
//  Ultra-Paket bauen: alle Dateien eines Ordners in eine *.prsultra-Datei
//  (Aufbau siehe src/world/ultra.js). Höchstens 1,9 GB je Paket, damit
//  es als einzelne Datei überall hochgeladen und heruntergeladen werden kann.
//
//  node tools/ultra/pack.mjs <id> "<Titel>" <quellordner> <ausgabe.prsultra> [version]
//  Spieleentwickler: Niyadim
// =====================================================================
import fs from "node:fs";
import path from "node:path";

const [id, title, src, out, version = ""] = process.argv.slice(2);
if (!id || !title || !src || !out) {
  console.log('Aufruf: node tools/ultra/pack.mjs <id> "<Titel>" <quellordner> <ausgabe.prsultra> [version]');
  process.exit(1);
}
if (!/^[a-z0-9-]{1,40}$/.test(id)) throw new Error("id: nur a-z, 0-9 und -");
const LIMIT = 1.9e9;

function walk(dir, rel = "") {
  const list = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".")) continue;
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) list.push(...walk(path.join(dir, e.name), r));
    else if (e.isFile()) list.push(r);
  }
  return list;
}
const names = walk(src);
const files = {};
let off = 0;
for (const n of names) {
  const size = fs.statSync(path.join(src, n)).size;
  files[n] = [off, size];
  off += size;
}
if (off > LIMIT) throw new Error(`Paket zu groß: ${(off / 1e9).toFixed(2)} GB (höchstens 1,9 GB)`);
const index = Buffer.from(JSON.stringify({ format: 1, id, title, version, made: new Date().toISOString().slice(0, 10), bytes: off, files }), "utf8");
const head = Buffer.alloc(12);
head.write("PRSULTR1", 0, "ascii");
head.writeUInt32LE(index.length, 8);
const fd = fs.openSync(out, "w");
fs.writeSync(fd, head);
fs.writeSync(fd, index);
const buf = Buffer.alloc(8 << 20);
for (const n of names) {
  const inp = fs.openSync(path.join(src, n), "r");
  let r;
  while ((r = fs.readSync(inp, buf, 0, buf.length, null)) > 0) fs.writeSync(fd, buf, 0, r);
  fs.closeSync(inp);
}
fs.closeSync(fd);
const total = fs.statSync(out).size;
if (total !== 12 + index.length + off) throw new Error("Größe stimmt nicht – Paket beschädigt");
console.log(`${out}: ${names.length} Dateien, ${(total / 1e6).toFixed(1)} MB`);
