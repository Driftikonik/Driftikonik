// =====================================================================
//  Fahrschule Kesselbach (Leben-App „Fahrschule“ und Autohaus)
//  Klassen AM, A1, A, B, C, D: Anmeldung, Theorie üben, Theorieprüfung
//  (30 Fragen, Fehlerpunkte), Fahrstunden und 3D-Praxisprüfung.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useMemo, useState } from "react";
import { fmtEUR } from "../util.js";
import { useGame, Card, Icon, Btn, Chip, Modal, Bar } from "../ui.jsx";
import { CLASSES, CLASS_IDS, classStatus, fsOf, register, examSheet, submitTheory, practiceTheory } from "../fahrschule.js";

const STEP_TXT = { anmelden: "Anmeldung offen", theorie: "Theorieprüfung offen", stunde: "Fahrstunden", pruefung: "Bereit zur Praxisprüfung" };

export function FahrschulePanel() {
  const { g, run, toast, sfx, openTheory, startDrive } = useGame();
  const p = g.player;
  const lic = CLASS_IDS.filter((c) => p.licenses?.[c]);
  const doRegister = (cls) => {
    const r = run((d) => register(d, cls));
    if (r?.error) {
      toast({ msg: r.error, tone: "bad" });
      sfx?.("fail");
    } else {
      toast({ title: "Angemeldet", msg: `${CLASSES[cls].name}: Lerne für die Theorie und mach dann die Prüfung.`, tone: "good" });
      sfx?.("coin");
    }
  };
  const practice = (cls) => {
    const r = run((d) => practiceTheory(d, cls));
    if (r?.error) return toast({ msg: r.error, tone: "bad" });
    toast({ title: "Theorie geübt", msg: `Übungsbogen ${CLASSES[cls].name} durchgearbeitet.`, tone: "good", deltas: r.deltas });
  };
  return (
    <>
      <Card title="Fahrschule Kesselbach" icon="steer" sub="Am Autohaus · Fahrlehrerin Petra Schwarz · Stand 2026" accent>
        <p className="text-[13px] text-mute mb-2">
          Theorie: 30 Fragen, bestanden bis 10 Fehlerpunkte (aber nicht mit zwei 5-Punkte-Fehlern). Danach Fahrstunden mit Ansagen der Fahrlehrerin und die praktische Prüfung in Kesselbach: Tempo 50, rote Ampeln und Fußgänger beachten.
        </p>
        <div className="flex gap-1.5 flex-wrap" id="fs-licenses">
          <span className="text-[12.5px] text-mute">Deine Führerscheine:</span>
          {lic.length ? lic.map((c) => <Chip key={c} toneName="good">{c}</Chip>) : <Chip>keine</Chip>}
        </div>
      </Card>
      {CLASS_IDS.map((cls) => {
        const C = CLASSES[cls];
        const st = classStatus(p, cls);
        const s = fsOf(p, cls);
        return (
          <Card key={cls} title={`${C.name} · ${C.fahrzeug}`} icon={C.model === "pkw" || C.model === "lkw" || C.model === "bus" ? "car" : "steer"} sub={`${C.desc} Ab ${C.minAge} Jahren · ${fmtEUR(C.kosten)}`} right={st.done ? <Chip toneName="good">bestanden</Chip> : st.blocked ? <Chip toneName="warn">{st.blocked}</Chip> : <Chip toneName="acc">{STEP_TXT[st.step]}</Chip>}>
            <div className="fs-class" id={"fs-" + cls}>
              {st.done && <p className="text-[12.5px] text-good">Führerschein vorhanden – gute Fahrt!</p>}
              {st.blocked && <p className="text-[12.5px] text-mute">Noch nicht möglich: {st.blocked}.</p>}
              {s && !st.done && (
                <div className="grid gap-1 mb-2 text-[12.5px]">
                  <span className="flex items-center gap-2">
                    <Icon name={s.theorie ? "check" : "book"} size={14} /> Theorie {s.theorie ? "bestanden" : `offen${s.theorieVersuche ? ` (${s.theorieVersuche} Versuch${s.theorieVersuche > 1 ? "e" : ""})` : ""}`}
                  </span>
                  <span className="flex items-center gap-2">
                    <Icon name="steer" size={14} /> Fahrstunden
                    <Bar value={Math.min(s.stunden, C.stunden)} max={C.stunden} h={5} className="flex-1" />
                    <span className="num">{Math.min(s.stunden, C.stunden)}/{C.stunden}</span>
                  </span>
                  {s.praxisVersuche > 0 && <span className="text-mute">Praxisprüfung: {s.praxisVersuche} Versuch{s.praxisVersuche > 1 ? "e" : ""}</span>}
                </div>
              )}
              {!st.done && !st.blocked && (
                <div className="flex gap-1.5 flex-wrap">
                  {st.step === "anmelden" && (
                    <Btn small onClick={() => doRegister(cls)} id={"fs-reg-" + cls}>
                      Anmelden ({fmtEUR(C.kosten)})
                    </Btn>
                  )}
                  {(
                    <Btn small kind="ghost" onClick={() => practice(cls)} id={"fs-learn-" + cls}>
                      Theorie üben
                    </Btn>
                  )}
                  {st.step === "theorie" && (
                    <Btn small onClick={() => openTheory?.(cls)} id={"fs-theory-" + cls}>
                      Theorieprüfung (30 Fragen)
                    </Btn>
                  )}
                  {(st.step === "stunde" || st.step === "pruefung") && (
                    <Btn small kind={st.step === "stunde" ? "primary" : "ghost"} onClick={() => startDrive?.(cls, false)} id={"fs-lesson-" + cls}>
                      Fahrstunde{st.left ? ` (noch ${st.left})` : ""}
                    </Btn>
                  )}
                  {st.step === "pruefung" && (
                    <Btn small onClick={() => startDrive?.(cls, true)} id={"fs-exam-" + cls}>
                      Praktische Prüfung
                    </Btn>
                  )}
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}

// Fahrschul-Fenster (vom Autohaus aus)
export function FahrschuleModal({ open, onClose }) {
  if (!open) return null;
  return (
    <Modal open onClose={onClose} title="Fahrschule Kesselbach" wide>
      <div className="grid gap-3" id="fahrschule">
        <FahrschulePanel />
      </div>
    </Modal>
  );
}

// Theorieprüfung: 30 Fragen nacheinander, dann Auswertung mit Fehlerpunkten
export function TheoryExam({ cls, onClose }) {
  const { g, run, sfx, toast } = useGame();
  // Der Bogen bleibt fest, solange die Prüfung offen ist (nach dem Abgeben würfelt das Spiel schon den nächsten)
  const bogen = cls ? fsOf(g.player, cls)?.bogen || 0 : 0;
  const sheet = useMemo(() => (cls ? examSheet(cls, bogen) : []), [cls]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  useEffect(() => {
    setI(0);
    setAnswers([]);
    setResult(null);
  }, [cls]);
  if (!cls) return null;
  const q = sheet[i];
  const pickAns = (k) => {
    const a = [...answers];
    a[i] = k;
    setAnswers(a);
    if (i < sheet.length - 1) setI(i + 1);
  };
  const submit = () => {
    const r = run((d) => submitTheory(d, cls, answers));
    if (!r || r.error) return toast({ msg: r?.error || "Fehler", tone: "bad" });
    setResult(r);
    sfx?.(r.passed ? "promo" : "fail");
  };
  const done = answers.filter((x) => x != null).length;
  return (
    <Modal open onClose={onClose} title={`Theorieprüfung ${CLASSES[cls].name}`} wide>
      <div id="theory" className="theory">
        {result ? (
          <div id="theory-result" data-passed={result.passed ? "1" : "0"}>
            <p className={`text-[18px] font-semibold mb-1 ${result.passed ? "text-good" : "text-bad"}`}>{result.passed ? "Bestanden!" : "Nicht bestanden"}</p>
            <p className="text-[13px] text-mute mb-3">
              {result.punkte} Fehlerpunkte{result.fuenfer ? `, davon ${result.fuenfer}× 5 Punkte` : ""} · erlaubt sind höchstens 10 und nicht zwei 5-Punkte-Fehler.
              {result.passed ? " Jetzt geht es an die Fahrstunden." : " Übe weiter und versuche es erneut (Wiederholung 22 €)."}
            </p>
            {result.wrong.length > 0 && (
              <div className="grid gap-1.5 mb-3 max-h-[40vh] overflow-auto">
                {result.wrong.map((k) => (
                  <div key={k} className="text-[12.5px] theory-wrong">
                    <b>
                      {sheet[k].nr}. {sheet[k].q}
                    </b>
                    <span className="block text-good">Richtig: {sheet[k].a[sheet[k].ok]}</span>
                  </div>
                ))}
              </div>
            )}
            <Btn onClick={onClose} id="theory-close">
              Schließen
            </Btn>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 mb-2 text-[12.5px] text-mute">
              <span className="num">
                Frage {i + 1}/{sheet.length}
              </span>
              <Bar value={done} max={sheet.length} h={5} className="flex-1" />
              <Chip toneName={q.pts === 5 ? "bad" : q.pts >= 4 ? "warn" : "mute"}>{q.pts} Pkt.</Chip>
            </div>
            <p className="text-[15px] font-medium mb-3" id="theory-q">
              {q.q}
            </p>
            <div className="grid gap-2 mb-3">
              {q.a.map((t, k) => (
                <button key={k} className={`theory-a ${answers[i] === k ? "on" : ""}`} onClick={() => pickAns(k)} id={"ans-" + k}>
                  {t}
                </button>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              <Btn small kind="ghost" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} id="theory-prev">
                Zurück
              </Btn>
              <Btn small kind="ghost" onClick={() => setI(Math.min(sheet.length - 1, i + 1))} disabled={i === sheet.length - 1} id="theory-next">
                Weiter
              </Btn>
              <span className="flex-1" />
              <Btn small onClick={submit} disabled={done < sheet.length} id="theory-submit">
                Abgeben ({done}/{sheet.length})
              </Btn>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// Overlay während Fahrstunde/Prüfung: Ansage, Kontrollpunkte, Fehler, Tempo
export function DriveOverlay({ drive, onAbort }) {
  const [kmh, setKmh] = useState(0);
  useEffect(() => {
    if (!drive) return;
    const t = setInterval(() => {
      const c = window.__praesimWorld?.car;
      setKmh(c ? Math.round(Math.abs(c.speed) * 3.6) : 0);
    }, 200);
    return () => clearInterval(t);
  }, [drive]);
  if (!drive) return null;
  const serious = drive.faults.filter((f) => f.serious).length;
  return (
    <div className="drive-ov" id="drive-overlay" data-exam={drive.exam ? "1" : "0"}>
      <div className="drive-top">
        <span className="drive-who">
          <Icon name="steer" size={15} /> {drive.exam ? "Praktische Prüfung" : "Fahrstunde"} · {CLASSES[drive.cls].name}
        </span>
        <span className={`drive-speed num ${kmh > 55 ? "bad" : ""}`} id="drive-speed">
          {kmh} km/h
        </span>
      </div>
      <p className="drive-say" id="drive-say">
        „{drive.text}“
      </p>
      <div className="drive-foot">
        <span className="num">
          Punkt {Math.min(drive.idx + 1, drive.total)}/{drive.total}
        </span>
        <span id="drive-faults" className={serious ? "text-bad" : drive.faults.length ? "text-warn" : ""}>
          Fehler: {drive.faults.length}
          {serious ? ` (${serious} schwer)` : ""}
        </span>
        <button className="drive-abort" onClick={onAbort} id="drive-abort">
          Abbrechen
        </button>
      </div>
      {drive.last && (
        <p className={`drive-fault ${drive.last.serious ? "bad" : ""}`} key={drive.faults.length}>
          {drive.last.serious ? "Schwerer Fehler: " : "Fehler: "}
          {drive.last.text}
        </p>
      )}
    </div>
  );
}
