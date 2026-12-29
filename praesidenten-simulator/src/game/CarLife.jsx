// =====================================================================
//  Rund ums Auto (2.3): Tankstelle Kessel-Tank (Tanken, Laden,
//  Waschanlage), Werkstatt im Autohaus (Tuning) und Fahrdienst
//  KesselRide (Taxi). Alle Namen sind frei erfunden.
//  Spieleentwickler: Niyadim
// =====================================================================
import React from "react";
import { fmtEUR } from "../util.js";
import { useGame, Modal, Btn, Icon, Bar, Chip } from "../ui.jsx";
import { useDo } from "./useDo.js";
import { CARS, activeCar } from "../cars.js";
import { tankInfo, refuel, PRICE, WASH, washCar, dirtOf, TUNE, TUNE_COLORS, tuneOf, tuneReq, buyTune, carColor, taxiReq, newRide, rideCancel, consumption, needsFuel } from "../carlife.js";
import * as L from "../world/layout.js";
import { CarArt } from "./Panels.jsx";

const short = (id) => (L.byId[id]?.name || id).replace(/ Kesselbach$/, "");

// Tankanzeige als Balken mit Liter/kWh und Reichweite
export function TankGauge({ car }) {
  const T = tankInfo(car);
  if (!T) return null;
  return (
    <div className="grid gap-1" id="tank-gauge">
      <div className="flex justify-between text-[12.5px]">
        <span>
          <Icon name={T.ev ? "zap" : "fuel"} size={13} /> {T.ev ? "Akku" : "Tank"}: <b className="num">{Math.round(T.frac * 100)} %</b>
        </span>
        <span className="text-mute num">
          {T.liter.toLocaleString("de-DE")} / {T.size} {T.unit} · ca. {T.rangeKm} km
        </span>
      </div>
      <Bar value={T.frac * 100} toneName={T.low ? "bad" : "good"} />
    </div>
  );
}

// Tankstelle: spot = "pump" | "charger" | "wash" | null (wo das Auto gerade steht)
export function StationPanel({ open, onClose, spot = null, onWash }) {
  const { g } = useGame();
  const doIt = useDo();
  if (!open) return null;
  const p = g.player;
  const car = activeCar(p);
  const C = car && CARS[car.model];
  const T = car && tankInfo(car);
  const fuelOk = C && (C.ev ? spot === "charger" : spot === "pump");
  const dirt = car ? dirtOf(car) : 0;
  const price = C?.ev ? PRICE.strom : PRICE.benzin;
  const full = T ? Math.round((1 - T.frac) * T.size * price * 100) / 100 : 0;
  return (
    <Modal open={open} onClose={onClose} title="Tankstelle Kessel-Tank" wide>
      <div className="grid gap-3" id="station">
        <div className="card-flat flex gap-3 items-center flex-wrap text-[12.5px]">
          <span>
            <b>Super E10</b> <span className="num">{PRICE.benzin.toFixed(2).replace(".", ",")} €/l</span>
          </span>
          <span>
            <b>Diesel</b> <span className="num">{(PRICE.benzin - 0.1).toFixed(2).replace(".", ",")} €/l</span>
          </span>
          <span>
            <b>Schnellladen</b> <span className="num">{PRICE.strom.toFixed(2).replace(".", ",")} €/kWh</span>
          </span>
          <span className="text-mute">Shop & Café 24 Stunden geöffnet</span>
        </div>
        {!car ? (
          <p className="text-[13px] text-mute">Du hast noch kein Auto. Im Shop gibt es trotzdem Kaffee und Snacks.</p>
        ) : !needsFuel(C) ? (
          <p className="text-[13px] text-mute">Der {C.name} wird von der Fahrbereitschaft betankt und gepflegt.</p>
        ) : (
          <>
            <div className="card-flat grid gap-2" id="station-fuel">
              <div className="flex items-center gap-2">
                <CarArt model={car.model} color={carColor(car)} size={70} />
                <span className="flex-1 min-w-0">
                  <b className="block text-[14px] truncate">{C.name}</b>
                  <span className="block text-[11.5px] text-mute">
                    Verbrauch {consumption(C).toLocaleString("de-DE")} {C.ev ? "kWh" : "l"}/100 km
                  </span>
                </span>
              </div>
              <TankGauge car={car} />
              {fuelOk ? (
                <div className="flex gap-2 flex-wrap">
                  <Btn small onClick={() => doIt((d) => refuel(d), 1)} disabled={T.frac > 0.99} id="station-full">
                    <Icon name={C.ev ? "zap" : "fuel"} size={14} /> {C.ev ? "Voll laden" : "Volltanken"} · {fmtEUR(full, true)}
                  </Btn>
                  <Btn small kind="ghost" onClick={() => doIt((d) => refuel(d, { amount: 20 }), 1)} disabled={T.frac > 0.99} id="station-20">
                    Für 20 €
                  </Btn>
                </div>
              ) : (
                <p className="text-[12.5px] text-warn" id="station-hint">
                  {C.ev ? "Stell dein E-Auto auf einen grünen Ladeplatz an den Ladesäulen hinter dem Shop." : "Fahr dein Auto unter das Dach direkt neben eine Zapfsäule."}
                </p>
              )}
            </div>
            <div className="card-flat grid gap-2" id="station-wash">
              <b className="text-[14px]">
                <Icon name="drop" size={14} /> Waschanlage
              </b>
              <div className="flex justify-between text-[12.5px]">
                <span>Verschmutzung</span>
                <b className="num">{Math.round(dirt * 100)} %</b>
              </div>
              <Bar value={dirt * 100} toneName={dirt > 0.6 ? "bad" : dirt > 0.3 ? "warn" : "good"} />
              {spot === "wash" ? (
                <div className="flex gap-2 flex-wrap">
                  {Object.entries(WASH).map(([k, W]) => (
                    <Btn key={k} small kind={k === "basis" ? "ghost" : undefined} id={`wash-${k}`} onClick={() => doIt((d) => {
                      const r = washCar(d, k);
                      if (!r.error) onWash?.();
                      return r;
                    }, 1)}>
                      {W.name.replace("Waschstraße ", "")} · {fmtEUR(W.price)}
                    </Btn>
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-mute">Fahr in die Waschhalle (hinten links auf dem Gelände) und halte unter dem Portal.</p>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// Werkstatt im Autohaus: Tuning des aktiven Autos
export function TuningSection() {
  const { g } = useGame();
  const doIt = useDo();
  const car = activeCar(g.player);
  if (!car) return null;
  const C = CARS[car.model];
  const t = tuneOf(car);
  return (
    <div className="card-flat grid gap-2" id="werkstatt">
      <b className="block text-[14px]">
        <Icon name="wrench" size={14} /> Werkstatt & Tuning · {C.name}
      </b>
      {C.lease ? (
        <p className="text-[12.5px] text-mute">Dienst- und Staatsfahrzeuge dürfen nicht verändert werden.</p>
      ) : (
        <div className="grid gap-2">
          {Object.entries(TUNE).map(([k, T]) => {
            if (k === "auspuff" && C.ev) return null;
            const has = k === "folie" ? !!t.folie : k === "felgen" ? !!t.felgen : !!t[k];
            return (
              <div key={k} className="flex items-center gap-2 flex-wrap" id={`tune-${k}`}>
                <span className="flex-1 min-w-[160px]">
                  <b className="block text-[13px]">
                    {T.name} {has && <Chip toneName="good">eingebaut</Chip>}
                  </b>
                  <span className="block text-[11.5px] text-mute">{T.desc}</span>
                </span>
                {k === "folie" ? (
                  <div className="flex gap-1 flex-wrap">
                    {TUNE_COLORS.map((c) => {
                      const ok = tuneReq(g, "folie", c);
                      return <button key={c} className={`swatch sm ${carColor(car) === c ? "on" : ""}`} style={{ background: c }} disabled={ok !== true} title={ok === true ? `${fmtEUR(T.price)}` : ok} onClick={() => doIt((d) => buyTune(d, "folie", c), 1)} aria-label="Folienfarbe" />;
                    })}
                  </div>
                ) : k === "felgen" ? (
                  <div className="flex gap-1 flex-wrap">
                    {Object.entries(T.opts).map(([v, label]) => {
                      const ok = tuneReq(g, "felgen", v);
                      return (
                        <Btn key={v} small kind={t.felgen === v ? undefined : "ghost"} disabled={ok !== true} onClick={() => doIt((d) => buyTune(d, "felgen", v), 1)} id={`tune-felgen-${v}`}>
                          {label}
                        </Btn>
                      );
                    })}
                  </div>
                ) : (
                  <Btn small disabled={tuneReq(g, k) !== true} onClick={() => doIt((d) => buyTune(d, k), 1)} id={`tune-buy-${k}`}>
                    {has ? "Eingebaut" : fmtEUR(T.price)}
                  </Btn>
                )}
              </div>
            );
          })}
          <span className="text-[11.5px] text-mute">Folie und Felgen kosten {fmtEUR(TUNE.folie.price)} bzw. {fmtEUR(TUNE.felgen.price)}. Tuning steigert den Wiederverkaufswert um 30 % des Preises.</span>
        </div>
      )}
    </div>
  );
}

// Fahrdienst KesselRide (Handy-App „Auto“)
export function TaxiSection({ onStart }) {
  const { g, run, toast } = useGame();
  const p = g.player;
  const ok = taxiReq(g);
  const R = p.taxi;
  const S = p.taxiStats;
  return (
    <div className="card-flat grid gap-2" id="taxi">
      <b className="block text-[14px]">
        <Icon name="car" size={14} /> KesselRide · Fahrgäste fahren
      </b>
      <span className="text-[12px] text-mute">Hol Fahrgäste ab und bring sie ans Ziel. Schnell und sicher fahren gibt 5 Sterne und Trinkgeld – Blitzer und Unfälle kosten Sterne.</span>
      {S?.rides > 0 && (
        <span className="text-[12px] num" id="taxi-stats">
          {S.rides} Fahrten · {fmtEUR(S.earned, true)} verdient · Ø {(S.stars / S.rides).toFixed(1).replace(".", ",")} ★
        </span>
      )}
      {R ? (
        <div className="flex items-center gap-2 flex-wrap">
          <Chip toneName="good">{R.stage === "pickup" ? `Abholen: ${R.pax} · ${short(R.from)}` : `Unterwegs mit ${R.pax} → ${short(R.to)}`}</Chip>
          <Btn small kind="ghost" onClick={() => run((d) => toast({ msg: rideCancel(d)?.msg || "Fahrt beendet.", tone: "neutral" }))} id="taxi-cancel">
            Fahrt abbrechen
          </Btn>
        </div>
      ) : (
        <Btn small disabled={ok !== true} onClick={() => run((d) => {
          const r = newRide(d, null, Date.now());
          if (r.error) return toast({ msg: r.error, tone: "neutral" });
          toast({ title: "KesselRide", msg: r.msg + " Das Navi zeigt dir den Weg.", tone: "good", ms: 4800 });
          onStart?.(r.ride);
        })} id="taxi-start">
          Fahrt annehmen
        </Btn>
      )}
      {ok !== true && !R && <span className="text-[11.5px] text-warn">{ok}</span>}
    </div>
  );
}
