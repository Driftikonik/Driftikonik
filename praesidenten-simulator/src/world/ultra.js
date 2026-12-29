// =====================================================================
//  Ultra-Pakete: große Zusatzdateien für die Grafikstufe „Ultra“
//  (Originaltexturen der Menschen, HDR-Himmel, Oberflächen, Modelle).
//
//  Ein Paket ist EINE Datei (*.prsultra), die man herunterlädt und im Spiel
//  unter Einstellungen → „Ultra-Paket einlesen“ auswählt. Das Spiel kopiert
//  sie in seinen eigenen Speicher (Browser-Dateispeicher OPFS, sonst
//  IndexedDB) und liest danach nur die Teile, die es gerade braucht.
//
//  Aufbau der Datei:
//    Byte 0–7   "PRSULTR1"
//    Byte 8–11  Länge L des Inhaltsverzeichnisses (uint32, little endian)
//    Byte 12…   Inhaltsverzeichnis als JSON (UTF-8, L Bytes):
//               { format: 1, id, title, version, bytes, files: { "pfad": [start, länge] } }
//               start zählt ab dem ersten Byte nach dem Verzeichnis
//    danach     die Dateien direkt hintereinander
//  Gebaut wird es mit tools/ultra/pack.mjs.
//  Spieleentwickler: Niyadim
// =====================================================================

const MAGIC = "PRSULTR1";
const DIR = "praesim-ultra";
const DB = "praesim-ultra";
const MIME = { webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", json: "application/json", hdr: "application/octet-stream", glb: "model/gltf-binary", bin: "application/octet-stream" };
const mimeOf = (p) => MIME[p.slice(p.lastIndexOf(".") + 1).toLowerCase()] || "application/octet-stream";

// Erst auf true stellen, wenn es Ultra-Pakete wirklich zum Herunterladen gibt.
// Bis dahin zeigt das Spiel die Stufe „Ultra“ und das Einlesen nicht an
// (außer jemand hat schon ein Paket eingelesen oder „Ultra“ gewählt).
export const ULTRA_PUBLIC = false;

// Gemeinsamer Zustand: alle eingelesenen Pakete und ihre Dateien
export const ULTRA = { packs: [], files: new Map(), ready: null, where: "" };
const listeners = new Set();
export function onUltraChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const changed = () => listeners.forEach((fn) => { try { fn(ULTRA); } catch { /* egal */ } });

// ---------------------------------------------------------------------
// Inhaltsverzeichnis aus einer Paketdatei (File/Blob) lesen
// ---------------------------------------------------------------------
export async function readPackIndex(blob) {
  if (!blob || blob.size < 16) throw new Error("Das ist kein Ultra-Paket (Datei zu klein).");
  const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const magic = String.fromCharCode(...head.slice(0, 8));
  if (magic !== MAGIC) throw new Error("Das ist kein Ultra-Paket für den Präsidenten-Simulator.");
  const len = head[8] | (head[9] << 8) | (head[10] << 16) | (head[11] * 16777216);
  if (len <= 2 || len > 64 * 1024 * 1024 || 12 + len > blob.size) throw new Error("Das Ultra-Paket ist beschädigt (Verzeichnis).");
  let idx;
  try {
    idx = JSON.parse(new TextDecoder().decode(await blob.slice(12, 12 + len).arrayBuffer()));
  } catch {
    throw new Error("Das Ultra-Paket ist beschädigt (Verzeichnis unlesbar).");
  }
  if (idx?.format !== 1 || !idx.id || typeof idx.files !== "object") throw new Error("Dieses Ultra-Paket gehört zu einer anderen Spielversion.");
  if (!/^[a-z0-9-]{1,40}$/.test(idx.id)) throw new Error("Das Ultra-Paket hat einen ungültigen Namen.");
  const base = 12 + len;
  const total = blob.size - base;
  for (const [p, r] of Object.entries(idx.files)) {
    if (!Array.isArray(r) || r[0] < 0 || r[1] < 0 || r[0] + r[1] > total || p.includes("..")) throw new Error("Das Ultra-Paket ist unvollständig. Bitte die Datei neu herunterladen.");
  }
  return { ...idx, base, size: blob.size };
}

// ---------------------------------------------------------------------
// Speicher: OPFS (Dateien) wenn möglich, sonst IndexedDB (Blobs)
// ---------------------------------------------------------------------
async function opfsDir(create = false) {
  if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create });
  } catch {
    return null;
  }
}
function idb() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === "undefined") return rej(new Error("Kein Speicher verfügbar"));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("packs");
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function idbDo(mode, fn) {
  return idb().then((db) => new Promise((res, rej) => {
    const tx = db.transaction("packs", mode);
    const out = fn(tx.objectStore("packs"));
    tx.oncomplete = () => { db.close(); res(out?.result); };
    tx.onerror = tx.onabort = () => { db.close(); rej(tx.error || new Error("Speicherfehler")); };
  }));
}

// Alle gespeicherten Pakete als Blobs holen
async function storedBlobs() {
  const out = [];
  const dir = await opfsDir(false);
  if (dir) {
    for await (const [name, h] of dir.entries()) {
      if (h.kind !== "file" || !name.endsWith(".prsultra")) continue;
      try {
        out.push({ blob: await h.getFile(), where: "opfs", key: name });
      } catch { /* unlesbar: überspringen */ }
    }
  }
  try {
    const keys = await idbDo("readonly", (s) => s.getAllKeys());
    for (const k of keys || []) {
      const blob = await idbDo("readonly", (s) => s.get(k));
      if (blob) out.push({ blob, where: "idb", key: k });
    }
  } catch { /* keine IndexedDB */ }
  return out;
}

// Pakete öffnen (beim Start einmal; nach Einlesen/Entfernen erneut)
export function ultraInit(force = false) {
  if (ULTRA.ready && !force) return ULTRA.ready;
  ULTRA.ready = (async () => {
    const packs = [], files = new Map();
    for (const s of await storedBlobs().catch(() => [])) {
      try {
        const idx = await readPackIndex(s.blob);
        if (packs.some((p) => p.id === idx.id)) continue;
        packs.push({ id: idx.id, title: idx.title || idx.id, version: idx.version || "", bytes: s.blob.size, count: Object.keys(idx.files).length, where: s.where, key: s.key });
        for (const [p, [o, n]] of Object.entries(idx.files)) files.set(p, { blob: s.blob, off: idx.base + o, size: n, pack: idx.id });
      } catch (e) {
        console.warn("Ultra-Paket übersprungen:", e?.message || e);
      }
    }
    ULTRA.packs = packs;
    ULTRA.files = files;
    changed();
    return ULTRA;
  })();
  return ULTRA.ready;
}

export const ultraHas = (p) => ULTRA.files.has(p);
export const ultraList = (prefix) => [...ULTRA.files.keys()].filter((p) => p.startsWith(prefix));
export function ultraBlob(p) {
  const f = ULTRA.files.get(p);
  return f ? f.blob.slice(f.off, f.off + f.size, mimeOf(p)) : null;
}
export async function ultraJSON(p) {
  const b = ultraBlob(p);
  return b ? JSON.parse(await b.text()) : null;
}
export async function ultraBuffer(p) {
  const b = ultraBlob(p);
  return b ? b.arrayBuffer() : null;
}
// Bild dekodieren, auf Wunsch verkleinert (Handys: höchstens 1024 Pixel).
// flip: für normale three-Texturen (flipY); glTF-Bilder werden nicht gespiegelt.
export async function ultraBitmap(p, max = 0, flip = false) {
  const b = ultraBlob(p);
  if (!b || typeof createImageBitmap !== "function") return null;
  const opts = { premultiplyAlpha: "none", colorSpaceConversion: "none", ...(flip ? { imageOrientation: "flipY" } : {}) };
  const full = await createImageBitmap(b, opts);
  if (!max || Math.max(full.width, full.height) <= max) return full;
  const k = max / Math.max(full.width, full.height);
  try {
    return await createImageBitmap(full, { premultiplyAlpha: "none", resizeWidth: Math.round(full.width * k), resizeHeight: Math.round(full.height * k), resizeQuality: "high" });
  } finally {
    full.close?.();
  }
}
// Objekt-URL (für Lader, die eine Adresse brauchen); bleibt bis zum Neuladen gültig
const URLS = new Map();
export function ultraURL(p) {
  if (URLS.has(p)) return URLS.get(p);
  const b = ultraBlob(p);
  if (!b) return null;
  const u = URL.createObjectURL(b);
  URLS.set(p, u);
  return u;
}

export function ultraSummary() {
  const bytes = ULTRA.packs.reduce((s, p) => s + p.bytes, 0);
  return { count: ULTRA.packs.length, bytes, files: ULTRA.files.size, packs: ULTRA.packs.slice() };
}
export const fmtBytes = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2).replace(".", ",") + " GB" : Math.max(1, Math.round(n / 1e6)) + " MB");

// ---------------------------------------------------------------------
// Einlesen und Entfernen
// ---------------------------------------------------------------------
// Prüft das Paket, kopiert es in den Spielspeicher und meldet Fortschritt (0…1).
export async function importUltraPack(file, onProgress = () => {}) {
  const idx = await readPackIndex(file);
  // Platz prüfen (alte Version desselben Pakets wird ersetzt)
  const old = (await ultraInit()).packs.find((p) => p.id === idx.id);
  try {
    const est = await navigator.storage?.estimate?.();
    if (est?.quota) {
      const free = est.quota - (est.usage || 0) + (old?.bytes || 0);
      if (free < file.size * 1.02) throw new Error(`Nicht genug freier Speicher: nötig ${fmtBytes(file.size)}, frei ${fmtBytes(Math.max(0, free))}.`);
    }
  } catch (e) {
    if (/Speicher/.test(e?.message)) throw e;
  }
  try { await navigator.storage?.persist?.(); } catch { /* egal */ }
  if (old) await removeUltraPack(old.id, false);
  const name = idx.id + ".prsultra";
  const dir = await opfsDir(true);
  let ok = false;
  if (dir) {
    let fh = null;
    try {
      fh = await dir.getFileHandle(name, { create: true });
      if (typeof fh.createWritable === "function") {
        const w = await fh.createWritable();
        // in 8-MB-Stücken schreiben: wenige große Schreibvorgänge und nur ~50 Fortschritts-Meldungen
        // (vorher je 64-KB-Stück eine Meldung – das Einlesen dauerte dadurch viele Minuten)
        const STEP = 8 << 20;
        try {
          for (let off = 0; off < file.size; off += STEP) {
            await w.write(file.slice(off, Math.min(file.size, off + STEP)));
            onProgress(Math.min(1, (off + STEP) / file.size));
          }
          await w.close();
          ok = true;
        } catch (e) {
          await w.abort?.().catch(() => {});
          throw e;
        }
      }
    } catch (e) {
      if (fh) await dir.removeEntry(name).catch(() => {});
      if (/QuotaExceeded|quota/i.test(e?.name + e?.message)) throw new Error("Nicht genug freier Speicher auf dem Gerät.");
      ok = false;
    }
  }
  if (!ok) {
    // Rückfall: ganze Datei als Blob in IndexedDB (ohne Fortschrittsanzeige)
    onProgress(-1);
    try {
      await idbDo("readwrite", (s) => s.put(file, name));
    } catch (e) {
      if (/QuotaExceeded|quota/i.test(e?.name + e?.message)) throw new Error("Nicht genug freier Speicher auf dem Gerät.");
      throw new Error("Das Ultra-Paket konnte nicht gespeichert werden: " + (e?.message || e));
    }
  }
  onProgress(1);
  await ultraInit(true);
  const got = ULTRA.packs.find((p) => p.id === idx.id);
  if (!got) throw new Error("Das Ultra-Paket wurde gespeichert, lässt sich aber nicht öffnen.");
  return got;
}

export async function removeUltraPack(id, reload = true) {
  const p = ULTRA.packs.find((x) => x.id === id);
  const name = (p?.key && String(p.key)) || id + ".prsultra";
  const dir = await opfsDir(false);
  if (dir) await dir.removeEntry(name).catch(() => {});
  await idbDo("readwrite", (s) => s.delete(name)).catch(() => {});
  for (const [k, u] of URLS) if (ULTRA.files.get(k)?.pack === id) { URL.revokeObjectURL(u); URLS.delete(k); }
  if (reload) await ultraInit(true);
}
