// =====================================================================
//  Szenen: Ladebildschirm, Kapitel-Einblendung, Beförderung, Pausemenü
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useMemo, useState } from "react";
import * as D from "../data.js";
import { fmtLong } from "../util.js";
import { Icon, Btn } from "../ui.jsx";
import { fullName, rankTitle } from "../engine.js";
import { AvatarCanvas } from "../world/Backdrop.jsx";
import { lookFor } from "../world/characters.js";
import { CHAPTERS } from "../missions.js";
import { Seal } from "../screens/Title.jsx";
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

export function LoadingScreen({ show, label = "Kesselbach wird geladen" }) {
  const [gone, setGone] = useState(!show);
  const tip = useMemo(() => TIPS[Math.floor(Math.random() * TIPS.length)], [show]);
  useEffect(() => {
    if (show) setGone(false);
    else {
      const t = setTimeout(() => setGone(true), 450);
      return () => clearTimeout(t);
    }
  }, [show]);
  if (gone) return null;
  return (
    <div className={`loading ${show ? "" : "out"}`} role="status" aria-live="polite" id="loading">
      <div className="loading-in">
        <Seal size={92} />
        <h2 className="loading-title">Präsidenten-Simulator</h2>
        <div className="loading-bar">
          <span />
        </div>
        <p className="loading-label">{label} …</p>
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
  const ch = CHAPTERS[banner.rank];
  return (
    <div className="chapter" key={banner.id} aria-live="polite" id="chapter-banner">
      <span className="chapter-num">Kapitel {banner.rank + 1}</span>
      <span className="chapter-title">{ch.title}</span>
      <span className="chapter-intro">{ch.intro}</span>
    </div>
  );
}

export function PromotionScene({ promo, g, onClose }) {
  if (!promo) return null;
  const p = g.player;
  const R = D.RANKS[promo.to];
  const look = p.look || lookFor(p.vorname + p.nachname);
  return (
    <div className="promo" role="dialog" aria-label="Beförderung" id="promo">
      <div className="promo-rays" aria-hidden="true" />
      <div className="promo-in">
        <span className="promo-eyebrow">Beförderung</span>
        <h2 className="promo-title">{R.name}</h2>
        <p className="promo-sub">
          Rang {promo.to + 1} von 10 · {D.RANKS[promo.from].name} → {R.name}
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

export function PauseMenu({ open, g, lastSave, onResume, onPhone, onSave, onSettings, onCredits, onAdmin, onTitle, onTutorial, onInstall }) {
  const [help, setHelp] = useState(false);
  const tap = useSecretTaps(onAdmin);
  useEffect(() => {
    if (!open) setHelp(false);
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
        </div>
        <button className="pause-credit" onClick={tap}>
          {D.GAME_TITLE} · Spieleentwickler: <b>{D.DEVELOPER}</b> · v{D.VERSION}
        </button>
      </div>
    </div>
  );
}
