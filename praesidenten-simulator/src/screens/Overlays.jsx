import React, { useEffect, useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum } from "../util.js";
import { useGame, Icon, Btn, Delta, Modal, Chip } from "../ui.jsx";
import { resolvePending, resolveQuiz, fullName, rankTitle, wealth } from "../engine.js";
import { UNLOCKS } from "./Amt.jsx";
import { Seal } from "./Title.jsx";

export function PendingModal({ item }) {
  const ctx = useGame();
  const { g, run, toast, sfx } = ctx;
  const [answers, setAnswers] = useState({});
  useEffect(() => {
    setAnswers({});
    if (item.type === "wahl") sfx("vote");
    else if (item.type === "rankup" || item.type === "victory") sfx("levelup");
    else if (item.type === "choice" || item.type === "quiz") sfx("open");
    else if (item.type === "info") sfx(item.tone === "bad" ? "fail" : item.tone === "good" ? "success" : "open");
  }, [item.id]);
  const close = () => run((d) => resolvePending(d, item.id));
  const choose = (key) => {
    const r = run((d) => resolvePending(d, item.id, key));
    if (r?.msg) toast({ title: r.title, msg: r.msg, deltas: r.deltas, tone: "neutral" });
  };

  if (item.type === "info")
    return (
      <Modal open title={item.title} onClose={close} tone={item.tone}>
        <p className="text-[14.5px] leading-relaxed whitespace-pre-line">{item.text}</p>
        {item.deltas?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {item.deltas.map(([k, v], i) => (
              <Delta key={i} k={k} v={v} />
            ))}
          </div>
        )}
        <Btn onClick={close} className="w-full mt-4" id="pending-ok">
          OK
        </Btn>
      </Modal>
    );

  if (item.type === "choice")
    return (
      <Modal open title={item.title} noClose>
        <p className="text-[14.5px] leading-relaxed whitespace-pre-line mb-4">{item.text}</p>
        <div className="grid gap-2">
          {item.options.map((o) => (
            <button key={o.key} className="choice" onClick={() => choose(o.key)} id={`choice-${o.key}`}>
              <span className="font-semibold">{o.label}</span>
              {o.hint && <span className="text-[12px] text-mute">{o.hint}</span>}
            </button>
          ))}
        </div>
      </Modal>
    );

  if (item.type === "quiz") {
    const done = item.questions.every((_, i) => answers[i] != null);
    return (
      <Modal open title={item.title} noClose>
        <p className="text-[13.5px] text-mute mb-3">{item.text}</p>
        <div className="grid gap-4">
          {item.questions.map((q, i) => (
            <fieldset key={i} className="quiz">
              <legend className="font-semibold text-[14px] mb-1.5">
                {i + 1}. {q.q}
              </legend>
              {q.o.map((o, j) => (
                <label key={j} className={`check ${answers[i] === j ? "check-on" : ""}`} htmlFor={`q${i}-${j}`}>
                  <input type="radio" id={`q${i}-${j}`} name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers({ ...answers, [i]: j })} />
                  <span>{o}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <Btn
          className="w-full mt-4"
          disabled={!done}
          onClick={() => {
            const r = run((d) => resolveQuiz(d, item.id, answers));
            if (r) {
              toast({ title: "Auswahlgespräch", msg: r.msg, tone: r.tone });
              sfx(r.tone === "good" ? "levelup" : "fail");
            }
          }}
        >
          Antworten abgeben
        </Btn>
      </Modal>
    );
  }

  if (item.type === "wahl")
    return (
      <Modal open title={item.title} onClose={close} tone={item.won ? "good" : "bad"} wide>
        <div className={`wahl-banner ${item.won ? "won" : "lost"}`}>
          <Icon name={item.won ? "trophy" : "x"} size={22} />
          <span>{item.won ? "Gewonnen!" : "Leider verloren."}</span>
        </div>
        <div className="grid gap-4 mt-3">
          {item.races.map((r, i) => (
            <div key={i}>
              <h4 className="h4 mb-2">{r.title}</h4>
              <div className="grid gap-1.5">
                {[...r.rows]
                  .sort((a, b) => b.pct - a.pct)
                  .map((x) => (
                    <div key={x.id} className={`result ${x.me ? "me" : ""}`}>
                      <span className="flex items-center gap-1.5 min-w-0">
                        {x.won && <Icon name="check" size={13} className="text-good shrink-0" />}
                        <span className="truncate text-[13px]">{x.name}</span>
                        {x.party && (
                          <span className="text-[11px] font-semibold" style={{ color: D.PARTIES[x.party]?.color }}>
                            {D.PARTIES[x.party]?.short}
                          </span>
                        )}
                      </span>
                      <span className="result-track">
                        <span className="result-fill" style={{ width: Math.min(100, x.pct * (r.rows.length > 4 ? 2.2 : 1.4)) + "%", background: x.party ? D.PARTIES[x.party]?.color : "var(--c-acc)" }} />
                      </span>
                      <span className="num text-[12.5px] w-16 text-right">
                        {fmtNum(x.pct, 1)} %{x.seats != null ? ` · ${x.seats}` : ""}
                      </span>
                    </div>
                  ))}
              </div>
              {r.note && <p className="text-[12px] text-mute mt-1">{r.note}</p>}
            </div>
          ))}
        </div>
        <Btn onClick={close} className="w-full mt-4" id="pending-ok">
          Weiter
        </Btn>
      </Modal>
    );

  if (item.type === "rankup")
    return (
      <Modal open title="Neuer Rang" onClose={close} tone="good">
        <div className="rankup">
          <Seal size={84} />
          <p className="eyebrow mt-3">Beförderung</p>
          <h2 className="h1 text-center">{item.title}</h2>
          <p className="text-[13px] text-mute text-center mt-1">Das Interface wechselt zu: {D.RANKS[item.rank].portal}</p>
        </div>
        {UNLOCKS[item.rank] && (
          <div className="grid gap-1.5 mt-4">
            <h4 className="h4">Neu freigeschaltet</h4>
            {UNLOCKS[item.rank].map((u) => (
              <div key={u} className="flex items-center gap-2 text-[13.5px]">
                <Icon name="check" size={14} className="text-good" /> {u}
              </div>
            ))}
          </div>
        )}
        <Btn onClick={close} className="w-full mt-4" id="pending-ok">
          Los geht&apos;s
        </Btn>
      </Modal>
    );

  if (item.type === "victory") {
    const p = g.player;
    return (
      <Modal open title="Legende der Republik" onClose={close} tone="good">
        <div className="rankup">
          <Seal size={96} />
          <h2 className="h1 text-center mt-3">Wiedergewählt!</h2>
          <p className="text-[14px] text-center mt-1">
            {fullName(p)} hat es vom Bürgergeld-Antrag bis zur zweiten Amtszeit als Präsident geschafft.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-4">
          <div className="kpi">
            <span className="kpi-l">Spieltage</span>
            <span className="kpi-v">{g.day}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Vermögen</span>
            <span className="kpi-v">{fmtEUR(wealth(g, p))}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Gesetze</span>
            <span className="kpi-v">{p.stats.gesetze}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Skandale</span>
            <span className="kpi-v">{p.stats.skandale}</span>
          </div>
        </div>
        <p className="text-center text-[12px] text-mute mt-3">Spieleentwickler: {D.DEVELOPER}</p>
        <Btn onClick={close} className="w-full mt-3">
          Weiterregieren
        </Btn>
      </Modal>
    );
  }

  if (item.type === "gameover")
    return (
      <Modal open title={item.title || "Spielende"} noClose tone="bad">
        <p className="text-[14.5px] leading-relaxed">{item.text}</p>
        <p className="text-[12px] text-mute mt-3">Die Familie kann weitermachen: Dein Kind (oder Neffe/Nichte) erbt Haus, Vermögen und einen Teil deines Rufs.</p>
        <Btn
          onClick={() => {
            close();
            ctx.openDynasty?.({ reason: "urteil", title: "Das Erbe der Familie", text: "Deine Karriere ist vorbei – aber der Name lebt weiter. Wer übernimmt?", forced: true });
          }}
          className="w-full mt-4"
          id="gameover-heir"
        >
          <Icon name="crown" /> Als Erbe weiterspielen
        </Btn>
        <Btn kind="ghost" onClick={close} className="w-full mt-2">
          Spiel beenden
        </Btn>
      </Modal>
    );

  return null;
}

export function AlertOverlay({ alert }) {
  const { run, g } = useGame();
  return (
    <div className="alert-overlay" role="alertdialog" aria-modal="true" aria-label="Systemwarnung">
      <div className="alert-stripes" aria-hidden="true" />
      <div className="alert-box">
        <div className="alert-icon">
          <Icon name="alert" size={44} stroke={2.4} />
        </div>
        <div className="alert-kicker">SYSTEMWARNUNG · PRIORITÄT ROT</div>
        <h2 className="alert-title">ADMIN-WARNUNG</h2>
        <p className="alert-text">{alert.text}</p>
        {/* nur echte Folgen zeigen – „Ansehen −0“ wirkte wie ein Fehler */}
        <div className="alert-cons">
          {alert.stress > 0 && <span>Stress +{alert.stress}</span>}
          {alert.ansehen > 0 && <span>Ansehen −{alert.ansehen}</span>}
          {Math.round(alert.stress / 4) > 0 && <span>Psyche −{Math.round(alert.stress / 4)}</span>}
        </div>
        <p className="alert-meta">
          Empfänger: {fullName(g.player)} · Tag {alert.day}
        </p>
        <button className="alert-btn" onClick={() => run((d) => d.alerts.shift())} id="alert-ok">
          Verstanden
        </button>
      </div>
    </div>
  );
}
