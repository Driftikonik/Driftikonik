// =====================================================================
//  Himmel-Paket in zwei Hälften teilen (je unter 500 MB, damit jede Datei
//  einzeln verschickt werden kann). Jede Hälfte bekommt Tag-, Abend- und
//  Nachthimmel. Hälfte 1 behält sky/skies.json (ältere Spielversionen lesen
//  nur diese), Hälfte 2 bringt sky/skies-2.json; das Spiel legt seit 2.7 alle
//  sky/skies*.json zusammen (sky.js).
//
//  node tools/ultra/split_sky.mjs <paket.prsultra> <ordner1> <ordner2>
//  danach: node tools/ultra/pack.mjs himmel "…(Teil 1 von 2)" <ordner1> … und
//          node tools/ultra/pack.mjs himmel-teil2 "…(Teil 2 von 2)" <ordner2> …
//  Spieleentwickler: Niyadim
// =====================================================================
import fs from "node:fs";
import path from "node:path";

const [src, out1, out2] = process.argv.slice(2);
if (!src || !out1 || !out2) {
  console.log("Aufruf: node tools/ultra/split_sky.mjs <paket.prsultra> <ordner1> <ordner2>");
  process.exit(1);
}
const fd = fs.openSync(src, "r");
const head = Buffer.alloc(12);
fs.readSync(fd, head, 0, 12, 0);
if (head.toString("ascii", 0, 8) !== "PRSULTR1") throw new Error("kein Ultra-Paket");
const len = head.readUInt32LE(8);
const ib = Buffer.alloc(len);
fs.readSync(fd, ib, 0, len, 12);
const idx = JSON.parse(ib.toString("utf8"));
const base = 12 + len;
const read = (p) => {
  const [o, n] = idx.files[p];
  const b = Buffer.alloc(n);
  fs.readSync(fd, b, 0, n, base + o);
  return b;
};
const list = JSON.parse(read("sky/skies.json").toString("utf8"));
const size = (e) => idx.files[e.file][1];
// je Art abwechselnd verteilen, die größere Datei jeweils in die leichtere Hälfte
const halves = [{ skies: [], bytes: 0 }, { skies: [], bytes: 0 }];
const kinds = [...new Set(list.skies.map((e) => e.kind))];
for (const k of kinds) {
  const ks = list.skies.filter((e) => e.kind === k).sort((a, b) => size(b) - size(a));
  for (const e of ks) {
    const h = halves[0].bytes <= halves[1].bytes ? halves[0] : halves[1];
    h.skies.push(e);
    h.bytes += size(e);
  }
}
const rest = Object.keys(idx.files).filter((p) => p !== "sky/skies.json" && !list.skies.some((e) => e.file === p));
// Teil 2 legt seine Bilder in sky/t2/ ab: So überschreibt er nie eine Datei des 2K-Pakets
// (gleiche Namen), falls jemand das 2K-Paket und Teil 2 zugleich eingelesen hat.
[out1, out2].forEach((dir, i) => {
  const h = halves[i];
  fs.mkdirSync(path.join(dir, i ? "sky/t2" : "sky"), { recursive: true });
  const skies = h.skies.map((e) => ({ ...e, file: i ? e.file.replace(/^sky\//, "sky/t2/") : e.file }));
  h.skies.forEach((e, k) => fs.writeFileSync(path.join(dir, skies[k].file), read(e.file)));
  const meta = { ...list, skies: skies.sort((a, b) => a.id.localeCompare(b.id)), teil: `${i + 1}/2` };
  fs.writeFileSync(path.join(dir, i === 0 ? "sky/skies.json" : "sky/skies-2.json"), JSON.stringify(meta));
  for (const p of rest) {
    fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
    fs.writeFileSync(path.join(dir, p), read(p));
  }
  const byKind = kinds.map((k) => `${k} ${h.skies.filter((e) => e.kind === k).length}`).join(", ");
  console.log(`Teil ${i + 1}: ${h.skies.length} Himmel (${byKind}), ${(h.bytes / 1e6).toFixed(1)} MB`);
});
console.log("weitere Dateien in beiden Teilen:", rest.join(", ") || "keine");
