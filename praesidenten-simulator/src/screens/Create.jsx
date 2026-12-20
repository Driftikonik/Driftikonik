import React, { useEffect, useState } from "react";
import * as D from "../data.js";
import { pick, fmtEUR } from "../util.js";
import { Btn, Icon, Field, Meter, Chip, useGame } from "../ui.jsx";
import { SKINS, HAIRS, NATURAL_HAIRS, TOPS } from "../world/characters.js";
import { AvatarCanvas } from "../world/Backdrop.jsx";
import { resolveQuality } from "../world/CityWorld.js";
import { isTouch } from "../world/World3D.jsx";
import { REAL, loadPeople, peopleManifest, faceList, faceTone, ensureAvatar } from "../world/realpeople.js";
import { BIOS, EDU, FAECHER, parseBio, eduN, stageOf, randomBioName } from "../life.js";
import { unlockedJobs, jobTitle } from "../jobs.js";

const STYLES = ["Kurz", "Mittel", "Lang"];
// Hautton des Gesichts für die gebaute Ersatzfigur (falls die echten Menschen nicht laden)
const SKIN_OF = { hell: SKINS[1], mittel: SKINS[3], dunkel: SKINS[4] };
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

// quick („Sofort spielen“): Charaktererstellung mit der Kern-Biografie „Ganz unten, 29“ vorausgefüllt –
// alles lässt sich ändern, ein Tipp auf „Leben starten“ genügt; danach kommt das kurze Tutorial
const QUICK_BIO = BIOS.find((x) => x.id === "unten");
export function CreateScreen({ onBack, onStart, quick = false, replaces = "" }) {
  const [gender, setGender] = useState(() => (Math.random() < 0.5 ? "w" : "m"));
  const [vorname, setVorname] = useState(() => randomBioName(gender));
  const [nachname, setNachname] = useState(pick(D.LAST));
  const [bioId, setBioId] = useState(quick ? QUICK_BIO.id : "geburt");
  const [bioText, setBioText] = useState("");
  const [bioName, setBioName] = useState("");
  const [bioKnown, setBioKnown] = useState(true);
  const [alter, setAlter] = useState(quick ? QUICK_BIO.alter : 0);
  const [edu, setEdu] = useState(quick ? QUICK_BIO.edu : "keine");
  const [fach, setFach] = useState(quick ? QUICK_BIO.fach || "" : "");
  const [bgId, setBg] = useState(quick ? QUICK_BIO.bgId : "kind");
  const [diffId, setDiff] = useState("normal");
  const [look, setLook] = useState(() => ({ skin: pick(SKINS), hair: pick(NATURAL_HAIRS), top: pick(TOPS), style: gender === "w" ? 2 : 0 }));
  const upd = (k) => (v) => setLook((l) => ({ ...l, [k]: v }));
  // Echte Menschen: Gesicht aus Porträtkarten wählen. Die Figuren laden schon hier im
  // Hintergrund (das Spiel startet danach schneller); ohne sie bleiben die Farbfelder.
  const { settings } = useGame() || {};
  const [people, setPeople] = useState(() => (REAL.ready ? "ok" : REAL.failed ? "off" : "laden"));
  const [faces, setFaces] = useState(() => ({ m: faceList("m"), w: faceList("w") }));
  useEffect(() => {
    let alive = true;
    if (typeof location !== "undefined" && location.protocol === "file:") {
      setPeople("off");
      return;
    }
    const q = resolveQuality(settings?.quality || "auto", isTouch());
    peopleManifest("assets/people/").then((m) => {
      if (!alive) return;
      if (!m) setPeople("off");
      else setFaces({ m: faceList("m"), w: faceList("w") });
    });
    loadPeople({ base: "assets/people/", tier: q.name, touch: q.touch })
      .then((ok) => alive && setPeople(ok ? "ok" : "off"))
      .catch(() => alive && setPeople("off"));
    return () => {
      alive = false;
    };
  }, []);
  const faceMode = people !== "off" && faces[gender].length > 0;
  const chooseFace = (n) => {
    setLook((l) => ({ ...l, figur: n, skin: SKIN_OF[faceTone(n)] || l.skin }));
    ensureAvatar(n);
  };
  // Passendes Gesicht zum Geschlecht (beim Start und nach jedem Wechsel)
  useEffect(() => {
    const list = faces[gender];
    if (!list.length || list.includes(look.figur)) return;
    chooseFace(pick(list));
  }, [gender, faces]);
  const child = alter < 18;
  const effBg = child ? "kind" : bgId === "kind" ? "beruf" : bgId;
  const B = D.BACKGROUNDS[effBg];
  const Df = D.DIFFS[diffId];
  const money = child ? (alter >= 6 ? 5 * Math.min(alter, 12) : 0) : Math.round(B.stats.money < 0 ? B.stats.money * (2 - Df.moneyMul) : B.stats.money * Df.moneyMul + Df.moneyAdd);
  // Eigene Biografie mit unbekanntem Vornamen: erst Geschlecht wählen (sonst zufällig, z. B. „Omar“ als Bürgermeisterin)
  const genderOpen = bioId === "custom" && !!bioName && !bioKnown;
  const ok = vorname.trim().length >= 2 && nachname.trim().length >= 2 && !genderOpen;
  const jobs = unlockedJobs({ alter, edu: { level: edu, fach: fach || null } }).slice(0, 10);
  const stage = stageOf(alter);
  // Geschlecht wechseln: Frisur und (wenn noch nicht geändert) Vorname passen sich an
  const pickGender = (gd) => {
    setGender(gd);
    setBioKnown(true);
    setLook((l) => ({ ...l, style: gd === "w" ? 2 : 0 }));
    // Eigene Biografie mit Namen im Text: der Name bleibt, nur das Geschlecht ändert sich
    if (bioId === "geburt" || (bioId === "custom" && !parseBio(bioText).vorname)) setVorname(randomBioName(gd));
  };
  // Biografie wählen: Name, Alter, Abschluss, Fach und Herkunft übernehmen
  const chooseBio = (b) => {
    setBioId(b.id);
    if (b.vorname) setVorname(b.vorname);
    else setVorname(randomBioName(b.gender || gender));
    if (b.nachname) setNachname(b.nachname);
    if (b.gender) {
      setGender(b.gender);
      setLook((l) => ({ ...l, style: b.gender === "w" ? 2 : 0 }));
    }
    setAlter(b.alter);
    setEdu(b.edu);
    setFach(b.fach || "");
    setBg(b.bgId);
  };
  // Eigene Biografie: Text auswerten (Name, Alter, Abschluss, Fach, Geschlecht)
  const applyText = (t) => {
    setBioText(t);
    setBioId("custom");
    const r = parseBio(t);
    // Geschlecht offen (unbekannter Vorname, kein „er/sie“): nachfragen statt Zufall übernehmen
    const neuerName = r.vorname !== bioName;
    if (neuerName) setBioKnown(!!r.gender);
    else if (r.gender) setBioKnown(true);
    setBioName(r.vorname || "");
    if (r.vorname) setVorname(r.vorname);
    if (r.nachname) setNachname(r.nachname);
    // Aus dem Vornamen erkannt: nur beim neuen Namen übernehmen, damit eine eigene Wahl beim Weitertippen bleibt
    if (r.gender && (r.genderVon !== "name" || neuerName)) {
      setGender(r.gender);
      setLook((l) => ({ ...l, style: r.gender === "w" ? 2 : 0 }));
    }
    if (r.alter != null) setAlter(r.alter);
    if (r.edu) setEdu(r.edu);
    if (r.fach) setFach(r.fach);
    const a = r.alter ?? alter;
    setBg(a < 18 ? "kind" : eduN(r.edu || edu) >= 5 ? "beruf" : "student");
  };
  const start = () =>
    ok &&
    onStart({ vorname: vorname.trim(), nachname: nachname.trim(), alter, bgId: effBg, diffId, look: faceMode ? { ...look } : { ...look, figur: undefined }, gender, edu, fach: fach || null, bio: bioId === "custom" ? bioText : BIOS.find((b) => b.id === bioId)?.text || "", quick });
  return (
    <div className="create">
      <div className="create-in">
        <div className="flex items-center gap-2 mb-4">
          <button className="icon-btn" onClick={onBack} aria-label="Zurück">
            <Icon name="left" />
          </button>
          <div>
            <p className="eyebrow">{quick ? "Sofort spielen" : "Neues Leben"}</p>
            <h1 className="h1">Charaktererstellung</h1>
          </div>
        </div>
        {quick && (
          <p className="create-quick-hint mb-3" id="create-quick-hint">
            Deine Figur ist fertig: <b>Ganz unten, {QUICK_BIO.alter} Jahre</b> – vom Bürgergeld bis ins Präsidialamt. Passe Name, Aussehen oder Biografie an oder tippe unten direkt auf „Leben starten“.
          </p>
        )}
        {replaces && (
          <p className="create-quick-hint create-replace-hint mb-3" id="create-replace-hint">
            Achtung: „Leben starten“ ersetzt deinen Spielstand <b>{replaces}</b>. Sichere ihn vorher im Hauptmenü unter „Sichern &amp; Laden“, wenn du ihn behalten willst – „Zurück“ lässt ihn unverändert.
          </p>
        )}

        <section className="card mb-3">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="user" className="text-acc" /> Wer bist du?
          </h2>
          <div className="seg mb-3" role="radiogroup" aria-label="Geschlecht">
            {[["m", "Männlich"], ["w", "Weiblich"]].map(([k, n]) => (
              <button key={k} type="button" role="radio" aria-checked={gender === k} className={`seg-item ${gender === k ? "on" : ""}`} onClick={() => pickGender(k)} id={`gender-${k}`}>
                {n}
              </button>
            ))}
          </div>
          <p className="text-[12px] text-mute mb-3">Passt Körperbau, Kleidung, Frisur, Porträt und die deutsche Vorlesestimme an.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field id="c-vorname" label="Vorname" value={vorname} onChange={setVorname} autoComplete="given-name" />
            <Field id="c-nachname" label="Nachname" value={nachname} onChange={setNachname} autoComplete="family-name" />
          </div>
          <button className="text-[12.5px] text-acc mt-2 inline-flex items-center gap-1" onClick={() => { setVorname(randomBioName(gender)); setNachname(pick(D.LAST)); }}>
            <Icon name="refresh" size={13} /> Zufälliger Name
          </button>
        </section>

        <section className="card mb-3" id="c-bio">
          <h2 className="h3 mb-1 flex items-center gap-2">
            <Icon name="book" className="text-acc" /> Wie beginnt dein Leben?
          </h2>
          <p className="text-[12.5px] text-mute mb-3">Klassisch bei 0 Jahren starten oder mit einer Biografie direkt im passenden Alter, mit Abschluss und freigeschalteten Berufen.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {BIOS.map((b) => (
              <button key={b.id} className={`pick ${bioId === b.id ? "on" : ""}`} onClick={() => chooseBio(b)} id={`bio-${b.id}`}>
                <span className="font-semibold text-[14.5px]">{b.name}</span>
                <span className="text-[12.5px] text-mute leading-snug">{b.text}</span>
                <span className="flex flex-wrap gap-1 mt-1">
                  <Chip toneName="mute">{b.alter} Jahre</Chip>
                  {b.edu !== "keine" && <Chip toneName="good">{EDU[b.edu].name}{b.fach ? " · " + FAECHER[b.fach] : ""}</Chip>}
                </span>
              </button>
            ))}
            <div className={`pick ${bioId === "custom" ? "on" : ""}`} id="bio-custom">
              <span className="font-semibold text-[14.5px]">Eigene Biografie</span>
              <span className="text-[12px] text-mute leading-snug">Beispiel: „Lea Koch, 29 Jahre alt, war auf der Hochschule, hat Psychologie-Abschluss“</span>
              <textarea id="bio-text" className="input mt-1.5" rows={2} value={bioText} placeholder="Name, Alter, Schule/Ausbildung/Studium …" onChange={(e) => applyText(e.target.value)} />
              {bioId === "custom" && bioName && (
                <span className="text-[12px] leading-snug mt-1.5 flex flex-wrap items-center gap-1.5" id="bio-gender">
                  {bioKnown ? (
                    <span className="text-mute">Erkannt: {bioName} · {gender === "w" ? "weiblich" : "männlich"} (oben änderbar)</span>
                  ) : (
                    <>
                      <span className="text-warn">Geschlecht von „{bioName}“ nicht erkannt – bitte wählen:</span>
                      {[["m", "Männlich"], ["w", "Weiblich"]].map(([k, n]) => (
                        <button key={k} type="button" className="chip-btn" onClick={() => pickGender(k)} id={`bio-gender-${k}`}>
                          {n}
                        </button>
                      ))}
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
          <div className="grid gap-3 mt-3 sm:grid-cols-3">
            <label className="field" htmlFor="c-alter">
              <span className="field-label">
                Alter: <b className="num text-fg">{alter} Jahre</b> · {stage.name}
              </span>
              <input id="c-alter" type="range" min="0" max="90" value={alter} onChange={(e) => { setAlter(Number(e.target.value)); if (bioId !== "custom") setBioId("custom"); }} className="range" />
            </label>
            <label className="field" htmlFor="c-edu">
              <span className="field-label">Abschluss</span>
              <select id="c-edu" className="input" value={edu} onChange={(e) => setEdu(e.target.value)}>
                {Object.entries(EDU).map(([k, v]) => (
                  <option key={k} value={k}>{v.name}</option>
                ))}
              </select>
            </label>
            <label className="field" htmlFor="c-fach">
              <span className="field-label">Fach / Beruf</span>
              <select id="c-fach" className="input" value={fach} onChange={(e) => setFach(e.target.value)}>
                <option value="">— keins —</option>
                {Object.entries(FAECHER).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="card mb-3" id="c-look">
          <h2 className="h3 mb-3 flex items-center gap-2">
            <Icon name="smile" className="text-acc" /> Aussehen
          </h2>
          <div className="look-grid">
            <div className="min-w-0">
              <AvatarCanvas look={{ ...look, gender, alter: faceMode && alter < 14 ? 25 : Math.max(alter, 4) }} name={vorname + nachname} />
              {faceMode && people === "laden" && <p className="text-[11.5px] text-mute mt-1 text-center" id="look-loading">Echte 3D-Figur lädt …</p>}
            </div>
            {faceMode ? (
              <div className="min-w-0" id="look-faces">
                <span className="field-label block mb-1">Gesicht</span>
                <div className="face-grid" role="radiogroup" aria-label="Gesicht">
                  {faces[gender].map((n, i) => (
                    <button key={n} type="button" role="radio" aria-checked={look.figur === n} aria-label={`Gesicht ${i + 1}`} className={`face-card ${look.figur === n ? "on" : ""}`} onClick={() => chooseFace(n)} id={`face-${i}`}>
                      <img src={`assets/people/bild_${n}.jpg`} alt="" loading="lazy" draggable="false" />
                    </button>
                  ))}
                </div>
                <button type="button" className="text-[12.5px] text-acc mt-2 inline-flex items-center gap-1" id="face-random" onClick={() => chooseFace(pick(faces[gender].filter((n) => n !== look.figur)) || faces[gender][0])}>
                  <Icon name="refresh" size={13} /> Zufälliges Gesicht
                </button>
                <p className="text-[12px] text-mute mt-1.5 leading-snug">
                  {alter < 14
                    ? `Vorschau: so siehst du als ${gender === "w" ? "Erwachsene" : "Erwachsener"} aus. Als Kind spielst du mit einem Kinderkörper im passenden Hautton – dein Gesicht trägst du ab 14.`
                    : "Haare und Gesicht gehören zur Figur. Zum Drehen über die Vorschau wischen."}
                </p>
              </div>
            ) : (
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
            )}
          </div>
          <p className="text-[12px] text-mute mt-1">Mit jedem Aufstieg ändert sich deine Kleidung: vom Kapuzenpulli bis zur Präsidentenschärpe.</p>
        </section>

        {!child && <section className="card mb-3">
          <h2 className="h3 mb-1 flex items-center gap-2">
            <Icon name="home" className="text-acc" /> Herkunft
          </h2>
          <p className="text-[12.5px] text-mute mb-3">Bestimmt Startgeld, Wohnung, Werte und Besonderheiten.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(D.BACKGROUNDS).filter(([id]) => id !== "kind").map(([id, b]) => (
              <button key={id} className={`pick ${effBg === id ? "on" : ""}`} onClick={() => setBg(id)} id={`bg-${id}`}>
                <span className="font-semibold text-[14.5px]">{b.name}</span>
                <span className="text-[12.5px] text-mute leading-snug">{b.desc}</span>
                <span className="flex flex-wrap gap-1 mt-1">
                  <Chip toneName="good">+ {b.perk}</Chip>
                  <Chip toneName="bad">− {b.malus}</Chip>
                </span>
              </button>
            ))}
          </div>
        </section>}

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
            {B.kinder && !child ? " · mit Kind" : ""} · Alter <b className="text-fg num">{alter}</b> · <b className="text-fg">{EDU[edu].name}{fach ? " " + FAECHER[fach] : ""}</b>
          </p>
          <div className="mt-2" id="c-jobs">
            <span className="field-label block mb-1">{child ? "Berufe später (ab 16/18 Jahren)" : `Sofort freigeschaltete Berufe (${unlockedJobs({ alter, edu: { level: edu, fach: fach || null } }).length})`}</span>
            <div className="flex flex-wrap gap-1">
              {child ? <Chip toneName="mute">Erst Kita, Schule und Abschluss</Chip> : jobs.map((j) => <Chip key={j.id} toneName={j.faecher && j.faecher.includes(fach) ? "good" : "mute"}>{jobTitle(j, gender)}</Chip>)}
            </div>
          </div>
        </section>
      </div>
      <div className="create-cta">
        <Btn onClick={start} disabled={!ok} className="w-full" id="btn-start">
          <Icon name="play" /> Leben starten {alter === 0 ? "(Geburt)" : `mit ${alter} Jahren`}
        </Btn>
        {genderOpen && <p className="text-center text-[11.5px] text-warn mt-1.5">Bitte bei „Eigene Biografie“ wählen, ob {bioName} männlich oder weiblich ist.</p>}
        <p className="text-center text-[11.5px] text-mute mt-1.5">Spieleentwickler: {D.DEVELOPER}</p>
      </div>
    </div>
  );
}
