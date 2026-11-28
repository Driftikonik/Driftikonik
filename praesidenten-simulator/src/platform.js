// =====================================================================
//  Plattform: Querformat-Sperre (Web/PWA), Erkennung Hochkant am Handy
//  Android/iOS sperren das Querformat bereits nativ (Manifest/Info.plist).
//  Spieleentwickler: Niyatim
// =====================================================================
export const isNative = () => typeof window !== "undefined" && !!window.Capacitor?.isNativePlatform?.();
export const isCoarse = () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

// Querformat erzwingen (Chrome/Android: im Vollbild oder als installierte PWA möglich)
export async function lockLandscape() {
  if (typeof screen === "undefined" || !screen.orientation?.lock) return false;
  try {
    await screen.orientation.lock("landscape");
    return true;
  } catch {
    // Browser verlangen oft Vollbild – nur auf Touch-Geräten versuchen
    if (isCoarse() && document.fullscreenEnabled && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        await screen.orientation.lock("landscape");
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

// Hochkant auf einem Touch-Gerät → Hinweis zum Drehen
export const isPortraitTouch = () => typeof window !== "undefined" && isCoarse() && window.innerHeight > window.innerWidth * 1.05;
