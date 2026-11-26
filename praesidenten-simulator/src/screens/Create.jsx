import React, { useState } from "react";
import * as D from "../data.js";
import { pick, fmtEUR } from "../util.js";
import { Btn, Icon, Field, Meter, Chip } from "../ui.jsx";
import { SKINS, HAIRS, TOPS } from "../world/characters.js";
import { AvatarCanvas } from "../world/Backdrop.jsx";

const STYLES = ["Kurz", "Mittel", "Lang"];
function Swatches({ id, label, list, value, onChange }) {
  return (
    <div className="mb-2.5">
      <span className="field-label block mb-1">{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {list.map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={`${label} ${i + 1}`} className={`swatch ${value === c ? "on" : ""}`} style={{ background: c }} onClick={() => onChange(c)} id={`${id}-${i}`} />
        ))}
      </div>
    </div>
  );
}

export function CreateScreen({ onBack, onStart }) {
  const [vorname, setVorname] = useState(pick(D.FIRST));
  const [nachname, setNachname] = useState(pick(D.LAST));
  const [alter, setAlter] = useState(29);
  const [bgId, setBg] = useState("strasse");
  const [diffId, setDiff] = useState("normal");
  const [look, setLook] = useState(() => ({ skin: pick(SKINS), hair: pick(HAIRS), top: pick(TOPS), style: Math.floor(Math.random() * 3) }));
  const upd = (k) => (v) => setLook((l) => ({ ...l, [k]: v }));
  const B = D.BACKGROUNDS[bgId];
  const Df = D.DIFFS[diffId];
  const money = Math.round(B.stats.money < 0 ? B.stats.money * (2 - Df.moneyMul) : B.stats.money * Df.moneyMul + Df.moneyAdd);
  const ok = vorname.trim().length >= 2 && nachname.trim().length >= 2;
  return (
    <div className="create">
      <div className="create-in">
        <div className="flex items-center gap-2 mb-4">
          <button className="icon-btn" onClick={onBack} aria-label="Zurück">
            <Icon name="left" />
          </button>
          <div>
            <p className="eyebrow">Neues Leben</p>
            <h1 className="h1">Charaktererstellung</h1>
          </div>
        </div>

        <section className="card mb-3">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="user" className="text-acc" /> Person
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <Field id="c-vorname" label="Vorname" value={vorname} onChange={setVorname} autoComplete="given-name" />
            <Field id="c-nachname" label="Nachname" value={nachname} onChange={setNachname} autoComplete="family-name" />
          </div>
          <button className="text-[12.5px] text-acc mt-2 inline-flex items-center gap-1" onClick={() => { setVorname(pick(D.FIRST)); setNachname(pick(D.LAST)); }}>
            <Icon name="refresh" size={13} /> Zufälliger Name
          </button>
          <label className="field mt-3" htmlFor="c-alter">
            <span className="field-label">
              Alter: <b className="num text-fg">{alter} Jahre</b>
            </span>
            <input id="c-alter" type="range" min="18" max="65" value={alter} onChange={(e) => setAlter(Number(e.target.value))} className="range" />
            <span className="text-[11.5px] text-mute">{alter < 23 ? "Jung: mehr Gesundheit, weniger Ansehen." : alter > 45 ? "Erfahren: mehr Ansehen und Netzwerk, weniger Gesundheit." : "Ausgewogen."}</span>
          </label>
        </section>

        <section className="card mb-3" id="c-look">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="smile" className="text-acc" /> Aussehen
          </h2>
          <div className="look-grid">
            <AvatarCanvas look={look} name={vorname + nachname} />
            <div className="min-w-0">
              <Swatches id="look-skin" label="Hautton" list={SKINS} value={look.skin} onChange={upd("skin")} />
              <Swatches id="look-hair" label="Haarfarbe" list={HAIRS} value={look.hair} onChange={upd("hair")} />
              <span className="field-label block mb-1">Frisur</span>
              <div className="flex gap-1.5 mb-2.5 flex-wrap">
                {STYLES.map((n, i) => (
                  <button key={n} type="button" className={`chip-btn ${look.style === i ? "on" : ""}`} onClick={() => upd("style")(i)} id={`look-style-${i}`} aria-pressed={look.style === i}>
                    {n}
                  </button>
                ))}
              </div>
              <Swatches id="look-top" label="Kleidung" list={TOPS} value={look.top} onChange={upd("top")} />
            </div>
          </div>
          <p className="text-[12px] text-mute mt-1">Mit jedem Aufstieg ändert sich deine Kleidung: vom Kapuzenpulli bis zur Präsidentenschärpe.</p>
        </section>

        <section className="card mb-3">
          <h2 className="h3 mb-1 flex items-center gap-2">
            <Icon name="home" className="text-acc" /> Herkunft
          </h2>
          <p className="text-[12.5px] text-mute mb-3">Bestimmt Startgeld, Wohnung, Werte und Besonderheiten.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(D.BACKGROUNDS).map(([id, b]) => (
              <button key={id} className={`pick ${bgId === id ? "on" : ""}`} onClick={() => setBg(id)} id={`bg-${id}`}>
                <span className="font-semibold text-[14.5px]">{b.name}</span>
                <span className="text-[12.5px] text-mute leading-snug">{b.desc}</span>
                <span className="flex flex-wrap gap-1 mt-1">
                  <Chip toneName="good">+ {b.perk}</Chip>
                  <Chip toneName="bad">− {b.malus}</Chip>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="card mb-3">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="alert" className="text-acc" /> Start-Schwierigkeit
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(D.DIFFS).map(([id, d]) => (
              <button key={id} className={`pick ${diffId === id ? "on" : ""}`} onClick={() => setDiff(id)} id={`diff-${id}`}>
                <span className="font-semibold">{d.name}</span>
                <span className="text-[12px] text-mute leading-snug">{d.desc}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="card mb-3">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="eye" className="text-acc" /> Vorschau
          </h2>
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-mute text-[13px]">Startkapital</span>
            <span className={`num text-[20px] font-bold ${money < 0 ? "text-bad" : ""}`}>{fmtEUR(money)}</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Meter k="gesundheit" value={B.stats.health} />
            <Meter k="stress" value={B.stats.stress} />
            <Meter k="psyche" value={B.stats.psyche} />
            <Meter k="bildung" value={B.stats.bildung} />
            <Meter k="ansehen" value={B.stats.ansehen} />
            <Meter k="beliebtheit" value={B.stats.beliebtheit} />
            <Meter k="netzwerk" value={B.stats.netzwerk} />
            <Meter k="schufa" value={B.stats.schufa} />
          </div>
          <p className="text-[12.5px] text-mute mt-3">
            Wohnung: <b className="text-fg">{D.HOUSING[B.housing].name}</b>
            {B.kinder ? " · mit Kind" : ""}
          </p>
        </section>
      </div>
      <div className="create-cta">
        <Btn onClick={() => ok && onStart({ vorname: vorname.trim(), nachname: nachname.trim(), alter, bgId, diffId, look })} disabled={!ok} className="w-full" id="btn-start">
          <Icon name="play" /> Leben in Kesselbach beginnen
        </Btn>
        <p className="text-center text-[11.5px] text-mute mt-1.5">Spieleentwickler: {D.DEVELOPER}</p>
      </div>
    </div>
  );
}
