// =====================================================================
//  Beruf & Bildung (Leben-App)
//  Aktueller Job mit Stufe, Gehalt, Leistung, Team (Kollegen, Chef/in),
//  Jobbörse mit 50 Berufen – oder frei: Bürgergeld beim Jobcenter.
//  Bildungsweg: Schule, Ausbildung, Studium.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useState } from "react";
import { fmtEUR, plural} from "../util.js";
import { useGame, Card, Icon, ActionBtn, Chip, Bar, Avatar, Btn, Seg } from "../ui.jsx";
import { JOBS, JOB, JOB_CATS, jobTitle, jobBrutto, jobSalary, jobLabel, currentJob, promoStatus, LEVEL_DAYS, zeitText } from "../jobs.js";
import { TALK_KINDS, canDo } from "../actions.js";
import { EDU, FAECHER, eduN, stageOf } from "../life.js";
import { inSchool, inOberstufe, klasseOf, klassenName, schuleVon, formOf, faecherFor, stundenplan, fachSchnitt, versetzungGefaehrdet, FACH, NOTE_WORT } from "../school.js";
import * as L from "../world/layout.js";

const relWord = (r) => (r >= 60 ? "Freund/in" : r >= 25 ? "gutes Verhältnis" : r <= -40 ? "Rivale/Rivalin" : r <= -10 ? "angespannt" : "neutral");

export function JobsPanel() {
  const { g, sub, setSub } = useGame();
  const p = g.player;
  const place = sub.jobsPlace || "";
  const [cat, setCat] = useState("alle");
  const j = currentJob(p);
  // Bewerbbare Berufe zuerst (vorher standen alle 50 gleichrangig da, Bericht V-06)
  const okOf = (x) => canDo(g, "job_bewerben", x.id) === true;
  const list = JOBS.filter((x) => (place ? x.place === place : true) && (cat === "alle" || x.cat === cat)).sort((a, b) => okOf(b) - okOf(a));
  const passend = JOBS.filter((x) => !x.politik && okOf(x)).length;
  const child = (p.alter ?? 30) < 16;
  return (
    <>
      {j ? (
        <Card title={jobLabel(p)} icon="briefcase" sub={`${j.cat} · Arbeitsort: ${L.byId[j.place]?.name || j.place}`} accent>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-mute text-[13px]">Gehalt (brutto)</span>
            <b className="num text-[18px]" id="job-salary">{fmtEUR(jobSalary(p))}</b>
          </div>
          <div className="grid gap-1.5 mb-2">
            <div className="flex items-baseline gap-2 text-[12.5px]" id="job-zeit">
              <span className="w-24 text-mute shrink-0">Arbeitszeit</span>
              <span className="flex-1">{zeitText(j)}</span>
            </div>
            <div className="flex items-center gap-2 text-[12.5px]">
              <span className="w-24 text-mute">Leistung</span>
              <Bar value={p.job.perf} toneName={p.job.perf >= 62 ? "good" : p.job.perf >= 40 ? "warn" : "bad"} h={6} className="flex-1" />
              <span className="num w-10 text-right">{Math.round(p.job.perf)} %</span>
            </div>
            <div className="flex items-center gap-2 text-[12.5px]">
              <span className="w-24 text-mute">Stufe</span>
              <span className="flex gap-1 flex-1">
                {j.lv.map((n, i) => (
                  <span key={i} title={n} className="job-lvl" style={{ background: i <= p.job.level ? "var(--c-acc)" : "rgba(255,255,255,0.14)" }} />
                ))}
              </span>
              <span className="num w-10 text-right">{p.job.level + 1}/5</span>
            </div>
            <p className="text-[12px] text-mute">{promoStatus(p).ok ? `Beförderung möglich: ${j.lv[p.job.level + 1]}` : p.job.level < 4 ? `Bis zur Beförderung: ${promoStatus(p).why}` : "Höchste Stufe erreicht."}</p>
          </div>
          <div className="grid gap-2">
            <ActionBtn id="job_arbeiten" icon="briefcase" />
            <ActionBtn id="job_befoerderung" icon="trending" compact />
            <ActionBtn id="job_gehalt" icon="wallet" compact />
            <ActionBtn id="job_kuendigen" icon="x" compact confirm />
          </div>
        </Card>
      ) : (
        <Card title={child ? "Noch zu jung für einen Beruf" : "Arbeit oder Bürgergeld?"} icon="briefcase">
          <p className="text-[13px] text-mute">
            {child ? "Bis 16 heißt es: Kita, Schule, Abschluss. Schülerjobs gibt es ab 13 im Getränkemarkt." : "Du entscheidest frei: Bewirb dich auf einen der 50 Berufe unten – oder stelle beim Jobcenter einen Bürgergeld-Antrag (Formular, Anlagen, Nachweise, Termine)."}
          </p>
        </Card>
      )}
      {j && (
        <Card title="Team & Vorgesetzte" icon="users" sub="Freunde finden oder Rivalen machen – das Klima beeinflusst Leistung und Beförderung.">
          <div className="grid gap-2" id="job-team">
            {p.job.team.map((k) => (
              <TeamMember key={k.id} k={k} />
            ))}
          </div>
        </Card>
      )}
      <Card title={place ? `Stellen bei ${L.byId[place]?.name || place}` : "Jobbörse · 50 Berufe"} icon="briefcase" sub={`${passend ? `${plural(passend, "Beruf passt", "Berufe passen")} gerade zu dir (oben). ` : "Gerade passt kein Beruf – die Gründe stehen bei jedem Beruf. "}Auch am Laptop zu Hause und im Jobcenter erreichbar.`} right={place ? <button className="text-acc text-[12.5px]" onClick={() => setSub("jobsPlace", "")} id="jobs-all">Alle zeigen</button> : null}>
        <div className="flex gap-1.5 flex-wrap mb-3" role="tablist">
          {["alle", ...JOB_CATS].map((c) => (
            <button key={c} className={`chip-btn ${cat === c ? "on" : ""}`} onClick={() => setCat(c)} id={"jobcat-" + c.split(" ")[0].toLowerCase()}>
              {c === "alle" ? `Alle (${JOBS.length})` : c}
            </button>
          ))}
        </div>
        <div className="grid gap-2" id="job-list">
          {list.map((x) => (
            <JobRow key={x.id} j={x} />
          ))}
        </div>
      </Card>
    </>
  );
}

function TeamMember({ k }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="job-team-row">
      <button className="flex items-center gap-3 w-full text-left" onClick={() => setOpen((o) => !o)} id={"team-" + k.id}>
        <Avatar p={{ vorname: k.vorname, nachname: k.nachname, color: k.boss ? "#e7c463" : "#79a3f3" }} size={36} />
        <span className="min-w-0 flex-1">
          <b className="block text-[13.5px]">
            {k.vorname} {k.nachname} {k.boss && <Chip toneName="warn">Chef/in</Chip>}
          </b>
          <span className="block text-[12px] text-mute">
            {k.alter} · {k.mood} · {relWord(k.rel)}
          </span>
        </span>
        <span className="w-16">
          <Bar value={(k.rel + 100) / 2} toneName={k.rel >= 25 ? "good" : k.rel <= -10 ? "bad" : "warn"} h={5} />
        </span>
      </button>
      {open && (
        <div className="grid gap-1.5 mt-2">
          {Object.keys(TALK_KINDS).map((art) => (
            <ActionBtn key={art} id="kollege_reden" arg={[k.id, art]} compact icon={art === "laestern" ? "alert" : "chat"} />
          ))}
        </div>
      )}
    </div>
  );
}

function JobRow({ j }) {
  const { g, act, toast, sfx } = useGame();
  const p = g.player;
  // dieselbe Prüfung wie die echte Bewerbung (Abschluss, Alter, Wartezeit nach Absage, Vollzeitstelle …)
  const ok = canDo(g, "job_bewerben", j.id);
  const mine = p.job?.id === j.id;
  return (
    <div className={`job-row ${ok === true ? "" : "locked"} ${mine ? "mine" : ""}`} id={"job-" + j.id}>
      <div className="min-w-0 flex-1">
        <b className="block text-[13.5px]">{jobTitle(j, p.gender)}</b>
        <span className="block text-[11.5px] text-mute">
          {j.cat} · {fmtEUR(jobBrutto(j, 0))}–{fmtEUR(jobBrutto(j, 4))} brutto/Monat · {j.lv[0]} → {j.lv[4]}
        </span>
        {!j.politik && <span className="block text-[11.5px] text-mute job-zeit">{zeitText(j)}</span>}
        {ok !== true && <span className="block text-[11.5px] text-warn">{ok}</span>}
      </div>
      {mine ? (
        <Chip toneName="good">Dein Job</Chip>
      ) : j.politik ? (
        <Chip toneName="mute">Wahl</Chip>
      ) : (
        <Btn small kind={ok === true ? "primary" : "ghost"} onClick={() => (ok === true ? act("job_bewerben", j.id) : (sfx?.("fail"), toast({ title: `Bewerbung als ${jobTitle(j, p.gender)} nicht möglich`, msg: ok, tone: "neutral", ms: 4200 })))} id={"apply-" + j.id}>
          {ok === true ? "Bewerben" : "Warum nicht?"}
        </Btn>
      )}
    </div>
  );
}

// Bildungsweg: Schule → Ausbildung oder Studium (Bachelor, Master, Promotion)
// Zeugnisheft: Stundenplan, Noten je Fach, Fehltage, frühere Zeugnisse
function SchoolBook() {
  const { g, openZeugnis } = useGame();
  const p = g.player;
  const aktiv = inSchool(p) || inOberstufe(p);
  const k = klasseOf(p);
  const S = p.schule || { noten: {}, zeugnisse: [] };
  const form = formOf(p);
  const plan = aktiv ? stundenplan(g.day, k, form) : [];
  const fmt = (x) => (Math.round(x * 10) / 10).toFixed(1).replace(".", ",");
  return (
    <div id="schul-heft">
    <Card title="Zeugnisheft" icon="book" sub={aktiv ? `${schuleVon(p)} · ${klassenName(k)}` : "Schulzeit beendet"}>
      {aktiv && (
        <>
          <div className="schul-plan" id="schul-plan">
            {plan.map((x) => (
              <div key={x.tag} className={`schul-tag ${x.day === g.day ? "on" : ""}`}>
                <span>{x.tag}</span>
                <b className="truncate">{FACH[x.fach].short}</b>
              </div>
            ))}
          </div>
          <div className="schul-noten" id="schul-noten">
            {faecherFor(k, form).map((f) => {
              const list = S.noten?.[f] || [];
              const sch = fachSchnitt(list);
              return (
                <div key={f} className="schul-fach">
                  <span className="truncate">{FACH[f].name}</span>
                  <span className="schul-marks">
                    {list.slice(-6).map((x, i) => (
                      <i key={i} className={`n${x.n} ${x.art}`} title={x.art === "arbeit" ? "Klassenarbeit" : x.art === "haus" ? "Hausaufgabe" : "mündlich"}>
                        {x.n}
                      </i>
                    ))}
                  </span>
                  <b className="num">{sch == null ? "–" : `Ø ${fmt(sch)}`}</b>
                </div>
              );
            })}
          </div>
          {versetzungGefaehrdet(p) && (
            <p className="schul-warn" id="schul-warn">
              Versetzung gefährdet: Verbessere die Noten mit Unterricht, Hausaufgaben und Lernen vor der nächsten Arbeit.
            </p>
          )}
          <p className="text-[11.5px] text-mute mt-2">
            Fehltage: <b>{S.fehltage || 0}</b> unentschuldigt · {S.entschuldigt || 0} entschuldigt. Gewichtung: Klassenarbeit doppelt, Unterricht einfach, Hausaufgaben halb. Versetzt wird, wer keine 6 und höchstens eine 5 hat.
          </p>
        </>
      )}
      {S.zeugnisse?.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2" id="schul-zeugnisse">
          {S.zeugnisse.map((z, i) => (
            <button key={i} className="chip schul-zchip" onClick={() => openZeugnis?.(z)}>
              Zeugnis {z.klassenName} · Ø {fmt(z.schnitt)}
            </button>
          ))}
        </div>
      )}
    </Card>
    </div>
  );
}

export function EduPanel() {
  const { g } = useGame();
  const p = g.player;
  const [fach, setFach] = useState(p.edu?.fach || "bwl");
  const lvl = p.edu?.level || "keine";
  const L2 = p.edu?.lernt;
  const st = stageOf(p.alter ?? 30);
  return (
    <>
      {(inSchool(p) || inOberstufe(p) || p.schule?.zeugnisse?.length > 0) && <SchoolBook />}
      <Card title="Bildungsweg" icon="grad" sub={`${st.name} · ${plural(p.alter, "Jahr", "Jahre")}`}>
        <div className="flex flex-wrap gap-1 mb-2" id="edu-level">
          <Chip toneName="good">{EDU[lvl].name}</Chip>
          {p.edu?.fach && <Chip toneName="mute">{FAECHER[p.edu.fach]}</Chip>}
          {L2 && (
            <Chip toneName="warn">
              {L2.art === "ausbildung" ? "Ausbildung" : "Studium"} {FAECHER[L2.fach]}: {L2.tage}/{L2.ziel}
            </Chip>
          )}
        </div>
        {(p.alter ?? 30) < 6 && <p className="text-[13px] text-mute">Kita und Spielen stehen im Mittelpunkt. Die Schule beginnt mit 6.</p>}
        {(p.alter ?? 30) >= 6 && (p.alter ?? 30) < 20 && (
          <div className="grid gap-2">
            <ActionBtn id="schultag" icon="grad" />
            <ActionBtn id="hausaufgaben" icon="book" compact />
            <ActionBtn id="schul_lernen" icon="book" compact />
            <ActionBtn id="klassenarbeit" icon="file" compact />
            <ActionBtn id="abschlusspruefung" icon="award" compact />
          </div>
        )}
        {(p.alter ?? 30) >= 16 && (
          <>
            <label className="field mt-3" htmlFor="edu-fach">
              <span className="field-label">Fach für Ausbildung oder Studium</span>
              <select id="edu-fach" className="input" value={L2?.fach || fach} disabled={!!L2} onChange={(e) => setFach(e.target.value)}>
                {Object.entries(FAECHER).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
            <div className="grid gap-2 mt-2">
              <ActionBtn id="ausbildung_tag" arg={fach} icon="hammer" />
              <ActionBtn id="studium_tag" arg={fach} icon="grad" />
            </div>
            <p className="text-[11.5px] text-mute mt-2">Ausbildung: 24 Tage · Bachelor: 30 · Master: 20 · Promotion: 24 (werktags in der Schule & VHS). Höhere Abschlüsse schalten besser bezahlte Berufe frei.</p>
          </>
        )}
      </Card>
    </>
  );
}
