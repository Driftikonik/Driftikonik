// =====================================================================
//  Präsidenten-Simulator · App-Schale
//  Aufbau wie ein Spiel:
//    3D-Welt (Vollbild)  →  HUD (Spielerkarte, Missionen, Aktionsknöpfe)
//    →  Ingame-Handy (alle Menüs als Apps)  →  Pausemenü (Esc)
//  Missionen: src/missions.js · HUD/Handy/Szenen: src/game/
//  Admin-Konsole: eigenes Overlay in #admin-root (src/admin/).
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as D from "./data.js";
import { fmtEUR, fmtDay, fmtLong, plural} from "./util.js";
import { newGame, endDay, skipDays, liveTick, rankTitle, fullName, log, fixMinor } from "./engine.js";
import { doAction, actionInfo, canDo } from "./actions.js";
import { syncContacts } from "./romance.js";
import { MINI_ACTIONS, miniBonus } from "./minijobs.js";
import { MiniGame } from "./game/MiniGames.jsx";
import { RenoPanel } from "./game/RenoPanel.jsx";
import { AutohausPanel, TalkPanel, PressPanel, RallyPanel, DynastyModal, storyToast } from "./game/Panels.jsx";
import { StationPanel } from "./game/CarLife.jsx";
import { storyArrived, storyAdvance, storyStageStart } from "./story.js";
import { GameCtx, Icon, Bar, tone, Delta, Modal, Btn } from "./ui.jsx";
import { sfx as playSfx, configureSound, unlockAudio, vibrate, loadAssets, playMusic, musicState } from "./sound.js";
import { configureSpeech, unlockSpeech, say, voiceFor, stopSpeech } from "./speech.js";
import { lockLandscape, isPortraitTouch } from "./platform.js";
import { TitleScreen, CreditsModal, SettingsModal } from "./screens/Title.jsx";
import { CreateScreen } from "./screens/Create.jsx";
import { World3D } from "./world/World3D.jsx";
import { LetterModal } from "./screens/Post.jsx";
import { Hud } from "./game/Hud.jsx";
import { Phone } from "./game/Phone.jsx";
import { LoadingScreen, ChapterBanner, PromotionScene, PauseMenu } from "./game/Scenes.jsx";
import { Tutorial } from "./game/Tutorial.jsx";
import { StudioIntro } from "./game/Studio.jsx";
import { Laptop } from "./game/Laptop.jsx";
import { InstallModal } from "./game/InstallModal.jsx";
import { showInstall } from "./game/install.js";
import { worldStatus, worldClock, useWorldStatus, worldBus } from "./game/status.js";
import { onsite, isHere, placeText } from "./places.js";
import { shopCart } from "./game/cart.js";
import { shiftPlan, shiftStore, homeworkSpec } from "./game/shift.js";
import { quizStore, useQuiz } from "./game/quiz.js";
import { SchoolQuiz, ZeugnisSheet } from "./game/SchoolQuiz.jsx";
import { actionHours, clockOf, COLLAPSE, LATE } from "./time.js";
const round1 = (v) => Math.round(v * 100) / 100;
import { mainMission, dailyGoals, focusObjective, openGoal } from "./missions.js";
import { lifeStatus, ageUp } from "./life.js";
import { ShopPanel } from "./game/ShopPanel.jsx";
import * as LY from "./world/layout.js";
import { loginStreak, checkAchievements, pendingAchievements } from "./extras.js";
import { FahrschuleModal, TheoryExam, DriveOverlay } from "./screens/Fahrschule.jsx";
import { finishDrive, INSTRUCTOR, examSheet, CLASSES as FS_CLASSES } from "./fahrschule.js";
import { BgForm } from "./screens/BgForm.jsx";
import { PendingModal, AlertOverlay } from "./screens/Overlays.jsx";
import { AdminLogin, adminSession } from "./admin/AdminLogin.jsx";
import { AdminModal } from "./admin/AdminModal.jsx";
import { LiveTools } from "./admin/LiveTools.jsx";
import { applyAdminEvent, acSnapshot, ensureServer } from "./admin/live.js";
import { ServerOverlays } from "./game/ServerOverlays.jsx";
import * as net from "./online/net.js";
import { liveSnapshot } from "./online/livesnap.js";
import { SaveTransferModal } from "./screens/SaveTransfer.jsx";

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
const DEFAULT_SETTINGS = { sound: true, speech: true, volume: 0.6, music: true, haptics: true, timeflow: 0, bigText: false, quality: "auto", startView: "stadt" };

function useMedia(q) {
  const get = () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(q).matches : false);
  const [m, setM] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, [q]);
  return m;
}
const typingTarget = (e) => e.target && e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");

export default function App({ initial }) {
  const saved = useMemo(() => {
    const s = initial?.game || store.get(SAVE_KEY);
    if (s && s.v === 3) {
      fixMinor(s, true);
      syncContacts(s);
    }
    return s && s.v === 3 ? s : null;
  }, []);
  const [g, setG] = useState(saved);
  const gref = useRef(saved);
  const [screen, setScreen] = useState(initial?.screen === "game" && saved ? "game" : "title");
  // „Sofort spielen“ führt in die Charaktererstellung mit vorausgefüllter Kern-Biografie (statt sie zu überspringen)
  const [quickCreate, setQuickCreate] = useState(false);
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...(store.get(SET_KEY) || {}) }));
  // Handy statt Tab-Leiste: offen/zu und welche App
  const [phone, setPhone] = useState(() => {
    const sv = { ...DEFAULT_SETTINGS, ...(store.get(SET_KEY) || {}) }.startView;
    return initial?.tab && initial.tab !== "stadt" ? { open: true, app: initial.tab } : { open: sv === "leben", app: sv === "leben" ? "leben" : null };
  });
  const setTab = useCallback((t) => setPhone((ph) => (t === "stadt" ? { ...ph, open: false } : { open: true, app: t })), []);
  const [pause, setPause] = useState(false);
  const [laptopOpen, setLaptopOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  // Studio-Intro einmal pro App-Start
  const [intro, setIntro] = useState(() => {
    try {
      return !sessionStorage.getItem("praesim-intro");
    } catch {
      return true;
    }
  });
  const endIntro = useCallback(() => {
    try {
      sessionStorage.setItem("praesim-intro", "1");
    } catch {
      /* egal */
    }
    setIntro(false);
  }, []);
  const [loading, setLoading] = useState(initial?.screen === "game" && !!saved);
  const [banner, setBanner] = useState(null);
  const [promo, setPromo] = useState(null);
  const [tracked, setTracked] = useState(null);
  const compact = useMedia("(max-width: 899px)");
  const [toasts, setToasts] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [letter, setLetter] = useState(null);
  const [credits, setCredits] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [saveIO, setSaveIO] = useState(false);
  const [adminLogin, setAdminLogin] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [lastSave, setLastSave] = useState(null);
  const [dayFlash, setDayFlash] = useState(null);
  const [sub, setSubState] = useState({});
  // Minispiele und Spielfenster
  const [mini, setMini] = useState(null);
  const [reno, setReno] = useState(null);
  const [autohaus, setAutohaus] = useState(false);
  const [station, setStation] = useState(null);
  const [talk, setTalk] = useState(null);
  const [shop, setShop] = useState(null);
  const [fahr, setFahr] = useState(false);
  const [theory, setTheory] = useState(null);
  const [drive, setDrive] = useState(null);
  const [press, setPress] = useState(false);
  const [rally, setRally] = useState(false);
  const [dynasty, setDynasty] = useState(null);
  const [live, setLive] = useState(false);
  const [ghost, setGhost] = useState(false);
  const [spectate, setSpectate] = useState(null);
  const [zeugnis, setZeugnis] = useState(null);
  const quizOpen = !!useQuiz();
  const startMini = useCallback(
    (opts) =>
      new Promise((resolve) => {
        // Automatische Tests können ein festes Ergebnis vorgeben
        if (typeof window !== "undefined" && typeof window.__praesimMiniAuto === "number") return resolve(window.__praesimMiniAuto);
        setMini({ ...opts, resolve, id: Date.now() });
      }),
    []
  );
  const setSub = useCallback((t, v) => setSubState((s) => ({ ...s, [t]: v })), []);

  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => ({ game: gref.current, screen, tab: phone.open ? phone.app || "leben" : "stadt" }));
  });

  useEffect(() => {
    configureSound(settings);
    configureSpeech({ speech: settings.speech !== false, volume: settings.volume });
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
  // Nur für automatische Tests (localStorage „praesim-test“): Zugriff auf den Spielzustand
  if (store.get("praesim-test")) {
    window.__praesimRun = run;
    window.__praesimNet = net;
    window.__praesimExam = (cls) => examSheet(cls, gref.current?.player?.fahrschule?.[cls]?.bogen || 0).map((q) => q.ok);
    window.__praesimAudio = musicState;
    window.__praesimAct = (id, arg) => actRef.current(id, arg);
  }
  // Wegführung zu einem Ort (Lichtsäule + Pfeil), z. B. „Weg zeigen“ bei Vor-Ort-Aktionen
  const [guide, setGuide] = useState(null);
  const guideTo = useCallback((places, what) => {
    const pos = worldClock.pos;
    // nächstgelegener erlaubter Ort
    const list = places.filter((id) => id === "home" || LY.byId[id]);
    const dist = (id) => {
      const b = LY.byId[id];
      return b && pos ? Math.hypot(b.x - pos.x, b.z - pos.z) : 0;
    };
    const target = list.sort((a, b) => dist(a) - dist(b))[0] || places[0];
    setGuide({ id: "vor-ort", kind: "main", target, text: `${what ? what + " – " : ""}${placeText([target])}` });
    setPhone((ph) => ({ ...ph, open: false }));
    toast({ title: "Auf zum Ort", msg: `Folge der goldenen Lichtsäule: ${placeText([target])}.`, tone: "neutral" });
  }, [toast]);
  // gesetzt, solange die Aktion nach einer fertigen Schicht vor Ort ausgeführt wird
  const shiftDone = useRef(false);
  // Uhrzeit beim Arbeitsbeginn: Verspätung zählt ab dem Start des Arbeitstags, nicht ab der letzten Aufgabe
  const shiftStartClock = useRef(null);
  const act = useCallback(
    (id, arg, miniScore) => {
      // Vor-Ort-Aktionen gehen nicht übers Handy: hinführen statt ausführen
      const places = onsite(id, arg, gref.current);
      if (places && !isHere(places, worldStatus.get())) {
        guideTo(places, actionInfo(gref.current, id, arg)?.label);
        return { error: `Nur vor Ort – ${placeText(places)}`, onsite: true };
      }
      // Schicht vor Ort: Arbeit wird im Gebäude erledigt (Aufgaben an echten Plätzen);
      // erst danach gibt es Lohn – mit Leistungsprämie nach Tempo statt Minispiel
      // Hausaufgaben: echte Aufgaben am Schreibtisch, das Ergebnis geht ins Notenheft
      const hw = (id === "hausaufgaben" || id === "schul_lernen") && miniScore === undefined && !arg?.schule && gref.current && canDo(gref.current, id, arg) === true ? homeworkSpec(gref.current, id === "schul_lernen") : null;
      if (hw && !quizStore.get()) {
        setPhone((ph) => ({ ...ph, open: false }));
        quizStore.open(hw).then((res) => res && actRef.current(id, { schule: res }));
        return { pending: true };
      }
      const plan = miniScore === undefined && gref.current && canDo(gref.current, id, arg) === true ? shiftPlan(gref.current, id, arg) : null;
      if (plan && worldStatus.get().mode && !shiftStore.get()) {
        setPhone((ph) => ({ ...ph, open: false }));
        toast({ title: plan.title, msg: plan.kind === "arbeit" ? "Erledige die Aufgaben an den grünen Ringen. Wer vorher geht, bekommt keinen Lohn." : plan.kind === "termin" ? "Geh die Stationen an den grünen Ringen durch." : "Geh zu den grünen Ringen – Platz nehmen, mitarbeiten, abgeben.", tone: "neutral", ms: 4200 });
        shiftStartClock.current = id === "job_arbeiten" ? Math.max(clockOf(gref.current), worldClock.hours || 0) : null;
        shiftStore.start(plan).then((res) => {
          if (!res) {
            shiftStartClock.current = null;
            return;
          }
          shiftDone.current = plan.kind || "arbeit";
          // Schule: Ergebnis der Aufgabenblätter (Heft, Tafel, Klassenarbeit) an die Aktion geben
          actRef.current(id, res.quiz ? { ...(arg && typeof arg === "object" ? arg : {}), schule: res.quiz } : arg, res.score);
        });
        return { pending: true };
      }
      // Nebenjobs: zuerst das 10-Sekunden-Minispiel, dann die eigentliche Aktion mit Bonus
      const M = MINI_ACTIONS[id];
      if (M && miniScore === undefined && gref.current && canDo(gref.current, id, arg) === true) {
        startMini({ game: M.game, title: M.title, sub: M.sub }).then((score) => {
          if (score != null) actRef.current(id, arg, score);
        });
        return { pending: true };
      }
      const actLabel = gref.current ? actionInfo(gref.current, id, arg)?.label : null;
      const r = run((d) => {
        // Arbeit im Beruf: Zeitfenster (Arbeitsbeginn) mit der aktuellen Uhrzeit der Stadt prüfen
        if (id === "job_arbeiten") d.clock = round1(shiftDone.current && shiftStartClock.current != null ? shiftStartClock.current : Math.max(clockOf(d), worldClock.hours || 0));
        const res = doAction(d, id, arg);
        if (!res.error) res.trophies = checkAchievements(d);
        // Jede Aktion kostet Zeit; Ausgangspunkt ist die aktuelle Uhrzeit in der Stadt
        if (!res.error) {
          const now = Math.max(clockOf(d), worldClock.hours || 0);
          d.clock = round1(now + actionHours(id, arg, now, d));
        }
        if (!res.error && miniScore != null && shiftDone.current !== "unterricht" && shiftDone.current !== "termin") {
          const extra = miniBonus(d, id, miniScore);
          res.deltas = [...(res.deltas || []), ...extra];
          res.msg = `${res.msg || ""} ${shiftDone.current ? "Schichtleistung" : "Minispiel"}: ${miniScore} Punkte.`.trim();
          // Beruf: gute Schicht hebt die Leistung im Job
          if (shiftDone.current && id === "job_arbeiten" && d.player.job) d.player.job.perf = Math.min(100, d.player.job.perf + Math.round((miniScore - 60) / 15));
        }
        return res;
      });
      shiftDone.current = false;
      shiftStartClock.current = null;
      if (!r) return r;
      if (r.error) {
        toast({ msg: r.error, tone: "bad" });
        playSfx("fail");
      } else {
        toast({ title: r.title, msg: r.msg, tone: r.tone, deltas: r.deltas });
        playSfx(r.sfx || (r.tone === "bad" ? "fail" : "tap"));
        if (net.isOnline()) net.logAction(typeof actLabel === "string" && actLabel ? actLabel : r.title || id, r.msg, liveSnapshot(gref.current));
        // Figuren sprechen ihre Antwort laut aus (Stimmlage nach Geschlecht und Alter)
        if (r.say) say(r.say.text, voiceFor(r.say));
        for (const a of r.trophies || []) setTimeout(() => toast({ title: "🏆 Erfolg freigeschaltet", msg: `${a.name} – ${a.desc}`, tone: "good", ms: 4200 }), 600);
      }
      return r;
    },
    [run, toast, startMini, guideTo]
  );
  const actRef = useRef(act);
  actRef.current = act;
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
      // online: Cloud-Spielstand (gedrosselt) und Statistik für den Anti-Cheat
      if (net.isOnline()) {
        net.cloudSave(g);
        net.publishStats({ ...g.player, trophiesRef: g.trophies });
      }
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
    if (screen !== "game" || pause) return;
    const t = setInterval(
      () =>
        run((d) => {
          liveTick(d);
          acSnapshot(d);
        }),
      4200
    );
    return () => clearInterval(t);
  }, [screen, run, pause]);

  // Live-Status für die Admin-Seite: Momentaufnahme alle 2 s; gesendet wird normal alle 30 s,
  // bei Testkonten (Zuschauer-Modus) alle 2 s. Ortswechsel erscheinen bei Testkonten als Aktion.
  const phoneOpenRef = useRef(false);
  phoneOpenRef.current = !!phone?.open;
  const lastOrt = useRef(null);
  useEffect(() => {
    if (screen !== "game") return;
    const tick = () => {
      if (!net.isOnline() || !gref.current) return;
      const s = liveSnapshot(gref.current, { phone: phoneOpenRef.current });
      if (!s) return;
      if (lastOrt.current && s.ort !== lastOrt.current && net.netState.get().testMode) net.logAction(s.room ? `Geht hinein: ${s.label}` : `Geht nach draußen: ${s.label}`, null, s);
      lastOrt.current = s.ort;
      net.publishLive(s);
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => clearInterval(t);
  }, [screen]);

  // Online-Modus: verbinden, sobald gespielt wird (ohne Konfiguration sofort offline)
  useEffect(() => {
    if (screen !== "game" || !gref.current) return;
    const p = gref.current.player;
    net.connect({ name: `${p.vorname} ${p.nachname}`, rank: p.rank, look: p.look });
  }, [screen]);
  useEffect(() => {
    if (g?.player) net.updateProfile({ name: `${g.player.vorname} ${g.player.nachname}`, rank: g.player.rank, look: g.player.look });
  }, [g?.player?.rank, g?.player?.vorname]);
  useEffect(() => {
    const onAdmin = (e) => {
      run((d) => applyAdminEvent(d, e.detail));
      // gekickt oder gebannt: Verbindung trennen (Spielstand bleibt lokal)
      if (e.detail.type === "kick" || e.detail.type === "ban") net.disconnect();
    };
    const onServer = (e) => {
      const srv = e.detail;
      if (!srv) return;
      run((d) => {
        const S = ensureServer(d);
        if (srv.news && srv.news_at && (!S.news || S.news.at < Date.parse(srv.news_at))) S.news = { text: srv.news, at: Date.parse(srv.news_at) };
        S.maintenance = srv.maintenance && srv.maintenance_at ? { at: Date.parse(srv.maintenance_at), msg: srv.maintenance_msg || "Wartungsarbeiten" } : null;
        if (srv.weather) d.weather = { type: srv.weather, day: d.day, admin: true, until: d.day + 1 };
        if (srv.event) d.cityEvent = { type: srv.event, until: d.day + 2, admin: true };
      });
    };
    net.netBus.addEventListener("admin", onAdmin);
    net.netBus.addEventListener("server", onServer);
    return () => {
      net.netBus.removeEventListener("admin", onAdmin);
      net.netBus.removeEventListener("server", onServer);
    };
  }, [run]);

  // Echtzeit: Zeitfluss
  const blockedByUI = formOpen || pause || !!promo || loading || (g && (g.pending.length > 0 || g.alerts.length > 0 || g.over));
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
    checkAchievements(ng, { silent: true });
    // „Sofort spielen“: kurzes Tutorial (5 Schritte, ~30 Sekunden); das ausführliche gibt es im Pausemenü
    if (opts.quick && ng.tutorial) ng.tutorial.short = true;
    gref.current = ng;
    setG(ng);
    setPhone(settings.startView === "leben" ? { open: true, app: "leben" } : { open: false, app: null });
    setSubState({});
    setTracked(null);
    setPause(false);
    prevRank.current = 0;
    pendingBanner.current = ng.player.alter < 18 ? { life: true, num: ng.player.alter === 0 ? "Willkommen auf der Welt" : plural(ng.player.alter, "Jahr", "Jahre"), title: ng.player.alter === 0 ? "Ein neues Leben beginnt" : "Kindheit in Kesselbach", intro: "Erledige die Aufgaben dieses Lebensjahres (oben in der Mitte) – dann wirst du mit „+1 Jahr“ älter." } : { rank: 0 };
    enterGame();
    playSfx("levelup");
    if (ng.player.alter === 0) setTimeout(() => say("Willkommen auf der Welt! Lerne laufen und sprechen – oben in der Mitte stehen deine Aufgaben.", "sprecher"), 1500);
  };
  // Spiel betreten: Ladebildschirm, bis die 3D-Welt das erste Bild gezeichnet hat
  const loadT = useRef({ start: 0, timer: null });
  const enterGame = () => {
    // Querformat sperren (Web/PWA; nativ übernimmt das Manifest) und Ton freischalten
    lockLandscape();
    unlockAudio();
    unlockSpeech();
    worldStatus.reset();
    setLoading(true);
    loadT.current.start = Date.now();
    clearTimeout(loadT.current.timer);
    loadT.current.timer = setTimeout(() => setLoading(false), 9000);
    setScreen("game");
  };
  const onWorldReady = useCallback(() => {
    const wait = Math.max(0, 900 - (Date.now() - loadT.current.start));
    setTimeout(() => setLoading(false), wait);
  }, []);
  // Kapitel-Einblendung nach dem Laden
  const pendingBanner = useRef(null);
  useEffect(() => {
    const tutActive = gref.current?.tutorial && !gref.current.tutorial.done;
    if (!loading && pendingBanner.current && screen === "game" && !tutActive) {
      setBanner({ ...pendingBanner.current, id: Date.now() });
      pendingBanner.current = null;
    }
  }, [loading, screen, g?.tutorial?.done]);
  // Beförderung erkennen (nicht bei Eingriffen über die Admin-Konsole)
  const prevRank = useRef(saved ? saved.player.rank : 0);
  useEffect(() => {
    if (!g) return;
    const r = g.player.rank;
    if (!admin && screen === "game" && r > prevRank.current) {
      setPromo({ from: prevRank.current, to: r, id: Date.now() });
      playSfx("levelup");
    }
    prevRank.current = r;
  }, [g?.player?.rank, admin, screen]);
  const nextDay = (n = 1) => {
    const before = gref.current;
    const money = before.player.money;
    run((d) => (n === 1 ? endDay(d) : skipDays(d, n)));
    const after = gref.current;
    playSfx("day");
    // Kein Einblend-Hinweis mehr: der Tagwechsel wird direkt in der Tagesleiste angezeigt
    setDayFlash({ id: Date.now(), dm: after.player.money - money, days: after.day - before.day });
    if (after.player.money - money > 150) setTimeout(() => playSfx("cash"), 900);
  };

  // Nachts: Warnung ab 23 Uhr, um 1:30 Uhr schläft man erschöpft ein
  const lateRef = useRef({ day: -1, warned: false, collapsed: -1 });
  const checkNight = useCallback((hours) => {
    const cur = gref.current;
    if (!cur || screen !== "game") return;
    const L = lateRef.current;
    if (L.day !== cur.day) {
      L.day = cur.day;
      L.warned = false;
    }
    if (hours >= LATE && !L.warned) {
      L.warned = true;
      toast({ title: "Es ist spät", msg: "Nach 23 Uhr wird es Zeit fürs Bett. Um 1:30 Uhr schläfst du vor Erschöpfung ein.", tone: "neutral", ms: 4500 });
    }
    if (hours >= COLLAPSE && L.collapsed !== cur.day && !cur.pending.some((x) => x.type === "choice" || x.type === "quiz")) {
      L.collapsed = cur.day;
      nextDayRef.current(1);
      run((d) => {
        d.player.energie = Math.max(0, d.player.energie - 15);
        d.player.stress = Math.min(100, d.player.stress + 8);
      });
      toast({ title: "Übermüdet", msg: "Du bist mitten in der Nacht eingeschlafen. −15 Energie, +8 Stress.", tone: "bad", ms: 5000 });
    }
  }, [screen, toast, run]);
  const nextDayRef = useRef(null);
  nextDayRef.current = nextDay;
  useEffect(() => {
    if (g && Number.isFinite(g.clock)) checkNight(g.clock);
  }, [g?.clock]);

  // Admin-Zugang: Login nur, wenn in dieser Sitzung noch nicht angemeldet
  // Online braucht es das Admin-Konto (Server prüft) – das lokale Passwort gilt nur offline
  const adminAllowed = () => adminSession.active() && (net.netState.get().mode !== "online" || net.netState.get().isAdmin);
  const openAdmin = useCallback(() => {
    if (adminAllowed()) {
      if (gref.current) {
        setScreen("game");
        setAdmin(true);
      } else toast({ msg: "Starte oder lade zuerst ein Spiel, dann öffnet sich die Admin-Konsole.", tone: "neutral" });
    } else setAdminLogin(true);
  }, [toast]);
  const adminOk = () => {
    setAdminLogin(false);
    if (net.netState.get().isAdmin) toast({ msg: "Mit dem Admin-Konto angemeldet – Serverrechte aktiv.", tone: "good" });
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
    net.adminAccountLogout();
    closeAdmin();
    toast({ msg: "Admin abgemeldet.", tone: "neutral" });
  };

  // ---------------- Fahrschule: Fahrstunde/Prüfung in der 3D-Stadt ----------------
  const startDrive = (cls, exam) => {
    setFahr(false);
    setPhone((ph) => ({ ...ph, open: false }));
    setTimeout(() => {
      const W = window.__praesimWorld;
      if (!W) return toast({ msg: "Die 3D-Stadt lädt noch – gleich noch einmal versuchen.", tone: "bad" });
      if (W.mode === "interior") W.exit();
      if (!W.startDrive(cls, exam)) toast({ msg: "Fahrstunde gerade nicht möglich.", tone: "bad" });
    }, 150);
  };
  const onLesson = (e) => {
    const voice = voiceFor(INSTRUCTOR);
    if (e.type === "start") {
      setDrive({ cls: e.cls, exam: e.exam, text: e.text, idx: 0, total: e.total, faults: [], last: null });
      say((e.exam ? "Willkommen zur praktischen Prüfung. Fahren Sie bitte so, wie Sie es gelernt haben. " : "Hallo, ich bin Petra Schwarz, Ihre Fahrlehrerin. Anschnallen, Spiegel einstellen, und los geht's. ") + e.text, voice);
    } else if (e.type === "step") {
      setDrive((d) => d && { ...d, idx: e.idx, text: e.text });
      say(e.text, voice);
      playSfx("tap");
    } else if (e.type === "fault") {
      const f = { text: e.text, serious: e.serious };
      setDrive((d) => d && { ...d, faults: [...d.faults, f], last: f });
      say(e.serious ? `Stopp! ${e.text}. Das ist ein schwerer Fehler.` : `Achtung: ${e.text}.`, voice);
      playSfx("fail");
    } else if (e.type === "end") {
      setDrive(null);
      const res = e.result;
      const r = run((d) => finishDrive(d, res.cls, res.exam, res));
      if (!r || r.error) return r?.error && toast({ msg: r.error, tone: "bad" });
      const name = FS_CLASSES[res.cls].name;
      if (r.exam) {
        const txt = r.passed ? `Herzlichen Glückwunsch, Sie haben bestanden! Hier ist Ihr Führerschein ${name}.` : res.completed ? `Leider nicht bestanden: ${r.serious} schwere und ${r.minor} leichte Fehler.` : "Die Prüfung wurde abgebrochen und gilt als nicht bestanden.";
        say(txt, voice);
        toast({ title: r.passed ? `Führerschein ${name}!` : "Prüfung nicht bestanden", msg: txt, tone: r.passed ? "good" : "bad", ms: 5200 });
        playSfx(r.passed ? "levelup" : "fail");
      } else {
        const txt = res.completed ? `Gut gemacht! Fahrstunde ${r.stunden} geschafft${r.serious + r.minor ? `, aber achten Sie auf ${r.serious + r.minor} Fehler` : ""}.` : "Fahrstunde abgebrochen – sie zählt leider nicht.";
        say(txt, voice);
        toast({ title: "Fahrstunde beendet", msg: txt, tone: res.completed ? "good" : "neutral", ms: 4200 });
      }
    }
  };
  const ctx = { g, run, act, openFahrschule: () => setFahr(true), openTheory: (cls) => (setToasts([]), setTheory(cls)), startDrive, onLesson, info, toast, sfx, settings, setSettings, openForm: () => ((g?.player.alter ?? 30) < 18 ? toast({ title: "Erst ab 18", msg: "Bürgergeld beantragen kann man erst als Volljährige/r. Bis dahin sorgen deine Eltern für dich.", tone: "neutral" }) : setFormOpen(true)), openLetter: setLetter, setTab, sub, setSub, openAdmin, saveNow, lastSave, nextDay, checkNight, openLaptop: () => setLaptopOpen(true), startMini, openReno: (focus) => setReno({ focus: focus || null }), openAutohaus: () => setAutohaus(true), openStation: (spot) => setStation({ spot: spot || null }), closePhone: () => setPhone((ph) => ({ ...ph, open: false })), openTalk: (who) => setTalk(who), openStory: (goal) => goal?.story && setTalk({ kind: "story", mid: goal.story.mid }), openShop: (kind) => setShop(kind), guideTo, openPress: () => setPress(true), openRally: () => setRally(true), openDynasty: (item) => setDynasty(item), openZeugnis: (z) => setZeugnis({ z, name: `${gref.current.player.vorname} ${gref.current.player.nachname}` }), openLive: () => (adminAllowed() ? (setAdmin(false), setLive(true)) : setAdminLogin(true)) };

  // Missionen
  const mission = useMemo(() => (g ? mainMission(g) : null), [g]);
  const life = useMemo(() => (g ? lifeStatus(g) : null), [g]);
  // +1 Jahr älter werden (nur wenn alle Lebensjahr-Missionen erledigt sind)
  const onAge = () => {
    const L = gref.current && lifeStatus(gref.current);
    if (!L) return;
    if (!L.canAge) {
      const left = L.steps.filter((x) => !x.done);
      toast({ title: L.max ? "Höchstes Alter erreicht" : `Noch ${left.length} Aufgabe${left.length === 1 ? "" : "n"} in diesem Lebensjahr`, msg: L.max ? "150 Jahre – ein langes Leben. Die Dynastie kann weitergehen." : left.map((x) => "• " + x.text).join("\n"), tone: "neutral", ms: 4200 });
      return;
    }
    const r = run((d) => {
      const res = ageUp(d);
      if (!res.error) log(d, "leben", `Herzlichen Glückwunsch! ${d.player.vorname} ist jetzt ${plural(res.alter, "Jahr", "Jahre")} alt (${res.stage.name}).`, "good");
      return res;
    });
    if (r?.error) return toast({ msg: r.error, tone: "bad" });
    playSfx("levelup");
    const birthday = () =>
      r.einschulung
        ? toast({ title: "🎒 Einschulung!", msg: `${r.alter}. Geburtstag – und mit einer Schultüte voller Stifte und Süßigkeiten geht es in die ${r.einschulung}. Ab jetzt ist Montag bis Freitag Schule – wer schwänzt, bekommt Fehltage.`, tone: "good", deltas: r.deltas, ms: 6500 })
        : toast({ title: `${r.alter}. Geburtstag!`, msg: `Neues Lebensjahr: ${r.stage.name}. Neue Aufgaben stehen oben in der Mitte.`, tone: "good", deltas: r.deltas, ms: 4200 });
    // Schulkinder: erst das Zeugnis, danach die Geburtstags-Meldung
    if (r.zeugnis) setZeugnis({ z: r.zeugnis, name: `${gref.current.player.vorname} ${gref.current.player.nachname}`, after: birthday, wahl: !!r.zeugnis.wahl });
    else birthday();
    say(`Herzlichen Glückwunsch zum ${r.alter}. Geburtstag!`, "sprecher");
  };
  const dailies = useMemo(() => (g ? dailyGoals(g) : []), [g]);
  const focusBase = useMemo(() => (g ? focusObjective(g, tracked) : null), [g, tracked]);
  const wsNow = useWorldStatus();
  // Laden verlassen: der Einkaufswagen bleibt im Laden (unbezahlte Ware zurück ins Regal)
  const prevRoom = useRef(null);
  useEffect(() => {
    const was = prevRoom.current;
    prevRoom.current = wsNow.room || null;
    const c = shopCart.get();
    if (was && was !== wsNow.room && c.shop === was && shopCart.count() > 0) {
      shopCart.clear();
      toast({ title: "Einkaufswagen abgestellt", msg: "Unbezahlte Ware bleibt im Laden. Bezahlt wird an der Kasse.", tone: "neutral" });
    }
  }, [wsNow.room]);
  useEffect(() => {
    if (guide && isHere([guide.target], wsNow)) {
      setGuide(null);
      sfx?.("ping");
    }
  }, [guide, wsNow.room, wsNow.near]);
  // Während des Tutorials (Passwort → Zuhause → Laptop) zeigt die Lichtsäule auf den Laptop
  const tutStep = g?.tutorial && !g.tutorial.done && !g.tutorial.kid && !g.tutorial.short ? g.tutorial.step || 0 : -1;
  const focus = useMemo(() => (tutStep >= 5 && tutStep <= 7 ? { id: "tut-laptop", kind: "main", text: "Laptop zu Hause entsperren", target: "home", point: "laptop" } : guide || focusBase), [tutStep, focusBase, guide]);
  // Hauptaufträge: am Ziel eines „Hingehen/Hinfahren“-Schritts geht die Geschichte weiter
  useEffect(() => {
    if (!mission || screen !== "game" || loading) return;
    const st = mission.steps.find((x) => x.story?.k === "go" && !x.done && storyArrived(x, wsNow, focus?.id === x.id));
    if (!st) return;
    const t0 = storyStageStart(gref.current.player, st.story.mid);
    const fast = !!st.story.fast && t0 != null && Date.now() - t0 <= st.story.fast * 1000;
    const r = run((d) => storyAdvance(d, st.story.mid, { fast }));
    if (!r) return;
    storyToast(toast, r);
    sfx?.(r.finished ? "levelup" : "ping");
  }, [mission, wsNow.room, wsNow.near, wsNow.mode, wsNow.wp?.dist]);
  // Gesprochene Tipps: neues Ziel (mit Wegbeschreibung) und Hinweise bei Erschöpfung/Hunger
  const tipRef = useRef({ id: null, t: 0, low: -1 });
  useEffect(() => {
    if (screen !== "game" || !focus || loading) return;
    const T = tipRef.current;
    if (T.id === focus.id) return;
    const first = T.id == null;
    T.id = focus.id;
    if (first || Date.now() - T.t < 15000 || settings.speech === false) return;
    T.t = Date.now();
    const where = focus.target && LY.byId[focus.target]?.name;
    say(`Tipp: ${focus.text}${where ? `. Der goldene Pfeil führt dich zu: ${where}.` : "."}`, "sprecher", { queue: true });
  }, [focus?.id, screen, loading]);
  useEffect(() => {
    if (!g || screen !== "game" || loading || settings.speech === false) return;
    const P = g.player;
    if ((P.energie < 22 || P.hunger < 25) && tipRef.current.low !== g.day) {
      tipRef.current.low = g.day;
      say(P.hunger < 25 ? "Tipp: Dein Magen knurrt. Ein belegtes Brötchen an der Bäckerei, eine Brezel am Kiosk oder ein Riegel aus dem Automaten an der Haltestelle helfen sofort." : "Tipp: Du bist erschöpft. Ein Kaffee aus dem Automaten oder ein Nickerchen auf einer Bank im Park gibt dir neue Energie.", "sprecher", { queue: true });
    }
  }, [g?.player?.energie, g?.player?.hunger, screen, loading]);
  // Erfolge: nach jeder Änderung am Spielstand (gebündelt) prüfen und feiern
  useEffect(() => {
    if (!g || screen !== "game" || loading) return;
    const t = setTimeout(() => {
      if (!gref.current || !pendingAchievements(gref.current)) return;
      const fresh = run((d) => checkAchievements(d)) || [];
      fresh.slice(0, 3).forEach((a, i) => setTimeout(() => toast({ title: "🏆 Erfolg freigeschaltet", msg: `${a.name} – ${a.desc}`, tone: "good", ms: 4200 }), i * 900));
      if (fresh.length) playSfx("levelup");
    }, 1200);
    return () => clearTimeout(t);
  }, [g, screen, loading]);
  // Anmelde-Serie: einmal pro Kalendertag Bonus
  const streakDone = useRef(false);
  useEffect(() => {
    if (screen !== "game" || loading || !g || streakDone.current) return;
    streakDone.current = true;
    const r = run((d) => loginStreak(d));
    if (r) setTimeout(() => toast({ title: `Anmelde-Serie: ${r.n} Tag${r.n === 1 ? "" : "e"}`, msg: `Willkommen zurück! Bonus: ${r.reward} €.`, tone: "good", ms: 3600 }), 1500);
  }, [screen, loading, !!g]);
  const prevGoal = useRef(null);
  useEffect(() => {
    if (!mission || screen !== "game") return;
    const prev = prevGoal.current;
    prevGoal.current = { chapter: mission.chapter, step: mission.current };
    if (prev && prev.chapter === mission.chapter && prev.step && prev.step.id !== mission.current?.id) {
      const st = mission.steps.find((x) => x.id === prev.step.id);
      if (st?.done) {
        toast({ title: "Ziel erreicht", msg: st.text, tone: "good" });
        playSfx("success");
      }
    }
  }, [mission, screen]);

  // Tastatur: Esc = Pause/Handy schließen, M = Handy
  useEffect(() => {
    if (screen !== "game") return;
    const onKey = (e) => {
      if (typingTarget(e) || e.repeat) return;
      if (document.querySelector(".modal-back, .sheet-full, .admin, .promo, .alert-overlay, .loading, .mini-back")) return;
      const k = e.key.toLowerCase();
      if (k === "escape") {
        if (laptopOpen) setLaptopOpen(false);
        else if (phone.open) setPhone((ph) => ({ ...ph, open: false }));
        else setPause((x) => !x);
      } else if (k === "m" && !pause && !laptopOpen) setPhone((ph) => ({ ...ph, open: !ph.open }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, phone.open, pause, laptopOpen]);

  // Beim allerersten Tippen: Lautsprecher (AudioContext) und Sprachausgabe entsperren
  // (iOS zählt nur touchend/click als „echte“ Geste, Android schon pointerdown – daher alle drei)
  useEffect(() => {
    const evs = ["pointerdown", "touchend", "click"];
    const u = () => {
      unlockAudio();
      unlockSpeech();
    };
    for (const e of evs) window.addEventListener(e, u, { passive: true });
    // knackiger Klick bei jedem Knopf
    const click = (e) => e.target?.closest?.("button, .btn, [role='tab'], a.btn") && playSfx("click");
    document.addEventListener("pointerdown", click, { passive: true });
    return () => {
      for (const e of evs) window.removeEventListener(e, u);
      document.removeEventListener("pointerdown", click);
    };
  }, []);
  // Handy-Pling beim Öffnen des Handys
  const phoneWasOpen = useRef(false);
  useEffect(() => {
    if (phone.open && !phoneWasOpen.current) playSfx("ping");
    phoneWasOpen.current = phone.open;
  }, [phone.open]);
  // Hochkant gehaltenes Handy: Hinweis zum Drehen (das Spiel läuft nur im Querformat)
  const [portrait, setPortrait] = useState(() => isPortraitTouch());
  useEffect(() => {
    const on = () => setPortrait(isPortraitTouch());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  // Spielstand aus Datei/Code übernehmen: geprüft in saveio.js, hier gespeichert;
  // danach Hauptmenü, damit die 3D-Welt sauber mit dem neuen Stand startet
  const importSave = (s) => {
    // Im Spiel erst die 3D-Welt schließen: sie schreibt beim Beenden ihre Position in den
    // aktuellen Stand – das darf nicht im neu geladenen Spielstand landen
    if (screen !== "title") {
      setSaveIO(false);
      setPause(false);
      setPhone({ open: false, app: null });
      setScreen("title");
      setTimeout(() => applyImport(s), 80);
      return;
    }
    applyImport(s);
  };
  const applyImport = (s) => {
    try {
      fixMinor(s, true);
      syncContacts(s);
    } catch (e) {
      toast({ msg: "Dieser Spielstand lässt sich nicht öffnen.", tone: "bad" });
      return;
    }
    if (!store.set(SAVE_KEY, s)) {
      toast({ msg: "Speichern nicht möglich (Speicher des Browsers blockiert).", tone: "bad" });
      return;
    }
    stopSpeech();
    gref.current = s;
    setG(s);
    setSaveIO(false);
    setPause(false);
    setSettingsOpen(false);
    setPhone({ open: false, app: null });
    setScreen("title");
    setLastSave(Date.now());
    toast({ title: "Spielstand geladen", msg: `${s.player.vorname} ${s.player.nachname || ""} – tippe auf „Fortsetzen“.`, tone: "good", ms: 4200 });
    playSfx("levelup");
  };
  const rotateHint = portrait ? <RotateHint /> : null;

  // Start- und Erstellungsbildschirm: auch dann, wenn schon ein Spielstand existiert
  // (sonst führten „Neues Spiel“/„Sofort spielen“ zurück ins alte Spiel)
  if (screen === "title" || screen === "create" || !g) {
    return (
      <GameCtx.Provider value={ctx}>
        {screen === "create" ? (
          <CreateScreen key={quickCreate ? "quick" : "neu"} quick={quickCreate} replaces={g ? `${g.player.vorname} ${g.player.nachname || ""}`.trim() : ""} onBack={() => setScreen("title")} onStart={startGame} />
        ) : (
          <TitleScreen hasSave={!!g} onNew={() => { setQuickCreate(false); setScreen("create"); }} onQuick={() => { setQuickCreate(true); setScreen("create"); }} onContinue={() => { prevRank.current = gref.current?.player.rank || 0; enterGame(); }} onCredits={() => setCredits(true)} onSettings={() => setSettingsOpen(true)} onAdmin={openAdmin} onInstall={showInstall() ? () => setInstallOpen(true) : null} onSaveIO={() => setSaveIO(true)} backdrop={!intro} />
        )}
        <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={openAdmin} />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={openAdmin} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); }} hasSave={!!g} onSaveIO={() => { setSettingsOpen(false); setSaveIO(true); }} />
        <SaveTransferModal open={saveIO} onClose={() => setSaveIO(false)} g={g} onImport={importSave} />
        <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={adminOk} />
        <InstallModal open={installOpen} onClose={() => setInstallOpen(false)} />
        <Toasts toasts={toasts} />
        {intro && <StudioIntro onDone={endIntro} />}
        {rotateHint}
      </GameCtx.Provider>
    );
  }

  const p = g.player;
  const pending = g.pending[0];
  const choiceOpen = g.pending.some((x) => x.type === "choice" || x.type === "quiz");
  const phoneCovers = phone.open && compact;
  const frozen = !!g.server?.frozen?.p || g.server?.kicked?.p === g.day || !!g.server?.banned?.p;
  const worldActive = !phoneCovers && !pause && !promo && !formOpen && !laptopOpen && !mini && !frozen && !quizOpen && !zeugnis;

  const phoneBadge = unread + dailies.filter((d) => d.tone === "bad").length;
  const closePhone = () => setPhone((ph) => ({ ...ph, open: false }));
  const openApp = (a) => {
    if (a.sub) setSub(a.tab, a.sub);
    setPhone({ open: true, app: a.tab });
  };

  return (
    <GameCtx.Provider value={ctx}>
      {/* Spielwelt – während die Admin-Konsole offen ist, wird sie nicht gerendert */}
      {!admin && (
        <div className={`game ${phone.open ? "with-phone" : ""} ${pause ? "paused" : ""}`}>
          <World3D
            active={worldActive}
            objective={focus}
            onReady={onWorldReady}
            ghost={ghost}
            spectate={spectate}
            topButtons={
              <button className="w-btn" onClick={() => setPause(true)} aria-label="Pause und Spielmenü" id="btn-menu">
                <Icon name="pause" size={16} />
              </button>
            }
          />
          {!phoneCovers && (
            <Hud
              g={g}
              mission={mission}
              dailies={dailies}
              focus={focus}
              tracked={tracked}
              setTracked={setTracked}
              onOpenGoal={(goal) => openGoal(ctx, goal)}
              onMissions={() => setPhone({ open: true, app: "missionen" })}
              onPhone={() => setPhone((ph) => ({ open: !ph.open, app: ph.app }))}
              onNext={() => nextDay(1)}
              onSkip={() => nextDay(7)}
              choiceOpen={choiceOpen}
              badge={phoneBadge}
              onCredit={openAdmin}
              flash={dayFlash}
              onStatus={() => openApp({ tab: "leben", sub: "uebersicht" })}
              onSkipBlocked={() => nextDay(p.blockedUntil - g.day)}
              phoneOpen={phone.open}
              life={life}
              onAge={onAge}
            />
          )}
          <Phone
            open={phone.open}
            app={phone.app}
            onApp={openApp}
            onHome={() => setPhone({ open: true, app: null })}
            onClose={closePhone}
            mission={mission}
            dailies={dailies}
            focus={focus}
            tracked={tracked}
            onTrack={(id) => {
              setTracked(id);
              if (compact) closePhone();
            }}
            onNext={() => nextDay(1)}
            onSkip={() => nextDay(7)}
            choiceOpen={choiceOpen}
            onCredit={openAdmin}
            onSave={saveNow}
            onSettings={() => setSettingsOpen(true)}
            onPause={() => {
              closePhone();
              setPause(true);
            }}
            flash={dayFlash}
          />
        </div>
      )}

      {!(phone.open && compact) && !pause && !admin && <ChapterBanner banner={banner} onDone={() => setBanner(null)} />}
      <PauseMenu
        open={pause && !admin}
        g={g}
        lastSave={lastSave}
        onResume={() => setPause(false)}
        onPhone={() => {
          setPause(false);
          setPhone({ open: true, app: null });
        }}
        onSave={saveNow}
        onSaveIO={() => setSaveIO(true)}
        onSettings={() => setSettingsOpen(true)}
        onCredits={() => setCredits(true)}
        onAdmin={() => {
          setPause(false);
          openAdmin();
        }}
        onTitle={() => {
          setPause(false);
          saveNow();
          setScreen("title");
        }}
        onInstall={showInstall() ? () => setInstallOpen(true) : null}
        onTutorial={() => {
          setPause(false);
          setPhone((ph) => ({ ...ph, open: false }));
          run((d) => (d.tutorial = { step: 1 }));
        }}
        onNewLife={() => {
          // komplett zurücksetzen: Spielstand löschen, zurück zur Charakter-Auswahl
          setPause(false);
          stopSpeech();
          setPhone({ open: false, app: null });
          store.del(SAVE_KEY);
          gref.current = null;
          setG(null);
          setScreen("create");
          playSfx("tap");
        }}
      />
      {pending && !admin && !loading && pending.type !== "dynasty" && <PendingModal item={pending} />}
      {pending && !admin && !loading && pending.type === "dynasty" && <DynastyModal item={pending} onClose={() => {}} />}
      {dynasty && !admin && <DynastyModal item={dynasty} onClose={() => setDynasty(null)} />}
      {!admin && <SchoolQuiz />}
      {zeugnis && !admin && (
        <ZeugnisSheet
          z={zeugnis.z}
          name={zeugnis.name}
          onChoose={
            zeugnis.wahl
              ? (form) =>
                  run((d) => {
                    const S = d.player.schule;
                    if (!S) return;
                    S.form = form;
                    if (S.zeugnisse?.[0]?.wahl) S.zeugnisse[0].gewaehlt = form;
                    log(d, "leben", `Nach der Grundschule geht es ${form === "gymnasium" ? "aufs Gymnasium" : form === "realschule" ? "auf die Realschule" : "auf die Gesamtschule"}.`, "good");
                  })
              : undefined
          }
          onClose={() => {
            setZeugnis(null);
            zeugnis.after?.();
          }}
        />
      )}
      {mini && (
        <MiniGame
          key={mini.id}
          game={mini.game}
          title={mini.title}
          sub={mini.sub}
          onDone={(score) => {
            mini.resolve(score);
            setMini(null);
          }}
          onCancel={() => {
            mini.resolve(null);
            setMini(null);
          }}
        />
      )}
      {!admin && <RenoPanel open={!!reno} focus={reno?.focus} onClose={() => setReno(null)} />}
      {!admin && <AutohausPanel open={autohaus} onClose={() => setAutohaus(false)} />}
      {!admin && <StationPanel open={!!station} spot={station?.spot} onClose={() => setStation(null)} onWash={() => (setStation(null), worldBus.dispatchEvent(new CustomEvent("wash")))} />}
      {!admin && talk && <TalkPanel who={talk} onClose={() => setTalk(null)} />}
      {!admin && shop && <ShopPanel shop={shop} onClose={() => setShop(null)} />}
      {!admin && <FahrschuleModal open={fahr} onClose={() => setFahr(false)} />}
      {!admin && theory && <TheoryExam cls={theory} onClose={() => setTheory(null)} />}
      {!admin && drive && !phone.open && <DriveOverlay drive={drive} onAbort={() => window.__praesimWorld?.endLesson(false)} />}
      {!admin && <PressPanel open={press} onClose={() => setPress(false)} />}
      {!admin && <RallyPanel open={rally} onClose={() => setRally(false)} />}
      {g.alerts.length > 0 && !loading && <AlertOverlay alert={g.alerts[0]} />}
      {formOpen && <BgForm onClose={() => setFormOpen(false)} />}
      <LetterModal id={letter} onClose={() => setLetter(null)} />
      {!admin && (
        <PromotionScene
          promo={promo}
          g={g}
          onClose={() => {
            const to = promo.to;
            setPromo(null);
            setTracked(null);
            setBanner({ rank: to, id: Date.now() });
          }}
        />
      )}
      <CreditsModal open={credits} onClose={() => setCredits(false)} onAdmin={openAdmin} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onAdmin={openAdmin} onReset={() => { store.del(SAVE_KEY); gref.current = null; setG(null); setScreen("title"); setSettingsOpen(false); }} hasSave onSaveIO={() => { setSettingsOpen(false); setSaveIO(true); }} />
      <SaveTransferModal open={saveIO} onClose={() => setSaveIO(false)} g={g} onImport={importSave} />
      <AdminLogin open={adminLogin} onClose={() => setAdminLogin(false)} onOk={adminOk} />
      {admin && <AdminModal onClose={closeAdmin} onLogout={logoutAdmin} nextDay={nextDay} onLive={() => (closeAdmin(), setLive(true))} />}
      {g.tutorial && !g.tutorial.done && !loading && !admin && !promo && (
        <Tutorial
          password={g.laptop?.password}
          kid={!!g.tutorial.kid || (g.player.alter ?? 30) < 16}
          short={!!g.tutorial.short}
          step={g.tutorial.step || 0}
          onStep={(from, delta) =>
            run((d) => {
              // nur vom aktuellen Schritt aus weiter (doppeltes Tippen überspringt nichts)
              if (d.tutorial && !d.tutorial.done && (d.tutorial.step || 0) === from) d.tutorial = { ...d.tutorial, step: Math.max(0, from + delta) };
            })
          }
          onSkip={() => run((d) => (d.tutorial = { done: true }))}
          onDone={() => run((d) => (d.tutorial = { done: true }))}
        />
      )}
      {!admin && <Laptop open={laptopOpen} onClose={() => setLaptopOpen(false)} />}
      <InstallModal open={installOpen} onClose={() => setInstallOpen(false)} />
      {!admin && (
        <LiveTools
          open={live}
          onClose={() => setLive(false)}
          ghost={ghost}
          setGhost={setGhost}
          onSpectate={(id, name) => {
            setSpectate({ id, name });
            setLive(false);
          }}
        />
      )}
      {spectate && !admin && (
        <div className="spectate-bar" id="spectate-bar">
          <Icon name="eye" size={14} /> Zuschauer: <b>{spectate.name}</b>
          <button className="admin-btn" onClick={() => (setSpectate(null), setLive(true))} id="spectate-end">
            Beenden
          </button>
        </div>
      )}
      {!admin && adminSession.active() && !live && !phoneCovers && (
        <button className="admin-fab" onClick={() => setLive(true)} aria-label="Live-Admin-Werkzeuge" id="admin-fab">
          <Icon name="shield" size={18} />
        </button>
      )}
      {!admin && !loading && (
        <ServerOverlays
          onTitle={() => {
            saveNow();
            run((d) => {
              if (d.server?.kicked) delete d.server.kicked.p;
            });
            setScreen("title");
          }}
        />
      )}
      <LoadingScreen show={loading && !admin} />
      <Toasts toasts={toasts} />
      {rotateHint}
    </GameCtx.Provider>
  );
}

// Hinweis beim Hochkant-Halten: Kesselbach wird nur im Querformat gespielt
function RotateHint() {
  return (
    <div className="rotate-hint" id="rotate-hint" role="alertdialog" aria-label="Bitte Gerät drehen">
      <div className="rotate-phone" aria-hidden="true">
        <span />
      </div>
      <div className="rotate-title">Bitte dreh dein Gerät</div>
      <p className="rotate-text">Kesselbach wird im Querformat gespielt – so passen Stadt, Steuerung und Anzeigen nebeneinander.</p>
    </div>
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
