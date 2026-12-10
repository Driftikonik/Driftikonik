// =====================================================================
//  „Spielstand sichern & laden“: als Datei oder als Code
//  Sichern: Datei (Teilen-Menü auf dem Handy, Download am PC) oder Code
//  kopieren (geht überall, auch in der Android-App). Laden: Datei wählen
//  oder Code einfügen → Vorschau → erst nach Bestätigung ersetzen.
//  Spieleentwickler: Niyadim
// =====================================================================
import React, { useEffect, useRef, useState } from "react";
import * as D from "../data.js";
import { Btn, Icon, Modal } from "../ui.jsx";
import { fmtEUR, fmtLong } from "../util.js";
import { saveJSON, saveCode, saveFileName, parseSave } from "../saveio.js";

const isNative = () => typeof window !== "undefined" && !!window.Capacitor?.isNativePlatform?.();

export function SaveTransferModal({ open, onClose, g, onImport }) {
  const [code, setCode] = useState("");
  const [paste, setPaste] = useState("");
  const [found, setFound] = useState(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const codeRef = useRef(null);
  useEffect(() => {
    if (open) return;
    setCode("");
    setPaste("");
    setFound(null);
    setErr("");
    setMsg("");
  }, [open]);
  if (!open) return null;
  const native = isNative();

  const exportFile = async () => {
    setErr("");
    const name = saveFileName(g);
    const blob = new Blob([saveJSON(g, D.VERSION)], { type: "application/json" });
    try {
      const file = typeof File === "function" ? new File([blob], name, { type: "application/json" }) : null;
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      if (file && touch && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Präsidenten-Simulator Spielstand" });
        setMsg("Spielstand geteilt. Speichere die Datei z. B. in „Dateien“ oder schick sie dir selbst.");
        return;
      }
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setMsg(`Datei „${name}“ wird heruntergeladen (Ordner „Downloads“).`);
  };

  const copyCode = async () => {
    setErr("");
    setBusy(true);
    const c = await saveCode(g, D.VERSION);
    setBusy(false);
    setCode(c);
    try {
      await navigator.clipboard.writeText(c);
      setMsg(`Code kopiert (${c.length.toLocaleString("de-DE")} Zeichen). Füge ihn in Notizen, eine E-Mail oder einen Chat mit dir selbst ein.`);
    } catch (e) {
      setMsg("Automatisches Kopieren ist hier nicht erlaubt. Der Code ist unten markiert: lange drücken bzw. Strg+C zum Kopieren.");
      setTimeout(() => codeRef.current?.select(), 50);
    }
  };

  const check = async (text) => {
    setErr("");
    setMsg("");
    setFound(null);
    setBusy(true);
    const r = await parseSave(text);
    setBusy(false);
    if (r.error) setErr(r.error);
    else setFound(r);
  };

  const readFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) return setErr("Die Datei ist zu groß für einen Spielstand.");
    check(await f.text());
  };

  const m = found?.meta;
  return (
    <Modal open={open} onClose={onClose} title="Spielstand sichern & laden">
      <div className="grid gap-3 text-[13.5px]" id="saveio">
        <p className="text-mute text-[12.5px]">
          Das Spiel speichert automatisch im Browser. Werden die Browserdaten gelöscht oder wechselst du das Gerät, ist der Stand weg – sichere ihn deshalb ab und zu als Datei oder Code.
        </p>
        {g && (
          <div className="card-flat grid gap-2">
            <b className="block">Sichern</b>
            <div className="grid grid-cols-2 gap-2">
              {!native && (
                <Btn kind="ghost" small onClick={exportFile} id="saveio-file">
                  <Icon name="download" size={14} /> Als Datei
                </Btn>
              )}
              <Btn kind="ghost" small onClick={copyCode} id="saveio-copy" disabled={busy} className={native ? "col-span-2" : ""}>
                <Icon name="file" size={14} /> Code kopieren
              </Btn>
            </div>
            {code && <textarea ref={codeRef} className="input saveio-code" readOnly value={code} rows={3} id="saveio-code" onFocus={(e) => e.target.select()} aria-label="Spielstand-Code" />}
          </div>
        )}
        <div className="card-flat grid gap-2">
          <b className="block">Laden</b>
          <input ref={fileRef} type="file" accept=".json,.txt,application/json,text/plain" className="hidden" onChange={readFile} id="saveio-input" />
          <Btn kind="ghost" small onClick={() => fileRef.current?.click()} id="saveio-pick">
            <Icon name="file" size={14} /> Datei wählen
          </Btn>
          <textarea className="input saveio-code" rows={2} placeholder="… oder Code hier einfügen (beginnt mit „PS1.“)" value={paste} onChange={(e) => setPaste(e.target.value)} id="saveio-paste" aria-label="Spielstand-Code einfügen" />
          <Btn kind="ghost" small onClick={() => check(paste)} disabled={busy || !paste.trim()} id="saveio-check">
            Code prüfen
          </Btn>
        </div>
        {msg && (
          <p className="saveio-msg good" id="saveio-msg">
            {msg}
          </p>
        )}
        {err && (
          <p className="saveio-msg bad" id="saveio-err">
            {err}
          </p>
        )}
        {m && (
          <div className="card-flat grid gap-2 saveio-found" id="saveio-found">
            <b className="block">Gefunden: {m.name}</b>
            <span className="text-mute text-[12.5px]">
              {D.rankName(m.rank, found.game.player.gender)} · {fmtLong(m.day)} · {fmtEUR(m.money)}
              {m.savedAt ? ` · gesichert am ${new Date(m.savedAt).toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}` : ""} · Version {m.version}
            </span>
            {g && <span className="text-warn text-[12.5px]">Dein aktueller Spielstand ({g.player.vorname} {g.player.nachname}) wird dabei ersetzt.</span>}
            <div className="flex gap-2">
              <Btn small onClick={() => onImport(found.game)} id="saveio-load">
                <Icon name="check" size={14} /> Diesen Spielstand laden
              </Btn>
              <Btn small kind="ghost" onClick={() => setFound(null)} id="saveio-cancel">
                Abbrechen
              </Btn>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
