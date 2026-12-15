// =====================================================================
//  Tutorial: führt Schritt für Schritt durch das Spiel
//  Hebt das jeweilige Bedienelement hervor; einige Schritte warten,
//  bis du es selbst ausprobiert hast (laufen, Handy öffnen …).
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { Icon, Btn } from "../ui.jsx";
import { worldClock, worldStatus } from "./status.js";
import { say, stopSpeech, germanVoiceStatus, openVoiceInstall } from "../speech.js";

const isTouch = () => (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;

// Ausführliche Erklär-Schritte (werden vorgelesen)
const GUIDE = [
  { id: "needs", target: "#hud-player", title: "Deine Bedürfnisse", text: "Energie sinkt bei jeder Aktion und füllt sich im Schlaf. Die Sättigung sinkt jeden Tag: Den Wocheneinkauf machst du selbst im Discounter – an den Regalen in den Einkaufswagen legen und vorn an der Kasse bezahlen. Gekocht wird zu Hause in der Küche. Unterwegs gibt es Brötchen an der Bäckerei, Snacks am Kiosk oder aus dem Automaten an der Haltestelle. Ein Nickerchen auf einer Parkbank gibt Energie zurück. Achte auch auf Gesundheit und Stress: Arzt, Sport und Freunde helfen. Bist du über 75 Prozent motiviert, kosten Aktionen weniger Energie." },
  { id: "age", target: "#btn-age", title: "Älter werden", text: "Jedes Lebensjahr hat Aufgaben, oben in der Mitte siehst du, was noch offen ist: als Kleinkind laufen und sprechen lernen, dann Kita, Schule und Prüfungen, später Führerschein, Beruf und Familie. Sind alle Aufgaben erledigt, tippst du auf „+1 Jahr älter werden“. So lebst du von 0 bis 150 Jahre." },
  { id: "jobs", title: "Arbeit oder Bürgergeld", text: "Ab 16 findest du in der Jobbörse, am Laptop, im Jobcenter oder direkt an den Gebäuden, 50 Berufe vom Praktikum bis zur Chefin. Arbeite regelmäßig, steig in fünf Stufen auf und verdiene mehr. Oder du beantragst beim Jobcenter Bürgergeld: Formular ausfüllen, Nachweise einreichen, Termine wahrnehmen. Beides ist erlaubt, du entscheidest." },
  { id: "house", title: "Wohnen und Renovieren", text: "Im Handy unter „Wohnen“ mietest oder kaufst du Wohnungen und Häuser. Das Sanierungsobjekt Lindenweg 7 renovierst du selbst mit kleinen Minispielen: Elektrik, Heizung, Wände und Boden. Oder du beauftragst Handwerker. Mit Handwerker-Talenten wird es günstiger, Luxus wie Sauna oder Pool kommt später dazu." },
  { id: "president", target: "#hud-quest", title: "Bis ins Präsidialamt", text: "Deine Karriere führt über Minijob, Praktikum und Rathaus in den Stadtrat, zum Bürgermeisteramt, in den Bundestag, ins Kabinett und am Ende zur Wahl als Präsidentin oder Präsident. Halte Reden auf dem Marktplatz, gewinne Wahlen, pflege dein Netzwerk und hüte dich vor Skandalen." },
  { id: "more", target: ".w-mini-wrap", title: "Selbst hingehen", text: "Einkaufen, Kochen, Arzt, Schule, Kredit und vieles mehr machst du selbst vor Ort. Geldautomat, Briefkasten, Mülleimer und Parkbank kannst du direkt in der Stadt benutzen. Steht im Handy „Nur vor Ort“, tippe auf „Weg zeigen“. Über die Minikarte fährst du mit Bus oder Taxi." },
];

export function tutorialSteps(touch, password = "Kesselbach2026", kid = false, short = false) {
  const all = [
    { id: "welcome", title: "Willkommen in Kesselbach!", text: "Du startest ganz unten: kein Job, kaum Geld, ein Bett in der Notunterkunft. Dein Ziel: dich hocharbeiten – über Minijob, Rathaus und Bundestag bis ins Präsidialamt. Dieses Tutorial zeigt dir in zwei Minuten, wie alles funktioniert." },
    { id: "player", target: "#hud-player", title: "Das bist du", text: "Oben links siehst du Name, Rang und Kontostand. Die fünf Balken: Energie, Sättigung, Gesundheit, Stress und Psyche. Wird ein Balken rot, wird es gefährlich (z. B. Burnout oder Hunger)." },
    touch
      ? { id: "move", target: "#w-joy", title: "Laufen", text: "Zieh den Joystick, um zu laufen – weit nach außen ziehen heißt rennen. Wische auf dem Bild, um die Kamera zu drehen. Lauf jetzt ein paar Schritte!", wait: "move" }
      : { id: "move", title: "Laufen", text: "Lauf mit W A S D oder den Pfeiltasten, Shift zum Rennen. Mit gedrückter Maus drehst du die Kamera, mit dem Mausrad zoomst du. Lauf jetzt ein paar Schritte!", wait: "move" },
    { id: "quest", target: "#hud-quest", title: "Deine Mission", text: "Hier steht dein aktuelles Ziel – mit Richtungspfeil und Entfernung. In der Stadt zeigt eine goldene Lichtsäule, wo du hinmusst. Tippe auf „+“, um alle Schritte des Kapitels zu sehen." },
    { id: "map", target: ".w-mini-wrap", title: "Minikarte", text: "Der rote Pfeil bist du, die goldene Raute ist dein Ziel, weiße Punkte sind die anderen Mitspieler. Goldene Ringe vor Gebäuden sind Eingänge – stell dich darauf und tippe „Hineingehen“ (am PC: E)." },
    { id: "password", title: "Dein persönliches Passwort", text: "In deiner Wohnung steht dein Laptop. Er ist mit einem Passwort geschützt – merk es dir gut:", code: password, after: "Du findest es später auch im Handy unter Status → Unterlagen." },
    { id: "home", title: "Geh nach Hause", text: "Dein Zuhause ist direkt hier. Stell dich auf den goldenen Ring vor der Tür und tippe „Hineingehen“ (am PC: E).", wait: "inHome", banner: true },
    { id: "laptop", title: "Laptop entsperren", text: "Geh zum Laptop (goldener Ring, der Pfeil zeigt hin) und tippe „Laptop öffnen“. Gib dann dein Passwort ein:", code: password, wait: "laptopUnlocked", banner: true },
    { id: "desktop", title: "Dein Laptop", text: "Geschafft! Hier hast du Posteingang, Online-Banking, das Jobcenter-Portal mit dem Bürgergeld-Antrag, die Jobbörse und dein Klipp Studio. Schau dich um und klapp den Laptop dann zu (× unten rechts).", wait: "laptopClosed", banner: true },
    { id: "phone", target: "#btn-phone", title: "Dein Handy", text: "Im Handy liest du Post und Nachrichten, prüfst dein Konto und behältst den Überblick. Einkaufen, Arzt, Schule und vieles mehr machst du aber selbst vor Ort in der Stadt. Öffne das Handy jetzt!", wait: "phoneOpen" },
    { id: "apps", target: ".app-grid", title: "Apps", text: "Jede App ist ein Bereich des Spiels. „Missionen“ zeigt dein Kapitel, „Bank“ deine Rechnungen, die Karriere-App wechselt mit deinem Rang. Steht bei einer Aktion „Nur vor Ort“, führt dich „Weg zeigen“ direkt dorthin." },
    { id: "klipp", target: "#app-klipp", title: "Klipp – Kurzvideos", text: "Mit Klipp drehst du eigene Kurzvideos: Thema, Einstieg und Länge wählen, Trends nutzen, Follower sammeln. Ab 1.000 Followern kannst du live gehen, ab 10.000 verdienst du im Creator-Programm Geld. Achtung: Einnahmen musst du versteuern und beim Jobcenter melden." },
    { id: "close", target: "#phone-close", title: "Zurück in die Stadt", text: "Schließ das Handy wieder (oder tippe unten auf „Stadt“).", wait: "phoneClosed" },
    { id: "time", target: "#w-clock", title: "Die Uhr läuft", text: "Ein Tag beginnt um 7 Uhr. Laufen kostet Zeit, jede Aktion auch (eine Schicht z. B. 6 Stunden). Gebäude haben Öffnungszeiten – das Jobcenter etwa Mo–Fr 7:30–16 Uhr. Nach 23 Uhr solltest du schlafen gehen." },
    { id: "day", target: "#fab-next", title: "Tag beenden", text: "Schlafen im eigenen Bett oder dieser Knopf beendet den Tag. Danach kommen Post, Rechnungen und Ereignisse – und die Mitspieler machen ihre Züge. „7“ spult eine Woche vor." },
    { id: "pause", target: "#btn-menu", title: "Pause", text: "Hier pausierst du das Spiel: speichern, Einstellungen (z. B. Grafikqualität), Steuerung – und dieses Tutorial wiederholen." },
    ...GUIDE,
    { id: "done", title: "Los geht’s!", text: "Kapitel 1: Ganz unten. Dein erstes Ziel: Bürgergeld beantragen – am Laptop im Jobcenter-Portal oder persönlich: Folge der goldenen Lichtsäule zum Jobcenter, zieh eine Nummer und geh zu Schalter 1. Viel Erfolg!" },
  ];
  // Kurzfassung für „Sofort spielen“: fünf Schritte in etwa 30 Sekunden – Ziel, Laufen, Pfeil, Handy, los.
  // Alles Weitere erklärt das ausführliche Tutorial (Pausemenü → „Tutorial wiederholen“).
  if (short && !kid) {
    const by = Object.fromEntries(all.map((x) => [x.id, x]));
    return [
      { ...by.welcome, text: "Du startest ganz unten: kein Job, kaum Geld, ein Bett in der Notunterkunft. Dein Ziel: dich bis ins Präsidialamt hocharbeiten. In 30 Sekunden weißt du, wie es geht." },
      by.move,
      { ...by.quest, text: "Hier steht dein aktuelles Ziel. Folge dem goldenen Pfeil und der Lichtsäule – dort wartet die nächste Aufgabe." },
      { ...by.phone, wait: undefined, text: "Im Handy findest du Post, Konto, Missionen und alle Apps. Tipp es an, wann immer du willst." },
      { ...by.done, text: "Kapitel 1: Ganz unten. Erstes Ziel: Bürgergeld beantragen – folge der goldenen Lichtsäule zum Jobcenter. Das ausführliche Tutorial findest du jederzeit im Pausemenü unter „Tutorial wiederholen“." },
    ];
  }
  if (!kid) return all;
  // Start als Kind: ohne Laptop-Passwort und Jobcenter, dafür Kinder-Texte
  const skip = new Set(["password", "home", "laptop", "desktop", "klipp"]);
  return all
    .filter((x) => !skip.has(x.id))
    .map((x) =>
      x.id === "welcome"
        ? { ...x, text: "Du beginnst dein Leben als Baby bei deinen Eltern. Lerne laufen und sprechen, geh in die Kita und zur Schule – und entscheide später selbst, welchen Weg du gehst. Ich erkläre dir jetzt alles Schritt für Schritt." }
        : x.id === "player"
          ? { ...x, text: "Oben links siehst du Name, Alter und Kontostand. Die vier Balken zeigen Energie, Sättigung, Gesundheit und Stress. Als Kind sorgen deine Eltern fürs Essen – trotzdem: Wird ein Balken rot, wird es gefährlich." }
          : x.id === "apps"
            ? { ...x, text: "Jede App ist ein Bereich des Spiels. „Missionen“ zeigt dein Kapitel, „Status“ wie es dir geht. Je älter du wirst, desto mehr Apps kommen dazu – Bank, Börse, Klipp und die anderen gibt es erst ab dem passenden Alter." }
          : x.id === "done"
            ? { ...x, text: "Deine erste Aufgabe: Laufen lernen. Folge dem goldenen Pfeil in dein Kinderzimmer zum Kletter-Parcours und tippe dort auf „Laufen üben“. Viel Spaß in Kesselbach!" }
            : x
    );
}
// Vorlesetext eines Schritts
export const spokenStep = (s) => [s.title, s.text, s.code ? `Das Passwort lautet: ${s.code}.` : "", s.after || ""].filter(Boolean).join(". ").replace(/\.\./g, ".");

export function Tutorial({ step, onStep, onSkip, onDone, password, kid = false, short = false }) {
  const touch = useRef(isTouch()).current;
  const steps = tutorialSteps(touch, password, kid, short);
  const s = steps[step];
  const [rect, setRect] = useState(null);
  const startPos = useRef(null);
  const [vw, setVw] = useState(window.innerWidth);
  // Während des Prolog-Kameraflugs wartet das Tutorial (sonst reden zwei Stimmen gleichzeitig)
  const [flying, setFlying] = useState(() => !!document.querySelector("#w-prolog"));
  useEffect(() => {
    // der Flug startet erst, wenn die Stadt gezeichnet ist – daher laufend prüfen
    const t = setInterval(() => setFlying(!!document.querySelector("#w-prolog")), 250);
    return () => clearInterval(t);
  }, []);
  // Jeden Schritt ausführlich vorlesen (klare deutsche Sprecherstimme). Kurz warten, damit
  // die Einführung des Kameraflugs sauber endet und die Sprach-Engine frei ist (App)
  useEffect(() => {
    if (!s || flying) return;
    const t = setTimeout(() => say(spokenStep(s), "sprecher"), step === 0 ? 500 : 120);
    return () => clearTimeout(t);
  }, [step, flying]);
  useEffect(() => () => stopSpeech(), []);
  // keine deutsche Stimme auf dem Gerät: deutlicher Hinweis statt stummem Tutorial
  const [noVoice, setNoVoice] = useState(false);
  useEffect(() => {
    germanVoiceStatus().then((ok) => setNoVoice(ok === false));
  }, []);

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
      if (s.wait === "inHome" && worldStatus.get().room === "home") return onStep(step, 1);
      if (s.wait === "laptopUnlocked" && document.querySelector("#laptop-desktop")) return onStep(step, 1);
      if (s.wait === "laptopClosed" && !document.querySelector("#laptop")) return onStep(step, 1);
    };
    tick();
    const t = setInterval(tick, 250);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [step]);

  if (!s || flying) return null;
  const last = step === steps.length - 1;
  const centered = (!s.target || !rect) && !s.banner;
  // Sprechblase über oder unter dem markierten Element
  let style = {};
  if (s.banner) {
    // Hinweis oben, damit Stadt und Laptop bedienbar bleiben
    const W = Math.min(460, vw - 16);
    style = { left: (vw - W) / 2, width: W, top: 8 };
  } else if (!centered) {
    const W = Math.min(340, vw - 24);
    const left = Math.max(12, Math.min(vw - W - 12, rect.x + rect.w / 2 - W / 2));
    const below = rect.y + rect.h / 2 < window.innerHeight * 0.5;
    const H = window.innerHeight;
    if (below) {
      const top = Math.max(8, Math.min(H - 220, rect.y + rect.h + 14));
      style = { left, width: W, top, maxHeight: H - top - 8 };
    } else {
      const bottom = Math.max(12, H - rect.y + 14);
      style = { left, width: W, bottom, maxHeight: H - bottom - 8 };
    }
  }
  return (
    <div className={`tut ${centered ? "tut-center" : ""} ${s.banner ? "tut-banner" : ""}`} id="tutorial" role="dialog" aria-label={`Tutorial: ${s.title}`}>
      {!centered && rect && s.target && <div className="tut-ring" style={{ left: rect.x - 6, top: rect.y - 6, width: rect.w + 12, height: rect.h + 12 }} aria-hidden="true" />}
      <div className="tut-card" style={style}>
        <div className="tut-head">
          <span className="tut-step num">
            {step + 1}/{steps.length}
          </span>
          <b className="tut-title">{s.title}</b>
          <button className="tut-x tut-say" onClick={() => say(spokenStep(s), "sprecher")} id="tut-say" aria-label="Noch einmal vorlesen" title="Noch einmal vorlesen">
            <Icon name="volume" size={14} />
          </button>
          {!last && (
            <button className="tut-x" onClick={() => (stopSpeech(), onSkip())} id="tut-skip" aria-label="Tutorial überspringen">
              Überspringen
            </button>
          )}
        </div>
        {noVoice && step === 0 && (
          <p className="tut-novoice" id="tut-novoice">
            Auf diesem Gerät ist keine deutsche Stimme installiert, daher liest das Tutorial nicht vor.{" "}
            <button className="tut-later" onClick={openVoiceInstall}>
              Stimme installieren
            </button>
          </p>
        )}
        <p className="tut-text">{s.text}</p>
        {s.code && (
          <p className="tut-code num" id="tut-password">
            {s.code}
          </p>
        )}
        {s.after && <p className="tut-after">{s.after}</p>}
        {s.wait ? (
          <p className="tut-wait">
            <span className="tut-dot" /> {{ move: "Probier es aus …", phoneOpen: "Tippe auf das Handy …", phoneClosed: "Schließ das Handy …", inHome: "Geh hinein …", laptopUnlocked: "Passwort eingeben …", laptopClosed: "Laptop zuklappen …" }[s.wait]}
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
