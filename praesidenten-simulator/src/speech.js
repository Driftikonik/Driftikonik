// =====================================================================
//  Sprachausgabe (window.speechSynthesis) mit deutschen Stimmen
//  Stimmlagen: mann, frau, kind, senior, seniorin, junge, maedchen
//  Wird beim ersten Tippen entsperrt (iOS/Android verlangen eine Geste).
//  Spieleentwickler: Niyadim
// =====================================================================
import { TextToSpeech } from "@capacitor-community/text-to-speech";

const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
// In der Android-/iOS-App (Capacitor) gibt es in der WebView keine Browser-Sprachausgabe:
// dort spricht die Sprach-Engine des Geräts über das TTS-Plugin
const native = () => typeof window !== "undefined" && !!window.Capacitor?.isNativePlatform?.();
let nativeBusy = false;
let nativeChain = Promise.resolve();
let enabled = true;
let volume = 0.9;
let voices = [];
let unlocked = false;
// Protokoll für Tests (window.__praesimSay)
const logSay = (text, kind) => {
  if (typeof window === "undefined") return;
  (window.__praesimSay ||= []).push({ text, kind, t: Date.now() });
  if (window.__praesimSay.length > 60) window.__praesimSay.shift();
};

function loadVoices() {
  if (!synth) return;
  try {
    voices = synth.getVoices().filter((v) => /^de(-|_|$)/i.test(v.lang));
  } catch {
    voices = [];
  }
}
if (synth) {
  loadVoices();
  try {
    synth.addEventListener?.("voiceschanged", loadVoices);
  } catch {
    /* ältere Browser */
  }
}

// Stimmlage → Tonhöhe, Tempo und bevorzugtes Geschlecht der Systemstimme
const PROFILES = {
  mann: { pitch: 0.82, rate: 1.0, fem: false },
  frau: { pitch: 1.15, rate: 1.02, fem: true },
  junge: { pitch: 1.45, rate: 1.08, fem: false },
  maedchen: { pitch: 1.6, rate: 1.1, fem: true },
  kind: { pitch: 1.55, rate: 1.1, fem: true },
  senior: { pitch: 0.72, rate: 0.86, fem: false },
  seniorin: { pitch: 1.0, rate: 0.86, fem: true },
  sprecher: { pitch: 0.95, rate: 0.98, fem: false },
};
const FEMALE = /anna|petra|helena|katja|hedda|marlene|vicki|sabine|female|frau|google deutsch$/i;
const MALE = /markus|stefan|yannick|hans|conrad|male|mann|daniel|klaus/i;

function pickVoice(fem) {
  if (!voices.length) loadVoices();
  if (!voices.length) return null;
  const want = voices.find((v) => (fem ? FEMALE : MALE).test(v.name));
  return want || voices[fem ? 0 : Math.min(1, voices.length - 1)] || voices[0];
}

// Stimmlage aus Alter und Geschlecht einer Figur
export function voiceFor({ gender = "m", alter = 35 } = {}) {
  const f = gender === "w";
  if (alter < 13) return f ? "maedchen" : "junge";
  if (alter >= 68) return f ? "seniorin" : "senior";
  return f ? "frau" : "mann";
}

export function configureSpeech({ speech = true, volume: v } = {}) {
  enabled = speech !== false;
  if (typeof v === "number") volume = Math.max(0, Math.min(1, v * 1.4));
  if (!enabled) stopSpeech();
}

// Beim ersten Tippen aufrufen: leere Äußerung entsperrt die Sprachausgabe auf iOS
export function unlockSpeech() {
  if (!synth || unlocked) return;
  unlocked = true;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    u.lang = "de-DE";
    synth.speak(u);
  } catch {
    /* nicht unterstützt */
  }
}

// Text laut vorlesen; queue=false bricht vorherige Sätze ab
// Lange Texte in Sätze teilen (Chrome auf Android bricht lange Äußerungen nach ~15 s ab)
export function chunks(text, max = 180) {
  const parts = String(text).match(/[^.!?…:]+[.!?…:]*\s*/g) || [String(text)];
  const out = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur.trim());
      cur = "";
    }
    if (p.length > max) {
      // sehr lange Sätze an Kommas teilen
      for (const q of p.split(/(?<=,)\s*/)) {
        if ((cur + q).length > max && cur) {
          out.push(cur.trim());
          cur = "";
        }
        cur += q + " ";
      }
    } else cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  // notfalls an Wortgrenzen teilen
  const fin = [];
  for (const c of out) {
    if (c.length <= max * 1.3) {
      fin.push(c);
      continue;
    }
    let w = "";
    for (const word of c.split(" ")) {
      if ((w + word).length > max && w) {
        fin.push(w.trim());
        w = "";
      }
      w += word + " ";
    }
    if (w.trim()) fin.push(w.trim());
  }
  return fin;
}
let sayId = 0;
// Text laut vorlesen; queue=false bricht vorherige Sätze ab. onEnd: nach dem letzten Satz
export function say(text, kind = "sprecher", { queue = false, rate = 1, onEnd = null } = {}) {
  const clean = String(text || "").replace(/[„“"»«]/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return;
  logSay(clean, kind);
  if (enabled && native()) return sayNative(clean, kind, { queue, rate, onEnd });
  if (!enabled || !synth || typeof SpeechSynthesisUtterance === "undefined") {
    if (onEnd) setTimeout(onEnd, Math.min(9000, 400 + clean.length * 55));
    return;
  }
  try {
    if (!queue) synth.cancel();
    const P = PROFILES[kind] || PROFILES.sprecher;
    const v = pickVoice(P.fem);
    const list = chunks(clean);
    const id = ++sayId;
    list.forEach((c, i) => {
      const u = new SpeechSynthesisUtterance(c);
      u.lang = "de-DE";
      if (v) u.voice = v;
      u.pitch = P.pitch;
      u.rate = P.rate * rate;
      u.volume = volume;
      if (i === list.length - 1 && onEnd) {
        u.onend = () => id === sayId && onEnd();
        u.onerror = () => id === sayId && onEnd();
      }
      synth.speak(u);
    });
    // iOS/Chrome: hängt die Sprachausgabe nach einer Pause, hilft ein „resume“
    if (synth.paused) synth.resume();
  } catch {
    if (onEnd) setTimeout(onEnd, 1500);
  }
}
// Geräte-Sprachausgabe (App): Sätze nacheinander, jeder wartet auf das Ende des vorigen
function sayNative(clean, kind, { queue, rate, onEnd }) {
  const P = PROFILES[kind] || PROFILES.sprecher;
  const list = chunks(clean, 300);
  const id = ++sayId;
  const speakAll = async () => {
    nativeBusy = true;
    try {
      for (const c of list) {
        if (id !== sayId && !queue) return;
        // Android: 1,0 = normales Tempo; die Stimmlage über die Tonhöhe
        await TextToSpeech.speak({ text: c, lang: "de-DE", rate: Math.max(0.5, Math.min(1.6, P.rate * rate)), pitch: P.pitch, volume, category: "playback", queueStrategy: 1 });
      }
    } catch {
      /* keine Sprach-Engine oder kein Deutsch installiert: Text bleibt sichtbar */
    } finally {
      if (id === sayId) nativeBusy = false;
      if (onEnd && (id === sayId || queue)) onEnd();
    }
  };
  if (queue) nativeChain = nativeChain.then(speakAll);
  else {
    nativeChain = TextToSpeech.stop()
      .catch(() => {})
      .then(speakAll);
  }
}
export const speaking = () => nativeBusy || !!synth?.speaking;
export function stopSpeech() {
  sayId++;
  nativeBusy = false;
  if (native()) TextToSpeech.stop().catch(() => {});
  else synth?.cancel();
}
export const speechAvailable = () => native() || !!synth;
// Gibt es überhaupt eine deutsche Stimme? (App: Sprach-Engine des Geräts fragen)
// Ergebnis: true / false / null (unbekannt)
export async function germanVoiceStatus() {
  try {
    if (native()) {
      const r = await TextToSpeech.isLanguageSupported({ lang: "de-DE" });
      return !!r?.supported;
    }
    if (!synth) return false;
    loadVoices();
    if (voices.length) return true;
    // Chrome lädt die Stimmen verzögert
    await new Promise((res) => setTimeout(res, 800));
    loadVoices();
    return voices.length ? true : synth.getVoices().length ? false : null;
  } catch {
    return null;
  }
}
// App: Einstellungen der Sprach-Engine öffnen, um eine deutsche Stimme zu laden
export function openVoiceInstall() {
  if (native()) TextToSpeech.openInstall?.().catch(() => {});
}
