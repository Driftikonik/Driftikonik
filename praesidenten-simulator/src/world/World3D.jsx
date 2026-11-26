// =====================================================================
//  3D-Stadt Kesselbach · Bedienoberfläche
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtDay, fmtEUR } from "../util.js";
import { useGame, Icon, ActionBtn, Btn, Avatar, Chip } from "../ui.jsx";
import { fullName, rankTitle, person } from "../engine.js";
import { CityWorld } from "./CityWorld.js";
import { attachControls } from "./controls.js";
import * as L from "./layout.js";

const TIER_COLOR = ["#e9a23b", "#3fbcac", "#a3c95c", "#79a3f3", "#e7c463"];
const RANK_GATE = /^(Ab Rang|Nur als|In deinem Rang|Nur als Stadtoberhaupt)/;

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
    x.fillStyle = c.id === "home" ? "#e7c463" : "#c9ccd2";
    x.fillRect(P(c.minX), P(c.minZ), (c.maxX - c.minX) * k, (c.maxZ - c.minZ) * k);
  }
  for (const n of world.npcs.values()) {
    x.fillStyle = "#ffffff";
    x.beginPath();
    x.arc(P(n.mesh.position.x), P(n.mesh.position.z), 2, 0, Math.PI * 2);
    x.fill();
  }
  for (const r of world.remotes.values()) {
    x.fillStyle = "#79a3f3";
    x.beginPath();
    x.arc(P(r.mesh.position.x), P(r.mesh.position.z), 2.4, 0, Math.PI * 2);
    x.fill();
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

export function World3D() {
  const ctx = useGame();
  const { g, run, setTab, setSub, openForm, nextDay, info } = ctx;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const joyRef = useRef(null);
  const knobRef = useRef(null);
  const miniRef = useRef(null);
  const worldRef = useRef(null);
  const gRef = useRef(g);
  gRef.current = g;
  const [hud, setHud] = useState({ near: null, npc: null, zone: "" });
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const [full, setFull] = useState(false);
  const [help, setHelp] = useState(true);
  const [err, setErr] = useState(null);
  const [open, setOpen] = useState(false);
  const touch = useMemo(() => (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) || "ontouchstart" in window, []);
  const p = g.player;
  const color = TIER_COLOR[D.RANKS[p.rank].tier] || TIER_COLOR[0];

  const go = (nav) => {
    if (!nav) return;
    if (nav.form) return openForm();
    if (nav.sleep) return nextDay(1);
    if (nav.tab) {
      setTab(nav.tab);
      if (nav.sub) setSub(nav.tab, nav.sub);
    }
  };
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    let world;
    try {
      world = new CityWorld(canvasRef.current, { housing: g.player.housing, color, start: g.world });
    } catch (e) {
      setErr("Dein Gerät oder Browser unterstützt kein WebGL. Die 3D-Stadt kann hier nicht angezeigt werden.");
      return;
    }
    worldRef.current = world;
    world.syncBots(gRef.current.bots, gRef.current.day);
    const input = attachControls({
      canvas: canvasRef.current,
      joy: joyRef.current,
      knob: knobRef.current,
      onInteract: () => {
        const b = L.byId[hudRef.current.near];
        if (b) goRef.current(b.nav);
      },
      onToggleFull: () => setFull((f) => !f),
    });
    let raf = 0, last = performance.now(), hudT = 0, miniT = 1, botT = 0;
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (document.hidden) return;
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
        const n = world.nearby();
        setHud((prev) => (prev.near === n.near && prev.npc === n.npc && prev.zone === n.zone ? prev : n));
      }
      miniT += dt;
      if (miniT > 0.2) {
        miniT = 0;
        drawMinimap(miniRef.current, world);
      }
    };
    raf = requestAnimationFrame(loop);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => world.resize()) : null;
    ro?.observe(wrapRef.current);
    const saveT = setInterval(() => {
      const pose = world.pose();
      run((d) => (d.world = pose));
    }, 15000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(saveT);
      ro?.disconnect();
      input.detach();
      const pose = world.pose();
      world.dispose();
      worldRef.current = null;
      run((d) => (d.world = pose));
    };
  }, []);

  useEffect(() => {
    worldRef.current?.setHome(p.housing);
  }, [p.housing]);
  useEffect(() => {
    worldRef.current?.setPlayerColor(color);
  }, [color]);
  useEffect(() => {
    worldRef.current?.resize();
  }, [full]);
  useEffect(() => {
    const t = setTimeout(() => setHelp(false), 9000);
    return () => clearTimeout(t);
  }, []);

  // Karte am Handy eingeklappt starten, am PC aufgeklappt; bei neuem Ort zurücksetzen
  useEffect(() => {
    setOpen(!touch);
  }, [hud.near, hud.npc, touch]);
  const B = hud.near ? L.byId[hud.near] : null;
  const bot = hud.npc ? person(g, hud.npc) : null;
  const visibleActions = (list) =>
    (list || []).filter(([id, arg]) => {
      const i = info(id, arg);
      return i && !(typeof i.ok === "string" && RANK_GATE.test(i.ok));
    });

  return (
    <div ref={wrapRef} className={`world ${full ? "world-full" : ""} ${touch ? "world-touch" : "world-desk"}`} id="world3d">
      <canvas ref={canvasRef} className="world-canvas" aria-label="3D-Stadt Kesselbach. Mit WASD oder Joystick bewegen." />
      {err && (
        <div className="world-err">
          <Icon name="alert" size={22} />
          <p>{err}</p>
        </div>
      )}
      <div className="w-tl">
        <span className="w-chip">
          <Icon name="globe" size={13} /> Kesselbach · {hud.zone}
        </span>
        <span className="w-chip num">
          {fmtDay(g.day)} · {fmtEUR(p.money)}
        </span>
      </div>
      <div className="w-tr">
        <canvas ref={miniRef} className="w-mini" aria-label="Minikarte" />
        <div className="w-btns">
          <button className="w-btn" onClick={() => setFull((f) => !f)} aria-label={full ? "Vollbild verlassen" : "Vollbild"} id="w-full">
            <Icon name={full ? "x" : "forward"} size={16} />
          </button>
          <button className="w-btn" onClick={() => setHelp((h) => !h)} aria-label="Steuerung anzeigen" id="w-help">
            <Icon name="info" size={16} />
          </button>
        </div>
      </div>
      {help && (
        <div className="w-help" role="note">
          {touch ? (
            <>
              <b>Joystick</b> links unten: laufen (ganz nach außen = rennen) · <b>Wischen</b> auf dem Bild: Kamera drehen · goldene Ringe = Eingänge
            </>
          ) : (
            <>
              <b>WASD</b> / Pfeiltasten: laufen · <b>Shift</b>: rennen · <b>Maus ziehen</b>: Kamera · <b>Mausrad</b>: Zoom · <b>E</b>: betreten · <b>F</b>: Vollbild
            </>
          )}
        </div>
      )}
      {touch && (
        <div ref={joyRef} className="w-joy" id="w-joy" aria-label="Joystick">
          <div ref={knobRef} className="w-knob" />
        </div>
      )}
      {full && (
        <button className="w-next" onClick={() => nextDay(1)} disabled={g.pending.some((x) => x.type === "choice" || x.type === "quiz")} id="w-next">
          <Icon name="moon" size={15} /> Tag beenden
        </button>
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
      ) : B ? (
        <div className="w-panel" id="w-panel-building">
          <div className="w-panel-h">
            <span className="w-panel-ico">
              <Icon name={B.id === "home" ? "home" : B.spot ? "globe" : "building"} size={18} />
            </span>
            <div className="min-w-0">
              <b className="block truncate">{B.id === "home" ? `${B.name} · ${D.HOUSING[p.housing].name}` : B.name}</b>
              <span className="block text-[12px] text-mute truncate">{B.desc}</span>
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
            <Btn small onClick={() => go(B.nav)} id="w-enter">
              {B.nav.label} {!touch && <span className="w-key">E</span>}
            </Btn>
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
