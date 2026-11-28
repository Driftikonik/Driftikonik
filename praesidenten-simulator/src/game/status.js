// Kleiner Speicher für Live-Daten aus der 3D-Welt (Uhrzeit, Ort, Entfernung zum Ziel).
// Nur die Anzeigen, die ihn abonnieren, werden neu gezeichnet – nicht das ganze Spiel.
import { useSyncExternalStore } from "react";

let state = { zone: "", clock: "", mode: "city", wp: null, ready: false };
const subs = new Set();
export const worldStatus = {
  get: () => state,
  set(next) {
    const merged = { ...state, ...next };
    const same = Object.keys(merged).every((k) => (typeof merged[k] === "object" ? JSON.stringify(merged[k]) === JSON.stringify(state[k]) : merged[k] === state[k]));
    if (same) return;
    state = merged;
    subs.forEach((f) => f());
  },
  reset() {
    state = { zone: "", clock: "", mode: "city", wp: null, ready: false };
    subs.forEach((f) => f());
  },
  sub(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
};
// Laufende Uhrzeit der 3D-Welt (ändert sich ständig, daher ohne Benachrichtigung)
export const worldClock = { hours: 7 };
export function useWorldStatus() {
  return useSyncExternalStore(worldStatus.sub, worldStatus.get, worldStatus.get);
}
export const worldBus = typeof EventTarget !== 'undefined' ? new EventTarget() : { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
