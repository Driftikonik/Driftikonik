import React, { useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay, fmtDate, fmtIBAN, validIBAN, weekday, WD, plural} from "../util.js";
import { useGame, Card, Meter, Icon, ActionBtn, Chip, Row, Bar, Btn, Empty, Modal, Lock, Avatar, PartyChip } from "../ui.jsx";
import { reqStatus, electionFor, tierForRank, TIER_LABEL, electionScore, fraktionsLinie, voteForecast, person, fullName, rankTitle, bgDuration, bgCalc, seats, crisisDecider, diff, gehaltBrutto, netto, freibetrag, genderOfP } from "../engine.js";
import { courseCost, courseTermine } from "../actions.js";
import { ReformEditor } from "./Staat.jsx";

const NEXT_ACTIONS = {
  0: [["minijob_suchen"], ["bewerbung"]],
  1: [["bewerbung"]],
  2: [["bewerbung_sb"]],
  3: [["wahl_anmelden", "stadtrat"]],
  4: [["wahl_anmelden", "buergermeister"]],
  5: [["wahl_anmelden", "bundestag"]],
  6: [["mi_bewerben"], ["ka_kandidatur"], ["ka_misstrauen"]],
  7: [["wahl_anmelden", "praesident"], ["ka_kandidatur"], ["ka_misstrauen"]],
  8: [["wahl_anmelden", "praesident"]],
};
export const UNLOCKS = {
  1: ["Schichtplan im Getränkemarkt", "Aufstocken mit Bürgergeld (Veränderungsmitteilung!)", "Ratenkredit möglich"],
  2: ["Aufgabenboard im Rathaus", "Kantine", "Bewerbung als Sachbearbeiter"],
  3: ["Aktenstapel: Du entscheidest über Bürgergeld-Anträge", "Immobilienfinanzierung", "Kandidatur für den Stadtrat"],
  4: ["Ratsinformationssystem: Tagesordnung und Anträge", "Lobby-Kontakte", "Pressearbeit"],
  5: ["Stadtkasse und Großprojekte", "Gewerbesteuer-Hebesatz", "Lokale Krisen entscheiden"],
  6: ["Plenum: Bundesgesetze mitbestimmen", "Kleine Anfragen gegen Rivalen", "Weg ins Kabinett"],
  7: ["Eigene Gesetzentwürfe im Ressort", "Reformen vorschlagen", "Krisenstab"],
  8: ["Bundeshaushalt und Steuern", "Bürgergeld-Satz festlegen", "Kabinett ernennen und entlassen", "Polizei steuern"],
  9: ["Dekrete und Veto", "Oberbefehl über die Streitkräfte", "Notstand und Begnadigung", "Bundestag auflösen"],
};

// Was ab welchem Alter erlaubt ist (deutsches Recht, vereinfacht)
export const AB_ALTER = [
  [6, "Einschulung – ab jetzt Schulpflicht", "grad"],
  [13, "Schülerjob (leichte Arbeit, max. 2 Std.), Schülerpraktikum, Klipp", "briefcase"],
  [15, "Roller-Führerschein (Klasse AM), Psychotherapie selbst beantragen", "steer"],
  [16, "Ausbildung, Nebenjob über die Jobbörse, Fitnessstudio, Motorrad-Führerschein A1, VHS-Kurse", "briefcase"],
  [17, "Begleitetes Fahren (Klasse B)", "car"],
  [18, "Volljährig: Bürgergeld, eigene Wohnung, Autokauf, Party, Politik, Wahlrecht", "star"],
];
function Kindheit() {
  const { g } = useGame();
  const p = g.player;
  const a = p.alter ?? 0;
  const tg = a >= 6 ? 15 + (a - 6) * 4 : 0;
  return (
    <>
      <Card accent>
        <p className="eyebrow">Kindheit & Jugend in Kesselbach</p>
        <h2 className="h2" id="kind-titel">{rankTitle(g, p)} · {a} {a === 1 ? "Jahr" : "Jahre"}</h2>
        <p className="text-[13px] text-mute mt-1">Bis 18 sorgen deine Eltern für Wohnung, Essen und Kleidung. Deine Aufgaben: spielen, lernen, Schule. Bürgergeld, eigene Wohnung, Minijobs und Politik kommen erst, wenn du volljährig bist.</p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="kpi">
            <span className="kpi-l">Taschengeld</span>
            <span className="kpi-v">{tg ? fmtEUR(tg) : "–"}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Wohnen</span>
            <span className="kpi-v">{p.housing === "eltern" ? "Eltern" : "eigen"}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Volljährig</span>
            <span className="kpi-v">in {18 - a} J.</span>
          </div>
        </div>
      </Card>
      <Card title="Ab wann darf ich was?" icon="calendar" sub="Jugendschutz und Jugendarbeitsschutz – so wie im echten Leben" className="ab-alter-card">
        <div className="grid gap-1.5">
          {AB_ALTER.map(([ab, text, icon]) => (
            <div key={ab} className={`ab-alter ${a >= ab ? "ok" : ""}`} data-ab={ab}>
              <span className="ab-alter-n">{a >= ab ? <Icon name="check" size={14} /> : ab}</span>
              <span className="text-[13px]">
                <b>{a >= ab ? "Schon erlaubt" : `Ab ${ab}`}:</b> {text}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
export function AmtTab() {
  const { g } = useGame();
  const p = g.player;
  const R = D.RANKS[p.rank];
  const br = gehaltBrutto(g, p);
  if ((p.alter ?? 30) < 18 && p.rank === 0)
    return (
      <div className="stack">
        <Kindheit />
        {p.bg.status !== "none" && <Jobcenter />}
        {(p.alter ?? 0) >= 16 && <Bildung />}
      </div>
    );
  return (
    <div className="stack">
      <Card accent>
        <p className="eyebrow">{R.portal}</p>
        <h2 className="h2">{rankTitle(g, p)}</h2>
        <p className="text-[13px] text-mute mt-1">{R.desc}</p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="kpi">
            <span className="kpi-l">Einkommen</span>
            <span className="kpi-v">{br ? fmtEUR(netto(br, g)) : p.bg.status === "bewilligt" ? fmtEUR(bgCalc(g, p).total) : "0 €"}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Macht</span>
            <span className="kpi-v">{R.macht}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Erfahrung</span>
            <span className="kpi-v">{fmtNum(p.erfahrung, 0)}</span>
          </div>
        </div>
      </Card>
      <Ladder />
      {(p.rank <= 1 || !["none", "beendet"].includes(p.bg.status)) && <Jobcenter />}
      {p.rank === 1 && <Schichtplan />}
      {p.rank <= 2 && <Minijobs />}
      {p.rank === 2 && <Praktikum />}
      {p.rank === 3 && <Akten />}
      {p.rank === 4 && <Stadtrat />}
      {p.rank === 5 && <Rathaus />}
      {p.rank === 6 && <Plenum />}
      {p.rank === 7 && <Ministerium />}
      {p.rank === 8 && <Kanzleramt />}
      {p.rank === 9 && <Praesidialamt />}
      <Wahlkampf />
      <Bildung />
      <Partei />
    </div>
  );
}

function Ladder() {
  const { g } = useGame();
  const p = g.player;
  const next = p.rank + 1;
  const reqs = next <= 9 ? reqStatus(g, p, next) : [];
  const done = reqs.filter((r) => r.ok).length;
  return (
    <Card title="Karriereleiter" icon="trending" sub={next <= 9 ? `Nächster Schritt: ${D.rankName(next, genderOfP(p))}` : g.terms >= 2 ? "Wiedergewählt – du hast alles erreicht." : "Ziel: Wiederwahl bei der nächsten Präsidentenwahl."}>
      <div className="ladder" role="list">
        {D.RANKS.map((r) => (
          <div key={r.id} role="listitem" className={`ladder-step ${r.id < p.rank ? "done" : r.id === p.rank ? "now" : ""}`}>
            <span className="ladder-dot">{r.id < p.rank ? <Icon name="check" size={12} /> : r.id + 1}</span>
            <span className="ladder-name">{D.rankShort(r.id, genderOfP(p))}</span>
          </div>
        ))}
      </div>
      {next <= 9 && (
        <>
          <div className="flex items-center justify-between text-[12.5px] mt-3 mb-1">
            <span className="text-mute">Voraussetzungen ({D.DIFFS[g.diff].name})</span>
            <span className="num">
              {done}/{reqs.length}
            </span>
          </div>
          <div className="grid gap-1.5">
            {reqs.map((r) => (
              <div key={r.key} className="req">
                <Icon name={r.ok ? "check" : "x"} size={14} className={r.ok ? "text-good" : "text-bad"} />
                <span className="flex-1 text-[13px]">{r.label}</span>
                {typeof r.need === "number" ? (
                  <span className="flex items-center gap-2 w-[42%]">
                    <Bar value={Math.min(r.have, r.need)} max={r.need} toneName={r.ok ? "good" : "warn"} h={4} className="flex-1" />
                    <span className="num text-[12px] w-[58px] text-right">
                      {r.have}/{r.need}
                    </span>
                  </span>
                ) : (
                  <span className="num text-[12px]">{r.have}</span>
                )}
              </div>
            ))}
          </div>
          <p className="text-[12.5px] text-mute mt-2">
            <Icon name="info" size={12} className="inline -mt-0.5" /> {D.HOW_TO_RANK[next]}
          </p>
          <div className="grid gap-2 mt-2">
            {(NEXT_ACTIONS[p.rank] || []).map(([id, arg]) => (
              <ActionBtn key={id + arg} id={id} arg={arg} icon="trending" />
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

const BG_STEPS = [
  ["eingereicht", "Antrag eingereicht"],
  ["pruefung", "In Prüfung"],
  ["bewilligt", "Bescheid"],
];
function Jobcenter() {
  const ctx = useGame();
  const { g, openForm } = ctx;
  const p = g.player;
  const b = p.bg;
  const st = b.status;
  const label = { none: "Kein Antrag", eingereicht: "Eingegangen", pruefung: "In Prüfung", nachforderung: "Unterlagen fehlen", bewilligt: "Bewilligt", abgelehnt: "Abgelehnt", beendet: "Beendet", aufgehoben: "Aufgehoben" }[st];
  const tn = { bewilligt: "good", abgelehnt: "bad", aufgehoben: "bad", nachforderung: "warn" }[st] || "mute";
  const stepIdx = { eingereicht: 0, pruefung: 1, nachforderung: 1, bewilligt: 2, abgelehnt: 2 }[st] ?? -1;
  const bd = bgDuration(g, p);
  const calc = bgCalc(g, p);
  return (
    <Card title="Jobcenter Kesselbach" icon="building" sub="Haus A · Mo–Fr 8–12 Uhr · Bürgergeld nach SGB II" right={<Chip toneName={tn}>{label}</Chip>}>
      {b.az && <Row label="Aktenzeichen" value={b.az} mono />}
      {stepIdx >= 0 && (
        <div className="steps my-3">
          {BG_STEPS.map(([k, l], i) => (
            <div key={k} className={`step ${i < stepIdx ? "done" : i === stepIdx ? (st === "abgelehnt" ? "bad" : st === "nachforderung" ? "warn" : "now") : ""}`}>
              <span className="step-dot" />
              <span className="step-l">{i === 1 && st === "nachforderung" ? "Nachforderung" : i === 2 && st === "abgelehnt" ? "Abgelehnt" : l}</span>
            </div>
          ))}
        </div>
      )}
      {st === "none" || st === "abgelehnt" || st === "beendet" || st === "aufgehoben" ? (
        <>
          <p className="text-[13px] text-mute mb-2">
            Voraussichtlicher Anspruch: <b className="text-fg num">{fmtEUR(bgCalc(g, p, p.rank === 1 ? 603 : p.minijobMonat).total + (p.bg.meldeEinkommen ? 0 : 0))}</b> pro Monat. Bearbeitungszeit derzeit ca. {bd.days} Tage. Vermögensfreibetrag {fmtEUR(freibetrag(g, p))}.
          </p>
          {b.reason && st === "abgelehnt" && <div className="note note-bad mb-2">{b.reason}</div>}
          <Btn onClick={openForm} className="w-full" id="btn-bgform">
            <Icon name="file" /> Bürgergeld-Antrag ausfüllen
          </Btn>
          {st === "abgelehnt" && (
            <div className="mt-2">
              <ActionBtn id="jc_widerspruch" arg="ablehnung" icon="gavel" />
            </div>
          )}
        </>
      ) : null}
      {(st === "eingereicht" || st === "pruefung") && (
        <p className="text-[13px] text-mute">
          {st === "eingereicht" ? `Vollständigkeitsprüfung bis ca. ${fmtDay(b.checkDay)}.` : `Entscheidung voraussichtlich am ${fmtDay(b.decisionDay)}.`} Du kannst nichts beschleunigen – außer mit guten Kontakten.
        </p>
      )}
      {st === "nachforderung" && (
        <>
          <div className="note note-warn mb-2">
            Frist: <b>{fmtDate(b.deadline)}</b>. {b.routine ? `Angefordert: ${b.routine}.` : `${b.errors.length} Fehler im Antrag – siehe Mitwirkungsaufforderung im Postfach.`}
          </div>
          {b.routine ? (
            <ActionBtn id="bg_nachreichen" icon="send" />
          ) : (
            <Btn onClick={openForm} className="w-full" id="btn-bgfix">
              <Icon name="file" /> Antrag korrigieren und Nachweise nachreichen
            </Btn>
          )}
        </>
      )}
      {st === "bewilligt" && (
        <>
          <Row label="Monatlich" value={fmtEUR(calc.total, true)} mono sub={`Regelsatz ${fmtEUR(calc.satz)} + KdU ${fmtEUR(calc.kdu)}${calc.anr ? ` − Einkommen ${fmtEUR(calc.anr)}` : ""}${calc.sank ? ` − Minderung ${fmtEUR(calc.sank)}` : ""}`} />
          <Row label="Bewilligt bis" value={fmtDate(b.bis)} />
          {b.termin && <Row label="Nächster Termin" value={`${fmtDay(b.termin.day)}, ${b.termin.zeit} Uhr`} sub={`Zimmer ${b.termin.raum} · ${b.termin.sb}`} />}
          <Row label="Bewerbungen diesen Monat" value={`${b.bewerbungenMonat} / 2 (Kooperationsplan)`} />
          {b.gutschein && <div className="note note-good my-2">Du hast einen Bildungsgutschein (siehe Weiterbildung).</div>}
          {b.sanktion > 0 && <div className="note note-bad my-2">Leistungsminderung {b.sanktion} % bis {fmtDate(b.sanktionUntil)}.</div>}
          <div className="grid gap-2 mt-2">
            <ActionBtn id="jc_termin" icon="calendar" />
            {b.needsVM && <ActionBtn id="jc_vm" icon="alert" />}
            <ActionBtn id="jc_wba" icon="refresh" />
            {b.wba?.nachf && <ActionBtn id="jc_wba_nachreichen" icon="send" />}
            {b.sanktion > 0 && <ActionBtn id="jc_widerspruch" arg="sanktion" icon="gavel" />}
            {!p.flags.rundfunkBefreit && <ActionBtn id="jc_rundfunk" icon="file" compact />}
          </div>
        </>
      )}
      {b.widerspruch && <div className="note mt-2">Widerspruch läuft – Entscheidung ca. {fmtDay(b.widerspruch.resultDay)} (Chance {b.widerspruch.chance} %).</div>}
      {(p.flags.bewerbungen || []).length > 0 && (
        <div className="mt-3">
          <h4 className="h4 mb-1">Offene Bewerbungen</h4>
          {(p.flags.bewerbungen || []).map((x, i) => (
            <Row key={i} label={x.kind === "sachbearbeiter" ? "Jobcenter (Sachbearbeitung)" : x.ziel} value={`Antwort ca. ${fmtDay(x.day)}`} />
          ))}
        </div>
      )}
    </Card>
  );
}

function Minijobs() {
  const { g } = useGame();
  const p = g.player;
  return (
    <Card title="Minijobs und Nebenverdienst" icon="wallet" sub={`Diesen Monat: ${fmtEUR(p.minijobMonat)} von 603 € Minijob-Grenze${p.bg.status === "bewilligt" ? " · Beim Bürgergeld sind 100 € frei, darüber wird teilweise angerechnet." : ""}`}>
      <Bar value={p.minijobMonat} max={603} toneName={p.minijobMonat > 603 ? "bad" : "acc"} />
      <div className="grid gap-2 mt-3">
        {Object.keys(D.MINIJOBS).map((id) => (
          <ActionBtn key={id} id={"mj_" + id} icon={D.MINIJOBS[id].schwarz ? "eye" : "briefcase"} />
        ))}
      </div>
    </Card>
  );
}

function Schichtplan() {
  const { g } = useGame();
  const p = g.player;
  const days = [1, 2, 3, 4, 5, 6, 0];
  return (
    <Card title="Schichtplan Kessel-Quelle" icon="calendar" sub={`Abmahnungen: ${p.flags.abmahnungen || 0}/3 · Schichten diesen Monat: ${p.flags.schichtIst || 0}/${p.flags.schichtSoll || 0}`}>
      <div className="week">
        {days.map((d) => {
          const isShift = (p.flags.schichten || []).includes(d);
          const isToday = weekday(g.day) === d;
          return (
            <div key={d} className={`week-day ${isShift ? "shift" : ""} ${isToday ? "today" : ""}`}>
              <span className="text-[11px]">{WD[d]}</span>
              <span className="text-[11px] font-semibold">{isShift ? "14–20" : "frei"}</span>
            </div>
          );
        })}
      </div>
      <div className="grid gap-2 mt-3">
        <ActionBtn id="schicht" icon="briefcase" />
        <ActionBtn id="extraschicht" icon="plus" compact />
      </div>
    </Card>
  );
}

function Praktikum() {
  const { g } = useGame();
  const p = g.player;
  return (
    <Card title="Aufgabenboard Büroleitung" icon="file" sub={`Beurteilung: ${Math.round(p.flags.beurteilung || 50)}/100 – eine gute Beurteilung hilft beim Auswahlgespräch.`}>
      <Bar value={p.flags.beurteilung || 50} toneName={tone2(p.flags.beurteilung || 50)} />
      <div className="grid gap-2 mt-3">
        {g.tasks.length ? (
          g.tasks.map((t) => <ActionBtn key={t.id} id="task" arg={t.id} icon="check" desc={`Fällig: ${t.due <= g.day ? "heute" : fmtDay(t.due)} · Erfahrung +${t.x}`} />)
        ) : (
          <Empty icon="check">{weekday(g.day) === 0 || weekday(g.day) === 6 ? "Wochenende – das Rathaus ist zu." : "Alle Aufgaben erledigt."}</Empty>
        )}
        <ActionBtn id="pr_kaffee" icon="users" compact />
      </div>
    </Card>
  );
}
const tone2 = (v) => (v >= 60 ? "good" : v >= 40 ? "warn" : "bad");

function Akten() {
  const { g, act } = useGame();
  const p = g.player;
  const [open, setOpen] = useState(null);
  const [ibanCheck, setIbanCheck] = useState(null);
  const a = g.akten.find((x) => x.id === open);
  const st = p.flags.akten || { ok: 0, fehl: 0 };
  const quote = st.ok + st.fehl ? Math.round((st.ok / (st.ok + st.fehl)) * 100) : 100;
  return (
    <Card title="Aktenstapel Bürgergeld" icon="file" sub={`Entschieden: ${st.ok + st.fehl} · Trefferquote ${quote} %`}>
      {g.akten.length ? (
        <div className="grid gap-2">
          {g.akten.map((x) => (
            <button key={x.id} className="akte" onClick={() => { setOpen(x.id); setIbanCheck(null); }} id={`akte-${x.id}`}>
              <Icon name="file" size={18} className="text-acc" />
              <span className="flex-1 min-w-0 text-left">
                <span className="block font-semibold truncate">
                  {x.vorname} {x.nachname}
                  {x.botId ? " ★" : ""}
                </span>
                <span className="block text-[12px] text-mute">Eingang {fmtDate(Math.max(1, x.eingang))} · Hauptantrag + Anlagen</span>
              </span>
              <Icon name="right" size={16} />
            </button>
          ))}
        </div>
      ) : (
        <Empty icon="check">Schreibtisch leer. Neue Akten kommen werktags.</Empty>
      )}
      <div className="grid gap-2 mt-3">
        <ActionBtn id="sb_beratung" icon="users" />
        <ActionBtn id="sb_ueberstunden" icon="clock" compact />
        <ActionBtn id="pr_kaffee" icon="users" compact />
      </div>
      <Modal open={!!a} onClose={() => setOpen(null)} title={a ? `Akte ${a.vorname} ${a.nachname}` : ""} wide>
        {a && (
          <div className="grid gap-3 text-[13.5px]">
            {a.botId && <div className="note">★ Mitspieler: {fullName(person(g, a.botId))}</div>}
            <div className="card-flat">
              <h4 className="h4 mb-1">Hauptantrag</h4>
              <Row label="Name" value={`${a.vorname} ${a.nachname}`} />
              <Row label="Alter" value={plural(a.alter, "Jahr", "Jahre")} />
              <Row label="Unterschrift" value={a.unterschrift ? "vorhanden" : <span className="text-bad">fehlt</span>} />
            </div>
            <div className="card-flat">
              <h4 className="h4 mb-1">Anlage KdU / VM / EK</h4>
              <Row label="Kaltmiete" value={fmtEUR(a.kalt)} mono />
              <Row label="Nebenkosten" value={fmtEUR(a.nk)} mono />
              <Row label="Angegebener Kontostand" value={fmtEUR(a.angabe)} mono />
              <Row label="Angegebenes Einkommen" value={fmtEUR(a.einkommenAngabe)} mono />
              <Row label="IBAN" value={fmtIBAN(a.iban)} mono />
              <div className="flex items-center gap-2 mt-1">
                <Btn small kind="ghost" onClick={() => setIbanCheck(validIBAN(a.iban))}>
                  IBAN-Prüfsumme prüfen
                </Btn>
                {ibanCheck != null && <Chip toneName={ibanCheck ? "good" : "bad"}>{ibanCheck ? "gültig" : "Prüfsumme falsch"}</Chip>}
              </div>
            </div>
            <div className="card-flat">
              <h4 className="h4 mb-1">Beigefügte Nachweise</h4>
              {["Personalausweis", "Mietvertrag", "Nebenkostenabrechnung", "Kontoauszüge (3 Monate)"].map((x) => (
                <div key={x} className="flex items-center gap-2">
                  <Icon name={a.anlagen.includes(x) ? "check" : "x"} size={14} className={a.anlagen.includes(x) ? "text-good" : "text-bad"} />
                  {x}
                </div>
              ))}
            </div>
            <div className="card-flat">
              <h4 className="h4 mb-1">Kontoauszug (Auszug)</h4>
              {a.konto.lines.map((l, i) => (
                <Row key={i} label={l.t} value={<span className={l.v < 0 ? "text-bad" : "text-good"}>{fmtEUR(l.v, true)}</span>} />
              ))}
              <Row label="Saldo" value={fmtEUR(a.konto.saldo, true)} mono />
              <p className="text-[11.5px] text-mute mt-1">Vermögensfreibetrag: {fmtEUR(freibetrag(g, { kinder: 0 }))}.</p>
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              <Btn kind="good" onClick={() => { act("akte", { id: a.id, decision: "bewilligen" }); setOpen(null); }}>
                Bewilligen
              </Btn>
              <Btn kind="warn" onClick={() => { act("akte", { id: a.id, decision: "nachfordern" }); setOpen(null); }}>
                Nachfordern
              </Btn>
              <Btn kind="danger" onClick={() => { act("akte", { id: a.id, decision: "ablehnen" }); setOpen(null); }}>
                Ablehnen
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

function Stadtrat() {
  const { g, act } = useGame();
  const p = g.player;
  return (
    <>
      <Card title="Tagesordnung der Ratssitzung" icon="vote" sub="Die Fraktion empfiehlt eine Linie. Gegen sie zu stimmen kostet Loyalität, kann aber beim Volk punkten.">
        {g.tops.length ? (
          <div className="grid gap-2">
            {g.tops.map((t, i) => (
              <div key={t.id} className="card-flat">
                <div className="flex justify-between gap-2">
                  <b className="text-[14px]">
                    TOP {i + 1}: {t.t}
                  </b>
                </div>
                <div className="flex flex-wrap gap-1 my-1.5">
                  <Chip toneName="acc">Fraktion: {t.line === "ja" ? "Ja" : "Nein"}</Chip>
                  <Chip toneName={t.popYes > t.popNo ? "good" : t.popYes < t.popNo ? "bad" : "mute"}>Volk: {t.popYes > t.popNo ? "eher dafür" : t.popYes < t.popNo ? "eher dagegen" : "egal"}</Chip>
                  {t.voted && <Chip toneName="good">Abgestimmt: {t.voted === "ja" ? "Ja" : "Nein"}</Chip>}
                </div>
                {!t.voted && (
                  <div className="grid grid-cols-2 gap-2">
                    <Btn small kind="good" onClick={() => act("rat_vote", { id: t.id, vote: "ja" })}>
                      Ja
                    </Btn>
                    <Btn small kind="danger" onClick={() => act("rat_vote", { id: t.id, vote: "nein" })}>
                      Nein
                    </Btn>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <Empty>Die nächste Tagesordnung kommt am Montag.</Empty>
        )}
      </Card>
      <Card title="Eigene Anträge und Ratsarbeit" icon="file">
        <div className="grid gap-2">
          {Object.keys(D.STADTRAT_ANTRAEGE).map((id) =>
            g.city.antraege[id] ? (
              <Row key={id} label={D.STADTRAT_ANTRAEGE[id].name} value={<Chip toneName={g.city.antraege[id] === "angenommen" ? "good" : "bad"}>{g.city.antraege[id]}</Chip>} />
            ) : (
              <ActionBtn key={id} id="sr_antrag" arg={id} icon="file" />
            )
          )}
          <ActionBtn id="sr_sprechstunde" icon="users" />
          <ActionBtn id="sr_presse" icon="megaphone" />
          <ActionBtn id="sr_netzwerk" icon="share" />
          <ActionBtn id="pressemitteilung" icon="send" compact />
          <ActionBtn id="sr_lobby" icon="eye" />
        </div>
      </Card>
    </>
  );
}

function Rathaus() {
  const { g, act } = useGame();
  const p = g.player;
  const [heb, setHeb] = useState(g.city.hebesatz);
  const isK = g.nation.buergermeisterId === "p";
  return (
    <>
      <Card title="Stadtkasse Kesselbach" icon="wallet" accent sub={isK ? "Monatliche Einnahmen: Grundzuweisung 0,45 Mio. € + Gewerbesteuer." : "Du bist Stadtoberhaupt einer Nachbargemeinde."}>
        <div className="num text-[28px] font-bold">{fmtNum(g.city.kasse, 2)} Mio. €</div>
        <label className="field mt-3" htmlFor="hebesatz">
          <span className="field-label">
            Gewerbesteuer-Hebesatz: <b className="num text-fg">{heb} %</b> (aktuell {g.city.hebesatz} %)
          </span>
          <input id="hebesatz" type="range" min="300" max="550" step="10" value={heb} onChange={(e) => setHeb(Number(e.target.value))} className="range" />
        </label>
        <ActionBtn id="bm_hebesatz" arg={heb} icon="check" compact />
      </Card>
      <Card title="Großprojekte" icon="building">
        <div className="grid gap-2">
          {Object.entries(D.STADTPROJEKTE).map(([id, P]) => {
            const pr = g.city.projects[id];
            if (pr) {
              const prog = pr.done ? 100 : Math.min(100, ((g.day - pr.start) / P.dauer) * 100);
              return (
                <div key={id} className="card-flat">
                  <div className="flex justify-between gap-2">
                    <b>{P.name}</b>
                    <Chip toneName={pr.done ? "good" : "acc"}>{pr.done ? "fertig" : `${Math.round(prog)} %`}</Chip>
                  </div>
                  <Bar value={prog} toneName={pr.done ? "good" : "acc"} h={4} className="mt-1" />
                  <p className="text-[12px] text-mute mt-1">{P.desc}</p>
                </div>
              );
            }
            return <ActionBtn key={id} id="bm_projekt" arg={id} icon="building" />;
          })}
        </div>
      </Card>
      <Card title="Amtsgeschäfte" icon="briefcase">
        <div className="grid gap-2">
          <ActionBtn id="bm_versammlung" icon="users" />
          <ActionBtn id="bm_einweihung" icon="star" />
          <ActionBtn id="bm_investor" icon="briefcase" />
          <ActionBtn id="bm_verwaltung" icon="settings" />
          <ActionBtn id="sr_sprechstunde" icon="users" compact />
          <ActionBtn id="sr_presse" icon="megaphone" compact />
          <ActionBtn id="pressemitteilung" icon="send" compact />
          <ActionBtn id="sr_lobby" icon="eye" />
        </div>
      </Card>
    </>
  );
}

export function VoteList({ showVote, showVeto }) {
  const { g, act } = useGame();
  const p = g.player;
  if (!g.votes.length) return <Empty icon="vote">Keine laufenden Abstimmungen.</Empty>;
  return (
    <div className="grid gap-2">
      {g.votes.map((v) => {
        const f = voteForecast(g, { align: v.align, controversy: v.controversy }, person(g, v.by));
        const line = fraktionsLinie(g, p, v);
        return (
          <div key={v.id} className="card-flat">
            <div className="flex justify-between gap-2">
              <b className="text-[14px]">{v.title}</b>
              <Chip toneName={f.chance >= 50 ? "good" : "bad"}>{f.chance} %</Chip>
            </div>
            <p className="text-[12px] text-mute">
              Eingebracht von {fullName(person(g, v.by))} · Abstimmung {fmtDay(v.day)} · erwartet {f.expYes} Ja-Stimmen
              {v.vetoed ? " · VETO" : ""}
            </p>
            <div className="flex flex-wrap gap-1 my-1.5">
              {f.detail.map((d) => (
                <span key={d.party} className="chip" style={{ color: D.PARTIES[d.party].color, borderColor: D.PARTIES[d.party].color + "55" }}>
                  {D.PARTIES[d.party].short} {d.seats} · {Math.round(d.pYes * 100)} %
                </span>
              ))}
            </div>
            {showVote && p.rank >= 6 && (
              <>
                <p className="text-[12px] mb-1">
                  Fraktionslinie: <b>{{ ja: "Ja", nein: "Nein", enthaltung: "keine" }[line]}</b>
                  {v.playerVote && ` · Deine Stimme: ${v.playerVote}`}
                </p>
                {!v.playerVote && (
                  <div className="grid grid-cols-3 gap-2">
                    <Btn small kind="good" onClick={() => act("mdb_vote", { id: v.id, vote: "ja" })}>
                      Ja
                    </Btn>
                    <Btn small kind="danger" onClick={() => act("mdb_vote", { id: v.id, vote: "nein" })}>
                      Nein
                    </Btn>
                    <Btn small kind="ghost" onClick={() => act("mdb_vote", { id: v.id, vote: "enthaltung" })}>
                      Enthaltung
                    </Btn>
                  </div>
                )}
              </>
            )}
            {showVeto && p.rank === 9 && !v.vetoed && v.by !== "p" && (
              <div className="mt-2">
                <ActionBtn id="pr_veto" arg={v.id} icon="x" compact />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function BotSelect({ value, onChange, filter, id }) {
  const { g } = useGame();
  const list = g.bots.filter(filter || (() => true));
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map((b) => (
        <option key={b.id} value={b.id}>
          {fullName(b)} · {rankTitle(g, b)}
        </option>
      ))}
    </select>
  );
}
function LawSelect({ value, onChange, filter, id }) {
  const { g } = useGame();
  const list = Object.entries(D.LAWS).filter(([lid]) => !g.laws[lid]?.active && (!filter || filter(lid)));
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {list.map(([lid, L]) => (
        <option key={lid} value={lid}>
          {L.name}
        </option>
      ))}
    </select>
  );
}

function Plenum() {
  const { g } = useGame();
  const [target, setTarget] = useState(g.bots[0].id);
  const [law, setLaw] = useState(Object.keys(D.LAWS).find((id) => !g.laws[id]?.active) || "digital");
  return (
    <>
      <Card title="Plenum: Laufende Abstimmungen" icon="vote" sub="630 Sitze, Mehrheit ab 316. Abweichen von der Fraktionslinie kostet Loyalität.">
        <VoteList showVote />
      </Card>
      <Card title="Parlamentsarbeit" icon="landmark">
        <div className="grid gap-2">
          <ActionBtn id="mdb_rede" icon="megaphone" />
          <ActionBtn id="mdb_ausschuss" icon="users" />
          <ActionBtn id="mdb_wahlkreis" icon="home" />
          <ActionBtn id="mi_talkshow" icon="star" />
          <ActionBtn id="pressemitteilung" icon="send" compact />
          <ActionBtn id="mi_lobby" icon="eye" />
        </div>
      </Card>
      <Card title="Kleine Anfrage" icon="file" sub="Die Regierung muss antworten – manchmal kommen dabei Geheimnisse ans Licht.">
        <BotSelect id="anfrage-target" value={target} onChange={setTarget} />
        <div className="mt-2">
          <ActionBtn id="mdb_anfrage" arg={target} icon="eye" />
        </div>
      </Card>
      <Card title="Gesetzentwurf aus der Mitte des Bundestags" icon="gavel" sub="Ohne Regierung im Rücken schwer durchzubringen.">
        <LawSelect id="mdb-law" value={law} onChange={setLaw} />
        <p className="text-[12px] text-mute mt-1">{D.LAWS[law]?.desc}</p>
        <div className="mt-2">
          <ActionBtn id="mdb_gesetz" arg={law} icon="gavel" />
        </div>
      </Card>
    </>
  );
}

function Ministerium() {
  const { g } = useGame();
  const p = g.player;
  const laws = Object.entries(D.LAWS).filter(([, L]) => !p.ressort || L.ressort === p.ressort);
  return (
    <>
      <Card title={`Ministerium für ${D.RESSORTS[p.ressort] || "besondere Aufgaben"}`} icon="building" accent>
        <div className="grid gap-2">
          {laws.map(([id, L]) =>
            g.laws[id]?.active ? (
              <Row key={id} label={L.name} value={<Chip toneName="good">in Kraft</Chip>} />
            ) : (
              <ActionBtn key={id} id="mi_gesetz" arg={id} icon="gavel" desc={L.desc} />
            )
          )}
        </div>
      </Card>
      {["finanzen", "arbeit"].includes(p.ressort) && (
        <Card title="Reform vorschlagen" icon="wallet" sub="Das Parlament stimmt in 4 Tagen ab.">
          <ReformEditor mode="minister" />
        </Card>
      )}
      <Card title="Krisenstab" icon="alert">
        {g.crises.length ? (
          g.crises.map((c) => (
            <div key={c.id} className="card-flat mb-2">
              <b>{D.CRISES[c.type].name}</b>
              <p className="text-[12px] text-mute">Entscheidung durch {fullName(person(g, crisisDecider(g, c)))} am ca. {fmtDay(c.botDay)}.</p>
              <div className="grid gap-1.5 mt-2">
                {D.CRISES[c.type].options.map((o, i) => (
                  <ActionBtn key={i} id="mi_krise" arg={{ cid: c.id, idx: i }} label={`Empfehlen: ${o.label}`} desc={o.desc} compact icon="send" />
                ))}
              </div>
            </div>
          ))
        ) : (
          <Empty>Keine Krise aktiv.</Empty>
        )}
      </Card>
      <Card title="Amtsgeschäfte" icon="briefcase">
        <div className="grid gap-2">
          <ActionBtn id="mi_kabinett" icon="users" />
          <ActionBtn id="mi_talkshow" icon="star" />
          <ActionBtn id="mi_dienstreise" icon="globe" />
          <ActionBtn id="mdb_rede" icon="megaphone" />
          <ActionBtn id="pressemitteilung" icon="send" compact />
          <ActionBtn id="mi_lobby" icon="eye" />
        </div>
      </Card>
    </>
  );
}

function Kabinett() {
  const { g } = useGame();
  const [pick, setPick] = useState({});
  const cands = g.bots.filter((b) => (b.rank === 6 || b.rank === 7) && b.party && g.nation.coalition.includes(b.party));
  return (
    <Card title="Kabinett" icon="users" sub="Ernenne Abgeordnete der Koalition zu Ministerinnen und Ministern.">
      <div className="grid gap-2">
        {Object.entries(D.RESSORTS).map(([r, name]) => {
          const id = g.nation.cabinet[r];
          const m = id ? person(g, id) : null;
          const occupied = m && m.rank === 7;
          return (
            <div key={r} className="card-flat">
              <div className="flex justify-between gap-2 items-center">
                <span className="min-w-0">
                  <span className="block text-[12px] text-mute">{name}</span>
                  <b className="block truncate">{occupied ? fullName(m) : "unbesetzt"}</b>
                </span>
                {occupied && !m.isPlayer && <ActionBtn id="ka_entlassen" arg={m.id} compact icon="x" label="Entlassen" confirm />}
              </div>
              {!occupied && cands.length > 0 && (
                <div className="grid gap-2 mt-2">
                  <select className="input" id={`kab-${r}`} value={pick[r] || cands[0].id} onChange={(e) => setPick({ ...pick, [r]: e.target.value })}>
                    {cands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {fullName(b)} ({D.PARTIES[b.party].short})
                      </option>
                    ))}
                  </select>
                  <ActionBtn id="ka_minister" arg={{ botId: pick[r] || cands[0].id, ressort: r }} compact icon="check" label="Ernennen" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function Kanzleramt() {
  const { g, setTab, setSub } = useGame();
  const S = seats(g);
  const coalSeats = g.nation.coalition.reduce((s, k) => s + (S[k] || 0), 0);
  return (
    <>
      <Card title="Koalition" icon="share" accent sub={`${coalSeats} von 630 Sitzen`}>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {g.nation.coalition.map((k) => (
            <PartyChip key={k} party={k} />
          ))}
        </div>
        <Meter k="ansehen" value={g.nation.stability} label="Koalitionsstabilität" sub="Unter 12 % zerbricht die Koalition: Neuwahlen." />
        <div className="grid gap-2 mt-3">
          <ActionBtn id="ka_koalition" icon="users" />
          <ActionBtn id="ka_vertrauensfrage" icon="vote" confirm />
          <ActionBtn id="ka_erklaerung" icon="megaphone" />
          <ActionBtn id="pr_staatsbesuch" icon="globe" />
        </div>
      </Card>
      <Kabinett />
      <Card title="Regieren" icon="landmark" sub="Haushalt, Steuern, Gesetze, Polizei und Krisen steuerst du im Bereich „Staat“.">
        <div className="grid grid-cols-2 gap-2">
          {[["haushalt", "Haushalt", "wallet"], ["steuern", "Steuern", "chart"], ["gesetze", "Gesetze", "gavel"], ["sicherheit", "Sicherheit", "shield"]].map(([k, l, i]) => (
            <Btn key={k} kind="ghost" onClick={() => { setTab("staat"); setSub("staat", k); }}>
              <Icon name={i} /> {l}
            </Btn>
          ))}
        </div>
      </Card>
    </>
  );
}

function Praesidialamt() {
  const { g, setTab, setSub } = useGame();
  const [target, setTarget] = useState(g.bots[1].id);
  return (
    <>
      <Card title="Präsidialamt" icon="crown" accent sub={`Amtszeiten gewonnen: ${g.terms} · Nächste Präsidentenwahl: ${fmtDay(electionFor(g, "praesident"))}`}>
        <div className="grid gap-2">
          <ActionBtn id="pr_rede" icon="megaphone" />
          <ActionBtn id="pr_staatsbesuch" icon="globe" />
          <ActionBtn id="pr_notstand" icon="alert" confirm />
          <ActionBtn id="pr_aufloesen" icon="landmark" confirm />
        </div>
      </Card>
      <Card title="Veto gegen laufende Gesetzgebung" icon="x">
        <VoteList showVeto />
      </Card>
      <Card title="Begnadigung" icon="gavel">
        <BotSelect id="pardon" value={target} onChange={setTarget} />
        <div className="mt-2">
          <ActionBtn id="pr_begnadigung" arg={target} icon="gavel" />
        </div>
      </Card>
      <Kabinett />
      <Card title="Oberbefehl" icon="shield" sub={`Einsatzbereitschaft ${Math.round(g.nation.bereitschaft)} % · Internationale Spannung ${Math.round(g.nation.spannung)} %`}>
        <div className="grid gap-2">
          <ActionBtn id="mil_bereitschaft" icon="shield" />
          <ActionBtn id="mil_hilfe" icon="heart" />
          <ActionBtn id="mil_mission" icon="globe" />
          <ActionBtn id="mil_manoever" icon="alert" />
          <ActionBtn id="mil_abruesten" icon="check" />
        </div>
      </Card>
      <Card title="Regieren" icon="landmark">
        <div className="grid grid-cols-2 gap-2">
          {[["haushalt", "Haushalt", "wallet"], ["steuern", "Steuern", "chart"], ["gesetze", "Gesetze", "gavel"], ["sicherheit", "Polizei", "shield"]].map(([k, l, i]) => (
            <Btn key={k} kind="ghost" onClick={() => { setTab("staat"); setSub("staat", k); }}>
              <Icon name={i} /> {l}
            </Btn>
          ))}
        </div>
      </Card>
    </>
  );
}

function Wahlkampf() {
  const { g } = useGame();
  const p = g.player;
  const reg = g.election.reg;
  const tier = reg?.tier || tierForRank(p.rank);
  if (!tier) return null;
  const day = electionFor(g, tier);
  const f = diff(g).req;
  const score = Math.round(electionScore(g, p, g.election.campaign, false));
  const need = tier === "stadtrat" ? Math.round(40 * f) : tier === "bundestag" ? Math.round(46 * f) : null;
  return (
    <Card title={reg ? `Wahlkampf: ${TIER_LABEL[tier]}` : `Nächste Wahl: ${TIER_LABEL[tier]}`} icon="vote" sub={`Wahltag ${fmtDay(day)} · noch ${plural(day - g.day, "Tag", "Tage")}`} right={reg ? <Chip toneName="good">angemeldet</Chip> : null}>
      {reg ? (
        <>
          <Meter k="beliebtheit" value={g.election.campaign} label={`Wahlkampf-Punkte (${Math.round(g.election.campaign)} / 45)`} />
          <p className="text-[12.5px] text-mute mt-1">
            Erwartetes Ergebnis ohne Zufall: <b className="num text-fg">{score}</b> Punkte{need ? ` (Einzug ab ${need})` : " – du musst alle anderen schlagen."}
          </p>
          <div className="grid gap-2 mt-3">
            {["wk_haustuer", "wk_plakate", "wk_social", "wk_kundgebung", "wk_spenden", "wk_tvduell"].map((id) => (
              <ActionBtn key={id} id={id} icon="megaphone" />
            ))}
          </div>
        </>
      ) : (
        <ActionBtn id="wahl_anmelden" arg={tier} icon="vote" />
      )}
    </Card>
  );
}

function Bildung() {
  const { g } = useGame();
  const p = g.player;
  return (
    <Card title="Weiterbildung" icon="grad" sub={p.bg.gutschein ? "Du hast einen Bildungsgutschein vom Jobcenter." : "Kurse an der Volkshochschule und Akademie Kesselbach."}>
      {p.course && (
        <div className="card-flat mb-3">
          <div className="flex justify-between">
            <b>{D.COURSES[p.course.id].name}</b>
            <span className="num text-[13px]">
              {p.course.done}/{courseTermine(g, p.course.id)}
            </span>
          </div>
          <Bar value={p.course.done} max={courseTermine(g, p.course.id)} className="my-2" />
          <ActionBtn id="kurs_besuchen" icon="grad" />
        </div>
      )}
      <div className="grid gap-2">
        {Object.entries(D.COURSES)
          .filter(([id, C]) => !p.quals.includes(id) && (!C.only || p.flags[C.only]))
          .map(([id, C]) => (
            <ActionBtn key={id} id="kurs_anmelden" arg={id} icon="grad" label={C.name} desc={`${C.desc} ${plural(courseTermine(g, id), "Termin", "Termine")} · ${courseCost(g, p, id) ? fmtEUR(courseCost(g, p, id)) : "kostenlos"}.`} />
          ))}
      </div>
    </Card>
  );
}

function Partei() {
  const { g } = useGame();
  const p = g.player;
  if (p.party) {
    const P = D.PARTIES[p.party];
    return (
      <Card title={P.name} icon="vote" sub={`${P.line} · Umfrage ${fmtNum(g.nation.polls[p.party], 1)} %${g.nation.coalition.includes(p.party) ? " · in der Regierung" : " · Opposition"}`}>
        <Meter k="loyalitaet" value={p.loyalitaet} label="Parteiloyalität" />
        <div className="grid gap-2 mt-3">
          <ActionBtn id="partei_versammlung" icon="users" />
          <ActionBtn id="partei_flyer" icon="megaphone" />
          <ActionBtn id="partei_austritt" icon="x" compact confirm />
        </div>
      </Card>
    );
  }
  return (
    <Card title="Parteien" icon="vote" sub="Ohne Partei keine Kandidatur für den Stadtrat. Mitgliedsbeitrag 8 € im Monat.">
      <div className="grid gap-2">
        {Object.entries(D.PARTIES).map(([id, P]) => (
          <ActionBtn key={id} id="partei_eintritt" arg={id} icon="vote" desc={`${P.line} · Umfrage ${fmtNum(g.nation.polls[id], 1)} %${g.nation.coalition.includes(id) ? " · Regierung" : ""}`} />
        ))}
      </div>
    </Card>
  );
}
