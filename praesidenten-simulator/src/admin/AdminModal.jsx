// =====================================================================
//  Admin-Konsole: eigenständiges Vollbild-Overlay, außerhalb des Spielfelds
//  in einen eigenen DOM-Knoten (#admin-root) gerendert.
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import * as D from "../data.js";
import { fmtDay } from "../util.js";
import { useGame, Icon } from "../ui.jsx";
import { everyone, fullName, person } from "../engine.js";
import { adminWarn } from "./adminApi.js";
import { QuickControl } from "./QuickControl.jsx";
import { Inspector } from "./Inspector.jsx";
import { NumSlider } from "./controls.jsx";

const TABS = [
  ["schnell", "Schnellsteuerung", "zap"],
  ["inspektor", "Spieler-Inspektor", "eye"],
  ["warnung", "Rotes Warnsystem", "alert"],
  ["log", "Protokoll", "file"],
  ["live", "Live-Werkzeuge (10)", "radar"],
];

function useAdminRoot() {
  return useMemo(() => {
    let el = document.getElementById("admin-root");
    if (!el) {
      el = document.createElement("div");
      el.id = "admin-root";
      document.body.appendChild(el);
    }
    return el;
  }, []);
}

export function AdminModal({ onClose, onLogout, nextDay, onLive }) {
  const host = useAdminRoot();
  const { g, saveNow, lastSave } = useGame();
  const [tab, setTab] = useState("schnell");
  return createPortal(
    <div className="admin" role="dialog" aria-modal="true" aria-label="Admin-Konsole">
      <div className="admin-top">
        <span className="admin-logo">
          <Icon name="terminal" size={16} /> ADMIN · CONTROL-CENTER
        </span>
        <span className="admin-live">
          <span className="live-dot red" /> LIVE · Tag {g.day} · {fmtDay(g.day)}
        </span>
        <span className="flex-1" />
        <button className="admin-btn" onClick={saveNow} id="admin-save" title={lastSave ? `Zuletzt gespeichert ${new Date(lastSave).toLocaleTimeString("de-DE")}` : "Speichern"}>
          <Icon name="check" size={13} /> Speichern
        </button>
        <button className="admin-btn" onClick={onLogout} id="admin-logout">
          Abmelden
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Konsole schließen" id="admin-close">
          <Icon name="x" />
        </button>
      </div>
      <div className="admin-tabs" role="tablist">
        {TABS.map(([id, l, i]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`admin-tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)} id={`admin-tab-${id}`}>
            <Icon name={i} size={14} /> {l}
          </button>
        ))}
      </div>
      <div className="admin-body">
        {tab === "schnell" && <QuickControl nextDay={nextDay} />}
        {tab === "inspektor" && <Inspector />}
        {tab === "warnung" && <Warnsystem />}
        {tab === "log" && <AdminLogView />}
        {tab === "live" && (
          <div className="admin-detail adm-narrow">
            <div className="admin-card">
              <div className="admin-h">LIVE-WERKZEUGE ÜBER DER LAUFENDEN STADT</div>
              <p className="adm-note">Ghost-Modus · Breaking News · Admin-Polizei (Radar, Zuschauerkamera, rote Warnung, Freeze, Kick, Bann) · Belohnungen · Teleport · Anti-Cheat · Wetter & Ereignisse · Klipp-Zensur & Trends · Support-Chat · Wartungsmodus. Offline wirken sie auf die KI-Mitspieler, online über Supabase auf alle Spieler.</p>
              <button className="admin-send" onClick={onLive} id="admin-open-live">
                <Icon name="radar" size={16} /> LIVE-LEISTE ÖFFNEN
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    host
  );
}

function Warnsystem() {
  const { g, run, toast, sfx } = useGame();
  const [target, setTarget] = useState("all");
  const [text, setText] = useState(D.ADMIN_PRESETS[0]);
  const [stress, setStress] = useState(15);
  const [ans, setAns] = useState(5);
  const sent = (g.adminLog || []).filter((l) => l.text.startsWith("Warnung"));
  const send = () => {
    if (!text.trim()) return;
    run((d) => adminWarn(d, target, text.trim(), stress, ans));
    sfx("alarm");
    toast({ title: "Warnung gesendet", msg: `An ${target === "all" ? "alle 11 Spieler" : fullName(person(g, target))}.`, tone: "bad" });
  };
  return (
    <div className="admin-detail adm-narrow">
      <div className="admin-card">
        <div className="admin-h">ROTE SYSTEM-WARNUNG SENDEN</div>
        <label className="field" htmlFor="warn-target">
          <span className="text-[12px] opacity-75">Empfänger</span>
          <select id="warn-target" className="admin-input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="all">ALLE SPIELER GLEICHZEITIG</option>
            {everyone(g).map((x) => (
              <option key={x.id} value={x.id}>
                {fullName(x)}
                {x.isPlayer ? " (du)" : ""} · {D.RANKS[x.rank].short}
              </option>
            ))}
          </select>
        </label>
        <div className="adm-btnrow mt-2">
          {D.ADMIN_PRESETS.map((t) => (
            <button key={t} className="admin-btn text-left" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
        <label className="field mt-2" htmlFor="admin-msg">
          <span className="text-[12px] opacity-75">Nachricht</span>
          <textarea id="admin-msg" className="admin-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={240} />
        </label>
        <NumSlider id="warn-stress" label="Stress +" min={0} max={50} value={stress} onCommit={(v) => setStress(Math.max(0, Math.min(50, Math.round(v))))} />
        <NumSlider id="warn-ans" label="Ansehen −" min={0} max={30} value={ans} onCommit={(v) => setAns(Math.max(0, Math.min(30, Math.round(v))))} />
        <p className="adm-note">Zusätzlich sinkt die Psyche um ein Viertel des Stresswerts. Mitspieler reagieren panisch: Sie löschen Beweise, rufen die Hotline an oder bekommen eine Panikattacke.</p>
        <button className="admin-send" onClick={send} id="admin-send">
          <Icon name="send" size={16} /> WARNUNG SENDEN
        </button>
      </div>
      <div className="admin-card">
        <div className="admin-h">GESENDET ({sent.length})</div>
        {sent.length ? (
          sent.map((l) => (
            <div key={l.id} className="adm-logline">
              T{l.day} · {l.text}
            </div>
          ))
        ) : (
          <div className="text-[12px] opacity-60">Noch keine Warnungen gesendet.</div>
        )}
      </div>
    </div>
  );
}

function AdminLogView() {
  const { g } = useGame();
  const list = g.adminLog || [];
  return (
    <div className="admin-detail adm-narrow">
      <div className="admin-card">
        <div className="admin-h">EINGRIFFE ({list.length})</div>
        {list.length ? (
          list.map((l) => (
            <div key={l.id} className="adm-logline num">
              [{new Date(l.t).toLocaleTimeString("de-DE")}] T{l.day} · {l.text}
            </div>
          ))
        ) : (
          <div className="text-[12px] opacity-60">Keine Eingriffe.</div>
        )}
      </div>
    </div>
  );
}
