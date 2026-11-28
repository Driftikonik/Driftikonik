// =====================================================================
//  Sound-System: synthetische Effekte (Web Audio) + optionale Assets
//  Eigene Dateien: assets/manifest.json  →  siehe README
// =====================================================================

let ctx = null;
let settings = { sound: true, volume: 0.6, music: true, haptics: true };
let assets = { sfx: {}, music: {}, images: {} };
let musicEl = null;
let musicTrack = null;

export function configureSound(s) {
  settings = { ...settings, ...s };
  if (musicEl) musicEl.volume = settings.volume * 0.5;
  if (!settings.music && musicEl) {
    musicEl.pause();
  } else if (settings.music && musicEl && musicEl.paused) {
    musicEl.play().catch(() => {});
  }
}

export async function loadAssets() {
  if (typeof location !== "undefined" && location.protocol === "file:") return assets;
  try {
    const r = await fetch("assets/manifest.json", { cache: "no-cache" });
    if (!r.ok) return assets;
    const j = await r.json();
    assets = { sfx: j.sfx || {}, music: j.music || {}, images: j.images || {}, portraits: j.portraits || {} };
  } catch (e) {
    /* Kein Manifest vorhanden: synthetische Sounds */
  }
  return assets;
}
export const assetImage = (key) => {
  const parts = key.split(".");
  let v = assets;
  for (const k of parts) v = v?.[k];
  return typeof v === "string" ? "assets/" + v : null;
};
export const hasMusic = () => Object.keys(assets.music || {}).length > 0;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try {
      ctx = new C();
    } catch (e) {
      return null;
    }
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}
export function unlockAudio() {
  ac();
}

function tone(freq, start, dur, type = "sine", vol = 0.25, slideTo = null) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol * settings.volume, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}
function noise(start, dur, vol = 0.15, freq = 1200) {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol * settings.volume;
  s.connect(f).connect(g).connect(c.destination);
  s.start(c.currentTime + start);
}

const SYNTH = {
  tap: () => tone(660, 0, 0.05, "triangle", 0.12),
  success: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.22, "triangle", 0.2)),
  fail: () => {
    tone(330, 0, 0.14, "sawtooth", 0.12);
    tone(220, 0.12, 0.22, "sawtooth", 0.12);
  },
  coin: () => {
    tone(988, 0, 0.07, "square", 0.1);
    tone(1319, 0.07, 0.18, "square", 0.1);
  },
  mail: () => {
    tone(880, 0, 0.12, "sine", 0.18);
    tone(1175, 0.1, 0.25, "sine", 0.14);
  },
  day: () => {
    noise(0, 0.35, 0.08, 600);
    tone(392, 0.05, 0.3, "sine", 0.1, 523);
  },
  levelup: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.35, "triangle", 0.22)),
  vote: () => {
    noise(0, 0.12, 0.25, 180);
    [392, 494, 587].forEach((f) => tone(f, 0.12, 0.6, "triangle", 0.12));
  },
  alarm: () => {
    for (let i = 0; i < 4; i++) tone(620, i * 0.42, 0.4, "sawtooth", 0.18, 980);
  },
  open: () => tone(520, 0, 0.08, "sine", 0.1, 780),
  // Menge jubelt: Rauschen (Klatschen) + steigende Rufe
  cheer: () => {
    for (let i = 0; i < 10; i++) noise(i * 0.09, 0.08, 0.22, 2200 + (i % 3) * 600);
    noise(0, 1.2, 0.1, 900);
    [440, 554, 659].forEach((f, i) => tone(f, 0.1 + i * 0.12, 0.5, "triangle", 0.06, f * 1.3));
  },
  // Buhrufe: tiefe, fallende Töne
  boo: () => {
    noise(0, 1.1, 0.12, 300);
    [196, 185, 175].forEach((f, i) => tone(f, i * 0.18, 0.7, "sawtooth", 0.07, f * 0.8));
  },
  // Hupe und Motor
  horn: () => {
    tone(415, 0, 0.32, "square", 0.08);
    tone(523, 0, 0.32, "square", 0.06);
  },
  engine: () => {
    tone(70, 0, 0.6, "sawtooth", 0.08, 140);
    noise(0, 0.5, 0.06, 200);
  },
  thunder: () => {
    noise(0, 1.8, 0.4, 90);
    noise(0.15, 1.2, 0.25, 160);
  },
};

export function sfx(name) {
  // Testprotokoll (nur wenn ein Test es anlegt)
  if (typeof window !== "undefined" && Array.isArray(window.__praesimSfx)) window.__praesimSfx.push(name);
  if (!settings.sound) return;
  const file = assets.sfx?.[name];
  if (file) {
    try {
      const a = new Audio("assets/" + file);
      a.volume = settings.volume;
      a.play().catch(() => SYNTH[name]?.());
      return;
    } catch (e) {
      /* fällt auf Synth zurück */
    }
  }
  SYNTH[name]?.();
}

export function vibrate(pattern) {
  if (!settings.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch (e) {
    /* nicht unterstützt (z. B. iOS) */
  }
}

export function playMusic(track) {
  if (track === musicTrack && musicEl) return;
  musicTrack = track;
  const file = assets.music?.[track];
  if (musicEl) {
    musicEl.pause();
    musicEl = null;
  }
  if (!file) return;
  musicEl = new Audio("assets/" + file);
  musicEl.loop = true;
  musicEl.volume = settings.volume * 0.5;
  if (settings.music) musicEl.play().catch(() => {});
}
