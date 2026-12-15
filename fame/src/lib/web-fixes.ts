// Nur im Browser: Die Video-Bibliothek ruft intern video.play() auf, ohne das Ergebnis abzufangen.
// Wird ein Video sofort wieder pausiert (schnelles Wischen), meldet der Browser dann
// „play() request was interrupted by a call to pause()“. Das ist harmlos und wird hier gezielt
// ignoriert – alle anderen Fehler bleiben sichtbar.
import { Platform } from "react-native";

if (Platform.OS === "web" && typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { name?: string; message?: string } | undefined;
    if (r?.name === "AbortError" && /play\(\)/.test(r.message ?? "")) e.preventDefault();
  });
}

// Im Browser den eckigen Standard-Fokusrahmen der Eingabefelder ausblenden –
// die App-Felder zeigen den Fokus selbst mit einem farbigen Rand.
if (Platform.OS === "web" && typeof document !== "undefined") {
  const css = document.createElement("style");
  css.textContent = "input:focus, textarea:focus { outline: none; }";
  document.head.appendChild(css);
}
