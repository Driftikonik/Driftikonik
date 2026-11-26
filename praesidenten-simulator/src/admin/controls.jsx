// Bedienelemente der Admin-Konsole
import React, { useEffect, useState } from "react";
import { Icon } from "../ui.jsx";
import { clamp, num } from "../util.js";

const plain = (v, digits) => {
  if (!Number.isFinite(v)) return "";
  const f = Math.pow(10, digits);
  return String(Math.round(v * f) / f).replace(".", ",");
};

// Schieberegler + Zahlenfeld. Zahl wird mit Enter oder beim Verlassen des Feldes übernommen.
export function NumSlider({ id, label, value, min, max, step = 1, digits = 0, unit, onCommit, locked, onLock, hint }) {
  const [txt, setTxt] = useState(plain(value, digits));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setTxt(plain(value, digits));
  }, [value, focus, digits]);
  const commit = (raw) => {
    const v = num(raw);
    if (Number.isFinite(v) && String(raw).trim() !== "") onCommit(v);
    else setTxt(plain(value, digits));
  };
  return (
    <div className={`ctl ${locked ? "ctl-locked" : ""}`}>
      <div className="ctl-head">
        <label htmlFor={id} className="ctl-l">
          {label}
        </label>
        <span className="ctl-val">
          <input
            id={id + "-num"}
            className="ctl-num"
            type="text"
            inputMode="decimal"
            aria-label={`${label} als Zahl`}
            value={txt}
            onFocus={() => setFocus(true)}
            onChange={(e) => setTxt(e.target.value)}
            onBlur={(e) => {
              setFocus(false);
              commit(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commit(e.currentTarget.value);
                e.currentTarget.blur();
              }
            }}
          />
          {unit && <span className="ctl-u">{unit}</span>}
          {onLock && (
            <button type="button" className={`ctl-lock ${locked ? "on" : ""}`} aria-pressed={!!locked} onClick={onLock} title={locked ? "Fixiert – klicken zum Lösen" : "Wert fixieren (bleibt jeden Tag gleich)"} id={id + "-lock"}>
              <Icon name="lock" size={13} />
            </button>
          )}
        </span>
      </div>
      <input id={id} type="range" className="ctl-range" min={min} max={max} step={step} value={clamp(value, min, max)} onChange={(e) => onCommit(Number(e.target.value))} />
      {hint && <div className="ctl-hint">{hint}</div>}
    </div>
  );
}

export function Section({ title, children, right, id }) {
  return (
    <section className="adm-sec" id={id}>
      <header className="adm-sec-h">
        <span>{title}</span>
        {right}
      </header>
      {children}
    </section>
  );
}
