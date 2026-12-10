import React, { useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay, fmtDate } from "../util.js";
import { useGame, Card, Meter, Icon, ActionBtn, Seg, Chip, Row, Bar, Spark, Btn, Empty, Lock, PartyChip, StatTile } from "../ui.jsx";
import { person, fullName, rankTitle, genderOfP, budgetCalc, seats, nextKommunal, nextBundestag, nextPraesident, crisisDecider, REFORM_FIELDS, reformPop, bgCalc, lawActive } from "../engine.js";
import { VoteList } from "./Amt.jsx";

export function StaatTab() {
  const { g, sub, setSub } = useGame();
  const s = sub.staat || "lage";
  return (
    <div className="stack">
      <Seg
        id="seg-staat"
        value={s}
        onChange={(v) => setSub("staat", v)}
        items={[
          { id: "lage", label: "Lage", icon: "chart" },
          { id: "krisen", label: "Krisen", icon: "alert", badge: g.crises.length },
          { id: "wahlen", label: "Wahlen", icon: "vote" },
          { id: "gesetze", label: "Gesetze", icon: "gavel", badge: g.votes.length },
          { id: "haushalt", label: "Haushalt", icon: "wallet" },
          { id: "steuern", label: "Steuern", icon: "chart" },
          { id: "sicherheit", label: "Sicherheit", icon: "shield" },
          { id: "parlament", label: "Parlament", icon: "landmark" },
        ]}
      />
      {s === "lage" && <Lage />}
      {s === "krisen" && <Krisen />}
      {s === "wahlen" && <Wahlen />}
      {s === "gesetze" && <Gesetze />}
      {s === "haushalt" && <Haushalt />}
      {s === "steuern" && <Steuern />}
      {s === "sicherheit" && <Sicherheit />}
      {s === "parlament" && <Parlament />}
    </div>
  );
}

// Trend aus dem Tagesverlauf: aktueller Wert minus Wert vor 7 Tagen
function series(h, k) {
  return h.map((x) => x[k]).filter((v) => Number.isFinite(v));
}
function trend7(h, k) {
  const s = series(h, k);
  if (s.length < 2) return null;
  return s[s.length - 1] - s[Math.max(0, s.length - 8)];
}

function Lage() {
  const { g } = useGame();
  const n = g.nation;
  const h = g.hist.slice(-40);
  const office = [
    ["Präsident", n.praesidentId],
    ["Bundeskanzler", n.kanzlerId],
    ["Stadtoberhaupt Kesselbach", n.buergermeisterId],
  ];
  const locks = g.adminLocks || {};
  const lk = (k) => (k in locks ? " · fixiert" : "");
  const gauge = (v, inverse) => {
    const x = inverse ? 100 - v : v;
    return x >= 60 ? "good" : x >= 35 ? "warn" : "bad";
  };
  return (
    <>
      <Card title="Kennzahlen der Republik" icon="chart" sub={`Stand ${fmtDay(g.day)} · Trend gegenüber vor 7 Tagen`}>
        <div className="tiles">
          <StatTile id="kpi-zufr" label={"Zufriedenheit" + lk("zufriedenheit")} value={fmtNum(n.zufriedenheit, 0)} unit="%" trend={trend7(h, "zufr")} trendDigits={0} data={series(h, "zufr")} />
          <StatTile id="kpi-alq" label={"Arbeitslosigkeit" + lk("arbeitslosigkeit")} value={fmtNum(n.arbeitslosigkeit, 1)} unit="%" trend={trend7(h, "alq")} upGood={false} data={series(h, "alq")} />
          <StatTile id="kpi-kasse" label={"Staatskasse" + lk("staatskasse")} value={fmtNum(n.staatskasse, 1)} unit="Mrd. €" trend={trend7(h, "kasse")} data={series(h, "kasse")} />
          <StatTile id="kpi-saldo" label="Haushaltssaldo" value={(n.saldo >= 0 ? "+" : "−") + fmtNum(Math.abs(n.saldo), 1)} unit="Mrd. €/Monat" trend={trend7(h, "saldo")} data={series(h, "saldo")} />
          <StatTile id="kpi-infl" label={"Inflation" + lk("inflation")} value={fmtNum(n.inflation, 1)} unit="%" trend={trend7(h, "infl")} upGood={false} data={series(h, "infl")} />
          <StatTile id="kpi-wachs" label={"Wachstum" + lk("wachstum")} value={fmtNum(n.wachstum, 1)} unit="%" trend={trend7(h, "wachs")} data={series(h, "wachs")} />
          <StatTile id="kpi-schuld" label="Staatsschulden" value={fmtNum(n.schulden, 0)} unit="Mrd. €" trend={trend7(h, "schuld")} trendDigits={0} upGood={false} />
          <StatTile id="kpi-bg" label="Bürgergeld-Satz" value={fmtNum(n.bgSatz, 0)} unit="€" hint={`${fmtNum(n.mindestlohn, 2)} € Mindestlohn`} />
        </div>
      </Card>
      <Card title="Sicherheit, Umwelt, Politik" icon="shield" sub="Werte von 0 bis 100">
        <div className="tiles">
          <StatTile label="Innere Sicherheit" value={fmtNum(n.sicherheit, 0)} unit="/ 100" bar={n.sicherheit} barTone={gauge(n.sicherheit)} />
          <StatTile label="Umwelt" value={fmtNum(n.umwelt, 0)} unit="/ 100" bar={n.umwelt} barTone={gauge(n.umwelt)} />
          <StatTile label="Bildungsniveau" value={fmtNum(n.bildung, 0)} unit="/ 100" bar={n.bildung} barTone={gauge(n.bildung)} />
          <StatTile label="Einsatzbereitschaft" value={fmtNum(n.bereitschaft, 0)} unit="/ 100" bar={n.bereitschaft} barTone={gauge(n.bereitschaft)} />
          <StatTile label="Spannung Ostravien" value={fmtNum(n.spannung, 0)} unit="/ 100" bar={n.spannung} barTone={gauge(n.spannung, true)} />
          <StatTile label="Koalitionsstabilität" value={fmtNum(n.stability, 0)} unit="/ 100" bar={n.stability} barTone={gauge(n.stability)} />
        </div>
      </Card>
      <Card title="Machtzentrum" icon="crown">
        {office.map(([l, id]) => {
          const x = id ? person(g, id) : null;
          // Amtsbezeichnung passend zur Person (Präsidentin, Bundeskanzlerin)
          const lab = x && genderOfP(x) === "w" ? { Präsident: "Präsidentin", Bundeskanzler: "Bundeskanzlerin" }[l] || l : l;
          return <Row key={l} label={lab} value={x ? `${fullName(x)}${x.isPlayer ? " (du)" : ""}` : "vakant"} sub={x?.party ? D.PARTIES[x.party].name : ""} />;
        })}
        <h4 className="h4 mt-3 mb-1">Kabinett</h4>
        {Object.entries(D.RESSORTS).map(([r, name]) => {
          const id = n.cabinet[r];
          const x = id ? person(g, id) : null;
          return <Row key={r} label={name} value={x && x.rank === 7 ? fullName(x) + (x.isPlayer ? " (du)" : "") : "parteilose Fachleitung"} />;
        })}
      </Card>
      <Card title="Aktive Gesetze" icon="gavel">
        {Object.keys(g.laws).filter((id) => g.laws[id].active).length ? (
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(g.laws)
              .filter((id) => g.laws[id].active)
              .map((id) => (
                <Chip key={id} toneName="good">
                  {D.LAWS[id].name}
                </Chip>
              ))}
          </div>
        ) : (
          <Empty>Noch keine neuen Gesetze in dieser Legislatur.</Empty>
        )}
      </Card>
    </>
  );
}

function Krisen() {
  const { g } = useGame();
  const p = g.player;
  if (!g.crises.length) return <Card title="Krisen" icon="alert"><Empty icon="check">Derzeit keine akute Krise. Das kann sich jeden Tag ändern.</Empty></Card>;
  return (
    <>
      {g.crises.map((c) => {
        const C = D.CRISES[c.type];
        const dec = crisisDecider(g, c);
        const who = dec ? person(g, dec) : null;
        return (
          <Card key={c.id} title={C.name} icon="alert" sub={`${C.scope === "lokal" ? "Lokal (Kesselbach)" : "National"} · seit ${fmtDay(c.start)}`} className="card-crisis">
            <p className="text-[13.5px] mb-2">{C.desc}</p>
            <p className="text-[12.5px] text-mute mb-3">
              Entscheidung: <b className="text-fg">{dec === "p" ? "du" : who ? fullName(who) : "Regierung"}</b>
              {dec === "p" ? ` · Frist ${fmtDay(c.deadline)}` : ` · voraussichtlich ${fmtDay(c.botDay)}`}
            </p>
            <div className="grid gap-2">
              {C.options.map((o, i) =>
                dec === "p" ? (
                  <ActionBtn key={i} id="krise_entscheiden" arg={{ cid: c.id, idx: i }} icon="check" desc={o.desc} />
                ) : p.rank === 7 ? (
                  <ActionBtn key={i} id="mi_krise" arg={{ cid: c.id, idx: i }} label={`Empfehlen: ${o.label}`} desc={o.desc} icon="send" compact />
                ) : (
                  <div key={i} className="card-flat">
                    <b className="text-[13.5px]">{o.label}</b>
                    <p className="text-[12px] text-mute">{o.desc}</p>
                  </div>
                )
              )}
            </div>
          </Card>
        );
      })}
    </>
  );
}

function PollBars() {
  const { g } = useGame();
  const P = g.nation.polls;
  const max = Math.max(...Object.values(P));
  return (
    <div className="grid gap-1.5">
      {Object.entries(P)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => (
          <div key={k} className="poll">
            <span className="w-11 text-[12.5px] font-semibold" style={{ color: D.PARTIES[k].color }}>
              {D.PARTIES[k].short}
            </span>
            <span className="poll-track">
              <span className="poll-fill" style={{ width: (v / max) * 100 + "%", background: D.PARTIES[k].color }} />
            </span>
            <span className="num text-[12.5px] w-12 text-right">{fmtNum(v, 1)} %</span>
          </div>
        ))}
      <div className="text-[11.5px] text-mute">Sonstige 4 %. Sperrklausel 5 %.</div>
    </div>
  );
}

function Wahlen() {
  const { g } = useGame();
  const list = [
    ["Kommunalwahl (Stadtrat, Stadtoberhaupt)", nextKommunal(g.day), "alle 14 Tage"],
    ["Bundestagswahl und Kanzlerwahl", nextBundestag(g, g.day), g.nation.neuwahlDay ? "vorgezogene Neuwahl" : "alle 42 Tage"],
    ["Präsidentenwahl (Direktwahl)", nextPraesident(g.day), "alle 56 Tage"],
  ];
  return (
    <>
      <Card title="Wahlkalender" icon="calendar">
        {list.map(([l, d, s]) => (
          <Row key={l} label={l} value={`${fmtDay(d)}`} sub={`in ${d - g.day} Tagen · ${s}`} />
        ))}
        {g.election.reg && <div className="note note-good mt-2">Du kandidierst: {g.election.reg.tier} am {fmtDay(g.election.reg.day)}.</div>}
        {g.election.kanzlerKandidat && <div className="note mt-2">Du bist Kanzlerkandidat deiner Partei.</div>}
      </Card>
      <Card title="Sonntagsfrage" icon="chart" sub="Wenn am Sonntag Bundestagswahl wäre …">
        <PollBars />
      </Card>
    </>
  );
}

function Gesetze() {
  const { g } = useGame();
  const p = g.player;
  const [open, setOpen] = useState(null);
  return (
    <>
      <Card title="Laufende Abstimmungen" icon="vote" sub="Prognose nach Fraktionen (Wahrscheinlichkeit für Ja).">
        <VoteList showVote showVeto />
      </Card>
      <Card title="Gesetzbuch" icon="gavel" sub={p.rank < 6 ? "Gesetze einbringen kannst du ab dem Bundestag." : p.rank === 6 ? "Als Abgeordneter: Gruppenanträge im Bereich „Plenum“." : p.rank === 7 ? "Als Minister: nur Gesetze deines Ressorts." : "Als Regierungschef: alle Gesetze."}>
        <div className="grid gap-2">
          {Object.entries(D.LAWS).map(([id, L]) => {
            const active = g.laws[id]?.active;
            const voting = g.votes.some((v) => v.lawId === id);
            const isOpen = open === id;
            return (
              <div key={id} className="card-flat">
                <button className="w-full flex justify-between items-start gap-2 text-left" onClick={() => setOpen(isOpen ? null : id)} id={`law-${id}`}>
                  <span className="min-w-0">
                    <b className="block text-[14px]">{L.name}</b>
                    <span className="block text-[11.5px] text-mute">
                      {D.RESSORTS[L.ressort]} · {L.kosten > 0 ? `kostet ${fmtNum(L.kosten, 2)} Mrd./Monat` : L.kosten < 0 ? `bringt ${fmtNum(-L.kosten, 2)} Mrd./Monat` : "kostenneutral"}
                    </span>
                  </span>
                  <Chip toneName={active ? "good" : voting ? "warn" : "mute"}>{active ? "in Kraft" : voting ? "im Verfahren" : "Entwurf"}</Chip>
                </button>
                {isOpen && (
                  <div className="mt-2 grid gap-2">
                    <p className="text-[13px]">{L.desc}</p>
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(L.align).map(([k, a]) => (
                        <span key={k} className="chip" style={{ color: D.PARTIES[k].color, borderColor: D.PARTIES[k].color + "55" }}>
                          {D.PARTIES[k].short} {a > 0 ? "+".repeat(a) : a < 0 ? "−".repeat(-a) : "○"}
                        </span>
                      ))}
                    </div>
                    {p.rank >= 8 && !active && !voting && <ActionBtn id="ka_gesetz" arg={id} icon="gavel" />}
                    {p.rank >= 8 && active && <ActionBtn id="ka_aufheben" arg={id} icon="x" />}
                    {p.rank === 9 && !active && <ActionBtn id="pr_dekret" arg={id} icon="crown" />}
                    {p.rank === 7 && !active && !voting && <ActionBtn id="mi_gesetz" arg={id} icon="gavel" />}
                    {p.rank === 6 && !active && !voting && <ActionBtn id="mdb_gesetz" arg={id} icon="gavel" />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}

function Haushalt() {
  const { g } = useGame();
  const p = g.player;
  const [vals, setVals] = useState({ ...g.budget });
  const cur = budgetCalc(g);
  const prev = budgetCalc({ ...g, budget: vals });
  const can = p.rank >= 8;
  const changed = Object.keys(vals).some((k) => Math.abs(vals[k] - g.budget[k]) > 0.01);
  const maxE = Math.max(...cur.ein.map((x) => x.v), ...cur.aus.map((x) => x.v));
  return (
    <>
      <Card title="Bundeshaushalt (pro Monat)" icon="wallet" accent sub={`Einnahmen ${fmtNum(cur.sumE, 1)} Mrd. € · Ausgaben ${fmtNum(cur.sumA, 1)} Mrd. €`}>
        <div className={`num text-[26px] font-bold ${cur.saldo < 0 ? "text-bad" : "text-good"}`}>
          {cur.saldo >= 0 ? "+" : "−"}
          {fmtNum(Math.abs(cur.saldo), 2)} Mrd. €
        </div>
        <p className="text-[12px] text-mute">Staatskasse {fmtNum(g.nation.staatskasse, 1)} Mrd. € · Schulden {fmtNum(g.nation.schulden, 0)} Mrd. €</p>
        <h4 className="h4 mt-3 mb-1">Einnahmen</h4>
        {cur.ein.map((x) => (
          <div key={x.k} className="budget-row">
            <span className="text-[12.5px] truncate">{x.label}</span>
            <span className="budget-track">
              <span className="budget-fill t-good" style={{ width: (x.v / maxE) * 100 + "%" }} />
            </span>
            <span className="num text-[12px] w-14 text-right">{fmtNum(x.v, 1)}</span>
          </div>
        ))}
        <h4 className="h4 mt-3 mb-1">Ausgaben</h4>
        {[...cur.aus].sort((a, b) => b.v - a.v).map((x) => (
          <div key={x.k} className="budget-row">
            <span className="text-[12.5px] truncate">{x.label}</span>
            <span className="budget-track">
              <span className="budget-fill t-bad" style={{ width: (x.v / maxE) * 100 + "%" }} />
            </span>
            <span className="num text-[12px] w-14 text-right">{fmtNum(x.v, 1)}</span>
          </div>
        ))}
      </Card>
      <Card title="Budget verteilen" icon="chart" sub={can ? "Regler verschieben, dann Haushalt einbringen." : "Nur die Regierungsspitze stellt den Haushalt auf."}>
        {!can && <Lock>Ab Rang Bundeskanzler</Lock>}
        <div className="grid gap-3 mt-2">
          {Object.entries(D.BUDGET).map(([k, B]) => (
            <label key={k} className="field" htmlFor={`bud-${k}`}>
              <span className="field-label flex justify-between">
                <span>{B.name}</span>
                <span className="num text-fg">
                  {fmtNum(vals[k], 1)} Mrd. €{Math.abs(vals[k] - g.budget[k]) > 0.01 ? ` (${vals[k] > g.budget[k] ? "+" : "−"}${fmtNum(Math.abs(vals[k] - g.budget[k]), 1)})` : ""}
                </span>
              </span>
              <input id={`bud-${k}`} type="range" className="range" min={B.min} max={B.max} step="0.1" value={vals[k]} disabled={!can} onChange={(e) => setVals({ ...vals, [k]: Number(e.target.value) })} />
              <span className="text-[11.5px] text-mute">{B.desc}</span>
            </label>
          ))}
        </div>
        {can && (
          <div className="grid gap-2 mt-3">
            <div className="note">
              Neuer Saldo: <b className={`num ${prev.saldo < 0 ? "text-bad" : "text-good"}`}>{(prev.saldo >= 0 ? "+" : "−") + fmtNum(Math.abs(prev.saldo), 2)} Mrd. €</b> pro Monat
            </div>
            {p.rank === 8 && <ActionBtn id="ka_haushalt" arg={vals} icon="gavel" />}
            {p.rank === 9 && <ActionBtn id="pr_haushalt" arg={vals} icon="crown" />}
            {changed && (
              <Btn kind="ghost" small onClick={() => setVals({ ...g.budget })}>
                Zurücksetzen
              </Btn>
            )}
          </div>
        )}
      </Card>
    </>
  );
}

export function ReformEditor({ mode }) {
  const { g } = useGame();
  const p = g.player;
  const n = g.nation;
  const allowed = mode === "minister" ? { finanzen: ["est", "mwst", "ust"], arbeit: ["bgSatz", "mindestlohn"] }[p.ressort] || [] : Object.keys(REFORM_FIELDS);
  const [vals, setVals] = useState(() => Object.fromEntries(Object.keys(REFORM_FIELDS).map((k) => [k, n[k]])));
  const can = (mode === "minister" && p.rank === 7) || p.rank >= 8;
  const pop = reformPop(n, vals);
  const changed = Object.keys(vals).filter((k) => vals[k] !== n[k]);
  const send = Object.fromEntries(changed.filter((k) => allowed.includes(k)).map((k) => [k, vals[k]]));
  const myBg = p.bg.status === "bewilligt" ? bgCalc({ ...g, nation: { ...n, bgSatz: vals.bgSatz } }, p).total - bgCalc(g, p).total : 0;
  return (
    <div className="grid gap-3">
      {Object.entries(REFORM_FIELDS)
        .filter(([k]) => allowed.includes(k))
        .map(([k, F]) => (
          <label key={k} className="field" htmlFor={`ref-${mode}-${k}`}>
            <span className="field-label flex justify-between">
              <span>{F.label}</span>
              <span className="num text-fg">
                {fmtNum(vals[k], k === "mindestlohn" ? 2 : 0)} {F.unit}
                {vals[k] !== n[k] ? ` (bisher ${fmtNum(n[k], k === "mindestlohn" ? 2 : 0)})` : ""}
              </span>
            </span>
            <input id={`ref-${mode}-${k}`} type="range" className="range" min={F.min} max={F.max} step={F.step} value={vals[k]} disabled={!can} onChange={(e) => setVals({ ...vals, [k]: Math.round(Number(e.target.value) * 100) / 100 })} />
          </label>
        ))}
      <div className="note">
        Erwartete Wirkung auf deine Beliebtheit: <b className={pop >= 0 ? "text-good" : "text-bad"}>{(pop >= 0 ? "+" : "−") + fmtNum(Math.abs(pop), 1)}</b>
        {myBg ? ` · dein eigenes Bürgergeld ändert sich um ${fmtEUR(myBg)}` : ""}
      </div>
      {!can && <Lock>Ab Rang Minister (Finanzen / Arbeit) bzw. Bundeskanzler</Lock>}
      {can && mode === "minister" && <ActionBtn id="mi_reform" arg={send} icon="gavel" />}
      {can && mode !== "minister" && p.rank === 8 && <ActionBtn id="ka_reform" arg={send} icon="gavel" />}
      {can && mode !== "minister" && p.rank === 9 && <ActionBtn id="pr_reform" arg={send} icon="crown" />}
    </div>
  );
}

function Steuern() {
  const { g } = useGame();
  const p = g.player;
  return (
    <>
      <Card title="Steuern und Sozialleistungen" icon="chart" sub="Höhere Steuern füllen die Kasse, kosten aber Wachstum und Zustimmung. Ein höherer Bürgergeld-Satz hilft Bedürftigen und belastet den Haushalt.">
        <ReformEditor mode={p.rank === 7 ? "minister" : "regierung"} key={p.rank} />
      </Card>
      <Card title="Aktuelle Sätze" icon="file">
        {Object.entries(REFORM_FIELDS).map(([k, F]) => (
          <Row key={k} label={F.label} value={`${fmtNum(g.nation[k], k === "mindestlohn" ? 2 : 0)} ${F.unit}`} />
        ))}
        <Row label="Kindergeld" value={fmtEUR(lawActive(g, "kindergrundsicherung") ? 330 : 255)} />
        <Row label="Minijob-Grenze" value="603 €" />
      </Card>
    </>
  );
}

function Sicherheit() {
  const { g } = useGame();
  const p = g.player;
  const n = g.nation;
  const [target, setTarget] = useState(g.bots[4].id);
  return (
    <>
      <Card title="Innere Sicherheit" icon="shield" sub={`Polizeibudget ${fmtNum(g.budget.polizei, 1)} Mrd. €/Monat`}>
        <Meter k="gesundheit" value={n.sicherheit} label="Sicherheitsgefühl" />
        {p.rank >= 8 ? (
          <div className="grid gap-2 mt-3">
            <ActionBtn id="pol_razzia" icon="shield" />
            <ActionBtn id="pol_praesenz" icon="users" />
            <label className="field" htmlFor="erm-target">
              <span className="field-label">Ermittlungen anordnen gegen</span>
              <select id="erm-target" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
                {g.bots.map((b) => (
                  <option key={b.id} value={b.id}>
                    {fullName(b)} ({rankTitle(g, b)})
                  </option>
                ))}
              </select>
            </label>
            <ActionBtn id="pol_ermittlung" arg={target} icon="eye" confirm />
          </div>
        ) : (
          <Lock>Polizei steuern ab Rang Bundeskanzler</Lock>
        )}
      </Card>
      <Card title="Streitkräfte" icon="globe" sub={`Verteidigungsbudget ${fmtNum(g.budget.verteidigung, 1)} Mrd. €/Monat`}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Meter k="gesundheit" value={n.bereitschaft} label="Einsatzbereitschaft" />
          <Meter k="stress" value={n.spannung} label="Spannung mit Ostravien" />
        </div>
        {p.rank === 9 ? (
          <div className="grid gap-2 mt-3">
            <ActionBtn id="mil_bereitschaft" icon="shield" />
            <ActionBtn id="mil_hilfe" icon="heart" />
            <ActionBtn id="mil_mission" icon="globe" />
            <ActionBtn id="mil_manoever" icon="alert" />
            <ActionBtn id="mil_abruesten" icon="check" />
          </div>
        ) : (
          <Lock>Oberbefehl nur als Präsident</Lock>
        )}
      </Card>
    </>
  );
}

function Parlament() {
  const { g } = useGame();
  const S = seats(g);
  const coal = g.nation.coalition;
  const order = Object.keys(S).sort((a, b) => D.PARTY_DIST.SU[a] - D.PARTY_DIST.SU[b] || S[b] - S[a]);
  return (
    <>
      <Card title="Bundestag" icon="landmark" sub="630 Sitze · Mehrheit ab 316 · Sitze aus der letzten Bundestagswahl (Umfragen ändern sie erst bei der nächsten Wahl)">
        <div className="seats" aria-label="Sitzverteilung">
          {order.map((k) => (
            <span key={k} style={{ width: (S[k] / 630) * 100 + "%", background: D.PARTIES[k].color }} title={`${D.PARTIES[k].name}: ${S[k]}`} />
          ))}
        </div>
        <div className="grid gap-1 mt-3">
          {order.map((k) => (
            <Row key={k} label={<span style={{ color: D.PARTIES[k].color }}>{D.PARTIES[k].name}</span>} value={`${S[k]} Sitze`} sub={coal.includes(k) ? "Regierung" : "Opposition"} />
          ))}
        </div>
      </Card>
      <Card title="Regierungskoalition" icon="share">
        <div className="flex flex-wrap gap-1.5 mb-2">
          {coal.map((k) => (
            <PartyChip key={k} party={k} />
          ))}
        </div>
        <Meter k="gesundheit" value={g.nation.stability} label="Koalitionsstabilität" />
      </Card>
    </>
  );
}
