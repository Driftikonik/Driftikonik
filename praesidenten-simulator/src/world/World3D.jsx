// =====================================================================
//  3D-Stadt Kesselbach · Bedienoberfläche
//  Draußen: Gebäude betreten, Mitspieler ansprechen. Drinnen: Schalter,
//  Bett, Küche, Rednerpult … benutzen. Tageszeit läuft mit.
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtDay, fmtEUR } from "../util.js";
import { useGame, Icon, ActionBtn, Btn, Avatar } from "../ui.jsx";
import { fullName, rankTitle, person, seats } from "../engine.js";
import { CityWorld, resolveQuality, webglAvailable } from "./CityWorld.js";
import { fmtClock } from "./sky.js";
import { attachControls } from "./controls.js";
import { lookFor } from "./characters.js";
import * as L from "./layout.js";
import { worldStatus, worldClock } from "../game/status.js";
import { isOpen } from "../time.js";

export const TIER_COLOR = ["#e9a23b", "#3fbcac", "#a3c95c", "#79a3f3", "#e7c463"];
const RANK_GATE = /^(Ab Rang|Nur als|In deinem Rang|Nur als Stadtoberhaupt)/;
const TIER_LABEL = { stadtrat: "Stadtrat", buergermeister: "Bürgermeisteramt", bundestag: "Bundestag", praesident: "Präsidentschaft" };

export const isTouch = () => (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window;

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
    if (c.id === "brunnen") continue;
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

export function World3D({ active = true, objective = null, onReady, topButtons = null }) {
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
  const [hud, setHud] = useState({ mode: "city", near: null, npc: null, point: null, guest: null, zone: "", clock: "" });
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const [fs, setFs] = useState(false);
  const fsOk = typeof document !== "undefined" && !!document.fullscreenEnabled;
  const [help, setHelp] = useState(false);
  const activeRef = useRef(active);
  activeRef.current = active;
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
  const look = p.look || lookFor(p.vorname + p.nachname);

  const go = (nav) => {
    if (!nav) return;
    if (nav.form) return openForm();
    if (nav.sleep) return doSleep();
    if (nav.laptop) return ctx.openLaptop?.();
    if (nav.tab) {
      setTab(nav.tab);
      if (nav.sub) setSub(nav.tab, nav.sub);
    }
  };
  const transition = (fn) => {
    setFade(true);
    setTimeout(() => {
      fn();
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
    transition(() => w.exit());
  };
  const usePoint = (id) => {
    const w = worldRef.current;
    const pt = w?.roomPoint(id);
    if (!pt) return;
    if (pt.exit) return leave();
    if (pt.kind === "ticket") {
      const n = 100 + ((gRef.current.day * 7 + 11) % 80);
      sfx?.("tap");
      return toast({ msg: `Deine Wartenummer: ${n}. Bitte warten Sie, bis Sie aufgerufen werden.`, tone: "neutral" });
    }
    if (pt.nav) return go(pt.nav);
    setOpen(true);
  };
  const interact = () => {
    // Kein Betreten „durch“ ein offenes Fenster hindurch (Enter auf einem Dialog-Knopf)
    if (!activeRef.current || document.querySelector(".modal-back, .sheet-full, .admin, .phone-open, .pause, .laptop-back")) return;
    const h = hudRef.current;
    if (h.mode === "city") {
      if (h.near) enterBuilding(h.near);
    } else if (h.point) usePoint(h.point);
  };
  const actRef = useRef({});
  actRef.current = { interact };

  useEffect(() => {
    if (err) return;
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
    world.syncBots(gRef.current.bots, gRef.current.day);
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
    });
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
      hudT += dt;
      if (hudT > 0.15) {
        hudT = 0;
        const n = { ...world.nearby(), clock: fmtClock(world.hours) };
        setHud((prev) => (prev.mode === n.mode && prev.near === n.near && prev.npc === n.npc && prev.point === n.point && prev.guest === n.guest && prev.zone === n.zone && prev.clock === n.clock ? prev : n));
        worldClock.hours = world.hours;
        worldClock.pos = world.mode === "city" ? { x: world.player.position.x, z: world.player.position.z } : worldClock.pos;
        ctxRef.current.checkNight?.(world.hours);
        const wp = world.waypointInfo();
        worldStatus.set({ zone: n.zone, clock: n.clock, mode: n.mode, room: n.room || null, wp: wp ? { ...wp, dist: wp.dist == null ? null : Math.round(wp.dist), rel: wp.rel == null ? null : Math.round((wp.rel * 180) / Math.PI / 5) * 5 } : null });
        if (!readySent && world.time > 0.25) {
          readySent = true;
          worldStatus.set({ ready: true });
          readyRef.current?.();
        }
      }
      miniT += dt;
      if (miniT > 0.2 && world.mode === "city") {
        miniT = 0;
        drawMinimap(miniRef.current, world);
      }
    };
    raf = requestAnimationFrame(loop);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => world.resize()) : null;
    ro?.observe(wrapRef.current);
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    const saveT = setInterval(() => {
      const pose = world.pose();
      const h = Math.round(world.hours * 100) / 100;
      run((d) => {
        d.world = pose;
        d.clock = h;
      });
    }, 15000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(saveT);
      ro?.disconnect();
      clearTimeout(lostTimer);
      cv.removeEventListener("webglcontextlost", onLost);
      cv.removeEventListener("webglcontextrestored", onRestored);
      setGlLost(false);
      document.removeEventListener("fullscreenchange", onFs);
      input.detach();
      const pose = world.pose();
      poseRef.current = pose;
      world.dispose();
      worldRef.current = null;
      if (window.__praesimWorld === world) window.__praesimWorld = null;
      run((d) => (d.world = pose));
    };
  }, [quality.name, err, rebuild]);

  // Position sichern, sobald die Welt pausiert (Handy, Pause) oder die App in den Hintergrund geht
  useEffect(() => {
    if (active || !worldRef.current) return;
    const pose = worldRef.current.pose();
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
  useEffect(() => {
    worldRef.current?.setHome(p.housing);
  }, [p.housing]);
  useEffect(() => {
    worldRef.current?.setPlayer({ rank: p.rank, look, accent });
  }, [p.rank, accent, JSON.stringify(look)]);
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
  const B = !inside && hud.near ? L.byId[hud.near] : null;
  const bot = hud.npc ? person(g, hud.npc) : null;
  const pt = inside && hud.point ? worldRef.current?.roomPoint(hud.point) : null;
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
    if (x.id === "kueche") return `Küche · ${p.vorrat} Mahlzeiten im Vorrat`;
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
            <Btn small kind="ghost" onClick={openForm}>Bürgergeld-Antrag</Btn>
          </div>
        </div>
      </div>
    );

  return (
    <div ref={wrapRef} className={`world world-game ${touch ? "world-touch" : "world-desk"} ${inside ? "world-inside" : ""}`} id="world3d" data-mode={hud.mode}>
      <canvas key={rebuild} ref={canvasRef} className="world-canvas" aria-label="3D-Stadt Kesselbach. Mit WASD oder Joystick bewegen." />
      {glLost && (
        <div className="w-lost" role="status" id="w-lost">
          <span className="w-lost-spin" aria-hidden="true" />
          3D-Grafik wird neu geladen …
        </div>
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
          {!inside ? <canvas ref={miniRef} className="w-mini" aria-label="Minikarte" /> : <div className="w-mini w-mini-room"><Icon name="building" size={22} /><span>{hud.zone}</span></div>}
        </div>
        <span className={`w-chip num ${hud.clock && Number(hud.clock.slice(0, 2)) >= 22 || Number(hud.clock?.slice(0, 2)) < 5 ? "w-chip-late" : ""}`} id="w-clock">
          <Icon name="clock" size={13} /> {hud.clock} · {fmtDay(g.day).replace(/\d{4}$/, "")}
        </span>
        <span className="w-chip w-zone" id="w-zone">
          <Icon name={inside ? "building" : "globe"} size={12} /> {inside ? hud.zone : hud.zone}
        </span>
        <div className="w-btns">
          {topButtons}
          {fsOk && (
            <button className="w-btn" onClick={() => (document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.().catch(() => {}))} aria-label={fs ? "Vollbild verlassen" : "Vollbild"} id="w-full">
              <Icon name={fs ? "x" : "forward"} size={16} />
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
              <b>Joystick</b> links unten: laufen (ganz nach außen = rennen) · <b>Wischen</b>: Kamera drehen · <b>Zwei Finger</b>: Zoom · goldene Säule = Missionsziel · goldene Ringe = Eingänge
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

      {bot ? (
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
              <Icon name={guest.info === "partner" ? "heart" : "users"} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{guest.info === "kind" ? "Dein Kind" : guest.name}</b>
              <span className="block text-[12px] text-mute truncate">{guest.info === "partner" ? "Partner/in" : guest.info === "kind" ? "freut sich, dass du da bist" : "Personal"}</span>
            </div>
          </div>
          {guest.info === "partner" ? (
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
          <div className="flex gap-1.5 flex-wrap">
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
              <Btn small onClick={() => go(pt.nav)} id="w-point-nav" disabled={pt.nav.sleep && choiceOpen}>
                {pt.nav.label} {!touch && <span className="w-key">E</span>}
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
          <div className="flex gap-1.5 flex-wrap">
            {canEnter ? (
              <Btn small onClick={() => enterBuilding(B.id)} id="w-enter">
                <Icon name="building" size={14} /> Hineingehen {!touch && <span className="w-key">E</span>}
              </Btn>
            ) : (
              <Btn small onClick={() => go(B.nav)} id="w-enter">
                {B.nav.label} {!touch && <span className="w-key">E</span>}
              </Btn>
            )}
            {canEnter && (
              <Btn small kind="ghost" onClick={() => go(B.nav)} id="w-nav">
                {B.nav.label}
              </Btn>
            )}
            {B.nav2 && (
              <Btn small kind="ghost" onClick={() => go(B.nav2)}>
                {B.nav2.label}
              </Btn>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
