// =====================================================================
//  Sprachausgabe (window.speechSynthesis) mit deutschen Stimmen
//  Stimmlagen: mann, frau, kind, senior, seniorin, junge, maedchen
//  Wird beim ersten Tippen entsperrt (iOS/Android verlangen eine Geste).
//  Spieleentwickler: Niyatim
// =====================================================================
const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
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
  if (!enabled) synth?.cancel();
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
export const speaking = () => !!synth?.speaking;
export const stopSpeech = () => synth?.cancel();
export const speechAvailable = () => !!synth;
