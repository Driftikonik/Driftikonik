// =====================================================================
//  Laptop in der eigenen Wohnung
//  Sperrbildschirm mit Benutzerkonto und Passwort, danach Desktop mit
//  Posteingang, Online-Banking, Jobcenter-Portal, Klipp-Studio, Jobbörse.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtDay, fmtEUR } from "../util.js";
import { useGame, Icon, Btn, ActionBtn, Card } from "../ui.jsx";
import { PostTab } from "../screens/Post.jsx";
import { LifeTab } from "../screens/Life.jsx";
import { AmtTab } from "../screens/Amt.jsx";
import { KlippApp } from "./KlippApp.jsx";
import { laptopUser, laptopPassword } from "../laptop.js";
import { useWorldStatus } from "./status.js";
import { appErlaubt } from "../agegate.js";

const APPS = [
  { id: "mail", name: "Posteingang", icon: "mail", color: "#4f8fff" },
  { id: "bank", name: "Online-Banking", icon: "wallet", color: "#d0645a" },
  { id: "jobcenter", name: "Jobcenter-Portal", icon: "file", color: "#3fbcac" },
  { id: "klipp", name: "Klipp Studio", icon: "video", color: "#ff3b6b" },
  { id: "jobs", name: "Jobbörse", icon: "briefcase", color: "#e3913b" },
];

import { JobsPanel } from "../screens/Career.jsx";

export function Laptop({ open, onClose }) {
  const ctx = useGame();
  const { g, run, sfx, openForm, setSub } = ctx;
  const ws = useWorldStatus();
  const L = g.laptop || { password: laptopPassword(g), remember: false, logins: 0 };
  const [unlocked, setUnlocked] = useState(false);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(0);
  const [hint, setHint] = useState(false);
  const [remember, setRemember] = useState(!!L.remember);
  const [app, setApp] = useState(null);
  const wrong = useRef({ n: 0, until: 0 });
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setUnlocked(false);
    setApp(null);
    setErr("");
    setHint(false);
    setPw(L.remember ? L.password : "");
    setTimeout(() => inputRef.current?.focus(), 80);
  }, [open]);
  if (!open) return null;
  const p = g.player;
  // Kinder sehen kein Online-Banking und kein Klipp Studio (Altersgrenzen aus agegate.js)
  const apps = APPS.filter((x) => appErlaubt(p, x.id));

  const login = (e) => {
    e?.preventDefault();
    if (wrong.current.until > Date.now()) {
      setErr(`Zu viele Fehlversuche. Bitte ${Math.ceil((wrong.current.until - Date.now()) / 1000)} Sekunden warten.`);
      return;
    }
    if (pw === L.password) {
      wrong.current.n = 0;
      setErr("");
      setUnlocked(true);
      sfx?.("success");
      run((d) => {
        d.laptop = { ...(d.laptop || { password: L.password }), logins: (d.laptop?.logins || 0) + 1, remember };
      });
    } else {
      wrong.current.n++;
      setShake((n) => n + 1);
      sfx?.("fail");
      if (wrong.current.n >= 3) {
        wrong.current.until = Date.now() + 30000;
        wrong.current.n = 0;
        setErr("Falsches Passwort. Der Laptop ist für 30 Sekunden gesperrt.");
      } else setErr(pw.toLowerCase() === L.password.toLowerCase() ? "Falsches Passwort – achte auf Groß- und Kleinschreibung." : "Falsches Passwort. Bitte erneut versuchen.");
    }
  };
  const openApp = (id) => {
    if (id === "bank") setSub("leben", "finanzen");
    setApp(id);
  };

  return (
    <div className="laptop-back" id="laptop" role="dialog" aria-label="Laptop">
      <div className="laptop">
        <div className="laptop-screen">
          {!unlocked ? (
            <form className="lp-lock" onSubmit={login} id="laptop-lock">
              <div className="lp-lock-clock">
                <b className="num">{ws.clock || "07:00"}</b>
                <span>{fmtDay(g.day)}</span>
              </div>
              <div className="lp-lock-user">
                <span className="lp-lock-ava">{(p.vorname[0] + p.nachname[0]).toUpperCase()}</span>
                <b className="lp-lock-name">
                  {p.vorname} {p.nachname}
                </b>
                <span className="lp-lock-acc num">{laptopUser(g)}@kesselnet.de</span>
                <div className={`lp-lock-field ${shake ? "shake" : ""}`} key={shake}>
                  <input
                    ref={inputRef}
                    id="laptop-pw"
                    type={show ? "text" : "password"}
                    value={pw}
                    onChange={(e) => {
                      setPw(e.target.value);
                      setErr("");
                    }}
                    placeholder="Passwort"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label="Passwort"
                  />
                  <button type="button" className="lp-lock-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "Passwort verbergen" : "Passwort anzeigen"}>
                    <Icon name="eye" size={16} />
                  </button>
                  <button type="submit" className="lp-lock-go" id="laptop-login" aria-label="Anmelden">
                    <Icon name="right" size={18} />
                  </button>
                </div>
                {err && (
                  <p className="lp-lock-err" role="alert" id="laptop-err">
                    {err}
                  </p>
                )}
                <label className="lp-lock-remember">
                  <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Passwort auf diesem Gerät merken
                </label>
                <button type="button" className="lp-lock-forgot" onClick={() => setHint((h) => !h)} id="laptop-forgot">
                  Passwort vergessen?
                </button>
                {hint && <p className="lp-lock-hint">Tipp: „Kesselbach“ und dein Geburtsjahr, ohne Leerzeichen. Du findest es auch im Handy unter Status → Unterlagen.</p>}
              </div>
              <button type="button" className="lp-lock-close" onClick={onClose} id="laptop-close-lock">
                Laptop zuklappen
              </button>
            </form>
          ) : (
            <div className="desk" id="laptop-desktop">
              {!app ? (
                <div className="desk-icons">
                  <p className="desk-hello">
                    Willkommen zurück, {p.vorname}! · Kontostand <b className="num">{fmtEUR(p.money)}</b>
                  </p>
                  <div className="desk-grid">
                    {apps.map((a) => (
                      <button key={a.id} className="desk-app" onClick={() => openApp(a.id)} id={`laptop-app-${a.id}`}>
                        <span className="desk-app-ico" style={{ "--app": a.color }}>
                          <Icon name={a.icon} size={24} />
                        </span>
                        <span>{a.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="win">
                  <div className="win-bar">
                    <span className="win-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <b>{APPS.find((a) => a.id === app).name}</b>
                    <button className="win-x" onClick={() => setApp(null)} id="laptop-app-close" aria-label="Fenster schließen">
                      <Icon name="x" size={15} />
                    </button>
                  </div>
                  <div className="win-body">
                    {app === "mail" && <PostTab />}
                    {app === "bank" && appErlaubt(p, "bank") && <LifeTab />}
                    {app === "klipp" && appErlaubt(p, "klipp") && <KlippApp />}
                    {app === "jobcenter" && (
                      <div className="stack">
                        {(g.player.alter ?? 30) < 18 ? (
                          <Card title="Jobcenter-Portal" icon="file" accent>
                            <p className="text-[13px] text-mute" id="laptop-bg-minor">Einen eigenen Bürgergeld-Antrag kannst du erst ab 18 stellen. Bis dahin gehörst du zur Bedarfsgemeinschaft deiner Eltern – sie kümmern sich um Wohnung, Essen und Kleidung.</p>
                          </Card>
                        ) : (
                          <Card title="Bürgergeld online beantragen" icon="file" accent>
                            <p className="text-[13px] text-mute mb-2">Antrag, Anlagen und Nachweise – digital wie am Schalter 1.</p>
                            <Btn onClick={openForm} id="laptop-bgform">
                              <Icon name="file" /> Antrag ausfüllen
                            </Btn>
                          </Card>
                        )}
                        <AmtTab />
                      </div>
                    )}
                    {app === "jobs" && (
                      <div className="stack">
                        <JobsPanel />
                        <Card title="Weitere Wege (Rathaus-Laufbahn)" icon="briefcase">
                          <div className="grid gap-1.5">
                            <ActionBtn id="minijob_suchen" icon="right" compact />
                            <ActionBtn id="bewerbung" icon="right" compact />
                            <ActionBtn id="bewerbung_sb" icon="right" compact />
                          </div>
                        </Card>
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="taskbar">
                <span className="tb-start" aria-hidden="true">
                  <Icon name="home" size={15} />
                </span>
                {apps.map((a) => (
                  <button key={a.id} className={`tb-app ${app === a.id ? "on" : ""}`} onClick={() => openApp(a.id)} aria-label={a.name} title={a.name}>
                    <Icon name={a.icon} size={15} />
                  </button>
                ))}
                <span className="flex-1" />
                <span className="tb-clock num">{ws.clock || "07:00"}</span>
                <button className="tb-btn" onClick={() => setUnlocked(false)} id="laptop-lockbtn" title="Sperren" aria-label="Sperren">
                  <Icon name="lock" size={14} />
                </button>
                <button className="tb-btn" onClick={onClose} id="laptop-close" title="Laptop zuklappen" aria-label="Laptop zuklappen">
                  <Icon name="x" size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="laptop-base" aria-hidden="true">
          <span>{D.DEVELOPER} Book</span>
        </div>
      </div>
    </div>
  );
}
