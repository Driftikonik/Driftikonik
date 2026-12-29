// =====================================================================
//  Spielfenster: Autohaus, Gespräche, Pressekonferenz, Marktplatz-Rede,
//  Generationswechsel (Dynastie)
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtEUR } from "../util.js";
import { useGame, Modal, Btn, Icon, Bar, Chip, Delta } from "../ui.jsx";
import { useDo } from "./useDo.js";
import { CARS, CAR_ORDER, carReq, carPrice, buyCar, sellCar, setActiveCar, garage } from "../cars.js";
import { talkScript, talkApply, talkEnd, canTalk } from "../dialogs.js";
import { say, voiceFor, stopSpeech } from "../speech.js";
import { pressSetup, pressFinish, canPress, PRESS_SECONDS } from "../press.js";
import { GIFTS, TOPICS, rallyOf, rallySetup, rallyGift, rallySpeechTopic, rallyFinish, canRally } from "../rally.js";
import { heirs, successionPreview, succession, ensureDynasty } from "../dynasty.js";
import { worldBus } from "./status.js";
import { TuningSection } from "./CarLife.jsx";
import { carColor } from "../carlife.js";

// ---------------- Auto-Silhouette ----------------
export function CarArt({ model, color, size = 120 }) {
  const st = CARS[model]?.style || "kompakt";
  const body = {
    kompakt: "M8 40 L14 28 Q18 22 30 21 L58 20 Q70 20 80 30 L92 32 Q98 34 98 40 Z",
    kombi: "M6 40 L10 26 Q14 19 28 19 L84 19 Q90 20 92 30 L96 32 Q99 34 99 40 Z",
    sedan: "M4 40 L10 31 Q20 29 30 22 Q40 18 56 18 Q70 19 78 28 L94 31 Q99 33 99 40 Z",
    suv: "M5 40 L7 22 Q10 15 24 15 L80 15 Q88 16 90 26 L96 28 Q99 30 99 40 Z",
    sport: "M3 40 L8 34 Q22 30 34 24 Q46 20 60 21 Q74 23 84 30 L97 33 Q100 36 99 40 Z",
    staat: "M2 40 L6 30 Q16 28 26 21 Q36 16 60 16 Q76 17 84 27 L97 30 Q100 33 99 40 Z",
    premium: "M6 40 L11 30 Q20 28 30 21 Q38 18 52 18 L64 19 Q76 21 86 30 L95 32 Q99 34 99 40 Z",
    ev: "M4 40 L8 33 Q18 31 30 23 Q42 18 58 18 Q76 19 88 30 L96 32 Q99 35 99 40 Z",
    van: "M5 40 L7 20 Q9 12 22 12 L88 12 Q94 13 95 22 L97 30 Q99 33 99 40 Z",
  }[st] || "M8 40 L14 28 Q18 22 30 21 L58 20 Q70 20 80 30 L92 32 Q98 34 98 40 Z";
  return (
    <svg viewBox="0 0 104 52" width={size} height={(size * 52) / 104} aria-hidden="true" className="car-art">
      <ellipse cx="52" cy="47" rx="48" ry="3.5" fill="rgba(0,0,0,.35)" />
      <path d={body} fill={color} stroke="rgba(0,0,0,.45)" strokeWidth="1" />
      <path d={st === "sport" ? "M36 25 Q46 21 58 22 L66 29 L32 29 Z" : st === "suv" ? "M14 18 L82 18 L86 28 L10 28 Z" : "M24 24 Q32 21 44 21 L60 21 Q68 22 74 29 L20 29 Z"} fill="#1d2633" opacity=".85" />
      {st === "staat" && (
        <>
          <rect x="12" y="23" width="2" height="9" fill="#bbb" />
          <rect x="14" y="23" width="7" height="2" fill="#222" />
          <rect x="14" y="25" width="7" height="2" fill="#d03" />
          <rect x="14" y="27" width="7" height="2" fill="#fc0" />
        </>
      )}
      <circle cx="25" cy="41" r="7" fill="#15181d" />
      <circle cx="25" cy="41" r="3.4" fill="#c9ced6" />
      <circle cx="80" cy="41" r="7" fill="#15181d" />
      <circle cx="80" cy="41" r="3.4" fill="#c9ced6" />
      <rect x="93" y="33" width="5" height="3" rx="1" fill="#fff4d0" />
      <rect x="4" y="33" width="4" height="3" rx="1" fill="#c0392b" />
    </svg>
  );
}

export function AutohausPanel({ open, onClose }) {
  const { g } = useGame();
  const doIt = useDo();
  const [colors, setColors] = useState({});
  if (!open) return null;
  const p = g.player;
  const own = garage(p);
  return (
    <Modal open={open} onClose={onClose} title="Autohaus Kesselbach" wide>
      <div className="grid gap-3" id="autohaus">
        <p className="text-[13px] text-mute">Vom Gebrauchtwagen bis zur Staatskarosse. Gekaufte Autos parken vor deinem Haus – steig dort ein (Taste E oder Knopf „Einsteigen“).</p>
        {own.length > 0 && (
          <div className="card-flat">
            <b className="block text-[14px] mb-1.5">Deine Garage</b>
            <div className="grid gap-1.5">
              {own.map((c) => (
                <div key={c.id} className="flex items-center gap-2 flex-wrap" id={`garage-${c.model}`}>
                  <CarArt model={c.model} color={carColor(c)} size={70} />
                  <span className="flex-1 min-w-0">
                    <b className="block text-[13px] truncate">{CARS[c.model].name}</b>
                    <span className="text-[11.5px] text-mute num">{Math.round(c.km * 10)} km · Wert {fmtEUR(c.value)}</span>
                  </span>
                  {p.carActive === c.id ? (
                    <Chip toneName="good">parkt vor dem Haus</Chip>
                  ) : (
                    <Btn small kind="ghost" onClick={() => doIt((d) => setActiveCar(d, c.id))}>
                      Vor dem Haus parken
                    </Btn>
                  )}
                  <Btn small kind="ghost" onClick={() => doIt((d) => sellCar(d, c.id))} id={`car-sell-${c.model}`}>
                    {CARS[c.model].lease ? "Zurückgeben" : "Verkaufen"}
                  </Btn>
                </div>
              ))}
            </div>
          </div>
        )}
        {own.length > 0 && <TuningSection />}
        <div className="car-grid">
          {CAR_ORDER.map((k) => {
            const C = CARS[k];
            const ok = carReq(g, k);
            const col = colors[k] || C.colors[0];
            const price = carPrice(g, k);
            return (
              <div key={k} className={`car-card ${ok === true ? "" : "off"}`} id={`car-${k}`}>
                <CarArt model={k} color={col} />
                <b className="block text-[14px]">{C.name}</b>
                <span className="block text-[11.5px] text-mute">{C.sub}</span>
                <p className="text-[12px] my-1">{C.desc}</p>
                <div className="flex gap-1.5 my-1">
                  {C.colors.map((c) => (
                    <button key={c} className={`swatch sm ${col === c ? "on" : ""}`} style={{ background: c }} onClick={() => setColors((s) => ({ ...s, [k]: c }))} aria-label="Farbe" />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <b className="num">{C.lease ? "Dienstfahrzeug" : fmtEUR(price)}</b>
                  <Btn small disabled={ok !== true} onClick={() => doIt((d) => buyCar(d, k, col), 1)} id={`car-buy-${k}`}>
                    {C.lease ? "Übernehmen" : "Kaufen"}
                  </Btn>
                </div>
                {ok !== true && <span className="block text-[11px] text-warn mt-1">{ok}</span>}
                {C.ev && price < C.price && <span className="block text-[11px] text-good">inkl. 4.000 € Klima-Prämie</span>}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

// ---------------- Gespräch ----------------
// Meldung zu einem Schritt eines Hauptauftrags (Gespräch oder Ankunft)
export function storyToast(toast, r) {
  if (!r || !toast) return;
  if (r.finished) toast({ title: `★ Hauptauftrag erledigt: ${r.title}`, msg: r.text + (r.bonus ? " Dazu ein Bonus, weil du so schnell warst!" : ""), tone: "good", deltas: r.out, ms: 6000 });
  else toast({ title: r.bonus ? `★ ${r.title} · Schnell-Bonus!` : `★ ${r.title}`, msg: `Weiter: ${r.next}`, tone: "good", deltas: r.out?.length ? r.out : undefined, ms: 3800 });
}

export function TalkPanel({ who, onClose }) {
  const { g, run, sfx, toast } = useGame();
  const script = useMemo(() => (who ? talkScript(g, who) : null), [who?.kind, who?.id, who?.i]);
  const [node, setNode] = useState("start");
  const [lines, setLines] = useState([]);
  const [mood, setMood] = useState(0);
  const [deltas, setDeltas] = useState([]);
  const doneRef = useRef(false);
  const bodyRef = useRef(null);
  // Stimme der Figur (Mann, Frau, Kind, Senior/in)
  const voice = script?.voice ? voiceFor(script.voice) : "sprecher";
  useEffect(() => {
    setNode("start");
    setLines(script ? [{ from: "npc", text: script.nodes.start.say }] : []);
    if (script && canTalk(g, who) === true) say(script.nodes.start.say, voice);
    setMood(0);
    setDeltas([]);
    doneRef.current = false;
  }, [script]);
  useEffect(() => {
    bodyRef.current?.scrollTo?.(0, 99999);
  }, [lines.length]);
  if (!who || !script) return null;
  const blocked = canTalk(g, who);
  const N = script.nodes[node];
  const finish = () => {
    stopSpeech();
    // ein Hauptauftrag-Gespräch zählt erst, wenn eine Antwort gewählt wurde
    if (!doneRef.current && lines.length > 1 && who.kind !== "story") {
      doneRef.current = true;
      run((d) => talkEnd(d, who, script, mood));
    }
    onClose();
  };
  const choose = (o) => {
    const out = run((d) => talkApply(d, who, o.eff));
    const dr = o.eff?.rel ?? o.eff?.contact?.rel ?? (o.eff?.date || o.eff?.partner ? 1 : 0);
    const m = dr > 0 ? 1 : dr < 0 ? -1 : 0;
    setMood((x) => x + m);
    setDeltas((ds) => [...ds, ...(out || [])]);
    const next = script.nodes[o.next];
    setLines((ls) => [...ls, { from: "me", text: o.label }, { from: "npc", text: o.reply }, ...(next?.end ? [{ from: "npc", text: next.say }] : next ? [{ from: "npc", text: next.say }] : [])]);
    setNode(o.next);
    sfx?.(m > 0 ? "success" : m < 0 ? "fail" : "tap");
    if (o.reply) say(o.reply, voice);
    if (next?.say) say(next.say, voice, { queue: true });
    if (next?.end) {
      doneRef.current = true;
      const r = run((d) => talkEnd(d, who, script, mood + m));
      if (who.kind === "story") {
        storyToast(toast, r);
        if (r?.finished) sfx?.("levelup");
      }
    }
  };
  const face = mood > 0 ? "😊" : mood < 0 ? "😠" : "🙂";
  return (
    <Modal open onClose={finish} title="Gespräch">
      <div className="talk" id="talk">
        <div className="talk-head">
          <span className="talk-ava" aria-hidden="true">{face}</span>
          <span className="min-w-0">
            <b className="block truncate">{script.name}</b>
            <span className="block text-[12px] text-mute truncate">{script.role}</span>
          </span>
        </div>
        <div className="talk-body" ref={bodyRef}>
          {lines.map((l, i) => (
            <p key={i} className={`talk-line ${l.from}`}>
              {l.text}
            </p>
          ))}
        </div>
        {blocked !== true && lines.length <= 1 ? (
          <p className="text-[13px] text-mute">{blocked}</p>
        ) : N && !N.end ? (
          <div className="grid gap-1.5" id="talk-options">
            {N.options.map((o, i) => (
              <button key={i} className="talk-opt" onClick={() => choose(o)} id={`talk-opt-${i}`}>
                {o.label}
              </button>
            ))}
          </div>
        ) : (
          <>
            {deltas.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {deltas.slice(0, 6).map(([k, v], i) => (
                  <Delta key={i} k={k} v={v} />
                ))}
              </div>
            )}
            <Btn onClick={finish} id="talk-done">
              Gespräch beenden
            </Btn>
          </>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Pressekonferenz ----------------
export function PressPanel({ open, onClose }) {
  const { g, run, sfx, toast } = useGame();
  const [phase, setPhase] = useState("intro");
  const [qs, setQs] = useState([]);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [left, setLeft] = useState(PRESS_SECONDS);
  const [react, setReact] = useState(null);
  const [res, setRes] = useState(null);
  useEffect(() => {
    if (open) {
      setPhase("intro");
      setAnswers([]);
      setI(0);
      setRes(null);
      setReact(null);
    }
  }, [open]);
  const answer = (a) => {
    if (phase !== "q" || react) return;
    const next = [...answers, a];
    setAnswers(next);
    setReact(a ? (a.score >= 1 ? "Zustimmendes Nicken im Saal" : a.score <= -1 ? "Raunen und Kopfschütteln" : "Die Kameras klicken") : "Peinliche Stille …");
    sfx?.(a && a.score >= 1 ? "success" : a && a.score > -1 ? "tap" : "fail");
    setTimeout(() => {
      setReact(null);
      if (next.length >= qs.length) {
        const r = run((d) => pressFinish(d, qs, next));
        setRes(r);
        setPhase("done");
      } else {
        setI(next.length);
        setLeft(PRESS_SECONDS);
      }
    }, 1100);
  };
  const ansRef = useRef(answer);
  ansRef.current = answer;
  useEffect(() => {
    if (phase !== "q" || react) return;
    const t0 = performance.now();
    const id = setInterval(() => {
      const l = Math.max(0, PRESS_SECONDS - (performance.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0) {
        clearInterval(id);
        ansRef.current(null);
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, i, react]);
  if (!open) return null;
  const ok = canPress(g);
  const start = () => {
    if (ok !== true) return toast({ msg: ok, tone: "bad" });
    setQs(pressSetup(g, 4));
    setPhase("q");
    setI(0);
    setLeft(PRESS_SECONDS);
    sfx?.("tap");
  };
  const q = qs[i];
  return (
    <Modal open onClose={phase === "q" ? undefined : onClose} noClose={phase === "q"} title="Live-Pressekonferenz" wide>
      <div className="press" id="press">
        <div className="press-stage" aria-hidden="true">
          <span className="press-live">● LIVE</span>
          {[0, 1, 2, 3, 4].map((k) => (
            <span key={k} className="press-cam" style={{ "--d": `${k * 0.37}s`, left: `${8 + k * 20}%` }} />
          ))}
          <span className="press-pult">{g.player.vorname} {g.player.nachname}</span>
        </div>
        {phase === "intro" && (
          <div className="grid gap-2">
            <p className="text-[13.5px]">Vier Fragen, je {PRESS_SECONDS} Sekunden Zeit. Wer schweigt oder ausweicht, landet morgen auf der Titelseite – im schlechten Sinn.</p>
            {ok !== true && <p className="text-[12.5px] text-warn">{ok}</p>}
            <Btn onClick={start} disabled={ok !== true} id="press-start">
              <Icon name="mic" /> Pressekonferenz beginnen
            </Btn>
          </div>
        )}
        {phase === "q" && q && (
          <div className="grid gap-2">
            <div className="press-q">
              <span className="text-[12px] text-mute">
                Frage {i + 1}/{qs.length} · {q.journalist.name}, {q.journalist.org}
              </span>
              <b className="block text-[15px] leading-snug mt-1" id="press-question">
                „{q.text}“
              </b>
            </div>
            <div className="mini-timer">
              <span className={left < 4 ? "low" : ""} style={{ width: `${(left / PRESS_SECONDS) * 100}%` }} />
            </div>
            {react ? (
              <p className="press-react">{react}</p>
            ) : (
              <div className="grid gap-1.5">
                {q.styles.map((a) => (
                  <button key={a.k} className="talk-opt" onClick={() => answer(a)} id={`press-a-${a.k}`}>
                    <span className="block text-[11px] text-mute">{a.label}</span>
                    {a.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {phase === "done" && res && (
          <div className="grid gap-2">
            <div className="press-paper">
              <span className="press-paper-k">KESSELBACHER TAGESBLATT · MORGENAUSGABE</span>
              <b id="press-headline">{res.headline}</b>
            </div>
            <div className="flex flex-wrap gap-1">
              {res.deltas.slice(0, 8).map(([k, v], j) => (
                <Delta key={j} k={k} v={v} />
              ))}
            </div>
            <Btn onClick={onClose} id="press-done">
              Saal verlassen
            </Btn>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Wahlkampf auf dem Marktplatz ----------------
export function RallyPanel({ open, onClose }) {
  const { g, run, sfx } = useGame();
  const doIt = useDo();
  const [react, setReact] = useState(null);
  const [res, setRes] = useState(null);
  const [said, setSaid] = useState([]);
  useEffect(() => {
    if (open) {
      setReact(null);
      setRes(null);
      setSaid([]);
    }
  }, [open]);
  if (!open) return null;
  const r = rallyOf(g);
  const ok = canRally(g);
  const speak = (k) => {
    const out = run((d) => rallySpeechTopic(d, k));
    if (!out || out.error) return;
    setReact(out.reaction);
    setSaid((s) => [...s, { k, ...out }]);
    worldBus.dispatchEvent(new CustomEvent("rally", { detail: { reaction: out.reaction, v: out.v } }));
    sfx?.(out.reaction === "jubel" ? "cheer" : out.reaction === "buh" ? "boo" : "tap");
  };
  const finish = () => {
    const out = doIt((d) => rallyFinish(d), 1.5);
    if (out && !out.error) {
      setRes(out);
      worldBus.dispatchEvent(new CustomEvent("rally", { detail: { reaction: out.avg > 0.25 ? "jubel" : out.avg < -0.15 ? "buh" : "murmeln", end: true } }));
    }
  };
  const meter = r ? Math.round((r.mood + 1) * 50) : 50;
  return (
    <Modal open onClose={onClose} title="Wahlkampf auf dem Marktplatz" wide>
      <div className="grid gap-3" id="rally">
        {ok !== true ? (
          <p className="text-[13px] text-warn">{ok}</p>
        ) : !r?.podium ? (
          <div className="card-flat">
            <p className="text-[13px] mb-2">Bühne, Lautsprecher und Banner in deinen Parteifarben aufbauen (350 €). Danach kommen die Leute.</p>
            <Btn onClick={() => doIt((d) => rallySetup(d), 1)} id="rally-setup">
              <Icon name="mic" /> Rednerpult aufbauen
            </Btn>
          </div>
        ) : (
          <>
            <div>
              <div className="flex justify-between text-[12.5px] mb-1">
                <span>Publikum: <b className="num">{r.crowd * 25}</b> Menschen</span>
                <span className="text-mute">Stimmung</span>
              </div>
              <div className="rally-meter">
                <span style={{ left: `${meter}%` }} />
              </div>
            </div>
            {react && (
              <p className={`rally-react ${react}`} id="rally-react">
                {react === "jubel" ? "👏 Jubel und Applaus!" : react === "buh" ? "👎 Buhrufe und Pfiffe!" : "… Gemurmel in der Menge"}
              </p>
            )}
            {!res && (
              <>
                <div>
                  <b className="block text-[14px] mb-1.5">Wahlgeschenke verteilen</b>
                  <div className="reno-furn">
                    {Object.entries(GIFTS).map(([k, G]) => (
                      <button key={k} className={`reno-f ${r.gifts.includes(k) ? "own" : ""}`} disabled={r.gifts.includes(k)} onClick={() => doIt((d) => rallyGift(d, k), 0.5)} id={`rally-gift-${k}`}>
                        <b>{G.name}</b>
                        <span className="num">{r.gifts.includes(k) ? "✓ verteilt" : fmtEUR(G.price)}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <b className="block text-[14px] mb-1.5">Rede halten {said.length > 0 && <span className="text-mute font-normal">· Teil {Math.min(3, said.length + 1)}/3</span>}</b>
                  {said.length < 3 ? (
                    <div className="grid gap-1.5 rally-topics">
                      {Object.entries(TOPICS).map(([k, T]) => (
                        <button key={k} className="talk-opt" onClick={() => speak(k)} id={`rally-topic-${k}`}>
                          {T.name}
                          {said.some((x) => x.k === k) && <span className="text-[11px] text-mute"> · schon gesagt</span>}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Btn onClick={finish} id="rally-finish">
                      <Icon name="check" /> Rede beenden
                    </Btn>
                  )}
                </div>
              </>
            )}
            {res && (
              <div className="card-flat">
                <b className="block">{res.msg}</b>
                <div className="flex flex-wrap gap-1 mt-1">
                  {(res.deltas || []).slice(0, 8).map(([k, v], j) => (
                    <Delta key={j} k={k} v={v} />
                  ))}
                </div>
                <Btn className="mt-2" onClick={onClose} id="rally-close">
                  Bühne verlassen
                </Btn>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

// ---------------- Dynastie ----------------
export function DynastyModal({ item, onClose }) {
  const { g, run, sfx } = useGame();
  const [sel, setSel] = useState(0);
  if (!item) return null;
  const p = g.player;
  const d = p.dynasty || { gen: 1, ancestors: [] };
  const list = heirs(structuredClone(g));
  const heir = list[Math.min(sel, list.length - 1)];
  const pv = successionPreview(g, heir);
  const take = () => {
    run((x) => {
      if (item.id) x.pending = x.pending.filter((y) => y.id !== item.id);
      succession(x, heir.idx, item.reason || "freiwillig");
    });
    sfx?.("levelup");
    onClose(true);
  };
  const stay = () => {
    if (item.id) run((x) => (x.pending = x.pending.filter((y) => y.id !== item.id)));
    onClose(false);
  };
  return (
    <Modal open onClose={item.forced ? undefined : stay} noClose={item.forced} title={item.title || "Generationswechsel"} wide>
      <div className="grid gap-3" id="dynasty">
        <p className="text-[14px] leading-relaxed">{item.text || "Übergib dein Lebenswerk an die nächste Generation. Haus, Autos, Vermögen und ein Teil deines Rufs gehen über."}</p>
        <div>
          <b className="block text-[14px] mb-1.5">Erbe wählen</b>
          <div className="flex gap-2 flex-wrap">
            {list.map((h, i) => (
              <button key={i} className={`heir ${i === sel ? "on" : ""}`} onClick={() => setSel(i)} id={`heir-${i}`}>
                <b>
                  {h.vorname} {p.nachname}
                </b>
                <span>{h.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="card-flat grid gap-1 text-[13px]">
          <div className="flex justify-between"><span className="text-mute">Nachlass (Geld, Depot, Immobilien, Autos)</span><b className="num">{fmtEUR(pv.estate)}</b></div>
          <div className="flex justify-between"><span className="text-mute">Freibetrag ({heir.child ? "Kind" : "Neffe/Nichte"})</span><b className="num">{fmtEUR(pv.frei)}</b></div>
          <div className="flex justify-between"><span className="text-mute">Erbschaftsteuer ({pv.rate} %)</span><b className="num text-bad">−{fmtEUR(pv.tax)}</b></div>
          <div className="flex justify-between"><span className="text-mute">Haus</span><b>{D.HOUSING[p.housing]?.name}</b></div>
          <div className="flex justify-between"><span className="text-mute">Politischer Ruf (Ansehen / Beliebtheit / Netzwerk)</span><b className="num">{pv.ansehen} / {pv.beliebtheit} / {pv.netzwerk}</b></div>
          <div className="flex justify-between"><span className="text-mute">Follower</span><b className="num">{pv.followers.toLocaleString("de-DE")}</b></div>
          <div className="flex justify-between"><span className="text-mute">Startrang</span><b>{D.rankName(pv.startRank, heir.gender)}</b></div>
        </div>
        {d.ancestors?.length > 0 && (
          <div>
            <b className="block text-[14px] mb-1.5">Stammbaum · Generation {d.gen}</b>
            <div className="grid gap-1">
              {d.ancestors.map((a, i) => (
                <div key={i} className="text-[12.5px] flex justify-between gap-2">
                  <span>{a.name}</span>
                  <span className="text-mute">{a.title} · {fmtEUR(a.wealth)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <Btn onClick={take} id="dynasty-take">
            <Icon name="crown" /> Als {heir.vorname} weiterspielen
          </Btn>
          {!item.forced && (
            <Btn kind="ghost" onClick={stay} id="dynasty-stay">
              Selbst weitermachen
            </Btn>
          )}
        </div>
      </div>
    </Modal>
  );
}
