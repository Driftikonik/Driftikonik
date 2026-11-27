// =====================================================================
//  App installieren: Android (Chrome/Samsung Internet) über den
//  Installationsdialog, iPhone über „Zum Home-Bildschirm“.
//  In der echten App (Capacitor) und als installierte Web-App ausgeblendet.
// =====================================================================
let deferred = null;
const subs = new Set();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    subs.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    subs.forEach((f) => f());
  });
}
export const isNativeApp = () => !!window.Capacitor?.isNativePlatform?.();
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const canPrompt = () => !!deferred;
export function onInstallChange(f) {
  subs.add(f);
  return () => subs.delete(f);
}
export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const r = await deferred.userChoice.catch(() => null);
  deferred = null;
  subs.forEach((f) => f());
  return r?.outcome === "accepted";
}
export const showInstall = () => !isNativeApp() && !isStandalone();
