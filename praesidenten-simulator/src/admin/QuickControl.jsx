// Schnellsteuerung: die wichtigsten Spielwerte live per Regler oder Zahl ändern.
import React, { useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay } from "../util.js";
import { useGame, Icon } from "../ui.jsx";
import { fullName, rankTitle } from "../engine.js";
import { PLAYER_QUICK, NATION_FIELDS, EVENT_IDS, adminSet, adminMoney, adminRank, adminNation, adminLock, adminCrisis, adminEndCrisis, adminEvent, adminCityCash } from "./adminApi.js";
import { NumSlider, Section } from "./controls.jsx";

export function QuickControl({ nextDay }) {
  const { g, run, settings, setSettings, saveNow, lastSave } = useGame();
  const [ev, setEv] = useState("random");
  const p = g.player;
  const n = g.nation;
  const locks = g.adminLocks || {};
  const active = new Set(g.crises.map((c) => c.type));
  return (
    <div className="adm-cols">
      <Section title="DEIN SPIELER" right={<span className="adm-sub">{rankTitle(g, p)}</span>} id="adm-player">
        <div className="adm-who">
          <b>{fullName(p)}</b>
          <span className="num">{fmtEUR(p.money, true)}</span>
        </div>
        <div className="adm-btnrow">
          {[1000, 10000, 100000, -1000, -10000].map((v) => (
            <button key={v} className="admin-btn" onClick={() => run((d) => adminMoney(d, "p", v))}>
              {v > 0 ? "+" : "−"}
              {fmtEUR(Math.abs(v))}
            </button>
          ))}
        </div>
        {PLAYER_QUICK.map((f) => (
          <NumSlider key={f.key} id={`q-${f.key}`} label={f.label} unit={f.unit} min={f.min} max={f.max} step={f.step} digits={f.digits || 0} value={p[f.key]} onCommit={(v) => run((d) => adminSet(d, "p", f.key, v))} />
        ))}
        <label className="ctl" htmlFor="q-rank">
          <span className="ctl-l">Rang</span>
          <select id="q-rank" className="admin-input" value={p.rank} onChange={(e) => run((d) => adminRank(d, "p", Number(e.target.value)))}>
            {D.RANKS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id + 1}. {r.name}
              </option>
            ))}
          </select>
        </label>
      </Section>

      <Section title="STAAT" right={<span className="adm-sub"><Icon name="lock" size={11} /> = fixiert</span>} id="adm-nation">
        <p className="adm-note">Ohne Fixierung entwickeln sich die Werte ab dem nächsten Tag wieder nach der Spiellogik weiter. Fixierte Werte bleiben, bis du sie löst.</p>
        {NATION_FIELDS.map((f) => (
          <NumSlider
            key={f.key}
            id={`n-${f.key}`}
            label={f.label}
            unit={f.unit}
            min={f.min}
            max={f.max}
            step={f.step}
            digits={f.digits}
            value={n[f.key]}
            locked={f.key in locks}
            onLock={() => run((d) => adminLock(d, f.key, !(f.key in (d.adminLocks || {}))))}
            onCommit={(v) => run((d) => adminNation(d, f.key, v))}
          />
        ))}
        <NumSlider id="n-stadtkasse" label="Stadtkasse Kesselbach" unit="Mio. €" min={0} max={50} step={0.5} digits={1} value={g.city.kasse} onCommit={(v) => run((d) => adminCityCash(d, v))} />
      </Section>

      <Section title="KRISEN UND EREIGNISSE" id="adm-crises">
        <div className="adm-grid2">
          {Object.entries(D.CRISES).map(([k, c]) => (
            <button key={k} className={`admin-btn adm-crisis ${active.has(k) ? "on" : ""}`} disabled={active.has(k)} onClick={() => run((d) => adminCrisis(d, k))} id={`adm-crisis-${k}`}>
              {active.has(k) ? "● " : "+ "}
              {c.name}
            </button>
          ))}
        </div>
        {g.crises.length > 0 && (
          <div className="adm-list">
            {g.crises.map((c) => (
              <div key={c.id} className="adm-li">
                <span>
                  {D.CRISES[c.type].name} <span className="opacity-60">· seit T{c.start}</span>
                </span>
                <button className="admin-btn" onClick={() => run((d) => adminEndCrisis(d, c.id))}>
                  Beenden
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-1.5 mt-3">
          <select className="admin-input flex-1" value={ev} onChange={(e) => setEv(e.target.value)} id="adm-event" aria-label="Ereignis auswählen">
            <option value="random">Zufallsereignis (passend)</option>
            {EVENT_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <button className="admin-btn" onClick={() => run((d) => adminEvent(d, ev))}>
            Auslösen
          </button>
        </div>
      </Section>

      <Section title="ZEIT" right={<span className="adm-sub num">Tag {g.day} · {fmtDay(g.day)}</span>} id="adm-time">
        <div className="adm-btnrow">
          {[1, 7, 30].map((d) => (
            <button key={d} className="admin-btn adm-big" onClick={() => nextDay(d)} id={`adm-skip-${d}`}>
              +{d} {d === 1 ? "Tag" : "Tage"}
            </button>
          ))}
        </div>
        <p className="adm-note">Vorspulen hält an, wenn eine Entscheidung ansteht (sie erscheint nach dem Schließen der Konsole).</p>
        <div className="adm-btnrow">
          {D.TIMEFLOW.map((t) => (
            <button key={t.id} className={`admin-btn ${settings.timeflow === t.id ? "on" : ""}`} onClick={() => setSettings((s) => ({ ...s, timeflow: t.id }))}>
              {t.name}
            </button>
          ))}
        </div>
      </Section>

      <Section title="SPEICHERN" id="adm-save">
        <p className="adm-note">Jede Änderung wirkt sofort und wird automatisch gespeichert. Mit dem Knopf schreibst du den Stand zusätzlich sofort auf das Gerät.</p>
        <button
          className="admin-send"
          id="adm-save-now"
          onClick={() => {
            saveNow();
          }}
        >
          <Icon name="check" size={16} /> JETZT SPEICHERN
        </button>
        <p className="adm-note num mt-2">{lastSave ? `Zuletzt gespeichert: ${new Date(lastSave).toLocaleTimeString("de-DE")}` : "Noch nicht gespeichert."}</p>
      </Section>
    </div>
  );
}
