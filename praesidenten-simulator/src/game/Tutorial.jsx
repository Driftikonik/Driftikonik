// =====================================================================
//  Tutorial: führt Schritt für Schritt durch das Spiel
//  Hebt das jeweilige Bedienelement hervor; einige Schritte warten,
//  bis du es selbst ausprobiert hast (laufen, Handy öffnen …).
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { Icon, Btn } from "../ui.jsx";
import { worldClock } from "./status.js";

const isTouch = () => (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;

export function tutorialSteps(touch) {
  return [
    { id: "welcome", title: "Willkommen in Kesselbach!", text: "Du startest ganz unten: kein Job, kaum Geld, ein Bett in der Notunterkunft. Dein Ziel: dich hocharbeiten – über Minijob, Rathaus und Bundestag bis ins Präsidialamt. Dieses Tutorial zeigt dir in zwei Minuten, wie alles funktioniert." },
    { id: "player", target: "#hud-player", title: "Das bist du", text: "Oben links siehst du Name, Rang und Kontostand. Die fünf Balken: Energie, Sättigung, Gesundheit, Stress und Psyche. Wird ein Balken rot, wird es gefährlich (z. B. Burnout oder Hunger)." },
    touch
      ? { id: "move", target: "#w-joy", title: "Laufen", text: "Zieh den Joystick, um zu laufen – weit nach außen ziehen heißt rennen. Wische auf dem Bild, um die Kamera zu drehen. Lauf jetzt ein paar Schritte!", wait: "move" }
      : { id: "move", title: "Laufen", text: "Lauf mit W A S D oder den Pfeiltasten, Shift zum Rennen. Mit gedrückter Maus drehst du die Kamera, mit dem Mausrad zoomst du. Lauf jetzt ein paar Schritte!", wait: "move" },
    { id: "quest", target: "#hud-quest", title: "Deine Mission", text: "Hier steht dein aktuelles Ziel – mit Richtungspfeil und Entfernung. In der Stadt zeigt eine goldene Lichtsäule, wo du hinmusst. Tippe auf „+“, um alle Schritte des Kapitels zu sehen." },
    { id: "map", target: ".w-mini-wrap", title: "Minikarte", text: "Der rote Pfeil bist du, die goldene Raute ist dein Ziel, weiße Punkte sind die anderen Mitspieler. Goldene Ringe vor Gebäuden sind Eingänge – stell dich darauf und tippe „Hineingehen“ (am PC: E)." },
    { id: "phone", target: "#btn-phone", title: "Dein Handy", text: "Fast alles erledigst du über dein Handy: Bank, Post, Karriere, Staat und mehr. Öffne es jetzt!", wait: "phoneOpen" },
    { id: "apps", target: ".app-grid", title: "Apps", text: "Jede App ist ein Bereich des Spiels. „Missionen“ zeigt dein Kapitel, „Bank“ deine Rechnungen, die Karriere-App wechselt mit deinem Rang (Jobcenter, Schichtplan, Rathaus …)." },
    { id: "klipp", target: "#app-klipp", title: "Klipp – Kurzvideos", text: "Mit Klipp drehst du eigene Kurzvideos: Thema, Einstieg und Länge wählen, Trends nutzen, Follower sammeln. Ab 1.000 Followern kannst du live gehen, ab 10.000 verdienst du im Creator-Programm Geld. Achtung: Einnahmen musst du versteuern und beim Jobcenter melden." },
    { id: "close", target: "#phone-close", title: "Zurück in die Stadt", text: "Schließ das Handy wieder (oder tippe unten auf „Stadt“).", wait: "phoneClosed" },
    { id: "time", target: "#w-clock", title: "Die Uhr läuft", text: "Ein Tag beginnt um 7 Uhr. Laufen kostet Zeit, jede Aktion auch (eine Schicht z. B. 6 Stunden). Gebäude haben Öffnungszeiten – das Jobcenter etwa Mo–Fr 7:30–16 Uhr. Nach 23 Uhr solltest du schlafen gehen." },
    { id: "day", target: "#fab-next", title: "Tag beenden", text: "Schlafen im eigenen Bett oder dieser Knopf beendet den Tag. Danach kommen Post, Rechnungen und Ereignisse – und die Mitspieler machen ihre Züge. „7“ spult eine Woche vor." },
    { id: "pause", target: "#btn-menu", title: "Pause", text: "Hier pausierst du das Spiel: speichern, Einstellungen (z. B. Grafikqualität), Steuerung – und dieses Tutorial wiederholen." },
    { id: "done", title: "Los geht’s!", text: "Kapitel 1: Ganz unten. Dein erstes Ziel: Bürgergeld beantragen. Folge der goldenen Lichtsäule zum Jobcenter, zieh eine Nummer und geh zu Schalter 1. Viel Erfolg!" },
  ];
}

export function Tutorial({ step, onStep, onSkip, onDone }) {
  const touch = useRef(isTouch()).current;
  const steps = tutorialSteps(touch);
  const s = steps[step];
  const [rect, setRect] = useState(null);
  const startPos = useRef(null);
  const [vw, setVw] = useState(window.innerWidth);

  // Ziel-Element verfolgen und Warte-Bedingungen prüfen
  useEffect(() => {
    if (!s) return;
    startPos.current = worldClock.pos ? { ...worldClock.pos } : null;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      setVw(window.innerWidth);
      const el = s.target ? document.querySelector(s.target) : null;
      if (el) {
        const r = el.getBoundingClientRect();
        setRect((old) => (old && Math.abs(old.x - r.x) < 0.5 && Math.abs(old.y - r.y) < 0.5 && Math.abs(old.w - r.width) < 0.5 && Math.abs(old.h - r.height) < 0.5 ? old : { x: r.x, y: r.y, w: r.width, h: r.height }));
      } else setRect(null);
      if (s.wait === "move") {
        const p = worldClock.pos;
        if (!startPos.current && p) startPos.current = { ...p };
        if (p && startPos.current && Math.hypot(p.x - startPos.current.x, p.z - startPos.current.z) > 3) return onStep(step, 1);
      }
      if (s.wait === "phoneOpen" && document.querySelector("#phone")) return onStep(step, 1);
      if (s.wait === "phoneClosed" && !document.querySelector("#phone")) return onStep(step, 1);
    };
    tick();
    const t = setInterval(tick, 250);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [step]);

  if (!s) return null;
  const last = step === steps.length - 1;
  const centered = !s.target || !rect;
  // Sprechblase über oder unter dem markierten Element
  let style = {};
  if (!centered) {
    const W = Math.min(340, vw - 24);
    const left = Math.max(12, Math.min(vw - W - 12, rect.x + rect.w / 2 - W / 2));
    const below = rect.y + rect.h / 2 < window.innerHeight * 0.5;
    style = below ? { left, width: W, top: Math.min(window.innerHeight - 220, rect.y + rect.h + 14) } : { left, width: W, bottom: Math.max(12, window.innerHeight - rect.y + 14) };
  }
  return (
    <div className={`tut ${centered ? "tut-center" : ""}`} id="tutorial" role="dialog" aria-label={`Tutorial: ${s.title}`}>
      {!centered && <div className="tut-ring" style={{ left: rect.x - 6, top: rect.y - 6, width: rect.w + 12, height: rect.h + 12 }} aria-hidden="true" />}
      <div className="tut-card" style={style}>
        <div className="tut-head">
          <span className="tut-step num">
            {step + 1}/{steps.length}
          </span>
          <b className="tut-title">{s.title}</b>
          {!last && (
            <button className="tut-x" onClick={onSkip} id="tut-skip" aria-label="Tutorial überspringen">
              Überspringen
            </button>
          )}
        </div>
        <p className="tut-text">{s.text}</p>
        {s.wait ? (
          <p className="tut-wait">
            <span className="tut-dot" /> {s.wait === "move" ? "Probier es aus …" : s.wait === "phoneOpen" ? "Tippe auf das Handy …" : "Schließ das Handy …"}
            <button className="tut-later" onClick={() => onStep(step, 1)} id="tut-next">
              Weiter
            </button>
          </p>
        ) : (
          <div className="tut-foot">
            {step > 0 && !last && (
              <button className="tut-back" onClick={() => onStep(step, -1)} id="tut-back">
                Zurück
              </button>
            )}
            <Btn small onClick={() => (last ? onDone() : onStep(step, 1))} id={last ? "tut-done" : "tut-next"}>
              {step === 0 ? "Tutorial starten" : last ? "Spielen" : "Weiter"} <Icon name="right" size={14} />
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}
