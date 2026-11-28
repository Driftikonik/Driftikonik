// =====================================================================
//  Schnellreise: Stadtplan von Kesselbach mit allen Zielen.
//  An der Haltestelle per Bus (Ticket 2,90 €), sonst per Taxi.
//  Spieleentwickler: Niyatim
// =====================================================================
import React from "react";
import { Modal, Icon } from "../ui.jsx";
import * as L from "../world/layout.js";
import { travelCost } from "../needs.js";

const euro = (v) => v.toFixed(2).replace(".", ",") + " €";
const pct = (v) => ((v + L.HALF) / (L.HALF * 2)) * 100;

export function TravelMap({ mode, from, stopName, onPick, onClose, onMode }) {
  if (!mode) return null;
  const targets = L.BUILDINGS.filter((b) => !from || Math.hypot(b.x - from.x, b.z - from.z) >= 12);
  return (
    <Modal open onClose={onClose} title={mode === "bus" ? `Bus ab Haltestelle ${stopName || ""}`.trim() : "Schnellreise mit dem Taxi"} wide>
      <div className="travel" id="travel" data-mode={mode}>
        <p className="text-[12.5px] text-mute mb-2">
          {mode === "bus" ? "Der Bus hält überall in Kesselbach – Ticket 2,90 €, etwas langsamer als das Taxi." : "Das Taxi bringt dich von hier direkt ans Ziel. Günstiger geht es mit dem Bus ab einer Haltestelle (gelbes H)."}
          {onMode && mode === "bus" && (
            <button className="text-acc ml-1" onClick={() => onMode("taxi")} id="travel-taxi">
              Lieber Taxi
            </button>
          )}
        </p>
        <div className="travel-grid">
          <div className="travel-map" aria-label="Stadtplan">
            {L.ROADS_Z.map((z) => (
              <span key={"z" + z} className="tm-road" style={{ left: 0, right: 0, top: `calc(${pct(z)}% - 2.5%)`, height: "5%" }} />
            ))}
            {L.ROADS_X.map((r) => (
              <span key={"x" + r.x} className="tm-road" style={{ top: pct(r.from) + "%", height: pct(r.to) - pct(r.from) + "%", left: `calc(${pct(r.x)}% - 2.5%)`, width: "5%" }} />
            ))}
            <span className="tm-lake" style={{ left: pct(L.LAKE.x - L.LAKE.r) + "%", top: pct(L.LAKE.z - L.LAKE.r) + "%", width: (L.LAKE.r / L.HALF) * 100 + "%", height: (L.LAKE.r / L.HALF) * 100 + "%" }} />
            {L.BUS_STOPS.map((s, i) => (
              <span key={"s" + i} className="tm-stop" style={{ left: pct(s.x) + "%", top: pct(s.z) + "%" }}>
                H
              </span>
            ))}
            {targets.map((b) => (
              <button key={b.id} className={`tm-pin ${b.id === "home" ? "home" : ""}`} style={{ left: pct(b.x) + "%", top: pct(b.z) + "%" }} onClick={() => onPick(b.id)} title={b.name} aria-label={b.name} id={"tm-" + b.id}>
                <Icon name={b.id === "home" ? "home" : b.spot ? "tree" : "building"} size={12} />
              </button>
            ))}
            {from && <span className="tm-me" style={{ left: pct(from.x) + "%", top: pct(from.z) + "%" }} />}
          </div>
          <div className="travel-list">
            {targets.map((b) => {
              const c = travelCost(mode, from, b.id);
              return (
                <button key={b.id} className="travel-row" onClick={() => onPick(b.id)} id={"travel-" + b.id}>
                  <span className="min-w-0 flex-1 text-left">
                    <b className="block truncate text-[13px]">{b.name}</b>
                    <span className="block text-[11.5px] text-mute">
                      {c.dist} m · ca. {Math.max(5, Math.round(c.hours * 60))} Min.
                    </span>
                  </span>
                  <span className="num text-[12.5px]">{euro(c.geld)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
