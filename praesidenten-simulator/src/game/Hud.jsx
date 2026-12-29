// =====================================================================
//  Spiel-HUD über der 3D-Welt
//  Spielerkarte (Werte), Missions-Tracker mit Zielrichtung, Aktionsknöpfe
//  (Handy, Tag beenden, +7), Entwickler-Credit.
//  Spieleentwickler: Niyadim
// =====================================================================
import { motivated } from "../needs.js";
import React, { useRef, useState, useSyncExternalStore } from "react";
import { netState } from "../online/net.js";
import * as D from "../data.js";
import { fmtEUR, fmtDay } from "../util.js";
import { Icon, Bar, tone } from "../ui.jsx";
import { useWorldStatus } from "./status.js";
import * as L from "../world/layout.js";
import { jobLabel } from "../jobs.js";
import { kidTitle, genderOfP } from "../engine.js";

const VITALS = [
  ["energie", "zap"],
  ["hunger", "utensils"],
  ["health", "heart"],
  ["stress", "activity"],
];
const VKEY = { energie: "energie", hunger: "hunger", health: "gesundheit", stress: "stress", psyche: "psyche" };
export const TIER_RING = ["#e9a23b", "#3fbcac", "#a3c95c", "#79a3f3", "#e7c463"];

function useSecretTaps(onHit, n = 5) {
  const r = useRef({ n: 0, t: 0 });
  return () => {
    const now = Date.now();
    r.current.n = now - r.current.t < 1500 ? r.current.n + 1 : 1;
    r.current.t = now;
    if (r.current.n >= n) {
      r.current.n = 0;
      onHit();
    }
  };
}
export { useSecretTaps };

export function PlayerCard({ g, onOpen, flash }) {
  const p = g.player;
  const R = D.RANKS[p.rank];
  const rName = D.rankName(p.rank, genderOfP(p));
  const ring = TIER_RING[R.tier];
  const ini = (p.vorname[0] + p.nachname[0]).toUpperCase();
  const showFlash = flash && Math.abs(flash.dm) >= 1 && Date.now() - flash.id < 2600;
  return (
    <button className="hud-card hud-player" onClick={onOpen} id="hud-player" aria-label={`${p.vorname} ${p.nachname}, ${rName}. Status öffnen`}>
      <span className="hud-ava" style={{ "--ring": ring }}>
        <span>{ini}</span>
        {(p.alter ?? 30) >= 18 && <span className="hud-rank num">{p.rank + 1}</span>}
      </span>
      <span className="hud-pinfo">
        <span className="hud-name">
          {p.vorname} {p.nachname}
          <span className="hud-age num" id="hud-age">
            {" "}· {p.alter} J.
          </span>
        </span>
        <span className="hud-title" style={{ color: ring }} id="hud-job">
          {jobLabel(p) || ((p.alter ?? 30) < 18 ? kidTitle(p) : rName)}
          {(p.wanted || 0) > 0 && (
            <span className="hud-wanted" id="hud-wanted" title={`Fahndungsstufe ${p.wanted}`}>
              {"★".repeat(p.wanted)}
            </span>
          )}
          {motivated(p) && (
            <span className="motiv-chip" id="hud-motiv" title="Motivation über 75 %: Aktionen kosten 15 % weniger Energie, Schlaf erholt mehr">
              ★ Motiviert
            </span>
          )}
        </span>
        <span className={`hud-money num ${p.money < 0 ? "neg" : ""}`}>
          {fmtEUR(p.money)}
          {showFlash && (
            <span key={flash.id} className={`hud-flash ${flash.dm < 0 ? "bad" : "good"}`}>
              {flash.dm > 0 ? "+" : "−"}
              {fmtEUR(Math.abs(flash.dm))}
            </span>
          )}
        </span>
      </span>
      <span className="hud-vitals">
        {VITALS.map(([k, ic]) => (
          <span key={k} className="hud-vital" title={D.STAT_LABEL[VKEY[k]]} id={"hud-v-" + k}>
            <Icon name={ic} size={11} />
            <Bar value={p[k]} toneName={tone(VKEY[k], p[k])} h={4} />
            <span className="hud-pct num">{Math.round(p[k])}%</span>
          </span>
        ))}
      </span>
    </button>
  );
}

function Arrow({ rel }) {
  return (
    <span className="hud-arrow" style={{ transform: `rotate(${rel || 0}deg)` }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16">
        <path d="M12 3l7 16-7-4-7 4z" fill="currentColor" />
      </svg>
    </span>
  );
}

// Knopf „+1 Jahr älter werden“ (erst aktiv, wenn die Lebensjahr-Missionen erledigt sind)
export function AgeButton({ life, onAge }) {
  if (!life) return null;
  const left = life.steps.filter((s) => !s.done).length;
  return (
    <button className={`hud-age-btn ${life.canAge ? "ready" : ""}`} onClick={onAge} id="btn-age" aria-label={life.canAge ? "Ein Jahr älter werden" : `Noch ${left} Lebensjahr-Missionen offen`} data-locked={life.canAge ? undefined : "1"}>
      <Icon name="cake" size={15} />
      <span className="hud-age-label">{life.max ? "150 Jahre" : <>+1 Jahr<span className="hud-age-long"> älter werden</span></>}</span>
      {!life.canAge && !life.max && <span className="hud-age-left num">{left} offen</span>}
    </button>
  );
}

export function QuestTracker({ mission, dailies, focus, tracked, setTracked, onOpenGoal, onMissions, lifeSteps = [], lifeTitle = "" }) {
  const ws = useWorldStatus();
  const [open, setOpen] = useState(false);
  const wp = ws.wp;
  const tgt = focus?.target ? L.byId[focus.target] : null;
  let where = null;
  if (focus && tgt) {
    if (wp?.leave) where = <span className="hud-where"><span className="hud-where-t">Hinausgehen</span></span>;
    else if (wp?.here && !wp.dist) where = <span className="hud-where ok">Hier</span>;
    else if (wp && wp.dist != null)
      where = (
        <span className="hud-where">
          <Arrow rel={wp.rel} />
          <span className="hud-where-t">{wp.here ? "Hier drin" : tgt.id === "home" ? "Zuhause" : tgt.name.replace(/ Kesselbach$/, "")} · {wp.dist} m</span>
        </span>
      );
  }
  const key = (x, kind) => kind + ":" + x.id;
  return (
    <div className={`hud-card hud-quest ${open ? "open" : ""}`} id="hud-quest">
      <button className="hud-quest-head" onClick={() => setOpen((o) => !o)} aria-expanded={open} id="hud-quest-toggle">
        <span className="hud-eyebrow">{mission.life ? `Lebensjahr · ${mission.title}` : `Kapitel ${mission.chapter} · ${mission.title}`}</span>
        <span className="hud-prog num">
          {mission.progress}/{mission.total}
        </span>
        <Icon name={open ? "minus" : "plus"} size={13} />
      </button>
      {focus ? (
        <div className={`hud-obj ${focus.kind === "daily" ? "tn-" + (focus.tone || "neutral") : ""}`}>
          <span className="hud-obj-dot" />
          <span className="hud-obj-text">{focus.text}</span>
        </div>
      ) : (
        <div className="hud-obj">
          <span className="hud-obj-text">Alle Ziele erfüllt. Lass einen Tag vergehen.</span>
        </div>
      )}
      <div className="hud-obj-foot">
        {where}
        {focus?.story?.k === "talk" ? (
          (ws.room === focus.target || ws.near === focus.target) && (
            <button className="hud-mini-btn hud-story-btn" onClick={() => onOpenGoal(focus)} id="hud-story-talk">
              Gespräch
            </button>
          )
        ) : (
          focus &&
          (focus.tab || focus.form) && (
            <button className="hud-mini-btn" onClick={() => onOpenGoal(focus)} id="hud-quest-open">
              {focus.form ? "Antrag" : "Öffnen"}
            </button>
          )
        )}
      </div>
      {open && (
        <div className="hud-quest-list">
          {lifeSteps.length > 0 && <div className="hud-list-h">{lifeTitle}</div>}
          {lifeSteps.map((s) => (
            <button key={s.id} className={`hud-step ${s.done ? "done" : ""} ${tracked === key(s, "life") ? "on" : ""}`} onClick={() => !s.done && setTracked(key(s, "life"))} disabled={s.done}>
              <span className="hud-check">{s.done ? <Icon name="check" size={11} /> : null}</span>
              <span className="min-w-0 block">{s.text}</span>
            </button>
          ))}
          <div className="hud-list-h">{mission.life ? "Dieses Lebensjahr" : "Hauptmission"}</div>
          {mission.steps.map((s) => (
            <button key={s.id} className={`hud-step ${s.done ? "done" : ""} ${tracked === key(s, "main") || (!tracked && focus?.kind === "main" && focus.id === s.id) ? "on" : ""}`} onClick={() => !s.done && setTracked(key(s, "main"))} disabled={s.done}>
              <span className="hud-check">{s.done ? <Icon name="check" size={11} /> : null}</span>
              <span className="min-w-0">
                <span className="block">{s.text}</span>
                {!s.done && s.hint && <span className="block hud-hint">{s.hint}</span>}
              </span>
            </button>
          ))}
          {dailies.length > 0 && <div className="hud-list-h">Heute</div>}
          {dailies.map((d) => (
            <button key={d.id} className={`hud-step daily tn-${d.tone} ${tracked === key(d, "daily") ? "on" : ""}`} onClick={() => setTracked(key(d, "daily"))}>
              <span className="hud-check">
                <Icon name={d.icon} size={11} />
              </span>
              <span className="min-w-0 block">{d.text}</span>
            </button>
          ))}
          <button className="hud-mini-btn w-full mt-1" onClick={onMissions} id="hud-missions">
            Alle Missionen im Handy
          </button>
        </div>
      )}
    </div>
  );
}

export function HudActions({ onPhone, onNext, onSkip, choiceOpen, badge }) {
  return (
    <div className="hud-actions">
      <button className="hud-round hud-skip" onClick={onSkip} disabled={choiceOpen} id="btn-skip7" aria-label="Sieben Tage vorspulen" title="7 Tage vorspulen">
        <Icon name="calendar" size={14} />
        <span className="num">+7</span>
      </button>
      <button className="hud-round hud-next" onClick={onNext} disabled={choiceOpen} id="fab-next" aria-label="Tag beenden">
        <Icon name="moon" size={18} />
        <span className="hud-round-label">Tag beenden</span>
      </button>
      <button className="hud-round hud-phone" onClick={onPhone} id="btn-phone" aria-label="Handy öffnen">
        <Icon name="phone" size={24} />
        {badge > 0 && <span className="nav-badge">{badge > 9 ? "9+" : badge}</span>}
        <span className="hud-round-label">Handy</span>
      </button>
    </div>
  );
}

export function Hud({ g, mission, dailies, focus, tracked, setTracked, onOpenGoal, onMissions, onPhone, onNext, onSkip, choiceOpen, badge, onCredit, flash, onStatus, onSkipBlocked, phoneOpen, life = null, onAge }) {
  const tap = useSecretTaps(onCredit);
  const p = g.player;
  const blocked = p.blockedUntil > g.day;
  return (
    <div className="hud" aria-label="Spielanzeige">
      {/* oben Mitte: Missions-Tracker (+ Lebensjahr-Knopf) */}
      <div className="hud-tc">
        <QuestTracker mission={mission} dailies={dailies} focus={focus} tracked={tracked} setTracked={setTracked} onOpenGoal={onOpenGoal} onMissions={onMissions} lifeSteps={mission.life ? [] : life?.steps || []} lifeTitle={life ? `Lebensjahr ${life.alter} · ${life.stage.name}` : ""} />
        <AgeButton life={life} onAge={onAge} />
      </div>
      <div className="hud-tl">
        <PlayerCard g={g} onOpen={onStatus} flash={flash} />
        <TestModeChip />
        {blocked && (
          <div className="hud-card hud-blocked" id="hud-blocked">
            <Icon name="bed" size={14} />
            <span className="min-w-0 flex-1">
              <b className="block truncate">{p.blockReason}</b>
              <span className="block hud-hint">bis {fmtDay(p.blockedUntil)}</span>
            </span>
            <button className="hud-mini-btn" onClick={onSkipBlocked}>
              Vorspulen
            </button>
          </div>
        )}
      </div>
      {!phoneOpen && <HudActions onPhone={onPhone} onNext={onNext} onSkip={onSkip} choiceOpen={choiceOpen} badge={badge} />}
      {!phoneOpen && (
        <button className="hud-credit" onClick={tap} id="hud-credit">
          Spieleentwickler: {D.DEVELOPER}
        </button>
      )}
    </div>
  );
}

// Testkonto (online): gut sichtbar unter der Spielerkarte, damit klar ist, dass der Admin zusieht
function TestModeChip() {
  const n = useSyncExternalStore(netState.sub, netState.get, netState.get);
  if (n.mode !== "online" || !n.testMode) return null;
  return (
    <div className="net-testmode" role="status" id="net-testmode" title="Der Admin sieht deinen Ort und deine Aktionen im Spiel. Nur Spieldaten.">
      <Icon name="eye" size={13} /> Testkonto · Admin sieht live zu
    </div>
  );
}
