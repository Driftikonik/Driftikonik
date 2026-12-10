// =====================================================================
//  Einkaufswagen im Laden: Waren aus den Regalen sammeln, an der Kasse
//  bezahlen. Der Wagen gehört zum Laden – wer ihn verlässt, stellt ihn ab.
//  Die 3D-Welt zeigt ihn als Einkaufswagen vor der Figur.
//  Spieleentwickler: Niyadim
// =====================================================================
import { useSyncExternalStore } from "react";

let state = { shop: null, items: {} };
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export const shopCart = {
  get: () => state,
  sub(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
  // Menge eines Artikels ändern (0–20); ein anderer Laden beginnt mit leerem Wagen
  add(shop, id, d) {
    const items = state.shop === shop ? { ...state.items } : {};
    items[id] = Math.max(0, Math.min(20, (items[id] || 0) + d));
    if (!items[id]) delete items[id];
    state = { shop, items };
    emit();
  },
  set(shop, items) {
    state = { shop, items: Object.fromEntries(Object.entries(items || {}).filter(([, n]) => n > 0)) };
    emit();
  },
  clear() {
    if (!state.shop && !Object.keys(state.items).length) return;
    state = { shop: null, items: {} };
    emit();
  },
  count: () => Object.values(state.items).reduce((s, n) => s + n, 0),
};
export const useCart = () => useSyncExternalStore(shopCart.sub, shopCart.get, shopCart.get);
