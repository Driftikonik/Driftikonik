// Momentaufnahme für den Live-Status der Admin-Seite: nur Spieldaten
// (Spielname, Rang, Spielgeld, Ort im Spiel, Spielzeit, Tätigkeit, Position in der Spielwelt).
// Spieleentwickler: Niyatim
import { byId, zoneName } from "../world/layout.js";
import { worldStatus, worldClock } from "../game/status.js";
import { shiftStore } from "../game/shift.js";

export function liveSnapshot(g, extra = {}) {
  if (!g?.player) return null;
  const p = g.player;
  const ws = worldStatus.get();
  const room = ws.mode === "interior" && ws.room ? ws.room : null;
  const b = room ? byId[room] : null;
  const pos = room ? (b ? { x: b.x, z: b.z } : null) : worldClock.pos || null;
  const sh = shiftStore.get();
  const where = room ? ws.zone || b?.name || room : pos ? zoneName(pos.x, pos.z) : ws.zone || "Kesselbach";
  let aktion;
  if (sh) aktion = `${sh.title || "Aufgabe"}${sh.label ? ` · ${sh.label}` : ""}`;
  else if (extra.phone) aktion = "Schaut aufs Handy";
  else if (ws.mode === "drive") aktion = "Fährt Auto";
  else if (room) aktion = `Im Gebäude: ${where}`;
  else aktion = `Unterwegs: ${where}`;
  return {
    name: `${p.vorname} ${p.nachname}`.trim(),
    rank: p.rank | 0,
    money: p.money,
    // Gebäude als Kennung (für die Karte der Admin-Seite), draußen das Stadtviertel
    ort: room || where,
    room,
    label: where,
    x: pos?.x,
    z: pos?.z,
    tag: g.day,
    uhr: worldClock.hours,
    aktion,
  };
}
