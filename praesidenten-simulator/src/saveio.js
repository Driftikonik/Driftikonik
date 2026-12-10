// =====================================================================
//  Spielstand sichern und laden (Datei oder Code)
//  Damit ein Spielstand nicht verloren geht, wenn Browserdaten gelöscht
//  werden oder man das Gerät wechselt.
//  Datei: lesbares JSON mit Kopf (Format, Version, Datum, Name).
//  Code:  „PS1.“ + gzip + Base64 (kurz, zum Kopieren in Notizen/Chat),
//         ohne Komprimierung im Browser „PS0.“ + Base64.
//  Beim Laden wird alles geprüft, bevor der aktuelle Stand ersetzt wird.
//  Spieleentwickler: Niyadim
// =====================================================================
export const SAVE_FORMAT = "praesidenten-simulator-spielstand";
const MAX_TEXT = 8 * 1024 * 1024; // 8 MB – ein echter Spielstand ist viel kleiner

// Kopf + Spielstand als Objekt
export function packSave(g, version) {
  const p = g?.player || {};
  return { format: SAVE_FORMAT, formatVersion: 1, gameVersion: version, savedAt: new Date().toISOString(), name: `${p.vorname || ""} ${p.nachname || ""}`.trim(), day: g?.day, game: g };
}

export const saveJSON = (g, version) => JSON.stringify(packSave(g, version));

// Dateiname ohne Sonderzeichen, z. B. praesidenten-simulator_lena-wagner_2026-12-10.json
export function saveFileName(g) {
  const p = g?.player || {};
  const slug = `${p.vorname || "spiel"}-${p.nachname || ""}`
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const d = new Date();
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return `praesidenten-simulator_${slug || "spielstand"}_${ymd}.json`;
}

// Base64 für beliebige Bytes (in Stücken, damit lange Spielstände den Stack nicht sprengen)
function bytesToB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
async function streamBytes(bytes, Stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(new Stream("gzip")));
  return new Uint8Array(await res.arrayBuffer());
}
const canZip = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function" && typeof Response === "function";

// Kopierbarer Code (kurz dank gzip, falls der Browser das kann)
export async function saveCode(g, version) {
  const bytes = new TextEncoder().encode(saveJSON(g, version));
  if (canZip()) {
    try {
      return "PS1." + bytesToB64(await streamBytes(bytes, CompressionStream));
    } catch (e) {
      /* weiter ohne Komprimierung */
    }
  }
  return "PS0." + bytesToB64(bytes);
}

// Spielstand gültig? Prüft die Teile, ohne die das Spiel nicht starten kann.
export function checkGame(g) {
  if (!g || typeof g !== "object" || Array.isArray(g)) return "Kein Spielstand gefunden.";
  if (g.v !== 3) return "Dieser Spielstand stammt aus einer zu alten oder unbekannten Version.";
  const p = g.player;
  if (!p || typeof p !== "object") return "Im Spielstand fehlt die Spielfigur.";
  if (typeof p.vorname !== "string" || !p.vorname.trim()) return "Im Spielstand fehlt der Name der Figur.";
  if (!Number.isFinite(g.day)) return "Im Spielstand fehlt das Datum.";
  if (!Number.isFinite(p.money) || !Number.isFinite(p.rank) || p.rank < 0 || p.rank > 9) return "Der Spielstand ist beschädigt (Geld oder Rang ungültig).";
  if (!p.bg || typeof p.bg !== "object") return "Der Spielstand ist beschädigt (Jobcenter-Daten fehlen).";
  return true;
}

// Text aus Datei oder Eingabefeld lesen: Kopf-JSON, roher Spielstand oder Code
export async function parseSave(text) {
  const t = String(text || "").trim();
  if (!t) return { error: "Das Feld ist leer. Füge den Code ein oder wähle eine Datei." };
  if (t.length > MAX_TEXT) return { error: "Die Datei ist zu groß für einen Spielstand." };
  let raw = t;
  try {
    if (/^PS1\./.test(t)) {
      if (!canZip()) return { error: "Dieser Browser kann den Code nicht entpacken. Nimm bitte die Spielstand-Datei oder einen aktuellen Browser." };
      const bytes = await streamBytes(b64ToBytes(t.slice(4).replace(/\s+/g, "")), DecompressionStream);
      raw = new TextDecoder().decode(bytes);
    } else if (/^PS0\./.test(t)) {
      raw = new TextDecoder().decode(b64ToBytes(t.slice(4).replace(/\s+/g, "")));
    }
  } catch (e) {
    return { error: "Der Code ist unvollständig oder falsch kopiert. Bitte den ganzen Code einfügen (beginnt mit „PS1.“)." };
  }
  let obj;
  try {
    obj = JSON.parse(raw);
  } catch (e) {
    return { error: "Das ist keine Spielstand-Datei und kein Spielstand-Code." };
  }
  const head = obj && obj.format === SAVE_FORMAT ? obj : null;
  const game = head ? head.game : obj;
  const ok = checkGame(game);
  if (ok !== true) return { error: ok };
  return { game, meta: { name: head?.name || `${game.player.vorname} ${game.player.nachname || ""}`.trim(), version: head?.gameVersion || "unbekannt", savedAt: head?.savedAt || null, day: game.day, rank: game.player.rank, money: game.player.money } };
}
