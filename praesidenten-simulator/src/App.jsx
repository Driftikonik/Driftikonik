// =====================================================================
//  Präsidenten-Simulator · App-Schale
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as D from "./data.js";
import { fmtEUR, fmtNum, fmtDay, fmtLong, weekday } from "./util.js";
import { newGame, endDay, skipDays, liveTick, resolvePending, resolveQuiz, rankTitle, fullName, openBills } from "./engine.js";
import { doAction, actionInfo } from "./actions.js";
import { GameCtx, Icon, Bar, tone, Delta, Modal, Btn } from "./ui.jsx";
import { sfx as playSfx, configureSound, unlockAudio, vibrate, loadAssets, playMusic } from "./sound.js";
import { TitleScreen, CreditsModal, SettingsModal } from "./screens/Title.jsx";
import { CreateScreen } from "./screens/Create.jsx";
import { LifeTab } from "./screens/Life.jsx";
import { AmtTab } from "./screens/Amt.jsx";
import { StaatTab } from "./screens/Staat.jsx";
import { WeltTab } from "./screens/Welt.jsx";
import { PostTab, LetterModal } from "./screens/Post.jsx";
import { BgForm } from "./screens/BgForm.jsx";
import { AdminLogin, AdminPanel } from "./screens/Admin.jsx";
import { PendingModal, AlertOverlay } from "./screens/Overlays.jsx";

const SAVE_KEY = "praesim-save-v3";
const SET_KEY = "praesim-settings-v1";
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k));
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      /* Speicher nicht verfügbar */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(k);
    } catch (e) {
      /* egal */
    }
  },
};
const DEFAULT_SETTINGS = { sound: true, volume: 0.6, music: true, haptics: true, timeflow: 0, bigText: false };

export default function App({ initial }) {
  const saved = useMemo(() => {
    const s = initial?.game || store.get(SAVE_KEY);
    return s && s.v === 3 ? s : null;
  }, []);
  const [g, setG] = useState(saved);
  const gref = useRef(saved);
  const [screen, setScreen] = useState(initial?.screen === "game" && saved ? "game" : "title");
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...(store.get(SET_KEY) || {}) }));
  const [tab, setTab] = useState(initial?.tab || "leben");
  const [toasts, setToasts] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [letter, setLetter] = useState(null);
  const [menu, setMenu] = useState(false);
  const [credits, setCredits] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminLogin, setAdminLogin] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [sub, setSubState] = useState({});
  const setSub = useCallback((t, v) => setSubState((s) => ({ ...s, [t]: v })), []);

  // Hot-Reload-Snapshot für offene Artefakte
  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => ({ game: gref.current, screen, tab }));
  });

  useEffect(() => {
    configureSound(settings);
    store.set(SET_KEY, settings);
    document.documentElement.dataset.big = settings.bigText ? "1" : "0";
  }, [settings]);
  useEffect(() => {
    loadAssets().then(() => playMusic(screen === "game" ? "game" : "menu"));
  }, []);
  useEffect(() => {
    playMusic(screen === "game" ? "game" : "menu");
  }, [screen]);

  const sfx = useCallback((n) => playSfx(n), []);
  const toast = useCallback((t) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((ts) => [...ts.slice(-1), { id, ...t }]);
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.ms || 3400);
  }, []);
  const run = useCallback((fn) => {
    if (!gref.current) return null;
    const d = structuredClone(gref.current);
    const res = fn(d);
    gref.current = d;
    setG(d);
    return res;
  }, []);
  const act = useCallback(
    (id, arg) => {
      const r = run((d) => doAction(d, id, arg));
      if (!r) return r;
      if (r.error) {
        toast({ msg: r.error, tone: "bad" });
        playSfx("fail");
      } else {
        toast({ title: r.title, msg: r.msg, tone: r.tone, deltas: r.deltas });
        playSfx(r.sfx || (r.tone === "bad" ? "fail" : "tap"));
      }
      return r;
    },
    [run, toast]
  );
  const info = useCallback((id, arg) => (gref.current ? actionInfo(gref.current, id, arg) : null), [g]);

  // Speichern
  useEffect(() => {
    if (!g) return;
    const t = setTimeout(() => store.set(SAVE_KEY, g), 500);
    return () => clearTimeout(t);
  }, [g]);

  // Rang-Farbwelt
  useEffect(() => {
    document.documentElement.dataset.tier = g && screen === "game" ? String(D.RANKS[g.player.rank].tier) : "menu";
  }, [g?.player?.rank, screen]);

  // Neue Post → Ton
  const unread = g ? g.mail.filter((m) => !m.read).length : 0;
  const prevUnread = useRef(unread);
  useEffect(() => {
    if (unread > prevUnread.current && screen === "game") playSfx("mail");
    prevUnread.current = unread;
  }, [unread, screen]);

  // Rote Warnung → Alarm
  const alertCount = g?.alerts?.length || 0;
  useEffect(() => {
    if (alertCount > 0) {
      playSfx("alarm");
      vibrate([300, 120, 300, 120, 600]);
    }
  }, [alertCount, g?.alerts?.[0]?.id]);

  // Echtzeit: Mitspieler-Aktivität
  useEffect(() => {
    if (screen !== "game") return;
    const t = setInterval(() => run((d) => liveTick(d)), 4200);
    return () => clearInterval(t);
  }, [screen, run]);

  // Echtzeit: Zeitfluss
  const blockedByUI = formOpen || (g && (g.pending.length > 0 || g.alerts.length > 0 || g.over));
  useEffect(() => {
    const tf = D.TIMEFLOW[settings.timeflow];
    if (screen !== "game" || !tf?.ms || blockedByUI) return;
    const t = setInterval(() => {
      run((d) => endDay(d));
      playSfx("day");
    }, tf.ms);
    return () => clearInterval(t);
  }, [screen, settings.timeflow, blockedByUI, run]);

  const startGame = (opts) => {
    const ng = newGame(opts);
    gref.current = ng;
    setG(ng);
    setTab("leben");
    setSubState({});
    setScreen("game");
    playSfx("levelup");
  };
  const nextDay = (n = 1) => {
    const before = gref.current;
    const money = before.player.money;
    run((d) => (n === 1 ? endDay(d) : skipDays(d, n)));
    const after = gref.current;
    playSfx("day");
    const dm = after.player.money - money;
    toast({ title: `${fmtDay(after.day)} · Tag ${after.day}`, msg: n > 1 ? `${after.day - before.day} Tage vergangen.` : "Ein neuer Tag beginnt.", tone: "neutral", deltas: Math.abs(dm) >= 1 ? [["geld", dm]] : [], ms: 1600 });
  };

  const ctx = { g, run, act, info, toast, sfx, settings, setSettings, openForm: () => setFormOpen(true), openLetter: setLetter, setTab, sub, setSub, openAdmin: () => setAdminLogin(true) };

  useEffect(() => {
    const u = () => unlockAudio();
    window.addEventListener("pointerdown", u, { once: true });
    return () => window.removeEventListener("pointerdown", u);
  }, []);

  if (screen === "title" || !g) {
    return (
      <GameCtx.Provider value={ctx}>
        {screen === "create" ? (
          <CreateScreen onBack={() => setScreen("title")} onStart={startGame} />
        ) : (
          <TitleScreen
            hasSave={!!g}
            onNew={() => setScreen("create")}
            onContinue={() => setScreen("game")}
            onCredits={() => setCredits(true)}
            onSettings={() => setSettingsOpen(true)}
            onAdmin={() => setAdminLogin(true)}
          />
        )}
        <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={() => setAdminLogin(true)} />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={() => setAdminLogin(true)} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); }} hasSave={!!g} />
        <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={() => { setAdminLogin(false); if (g) { setScreen("game"); setAdmin(true); } else toast({ msg: "Admin-Zugang aktiv. Starte oder lade ein Spiel, um das Control-Center zu öffnen.", tone: "neutral" }); }} />
        <Toasts toasts={toasts} />
      </GameCtx.Provider>
    );
  }

  const p = g.player;
  const R = D.RANKS[p.rank];
  const blocked = p.blockedUntil > g.day;
  const pending = g.pending[0];

  return (
    <GameCtx.Provider value={ctx}>
      <div className="app">
        <Header g={g} onMenu={() => setMenu(true)} onNext={nextDay} settings={settings} setSettings={setSettings} />
        <main className="content" id="main">
          {blocked && (
            <div className="banner banner-warn">
              <Icon name="bed" size={18} />
              <div className="flex-1 min-w-0">
                <b>{p.blockReason}</b>
                <div className="text-[12.5px] text-mute">Bis {fmtDay(p.blockedUntil)}. Aktionen sind gesperrt.</div>
              </div>
              <Btn small kind="ghost" onClick={() => nextDay(p.blockedUntil - g.day)}>
                Vorspulen
              </Btn>
            </div>
          )}
          {tab === "leben" && <LifeTab />}
          {tab === "amt" && <AmtTab />}
          {tab === "staat" && <StaatTab />}
          {tab === "welt" && <WeltTab />}
          {tab === "post" && <PostTab />}
          <footer className="credits-foot">
            {D.GAME_TITLE} · Spieleentwickler: <b>{D.DEVELOPER}</b> · v{D.VERSION}
          </footer>
        </main>
        <BottomNav tab={tab} setTab={setTab} g={g} onCredit={() => setAdminLogin(true)} />
        <button className="fab" onClick={() => nextDay(1)} aria-label="Tag beenden" disabled={g.pending.some((x) => x.type === "choice" || x.type === "quiz")} id="fab-next">
          <Icon name="moon" size={20} />
          <span>Tag beenden</span>
        </button>
      </div>

      {pending && <PendingModal item={pending} />}
      {g.alerts.length > 0 && <AlertOverlay alert={g.alerts[0]} />}
      {formOpen && <BgForm onClose={() => setFormOpen(false)} />}
      <LetterModal id={letter} onClose={() => setLetter(null)} />
      <GameMenu open={menu} onClose={() => setMenu(false)} onCredits={() => { setMenu(false); setCredits(true); }} onSettings={() => { setMenu(false); setSettingsOpen(true); }} onTitle={() => { setMenu(false); setScreen("title"); }} onSave={() => { store.set(SAVE_KEY, gref.current); toast({ msg: "Spielstand gespeichert.", tone: "good" }); setMenu(false); }} />
      <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={() => setAdminLogin(true)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={() => setAdminLogin(true)} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); setScreen("title"); setSettingsOpen(false); }} hasSave />
      <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={() => { setAdminLogin(false); setAdmin(true); }} />
      {admin && <AdminPanel onClose={() => setAdmin(false)} nextDay={nextDay} />}
      <Toasts toasts={toasts} />
    </GameCtx.Provider>
  );
}

function Header({ g, onMenu, onNext, settings, setSettings }) {
  const p = g.player;
  const R = D.RANKS[p.rank];
  const tf = D.TIMEFLOW[settings.timeflow];
  const stats = [
    ["geld", p.money],
    ["energie", p.energie],
    ["hunger", p.hunger],
    ["gesundheit", p.health],
    ["stress", p.stress],
    ["psyche", p.psyche],
  ];
  return (
    <header className="topbar">
      <div className="topbar-in">
        <div className="flex items-center gap-2 min-w-0">
          <span className="portal" title={rankTitle(g, p)}>
            <Icon name={p.rank >= 8 ? "crown" : p.rank >= 6 ? "landmark" : p.rank >= 4 ? "building" : p.rank >= 2 ? "briefcase" : "user"} size={14} />
            {R.portal}
          </span>
          <span className="text-[12px] text-mute num truncate">
            {fmtDay(g.day)} · Tag {g.day}
          </span>
          <span className="flex-1" />
          <button className={`icon-btn ${settings.timeflow ? "on" : ""}`} onClick={() => setSettings((s) => ({ ...s, timeflow: (s.timeflow + 1) % D.TIMEFLOW.length }))} aria-label={`Zeitfluss: ${tf.name}`} title={`Echtzeit: ${tf.name}`} id="btn-timeflow">
            <Icon name={settings.timeflow ? "play" : "pause"} size={16} />
            {settings.timeflow > 0 && <span className="text-[10px] font-bold">{settings.timeflow}×</span>}
          </button>
          <button className="icon-btn" onClick={() => onNext(7)} aria-label="Sieben Tage vorspulen" title="7 Tage vorspulen" id="btn-skip7">
            <Icon name="forward" size={16} />
          </button>
          <button className="icon-btn" onClick={onMenu} aria-label="Menü" id="btn-menu">
            <Icon name="menu" size={18} />
          </button>
        </div>
        <div className="hstats">
          {stats.map(([k, v]) => (
            <div key={k} className={`hstat ${k === "geld" ? "hstat-money" : ""}`} title={D.STAT_LABEL[k]}>
              <span className="flex items-center gap-1 text-mute">
                <Icon name={{ geld: "wallet", energie: "zap", hunger: "utensils", gesundheit: "heart", stress: "activity", psyche: "smile" }[k]} size={12} />
                <span className={`num font-semibold ${k === "geld" ? (v < 0 ? "text-bad" : "text-fg") : "text-fg"}`}>{k === "geld" ? fmtEUR(v) : Math.round(v)}</span>
              </span>
              {k !== "geld" ? <Bar value={v} toneName={tone(k, v)} h={3} /> : <span className="text-[10px] text-mute truncate">{rankTitle(g, p)}</span>}
            </div>
          ))}
        </div>
      </div>
    </header>
  );
}

function BottomNav({ tab, setTab, g, onCredit }) {
  const p = g.player;
  const unread = g.mail.filter((m) => !m.read).length;
  const crisis = g.crises.length;
  const items = [
    { id: "leben", label: "Leben", icon: "home" },
    { id: "amt", label: D.RANKS[p.rank].amt, icon: "briefcase", badge: p.rank === 3 ? g.akten.length : p.rank === 2 ? g.tasks.length : 0 },
    { id: "staat", label: "Staat", icon: "landmark", badge: crisis },
    { id: "welt", label: "Welt", icon: "users" },
    { id: "post", label: "Post", icon: "mail", badge: unread },
  ];
  const taps = useRef({ n: 0, t: 0 });
  return (
    <nav className="bottomnav" aria-label="Hauptnavigation">
      <div className="bottomnav-in">
        {items.map((it) => (
          <button key={it.id} className={`nav-item ${tab === it.id ? "on" : ""}`} onClick={() => setTab(it.id)} id={`nav-${it.id}`}>
            <span className="relative">
              <Icon name={it.icon} size={21} />
              {it.badge ? <span className="nav-badge">{it.badge > 9 ? "9+" : it.badge}</span> : null}
            </span>
            <span className="nav-label">{it.label}</span>
          </button>
        ))}
      </div>
      <button
        className="nav-credit"
        onClick={() => {
          const now = Date.now();
          taps.current.n = now - taps.current.t < 1500 ? taps.current.n + 1 : 1;
          taps.current.t = now;
          if (taps.current.n >= 5) {
            taps.current.n = 0;
            onCredit();
          }
        }}
      >
        Spieleentwickler: {D.DEVELOPER}
      </button>
    </nav>
  );
}

function Toasts({ toasts }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone || "neutral"}`}>
          {t.title && <div className="font-semibold text-[13.5px]">{t.title}</div>}
          {t.msg && <div className="text-[13px] leading-snug">{t.msg}</div>}
          {t.deltas?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {t.deltas.slice(0, 6).map(([k, v], i) => (
                <Delta key={i} k={k} v={v} />
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function GameMenu({ open, onClose, onCredits, onSettings, onTitle, onSave }) {
  const { g } = React.useContext(GameCtx);
  if (!open) return null;
  const p = g.player;
  return (
    <Modal open={open} onClose={onClose} title="Menü">
      <div className="grid gap-2">
        <div className="card-flat">
          <div className="text-[12px] text-mute">Spielstand</div>
          <div className="font-semibold">{fullName(p)}</div>
          <div className="text-[13px] text-mute">
            {rankTitle(g, p)} · {fmtLong(g.day)} · Schwierigkeit {D.DIFFS[g.diff].name}
          </div>
        </div>
        <Btn kind="ghost" onClick={onSave} className="justify-start">
          <Icon name="check" /> Speichern
        </Btn>
        <Btn kind="ghost" onClick={onSettings} className="justify-start" id="menu-settings">
          <Icon name="settings" /> Einstellungen
        </Btn>
        <Btn kind="ghost" onClick={onCredits} className="justify-start">
          <Icon name="info" /> Info &amp; Credits
        </Btn>
        <Btn kind="ghost" onClick={onTitle} className="justify-start">
          <Icon name="home" /> Hauptmenü
        </Btn>
        <p className="text-center text-[12px] text-mute mt-2">
          {D.GAME_TITLE} · Spieleentwickler: <b className="text-fg">{D.DEVELOPER}</b>
        </p>
      </div>
    </Modal>
  );
}
