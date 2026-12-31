// =====================================================================
//  3D-Stadt Kesselbach · Bedienoberfläche
//  Draußen: Gebäude betreten, Mitspieler ansprechen. Drinnen: Schalter,
//  Bett, Küche, Rednerpult … benutzen. Tageszeit läuft mit.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtDay, fmtEUR, plural} from "../util.js";
import { useGame, Icon, ActionBtn, Btn, Avatar } from "../ui.jsx";
import { fullName, rankTitle, person, seats } from "../engine.js";
import { CityWorld, resolveQuality, webglAvailable } from "./CityWorld.js";
import { fmtClock, loadSkyMaps } from "./sky.js";
import { loadPhotoTextures } from "./pbr.js";
import { loadRoomPhotos } from "./interiors.js";
import { loadModels } from "./models.js";
import { ultraInit } from "./ultra.js";
import { attachControls } from "./controls.js";
import { JOBS, currentJob } from "../jobs.js";
import { lookFor } from "./characters.js";
import { loadPeople, ensureAvatar, ensureRole, JOB_ROLE } from "./realpeople.js";
import * as L from "./layout.js";
import { shopCart } from "../game/cart.js";
import { shiftStore, useShift } from "../game/shift.js";
import { quizStore } from "../game/quiz.js";
import { worldStatus, worldClock, worldBus } from "../game/status.js";
import { isOpen } from "../time.js";
import { cityEffects, effectsKey } from "../effects.js";
import { rallyOf } from "../rally.js";
import { activeCar, CARS, canDriveCar } from "../cars.js";
import { driveKm, speedTicket, breakdownHelp, rideStep, rideFinish, banned, tankInfo, fuelPerMeter, tunedSpec, carColor, tuneOf, dirtOf } from "../carlife.js";
import { CLASSES as FS_CLASSES } from "../fahrschule.js";
import { citizenOf } from "../dialogs.js";
import { TravelMap } from "../game/Travel.jsx";
import { outfitLook, inJail } from "../extras.js";
import { say, stopSpeech } from "../speech.js";
import { engineSound, radioPlay, radioStop } from "../sound.js";
import { renoProgress } from "../renovation.js";
import * as net from "../online/net.js";

export const TIER_COLOR = ["#e9a23b", "#3fbcac", "#a3c95c", "#79a3f3", "#e7c463"];
const RANK_GATE = /^(Ab Rang|Nur als|In deinem Rang|Nur als Stadtoberhaupt|Ab \d+ Jahren|Nur bis \d+ Jahre)/;
const TIER_LABEL = { stadtrat: "Stadtrat", buergermeister: "Bürgermeisteramt", bundestag: "Bundestag", praesident: "Präsidentschaft" };

export const isTouch = () => (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;

// Knopfleiste im Panel: Merkt, ob sie seitlich überläuft (data-ovf) und ob schon ans Ende
// gewischt wurde (data-end). Nur dann blendet sie rechts aus und zeigt den „mehr“-Pfeil –
// passt alles hinein, bleibt der letzte Knopf voll sichtbar.
function useRowOverflow(ref, key) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wrap = el.parentElement;
    const upd = () => {
      const ovf = el.scrollWidth > el.clientWidth + 2;
      const end = !ovf || el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      wrap.dataset.ovf = ovf ? "1" : "0";
      wrap.dataset.end = end ? "1" : "0";
    };
    upd();
    const t = setTimeout(upd, 300);
    el.addEventListener("scroll", upd, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(upd) : null;
    ro?.observe(el);
    return () => {
      clearTimeout(t);
      el.removeEventListener("scroll", upd);
      ro?.disconnect();
    };
  }, [ref, key]);
}

function drawMinimap(cv, world) {
  if (!cv || !world) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const s = cv.clientWidth || 110;
  if (cv.width !== Math.round(s * dpr)) {
    cv.width = Math.round(s * dpr);
    cv.height = Math.round(s * dpr);
  }
  const x = cv.getContext("2d");
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const k = s / (L.HALF * 2);
  const P = (v) => (v + L.HALF) * k;
  x.clearRect(0, 0, s, s);
  x.fillStyle = "rgba(60,90,50,0.85)";
  x.fillRect(0, 0, s, s);
  x.fillStyle = "#4b5058";
  for (const z of L.ROADS_Z) x.fillRect(0, P(z) - (L.ROAD_W / 2) * k, s, L.ROAD_W * k);
  for (const r of L.ROADS_X) x.fillRect(P(r.x) - (L.ROAD_W / 2) * k, P(r.from), L.ROAD_W * k, (r.to - r.from) * k);
  x.fillStyle = "#3f80b0";
  x.beginPath();
  x.arc(P(L.LAKE.x), P(L.LAKE.z), L.LAKE.r * k, 0, Math.PI * 2);
  x.fill();
  for (const c of world.colliders) {
    if (c.id === "brunnen" || c.small) continue;
    x.fillStyle = c.id === "home" ? "#e7c463" : "#c9ccd2";
    x.fillRect(P(c.minX), P(c.minZ), (c.maxX - c.minX) * k, (c.maxZ - c.minZ) * k);
  }
  x.fillStyle = "#ffffff";
  for (const n of world.npcs.values()) {
    if (!n.mesh.visible) continue;
    x.beginPath();
    x.arc(P(n.mesh.position.x), P(n.mesh.position.z), 2, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = "#79a3f3";
  for (const r of world.remotes.values()) {
    x.beginPath();
    x.arc(P(r.mesh.position.x), P(r.mesh.position.z), 2.4, 0, Math.PI * 2);
    x.fill();
  }
  if (world.wp) {
    const d = L.door(L.byId[world.wp.target]);
    const pulse = 4 + Math.sin(performance.now() / 220) * 1.2;
    x.fillStyle = "rgba(255,211,107,0.35)";
    x.beginPath();
    x.arc(P(d.x), P(d.z), pulse + 3, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "#ffd36b";
    x.strokeStyle = "#171204";
    x.lineWidth = 1.4;
    x.beginPath();
    x.moveTo(P(d.x), P(d.z) - 5);
    x.lineTo(P(d.x) + 4, P(d.z));
    x.lineTo(P(d.x), P(d.z) + 5);
    x.lineTo(P(d.x) - 4, P(d.z));
    x.closePath();
    x.fill();
    x.stroke();
  }
  const p = world.player.position;
  x.save();
  x.translate(P(p.x), P(p.z));
  x.rotate(-world.player.rotation.y + Math.PI);
  x.fillStyle = "#ff5a4f";
  x.strokeStyle = "#ffffff";
  x.lineWidth = 1.2;
  x.beginPath();
  x.moveTo(0, -6);
  x.lineTo(4.5, 5);
  x.lineTo(-4.5, 5);
  x.closePath();
  x.fill();
  x.stroke();
  x.restore();
}

// Knopf in der Auto-Bedienleiste
function DashBtn({ icon, label, on = false, warn = false, onClick, id, k }) {
  return (
    <button className={`w-dbtn ${on ? "on" : ""} ${warn ? "warn" : ""}`} onClick={onClick} id={id} aria-pressed={on} title={k ? `${label} (${k})` : label}>
      <Icon name={icon} size={17} />
      <span>{label}</span>
    </button>
  );
}

// Wahlplakate: Parteien nach Umfrage, bei eigener Kandidatur das eigene Gesicht
function posterList(g) {
  const p = g.player;
  const list = Object.entries(g.nation.polls)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ title: D.PARTIES[k].name, sub: `${Math.round(v)} % · Wählen!`, color: D.PARTIES[k].color }));
  if (g.election?.reg) {
    const own = { title: `${p.vorname} ${p.nachname}`, sub: TIER_LABEL[g.election.reg.tier] || "Ihre Stimme", color: p.party ? D.PARTIES[p.party]?.color || "#e7c463" : "#e7c463" };
    return [own, list[0], own, list[1] || list[0]];
  }
  return list;
}

// Daten für die 3D-Welt aus dem Spielstand
function carSpec(p) {
  const c = activeCar(p);
  if (!c) return null;
  const C = CARS[c.model];
  const t = tuneOf(c);
  const sp = tunedSpec(c, { speed: C.speed, accel: C.accel });
  const look = [t.felgen || "", t.tiefer ? "tief" : "", t.toenung ? "tint" : "", t.chip ? "chip" : ""].join("|");
  const T = tankInfo(c);
  return {
    id: c.id, model: c.model, style: C.style, color: carColor(c), speed: sp.speed, accel: sp.accel, grip: sp.grip, escort: !!C.escort, ev: !!C.ev, lease: !!C.lease,
    km: Math.round((c.km || 0) * 10) / 10, tune: t, look, sport: !!t.auspuff, dirt: Math.round(dirtOf(c) * 20) / 20, wax: (c.wax || 0) > 0,
    tank: T ? Math.round(T.frac * 1000) / 1000 : null, fuelPerM: fuelPerMeter(C),
  };
}
function rallySpec(g) {
  const r = rallyOf(g);
  if (!r?.podium) return null;
  const party = g.player.party ? D.PARTIES[g.player.party] : null;
  return { podium: true, crowd: Math.min(28, r.crowd), color: party?.color || "#e7c463", slogan: party ? `${party.short}: ${g.player.vorname} ${g.player.nachname}` : `${g.player.vorname} ${g.player.nachname} für Kesselbach` };
}
function npcFlags(g) {
  const S = g.server || {};
  return { hidden: [...Object.keys(S.banned || {}), ...Object.entries(S.kicked || {}).filter(([, d]) => d === g.day).map(([id]) => id)].filter((id) => id !== "p"), frozen: Object.keys(S.frozen || {}).filter((id) => id !== "p") };
}

// Stationen auf der Straße: was man dort direkt tun kann (statt am Handy)
const SPOT_UI = {
  atm: { icon: "wallet", sub: "Kontoauszug, Rechnungen überweisen", actions: [["atm_auszug"], ["atm_ueberweisen"]] },
  post: { icon: "mail", sub: "Briefe und Bewerbungen per Post", actions: [["post_einwerfen"]] },
  pfand: { icon: "refresh", sub: "Mülleimer mit Pfandflaschen", actions: [["pfand_sammeln"]] },
  bank: { icon: "smile", sub: "Hinsetzen, die Enten beobachten", actions: [["bank_sitzen"], ["pause", "nickerchen"]] },
};

export function World3D({ active = true, objective = null, onReady, topButtons = null, ghost = false, spectate = null }) {
  const ctx = useGame();
  const { g, run, setTab, setSub, openForm, nextDay, info, toast, settings, sfx } = ctx;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const joyRef = useRef(null);
  const knobRef = useRef(null);
  const miniRef = useRef(null);
  const worldRef = useRef(null);
  const poseRef = useRef(null);
  const gRef = useRef(g);
  gRef.current = g;
  const [hud, setHud] = useState({ mode: "city", near: null, npc: null, point: null, guest: null, car: false, citizen: null, speed: 0, nearHome: false, zone: "", clock: "" });
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const [fs, setFs] = useState(false);
  const fsOk = typeof document !== "undefined" && !!document.fullscreenEnabled;
  const [help, setHelp] = useState(false);
  // Daumen-Knöpfe (Handy): Sprint-Umschalter, Steuerung für den Knopf
  const [sprint, setSprint] = useState(false);
  const sprintRef = useRef(false);
  const toggleSprint = () => {
    sprintRef.current = !sprintRef.current;
    setSprint(sprintRef.current);
    inputRef.current?.setSprint(sprintRef.current);
  };
  const inputRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  // Taxifahrt (KesselRide): das Navi führt zum Fahrgast bzw. zu seinem Ziel
  const taxi = g.player.taxi;
  if (taxi) objective = { target: taxi.stage === "pickup" ? taxi.from : taxi.to, taxi: true };
  const objRef = useRef(objective);
  objRef.current = objective;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const [err, setErr] = useState(() => (webglAvailable() ? null : "nogl"));
  const [glLost, setGlLost] = useState(false);
  const [rebuild, setRebuild] = useState(0);
  // Mehrere Grafikabstürze kurz hintereinander: Qualität automatisch senken
  const lossesRef = useRef([]);
  const noteRef = useRef(null);
  const [open, setOpen] = useState(false);
  const btnRowRef = useRef(null);
  const [travel, setTravel] = useState(null);
  const [flying, setFlying] = useState(false);
  // Prolog-Flug: Bedienelemente ausblenden (Kinobild)
  useEffect(() => {
    document.body.classList.toggle("prolog-flight", flying);
    return () => document.body.classList.remove("prolog-flight");
  }, [flying]);
  const [fade, setFade] = useState(false);
  const [sleep, setSleep] = useState(false);
  const touch = useMemo(isTouch, []);
  const quality = useMemo(() => resolveQuality(settings.quality || "auto", touch), [settings.quality, touch]);
  noteRef.current = () => {
    const now = Date.now();
    lossesRef.current = [...lossesRef.current.filter((t) => now - t < 120000), now];
    if (lossesRef.current.length >= 2 && quality.name !== "niedrig") {
      lossesRef.current = [];
      // neue Leinwand + niedrige Qualität in einem Schritt (der alte Kontext ist verloren)
      setRebuild((n) => n + 1);
      ctx.setSettings((st) => ({ ...st, quality: "niedrig" }));
      toast({ msg: "Die 3D-Grafik war auf diesem Gerät instabil. Grafikqualität wurde automatisch auf „Niedrig“ gestellt.", tone: "neutral", ms: 5000 });
    }
  };
  const p = g.player;
  const accent = TIER_COLOR[D.RANKS[p.rank].tier] || TIER_COLOR[0];
  // Aussehen inkl. Geschlecht (Körperbau) und Alter (Größe, Haarfarbe im Alter)
  // figur: gewähltes Gesicht der echten Spielfigur („auto“ = aus Hautfarbe/Geschlecht, alte Spielstände)
  const look = outfitLook(p, { ...(p.look || lookFor(p.vorname + p.nachname)), gender: p.gender || "m", alter: p.alter ?? 30, figur: p.look?.figur || "auto" });

  const go = (nav) => {
    if (!nav) return;
    if (nav.form) return openForm();
    if (nav.sleep) return doSleep();
    if (nav.laptop) return ctx.openLaptop?.();
    if (nav.autohaus) return ctx.openAutohaus?.();
    if (nav.station) return ctx.openStation?.(worldRef.current?.carSpot?.() || null);
    if (nav.fahrschule) return ctx.openFahrschule?.();
    if (nav.more) return setOpen(true);
    if (nav.press) return ctx.openPress?.();
    if (nav.shop) return ctx.openShop?.(nav.shop);
    if (nav.reno) return ctx.openReno?.(["strom", "heizung", "waende", "boden"].includes(nav.reno) ? nav.reno : null);
    if (nav.rally) {
      // auf die Bühne stellen, Blick zum Publikum
      const w = worldRef.current;
      if (w && w.mode === "city" && !w.driving) w.teleport(L.RALLY.x, L.RALLY.z + 0.4, Math.PI);
      return ctx.openRally?.();
    }
    if (nav.tab) {
      setTab(nav.tab);
      if (nav.sub) setSub(nav.tab, nav.sub);
    }
  };
  const transition = (fn) => {
    setFade(true);
    inputRef.current?.reset();
    setTimeout(() => {
      fn();
      inputRef.current?.reset();
      setTimeout(() => setFade(false), 60);
    }, 230);
  };
  const doSleep = () => {
    if (gRef.current.pending.some((x) => x.type === "choice" || x.type === "quiz")) return;
    setSleep(true);
    worldRef.current?.sitDown();
    setTimeout(() => {
      nextDay(1);
      setTimeout(() => setSleep(false), 700);
    }, 650);
  };
  const enterBuilding = (id) => {
    const w = worldRef.current;
    const b = L.byId[id];
    if (!w || !b) return;
    if (!w.canEnter(id)) return go(b.nav);
    const o = isOpen(gRef.current, id, w.hours);
    if (!o.open) {
      sfx?.("fail");
      return toast({ title: `${b.name} ist geschlossen`, msg: `Öffnungszeiten: ${o.label}. Die Online-Dienste erreichst du über dein Handy.`, tone: "neutral", ms: 4200 });
    }
    sfx?.("tap");
    transition(() => w.enter(id, { g: gRef.current, seats: seats(gRef.current) }));
  };
  const leave = () => {
    const w = worldRef.current;
    if (!w || w.mode !== "interior") return;
    // Wer während der Schicht geht, bricht sie ab (kein Lohn)
    if (w.shift || shiftStore.get()) {
      shiftStore.lastKind = shiftStore.get()?.kind;
      w.cancelShift();
      shiftStore.finish(false);
      sfx?.("fail");
      const k = shiftStore.lastKind;
      toast(k === "unterricht" ? { title: "Unterricht verpasst", msg: "Du bist vor dem Ende gegangen – der Termin zählt nicht.", tone: "bad" } : k === "termin" ? { title: "Termin abgebrochen", msg: "Du bist gegangen, bevor du dran warst.", tone: "bad" } : { title: "Schicht abgebrochen", msg: "Du hast den Arbeitsplatz verlassen – für heute gibt es keinen Lohn.", tone: "bad" });
    }
    transition(() => w.exit());
  };
  const usePoint = (id) => {
    const w = worldRef.current;
    const pt = w?.roomPoint(id);
    if (!pt) return;
    if (pt.exit) return leave();
    // Drinnen gelten die Öffnungszeiten weiter (Bericht V-04): wer nach Ladenschluss noch im Gebäude ist,
    // kann nichts mehr erledigen – nur noch hinausgehen. Mitarbeiter (wie an der Tür) ausgenommen.
    const o = w.roomId ? isOpen(gRef.current, w.roomId, w.hours) : { open: true };
    if (!o.open) {
      sfx?.("fail");
      return toast({ title: `${L.byId[w.roomId]?.name || "Hier"} hat jetzt geschlossen`, msg: `Öffnungszeiten: ${o.label}. Bitte geh hinaus – die Online-Dienste erreichst du über dein Handy.`, tone: "neutral", ms: 4200 });
    }
    if (pt.kind === "ticket") {
      const n = 100 + ((gRef.current.day * 7 + 11) % 80);
      sfx?.("tap");
      return toast({ msg: `Deine Wartenummer: ${n}. Bitte warten Sie, bis Sie aufgerufen werden.`, tone: "neutral" });
    }
    if (pt.nav) return go(pt.nav);
    setOpen(true);
  };
  // Einsteigen nur mit Führerschein Klasse B (Dienstwagen/Staatskarosse mit Fahrer ausgenommen)
  const tryEnterCar = () => {
    const why = canDriveCar(gRef.current, activeCar(gRef.current.player));
    if (why !== true) return toast({ title: "Kein Führerschein", msg: why, tone: "neutral", ms: 4200 });
    if (banned(gRef.current) && !CARS[activeCar(gRef.current.player)?.model]?.lease) return toast({ title: "Fahrverbot", msg: "Du hast gerade Fahrverbot (Blitzer). Bis es abgelaufen ist, geht es zu Fuß, mit Bus oder Taxi weiter.", tone: "bad", ms: 4600 });
    if (worldRef.current?.enterCar()) sfx?.("engine");
  };
  const interact = (manual = false) => {
    // Kein Betreten „durch“ ein offenes Fenster hindurch (Enter auf einem Dialog-Knopf)
    if (!activeRef.current || document.querySelector(".modal-back, .sheet-full, .admin, .phone-open, .pause, .laptop-back")) return;
    const h = hudRef.current;
    const w = worldRef.current;
    if (h.mode === "drive") return w?.exitCar();
    if (h.mode === "city") {
      if (h.car) tryEnterCar();
      else if (h.near) enterBuilding(h.near);
      else if (h.citizen != null) talkCitizen(h.citizen);
      else if (h.npc) ctx.openTalk?.({ kind: "bot", id: h.npc });
      else if (h.stop != null) openTravel("bus");
      else if (manual) toast({ msg: "Hier ist nichts zum Benutzen. Geh zu einer Tür, einer Person oder einem Auto.", tone: "neutral", ms: 2600 });
    } else if (w?.shift) {
      // Schicht: am grünen Ring anpacken; sonst nur der Ausgang
      if (w.shiftAction()) sfx?.("tap");
      else if (h.point && w.roomPoint(h.point)?.exit) usePoint(h.point);
      else if (manual) toast({ msg: "Geh zum grünen Ring – dort ist deine nächste Aufgabe.", tone: "neutral", ms: 2400 });
    } else if (h.point) usePoint(h.point);
    else if (manual && h.mode === "interior") toast({ msg: "Geh zu einem leuchtenden Ring, um etwas zu tun.", tone: "neutral", ms: 2400 });
  };
  // Schnellreise: Bus (an der Haltestelle) oder Taxi (über die Minikarte)
  const openTravel = (mode) => {
    const w = worldRef.current;
    if (!w || w.mode !== "city" || w.driving || w.lesson) return;
    const h = hudRef.current;
    setTravel({ mode: mode || (h.stop != null ? "bus" : "taxi"), stop: h.stop, from: { x: w.player.position.x, z: w.player.position.z } });
  };
  const doTravel = (to) => {
    const w = worldRef.current;
    const T = travel;
    if (!w || !T) return;
    const r = ctx.act("reisen", { mode: T.mode, to, from: T.from });
    if (!r || r.error) return;
    setTravel(null);
    const b = L.byId[to];
    const d = L.door(b);
    const f = b.spot ? 1 : b.face || 1;
    setFade(true);
    setTimeout(() => {
      // Ankunft vor dem Eingang, Blick zum Gebäude
      w.teleport(d.x, d.z + f * 2.6, f > 0 ? Math.PI : 0);
      w.snapCamera();
      setFade(false);
      sfx?.("success");
    }, 380);
  };
  const talkCitizen = (i) => {
    worldRef.current?.waveCitizen(i);
    ctx.openTalk?.({ kind: "buerger", i });
  };
  // Blitzer: Bußgeldbescheid, Punkte, Blitzlicht auf dem Bildschirm
  const [flash, setFlash] = useState(0);
  const blitz = ({ cam, kmh }) => {
    setFlash(Date.now());
    sfx?.("camera");
    run((d) => {
      const r = speedTicket(d, cam, kmh);
      if (!r) return;
      if (d.player.taxi?.stage === "drive") d.player.taxi.flashed = true;
      toast({ title: `Geblitzt! ${Math.round(kmh)} km/h statt ${50}`, msg: r.msg + " Die Rechnung kommt per Post.", tone: "bad", ms: 6000 });
    });
  };
  const fuelEmpty = () => {
    const car = activeCar(gRef.current.player);
    const ev = !!CARS[car?.model]?.ev;
    toast({ title: ev ? "Akku leer" : "Tank leer", msg: ev ? "Das Auto rollt aus. Ruf den Pannendienst (Knopf in der Bedienleiste) und lade danach an der Kessel-Tank-Ladesäule." : "Das Auto rollt aus. Ruf den Pannendienst (Knopf in der Bedienleiste) und tank danach bei Kessel-Tank.", tone: "bad", ms: 6500 });
  };
  const pannendienst = () =>
    run((d) => {
      const r = breakdownHelp(d);
      if (r.error) return toast({ msg: r.error, tone: "neutral" });
      const T = tankInfo(activeCar(d.player));
      if (T) worldRef.current?.syncFuel(T.frac);
      toast({ title: r.title, msg: r.msg, tone: "neutral", deltas: r.deltas, ms: 5000 });
    });
  // Taxi: am Abholort bzw. Ziel anhalten (langsamer als 5 km/h, höchstens 9 m von der Tür)
  const taxiTick = (w) => {
    const R = gRef.current.player.taxi;
    if (!R || !w.driving || !w.car || Math.abs(w.car.speed) > 1.4) return;
    const id = R.stage === "pickup" ? R.from : R.to;
    const d = L.door(L.byId[id]);
    if (Math.hypot(d.x - w.car.x, d.z - w.car.z) > 9) return;
    if (R.stage === "pickup") {
      run((dd) => {
        const r = rideStep(dd);
        if (r) toast({ title: "KesselRide", msg: r.msg, tone: "good", ms: 4200 });
      });
      sfx?.("success");
    } else {
      const secs = R.t0 ? (Date.now() - R.t0) / 1000 : 60;
      run((dd) => {
        const r = rideFinish(dd, { secs, bumps: R.bumps || 0, flashed: !!R.flashed });
        if (!r.error) toast({ title: "Fahrt beendet", msg: r.msg, tone: "good", deltas: r.deltas, ms: 6000 });
      });
      sfx?.("coin");
    }
  };
  const actRef = useRef({});
  actRef.current = { interact, blitz, fuelEmpty };

  // Stadt erst bauen, nachdem der Ladebildschirm einmal gezeichnet wurde (sonst
  // blockiert der Aufbau den Hauptthread, bevor die Ladeanzeige sichtbar ist)
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    let t = 0;
    let gone = false;
    const r = requestAnimationFrame(() => {
      t = setTimeout(() => {
        // Schilder, Namensschilder und Displays werden einmalig auf Canvas gezeichnet:
        // vorher die Spielschrift laden, sonst steht dort dauerhaft die gequetschte
        // Ersatzschrift. Höchstens 1,5 s warten (ohne Internet bleibt die Ersatzschrift).
        const F = document.fonts;
        const wait = F?.load ? Promise.all(['700 40px "Barlow Condensed"', '400 22px "Barlow Condensed"', '700 20px "IBM Plex Mono"'].map((f) => F.load(f).catch(() => null))) : Promise.resolve();
        // Echte Menschen (Rocketbox-Figuren) laden; klappt das nicht in 15 s, bleiben die gebauten Figuren
        // Das gewählte Gesicht nachladen, falls die Charaktererstellung den Grundbestand schon ohne es gestartet hat
        const people = loadPeople({ base: "assets/people/", tier: quality.name, touch: quality.touch, extra: [look.figur], roles: [JOB_ROLE[g.player.job?.id]] })
          .then((ok) => (ok && look.figur && look.figur !== "auto" ? ensureAvatar(look.figur).then(() => ok) : ok))
          .catch(() => false);
        // Fotohimmel (zwei kleine Bilder) gleich mitladen, damit das erste Bild schon stimmt
        const sky = quality.name === "niedrig" ? null : loadSkyMaps();
        // Oberflächenfotos (Asphalt, Platten, Putz, Stein, Dach) vor dem Bau der Stadt
        const tex = loadPhotoTextures(quality.name, undefined, quality.touch, quality.ultra);
        const models = loadModels(quality.name, undefined, quality.ultra);
        // Fensterblicke und Wandbilder (echte Fotos, zusammen ≈ 0,5 MB)
        const roomPhotos = loadRoomPhotos(quality.name).catch(() => false);
        // Ultra-Pakete öffnen (nur das Inhaltsverzeichnis; die Dateien liest die Welt bei Bedarf)
        const ultra = quality.ultra ? ultraInit().catch(() => null) : null;
        Promise.all([Promise.race([wait, new Promise((ok) => setTimeout(ok, 1500))]), Promise.race([Promise.all([people, sky, tex, models, ultra, roomPhotos]), new Promise((ok) => setTimeout(ok, 15000))])]).then(() => {
          if (!gone) setPainted(true);
        });
      }, 0);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(r);
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    if (err || !painted) return;
    let world;
    try {
      world = new CityWorld(canvasRef.current, {
        housing: gRef.current.player.housing,
        rank: gRef.current.player.rank,
        look,
        accent,
        name: "Du",
        start: poseRef.current || gRef.current.world,
        quality,
        clock: Number.isFinite(gRef.current.clock) ? gRef.current.clock : 7,
      });
    } catch (e) {
      console.warn(e);
      setErr("nogl");
      return;
    }
    worldRef.current = world;
    window.__praesimWorld = world;
    // Grafikabsturz (Speicher knapp, App im Hintergrund): dunkle Meldung statt weißem Bild,
    // nach kurzer Zeit wird die Stadt mit neuem Kontext komplett neu aufgebaut.
    const cv = canvasRef.current;
    let lostTimer = null;
    const onLost = (e) => {
      e.preventDefault();
      setGlLost(true);
      noteRef.current?.();
      clearTimeout(lostTimer);
      lostTimer = setTimeout(() => setRebuild((n) => n + 1), 2500);
    };
    const onRestored = () => {
      clearTimeout(lostTimer);
      setGlLost(false);
      world.resize();
    };
    cv.addEventListener("webglcontextlost", onLost);
    cv.addEventListener("webglcontextrestored", onRestored);
    world.onEvent = (e, arg) => {
      if (e === "radio") return arg >= 0 ? radioPlay(arg) : radioStop();
      if (e === "blitz") return actRef.current.blitz?.(arg);
      if (e === "fuelEmpty") return actRef.current.fuelEmpty?.();
      if (e === "crash" && gRef.current.player.taxi?.stage === "drive") ctxRef.current.run((d) => d.player.taxi && (d.player.taxi.bumps = (d.player.taxi.bumps || 0) + 1));
      ctxRef.current.sfx?.(e === "crash" ? "fail" : e);
    };
    world.onLesson = (e) => ctxRef.current.onLesson?.(e);
    world.syncBots(gRef.current.bots, gRef.current.day);
    world.setHome(gRef.current.player.housing, gRef.current.player.reno);
    world.setEffects(cityEffects(gRef.current));
    world.setRally(rallySpec(gRef.current));
    world.setCar(carSpec(gRef.current.player), gRef.current.world?.car);
    world.setNpcFlags(npcFlags(gRef.current));
    world.setCompanions({ pet: gRef.current.player.pet, guards: gRef.current.player.bodyguards });
    world.setGhost(ghostRef.current);
    for (const r of net.netState.get().players) world.upsertRemote(r.id, r.name, r.look, r.rank);
    world.city.setPosters(posterList(gRef.current));
    world.setWaypoint(objRef.current);
    let readySent = false;
    const toggleFs = () => {
      if (!document.fullscreenEnabled) return;
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    };
    const input = attachControls({
      canvas: canvasRef.current,
      joy: joyRef.current,
      knob: knobRef.current,
      onInteract: () => actRef.current.interact(),
      onToggleFull: toggleFs,
      // Tasten im Auto: C Kamera, L Licht, , . Blinker, X Warnblinker, V Wischer, B Radio,
      // G Gurt, Z Zündung (Motor), H Hupe, 1–4 = P R N D (M bleibt das Handy)
      onCarKey: (k) => {
        const w = worldRef.current;
        if (!w?.driving) return false;
        if (k === "handbrake-test") return true;
        const map = { c: ["cam"], l: ["lights"], ",": ["ind", -1], ".": ["ind", 1], x: ["hazard"], v: ["wipers"], b: ["radio"], g: ["belt"], z: ["engine"], 1: ["gear", "P"], 2: ["gear", "R"], 3: ["gear", "N"], 4: ["gear", "D"] };
        if (k === "h") {
          ctxRef.current.sfx?.("horn");
          return true;
        }
        const a = map[k];
        if (!a) return false;
        const msg = w.carCmd(...a);
        if (msg) ctxRef.current.toast?.({ msg, tone: "neutral", ms: 1600 });
        return true;
      },
    });
    inputRef.current = input;
    input.setSprint(sprintRef.current);
    // nur für automatische Tests: Joystick-Zustand direkt setzen
    try {
      if (localStorage.getItem("praesim-test")) window.__praesimInput = input.state;
    } catch {
      /* egal */
    }
    let raf = 0, last = performance.now(), hudT = 1, miniT = 1, botT = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      // Verdeckt (Handy/Pause am Handy) oder Tab im Hintergrund: nichts rechnen, Akku sparen
      if (document.hidden || !activeRef.current) return;
      botT += dt;
      if (botT > 0.5) {
        botT = 0;
        world.syncBots(gRef.current.bots, gRef.current.day);
      }
      world.update(dt, input.state);
      world.render();
      // Motorklang folgt der Drehzahl (Elektroauto: leises Surren nach Tempo)
      const dv = world.driving && world.car?.drive;
      if (dv && dv.engine) {
        const lvl = dv.ev ? Math.min(1, Math.abs(dv.speed) / Math.max(8, dv.vmax)) * 0.45 : Math.max(0, Math.min(1, (dv.rpm - 800) / 5600));
        engineSound(lvl, (world.car.spec?.style === "lkw" || world.car.spec?.style === "bus" ? "lkw" : world.car.spec?.style || "pkw") + (world.car.spec?.sport ? "+sport" : ""));
      } else if (world.driving && world.car && !dv) engineSound(Math.min(1, Math.abs(world.car.speed) / Math.max(8, world.car.spec?.speed || 20)), world.car.spec?.style || "pkw");
      else engineSound(-1);
      if (world.mode === "city") net.sendPos(world.player.position.x, world.player.position.z, world.player.rotation.y, world.driving ? "drive" : world.moving ? (world.running ? "run" : "walk") : "idle");
      hudT += dt;
      if (hudT > 0.15) {
        hudT = 0;
        const n = { ...world.nearby(), clock: fmtClock(world.hours) };
        n.cspot = world.mode === "city" ? world.carSpot?.() || null : null;
        n.dry = !!(world.driving && world.fuelEmpty);
        taxiTick(world);
        setHud((prev) => (prev.mode === n.mode && prev.near === n.near && prev.npc === n.npc && prev.point === n.point && prev.guest === n.guest && prev.zone === n.zone && prev.clock === n.clock && prev.car === n.car && prev.citizen === n.citizen && prev.speed === n.speed && prev.nearHome === n.nearHome && prev.stop === n.stop && prev.spot === n.spot && prev.drive === n.drive && prev.cspot === n.cspot && prev.dry === n.dry ? prev : n));
        worldClock.hours = world.hours;
        worldClock.pos = world.mode === "city" ? { x: world.player.position.x, z: world.player.position.z } : worldClock.pos;
        ctxRef.current.checkNight?.(world.hours);
        const wp = world.waypointInfo();
        worldStatus.set({ zone: n.zone, clock: n.clock, mode: n.mode, room: n.room || null, near: n.near || (n.nearHome ? "home" : null), wp: wp ? { ...wp, dist: wp.dist == null ? null : Math.round(wp.dist), rel: wp.rel == null ? null : Math.round((wp.rel * 180) / Math.PI / 5) * 5 } : null });
        if (!readySent && world.time > 0.25) {
          readySent = true;
          worldStatus.set({ ready: true });
          readyRef.current?.();
          // Prolog bei einem neuen Spiel: Kameraflug über Kesselbach mit gesprochener Einführung
          let testMode = false;
          try {
            testMode = !!localStorage.getItem("praesim-test") && !localStorage.getItem("praesim-prolog");
          } catch {
            /* egal */
          }
          if (gRef.current.prolog === false && !testMode && world.startFlyover(11)) {
            setFlying(true);
            const P = gRef.current.player;
            const kid = (P.alter ?? 30) < 14;
            say(kid ? `Willkommen in Kesselbach, ${P.vorname}! Hier wächst du auf: Kita, Schule, der Bürgerpark am See und ganz viele neue Freunde. Der goldene Pfeil über deinem Kopf zeigt dir immer, wohin es als Nächstes geht.` : `Willkommen in Kesselbach, ${P.vorname}! Jobcenter, Rathaus, Schule, Kiosk, Autohaus und der Bürgerpark am See: Hier beginnt dein Leben. Der goldene Pfeil über deinem Kopf zeigt dir immer dein nächstes Ziel, und mit dem Bus kommst du schnell überall hin.`, "sprecher");
            // Überspringen nur über den Hinweis „Tippen zum Überspringen“ (oder Leertaste/Esc) –
            // nicht bei jeder Berührung, sonst bricht schon der Tipp auf „Spiel starten“ die
            // gesprochene Einführung sofort ab
            const skip = (e) => {
              if (e.key === " " || e.key === "Escape" || e.key === "Enter") world.skipFlyover();
            };
            window.addEventListener("keydown", skip);
            world.onFlyEnd = () => {
              window.removeEventListener("keydown", skip);
              setFlying(false);
              run((d) => {
                d.prolog = true;
              });
            };
          }
        }
      }
      miniT += dt;
      if (miniT > 0.2 && world.mode === "city") {
        miniT = 0;
        drawMinimap(miniRef.current, world);
      }
    };
    // Shader zuerst parallel vorkompilieren (der Ladebildschirm bleibt flüssig),
    // spätestens nach 6 s startet die Stadt trotzdem
    let alive = true;
    Promise.race([world.precompile(), new Promise((r) => setTimeout(r, 6000))]).then(() => {
      if (alive) raf = requestAnimationFrame(loop);
    });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => world.resize()) : null;
    ro?.observe(wrapRef.current);
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    const saveT = setInterval(() => {
      const pose = world.pose();
      const h = Math.round(world.hours * 100) / 100;
      const car = world.carPose();
      const km = world.carKm;
      world.carKm = 0;
      run((d) => {
        d.world = { ...pose, car };
        d.clock = h;
        if (km > 0) driveKm(d, km);
      });
    }, 15000);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearInterval(saveT);
      ro?.disconnect();
      clearTimeout(lostTimer);
      cv.removeEventListener("webglcontextlost", onLost);
      cv.removeEventListener("webglcontextrestored", onRestored);
      setGlLost(false);
      document.removeEventListener("fullscreenchange", onFs);
      input.detach();
      engineSound(-1);
      radioStop();
      // laufende Fahrstunde endet mit der Welt (z. B. Grafik-Neuaufbau)
      if (world.lesson) world.endLesson(false);
      const pose = { ...world.pose(), car: world.carPose() };
      const km = world.carKm;
      poseRef.current = pose;
      world.dispose();
      worldRef.current = null;
      if (window.__praesimWorld === world) window.__praesimWorld = null;
      run((d) => {
        d.world = pose;
        if (km > 0) driveKm(d, km);
      });
    };
  }, [quality.name, quality.ultra, err, rebuild, painted]);

  // Position sichern, sobald die Welt pausiert (Handy, Pause) oder die App in den Hintergrund geht
  useEffect(() => {
    if (active || !worldRef.current) return;
    const pose = { ...worldRef.current.pose(), car: worldRef.current.carPose() };
    const h = Math.round(worldRef.current.hours * 100) / 100;
    run((d) => {
      d.world = pose;
      d.clock = Math.max(Number.isFinite(d.clock) ? d.clock : 7, h);
    });
  }, [active]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && worldRef.current) {
        const pose = worldRef.current.pose();
        run((d) => (d.world = pose));
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);
  // Haus (mit Renovierungsstand), Innenraum, Auto, Folgen der Politik, Kundgebung
  const renoKey = p.reno ? [p.reno.strom, p.reno.heizung, p.reno.waende, p.reno.boden, p.reno.farbe, p.reno.moebel.join(",")].join("|") : "";
  useEffect(() => {
    worldRef.current?.setHome(p.housing, p.reno);
  }, [p.housing, renoKey]);
  useEffect(() => {
    const w = worldRef.current;
    if (w?.mode === "interior" && w.roomId === "home") w.refreshRoom({ g: gRef.current, seats: seats(gRef.current) });
  }, [renoKey, p.housing]);
  const effKey = effectsKey(cityEffects(g));
  useEffect(() => {
    worldRef.current?.setEffects(JSON.parse(effKey));
  }, [effKey]);
  const rallyKey = JSON.stringify(rallySpec(g));
  useEffect(() => {
    worldRef.current?.setRally(JSON.parse(rallyKey));
  }, [rallyKey]);
  const carKey = JSON.stringify(carSpec(p));
  useEffect(() => {
    worldRef.current?.setCar(JSON.parse(carKey), gRef.current.world?.car);
  }, [carKey]);
  const flagKey = JSON.stringify(npcFlags(g));
  useEffect(() => {
    worldRef.current?.setNpcFlags(JSON.parse(flagKey));
  }, [flagKey]);
  const ghostRef = useRef(ghost);
  ghostRef.current = ghost;
  useEffect(() => {
    worldRef.current?.setGhost(ghost);
  }, [ghost]);
  useEffect(() => {
    worldRef.current?.spectate(spectate?.id || null);
  }, [spectate?.id]);
  // Waschanlage: Portal fährt über das Auto, danach ist es sauber
  useEffect(() => {
    const on = () => worldRef.current?.city?.station?.startWash(6);
    worldBus.addEventListener("wash", on);
    return () => worldBus.removeEventListener("wash", on);
  }, []);
  useEffect(() => {
    const on = (e) => worldRef.current?.rallyReact(e.detail.reaction);
    worldBus.addEventListener("rally", on);
    // Online-Mitspieler in der Stadt
    const onPos = (e) => {
      const w = worldRef.current;
      const r = e.detail;
      if (!w || r.ghost) return;
      w.upsertRemote(r.id, r.name, r.look, r.rank);
      w.remoteState(r.id, r.x, r.z, r.ry, r.anim === "run" ? "run" : r.anim === "walk" || r.anim === "drive" ? "walk" : "idle");
    };
    net.netBus.addEventListener("pos", onPos);
    const unsub = net.netState.sub(() => {
      const w = worldRef.current;
      if (!w) return;
      const ids = new Set(net.netState.get().players.filter((x) => !x.ghost).map((x) => x.id));
      for (const id of [...w.remotes.keys()]) if (!ids.has(id)) w.removeRemote(id);
    });
    return () => {
      worldBus.removeEventListener("rally", on);
      net.netBus.removeEventListener("pos", onPos);
      unsub();
    };
  }, []);
  useEffect(() => {
    worldRef.current?.setPlayer({ rank: p.rank, look, accent });
  }, [p.rank, accent, JSON.stringify(look)]);
  // Hund und Leibwächter in der Stadt
  useEffect(() => {
    worldRef.current?.setCompanions({ pet: p.pet, guards: p.bodyguards });
  }, [p.pet?.kind, !!p.bodyguards]);
  // Selfie-Modus: Kamera vor das Gesicht, Foto auf Klipp posten oder speichern
  const [selfie, setSelfie] = useState(false);
  const [photo, setPhoto] = useState(null);
  const startSelfie = () => {
    if (worldRef.current?.setSelfie(true)) {
      setSelfie(true);
      sfx?.("tap");
    } else toast({ msg: "Selfies gehen nur draußen zu Fuß.", tone: "neutral" });
  };
  const endSelfie = () => {
    worldRef.current?.setSelfie(false);
    setSelfie(false);
    setPhoto(null);
  };
  const shoot = () => {
    const url = worldRef.current?.snapshot();
    sfx?.("tap");
    if (url) setPhoto(url);
  };
  const postSelfie = () => {
    const r = run((d) => {
      const P = d.player;
      if (d.today.selfie) return { error: "Heute schon ein Selfie gepostet." };
      d.today.selfie = true;
      const gain = Math.round(15 + (P.followers || 0) * 0.01 + (P.beliebtheit || 0) * 1.5 + Math.random() * 40);
      P.followers = (P.followers || 0) + gain;
      P.psyche = Math.min(100, (P.psyche || 0) + 2);
      return { gain };
    });
    if (r?.error) toast({ msg: r.error, tone: "neutral" });
    else if (r) toast({ title: "Auf Klipp gepostet", msg: `+${r.gain} Follower für dein Selfie aus Kesselbach.`, tone: "good" });
    endSelfie();
  };
  // Neuer Tag: Man wacht zu Hause auf – nicht dort auf der Straße, wo man „Tag beenden“
  // gedrückt hat. (Drinnen in einem anderen Gebäude ebenso; im Auto/Fahrstunde nicht.)
  const lastDay = useRef(g.day);
  useEffect(() => {
    const w = worldRef.current;
    const prev = lastDay.current;
    lastDay.current = g.day;
    if (!w || !w.player || g.day <= prev || w.driving || w.lesson || inJail(gRef.current)) return;
    const ws = worldStatus.get();
    if (ws.room === "home" || ws.near === "home") return;
    if (w.shift) {
      w.cancelShift();
      shiftStore.finish(false);
    }
    const d = L.door(L.byId.home);
    const f = L.byId.home.face || 1;
    if (w.mode === "interior") w.exit();
    w.teleport(d.x, d.z + f * 2.2, f > 0 ? 0 : Math.PI);
    w.snapCamera();
    toast({ title: "Guten Morgen", msg: "Du bist zu Hause aufgewacht.", tone: "neutral", ms: 2600 });
  }, [g.day]);
  // Neuer Beruf: Kleidung der Kollegen (z. B. Feuerwehr-Uniform) im Hintergrund nachladen
  const jobRole = JOB_ROLE[g.player.job?.id];
  useEffect(() => {
    if (jobRole) ensureRole(jobRole);
  }, [jobRole]);
  // Uhrzeit aus dem Spielstand übernehmen (neuer Tag = 7 Uhr, Aktionen kosten Zeit)
  useEffect(() => {
    const w = worldRef.current;
    if (!w) return;
    const h = Number.isFinite(g.clock) ? g.clock : 7;
    if (Math.abs(w.hours - h) > 0.02) w.setClock(h);
    worldClock.hours = h;
  }, [g.day, g.clock]);
  useEffect(() => {
    worldRef.current?.setWaypoint(objective);
  }, [objective?.target, objective?.point]);
  // Einkaufswagen im Laden: 3D-Wagen vor der Figur, mit sichtbarer Ware
  useEffect(() => shopCart.sub(() => worldRef.current?.setCartItems(shopCart.count())), []);
  // Schicht vor Ort: neue Schicht → ins Gebäude (falls nötig) und Aufgaben in der Welt starten
  useEffect(
    () =>
      shiftStore.sub(() => {
        const S = shiftStore.get();
        const w = worldRef.current;
        if (!S || S.running || !w) return;
        shiftStore.update({ running: true });
        const begin = () => {
          const ok = w.startShift(S, (e) => {
            if (e.msg) {
              sfx?.("tap");
              toast({ msg: e.msg, tone: "neutral", ms: 3200 });
              return;
            }
            if (e.done) {
              sfx?.("success");
              shiftStore.finish(true, e.quiz ? { quiz: e.quiz } : undefined);
              return;
            }
            // Schule: Aufgabenblatt öffnen (Heft, Tafel, Klassenarbeit); die Welt pausiert so lange
            if (e.quiz) {
              quizStore.open(e.quiz).then((res) => worldRef.current?.shiftQuizDone(res));
              return;
            }
            shiftStore.update({ i: e.i, n: e.n, label: e.label, prog: e.prog, working: e.working, near: e.near, carrying: e.carrying });
          });
          if (!ok) shiftStore.finish(false);
        };
        if (w.mode === "interior" && w.roomId === S.place) begin();
        else {
          if (w.mode === "interior") w.exit();
          if (!w.canEnter(S.place)) return shiftStore.finish(false);
          transition(() => {
            w.enter(S.place, { g: gRef.current, seats: seats(gRef.current) });
            setTimeout(begin, 120);
          });
        }
      }),
    []
  );
  const shift = useShift();
  // Ohne WebGL gilt die Welt sofort als bereit (Ladebildschirm schließen)
  useEffect(() => {
    if (err) {
      worldStatus.set({ ready: true, zone: "Kesselbach", mode: "city" });
      readyRef.current?.();
    }
  }, [err]);
  const posterKey = JSON.stringify(posterList(g));
  useEffect(() => {
    worldRef.current?.city.setPosters(JSON.parse(posterKey));
  }, [posterKey]);
  // Steuerungshilfe erst nach der Kapitel-Einblendung zeigen, dann wieder ausblenden
  useEffect(() => {
    const a = setTimeout(() => setHelp(true), 5600);
    const b = setTimeout(() => setHelp(false), 15600);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, []);
  // Karte am Handy eingeklappt starten, am PC aufgeklappt; bei neuem Ort zurücksetzen
  useEffect(() => {
    setOpen(false);
  }, [hud.near, hud.npc, hud.point, hud.guest, hud.mode]);
  useEffect(() => {
    if (hud.npc) worldRef.current?.waveAt(hud.npc);
  }, [hud.npc]);

  const inside = hud.mode === "interior";
  const driving = hud.mode === "drive";
  const lessonCls = driving ? worldRef.current?.lesson?.cls || null : null;
  const myCar = activeCar(p);
  useEffect(() => {
    document.body.classList.toggle("is-driving", !!driving);
    document.body.classList.toggle("in-lesson", !!lessonCls);
    // Höhe der Bedienleiste merken: die Fahrlehrer-Box steht in der Fahrstunde darüber
    let ro = null;
    const dash = driving && document.querySelector(".w-dash");
    if (dash && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => document.body.style.setProperty("--dash-h", Math.ceil(dash.getBoundingClientRect().height) + "px"));
      ro.observe(dash);
    }
    return () => {
      ro?.disconnect();
      document.body.classList.remove("is-driving", "in-lesson");
      document.body.style.removeProperty("--dash-h");
    };
  }, [driving, lessonCls]);
  // Auto-Bedienung: Zustand aus der Welt (wird über hud.drive neu gezeichnet)
  const cs = (driving && worldRef.current?.carState()) || { engine: false, gear: "P", lights: 0, ind: 0, hazard: false, wipers: 0, belt: false, radio: -1, handbrake: true, cam: "chase", cockpit: false };
  const carCmd = (c, a) => {
    const m = worldRef.current?.carCmd(c, a);
    if (m) toast({ msg: m, tone: "neutral", ms: 1600 });
  };
  const carName = lessonCls ? `Fahrschule · ${FS_CLASSES[lessonCls].fahrzeug}` : myCar ? CARS[myCar.model].name : "Auto";
  const speedo = (
    <span className="w-speedo num" id="w-speed">
      {hud.speed}
      <small>km/h</small>
    </span>
  );
  const gears = (
    <div className={`w-gears ${touch ? "w-gears-v" : ""}`} role="group" aria-label="Wählhebel">
      {["P", "R", "N", "D"].map((gk) => (
        <button key={gk} className={`w-gear ${cs.gear[0] === gk ? "on" : ""}`} onClick={() => carCmd("gear", gk)} id={`w-gear-${gk}`} aria-pressed={cs.gear[0] === gk}>
          {gk === "D" && cs.gear[0] === "D" ? cs.gear : gk}
        </button>
      ))}
    </div>
  );
  // Pedale: gedrückt halten (mehrere Finger gleichzeitig möglich)
  const holdPedal = (k) => {
    const set = (v) => {
      const st = inputRef.current?.state;
      if (st) st[k] = k === "handbrake" ? !!v : v;
    };
    return {
      onPointerDown: (e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        e.currentTarget.classList.add("on");
        set(1);
      },
      onPointerUp: (e) => {
        e.currentTarget.classList.remove("on");
        set(0);
      },
      onPointerCancel: (e) => {
        e.currentTarget.classList.remove("on");
        set(0);
      },
      onContextMenu: (e) => e.preventDefault(),
    };
  };
  const citizen = !inside && hud.citizen != null ? citizenOf(g, hud.citizen) : null;
  const stop = !inside && !driving && hud.stop != null ? L.BUS_STOPS[hud.stop] : null;
  const spot = !inside && !driving && hud.spot ? L.STREET_SPOTS.find((x) => x.id === hud.spot) : null;
  const B = !inside && hud.near ? L.byId[hud.near] : null;
  useRowOverflow(btnRowRef, `${B?.id || ""}|${open}|${p.rank}|${p.alter}`);
  const bot = hud.npc ? person(g, hud.npc) : null;
  const pt = inside && hud.point && !shiftStore.get() ? worldRef.current?.roomPoint(hud.point) : null;
  const guest = inside && hud.guest != null ? worldRef.current?.roomGuest(hud.guest) : null;
  const visibleActions = (list) =>
    (list || []).filter(([id, arg]) => {
      const i = info(id, arg);
      return i && !(typeof i.ok === "string" && RANK_GATE.test(i.ok));
    });
  const canEnter = B && worldRef.current?.canEnter(B.id);
  const bOpen = canEnter ? isOpen(g, B.id, worldClock.hours) : null;
  const choiceOpen = g.pending.some((x) => x.type === "choice" || x.type === "quiz");
  // Interaktionspunkte zeigen aktuelle Werte (Vorrat, ungelesene Post)
  const pointLabel = (x) => {
    if (!x) return "";
    if (x.id === "post") return `Briefkasten · ${g.mail.filter((m) => !m.read).length} ungelesen`;
    if (x.id === "kueche") return `Küche · ${plural(p.vorrat, "Mahlzeit", "Mahlzeiten")} im Vorrat`;
    return x.label;
  };

  if (err)
    return (
      <div className="world world-game world-nogl" id="world3d" data-mode="city">
        <div className="world-err">
          <Icon name="alert" size={22} />
          <p>Dein Gerät oder Browser unterstützt kein WebGL. Die 3D-Stadt kann hier nicht angezeigt werden – alles Weitere erreichst du über dein Handy (Knopf unten rechts).</p>
          <div className="flex gap-2 flex-wrap justify-center">
            <Btn small onClick={() => setTab("leben")}>Handy öffnen</Btn>
            {(p.alter ?? 30) >= 18 && <Btn small kind="ghost" onClick={openForm}>Bürgergeld-Antrag</Btn>}
          </div>
        </div>
      </div>
    );

  return (
    <div ref={wrapRef} className={`world world-game ${touch ? "world-touch" : "world-desk"} ${inside ? "world-inside" : ""} ${selfie ? "world-selfie" : ""}`} id="world3d" data-mode={hud.mode}>
      <canvas key={rebuild} ref={canvasRef} className="world-canvas" aria-label="3D-Stadt Kesselbach. Mit WASD oder Joystick bewegen." />
      {glLost && (
        <div className="w-lost" role="status" id="w-lost">
          <span className="w-lost-spin" aria-hidden="true" />
          3D-Grafik wird neu geladen …
        </div>
      )}
      {travel && <TravelMap mode={travel.mode} from={travel.from} stopName={travel.stop != null ? L.BUS_STOPS[travel.stop]?.name : null} onPick={doTravel} onClose={() => setTravel(null)} onMode={(m) => setTravel((t) => t && { ...t, mode: m })} />}
      {selfie && !photo && (
        <div className="w-selfie-bar" id="w-selfie-bar">
          <button className="w-shutter" onClick={shoot} id="w-shutter" aria-label="Foto aufnehmen" />
          <Btn small kind="ghost" onClick={endSelfie} id="w-selfie-close">
            Fertig
          </Btn>
        </div>
      )}
      {photo && (
        <div className="w-selfie-prev" id="w-selfie-prev">
          <div className="grid gap-3 justify-items-center">
            <img src={photo} alt="Dein Selfie in Kesselbach" />
            <div className="flex gap-2">
              <Btn onClick={postSelfie} id="w-selfie-post">
                Auf Klipp posten
              </Btn>
              <a className="btn btn-ghost" href={photo} download="selfie-kesselbach.jpg" id="w-selfie-save">
                Speichern
              </a>
              <Btn kind="ghost" onClick={() => setPhoto(null)}>
                Nochmal
              </Btn>
            </div>
          </div>
        </div>
      )}
      {shift && (
        <div className="w-shift" id="w-shift" role="status">
          <div className="w-shift-top">
            <Icon name={shift.kind === "unterricht" ? "grad" : shift.kind === "termin" ? "heart" : "briefcase"} size={14} />
            <b className="truncate">{shift.title}</b>
            <span className="num w-shift-step">
              {Math.min((shift.i || 0) + 1, shift.n || 1)}/{shift.n || 1}
            </span>
          </div>
          <div className="w-shift-task">
            {shift.carrying && <Icon name="package" size={14} />} {shift.label}
          </div>
          <div className="w-shift-bar" aria-hidden="true">
            <span style={{ width: `${Math.round((shift.prog || 0) * 100)}%` }} />
          </div>
          <div className="w-shift-hint">{shift.working ? (shift.kind === "arbeit" ? "Bei der Arbeit … stehen bleiben" : "Einen Moment … nicht weglaufen") : shift.near ? (touch ? "Jetzt „Aktion“ drücken" : "Jetzt E drücken") : "Geh zum grünen Ring"}</div>
          <button
            className="w-shift-x"
            id="w-shift-cancel"
            onClick={() => {
              worldRef.current?.cancelShift();
              shiftStore.finish(false);
              toast({ title: shift.kind === "arbeit" ? "Schicht abgebrochen" : "Abgebrochen", msg: shift.kind === "arbeit" ? "Ohne fertige Schicht gibt es keinen Lohn." : "Das zählt heute nicht.", tone: "neutral" });
            }}
          >
            Abbrechen
          </button>
        </div>
      )}
      {inJail(g) && <div className="jail-banner" id="jail-banner">JVA Kesselbach · bis Tag {p.jail.until} · Kaution im Handy unter „Action“</div>}
      {flying && (
        <button className="w-prolog" id="w-prolog" onClick={() => (stopSpeech(), worldRef.current?.skipFlyover())}>
          Willkommen in Kesselbach · Tippen zum Überspringen
        </button>
      )}
      <div className={`w-fade ${fade || sleep ? "on" : ""}`} aria-hidden="true">
        {sleep && (
          <span className="w-sleep">
            <Icon name="moon" size={22} /> Gute Nacht …
          </span>
        )}
      </div>
      <div className="w-tr">
        <div className="w-mini-wrap">
          {!inside ? <canvas ref={miniRef} className="w-mini" aria-label="Minikarte · antippen für Schnellreise" role="button" tabIndex={0} id="w-mini" onClick={() => openTravel()} /> : <div className="w-mini w-mini-room"><Icon name="building" size={22} /><span>{hud.zone}</span></div>}
        </div>
        <span className={`w-chip num ${hud.clock && Number(hud.clock.slice(0, 2)) >= 22 || Number(hud.clock?.slice(0, 2)) < 5 ? "w-chip-late" : ""}`} id="w-clock">
          <Icon name="clock" size={13} /> {hud.clock} · {fmtDay(g.day).replace(/\d{4}$/, "")}
        </span>
        <span className="w-chip w-zone" id="w-zone">
          <Icon name={inside ? "building" : "globe"} size={12} /> {inside ? hud.zone : hud.zone}
        </span>
        {!inside && !driving && (
          <button className="w-chip" onClick={startSelfie} id="w-selfie" aria-label="Selfie-Modus">
            <Icon name="video" size={12} /> Selfie
          </button>
        )}
        <div className="w-btns">
          {topButtons}
          {fsOk && (
            <button className="w-btn" onClick={() => (document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.().catch(() => {}))} aria-label={fs ? "Vollbild verlassen" : "Vollbild"} id="w-full">
              {/* eigenes Vollbild-Symbol (vorher Vorspul-Pfeile – sah aus wie ein zweiter Vorspul-Knopf) */}
              <Icon name={fs ? "minimize" : "maximize"} size={16} />
            </button>
          )}
          <button className="w-btn" onClick={() => setHelp((h) => !h)} aria-label="Steuerung anzeigen" id="w-help">
            <Icon name="info" size={16} />
          </button>
        </div>
      </div>
      {inside && (
        <button className="w-exit" onClick={leave} id="w-exit">
          <Icon name="left" size={15} /> Verlassen
        </button>
      )}
      {help && (
        <div className="w-help" role="note" onClick={() => setHelp(false)}>
          {touch ? (
            <>
              <b>Linke Hälfte</b>: Daumen aufsetzen = Joystick · <b>rechte Hälfte wischen</b>: Kamera drehen · <b>Aktion</b>: betreten, sprechen, einsteigen · <b>Sprint</b>: rennen · goldene Säule = Ziel
            </>
          ) : (
            <>
              <b>WASD</b>: laufen · <b>Shift</b>: rennen · <b>Maus ziehen</b>: Kamera · <b>Mausrad</b>: Zoom · <b>E</b>: betreten / benutzen · <b>M</b>: Handy · <b>Esc</b>: Pause · goldene Säule = Missionsziel
            </>
          )}
        </div>
      )}
      {touch && (
        <div ref={joyRef} className="w-joy" id="w-joy" aria-label="Joystick">
          <div ref={knobRef} className="w-knob" />
        </div>
      )}
      {/* Daumen-Knöpfe unten rechts (getrennt von Interaktionsleiste und Gebäudemenüs) */}
      {touch && !driving && (
        <div className="w-thumbs">
          <button className="w-thumb w-thumb-act" onClick={() => actRef.current.interact(true)} id="btn-interact" aria-label="Interagieren">
            <Icon name={hud.car ? "car" : hud.near || hud.point ? "door" : hud.citizen != null || hud.npc ? "chat" : "hand"} size={24} />
            <span>Aktion</span>
          </button>
          <button className={`w-thumb w-thumb-run ${sprint ? "on" : ""}`} onClick={toggleSprint} id="btn-sprint" aria-pressed={sprint} aria-label="Sprinten umschalten">
            <Icon name="zap" size={19} />
            <span>Sprint</span>
          </button>
        </div>
      )}

      {flash > 0 && <div key={flash} className="w-flash" aria-hidden="true" />}
      {driving && taxi && !lessonCls && (
        <div className="w-taxi" id="w-taxi">
          <Icon name="car" size={14} />
          <span>
            <b>KesselRide</b> · {taxi.stage === "pickup" ? `${taxi.pax} abholen: ${L.byId[taxi.from]?.name.replace(/ Kesselbach$/, "")}` : `${taxi.pax} → ${L.byId[taxi.to]?.name.replace(/ Kesselbach$/, "")} · ${fmtEUR(taxi.fare, true)}`}
          </span>
        </div>
      )}
      {driving ? (
        <>
          <div className={`w-dash ${touch ? "w-dash-touch" : ""} ${lessonCls ? "w-dash-lesson" : ""}`} id="w-panel-drive">
            {!touch && (
              <div className="w-dash-top">
                {speedo}
                {gears}
                <div className="min-w-0 w-dash-name">
                  <b className="truncate">{carName}</b>
                  <span>{!cs.engine ? "Motor aus – Start-Knopf drücken (Z)" : !cs.belt ? "Anschnallen nicht vergessen! (G)" : "W Gas · S Bremse/rückwärts · A/D lenken · Leertaste Handbremse · C Kamera"}</span>
                </div>
              </div>
            )}
            <div className="w-dash-btns">
              <DashBtn icon="video" label={{ chase: "Kamera", cockpit: "Fahrersitz", hood: "Haube" }[cs.cam] || "Kamera"} on={cs.cam !== "chase"} onClick={() => carCmd("cam")} id="w-cam" k={!touch && "C"} />
              <DashBtn icon="light" label={["Licht", "Licht", "Fernlicht"][cs.lights]} on={cs.lights > 0} onClick={() => carCmd("lights")} id="w-lights" k={!touch && "L"} />
              <DashBtn icon="left" label="Blinker" on={cs.ind < 0} onClick={() => carCmd("ind", -1)} id="w-ind-l" k={!touch && ","} />
              <DashBtn icon="hazard" label="Warnblink." on={cs.hazard} onClick={() => carCmd("hazard")} id="w-hazard" k={!touch && "X"} />
              <DashBtn icon="right" label="Blinker" on={cs.ind > 0} onClick={() => carCmd("ind", 1)} id="w-ind-r" k={!touch && "."} />
              <DashBtn icon="wiper" label="Wischer" on={cs.wipers > 0} onClick={() => carCmd("wipers")} id="w-wipers" k={!touch && "V"} />
              <DashBtn icon="music" label="Radio" on={cs.radio >= 0} onClick={() => carCmd("radio")} id="w-radio" k={!touch && "B"} />
              <DashBtn icon="belt" label={cs.belt ? "Gurt an" : "Gurt"} on={cs.belt} warn={!cs.belt} onClick={() => carCmd("belt")} id="w-belt" k={!touch && "G"} />
              <DashBtn icon="power" label="Motor" on={cs.engine} warn={!cs.engine} onClick={() => carCmd("engine")} id="w-engine" k={!touch && "Z"} />
              <DashBtn icon="horn" label="Hupe" onClick={() => sfx?.("horn")} id="w-horn" k={!touch && "H"} />
              {hud.nearHome && !lessonCls && <DashBtn icon="home" label="Parken" onClick={() => worldRef.current?.parkHome()} id="w-park-home" />}
              {!lessonCls && (hud.cspot === "pump" || hud.cspot === "charger") && <DashBtn icon={hud.cspot === "charger" ? "zap" : "fuel"} label={hud.cspot === "charger" ? "Laden" : "Tanken"} on onClick={() => ctx.openStation?.(hud.cspot)} id="w-tanken" />}
              {!lessonCls && hud.cspot === "wash" && <DashBtn icon="drop" label="Waschen" on onClick={() => ctx.openStation?.("wash")} id="w-waschen" />}
              {!lessonCls && hud.dry && <DashBtn icon="phone" label="Panne" warn onClick={pannendienst} id="w-panne" />}
              <DashBtn icon="door" label={lessonCls ? "Abbrechen" : "Aussteigen"} onClick={() => worldRef.current?.exitCar()} id="w-car-exit" k={!touch && "E"} />
            </div>
          </div>
          {touch && (
            <div className="w-pedals" id="w-pedals">
              <div className="w-pedal-side">
                {speedo}
                {gears}
              </div>
              <div className="w-pedal-col">
                <button className={`w-pedal w-hb ${cs.handbrake ? "on" : ""}`} {...holdPedal("handbrake")} aria-label="Handbremse" id="w-pedal-hb">
                  (P)
                </button>
                <button className="w-pedal w-brake" {...holdPedal("pbrake")} aria-label="Bremse" id="w-pedal-brake">
                  Bremse
                </button>
              </div>
              <button className="w-pedal w-gas" {...holdPedal("pgas")} aria-label="Gas" id="w-pedal-gas">
                Gas
              </button>
            </div>
          )}
        </>
      ) : hud.car && myCar ? (
        <div className="w-panel" id="w-panel-car">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name="car" size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">Dein {CARS[myCar.model].name}</b>
              <span className="block text-[12px] text-mute truncate">{Math.round(myCar.km * 10)} km gefahren</span>
            </div>
          </div>
          <Btn small onClick={tryEnterCar} id="w-car-enter">
            <Icon name="car" size={14} /> Einsteigen {!touch && <span className="w-key">E</span>}
          </Btn>
        </div>
      ) : stop && !B ? (
        <div className="w-panel" id="w-panel-stop">
          <div className="w-panel-h">
            <span className="w-panel-ico w-stop-ico">H</span>
            <div className="min-w-0">
              <b className="block truncate">Haltestelle {stop.name}</b>
              <span className="block text-[12px] text-mute truncate">Bus alle 10 Minuten · Snack- und Kaffeeautomat · Bank</span>
            </div>
            <button className="w-more" onClick={() => setOpen((o) => !o)} aria-expanded={open} id="w-more">
              {open ? "Weniger" : "Pause (4)"}
            </button>
          </div>
          {open && (
            <div className="grid gap-1.5 mb-2" id="w-stop-pause">
              {["automat_riegel", "automat_kaffee", "automat_wasser", "nickerchen"].map((k) => (
                <ActionBtn key={k} id="pause" arg={k} compact icon={k === "nickerchen" ? "moon" : k === "automat_kaffee" ? "zap" : "utensils"} />
              ))}
            </div>
          )}
          <div className="flex gap-1.5 flex-wrap w-btnrow">
            <Btn small onClick={() => openTravel("bus")} id="w-bus">
              <Icon name="forward" size={14} /> Bus fahren {!touch && <span className="w-key">E</span>}
            </Btn>
          </div>
        </div>
      ) : spot && !B ? (
        <div className="w-panel" id="w-panel-spot" data-kind={spot.kind}>
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name={SPOT_UI[spot.kind].icon} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{spot.name}</b>
              <span className="block text-[12px] text-mute truncate">{SPOT_UI[spot.kind].sub}</span>
            </div>
          </div>
          <div className="grid gap-1.5">
            {SPOT_UI[spot.kind].actions.map(([id, arg]) => (
              <ActionBtn key={id + (arg ?? "")} id={id} arg={arg} compact icon={SPOT_UI[spot.kind].icon} />
            ))}
          </div>
        </div>
      ) : citizen ? (
        <div className="w-panel" id="w-panel-citizen">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name="user" size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{citizen.name}</b>
              <span className="block text-[12px] text-mute truncate">{citizen.job} · {citizen.alter} Jahre</span>
            </div>
          </div>
          <Btn small onClick={() => talkCitizen(hud.citizen)} id="w-talk-citizen">
            <Icon name="chat" size={14} /> Ansprechen {!touch && <span className="w-key">E</span>}
          </Btn>
        </div>
      ) : bot ? (
        <div className="w-panel" id="w-panel-npc">
          <div className="w-panel-h">
            <Avatar p={bot} size={36} />
            <div className="min-w-0">
              <b className="block truncate">{fullName(bot)}</b>
              <span className="block text-[12px] text-mute truncate">{rankTitle(g, bot)}</span>
            </div>
            <button className="w-more" onClick={() => setOpen((o) => !o)} aria-expanded={open} id="w-more">
              {open ? "Weniger" : "Mehr"}
            </button>
          </div>
          <p className="text-[12.5px] truncate">
            <span className="live-dot" /> {bot.current}
          </p>
          <Btn small onClick={() => ctx.openTalk?.({ kind: "bot", id: bot.id })} id="w-talk-bot" className="mt-1.5">
            <Icon name="chat" size={14} /> Gespräch führen {!touch && <span className="w-key">E</span>}
          </Btn>
          {open && (
            <div className="grid gap-1.5 mt-2">
              <ActionBtn id="bot_kontakt" arg={bot.id} icon="users" compact />
              <ActionBtn id="bot_kritik" arg={bot.id} icon="megaphone" compact />
              {bot.bg.status === "nachforderung" && <ActionBtn id="bot_hilfe" arg={bot.id} icon="heart" compact />}
            </div>
          )}
        </div>
      ) : guest ? (
        <div className="w-panel" id="w-panel-guest">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name={guest.info === "partner" ? "heart" : guest.info?.colleague ? "briefcase" : "users"} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{guest.info === "kind" ? "Dein Kind" : guest.name}</b>
              <span className="block text-[12px] text-mute truncate">{guest.info === "partner" ? "Partner/in" : guest.info === "kind" ? "freut sich, dass du da bist" : guest.info?.colleague ? "Dein Team" : "Personal"}</span>
            </div>
          </div>
          {guest.info?.colleague ? (
            <div className="grid gap-1.5" id="w-colleague">
              {(() => {
                const k = p.job?.team.find((x) => x.id === guest.info.colleague);
                return k ? <p className="w-say">{k.boss ? "Chef/in" : "Kollege/Kollegin"} · {k.mood} · Verhältnis {k.rel > 0 ? "+" : ""}{k.rel}</p> : null;
              })()}
              {["smalltalk", "kaffee", "lob", "hilfe", "laestern"].map((art) => (
                <ActionBtn key={art} id="kollege_reden" arg={[guest.info.colleague, art]} icon={art === "laestern" ? "alert" : "chat"} compact />
              ))}
              {p.job?.team[0]?.id === guest.info.colleague && <ActionBtn id="job_befoerderung" icon="trending" compact />}
              <ActionBtn id="job_arbeiten" icon="briefcase" compact />
            </div>
          ) : guest.info === "partner" ? (
            <div className="grid gap-1.5">
              <ActionBtn id="partner_date" icon="heart" compact />
            </div>
          ) : guest.info === "kind" ? (
            <div className="grid gap-1.5">
              <ActionBtn id="kind_zeit" icon="heart" compact />
            </div>
          ) : (
            <p className="w-say">{guest.info || "„Guten Tag.“"}</p>
          )}
        </div>
      ) : pt ? (
        <div className="w-panel" id="w-panel-point">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name={pt.exit ? "left" : pt.nav?.sleep ? "bed" : pt.nav?.laptop ? "terminal" : "right"} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{pointLabel(pt)}</b>
              <span className="block text-[12px] text-mute truncate">{pt.desc}</span>
            </div>
            {visibleActions(pt.actions).length > 0 && (pt.nav || pt.exit) && (
              <button className="w-more" onClick={() => setOpen((o) => !o)} aria-expanded={open} id="w-more">
                {open ? "Weniger" : `Aktionen (${visibleActions(pt.actions).length})`}
              </button>
            )}
          </div>
          {(open || (!pt.nav && !pt.exit && pt.kind !== "ticket")) && visibleActions(pt.actions).length > 0 && (
            <div className="grid gap-1.5 mb-2">
              {visibleActions(pt.actions).map(([id, arg]) => (
                <ActionBtn key={id + (arg || "")} id={id} arg={arg} compact icon="right" />
              ))}
            </div>
          )}
          {!pt.nav && !pt.exit && pt.kind !== "ticket" && visibleActions(pt.actions).length === 0 && <p className="text-[12.5px] text-mute mb-1">Hier gibt es für dich gerade nichts zu tun.</p>}
          <div className="flex gap-1.5 flex-wrap w-btnrow">
            {pt.exit && (
              <Btn small onClick={leave} id="w-point-nav">
                Hinausgehen {!touch && <span className="w-key">E</span>}
              </Btn>
            )}
            {pt.kind === "ticket" && (
              <Btn small onClick={() => usePoint(pt.id)} id="w-point-nav">
                Nummer ziehen {!touch && <span className="w-key">E</span>}
              </Btn>
            )}
            {pt.nav && (
              <Btn small onClick={() => go(pt.nav)} id="w-point-nav" disabled={(pt.nav.sleep && choiceOpen) || (pt.nav.form && (p.alter ?? 30) < 18)}>
                {pt.nav.form && (p.alter ?? 30) < 18 ? "Bürgergeld erst ab 18" : pt.nav.label} {!touch && <span className="w-key">E</span>}
              </Btn>
            )}
            {pt.nav2 && (
              <Btn small kind="ghost" onClick={() => go(pt.nav2)}>
                {pt.nav2.label}
              </Btn>
            )}
          </div>
        </div>
      ) : B ? (
        <div className="w-panel" id="w-panel-building">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name={B.id === "home" ? "home" : B.spot ? "globe" : "building"} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{B.id === "home" ? `${B.name} · ${D.HOUSING[p.housing].name}` : B.name}</b>
              {bOpen && !bOpen.open ? (
                <span className="block text-[12px] truncate w-closed" id="w-closed">
                  Geschlossen · {bOpen.label}
                </span>
              ) : (
                <span className="block text-[12px] text-mute truncate">{B.desc}</span>
              )}
            </div>
            {visibleActions(B.actions).length > 0 && (
              <button className="w-more" onClick={() => setOpen((o) => !o)} aria-expanded={open} id="w-more">
                {open ? "Weniger" : `Aktionen (${visibleActions(B.actions).length})`}
              </button>
            )}
          </div>
          {open && (
            <div className="grid gap-1.5 mb-2">
              {visibleActions(B.actions).map(([id, arg]) => (
                <ActionBtn key={id + (arg || "")} id={id} arg={arg} compact icon="right" />
              ))}
            </div>
          )}
          {!canEnter && currentJob(p)?.place === B.id && (
            // Arbeitsort ohne Innenraum (Autohaus): Der Arbeitstag beginnt direkt hier am Gebäude
            <div className="grid gap-1.5 mb-2" id="w-work">
              <ActionBtn id="job_arbeiten" icon="briefcase" compact />
            </div>
          )}
          <div className="w-btnwrap">
          <div className="flex gap-1.5 flex-wrap w-btnrow" ref={btnRowRef}>
            {canEnter ? (
              <Btn small onClick={() => enterBuilding(B.id)} id="w-enter">
                <Icon name="building" size={14} /> Hineingehen {!touch && <span className="w-key">E</span>}
              </Btn>
            ) : (
              <Btn small onClick={() => go(B.nav)} id="w-enter" disabled={B.nav.form && (p.alter ?? 30) < 18}>
                {B.nav.form && (p.alter ?? 30) < 18 ? "Bürgergeld erst ab 18" : B.nav.label} {!touch && <span className="w-key">E</span>}
              </Btn>
            )}
            {canEnter && !(B.nav.form && (p.alter ?? 30) < 18) && (
              <Btn small kind="ghost" onClick={() => go(B.nav)} id="w-nav">
                {B.nav.label}
              </Btn>
            )}
            {B.nav2 && (
              <Btn small kind="ghost" onClick={() => go(B.nav2)}>
                {B.nav2.label}
              </Btn>
            )}
            {B.id === "markt" && (
              <Btn small kind="ghost" onClick={() => ctx.openShop?.(B.id)} id="w-shop">
                <Icon name="cart" size={14} /> Einkaufen
              </Btn>
            )}
            {(B.id === "jobcenter" || JOBS.some((j) => j.place === B.id && !j.politik)) && (
              <Btn small kind="ghost" onClick={() => { ctx.setSub("jobsPlace", B.id === "jobcenter" ? "" : B.id); go({ tab: "leben", sub: "jobs" }); }} id="w-jobs">
                <Icon name="briefcase" size={14} /> {B.id === "jobcenter" ? "Jobbörse" : `Jobs hier (${JOBS.filter((j) => j.place === B.id && !j.politik).length})`}
              </Btn>
            )}
            {["presse", "rathaus", "bundestag", "praesidialamt"].includes(B.id) && p.rank >= 4 && (
              <Btn small kind="ghost" onClick={() => ctx.openPress?.()} id="w-press">
                <Icon name="mic" size={14} /> Pressekonferenz
              </Btn>
            )}
            {B.id === "home" && p.reno && (
              <Btn small kind="ghost" onClick={() => ctx.openReno?.()} id="w-reno">
                <Icon name="hammer" size={14} /> Renovierung {Math.round(renoProgress(p.reno) * 100)} %
              </Btn>
            )}
          </div>
          <span className="w-btnmore" aria-hidden="true"><Icon name="right" size={14} /></span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
