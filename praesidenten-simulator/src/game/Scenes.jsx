// =====================================================================
//  Szenen: Ladebildschirm, Kapitel-Einblendung, Beförderung, Pausemenü
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useMemo, useState } from "react";
import * as D from "../data.js";
import { fmtLong } from "../util.js";
import { Icon, Btn } from "../ui.jsx";
import { fullName, rankTitle, genderOfP } from "../engine.js";
import { AvatarCanvas } from "../world/Backdrop.jsx";
import { lookFor } from "../world/characters.js";
import { CHAPTERS } from "../missions.js";
import { Seal } from "../screens/Title.jsx";
import { StudioLogo } from "./Studio.jsx";
import { useSecretTaps } from "./Hud.jsx";

const TIPS = [
  "Die goldene Lichtsäule zeigt dir dein aktuelles Missionsziel.",
  "Schlafen im eigenen Bett beendet den Tag – genau wie der Mond-Knopf.",
  "Im Jobcenter erst eine Wartenummer ziehen, dann zu Schalter 1.",
  "Dein Handy (unten rechts oder Taste M) enthält Bank, Post, Karriere und mehr.",
  "Mit jeder Beförderung bekommt deine Figur neue Kleidung.",
  "Rechnungen rechtzeitig bezahlen – sonst kommen Mahnungen und Inkasso.",
  "Netzwerk aufbauen: Stammtisch in der Kneipe, Parteihaus und Mitspieler ansprechen.",
  "Nachts leuchten die Fenster. Ab 7 Uhr morgens beginnt ein neuer Tag.",
  "Mitspieler laufen selbst durch die Stadt. Stell dich neben sie, um sie anzusprechen.",
  "Kurse an der Volkshochschule bringen Bildung und schalten Ämter frei.",
];

// Ladebildschirm: Studio-Logo, Fortschritt 0–100 %, wechselnde Statustexte.
// Bis die 3D-Welt bereit ist, nähert sich der Balken 90 %; danach füllt er sich und blendet aus.
const STAGES = [
  [0, "Lade Stadt Kesselbach …"],
  [12, "Errichte Rathaus, Jobcenter und Bundestag …"],
  [26, "Starte Verkehr und Ampelschaltung …"],
  [40, "Synchronisiere Bundeshaushalt & Klipp-Algorithmus …"],
  [54, "Wecke die zehn Mitspieler …"],
  [66, "Berechne Sonnenstand, Wolken und Schatten …"],
  [78, "Sortiere die Post im Briefkasten …"],
  [88, "Kompiliere Grafik-Shader …"],
  [99, "Willkommen in Kesselbach!"],
];
export function LoadingScreen({ show }) {
  const [gone, setGone] = useState(!show);
  const [pct, setPct] = useState(0);
  const tip = useMemo(() => TIPS[Math.floor(Math.random() * TIPS.length)], [show]);
  useEffect(() => {
    if (show) {
      setGone(false);
      setPct(0);
    }
  }, [show]);
  useEffect(() => {
    if (gone) return;
    let raf = 0, last = performance.now();
    const step = (t) => {
      const dt = Math.max(0, Math.min(0.1, (t - last) / 1000));
      last = t;
      setPct((p) => {
        if (show) return Math.min(90, p + (92 - p) * dt * 0.9 + dt * 4); // nähert sich 90 %
        return Math.min(100, p + Math.max(40, (100 - p) * 6) * dt); // zügig auf 100 %
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [show, gone]);
  useEffect(() => {
    if (!show && pct >= 100 && !gone) {
      const t = setTimeout(() => setGone(true), 420);
      return () => clearTimeout(t);
    }
  }, [show, pct, gone]);
  if (gone) return null;
  const label = ([...STAGES].reverse().find(([v]) => pct >= v) || STAGES[0])[1];
  const done = !show && pct >= 100;
  return (
    <div className={`loading ${done ? "out" : ""}`} role="status" aria-live="polite" id="loading">
      <div className="loading-bg" aria-hidden="true" />
      <div className="loading-in">
        <StudioLogo size={78} />
        <h2 className="loading-title">Präsidenten-Simulator</h2>
        <div className="loading-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
          <span style={{ width: pct + "%" }} />
        </div>
        <div className="loading-row">
          <p className="loading-label" key={label}>
            {label}
          </p>
          <span className="loading-pct num" id="loading-pct">
            {Math.floor(pct)} %
          </span>
        </div>
        <p className="loading-tip">
          <b>Tipp:</b> {tip}
        </p>
      </div>
      <p className="loading-foot">Spieleentwickler: {D.DEVELOPER}</p>
    </div>
  );
}

// Nicht blockierende Einblendung „Kapitel n“
export function ChapterBanner({ banner, onDone }) {
  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(onDone, 5200);
    return () => clearTimeout(t);
  }, [banner?.id]);
  if (!banner) return null;
  // Kindheit: Einblendung zum Lebensjahr statt Politik-Kapitel
  const ch = banner.life ? { title: banner.title, intro: banner.intro } : CHAPTERS[banner.rank];
  return (
    <div className="chapter" key={banner.id} aria-live="polite" id="chapter-banner">
      <span className="chapter-num">{banner.life ? banner.num : `Kapitel ${banner.rank + 1}`}</span>
      <span className="chapter-title">{ch.title}</span>
      <span className="chapter-intro">{ch.intro}</span>
    </div>
  );
}

export function PromotionScene({ promo, g, onClose }) {
  if (!promo) return null;
  const p = g.player;
  const R = D.RANKS[promo.to];
  // wie in der Spielwelt: Geschlecht, Alter und gewähltes Gesicht mitgeben (sonst sähe die Vorschau wie ein Fremder aus)
  const look = { ...(p.look || lookFor(p.vorname + p.nachname)), gender: p.gender || "m", alter: p.alter ?? 30, figur: p.look?.figur || "auto" };
  return (
    <div className="promo" role="dialog" aria-label="Beförderung" id="promo">
      <div className="promo-rays" aria-hidden="true" />
      <div className="promo-in">
        <span className="promo-eyebrow">Beförderung</span>
        <h2 className="promo-title">{D.rankName(promo.to, genderOfP(p))}</h2>
        <p className="promo-sub">
          Rang {promo.to + 1} von 10 · {D.rankName(promo.from, genderOfP(p))} → {D.rankName(promo.to, genderOfP(p))}
        </p>
        <AvatarCanvas look={look} rank={promo.to} name={p.vorname + p.nachname} className="promo-ava" />
        <p className="promo-desc">{R.desc}</p>
        <div className="promo-chapter">
          <span className="hud-eyebrow">Neues Kapitel {promo.to + 1}</span>
          <b className="block">{CHAPTERS[promo.to].title}</b>
        </div>
        <Btn onClick={onClose} className="w-full" id="promo-ok">
          <Icon name="play" /> Weiter
        </Btn>
      </div>
    </div>
  );
}

export function PauseMenu({ open, g, lastSave, onResume, onPhone, onSave, onSaveIO, onSettings, onCredits, onAdmin, onTitle, onTutorial, onInstall, onNewLife }) {
  const [help, setHelp] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const tap = useSecretTaps(onAdmin);
  useEffect(() => {
    if (!open) {
      setHelp(false);
      setConfirmNew(false);
    }
  }, [open]);
  if (!open) return null;
  const p = g.player;
  return (
    <div className="pause" role="dialog" aria-label="Pause" id="pause">
      <div className="pause-in">
        <span className="hud-eyebrow">Spiel pausiert</span>
        <h2 className="pause-title">Pause</h2>
        <div className="pause-save">
          <b className="block">{fullName(p)}</b>
          <span className="block text-[12.5px] text-mute">
            {rankTitle(g, p)} · {fmtLong(g.day)} · {D.DIFFS[g.diff].name}
          </span>
          <span className="block text-[12px] text-mute">{lastSave ? `Zuletzt gespeichert: ${new Date(lastSave).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr` : "Automatisches Speichern aktiv"}</span>
        </div>
        <div className="pause-menu">
          <Btn onClick={onResume} className="w-full" id="pause-resume">
            <Icon name="play" /> Fortsetzen
          </Btn>
          <Btn kind="ghost" onClick={onPhone} className="w-full" id="pause-phone">
            <Icon name="phone" /> Handy
          </Btn>
          <Btn kind="ghost" onClick={onSave} className="w-full" id="menu-save">
            <Icon name="check" /> Speichern
          </Btn>
          {onSaveIO && (
            <Btn kind="ghost" onClick={onSaveIO} className="w-full" id="pause-saveio">
              <Icon name="download" /> <span>Sichern &amp; Laden<span className="pause-long"> (Datei/Code)</span></span>
            </Btn>
          )}
          <Btn kind="ghost" onClick={onSettings} className="w-full" id="menu-settings">
            <Icon name="settings" /> Einstellungen
          </Btn>
          <Btn kind="ghost" onClick={() => setHelp((h) => !h)} className="w-full" id="pause-help" aria-expanded={help}>
            <Icon name="info" /> Steuerung
          </Btn>
          {help && (
            <div className="pause-help">
              <p>
                <b>Handy:</b> Joystick links unten zum Laufen (weit nach außen = rennen), wischen dreht die Kamera, zwei Finger zoomen. Goldene Ringe und Knöpfe in der Karte zum Betreten und Benutzen.
              </p>
              <p>
                <b>PC:</b> WASD/Pfeile laufen, Shift rennen, Maus ziehen = Kamera, Mausrad = Zoom, E = betreten/benutzen, M = Handy, Esc = Pause, F = Vollbild.
              </p>
              <p>
                <b>Ziel:</b> Folge der goldenen Lichtsäule. Jedes Kapitel endet mit einer Beförderung – vom Bürgergeld bis ins Präsidialamt.
              </p>
            </div>
          )}
          <Btn kind="ghost" onClick={onTutorial} className="w-full" id="pause-tutorial">
            <Icon name="book" /> Tutorial wiederholen
          </Btn>
          {onInstall && (
            <Btn kind="ghost" onClick={onInstall} className="w-full" id="pause-install">
              <Icon name="download" /> App installieren
            </Btn>
          )}
          <Btn kind="ghost" onClick={onCredits} className="w-full" id="pause-credits">
            <Icon name="award" /> Info &amp; Credits
          </Btn>
          <Btn kind="ghost" onClick={onAdmin} className="w-full menu-admin" id="menu-admin">
            <Icon name="lock" /> Admin-Konsole
          </Btn>
          <Btn kind="ghost" onClick={onTitle} className="w-full" id="pause-title">
            <Icon name="home" /> Hauptmenü
          </Btn>
          {onNewLife && !confirmNew && (
            <Btn kind="ghost" onClick={() => setConfirmNew(true)} className="w-full pause-newlife" id="pause-newlife">
              <Icon name="refresh" /> <span>Neues Leben starten<span className="pause-long"> (Zurücksetzen)</span></span>
            </Btn>
          )}
          {onNewLife && confirmNew && (
            <div className="pause-confirm" id="pause-newlife-confirm">
              <p>Wirklich komplett von vorn beginnen? Der aktuelle Spielstand wird gelöscht. Danach wählst du Figur, Startalter (z. B. 0 Jahre) und Lebenslauf neu.</p>
              <div className="flex gap-2">
                <Btn onClick={onNewLife} id="pause-newlife-yes">
                  Ja, neues Leben
                </Btn>
                <Btn kind="ghost" onClick={() => setConfirmNew(false)} id="pause-newlife-no">
                  Abbrechen
                </Btn>
              </div>
            </div>
          )}
        </div>
        <StudioLogo size={34} sweep={false} className="pause-logo" />
        <button className="pause-credit" onClick={tap}>
          {D.GAME_TITLE} · Spieleentwickler: <b>{D.DEVELOPER}</b> · v{D.VERSION}
        </button>
      </div>
    </div>
  );
}
