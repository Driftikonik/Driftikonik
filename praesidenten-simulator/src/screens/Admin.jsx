import React, { useEffect, useRef, useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay, fmtDate } from "../util.js";
import { useGame, Icon, Modal, Avatar } from "../ui.jsx";
import { fullName, rankTitle, person, everyone, ADMIN_FIELDS, adminSet, adminMoney, adminRank, adminBG, adminWarn, adminCrisis, adminEvent, adminNation, adminProbabilities, EVENT_IDS, bgDuration, wealth } from "../engine.js";

const KEY = ["nid", "irab", "23"].join("");

export function AdminLogin({ open, onClose, onOk }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [fails, setFails] = useState(0);
  const [lock, setLock] = useState(0);
  const [now, setNow] = useState(Date.now());
  const ref = useRef(null);
  useEffect(() => {
    if (open) setTimeout(() => ref.current?.focus(), 50);
    else {
      setPw("");
      setErr("");
    }
  }, [open]);
  useEffect(() => {
    if (!lock) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [lock]);
  if (!open) return null;
  const locked = lock > now;
  const submit = (e) => {
    e.preventDefault();
    if (locked) return;
    if (pw === KEY) {
      setFails(0);
      onOk();
    } else {
      const f = fails + 1;
      setFails(f);
      setErr(f >= 3 ? "Zugriff verweigert. Konsole für 30 Sekunden gesperrt." : `Zugriff verweigert (${f}/3).`);
      if (f >= 3) {
        setLock(Date.now() + 30000);
        setFails(0);
      }
      setPw("");
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="System-Login">
      <form onSubmit={submit} className="grid gap-3">
        <div className="sys-login">
          <Icon name="terminal" size={18} />
          <span className="num text-[12.5px]">root@kesselbach-gov:~$ authenticate</span>
        </div>
        <label className="field" htmlFor="admin-pw">
          <span className="field-label">Passwort</span>
          <input id="admin-pw" ref={ref} className="input num" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" disabled={locked} />
        </label>
        {err && <p className="text-[13px] text-bad">{locked ? `Gesperrt: noch ${Math.ceil((lock - now) / 1000)} s` : err}</p>}
        <button type="submit" className="btn btn-primary" disabled={locked} id="admin-submit">
          <Icon name="key" /> Anmelden
        </button>
      </form>
    </Modal>
  );
}

const TABS = [
  ["inspektor", "Inspektor", "eye"],
  ["warnung", "Rotes Warnsystem", "alert"],
  ["welt", "Weltsteuerung", "globe"],
  ["log", "Protokoll", "file"],
];

export function AdminPanel({ onClose, nextDay }) {
  const { g } = useGame();
  const [tab, setTab] = useState("inspektor");
  const [sel, setSel] = useState("p");
  return (
    <div className="admin" role="dialog" aria-modal="true" aria-label="Admin-Control-Center">
      <div className="admin-top">
        <span className="admin-logo">
          <Icon name="terminal" size={16} /> ROOT · CONTROL-CENTER
        </span>
        <span className="admin-live">
          <span className="live-dot red" /> LIVE · Tag {g.day} · {fmtDay(g.day)}
        </span>
        <span className="flex-1" />
        <button className="icon-btn" onClick={onClose} aria-label="Konsole schließen" id="admin-close">
          <Icon name="x" />
        </button>
      </div>
      <div className="admin-tabs">
        {TABS.map(([id, l, i]) => (
          <button key={id} className={`admin-tab ${tab === id ? "on" : ""}`} onClick={() => setTab(id)} id={`admin-tab-${id}`}>
            <Icon name={i} size={14} /> {l}
          </button>
        ))}
      </div>
      <div className="admin-body">
        {tab === "inspektor" && <Inspector sel={sel} setSel={setSel} />}
        {tab === "warnung" && <Warnsystem />}
        {tab === "welt" && <Welt nextDay={nextDay} />}
        {tab === "log" && <AdminLogView />}
      </div>
    </div>
  );
}

const BGS = { none: "—", eingereicht: "EINGEREICHT", pruefung: "PRÜFUNG", nachforderung: "NACHFORDERUNG", bewilligt: "BEWILLIGT", abgelehnt: "ABGELEHNT", beendet: "BEENDET", aufgehoben: "AUFGEHOBEN" };

function Inspector({ sel, setSel }) {
  const { g, run } = useGame();
  const all = everyone(g);
  const x = person(g, sel) || g.player;
  const [moneyIn, setMoneyIn] = useState("");
  const probs = x.isPlayer ? adminProbabilities(g) : null;
  const b = x.bg;
  const days = (d) => (d == null ? "—" : d - g.day >= 0 ? `in ${d - g.day} T. (${fmtDate(Math.max(1, d))})` : `vor ${g.day - d} T.`);
  return (
    <div className="admin-grid">
      <div className="admin-list">
        <div className="admin-h">SPIELER ({all.length})</div>
        {all.map((y) => (
          <button key={y.id} className={`admin-row ${y.id === sel ? "on" : ""}`} onClick={() => setSel(y.id)} id={`admin-p-${y.id}`}>
            <Avatar p={y} size={28} />
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate font-semibold text-[12.5px]">
                {fullName(y)}
                {y.isPlayer ? " [DU]" : ""}
              </span>
              <span className="block truncate text-[11px] opacity-70">
                R{y.rank} {D.RANKS[y.rank].short} · {fmtEUR(y.money)} · S{Math.round(y.stress)} · {BGS[y.bg.status]}
              </span>
              <span className="block truncate text-[11px] opacity-60">▸ {y.isPlayer ? "Spieler" : y.current}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="admin-detail">
        <div className="admin-card">
          <div className="flex items-center gap-3">
            <Avatar p={x} size={44} />
            <div className="min-w-0">
              <div className="font-bold">{fullName(x)}</div>
              <div className="text-[12px] opacity-75">
                {rankTitle(g, x)} · ID {x.id} · {x.party ? D.PARTIES[x.party].short : "parteilos"} · Vermögen {fmtEUR(wealth(g, x))}
              </div>
            </div>
          </div>
          {!x.isPlayer && <div className="text-[12px] mt-2 opacity-85">▸ Aktuelle Aktion: {x.current}</div>}
        </div>

        <div className="admin-card">
          <div className="admin-h">KONTOSTAND</div>
          <div className="num text-[22px] font-bold">{fmtEUR(x.money, true)}</div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[100, 1000, 10000, 100000, -1000, -10000].map((v) => (
              <button key={v} className="admin-btn" onClick={() => run((d) => adminMoney(d, x.id, v))}>
                {v > 0 ? "+" : "−"}
                {fmtEUR(Math.abs(v))}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 mt-2">
            <input className="admin-input flex-1" id="admin-money" placeholder="Betrag setzen" value={moneyIn} onChange={(e) => setMoneyIn(e.target.value)} inputMode="decimal" />
            <button className="admin-btn" onClick={() => { const v = Number(String(moneyIn).replace(",", ".")); if (!isNaN(v)) run((d) => adminSet(d, x.id, "money", v)); setMoneyIn(""); }}>
              Setzen
            </button>
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-h">RANG</div>
          <select className="admin-input w-full" id="admin-rank" value={x.rank} onChange={(e) => run((d) => adminRank(d, x.id, Number(e.target.value)))}>
            {D.RANKS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} · {r.name}
              </option>
            ))}
          </select>
          <div className="text-[11.5px] opacity-70 mt-1">
            Tage im Rang {x.daysInRank} · Erfahrung {fmtNum(x.erfahrung, 1)} · Blockiert bis {x.blockedUntil > g.day ? fmtDay(x.blockedUntil) : "—"}
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-h">WERTE (live)</div>
          <div className="grid gap-2">
            {ADMIN_FIELDS.filter(([k]) => k !== "money" && !(x.isPlayer && k === "relation")).map(([k, l, min, max]) => {
              const v = k.startsWith("h:") ? x.hidden[k.slice(2)] || 0 : x[k] ?? 0;
              return (
                <label key={k} className="admin-stat" htmlFor={`adm-${k}`}>
                  <span className={`text-[12px] ${k.startsWith("h:") ? "text-[#ff8a8a]" : ""}`}>{l}</span>
                  <input id={`adm-${k}`} type="range" min={min} max={max} step={max > 1000 ? 100 : 1} value={v} onChange={(e) => run((d) => adminSet(d, x.id, k, Number(e.target.value)))} className="admin-range" />
                  <span className="num text-[12px] w-16 text-right">{fmtNum(v, max > 1000 ? 0 : 1)}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-h">BÜRGERGELD-ANTRAG</div>
          <div className="admin-kv">
            <span>Status</span>
            <b>{BGS[b.status]}</b>
            <span>Aktenzeichen</span>
            <span className="num">{b.az || "—"}</span>
            <span>Eingereicht</span>
            <span>{b.filedDay != null ? fmtDate(Math.max(1, b.filedDay)) : "—"}</span>
            <span>Vollständigkeitsprüfung</span>
            <span>{days(b.checkDay)}</span>
            <span>Bescheid</span>
            <span>{days(b.decisionDay)}</span>
            <span>Mitwirkungsfrist</span>
            <span>{days(b.deadline)}</span>
            <span>Betrag / Monat</span>
            <span className="num">{fmtEUR(b.amount, true)}</span>
            <span>Bewilligt bis</span>
            <span>{days(b.bis)}</span>
            <span>Sanktion</span>
            <span>{b.sanktion ? `${b.sanktion} % bis ${fmtDate(b.sanktionUntil)}` : "—"}</span>
            <span>Nächster Termin</span>
            <span>{b.termin ? days(b.termin.day) : "—"}</span>
            {x.isPlayer && (
              <>
                <span>Überzahlung (verdeckt)</span>
                <span className="num">{fmtEUR(b.ueberzahlung, true)}</span>
                <span>Verschwiegen (Lüge)</span>
                <span className="num">{fmtEUR(b.lie)}</span>
                <span>VM ausstehend</span>
                <span>{b.needsVM ? `ja, seit ${fmtDate(b.vmSince)}` : "nein"}</span>
                <span>Bewerbungen Monat</span>
                <span>{b.bewerbungenMonat}</span>
                <span>Erhalten gesamt</span>
                <span className="num">{fmtEUR(b.received, true)}</span>
              </>
            )}
            {x.hiddenSavings > 0 && (
              <>
                <span>Verstecktes Konto</span>
                <span className="num">{fmtEUR(x.hiddenSavings)}</span>
              </>
            )}
          </div>
          {b.errors?.length > 0 && (
            <div className="mt-2 text-[12px]">
              <div className="opacity-70">Fehler im Antrag:</div>
              {b.errors.map((e, i) => (
                <div key={i}>• {typeof e === "string" ? e : `Ziffer ${e.ziffer}: ${e.msg}`}</div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[["bewilligen", "Sofort bewilligen"], ["ablehnen", "Ablehnen"], ["nachforderung", "Nachforderung"], ["beschleunigen", "Beschleunigen"], ["sanktion", "Sanktion 30 %"], ["sanktion_weg", "Sanktion weg"], ["reset", "Akte löschen"]].map(([op, l]) => (
              <button key={op} className="admin-btn" onClick={() => run((d) => adminBG(d, x.id, op))} id={`admin-bg-${op}`}>
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="admin-card">
          <div className="admin-h">GEHEIME STATUSWERTE</div>
          <label className="field" htmlFor="adm-secret">
            <span className="text-[12px] opacity-75">Geheimnis</span>
            <textarea id="adm-secret" className="admin-input" rows={2} value={x.hidden.geheimnis || ""} onChange={(e) => run((d) => (person(d, x.id).hidden.geheimnis = e.target.value))} />
          </label>
          <div className="admin-kv mt-2">
            <span>Korruption</span>
            <b>{fmtNum(x.hidden.korruption, 1)}</b>
            <span>Verdacht</span>
            <b>{fmtNum(x.hidden.verdacht, 1)}</b>
            <span>Karma</span>
            <b>{fmtNum(x.hidden.karma, 1)}</b>
            <span>Schwarzgeld</span>
            <b className="num">{fmtEUR(x.hidden.schwarzgeld)}</b>
            <span>Abhängigkeit</span>
            <b>{fmtNum(x.hidden.sucht || 0, 1)}</b>
            <span>Gefälschtes Diplom</span>
            <b>{x.hidden.fakeDiplom ? "ja" : "nein"}</b>
            <span>Kompromat über</span>
            <b>{(x.hidden.kompromat || []).map((id) => fullName(person(g, id))).join(", ") || "—"}</b>
            {x.isPlayer && (
              <>
                <span>Schwarzmarkt</span>
                <b>{x.flags.schwarzmarkt ? "Kontakt" : "kein Kontakt"}</b>
                <span>Auslandskonto</span>
                <b>{x.flags.auslandskonto ? "ja" : "nein"}</b>
                <span>Nebeneinkunft</span>
                <b>{x.flags.nebenjob ? `${x.flags.nebenjob.name} (${fmtEUR(x.flags.nebenjob.amount)})` : "—"}</b>
              </>
            )}
            {!x.isPlayer && (
              <>
                <span>Strategie</span>
                <b>{x.strategy}</b>
                <span>Ehrgeiz / Ehrlichkeit</span>
                <b>
                  {x.traits.ehrgeiz} / {x.traits.ehrlichkeit}
                </b>
                <span>Beziehung zum Spieler</span>
                <b>{fmtNum(x.relation, 1)}</b>
                <span>Systemwarnungen</span>
                <b>{x.warnings}</b>
              </>
            )}
          </div>
          {!x.isPlayer && x.history.length > 0 && (
            <div className="mt-2 text-[11.5px] opacity-80">
              {x.history.slice(0, 6).map((h, i) => (
                <div key={i}>
                  T{h.day}: {h.t}
                </div>
              ))}
            </div>
          )}
        </div>

        {probs && (
          <div className="admin-card">
            <div className="admin-h">WAHRSCHEINLICHKEITEN UND WARTEZEITEN</div>
            <div className="admin-kv">
              <span>Zufallsereignis pro Tag</span>
              <b>{probs.eventChance} %</b>
              <span>Zusage Praktikum</span>
              <b>{Math.round(probs.bewerbung)} %</b>
              <span>Razzia-Risiko pro Tag</span>
              <b>{probs.raid} %</b>
              <span>Neue Krise pro Tag</span>
              <b>{probs.crisis} %</b>
              <span>Wahlwert ({probs.tier || "—"})</span>
              <b>
                {probs.myScore} (Schwelle {probs.winThreshold})
              </b>
              <span>Bürgergeld-Bearbeitung</span>
              <b>ca. {probs.bgDays.days} Tage</b>
            </div>
            <div className="mt-2 text-[12px]">
              {probs.bgDays.parts.map((p2, i) => (
                <div key={i} className="flex justify-between gap-2">
                  <span className="opacity-75">{p2.label}</span>
                  <span className="num">{p2.v}</span>
                </div>
              ))}
            </div>
            <div className="admin-h mt-3">NÄCHSTE ZUFALLSEREIGNISSE (Chance pro Tag)</div>
            <div className="text-[12px]">
              {probs.events.map((e) => (
                <div key={e.id} className="flex justify-between">
                  <span>{e.id}</span>
                  <span className="num">{e.pct} %</span>
                </div>
              ))}
            </div>
            {probs.votes.length > 0 && (
              <>
                <div className="admin-h mt-3">ABSTIMMUNGEN</div>
                {probs.votes.map((v, i) => (
                  <div key={i} className="flex justify-between text-[12px]">
                    <span className="truncate">{v.title}</span>
                    <span className="num">
                      {v.chance} % · T{v.day}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Warnsystem() {
  const { g, run, toast, sfx } = useGame();
  const [target, setTarget] = useState("all");
  const [text, setText] = useState(D.ADMIN_PRESETS[0]);
  const [stress, setStress] = useState(15);
  const [ans, setAns] = useState(5);
  const sent = g.adminLog.filter((l) => l.text.startsWith("Warnung"));
  const send = () => {
    if (!text.trim()) return;
    run((d) => adminWarn(d, target, text.trim(), stress, ans));
    sfx("alarm");
    toast({ title: "Warnung gesendet", msg: `An ${target === "all" ? "alle 11 Spieler" : fullName(person(g, target))}.`, tone: "bad" });
  };
  return (
    <div className="admin-detail max-w-[720px]">
      <div className="admin-card">
        <div className="admin-h">ROTE SYSTEM-WARNUNG SENDEN</div>
        <label className="field" htmlFor="warn-target">
          <span className="text-[12px] opacity-75">Empfänger</span>
          <select id="warn-target" className="admin-input" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="all">ALLE SPIELER GLEICHZEITIG</option>
            {everyone(g).map((x) => (
              <option key={x.id} value={x.id}>
                {fullName(x)}
                {x.isPlayer ? " (du)" : ""} · {D.RANKS[x.rank].short}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {D.ADMIN_PRESETS.map((t) => (
            <button key={t} className="admin-btn text-left" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
        <label className="field mt-2" htmlFor="admin-msg">
          <span className="text-[12px] opacity-75">Nachricht</span>
          <textarea id="admin-msg" className="admin-input" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={240} />
        </label>
        <label className="admin-stat mt-2" htmlFor="warn-stress">
          <span className="text-[12px]">Stress +</span>
          <input id="warn-stress" type="range" min="0" max="50" value={stress} onChange={(e) => setStress(Number(e.target.value))} className="admin-range" />
          <span className="num w-10 text-right">{stress}</span>
        </label>
        <label className="admin-stat" htmlFor="warn-ans">
          <span className="text-[12px]">Ansehen −</span>
          <input id="warn-ans" type="range" min="0" max="30" value={ans} onChange={(e) => setAns(Number(e.target.value))} className="admin-range" />
          <span className="num w-10 text-right">{ans}</span>
        </label>
        <p className="text-[11.5px] opacity-70 mt-1">Zusätzlich sinkt die Psyche um ein Viertel des Stresswerts. Mitspieler reagieren panisch: Sie löschen Beweise, rufen die Hotline an oder bekommen eine Panikattacke.</p>
        <button className="admin-send" onClick={send} id="admin-send">
          <Icon name="send" size={16} /> WARNUNG SENDEN
        </button>
      </div>
      <div className="admin-card">
        <div className="admin-h">GESENDET ({sent.length})</div>
        {sent.length ? (
          sent.map((l) => (
            <div key={l.id} className="text-[12px] py-1 border-b border-[#3a1414]">
              T{l.day} · {l.text}
            </div>
          ))
        ) : (
          <div className="text-[12px] opacity-60">Noch keine Warnungen gesendet.</div>
        )}
      </div>
    </div>
  );
}

function Welt({ nextDay }) {
  const { g, run, settings, setSettings } = useGame();
  const [crisis, setCrisis] = useState("energie");
  const [ev, setEv] = useState("random");
  const n = g.nation;
  const NF = [
    ["zufriedenheit", "Zufriedenheit", 0, 100, 1],
    ["arbeitslosigkeit", "Arbeitslosigkeit %", 1, 25, 0.1],
    ["staatskasse", "Staatskasse Mrd.", -100, 200, 1],
    ["spannung", "Int. Spannung", 0, 100, 1],
    ["stability", "Koalitionsstabilität", 0, 100, 1],
    ["bgSatz", "Bürgergeld-Satz €", 350, 1000, 5],
  ];
  return (
    <div className="admin-detail max-w-[720px]">
      <div className="admin-card">
        <div className="admin-h">ZEIT</div>
        <div className="flex flex-wrap gap-1.5">
          {[1, 7, 30].map((d) => (
            <button key={d} className="admin-btn" onClick={() => nextDay(d)}>
              +{d} {d === 1 ? "Tag" : "Tage"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {D.TIMEFLOW.map((t) => (
            <button key={t.id} className={`admin-btn ${settings.timeflow === t.id ? "on" : ""}`} onClick={() => setSettings((s) => ({ ...s, timeflow: t.id }))}>
              {t.name}
            </button>
          ))}
        </div>
      </div>
      <div className="admin-card">
        <div className="admin-h">KRISE AUSLÖSEN</div>
        <div className="flex gap-1.5">
          <select className="admin-input flex-1" value={crisis} onChange={(e) => setCrisis(e.target.value)} id="admin-crisis">
            {Object.entries(D.CRISES).map(([k, c]) => (
              <option key={k} value={k}>
                {c.name}
              </option>
            ))}
          </select>
          <button className="admin-btn" onClick={() => run((d) => adminCrisis(d, crisis))}>
            Auslösen
          </button>
        </div>
      </div>
      <div className="admin-card">
        <div className="admin-h">EREIGNIS FÜR DICH AUSLÖSEN</div>
        <div className="flex gap-1.5">
          <select className="admin-input flex-1" value={ev} onChange={(e) => setEv(e.target.value)} id="admin-event">
            <option value="random">Zufällig (passend)</option>
            {EVENT_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
          <button className="admin-btn" onClick={() => run((d) => adminEvent(d, ev))}>
            Auslösen
          </button>
        </div>
      </div>
      <div className="admin-card">
        <div className="admin-h">STAATSWERTE</div>
        {NF.map(([k, l, min, max, step]) => (
          <label key={k} className="admin-stat" htmlFor={`an-${k}`}>
            <span className="text-[12px]">{l}</span>
            <input id={`an-${k}`} type="range" min={min} max={max} step={step} value={n[k]} onChange={(e) => run((d) => adminNation(d, k, Number(e.target.value)))} className="admin-range" />
            <span className="num w-14 text-right">{fmtNum(n[k], step < 1 ? 1 : 0)}</span>
          </label>
        ))}
        <label className="admin-stat" htmlFor="an-kasse">
          <span className="text-[12px]">Stadtkasse Mio.</span>
          <input id="an-kasse" type="range" min="0" max="50" step="0.5" value={g.city.kasse} onChange={(e) => run((d) => (d.city.kasse = Number(e.target.value)))} className="admin-range" />
          <span className="num w-14 text-right">{fmtNum(g.city.kasse, 1)}</span>
        </label>
      </div>
    </div>
  );
}

function AdminLogView() {
  const { g } = useGame();
  return (
    <div className="admin-detail max-w-[720px]">
      <div className="admin-card">
        <div className="admin-h">EINGRIFFE ({g.adminLog.length})</div>
        {g.adminLog.length ? (
          g.adminLog.map((l) => (
            <div key={l.id} className="text-[12px] py-1 border-b border-[#3a1414] num">
              [{new Date(l.t).toLocaleTimeString("de-DE")}] T{l.day} · {l.text}
            </div>
          ))
        ) : (
          <div className="text-[12px] opacity-60">Keine Eingriffe.</div>
        )}
      </div>
    </div>
  );
}
