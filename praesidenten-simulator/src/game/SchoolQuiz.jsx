// =====================================================================
//  Aufgabenblatt und Zeugnis: echte Aufgaben im Heft, an der Tafel, in
//  der Klassenarbeit und bei den Hausaufgaben – mit Zahlenfeld oder
//  Antwortknöpfen, sofortiger Korrektur und Note. Dazu das Zeugnis am
//  Ende des Schuljahres (Noten in Worten, Fehltage, Versetzung).
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import { Icon, Btn } from "../ui.jsx";
import { sfx, vibrate } from "../sound.js";
import { quizStore, useQuiz, summarize } from "./quiz.js";
import { checkAnswer, noteFor, NOTE_WORT, FACH, FORM } from "../school.js";

const PAD = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "−", "0", ","];
const LOOK_ICON = { heft: "book", tafel: "grad", arbeit: "file", pruefung: "award", haus: "home", kita: "smile" };

export function SchoolQuiz() {
  const spec = useQuiz();
  if (!spec) return null;
  return <QuizSheet key={spec.id} spec={spec} />;
}

function QuizSheet({ spec }) {
  const n = spec.questions.length;
  const look = spec.look || "heft";
  const [i, setI] = useState(0);
  const [val, setVal] = useState("");
  const [fb, setFb] = useState(null); // { ok, given }
  const [oks, setOks] = useState([]);
  const [done, setDone] = useState(false);
  const Q = spec.questions[Math.min(i, n - 1)];
  const st = useRef({});
  useEffect(() => sfx("open"), []);
  const submit = (given) => {
    if (fb || done) return;
    if (Q.type === "num" && !String(given).trim()) return;
    const ok = checkAnswer(Q, given);
    sfx(ok ? "coin" : "fail");
    if (!ok) vibrate?.(60);
    setFb({ ok, given });
    setOks((o) => [...o, ok]);
  };
  const next = () => {
    if (i + 1 >= n) {
      setDone(true);
      sfx("success");
    } else {
      setI(i + 1);
      setVal("");
      setFb(null);
    }
  };
  // Vorzeitig abgeben: offene Aufgaben zählen als falsch
  const abgeben = () => {
    setOks((o) => [...o, ...Array(Math.max(0, n - o.length)).fill(false)]);
    setDone(true);
  };
  const finish = () => quizStore.close(summarize(spec, oks.length >= n ? oks : [...oks, ...Array(n - oks.length).fill(false)]));
  const press = (k) => {
    if (fb) return;
    sfx("click");
    if (k === "⌫") return setVal((v) => v.slice(0, -1));
    if (k === "−") return setVal((v) => (v.startsWith("-") ? v.slice(1) : "-" + v));
    if (k === ",") return setVal((v) => (v.includes(",") ? v : (v || "0") + ","));
    setVal((v) => (v.length >= 9 ? v : v === "0" ? k : v + k));
  };
  // Tastatur: Ziffern, Komma, Minus, Löschen, Enter; bei Auswahl 1–4
  st.current = { press, submit, next, finish, val, fb, done, Q };
  useEffect(() => {
    const onKey = (e) => {
      const s = st.current;
      const k = e.key;
      if (s.done) {
        if (k === "Enter") (e.preventDefault(), s.finish());
        return;
      }
      if (s.fb) {
        if (k === "Enter" || k === " ") (e.preventDefault(), s.next());
        return;
      }
      if (s.Q.type === "mc") {
        const n2 = Number(k);
        if (n2 >= 1 && n2 <= s.Q.options.length) s.submit(s.Q.options[n2 - 1]);
        return;
      }
      if (/^[0-9]$/.test(k)) s.press(k);
      else if (k === "," || k === ".") s.press(",");
      else if (k === "-") s.press("−");
      else if (k === "Backspace") s.press("⌫");
      else if (k === "Enter") (e.preventDefault(), s.submit(s.val));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const correct = oks.filter(Boolean).length;
  const showNote = spec.grade !== false;
  const note = noteFor(correct, n, spec.art === "muendlich" || spec.art === "haus");
  const wrong = spec.questions.map((q, k) => ({ q, ok: oks[k] })).filter((x) => !x.ok);
  return (
    <div className="mini-back quiz-back" role="dialog" aria-label={spec.title} id="quiz" data-look={look}>
      <div className={`quiz quiz-${look}`}>
        <div className="quiz-head">
          <span className="quiz-ic">
            <Icon name={LOOK_ICON[look] || "book"} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <b className="block truncate quiz-title">{spec.title}</b>
            {spec.sub && <span className="block truncate quiz-sub">{spec.sub}</span>}
          </div>
          {!done && !fb && (
            <button className="quiz-abgabe" id="quiz-abgabe" onClick={abgeben}>
              Abgeben
            </button>
          )}
          <span className="num quiz-count" id="quiz-count">
            {done ? `${correct}/${n}` : `${i + 1}/${n}`}
          </span>
        </div>
        <div className="quiz-dots" aria-hidden="true">
          {spec.questions.map((_, k) => (
            <span key={k} className={oks[k] === true ? "ok" : oks[k] === false ? "bad" : k === i && !done ? "cur" : ""} />
          ))}
        </div>
        {!done ? (
          <div className="quiz-body">
            <div className="quiz-left">
              <span className="quiz-nr">Aufgabe {i + 1}{Q.fach && spec.mixed ? ` · ${FACH[Q.fach]?.short || ""}` : ""}</span>
              <p className="quiz-q" id="quiz-q">
                {Q.q}
              </p>
              {Q.type === "num" && (
                <div className={`quiz-input ${fb ? (fb.ok ? "ok" : "bad") : ""}`} id="quiz-input" aria-live="polite">
                  {val ? val.replace("-", "−") : <span className="quiz-ph">?</span>}
                  {Q.unit && <small>{Q.unit}</small>}
                </div>
              )}
              {fb && (
                <div className={`quiz-fb ${fb.ok ? "ok" : "bad"}`} id="quiz-fb" role="status">
                  <Icon name={fb.ok ? "check" : "x"} size={15} />
                  <span>{fb.ok ? "Richtig!" : <>Leider falsch. <b>{Q.solution}</b></>}</span>
                </div>
              )}
            </div>
            <div className="quiz-right">
              {Q.type === "mc" && (
                <div className="quiz-opts">
                  {Q.options.map((o, k) => (
                    <button key={o} className={`quiz-opt ${fb && o === Q.answer ? "ok" : ""} ${fb && !fb.ok && o === fb.given ? "bad" : ""}`} disabled={!!fb} data-opt={o} onClick={() => submit(o)}>
                      <span className="quiz-k">{k + 1}</span>
                      <span className="min-w-0">{o}</span>
                    </button>
                  ))}
                </div>
              )}
              {Q.type === "num" && !fb && (
                <div className="quiz-pad" id="quiz-pad">
                  {PAD.map((k) => (
                    <button key={k} className="quiz-key" data-k={k} onClick={() => press(k)} aria-label={k === "−" ? "Minus" : k === "," ? "Komma" : k}>
                      {k}
                    </button>
                  ))}
                  <button className="quiz-key quiz-del" data-k="⌫" onClick={() => press("⌫")} aria-label="Löschen">
                    <Icon name="left" size={16} />
                  </button>
                  <button className="quiz-key quiz-ok" id="quiz-ok" disabled={!val} onClick={() => submit(val)}>
                    OK
                  </button>
                </div>
              )}
              {fb && (
                <Btn kind="primary" id="quiz-next" className="quiz-nextbtn" onClick={next}>
                  {i + 1 >= n ? "Fertig" : "Nächste Aufgabe"} <Icon name="forward" size={15} />
                </Btn>
              )}
            </div>
          </div>
        ) : (
          <div className="quiz-done" id="quiz-done">
            <div className="quiz-result">
              {showNote ? (
                <div className={`quiz-stamp n${note}`} id="quiz-note">
                  <b className="num">{note}</b>
                  <span>{NOTE_WORT[note]}</span>
                </div>
              ) : (
                <div className={`quiz-stamp ${correct >= n * 0.74 ? "n1" : correct >= n / 2 ? "n3" : "n5"}`}>
                  <b className="num">{correct >= n * 0.74 ? "★" : correct >= n / 2 ? "✓" : "…"}</b>
                  <span>{correct === n ? "Alles richtig!" : correct >= n / 2 ? "Gut gemacht" : "Üben hilft"}</span>
                </div>
              )}
              <div className="min-w-0">
                <b className="block quiz-sum">
                  {correct} von {n} richtig
                </b>
                <span className="block text-[12.5px] text-mute">{spec.doneText || (showNote ? "Die Note kommt ins Notenheft." : "Die Lehrkraft schaut sich dein Heft an.")}</span>
              </div>
            </div>
            {wrong.length > 0 && (
              <div className="quiz-korr" id="quiz-korr">
                <span className="quiz-nr">Korrektur</span>
                {wrong.slice(0, 4).map(({ q }, k) => (
                  <div key={k} className="quiz-korr-row">
                    <span className="truncate">{q.q}</span>
                    <b>{q.solution}</b>
                  </div>
                ))}
              </div>
            )}
            <Btn kind="primary" id="quiz-finish" onClick={finish}>
              Weiter <Icon name="forward" size={15} />
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}

// Zeugnis: Fächer mit Note in Worten, Durchschnitt, Fehltage, Versetzungsvermerk
const ABSCHLUSS = { grundschule: "Die Grundschule ist abgeschlossen.", hauptschule: "Damit ist der Hauptschulabschluss erreicht.", realschule: "Mittlerer Schulabschluss (Mittlere Reife) erreicht.", abitur: "Allgemeine Hochschulreife (Abitur) erreicht." };
// onChoose: nach der 4. Klasse wird hier die weiterführende Schule gewählt (vorausgewählt: die Empfehlung)
export function ZeugnisSheet({ z, name, onClose, onChoose }) {
  useEffect(() => sfx(z.versetzt ? "promo" : "fail"), []);
  const [form, setForm] = useState(z.gewaehlt || z.empfehlung || "gesamtschule");
  const wahl = !!(z.wahl && onChoose);
  const quali = z.klasse === 10 && z.abschluss === "realschule" ? (z.ohneQuali ? " Ohne Qualifikation für die Oberstufe (Ø über 3,0) – weiter mit einer Ausbildung." : " Mit Qualifikation für die gymnasiale Oberstufe.") : "";
  const vermerk = z.abschluss && z.klasse >= 10 ? ABSCHLUSS[z.abschluss] + quali : z.versetzt ? (z.probe ? `Versetzt in ${z.klasse + 1 > 10 ? "die Oberstufe" : `Klasse ${z.klasse + 1}`} – auf Probe.` : z.klasse >= 13 ? "Schulzeit beendet." : `Versetzt in ${z.klasse + 1 >= 11 ? `Jahrgang ${z.klasse + 1}` : `Klasse ${z.klasse + 1}`}.`) : `Nicht versetzt – ${z.klassenName.replace(/[abc]$/, "")} wird wiederholt.`;
  return (
    <div className="mini-back quiz-back" role="dialog" aria-label="Zeugnis" id="zeugnis">
      <div className={`zeugnis ${wahl ? "has-wahl" : ""}`}>
        <div className="zeugnis-paper">
          <span className="zeugnis-school">{z.schule}</span>
          <h2 className="zeugnis-h">{z.klasse >= 10 && z.abschluss ? "Abschlusszeugnis" : "Jahreszeugnis"}</h2>
          <span className="zeugnis-name">
            {name} · {z.klassenName} · {z.alter} Jahre
          </span>
          <div className="zeugnis-grid" id="zeugnis-grid">
            {Object.entries(z.noten).map(([f, n]) => (
              <div key={f} className={`zeugnis-row n${n}`}>
                <span>{FACH[f]?.name || f}</span>
                <b>{NOTE_WORT[n]}</b>
              </div>
            ))}
          </div>
          <div className="zeugnis-foot">
            <span>
              Durchschnitt <b className="num">{Number(z.schnitt).toFixed(1).replace(".", ",")}</b>
            </span>
            <span>
              Fehltage <b className="num">{z.fehltage + (z.entschuldigt || 0)}</b>
              {z.fehltage > 0 && <> (davon unentschuldigt {z.fehltage})</>}
            </span>
            <span>
              Verhalten <b>{NOTE_WORT[z.verhalten || 2]}</b>
            </span>
          </div>
          <div className={`zeugnis-vermerk ${z.versetzt ? "ok" : "bad"}`} id="zeugnis-vermerk">
            {vermerk}
          </div>
          {z.lob && <p className="zeugnis-lob">{z.lob}</p>}
          {z.empfehlung && !wahl && (
            <p className="zeugnis-lob">
              Schulempfehlung: {FORM[z.empfehlung]?.name} · gewählt: {FORM[z.gewaehlt || z.empfehlung]?.name}
            </p>
          )}
        </div>
        {wahl && (
          <div className="zeugnis-wahl" id="zeugnis-wahl">
            <span className="zeugnis-wahl-h">
              Wie geht es nach der Grundschule weiter? <b>Empfehlung: {FORM[z.empfehlung]?.name}</b>
            </span>
            <div className="zeugnis-wahl-list">
              {Object.entries(FORM).map(([id, F]) => (
                <button key={id} type="button" data-form={id} className={`zeugnis-form ${form === id ? "on" : ""}`} onClick={() => (sfx("tap"), setForm(id))} aria-pressed={form === id}>
                  <b>
                    {F.name}
                    {id === z.empfehlung && <i>Empfehlung</i>}
                  </b>
                  <span>{F.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Btn
          kind="primary"
          id="zeugnis-ok"
          onClick={() => {
            if (wahl) onChoose(form);
            onClose();
          }}
        >
          {wahl ? `${FORM[form].name} wählen` : "Weiter"} <Icon name="forward" size={15} />
        </Btn>
      </div>
    </div>
  );
}
