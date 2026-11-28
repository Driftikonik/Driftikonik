// =====================================================================
//  10-Sekunden-Minispiele: Kabel verbinden, Streichen, Dielen verlegen,
//  Pakete sortieren, Regale einräumen. Ergebnis: Punkte 0–100.
//  Spieleentwickler: Niyatim
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Btn } from "../ui.jsx";

export const GAMES = {
  kabel: { title: "Kabel verbinden", hint: "Tippe ein Kabel links und dann die Buchse in derselben Farbe rechts." },
  rohre: { title: "Rohre verbinden", hint: "Tippe ein Rohr links und dann den Anschluss mit derselben Farbe rechts." },
  streichen: { title: "Wand streichen", hint: "Fahre mit dem Finger oder der Maus über die Wand, bis alles gestrichen ist." },
  dielen: { title: "Dielen verlegen", hint: "Tippe auf „Einsetzen“, wenn die Diele genau über der Lücke schwebt." },
  pakete: { title: "Pakete sortieren", hint: "Tippe die Rutsche, deren Farbe zum Paket passt." },
  regale: { title: "Regal einräumen", hint: "Tippe das Produkt unten und dann das passende Regalfach." },
};
const COLORS = ["#ef5d5d", "#4f8fff", "#e7c463", "#4cc38a"];
const DURATION = 10;
const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1]);

// gemeinsame Hülle: Countdown 3-2-1, 10-Sekunden-Balken, Ergebnis
export function MiniGame({ game, title, sub, onDone, onCancel }) {
  const G = GAMES[game];
  const [phase, setPhase] = useState("intro"); // intro | play | done
  const [left, setLeft] = useState(DURATION);
  const [score, setScore] = useState(0);
  const scoreRef = useRef(0);
  const report = (v) => {
    scoreRef.current = Math.max(0, Math.min(100, Math.round(v)));
    setScore(scoreRef.current);
  };
  const finish = (v) => {
    if (v != null) report(v);
    setPhase("done");
  };
  // Test-Schnittstelle
  useEffect(() => {
    window.__praesimMini = { game, finish: (v) => finish(v) };
    return () => {
      if (window.__praesimMini?.game === game) window.__praesimMini = null;
    };
  }, [game]);
  useEffect(() => {
    if (phase !== "play") return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const l = Math.max(0, DURATION - (performance.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0) finish();
    }, 100);
    return () => clearInterval(id);
  }, [phase]);
  const s = scoreRef.current;
  const grade = s >= 90 ? "Perfekt!" : s >= 65 ? "Gut gemacht" : s >= 35 ? "Geht so" : "Daneben";
  return (
    <div className="mini-back" role="dialog" aria-label={G.title} id="minigame">
      <div className="mini">
        <div className="mini-head">
          <div className="min-w-0 flex-1">
            <b className="block mini-title">{title || G.title}</b>
            {sub && <span className="block text-[12px] text-mute">{sub}</span>}
          </div>
          {phase !== "done" && (
            <button className="mini-x" onClick={onCancel} aria-label="Abbrechen" id="mini-cancel">
              <Icon name="x" size={16} />
            </button>
          )}
        </div>
        <div className="mini-timer" aria-hidden="true">
          <span style={{ width: `${(left / DURATION) * 100}%` }} className={left < 3 ? "low" : ""} />
        </div>
        <div className="mini-stage">
          {phase === "intro" && (
            <div className="mini-intro">
              <p>{G.hint}</p>
              <Btn onClick={() => setPhase("play")} id="mini-start">
                <Icon name="play" /> Los (10 Sekunden)
              </Btn>
            </div>
          )}
          {phase === "play" && (
            <>
              {(game === "kabel" || game === "rohre") && <Wires pipes={game === "rohre"} report={report} finish={finish} />}
              {game === "streichen" && <Paint report={report} finish={finish} />}
              {game === "dielen" && <Planks report={report} finish={finish} />}
              {game === "pakete" && <Parcels report={report} />}
              {game === "regale" && <Shelves report={report} finish={finish} />}
              <span className="mini-score num">{score} Punkte</span>
            </>
          )}
          {phase === "done" && (
            <div className="mini-intro">
              <b className="mini-grade">{grade}</b>
              <p className="num">{s} von 100 Punkten</p>
              <Btn onClick={() => onDone(s)} id="mini-ok">
                Weiter
              </Btn>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 1) Kabel/Rohre: Paare nach Farbe verbinden
function Wires({ pipes, report, finish }) {
  const rightOrder = useMemo(() => shuffle([0, 1, 2, 3]), []);
  const [sel, setSel] = useState(null);
  const [done, setDone] = useState([]);
  const [miss, setMiss] = useState(0);
  const pick = (r) => {
    if (sel == null) return;
    if (r === sel) {
      const d = [...done, sel];
      setDone(d);
      report(d.length * 25 - miss * 8);
      if (d.length === 4) finish(100 - miss * 8);
    } else {
      setMiss((m) => m + 1);
      report(done.length * 25 - (miss + 1) * 8);
    }
    setSel(null);
  };
  return (
    <div className="wires">
      <svg className="wires-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {done.map((c) => (
          <line key={c} x1="12" y1={14 + c * 24} x2="88" y2={14 + rightOrder.indexOf(c) * 24} stroke={COLORS[c]} strokeWidth={pipes ? 6 : 3} strokeLinecap="round" />
        ))}
      </svg>
      <div className="wires-col">
        {[0, 1, 2, 3].map((c) => (
          <button key={c} className={`wire-end ${sel === c ? "on" : ""} ${done.includes(c) ? "ok" : ""}`} style={{ "--c": COLORS[c] }} onClick={() => !done.includes(c) && setSel(c)} id={`wire-l-${c}`} data-color={c}>
            {pipes ? "⊸" : "⚡"}
          </button>
        ))}
      </div>
      <div className="wires-col">
        {rightOrder.map((c) => (
          <button key={c} className={`wire-end sock ${done.includes(c) ? "ok" : ""}`} style={{ "--c": COLORS[c] }} onClick={() => !done.includes(c) && pick(c)} id={`wire-r-${c}`} data-color={c}>
            ◉
          </button>
        ))}
      </div>
    </div>
  );
}

// 2) Streichen: Fläche übermalen, Deckung = Punkte
function Paint({ report, finish }) {
  const ref = useRef(null);
  const grid = useRef(new Uint8Array(24 * 16));
  useEffect(() => {
    const c = ref.current;
    const x = c.getContext("2d");
    c.width = 480;
    c.height = 320;
    x.fillStyle = "#8f8a7f";
    x.fillRect(0, 0, 480, 320);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `rgba(60,50,40,${0.1 + Math.random() * 0.2})`;
      x.beginPath();
      x.arc(Math.random() * 480, Math.random() * 320, 6 + Math.random() * 24, 0, Math.PI * 2);
      x.fill();
    }
    let down = false;
    const paint = (e) => {
      const r = c.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * 480, py = ((e.clientY - r.top) / r.height) * 320;
      x.fillStyle = "#f1e7d3";
      x.beginPath();
      x.arc(px, py, 30, 0, Math.PI * 2);
      x.fill();
      for (let gy = 0; gy < 16; gy++)
        for (let gx = 0; gx < 24; gx++) {
          const cx = gx * 20 + 10, cy = gy * 20 + 10;
          if ((cx - px) ** 2 + (cy - py) ** 2 < 30 * 30) grid.current[gy * 24 + gx] = 1;
        }
      const cov = grid.current.reduce((a, b) => a + b, 0) / grid.current.length;
      report(cov * 105);
      if (cov > 0.97) finish(100);
    };
    const pd = (e) => {
      down = true;
      c.setPointerCapture?.(e.pointerId);
      paint(e);
    };
    const pm = (e) => down && paint(e);
    const pu = () => (down = false);
    c.addEventListener("pointerdown", pd);
    c.addEventListener("pointermove", pm);
    c.addEventListener("pointerup", pu);
    c.addEventListener("pointercancel", pu);
    return () => {
      c.removeEventListener("pointerdown", pd);
      c.removeEventListener("pointermove", pm);
      c.removeEventListener("pointerup", pu);
      c.removeEventListener("pointercancel", pu);
    };
  }, []);
  return <canvas ref={ref} className="paint-wall" id="paint-wall" aria-label="Wand zum Streichen" />;
}

// 3) Dielen: im richtigen Moment einsetzen
function Planks({ report, finish }) {
  const [placed, setPlaced] = useState([]);
  const [pos, setPos] = useState(0);
  const [miss, setMiss] = useState(0);
  const gap = placed.length; // nächste Lücke von links
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (t) => {
      setPos(((Math.sin((t - t0) / 420) + 1) / 2) * 7);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);
  const drop = () => {
    if (Math.abs(pos - gap) < 0.55) {
      const p = [...placed, gap];
      setPlaced(p);
      report((p.length / 8) * 100 - miss * 5);
      if (p.length === 8) finish(100 - miss * 5);
    } else {
      setMiss((m) => m + 1);
      report((placed.length / 8) * 100 - (miss + 1) * 5);
    }
  };
  return (
    <div className="planks">
      <div className="planks-row">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={`plank-slot ${placed.includes(i) ? "ok" : i === gap ? "next" : ""}`} />
        ))}
        <span className="plank-float" style={{ left: `calc(${(pos / 8) * 100}% + 1px)` }} />
      </div>
      <Btn onClick={drop} id="plank-drop">
        Einsetzen
      </Btn>
    </div>
  );
}

// 4) Pakete: in die passende Rutsche
function Parcels({ report }) {
  const [cur, setCur] = useState(() => Math.floor(Math.random() * 3));
  const [ok, setOk] = useState(0);
  const [bad, setBad] = useState(0);
  const labels = ["Kesselbach", "Umland", "Ausland"];
  const sort = (b) => {
    if (b === cur) setOk((n) => n + 1);
    else setBad((n) => n + 1);
    setCur(Math.floor(Math.random() * 3));
  };
  useEffect(() => report(Math.min(100, ok * 12.5) - bad * 10), [ok, bad]);
  return (
    <div className="parcels">
      <div className="parcel" style={{ "--c": COLORS[cur] }} id="parcel" data-bin={cur}>
        📦 <b>{labels[cur]}</b>
      </div>
      <div className="parcel-bins">
        {labels.map((l, i) => (
          <button key={l} className="parcel-bin" style={{ "--c": COLORS[i] }} onClick={() => sort(i)} id={`bin-${i}`}>
            {l}
          </button>
        ))}
      </div>
      <span className="text-[12px] text-mute num">
        Sortiert: {ok} · Fehler: {bad}
      </span>
    </div>
  );
}

// 5) Regale: Produkt ins passende Fach
const PRODUCTS = ["🥤", "🍺", "🧃", "💧"];
function Shelves({ report, finish }) {
  const slots = useMemo(() => shuffle([0, 0, 1, 1, 2, 2, 3, 3]), []);
  const [filled, setFilled] = useState([]);
  const [queue, setQueue] = useState(() => shuffle([0, 0, 1, 1, 2, 2, 3, 3]));
  const [sel, setSel] = useState(null);
  const [miss, setMiss] = useState(0);
  const place = (i) => {
    if (sel == null || filled.includes(i)) return;
    if (slots[i] === queue[sel]) {
      const f = [...filled, i];
      setFilled(f);
      setQueue((q) => q.filter((_, k) => k !== sel));
      report((f.length / 8) * 100 - miss * 6);
      if (f.length === 8) finish(100 - miss * 6);
    } else {
      setMiss((m) => m + 1);
      report((filled.length / 8) * 100 - (miss + 1) * 6);
    }
    setSel(null);
  };
  return (
    <div className="shelves">
      <div className="shelf-grid">
        {slots.map((p, i) => (
          <button key={i} className={`shelf-slot ${filled.includes(i) ? "ok" : ""}`} onClick={() => place(i)} id={`slot-${i}`} data-p={p}>
            <span className={filled.includes(i) ? "" : "ghost"}>{PRODUCTS[p]}</span>
          </button>
        ))}
      </div>
      <div className="shelf-queue">
        {queue.map((p, k) => (
          <button key={k} className={`shelf-item ${sel === k ? "on" : ""}`} onClick={() => setSel(k)} id={`item-${k}`} data-p={p}>
            {PRODUCTS[p]}
          </button>
        ))}
      </div>
    </div>
  );
}
