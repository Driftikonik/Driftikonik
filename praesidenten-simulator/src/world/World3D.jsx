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

export function World3D() {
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
  const [full, setFull] = useState(false);
  const [help, setHelp] = useState(true);
  const [err, setErr] = useState(webglAvailable() ? null : "nogl");
  const [open, setOpen] = useState(false);
  const [fade, setFade] = useState(false);
  const [sleep, setSleep] = useState(false);
  const touch = useMemo(isTouch, []);
  const quality = useMemo(() => resolveQuality(settings.quality || "auto", touch), [settings.quality, touch]);
  const p = g.player;
  const accent = TIER_COLOR[D.RANKS[p.rank].tier] || TIER_COLOR[0];
  const look = p.look || lookFor(p.vorname + p.nachname);

  const go = (nav) => {
    if (!nav) return;
    if (nav.form) return openForm();
    if (nav.sleep) return doSleep();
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
    if (document.querySelector(".modal-back, .sheet-full, .admin")) return;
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
        clock: 7.5,
      });
    } catch (e) {
      console.warn(e);
      setErr("nogl");
      return;
    }
    worldRef.current = world;
    window.__praesimWorld = world;
    world.syncBots(gRef.current.bots, gRef.current.day);
    world.city.setPosters(posterList(gRef.current));
    const input = attachControls({
      canvas: canvasRef.current,
      joy: joyRef.current,
      knob: knobRef.current,
      onInteract: () => actRef.current.interact(),
      onToggleFull: () => setFull((f) => !f),
    });
    let raf = 0, last = performance.now(), hudT = 1, miniT = 1, botT = 0;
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
        const n = { ...world.nearby(), clock: fmtClock(world.hours) };
        setHud((prev) => (prev.mode === n.mode && prev.near === n.near && prev.npc === n.npc && prev.point === n.point && prev.guest === n.guest && prev.zone === n.zone && prev.clock === n.clock ? prev : n));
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
      poseRef.current = pose;
      world.dispose();
      worldRef.current = null;
      if (window.__praesimWorld === world) window.__praesimWorld = null;
      run((d) => (d.world = pose));
    };
  }, [quality.name, err]);

  useEffect(() => {
    worldRef.current?.setHome(p.housing);
  }, [p.housing]);
  useEffect(() => {
    worldRef.current?.setPlayer({ rank: p.rank, look, accent });
  }, [p.rank, accent, JSON.stringify(look)]);
  // Neuer Tag: Es wird wieder Morgen
  useEffect(() => {
    worldRef.current?.setClock(7);
  }, [g.day]);
  const posterKey = JSON.stringify(posterList(g));
  useEffect(() => {
    worldRef.current?.city.setPosters(JSON.parse(posterKey));
  }, [posterKey]);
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
  }, [hud.near, hud.npc, hud.point, hud.guest, hud.mode, touch]);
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
      <div className="world world-page-inner" id="world3d">
        <div className="world-err">
          <Icon name="alert" size={22} />
          <p>Dein Gerät oder Browser unterstützt kein WebGL. Die 3D-Stadt kann hier nicht angezeigt werden – alle Funktionen erreichst du über die Menüs unten.</p>
          <div className="flex gap-2 flex-wrap justify-center">
            <Btn small onClick={() => setTab("leben")}>Leben</Btn>
            <Btn small kind="ghost" onClick={() => setTab("amt")}>Amt</Btn>
            <Btn small kind="ghost" onClick={openForm}>Bürgergeld-Antrag</Btn>
          </div>
        </div>
      </div>
    );

  return (
    <div ref={wrapRef} className={`world world-page-inner ${full ? "world-full" : ""} ${touch ? "world-touch" : "world-desk"} ${inside ? "world-inside" : ""}`} id="world3d" data-mode={hud.mode}>
      <canvas ref={canvasRef} className="world-canvas" aria-label="3D-Stadt Kesselbach. Mit WASD oder Joystick bewegen." />
      <div className={`w-fade ${fade || sleep ? "on" : ""}`} aria-hidden="true">
        {sleep && (
          <span className="w-sleep">
            <Icon name="moon" size={22} /> Gute Nacht …
          </span>
        )}
      </div>
      <div className="w-tl">
        {inside ? (
          <button className="w-exit" onClick={leave} id="w-exit">
            <Icon name="left" size={15} /> Verlassen
          </button>
        ) : null}
        <span className="w-chip" id="w-zone">
          <Icon name={inside ? "building" : "globe"} size={13} /> {inside ? hud.zone : `Kesselbach · ${hud.zone}`}
        </span>
        <span className="w-chip num" id="w-clock">
          <Icon name="clock" size={13} /> {hud.clock} · {fmtDay(g.day)}
        </span>
        <span className="w-chip num">{fmtEUR(p.money)}</span>
      </div>
      <div className="w-tr">
        {!inside && <canvas ref={miniRef} className="w-mini" aria-label="Minikarte" />}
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
              <b>Joystick</b> links unten: laufen (ganz nach außen = rennen) · <b>Wischen</b>: Kamera drehen · <b>Zwei Finger</b>: Zoom · goldene Ringe = Eingänge und Interaktionen
            </>
          ) : (
            <>
              <b>WASD</b> / Pfeiltasten: laufen · <b>Shift</b>: rennen · <b>Maus ziehen</b>: Kamera · <b>Mausrad</b>: Zoom · <b>E</b>: betreten / benutzen · <b>F</b>: Vollbild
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
        <button className="w-next" onClick={() => nextDay(1)} disabled={choiceOpen} id="w-next">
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
              <Icon name={pt.exit ? "left" : pt.nav?.sleep ? "bed" : "right"} size={18} />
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
