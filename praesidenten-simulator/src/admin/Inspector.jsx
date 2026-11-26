// Spieler-Inspektor: alle elf Spieler mit allen (auch geheimen) Werten, live und änderbar.
import React, { useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtNum, fmtDay, fmtDate } from "../util.js";
import { useGame, Avatar } from "../ui.jsx";
import { fullName, rankTitle, person, everyone, wealth } from "../engine.js";
import { ADMIN_FIELDS, adminSet, adminMoney, adminRank, adminBG, adminProbabilities } from "./adminApi.js";
import { NumSlider } from "./controls.jsx";

const BGS = { none: "—", eingereicht: "EINGEREICHT", pruefung: "PRÜFUNG", nachforderung: "NACHFORDERUNG", bewilligt: "BEWILLIGT", abgelehnt: "ABGELEHNT", beendet: "BEENDET", aufgehoben: "AUFGEHOBEN" };

export function Inspector() {
  const { g, run } = useGame();
  const [sel, setSel] = useState("p");
  const all = everyone(g);
  const x = person(g, sel) || g.player;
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
                R{y.rank + 1} {D.RANKS[y.rank].short} · {fmtEUR(y.money)} · S{Math.round(y.stress)} · {BGS[y.bg.status]}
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
          <div className="adm-btnrow mt-2">
            {[100, 1000, 10000, 100000, -1000, -10000].map((v) => (
              <button key={v} className="admin-btn" onClick={() => run((d) => adminMoney(d, x.id, v))}>
                {v > 0 ? "+" : "−"}
                {fmtEUR(Math.abs(v))}
              </button>
            ))}
          </div>
          <NumSlider id={`i-money-${x.id}`} label="Betrag setzen" unit="€" min={-50000} max={2000000} step={100} value={x.money} onCommit={(v) => run((d) => adminSet(d, x.id, "money", v))} />
        </div>

        <div className="admin-card">
          <div className="admin-h">RANG</div>
          <select className="admin-input w-full" id="admin-rank" value={x.rank} onChange={(e) => run((d) => adminRank(d, x.id, Number(e.target.value)))}>
            {D.RANKS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id + 1}. {r.name}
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
              return <NumSlider key={k} id={`adm-${k.replace(":", "-")}`} label={l} min={min} max={max} step={max > 1000 ? 100 : 1} digits={max > 1000 ? 0 : 1} value={v} onCommit={(nv) => run((d) => adminSet(d, x.id, k, nv))} />;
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
          <div className="adm-btnrow mt-2">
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
