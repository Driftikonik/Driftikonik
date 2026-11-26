// =====================================================================
//  Präsidenten-Simulator · App-Schale
//  Aufbau (Mobile First):
//    Kopfzeile (sticky)  →  Inhalt  →  Dock (fest unten: Tagesleiste + Navigation)
//  Der Inhalt bekommt automatisch so viel Abstand nach unten, wie das Dock hoch ist
//  (CSS-Variable --dock-h), damit nie etwas verdeckt wird.
//  Admin-Konsole: eigenes Overlay in #admin-root (src/admin/).
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as D from "./data.js";
import { fmtEUR, fmtDay, fmtLong } from "./util.js";
import { newGame, endDay, skipDays, liveTick, rankTitle, fullName } from "./engine.js";
import { doAction, actionInfo } from "./actions.js";
import { GameCtx, Icon, Bar, tone, Delta, Modal, Btn } from "./ui.jsx";
import { sfx as playSfx, configureSound, unlockAudio, vibrate, loadAssets, playMusic } from "./sound.js";
import { TitleScreen, CreditsModal, SettingsModal } from "./screens/Title.jsx";
import { CreateScreen } from "./screens/Create.jsx";
import { LifeTab } from "./screens/Life.jsx";
import { AmtTab } from "./screens/Amt.jsx";
import { StaatTab } from "./screens/Staat.jsx";
import { WeltTab } from "./screens/Welt.jsx";
import { World3D } from "./world/World3D.jsx";
import { PostTab, LetterModal } from "./screens/Post.jsx";
import { BgForm } from "./screens/BgForm.jsx";
import { PendingModal, AlertOverlay } from "./screens/Overlays.jsx";
import { AdminLogin, adminSession } from "./admin/AdminLogin.jsx";
import { AdminModal } from "./admin/AdminModal.jsx";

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
      return true;
    } catch (e) {
      return false;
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
const DEFAULT_SETTINGS = { sound: true, volume: 0.6, music: true, haptics: true, timeflow: 0, bigText: false, quality: "auto", startView: "stadt" };

// Misst die Höhe eines Elements und stellt sie als CSS-Variable bereit (--dock-h, --top-h)
function useMeasureVar(ref, name, deps) {
  useLayoutEffect(() => {
    const el = ref.current;
    const root = document.documentElement;
    if (!el) {
      root.style.removeProperty(name);
      return;
    }
    const set = () => root.style.setProperty(name, Math.ceil(el.getBoundingClientRect().height) + "px");
    set();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(set) : null;
    ro?.observe(el);
    window.addEventListener("resize", set);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", set);
    };
  }, deps);
}

export default function App({ initial }) {
  const saved = useMemo(() => {
    const s = initial?.game || store.get(SAVE_KEY);
    return s && s.v === 3 ? s : null;
  }, []);
  const [g, setG] = useState(saved);
  const gref = useRef(saved);
  const [screen, setScreen] = useState(initial?.screen === "game" && saved ? "game" : "title");
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...(store.get(SET_KEY) || {}) }));
  const [tab, setTab] = useState(() => initial?.tab || ({ ...DEFAULT_SETTINGS, ...(store.get(SET_KEY) || {}) }.startView === "leben" ? "leben" : "stadt"));
  const [toasts, setToasts] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [letter, setLetter] = useState(null);
  const [menu, setMenu] = useState(false);
  const [credits, setCredits] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminLogin, setAdminLogin] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [lastSave, setLastSave] = useState(null);
  const [dayFlash, setDayFlash] = useState(null);
  const [sub, setSubState] = useState({});
  const setSub = useCallback((t, v) => setSubState((s) => ({ ...s, [t]: v })), []);
  const dockRef = useRef(null);
  const topRef = useRef(null);
  useMeasureVar(dockRef, "--dock-h", [screen, !!g, admin]);
  useMeasureVar(topRef, "--top-h", [screen, !!g, admin]);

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
    setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), t.ms || 3200);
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

  // Speichern: automatisch (verzögert) und auf Knopfdruck sofort
  const saveNow = useCallback(() => {
    if (!gref.current) return false;
    const ok = store.set(SAVE_KEY, gref.current);
    if (ok) setLastSave(Date.now());
    toast({ msg: ok ? "Spielstand gespeichert." : "Speichern nicht möglich (Speicher des Browsers blockiert).", tone: ok ? "good" : "bad", ms: 1800 });
    return ok;
  }, [toast]);
  useEffect(() => {
    if (!g) return;
    const t = setTimeout(() => {
      if (store.set(SAVE_KEY, g)) setLastSave(Date.now());
    }, 500);
    return () => clearTimeout(t);
  }, [g]);

  useEffect(() => {
    document.documentElement.dataset.tier = g && screen === "game" ? String(D.RANKS[g.player.rank].tier) : "menu";
  }, [g?.player?.rank, screen]);

  const unread = g ? g.mail.filter((m) => !m.read).length : 0;
  const prevUnread = useRef(unread);
  useEffect(() => {
    if (unread > prevUnread.current && screen === "game") playSfx("mail");
    prevUnread.current = unread;
  }, [unread, screen]);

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
    setTab(settings.startView === "leben" ? "leben" : "stadt");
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
    // Kein Einblend-Hinweis mehr: der Tagwechsel wird direkt in der Tagesleiste angezeigt
    setDayFlash({ id: Date.now(), dm: after.player.money - money, days: after.day - before.day });
  };

  // Admin-Zugang: Login nur, wenn in dieser Sitzung noch nicht angemeldet
  const openAdmin = useCallback(() => {
    if (adminSession.active()) {
      if (gref.current) {
        setScreen("game");
        setAdmin(true);
      } else toast({ msg: "Starte oder lade zuerst ein Spiel, dann öffnet sich die Admin-Konsole.", tone: "neutral" });
    } else setAdminLogin(true);
  }, [toast]);
  const adminOk = () => {
    setAdminLogin(false);
    if (gref.current) {
      setScreen("game");
      setAdmin(true);
    } else toast({ msg: "Angemeldet. Starte oder lade ein Spiel, um die Admin-Konsole zu öffnen.", tone: "neutral" });
  };
  const closeAdmin = () => {
    if (gref.current && store.set(SAVE_KEY, gref.current)) setLastSave(Date.now());
    setAdmin(false);
  };
  const logoutAdmin = () => {
    adminSession.end();
    closeAdmin();
    toast({ msg: "Admin abgemeldet.", tone: "neutral" });
  };

  const ctx = { g, run, act, info, toast, sfx, settings, setSettings, openForm: () => setFormOpen(true), openLetter: setLetter, setTab, sub, setSub, openAdmin, saveNow, lastSave, nextDay };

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
          <TitleScreen hasSave={!!g} onNew={() => setScreen("create")} onContinue={() => setScreen("game")} onCredits={() => setCredits(true)} onSettings={() => setSettingsOpen(true)} onAdmin={openAdmin} />
        )}
        <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={openAdmin} />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={openAdmin} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); }} hasSave={!!g} />
        <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={adminOk} />
        <Toasts toasts={toasts} />
      </GameCtx.Provider>
    );
  }

  const p = g.player;
  const blocked = p.blockedUntil > g.day;
  const pending = g.pending[0];
  const choiceOpen = g.pending.some((x) => x.type === "choice" || x.type === "quiz");

  return (
    <GameCtx.Provider value={ctx}>
      {/* Spielfeld – während die Admin-Konsole offen ist, wird es nicht gerendert */}
      {!admin && (
        <div className={`app ${tab === "stadt" ? "app-world" : ""}`}>
          <Header ref={topRef} g={g} onMenu={() => setMenu(true)} settings={settings} setSettings={setSettings} />
          {tab === "stadt" && (
            <div className="world-page" id="main">
              {blocked && (
                <div className="world-banner">
                  <Icon name="bed" size={15} /> <b className="truncate">{p.blockReason}</b>
                  <button className="world-banner-btn" onClick={() => nextDay(p.blockedUntil - g.day)}>
                    Vorspulen
                  </button>
                </div>
              )}
              <World3D />
            </div>
          )}
          {tab !== "stadt" && <main className="content" id="main">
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
          </main>}
          <Dock ref={dockRef} g={g} tab={tab} setTab={setTab} onNext={nextDay} choiceOpen={choiceOpen} onCredit={openAdmin} flash={dayFlash} />
        </div>
      )}

      {pending && !admin && <PendingModal item={pending} />}
      {g.alerts.length > 0 && <AlertOverlay alert={g.alerts[0]} />}
      {formOpen && <BgForm onClose={() => setFormOpen(false)} />}
      <LetterModal id={letter} onClose={() => setLetter(null)} />
      <GameMenu open={menu} onClose={() => setMenu(false)} onAdmin={() => { setMenu(false); openAdmin(); }} onCredits={() => { setMenu(false); setCredits(true); }} onSettings={() => { setMenu(false); setSettingsOpen(true); }} onTitle={() => { setMenu(false); setScreen("title"); }} onSave={() => { saveNow(); setMenu(false); }} />
      <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={openAdmin} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={openAdmin} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); setScreen("title"); setSettingsOpen(false); }} hasSave />
      <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={adminOk} />
      {admin && <AdminModal onClose={closeAdmin} onLogout={logoutAdmin} nextDay={nextDay} />}
      <Toasts toasts={toasts} />
    </GameCtx.Provider>
  );
}

const Header = React.forwardRef(function Header({ g, onMenu, settings, setSettings }, ref) {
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
    <header className="topbar" ref={ref}>
      <div className="topbar-in">
        <div className="flex items-center gap-2 min-w-0">
          <span className="portal" title={rankTitle(g, p)}>
            <Icon name={p.rank >= 8 ? "crown" : p.rank >= 6 ? "landmark" : p.rank >= 4 ? "building" : p.rank >= 2 ? "briefcase" : "user"} size={14} />
            {R.portal}
          </span>
          <span className="flex-1" />
          <button className={`icon-btn ${settings.timeflow ? "on" : ""}`} onClick={() => setSettings((s) => ({ ...s, timeflow: (s.timeflow + 1) % D.TIMEFLOW.length }))} aria-label={`Zeitfluss: ${tf.name}`} title={`Echtzeit: ${tf.name}`} id="btn-timeflow">
            <Icon name={settings.timeflow ? "play" : "pause"} size={16} />
            {settings.timeflow > 0 && <span className="text-[10px] font-bold">{settings.timeflow}×</span>}
          </button>
          <button className="icon-btn" onClick={onMenu} aria-label="Menü" id="btn-menu">
            <Icon name="menu" size={18} />
          </button>
        </div>
        <div className="hstats">
          {stats.map(([k, v]) => (
            <div key={k} className={`hstat ${k === "geld" ? "hstat-money" : ""}`} title={D.STAT_LABEL[k]}>
              <span className="flex items-center gap-1 text-mute min-w-0">
                <Icon name={{ geld: "wallet", energie: "zap", hunger: "utensils", gesundheit: "heart", stress: "activity", psyche: "smile" }[k]} size={12} />
                <span className={`num font-semibold truncate ${k === "geld" && v < 0 ? "text-bad" : "text-fg"}`}>{k === "geld" ? fmtEUR(v) : Math.round(v)}</span>
              </span>
              {k !== "geld" ? <Bar value={v} toneName={tone(k, v)} h={3} /> : <span className="text-[10px] text-mute truncate">{rankTitle(g, p)}</span>}
            </div>
          ))}
        </div>
      </div>
    </header>
  );
});

// Dock: Tagesleiste (Datum, +7, Tag beenden) + Navigation + Credit, fest am unteren Rand
const Dock = React.forwardRef(function Dock({ g, tab, setTab, onNext, choiceOpen, onCredit, flash }, ref) {
  const p = g.player;
  const unread = g.mail.filter((m) => !m.read).length;
  const items = [
    { id: "stadt", label: "Stadt", icon: "globe" },
    { id: "leben", label: "Leben", icon: "home" },
    { id: "amt", label: D.RANKS[p.rank].amt, icon: "briefcase", badge: p.rank === 3 ? g.akten.length : p.rank === 2 ? g.tasks.length : 0 },
    { id: "staat", label: "Staat", icon: "landmark", badge: g.crises.length },
    { id: "welt", label: "Welt", icon: "users" },
    { id: "post", label: "Post", icon: "mail", badge: unread },
  ];
  const taps = useRef({ n: 0, t: 0 });
  return (
    <div className="dock" ref={ref}>
      <div className="dock-day">
        <span className="dock-date" key={"d" + g.day}>
          <Icon name="calendar" size={14} />
          <span className="num truncate dock-pulse">{fmtDay(g.day)}</span>
          <span className="dock-daynum num">Tag {g.day}</span>
          {flash && Math.abs(flash.dm) >= 1 && Date.now() - flash.id < 2500 && (
            <span key={flash.id} className={`dock-flash num ${flash.dm < 0 ? "bad" : "good"}`}>
              {flash.dm > 0 ? "+" : "−"}
              {fmtEUR(Math.abs(flash.dm))}
            </span>
          )}
          <span className="sr-only" aria-live="polite">
            Tag {g.day}, {fmtDay(g.day)}
          </span>
        </span>
        <button className="dock-skip" onClick={() => onNext(7)} disabled={choiceOpen} id="btn-skip7" aria-label="Sieben Tage vorspulen" title="7 Tage vorspulen">
          <Icon name="forward" size={14} /> 7
        </button>
        <button className="dock-next" onClick={() => onNext(1)} disabled={choiceOpen} id="fab-next">
          <Icon name="moon" size={16} /> Tag beenden
        </button>
      </div>
      <nav className="dock-nav" aria-label="Hauptnavigation">
        {items.map((it) => (
          <button key={it.id} className={`nav-item ${tab === it.id ? "on" : ""}`} onClick={() => setTab(it.id)} id={`nav-${it.id}`} aria-current={tab === it.id ? "page" : undefined}>
            <span className="relative">
              <Icon name={it.icon} size={21} />
              {it.badge ? <span className="nav-badge">{it.badge > 9 ? "9+" : it.badge}</span> : null}
            </span>
            <span className="nav-label">{it.label}</span>
          </button>
        ))}
      </nav>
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
    </div>
  );
});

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

function GameMenu({ open, onClose, onCredits, onSettings, onTitle, onSave, onAdmin }) {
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
        <Btn kind="ghost" onClick={onSave} className="justify-start" id="menu-save">
          <Icon name="check" /> Speichern
        </Btn>
        <Btn kind="ghost" onClick={onSettings} className="justify-start" id="menu-settings">
          <Icon name="settings" /> Einstellungen
        </Btn>
        <Btn kind="ghost" onClick={onCredits} className="justify-start">
          <Icon name="info" /> Info &amp; Credits
        </Btn>
        <Btn kind="ghost" onClick={onAdmin} className="justify-start menu-admin" id="menu-admin">
          <Icon name="lock" /> Admin-Konsole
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
