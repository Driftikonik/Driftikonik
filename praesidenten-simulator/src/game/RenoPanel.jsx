// =====================================================================
//  Renovierungs-Planer: Gewerke, Wandfarbe, Möbelhaus, Einziehen
//  Spieleentwickler: Niyatim
// =====================================================================
import React from "react";
import { fmtEUR } from "../util.js";
import { useGame, Modal, Btn, Icon, Bar, Chip } from "../ui.jsx";
import { RENO_TASKS, FURNITURE, WALL_COLORS, renoDIY, renoHire, setWallColor, buyFurniture, moveIn, missingForMoveIn, renoProgress } from "../renovation.js";
import { useDo } from "./useDo.js";

export function RenoPanel({ open, focus, onClose }) {
  const ctx = useGame();
  const { g } = ctx;
  const doIt = useDo();
  if (!open) return null;
  const p = g.player;
  const r = p.reno;
  if (!r) return null;
  const diy = async (task) => {
    const T = RENO_TASKS[task];
    const score = await ctx.startMini({ game: T.game, title: T.name, sub: `Lindenweg 7 · ${r.material[task] ? "Material vorhanden" : `Material ${fmtEUR(T.material)}`}` });
    if (score == null) return;
    doIt((d) => renoDIY(d, task, score), T.hours);
  };
  const living = p.housing === "sanierung";
  const miss = missingForMoveIn(p);
  return (
    <Modal open={open} onClose={onClose} title={living ? "Renovierung · Lindenweg 7" : "Eigenheim · Lindenweg 7"} wide>
      <div className="grid gap-3" id="reno-panel">
        <div>
          <div className="flex justify-between text-[13px] mb-1">
            <span className="text-mute">Gesamtfortschritt</span>
            <b className="num">{Math.round(renoProgress(r) * 100)} %</b>
          </div>
          <Bar value={renoProgress(r) * 100} toneName="acc" h={8} />
        </div>
        {living && (
          <div className="grid gap-2">
            {Object.entries(RENO_TASKS).map(([k, T]) => {
              const w = r.workers.find((x) => x.task === k);
              return (
                <div key={k} className={`reno-task ${focus === k ? "on" : ""}`} id={`reno-${k}`}>
                  <div className="flex items-center gap-2">
                    <Icon name={T.icon} size={16} />
                    <b className="flex-1">{T.name}</b>
                    <span className="num text-[13px]">{Math.round(r[k])} %</span>
                  </div>
                  <Bar value={r[k]} toneName={r[k] >= 100 ? "good" : "acc"} h={5} className="my-1.5" />
                  {r[k] >= 100 ? (
                    <Chip toneName="good">Erledigt</Chip>
                  ) : w ? (
                    <Chip toneName="warn">{w.name} arbeitet – fertig am Tag {w.until}</Chip>
                  ) : (
                    <div className="flex gap-1.5 flex-wrap">
                      <Btn small onClick={() => diy(k)} id={`reno-diy-${k}`}>
                        <Icon name="play" size={14} /> Selbst machen ({r.material[k] ? "Material da" : fmtEUR(T.material)}, ⚡{T.energie}, {T.hours} Std.)
                      </Btn>
                      <Btn small kind="ghost" onClick={() => doIt((d) => renoHire(d, k))} id={`reno-hire-${k}`}>
                        Handwerker: {fmtEUR(T.worker.cost)} · {T.worker.days} Tage
                      </Btn>
                    </div>
                  )}
                  <p className="text-[11.5px] text-mute mt-1">{T.tip}</p>
                </div>
              );
            })}
          </div>
        )}
        <div>
          <b className="block text-[14px] mb-1.5">Wandfarbe</b>
          <div className="flex gap-2 flex-wrap">
            {Object.entries(WALL_COLORS).map(([k, [name, hex]]) => (
              <button key={k} className={`swatch ${r.farbe === k ? "on" : ""}`} style={{ background: hex }} title={name} aria-label={name} onClick={() => doIt((d) => setWallColor(d, k))} id={`reno-color-${k}`} />
            ))}
          </div>
        </div>
        <div>
          <b className="block text-[14px] mb-1.5">Möbelhaus Kessel-Wohnen</b>
          <div className="reno-furn">
            {Object.entries(FURNITURE).map(([k, F]) => (
              <button key={k} className={`reno-f ${r.moebel.includes(k) ? "own" : ""}`} disabled={r.moebel.includes(k)} onClick={() => doIt((d) => buyFurniture(d, k))} id={`reno-buy-${k}`}>
                <b>{F.name}</b>
                <span className="num">{r.moebel.includes(k) ? "✓ vorhanden" : fmtEUR(F.price)}</span>
                {F.need && !r.moebel.includes(k) && <span className="text-[10.5px] text-warn">zum Einziehen nötig</span>}
              </button>
            ))}
          </div>
        </div>
        {living && (
          <div className="card-flat">
            {miss.length ? (
              <p className="text-[13px] text-mute">Zum Einziehen fehlt noch: {miss.join(", ")}.</p>
            ) : (
              <p className="text-[13px]">Alles fertig! Zieh jetzt ein.</p>
            )}
            <Btn className="mt-2" disabled={miss.length > 0} onClick={() => doIt((d) => moveIn(d)) && onClose()} id="reno-movein">
              <Icon name="home" /> Einziehen
            </Btn>
          </div>
        )}
      </div>
    </Modal>
  );
}
