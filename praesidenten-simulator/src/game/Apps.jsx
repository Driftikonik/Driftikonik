// =====================================================================
//  Handy-Apps: Netzwerk (Kontakte), Garage, Familie & Dynastie
//  Spieleentwickler: Niyadim
// =====================================================================
import React from "react";
import * as D from "../data.js";
import { fmtEUR, fmtDay } from "../util.js";
import { useGame, Card, Btn, Icon, Bar, Chip, Empty } from "../ui.jsx";
import { useDo } from "./useDo.js";
import { ensureNetwork, CONTACT_TYPES, MEETINGS, meet, stockTip, donation, coverUp, scandalTargets } from "../network.js";
import { CARS, garage, setActiveCar } from "../cars.js";
import { CarArt } from "./Panels.jsx";
import { TankGauge, TaxiSection } from "./CarLife.jsx";
import { carColor, dirtOf, banned } from "../carlife.js";
import { heirs, estateOf, inheritanceTax } from "../dynasty.js";
import { renoProgress, isReno } from "../renovation.js";

export function NetworkApp() {
  const { g } = useGame();
  const doIt = useDo();
  const N = g.network || ensureNetwork(structuredClone(g));
  const p = g.player;
  const scandal = scandalTargets(g)[0];
  const init = () => doIt((d) => (ensureNetwork(d), { msg: "Adressbuch angelegt.", tone: "neutral" }), 0, true);
  if (!g.network) {
    return (
      <div className="stack">
        <Card title="Dein Netzwerk" icon="share" accent>
          <p className="text-[13px] text-mute mb-2">Journalisten, Richter, Unternehmer. Wer die richtigen Leute kennt, bekommt Tipps, Spenden – oder Hilfe, wenn es brennt.</p>
          <Btn onClick={init} id="net-init">
            <Icon name="users" /> Kontakte öffnen
          </Btn>
        </Card>
      </div>
    );
  }
  return (
    <div className="stack" id="net-app">
      <Card title="Lage" icon="shield">
        <div className="flex justify-between text-[13px]">
          <span className="text-mute">Verdacht der Behörden</span>
          <b className="num">{Math.round(p.hidden.verdacht)}</b>
        </div>
        <Bar value={p.hidden.verdacht} toneName={p.hidden.verdacht > 50 ? "bad" : "warn"} h={5} className="my-1" />
        {scandal ? <p className="text-[12.5px] text-bad">Offener Skandal: „{scandal.title}“ – Presse oder Justiz könnten helfen.</p> : <p className="text-[12px] text-mute">Kein offener Skandal.</p>}
      </Card>
      {Object.entries(CONTACT_TYPES).map(([type, T]) => (
        <Card key={type} title={T.name} icon={T.icon}>
          <div className="grid gap-2">
            {N.contacts
              .filter((c) => c.type === type)
              .map((c) => (
                <div key={c.id} className="net-c" id={`net-${c.name.split(" ").pop().toLowerCase()}`}>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 min-w-0">
                      <b className="block text-[13.5px] truncate">{c.name}</b>
                      <span className="block text-[11.5px] text-mute truncate">
                        {c.org} · {c.desc}
                      </span>
                    </span>
                    <span className="num text-[12px]">{Math.round(c.rel)}</span>
                  </div>
                  <Bar value={c.rel} toneName={c.rel >= 60 ? "good" : c.rel >= 40 ? "acc" : "mute"} h={4} className="my-1" />
                  <div className="flex gap-1.5 flex-wrap">
                    {Object.entries(MEETINGS).map(([k, M]) => (
                      <Btn key={k} small kind="ghost" disabled={c.last === g.day || (M.minRank && p.rank < M.minRank)} onClick={() => doIt((d) => meet(d, c.id, k))} id={`net-meet-${k}-${c.name.split(" ").pop().toLowerCase()}`}>
                        {M.name}
                        {M.cost ? ` ${fmtEUR(M.cost)}` : ""}
                      </Btn>
                    ))}
                    {type === "unternehmer" && (
                      <>
                        <Btn small kind="ghost" disabled={c.rel < 45} onClick={() => doIt((d) => stockTip(d, c.id))}>
                          Aktientipp (45)
                        </Btn>
                        <Btn small kind="ghost" disabled={c.rel < 40 || !p.party} onClick={() => doIt((d) => donation(d, c.id, "offiziell"))}>
                          Parteispende (40)
                        </Btn>
                        <Btn small kind="ghost" disabled={c.rel < 40 || !p.party} onClick={() => doIt((d) => donation(d, c.id, "verdeckt"))}>
                          Bar, verdeckt
                        </Btn>
                      </>
                    )}
                    {type !== "unternehmer" && (
                      <Btn small kind="ghost" disabled={c.rel < (type === "journalist" ? 60 : 65)} onClick={() => doIt((d) => coverUp(d, c.id))}>
                        Skandal vertuschen ({type === "journalist" ? 60 : 65})
                      </Btn>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </Card>
      ))}
      {N.log.length > 0 && (
        <Card title="Notizbuch" icon="book">
          <div className="grid gap-1">
            {N.log.slice(0, 12).map((l, i) => (
              <p key={i} className={`text-[12.5px] ${l.tone === "bad" ? "text-bad" : l.tone === "good" ? "" : "text-mute"}`}>
                {fmtDay(l.day)} · {l.text}
              </p>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

export function GarageApp() {
  const ctx = useGame();
  const { g } = ctx;
  const doIt = useDo();
  const p = g.player;
  const list = garage(p);
  return (
    <div className="stack">
      <Card title="Garage" icon="car" accent>
        {list.length === 0 ? (
          <Empty icon="car">Noch kein Auto. Das Autohaus Kesselbach liegt am Park (Südosten der Stadt).</Empty>
        ) : (
          <div className="grid gap-2">
            {list.map((c) => (
              <div key={c.id} className="flex items-center gap-2 flex-wrap">
                <CarArt model={c.model} color={carColor(c)} size={80} />
                <span className="flex-1 min-w-0">
                  <b className="block text-[13.5px]">{CARS[c.model].name}</b>
                  <span className="block text-[11.5px] text-mute num">
                    {Math.round(c.km * 10)} km · {CARS[c.model].perDay ? `${fmtEUR(CARS[c.model].perDay * 30)}/Monat Steuer+Versicherung` : "Kosten trägt der Staat"}
                    {dirtOf(c) > 0.3 ? ` · ${dirtOf(c) > 0.6 ? "sehr schmutzig" : "schmutzig"}` : ""}
                  </span>
                </span>
                {p.carActive === c.id ? <Chip toneName="good">vor dem Haus</Chip> : <Btn small kind="ghost" onClick={() => doIt((d) => setActiveCar(d, c.id))}>Vor dem Haus parken</Btn>}
                {p.carActive === c.id && (
                  <div className="w-full">
                    <TankGauge car={c} />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <Btn className="mt-2" small onClick={() => ctx.openAutohaus?.()} id="btn-autohaus">
          <Icon name="car" size={14} /> Autohaus öffnen
        </Btn>
        {(p.punkte > 0 || banned(g) || p.flags?.blitz > 0) && (
          <div className="text-[12px] mt-2" id="car-punkte">
            <b>Fahreignungsregister:</b> {p.punkte || 0} von 8 Punkten
            {p.flags?.blitz ? ` · ${p.flags.blitz}× geblitzt` : ""}
            {banned(g) ? <span className="text-bad"> · Fahrverbot bis {fmtDay(p.fahrverbot)}</span> : ""}
          </div>
        )}
      </Card>
      {list.length > 0 && <TaxiSection onStart={() => ctx.closePhone?.()} />}
    </div>
  );
}

export function FamilyApp() {
  const ctx = useGame();
  const { g } = ctx;
  const p = g.player;
  const d = p.dynasty || { gen: 1, ancestors: [] };
  const list = heirs(structuredClone(g));
  const estate = estateOf(g);
  const tax = inheritanceTax(g, estate, list[0]?.child);
  return (
    <div className="stack">
      <Card title={`Familie ${p.nachname} · Generation ${d.gen}`} icon="crown" accent>
        <p className="text-[13px] text-mute mb-2">
          {p.vorname} ist {p.alter} Jahre alt. {p.kinder ? `${p.kinder} Kind${p.kinder > 1 ? "er" : ""}.` : "Keine Kinder – das Erbe ginge an Neffe oder Nichte."}
        </p>
        <div className="grid gap-1 text-[13px]">
          <div className="flex justify-between"><span className="text-mute">Nachlass heute</span><b className="num">{fmtEUR(estate)}</b></div>
          <div className="flex justify-between"><span className="text-mute">Erbschaftsteuer ({tax.rate} %)</span><b className="num">{fmtEUR(tax.tax)}</b></div>
          {isReno(p) && <div className="flex justify-between"><span className="text-mute">Haus Lindenweg 7</span><b className="num">{Math.round(renoProgress(p.reno) * 100)} % saniert</b></div>}
          <div className="flex justify-between"><span className="text-mute">Autos</span><b className="num">{garage(p).length}</b></div>
        </div>
        <p className="text-[12px] text-mute mt-2">Ab 67 kannst du in Rente gehen. Nach einer Abwahl oder einem Urteil darf die nächste Generation übernehmen – oder jetzt freiwillig.</p>
        <Btn className="mt-2" onClick={() => ctx.openDynasty?.({ reason: "freiwillig", title: "Generationswechsel", text: "Du übergibst dein Lebenswerk freiwillig. Die Geschichte springt in die Zukunft." })} id="btn-dynasty">
          <Icon name="crown" /> Generationswechsel
        </Btn>
      </Card>
      {d.ancestors?.length > 0 && (
        <Card title="Stammbaum" icon="tree">
          {d.ancestors.map((a, i) => (
            <div key={i} className="flex justify-between text-[13px] py-1">
              <span>
                {a.name} <span className="text-mute">({a.alter} J.)</span>
              </span>
              <span className="text-mute">{a.title}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
