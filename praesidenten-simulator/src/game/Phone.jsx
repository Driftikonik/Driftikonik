// =====================================================================
//  Ingame-Handy: alle Menüs des Spiels als Apps
//  Handy: Vollbild. PC/Tablet: Seitenleiste, die Stadt bleibt sichtbar.
//  Spieleentwickler: Niyadim
// =====================================================================
import { inSchool, inOberstufe } from "../school.js";
import React from "react";
import * as D from "../data.js";
import { fmtEUR, fmtDay } from "../util.js";
import { Icon, Btn, Card, Bar, useGame } from "../ui.jsx";
import { openBills, rankTitle, reqStatus, amtName, genderOfP } from "../engine.js";
import { LifeTab } from "../screens/Life.jsx";
import { AmtTab } from "../screens/Amt.jsx";
import { StaatTab } from "../screens/Staat.jsx";
import { WeltTab } from "../screens/Welt.jsx";
import { PostTab } from "../screens/Post.jsx";
import { KlippApp } from "./KlippApp.jsx";
import { NetworkApp, GarageApp, FamilyApp } from "./Apps.jsx";
import { OnlineApp, SupportApp } from "./OnlineApps.jsx";
import { WardrobeApp, PetApp, EmpireApp, MarketsApp, MediaApp, TrophyApp, ActionApp } from "../screens/Extras.jsx";
import { CHAPTERS, WORKPLACE } from "../missions.js";
import { useWorldStatus } from "./status.js";
import { useSecretTaps, TIER_RING } from "./Hud.jsx";
import * as L from "../world/layout.js";
import { appErlaubt, tabGesperrt } from "../agegate.js";
import { AgeLock } from "./AgeLock.jsx";

// Apps auf dem Startbildschirm: [id, Name, Icon, Farbe, tab, sub]
function appList(g) {
  const p = g.player;
  return [
    { id: "missionen", label: "Missionen", icon: "star", color: "#e7c463", tab: "missionen" },
    { id: "klipp", label: "Klipp", icon: "video", color: "#ff3b6b", tab: "klipp", badge: (g.social?.offers?.length || 0) + (g.social?.deal ? 1 : 0) },
    { id: "status", label: "Status", icon: "user", color: "#6f95e8", tab: "leben", sub: "uebersicht" },
    { id: "karriere", label: amtName(p), icon: (p.alter ?? 30) < 18 && p.rank === 0 ? "grad" : "briefcase", color: "#3fbcac", tab: "amt", badge: p.rank === 3 ? g.akten.length : p.rank === 2 ? g.tasks.length : 0 },
    { id: "bank", label: "Bank", icon: "wallet", color: "#d0645a", tab: "leben", sub: "finanzen", badge: openBills(g).length },
    { id: "boerse", label: "Börse", icon: "trending", color: "#2f9e6a", tab: "leben", sub: "boerse" },
    { id: "essen", label: "Essen", icon: "utensils", color: "#e3913b", tab: "leben", sub: "essen" },
    { id: "wohnen", label: "Wohnen", icon: "home", color: "#b98f6b", tab: "leben", sub: "wohnen" },
    { id: "kontakte", label: "Beziehung", icon: "heart", color: "#e06c9a", tab: "leben", sub: "beziehung" },
    { id: "freizeit", label: "Freizeit", icon: "smile", color: "#77b673", tab: "leben", sub: "freizeit" },
    { id: "akten", label: "Unterlagen", icon: "file", color: "#8a93a6", tab: "leben", sub: "unterlagen" },
    { id: "staat", label: "Staat", icon: "landmark", color: "#a97ee0", tab: "staat", badge: g.crises.length },
    { id: "mitspieler", label: "Mitspieler", icon: "users", color: "#4fa3d9", tab: "welt", sub: "mitspieler" },
    { id: "news", label: "News", icon: "megaphone", color: "#e0685c", tab: "welt", sub: "medien" },
    { id: "live", label: "Live", icon: "activity", color: "#56b97a", tab: "welt", sub: "live" },
    { id: "rangliste", label: "Rangliste", icon: "trophy", color: "#e6c14f", tab: "welt", sub: "rangliste" },
    { id: "post", label: "Post", icon: "mail", color: "#79a3f3", tab: "post", badge: g.mail.filter((m) => !m.read).length },
    { id: "netzwerk", label: "Netzwerk", icon: "share", color: "#c08a3e", tab: "netzwerk", badge: g.pending.filter((x) => x.ev === "netz_gefallen").length },
    { id: "garage", label: "Garage", icon: "car", color: "#5d7f9e", tab: "garage" },
    { id: "fahrschule", label: "Fahrschule", icon: "steer", color: "#e7a33c", tab: "leben", sub: "fahrschule" },
    ...(inSchool(p) || inOberstufe(p) ? [{ id: "schule", label: "Schule", icon: "grad", color: "#5c9be0", tab: "leben", sub: "bildung" }] : []),
    { id: "kleidung", label: "Kleidung", icon: "shirt", color: "#c8453a", tab: "kleidung" },
    { id: "haustier", label: "Haustier", icon: "paw", color: "#b98f6b", tab: "haustier" },
    { id: "imperium", label: "Imperium", icon: "building", color: "#2f5fa8", tab: "imperium" },
    { id: "maerkte", label: "Märkte", icon: "gavel", color: "#8a6d3b", tab: "maerkte" },
    { id: "bote", label: "Bote & FM", icon: "music", color: "#5a6b7f", tab: "bote" },
    { id: "erfolge", label: "Erfolge", icon: "trophy", color: "#e7c463", tab: "erfolge", badge: 0 },
    { id: "action", label: "Action", icon: "shield", color: "#d0464a", tab: "action", badge: (p.wanted || 0) + (p.jail ? 1 : 0) },
    { id: "familie", label: "Familie", icon: "crown", color: "#b56fd1", tab: "familie" },
    { id: "online", label: "Online", icon: "wifi", color: "#2fa0c8", tab: "online" },
    { id: "support", label: "Support", icon: "chat", color: "#7a8699", tab: "support" },
  ].filter((a) => appErlaubt(p, a.id)); // Kinder sehen keine Erwachsenen-Apps (Bericht 1.8.8, T1-08)
}
const TITLES = { kleidung: "Kleiderschrank", haustier: "Haustier", imperium: "Imperium", maerkte: "Flohmarkt · Pfandhaus · Auktionen", bote: "Kesselbacher Bote · Kesselbach FM", erfolge: "Erfolge", action: "Action", leben: "Leben", amt: null, staat: "Staat", welt: "Welt", post: "Post", missionen: "Missionen", klipp: "Klipp", netzwerk: "Netzwerk", garage: "Garage", familie: "Familie & Dynastie", online: "Online-Modus", support: "Support" };
const DOCK = [
  ["stadt", "Stadt", "globe"],
  ["leben", "Leben", "home"],
  ["amt", null, "briefcase"],
  ["staat", "Staat", "landmark"],
  ["welt", "Welt", "users"],
  ["post", "Post", "mail"],
];

function MissionsApp({ mission, dailies, onTrack, tracked }) {
  const { g } = useGame();
  const p = g.player;
  return (
    <div className="stack">
      <Card title={`Kapitel ${mission.chapter}: ${mission.title}`} icon="star" accent>
        <p className="text-[13.5px] text-mute mb-3">{mission.intro}</p>
        <div className="flex items-center gap-2 mb-3">
          <Bar value={mission.progress} max={Math.max(1, mission.total)} toneName="acc" h={6} className="flex-1" />
          <span className="num text-[12.5px] text-mute">
            {mission.progress}/{mission.total}
          </span>
        </div>
        <div className="grid gap-1.5">
          {mission.steps.map((s) => {
            const on = tracked === "main:" + s.id;
            return (
              <div key={s.id} className={`mstep ${s.done ? "done" : ""} ${on ? "on" : ""}`}>
                <span className="mstep-check">{s.done ? <Icon name="check" size={13} /> : s.passive ? <Icon name="clock" size={12} /> : null}</span>
                <span className="flex-1 min-w-0">
                  <b className="block text-[14px]">{s.text}</b>
                  {!s.done && (
                    <span className="block text-[12px] text-mute">
                      {s.hint}
                      {s.target ? ` · Ort: ${L.byId[s.target]?.name || ""}` : ""}
                    </span>
                  )}
                </span>
                {!s.done && s.target && (
                  <button className="hud-mini-btn" onClick={() => onTrack("main:" + s.id)} id={`track-${s.id}`}>
                    {on ? "Verfolgt" : "Verfolgen"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      {dailies.length > 0 && (
        <Card title="Heute" icon="bell" sub={fmtDay(g.day)}>
          <div className="grid gap-1.5">
            {dailies.map((d) => (
              <div key={d.id} className={`mstep tn-${d.tone} ${tracked === "daily:" + d.id ? "on" : ""}`}>
                <span className="mstep-check">
                  <Icon name={d.icon} size={12} />
                </span>
                <span className="flex-1 min-w-0 text-[13.5px]">{d.text}</span>
                {d.target && (
                  <button className="hud-mini-btn" onClick={() => onTrack("daily:" + d.id)}>
                    {tracked === "daily:" + d.id ? "Verfolgt" : "Verfolgen"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
      <Card title="Karriereleiter" icon="trophy">
        <div className="career-wrap">
          <div className="career-list">
            {D.RANKS.map((r, i) => (
              <div key={r.id} className={`career-row ${i < p.rank ? "done" : i === p.rank ? "now" : ""}`} style={{ "--ring": TIER_RING[r.tier] }}>
                <span className="career-num num">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <b className="block text-[13.5px]">{D.rankName(i, genderOfP(p))}</b>
                  <span className="block text-[11.5px] text-mute truncate">
                    Kapitel {i + 1}: {CHAPTERS[i].title} · Arbeitsort: {L.byId[WORKPLACE[i]]?.name}
                  </span>
                </span>
                {i === p.rank && <span className="career-now">Jetzt</span>}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}

function Home({ g, mission, focus, onApp, onTrackFocus, settings, setSettings, onSave, onSettings, onPause }) {
  const apps = appList(g);
  const tf = D.TIMEFLOW[settings.timeflow];
  return (
    <div className="phone-home">
      <button className="phone-widget" onClick={() => onApp({ tab: "missionen" })} id="phone-mission">
        <span className="hud-eyebrow">
          Kapitel {mission.chapter} · {mission.title}
        </span>
        <b className="block text-[15px] leading-snug mt-0.5">{focus ? focus.text : "Alle Ziele erfüllt"}</b>
        <span className="block text-[12px] text-mute mt-1">{focus?.target ? `Ziel: ${L.byId[focus.target]?.name} · goldene Säule in der Stadt` : "Tag beenden, um weiterzukommen"}</span>
        <Bar value={mission.progress} max={Math.max(1, mission.total)} toneName="acc" h={4} className="mt-2" />
      </button>
      <div className="app-grid">
        {apps.map((a) => (
          <button key={a.id} className="app-ico" onClick={() => onApp(a)} id={`app-${a.id}`}>
            <span className="app-ico-img" style={{ "--app": a.color }}>
              <Icon name={a.icon} size={22} />
              {a.badge > 0 && <span className="nav-badge">{a.badge > 9 ? "9+" : a.badge}</span>}
            </span>
            <span className="app-ico-label">{a.label}</span>
          </button>
        ))}
      </div>
      <div className="phone-quick">
        <button className={`phone-q ${settings.timeflow ? "on" : ""}`} onClick={() => setSettings((s) => ({ ...s, timeflow: (s.timeflow + 1) % D.TIMEFLOW.length }))} id="btn-timeflow" aria-label={`Zeitfluss: ${tf.name}`}>
          <Icon name={settings.timeflow ? "play" : "pause"} size={16} />
          <span>Zeitfluss: {tf.name}</span>
        </button>
        <button className="phone-q" onClick={onSave} id="phone-save">
          <Icon name="check" size={16} />
          <span>Speichern</span>
        </button>
        <button className="phone-q" onClick={onSettings} id="phone-settings">
          <Icon name="settings" size={16} />
          <span>Einstellungen</span>
        </button>
        <button className="phone-q" onClick={onPause} id="phone-pause">
          <Icon name="menu" size={16} />
          <span>Spielmenü</span>
        </button>
      </div>
    </div>
  );
}

export function Phone({ open, app, onApp, onHome, onClose, mission, dailies, focus, tracked, onTrack, onNext, onSkip, choiceOpen, onCredit, onSave, onSettings, onPause, flash }) {
  const ctx = useGame();
  const { g, settings, setSettings, sub, setSub } = ctx;
  const ws = useWorldStatus();
  const tap = useSecretTaps(onCredit);
  if (!open) return null;
  const p = g.player;
  const title = app ? (app === "amt" ? amtName(p) : TITLES[app]) : `Hallo, ${p.vorname}`;
  // Auch über andere Wege (Gebäude, Hinweise) keine App, für die die Figur zu jung ist
  const zuJung = app ? tabGesperrt(p, app) : null;
  const badges = { leben: openBills(g).length, amt: p.rank === 3 ? g.akten.length : p.rank === 2 ? g.tasks.length : 0, staat: g.crises.length, post: g.mail.filter((m) => !m.read).length };
  return (
    <aside className="phone phone-open" role="dialog" aria-label="Handy" id="phone">
      <div className="phone-status num">
        <span>{ws.clock || "07:00"}</span>
        <span className="phone-notch" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <Icon name="activity" size={11} /> KesselNet 5G
        </span>
      </div>
      <div className="phone-head">
        {app ? (
          <button className="phone-back" onClick={onHome} id="phone-back" aria-label="Zurück zu den Apps">
            <Icon name="left" size={18} />
          </button>
        ) : (
          <span className="phone-ava" style={{ "--ring": TIER_RING[D.RANKS[p.rank].tier] }}>
            {(p.vorname[0] + p.nachname[0]).toUpperCase()}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <b className="block truncate phone-title">{title}</b>
          <span className="block text-[11.5px] text-mute truncate">
            {rankTitle(g, p)} · {fmtEUR(p.money)}
          </span>
        </div>
        <button className="phone-x" onClick={onClose} id="phone-close" aria-label="Handy schließen">
          <Icon name="x" size={18} />
        </button>
      </div>
      <div className="phone-body" id="main">
        {!app && <Home g={g} mission={mission} focus={focus} onApp={onApp} settings={settings} setSettings={setSettings} onSave={onSave} onSettings={onSettings} onPause={onPause} />}
        {app === "missionen" && <MissionsApp mission={mission} dailies={dailies} onTrack={onTrack} tracked={tracked} />}
        {app === "leben" && <LifeTab />}
        {app === "amt" && <AmtTab />}
        {app === "staat" && <StaatTab />}
        {app === "welt" && <WeltTab />}
        {app === "post" && <PostTab />}
        {zuJung != null && <AgeLock min={zuJung} />}
        {app === "klipp" && zuJung == null && <KlippApp />}
        {app === "netzwerk" && <NetworkApp />}
        {app === "garage" && zuJung == null && <GarageApp />}
        {app === "familie" && <FamilyApp />}
        {app === "online" && <OnlineApp />}
        {app === "support" && <SupportApp />}
        {app === "kleidung" && <div className="stack"><WardrobeApp /></div>}
        {app === "haustier" && <div className="stack"><PetApp /></div>}
        {app === "imperium" && zuJung == null && <div className="stack"><EmpireApp /></div>}
        {app === "maerkte" && zuJung == null && <div className="stack"><MarketsApp /></div>}
        {app === "bote" && <div className="stack"><MediaApp /></div>}
        {app === "erfolge" && <div className="stack"><TrophyApp /></div>}
        {app === "action" && zuJung == null && <div className="stack"><ActionApp /></div>}
        {app && (
          <footer className="credits-foot">
            {D.GAME_TITLE} · Spieleentwickler: <b>{D.DEVELOPER}</b> · v{D.VERSION}
          </footer>
        )}
      </div>
      <div className="phone-day">
        <span className="phone-date" key={"d" + g.day}>
          <Icon name="calendar" size={14} />
          <span className="num truncate dock-pulse">{fmtDay(g.day)}</span>
          {/* im Querformat entfällt die Statuszeile: Uhrzeit hier */}
          <span className="phone-day-clock num">{ws.clock || "07:00"}</span>
          {flash && Math.abs(flash.dm) >= 1 && Date.now() - flash.id < 2500 && (
            <span key={flash.id} className={`dock-flash num ${flash.dm < 0 ? "bad" : "good"}`}>
              {flash.dm > 0 ? "+" : "−"}
              {fmtEUR(Math.abs(flash.dm))}
            </span>
          )}
        </span>
        <button className="dock-skip" onClick={onSkip} disabled={choiceOpen} id="btn-skip7" aria-label="Sieben Tage vorspulen">
          <Icon name="calendar" size={14} /> +7
        </button>
        <button className="dock-next" onClick={onNext} disabled={choiceOpen} id="fab-next">
          <Icon name="moon" size={16} /> Tag beenden
        </button>
      </div>
      <nav className="phone-dock" aria-label="Apps">
        {DOCK.map(([id, label, icon]) => (
          <button key={id} className={`nav-item ${app === id || (!app && id === "stadt" && false) ? "on" : ""}`} onClick={() => (id === "stadt" ? onClose() : onApp({ tab: id }))} id={`nav-${id}`} aria-current={app === id ? "page" : undefined}>
            <span className="relative">
              <Icon name={icon} size={19} />
              {badges[id] ? <span className="nav-badge">{badges[id] > 9 ? "9+" : badges[id]}</span> : null}
            </span>
            <span className="nav-label">{label || amtName(p)}</span>
          </button>
        ))}
      </nav>
      <button className="nav-credit" onClick={tap}>
        Spieleentwickler: {D.DEVELOPER}
      </button>
    </aside>
  );
}
