// =====================================================================
//  Sound-System (Web Audio): kräftige, synthetisch erzeugte Spielsounds,
//  Motorgeräusch, Schritte und dezente, prozedurale Hintergrundmusik.
//  Eigene Dateien (optional): assets/manifest.json → siehe README.
//
//  iOS/Android: Der Ton wird beim ersten Tippen entsperrt (unlockAudio).
//  Auf dem iPhone sorgt die „playback“-Audiositzung bzw. ein stummes
//  <audio>-Element dafür, dass der Ton auch bei aktivem Lautlos-Schalter
//  aus dem Lautsprecher kommt.
//  Spieleentwickler: Niyadim
// =====================================================================

let ctx = null;
let master = null, sfxBus = null, musicBus = null, comp = null;
let settings = { sound: true, volume: 0.6, music: true, haptics: true };
let assets = { sfx: {}, music: {}, images: {} };
let musicEl = null;
let musicTrack = null;
let unlocked = false;
let silentEl = null;

const isIOS = () => typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export function configureSound(s) {
  settings = { ...settings, ...s };
  if (musicEl) musicEl.volume = settings.volume * 0.45;
  if (master) master.gain.value = settings.sound ? 0.9 : 0;
  if (sfxBus) sfxBus.gain.value = settings.volume;
  if (musicBus) musicBus.gain.value = settings.music ? settings.volume * 0.42 : 0;
  if (!settings.music) {
    musicEl?.pause();
    stopSynthMusic();
  } else if (musicTrack) {
    if (musicEl && musicEl.paused) musicEl.play().catch(() => {});
    else if (!musicEl) startSynthMusic(musicTrack);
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
    const C = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!C) return null;
    try {
      ctx = new C({ latencyHint: "interactive" });
    } catch (e) {
      try {
        ctx = new C();
      } catch {
        return null;
      }
    }
    // Kette: Effekte/Musik → Master → Kompressor (laut, aber ohne Übersteuern) → Lautsprecher
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master = ctx.createGain();
    master.gain.value = settings.sound ? 0.9 : 0;
    sfxBus = ctx.createGain();
    sfxBus.gain.value = settings.volume;
    musicBus = ctx.createGain();
    musicBus.gain.value = settings.music ? settings.volume * 0.42 : 0;
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended" || ctx.state === "interrupted") ctx.resume().catch(() => {});
  return ctx;
}

// Stummes WAV (0,1 s) für das iOS-Medienkanal-Umschalten
const SILENT_WAV = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";

// Muss direkt in einer Nutzergeste (Tippen) aufgerufen werden
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  try {
    // iOS 17+: Wiedergabe-Sitzung → Ton trotz Lautlos-Schalter
    if (navigator.audioSession) navigator.audioSession.type = "playback";
  } catch {
    /* ältere Systeme */
  }
  try {
    const b = c.createBuffer(1, 1, 22050);
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(0);
  } catch {
    /* egal */
  }
  if (!unlocked && isIOS() && !navigator.audioSession) {
    try {
      silentEl = new Audio(SILENT_WAV);
      silentEl.loop = true;
      silentEl.volume = 0.01;
      silentEl.setAttribute("playsinline", "");
      silentEl.play().catch(() => {});
    } catch {
      /* egal */
    }
  }
  unlocked = true;
  if (settings.music && musicTrack && !musicEl && !synthMusic) startSynthMusic(musicTrack);
}
export const audioUnlocked = () => unlocked && ctx?.state === "running";

// ---------------- Bausteine ----------------
function tone(freq, start, dur, type = "sine", vol = 0.25, slideTo = null, { attack = 0.008, bus = null, detune = 0 } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.detune.value = detune;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(bus || sfxBus);
  o.start(t0);
  o.stop(t0 + dur + 0.03);
}
let noiseBuf = null;
function noiseBuffer(c) {
  if (noiseBuf) return noiseBuf;
  const len = Math.floor(c.sampleRate * 1.5);
  noiseBuf = c.createBuffer(1, len, c.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function noise(start, dur, vol = 0.15, freq = 1200, { type = "bandpass", q = 1, bus = null, decay = true } = {}) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(bus || sfxBus);
  s.start(t0, Math.random() * 0.5, dur + 0.05);
}

// ---------------- Effekte ----------------
let stepFlip = false;
const SYNTH = {
  // knackiger Button-Klick
  click: () => {
    noise(0, 0.025, 0.35, 3800, { q: 2.5 });
    tone(1850, 0, 0.035, "square", 0.08);
  },
  tap: () => {
    tone(740, 0, 0.06, "triangle", 0.3);
    noise(0, 0.02, 0.2, 4200, { q: 3 });
  },
  success: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.28, "triangle", 0.32)),
  fail: () => {
    tone(330, 0, 0.16, "sawtooth", 0.18);
    tone(220, 0.13, 0.28, "sawtooth", 0.18);
  },
  // Münzen / Geld: helles „Ka-Ching“
  coin: () => {
    tone(1319, 0, 0.09, "square", 0.16);
    tone(1976, 0.07, 0.32, "square", 0.14);
    tone(2637, 0.07, 0.25, "sine", 0.1);
    noise(0.06, 0.18, 0.12, 6000, { q: 4 });
  },
  // Kasse beim Gehalt: Klingel + Münzregen
  cash: () => {
    tone(1568, 0, 0.5, "sine", 0.22);
    tone(2093, 0, 0.5, "sine", 0.14);
    for (let i = 0; i < 6; i++) tone(2400 + Math.random() * 1400, 0.08 + i * 0.05, 0.12, "square", 0.07);
    noise(0.05, 0.35, 0.1, 5200, { q: 2 });
  },
  // Handy-Pling (neue Nachricht, Handy öffnen)
  mail: () => {
    tone(1318, 0, 0.16, "sine", 0.3);
    tone(1760, 0.11, 0.32, "sine", 0.26);
    tone(2637, 0.11, 0.25, "sine", 0.06);
  },
  ping: () => {
    tone(1568, 0, 0.12, "sine", 0.24);
    tone(2093, 0.08, 0.22, "sine", 0.2);
  },
  day: () => {
    noise(0, 0.45, 0.12, 600);
    tone(392, 0.05, 0.4, "sine", 0.18, 523);
  },
  levelup: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.42, "triangle", 0.3)),
  vote: () => {
    noise(0, 0.12, 0.35, 180);
    [392, 494, 587].forEach((f) => tone(f, 0.12, 0.6, "triangle", 0.18));
  },
  alarm: () => {
    for (let i = 0; i < 4; i++) tone(620, i * 0.42, 0.4, "sawtooth", 0.24, 980);
  },
  open: () => tone(520, 0, 0.09, "sine", 0.2, 780),
  door: () => {
    noise(0, 0.18, 0.3, 380, { q: 1.5 });
    tone(140, 0.02, 0.16, "sine", 0.3, 90);
  },
  camera: () => {
    noise(0, 0.05, 0.5, 2500, { q: 1 });
    noise(0.07, 0.06, 0.4, 1800, { q: 1 });
  },
  // Schritt: dumpfer Absatz + kurzes Schaben (abwechselnd links/rechts etwas anders)
  step: () => {
    stepFlip = !stepFlip;
    const p = stepFlip ? 1 : 0.88;
    noise(0, 0.07, 0.42, 140 * p + Math.random() * 30, { type: "lowpass", q: 0.7 });
    noise(0.005, 0.045, 0.1, 2300 * p, { q: 1.2 });
  },
  stepWood: () => {
    stepFlip = !stepFlip;
    tone(stepFlip ? 120 : 105, 0, 0.07, "sine", 0.32, 70);
    noise(0, 0.05, 0.14, 900, { q: 2 });
  },
  cheer: () => {
    for (let i = 0; i < 10; i++) noise(i * 0.09, 0.08, 0.3, 2200 + (i % 3) * 600);
    noise(0, 1.2, 0.14, 900);
    [440, 554, 659].forEach((f, i) => tone(f, 0.1 + i * 0.12, 0.5, "triangle", 0.09, f * 1.3));
  },
  boo: () => {
    noise(0, 1.1, 0.16, 300);
    [196, 185, 175].forEach((f, i) => tone(f, i * 0.18, 0.7, "sawtooth", 0.1, f * 0.8));
  },
  // Hupe: zwei Töne, etwas gefiltert (klingt nach Auto, nicht nach Piepser)
  horn: () => {
    const c = ac();
    if (!c) return;
    const t0 = c.currentTime;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.32, t0 + 0.02);
    g.gain.setValueAtTime(0.32, t0 + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    lp.connect(g).connect(sfxBus);
    for (const f of [415, 523]) {
      const o = c.createOscillator();
      o.type = "square";
      o.frequency.value = f;
      o.connect(lp);
      o.start(t0);
      o.stop(t0 + 0.52);
    }
  },
  // Anlasser + Motor
  engine: () => {
    for (let i = 0; i < 4; i++) noise(i * 0.09, 0.08, 0.3, 220, { type: "lowpass" });
    tone(55, 0.3, 0.7, "sawtooth", 0.25, 95);
  },
  thunder: () => {
    noise(0, 1.8, 0.5, 90, { type: "lowpass" });
    noise(0.15, 1.2, 0.3, 160, { type: "lowpass" });
  },
  promo: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.5, "triangle", 0.28)),
  success2: () => tone(880, 0, 0.2, "triangle", 0.25, 1320),
};

const lastAt = {};
export function sfx(name) {
  // Testprotokoll (nur wenn ein Test es anlegt)
  if (typeof window !== "undefined" && Array.isArray(window.__praesimSfx)) window.__praesimSfx.push(name);
  if (!settings.sound) return;
  // gleiche Effekte nicht stapeln (z. B. Klicks in schneller Folge)
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  const gap = name === "step" || name === "stepWood" ? 120 : name === "click" ? 45 : 30;
  if (now - (lastAt[name] || 0) < gap) return;
  lastAt[name] = now;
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

// ---------------- Motor (Dauerton beim Fahren) ----------------
let eng = null;
// level: -1 = aus, sonst 0 … 1 (Tempo)
export function engineSound(level, kind = "pkw") {
  if (level < 0 || !settings.sound) {
    if (eng) {
      const c = ctx;
      const t = c.currentTime;
      eng.g.gain.setTargetAtTime(0.0001, t, 0.12);
      const e = eng;
      setTimeout(() => {
        try {
          e.o1.stop();
          e.o2.stop();
          e.n.stop();
        } catch {
          /* schon gestoppt */
        }
      }, 600);
      eng = null;
    }
    return;
  }
  const c = ac();
  if (!c || c.state !== "running") return;
  if (!eng) {
    const o1 = c.createOscillator(), o2 = c.createOscillator();
    o1.type = "sawtooth";
    o2.type = "square";
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 380;
    lp.Q.value = 2;
    const n = c.createBufferSource();
    n.buffer = noiseBuffer(c);
    n.loop = true;
    const nf = c.createBiquadFilter();
    nf.type = "lowpass";
    nf.frequency.value = 260;
    const ng = c.createGain();
    ng.gain.value = 0.12;
    const g = c.createGain();
    g.gain.value = 0.0001;
    o1.connect(lp);
    o2.connect(lp);
    n.connect(nf).connect(ng).connect(lp);
    lp.connect(g).connect(sfxBus);
    o1.start();
    o2.start();
    n.start();
    eng = { o1, o2, n, lp, g, kind };
  }
  const t = c.currentTime;
  const base = kind === "lkw" || kind === "bus" ? 32 : kind === "roller" ? 70 : kind === "motorrad" ? 55 : 42;
  const f = base * (1 + level * 2.4);
  eng.o1.frequency.setTargetAtTime(f, t, 0.08);
  eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.08);
  eng.lp.frequency.setTargetAtTime(320 + level * 900, t, 0.1);
  eng.g.gain.setTargetAtTime(0.1 + level * 0.12, t, 0.1);
}

// ---------------- Hintergrundmusik (prozedural, dezent) ----------------
// Weiche Akkordflächen, ein leises Arpeggio und – im Spiel – ein sanfter Takt.
// Läuft endlos, pausiert, wenn die App im Hintergrund ist.
let synthMusic = null;
const PROG = {
  menu: [[48, 55, 60, 64, 71], [45, 52, 57, 60, 67], [41, 48, 53, 57, 64], [43, 50, 55, 59, 62]], // Cmaj7 Am7 Fmaj7 G
  game: [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67]], // Dm Bb F C
  night: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62], [40, 47, 52, 55, 59]],
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function startSynthMusic(track) {
  stopSynthMusic();
  const c = ac();
  if (!c || !settings.music) return;
  const prog = PROG[track] || PROG.game;
  const bpm = track === "menu" ? 76 : 88;
  const beat = 60 / bpm;
  let next = c.currentTime + 0.1, step = 0;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 2400;
  lp.connect(musicBus);
  const pad = (midi, t, dur) => {
    for (const d of [-6, 6]) {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = mtof(midi);
      o.detune.value = d;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.045, t + 0.9);
      g.gain.setValueAtTime(0.045, t + dur - 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  };
  const pluck = (midi, t, v = 0.07) => {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.value = mtof(midi);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g).connect(lp);
    o.start(t);
    o.stop(t + 0.75);
  };
  const kick = (t) => {
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    const g = c.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(musicBus);
    o.start(t);
    o.stop(t + 0.25);
  };
  const hat = (t) => {
    const s = c.createBufferSource();
    s.buffer = noiseBuffer(c);
    const f = c.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(musicBus);
    s.start(t, Math.random(), 0.06);
  };
  const tick = () => {
    if (!synthMusic) return;
    if (typeof document !== "undefined" && document.hidden) return;
    // 8 Achtel pro Takt, 2 Takte pro Akkord
    while (next < c.currentTime + 0.6) {
      const bar = Math.floor(step / 8);
      const chord = prog[Math.floor(bar / 2) % prog.length];
      const e = step % 8;
      if (e === 0 && bar % 2 === 0) chord.slice(0, 4).forEach((m) => pad(m, next, beat * 8));
      const arp = [0, 2, 3, 4, 3, 2, 1, 2];
      if (track !== "menu" || e % 2 === 0) pluck(chord[arp[e]] + 12, next, e % 4 === 0 ? 0.06 : 0.035);
      if (track === "game") {
        if (e === 0 || e === 4) kick(next);
        if (e % 2 === 1) hat(next);
      }
      next += beat / 2;
      step++;
    }
  };
  synthMusic = { track, timer: setInterval(tick, 150), lp };
  tick();
}
function stopSynthMusic() {
  if (!synthMusic) return;
  clearInterval(synthMusic.timer);
  try {
    synthMusic.lp.disconnect();
  } catch {
    /* egal */
  }
  synthMusic = null;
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
  if (track === musicTrack && (musicEl || synthMusic)) return;
  musicTrack = track;
  const file = assets.music?.[track];
  if (musicEl) {
    musicEl.pause();
    musicEl = null;
  }
  stopSynthMusic();
  if (file) {
    musicEl = new Audio("assets/" + file);
    musicEl.loop = true;
    musicEl.volume = settings.volume * 0.45;
    if (settings.music) musicEl.play().catch(() => {});
    return;
  }
  // ohne eigene Musikdatei: prozedurale Musik (erst nach dem Entsperren hörbar)
  if (settings.music && unlocked) startSynthMusic(track);
}
export const musicState = () => ({ track: musicTrack, synth: !!synthMusic, file: !!musicEl, ctx: ctx?.state || "none", unlocked, engine: !!eng });
