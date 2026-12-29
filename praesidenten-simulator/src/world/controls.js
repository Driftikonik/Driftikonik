// Steuerung der 3D-Stadt: Tastatur (PC), virtueller Joystick (Handy), Kamera ziehen, Mausrad zoomen.
// Handy (Dual-Thumb): linke Bildschirmhälfte = Joystick dort, wo der Daumen aufsetzt;
// rechte Hälfte = Kamera um die Figur drehen. Sprint-Knopf schaltet Rennen dauerhaft um.
const MOVE_KEYS = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"];

// Im Auto: Leertaste = Handbremse; weitere Tasten (Licht, Blinker …) gehen an onCarKey.
// pgas/pbrake kommen von den Pedal-Knöpfen am Handy.
const CAR_KEYS = ["c", "l", ",", ".", "x", "v", "b", "g", "z", "h", "1", "2", "3", "4"];
export function attachControls({ canvas, joy, knob, onInteract, onToggleFull, onCarKey }) {
  const state = { kx: 0, ky: 0, jx: 0, jy: 0, run: false, jrun: false, sprint: false, yawDelta: 0, pitchDelta: 0, zoomDelta: 0, pgas: 0, pbrake: 0, handbrake: false };
  const keys = new Set();
  const recompute = () => {
    state.kx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
    state.ky = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
    state.run = keys.has("shift") || state.sprint;
  };
  const typing = (e) => e.target && e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
  const onKey = (e) => {
    if (typing(e)) return;
    const k = e.key.toLowerCase();
    const down = e.type === "keydown";
    if (MOVE_KEYS.includes(k)) {
      down ? keys.add(k) : keys.delete(k);
      recompute();
      if (k !== "shift") e.preventDefault();
    }
    if (down && !e.repeat && (k === "e" || k === "enter")) onInteract?.();
    if (down && !e.repeat && k === "f") onToggleFull?.();
    if (k === " ") {
      if (onCarKey?.("handbrake-test")) {
        state.handbrake = down;
        e.preventDefault();
      } else state.handbrake = false;
    }
    if (down && !e.repeat && CAR_KEYS.includes(k)) onCarKey?.(k);
  };
  const onBlur = () => {
    keys.clear();
    state.handbrake = false;
    state.pgas = state.pbrake = 0;
    recompute();
  };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  window.addEventListener("blur", onBlur);

  // Joystick
  let joyId = null, cx = 0, cy = 0;
  const R = 46;
  const joyMove = (e) => {
    const dx = e.clientX - cx, dy = e.clientY - cy;
    const len = Math.hypot(dx, dy);
    const m = Math.min(1, len / R);
    const nx = len ? (dx / len) * m : 0, ny = len ? (dy / len) * m : 0;
    if (knob) knob.style.transform = `translate(${nx * R}px, ${ny * R}px)`;
    state.jx = nx;
    state.jy = -ny;
    state.jrun = m > 0.93;
  };
  const joyEnd = (e) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    state.jx = state.jy = 0;
    state.jrun = false;
    if (knob) knob.style.transform = "translate(0px, 0px)";
    // schwebender Joystick kehrt an seinen Platz zurück
    if (joy && floating) {
      joy.style.transform = "";
      joy.classList.remove("float");
      floating = false;
    }
  };
  let floating = false;
  // Daumen setzt links irgendwo auf: Joystick springt unter den Daumen
  const floatDown = (e) => {
    if (!joy || joyId !== null) return false;
    const base = joy.getBoundingClientRect();
    const bx = base.left + base.width / 2, by = base.top + base.height / 2;
    joy.style.transform = `translate(${e.clientX - bx}px, ${e.clientY - by}px)`;
    joy.classList.add("float");
    floating = true;
    joyId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    cx = e.clientX;
    cy = e.clientY;
    joyMove(e);
    return true;
  };
  const joyDown = (e) => {
    if (joyId !== null) return;
    joyId = e.pointerId;
    joy.setPointerCapture?.(e.pointerId);
    const r = joy.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    joyMove(e);
    e.preventDefault();
  };
  const joyPointerMove = (e) => e.pointerId === joyId && joyMove(e);
  if (joy) {
    joy.addEventListener("pointerdown", joyDown);
    joy.addEventListener("pointermove", joyPointerMove);
    joy.addEventListener("pointerup", joyEnd);
    joy.addEventListener("pointercancel", joyEnd);
  }

  // Kamera drehen durch Ziehen
  let camId = null, lx = 0, ly = 0;
  const camDown = (e) => {
    if (e.pointerType === "touch" && joy && e.clientX < window.innerWidth * 0.45 && floatDown(e)) return;
    if (camId !== null) return;
    camId = e.pointerId;
    canvas.setPointerCapture?.(e.pointerId);
    lx = e.clientX;
    ly = e.clientY;
  };
  const camMove = (e) => {
    if (e.pointerId === joyId && floating) return joyMove(e);
    if (e.pointerId !== camId) return;
    state.yawDelta += (e.clientX - lx) * 0.008;
    state.pitchDelta += (e.clientY - ly) * 0.005;
    lx = e.clientX;
    ly = e.clientY;
  };
  const camEnd = (e) => {
    if (e.pointerId === joyId && floating) return joyEnd(e);
    if (e.pointerId === camId) camId = null;
  };
  const onWheel = (e) => {
    state.zoomDelta += e.deltaY * 0.01;
    e.preventDefault();
  };
  canvas.addEventListener("pointerdown", camDown);
  canvas.addEventListener("pointermove", camMove);
  canvas.addEventListener("pointerup", camEnd);
  canvas.addEventListener("pointercancel", camEnd);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  return {
    state,
    // beim Raumwechsel: Joystick, Tasten und Kamera-Ziehen sauber zurücksetzen
    reset() {
      keys.clear();
      joyId = null;
      camId = null;
      state.jx = state.jy = 0;
      state.jrun = false;
      state.pgas = state.pbrake = 0;
      state.handbrake = false;
      state.yawDelta = state.pitchDelta = state.zoomDelta = 0;
      if (knob) knob.style.transform = "translate(0px, 0px)";
      if (joy) {
        joy.style.transform = "";
        joy.classList.remove("float");
      }
      floating = false;
      recompute();
    },
    setSprint(on) {
      state.sprint = !!on;
      recompute();
    },
    detach() {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      if (joy) {
        joy.removeEventListener("pointerdown", joyDown);
        joy.removeEventListener("pointermove", joyPointerMove);
        joy.removeEventListener("pointerup", joyEnd);
        joy.removeEventListener("pointercancel", joyEnd);
      }
      canvas.removeEventListener("pointerdown", camDown);
      canvas.removeEventListener("pointermove", camMove);
      canvas.removeEventListener("pointerup", camEnd);
      canvas.removeEventListener("pointercancel", camEnd);
      canvas.removeEventListener("wheel", onWheel);
    },
  };
}
