import React, { useEffect, useMemo, useState } from "react";
import * as D from "../data.js";
import { fmtEUR, fmtDate, fmtIBAN, fmtSteuerId } from "../util.js";
import { useGame, Icon, Btn, Field, Copy, Row, Chip } from "../ui.jsx";
import { validateBG, submitBG, lawActive, rentParts, bgRequiredDocs, bgDuration, portfolioValue, propsValue, bgIncome } from "../engine.js";

const STEPS = ["Persönliche Daten", "Anlage KdU", "Anlage VM", "Anlage EK & Konto", "Nachweise & Unterschrift"];
const EMPTY = {
  nachname: "", vorname: "", geburtsdatum: "", strasse: "", plz: "", ort: "", familienstand: "", staatsangehoerigkeit: "", steuerId: "",
  wohnart: "", kaltmiete: "", nebenkosten: "", wohnflaeche: "", kontostand: "", vermoegen: "", kfz: false, einkommen: "", iban: "", kontoinhaber: "",
  anl_ausweis: false, anl_mietvertrag: false, anl_nk: false, anl_kontoauszuege: false, anl_einkommen: false, anl_lebenslauf: false,
  erwerbsfaehig: false, wahrheit: false, ortDatum: "", unterschrift: "",
};

// Entwurf: Was man schon eingetragen hat, bleibt beim Schließen erhalten (Bericht V-05).
// Nur im Browser dieses Geräts, gebunden an die Figur; nach dem Einreichen wird er gelöscht.
const DRAFT_KEY = "praesim-bg-entwurf";
const draftId = (p) => `${p.vorname}|${p.nachname}|${p.docs?.geburtsdatum || ""}`;
function loadDraft(p) {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    return d && d.id === draftId(p) && d.f && typeof d.f === "object" ? d.f : null;
  } catch {
    return null;
  }
}
function saveDraft(p, f) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ id: draftId(p), f }));
  } catch {}
}
function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {}
}

export function BgForm({ onClose }) {
  const { g, run, toast, sfx } = useGame();
  const p = g.player;
  const b = p.bg;
  const correction = b.status === "nachforderung" && !b.routine && b.form;
  const [f, setF] = useState(() => ({ ...EMPTY, ...(correction ? b.form : loadDraft(p) || {}) }));
  const [step, setStep] = useState(0);
  const [docs, setDocs] = useState(false);
  const [err, setErr] = useState(null);
  const [errField, setErrField] = useState(null);
  useEffect(() => {
    if (!correction) saveDraft(p, f);
  }, [f]);
  const digital = lawActive(g, "digital");
  const live = useMemo(() => (digital ? validateBG(g, p, f, true).errors : []), [f, digital]);
  const known = correction ? b.errors : [];
  const errFor = (k) => (k === errField ? err : null) || (live.find((e) => e.field === k) || known.find((e) => e.field === k))?.msg;
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const req = bgRequiredDocs(g, p, f);
  const rp = rentParts(g, p);

  const submit = () => {
    const r = run((d) => submitBG(d, f));
    if (r?.error) {
      setErr(r.error);
      sfx("fail");
    } else if (r?.fatal) {
      setErr(r.fatal);
      setErrField(r.field || null);
      sfx("fail");
    } else {
      clearDraft();
      toast({ title: correction ? "Korrektur eingereicht" : "Antrag eingereicht", msg: r.msg, tone: r.tone });
      sfx(r.tone === "bad" ? "fail" : "success");
      onClose();
    }
  };

  const Check = ({ k, label, required }) => (
    <label className={`check ${errFor(k) ? "check-err" : ""}`} htmlFor={"bg-" + k}>
      <input id={"bg-" + k} type="checkbox" checked={!!f[k]} onChange={(e) => set(k)(e.target.checked)} />
      <span>
        {label}
        {required && <span className="text-warn"> *</span>}
      </span>
    </label>
  );

  return (
    <div className="sheet-full" role="dialog" aria-modal="true" aria-label="Bürgergeld-Antrag">
      <div className="sheet-top">
        <button className="icon-btn" onClick={onClose} aria-label="Schließen">
          <Icon name="x" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] text-mute uppercase tracking-wider">Jobcenter Kesselbach · {digital ? "Online-Antrag" : "Papierantrag"}</div>
          <div className="font-semibold truncate">{correction ? "Antrag korrigieren" : "Antrag auf Bürgergeld (SGB II)"}</div>
        </div>
        <Btn small kind={docs ? "primary" : "ghost"} onClick={() => setDocs(!docs)} id="btn-docs">
          <Icon name="file" size={14} /> Unterlagen
        </Btn>
      </div>
      <div className="form-progress">
        {STEPS.map((s, i) => (
          <button key={s} className={`fp ${i === step ? "on" : i < step ? "done" : ""}`} onClick={() => setStep(i)} aria-label={s}>
            <span />
          </button>
        ))}
      </div>
      <div className="sheet-body">
        <div className={`form-layout ${docs ? "with-docs" : ""}`}>
          <div className="form-main">
            {correction && step === 0 && (
              <div className="note note-warn mb-3">
                <b>Mitwirkungsaufforderung:</b>
                <ul className="list-disc pl-5 mt-1">
                  {b.errors.map((e, i) => (
                    <li key={i}>
                      Ziffer {e.ziffer}: {e.msg}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {digital && <div className="note note-good mb-3">Digitale Verwaltung: Fehler werden schon beim Ausfüllen angezeigt.</div>}
            <h2 className="h2 mb-1">
              {step + 1}. {STEPS[step]}
            </h2>
            <p className="text-[12.5px] text-mute mb-3">
              {["Angaben wie im Personalausweis und in der Meldebescheinigung.", "Kosten der Unterkunft und Heizung laut Mietvertrag.", "Alle Konten, Depots und Wertgegenstände. Falsche Angaben werden beim Datenabgleich entdeckt.", "Einkommen im laufenden Monat und Bankverbindung für die Auszahlung.", "Beizufügende Nachweise, Erklärungen und Unterschrift."][step]}
            </p>
            {step === 0 && (
              <div className="grid gap-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field id="bg-nachname" ziffer="1.1" label="Familienname" value={f.nachname} onChange={set("nachname")} error={errFor("nachname")} />
                  <Field id="bg-vorname" ziffer="1.2" label="Vorname" value={f.vorname} onChange={set("vorname")} error={errFor("vorname")} />
                </div>
                <Field id="bg-geburtsdatum" ziffer="1.3" label="Geburtsdatum" placeholder="TT.MM.JJJJ" value={f.geburtsdatum} onChange={set("geburtsdatum")} error={errFor("geburtsdatum")} inputMode="numeric" />
                <Field id="bg-strasse" ziffer="1.4" label="Straße und Hausnummer" value={f.strasse} onChange={set("strasse")} error={errFor("strasse")} />
                <div className="grid grid-cols-[1fr_2fr] gap-3">
                  <Field id="bg-plz" label="PLZ" value={f.plz} onChange={set("plz")} error={errFor("plz")} inputMode="numeric" />
                  <Field id="bg-ort" label="Wohnort" value={f.ort} onChange={set("ort")} error={errFor("ort")} />
                </div>
                <label className="field" htmlFor="bg-familienstand">
                  <span className="field-label">
                    <span className="ziffer">1.5</span>Familienstand
                  </span>
                  <select id="bg-familienstand" className={`input ${errFor("familienstand") ? "input-err" : ""}`} value={f.familienstand} onChange={(e) => set("familienstand")(e.target.value)}>
                    <option value="">bitte wählen</option>
                    {["ledig", "verheiratet", "geschieden", "verwitwet"].map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                  {errFor("familienstand") && <span className="text-[12px] text-bad">{errFor("familienstand")}</span>}
                </label>
                <Field id="bg-staat" ziffer="1.6" label="Staatsangehörigkeit" value={f.staatsangehoerigkeit} onChange={set("staatsangehoerigkeit")} />
                <Field id="bg-steuerId" ziffer="1.7" label="Steuer-Identifikationsnummer" placeholder="11 Ziffern" value={f.steuerId} onChange={set("steuerId")} error={errFor("steuerId")} inputMode="numeric" />
              </div>
            )}
            {step === 1 && (
              <div className="grid gap-3">
                <label className="field" htmlFor="bg-wohnart">
                  <span className="field-label">
                    <span className="ziffer">2.1</span>Wohnsituation
                  </span>
                  <select id="bg-wohnart" className={`input ${errFor("wohnart") ? "input-err" : ""}`} value={f.wohnart} onChange={(e) => set("wohnart")(e.target.value)}>
                    <option value="">bitte wählen</option>
                    {Object.entries(D.WOHNART_LABEL).map(([k, l]) => (
                      <option key={k} value={k}>
                        {l}
                      </option>
                    ))}
                  </select>
                  {errFor("wohnart") && <span className="text-[12px] text-bad">{errFor("wohnart")}</span>}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <Field id="bg-kaltmiete" ziffer="2.2" label="Kaltmiete (€)" value={f.kaltmiete} onChange={set("kaltmiete")} error={errFor("kaltmiete")} inputMode="decimal" />
                  <Field id="bg-nebenkosten" ziffer="2.3" label="Neben- und Heizkosten (€)" value={f.nebenkosten} onChange={set("nebenkosten")} error={errFor("nebenkosten")} inputMode="decimal" />
                </div>
                <Field id="bg-wohnflaeche" ziffer="2.4" label="Wohnfläche (m²)" value={f.wohnflaeche} onChange={set("wohnflaeche")} inputMode="numeric" />
                <p className="text-[12px] text-mute">Ohne Mietvertrag (Eltern, Notunterkunft): Felder 2.2 und 2.3 leer lassen. Angemessenheitsgrenze in Kesselbach: {fmtEUR(650 + (p.kinder ? 130 : 0))} warm.</p>
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-3">
                <Field id="bg-kontostand" ziffer="3.1" label="Guthaben auf allen Girokonten (€)" value={f.kontostand} onChange={set("kontostand")} error={errFor("kontostand")} inputMode="decimal" hint="Negativer Kontostand mit Minus angeben, z. B. -1800" />
                <Field id="bg-vermoegen" ziffer="3.2" label="Depots, Immobilien, sonstiges Vermögen (€)" value={f.vermoegen} onChange={set("vermoegen")} error={errFor("vermoegen")} inputMode="decimal" />
                <label className="check" htmlFor="bg-kfz">
                  <input id="bg-kfz" type="checkbox" checked={!!f.kfz} onChange={(e) => set("kfz")(e.target.checked)} />
                  <span>
                    <span className="ziffer">3.3</span> Ich besitze ein Kraftfahrzeug
                  </span>
                </label>
                <p className="text-[12px] text-mute">Vermögensfreibetrag in der Karenzzeit: {fmtEUR((lawActive(g, "grundsicherung") ? 15000 : 40000) + 15000 * (p.kinder || 0))}.</p>
              </div>
            )}
            {step === 3 && (
              <div className="grid gap-3">
                <Field id="bg-einkommen" ziffer="4.1" label="Bruttoeinkommen im laufenden Monat (€)" value={f.einkommen} onChange={set("einkommen")} error={errFor("einkommen")} inputMode="decimal" hint="Minijobs, Aushilfen, Nebenjobs. Kein Einkommen: 0" />
                <Field id="bg-iban" ziffer="4.2" label="IBAN für die Auszahlung" value={f.iban} onChange={set("iban")} error={errFor("iban")} placeholder="DE00 0000 0000 0000 0000 00" />
                <Field id="bg-kontoinhaber" ziffer="4.3" label="Kontoinhaber" value={f.kontoinhaber} onChange={set("kontoinhaber")} error={errFor("kontoinhaber")} />
              </div>
            )}
            {step === 4 && (
              <div className="grid gap-2">
                <h4 className="h4">5. Nachweise (Kopien)</h4>
                <Check k="anl_ausweis" label="Kopie des Personalausweises" required={!!req.anl_ausweis} />
                <Check k="anl_mietvertrag" label="Mietvertrag" required={!!req.anl_mietvertrag} />
                <Check k="anl_nk" label="Letzte Nebenkostenabrechnung" required={!!req.anl_nk} />
                <Check k="anl_kontoauszuege" label={lawActive(g, "buerokratie") ? "Kontoauszüge des letzten Monats" : "Kontoauszüge der letzten drei Monate"} required />
                <Check k="anl_einkommen" label="Einkommensnachweise (Lohnabrechnung)" required={!!req.anl_einkommen} />
                <Check k="anl_lebenslauf" label="Lebenslauf" />
                <h4 className="h4 mt-2">6. Erklärungen</h4>
                <Check k="erwerbsfaehig" label="Ich bin erwerbsfähig (mindestens 3 Stunden täglich arbeitsfähig)." required />
                <Check k="wahrheit" label="Ich versichere, dass meine Angaben richtig und vollständig sind. Mir ist bekannt, dass falsche Angaben strafbar sind." required />
                <Field id="bg-ortDatum" ziffer="6.2" label="Ort, Datum" placeholder={`${D.ORT}, TT.MM.JJJJ`} value={f.ortDatum} onChange={set("ortDatum")} error={errFor("ortDatum")} hint={`Heute ist der ${fmtDate(g.day)}.`} />
                <Field id="bg-unterschrift" label="Unterschrift (vollständiger Name)" value={f.unterschrift} onChange={set("unterschrift")} error={errFor("unterschrift")} />
                {err && <div className="note note-bad">{err}</div>}
                <p className="text-[12px] text-mute">
                  Kostet 20 Energie (fehlt Unterschrift oder Versicherung, gibt der Schalter ihn sofort zurück: 5 Energie){digital ? "" : " und geht nur werktags (persönliche Abgabe)"}. Bearbeitungszeit derzeit ca. {bgDuration(g, p).days} Tage. Deine Eingaben bleiben gespeichert, auch wenn du das Formular schließt.
                </p>
              </div>
            )}
          </div>
          {docs && (
            <aside className="form-docs">
              <h3 className="h3 mb-2 flex items-center gap-2">
                <Icon name="file" size={16} className="text-acc" /> Deine Unterlagen
              </h3>
              <div className="doc">
                <div className="doc-t">Personalausweis</div>
                <Row label="Name" value={<Copy text={`${p.vorname} ${p.nachname}`} />} />
                <Row label="Geburtsdatum" value={<Copy text={p.docs.geburtsdatum} />} />
                <Row label="Staatsangehörigkeit" value={p.docs.staatsangehoerigkeit} />
              </div>
              <div className="doc">
                <div className="doc-t">Meldebescheinigung</div>
                <Row label="Straße" value={<Copy text={p.docs.strasse} />} />
                <Row label="PLZ / Ort" value={`${p.docs.plz} ${p.docs.ort}`} />
                <Row label="Familienstand" value={p.docs.familienstand} />
              </div>
              <div className="doc">
                <div className="doc-t">Steuer-ID</div>
                <Row label="Nummer" value={<Copy text={fmtSteuerId(p.docs.steuerId)} />} />
              </div>
              <div className="doc">
                <div className="doc-t">Bankkarte</div>
                <Row label="IBAN" value={<Copy text={fmtIBAN(p.docs.iban)} />} />
                <Row label="Kontostand" value={<Copy text={String(Math.round(p.money))} />} />
              </div>
              <div className="doc">
                <div className="doc-t">Wohnen</div>
                <Row label="Wohnsituation" value={D.WOHNART_LABEL[D.HOUSING[p.housing].wohnart]} />
                {rp.warm > 0 && <Row label="Kaltmiete" value={<Copy text={String(rp.kalt)} />} />}
                {rp.warm > 0 && <Row label="Nebenkosten" value={<Copy text={String(rp.nk)} />} />}
                <Row label="Wohnfläche" value={`${D.HOUSING[p.housing].m2} m²`} />
              </div>
              <div className="doc">
                <div className="doc-t">Vermögen und Einkommen</div>
                <Row label="Depot + Immobilien" value={<Copy text={String(Math.round(portfolioValue(g, p) + propsValue(p)))} />} />
                <Row label="Einkommen diesen Monat" value={<Copy text={String(Math.round(bgIncome(p)))} />} />
              </div>
            </aside>
          )}
        </div>
      </div>
      <div className="sheet-foot">
        <Btn kind="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
          <Icon name="left" /> Zurück
        </Btn>
        {step < STEPS.length - 1 ? (
          <Btn onClick={() => setStep(step + 1)} id="bg-next">
            Weiter <Icon name="right" />
          </Btn>
        ) : (
          <Btn onClick={submit} id="bg-submit">
            <Icon name="send" /> {correction ? "Korrektur einreichen" : "Antrag einreichen"}
          </Btn>
        )}
      </div>
    </div>
  );
}
