import React, { useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay, fmtDate, fmtIBAN, fmtSteuerId, weekday, isWeekend, plural} from "../util.js";
import { useGame, Card, Meter, Icon, ActionBtn, Seg, Chip, Row, Bar, Spark, Avatar, Btn, Empty, Modal, Copy, tone } from "../ui.jsx";
import { rankTitle, amtName, fullName, monthItems, expectedBills, rentParts, wealth, portfolioValue, propsValue, openBills, billTotal, bgCalc, livingCost, dispo, person, crisisDecider } from "../engine.js";
import { canRent, financing, DATES, courseCost } from "../actions.js";
import { dailyGoals, openGoal } from "../missions.js";
import { laptopUser, laptopPassword } from "../laptop.js";
import { JobsPanel, EduPanel } from "./Career.jsx";
import { FahrschulePanel } from "./Fahrschule.jsx";
import { DATE_SPOTS, canRomance, relWord } from "../romance.js";
import { lebenGesperrt } from "../agegate.js";
import { AgeLock } from "../game/AgeLock.jsx";

// Tagesziele kommen aus dem Missionssystem (mit Ort in der 3D-Stadt)
export function todos(g, ctx) {
  return dailyGoals(g)
    .filter((x) => x.id !== "post" && x.id !== "energie")
    .map((x) => ({ ...x, go: () => openGoal(ctx, x) }));
}

export function LifeTab() {
  const ctx = useGame();
  const { g, sub, setSub } = ctx;
  const s = sub.leben || "uebersicht";
  const ob = openBills(g).length;
  // Bank, Börse, Beziehungen, Fahrschule erst ab dem passenden Alter (Bericht 1.8.8, T1-08)
  const zuJung = lebenGesperrt(g.player, s);
  return (
    <div className="stack">
      <Seg
        id="seg-leben"
        value={s}
        onChange={(v) => setSub("leben", v)}
        items={[
          { id: "uebersicht", label: "Übersicht", icon: "user" },
          { id: "jobs", label: "Beruf", icon: "briefcase" },
          { id: "bildung", label: "Bildung", icon: "grad" },
          { id: "fahrschule", label: "Fahrschule", icon: "steer" },
          { id: "essen", label: "Essen", icon: "utensils" },
          { id: "wohnen", label: "Wohnen", icon: "home" },
          { id: "finanzen", label: "Finanzen", icon: "wallet", badge: ob },
          { id: "boerse", label: "Börse", icon: "trending" },
          { id: "beziehung", label: "Beziehungen", icon: "heart" },
          { id: "freizeit", label: "Freizeit", icon: "smile" },
          { id: "unterlagen", label: "Unterlagen", icon: "file" },
        ].filter((x) => lebenGesperrt(g.player, x.id) == null)}
      />
      {zuJung != null && <AgeLock min={zuJung} />}
      {s === "uebersicht" && <Overview />}
      {s === "jobs" && <JobsPanel />}
      {s === "bildung" && <EduPanel />}
      {s === "fahrschule" && zuJung == null && <FahrschulePanel />}
      {s === "essen" && <Food />}
      {s === "wohnen" && <Housing />}
      {s === "finanzen" && zuJung == null && <Finance />}
      {s === "boerse" && zuJung == null && <Stocks />}
      {s === "beziehung" && zuJung == null && <Relations />}
      {s === "freizeit" && <Leisure />}
      {s === "unterlagen" && <Docs />}
    </div>
  );
}

function Overview() {
  const ctx = useGame();
  const { g } = ctx;
  const p = g.player;
  const t = todos(g, ctx);
  const hist = g.hist.slice(-40);
  return (
    <>
      <Card accent>
        <div className="flex items-center gap-3">
          <Avatar p={p} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="h2 truncate">{fullName(p)}</h2>
            <p className="text-[13px] text-mute truncate">
              {rankTitle(g, p)} · {p.alter} Jahre · {D.BACKGROUNDS[p.bgId]?.name}
            </p>
            <div className="flex flex-wrap gap-1 mt-1">
              {p.party ? <Chip toneName="acc">{D.PARTIES[p.party].name}</Chip> : <Chip>parteilos</Chip>}
              <Chip>{D.DIFFS[g.diff].name}</Chip>
              {p.kinder ? <Chip>{p.kinder} Kind{p.kinder > 1 ? "er" : ""}</Chip> : null}
              {p.partner && <Chip toneName="good">♥ {p.partner.name}</Chip>}
            </div>
          </div>
        </div>
      </Card>
      <button className="city-cta" onClick={() => ctx.setTab("stadt")} id="btn-city">
        <span className="city-cta-ico">
          <Icon name="globe" size={20} />
        </span>
        <span className="flex-1 text-left">
          <b className="block">Zurück in die 3D-Stadt</b>
          <span className="block text-[12.5px] text-mute">Handy weglegen, der goldenen Säule zum nächsten Ziel folgen</span>
        </span>
        <Icon name="right" size={18} />
      </button>
      <Card title="Heute wichtig" icon="bell" sub={fmtDay(g.day)}>
        {t.length ? (
          <div className="grid gap-1.5">
            {t.map((x, i) => (
              <button key={i} className={`todo todo-${x.tone}`} onClick={x.go}>
                <Icon name={x.icon} size={16} />
                <span className="flex-1 text-left">{x.text}</span>
                <Icon name="right" size={14} />
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="check">Alles erledigt. Zeit für Karriere oder Freizeit.</Empty>
        )}
      </Card>
      <Card title="Zustand" icon="activity">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <Meter k="gesundheit" value={p.health} />
          <Meter k="psyche" value={p.psyche} label="Psyche" />
          <Meter k="stress" value={p.stress} />
          <Meter k="energie" value={p.energie} />
          <Meter k="hunger" value={p.hunger} sub={`${plural(p.vorrat, "Mahlzeit", "Mahlzeiten")} Vorrat`} />
          <Meter k="familie" value={p.familie} />
          <Meter k="ansehen" value={p.ansehen} sub="Bei Eliten, Presse, Partei" />
          <Meter k="beliebtheit" value={p.beliebtheit} sub="Beim Volk" />
          <Meter k="netzwerk" value={p.netzwerk} />
          <Meter k="bildung" value={p.bildung} />
          <Meter k="schufa" value={p.schufa} />
          <Meter k="loyalitaet" value={p.party ? p.loyalitaet : 0} label="Parteiloyalität" />
        </div>
        <div className="grid grid-cols-3 gap-2 mt-4">
          <div className="kpi">
            <span className="kpi-l">Erfahrung</span>
            <span className="kpi-v">{fmtNum(p.erfahrung, 0)}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Follower</span>
            <span className="kpi-v">{fmtNum(p.followers, 0)}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Tage im Rang</span>
            <span className="kpi-v">{p.daysInRank}</span>
          </div>
        </div>
      </Card>
      <Card title="Verlauf" icon="chart" sub="Vermögen und Beliebtheit der letzten Tage">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-[12px] text-mute">Vermögen</div>
            <div className="num font-semibold">{fmtEUR(wealth(g, p))}</div>
            <Spark data={hist.map((h) => h.w)} toneName="acc" />
          </div>
          <div>
            <div className="text-[12px] text-mute">Beliebtheit</div>
            <div className="num font-semibold">{fmtNum(p.beliebtheit, 0)}</div>
            <Spark data={hist.map((h) => h.bel)} toneName="good" />
          </div>
        </div>
      </Card>
      <Card title="Qualifikationen" icon="grad">
        {p.quals.length ? (
          <div className="flex flex-wrap gap-1.5">
            {p.quals.map((q) => (
              <Chip key={q} toneName="good">
                {D.COURSES[q]?.name}
              </Chip>
            ))}
          </div>
        ) : (
          <Empty icon="grad">Noch keine Abschlüsse. Kurse findest du im Bereich „{amtName(p)}“.</Empty>
        )}
      </Card>
    </>
  );
}

function Food() {
  const { g, run } = useGame();
  const p = g.player;
  const ids = Object.keys(D.FOOD).filter((id) => {
    const f = D.FOOD[id];
    return !(f.maxRank != null && p.rank > f.maxRank) && !(f.minRank != null && p.rank < f.minRank - 1);
  });
  return (
    <>
      <Card title="Ernährung" icon="utensils" sub={p.rank >= 8 ? "Das Personal kocht für dich." : "Sättigung sinkt jeden Tag um etwa 38 Punkte."}>
        <div className="grid grid-cols-2 gap-4 items-end">
          <Meter k="hunger" value={p.hunger} label="Sättigung" />
          <div className="kpi">
            <span className="kpi-l">Vorrat</span>
            <span className="kpi-v">{plural(p.vorrat, "Mahlzeit", "Mahlzeiten")}</span>
          </div>
        </div>
        <label className="toggle-row mt-3" htmlFor="auto-eat">
          <span className="text-[13px]">Abends automatisch aus dem Vorrat essen</span>
          <input id="auto-eat" type="checkbox" className="toggle" checked={!!g.opts.autoEat} onChange={(e) => run((d) => (d.opts.autoEat = e.target.checked))} />
        </label>
        <p className="text-[12px] text-mute mt-2">Unter 40 Sättigung sinken Gesundheit und Energie, unter 20 wird es gefährlich. Sonstige Lebenshaltung: {fmtEUR(livingCost(g, p))} pro Tag.</p>
      </Card>
      <Card title="Essen und Einkaufen" icon="cart">
        <div className="grid gap-2">
          {ids.map((id) => (
            <ActionBtn key={id} id="essen" arg={id} icon={D.FOOD[id].vorrat ? "cart" : "utensils"} />
          ))}
        </div>
      </Card>
    </>
  );
}

function Housing() {
  const ctx = useGame();
  const { g, info } = ctx;
  const p = g.player;
  const H = D.HOUSING[p.housing];
  const rp = rentParts(g, p);
  // Kinder wohnen bei den Eltern: keine Kosten, kein Mietvertrag, keine Bewerbungsfragen
  if ((p.alter ?? 30) < 18 && p.housing === "eltern")
    return (
      <Card title="Dein Kinderzimmer" icon="home" sub="Du wohnst bei Mama und Papa. Miete, Strom und Essen bezahlen deine Eltern." accent>
        <Row label="Adresse" value={`${p.docs.strasse}, ${D.PLZ} ${D.ORT}`} />
        <Row label="Kosten für dich" value="keine" />
        <Row label="Erholung pro Nacht" value={`${H.regen} Energie`} />
        <p className="text-[12.5px] text-mute mt-2" id="kinderzimmer-hinweis">Ausziehen kannst du ab 18 – dann brauchst du einen eigenen Mietvertrag.</p>
      </Card>
    );
  return (
    <>
      <Card title={H.name} icon="home" sub={H.desc} accent>
        <Row label="Adresse" value={`${p.docs.strasse}, ${D.PLZ} ${D.ORT}`} />
        {H.buy ? <Row label="Hausgeld" value={fmtEUR(H.hausgeld)} mono /> : rp.kostgeld ? <Row label="Kostgeld" value={fmtEUR(rp.kostgeld)} mono /> : rp.warm ? (
          <>
            <Row label="Kaltmiete" value={fmtEUR(rp.kalt)} mono />
            <Row label="Nebenkosten" value={fmtEUR(rp.nk)} mono />
            <Row label="Warmmiete" value={fmtEUR(rp.warm)} mono />
            <Row label="Vermieter" value={p.docs.vermieter} />
          </>
        ) : (
          <Row label="Kosten" value="keine" />
        )}
        <Row label="Erholung pro Nacht" value={`${H.regen} Energie`} />
        {p.flags.kaution ? <Row label="Hinterlegte Kaution" value={fmtEUR(p.flags.kaution)} mono /> : null}
      </Card>
      <Card title="Wohnung wechseln" icon="refresh" sub="Vermieter prüfen Schufa und Einkommen (3 × Kaltmiete). Mit Bürgergeld zählt die Angemessenheitsgrenze.">
        <div className="grid gap-2">
          {D.RENT_ORDER.filter((id) => !D.HOUSING[id].buy && id !== p.housing).map((id) => {
            const X = D.HOUSING[id];
            return <ActionBtn key={id} id="wohnung_mieten" arg={id} icon="home" desc={`${X.desc} ${X.kalt ? `Warm ${fmtEUR(X.kalt + X.nk)}, Schufa ≥ ${X.schufa}.` : X.kostgeld ? `Kostgeld ${fmtEUR(X.kostgeld)}.` : "Kostenlos."} Erholung ${X.regen}.`} />;
          })}
        </div>
      </Card>
      {(p.housing === "sanierung" || p.housing === "eigenheim") && (
        <Card title={p.housing === "sanierung" ? "Renovierung Lindenweg 7" : "Eigenheim Lindenweg 7"} icon="home" accent>
          <p className="text-[13px] text-mute mb-2">{p.housing === "sanierung" ? "Elektrik, Heizung, Wände, Boden und Möbel – selbst machen (Minispiel) oder Handwerker beauftragen." : "Saniert und bewohnt. Möbel kannst du jederzeit ergänzen."}</p>
          <Btn small onClick={() => ctx.openReno?.()} id="btn-reno">
            <Icon name="home" size={14} /> Renovierung öffnen
          </Btn>
        </Card>
      )}
      <Card title="Eigentum kaufen" icon="key" sub="Bar (Kaufpreis + 10 % Nebenkosten) oder finanziert (20 % Eigenkapital + Nebenkosten, Schufa ≥ 60, festes Einkommen).">
        <div className="grid gap-3">
          {["sanierung", "etw", "villa"].filter((id) => id !== p.housing && !(id === "sanierung" && p.housing === "eigenheim")).map((id) => {
            const X = D.HOUSING[id];
            const f = financing(g, p, X.price, false);
            return (
              <div key={id} className="card-flat">
                <div className="flex justify-between gap-2">
                  <b>{X.name}</b>
                  <span className="num">{fmtEUR(X.price)}</span>
                </div>
                <p className="text-[12.5px] text-mute">{X.desc} Hausgeld {fmtEUR(X.hausgeld)}/Monat.</p>
                <div className="grid sm:grid-cols-2 gap-2 mt-2">
                  <ActionBtn id="wohnung_kaufen" arg={{ id, mode: "bar" }} label="Bar kaufen" compact icon="wallet" />
                  <ActionBtn id="wohnung_kaufen" arg={{ id, mode: "kredit" }} label={`Finanzieren (Rate ${fmtEUR(f.rate)})`} compact icon="card" />
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </>
  );
}

function Finance() {
  const ctx = useGame();
  const { g, act, run } = ctx;
  const p = g.player;
  const items = monthItems(g, p);
  const eb = expectedBills(g, p);
  const ob = openBills(g);
  const paid = g.bills.filter((b) => b.paid).slice(0, 6);
  const [target, setTarget] = useState(g.bots[0].id);
  const sum = items.reduce((s, i) => s + i.amount, 0) - eb.reduce((s, b) => s + b.amount, 0) - livingCost(g, p) * 30;
  return (
    <>
      <Card title="Konto" icon="wallet" accent right={<Chip toneName={p.money < 0 ? "bad" : "good"}>{p.money < 0 ? "im Dispo" : "im Plus"}</Chip>}>
        <div className={`num text-[30px] font-bold leading-none ${p.money < 0 ? "text-bad" : ""}`}>{fmtEUR(p.money, true)}</div>
        <p className="text-[12.5px] text-mute mt-1">
          {p.docs.bank} · IBAN {fmtIBAN(p.docs.iban)} · Dispo {fmtEUR(dispo(p))}
        </p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="kpi">
            <span className="kpi-l">Depot</span>
            <span className="kpi-v">{fmtEUR(portfolioValue(g, p))}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Immobilien netto</span>
            <span className="kpi-v">{fmtEUR(propsValue(p))}</span>
          </div>
          <div className="kpi">
            <span className="kpi-l">Gesamtvermögen</span>
            <span className="kpi-v">{fmtEUR(wealth(g, p) - (p.hidden.schwarzgeld || 0))}</span>
          </div>
        </div>
      </Card>
      <Card title="Monatsprognose" icon="calendar" sub="Buchungen zum Monatsersten und erwartete Rechnungen">
        {items.map((it, i) => (
          <Row key={i} label={it.label} value={<span className={it.amount < 0 ? "text-bad" : "text-good"}>{(it.amount >= 0 ? "+" : "−") + fmtEUR(Math.abs(it.amount))}</span>} sub={it.hint} />
        ))}
        {eb.map((b, i) => (
          <Row key={"b" + i} label={`Rechnung: ${b.label}`} value={<span className="text-bad">−{fmtEUR(b.amount, true)}</span>} sub={p.lastschrift[b.key] ? "per Lastschrift" : "manuell zahlen"} />
        ))}
        <Row label="Lebenshaltung (30 Tage)" value={<span className="text-bad">−{fmtEUR(livingCost(g, p) * 30)}</span>} sub="Hygiene, Kleidung, Fahrten" />
        <div className="row font-semibold">
          <span>Saldo (ohne Essen)</span>
          <span className={`num ${sum < 0 ? "text-bad" : "text-good"}`}>{(sum >= 0 ? "+" : "−") + fmtEUR(Math.abs(sum))}</span>
        </div>
      </Card>
      <Card title="Rechnungen" icon="file" sub="Unbezahlte Rechnungen werden angemahnt: Mahngebühr, Inkasso, Schufa-Eintrag, Pfändung." right={<Chip toneName={ob.length ? "warn" : "good"}>{ob.length} offen</Chip>}>
        {ob.length ? (
          <div className="grid gap-2">
            {ob.map((b) => (
              <div key={b.id} className={`bill ${b.stage ? "bill-late" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[14px] truncate">{b.title}</div>
                  <div className="text-[12px] text-mute truncate">
                    {b.from} · fällig {fmtDate(b.due)}
                  </div>
                  {b.stage > 0 && <Chip toneName="bad">{["", "1. Mahnung", "2. Mahnung", "Inkasso", "Vollstreckung"][b.stage]}</Chip>}
                </div>
                <div className="text-right">
                  <div className="num font-semibold">{fmtEUR(billTotal(b), true)}</div>
                  <Btn small onClick={() => act("bill_pay", b.id)}>
                    Bezahlen
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty icon="check">Keine offenen Rechnungen.</Empty>
        )}
        {paid.length > 0 && (
          <details className="mt-3">
            <summary className="text-[13px] text-mute cursor-pointer">Zuletzt bezahlt</summary>
            {paid.map((b) => (
              <Row key={b.id} label={b.title} value={fmtEUR(billTotal(b), true)} sub={`${b.auto ? "Lastschrift" : "Überweisung"} am ${fmtDate(b.paidDay)}${b.storniert ? " · storniert" : ""}`} />
            ))}
          </details>
        )}
      </Card>
      <Card title="Lastschriftmandate" icon="refresh" sub="Wiederkehrende Rechnungen automatisch bezahlen. Bei fehlender Deckung: Rücklastschrift (3,50 €).">
        {["strom", "handy", "rundfunk", "kv", "gym", "haft"].map((k) => (
          <label key={k} className="toggle-row" htmlFor={"ls-" + k}>
            <span className="text-[13.5px]">{{ strom: "Stadtwerke (Strom)", handy: "KesselNet (Handy)", rundfunk: "Rundfunkbeitrag", kv: "Krankenkasse (freiwillig)", gym: "Fitnessstudio", haft: "Haftpflicht" }[k]}</span>
            <input id={"ls-" + k} type="checkbox" className="toggle" checked={!!p.lastschrift[k]} onChange={() => act("lastschrift", k)} />
          </label>
        ))}
      </Card>
      <Card title="Ratenkredit" icon="card" sub={`Schufa ${Math.round(p.schufa)} · Sparkasse Kesselbach`}>
        {p.kredit ? (
          <>
            <Row label="Restschuld" value={fmtEUR(p.kredit.rest)} mono />
            <Row label="Monatsrate" value={fmtEUR(p.kredit.rate)} mono />
            <ActionBtn id="kredit_tilgen" icon="check" />
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {[1000, 3000, 8000, 25000].map((a) => (
              <ActionBtn key={a} id="kredit_aufnehmen" arg={a} compact icon="plus" />
            ))}
          </div>
        )}
      </Card>
      <Card title="Immobilien als Kapitalanlage" icon="building">
        {p.props.length > 0 && (
          <div className="grid gap-2 mb-3">
            {p.props.map((x) => (
              <div key={x.id} className="card-flat">
                <div className="flex justify-between gap-2">
                  <b className="truncate">{x.name}</b>
                  <span className="num">{fmtEUR(x.value)}</span>
                </div>
                <div className="text-[12px] text-mute">
                  {x.selbst ? "selbst genutzt" : `Miete ${fmtEUR(x.miete)}/Monat`} · Kredit {fmtEUR(x.loan)}
                  {x.rate ? ` · Rate ${fmtEUR(x.rate)}` : ""}
                </div>
                <div className="mt-2">
                  <ActionBtn id="immo_verkaufen" arg={x.id} compact icon="wallet" confirm />
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="grid gap-2">
          {Object.entries(D.INVEST_PROPS).map(([id, I]) => (
            <div key={id} className="card-flat">
              <div className="flex justify-between gap-2">
                <b>{I.name}</b>
                <span className="num">{fmtEUR(I.price)}</span>
              </div>
              <p className="text-[12px] text-mute">
                {I.desc} Miete {fmtEUR(I.miete)}/Monat, Rendite {fmtNum(((I.miete * 12 * 0.85) / I.price) * 100, 1)} %.
              </p>
              <div className="grid sm:grid-cols-2 gap-2 mt-2">
                <ActionBtn id="immo_kaufen" arg={{ id, mode: "bar" }} label="Bar kaufen" compact icon="wallet" />
                <ActionBtn id="immo_kaufen" arg={{ id, mode: "kredit" }} label="Finanzieren" compact icon="card" />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Versicherung und Glück" icon="shield">
        <div className="grid gap-2">
          <ActionBtn id="haftpflicht" icon="shield" />
          <ActionBtn id="lotto" icon="star" />
          {p.flags.lotto ? <p className="text-[12px] text-mute">Scheine für Samstag: {p.flags.lotto}</p> : null}
        </div>
      </Card>
      <Card title="Schwarzmarkt" icon="eye" sub={p.flags.schwarzmarkt ? "Kontakt „K.“ – Bargeld, keine Fragen. Jeder Kauf erhöht deinen Verdacht." : "Du hast keinen Kontakt. Manchmal trifft man im Hinterhof die falschen Leute."}>
        {p.flags.schwarzmarkt ? (
          <div className="grid gap-2">
            {Object.keys(D.BLACKMARKET)
              .filter((k) => k !== "kompromat")
              .map((k) => (
                <ActionBtn key={k} id="sm_kaufen" arg={{ item: k }} icon="eye" />
              ))}
            <div className="card-flat">
              <label className="field" htmlFor="km-target">
                <span className="field-label">Kompromat über</span>
                <select id="km-target" className="input" value={target} onChange={(e) => setTarget(e.target.value)}>
                  {g.bots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {fullName(b)} ({rankTitle(g, b)})
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-2">
                <ActionBtn id="sm_kaufen" arg={{ item: "kompromat", target }} icon="eye" />
              </div>
            </div>
            {(p.hidden.kompromat || []).length > 0 && (
              <div className="grid gap-2">
                <h4 className="h4">Dein Material</h4>
                {p.hidden.kompromat.map((id) => (
                  <div key={id} className="grid sm:grid-cols-2 gap-2">
                    <ActionBtn id="kompromat_nutzen" arg={{ botId: id, mode: "erpressen" }} compact icon="wallet" confirm />
                    <ActionBtn id="kompromat_nutzen" arg={{ botId: id, mode: "veroeffentlichen" }} compact icon="megaphone" confirm />
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <Empty icon="lock">Kein Zugang.</Empty>
        )}
      </Card>
    </>
  );
}

function Stocks() {
  const { g } = useGame();
  const p = g.player;
  const [sel, setSel] = useState(null);
  const [qty, setQty] = useState(10);
  const pv = portfolioValue(g, p);
  return (
    <>
      <Card title="Kesselbacher Börse" icon="trending" sub={isWeekend(g.day) ? "Wochenende: Handel geschlossen." : "Ordergebühr 4,90 €. Gewinne über 1.000 € Sparerpauschbetrag: 26,375 % Abgeltungsteuer."} right={<span className="num font-semibold">{fmtEUR(pv)}</span>}>
        <div className="grid gap-1.5">
          {Object.entries(D.STOCKS).map(([sym, s]) => {
            const m = g.market.stocks[sym];
            const ch = ((m.price - m.prev) / m.prev) * 100;
            const h = p.portfolio[sym];
            return (
              <button key={sym} className="stock" onClick={() => setSel(sym)} id={`stock-${sym}`}>
                <span className="min-w-0">
                  <span className="block font-semibold text-[14px] truncate">{s.name}</span>
                  <span className="block text-[11.5px] text-mute">
                    {sym} · {s.sector}
                    {h ? ` · ${h.qty} Stück` : ""}
                  </span>
                </span>
                <span className="w-20">
                  <Spark data={m.hist.slice(-30)} toneName={m.price >= m.hist[Math.max(0, m.hist.length - 30)] ? "good" : "bad"} h={26} w={80} fill={false} />
                </span>
                <span className="text-right">
                  <span className="block num font-semibold">{fmtEUR(m.price, true)}</span>
                  <span className={`block num text-[12px] ${ch >= 0 ? "text-good" : "text-bad"}`}>
                    {ch >= 0 ? "+" : "−"}
                    {fmtNum(Math.abs(ch), 2)} %
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </Card>
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel ? D.STOCKS[sel].name : ""}>
        {sel && (
          <div className="grid gap-3">
            <Spark data={g.market.stocks[sel].hist} toneName="acc" h={70} w={300} />
            <Row label="Kurs" value={fmtEUR(g.market.stocks[sel].price, true)} mono />
            <Row label="Branche" value={D.STOCKS[sel].sector} />
            <Row label="Dividende p. a." value={`${fmtNum(D.STOCKS[sel].div * 100, 1)} %`} />
            {p.portfolio[sel] && <Row label="Dein Bestand" value={`${p.portfolio[sel].qty} Stück zu Ø ${fmtEUR(p.portfolio[sel].avg, true)}`} />}
            <label className="field" htmlFor="qty">
              <span className="field-label">Stückzahl</span>
              <input id="qty" type="number" min="1" className="input" value={qty} onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
            </label>
            <ActionBtn id="aktie_kaufen" arg={{ sym: sel, qty }} icon="plus" />
            <ActionBtn id="aktie_verkaufen" arg={{ sym: sel, qty }} icon="minus" />
            {p.rank >= 7 && <p className="text-[12px] text-warn">Achtung: Kaufst du Aktien kurz bevor dein Gesetz sie beflügelt, ist das Insiderhandel.</p>}
          </div>
        )}
      </Modal>
    </>
  );
}

function Relations() {
  const { g } = useGame();
  const p = g.player;
  return (
    <>
      <Card title="Partnerschaft" icon="heart">
        {p.partner ? (
          <>
            <div className="flex items-center gap-3 mb-3">
              <Avatar p={{ vorname: p.partner.name.split(" ")[0], nachname: p.partner.name.split(" ")[1] || "", color: "#e07fa0" }} size={44} />
              <div className="min-w-0">
                <b>{p.partner.name}</b>, {p.partner.alter}
                <div className="text-[12.5px] text-mute">
                  {D.PARTNER_JOBS.find((j) => j.id === p.partner.job)?.label} · {p.partner.verheiratet ? "verheiratet" : p.partner.zusammen ? "wohnt bei dir" : "zusammen"} · seit {p.partner.days} Tagen
                </div>
              </div>
            </div>
            <Meter k="beliebtheit" value={p.partner.level} label="Beziehung" sub={D.PARTNER_JOBS.find((j) => j.id === p.partner.job)?.desc} />
            <div className="grid gap-2 mt-3">
              {Object.keys(DATES).map((k) => (
                <ActionBtn key={k} id="partner_date" arg={k} icon="heart" compact />
              ))}
              <ActionBtn id="partner_zusammen" icon="home" />
              {!p.partner.verlobt && !p.partner.verheiratet && <ActionBtn id="partner_antrag" icon="ring" />}
              {p.partner.verlobt && !p.partner.verheiratet && (
                <>
                  <ActionBtn id="hochzeit" arg="klein" icon="ring" />
                  <ActionBtn id="hochzeit" arg="gross" icon="ring" compact />
                </>
              )}
              {p.partner.baby ? <p className="text-[13px] text-good" id="baby-due">Baby unterwegs – Geburtstermin {fmtDay(p.partner.baby.due)}</p> : <ActionBtn id="kinderwunsch" icon="baby" />}
              <ActionBtn id="partner_trennen" icon="x" confirm />
            </div>
          </>
        ) : (
          <>
            <p className="text-[13px] text-mute mb-3">Allein in Kesselbach. Sprich Passanten auf der Straße an (Smalltalk, Flirten, Komplimente, Geschenke) oder nutze die Dating-App ab 18.</p>
            <ActionBtn id="date_app" icon="phone" />
          </>
        )}
      </Card>
      <Contacts />
      {p.kids?.length > 0 && (
        <Card title={`Deine Kinder (${p.kids.length})`} icon="baby">
          <div className="grid gap-2" id="kids-list">
            {p.kids.map((k, i) => (
              <div key={i} className="flex items-center gap-3">
                <Avatar p={{ vorname: k.vorname, nachname: p.nachname, color: k.gender === "w" ? "#e07fa0" : "#79a3f3" }} size={34} />
                <span className="min-w-0 flex-1">
                  <b className="block text-[13.5px]">{k.vorname}</b>
                  <span className="block text-[12px] text-mute">{k.alter} Jahre · {k.gender === "w" ? "Tochter" : "Sohn"}</span>
                </span>
                <span className="w-16">
                  <Bar value={k.rel || 60} toneName="good" h={5} />
                </span>
              </div>
            ))}
          </div>
          <p className="text-[12px] text-mute mt-2">Kinder werden mit dir älter. Später kannst du als eines deiner Kinder weiterspielen (Generationswechsel).</p>
        </Card>
      )}
      <Card title="Familie" icon="home">
        <Meter k="familie" value={p.familie} label="Verhältnis zu den Eltern" sub="Eltern wohnen in Talheim. Gute Beziehung: Unterstützung in Notlagen." />
        <div className="grid gap-2 mt-3">
          <ActionBtn id="familie_besuch" icon="home" />
          <ActionBtn id="familie_anruf" icon="phone" compact />
          <ActionBtn id="familie_geld" icon="wallet" compact />
          {p.kinder > 0 && <ActionBtn id="kind_zeit" icon="smile" />}
        </div>
      </Card>
    </>
  );
}

// Bekanntschaften aus Gesprächen mit Passanten: Dates, Beziehung
function Contacts() {
  const { g } = useGame();
  const p = g.player;
  const list = Object.values(p.contacts || {}).sort((a, b) => b.rel + b.flirt - (a.rel + a.flirt));
  if (!list.length) return null;
  return (
    <Card title={`Bekanntschaften (${list.length})`} icon="users" sub="Aus Gesprächen auf der Straße. Dates heben Sympathie und Flirt.">
      <div className="grid gap-2" id="contacts">
        {list.slice(0, 12).map((c) => (
          <ContactRow key={c.cid} c={c} />
        ))}
      </div>
    </Card>
  );
}
function ContactRow({ c }) {
  const { g } = useGame();
  const [open, setOpen] = useState(false);
  const romantic = canRomance(g.player, c);
  return (
    <div className="job-team-row">
      <button className="flex items-center gap-3 w-full text-left" onClick={() => setOpen((o) => !o)} id={"contact-" + c.cid}>
        <Avatar p={{ vorname: c.vorname, nachname: c.name.split(" ")[1] || "", color: c.gender === "w" ? "#e07fa0" : "#79a3f3" }} size={34} />
        <span className="min-w-0 flex-1">
          <b className="block text-[13.5px]">{c.name}</b>
          <span className="block text-[12px] text-mute">
            {c.alter} · {c.job} · {relWord(c)}
          </span>
        </span>
        <span className="w-20 grid gap-1">
          <Bar value={(c.rel + 100) / 2} toneName="good" h={4} />
          {romantic && <Bar value={c.flirt} toneName="bad" h={4} />}
        </span>
      </button>
      {open && (
        <div className="grid gap-1.5 mt-2">
          {Object.keys(DATE_SPOTS).map((k) => (
            <ActionBtn key={k} id="kontakt_date" arg={[c.cid, k]} icon={romantic ? "heart" : "smile"} compact />
          ))}
          {romantic && !g.player.partner && <ActionBtn id="kontakt_partner" arg={c.cid} icon="heart" compact />}
        </div>
      )}
    </div>
  );
}

function Leisure() {
  const { g } = useGame();
  const p = g.player;
  return (
    <>
      <Card title="Aktivitäten" icon="smile">
        <div className="grid gap-2">
          {Object.keys(D.ACTIVITIES).map((id) => (
            <ActionBtn key={id} id="akt" arg={id} icon={{ joggen: "activity", gym: "zap", kino: "star", kneipe: "users", ehrenamt: "heart", meditation: "smile", freunde: "users", arzt: "heart", wochenende: "globe", urlaub: "globe", therapie: "smile" }[id]} />
          ))}
          <ActionBtn id="gym_abo" icon="zap" compact />
          {!p.therapie && <ActionBtn id="therapie_suchen" icon="phone" />}
          {p.therapie?.status === "wartet" && <p className="text-[12.5px] text-mute">Therapieplatz ab {fmtDay(p.therapie.ab)}.</p>}
        </div>
      </Card>
      <Card title="Hobbys" icon="star" sub="Regelmäßiges Üben bringt Stufen (max. 10) und dauerhafte Boni.">
        <div className="grid gap-2">
          {Object.keys(D.HOBBIES).map((id) => {
            const h = p.hobbies[id];
            return (
              <div key={id}>
                <ActionBtn id="hobby" arg={id} icon="star" />
                {h && (
                  <div className="flex items-center gap-2 px-2 mt-1">
                    <span className="text-[11.5px] text-mute num">Stufe {h.lvl}</span>
                    <Bar value={h.xp} max={4 + h.lvl} h={4} className="flex-1" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      <Card title="Social Media" icon="phone" sub={`${fmtNum(p.followers, 0)} Follower`}>
        <div className="grid gap-2">
          <ActionBtn id="social_post" arg="sachlich" icon="file" compact />
          <ActionBtn id="social_post" arg="emotional" icon="heart" compact />
          <ActionBtn id="social_post" arg="provokant" icon="megaphone" compact desc="50 % Chance auf Viralität – oder Shitstorm." />
        </div>
      </Card>
    </>
  );
}

// Zugangsdaten für den Laptop zu Hause
function LaptopCard() {
  const { g } = useGame();
  const [show, setShow] = useState(false);
  const pw = g.laptop?.password || laptopPassword(g);
  return (
    <Card title="Zugangsdaten Laptop" icon="key" sub="Für E-Mails, Online-Banking, Jobcenter-Portal und Klipp Studio">
      <Row label="Benutzer" value={<span className="num">{laptopUser(g)}</span>} />
      <Row
        label="Passwort"
        value={
          <button className="num underline" onClick={() => setShow((s) => !s)} id="docs-laptop-pw">
            {show ? pw : "•••••••••• (anzeigen)"}
          </button>
        }
      />
      <p className="text-[12px] text-mute">Den Laptop findest du in deiner Wohnung. Passwort nicht weitergeben.</p>
    </Card>
  );
}

function Docs() {
  const { g } = useGame();
  const p = g.player;
  const d = p.docs;
  const rp = rentParts(g, p);
  return (
    <>
      <p className="text-[13px] text-mute px-1">Diese Daten brauchst du für Anträge. Tippe auf das Kopiersymbol, um Werte zu übernehmen.</p>
      <LaptopCard />
      <Card title="Personalausweis" icon="card" accent>
        <Row label="Familienname" value={<Copy text={p.nachname} />} />
        <Row label="Vorname" value={<Copy text={p.vorname} />} />
        <Row label="Geburtsdatum" value={<Copy text={d.geburtsdatum} />} />
        <Row label="Staatsangehörigkeit" value={d.staatsangehoerigkeit} />
        <Row label="Ausweisnummer" value={<Copy text={d.ausweisNr} />} />
      </Card>
      <Card title="Meldebescheinigung" icon="home">
        <Row label="Straße" value={<Copy text={d.strasse} />} />
        <Row label="PLZ und Ort" value={<Copy text={`${d.plz} ${d.ort}`} />} />
        <Row label="Familienstand" value={d.familienstand} />
      </Card>
      <Card title="Steuer-Identifikationsnummer" icon="file">
        <Row label="Steuer-ID" value={<Copy text={fmtSteuerId(d.steuerId)} />} />
        <p className="text-[12px] text-mute">Bundeszentralamt für Steuern. Die letzte Ziffer ist eine Prüfziffer.</p>
      </Card>
      <Card title="Girokonto" icon="wallet">
        <Row label="Bank" value={d.bank} />
        <Row label="Kontoinhaber" value={`${p.vorname} ${p.nachname}`} />
        <Row label="IBAN" value={<Copy text={fmtIBAN(d.iban)} />} />
        <Row label="Aktueller Kontostand" value={fmtEUR(p.money, true)} mono />
      </Card>
      <Card title="Mietvertrag" icon="key">
        {rp.warm ? (
          <>
            <Row label="Vermieter" value={d.vermieter} />
            <Row label="Mietobjekt" value={D.HOUSING[p.housing].name} />
            <Row label="Kaltmiete" value={<Copy text={String(rp.kalt)} />} />
            <Row label="Nebenkosten (inkl. Heizung)" value={<Copy text={String(rp.nk)} />} />
            <Row label="Wohnfläche" value={`${D.HOUSING[p.housing].m2} m²`} />
          </>
        ) : (
          <Empty icon="info">Kein Mietvertrag ({D.WOHNART_LABEL[D.HOUSING[p.housing].wohnart]}).</Empty>
        )}
      </Card>
      {p.bg.az && (
        <Card title="Jobcenter-Akte" icon="file">
          <Row label="Aktenzeichen" value={<Copy text={p.bg.az} />} />
          <Row label="Status" value={p.bg.status} />
        </Card>
      )}
    </>
  );
}
